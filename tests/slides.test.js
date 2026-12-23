import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRequestFile, extractCommunicatorLastName, serviceDateCode } from '../src/requests.js';
import { parseReference, formatReference, splitVerses, poeticLines, compareVerse, cleanVerseText, verseHalf, passageVerses } from '../src/bible.js';
import { buildSlides, splitQuote, passageRange, changePassageRange } from '../src/slides.js';
import { parseTheme, resolveLayouts } from '../src/theme.js';
import { buildPresentation, fillRtf } from '../src/propresenter.js';
import { decode, get, getAll, getMessage, asString, asInt } from '../src/protobuf.js';

const sample = name => readFileSync(new URL(`../reference/${name}`, import.meta.url), 'utf8');

test('parses the header, flags and entries of a request file', () => {
  const p = parseRequestFile(sample('20261018_DAL_requests.txt'));
  assert.equal(p.header.communicator, 'Timothy Ateek');
  assert.equal(p.header.service, '2026-10-18');
  assert.equal(p.flags.length, 1);
  assert.equal(p.entries[0].type, 'point');
  assert.equal(p.entries[1].type, 'scripture');
  assert.ok(p.entries[1].lines[0].startsWith('So Agrippa said'));
  assert.deepEqual(p.warnings, []);
});

test('file name helpers', () => {
  assert.equal(extractCommunicatorLastName('Timothy Ateek'), 'Ateek');
  assert.equal(extractCommunicatorLastName('John Doe Jr.'), 'Doe');
  assert.equal(serviceDateCode('2026-10-25'), '20261025');
});

test('references print the way Sunday slides do', () => {
  assert.equal(formatReference(parseReference('Psalms 139:16')), 'Psalm 139:16');
  assert.equal(formatReference(parseReference('Acts 27:21-25')), 'Acts 27:21-25');
  assert.equal(parseReference('Romans 8:18 (NIV)').translation, 'NIV2011');
  assert.equal(parseReference('Romans 8:18 (NASB 1995)').translation, 'NASB_1995');
});

test('splits manuscript text at inline verse numbers', () => {
  const ref = parseReference('Acts 27:18-20');
  const r = splitVerses('Since we were violently storm-tossed, they began the next day to jettison the cargo. 19 And on the third day they threw the ship\'s tackle overboard with their own hands. 20 When neither sun nor stars appeared for many days, and no small tempest lay on us, all hope of our being saved was at last abandoned.', ref);
  assert.deepEqual(r.verses.map(v => v.n), [18, 19, 20]);
  assert.equal(r.verses[1].text, 'And on the third day they threw the ship’s tackle overboard with their own hands.');
});

test('moves the reference back when the text starts a verse early', () => {
  const r = splitVerses('Now three days after Festus had arrived. 2 And the chief priests laid out their case, 3 asking as a favor against Paul[a] that he summon him.', parseReference('Acts 25:2-3'));
  assert.equal(r.startVerse, 1);
  assert.equal(r.verses.length, 3);
  assert.ok(!r.verses[2].text.includes('[a]'));
  assert.equal(r.warnings.length, 1);
});

test('sets poetry in printed lines', () => {
  assert.equal(
    poeticLines('Your eyes saw my unformed substance; in your book were written, every one of them, the days that were formed for me, when as yet there was none of them.'),
    'Your eyes saw my unformed substance;\nin your book were written, every one of them,\nthe days that were formed for me,\nwhen as yet there was none of them.',
  );
});

test('compares manuscript verses with the published text', () => {
  assert.equal(compareVerse('There we found brothersand were invited', 'There we found brothers and were invited').kind, 'spacing');
  const partial = compareVerse(
    'To this day I have had the help that comes from God, and so I stand here testifying both to small and great,',
    cleanVerseText(' To this day I have had the help that comes from God, and so I stand here testifying both to small and great, saying nothing but what the prophets and Moses said would come to pass:'),
  );
  assert.equal(partial.kind, 'partial');
  assert.equal(partial.rest, 'saying nothing but what the prophets and Moses said would come to pass:');
});

