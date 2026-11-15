import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTheme, resolveLayouts } from '../src/theme.js';
import { layoutSlides } from '../src/slides.js';
import { buildPresentation } from '../src/propresenter.js';
import { decode } from '../src/protobuf.js';

const bytes = new Uint8Array(readFileSync(new URL('../src/themes/sunday-generic/Theme.bin', import.meta.url)));
// The theme config imports Theme.bin through Vite (?url), so tests repeat its layouts
const config = {
  name: 'Sunday Generic',
  layouts: {
    scripture: { slide: 'Generic Scripture 2024', text: 'Bible Text', reference: 'Bible Reference' },
    point: { slide: 'Generic One Line 2024', text: 'Bible Text' },
    point2: { slide: 'Generic Two Line 2024', text: 'Bible Text' },
    point3: { slide: 'Generic Three Line 2024', text: 'Bible Text' },
    point4: { slide: 'Generic Four Line 2024', text: 'Bible Text' },
    nameplate: { slide: 'Generic Nameplate 2024', text: 'Name', reference: 'Title' },
  },
};

test('every Sunday Generic template is 4K, the 1080 ones scaled 2x', () => {
  const theme = parseTheme(bytes);
  for (const s of Object.values(theme.slides)) assert.deepEqual(s.size, { w: 3840, h: 2160 }, s.name);
  const L = resolveLayouts(config, theme);
  // One Line: 58pt at 1080 is 116 at 4K; the box doubles too
  assert.equal(L.point.text.style.size, 116);
  assert.equal(Math.round(L.point.text.bounds.w), 3360);
  assert.equal(Math.round(L.point.text.bounds.y), 1434);
  assert.equal(L.point.text.style.leading, 14);
  assert.equal(L.point4.text.style.size, 108);
  // Nameplate: 90 and 38pt, letter spacing 3 -> 180, 76, 6
  assert.equal(L.nameplate.text.style.size, 180);
  assert.equal(L.nameplate.reference.style.size, 76);
  assert.equal(L.nameplate.reference.style.letterSpacing, 6);
  assert.equal(L.nameplate.reference.style.caps, true);
  // Bold switch: the reference and the name are bold, the verse text regular
  assert.equal(L.scripture.reference.style.bold, true);
  assert.equal(L.nameplate.text.style.bold, true);
  assert.equal(L.scripture.text.style.bold, false);
  assert.equal(L.point.text.style.bold, false);
  // Front to back: reference text, white tab, verse text, dark bar
  const order = L.scripture.slide.elements.map(e => (e.name || (e.color?.[0] > 200 ? 'tab' : 'bar')));
  assert.deepEqual(order, ['Bible Reference', 'tab', 'Bible Text', 'bar']);
  // Scripture was already 4K: unchanged
  assert.equal(L.scripture.text.style.size, 96);
  assert.equal(L.scripture.reference.style.size, 108);
  // The point's dark bar is the same as the scripture bar
  const bar = s => s.slide.elements.find(e => !e.rtf && e.bounds.w > 3000).bounds;
  assert.deepEqual(bar(L.point), bar(L.scripture));
});

test('a point uses the One, Two, Three or Four Line template by its line count', () => {
  const L = resolveLayouts(config, parseTheme(bytes));
  const measure = (s, style) => s.length * style.size * 0.5; // 0.5em per character
  const point = text => ({ id: text, kind: 'point', layout: 'point', text, source: text, cues: [], checks: [] });
  const words = n => Array.from({ length: n }, (_, i) => `word${String(i).padStart(2, '0')}`).join(' ');
  // One Line holds about 3360 / 58 = 57 characters a line
  const [one, two, three, four, five] = layoutSlides([words(4), words(12), words(20), words(26), words(40)].map(point), L, measure, () => ({}));
  assert.equal(one.layout, 'point');
  assert.equal(two.layout, 'point2');
  assert.equal(three.layout, 'point3');
  assert.equal(four.layout, 'point4');
  assert.equal(four.text.split('\n').length <= 4, true);
  assert.equal(five.layout, 'point4');
  assert.equal(five.overflow, true);
});

test('exports Sunday Generic slides with the theme’s own boxes at 4K', () => {
  const L = resolveLayouts(config, parseTheme(bytes));
  const slides = [
    { id: 'n', kind: 'nameplate', layout: 'nameplate', text: 'Tyler Moffett', reference: 'Sermon title', cues: [], checks: [] },
    { id: 'a', kind: 'point', layout: 'point2', text: 'Difficult people are\nuntrustworthy people', reference: '', cues: [], checks: [] },
    { id: 'b', kind: 'scripture', layout: 'scripture', text: 'You know that I have served your father with all my strength,', reference: 'Genesis 31:6', ref: null, cues: [], checks: [] },
  ];
  const out = buildPresentation('20261129 - Sunday - Moffett', slides, L, { w: 3840, h: 2160 });
  assert.equal(decode(out).filter(f => f.field === 13).length, 3);
  const text = new TextDecoder().decode(out);
  for (const s of ['Tyler Moffett', 'untrustworthy people', 'Genesis 31:6', '\\fs232']) assert.ok(text.includes(s), s);
  for (const s of ['Two line point at 58', 'Davy Flowers', 'Apostles']) assert.ok(!text.includes(s), s);
});
