'use client';

import { AnimatePresence, m as motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useUser } from '@/components/UserProvider';

/** Round light/dark button for the top bar: the icon spins into the other one when tapped. */
export default function ThemeToggle({ className = '' }) {
  const { dark, toggleTheme } = useUser();
  return (
    <button type="button" onClick={toggleTheme}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}
      className={`glass-chrome w-9 h-9 rounded-full border flex items-center justify-center overflow-hidden ${
        dark ? 'text-amber-300' : 'text-charcoal-light'} ${className}`}
      id="topbar-theme-toggle">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={dark ? 'sun' : 'moon'} className="flex"
          initial={{ rotate: -90, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }}
          exit={{ rotate: 90, scale: 0.4, opacity: 0 }} transition={{ duration: 0.18 }}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
