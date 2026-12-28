import { useEffect, useRef, useState } from 'react';
import { Home, Activity, PlusCircle, User, Briefcase, Shield, BarChart3, MessageSquare, CreditCard } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';

const IDLE_MS = 3500;       // shrink after this long without scrolling or touching it
const SCROLL_STEP = 10;     // px of scroll that count as a direction
const COMPACT_SCALE = 0.86; // small size (tabs stay ≥ 44 px tall to tap)

const icons = { Home, Activity, PlusCircle, User, Briefcase, Shield, BarChart3, MessageSquare, CreditCard };

/**
 * Phone tab bar: a floating glass pill (iOS style) instead of a full-width bar, so the page shows
 * around it and nothing sits flush under it. The highlight moves the moment a tab is tapped, before
 * the next page has loaded, so switching feels instant.
 *
 * It shrinks out of the way while you scroll down or leave it alone for a few seconds, and comes back
 * to full size when you scroll up, touch it or switch tabs. Only a transform and opacity animate (no
 * layout), so the page never jumps, and a tap on the small bar still opens that tab.
 *
 * The highlight is one pill slid by the tab's index (a CSS transform), not a measured layout
 * animation: those mis-measure inside a fixed bar while the page scrolls to the top, and the pill
 * jumped. The tapped tab stays highlighted until that page has opened, so quick taps don't bounce
 * the pill back through the previous tab.
 */
export default function BottomNav({ items, activeTab, onTabChange }) {
  const { dark } = useTheme();
  const [tapped, setTapped] = useState(null);
  // Forget the tap once its page is open, or after 4 s if the navigation never finished.
  useEffect(() => {
    if (!tapped) return undefined;
    if (tapped === activeTab) { setTapped(null); return undefined; }
    const t = setTimeout(() => setTapped(null), 4000);
    return () => clearTimeout(t);
  }, [tapped, activeTab]);
  const current = tapped || activeTab;

  // ── Shrink while scrolling down or idle; full size while in use ──
  const [compact, setCompact] = useState(false);
  const holdUntil = useRef(0); // no shrinking before this time (just touched / just switched)
  const idleTimer = useRef(null);
  const armIdle = () => {
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      if (Date.now() >= holdUntil.current) setCompact(true);
      else armIdle();
    }, IDLE_MS);
  };
  const expand = (holdMs) => {
    holdUntil.current = Date.now() + holdMs;
    setCompact(false);
    armIdle();
  };
  // A new page: full size, and ignore the scroll-to-top the page change makes.
  useEffect(() => { expand(900); }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let lastY = Math.max(0, window.scrollY);
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        // Clamp: iPhone's bounce past the top or bottom must not count as scrolling.
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const y = Math.min(Math.max(0, window.scrollY), max);
        const d = y - lastY;
        if (Math.abs(d) < SCROLL_STEP) return; // tiny wobbles don't toggle it
        lastY = y;
        armIdle();
        if (Date.now() < holdUntil.current) return;
        if (d > 0 && y > 48) setCompact(true);
        else if (d < 0) setCompact(false);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      clearTimeout(idleTimer.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tabs = items.filter(i => i.id !== 'profile');
  const index = tabs.findIndex(i => i.id === current);

  return (
    <nav className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] z-40 lg:hidden w-[calc(100%-24px)] max-w-md" id="bottom-nav"
      data-compact={compact ? 'true' : 'false'}
      onPointerDown={() => expand(1500)} onFocus={() => expand(1500)}>
      <div className={`glass-chrome rounded-full border p-1.5 ${dark ? 'shadow-[0_10px_36px_rgba(0,0,0,0.45)]' : 'shadow-[0_10px_36px_rgba(7,59,76,0.18)]'}`}
        style={{
          transform: compact ? `scale(${COMPACT_SCALE})` : 'scale(1)',
          transformOrigin: '50% 100%',
          transition: 'transform 380ms cubic-bezier(0.32, 0.72, 0, 1)',
          willChange: 'transform',
        }}>
        <div className="relative flex items-center justify-between">
          {/* The sliding highlight (hidden on pages that aren't a tab, such as Profile) */}
          <div aria-hidden="true"
            className={`absolute top-0 left-0 h-full rounded-full pointer-events-none ${index < 0 ? 'opacity-0' : 'opacity-100'} ${
              dark ? 'bg-white/10 ring-1 ring-white/15' : 'bg-white/90 ring-1 ring-forest/5 shadow-[0_2px_10px_rgba(7,59,76,0.10)]'}`}
            style={{
              width: `${100 / tabs.length}%`,
              transform: `translateX(${Math.max(index, 0) * 100}%)`,
              transition: 'transform 340ms cubic-bezier(0.32, 1.25, 0.5, 1), opacity 150ms ease',
              willChange: 'transform',
            }} />
          {tabs.map((item) => {
            const Icon = icons[item.icon];
            const isActive = current === item.id;
            return (
              <button key={item.id}
                onClick={() => { if (item.id !== current) { setTapped(item.id); onTabChange(item.id); } }}
                aria-current={isActive ? 'page' : undefined} aria-label={item.label}
                className="relative flex-1 flex flex-col items-center justify-center gap-0.5 h-[52px] rounded-full min-w-[44px] touch-manipulation select-none"
                id={`nav-${item.id}`}>
                <Icon size={21} strokeWidth={isActive ? 2.3 : 1.9}
                  style={{ transform: compact ? 'translateY(7px) scale(1.08)' : 'none', transition: 'transform 380ms cubic-bezier(0.32, 0.72, 0, 1), color 150ms ease' }}
                  className={`relative z-10 ${
                  isActive ? 'text-forest' : dark ? 'text-dk-text-muted' : 'text-charcoal-muted'
                }`} />
                <span aria-hidden="true"
                  style={{ opacity: compact ? 0 : 1, transform: compact ? 'translateY(6px) scale(0.85)' : 'none', transition: 'opacity 200ms ease, transform 380ms cubic-bezier(0.32, 0.72, 0, 1), color 150ms ease' }}
                  className={`relative z-10 text-[10px] font-semibold whitespace-nowrap ${
                  isActive ? 'text-forest' : dark ? 'text-dk-text-muted' : 'text-charcoal-muted'
                }`}>
                  {item.shortLabel || item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
