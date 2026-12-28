import { describe, it, expect } from 'vitest';
import { installNavHistory, canGoBack } from '../../src/utils/navHistory.js';

/** A tiny browser history: a list of entries and a position, like the real one. */
function fakeHistory(initialState = null) {
  const h = {
    entries: [{ state: initialState }], pos: 0,
    get state() { return h.entries[h.pos].state; },
    pushState(state) { h.entries = h.entries.slice(0, h.pos + 1); h.entries.push({ state }); h.pos += 1; },
    replaceState(state) { h.entries[h.pos] = { state }; },
    back() { if (h.pos > 0) h.pos -= 1; },
    forward() { if (h.pos < h.entries.length - 1) h.pos += 1; },
  };
  return h;
}

describe('in-app back', () => {
  it('a freshly opened page has nothing to go back to', () => {
    const h = fakeHistory();
    installNavHistory(h);
    h.replaceState({ __NA: true }); // the router sets up the first entry
    expect(canGoBack(h)).toBe(false);
  });

  it('counts pages opened inside the app, and back / forward keep the right depth', () => {
    const h = fakeHistory();
    installNavHistory(h);
    h.pushState({ __NA: true }, '', '/activity');
    h.pushState({ __NA: true }, '', '/manage');
    expect(h.state.blIdx).toBe(2);
    h.back();
    expect(canGoBack(h)).toBe(true);
    h.back();
    expect(canGoBack(h)).toBe(false);
    h.forward();
    expect(h.state.blIdx).toBe(1);
  });

  it('redirects and #tab changes replace the entry and keep its depth, even with an empty state', () => {
    const h = fakeHistory();
    installNavHistory(h);
    h.pushState({ __NA: true }, '', '/admin');
    h.replaceState(null, '', '#workflow');
    expect(h.state).toEqual({ blIdx: 1 });
    expect(canGoBack(h)).toBe(true);
  });

  it('keeps the router state and pop-up markers on the entry', () => {
    const h = fakeHistory();
    installNavHistory(h);
    h.pushState({ __NA: true, tree: 'x' }, '', '/feed');
    h.pushState({ ...h.state, blPopup: 'm1' }, '');
    expect(h.state).toEqual({ __NA: true, tree: 'x', blPopup: 'm1', blIdx: 2 });
  });

  it('installs once', () => {
    const h = fakeHistory();
    installNavHistory(h);
    installNavHistory(h);
    h.pushState({});
    expect(h.state.blIdx).toBe(1);
  });
});
