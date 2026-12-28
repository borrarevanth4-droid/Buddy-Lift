import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// .tap-target adds an invisible, larger tap area (position: absolute) around a small button. Without
// relative/absolute/fixed on the same element, that area stretches over the nearest positioned
// parent: a whole feed card once sent every tap to LinkedIn.
const files = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(jsx?|tsx?)$/.test(f) ? [p] : [];
});

describe('tap areas', () => {
  it('every tap-target is positioned itself', () => {
    const bad = [];
    for (const file of files('src')) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/\btap-target\b/.test(line) && !/\b(relative|absolute|fixed|sticky)\b/.test(line) && !line.includes('.tap-target')) {
          bad.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(bad).toEqual([]);
  });
});
