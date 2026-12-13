import { useEffect, useEffectEvent, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

const TYPING_PAUSE_MS = 300;

type SearchBoxProps = {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  autoFocus?: boolean;
};

/** Applies the search after a short pause in typing. */
export function SearchBox({ label, value = '', onChange, autoFocus }: SearchBoxProps) {
  const [text, setText] = useState(value);
  const [applied, setApplied] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  // Changed from outside, as by a saved view: show that instead of what was typed
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== applied) {
      setApplied(value);
      setText(value);
    }
  }
  const apply = useEffectEvent(() => {
    if (text.trim() === value) return;
    setApplied(text.trim());
    onChange(text.trim());
  });
  useEffect(() => {
    const timer = setTimeout(() => apply(), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <div className="relative w-full sm:w-72">
      <Search className="text-muted-foreground pointer-events-none absolute inset-s-3 top-2.5 size-4" />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        className="ps-9"
        autoFocus={autoFocus}
        value={text}
        onChange={(event) => setText(event.target.value)}
        // A card reader ends with Enter. The next scan then replaces this one
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.select()}
      />
    </div>
  );
}

type FilterSelectProps = {
  /** Also the text of the "no filter" choice, such as "All statuses". */
  label: string;
  value: string | undefined;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

export function FilterSelect({ label, value = '', options, onChange }: FilterSelectProps) {
  return (
    <NativeSelect
      aria-label={label}
      className={cn(
        'max-w-48',
        // Shows at a glance that this filter hides something
        value &&
          '[&_select]:border-primary [&_select]:bg-accent [&_select]:text-accent-foreground [&_select]:font-medium',
      )}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <NativeSelectOption value="">{label}</NativeSelectOption>
      {options.map((option) => (
        <NativeSelectOption key={option.value} value={option.value}>
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

type DateFilterProps = { label: string; value: string | undefined; onChange: (value: string) => void };

export function DateFilter({ label, value = '', onChange }: DateFilterProps) {
  return (
    <label className="flex items-center gap-1.5 text-xs">
      {label}
      <Input type="date" className="w-36" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
