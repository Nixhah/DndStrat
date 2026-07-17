"use strict";
/* Warcaster — D&D 5e combat strategist.
   Depends on js/srd.js (window.SRD, window.CONDITIONS). */

/* Ability / sense / speed keys — declared first so migrate() (run at load) can use them. */
const ABIL_KEYS = (typeof ABILITIES !== "undefined") ? ABILITIES : ["str", "dex", "con", "int", "wis", "cha"];
const SENSE_KEYS = ["darkvision", "blindsight", "tremorsense", "truesight"];
const SPEED_KEYS = ["fly", "swim", "climb", "burrow"];

/* ============================ state ============================ */
const KEY = "warcaster.v2";
const DEFAULT_STATE = () => ({
  combatants: [],
  round: 0,
  activeId: null,
  turnCursor: -1,
  map: { w: 24, h: 16, walls: [], difficult: [] },
  log: [],
});
let state = load() || DEFAULT_STATE();
migrate(state);

let _id = Math.max(0, ...state.combatants.map(c => c.uid || 0), ...allEffectIds());
function uid() { return ++_id; }
function allEffectIds() { return state.combatants.flatMap(c => (c.effects || []).map(e => e.id || 0)); }

function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
function migrate(s) {
  if (!s.map) s.map = { w: 24, h: 16, walls: [] };
  if (!s.map.difficult) s.map.difficult = [];
  if (!s.log) s.log = [];
  s.combatants.forEach(c => {
    c.effects ||= [];
    c.legend ??= 0;
    c.size ??= 1;
    c.speed ??= 30;
    c.pos ??= null;
    c.moveUsed ??= 0;
    c.spells ||= [];
    if (c.concentrating === undefined) c.concentrating = null;
    // full stat block (added in v3)
    c.abilities = toAbilities(c.abilities);
    c.saves = toSaves(c.saves);
    c.cr ??= "";
    c.profBonus ??= profFromCr(c.cr);
    c.spellDc ??= null;
    c.dmgDice ??= null;
    c.resist ||= []; c.immune ||= []; c.vulnerable ||= []; c.condImmune ||= [];
    c.senses = toSenses(c.senses);
    c.speeds = toSpeeds(c.speeds);
    c.notes ??= "";
  });
}

const d20 = () => 1 + Math.floor(Math.random() * 20);

/* ---- dice ---- parse & roll standard notation: "8d6", "2d6+3", "1d4+1", "3d8-1".
   A plain number is treated as a fixed amount (already an average). */
const DICE_RE = /([+-]?)\s*(\d*)d(\d+)|([+-]?\s*\d+)/gi;
function isDice(expr) { return typeof expr === "string" && /\d*d\d+/i.test(expr); }
function rollDice(expr) {
  if (expr == null || expr === "") return { total: 0, rolls: [], expr: "0" };
  if (typeof expr === "number") { const n = Math.round(expr); return { total: n, rolls: [], expr: String(n) }; }
  const str = String(expr).replace(/\s+/g, "");
  let total = 0; const rolls = []; let m;
  DICE_RE.lastIndex = 0;
  while ((m = DICE_RE.exec(str))) {
    if (m[3]) { // NdM dice term
      const sign = m[1] === "-" ? -1 : 1;
      const n = m[2] ? parseInt(m[2], 10) : 1;
      const faces = parseInt(m[3], 10);
      let sub = 0;
      for (let i = 0; i < n; i++) { const r = 1 + Math.floor(Math.random() * faces); rolls.push(r); sub += r; }
      total += sign * sub;
    } else if (m[4]) { // flat modifier
      total += parseInt(m[4].replace(/\s+/g, ""), 10);
    }
  }
  return { total, rolls, expr: str };
}
// mean value of a dice expression (for planning estimates / display)
function avgDice(expr) {
  if (expr == null || expr === "") return 0;
  if (typeof expr === "number") return expr;
  const str = String(expr).replace(/\s+/g, "");
  let total = 0; let m;
  DICE_RE.lastIndex = 0;
  while ((m = DICE_RE.exec(str))) {
    if (m[3]) { const sign = m[1] === "-" ? -1 : 1; const n = m[2] ? parseInt(m[2], 10) : 1; const faces = parseInt(m[3], 10); total += sign * n * (faces + 1) / 2; }
    else if (m[4]) total += parseInt(m[4].replace(/\s+/g, ""), 10);
  }
  return total;
}
// the dice a spell rolls for damage (falls back to its stored average)
const spellDmgExpr = spell => (spell.dice != null ? spell.dice : spell.dmg);
// "8d6 → 21" for real dice, or just the number when it's a flat amount
const fmtRoll = r => (r.rolls.length ? `${r.expr} → ${r.total}` : String(r.total));
const $ = id => document.getElementById(id);
const find = u => state.combatants.find(c => c.uid === Number(u));
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function logMsg(msg) {
  state.log.unshift({ r: state.round, t: msg });
  if (state.log.length > 40) state.log.pop();
}

/* ============================ stat helpers ============================ */
const abilMod = score => Math.floor((Number(score ?? 10) - 10) / 2);
const fmtMod = m => (m >= 0 ? "+" : "") + m;

// challenge rating string ("1/4", "2", "17") -> numeric value
function crToNum(cr) {
  if (cr == null || cr === "") return 0;
  if (typeof cr === "number") return cr;
  const s = String(cr).trim();
  if (s.includes("/")) { const [a, b] = s.split("/").map(Number); return b ? a / b : 0; }
  const n = Number(s); return isNaN(n) ? 0 : n;
}
function profFromCr(cr) {
  const t = crToNum(cr);
  if (t >= 17) return 6; if (t >= 13) return 5; if (t >= 9) return 4; if (t >= 5) return 3; return 2;
}

// normalizers — accept flexible input shapes (arrays, objects, strings, undefined)
function toAbilities(src) {
  const o = {};
  if (Array.isArray(src)) ABIL_KEYS.forEach((k, i) => o[k] = Number(src[i] ?? 10));
  else ABIL_KEYS.forEach(k => o[k] = Number((src && src[k]) ?? 10));
  return o;
}
function toSaves(src) {
  const o = {}; ABIL_KEYS.forEach(k => o[k] = false);
  if (Array.isArray(src)) src.forEach(k => { if (k in o) o[k] = true; });
  else if (src && typeof src === "object") ABIL_KEYS.forEach(k => o[k] = !!src[k]);
  return o;
}
function toList(src) { return Array.isArray(src) ? src.slice() : (src ? [src] : []); }
function toSenses(src) { const o = {}; SENSE_KEYS.forEach(k => o[k] = Number((src && src[k]) || 0)); return o; }
function toSpeeds(src) { const o = {}; SPEED_KEYS.forEach(k => o[k] = Number((src && src[k]) || 0)); return o; }

function saveBonus(c, ability) {
  const base = abilMod(c.abilities ? c.abilities[ability] : 10);
  return base + (c.saves && c.saves[ability] ? (c.profBonus || 0) : 0);
}
const passivePerception = c => 10 + abilMod(c.abilities ? c.abilities.wis : 10);
function spellSaveDc(c) {
  if (c.spellDc) return c.spellDc;
  const a = c.abilities || {};
  const best = Math.max(abilMod(a.int), abilMod(a.wis), abilMod(a.cha));
  return 8 + (c.profBonus || 2) + best;
}
// damage multiplier from resistance (½) / immunity (0) / vulnerability (×2)
function defenseFactor(c, type) {
  if (!type) return 1;
  if (c.immune && c.immune.includes(type)) return 0;
  if (c.resist && c.resist.includes(type)) return 0.5;
  if (c.vulnerable && c.vulnerable.includes(type)) return 2;
  return 1;
}
const isCondImmune = (c, cond) => !!(c.condImmune && c.condImmune.includes(cond));
function rollSave(target, ability, dc) {
  const roll = d20(), bonus = saveBonus(target, ability), total = roll + bonus;
  return { roll, bonus, total, success: total >= dc };
}

// Build the full stat-block portion of a combatant from a flexible config.
function statFields(cfg) {
  const abilities = toAbilities(cfg.abilities || cfg.abil);
  return {
    name: cfg.name || "Combatant",
    type: cfg.type || "enemy",
    maxHp: Math.max(1, cfg.hp ?? cfg.maxHp ?? 10),
    ac: cfg.ac ?? 12,
    initMod: cfg.init ?? cfg.initMod ?? cfg.dexMod ?? abilMod(abilities.dex),
    atk: cfg.atk ?? 1, dmg: cfg.dmg ?? 4, dmgDice: cfg.dmgDice ?? null, toHit: cfg.toHit ?? 3,
    legend: cfg.legend ?? 0,
    size: cfg.size ?? 1, speed: cfg.speed ?? 30,
    cr: cfg.cr ?? "",
    profBonus: cfg.profBonus ?? profFromCr(cfg.cr),
    abilities,
    saves: toSaves(cfg.saves || cfg.save),
    resist: toList(cfg.resist),
    immune: toList(cfg.immune),
    vulnerable: toList(cfg.vulnerable || cfg.vuln),
    condImmune: toList(cfg.condImmune || cfg.condImm),
    senses: toSenses(cfg.senses),
    speeds: toSpeeds(cfg.speeds),
    caster: !!cfg.caster,
    spellDc: cfg.spellDc ?? null,
    spells: (cfg.spells || []).slice(),
    notes: cfg.notes || "",
  };
}

/* ============================ combatant ops ============================ */
function makeCombatant(cfg) {
  const s = statFields(cfg);
  return Object.assign({
    uid: uid(),
    hp: s.maxHp,
    srcId: cfg.srcId || cfg.name || null,
    initiative: null, effects: [], concentrating: null, pos: null, moveUsed: 0,
  }, s);
}

// Overwrite an existing combatant's stats (used by the Custom-tab editor).
function updateCombatant(u, cfg) {
  const c = find(u); if (!c) return;
  const wasFull = c.hp >= c.maxHp;
  Object.assign(c, statFields(cfg));
  c.hp = clamp(wasFull ? c.maxHp : c.hp, 0, c.maxHp);
  save(); renderAll();
}

function addCombatant(cfg, count = 1) {
  const many = count > 1;
  const added = [];
  for (let i = 0; i < count; i++) {
    const c = makeCombatant(cfg);
    if (many) c.name = `${cfg.name} ${i + 1}`;
    autoPlace(c);
    state.combatants.push(c);
    added.push(c);
  }
  save(); renderAll();
  return added;
}

function autoPlace(c) {
  const m = state.map, s = sizeCells(c);
  const band = c.type === "pc" ? [0, Math.floor(m.w * 0.35)] : [Math.ceil(m.w * 0.65), m.w - 1];
  for (let x = band[0]; x <= Math.min(band[1], m.w - s); x++)
    for (let y = 0; y <= m.h - s; y++)
      if (footprintFits({ x, y }, c.size, c)) { c.pos = { x, y }; return; }
  // fallback: scan the whole board for any spot the footprint fits
  for (let x = 0; x <= m.w - s; x++)
    for (let y = 0; y <= m.h - s; y++)
      if (footprintFits({ x, y }, c.size, c)) { c.pos = { x, y }; return; }
  c.pos = { x: clamp(band[0], 0, m.w - s), y: 0 };
}

// amount > 0 = damage, < 0 = heal. `type` (optional) triggers resist/immune/vuln.
function damage(c, amount, type) {
  if (!c) return;
  const before = c.hp;
  let applied = amount, mitigation = "";
  if (amount > 0 && type) {
    const f = defenseFactor(c, type);
    if (f !== 1) {
      applied = Math.floor(amount * f);
      mitigation = f === 0 ? ` (immune to ${type})` : f < 1 ? ` (resists ${type})` : ` (vulnerable to ${type})`;
    }
  }
  c.hp = clamp(c.hp - applied, 0, c.maxHp);
  const dealt = before - c.hp; // positive = damage taken
  if (dealt > 0) {
    logMsg(`${c.name} takes ${dealt}${type ? " " + type : ""} damage${mitigation} → ${c.hp}/${c.maxHp} HP.`);
    // concentration check if this creature is sustaining a concentration effect
    if (isConcentrating(c)) {
      c._concSave = Math.max(10, Math.floor(dealt / 2));
    }
    if (c.hp === 0) {
      logMsg(`${c.name} drops!`);
      breakConcentration(c.uid, true);
    }
  } else if (dealt < 0) {
    logMsg(`${c.name} heals ${-dealt} → ${c.hp}/${c.maxHp} HP.`);
  } else if (amount > 0 && applied === 0 && type) {
    logMsg(`${c.name} is immune to ${type} — no damage.`);
  }
  save(); renderAll();
}

