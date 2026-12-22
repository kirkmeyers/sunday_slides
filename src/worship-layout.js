/**
 * Worship Scripture theme layouts.
 *
 * A passage under a Song cue is split: the left half of the screen carries it
 * and the right half mirrors the left exactly. It's set in one column when it
 * fits, then in two columns with a divider and one reference across both, then
 * in two columns with taller boxes; past that it's flagged for the operator.
 * A passage under a Moment cue (Call to Worship, Pastoral Moment) is centered,
 * and when it's too long it carries on to more slides, each filled to the
 * bottom of the box (wherever the box is full, not at a verse).
 *
 * Each passage is one justified block: no paragraph or poetry breaks unless
 * the operator turns poetry on, or types breaks in the editor.
 */

import { isPoeticBook, poeticLines } from './bible.js';
import { wrapLines, textArea, applyCase, maxLinesFor, slideTextElement, linePitch, TEXT_INSET } from './layout.js';

/** Resolved layouts that belong to the Worship Scripture theme. */
export const isWorshipLayouts = layouts => !!layouts?.song2 && !!layouts?.moment;

/** prose | poetry: the slide's own choice, else prose in this theme and the book's own form elsewhere. */
export function textFormat(slide, layouts) {
  if (slide.format) return slide.format;
  if (isWorshipLayouts(layouts)) return 'prose';
  return slide.ref && isPoeticBook(slide.ref.bookId) ? 'poetry' : 'prose';
}

/** The slide's automatic text in its format: poetry lines, or one running block. */
export function formatText(source, format) {
  const flat = String(source || '').replace(/\s*\n\s*/g, ' ').trim();
  return format === 'poetry' ? poeticLines(flat) : flat;
}

const tall = (el, h) => (h && h !== el.bounds.h ? { ...el, bounds: { ...el.bounds, h } } : el);
const lineCount = (text, el, measure) => wrapLines(applyCase(text || '', el.style), textArea(el).w, measure, el.style).length;
const fits = (text, el, measure, metricsFor) => lineCount(text, el, measure) <= maxLinesFor(el, metricsFor(el.style));

/**
 * Two columns: break at the end of a sentence that leaves the columns closest
 * to even (the first never shorter), as the deck's examples do; with no
 * sentence end that fits, fill the first column and carry on in the second.
 */
