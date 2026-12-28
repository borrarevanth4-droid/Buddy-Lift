'use client';

import { LazyMotion } from 'framer-motion';

// Pages use the small `m` component (imported as `motion`); the animation code itself (~25 kB)
// downloads alongside the page instead of being part of every page's first JavaScript, which matters
// most on 3G. The download starts as soon as this module runs (not after the first render).
const features = typeof window === 'undefined' ? null : import('./motionFeatures').then((mod) => mod.default);
const loadFeatures = () => features;

export default function MotionProvider({ children }) {
  return <LazyMotion features={loadFeatures}>{children}</LazyMotion>;
}
