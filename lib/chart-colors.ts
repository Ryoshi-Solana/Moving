/**
 * Chart colours as CSS values, so SVG follows the active theme.
 * The channels are defined in app/globals.css.
 */
const c = (name: string, alpha?: number) => `rgb(var(--c-${name})${alpha === undefined ? '' : ` / ${alpha}`})`;

export const CHART = {
  pos: c('pos'),
  neg: c('neg'),
  accent: c('accent'),
  ink: c('ink'),
  inkFlat: c('ink-3'),
  series3: c('series-3'),
  series4: c('series-4'),
  canvas: c('canvas'),
  surface: c('surface'),
  grid: c('fg', 0.07),
  gridStrong: c('fg', 0.22),
  wash: c('fg', 0.03),
  bar: c('fg', 0.2),
  cursor: c('fg', 0.4)
} as const;