test('builds slides in sermon order with cues as notes on the next slide', () => {
  const slides = buildSlides(parseRequestFile(sample('20261025_DAL_requests.txt')));
  assert.equal(slides[0].reference, 'Romans 13:1');
  assert.equal(slides[1].kind, 'point');
  assert.deepEqual(slides[1].cues, ['www.watermark.org/vote', 'Pray', 'Show Truman Show poster']);
  const acts2721 = slides.filter(s => s.reference === 'Acts 27:21-25');
  assert.equal(acts2721.length, 5);
  assert.ok(acts2721.every(s => !/^\d/.test(s.text)));
  assert.deepEqual(slides[slides.length - 1].cues, ['Load Pads']);
  const quote = slides.find(s => s.kind === 'quote');
  assert.equal(quote.reference, 'Charles Swindoll');
  assert.ok(quote.text.startsWith('You have, like no other'));
});

test('splits quotes from their author', () => {
  assert.deepEqual(splitQuote('“Be still.” – Someone Wise'), { text: 'Be still.', author: 'Someone Wise' });
});

test('fills a theme text box, keeping its formatting', () => {
  const template = '{\\rtf1\\ansi{\\fonttbl\\f0\\fnil\\fcharset0 Lato-Light;}\n{\\colortbl;\\red255\\green255\\blue255;\\red234\\green231\\blue225;}\n{\\*\\expandedcolortbl;;\\cssrgb\\c93333\\c92549\\c90588;}\n\\pard\\pardirnatural\\partightenfactor0\n\n\\f0\\fs150 \\cf2 Old text}';
  const rtf = fillRtf(template, 'One “two”\nthree {four}', 0.5);
  assert.ok(rtf.includes('\\f0\\fs150 \\cf2 One \\uc0\\u8220 two\\uc0\\u8221 \\\nthree '));
  assert.ok(rtf.includes('\\red117\\green116\\blue113;'));
  assert.ok(rtf.includes('\\cf3 four\\cf2 '));
  assert.ok(!rtf.includes('Old text'));
});

test('exports a presentation built on the theme slides', () => {
  const theme = parseTheme(new Uint8Array(readFileSync(new URL('../src/themes/acts-fall/Theme.bin', import.meta.url))));
  const layouts = resolveLayouts({ name: 't', layouts: { scripture: { slide: 'Scripture or Quote', text: 'Bible Text', reference: 'Reference' }, point: { slide: 'Point' } } }, theme);
  const slides = buildSlides(parseRequestFile(sample('20261025_DAL_requests.txt')));
  const bytes = buildPresentation('20261025 - Sunday - Ateek', slides, layouts, { w: 3840, h: 2160 });
  const top = decode(bytes);
  assert.equal(top.filter(f => f.field === 13).length, slides.length);
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes('Acts 27:21-25'));
  assert.ok(text.includes('Media/Assets/003_ActsFall_ContentBar.png'));
  assert.ok(!text.includes('/Users/avtech'));
  // Each slide's elements get their own UUIDs
  const uuids = text.match(/[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/g);
  assert.ok(!uuids.includes('48FF4333-8E0B-44B3-BC43-D4897E62CB8A'), 'theme element UUID was copied as-is');

  // The template's per-range attributes are dropped; the all-caps reference
  // gets one capitalization range over its new text
  const boxes = [];
  const walk = (bytesIn, depth) => {
    if (depth > 12) return;
    let fields;
    try { fields = decode(bytesIn); } catch { return; }
    for (const f of fields) {
      if (f.wire !== 2) continue;
      const s = asString(f);
      if (s && s.startsWith('{\\rtf1')) boxes.push(fields);
      else walk(f.value, depth + 1);
    }
  };
  const scripture = slides.findIndex(s => s.kind === 'scripture');
  walk(top.filter(f => f.field === 13)[scripture].value, 0);
  const ranges = boxes.map(b => {
    const attrs = getMessage(b, 3);
    return { caps: asInt(get(attrs, 2)) === 1, ranges: getAll(attrs, 13).map(f => decode(f.value)) };
  });
  const caps = ranges.filter(r => r.caps);
  assert.equal(caps.length, 1, 'the reference');
  assert.equal(caps[0].ranges.length, 1);
  assert.equal(asInt(get(getMessage(caps[0].ranges[0], 1), 2)), slides[scripture].reference.length);
  assert.equal(asInt(get(caps[0].ranges[0], 2)), 1);
});

