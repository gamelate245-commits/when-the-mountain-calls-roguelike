// Boot and the one loop: keyboard turns on the play screen, Enter to start
// or climb again, click to do the same. ?seed=N fixes the mountain.
// ?shot=cover|encounter|return|ending (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.

import { createGame, startRun, act, SCREEN_TITLE, SCREEN_PLAY, SCREEN_DEAD, SCREEN_WIN } from './world.js';
import { createRenderer } from './render.js';
import { actionForKey } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let game = createGame(seed);
const renderer = createRenderer(canvas);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  game.screen = SCREEN_PLAY;
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  function confirm() {
    if (game.screen === SCREEN_TITLE || game.screen === SCREEN_DEAD || game.screen === SCREEN_WIN) {
      game = startRun(game);
      announce(`Playing. ${game.quest.name}. ${game.quest.clue}`);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    renderer.draw(game);
  }

  window.addEventListener('keydown', (event) => {
    const action = actionForKey(event);
    if (!action) return;
    event.preventDefault();
    if (action === 'confirm') {
      confirm();
      return;
    }
    if (game.screen === SCREEN_PLAY) act(game, action);
  });
  canvas.addEventListener('click', confirm);

  announce('When the Mountain Calls. Press Enter or click to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
