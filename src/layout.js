/**
 * Text layout shared by the preview, PNG export and the slide builder.
 *
 * Slide text is plain text with two bits of markup:
 *   \n        a hard line break (exported to ProPresenter as a line break)
 *   {words}   de-emphasized (dimmed) words, e.g. the unread part of a verse
 *
 * Measuring is injected (`measure(str, style) -> px`) so the same code runs in
 * the browser (canvas) and in tests.
 */

/** Split text into runs: [{ text, dim }]. Unbalanced braces are treated as text. */
export function parseRuns(text) {
  const runs = [];
  let dim = false;
  let buf = '';
  for (const ch of text) {
    if (ch === '{' && !dim) {
      if (buf) runs.push({ text: buf, dim });
      buf = '';
      dim = true;
    } else if (ch === '}' && dim) {
      if (buf) runs.push({ text: buf, dim });
      buf = '';
      dim = false;
    } else {
      buf += ch;
    }
  }
  if (buf) runs.push({ text: buf, dim });
  return runs;
}

/** Text without markup. */
export function plainText(text) {
  return parseRuns(text).map(r => r.text).join('');
}

/** Break runs into words, keeping each word's dim flag and the hard breaks. */
function tokenize(text) {
  const tokens = []; // { word, dim } | { br: true }
  for (const run of parseRuns(text)) {
    const parts = run.text.split(/(\n| +)/);
    for (const p of parts) {
      if (p === '\n') tokens.push({ br: true });
      else if (p && !/^ +$/.test(p)) tokens.push({ word: p, dim: run.dim });
    }
  }
  return tokens;
}

/**
 * Wrap text to a width. Returns lines: [{ pieces: [{ text, dim }], width }].
 * Pieces are words joined with spaces, split only where the dim state changes.
 */
export function wrapLines(text, maxWidth, measure, style) {
  const lines = [];
  let cur = [];
  const space = measure(' ', style);
  const lineWidth = words => words.reduce((w, t, i) => w + measure(t.word, style) + (i ? space : 0), 0);

  // `wrapped` marks a line that ended because it was full (not at a line
  // break or the end), which is the kind justified text stretches
  const flush = (wrapped = false) => {
    const pieces = [];
    for (const t of cur) {
      const last = pieces[pieces.length - 1];
      if (last && last.dim === t.dim) last.text += ' ' + t.word;
      else pieces.push({ text: (pieces.length ? ' ' : '') + t.word, dim: t.dim });
    }
    lines.push({ pieces, width: lineWidth(cur), words: cur.length, tokens: cur, wrapped });
    cur = [];
  };

  for (const t of tokenize(text)) {
    if (t.br) {
      flush();
      continue;
    }
    if (cur.length && lineWidth([...cur, t]) > maxWidth) flush(true);
    cur.push(t);
  }
  if (cur.length || lines.length === 0) flush();
  return lines;
}

/**
 * Line pitch in px. ProPresenter (Core Text) scales the font's natural line
 * height by the paragraph's line-height multiple and adds any extra leading.
 */
export function linePitch(style, fontMetrics) {
  // Core Text counts the font's line gap as part of each line
  return (fontMetrics.ascent + fontMetrics.descent + (fontMetrics.lineGap || 0)) * style.lineMultiple + style.leading;
}

/**
 * Distance from a line's top to its baseline. Core Text splits the space a
 * line-height multiple adds (or removes) evenly above and below the glyphs;
 * extra leading goes below. The font's own line gap goes above the glyphs
 * (Crimson's 120pt reference and 100pt verses both sat that much lower in
 * ProPresenter 22 than with the gap below). Measured in ProPresenter.
 */
export function baselineOffset(style, fontMetrics) {
  const natural = fontMetrics.ascent + fontMetrics.descent;
  return (fontMetrics.lineGap || 0) + fontMetrics.ascent + (natural * style.lineMultiple - natural) / 2;
}

// ProPresenter text boxes keep 5pt of padding inside their left and right edges
// (Cocoa's line fragment padding), so text wraps and aligns in a narrower area.
export const TEXT_INSET = 5;

export function textArea(element) {
  const { x, w } = element.bounds;
  return { x: x + TEXT_INSET, w: w - TEXT_INSET * 2 };
}

/**
 * A text element at a slide's own width: justified scripture can run a little
 * wider or narrower (slide.widthDelta, in px) to avoid a one-word last line.
 * The box stays centered.
 */
export function withWidth(element, delta) {
  if (!delta) return element;
  const b = element.bounds;
  return { ...element, bounds: { ...b, x: b.x - delta / 2, w: b.w + delta } };
}

/**
 * A text element at a slide's own font size (slide.textSize, in pt): a range
 * listed as one slide shrinks to fit the box instead of splitting.
 */
export function withSize(element, size) {
  if (!size || size === element.style.size) return element;
  return { ...element, style: { ...element.style, size } };
}

