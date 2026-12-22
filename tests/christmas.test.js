import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTheme, resolveLayouts } from '../src/theme.js';
import { linePitch, baselineOffset } from '../src/layout.js';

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

test('Christmas line spacing counts Crimson’s line gap, as ProPresenter does', async () => {
  const { linePitch, maxLinesFor } = await import('../src/layout.js');
  const roman = { ascent: 742 / 1024, descent: 282 / 1024, lineGap: 256 / 1024 };
  const semibold = { ascent: 1049 / 1024, descent: 243 / 1024, lineGap: 92 / 1024 };
  const em = (m, size) => ({ ascent: m.ascent * size, descent: m.descent * size, lineGap: m.lineGap * size });
  const L = resolveLayouts({ ...config, layouts: { ...config.layouts, point: { slide: 'Advent 26 Point', textBounds: { y: 1397, h: 657 } } } }, parseTheme(bytes));
  // Measured in ProPresenter: verse lines 135px apart, point lines 162px
  assert.equal(Math.round(linePitch(L.scripture.text.style, em(roman, 100))), 135);
  assert.equal(Math.round(linePitch(L.point.text.style, em(semibold, 120))), 162);
  // Three lines of scripture, four of a point
  assert.equal(maxLinesFor(L.scripture.text, em(roman, 100)), 3);
  assert.equal(maxLinesFor(L.point.text, em(semibold, 120)), 4);
  assert.equal(L.point.text.bounds.y, 1397);
  assert.ok(L.point.slide.elements.includes(L.point.text));
});

test('the Christmas reference is centered in its gold tab, as ProPresenter sets it', () => {
  // The box as Kirk's ProPresenter theme has it (slide E of the 2026-12-22 check)
  const spec = { ...config.layouts.scripture, referenceBounds: { y: 1291.0815635364847, h: 198.94241854820598 } };
  const L = resolveLayouts({ ...config, layouts: { scripture: spec } }, parseTheme(bytes));
  const { bounds, style } = L.scripture.reference;
  const metrics = { ascent: (742 / 1024) * 120, descent: (282 / 1024) * 120, lineGap: (256 / 1024) * 120 };
  const baseline = b => b.y + (b.h - linePitch(style, metrics)) / 2 + baselineOffset(style, metrics);
  // The deck's box, measured in ProPresenter: baseline about 1451 on the slide
  assert.ok(Math.abs(baseline({ y: 1331.6, h: 158.4 }) - 1451) < 4);
  assert.ok(Math.abs(baseline(bounds) - (1451 - 20)) < 4);
  assert.ok(L.scripture.slide.elements.includes(L.scripture.reference));
});
