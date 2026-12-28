import { m as motion } from 'framer-motion';
import { MapPin, Clock, Briefcase, ChevronRight, Target, DollarSign, AlertTriangle, CheckCircle2, Handshake, Link2, Lightbulb, ExternalLink } from 'lucide-react';
import LinkedInIcon from './LinkedInIcon';
import { useUser as useTheme } from '@/components/UserProvider';

/* Referral tier display config */
const tierConfig = {
  DIRECT_VOUCHER: { icon: Handshake, label: 'Direct', color: (d) => d ? 'bg-emerald-400/15 text-emerald-400' : 'bg-forest/10 text-forest' },
  PORTAL_SUBMISSION: { icon: Link2, label: 'Portal', color: (d) => d ? 'bg-blue-400/15 text-blue-400' : 'bg-blue-100 text-blue-700' },
  INFORMATION_LEAD: { icon: Lightbulb, label: 'Info Lead', color: (d) => d ? 'bg-amber-400/15 text-amber-400' : 'bg-amber-100 text-amber-700' },
};

/* Semantic match badge helper — shared across the app */
export function getMatchBadgeClass(pct, dark) {
  if (pct >= 80) {
    return dark
      ? 'bg-emerald-400/20 text-emerald-400'
      : 'bg-green-100 text-green-800';
  }
  if (pct >= 50) {
    return dark
      ? 'bg-yellow-400/20 text-yellow-400'
      : 'bg-yellow-100 text-yellow-800';
  }
  return dark
    ? 'bg-rose-400/20 text-rose-400'
    : 'bg-red-100 text-red-800';
}

/* Dark-aware location tag colors */
const locationColors = (dark) => ({
  Remote: dark ? 'bg-emerald-400/15 text-emerald-400' : 'bg-forest/10 text-forest',
  Hybrid: dark ? 'bg-yellow-400/15 text-yellow-400'  : 'bg-amber/15 text-amber',
  Onsite: dark ? 'bg-rose-400/15 text-rose-400'      : 'bg-rose/12 text-rose',
  'On-site': dark ? 'bg-rose-400/15 text-rose-400'   : 'bg-rose/12 text-rose',
});

