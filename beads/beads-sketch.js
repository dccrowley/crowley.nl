/* ------------------------------------------------------------------
   Bead Chute  —  a deliberately dumb falling-sand toy

   No physics engine. Each column is just a stack. Beads fall straight
   down their own column and land on that column's pile. Lateral rule:
   if a pile gets CFG.toppleGap taller than a neighbour, the top bead
   hops over — re-checked around every change, so one landing can
   ripple sideways into a chain of knock-on toppling.

   On top of that, three alchemy rules:

   · MATCH — three same-coloured beads in a straight line fuse into
     a glass tube that keeps the line's shape: a vertical triple in
     one column becomes a standing capsule, a horizontal triple at
     the same height becomes a lying one. Tubes are inert — too
     heavy to topple, never match.

   · PURPLE — one spawn in CFG.purpleEvery is a purple destroyer.
     It wipes every loose bead beneath it in its column, stopping at
     the first tube (glass shields whatever is below). It never
     joins a pile; purple is reserved for destroyers only.

   · EXPLODE — a purple landing directly on glass detonates that
     whole tube (all three cells, straddling columns if lying): its
     beads are flung into nearby columns as debris and re-fall. A
     lying tube whose ground shifts unevenly also cracks apart.
     Self-balancing: the more glass dominates, the more often purple
     hits glass and recycles it.

   · PURGE — if a pile ever touches the ceiling, the piece gets ten
     more seconds, then the whole artwork falls away through the
     floor and it begins again from nothing.

   Wipes are the only true sink, spawning the only source, so the
   canvas churns forever without clogging or emptying — and the glass
   that survives slowly composes the artwork.

   Motion is stepped on a fixed tick (CFG.tickMs), linearly — not
   eased — between grid cells. That's the "clunky": constant-velocity
   snaps rather than smooth easing, like a mechanism, not a fluid.

   Tuning lives in window.SKETCH_CONFIG — see beads.html.
   ------------------------------------------------------------------ */

const CFG = Object.assign({
  cell:        26,     // grid cell size, px — also sets bead spacing
  maxWidth:    1200,
  maxHeight:   900,    // tall portrait phones can use more than 720
  tickMs:      112,    // ms per simulation step — the trickle speed
  spawnChance: 0.16,   // chance per tick a new bead drops somewhere
  purpleEvery: 20,     // 1 in N spawns is a purple destroyer
  toppleGap:   3,      // height gap that triggers a sideways hop
  purgeDelayMs: 10000, // grace between touching the top and the fall
  squashMs:    150,    // landing "thunk" duration
  growMs:      320,    // tube eruption duration
  tubeLifeMs:  45000,  // mean glass lifespan before it crumbles
  strikeMs:    170,    // purple column-flash duration
  showLanes:   true,
  colors: ['#ec6a4c', '#5772c4', '#f2c230', '#f2ede0', '#4fae8f'],
  purple: '#ea3aa8',   // destroyer magenta — never a normal colour
}, window.SKETCH_CONFIG || {});

let cols, rows, maxStack;

// columns[c].stack — bottom-up array of cells:
//   { kind:'bead', color, landedAt }
//   { kind:'tube', color, id, part:0|1|2, bornAt }   (3 contiguous cells)
// columns[c].falling — in-flight beads: { color, purple, row, prevRow,
//   fromC, birthTick }  (fromC non-null = shatter debris arcing over)
let columns;
let flagged = new Set();      // columns to re-check for toppling this tick
let flaggedNext = new Set();
let activeHops = [];          // in-flight sideways topple hops
let strikes = [];             // purple column flashes: { c, at }
let tickAccum = 0, tickClock = 0, tickN = 0;
let tubeId = 0;
let beadCount = 0, toppleCount = 0, tubeCount = 0, shatterCount = 0, zapCount = 0;
let readout, resizeTimer = null;
let purgeAt = null, purging = false, purgeY = 0, purgeVel = 0;

function setup() {
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  frameRate(60);
  ellipseMode(CENTER);
  readout = document.getElementById('readout');
  rebuildGrid();
}

