import { memo } from 'react';
import { m as motion } from 'framer-motion';
import { MapPin, Briefcase, ChevronRight, Target, AlertTriangle, CheckCircle2, Handshake, ExternalLink, Wallet } from 'lucide-react';
import LinkedInIcon from './LinkedInIcon';
import { useUser as useTheme } from '@/components/UserProvider';

/* Semantic match badge helper — shared across the app */
export function getMatchBadgeClass(pct, dark) {
  if (pct >= 80) return dark ? 'bg-emerald-400/20 text-emerald-400' : 'bg-green-100 text-green-800';
  if (pct >= 50) return dark ? 'bg-yellow-400/20 text-yellow-400' : 'bg-yellow-100 text-yellow-800';
  return dark ? 'bg-rose-400/20 text-rose-400' : 'bg-red-100 text-red-800';
}

const linkedInUrl = (v) => (v ? (v.startsWith('http') ? v : `https://${v}`) : null);

/**
 * One job in the feed, laid out like a post on LinkedIn or Instagram: who shared it (and when) on
 * top, the job in the middle, one action bar at the bottom. The whole card opens the job.
 *
 * Fast in long feeds: only the first few cards animate in (the rest just appear, so scrolling never
 * waits on an animation); cards off screen skip layout and paint until scrolled near
 * (content-visibility); memo() skips re-rendering cards whose job didn't change, e.g. while typing
 * a search. `onClick` gets the referral, so the parent can pass one stable function.
 */
