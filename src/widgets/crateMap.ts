// Widget: the crate map — the twelve pinned commonware crates, and what each
// one actually does for us.
//
// Teaching goal: "library, not framework" made concrete. Ten crates are
// imported directly by our code (click each to see what we take from it and
// where); two are pinned only so the whole family moves in lockstep. The
// version chip and the pin policy come from the workspace Cargo.toml, which is
// the source of truth — usage facts verified against lib/consensus/* and
// node/bin at writing time.

import { frame, button, el } from './dom';

interface Crate {
  name: string; // without the commonware- prefix, shown mono
  direct: boolean;
  role: string; // one line on the card
  takes: string; // what we use from it
  where: string; // main sites in our repo
}

const CRATES: Crate[] = [
  {
    name: 'consensus', direct: true,
    role: 'the protocol itself',
    takes: 'The simplex engine (votes, views, timeouts), the marshal and its Inline wrapper, and the traits we implement against them: Application and Reporter. The single biggest dependency in the stack.',
    where: 'lib/consensus/core — stack.rs assembles it, application.rs and committer.rs implement its traits',
  },
  {
    name: 'runtime', direct: true,
    role: 'the universe abstraction',
    takes: 'The traits everything is written against — Clock, Spawner, Storage, Metrics — plus the two runners: tokio for production, deterministic (seeded scheduler, virtual time, audit fingerprint) for simulation. The reason one codebase runs in both universes.',
    where: 'threaded through every consensus crate; the node starts the tokio runner in node/bin',
  },
  {
    name: 'p2p', direct: true,
    role: 'committee networking',
    takes: 'The authenticated network (ed25519 identities checked against the committee list, no discovery) and channel multiplexing. Its simulated sibling with a scriptable oracle is what scenarios run on.',
    where: 'lib/consensus/core/src/stack.rs (channels), node/bin (the live network)',
  },
  {
    name: 'cryptography', direct: true,
    role: 'keys, digests, certificates',
    takes: 'ed25519 for network identity, BLS12-381 for vote signatures and their aggregation into certificates (chapter 5 in library form), sha256 digests, and the certificate-scheme abstraction the engine is generic over.',
    where: 'lib/consensus/core/src/types.rs and schedule.rs; key handling in node/bin',
  },
  {
    name: 'storage', direct: true,
    role: 'durable consensus artifacts',
    takes: 'Prunable archives — one for finalized blocks, one for finality certificates — that marshal reads and writes. (The engine’s vote journal comes through the runtime’s storage trait, same family.)',
    where: 'lib/consensus/core/src/storage.rs',
  },
  {
    name: 'broadcast', direct: true,
    role: 'full blocks travel separately',
    takes: 'The buffered gossip primitive that moves whole blocks between validators — so votes stay 32-byte-small no matter how big blocks get, and the marshal can resolve digests to bodies it already holds.',
    where: 'lib/consensus/core/src/stack.rs',
  },
  {
    name: 'codec', direct: true,
    role: 'byte encodings',
    takes: 'Encode/decode traits for every consensus type that crosses a wire or hits a disk. Our own sovereign formats (lib/wire) are separate and golden-tested — this codec is for the library’s types.',
    where: 'lib/consensus/core (storage.rs, types.rs), lib/consensus/registry',
  },
  {
    name: 'actor', direct: true,
    role: 'component plumbing',
    takes: 'Mailbox/actor machinery the stack’s components talk through; we touch it mainly for Feedback — the acknowledgement type behind "marshal waits for the committer’s ack".',
    where: 'lib/consensus/core (stack.rs, committer.rs), node/bin',
  },
  {
    name: 'parallel', direct: true,
    role: 'execution strategy knob',
    takes: 'A strategy type for work the library could parallelize; the stack instantiates the sequential one. Present tense on purpose — read stack.rs for what is configured today.',
    where: 'lib/consensus/core/src/stack.rs',
  },
  {
    name: 'utils', direct: true,
    role: 'small sharp tools',
    takes: 'Non-zero integer types for configs that must not be zero, ordered maps, acknowledgement plumbing — and union_unique, which builds the version-carrying network namespace from chapter 8’s upgrade story.',
    where: 'lib/consensus/core, node/bin/src/consensus.rs',
  },
  {
    name: 'macros', direct: false,
    role: 'family pin',
    takes: 'Used inside the family’s own crates; our code never imports it directly. Pinned anyway so every commonware crate resolves to the same release.',
    where: 'workspace Cargo.toml only',
  },
  {
    name: 'resolver', direct: false,
    role: 'family pin',
    takes: 'The fetch-from-peers machinery marshal uses for backfill — it reaches us through commonware-consensus rather than by direct import. Pinned for lockstep versioning.',
    where: 'workspace Cargo.toml only (used via marshal)',
  },
];

