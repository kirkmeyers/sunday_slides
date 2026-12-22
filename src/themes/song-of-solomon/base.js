// Song of Solomon (January 2027): the Sunday series, plus Men's Night and
// Women's Night in their own colors. Theme.bin was made from the approved deck
// ("20261215 Song of Solomon - Final"), whose sample text was scrubbed:
//   node scripts/pro-to-theme.js --scrub --image "<id>.png=SOS_GreenBox.png" ... \
//     "20261215 Song of Solomon - Final.pro" src/themes/song-of-solomon/Theme.bin \
//     "Song of Solomon Scripture" "Song of Solomon Point" "Song of Solomon Name" \
//     "Song of Solomon Men's Night Scripture" "Song of Solomon Men's Night Point" \
//     "Song of Solomon Women's Night Scripture" "Song of Solomon Women's Night Point"
// The backgrounds come from the video layer.

import themeUrl from './Theme.bin?url';
import nameplateUrl from './SOS_NameplateBox.png?url';

/** One look: its slides are named "Song of Solomon <night>Scripture" and "… Point". */
export function songOfSolomon({ id, name, aliases, night = '', box, boxUrl }) {
  return {
    id,
    name,
    aliases,
    themeUrl,
    assets: { [box]: boxUrl, 'SOS_NameplateBox.png': nameplateUrl },
    // Dark text on a cream background: preview it on a light one, and dim words
    // with transparency (darkening them, as on dark themes, would stress them)
    previewBg: 'light',
    dimAlpha: true,
    fonts: {
      // Licensed: the installed copies, or font files loaded in Settings.
      // metrics: the font's own (hhea, in ems); canvas can't see its line gap
      TAYLennonRegular: { family: 'TAY Lennon', weight: 400, local: ['TAY Lennon', 'TAYLennonRegular'], file: 'TAYLennonRegular.otf', metrics: { ascent: 0.88, descent: 0.32, lineGap: 0.171 } },
      PavilionRegular: { family: 'Pavilion', weight: 400, local: ['Pavilion', 'PavilionRegular'], file: 'Pavilion_Regular.otf' },
      // Free (OFL), bundled
      'CrimsonText-Regular': { family: 'Crimson Text', weight: 400, metrics: { ascent: 1026 / 1024, descent: 297 / 1024, lineGap: 92 / 1024 } },
    },
    layouts: {
      // Verse text above the reference in its hand-drawn frame. The deck sizes
      // each frame about 90px wider than its reference, so a longer one
      // ("Song of Solomon 2:15-17") widens the frame to keep that room
      scripture: { slide: `Song of Solomon ${night}Scripture`, text: 'Bible Text', reference: 'Reference', widenReference: true, referencePad: 90, referenceFrame: box },
      point: { slide: `Song of Solomon ${night}Point` },
      // Communicator's name and title; the nights share the Sunday nameplate.
      // The frame is drawn art, so text wider than its inside is flagged
      nameplate: { slide: 'Song of Solomon Name', text: 'Name', reference: 'Title', artWidth: 1480 },
    },
  };
}
