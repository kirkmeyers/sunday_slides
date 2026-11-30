#!/usr/bin/env node
/**
 * Refresh the staff titles the nameplate uses, from each person's page on
 * watermark.org (https://www.watermark.org/people/wes-butler: the name, and
 * the title beneath it).
 *
 *   node scripts/team-titles.js                     re-read everyone listed
 *   node scripts/team-titles.js "Wes Butler" ...    also add these people
 *
 * The full staff list on watermark.org/team is drawn by the page's script, so
 * it can't be read here; the people already in src/team-titles.js (plus the
 * Executive Team cards the page sends) are the list. A name given here is
 * looked up as /people/first-last, then /people/last-first.
 *
 * Writes src/team-titles.js; commit it afterward. The app can't read
 * watermark.org itself (the site doesn't allow other sites to), so it uses
 * that file.
 */

import { writeFileSync } from 'node:fs';

const SITE = 'https://www.watermark.org';
const OUT = new URL('../src/team-titles.js', import.meta.url);

const unescape = s => s
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

const slugWords = name => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\([^)]*\)/g, ' ').replace(/[^a-z\s-]/g, '').trim().split(/\s+/).filter(Boolean);

/** { slug, name, title } from a person page, or null when there's no such page. */
async function readPerson(slug) {
  const res = await fetch(`${SITE}/people/${slug}`, { redirect: 'manual' });
  if (res.status !== 200) return null; // a missing person redirects to /team
  const html = await res.text();
  const name = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1];
  const title = (html.match(/class="section-hero_subtitle"[^>]*>([\s\S]*?)<\/h2>/) || [])[1];
  return name ? { slug, name: unescape(name), title: title ? unescape(title) : '' } : null;
}

async function current() {
  try {
    return (await import(`${OUT.href}?${Date.now()}`)).default.people || [];
  } catch {
    return [];
  }
}

const names = process.argv.slice(2);
const slugs = new Set((await current()).map(p => p.slug).filter(Boolean));
const teamPage = await (await fetch(`${SITE}/team`)).text();
for (const [, slug] of teamPage.matchAll(/href="\/people\/([^"?#]+)"/g)) slugs.add(slug);

const people = [];
const missing = [];
const queue = [...slugs];
async function worker() {
  while (queue.length) {
    const slug = queue.shift();
    const person = await readPerson(slug);
    if (person) people.push(person);
    else missing.push(slug);
  }
}
await Promise.all(Array.from({ length: 4 }, worker));

for (const name of names) {
  const w = slugWords(name);
  const tries = [w.join('-'), [w[w.length - 1], ...w.slice(0, -1)].join('-')];
  const found = people.find(p => tries.includes(p.slug)) || (await readPerson(tries[0])) || (await readPerson(tries[1]));
  if (!found) console.error(`Couldn't find a page for ${name} (tried /people/${tries.join(' and /people/')}).`);
  else if (!people.includes(found)) {
    people.push(found);
    console.log(`Added ${found.name}: ${found.title}`);
  }
}

if (!people.length) {
  console.error('No person pages could be read; the site may have changed.');
  process.exit(1);
}
people.sort((a, b) => a.slug.localeCompare(b.slug));
const data = { source: `${SITE}/people/`, updated: new Date().toISOString().slice(0, 10), people };
writeFileSync(OUT, `// Made by scripts/team-titles.js from watermark.org person pages. Don't edit by hand.\nexport default ${JSON.stringify(data, null, 2)};\n`);
console.log(`Wrote ${people.length} titles to src/team-titles.js`);
if (missing.length) console.log(`No longer on the site (dropped): ${missing.join(', ')}`);
