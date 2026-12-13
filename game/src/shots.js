// Screenshot staging: ?shot=play|start|battle|win drives the REAL game rules
// (same planUnitTurn / resolveCombat the player and enemy use) to reach each scene.
import { reachableTiles, threatTiles } from './map.js';
import { startingRoster, unitAt } from './units.js';
import { forecast } from './combat.js';
import { planUnitTurn, runPhase, battleOver, battleResult } from './ai.js';
import { mulberry32 } from './random.js';
import { applyFortHeal } from './combat.js';

export function freshState(seed) {
  return { units: startingRoster(), turn: 1, phase: 'player', rng: mulberry32(seed), log: ['The wardens take their posts by the beacon.'], result: null, seed };
}
export function freshUi() {
  return { cursor: { x: 5, y: 7 }, selected: null, reach: null, threat: null, forecast: null, forecastTarget: null, floaters: [], bannerT: 0, mode: 'idle', endTurnRect: null };
}
export function selectForDisplay(state, ui, unit) {
  ui.selected = unit; ui.mode = 'moving';
  ui.reach = reachableTiles(state.units, unit, unit.mov);
  ui.threat = threatTiles(unit, ui.reach.tiles);
  ui.cursor = { x: unit.x, y: unit.y };
  ui.forecast = null; ui.forecastTarget = null;
}
function eventsToFloaters(ui, events) {
  for (const ev of events) {
    if (ev.type === 'attack' || ev.type === 'counter' || ev.type === 'splash') {
      const t = ev.defender;
      ui.floaters.push({ x: t.x, y: t.y, t: 1.6, size: ev.crit ? 30 : 24, color: ev.hit ? (ev.crit ? '#ffd75e' : '#fff') : '#9fc6e8', text: ev.hit ? (ev.crit ? 'CRIT ' : '') + ev.dmg : 'MISS' });
    } else if (ev.type === 'heal' && ev.unit) {
      ui.floaters.push({ x: ev.unit.x, y: ev.unit.y, t: 1.6, size: 22, color: '#57d977', text: '+' + ev.amount });
    }
  }
}
export function stageShot(state, ui, mode) {
  if (mode === 'start') {
    const bram = state.units.find((u) => u.name === 'Bram');
    selectForDisplay(state, ui, bram);
    state.log.push('Bram advances — blue tiles show his move, red what he can strike.');
    return;
  }
  if (mode === 'play') {
    // Cover shot: the front line advances under the real AI planner, then we open the
    // forecast pairing that shows the most modifiers (flank / height / backstab notes).
    const evs = [];
    for (const name of ['Bram', 'Cato', 'Wren']) {
      const u = state.units.find((v) => v.name === name);
      if (u) planUnitTurn(state, u, evs);
    }
    // Reset enemy damage so a live target remains for the forecast panel.
    for (const u of state.units) { if (u.hp > 0 && u.hp < u.maxHp && u.side === 'enemy') u.hp = u.maxHp; }
    let best = null;
    for (const u of state.units) {
      if (u.side !== 'player' || u.hp <= 0) continue;
      u.acted = false; u.moved = true;
      for (const foe of state.units) {
        if (foe.side !== 'enemy' || foe.hp <= 0) continue;
        const d = Math.abs(foe.x - u.x) + Math.abs(foe.y - u.y);
        if (d < u.minRange || d > u.maxRange) continue;
        const f = forecast(u, foe, state.units);
        const score = f.notes.length * 10 + f.dmg;
        if (!best || score > best.score) best = { u, foe, f, score };
      }
    }
    if (best) {
      ui.selected = best.u; ui.mode = 'attack';
      ui.reach = reachableTiles(state.units, best.u, 0);
      ui.threat = threatTiles(best.u, [{ x: best.u.x, y: best.u.y }]);
      ui.forecastTarget = best.foe;
      ui.forecast = best.f;
      ui.cursor = { x: best.foe.x, y: best.foe.y };
      state.log.push(best.u.name + ' lines up a strike — the forecast shows damage, hit% and crit% first.');
    }
    return;
  }
  if (mode === 'battle') {
    // Player autopilot turn, then the first enemy actions under an Enemy Phase banner.
    const evs = runPhase(state, 'player');
    applyFortHeal(state.units, 'player', evs);
    state.phase = 'enemy'; ui.bannerT = 1.4;
    const evs2 = [];
    let acted = 0;
    for (const u of state.units) {
      if (u.hp > 0 && u.side === 'enemy' && acted < 2) { planUnitTurn(state, u, evs2); acted++; }
    }
    eventsToFloaters(ui, [...evs.slice(-2), ...evs2]);
    const sel = state.units.find((u) => u.hp > 0 && u.side === 'enemy');
    if (sel) { ui.selected = sel; ui.cursor = { x: sel.x, y: sel.y }; }
    state.log.push('Enemy phase: the Drowned Court presses the shore…');
    return;
  }
  if (mode === 'win') {
    // Full autopilot battle under the real rules until someone wins; search seeds for a warden victory.
    let fallback = null;
    for (let seed = 1; seed <= 80 && !state.result; seed++) {
      const s = freshState(seed);
      for (let t = 1; t <= 30 && !battleOver(s); t++) {
        s.turn = t;
        runPhase(s, 'player'); applyFortHeal(s.units, 'player', []);
        if (battleOver(s)) break;
        runPhase(s, 'enemy'); applyFortHeal(s.units, 'enemy', []);
      }
      const survivors = s.units.filter((u) => u.side === 'player' && u.hp > 0).length;
      if (battleResult(s) === 'win' && !fallback) fallback = { s, seed };
      if (battleResult(s) === 'win' && survivors >= 3) {
        state.units = s.units; state.turn = s.turn; state.result = 'win'; state.seed = seed;
        break;
      }
      if (seed === 80 && fallback) {
        state.units = fallback.s.units; state.turn = fallback.s.turn; state.result = 'win'; state.seed = fallback.seed;
      }
    }
    state.log.push('The beacon holds — every Court unit routed.');
    return;
  }
}
export function unitAtHelper(units, x, y) { return unitAt(units, x, y); }
