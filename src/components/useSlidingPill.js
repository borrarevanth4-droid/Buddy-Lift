'use client';

import { useLayoutEffect, useRef, useState } from 'react';

const EASE = 'cubic-bezier(0.32, 1.2, 0.5, 1)';
const same = (a, b) => (!a && !b) || (a && b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

function measure(el) {
  const a = el.querySelector('[data-pill-active="true"]');
  return a ? { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight } : null;
}

/**
 * A highlight that slides to the active button. Put `ref` on a `relative` container, mark the active
 * button with data-pill-active="true", and render <span aria-hidden style={style} className="absolute left-0 top-0 ..." />.
 * Positions come from offsetLeft/offsetTop, which don't change while the page scrolls, so the pill
 * can't jump the way a framer layoutId does inside sticky or fixed bars, or between two tab groups.
 */
export default function useSlidingPill() {
  const ref = useRef(null);
  const [box, setBox] = useState(null);
  const [animate, setAnimate] = useState(false);

  // After every render: the active tab or a label (a count) may have changed.
  useLayoutEffect(() => {
    if (!ref.current) return;
    const next = measure(ref.current);
    setBox((prev) => (same(prev, next) ? prev : next));
  });

  // Window or font size changes.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => { const next = measure(el); setBox((prev) => (same(prev, next) ? prev : next)); });
      ro.observe(el);
      el.querySelectorAll('button').forEach((b) => ro.observe(b));
    }
    // Animate only once the first position is drawn, so the pill doesn't fly in on page load.
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)));
    return () => { ro?.disconnect(); cancelAnimationFrame(id); };
  }, []);

  const style = box
    ? {
        width: box.w,
        height: box.h,
        transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
        transition: animate ? `transform 340ms ${EASE}, width 340ms ${EASE}, height 340ms ${EASE}, opacity 150ms ease` : 'none',
        opacity: 1,
      }
    : { opacity: 0 };

  return [ref, style];
}
