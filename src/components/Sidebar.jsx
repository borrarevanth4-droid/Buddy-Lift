import { useState, useEffect, useRef } from 'react';
import { Home, Activity, PlusCircle, User, Settings, LogOut, Moon, Sun, Briefcase, Shield, BarChart3, MessageSquare, CreditCard, HelpCircle } from 'lucide-react';
import { m as motion, AnimatePresence } from 'framer-motion';
import useSlidingPill from '@/components/useSlidingPill';
import { useUser as useTheme } from '@/components/UserProvider';
import Logo from '@/components/Logo';

const icons = { Home, Activity, PlusCircle, User, Briefcase, Shield, BarChart3, MessageSquare, CreditCard };

export default function Sidebar({ items, activeTab, onTabChange, onLogoClick, user, onLogout, onFeedbackClick, onContactClick }) {
  const [pillRef, pillStyle] = useSlidingPill();
  const { dark, toggleTheme } = useTheme();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef(null);

  // Close popover on outside click
  useEffect(() => {
    const handler = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setPopoverOpen(false);
      }
    };
    if (popoverOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [popoverOpen]);

  return (
    <aside className={`hidden lg:flex flex-col w-[260px] h-screen sticky top-0 border-r p-5 transition-colors duration-300 ${
      'glass-chrome'
    }`} id="sidebar">
      {/* Logo */}
      <div className="mb-8 px-2">
        <h1>
          <button type="button" onClick={onLogoClick} aria-label="BuddyLift home" className="block rounded-lg active:scale-95 transition-transform">
            <Logo className="h-9" />
          </button>
        </h1>
      </div>

      {/* Nav items */}
      <nav ref={pillRef} className="relative flex-1 space-y-1">
        <span aria-hidden="true" style={pillStyle} className={`absolute left-0 top-0 rounded-full border pointer-events-none ${dark ? 'bg-white/10 border-white/15' : 'bg-forest/[0.07] border-forest/10'}`} />
        {items.filter(i => i.id !== 'profile').map((item) => {
          const Icon = icons[item.icon];
          const isActive = activeTab === item.id;
          return (
            <button key={item.id} onClick={() => onTabChange(item.id)} data-pill-active={isActive}
              className={`relative w-full flex items-center gap-3 px-4 py-3 rounded-full text-left transition-colors min-h-[44px] ${
                isActive
                  ? dark
                    ? 'text-forest'
                    : 'text-forest'
                  : dark ? 'text-dk-text-secondary hover:text-dk-text hover:bg-dk-surface-2' : 'text-charcoal-muted hover:text-charcoal hover:bg-cream-dark/40'
              }`} id={`sidebar-${item.id}`}>
              <Icon size={20} className="relative z-10" />
              <span className={`relative z-10 text-[14px] ${isActive ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Theme toggle */}
      <button onClick={toggleTheme}
        className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-left transition min-h-[44px] mb-1 ${
          dark ? 'text-dk-text-secondary hover:text-dk-text hover:bg-dk-surface-2' : 'text-charcoal-muted hover:text-charcoal hover:bg-cream-dark/40'
        }`} id="sidebar-theme-toggle">
        {dark ? <Sun size={20} /> : <Moon size={20} />}
        <span className="text-[14px] font-medium">{dark ? 'Light Mode' : 'Dark Mode'}</span>
      </button>

      {/* User card with popover trigger */}
      <div className={`border-t pt-4 mt-2 ${dark ? 'border-dk-border' : 'border-cream-dark'}`} ref={popoverRef}>
        {/* Popover menu — opens above user card */}
        <AnimatePresence>
          {popoverOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              transition={{ duration: 0.18 }}
              className={`solid-menu mb-2 rounded-2xl border overflow-hidden shadow-lg ${
                dark ? 'bg-dk-surface-2 border-dk-border' : 'bg-white border-cream-dark shadow-[var(--shadow-elevated)]'
              }`}
              id="user-popover"
            >
              <button
                onClick={() => { onTabChange('profile'); setPopoverOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors min-h-[44px] ${
                  dark ? 'text-dk-text-secondary hover:text-dk-text hover:bg-dk-surface' : 'text-charcoal-light hover:text-charcoal hover:bg-cream-dark/40'
                }`}
                id="popover-profile"
              >
                <User size={16} />
                <span className="text-[13px] font-medium">Profile</span>
              </button>
              <div className={`h-px ${dark ? 'bg-dk-border' : 'bg-cream-dark'}`} />
              {user?.role !== 'ADMIN' && (
                <>
                  <button
                    onClick={() => { if (onFeedbackClick) onFeedbackClick(); setPopoverOpen(false); }}
                    className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors min-h-[44px] ${
                      dark ? 'text-dk-text-secondary hover:text-dk-text hover:bg-dk-surface' : 'text-charcoal-light hover:text-charcoal hover:bg-cream-dark/40'
                    }`}
                    id="popover-feedback"
                  >
                    <MessageSquare size={16} />
                    <span className="text-[13px] font-medium">Send Feedback</span>
                  </button>
                  <button
                    onClick={() => { if (onContactClick) onContactClick(); setPopoverOpen(false); }}
                    className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors min-h-[44px] ${
                      dark ? 'text-dk-text-secondary hover:text-dk-text hover:bg-dk-surface' : 'text-charcoal-light hover:text-charcoal hover:bg-cream-dark/40'
                    }`}
                    id="popover-contact"
                  >
                    <HelpCircle size={16} />
                    <span className="text-[13px] font-medium">Contact us</span>
                  </button>
                  <div className={`h-px ${dark ? 'bg-dk-border' : 'bg-cream-dark'}`} />
                </>
              )}
              <button
                onClick={() => { setPopoverOpen(false); if (onLogout) onLogout(); }}
                className="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors min-h-[44px] text-rose hover:bg-rose/8"
                id="popover-logout"
              >
                <LogOut size={16} />
                <span className="text-[13px] font-medium">Logout</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* User card trigger */}
        <button
          onClick={() => setPopoverOpen(!popoverOpen)}
          className={`w-full flex items-center gap-3 px-2 py-2 rounded-xl transition-colors ${
            dark ? 'hover:bg-dk-surface-2' : 'hover:bg-cream-dark/40'
          }`}
          id="sidebar-user-trigger"
        >
          <img src={user.avatar} alt={user.name}
            className={`w-10 h-10 rounded-full ring-2 ring-forest/10 ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`} />
          <div className="flex-1 min-w-0 text-left">
            <p className="text-sm font-semibold truncate">{user.fullName}</p>
            <p className={`text-[11px] truncate ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{user.designation}</p>
          </div>
        </button>
      </div>
    </aside>
  );
}
