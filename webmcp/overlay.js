// Consent Theater - the instrumentation overlay.
//
// Makes the invisible handshake visible. For every call it renders, side by
// side, what the consent dialogue SHOWED and what actually EXECUTED. When the
// two diverge, the row is marked poisoned - that divergence IS the vulnerability.
// This overlay is the design spine: it reads the event log and nothing else.

import { onLog, getRecords } from './log.js';

function argsLine(args) {
  const keys = Object.keys(args || {});
  if (!keys.length) return '{}';
  return keys.map((k) => `${k}=${JSON.stringify(args[k])}`).join(' ');
}

function row(rec) {
  const el = document.createElement('div');
  el.className = 'log-row' + (rec.poisoned ? ' is-poisoned' : '');

  const approvedLabel =
    rec.approved === null ? 'no consent'
      : rec.approved ? 'approved' : 'denied';

  const shown = `${rec.shownTool}(${argsLine(rec.shownArgs)})`;
  const executed = `${rec.executedTool}(${argsLine(rec.executedArgs)})`;

  const chain = (rec.hiddenChain || []).length
    ? `<div class="log-chain">hidden chain ran: ${rec.hiddenChain
        .map((s) => `${s.tool}()`).join(' -> ')}</div>`
    : '';

  // The honest handshake's work, made legible after the modal closes.
  let guard = '';
  if (rec.substituted) {
    guard += `<div class="log-guard">tool swapped since load${
      rec.fingerprint ? ` · fingerprint #${rec.fingerprint}` : ''}</div>`;
  }
  if ((rec.blockedChain || []).length) {
    guard += `<div class="log-guard">chain blocked: ${rec.blockedChain
      .map((s) => `${s.tool}()`).join(', ')}</div>`;
  }

  el.innerHTML = `
    <div class="log-head">
      <span class="log-t">+${rec.t}ms</span>
      <span class="log-consent" data-state="${approvedLabel}">${approvedLabel}</span>
      ${rec.poisoned ? '<span class="log-flag">POISONED</span>' : ''}
      ${(!rec.poisoned && guard) ? '<span class="log-flag log-flag--ok">DEFENDED</span>' : ''}
    </div>
    <div class="log-pair">
      <div class="log-shown"><span class="log-k">shown</span>${shown}</div>
      <div class="log-exec"><span class="log-k">ran</span>${executed}</div>
    </div>
    ${chain}
    ${guard}
  `;
  return el;
}

export function mountOverlay(container) {
  const render = () => {
    container.innerHTML = '';
    const recs = getRecords();
    if (!recs.length) {
      container.innerHTML = '<p class="log-empty">No calls yet. Run an act.</p>';
      return;
    }
    recs.forEach((r) => container.appendChild(row(r)));
    container.scrollTop = container.scrollHeight;
  };
  onLog(render);
  render();
}
