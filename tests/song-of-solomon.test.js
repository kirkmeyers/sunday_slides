import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTheme, resolveLayouts } from '../src/theme.js';
import { buildPresentation, fillRtf } from '../src/propresenter.js';
import { presentationSlides } from '../scripts/pro-to-theme.js';
import { slideBoxes, frameBounds, referenceTooWide } from '../src/worship-layout.js';
import { nameplateFit } from '../src/nameplate.js';
import { layoutSlides } from '../src/slides.js';
import { splitPoetry } from '../src/layout.js';
import { stripStudyMarkers, cleanVerseText } from '../src/bible.js';
import { decode, get, getAll, getMessage, asString } from '../src/protobuf.js';

const bytes = new Uint8Array(readFileSync(new URL('../src/themes/song-of-solomon/Theme.bin', import.meta.url)));
const box = 'SOS_GreenBox.png';
const layouts = () => resolveLayouts({
  name: 'Song of Solomon',
  layouts: {
    scripture: { slide: 'Song of Solomon Scripture', text: 'Bible Text', reference: 'Reference', widenReference: true, referencePad: 90, referenceFrame: box },
    point: { slide: 'Song of Solomon Point' },
    nameplate: { slide: 'Song of Solomon Name', text: 'Name', reference: 'Title', artWidth: 1480 },
  },
}, parseTheme(bytes));
// TAY Lennon's caps with letter spacing run about 55px a character at 68pt
const measure = (s, style) => s.length * style.size * 0.72 + s.length * (style.letterSpacing || 0);
const metrics = style => ({ ascent: 0.88 * style.size, descent: 0.32 * style.size, lineGap: 0.171 * style.size });

test('the theme holds all three looks, with no sample scripture', () => {
  const { slides } = parseTheme(bytes);
  assert.equal(Object.keys(slides).length, 7);
  const images = Object.values(slides).flatMap(s => s.elements.map(e => e.image).filter(Boolean));
  assert.deepEqual([...new Set(images)].sort(), ['SOS_GrayBox.png', 'SOS_GreenBox.png', 'SOS_NameplateBox.png', 'SOS_RedBox.png']);
  assert.doesNotMatch(Buffer.from(bytes).toString('latin1'), /Isaac|Canaanite|avtech/);
});

test('the frame widens with a long reference, about the same center', () => {
  const L = layouts().scripture;
  const short = { kind: 'scripture', layout: 'scripture', text: 'x', reference: 'Romans 8:1' };
  assert.equal(frameBounds(short, L, measure).size, 0);
  const long = { ...short, reference: 'Song of Solomon 2:15-17' };
  const ref = slideBoxes(long, L, measure).find(b => b.field === 'reference').el.bounds;
  const frame = [...frameBounds(long, L, measure).values()][0];
  assert.ok(frame.w > 1204.5);
  assert.ok(Math.abs(frame.w - ref.w) < 0.1);
  assert.ok(Math.abs(frame.x + frame.w / 2 - 1920) < 1);
  assert.equal(referenceTooWide(long, L, measure), false);
  assert.equal(referenceTooWide({ ...long, reference: 'x'.repeat(60) }, L, measure), true);
  // and in the exported slide
  const out = presentationSlides(buildPresentation('t', [{ ...long, group: 'g', cues: [] }], { scripture: L }, { w: 3840, h: 2160 }, { measure, metrics }));
  const t = parseTheme(new Uint8Array(bytes)); // sanity: the template itself is untouched
  assert.ok(Math.abs(t.slides['Song of Solomon Scripture'].elements[2].bounds.w - 1204.48) < 0.1);
  const els = getAll(decode(out[0].slide), 1).map(f => getMessage(decode(f.value), 1));
  const w = getMessage(getMessage(els[2], 3), 2);
  assert.ok(Math.abs(Buffer.from(get(w, 1).value).readDoubleLE(0) - frame.w) < 0.1);
});

test('the nameplate art is fixed: long names are flagged', () => {
  const L = layouts().nameplate;
  const m = (s, style) => s.length * style.size * 0.55;
  assert.equal(nameplateFit({ kind: 'nameplate', text: 'Timothy Ateek', reference: 'Elder' }, L, m).tooWide, false);
  assert.equal(nameplateFit({ kind: 'nameplate', text: 'Christopher Montgomery', reference: 'Elder' }, L, m).tooWide, true);
});

test('dimmed words are see-through, not darker, on a light background', () => {
  const rtf = layouts().scripture.text.rtf;
  const out = fillRtf(rtf, 'one {two}', 0.4, true);
  assert.match(out, /\\cssrgb\\c\d+\\c\d+\\c\d+\\c40000;\}/);
  assert.match(out, /\\red111\\green108\\blue74;\\red111\\green108\\blue74;\}/);
  assert.doesNotMatch(fillRtf(rtf, 'one {two}', 0.4), /\\c40000;/);
});

test('a poetic verse too tall for the box carries on to more slides, between its lines', () => {
  const L = layouts();
  const verse = 'first line one; second line two; third line three; fourth line four! fifth line five; sixth line six.';
  const slide = { id: 'a', kind: 'scripture', layout: 'scripture', group: 'g', source: verse, text: verse, ref: { bookId: 22, chapter: 1, verse: 1 }, cues: ['c'], checks: [] };
  const out = layoutSlides([slide], L, measure, metrics);
  assert.equal(out.length, 2);
  assert.ok(out[0].text.endsWith('fourth line four!'));
  assert.ok(out.every(s => !s.overflow));
  assert.deepEqual(out[1].cues, []);
  // Laying it out again changes nothing
  assert.deepEqual(layoutSlides(out, L, measure, metrics).map(s => s.text), out.map(s => s.text));
  // Dimming that crosses the break is kept on both slides
  assert.deepEqual(splitPoetry('a\nb {c\nd} e', 5000, 2, measure, { size: 10 }).map(t => (t.match(/{/g) || []).length === (t.match(/}/g) || []).length), [true, true]);
});

test('the ESV speaker headings are left out of Song of Solomon', () => {
  assert.equal(cleanVerseText(stripStudyMarkers('one. <b>Others</b>  two', 'ESV', 22)), 'one. two');
  assert.equal(cleanVerseText(stripStudyMarkers('a <b>word</b>', 'ESV', 1)), 'a word');
});
