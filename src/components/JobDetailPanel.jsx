import { useState, useEffect, useRef } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import Portal from '@/components/Portal';
import useBackToClose from '@/utils/useBackToClose';
import { X, MapPin, Briefcase, Clock, Users, Shield, Sparkles, ExternalLink, CheckCircle2, Handshake, Link2, Lightbulb, Mail } from 'lucide-react';
import BuddyInsight from './BuddyInsight';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';
import { markdownBold } from '@/utils/markdownBold';
import { initialsAvatar } from '@/utils/avatar';
import { safeJobUrl } from '@/utils/jobLink';

/* Referral tier display helpers */
const tierLabels = {
  DIRECT_VOUCHER: { icon: Handshake, label: 'Direct Voucher', desc: 'Referrer will personally forward your resume.' },
  PORTAL_SUBMISSION: { icon: Link2, label: 'Portal Submission', desc: 'Apply via the company careers page.' },
  INFORMATION_LEAD: { icon: Lightbulb, label: 'Information Lead', desc: 'External job lead shared by a buddy.' },
};

export default function JobDetailPanel({ referral, onClose, userName, user, onApplySuccess }) {
  useBackToClose(true, onClose); // mounted only while open
  const { dark } = useTheme();
  const [applied, setApplied] = useState(false);
  const [applying, setApplying] = useState(false);
  // Blocks a second tap before the button re-renders as disabled (fast double taps sent duplicates).
  const submitting = useRef(false);
  const [applyError, setApplyError] = useState('');
  const [resumeFile, setResumeFile] = useState(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [showConfirm, setShowConfirm] = useState(false);
  // "Job / Link Expired": '' | 'sending' | 'sent'
  const [reportState, setReportState] = useState('');
  const [copied, setCopied] = useState(false);
  // The feed sends only the start of a long description; the full text loads when the panel opens.
  const [fullText, setFullText] = useState(null);
  const jobId = referral?.id;
  const truncated = Boolean(referral?.job?.descriptionTruncated);
  useEffect(() => {
    if (!truncated || !jobId) return undefined;
    const ctrl = new AbortController();
    fetch(`${API_BASE_URL}/api/jobs/${encodeURIComponent(jobId)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (typeof d?.data?.jobDescription === 'string') setFullText(d.data.jobDescription); })
      .catch(() => {});
    return () => ctrl.abort();
  }, [jobId, truncated]);

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handler);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('resize', handler); document.body.style.overflow = ''; };
  }, []);



  if (!referral || !referral.job || !referral.referrer) return null;
  const { referrer, job } = referral;
  const bold = (t) => markdownBold(t, 'text-forest font-semibold');

  const referralType = job.referralType || 'DIRECT_VOUCHER';
  const isDirectVoucher = referralType === 'DIRECT_VOUCHER';
  const isExternalType = referralType === 'PORTAL_SUBMISSION' || referralType === 'INFORMATION_LEAD';
  const tierInfo = tierLabels[referralType] || tierLabels.DIRECT_VOUCHER;

  const panelVariants = isMobile
    ? { hidden: { y: '100%' }, visible: { y: 0 }, exit: { y: '100%' } }
    : { hidden: { x: '100%', opacity: 0 }, visible: { x: 0, opacity: 1 }, exit: { x: '100%', opacity: 0 } };


  const reportExpiredLink = async () => {
    setReportState('sending');
    setApplyError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs/${referral.id}/report-link`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not send your report. Please try again.');
      setReportState('sent');
      setShowConfirm(false);
    } catch (err) {
      setReportState('');
      setShowConfirm(false);
      setApplyError(err.name === 'TypeError' ? 'Network error. Please check your connection.' : err.message);
    }
  };

  // How to apply: the job link first, else the posting's contact email, else just record it.
  // Only a checked web address is ever opened; a missing or broken link counts as no link.
  const jobUrl = safeJobUrl(job?.externalJobUrl);
  const contactEmail = typeof job?.contactEmail === 'string' && /^[^\s@]+@[^\s@]+$/.test(job.contactEmail) ? job.contactEmail : '';
  const mailtoHref = contactEmail ? `mailto:${contactEmail}?subject=${encodeURIComponent(`Application: ${job?.title || 'your job post'}`)}` : '';
  const handleExternalLinkClick = () => {
    if (jobUrl) {
      window.open(jobUrl, '_blank', 'noopener,noreferrer');
    } else if (mailtoHref) {
      window.location.href = mailtoHref;
    }
    setShowConfirm(true);
  };

  const confirmExternalApply = async () => {
    setApplying(true);
    setApplyError('');

    try {
      const res = await fetch(`${API_BASE_URL}/api/applications/external-apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ jobId: referral.id })
      });

      if (res.ok || res.status === 409) {
        setApplied(true);
        setTimeout(() => {
          if (onApplySuccess) onApplySuccess();
          onClose();
        }, 2000);
        return;
      }

      const err = await res.json().catch(() => ({}));
      setApplyError(err.message || 'Failed to record application. Please try again.');
    } catch (err) {
      setApplyError('Network error. Please check your connection.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <Portal>
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex" onClick={onClose} id="job-detail-overlay">
        <div className="absolute inset-0 bg-overlay" />

        <motion.div variants={panelVariants} initial="hidden" animate="visible" exit="exit"
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 overflow-y-auto ${
            isMobile ? 'w-full mt-6 rounded-t-[28px]' : 'ml-auto w-full max-w-[600px] h-full'
          } ${dark ? 'bg-dk-bg' : 'bg-cream'}`}>

          {isMobile && <div className="flex justify-center pt-3 pb-1"><div className={`w-10 h-1 rounded-full ${dark ? 'bg-dk-border' : 'bg-cream-medium'}`} /></div>}

          <button onClick={onClose}
            className={`absolute top-4 right-4 z-20 w-10 h-10 rounded-full backdrop-blur flex items-center justify-center shadow-sm transition-colors ${
              dark ? 'bg-dk-surface/80 hover:bg-dk-surface' : 'bg-white/80 hover:bg-white'
            }`} aria-label="Close">
            <X size={18} />
          </button>

          <div className="p-5 lg:p-7 space-y-5">
            {/* Referrer */}
            <div className="flex items-center gap-3 pr-10">
              <img src={referrer?.avatar || initialsAvatar(referrer?.name, 'M')} alt={referrer?.name}
                className={`w-14 h-14 rounded-full ring-2 ring-forest/10 ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`} />
              <div>
                <h3 className="font-display font-semibold text-base">{referrer?.name || 'Anonymous'}</h3>
                <p className={`text-[13px] ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>{referrer?.designation} · {referrer?.company}</p>
              </div>
            </div>

            {/* Referral Tier Badge */}
            <div className={`flex items-center gap-3 p-3 rounded-xl border ${
              dark ? 'bg-dk-surface border-dk-border' : 'bg-cream-dark/30 border-cream-dark'
            }`}>
              {(() => {
                const TierIcon = tierInfo.icon;
                return <TierIcon size={20} className={dark ? 'text-emerald-400' : 'text-forest'} />;
              })()}
              <div>
                <p className={`text-[13px] font-bold ${dark ? 'text-dk-text' : 'text-charcoal'}`}>{tierInfo.label}</p>
                <p className={`text-[11px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{tierInfo.desc}</p>
              </div>
            </div>

            {/* Job header */}
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <div>
                  <h1 className="font-display font-bold text-xl leading-tight">{job?.title}</h1>
                  <p className={`text-sm ${dark ? 'text-dk-text-secondary' : 'text-charcoal-light'}`}>{job?.company}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <Pill dark={dark} icon={<MapPin size={13} />} label={`${job?.location} · ${job?.locationType || 'On-site'}`} />
                <Pill dark={dark} icon={<Briefcase size={13} />} label={job?.experience || 'Not specified'} />
                <Pill dark={dark} icon={<Clock size={13} />} label={job?.postedAgo || 'Just now'} />
              </div>
              <p className={`mt-3 text-sm font-semibold ${dark ? 'text-gray-200' : 'text-forest'}`}>{job?.salary || 'Competitive'}</p>
              {contactEmail && (
                <a href={mailtoHref} className={`mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium underline break-all ${dark ? 'text-emerald-400' : 'text-forest'}`}>
                  <Mail size={14} className="shrink-0" /> {contactEmail}
                </a>
              )}
            </div>

            {/* Match breakdown (only for Direct Voucher) */}
            {isDirectVoucher && (
              <div className="relative">
                <BuddyInsight matchInsight={job.matchInsight} matchPercentage={job.matchPercentage} />
              </div>
            )}

            {/* Description */}
            {(fullText || job.fullDescription) && (
              <div>
                <h2 className="font-display font-bold text-base mb-2">About the Role</h2>
                <div className={`text-[13.5px] leading-relaxed whitespace-pre-line ${dark ? 'text-dk-text-secondary' : 'text-charcoal-light'}`}
                  dangerouslySetInnerHTML={{ __html: bold(fullText || job.fullDescription) }} />
              </div>
            )}



            {/* ── Apply Section ─────────────────────────────────────────── */}
            <div className={`sticky bottom-0 pt-3 pb-5 -mx-5 px-5 lg:-mx-7 lg:px-7 border-t ${
              dark ? 'bg-dk-bg border-dk-border' : 'bg-cream border-cream-dark'
            }`}>
              {applyError && (
                <div className="mb-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs text-center">
                  {applyError}
                </div>
              )}

              {/* ── DIRECT VOUCHER: Resume Upload Flow ──────────────── */}
              {isDirectVoucher && (
                <>
                  {!applied ? (
                    <>
                      <div className={`mb-3 p-3 rounded-xl border ${dark ? 'bg-dk-surface-2 border-dk-border' : 'bg-cream-dark/30 border-cream-dark'}`}>
                        <label className={`text-[12px] font-semibold uppercase tracking-wider block mb-2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                          Attach Resume (PDF) *
                        </label>
                        <input
                          type="file"
                          accept=".pdf"
                          onChange={(e) => setResumeFile(e.target.files[0])}
                          className={`w-full text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:cursor-pointer ${
                            dark 
                              ? 'file:bg-forest/20 file:text-sage text-dk-text-muted' 
                              : 'file:bg-forest/10 file:text-forest text-charcoal-muted'
                          }`}
                        />
                      </div>
                      <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
                        disabled={applying || !resumeFile}
                        onClick={async () => {
                          if (submitting.current) return;
                          submitting.current = true;
                          setApplying(true);
                          setApplyError('');
                          try {
                            const formData = new FormData();
                            formData.append('jobId', referral.id);
                            formData.append('resume', resumeFile);

                            const res = await fetch(`${API_BASE_URL}/api/applications`, {
                              method: 'POST',
                              headers: {},
                              body: formData
                            });

                            if (res.status === 409) {
                              setApplyError('You have already applied to this job.');
                            } else if (!res.ok) {
                              const errData = await res.json().catch(() => ({}));
                              throw new Error(errData.message || 'Application failed');
                            } else {
                              setApplied(true);
                              if (onApplySuccess) onApplySuccess();
                              setTimeout(() => {
                                onClose();
                              }, 2000);
                            }
                          } catch (err) {
                            setApplyError(err.message);
                          } finally {
                            submitting.current = false;
                            setApplying(false);
                          }
                        }}
                        className={`w-full py-4 rounded-2xl gradient-forest text-white font-display font-bold text-[15px] shadow-lg hover:shadow-xl transition-shadow min-h-[52px] ${
                          (applying || !resumeFile) ? 'opacity-60 cursor-not-allowed' : ''
                        }`}
                        id="request-referral-btn">
                        {applying ? (
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Analyzing & Submitting...
                          </div>
                        ) : !resumeFile ? 'Upload resume to apply' : `Request Referral from ${referrer?.name?.split(' ')[0] || 'Referrer'}`}
                      </motion.button>
                      <p className={`text-center text-[12px] mt-2.5 italic flex items-center justify-center gap-1.5 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                        <Shield size={13} className="text-forest-glow" />
                        Only {referrer?.name?.split(' ')[0] || 'the referrer'} will see this application. Your privacy is protected.
                      </p>
                    </>
                  ) : (
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      className={`text-center py-4 rounded-2xl border ${dark ? 'bg-forest/10 border-forest/20' : 'bg-forest/5 border-forest/15'}`}>
                      <p className="text-forest font-display font-bold text-[15px] flex items-center justify-center gap-1.5">
                        <CheckCircle2 size={16} className="shrink-0" />
                        Request Sent Successfully!
                      </p>
                      <p className={`text-[13px] mt-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{referrer?.name?.split(' ')[0] || 'The referrer'} will review your profile and get back to you.</p>
                    </motion.div>
                  )}
                </>
              )}

              {/* ── PORTAL / INFO LEAD: External Apply Flow ──────────── */}
              {isExternalType && (
                <>
                  {applyError && (
                    <p className="text-rose text-[13px] text-center mb-2">{applyError}</p>
                  )}
                  {applied ? (
                    /* Brief "Applied!" state — panel will close in ~900ms */
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      className={`text-center py-5 rounded-2xl border ${
                        dark ? 'bg-forest/10 border-forest/20' : 'bg-forest/5 border-forest/15'
                      }`}>
                      <p className="text-forest font-display font-bold text-[15px] flex items-center justify-center gap-1.5">
                        <CheckCircle2 size={17} className="shrink-0" />
                        Applied! Opening Activity…
                      </p>
                      <p className={`text-[12px] mt-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                        Track your outcome in the Activity tab.
                      </p>
                    </motion.div>
                  ) : (
                    <>
                      <motion.button
                        whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
                        disabled={applying}
                        onClick={handleExternalLinkClick}
                        className={`w-full py-4 rounded-2xl gradient-forest text-white font-display font-bold text-[15px] shadow-lg hover:shadow-xl transition-shadow min-h-[52px] flex items-center justify-center gap-2 ${
                          applying ? 'opacity-70 cursor-not-allowed' : ''
                        }`}
                        id="apply-company-site-btn"
                      >
                        {applying ? (
                          <>
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Recording…
                          </>
                        ) : (
                          <>
                            {jobUrl ? <ExternalLink size={16} /> : contactEmail ? <Mail size={16} /> : <CheckCircle2 size={16} />}
                            {jobUrl ? 'Apply on Company Site' : contactEmail ? 'Email your application' : 'Mark as applied'}
                          </>
                        )}
                      </motion.button>
                      <p className={`text-center text-[11px] mt-2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/70'}`}>
                        {jobUrl ? 'Opens in a new tab · ' : contactEmail ? 'Opens your email app · ' : ''}We’ll track this in your Activity
                      </p>
                      {!jobUrl && contactEmail && (
                        <div className={`mt-3 flex items-center justify-between gap-2 p-3 rounded-xl text-[12px] ${dark ? 'bg-dk-surface-2 text-dk-text-secondary' : 'bg-cream text-charcoal-muted'}`}>
                          <span className="min-w-0">No email app? Send your resume to <span className="font-semibold break-all">{contactEmail}</span></span>
                          <button type="button" id="copy-contact-email-btn"
                            onClick={async () => { try { await navigator.clipboard.writeText(contactEmail); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address is shown above */ } }}
                            className={`shrink-0 px-3 py-1.5 rounded-lg font-semibold border min-h-[36px] ${dark ? 'border-dk-border text-dk-text' : 'border-cream-dark text-charcoal'}`}>
                            {copied ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      )}
                      {!jobUrl && !contactEmail && (
                        <p role="note" className={`mt-3 p-3 rounded-xl text-[12px] ${dark ? 'bg-amber-400/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}>
                          {referrer?.name || 'The poster'} didn’t add an application link or email. Follow the steps in the job details above, then tap “Mark as applied” so you can track it.
                        </p>
                      )}
                      {reportState === 'sent' && (
                        <p role="status" className={`text-center text-[12px] mt-3 p-2.5 rounded-xl ${dark ? 'bg-amber-400/10 text-amber-300' : 'bg-amber-50 text-amber-700'}`}>
                          Thanks, we've told {referrer?.name || 'the poster'} the link may have expired.
                        </p>
                      )}

                      {/* Confirmation Modal overlaying the panel */}
                      <AnimatePresence>
                        {showConfirm && (
                          <motion.div
                            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
                            onClick={() => setShowConfirm(false)}
                          >
                            <motion.div
                              initial={{ scale: 0.95, opacity: 0, y: 10 }}
                              animate={{ scale: 1, opacity: 1, y: 0 }}
                              exit={{ scale: 0.95, opacity: 0, y: 10 }}
                              className={`w-full max-w-sm p-6 rounded-3xl shadow-xl border ${
                                dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark'
                              }`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="text-center mb-5">
                                <h3 className={`font-display font-bold text-lg mb-1 ${dark ? 'text-dk-text' : 'text-charcoal'}`}>
                                  Did you successfully apply?
                                </h3>
                                <p className={`text-[13px] ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>
                                  Confirm your submission so we can track it.
                                </p>
                              </div>
                              <div className="flex flex-col gap-2.5">
                                <button 
                                  onClick={confirmExternalApply}
                                  disabled={applying}
                                  className={`w-full py-3.5 rounded-xl gradient-forest text-white font-semibold text-[14px] shadow-sm flex items-center justify-center gap-2 ${
                                    applying ? 'opacity-70 cursor-not-allowed' : 'hover:shadow-md transition-shadow'
                                  }`}
                                >
                                  {applying ? (
                                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                  ) : (
                                    <>
                                      <CheckCircle2 size={16} />
                                      Yes, I applied
                                    </>
                                  )}
                                </button>
                                <button 
                                  onClick={() => setShowConfirm(false)}
                                  disabled={applying}
                                  className={`w-full py-3.5 rounded-xl font-semibold text-[13px] border transition-colors ${
                                    dark ? 'border-dk-border text-dk-text-secondary hover:bg-dk-surface-2' : 'border-cream-dark text-charcoal-muted hover:bg-cream'
                                  }`}
                                >
                                  Not yet
                                </button>
                                {jobUrl && <button 
                                  onClick={reportExpiredLink}
                                  disabled={applying || reportState === 'sending'}
                                  className={`w-full py-3.5 rounded-xl font-semibold text-[13px] border transition-colors ${
                                    dark ? 'border-rose-500/20 text-rose-400 hover:bg-rose-500/10' : 'border-rose-100 text-rose-600 hover:bg-rose-50'
                                  }`}
                                >
                                  {reportState === 'sending' ? 'Sending…' : 'Job / Link Expired'}
                                </button>}
                              </div>
                            </motion.div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

        </motion.div>
      </motion.div>
    </AnimatePresence>
    </Portal>
  );
}

function Pill({ icon, label, dark }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-full ${
      dark ? 'text-dk-text-muted bg-dk-surface-2' : 'text-charcoal-muted bg-cream-dark/70'
    }`}>{icon}{label}</span>
  );
}
