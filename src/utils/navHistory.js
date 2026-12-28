/**
 * How many pages deep in BuddyLift this browser tab is, so the in-app Back button knows whether there
 * is a BuddyLift page to go back to. Each history entry gets a number (blIdx) in its state: a new
 * entry (pushState: a link, a tab, an open pop-up) is one more than the page it came from; replacing
 * an entry (redirects, #tab changes) keeps the number. Back and forward land on entries that already
 * carry theirs, and a reload keeps them. A page opened fresh (typed, a link from outside, the
 * installed app starting) is 0: Back then goes Home instead of leaving the app. Client-safe.
 */
const installed = new WeakSet();

const indexOf = (state) => (state && typeof state === 'object' && Number.isInteger(state.blIdx) ? state.blIdx : 0);

function withIndex(state, idx) {
  if (state == null) return { blIdx: idx };
  if (typeof state !== 'object') return state; // someone else's plain value: leave it
  return { ...state, blIdx: idx };
}

/** Wrap history.pushState / replaceState once so every entry carries its depth. */
export function installNavHistory(history = typeof window === 'undefined' ? null : window.history) {
  if (!history || installed.has(history)) return;
  installed.add(history);
  const push = history.pushState;
  const replace = history.replaceState;
  history.pushState = function pushState(state, unused, url) {
    return push.call(this, withIndex(state, indexOf(history.state) + 1), unused, url);
  };
  history.replaceState = function replaceState(state, unused, url) {
    return replace.call(this, withIndex(state, indexOf(history.state)), unused, url);
  };
}

/** True when the page before this one in the tab is a BuddyLift page. */
export function canGoBack(history = typeof window === 'undefined' ? null : window.history) {
  return Boolean(history) && indexOf(history.state) > 0;
}