// The stage can report a stale (pre-layout, effectively zero) size on
// the very first synchronous setup() call, and the canvas is otherwise
// fixed — re-measuring on resize covers both.
function rebuildGrid() {
  const holder = document.getElementById('stage');
  holder.innerHTML = '';

  // Trust ANY real measurement, however small — a real phone reports
  // its true width immediately (390px, 360px, whatever), and treating
  // "small" as "not ready yet" was the bug: it forced a fixed 820px
  // desktop-width layout onto narrow phones, which is what overflowed
  // and looked warped. Only a genuinely unmeasurable stage (exactly 0,
  // e.g. display:none) falls back to a fixed default.
  const rawW = holder.clientWidth  || windowWidth  || 0;
  const rawH = holder.clientHeight || windowHeight || 0;
  const availW = rawW > 0 ? rawW - 44 : 820;
  const availH = rawH > 0 ? rawH - 44 : 540;

  // No forced aspect ratio. The grid just fills whatever shape the
  // device actually is — wide on a desktop window, tall on a portrait
  // phone, however a 3:4 or 4:3 device works out — instead of being
  // tuned to one ratio and looking wrong on every other.
  const w = Math.min(CFG.maxWidth,  Math.max(240, availW));
  const h = Math.min(CFG.maxHeight, Math.max(240, availH));
  cols = Math.max(6, Math.floor(w / CFG.cell));
  rows = Math.max(6, Math.floor(h / CFG.cell));
  maxStack = rows;   // piles may touch the ceiling — that schedules the purge

  const c = createCanvas(cols * CFG.cell, rows * CFG.cell);
  c.parent(holder);

  resetPiles();
  tickN = 0;
  beadCount = 0; toppleCount = 0; tubeCount = 0; shatterCount = 0; zapCount = 0;
}

// The purge ending: everything is wiped for a fresh start. Counters
// carry on across cycles.
function resetPiles() {
  columns = Array.from({ length: cols }, () => ({ stack: [], falling: [] }));
  flagged = new Set();
  flaggedNext = new Set();
  activeHops = [];
  strikes = [];
  tickAccum = 0;
  purging = false;
  purgeAt = null;
  purgeY = 0;
  purgeVel = 0;
}

function windowResized() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(rebuildGrid, 200);
}

/* ---------------- drawing ---------------- */

function draw() {
  background(0);

  if (purging) {
    purgeVel += 0.55;
    purgeY += purgeVel;
    if (purgeY > height + CFG.cell * 3) resetPiles();
  } else {
    // Clamp the backlog so a backgrounded tab resumes live instead
    // of replaying every missed tick in one frame.
    tickAccum = Math.min(tickAccum + deltaTime, CFG.tickMs * 8);
    while (tickAccum >= CFG.tickMs) {
      tickAccum -= CFG.tickMs;
      simTick();
    }
    if (purgeAt !== null && millis() >= purgeAt) {
      purging = true;
      purgeY = 0;
      purgeVel = 0;
      strikes = [];
    }
  }
  const t = constrain(tickAccum / CFG.tickMs, 0, 1);

  if (CFG.showLanes) drawLanes();

  push();
  translate(0, purging ? purgeY : 0);
  for (let c = 0; c < cols; c++) {
    const stack = columns[c].stack;
    for (let i = 0; i < stack.length; i++) {
      const cell = stack[i];
      const r = rows - 1 - i;
      if (cell.kind === 'bead') drawBead(colX(c), rowY(r), cell.color, cell.landedAt, false);
      else if (cell.part === 0 && cell.orient === 'v') drawTubeV(colX(c), r, cell.color, cell.bornAt);
      else if (cell.part === 0) drawTubeH(c, r, cell.color, cell.bornAt);
    }
  }

  for (const hop of activeHops) {
    const x = lerp(colX(hop.fromC), colX(hop.toC), t);
    const y = lerp(rowY(hop.fromRow), rowY(hop.toRow), t);
    drawBead(x, y, hop.color, null, false);
  }

  for (let c = 0; c < cols; c++) {
    for (const f of columns[c].falling) {
      const y = lerp(rowY(f.prevRow), rowY(f.row), t);
      let x = colX(c);
      if (f.fromC !== null && f.fromC !== c) {
        const p = constrain(((tickN - f.birthTick) + t) / 2, 0, 1);
        x = lerp(colX(f.fromC), colX(c), p);
      }
      if (f.purple) drawComet(x, y);
      else drawBead(x, y, f.color, null, false);
    }
  }
  pop();

  drawStrikes();

  if (readout && frameCount % 12 === 0) {
    readout.innerHTML =
      `<b>${beadCount}</b> beads &nbsp;&middot;&nbsp; <b>${tubeCount}</b> tubes &nbsp;&middot;&nbsp; ` +
      `<b>${zapCount}</b> zapped &nbsp;&middot;&nbsp; <b>${toppleCount}</b> knock-ons`;
  }
}

