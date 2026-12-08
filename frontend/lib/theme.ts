export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'nodedr-pos-theme';

export const themeInitScript = `
(function(){
  try {
    var t = localStorage.getItem('${THEME_STORAGE_KEY}');
    var theme = (t === 'dark' || t === 'light') ? t : 'light';
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
`;

export function getStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const val = window.localStorage.getItem(THEME_STORAGE_KEY);
  return val === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}