function removeCombatant(u) {
  breakConcentration(u, true);
  state.combatants = state.combatants.filter(c => c.uid !== Number(u));
  if (state.selUid === Number(u)) state.selUid = null;
  save(); renderAll();
}

/* ============================ effects / concentration ============================ */
function isConcentrating(c) { return c.effects.some(e => e.conc && e.srcUid === c.uid) ||
  state.combatants.some(t => t.effects.some(e => e.conc && e.srcUid === c.uid)); }

function applyEffect(targetUid, eff) {
  const t = find(targetUid);
  if (!t) return;
  // condition immunity blocks standard conditions outright
  if (CONDITIONS.includes(eff.name) && isCondImmune(t, eff.name)) {
    logMsg(`${t.name} is immune to ${eff.name}.`);
    return null;
  }
  const e = {
    id: uid(),
    name: eff.name,
    duration: eff.duration ?? null,   // null = indefinite
    conc: !!eff.conc,
    srcUid: eff.srcUid ?? targetUid,
    save: eff.save || null,
    note: eff.note || "",
  };
  t.effects.push(e);
  return e;
}

function removeEffect(targetUid, effId) {
  const t = find(targetUid);
  if (!t) return;
  t.effects = t.effects.filter(e => e.id !== Number(effId));
  save(); renderAll();
}

function breakConcentration(srcUid, silent) {
  let broke = false;
  state.combatants.forEach(t => {
    const kept = t.effects.filter(e => !(e.conc && e.srcUid === Number(srcUid)));
    if (kept.length !== t.effects.length) broke = true;
    t.effects = kept;
  });
  const src = find(srcUid);
  if (src) { src.concentrating = null; delete src._concSave; }
  if (broke && !silent && src) logMsg(`${src.name} loses concentration; linked effects end.`);
  return broke;
}

function resolveConcSave(c, passed) {
  delete c._concSave;
  if (passed) { logMsg(`${c.name} holds concentration.`); }
  else { breakConcentration(c.uid); }
  save(); renderAll();
}

function tickDurations() {
  state.combatants.forEach(t => {
    const kept = [];
    for (const e of t.effects) {
      if (e.duration == null) { kept.push(e); continue; }
      e.duration -= 1;
      if (e.duration > 0) kept.push(e);
      else logMsg(`${t.name}: ${e.name} ends.`);
    }
    t.effects = kept;
  });
}

/* ============================ turn / round loop ============================ */
function rollInitiative() {
  state.combatants.forEach(c => { c.initiative = d20() + (c.initMod || 0); c.moveUsed = 0; });
  sortByInit();
  state.round = 1;
  state.turnCursor = 0;
  state.activeId = state.combatants.length ? state.combatants[0].uid : null;
  logMsg("Initiative rolled. Round 1 begins.");
  save(); renderAll();
}

function sortByInit() {
  state.combatants.sort((a, b) => {
    if (a.initiative == null && b.initiative == null) return 0;
    if (a.initiative == null) return 1;
    if (b.initiative == null) return -1;
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    return (b.initMod || 0) - (a.initMod || 0);
  });
}

const isDown = c => !c || c.hp <= 0;

function nextTurn() {
  const list = state.combatants.filter(c => c.initiative != null);
  if (!list.length) { rollInitiative(); return; }
  const n = state.combatants.length;
  let guard = 0, idx = state.turnCursor, wrapped = false;
  do {
    idx++;
    if (idx >= n) { idx = 0; wrapped = true; }
    guard++;
  } while (guard <= n && isDown(state.combatants[idx]));
  if (wrapped) { state.round++; tickDurations(); logMsg(`— Round ${state.round} —`); }
  state.turnCursor = idx;
  const cur = state.combatants[idx];
  state.activeId = cur ? cur.uid : null;
  if (cur) { cur.moveUsed = 0; logMsg(`${cur.name}'s turn.`); }
  save(); renderAll();
}

/* ============================ combat math ============================ */
const alive = type => state.combatants.filter(c => c.type === type && c.hp > 0);
const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
function hitChance(toHit, ac) { return clamp((21 - (ac - toHit)) / 20, 0.05, 0.95); }

// attacks-per-round including legendary actions (approx: 1 legendary action ≈ 1 attack)
const attacksOf = c => (c.atk || 0) + (c.legend || 0);
function dprOf(c, targetAc) { return attacksOf(c) * (c.dmg || 0) * hitChance(c.toHit || 0, targetAc); }

function analysis() {
  const pcs = alive("pc"), foes = alive("enemy");
  const pcHp = pcs.reduce((s, c) => s + c.hp, 0);
  const foeHp = foes.reduce((s, c) => s + c.hp, 0);
  const foeAc = avg(foes.map(c => c.ac)) || 12;
  const pcAc = avg(pcs.map(c => c.ac)) || 12;
  const pcDPR = pcs.reduce((s, c) => s + dprOf(c, foeAc), 0);
  const foeDPR = foes.reduce((s, c) => s + dprOf(c, pcAc), 0);
  const pcActions = pcs.reduce((s, c) => s + attacksOf(c), 0);
  const foeActions = foes.reduce((s, c) => s + attacksOf(c), 0);
  const legendCount = foes.reduce((s, c) => s + (c.legend || 0), 0);
  const roundsToKillFoes = pcDPR > 0 ? foeHp / pcDPR : Infinity;
  const roundsToDropParty = foeDPR > 0 ? pcHp / foeDPR : Infinity;
  const ratio = roundsToDropParty / (roundsToKillFoes || 1e-3);
  let verdict = "—", color = "var(--muted)";
  if (pcs.length && foes.length) {
    if (ratio >= 2.2) { verdict = "EASY"; color = "var(--green)"; }
    else if (ratio >= 1.35) { verdict = "MODERATE"; color = "#c9a03a"; }
    else if (ratio >= 0.9) { verdict = "HARD"; color = "#d97b32"; }
    else { verdict = "DEADLY"; color = "var(--red)"; }
  }
  return { pcs, foes, pcHp, foeHp, pcDPR, foeDPR, pcActions, foeActions, legendCount, roundsToKillFoes, roundsToDropParty, verdict, color };
}

/* ============================ battlemap geometry ============================ */
// Accurate 5e grid distance (feet): orthogonals cost 5; along any path diagonals cost
// 5,10,5,10,… (every 2nd counts as 10). Closed form = (max + floor(min/2)) * 5.
function cellDistance(a, b) {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  return (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2)) * 5;
}
function isWall(x, y) { return state.map.walls.includes(`${x},${y}`); }
function isDifficult(x, y) { return state.map.difficult.includes(`${x},${y}`); }
const inBounds = (x, y) => x >= 0 && y >= 0 && x < state.map.w && y < state.map.h;

// Dijkstra over the grid in FEET using the accurate 5e diagonal rule: a path's diagonals
// cost 5,10,5,10,… so cost is tracked per (cell, diagonal-parity) to keep the alternation
// exact. Difficult terrain doubles a step; walls & occupied cells block. Predecessors are
// recorded so a clean least-cost route can be reconstructed (straight in the open).
// Returns { cost: Map "x,y"->ft (min over parity), prev: Map state->state, par: Map "x,y"->parity }.
// ----- creature footprints (Large+ occupy an N×N block anchored at pos = top-left) -----
const sizeCells = c => Math.min(c && c.size || 1, 4);
function footprintOf(pos, size) {
  const s = Math.min(size || 1, 4), cells = [];
  for (let dx = 0; dx < s; dx++) for (let dy = 0; dy < s; dy++) cells.push({ x: pos.x + dx, y: pos.y + dy });
  return cells;
}
// is `cell` inside creature c's footprint (optionally at an alternate anchor `pos`)?
function occupies(c, cell, pos) {
  const p = pos || c.pos; if (!p) return false;
  const s = sizeCells(c);
  return cell.x >= p.x && cell.x < p.x + s && cell.y >= p.y && cell.y < p.y + s;
}
// can a size-N creature stand with its top-left at `pos` (in bounds, no walls, no other tokens)?
function footprintFits(pos, size, mover) {
  const s = Math.min(size || 1, 4);
  for (let dx = 0; dx < s; dx++) for (let dy = 0; dy < s; dy++) {
    const x = pos.x + dx, y = pos.y + dy;
    if (!inBounds(x, y) || isWall(x, y)) return false;
    if (state.combatants.some(o => o.hp > 0 && o !== mover && o.pos && occupies(o, { x, y }))) return false;
  }
  return true;
}
const footprintDifficult = (pos, size) => footprintOf(pos, size).some(c => isDifficult(c.x, c.y));

function movementField(origin, budgetFt, mover) {
  const size = mover ? sizeCells(mover) : 1;
  const sk = (x, y, p) => `${x},${y},${p}`;
  const scost = new Map(), prev = new Map(), cell = new Map(), cpar = new Map();
  const relaxCell = (x, y, c, p) => { const k = `${x},${y}`; if (c < (cell.get(k) ?? Infinity)) { cell.set(k, c); cpar.set(k, p); } };
  scost.set(sk(origin.x, origin.y, 0), 0); relaxCell(origin.x, origin.y, 0, 0);
  const pq = [{ x: origin.x, y: origin.y, p: 0, c: 0 }];
  while (pq.length) {
    pq.sort((a, b) => a.c - b.c);
    const cur = pq.shift();
    if (cur.c > (scost.get(sk(cur.x, cur.y, cur.p)) ?? Infinity)) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!footprintFits({ x: nx, y: ny }, size, mover)) continue;   // whole footprint must fit
      const diag = dx && dy;
      let step = diag ? (cur.p === 0 ? 5 : 10) : 5;   // 5e alternating diagonals
      if (footprintDifficult({ x: nx, y: ny }, size)) step *= 2;
      const nc = cur.c + step;
      if (nc > budgetFt) continue;
      const np = diag ? (cur.p ^ 1) : cur.p;
      if (nc < (scost.get(sk(nx, ny, np)) ?? Infinity)) {
        scost.set(sk(nx, ny, np), nc);
        prev.set(sk(nx, ny, np), sk(cur.x, cur.y, cur.p));
        relaxCell(nx, ny, nc, np);
        pq.push({ x: nx, y: ny, p: np, c: nc });
      }
    }
  }
  return { cost: cell, prev, par: cpar };
}
const BIG_BUDGET = () => state.map.w * state.map.h * 10 + 100;

// cell -> feet map (min cost to reach) within budgetFt — for the reach overlay & lookups
function movementCosts(origin, budgetFt, mover) { return movementField(origin, budgetFt, mover).cost; }

// terrain-aware path cost in feet from a to b (Infinity if unreachable, e.g. walled off)
function pathCostFt(a, b, mover) {
  const c = movementField(a, BIG_BUDGET(), mover).cost.get(`${b.x},${b.y}`);
  return c == null ? Infinity : c;
}

// least-cost route (cells incl. both ends) from Dijkstra predecessors; null if unreachable.
// Straight in the open (diagonals are cost-efficient); only bends around walls/difficult terrain.
function movementPath(a, b, mover) {
  const f = movementField(a, BIG_BUDGET(), mover);
  const bk = `${b.x},${b.y}`;
  if (!f.cost.has(bk)) return null;
  const path = [];
  let key = `${b.x},${b.y},${f.par.get(bk)}`, guard = 0;
  while (key && guard++ < 5000) {
    const [x, y] = key.split(",").map(Number);
    path.push({ x, y });
    if (x === a.x && y === a.y) break;
    key = f.prev.get(key);
  }
  return path.reverse();
}

const inCombat = () => state.round > 0;
// feet of movement a combatant has left this turn (full speed until it starts moving)
const movesLeft = c => Math.max(0, (c.speed || 0) - (c.moveUsed || 0));

