import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRequestFile } from '../src/requests.js';
import { buildSlides } from '../src/slides.js';
import { isWorshipDeck, worshipSection } from '../src/worship.js';

const NOV29 = `# format: sunday-requests 1
# service: 2026-11-29
# theme: Worship Scripture
# title: Worship scripture – Tyler Moffett - Luke 1
# series: Stand Alone
# translation: ESV

Cue: Moment: Call to Worship
Slide 1: Psalm 77:11-15
Cue: Song: Cornerstone
Slide 2: Philippians 3:7-11
Cue: Song: O Come All Ye Faithful (His Name Shall Be)
Slide 3: Isaiah 9:6-7
Slide 4: Philippians 2:9-11
`;

test('a worship deck is known by its title', () => {
  assert.ok(isWorshipDeck({ title: 'Worship scripture – Tyler Moffett - Luke 1' }));
  assert.ok(isWorshipDeck({ title: 'WORSHIP SCRIPTURE - x' }));
  assert.ok(!isWorshipDeck({ title: 'TA- Acts 27 (When Trials Come)' }));
  assert.ok(!isWorshipDeck(undefined));
});

test('song and moment cues', () => {
  assert.deepEqual(worshipSection('Song: Cornerstone'), { kind: 'song', name: 'Cornerstone' });
  assert.deepEqual(worshipSection('Moment: Call to Worship'), { kind: 'moment', name: 'Call to Worship' });
  assert.equal(worshipSection('Show Truman Show poster'), null);
});

test('worship passages carry the song or moment they fall under', () => {
  const slides = buildSlides(parseRequestFile(NOV29)).filter(s => s.kind !== 'nameplate');
  assert.equal(slides.length, 4);
  assert.deepEqual(slides.map(s => s.section?.name), ['Call to Worship', 'Cornerstone',
    'O Come All Ye Faithful (His Name Shall Be)', 'O Come All Ye Faithful (His Name Shall Be)']);
  assert.deepEqual(slides.map(s => s.section?.kind), ['moment', 'song', 'song', 'song']);
  assert.equal(slides[2].section, slides[3].section);
});

test('sermon decks have no sections', () => {
  const p = parseRequestFile(NOV29.replace('Worship scripture – ', 'TA- '));
  assert.ok(buildSlides(p).every(s => !s.section));
});

// --- Worship Scripture theme -------------------------------------------------

import { readFileSync } from 'node:fs';
import { parseTheme, resolveLayouts } from '../src/theme.js';
import { layoutSlides } from '../src/slides.js';
import { buildPresentation } from '../src/propresenter.js';
import { slideBoxes, dividerBounds as divider } from '../src/worship-layout.js';
import { wrapLines, textArea } from '../src/layout.js';
import worshipLayouts from '../src/themes/worship-scripture/layouts.js';

const themeBytes = new Uint8Array(readFileSync(new URL('../src/themes/worship-scripture/Theme.bin', import.meta.url)));
const layouts = () => resolveLayouts({ name: 'Worship Scripture', layouts: worshipLayouts }, parseTheme(themeBytes));
// Every character half an em wide; Times' line height (about 1.15 em)
const measure = (s, style) => s.length * style.size * 0.5 + (style.letterSpacing || 0) * s.length;
const metricsFor = style => ({ ascent: 0.891 * style.size, descent: 0.216 * style.size, lineGap: 0.042 * style.size });

// n sentences of 10 words each
const sentences = n => Array.from({ length: n }, (_, i) => `Word${i} aa bb cc dd ee ff gg hh end.`).join(' ');
const passage = (kind, text) => ({
  id: 'x', kind: 'scripture', layout: 'scripture', group: 'g', text, source: text, reference: 'Psalm 34:1-9',
  ref: { bookId: 19, chapter: 34, verse: 1, oneSlide: true, translation: 'ESV', label: 'Psalm 34:1-9' },
  cues: [], checks: [], edited: false, section: { id: 'w1', kind, name: kind === 'song' ? 'Cornerstone' : 'Call to Worship' },
});
const fit = (kind, n) => layoutSlides([passage(kind, sentences(n))], layouts(), measure, metricsFor)[0];

test('the theme blanks the deck’s sample verses', () => {
  const text = new TextDecoder().decode(themeBytes);
  assert.ok(!/LORD|soul/.test(text));
});

test('a song passage: one column, then two, then taller, then flagged', () => {
  const one = fit('song', 4);
  assert.equal(one.layout, 'scripture');
  const two = fit('song', 22);
  assert.equal(two.layout, 'song2');
  assert.ok(!two.boxHeight && !two.overflow);
  assert.ok(two.text.endsWith('end.') && two.text2.startsWith('Word'), 'splits at a sentence end');
  assert.ok(two.text.length >= two.text2.length);
  const taller = fit('song', 27);
  assert.equal(taller.layout, 'song2');
  assert.equal(taller.boxHeight, 1676);
  assert.ok(!taller.overflow);
  const flagged = fit('song', 40);
  assert.ok(flagged.overflow);
});

test('a long moment passage carries on to more slides, each filled to the bottom', () => {
  const short = fit('moment', 3);
  assert.equal(short.layout, 'moment');
  assert.ok(!short.boxHeight);
  const L = layouts();
  const text = sentences(30);
  const slides = layoutSlides([{ ...passage('moment', text), cues: ['Moment: Call to Worship'] }], L, measure, metricsFor);
  assert.ok(slides.length > 1);
  const el = L.moment.text;
  const max = Math.floor((el.bounds.h + 0.5) / ((0.891 + 0.216 + 0.042) * el.style.size * el.style.lineMultiple + el.style.leading));
  const lines = t => wrapLines(t, textArea(el).w, measure, el.style).length;
  slides.forEach((s, i) => {
    assert.equal(s.layout, 'moment');
    assert.ok(!s.boxHeight && !s.overflow);
    if (i < slides.length - 1) assert.equal(lines(s.text), max, 'full slide');
    assert.equal(s.parts, slides.length);
  });
  // Nothing lost or reordered
  assert.equal(slides.map(s => s.text).join(' '), text);
  assert.deepEqual(slides.map(s => s.cues.length), [1, ...Array(slides.length - 1).fill(0)]);
  assert.equal(new Set(slides.map(s => s.id)).size, slides.length);
});

