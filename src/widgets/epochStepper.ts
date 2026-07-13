// Widget: the epoch stepper — how a committee changes without a ceremony.
//
// Six scenes walk one committee change end to end: the schedule deployed
// early, the idle-chain sprint, the two-engine handoff at the boundary, the
// new committee voting, the custody trail, and the counterfactual sharp edge
// (a validator whose config missed the entry). The reader's takeaway: the
// boundary itself needs nobody — everything deliberate happens ahead of it,
// and everything at it is protocol.
//
// Authored from the repo at writing time: docs/src/consensus/enabling.md
// ("Changing the committee", "Idle chains"), operating.md (the fingerprint
// row), and lib/consensus/core/src/stack.rs (one engine per epoch, muxed
// channels, the boundary re-proposal).

import { frame, button, el, svg } from './dom';
import { CAST } from '../site';

type MemberState = 'voting' | 'observer' | 'future' | 'stuck';

interface Scene {
  title: string;
  epochLabel: string;
  members: Record<string, MemberState>; // name → state (absent = not shown)
  annotation: string; // short mono line under the cards
  narration: string;
}

const T = CAST[0]!.name, B = CAST[1]!.name, Z = CAST[2]!.name, J = CAST[3]!.name, I = CAST[4]!.name;

const SCENES: Scene[] = [
  {
    title: 'a schedule, deployed early',
    epochLabel: 'epoch 41 · committee: T B Z J',
    members: { [T]: 'voting', [B]: 'voting', [Z]: 'voting', [J]: 'voting', [I]: 'future' },
    annotation: 'committees: [ epoch 0 → T,B,Z,J ]  [ epoch 42 → T,B,Z,I ]   ← the append',
    narration:
      `Reconfiguration is an append to the committee schedule: a new entry with an activation epoch comfortably in the future. Every operator deploys it ahead of time — one rolling restart each, and the committee rides through each restart as one tolerated fault. ${I} is already in everyone's address book (future entries count), following the chain. When every node's chain fingerprint matches again, the rollout is done — and nothing has changed yet.`,
  },
  {
    title: 'if the chain is idle: the sprint',
    epochLabel: 'epoch 41 → 42 · blocks at full cadence',
    members: { [T]: 'voting', [B]: 'voting', [Z]: 'voting', [J]: 'voting', [I]: 'future' },
    annotation: 'idle policy suspended while a schedule entry is pending — empty blocks, full speed',
    narration:
      'Epochs are height-driven, and a scheduled rotation must not wait for traffic. So while an entry is pending on an idle chain, leaders stop passing their turns and seal empty blocks at full cadence — the sprint — until the boundary. This bounds committee-change latency on a quiet chain by epoch length × block time, and it is one of the sizing inputs for epoch length. The sprint stops at the boundary.',
  },
  {
    title: 'the boundary: two engines, one handoff',
    epochLabel: 'epoch 41 ‖ 42 · engines overlap',
    members: { [T]: 'voting', [B]: 'voting', [Z]: 'voting', [J]: 'voting', [I]: 'future' },
    annotation: 'engine(41) retiring · engine(42) starting · channels multiplexed by epoch id',
    narration:
      'The chain crosses the boundary height. The new epoch\'s engine starts alongside the old one — their traffic is multiplexed by epoch id, so they never see each other\'s messages — and its first act is to re-propose the old committee\'s final block, so the new committee begins by re-certifying exactly where the old one stopped. The old engine retires once its tail is finalized. Nobody coordinates anything here: everything deliberate already happened in scene one.',
  },
  {
    title: 'epoch 42: the new committee',
    epochLabel: 'epoch 42 · committee: T B Z I',
    members: { [T]: 'voting', [B]: 'voting', [Z]: 'voting', [J]: 'observer', [I]: 'voting' },
    annotation: `${J}: no engine for epochs he isn't scheduled into — still verifying certificates, still serving RPC`,
    narration:
      `${I} votes from her first scheduled view. ${J} needs to do nothing at the boundary: his node simply builds no consensus engine for epochs it is not scheduled into, and keeps following the chain as an observer — verifying every finality certificate, serving RPC from its growing history. To make that deliberate, restart him as role = observer (entry moved to the admission list); or repoint the machine as an external node at leisure.`,
  },
  {
    title: 'the custody trail',
    epochLabel: 'epoch 42 · recorded forever',
    members: { [T]: 'voting', [B]: 'voting', [Z]: 'voting', [J]: 'observer', [I]: 'voting' },
    annotation: 'finality store: EpochTransition { epoch 42, committee T,B,Z,I, from block #92400 }',
    narration:
      'As each node observes consensus enter the new epoch, it records the transition — which committee held it, from which block — in its own finality store, beside the certificates. The chain\'s committee history is reconstructible from durable data alone, independent of what any config file says today. (The same custody trail is where the on-chain validator registry records its derivations, once a chain moves committee agreement into chain state — the enabling docs map that whole option space.)',
  },
  {
    title: 'the counterfactual: a missed memo',
    epochLabel: 'epoch 42 · one validator stuck in 41',
    members: { [T]: 'voting', [B]: 'stuck', [Z]: 'voting', [J]: 'observer', [I]: 'voting' },
    annotation: 'fingerprint drift alarm — one node disagrees on a committee-uniform fact',
    narration:
      `Rewind: suppose ${B}'s config had missed the entry. He crosses the boundary on the old committee, cannot verify the real committee's certificates, falls behind, and bans the peers he no longer understands — disrupting nobody but himself, while the committee (${T}, ${Z}, ${I} — three of four) rides through him as one tolerated fault. The fingerprint drift alarm exists to catch exactly this before the boundary. The remedy is a rebuild, not an in-place restart: vote journals index signers by committee position, so the engine refuses journals recorded under the wrong committee. Fresh consensus directory, re-bootstrap from the finality floor — chain data stays.`,
  },
];

