// Foes: the things that live in the pass, and how each one fights.
// Every ordinary foe offers a real choice: each has a tell, and the wrong answer hurts.

export const FOES = {
  mite: {
    kind: 'mite', glyph: 'm', name: 'Ice Mite', hp: 2, dmg: 1, color: '#f472b6',
    blurb: 'A skittering mite. Weak alone, bold in numbers.',
  },
  goat: {
    kind: 'goat', glyph: 'g', name: 'Rock Goat', hp: 6, dmg: 2, color: '#a3e635',
    blurb: 'It lowers its horns and charges in a straight line. Sidestep it.',
  },
  bandit: {
    kind: 'bandit', glyph: 'b', name: 'Stone Bandit', hp: 8, dmg: 2, color: '#fb923c',
    blurb: 'It raises its cudgel for a heavy swing. Step away or strike first.',
  },
  wraith: {
    kind: 'wraith', glyph: 'w', name: 'Snow Wraith', hp: 5, dmg: 1, color: '#7dd3fc',
    blurb: 'Its cold drains you when it stands close. A torch keeps it at bay.',
  },
  beast: {
    kind: 'beast', glyph: 'B', name: 'Mountain Beast', hp: 30, dmg: 4, color: '#ef4444',
    blurb: 'The Beast. Only cold iron bites its hide.',
  },
};

/** A live foe on a region map. `mode` is its telegraph: '' | 'aim' | 'wind' | 'stun'. */
export function makeFoe(kind, x, y) {
  const def = FOES[kind];
  return {
    kind, glyph: def.glyph, name: def.name,
    x, y, hp: def.hp, maxHp: def.hp, dmg: def.dmg,
    mode: '', cooldown: 0, turns: 0,
  };
}

