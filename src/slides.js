/**
 * Turn parsed request entries into slides, in sermon order.
 *
 * Slide shape:
 * {
 *   id, kind: 'scripture' | 'quote' | 'point' | 'text' | 'blank' | 'placeholder',
 *   layout: theme layout key ('scripture' | 'point'), or null for placeholders,
 *   group: id shared by slides made from one request entry,
 *   text: slide text (see layout.js for \n and {dim} markup),
 *   reference: reference line (scripture), or the author (quote),
 *   ref: { bookId, chapter, verse, translation, label, sourceTranslation } for
 *        scripture slides (translation is a Bolls code; label is the reference
 *        without translation; sourceTranslation is what the request file used),
 *   manuscript: the request file's text of that verse (scripture),
 *   verseText: the manuscript's text of that verse (scripture),
 *   parts: how many slides one verse was split across (scripture),
 *   source: the text before automatic line breaks, for re-layout,
 *   cues: production cues carried as ProPresenter notes,
 *   checks: things the operator should look at, shown as badges,
 *   edited: true once the operator changes the text by hand
 * }
 */

import { staffTitle } from './team.js';
import { isWorshipDeck, worshipSection } from './worship.js';
import { parseReference, formatReference, splitVerses, poeticLines, isPoeticBook, passageVerses, smartQuotes, translationName } from './bible.js';
import { isWorshipLayouts, fitWorship, textFormat, formatText } from './worship-layout.js';
import { wrapLines, maxLinesFor, balanceLines, avoidShortLastLine, splitToFit, splitPoetry, textArea, applyCase, countOrphans, withSize, isList } from './layout.js';

let nextId = 1;
export function newId() {
  return `s${Date.now().toString(36)}${(nextId++).toString(36)}`;
}

export const KIND_LABELS = {
  scripture: 'Scripture',
  quote: 'Quote',
  point: 'Point',
  text: 'Text',
  nameplate: 'Nameplate',
  blank: 'Blank',
  placeholder: 'Placeholder',
};

export function layoutForKind(kind) {
  if (kind === 'scripture' || kind === 'quote') return 'scripture';
  if (kind === 'placeholder') return null;
  if (kind === 'nameplate') return 'nameplate';
  return 'point';
}

/**
 * The nameplate (themes that have one): the communicator's name, with their
 * staff title from watermark.org/team in the second box (blank when they
 * aren't listed there). The name comes from the request file's header.
 */
export function nameplateSlide(header = {}) {
  const name = (header.communicator || '').trim();
  return makeSlide('nameplate', { text: name, source: name, reference: staffTitle(name) });
}

