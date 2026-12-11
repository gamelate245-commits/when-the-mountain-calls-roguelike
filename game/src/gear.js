// Gear: everything the adventurer can find in the pass.
// Each piece opens one danger: the pass is a lock and the gear is its key.
// Consumables (herb, torch) are counted; the rest are carried once found.

export const GEAR = {
  crampons: {
    id: 'crampons',
    name: 'Crampons',
    desc: 'Spiked irons for your boots. Ice no longer makes you slip.',
    color: '#9fd8ff',
  },
  lantern: {
    id: 'lantern',
    name: 'Storm Lantern',
    desc: 'A hooded lamp that burns steady in the dark. The Narrows are lit.',
    color: '#ffd76a',
  },
  cloak: {
    id: 'cloak',
    name: 'Warm Cloak',
    desc: 'Thick wool, lined with goat hair. The blizzard cannot bite you.',
    color: '#c084fc',
  },
  charm: {
    id: 'charm',
    name: 'Ward Charm',
    desc: 'A carved bone charm. It stills the cold of the cursed idol.',
    color: '#7dd3fc',
  },
  spear: {
    id: 'spear',
    name: 'Cold-Iron Spear',
    desc: 'A spear of cold iron. Only it can bite the Mountain Beast.',
    color: '#f0abfc',
  },
  relic: {
    id: 'relic',
    name: 'Sun Relic',
    desc: 'The quest relic. Carry it back to the shrine at Base Camp.',
    color: '#ffd700',
  },
};

/** An item lying on the ground: a gear piece, a consumable, or the quest relic. */
export function makeItem(kind, x, y) {
  return { kind, x, y };
}

export function gearName(kind) {
  if (kind === 'herb') return 'Mountain Herb';
  if (kind === 'torch') return 'Torch';
  return GEAR[kind] ? GEAR[kind].name : kind;
}

export function gearDesc(kind) {
  if (kind === 'herb') return 'Chew it to mend 6 health.';
  if (kind === 'torch') return 'Brandish it to drive wraiths back.';
  return GEAR[kind] ? GEAR[kind].desc : '';
}
