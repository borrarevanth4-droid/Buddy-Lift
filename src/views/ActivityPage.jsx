import { useState, useEffect, useCallback } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import Portal from '@/components/Portal';
import useBackToClose from '@/utils/useBackToClose';
import {
  Clock, CheckCircle2, Shield, Sparkles, Trophy,
  Eye, Star, Inbox, Send, FileText, Mail, XCircle, ChevronDown, ChevronUp, ChevronRight,
  Link2, Lightbulb, ExternalLink, RefreshCw, PartyPopper, HeartCrack, HelpCircle, Check
} from 'lucide-react';
import LinkedInIcon from '@/components/LinkedInIcon';
import { useUser as useTheme } from '@/components/UserProvider';
import { useDialog } from '@/components/DialogProvider';
import { getMatchBadgeClass } from '@/components/BuddyCard';
import API_BASE_URL from '@/utils/apiConfig';
import useSlidingPill from '@/components/useSlidingPill';

// ── Confetti component ───────────────────────────────────────────────────────
function Confetti({ active }) {
  const colors = ['#10B981', '#34D399', '#6EE7B7', '#FCD34D', '#A78BFA', '#F472B6', '#60A5FA'];
  const pieces = Array.from({ length: 60 });
  if (!active) return null;
  return (
    <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
      {pieces.map((_, i) => (
        <motion.div
          key={i}
          initial={{ y: -20, x: `${Math.random() * 100}vw`, opacity: 1, rotate: 0, scale: Math.random() * 0.6 + 0.4 }}
          animate={{ y: '110vh', x: `${Math.random() * 100}vw`, opacity: [1, 1, 0], rotate: Math.random() * 720 - 360 }}
          transition={{ duration: Math.random() * 2 + 1.5, delay: Math.random() * 0.8, ease: 'linear' }}
          className="absolute w-3 h-3 rounded-sm"
          style={{ backgroundColor: colors[i % colors.length] }}
        />
      ))}
    </div>
  );
}

// ── Status configs ───────────────────────────────────────────────────────────
const statusConfig = {
  APPLIED:            { label: 'Applied',        color: 'bg-forest/10 text-forest',        darkColor: 'bg-emerald-400/15 text-emerald-400',  icon: Sparkles },
  RESUME_SHORTLISTED: { label: 'Shortlisted',    color: 'bg-sage-light/50 text-forest',    darkColor: 'bg-emerald-400/20 text-emerald-400',  icon: Star },
  SELECTED:           { label: 'Forwarded',      color: 'bg-forest/10 text-forest',        darkColor: 'bg-emerald-400/15 text-emerald-400',  icon: CheckCircle2 },
  REJECTED:           { label: 'Not selected',   color: 'bg-rose/10 text-rose',            darkColor: 'bg-rose/15 text-rose',                icon: XCircle },
  CLICKED_APPLY:      { label: 'Applied via job link', color: 'bg-blue-500/10 text-blue-600', darkColor: 'bg-blue-400/15 text-blue-400',       icon: ExternalLink },
  JOB_ACHIEVED:       { label: 'Job Achieved 🎉', color: 'bg-amber-400/20 text-amber-600',  darkColor: 'bg-yellow-400/20 text-yellow-400',   icon: Trophy },
  NOT_SELECTED:       { label: 'Not Selected',   color: 'bg-rose/10 text-rose',            darkColor: 'bg-rose/15 text-rose',                icon: XCircle },
};
// The poster's three answers on Incoming Referrals (tick one; can be changed later).
const RESPONSES = [
  { status: 'RESUME_SHORTLISTED', label: 'Shortlisted',
    active: 'bg-sage-light/50 border-forest/30 text-forest', darkActive: 'bg-emerald-400/15 border-emerald-400/30 text-emerald-400' },
  { status: 'SELECTED', label: 'Forwarded',
    active: 'bg-forest/10 border-forest/40 text-forest', darkActive: 'bg-emerald-400/20 border-emerald-400/40 text-emerald-300' },
  { status: 'REJECTED', label: 'Not selected',
    active: 'bg-rose/10 border-rose/40 text-rose', darkActive: 'bg-rose/15 border-rose/40 text-rose' },
];

