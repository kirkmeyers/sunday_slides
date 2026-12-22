/**
 * Read a ProPresenter 7 theme file and pull out what we need to draw and
 * export slides: each template slide's elements with their bounds, text
 * formatting (from the element's RTF) and image fills.
 *
 * Theme file layout (field numbers, schema-less):
 *   Theme.3            template slide { 1: Slide, 2: name }
 *   Slide.1            Slide.Element { 1: Graphics.Element, ... }
 *   Slide.6            size { 1: width, 2: height }
 *   Graphics.Element   1 uuid, 2 name, 3 bounds, 5 opacity, 9 fill, 13 text
 *   Text               5 RTF bytes, 6 vertical alignment (0 top, 1 middle, 2 bottom)
 */

import { decode, get, getAll, getMessage, asString, asDouble, asInt } from './protobuf.js';

/** Parse the bounds message { 1: origin {1 x, 2 y}, 2: size {1 w, 2 h} }. */
function readBounds(el) {
  const b = getMessage(el, 3);
  if (!b) return { x: 0, y: 0, w: 0, h: 0 };
  const o = getMessage(b, 1) || [];
  const s = getMessage(b, 2) || [];
  return {
    x: asDouble(get(o, 1)),
    y: asDouble(get(o, 2)),
    w: asDouble(get(s, 1)),
    h: asDouble(get(s, 2)),
  };
}

/** Find the image file name in a media fill, if any. */
function readImageFill(el) {
  const fill = getMessage(el, 9);
  const media = fill && getMessage(fill, 3);
  const url = media && getMessage(media, 2);
  if (!url) return null;
  const path = asString(get(url, 1)) || asString(get(url, 2)) || '';
  const name = decodeURIComponent(path.split('/').pop() || '');
  return name || null;
}

/**
 * A shape's solid color fill, as [r, g, b, alpha] (0-255, alpha 0-1), when
 * the fill is turned on (Fill.4) and isn't an image: Sunday Generic's
 * lower-third bar and white reference tab.
 */
function readColorFill(el) {
  const fill = getMessage(el, 9);
  if (!fill || asInt(get(fill, 4)) !== 1 || getMessage(fill, 3)) return null;
  const c = getMessage(fill, 1);
  if (!c) return null;
  const ch = n => asDouble(get(c, n));
  return [Math.round(ch(1) * 255), Math.round(ch(2) * 255), Math.round(ch(3) * 255), get(c, 4) ? ch(4) : 1];
}

/**
 * Pull formatting out of a Cocoa RTF string. ProPresenter stores text styling
 * in RTF; the values here are in points, which equal pixels on the slide canvas.
 */
export function readRtfStyle(rtf) {
  const font = (rtf.match(/\\fcharset0 ([^;]+);/) || [])[1] || null;
  const fs = rtf.match(/\\fs(\d+)/);
  const sl = rtf.match(/\\sl(-?\d+)\\slmult1/);
  const leading = rtf.match(/\\slleading(\d+)/);
  const expnd = rtf.match(/\\expndtw(-?\d+)/);
  let align = 'left';
  if (/\\qc(?![a-z])/.test(rtf)) align = 'center';
  else if (/\\qr(?![a-z])/.test(rtf)) align = 'right';
  else if (/\\qj(?![a-z])/.test(rtf)) align = 'justify';

  // Color table: index 0 is "auto"; \cfN picks entry N
  const colors = [null];
  const tbl = rtf.match(/\{\\colortbl;([^}]*)\}/);
  if (tbl) {
    for (const entry of tbl[1].split(';')) {
      const m = entry.match(/\\red(\d+)\\green(\d+)\\blue(\d+)/);
      if (m) colors.push([+m[1], +m[2], +m[3]]);
    }
  }
  const body = rtf.split('\\partightenfactor0').pop();
  const cf = body.match(/\\cf(\d+)/);
  const rgb = (cf && colors[+cf[1]]) || [255, 255, 255];
  // Bold switched on for the text (\b, not \b0): Sunday Generic's reference
  const bold = /^(?:\s|\\[A-Za-z]+-?\d* ?)*?\\b(?![A-Za-z0-9])/.test(body);

  return {
    font,
    bold,
    size: fs ? +fs[1] / 2 : 72,
    lineMultiple: sl ? +sl[1] / 240 : 1,
    leading: leading ? +leading[1] / 20 : 0,
    letterSpacing: expnd ? +expnd[1] / 20 : 0,
    align,
    color: rgb,
  };
}

