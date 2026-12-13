// Game loop and turn state machine: player selection/move/attack flow with forecast
// confirmation, animated enemy phase, fort healing, win/lose, restart (R).
import { VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y, TURN_LIMIT } from './config.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { sfx } from './audio.js';
import { reachableTiles, threatTiles, manhattan, terrainAt, inBounds, key } from './map.js';
import { unitAt } from './units.js';
import { forecast, healForecast, resolveCombat, applyFortHeal } from './combat.js';
import { planUnitTurn, battleOver, battleResult } from './ai.js';
import { freshState, freshUi, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed'));
const shotMode = params.get('shot');
let state = freshState(Number.isInteger(seedParam) && seedParam > 0 ? seedParam : 20261214);
let ui = freshUi();
let enemyQueue = [];
let enemyTimer = 0;

function logEvent(ev) {
  if (ev.type === 'attack' || ev.type === 'counter') {
    const who = ev.attacker.name, tgt = ev.defender.name;
    if (ev.hit) state.log.push(who + (ev.crit ? ' CRITS ' : ' hits ') + tgt + ' for ' + ev.dmg + (ev.defHpAfter === 0 ? ' — foe falls!' : '.'));
    else state.log.push(who + ' misses ' + tgt + (ev.forecast && ev.forecast.notes && ev.forecast.notes[0] ? ' (' + ev.forecast.notes[0] + ')' : ' — the shot goes wide.'));
  } else if (ev.type === 'splash') {
    state.log.push('Chain lightning splashes ' + ev.defender.name + ' for ' + ev.dmg + '.');
  } else if (ev.type === 'heal') {
    state.log.push((ev.healer ? ev.healer.name + ' restores ' : 'The fort restores ') + (ev.unit ? ev.unit.name : '') + ' +' + ev.amount + ' HP.');
  }
}
function pushFloaters(events) {
  for (const ev of events) {
    if (ev.type === 'attack' || ev.type === 'counter' || ev.type === 'splash') {
      const t = ev.defender;
      ui.floaters.push({ x: t.x, y: t.y, t: 1.6, size: ev.crit ? 30 : 24, color: ev.hit ? (ev.crit ? '#ffd75e' : '#ffffff') : '#9fc6e8', text: ev.hit ? (ev.crit ? 'CRIT ' : '') + ev.dmg : 'MISS' });
      if (ev.type === 'attack') { if (ev.hit) (ev.crit ? sfx.crit : sfx.hit)(); else sfx.miss(); }
    } else if (ev.type === 'heal' && ev.unit) {
      ui.floaters.push({ x: ev.unit.x, y: ev.unit.y, t: 1.6, size: 22, color: '#57d977', text: '+' + ev.amount });
      sfx.heal();
    }
  }
}
function afterEvents(events) {
  events.forEach(logEvent);
  pushFloaters(events);
  checkEnd();
}
function checkEnd() {
  const r = battleResult(state);
  if (r) { state.result = r; ui.selected = null; ui.reach = null; ui.threat = null; ui.forecast = null; }
  else if (state.turn > TURN_LIMIT) { state.result = 'draw'; }
}
function clearSelection() {
  ui.selected = null; ui.reach = null; ui.threat = null; ui.forecast = null; ui.forecastTarget = null; ui.mode = 'idle';
}
function selectUnit(u) {
  ui.selected = u; ui.mode = 'moving'; ui.forecast = null; ui.forecastTarget = null;
  ui.reach = reachableTiles(state.units, u, u.mov);
  ui.threat = threatTiles(u, ui.reach.tiles);
  ui.cursor = { x: u.x, y: u.y };
  sfx.select();
}
function confirmAttack(foe) {
  const u = ui.selected;
  const events = [];
  resolveCombat(u, foe, state.units, state.rng, events);
  u.acted = true;
  afterEvents(events);
  clearSelection();
}
function confirmHeal(ally) {
  const u = ui.selected;
  const hf = healForecast(u, ally);
  ally.hp += hf.amount;
  u.acted = true;
  afterEvents([{ type: 'heal', unit: ally, amount: hf.amount, forecast: hf, healer: u }]);
  clearSelection();
}
function tryTileAction(x, y) {
  if (state.phase !== 'player' || state.result) return;
  const clicked = unitAt(state.units, x, y);
  // Forecast open: clicking the same foe again (or Enter) commits the strike.
  if (ui.forecast && ui.forecastTarget === clicked) { confirmAttack(clicked); return; }
  if (!ui.selected) {
    if (clicked && clicked.side === 'player' && !clicked.acted && clicked.hp > 0) selectUnit(clicked);
    return;
  }
  const u = ui.selected;
  if (ui.mode === 'moving') {
    if (clicked === u) { // stay in place, move to attack selection
      u.moved = true; ui.mode = 'attack';
      ui.reach = reachableTiles(state.units, u, 0);
      ui.threat = threatTiles(u, [{ x: u.x, y: u.y }]);
      return;
    }
    if (ui.reach && ui.reach.dist.has(key(x, y)) && !clicked) {
      u.startX = u.x; u.startY = u.y;
      u.x = x; u.y = y; u.moved = true;
      if (x > u.startX) u.facing = 'E'; else if (x < u.startX) u.facing = 'W'; else if (y > u.startY) u.facing = 'S'; else if (y < u.startY) u.facing = 'N';
      ui.mode = 'attack';
      ui.reach = reachableTiles(state.units, u, 0);
      ui.threat = threatTiles(u, [{ x: u.x, y: u.y }]);
      sfx.move();
      return;
    }
    if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
    return;
  }
  if (ui.mode === 'attack') {
    if (clicked === u) { u.acted = true; clearSelection(); return; } // wait
    if (clicked && clicked.side === 'enemy') {
      const d = manhattan(u.x, u.y, clicked.x, clicked.y);
      if (d >= u.minRange && d <= u.maxRange) {
        ui.forecastTarget = clicked; ui.forecast = forecast(u, clicked, state.units);
        ui.cursor = { x: clicked.x, y: clicked.y };
        return;
      }
    }
    if (clicked && clicked.side === 'player' && u.cls === 'mender') {
      const d = manhattan(u.x, u.y, clicked.x, clicked.y);
      if (d >= u.minRange && d <= u.maxRange && clicked.hp < clicked.maxHp) {
        ui.forecastTarget = clicked;
        const hf = healForecast(u, clicked);
        ui.forecast = { dmg: hf.amount, hit: 100, crit: 0, counter: null, notes: hf.notes, dist: d };
        return;
      }
    }
    // Clicking a foe while a heal forecast is open commits the heal instead.
    if (ui.forecast && ui.forecastTarget && ui.forecastTarget.side === 'player' && clicked === ui.forecastTarget) { confirmHeal(clicked); return; }
  }
}
function cancelAction() {
  if (!ui.selected) return;
  const u = ui.selected;
  if (ui.forecast) { ui.forecast = null; ui.forecastTarget = null; return; }
  if (ui.mode === 'attack' && u.moved) { u.x = u.startX; u.y = u.startY; u.moved = false; }
  clearSelection();
}
function confirmKey() {
  if (state.result) { restart(); return; }
  const { x, y } = ui.cursor;
  if (ui.forecast && ui.forecastTarget) {
    if (ui.forecastTarget.side === 'player') confirmHeal(ui.forecastTarget);
    else confirmAttack(ui.forecastTarget);
    return;
  }
  tryTileAction(x, y);
}
function endTurn() {
  if (state.phase !== 'player' || state.result) return;
  clearSelection();
  for (const u of state.units) { u.moved = false; u.startX = u.x; u.startY = u.y; }
  const heals = [];
  applyFortHeal(state.units, 'player', heals);
  if (heals.length) afterEvents(heals);
  if (state.result) return;
  state.phase = 'enemy';
  ui.bannerT = 1.4;
  sfx.banner();
  enemyQueue = state.units.filter((u) => u.hp > 0 && u.side === 'enemy');
  for (const u of enemyQueue) u.acted = false;
  enemyTimer = 1.6; // seconds of banner before the first enemy acts
}
function finishEnemyPhase() {
  const heals = [];
  applyFortHeal(state.units, 'enemy', heals);
  if (heals.length) afterEvents(heals);
  if (state.result) return;
  state.turn++;
  state.phase = 'player';
  for (const u of state.units) if (u.hp > 0) { u.acted = false; u.moved = false; u.startX = u.x; u.startY = u.y; }
  ui.bannerT = 1.4;
  sfx.banner();
  state.log.push('— Turn ' + state.turn + ': player phase —');
  if (state.turn > TURN_LIMIT) state.result = 'draw';
}
function restart() {
  state = freshState(Number.isInteger(seedParam) && seedParam > 0 ? seedParam + 1 : Math.floor(Math.random() * 1e9));
  ui = freshUi();
  enemyQueue = [];
  ui.bannerT = 1.2;
}
function cycleUnit() {
  if (state.phase !== 'player' || state.result) return;
  const ready = state.units.filter((u) => u.side === 'player' && u.hp > 0 && !u.acted);
  if (!ready.length) return;
  const cur = ready.indexOf(ui.selected);
  selectUnit(ready[(cur + 1) % ready.length]);
}
attachInput(canvas, {
  cursorTo(x, y) { ui.cursor = { x, y }; },
  hoverPanel() {},
  panelClick(p) {
    const r = ui.endTurnRect;
    if (r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) endTurn();
  },
  tileClick(x, y) {
    ui.cursor = { x, y };
    if (ui.forecast && ui.forecastTarget && ui.forecastTarget.x === x && ui.forecastTarget.y === y) { confirmKey(); return; }
    tryTileAction(x, y);
  },
  nudge(dx, dy) {
    if (state.result) return;
    const nx = ui.cursor.x + dx, ny = ui.cursor.y + dy;
    if (inBounds(nx, ny)) ui.cursor = { x: nx, y: ny };
  },
  confirm: confirmKey,
  cancel: cancelAction,
  cycleUnit,
  endTurnKey() { if (state.phase === 'player') endTurn(); },
});
window.addEventListener('keydown', (ev) => { if (ev.key === 'r' || ev.key === 'R') restart(); });

if (shotMode) {
  stageShot(state, ui, shotMode);
  if (shotMode === 'win') state.result = state.result || battleResult(state);
}
canvas.width = VIEW_W; canvas.height = VIEW_H;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (ui.bannerT > 0) ui.bannerT -= dt;
  for (const f of ui.floaters) f.t -= dt;
  ui.floaters = ui.floaters.filter((f) => f.t > 0);
  if (state.phase === 'enemy' && !state.result && !shotMode) {
    enemyTimer -= dt;
    if (enemyTimer <= 0) {
      const u = enemyQueue.shift();
      if (!u) finishEnemyPhase();
      else if (u.hp > 0) {
        const events = [];
        planUnitTurn(state, u, events);
        afterEvents(events);
        ui.selected = u.hp > 0 ? u : null;
        ui.cursor = { x: u.x, y: u.y };
        enemyTimer = 0.55;
        if (battleOver(state)) checkEnd();
      } else enemyTimer = 0.05;
    }
  }
  render(ctx, state, ui);
  if (!window.__shotReady) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
