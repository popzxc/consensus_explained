// Widget: fork day, step by step — the disaster hardfork as a control room.
//
// Two lanes: the L2 chain on top (blocks, finality checkmarks, the poisoned
// suffix), L1 settlement below (batches: commit → prove → execute), the
// committee across the top with Theodora's node doubling as the settler —
// the same shape as the consensus devnet. Ten steps walk one class-four
// incident end to end: healthy loop → a bug finalizes unanimously → proving
// chokes → pick the anchor → stop the world, settler first → L1 revert →
// truncate + tombstone → hash cross-check → new era config + patched binary
// → restart, settler last, settlement heals.
//
// The numbers are chosen so the concepts visibly decouple: the poison sits at
// block 15, mid-suffix, so the right anchor (14) is *above* the L1-executed
// floor (12) — floor and anchor are different machinery — and blocks 13–14
// survive the fork while their batch (8) does not: batches are packaging,
// blocks are history.
//
// The break-it: three machine refusals (the L1-executed floor, the era
// acknowledgment, the settler backstop) plus one judgment call no tool can
// make (where the poison is — cutting on it, or deeper than it, only draws a
// warning). Every refusal text is a paraphrase of the real guard's error,
// verified at writing time against node/bin/src/{truncate.rs,consensus.rs,
// lib.rs} and docs/src/consensus/disaster.md. The "skip the revert" trap
// deliberately lets you walk on — the backstop catches it three steps later,
// exactly where production would.

import { frame, button, el, svg } from './dom';
import { CAST } from '../site';

const FLOOR = 12; // last block of the last batch executed on L1
const TIP = 16; // where the chain freezes
const POISON = 15; // the deviant block
const ANCHOR = 14; // the right N: above the floor, directly below the poison
const HASH = '0x3f…a2'; // display hash at the anchor

const T = CAST[0]!, B = CAST[1]!, Z = CAST[2]!, J = CAST[3]!;

interface Step {
  title: string;
  phase: string; // mono label, top right
  narration: string;
}

