// Widget: the overlay tree — speculative state, floating and dying.
//
// One validator's view of state while consensus runs: the committed chain on
// disk (bottom row), and above it one translucent overlay per block that is
// executed-but-not-final. The event source is a real, seeded run of the
// chapter-4 simplex protocol observed from Zoe's seat — not a script. In the
// toy protocol a vote stands in for "Zoe re-executed this block and vouches
// for it" (the toy doesn't execute; the real node's overlay is created by
// exactly that verification — the stepper widget below walks it), so:
//
//   Zoe votes notarize on a block  →  an overlay floats above its parent
//   ...and if she never vouched for an ancestor (its proposal missed her),
//   verifying the child rebuilds that ancestor's state first — the ancestry
//   walk — so a "rebuilt" overlay appears for it in the same moment
//   a block finalizes              →  its branch drains to disk
//   a candidate loses              →  its overlay is dropped, and everything
//                                     built on it dies with it (a losing
//                                     branch is abandoned whole)
//
// Views that conclude with no block (nullified) are narrated too — a skipped
// view is protocol-normal and births no overlay.
//
// The run is stepped frame by frame; every frame is a state diff the reader
// can narrate. Reset replays the identical run; "new fate" reseeds.
//
// Repo mapping (verified at writing time): lib/consensus/execution/src/
// pending_state.rs — overlays keyed by digest, linked to parents, dropped on
// finality (the durable backend takes over) or pruned on abandonment — and
// lib/consensus/core/src/application.rs for the ancestry walk.

import { Sim } from '../engine/sim';
import { frame, button, el, svg, prefersReducedMotion } from './dom';
import { CAST } from '../site';
import { makeSimplex, GENESIS, type Block, type SimplexState } from './simplex/protocol';

const N = 4;
const QUORUM = 3;
const TIMEOUT_MS = 1200;
const THINK_MS = 120;
const RUN_MS = 30_000;
const ZOE = 2; // the observed validator — the careful verifier, of course
const NAMES = CAST.slice(0, N).map((c) => c.name);

// A rough patch of network is the point: finality should visibly lag the
// floating stack at least once per run, and ideally the run shows both an
// ancestry rebuild and a losing branch dying whole. Chosen by scanning seeds
// (see the `scan` debug handle); the link settings sit near chapter 4's race
// zone.
const DEFAULT_SEED = 11;
const FATES = [2026, 1999, 2023, 7, 42];
const LINK = { latency: 340, jitter: 170, dropRate: 0.15 };

interface FloatCard {
  id: string;
  height: number;
  view: number;
  proposer: number;
  parent: string;
  /** true when Zoe never vouched for this block herself — verifying a child
   *  forced her to re-execute it (the ancestry walk). */
  rebuilt: boolean;
}

interface Frame {
  baseHeight: number;
  disk: { id: string; height: number }[]; // committed chain, oldest→tip
  floating: FloatCard[];
  dying: FloatCard[]; // abandoned in THIS step; drawn struck, then gone
  abandonedTotal: number;
  narration: string;
}

interface RunStats {
  seed: number;
  frames: number;
  finalHeight: number;
  abandonedTotal: number;
  maxFloating: number;
  rebuiltTotal: number;
  branchDeaths: number; // abandonment events that took a child along
}

