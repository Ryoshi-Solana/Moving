/** −100 … +100 track with a marker. Position is set once; nothing animates it. */
export function ScoreBar({ score }: { score: number }) {
  const pos = ((score + 100) / 200) * 100;
  return (
    <div className="mt-6" role="img" aria-label={`Score ${score} on a scale from minus 100 to plus 100`}>
      <div className="relative h-2 rounded-full bg-overlay">
        <span aria-hidden="true" className="absolute inset-y-0 left-[42.5%] w-px bg-line-strong" />
        <span aria-hidden="true" className="absolute inset-y-0 left-[57.5%] w-px bg-line-strong" />
        <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-ink-3" />
        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-canvas ${score >= 15 ? 'bg-pos' : score <= -15 ? 'bg-neg' : 'bg-ink-2'}`}
          style={{ left: `calc(${pos}% - 8px)` }}
        />
      </div>
      <div className="num mt-2 flex justify-between text-12 text-ink-3">
        <span>-100</span>
        <span className="text-ink">{score > 0 ? '+' : ''}{score}</span>
        <span>+100</span>
      </div>
    </div>
  );
}
