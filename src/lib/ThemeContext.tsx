import React, { createContext, useContext, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useLocation } from 'react-router-dom';

export type AppTheme = 'dark' | 'light';

interface ThemeContextValue {
  theme: AppTheme;
  isLight: boolean;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'app_theme_mode';

function readInitialTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return 'dark';
}

function applyThemeToDom(theme: AppTheme) {
  const root = document.documentElement;
  if (theme === 'light') {
    root.classList.add('light');
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  } else {
    root.classList.add('dark');
    root.classList.remove('light');
    root.style.colorScheme = 'dark';
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#dad6cc' : '#121417');
  }
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  isLight: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => readInitialTheme());

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {}
  }, [theme]);

  const setTheme = (next: AppTheme) => setThemeState(next === 'light' ? 'light' : 'dark');
  const toggleTheme = () => setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));

  return (
    <ThemeContext.Provider value={{ theme, isLight: theme === 'light', setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function ThemeToggleButton({
  className = '',
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { isLight, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        isLight
          ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800 shadow-sm'
          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
      } ${className}`}
    >
      {isLight ? <Moon size={14} className="text-slate-700" /> : <Sun size={14} className="text-amber-300" />}
      {showLabel && <span>{isLight ? 'Dark' : 'Light'}</span>}
    </button>
  );
}

export function GlobalFloatingThemeToggle() {
  const location = useLocation();
  // Club Multiplayer already renders the toggle cleanly inside its top header bar
  if (location.pathname === '/club') return null;

  return (
    <div className="fixed bottom-3 left-3 z-40">
      <ThemeToggleButton
        showLabel
        className="opacity-85 hover:opacity-100 backdrop-blur-sm"
      />
    </div>
  );
}
