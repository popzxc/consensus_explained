// Widget: the registry, derived — how a chain reads its own state to decide
// who its committee is, and the three rollout modes.
//
// Teaching goal (no offense content — this documents benign mechanics only):
//   (1) a committee derived from consensus-finalized local state is identical
//       on every honest node by construction — that equality is what lets one
//       governance action replace N coordinated config deploys;
//   (2) the derivation happens a lookahead ahead of when the committee matters;
//   (3) the staged rollout schedule → shadow → contract, and the safety
//       direction of a broken registry: rotation pauses, the chain never does.
//
// Authored from docs/src/consensus/enabling.md ("The on-chain validator
// registry"), lib/consensus/core/src/registry.rs (carried-forward outcomes),
// and lib/status/src/consensus.rs (the /status registry fields), verified at
// writing time. The exact mode strings and outcomes live in config + /status;
// this teaches the option space.

import { frame, button, el } from './dom';
import { CAST } from '../site';

type Mode = 'schedule' | 'shadow' | 'contract';

const T = CAST[0]!, B = CAST[1]!, Z = CAST[2]!, J = CAST[3]!, I = CAST[4]!;
const LOOKAHEAD = 2; // committee for epoch T is decided at the end of epoch T−2
const ROTATION_EPOCH = 6; // Irene replaces Justinian here
const LAST_EPOCH = 8;

// Committee in effect at an epoch, per the (config == registry) mirrored schedule.
function committeeAt(epoch: number): typeof CAST {
  return epoch >= ROTATION_EPOCH ? [T, B, Z, I] : [T, B, Z, J];
}

// A short, deterministic "hash" of a committee — enough to show that every
// node computes the *same* value, and that it changes when the set changes.
function committeeHash(members: typeof CAST): string {
  const key = members.map((m) => m.name).join('|');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, '0').slice(0, 6);
}

