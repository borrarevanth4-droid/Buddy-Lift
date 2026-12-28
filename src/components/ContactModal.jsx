'use client';

import { useEffect, useState } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import Portal from '@/components/Portal';
import useBackToClose from '@/utils/useBackToClose';
import { Mail, Send, X } from 'lucide-react';
import API_BASE_URL from '@/utils/apiConfig';
import { useDialog } from '@/components/DialogProvider';

const MAX = 2000;

/**
 * "Contact us" form. Signed-out visitors type their name and email; a signed-in member's come from
 * their account (`user`). Messages appear for admins under Feedback → Contact messages.
 */
export default function ContactModal({ isOpen, onClose, user = null }) {
  useBackToClose(isOpen, onClose);
  const { notify } = useDialog();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // hidden trap for bots
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) setError('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && !sending && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, sending, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    setError('');
    setSending(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(user ? { message, website } : { name, email, message, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not send your message. Please try again.');
      notify(data.message || 'Your message has been sent.', 'success');
      setMessage('');
      if (!user) { setName(''); setEmail(''); }
      onClose();
    } catch (err) {
      setError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
    } finally {
      setSending(false);
    }
  };

  const inputCls = 'w-full h-12 px-4 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 transition-all bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/60 dark:bg-dk-surface-2 dark:border-dk-border dark:text-dk-text dark:placeholder:text-dk-text-muted';
  const labelCls = 'block text-[11px] font-bold uppercase mb-1.5 ml-1 text-charcoal-muted dark:text-dk-text-muted';

  return (
    <Portal>
    <AnimatePresence>
      {isOpen && (
        <motion.div key="contact" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => !sending && onClose()}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="contact-title"
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl border bg-cream border-cream-dark text-charcoal dark:bg-dk-bg dark:border-dk-border dark:text-dk-text">
            <div className="flex items-center justify-between px-6 pt-6">
              <h2 id="contact-title" className="font-display font-bold text-xl flex items-center gap-2">
                <Mail size={20} className="text-forest" /> Contact us
              </h2>
              <button type="button" onClick={onClose} disabled={sending} aria-label="Close"
                className="p-1.5 rounded-full hover:bg-cream-dark text-charcoal-muted dark:hover:bg-dk-surface-2 dark:text-dk-text-muted">
                <X size={20} />
              </button>
            </div>
            <p className="px-6 mt-1 text-sm text-charcoal-muted dark:text-dk-text-secondary">
              Questions, problems signing in, or anything else: send us a message and the BuddyLift team will reply by email.
            </p>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {user ? (
                <p className="text-[13px] px-3.5 py-2.5 rounded-xl bg-white border border-cream-dark dark:bg-dk-surface dark:border-dk-border">
                  Sending as <span className="font-semibold">{user.fullName || user.name}</span> · {user.email}
                </p>
              ) : (
                <>
                  <div>
                    <label htmlFor="contact-name" className={labelCls}>Your name</label>
                    <input id="contact-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120}
                      autoComplete="name" className={inputCls} placeholder="Your full name" />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className={labelCls}>Your email</label>
                    <input id="contact-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={255}
                      autoComplete="email" className={inputCls} placeholder="you@example.com" />
                  </div>
                </>
              )}
              <div>
                <label htmlFor="contact-message" className={labelCls}>Message</label>
                <textarea id="contact-message" value={message} onChange={(e) => setMessage(e.target.value.slice(0, MAX))} required rows={5}
                  className={`${inputCls} h-auto py-3 resize-none`} placeholder="How can we help?" />
                <p className="text-right text-[11px] mt-1 text-charcoal-muted dark:text-dk-text-muted">{message.length}/{MAX}</p>
              </div>
              {/* Bots fill every field; people never see this one. */}
              <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

              {error && <p role="alert" className="text-rose text-sm text-center">{error}</p>}

              <button type="submit" disabled={sending || !message.trim()}
                className="w-full min-h-[48px] rounded-xl gradient-forest text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm hover:shadow-md disabled:opacity-60">
                {sending ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><Send size={15} /> Send message</>}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </Portal>
  );
}
