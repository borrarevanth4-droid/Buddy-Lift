'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, XCircle, X } from 'lucide-react';

/**
 * In-app pop-ups instead of the browser's confirm()/alert() boxes.
 *
 *   const { confirm, notify } = useDialog();
 *   if (!(await confirm({ title: 'Block Asha?', message: '…', confirmLabel: 'Block', tone: 'danger' }))) return;
 *   notify('Setup link sent.', 'success');      // tones: success | error | info
 */
const DialogContext = createContext(null);

export const useDialog = () => useContext(DialogContext);

const TOAST_MS = 3500;

const TOAST_STYLE = {
  success: { icon: CheckCircle2, cls: 'bg-forest text-white' },
  error: { icon: XCircle, cls: 'bg-rose text-white' },
  info: { icon: Info, cls: 'bg-charcoal text-white dark:bg-dk-surface-2 dark:text-dk-text' },
};

export default function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null); // { title, message, confirmLabel, cancelLabel, tone, resolve }
  const [toasts, setToasts] = useState([]);
  const confirmButton = useRef(null);
  const nextId = useRef(0);

  const confirm = useCallback(
    (options) => new Promise((resolve) => setDialog({ confirmLabel: 'OK', cancelLabel: 'Cancel', tone: 'default', ...options, resolve })),
    [],
  );

  const close = useCallback((answer) => {
    setDialog((d) => {
      d?.resolve(answer);
      return null;
    });
  }, []);

  const notify = useCallback((message, tone = 'info') => {
    if (!message) return;
    const id = ++nextId.current;
    setToasts((list) => [...list.slice(-2), { id, message, tone }]); // at most 3 on screen
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), TOAST_MS);
  }, []);

  // Esc cancels, Enter confirms; focus the main button when the dialog opens.
  useEffect(() => {
    if (!dialog) return undefined;
    confirmButton.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, close]);

  const danger = dialog?.tone === 'danger';
  const warning = dialog?.tone === 'warning';

  return (
    <DialogContext.Provider value={{ confirm, notify }}>
      {children}

      <AnimatePresence>
        {dialog && (
          <motion.div key="dialog" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => close(false)}>
            <motion.div role="alertdialog" aria-modal="true" aria-labelledby="app-dialog-title" aria-describedby="app-dialog-message"
              initial={{ scale: 0.95, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 8 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl p-6 shadow-2xl border bg-white border-cream-dark text-charcoal dark:bg-dk-surface dark:border-dk-border dark:text-dk-text">
              <div className="flex gap-3.5">
                {(danger || warning) && (
                  <div className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center ${danger ? 'bg-rose/10 text-rose' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'}`}>
                    <AlertTriangle size={20} />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 id="app-dialog-title" className="font-display font-bold text-lg leading-snug">{dialog.title}</h2>
                  {dialog.message && (
                    <p id="app-dialog-message" className="mt-1.5 text-sm whitespace-pre-line text-charcoal-muted dark:text-dk-text-secondary">{dialog.message}</p>
                  )}
                </div>
              </div>
              <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button type="button" onClick={() => close(false)}
                  className="min-h-[44px] px-5 rounded-xl text-sm font-semibold border border-cream-dark text-charcoal-muted hover:bg-cream dark:border-dk-border dark:text-dk-text-secondary dark:hover:bg-dk-surface-2">
                  {dialog.cancelLabel}
                </button>
                <button type="button" ref={confirmButton} onClick={() => close(true)}
                  className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold text-white shadow-sm ${danger ? 'bg-rose hover:opacity-90' : warning ? 'bg-amber-600 hover:bg-amber-700' : 'gradient-forest hover:shadow-md'}`}>
                  {dialog.confirmLabel}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[210] flex flex-col items-center gap-2 w-[min(92vw,26rem)] pointer-events-none" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => {
            const { icon: Icon, cls } = TOAST_STYLE[t.tone] || TOAST_STYLE.info;
            return (
              <motion.div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
                className={`pointer-events-auto w-full flex items-start gap-2.5 px-4 py-3 rounded-2xl shadow-lg text-sm font-medium ${cls}`}>
                <Icon size={18} className="shrink-0 mt-px" />
                <span className="flex-1">{t.message}</span>
                <button type="button" aria-label="Dismiss" onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))} className="shrink-0 opacity-70 hover:opacity-100">
                  <X size={16} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </DialogContext.Provider>
  );
}
