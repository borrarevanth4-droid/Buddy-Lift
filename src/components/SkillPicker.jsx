import { useRef, useState } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Target, History, Plus, ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { useUser as useTheme } from '@/components/UserProvider';
import { addSkill, initialPicker, moveSkill, placeSkill, MAX_SKILL_LENGTH } from '@/utils/skillPicker';
import { suggestSkills } from '@/utils/skillSuggest';

/**
 * Lets a member choose which skills they want jobs in now ("current", used for matching) and which
 * are from earlier work ("past", kept on the profile, never matched). Drag a chip between the two
 * boxes, or within a box to reorder (mouse or touch), or tap it to move it; keyboard: Tab to a chip,
 * Enter to move. Typing shows known skills to pick from; any other skill can still be added.
 * Calls onSave({ skills, pastSkills }).
 */
export default function SkillPicker({
  initialSkills, initialPast = [], onSave, onSkip, saving = false, error = '',
  saveLabel = (n) => `Save ${n} skill${n === 1 ? '' : 's'} and continue`, skipLabel = 'Skip for now', intro = true,
  stickyActions = false, // full-screen pages (onboarding): Save stays pinned to the bottom on phones
}) {
  const { dark } = useTheme();
  const [state, setState] = useState(() => initialPicker(initialSkills, initialPast));
  const [draft, setDraft] = useState('');
  const [addError, setAddError] = useState('');
  const [hover, setHover] = useState(null); // zone under the chip being dragged
  const [announce, setAnnounce] = useState('');
  const zones = { keep: useRef(null), drop: useRef(null) };
  const dragged = useRef(false);

  const muted = dark ? 'text-dk-text-muted' : 'text-charcoal-muted';

  // Which zone a page point (framer's info.point) is over, or null.
  const zoneAt = (point) => {
    const x = point.x - window.scrollX, y = point.y - window.scrollY;
    for (const name of ['keep', 'drop']) {
      const r = zones[name].current?.getBoundingClientRect();
      if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return name;
    }
    return null;
  };

  const move = (skill, to) => {
    const next = moveSkill(state, skill, to);
    if (next === state) return;
    setState(next);
    setAnnounce(next.keep.includes(skill) ? `${skill} moved to skills you want jobs in` : `${skill} moved to past skills`);
  };

  const addName = (name) => {
    const { state: next, error: err } = addSkill(state, name);
    setAddError(err || '');
    if (!err) {
      setState(next);
      if (name.trim()) setAnnounce(`${name.trim()} added to skills you want jobs in`);
      setDraft('');
    }
  };
  const add = (e) => { e.preventDefault(); addName(draft); };
  const suggestions = suggestSkills(draft, [...state.keep, ...state.drop]);

  // The chip the dragged one was dropped on (it goes just before it), or null for the end of the box.
  const chipAt = (point, skill) => {
    const hit = document.elementsFromPoint(point.x - window.scrollX, point.y - window.scrollY)
      .map((el) => el.closest?.('[data-skill]')).find((el) => el && el.dataset.skill !== skill);
    return hit ? hit.dataset.skill : null;
  };

  const chip = (skill, zone) => (
    <motion.button
      key={skill}
      data-skill={skill}
      type="button"
      layout="position"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      drag
      dragSnapToOrigin
      dragElastic={1}
      dragMomentum={false}
      whileDrag={{ scale: 1.08, zIndex: 50, boxShadow: '0 8px 24px rgba(0,0,0,0.18)' }}
      onDragStart={() => { dragged.current = true; }}
      onDrag={(_, info) => setHover(zoneAt(info.point))}
      onDragEnd={(_, info) => {
        const target = zoneAt(info.point);
        setHover(null);
        if (!target) return;
        const next = placeSkill(state, skill, target, chipAt(info.point, skill));
        if (next === state) return;
        setState(next);
        setAnnounce(target === zone ? `${skill} moved` : target === 'keep' ? `${skill} moved to skills you want jobs in` : `${skill} moved to past skills`);
      }}
      onClick={() => {
        // A drag also ends in a click; only a real tap moves the chip.
        if (dragged.current) { dragged.current = false; return; }
        move(skill);
      }}
      aria-label={zone === 'keep' ? `${skill}: you want jobs in this. Press to move to past skills.` : `${skill}: past skill. Press to move to skills you want jobs in.`}
      className={`relative inline-flex items-center gap-1.5 min-h-[36px] pl-2 pr-3 py-1.5 rounded-full text-[13px] font-medium border cursor-grab active:cursor-grabbing select-none touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 ${
        zone === 'keep'
          ? dark ? 'bg-forest/20 text-sage border-forest/30' : 'bg-sage-light/40 text-forest border-forest/15'
          : dark ? 'bg-dk-surface-2 text-dk-text-secondary border-dk-border' : 'bg-cream-dark/50 text-charcoal-light border-cream-dark'
      }`}
    >
      <GripVertical size={13} className="opacity-50 shrink-0" aria-hidden="true" />
      {skill}
      {zone === 'keep' ? <ArrowDown size={13} className="opacity-50 shrink-0" aria-hidden="true" /> : <ArrowUp size={13} className="opacity-50 shrink-0" aria-hidden="true" />}
    </motion.button>
  );

  const zoneCls = (name) => {
    const active = hover === name;
    const base = 'rounded-2xl border-2 border-dashed p-3 sm:p-3.5 min-h-[76px] sm:min-h-[88px] transition-colors';
    if (name === 'keep') {
      return `${base} ${active ? 'border-forest bg-forest/10' : dark ? 'border-forest/30 bg-forest/[0.04]' : 'border-forest/20 bg-sage-light/10'}`;
    }
    return `${base} ${active ? 'border-amber bg-amber/10' : dark ? 'border-dk-border' : 'border-cream-medium'}`;
  };

  return (
    <div>
      {intro && (
        <>
          <p className={`sm:hidden text-[13px] text-center mb-3 ${muted}`}>
            Tap a skill to move it between the boxes. Only the top box is used for matching.
          </p>
          <p className={`hidden sm:block text-sm text-center mb-5 ${muted}`}>
            Changed direction? Drag skills from earlier work into <span className="font-semibold">Past skills</span> (or tap them).
            Drag within a box to put your strongest skills first. We match you to jobs using only the top box.
          </p>
        </>
      )}

      {/* Your skills */}
      <div ref={zones.keep} className={zoneCls('keep')} role="group" aria-label="Skills I want jobs in">
        <p className={`text-[11px] font-semibold uppercase tracking-wider mb-2.5 flex items-center gap-1.5 ${dark ? 'text-emerald-400' : 'text-forest-glow'}`}>
          <Target size={12} /> Skills I want jobs in · {state.keep.length}
        </p>
        <div className="flex flex-wrap gap-2">
          <AnimatePresence initial={false}>{state.keep.map((s) => chip(s, 'keep'))}</AnimatePresence>
          {!state.keep.length && (
            <p className={`text-[13px] italic ${muted}`}>
              {state.drop.length ? 'Drag the skills you want jobs in here.' : "No skills yet. Add the ones you want jobs in so we can match you."}
            </p>
          )}
        </div>

        <form onSubmit={add} className="mt-3 flex gap-2">
          <input
            value={draft}
            onChange={(e) => { setDraft(e.target.value); setAddError(''); }}
            maxLength={MAX_SKILL_LENGTH + 10}
            placeholder="Add a skill (e.g. React)"
            aria-label="Add a skill"
            className={`flex-1 min-w-0 h-10 px-3.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-forest/20 focus:border-forest/40 ${
              dark ? 'bg-dk-surface-2 border-dk-border text-dk-text placeholder:text-dk-text-muted' : 'bg-white border-cream-dark text-charcoal placeholder:text-charcoal-muted'
            }`}
          />
          <button type="submit" disabled={!draft.trim()}
            className="h-10 px-3.5 rounded-xl text-sm font-semibold flex items-center gap-1 gradient-forest text-white disabled:opacity-40">
            <Plus size={15} /> Add
          </button>
        </form>
        {suggestions.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Suggested skills">
            <span className={`text-[12px] ${muted}`}>Pick:</span>
            {suggestions.map((name) => (
              <button key={name} type="button" onClick={() => addName(name)}
                className={`min-h-[32px] px-3 rounded-full text-[13px] font-medium border inline-flex items-center gap-1 ${
                  dark ? 'border-forest/40 text-sage hover:bg-forest/20' : 'border-forest/25 text-forest hover:bg-forest/5'
                }`}>
                <Plus size={12} aria-hidden="true" /> {name}
              </button>
            ))}
          </div>
        )}
        {draft.trim() && !suggestions.some((s) => s.toLowerCase() === draft.trim().toLowerCase()) && (
          <p className={`text-[12px] mt-1.5 ${muted}`}>Not in the list? Tap Add to use &quot;{draft.trim()}&quot; as it is.</p>
        )}
        {addError && <p className="text-rose text-xs mt-1.5">{addError}</p>}
      </div>

      {/* Not my skills */}
      <div ref={zones.drop} className={`${zoneCls('drop')} mt-3`} role="group" aria-label="Past skills">
        <p className={`text-[11px] font-semibold uppercase tracking-wider mb-2.5 flex items-center gap-1.5 ${muted}`}>
          <History size={12} /> Past skills · {state.drop.length} <span className="hidden sm:inline normal-case tracking-normal font-normal">(on your profile, not used for matching)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <AnimatePresence initial={false}>{state.drop.map((s) => chip(s, 'drop'))}</AnimatePresence>
          {!state.drop.length && <p className={`text-[13px] italic ${muted}`}>Drag skills from earlier work here.</p>}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{announce}</p>

      {error && <p className="text-rose text-sm text-center mt-4">{error}</p>}

      <div className={`mt-4 sm:mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3 ${
        stickyActions ? `max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-4 max-sm:px-4 max-sm:pt-3 max-sm:pb-[max(12px,env(safe-area-inset-bottom))] max-sm:backdrop-blur-xl ${dark ? 'max-sm:bg-dk-bg/85' : 'max-sm:bg-cream/85'}` : ''
      }`}>
        <button type="button" onClick={onSkip} disabled={saving}
          className={`min-h-[44px] text-sm font-medium ${muted} hover:underline disabled:opacity-50`}>
          {skipLabel}
        </button>
        <button type="button" onClick={() => onSave({ skills: state.keep, pastSkills: state.drop })} disabled={saving}
          className="w-full sm:w-auto px-8 h-12 rounded-full font-bold flex items-center justify-center gap-2 gradient-forest text-white shadow-lg hover:shadow-xl disabled:opacity-60">
          {saving ? 'Saving…' : saveLabel(state.keep.length)}
        </button>
      </div>
    </div>
  );
}
