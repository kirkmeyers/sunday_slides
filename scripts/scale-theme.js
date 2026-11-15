#!/usr/bin/env node
/**
 * Copy template slides out of a ProPresenter theme file, scaling any that were
 * built at 1920x1080 up to 4K so they fill the same share of the screen.
 *
 *   node scripts/scale-theme.js <Theme> <out Theme.bin> "Template A" "Template B" ...
 *
 * Only the listed templates are kept, in that order. A template that's already
 * 3840x2160 is copied as is. Scaling doubles (for 1080 -> 4K):
 *   - the slide size and every element's position and size
 *   - font sizes, in the RTF (\fs) and in the text attributes
 *   - letter spacing (\expndtw) and extra line spacing (\slleading, attributes 6.8)
 *   - text shadow offset and blur (attributes 13.4)
 * Everything else (colors, fills, paths in unit coordinates, UUIDs) is copied
 * byte for byte.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { decode, encode, get, getAll, getMessage, asString, asDouble, doubleField } from '../src/protobuf.js';

const TARGET = { w: 3840, h: 2160 };

/** Apply fn to every embedded message with this field number. */
function mapMessages(fields, num, fn) {
  return fields.map(f => (f.field === num && f.wire === 2 ? { ...f, value: encode(fn(decode(f.value))) } : f));
}

/** Multiply every double/float field with this number. */
function scaleNumbers(fields, num, k) {
  return fields.map(f => (f.field === num && (f.wire === 1 || f.wire === 5) ? doubleLike(f, asDouble(f) * k) : f));
}
function doubleLike(f, x) {
  if (f.wire === 1) return doubleField(f.field, x);
  const b = new Uint8Array(4);
  new DataView(b.buffer).setFloat32(0, x, true);
  return { field: f.field, wire: 5, value: b };
}

function scaleRtf(rtf, k) {
  return rtf
    .replace(/\\fs(\d+)/g, (_, n) => `\\fs${Math.round(+n * k)}`)
    .replace(/\\expndtw(-?\d+)/g, (_, n) => `\\expndtw${Math.round(+n * k)}`)
    .replace(/\\slleading(\d+)/g, (_, n) => `\\slleading${Math.round(+n * k)}`);
}

function scaleText(text, k) {
  let out = mapMessages(text, 3, attrs => {
    let a = mapMessages(attrs, 1, font => scaleNumbers(font, 2, k)); // font size
    a = mapMessages(a, 6, para => scaleNumbers(para, 8, k)); // extra line spacing
    return a;
  });
  out = mapMessages(out, 4, shadow => scaleNumbers(scaleNumbers(shadow, 3, k), 4, k)); // shadow offset, blur
  return out.map(f => (f.field === 5 && f.wire === 2 ? { ...f, value: new TextEncoder().encode(scaleRtf(asString(f), k)) } : f));
}

function scaleElement(el, k) {
  let out = mapMessages(el, 3, bounds =>
    mapMessages(mapMessages(bounds, 1, o => scaleNumbers(scaleNumbers(o, 1, k), 2, k)), 2, s => scaleNumbers(scaleNumbers(s, 1, k), 2, k)),
  );
  return mapMessages(out, 13, t => scaleText(t, k));
}

function scaleSlide(slide) {
  const size = getMessage(slide, 6) || [];
  const w = asDouble(get(size, 1)) || TARGET.w;
  const h = asDouble(get(size, 2)) || TARGET.h;
  if (w === TARGET.w && h === TARGET.h) return { slide, scaled: false };
  const k = TARGET.w / w;
  if (Math.abs(TARGET.h / h - k) > 1e-9) throw new Error(`Template is ${w}x${h}, not 16:9`);
  let out = mapMessages(slide, 6, s => scaleNumbers(scaleNumbers(s, 1, k), 2, k));
  out = mapMessages(out, 1, se => mapMessages(se, 1, el => scaleElement(el, k)));
  return { slide: out, scaled: k };
}

const [input, output, ...names] = process.argv.slice(2);
if (!input || !output || !names.length) {
  console.error('Usage: node scripts/scale-theme.js <Theme> <out Theme.bin> "Template A" ...');
  process.exit(1);
}
const top = decode(new Uint8Array(readFileSync(input)));
const templates = new Map(getAll(top, 3).map(t => [asString(get(decode(t.value), 2)), t]));
const kept = names.map(name => {
  const t = templates.get(name);
  if (!t) throw new Error(`No template slide named "${name}"`);
  const tf = decode(t.value);
  const { slide, scaled } = scaleSlide(getMessage(tf, 1));
  console.log(`${name}: ${scaled ? `scaled x${scaled}` : 'already 4K'}`);
  return { ...t, value: encode(tf.map(f => (f.field === 1 ? { ...f, value: encode(slide) } : f))) };
});
// Keep the theme's own fields, with only the chosen templates
let placed = false;
const out = top.flatMap(f => (f.field !== 3 ? [f] : placed ? [] : ((placed = true), kept)));
writeFileSync(output, encode(out));
console.log(`Wrote ${output}`);
