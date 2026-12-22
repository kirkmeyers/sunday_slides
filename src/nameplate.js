/**
 * Nameplate sizing. Staff titles run long ("Executive Director of
 * Communications"), so a nameplate's name and title boxes are widened to most
 * of the screen (theme.js does that), and what sits behind them follows:
 *
 *  - A plain box behind the text (Sunday Generic, Life of Jacob) grows or
 *    shrinks around the longest line, keeping the padding the template has
 *    around its own sample text.
 *  - Fixed art (Christmas) can't change, so a name or title wider than the
 *    art's text area is flagged for the operator to build by hand.
 */

import { applyCase } from './layout.js';

/** The template's own sample text in an RTF text box ("Davy Flowers"). */
export function rtfSampleText(rtf) {
  if (!rtf) return '';
  const body = rtf.slice(rtf.lastIndexOf('\\cf'));
  return body
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The color box behind the name: a shape (not full frame) that overlaps the name box. */
export function nameplateShape(layout) {
  const name = layout.text;
  if (!name) return null;
  return layout.slide.elements.find(e =>
    e.color && !e.rtf && e !== layout.text && e !== layout.reference
    && e.bounds.w < layout.slide.size.w * 0.9
    && e.bounds.y < name.bounds.y + name.bounds.h && e.bounds.y + e.bounds.h > name.bounds.y,
  ) || null;
}

const lineWidth = (text, element, measure) => {
  if (!text || !element?.style) return 0;
  return Math.max(0, ...applyCase(text, element.style).replace(/[{}]/g, '').split('\n').map(l => measure(l, element.style)));
};

/**
 * How a nameplate slide fits its theme:
 *   { shape, shapeBounds }   the resized box behind the text, when there is one
 *   { tooWide, limit }       fixed art: the widest line, and whether it overflows the art
 */
export function nameplateFit(slide, layout, measure) {
  if (!layout || slide.kind !== 'nameplate' || !measure) return {};
  const name = layout.text;
  const title = layout.reference;
  const widest = Math.max(lineWidth(slide.text, name, measure), lineWidth(slide.reference, title, measure));
  // Drawn art around the box (Song of Solomon's frame) can't follow it, so neither changes
  if (layout.artWidth) return { tooWide: widest > layout.artWidth, limit: layout.artWidth, widest };
  const shape = nameplateShape(layout);
  if (shape) {
    const sample = Math.max(lineWidth(rtfSampleText(name?.original?.rtf || name?.rtf), name, measure),
      lineWidth(rtfSampleText(title?.original?.rtf || title?.rtf), title, measure));
    const pad = Math.max(0, (shape.bounds.w - sample) / 2);
    const w = widest + pad * 2;
    const center = shape.bounds.x + shape.bounds.w / 2;
    return { shape, shapeBounds: { ...shape.bounds, x: center - w / 2, w } };
  }
  // Art: the text has the room the template's widest text box had
  const limit = Math.max(name?.original?.bounds.w || name?.bounds.w || 0, title?.original?.bounds.w || title?.bounds.w || 0);
  return { tooWide: widest > limit, limit, widest };
}

export const OPERATOR_BUILD = 'Name or title is wider than the nameplate art. The operator needs to build this nameplate.';
