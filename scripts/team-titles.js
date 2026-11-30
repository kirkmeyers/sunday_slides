#!/usr/bin/env node
/**
 * Refresh the staff titles the nameplate uses, from the public team page
 * (https://www.watermark.org/team, its Executive Team cards).
 *
 *   node scripts/team-titles.js
 *
 * Writes src/team-titles.js. Run it when a title changes on the site, then
 * commit the file.
 */

import { writeFileSync } from 'node:fs';

const URL = 'https://www.watermark.org/team';
const OUT = new globalThis.URL('../src/team-titles.js', import.meta.url);

const unescape = s => s
  .replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

const html = await (await fetch(URL)).text();
const people = [...html.matchAll(/card-title">([^<]*)<\/h6>\s*<p class="card-text">([^<]*)<\/p>/g)]
  .map(([, name, title]) => ({ name: unescape(name), title: unescape(title) }));

if (!people.length) {
  console.error(`No staff cards found on ${URL}; the page may have changed.`);
  process.exit(1);
}
const data = { source: URL, updated: new Date().toISOString().slice(0, 10), people };
writeFileSync(OUT, `// Made by scripts/team-titles.js from ${URL}. Don't edit by hand.\nexport default ${JSON.stringify(data, null, 2)};\n`);
console.log(`Wrote ${people.length} titles to src/team-titles.js`);
