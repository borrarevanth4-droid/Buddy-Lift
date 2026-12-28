import { m as motion, AnimatePresence } from 'framer-motion';
import {
  Briefcase, MapPin, Send, FileText, Tag, Link2, Handshake,
  Globe, AlertCircle, Upload, Check, Mail,
  ChevronRight, ChevronLeft, X, TriangleAlert, Loader2, ScanLine, Pencil, Maximize2
} from 'lucide-react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';
import { safeJobUrl } from '@/utils/jobLink';
import { cleanOcrText } from '@/utils/ocrClean';
import SlideToVouch from '@/components/SlideToVouch';
import useBackToClose from '@/utils/useBackToClose';
import { JOB_POST_TYPE } from '@/utils/referralKind';
import LiftSuccess from '@/components/LiftSuccess';

/* ─── Referral Tiers ──────────────────────────────────────────────────── */
// Two kinds of post: a Direct Referral (slide on) or a plain Job post (src/utils/referralKind.js).
const REFERRAL_TIERS = [
  { id: 'DIRECT_VOUCHER', label: 'Direct Referral', needsExternalUrl: false, needsDescription: true },
  { id: JOB_POST_TYPE, label: 'Job post', needsExternalUrl: true, needsDescription: false },
];

/* ─── Job links ───────────────────────────────────────────────────────── */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BAD_EMAIL_MESSAGE = "That isn't an email address. Use the form name@company.com";
const BAD_URL_MESSAGE = "That isn't a web link. Paste the full job link, e.g. https://careers.company.com/jobs/123";

// "careers.google.com/123" → "https://careers.google.com/123"; null when it isn't a web link.
function normalizeJobUrl(value) {
  if (!String(value || '').trim()) return null;
  return safeJobUrl(value) || null;
}

/* ─── Step reveal animation ───────────────────────────────────────────── */
// Same limits as the API (lib/jobs.js createJobSchema).
const MAX_SKILLS = 30;
const MAX_SKILL_CHARS = 50;

