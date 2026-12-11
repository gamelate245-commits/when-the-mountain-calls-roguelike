// Keyboard input: arrows, WASD and vi keys move; Space waits; U uses; B breaks.

export const ACTION = {
  UP: 'up',
  DOWN: 'down',
  LEFT: 'left',
  RIGHT: 'right',
  WAIT: 'wait',
  USE: 'use',
  BREAK: 'break',
  HELP: 'help',
  CONFIRM: 'confirm',
};

const KEY_ACTIONS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
  W: 'up', S: 'down', A: 'left', D: 'right',
  k: 'up', j: 'down', h: 'left', l: 'right',
  K: 'up', J: 'down', H: 'left', L: 'right',
  ' ': 'wait', '.': 'wait',
  u: 'use', U: 'use',
  b: 'break', B: 'break',
  '?': 'help',
  Enter: 'confirm',
};

/** The game action for a key event, or null when the key does nothing. */
export function actionForKey(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  return KEY_ACTIONS[event.key] ?? null;
}
