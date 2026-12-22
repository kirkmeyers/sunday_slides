/**
 * ProPresenter 7 (.probundle) export with live text.
 *
 * Each slide is built from the theme's own template slide: its text boxes,
 * fonts and content bar are copied from the theme file and only the text is
 * replaced, so the result matches a hand-built deck and stays editable in
 * ProPresenter. The presentation wrapper (cues, groups, arrangement, notes)
 * follows porch_slides' exporter, which Pro 3 already imports.
 */

import JSZip from 'jszip';
import {
  decode, encode, get, getMessage, setField, asInt,
  stringField, messageField, varintField, doubleField, floatField,
} from './protobuf.js';
import { parseRuns } from './layout.js';
import { slideBoxes, boxText, dividerBounds, frameBounds } from './worship-layout.js';
import { nameplateFit, OPERATOR_BUILD } from './nameplate.js';
import { KIND_LABELS, referenceLabel } from './slides.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function generateUUID() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().toUpperCase();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16).toUpperCase();
  });
}

const uuidField = (field, uuid) => messageField(field, [stringField(1, uuid)]);
const colorField = (field, [r, g, b, a = 1]) =>
  messageField(field, [floatField(1, r), floatField(2, g), floatField(3, b), floatField(4, a)]);

// --- RTF -----------------------------------------------------------------

function escapeRtf(text) {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '{') out += '\\{';
    else if (ch === '}') out += '\\}';
    else if (ch === '\n') out += '\\\n'; // Cocoa RTF line break, as ProPresenter writes it
    else if (code > 127) {
      if (code > 0xffff) {
        // Surrogate pair, each half as a signed 16-bit \u
        const s = String.fromCodePoint(code);
        for (const unit of [s.charCodeAt(0), s.charCodeAt(1)]) out += `\\uc0\\u${unit > 32767 ? unit - 65536 : unit} `;
      } else {
        out += `\\uc0\\u${code > 32767 ? code - 65536 : code} `;
      }
    } else out += ch;
  }
  return out;
}

/**
 * Put new text into a template text box's RTF, keeping its fonts, colors and
 * paragraph settings. Dimmed runs ({...} markup) get an extra color: the text
 * color at `dimOpacity` over black, or with `alpha` (themes with dark text on
 * a light background) the text color itself, see-through: Cocoa RTF takes the
 * opacity as a fourth value in the expanded color table.
 */
export function fillRtf(templateRtf, text, dimOpacity = 0.4, alpha = false) {
  const marker = '\\partightenfactor0';
  const at = templateRtf.indexOf(marker);
  let head = templateRtf.slice(0, at + marker.length);
  const rest = templateRtf.slice(at + marker.length);
  const lead = rest.match(/^\s*/)[0];
  const prefix = rest.slice(lead.length).match(/^(?:\\[A-Za-z]+-?\d* ?\n?)*/)[0];
  const baseCf = (prefix.match(/\\cf(\d+)/) || [])[1] || '0';

  const runs = parseRuns(text);
  let body = '';
  if (runs.some(r => r.dim)) {
    const colors = [...head.matchAll(/\\red(\d+)\\green(\d+)\\blue(\d+)/g)];
    const base = colors[+baseCf - 1] || [null, 255, 255, 255];
    const dim = [1, 2, 3].map(i => Math.round(+base[i] * (alpha ? 1 : dimOpacity)));
    const dimIndex = colors.length + 1;
    head = head.replace(/(\{\\colortbl;[^}]*)\}/, `$1\\red${dim[0]}\\green${dim[1]}\\blue${dim[2]};}`);
    const pct = dim.map(c => Math.round((c / 255) * 100000));
    head = head.replace(/(\{\\\*\\expandedcolortbl;[^}]*)\}/, `$1\\cssrgb\\c${pct[0]}\\c${pct[1]}\\c${pct[2]}${alpha ? `\\c${Math.round(dimOpacity * 100000)}` : ''};}`);
    for (const r of runs) body += r.dim ? `\\cf${dimIndex} ${escapeRtf(r.text)}\\cf${baseCf} ` : escapeRtf(r.text);
  } else {
    body = escapeRtf(runs.map(r => r.text).join(''));
  }
  return `${head}${lead}${prefix}${body}}`;
}

