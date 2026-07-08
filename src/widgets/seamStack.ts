// Widget: the seam stack — one validator's consensus stack, layer by layer.
//
// A clickable rendering of the assembly diagram at the top of the repo's
// lib/consensus/core/src/stack.rs. Two things to teach: which layers are
// commonware's and which are ours (the integration surface is deliberately
// tiny), and that the production/simulation toggle swaps only the outermost
// layer (the runtime) and the innermost one (below the seam) — every consensus
// layer in between is byte-for-byte the same code in both universes.
//
// Facts verified against lib/consensus/core/src/{stack,execution,application}.rs
// and docs/src/consensus/{integration,testing}.md at writing time.

import { frame, button, el } from './dom';

type Mode = 'production' | 'simulation';
type Owner = 'commonware' | 'ours' | 'swap';

interface Layer {
  id: string;
  title: (m: Mode) => string;
  owner: Owner;
  tag: string; // short right-aligned label on the box
  detail: (m: Mode) => string;
}

const LAYERS: Layer[] = [
  {
    id: 'runtime',
    owner: 'swap',
    title: (m) =>
      m === 'production'
        ? 'runtime: tokio — real clocks, real sockets, real disk'
        : 'runtime: deterministic — seeded scheduler, virtual clock, in-memory storage',
    tag: 'the universe',
    detail: (m) =>
      m === 'production'
        ? 'Every layer below is written against runtime traits — Clock, Spawner, Storage, Metrics — never against tokio directly. In production the runner is tokio: timers take real milliseconds, journals hit a real disk.'
        : 'Same traits, different runner: a seeded scheduler decides every task interleaving, timers fire instantly in virtual time, storage lives in memory but survives simulated crashes. An auditor keeps a rolling fingerprint of every scheduling decision — two runs of one seed must match bit-for-bit.',
  },
  {
    id: 'p2p',
    owner: 'swap',
    title: (m) =>
      m === 'production'
        ? 'p2p — authenticated committee network'
        : 'p2p — simulated network with a scripted oracle',
    tag: '5 channels',
    detail: (m) =>
      m === 'production'
        ? 'Validators dial each other directly and authenticate by ed25519 identity against the configured committee — there is no discovery. Traffic is multiplexed over numbered, rate-limited channels: votes, certificates, certificate backfill, block broadcast, block backfill. The network namespace carries the protocol version, so mismatched validators fail at the handshake, loudly.'
        : 'An in-memory network whose oracle the test scripts: per-link latency, jitter and loss; partitions are links removed and heals are links restored; scenarios can even assert who blocked whom. The five channels and everything above them are unchanged.',
  },
  {
    id: 'engine',
    owner: 'commonware',
    title: () => 'simplex engine',
    tag: 'digests only',
    detail: () =>
      'The protocol from chapter 4, running for real: proposals, notarize/nullify/finalize votes, view timeouts. It deals exclusively in 32-byte digests — it neither knows nor cares what a block contains. It writes every vote to a disk journal before broadcasting it, which is why an unclean restart cannot double-sign. One engine exists per epoch; at a boundary the next epoch’s engine starts alongside the old one, on multiplexed channels, and takes over.',
  },
  {
    id: 'marshal',
    owner: 'commonware',
    title: () => 'marshal',
    tag: 'the librarian',
    detail: () =>
      'Turns consensus outcomes into an ordered stream of finalized blocks. It caches full blocks arriving by gossip, verifies finality certificates, archives finalized blocks and certificates durably, backfills anything missing from peers (for validators that were offline or just joined), and delivers each finalized block in strict height order — then waits for an acknowledgement before sending more. Execution paces consensus, not the other way around.',
  },
  {
    id: 'inline',
    owner: 'commonware',
    title: () => 'Inline application (marshal’s wrapper)',
    tag: 'digest ⇄ block',
    detail: () =>
      'The bridge between the engine’s digest-world and the block-world. It resolves digests to full blocks, and enforces structure — parent linkage, height contiguity, epoch-boundary rules — before asking our code anything. By the time our application runs, the block’s skeleton is already known-good; only content validity is left to judge. This is also why we never hand-write the engine-facing Automaton machinery ourselves.',
  },
  {
    id: 'adapters',
    owner: 'ours',
    title: () => 'ExecutionApplication + FinalizedBlockCommitter',
    tag: 'our adapters',
    detail: () =>
      'The entire commonware-facing surface we maintain, and it is deliberately small. ExecutionApplication implements the library’s Application trait: propose = build on a parent, verify = judge a proposal’s content. FinalizedBlockCommitter implements Reporter: a finalized block comes in, a durable commit and an acknowledgement go out. Both are thin adapters over the seam below — around a hundred readable lines each.',
  },
  {
    id: 'seam',
    owner: 'ours',
    title: () => 'ExecutionEnv — the seam',
    tag: 'one trait',
    detail: () =>
      '"Everything consensus needs from the node goes through ExecutionEnv, and nothing else." Four core calls: genesis_block (the agreed first block), build (leader path: produce a fully-executed block), verify (follower path: re-execute and judge before voting), commit (a block is final — apply it durably, idempotently). Plus three restart helpers: has_state, committed_height, adopt_committed_block. Swap what implements this trait and consensus follows it into any universe.',
  },
  {
    id: 'below',
    owner: 'swap',
    title: (m) =>
      m === 'production'
        ? 'below the seam: the real node'
        : 'below the seam: sim backends',
    tag: 'swappable',
    detail: (m) =>
      m === 'production'
        ? 'The production ExecutionEnv fronts the node you already know: the mempool feeds the builder, the VM executes, speculative state for candidate blocks lives in overlays, and finalized blocks flow into the persistence pipeline. That whole story is the next chapter.'
        : 'Two test backends implement the same trait: a scriptable mock with content-free blocks (for scenarios about consensus mechanics) and the real VM over in-memory state (for scenarios where state itself is the assertion). No consensus code changes between them and production — that is the point of the seam.',
  },
];

