// The world: one run of When the Mountain Calls.
// Turns, movement, combat, hazards, the quest, and the pass that changes
// behind you once the quest is done. All randomness comes from the seed.

import { chance } from './rng.js';
import { generatePass, tileAt, isOpenTile, REGIONS } from './pass.js';
import { stepFoe, dist, makeFoe } from './foes.js';
import { GEAR, gearName } from './gear.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_DEAD = 'dead';
export const SCREEN_WIN = 'win';

const COLD_EVERY = 6; // turns between blizzard bites (3 once the pass has changed)

/** A fresh run for a seed. */
export function createGame(seed) {
  const pass = generatePass(seed);
  const start = pass.regions[0].rooms[0];
  return {
    seed,
    quest: pass.quest,
    regions: pass.regions,
    rng: pass.rng,
    region: 0,
    player: {
      x: start.cx, y: start.cy, hp: 20, maxHp: 20,
      gear: [], herbs: 0, torches: 0,
    },
    phase: 'ascent',
    objectiveDone: false,
    changed: false,
    help: false,
    turns: 0,
    kills: 0,
    maxRegion: 0,
    itemsFound: 0,
    coldClock: 0,
    log: [
      'The mountain calls. Climb, adventurer.',
      pass.quest.intro,
      pass.quest.clue,
    ],
    screen: SCREEN_TITLE,
    deathCause: '',
    outcome: '',
  };
}

export function currentRegion(game) {
  return game.regions[game.region];
}

export function hasGear(game, id) {
  return game.player.gear.includes(id);
}

export function playerAttack(game) {
  return hasGear(game, 'spear') ? 6 : 4;
}

export function foeAt(game, x, y) {
  const region = currentRegion(game);
  for (const foe of region.foes) {
    if (foe.x === x && foe.y === y) return foe;
  }
  return null;
}

export function itemAt(game, x, y) {
  const region = currentRegion(game);
  for (const item of region.items) {
    if (item.x === x && item.y === y) return item;
  }
  return null;
}

/** A tile the player may step onto (open ground, stairs, shrine, items). */
export function walkable(game, x, y) {
  const region = currentRegion(game);
  const ch = tileAt(region, x, y);
  return isOpenTile(ch);
}

/** A clear straight line (same row or column) between two tiles. */
export function clearLine(game, x1, y1, x2, y2) {
  const region = currentRegion(game);
  if (x1 !== x2 && y1 !== y2) return false;
  const dx = Math.sign(x2 - x1);
  const dy = Math.sign(y2 - y1);
  let x = x1 + dx;
  let y = y1 + dy;
  while (x !== x2 || y !== y2) {
    const ch = tileAt(region, x, y);
    if (ch === '#' || ch === 'T' || ch === ' ') return false;
    x += dx;
    y += dy;
  }
  return true;
}

/** Can the player see this tile? The Narrows are dark without a lantern. */
export function visible(game, x, y) {
  if (game.region !== 5) return true;
  if (hasGear(game, 'lantern')) return true;
  return dist(x, y, game.player.x, game.player.y) <= 4;
}

export function log(game, msg) {
  game.log.push(msg);
  if (game.log.length > 40) game.log.splice(0, game.log.length - 40);
}

export function hurtPlayer(game, n, why) {
  game.player.hp -= n;
  log(game, why);
  if (game.player.hp <= 0) {
    game.player.hp = 0;
    die(game);
  }
}

export function die(game) {
  game.screen = SCREEN_DEAD;
  game.deathCause = game.log[game.log.length - 1] || 'The mountain was too much.';
  game.outcome = outcomeReport(game, false);
  log(game, 'You fall. The mountain keeps you.');
}

export function killFoe(game, foe, msg) {
  const region = currentRegion(game);
  const i = region.foes.indexOf(foe);
  if (i >= 0) region.foes.splice(i, 1);
  game.kills += 1;
  log(game, msg);
}

