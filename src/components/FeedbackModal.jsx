import { useState } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import Portal from '@/components/Portal';
import useBackToClose from '@/utils/useBackToClose';
import { X, MessageSquare, Send } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';

export default function FeedbackModal({ isOpen, onClose }) {
  useBackToClose(isOpen, onClose);
  const { dark } = useTheme();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;

    setSubmitting(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE_URL}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ subject: subject.trim(), message: message.trim() }),
      });

      if (res.ok) {
        setSubmitted(true);
        setTimeout(() => {
          setSubject('');
          setMessage('');
          setSubmitted(false);
          onClose();
        }, 2000);
      } else {
        const err = await res.json().catch(() => ({}));
        setError(err.error || 'Failed to submit feedback');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Portal>
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
          id="feedback-modal-overlay"
        >
          <motion.div
            initial={{ y: 60, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 60, opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className={`w-full max-w-md rounded-3xl shadow-2xl border overflow-hidden ${
              dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark'
            }`}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className={`flex items-center justify-between px-6 py-4 border-b ${
              dark ? 'border-dk-border' : 'border-cream-dark'
            }`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  dark ? 'bg-forest/20' : 'bg-forest/10'
                }`}>
                  <MessageSquare size={18} className="text-forest" />
                </div>
                <h3 className="font-display font-bold text-lg">Send Feedback</h3>
              </div>
              <button onClick={onClose} className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                dark ? 'hover:bg-dk-surface-2' : 'hover:bg-cream-dark/60'
              }`} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6">
              {submitted ? (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                  className="text-center py-6"
                >
                  <div className="text-5xl mb-3">🎉</div>
                  <h3 className="font-display font-bold text-xl text-forest">Thank you!</h3>
                  <p className={`text-sm mt-1 ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>
                    Your feedback helps us improve BuddyLift.
                  </p>
                </motion.div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {error && (
                    <div className="p-2.5 rounded-xl bg-rose/10 border border-rose/20 text-rose text-xs text-center">
                      {error}
                    </div>
                  )}

                  <div>
                    <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${
                      dark ? 'text-dk-text-muted' : 'text-charcoal-muted'
                    }`}>Subject</label>
                    <input
                      type="text"
                      value={subject}
                      onChange={e => setSubject(e.target.value)}
                      placeholder="e.g. Feature request, Bug report..."
                      maxLength={255}
                      className={`w-full px-4 py-3 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 transition-all ${
                        dark
                          ? 'bg-dk-bg border-dk-border text-dk-text placeholder:text-dk-text-muted'
                          : 'bg-cream/50 border-cream-dark text-charcoal placeholder:text-charcoal-muted/60'
                      }`}
                      id="feedback-subject"
                    />
                  </div>

                  <div>
                    <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${
                      dark ? 'text-dk-text-muted' : 'text-charcoal-muted'
                    }`}>Message</label>
                    <textarea
                      value={message}
                      onChange={e => setMessage(e.target.value)}
                      placeholder="Tell us what's on your mind..."
                      maxLength={2000}
                      rows={4}
                      className={`w-full px-4 py-3 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 transition-all resize-none ${
                        dark
                          ? 'bg-dk-bg border-dk-border text-dk-text placeholder:text-dk-text-muted'
                          : 'bg-cream/50 border-cream-dark text-charcoal placeholder:text-charcoal-muted/60'
                      }`}
                      id="feedback-message"
                    />
                    <p className={`text-[10px] text-right mt-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'}`}>
                      {message.length}/2000
                    </p>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={submitting || !subject.trim() || !message.trim()}
                    className={`w-full py-3.5 rounded-2xl gradient-forest text-white font-display font-bold text-[14px] shadow-lg hover:shadow-xl transition-shadow min-h-[48px] flex items-center justify-center gap-2 ${
                      (submitting || !subject.trim() || !message.trim()) ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                    id="feedback-submit-btn"
                  >
                    {submitting ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <Send size={15} />
                        Submit Feedback
                      </>
                    )}
                  </motion.button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </Portal>
  );
}
