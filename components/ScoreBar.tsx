/** −100 to +100 track with a marker, and the score printed under the marker. */
export function ScoreBar({ score }: { score: number }) {
  const pos = ((score + 100) / 200) * 100;
  // The number stays inside the track at the extremes, and an end label gives way to it.
  const label = Math.min(95, Math.max(5, pos));
  return (
    <div className="mt-6" role="img" aria-label={`Score ${score} on a scale from minus 100 to plus 100`}>
      <div className="relative h-3 rounded-full bg-fg/15">
        <span aria-hidden="true" className="absolute inset-y-0 left-[42.5%] w-px bg-fg/30" />
        <span aria-hidden="true" className="absolute inset-y-0 left-[57.5%] w-px bg-fg/30" />
        <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-ink-3" />
        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full ring-4 ring-fg/15 ${score >= 15 ? 'bg-pos' : score <= -15 ? 'bg-neg' : 'bg-ink-2'}`}
          style={{ left: `calc(${pos}% - 12px)` }}
        />
      </div>
      <div className="num relative mt-3 h-5 text-13 text-ink-3" aria-hidden="true">
        {pos > 18 ? <span className="absolute left-0">−100</span> : null}
        <span className="absolute -translate-x-1/2 text-16 font-semibold text-ink" style={{ left: `${label}%` }}>
          {score > 0 ? '+' : score < 0 ? '−' : ''}
          {Math.abs(score)}
        </span>
        {pos < 82 ? <span className="absolute right-0">+100</span> : null}
      </div>
    </div>
  );
}
