'use client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const KEY = 'oneglass-showcase-theme';
const query = '(prefers-color-scheme: dark)';
const subscribe = (change: () => void) => {
  const media = matchMedia(query);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
};

/**
 * The page's theme: the visitor's choice, remembered, or the system setting. The server renders
 * the system look through CSS alone, so the markup never depends on it; a remembered choice
 * applies right after hydration through the `data-theme` attribute this returns.
 */
export function useTheme() {
  const systemDark = useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => false,
  );
  const [choice, setChoice] = useState<ThemeChoice>('system');
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'light' || saved === 'dark') setChoice(saved);
    } catch {}
  }, []);
  const choose = useCallback((next: ThemeChoice) => {
    setChoice(next);
    try {
      if (next === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {}
  }, []);
  const theme: Theme = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
  return { theme, choice, choose, attribute: choice === 'system' ? undefined : choice };
}
