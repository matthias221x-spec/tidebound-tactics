// Unit classes and the starting roster. Five player classes with distinct jobs:
// Warden (front line), Longbow (min-range archer), Stormcaller (splash mage),
// Mender (healer) and Duelist (backstab / flank bonus). Enemies mirror three of them.
export const CLASSES = {
  warden:    { label: 'Warden',     hp: 26, atk: 8,  def: 7, skl: 6,  spd: 5, mov: 5, minRange: 1, maxRange: 1, ability: 'Shieldwall: +2 def when holding a fort tile.', color: '#3f9be0' },
  longbow:   { label: 'Longbow',    hp: 18, atk: 7,  def: 3, skl: 9,  spd: 6, mov: 5, minRange: 2, maxRange: 3, ability: 'Deadeye: +15 hit beyond 2 tiles. Cannot strike adjacent foes.', color: '#63c74d' },
  stormcaller:{ label: 'Stormcaller', hp: 17, atk: 9, def: 2, skl: 8,  spd: 5, mov: 4, minRange: 1, maxRange: 2, ability: 'Chain lightning: splash 2 damage to foes beside the target.', color: '#b07fe8' },
  mender:    { label: 'Mender',     hp: 18, atk: 3,  def: 3, skl: 7,  spd: 6, mov: 5, minRange: 1, maxRange: 2, ability: 'Restore: heals an ally instead of attacking (heal = atk + 4).', color: '#57d977' },
  duelist:   { label: 'Duelist',    hp: 22, atk: 9,  def: 4, skl: 10, spd: 8, mov: 6, minRange: 1, maxRange: 1, ability: 'Backstab: +20 hit and +3 damage striking a foe from behind.', color: '#ffb454' },
  drownedBlade: { label: 'Drowned Blade', hp: 22, atk: 8, def: 5, skl: 6, spd: 5, mov: 5, minRange: 1, maxRange: 1, ability: 'Drowned Court blade.', color: '#e05a4e' },
  drownedBow:   { label: 'Drowned Bowman', hp: 17, atk: 7, def: 3, skl: 8, spd: 5, mov: 5, minRange: 2, maxRange: 3, ability: 'Drowned Court bow.', color: '#e07a4e' },
  drownedHex:   { label: 'Drowned Hexer', hp: 18, atk: 8, def: 3, skl: 7, spd: 5, mov: 4, minRange: 1, maxRange: 2, ability: 'Drowned Court hex, splashes.', color: '#c44ee0' },
};

let nextId = 1;
export function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, skl: c.skl, spd: c.spd, mov: c.mov,
    minRange: c.minRange, maxRange: c.maxRange,
    facing: side === 'player' ? 'N' : 'S',
    acted: false, moved: false, startX: x, startY: y,
  };
}
// Facing is the direction the unit last moved (or spawned facing).
export function facingTowards(ux, uy, tx, ty) {
  if (tx > ux) return 'E'; if (tx < ux) return 'W'; if (ty > uy) return 'S'; return 'N';
}
export function opposite(dir) { return { N: 'S', S: 'N', E: 'W', W: 'E' }[dir]; }

export function startingRoster() {
  nextId = 1;
  const P = 'player', E = 'enemy';
  return [
    makeUnit('warden', 'Bram', P, 5, 7),
    makeUnit('longbow', 'Wren', P, 3, 6),
    makeUnit('stormcaller', 'Ilsa', P, 7, 6),
    makeUnit('mender', 'Odile', P, 5, 8),
    makeUnit('duelist', 'Cato', P, 8, 7),
    makeUnit('drownedBlade', 'Court Blade', E, 5, 1),
    makeUnit('drownedBlade', 'Court Blade', E, 6, 2),
    makeUnit('drownedBow', 'Court Bowman', E, 8, 1),
    makeUnit('drownedHex', 'Court Hexer', E, 3, 1),
    makeUnit('drownedBow', 'Court Bowman', E, 2, 3),
    makeUnit('drownedBlade', 'Court Blade', E, 9, 3),
  ];
}
export function living(units, side) { return units.filter((u) => u.side === side && u.hp > 0); }
export function unitAt(units, x, y) { return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null; }