export function initRegistryModes(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'registry — the chain reads its own state');

  let mode: Mode = 'shadow';
  let epoch = ROTATION_EPOCH; // start on the interesting boundary
  let broken = false; // a malformed/stale registry entry

  const modeRow = el('div', { style: 'padding: 0.7rem 1rem 0.3rem; display: flex; gap: 0.35rem; flex-wrap: wrap; align-items: baseline' });
  const strip = el('div', { style: 'padding: 0 1rem 0.4rem; display: flex; gap: 0.25rem; flex-wrap: wrap' });
  const readout = el('div', { class: 'readout', style: 'line-height: 1.55' });
  const nodes = el('div', { style: 'padding: 0 1rem 0.6rem; display: flex; gap: 0.5rem; flex-wrap: wrap' });
  stage.append(modeRow, strip, readout, nodes);

  const modeBtns: Record<Mode, HTMLButtonElement> = {
    schedule: button('schedule', () => { mode = 'schedule'; draw(); }),
    shadow: button('shadow', () => { mode = 'shadow'; draw(); }),
    contract: button('contract', () => { mode = 'contract'; draw(); }),
  };

  function draw(): void {
    // registry only participates outside `schedule` mode
    const registryLive = mode !== 'schedule';
    // whether the registry-derived committee is usable this epoch
    const refused = broken && registryLive;

    modeRow.replaceChildren(
      el('span', { style: 'font-family: var(--mono); font-size: 0.75rem; color: #8b949e; margin-right: 0.3rem' }, 'registry_mode:'),
      modeBtns.schedule, modeBtns.shadow, modeBtns.contract,
    );
    (Object.keys(modeBtns) as Mode[]).forEach((m) => { modeBtns[m].className = mode === m ? 'primary' : ''; });

    // epoch strip
    strip.replaceChildren(
      el('span', { style: 'font-family: var(--mono); font-size: 0.72rem; color: #8b949e; align-self: center; margin-right: 0.2rem' }, 'epoch'),
      ...Array.from({ length: LAST_EPOCH + 1 }, (_, e) => {
        const active = e === epoch;
        const rotated = e >= ROTATION_EPOCH;
        const b = el('button', {
          type: 'button',
          style: [
            'font-family: var(--mono); font-size: 0.72rem; width: 2rem; padding: 0.2rem 0;',
            `border: 1px solid ${active ? 'var(--accent)' : 'var(--border, #30363d)'}; border-radius: 5px;`,
            `background: ${active ? 'var(--panel-2, #1c2129)' : 'transparent'}; cursor: pointer;`,
            `color: ${active ? 'var(--accent)' : rotated ? I.color : '#8b949e'};`,
          ].join(' '),
        }, String(e));
        b.addEventListener('click', () => { epoch = e; draw(); });
        return b;
      }),
    );

    const active = committeeAt(epoch);
    const decidedAt = epoch - LOOKAHEAD;
    // In a refusal, the registry-governed path carries the *previous* committee
    // forward; config-governed paths are unaffected.
    const carried = committeeAt(Math.max(0, ROTATION_EPOCH - 1));
    const governedByRegistry = mode === 'contract';
    const effective = refused && governedByRegistry ? carried : active;

    const source = mode === 'schedule'
      ? 'operator config (the registry is ignored in this mode)'
      : mode === 'shadow'
        ? 'operator config — the registry is derived alongside and compared, but does not govern yet'
        : 'the registry, read from finalized chain state';

    const rows: (HTMLElement | string)[] = [
      el('div', { style: 'margin-bottom: 0.3rem' },
        el('strong', {}, `epoch ${epoch}: committee `),
        ...effective.flatMap((m, i) => [
          el('span', { style: `color: ${m.color}; font-weight: 600` }, m.name),
          i < effective.length - 1 ? el('span', { style: 'color: #8b949e' }, ' · ') : el('span'),
        ]),
      ),
      el('div', { style: 'font-family: var(--mono); font-size: 0.72rem; color: #8b949e; margin-bottom: 0.3rem' },
        `decided from state at the end of epoch ${decidedAt < 0 ? '—' : decidedAt} · ${LOOKAHEAD} epochs of lookahead · source: ${source}`),
    ];

    if (mode === 'shadow') {
      if (refused) {
        rows.push(el('div', { style: 'color: var(--gold)' },
          '⚠ REGISTRY DRIFT — the registry entry is malformed, so the derivation refused and would carry the previous committee forward. Config still governs, so the chain is untouched; this is exactly the evidence shadow mode exists to surface before anyone flips to contract.'));
      } else {
        rows.push(el('div', { style: 'color: var(--ok)' },
          '✓ derived committee matches config — the zero-drift evidence you collect before trusting the registry to govern.'));
      }
    } else if (mode === 'contract' && refused) {
      rows.push(el('div', { style: 'color: var(--gold)' },
        '⚠ derivation refused (malformed entry): the previous committee is carried forward and the drift alarms — rotation pauses here, but the chain keeps finalizing. A broken registry is never a broken chain.'));
    }
    readout.replaceChildren(...rows);

    // three nodes, each deriving independently — identical by construction
    const shownHash = committeeHash(effective);
    nodes.replaceChildren(
      el('span', { style: 'font-family: var(--mono); font-size: 0.72rem; color: #8b949e; align-self: center' },
        registryLive ? 'each node derives independently:' : 'committee (from config):'),
      ...['node A', 'node B', 'node C'].map((n) =>
        el('div', { style: 'border: 1px solid var(--border, #30363d); border-radius: 6px; padding: 0.3rem 0.6rem; font-family: var(--mono); font-size: 0.72rem' },
          el('span', { style: 'color: #8b949e' }, `${n} → `),
          el('span', { style: 'color: var(--ok)' }, shownHash))),
      registryLive
        ? el('span', { style: 'font-family: var(--mono); font-size: 0.72rem; color: var(--ok); align-self: center' }, '— identical')
        : el('span'),
    );

    brokenBtn.textContent = broken ? '✓ registry entry healthy' : '⚠ malformed registry entry';
    brokenBtn.className = broken ? 'danger' : '';
    brokenBtn.disabled = !registryLive;
  }

  const brokenBtn = button('⚠ malformed registry entry', () => { broken = !broken; draw(); });
  controls.append(
    brokenBtn,
    button('↺ reset', () => { mode = 'shadow'; epoch = ROTATION_EPOCH; broken = false; draw(); }),
  );

  note.append(
    el('span', {},
      'A committee derived from finalized state is ', el('strong', {}, 'bit-identical on every honest node'),
      ' — that is what lets one governance transaction replace a committee-wide config deploy. And a broken registry only ever pauses rotation, never the chain.'),
  );

  // devtools/test handle
  (host as HTMLElement & { registryModes?: unknown }).registryModes = {
    set: (m: Mode, e: number, b: boolean) => { mode = m; epoch = e; broken = b; draw(); },
    readout: () => readout.textContent,
    nodesText: () => nodes.textContent,
  };

  draw();
}