/** Strip the outer quote marks a manuscript puts around a quote. */
function stripOuterQuotes(text) {
  return text.trim().replace(/^[“"‘']+/, '').replace(/[”"’']+$/, '').trim();
}

/**
 * A quote written author first with a dash and no quote marks, as the
 * listener sometimes sends it: "C. S. Lewis - Now, as a literary historian…".
 * The author part must look like a name (a few capitalized words or initials)
 * and the rest must be long, so a point like "Step 1 - Pray" isn't taken for one.
 */
export function authorFirstQuote(value) {
  const m = value.match(/^((?:[A-Z][\w’'.]*\.?\s?){1,5}?)\s+[–—-]\s+(.+)$/);
  if (!m) return null;
  const author = m[1].trim();
  const text = stripOuterQuotes(m[2]);
  if (author.length > 40 || /\d/.test(author) || text.split(/\s+/).length < 12) return null;
  return { text, author };
}

/** "“Quote…” – Charles Swindoll" -> { text, author } */
export function splitQuote(value) {
  const named = authorFirstQuote(value);
  if (named) return named;
  const m = value.match(/^(.*\S)\s+[–—-]\s+([^–—]+)$/);
  if (m) return { text: stripOuterQuotes(m[1]), author: m[2].trim() };
  // Author first: St. Augustine: “Man’s Maker was made man…”
  const first = value.match(/^([^“”"]{2,60}?):\s*([“"].*)$/);
  if (first) return { text: stripOuterQuotes(first[2]), author: first[1].trim() };
  return { text: stripOuterQuotes(value), author: '' };
}

function makeSlide(kind, fields) {
  return {
    id: newId(),
    kind,
    layout: layoutForKind(kind),
    group: fields.group || newId(),
    text: '',
    reference: '',
    ref: null,
    source: fields.text || '',
    cues: [],
    checks: [],
    edited: false,
    ...fields,
  };
}

/** "Romans 8:18" + NIV2011 -> "Romans 8:18 (NIV)". The ESV, Sunday's default, isn't named. */
export function scriptureReference(label, translation) {
  return translation && translation !== 'ESV' ? `${label} (${translationName(translation)})` : label;
}

/**
 * A slide's reference as labels show it (ProPresenter slide and group labels,
 * grid, proof sheet): a non-ESV translation is named there, never on the slide.
 */
export function referenceLabel(slide) {
  return slide.kind === 'scripture' && slide.ref ? scriptureReference(slide.reference, slide.ref.translation) : slide.reference;
}

/**
 * Rebuild a passage's slides in another translation, one slide per verse
 * (before automatic line breaks). `verses` is [{ n, text }]; a verse with no
 * text becomes a "text needed" slide. Cues stay on the first slide, except
 * `endCues` (cues after the sermon's last entry), which stay on the last.
 */
export function passageSlides(first, verses, translation, cues, endCues = []) {
  const reference = first.ref.label;
  // Cues that came after the passage (the sermon's last cues) stay on its last slide
  const lead = [...cues];
  for (const c of endCues) {
    const at = lead.indexOf(c);
    if (at >= 0) lead.splice(at, 1);
  }
  const last = verses.length - 1;
  return verses.map((v, i) => makeSlide('scripture', {
    group: first.group,
    text: v.text,
    verseText: v.text,
    manuscript: v.manuscript,
    reference,
    ref: { ...first.ref, verse: v.n, translation },
    cues: [...(i === 0 ? lead : []), ...(i === last ? endCues : [])],
    ...(i === last && endCues.length ? { endCues: [...endCues] } : {}),
    checks: i === 0 ? first.checks.filter(c => !(typeof c === 'object' && c.esv)) : [],
    needsText: !v.text,
    ...(first.section ? { section: first.section } : {}),
    ...(first.format ? { format: first.format } : {}),
  }));
}

/**
 * The verses a passage's slides cover, for the editor's Verses boxes:
 * { from, to }, or null when they can't be changed there (a passage across
 * two chapters, or a whole chapter with no text yet).
 */
export function passageRange(slides, group) {
  const first = slides.find(s => s.group === group && s.kind === 'scripture' && s.ref);
  if (!first || first.ref.verse == null || (first.ref.endChapter ?? first.ref.chapter) !== first.ref.chapter) return null;
  const from = parseReference(first.ref.label)?.startVerse ?? first.ref.verse;
  return { from, to: Math.max(first.ref.endVerse ?? from, from) };
}

/**
 * Change the verses a passage covers ("John 1:1-4" to 1-5). Verses that stay
 * keep their slides, edits included; new ones come from `chapter`
 * ([{ verse, text }], or null for "text needed" slides) and go through `layout`.
 * Cues on a slide that goes move to the passage's nearest slide. `wholeChapter`
 * drops the verse numbers from the label, as a worship deck does.
 */
export function changePassageRange(slides, group, from, to, chapter, { layout = x => x, wholeChapter = false } = {}) {
  const old = passageRange(slides, group);
  const own = slides.filter(s => s.group === group && s.kind === 'scripture' && s.ref);
  if (!old || !own.length) return slides;
  const oldRef = own[0].ref;
  const oldLabel = oldRef.label;
  const { startPart, endPart, ...plain } = oldRef;
  // A verse letter goes when that end of the passage moves
  const parts = { ...(startPart && from === old.from ? { startPart } : {}), ...(endPart && to === old.to ? { endPart } : {}) };
  const parsed = parseReference(oldLabel);
  let label = formatReference({ ...parsed, startVerse: from, endVerse: to, startPart: undefined, endPart: undefined, ...parts });
  if (wholeChapter) label = label.replace(/:\d+(?:[-–]\d+)?$/, '');
  const ref = { ...plain, ...parts, label, endVerse: to };
  const base = { ...own[0], checks: [], ref };
  const textOf = (a, b) => passageVerses(chapter || [], { ...parts, startVerse: from, endVerse: to }, a, b).map(v => v.text).filter(Boolean).join(' ');
  const build = (n, end = n) => layout(passageSlides(base, [{ n, text: textOf(n, end), manuscript: '' }], oldRef.translation, []))
    .map(s => ({ ...s, fetched: true }));

  // A range kept on one slide is written again as a whole
  if (oldRef.oneSlide) {
    const made = build(from, to);
    const cues = own.flatMap(s => s.cues);
    const endCues = own.flatMap(s => s.endCues || []);
    made[0].cues = cues.filter(c => made.length === 1 || !endCues.includes(c));
    if (endCues.length) {
      const last = made[made.length - 1];
      if (made.length > 1) last.cues = [...last.cues, ...endCues];
      last.endCues = endCues;
    }
    const at = slides.indexOf(own[0]);
    const rest = slides.filter(s => !own.includes(s));
    rest.splice(at, 0, ...made);
    return rest;
  }

  // A verse shown in half is written again when the passage now runs past it
  const halved = n => (startPart && n === old.from && from !== old.from) || (endPart && n === old.to && to !== old.to);
  const inRange = s => s.ref.verse >= from && s.ref.verse <= to;
  const out = [];
  const first = own[0];
  const last = own[own.length - 1];
  const rewritten = new Set();
  let carried = []; // cues waiting for the passage's next slide
  let lastKept = null;
  const keep = s => {
    if (carried.length) s = { ...s, cues: [...carried, ...s.cues] };
    carried = [];
    out.push(s);
    lastKept = s;
  };
  const addVerses = (a, b) => { for (let n = a; n <= b; n++) build(n).forEach(keep); };
  let endCues = [];
  for (const s of slides) {
    if (!own.includes(s)) {
      out.push(s);
      continue;
    }
    if (s === first) addVerses(from, Math.min(old.from - 1, to));
    const ends = s.endCues || [];
    endCues.push(...ends);
    const cues = s.cues.filter(c => !ends.includes(c));
    if (!inRange(s)) carried.push(...cues);
    else if (halved(s.ref.verse)) {
      carried.push(...cues);
      if (!rewritten.has(s.ref.verse)) addVerses(s.ref.verse, s.ref.verse);
      rewritten.add(s.ref.verse);
    } else {
      keep({ ...s, cues, endCues: undefined, reference: s.reference === oldLabel ? label : s.reference, ref: { ...ref, verse: s.ref.verse } });
    }
    if (s === last) addVerses(Math.max(old.to + 1, from), to);
  }
  if (lastKept) {
    lastKept = out.find(s => s.id === lastKept.id);
    lastKept.cues = [...lastKept.cues, ...carried, ...endCues];
    if (endCues.length) lastKept.endCues = endCues;
  }
  return out;
}

/**
 * Build slides from a parsed request file. Line breaks and long-verse splits
 * need font measurement, so they happen afterwards in `layoutSlides`.
 */
export function buildSlides(parsed) {
  const translation = parsed.header.translation || 'ESV';
  const worship = isWorshipDeck(parsed.header);
  const slides = [];
  let pendingCues = [];
  // A worship deck's song or moment: every passage under its cue belongs to it
  let section = null;

  const add = slide => {
    slide.cues.push(...pendingCues);
    pendingCues = [];
    if (section) slide.section = section;
    slides.push(slide);
  };

  parsed.entries.forEach((entry, index) => {
    const group = `e${index}`;
    if (entry.type === 'cue') {
      pendingCues.push(entry.value);
      const found = worship && worshipSection(entry.value);
      if (found) section = { id: `w${index}`, ...found };
      return;
    }
    if (entry.type === 'point' || entry.type === 'text') {
      // "Emery SOAP Picture (attached)": an image from the manuscript, not words for the screen
      const attached = entry.value.match(/^(.*?)\s*\((?:attached|see attached)\)\s*$/i);
      if (attached) {
        add(makeSlide('placeholder', { group, layout: null, text: attached[1], source: attached[1], checks: [...entry.checks] }));
        return;
      }
      // "Text: C. S. Lewis - Now, as a literary historian…" is a quote
      const named = entry.type === 'text' && authorFirstQuote(smartQuotes(entry.value));
      if (named) {
        add(makeSlide('quote', { group, text: named.text, reference: named.author, checks: [...entry.checks] }));
        return;
      }
      add(makeSlide(entry.type, { group, text: smartQuotes(entry.value), checks: [...entry.checks] }));
      return;
    }
    if (entry.type === 'quote') {
      const q = splitQuote(smartQuotes(entry.value));
      const checks = [...entry.checks];
      if (!q.author) checks.push('No author found (“quote” – Name, or Name: “quote”).');
      add(makeSlide('quote', { group, text: q.text, reference: q.author, checks }));
      return;
    }
    if (entry.type === 'scripture') {
      const ref = parseReference(entry.value, translation);
      if (!ref) {
        add(makeSlide('scripture', {
          group,
          text: entry.lines.join(' '),
          reference: entry.value,
          checks: [`Couldn't read the reference "${entry.value}".`, ...entry.checks],
        }));
        return;
      }
      const split = entry.lines.length
        ? splitVerses(entry.lines.join(' '), ref)
        : { verses: [], startVerse: ref.startVerse, endVerse: ref.endVerse, warnings: ['No verse text in the request file; fetch it from Bolls.'] };
      // Text that starts "24b …" quotes the second half of verse 24: the label says so
      const shownRef = { ...ref, startVerse: split.startVerse, endVerse: split.endVerse, ...(split.verses[0]?.part === 'b' ? { startPart: 'b' } : {}) };
      const label = formatReference(shownRef);
      const reference = label; // the translation goes in the label, not on the slide
      let verses = split.verses.length ? split.verses : [{ n: ref.startVerse, text: '' }];
      // A slide-by-slide list puts the whole range on one slide (it may still split if too tall)
      if (entry.oneSlide) verses = [{ n: verses[0].n, text: verses.map(v => v.text).filter(Boolean).join(' ') }];
      verses.forEach((v, i) => {
        add(makeSlide('scripture', {
          group,
          text: v.text,
          verseText: v.text, // the manuscript's verse, for checking against the ESV
          reference,
          ref: { bookId: ref.bookId, chapter: ref.chapter, verse: v.n, translation: ref.translation, label, sourceTranslation: ref.translation, endChapter: ref.endChapter, endVerse: split.endVerse, ...(shownRef.startPart ? { startPart: shownRef.startPart } : {}), ...(ref.endPart ? { endPart: ref.endPart } : {}), ...(entry.oneSlide ? { oneSlide: true } : {}) },
          manuscript: v.text,
          // Entry-level notes only on the entry's first slide
          checks: i === 0 ? [...entry.checks, ...split.warnings] : [],
          needsText: !v.text,
        }));
      });
    }
  });

  // Cues after the last slide ride on the last slide
  // Cues after the last entry ride on the last slide; remember which, so a
  // passage rebuilt later (fetched text, another translation) keeps them at its end
  if (pendingCues.length && slides.length) {
    const last = slides[slides.length - 1];
    last.cues.push(...pendingCues);
    last.endCues = [...pendingCues];
  }
  return slides;
}

/** Point layouts by line count: 'point' is one line, then 'point2', 'point3'... */
export const POINT_LAYOUT = /^point(\d*)$/;
const pointKey = n => (n <= 1 ? 'point' : `point${n}`);

/**
 * Themes with a template per line count (Sunday Generic: One, Two, Three and
 * Four Line) pick the one that fits: the text is balanced in the one-line
 * template's box, and its line count picks the template. A template with a
 * smaller font (Four Line) re-balances in its own box. Returns null for themes
 * with a single point template.
 */
export function pointByLines(slide, source, layouts, measure) {
  if (!layouts.point2 || !POINT_LAYOUT.test(slide.layout || '')) return null;
  let most = 1;
  while (layouts[pointKey(most + 1)]) most += 1;
  const balance = el => balanceLines(source, textArea(el).w, measure, el.style);
  const lines = (t, el) => wrapLines(t, textArea(el).w, measure, el.style).length;
  const one = layouts.point.text;
  const n = Math.min(lines(balance(one), one), most);
  const el = layouts[pointKey(n)].text;
  const text = balance(el);
  return { ...slide, layout: pointKey(n), text, overflow: lines(text, el) > most };
}

/**
 * Apply automatic line breaks and split verses too long for one slide.
 * Slides the operator edited by hand are left as they are.
 *
 * @param slides     slide list (not modified)
 * @param layouts    resolved theme layouts
 * @param measure    (str, style) -> width in px
 * @param metricsFor (style) -> { ascent, descent, lineGap? } in px
 */
export function layoutSlides(slides, layouts, measure, metricsFor) {
  const out = [];
  const worship = isWorshipLayouts(layouts);
  for (let slide of slides) {
    // A second column only exists in the Worship Scripture theme: elsewhere it joins the first
    if (slide.text2 != null && !layouts[slide.layout]?.text2) {
      slide = { ...slide, text: slide.edited ? [slide.text, slide.text2].filter(Boolean).join(' ') : slide.text, text2: undefined, boxHeight: undefined };
    }
    if (slide.boxHeight && !layouts[slide.layout]?.maxHeight) slide = { ...slide, boxHeight: undefined };
    if (slide.edited || !slide.layout || slide.kind === 'blank' || slide.kind === 'nameplate') {
      out.push(slide);
      continue;
    }
    if (worship && slide.kind === 'scripture') {
      // A long Moment passage carries on to more slides: cues on the first,
      // the sermon's closing cues on the last
      const parts = fitWorship(slide, layouts, measure, metricsFor);
      const last = parts.length - 1;
      parts.forEach((part, i) => out.push(last ? {
        ...part,
        id: i === 0 ? slide.id : newId(),
        cues: i === 0 ? (last && slide.endCues ? slide.cues.filter(c => !slide.endCues.includes(c)) : slide.cues) : i === last ? slide.endCues || [] : [],
        checks: i === 0 ? slide.checks : [],
        ...(i === last ? {} : { endCues: undefined }),
      } : part));
      continue;
    }
    const el = layouts[slide.layout].text;
    const width = textArea(el).w;
    const style = el.style;
    const source = slide.source || slide.text;

    if (slide.kind === 'point' || slide.kind === 'text') {
      out.push(pointByLines(slide, source, layouts, measure) || { ...slide, text: balanceLines(source, width, measure, style) });
      continue;
    }

    // A range listed as one slide (Slide N: lines) shrinks to fit rather than splitting
    if (slide.kind === 'scripture' && slide.ref?.oneSlide) {
      out.push(shrinkToFit(slide, layouts[slide.layout].text, measure, metricsFor));
      continue;
    }

    // Poetry or prose: the book's own form, unless the operator picked one
    const poetic = slide.kind === 'scripture' && slide.ref && textFormat(slide, layouts) === 'poetry';
    // A slide from a split poetic verse keeps the lines it was given
    let text = poetic ? (slide.parts > 1 && source.includes('\n') ? source : poeticLines(source)) : slide.format === 'prose' ? formatText(source, 'prose') : source;
    const maxLines = maxLinesFor(el, metricsFor(style));
    const chunks = poetic ? splitPoetry(text, width, maxLines, measure, style) : splitToFit(text, width, maxLines, measure, style);
    chunks.forEach((chunk, i) => {
      // A justified box avoids one-word last lines by width (fitRunWidths), not a line break,
      // which would leave a short unstretched line in the middle of the block
      let t = poetic || style.align === 'justify' ? chunk : avoidShortLastLine(chunk, width, measure, style);
      const tooTall = wrapLines(t, width, measure, style).length > maxLines;
      out.push({
        ...slide,
        id: i === 0 ? slide.id : newId(),
        source: chunks.length > 1 ? chunk : source,
        text: t,
        cues: i === 0 ? slide.cues : [],
        checks: i === 0 ? slide.checks : [],
        parts: chunks.length,
        overflow: tooTall,
      });
    });
  }
  return out;
}

// Justified scripture: the most a run of slides may grow or shrink, as a share
// of the box width, and the step between widths tried (px at 4K)
const MAX_WIDTH_CHANGE = 0.05;
const WIDTH_STEP = 6;
const runWidthCache = new Map();

/**
 * Give each run of back-to-back scripture slides in a justified box one shared
 * width (slide.widthDelta): the smallest change, wider or narrower, that leaves
 * the fewest one-word last lines without making any slide too tall. A run's
 * width depends only on its automatic text, so typing on a slide never moves
 * it; slides edited by hand follow their run. Changes slides in place.
 */
export function fitRunWidths(slides, layouts, measure, metricsFor) {
  // Worship Scripture sets its own boxes (columns, taller boxes), so it's left out
  const inRun = s => s.kind === 'scripture' && !s.textSize && s.layout && !isWorshipLayouts(layouts) && layouts[s.layout]?.text.style.align === 'justify';
  let i = 0;
  while (i < slides.length) {
    if (!inRun(slides[i])) {
      if (slides[i].widthDelta && slides[i].kind === 'scripture') slides[i].widthDelta = 0; // e.g. after switching to a left-aligned theme
      i += 1;
      continue;
    }
    let j = i;
    while (j < slides.length && inRun(slides[j]) && slides[j].layout === slides[i].layout) j += 1;
    const run = slides.slice(i, j);
    const el = layouts[run[0].layout].text;
    const auto = run.filter(s => !s.edited);
    if (auto.length) {
      const key = `${run[0].layout}|${textArea(el).w}|${auto.map(s => s.text).join('\u0001')}`;
      if (!runWidthCache.has(key)) runWidthCache.set(key, bestRunWidth(auto, el, measure, metricsFor));
      const delta = runWidthCache.get(key);
      for (const s of run) s.widthDelta = delta;
      const maxLines = maxLinesFor(el, metricsFor(el.style));
      for (const s of auto) s.overflow = wrapLines(applyCase(s.text, el.style), textArea(el).w + delta, measure, el.style).length > maxLines;
    }
    i = j;
  }
  return slides;
}

function bestRunWidth(run, el, measure, metricsFor) {
  const style = el.style;
  const base = textArea(el).w;
  const maxLines = maxLinesFor(el, metricsFor(style));
  const texts = run.map(s => applyCase(s.text || '', style));
  const tooTallAlready = texts.map(t => wrapLines(t, base, measure, style).length > maxLines);
  const limit = Math.floor((base * MAX_WIDTH_CHANGE) / WIDTH_STEP) * WIDTH_STEP;
  // 0, then -6, +6, -12, +12, ... so the smallest change wins a tie
  const deltas = [0];
  for (let d = WIDTH_STEP; d <= limit; d += WIDTH_STEP) deltas.push(-d, d);
  let best = 0;
  let bestOrphans = Infinity;
  for (const d of deltas) {
    let orphans = 0;
    let fits = true;
    texts.forEach((t, k) => {
      const lines = wrapLines(t, base + d, measure, style);
      if (lines.length > maxLines && !tooTallAlready[k]) fits = false;
      orphans += countOrphans(lines);
    });
    if (fits && orphans < bestOrphans) {
      best = d;
      bestOrphans = orphans;
      if (!orphans) break;
    }
  }
  return best;
}

// The smallest a one-slide range may shrink to, as a share of the theme's size
const MIN_TEXT_SCALE = 0.6;

/**
 * Fit a whole range on one slide at the largest font size (whole points) where
 * it isn't too tall; slide.textSize records it when smaller than the theme's.
 */
function shrinkToFit(slide, el, measure, metricsFor) {
  const source = slide.format ? formatText(slide.source || slide.text, slide.format) : slide.source || slide.text;
  const base = el.style.size;
  const width = textArea(el).w;
  for (let size = base; size >= Math.round(base * MIN_TEXT_SCALE); size -= 1) {
    const sized = withSize(el, size);
    const text = sized.style.align === 'justify' ? source : avoidShortLastLine(source, width, measure, sized.style);
    if (wrapLines(applyCase(text, sized.style), width, measure, sized.style).length <= maxLinesFor(sized, metricsFor(sized.style))) {
      return { ...slide, text, textSize: size === base ? undefined : size, parts: 1, overflow: false };
    }
  }
  return { ...slide, text: source, textSize: Math.round(base * MIN_TEXT_SCALE), parts: 1, overflow: true };
}

/**
 * Lists on point and text slides (lines like "S – Scripture"): left-aligned,
 * in a box narrowed to the widest line and kept centered, so the block sits in
 * the middle of the bar. Worked out from the current text, so a list typed in
 * the editor is set the same way. With a template per line count (Sunday
 * Generic) it takes the first one its lines fit at full size: four list lines
 * fit the One Line template's 116pt (as built by hand on Nov 29), so the Four
 * Line template's smaller 108pt isn't needed. Changes slides in place.
 */
export function fitLists(slides, layouts, measure, metricsFor) {
  for (const s of slides) {
    if ((s.kind !== 'point' && s.kind !== 'text') || !s.layout || !layouts[s.layout]) continue;
    if (!isList(s.text || '')) {
      if (s.align) {
        s.align = undefined;
        s.widthDelta = 0;
      }
      continue;
    }
    if (layouts.point2 && POINT_LAYOUT.test(s.layout)) {
      const count = (s.text || '').split('\n').filter(l => l.trim()).length;
      let n = 1;
      while (layouts[pointKey(n + 1)] && count > maxLinesFor(layouts[pointKey(n)].text, metricsFor(layouts[pointKey(n)].text.style))) n += 1;
      s.layout = pointKey(n);
    }
    const el = layouts[s.layout].text;
    const style = { ...el.style, align: 'left' };
    const widest = Math.max(...wrapLines(applyCase(s.text, style), Infinity, measure, style).map(l => l.width));
    // A few px of slack so ProPresenter doesn't wrap the widest line
    s.widthDelta = Math.min(0, Math.ceil(widest) + 4 - textArea(el).w);
    s.align = 'left';
  }
  return slides;
}

