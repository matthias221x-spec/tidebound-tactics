// The battlefield: terrain definitions, the lighthouse-isle layout, movement costs
// and Dijkstra reachability used by both the player cursor and the enemy AI.
export const TERRAIN = {
  '.': { name: 'Shore grass', moveCost: 1, defBonus: 0, avoidBonus: 0, heal: 0, passable: true, color: '#7fae62' },
  'T': { name: 'Pine forest', moveCost: 2, defBonus: 1, avoidBonus: 20, heal: 0, passable: true, color: '#3e7a4a' },
  'H': { name: 'Highland', moveCost: 2, defBonus: 0, avoidBonus: 10, heal: 0, passable: true, color: '#b8a06a', height: 1 },
  '~': { name: 'Shallow surf', moveCost: 3, defBonus: 0, avoidBonus: 0, heal: 0, passable: true, color: '#5a9ec4' },
  'F': { name: 'Beacon fort', moveCost: 1, defBonus: 2, avoidBonus: 10, heal: 4, passable: true, color: '#9a8fb8' },
  '#': { name: 'Reef rock', moveCost: 99, defBonus: 0, avoidBonus: 0, heal: 0, passable: false, color: '#5d6b76' },
};
// Row strings, top (north, enemy shore) to bottom (south, beacon fort). 12 x 9.
export const LAYOUT = [
  'H..T...~...H',
  '..TT..~..T..',
  '.H...~~..#..',
  'T..F....T.~.',
  '...~~..H....',
  '.T....~..T.H',
  '..H..F...~..',
  '.~..T....H..',
  'F..T....T..F',
];
export const ROWS_COUNT = LAYOUT.length;
export const COLS_COUNT = LAYOUT[0].length;

export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS_COUNT || y >= ROWS_COUNT) return TERRAIN['#'];
  return TERRAIN[LAYOUT[y][x]];
}
export function terrainCharAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS_COUNT || y >= ROWS_COUNT) return '#';
  return LAYOUT[y][x];
}
export function key(x, y) { return x + ',' + y; }
export function manhattan(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
export function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS_COUNT && y < ROWS_COUNT; }

// Occupied tiles block movement (allies and enemies alike) except the mover's own tile.
export function reachableTiles(units, unit, budget) {
  const occupied = new Set();
  for (const u of units) if (u.hp > 0 && u !== unit) occupied.add(key(u.x, u.y));
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const pq = [[0, unit.x, unit.y]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = pq.shift();
    if (d > (dist.get(key(x, y)) ?? 99)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(nx, ny);
      if (!t.passable || occupied.has(key(nx, ny))) continue;
      const nd = d + t.moveCost;
      if (nd > budget || nd >= (dist.get(key(nx, ny)) ?? 99)) continue;
      dist.set(key(nx, ny), nd);
      prev.set(key(nx, ny), key(x, y));
      pq.push([nd, nx, ny]);
    }
  }
  return { dist, prev, tiles: [...dist.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y, cost: dist.get(k) }; }) };
}
export function pathTo(reach, sx, sy, tx, ty) {
  const path = [];
  let k = key(tx, ty);
  if (!reach.dist.has(k)) return null;
  while (k !== key(sx, sy)) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = reach.prev.get(k);
    if (k === undefined) return null;
  }
  return path;
}
// Every tile from which `unit` (standing on any of `fromTiles`) could hit something:
// used to paint the red attack overlay and to let the AI pick firing positions.
export function threatTiles(unit, fromTiles) {
  const out = new Set();
  for (const t of fromTiles) {
    for (let y = 0; y < ROWS_COUNT; y++) for (let x = 0; x < COLS_COUNT; x++) {
      const d = manhattan(t.x, t.y, x, y);
      if (d >= unit.minRange && d <= unit.maxRange) out.add(key(x, y));
    }
  }
  return out;
}
export function tilesInRange(unit, x, y, foes) {
  return foes.filter((f) => { const d = manhattan(x, y, f.x, f.y); return d >= unit.minRange && d <= unit.maxRange; });
}
