"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  parseThemePreference,
  resolveTheme,
  THEME_META_COLOR,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getMediaQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;
}

function getSystemDarkSnapshot(): boolean {
  return getMediaQuery()?.matches ?? false;
}

interface ThemeSnapshot {
  preference: ThemePreference;
  systemPrefersDark: boolean;
}

const SERVER_THEME_SNAPSHOT: ThemeSnapshot = {
  preference: "system",
  systemPrefersDark: false,
};

function getServerThemeSnapshot(): ThemeSnapshot {
  return SERVER_THEME_SNAPSHOT;
}

export function applyThemeToDocument(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
  const color = THEME_META_COLOR[resolved];
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length === 0) {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", color);
    document.head.appendChild(meta);
    return;
  }
  for (const meta of metas) {
    meta.setAttribute("content", color);
  }
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const listenersRef = useRef(new Set<() => void>());
  const memoryPreferenceRef = useRef<ThemePreference | null>(null);

  const notify = useCallback(() => {
    for (const listener of listenersRef.current) {
      listener();
    }
  }, []);

  const getPreferenceSnapshot = useCallback((): ThemePreference => {
    if (memoryPreferenceRef.current !== null) {
      return memoryPreferenceRef.current;
    }
    try {
      return parseThemePreference(
        window.localStorage.getItem(THEME_STORAGE_KEY),
      );
    } catch {
      return "system";
    }
  }, []);

  const snapshotRef = useRef<ThemeSnapshot>(SERVER_THEME_SNAPSHOT);

  const getThemeSnapshot = useCallback((): ThemeSnapshot => {
    const preference = getPreferenceSnapshot();
    const systemPrefersDark = getSystemDarkSnapshot();
    const current = snapshotRef.current;
    if (
      current.preference === preference &&
      current.systemPrefersDark === systemPrefersDark
    ) {
      return current;
    }
    const next = { preference, systemPrefersDark };
    snapshotRef.current = next;
    return next;
  }, [getPreferenceSnapshot]);

  const subscribe = useCallback((onStoreChange: () => void) => {
    listenersRef.current.add(onStoreChange);
    const media = getMediaQuery();
    const onMediaChange = () => {
      onStoreChange();
    };
    const onStorage = (event: StorageEvent) => {
      let matchesArea = false;
      try {
        matchesArea = event.storageArea === window.localStorage;
      } catch {
        matchesArea = false;
      }
      if (!matchesArea) {
        return;
      }
      if (event.key !== null && event.key !== THEME_STORAGE_KEY) {
        return;
      }
      memoryPreferenceRef.current =
        event.key === null ? "system" : parseThemePreference(event.newValue);
      onStoreChange();
    };

    media?.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      listenersRef.current.delete(onStoreChange);
      media?.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const { preference, systemPrefersDark } = useSyncExternalStore(
    subscribe,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const resolvedTheme = resolveTheme(preference, systemPrefersDark);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
        memoryPreferenceRef.current = null;
      } catch {
        // Blocked or full storage falls back to in-memory preference silently.
        memoryPreferenceRef.current = next;
      }
      applyThemeToDocument(resolveTheme(next, getSystemDarkSnapshot()));
      notify();
    },
    [notify],
  );

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  const value = useMemo(
    () => ({ preference, resolvedTheme, setPreference }),
    [preference, resolvedTheme, setPreference],
  );

  return (
    <ThemeContext.Provider value={value}>
      <TooltipProvider>{children}</TooltipProvider>
    </ThemeContext.Provider>
  );
}