export function initCrateMap(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'crate_map — the parts we stand on');

  let selected = 'consensus';

  const header = el('div', {
    style: 'padding: 0.75rem 1rem 0; font-size: 0.8rem; color: #8b949e',
  },
    el('span', { class: 'chip', style: 'border-color: var(--accent); color: var(--accent); cursor: default' }, '=2026.5.0'),
    el('span', { style: 'margin-left: 0.5rem' },
      'One version for the whole family, pinned exactly — commonware ships monthly releases with breaking changes, so upgrades are a deliberate chore, never accidental (the policy is a comment in the workspace Cargo.toml).'),
  );
  const grid = el('div', { style: 'display: flex; flex-wrap: wrap; gap: 0.4rem; padding: 0.6rem 1rem 0.25rem' });
  const card = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(header, grid, card);

  function draw(): void {
    grid.replaceChildren(
      ...CRATES.map((c) => {
        const isSel = c.name === selected;
        const b = el('button', {
          type: 'button',
          style: [
            'font-family: var(--mono); font-size: 0.78rem; padding: 0.3rem 0.55rem;',
            `border: 1px ${c.direct ? 'solid' : 'dashed'} ${isSel ? 'var(--accent)' : 'var(--border, #30363d)'};`,
            'border-radius: 6px; background: transparent; cursor: pointer;',
            `color: ${isSel ? 'var(--accent)' : c.direct ? 'var(--text, #e6edf3)' : '#8b949e'};`,
          ].join(' '),
          'aria-pressed': isSel ? 'true' : 'false',
        }, c.name);
        b.addEventListener('click', () => { selected = c.name; draw(); });
        return b;
      }),
    );

    const c = CRATES.find((x) => x.name === selected)!;
    card.replaceChildren(
      el('div', { style: 'margin-bottom: 0.35rem' },
        el('strong', { style: 'font-family: var(--mono); color: var(--accent)' }, `commonware-${c.name}`),
        el('span', { style: 'color: #8b949e' }, ` — ${c.role}`),
        el('span', {
          class: 'chip',
          style: `margin-left: 0.5rem; cursor: default; font-size: 0.68rem; ${c.direct ? '' : 'border-style: dashed; opacity: 0.7'}`,
        }, c.direct ? 'imported directly' : 'transitive only'),
      ),
      el('div', { style: 'margin-bottom: 0.3rem' }, c.takes),
      el('div', { style: 'font-family: var(--mono); font-size: 0.72rem; color: #8b949e' }, `where: ${c.where}`),
    );
  }

  controls.append(button('↺ reset', () => { selected = 'consensus'; draw(); }));

  note.append(
    el('span', {},
      'Ten crates imported directly, two riding along for version lockstep. Notice what’s ', el('strong', {}, 'not'), ' here: ',
      'no block format, no execution, no state storage, no RPC — those never left our codebase.'),
  );

  // devtools/test handle
  (host as HTMLElement & { crateMap?: unknown }).crateMap = {
    select: (name: string) => { selected = name; draw(); },
    card: () => card.textContent,
    crates: () => CRATES.map((c) => c.name),
  };

  draw();
}
