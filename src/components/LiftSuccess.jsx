'use client';
import { useEffect } from 'react';
import { m as motion, useReducedMotion } from 'framer-motion';

/**
 * "Done" animation after a referral is posted, from the BuddyLift arrow (in the spirit of a payment
 * app's tick): a teal disc pops in, the swoosh draws itself upward, the arrowhead snaps on, the
 * arrow lifts once, ripples and sparks go out. Only transform, opacity and stroke animate. With
 * reduced motion it shows the finished mark. A short buzz on phones that support it (Android).
 */
const SPARKS = [[-34, -26], [36, -22], [-40, 10], [42, 14], [-18, -42], [22, -40]];

export default function LiftSuccess({ size = 112 }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return undefined;
    const t = setTimeout(() => { try { navigator.vibrate?.(25); } catch { /* not supported */ } }, 650);
    return () => clearTimeout(t);
  }, [reduce]);

  const at = (delay, rest = {}) => (reduce ? { duration: 0 } : { delay, ...rest });
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label="Referral posted">
      {/* Ripples */}
      {!reduce && [0, 0.18].map((d) => (
        <motion.span key={d} aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-[#1FC2B0]"
          initial={{ scale: 0.7, opacity: 0.7 }} animate={{ scale: 1.7, opacity: 0 }}
          transition={{ delay: 0.55 + d, duration: 0.9, ease: 'easeOut' }} />
      ))}
      {/* Sparks */}
      {!reduce && SPARKS.map(([x, y], i) => (
        <motion.span key={i} aria-hidden="true" className="absolute left-1/2 top-1/2 w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full bg-[#1FC2B0]"
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
          animate={{ x: x * (size / 100), y: y * (size / 100), opacity: [0, 1, 0], scale: [0.4, 1, 0.6] }}
          transition={{ delay: 0.75 + i * 0.03, duration: 0.7, ease: 'easeOut' }} />
      ))}

      <svg viewBox="0 0 64 64" width={size} height={size} className="relative">
        <defs>
          <linearGradient id="lift-disc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2ED3C0" />
            <stop offset="100%" stopColor="#0E8F86" />
          </linearGradient>
        </defs>
        <motion.circle cx="32" cy="32" r="29" fill="url(#lift-disc)"
          style={{ transformOrigin: '32px 32px' }}
          initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }}
          transition={at(0, { type: 'spring', stiffness: 260, damping: 16 })} />
        {/* The arrow: swoosh + head, lifted once after it is drawn */}
        <motion.g initial={false} animate={reduce ? {} : { y: [0, -3.5, 0] }} transition={at(0.95, { duration: 0.45, ease: 'easeOut' })}>
          <motion.path d="M17 46 C 28 44.5, 38 37, 44.5 21" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
            transition={at(0.3, { duration: 0.45, ease: [0.65, 0, 0.35, 1] })} />
          <motion.path d="M36.5 22.5 L 45.5 17 L 48 27" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"
            style={{ transformOrigin: '45.5px 19px' }}
            initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={at(0.72, { type: 'spring', stiffness: 500, damping: 18 })} />
        </motion.g>
      </svg>
    </div>
  );
}
