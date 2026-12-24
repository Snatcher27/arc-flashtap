"use client";
import { useCallback, useSyncExternalStore } from "react";
import { THEME_EVENT as EVENT, THEME_KEY, nextTheme } from "@/lib/theme";

function subscribe(cb) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
const read = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "light");
  const toggle = useCallback(() => {
    const next = nextTheme(read());
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { theme, toggle };
}