const defaultStatus = { label: 'In Progress', color: 'bg-gray-100 text-gray-500', darkColor: 'bg-gray-800 text-gray-400', icon: Clock };

// ── Stepper for Direct Referral───────────────────────────────────────────────
const stepperSteps = [
  { label: 'Applied', icon: Send },
  { label: 'Forwarded / Not selected', icon: CheckCircle2 },
];

function TrackerStepper({ currentStep, stepStatus, dark }) {
  return (
    <div className={`mt-4 pt-3 border-t border-dashed px-1 ${dark ? 'border-gray-700' : 'border-cream-medium'}`}>
      <div className="flex items-center justify-between">
        {stepperSteps.map((step, i) => {
          const isCompleted = i < currentStep;
          const isCurrent = i === currentStep;
          const isFinal = i === 1;
          const isRejected = isFinal && isCurrent && stepStatus === 'rejected';
          const isSelected = isFinal && isCurrent && stepStatus === 'selected';

          let nodeColor = dark ? 'bg-gray-800 border-gray-700 text-gray-500' : 'bg-cream-dark border-cream-dark text-charcoal-muted';
          if (isCompleted) nodeColor = dark ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-forest border-forest text-white';
          if (isCurrent && !isFinal) nodeColor = dark ? 'bg-emerald-500 border-emerald-500 text-white ring-4 ring-emerald-500/20' : 'bg-forest border-forest text-white ring-4 ring-forest/20';
          if (isSelected) nodeColor = dark ? 'bg-emerald-500 border-emerald-500 text-white ring-4 ring-emerald-500/20' : 'bg-forest border-forest text-white ring-4 ring-forest/20';
          if (isRejected) nodeColor = dark ? 'bg-rose-500 border-rose-500 text-white ring-4 ring-rose-500/20' : 'bg-rose border-rose text-white ring-4 ring-rose/20';

          let lineColor = dark ? 'bg-gray-700' : 'bg-cream-medium';
          if (isCompleted) lineColor = dark ? 'bg-emerald-500' : 'bg-forest';

          let label = step.label;
          if (isFinal && isCurrent) label = isRejected ? 'Not selected' : 'Forwarded to HR';
          const IconComp = isRejected ? XCircle : step.icon;
          let labelColor = dark ? 'text-gray-500' : 'text-charcoal-muted';
          if (isCompleted || isCurrent) {
            labelColor = isRejected
              ? (dark ? 'text-rose-400 font-semibold' : 'text-rose font-semibold')
              : (dark ? 'text-emerald-400 font-semibold' : 'text-forest font-semibold');
          }

          return (
            <div key={i} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center">
                <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.15 }}
                  className={`w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 transition ${nodeColor}`}>
                  <IconComp size={15} />
                </motion.div>
                <span className={`text-[10px] font-medium mt-1.5 text-center max-w-[80px] leading-tight ${labelColor}`}>{label}</span>
              </div>
              {i < stepperSteps.length - 1 && <div className={`flex-1 h-0.5 mx-2 rounded-full transition-colors ${lineColor}`} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Portal Application Card ──────────────────────────────────────────────────
function PortalAppCard({ app, dark, onRefresh }) {
  const [showModal, setShowModal] = useState(false);
  useBackToClose(showModal, () => { setShowModal(false); setModalStep('question'); });
  const [modalStep, setModalStep] = useState('question'); // 'question' | 'yes-msg' | 'no-msg' | 'noupdate-msg'
  const [submitting, setSubmitting] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [localStatus, setLocalStatus] = useState(app.status);

  const isFinal = localStatus === 'JOB_ACHIEVED' || localStatus === 'NOT_SELECTED';

  const handleOutcome = async (outcome) => {
    setSubmitting(true);
    try {
      if (outcome !== 'NO_UPDATE') {
        const res = await fetch(`${API_BASE_URL}/api/applications/${app.id}/outcome`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ outcome })
        });
        if (res.ok) {
          setLocalStatus(outcome === 'YES' ? 'JOB_ACHIEVED' : 'NOT_SELECTED');
        }
      }

      if (outcome === 'YES') {
        setModalStep('yes-msg');
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 4000);
        setTimeout(() => { setShowModal(false); setModalStep('question'); if (onRefresh) onRefresh(); }, 4500);
      } else if (outcome === 'NO') {
        setModalStep('no-msg');
        setTimeout(() => { setShowModal(false); setModalStep('question'); if (onRefresh) onRefresh(); }, 3000);
      } else {
        setModalStep('noupdate-msg');
        setTimeout(() => { setShowModal(false); setModalStep('question'); }, 2500);
      }
    } catch (err) {
      console.error('Outcome error:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const st = statusConfig[localStatus] || defaultStatus;
  const Icon = st.icon;

  return (
    <>
      <Confetti active={showConfetti} />
      <motion.div
        className={`rounded-2xl border overflow-hidden transition ${
          isFinal ? 'opacity-70' : ''
        } ${dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark/60 shadow-[var(--shadow-card)]'}`}
      >
        {/* Header */}
        <div className="p-4 flex items-center gap-4">
          <img src={app.companyLogo} alt={app.company}
            className={`w-10 h-10 rounded-xl p-1 border shrink-0 ${dark ? 'bg-dk-surface-2 border-dk-border' : 'bg-white border-cream-dark'}`}
            onError={(e) => { e.target.style.display = 'none'; }} />
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold text-[15px]">{app.jobTitle}</h3>
            <p className={`text-[13px] ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>
              {app.company} · via {app.referrerName}
            </p>
            <p className={`text-[11px] mt-0.5 ${dark ? 'text-gray-500' : 'text-charcoal-muted/70'}`}>
              Applied {app.appliedDate}
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-full shrink-0 ${dark ? st.darkColor : st.color}`}>
            <Icon size={12} /> {st.label}
          </span>
        </div>

        {/* Portal label */}
        <div className={`mx-4 mb-3 flex items-center gap-2 px-3 py-2 rounded-xl text-[12px] font-medium ${
          dark ? 'bg-blue-400/10 text-blue-400 border border-blue-400/20' : 'bg-blue-50 text-blue-600 border border-blue-100'
        }`}>
          <ExternalLink size={13} />
          Applied via company portal

        </div>

        {/* Update Progress button */}
        {!isFinal && (
          <div className="px-4 pb-4">
            <motion.button
              whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
              onClick={() => { setShowModal(true); setModalStep('question'); }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl gradient-forest text-white font-display font-semibold text-[14px] shadow-md hover:shadow-lg transition-shadow min-h-[48px]"
              id={`update-progress-${app.id}`}
            >
              <RefreshCw size={15} />
              Update Progress
            </motion.button>
          </div>
        )}

        {/* Final state: dimmed no-click overlay label */}
        {isFinal && (
          <div className={`mx-4 mb-4 flex items-center justify-center gap-2 py-3 rounded-2xl border text-[13px] font-semibold ${
            localStatus === 'JOB_ACHIEVED'
              ? (dark ? 'bg-yellow-400/10 border-yellow-400/20 text-yellow-400' : 'bg-amber-50 border-amber-200 text-amber-700')
              : (dark ? 'bg-rose-400/10 border-rose-400/20 text-rose-400' : 'bg-rose-50 border-rose-100 text-rose-600')
          }`}>
            {localStatus === 'JOB_ACHIEVED' ? <><Trophy size={14} /> Job Achieved</> : <><XCircle size={14} /> Not Selected</>}
          </div>
        )}
      </motion.div>

      {/* Progress Update Modal */}
      <Portal>
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) { setShowModal(false); setModalStep('question'); } }}
          >
            <motion.div
              initial={{ y: 80, opacity: 0, scale: 0.95 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 80, opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className={`w-full max-w-sm p-6 rounded-3xl shadow-2xl border ${
                dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark'
              }`}
              onClick={e => e.stopPropagation()}
            >
              <AnimatePresence mode="wait">
                {/* Question step */}
                {modalStep === 'question' && (
                  <motion.div key="question" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <div className="text-center mb-5">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-3 ${dark ? 'bg-forest/20' : 'bg-forest/10'}`}>
                        <HelpCircle size={26} className="text-forest" />
                      </div>
                      <h3 className="font-display font-bold text-lg">Did you get the job?</h3>
                      <p className={`text-[13px] mt-1.5 ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>
                        Update your progress for <span className="font-semibold">{app.jobTitle}</span>
                      </p>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      <motion.button
                        whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
                        disabled={submitting}
                        onClick={() => handleOutcome('YES')}
                        className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl font-semibold text-[14px] gradient-forest text-white shadow-md hover:shadow-lg transition-shadow min-h-[52px]"
                        id="outcome-yes-btn"
                      >
                        <Trophy size={18} />
                        Yes, I got it! 🎉
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
                        disabled={submitting}
                        onClick={() => handleOutcome('NO')}
                        className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl font-semibold text-[14px] min-h-[52px] border ${
                          dark ? 'bg-rose-500/10 text-rose-400 border-rose-500/20 hover:bg-rose-500/20' : 'bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100'
                        }`}
                        id="outcome-no-btn"
                      >
                        <HeartCrack size={18} />
                        No, not selected
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
                        disabled={submitting}
                        onClick={() => handleOutcome('NO_UPDATE')}
                        className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl font-medium text-[13px] min-h-[52px] ${
                          dark ? 'bg-gray-800 text-gray-400 hover:bg-gray-700' : 'bg-cream-dark/60 text-charcoal-muted hover:bg-cream-dark'
                        }`}
                        id="outcome-noupdate-btn"
                      >
                        <Clock size={16} />
                        Still waiting for update
                      </motion.button>
                    </div>
                  </motion.div>
                )}

                {/* YES message */}
                {modalStep === 'yes-msg' && (
                  <motion.div key="yes-msg" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                    className="text-center py-4">
                    <motion.div
                      animate={{ rotate: [0, -15, 15, -10, 10, 0], scale: [1, 1.3, 1.3, 1.1, 1] }}
                      transition={{ duration: 0.8 }}
                      className="text-6xl mb-4">🎉</motion.div>
                    <h3 className="font-display font-bold text-2xl text-forest mb-2">Congratulations!</h3>
                    <p className={`text-[14px] ${dark ? 'text-gray-300' : 'text-charcoal-light'}`}>
                      You got the job! Your hard work paid off. 🚀
                    </p>
                    <p className={`text-[12px] mt-2 ${dark ? 'text-gray-500' : 'text-charcoal-muted'}`}>
                      Your referrer will be notified of your success.
                    </p>
                  </motion.div>
                )}

                {/* NO message */}
                {modalStep === 'no-msg' && (
                  <motion.div key="no-msg" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="text-center py-4">
                    <div className="text-5xl mb-4">💪</div>
                    <h3 className="font-display font-bold text-xl mb-2">Best of Luck Next Time!</h3>
                    <p className={`text-[14px] ${dark ? 'text-gray-300' : 'text-charcoal-light'}`}>
                      This wasn't your moment, but your next opportunity is just around the corner.
                    </p>
                    <p className={`text-[12px] mt-2 ${dark ? 'text-gray-500' : 'text-charcoal-muted'}`}>
                      Keep going — your network is cheering for you!
                    </p>
                  </motion.div>
                )}

                {/* No Update message */}
                {modalStep === 'noupdate-msg' && (
                  <motion.div key="noupdate-msg" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="text-center py-4">
                    <div className="text-5xl mb-4">⏳</div>
                    <h3 className="font-display font-bold text-xl mb-2">No Worries!</h3>
                    <p className={`text-[14px] ${dark ? 'text-gray-300' : 'text-charcoal-light'}`}>
                      Don't worry — you'll receive an update soon. Hang tight!
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </Portal>
    </>
  );
}

// ── Main ActivityPage ────────────────────────────────────────────────────────
export default function ActivityPage({ outgoing, incoming, onRefresh }) {
  const { dark } = useTheme();
  const { notify } = useDialog();
  // Someone who only posts jobs starts on their applicants, not on an empty list.
  const [tab, setTab] = useState(() => (outgoing.length === 0 && incoming.length > 0 ? 'incoming' : 'outgoing'));
  const [tabPillRef, tabPillStyle] = useSlidingPill();
  const [expandedCards, setExpandedCards] = useState({});
  const [respondingId, setRespondingId] = useState(null); // application whose response is being saved
  const { confirm } = useDialog();

  const toggleCard = (id) => setExpandedCards(p => ({ ...p, [id]: !p[id] }));

  const updateStatus = async (id, newStatus) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/applications/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        if (onRefresh) onRefresh();
        return true;
      }
      const err = await res.json().catch(() => ({}));
      notify(err.message || 'Could not update the status. Please try again.', 'error');
    } catch (e) {
      notify('Network error while updating the status. Please try again.', 'error');
    }
    return false;
  };

  // Tick one of the three responses. Forwarding and "not selected" ask first; all can be changed later.
  const respond = async (inc, status) => {
    if (respondingId) return;
    const name = inc.applicant.name;
    const changing = RESPONSES.some(r => r.status === (inc.status || 'APPLIED'));
    if (status === 'SELECTED' && !(await confirm({
      title: `Forward ${name}?`,
      message: `We'll email ${name} that you've forwarded their resume for ${inc.jobTitle}. You can change your response later.`,
      confirmLabel: 'Forward',
    }))) return;
    if (status === 'REJECTED' && !(await confirm({
      title: `Mark ${name} as not selected?`,
      message: `They'll see "Not selected" for ${inc.jobTitle} in their applications. You can change your response later.`,
      confirmLabel: 'Not selected',
      tone: 'danger',
    }))) return;

    setRespondingId(inc.id);
    const ok = await updateStatus(inc.id, status);
    setRespondingId(null);
    if (ok) {
      const label = RESPONSES.find(r => r.status === status).label;
      notify(`${name}: ${label}${changing ? ' (response changed)' : ''}.`, 'success');
    }
  };

  const groupedIncoming = incoming.reduce((acc, inc) => {
    if (!acc[inc.jobTitle]) acc[inc.jobTitle] = [];
    acc[inc.jobTitle].push(inc);
    return acc;
  }, {});

  // Split outgoing: direct voucher vs portal
  const directApps = outgoing.filter(a => a.status !== 'CLICKED_APPLY' && a.status !== 'JOB_ACHIEVED' && a.status !== 'NOT_SELECTED');
  const portalApps = outgoing.filter(a => ['CLICKED_APPLY', 'JOB_ACHIEVED', 'NOT_SELECTED'].includes(a.status));

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div>
        <motion.h1 initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="font-display font-bold text-xl sm:text-2xl lg:text-3xl">Activity</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className={`text-sm mt-1 ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>
          Track your referral requests and portal applications.
        </motion.p>
      </div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
        ref={tabPillRef} className={`relative flex sm:inline-flex w-full sm:w-auto p-1 rounded-full border ${dark ? 'bg-dk-surface border-dk-border' : 'bg-white/70 border-cream-dark'}`}>
        <span aria-hidden="true" style={tabPillStyle} className="absolute left-0 top-0 rounded-full gradient-forest pointer-events-none" />
        {[
          { id: 'outgoing', label: 'My Applications', short: 'Applied', icon: Send, count: outgoing.length },
          { id: 'incoming', label: 'Incoming Referrals', short: 'Incoming', icon: Inbox, count: incoming.length },
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} data-pill-active={tab === t.id}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors min-h-[44px] ${
              tab === t.id ? 'text-white' : dark ? 'text-gray-400 hover:text-gray-200' : 'text-charcoal-muted hover:text-charcoal'
            }`}>
            <t.icon size={15} className="relative z-10" />
            <span className="relative z-10 sm:hidden">{t.short}</span>
            <span className="relative z-10 hidden sm:inline">{t.label}</span>
            <span className={`relative z-10 text-[11px] font-bold px-1.5 py-0.5 rounded-full ${tab === t.id ? 'bg-white/20' : dark ? 'bg-gray-800' : 'bg-cream-dark'}`}>{t.count}</span>
          </button>
        ))}
      </motion.div>

      <AnimatePresence mode="wait">
        {tab === 'outgoing' ? (
          <motion.div key="outgoing" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="space-y-5">
            {/* Privacy notice */}
            <div className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-[12px] italic ${dark ? 'bg-emerald-400/10 text-gray-400' : 'bg-forest/[0.04] text-charcoal-muted'}`}>
              <Shield size={14} className={`shrink-0 ${dark ? 'text-emerald-400' : 'text-forest-glow'}`} />
              Your applications are private and hidden from the public feed.
            </div>

            {/* Direct Referral applications */}
            {directApps.length > 0 && (
              <div className="space-y-3">
                <p className={`text-[11px] font-bold uppercase tracking-widest px-1 ${dark ? 'text-gray-500' : 'text-charcoal-muted/60'}`}>
                  Direct Referrals
                </p>
                {directApps.map((app, i) => {
                  const isExp = expandedCards[app.id];
                  return (
                    <motion.div key={app.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 5) * 0.04 }}
                      className={`rounded-2xl border overflow-hidden ${dark ? 'bg-dk-surface border-dk-border hover:border-emerald-400/20' : 'bg-white border-cream-dark/60 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)]'}`}>
                      <button onClick={() => toggleCard(app.id)} className="w-full p-4 flex items-center gap-4 text-left cursor-pointer group">
                        <img src={app.companyLogo} alt={app.company}
                          className={`w-10 h-10 rounded-xl p-1 border shrink-0 ${dark ? 'bg-dk-surface-2 border-dk-border' : 'bg-white border-cream-dark'}`}
                          onError={(e) => { e.target.style.display = 'none'; }} />
                        <div className="flex-1 min-w-0">
                          <h3 className="font-display font-semibold text-[15px]">{app.jobTitle}</h3>
                          <p className={`text-[13px] ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>{app.company} · via {app.referrerName}</p>
                          <p className={`text-[11px] mt-1 ${dark ? 'text-gray-500' : 'text-charcoal-muted/70'}`}>
                            Applied {app.appliedDate}
                            {app.jobClosed && app.stepStatus === 'applied' && (
                              <span className={`font-semibold ${dark ? 'text-amber-300' : 'text-amber-700'}`}> · Job closed by the poster</span>
                            )}
                          </p>
                        </div>
                        <span className={`inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-full shrink-0 ${
                          app.stepStatus === 'rejected' ? (dark ? 'bg-rose-400/15 text-rose-400' : 'bg-rose/12 text-rose')
                          : app.stepStatus === 'selected' ? (dark ? 'bg-emerald-400/15 text-emerald-400' : 'bg-sage-light/50 text-forest')
                          : (dark ? 'bg-yellow-400/15 text-yellow-400' : 'bg-amber-light/40 text-amber')
                        }`}>
                          {app.stepStatus === 'rejected' ? <XCircle size={13} /> : app.stepStatus === 'selected' ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                          {app.stepStatus === 'rejected' ? 'Not selected' : app.stepStatus === 'selected' ? 'Forwarded' : 'In Progress'}
                        </span>
                        {isExp ? <ChevronUp size={16} className={`shrink-0 ${dark ? 'text-gray-500' : 'text-charcoal-muted/50'}`} /> : <ChevronDown size={16} className={`shrink-0 ${dark ? 'text-gray-500' : 'text-charcoal-muted/50'}`} />}
                      </button>
                      <AnimatePresence>
                        {isExp && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                            <div className="px-4 pb-4"><TrackerStepper currentStep={app.currentStep} stepStatus={app.stepStatus} dark={dark} /></div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* Portal Applications */}
            {portalApps.length > 0 && (
              <div className="space-y-3">
                <p className={`text-[11px] font-bold uppercase tracking-widest px-1 ${dark ? 'text-gray-500' : 'text-charcoal-muted/60'}`}>
                  Job post applications
                </p>
                {portalApps.map((app, i) => (
                  <motion.div key={app.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 5) * 0.04 }}>
                    <PortalAppCard app={app} dark={dark} onRefresh={onRefresh} />
                  </motion.div>
                ))}
              </div>
            )}

            {outgoing.length === 0 && (
              <div className={`text-center py-16 ${dark ? 'text-gray-500' : 'text-charcoal-muted'}`}>
                <Send size={32} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">No applications yet. Start applying!</p>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div key="incoming" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="space-y-5">
            {Object.keys(groupedIncoming).length > 0 ? (
              Object.entries(groupedIncoming).map(([jobTitle, applicants], idx) => {
                const isJobExpanded = expandedCards[`job-${jobTitle}`];
                return (
                  <motion.div key={jobTitle} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(idx, 5) * 0.04 }}
                    className={`rounded-2xl border overflow-hidden ${dark ? 'bg-dk-surface border-dk-border hover:border-emerald-400/20' : 'bg-white border-cream-dark/60 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)]'}`}>
                    <button onClick={() => toggleCard(`job-${jobTitle}`)} className="w-full p-4 flex items-center gap-4 text-left cursor-pointer group">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${dark ? 'bg-emerald-400/10 text-emerald-400' : 'bg-forest/10 text-forest'}`}>
                        <Inbox size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-display font-semibold text-[15px]">{jobTitle}</h3>
                        <p className={`text-[13px] ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>{applicants.length} Applicant{applicants.length !== 1 && 's'}</p>
                      </div>
                      {isJobExpanded ? <ChevronUp size={16} className={`shrink-0 ${dark ? 'text-gray-500' : 'text-charcoal-muted/50'}`} /> : <ChevronDown size={16} className={`shrink-0 ${dark ? 'text-gray-500' : 'text-charcoal-muted/50'}`} />}
                    </button>
                    
                    <AnimatePresence>
                      {isJobExpanded && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden border-t border-cream-dark/60 dark:border-dk-border">
                          <div className="p-4 space-y-4 bg-cream-light/10 dark:bg-black/10">
                            {applicants.map((inc) => {
                              const rawStatus = inc.status || 'APPLIED';
                              const st = statusConfig[rawStatus] || defaultStatus;
                              const Icon = st.icon;
                              const isPortal = rawStatus === 'CLICKED_APPLY' || rawStatus === 'JOB_ACHIEVED' || rawStatus === 'NOT_SELECTED';
                              return (
                                <div key={inc.id} className={`rounded-xl border p-4 ${dark ? 'bg-dk-surface-2 border-dk-border' : 'bg-white border-cream-medium/50 shadow-sm'}`}>
                                  <div className="flex items-start gap-4">
                                    <img src={inc.applicant.avatar} alt={inc.applicant.name}
                                      className={`w-12 h-12 rounded-full ring-2 ring-forest/10 shrink-0 ${dark ? 'bg-dk-surface-3' : 'bg-cream-dark'}`} />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <h3 className="font-display font-semibold text-[15px]">{inc.applicant.name}</h3>
                                        {inc.applicant.linkedIn && (
                                          <a href={inc.applicant.linkedIn} target="_blank" rel="noopener noreferrer"
                                            className={`shrink-0 p-1 rounded-md transition-colors ${dark ? 'text-blue-400 hover:bg-blue-400/10' : 'text-[#0A66C2] hover:bg-[#0A66C2]/10'}`}>
                                            <LinkedInIcon size={14} />
                                          </a>
                                        )}
                                      </div>
                                      <p className={`text-[13px] ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>{inc.applicant.designation}</p>
                                      <div className={`flex items-center gap-1.5 text-[12px] mt-1 ${dark ? 'text-gray-500' : 'text-charcoal-muted/70'}`}><Mail size={12} /><span>{inc.applicant.email}</span></div>
                                      <p className={`text-[11px] mt-1 ${dark ? 'text-gray-500' : 'text-charcoal-muted/70'}`}>Applied {inc.appliedDate}</p>
                                    </div>
                                    <div className="flex flex-col items-end gap-2 shrink-0">
                                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${dark ? st.darkColor : st.color}`}>
                                        <Icon size={12} />{st.label}
                                      </span>
                                    </div>
                                  </div>
                                  
                                  {!isPortal && (
                                    <div className={`flex flex-wrap gap-2 mt-4 pt-3 border-t ${dark ? 'border-gray-700' : 'border-cream-dark'}`}>
                                      {/* A plain link: phones (iPhone especially) block a tab opened after a download. */}
                                      <a href={`${API_BASE_URL}/api/applications/${inc.id}/resume`} target="_blank" rel="noopener noreferrer"
                                        className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-medium transition-colors min-h-[44px] ${dark ? 'bg-gray-800 text-gray-300 hover:bg-gray-700' : 'bg-cream-dark/50 text-charcoal-muted hover:bg-cream-dark'}`}
                                      >
                                        <FileText size={14} />View Resume
                                      </a>
                                      {/* Your response: tick one; it can be changed later. */}
                                      <div className="basis-full mt-1" role="radiogroup" aria-label={`Your response to ${inc.applicant.name}`}>
                                        <p className={`text-[11px] font-semibold uppercase tracking-wide mb-2 ${dark ? 'text-gray-500' : 'text-charcoal-muted'}`}>
                                          Your response {RESPONSES.some(r => r.status === rawStatus) && <span className="normal-case font-normal tracking-normal">· you can change it any time</span>}
                                        </p>
                                        <div className="grid grid-cols-3 gap-2">
                                          {RESPONSES.map(r => {
                                            const active = rawStatus === r.status;
                                            const busy = respondingId === inc.id;
                                            return (
                                              <button key={r.status} type="button" role="radio" aria-checked={active}
                                                disabled={busy}
                                                onClick={() => !active && respond(inc, r.status)}
                                                className={`flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl text-[12px] sm:text-[13px] font-semibold border transition min-h-[44px] disabled:opacity-60 ${
                                                  active ? (dark ? r.darkActive : r.active) : (dark ? 'border-dk-border text-gray-400 hover:bg-gray-800' : 'border-cream-dark text-charcoal-muted hover:bg-cream-dark/40')
                                                } ${active ? 'cursor-default' : ''}`}>
                                                <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${active ? 'bg-current border-current' : 'border-current opacity-60'}`}>
                                                  {active && <Check size={11} strokeWidth={3} className={dark ? 'text-dk-surface-2' : 'text-white'} />}
                                                </span>
                                                {r.label}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                  
                                  {isPortal && (
                                    <div className={`mt-4 flex items-center gap-2 px-3 py-2.5 rounded-xl text-[12px] font-medium border ${
                                      rawStatus === 'JOB_ACHIEVED'
                                        ? (dark ? 'bg-yellow-400/10 border-yellow-400/20 text-yellow-400' : 'bg-amber-50 border-amber-200 text-amber-700')
                                        : rawStatus === 'NOT_SELECTED'
                                          ? (dark ? 'bg-rose-400/10 border-rose-400/20 text-rose-400' : 'bg-rose-50 border-rose-100 text-rose-600')
                                          : (dark ? 'bg-blue-400/10 border-blue-400/20 text-blue-400' : 'bg-blue-50 border-blue-100 text-blue-600')
                                    }`}>
                                      {rawStatus === 'JOB_ACHIEVED' ? <Trophy size={13} /> : rawStatus === 'NOT_SELECTED' ? <XCircle size={13} /> : <ExternalLink size={13} />}
                                      {rawStatus === 'JOB_ACHIEVED' ? 'Applicant got the job! 🎉' : rawStatus === 'NOT_SELECTED' ? 'Applicant was not selected' : 'Applied via company portal — awaiting outcome'}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })
            ) : (
              <div className={`text-center py-16 ${dark ? 'text-gray-500' : 'text-charcoal-muted'}`}>
                <Inbox size={32} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">No incoming referral requests yet.</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}