function readElement(slideElementBytes) {
  const se = decode(slideElementBytes);
  const el = getMessage(se, 1);
  if (!el) return null;
  const textMsg = getMessage(el, 13);
  const rtf = textMsg ? asString(get(textMsg, 5)) : null;
  const hasText = !!rtf && /\\fcharset0 /.test(rtf);
  // Text.3 attributes, .2 capitalization: 1 = all caps
  const attrs = textMsg && getMessage(textMsg, 3);
  const caps = !!attrs && asInt(get(attrs, 2)) === 1;
  const image = readImageFill(el);
  return {
    name: asString(get(el, 2)) || '',
    bounds: readBounds(el),
    opacity: get(el, 5) ? asDouble(get(el, 5)) : 1,
    rtf: hasText ? rtf : null,
    style: hasText ? { ...readRtfStyle(rtf), caps } : null,
    valign: textMsg ? ['top', 'middle', 'bottom'][asInt(get(textMsg, 6))] || 'top' : 'top',
    image,
    // Only shapes: a text box's own background isn't drawn
    color: hasText ? null : readColorFill(el),
    raw: slideElementBytes, // Slide.Element bytes, reused for export
  };
}

/** Parse a theme file into { slides: { [name]: { size, elements[] } } }. */
export function parseTheme(bytes) {
  const top = decode(bytes);
  const slides = {};
  for (const t of getAll(top, 3)) {
    const tf = decode(t.value);
    const name = asString(get(tf, 2)) || '';
    const slide = getMessage(tf, 1);
    if (!slide) continue;
    const sizeMsg = getMessage(slide, 6) || [];
    slides[name] = {
      name,
      size: { w: asDouble(get(sizeMsg, 1)) || 3840, h: asDouble(get(sizeMsg, 2)) || 2160 },
      elements: getAll(slide, 1).map(f => readElement(f.value)).filter(Boolean),
    };
  }
  return { slides };
}

/**
 * Resolve a theme config's layouts against the parsed theme file.
 * A layout picks a template slide and names which elements carry the slide's
 * main text and (optionally) its reference line.
 */
export function resolveLayouts(themeConfig, parsed) {
  const layouts = {};
  for (const [key, spec] of Object.entries(themeConfig.layouts)) {
    const slide = parsed.slides[spec.slide];
    if (!slide) throw new Error(`Theme "${themeConfig.name}" has no slide named "${spec.slide}"`);
    const textEls = slide.elements.filter(e => e.rtf);
    // A box by name, or by its place among the slide's text boxes (for a deck whose boxes aren't named)
    const pick = name => (typeof name === 'number' ? textEls[name] : name ? slide.elements.find(e => e.name === name) : textEls[0]) || null;
    const text = pick(spec.text);
    const reference = spec.reference != null ? pick(spec.reference) : null;
    if (!text) throw new Error(`Theme layout "${key}" has no text element`);
    // moveY: move the whole slide (art and text) down from the template's
    // place; textMoveY: move its text boxes by this instead
    if (spec.moveY || spec.textMoveY) {
      const moved = new Map();
      slide.elements = slide.elements.map(e => {
        const dy = e.rtf && spec.textMoveY != null ? spec.textMoveY : spec.moveY || 0;
        if (!dy) return e;
        const m = { ...e, bounds: { ...e.bounds, y: e.bounds.y + dy }, moved: true };
        moved.set(e, m);
        return m;
      });
      const after = el => (el && moved.get(el)) || el;
      layouts[key] = finishLayout(key, spec, slide, after(text), after(reference));
      continue;
    }
    layouts[key] = withExtras(finishLayout(key, spec, slide, text, reference), spec, pick);
  }
  return layouts;
}

