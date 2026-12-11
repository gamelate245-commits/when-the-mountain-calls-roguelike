// The pass: nine connected regions of one mountain, grown from a seed.
// Each region is a small map of rooms and corridors with its own terrain,
// its own foes, and the gear or clue the climb needs.

import { mulberry32, ri, chance, pick, shuffle } from './rng.js';
import { questForSeed } from './quest.js';
import { makeFoe } from './foes.js';
import { makeItem } from './gear.js';

export const COLS = 60;
export const ROWS = 26;

export const REGIONS = [
  { name: 'Base Camp', theme: 'grass', foes: ['mite', 'mite'] },
  { name: 'Pinewood', theme: 'trees', foes: ['mite', 'goat', 'mite'] },
  { name: 'Goat Trail', theme: 'scree', foes: ['goat', 'goat', 'mite'] },
  { name: 'Stone Steps', theme: 'chasm', foes: ['bandit', 'goat', 'mite'] },
  { name: 'Icefall', theme: 'ice', foes: ['wraith', 'mite', 'goat'] },
  { name: 'The Narrows', theme: 'dark', foes: ['bandit', 'wraith', 'mite'] },
  { name: 'Blizzard Shelf', theme: 'cold', foes: ['wraith', 'wraith', 'goat'] },
  { name: 'The Old Shrine', theme: 'shrine', foes: ['wraith', 'bandit', 'goat'] },
  { name: 'The Summit', theme: 'summit', foes: ['wraith', 'bandit', 'goat'] },
];

// Where each piece of gear waits, by region index (0-based).
const GEAR_PLACEMENT = [
  { region: 2, gear: 'crampons' }, // before the Icefall (region 5)
  { region: 4, gear: 'lantern' }, // before the dark Narrows (region 6)
  { region: 5, gear: 'cloak' }, // before the Blizzard Shelf (region 7)
  { region: 4, gear: 'charm' }, // curse quest only; placed only then
  { region: 5, gear: 'spear' }, // beast quest only; placed only then
];

function blankGrid() {
  const g = [];
  for (let y = 0; y < ROWS; y += 1) g.push(new Array(COLS).fill('#'));
  return g;
}

function carveRoom(g, x, y, w, h) {
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) {
      if (xx > 0 && yy > 0 && xx < COLS - 1 && yy < ROWS - 1) g[yy][xx] = '.';
    }
  }
}

function carveCorridor(g, x1, y1, x2, y2) {
  let x = x1;
  let y = y1;
  while (x !== x2) {
    if (g[y][x] === '#') g[y][x] = '.';
    x += Math.sign(x2 - x);
  }
  while (y !== y2) {
    if (g[y][x] === '#') g[y][x] = '.';
    y += Math.sign(y2 - y);
  }
  if (g[y][x] === '#') g[y][x] = '.';
}

function randomFloorTile(rng, g) {
  for (let tries = 0; tries < 400; tries += 1) {
    const x = ri(rng, 1, COLS - 2);
    const y = ri(rng, 1, ROWS - 2);
    if (g[y][x] === '.') return { x, y };
  }
  return { x: 2, y: 2 };
}

function openNeighbours(g, x, y) {
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (g[y + dy][x + dx] !== '#') n += 1;
  }
  return n;
}

function scatter(g, rng, glyph, count, avoid) {
  let placed = 0;
  for (let tries = 0; tries < count * 20 && placed < count; tries += 1) {
    const t = randomFloorTile(rng, g);
    if (avoid && avoid.some((a) => a.x === t.x && a.y === t.y)) continue;
    if (g[t.y][t.x] !== '.') continue;
    // Blocking terrain (trees) only on open floor, never in a 1-wide
    // corridor: a corridor tile has exactly two open neighbours.
    if (glyph === 'T' && openNeighbours(g, t.x, t.y) < 3) continue;
    g[t.y][t.x] = glyph;
    placed += 1;
  }
}