/** Chebyshev distance between two tiles. */
export function dist(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * One foe's turn. The world object supplies: walkable(x, y), foeAt(x, y),
 * hurtPlayer(n, why), log(msg) and the player. Returns nothing; the foe's
 * mode and position are updated in place.
 */
export function stepFoe(world, foe) {
  const p = world.player;
  const d = dist(foe.x, foe.y, p.x, p.y);
  // Attacks land only orthogonally: the player moves and bumps in four
  // directions, so a diagonally adjacent foe could never be hit back.
  const m = manhattan(foe.x, foe.y, p.x, p.y);
  foe.turns += 1;

  if (foe.mode === 'stun') {
    foe.mode = '';
    return; // winded: loses this turn.
  }

  if (foe.kind === 'goat') {
    stepGoat(world, foe, p, d, m);
    return;
  }
  if (foe.kind === 'bandit') {
    stepBandit(world, foe, p, d, m);
    return;
  }
  if (foe.kind === 'wraith') {
    stepWraith(world, foe, p, d, m);
    return;
  }
  // Mites and the Beast: walk at the player, bite when adjacent.
  if (m <= 1) {
    world.hurtPlayer(foe.dmg, `The ${foe.name} bites you for ${foe.dmg}.`);
    return;
  }
  if (d <= 5) moveToward(world, foe, p.x, p.y);
  else wander(world, foe);
}

function stepGoat(world, foe, p, d, m) {
  // Telegraph: player in the same row or column, within 4, with a clear line.
  const aligned = (foe.x === p.x || foe.y === p.y) && d <= 4 && d > 1 && world.clearLine(foe.x, foe.y, p.x, p.y);
  if (foe.mode === 'aim') {
    // The charge: rush up to 2 tiles along the line.
    const dx = Math.sign(p.x - foe.x);
    const dy = Math.sign(p.y - foe.y);
    let hitWall = false;
    let hitPlayer = false;
    for (let step = 0; step < 2; step += 1) {
      const nx = foe.x + dx;
      const ny = foe.y + dy;
      if (nx === p.x && ny === p.y) {
        hitPlayer = true;
        break;
      }
      if (!world.walkable(nx, ny) || world.foeAt(nx, ny)) {
        hitWall = true;
        break;
      }
      foe.x = nx;
      foe.y = ny;
    }
    if (hitPlayer) {
      world.hurtPlayer(4, 'The Rock Goat charges into you for 4! It is winded.');
      foe.mode = 'stun';
    } else if (hitWall) {
      foe.hp -= 2;
      foe.mode = 'stun';
      world.log('The Rock Goat smashes into the rock for 2! It is stunned.');
      if (foe.hp <= 0) world.killFoe(foe, 'The Rock Goat breaks its own neck on the stone.');
    } else {
      foe.mode = '';
    }
    return;
  }
  if (aligned) {
    foe.mode = 'aim';
    world.log('The Rock Goat lowers its horns! Sidestep — or brace for the charge.');
    return;
  }
  if (m <= 1) {
    world.hurtPlayer(foe.dmg, `The Rock Goat butts you for ${foe.dmg}.`);
    return;
  }
  if (d <= 4) moveToward(world, foe, p.x, p.y);
  else wander(world, foe);
}

function stepBandit(world, foe, p, d, m) {
  if (foe.mode === 'wind') {
    // The heavy swing lands now, if you are still beside it.
    if (m <= 1) world.hurtPlayer(5, 'The Stone Bandit’s cudgel crashes down for 5!');
    else world.log('The Stone Bandit’s heavy swing whistles through empty air.');
    foe.mode = '';
    foe.cooldown = 0;
    return;
  }
  if (m <= 1) {
    foe.cooldown += 1;
    if (foe.cooldown >= 3) {
      foe.mode = 'wind';
      world.log('The Stone Bandit raises its cudgel! Step away — the swing lands next turn.');
    } else {
      world.hurtPlayer(foe.dmg, `The Stone Bandit clubs you for ${foe.dmg}.`);
    }
    return;
  }
  if (d <= 4) moveToward(world, foe, p.x, p.y);
  else wander(world, foe);
}

function stepWraith(world, foe, p, d, m) {
  // A torch in your pack keeps a wraith two tiles away: it will not close in.
  const hasTorch = world.player.torches > 0;
  if (m <= 1) {
    world.hurtPlayer(foe.dmg, `The Snow Wraith’s cold seeps into you for ${foe.dmg}.`);
    return;
  }
  if (d <= 5) {
    if (hasTorch && d <= 2) {
      // Shies from the torchlight: drift away instead.
      moveAway(world, foe, p.x, p.y);
      return;
    }
    moveToward(world, foe, p.x, p.y);
  } else {
    wander(world, foe);
  }
}

/** Step one tile toward a target, preferring the axis with the bigger gap. */
export function moveToward(world, foe, tx, ty) {
  const dx = Math.sign(tx - foe.x);
  const dy = Math.sign(ty - foe.y);
  const tries = [];
  if (Math.abs(tx - foe.x) >= Math.abs(ty - foe.y)) {
    tries.push([dx, 0], [0, dy], [dx, dy], [0, -dy], [-dx, 0]);
  } else {
    tries.push([0, dy], [dx, 0], [dx, dy], [-dx, 0], [0, -dy]);
  }
  for (const [sx, sy] of tries) {
    const nx = foe.x + sx;
    const ny = foe.y + sy;
    if (world.walkable(nx, ny) && !world.foeAt(nx, ny) && !(nx === world.player.x && ny === world.player.y)) {
      foe.x = nx;
      foe.y = ny;
      return;
    }
  }
}

function moveAway(world, foe, tx, ty) {
  const dx = Math.sign(foe.x - tx);
  const dy = Math.sign(foe.y - ty);
  const tries = [[dx, 0], [0, dy], [dx, dy], [-dy, dx], [dy, -dx]];
  for (const [sx, sy] of tries) {
    const nx = foe.x + sx;
    const ny = foe.y + sy;
    if (world.walkable(nx, ny) && !world.foeAt(nx, ny) && !(nx === world.player.x && ny === world.player.y)) {
      foe.x = nx;
      foe.y = ny;
      return;
    }
  }
}

function wander(world, foe) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const [dx, dy] = dirs[Math.floor(world.rng() * dirs.length)];
  const nx = foe.x + dx;
  const ny = foe.y + dy;
  if (world.walkable(nx, ny) && !world.foeAt(nx, ny) && !(nx === world.player.x && ny === world.player.y)) {
    foe.x = nx;
    foe.y = ny;
  }
}