/**
 * Worship Scripture extras: a second column (text2), boxes that repeat another
 * box's text (mirror: { 'Bible Text Right': 'text' }), the tallest a text box
 * may grow (maxHeight), a reference that widens to fit (widenReference), and
 * text boxes left empty (clear).
 */
function withExtras(layout, spec, pick) {
  if (spec.text2) layout.text2 = pick(spec.text2);
  if (spec.mirror) layout.mirror = new Map(Object.entries(spec.mirror).map(([name, field]) => {
    const el = pick(name);
    if (!el) throw new Error(`Theme layout "${layout.key}" has no element named "${name}"`);
    return [el, field];
  }));
  if (spec.maxHeight) layout.maxHeight = spec.maxHeight;
  // A divider that follows the text: { 'Pipe Left': 'Bible Text Left 1' } and the template's line count
  if (spec.dividers) {
    layout.dividers = new Map(Object.entries(spec.dividers).map(([name, column]) => [pick(name), pick(column)]));
    layout.dividerLines = spec.dividerLines;
  }
  if (spec.widenReference) layout.widenReference = true;
  // Song of Solomon: the drawn frame around the reference, which widens with it,
  // and the room (px, both sides together) kept between the two
  if (spec.referencePad) layout.referencePad = spec.referencePad;
  if (spec.widenFrom) layout.widenFrom = spec.widenFrom;
  // The frame is named by its image, or by its position on the slide when it's a plain shape
  if (spec.referenceFrame != null) {
    layout.referenceFrame = (typeof spec.referenceFrame === 'number'
      ? layout.slide.elements[spec.referenceFrame]
      : layout.slide.elements.find(e => e.image === spec.referenceFrame)) || null;
  }
  // A nameplate on fixed art: the widest line the art holds
  if (spec.artWidth) layout.artWidth = spec.artWidth;
  // Template text boxes the slide doesn't use, exported empty (not the template's sample)
  if (spec.clear) layout.clear = new Set(spec.clear.map(pick).filter(Boolean));
  return layout;
}

function finishLayout(key, spec, slide, text, reference) {
  // referenceBounds does the same as textBounds, for the reference box
  if (spec.referenceBounds && reference) {
    const moved = { ...reference, bounds: { ...reference.bounds, ...spec.referenceBounds } };
    slide.elements = slide.elements.map(e => (e === reference ? moved : e));
    reference = moved;
  }
  // A layout can move or resize its text box from the template's (textBounds:
  // any of x, y, w, h); the preview, layout and export all use the new box
  if (spec.textBounds) {
    const moved = { ...text, bounds: { ...text.bounds, ...spec.textBounds } };
    slide.elements = slide.elements.map(e => (e === text ? moved : e));
    return { key, slide, text: moved, reference };
  }
  if (key === 'nameplate') return widenNameplate({ key, slide, text, reference });
  return { key, slide, text, reference };
}

// Side margin for a widened nameplate box, in px at 4K
const NAMEPLATE_MARGIN = 192;

/**
 * Widen a nameplate's name and title boxes to most of the screen, each about
 * its own center, so a long staff title stays on one line. The box as the
 * template had it is kept as .original (nameplate.js sizes things from it).
 */
function widenNameplate(layout) {
  const W = layout.slide.size.w;
  const widen = el => {
    if (!el) return el;
    const center = el.bounds.x + el.bounds.w / 2;
    const half = Math.min(center, W - center) - NAMEPLATE_MARGIN;
    if (half * 2 <= el.bounds.w) return el;
    return { ...el, bounds: { ...el.bounds, x: center - half, w: half * 2 }, original: el };
  };
  const text = widen(layout.text);
  const reference = widen(layout.reference);
  layout.slide.elements = layout.slide.elements.map(e => (e === layout.text ? text : e === layout.reference ? reference : e));
  return { ...layout, text, reference };
}