test('moves a word down only when a verse would end on a single word', async () => {
  const { avoidShortLastLine } = await import('../src/layout.js');
  const m = s => s.length * 10;
  assert.equal(avoidShortLastLine('aaaa bbbb cccc dddd eeee ffff gggg on a cross.', 390, m, {}), 'aaaa bbbb cccc dddd eeee ffff gggg\non a cross.');
  assert.equal(avoidShortLastLine('aaaa bbbb cccc dddd eeee ffff gggg shall go.', 360, m, {}), 'aaaa bbbb cccc dddd eeee ffff gggg shall go.');
});

test('dims and undims by plain-text offsets', async () => {
  const { setDim, isAllDim, sliceText } = await import('../src/layout.js');
  const t = setDim('set sail from Crete and incurred', 14, 19, true);
  assert.equal(t, 'set sail from {Crete} and incurred');
  assert.equal(isAllDim(t, 14, 20), true); // selection includes the trailing space
  assert.equal(setDim(t, 14, 20, false), 'set sail from Crete and incurred');
  assert.equal(setDim('loss.\nTest', 5, 6, true), 'loss.\nTest'); // a lone line break can't be dimmed
  assert.equal(sliceText('one {two three} four', 4, 13), '{two three}');
});

test('a translation named in the request file goes in the label, not on the slide', async () => {
  const { scriptureReference, referenceLabel } = await import('../src/slides.js');
  const slides = buildSlides(parseRequestFile('# translation: ESV\nScripture: Romans 8:18 (NIV)\n> 18 I consider that our present sufferings\nScripture: John 3:16\n> For God so loved the world'));
  assert.equal(slides[0].reference, 'Romans 8:18');
  assert.equal(referenceLabel(slides[0]), 'Romans 8:18 (NIV)');
  assert.equal(slides[0].ref.translation, 'NIV2011');
  assert.equal(slides[1].reference, 'John 3:16');
  assert.equal(referenceLabel(slides[1]), 'John 3:16');
  assert.equal(scriptureReference('John 3:16', 'CSB17'), 'John 3:16 (CSB)');
  const niv = buildSlides(parseRequestFile('# translation: NIV\nScripture: John 3:16\n> For God so loved'));
  assert.equal(niv[0].reference, 'John 3:16');
  assert.equal(referenceLabel(niv[0]), 'John 3:16 (NIV)');
});

test('strips Strong’s numbers and footnote letters from Bolls text', async () => {
  const { stripStudyMarkers, cleanVerseText } = await import('../src/bible.js');
  assert.equal(cleanVerseText(stripStudyMarkers('And<S>2532</S> now<S>3569</S> I exhort<S>3867</S> you', 'KJV')), 'And now I exhort you');
  assert.equal(cleanVerseText(stripStudyMarkers('For God<sup>a</sup> so loved ⓑ the world', 'CSB17')), 'For God so loved the world');
});

test('a nameplate takes the communicator from the header and their title from the team page', async () => {
  const { nameplateSlide, layoutForKind } = await import('../src/slides.js');
  const slide = nameplateSlide({ communicator: 'Timothy Ateek', title: 'Wrestling with God' });
  assert.equal(slide.kind, 'nameplate');
  assert.equal(slide.text, 'Timothy Ateek');
  assert.equal(slide.reference, 'Elder, Lead Pastor');
  assert.equal(layoutForKind('nameplate'), 'nameplate');
});

