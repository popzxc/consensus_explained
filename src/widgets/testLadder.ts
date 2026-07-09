// Widget: the test ladder — six rungs, each with a focus and a deliberate
// blind spot.
//
// Click a rung to see what it runs on, what it proves, what it deliberately
// cannot see, and when it runs. The teaching point is the shape: every rung's
// blind spot is the next rung's focus, and the sorting rule ("if a case can
// be expressed at a lower layer, it must be") keeps the pyramid honest.
//
// Authored from docs/src/consensus/testing.md (the layer table and its
// contracts) plus the smoke test's own module doc
// (lib/consensus/core/tests/simplex_smoke.rs), verified at writing time.

import { frame, button, el } from './dom';

interface Rung {
  name: string;
  tag: string;
  runsOn: string;
  proves: string;
  blind: string;
  cadence: string;
}

const RUNGS: Rung[] = [
  {
    name: 'smoke',
    tag: 'does the library even turn?',
    runsOn: 'the raw commonware engine under the deterministic runtime — digests only, no marshal, no node, a trivial on-purpose "chain"',
    proves: 'the pinned library version runs inside this workspace at all: engine wired end-to-end (certificate scheme, leader election, the p2p channels, journal partitions, the integration traits), five validators finalize with no forks and no evidence, and the runtime is bit-exact per seed',
    blind: 'everything ours — real blocks, verification, dissemination, ordered delivery. It proves the floor exists, nothing above it.',
    cadence: 'every pull request',
  },
  {
    name: 'unit',
    tag: 'pure logic, zero machinery',
    runsOn: 'plain Rust, one component at a time',
    proves: 'validity-rule tables, codecs and golden wire fixtures (released bytes, pinned byte-for-byte), startup-guard matrices, overlay bookkeeping',
    blind: 'anything cross-node. A perfect rules table says nothing about four validators disagreeing.',
    cadence: 'every pull request',
  },
  {
    name: 'simulation (DST)',
    tag: 'the primary surface',
    runsOn: 'the production consensus stack — engine, marshal, journals, backfill — over the deterministic runtime and a scripted in-memory network; optionally the real VM over in-memory state',
    proves: 'whole committees: safety, liveness, recovery, byzantine handling (wire-level and application-level), and per-validator state equality. Every scenario runs twice per seed and the audit fingerprints must match — nondeterminism fails loudly instead of flaking',
    blind: 'real sockets, real disks, process boundaries, RPC, configuration files. Nothing that needs a genuine kernel.',
    cadence: 'every pull request (each scenario\'s own seed set); nightly at depth (a wider seed sweep across the whole corpus)',
  },
  {
    name: 'integration (L3)',
    tag: 'the wiring layer',
    runsOn: 'real nodes in-process: RocksDB, real consensus networking, a local L1, the actual config machinery',
    proves: 'wiring truths — boot, configuration, restarts over real storage, RPC surfaces, settlement, and the drills: migration, committee change, settlement failover. Asserts with generous poll-until bounds, never timing-tuned sleeps',
    blind: 'byzantine behavior, partitions, adverse timing — deliberately. Anything expressible in simulation must live there instead; an integration test that could have been a scenario is a review finding.',
    cadence: 'every pull request (its own lane)',
  },
  {
    name: 'chaos rig',
    tag: 'the fuzzer for operational reality',
    runsOn: 'containers built from the production image, a seeded fault driver (kill, stop, freeze, partition, packet loss and delay), real wall-clock hours, real transaction load',
    proves: 'nothing, permanently — it hunts. Its territory is the failure space nobody modeled: teardown races, rate and drift interactions, leaks, recovery paths that only exist after real time has passed. Findings are triaged by a human and pinned as deterministic regressions at the lowest layer that can express them',
    blind: 'nothing by category — but it discovers rather than pins, so it never gates anything. Telescope, not gate: it has no place in CI.',
    cadence: 'human-run soaks — hours to days, on a workstation or a dedicated box',
  },
  {
    name: 'staging',
    tag: 'the dress rehearsal',
    runsOn: 'a real deployment',
    proves: 'latency distributions, operational procedures, runbooks — the things that only mean something with real infrastructure and real distance between machines',
    blind: 'nothing and everything: it sees reality, at reality\'s pace, with reality\'s reproducibility (none).',
    cadence: 'continuously, by existing',
  },
];

export function initTestLadder(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'test_ladder — six rungs, six blind spots');

  let selected = 0;

  const ladder = el('div', { style: 'padding: 0.7rem 1rem 0.25rem; display: flex; flex-direction: column-reverse; gap: 0.3rem' });
  const card = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(ladder, card);

  function draw(): void {
    ladder.replaceChildren(
      ...RUNGS.map((r, i) => {
        const isSel = i === selected;
        const b = el('button', {
          type: 'button',
          style: [
            'display: flex; justify-content: space-between; gap: 0.8rem; align-items: baseline; flex-wrap: wrap;',
            `width: ${88 - i * 6}%; text-align: left; font-size: 0.83rem; padding: 0.4rem 0.7rem;`,
            `border: 1px solid ${isSel ? 'var(--accent)' : 'var(--border, #30363d)'}; border-radius: 7px;`,
            `background: ${isSel ? 'var(--panel-2, #1c2129)' : 'transparent'}; cursor: pointer;`,
            `color: ${isSel ? 'var(--accent)' : 'var(--text, #e6edf3)'};`,
          ].join(' '),
          'aria-pressed': isSel ? 'true' : 'false',
        },
          el('span', { style: isSel ? 'font-weight: 600' : '' }, `${i + 1}. ${r.name}`),
          el('span', { style: 'font-family: var(--mono); font-size: 0.68rem; color: #8b949e' }, r.tag),
        );
        b.addEventListener('click', () => { selected = i; draw(); });
        return b;
      }),
    );

    const r = RUNGS[selected]!;
    const row = (label: string, text: string): HTMLElement =>
      el('div', { style: 'margin-bottom: 0.35rem' },
        el('span', { style: 'font-family: var(--mono); font-size: 0.72rem; color: #8b949e' }, `${label} · `),
        text);
    card.replaceChildren(
      el('div', { style: 'margin-bottom: 0.4rem' },
        el('strong', { style: 'color: var(--accent)' }, r.name),
        el('span', { style: 'color: #8b949e' }, ` — ${r.tag}`)),
      row('runs on', r.runsOn),
      row('proves', r.proves),
      row('deliberately cannot see', r.blind),
      row('when it runs', r.cadence),
    );
  }

  controls.append(button('↺ reset', () => { selected = 0; draw(); }));

  note.append(
    el('span', {},
      'Read the "cannot see" lines top to bottom: ', el('strong', {}, 'each rung\'s blind spot is the next rung\'s job'),
      '. The sorting rule keeps it honest — a case that fits a lower rung must live there.'),
  );

  // devtools/test handle
  (host as HTMLElement & { testLadder?: unknown }).testLadder = {
    select: (i: number) => { selected = Math.max(0, Math.min(RUNGS.length - 1, i)); draw(); },
    card: () => card.textContent,
    rungs: () => RUNGS.length,
  };

  draw();
}
