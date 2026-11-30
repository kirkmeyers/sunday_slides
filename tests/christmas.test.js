import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTheme, resolveLayouts } from '../src/theme.js';

const bytes = new Uint8Array(readFileSync(new URL('../src/themes/christmas/Theme.bin', import.meta.url)));
// The theme config imports Theme.bin through Vite (?url), so tests repeat its layouts
const config = {
  name: 'Christmas',
  layouts: {
    scripture: { slide: 'Advent 26 Scripture', text: 1, reference: 0 },
    point: { slide: 'Advent 26 Point' },
    nameplate: { slide: 'Advent 26 Nameplate', text: 'Name', reference: 'Title' },
  },
};

test('Christmas picks its unnamed boxes by order, reference first', () => {
  const L = resolveLayouts(config, parseTheme(bytes));
  // Reference: bold Crimson Roman in the gold tab, above the verse text
  assert.equal(L.scripture.reference.style.size, 120);
  assert.equal(L.scripture.reference.style.bold, true);
  assert.equal(L.scripture.text.style.size, 100);
  assert.ok(L.scripture.reference.bounds.y < L.scripture.text.bounds.y);
  assert.equal(L.point.text.style.font, 'Crimson-Semibold');
  assert.equal(L.nameplate.text.style.font, 'NewIconSerif-Regular');
  assert.equal(L.nameplate.reference.style.caps, true);
});

test('each Christmas slide carries its full-frame series art', () => {
  const theme = parseTheme(bytes);
  const art = Object.values(theme.slides).map(s => s.elements.find(e => e.image));
  assert.deepEqual(art.map(e => e.image), ['2026_CMAS_NP.png', '2026_CMAS_Points.png', '2026_CMAS_L3.png']);
  for (const e of art) assert.deepEqual([Math.round(e.bounds.w), Math.round(e.bounds.h)], [3840, 2160]);
});
