import { m as motion } from 'framer-motion';
import { Target, Check, AlertCircle, Clock, Info, Shuffle } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';

// The score's four parts and their weights (lib/matching.js WEIGHTS).
const PARTS = [
  ['skills', 'Skills', '55%'],
  ['role', 'Role', '15%'],
  ['experience', 'Experience', '15%'],
  ['location', 'Location', '15%'],
];

/** How a match score was worked out (what the scorer measured). No AI: the percentage comes from lib/matching.js. */
export default function BuddyInsight({ matchInsight, matchPercentage }) {
  const { dark } = useTheme();
  if (!matchInsight) return null;

  const scored = typeof matchPercentage === 'number';
  const pct = scored ? matchPercentage : 0;
  const strong = matchInsight.strongSkills || [];
  const related = matchInsight.relatedSkills || [];
  const missing = matchInsight.missingSkills || [];
  const missingPreferred = matchInsight.missingPreferred || [];
  const breakdown = matchInsight.breakdown || {};
  const R = 24, C = 2 * Math.PI * R;
  const color = pct >= 80 ? (dark ? '#2EC4B6' : '#1A9C93') : pct >= 65 ? (dark ? '#FBBF24' : '#0B5C6E') : (dark ? '#7095A0' : '#5B7882');
  const muted = dark ? 'text-dk-text-muted' : 'text-charcoal-muted';

  const pill = (text, tone, key = text) => {
    const tones = {
      good: dark ? 'bg-forest/15 text-sage border-forest/20' : 'bg-sage-light/40 text-forest border-forest/10',
      partial: dark ? 'bg-yellow-400/10 text-yellow-300 border-yellow-400/20' : 'bg-amber-50 text-amber-800 border-amber-200/70',
      bad: dark ? 'bg-rose/15 text-rose border-rose/20' : 'bg-rose/8 text-rose border-rose/15',
      soft: dark ? 'bg-gray-800 text-gray-400 border-gray-700' : 'bg-cream-dark/50 text-charcoal-muted border-cream-dark',
    };
    return <span key={key} className={`text-[11px] font-medium px-2.5 py-1 rounded-full border ${tones[tone]}`}>{text}</span>;
  };
  const none = <span className={`text-[11px] font-medium italic ${muted}`}>None</span>;

  const met = matchInsight.experienceMet;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }}
      className="relative rounded-[20px] overflow-hidden" id="buddy-insight">
      <div className="absolute inset-0 bg-gradient-to-br from-forest/5 to-sage/5" />
      <div className={`relative border rounded-[20px] backdrop-blur-sm p-5 lg:p-6 ${dark ? 'border-forest/15 bg-dk-surface/90' : 'border-forest/10 bg-white/80'}`}>
        {/* Header */}
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-9 h-9 rounded-full gradient-forest flex items-center justify-center shadow-md">
            <Target size={16} className="text-white" />
          </div>
          <div className="min-w-0">
            <h4 className="font-display font-bold text-[15px]">{matchInsight.label || 'Your match'}</h4>
            <p className={`text-[11px] ${muted}`}>{matchInsight.scoredBy === 'ai' ? 'Scored by AI from your profile' : 'Why this score'}</p>
          </div>
          <div className="ml-auto relative w-14 h-14 shrink-0">
            <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
              <circle cx="28" cy="28" r={R} fill="none" stroke={dark ? '#303030' : '#E8E4DB'} strokeWidth="4" />
              <motion.circle cx="28" cy="28" r={R} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
                strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - pct / 100) }}
                transition={{ duration: 1, delay: 0.3 }} />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center"><span className="text-[14px] font-bold">{scored ? `${pct}%` : '–'}</span></div>
          </div>
        </div>

        <div className="space-y-4">
          {/* Score parts */}
          <div className="space-y-2.5">
            {PARTS.map(([key, name, weight]) => {
              const v = breakdown[key];
              return (
                <div key={key}>
                  <div className="flex items-center justify-between text-[12px] mb-1">
                    <span className="font-medium">{name}{matchInsight.scoredBy !== 'ai' && <span className={muted}> · {weight}</span>}</span>
                    <span className={v == null ? muted : 'font-semibold'}>{v == null ? 'Not scored' : `${v}%`}</span>
                  </div>
                  <div className={`h-1.5 rounded-full overflow-hidden ${dark ? 'bg-gray-800' : 'bg-cream-dark'}`}>
                    {v != null && (
                      <motion.div className="h-full rounded-full" style={{ background: color }}
                        initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ duration: 0.8, delay: 0.2 }} />
                    )}
                  </div>
                </div>
              );
            })}
            <p className={`text-[11px] ${muted}`}>Parts marked “Not scored” have no data and don't count toward the score.</p>
          </div>

          {/* Skills */}
          <div className="flex flex-wrap gap-4">
            <div className="flex-1 min-w-[140px]">
              <p className={`text-[11px] font-semibold uppercase tracking-wider mb-1.5 flex items-center gap-1 ${dark ? 'text-emerald-400' : 'text-forest-glow'}`}>
                <Check size={12} /> You have
              </p>
              <div className="flex flex-wrap gap-1.5">{strong.length ? strong.map((s) => pill(s, 'good')) : none}</div>
            </div>
            <div className="flex-1 min-w-[140px]">
              <p className="text-[11px] font-semibold text-rose uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <AlertCircle size={12} /> Missing
              </p>
              <div className="flex flex-wrap gap-1.5">{missing.length ? missing.map((s) => pill(s, 'bad')) : none}</div>
            </div>
          </div>

          {related.length > 0 && (
            <div>
              <p className={`text-[11px] font-semibold uppercase tracking-wider mb-1.5 flex items-center gap-1 ${dark ? 'text-yellow-300' : 'text-amber-700'}`}>
                <Shuffle size={12} /> Partly covered (half credit)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {related.map((r) => pill(`${r.skill} ← ${r.via}`, 'partial', r.skill))}
              </div>
            </div>
          )}

          {missingPreferred.length > 0 && (
            <div>
              <p className={`text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${muted}`}>Nice to have</p>
              <div className="flex flex-wrap gap-1.5">{missingPreferred.map((s) => pill(s, 'soft'))}</div>
            </div>
          )}

          {/* Experience */}
          {matchInsight.experienceGap && (
            <div className={`border rounded-2xl p-3.5 ${
              met === true ? (dark ? 'bg-emerald-400/[0.06] border-emerald-400/15' : 'bg-green-50 border-green-200/60')
                : met === false ? (dark ? 'bg-yellow-400/[0.06] border-yellow-400/15' : 'bg-amber-50 border-amber-200/60')
                  : (dark ? 'bg-gray-800/60 border-gray-700' : 'bg-cream-dark/40 border-cream-dark')
            }`}>
              <div className="flex items-start gap-2">
                {met === true ? <Check size={16} className={`mt-0.5 shrink-0 ${dark ? 'text-emerald-400' : 'text-forest'}`} />
                  : met === false ? <Clock size={16} className={`mt-0.5 shrink-0 ${dark ? 'text-yellow-400' : 'text-amber-600'}`} />
                    : <Info size={16} className={`mt-0.5 shrink-0 ${muted}`} />}
                <p className={`text-[13px] leading-relaxed ${dark ? 'text-gray-300' : 'text-charcoal-light'}`}>{matchInsight.experienceGap}</p>
              </div>
            </div>
          )}

          {matchInsight.noScoreReason === 'job' && (
            <p className={`text-[12px] flex items-start gap-1.5 ${muted}`}>
              <Info size={13} className="mt-0.5 shrink-0" />
              <span>This listing doesn't name specific skills, so it has no match score. Read the description to judge the fit.</span>
            </p>
          )}

          {matchInsight.profileTip && (
            <p className={`text-[12px] flex items-start gap-1.5 ${muted}`}>
              <Info size={13} className="mt-0.5 shrink-0" />
              <span>{matchInsight.profileTip} <a href="/profile" className="tap-target relative font-medium text-forest dark:text-emerald-400 underline">Update profile</a></span>
            </p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
