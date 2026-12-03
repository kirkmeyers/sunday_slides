#!/usr/bin/env node
/**
 * Make a theme file from the slides of a ProPresenter presentation (.pro),
 * for series that come as an approved deck instead of a theme (Christmas 26).
 *
 *   node scripts/pro-to-theme.js <presentation.pro> <out Theme.bin> [slide name ...]
 *
 * With slide names, only those slides are kept. Add --scrub to replace each
 * text box's sample text with a placeholder ("Reference", "Verse text"), so
 * licensed scripture in the deck doesn't end up in the public repo.
 *
 * Every slide becomes a template slide named after its slide label, so a
 * theme config can pick it by that name. The slide itself (elements, fonts,
 * image fills, size) is copied byte for byte.
 *
 * Presentation layout (field numbers, schema-less):
 *   Presentation.13          cue
 *   Cue.10                   action { 3: { 2: label }, 23: slide action }
 *   SlideAction.2            presentation slide { 1: Slide }
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { decode, encode, get, getAll, getMessage, asString, stringField, messageField } from '../src/protobuf.js';
import { generateUUID, fillRtf } from '../src/propresenter.js';

/** [{ name, slide }] for each slide in the presentation, slide as raw bytes. */
export function presentationSlides(bytes) {
  const out = [];
  for (const cue of getAll(decode(bytes), 13)) {
    for (const action of getAll(decode(cue.value), 10)) {
      const a = decode(action.value);
      const label = asString(get(getMessage(a, 3) || [], 2)) || '';
      const slideAction = getMessage(a, 23);
      const presSlide = slideAction && getMessage(slideAction, 2);
      const slide = presSlide && get(presSlide, 1);
      if (slide) out.push({ name: label, slide: slide.value });
    }
  }
  return out;
}

/** Only the named slides, in the order named; `scrub` blanks their sample text. */
export function themeFromPresentation(bytes, { only, scrub } = {}) {
  const fields = [messageField(1, [stringField(1, generateUUID())])];
  let slides = presentationSlides(bytes);
  if (only?.length) slides = only.map(n => {
    const found = slides.find(s => s.name === n);
    if (!found) throw new Error(`No slide named "${n}"`);
    return found;
  });
  for (const { name, slide } of slides) {
    fields.push({ field: 3, wire: 2, value: encodeTemplate(scrub ? scrubSlide(slide) : slide, name) });
  }
  return fields;
}

const mapField = (fields, num, fn) => fields.map(f => (f.field === num && f.wire === 2 ? { ...f, value: fn(f.value) } : f));

/** Slide.1 element -> Element.1 graphics -> Graphics.13 text -> Text.5 RTF */
function scrubSlide(slide) {
  return encode(mapField(decode(slide), 1, se => encode(mapField(decode(se), 1, g => {
    const gf = decode(g);
    const name = asString(get(gf, 2)) || '';
    return encode(mapField(gf, 13, t => encode(mapField(decode(t), 5, rtf => {
      const text = new TextDecoder().decode(rtf);
      if (!/\\fcharset0 /.test(text) || !text.includes('\\partightenfactor0')) return rtf;
      const placeholder = /reference/i.test(name) ? 'Reference' : 'Verse text';
      return new TextEncoder().encode(fillRtf(text, placeholder));
    }))));
  }))));
}

function encodeTemplate(slide, name) {
  return encode([{ field: 1, wire: 2, value: slide }, stringField(2, name)]);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const scrub = args.includes('--scrub');
  const [src, out, ...only] = args.filter(a => a !== '--scrub');
  if (!src || !out) {
    console.error('Usage: node scripts/pro-to-theme.js [--scrub] <presentation.pro> <out Theme.bin> [slide name ...]');
    process.exit(1);
  }
  const bytes = readFileSync(src);
  const names = only.length ? only : presentationSlides(bytes).map(s => s.name);
  writeFileSync(out, encode(themeFromPresentation(bytes, { only, scrub })));
  console.log(`Wrote ${out} with ${names.length} template slides: ${names.join(', ')}`);
}