function drawBead(x, y, colr, landedAt, isPurple) {
  let sy = 1;
  if (landedAt !== null) {
    const el = millis() - landedAt;
    if (el < CFG.squashMs) sy = 1 - 0.32 * Math.sin((el / CFG.squashMs) * Math.PI);
  }
  const d = CFG.cell - 6;
  push();
  translate(x, y);
  scale(1, sy);
  if (isPurple) { stroke(255, 210); strokeWeight(1.6); }
  else          { stroke(0, 150);   strokeWeight(1.2); }
  fill(colr);
  ellipse(0, 0, d, d);
  pop();
}

// The destroyer: magenta head with a flickering fire tail streaming
// up its lane, so you see it coming.
function drawComet(x, y) {
  const d = CFG.cell - 6;
  // Opaque fire colours, hottest nearest the head — alpha fades turn
  // to mud over a black background.
  const flames = ['#ffd94a', '#ff9838', '#ff5a3c', '#8e2d63'];
  noStroke();
  for (let k = 4; k >= 1; k--) {
    const wob = sin(millis() * 0.025 + k * 1.7) * 3;
    fill(flames[k - 1]);
    circle(x + wob, y - k * CFG.cell * 0.55, d * (1 - k * 0.15));
  }
  stroke(255, 230);
  strokeWeight(1.8);
  fill(CFG.purple);
  circle(x, y, d + 2);
}

// A standing tube's part-0 cell sits at absolute row rBottom; the
// capsule spans the two cells above it and grows out of the pile.
function drawTubeV(x, rBottom, colr, bornAt) {
  const w = CFG.cell - 7;
  const full = CFG.cell * 3 - 7;
  let g = 1;
  if (bornAt !== null) {
    const el = millis() - bornAt;
    if (el < CFG.growMs) g = 0.35 + 0.65 * (el / CFG.growMs);
  }
  const yBottom = (rBottom + 1) * CFG.cell - 3.5;
  const h = full * g;
  stroke(0, 150);
  strokeWeight(1.2);
  fill(colr);
  rect(x - w / 2, yBottom - h, w, h, w / 2);
}

// A lying tube's part-0 cell is its leftmost; the capsule grows
// outward from its middle column.
function drawTubeH(cLeft, r, colr, bornAt) {
  const h = CFG.cell - 7;
  const full = CFG.cell * 3 - 7;
  let g = 1;
  if (bornAt !== null) {
    const el = millis() - bornAt;
    if (el < CFG.growMs) g = 0.35 + 0.65 * (el / CFG.growMs);
  }
  const w = full * g;
  const cx = colX(cLeft + 1), cy = rowY(r);
  stroke(0, 150);
  strokeWeight(1.2);
  fill(colr);
  rect(cx - w / 2, cy - h / 2, w, h, h / 2);
}

function drawStrikes() {
  const now = millis();
  strikes = strikes.filter(s => now - s.at < CFG.strikeMs);
  noStroke();
  for (const s of strikes) {
    const pc = color(CFG.purple);
    pc.setAlpha(map(now - s.at, 0, CFG.strikeMs, 90, 0));
    fill(pc);
    rect(s.c * CFG.cell, 0, CFG.cell, rows * CFG.cell);
  }
}

function drawLanes() {
  push();
  stroke(255, 9);
  strokeWeight(1);
  for (let c = 0; c <= cols; c++) line(c * CFG.cell, 0, c * CFG.cell, rows * CFG.cell);
  pop();
}

/* ---------------- simulation ---------------- */

function simTick() {
  tickN++;
  tickClock = millis();
  flaggedNext = new Set();

  maybeSpawn();

  for (let c = 0; c < cols; c++) advanceFallers(c);

  activeHops = [];
  for (const c of flagged) {
    const res = tryTopple(c);
    if (!res) continue;
    activeHops.push({ fromC: c, toC: res.toC, color: res.color, fromRow: res.fromRow, toRow: res.toRow });
    flagArea(c);
    flagArea(res.toC);
  }

  convertMatches();
  maintainTubes();

  if (purgeAt === null && columns.some(c => c.stack.length >= rows)) {
    purgeAt = tickClock + CFG.purgeDelayMs;
  }

  flagged = flaggedNext;
}