test('worship passages are one block: no poetry lines', () => {
  const s = layoutSlides([passage('song', 'The LORD is my shepherd; I shall not want.\nHe makes me lie down.')], layouts(), measure, metricsFor)[0];
  assert.ok(!s.text.includes('\n'));
  const poetry = layoutSlides([{ ...passage('song', 'The LORD is my shepherd; I shall not want. He makes me lie down in green pastures.'), format: 'poetry' }], layouts(), measure, metricsFor)[0];
  assert.ok(poetry.text.includes('\n'));
});

test('the right half mirrors the left, and a long reference widens about its center', () => {
  const L = layouts();
  const slide = { ...fit('song', 22), reference: 'Lamentations 3:21-26 and more' };
  const boxes = slideBoxes(slide, L.song2, measure);
  const byName = n => boxes.find(b => b.element.name === n);
  assert.equal(byName('Bible Text Right 1').field, 'text');
  assert.equal(byName('Bible Text Right 2').field, 'text2');
  assert.ok(byName('Bible Text Right 2').mirror);
  const left = byName('Reference Left');
  const center = b => b.bounds.x + b.bounds.w / 2;
  assert.ok(left.el.bounds.w >= left.element.bounds.w);
  assert.ok(Math.abs(center(left.el) - center(left.element)) < 0.01);
  assert.ok(left.el.bounds.x + left.el.bounds.w <= 1920 - 48 + 0.01, 'stays in its half');
});

test('export fills both halves, names groups after the song, and clears unused boxes', () => {
  const L = layouts();
  const a = { ...fit('song', 4), id: 'a', text: 'Alphaword text here.' };
  a.source = a.text;
  const b = { ...a, id: 'b', section: { id: 'w2', kind: 'moment', name: 'Call to Worship' }, layout: 'moment', text: 'Betaword text.' };
  const point = { id: 'p', kind: 'text', layout: 'point', group: 'p', text: 'Gammaword', reference: '', cues: [], checks: [] };
  const pro = new TextDecoder('utf-8', { fatal: false }).decode(buildPresentation('t', [a, b, point], L, { w: 3840, h: 2160 }, { measure }));
  assert.equal(pro.split('Alphaword').length - 1, 2, 'left and right');
  assert.equal(pro.split('Betaword').length - 1, 1);
  assert.ok(pro.includes('Cornerstone') && pro.includes('Call to Worship'));
  assert.ok(!pro.includes('Verse text') && !/Reference}/.test(pro), 'no template sample text');
});

test('the right half stays linked to the left half in ProPresenter', () => {
  const L = layouts();
  const s = { ...fit('song', 22), id: 's' };
  const pro = new TextDecoder('latin1').decode(buildPresentation('t', [s, { ...s, id: 't' }], L, { w: 3840, h: 2160 }, { measure }));
  const UUID = /[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/g;
  const all = pro.match(UUID);
  // The template's own UUIDs are all replaced
  for (const old of ['81893892-0B68-41B4-8075-C299945055AC', '9A299E41-3136-4CE6-BB1E-FD926D5A0AA5', '8A5A4172-E9D0-4174-8C83-D897C5332FBE']) assert.ok(!pro.includes(old));
  // Each right box's link (the left box's UUID, then its name) names a UUID
  // that's also in the slide as the left box's own, not a stray one
  const links = [...pro.matchAll(/([0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12})[\s\S]{1,4}(Bible Text Left|Bible Text Center Left|Reference)J/g)];
  assert.equal(links.length, 6, 'three links on each of two slides');
  for (const [, uuid] of links) assert.ok(all.filter(u => u === uuid).length >= 2, `link to ${uuid} has a target`);
});

test('the divider runs two lines in from the top and the end of the text', () => {
  const L = layouts();
  const { dividerBounds } = { dividerBounds: divider };
  const pitch = (0.891 + 0.216 + 0.042) * L.song2.text.style.size * L.song2.text.style.lineMultiple;
  const at = n => {
    const words = Array.from({ length: 400 }, (_, i) => `w${i}`).join(' ');
    // Cut the text to exactly n lines in each column
    const el = L.song2.text;
    const lines = wrapLines(words, textArea(el).w, measure, el.style).slice(0, n).map(l => l.tokens.map(t => t.word).join(' ')).join(' ');
    return dividerBounds({ kind: 'scripture', layout: 'song2', text: lines, text2: lines }, L.song2, measure, metricsFor);
  };
  const [pipeLeft, pipeRight] = [...L.song2.dividers.keys()];
  // 16 lines: the template's own divider
  const sixteen = at(16).get(pipeLeft);
  assert.ok(Math.abs(sixteen.y - pipeLeft.bounds.y) < 0.01);
  assert.ok(Math.abs(sixteen.h - pipeLeft.bounds.h) < 0.01);
  // Each line more or less moves the bottom by one line; the top stays
  const twelve = at(12).get(pipeLeft);
  assert.ok(Math.abs(twelve.y - pipeLeft.bounds.y) < 0.01);
  assert.ok(Math.abs(sixteen.h - twelve.h - 4 * pitch) < 0.01);
  // The right half's divider matches the left's
  assert.ok(Math.abs(at(12).get(pipeRight).h - twelve.h) < 0.01);
});