// supercover line — list of cells a ray from A to B passes through
function lineCells(a, b) {
  const cells = [];
  let x0 = a.x, y0 = a.y; const x1 = b.x, y1 = b.y;
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let guard = 0;
  while (guard++ < 1000) {
    cells.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
  return cells;
}
function hasLineOfSight(a, b) {
  const cells = lineCells(a, b);
  for (let i = 1; i < cells.length - 1; i++) if (isWall(cells[i].x, cells[i].y)) return false;
  return true;
}

/* Area-of-effect templates. Returns a list of {x,y} cells covered.
   origin = source cell (cone/line apex), aim = targeted cell (center for circle/cube). */
function aoeCells(shape, sizeFt, origin, aim) {
  const out = [];
  const R = sizeFt / 5;                 // radius/length in cells
  const push = (x, y) => { if (inBounds(x, y)) out.push({ x, y }); };
  // 5e: a location is only in the area if an unblocked straight line reaches it from the
  // point of origin (circle/cube center, cone apex). Radius uses the accurate 5e grid
  // distance (cellDistance). Lines break on walls below.
  if (shape === "circle") {
    for (let x = aim.x - R - 1; x <= aim.x + R + 1; x++)
      for (let y = aim.y - R - 1; y <= aim.y + R + 1; y++)
        if (inBounds(x, y) && cellDistance(aim, { x, y }) <= sizeFt && !isWall(x, y) && hasLineOfSight(aim, { x, y })) push(x, y);
  } else if (shape === "cube") {
    const half = R / 2;
    for (let x = Math.ceil(aim.x - half); x <= Math.floor(aim.x + half); x++)
      for (let y = Math.ceil(aim.y - half); y <= Math.floor(aim.y + half); y++)
        if (inBounds(x, y) && !isWall(x, y) && hasLineOfSight(aim, { x, y })) push(x, y);
  } else if (shape === "line") {
    if (!origin) return out;
    const dx = aim.x - origin.x, dy = aim.y - origin.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const end = { x: Math.round(origin.x + ux * R), y: Math.round(origin.y + uy * R) };
    for (const c of lineCells(origin, end)) { if (isWall(c.x, c.y)) break; push(c.x, c.y); }
  } else if (shape === "cone") {
    if (!origin) return out;
    const dx = aim.x - origin.x, dy = aim.y - origin.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const cosHalf = Math.cos(Math.atan(0.5)); // 5e cone half-angle ≈ 26.57°
    for (let x = origin.x - R; x <= origin.x + R; x++)
      for (let y = origin.y - R; y <= origin.y + R; y++) {
        if (!inBounds(x, y) || isWall(x, y)) continue;
        const vx = x - origin.x, vy = y - origin.y;
        const d = Math.hypot(vx, vy);
        if (d === 0 || cellDistance(origin, { x, y }) > sizeFt) continue;   // accurate 5e reach
        if ((vx * ux + vy * uy) / d >= cosHalf && hasLineOfSight(origin, { x, y })) push(x, y);
      }
  }
  return out;
}
function creaturesInArea(cells) {
  const set = new Set(cells.map(c => `${c.x},${c.y}`));
  return state.combatants.filter(c => c.hp > 0 && c.pos && footprintOf(c.pos, c.size).some(fc => set.has(`${fc.x},${fc.y}`)));
}

/* ============================ rendering: roster ============================ */
function hpColor(pct) {
  if (pct > 0.5) return "linear-gradient(90deg,#3f8a4e,#4c9a5c)";
  if (pct > 0.25) return "linear-gradient(90deg,#b98a2e,#d9a441)";
  return "linear-gradient(90deg,#a02d20,#c0392b)";
}
const SIZE_LABEL = { 1: "M", 2: "L", 3: "H", 4: "G" };
const SIZE_NAME = { 1: "Medium", 2: "Large", 3: "Huge", 4: "Gargantuan" };
const ABIL_NAME = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" };

// module-level (not persisted): which cards have their stat block expanded
const expandedCards = new Set();

// full 5e stat block, shown when a card is expanded
function statBlockHtml(c) {
  const abilCells = ABIL_KEYS.map(k => {
    const m = abilMod(c.abilities[k]);
    const prof = c.saves && c.saves[k];
    return `<div class="ab${prof ? " prof" : ""}" title="${ABIL_NAME[k]} save ${fmtMod(saveBonus(c, k))}">
      <span class="abk">${ABIL_NAME[k]}</span>
      <span class="abv">${c.abilities[k]}</span>
      <span class="abm">${fmtMod(m)}${prof ? " ●" : ""}</span></div>`;
  }).join("");

  const profSaves = ABIL_KEYS.filter(k => c.saves && c.saves[k])
    .map(k => `${ABIL_NAME[k]} ${fmtMod(saveBonus(c, k))}`).join(", ");

  const speeds = [`${c.speed}ft walk`]
    .concat(SPEED_KEYS.filter(k => c.speeds[k]).map(k => `${c.speeds[k]}ft ${k}`)).join(", ");

  const senseList = SENSE_KEYS.filter(k => c.senses[k]).map(k => `${k} ${c.senses[k]}ft`);
  const senses = [`passive Perception ${passivePerception(c)}`].concat(senseList).join(", ");

  const defRow = (label, arr, cls) => arr && arr.length
    ? `<div class="sbline"><span class="sbk">${label}</span><span class="sbv ${cls || ""}">${arr.map(escapeHtml).join(", ")}</span></div>` : "";

  const rows = [
    `<div class="sbline"><span class="sbk">Challenge</span><span class="sbv">${c.cr ? "CR " + escapeHtml(String(c.cr)) : "—"} · prof ${fmtMod(c.profBonus)}</span></div>`,
    `<div class="sbline"><span class="sbk">Size</span><span class="sbv">${SIZE_NAME[c.size] || "Medium"}</span></div>`,
    `<div class="sbline"><span class="sbk">Speed</span><span class="sbv">${speeds}</span></div>`,
    `<div class="sbline"><span class="sbk">Senses</span><span class="sbv">${senses}</span></div>`,
    `<div class="sbline"><span class="sbk">Attack</span><span class="sbv">+${c.toHit} to hit · ${c.atk}× ${c.dmgDice || c.dmg}${c.dmgDice ? " (avg " + c.dmg + ")" : " dmg"} per hit</span></div>`,
    profSaves ? `<div class="sbline"><span class="sbk">Saves</span><span class="sbv">${profSaves}</span></div>` : "",
    c.caster ? `<div class="sbline"><span class="sbk">Spell DC</span><span class="sbv">${spellSaveDc(c)}</span></div>` : "",
    defRow("Resist", c.resist, "res"),
    defRow("Immune", c.immune, "imm"),
    defRow("Vulnerable", c.vulnerable, "vul"),
    defRow("Cond. immune", c.condImmune, "imm"),
    c.notes ? `<div class="sbline"><span class="sbk">Notes</span><span class="sbv">${escapeHtml(c.notes)}</span></div>` : "",
  ].join("");

  return `<div class="statblock"><div class="abrow">${abilCells}</div>${rows}</div>`;
}

// small defense marker for the collapsed card header
function defBadge(c) {
  const parts = [];
  if (c.immune.length) parts.push(`imm ${c.immune.length}`);
  if (c.resist.length) parts.push(`res ${c.resist.length}`);
  if (c.vulnerable.length) parts.push(`vuln ${c.vulnerable.length}`);
  if (!parts.length) return "";
  return `<span class="tag def" title="Damage defenses — expand for detail">🛡 ${parts.join(" · ")}</span>`;
}

function renderRoster(soft) {
  const roster = $("roster");
  $("roundNum").textContent = state.round || "—";
  if (!state.combatants.length) {
    roster.innerHTML = `<div class="empty">No combatants yet.<br/>Add from the panel, import an SRD monster, or <b>Load sample fight</b>.</div>`;
    return;
  }
  roster.innerHTML = "";
  for (const c of state.combatants) {
    const pct = c.maxHp ? c.hp / c.maxHp : 0;
    const down = c.hp <= 0;
    const active = c.uid === state.activeId && !down;
    const sel = c.uid === state.selUid;
    const el = document.createElement("div");
    el.className = `card ${c.type}${active ? " active" : ""}${down ? " dead" : ""}${sel ? " sel" : ""}`;
    el.dataset.uid = c.uid;

    const concBadge = isConcentrating(c) ? `<span class="tag conc" title="Concentrating">✦ conc</span>` : "";
    const legendBadge = c.legend ? `<span class="tag" title="Legendary actions/round">👑 ${c.legend}</span>` : "";
    const effChips = c.effects.map(e => {
      const dur = e.duration == null ? "" : `<span class="dur">${e.duration}</span>`;
      const link = e.conc ? '<span class="clink" title="concentration">✦</span>' : "";
      return `<span class="cond" data-eff="${e.id}" data-uid="${c.uid}" title="click to remove">${link}${escapeHtml(e.name)}${dur} ✕</span>`;
    }).join("");

    const concSave = c._concSave ? `
      <div class="concsave">Concentration save DC ${c._concSave}:
        <button class="btn sm" data-concpass data-uid="${c.uid}">Hold ✓</button>
        <button class="btn sm danger" data-concfail data-uid="${c.uid}">Broke ✗</button>
      </div>` : "";

    const castBtn = c.caster ? `<button class="btn sm ghost" data-cast data-uid="${c.uid}" title="Cast a spell">✨</button>` : "";
    const open = expandedCards.has(c.uid);
    const flyBadge = c.speeds.fly ? `<span class="tag" title="Fly speed ${c.speeds.fly}ft">🪶 ${c.speeds.fly}</span>` : "";

    el.innerHTML = `
      <div class="init" title="Initiative">${c.initiative ?? "—"}</div>
      <div class="cmid">
        <div class="cname">
          <span contenteditable="true" data-edit="name" data-uid="${c.uid}">${escapeHtml(c.name)}</span>
          <span class="tag">${c.type === "pc" ? "PC" : "ENEMY"}</span>
          <span class="tag" title="Size">${SIZE_LABEL[c.size] || "M"}</span>
          ${flyBadge}${legendBadge}${defBadge(c)}${concBadge}
          ${down ? '<span class="tag" style="color:var(--red-soft);border-color:var(--red)">DOWN</span>' : ""}
        </div>
        <div class="meta">
          <span>🛡️ ${c.ac}</span><span title="${c.atk} attack(s), ${c.dmgDice ? c.dmgDice + " (avg " + c.dmg + ")" : c.dmg + " avg"} per hit">⚔️ ${c.atk}×${c.dmgDice || c.dmg}</span><span>🎯 +${c.toHit}</span>
          <span title="Movement ${inCombat() ? "left this turn / speed" : "(speed)"}">🏃 ${inCombat()
            ? `<span style="color:${movesLeft(c) === 0 ? "var(--red-soft)" : movesLeft(c) < c.speed ? "var(--gold)" : "var(--green)"}">${movesLeft(c)}</span>/${c.speed}ft`
            : `${c.speed}ft`}</span><span title="Initiative modifier">init ${fmtMod(c.initMod)}</span>
          <span title="Passive Perception">👁 ${passivePerception(c)}</span>
        </div>
        <div class="hpwrap"><div class="hpbar"><div class="hpfill" style="width:${Math.max(0, pct) * 100}%;background:${hpColor(pct)}"></div></div></div>
        <div class="conds">
          ${effChips}
          <select class="cond addcond" data-addcond data-uid="${c.uid}">
            <option value="">+ condition</option>
            ${CONDITIONS.map(x => `<option>${x}</option>`).join("")}
          </select>
        </div>
        ${concSave}
        ${open ? statBlockHtml(c) : ""}
      </div>
      <div class="cright">
        <div class="hpnum"><b>${c.hp}</b> / ${c.maxHp}</div>
        <div class="rowbtns">
          <button class="btn sm danger" data-dmg="5" data-uid="${c.uid}">−5</button>
          <button class="btn sm danger" data-dmg="1" data-uid="${c.uid}">−1</button>
          <input class="dmgin" data-dmginput data-uid="${c.uid}" placeholder="dmg / 2d6+3" title="Enter a number or dice (e.g. 2d6+3); prefix − to heal" />
          <button class="btn sm" data-heal="5" data-uid="${c.uid}">＋5</button>
        </div>
        <div class="rowbtns">
          ${castBtn}
          <button class="btn sm ghost${open ? " on" : ""}" data-details data-uid="${c.uid}" title="Show full stat block">📊</button>
          <button class="btn sm ghost" data-editc data-uid="${c.uid}" title="Edit stats in Custom tab">✎</button>
          <button class="btn sm ghost" data-locate data-uid="${c.uid}" title="Select on map">📍</button>
          <button class="btn sm ghost" data-makeactive data-uid="${c.uid}" title="Set current turn">▶</button>
          <button class="btn sm ghost danger" data-remove data-uid="${c.uid}" title="Remove">🗑</button>
        </div>
      </div>`;
    if (soft && c.uid === state.activeId) el.classList.add("flash");
    roster.appendChild(el);
  }
}

/* ============================ rendering: analysis + advice ============================ */
function fmtRounds(r) { return r === Infinity ? "∞" : r.toFixed(1); }

function renderAnalysis() {
  const box = $("analysis");
  if (!state.combatants.length) { box.innerHTML = `<div class="hint">Add combatants to see difficulty, action economy, and threat.</div>`; return; }
  const a = analysis();
  const legendNote = a.legendCount ? `<div class="tiny" style="margin-top:4px">Includes ${a.legendCount} legendary action(s)/round in enemy economy.</div>` : "";
  box.innerHTML = `
    <div class="econ">
      <div class="col pc"><div class="n">${a.pcActions}</div><div class="tiny">Party actions/rd</div></div>
      <div class="col enemy"><div class="n">${a.foeActions}</div><div class="tiny">Enemy actions/rd</div></div>
    </div>
    <div class="analysis-row"><span>Party HP pool</span><span class="v" style="color:var(--blue)">${a.pcHp}</span></div>
    <div class="analysis-row"><span>Enemy HP pool</span><span class="v" style="color:var(--red-soft)">${a.foeHp}</span></div>
    <div class="analysis-row"><span>Party damage / round</span><span class="v">${a.pcDPR.toFixed(1)}</span></div>
    <div class="analysis-row"><span>Enemy damage / round</span><span class="v">${a.foeDPR.toFixed(1)}</span></div>
    <div class="analysis-row"><span>Rounds to clear enemies</span><span class="v">${fmtRounds(a.roundsToKillFoes)}</span></div>
    <div class="analysis-row"><span>Rounds until party falls</span><span class="v">${fmtRounds(a.roundsToDropParty)}</span></div>
    <div class="diff" style="background:${a.color}22;color:${a.color};border:1px solid ${a.color}55">${a.verdict}</div>
    ${legendNote}
    <div class="tiny" style="margin-top:6px">Gut-check from HP, AC, to-hit, attacks &amp; legendary actions. Casters' spell output folded into their damage. Ignores saves, positioning, resistances &amp; luck.</div>`;
}

const ADV_CONDS = ["prone", "restrained", "paralyzed", "stunned", "unconscious", "blinded", "outlined"];

function renderAdvice() {
  const box = $("advice");
  const pcs = alive("pc"), foes = alive("enemy");
  if (!state.combatants.length) { box.innerHTML = `<div class="hint">Tactical suggestions appear once both sides have combatants.</div>`; return; }
  const tips = [];
  if (state.round === 0) tips.push(`Roll initiative to begin — the winner can alpha-strike the priority target before it acts.`);
  if (foes.length) {
    const focus = [...foes].sort((a, b) => (a.hp / Math.max(1, a.atk * a.dmg)) - (b.hp / Math.max(1, b.atk * b.dmg)))[0];
    tips.push(`<span class="focus">Focus fire ${escapeHtml(focus.name)}</span> — lowest effective HP (${focus.hp}). Killing it fastest removes the most enemy actions.`);
    const threat = [...foes].sort((a, b) => (attacksOf(b) * b.dmg) - (attacksOf(a) * a.dmg))[0];
    if (threat.uid !== focus.uid)
      tips.push(`Biggest threat: <b>${escapeHtml(threat.name)}</b> (${attacksOf(threat)}×${threat.dmg}${threat.legend ? ", legendary" : ""}). Control it — <i>restrained, prone, frightened</i> — if you can't drop it yet.`);
    const conc = foes.find(isConcentrating);
    if (conc) tips.push(`<b>${escapeHtml(conc.name)}</b> is concentrating. Hit it hard to force a save and break its spell.`);
  }
  const squishy = pcs.filter(c => c.hp / c.maxHp <= 0.34);
  if (squishy.length) tips.push(`⚠️ Low HP allies: <b>${squishy.map(c => escapeHtml(c.name)).join(", ")}</b>. Heal, disengage, or screen them.`);
  if (foes.length && pcs.length) {
    const tank = [...pcs].sort((a, b) => b.ac - a.ac)[0];
    tips.push(`Put <b>${escapeHtml(tank.name)}</b> (AC ${tank.ac}) in the chokepoint — use the battlemap to block line-of-sight to the backline.`);
  }
  const controlled = foes.filter(c => c.effects.some(e => ADV_CONDS.includes(e.name)));
  if (controlled.length) tips.push(`Attack with advantage: ${controlled.map(c => `<b>${escapeHtml(c.name)}</b>`).join(", ")} (${controlled.flatMap(c=>c.effects.filter(e=>ADV_CONDS.includes(e.name)).map(e=>e.name)).join(", ")}).`);
  // stat-block-driven tips
  const vulnFoes = foes.filter(c => c.vulnerable && c.vulnerable.length);
  if (vulnFoes.length) tips.push(`💥 Exploit vulnerabilities: ${vulnFoes.map(c => `<b>${escapeHtml(c.name)}</b> (×2 ${c.vulnerable.join("/")})`).join(", ")}.`);
  const wardedFoes = foes.filter(c => (c.immune && c.immune.length) || (c.resist && c.resist.length));
  if (wardedFoes.length) {
    const parts = wardedFoes.map(c => {
      const bits = [];
      if (c.immune.length) bits.push("immune " + c.immune.join("/"));
      if (c.resist.length) bits.push("resists " + c.resist.join("/"));
      return `<b>${escapeHtml(c.name)}</b> (${bits.join("; ")})`;
    });
    tips.push(`🛡 Damage defenses — switch damage types vs ${parts.join(", ")}.`);
  }
  const condImmFoes = foes.filter(c => c.condImmune && c.condImmune.length);
  if (condImmFoes.length) tips.push(`🚫 Don't waste control spells: ${condImmFoes.map(c => `<b>${escapeHtml(c.name)}</b> (immune to ${c.condImmune.slice(0, 4).join("/")}${c.condImmune.length > 4 ? "…" : ""})`).join(", ")}.`);
  const fliers = foes.filter(c => c.speeds && c.speeds.fly);
  if (fliers.length) tips.push(`✈ Flyers: <b>${fliers.map(c => escapeHtml(c.name)).join(", ")}</b> — bring ranged attacks or force them to the ground.`);
  box.innerHTML = `<ul class="advice">${tips.map(t => `<li>${t}</li>`).join("")}</ul>`;
}

function renderLog() {
  const box = $("log");
  if (!box) return;
  if (!state.log.length) { box.innerHTML = `<div class="hint">Combat events appear here.</div>`; return; }
  box.innerHTML = state.log.map(l => `<div class="logline"><span class="lr">R${l.r || "–"}</span> ${escapeHtml(l.t)}</div>`).join("");
}

/* ============================ battlemap rendering ============================ */
let mapCanvas, mapCtx, CELL = 28, drag = null, hover = null;
let measureA = null, targetA = null, aimOrigin = null, aimPoint = null, aimDragging = false;

function initMap() {
  mapCanvas = $("map");
  mapCtx = mapCanvas.getContext("2d");
  const ro = new ResizeObserver(sizeMap);
  ro.observe(mapCanvas.parentElement);
  sizeMap();
  mapCanvas.addEventListener("mousedown", onMapDown);
  window.addEventListener("mousemove", onMapMove);
  window.addEventListener("mouseup", onMapUp);
  mapCanvas.addEventListener("mouseleave", () => { hover = null; drawMap(); });
}

function sizeMap() {
  if (!mapCanvas) return;
  const wrapW = mapCanvas.parentElement.clientWidth - 2;
  CELL = Math.max(16, Math.floor(wrapW / state.map.w));
  const w = CELL * state.map.w, h = CELL * state.map.h;
  const dpr = window.devicePixelRatio || 1;
  mapCanvas.width = w * dpr; mapCanvas.height = h * dpr;
  mapCanvas.style.width = w + "px"; mapCanvas.style.height = h + "px";
  mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawMap();
}

function cellFromEvent(e) {
  const r = mapCanvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / CELL);
  const y = Math.floor((e.clientY - r.top) / CELL);
  if (x < 0 || y < 0 || x >= state.map.w || y >= state.map.h) return null;
  return { x, y };
}
function tokenAt(cell) {
  return state.combatants.find(c => c.pos && occupies(c, cell));   // footprint-aware (Large+ span N×N)
}
const mapMode = () => (document.querySelector('input[name="mapmode"]:checked') || {}).value || "move";

