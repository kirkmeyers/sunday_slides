// Worship Scripture layouts (index.js), kept apart so tests can load them
// without Vite's ?url import
export default {
  // A passage under a Song cue: one column on the left, mirrored on the right
  scripture: {
    slide: 'Psalm 34:1-9', text: 'Bible Text Left', reference: 'Reference Left',
    mirror: { 'Bible Text Right': 'text', 'Reference Right': 'reference' },
    widenReference: true,
  },
  // Too long for one column: two, with a divider and the reference across both
  song2: {
    slide: 'Isaiah 53:1-6 - Man of Sorrows', text: 'Bible Text Left 1', text2: 'Bible Text Left 2', reference: 'Reference Left',
    mirror: { 'Bible Text Right 1': 'text', 'Bible Text Right 2': 'text2', 'Reference Right': 'reference' },
    // Taller boxes are the last step before the operator builds it
    maxHeight: 1676,
    // The dividers run from two lines below the top of the text to two above
    // its end; the template's are set for its 16-line sample
    dividers: { 'Pipe Left': 'Bible Text Left 1', 'Pipe Right': 'Bible Text Right 1' },
    dividerLines: 16,
    widenReference: true,
  },
  // A passage under a Moment cue (Call to Worship, Pastoral Moment): centered
  moment: {
    // A long passage carries on to more slides (worship-layout.js)
    slide: 'Psalm 103:8-14', text: 'Bible Text', reference: 'Reference',
    widenReference: true,
  },
  // Any other text: the centered box, no reference
  point: { slide: 'Psalm 103:8-14', text: 'Bible Text', clear: ['Reference'] },
};
