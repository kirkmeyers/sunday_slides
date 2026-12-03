import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRequestFile } from '../src/requests.js';
import { buildSlides } from '../src/slides.js';
import { isWorshipDeck, worshipSection } from '../src/worship.js';

const NOV29 = `# format: sunday-requests 1
# service: 2026-11-29
# theme: Worship Scripture
# title: Worship scripture – Tyler Moffett - Luke 1
# series: Stand Alone
# translation: ESV

Cue: Moment: Call to Worship
Slide 1: Psalm 77:11-15
Cue: Song: Cornerstone
Slide 2: Philippians 3:7-11
Cue: Song: O Come All Ye Faithful (His Name Shall Be)
Slide 3: Isaiah 9:6-7
Slide 4: Philippians 2:9-11
`;

test('a worship deck is known by its title', () => {
  assert.ok(isWorshipDeck({ title: 'Worship scripture – Tyler Moffett - Luke 1' }));
  assert.ok(isWorshipDeck({ title: 'WORSHIP SCRIPTURE - x' }));
  assert.ok(!isWorshipDeck({ title: 'TA- Acts 27 (When Trials Come)' }));
  assert.ok(!isWorshipDeck(undefined));
});

test('song and moment cues', () => {
  assert.deepEqual(worshipSection('Song: Cornerstone'), { kind: 'song', name: 'Cornerstone' });
  assert.deepEqual(worshipSection('Moment: Call to Worship'), { kind: 'moment', name: 'Call to Worship' });
  assert.equal(worshipSection('Show Truman Show poster'), null);
});

test('worship passages carry the song or moment they fall under', () => {
  const slides = buildSlides(parseRequestFile(NOV29)).filter(s => s.kind !== 'nameplate');
  assert.equal(slides.length, 4);
  assert.deepEqual(slides.map(s => s.section?.name), ['Call to Worship', 'Cornerstone',
    'O Come All Ye Faithful (His Name Shall Be)', 'O Come All Ye Faithful (His Name Shall Be)']);
  assert.deepEqual(slides.map(s => s.section?.kind), ['moment', 'song', 'song', 'song']);
  assert.equal(slides[2].section, slides[3].section);
});

test('sermon decks have no sections', () => {
  const p = parseRequestFile(NOV29.replace('Worship scripture – ', 'TA- '));
  assert.ok(buildSlides(p).every(s => !s.section));
});