function onMapDown(e) {
  const cell = cellFromEvent(e); if (!cell) return;
  const mode = mapMode();
  if (mode === "wall") { toggleWall(cell); return; }
  if (mode === "terrain") { toggleDifficult(cell); return; }
  if (mode === "aim") {
    const shape = ($("aimShape") || {}).value;
    if (shape === "cone" || shape === "line") {
      // Cone/line emanate from an origin toward the aim point. A single click aims
      // from the selected caster (or a token you pressed) to the clicked cell; drag
      // re-aims. Only fall back to the pressed cell if there's nothing to anchor on.
      const sel = find(state.selUid);
      const tok = tokenAt(cell);
      aimOrigin = (sel && sel.pos) ? { ...sel.pos } : (tok ? { ...tok.pos } : { ...cell });
      aimDragging = true;
    }
    aimPoint = cell; updateAimInfo(); drawMap(); return;
  }
  if (mode === "measure") { measureA = measureA ? null : cell; targetA = null; drawMap(); return; }
  if (mode === "target") {
    const tok = tokenAt(cell);
    if (!targetA) { if (tok) { targetA = tok.uid; } }
    else { const src = find(targetA); const dst = tok; showTargetInfo(src, dst, cell); targetA = null; }
    drawMap(); return;
  }
  // move mode: pick up a token (remember where on the footprint it was grabbed)
  const tok = tokenAt(cell);
  if (tok) { drag = { uid: tok.uid, from: { ...tok.pos }, to: { ...tok.pos }, off: { x: cell.x - tok.pos.x, y: cell.y - tok.pos.y } }; state.selUid = tok.uid; showMoveInfo(tok); renderRoster(); }
}
function onMapMove(e) {
  if (!mapCanvas) return;
  const cell = cellFromEvent(e);
  hover = cell;
  if (drag && cell) {
    const mover = find(drag.uid), s = sizeCells(mover);
    drag.to = { x: clamp(cell.x - drag.off.x, 0, state.map.w - s), y: clamp(cell.y - drag.off.y, 0, state.map.h - s) };
  }
  if (mapMode() === "aim" && cell) {
    const shape = ($("aimShape") || {}).value;
    const coneLine = shape === "cone" || shape === "line";
    // circle/cube follow the cursor live; cone/line only re-aim while dragging (stay put after release)
    if (!coneLine || aimDragging) { aimPoint = cell; updateAimInfo(); }
  }
  if (drag || hover) drawMap();
}
function onMapUp() {
  if (aimDragging) { aimDragging = false; updateAimInfo(); drawMap(); }
  if (drag) {
    const c = find(drag.uid);
    const to = drag.to;
    if (c && to) {
      const moved = to.x !== drag.from.x || to.y !== drag.from.y;
      const blocked = !footprintFits(to, c.size, c);               // whole footprint must fit (excl. self)
      if (!moved) {
        // dropped back where it started — no-op
      } else if (blocked) {
        logMsg(`${c.name} can't stop there (occupied or wall).`);
      } else if (!inCombat()) {
        // pre-combat free placement: destination only needs to be clear
        c.pos = { ...to };
      } else {
        const cost = pathCostFt(drag.from, to, c);
        const left = movesLeft(c);
        if (cost === Infinity) {
          logMsg(`${c.name} can't reach that cell — walled off.`);
        } else if (cost > left) {
          logMsg(`${c.name} can't move ${cost} ft — only ${left} ft left this turn.`);
        } else {
          c.pos = { ...to };
          c.moveUsed = (c.moveUsed || 0) + cost;
          logMsg(`${c.name} moves ${cost} ft (${movesLeft(c)} ft left).`);
        }
      }
    }
    drag = null; save(); renderAll();
    const sel = find(state.selUid);
    if (sel && mapMode() === "move") showMoveInfo(sel);
  }
}

