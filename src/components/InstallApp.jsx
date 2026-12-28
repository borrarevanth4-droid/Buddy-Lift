'use client';

import { useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { CheckCircle2, Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import Portal from '@/components/Portal';
import useBackToClose from '@/utils/useBackToClose';

/** Which device this is, and whether BuddyLift is already open as the installed app. */
function detect() {
  if (typeof window === 'undefined') return { ios: false, android: false, installed: false };
  const ua = navigator.userAgent || '';
  // iPad on iOS 13+ says it's a Mac; touch tells them apart.
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const installed = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  return { ios, android: /Android/i.test(ua), installed };
}

/**
 * Profile → Get the app. "Install on Android" opens Chrome's own install prompt (one tap; the app then
 * opens full screen, without the address bar). Where Chrome hasn't offered it yet, or on another
 * browser, it shows the two menu steps. "Install on iPhone" shows the Safari steps: Apple lets no
 * website install itself, so Share → Add to Home Screen is the only way (it opens full screen too).
 */
export default function InstallApp({ dark }) {
  const [env, setEnv] = useState({ ios: false, android: false, installed: false });
  const [prompt, setPrompt] = useState(null);
  const [guide, setGuide] = useState(null); // 'android' | 'ios' | null
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    setEnv(detect());
    setPrompt(window.__blInstall || null);
    const ready = () => setPrompt(window.__blInstall || null);
    const done = () => { setPrompt(null); setJustInstalled(true); };
    window.addEventListener('bl-install-ready', ready);
    window.addEventListener('bl-installed', done);
    return () => {
      window.removeEventListener('bl-install-ready', ready);
      window.removeEventListener('bl-installed', done);
    };
  }, []);

  const installAndroid = async () => {
    if (!prompt) { setGuide('android'); return; }
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') setJustInstalled(true);
    } catch { setGuide('android'); }
    window.__blInstall = null; // Chrome's offer can be used once
    setPrompt(null);
  };

  const muted = dark ? 'text-dk-text-muted' : 'text-charcoal-muted';
  const btn = (primary) => `flex-1 min-w-0 h-12 px-3 rounded-full text-[14px] font-semibold flex items-center justify-center gap-2 border transition-colors ${
    primary ? 'gradient-forest text-white border-transparent'
      : dark ? 'border-dk-border text-dk-text hover:bg-dk-surface-2' : 'border-cream-dark text-charcoal hover:bg-white'}`;

  if (env.installed || justInstalled) {
    return (
      <div className="flex items-center gap-3 py-1" id="install-app">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${dark ? 'bg-dk-surface-2 text-emerald-400' : 'bg-cream-dark/60 text-forest'}`}>
          <CheckCircle2 size={18} />
        </div>
        <div className="flex-1">
          <p className="text-[14px] font-medium">BuddyLift app</p>
          <p className={`text-[12.5px] ${muted}`}>{justInstalled && !env.installed ? 'Installed. Open it from your home screen.' : "You're using the installed app."}</p>
        </div>
      </div>
    );
  }

  return (
    <div id="install-app">
      <div className="flex items-center gap-3 py-1 mb-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${dark ? 'bg-dk-surface-2 text-dk-text-secondary' : 'bg-cream-dark/60 text-charcoal-muted'}`}>
          <Smartphone size={18} />
        </div>
        <div className="flex-1">
          <p className="text-[14px] font-medium">Get the app</p>
          <p className={`text-[12.5px] ${muted}`}>Opens full screen from your home screen, like any app. Free, no app store.</p>
        </div>
      </div>
      <div className="flex gap-2.5">
        <button type="button" onClick={installAndroid} className={btn(!env.ios)} id="install-android">
          <Download size={16} className="shrink-0" /> <span className="truncate">Install on Android</span>
        </button>
        <button type="button" onClick={() => setGuide('ios')} className={btn(env.ios)} id="install-ios">
          <PlusSquare size={16} className="shrink-0" /> <span className="truncate">Install on iPhone</span>
        </button>
      </div>
      {guide && <InstallGuide kind={guide} dark={dark} onClose={() => setGuide(null)} />}
    </div>
  );
}

const STEPS = {
  ios: {
    title: 'Install on iPhone',
    note: (host) => `Open ${host} in Safari on your iPhone or iPad, then:`,
    steps: [
      { icon: Share, text: <>Tap <strong>Share</strong> (the square with an arrow) in the toolbar.</> },
      { icon: PlusSquare, text: <>Scroll and tap <strong>Add to Home Screen</strong>.</> },
      { icon: CheckCircle2, text: <>Tap <strong>Add</strong>. BuddyLift appears on your home screen and opens full screen.</> },
    ],
  },
  android: {
    title: 'Install on Android',
    note: (host) => `Open ${host} in Chrome, then:`,
    steps: [
      { icon: MoreVertical, text: <>Tap the <strong>⋮ menu</strong> at the top right.</> },
      { icon: Download, text: <>Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).</> },
      { icon: CheckCircle2, text: <>Tap <strong>Install</strong>. BuddyLift appears with your apps and opens full screen.</> },
    ],
  },
};

function InstallGuide({ kind, dark, onClose }) {
  useBackToClose(true, onClose);
  const g = STEPS[kind];
  const host = typeof window === 'undefined' ? 'BuddyLift' : window.location.host;
  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
        <motion.div role="dialog" aria-modal="true" aria-label={g.title}
          initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          onClick={(e) => e.stopPropagation()}
          className={`w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] ${dark ? 'bg-dk-surface text-dk-text' : 'bg-white text-charcoal'}`}>
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-display font-bold text-lg">{g.title}</h3>
            <button type="button" onClick={onClose} aria-label="Close" className={`p-2 rounded-full ${dark ? 'hover:bg-dk-surface-2' : 'hover:bg-cream-dark/50'}`}>
              <X size={18} />
            </button>
          </div>
          <p className={`text-[13px] mb-4 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>{g.note(host)}</p>
          <ol className="space-y-3">
            {g.steps.map(({ icon: Icon, text }, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[13px] font-bold ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark/60'}`}>{i + 1}</span>
                <span className="text-[14px] leading-relaxed pt-1 flex-1">{text}</span>
                <Icon size={18} className={`shrink-0 mt-1.5 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
              </li>
            ))}
          </ol>
          <button type="button" onClick={onClose} className="mt-5 w-full h-12 rounded-full gradient-forest text-white font-semibold text-[15px]">Got it</button>
        </motion.div>
      </div>
    </Portal>
  );
}
