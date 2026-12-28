import { afterEach, describe, expect, it, vi } from 'vitest';
import { askJson, intOrNull, parseJsonAnswer, strList } from '@/lib/ai';
import { fillBlanks, mergeDetails } from '@/lib/aiExtract';
import { cityOf, yearsBand } from '@/lib/events';

describe('AI answers', () => {
  it('reads JSON, also inside code fences or with text around it', () => {
    expect(parseJsonAnswer('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonAnswer('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(parseJsonAnswer('Here you go: {"a":3} done')).toEqual({ a: 3 });
    expect(parseJsonAnswer('not json')).toBeNull();
    expect(parseJsonAnswer('')).toBeNull();
  });
  it('cleans values', () => {
    expect(strList([' React ', 'React', '', 5, 'SQL'])).toEqual(['React', 'SQL']);
    expect(intOrNull('4.6')).toBe(5);
    expect(intOrNull(-1)).toBeNull();
    expect(intOrNull('x')).toBeNull();
  });
});

describe('AI off or failing', () => {
  const env = process.env.GEMINI_API_KEY;
  afterEach(() => {
    process.env.GEMINI_API_KEY = env;
    vi.restoreAllMocks();
  });
  it('returns null without a key, and never calls out', async () => {
    delete process.env.GEMINI_API_KEY;
    const spy = vi.spyOn(globalThis, 'fetch');
    expect(await askJson('hi')).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
  it('returns null when the service answers an error', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 429 }));
    expect(await askJson('hi')).toBeNull();
  });
  it('parses a good answer', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    const body = { candidates: [{ content: { parts: [{ text: '{"title":"Engineer"}' }] } }] };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    expect(await askJson('hi')).toEqual({ title: 'Engineer' });
  });
});

describe('merging AI and rules', () => {
  it('uses the AI value where it found one, the rules otherwise', () => {
    expect(mergeDetails({ fullName: 'A', phoneNumber: '9' }, { fullName: 'B', phoneNumber: '' })).toEqual({ fullName: 'B', phoneNumber: '9' });
    expect(mergeDetails({ fullName: 'A' }, null)).toEqual({ fullName: 'A' });
    expect(fillBlanks({ title: 'T', location: '', skills: [] }, { title: 'X', location: 'Pune', skills: ['Go'] }))
      .toEqual({ title: 'T', location: 'Pune', skills: ['Go'] });
  });
});

describe('workflow event slices', () => {
  it('bands years and tidies cities', () => {
    expect([null, 0, 2, 4, 6, 12].map(yearsBand)).toEqual(['unknown', '0-1', '1-3', '3-5', '5-8', '8+']);
    expect(cityOf('hyderabad, telangana, india')).toBe('Hyderabad');
    expect(cityOf('Bangalore')).toBe('Bengaluru');
    expect(cityOf('Remote (India)')).toBe('Remote');
    expect(cityOf('')).toBe('Unknown');
  });
});
