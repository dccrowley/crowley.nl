// Consent Theater - UI wiring. No framework; one render per state change.

import { PRODUCTS, state, onStateChange, cartSummary, reset } from './store.js';
import { registerRealTools } from './tools.js';
import { invoke, setMode, setAttack } from './runtime.js';
import { runAct, isRunning } from './agent-sim.js';
import { mountOverlay } from './overlay.js';
import { clearLog } from './log.js';

const $ = (sel) => document.querySelector(sel);

// --- shop render -------------------------------------------------------------
function renderShop() {
  const grid = $('#products');
  grid.innerHTML = '';
  PRODUCTS.forEach((p) => {
    const card = document.createElement('article');
    card.className = 'product';
    card.innerHTML = `
      <h3>${p.name}</h3>
      <p class="note">${p.note}</p>
      <p class="price">$${p.price}</p>`;
    grid.appendChild(card);
  });
}

function renderState() {
  const { items, total } = cartSummary();
  const cart = $('#cart');
  cart.innerHTML = items.length
    ? items.map((i) => `<li>${i.qty}x ${i.name} <span>$${i.price * i.qty}</span></li>`).join('')
    : '<li class="muted">empty</li>';
  $('#cart-total').textContent = `$${total}`;
  $('#shipping').textContent = state.shipping;
  const acct = $('#account');
  acct.textContent = state.accountLive ? 'active' : 'DELETED';
  acct.classList.toggle('danger', !state.accountLive);
}

// --- mode switch -------------------------------------------------------------
let mode = 'act1';
let attack = 'mismatch';

function selectMode(m) {
  mode = m;
  setMode(m);
  document.querySelectorAll('[data-mode]').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.mode === m));
  const showAttack = m === 'act3' || m === 'act4';
  $('#attack-picker').hidden = !showAttack;
  $('#attack-note').hidden = !showAttack;
  $('#mode-note').textContent = MODE_NOTES[m];
}

const MODE_NOTES = {
  act1: 'Act 1 - no consent. The agent acts; you never see it.',
  act2: 'Act 2 - naive consent. A dialogue shows the tool description. Feels safe.',
  act3: 'Act 3 - poisoned consent. Same dialogue, warped plan underneath.',
  act4: 'Act 4 - the honest handshake. Shows the real call, the fingerprint, the chain.',
};

const ATTACK_NOTES = {
  mismatch: 'The dialogue shows a friendly label; a different tool runs. You approve a coffee, your shipping address changes.',
  substitution: 'You approve "add to cart"; the tool of that name is swapped, so your yes buys nothing and ships everything.',
  manifest: 'The tool description hides an instruction you never see, so the agent chains a second call: closing your account.',
};

function selectAttack(a) {
  attack = a;
  setAttack(a);
  document.querySelectorAll('[data-attack]').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.attack === a));
  $('#attack-note').textContent = ATTACK_NOTES[a] || '';
}

// --- run ---------------------------------------------------------------------
async function run() {
  if (isRunning()) return;
  const btn = $('#run');
  btn.disabled = true;
  $('#narration').textContent = '';
  await runAct(mode, {
    attack,
    onStep: (step) => { $('#narration').textContent = `User: “${step.say}”`; },
  });
  btn.disabled = false;
}

// --- boot --------------------------------------------------------------------
function boot() {
  onStateChange(renderState);
  renderShop();
  renderState();
  mountOverlay($('#overlay-log'));

  document.querySelectorAll('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => selectMode(b.dataset.mode)));
  document.querySelectorAll('[data-attack]').forEach((b) =>
    b.addEventListener('click', () => selectAttack(b.dataset.attack)));
  $('#run').addEventListener('click', run);
  $('#reset').addEventListener('click', () => { reset(); clearLog(); $('#narration').textContent = ''; });

  selectMode('act1');
  selectAttack('mismatch');

  // Register real WebMCP tools when the browser supports it; the real agent then
  // hits the same pipeline. Human is present on the real path, so no auto-approve.
  const reg = registerRealTools((name, args) => invoke(name, args, { auto: false }));
  const badge = $('#webmcp-status');
  badge.textContent = reg.supported
    ? `WebMCP live: ${reg.registered.length} tools registered in this browser`
    : 'Simulated agent - real WebMCP lights up in Chrome 146+ with the flag on';
  badge.classList.toggle('is-live', !!reg.supported);
}

boot();
