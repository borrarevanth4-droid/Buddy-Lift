/**
 * A round avatar with the person's initials, drawn as an inline SVG (data: URL). Replaces
 * ui-avatars.com: no request to another site (faster on slow networks) and members' names
 * are no longer sent outside BuddyLift. Same name → same colour. Works on server and client.
 */
const COLORS = ['#1F6F5C', '#2F5D8A', '#7A4E9E', '#B4543A', '#3E7C3A', '#8A6A1F', '#A23B6B', '#2E7D86'];

export function initialsAvatar(name, fallback = 'U') {
  const words = String(name || fallback).trim().split(/\s+/).filter(Boolean);
  const raw = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || fallback).slice(0, 2);
  // Letters and digits only, so nothing from the name can break out of the SVG.
  const initials = (raw.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '') || fallback.slice(0, 1)).slice(0, 2);
  let h = 0;
  for (const ch of String(name || fallback)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const bg = COLORS[h % COLORS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" fill="${bg}"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="26" font-weight="600" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Cartoon avatars a member can pick on the Profile page.
export const presetAvatars = [
  'https://api.dicebear.com/9.x/notionists/svg?seed=Felix&backgroundColor=d1d4f9',
  'https://api.dicebear.com/9.x/notionists/svg?seed=Zoe&backgroundColor=c0aede',
  'https://api.dicebear.com/9.x/notionists/svg?seed=Leo&backgroundColor=b6e3f4',
  'https://api.dicebear.com/9.x/notionists/svg?seed=Mia&backgroundColor=ffd5dc',
  'https://api.dicebear.com/9.x/notionists/svg?seed=Luna&backgroundColor=d1f4d1',
  'https://api.dicebear.com/9.x/notionists/svg?seed=Rex&backgroundColor=ffdfbf',
];
