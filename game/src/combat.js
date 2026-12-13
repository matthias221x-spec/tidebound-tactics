// Combat maths: the forecast panel numbers (damage, hit%, crit%, and WHY each
// modifier applies) and resolution with the seeded RNG. Terrain, height, flanking
// and backstab all feed the same forecast the player sees before confirming.
import { terrainAt, manhattan } from './map.js';
import { opposite } from './units.js';

export function hasAllyAdjacent(units, unit, target) {
  return units.some((u) => u.hp > 0 && u !== unit && u.side === unit.side && manhattan(u.x, u.y, target.x, target.y) === 1);
}
export function isBehind(attacker, defender) {
  // Defender is struck from behind when the attacker stands opposite the way the defender faces.
  const dx = attacker.x - defender.x, dy = attacker.y - defender.y;
  const fromDir = dx > 0 ? 'E' : dx < 0 ? 'W' : dy > 0 ? 'S' : 'N';
  return fromDir === opposite(defender.facing);
}

// forecast(attacker, defender, units) -> numbers plus `notes` explaining every modifier,
// so a miss can say "forest cover -20" instead of feeling random.
export function forecast(attacker, defender, units) {
  const notes = [];
  const atkTerrain = terrainAt(attacker.x, attacker.y);
  const defTerrain = terrainAt(defender.x, defender.y);
  let dmg = attacker.atk;
  let hit = 70 + attacker.skl * 3 - defender.spd * 2;
  let crit = Math.max(0, attacker.skl - 3);

  if (atkTerrain.height) { dmg += 2; hit += 10; notes.push('High ground: +2 damage, +10 hit'); }
  if (defTerrain.height) { hit -= 10; notes.push('Target on highland: -10 hit'); }
  if (defTerrain.avoidBonus > 0) { hit -= defTerrain.avoidBonus; notes.push(defTerrain.name + ': -' + defTerrain.avoidBonus + ' hit (cover)'); }
  let def = defender.def + defTerrain.defBonus;
  if (defTerrain.defBonus > 0) notes.push(defTerrain.name + ': -' + defTerrain.defBonus + ' damage (cover)');
  if (attacker.cls === 'warden' && atkTerrain === terrainAt(attacker.x, attacker.y) && atkTerrain.name === 'Beacon fort') { def += 0; }
  if (hasAllyAdjacent(units, attacker, defender)) { hit += 10; dmg += 1; notes.push('Flanked by an ally: +10 hit, +1 damage'); }
  if (attacker.cls === 'duelist' && isBehind(attacker, defender)) { hit += 20; dmg += 3; notes.push('Backstab! +20 hit, +3 damage'); }
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (attacker.cls === 'longbow' && dist >= 3) { hit += 15; notes.push('Deadeye at long range: +15 hit'); }
  dmg = Math.max(0, dmg - def);
  hit = Math.max(5, Math.min(100, hit));
  // Counterattack exists only if the defender's weapon reaches back.
  const canCounter = dist >= defender.minRange && dist <= defender.maxRange;
  let counter = null;
  if (canCounter) {
    const cDmg = Math.max(0, defender.atk - (attacker.def + atkTerrain.defBonus));
    const cHit = Math.max(5, Math.min(100, 70 + defender.skl * 3 - attacker.spd * 2 - atkTerrain.avoidBonus));
    counter = { dmg: cDmg, hit: cHit, crit: Math.max(0, defender.skl - 3) };
  }
  return { dmg, hit, crit, counter, notes, dist, defTerrain: defTerrain.name, atkTerrain: atkTerrain.name };
}
export function healForecast(mender, ally) {
  return { amount: Math.min(mender.atk + 4, ally.maxHp - ally.hp), notes: ['Restore heals ' + (mender.atk + 4) + ' HP'] };
}
// resolveCombat applies the forecast with rng rolls. Returns an event list for floaters/log,
// including the miss reason copied from the forecast notes.
export function resolveCombat(attacker, defender, units, rng, events) {
  const f = forecast(attacker, defender, units);
  const roll = Math.floor(rng() * 100);
  const critRoll = Math.floor(rng() * 100);
  const ev = { type: 'attack', attacker, defender, forecast: f, hit: roll < f.hit, crit: false, dmg: 0, counter: null };
  if (ev.hit) {
    ev.crit = critRoll < f.crit;
    ev.dmg = f.dmg * (ev.crit ? 3 : 1);
    defender.hp = Math.max(0, defender.hp - ev.dmg);
    ev.defHpAfter = defender.hp;
  }
  events.push(ev);
  if (f.counter && defender.hp > 0) {
    const cRoll = Math.floor(rng() * 100);
    const cev = { type: 'counter', attacker: defender, defender: attacker, forecast: { ...f.counter, notes: [] }, hit: cRoll < f.counter.hit, crit: false, dmg: 0 };
    if (cev.hit) { cev.dmg = f.counter.dmg; attacker.hp = Math.max(0, attacker.hp - f.counter.dmg); cev.defHpAfter = attacker.hp; }
    events.push(cev);
  }
  // Stormcaller splash: 2 damage to other foes adjacent to the target.
  if (attacker.cls === 'stormcaller' || attacker.cls === 'drownedHex') {
    for (const u of units) {
      if (u.hp > 0 && u !== defender && u.side !== attacker.side && manhattan(u.x, u.y, defender.x, defender.y) === 1) {
        const sd = Math.max(0, 2 - terrainAt(u.x, u.y).defBonus);
        u.hp = Math.max(0, u.hp - sd);
        events.push({ type: 'splash', attacker, defender: u, hit: true, dmg: sd, defHpAfter: u.hp, forecast: { notes: ['Chain lightning splash'] } });
      }
    }
  }
  return events;
}
export function applyFortHeal(units, side, events) {
  for (const u of units) {
    if (u.hp > 0 && u.side === side) {
      const t = terrainAt(u.x, u.y);
      if (t.heal > 0 && u.hp < u.maxHp) {
        const amt = Math.min(t.heal, u.maxHp - u.hp);
        u.hp += amt;
        events.push({ type: 'heal', unit: u, amount: amt, forecast: { notes: [t.name + ' restores ' + amt] } });
      }
    }
  }
}
