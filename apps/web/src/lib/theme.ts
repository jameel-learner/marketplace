/** U3 light / dark mode: follows the system until the user picks, then remembers. */
import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'bridge-theme';

function current(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);

  useEffect(() => {
    // Follow OS changes only while the user has not chosen explicitly.
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      let saved: string | null = null;
      try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ }
      if (!saved) apply(mq.matches ? 'dark' : 'light', false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  function apply(next: Theme, persist = true) {
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#08111b' : '#0273be');
    if (persist) {
      try { localStorage.setItem(KEY, next); } catch { /* storage blocked */ }
    }
    setTheme(next);
  }

  return { theme, toggle: () => apply(theme === 'dark' ? 'light' : 'dark') };
}
