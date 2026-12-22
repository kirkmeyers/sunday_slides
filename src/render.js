/**
 * Draw slides on a canvas at full resolution (3840×2160) with a transparent
 * background, following the theme's template slide: its image elements (the
 * content bar) and its text boxes, filled with the slide's text.
 */

import { wrapLines, linePitch, baselineOffset, textArea, applyCase } from './layout.js';
import { slideBoxes, boxText, dividerBounds, frameBounds } from './worship-layout.js';
import { nameplateFit } from './nameplate.js';

const measureCanvas = document.createElement('canvas');
const measureCtx = measureCanvas.getContext('2d');

let fontMap = {};
export function setFontMap(map) {
  fontMap = map;
}

export function cssFont(style) {
  const f = fontMap[style.font] || { family: 'Lato', weight: 400 };
  // ProPresenter's bold switch (\b) on a regular font: the family's bold face.
  // A font that's already heavier (Acts Fall's Oswald SemiBold) stays as it is.
  const weight = style.bold && f.weight <= 400 ? 700 : f.weight;
  // Lato stands in when a licensed theme font isn't installed on this computer
  return `${weight} ${style.size}px "${f.family}", "Lato", sans-serif`;
}

function applyFont(ctx, style) {
  ctx.font = cssFont(style);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${style.letterSpacing || 0}px`;
}

/** Width of a string in px at this style, including letter spacing. */
export function measure(str, style) {
  applyFont(measureCtx, style);
  let w = measureCtx.measureText(str).width;
  if (!('letterSpacing' in measureCtx)) w += (style.letterSpacing || 0) * str.length;
  return w;
}

const metricsCache = {};
/**
 * Font ascent, descent and line gap in px (the font's own line metrics, as
 * Core Text uses). Canvas can't report a font's line gap, so a theme font that
 * has one (Crimson Roman: a quarter of its size) declares its metrics in the
 * theme config, in ems. They're used whichever face the browser ends up with,
 * so line spacing matches ProPresenter even when a stand-in font is drawn.
 */
export function fontMetrics(style) {
  const declared = fontMap[style.font]?.metrics;
  if (declared) {
    const { ascent, descent, lineGap = 0 } = declared;
    return { ascent: ascent * style.size, descent: descent * style.size, lineGap: lineGap * style.size };
  }
  return browserFontMetrics(style);
}

/** The ascent and descent the browser itself uses for this font (what CSS lines are built from). */
export function browserFontMetrics(style) {
  const key = cssFont(style);
  if (!metricsCache[key]) {
    applyFont(measureCtx, style);
    const m = measureCtx.measureText('Hg');
    metricsCache[key] = { ascent: m.fontBoundingBoxAscent, descent: m.fontBoundingBoxDescent };
  }
  return metricsCache[key];
}

export function clearMetricsCache() {
  for (const k of Object.keys(metricsCache)) delete metricsCache[k];
}

const imageCache = {};
export function loadImage(url) {
  if (!imageCache[url]) {
    imageCache[url] = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }
  return imageCache[url];
}

function rgba([r, g, b], a = 1) {
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Draw wrapped text into an element's box, honoring alignment and dimmed runs. */
function drawText(ctx, element, text, dimOpacity) {
  const { bounds, style } = element;
  if (!text) return;
  applyFont(ctx, style);
  const area = textArea(element);
  const lines = wrapLines(applyCase(text, style), area.w, measure, style);
  const metrics = fontMetrics(style);
  const pitch = linePitch(style, metrics);
  const blockHeight = lines.length * pitch;
  let top = bounds.y;
  if (element.valign === 'middle') top = bounds.y + (bounds.h - blockHeight) / 2;
  else if (element.valign === 'bottom') top = bounds.y + bounds.h - blockHeight;
  const toBaseline = baselineOffset(style, metrics);

  ctx.textBaseline = 'alphabetic';
  lines.forEach((line, i) => {
    const baseline = top + i * pitch + toBaseline;
    let x = area.x;
    if (style.align === 'center') x = area.x + (area.w - line.width) / 2;
    else if (style.align === 'right') x = area.x + area.w - line.width;
    else if (style.align === 'justify' && line.wrapped && line.words > 1) {
      // Full lines stretch to both edges; the last line and lines that end at a break stay left
      const gap = measure(' ', style) + (area.w - line.width) / (line.words - 1);
      for (const t of line.tokens) {
        ctx.fillStyle = rgba(style.color, t.dim ? dimOpacity : 1);
        ctx.fillText(t.word, x, baseline);
        x += measure(t.word, style) + gap;
      }
      return;
    }
    for (const piece of line.pieces) {
      ctx.fillStyle = rgba(style.color, piece.dim ? dimOpacity : 1);
      ctx.fillText(piece.text, x, baseline);
      x += measure(piece.text, style);
    }
  });
}

/**
 * Render one slide.
 * @param ctx      2D context of a canvas sized to the theme slide (3840×2160)
 * @param slide    slide object (see slides.js)
 * @param layouts  resolved theme layouts
 * @param assets   theme image fills by file name -> URL
 * @param options  { dimOpacity, skipText } (skipText: the editor types over the slide)
 */
export async function drawSlide(ctx, slide, layouts, assets, options = {}) {
  const dimOpacity = options.dimOpacity ?? 0.4;
  // Clear in device pixels; callers may have scaled the context for thumbnails
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  if (!slide.layout || slide.kind === 'blank') return;
  const layout = layouts[slide.layout];
  // A nameplate's box behind the text grows or shrinks with the name and title
  const fit = nameplateFit(slide, layout, measure);
  // Text boxes: main text, reference, and (Worship Scripture) second column and mirrors
  const boxes = new Map(slideBoxes(slide, layout, measure).map(b => [b.element, b]));
  const dividers = dividerBounds(slide, layout, measure, fontMetrics);
  const frames = frameBounds(slide, layout, measure);
  // ProPresenter lists a slide's elements front to back (Sunday Generic:
  // reference text, white tab, verse text, dark bar), so draw them in reverse
  for (const el of [...layout.slide.elements].reverse()) {
    if (el.color && el !== layout.text && el !== layout.reference) {
      ctx.globalAlpha = el.opacity * el.color[3];
      ctx.fillStyle = rgba(el.color.slice(0, 3), 1);
      const b = el === fit.shape ? fit.shapeBounds : dividers.get(el) || frames.get(el) || el.bounds;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.globalAlpha = 1;
    } else if (boxes.has(el)) {
      // The editor types over the boxes it edits; mirrored boxes are still drawn
      const box = boxes.get(el);
      if (!options.skipText || box.mirror) drawText(ctx, box.el, boxText(slide, box.field), dimOpacity);
    } else if (el.image && assets[el.image]) {
      const img = await loadImage(assets[el.image]);
      ctx.globalAlpha = el.opacity;
      // ProPresenter fits an image fill inside its box, keeping its shape
      const b = frames.get(el) || el.bounds;
      const scale = Math.min(b.w / img.naturalWidth, b.h / img.naturalHeight);
      const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
      ctx.drawImage(img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h);
      ctx.globalAlpha = 1;
    }
  }
}

/** Render to a PNG blob on a fresh full-size canvas. */
export async function renderSlidePng(slide, layouts, assets, size, options) {
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  await drawSlide(canvas.getContext('2d'), slide, layouts, assets, options);
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
