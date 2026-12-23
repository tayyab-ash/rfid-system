import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleCheck, CircleX, Maximize, ScanLine, TriangleAlert, Volume2, VolumeX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNavigation } from '@/app/navigation';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BrandLogo, BrandName } from '@/features/branding/brand';
import { formatDate, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { GateCheck } from './api';
import { GATE_MODES, MODE_KEYS, type GateMode } from './gate-modes';
import { describeResult } from './scan-labels';
import { useGateChecks, type GateState } from './use-gate-checks';

const SOUND_KEY = 'gate:sound';
const MODE_KEY = 'gate:mode';

const readMode = (): GateMode => MODE_KEYS.find((mode) => mode === localStorage.getItem(MODE_KEY)) ?? 'CHECK';

/**
 * Fixed colors, the same for every organization and theme: green always means
 * "let them in", yellow "expired" and red any other refusal.
 */
function colorsOf(state: GateState): string {
  // Not a result about the card, so neither green, yellow nor red
  if (state.step === 'failed') return 'bg-zinc-700 text-white';
  if (state.step !== 'checked') return 'bg-background text-foreground';
  if (state.check.result === 'VALID') return 'bg-emerald-700 text-white';
  return state.check.result === 'EXPIRED' ? 'bg-amber-400 text-black' : 'bg-red-700 text-white';
}

export function GatePage() {
  const [hasSound, setHasSound] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off');
  // Each gate has its own computer, so its browser remembers what it is for
  const [mode, setMode] = useState(readMode);
  const { state, recent, check } = useGateChecks(mode, hasSound);
  const chooseMode = (next: GateMode) => {
    localStorage.setItem(MODE_KEY, next);
    setMode(next);
  };
  const toggleSound = () => {
    localStorage.setItem(SOUND_KEY, hasSound ? 'off' : 'on');
    setHasSound(!hasSound);
  };

  return (
    <main className={cn('flex min-h-svh flex-col [--ring:currentColor]', colorsOf(state))}>
      <GateHeader hasSound={hasSound} onToggleSound={toggleSound} />
      <ModeChoice mode={mode} onChange={chooseMode} />
      <section
        role="status"
        aria-live="assertive"
        className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center p-6"
      >
        <GateMessage state={state} />
      </section>
      <footer className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 border-t border-current/20 p-4">
        <ScanField onScan={(number) => void check(number)} />
        <RecentChecks checks={recent} />
      </footer>
    </main>
  );
}

const ON_COLOR = 'text-inherit hover:bg-current/10 hover:text-inherit dark:hover:bg-current/10';

function GateHeader({ hasSound, onToggleSound }: { hasSound: boolean; onToggleSound: () => void }) {
  // Gate staff who can open nothing else still have their account pages
  const exit = useNavigation()
    .flatMap(({ items }) => items)
    .find(({ path }) => path !== '/gate');
  const toggleFullScreen = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());

  return (
    <header className="flex items-center gap-3 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-white">
        <BrandLogo className="size-8" />
      </span>
      <h1 className="me-auto min-w-0 truncate text-lg font-semibold">
        <BrandName />
      </h1>
      <Button variant="ghost" size="lg" className={ON_COLOR} aria-pressed={hasSound} onClick={onToggleSound}>
        {hasSound ? <Volume2 /> : <VolumeX />} Sound
      </Button>
      <Button variant="ghost" size="lg" className={cn(ON_COLOR, 'max-sm:hidden')} onClick={toggleFullScreen}>
        <Maximize /> Full screen
      </Button>
      {exit && (
        <Link to={exit.path} className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), ON_COLOR)}>
          <ArrowLeft className="rtl:rotate-180" /> Leave
        </Link>
      )}
    </header>
  );
}

/** What the scans on this screen mean. Always in sight, because a wrong choice makes the list of people inside wrong. */
function ModeChoice({ mode, onChange }: { mode: GateMode; onChange: (mode: GateMode) => void }) {
  return (
    <div role="group" aria-label="Scans on this screen mean" className="flex flex-wrap justify-center gap-1 px-4">
      {MODE_KEYS.map((key) => (
        <Button
          key={key}
          variant="ghost"
          size="lg"
          className={cn(ON_COLOR, 'border-transparent', key === mode && 'border-current bg-current/10 font-semibold')}
          aria-pressed={key === mode}
          title={GATE_MODES[key].hint}
          onClick={() => onChange(key)}
        >
          {GATE_MODES[key].label}
        </Button>
      ))}
    </div>
  );
}

