import { cn } from '@/lib/utils';
import { BrandLogo, BrandName } from '@/features/branding/brand';

/** The signed-out layout: an ID badge on its lanyard. It turns over to show its back. */
export function Badge({ children, side }: { children: React.ReactNode; side: 'front' | 'back' }) {
  return (
    <main className="bg-muted dark:bg-background flex min-h-svh flex-col items-center px-4">
      <div aria-hidden className="bg-primary relative min-h-12 w-9 flex-1 dark:brightness-60">
        <div className="absolute inset-x-1 inset-y-0 border-x border-dashed border-white/35" />
      </div>
      <div
        aria-hidden
        className="z-10 -mb-5 h-11 w-5 rounded-b-full border-4 border-t-0 border-zinc-400 dark:border-zinc-500"
      />

      <div
        key={side}
        className={cn(
          'bg-card w-full max-w-92 rounded-2xl border px-7 pt-3 pb-8 shadow-xl shadow-slate-900/10',
          side === 'back' && 'motion-safe:animate-badge-turn',
        )}
      >
        <div aria-hidden className="bg-muted dark:bg-background mx-auto h-3 w-16 rounded-full border shadow-inner" />
        <div className="mt-6 mb-7 flex items-center justify-center gap-2">
          <BrandLogo className="size-9 shrink-0" />
          <BrandName className="text-base leading-tight font-semibold" />
        </div>
        {children}
      </div>
      <div className="min-h-8 flex-[1.6]" />
    </main>
  );
}
