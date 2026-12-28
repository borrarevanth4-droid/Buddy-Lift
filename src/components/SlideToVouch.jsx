import { m as motion, useMotionValue, useTransform, animate } from 'framer-motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronsRight, Handshake, RotateCcw } from 'lucide-react';

const KNOB = 48; // px: a circle, the track is a pill of KNOB + 2 * PAD
const PAD = 4;
const SPRING = { type: 'spring', stiffness: 500, damping: 38 };

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * "Slide for a Direct Referral". Drag the knob to the right end to turn it on; drag it back (or tap
 * Undo) to turn it off. Tapping the knob also toggles. Uses pointer events directly, so it follows a
 * finger or mouse 1:1 and doesn't scroll the page on phones (touch-action: none on the knob).
 * Keyboard: the track is a switch (Enter/Space, arrow keys).
 */
export default function SlideToVouch({ on, onChange, dark }) {
  const track = useRef(null);
  const maxRef = useRef(0);
  const drag = useRef(null); // { startX, startPos, moved }
  const [max, setMax] = useState(0);
  const [dragging, setDragging] = useState(false);
  const x = useMotionValue(0);

  // Track width → how far the knob can travel. Re-measured on resize (and when the card animates in).
  useIsoLayoutEffect(() => {
    const el = track.current;
    if (!el) return undefined;
    const measure = () => {
      const m = Math.max(0, el.clientWidth - KNOB - PAD * 2);
      maxRef.current = m;
      setMax(m);
      if (!drag.current) x.set(on ? m : 0);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Follow the state (after a drag, Undo or a key press).
  useEffect(() => {
    if (!drag.current) animate(x, on ? maxRef.current : 0, SPRING);
  }, [on, max, x]);

  const fill = useTransform(x, (v) => v + KNOB + PAD * 2);
  const progress = useTransform(x, (v) => (maxRef.current ? v / maxRef.current : 0));
  const offLabel = useTransform(progress, [0, 0.5], [1, 0]);
  const onLabel = useTransform(progress, [0.5, 1], [0, 1]);

  const onPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { startX: e.clientX, startPos: x.get(), moved: false };
    setDragging(true);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 4) d.moved = true;
    x.set(Math.min(maxRef.current, Math.max(0, d.startPos + dx)));
  };
  const finish = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    const p = maxRef.current ? x.get() / maxRef.current : 0;
    let next = on;
    if (!d.moved) next = !on; // a tap toggles
    else if (!on && p >= 0.7) next = true;
    else if (on && p <= 0.3) next = false;
    animate(x, next ? maxRef.current : 0, SPRING);
    if (next !== on) {
      navigator.vibrate?.(15);
      onChange(next);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange(!on); }
    else if (e.key === 'ArrowRight' && !on) { e.preventDefault(); onChange(true); }
    else if (e.key === 'ArrowLeft' && on) { e.preventDefault(); onChange(false); }
  };

  return (
    <div>
      <div
        ref={track}
        role="switch"
        aria-checked={on}
        aria-label="Direct Referral: I will forward resumes myself"
        tabIndex={0}
        onKeyDown={onKeyDown}
        id="slide-to-vouch"
        style={{ height: KNOB + PAD * 2 }}
        className={`relative rounded-full overflow-hidden select-none border-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
          on ? 'border-emerald-500 bg-emerald-500/10' : dark ? 'border-dk-border bg-dk-surface-2' : 'border-cream-dark bg-cream-dark/40'
        }`}
      >
        {/* Green fill behind the knob */}
        <motion.div style={{ width: fill }} className="absolute inset-y-0 left-0 rounded-full bg-emerald-500/25 pointer-events-none" />

        {/* Off label */}
        <motion.span style={{ opacity: offLabel }}
          className={`absolute inset-0 flex items-center justify-center pl-14 pr-3 text-[13px] sm:text-[14px] font-semibold whitespace-nowrap pointer-events-none ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
          Slide for Direct Referral <ChevronsRight size={18} className="ml-1 animate-pulse" />
        </motion.span>

        {/* On label */}
        <motion.span style={{ opacity: onLabel }}
          className="absolute inset-0 flex items-center pl-4 pr-16 text-[14px] font-bold text-emerald-700 dark:text-emerald-400 pointer-events-none">
          <Check size={16} className="mr-1.5 shrink-0" /> Direct Referral on
        </motion.span>

        {/* Knob */}
        <motion.div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          style={{ x, width: KNOB, top: PAD, bottom: PAD, left: PAD, touchAction: 'none' }}
          className={`absolute rounded-full flex items-center justify-center shadow-md will-change-transform ${
            on ? 'bg-emerald-500' : 'bg-forest dark:bg-emerald-600'
          } ${dragging ? 'cursor-grabbing shadow-lg' : 'cursor-grab'} transition-colors duration-150`}
        >
          {on ? <Check size={20} className="text-white" /> : <Handshake size={20} className="text-white" />}
        </motion.div>
      </div>

      {on && (
        <button type="button" onClick={() => onChange(false)} id="undo-vouch"
          className={`mt-2 h-9 px-4 rounded-full border text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
            dark ? 'border-dk-border text-dk-text-secondary hover:bg-dk-surface-2' : 'border-cream-dark text-charcoal-muted hover:bg-white'
          }`}>
          <RotateCcw size={14} /> Undo
        </button>
      )}
    </div>
  );
}