const TITLE = 'text-5xl leading-tight font-bold tracking-tight text-balance md:text-7xl';

function GateMessage({ state }: { state: GateState }) {
  switch (state.step) {
    case 'ready':
      return (
        <div className="space-y-6 text-center">
          <ScanLine className="text-primary mx-auto size-24 md:size-36" strokeWidth={1.25} />
          <p className={TITLE}>Scan your card</p>
        </div>
      );
    case 'checking':
      return <p className={TITLE}>Checking…</p>;
    case 'failed':
      return (
        <div className="space-y-4 text-center">
          <TriangleAlert className="mx-auto size-24 md:size-36" strokeWidth={1.5} />
          <p className={TITLE}>Not checked</p>
          <p className="text-xl md:text-2xl">{state.message} Then scan the card again.</p>
        </div>
      );
    case 'checked':
      return <CheckResult check={state.check} />;
  }
}

function CheckResult({ check }: { check: GateCheck }) {
  const { result, person, rfidNumber } = check;
  const isAllowed = result === 'VALID';
  const Icon = isAllowed ? CircleCheck : CircleX;
  const details = person && [
    person.typeName,
    person.designation ?? person.programName,
    person.departmentName,
    person.validTill && `Valid till ${formatDate(person.validTill)}`,
  ];

  return (
    <div className="flex w-full flex-col items-center gap-8 max-md:text-center md:flex-row md:justify-center md:gap-14">
      {person &&
        (person.photo ? (
          <img
            src={person.photo}
            alt={`Photo of ${person.fullName}`}
            className="aspect-square w-48 rounded-xl border-4 border-white object-cover object-[50%_25%] md:w-80"
          />
        ) : (
          <p className="grid aspect-square w-48 place-items-center rounded-xl border-4 border-white text-xl font-medium md:w-80 md:text-2xl">
            No photo
          </p>
        ))}
      <div className="min-w-0 space-y-5">
        <div className="space-y-2">
          <Icon className="size-16 max-md:mx-auto md:size-24" strokeWidth={1.75} />
          <p className={TITLE}>{isAllowed ? describeResult(check) : 'Not allowed'}</p>
          {!isAllowed && <p className="text-2xl font-semibold md:text-4xl">{describeResult(check)}</p>}
        </div>
        {person ? (
          <div className="space-y-1 text-lg md:text-2xl">
            <p className="text-2xl font-semibold break-words md:text-4xl">{person.fullName}</p>
            <p className="tabular-nums">{person.identifier}</p>
            {details?.filter(Boolean).map((detail) => (
              <p key={detail}>{detail}</p>
            ))}
          </div>
        ) : (
          <p className="text-lg break-all tabular-nums md:text-2xl">{rfidNumber}</p>
        )}
      </div>
    </div>
  );
}

/** A USB reader types the number and presses Enter. */
function ScanField({ onScan }: { onScan: (number: string) => void }) {
  const [number, setNumber] = useState('');
  const input = useRef<HTMLInputElement>(null);

  // Typing lands in the field wherever the focus is, so a reader always works
  useEffect(() => {
    const onKeyDown = ({ key, ctrlKey, metaKey, altKey }: KeyboardEvent) => {
      if (key.length === 1 && key !== ' ' && !ctrlKey && !metaKey && !altKey) input.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <form
      className="w-full max-w-xs space-y-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        setNumber('');
        if (number.trim()) onScan(number.trim());
      }}
    >
      <label htmlFor="rfid" className="text-sm font-medium">
        RFID number from the reader
      </label>
      <Input
        id="rfid"
        ref={input}
        autoFocus
        autoComplete="off"
        maxLength={100}
        value={number}
        onChange={(event) => setNumber(event.target.value)}
        className="bg-background text-foreground dark:bg-background h-11 text-base uppercase"
      />
    </form>
  );
}

function RecentChecks({ checks }: { checks: GateCheck[] }) {
  if (checks.length === 0) return null;
  return (
    <section aria-label="Recent checks" className="max-sm:w-full">
      <ul className="space-y-0.5 text-sm">
        {checks.map(({ scannedAt, person, rfidNumber, ...check }) => (
          <li key={scannedAt} className="flex gap-3">
            <time dateTime={scannedAt} className="tabular-nums">
              {formatTime(scannedAt)}
            </time>
            <span className="min-w-0 flex-1 truncate sm:w-48 sm:flex-none">{person?.fullName ?? rfidNumber}</span>
            <span className="font-medium">{describeResult(check)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
