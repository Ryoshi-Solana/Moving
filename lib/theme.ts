/**
 * Colour theme: light, dark, or follow the system. The choice lives in this
 * browser only. The page applies it before first paint (THEME_INIT_SCRIPT),
 * so there is no flash of the wrong theme.
 */
export type ThemeChoice = 'light' | 'dark' | 'system';
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'moving:theme';

/** Browser chrome colour for each theme (matches the canvas token). */
export const THEME_COLOR: Record<Theme, string> = { dark: '#070e1c', light: '#f3f7fc' };

export function parseTheme(raw: string | null | undefined): ThemeChoice {
  return raw === 'light' || raw === 'dark' ? raw : 'system';
}

export function resolveTheme(choice: ThemeChoice, systemPrefersLight: boolean): Theme {
  if (choice === 'light' || choice === 'dark') return choice;
  return systemPrefersLight ? 'light' : 'dark';
}

/** The opposite of the theme currently showing. */
export function otherTheme(current: Theme): Theme {
  return current === 'light' ? 'dark' : 'light';
}

/** Runs in <head> before paint. Self-contained: it cannot import anything. */
export const THEME_INIT_SCRIPT = `(function(){var t='dark';try{var c=localStorage.getItem('${THEME_KEY}');t=c==='light'||c==='dark'?c:(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark')}catch(e){}document.documentElement.dataset.theme=t;var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++)m[i].setAttribute('content',t==='light'?'${THEME_COLOR.light}':'${THEME_COLOR.dark}')})()`;
