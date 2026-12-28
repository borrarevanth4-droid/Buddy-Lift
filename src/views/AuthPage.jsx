import React, { useState, useEffect } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, User, Briefcase, Key, ChevronRight, Sun, Moon, Eye, EyeOff, Clock, XCircle, HelpCircle } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';
import { missingPasswordRules } from '@/utils/passwordRules';
import PasswordChecklist from '@/components/PasswordChecklist';
import ContactModal from '@/components/ContactModal';
import Logo from '@/components/Logo';
import GoogleButton from '@/components/GoogleButton';

const ReferralNetworkAnimation = () => {
  const [key, setKey] = useState(0);

  useEffect(() => {
    // Reset the animation sequence every 8 seconds for a slow loop
    const interval = setInterval(() => {
      setKey((prev) => prev + 1);
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  const nodeVariants = {
    hidden: { scale: 0, opacity: 0 },
    visible: (delay) => ({
      scale: 1,
      opacity: 1,
      transition: { delay, type: 'spring', stiffness: 200, damping: 20 },
    }),
  };

  const lineVariants = {
    hidden: { pathLength: 0, opacity: 0 },
    visible: (delay) => ({
      pathLength: 1,
      opacity: 1,
      transition: {
        pathLength: { delay, duration: 0.8, ease: 'easeOut' },
        opacity: { delay, duration: 0.1 },
      },
    }),
  };

  return (
    <div key={key} className="relative w-80 h-80 mx-auto mt-12 mb-6">
      {/* SVG Connecting Lines Overlay */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.3))' }}>
        {/* Step 2: Lines from Node 1 -> 2 & 3 */}
        <motion.line x1="160" y1="280" x2="60" y2="160" stroke="rgba(255, 255, 255, 0.4)" strokeWidth="2" fill="transparent" strokeLinecap="round" variants={lineVariants} custom={0.8} initial="hidden" animate="visible" />
        <motion.line x1="160" y1="280" x2="260" y2="160" stroke="rgba(255, 255, 255, 0.4)" strokeWidth="2" fill="transparent" strokeLinecap="round" variants={lineVariants} custom={0.8} initial="hidden" animate="visible" />
        
        {/* Step 4: Lines from Node 2 & 3 -> 4 */}
        <motion.line x1="60" y1="160" x2="160" y2="40" stroke="rgba(255, 255, 255, 0.4)" strokeWidth="2" fill="transparent" strokeLinecap="round" variants={lineVariants} custom={2.4} initial="hidden" animate="visible" />
        <motion.line x1="260" y1="160" x2="160" y2="40" stroke="rgba(255, 255, 255, 0.4)" strokeWidth="2" fill="transparent" strokeLinecap="round" variants={lineVariants} custom={2.4} initial="hidden" animate="visible" />
      </svg>

      {/* Step 1: Node 1 (The Origin) */}
      <motion.div custom={0} variants={nodeVariants} initial="hidden" animate="visible" className="absolute w-12 h-12 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg top-[256px] left-[136px]">
        <User size={20} className="text-white opacity-80" />
      </motion.div>

      {/* Step 3: Node 2 (The Referrals - Left) */}
      <motion.div custom={1.6} variants={nodeVariants} initial="hidden" animate="visible" className="absolute w-12 h-12 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg top-[136px] left-[36px]">
        <User size={20} className="text-white opacity-80" />
      </motion.div>

      {/* Step 3: Node 3 (The Referrals - Right) */}
      <motion.div custom={1.6} variants={nodeVariants} initial="hidden" animate="visible" className="absolute w-12 h-12 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg top-[136px] left-[236px]">
        <User size={20} className="text-white opacity-80" />
      </motion.div>

      {/* Step 5: Node 4 (The Network Peak) */}
      <motion.div custom={3.2} variants={nodeVariants} initial="hidden" animate="visible" className="absolute w-12 h-12 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg top-[16px] left-[136px]">
        <User size={20} className="text-white opacity-80" />
      </motion.div>
    </div>
  );
};

const GOOGLE_ERRORS = {
  cancelled: 'Google sign-in was cancelled.',
  expired: 'Google sign-in took too long. Please try again.',
  unverified: 'Your Google account has no verified email. Please sign up with email instead.',
  removed: 'This account was removed. Please contact the admin.',
  admin: 'Admin accounts sign in with email and password.',
  blocked: 'Your account is blocked. Please contact the admin.',
  busy: 'Too many attempts. Please wait a few minutes and try again.',
  off: 'Google sign-in is not available right now. Please use your email.',
  failed: 'Google sign-in did not work. Please try again or use your email.',
};

export default function AuthPage({ onLogin }) {
  const [contactOpen, setContactOpen] = useState(false);
  const [authMode, setAuthMode] = useState('SIGNIN'); // 'SIGNIN' | 'SIGNUP'
  const [authStep, setAuthStep] = useState('CREDENTIALS'); // 'CREDENTIALS' | 'OTP' | 'FORGOT_OTP'
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [currentCompany, setCurrentCompany] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [invitedByLink, setInvitedByLink] = useState(false);
  
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  // Account status after a correct password: 'PENDING' (waiting for admin approval) or 'REJECTED'.
  const [accountStatus, setAccountStatus] = useState(null);
  const [timer, setTimer] = useState(0);
  const { dark, toggleTheme } = useTheme();

  // For rotating value proposition
  const [taglineIndex, setTaglineIndex] = useState(0);
  const taglines = [
    "Your Inner Circle.",
    "Get Referred by Real People.",
    "Bypass the Algorithm."
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setTaglineIndex((prev) => (prev + 1) % taglines.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let interval;
    if (timer > 0) {
      interval = setInterval(() => setTimer(t => t - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [timer]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const emailParam = params.get('email');
      const codeParam = params.get('code');
      if (emailParam) {
        setEmail(emailParam);
      }
      if (codeParam) {
        setInviteCode(codeParam.toUpperCase());
        setInvitedByLink(true);
        setAuthMode('SIGNUP');
      }
      // Back from "Continue with Google" without a session (api/auth/google/callback).
      const google = params.get('google');
      if (google === 'ok') {
        localStorage.setItem('isLoggedIn', 'true');
        window.location.replace(params.get('next') === 'onboarding' ? '/onboarding' : '/feed');
        return;
      }
      if (google === 'pending') setAccountStatus('PENDING');
      else if (google === 'rejected') setAccountStatus('REJECTED');
      else if (google && GOOGLE_ERRORS[google]) setError(GOOGLE_ERRORS[google]);
      if (google) window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);


  const handleSignup = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (isLoading) return;
    setError(''); setSuccessMsg('');
    const missing = missingPasswordRules(password);
    if (missing.length) { setError(`Password needs ${missing.join(', ')}.`); return; }
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password, currentCompany, inviteCode, viaLink: Boolean(inviteCode && invitedByLink) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Registration failed');
      
      setSuccessMsg(data.message || 'OTP sent to your email.');
      setAuthStep('OTP');
      setTimer(60);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setError(''); setSuccessMsg(''); setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Verification failed');
      
      // Approval off: the account is already approved, so sign in now (the app then opens payment).
      if (!data.pendingApproval) {
        setSuccessMsg(data.message || 'Email verified!');
        const login = await fetch(`${API_BASE_URL}/api/auth/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        if (login.ok) {
          localStorage.setItem('isLoggedIn', 'true');
          await onLogin();
          return;
        }
      }
      // New accounts still need admin approval; keep that message visible on the sign-in screen.
      const message = data.pendingApproval ? (data.message || 'Email verified!') : 'Email verified! You can now sign in.';
      setSuccessMsg(message);
      setTimeout(() => {
        setAuthMode('SIGNIN');
        setAuthStep('CREDENTIALS');
        setPassword('');
        setOtp('');
        if (!data.pendingApproval) setSuccessMsg('');
      }, data.pendingApproval ? 4000 : 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setError(''); setSuccessMsg(''); setAccountStatus(null); setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (data.code === 'ACCOUNT_PENDING' || data.code === 'ACCOUNT_REJECTED') {
        setAccountStatus(data.code === 'ACCOUNT_PENDING' ? 'PENDING' : 'REJECTED');
        setIsLoading(false);
        return;
      }
      if (!res.ok) throw new Error(data.message || 'Login failed');
      
      localStorage.setItem('isLoggedIn', 'true');
      // Keep the button in its loading state until the next page has opened (it used to reset to
      // "Sign In" while the page loaded, so people clicked it a second time).
      await onLogin();
    } catch (err) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (isResend = false) => {
    const resend = isResend === true;
    if (isLoading) return;
    setError(''); setSuccessMsg('');
    if (!email) {
      setError('Please enter your email first.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, resend })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed');
      
      setAuthStep('FORGOT_OTP');
      setTimer(120);
      setSuccessMsg(resend ? 'A new OTP has been sent.' : (data.message || 'OTP sent.'));
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setError(''); setSuccessMsg('');
    if (password !== confirmPassword) {
      setError("Passwords don't match");
      return;
    }
    const missing = missingPasswordRules(password);
    if (missing.length) { setError(`Password needs ${missing.join(', ')}.`); return; }
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp, newPassword: password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to reset password');
      
      localStorage.setItem('isLoggedIn', 'true');
      await onLogin();
    } catch (err) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  const resetState = () => {
    setError(''); setSuccessMsg(''); setAccountStatus(null); setPassword(''); setConfirmPassword(''); setOtp(''); setAuthStep('CREDENTIALS');
  };

  return (
    <div className="min-h-dvh flex w-full">
      {/* Visual Side (Left) - Hidden on mobile, 50% on desktop */}
      <div className="hidden lg:flex w-1/2 relative overflow-hidden bg-forest-dark dark:bg-[#0F0F0F] items-center justify-center">

        {/* ── Layer 0: Pulsing Radial Glow ── */}
        <motion.div
          animate={{ opacity: [0.25, 0.45, 0.25], scale: [1, 1.05, 1] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 z-0 dark:hidden"
          style={{
            background:
              'radial-gradient(ellipse 70% 60% at 50% 55%, rgba(46,196,182,0.35) 0%, rgba(7,59,76,0.14) 50%, transparent 100%)',
          }}
        />

        {/* ── Layer 1: Animated Ambient Orbs ── */}
        <div className="absolute inset-0 z-[1] dark:hidden">
          <motion.div
            animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.5, 0.3], x: [0, 50, 0], y: [0, -50, 0] }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute top-1/4 left-1/4 w-96 h-96 bg-forest-glow rounded-full mix-blend-screen filter blur-[100px]"
          />
          <motion.div
            animate={{ scale: [1, 1.5, 1], opacity: [0.2, 0.4, 0.2], x: [0, -50, 0], y: [0, 50, 0] }}
            transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-gold rounded-full mix-blend-screen filter blur-[120px]"
          />
        </div>

        {/* ── Layer 2: Floating Glassmorphic Buddy Cards ── */}
        <div className="absolute inset-0 z-[2] pointer-events-none overflow-hidden">
          {[
            { left: '8%',  w: 200, h: 90,  duration: 22, delay: 0,    rotate: [-2, 3, -2],  opacity: 0.25, pillW: 52 },
            { left: '55%', w: 220, h: 100, duration: 28, delay: 4,    rotate: [3, -2, 3],   opacity: 0.18, pillW: 60 },
            { left: '30%', w: 180, h: 82,  duration: 25, delay: 8,    rotate: [-1, 4, -1],  opacity: 0.30, pillW: 48 },
            { left: '70%', w: 160, h: 76,  duration: 20, delay: 12,   rotate: [2, -3, 2],   opacity: 0.22, pillW: 44 },
          ].map((card, i) => (
            <motion.div
              key={i}
              initial={{ y: '110vh' }}
              animate={{ y: '-30vh', rotate: card.rotate }}
              transition={{
                y:      { duration: card.duration, repeat: Infinity, ease: 'linear', delay: card.delay },
                rotate: { duration: card.duration * 0.8, repeat: Infinity, ease: 'easeInOut', delay: card.delay },
              }}
              style={{ left: card.left, width: card.w, opacity: card.opacity, position: 'absolute' }}
            >
              {/* Glassmorphic Card Shell */}
              <div
                className="rounded-2xl p-4 flex flex-col gap-3"
                style={{
                  height: card.h,
                  background: 'rgba(255,255,255,0.06)',
                  backdropFilter: 'blur(14px) saturate(1.3)',
                  WebkitBackdropFilter: 'blur(14px) saturate(1.3)',
                  border: '1px solid rgba(255,255,255,0.10)',
                  boxShadow: '0 4px 24px rgba(0,0,0,0.12)',
                }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-white/15 shrink-0" />
                  <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                    <div className="h-2.5 rounded-full bg-white/15 w-3/4" />
                    <div className="h-2   rounded-full bg-white/10 w-1/2" />
                  </div>
                </div>
                <div className="flex items-center justify-between mt-auto">
                  <div className="h-2 rounded-full bg-white/10 w-2/5" />
                  <div
                    className="h-5 rounded-full bg-forest-glow/30 shrink-0"
                    style={{ width: card.pillW }}
                  />
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* ── Layer 3: Content Overlay (Logo + Tagline) ── */}
        <div className="relative z-10 p-16 flex flex-col items-start justify-center h-full text-white">
          <div className="mb-8">
            <h1 className="mb-6"><Logo variant="full" tone="light" className="h-28" /></h1>
            <div className="h-12 overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.h2
                  key={taglineIndex}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -20, opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="text-2xl text-cream-medium font-light"
                >
                  {taglines[taglineIndex]}
                </motion.h2>
              </AnimatePresence>
            </div>
            
            <ReferralNetworkAnimation />
          </div>
          <div className="mt-auto">
            <p className="text-sm text-white/50 font-body">
              © {new Date().getFullYear()} BuddyLift. Exclusive Professional Network.
            </p>
          </div>
        </div>
      </div>

      {/* Functional Side (Right) */}
      <div className="w-full lg:w-1/2 flex flex-col relative">
        {/* Top bar with Theme Toggle */}
        <div className="absolute top-6 right-6 z-20">
          <button
            onClick={toggleTheme}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="Toggle dark mode"
          >
            {dark ? <Sun size={20} className="text-dk-text-secondary" /> : <Moon size={20} className="text-charcoal-muted" />}
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-center px-8 sm:px-16 md:px-24 py-12">
          {/* Mobile Header (Hidden on Desktop) */}
          <div className="lg:hidden flex flex-col items-center mb-10">
            <h1><Logo variant="full" className="h-20" /></h1>
          </div>

          <div className="max-w-md w-full mx-auto relative min-h-[500px]">
            {/* Sliding Toggle */}
            <div className="relative flex p-1 bg-cream-dark dark:bg-gray-800 rounded-xl mb-8">
              <div
                className="absolute inset-y-1 left-1 w-[calc(50%-4px)] bg-white dark:bg-gray-700 rounded-lg shadow-sm transition-transform duration-300 ease-out"
                style={{ transform: `translateX(${authMode === 'SIGNIN' ? '0' : '100%'})` }}
              />
              <button
                onClick={() => { setAuthMode('SIGNIN'); resetState(); }}
                className={`relative z-10 flex-1 py-2.5 text-sm font-medium transition-colors ${authMode === 'SIGNIN' ? 'text-charcoal dark:text-white' : 'text-charcoal-muted dark:text-gray-400 hover:text-charcoal hover:dark:text-gray-300'}`}
              >
                Sign In
              </button>
              <button
                onClick={() => { setAuthMode('SIGNUP'); resetState(); }}
                className={`relative z-10 flex-1 py-2.5 text-sm font-medium transition-colors ${authMode === 'SIGNUP' ? 'text-charcoal dark:text-white' : 'text-charcoal-muted dark:text-gray-400 hover:text-charcoal hover:dark:text-gray-300'}`}
              >
                Sign Up
              </button>
            </div>

            {/* Forms Container */}
            <div className="relative w-full">
              <AnimatePresence mode="wait">
                {authMode === 'SIGNIN' ? (
                  <motion.div
                    key="login"
                    initial={{ x: -20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: 20, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col gap-4 w-full"
                  >
                    <div className="space-y-1">
                      <h2 className="text-2xl font-display font-bold mb-1 text-charcoal dark:text-white">
                        {authStep === 'CREDENTIALS' && "Welcome back"}
                        {authStep === 'FORGOT_OTP' && "Reset your password"}
                      </h2>
                      <p className="text-sm text-charcoal-muted dark:text-gray-400 mb-6">
                        {authStep === 'CREDENTIALS' && "Enter your email and password to access your network."}
                        {authStep === 'FORGOT_OTP' && "Check your email for the 6-digit OTP code."}
                      </p>
                    </div>

                    {error && (
                      <div className="p-3 bg-rose/10 border border-rose/20 text-rose rounded-lg text-sm">
                        {error}
                      </div>
                    )}
                    {successMsg && (
                      <div className="p-3 bg-sage/10 border border-sage/20 text-forest-light dark:text-sage rounded-lg text-sm">
                        {successMsg}
                      </div>
                    )}

                    {accountStatus === 'PENDING' && (
                      <div role="status" className="flex gap-3 p-4 rounded-xl border bg-amber-500/10 border-amber-500/25">
                        <Clock size={20} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <div className="text-sm">
                          <p className="font-semibold text-amber-700 dark:text-amber-300">Approval pending</p>
                          <p className="mt-1 text-charcoal-muted dark:text-gray-300">
                            Your account is waiting for admin approval. We'll email you as soon as it's approved, then you can sign in.
                          </p>
                        </div>
                      </div>
                    )}
                    {accountStatus === 'REJECTED' && (
                      <div role="alert" className="flex gap-3 p-4 rounded-xl border bg-rose/10 border-rose/25">
                        <XCircle size={20} className="shrink-0 mt-0.5 text-rose" />
                        <div className="text-sm">
                          <p className="font-semibold text-rose">Request not accepted</p>
                          <p className="mt-1 text-charcoal-muted dark:text-gray-300">
                            Your request to join BuddyLift was not accepted. If you think this is a mistake, please contact the admin.
                          </p>
                        </div>
                      </div>
                    )}

                    {authStep === 'CREDENTIALS' && <GoogleButton />}
                    {authStep === 'CREDENTIALS' && (
                      <form onSubmit={handleLogin} className="space-y-4">
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Mail className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Email address"
                            className="w-full pl-11 pr-4 py-3 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                            required
                          />
                        </div>
                        <div className="relative group">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Lock className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type={showPassword ? "text" : "password"}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password"
                            className="w-full pl-11 pr-12 py-3 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-charcoal-muted dark:text-gray-400 hover:text-charcoal dark:hover:text-white opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 transition-opacity"
                          >
                            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                        <div className="flex justify-end mt-1">
                          <button type="button" onClick={() => handleForgotPassword(false)} className="tap-target relative text-sm font-medium text-forest hover:text-forest-light dark:text-gray-400 hover:dark:text-gray-300 transition-colors">
                            Forgot Password?
                          </button>
                        </div>
                        <button type="submit" disabled={isLoading} className="w-full mt-2 py-3 px-4 bg-forest hover:bg-forest-light text-white rounded-xl font-medium shadow-md shadow-forest/20 transition active:scale-[0.98] flex items-center justify-center group disabled:opacity-70 disabled:cursor-not-allowed">
                          {isLoading ? (
                            <><div className="w-4 h-4 mr-2 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Signing In...</>
                          ) : (
                            <>Sign In <ChevronRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" /></>
                          )}
                        </button>
                      </form>
                    )}

                    {authStep === 'FORGOT_OTP' && (
                      <form onSubmit={handleResetPassword} className="space-y-4">
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Key className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type="text" value={otp} onChange={(e) => setOtp(e.target.value)}
                            placeholder="Enter 6-Digit OTP" maxLength={6} required autoFocus
                            className="w-full pl-11 pr-4 py-3 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                          />
                        </div>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Lock className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type={showPassword ? "text" : "password"}
                            value={password} onChange={(e) => setPassword(e.target.value)}
                            placeholder="New Password" required minLength="8"
                            className="w-full pl-11 pr-12 py-3 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-charcoal-muted dark:text-gray-400 hover:text-charcoal dark:hover:text-white"
                          >
                            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Lock className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type={showPassword ? "text" : "password"}
                            value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm Password" required minLength="8"
                            className="w-full pl-11 pr-12 py-3 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                          />
                        </div>
                        <PasswordChecklist password={password} />
                        
                        <div className="flex justify-between items-center text-sm pt-2">
                          <span className="text-charcoal-muted dark:text-gray-400">
                            {timer > 0 ? `Resend available in ${timer}s` : ''}
                          </span>
                          <button type="button" disabled={timer > 0} onClick={() => handleForgotPassword(true)} className="font-medium text-forest disabled:opacity-50 disabled:cursor-not-allowed">
                            Resend Code
                          </button>
                        </div>
                        
                        <button type="submit" disabled={isLoading} className="w-full mt-4 py-3 px-4 bg-forest hover:bg-forest-light text-white rounded-xl font-medium shadow-md transition active:scale-[0.98] flex items-center justify-center disabled:opacity-70 disabled:cursor-not-allowed">
                          {isLoading ? (
                            <><div className="w-4 h-4 mr-2 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Setting up...</>
                          ) : (
                            "Complete Setup"
                          )}
                        </button>
                        <button type="button" onClick={() => setAuthStep('CREDENTIALS')} className="w-full py-3 text-sm text-charcoal-muted hover:text-charcoal dark:text-gray-400 dark:hover:text-white transition-colors">
                          Cancel
                        </button>
                      </form>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="signup"
                    initial={{ x: 20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: -20, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col gap-4 w-full"
                  >
                    <div className="space-y-1">
                      <h2 className="text-2xl font-display font-bold mb-1 text-charcoal dark:text-white">
                        {authStep === 'CREDENTIALS' ? "Join BuddyLift" : "Verify Your Email"}
                      </h2>
                      <p className="text-sm text-charcoal-muted dark:text-gray-400 mb-4">
                        {authStep === 'CREDENTIALS' ? "Join the exclusive professional referral network." : "Check your email for the 6-digit OTP code."}
                      </p>
                    </div>

                    {invitedByLink && authStep === 'CREDENTIALS' && (
                      <div className="p-3 bg-forest/5 dark:bg-forest/15 border border-forest/20 rounded-lg text-sm text-forest dark:text-sage">
                        🎉 You&apos;re invited! Your email is filled in. Choose a password, then enter the code we email you.
                      </div>
                    )}

                    {error && (
                      <div className="p-3 bg-rose/10 border border-rose/20 text-rose rounded-lg text-sm">
                        {error}
                      </div>
                    )}
                    {successMsg && (
                      <div className="p-3 bg-sage/10 border border-sage/20 text-forest-light dark:text-sage rounded-lg text-sm">
                        {successMsg}
                      </div>
                    )}

                    {authStep === 'CREDENTIALS' && <GoogleButton label="Sign up with Google" inviteCode={inviteCode} />}
                    {authStep === 'CREDENTIALS' && (
                      <form onSubmit={handleSignup} className="space-y-3">
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <User className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type="text" value={fullName} onChange={(e) => setFullName(e.target.value)}
                            placeholder="Full Name" required
                            className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                          />
                        </div>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Mail className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                            placeholder="Email" required
                            className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                          />
                        </div>
                        <div className="relative group">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Lock className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type={showPassword ? "text" : "password"}
                            value={password} onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password" required minLength="8"
                            className="w-full pl-11 pr-12 py-2.5 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-charcoal-muted dark:text-gray-400 hover:text-charcoal dark:hover:text-white opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 transition-opacity"
                          >
                            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                        <PasswordChecklist password={password} />
                        <button type="submit" disabled={isLoading} className="w-full mt-2 py-3 px-4 bg-forest hover:bg-forest-light text-white rounded-xl font-medium shadow-md shadow-forest/20 transition active:scale-[0.98] flex items-center justify-center group disabled:opacity-70 disabled:cursor-not-allowed">
                          {isLoading ? (
                            <><div className="w-4 h-4 mr-2 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Creating...</>
                          ) : (
                            <>Create Account <ChevronRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" /></>
                          )}
                        </button>
                      </form>
                    )}

                    {authStep === 'OTP' && (
                      <form onSubmit={handleVerifyOtp} className="space-y-4">
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <Key className="h-5 w-5 text-charcoal-muted dark:text-dk-text-muted" />
                          </div>
                          <input
                            type="text" value={otp} onChange={(e) => setOtp(e.target.value)}
                            placeholder="Enter 6-Digit OTP" maxLength={6} required autoFocus
                            className="w-full pl-11 pr-4 py-3 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white"
                          />
                        </div>
                        
                        <div className="flex justify-between items-center text-sm pt-2">
                          <span className="text-charcoal-muted dark:text-gray-400">
                            {timer > 0 ? `Resend available in ${timer}s` : ''}
                          </span>
                          <button type="button" disabled={timer > 0} onClick={handleSignup} className="font-medium text-forest disabled:opacity-50 disabled:cursor-not-allowed">
                            Resend Code
                          </button>
                        </div>
                        
                        <button type="submit" disabled={isLoading} className="w-full mt-4 py-3 px-4 bg-forest hover:bg-forest-light text-white rounded-xl font-medium shadow-md transition active:scale-[0.98] flex items-center justify-center disabled:opacity-70 disabled:cursor-not-allowed">
                          {isLoading ? (
                            <><div className="w-4 h-4 mr-2 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Verifying...</>
                          ) : (
                            "Verify & Continue"
                          )}
                        </button>
                        <button type="button" onClick={() => setAuthStep('CREDENTIALS')} className="w-full py-3 text-sm text-charcoal-muted hover:text-charcoal dark:text-gray-400 dark:hover:text-white transition-colors">
                          Cancel
                        </button>
                      </form>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <p className="mt-8 text-center text-[13px] text-charcoal-muted dark:text-gray-400">
            Need help?{' '}
            <button type="button" onClick={() => setContactOpen(true)} id="login-contact-us"
              className="tap-target relative inline-flex items-center gap-1 font-semibold text-forest hover:underline dark:text-emerald-400">
              <HelpCircle size={13} /> Contact us
            </button>
          </p>
        </div>
      </div>
      <ContactModal isOpen={contactOpen} onClose={() => setContactOpen(false)} />
    </div>
  );
}
