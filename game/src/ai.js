// Enemy (and autopilot) planning: pick a destination tile and target that score best
// under the real forecast maths, then execute through the same resolveCombat the player uses.
import { reachableTiles, tilesInRange, manhattan, terrainAt } from './map.js';
import { forecast, healForecast, resolveCombat } from './combat.js';
import { facingTowards } from './units.js';

function scoreTileForUnit(unit, tile, foes, units) {
  // Prefer tiles that can attack, favour highland/fort, avoid ending in enemy weapon range.
  let best = -Infinity; let bestTarget = null; let bestForecast = null;
  for (const f of tilesInRange(unit, tile.x, tile.y, foes)) {
    if (unit.cls === 'mender') continue;
    const ghost = { ...unit, x: tile.x, y: tile.y };
    const fc = forecast(ghost, f, units);
    const score = fc.dmg * 2 + (fc.hit >= 70 ? 4 : 0) + (f.hp <= fc.dmg ? 30 : 0) - Math.max(0, (fc.counter ? fc.counter.dmg : 0));
    if (score > best) { best = score; bestTarget = f; bestForecast = fc; }
  }
  const t = terrainAt(tile.x, tile.y);
  let tileBonus = 0;
  if (t.height) tileBonus += 3;
  if (t.heal) tileBonus += 2;
  if (t.avoidBonus) tileBonus += 2;
  // Danger: standing where a foe can already hit us costs a little; being merely
  // within a foe's move+range must not stop units closing to melee.
  let danger = 0;
  for (const f of foes) {
    const d = manhattan(tile.x, tile.y, f.x, f.y);
    if (d >= f.minRange && d <= f.maxRange) danger += 1;
  }
  const reach = bestTarget ? 50 : 0;
  return { score: reach + best + tileBonus - danger * 0.5, target: bestTarget, forecast: bestForecast };
}

// planUnitTurn(state, unit, events): move + act for one unit. Returns true if it acted.
export function planUnitTurn(state, unit, events) {
  const foes = state.units.filter((u) => u.hp > 0 && u.side !== unit.side);
  const allies = state.units.filter((u) => u.hp > 0 && u.side === unit.side && u !== unit);
  if (unit.cls === 'mender') {
    const hurt = allies.filter((a) => a.hp < a.maxHp).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
    const reach = reachableTiles(state.units, unit, unit.mov);
    let bestTile = { x: unit.x, y: unit.y }; let bestScore = -1e9;
    for (const t of reach.tiles) {
      let s = -manhattan(t.x, t.y, unit.x, unit.y);
      if (hurt) { const d = manhattan(t.x, t.y, hurt.x, hurt.y); if (d >= unit.minRange && d <= unit.maxRange) s += 40 + (hurt.maxHp - hurt.hp); else s -= d; }
      if (s > bestScore) { bestScore = s; bestTile = t; }
    }
    moveUnitTo(unit, bestTile);
    if (hurt && manhattan(unit.x, unit.y, hurt.x, hurt.y) >= unit.minRange && manhattan(unit.x, unit.y, hurt.x, hurt.y) <= unit.maxRange) {
      const hf = healForecast(unit, hurt);
      hurt.hp += hf.amount;
      events.push({ type: 'heal', unit: hurt, amount: hf.amount, forecast: hf, healer: unit });
      unit.acted = true;
      return true;
    }
    unit.acted = true;
    return false;
  }
  const reach = reachableTiles(state.units, unit, unit.mov);
  let bestTile = { x: unit.x, y: unit.y }; let best = null; let bestScore = -Infinity;
  for (const t of reach.tiles) {
    const s = scoreTileForUnit(unit, t, foes, state.units);
    // If nothing attacks from here, closing distance to the nearest foe is the plan.
    let total = s.score;
    if (!s.target) {
      let nearest = 99;
      for (const f of foes) nearest = Math.min(nearest, manhattan(t.x, t.y, f.x, f.y));
      total -= nearest * 2;
    }
    if (total > bestScore) { bestScore = total; best = s; bestTile = t; }
  }
  moveUnitTo(unit, bestTile);
  unit.acted = true;
  if (best && best.target) {
    resolveCombat(unit, best.target, state.units, state.rng, events);
    return true;
  }
  return false;
}
export function moveUnitTo(unit, tile) {
  if (tile.x !== unit.x || tile.y !== unit.y) unit.facing = facingTowards(unit.x, unit.y, tile.x, tile.y);
  unit.x = tile.x; unit.y = tile.y; unit.moved = true;
}
// runPhase: every living unit of `side` takes its turn in roster order. Used by the enemy
// phase, by screenshot autopilot, and by the headless logic test.
export function runPhase(state, side) {
  const events = [];
  for (const u of state.units) if (u.side === side) { u.acted = false; u.moved = false; }
  for (const u of state.units) {
    if (u.hp > 0 && u.side === side && !u.acted) planUnitTurn(state, u, events);
    if (battleOver(state)) break;
  }
  return events;
}
export function battleOver(state) {
  const p = state.units.some((u) => u.hp > 0 && u.side === 'player');
  const e = state.units.some((u) => u.hp > 0 && u.side === 'enemy');
  return !p || !e;
}
export function battleResult(state) {
  const p = state.units.some((u) => u.hp > 0 && u.side === 'player');
  const e = state.units.some((u) => u.hp > 0 && u.side === 'enemy');
  if (!e && p) return 'win';
  if (!p && e) return 'lose';
  if (!p && !e) return 'draw';
  return null;
}
