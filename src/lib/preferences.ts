"use client";

import { useSyncExternalStore } from "react";

/** Browser-only preferences (theme, sidebar, sign-in language, depot). Never anything secret. */
const listeners = new Set<() => void>();
/** Private window: remembered until the tab closes. */
const memory = new Map<string, string | null>();

export function readPref(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function usePref(key: string, fallback: string): [string, (value: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readPref(key) ?? fallback,
    () => fallback,
  );
  return [value, (v) => writePref(key, v)];
}

export const PREF_THEME = "gecko.mnr.theme";
export const PREF_COLLAPSED = "gecko.mnr.sidebarCollapsed";
export const PREF_LANGUAGE = "gecko.mnr.language";
