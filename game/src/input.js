// Input translation only: mouse clicks and keyboard become named actions for main.js.
// Coordinates map the CSS-scaled canvas back to the fixed 1280x720 stage.
import { VIEW_W, VIEW_H, BOARD_X, BOARD_Y, TILE, PANEL_X } from './config.js';
import { COLS_COUNT, ROWS_COUNT } from './map.js';

export function attachInput(canvas, actions) {
  function toStage(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * (VIEW_W / r.width), y: (ev.clientY - r.top) * (VIEW_H / r.height) };
  }
  canvas.addEventListener('pointermove', (ev) => {
    const p = toStage(ev);
    const gx = Math.floor((p.x - BOARD_X) / TILE), gy = Math.floor((p.y - BOARD_Y) / TILE);
    if (gx >= 0 && gy >= 0 && gx < COLS_COUNT && gy < ROWS_COUNT) actions.cursorTo(gx, gy);
    actions.hoverPanel(p.x >= PANEL_X ? p : null);
  });
  canvas.addEventListener('pointerdown', (ev) => {
    const p = toStage(ev);
    if (p.x >= PANEL_X) { actions.panelClick(p); return; }
    const gx = Math.floor((p.x - BOARD_X) / TILE), gy = Math.floor((p.y - BOARD_Y) / TILE);
    if (gx >= 0 && gy >= 0 && gx < COLS_COUNT && gy < ROWS_COUNT) actions.tileClick(gx, gy);
  });
  window.addEventListener('keydown', (ev) => {
    const k = ev.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { ev.preventDefault(); actions.nudge(0, -1); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { ev.preventDefault(); actions.nudge(0, 1); }
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { ev.preventDefault(); actions.nudge(-1, 0); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { ev.preventDefault(); actions.nudge(1, 0); }
    else if (k === 'Enter' || k === ' ') { ev.preventDefault(); if (k === ' ') actions.endTurnKey(); else actions.confirm(); }
    else if (k === 'Escape') actions.cancel();
    else if (k === 'Tab') { ev.preventDefault(); actions.cycleUnit(); }
  });
}
