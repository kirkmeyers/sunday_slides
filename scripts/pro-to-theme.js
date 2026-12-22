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
 * ProPresenter 22 names a bundle's images by id: --image "<id>.png=Box.png"
 * gives one back a readable name (repeatable).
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
import { decode, encode, get, getAll, getMessage, asString, setField, stringField, messageField } from '../src/protobuf.js';
import { generateUUID, fillRtf, relinkImageFill } from '../src/propresenter.js';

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
export function themeFromPresentation(bytes, { only, scrub, images } = {}) {
  const fields = [messageField(1, [stringField(1, generateUUID())])];
  let slides = presentationSlides(bytes);
  if (only?.length) slides = only.map(n => {
    const found = slides.find(s => s.name === n);
    if (!found) throw new Error(`No slide named "${n}"`);
    return found;
  });
  for (const { name, slide } of slides) {
    let bytes = scrub ? scrubSlide(slide) : slide;
    if (images) bytes = renameImages(bytes, images);
    fields.push({ field: 3, wire: 2, value: encodeTemplate(bytes, name) });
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

/**
 * Give image fills readable file names: { '<id>.png': 'Box.png' }. ProPresenter
 * 22 keeps the file path only in the URL's local part, and adds an id for its
 * media store (Media.10, .11, and a third URL); those are dropped, so the fill
 * reads like every other theme's and points only at the bundled file.
 */
function renameImages(slide, images) {
  return encode(mapField(decode(slide), 1, se => encode(mapField(decode(se), 1, g => {
    const gf = decode(g);
    const fill = getMessage(gf, 9);
    const media = fill && getMessage(fill, 3);
    if (!media) return g;
    const url = getMessage(media, 2) || [];
    const path = asString(get(getMessage(url, 4) || [], 2)) || asString(get(url, 2)) || asString(get(url, 1)) || '';
    const name = images[decodeURIComponent(path.split('/').pop())];
    if (!name) return g;
    const clean = media.filter(f => f.field !== 10 && f.field !== 11)
      .map(f => (f.field === 5 ? { ...f, value: encode(decode(f.value).filter(p => p.field !== 3)) } : f));
    return encode(relinkImageFill(setField(gf, messageField(9, setField(fill, messageField(3, clean)))), name));
  }))));
}

function encodeTemplate(slide, name) {
  return encode([{ field: 1, wire: 2, value: slide }, stringField(2, name)]);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const scrub = args.includes('--scrub');
  const images = {};
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--image') {
      const [from, to] = (args[++i] || '').split('=');
      images[from] = to;
    } else if (args[i] !== '--scrub') rest.push(args[i]);
  }
  const [src, out, ...only] = rest;
  if (!src || !out) {
    console.error('Usage: node scripts/pro-to-theme.js [--scrub] [--image "old.png=new.png"] <presentation.pro> <out Theme.bin> [slide name ...]');
    process.exit(1);
  }
  const bytes = readFileSync(src);
  const names = only.length ? only : presentationSlides(bytes).map(s => s.name);
  writeFileSync(out, encode(themeFromPresentation(bytes, { only, scrub, images })));
  console.log(`Wrote ${out} with ${names.length} template slides: ${names.join(', ')}`);
}
