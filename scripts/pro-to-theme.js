#!/usr/bin/env node
/**
 * Make a theme file from the slides of a ProPresenter presentation (.pro),
 * for series that come as an approved deck instead of a theme (Christmas 26).
 *
 *   node scripts/pro-to-theme.js <presentation.pro> <out Theme.bin>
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
import { generateUUID } from '../src/propresenter.js';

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

export function themeFromPresentation(bytes) {
  const fields = [messageField(1, [stringField(1, generateUUID())])];
  for (const { name, slide } of presentationSlides(bytes)) {
    fields.push({ field: 3, wire: 2, value: encodeTemplate(slide, name) });
  }
  return fields;
}

function encodeTemplate(slide, name) {
  return encode([{ field: 1, wire: 2, value: slide }, stringField(2, name)]);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) {
    console.error('Usage: node scripts/pro-to-theme.js <presentation.pro> <out Theme.bin>');
    process.exit(1);
  }
  const bytes = readFileSync(src);
  const slides = presentationSlides(bytes);
  writeFileSync(out, encode(themeFromPresentation(bytes)));
  console.log(`Wrote ${out} with ${slides.length} template slides: ${slides.map(s => s.name).join(', ')}`);
}
