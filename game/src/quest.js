// Quests: each seed sets exactly one.
// A quest is a job, a place, a true clue that names both, and the way home.

export const QUESTS = {
  relic: {
    id: 'relic',
    name: 'Recover the Sun Relic',
    short: 'Recover the relic',
    targetRegion: 8,
    targetName: 'the Old Shrine',
    intro: 'The Sun Relic was left in the Old Shrine, region 8. Bring it home.',
    clue: 'CLUE: "The relic sleeps in the Old Shrine, past the Icefall — region 8."',
    objective: 'Find the Sun Relic in the Old Shrine (region 8).',
    done: 'You lift the Sun Relic. It is warm as morning. Now get home.',
    returnText: 'Carry the Sun Relic back to the shrine at Base Camp (region 1).',
  },
  curse: {
    id: 'curse',
    name: 'Break the Mountain Curse',
    short: 'Break the curse',
    targetRegion: 9,
    targetName: 'the Summit',
    intro: 'A cursed idol squats on the Summit, region 9. Break it — but only a Ward Charm stills its cold.',
    clue: 'CLUE: "The idol waits at the Summit — region 9. Only a Ward Charm stills its cold."',
    objective: 'Reach the idol at the Summit (region 9). Break it with [B].',
    done: 'The idol cracks. The curse lifts like smoke. Now get home.',
    returnText: 'Return to the shrine at Base Camp (region 1) while the way is open.',
  },
  beast: {
    id: 'beast',
    name: 'Drive Out the Beast',
    short: 'Drive out the beast',
    targetRegion: 9,
    targetName: 'the Summit',
    intro: 'The Mountain Beast dens at the Summit, region 9. Only cold iron bites it.',
    clue: 'CLUE: "The Beast dens at the Summit — region 9. Cold iron alone bites it."',
    objective: 'Slay the Mountain Beast at the Summit (region 9).',
    done: 'The Beast falls. The mountain is quiet. Now get home.',
    returnText: 'Return to the shrine at Base Camp (region 1) while the way is open.',
  },
};

export const QUEST_IDS = ['relic', 'curse', 'beast'];

/** The seed's one quest: seed 0 -> relic, 1 -> curse, 2 -> beast, then repeats. */
export function questForSeed(seed) {
  return QUESTS[QUEST_IDS[((seed % 3) + 3) % 3]];
}
