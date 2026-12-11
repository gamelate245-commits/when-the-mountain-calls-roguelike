// Screenshot scenes behind ?shot=cover|encounter|return|ending.
// Each one plays the real rules forward from a fresh run for a fixed seed,
// steered by a small autopilot that pathfinds with BFS, picks up gear, fights
// what blocks it and uses herbs when hurt — so every frame is what a real
// game looks like, and the same seed always gives the same frame.

import { act, currentRegion, foeAt, itemAt, walkable, hasGear, summitAltar, clearLine, SCREEN_PLAY, SCREEN_WIN } from './world.js';
import { tileAt, COLS, ROWS } from './pass.js';
import { dist, manhattan } from './foes.js';

/**
 * Breadth-first path from (sx, sy) to (tx, ty) on the current region.
 * Foe tiles count as blocked when avoidFoes, thorn tiles when avoidThorns.
 * Stairs are never a shortcut: a path never crosses a stairs tile unless
 * that tile is the target, so the pilot never changes region by accident.
 * Returns the steps (not counting the start) or null when unreachable.
 */
function findPath(game, sx, sy, tx, ty, avoidFoes, avoidThorns) {
  if (sx === tx && sy === ty) return [];
  const key = (x, y) => y * COLS + x;
  const prev = new Map();
  const seen = new Set([key(sx, sy)]);
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (seen.has(key(nx, ny))) continue;
      if (!walkable(game, nx, ny)) continue;
      if (avoidFoes && foeAt(game, nx, ny)) continue;
      if (avoidThorns && tileAt(currentRegion(game), nx, ny) === '^') continue;
      const ch = tileAt(currentRegion(game), nx, ny);
      if ((ch === '>' || ch === '<') && !(nx === tx && ny === ty)) continue;
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), [x, y]);
      if (nx === tx && ny === ty) {
        const steps = [[nx, ny]];
        let cur = [x, y];
        while (!(cur[0] === sx && cur[1] === sy)) {
          steps.unshift(cur);
          cur = prev.get(key(cur[0], cur[1]));
        }
        return steps;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** One step toward (tx, ty): 'up'|'down'|'left'|'right', or 'wait' if stuck.
 * Routes around foes first; only steps onto a foe when no other way exists.
 * Already standing on the target (a stairs tile you arrived on): step off
 * it first, so the next step back onto it triggers the climb. */
function stepToward(game, tx, ty, avoidFoes = true) {
  const p = game.player;
  if (p.x === tx && p.y === ty) {
    for (const [dx, dy, dir] of [[1, 0, 'right'], [-1, 0, 'left'], [0, 1, 'down'], [0, -1, 'up']]) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (walkable(game, nx, ny) && !foeAt(game, nx, ny)) return dir;
    }
    return 'wait';
  }
  let path = findPath(game, p.x, p.y, tx, ty, avoidFoes, true);
  if (!path) path = findPath(game, p.x, p.y, tx, ty, avoidFoes, false);
  if (!path) path = findPath(game, p.x, p.y, tx, ty, false, true);
  if (!path) path = findPath(game, p.x, p.y, tx, ty, false, false);
  if (!path || path.length === 0) return 'wait';
  const [nx, ny] = path[0];
  if (nx > p.x) return 'right';
  if (nx < p.x) return 'left';
  if (ny > p.y) return 'down';
  return 'up';
}

/** Sidestep out of a telegraphing goat's charge line, or away from a bandit winding up. */
function dodgeTelegraph(game) {
  const p = game.player;
  for (const foe of currentRegion(game).foes) {
    if (foe.mode === 'aim' && (p.x === foe.x || p.y === foe.y) && dist(p.x, p.y, foe.x, foe.y) <= 4) {
      // Step perpendicular to the charge line.
      const dirs = foe.x === p.x ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
      for (const [dx, dy] of dirs) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (walkable(game, nx, ny) && !foeAt(game, nx, ny)) {
          return dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
        }
      }
    }
    if (foe.mode === 'wind' && manhattan(p.x, p.y, foe.x, foe.y) <= 1) {
      // Step away from the heavy swing.
      const dx = Math.sign(p.x - foe.x);
      const dy = Math.sign(p.y - foe.y);
      const nx = p.x + (dx !== 0 ? dx : 1);
      const ny = p.y + dy;
      if (walkable(game, nx, ny) && !foeAt(game, nx, ny)) {
        return nx > p.x ? 'right' : nx < p.x ? 'left' : ny > p.y ? 'down' : 'up';
      }
    }
  }
  return null;
}