// map-info readout of a token's remaining movement this turn
function showMoveInfo(c) {
  const box = $("mapinfo");
  if (!box || !c) return;
  if (!inCombat()) {
    box.innerHTML = `<b>${escapeHtml(c.name)}</b> · speed ${c.speed} ft — free placement until initiative is rolled.`;
    return;
  }
  const left = movesLeft(c), used = c.moveUsed || 0;
  const color = left === 0 ? "var(--red-soft)" : left < c.speed ? "var(--gold)" : "var(--green)";
  box.innerHTML = `<b>${escapeHtml(c.name)}</b> · movement <span style="color:${color}">${left}</span> / ${c.speed} ft left` +
    (used ? ` <span class="tiny">(${used} used)</span>` : "");
}
function toggleWall(cell) {
  const k = `${cell.x},${cell.y}`;
  if (tokenAt(cell)) return;
  const di = state.map.difficult.indexOf(k);
  if (di >= 0) state.map.difficult.splice(di, 1); // walls & difficult are mutually exclusive
  const i = state.map.walls.indexOf(k);
  if (i >= 0) state.map.walls.splice(i, 1); else state.map.walls.push(k);
  save(); drawMap();
}
function toggleDifficult(cell) {
  const k = `${cell.x},${cell.y}`;
  if (tokenAt(cell)) return;
  const wi = state.map.walls.indexOf(k);
  if (wi >= 0) state.map.walls.splice(wi, 1);
  const i = state.map.difficult.indexOf(k);
  if (i >= 0) state.map.difficult.splice(i, 1); else state.map.difficult.push(k);
  save(); drawMap();
}

function showTargetInfo(src, dst, cell) {
  const box = $("mapinfo");
  if (!src || !src.pos) { box.textContent = "Pick an attacker token first (target mode)."; return; }
  if (!dst || !dst.pos) { box.textContent = "No target there."; return; }
  const dist = cellDistance(src.pos, dst.pos);
  const los = hasLineOfSight(src.pos, dst.pos);
  const adv = dst.effects.some(e => ADV_CONDS.includes(e.name));
  let hc = hitChance(src.toHit, dst.ac);
  if (adv) hc = 1 - (1 - hc) * (1 - hc); // advantage
  box.innerHTML = `<b>${escapeHtml(src.name)}</b> → <b>${escapeHtml(dst.name)}</b> · ${dist} ft · ` +
    `LoS: ${los ? '<span style="color:var(--green)">clear</span>' : '<span style="color:var(--red-soft)">blocked</span>'} · ` +
    `hit ~${Math.round(hc * 100)}%${adv ? ' <span style="color:var(--gold)">(adv)</span>' : ''}`;
  logMsg(`${src.name} targets ${dst.name}: ${dist}ft, LoS ${los ? "clear" : "blocked"}, ~${Math.round(hc*100)}% to hit.`);
}

/* ---- AoE aiming ---- */
function getAim() {
  return {
    shape: ($("aimShape") || {}).value || "circle",
    size: +($("aimSize") || {}).value || 20,
    spellName: ($("aimSpell") || {}).value || "",
  };
}
function getAimOrigin(shape) {
  if (shape !== "cone" && shape !== "line") return null;
  if (aimOrigin) return aimOrigin;
  const sel = find(state.selUid);
  if (sel && sel.pos) return { ...sel.pos };
  return { x: 0, y: Math.floor(state.map.h / 2) };
}
function currentArea() {
  const { shape, size } = getAim();
  const origin = getAimOrigin(shape);
  if (!aimPoint) return { cells: [], hit: [], origin, shape, size };
  const cells = aoeCells(shape, size, origin, aimPoint);
  return { cells, hit: creaturesInArea(cells), origin, shape, size };
}
// Range check: distance from the caster (selected token) to the effect's point of origin.
// The point of origin is the apex for cone/line, else the placed center. Returns null when
// there's nothing to check (no spell, no caster, no aim yet).
function rangeInfo() {
  const { shape, spellName } = getAim();
  const spell = SRD.spells.find(s => s.name === spellName);
  const caster = find(state.selUid);
  if (!spell || spell.range == null || !caster || !caster.pos || !aimPoint) return null;
  const point = (shape === "cone" || shape === "line") ? getAimOrigin(shape) : aimPoint;
  if (!point) return null;
  const dist = cellDistance(caster.pos, point);
  const max = spell.range;                     // ft; 0 = self / touch
  const ok = max === 0 ? dist <= 5 : dist <= max;
  return { dist, max, ok, caster: caster.pos, point };
}

// When the effect's origin is out of range, find where the caster should stand to cast it:
// the least-movement reachable cell (terrain-aware) that is within range of, and can see,
// the point of origin. Returns null when already in range or no legal spot is reachable.
function planCasterMove() {
  const { shape, spellName } = getAim();
  const spell = SRD.spells.find(s => s.name === spellName);
  const caster = find(state.selUid);
  if (!spell || spell.range == null || !caster || !caster.pos || !aimPoint) return null;
  const point = (shape === "cone" || shape === "line") ? getAimOrigin(shape) : aimPoint;
  if (!point) return null;
  const max = spell.range;
  const within = cell => (max === 0 ? cellDistance(cell, point) <= 5 : cellDistance(cell, point) <= max);
  if (within(caster.pos)) return null;                    // already in range — no move
  const costs = movementCosts(caster.pos, BIG_BUDGET(), caster);   // cell -> feet (footprint-aware)
  let best = null;
  for (const [k, ft] of costs) {
    const [x, y] = k.split(",").map(Number), cell = { x, y };
    if (!within(cell) || !hasLineOfSight(cell, point)) continue;
    const dToPt = cellDistance(cell, point);
    if (!best || ft < best.ft || (ft === best.ft && dToPt < best.dToPt)) best = { to: cell, ft, dToPt };
  }
  if (!best) return null;                                 // nowhere reachable gets in range
  const budget = inCombat() ? movesLeft(caster) : (caster.speed || 0);
  return { from: { ...caster.pos }, to: best.to, cost: best.ft, withinSpeed: best.ft <= budget, caster };
}

function updateAimInfo() {
  const box = $("mapinfo");
  const { shape, size, spellName } = getAim();
  if ((shape === "cone" || shape === "line") && !aimOrigin && !find(state.selUid)) {
    box.innerHTML = "Press &amp; drag from the origin (or a token) to aim the " + shape + "."; return;
  }
  if (!aimPoint) { box.innerHTML = mapHelp(); return; }
  const { hit } = currentArea();
  const foes = hit.filter(c => c.type === "enemy"), pcs = hit.filter(c => c.type === "pc");
  const spell = SRD.spells.find(s => s.name === spellName);
  const avg = spell && spell.dmg ? Math.round(avgDice(spellDmgExpr(spell))) : 0;
  const dmgTxt = spell && spell.dmg ? ` · ${spell.dice || spell.dmg} ${spell.save ? "(~" + Math.round(avg / 2) + " on save)" : "(~" + avg + ")"} dmg each` : "";
  const ri = rangeInfo();
  let rangeTxt = "";
  if (ri) {
    rangeTxt = ` · <span style="color:${ri.ok ? "var(--green)" : "var(--red-soft)"}">range ${ri.dist}/${ri.max === 0 ? "self" : ri.max + "ft"} ${ri.ok ? "✓" : "✗ out of range"}</span>`;
    if (!ri.ok) {
      const plan = planCasterMove();
      if (plan) rangeTxt += ` <span style="color:${plan.withinSpeed ? "var(--gold)" : "var(--red-soft)"}">→ Apply moves ${escapeHtml(plan.caster.name)} ${plan.cost}ft${plan.withinSpeed ? "" : " (needs Dash)"}</span>`;
      else rangeTxt += ` <span class="tiny">— no reachable spot in range</span>`;
    }
  } else if (spell && !find(state.selUid)) {
    rangeTxt = ` · <span class="tiny">select the caster's token to check range</span>`;
  }
  box.innerHTML =
    `<b>${spell ? escapeHtml(spell.name) : shape + " " + size + "ft"}</b>${dmgTxt}${rangeTxt} — hits ${hit.length}: ` +
    `${foes.map(c => escapeHtml(c.name)).join(", ") || "—"}` +
    (pcs.length ? ` <span style="color:var(--red-soft)">⚠ allies caught: ${pcs.map(c => escapeHtml(c.name)).join(", ")}</span>` : "");
}
function applyAoE() {
  if (!aimPoint) return;
  const { shape, size, spellName } = getAim();
  const spell = SRD.spells.find(s => s.name === spellName);
  const caster = find(state.selUid);
  // if the placement is out of range, walk the caster into range first
  const plan = planCasterMove();
  if (plan && caster) {
    caster.pos = { ...plan.to };
    caster.moveUsed = (caster.moveUsed || 0) + plan.cost;
    if (shape === "cone" || shape === "line") aimOrigin = { ...plan.to };   // cone/line now emanate from the moved caster
    logMsg(`${caster.name} moves ${plan.cost}ft to get in range${plan.withinSpeed ? "" : " (exceeds movement left — Dash/DM discretion)"}${inCombat() ? ` — ${movesLeft(caster)}ft left` : ""}.`);
  }
  const ri = rangeInfo();
  if (ri && !ri.ok) logMsg(`⚠ ${spell ? spell.name : "Area"} still out of range (${ri.dist}ft > ${ri.max}ft) — DM discretion.`);
  const { hit } = currentArea();   // recompute after any move (cone/line origin may have shifted)
  if (!hit.length) {
    logMsg(`⚠ ${spell ? spell.name : "Area"} caught no one — aim the template over the tokens${(shape === "cone" || shape === "line") ? " (select the caster, then click/drag toward the target)" : ""}.`);
    save(); renderAll(); return;
  }
  if (spell) {
    if (spell.conc && caster) breakConcentration(caster.uid, true);
    const dc = caster ? spellSaveDc(caster) : 13;
    // one damage roll for the whole area; savers take half of that roll (5e rule)
    let rolled = null;
    if (spell.dmg) { rolled = rollDice(spellDmgExpr(spell)); logMsg(`🎲 ${spell.name} ${fmtRoll(rolled)} ${spell.type || ""} damage.`); }
    hit.forEach(t => {
      let saved = false;
      if (spell.save) {
        const r = rollSave(t, spell.save, dc);
        saved = r.success;
        logMsg(`${t.name} ${spell.save.toUpperCase()} save ${r.total} vs DC ${dc} — ${saved ? "success" : "fail"}.`);
      }
      if (spell.applies && !saved) applyEffect(t.uid, { name: spell.applies, duration: spell.duration || null, conc: spell.conc, srcUid: caster ? caster.uid : t.uid, save: spell.save });
      if (rolled) { const dmg = saved ? Math.floor(rolled.total / 2) : rolled.total; if (dmg > 0) damage(t, dmg, spell.type); }
    });
    if (spell.conc && caster) caster.concentrating = spell.name;
    logMsg(`${caster ? caster.name + "'s " : ""}${spell.name} hits ${hit.length}: ${hit.map(c => c.name).join(", ") || "none"}.`);
  } else {
    logMsg(`Area (${shape} ${size}ft) covers ${hit.length}: ${hit.map(c => c.name).join(", ") || "none"}.`);
  }
  save(); renderAll();
}

