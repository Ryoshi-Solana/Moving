/**
 * A filled price line that runs to the edges of its tile. Decorative: the
 * figure and the sentence above it carry the data. Uses the tile's own tokens,
 * so it stays readable on the solid tiles.
 */
export function TileChart({ line, up, className = '' }: { line: number[]; up: boolean; className?: string }) {
  if (line.length < 2) return null;
  const min = Math.min(...line);
  const span = Math.max(...line) - min || 1;
  const path = line.map((v, i) => `${i ? 'L' : 'M'}${((i / (line.length - 1)) * 100).toFixed(2)},${(94 - ((v - min) / span) * 88).toFixed(2)}`).join('');
  const colour = up ? '--c-pos' : '--c-neg';
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className={`block w-full ${className}`}>
      <path d={`${path}L100,100L0,100Z`} fill={`rgb(var(${colour}) / 0.16)`} className="fade" />
      <path d={path} fill="none" stroke={`rgb(var(${colour}))`} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