function outcomeReport(game, won) {
  const q = game.quest;
  const lines = [
    won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU',
    `Quest: ${q.name} — ${game.objectiveDone ? (won ? 'complete' : 'objective done, but the way home failed') : 'unfinished'}`,
    `Seed ${game.seed} · Regions reached ${game.maxRegion + 1} of 9 · Turns ${game.turns}`,
    `Foes slain ${game.kills} · Gear found ${game.itemsFound}`,
    won ? 'You came down alive, and the mountain will call again.' : 'Another climber will hear the call. Perhaps they will listen better.',
  ];
  return lines.join('\n');
}

/** The altar tile of the Summit (region 9): where the idol waits. */
export function summitAltar(game) {
  return game.regions[8].altar;
}

/** The pass changes once the quest is done: rubble falls, new foes move in. */
export function changePass(game) {
  if (game.changed) return;
  game.changed = true;
  game.phase = 'return';
  const rng = game.rng;
  for (const region of game.regions) {
    // Avalanche rubble: some open floor becomes rock.
    let rubble = 0;
    for (let tries = 0; tries < 60 && rubble < 8; tries += 1) {
      const x = 1 + Math.floor(rng() * 58);
      const y = 1 + Math.floor(rng() * 24);
      if (region.grid[y][x] !== '.') continue;
      // Only rubble open floor, never a corridor bottleneck: keep at least
      // three open neighbours so the pass stays passable on the way home.
      let open = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (region.grid[y + dy][x + dx] !== '#') open += 1;
      }
      if (open < 3) continue;
      if (region.foes.some((f) => f.x === x && f.y === y)) continue;
      if (region.items.some((it) => it.x === x && it.y === y)) continue;
      if (game.player.x === x && game.player.y === y && game.region === region.index) continue;
      region.grid[y][x] = '#';
      rubble += 1;
    }
    // New foes move into the changed pass.
    const defs = REGIONS[region.index].foes;
    for (let i = 0; i < 2; i += 1) {
      const kind = defs[Math.floor(rng() * defs.length)];
      for (let tries = 0; tries < 60; tries += 1) {
        const x = 1 + Math.floor(rng() * 58);
        const y = 1 + Math.floor(rng() * 24);
        if (region.grid[y][x] !== '.') continue;
        if (region.foes.some((f) => f.x === x && f.y === y)) continue;
        region.foes.push(makeFoe(kind, x, y));
        break;
      }
    }
  }
  log(game, 'THE MOUNTAIN STIRS — THE PASS HAS CHANGED! Rubble blocks old paths; new foes move in.');
}

function pickUp(game, item) {
  const region = currentRegion(game);
  const i = region.items.indexOf(item);
  if (i >= 0) region.items.splice(i, 1);
  game.itemsFound += 1;
  const p = game.player;
  if (item.kind === 'herb') {
    p.herbs += 1;
    log(game, 'You pick up a Mountain Herb. [U] to chew it (+6 health).');
    return;
  }
  if (item.kind === 'torch') {
    p.torches += 1;
    log(game, 'You pick up a Torch. [U] to brandish it at wraiths.');
    return;
  }
  p.gear.push(item.kind);
  log(game, `You pick up the ${gearName(item.kind)} — ${GEAR[item.kind].desc}`);
  if (item.kind === 'relic') {
    game.objectiveDone = true;
    log(game, game.quest.done);
    changePass(game);
  }
}