test('staff titles match common forms of a name, and stay blank for someone not listed', async () => {
  const { staffTitle } = await import('../src/team.js');
  const people = [
    { name: 'Timothy (TA) Ateek', title: 'Elder, Lead Pastor' },
    { name: 'Dave Bruskas', title: 'Executive Director of Discipleship' },
  ];
  for (const name of ['Timothy Ateek', 'TA Ateek', 'Tim Ateek', 'Ateek', 'timothy ateek']) assert.equal(staffTitle(name, people), 'Elder, Lead Pastor', name);
  assert.equal(staffTitle('Dave Bruskas', people), 'Executive Director of Discipleship');
  assert.equal(staffTitle('Guest Speaker', people), '');
  assert.equal(staffTitle('', people), '');
});

test('wrapped lines are marked for justified text; the last line and lines before a break are not', async () => {
  const { wrapLines } = await import('../src/layout.js');
  const measure = s => s.length * 10;
  // 10px a letter in a 100px box: "one two" | "three four" | "five" (break) | "six seven"
  const lines = wrapLines('one two three four five\nsix seven', 100, measure, {});
  assert.deepEqual(lines.map(l => l.wrapped), [true, true, false, false]);
});

test('a justified run of scripture slides shares one width that avoids one-word last lines', async () => {
  const { fitRunWidths } = await import('../src/slides.js');
  const { countOrphans, wrapLines } = await import('../src/layout.js');
  // 10px a character; a 200px box (210 with the 5px insets), up to 3 lines
  const style = { align: 'justify', size: 10, lineMultiple: 1, leading: 0 };
  const el = { bounds: { x: 0, y: 0, w: 210, h: 30 }, style };
  const layouts = { scripture: { text: el } };
  const measure = s => s.length * 10;
  const metricsFor = () => ({ ascent: 8, descent: 2 });
  const slide = text => ({ kind: 'scripture', layout: 'scripture', text, edited: false });
  // At 200px the first line is exactly full and "ee" sits alone; 6px narrower wraps it as
  // "aaaa bbbb cccc" / "ddddd ee"
  const run = [slide('aaaa bbbb cccc ddddd ee'), slide('one two three')];
  assert.equal(countOrphans(wrapLines(run[0].text, 200, measure, style)), 1);
  fitRunWidths(run, layouts, measure, metricsFor);
  assert.equal(run[0].widthDelta, -6);
  assert.equal(run[0].widthDelta, run[1].widthDelta); // back-to-back verses keep one width
  assert.equal(countOrphans(wrapLines(run[0].text, 200 + run[0].widthDelta, measure, style)), 0);
  // A left-aligned box keeps its width
  const left = [{ ...slide('aaaa bbbb cccc ddddd ee'), widthDelta: 12 }];
  fitRunWidths(left, { scripture: { text: { ...el, style: { ...style, align: 'left' } } } }, measure, metricsFor);
  assert.equal(left[0].widthDelta, 0);
});

test('Roman-numeral books and trailing punctuation in references', () => {
  assert.equal(parseReference('I Thessalonians 5:1-4').bookId, 52);
  assert.equal(parseReference('II Corinthians 4:6').bookId, 47);
  assert.equal(parseReference('III John 1:2').bookId, 64);
  assert.equal(parseReference('Isaiah 61:1-3').bookId, 23); // not "1 saiah"
  const r = parseReference('Romans 14:17.');
  assert.equal(r.bookId, 45);
  assert.equal(r.endVerse, 17);
});

