// Rendering: the ASCII mountain on a canvas.
// One screen at a time — title, play, death, victory — drawn from the game
// state alone, so a screenshot is exactly what a player sees.

import { COLS, ROWS, tileAt } from './pass.js';
import { currentRegion, hasGear, visible, playerAttack, SCREEN_TITLE, SCREEN_DEAD, SCREEN_WIN } from './world.js';
import { FOES } from './foes.js';
import { gearName } from './gear.js';

const CELL_W = 16;
const CELL_H = 20;
const MAP_X = 16;
const MAP_Y = 64;
const HUD_X = 992;
const HUD_W = 272;
const LOG_Y = 606;
const W = 1280;
const H = 800;

const TILE_COLORS = {
  '#': '#46536a',
  '.': '#7d8aa0',
  ',': '#5d7d4e',
  T: '#3f7d3a',
  '~': '#6fc3df',
  '^': '#c0564f',
  '=': '#b7791f',
  '>': '#f6e05e',
  '<': '#f6e05e',
  '*': '#ffd700',
  '!': '#e879f9',
  ' ': '#0d1117',
};

const MOUNTAIN_ART = [
  '              /\\',
  '             /  \\        /\\',
  '            /    \\      /  \\',
  '           /  /\\  \\    /    \\',
  '          /  /  \\  \\  /  /\\  \\',
  '         /  /    \\  \\/  /  \\  \\',
  '        /__/      \\____/    \\__\\',
];

