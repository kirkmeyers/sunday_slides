// "_NOPAW" ProPresenter theme (Night of Prayer and Worship).
// Theme.bin is a straight copy of the theme's `Theme` file; layouts below name
// which template slide and text boxes each kind of slide uses. The theme has
// no image assets of its own.

import themeUrl from './Theme.bin?url';

export default {
  id: 'nopaw',
  name: 'NOPAW',
  themeUrl,
  assets: {},
  fonts: {
    // Free fonts, bundled. Crimson Text stands in for Crimson Roman when it isn't installed.
    'DMSerifText-Regular': { family: 'DM Serif Text', weight: 400 },
    // Crimson Roman's line metrics, line gap included, as ProPresenter spaces it
    'Crimson-Roman': { family: 'Crimson Text', weight: 400, metrics: { ascent: 742 / 1024, descent: 282 / 1024, lineGap: 256 / 1024 } },
    // Licensed: the installed copy, or a font file loaded in Settings
    'NHaasGroteskDSPro-55Rg': { family: 'Neue Haas Grotesk Display Pro', weight: 400, local: ['Neue Haas Grotesk Display Pro', 'NHaasGroteskDSPro-55Rg', 'NeueHaasGroteskDisplayPro-55Roman'], file: 'NeueHaasGroteskDisplayPro-55Roman.otf' },
  },
  layouts: {
    // Reference above centered verse text
    scripture: { slide: 'NOPAW Sans Serif not Blocked', text: 'Bible Text', reference: 'Reference' },
    // The point's only box is named "Reference" in the theme
    point: { slide: 'NOPAW Point', text: 'Reference' },
  },
};
