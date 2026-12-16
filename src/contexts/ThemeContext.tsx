import React, { createContext, useContext, useEffect, useState } from "react";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";
export type AccentTheme =
  | "turzon"
  | "snow-sky"
  | "mint-breeze"
  | "sunlight-light"
  | "lavender-light"
  | "ocean"
  | "teal"
  | "emerald"
  | "royal"
  | "rose-coral";

// eslint-disable-next-line react-refresh/only-export-components
export const ACCENT_THEMES: {
  key: AccentTheme;
  name: string;
  swatch: string;
  sidebar: string;
  tag: "Brand" | "Light" | "Vibrant";
}[] = [
  { key: "snow-sky", name: "Clean White & Sky", swatch: "#0284C7", sidebar: "#FFFFFF", tag: "Light" },
  { key: "mint-breeze", name: "Fresh Mint Light", swatch: "#059669", sidebar: "#ECFDF5", tag: "Light" },
  { key: "sunlight-light", name: "Warm Daylight Gold", swatch: "#D97706", sidebar: "#FFFBEB", tag: "Light" },
  { key: "lavender-light", name: "Soft Lavender Light", swatch: "#7C3AED", sidebar: "#F5F3FF", tag: "Light" },
  { key: "ocean", name: "Vibrant Azure Blue", swatch: "#38BDF8", sidebar: "#1D4ED8", tag: "Vibrant" },
  { key: "teal", name: "Teal Breeze", swatch: "#2DD4BF", sidebar: "#0F766E", tag: "Vibrant" },
  { key: "emerald", name: "Emerald Green", swatch: "#34D399", sidebar: "#047857", tag: "Vibrant" },
  { key: "royal", name: "Royal Violet", swatch: "#A78BFA", sidebar: "#5B21B6", tag: "Vibrant" },
  { key: "rose-coral", name: "Sunset Rose Coral", swatch: "#FB7185", sidebar: "#BE123C", tag: "Vibrant" },
  { key: "turzon", name: "Turzon Classic Navy", swatch: "#0E9F6E", sidebar: "#0A1D37", tag: "Brand" },
];

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  accentTheme: AccentTheme;
  setThemePreference: (pref: ThemePreference) => void;
  setAccentTheme: (accent: AccentTheme) => void;
  toggleQuickTheme: () => void;
}

const STORAGE_KEY = "turzon-color-scheme";
const ACCENT_STORAGE_KEY = "turzon-accent-theme";

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredPreference(): ThemePreference {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === "light" || val === "dark") return val;
  } catch {
    // Ignore storage access restriction
  }
  return "system";
}

function readStoredAccent(): AccentTheme {
  try {
    const val = localStorage.getItem(ACCENT_STORAGE_KEY) as AccentTheme | null;
    if (val && ACCENT_THEMES.some((t) => t.key === val)) return val;
  } catch {
    // Ignore storage access restriction
  }
  return "turzon";
}

function applyThemeToDOM(pref: ThemePreference, accent: AccentTheme) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const root = document.documentElement;
  if (pref === "system") {
    meta?.setAttribute("content", "light dark");
    root.removeAttribute("data-theme");
  } else {
    meta?.setAttribute("content", pref);
    root.setAttribute("data-theme", pref);
  }
  if (accent === "turzon") {
    root.removeAttribute("data-accent");
  } else {
    root.setAttribute("data-accent", accent);
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(() => readStoredPreference());
  const [accentTheme, setAccentState] = useState<AccentTheme>(() => readStoredAccent());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  const resolvedTheme: ResolvedTheme = preference === "system" ? systemTheme : preference;

  useEffect(() => {
    applyThemeToDOM(preference, accentTheme);
  }, [preference, accentTheme]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "dark" : "light");
    };
    mq.addEventListener("change", handleMediaChange);

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setPreference(e.newValue === "light" || e.newValue === "dark" ? e.newValue : "system");
      } else if (e.key === ACCENT_STORAGE_KEY && e.newValue) {
        if (ACCENT_THEMES.some((t) => t.key === e.newValue)) {
          setAccentState(e.newValue as AccentTheme);
        }
      }
    };
    window.addEventListener("storage", handleStorageChange);

    return () => {
      mq.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  const setThemePreference = (nextPref: ThemePreference) => {
    setPreference(nextPref);
    try {
      if (nextPref === "system") {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, nextPref);
      }
    } catch {
      // Non-fatal
    }
  };

  const setAccentTheme = (nextAccent: AccentTheme) => {
    setAccentState(nextAccent);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent);
    } catch {
      // Non-fatal
    }
  };

  const toggleQuickTheme = () => {
    const target: ResolvedTheme = resolvedTheme === "dark" ? "light" : "dark";
    if (target === systemTheme) {
      setThemePreference("system");
    } else {
      setThemePreference(target);
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        preference,
        resolvedTheme,
        accentTheme,
        setThemePreference,
        setAccentTheme,
        toggleQuickTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
