/**
 * Worship scripture: the second request file the pco-listener writes each
 * Sunday (<date>_DAL_worship_requests.txt). Its title starts "Worship
 * scripture", each song or moment is a cue ("Song: Cornerstone", "Moment:
 * Call to Worship"), and each passage under it is one "Slide n:" line.
 *
 * In the Worship Scripture theme a passage under a Song cue is set in the
 * split layout (mirrored on both halves of the screen) and one under a Moment
 * cue in the centered layout. See fitWorship in slides.js.
 */

/** A worship deck's request header: its title starts with "Worship scripture". */
export function isWorshipDeck(header) {
  return /^\s*worship scripture\b/i.test(header?.title || '');
}

/** "Song: Cornerstone" -> { kind: 'song', name: 'Cornerstone' }; null for other cues. */
export function worshipSection(cue) {
  const m = String(cue || '').match(/^\s*(Song|Moment)\s*:\s*(.+)$/i);
  return m ? { kind: m[1].toLowerCase(), name: m[2].trim() } : null;
}