/** A text element with a slide's own alignment (a list is left-aligned in a centered box). */
export function withAlign(element, align) {
  if (!align || align === element.style.align) return element;
  return { ...element, style: { ...element.style, align } };
}

/** A slide's main text element: its own width, size and alignment over the theme's. */
export function slideTextElement(slide, element) {
  return withAlign(withSize(withWidth(element, slide.widthDelta), slide.textSize), slide.align);
}

// A list line starts with a short marker: "S – Scripture", "1. Pray", "• Read", "a) Ask"
const LIST_LINE = /^(?:[•·▪◦*-]|\S{1,3}[.)]|\S{1,3}\s*[–—-])\s+\S/;

/** Two or more lines, each starting with a list marker. */
export function isList(text) {
  const lines = plainText(text).split('\n').map(l => l.trim()).filter(Boolean);
  return lines.length >= 2 && lines.every(l => LIST_LINE.test(l));
}

/**
 * One-word last lines: paragraphs (text between line breaks) that wrap and end
 * on a single word.
 */
export function countOrphans(lines) {
  let n = 0;
  lines.forEach((line, i) => {
    if (!line.wrapped && line.words === 1 && i > 0 && lines[i - 1].wrapped) n += 1;
  });
  return n;
}

/** Apply the text box's capitalization (e.g. references set in all caps). */
export function applyCase(text, style) {
  return style.caps ? text.toUpperCase() : text;
}

export function maxLinesFor(element, fontMetrics) {
  return Math.max(1, Math.floor((element.bounds.h + 0.5) / linePitch(element.style, fontMetrics)));
}

/**
 * Balance a short text (a sermon point) over the fewest lines it needs, so
 * the lines come out close to equal length instead of one long line and a
 * stub. Leaves text that already has hard breaks alone.
 */
export function balanceLines(text, maxWidth, measure, style) {
  if (text.includes('\n') || /[{}]/.test(text)) return text;
  const lineCount = wrapLines(text, maxWidth, measure, style).length;
  const words = text.split(/\s+/).filter(Boolean);
  if (lineCount < 2 || lineCount > 4 || words.length > 40) return text;

  const space = measure(' ', style);
  const widths = words.map(w => measure(w, style));
  const span = (a, b) => widths.slice(a, b).reduce((s, w) => s + w, 0) + space * (b - a - 1);

  // Try every way to break into `lineCount` lines; prefer even lines and
  // breaks at phrase boundaries ("…for your life / in his power…")
  let best = null;
  const search = (start, breaks) => {
    if (breaks.length === lineCount - 1) {
      const lines = [...breaks, words.length].map((end, i) => [i ? breaks[i - 1] : 0, end]);
      const lineWidths = lines.map(([a, b]) => span(a, b));
      if (lineWidths.some(w => w > maxWidth)) return;
      let score = Math.max(...lineWidths);
      for (const b of breaks) {
        if (TRAILING_WEAK.has(words[b - 1].toLowerCase())) score += maxWidth * 0.25;
        if (LEADING_PHRASE.has(words[b].toLowerCase())) score -= maxWidth * 0.12;
      }
      if (!best || score < best.score) best = { score, breaks: [...breaks] };
      return;
    }
    for (let b = start + 1; b < words.length; b++) search(b, [...breaks, b]);
  };
  search(0, []);
  if (!best) return text;
  const ends = [...best.breaks, words.length];
  return ends.map((end, i) => words.slice(i ? ends[i - 1] : 0, end).join(' ')).join('\n');
}

// Words a line shouldn't end on, and words that start a phrase
const TRAILING_WEAK = new Set(['a', 'an', 'the', 'of', 'for', 'to', 'in', 'on', 'at', 'by', 'with', 'from', 'and', 'or', 'but', 'his', 'her', 'my', 'your', 'our', 'their', 'its', 'is', 'are', 'will', 'be']);
const LEADING_PHRASE = new Set(['in', 'and', 'but', 'at', 'with', 'by', 'because', 'that', 'so', 'when', 'who', 'which', 'through']);

/**
 * Keep a paragraph from ending on a single word by moving a word or two down
 * with a hard break, the way the operators do by hand: "…in him all things /
 * hold together." Words like "a" or "on" go down with the word after them, so
 * the break never leaves them at a line end ("…even death / on a cross.").
 */
export function avoidShortLastLine(text, maxWidth, measure, style) {
  if (text.includes('\n')) return text;
  const lines = wrapLines(text, maxWidth, measure, style);
  if (lines.length < 2) return text;
  const last = lines[lines.length - 1];
  const prev = lines[lines.length - 2];
  if (last.words !== 1 || prev.words < 4) return text;
  const words = text.split(' ');
  let move = 2;
  while (move < 4 && TRAILING_WEAK.has(words[words.length - move - 1].toLowerCase().replace(/[^a-z]/g, ''))) move += 1;
  const breakAt = words.length - move;
  return words.slice(0, breakAt).join(' ') + '\n' + words.slice(breakAt).join(' ');
}

