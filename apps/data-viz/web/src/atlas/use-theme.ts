import { useSyncExternalStore } from 'react';

/** 主题由主站的 data-theme 属性拥有；这里只读它，不反过来写。 */
const ATTRIBUTE = 'data-theme';
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

function readTheme(): string {
  return document.documentElement.getAttribute(ATTRIBUTE) || 'light';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!observer) {
    observer = new MutationObserver(() => {
      for (const notify of listeners) notify();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [ATTRIBUTE],
    });
  }
  return () => {
    listeners.delete(listener);
  };
}

/** Re-render charts when the site theme changes (theme.js owns the switch). */
export function useTheme(): string {
  return useSyncExternalStore(subscribe, readTheme, readTheme);
}