// A height change can unbalance either side of it, so re-check the
// column itself AND both neighbours next tick — that's what lets a
// topple ripple onward instead of stalling one hop in.
function flagArea(c) {
  flaggedNext.add(c);
  if (c > 0) flaggedNext.add(c - 1);
  if (c < cols - 1) flaggedNext.add(c + 1);
}

function maybeSpawn() {
  if (random() >= CFG.spawnChance) return;
  const candidates = [];
  // Full columns stay eligible — landing at the cap recycles the
  // oldest floor cell, and blocking them would starve the sim of
  // purples once the grid fills, freezing it for good.
  for (let c = 0; c < cols; c++) {
    if (!columns[c].falling.length) candidates.push(c);
  }
  if (!candidates.length) return;
  const c = candidates[Math.floor(random(candidates.length))];
  const purple = random() < 1 / CFG.purpleEvery;
  columns[c].falling.push({
    color: purple ? CFG.purple : randomColor(),
    purple,
    row: 0, prevRow: 0,
    fromC: null,
    birthTick: tickN,
  });
}

// Lowest faller first, and the landing row is recomputed per bead, so
// several debris beads in one column land in order without overlap.
function advanceFallers(c) {
  const col = columns[c];
  if (!col.falling.length) return;
  col.falling.sort((a, b) => b.row - a.row);
  const surviving = [];
  for (const f of col.falling) {
    const landingRow = rows - 1 - col.stack.length;
    f.prevRow = f.row;
    if (f.row < landingRow) f.row++;
    if (f.row >= landingRow) {
      if (f.purple) resolvePurple(c);
      else land(c, f.color);
      flagArea(c);
    } else {
      surviving.push(f);
    }
  }
  col.falling = surviving;
}

function land(c, color) {
  const col = columns[c];
  col.stack.push({ kind: 'bead', color, landedAt: tickClock });
  capDrain(col);
  beadCount++;
}

// Purple never joins a pile. Direct hit on a tube cap shatters that
// tube; anything else wipes the loose beads down to the first tube.
function resolvePurple(c) {
  const col = columns[c];
  const top = col.stack[col.stack.length - 1];
  strikes.push({ c, at: millis() });
  if (top && top.kind === 'tube') {
    explodeTube(top.id);
  } else {
    while (col.stack.length && col.stack[col.stack.length - 1].kind === 'bead') {
      col.stack.pop();
      zapCount++;
    }
  }
}

// Detonation (purple hit, or a lying tube cracking): remove every
// cell of the tube and fling its beads into nearby columns as
// debris that re-falls.
function explodeTube(id) {
  const removed = [];
  for (let c = 0; c < cols; c++) {
    const st = columns[c].stack;
    for (let i = st.length - 1; i >= 0; i--) {
      if (st[i].kind === 'tube' && st[i].id === id) {
        removed.push({ c, r: rows - 1 - i, color: st[i].color });
        st.splice(i, 1);
      }
    }
  }
  if (!removed.length) return;
  shatterCount++;
  for (const seg of removed) {
    flagArea(seg.c);
    const side = random() < 0.5 ? -1 : 1;
    const tc = constrain(seg.c + side * (1 + Math.floor(random(2))), 0, cols - 1);
    const dest = columns[tc];
    const surface = rows - 1 - dest.stack.length;
    const start = Math.min(surface, seg.r) - Math.floor(random(2, 5));
    dest.falling.push({
      color: seg.color,
      purple: false,
      row: start, prevRow: start,
      fromC: seg.c,
      birthTick: tickN,
    });
    flagArea(tc);
  }
}

// Floor recycling swallows glass whole, quietly — no debris.
function swallowTube(id) {
  for (const col of columns) {
    for (let i = col.stack.length - 1; i >= 0; i--) {
      if (col.stack[i].kind === 'tube' && col.stack[i].id === id) col.stack.splice(i, 1);
    }
  }
}

// Glass upkeep. Old tubes crumble when their lifespan runs out —
// standing or lying, even buried at the floor, so no glass is
// immortal. A lying tube is also rigid: if its three cells ever sit
// at different heights (the ground shifted under one end), it
// cracks apart early.
function maintainTubes() {
  const expired = new Set();
  const hRows = new Map();
  for (let c = 0; c < cols; c++) {
    const st = columns[c].stack;
    for (let i = 0; i < st.length; i++) {
      const cell = st[i];
      if (cell.kind !== 'tube') continue;
      if (tickClock > cell.dieAt) expired.add(cell.id);
      if (cell.orient === 'h') {
        if (!hRows.has(cell.id)) hRows.set(cell.id, []);
        hRows.get(cell.id).push(rows - 1 - i);
      }
    }
  }
  for (const [id, rs] of hRows) {
    if (rs.length !== 3 || rs.some(x => x !== rs[0])) expired.add(id);
  }
  for (const id of expired) explodeTube(id);
}

