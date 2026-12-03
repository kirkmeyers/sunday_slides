// Worship Scripture: scripture read or shown during worship, from the
// "<date>_DAL_worship_requests.txt" file (see src/worship.js).
// Theme.bin holds three slides of the approved deck (WM Generic/Worship
// Scripture.probundle), with their sample verses blanked. To rebuild it:
//   node scripts/pro-to-theme.js --scrub "<deck>.pro" src/themes/worship-scripture/Theme.bin \
//     "Psalm 34:1-9" "Isaiah 53:1-6 - Man of Sorrows" "Psalm 103:8-14"
// The slides are white text on transparent; the deck has no art.

import themeUrl from './Theme.bin?url';
import layouts from './layouts.js';

// Times New Roman's own line metrics (hhea: 1825 / 443 / 87 per 2048 units)
const TIMES_METRICS = { ascent: 1825 / 2048, descent: 443 / 2048, lineGap: 87 / 2048 };

export default {
  id: 'worship-scripture',
  name: 'Worship Scripture',
  aliases: ['Call to Worship', 'Pastoral Moment'],
  themeUrl,
  assets: {},
  fonts: {
    // Licensed (Monotype, ships with macOS and ProPresenter machines); not bundled
    TimesNewRomanPSMT: { family: 'Times New Roman', weight: 400, local: ['Times New Roman', 'TimesNewRomanPSMT'], file: 'Times New Roman.ttf', metrics: TIMES_METRICS },
    'TimesNewRomanPS-BoldMT': { family: 'Times New Roman', weight: 700, local: ['Times New Roman Bold', 'TimesNewRomanPS-BoldMT'], file: 'Times New Roman Bold.ttf', metrics: TIMES_METRICS },
  },
  layouts,
};