const STEPS: Step[] = [
  {
    title: 'the healthy loop',
    phase: 'steady state',
    narration:
      `The whole machine, end to end. Top lane: the committee finalizes blocks — a green check is a finality certificate in every node's store. Bottom lane: the settler (${T.name}'s node, like validator-0 on the devnet) cuts finalized blocks into batches; L1 has executed batch 7, which makes block 12 the L1-executed floor — the dashed line. Block 13 is finalized but not yet settled: normal, settlement trails finality by design. Everything at or left of the floor is beyond everyone's reach, forever.`,
  },
  {
    title: 'a bug finalizes, unanimously',
    phase: 'nothing looks wrong',
    narration:
      `Block 15 carries a state-transition bug's output — an operation the spec forbids, executed for someone's gain. Watch what the committee does with it: finalizes it, certificate and all. Every validator re-executed 15 with the same binary and reproduced the same wrong answer; ${Z.name} compared bit for bit and signed. Its neighbors 13 and 14 are perfectly innocent — the bug is a code path, not a neighborhood — and from inside, all of them wear the same green check.`,
  },
  {
    title: 'settlement chokes',
    phase: 'settlement lag · climbing',
    narration:
      'The settler commits batch 8 — blocks 13 through 15, one of them poisoned — and the prover rejects it, every attempt: one deviant block is enough to make the whole batch unprovable. Meanwhile the chain keeps finalizing: 16 already, more coming — every new block another story users believe, and more suffix to unwind. Independent re-execution confirms the state deviates at 15, governance judges it unacceptable. Class four. Fork day.',
  },
  {
    title: 'pick the anchor',
    phase: 'the one number that matters',
    narration:
      'Everything above N will be abandoned; everything at or below it stays. Two hard rules, machine-enforced: N at or below every node\'s tip, N at or above the L1-executed floor (the tool checks the floor against L1 directly — never against local watermarks, which lag exactly when it matters). And two soft rules only you can apply: below the poison — and no deeper than the poison requires. Pick.',
  },
  {
    title: 'stop the world — settler first',
    phase: 'halt, in the right order',
    narration:
      `The settler stops first and stays down. Not superstition: its recovery machinery would faithfully recreate and re-commit batch 8 from its local chain — chapter 8's crash-tolerance, working for the wrong team. Then the rest of the committee halts, observers included. The chain freezes at 16. Watch the status line under the scene: nothing moves again until the new era.`,
  },
  {
    title: 'revert on L1',
    phase: 'L1 first, consensus second',
    narration:
      'Batch 8 is committed but not executed, so the settler\'s operator keys can revert it through the ordinary batch-revert path. Note who rides inside it: blocks 13 and 14, two innocent blocks packaged with the poison — batches are packaging, and packaging is re-cuttable (that was class one\'s whole lesson). Batch 7 is executed: untouchable, which is exactly why the floor sits at 12. Or maybe you\'re tempted to skip this step — the blocks behind those commitments are about to change anyway…',
  },
  {
    title: 'truncate every node',
    phase: 'truncate-to --to-block 14',
    narration:
      'On every stopped node, one command. Cut back to 14: the write-ahead log, the state diffs, the repositories — a forked node must not keep serving discarded receipts over RPC. Exported first: both doomed blocks into tombstone-14/, with a manifest naming each block, its hash, its consensus digest. Left alone, deliberately: the finality store. The checks under 15 and 16 stay — the dead era\'s certificates are the permanent, auditable record that finality was overridden. (Interrupted? Re-run it; every cut is idempotent.)',
  },
  {
    title: 'cross-check the anchor',
    phase: 'four manifests, one hash',
    narration:
      'Every manifest records one field that matters now: hash_at_truncation_point — the hash each node\'s chain actually has at 14. All four must be identical, and the prefix property guarantees they will be — if every truncation landed on the same chain. A mismatch means one node skipped a step, and the runbook stops until you know which one. This is the last moment a mistake is cheap.',
  },
  {
    title: 'the new era, on paper',
    phase: 'config + patched binary',
    narration:
      'Deploy the fork config: genesis_height = 14, protocol_version bumped — forked and un-forked nodes can no longer exchange one interpretable byte — committee schedule re-anchored at epoch 0, consensus engine state cleared. And the patched state-transition binary rolls now, before any restart: re-execution will re-ingest the same deposits and resubmitted transactions, and under the unpatched binary the deviation would simply happen again. One config line remains — the one that proves a human meant it.',
  },
  {
    title: 'restart — and the fork lives',
    phase: 'era 2 · epoch 0',
    narration:
      'Validators first. The era-2 engine starts at its own epoch 0, and blocks 15 and 16 finalize again — new blocks, same heights, spec-legal this time, fingerprints agreeing everywhere. Blocks 13 and 14 needed nothing: below the anchor, they are identical in both eras. The dead suffix hangs above the fork like the evidence it is. Last of all: the settler.',
  },
];

// Refusals & warnings the drill can hand out, keyed for the collection game.
const GUARD_NAMES: Record<string, string> = {
  floor: 'the L1-executed floor',
  poison: 'the anchor judgment call',
  ack: 'the era acknowledgment',
  backstop: 'the settler backstop',
};

interface Snap {
  anchor: number | null;
  reverted: boolean;
  revertSkipped: boolean;
  ackDeployed: boolean;
  settlerUp: boolean;
}