function hpBar(hp, maxHp, width) {
  const filled = Math.round((hp / maxHp) * width);
  return '[' + '#'.repeat(Math.max(0, filled)) + '-'.repeat(Math.max(0, width - filled)) + ']';
}

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width && line.length > 0) {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function text(str, x, y, color, font = '15px monospace', align = 'left') {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.fillText(str, x, y);
  }

  function drawMap(game) {
    const region = currentRegion(game);
    const p = game.player;
    ctx.fillStyle = '#10151d';
    ctx.fillRect(MAP_X - 4, MAP_Y - 4, COLS * CELL_W + 8, ROWS * CELL_H + 8);
    ctx.font = '16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!visible(game, x, y)) continue; // darkness hides the tile
        const ch = tileAt(region, x, y);
        const cx = MAP_X + x * CELL_W + CELL_W / 2;
        const cy = MAP_Y + y * CELL_H + CELL_H / 2;
        ctx.fillStyle = TILE_COLORS[ch] || '#7d8aa0';
        ctx.fillText(ch, cx, cy + 1);
      }
    }
    // Items on the ground.
    for (const item of region.items) {
      if (!visible(game, item.x, item.y)) continue;
      ctx.fillStyle = item.kind === 'relic' ? '#ffd700' : '#e879f9';
      ctx.fillText('!', MAP_X + item.x * CELL_W + CELL_W / 2, MAP_Y + item.y * CELL_H + CELL_H / 2 + 1);
    }
    // Foes.
    for (const foe of region.foes) {
      if (!visible(game, foe.x, foe.y)) continue;
      const def = FOES[foe.kind];
      ctx.fillStyle = foe.mode === 'aim' ? '#facc15' : foe.mode === 'wind' ? '#fb923c' : def.color;
      ctx.fillText(foe.mode === 'aim' ? 'G' : foe.mode === 'stun' ? foe.glyph.toLowerCase() : foe.glyph,
        MAP_X + foe.x * CELL_W + CELL_W / 2, MAP_Y + foe.y * CELL_H + CELL_H / 2 + 1);
    }
    // The adventurer.
    ctx.fillStyle = '#ffffff';
    ctx.fillText('@', MAP_X + p.x * CELL_W + CELL_W / 2, MAP_Y + p.y * CELL_H + CELL_H / 2 + 1);
  }

  function drawHud(game) {
    const p = game.player;
    const region = currentRegion(game);
    const q = game.quest;
    ctx.strokeStyle = '#3a4557';
    ctx.lineWidth = 1;
    ctx.strokeRect(HUD_X, MAP_Y - 4, HUD_W, ROWS * CELL_H + 8);
    let y = MAP_Y + 8;
    const gap = (n) => { y += n; };
    text('— THE CLIMB —', HUD_X + 12, y, '#f6e05e', 'bold 15px monospace'); gap(24);
    text(`Seed ${game.seed}`, HUD_X + 12, y, '#9fb0c8'); gap(20);
    text(`Region ${game.region + 1} of 9`, HUD_X + 12, y, '#ffffff', 'bold 15px monospace'); gap(20);
    text(region.name, HUD_X + 12, y, '#9fd8ff'); gap(20);
    text(`Phase: ${game.phase === 'return' ? 'RETURN' : 'ASCENT'}`, HUD_X + 12, y, game.phase === 'return' ? '#fb923c' : '#a3e635'); gap(20);
    if (game.changed) {
      for (const line of wrap('The pass has changed: rubble blocks old paths, new foes moved in.', 32)) {
        text(line, HUD_X + 12, y, '#fb923c', '13px monospace'); gap(16);
      }
      gap(4);
    }
    text('QUEST', HUD_X + 12, y, '#f6e05e', 'bold 14px monospace'); gap(18);
    for (const line of wrap(q.name, 32)) { text(line, HUD_X + 12, y, '#ffffff', '14px monospace'); gap(17); }
    gap(2);
    for (const line of wrap(q.clue, 32)) { text(line, HUD_X + 12, y, '#9fd8ff', '13px monospace'); gap(16); }
    gap(6);
    text('GEAR', HUD_X + 12, y, '#f6e05e', 'bold 14px monospace'); gap(18);
    const carried = p.gear.map((g) => gearName(g));
    if (p.herbs > 0) carried.push(`Herb x${p.herbs}`);
    if (p.torches > 0) carried.push(`Torch x${p.torches}`);
    if (carried.length === 0) {
      text('(nothing yet — search the pass)', HUD_X + 12, y, '#7d8aa0', '13px monospace'); gap(16);
    } else {
      for (const line of wrap(carried.join(' · '), 32)) { text(line, HUD_X + 12, y, '#e879f9', '13px monospace'); gap(16); }
    }
    gap(6);
    text('HEALTH', HUD_X + 12, y, '#f6e05e', 'bold 14px monospace'); gap(18);
    text(`${hpBar(p.hp, p.maxHp, 16)} ${p.hp}/${p.maxHp}`, HUD_X + 12, y, p.hp <= 6 ? '#ef4444' : '#a3e635', '14px monospace'); gap(22);
    text(`Atk ${playerAttack(game)} · Turns ${game.turns} · Slain ${game.kills}`, HUD_X + 12, y, '#9fb0c8', '13px monospace'); gap(24);
    text('CONTROLS', HUD_X + 12, y, '#f6e05e', 'bold 14px monospace'); gap(18);
    text('Arrows/WASD move · Space wait', HUD_X + 12, y, '#7d8aa0', '13px monospace'); gap(16);
    text('U use · B break · > up · < down', HUD_X + 12, y, '#7d8aa0', '13px monospace'); gap(16);
  }

  function drawLog(game) {
    text('— THE MOUNTAIN SPEAKS —', MAP_X, LOG_Y - 24, '#f6e05e', 'bold 14px monospace');
    const lines = game.log.slice(-5);
    lines.forEach((line, i) => {
      text(line, MAP_X, LOG_Y + i * 20, i === lines.length - 1 ? '#ffffff' : '#8a94a6', '14px monospace');
    });
  }

  function drawTopBar(game) {
    text('WHEN THE MOUNTAIN CALLS', 16, 10, '#f6e05e', 'bold 22px monospace');
    const region = currentRegion(game);
    text(`Seed ${game.seed}  ·  Region ${game.region + 1}/9 ${region.name}  ·  ${game.quest.short}  ·  HP ${game.player.hp}/${game.player.maxHp}`,
      16, 38, '#9fb0c8', '14px monospace');
  }

  function drawFooter() {
    text('A seeded ASCII roguelike · Art: original ASCII drawn in code · No external assets · Built by an AI agent for make.fun',
      16, H - 22, '#5b6b82', '12px monospace');
  }

  function drawTitle(game) {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);
    ctx.font = '20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    MOUNTAIN_ART.forEach((line, i) => {
      ctx.fillStyle = '#7d8aa0';
      ctx.fillText(line, W / 2, 60 + i * 24);
    });
    text('WHEN THE MOUNTAIN CALLS', W / 2, 250, '#f6e05e', 'bold 34px monospace', 'center');
    text('An ASCII roguelike · Nine regions · One quest · One way home', W / 2, 300, '#9fb0c8', '16px monospace', 'center');
    const q = game.quest;
    text(`Seed ${game.seed} — Quest: ${q.name}`, W / 2, 340, '#ffffff', '16px monospace', 'center');
    for (const [i, line] of wrap(q.clue, 60).entries()) {
      text(line, W / 2, 372 + i * 20, '#9fd8ff', '15px monospace', 'center');
    }
    text('Arrows / WASD to move · bump foes to fight · pick up gear · > climbs up', W / 2, 440, '#8a94a6', '15px monospace', 'center');
    text('Gear opens the way: Crampons for ice, Lantern for the dark, Cloak for the cold.', W / 2, 466, '#8a94a6', '15px monospace', 'center');
    text('Press ? in game for the field guide', W / 2, 492, '#8a94a6', '15px monospace', 'center');
    text('Press ENTER or click to climb', W / 2, 520, '#ffffff', 'bold 18px monospace', 'center');
    text('Art: original ASCII drawn in code · No external assets · Built by an AI agent for make.fun', W / 2, 640, '#5b6b82', '13px monospace', 'center');
  }

  function drawEnd(game, won) {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);
    const title = won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU';
    text(title, W / 2, 130, won ? '#a3e635' : '#ef4444', 'bold 32px monospace', 'center');
    // The outcome's first line is this same title; show the rest.
    const lines = game.outcome.split('\n').slice(1);
    lines.forEach((line, i) => {
      text(line, W / 2, 210 + i * 26, i === 0 ? '#f6e05e' : '#dbe4f0', i === 0 ? 'bold 17px monospace' : '15px monospace', 'center');
    });
    if (!won && game.deathCause) {
      text(game.deathCause, W / 2, 210 + lines.length * 26 + 10, '#fb923c', '15px monospace', 'center');
    }
    text('Press ENTER or click to climb again', W / 2, 520, '#ffffff', 'bold 18px monospace', 'center');
    text('Art: original ASCII drawn in code · No external assets · Built by an AI agent for make.fun', W / 2, 640, '#5b6b82', '13px monospace', 'center');
  }

  function drawHelp(game) {
    ctx.fillStyle = 'rgba(5, 8, 12, 0.88)';
    ctx.fillRect(0, 0, W, H);
    const px = W / 2 - 320;
    const py = 110;
    const pw = 640;
    const ph = 540;
    ctx.fillStyle = '#12161f';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#f6e05e';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
    let y = py + 24;
    text('— FIELD GUIDE —', W / 2, y, '#f6e05e', 'bold 20px monospace', 'center'); y += 40;
    const lines = [
      ['MOVING', 'Arrows / WASD / hjkl — move · Space — wait'],
      ['', '> climbs up · < climbs down · U — use herb or torch'],
      ['', 'B — break the idol (curse quest, Ward Charm needed)'],
      ['FIGHTING', 'Bump a foe to strike. Stunned foes take double.'],
      ['Rock Goat g', 'Lowers its horns (G) then charges — sidestep.'],
      ['Stone Bandit b', 'Raises its cudgel (B) — step away, the swing lands next.'],
      ['Snow Wraith w', 'Its cold drains you close up — a torch keeps it away.'],
      ['Ice Mite m', 'Weak alone, bold in numbers.'],
      ['Mountain Beast B', 'Only cold iron bites its hide — bring the spear.'],
      ['THE PASS', 'Ice ~ slips you without Crampons · Thorns ^ bite'],
      ['', 'Blizzard — without a Warm Cloak · Curse — without a Charm'],
      ['', 'Finish the quest: the pass changes. Come home to the shrine.'],
    ];
    for (const [head, body] of lines) {
      if (head) text(head, px + 24, y, '#f6e05e', 'bold 14px monospace');
      text(body, px + (head ? 170 : 24), y, head ? '#dbe4f0' : '#9fb0c8', '14px monospace');
      y += 22;
    }
    text('Press ? again to close', W / 2, py + ph - 36, '#ffffff', 'bold 15px monospace', 'center');
  }

  function draw(game) {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);
    if (game.screen === SCREEN_TITLE) {
      drawTitle(game);
      return;
    }
    if (game.screen === SCREEN_DEAD) {
      drawEnd(game, false);
      return;
    }
    if (game.screen === SCREEN_WIN) {
      drawEnd(game, true);
      return;
    }
    drawTopBar(game);
    drawMap(game);
    drawHud(game);
    drawLog(game);
    drawFooter();
    if (game.help) drawHelp(game);
  }

  return { draw, W, H };
}