/** Plain-text slide notes as RTF. */
export function notesRtf(text) {
  return (
    '{\\rtf1\\ansi\\ansicpg1252\\cocoartf2761\n\\cocoatextscaling0\\cocoaplatform0' +
    '{\\fonttbl\\f0\\fswiss\\fcharset0 Helvetica;}\n{\\colortbl;\\red255\\green255\\blue255;}\n' +
    '{\\*\\expandedcolortbl;;}\n\\pard\\tx560\\pardirnatural\\partightenfactor0\n\n\\f0\\fs24 \\cf0 ' +
    escapeRtf(text) + '}'
  );
}

// --- Slide elements --------------------------------------------------------

/** A URL message pointing at a file inside the bundle (as porch_slides writes it). */
function bundleUrl(field, relPath) {
  return messageField(field, [
    varintField(3, 1), // platform: macOS
    stringField(2, relPath),
    messageField(4, [varintField(1, 10), stringField(2, relPath)]), // root: show
  ]);
}

/** Point an element's image fill at the copy we put in the bundle. */
export function relinkImageFill(el, fileName) {
  const fillF = get(el, 9);
  if (!fillF || !fileName) return el;
  let fill = decode(fillF.value);
  const mediaF = get(fill, 3);
  if (!mediaF) return el;
  let media = decode(mediaF.value);
  const rel = `Media/Assets/${fileName}`;
  media = setField(media, bundleUrl(2, rel));
  const props = getMessage(media, 5);
  const fileProps = props && getMessage(props, 2);
  if (fileProps) {
    const newProps = setField(props, messageField(2, setField(fileProps, bundleUrl(1, rel))));
    media = setField(media, messageField(5, newProps));
  }
  fill = setField(fill, messageField(3, media));
  return setField(el, messageField(9, fill));
}

/**
 * Copy a template Slide.Element, replacing its text (if given) and relinking images.
 * The template's per-range attributes (Text.attributes 13) are sized for its
 * sample text, so they're dropped. ProPresenter shows all caps only over a
 * capitalization range, not from the box setting alone, so an all-caps box
 * gets one range over the new text (`length`, UTF-16).
 */
function buildElement(element, newRtf, length = 0, bounds = null) {
  let se = decode(element.raw);
  let el = decode(get(se, 1).value);
  if (bounds) {
    // A justified scripture box set a little wider or narrower for this slide
    el = setField(el, messageField(3, [
      messageField(1, [doubleField(1, bounds.x), doubleField(2, bounds.y)]),
      messageField(2, [doubleField(1, bounds.w), doubleField(2, bounds.h)]),
    ]));
  }
  if (newRtf != null) {
    let text = setField(decode(get(el, 13).value), { field: 5, wire: 2, value: encoder.encode(newRtf) });
    const attrsF = get(text, 3);
    if (attrsF) {
      const all = decode(attrsF.value);
      const attrs = all.filter(f => f.field !== 13);
      // ...except the text's "original font", which goes back over the new text.
      // Applying a theme in ProPresenter restores it; without it, Crimson (a font
      // with a line gap) came in with its text set low
      const original = all.filter(f => f.field === 13).map(f => get(decode(f.value), 12)).find(Boolean);
      if (original && length) attrs.push(messageField(13, [messageField(1, [varintField(2, length)]), original]));
      if (asInt(get(attrs, 2)) === 1 && length) {
        attrs.push(messageField(13, [messageField(1, [varintField(2, length)]), varintField(2, 1)]));
      }
      text = setField(text, messageField(3, attrs));
    }
    el = setField(el, messageField(13, text));
  }
  if (element.image) el = relinkImageFill(el, element.image);
  se = setField(se, messageField(1, el));
  return encode(se);
}

/**
 * Give every UUID inside a copied template fresh values, consistently. Pass
 * one map for a whole slide: a box linked to another (Worship Scripture's
 * right half follows the left) names that box by UUID, so both must change alike.
 */