function tryMove(game, dx, dy) {
  const p = game.player;
  const nx = p.x + dx;
  const ny = p.y + dy;
  const region = currentRegion(game);
  const ch = tileAt(region, nx, ny);

  // The cursed idol's cold turns back anyone without a Ward Charm.
  if (game.quest.id === 'curse' && !game.objectiveDone && game.region === 8) {
    const altar = summitAltar(game);
    if (dist(nx, ny, altar.x, altar.y) <= 2 && !hasGear(game, 'charm')) {
      log(game, 'The idol’s cold turns you back! Only a Ward Charm stills it.');
      return false;
    }
  }

  const foe = foeAt(game, nx, ny);
  if (foe) {
    attackFoe(game, foe);
    return true;
  }
  if (!walkable(game, nx, ny)) {
    log(game, 'Blocked. The mountain does not yield there.');
    return false;
  }
  // Ice: without crampons you may slip and lose the step.
  if (ch === '~' && !hasGear(game, 'crampons') && chance(game.rng, 0.3)) {
    log(game, 'You slip on the ice and lose your footing!');
    return true;
  }
  p.x = nx;
  p.y = ny;
  if (ch === '^') hurtPlayer(game, 1, 'Thorns rake your legs for 1.');
  if (game.screen !== SCREEN_PLAY) return true; // died on the thorns

  const item = itemAt(game, nx, ny);
  if (item) pickUp(game, item);

  // Stairs and shrines.
  if (ch === '>') {
    climbTo(game, game.region + 1, 1);
    return 'climbed';
  }
  if (ch === '<') {
    climbTo(game, game.region - 1, -1);
    return 'climbed';
  }
  if (ch === '*' && game.region === 0 && game.objectiveDone) {
    win(game);
    return true;
  }
  return true;
}

/** Move the player to a neighbouring region. dir 1 = up, -1 = down. */
function climbTo(game, next, dir) {
  game.region = next;
  game.maxRegion = Math.max(game.maxRegion, next);
  const region = currentRegion(game);
  const p = game.player;
  if (dir === 1 && region.stairsDown) {
    p.x = region.stairsDown.x;
    p.y = region.stairsDown.y;
  } else if (dir === -1 && region.stairsUp) {
    p.x = region.stairsUp.x;
    p.y = region.stairsUp.y;
  } else {
    p.x = region.rooms[0].cx;
    p.y = region.rooms[0].cy;
  }
  log(game, `Region ${next + 1} of 9 — ${region.name}.`);
  if (next === 8) log(game, 'The Summit. The wind sounds like a voice.');
}

function attackFoe(game, foe) {
  if (foe.kind === 'beast' && !hasGear(game, 'spear')) {
    log(game, 'Your blade cannot bite the Beast’s hide! Cold iron alone wounds it.');
    return;
  }
  let dmg = playerAttack(game);
  if (foe.mode === 'stun') dmg *= 2;
  foe.hp -= dmg;
  foe.mode = '';
  if (foe.hp <= 0) {
    if (foe.kind === 'beast') {
      killFoe(game, foe, 'The Mountain Beast falls! The mountain is quiet.');
      game.objectiveDone = true;
      log(game, game.quest.done);
      changePass(game);
    } else {
      killFoe(game, foe, `You strike the ${foe.name} for ${dmg}. It falls.`);
    }
    return;
  }
  log(game, `You strike the ${foe.name} for ${dmg} (${foe.hp} left).`);
}

function useItem(game) {
  const p = game.player;
  if (p.herbs > 0 && p.hp < p.maxHp) {
    p.herbs -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 6);
    log(game, 'You chew a Mountain Herb. +6 health.');
    return true;
  }
  if (p.torches > 0) {
    p.torches -= 1;
    let pushed = 0;
    for (const foe of currentRegion(game).foes) {
      if (foe.kind !== 'wraith') continue;
      if (dist(foe.x, foe.y, p.x, p.y) > 5) continue;
      for (let step = 0; step < 3; step += 1) {
        const dx = Math.sign(foe.x - p.x);
        const dy = Math.sign(foe.y - p.y);
        const nx = foe.x + dx;
        const ny = foe.y + dy;
        if (walkable(game, nx, ny) && !foeAt(game, nx, ny)) {
          foe.x = nx;
          foe.y = ny;
        } else break;
      }
      pushed += 1;
    }
    log(game, pushed > 0 ? 'You brandish the torch! The wraiths recoil from the flame.' : 'You brandish the torch. Nothing near fears it.');
    return true;
  }
  log(game, 'You have nothing to use. Herbs heal, torches drive wraiths back.');
  return false;
}