test('a cue after the last passage stays on its last slide when the passage is rebuilt', async () => {
  const { passageSlides } = await import('../src/slides.js');
  const slides = buildSlides(parseRequestFile('Cue: Video\nScripture: 1 Thessalonians 5:1-2\nCue: Say Anything slide'));
  assert.deepEqual(slides[0].endCues, ['Say Anything slide']);
  assert.equal(slides[0].ref.endVerse, 2);
  const rebuilt = passageSlides(slides[0], [{ n: 1, text: 'Now concerning' }, { n: 2, text: 'For you yourselves' }], 'ESV', slides[0].cues, slides[0].endCues);
  assert.deepEqual(rebuilt[0].cues, ['Video']);
  assert.deepEqual(rebuilt[1].cues, ['Say Anything slide']);
});

test('slide-by-slide lists: one slide per line, theme and date headers', async () => {
  const { stripStudyMarkers } = await import('../src/bible.js');
  const p = parseRequestFile('# theme: nopaw\n# date: 2026-11-12\nSlide 1: Colossians 1:15-20 (ESV)\nSlide 2: Colossians 1:16 (NASB 1995)\nSlide 3: Pray together');
  assert.equal(p.header.theme, 'nopaw');
  assert.equal(p.header.service, '2026-11-12');
  assert.deepEqual(p.entries.map(e => [e.type, Boolean(e.oneSlide)]), [['scripture', true], ['scripture', true], ['text', false]]);
  const slides = buildSlides(p);
  assert.equal(slides.filter(s => s.group === slides[0].group).length, 1); // the whole range, one slide
  assert.equal(slides[0].ref.endVerse, 20);
  assert.equal(slides[1].ref.translation, 'NASB_1995');
  assert.equal(stripStudyMarkers('created, [both] in the heavens', 'NASB'), 'created, both in the heavens');
});

test('a range listed as one slide shrinks to fit instead of splitting', async () => {
  const { layoutSlides } = await import('../src/slides.js');
  // 10px a character at size 10 (scaled with size); a 100px box, 2 lines
  const style = { align: 'center', size: 10, lineMultiple: 1, leading: 0 };
  const layouts = { scripture: { text: { bounds: { x: 0, y: 0, w: 110, h: 20 }, style } } };
  const measure = (s, st) => s.length * st.size;
  const metricsFor = st => ({ ascent: st.size * 0.8, descent: st.size * 0.2 });
  const slide = { kind: 'scripture', layout: 'scripture', text: 'aaaa bbbb cccc dddd eeee', source: 'aaaa bbbb cccc dddd eeee', ref: { oneSlide: true, bookId: 51, verse: 15 }, cues: [], checks: [] };
  const out = layoutSlides([slide], layouts, measure, metricsFor);
  assert.equal(out.length, 1);
  assert.ok(out[0].textSize < 10);
  assert.equal(out[0].overflow, false);
});

test('lines after a point continue it as a list; lists are left-aligned in a centered box', async () => {
  const { isList, slideTextElement } = await import('../src/layout.js');
  const { fitLists } = await import('../src/slides.js');
  const p = parseRequestFile('Point: S – Scripture\nO – Observation\nA – Application\nP – Prayer\nPoint: Faith-Filled Obedience');
  assert.equal(p.warnings.length, 0);
  assert.equal(p.entries[0].value, 'S – Scripture\nO – Observation\nA – Application\nP – Prayer');
  assert.equal(isList(p.entries[0].value), true);
  assert.equal(isList('Faith-Filled Obedience'), false);
  assert.equal(isList('For God so loved the world\nthat he gave his only Son'), false);
  // A 1000px box: the list's box shrinks to its widest line and stays centered
  const el = { bounds: { x: 0, y: 0, w: 1010, h: 600 }, style: { align: 'center', size: 10, lineMultiple: 1, leading: 0 } };
  const slides = [{ kind: 'point', layout: 'point', text: p.entries[0].value }];
  fitLists(slides, { point: { text: el } }, s => s.length * 10, () => ({ ascent: 8, descent: 2 }));
  assert.equal(slides[0].align, 'left');
  const box = slideTextElement(slides[0], el);
  assert.equal(box.style.align, 'left');
  assert.ok(box.bounds.w < 200);
  assert.equal(box.bounds.x + box.bounds.w / 2, 505); // still centered
});

