import type { Config } from 'tailwindcss';

/**
 * MOVING design tokens — "The Answer". See docs/design-direction.md.
 *
 * Two themes (dark default, light) share one set of tokens, defined as RGB
 * channels in app/globals.css so every utility keeps working with opacity.
 * Colour only ever carries meaning:
 *   accent   — ice blue: interactive (links, focus, selection, primary action)
 *   pos      — the same ice blue: up / supports the reading
 *   neg      — coral: down / cuts against it
 *   caution  — full-strength text: partial data, delayed quotes, withheld history
 * Every text token is ≥ 4.5:1 on every surface, in both themes.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        raised: 'rgb(var(--c-raised) / <alpha-value>)',
        overlay: 'rgb(var(--c-overlay) / <alpha-value>)',
        line: 'rgb(var(--c-fg) / 0.07)',
        'line-strong': 'rgb(var(--c-fg) / 0.12)',
        fg: 'rgb(var(--c-fg) / <alpha-value>)',
        scrim: 'rgb(var(--c-scrim) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        'ink-2': 'rgb(var(--c-ink-2) / <alpha-value>)',
        'ink-3': 'rgb(var(--c-ink-3) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        'accent-ink': 'rgb(var(--c-accent-ink) / <alpha-value>)',
        pos: 'rgb(var(--c-pos) / <alpha-value>)',
        neg: 'rgb(var(--c-neg) / <alpha-value>)',
        caution: 'rgb(var(--c-caution) / <alpha-value>)',
        // Third and fourth lines in a comparison. Identity only, no meaning.
        'series-3': 'rgb(var(--c-series-3) / <alpha-value>)',
        'series-4': 'rgb(var(--c-series-4) / <alpha-value>)'
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif']
      },
      // The whole type scale. Nothing else is used.
      fontSize: {
        12: ['12px', { lineHeight: '16px' }],
        13: ['13px', { lineHeight: '20px' }],
        14: ['14px', { lineHeight: '20px' }],
        16: ['16px', { lineHeight: '24px' }],
        18: ['18px', { lineHeight: '28px' }],
        24: ['24px', { lineHeight: '28px' }],
        32: ['32px', { lineHeight: '36px' }],
        44: ['44px', { lineHeight: '44px' }],
        52: ['52px', { lineHeight: '50px' }],
        60: ['60px', { lineHeight: '58px' }],
        76: ['76px', { lineHeight: '72px' }],
        88: ['88px', { lineHeight: '84px' }],
        // The lead story's figure on wide screens only.
        132: ['132px', { lineHeight: '116px' }]
      },
      letterSpacing: {
        display: '-0.04em'
      },
      maxWidth: {
        shell: '1280px',
        prose: '62ch'
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.2, 0.8, 0.2, 1)'
      },
      transitionDuration: {
        press: '120ms',
        state: '220ms',
        enter: '420ms'
      }
    }
  },
  plugins: []
};

export default config;
