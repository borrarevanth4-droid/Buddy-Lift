import { describe, it, expect } from 'vitest';
import { mergeResumeName } from '../../src/utils/resumeName.js';

describe('resume name into the onboarding form (the resume is the only source)', () => {
  it('replaces whatever the form held, all parts together (no "Revanth Revanth")', () => {
    expect(mergeResumeName({ firstName: 'Revanth', lastName: 'Revanth' }, 'Borra Revanth'))
      .toEqual({ firstName: 'Borra', middleName: '', lastName: 'Revanth' });
  });
  it('first, middle and last from a three-part name', () => {
    expect(mergeResumeName({}, 'Borra Venkata Revanth'))
      .toEqual({ firstName: 'Borra', middleName: 'Venkata', lastName: 'Revanth' });
  });
  it('a one-word resume name fills only the first name', () => {
    expect(mergeResumeName({ firstName: 'Ravi', lastName: 'Kumar' }, 'Revanth'))
      .toEqual({ firstName: 'Revanth', middleName: '', lastName: '' });
  });
  it('no name on the resume leaves the form for the member to type', () => {
    expect(mergeResumeName({}, '')).toEqual({ firstName: '', middleName: '', lastName: '' });
    expect(mergeResumeName({ firstName: 'Ravi', lastName: 'Kumar' }, '  ')).toEqual({ firstName: 'Ravi', middleName: '', lastName: 'Kumar' });
  });
});