function freshUuids(bytes, map = new Map()) {
  // Read bytes 1:1 as Latin-1 so binary fields survive; UUID strings are
  // fixed-length ASCII, so swapping them keeps every length prefix valid.
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const replaced = s.replace(/[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/g, u => {
    if (!map.has(u)) map.set(u, generateUUID());
    return map.get(u);
  });
  const out = new Uint8Array(replaced.length);
  for (let i = 0; i < replaced.length; i++) out[i] = replaced.charCodeAt(i);
  return out;
}

function buildBaseSlide(slide, layouts, size, dimOpacity, measure, metrics, dimAlpha) {
  const fields = [];
  const layout = slide.layout ? layouts[slide.layout] : null;
  if (layout) {
    const fit = nameplateFit(slide, layout, measure);
    const boxes = new Map(slideBoxes(slide, layout, measure).map(b => [b.element, b]));
    const dividers = dividerBounds(slide, layout, measure, metrics);
    const frames = frameBounds(slide, layout, measure);
    const uuids = new Map(); // shared across the slide's boxes, so links between them hold
    for (const element of layout.slide.elements) {
      let rtf = null;
      let text = null;
      const box = boxes.get(element);
      if (box) {
        text = boxText(slide, box.field);
        rtf = fillRtf(element.rtf, text, dimOpacity, dimAlpha);
        if (box.field !== 'reference') {
          // A range shrunk to fit one slide: RTF sizes are in half-points
          if (slide.textSize) rtf = rtf.replace(/\\fs\d+/g, `\\fs${Math.round(slide.textSize * 2)}`);
          // A list: left-aligned lines (the box is narrowed and centered below)
          if (slide.align === 'left') rtf = rtf.replace(/\\q[cjr](?![a-z])/g, '\\ql');
        }
      } else if (layout.clear?.has(element)) {
        text = '';
        rtf = fillRtf(element.rtf, '', dimOpacity);
      }
      const length = text ? parseRuns(text).reduce((n, r) => n + r.text.length, 0) : 0;
      // Always written: a slide's width change, a layout's textBounds, a taller
      // or wider worship box, or a widened nameplate can move a box from the template's
      const bounds = box ? box.el.bounds
        : element === fit.shape ? fit.shapeBounds : dividers.get(element) || frames.get(element) || (element.moved ? element.bounds : null);
      fields.push({ field: 1, wire: 2, value: freshUuids(buildElement(element, rtf, length, bounds), uuids) });
    }
  }
  fields.push(messageField(6, [doubleField(1, size.w), doubleField(2, size.h)]));
  fields.push(uuidField(7, generateUUID()));
  return fields;
}

// --- Presentation ------------------------------------------------------------

const GROUP_COLORS = {
  scripture: [0.11, 0.42, 0.62],
  quote: [0.55, 0.36, 0.67],
  point: [0.85, 0.6, 0.15],
  text: [0.3, 0.6, 0.45],
  nameplate: [0.55, 0.45, 0.3],
  blank: [0.25, 0.25, 0.25],
  placeholder: [0.8, 0.25, 0.4],
};

export function slideLabel(slide) {
  const firstLine = (slide.text || '').replace(/[{}]/g, '').split('\n').join(' ');
  switch (slide.kind) {
    case 'scripture': return slide.ref && !slide.ref.oneSlide ? `${referenceLabel(slide)} v${slide.ref.verse}` : referenceLabel(slide);
    case 'quote': return `Quote – ${slide.reference || 'unknown'}`;
    case 'placeholder': return `PLACEHOLDER: ${slide.text}`;
    case 'nameplate': return `Nameplate – ${firstLine}`;
    case 'blank': return '';
    default: return firstLine.length > 60 ? firstLine.slice(0, 57) + '…' : firstLine;
  }
}

function groupName(slide) {
  if (slide.kind === 'scripture') return referenceLabel(slide);
  return KIND_LABELS[slide.kind] || 'Slide';
}

/** Build the .pro (rv.data.Presentation) bytes. */
export function buildPresentation(name, slides, layouts, size, { dimOpacity = 0.4, dimAlpha = false, measure, metrics } = {}) {
  const items = slides.map(slide => ({ slide, cueUuid: generateUUID() }));

  // One cue group per run of slides from the same request entry
  const groups = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    // A worship deck groups by song or moment, named after it ("Cornerstone")
    const key = item.slide.section ? `section:${item.slide.section.id}` : item.slide.group;
    if (last && last.key === key) last.cues.push(item.cueUuid);
    else groups.push({ key, uuid: generateUUID(), name: item.slide.section?.name || groupName(item.slide), kind: item.slide.kind, cues: [item.cueUuid] });
  }

  const p = [];
  p.push(messageField(1, [varintField(1, 1), varintField(3, 1)])); // application info: macOS, ProPresenter
  p.push(uuidField(2, generateUUID()));
  p.push(stringField(3, name));

  const arrangementUuid = generateUUID();
  p.push(uuidField(10, arrangementUuid));
  p.push(messageField(11, [uuidField(1, arrangementUuid), stringField(2, 'Default'), ...groups.map(g => uuidField(3, g.uuid))]));

  for (const g of groups) {
    const group = [uuidField(1, g.uuid), stringField(2, g.name), colorField(3, GROUP_COLORS[g.kind] || GROUP_COLORS.blank)];
    p.push(messageField(12, [messageField(1, group), ...g.cues.map(c => uuidField(2, c))]));
  }

  for (const { slide, cueUuid } of items) {
    const label = slideLabel(slide);
    const presSlide = [messageField(1, buildBaseSlide(slide, layouts, size, dimOpacity, measure, metrics, dimAlpha))];
    const operatorBuild = slide.layout && nameplateFit(slide, layouts[slide.layout], measure).tooWide;
    const notes = [...(operatorBuild ? [`OPERATOR BUILD: ${OPERATOR_BUILD}`] : []), ...(slide.cues || [])].join('\n');
    if (notes) presSlide.push(messageField(2, [{ field: 1, wire: 2, value: encoder.encode(notesRtf(notes)) }]));

    const action = [
      uuidField(1, generateUUID()),
      ...(label ? [messageField(3, [stringField(2, label)])] : []),
      varintField(6, 1), // enabled
      varintField(9, 11), // type: presentation slide
      messageField(23, [messageField(2, presSlide)]),
    ];
    const cue = [
      uuidField(1, cueUuid),
      ...(label ? [stringField(2, label)] : []),
      varintField(5, 1), // completion action: last
      messageField(10, action),
      varintField(12, 1), // enabled
    ];
    p.push(messageField(13, cue));
  }
  return encode(p);
}