function nearestGearItem(game) {
  const region = currentRegion(game);
  let best = null;
  let bestD = Infinity;
  for (const item of region.items) {
    if (item.kind === 'herb' || item.kind === 'torch' || item.kind === 'relic') continue;
    const d = dist(game.player.x, game.player.y, item.x, item.y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

/** Step into the weakest adjacent foe (an attack), or null when none is adjacent. */
function attackAdjacent(game) {
  const p = game.player;
  let best = null;
  for (const foe of currentRegion(game).foes) {
    if (manhattan(foe.x, foe.y, p.x, p.y) <= 1 && (!best || foe.hp < best.hp)) best = foe;
  }
  if (!best) return null;
  if (best.x > p.x) return 'right';
  if (best.x < p.x) return 'left';
  if (best.y > p.y) return 'down';
  return 'up';
}

/** One step away from the foes crowding the player, or null when no safe step exists. */
function fleeStep(game) {
  const p = game.player;
  let best = null;
  let bestScore = -1;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!walkable(game, nx, ny) || foeAt(game, nx, ny)) continue;
    let minD = Infinity;
    for (const foe of currentRegion(game).foes) {
      minD = Math.min(minD, dist(nx, ny, foe.x, foe.y));
    }
    if (minD > bestScore) {
      bestScore = minD;
      best = dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
    }
  }
  return best;
}

/** The nearest herb on this region's floor, or null when there is none. */
function nearestHerb(game) {
  const p = game.player;
  let best = null;
  let bestD = Infinity;
  for (const item of currentRegion(game).items) {
    if (item.kind !== 'herb') continue;
    const d = dist(p.x, p.y, item.x, item.y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

/**
 * One autopilot turn: heal when hurt, dodge telegraphs, fight back when a
 * foe is on top of you (flee when two are), grab herbs and gear, then head
 * for the objective — or, once it is done, for the shrine back home.
 */
function pilotTurn(game) {
  const p = game.player;
  if (p.hp <= 7 && p.herbs > 0) return 'use';
  if (p.hp <= 4 && p.torches > 0 && p.herbs === 0) return 'use';
  const dodge = dodgeTelegraph(game);
  if (dodge) return dodge;
  const adjacent = currentRegion(game).foes.filter((f) => manhattan(f.x, f.y, p.x, p.y) <= 1);
  if (adjacent.length >= 2 && p.hp < 14) {
    const flee = fleeStep(game);
    if (flee) return flee;
  }
  if (adjacent.length >= 1) {
    const attack = attackAdjacent(game);
    if (attack) return attack;
  }
  // A herb is worth a detour when hurt and short on them: the target never
  // changes with distance, so the pilot cannot flap between two targets.
  if (p.hp <= 12 && p.herbs < 2) {
    const herb = nearestHerb(game);
    if (herb) return stepToward(game, herb.x, herb.y);
  }

  if (!game.objectiveDone) {
    // The quest's own target comes first.
    if (game.quest.id === 'relic' && game.region === 7) {
      const relic = currentRegion(game).items.find((it) => it.kind === 'relic');
      if (relic) return stepToward(game, relic.x, relic.y);
    }
    if (game.quest.id === 'curse' && game.region === 8) {
      const altar = summitAltar(game);
      if (hasGear(game, 'charm') && dist(p.x, p.y, altar.x, altar.y) <= 1) return 'break';
      // Step to a tile beside the altar.
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ax = altar.x + dx;
        const ay = altar.y + dy;
        if (walkable(game, ax, ay) && !foeAt(game, ax, ay)) return stepToward(game, ax, ay);
      }
    }
    if (game.quest.id === 'beast' && game.region === 8) {
      const beast = currentRegion(game).foes.find((f) => f.kind === 'beast');
      if (beast) return stepToward(game, beast.x, beast.y);
    }
    // Gear this region holds is worth the detour.
    const gear = nearestGearItem(game);
    if (gear) return stepToward(game, gear.x, gear.y);
    // Otherwise climb.
    const stairs = currentRegion(game).stairsUp;
    if (stairs) return stepToward(game, stairs.x, stairs.y);
    return 'wait';
  }

  // The way home: down the stairs, then to the shrine at Base Camp.
  if (game.region === 0) {
    const shrine = currentRegion(game).shrine;
    return stepToward(game, shrine.x, shrine.y);
  }
  const stairs = currentRegion(game).stairsDown;
  if (stairs) return stepToward(game, stairs.x, stairs.y);
  return 'wait';
}

function runTurns(game, maxTurns, stopWhen) {
  for (let i = 0; i < maxTurns; i += 1) {
    if (game.screen !== SCREEN_PLAY) break;
    if (stopWhen && stopWhen(game)) break;
    act(game, pilotTurn(game));
  }
}

export { pilotTurn, findPath, stepToward };

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * Scenes: cover (early climb, a foe close by), encounter (a goat mid-charge
 * telegraph), return (the changed pass on the way home), ending (the win).
 */
export function stageShot(name, game) {
  if (name === 'encounter') {
    // Find a goat, get close, then line up with it (by pathfinding, never by
    // bumping into walls) until it lowers its horns — the telegraph.
    for (let i = 0; i < 300 && game.screen === SCREEN_PLAY; i += 1) {
      const p = game.player;
      if (p.hp <= 7 && p.herbs > 0) {
        act(game, 'use');
        continue;
      }
      const region = currentRegion(game);
      const goat = region.foes.find((f) => f.kind === 'goat');
      if (!goat) {
        act(game, pilotTurn(game));
        continue;
      }
      if (goat.mode === 'aim') break;
      if (p.hp <= 4 && p.herbs === 0) break; // alive for the shot, barely
      // Fight back: an adjacent foe would otherwise hit you for free
      // while you wait for the goat's telegraph.
      const adjacent = region.foes.filter((f) => manhattan(f.x, f.y, p.x, p.y) <= 1);
      if (adjacent.length > 0) {
        const weakest = adjacent.reduce((a, b) => (a.hp <= b.hp ? a : b));
        act(game, weakest.x > p.x ? 'right' : weakest.x < p.x ? 'left' : weakest.y > p.y ? 'down' : 'up');
        continue;
      }
      // Line up in the goat's row or column, two to four tiles away with a
      // clear line, then wait one turn: the goat telegraphs on its turn.
      if ((p.x === goat.x || p.y === goat.y) && dist(p.x, p.y, goat.x, goat.y) <= 4 && dist(p.x, p.y, goat.x, goat.y) > 1 && clearLine(game, p.x, p.y, goat.x, goat.y)) {
        act(game, 'wait');
        continue;
      }
      let best = null;
      let bestD = Infinity;
      for (let d = 2; d <= 4; d += 1) {
        for (const [tx, ty] of [[goat.x + d, goat.y], [goat.x - d, goat.y], [goat.x, goat.y + d], [goat.x, goat.y - d]]) {
          if (!walkable(game, tx, ty) || foeAt(game, tx, ty)) continue;
          if (!clearLine(game, tx, ty, goat.x, goat.y)) continue;
          const dd = dist(p.x, p.y, tx, ty);
          if (dd < bestD) {
            bestD = dd;
            best = [tx, ty];
          }
        }
      }
      if (best) act(game, stepToward(game, best[0], best[1]));
      else act(game, stepToward(game, goat.x, goat.y, true));
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'return' || name === 'ending') {
    // Play the whole ascent, do the quest, then head home.
    runTurns(game, 1500, (g) => g.objectiveDone);
    if (game.screen !== SCREEN_PLAY) return { screen: game.screen };
    if (name === 'return') {
      // Come down two regions through the changed pass.
      const startRegion = game.region;
      runTurns(game, 400, (g) => g.region <= startRegion - 2);
      return { screen: SCREEN_PLAY };
    }
    // Ending: all the way home to the shrine.
    runTurns(game, 1500, (g) => g.screen === SCREEN_WIN);
    return { screen: game.screen };
  }

  // Cover: climb a little way — at least a dozen turns in, so the shot shows
  // the climb under way — until a foe is close by, at most 30 turns.
  runTurns(game, 30, (g) => {
    const p = g.player;
    return g.turns >= 12 && currentRegion(g).foes.some((f) => manhattan(f.x, f.y, p.x, p.y) <= 1);
  });
  return { screen: SCREEN_PLAY };
}