test('author-first quotes and "(attached)" pictures', async () => {
  assert.deepEqual(splitQuote('St. Augustine: “Man’s Maker was made man.”'), { text: 'Man’s Maker was made man.', author: 'St. Augustine' });
  assert.deepEqual(splitQuote('“You have, like no other person…” – Charles Swindoll'), { text: 'You have, like no other person…', author: 'Charles Swindoll' });
  const slides = buildSlides(parseRequestFile('Point: Emery SOAP Picture (attached)'));
  assert.equal(slides[0].kind, 'placeholder');
  assert.equal(slides[0].text, 'Emery SOAP Picture');
});

test('a text line written "Author - quote" becomes a quote', () => {
  const long = 'Now, as a literary historian, I am perfectly convinced that whatever else the Gospels are they are not legends.';
  const slides = buildSlides(parseRequestFile(`# format: sunday-requests 1\n# service: 2026-12-06\n\nText: C. S. Lewis - ${long}\nText: Step 1 - Pray\nText: God is good - ${long}\n`))
    .filter(s => s.kind !== 'nameplate');
  assert.equal(slides[0].kind, 'quote');
  assert.equal(slides[0].layout, 'scripture');
  assert.equal(slides[0].reference, 'C. S. Lewis');
  assert.equal(slides[0].text, long);
  assert.equal(slides[1].kind, 'text', 'a short point stays text');
  assert.equal(slides[2].kind, 'text', 'not a name');
  assert.deepEqual(splitQuote(`Tim Keller – ${long}`), { text: long, author: 'Tim Keller' });
});

test('reads half-verse references and text (Mark 5:21-24a, 5:24b-32)', () => {
  const a = parseReference('Mark 5:21-24a');
  assert.equal(a.endVerse, 24);
  assert.equal(a.endPart, 'a');
  assert.equal(formatReference(a), 'Mark 5:21-24a');
  const b = parseReference('Mark 5:24b-32');
  assert.equal(b.startPart, 'b');
  assert.equal(formatReference(b), 'Mark 5:24b-32');
  assert.equal(formatReference(parseReference('Mark 5:24b')), 'Mark 5:24b');
  assert.equal(parseReference('Mark 5:24ab'), null);

  // The listener's "24b" in the text is the verse number, not part of the verse
  const split = splitVerses('24b And a great crowd followed him and thronged about him. 25 And there was a woman', parseReference('Mark 5:24-25'));
  assert.equal(split.verses[0].text, 'And a great crowd followed him and thronged about him.');
  assert.equal(split.verses[0].part, 'b');

  const built = buildSlides(parseRequestFile('# communicator: Wes Butler\nScripture: Mark 5:24-25\n> 24b And a great crowd followed him. 25 And there was a woman'));
  assert.equal(built.find(x => x.kind === 'scripture').reference, 'Mark 5:24b-25');

  const v24 = 'And he went with him. And a great crowd followed him and thronged about him.';
  assert.equal(verseHalf(v24, 'a'), 'And he went with him. {And a great crowd followed him and thronged about him.}');
  assert.equal(verseHalf(v24, 'b'), '{And he went with him.} And a great crowd followed him and thronged about him.');
  const fetched = passageVerses([{ verse: 24, text: v24 }, { verse: 25, text: 'And there was a woman' }], { ...b, endVerse: 25 }, 24, 25);
  assert.ok(fetched[0].text.startsWith('{And he went with him.}'));
  assert.equal(fetched[1].text, 'And there was a woman');
});

test('a verse quoted from partway in is quoted in part', () => {
  const v24 = 'And he went with him. And a great crowd followed him and thronged about him.';
  const second = compareVerse('And a great crowd followed him and thronged about him.', v24);
  assert.equal(second.kind, 'partial');
  assert.equal(second.lead, 'And he went with him.');
  assert.equal(second.rest, '');
  const job = compareVerse('… “Naked I came from my mother’s womb, and naked shall I return.', 'And he said, “Naked I came from my mother’s womb, and naked shall I return. The Lord gave, and the Lord has taken away.”');
  assert.equal(job.kind, 'partial');
  assert.equal(job.lead, 'And he said,');
  assert.equal(job.rest, 'The Lord gave, and the Lord has taken away.”');
  assert.equal(compareVerse('And a great crowd followed someone else entirely.', v24).kind, 'differs');
});

