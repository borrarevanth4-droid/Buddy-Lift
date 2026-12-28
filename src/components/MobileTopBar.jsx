/**
 * The phone's top bar: Back, logo, light/dark and profile picture. Part of the page itself: no
 * background or line of its own, and it scrolls away with the page (not fixed on top). Below the
 * phone's status bar / notch (safe area).
 */
export default function MobileTopBar({ children }) {
  return (
    <div className="lg:hidden flex items-center justify-between gap-2 mb-3"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}>
      {children}
    </div>
  );
}