function computeFrames(seed: number): { frames: Frame[]; stats: RunStats } {
  const sim = new Sim<SimplexState>({
    n: N,
    seed,
    protocol: makeSimplex({
      quorum: QUORUM, timeoutMs: TIMEOUT_MS, thinkMs: THINK_MS, names: NAMES,
      onEvent: () => {},
    }),
    link: LINK,
  });
  sim.start();

  const frames: Frame[] = [];
  let prevFloat = new Map<string, FloatCard>();
  let prevBase = -1;
  const seenNullViews = new Set<number>();
  let abandonedTotal = 0;
  let maxFloating = 0;
  let rebuiltTotal = 0;
  let branchDeaths = 0;

  const snapshot = (): void => {
    const s = sim.states[ZOE]!;
    // The committed chain: walk down from the highest finalized block.
    let tip: Block = GENESIS;
    for (const id of s.finalized) {
      const b = s.blocks.get(id);
      if (b && b.height > tip.height) tip = b;
    }
    const disk: { id: string; height: number }[] = [];
    for (let b: Block | undefined = tip; b; b = s.blocks.get(b.parent)) {
      disk.unshift({ id: b.id, height: b.height });
    }

    // Overlays: the ancestry closure of every block Zoe vouched for. She
    // holds state for a block either because she executed it to vote, or
    // because verifying a descendant forced her to rebuild it (rebuilt).
    const voted = new Set(s.myNotarize.values());
    const cards = new Map<string, FloatCard>();
    for (const id of voted) {
      let cursor = s.blocks.get(id);
      while (cursor && !s.finalized.has(cursor.id)) {
        const existing = cards.get(cursor.id);
        if (existing) {
          if (voted.has(cursor.id)) existing.rebuilt = false;
        } else {
          cards.set(cursor.id, {
            id: cursor.id,
            height: cursor.height,
            view: cursor.view,
            proposer: cursor.proposer,
            parent: cursor.parent,
            rebuilt: !voted.has(cursor.id),
          });
        }
        cursor = s.blocks.get(cursor.parent);
      }
    }

    // Alive = this card's branch still extends the finalized tip. A card at
    // or below the finalized height lost (something else finalized there);
    // a card above it is alive only if walking down reaches the tip —
    // otherwise its ancestor lost and the whole branch is dead with it.
    const alive = (c: FloatCard): boolean => {
      if (c.height <= tip.height) return false;
      let cur = s.blocks.get(c.id);
      while (cur && cur.height > tip.height) cur = s.blocks.get(cur.parent);
      return cur !== undefined && cur.id === tip.id;
    };

    const floating = [...cards.values()].filter(alive)
      .sort((a, b) => a.height - b.height || a.view - b.view);
    const floatIds = new Set(floating.map((f) => f.id));

    const drained = [...prevFloat.keys()].filter((id) => s.finalized.has(id)).length;
    const dyingNow = [...prevFloat.values()].filter((c) => !s.finalized.has(c.id) && !floatIds.has(c.id));
    // Narrate only the views that were skipped with nothing to show (from
    // Zoe's seat). A view can produce a notarized block AND still end
    // nullified — enough validators timed out — but then the block's own
    // card tells the story; "no block, no overlay" would be a lie there.
    const knownViews = new Set([...s.blocks.values()].map((b) => b.view));
    const newNulls = [...s.nullifications]
      .filter((v) => !seenNullViews.has(v))
      .sort((a, b) => a - b);
    const emptyNulls = newNulls.filter((v) => !knownViews.has(v));

    const floatChanged =
      floatIds.size !== prevFloat.size || [...floatIds].some((id) => !prevFloat.has(id));
    if (tip.height === prevBase && !floatChanged && emptyNulls.length === 0) return;

    // Narrate the diff.
    const bits: string[] = [];
    const fresh = floating.filter((f) => !prevFloat.has(f.id));
    const freshRebuilt = fresh.filter((f) => f.rebuilt);
    const freshVouched = fresh.filter((f) => !f.rebuilt);
    for (const f of freshVouched) {
      bits.push(`view ${f.view}: ${NAMES[f.proposer]}'s block #${f.height} — Zoe re-executed it and vouched; its writes float as an overlay.`);
    }
    if (freshRebuilt.length > 0) {
      const list = freshRebuilt.map((f) => `#${f.height}`).join(', ');
      bits.push(`To get there she first rebuilt ${list} — ${freshRebuilt.length > 1 ? 'proposals' : 'a proposal'} that never won her vote, re-executed now because verifying a child needs the parent's state. The ancestry walk, live.`);
    }
    if (emptyNulls.length > 0) {
      const list = emptyNulls.join(' and ');
      bits.push(`${emptyNulls.length > 1 ? 'Views' : 'View'} ${list} nullified — skipped: no block, no overlay, next leader.`);
    }
    if (tip.height > prevBase && prevBase >= 0 && drained > 0) {
      bits.push(`Finalized through #${tip.height} — ${drained} overlay${drained > 1 ? 's' : ''} drained to disk in one sweep.`);
    }
    if (dyingNow.length > 0) {
      abandonedTotal += dyingNow.length;
      const tookChildren = dyingNow.some((c) => dyingNow.some((p) => p.id === c.parent));
      if (tookChildren) {
        branchDeaths += 1;
        bits.push(`${dyingNow.length} overlays abandoned — the losing candidate and everything built on it, dropped as one branch.`);
      } else {
        bits.push(`${dyingNow.length} losing candidate${dyingNow.length > 1 ? 's' : ''} abandoned — overlay dropped, nothing to undo.`);
      }
    }
    if (frames.length === 0) {
      bits.length = 0;
      bits.push('The starting picture: genesis on disk, nothing floating. Every overlay about to appear is a block executed before it was final.');
    }
    if (bits.length === 0) bits.push('…the network churns; nothing Zoe holds changed.');

    maxFloating = Math.max(maxFloating, floating.length);
    rebuiltTotal += freshRebuilt.length;
    frames.push({
      baseHeight: tip.height,
      disk,
      floating,
      dying: dyingNow,
      abandonedTotal,
      narration: bits.join(' '),
    });
    prevFloat = new Map(floating.map((f) => [f.id, f]));
    prevBase = tip.height;
    for (const v of newNulls) seenNullViews.add(v);
  };

  for (let t = 0; t <= RUN_MS; t += 40) {
    sim.advanceTo(t);
    snapshot();
  }

  const last = frames[frames.length - 1];
  return {
    frames,
    stats: {
      seed,
      frames: frames.length,
      finalHeight: last?.baseHeight ?? 0,
      abandonedTotal,
      maxFloating,
      rebuiltTotal,
      branchDeaths,
    },
  };
}

