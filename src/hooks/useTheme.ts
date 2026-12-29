import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';
const LIGHT_THEME_COLOR = '#F7F8F6';
const DARK_THEME_COLOR = '#111614';

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // Ignore storage access errors (e.g. blocked site data)
  }
  return 'system';
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDocument(preference: ThemePreference, systemDark: boolean): void {
  if (typeof document === 'undefined') return;
  const metaContent = preference === 'system' ? 'light dark' : preference;
  const isDark = preference === 'dark' || (preference === 'system' && systemDark);

  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute('content', metaContent);
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }

  document.documentElement.classList.toggle('dark', isDark);
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredPreference);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark);

  const resolvedDark = preference === 'dark' || (preference === 'system' && systemDark);

  useEffect(() => {
    applyThemeToDocument(preference, systemDark);
  }, [preference, systemDark]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const handleSystemChange = (event: MediaQueryListEvent) => {
      // Never clear an explicit stored override when OS matches it
      setSystemDark(event.matches);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        setPreferenceState(readStoredPreference());
      }
    };

    media.addEventListener('change', handleSystemChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      media.removeEventListener('change', handleSystemChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      if (next === 'system') {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Theme still applies in memory even if persistence is blocked
    }
  }, []);

  const toggleQuick = useCallback(() => {
    const targetDark = !resolvedDark;
    const targetPreference: ThemePreference = targetDark ? 'dark' : 'light';
    const matchesSystem = targetDark === systemDark;
    // Revert to system when toggling back to the OS preference; otherwise pin override
    setPreference(matchesSystem ? 'system' : targetPreference);
  }, [resolvedDark, systemDark, setPreference]);

  return {
    preference,
    systemDark,
    darkMode: resolvedDark,
    setPreference,
    toggleQuick,
  };
}