const TYPE_COLOR = { pc: "#4a80b8", enemy: "#c0392b" };
function drawMap() {
  if (!mapCtx) return;
  const m = state.map, W = m.w * CELL, H = m.h * CELL;
  mapCtx.clearRect(0, 0, W, H);
  // background
  mapCtx.fillStyle = "#171310"; mapCtx.fillRect(0, 0, W, H);
  // grid
  mapCtx.strokeStyle = "#2c2620"; mapCtx.lineWidth = 1;
  for (let x = 0; x <= m.w; x++) { mapCtx.beginPath(); mapCtx.moveTo(x * CELL + .5, 0); mapCtx.lineTo(x * CELL + .5, H); mapCtx.stroke(); }
  for (let y = 0; y <= m.h; y++) { mapCtx.beginPath(); mapCtx.moveTo(0, y * CELL + .5); mapCtx.lineTo(W, y * CELL + .5); mapCtx.stroke(); }
  // difficult terrain (hatched)
  for (const k of m.difficult) { const [x, y] = k.split(",").map(Number); drawDifficult(x, y); }
  // walls
  mapCtx.fillStyle = "#4a3f34";
  for (const k of m.walls) { const [x, y] = k.split(",").map(Number); mapCtx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 1, CELL - 1); }

  // selected token movement range overlay (move mode) — terrain-aware, walls block,
  // and it shrinks to the movement the token has left this turn (full speed out of combat).
  const sel = find(state.selUid);
  if (sel && sel.pos && mapMode() === "move") {
    const reachFt = inCombat() ? movesLeft(sel) : (sel.speed || 0);
    if (reachFt > 0) {
      const costs = movementCosts(sel.pos, reachFt, sel);   // cell -> feet (footprint-aware)
      for (const [k, c] of costs) {
        if (c === 0) continue;
        const [x, y] = k.split(",").map(Number);
        mapCtx.fillStyle = `rgba(74,128,184,${0.08 + 0.12 * (1 - c / (reachFt + 5))})`;
        mapCtx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 1, CELL - 1);
      }
    }
  }

  // AoE overlay
  if (mapMode() === "aim" && aimPoint) drawAoE();

  // measure line
  if (measureA && hover) drawMeasure(measureA, hover);
  // target LoS line
  if (mapMode() === "target" && targetA && hover) {
    const src = find(targetA);
    if (src && src.pos) drawLoS(src.pos, hover);
  }
  // drag path (terrain-aware cost)
  if (drag) drawDragPath(drag.from, drag.to, sel);

  // tokens
  for (const c of state.combatants) {
    if (!c.pos) continue;
    const pos = (drag && drag.uid === c.uid) ? drag.to : c.pos;
    drawToken(c, pos);
  }
  // hover highlight
  if (hover && (mapMode() === "wall" || mapMode() === "terrain")) {
    mapCtx.strokeStyle = mapMode() === "terrain" ? "#6a8a3a" : "#d9a441";
    mapCtx.strokeRect(hover.x * CELL + 1, hover.y * CELL + 1, CELL - 2, CELL - 2);
  }
}

function drawDifficult(x, y) {
  const px = x * CELL, py = y * CELL;
  mapCtx.fillStyle = "rgba(90,110,60,.22)";
  mapCtx.fillRect(px + 1, py + 1, CELL - 1, CELL - 1);
  mapCtx.strokeStyle = "rgba(120,150,80,.5)"; mapCtx.lineWidth = 1;
  mapCtx.beginPath();
  for (let o = -CELL; o < CELL; o += 6) { mapCtx.moveTo(px + o, py + CELL); mapCtx.lineTo(px + o + CELL, py); }
  mapCtx.save(); mapCtx.rect(px + 1, py + 1, CELL - 1, CELL - 1); mapCtx.clip(); mapCtx.stroke(); mapCtx.restore();
}

function drawAoE() {
  const { cells, hit, shape, size } = currentArea();
  const spell = SRD.spells.find(s => s.name === getAim().spellName);
  const harmful = !spell || spell.dmg > 0;
  const ri = rangeInfo();
  const oor = ri && !ri.ok;                       // out of range → dim/desaturate the template
  mapCtx.fillStyle = oor ? "rgba(120,120,120,.22)" : harmful ? "rgba(224,122,111,.28)" : "rgba(217,164,65,.26)";
  mapCtx.strokeStyle = oor ? "rgba(150,150,150,.6)" : harmful ? "rgba(224,122,111,.7)" : "rgba(217,164,65,.7)";
  mapCtx.lineWidth = 1;
  for (const c of cells) { mapCtx.fillRect(c.x * CELL + 1, c.y * CELL + 1, CELL - 1, CELL - 1); }
  // outline caught creatures
  mapCtx.lineWidth = 2.5;
  for (const c of hit) {
    mapCtx.strokeStyle = c.type === "pc" ? "#e07a6f" : "#d9a441";
    mapCtx.strokeRect(c.pos.x * CELL + 2, c.pos.y * CELL + 2, c.size * CELL - 4, c.size * CELL - 4);
  }
  // origin marker for cone/line
  if (shape === "cone" || shape === "line") {
    const o = getAimOrigin(shape);
    if (o) { mapCtx.fillStyle = "#d9a441"; mapCtx.beginPath(); mapCtx.arc(o.x * CELL + CELL / 2, o.y * CELL + CELL / 2, 4, 0, Math.PI * 2); mapCtx.fill(); }
  }
  // range line from caster to point of origin
  if (ri) {
    const a = { x: ri.caster.x * CELL + CELL / 2, y: ri.caster.y * CELL + CELL / 2 };
    const b = { x: ri.point.x * CELL + CELL / 2, y: ri.point.y * CELL + CELL / 2 };
    mapCtx.strokeStyle = ri.ok ? "rgba(76,154,92,.85)" : "rgba(192,57,43,.9)";
    mapCtx.lineWidth = 2; mapCtx.setLineDash([4, 3]);
    mapCtx.beginPath(); mapCtx.moveTo(a.x, a.y); mapCtx.lineTo(b.x, b.y); mapCtx.stroke();
    mapCtx.setLineDash([]);
    const label = `${ri.dist}/${ri.max === 0 ? "self" : ri.max + "ft"}`;
    mapCtx.font = "bold 11px Georgia";
    const w = mapCtx.measureText(label).width + 8;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    mapCtx.fillStyle = "rgba(20,17,15,.9)"; mapCtx.fillRect(mx - w / 2, my - 9, w, 16);
    mapCtx.fillStyle = ri.ok ? "#8fd39c" : "#e07a6f"; mapCtx.textAlign = "center"; mapCtx.textBaseline = "middle";
    mapCtx.fillText(label, mx, my - 1);
  }
  // suggested caster move to get in range (drawn when out of range)
  if (oor) {
    const plan = planCasterMove();
    if (plan) {
      const col = plan.withinSpeed ? "#d9a441" : "#e07a6f";
      const a = { x: plan.from.x * CELL + CELL / 2, y: plan.from.y * CELL + CELL / 2 };
      const b = { x: plan.to.x * CELL + CELL / 2, y: plan.to.y * CELL + CELL / 2 };
      mapCtx.strokeStyle = col; mapCtx.lineWidth = 2; mapCtx.setLineDash([2, 3]);
      mapCtx.beginPath(); mapCtx.moveTo(a.x, a.y); mapCtx.lineTo(b.x, b.y); mapCtx.stroke();
      mapCtx.setLineDash([]);
      // ghost destination ring
      mapCtx.beginPath(); mapCtx.arc(b.x, b.y, CELL / 2 - 4, 0, Math.PI * 2);
      mapCtx.strokeStyle = col; mapCtx.lineWidth = 2; mapCtx.stroke();
      mapCtx.fillStyle = "rgba(217,164,65,.15)"; mapCtx.fill();
      const label = `move ${plan.cost}ft`;
      mapCtx.font = "bold 11px Georgia";
      const w = mapCtx.measureText(label).width + 8;
      mapCtx.fillStyle = "rgba(20,17,15,.92)"; mapCtx.fillRect(b.x - w / 2, b.y + CELL / 2 - 4, w, 15);
      mapCtx.fillStyle = col; mapCtx.textAlign = "center"; mapCtx.textBaseline = "middle";
      mapCtx.fillText(label, b.x, b.y + CELL / 2 + 4);
    }
  }
}

function drawDragPath(a, b, sel) {
  const ctr = p => ({ x: p.x * CELL + CELL / 2, y: p.y * CELL + CELL / 2 });
  const bc = ctr(b);
  const budget = sel ? (inCombat() ? movesLeft(sel) : (sel.speed || 0)) : Infinity;
  const path = movementPath(a, b, sel);       // real least-cost route around walls / difficult terrain
  const cost = pathCostFt(a, b, sel);         // accurate 5e feet (Infinity if unreachable)
  const unreachable = !path || cost === Infinity;
  const over = !unreachable && cost > budget;
  const bad = unreachable || over;

  mapCtx.strokeStyle = bad ? "#c0392b" : "#4a80b8";
  mapCtx.lineWidth = 2; mapCtx.setLineDash([5, 4]);
  mapCtx.beginPath();
  if (path && path.length > 1) {
    // trace the actual terrain-aware route so it visibly bends around obstacles
    const p0 = ctr(path[0]); mapCtx.moveTo(p0.x, p0.y);
    for (let i = 1; i < path.length; i++) { const p = ctr(path[i]); mapCtx.lineTo(p.x, p.y); }
  } else {
    const ac = ctr(a); mapCtx.moveTo(ac.x, ac.y); mapCtx.lineTo(bc.x, bc.y);
  }
  mapCtx.stroke();
  mapCtx.setLineDash([]);

  const label = unreachable
    ? "no path"
    : `${cost} ft` + (sel ? ` · ${Math.max(0, budget - cost)} left` : "") + (over ? " ⚠" : "");
  mapCtx.font = "bold 12px Georgia";
  const w = mapCtx.measureText(label).width + 10;
  mapCtx.fillStyle = "rgba(20,17,15,.92)"; mapCtx.fillRect(bc.x + 6, bc.y - 10, w, 18);
  mapCtx.fillStyle = bad ? "#e07a6f" : "#ece3d4"; mapCtx.textAlign = "left"; mapCtx.textBaseline = "middle";
  mapCtx.fillText(label, bc.x + 11, bc.y - 1);
}

