// All canvas drawing: terrain, overlays, units (distinct silhouettes per class),
// HP bars, the side panel (unit card, combat forecast, turn order), floaters and banners.
import { VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y, PANEL_X, PANEL_W, COLORS } from './config.js';
import { LAYOUT, terrainAt, key } from './map.js';
import { CLASSES } from './units.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function px(x) { return BOARD_X + x * TILE; }
function py(y) { return BOARD_Y + y * TILE; }

function drawTerrain(ctx, x, y, ch, t) {
  const X = px(x), Y = py(y);
  ctx.fillStyle = t.color; ctx.fillRect(X, Y, TILE, TILE);
  ctx.strokeStyle = 'rgba(10,20,28,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(X + 0.5, Y + 0.5, TILE - 1, TILE - 1);
  ctx.save(); ctx.translate(X + TILE / 2, Y + TILE / 2);
  if (ch === 'T') { // pine trees
    ctx.fillStyle = '#26543a';
    for (const [dx, s] of [[-13, 1], [2, 1.25], [15, 0.85]]) {
      ctx.beginPath(); ctx.moveTo(dx, -14 * s); ctx.lineTo(dx - 8 * s, 2 * s); ctx.lineTo(dx + 8 * s, 2 * s); ctx.closePath(); ctx.fill();
      ctx.fillRect(dx - 1.5, 2 * s, 3, 7);
    }
  } else if (ch === 'H') { // highland chevrons
    ctx.strokeStyle = '#7a6535'; ctx.lineWidth = 3;
    for (const dy of [-6, 3]) { ctx.beginPath(); ctx.moveTo(-13, dy + 6); ctx.lineTo(0, dy - 6); ctx.lineTo(13, dy + 6); ctx.stroke(); }
  } else if (ch === '~') { // surf waves
    ctx.strokeStyle = 'rgba(230,248,255,0.75)'; ctx.lineWidth = 2;
    for (const dy of [-8, 0, 8]) { ctx.beginPath(); ctx.arc(-6, dy, 6, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(8, dy, 6, Math.PI, 0); ctx.stroke(); }
  } else if (ch === 'F') { // beacon fort: tower + flame
    ctx.fillStyle = '#cfc4e8'; ctx.fillRect(-7, -4, 14, 14);
    ctx.fillStyle = '#8d81b3'; ctx.fillRect(-9, -8, 18, 5);
    ctx.fillStyle = '#ffb454'; ctx.beginPath(); ctx.moveTo(0, -20); ctx.quadraticCurveTo(6, -11, 0, -8); ctx.quadraticCurveTo(-6, -11, 0, -20); ctx.fill();
  } else if (ch === '#') { // reef rock
    ctx.fillStyle = '#8494a2';
    ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(-6, -8); ctx.lineTo(3, -13); ctx.lineTo(13, 2); ctx.lineTo(10, 11); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6d7f8d'; ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(2, -3); ctx.lineTo(9, 4); ctx.lineTo(6, 10); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// Distinct class silhouettes drawn with paths (no emoji): shield, bow, staff-star, cross, crossed blades.
function drawClassIcon(ctx, cls, cx, cy, s, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  if (cls === 'warden' || cls === 'drownedBlade') {
    ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(8, -9); ctx.lineTo(8, 1); ctx.quadraticCurveTo(8, 8, 0, 11); ctx.quadraticCurveTo(-8, 8, -8, 1); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 6); ctx.moveTo(-4, 1); ctx.lineTo(4, 1); ctx.stroke();
  } else if (cls === 'longbow' || cls === 'drownedBow') {
    ctx.beginPath(); ctx.arc(2, 0, 11, -1.2, 1.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2 + 11 * Math.cos(-1.2), 11 * Math.sin(-1.2)); ctx.lineTo(2 + 11 * Math.cos(1.2), 11 * Math.sin(1.2)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -3); ctx.lineTo(8, 0); ctx.lineTo(4, 3); ctx.stroke();
  } else if (cls === 'stormcaller' || cls === 'drownedHex') {
    ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(3, -6); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = i % 2 ? 3.5 : 8; ctx[i ? 'lineTo' : 'moveTo'](5 + Math.cos(a) * r, -9 + Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
  } else if (cls === 'mender') {
    ctx.fillRect(-3, -10, 6, 20); ctx.fillRect(-10, -3, 20, 6);
  } else if (cls === 'duelist') {
    ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, 9); ctx.moveTo(9, -9); ctx.lineTo(-9, 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, 6); ctx.lineTo(9, 10); ctx.moveTo(-5, 6); ctx.lineTo(-9, 10); ctx.stroke();
  }
  ctx.restore();
}

function drawUnit(ctx, u, dimmed) {
  const X = px(u.x), Y = py(u.y);
  const cx = X + TILE / 2, cy = Y + TILE / 2 - 2;
  const base = CLASSES[u.cls].color;
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.45;
  // body disc
  ctx.fillStyle = u.side === 'player' ? '#1d4e79' : '#7a2b22';
  ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = u.side === 'player' ? '#9fd0ff' : '#ffb0a3'; ctx.stroke();
  // facing tick
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
  const f = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[u.facing];
  ctx.beginPath(); ctx.moveTo(cx + f[0] * 14, cy + f[1] * 14); ctx.lineTo(cx + f[0] * 20, cy + f[1] * 20); ctx.stroke();
  drawClassIcon(ctx, u.cls, cx, cy - 1, 1.05, base);
  ctx.restore();
  // HP bar
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(X + 8, Y + TILE - 9, TILE - 16, 6);
  ctx.fillStyle = frac > 0.5 ? '#57d977' : frac > 0.25 ? '#ffb454' : '#e05a4e';
  ctx.fillRect(X + 9, Y + TILE - 8, (TILE - 18) * frac, 4);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(u.hp + '', cx, Y + TILE - 11);
}

export function render(ctx, state, ui) {
  ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // header
  ctx.fillStyle = COLORS.ink; ctx.textAlign = 'left'; ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('Tidebound Tactics', BOARD_X, 40);
  ctx.font = '14px system-ui, sans-serif'; ctx.fillStyle = COLORS.dim;
  ctx.fillText('Wardens of the last beacon vs the Drowned Court — rout every foe on the isle.', BOARD_X, 62);
  // turn / phase chip
  const chipW = 250;
  rr(ctx, VIEW_W - chipW - 24, 16, chipW, 40, 8);
  ctx.fillStyle = state.phase === 'player' ? '#1d4e79' : '#7a2b22'; ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText((state.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE') + ' · Turn ' + state.turn, VIEW_W - chipW / 2 - 24, 42);

  // board + terrain
  for (let y = 0; y < LAYOUT.length; y++) for (let x = 0; x < LAYOUT[y].length; x++) drawTerrain(ctx, x, y, LAYOUT[y][x], terrainAt(x, y));
  // overlays (translucent: the board stays readable underneath)
  if (ui.reach) {
    ctx.fillStyle = COLORS.move;
    for (const t of ui.reach.tiles) ctx.fillRect(px(t.x) + 2, py(t.y) + 2, TILE - 4, TILE - 4);
  }
  if (ui.threat) {
    ctx.fillStyle = COLORS.attack;
    for (const k of ui.threat) { const [x, y] = k.split(',').map(Number); ctx.fillRect(px(x) + 2, py(y) + 2, TILE - 4, TILE - 4); }
  }
  if (ui.cursor) {
    ctx.lineWidth = 3.5; ctx.strokeStyle = COLORS.cursor;
    ctx.strokeRect(px(ui.cursor.x) + 2, py(ui.cursor.y) + 2, TILE - 4, TILE - 4);
  }
  // units
  for (const u of state.units) if (u.hp > 0) drawUnit(ctx, u, u.acted && state.phase === 'player' && u.side === 'player');
  if (ui.selected && ui.selected.hp > 0) {
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.arc(px(ui.selected.x) + TILE / 2, py(ui.selected.y) + TILE / 2, 23, 0, Math.PI * 2); ctx.stroke();
  }
  // floaters
  ctx.textAlign = 'center';
  for (const f of ui.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.t));
    ctx.font = 'bold ' + f.size + 'px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, px(f.x) + TILE / 2, py(f.y) + 22 - (1 - f.t) * 26);
    ctx.fillStyle = f.color; ctx.fillText(f.text, px(f.x) + TILE / 2, py(f.y) + 22 - (1 - f.t) * 26);
    ctx.globalAlpha = 1;
  }
  drawPanel(ctx, state, ui);
  // phase banner
  if (ui.bannerT > 0) {
    ctx.globalAlpha = Math.min(1, ui.bannerT * 1.6);
    ctx.fillStyle = 'rgba(8,16,24,0.72)'; ctx.fillRect(0, VIEW_H / 2 - 52, VIEW_W, 104);
    ctx.fillStyle = state.phase === 'player' ? '#9fd0ff' : '#ffb0a3';
    ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(state.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE', VIEW_W / 2, VIEW_H / 2 + 6);
    ctx.font = '17px system-ui, sans-serif'; ctx.fillStyle = COLORS.ink;
    ctx.fillText(state.phase === 'player' ? 'Move and strike. Space ends your turn.' : 'The Drowned Court advances…', VIEW_W / 2, VIEW_H / 2 + 34);
    ctx.globalAlpha = 1;
  }
  // end overlay
  if (state.result) {
    ctx.fillStyle = 'rgba(6,12,18,0.78)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.result === 'win' ? '#ffd75e' : state.result === 'lose' ? '#e05a4e' : '#8fb0c7';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText(state.result === 'win' ? 'THE BEACON HOLDS' : state.result === 'lose' ? 'THE LIGHT GOES OUT' : 'STALEMATE', VIEW_W / 2, VIEW_H / 2 - 30);
    ctx.fillStyle = COLORS.ink; ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(state.result === 'win' ? 'The Drowned Court breaks against the tidewardens. Victory in ' + state.turn + ' turns!' : state.result === 'lose' ? 'The wardens fall and the isle goes dark. Try another plan.' : 'Turn ' + state.turn + ' — neither force prevails.', VIEW_W / 2, VIEW_H / 2 + 8);
    ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = COLORS.dim;
    ctx.fillText('Press R to play again · seed ' + state.seed, VIEW_W / 2, VIEW_H / 2 + 44);
  }
}

function panelCard(ctx, y, h) {
  rr(ctx, PANEL_X, y, PANEL_W, h, 10);
  ctx.fillStyle = COLORS.panel; ctx.fill(); ctx.strokeStyle = COLORS.panelLine; ctx.lineWidth = 1.5; ctx.stroke();
}
function drawPanel(ctx, state, ui) {
  const X = PANEL_X + 18;
  let y = 92;
  // objective + turn order
  panelCard(ctx, y, 128);
  ctx.fillStyle = COLORS.accent; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('OBJECTIVE — rout the Drowned Court (' + state.units.filter((u) => u.hp > 0 && u.side === 'enemy').length + ' left)', X, y + 24);
  ctx.fillStyle = COLORS.dim; ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillText('Terrain: forest = cover · highland = +damage · surf slows · fort heals 4/turn', X, y + 44);
  ctx.fillText('Turn order — click a bright warden, move, then strike. Tab cycles units.', X, y + 62);
  let cx = X;
  for (const u of state.units.filter((v) => v.side === 'player')) {
    const w = 86;
    rr(ctx, cx, y + 74, w, 40, 7);
    ctx.fillStyle = u.hp <= 0 ? '#26313b' : u.acted ? '#31404e' : '#1d4e79'; ctx.fill();
    ctx.fillStyle = u.hp <= 0 ? '#5c7185' : '#e8f1f8'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(u.name, cx + w / 2, y + 91);
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = u.hp <= 0 ? '#5c7185' : COLORS.dim;
    ctx.fillText(u.hp <= 0 ? 'fallen' : 'HP ' + u.hp + '/' + u.maxHp, cx + w / 2, y + 106);
    cx += w + 8; if (cx > PANEL_X + PANEL_W - 100) break;
  }
  ctx.textAlign = 'left';
  y += 140;
  // selected unit card OR forecast card (forecast wins: it is the decision moment)
  if (ui.forecast && ui.forecastTarget) {
    const f = ui.forecast, a = ui.selected, d = ui.forecastTarget;
    panelCard(ctx, y, 196);
    ctx.fillStyle = COLORS.accent; ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('COMBAT FORECAST — click the foe again (or Enter) to strike', X, y + 26);
    ctx.fillStyle = COLORS.ink; ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(a.name + ' (' + CLASSES[a.cls].label + ')  →  ' + d.name, X, y + 52);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Damage ' + f.dmg + '   ·   Hit ' + f.hit + '%   ·   Crit ' + f.crit + '%', X, y + 78);
    if (f.counter) ctx.fillText('Counter if it survives: ' + f.counter.dmg + ' dmg at ' + f.counter.hit + '%', X, y + 100);
    else ctx.fillText('No counterattack — target cannot reach back.', X, y + 100);
    ctx.fillStyle = COLORS.dim; ctx.font = '13px system-ui, sans-serif';
    let ny = y + 124;
    for (const n of f.notes.slice(0, 4)) { ctx.fillText('• ' + n, X, ny); ny += 18; }
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Esc steps back. A miss still costs your action.', X, y + 182);
    y += 208;
  } else if (ui.selected) {
    const u = ui.selected, c = CLASSES[u.cls];
    panelCard(ctx, y, 168);
    ctx.fillStyle = COLORS.accent; ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(u.name + ' — ' + c.label + (u.side === 'enemy' ? ' (foe)' : ''), X, y + 26);
    ctx.fillStyle = COLORS.ink; ctx.font = '14.5px system-ui, sans-serif';
    ctx.fillText('HP ' + u.hp + '/' + u.maxHp + '   ATK ' + u.atk + '   DEF ' + u.def + '   SKL ' + u.skl + '   SPD ' + u.spd, X, y + 50);
    ctx.fillText('Move ' + u.mov + '   ·   Weapon range ' + u.minRange + '–' + u.maxRange + '   ·   Standing on: ' + terrainAt(u.x, u.y).name, X, y + 72);
    ctx.fillStyle = COLORS.dim; ctx.font = '13.5px system-ui, sans-serif';
    const words = c.ability.split(' ');
    let line = '', ly = y + 96;
    for (const w of words) { if ((line + w).length > 62) { ctx.fillText(line, X, ly); ly += 18; line = ''; } line += w + ' '; }
    ctx.fillText(line, X, ly);
    ctx.fillText(u.acted ? 'Already acted this turn.' : u.moved ? 'Moved — pick a foe in range, or click self to wait.' : 'Blue tiles: where it can move. Red: what it can strike.', X, y + 150);
    y += 180;
  } else {
    panelCard(ctx, y, 120);
    ctx.fillStyle = COLORS.accent; ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Pick a warden to begin', X, y + 28);
    ctx.fillStyle = COLORS.dim; ctx.font = '13.5px system-ui, sans-serif';
    ctx.fillText('Click a blue unit, choose a blue tile, then a foe in red range.', X, y + 52);
    ctx.fillText('The forecast shows damage, hit% and crit% before you commit.', X, y + 72);
    ctx.fillText('Forest cover, high ground and flanking all change the odds.', X, y + 92);
    y += 132;
  }
  // combat log
  panelCard(ctx, y, 150);
  ctx.fillStyle = COLORS.accent; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('BATTLE LOG', X, y + 24);
  ctx.fillStyle = COLORS.ink; ctx.font = '13px system-ui, sans-serif';
  let ly = y + 48;
  for (const line of state.log.slice(-5)) { ctx.fillText(line.slice(0, 66), X, ly); ly += 20; }
  y += 162;
  // end turn button + hints
  const disabled = state.phase !== 'player' || !!state.result;
  rr(ctx, PANEL_X, y, PANEL_W, 52, 10);
  ctx.fillStyle = disabled ? '#31404e' : '#b35a1b'; ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(state.phase === 'player' ? 'END TURN  (Space)' : 'ENEMY PHASE…', PANEL_X + PANEL_W / 2, y + 33);
  ctx.textAlign = 'left'; ctx.fillStyle = COLORS.dim; ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillText('Arrows/WASD move cursor · Enter confirm · Esc back · Tab next unit · R restart', X, y + 78);
  ui.endTurnRect = { x: PANEL_X, y, w: PANEL_W, h: 52 };
}