function tryTopple(c) {
  const col = columns[c];
  const h = col.stack.length;
  if (h === 0) return null;
  if (col.stack[h - 1].kind !== 'bead') return null;   // glass doesn't topple

  let best = -1, bestGap = CFG.toppleGap - 1;
  if (c > 0) {
    const gap = h - columns[c - 1].stack.length;
    if (gap > bestGap) { bestGap = gap; best = c - 1; }
  }
  if (c < cols - 1) {
    const gap = h - columns[c + 1].stack.length;
    if (gap > bestGap) { bestGap = gap; best = c + 1; }
  }
  if (best === -1) return null;

  const bead = col.stack.pop();
  const fromRow = rows - h;
  const dest = columns[best];
  const toRow = rows - 1 - dest.stack.length;
  dest.stack.push({ kind: 'bead', color: bead.color, landedAt: tickClock });
  capDrain(dest);
  toppleCount++;

  return { toC: best, color: bead.color, fromRow, toRow };
}

/* Three same-coloured beads in a straight line fuse into glass in
   place, keeping the line's shape. Claimed cells stop one bead
   joining two fuses in the same tick; longer runs fuse one triple
   per tick, which staggers chains into visible steps. */
function beadColorAt(c, r) {
  const cell = columns[c].stack[rows - 1 - r];
  return cell && cell.kind === 'bead' ? cell.color : null;
}

function convertMatches() {
  const claimed = new Set();
  const key = (c, i) => c + ':' + i;

  // vertical — three consecutive bead cells in one column
  for (let c = 0; c < cols; c++) {
    const st = columns[c].stack;
    let run = 1;
    for (let i = 1; i <= st.length; i++) {
      const prev = st[i - 1] && st[i - 1].kind === 'bead' ? st[i - 1].color : null;
      const cur = i < st.length && st[i].kind === 'bead' ? st[i].color : null;
      if (cur && prev && cur === prev) { run++; continue; }
      if (prev && run >= 3) {
        const b = i - run;                 // fuse the run's lowest triple
        const id = ++tubeId;
        const dieAt = tickClock + CFG.tubeLifeMs * random(0.6, 1.6);
        for (let k = 0; k < 3; k++) {
          st[b + k] = { kind: 'tube', orient: 'v', color: prev, id, part: k, bornAt: tickClock, dieAt };
          claimed.add(key(c, b + k));
        }
        tubeCount++;
      }
      run = 1;
    }
  }

  // horizontal — same absolute row across three adjacent columns
  for (let r = rows - 1; r >= 0; r--) {
    const idx = rows - 1 - r;
    let runStart = 0;
    for (let c = 1; c <= cols; c++) {
      const prev = beadColorAt(c - 1, r);
      const cur = c < cols ? beadColorAt(c, r) : null;
      if (cur && prev && cur === prev) continue;
      if (prev && c - runStart >= 3) {
        const a = runStart;
        const keys = [key(a, idx), key(a + 1, idx), key(a + 2, idx)];
        if (!keys.some(x => claimed.has(x))) {
          const id = ++tubeId;
          const dieAt = tickClock + CFG.tubeLifeMs * random(0.6, 1.6);
          for (let k = 0; k < 3; k++) {
            columns[a + k].stack[idx] = { kind: 'tube', orient: 'h', color: prev, id, part: k, bornAt: tickClock, dieAt };
            claimed.add(keys[k]);
          }
          tubeCount++;
        }
      }
      runStart = c;
    }
  }
}

// Overfull columns drain from the floor. If the floor cell is glass,
// the whole tube is swallowed — the canvas slowly eats its oldest
// structures, which is what keeps the artwork churning forever.
function drainBottom(col) {
  const b = col.stack[0];
  if (!b) return;
  if (b.kind === 'bead') { col.stack.shift(); return; }
  swallowTube(b.id);
}

function capDrain(col) {
  while (col.stack.length > maxStack) drainBottom(col);
}

function randomColor() {
  return CFG.colors[Math.floor(random(CFG.colors.length))];
}

function colX(c) { return c * CFG.cell + CFG.cell / 2; }
function rowY(r) { return r * CFG.cell + CFG.cell / 2; }