function drawToken(c, pos) {
  const down = c.hp <= 0;
  const sz = Math.min(c.size, 4);
  const px = pos.x * CELL, py = pos.y * CELL;
  const span = sz * CELL;
  const cx = px + span / 2, cy = py + span / 2;
  const r = span / 2 - 3;
  // body
  mapCtx.beginPath(); mapCtx.arc(cx, cy, r, 0, Math.PI * 2);
  mapCtx.fillStyle = down ? "#3a3a3a" : (c.type === "pc" ? "#2a3f57" : "#4a2320");
  mapCtx.fill();
  mapCtx.lineWidth = c.uid === state.activeId ? 3 : 2;
  mapCtx.strokeStyle = c.uid === state.selUid ? "#d9a441" : (TYPE_COLOR[c.type] || "#888");
  mapCtx.stroke();
  // hp ring
  const pct = c.maxHp ? clamp(c.hp / c.maxHp, 0, 1) : 0;
  mapCtx.beginPath();
  mapCtx.arc(cx, cy, r + 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
  mapCtx.strokeStyle = pct > 0.5 ? "#4c9a5c" : pct > 0.25 ? "#d9a441" : "#c0392b";
  mapCtx.lineWidth = 3; mapCtx.stroke();
  // initials
  mapCtx.fillStyle = "#ece3d4";
  mapCtx.font = `${Math.max(10, Math.floor(r * 0.9))}px Georgia`;
  mapCtx.textAlign = "center"; mapCtx.textBaseline = "middle";
  const initials = c.name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  mapCtx.fillText(initials || "?", cx, cy);
  if (c.effects.length) { mapCtx.fillStyle = "#d9a441"; mapCtx.beginPath(); mapCtx.arc(px + span - 6, py + 6, 4, 0, Math.PI * 2); mapCtx.fill(); }
  if (down) { mapCtx.strokeStyle = "#c0392b"; mapCtx.lineWidth = 2; mapCtx.beginPath(); mapCtx.moveTo(cx - r, cy - r); mapCtx.lineTo(cx + r, cy + r); mapCtx.stroke(); }
}

function drawMeasure(a, b, isDrag) {
  const ac = { x: a.x * CELL + CELL / 2, y: a.y * CELL + CELL / 2 };
  const bc = { x: b.x * CELL + CELL / 2, y: b.y * CELL + CELL / 2 };
  mapCtx.strokeStyle = isDrag ? "#4a80b8" : "#d9a441";
  mapCtx.lineWidth = 2; mapCtx.setLineDash([5, 4]);
  mapCtx.beginPath(); mapCtx.moveTo(ac.x, ac.y); mapCtx.lineTo(bc.x, bc.y); mapCtx.stroke();
  mapCtx.setLineDash([]);
  const dist = cellDistance(a, b);
  const label = dist + " ft";
  mapCtx.font = "bold 12px Georgia";
  const w = mapCtx.measureText(label).width + 10;
  mapCtx.fillStyle = "rgba(20,17,15,.9)";
  mapCtx.fillRect(bc.x + 6, bc.y - 10, w, 18);
  mapCtx.fillStyle = "#ece3d4"; mapCtx.textAlign = "left"; mapCtx.textBaseline = "middle";
  mapCtx.fillText(label, bc.x + 11, bc.y - 1);
}
function drawLoS(a, b) {
  const clear = hasLineOfSight(a, b);
  const ac = { x: a.x * CELL + CELL / 2, y: a.y * CELL + CELL / 2 };
  const bc = { x: b.x * CELL + CELL / 2, y: b.y * CELL + CELL / 2 };
  mapCtx.strokeStyle = clear ? "#4c9a5c" : "#c0392b";
  mapCtx.lineWidth = 2.5;
  mapCtx.beginPath(); mapCtx.moveTo(ac.x, ac.y); mapCtx.lineTo(bc.x, bc.y); mapCtx.stroke();
}

/* ============================ cast bar ============================ */
function openCast(casterUid) {
  state.casting = Number(casterUid);
  renderCastBar();
}
function renderCastBar() {
  const bar = $("castbar");
  if (!state.casting) { bar.innerHTML = ""; bar.style.display = "none"; return; }
  const c = find(state.casting);
  if (!c) { state.casting = null; bar.style.display = "none"; return; }
  bar.style.display = "block";
  const spellList = (c.spells && c.spells.length) ? SRD.spells.filter(s => c.spells.includes(s.name)) : SRD.spells;
  const targets = state.combatants.filter(t => t.hp > 0);
  bar.innerHTML = `
    <div class="castrow">
      <b>✨ ${escapeHtml(c.name)} casts</b>
      <select id="castSpell">${spellList.map(s => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)} (${s.level ? "L" + s.level : "cantrip"})</option>`).join("")}</select>
      <span>on</span>
      <select id="castTarget">${targets.map(t => `<option value="${t.uid}"${t.uid === state.selUid ? " selected" : ""}>${escapeHtml(t.name)}</option>`).join("")}</select>
      <button class="btn sm gold" id="castGo">Cast</button>
      <button class="btn sm ghost" id="castCancel">Cancel</button>
      <span class="tiny" id="castDesc"></span>
    </div>`;
  const descEl = $("castDesc");
  const updateDesc = () => { const s = SRD.spells.find(x => x.name === $("castSpell").value); descEl.textContent = s ? `${s.range ? s.range + "ft" : "self"} · ${s.conc ? "concentration · " : ""}${s.duration ? s.duration + " rd · " : ""}${s.dmg ? "🎲 " + (s.dice || s.dmg) + " · " : ""}${s.text}` : ""; };
  $("castSpell").onchange = updateDesc; updateDesc();
  $("castCancel").onclick = () => { state.casting = null; renderCastBar(); };
  $("castGo").onclick = () => castSpell(c.uid, $("castSpell").value, Number($("castTarget").value));
}
function castSpell(casterUid, spellName, targetUid) {
  const caster = find(casterUid), target = find(targetUid);
  const spell = SRD.spells.find(s => s.name === spellName);
  if (!caster || !spell) return;
  if (spell.conc) breakConcentration(caster.uid, true);
  logMsg(`${caster.name} casts ${spell.name}${target && target.uid !== caster.uid ? " on " + target.name : ""}.`);
  // roll the target's saving throw against the caster's spell save DC
  let saved = false;
  const dc = spellSaveDc(caster);
  if (spell.save && target && target.uid !== caster.uid) {
    const r = rollSave(target, spell.save, dc);
    saved = r.success;
    logMsg(`${target.name} ${spell.save.toUpperCase()} save ${r.total} vs DC ${dc} — ${saved ? "success" : "fail"}.`);
  }
  if (spell.applies && target && !saved) {
    applyEffect(target.uid, { name: spell.applies, duration: spell.duration || null, conc: spell.conc, srcUid: caster.uid, save: spell.save });
  }
  if (spell.conc && !spell.applies) {
    // self-sustained conc effect (e.g. Bless with no discrete target token) — mark on caster
    applyEffect(caster.uid, { name: spell.name.toLowerCase(), duration: spell.duration || null, conc: true, srcUid: caster.uid });
  }
  if (spell.conc) caster.concentrating = spell.name;
  if (spell.dmg && target) {
    const rolled = rollDice(spellDmgExpr(spell)); // roll the spell's dice
    logMsg(`🎲 ${spell.name} ${fmtRoll(rolled)} ${spell.type || ""} damage.`);
    const dmg = saved ? Math.floor(rolled.total / 2) : rolled.total; // save-for-half
    damage(target, dmg, spell.type); // damage() already saves+renders
    state.casting = null; renderCastBar(); return;
  }
  state.casting = null;
  save(); renderAll();
}

/* ============================ import browser ============================ */
function renderMonsterList(q = "") {
  const box = $("monsterList");
  const list = SRD.monsters.filter(m => m.name.toLowerCase().includes(q.toLowerCase()) || m.type.includes(q.toLowerCase()));
  const def = m => {
    const p = [];
    if (m.immune && m.immune.length) p.push("imm " + m.immune.join("/"));
    if (m.resist && m.resist.length) p.push("res " + m.resist.join("/"));
    if (m.vuln && m.vuln.length) p.push("vuln " + m.vuln.join("/"));
    return p.length ? `<div class="tiny" style="color:var(--gold-dim)">🛡 ${escapeHtml(p.join(" · "))}</div>` : "";
  };
  box.innerHTML = list.map(m => `
    <div class="srdrow" data-mon="${escapeHtml(m.name)}">
      <div><b>${escapeHtml(m.name)}</b> <span class="tiny">CR ${m.cr} · ${m.type}</span>
        <div class="tiny">AC ${m.ac} · HP ${m.hp} · ${m.atk}×${m.dmgDice || m.dmg} +${m.toHit}${m.legend ? " · 👑" + m.legend : ""}${m.caster ? " · caster" : ""}</div>
        ${def(m)}</div>
      <button class="btn sm gold" data-addmon="${escapeHtml(m.name)}">Add</button>
    </div>`).join("") || `<div class="hint">No monsters match.</div>`;
}
function renderSpellList(q = "") {
  const box = $("spellList");
  const list = SRD.spells.filter(s => s.name.toLowerCase().includes(q.toLowerCase()) || s.school.includes(q.toLowerCase()));
  box.innerHTML = list.map(s => `
    <div class="srdrow">
      <div><b>${escapeHtml(s.name)}</b> <span class="tiny">${s.level ? "L" + s.level : "cantrip"} ${s.school}${s.conc ? " · ✦conc" : ""}</span>
        <div class="tiny">${s.range ? s.range + "ft" : "self"}${s.duration ? " · " + s.duration + "rd" : ""}${s.save ? " · " + s.save + " save" : ""} — ${escapeHtml(s.text)}</div></div>
    </div>`).join("") || `<div class="hint">No spells match.</div>`;
}
function addMonster(name) {
  const m = SRD.monsters.find(x => x.name === name);
  if (!m) return;
  const count = clamp(+$("monCount").value || 1, 1, 12);
  const spells = m.caster ? SRD.spells.filter(s => s.level <= 3).map(s => s.name) : [];
  addCombatant({ ...m, type: "enemy", init: m.dexMod, spells }, count);
}

/* ============================ master render ============================ */
function renderAll(soft) {
  renderRoster(soft);
  renderAnalysis();
  renderAdvice();
  renderLog();
  renderCastBar();
  drawMap();
}

/* ============================ events ============================ */
function wireRoster() {
  const roster = $("roster");
  roster.addEventListener("click", e => {
    const t = e.target, u = t.getAttribute("data-uid");
    if (t.dataset.dmg) damage(find(u), +t.dataset.dmg);
    else if (t.dataset.heal) damage(find(u), -(+t.dataset.heal));
    else if (t.dataset.eff) removeEffect(u, t.dataset.eff);
    else if (t.hasAttribute("data-cast")) openCast(u);
    else if (t.hasAttribute("data-details")) { const n = Number(u); expandedCards.has(n) ? expandedCards.delete(n) : expandedCards.add(n); renderRoster(); }
    else if (t.hasAttribute("data-editc")) startEditCombatant(u);
    else if (t.hasAttribute("data-locate")) { state.selUid = Number(u); renderAll(); }
    else if (t.hasAttribute("data-makeactive")) { const c = find(u); state.activeId = c.uid; state.turnCursor = state.combatants.indexOf(c); c.moveUsed = 0; if (!state.round) state.round = 1; save(); renderAll(); }
    else if (t.hasAttribute("data-remove")) removeCombatant(u);
    else if (t.hasAttribute("data-concpass")) resolveConcSave(find(u), true);
    else if (t.hasAttribute("data-concfail")) resolveConcSave(find(u), false);
  });
  roster.addEventListener("change", e => {
    const t = e.target;
    if (t.hasAttribute("data-addcond") && t.value) { applyEffect(Number(t.getAttribute("data-uid")), { name: t.value, duration: null }); save(); renderAll(); }
  });
  roster.addEventListener("keydown", e => {
    const t = e.target;
    if (t.hasAttribute("data-dmginput") && e.key === "Enter") {
      const raw = t.value.trim(), c = find(t.getAttribute("data-uid"));
      if (c && raw) {
        if (isDice(raw)) { // roll dice notation, e.g. "2d6+3" (prefix "-" to heal)
          const heal = raw.startsWith("-"), r = rollDice(raw.replace(/^-/, ""));
          if (r.total !== 0) { logMsg(`🎲 ${c.name}: ${fmtRoll(r)} ${heal ? "healing" : "damage"}.`); damage(c, heal ? -r.total : r.total); }
        } else { const v = Number(raw); if (!isNaN(v) && v !== 0) damage(c, v); }
      }
      t.value = "";
    }
  });
  roster.addEventListener("blur", e => {
    const t = e.target;
    if (t.dataset.edit === "name") { const c = find(t.getAttribute("data-uid")); if (c) { c.name = t.textContent.trim() || c.name; save(); } }
  }, true);
}

function wireControls() {
  $("btnRoll").onclick = rollInitiative;
  $("btnNext").onclick = nextTurn;
  $("btnReset").onclick = () => { if (confirm("Clear the whole encounter?")) { state = DEFAULT_STATE(); save(); sizeMap(); renderAll(); } };
  $("btnSample").onclick = loadSample;
  $("btnClearWalls").onclick = () => { state.map.walls = []; state.map.difficult = []; save(); drawMap(); };

  initCustomForm();
  $("btnAdd").onclick = () => {
    const cfg = readCustomForm();
    if (state._editUid) {
      const ex = find(state._editUid);
      if (ex) { cfg.spells = ex.spells; cfg.srcId = ex.srcId; updateCombatant(ex.uid, cfg); }
      cancelEditCombatant();
    } else {
      addCombatant(cfg, clamp(+$("fCount").value || 1, 1, 12));
      $("fName").value = ""; $("fName").focus();
    }
  };
  $("btnCancelEdit").onclick = cancelEditCombatant;

  // add/import tabs
  document.querySelectorAll(".tab").forEach(tab => tab.onclick = () => activateTab(tab.dataset.pane));
  $("monSearch").addEventListener("input", e => renderMonsterList(e.target.value));
  $("spellSearch").addEventListener("input", e => renderSpellList(e.target.value));
  $("monsterList").addEventListener("click", e => { if (e.target.dataset.addmon) addMonster(e.target.dataset.addmon); });

  // map mode radios re-draw overlays
  document.querySelectorAll('input[name="mapmode"]').forEach(r => r.onchange = () => {
    measureA = targetA = aimOrigin = aimPoint = null; aimDragging = false;
    $("aimtools").style.display = mapMode() === "aim" ? "flex" : "none";
    if (mapMode() === "aim") updateAimInfo(); else $("mapinfo").textContent = mapHelp();
    drawMap();
  });
  $("mapinfo").textContent = mapHelp();

  // AoE aim controls
  const spellSel = $("aimSpell");
  SRD.spells.filter(s => s.area).forEach(s => {
    const o = document.createElement("option"); o.value = s.name;
    o.textContent = `${s.name} (${s.area.shape} ${s.area.size}ft)`;
    spellSel.appendChild(o);
  });
  const syncSpell = () => {
    const s = SRD.spells.find(x => x.name === spellSel.value);
    if (s && s.area) { $("aimShape").value = s.area.shape; $("aimSize").value = s.area.size; }
    aimOrigin = null; updateAimInfo(); drawMap();
  };
  spellSel.onchange = syncSpell;
  $("aimShape").onchange = () => { $("aimSpell").value = ""; aimOrigin = null; updateAimInfo(); drawMap(); };
  $("aimSize").oninput = () => { $("aimSpell").value = ""; updateAimInfo(); drawMap(); };
  $("btnApplyAoe").onclick = applyAoE;
  $("btnClearAim").onclick = () => { aimOrigin = aimPoint = null; updateAimInfo(); drawMap(); };

  // templates
  const tbox = $("templates");
  const quick = ["Goblin", "Orc", "Ogre", "Skeleton", "Wolf", "Mage"];
  quick.forEach(n => {
    const m = SRD.monsters.find(x => x.name === n);
    const b = document.createElement("span"); b.className = "chip";
    b.textContent = "👹 " + n; b.title = `HP ${m.hp} · AC ${m.ac}`;
    b.onclick = () => addCombatant({ ...m, type: "enemy", init: m.dexMod, spells: m.caster ? SRD.spells.filter(s=>s.level<=3).map(s=>s.name) : [] }, 1);
    tbox.appendChild(b);
  });
  ["Fighter", "Wizard", "Cleric", "Rogue"].forEach(role => {
    const b = document.createElement("span"); b.className = "chip pc";
    b.textContent = "🛡 " + role;
    b.onclick = () => addCombatant(PC_TEMPLATES[role], 1);
    tbox.appendChild(b);
  });
}
/* ============================ custom-combatant form ============================ */
function activateTab(pane) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("on", t.dataset.pane === pane));
  document.querySelectorAll(".tabpane").forEach(p => p.classList.toggle("on", p.id === pane));
}

function buildChipset(id, values) {
  const box = $(id);
  if (!box) return;
  box.innerHTML = values.map(v => `<span class="tchip" data-val="${escapeHtml(v)}">${escapeHtml(v)}</span>`).join("");
  box.addEventListener("click", e => {
    if (e.target.classList.contains("tchip")) e.target.classList.toggle("on");
  });
}
const getChips = group => [...document.querySelectorAll(`.chipset[data-group="${group}"] .tchip.on`)].map(el => el.dataset.val);
function setChips(group, arr) {
  const set = new Set(arr || []);
  document.querySelectorAll(`.chipset[data-group="${group}"] .tchip`).forEach(el => el.classList.toggle("on", set.has(el.dataset.val)));
}

function updateFormMods() {
  ABIL_KEYS.forEach(k => {
    const cap = k[0].toUpperCase() + k.slice(1);
    const input = $("f" + cap), out = $("m" + cap);
    if (input && out) out.textContent = fmtMod(abilMod(+input.value || 10));
  });
}

function initCustomForm() {
  buildChipset("fResist", DAMAGE_TYPES);
  buildChipset("fImmune", DAMAGE_TYPES);
  buildChipset("fVuln", DAMAGE_TYPES);
  buildChipset("fCondImm", CONDITIONS);
  ABIL_KEYS.forEach(k => {
    const input = $("f" + k[0].toUpperCase() + k.slice(1));
    if (input) input.addEventListener("input", updateFormMods);
  });
  updateFormMods();
}

// The damage field accepts a number (average) or dice notation like "2d6+3".
function readDmgField() {
  const raw = $("fDmg").value.trim();
  if (isDice(raw)) return { dmg: Math.round(avgDice(raw)), dmgDice: raw };
  const v = +raw; return { dmg: isNaN(v) ? 4 : v, dmgDice: null };
}
function readCustomForm() {
  const num = (id, d) => { const v = +$(id).value; return isNaN(v) ? d : v; };
  return {
    name: $("fName").value.trim() || "Combatant",
    type: $("fType").value,
    hp: num("fHp", 10), ac: num("fAc", 12), init: num("fInit", 0),
    cr: $("fCr").value.trim(),
    profBonus: num("fProf", 2),
    abilities: { str: num("fStr", 10), dex: num("fDex", 10), con: num("fCon", 10), int: num("fInt", 10), wis: num("fWis", 10), cha: num("fCha", 10) },
    saves: { str: $("sStr").checked, dex: $("sDex").checked, con: $("sCon").checked, int: $("sInt").checked, wis: $("sWis").checked, cha: $("sCha").checked },
    atk: num("fAtk", 1), ...readDmgField(), toHit: num("fToHit", 3),
    legend: num("fLegend", 0),
    spellDc: $("fSpellDc").value.trim() ? num("fSpellDc", null) : null,
    caster: $("fCaster").checked,
    size: num("fSize", 1), speed: num("fSpeed", 30),
    speeds: { fly: num("fFly", 0), swim: num("fSwim", 0), climb: num("fClimb", 0), burrow: num("fBurrow", 0) },
    senses: { darkvision: num("fDark", 0), blindsight: num("fBlind", 0), tremorsense: num("fTremor", 0), truesight: num("fTrue", 0) },
    resist: getChips("resist"), immune: getChips("immune"), vulnerable: getChips("vuln"),
    condImmune: getChips("condImm"),
    notes: $("fNotes").value.trim(),
  };
}

// Populate the form from a combatant (or a defaults object) for editing.
function writeCustomForm(c) {
  const s = statFields(c);
  $("fName").value = s.name;
  $("fType").value = s.type;
  $("fHp").value = s.maxHp; $("fAc").value = s.ac; $("fInit").value = s.initMod;
  $("fCr").value = s.cr; $("fProf").value = s.profBonus;
  ABIL_KEYS.forEach(k => {
    const cap = k[0].toUpperCase() + k.slice(1);
    $("f" + cap).value = s.abilities[k];
    $("s" + cap).checked = !!s.saves[k];
  });
  $("fAtk").value = s.atk; $("fDmg").value = s.dmgDice || s.dmg; $("fToHit").value = s.toHit;
  $("fLegend").value = s.legend;
  $("fSpellDc").value = s.spellDc || "";
  $("fCaster").checked = s.caster;
  $("fSize").value = s.size; $("fSpeed").value = s.speed;
  $("fFly").value = s.speeds.fly; $("fSwim").value = s.speeds.swim; $("fClimb").value = s.speeds.climb; $("fBurrow").value = s.speeds.burrow;
  $("fDark").value = s.senses.darkvision; $("fBlind").value = s.senses.blindsight; $("fTremor").value = s.senses.tremorsense; $("fTrue").value = s.senses.truesight;
  setChips("resist", s.resist); setChips("immune", s.immune); setChips("vuln", s.vulnerable); setChips("condImm", s.condImmune);
  $("fNotes").value = s.notes;
  updateFormMods();
}

function clearCustomForm() {
  writeCustomForm({ name: "", type: "enemy", hp: 10, ac: 13, init: 2, atk: 1, dmg: 5, toHit: 4 });
  $("fName").value = "";
}

function startEditCombatant(u) {
  const c = find(u); if (!c) return;
  state._editUid = c.uid;
  activateTab("paneCustom");
  writeCustomForm(c);
  $("editBanner").style.display = "flex";
  $("editName").textContent = c.name;
  $("btnAdd").textContent = "✔ Save changes";
  $("fCountWrap").style.display = "none";
  $("fType").value = c.type;
  $("paneCustom").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function cancelEditCombatant() {
  state._editUid = null;
  $("editBanner").style.display = "none";
  $("btnAdd").textContent = "＋ Add to Encounter";
  $("fCountWrap").style.display = "";
  clearCustomForm();
}

function mapHelp() {
  return {
    move: "Drag tokens to move — overlay shows how far they can still go this turn (walls block, difficult terrain costs double); the path bends around obstacles and a move that overspends its budget is refused.",
    wall: "Click cells to add/remove walls & cover (blocks movement & line-of-sight).",
    terrain: "Click cells to toggle difficult terrain (costs double movement).",
    measure: "Click two cells to measure distance.",
    target: "Click attacker, then target: shows range, line-of-sight & hit chance.",
    aim: "Pick a spell/shape. Circle/Cube follow the cursor; Cone/Line press-and-drag from the origin. Select the caster's token to check range.",
  }[mapMode()];
}

const PC_TEMPLATES = {
  Fighter: { name: "Fighter", type: "pc", hp: 28, ac: 18, init: 1, atk: 2, dmg: 8, dmgDice: "1d8+3", toHit: 5, size: 1, speed: 30, cr: "1", abil: [16, 13, 15, 10, 12, 8],  save: ["str", "con"] },
  Wizard:  { name: "Wizard",  type: "pc", hp: 18, ac: 12, init: 2, atk: 1, dmg: 11, toHit: 5, size: 1, speed: 30, cr: "1", abil: [8, 14, 13, 16, 12, 10], save: ["int", "wis"], spellDc: 13, caster: true, spells: ["Fire Bolt","Magic Missile","Fireball","Hold Person","Shield","Web"] },
  Cleric:  { name: "Cleric",  type: "pc", hp: 24, ac: 18, init: 0, atk: 1, dmg: 7, toHit: 4, size: 1, speed: 30, cr: "1", abil: [14, 10, 14, 10, 16, 12], save: ["wis", "cha"], spellDc: 13, caster: true, spells: ["Sacred Flame","Healing Word","Cure Wounds","Bless","Spiritual Weapon","Hold Person"] },
  Rogue:   { name: "Rogue",   type: "pc", hp: 21, ac: 14, init: 3, atk: 1, dmg: 12, dmgDice: "1d6+3+2d6", toHit: 5, size: 1, speed: 30, cr: "1", abil: [10, 16, 13, 12, 12, 14], save: ["dex", "int"] },
};

function loadSample() {
  state = DEFAULT_STATE();
  addCombatant(PC_TEMPLATES.Fighter, 1);
  addCombatant(PC_TEMPLATES.Wizard, 1);
  addCombatant(PC_TEMPLATES.Cleric, 1);
  addCombatant(PC_TEMPLATES.Rogue, 1);
  const gob = SRD.monsters.find(m => m.name === "Goblin");
  const mage = SRD.monsters.find(m => m.name === "Mage");
  addCombatant({ ...gob, type: "enemy", init: gob.dexMod }, 4);
  addCombatant({ ...mage, type: "enemy", init: mage.dexMod, spells: ["Fire Bolt","Magic Missile","Fireball","Hold Person","Web"] }, 1);
  // a little cover + a patch of difficult terrain (bog) in the middle
  state.map.walls = ["11,6","11,7","11,8","12,8","12,9","13,9"];
  state.map.difficult = ["14,4","15,4","14,5","15,5","16,5","14,6","15,6","13,5"];
  logMsg("Sample fight loaded: 4 PCs vs 4 goblins + a mage.");
  save(); renderAll();
}

/* ============================ boot ============================ */
function boot() {
  initMap();
  wireRoster();
  wireControls();
  renderMonsterList();
  renderSpellList();
  if (location.hash === "#demo") loadSample();
  renderAll();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
