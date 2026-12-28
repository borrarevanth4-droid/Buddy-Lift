/**
 * The BuddyLift logo. "wordmark" is the name and arrow; "full" adds "An Initiative by 100 Buddies".
 * The dark-mode file swaps the navy for off-white; tone="light" forces it (for dark backgrounds).
 */
export default function Logo({ variant = 'wordmark', tone = 'auto', className = 'h-8' }) {
  const file = variant === 'full' ? 'logo' : 'logo-wordmark';
  const darkFile = variant === 'full' ? 'logo-dark' : 'logo-dark-wordmark';
  // loading="lazy": a copy that is hidden (the other theme, or the other screen size) is never
  // downloaded; browsers skip lazy images that aren't displayed.
  if (tone === 'light') return <img src={`/${darkFile}.png`} alt="BuddyLift" loading="lazy" decoding="async" className={`w-auto ${className}`} draggable={false} />;
  return (
    <>
      <img src={`/${file}.png`} alt="BuddyLift" loading="lazy" decoding="async" className={`w-auto dark:hidden ${className}`} draggable={false} />
      <img src={`/${darkFile}.png`} alt="BuddyLift" loading="lazy" decoding="async" className={`w-auto hidden dark:block ${className}`} draggable={false} />
    </>
  );
}
