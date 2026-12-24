import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

export interface ThemeToggleProps {
  className?: string;
  size?: 'sm' | 'md';
}

const THEME_STORAGE_KEY = 'nextrole_theme';
const THEME_EVENT = 'nextrole-theme-change';

type ThemeMode = 'dark' | 'light';

function readTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'dark';
  if (document.documentElement.classList.contains('light')) return 'light';
  if (document.documentElement.classList.contains('dark')) return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
  }
  return 'dark';
}

function applyTheme(next: ThemeMode): void {
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(next);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
  }
  window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: next }));
}
export function ThemeToggle({ className = '', size = 'md' }: ThemeToggleProps) {
  const [theme, setTheme] = useState<ThemeMode>(readTheme);

  useEffect(() => {
    const onThemeChange = (e: Event) => {
      const custom = e as CustomEvent<ThemeMode>;
      if (custom.detail === 'dark' || custom.detail === 'light') {
        setTheme(custom.detail);
      } else {
        setTheme(readTheme());
      }
    };
    window.addEventListener(THEME_EVENT, onThemeChange);
    return () => window.removeEventListener(THEME_EVENT, onThemeChange);
  }, []);

  const toggle = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
  };

  const dimCls = size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  const iconDim = size === 'sm' ? 16 : 18;

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center rounded-full bg-white dark:bg-[#171717] hover:bg-[#F5F5F7] dark:hover:bg-[#262626] text-[#171717] dark:text-white border-apple cursor-pointer transition-colors shrink-0 ${dimCls} ${className}`}
    >
      <motion.svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 24 24"
        fill="none"
        animate={{ rotate: theme === 'dark' ? 0 : 180 }}
        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="8.5"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M12 3.5A8.5 8.5 0 0 1 12 20.5V3.5Z"
          fill="currentColor"
        />
      </motion.svg>
    </motion.button>
  );
}