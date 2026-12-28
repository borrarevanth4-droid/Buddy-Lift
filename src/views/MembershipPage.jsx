'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { CheckCircle2, ChevronLeft, ChevronRight, CreditCard, LogOut, Mail, RefreshCw, ShieldCheck, Tag, X } from 'lucide-react';
import { useUser } from '@/components/UserProvider';
import { useDialog } from '@/components/DialogProvider';
import ContactModal from '@/components/ContactModal';
import API_BASE_URL from '@/utils/apiConfig';
import Logo from '@/components/Logo';

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

/** Loads Razorpay Checkout on this page only (it used to load on every page of the site). */
function loadCheckout() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${CHECKOUT_SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = CHECKOUT_SRC;
      script.async = true;
      document.body.appendChild(script);
    }
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('The payment window could not load. Please check your connection and try again.')), { once: true });
  });
}

const formatDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

const BENEFITS = [
  'Full access to the BuddyLift referral network',
  'Apply to referrals and post your own',
  'Skill-based job matches in your feed',
  'Your BuddyCard profile',
];

export default function MembershipPage({ onDone, onBack }) {
  const { user, dark, fetchUser, handleLogout } = useUser();
  const { notify } = useDialog();
  const [status, setStatus] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(null);

  const applyCode = async (e) => {
    e?.preventDefault();
    if (!codeInput.trim()) return;
    setApplying(true);
    setCodeError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/payments/quote`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: codeInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'This code isn\'t valid.');
      setApplied(data);
    } catch (err) {
      setApplied(null);
      setCodeError(err.name === 'TypeError' ? 'Network error. Please try again.' : err.message);
    } finally {
      setApplying(false);
    }
  };

  const removeCode = () => { setApplied(null); setCodeInput(''); setCodeError(''); };

  const loadStatus = useCallback(async (check) => {
    const res = await fetch(`${API_BASE_URL}/api/payments/status${check ? '?check=1' : ''}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Could not load your membership.');
    setStatus(data);
    return data;
  }, []);

  const finish = async () => {
    const fresh = await fetchUser({ fresh: true });
    onDone(fresh);
  };

  // Opening the page also checks Razorpay for a payment that went through while the tab was closed.
  useEffect(() => {
    loadStatus(true)
      .then((data) => { if (data.recovered) { notify('We found your payment. Your membership is active.', 'success'); finish(); } })
      .catch((err) => setLoadError(err.message));
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (payload) => {
    const res = await fetch(`${API_BASE_URL}/api/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      notify('Payment successful. Your membership is active!', 'success');
      await finish();
      return;
    }
    if (data.code === 'PAYMENT_PENDING') setPending(true);
    setError(data.message || 'We could not confirm the payment. If money was taken, use "Check payment status" below.');
    setBusy(false);
  };

  const pay = async () => {
    setBusy(true);
    setError('');
    setPending(false);
    try {
      const res = await fetch(`${API_BASE_URL}/api/payments/create-order`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(applied ? { code: applied.code } : {}),
      });
      const order = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (order.code === 'INVALID_CODE') { setApplied(null); setCodeError(order.message); }
        throw new Error(order.message || 'Could not start the payment.');
      }

      // A 100% discount code: the server has already activated the membership.
      if (order.free) {
        notify('Your membership is active!', 'success');
        await finish();
        return;
      }

      // Local development without Razorpay keys: the server issues a mock order and confirms it.
      if (order.mock) {
        await verify({ razorpay_order_id: order.id });
        return;
      }

      await loadCheckout();
      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        name: 'BuddyLift',
        description: 'Membership: 1 year',
        image: `${window.location.origin}/icon-512.png`,
        prefill: { name: user?.fullName || '', email: user?.email || '' },
        theme: { color: '#073B4C' },
        // Test mode can't reach real UPI apps (GPay, PhonePe…), so it shows only the modes a test
        // payment can finish: UPI ID, card, netbanking and wallet. Live keys show Razorpay's normal list.
        ...(String(order.keyId).startsWith('rzp_test_') ? {
          config: { display: {
            blocks: { test: { name: 'Test payment methods', instruments: [
              { method: 'upi', flows: ['collect'] }, { method: 'card' }, { method: 'netbanking' }, { method: 'wallet' },
            ] } },
            sequence: ['block.test'],
            preferences: { show_default_blocks: false },
          } },
        } : {}),
        // Only what Razorpay hands back after a successful payment goes to the server, which then
        // checks it with Razorpay itself.
        handler: (response) => verify({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        }),
        modal: { confirm_close: true, ondismiss: () => setBusy(false) },
      });
      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description ? `Payment failed: ${resp.error.description}` : 'Payment failed. No money was taken; please try again.');
      });
      rzp.open();
    } catch (err) {
      setError(err.name === 'TypeError' ? 'Network error. Please check your connection and try again.' : err.message);
      setBusy(false);
    }
  };

  const checkAgain = async () => {
    setChecking(true);
    setError('');
    try {
      const data = await loadStatus(true);
      if (data.recovered || data.active) {
        setPending(false);
        notify('Your membership is active.', 'success');
        await finish();
      } else {
        notify('No completed payment found yet. If money was taken, it can take a few minutes to show here.', 'info');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const muted = dark ? 'text-dk-text-muted' : 'text-charcoal-muted';
  const active = status?.active;
  const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  const price = status ? inr(status.priceInr) : '';
  const payPrice = applied ? inr(applied.payInr) : price;

  return (
    <div className={`min-h-screen flex items-center justify-center p-4 ${dark ? 'bg-dk-bg text-dk-text' : 'bg-cream text-charcoal'}`}>
      <motion.div
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className={`w-full max-w-xl rounded-[24px] p-6 lg:p-10 shadow-[var(--shadow-modal)] border ${dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark/60'}`}
      >
        <div className="flex justify-between -mt-2 -mx-2 mb-2">
          {active ? (
            <button type="button" onClick={() => (onBack ? onBack() : onDone(user))}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-medium flex items-center gap-1 ${dark ? 'text-dk-text-muted hover:bg-dk-surface-2' : 'text-charcoal-muted hover:bg-cream-dark/50'}`}>
              <ChevronLeft size={14} /> Back
            </button>
          ) : <span />}
          <button type="button" onClick={handleLogout}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 ${dark ? 'text-dk-text-muted hover:bg-dk-surface-2' : 'text-charcoal-muted hover:bg-cream-dark/50'}`}>
            <LogOut size={14} /> Log out
          </button>
        </div>

        <div className="text-center mb-8">
          <div className="flex justify-center mb-5"><Logo className="h-10" /></div>
          <h1 className="font-display font-bold text-2xl">
            {active ? 'Your membership' : status?.membershipExpiry ? 'Renew your membership' : 'Activate your membership'}
          </h1>
          <p className={`text-sm mt-2 ${muted}`}>
            {active
              ? (status.membershipExpiry ? `Active until ${formatDate(status.membershipExpiry)}.` : 'Active.')
              : status?.membershipExpiry
                ? `${status.isLegacyMember ? 'Your free legacy year' : 'Your membership'} ended on ${formatDate(status.membershipExpiry)}. Renew to keep using BuddyLift.`
                : 'Your account is approved. One last step: activate your membership to start using BuddyLift.'}
          </p>
        </div>

        {loadError && <p role="alert" className="text-rose text-sm text-center mb-4">{loadError}</p>}

        {status && (
          <>
            <div className={`rounded-2xl p-6 mb-6 border-2 ${dark ? 'bg-dk-surface-2 border-forest/30' : 'bg-forest/[0.03] border-forest/20'}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold text-lg text-forest">BuddyLift membership</span>
                <span className="text-2xl font-black text-forest">
                  {applied && <span className={`text-base font-medium line-through mr-2 ${muted}`}>{price}</span>}
                  {applied?.free ? 'Free' : payPrice}<span className={`text-sm font-medium ${muted}`}> / year</span>
                </span>
              </div>
              {!applied && status?.standardPriceInr > status?.priceInr && (
                <p className="mt-2 text-sm text-forest">Your special price (standard <span className="line-through">{inr(status.standardPriceInr)}</span>)</p>
              )}
              {applied && (
                <p className="mt-2 text-sm text-forest flex items-center gap-1.5">
                  <Tag size={14} /> {applied.code}: {applied.type === 'PERCENT' ? `${applied.value}% off` : `${inr(applied.value)} off`} (you save {inr(applied.discountInr)})
                </p>
              )}
              <ul className="space-y-2.5 mt-5">
                {BENEFITS.map((item) => (
                  <li key={item} className="flex items-center gap-3 text-sm">
                    <CheckCircle2 size={16} className="text-forest shrink-0" /> <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {status.canRenew && (
              <div className="mb-4">
                {applied ? (
                  <div className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm ${dark ? 'bg-forest/15' : 'bg-forest/[0.06]'}`}>
                    <span className="font-semibold text-forest">Code {applied.code} applied</span>
                    <button type="button" onClick={removeCode} aria-label="Remove code" className={`p-1 rounded-lg ${muted}`}><X size={16} /></button>
                  </div>
                ) : codeOpen ? (
                  <form onSubmit={applyCode} className="flex gap-2">
                    <input value={codeInput} onChange={(e) => { setCodeInput(e.target.value.toUpperCase()); setCodeError(''); }}
                      placeholder="Discount code" maxLength={30} autoFocus aria-label="Discount code" autoComplete="off"
                      className={`flex-1 min-w-0 h-11 px-4 rounded-xl border text-sm uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-forest/20 ${dark ? 'bg-dk-surface-2 border-dk-border text-dk-text' : 'bg-cream-dark/20 border-cream-dark text-charcoal'}`} />
                    <button type="submit" disabled={applying || !codeInput.trim()}
                      className="h-11 px-5 rounded-xl text-sm font-semibold border border-forest/40 text-forest disabled:opacity-50">
                      {applying ? 'Checking…' : 'Apply'}
                    </button>
                  </form>
                ) : (
                  <button type="button" onClick={() => setCodeOpen(true)} className="text-sm font-medium text-forest flex items-center gap-1.5 mx-auto">
                    <Tag size={14} /> Have a discount code?
                  </button>
                )}
                {codeError && <p role="alert" className="text-rose text-sm mt-2">{codeError}</p>}
              </div>
            )}

            {status.canRenew ? (
              <button type="button" onClick={pay} disabled={busy || (!status.available && !applied?.free)}
                className="w-full py-4 rounded-xl font-bold gradient-forest text-white shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition flex items-center justify-center gap-2 disabled:opacity-60 disabled:hover:translate-y-0">
                {busy ? (applied?.free ? 'Activating…' : 'Opening secure payment…') : applied?.free ? 'Activate my membership' : `${active ? 'Renew' : 'Pay'} ${payPrice} securely`}
                {!busy && <ChevronRight size={18} />}
              </button>
            ) : active ? (
              <p className={`text-sm text-center ${muted}`}>
                You can renew in the last {status.renewWindowDays} days before your membership ends; the new year is added on top.
              </p>
            ) : null}
            {!status.available && <p className="text-rose text-sm text-center mt-3">Payments are not available right now. Please try again later or contact us.</p>}

            {error && <p role="alert" className="text-rose text-sm text-center mt-4">{error}</p>}

            {!active && (
              <button type="button" onClick={checkAgain} disabled={checking}
                className={`mt-4 w-full py-3 text-sm font-medium flex items-center justify-center gap-2 rounded-xl ${pending ? 'border border-forest/40 text-forest' : muted}`}>
                <RefreshCw size={14} className={checking ? 'animate-spin' : ''} />
                {checking ? 'Checking…' : 'Already paid? Check payment status'}
              </button>
            )}

            {status?.testMode && !active && (
              <div role="note" className="mt-5 px-4 py-3.5 rounded-2xl text-[13px] bg-amber-500/10 text-amber-800 dark:text-amber-200">
                <p className="font-bold mb-1.5">Test mode: no real money is charged</p>
                <ul className="space-y-1.5">
                  <li><strong>UPI ID:</strong> <span className="font-mono select-all">success@razorpay</span> (or <span className="font-mono">failure@razorpay</span> to test a failed payment)</li>
                  <li><strong>Card:</strong> <span className="font-mono select-all">4100 2800 0000 1007</span>, any future date, any CVV, any OTP of 4+ digits</li>
                  <li><strong>Netbanking / Wallet:</strong> pick any bank or wallet, then tap <strong>Success</strong> on the test page</li>
                  <li className="opacity-80">UPI apps (Google Pay, PhonePe) only work with real payments, so they're hidden here.</li>
                </ul>
              </div>
            )}
            <p className={`mt-6 text-xs text-center flex items-center justify-center gap-1.5 ${muted}`}>
              <ShieldCheck size={14} className="text-forest" />
              Payments are processed by Razorpay. BuddyLift never sees or stores your card or UPI details.
            </p>
          </>
        )}

        <div className="mt-4 text-center">
          <button type="button" onClick={() => setContactOpen(true)} className={`tap-target relative text-xs inline-flex items-center gap-1.5 underline-offset-2 hover:underline ${muted}`}>
            <Mail size={13} /> Problem with a payment? Contact us
          </button>
        </div>
      </motion.div>
      <ContactModal isOpen={contactOpen} onClose={() => setContactOpen(false)} user={user} />
    </div>
  );
}
