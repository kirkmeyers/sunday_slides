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
    widenReference: true,
  },
  // A passage under a Moment cue (Call to Worship, Pastoral Moment): centered
  moment: {
    slide: 'Psalm 103:8-14', text: 'Bible Text', reference: 'Reference',
    // Grows down to y 2007, then it's flagged
    maxHeight: 1494,
    widenReference: true,
  },
  // Any other text: the centered box, no reference
  point: { slide: 'Psalm 103:8-14', text: 'Bible Text', clear: ['Reference'] },
};