test('the sample covers a point, short and long scripture, and a quote, and has no service date', () => {
  const parsed = parseRequestFile(sample('sample_requests.txt'));
  assert.ok(parsed.header.sample);
  assert.equal(parsed.header.service, undefined);
  assert.deepEqual(parsed.warnings, []);
  const slides = buildSlides(parsed);
  assert.deepEqual(slides.map(s => s.kind), ['point', 'point', 'point', 'point', 'scripture', 'scripture', 'scripture', 'quote']);
  assert.deepEqual([...new Set(slides.filter(s => s.kind === 'scripture').map(s => s.reference))], ['John 11:35', '1 Thessalonians 4:16-17']);
  assert.ok(slides.every(s => !s.checks.length));
});

test('a typed presentation name becomes a safe file name', async () => {
  const { cleanFileName } = await import('../src/requests.js');
  assert.equal(cleanFileName('Acts 27/28: Storms?'), 'Acts 27-28 - Storms');
  assert.equal(cleanFileName("  Men's Night.probundle "), "Men's Night");
  assert.equal(cleanFileName('4:12-5:1'), '4-12-5-1');
  assert.equal(cleanFileName(' ./ '), '-');
  assert.equal(cleanFileName('   '), '');
});

test('the Sunday Generic tab grows to the right for a long reference, in the preview and the export', async () => {
  const { slideBoxes, frameBounds, referenceTooWide } = await import('../src/worship-layout.js');
  const { presentationSlides } = await import('../scripts/pro-to-theme.js');
  const generic = parseTheme(new Uint8Array(readFileSync(new URL('../src/themes/sunday-generic/Theme.bin', import.meta.url))));
  const L = resolveLayouts({ name: 'Sunday Generic', layouts: { scripture: { slide: 'Generic Scripture 2024', text: 'Bible Text', reference: 'Bible Reference', widenReference: true, widenFrom: 'left', referenceFrame: 1 } } }, generic).scripture;
  const measure = (str, style) => str.length * style.size * 0.54;
  const metrics = style => ({ ascent: 0.878 * style.size, descent: 0.21 * style.size });
  const slide = reference => ({ kind: 'scripture', layout: 'scripture', text: 'x', reference, group: 'g', cues: [] });
  assert.equal(frameBounds(slide('John 11:35'), L, measure).size, 0);
  const long = slide('1 Thessalonians 4:16-17');
  const ref = slideBoxes(long, L, measure).find(b => b.field === 'reference').el.bounds;
  const tab = frameBounds(long, L, measure).get(L.referenceFrame);
  assert.equal(ref.x, L.reference.bounds.x);
  assert.equal(tab.x, L.referenceFrame.bounds.x);
  assert.ok(ref.w >= measure(long.reference, L.reference.style) + 10);
  // The white past the reference box stays as the theme has it
  const past = (t, r) => t.x + t.w - (r.x + r.w);
  assert.ok(Math.abs(past(tab, ref) - past(L.referenceFrame.bounds, L.reference.bounds)) < 0.01);
  assert.equal(referenceTooWide(long, L, measure), false);
  assert.equal(referenceTooWide(slide('x'.repeat(80)), L, measure), true);
  const [out] = presentationSlides(buildPresentation('t', [long], { scripture: L }, { w: 3840, h: 2160 }, { measure, metrics }));
  const width = i => Buffer.from(get(getMessage(getMessage(getMessage(decode(getAll(decode(out.slide), 1)[i].value), 1), 3), 2), 1).value).readDoubleLE(0);
  assert.ok(Math.abs(width(0) - ref.w) < 0.01);
  assert.ok(Math.abs(width(1) - tab.w) < 0.01);
});

