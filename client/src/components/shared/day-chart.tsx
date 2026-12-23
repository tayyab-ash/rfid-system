import { useId, useState } from 'react';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type Series = { label: string; color: 'bg-chart-1' | 'bg-chart-2' };
/** One value for each series, in the same order. */
type Bar = { values: number[]; label: string; shortLabel: string };
type BarChartProps = {
  title: string;
  series: Series[];
  bars: Bar[];
  /** What one bar stands for, as "day". */
  unit: 'day' | 'hour';
};

/** The next round number at or above the highest bar, so the axis is easy to read. */
function roundUp(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].map((step) => step * power).find((step) => step >= value)!;
}

const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const formatShort = (iso: string) => shortDate.format(new Date(`${iso}T00:00:00Z`));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

type DayChartProps = {
  title: string;
  series: Series[];
  /** The dates are "YYYY-MM-DD". */
  days: { date: string; values: number[] }[];
};

export function DayChart({ title, series, days }: DayChartProps) {
  const bars = days.map(({ date, values }) => ({ values, label: formatDate(date), shortLabel: formatShort(date) }));
  return <BarChart title={title} series={series} bars={bars} unit="day" />;
}

const clock = new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: 'UTC' });
const formatHour = (hour: number) => clock.format(new Date(Date.UTC(2000, 0, 1, hour)));

type HourChartProps = {
  title: string;
  series: Series[];
  /** From 0 to 23. */
  hours: { hour: number; values: number[] }[];
};

/** The hours of a day, added up over a period. */
export function HourChart({ title, series, hours }: HourChartProps) {
  const bars = hours.map(({ hour, values }) => ({
    values,
    label: `${formatHour(hour)} – ${formatHour(hour + 1)}`,
    shortLabel: formatHour(hour),
  }));
  return <BarChart title={title} series={series} bars={bars} unit="hour" />;
}

/**
 * One bar for each day or hour, stacked when there are several series. Point at
 * a bar or use the arrow keys to read its numbers; all of them are in the table below.
 */
function BarChart({ title, series, bars, unit }: BarChartProps) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const top = roundUp(Math.max(0, ...bars.map(({ values }) => sum(values))));
  const move = (step: number) =>
    setActive((index) => Math.min(bars.length - 1, Math.max(0, (index ?? bars.length) + step)));
  const shown = active === null ? undefined : bars[active];

  return (
    <figure aria-labelledby={id} className="flex flex-1 flex-col gap-3">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span id={id} className="text-lg font-semibold">
          {title}
        </span>
        {series.length > 1 && (
          <span className="text-muted-foreground flex gap-4 text-xs">
            {series.map(({ label, color }) => (
              <span key={label} className="flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-xs', color)} /> {label}
              </span>
            ))}
          </span>
        )}
      </figcaption>

      {/* At least 10rem tall; taller when the panel is stretched to its neighbour */}
      <div className="flex flex-1 gap-2">
        <div aria-hidden className="text-muted-foreground flex flex-col text-end text-xs tabular-nums">
          <div className="flex min-h-40 flex-1 flex-col justify-between leading-none">
            {[top, top / 2, 0].map((tick) => (
              <span key={tick}>{tick.toLocaleString()}</span>
            ))}
          </div>
          {/* As tall as the dates under the bars */}
          <span className="invisible mt-1.5">0</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            role="group"
            aria-label={`${title}. Use the arrow keys to go through the ${unit}s.`}
            tabIndex={0}
            className="relative flex min-h-40 flex-1 items-stretch rounded-sm outline-none"
            onKeyDown={({ key }) => {
              if (key === 'ArrowLeft') move(-1);
              if (key === 'ArrowRight') move(1);
            }}
            onPointerLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
          >
            {[0, 50, 100].map((percent) => (
              <span
                key={percent}
                aria-hidden
                className="bg-border pointer-events-none absolute inset-x-0 h-px"
                style={{ bottom: `${percent}%` }}
              />
            ))}
            {bars.map(({ label, values }, index) => (
              <div
                key={label}
                className={cn('relative flex flex-1 items-end justify-center', active === index && 'bg-muted')}
                onPointerEnter={() => setActive(index)}
              >
                {/* The first series is at the bottom. Two pixels keep the parts apart. */}
                <div className="flex h-full w-3/4 max-w-4.5 flex-col-reverse gap-0.5">
                  {values.map(
                    (value, part) =>
                      value > 0 && (
                        <div
                          key={series[part].label}
                          className={cn('min-h-0.5 last:rounded-t-[3px]', series[part].color)}
                          style={{ height: `${(value / top) * 100}%` }}
                        />
                      ),
                  )}
                </div>
              </div>
            ))}
            {shown && active !== null && (
              <div
                role="status"
                className="bg-popover text-popover-foreground shadow-floating pointer-events-none absolute bottom-full z-10 mb-1 rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap"
                style={
                  active < bars.length / 2
                    ? { left: `${(active / bars.length) * 100}%` }
                    : { right: `${((bars.length - 1 - active) / bars.length) * 100}%` }
                }
              >
                <span className="text-muted-foreground block">{shown.label}</span>
                {series.map(({ label, color }, part) => (
                  <span key={label} className="flex items-center gap-1.5">
                    <span className={cn('h-0.5 w-3', color)} />
                    <span className="font-semibold tabular-nums">{shown.values[part].toLocaleString()}</span>
                    {label}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div aria-hidden className="text-muted-foreground mt-1.5 flex justify-between text-xs">
            {bars.length > 0 &&
              [...new Set([0, Math.floor((bars.length - 1) / 2), bars.length - 1])].map((index) => (
                <span key={index}>{bars[index].shortLabel}</span>
              ))}
          </div>
        </div>
      </div>

      <details className="text-xs">
        <summary className="text-muted-foreground w-fit cursor-pointer">Show the numbers</summary>
        <div className="mt-2 max-h-60 overflow-y-auto">
          <table className="w-full tabular-nums">
            <thead>
              <tr className="text-start">
                <th className="py-1 text-start font-medium">{unit === 'day' ? 'Day' : 'Hour'}</th>
                {series.map(({ label }) => (
                  <th key={label} className="py-1 text-end font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bars.map(({ label, values }) => (
                <tr key={label} className="border-t">
                  <td className="py-1">{label}</td>
                  {values.map((value, part) => (
                    <td key={series[part].label} className="py-1 text-end">
                      {value.toLocaleString()}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