export function initOverlayTree(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'overlay_tree — state that floats');

  let seed = DEFAULT_SEED;
  let fateIndex = 0;
  let { frames } = computeFrames(seed);
  let at = 0;
  let playTimer: number | undefined;

  const scene = svg('svg', {
    viewBox: '0 0 680 232',
    role: 'img',
    'aria-label': 'Committed blocks on a disk row, with speculative overlay cards floating above the chain tip',
  });
  const narration = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(scene, narration);

  const CARD_W = 62;
  const PITCH = 78;
  const MAX_ROWS = 4;

  function draw(): void {
    scene.replaceChildren();
    const f = frames[at]!;

    // — the disk row: committed, boring, forever —
    const DISK_Y = 188;
    scene.append(
      svg('line', { x1: 24, y1: DISK_Y + 38, x2: 656, y2: DISK_Y + 38, stroke: '#30363d', 'stroke-width': 1 }),
      svg('text', { x: 24, y: DISK_Y + 30, 'font-size': 9, fill: '#8b949e', 'font-family': 'var(--mono)' }, 'disk (finalized, forever)'),
    );
    const tail = f.disk.slice(-5);
    const hidden = f.disk.length - tail.length;
    if (hidden > 0) {
      scene.append(svg('text', { x: 150, y: DISK_Y + 19, 'text-anchor': 'middle', 'font-size': 9.5, fill: '#484f58' }, `⋯ ${hidden} more`));
    }
    const diskX = new Map<string, number>();
    tail.forEach((b, i) => {
      const x = 190 + i * 60;
      diskX.set(b.id, x);
      scene.append(
        svg('rect', { x, y: DISK_Y, width: 50, height: 30, rx: 6, fill: '#161b22', stroke: 'var(--ok)', 'stroke-width': 1.4 }),
        svg('text', { x: x + 25, y: DISK_Y + 19, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--ok)', 'font-family': 'var(--mono)' },
          b.height === 0 ? 'gen' : `#${b.height}`),
      );
    });
    const tipX = 190 + (tail.length - 1) * 60;

    // — the floating overlays, stacked by height above the tip —
    // The stack anchors near the tip but is clamped so every row fits the
    // canvas (a deep or wide stack must never draw off the right edge).
    const byOffset = new Map<number, FloatCard[]>();
    for (const c of f.floating) {
      const off = c.height - f.baseHeight;
      if (!byOffset.has(off)) byOffset.set(off, []);
      byOffset.get(off)!.push(c);
    }
    let startX = tipX + 30;
    for (const [off, cards] of byOffset) {
      if (off > MAX_ROWS) continue;
      const rowWidth = (cards.length - 1) * PITCH + CARD_W;
      startX = Math.min(startX, 668 - rowWidth - (off - 1) * 8);
    }
    startX = Math.max(startX, 200);

    const cardPos = new Map<string, { x: number; y: number }>();
    const drawCard = (c: FloatCard, x: number, y: number, dead: boolean): void => {
      cardPos.set(c.id, { x, y });
      const color = dead ? 'var(--danger)' : 'var(--accent)';
      scene.append(
        svg('rect', {
          x, y, width: CARD_W, height: 36, rx: 7,
          fill: dead ? 'transparent' : 'rgba(88,166,255,0.07)',
          stroke: color, 'stroke-width': 1.3, 'stroke-dasharray': '5 3',
          opacity: dead ? 0.6 : 1,
        }),
        svg('circle', { cx: x + 11, cy: y + 10, r: 3.5, fill: CAST[c.proposer]!.color, opacity: dead ? 0.5 : 1 }),
        svg('text', {
          x: x + 36, y: y + 15, 'text-anchor': 'middle', 'font-size': 10, fill: color,
          'font-family': 'var(--mono)', 'text-decoration': dead ? 'line-through' : '',
        }, `#${c.height}`),
        svg('text', { x: x + 31, y: y + 29, 'text-anchor': 'middle', 'font-size': 8, fill: c.rebuilt && !dead ? 'var(--gold)' : '#8b949e', 'font-family': 'var(--mono)' },
          dead ? 'dropped' : c.rebuilt ? 'rebuilt' : `view ${c.view}`),
      );
    };
    for (const [off, cards] of [...byOffset.entries()].sort((a, b) => a[0] - b[0])) {
      if (off > MAX_ROWS) continue;
      const y = 178 - off * 46;
      cards.forEach((c, i) => drawCard(c, startX + (off - 1) * 8 + i * PITCH, y, false));
    }
    const above = f.floating.filter((c) => c.height - f.baseHeight > MAX_ROWS).length;
    if (above > 0) {
      scene.append(svg('text', { x: startX + 30, y: 14, 'font-size': 9.5, fill: '#8b949e' }, `+${above} higher…`));
    }
    // dying cards sit in their own row at the left, struck through — a
    // losing branch shown once, together, then gone next step
    f.dying.forEach((c, i) => drawCard(c, 24 + i * PITCH, 128, true));

    // parent links: child bottom-center → parent top-center (or the top of
    // the committed block it extends)
    for (const c of f.floating) {
      const me = cardPos.get(c.id)!;
      const parent = cardPos.get(c.parent);
      const dx = diskX.get(c.parent);
      const px = parent ? parent.x + CARD_W / 2 : dx !== undefined ? dx + 25 : undefined;
      const py = parent ? parent.y : DISK_Y;
      if (px === undefined) continue;
      scene.append(svg('line', {
        x1: me.x + CARD_W / 2, y1: me.y + 36, x2: px, y2: py,
        stroke: 'var(--accent)', 'stroke-width': 1, opacity: 0.35,
      }));
    }

    // counters
    scene.append(svg('text', { x: 24, y: 16, 'font-size': 10, fill: '#8b949e', 'font-family': 'var(--mono)' },
      `step ${at + 1}/${frames.length} · disk #${f.baseHeight} · floating ${f.floating.length} · abandoned so far ${f.abandonedTotal}`));

    narration.textContent = f.narration;
    syncButtons();
  }

  function go(i: number): void {
    at = Math.max(0, Math.min(frames.length - 1, i));
    draw();
  }
  function stopPlaying(): void {
    if (playTimer !== undefined) { clearInterval(playTimer); playTimer = undefined; }
  }

  const backBtn = button('◀ back', () => { stopPlaying(); go(at - 1); });
  const nextBtn = button('▶ next', () => { stopPlaying(); go(at + 1); }, 'primary');
  const playBtn = button('▶▶ play', () => {
    if (playTimer !== undefined) { stopPlaying(); syncButtons(); return; }
    playTimer = window.setInterval(() => {
      if (at >= frames.length - 1) { stopPlaying(); syncButtons(); return; }
      go(at + 1);
    }, prefersReducedMotion() ? 1600 : 900);
    syncButtons();
  });

  function syncButtons(): void {
    backBtn.disabled = at === 0;
    nextBtn.disabled = at >= frames.length - 1;
    playBtn.textContent = playTimer !== undefined ? '⏸ pause' : '▶▶ play';
  }

  controls.append(
    backBtn, nextBtn, playBtn,
    button('🎲 new fate', () => {
      stopPlaying();
      seed = FATES[fateIndex % FATES.length]!;
      fateIndex++;
      frames = computeFrames(seed).frames;
      go(0);
    }),
    button('↺ reset', () => {
      stopPlaying();
      seed = DEFAULT_SEED; fateIndex = 0;
      frames = computeFrames(seed).frames;
      go(0);
    }),
  );

  note.append(
    el('span', {},
      'Overlays are born when Zoe executes a block — to vouch for it, or (marked ', el('span', { style: 'color: var(--gold); font-family: var(--mono)' }, 'rebuilt'),
      ') because verifying a child needed a parent she\'d missed. They die exactly two ways: ',
      el('strong', {}, 'drained by finality or dropped with their branch'),
      '. Disk only ever grows along one chain.'),
  );

  // devtools/test handle
  (host as HTMLElement & { overlayTree?: unknown }).overlayTree = {
    go,
    at: () => at,
    frames: () => frames.length,
    frame: (i: number) => frames[i],
    narration: () => narration.textContent,
    scan: (seeds: number[]) => seeds.map((s) => computeFrames(s).stats),
  };

  draw();
}