export function initForkDrill(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'fork_drill — one class-four incident, end to end');

  // ---- session state -----------------------------------------------------
  let at = 0;
  let anchor: number | null = null; // chosen N (only ANCHOR lets you continue)
  let reverted = false; // batch 8 reverted on L1
  let revertSkipped = false; // the trap: walked past the revert
  let ackDeployed = false; // acknowledge_fork rolled out everywhere
  let settlerUp = false; // final beat: settlement healed
  let guardMsg: string | null = null; // transient refusal/warning text
  const found = new Set<string>(); // collected guards (persists across back/next)
  // Entry snapshot per step, so ◀ back re-enters a step with its decisions
  // un-made instead of leaving the scene in a future state.
  const snapshots: Snap[] = [{ anchor, reverted, revertSkipped, ackDeployed, settlerUp }];

  const snap = (): Snap => ({ anchor, reverted, revertSkipped, ackDeployed, settlerUp });
  function restore(s: Snap): void {
    anchor = s.anchor; reverted = s.reverted; revertSkipped = s.revertSkipped;
    ackDeployed = s.ackDeployed; settlerUp = s.settlerUp;
  }

  // ---- static frame ------------------------------------------------------
  const header = el('div', { style: 'padding: 0.7rem 1rem 0.3rem; display: flex; justify-content: space-between; align-items: baseline; gap: 0.6rem; flex-wrap: wrap' });
  const chips = el('div', { style: 'padding: 0 1rem; display: flex; gap: 0.5rem; flex-wrap: wrap' });
  // No horizontal padding: .widget-stage already pads, and on a 375px phone
  // every reclaimed pixel goes straight into the scene's font size.
  const sceneBox = el('div', { style: 'padding: 0.4rem 0 0' });
  const annotation = el('div', { style: 'padding: 0 1rem 0.2rem; font-family: var(--mono); font-size: 0.72rem; color: #8b949e; overflow-wrap: anywhere' });
  const actionsRow = el('div', { style: 'padding: 0.2rem 1rem 0.2rem; display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center' });
  const guardBox = el('div', { style: 'margin: 0.3rem 1rem; padding: 0.5rem 0.8rem; border: 1px solid var(--danger); border-radius: 8px; font-size: 0.82rem; line-height: 1.5; display: none' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(header, chips, sceneBox, annotation, actionsRow, guardBox, panel);

  // ---- scene geometry ----------------------------------------------------
  const X0 = 60, PITCH = 57, BW = 46, BH = 32;
  const ROW_MAIN = 62, ROW_ERA2 = 148, ROW_L1 = 232;
  const xOf = (h: number) => X0 + (h - 10) * PITCH;

  function blockRect(h: number, y: number, kind: 'final' | 'deviant' | 'tainted' | 'dead' | 'era2'): SVGElement[] {
    const x = xOf(h);
    const stroke =
      kind === 'deviant' ? 'var(--danger)'
      : kind === 'tainted' ? 'color-mix(in srgb, var(--danger) 45%, #8b949e)'
      : kind === 'dead' ? '#484f58'
      : kind === 'era2' ? 'var(--accent)'
      : '#8b949e';
    const parts: SVGElement[] = [
      svg('rect', {
        x, y, width: BW, height: BH, rx: 6,
        fill: kind === 'era2' ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'transparent',
        stroke, 'stroke-width': kind === 'deviant' ? 2 : 1.2,
        opacity: kind === 'dead' ? 0.55 : 1,
      }),
      svg('text', {
        x: x + BW / 2, y: y + 21, 'text-anchor': 'middle',
        fill: kind === 'dead' ? '#8b949e' : 'var(--text, #e6edf3)',
        'font-size': 12, 'font-family': 'var(--mono)',
        opacity: kind === 'dead' ? 0.7 : 1,
      }, String(h)),
    ];
    if (kind === 'dead') {
      parts.push(svg('line', { x1: x - 3, y1: y + BH + 3, x2: x + BW + 3, y2: y - 3, stroke: '#8b949e', 'stroke-width': 1.4 }));
    }
    if (kind === 'deviant') {
      parts.push(svg('text', { x: x + BW / 2, y: y - 6, 'text-anchor': 'middle', fill: 'var(--danger)', 'font-size': 9.5 }, '⚠ deviant'));
    }
    return parts;
  }

  function cert(h: number, y: number, dead: boolean): SVGElement {
    return svg('text', {
      x: xOf(h) + BW / 2, y, 'text-anchor': 'middle',
      fill: 'var(--ok)', 'font-size': 11, opacity: dead ? 0.55 : 1,
    }, '✓');
  }

  function batchBox(x: number, w: number, line1: string, line2: string, color: string, struck: boolean): SVGElement[] {
    const parts: SVGElement[] = [
      svg('rect', { x, y: ROW_L1, width: w, height: 38, rx: 6, fill: 'transparent', stroke: color, 'stroke-width': 1.2, opacity: struck ? 0.55 : 1 }),
      svg('text', { x: x + w / 2, y: ROW_L1 + 15, 'text-anchor': 'middle', fill: struck ? '#8b949e' : 'var(--text, #e6edf3)', 'font-size': 10, 'font-family': 'var(--mono)' }, line1),
      svg('text', { x: x + w / 2, y: ROW_L1 + 29, 'text-anchor': 'middle', fill: color, 'font-size': 9.5, 'font-family': 'var(--mono)' }, line2),
    ];
    if (struck) parts.push(svg('line', { x1: x - 2, y1: ROW_L1 + 40, x2: x + w + 2, y2: ROW_L1 - 2, stroke: '#8b949e', 'stroke-width': 1.4 }));
    return parts;
  }

  // The status strip under the L1 lane — the owner-facing answer to "the
  // scene looks unchanged": committee / settler / prover, one state each.
  function statusStrip(): SVGElement[] {
    const committee = at <= 3 ? 'running' : at <= 8 ? 'halted' : 'era-2 running';
    const settler = at <= 3 ? 'running' : settlerUp ? 'settling' : 'held down';
    const prover = at <= 1 ? 'proving ✓' : at <= 3 ? 'crash-loop ✗' : settlerUp ? '✓ patched binary' : 'idle';
    const color = (v: string) => v.includes('✗') ? 'var(--danger)' : v === 'held down' || v === 'halted' ? 'var(--gold)' : '#8b949e';
    return [
      svg('text', { x: 44, y: 294, fill: color(committee), 'font-size': 9, 'font-family': 'var(--mono)' }, `committee: ${committee}`),
      svg('text', { x: 190, y: 294, fill: color(settler), 'font-size': 9, 'font-family': 'var(--mono)' }, `settler: ${settler}`),
      svg('text', { x: 320, y: 294, fill: color(prover), 'font-size': 9, 'font-family': 'var(--mono)' }, `prover: ${prover}`),
    ];
  }

  function drawScene(): void {
    const kids: SVGElement[] = [];
    const truncated = at >= 6;
    const forked = at >= 9;
    const mainTip = at === 0 ? 13 : at === 1 ? POISON : TIP;

    // lane labels
    kids.push(svg('text', { x: 14, y: ROW_MAIN + 20, fill: '#8b949e', 'font-size': 10, 'font-family': 'var(--mono)', 'writing-mode': 'sideways-lr' }, 'L2'));
    kids.push(svg('text', { x: 14, y: ROW_L1 + 26, fill: '#8b949e', 'font-size': 10, 'font-family': 'var(--mono)', 'writing-mode': 'sideways-lr' }, 'L1'));

    // main-row blocks 10..mainTip
    for (let h = 10; h <= mainTip; h++) {
      const dead = truncated && h > ANCHOR;
      const kind = dead ? 'dead'
        : h === POISON ? 'deviant'
        : h > POISON ? 'tainted'
        : 'final';
      kids.push(...blockRect(h, ROW_MAIN, kind));
      kids.push(cert(h, ROW_MAIN + BH + 14, dead));
      if (h > 10) {
        const severed = truncated && h === ANCHOR + 1;
        kids.push(svg('line', {
          x1: xOf(h) - PITCH + BW, y1: ROW_MAIN + BH / 2, x2: xOf(h), y2: ROW_MAIN + BH / 2,
          stroke: '#484f58', 'stroke-width': 1.2,
          'stroke-dasharray': severed ? '3 3' : undefined,
          opacity: truncated && h > ANCHOR + 1 ? 0.5 : 1,
        }));
      }
    }
    if (truncated) {
      kids.push(svg('text', { x: xOf(TIP) + BW, y: ROW_MAIN - 18, 'text-anchor': 'end', fill: '#8b949e', 'font-size': 9.5, 'font-family': 'var(--mono)' }, '🪦 tombstone-14/ — certificates stay ↓'));
    }

    // era-2 branch, forking off the anchor block
    if (forked) {
      kids.push(svg('path', { d: `M ${xOf(ANCHOR) + BW} ${ROW_MAIN + BH / 2} C ${xOf(ANCHOR) + BW + 24} ${ROW_MAIN + BH / 2}, ${xOf(POISON) - 28} ${ROW_ERA2 + BH / 2}, ${xOf(POISON)} ${ROW_ERA2 + BH / 2}`, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.4 }));
      kids.push(svg('text', { x: xOf(POISON) - 6, y: ROW_ERA2 - 8, 'text-anchor': 'end', fill: 'var(--accent)', 'font-size': 9.5, 'font-family': 'var(--mono)' }, 'era 2 · epoch 0 · protocol v2'));
      for (let h = POISON; h <= TIP; h++) {
        kids.push(...blockRect(h, ROW_ERA2, 'era2'));
        kids.push(cert(h, ROW_ERA2 + BH + 14, false));
        if (h > POISON) kids.push(svg('line', { x1: xOf(h) - PITCH + BW, y1: ROW_ERA2 + BH / 2, x2: xOf(h), y2: ROW_ERA2 + BH / 2, stroke: 'var(--accent)', 'stroke-width': 1.2 }));
      }
    }

    // the L1-executed floor
    const floorX = settlerUp ? xOf(POISON) + BW + 6 : xOf(FLOOR) + BW + 6;
    kids.push(svg('line', { x1: floorX, y1: 24, x2: floorX, y2: ROW_L1 + 46, stroke: 'var(--gold)', 'stroke-width': 1, 'stroke-dasharray': '4 4' }));
    // After the heal the floor sits near the right edge — anchor its label leftward.
    kids.push(svg('text', {
      x: settlerUp ? floorX - 4 : floorX + 4, y: 32,
      'text-anchor': settlerUp ? 'end' : 'start',
      fill: 'var(--gold)', 'font-size': 9.5, 'font-family': 'var(--mono)',
    }, 'L1-executed floor'));

    // anchor marker
    if (anchor !== null) {
      kids.push(svg('text', { x: xOf(anchor) + BW / 2, y: ROW_MAIN + BH + 30, 'text-anchor': 'middle', fill: 'var(--accent)', 'font-size': 10, 'font-family': 'var(--mono)' }, `N = ${anchor}`));
    }

    // the hash cross-check, made visual (step 8 only — the mid space is free)
    if (at === 7) {
      kids.push(svg('text', { x: 238, y: 140, fill: '#8b949e', 'font-size': 9, 'font-family': 'var(--mono)' }, 'manifest: hash_at_truncation_point'));
      [T, B, Z, J].forEach((m, i) => {
        const y = 158 + i * 15;
        kids.push(svg('circle', { cx: 244, cy: y - 3, r: 3, fill: m.color }));
        kids.push(svg('text', { x: 252, y, fill: '#8b949e', 'font-size': 9, 'font-family': 'var(--mono)' }, `${m.name}  ${HASH} ✓`));
      });
      kids.push(svg('text', { x: 238, y: 226, fill: 'var(--ok)', 'font-size': 9, 'font-family': 'var(--mono)' }, 'all four match — safe to proceed'));
    }

    // L1 batches
    kids.push(...batchBox(xOf(10), PITCH * 2 + BW, 'batch 7 · blocks 10–12', 'commit ✓ prove ✓ execute ✓', 'var(--ok)', false));
    if (at >= 2) {
      if (settlerUp) {
        kids.push(svg('text', { x: xOf(13), y: ROW_L1 - 8, fill: '#8b949e', 'font-size': 9, 'font-family': 'var(--mono)', 'text-decoration': 'line-through' }, 'batch 8 · reverted'));
        kids.push(...batchBox(xOf(13), PITCH * 2 + BW, 'batch 8 (re-cut) · 13–15', 'commit ✓ prove ✓ execute ✓', 'var(--ok)', false));
      } else if (reverted) {
        kids.push(...batchBox(xOf(13), PITCH * 2 + BW, 'batch 8 · blocks 13–15', 'reverted', '#8b949e', true));
      } else {
        kids.push(...batchBox(xOf(13), PITCH * 2 + BW, 'batch 8 · blocks 13–15', 'commit ✓ prove ✗ execute ✗', 'var(--danger)', false));
      }
    }

    kids.push(...statusStrip());

    const scene = svg('svg', {
      viewBox: '0 0 470 300',
      role: 'img',
      'aria-label': 'Fork-day scene: the L2 chain with its poisoned suffix and finality certificates on top, L1 batches below, the L1-executed floor between them; after the fork, a new era branches from the anchor while the dead era and its certificates remain.',
      style: 'width: 100%; height: auto; display: block',
    }, ...kids);
    sceneBox.replaceChildren(scene);
  }

  // ---- validator chips -----------------------------------------------------
  function chipState(m: { name: string }): { state: string; dim: boolean; live: boolean } {
    const isSettler = m.name === T.name;
    if (at <= 3) return { state: 'running', dim: false, live: true };
    if (at <= 8) return { state: isSettler ? 'held down' : 'stopped', dim: true, live: false };
    if (isSettler) return settlerUp ? { state: 'era 2 · settling', dim: false, live: true } : { state: 'held down', dim: true, live: false };
    return { state: 'era 2 · running', dim: false, live: true };
  }

  function drawChips(): void {
    chips.replaceChildren(
      ...[T, B, Z, J].map((m) => {
        const s = chipState(m);
        return el('div', {
          style: `border: 1px solid ${s.live ? 'color-mix(in srgb, ' + m.color + ' 55%, transparent)' : '#484f58'}; border-radius: 8px; padding: 0.2rem 0.55rem; font-size: 0.72rem; opacity: ${s.dim ? 0.6 : 1}`,
        },
          el('span', { style: `color: ${m.color}; font-weight: 600` }, m.name),
          el('span', { style: 'color: #8b949e' }, m.name === T.name ? ' · settler · ' : ' · '),
          el('span', { style: 'font-family: var(--mono)' }, s.state),
        );
      }),
    );
  }

  // ---- annotations per step ------------------------------------------------
  function annotationText(): string {
    switch (at) {
      case 0: return 'batch 7 · blocks 10–12 · executed — floor = block 12 · block 13: finalized, awaiting batching';
      case 1: return 'verify-before-vote: 4/4 matched · fault evidence: 0 · nothing looks wrong from inside';
      case 2: return 'alarm: settlement lag · independent re-execution: deviates at 15 · class four declared';
      case 3: return anchor === null
        ? 'pick N — machine floor: ≥ 12 · machine ceiling: ≤ 16 · yours alone: < 15, and no deeper than needed'
        : `N = ${anchor} · the suffix 15–16 is doomed · 13–14 stay`;
      case 4: return 'stop order: settler first, held down · then validators + observers · chain frozen at 16';
      case 5: return reverted ? 'L1 tip: batch 7 (executed) — the ledger above N is clean'
        : revertSkipped ? 'batch 8 still committed on L1 — remember this'
        : 'batch 8: committed, unexecuted → revertible · batch 7: executed → untouchable';
      case 6: return 'cut: WAL · state diffs · repositories — kept: finality store · merkle tree (rewinds itself) · preimages';
      case 7: return `hash at 14 → all four manifests agree: ${HASH}`;
      case 8: return ackDeployed
        ? `every node's config: genesis_height 14 · protocol_version 2 · acknowledge_fork "14:${HASH}" · binary v2 (patched)`
        : 'every node\'s config: genesis_height 14 · protocol_version 2 · acknowledge_fork ??? · binary v2 (patched)';
      default: return settlerUp
        ? `batch 8 (re-cut) executed ✓ · floor now at 15 · guards met this run: ${found.size}/4`
        : 'era 2 finalizing from 15 · fingerprints agree · settler still down';
    }
  }

  // ---- actions per step ------------------------------------------------------
  function showGuard(kind: string | null, msg: string): void {
    if (kind) found.add(kind);
    guardMsg = msg;
    draw();
  }

  function currentActions(): { label: string; primary?: boolean; run: () => void }[] {
    if (at === 3 && anchor === null) {
      // Deliberately no 'primary' styling here: nothing should look
      // pre-selected on the one step that is entirely the reader's call.
      return [11, 12, ANCHOR, POISON].map((n) => ({
        label: `anchor at ${n}`,
        run: () => {
          guardMsg = null;
          if (n < FLOOR) {
            showGuard('floor', `The tool refuses: cannot truncate to ${n} — block 12 is the last block of the last batch executed on L1, and below that line there is no going back for anyone. (Reversing L1-executed state would be an L1 emergency upgrade — a different document.)`);
          } else if (n >= POISON) {
            showGuard('poison', `The tool would allow N = ${n} — at or above the floor, at or below the tip — because no tool knows which block is poisoned. But 15 is the deviation itself: anchor here and the fork expels nothing. The machine permits it; the postmortem would not. The drill makes you pick again — a real fork day has no such rail.`);
          } else if (n < ANCHOR) {
            showGuard(null, `Legal — the tool accepts anything between the floor and the tip — and it would even work. But blocks 13 and 14 are perfectly good finalized history the poison never touched, and this fork would abandon them for nothing. Every block cut below the poison is finality spent without cause. Pick tighter.`);
          } else {
            anchor = n;
            guardMsg = null;
            draw();
          }
        },
      }));
    }
    if (at === 5 && !reverted && !revertSkipped) {
      return [
        { label: 'revert batch 8 on L1', primary: true, run: () => { reverted = true; guardMsg = null; draw(); } },
        { label: 'skip it — those blocks are getting truncated anyway', run: () => { revertSkipped = true; guardMsg = null; draw(); } },
      ];
    }
    if (at === 8 && !ackDeployed) {
      return [
        {
          label: `restart ${B.name} without the acknowledgment`,
          run: () => showGuard('ack', `${B.name}'s node refuses to start: this chain previously ran consensus under a different era — starting into a new anchor abandons finalized history and requires consensus.acknowledge_fork = "<height>:<block hash at height>" naming it. Nobody forks by config accident.`),
        },
        {
          label: 'set acknowledge_fork on the settler only',
          run: () => showGuard(null, `The settler starts; ${B.name}, ${Z.name}, and ${J.name} still refuse. The settler is just a committee member wearing an extra hat — settlement — and the era guard is per-node: every validator and observer enters the new era through its own config, or not at all. A fork is a committee-wide act; the settler's specialness lives on the other lane.`),
        },
        { label: 'set acknowledge_fork in every config', primary: true, run: () => { ackDeployed = true; guardMsg = null; draw(); } },
      ];
    }
    if (at === 9 && !settlerUp) {
      if (revertSkipped) {
        return [{
          label: 'run the L1 revert, then restart the settler',
          primary: true,
          run: () => { reverted = true; revertSkipped = false; settlerUp = true; guardMsg = null; draw(); },
        }, {
          label: 'restart the settler — last',
          run: () => showGuard('backstop', `The settler refuses to start: L1 has committed batches past this node's chain (batch 8 committed, covering blocks up to 15; local tip: 14). If this follows a disaster-fork truncation, the committed-but-unexecuted batches above the fork point must be reverted on L1 before the settler restarts — refusing rather than recreate and re-commit discarded blocks. You skipped step 6; the airbag remembers.`),
        }];
      }
      return [{
        label: 'restart the settler — last',
        primary: true,
        run: () => { settlerUp = true; guardMsg = null; draw(); },
      }];
    }
    return [];
  }

  // ---- narration -------------------------------------------------------------
  function narrationText(): string {
    let text = STEPS[at]!.narration;
    if (at === 9 && settlerUp) {
      const names = [...found].map((k) => GUARD_NAMES[k]).join(' · ');
      text = `The settler recommits the window as batch 8 again — same number, new shape: the two good blocks it always had, plus the re-executed 15. This time the prover signs off: committed, proved, executed; the floor advances to 15. Settlement is whole. What survived, on purpose: everything at or below 14, both eras' certificates, and the tombstone. What the fork cost, it cost in the open. — Drill complete. Refusals and warnings you met this run: ${found.size}/4${found.size ? ` (${names})` : ''}. Three are machinery; the anchor call is the one that will always be yours. Reset and go collect the rest.`;
    }
    return text;
  }

  // ---- draw ----------------------------------------------------------------
  function draw(): void {
    const s = STEPS[at]!;
    header.replaceChildren(
      el('span', { style: 'font-weight: 600; font-size: 0.9rem' }, `step ${at + 1}/${STEPS.length} — ${s.title}`),
      el('span', { style: 'font-family: var(--mono); font-size: 0.75rem; color: var(--accent)' }, s.phase),
    );
    drawChips();
    drawScene();
    annotation.textContent = annotationText();

    const actions = currentActions();
    actionsRow.replaceChildren(
      // The cue that this step wants input — the stepper buttons alone move
      // the first three steps, so decision points must announce themselves.
      ...(actions.length ? [el('span', { style: 'font-family: var(--mono); font-size: 0.72rem; color: var(--gold)' }, '⚑ your move:')] : []),
      ...actions.map((a) => button(a.label, a.run, a.primary ? 'primary' : undefined)),
    );

    if (guardMsg) {
      guardBox.style.display = 'block';
      guardBox.textContent = guardMsg;
    } else {
      guardBox.style.display = 'none';
    }

    panel.textContent = narrationText();

    backBtn.disabled = at === 0;
    const gate =
      (at === 3 && anchor === null) ||
      (at === 5 && !reverted && !revertSkipped) ||
      (at === 8 && !ackDeployed) ||
      at === STEPS.length - 1;
    nextBtn.disabled = gate;
  }

  const backBtn = button('◀ back', () => {
    if (at === 0) return;
    at--;
    restore(snapshots[at] ?? snap());
    guardMsg = null;
    draw();
  });
  const nextBtn = button('▶ next step', () => {
    at = Math.min(STEPS.length - 1, at + 1);
    snapshots[at] = snap();
    guardMsg = null;
    draw();
  }, 'primary');
  controls.append(backBtn, nextBtn, button('↺ reset the incident', () => {
    at = 0; anchor = null; reverted = false; revertSkipped = false;
    ackDeployed = false; settlerUp = false; guardMsg = null; found.clear();
    snapshots.length = 0;
    snapshots.push(snap());
    draw();
  }));

  note.append(
    el('span', {},
      'Three wrong moves here end in a ', el('strong', {}, 'machine refusal'),
      ' — the floor, the acknowledgment, the backstop; the guards are on your side. The anchor is the exception: ',
      'no tool knows which block is poisoned, so cutting on it — or deeper than it — draws only a warning. That judgment is governance\'s, and no flag can hold it for you.'),
  );

  // devtools/test handle
  (host as HTMLElement & { forkDrill?: unknown }).forkDrill = {
    go: (i: number) => { at = Math.max(0, Math.min(STEPS.length - 1, i)); guardMsg = null; draw(); },
    next: () => { if (!nextBtn.disabled) { at++; snapshots[at] = snap(); guardMsg = null; draw(); } },
    back: () => { backBtn.click(); },
    at: () => at,
    actions: () => currentActions().map((a) => a.label),
    act: (needle: string) => {
      const a = currentActions().find((x) => x.label.includes(needle));
      if (a) a.run();
      return !!a;
    },
    narration: () => panel.textContent,
    annotation: () => annotation.textContent,
    guard: () => guardMsg,
    guards: () => [...found],
    state: () => ({ anchor, reverted, revertSkipped, ackDeployed, settlerUp }),
    steps: () => STEPS.length,
  };

  draw();
}
