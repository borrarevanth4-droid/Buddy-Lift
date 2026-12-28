'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { m as motion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { canGoBack } from '@/utils/navHistory';

/**
 * iPhone-style Back: a round, see-through glass button with an arrow that slides left when pressed.
 * Goes to the previous step or BuddyLift page (pages with steps or pop-ups keep an entry for each, so
 * Back moves through those first). When there is nothing before this page in the app (opened from a
 * link, typed in, the installed app just started) it goes to `home` instead of leaving the app.
 * A quick double tap counts once.
 */
export default function BackButton({ home, className = '' }) {
  const router = useRouter();
  const busy = useRef(false);

  const goBack = () => {
    if (busy.current) return;
    busy.current = true;
    setTimeout(() => { busy.current = false; }, 500);
    if (canGoBack()) router.back();
    else router.replace(home);
  };

  return (
    <motion.button type="button" onClick={goBack} aria-label="Go back" title="Back" id="back-button"
      whileTap="press" whileHover="hover" initial="rest" animate="rest"
      variants={{ rest: { scale: 1 }, hover: { scale: 1.04 }, press: { scale: 0.88 } }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className={`glass-chrome shrink-0 w-9 h-9 rounded-full border flex items-center justify-center text-charcoal dark:text-dk-text shadow-sm ${className}`}>
      <motion.span className="flex -ml-px"
        variants={{ rest: { x: 0 }, hover: { x: -2 }, press: { x: -5 } }}
        transition={{ type: 'spring', stiffness: 600, damping: 26 }}>
        <ChevronLeft size={22} strokeWidth={2.4} />
      </motion.span>
    </motion.button>
  );
}
