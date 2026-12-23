import { ChevronIcon } from '@/components/icons';
import type { DriverTone } from '@/types';

/**
 * Tone mapping. Ice blue is positive, coral is negative. Caution is told by its
 * words and a full-strength rule; a neutral reading has a grey rule.
 */
export const TONE_TEXT: Record<DriverTone, string> = {
  positive: 'text-pos',
  caution: 'text-caution',
  negative: 'text-neg',
  neutral: 'text-ink'
};

export const TONE_RULE: Record<DriverTone, string> = {
  positive: 'bg-pos',
  caution: 'bg-caution',
  negative: 'bg-neg',
  neutral: 'bg-ink-3'
};

export function changeColor(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'text-ink-3';
  if (value > 0) return 'text-pos';
  if (value < 0) return 'text-neg';
  return 'text-ink';
}

/** Placeholder for a metric the provider did not report — never shown as zero. */
export const NOT_REPORTED = 'Not reported';

export function stagger(i: number): React.CSSProperties {
  return { '--i': i } as React.CSSProperties;
}

/** The heading of a tile, with an optional line under it and a control beside it. */
export function TileHead({ id, title, note, aside }: { id: string; title: string; note?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h2 id={id} className="text-24 font-bold tracking-[-0.03em] text-ink">
          {title}
        </h2>
        {note ? <p className="mt-1.5 text-14 text-ink-3">{note}</p> : null}
      </div>
      {aside}
    </div>
  );
}

/** Detail that is there for whoever wants it. Opens itself for print. */
export function More({ id, title, note, children }: { id?: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <details id={id} data-more className="group scroll-mt-32 rounded-[20px] bg-raised/60">
      <summary className="row-action flex min-h-[56px] cursor-pointer list-none items-center gap-4 rounded-[20px] px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-16 font-semibold text-ink">{title}</span>
          {note ? <span className="block text-14 text-ink-3">{note}</span> : null}
        </span>
        <ChevronIcon className="h-5 w-5 shrink-0 text-ink-3 transition-transform duration-state group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-6 pt-2">{children}</div>
    </details>
  );
}

/** One figure: label, value, and an optional qualifier under it. */
export function Figure({
  label,
  value,
  sub,
  subClass = 'text-ink-3',
  className = ''
}: {
  label: string;
  value: string;
  sub?: string | null;
  subClass?: string;
  className?: string;
}) {
  const missing = value === '—';
  return (
    <div className={`flex min-w-0 flex-col gap-1 rounded-[20px] bg-raised/60 p-4 sm:p-5 ${className}`}>
      <dt className="over">{label}</dt>
      <dd className="min-w-0">
        {missing ? (
          <span className="text-14 text-ink-3">{NOT_REPORTED}</span>
        ) : (
          <span className="num block truncate text-24 font-semibold text-ink">{value}</span>
        )}
        <span className={`num mt-1 block truncate text-13 ${sub ? subClass : 'text-transparent'}`}>{sub ?? ' '}</span>
      </dd>
    </div>
  );
}

/** Key / value row on a hairline. */
export function Row({ label, value, note, className = 'text-ink' }: { label: string; value: string; note?: string; className?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3 last:border-b-0">
      <dt className="text-14 text-ink-2">
        {label}
        {note ? <span className="mt-0.5 block text-13 text-ink-3">{note}</span> : null}
      </dt>
      <dd className={`num shrink-0 text-14 ${className}`}>{value}</dd>
    </div>
  );
}