export default function BuddyCard({ referral, index, onClick }) {
  const { dark } = useTheme();
  const { referrer, job } = referral;
  const locColors = locationColors(dark);

  return (
    <motion.article
      initial={{ opacity: 0, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index, 5) * 0.04, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.985 }}
      onClick={onClick}
      className={`cursor-pointer rounded-[20px] overflow-hidden group transition-all duration-300 border ${
        dark
          ? 'bg-dk-surface border-dk-border shadow-[var(--shadow-dark-card)] hover:border-forest/30'
          : 'bg-white border-cream-dark/60 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)]'
      }`}
      id={`buddy-card-${referral.id}`}
    >
      {/* Referrer Header */}
      <div className="p-5 pb-3 flex items-center gap-3.5">
        <div className="relative">
          <img src={referrer.avatar} alt={referrer.name}
            className={`w-12 h-12 rounded-full object-cover ring-2 ring-forest/10 ${dark ? 'bg-dk-surface-2' : 'bg-cream-dark'}`} />
          <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-forest-glow rounded-full border-2 ${dark ? 'border-dk-surface' : 'border-white'}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="font-display font-semibold text-[15px] truncate">{referrer.name}</h3>
          </div>
          <p className={`text-[13px] truncate ${dark ? 'text-dk-text-secondary' : 'text-charcoal-muted'}`}>
            {referrer.designation} · {referrer.company}
          </p>
        </div>
        {/* LinkedIn icon — replaces old "mutuals" badge */}
        <a
          href={referrer.linkedIn ? (referrer.linkedIn.startsWith('http') ? referrer.linkedIn : `https://${referrer.linkedIn}`) : '#'}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => { 
            e.stopPropagation(); 
            if (!referrer.linkedIn) {
              e.preventDefault();
            } else {
              // On some mobile browsers, target="_blank" can be finicky inside a click-bubbling component
              const url = referrer.linkedIn.startsWith('http') ? referrer.linkedIn : `https://${referrer.linkedIn}`;
              window.open(url, '_blank', 'noopener,noreferrer');
              e.preventDefault();
            }
          }}
          className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 ${
            dark
              ? 'bg-blue-500/10 text-blue-400 hover:bg-blue-500/20'
              : 'bg-[#0A66C2]/8 text-[#0A66C2] hover:bg-[#0A66C2]/15'
          }`}
          title={`${referrer.name} on LinkedIn`}
        >
          <LinkedInIcon size={16} />
        </a>
      </div>

      <div className={`mx-5 h-px ${dark ? 'bg-dk-border' : 'bg-cream-dark'}`} />

      {/* Job Content */}
      <div className="p-5 pt-3.5">
        {/* Title + Match badge */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex-1 min-w-0">
            <h2 className="font-display font-bold text-[17px] leading-tight mb-1">{job.title}</h2>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-medium ${dark ? 'text-gray-300' : 'text-charcoal-light'}`}>{job.company}</span>
            </div>
          </div>
          {/* Match badge (skills, role and experience; no AI) */}
          <div className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-semibold ${getMatchBadgeClass(job.matchPercentage, dark)}`}>
            <Target size={13} />{job.matchPercentage != null ? `${job.matchPercentage}% Match`
              : job.matchInsight?.noScoreReason === 'job' ? 'No skills listed' : 'Add skills to see match'}
          </div>
        </div>

        {/* Location / Experience / Posted tags */}
        <div className="flex flex-wrap gap-2 mb-3">
          <span className={`inline-flex items-center gap-1 text-[12px] font-medium px-2.5 py-1 rounded-full ${locColors[job.locationType] || ''}`}>
            <MapPin size={12} />{job.locationType}
          </span>
          <span className={`inline-flex items-center gap-1 text-[12px] px-2.5 py-1 rounded-full ${
            dark ? 'text-gray-400 bg-gray-800' : 'text-charcoal-muted bg-cream-dark/70'
          }`}>
            <Briefcase size={12} />{job.experience}
          </span>
          <span className={`inline-flex items-center gap-1 text-[12px] px-2.5 py-1 rounded-full ${
            dark ? 'text-gray-400 bg-gray-800' : 'text-charcoal-muted bg-cream-dark/70'
          }`}>
            <Clock size={12} />{job.postedAgo}
          </span>
          {/* Referral Tier Badge */}
          {job.referralType && tierConfig[job.referralType] && (
            <span className={`inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1 rounded-full ${tierConfig[job.referralType].color(dark)}`}>
              {(() => {
                const TierIcon = tierConfig[job.referralType].icon;
                return <TierIcon size={12} className="shrink-0" />;
              })()}
              <span>{tierConfig[job.referralType].label}</span>
            </span>
          )}
        </div>

        {/* Job description snippet */}
        {job.snippet && (
          <p className={`text-[13px] leading-relaxed line-clamp-2 mb-3 ${dark ? 'text-gray-300' : 'text-charcoal-light'}`}>
            {job.snippet}
          </p>
        )}

        {/* Experience Gap Warning / Success — clear message on the card */}
        {job.matchInsight?.experienceGap && (() => {
          const text = job.matchInsight.experienceGap;
          if (job.matchInsight.experienceMet == null) return null; // nothing to compare; shown in the detail panel
          const isPositive = job.matchInsight.experienceMet;
          return (
            <div className={`flex items-start gap-2 mb-3 p-2.5 rounded-xl text-[12px] leading-snug ${
              isPositive
                ? dark ? 'bg-emerald-400/[0.06] text-emerald-300 border border-emerald-500/15' : 'bg-green-50 text-green-800 border border-green-200/60'
                : dark ? 'bg-yellow-400/[0.06] text-yellow-300 border border-yellow-500/15' : 'bg-amber-50 text-amber-800 border border-amber-200/60'
            }`}>
              {isPositive ? <CheckCircle2 size={13} className="shrink-0 mt-0.5" /> : <AlertTriangle size={13} className="shrink-0 mt-0.5" />}
              <span>{text}</span>
            </div>
          );
        })()}

        {/* Skill tags — high contrast in dark */}
        <div className="flex flex-wrap gap-1.5 mb-3.5">
          {job.tags.slice(0, 4).map((tag) => (
            <span key={tag} className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${
              dark ? 'bg-gray-800 text-gray-300' : 'bg-sage-light/30 text-forest-light'
            }`}>{tag}</span>
          ))}
          {job.tags.length > 4 && (
            <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${
              dark ? 'bg-gray-800 text-gray-500' : 'bg-cream-dark text-charcoal-muted'
            }`}>+{job.tags.length - 4}</span>
          )}
        </div>

        {/* Salary + View & Apply */}
        <div className="flex items-center justify-between">
          {/* Salary */}
          <span className={`inline-flex items-center gap-1 text-[13px] font-semibold ${dark ? 'text-gray-200' : 'text-forest'}`}>
            {job.salary || 'Not disclosed'}
          </span>
          {/* View & Apply — pops in dark */}
          <span className={`inline-flex items-center gap-1 text-[13px] font-medium group-hover:gap-2 transition-all duration-300 ${
            dark ? 'text-emerald-400 group-hover:text-emerald-300' : 'text-forest'
          }`}>
            {job.referralType === 'DIRECT_VOUCHER' ? 'View & Apply' : 'View & Apply Externally'}
            {job.referralType !== 'DIRECT_VOUCHER'
              ? <ExternalLink size={14} className="transition-transform duration-300 group-hover:translate-x-0.5" />
              : <ChevronRight size={15} className="transition-transform duration-300 group-hover:translate-x-0.5" />
            }
          </span>
        </div>
      </div>
    </motion.article>
  );
}
