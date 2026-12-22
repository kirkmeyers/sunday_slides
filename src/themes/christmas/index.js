// "Christmas" lower thirds (Advent 2026, also called More Than a Story, and
// Christmas Eve). There's no ProPresenter theme file for this series, so
// Theme.bin was made from the approved deck's three slides with
// scripts/pro-to-theme.js ("Christmas Eve 26 L3 - APPROVED.pro"). Each slide's
// background art is a full-frame PNG, bundled here.

import themeUrl from './Theme.bin?url';
import nameplateUrl from './2026_CMAS_NP.png?url';
import pointUrl from './2026_CMAS_Points.png?url';
import scriptureUrl from './2026_CMAS_L3.png?url';

// Crimson Roman's line metrics (Crimson Bold, for the bold reference, has the same)
export const CRIMSON_ROMAN = { ascent: 742 / 1024, descent: 282 / 1024, lineGap: 256 / 1024 };

export default {
  id: 'christmas',
  name: 'Christmas',
  // Other names a request's "# theme:" line may use
  aliases: ['Advent', 'More Than a Story', 'Christmas Eve'],
  themeUrl,
  assets: {
    '2026_CMAS_NP.png': nameplateUrl,
    '2026_CMAS_Points.png': pointUrl,
    '2026_CMAS_L3.png': scriptureUrl,
  },
  fonts: {
    // Crimson is free (SIL Open Font License): Crimson Text is bundled and
    // stands in when Crimson isn't installed. The bold reference is Crimson
    // Roman with ProPresenter's bold switch, so it uses the 700 weight.
    // metrics: Crimson's own line metrics (hhea, in ems). Its line gap is part
    // of every line in ProPresenter, but canvas can't see it: 100pt verse text
    // with 10pt extra spacing sits 135px apart, 120pt points 162px.
    'Crimson-Roman': { family: 'Crimson Text', weight: 400, metrics: CRIMSON_ROMAN },
    'Crimson-Semibold': { family: 'Crimson Text', weight: 600, metrics: { ascent: 1049 / 1024, descent: 243 / 1024, lineGap: 92 / 1024 } },
    // Licensed: the installed copy, or a font file loaded in Settings
    'NewIconSerif-Regular': { family: 'New Icon Serif', weight: 400, local: ['New Icon Serif', 'NewIconSerif-Regular'], file: 'New Icon Serif.otf', metrics: { ascent: 0.8, descent: 0.25, lineGap: 0.1 } },
  },
  layouts: {
    // The deck's text boxes aren't named, so these pick them in order:
    // the reference (0) sits in the gold tab above the verse text (1)
    // The reference box is where the theme in ProPresenter has it, taller and
    // higher than the deck's, which centers the text in the tab (2026-12-22)
    scripture: { slide: 'Advent 26 Scripture', text: 1, reference: 0, referenceBounds: { y: 1291.0815635364847, h: 198.94241854820598 } },
    // The deck's point box holds three lines; it was stretched in ProPresenter
    // to fit four (2026-11-30), the most a point may use
    point: { slide: 'Advent 26 Point', textBounds: { y: 1397, h: 657 } },
    // Communicator's name, with the sermon title beneath
    // Moved down from the deck's place, as set in ProPresenter (2026-11-30);
    // the text sits a little higher than the art, so the room above the name
    // and below the title (its letters, not the comma) is the same
    nameplate: { slide: 'Advent 26 Nameplate', text: 'Name', reference: 'Title', moveY: 86, textMoveY: 77.5 },
  },
};