function buildRegion(rng, index) {
  const def = REGIONS[index];
  const g = blankGrid();
  const rooms = [];
  let tries = 0;
  while (rooms.length < 7 && tries < 300) {
    tries += 1;
    const w = ri(rng, 8, 13);
    const h = ri(rng, 5, 8);
    const x = ri(rng, 1, COLS - w - 1);
    const y = ri(rng, 1, ROWS - h - 1);
    let overlap = false;
    for (const r of rooms) {
      if (x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y) {
        overlap = true;
        break;
      }
    }
    if (overlap) continue;
    carveRoom(g, x, y, w, h);
    rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
  }
  // Connect the rooms in order so the region reads as one walk.
  for (let i = 1; i < rooms.length; i += 1) {
    carveCorridor(g, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy);
  }
  if (rooms.length === 0) {
    carveRoom(g, 2, 2, 10, 6);
    rooms.push({ x: 2, y: 2, w: 10, h: 6, cx: 7, cy: 5 });
  }

  const first = rooms[0];
  const last = rooms[rooms.length - 1];
  const stairsDown = index === 0 ? null : { x: first.cx, y: first.cy };
  const stairsUp = index === 8 ? null : { x: last.cx, y: last.cy };
  if (stairsDown) g[stairsDown.y][stairsDown.x] = '<';
  if (stairsUp) g[stairsUp.y][stairsUp.x] = '>';
  const shrine = { x: first.cx, y: first.cy };
  if (index === 0) g[shrine.y][shrine.x] = '*';
  // The altar lives in its own room, never on a stairs tile: the Old Shrine's
  // altar is mid-region, the Summit's beside the Beast's den.
  let altar = null;
  if (index === 7) {
    const mid = rooms[Math.floor(rooms.length / 2)];
    altar = { x: mid.cx, y: mid.cy };
    g[altar.y][altar.x] = '*';
  }
  if (index === 8) {
    altar = { x: last.cx, y: last.cy };
    g[altar.y][altar.x] = '*';
  }

  // Theme terrain.
  const avoid = [stairsDown, stairsUp, shrine, altar].filter(Boolean);
  if (def.theme === 'trees') scatter(g, rng, 'T', 10, avoid);
  if (def.theme === 'scree') scatter(g, rng, ',', 26, avoid);
  if (def.theme === 'ice') scatter(g, rng, '~', 22, avoid);
  if (def.theme === 'chasm') {
    scatter(g, rng, '^', 6, avoid);
    // A chasm band with one bridge across it — only on open floor, so no
    // corridor is ever severed (a corridor tile has two open neighbours).
    const by = ri(rng, 8, ROWS - 9);
    const bx = ri(rng, 10, COLS - 11);
    for (let x = 2; x < COLS - 2; x += 1) {
      if (g[by][x] === '.' && openNeighbours(g, x, by) >= 3) g[by][x] = ' ';
    }
    for (let y = Math.max(1, by - 2); y <= Math.min(ROWS - 2, by + 2); y += 1) {
      if (g[y][bx] === ' ' || g[y][bx] === '.') g[y][bx] = '=';
    }
  }
  if (def.theme === 'cold' || def.theme === 'ice') scatter(g, rng, ',', 8, avoid);
  if (def.theme === 'shrine' || def.theme === 'summit') scatter(g, rng, ',', 10, avoid);

  return {
    index, name: def.name, theme: def.theme,
    grid: g, rooms, stairsDown, stairsUp, shrine, altar,
    foes: [], items: [],
  };
}

function placeFoes(rng, region, questId) {
  const def = REGIONS[region.index];
  const kinds = shuffle(rng, def.foes.slice());
  const count = 2 + region.index;
  for (let i = 0; i < count; i += 1) {
    const kind = kinds[i % kinds.length];
    const t = randomFloorTile(rng, region.grid);
    if (region.stairsUp && t.x === region.stairsUp.x && t.y === region.stairsUp.y) continue;
    if (region.stairsDown && t.x === region.stairsDown.x && t.y === region.stairsDown.y) continue;
    region.foes.push(makeFoe(kind, t.x, t.y));
  }
  // The Beast dens at the Summit, alone in its room.
  if (questId === 'beast' && region.index === 8) {
    const t = { x: region.rooms[region.rooms.length - 1].cx, y: region.rooms[region.rooms.length - 1].cy };
    region.foes.push(makeFoe('beast', t.x, t.y + 1));
  }
}

function placeItems(rng, region, questId) {
  // Gear the climb needs, in its region.
  for (const p of GEAR_PLACEMENT) {
    if (p.region !== region.index) continue;
    if (p.gear === 'charm' && questId !== 'curse') continue;
    if (p.gear === 'spear' && questId !== 'beast') continue;
    const t = randomFloorTile(rng, region.grid);
    region.items.push(makeItem(p.gear, t.x, t.y));
  }
  // Herbs and a torch or two along the way.
  const herbs = region.index === 0 ? 1 : 2;
  for (let i = 0; i < herbs; i += 1) {
    const t = randomFloorTile(rng, region.grid);
    region.items.push(makeItem('herb', t.x, t.y));
  }
  if (region.index === 3 || region.index === 5) {
    const t = randomFloorTile(rng, region.grid);
    region.items.push(makeItem('torch', t.x, t.y));
  }
  // The relic waits on the Old Shrine's altar; the idol on the Summit altar.
  if (questId === 'relic' && region.index === 7) {
    region.items.push(makeItem('relic', region.altar.x, region.altar.y));
  }
}

/** Flood fill from a region's first room: every stair and item must be reachable. */
function regionConnected(region) {
  const seen = new Set();
  const start = region.rooms[0];
  const key = (x, y) => y * COLS + x;
  const queue = [[start.cx, start.cy]];
  seen.add(key(start.cx, start.cy));
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (seen.has(key(nx, ny))) continue;
      if (!isOpenTile(region.grid[ny][nx])) continue;
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  const targets = [];
  if (region.stairsUp) targets.push(region.stairsUp);
  if (region.stairsDown) targets.push(region.stairsDown);
  for (const item of region.items) targets.push(item);
  return targets.every((t) => seen.has(key(t.x, t.y)));
}

/**
 * Build the whole pass for a seed: nine regions, one quest, gear and foes.
 * Deterministic: the same seed builds the same pass every time. A region
 * that fails its connectivity check is rebuilt (the rng stream advances,
 * so the rebuild differs but stays deterministic).
 */
export function generatePass(seed) {
  const rng = mulberry32(seed);
  const quest = questForSeed(seed);
  const regions = [];
  for (let i = 0; i < 9; i += 1) {
    let region;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      region = buildRegion(rng, i);
      placeFoes(rng, region, quest.id);
      placeItems(rng, region, quest.id);
      if (regionConnected(region)) break;
    }
    regions.push(region);
  }
  return { seed, quest, regions, rng };
}

/** The tile at (x, y) of a region, '#' outside the map. */
export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
  return region.grid[y][x];
}

/** Tiles the player can step on (void ' ' and walls block; the rest is open). */
export function isOpenTile(ch) {
  return ch !== '#' && ch !== ' ' && ch !== 'T';
}
