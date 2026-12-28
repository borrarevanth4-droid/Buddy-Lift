import React, { useState, useRef, useEffect } from 'react';
import { mergeResumeName } from '@/utils/resumeName';
import { m as motion, AnimatePresence } from 'framer-motion';
import { User, Upload, CheckCircle2, ChevronRight, Sparkles, LogOut, FileText, ScanText } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';
import SkillPicker from '@/components/SkillPicker';
import Logo from '@/components/Logo';

// Onboarding: 1. upload the resume (its details fill in the form), 2. check the details, 3. pick skills.
const STEPS = ['resume', 'details', 'skills'];

const FIELD_LABELS = {
  firstName: 'name', phoneNumber: 'mobile number', company: 'company', designation: 'role', city: 'city', linkedinUrl: 'LinkedIn',
};

export default function OnboardingPage({ user, onComplete }) {
  const { dark, handleLogout } = useTheme();
  const fileInputRef = useRef(null);

  // What was typed is kept on this device (per account) until onboarding is finished or they log out,
  // so closing the browser midway doesn't lose it. The resume itself is already saved on the server.
  const draftKey = user?.id ? `bl-onboarding:${user.id}` : null;
  const saved = (() => {
    try { return draftKey ? JSON.parse(localStorage.getItem(draftKey) || 'null') : null; } catch { return null; }
  })();

  // A resume uploaded earlier (page reloaded midway) goes straight to the details.
  const [step, setStep] = useState(user?.resumeFileUrl ? 'details' : 'resume');

  // The name comes only from the resume (fillFromDetails), never from the sign-up form.

  const [formData, setFormData] = useState(() => saved?.formData ? { linkedinUrl: '', ...saved.formData } : {
    firstName: '',
    lastName: '',
    middleName: '',
    phoneNumber: user?.phoneNumber || '',
    company: user?.currentCompany || '',
    designation: user?.designation || '',
    city: user?.location || '',
    linkedinUrl: user?.linkedinUrl || '',
  });

  const [resume, setResume] = useState(null);
  const [reading, setReading] = useState({ label: '', progress: 0 });
  const [filledFromResume, setFilledFromResume] = useState(Boolean(saved?.filledFromResume));
  const [missing, setMissing] = useState(saved?.missing || []);
  const [error, setError] = useState('');
  const [foundSkills, setFoundSkills] = useState([]);
  const [savingSkills, setSavingSkills] = useState(false);
  const [skillsError, setSkillsError] = useState('');

  // Required: name, phone, company, role, city. LinkedIn is optional.
  const isFormValid = Boolean(
    formData.firstName.trim() && formData.lastName.trim() && formData.phoneNumber.trim() && formData.company.trim() && formData.designation.trim() && formData.city.trim()
  );

  // Same rule as the server (app/api/users/onboard): digits with an optional +, spaces or dashes; 10–15 digits.
  const isValidPhone = (raw) => /^\+?[\d\s()-]+$/.test(raw.trim()) && /^\d{10,15}$/.test(raw.replace(/\D/g, ''));
  const isValidLinkedin = (raw) => !raw.trim() || /^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[^\s/]+\/?$/i.test(raw.trim());

  useEffect(() => {
    if (!draftKey || step !== 'details') return;
    try { localStorage.setItem(draftKey, JSON.stringify({ formData, filledFromResume, missing })); } catch { /* storage full or blocked */ }
  }, [draftKey, step, formData, filledFromResume, missing]);
  const clearDraft = () => { try { if (draftKey) localStorage.removeItem(draftKey); } catch { /* ignore */ } };

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // the same file can be picked again after an error
    if (!file) return;
    setError('');
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('Please choose a PDF file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Your resume must be 5 MB or smaller.');
      return;
    }
    setResume(file);
  };

  /** Fills the empty fields of the form with what the resume shows; returns the fields still empty. */
  const fillFromDetails = (details = {}) => {
    const found = {
      phoneNumber: details.phoneNumber || '',
      company: details.currentCompany || '',
      designation: details.designation || '',
      city: details.location || '',
      linkedinUrl: details.linkedinUrl || '',
    };
    const next = { ...formData, ...mergeResumeName(formData, details.fullName) };
    for (const [k, v] of Object.entries(found)) {
      if (v && !String(next[k] || '').trim()) next[k] = v;
    }
    setFormData(next);
    return Object.keys(FIELD_LABELS).filter((k) => !String(next[k] || '').trim()).map((k) => FIELD_LABELS[k]);
  };

  const postResume = async (body) => {
    const res = await fetch(`${API_BASE_URL}/api/users/onboard/resume`, { method: 'POST', body });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(result.message || 'Could not read your resume. Please try again.');
    return result;
  };

  const readResume = async () => {
    if (!resume) return;
    setError('');
    setStep('reading');
    setReading({ label: 'Uploading your resume...', progress: 0.15 });
    try {
      const data = new FormData();
      data.append('resume', resume);
      const t = setTimeout(() => setReading({ label: 'Reading your details...', progress: 0.5 }), 1200);
      let result = await postResume(data);
      clearTimeout(t);

      if (!result.textFound) {
        // A scanned resume (a picture of the pages): read it here with OCR, then send the text.
        setReading({ label: 'Your resume is a scan. Reading it with OCR...', progress: 0.55 });
        let text = '';
        try {
          const { readScannedPdf } = await import('@/utils/resumeOcr');
          text = await readScannedPdf(resume, (p) => setReading({ label: 'Your resume is a scan. Reading it with OCR...', progress: 0.55 + p * 0.4 }));
        } catch (ocrErr) {
          console.warn('[OCR] could not read the resume:', ocrErr);
        }
        if (text.trim().length >= 20) {
          const form = new FormData();
          form.append('ocrText', text);
          result = await postResume(form);
        }
      }

      const stillMissing = fillFromDetails(result.details);
      setFilledFromResume(stillMissing.length < Object.keys(FIELD_LABELS).length);
      setMissing(stillMissing);
      setReading({ label: 'Done!', progress: 1 });
      setTimeout(() => setStep('details'), 400);
    } catch (err) {
      setError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
      setStep('resume');
    }
  };

  const submitDetails = async () => {
    if (!isFormValid) return;
    setError('');
    if (!isValidPhone(formData.phoneNumber)) {
      setError('Please enter a valid mobile number (10 to 15 digits, e.g. +91 98765 43210).');
      return;
    }
    if (!isValidLinkedin(formData.linkedinUrl)) {
      setError('Please enter your LinkedIn profile link, like https://www.linkedin.com/in/your-name (or leave it empty).');
      return;
    }
    setStep('saving');
    try {
      const check = await fetch(`${API_BASE_URL}/api/users/check-availability?phoneNumber=${encodeURIComponent(formData.phoneNumber.trim())}`);
      const checked = await check.json().catch(() => ({}));
      if (!check.ok) throw new Error(checked.message || 'Validation failed');

      const data = new FormData();
      data.append('firstName', formData.firstName.trim() + (formData.middleName.trim() ? ' ' + formData.middleName.trim() : ''));
      data.append('lastName', formData.lastName.trim());
      data.append('phoneNumber', formData.phoneNumber.trim());
      data.append('company', formData.company.trim());
      data.append('designation', formData.designation.trim());
      data.append('location', formData.city.trim());
      if (formData.linkedinUrl.trim()) data.append('linkedinUrl', formData.linkedinUrl.trim());

      const res = await fetch(`${API_BASE_URL}/api/users/onboard`, { method: 'POST', body: data });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(result.message || 'Could not save your profile. Please try again.');
        err.toResume = result.code === 'MISSING_FILE';
        throw err;
      }
      clearDraft();
      setFoundSkills(Array.isArray(result.skills) ? result.skills : []);
      setStep('skills');
    } catch (err) {
      setError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
      setStep(err.toResume ? 'resume' : 'details');
    }
  };

  const saveSkills = async ({ skills, pastSkills }) => {
    setSkillsError('');
    const same = !pastSkills.length && skills.length === foundSkills.length && skills.every((s, i) => s === foundSkills[i]);
    if (same) return onComplete();
    setSavingSkills(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skills, pastSkills }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.message || 'Could not save your skills. Please try again.');
      await onComplete();
    } catch (err) {
      setSkillsError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
      setSavingSkills(false);
    }
  };

  const inputCls = `w-full h-11 sm:h-12 px-3.5 sm:px-4 rounded-xl border text-sm transition focus:outline-none focus:ring-2 focus:ring-forest/20 focus:border-forest/40 ${
    dark ? 'bg-dk-surface-2 border-dk-border text-dk-text placeholder:text-dk-text-muted' : 'bg-cream-dark/20 border-cream-dark text-charcoal placeholder:text-charcoal-muted'
  }`;
  const labelCls = `block text-[11.5px] sm:text-[12px] font-semibold mb-1 sm:mb-1.5 uppercase tracking-wider ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`;
  const mutedCls = dark ? 'text-dk-text-muted' : 'text-charcoal-muted';
  const primaryBtn = (enabled) => `w-full sm:w-auto px-8 h-12 rounded-full font-semibold flex items-center justify-center gap-2 transition ${
    enabled ? 'gradient-forest text-white shadow-lg hover:shadow-xl hover:-translate-y-0.5' : `opacity-50 cursor-not-allowed ${dark ? 'bg-dk-surface-2 text-dk-text-muted' : 'bg-cream-dark text-charcoal-muted'}`
  }`;

  const stepIndex = step === 'reading' ? 0 : step === 'saving' ? 1 : STEPS.indexOf(step);

  return (
    // Phones: the page itself, full screen (no floating card), so each step fits without scrolling
    // past a big header. Larger screens: the centred card.
    <div className={`min-h-dvh flex items-start sm:items-center justify-center sm:p-4 ${dark ? 'text-dk-text' : 'text-charcoal'}`}>
      <motion.div
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
        className={`w-full max-w-xl px-4 pb-6 sm:p-6 lg:p-10 sm:rounded-[24px] sm:shadow-[var(--shadow-modal)] sm:border ${
          dark ? 'sm:bg-dk-surface sm:border-dk-border' : 'sm:bg-white sm:border-cream-dark/60'
        }`}
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 0px))' }}
      >
        {/* Phones: logo and Log out in one row */}
        <div className="flex items-center justify-between sm:justify-end mb-2 sm:-mt-2 sm:-mr-2">
          <Logo className="h-7 sm:hidden" />
          <button type="button" onClick={handleLogout}
            className={`min-h-[40px] px-3 rounded-full text-xs font-medium flex items-center gap-1.5 ${dark ? 'text-dk-text-muted hover:bg-dk-surface-2' : 'text-charcoal-muted hover:bg-cream-dark/50'}`}>
            <LogOut size={14} /> Log out
          </button>
        </div>
        <div className="mb-4 sm:mb-6 text-center">
          <div className="hidden sm:flex justify-center mb-5"><Logo className="h-10" /></div>
          <h1 className="font-display font-bold text-xl sm:text-2xl">Complete Your Profile</h1>
          <p className={`hidden sm:block text-sm mt-2 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
            Let's build your professional BuddyCard to match you with top referrals.
          </p>
          {user?.membershipExpiry && (user?.isEliteMember || user?.isLegacyMember) && (
            <div className={`mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold ${dark ? 'bg-forest/20 text-forest' : 'bg-forest/10 text-forest'}`}>
              <CheckCircle2 size={14} />
              Membership active
            </div>
          )}
        </div>

        {/* Step indicator: Resume → Details → Skills */}
        <div className="flex items-center justify-center gap-2 mb-5 sm:mb-8" aria-label={`Step ${stepIndex + 1} of 3`}>
          {['Resume', 'Details', 'Skills'].map((label, i) => (
            <React.Fragment key={label}>
              {i > 0 && <div className={`h-px w-6 sm:w-10 ${i <= stepIndex ? 'bg-forest' : dark ? 'bg-dk-border' : 'bg-cream-dark'}`} />}
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${i <= stepIndex ? 'text-forest' : mutedCls}`}>
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] ${
                  i < stepIndex ? 'bg-forest text-white' : i === stepIndex ? 'border-2 border-forest' : dark ? 'border border-dk-border' : 'border border-cream-dark'
                }`}>{i < stepIndex ? <CheckCircle2 size={14} /> : i + 1}</span>
                {label}
              </div>
            </React.Fragment>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {step === 'resume' && (
            <motion.div key="resume" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <div className="text-center mb-4 sm:mb-6">
                <h3 className="font-semibold text-base sm:text-lg">Upload Your Resume</h3>
                <p className={`text-[13px] sm:text-sm mt-1 ${mutedCls}`}>We'll fill in your name, company, role, city, mobile number, LinkedIn and skills from it. You can check and change everything next.</p>
              </div>

              <div
                role="button" tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
                className={`border-2 border-dashed rounded-2xl p-7 sm:p-10 text-center cursor-pointer transition-colors ${
                  resume
                    ? (dark ? 'border-forest bg-forest/10' : 'border-forest bg-forest/5')
                    : (dark ? 'border-dk-border hover:border-forest/50 hover:bg-dk-surface-2' : 'border-cream-medium hover:border-forest/50 hover:bg-cream-dark/30')
                }`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); handleFileChange({ target: { files: e.dataTransfer.files, value: '' } }); }}
              >
                {resume ? (
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full bg-forest text-white flex items-center justify-center mb-3">
                      <CheckCircle2 size={24} />
                    </div>
                    <p className="font-semibold text-forest break-all">{resume.name}</p>
                    <p className="text-xs mt-1 text-forest/70"><span className="sm:hidden">Tap</span><span className="hidden sm:inline">Click</span> to change file</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <Upload size={36} className={`mb-4 ${mutedCls}`} />
                    <p className="font-medium"><span className="sm:hidden">Tap to choose your resume</span><span className="hidden sm:inline">Drag & drop or click to upload</span></p>
                    <p className={`text-xs mt-2 ${mutedCls}`}>PDF only, up to 5 MB. Scanned resumes work too.</p>
                  </div>
                )}
                <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleFileChange} />
              </div>

              {error && <p className="text-rose text-sm text-center mt-4">{error}</p>}

              <div className="mt-6 sm:mt-8 flex justify-end">
                <button onClick={readResume} disabled={!resume} className={primaryBtn(Boolean(resume))}>
                  Continue <ChevronRight size={18} />
                </button>
              </div>
            </motion.div>
          )}

          {(step === 'reading' || step === 'saving') && (
            <motion.div key={step} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="py-10 text-center">
              <div className="relative w-24 h-24 mx-auto mb-8">
                <motion.div
                  className="absolute inset-0 rounded-full border-4 border-forest/20 border-t-forest"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  {step === 'saving' ? <User size={28} className="text-forest animate-pulse" />
                    : reading.progress >= 1 ? <CheckCircle2 size={32} className="text-emerald-500" />
                    : /OCR/.test(reading.label) ? <ScanText size={28} className="text-forest animate-pulse" />
                    : <FileText size={28} className="text-forest animate-pulse" />}
                </div>
              </div>
              <h3 className="text-xl font-bold font-display mb-2">
                {step === 'saving' ? 'Saving your profile...' : reading.label}
              </h3>
              {step === 'reading' && (
                <div className={`h-1.5 rounded-full overflow-hidden max-w-xs mx-auto mt-4 ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`}>
                  <div className="h-full bg-forest transition-all duration-500" style={{ width: `${Math.round(reading.progress * 100)}%` }} />
                </div>
              )}
              <p className={`text-sm mt-3 ${mutedCls}`}>This will only take a few seconds.</p>
            </motion.div>
          )}

          {step === 'details' && (
            <motion.div key="details" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              {filledFromResume ? (
                <div className={`mb-4 sm:mb-5 p-3 rounded-xl text-[13px] sm:text-sm flex gap-2 ${dark ? 'bg-forest/15' : 'bg-forest/5'}`}>
                  <Sparkles size={16} className="text-forest shrink-0 mt-0.5" />
                  <p>
                    We filled these in from your resume. Please check them.
                    {missing.length > 0 && <> We couldn't find your <strong>{missing.join(', ')}</strong>: please add {missing.length > 1 ? 'them' : 'it'}.</>}
                  </p>
                </div>
              ) : (
                <p className={`mb-5 text-sm text-center ${mutedCls}`}>We couldn't read your details from the resume. Please fill them in.</p>
              )}

              {/* Short fields side by side on every screen, so the whole form fits a phone. */}
              <div className="grid grid-cols-2 gap-x-3 gap-y-3 sm:gap-4">
                <div>
                  <label className={labelCls}>First Name *</label>
                  <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} className={inputCls} placeholder="John" autoComplete="given-name" />
                </div>
                <div>
                  <label className={labelCls}>Last Name *</label>
                  <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} className={inputCls} placeholder="Doe" autoComplete="family-name" />
                </div>
                <div>
                  <label className={labelCls}>Middle Name</label>
                  <input type="text" name="middleName" value={formData.middleName} onChange={handleChange} className={inputCls} placeholder="optional" />
                </div>
                <div>
                  <label className={labelCls}>City *</label>
                  <input type="text" name="city" value={formData.city} onChange={handleChange} className={inputCls} placeholder="Bengaluru" autoComplete="address-level2" />
                </div>
                <div>
                  <label className={labelCls}>Company *</label>
                  <input type="text" name="company" value={formData.company} onChange={handleChange} className={inputCls} placeholder="Google" autoComplete="organization" />
                </div>
                <div>
                  <label className={labelCls}>Current Role *</label>
                  <input type="text" name="designation" value={formData.designation} onChange={handleChange} className={inputCls} placeholder="Software Engineer" autoComplete="organization-title" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className={labelCls}>Mobile Number *</label>
                  <input type="tel" name="phoneNumber" value={formData.phoneNumber} onChange={handleChange} className={inputCls} placeholder="+91 98765 43210" autoComplete="tel" inputMode="tel" required />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className={labelCls}>LinkedIn Profile</label>
                  <input type="url" name="linkedinUrl" value={formData.linkedinUrl} onChange={handleChange} className={inputCls} placeholder="linkedin.com/in/your-name" inputMode="url" />
                </div>
              </div>

              {error && <p className="text-rose text-sm mt-4 text-center">{error}</p>}

              <div className="mt-5 sm:mt-8 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
                <button type="button" onClick={() => { setError(''); setResume(null); setStep('resume'); }}
                  className={`min-h-[44px] text-sm font-medium ${dark ? 'text-dk-text-muted hover:text-dk-text' : 'text-charcoal-muted hover:text-charcoal'}`}>
                  ← Upload a different resume
                </button>
                <button onClick={submitDetails} disabled={!isFormValid} className={primaryBtn(isFormValid)}>
                  Continue <ChevronRight size={18} />
                </button>
              </div>
            </motion.div>
          )}

          {step === 'skills' && (
            <motion.div key="skills" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <div className="text-center mb-2">
                <h3 className="font-semibold text-base sm:text-lg">What Do You Want Jobs In?</h3>
                <p className={`hidden sm:block text-sm ${mutedCls}`}>We picked these from your resume. Add or remove any.</p>
              </div>
              <SkillPicker stickyActions initialSkills={foundSkills} onSave={saveSkills} onSkip={() => onComplete()}
                saving={savingSkills} error={skillsError} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
