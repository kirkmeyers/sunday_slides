#!/usr/bin/env node
/**
 * Turn ProPresenter .rvbible files into the same JSON shape as niv84.json,
 * one file per translation, for Settings → Load translation file.
 *
 *   npm run rvbible -- <file.rvbible>... [--out reference]
 *
 * An .rvbible is a zipped Digital Bible Library bundle: rvmetadata.xml (or,
 * without it, the DBL metadata.xml) names the translation and USX_1/*.usx
 * holds one book per file. Verse markers are milestones, so text belongs to
 * the last verse opened until the next one (or its eid marker). Headings,
 * Psalm titles, acrostic letters, introductions and notes are left out, like
 * the NIV 84 file; small-caps "Lord" (nd, sc) is printed LORD. Books outside
 * the 66 (the NET's Apocrypha) are skipped.
 *
 * Older .rvbible files hold a Core Data SQLite database instead (the RSV):
 * ZBOOK, ZCHAPTER and ZVERSE rows with plain verse text.
 *
 * These are licensed texts. The output stays on this machine (reference/*.json
 * is gitignored) and is never part of the published site.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { smartQuotes } from '../src/bible.js';

const here = dirname(fileURLToPath(import.meta.url));

// USX book codes in canonical order (Bolls book ids 1-66)
const BOOKS = `GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM
  EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH
  2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV`.trim().split(/\s+/);

// rvmetadata abbreviation -> Sunday Slides translation code (bible.js TRANSLATIONS) and name
const CODES = {
  ESV: { translation: 'ESV', name: 'ESV', file: 'esv.json' },
  NIV: { translation: 'NIV2011', name: 'NIV', file: 'niv2011.json' },
  CSB: { translation: 'CSB17', name: 'CSB', file: 'csb.json' },
  NASB: { translation: 'NASB_1995', name: 'NASB 1995', file: 'nasb1995.json' },
  NLT: { translation: 'NLT', name: 'NLT', file: 'nlt.json' },
  ASV: { translation: 'ASV', name: 'ASV', file: 'asv.json' },
  NKJV: { translation: 'NKJV', name: 'NKJV', file: 'nkjv.json' },
  MSG: { translation: 'MSG', name: 'MSG', file: 'msg.json' },
  NET: { translation: 'NET', name: 'NET', file: 'net.json' },
  RSV: { translation: 'RSV', name: 'RSV', file: 'rsv.json' },
};

// Paragraph styles that aren't verse text: running heads, titles, intros,
// section headings, Psalm titles (d), chapter labels, acrostic letters, speakers
const SKIP_PARA = /^(ide|rem|h|toc\d*|mt\d*|imt\d*|im|ip|ie|iex|ili\d*|is\d*|s\d*|ms\d*|mr|r|d|cl|qa|sp)$/;
const SMALL_CAPS = new Set(['nd', 'sc']);

function decode(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function attr(tag, name) {
  return tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
}

function cleanVerse(raw) {
  let t = raw.replace(/\s+/g, ' ').trim();
  t = t.replace(/([a-z][,;:.!?])(?=[A-Za-z])/g, '$1 '); // "holy mountain.Selah" where a note was cut out
  t = t.replace(/ +([,.;:!?’”)\]])/g, '$1'); // "Lord ," -> "Lord,"
  t = t.replace(/([‘“(\[]) +/g, '$1');
  t = t.replace(/ *— */g, '—');
  // The NET's next acrostic letter, "ס (Samek)", "שׂ/שׁ (Sin/Shin)"
  t = t.replace(/ *[א-ת][֑-ׇ]*(\/[א-ת][֑-ׇ]*)? \([A-Z][a-z]+(\/[A-Z][a-z]+)?\)$/, '');
  t = t.replace(/ *\(\d+:\d+\) */g, ' ').trim(); // the NET's Hebrew verse numbers, "(32:1)"
  t = t.replace(/ Note: [A-Z][a-z]+ \d+:\d+.*$/, ''); // the Message's manuscript notes after Mark 16 and John 8
  // The RSV's straight quotes: "|' opens a nested quote, and a closing quote
  // run into the next word ("upon him"that") lost its em dash
  t = t.replace(/\|/g, '');
  t = t.replace(/(^|[\s(—\[])"'/g, '$1“‘');
  t = t.replace(/([a-z,;.!?])"(?=[a-z])/g, '$1”—');
  t = t.replace(/([a-z])"(?=[A-Z])/g, '$1—“'); // "said to the paralytic"Rise"
  return smartQuotes(t);
}

/** One USX book -> { [chapter]: { [verse]: raw text } }, plus any merged verses ("20-21"). */
function parseBook(xml) {
  const chapters = {};
  const merged = [];
  const paras = []; // open para styles
  const chars = []; // open char styles
  let noteDepth = 0;
  let chapter = null;
  let verse = null;

  const add = text => {
    if (chapter == null || verse == null) return;
    chapters[chapter][verse] = (chapters[chapter][verse] || '') + text;
  };

  for (const [token] of xml.matchAll(/<[^>]+>|[^<]+/g)) {
    if (token[0] !== '<') {
      const para = paras.at(-1);
      if (noteDepth || (para && SKIP_PARA.test(para))) continue;
      const text = decode(token);
      // A verse number typed as bold text instead of a marker (the NET's "32:2", "ֹ119:113")
      const typed = chars.at(-1) === 'bd' && text.match(/^\W*?(\d+):(\d+)\s*$/);
      if (typed && typed[1] === chapter) {
        verse = typed[2];
        continue;
      }
      add(chars.some(s => SMALL_CAPS.has(s)) ? text.toUpperCase() : text);
      continue;
    }
    const closing = token[1] === '/';
    const selfClosing = token.endsWith('/>');
    const name = token.match(/^<\/?([a-zA-Z]+)/)?.[1];

    if (name === 'note' || name === 'figure') {
      if (closing) noteDepth -= 1;
      else if (!selfClosing) noteDepth += 1;
    } else if (noteDepth) {
      continue;
    } else if (name === 'chapter' && !closing) {
      const n = attr(token, 'number');
      if (n) {
        chapter = n;
        chapters[chapter] ??= {};
        verse = null;
      }
    } else if (name === 'verse' && !closing) {
      const n = attr(token, 'number');
      if (n) {
        // A numbered verse inside a title (Habakkuk 3:1) is verse text after all
        if (paras.length && SKIP_PARA.test(paras.at(-1))) paras[paras.length - 1] = 'p';
        verse = n.match(/^\d+/)[0];
        if (n !== verse) merged.push(`${chapter}:${n}`);
      } else if (attr(token, 'eid')) {
        verse = null;
      }
    } else if (name === 'para') {
      if (closing) paras.pop();
      else if (!selfClosing) paras.push(attr(token, 'style') || '');
      add(' ');
    } else if (name === 'char') {
      if (closing) chars.pop();
      else if (!selfClosing) chars.push(attr(token, 'style') || '');
    } else if (name === 'cell' || name === 'row') {
      add(' ');
    }
  }
  return { chapters, merged };
}

/** The SQLite kind of .rvbible -> { [bookId]: { [chapter]: { [verse]: raw text } } } */
async function readDatabase(entry) {
  const dir = mkdtempSync(join(tmpdir(), 'rvbible-'));
  try {
    const file = join(dir, 'bible.sqlite3');
    writeFileSync(file, await entry.async('nodebuffer'));
    const db = new DatabaseSync(file, { readOnly: true });
    const rows = db.prepare(`SELECT b.ZBOOK_INDEX AS book, c.ZCHAPTER_NUMBER AS chapter, v.ZVERSE_NUMBER AS verse, v.ZVERSE_CONTENT AS text
      FROM ZVERSE v JOIN ZCHAPTER c ON v.ZTOCHAPTER = c.Z_PK JOIN ZBOOK b ON c.ZTOBOOK = b.Z_PK`).all();
    db.close();
    // Some verse 1s are stored twice, once empty, so an empty row never replaces text
    const books = {};
    for (const { book, chapter, verse, text } of rows) {
      const verses = ((books[book] ??= {})[chapter] ??= {});
      if (text?.trim() || !verses[verse]) verses[verse] = text || '';
    }
    for (const [book, chapters] of Object.entries(books)) {
      // One-chapter books carry a stray chapter number (Obadiah 9, Philemon 3, Jude 5)
      const numbers = Object.keys(chapters);
      if (numbers.length === 1 && numbers[0] !== '1') books[book] = { 1: chapters[numbers[0]] };
      // A missing verse run into the one before it with its number ("… for ever." 22 And when …)
      for (const verses of Object.values(books[book])) {
        for (const [n, text] of Object.entries(verses)) {
          const next = Number(n) + 1;
          const at = text.search(new RegExp(`\\s${next}\\s(?=[A-Z])`));
          if (at < 0 || verses[next]) continue;
          verses[n] = text.slice(0, at);
          verses[next] = text.slice(at).replace(/^\s\d+\s/, '');
        }
      }
    }
    return books;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function convert(path) {
  const zip = await JSZip.loadAsync(readFileSync(path));
  const meta = await (zip.file('rvmetadata.xml') || zip.file('metadata.xml'))?.async('string');
  const abbreviation = decode(meta?.match(/<abbreviation>([^<]*)</)?.[1] || '').trim().toUpperCase();
  const target = CODES[abbreviation];
  if (!target) throw new Error(`${basename(path)}: no translation code for "${abbreviation}"`);

  const data = { translation: target.translation, name: target.name, source: basename(path), books: {} };
  const problems = [];
  const merged = [];
  const database = zip.file(/\.sqlite3?$/)[0];
  const raw = database ? await readDatabase(database) : {};
  if (!database) {
    for (const [i, code] of BOOKS.entries()) {
      const entry = zip.file(new RegExp(`(^|/)${code}\\.usx$`))[0];
      if (!entry) continue;
      const book = parseBook((await entry.async('string')).replace(/^﻿/, ''));
      raw[i + 1] = book.chapters;
      merged.push(...book.merged.map(ref => `${code} ${ref}`));
    }
  }
  BOOKS.forEach((code, i) => raw[i + 1] || problems.push(`${code}: book missing`));
  if (merged.length) {
    const shown = merged.slice(0, 5).join(', ');
    problems.push(`${merged.length} combined verse ranges, each kept under its first number: ${shown}${merged.length > 5 ? ', …' : ''}`);
  }

  let verses = 0;
  for (const [id, chapters] of Object.entries(raw)) {
    const book = (data.books[id] = {});
    for (const [chapter, vs] of Object.entries(chapters)) {
      book[chapter] = {};
      for (const [n, raw] of Object.entries(vs)) {
        const text = cleanVerse(raw);
        if (!text) continue;
        book[chapter][n] = text;
        verses += 1;
      }
    }
  }
  return { data, target, verses, problems };
}

async function main() {
  const args = process.argv.slice(2);
  const outAt = args.indexOf('--out');
  const outDir = outAt >= 0 ? args.splice(outAt, 2)[1] : join(here, '..', 'reference');
  if (!args.length) {
    console.error('Usage: npm run rvbible -- <file.rvbible>... [--out reference]');
    process.exit(1);
  }
  for (const path of args) {
    const { data, target, verses, problems } = await convert(path);
    const out = join(outDir, target.file);
    const chapters = Object.values(data.books).reduce((sum, b) => sum + Object.keys(b).length, 0);
    writeFileSync(out, JSON.stringify(data));
    console.log(`${data.name}: ${Object.keys(data.books).length} books, ${chapters} chapters, ${verses} verses -> ${out}`);
    for (const p of problems) console.log(`  ${p}`);
  }
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
