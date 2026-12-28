import { useState, useEffect } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import Portal from '@/components/Portal';
import { JOB_POST_TYPE, referralKind } from '@/utils/referralKind';
import useBackToClose from '@/utils/useBackToClose';
import { Briefcase, MapPin, Tag, ChevronDown, Edit3, XCircle, Trash2, X, AlertTriangle, CheckCircle2, Users, Link2, Mail } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';
import { safeJobUrl } from '@/utils/jobLink';
import { useDialog } from '@/components/DialogProvider';

const EXTERNAL_TYPES = ['PORTAL_SUBMISSION', 'INFORMATION_LEAD'];

// "careers.x.com/123" → "https://careers.x.com/123"; '' stays ''; null when it isn't a web link.
function normalizeJobUrl(value) {
  if (!String(value || '').trim()) return '';
  return safeJobUrl(value) || null;
}

const APPLICANT_STATUS = {
  CLICKED_APPLY: 'Applied on company site',
  APPLIED: 'Applied',
  RESUME_SHORTLISTED: 'Shortlisted',
  SELECTED: 'Referred',
  REJECTED: 'Not taken forward',
  JOB_ACHIEVED: 'Got the job',
  NOT_SELECTED: 'Not selected',
};

export default function ManageJobsPage({ jobs: initialJobs, onRefresh }) {
  const { dark } = useTheme();
  const [jobs, setJobs] = useState(initialJobs);
  const [editingJob, setEditingJob] = useState(null);
  useBackToClose(Boolean(editingJob), () => setEditingJob(null));
  const [editWorkType, setEditWorkType] = useState('Remote');
  const [editReferralType, setEditReferralType] = useState('internal');
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [reviewBusy, setReviewBusy] = useState(null);

  useEffect(() => {
    setJobs(initialJobs);
  }, [initialJobs]);

  useEffect(() => {
    if (editingJob) {
      setEditWorkType(editingJob.workType || 'REMOTE');
      // Older Portal / Lead posts edit as a Job post.
      setEditReferralType(referralKind(editingJob.referralType || 'DIRECT_VOUCHER') === 'DIRECT_VOUCHER' ? 'DIRECT_VOUCHER' : JOB_POST_TYPE);
    }
  }, [editingJob]);

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditError('');
    const formData = new FormData(e.target);
    const isExternal = EXTERNAL_TYPES.includes(editReferralType.toUpperCase());
    const jobUrl = isExternal ? normalizeJobUrl(formData.get('jobUrl')) : '';
    // The link and contact email are optional; one that is given must be valid.
    if (isExternal && jobUrl === null) {
      setEditError("That isn't a web link. Paste the full job link, e.g. https://careers.company.com/jobs/123");
      return;
    }
    const contactEmail = String(formData.get('contactEmail') || '').trim();
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail)) {
      setEditError("That isn't an email address. Use the form name@company.com");
      return;
    }
    setIsSaving(true);
    const updatedData = {
      title: formData.get('title'),
      companyName: formData.get('company'),
      location: formData.get('location'),
      workType: editWorkType.toUpperCase(),
      referralType: editReferralType.toUpperCase(),
      salaryRange: formData.get('salary'),
      experienceRange: formData.get('experience'),
      jobDescription: formData.get('description'),
      companyLogoUrl: editingJob.companyLogoUrl,
      contactEmail: contactEmail || null,
      ...(isExternal ? { externalJobUrl: jobUrl || null } : {})
    };

    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs/${editingJob.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updatedData)
      });
      if (res.ok) {
        setEditingJob(null);
        if (onRefresh) onRefresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setEditError(data.message || 'Could not save your changes. Please try again.');
      }
    } catch (e) { setEditError('Network error. Please check your connection and try again.'); }
    finally { setIsSaving(false); }
  };

  const { confirm, notify } = useDialog();

  // Closing asks first (it hides the job from the feed) and can be undone with Reopen.
  const handleCloseJob = async (job) => {
    if (!(await confirm({
      title: `Close "${job.title}"?`,
      message: 'It disappears from the feed and nobody new can apply. People who applied keep their application. You can reopen it later.',
      confirmLabel: 'Close referral',
      tone: 'danger',
    }))) return;
    await setActive(job, false);
  };

  const setActive = async (job, isActive) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs/${job.id}`, isActive
        ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: true }) }
        : { method: 'DELETE' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, status: isActive ? 'Active' : 'Closed' } : j)));
      notify(isActive ? 'Referral reopened. It shows in the feed again.' : 'Referral closed.', 'success');
      if (onRefresh) onRefresh();
    } catch {
      notify(`Could not ${isActive ? 'reopen' : 'close'} the referral. Please try again.`, 'error');
    }
  };

  // "Link still works": clears the members' expired-link reports.
  const handleLinkReviewed = async (id) => {
    setReviewBusy(id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs/${id}/report-link`, { method: 'DELETE' });
      if (res.ok) setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, needsReview: false, linkReportCount: 0 } : j)));
    } catch (e) { console.error(e); }
    finally { setReviewBusy(null); }
  };

  const inputCls = `w-full h-12 px-4 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/15 focus:border-forest/30 transition ${
    dark ? 'bg-dk-surface-2 border-dk-border text-dk-text placeholder:text-dk-text-muted' : 'bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/60'
  }`;

  const labelCls = `block text-sm font-medium mb-1.5`;

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div>
        <motion.h1 initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          className="font-display font-bold text-xl sm:text-2xl lg:text-3xl">Manage Referrals</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
          className={`text-sm mt-1 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
          Manage your active and past referrals.
        </motion.p>
      </div>

      <div className="space-y-4">
        <AnimatePresence>
          {jobs.map((job, i) => (
            <motion.div key={job.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: job.status === 'Closed' ? 0.6 : 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
              className={`p-5 rounded-2xl border transition ${
                dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark/60 shadow-[var(--shadow-card)]'
              }`}>
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="font-display font-semibold text-lg">{job.title}</h3>
                  <p className={`text-[13px] ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>{job.company} · Posted {job.postedAgo}</p>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                {job.needsReview && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 flex items-center gap-1">
                    <AlertTriangle size={11} /> Needs review
                  </span>
                )}
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                  job.status === 'Active' 
                    ? (dark ? 'bg-emerald-400/10 text-emerald-400 border border-emerald-400/20' : 'bg-emerald-50 text-emerald-600 border border-emerald-200')
                    : (dark ? 'bg-gray-800 text-gray-400 border border-gray-700' : 'bg-gray-100 text-gray-500 border border-gray-200')
                }`}>
                  {job.status}
                </span>
                </div>
              </div>

              {job.needsReview && (
                <div role="alert" className={`flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 rounded-xl border mb-3 ${dark ? 'bg-amber-400/10 border-amber-400/20' : 'bg-amber-50 border-amber-200'}`}>
                  <div className="flex gap-2.5 flex-1 text-[13px]">
                    <AlertTriangle size={17} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <p>
                      <span className="font-semibold">{job.linkReportCount} {job.linkReportCount === 1 ? 'member says' : 'members say'} the job link has expired.</span>{' '}
                      <span className={dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}>Check it, then update the link, close the referral, or confirm it still works.</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {safeJobUrl(job.externalJobUrl) && (
                      <a href={safeJobUrl(job.externalJobUrl)} target="_blank" rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center gap-1">
                        <Link2 size={12} /> Open link
                      </a>
                    )}
                    <button onClick={() => handleLinkReviewed(job.id)} disabled={reviewBusy === job.id}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold gradient-forest text-white flex items-center gap-1 disabled:opacity-60">
                      <CheckCircle2 size={12} /> Link still works
                    </button>
                  </div>
                </div>
              )}

              {job.applicants?.length > 0 && (
                <div className="mb-1">
                  <p className={`text-[12px] font-semibold uppercase tracking-wide mb-2 flex items-center gap-1.5 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                    <Users size={13} /> {job.applicants.length} applied
                  </p>
                  <ul className="space-y-1.5">
                    {job.applicants.map((a, idx) => (
                      <li key={idx} className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="font-medium truncate">{a.name}</span>
                        <span className={`shrink-0 text-[12px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                          {APPLICANT_STATUS[a.status] || a.status} · {new Date(a.appliedAt).toLocaleDateString('en-GB')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              
              <div className={`flex gap-3 pt-4 border-t mt-4 ${dark ? 'border-dk-border' : 'border-cream-dark'}`}>
                <button onClick={() => setEditingJob(job)} className={`flex items-center gap-1.5 text-[13px] font-semibold transition-colors ${dark ? 'text-blue-400 hover:text-blue-300' : 'text-[#0A66C2] hover:text-blue-700'}`}>
                  <Edit3 size={14} /> Edit
                </button>
                {job.status === 'Active' ? (
                  <button onClick={() => handleCloseJob(job)} className={`flex items-center gap-1.5 text-[13px] font-semibold transition-colors ${dark ? 'text-yellow-400 hover:text-yellow-300' : 'text-amber-600 hover:text-amber-700'}`}>
                    <XCircle size={14} /> Close
                  </button>
                ) : (
                  <button onClick={() => setActive(job, true)} className={`flex items-center gap-1.5 text-[13px] font-semibold transition-colors ${dark ? 'text-emerald-400 hover:text-emerald-300' : 'text-forest hover:text-forest-light'}`}>
                    <CheckCircle2 size={14} /> Reopen
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        
        {jobs.length === 0 && (
          <div className={`text-center py-10 ${dark ? 'text-gray-400' : 'text-charcoal-muted'}`}>
            No referrals found.
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <Portal>
      <AnimatePresence>
        {editingJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { setEditingJob(null); setEditError(''); }} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={`relative w-full max-w-2xl rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${dark ? 'bg-dk-bg border border-dk-border' : 'bg-cream border border-cream-dark'}`}>
              
              <div className={`flex items-center justify-between p-5 lg:p-6 border-b ${dark ? 'border-dk-border bg-dk-surface' : 'border-cream-dark bg-white'}`}>
                <h3 className="font-display font-bold text-xl">Edit Referral</h3>
                <button onClick={() => setEditingJob(null)} className={`p-1.5 rounded-full transition-colors ${dark ? 'hover:bg-dk-surface-2 text-gray-400' : 'hover:bg-cream-dark text-charcoal-muted'}`}>
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-5 lg:p-6 overflow-y-auto custom-scrollbar">
                <form className="space-y-4 max-w-lg mx-auto" onSubmit={handleEditSubmit}>
                  {/* Job Title */}
                  <div>
                    <label className={labelCls}>Job Title *</label>
                    <div className="relative">
                      <Briefcase size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
                      <input name="title" type="text" defaultValue={editingJob.title} required className={`${inputCls} pl-10`} />
                    </div>
                  </div>

                  {/* Company */}
                  <div>
                    <label className={labelCls}>Company Name (optional)</label>
                    <div className="relative">
                      <Briefcase size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
                      <input name="company" type="text" defaultValue={editingJob.companyName || editingJob.company || ''} className={`${inputCls} pl-10`} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    {/* Location */}
                    <div>
                      <label className={labelCls}>Location</label>
                      <div className="relative">
                        <MapPin size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
                        <input name="location" type="text" defaultValue={editingJob.location} className={`${inputCls} pl-10`} />
                      </div>
                    </div>

                    {/* Experience */}
                    <div>
                      <label className={labelCls}>Experience</label>
                      <div className="relative">
                        <Tag size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
                        <input name="experience" type="text" defaultValue={editingJob.experienceRange} placeholder="e.g. 2-4 years" className={`${inputCls} pl-10`} />
                      </div>
                    </div>
                  </div>

                  {/* Work Type */}
                  <div>
                    <label className={labelCls}>Work Type</label>
                    <div className="flex gap-2">
                      {['Remote', 'Hybrid', 'Onsite'].map((t) => (
                        <button key={t} type="button"
                          onClick={() => setEditWorkType(t.toUpperCase())}
                          className={`flex-1 text-center py-2.5 rounded-full border text-sm font-medium transition min-h-[44px] ${
                            editWorkType === t.toUpperCase()
                              ? 'gradient-forest text-white border-forest'
                              : dark ? 'bg-dk-surface-2 border-dk-border text-dk-text-secondary hover:border-forest/30' : 'bg-white border-cream-dark text-charcoal-muted hover:border-forest/30'
                          }`}>{t}</button>
                      ))}
                    </div>
                  </div>

                  {/* Referral Type */}
                  <div>
                    <label className={labelCls}>Type</label>
                    <div className="flex gap-2">
                      {[
                        { id: 'DIRECT_VOUCHER', label: 'Direct Referral' },
                        { id: JOB_POST_TYPE, label: 'Job post' }
                      ].map((type) => (
                        <button key={type.id} type="button"
                          onClick={() => setEditReferralType(type.id)}
                          className={`flex-1 text-center py-2.5 rounded-full border text-sm font-medium transition min-h-[44px] ${
                            editReferralType === type.id
                              ? 'gradient-forest text-white border-forest'
                              : dark ? 'bg-dk-surface-2 border-dk-border text-dk-text-secondary hover:border-forest/30' : 'bg-white border-cream-dark text-charcoal-muted hover:border-forest/30'
                          }`}>{type.label}</button>
                      ))}
                    </div>
                  </div>

                  {EXTERNAL_TYPES.includes(editReferralType) && (
                    <div>
                      <label className={labelCls}>Job / Portal Link (optional)</label>
                      <div className="relative">
                        <Link2 size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
                        <input name="jobUrl" type="text" inputMode="url" defaultValue={editingJob.externalJobUrl || ''}
                          placeholder="https://careers.company.com/jobs/123" className={`${inputCls} pl-10`} />
                      </div>
                      {editingJob.needsReview && (
                        <p className="text-[12px] mt-1.5 text-amber-700 dark:text-amber-300">Members reported this link as expired. Saving a new link clears the review.</p>
                      )}
                    </div>
                  )}

                  {/* Contact email */}
                  <div>
                    <label className={labelCls}>Contact Email (optional)</label>
                    <div className="relative">
                      <Mail size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
                      <input name="contactEmail" type="email" inputMode="email" maxLength={254} defaultValue={editingJob.contactEmail || ''}
                        placeholder="careers@company.com" className={`${inputCls} pl-10`} />
                    </div>
                  </div>

                  {/* Salary Range */}
                  <div>
                    <label className={labelCls}>Salary Range (optional)</label>
                    <input name="salary" type="text" defaultValue={editingJob.salaryRange} className={inputCls} />
                  </div>

                  {/* Job Description */}
                  <div>
                    <label className={labelCls}>Job Description / Key Skills *</label>
                    <textarea 
                      name="description" 
                      defaultValue={editingJob.jobDescription}
                      required 
                      rows={4}
                      className={`w-full p-4 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/15 focus:border-forest/30 transition ${
                        dark ? 'bg-dk-surface-2 border-dk-border text-dk-text placeholder:text-dk-text-muted' : 'bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/60'
                      }`}
                      placeholder="Paste the job description or required skills here..."
                    />
                  </div>

                  {editError && <p role="alert" className="text-rose text-sm text-center">{editError}</p>}

                  <button 
                    type="submit" 
                    disabled={isSaving}
                    className="w-full mt-6 py-4 rounded-2xl gradient-forest text-white font-display font-bold text-[15px] shadow-lg hover:shadow-xl transition min-h-[52px] disabled:opacity-50"
                  >
                    {isSaving ? 'Saving Changes...' : 'Save Changes'}
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </Portal>
    </div>
  );
}