export function splitColumns(text, el, measure, metricsFor) {
  const max = maxLinesFor(el, metricsFor(el.style));
  const words = text.split(/ +/);
  let best = null;
  for (let i = 1; i < words.length; i++) {
    if (!/[.!?;:][’”"]?$/.test(words[i - 1])) continue;
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const la = lineCount(a, el, measure);
    const lb = lineCount(b, el, measure);
    if (la > max || lb > max || la < lb) continue;
    if (!best || la - lb < best.diff) best = { a, b, diff: la - lb };
  }
  if (best) return { text: best.a, text2: best.b, fits: true };
  // Fill the first column line by line
  const lines = wrapLines(text, textArea(el).w, measure, el.style);
  const first = lines.slice(0, max).map(l => l.tokens.map(t => t.word).join(' ')).join(' ');
  const rest = text.slice(first.length).trim();
  return { text: first, text2: rest, fits: lineCount(rest, el, measure) <= max };
}

/**
 * Text cut into pieces of at most `max` lines as the box wraps them, so each
 * piece fills its slide. Line breaks typed or set as poetry are kept.
 */
export function fillSlides(text, el, measure, metricsFor) {
  const max = maxLinesFor(el, metricsFor(el.style));
  const lines = wrapLines(text, textArea(el).w, measure, el.style);
  const pieces = [];
  for (let i = 0; i < lines.length; i += max) {
    const chunk = lines.slice(i, i + max);
    pieces.push(chunk.map((l, k) => l.tokens.map(t => t.word).join(' ') + (k === chunk.length - 1 ? '' : l.wrapped ? ' ' : '\n')).join('').trim());
  }
  return pieces.filter(Boolean);
}

/**
 * Lay out one scripture slide in the Worship Scripture theme. Returns the
 * slides it becomes (more than one for a long Moment passage), each with
 * layout (scripture | song2 | moment), text, text2, boxHeight and overflow.
 */
export function fitWorship(slide, layouts, measure, metricsFor) {
  const text = formatText(slide.source || slide.text, textFormat(slide, layouts));
  const base = { ...slide, text, text2: undefined, boxHeight: undefined, textSize: undefined, widthDelta: 0, parts: 1, overflow: false };

  if (slide.section?.kind === 'moment') {
    const pieces = fillSlides(text, layouts.moment.text, measure, metricsFor);
    if (pieces.length <= 1) return [{ ...base, layout: 'moment' }];
    return pieces.map(piece => ({ ...base, layout: 'moment', text: piece, source: piece, parts: pieces.length }));
  }

  if (fits(text, layouts.scripture.text, measure, metricsFor)) return [{ ...base, layout: 'scripture' }];
  const col = layouts.song2.text;
  const two = splitColumns(text, col, measure, metricsFor);
  if (two.fits) return [{ ...base, layout: 'song2', text: two.text, text2: two.text2 }];
  const h = layouts.song2.maxHeight;
  const taller = splitColumns(text, tall(col, h), measure, metricsFor);
  return [{ ...base, layout: 'song2', text: taller.text, text2: taller.text2, boxHeight: h, overflow: !taller.fits }];
}

// Room a widened reference keeps from the edge of its half of the screen (px at 4K)
const REFERENCE_MARGIN = 48;

/**
 * A reference box wide enough for its text, widened about its own center
 * (Lamentations 3:21-26 was widened by hand from 1032 to 1208), but no further
 * than its half of the screen, or the whole screen for a centered one. With
 * from 'left' it keeps its left edge and grows to the right (Sunday Generic).
 */
export function referenceBox(el, text, measure, screenW, pad = TEXT_INSET * 2 + 8, maxW = Infinity, from = 'center') {
  if (!text || !measure) return el;
  const need = Math.ceil(measure(applyCase(text, el.style), el.style)) + pad;
  if (need <= el.bounds.w) return el;
  if (from === 'left') return { ...el, bounds: { ...el.bounds, w: Math.max(el.bounds.w, Math.min(need, maxW)) } };
  const center = el.bounds.x + el.bounds.w / 2;
  const half = screenW / 2;
  const [lo, hi] = Math.abs(center - half) < 20 ? [0, screenW] : center < half ? [0, half] : [half, screenW];
  const w = Math.min(need, maxW, 2 * (Math.min(center - lo, hi - center) - REFERENCE_MARGIN));
  if (w <= el.bounds.w) return el;
  return { ...el, bounds: { ...el.bounds, x: center - w / 2, w } };
}

/**
 * The widest the reference's frame may get. Its art keeps its shape (Song of
 * Solomon: about 8 to 1), so a wider frame is also taller, and must stay clear
 * of the verse text above it. A plain tab that grows to the right may reach
 * the right edge of the verse text.
 */
function maxFrameWidth(layout) {
  const frame = layout.referenceFrame;
  if (!frame) return Infinity;
  if (layout.widenFrom === 'left') return layout.text.bounds.x + layout.text.bounds.w - layout.reference.bounds.x;
  const middle = frame.bounds.y + frame.bounds.h / 2;
  const textBottom = layout.text.bounds.y + layout.text.bounds.h;
  return 2 * (middle - textBottom) * FRAME_RATIO;
}
const FRAME_RATIO = 625 / 79;

/** The frame around a widened reference: Map(frame element -> bounds), empty when it's the template's size. */
export function frameBounds(slide, layout, measure) {
  const out = new Map();
  if (!layout?.referenceFrame || !measure) return out;
  const ref = slideBoxes(slide, layout, measure).find(b => b.field === 'reference');
  const extra = ref ? ref.el.bounds.w - layout.reference.bounds.w : 0;
  if (extra <= 0) return out;
  const b = layout.referenceFrame.bounds;
  out.set(layout.referenceFrame, { ...b, x: layout.widenFrom === 'left' ? b.x : b.x - extra / 2, w: b.w + extra });
  return out;
}

/** True when a framed reference (or a quote's author) is too long even for the widest frame. */
export function referenceTooWide(slide, layout, measure) {
  if (!layout?.referenceFrame || !slide.reference || !measure) return false;
  return measure(applyCase(slide.reference, layout.reference.style), layout.reference.style) + TEXT_INSET * 2 > Math.max(layout.reference.bounds.w, maxFrameWidth(layout));
}

/**
 * The text boxes a slide fills, with the size each is drawn and exported at:
 * [{ element (the template's), el (as drawn), field: text | text2 | reference, mirror }].
 * Mirror boxes (the right half of a split slide) repeat the left half's text.
 */
export function slideBoxes(slide, layout, measure) {
  if (!layout) return [];
  const W = layout.slide.size.w;
  const mirrors = layout.mirror || new Map();
  const shape = (field, element) => {
    if (field === 'reference') return layout.widenReference ? referenceBox(element, slide.kind === 'blank' ? '' : slide.reference, measure, W, layout.referencePad, maxFrameWidth(layout), layout.widenFrom) : element;
    const el = field === 'text' ? slideTextElement(slide, element) : element;
    return tall(el, slide.boxHeight);
  };
  const out = [];
  for (const element of layout.slide.elements) {
    let field = null;
    if (element === layout.text) field = 'text';
    else if (element === layout.text2) field = 'text2';
    else if (element === layout.reference) field = 'reference';
    else if (mirrors.has(element)) field = mirrors.get(element);
    if (!field) continue;
    out.push({ element, el: shape(field, element), field, mirror: mirrors.has(element) });
  }
  return out;
}

/**
 * The divider between two columns runs from two lines below the top of the
 * text to two lines above its last line, as operators set it by hand. The
 * template's divider fits its 16-line sample (Isaiah 53:1-6), so its gaps above
 * and below are kept and its length follows the longer column's line count.
 * Returns Map(divider element -> bounds).
 */
export function dividerBounds(slide, layout, measure, metricsFor) {
  const out = new Map();
  if (!layout?.dividers || !measure || !metricsFor) return out;
  const boxes = slideBoxes(slide, layout, measure).filter(b => !b.mirror && (b.field === 'text' || b.field === 'text2'));
  if (!boxes.length) return out;
  const lines = Math.max(...boxes.map(({ el, field }) => wrapLines(applyCase(boxText(slide, field), el.style), textArea(el).w, measure, el.style).length));
  const style = layout.text.style;
  const pitch = linePitch(style, metricsFor(style));
  for (const [divider, column] of layout.dividers) {
    const top = column.bounds.y;
    const gapAbove = divider.bounds.y - top;
    const gapBelow = top + layout.dividerLines * pitch - (divider.bounds.y + divider.bounds.h);
    const h = Math.max(pitch, top + lines * pitch - gapBelow - divider.bounds.y);
    out.set(divider, { ...divider.bounds, y: top + gapAbove, h });
  }
  return out;
}

/** The text a box shows. */
export function boxText(slide, field) {
  if (slide.kind === 'blank') return '';
  if (field === 'reference') return slide.reference || '';
  if (slide.needsText) return '';
  return (field === 'text2' ? slide.text2 : slide.text) || '';
}