test('text written out past the reference extends it', () => {
  const john = '# translation: ESV\nScripture: John 1:1-4\n> In the beginning was the Word. 2 He was in the beginning with God. 3 All things were made through him. 4 In him was life. 5 The light shines in the darkness.';
  const slides = buildSlides(parseRequestFile(john)).filter(s => s.kind === 'scripture');
  assert.deepEqual(slides.map(s => s.ref.verse), [1, 2, 3, 4, 5]);
  assert.ok(slides.every(s => s.reference === 'John 1:1-5' && s.ref.endVerse === 5));
  assert.equal(slides[3].text, 'In him was life.');
  assert.ok(slides[0].checks.some(c => /runs on through 1:5/.test(c)));
  // A single verse too, and a half verse is left alone
  assert.equal(splitVerses('Jesus wept. 36 So the Jews said', parseReference('John 11:35')).endVerse, 36);
  assert.equal(splitVerses('And he went with him. 25 And there', parseReference('Mark 5:24a')).endVerse, 24);
});

test('a passage’s verses can be changed in the editor', () => {
  const chapter = [1, 2, 3, 4, 5, 6].map(n => ({ verse: n, text: `Verse ${n} text.` }));
  const file = 'Cue: Start\nScripture: John 1:2-4\n> 2 Two. 3 Three. 4 Four.\nCue: End';
  const deck = buildSlides(parseRequestFile(file));
  const own = deck.filter(s => s.kind === 'scripture');
  const group = own[0].group;
  own[1].text = 'Edited';
  own[1].edited = true;
  assert.deepEqual(passageRange(deck, group), { from: 2, to: 4 });

  const longer = changePassageRange(deck, group, 1, 5, chapter).filter(s => s.group === group);
  assert.deepEqual(longer.map(s => s.ref.verse), [1, 2, 3, 4, 5]);
  assert.ok(longer.every(s => s.reference === 'John 1:1-5'));
  assert.equal(longer[2].text, 'Edited');
  assert.equal(longer[4].text, 'Verse 5 text.');
  assert.deepEqual(longer[4].cues, ['End']);
  assert.ok(longer.slice(0, 4).every(s => !s.cues.includes('End')));
  assert.deepEqual(passageRange(longer, group), { from: 1, to: 5 });

  const shorter = changePassageRange(deck, group, 3, 3, chapter).filter(s => s.group === group);
  assert.equal(shorter.length, 1);
  assert.equal(shorter[0].reference, 'John 1:3');
  assert.deepEqual(shorter[0].cues, ['Start', 'End']);

  // No text to fetch: slides to type into
  const typed = changePassageRange(deck, group, 2, 5, null).filter(s => s.group === group);
  assert.equal(typed[3].needsText, true);
});

test('changing the verses keeps one-slide passages on one slide and drops half-verse letters', () => {
  const chapter = [1, 2, 3].map(n => ({ verse: n, text: `First ${n}. Second ${n}.` }));
  const one = buildSlides(parseRequestFile('Slide 1: Luke 2:1-2'));
  const range = changePassageRange(one, one[0].group, 1, 3, chapter);
  assert.equal(range.length, 1);
  assert.equal(range[0].text, 'First 1. Second 1. First 2. Second 2. First 3. Second 3.');
  assert.equal(range[0].reference, 'Luke 2:1-3');

  const half = buildSlides(parseRequestFile('Scripture: Mark 5:1-2a\n> 1 First 1. Second 1. 2 First 2.'));
  const whole = changePassageRange(half, half[0].group, 1, 3, chapter);
  assert.deepEqual(whole.map(s => s.text), ['First 1. Second 1.', 'First 2. Second 2.', 'First 3. Second 3.']);
  assert.ok(whole.every(s => s.reference === 'Mark 5:1-3'));
});