const STATE_STYLE: Record<MemberState, { label: string; border: string; opacity: string }> = {
  voting: { label: 'voting', border: '', opacity: '1' },
  observer: { label: 'observer', border: '#8b949e', opacity: '0.75' },
  future: { label: 'future member', border: '#484f58', opacity: '0.5' },
  stuck: { label: 'stuck in epoch 41', border: 'var(--danger)', opacity: '0.85' },
};

export function initEpochStepper(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'epoch_boundary — a committee changes shape');

  let at = 0;

  const header = el('div', { style: 'padding: 0.7rem 1rem 0; display: flex; justify-content: space-between; align-items: baseline; gap: 0.6rem; flex-wrap: wrap' });
  const ribbonBox = el('div', { style: 'padding: 0.3rem 0.4rem 0' });
  const cards = el('div', { class: 'puzzle-row' });
  const annotation = el('div', { style: 'padding: 0 1rem 0.5rem; font-family: var(--mono); font-size: 0.72rem; color: #8b949e; overflow-wrap: anywhere' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(header, ribbonBox, cards, annotation, panel);

  // ---- the epoch ribbon: the boundary, drawn ------------------------------
  // One horizontal band per epoch, block ticks along the bottom (the sprint
  // is visible as tick density), engine bars above (the handoff is visible
  // as overlap), and per-scene stamps: the custody record, the stuck node.
  const BX = 244; // the boundary
  function drawRibbon(): void {
    const kids: SVGElement[] = [];
    const mono = 'var(--mono)';
    const active42 = at >= 3; // epoch 42's committee is live from scene 4 on

    // epoch bands
    kids.push(svg('rect', { x: 28, y: 36, width: BX - 28, height: 20, rx: 4, fill: 'transparent', stroke: '#484f58' }));
    kids.push(svg('rect', {
      x: BX, y: 36, width: 204, height: 20, rx: 4, fill: 'transparent',
      stroke: active42 ? 'var(--accent)' : '#484f58', 'stroke-dasharray': active42 ? undefined : '4 3',
      opacity: active42 || at >= 1 ? 1 : 0.7,
    }));
    kids.push(svg('text', { x: 136, y: 50, 'text-anchor': 'middle', fill: at >= 3 ? '#8b949e' : 'var(--text, #e6edf3)', 'font-size': 10, 'font-family': mono }, `epoch 41 · ${T[0]} ${B[0]} ${Z[0]} ${J[0]}`));
    kids.push(svg('text', { x: 346, y: 50, 'text-anchor': 'middle', fill: active42 ? 'var(--text, #e6edf3)' : '#8b949e', 'font-size': 10, 'font-family': mono }, `epoch 42 · ${T[0]} ${B[0]} ${Z[0]} ${I[0]}${active42 ? '' : ' (scheduled)'}`));

    // the boundary line — label on the 41 side, where the top strip is
    // always empty (the 42 side hosts engine(42)'s label in scene 3)
    kids.push(svg('line', { x1: BX, y1: 10, x2: BX, y2: 62, stroke: 'var(--accent)', 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
    kids.push(svg('text', { x: BX - 6, y: 9, 'text-anchor': 'end', fill: '#8b949e', 'font-size': 8.5, 'font-family': mono }, 'boundary · height-driven'));

    // block ticks: the sprint is a change of density, nothing else
    const tick = (x: number, color = '#8b949e') =>
      svg('line', { x1: x, y1: 60, x2: x, y2: 66, stroke: color, 'stroke-width': 1.2 });
    if (at === 0) {
      for (let x = 40; x < 160; x += 30) kids.push(tick(x));
    } else if (at === 1) {
      for (let x = 40; x < 130; x += 30) kids.push(tick(x));
      for (let x = 148; x < BX - 2; x += 9) kids.push(tick(x, 'var(--gold)'));
      kids.push(svg('text', { x: 190, y: 76, 'text-anchor': 'middle', fill: 'var(--gold)', 'font-size': 8.5, 'font-family': mono }, 'the sprint: empty blocks, full cadence'));
    } else {
      for (let x = 40; x < 130; x += 30) kids.push(tick(x));
      for (let x = 148; x < BX - 2; x += 9) kids.push(tick(x));
    }
    if (at === 2) {
      kids.push(tick(BX + 5, 'var(--accent)'));
      kids.push(svg('text', { x: BX + 10, y: 76, fill: '#8b949e', 'font-size': 8.5, 'font-family': mono }, '↑ first act: re-propose 41\'s final block'));
    } else if (at >= 3) {
      for (let x = BX + 5; x < 440; x += 22) kids.push(tick(x));
    }

    // engine bars: the handoff is an overlap, not a hole
    const bar = (x: number, w: number, y: number, color: string, dashed = false) =>
      svg('rect', { x, y, width: w, height: 6, rx: 3, fill: 'transparent', stroke: color, 'stroke-width': 1.2, 'stroke-dasharray': dashed ? '3 2' : undefined });
    if (at <= 2) {
      kids.push(bar(28, at === 2 ? BX - 28 + 34 : BX - 28, 24, at === 2 ? '#8b949e' : 'var(--accent)'));
      kids.push(svg('text', { x: 32, y: 21, fill: at === 2 ? '#8b949e' : 'var(--accent)', 'font-size': 8.5, 'font-family': mono }, `engine(41)${at === 2 ? ' — retiring' : ''}`));
    }
    if (at === 2) {
      kids.push(bar(BX, 204, 14, 'var(--accent)'));
      kids.push(svg('text', { x: BX + 6, y: 10, fill: 'var(--accent)', 'font-size': 8.5, 'font-family': mono }, 'engine(42) — starting'));
      kids.push(svg('text', { x: 448, y: 10, 'text-anchor': 'end', fill: '#8b949e', 'font-size': 8.5, 'font-family': mono }, 'muxed by epoch id'));
    } else if (at >= 3) {
      kids.push(bar(BX, 204, 24, 'var(--accent)'));
      kids.push(svg('text', { x: BX + 6, y: 21, fill: 'var(--accent)', 'font-size': 8.5, 'font-family': mono }, 'engine(42)'));
    }

    // per-scene stamps under the band
    if (at === 4) {
      kids.push(svg('text', { x: BX, y: 76, 'text-anchor': 'middle', fill: 'var(--gold)', 'font-size': 9, 'font-family': mono }, '⚑ EpochTransition recorded — durable, on every node'));
    }
    if (at === 5) {
      kids.push(svg('circle', { cx: BX + 14, cy: 63, r: 6, fill: 'transparent', stroke: 'var(--danger)', 'stroke-width': 1.2 }));
      kids.push(svg('text', { x: BX + 14, y: 66, 'text-anchor': 'middle', fill: 'var(--danger)', 'font-size': 8, 'font-family': mono }, B[0] ?? 'B'));
      kids.push(svg('text', { x: BX + 26, y: 76, fill: 'var(--danger)', 'font-size': 8.5, 'font-family': mono }, `${B}: still on 41's committee`));
    }

    ribbonBox.replaceChildren(svg('svg', {
      viewBox: '0 0 470 84',
      role: 'img',
      'aria-label': 'Epoch ribbon: epochs 41 and 42 as bands with block ticks, the boundary line between them, and engine bars overlapping at the handoff.',
      style: 'width: 100%; height: auto; display: block',
    }, ...kids));
  }

  function draw(): void {
    const s = SCENES[at]!;
    drawRibbon();
    header.replaceChildren(
      el('span', { style: 'font-weight: 600; font-size: 0.9rem' }, `scene ${at + 1}/${SCENES.length} — ${s.title}`),
      el('span', { style: 'font-family: var(--mono); font-size: 0.75rem; color: var(--accent)' }, s.epochLabel),
    );
    cards.replaceChildren(
      ...CAST.map((m) => {
        const state = s.members[m.name];
        if (!state) return el('span');
        const st = STATE_STYLE[state];
        return el('div', {
          class: `puzzle-validator${state === 'stuck' ? ' byz' : ''}`,
          style: `opacity: ${st.opacity};${st.border && state !== 'stuck' ? ` border-color: ${st.border};` : ''}`,
        },
          el('div', { class: 'vname', style: `color: ${m.color}` }, m.name),
          el('div', { class: 'vrole' }, st.label),
          el('div', { style: 'font-size: 1rem' },
            state === 'voting' ? '🗳' : state === 'observer' ? '👁' : state === 'future' ? '⏳' : '⛔'),
        );
      }),
    );
    annotation.textContent = s.annotation;
    panel.textContent = s.narration;
    backBtn.disabled = at === 0;
    nextBtn.disabled = at === SCENES.length - 1;
  }

  const backBtn = button('◀ back', () => { at = Math.max(0, at - 1); draw(); });
  const nextBtn = button('▶ next scene', () => { at = Math.min(SCENES.length - 1, at + 1); draw(); }, 'primary');
  controls.append(backBtn, nextBtn, button('↺ reset', () => { at = 0; draw(); }));

  note.append(
    el('span', {},
      'The boundary needs nobody: ', el('strong', {}, 'everything deliberate happens before it, everything at it is protocol'),
      '. Committees change like anything else here — by append, ahead of time, with the arithmetic covering the stragglers.'),
  );

  // devtools/test handle
  (host as HTMLElement & { epochStepper?: unknown }).epochStepper = {
    go: (i: number) => { at = Math.max(0, Math.min(SCENES.length - 1, i)); draw(); },
    at: () => at,
    panel: () => panel.textContent,
    scenes: () => SCENES.length,
  };

  draw();
}
