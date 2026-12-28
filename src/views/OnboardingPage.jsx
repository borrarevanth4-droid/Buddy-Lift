import React, { useState, useRef, useEffect } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { User, Briefcase, MapPin, Phone, Upload, CheckCircle2, ChevronRight, Sparkles, LogOut } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';
import SkillPicker from '@/components/SkillPicker';
import Logo from '@/components/Logo';

export default function OnboardingPage({ user, onComplete }) {
  const { dark, handleLogout } = useTheme();
  const fileInputRef = useRef(null);

  // What was typed is kept on this device (per account) until onboarding is finished or they log out,
  // so closing the browser midway doesn't lose it. The resume file itself can't be kept.
  const draftKey = user?.id ? `bl-onboarding:${user.id}` : null;
  const saved = (() => {
    try { return draftKey ? JSON.parse(localStorage.getItem(draftKey) || 'null') : null; } catch { return null; }
  })();

  const [step, setStep] = useState(saved?.step === 3 ? 3 : 1);
  

  // Members added by email only get the part before @ as a placeholder name; don't pre-fill that.
  const realName = user?.fullName && user.fullName !== (user.email || '').split('@')[0] ? user.fullName.trim() : '';

  // Form state
  const [formData, setFormData] = useState(() => saved?.formData ? { ...saved.formData } : {
    firstName: realName ? realName.split(' ')[0] : '',
    lastName: realName ? realName.split(' ').slice(1).join(' ') : '',
    middleName: '',
    phoneNumber: user?.phoneNumber || '',
    company: user?.currentCompany || '',
    designation: user?.designation || '',
    city: user?.location || '',
  });
  
  const [resume, setResume] = useState(null);
  const [loadingState, setLoadingState] = useState(''); // 'creating', 'parsing', 'analyzing', 'done'
  const [error, setError] = useState('');
  // Step 5: the member confirms the skills read from the resume.
  const [foundSkills, setFoundSkills] = useState([]);
  const [savingSkills, setSavingSkills] = useState(false);
  const [skillsError, setSkillsError] = useState('');

  // Required: name, phone, company, role, city.
  const isFormValid = Boolean(
    formData.firstName.trim() && formData.lastName.trim() && formData.phoneNumber.trim() && formData.company.trim() && formData.designation.trim() && formData.city.trim()
  );

  // Same rule as the server (app/api/users/onboard): digits with an optional +, spaces or dashes; 10–15 digits.
  const isValidPhone = (raw) => /^\+?[\d\s()-]+$/.test(raw.trim()) && /^\d{10,15}$/.test(raw.replace(/\D/g, ''));

  useEffect(() => {
    if (!draftKey || step > 3) return;
    try { localStorage.setItem(draftKey, JSON.stringify({ step, formData })); } catch { /* storage full or blocked */ }
  }, [draftKey, step, formData]);
  const clearDraft = () => { try { if (draftKey) localStorage.removeItem(draftKey); } catch { /* ignore */ } };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleNext = async () => {
    if (!isFormValid) return;
    setError('');
    if (!isValidPhone(formData.phoneNumber)) {
      setError('Please enter a valid mobile number (10 to 15 digits, e.g. +91 98765 43210).');
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/users/check-availability?phoneNumber=${encodeURIComponent(formData.phoneNumber.trim())}`);
      
      const result = await res.json();
      if (!res.ok) throw new Error(result.message || 'Validation failed');
      
      setStep(3);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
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

  const handleSubmit = async (withResume = true) => {
    if (withResume && !resume) return;
    setError('');
    
    setStep(4); // Loading step
    setLoadingState('creating');

    try {
      const data = new FormData();
      data.append('firstName', formData.firstName + (formData.middleName ? ' ' + formData.middleName : ''));
      data.append('lastName', formData.lastName);
      data.append('phoneNumber', formData.phoneNumber.trim());
      data.append('company', formData.company);
      data.append('designation', formData.designation);
      data.append('location', formData.city);
      if (withResume && resume) data.append('resume', resume);

      // Progress labels while the server works (it reads skills and experience from the resume).
      const t1 = setTimeout(() => setLoadingState(withResume ? 'parsing' : 'creating'), 1200);
      const t2 = setTimeout(() => withResume && setLoadingState('analyzing'), 3000);

      const res = await fetch(`${API_BASE_URL}/api/users/onboard`, {
        method: 'POST',
        headers: {
        },
        body: data
      });

      clearTimeout(t1); clearTimeout(t2);
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(result.message || 'Could not save your profile. Please try again.');
        // Problems with the details (name, role, phone) are fixed on step 1.
        err.step = /name|designation|company|phone|mobile|role/i.test(err.message) ? 1 : 3;
        throw err;
      }
      setLoadingState('done');
      clearDraft();
      setTimeout(() => { setFoundSkills(Array.isArray(result.skills) ? result.skills : []); setStep(5); }, 300);
    } catch (err) {
      setError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
      setStep(err.step || 3);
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

  const inputCls = `w-full h-12 px-4 rounded-xl border text-sm transition-all focus:outline-none focus:ring-2 focus:ring-forest/20 focus:border-forest/40 ${
    dark ? 'bg-dk-surface-2 border-dk-border text-dk-text placeholder:text-dk-text-muted' : 'bg-cream-dark/20 border-cream-dark text-charcoal placeholder:text-charcoal-muted'
  }`;
  
  const labelCls = `block text-[12px] font-semibold mb-1.5 uppercase tracking-wider ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`;

  return (
    <div className={`min-h-screen flex items-center justify-center p-4 ${dark ? 'bg-dk-bg text-dk-text' : 'bg-cream text-charcoal'}`}>
      <motion.div 
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className={`w-full max-w-xl rounded-[24px] p-6 lg:p-10 shadow-[var(--shadow-modal)] border ${
          dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark/60'
        }`}
      >
        <div className="flex justify-end -mt-2 -mr-2 mb-2">
          <button type="button" onClick={handleLogout}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 ${dark ? 'text-dk-text-muted hover:bg-dk-surface-2' : 'text-charcoal-muted hover:bg-cream-dark/50'}`}>
            <LogOut size={14} /> Log out
          </button>
        </div>
        <div className="mb-8 text-center">
          <div className="flex justify-center mb-5"><Logo className="h-10" /></div>
          <h1 className="font-display font-bold text-2xl">Complete Your Profile</h1>
          <p className={`text-sm mt-2 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
            Let's build your professional BuddyCard to match you with top referrals.
          </p>
          {user?.membershipExpiry && (user?.isEliteMember || user?.isLegacyMember) && (
            <div className={`mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold ${dark ? 'bg-forest/20 text-forest' : 'bg-forest/10 text-forest'}`}>
              <CheckCircle2 size={14} />
              Membership active
            </div>
          )}
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div key="step1" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>First Name *</label>
                      <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} className={inputCls} placeholder="John" />
                    </div>
                    <div>
                      <label className={labelCls}>Last Name *</label>
                      <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} className={inputCls} placeholder="Doe" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>Middle Name</label>
                      <input type="text" name="middleName" value={formData.middleName} onChange={handleChange} className={inputCls} placeholder="optional" />
                    </div>
                    <div>
                      <label className={labelCls}>Mobile Number *</label>
                      <input type="tel" name="phoneNumber" value={formData.phoneNumber} onChange={handleChange} className={inputCls} placeholder="+91 98765 43210" autoComplete="tel" inputMode="tel" required />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>Company *</label>
                      <input type="text" name="company" value={formData.company} onChange={handleChange} className={inputCls} placeholder="Google" />
                    </div>
                    <div>
                      <label className={labelCls}>Current Role *</label>
                      <input type="text" name="designation" value={formData.designation} onChange={handleChange} className={inputCls} placeholder="Software Engineer" />
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>City / Location *</label>
                    <input type="text" name="city" value={formData.city} onChange={handleChange} className={inputCls} placeholder="San Francisco, CA" />
                  </div>
                </div>

              {error && <p className="text-rose text-sm mt-4 text-center">{error}</p>}

              <div className="mt-8 flex justify-end">
                <button 
                  onClick={handleNext}
                  disabled={!isFormValid}
                  className={`px-8 py-3.5 rounded-xl font-semibold flex items-center gap-2 transition-all ${
                    isFormValid 
                      ? 'gradient-forest text-white shadow-lg hover:shadow-xl hover:-translate-y-0.5' 
                      : `opacity-50 cursor-not-allowed ${dark ? 'bg-dk-surface-2 text-dk-text-muted' : 'bg-cream-dark text-charcoal-muted'}`
                  }`}
                >
                  Continue <ChevronRight size={18} />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div key="step3" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <div className="text-center mb-6">
                <h3 className="font-semibold text-lg">Upload Your Resume</h3>
                <p className={`text-sm ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Final step! We'll read your skills and experience from it automatically.</p>
              </div>

              <div 
                className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-colors ${
                  resume 
                    ? (dark ? 'border-forest bg-forest/10' : 'border-forest bg-forest/5') 
                    : (dark ? 'border-dk-border hover:border-forest/50 hover:bg-dk-surface-2' : 'border-cream-medium hover:border-forest/50 hover:bg-cream-dark/30')
                }`}
                onClick={() => fileInputRef.current?.click()}
              >
                {resume ? (
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full bg-forest text-white flex items-center justify-center mb-3">
                      <CheckCircle2 size={24} />
                    </div>
                    <p className="font-semibold text-forest">{resume.name}</p>
                    <p className="text-xs mt-1 text-forest/70">Click to change file</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <Upload size={36} className={`mb-4 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
                    <p className="font-medium">Drag & drop or click to upload</p>
                    <p className={`text-xs mt-2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>PDF only, up to 5 MB</p>
                  </div>
                )}
                <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleFileChange} />
              </div>

              {error && <p className="text-rose text-sm text-center mt-4">{error}</p>}

              <div className="mt-8 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center justify-between sm:justify-start gap-4 text-sm">
                  <button type="button" onClick={() => { setError(''); setStep(1); }}
                    className={`min-h-[44px] font-medium ${dark ? 'text-dk-text-muted hover:text-dk-text' : 'text-charcoal-muted hover:text-charcoal'}`}>
                    ← Back
                  </button>
                  <button type="button" onClick={() => handleSubmit(false)}
                    className="min-h-[44px] font-medium text-forest hover:underline">
                    Skip for now
                  </button>
                </div>
                <button 
                  onClick={() => handleSubmit(true)}
                  disabled={!resume}
                  className={`px-10 py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${
                    resume 
                      ? 'gradient-forest text-white shadow-lg hover:shadow-xl hover:-translate-y-0.5' 
                      : `opacity-50 cursor-not-allowed ${dark ? 'bg-dk-surface-2 text-dk-text-muted' : 'bg-cream-dark text-charcoal-muted'}`
                  }`}
                >
                  Complete Onboarding <Sparkles size={18} />
                </button>
              </div>
              <p className={`text-xs text-center mt-4 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                Skipping is fine: you can upload your resume later in Profile. Matches are better with it.
              </p>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div key="step4" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="py-10 text-center">
              <div className="relative w-24 h-24 mx-auto mb-8">
                {/* Outer spinning ring */}
                <motion.div 
                  className="absolute inset-0 rounded-full border-4 border-forest/20 border-t-forest"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  {loadingState === 'creating' && <User size={28} className="text-forest animate-pulse" />}
                  {loadingState === 'parsing' && <Briefcase size={28} className="text-forest animate-pulse" />}
                  {loadingState === 'analyzing' && <Sparkles size={28} className="text-forest animate-pulse" />}
                  {loadingState === 'done' && <CheckCircle2 size={32} className="text-emerald-500" />}
                </div>
              </div>

              <h3 className="text-xl font-bold font-display mb-2">
                {loadingState === 'creating' && "Creating Your Profile..."}
                {loadingState === 'parsing' && "Parsing Resume Details..."}
                {loadingState === 'analyzing' && "Extracting your skills..."}
                {loadingState === 'done' && "You're All Set!"}
              </h3>
              
              <p className={`text-sm ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                {loadingState === 'done' ? "Next, check your skills..." : "This will only take a few seconds."}
              </p>
            </motion.div>
          )}

          {step === 5 && (
            <motion.div key="step5" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <div className="text-center mb-2">
                <h3 className="font-semibold text-lg">What Do You Want Jobs In?</h3>
              </div>
              <SkillPicker initialSkills={foundSkills} onSave={saveSkills} onSkip={() => onComplete()}
                saving={savingSkills} error={skillsError} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
