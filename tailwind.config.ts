import type { Config } from 'tailwindcss';

/**
 * MOVING design tokens — "The Briefing". See docs/design-direction.md.
 *
 * Warm graphite surfaces; colour only ever carries meaning:
 *   accent   — interactive (links, focus, selection, primary action)
 *   pos      — up / supports the reading
 *   neg      — down / cuts against it
 *   caution  — partial data, delayed quotes, withheld history
 * Every text token is ≥ 4.9:1 on every surface.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0B0C0C',
        surface: '#121414',
        raised: '#1A1D1D',
        overlay: '#212525',
        line: 'rgba(255, 255, 255, 0.07)',
        'line-strong': 'rgba(255, 255, 255, 0.12)',
        ink: '#F1F0EC',
        'ink-2': '#B4B6B1',
        'ink-3': '#8F938E',
        accent: '#3FE0CF',
        'accent-ink': '#03211E',
        pos: '#45D68F',
        neg: '#F2707A',
        caution: '#E9B44C'
      },
      fontFamily: {
        display: ['var(--font-display)', 'ui-serif', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace']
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
        60: ['60px', { lineHeight: '58px' }],
        88: ['88px', { lineHeight: '84px' }]
      },
      letterSpacing: {
        display: '-0.02em',
        over: '0.08em'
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
