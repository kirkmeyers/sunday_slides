import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTheme, resolveLayouts } from '../src/theme.js';
import { buildPresentation } from '../src/propresenter.js';
import { nameplateFit, rtfSampleText, OPERATOR_BUILD } from '../src/nameplate.js';

const theme = id => parseTheme(new Uint8Array(readFileSync(new URL(`../src/themes/${id}/Theme.bin`, import.meta.url))));
const generic = resolveLayouts({ name: 'Sunday Generic', layouts: { nameplate: { slide: 'Generic Nameplate 2024', text: 'Name', reference: 'Title' } } }, theme('sunday-generic')).nameplate;
const christmas = resolveLayouts({ name: 'Christmas', layouts: { nameplate: { slide: 'Advent 26 Nameplate', text: 'Name', reference: 'Title', moveY: 86, textMoveY: 77.5 } } }, theme('christmas')).nameplate;
// Stand-in widths: 0.5 em per character
const measure = (s, style) => s.length * style.size * 0.5 + (style.letterSpacing || 0) * s.length;
const nameplate = (text, reference) => ({ id: 'n', kind: 'nameplate', layout: 'nameplate', text, reference, cues: [], checks: [] });

test('nameplate name and title boxes are widened about their centers', () => {
  for (const L of [generic, christmas]) {
    for (const el of [L.text, L.reference]) {
      const center = el.original.bounds.x + el.original.bounds.w / 2;
      assert.ok(el.bounds.w > el.original.bounds.w);
      assert.ok(Math.abs(el.bounds.x + el.bounds.w / 2 - center) < 0.01);
      assert.ok(el.bounds.x >= 0 && el.bounds.x + el.bounds.w <= 3840);
    }
  }
  assert.equal(rtfSampleText(generic.text.original.rtf), 'Davy Flowers');
});

test('a plain nameplate box fits the template sample exactly, and grows and shrinks around other text', () => {
  const sample = nameplateFit(nameplate('Davy Flowers', 'Worship Leader'), generic, measure);
  assert.ok(Math.abs(sample.shapeBounds.w - sample.shape.bounds.w) < 0.01);
  const long = nameplateFit(nameplate('Caitlin Sterlacci', 'Executive Director of Communications'), generic, measure);
  const short = nameplateFit(nameplate('Wes Butler', 'Care Director'), generic, measure);
  assert.ok(long.shapeBounds.w > sample.shapeBounds.w);
  assert.ok(short.shapeBounds.w < sample.shapeBounds.w);
  const center = b => b.x + b.w / 2;
  assert.ok(Math.abs(center(long.shapeBounds) - center(sample.shape.bounds)) < 0.01);
  assert.equal(long.tooWide, undefined);
});

test('fixed nameplate art flags a title too wide for it', () => {
  assert.equal(nameplateFit(nameplate('Timothy Ateek', 'Elder, Lead Pastor'), christmas, measure).tooWide, false);
  assert.equal(nameplateFit(nameplate('Lois Wilkie', 'Executive Assistant to Timothy Ateek and David Penuel'), christmas, measure).tooWide, true);
});

test('export writes the widened boxes, the resized shape, and an operator note when the art is too small', () => {
  const size = { w: 3840, h: 2160 };
  const text = bytes => new TextDecoder().decode(bytes);
  const long = nameplate('Caitlin Sterlacci', 'Executive Director of Communications');
  const fit = nameplateFit(long, generic, measure);
  const out = buildPresentation('x', [long], { nameplate: generic }, size, { measure });
  // The shape's new width is written as a double
  const width = new Uint8Array(new Float64Array([fit.shapeBounds.w]).buffer);
  assert.ok(Buffer.from(out).includes(Buffer.from(width)));
  assert.ok(!text(out).includes('OPERATOR BUILD'));
  const tooWide = buildPresentation('x', [nameplate('Lois Wilkie', 'Executive Assistant to Timothy Ateek and David Penuel')], { nameplate: christmas }, size, { measure });
  assert.ok(text(tooWide).includes('OPERATOR BUILD'));
  assert.ok(text(tooWide).includes(OPERATOR_BUILD.slice(0, 30)));
});

test('Christmas nameplate art and text move down as set in ProPresenter, and the export keeps it', () => {
  const art = christmas.slide.elements.find(e => e.image);
  assert.equal(art.bounds.y, 86);
  assert.equal(christmas.text.bounds.y, 1610.8 + 77.5);
  assert.equal(christmas.reference.bounds.y, 1783.2 + 77.5);
  const out = buildPresentation('x', [nameplate('Timothy Ateek', 'Elder, Lead Pastor')], { nameplate: christmas }, { w: 3840, h: 2160 }, { measure });
  for (const y of [86, 1610.8 + 77.5]) assert.ok(Buffer.from(out).includes(Buffer.from(new Uint8Array(new Float64Array([y]).buffer))), String(y));
});
