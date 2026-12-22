import type { DriverTone } from '@/types';

/**
 * Tone mapping. Only three colours ever carry meaning: positive, caution,
 * negative. A neutral reading is plain ink with a grey rule, not a fourth hue.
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

/** Section heading used across the dossier: overline plus title on one hairline. */
export function SectionHead({
  id,
  index,
  title,
  aside
}: {
  id: string;
  index?: string;
  title: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line pb-4">
      <h2 id={id} className="flex items-baseline gap-3">
        {index ? <span className="over">{index}</span> : null}
        <span className="display text-32 text-ink">{title}</span>
      </h2>
      {aside ? <div className="text-13 text-ink-3">{aside}</div> : null}
    </div>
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
    <div className={`flex min-w-0 flex-col gap-2 px-3 py-4 first:pl-0 sm:px-5 sm:py-5 ${className}`}>
      <dt className="over">{label}</dt>
      <dd className="min-w-0">
        {missing ? (
          <span className="text-14 text-ink-3">{NOT_REPORTED}</span>
        ) : (
          <span className="num block truncate text-18 text-ink sm:text-24">{value}</span>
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
