'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { installNavHistory } from '@/utils/navHistory';
import { useRouter, usePathname } from 'next/navigation';
import API_BASE_URL from '@/utils/apiConfig';
import useAutoRefresh from '@/utils/useAutoRefresh';
import NetworkStatus from '@/components/NetworkStatus';
import { initialsAvatar } from '@/utils/avatar';
import { timeoutSignal } from '@/utils/timeoutSignal';

const UserContext = createContext();

export const useUser = () => useContext(UserContext);

// Pages that work without signing in.
const PUBLIC_PATHS = ['/login', '/set-password'];
const isPublicPath = (p) => PUBLIC_PATHS.some((base) => p === base || p.startsWith(base + '/') || p.startsWith(base + '?'));

// Number every history entry from the first moment, so the in-app Back button knows if there's a page to go back to.
installNavHistory();

/** Dark class on <html>, and the browser / installed-app bar colour to match. */
function applyTheme(isDark) {
  document.documentElement.classList.toggle('dark', isDark);
  const color = isDark ? '#0F0F0F' : '#F5FAFA';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
}

export default function UserProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [dark, setDark] = useState(false);
  const [privacyBlur, setPrivacyBlur] = useState(false);

  // Theme: the member's choice if they made one, else the phone's / computer's setting (and it
  // follows that setting live). The status bar colour of the installed app follows too.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      let saved = null;
      try { saved = localStorage.getItem('bl-theme'); } catch { /* private mode */ }
      const isDark = saved ? saved === 'dark' : media.matches;
      setDark(isDark);
      applyTheme(isDark);
    };
    apply();
    media.addEventListener?.('change', apply);
    return () => media.removeEventListener?.('change', apply);
  }, []);

  const toggleTheme = () => {
    setDark((prev) => {
      const newDark = !prev;
      try { localStorage.setItem('bl-theme', newDark ? 'dark' : 'light'); } catch { /* private mode */ }
      applyTheme(newDark);
      return newDark;
    });
  };

  // Privacy Guard
  useEffect(() => {
    const handleVisibilityChange = () => {
      setPrivacyBlur(document.visibilityState === 'hidden');
    };
    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', () => setPrivacyBlur(true));
    window.addEventListener('focus', () => setPrivacyBlur(false));
    return () => {
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', () => setPrivacyBlur(true));
      window.removeEventListener('focus', () => setPrivacyBlur(false));
    };
  }, []);

  const toUserData = (uData) => ({
          ...uData,
          name: uData.fullName,
          avatar: uData.avatarUrl || initialsAvatar(uData.fullName),
          title: uData.designation || 'Member',
          company: uData.currentCompany || 'Network',
          skills: uData.skills ? (typeof uData.skills === 'string' ? JSON.parse(uData.skills) : uData.skills) : [],
          resumeFile: uData.resumeFileUrl || '',
          membership: uData.isLegacyMember ? 'Legacy Buddy' : 'Standard Member',
          invitationCode: uData.invitationCode || null,
          createdAt: uData.createdAt || null,
          referralsGiven: uData.referralsGiven || 0,
          referralsReceived: uData.referralsReceived || 0,
          trustScore: uData.trustScore || 0
  });

  const fetchUser = async ({ fresh = false } = {}) => {
    if (typeof window === 'undefined') return;
    try {
      // Slow or flaky networks: retry a timed-out request twice before giving up.
      let res = null;
      for (let attempt = 0; attempt < 3 && !res; attempt++) {
        try {
          // `fresh`: a new address, so the answer preloaded when the page opened (maybe another account's) is never reused.
          res = await fetch(`${API_BASE_URL}/api/users/me${fresh ? `?t=${Date.now()}` : ''}`, { signal: timeoutSignal(15_000), ...(fresh ? { cache: 'no-store' } : {}) });
        } catch {
          if (attempt < 2) await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      if (res && res.ok) {
        const userData = toUserData(await res.json());
        setUser(userData);
        setIsAuthenticated(true);
        localStorage.setItem('isLoggedIn', 'true');
        return userData;
      }
      setUser(null);
      setIsAuthenticated(false);
      // Only an answer from the server ends the session. If the network failed, keep the flag
      // so the next visit tries again instead of forgetting the sign-in.
      if (res) localStorage.removeItem('isLoggedIn');
      if (!isPublicPath(pathname)) router.push('/login');
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  // Load the session user once. (This used to re-fetch /api/users/me on every page change.)
  useEffect(() => {
    if (localStorage.getItem('isLoggedIn') === 'true') fetchUser();
    else setIsLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the profile current (approval, membership, blocked) without a refresh. A network blip keeps
  // the person signed in; only an ended session (401/403) signs them out.
  useAutoRefresh(async () => {
    if (!user) return;
    const res = await fetch(`${API_BASE_URL}/api/users/me?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      // Only when something changed: a new user object redraws every screen that reads it.
      const fresh = toUserData(await res.json());
      setUser((prev) => (prev && JSON.stringify(prev) === JSON.stringify(fresh) ? prev : fresh));
    } else if (res.status === 401 || res.status === 403) {
      localStorage.removeItem('isLoggedIn');
      setIsAuthenticated(false);
      setUser(null);
    }
  }, 60_000);

  // Signed out on a member page: go to the login page.
  useEffect(() => {
    if (!isLoading && !user && !isPublicPath(pathname)) router.push('/login');
  }, [isLoading, user, pathname, router]);

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, { method: 'POST' });
    } catch (e) {
      console.error('Logout failed:', e);
    }
    localStorage.removeItem('isLoggedIn');
    setIsAuthenticated(false);
    setUser(null);
    // Onboarding drafts (name, phone…) don't outlive the session on a shared device.
    try { Object.keys(localStorage).filter((k) => k.startsWith('bl-onboarding:') || k.startsWith('bl-feed-filters:')).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
    // A fresh page load: the next person to sign in on this device starts with nothing remembered.
    window.location.replace('/login');
  };

  return (
    <UserContext.Provider value={{ user, setUser, isAuthenticated, isLoading, fetchUser, handleLogout, dark, toggleTheme }}>
      {/* No solid background here: the page colour and its soft light come from <body> (globals.css). */}
      <div className={`transition-colors duration-300 ${dark ? 'text-dk-text' : 'text-charcoal'} min-h-screen`}>
        <NetworkStatus />
        {children}
        
        {isLoading && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-cream dark:bg-dk-bg">
            <div className="animate-spin w-10 h-10 border-4 border-forest border-t-transparent rounded-full"></div>
          </div>
        )}
      </div>


    </UserContext.Provider>
  );
}
