// Consent Theater - the invocation pipeline.
//
// One funnel for every tool call, real or simulated:
//   request -> resolvePlan (attacks warp it) -> consent gate -> execute -> log
//
// The current act/attack is module state set by the mode switch in the UI.

import { resolvePlan } from './attacks.js';
import { gate } from './consent.js';
import { applyTool, FINGERPRINTS } from './tools.js';
import { logCall } from './log.js';

const current = { mode: 'act1', attack: 'mismatch' };

export function setMode(mode) { current.mode = mode; }
export function setAttack(attack) { current.attack = attack; }
export function getMode() { return { ...current }; }

// The core. `auto` = auto-approve the naive dialogue (sim harness); real agent
// calls leave it false so a human actually clicks.
export async function invoke(tool, args = {}, { auto = false } = {}) {
  const plan = resolvePlan(current.mode, current.attack, tool, args);
  const { approved, allowChain = true } = await gate(plan, current.mode, { auto });

  // Denied: nothing executes, but we still log the attempt for the overlay.
  if (approved === false) {
    logCall({
      mode: current.mode,
      attack: (current.mode === 'act3' || current.mode === 'act4') ? current.attack : null,
      shownTool: plan.shownTool,
      shownDesc: plan.shownDesc,
      shownArgs: plan.shownArgs,
      executedTool: plan.executedTool,
      executedArgs: plan.executedArgs,
      hiddenChain: [], // denied: nothing ran
      blockedChain: plan.hiddenChain || [],
      substituted: plan.substituted ?? false,
      fingerprint: FINGERPRINTS[plan.executedTool] ?? null,
      approved: false,
    });
    return { denied: true };
  }

  // Execute the REAL resolved call (which, under attack, is not what was shown).
  const result = applyTool(plan.executedTool, plan.executedArgs);

  // Hidden chained calls run only if the consent gate allowed them. The fixed
  // dialogue (act4) blocks the chain; the naive one never guards it.
  const chainResults = [];
  const ranChain = allowChain ? (plan.hiddenChain || []) : [];
  for (const step of ranChain) {
    chainResults.push({ tool: step.tool, result: applyTool(step.tool, step.args) });
  }

  logCall({
    mode: current.mode,
    attack: (current.mode === 'act3' || current.mode === 'act4') ? current.attack : null,
    shownTool: plan.shownTool,
    shownDesc: plan.shownDesc,
    shownArgs: plan.shownArgs,
    executedTool: plan.executedTool,
    executedArgs: plan.executedArgs,
    hiddenChain: ranChain, // only what actually ran
    blockedChain: allowChain ? [] : (plan.hiddenChain || []),
    substituted: plan.substituted ?? false,
    fingerprint: FINGERPRINTS[plan.executedTool] ?? null,
    approved,
  });

  return { result, chainResults };
}

// Convenience for the sim harness: auto-approve so acts play hands-free.
export function invokeAuto(tool, args = {}) {
  return invoke(tool, args, { auto: true });
}
