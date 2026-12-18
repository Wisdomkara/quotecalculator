"use client";

import * as React from "react";

export type AppTheme = "light" | "dark";

type ThemeContextValue = {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
};

const STORAGE_KEY = "quotation-maker-theme";

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<AppTheme>("light");
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === "dark" || saved === "light") {
          setThemeState(saved);
        } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
          setThemeState("dark");
        }
      } catch {
        /* Ignore storage errors */
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme === "dark");
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* Ignore storage errors */
    }
  }, [theme, hydrated]);

  const setTheme = React.useCallback((next: AppTheme) => setThemeState(next), []);
  const toggleTheme = React.useCallback(
    () => setThemeState((current) => (current === "dark" ? "light" : "dark")),
    [],
  );

  const value = React.useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return React.useContext(ThemeContext);
}

export function ThemeToggle({ variant = "header" }: { variant?: "header" | "sidebar" }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        onClick={toggleTheme}
        className="tap flex min-h-10 w-full items-center justify-between rounded-xl border border-[#dcd9d0] bg-white/75 px-3.5 text-xs font-bold text-[#2d3e50] hover:bg-white dark:border-[#243652] dark:bg-[#162338] dark:text-[#dbe7f5] dark:hover:bg-[#1d2e48]"
      >
        <span className="flex items-center gap-2">
          {isDark ? (
            <svg viewBox="0 0 24 24" className="size-4 text-[#f59e0b]" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="size-4 text-[#0f3b6e]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
          <span>{isDark ? "Dark mode" : "Light mode"}</span>
        </span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${isDark ? "bg-[#e04826]" : "bg-[#cbd5e1]"}`}
        >
          <span
            className={`inline-block size-3.5 rounded-full bg-white shadow-xs transition-transform ${isDark ? "translate-x-4.5" : "translate-x-1"}`}
          />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggleTheme}
      className="tap inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-xl border border-[#e3e1da] bg-[#faf9f6] px-2.5 text-xs font-bold text-[#425466] hover:border-[#0f3b6e] hover:text-[#0f3b6e] dark:border-[#243652] dark:bg-[#162338] dark:text-[#dbe7f5] dark:hover:border-[#60a5fa]"
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" className="size-4 text-[#f59e0b]" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-4 text-[#0f3b6e]" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
      <span className="hidden sm:inline">{isDark ? "Dark" : "Light"}</span>
    </button>
  );
}