function breakIdol(game) {
  if (game.quest.id !== 'curse') {
    log(game, 'There is nothing here to break.');
    return false;
  }
  if (game.objectiveDone) {
    log(game, 'The curse is already broken.');
    return false;
  }
  if (game.region !== 8) {
    log(game, 'The idol waits at the Summit, region 9.');
    return false;
  }
  if (!hasGear(game, 'charm')) {
    log(game, 'You cannot come close enough — the idol’s cold bites. Find a Ward Charm.');
    return false;
  }
  const altar = summitAltar(game);
  const p = game.player;
  if (dist(p.x, p.y, altar.x, altar.y) > 1) {
    log(game, 'Stand beside the idol to break it.');
    return false;
  }
  game.objectiveDone = true;
  log(game, 'You smash the idol! ' + game.quest.done);
  changePass(game);
  return true;
}

function hazards(game) {
  if (game.screen !== SCREEN_PLAY) return;
  // Blizzard Shelf: the cold bites every few turns without a cloak.
  if (game.region === 6 && !hasGear(game, 'cloak')) {
    game.coldClock += 1;
    const every = game.changed ? 3 : COLD_EVERY;
    if (game.coldClock >= every) {
      game.coldClock = 0;
      hurtPlayer(game, 1, 'The blizzard bites you for 1. A Warm Cloak would stop it.');
    }
  }
  // Curse aura: standing near the idol without a charm drains you.
  if (game.quest.id === 'curse' && !game.objectiveDone && game.region === 8 && !hasGear(game, 'charm')) {
    const altar = summitAltar(game);
    if (dist(game.player.x, game.player.y, altar.x, altar.y) <= 3) {
      hurtPlayer(game, 1, 'The idol’s cold seeps into you for 1.');
    }
  }
}

function win(game) {
  game.screen = SCREEN_WIN;
  game.outcome = outcomeReport(game, true);
  log(game, 'You stand at the shrine at Base Camp. The deed is done. The mountain lets you go.');
}

/**
 * One player turn. `action` is one of: up, down, left, right, wait, use, break.
 * Returns true when the action spent a turn (enemies then act).
 */
export function act(game, action) {
  if (game.screen !== SCREEN_PLAY) return false;
  // The help panel pauses nothing and costs no turn: it only toggles.
  if (action === 'help') {
    game.help = !game.help;
    return true;
  }
  let result = false;
  if (action === 'up') result = tryMove(game, 0, -1);
  else if (action === 'down') result = tryMove(game, 0, 1);
  else if (action === 'left') result = tryMove(game, -1, 0);
  else if (action === 'right') result = tryMove(game, 1, 0);
  else if (action === 'wait') {
    log(game, 'You wait, listening to the mountain.');
    result = true;
  } else if (action === 'use') result = useItem(game);
  else if (action === 'break') result = breakIdol(game);
  if (!result || game.screen !== SCREEN_PLAY) return !!result;
  game.turns += 1;
  if (result === 'climbed') return true; // new region's foes do not act on arrival
  // The foes of this region take their turn.
  const api = worldApi(game);
  const region = currentRegion(game);
  const foes = region.foes.slice();
  for (const foe of foes) {
    if (game.screen !== SCREEN_PLAY) break;
    if (!region.foes.includes(foe)) continue; // died during the round
    stepFoe(api, foe);
  }
  hazards(game);
  return true;
}

/** The small API foes.js needs from the world (kept in one place). */
function worldApi(game) {
  return {
    player: game.player,
    rng: game.rng,
    walkable: (x, y) => walkable(game, x, y),
    foeAt: (x, y) => foeAt(game, x, y),
    clearLine: (x1, y1, x2, y2) => clearLine(game, x1, y1, x2, y2),
    hurtPlayer: (n, why) => hurtPlayer(game, n, why),
    log: (msg) => log(game, msg),
    killFoe: (foe, msg) => killFoe(game, foe, msg),
  };
}

/** Start a fresh run from the title screen. */
export function startRun(game) {
  const fresh = createGame(game.seed);
  fresh.screen = SCREEN_PLAY;
  return fresh;
}