const OWNER_STYLE: Record<Owner, { border: string; label: string; labelColor: string }> = {
  commonware: { border: 'var(--accent)', label: 'commonware', labelColor: 'var(--accent)' },
  ours: { border: 'var(--gold)', label: 'ours', labelColor: 'var(--gold)' },
  swap: { border: '#8b949e', label: 'swaps with runtime', labelColor: '#8b949e' },
};

export function initSeamStack(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'seam_stack — one validator, assembled');

  let mode: Mode = 'production';
  let selected = 'seam';

  const stackBox = el('div', { style: 'display: flex; flex-direction: column; gap: 0.35rem; padding: 0.75rem 1rem 0.25rem' });
  const card = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(stackBox, card);

  function draw(): void {
    stackBox.replaceChildren(
      ...LAYERS.map((layer) => {
        const s = OWNER_STYLE[layer.owner];
        const isSel = layer.id === selected;
        const isSwap = layer.owner === 'swap';
        const box = el('button', {
          type: 'button',
          style: [
            // flex-wrap lets the owner tag drop to its own line on narrow screens
            'display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.15rem 0.8rem;',
            'width: 100%; text-align: left; font-size: 0.83rem; padding: 0.45rem 0.7rem;',
            `border: 1px ${isSwap ? 'dashed' : 'solid'} ${s.border}; border-radius: 7px;`,
            `background: ${isSel ? 'var(--panel-2, #1c2129)' : 'transparent'};`,
            isSel ? `box-shadow: 0 0 0 1px ${s.border};` : '',
            'cursor: pointer; color: var(--text, #e6edf3);',
          ].join(' '),
          'aria-pressed': isSel ? 'true' : 'false',
        },
          el('span', { style: isSel ? 'font-weight: 600' : '' }, layer.title(mode)),
          el('span', { style: `font-family: var(--mono); font-size: 0.68rem; color: ${s.labelColor}; white-space: nowrap` },
            `${layer.tag} · ${s.label}`),
        );
        box.addEventListener('click', () => { selected = layer.id; draw(); });
        return box;
      }),
    );

    const layer = LAYERS.find((l) => l.id === selected)!;
    const s = OWNER_STYLE[layer.owner];
    card.replaceChildren(
      el('div', { style: 'margin-bottom: 0.35rem' },
        el('strong', { style: `color: ${s.labelColor}` }, layer.title(mode)),
      ),
      el('div', {}, layer.detail(mode)),
    );
    modeBtn.textContent = mode === 'production' ? '⇆ swap to the simulation universe' : '⇆ swap back to production';
  }

  const modeBtn = button('', () => {
    mode = mode === 'production' ? 'simulation' : 'production';
    draw();
  }, 'primary');

  controls.append(modeBtn, button('↺ reset', () => { mode = 'production'; selected = 'seam'; draw(); }));

  note.append(
    el('span', {},
      'Flip the universe and watch which boxes change: the runtime, the network, and what’s below the seam. ',
      el('strong', {}, 'Every consensus layer in between is the same code in both'), ' — the testing story is an architecture property.'),
  );

  // devtools/test handle
  (host as HTMLElement & { seamStack?: unknown }).seamStack = {
    select: (id: string) => { selected = id; draw(); },
    setMode: (m: Mode) => { mode = m; draw(); },
    selected: () => selected,
    card: () => card.textContent,
  };

  draw();
}
