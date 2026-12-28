import { useState, useMemo, useEffect, useRef } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import Portal from '@/components/Portal';
import BuddyCard from '@/components/BuddyCard';
import { Search, SlidersHorizontal, ChevronDown, Mail, Send, X, Check, Copy, RefreshCw } from 'lucide-react';
import usePullToRefresh from '@/utils/usePullToRefresh';
import useBackToClose from '@/utils/useBackToClose';
import { useDialog } from '@/components/DialogProvider';
import { useUser as useTheme } from '@/components/UserProvider';
import API_BASE_URL from '@/utils/apiConfig';

const NO_FILTERS = { location: '', type: 'All', experience: 'All' };
const TYPES = ['All', 'Remote', 'Hybrid', 'Onsite'];
const EXPERIENCE = ['All', '0-2', '3-5', '6-10', '10+'];

const SORT_OPTIONS = [
  { id: 'match', label: 'Highest Match %' },
  { id: 'newest', label: 'Newest' },
];

const firstVisitById = new Map();

export default function FeedPage({ referrals, onCardClick, userName, user, view = 'for-you', servedView = view, onViewChange, onRefresh, pullEnabled = true }) {
  // "Welcome" the first time a new member opens the feed on this device; "Welcome back" afterwards.
  const [firstVisit, setFirstVisit] = useState(false);
  useEffect(() => {
    if (!user?.id) return;
    const key = `bl-welcomed:${user.id}`;
    // Decided once per page load: the feed re-mounts while loading, after the flag is already saved.
    if (!firstVisitById.has(user.id)) {
      let first = false;
      try {
        const isNew = user.createdAt && Date.now() - new Date(user.createdAt).getTime() < 7 * 864e5;
        first = !!isNew && !localStorage.getItem(key);
        localStorage.setItem(key, '1');
      } catch { /* storage blocked: keep "Welcome back" */ }
      firstVisitById.set(user.id, first);
    }
    setFirstVisit(firstVisitById.get(user.id));
  }, [user?.id, user?.createdAt]);
  const { dark } = useTheme();
  const [sortBy, setSortBy] = useState('match');
  const [sortOpen, setSortOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  // Phones get the filters as a sheet from the bottom of the screen; larger screens a small menu.
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Filters are kept on this device (per account) so a reload or another tab doesn't reset them.
  // Removed on logout with the other per-account drafts.
  const filtersKey = user?.id ? `bl-feed-filters:${user.id}` : null;
  const filtersLoaded = useRef(false);
  useEffect(() => {
    if (!filtersKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(filtersKey) || 'null');
      if (saved && typeof saved === 'object') {
        setFilters({
          location: typeof saved.location === 'string' ? saved.location.slice(0, 80) : '',
          type: TYPES.includes(saved.type) ? saved.type : 'All',
          experience: EXPERIENCE.includes(saved.experience) ? saved.experience : 'All',
        });
      }
    } catch { /* storage blocked or bad data: start without filters */ }
    filtersLoaded.current = true;
  }, [filtersKey]);
  useEffect(() => {
    if (!filtersKey || !filtersLoaded.current) return;
    try { localStorage.setItem(filtersKey, JSON.stringify(filters)); } catch { /* storage full or blocked */ }
  }, [filtersKey, filters]);

  // Menus close on a tap anywhere else, and that tap still does what it was for (opening a job,
  // scrolling). They used to put an invisible layer over the whole page that swallowed it.
  const sortRef = useRef(null);
  const filterRef = useRef(null);
  const filterMenuOpen = filterOpen && !isPhone;
  useEffect(() => {
    if (!sortOpen && !filterMenuOpen) return undefined;
    const onDown = (e) => {
      if (sortOpen && !sortRef.current?.contains(e.target)) setSortOpen(false);
      if (filterMenuOpen && !filterRef.current?.contains(e.target)) setFilterOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') { setSortOpen(false); setFilterOpen(false); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [sortOpen, filterMenuOpen]);
  const filterSheetOpen = filterOpen && isPhone;
  useBackToClose(filterSheetOpen, () => setFilterOpen(false));

  // Invitation Modal States
  const [copied, setCopied] = useState(false);
  const [buddyInviteEmail, setBuddyInviteEmail] = useState('');
  const [buddyInviteStatus, setBuddyInviteStatus] = useState(null); // null | 'sending' | 'success' | 'error'
  const [buddyInviteMsg, setBuddyInviteMsg] = useState('');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  // Pull down at the top of the feed to refresh (phones), or the Refresh button (any screen).
  const { notify } = useDialog();
  const refreshFeed = async () => {
    const ok = onRefresh ? await onRefresh() : true;
    if (ok === false) notify("Couldn't refresh. Check your connection and try again.", 'error');
    else notify('Feed updated', 'success');
    return ok;
  };
  const { pull, refreshing, ready, refresh } = usePullToRefresh(refreshFeed, Boolean(onRefresh) && pullEnabled && !inviteModalOpen && !filterSheetOpen);
  useBackToClose(inviteModalOpen, () => setInviteModalOpen(false));

  const handleBuddyInvite = async (e) => {
    e.preventDefault();
    if (!buddyInviteEmail.trim()) return;
    setBuddyInviteStatus('sending');
    setBuddyInviteMsg('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/invite-buddy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: buddyInviteEmail.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setBuddyInviteStatus('success');
        setBuddyInviteMsg(data.message || 'Invitation sent successfully.');
        setBuddyInviteEmail('');
        setTimeout(() => { setBuddyInviteStatus(null); setBuddyInviteMsg(''); }, 4000);
      } else {
        setBuddyInviteStatus('error');
        setBuddyInviteMsg(data.error || 'Failed to send the invitation. Please try again.');
      }
    } catch {
      setBuddyInviteStatus('error');
      setBuddyInviteMsg('A network error occurred. Please check your connection.');
    }
  };

  const sortedReferrals = useMemo(() => {
    let list = [...referrals];

    // Filter by search
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.job.title.toLowerCase().includes(q) ||
          r.job.company.toLowerCase().includes(q) ||
          r.job.tags.some((t) => t.toLowerCase().includes(q)) ||
          r.referrer.name.toLowerCase().includes(q)
      );
    }

    // Filter by Location
    if (filters.location.trim()) {
      const q = filters.location.toLowerCase();
      list = list.filter(r => r.job.location?.toLowerCase().includes(q));
    }

    // Filter by Type
    if (filters.type !== 'All') {
      list = list.filter(r => r.job.type === filters.type);
    }

    // Filter by the experience each job asks for
    if (filters.experience !== 'All') {
      list = list.filter(r => {
        const exp = r.job.matchInsight?.requiredYears?.min ?? 0;
        if (filters.experience === '0-2') return exp <= 2;
        if (filters.experience === '3-5') return exp >= 3 && exp <= 5;
        if (filters.experience === '6-10') return exp >= 6 && exp <= 10;
        if (filters.experience === '10+') return exp > 10;
        return true;
      });
    }

    // Sort
    if (sortBy === 'match') {
      list.sort((a, b) => (b.job.matchPercentage ?? -1) - (a.job.matchPercentage ?? -1));
    }
    // 'newest' keeps the default order (already sorted by postedAgo)

    return list;
  }, [referrals, sortBy, search, filters]);

  const currentSort = SORT_OPTIONS.find((o) => o.id === sortBy);

  const resetFilters = () => {
    setFilters(NO_FILTERS);
  };

  const hasActiveFilters = filters.location || filters.type !== 'All' || filters.experience !== 'All';
  const isAdmin = user?.role === 'ADMIN';
  // Opaque: the page-wide "glass" look made this menu see-through over the job cards.
  const solidPanel = { backgroundColor: dark ? 'var(--color-dk-surface)' : '#ffffff' };
  const activeFilters = [
    filters.location.trim() && ['location', filters.location.trim()],
    filters.type !== 'All' && ['type', filters.type],
    filters.experience !== 'All' && ['experience', `${filters.experience} yrs`],
  ].filter(Boolean);
  const resultLabel = `Show ${sortedReferrals.length} job${sortedReferrals.length === 1 ? '' : 's'}`;

  const filterFields = (
        <div className="space-y-5">
          {/* Location Filter */}
          <div>
            <label className={`block text-[10px] font-bold uppercase mb-2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Location / City</label>
            <div className="relative">
              <input 
                type="text" 
                placeholder="e.g. Hyderabad, Remote"
                value={filters.location}
                onChange={(e) => setFilters({...filters, location: e.target.value})}
                className={`w-full px-3 py-2.5 rounded-xl border text-[13px] focus:outline-none focus:ring-2 focus:ring-forest/10 ${
                  dark ? 'bg-dk-bg border-dk-border text-dk-text' : 'bg-cream/20 border-cream-dark text-charcoal'
                }`}
              />
            </div>
          </div>

          {/* Type Filter */}
          <div>
            <label className={`block text-[10px] font-bold uppercase mb-2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Work Arrangement</label>
            <div className="flex flex-wrap gap-2">
              {['All', 'Remote', 'Hybrid', 'Onsite'].map((type) => (
                <button
                  key={type}
                  onClick={() => setFilters({...filters, type})}
                  className={`px-3.5 min-h-[40px] rounded-full text-xs font-semibold border transition-all ${
                    filters.type === type
                      ? 'bg-forest text-white border-forest shadow-md'
                      : dark ? 'bg-dk-surface-2 border-dk-border text-dk-text-muted hover:text-dk-text' : 'bg-white border-cream-dark text-charcoal-muted hover:text-charcoal'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {/* Experience Filter */}
          <div>
            <label className={`block text-[10px] font-bold uppercase mb-2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>Experience Level</label>
            <div className="flex flex-wrap gap-2">
              {['All', '0-2', '3-5', '6-10', '10+'].map((exp) => (
                <button
                  key={exp}
                  onClick={() => setFilters({...filters, experience: exp})}
                  className={`px-3.5 min-h-[40px] rounded-full text-xs font-semibold border transition-all ${
                    filters.experience === exp
                      ? 'bg-forest text-white border-forest shadow-md'
                      : dark ? 'bg-dk-surface-2 border-dk-border text-dk-text-muted hover:text-dk-text' : 'bg-white border-cream-dark text-charcoal-muted hover:text-charcoal'
                  }`}
                >
                  {exp} {exp !== 'All' ? 'Years' : ''}
                </button>
              ))}
            </div>
          </div>
        </div>
  );

  return (
    <div className="space-y-5">
      {/* Pull-to-refresh indicator (follows the finger, spins while loading) */}
      {(pull > 0 || refreshing) && (
        <div className="fixed left-0 right-0 top-0 z-40 flex justify-center pointer-events-none"
          style={{ transform: `translateY(${Math.max(pull, refreshing ? 56 : 0) - 44}px)`, transition: pull > 0 && !refreshing ? 'none' : 'transform 0.2s ease-out' }}>
          <div className={`w-10 h-10 rounded-full shadow-lg flex items-center justify-center ${dark ? 'bg-dk-surface border border-dk-border' : 'bg-white border border-cream-dark'}`}>
            <RefreshCw size={18}
              className={`text-forest ${refreshing ? 'animate-spin' : ''}`}
              style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)`, opacity: ready ? 1 : 0.5 + pull / 140 }} />
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <motion.h1 initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
            className="font-display font-bold text-2xl lg:text-3xl">
            {firstVisit ? 'Welcome' : 'Welcome back'}, {userName}
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
            className={`text-sm mt-1 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
            {servedView === 'for-you'
              ? <><span className="text-forest font-semibold">{referrals.length} referral{referrals.length === 1 ? '' : 's'}</span> match your skills.</>
              : <>Your circle has <span className="text-forest font-semibold">{referrals.length} referrals</span> waiting for you.</>}
          </motion.p>
        </div>
        {!isAdmin && user?.invitationCode && user?.canInviteByEmail && (
          <motion.button
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={() => setInviteModalOpen(true)}
            className="gradient-forest text-white px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 hover:shadow-md transition-all self-start md:self-auto"
            id="open-invite-modal-btn"
          >
            <Mail size={16} /> Invite Buddy
          </motion.button>
        )}
      </div>

      {/* For you / All jobs */}
      {onViewChange && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
          <div role="tablist" aria-label="Which jobs to show"
            className={`inline-flex p-1 rounded-full border ${dark ? 'bg-dk-surface border-dk-border' : 'bg-white border-cream-dark'}`}>
            {[['for-you', 'For you'], ['all', 'All jobs']].map(([id, label]) => (
              <button key={id} role="tab" aria-selected={view === id} onClick={() => onViewChange(id)}
                className={`px-4 h-10 min-h-[40px] rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors ${
                  view === id ? 'bg-forest text-white shadow-sm' : dark ? 'text-dk-text-secondary hover:bg-dk-surface-2' : 'text-charcoal-muted hover:bg-cream-dark/40'
                }`}>
                {label}
              </button>
            ))}
          </div>
          {onRefresh && (
            <button type="button" onClick={refresh} disabled={refreshing} aria-label="Refresh feed" title="Refresh feed"
              className={`h-12 px-3.5 rounded-full border flex items-center gap-1.5 text-[13px] font-semibold transition-colors disabled:opacity-70 ${
                dark ? 'bg-dk-surface border-dk-border text-dk-text-secondary hover:bg-dk-surface-2' : 'bg-white border-cream-dark text-charcoal-muted hover:bg-cream-dark/40'
              }`}>
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{refreshing ? 'Refreshing…' : 'Refresh'}</span>
            </button>
          )}
          </div>
          {view === 'for-you' && servedView === 'all' && (
            <p className={`text-[12px] ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
              Add skills to your profile to see jobs picked for you. Showing all jobs for now.{' '}
              <a href="/profile" className="font-medium text-forest dark:text-emerald-400 underline">Add skills</a>
            </p>
          )}
        </div>
      )}

      {/* Search + Sort + Filters */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
        className="flex flex-wrap sm:flex-nowrap gap-2.5">
        <div className="basis-full sm:basis-auto sm:flex-1 relative min-w-0">
          <Search size={17} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`} />
          <input type="text" placeholder="Search roles, companies, or skills..."
            value={search} onChange={(e) => setSearch(e.target.value)}
            className={`w-full h-12 pl-10 pr-4 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/15 focus:border-forest/30 transition-all ${
              dark
                ? 'bg-dk-surface border-dk-border text-dk-text placeholder:text-dk-text-muted'
                : 'bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/60'
            }`} />
        </div>

        {/* Sort Dropdown */}
        <div ref={sortRef} className="relative flex-1 min-w-0 sm:flex-none sm:w-auto">
          <button
            onClick={() => { setSortOpen((p) => !p); setFilterOpen(false); }}
            className={`h-12 px-4 rounded-2xl border flex items-center justify-between sm:justify-start gap-2 text-[13px] font-medium transition-colors min-h-[44px] whitespace-nowrap w-full sm:w-auto ${
              dark
                ? 'bg-dk-surface border-dk-border hover:bg-dk-surface-2 text-dk-text-secondary'
                : 'bg-white border-cream-dark hover:bg-cream-dark/40 text-charcoal-muted'
            }`}
          >
            {currentSort.label}
            <ChevronDown size={15} className={`transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
          </button>
          {sortOpen && (
            <>
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`absolute left-0 sm:left-auto sm:right-0 top-14 z-40 w-[min(13rem,calc(100vw-1rem))] sm:w-52 rounded-xl border shadow-lg overflow-hidden ${
                  dark ? 'bg-dk-surface-2 border-dk-border' : 'bg-white border-cream-dark'
                }`}
              >
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => { setSortBy(opt.id); setSortOpen(false); }}
                    className={`w-full text-left px-4 py-3 text-[13px] font-medium transition-colors ${
                      sortBy === opt.id
                        ? dark ? 'bg-emerald-400/10 text-emerald-400' : 'bg-forest/[0.06] text-forest'
                        : dark ? 'text-gray-300 hover:bg-dk-surface' : 'text-charcoal hover:bg-cream-dark/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </motion.div>
            </>
          )}
        </div>

        {/* Filter Toggle Button */}
        <div ref={filterRef} className="relative shrink-0">
          <button 
            onClick={() => { setFilterOpen(p => !p); setSortOpen(false); }}
            aria-label="Filters"
            aria-expanded={filterOpen}
            className={`w-12 h-12 rounded-2xl border flex items-center justify-center transition-colors min-h-[44px] min-w-[44px] relative ${
              dark 
                ? `border-dk-border hover:bg-dk-surface-2 ${filterOpen || hasActiveFilters ? 'bg-forest/10 text-forest border-forest/30' : 'bg-dk-surface text-dk-text-muted'}` 
                : `border-cream-dark hover:bg-cream-dark/40 ${filterOpen || hasActiveFilters ? 'bg-forest/5 text-forest border-forest/20' : 'bg-white text-charcoal-muted'}`
            }`}
          >
            <SlidersHorizontal size={18} />
            {hasActiveFilters && (
              <span className="absolute -top-1 -right-1 w-3 h-3 bg-forest rounded-full border-2 border-white dark:border-dk-bg shadow-sm" />
            )}
          </button>

          {filterOpen && !isPhone && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className={`absolute right-0 top-14 z-40 w-72 p-5 rounded-2xl border shadow-2xl ${dark ? 'border-dk-border' : 'border-cream-dark'}`}
              style={solidPanel}
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">Advanced Filters</h3>
                {hasActiveFilters && (
                  <button onClick={resetFilters} className="text-[11px] font-bold text-rose hover:underline uppercase tracking-tight">Reset</button>
                )}
              </div>
              {filterFields}
            </motion.div>
          )}
        </div>
      </motion.div>

      {/* Active filters: remove one without opening the filters again */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
          {activeFilters.map(([key, label]) => (
            <button key={key} type="button" aria-label={`Remove filter: ${label}`}
              onClick={() => setFilters((f) => ({ ...f, [key]: key === 'location' ? '' : 'All' }))}
              className={`min-h-[36px] max-w-full pl-3 pr-2 rounded-full text-[13px] font-medium border inline-flex items-center gap-1.5 ${
                dark ? 'border-forest/40 text-sage bg-forest/10' : 'border-forest/25 text-forest bg-forest/5'
              }`}>
              <span className="truncate">{label}</span> <X size={14} aria-hidden="true" className="shrink-0" />
            </button>
          ))}
          <button type="button" onClick={resetFilters}
            className={`min-h-[36px] px-2 text-[13px] underline underline-offset-2 ${dark ? 'text-dk-text-muted' : 'text-charcoal-muted'}`}>
            Clear all
          </button>
        </div>
      )}

      {/* Phones: filters in a sheet from the bottom. The page behind stays still; "Show N jobs",
          the backdrop, X or the Back button close it. */}
      <Portal>
      <AnimatePresence>
        {filterSheetOpen && (
          <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-modal="true" aria-label="Filters">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setFilterOpen(false)} className="absolute inset-0 bg-black/40" />
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 320 }}
              className={`relative w-full max-h-[85vh] flex flex-col rounded-t-3xl shadow-2xl ${dark ? 'text-dk-text' : 'text-charcoal'}`}
              style={solidPanel}
            >
              <div className="flex items-center justify-between px-5 pt-4 pb-3">
                <h3 className="text-sm font-bold uppercase tracking-wider opacity-70">Filters</h3>
                <div className="flex items-center gap-1">
                  {hasActiveFilters && (
                    <button type="button" onClick={resetFilters} className="min-h-[40px] px-3 text-[12px] font-bold text-rose uppercase tracking-tight">Reset</button>
                  )}
                  <button type="button" onClick={() => setFilterOpen(false)} aria-label="Close filters"
                    className={`w-10 h-10 rounded-full flex items-center justify-center ${dark ? 'hover:bg-dk-surface-2 text-dk-text-muted' : 'hover:bg-cream-dark/50 text-charcoal-muted'}`}>
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="px-5 pb-5 overflow-y-auto overscroll-contain">{filterFields}</div>
              <div className={`px-5 pt-3 border-t ${dark ? 'border-dk-border' : 'border-cream-dark'}`}
                style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
                <button type="button" onClick={() => setFilterOpen(false)}
                  className="w-full h-12 rounded-2xl bg-forest text-white font-semibold text-[15px] shadow-md active:scale-[0.99] transition-transform">
                  {resultLabel}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </Portal>

      {/* Responsive Card Grid: 1→2→3→4 columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-5">
        {sortedReferrals.map((ref, i) => (
          <BuddyCard key={ref.id} referral={ref} index={i} onClick={() => onCardClick(ref)} />
        ))}
      </div>

      {sortedReferrals.length === 0 && (
        <div className={`text-center py-16 text-sm ${dark ? 'text-gray-500' : 'text-charcoal-muted'}`}>
          {referrals.length === 0 && servedView === 'for-you' ? (
            <>
              No open referrals match your skills yet.{' '}
              {onViewChange && <button onClick={() => onViewChange('all')} className="font-medium text-forest dark:text-emerald-400 underline">See all jobs</button>}
            </>
          ) : 'No referrals match your search.'}
        </div>
      )}

      {/* Invite Buddy Modal */}
      <Portal>
      <AnimatePresence>
        {inviteModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInviteModalOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            {/* Modal Content */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className={`relative w-full max-w-md p-6 rounded-2xl border shadow-2xl z-10 ${
                dark ? 'bg-dk-surface border-dk-border text-dk-text' : 'bg-white border-cream-dark text-charcoal'
              }`}
            >
              <button
                onClick={() => setInviteModalOpen(false)}
                className={`absolute top-4 right-4 p-1.5 rounded-lg border transition-colors ${
                  dark ? 'border-dk-border hover:bg-dk-surface-2 text-dk-text-muted' : 'border-cream-dark hover:bg-cream-dark/50 text-charcoal-muted'
                }`}
              >
                <X size={16} />
              </button>

              <h3 className="font-display font-bold text-lg mb-1 flex items-center gap-2">
                <Mail size={18} className="text-forest" /> Invite a Colleague
              </h3>
              <p className={`text-xs mb-5 leading-relaxed ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
                Extend an invitation to a professional contact. They will receive a formal email inviting them to sign up to BuddyLift.
              </p>

              {/* Send by email */}
              <form onSubmit={handleBuddyInvite} className="space-y-4">
                <div>
                  <label className={`block text-[10px] font-bold uppercase tracking-wider mb-2 ${
                    dark ? 'text-dk-text-muted' : 'text-charcoal-muted'
                  }`}>Colleague's Email Address</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Mail size={14} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${
                        dark ? 'text-dk-text-muted' : 'text-charcoal-muted/50'
                      }`} />
                      <input
                        type="email"
                        placeholder="colleague@company.com"
                        value={buddyInviteEmail}
                        onChange={e => setBuddyInviteEmail(e.target.value)}
                        disabled={buddyInviteStatus === 'sending'}
                        className={`w-full h-11 pl-10 pr-4 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-forest/20 focus:border-forest/30 transition-all disabled:opacity-50 ${
                          dark
                            ? 'bg-dk-bg border-dk-border text-dk-text placeholder:text-dk-text-muted'
                            : 'bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted/50'
                        }`}
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={buddyInviteStatus === 'sending' || !buddyInviteEmail.trim()}
                      className="h-11 px-4 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 gradient-forest text-white hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                    >
                      {buddyInviteStatus === 'sending' ? (
                        <><span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />Sending</>
                      ) : (
                        <><Send size={13} />Send</>  
                      )}
                    </button>
                  </div>
                </div>

                {/* Status feedback */}
                {buddyInviteStatus === 'success' && (
                  <p className={`text-xs flex items-center gap-1.5 font-medium ${
                    dark ? 'text-emerald-400' : 'text-emerald-600'
                  }`}>
                    <Check size={14} /> {buddyInviteMsg}
                  </p>
                )}
                {buddyInviteStatus === 'error' && (
                  <p className={`text-xs flex items-center gap-1.5 font-medium ${
                    dark ? 'text-rose-400' : 'text-rose-600'
                  }`}>
                    {buddyInviteMsg}
                  </p>
                )}
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </Portal>
    </div>
  );
}
