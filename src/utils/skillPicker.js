// List logic for components/SkillPicker.jsx: two lists, "keep" (skills the member wants jobs in) and
// "drop" (past skills), never holding the same skill twice (case-insensitive). Kept separate from
// the component so it can be unit tested.

export const MAX_SKILLS = 50; // the profile API keeps at most 50
export const MAX_SKILL_LENGTH = 50;

const key = (s) => String(s).trim().toLowerCase();

const clean = (list, seen) => {
  const out = [];
  for (const raw of list || []) {
    const s = String(raw ?? '').trim().slice(0, MAX_SKILL_LENGTH);
    if (s && !seen.has(key(s))) {
      seen.add(key(s));
      out.push(s);
    }
  }
  return out;
};

/**
 * Starting state: current skills in "keep", past skills in "drop", trimmed and de-duplicated
 * (a skill in both counts as current). Current skills past the limit start in "drop".
 */
export function initialPicker(skills, past = []) {
  const seen = new Set();
  const current = clean(skills, seen);
  const earlier = clean(past, seen);
  return { keep: current.slice(0, MAX_SKILLS), drop: [...current.slice(MAX_SKILLS), ...earlier] };
}

/** Moves a skill to the other list (or to `to` when given). Unknown skills change nothing. */
export function moveSkill(state, skill, to) {
  const from = state.keep.some((s) => key(s) === key(skill)) ? 'keep'
    : state.drop.some((s) => key(s) === key(skill)) ? 'drop' : null;
  if (!from) return state;
  const target = to || (from === 'keep' ? 'drop' : 'keep');
  if (target === from) return state;
  if (target === 'keep' && state.keep.length >= MAX_SKILLS) return state;
  const item = state[from].find((s) => key(s) === key(skill));
  return {
    ...state,
    [from]: state[from].filter((s) => key(s) !== key(skill)),
    [target]: [...state[target], item],
  };
}

/**
 * Adds a typed skill to "keep". A skill already in "drop" moves back to "keep".
 * Returns { state, error } where error is a message to show, or null.
 */
export function addSkill(state, raw) {
  const s = String(raw || '').trim();
  if (!s) return { state, error: null };
  if (s.length > MAX_SKILL_LENGTH) return { state, error: `Keep each skill under ${MAX_SKILL_LENGTH} characters.` };
  if (state.keep.some((k) => key(k) === key(s))) return { state, error: `${s} is already in your skills.` };
  if (state.keep.length >= MAX_SKILLS) return { state, error: `You can add up to ${MAX_SKILLS} skills.` };
  if (state.drop.some((k) => key(k) === key(s))) return { state: moveSkill(state, s, 'keep'), error: null };
  return { state: { ...state, keep: [...state.keep, s] }, error: null };
}

/**
 * Drag and drop: puts a skill in `to` ('keep' or 'drop'), just before `before` (another skill in that
 * list), or at the end. Works within one list (reordering) and across the two. Unknown skills, or a
 * full "keep" list when coming from "drop", change nothing.
 */
export function placeSkill(state, skill, to, before = null) {
  const from = state.keep.some((s) => key(s) === key(skill)) ? 'keep'
    : state.drop.some((s) => key(s) === key(skill)) ? 'drop' : null;
  if (!from || (to !== 'keep' && to !== 'drop')) return state;
  if (from !== to && to === 'keep' && state.keep.length >= MAX_SKILLS) return state;
  if (before && key(before) === key(skill)) return state;
  const item = state[from].find((s) => key(s) === key(skill));
  const next = { ...state, [from]: state[from].filter((s) => key(s) !== key(skill)) };
  const target = from === to ? next[from] : [...state[to]];
  const at = before ? target.findIndex((s) => key(s) === key(before)) : -1;
  next[to] = at < 0 ? [...target, item] : [...target.slice(0, at), item, ...target.slice(at)];
  return next;
}