/**
 * Split a poetic verse too tall for its box into slides, between its lines:
 * the fewest slides that fit, breaking after a line that ends a sentence or
 * clause where it can and keeping the slides close to even.
 * Dimmed runs that cross a break are closed and reopened.
 */
export function splitPoetry(text, maxWidth, maxLines, measure, style) {
  const lines = text.split('\n');
  const rows = lines.map(l => wrapLines(l, maxWidth, measure, style).length);
  const total = rows.reduce((a, b) => a + b, 0);
  if (total <= maxLines || lines.length < 2) return [text];
  const breakCost = line => (/[.?!][’”"]?\}?$/.test(line) ? 0 : /[;:][’”"]?\}?$/.test(line) ? 1 : 3);
  // best[i]: the best way to set the lines from i on
  const best = Array(lines.length + 1).fill(null);
  best[lines.length] = { slides: 0, cost: 0, ends: [] };
  for (let i = lines.length - 1; i >= 0; i--) {
    let height = 0;
    for (let end = i + 1; end <= lines.length; end++) {
      height += rows[end - 1];
      if (height > maxLines && end > i + 1) break; // one line too tall on its own still gets a slide
      const rest = best[end];
      const slides = rest.slides + 1;
      const cost = rest.cost + (end < lines.length ? breakCost(lines[end - 1]) : 0) + (maxLines - height) ** 2 / maxLines;
      if (!best[i] || slides < best[i].slides || (slides === best[i].slides && cost < best[i].cost)) best[i] = { slides, cost, ends: [end, ...rest.ends] };
    }
  }
  let from = 0;
  let dim = false;
  return best[0].ends.map(end => {
    let chunk = (dim ? '{' : '') + lines.slice(from, end).join('\n');
    from = end;
    dim = chunk.lastIndexOf('{') > chunk.lastIndexOf('}');
    if (dim) chunk += '}';
    return chunk;
  });
}

/**
 * Split text that is too tall for the box into chunks that fit, breaking
 * between sentences when possible, then between clauses, then between words.
 */
export function splitToFit(text, maxWidth, maxLines, measure, style) {
  const fits = t => wrapLines(t, maxWidth, measure, style).length <= maxLines;
  if (fits(text)) return [text];
  const flat = text.replace(/\n/g, ' ');
  for (const pattern of [/(?<=[.?!][’”"]?)\s+/, /(?<=[;:,—][’”"]?)\s*/, /\s+/]) {
    const pieces = flat.split(pattern).filter(Boolean);
    if (pieces.length < 2) continue;
    const chunks = [];
    let cur = '';
    let ok = true;
    for (const p of pieces) {
      const joiner = cur && !cur.endsWith('—') ? ' ' : '';
      const candidate = cur ? cur + joiner + p : p;
      if (fits(candidate)) {
        cur = candidate;
      } else {
        if (!cur || !fits(p)) {
          ok = false;
          break;
        }
        chunks.push(cur);
        cur = p;
      }
    }
    if (ok) {
      if (cur) chunks.push(cur);
      return chunks;
    }
  }
  return [text];
}

/** Per-character dim flags for text with {dim} markup: { chars: string, dim: boolean[] }. */
function dimFlags(text) {
  let chars = '';
  const dim = [];
  for (const run of parseRuns(text)) {
    chars += run.text;
    for (let i = 0; i < run.text.length; i++) dim.push(run.dim);
  }
  return { chars, dim };
}

function fromFlags(chars, flags) {
  // Spaces and line breaks take the dim state of the words on both sides, so braces hug words
  const dim = flags.map((d, i) => (/\s/.test(chars[i]) ? !!(flags[i - 1] && flags[i + 1]) : d));
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    if (dim[i] && !dim[i - 1]) out += '{';
    out += chars[i];
    if (dim[i] && !dim[i + 1]) out += '}';
  }
  return out;
}

/** True if every character between plain-text offsets start and end is dimmed. */
export function isAllDim(text, start, end) {
  const { chars, dim } = dimFlags(text);
  let any = false;
  for (let i = start; i < end; i++) {
    if (/\s/.test(chars[i])) continue; // a double-click can pick up the space after a word
    if (!dim[i]) return false;
    any = true;
  }
  return any;
}

/** Dim (or undim) the characters between plain-text offsets start and end. */
export function setDim(text, start, end, value) {
  const { chars, dim } = dimFlags(text);
  for (let i = Math.max(0, start); i < Math.min(chars.length, end); i++) {
    dim[i] = value;
  }
  return fromFlags(chars, dim);
}

/** Part of a text between plain-text offsets, keeping its {dim} markup. */
export function sliceText(text, start, end) {
  const { chars, dim } = dimFlags(text);
  return fromFlags(chars.slice(start, end), dim.slice(start, end));
}
