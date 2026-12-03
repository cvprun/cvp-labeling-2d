/**
 * 테마(밝게 · 어둡게 · 시스템). `<html>` 에 `.dark` 를 붙이고 떼며, 고른 값은 localStorage 에 둔다.
 */
import {useSyncExternalStore} from 'react';

export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = 'cvp-labeling.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(saved as Theme) ? (saved as Theme) : 'system';
  } catch {
    return 'system';
  }
}

let theme: Theme = readTheme();
const listeners = new Set<() => void>();

function systemDark(): boolean {
  return (
    typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
  );
}

export function isDark(value: Theme = theme): boolean {
  return value === 'dark' || (value === 'system' && systemDark());
}

function apply() {
  document.documentElement.classList.toggle('dark', isDark());
  document.documentElement.style.colorScheme = isDark() ? 'dark' : 'light';
  for (const listener of listeners) listener();
}

export function setTheme(next: Theme) {
  theme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // 저장하지 못해도 이번 화면에는 적용한다.
  }
  apply();
}

/** 앱을 띄울 때 한 번 부른다. 시스템 테마가 바뀌면 따라간다. */
export function installTheme() {
  apply();
  if (typeof window.matchMedia === 'function') {
    window.matchMedia(DARK_QUERY).addEventListener('change', () => {
      if (theme === 'system') apply();
    });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => theme);
}

export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, () => isDark());
}