/** Adds skills to a list, skipping ones already there (any letter case), up to MAX_SKILLS. */
function mergeSkills(list, added) {
  const out = [...list];
  const seen = new Set(out.map(s => s.toLowerCase()));
  for (const raw of added) {
    const s = String(raw).trim();
    if (s && s.length <= MAX_SKILL_CHARS && !seen.has(s.toLowerCase()) && out.length < MAX_SKILLS) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
}

/* One section per slide, with a segmented bar on top (no long scrolling form). */
const STEPS = [
  { n: 1, label: 'Referral & photo' },
  { n: 2, label: 'Details' },
  { n: 3, label: 'Skills' },
  { n: 4, label: 'Description' },
  { n: 5, label: 'Review' },
];
const LAST_STEP = STEPS.length;
const LINK_OR_EMAIL_MESSAGE = 'Add a job link or a contact email so applicants know where to apply.';

// Slides move sideways: forward comes in from the right, back from the left. Short and transform-only,
// so it stays smooth on phones.
const slide = {
  enter: (dir) => ({ x: dir > 0 ? 48 : -48, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir) => ({ x: dir > 0 ? -48 : 48, opacity: 0 }),
};
const slideTransition = { duration: 0.22, ease: [0.32, 0.72, 0, 1] };

function StepBar({ step, maxStep, onJump, dark }) {
  const current = STEPS[step - 1];
  return (
    <div className="mb-3 sm:mb-5">
      <div className="flex items-center gap-1.5" role="list" aria-label="Progress">
        {STEPS.map(s => {
          const done = s.n < step;
          const active = s.n === step;
          const reachable = s.n <= maxStep && !active;
          return (
            <button key={s.n} type="button" role="listitem" disabled={!reachable} onClick={() => onJump(s.n)}
              aria-label={`Step ${s.n}: ${s.label}${done ? ' (done)' : active ? ' (current)' : ''}`}
              aria-current={active ? 'step' : undefined}
              className={`flex-1 py-3 -my-1 ${reachable ? 'cursor-pointer' : 'cursor-default'}`}>
              <span className={`block h-1.5 rounded-full transition-colors duration-300 ${
                done ? 'gradient-forest' : active ? 'bg-mint' : dark ? 'bg-dk-surface-2' : 'bg-cream-dark'
              }`} />
            </button>
          );
        })}
      </div>
      <div className={`flex items-center justify-between text-[13px] mt-1 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
        <span className="font-semibold text-forest"><span className="sm:hidden">Post a Referral · </span>{current.label}</span>
        <span>Step {step} of {LAST_STEP}</span>
      </div>
    </div>
  );
}

/* ─── Section Card wrapper ────────────────────────────────────────────── */
function SlideTitle({ title, hint, badge, dark }) {
  return (
    <div className="mb-3 sm:mb-4">
      <div className="flex items-center gap-2">
        <h2 className="font-display font-bold text-lg">{title}</h2>
        {badge && <span className={`text-[11.5px] font-medium ml-auto px-2 py-0.5 rounded-full ${dark ? 'bg-forest/15 text-sage' : 'bg-forest/10 text-forest'}`}>{badge}</span>}
      </div>
      {hint && <p className={`text-[12px] mt-0.5 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{hint}</p>}
    </div>
  );
}
function StepCard({ dark, children, className = '' }) {
  return (
    <div className={`rounded-2xl border p-4 sm:p-5 ${
      dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark shadow-sm'
    } ${className}`}>
      {children}
    </div>
  );
}

/* ─── Shared input style ──────────────────────────────────────────────── */
function useInputCls(dark) {
  return `w-full h-11 px-4 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/15 focus:border-forest/30 transition ${
    dark
      ? 'bg-dk-surface-2 border-dk-border text-dk-text placeholder:text-dk-text-muted'
      : 'bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/60'
  }`;
}

/* ════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ════════════════════════════════════════════════════════════════════════ */
export default function PostJobPage({ onJobPosted, user }) {
  const { dark } = useTheme();
  const inputCls = useInputCls(dark);
  const fileInputRef = useRef(null);

  // ── State ──────────────────────────────────────────────────────────────
  const [submitted, setSubmitted]       = useState(false);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');

  // Which slide is showing (STEPS), which way the last move went, and the furthest slide reached
  // (the bar lets you jump back to any slide up to that one).
  const [nav, setNav] = useState({ step: 1, dir: 1 });
  const step = nav.step;
  const [maxStep, setMaxStep] = useState(1);
  useEffect(() => { setMaxStep(m => Math.max(m, step)); }, [step]);
  const goTo = (n) => {
    setDescFull(false);
    setNav(p => ({ step: n, dir: n >= p.step ? 1 : -1 }));
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Referral type
  // One form. Sliding makes it a Direct Referral; otherwise it's a Job post.
  const [vouch, setVouch] = useState(false);

  // Auto-fill from a photo of the posting
  const [ingestFile, setIngestFile]       = useState(null);
  const [ingestStatus, setIngestStatus]   = useState('idle'); // idle|ocr|parsing|done|error
  const [ingestProgress, setIngestProgress] = useState(0);
  const [ingestSkipped, setIngestSkipped] = useState(false);
  const [ingestError, setIngestError]     = useState('');
  const [parsedData, setParsedData]       = useState(null);
  const [previewExpanded, setPreviewExpanded] = useState(true);

  // Core fields
  const [title, setTitle]               = useState('');
  const [companyName, setCompanyName]   = useState('');
  const [location, setLocation]         = useState('');
  const [workType, setWorkType]         = useState(''); // chosen by the poster (a preset made office jobs look remote)
  const [externalUrl, setExternalUrl]   = useState('');
  const [urlError, setUrlError]         = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [emailError, setEmailError]     = useState('');

  // Enrichment fields
  const [salary, setSalary]             = useState('');
  const [experience, setExperience]     = useState('');
  const [description, setDescription]   = useState('');
  const [skills, setSkills]             = useState([]); // added by the poster or from the photo
  const [skillDraft, setSkillDraft]     = useState('');
  const [skillError, setSkillError]     = useState('');

  // Description box: grows with what's typed (up to most of the screen), or fills the screen.
  const descRef = useRef(null);
  // The description was filled from the photo: ask the poster to check it (OCR makes mistakes on
  // designed posters) and let them compare with the photo.
  const [descFromPhoto, setDescFromPhoto] = useState(false);
  const descNow = useRef('');
  descNow.current = description;
  const [photoUrl, setPhotoUrl] = useState('');
  useEffect(() => {
    if (!ingestFile) { setPhotoUrl(''); return undefined; }
    const url = URL.createObjectURL(ingestFile);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [ingestFile]);
  const [descFull, setDescFull] = useState(false);
  useEffect(() => {
    const el = descRef.current;
    if (!el || descFull) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [description, step, descFull]);
  useEffect(() => {
    if (!descFull) return undefined;
    descRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [descFull]);
  const descWords = description.trim() ? description.trim().split(/\s+/).length : 0;


  // "SIEM, Splunk" → two chips; duplicates (any case) and overlong entries are skipped.
  const addSkillsFromDraft = () => {
    const parts = skillDraft.split(',').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!parts.length) return;
    if (parts.some(p => p.length > MAX_SKILL_CHARS)) { setSkillError(`A skill can be at most ${MAX_SKILL_CHARS} characters.`); return; }
    const next = mergeSkills(skills, parts);
    if (next.length === skills.length) { setSkillError('Already added.'); return; }
    if (skills.length + parts.length > MAX_SKILLS && next.length >= MAX_SKILLS) setSkillError(`You can add up to ${MAX_SKILLS} skills.`);
    setSkills(next);
    setSkillDraft('');
  };

  // De-duplication
  const [dupWarning, setDupWarning]     = useState(null);
  const dupCheckTimer = useRef(null);

  const referralTier = vouch ? 'DIRECT_VOUCHER' : JOB_POST_TYPE;
  const currentTier = REFERRAL_TIERS.find(t => t.id === referralTier);
  const descLabel = currentTier?.needsDescription ? 'Job description' : 'Notes for applicants';

  // Company: only what the poster types (or a photo shows); never filled from the profile.


  // ── De-duplication check ───────────────────────────────────────────────
  const checkDuplicate = useCallback(async (t, c) => {
    if (!t || t.length < 4 || !c || c.length < 2) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/jobs/check-duplicate?title=${encodeURIComponent(t)}&company=${encodeURIComponent(c)}`,
        { headers: {} }
      );
      const data = await res.json();
      setDupWarning(data.duplicate ? data : null);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    clearTimeout(dupCheckTimer.current);
    dupCheckTimer.current = setTimeout(() => checkDuplicate(title, companyName), 700);
    return () => clearTimeout(dupCheckTimer.current);
  }, [title, companyName, checkDuplicate]);

  // ── Auto-fill from a photo ─────────────────────────────────────────────
  // The AI reads the photo on the server (/api/jobs/parse-image). When AI is off or can't read it,
  // the text is read in the browser (Tesseract OCR) and the server picks out the fields
  // (/api/jobs/parse-jd: AI on the text if it can, plain rules otherwise).
  const handleIngestFile = async (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      setIngestError('Please choose a photo (JPG, PNG or WebP).');
      setIngestStatus('error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setIngestError('The photo must be 10 MB or smaller.');
      setIngestStatus('error');
      return;
    }
    setIngestError('');
    setIngestFile(file);
    setIngestStatus('ocr');
    setIngestProgress(10);

    try {
      let rawText = '';
      let parsed = null;
      setIngestStatus('parsing');
      setIngestProgress(30);
      {
        const fd = new FormData();
        fd.append('image', file);
        const res = await fetch(`${API_BASE_URL}/api/jobs/parse-image`, { method: 'POST', body: fd });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
          parsed = body;
          rawText = body.description || '';
        } else if (body.code !== 'AI_UNAVAILABLE') {
          throw new Error(body.message || 'Could not read the job details.');
        }
      }

      if (!parsed) {
        setIngestStatus('ocr');
        setIngestProgress(15);
        try {
          const { createWorker } = await import('tesseract.js');
          const worker = await createWorker('eng', 1, {
            logger: (m) => {
              if (m.status === 'recognizing text') {
                setIngestProgress(15 + Math.round(m.progress * 55));
              }
            }
          });
          // Word-level results too: their confidence lets the cleaner drop what OCR was unsure of.
          const { data } = await worker.recognize(file, {}, { text: true, blocks: true });
          rawText = cleanOcrText(data).text;
          await worker.terminate();
        } catch (ocrErr) {
          console.warn('[OCR] could not read the photo:', ocrErr);
        }
        if (rawText.length < 20) {
          setIngestError("We couldn't read text in this photo. Try a clearer, straight-on photo, or fill in the details below.");
          setIngestStatus('error');
          return;
        }

        setIngestProgress(75);
        setIngestStatus('parsing');

        const res = await fetch(`${API_BASE_URL}/api/jobs/parse-jd`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawText })
        });

        parsed = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(parsed.message || 'Could not read the job details.');
      }
      setIngestProgress(100);

      // Auto-populate fields
      if (parsed.title)           setTitle(parsed.title);
      if (parsed.location)        setLocation(parsed.location);
      if (parsed.experienceRange) setExperience(parsed.experienceRange);
      if (parsed.salaryRange)     setSalary(parsed.salaryRange);
      if (parsed.contactEmail)    { setContactEmail(parsed.contactEmail); setEmailError(''); }
      // The company from the photo.
      if (parsed.company) setCompanyName(parsed.company);
      if (parsed.workType) setWorkType(w => w || parsed.workType.charAt(0) + parsed.workType.slice(1).toLowerCase());
      if (parsed.applyUrl) setExternalUrl(u => u || parsed.applyUrl);
      // Skills go into the Skills field (the poster can add or remove them). The posting's own text
      // becomes the description if there isn't one yet, so nothing from the photo is lost.
      if (parsed.skills?.length > 0) setSkills(prev => mergeSkills(prev, parsed.skills));
      if (!descNow.current.trim()) {
        setDescription(rawText.trim());
        setDescFromPhoto(true);
      }

      // Store full result for preview
      setParsedData(parsed);
      setPreviewExpanded(true);

      setIngestStatus('done');
      // Advance to details
      // Functional update: by the time this runs the page may already be on a later step.
      setTimeout(() => setNav(p => (p.step === 1 ? { step: 2, dir: 1 } : p)), 500);

    } catch (err) {
      console.error('Auto-fill error:', err);
      setIngestError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
      setIngestStatus('error');
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so choosing the same photo again still triggers a change
    if (file) handleIngestFile(file);
  };

  const handleSkipIngestion = () => {
    setIngestSkipped(true);
    goTo(2);
  };

  /** What's missing on a slide, or '' when it's complete. */
  const validateStep = (n) => {
    if (n === 2) {
      if (!title.trim()) return 'Add the job title.';
      if (!workType) return 'Choose the work type: Remote, Hybrid or Onsite.';
      // A Job post needs a job link or a contact email (or both).
      if (currentTier?.needsExternalUrl && !externalUrl.trim() && !contactEmail.trim()) return LINK_OR_EMAIL_MESSAGE;
      // A link or email that is given must be valid.
      if (currentTier?.needsExternalUrl && externalUrl.trim()) {
        const url = normalizeJobUrl(externalUrl);
        if (!url) { setUrlError(BAD_URL_MESSAGE); return BAD_URL_MESSAGE; }
        if (url !== externalUrl) setExternalUrl(url);
      }
      if (contactEmail.trim() && !EMAIL_RE.test(contactEmail.trim())) {
        setEmailError(BAD_EMAIL_MESSAGE);
        return BAD_EMAIL_MESSAGE;
      }
    }
    if (n === 3 && currentTier?.id === 'DIRECT_VOUCHER' && !experience.trim()) return 'Experience required is mandatory for a Direct Referral.';
    if (n === 4 && currentTier?.needsDescription && !description.trim()) return 'A job description is mandatory for a Direct Referral so applicants know the requirements.';
    return '';
  };

  const next = () => {
    const msg = validateStep(step);
    if (msg) { setError(msg); return; }
    setError('');
    goTo(Math.min(step + 1, LAST_STEP));
  };
  const back = () => { setError(''); goTo(Math.max(step - 1, 1)); };
  const jump = (n) => { setError(''); goTo(n); };
  // Back (the app's button, the phone's button or a swipe) goes one step back before leaving the page.
  useBackToClose(step > 1 && !submitted, back, step);

  // ── Submit ─────────────────────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e?.preventDefault();
    setError('');
    // Every slide is checked again; the first one with something missing is shown.
    for (const n of [2, 3, 4]) {
      const msg = validateStep(n);
      if (msg) { setError(msg); goTo(n); return; }
    }
    setLoading(true);
    const jobUrl = currentTier?.needsExternalUrl && externalUrl.trim() ? normalizeJobUrl(externalUrl) : null;

    const jobData = {
      title,
      companyName,
      location,
      workType: workType.toUpperCase(),
      referralType: referralTier,
      salaryRange: salary,
      jobDescription: description?.trim() || null,
      skills,
      experienceRange: experience || 'Not specified',
      externalJobUrl: jobUrl,
      contactEmail: contactEmail.trim() || null,
    };

    try {
      const res = await fetch(`${API_BASE_URL}/api/jobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(jobData)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to post referral.');
      }
      setSubmitted(true);
      if (onJobPosted) setTimeout(() => onJobPosted(), 2200);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSubmitted(false); setVouch(false); setNav({ step: 1, dir: 1 }); setMaxStep(1);
    setTitle(''); setCompanyName(''); setLocation(''); setWorkType('');
    setExternalUrl(''); setContactEmail(''); setEmailError(''); setSalary(''); setExperience(''); setDescription(''); setSkills([]); setSkillDraft('');
    setIngestFile(null); setDescFromPhoto(false); setIngestStatus('idle'); setIngestProgress(0); setIngestSkipped(false); setParsedData(null);
    setDupWarning(null); setError('');
  };

  /* ── Success screen ─────────────────────────────────────────────────── */
  if (submitted) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-20 sm:py-24 max-w-sm mx-auto">
        <div className="mb-6"><LiftSuccess /></div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05, duration: 0.35 }}>
          <h2 className="font-display font-bold text-xl mb-2">Referral Posted</h2>
          <p className={`text-sm max-w-xs leading-relaxed ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
            Your <strong>{currentTier?.label}</strong> referral is now live. Matching buddies will see it immediately.
          </p>
        </motion.div>
        <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }} onClick={resetForm}
          className="mt-7 px-6 py-3 rounded-xl bg-forest/10 text-forest font-semibold text-sm hover:bg-forest/15 transition-colors min-h-[44px]">
          Post Another Referral
        </motion.button>
      </div>
    );
  }

  /* ── Main render ────────────────────────────────────────────────────── */
  return (
    <div className="max-w-lg mx-auto w-full pb-12">

      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="sm:mb-6">
        {/* On phones the title rides in the progress line instead, to keep every step on one screen. */}
        <h1 className="sr-only sm:not-sr-only font-display font-bold text-2xl">Post a Referral</h1>
        <p className={`hidden sm:block text-sm mt-1 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
          Slide for a Direct Referral if you'll forward resumes yourself; the form guides you through the rest.
        </p>
      </motion.div>


      <StepBar step={step} maxStep={maxStep} onJump={jump} dark={dark} />

      <div className="overflow-hidden -mx-1 px-1 pb-1">
        <AnimatePresence mode="wait" custom={nav.dir} initial={false}>
          <motion.div key={step} custom={nav.dir} variants={slide} initial="enter" animate="center" exit="exit" transition={slideTransition}>
            <StepCard dark={dark}>

              {/* ── 1: Direct Referral slider, then auto-fill from a photo ── */}
              {step === 1 && (
                <>
                  <SlideToVouch on={vouch} onChange={(v) => { setVouch(v); setError(''); }} dark={dark} />
                  <div className={`my-4 border-t ${dark ? 'border-dk-border' : 'border-cream-dark'}`} />
                  <SlideTitle dark={dark} title="Auto-fill from a photo" badge="Optional" hint="Upload a screenshot, or skip and type the details." />
                {ingestStatus === 'idle' && !ingestSkipped && (
                  <>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`w-full flex flex-row sm:flex-col items-center justify-center gap-3 sm:gap-2 py-4 sm:py-6 px-4 rounded-xl border-2 border-dashed transition cursor-pointer ${
                        dark
                          ? 'border-dk-border hover:border-forest/40 hover:bg-forest/5'
                          : 'border-cream-medium hover:border-forest/40 hover:bg-forest/5'
                      }`}
                    >
                      <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark/60'}`}>
                        <ScanLine size={20} className={dark ? 'text-dk-text-muted' : 'text-charcoal-muted'} />
                      </div>
                      <div className="text-left sm:text-center">
                        <p className="text-[13px] font-semibold">Upload a Photo of the Job Posting</p>
                        <p className={`text-[12.5px] mt-0.5 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/70'}`}>JPG, PNG or WebP · up to 10 MB</p>
                      </div>
                    </button>
                  </>
                )}

                {/* Parsing progress */}
                {(ingestStatus === 'ocr' || ingestStatus === 'parsing') && (
                  <div className="py-4">
                    <div className="flex items-center gap-3 mb-3">
                      <Loader2 size={18} className="animate-spin text-forest" />
                      <div className="flex-1">
                        <p className="text-[13px] font-semibold">
                          {ingestStatus === 'ocr' ? 'Reading the photo...' : 'Filling in the details...'}
                        </p>
                        <p className={`text-[12.5px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                          {ingestStatus === 'ocr' ? 'Reading the text in your photo' : 'This takes a second'}
                        </p>
                      </div>
                      <span className="text-[12px] font-mono font-bold text-forest">{ingestProgress}%</span>
                    </div>
                    <div className={`h-1.5 rounded-full ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`}>
                      <motion.div
                        className="h-full rounded-full gradient-forest"
                        animate={{ width: `${ingestProgress}%` }}
                        transition={{ duration: 0.4 }}
                      />
                    </div>
                  </div>
                )}

                {/* Done — Rich Extraction Preview */}
                {ingestStatus === 'done' && parsedData && (
                  <div className={`rounded-xl border overflow-hidden ${
                    dark ? 'border-forest/20 bg-forest/5' : 'border-forest/15 bg-forest/3'
                  }`}>
                    {/* Header row */}
                    <div className={`flex items-center gap-2.5 px-4 py-3 ${
                      dark ? 'bg-forest/10' : 'bg-forest/8'
                    }`}>
                      <div className="w-7 h-7 rounded-lg gradient-forest flex items-center justify-center shrink-0">
                        <ScanLine size={13} className="text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-bold text-forest">Extraction Preview</p>
                        <p className={`text-[12.5px] truncate ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                          {ingestFile?.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewExpanded(v => !v)}
                          className={`text-[12.5px] font-semibold px-2.5 py-1 rounded-lg transition-colors ${
                            dark ? 'bg-dk-surface-2 text-dk-text-secondary hover:text-dk-text' : 'bg-white/70 text-charcoal-muted hover:text-charcoal'
                          }`}
                        >
                          {previewExpanded ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setIngestStatus('idle'); setIngestFile(null); setDescFromPhoto(false); setIngestProgress(0); setParsedData(null); }}
                          className={`p-1.5 rounded-lg transition-colors ${
                            dark ? 'hover:bg-dk-surface-2 text-dk-text-muted' : 'hover:bg-white/70 text-charcoal-muted'
                          }`}
                          title="Clear & re-upload"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Extracted fields grid */}
                    <AnimatePresence>
                      {previewExpanded && (
                        <motion.div
                          key="preview-body"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="px-4 py-3 space-y-2.5"
                        >
                          {/* Helper row */}
                          {([
                            { label: 'Job Title',   value: parsedData.title,           icon: '💼' },
                            { label: 'Company',     value: parsedData.company,          icon: '🏢' },
                            { label: 'Location',    value: parsedData.location,         icon: '📍' },
                            { label: 'Experience',  value: parsedData.experienceRange,  icon: '⏳' },
                            { label: 'Salary',      value: parsedData.salaryRange,      icon: '💰' },
                            { label: 'Email',       value: parsedData.contactEmail,     icon: '✉️' },
                          ]).filter(f => f.value).map(field => (
                            <div key={field.label} className="flex items-start gap-2.5">
                              <span className="text-[13px] mt-0.5 shrink-0">{field.icon}</span>
                              <div className="flex-1 min-w-0">
                                <span className={`text-[11.5px] font-bold uppercase tracking-wide ${
                                  dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'
                                }`}>{field.label}</span>
                                <p className={`text-[13px] font-semibold leading-tight mt-0.5 ${
                                  dark ? 'text-dk-text' : 'text-charcoal'
                                }`}>{field.value}</p>
                              </div>
                            </div>
                          ))}

                          {/* Skills as tags */}
                          {parsedData.skills?.length > 0 && (
                            <div className="flex items-start gap-2.5">
                              <span className="text-[13px] mt-0.5 shrink-0">🔧</span>
                              <div className="flex-1 min-w-0">
                                <span className={`text-[11.5px] font-bold uppercase tracking-wide ${
                                  dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'
                                }`}>Skills Detected</span>
                                <div className="flex flex-wrap gap-1.5 mt-1.5">
                                  {parsedData.skills.slice(0, 12).map(skill => (
                                    <span key={skill} className={`text-[12.5px] font-medium px-2 py-0.5 rounded-full ${
                                      dark ? 'bg-forest/15 text-sage border border-forest/20' : 'bg-forest/8 text-forest border border-forest/15'
                                    }`}>{skill}</span>
                                  ))}
                                  {parsedData.skills.length > 12 && (
                                    <span className={`text-[12.5px] px-2 py-0.5 rounded-full ${
                                      dark ? 'text-dk-text-muted' : 'text-charcoal-muted'
                                    }`}>+{parsedData.skills.length - 12} more</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Edit nudge */}
                          <div className={`flex items-center gap-1.5 pt-1 text-[12.5px] font-medium ${
                            dark ? 'text-dk-text-muted' : 'text-charcoal-muted/70'
                          }`}>
                            <Check size={11} className="text-forest shrink-0" />
                            Fields filled in from the photo; check them on the next slides
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {/* Error */}
                {ingestStatus === 'error' && (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-red-500/10">
                    <AlertCircle size={16} className="text-red-500 shrink-0" />
                    <div className="flex-1">
                      <p className="text-[13px] font-semibold text-red-500">Could not fill in the details</p>
                      <p className={`text-[12.5px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{ingestError || 'Please fill in the fields manually below.'}</p>
                    </div>
                    <button type="button" onClick={() => { setIngestStatus('idle'); setIngestFile(null); setDescFromPhoto(false); goTo(2); }}
                      className="text-[12.5px] font-semibold text-red-500 hover:underline">Dismiss</button>
                  </div>
                )}

                {ingestSkipped && (
                  <div className={`flex flex-wrap items-center justify-between gap-2 text-[12px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/70'}`}>
                    <span className="flex items-center gap-2">
                      <Check size={13} className="text-forest" /> Filling in manually
                    </span>
                    {/* Changed your mind? Bring the photo upload back (what's typed below is kept). */}
                    <button type="button" id="ingest-undo-skip"
                      onClick={() => { setIngestSkipped(false); setIngestStatus('idle'); setIngestError(''); }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors ${
                        dark ? 'text-sage hover:bg-forest/15' : 'text-forest hover:bg-forest/10'
                      }`}>
                      <ScanLine size={13} /> Upload a photo instead
                    </button>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                  id="ingest-file-input"
                />
                </>
              )}

              {/* ── 2: Job details ── */}
              {step === 2 && (
                <>
                  <SlideTitle dark={dark} title="Job details" hint="The basics members see first." />
                  {/* Enter in a field moves to the next slide. */}
                  <form onSubmit={(e) => { e.preventDefault(); next(); }} className="space-y-3 sm:space-y-4" noValidate>
                  {/* Duplicate warning */}
                  <AnimatePresence>
                    {dupWarning && (
                      <motion.div
                        key="dup"
                        initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                        className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20"
                      >
                        <TriangleAlert size={15} className="text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-[12px] text-amber-600 dark:text-amber-400 leading-relaxed">
                          A similar role at <strong>{dupWarning.company}</strong> was posted{' '}
                          {dupWarning.daysAgo === 0 ? 'today' : `${dupWarning.daysAgo} day${dupWarning.daysAgo !== 1 ? 's' : ''} ago`}{' '}
                          by <strong>{dupWarning.postedBy}</strong>. Check the feed before posting.
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Job Title */}
                  <div>
                    <label className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">
                      Job Title *
                    </label>
                    <div className="relative">
                      <Briefcase size={15} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'}`} />
                      <input
                        type="text"
                        value={title}
                        onChange={e => { setTitle(e.target.value); if (error) setError(''); }}
                        placeholder="e.g. Senior Frontend Engineer"
                        required
                        className={`${inputCls} pl-10`}
                        id="job-title-input"
                      />
                    </div>
                  </div>

                  {/* Company and location side by side (notes about the company below them) */}
                  <div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="min-w-0">
                    <label className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">
                      Company
                    </label>
                    <div className="relative">
                      <Briefcase size={15} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'}`} />
                      <input
                        type="text"
                        value={companyName}
                        onChange={e => setCompanyName(e.target.value)}
                        placeholder="e.g. Google"
                        className={`${inputCls} pl-10`}
                        id="company-name-input"
                      />
                    </div>
                      </div>
                      <div className="min-w-0">
                    <label className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">Location</label>
                    <div className="relative">
                      <MapPin size={15} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'}`} />
                      <input
                        type="text"
                        value={location}
                        onChange={e => setLocation(e.target.value)}
                        placeholder="e.g. Pune"
                        className={`${inputCls} pl-10`}
                        id="location-input"
                      />
                    </div>
                      </div>
                    </div>
                  </div>

                  {/* Work Type */}
                  <div>
                    <label className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">Work Type</label>
                    <div className="flex gap-2">
                      {['Remote', 'Hybrid', 'Onsite'].map(t => (
                        <button
                          key={t} type="button" aria-pressed={workType === t} onClick={() => { setWorkType(t); if (error) setError(''); }}
                          className={`flex-1 py-2.5 rounded-full border text-[13px] font-medium transition min-h-[40px] ${
                            workType === t
                              ? 'gradient-forest text-white border-forest shadow-sm'
                              : dark
                                ? 'bg-dk-surface-2 border-dk-border text-dk-text-secondary hover:border-forest/30'
                                : 'bg-white border-cream-dark text-charcoal-muted hover:border-forest/30'
                          }`}
                        >{t}</button>
                      ))}
                    </div>
                  </div>

                  {/* Job link and contact email: a Job post needs at least one. */}
                  {/* External URL */}
                  <AnimatePresence>
                    {currentTier?.needsExternalUrl && (
                      <motion.div key="url" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                        <label className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">
                          Job / Portal URL <span className="font-normal normal-case">(link or email *)</span>
                        </label>
                        <div className="relative">
                          <Globe size={15} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'}`} />
                          <input
                            type="text"
                            inputMode="url"
                            autoCapitalize="none"
                            autoCorrect="off"
                            value={externalUrl}
                            onChange={e => { setExternalUrl(e.target.value); setUrlError(''); }}
                            onBlur={() => {
                              const url = normalizeJobUrl(externalUrl);
                              if (url) setExternalUrl(url);
                              else if (externalUrl.trim()) setUrlError(BAD_URL_MESSAGE);
                            }}
                            placeholder="https://careers.company.com/..."
                            aria-invalid={!!urlError}
                            aria-describedby={urlError ? 'external-url-error' : undefined}
                            className={`${inputCls} pl-10 ${urlError ? 'border-rose focus:border-rose focus:ring-rose/20' : ''}`}
                            id="external-url-input"
                          />
                        </div>
                        {urlError && (
                          <p id="external-url-error" className="mt-1.5 text-[12.5px] flex items-center gap-1 text-rose">
                            <AlertCircle size={11} className="shrink-0" /> {urlError}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Contact email (optional; filled from the photo when it shows one) */}
                  <div>
                    <label htmlFor="contact-email-input" className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">
                      Contact Email <span className="font-normal normal-case">{currentTier?.needsExternalUrl ? '(link or email *)' : '(optional)'}</span>
                    </label>
                    <div className="relative">
                      <Mail size={15} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/60'}`} />
                      <input
                        type="email"
                        inputMode="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        maxLength={254}
                        value={contactEmail}
                        onChange={e => { setContactEmail(e.target.value); setEmailError(''); }}
                        onBlur={() => { if (contactEmail.trim() && !EMAIL_RE.test(contactEmail.trim())) setEmailError(BAD_EMAIL_MESSAGE); }}
                        placeholder="e.g. careers@company.com"
                        aria-invalid={!!emailError}
                        aria-describedby={emailError ? 'contact-email-error' : 'contact-email-hint'}
                        className={`${inputCls} pl-10 ${emailError ? 'border-rose focus:border-rose focus:ring-rose/20' : ''}`}
                        id="contact-email-input"
                      />
                    </div>
                    {emailError ? (
                      <p id="contact-email-error" className="mt-1.5 text-[12.5px] flex items-center gap-1 text-rose">
                        <AlertCircle size={11} className="shrink-0" /> {emailError}
                      </p>
                    ) : (
                      <p id="contact-email-hint" className={`mt-1.5 text-[12.5px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                        Where applicants send their resume; shown on the job.
                      </p>
                    )}
                  </div>

                  {/* Note: what a Direct Referral means */}
                  {vouch && (
                    <div className={`flex gap-2 p-3 rounded-xl border text-[13px] leading-relaxed ${
                      dark ? 'bg-emerald-500/10 border-emerald-500/25 text-dk-text-secondary' : 'bg-emerald-50 border-emerald-200 text-charcoal-light'}`}
                      id="direct-referral-note">
                      <Handshake size={16} className="shrink-0 mt-0.5 text-emerald-600" />
                      <span><strong>Note: Direct Referral.</strong> You personally forward strong resumes to the hiring manager or HR.
                        Experience and a job description are required.</span>
                    </div>
                  )}
                    <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
                  </form>
                </>
              )}

              {/* ── 3: Pay, experience and skills ── */}
              {step === 3 && (
                <>
                  <SlideTitle dark={dark} title="Pay, experience & skills" badge={currentTier?.id === 'DIRECT_VOUCHER' ? 'Experience required' : 'Optional'}
                    hint="Members with these skills see it under “For you”." />
                  <div className="space-y-3 sm:space-y-4">
                  {/* Salary and experience side by side */}
                  <div className="grid grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">Salary</label>
                    <input type="text" value={salary} onChange={e => setSalary(e.target.value)}
                      placeholder="e.g. ₹25L–₹45L"
                      className={inputCls} id="salary-input" />
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">
                      Experience {currentTier?.id === 'DIRECT_VOUCHER' ? '*' : ''}
                    </label>
                    <input type="text" value={experience} onChange={e => setExperience(e.target.value)}
                      placeholder="e.g. 3-5 years"
                      required={currentTier?.id === 'DIRECT_VOUCHER'}
                      className={inputCls} id="experience-input" />
                  </div>
                  </div>
                  {/* Skills (chips) */}
                  <div>
                    <label htmlFor="skill-input" className="block text-[12px] font-semibold uppercase tracking-wide mb-1.5 text-charcoal-muted dark:text-dk-text-muted">
                      Skills <span className="normal-case font-normal tracking-normal">({skills.length}/{MAX_SKILLS})</span>
                    </label>
                    {skills.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2.5">
                        {skills.map(s => (
                          <span key={s} className={`inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full text-[12px] font-medium border ${
                            dark ? 'bg-forest/15 text-sage border-forest/30' : 'bg-sage-light/40 text-forest border-forest/15'
                          }`}>
                            {s}
                            <button type="button" onClick={() => setSkills(list => list.filter(x => x !== s))} aria-label={`Remove ${s}`}
                              className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10">
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input id="skill-input" type="text" value={skillDraft}
                        onChange={e => { setSkillDraft(e.target.value); setSkillError(''); }}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addSkillsFromDraft(); } }}
                        maxLength={120}
                        placeholder="e.g. SIEM, Splunk, Incident Response"
                        className={`${inputCls} flex-1 min-w-0`} />
                      <button type="button" onClick={addSkillsFromDraft} disabled={!skillDraft.trim()}
                        className="shrink-0 px-4 rounded-xl text-sm font-semibold flex items-center gap-1 gradient-forest text-white disabled:opacity-40">
                        <Tag size={14} /> Add
                      </button>
                    </div>
                    {skillError && <p className="text-rose text-[12.5px] mt-1.5">{skillError}</p>}
                    <p className={`text-[12.5px] mt-1.5 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/70'}`}>
                      Press Enter or comma to add. Skills in the description are added too.
                    </p>
                  </div>
                  </div>
                </>
              )}

              {/* ── 4: Description ── */}
              {step === 4 && (
                <>
                  <SlideTitle dark={dark} title={currentTier?.needsDescription ? 'Job description' : 'Notes for applicants'}
                    badge={currentTier?.needsDescription ? 'Required' : 'Optional'} />
                  {/* Description / Notes: grows with the text, and opens full screen for long posts
                      (drawn at the page's top level then, since the sliding card would trap a fixed box). */}
                  {(() => { const box = (
                  <div className={descFull ? `fixed inset-0 z-50 flex flex-col p-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] pb-[calc(env(safe-area-inset-bottom,0px)+16px)] ${dark ? 'bg-dk-bg' : 'bg-cream'}` : ''}
                    role={descFull ? 'dialog' : undefined} aria-modal={descFull || undefined} aria-label={descFull ? descLabel : undefined}
                    onKeyDown={e => { if (e.key === 'Escape' && descFull) setDescFull(false); }}>
                    {descFull && (
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="font-display font-bold text-lg">{descLabel}</h2>
                        <button type="button" onClick={() => setDescFull(false)}
                          className="h-10 px-5 rounded-full gradient-forest text-white text-[14px] font-semibold">Done</button>
                      </div>
                    )}
                    {descFromPhoto && !descFull && (
                      <div role="note" className={`mb-3 p-3.5 rounded-xl border text-[13px] leading-relaxed ${
                        dark ? 'bg-amber-400/10 border-amber-400/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}>
                        <p><span className="font-semibold">Please check this text before posting.</span> It was read from your photo, so it can
                          have mistakes: lines from two columns mixed together, or odd symbols. Fix anything that looks wrong.</p>
                        {photoUrl && (
                          <details className="mt-1.5">
                            <summary className="cursor-pointer font-semibold min-h-[36px] flex items-center">Show my photo</summary>
                            <img src={photoUrl} alt="The job post photo you uploaded"
                              className="mt-1 w-full max-h-[60dvh] object-contain rounded-lg border border-black/10 bg-white" />
                          </details>
                        )}
                      </div>
                    )}
                    <label htmlFor="description-textarea" className="sr-only">{descLabel}</label>
                    <textarea
                      ref={descRef}
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      required={currentTier?.needsDescription}
                      placeholder={
                        currentTier?.needsDescription
                          ? 'Paste or write the job description: the role, requirements and what makes it a great opportunity. Skills and experience are picked up automatically.'
                          : 'Anything applicants should know: requirements, who to contact, how the process works… (optional)'
                      }
                      className={`w-full px-4 py-3.5 rounded-2xl border text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-forest/15 focus:border-forest/30 transition-[border-color,box-shadow] resize-none ${
                        descFull ? 'flex-1 !h-auto' : 'min-h-[220px] max-h-[55dvh]'
                      } ${
                        dark
                          ? 'bg-dk-surface-2 border-dk-border text-dk-text placeholder:text-dk-text-muted'
                          : 'bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/60'
                      }`}
                      id="description-textarea"
                    />
                    <div className={`flex items-center justify-between gap-3 mt-2 text-[12px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
                      <span>{descWords} {descWords === 1 ? 'word' : 'words'}</span>
                      {!descFull && (
                        <button type="button" onClick={() => setDescFull(true)} id="description-fullscreen"
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold text-forest hover:bg-forest/10">
                          <Maximize2 size={13} /> Full screen
                        </button>
                      )}
                    </div>
                    {currentTier?.needsDescription && !descFull && (
                      <p className={`text-[12px] mt-2 leading-relaxed ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted/80'}`}>
                        Skills, nice-to-haves (under a “Nice to have” heading) and years of experience are read from this description to match members.
                      </p>
                    )}
                  </div>
                  ); return descFull ? createPortal(box, document.body) : box; })()}
                </>
              )}

              {/* ── 5: Review ── */}
              {step === 5 && (
                <>
                  <SlideTitle dark={dark} title="Review & post" hint="Tap Edit to change a section." />
                  {dupWarning && (
                    <div className="mb-3 flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <TriangleAlert size={15} className="text-amber-500 shrink-0 mt-0.5" />
                      <p className="text-[12px] text-amber-600 dark:text-amber-400 leading-relaxed">
                        A similar role at <strong>{dupWarning.company}</strong> was posted recently by <strong>{dupWarning.postedBy}</strong>. Check the feed before posting.
                      </p>
                    </div>
                  )}
                  <dl className={`divide-y rounded-xl border ${dark ? 'divide-dk-border border-dk-border' : 'divide-cream-dark border-cream-dark'}`}>
                    {[
                      { n: 1, label: 'Type', value: currentTier?.label },
                      { n: 2, label: 'Job', value: [title, companyName && `at ${companyName}`].filter(Boolean).join(' '),
                        sub: [location, workType, currentTier?.needsExternalUrl && externalUrl, contactEmail.trim()].filter(Boolean).join(' · ') },
                      { n: 3, label: 'Pay & experience', value: [salary, experience].filter(Boolean).join(' · ') || 'Not given',
                        sub: skills.length ? skills.join(', ') : 'No skills added' },
                      { n: 4, label: currentTier?.needsDescription ? 'Description' : 'Notes',
                        value: description.trim() ? (description.trim().length > 160 ? `${description.trim().slice(0, 160)}…` : description.trim()) : 'None' },
                    ].map(row => (
                      <div key={row.label} className="flex items-start gap-3 px-3.5 py-2.5 sm:px-4 sm:py-3">
                        <div className="flex-1 min-w-0">
                          <dt className={`text-[11.5px] font-bold uppercase tracking-wide ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{row.label}</dt>
                          <dd className="text-[13px] font-semibold mt-0.5 break-words">{row.value || '—'}</dd>
                          {row.sub && <dd className={`text-[12px] mt-0.5 break-words ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>{row.sub}</dd>}
                        </div>
                        <button type="button" onClick={() => jump(row.n)} aria-label={`Edit ${row.label}`}
                          className="shrink-0 flex items-center gap-1 text-[12px] font-semibold text-forest px-2 py-1 rounded-lg hover:bg-forest/10">
                          <Pencil size={12} /> Edit
                        </button>
                      </div>
                    ))}
                  </dl>
                  <p className={`hidden sm:block text-center text-[12.5px] mt-3 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Your referral will be visible to verified BuddyLift members immediately.</p>
                </>
              )}
            </StepCard>
          </motion.div>
        </AnimatePresence>
      </div>

      {error && (
        <div role="alert" className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2 text-red-500 text-[13px]">
          <AlertCircle size={15} className="shrink-0" /> {error}
        </div>
      )}

      {/* Back / Next (no Back on the first slide). */}
      {<div className="mt-3 sm:mt-4 flex items-center gap-3">
        {step > 1 && (
          <button type="button" onClick={back} id="wizard-back"
            className={`h-12 px-5 rounded-full text-[14px] font-semibold flex items-center gap-1.5 border ${dark ? 'border-dk-border text-dk-text-secondary hover:bg-dk-surface-2' : 'border-cream-dark text-charcoal-muted hover:bg-white'}`}>
            <ChevronLeft size={16} /> Back
          </button>
        )}
        {step < LAST_STEP ? (
          (
            <button type="button" onClick={step === 1 && ingestStatus === 'idle' && !ingestSkipped ? handleSkipIngestion : next} id="wizard-next"
              disabled={ingestStatus === 'ocr' || ingestStatus === 'parsing'}
              className="flex-1 h-12 rounded-full gradient-forest text-white font-display font-bold text-[15px] flex items-center justify-center gap-1.5 disabled:opacity-50">
              {step === 1 && ingestStatus === 'idle' && !ingestSkipped ? 'Skip, fill in manually' : 'Next'} <ChevronRight size={16} />
            </button>
          )
        ) : (
          <button type="button" onClick={handleSubmit} disabled={loading || !referralTier} id="post-referral-btn"
            className="flex-1 h-12 rounded-full gradient-forest text-white font-display font-bold text-[15px] flex items-center justify-center gap-2 disabled:opacity-60">
            {loading ? (<><Loader2 size={18} className="animate-spin" /> Posting…</>) : (<><Send size={16} /> Post {currentTier?.label || 'Referral'}</>)}
          </button>
        )}
      </div>}
    </div>
  );
}
