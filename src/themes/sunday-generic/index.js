// "_Sunday Generic" ProPresenter theme: the generic branding look, for
// Sundays outside a series design.
// Theme.bin holds the six 2024 templates. The theme file builds the nameplate
// and the point templates at 1920x1080, so they were scaled 2x to 4K to fill
// the same share of the screen (scripts/scale-theme.js); the scripture template
// is already 4K. To rebuild it after the theme changes:
//   node scripts/scale-theme.js "<ProPresenter>/Themes/_Sunday Generic/Theme" src/themes/sunday-generic/Theme.bin \
//     "Generic Nameplate 2024" "Generic Scripture 2024" "Generic One Line 2024" \
//     "Generic Two Line 2024" "Generic Three Line 2024" "Generic Four Line 2024"
// The theme has no image assets: its bars are plain shapes.

import themeUrl from './Theme.bin?url';

export default {
  id: 'sunday-generic',
  name: 'Sunday Generic',
  themeUrl,
  assets: {},
  fonts: {
    // Free (OFL), bundled in src/fonts
    'ArchivoRoman-Regular': { family: 'Archivo', weight: 400 },
    'ArchivoRoman-Thin': { family: 'Archivo', weight: 100 },
    // The reference and the nameplate name are Archivo Regular with ProPresenter's
    // bold switch on; listed so the bold face loads before text is measured
    'Archivo-Bold': { family: 'Archivo', weight: 700 },
  },
  layouts: {
    // White reference tab above the verse text, on a dark lower-third bar.
    // The tab (the slide's second shape) grows to the right for a long reference
    scripture: { slide: 'Generic Scripture 2024', text: 'Bible Text', reference: 'Bible Reference', widenReference: true, widenFrom: 'left', referenceFrame: 1 },
    // Points and on-screen text: one template per line count, picked by how
    // many lines the text wraps to (Four Line is a smaller size)
    point: { slide: 'Generic One Line 2024', text: 'Bible Text' },
    point2: { slide: 'Generic Two Line 2024', text: 'Bible Text' },
    point3: { slide: 'Generic Three Line 2024', text: 'Bible Text' },
    point4: { slide: 'Generic Four Line 2024', text: 'Bible Text' },
    // Communicator's name, with the sermon title beneath
    nameplate: { slide: 'Generic Nameplate 2024', text: 'Name', reference: 'Title' },
  },
};