/**
 * Package a .probundle: the .pro plus the theme images it uses.
 * @param assets  { fileName: url } for the theme's image fills
 */
export async function exportBundle({ name, slides, layouts, size, assets, dimOpacity, dimAlpha, measure, metrics }) {
  const zip = new JSZip();
  zip.file(`${name}.pro`, buildPresentation(name, slides, layouts, size, { dimOpacity, dimAlpha, measure, metrics }));
  const used = new Set();
  for (const s of slides) {
    const layout = s.layout && layouts[s.layout];
    if (!layout) continue;
    for (const el of layout.slide.elements) if (el.image) used.add(el.image);
  }
  for (const file of used) {
    if (!assets[file]) continue;
    const blob = await (await fetch(assets[file])).blob();
    zip.folder('Media/Assets').file(file, blob);
    zip.folder('Media').file(file, blob);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/** Read back slide text from a .pro, for tests and sanity checks. */
export function readPresentationText(bytes) {
  const out = [];
  for (const f of decode(bytes)) {
    if (f.field !== 13) continue;
    const s = decoder.decode(f.value);
    out.push([...s.matchAll(/\{\\rtf1[\s\S]*?\\partightenfactor0\s*((?:\\[A-Za-z]+-?\d* ?\n?)*)([^}]*)\}/g)].map(m => m[2]));
  }
  return out;
}

