// Staff titles for the nameplate's second line, from watermark.org/team
// (refresh with scripts/team-titles.js).

import TEAM from './team-titles.js';

const words = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter(Boolean);

/** First names, last name and nickname of a card name like "Timothy (TA) Ateek". */
function nameParts(name) {
  const nickname = (name.match(/\(([^)]+)\)/) || [])[1];
  const parts = words(name.replace(/\([^)]*\)/g, ' '));
  return { first: parts[0], last: parts[parts.length - 1], nickname: nickname && words(nickname).join('') };
}

/**
 * The communicator's title on the team page, or '' when they aren't listed.
 * Matches "Timothy Ateek", "TA Ateek", "Tim Ateek" or just "Ateek".
 */
export function staffTitle(communicator, people = TEAM.people) {
  const given = words(communicator || '');
  if (!given.length) return '';
  const last = given[given.length - 1];
  const first = given.length > 1 ? given[0] : null;
  const matches = people.filter(p => {
    const n = nameParts(p.name);
    if (n.last !== last) return false;
    return !first || first === n.first || first === n.nickname || n.first.startsWith(first) || first.startsWith(n.first);
  });
  return matches.length === 1 ? matches[0].title : '';
}