function BuddyCard({ referral, index, onClick }) {
  const { dark } = useTheme();
  const { referrer, job } = referral;
  const direct = job.referralType === 'DIRECT_VOUCHER';
  const li = linkedInUrl(referrer.linkedIn);
  const animate = index < 6;
  const muted = dark ? 'text-dk-text-muted' : 'text-charcoal-muted';
  const where = job.location || job.locationType;
  const open = () => onClick(referral);

  return (
    <motion.article
      initial={animate ? { opacity: 0, y: 16 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: animate ? index * 0.035 : 0, ease: [0.22, 1, 0.36, 1] }}
      onClick={open}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } }}
      role="button" tabIndex={0} aria-label={`${job.title} at ${job.company}`}
      style={animate ? undefined : { contentVisibility: 'auto', containIntrinsicSize: 'auto 320px' }}
      className={`cursor-pointer rounded-[20px] border overflow-hidden transition-[box-shadow,border-color,transform] duration-200 active:scale-[0.99] ${
        dark
          ? 'bg-dk-surface border-dk-border hover:border-white/15'
          : 'bg-white border-cream-dark/60 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)]'
      }`}
      id={`buddy-card-${referral.id}`}
    >
      {/* Who shared it, and when */}
      <header className="flex items-center gap-3 px-4 pt-3.5 pb-2.5">
        <img src={referrer.avatar} alt="" width={40} height={40} loading={index < 4 ? 'eager' : 'lazy'} decoding="async"
          className={`w-10 h-10 rounded-full object-cover shrink-0 ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`} />
        <div className="flex-1 min-w-0 leading-tight">
          <p className="font-semibold text-[14px] truncate">{referrer.name}</p>
          <p className={`text-[12px] truncate mt-0.5 ${muted}`}>
            {[referrer.designation, referrer.company, job.postedAgo].filter(Boolean).join(' · ')}
          </p>
        </div>
        {li && (
          <a href={li} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
            aria-label={`${referrer.name} on LinkedIn`} title="LinkedIn"
            className={`tap-target relative shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              dark ? 'text-blue-400 hover:bg-blue-500/15' : 'text-[#0A66C2] hover:bg-[#0A66C2]/10'}`}>
            <LinkedInIcon size={17} />
          </a>
        )}
      </header>

      {/* The job */}
      <div className="px-4 pb-3">
        <div className="flex items-center gap-1.5 flex-wrap mb-2">
          <span className={`inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded-full ${
            direct ? (dark ? 'bg-emerald-400/15 text-emerald-400' : 'bg-forest/10 text-forest') : (dark ? 'bg-blue-400/15 text-blue-300' : 'bg-blue-50 text-blue-700')}`}>
            {direct ? <Handshake size={12} /> : <ExternalLink size={12} />}{direct ? 'Direct Referral' : 'Job post'}
          </span>
          <span className={`inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded-full ${getMatchBadgeClass(job.matchPercentage, dark)}`}>
            <Target size={12} />{job.matchPercentage != null ? `${job.matchPercentage}% match`
              : job.matchInsight?.noScoreReason === 'job' ? 'No skills listed' : 'Add skills to see match'}
          </span>
        </div>

        <h2 className="font-display font-bold text-[17px] leading-snug">{job.title}</h2>
        <p className={`text-[13.5px] font-medium mt-0.5 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-light'}`}>{job.company}</p>

        {(where || job.experience) && (
          <p className={`flex items-center gap-x-3 gap-y-1 flex-wrap text-[12.5px] mt-1.5 ${muted}`}>
            {where && <span className="inline-flex items-center gap-1 min-w-0"><MapPin size={13} className="shrink-0" /><span className="truncate">{where}</span></span>}
            {job.experience && <span className="inline-flex items-center gap-1"><Briefcase size={13} className="shrink-0" />{job.experience}</span>}
          </p>
        )}

        {job.snippet && (
          <p className={`text-[13.5px] leading-relaxed line-clamp-3 mt-2.5 ${dark ? 'text-dk-text-secondary' : 'text-charcoal-light'}`}>{job.snippet}</p>
        )}

        {/* Experience fit, only when both sides are known */}
        {job.matchInsight?.experienceGap && job.matchInsight.experienceMet != null && (
          <p className={`flex items-start gap-1.5 mt-2.5 text-[12.5px] leading-snug ${
            job.matchInsight.experienceMet ? (dark ? 'text-emerald-300' : 'text-green-700') : (dark ? 'text-yellow-300' : 'text-amber-700')}`}>
            {job.matchInsight.experienceMet ? <CheckCircle2 size={14} className="shrink-0 mt-px" /> : <AlertTriangle size={14} className="shrink-0 mt-px" />}
            <span>{job.matchInsight.experienceGap}</span>
          </p>
        )}

        {job.tags?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {job.tags.slice(0, 4).map((tag) => (
              <span key={tag} className={`text-[11.5px] font-medium px-2.5 py-1 rounded-full ${dark ? 'bg-dk-surface-2 text-dk-text-secondary' : 'bg-sage-light/30 text-forest-light'}`}>{tag}</span>
            ))}
            {job.tags.length > 4 && (
              <span className={`text-[11.5px] font-medium px-2.5 py-1 rounded-full ${dark ? 'bg-dk-surface-2 text-dk-text-muted' : 'bg-cream-dark text-charcoal-muted'}`}>+{job.tags.length - 4}</span>
            )}
          </div>
        )}
      </div>

      {/* Action bar */}
      <footer className={`flex items-center justify-between gap-3 px-4 py-2.5 border-t ${dark ? 'border-dk-border' : 'border-cream-dark/70'}`}>
        <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold min-w-0 ${dark ? 'text-dk-text' : 'text-forest'}`}>
          <Wallet size={14} className="shrink-0 opacity-70" /><span className="truncate">{job.salary || 'Not disclosed'}</span>
        </span>
        <span className={`shrink-0 inline-flex items-center gap-1 h-9 pl-3.5 pr-2.5 rounded-full text-[13px] font-semibold ${
          dark ? 'bg-white/10 text-dk-text' : 'bg-forest/[0.07] text-forest'}`}>
          View & apply{direct ? <ChevronRight size={16} /> : <ExternalLink size={14} className="ml-0.5" />}
        </span>
      </footer>
    </motion.article>
  );
}

export default memo(BuddyCard);
