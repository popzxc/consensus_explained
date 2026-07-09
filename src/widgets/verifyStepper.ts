// Widget: the verify-before-vote stepper — what happens between "a digest
// arrives" and "a signature leaves", one station at a time.
//
// The reader arms a lie (or none) and steps a proposal through the follower's
// verification pipeline. Each lie is caught at the station that catches it in
// the real node, with the real verdict vocabulary (Valid / Withhold /
// Invalid) and the real consequence: a withheld vote, a timed-out view, a
// wasted leader turn — and no fault evidence, because content lies die
// silently.
//
// This is a guided diagram, not a simulation: the station order and the
// catch mapping are authored from the code and docs, verified at writing
// time — lib/consensus/execution/src/{env.rs,rules.rs} (two checks in
// sequence: validity rules, then full re-execution) and
// docs/src/consensus/integration.md ("Execute-then-order, verify-before-vote").

import { frame, button, el } from './dom';

type Lie = 'honest' | 'outcome' | 'fees' | 'phantom' | 'forged';

interface Catch {
  verdict: 'Invalid' | 'Withhold';
  text: string;
}

interface Station {
  title: string;
  tag: string;
  desc: string; // what happens here on the honest path
  catches?: Partial<Record<Lie, Catch>>;
}

const STATIONS: Station[] = [
  {
    title: 'the ask',
    tag: 'engine → us',
    desc: 'The engine is running a view and asks: "may I vote for 0x3fa9…?" A digest is 32 bytes of nothing judgeable. Everything below exists to answer this one question honestly.',
  },
  {
    title: 'resolve the digest to a block',
    tag: 'marshal',
    desc: 'The body is already in the broadcast cache, or gets backfilled from a peer. Structure — parent linkage, height contiguity, epoch rules — was enforced by the library before we were even asked. Content is ours to judge.',
  },
  {
    title: 'bound the inputs',
    tag: 'rules.rs',
    desc: 'Cheap checks before expensive ones. The rule families: committee chain constants (chain id, gas and pubdata limits, the fee collector address), the timestamp window, size caps, fee bounds relative to the parent — and byte-for-byte authenticity of every L1-derived input against this node\'s own L1 watcher.',
    catches: {
      fees: {
        verdict: 'Invalid',
        text: 'The block pays fees somewhere other than the committee\'s configured fee collector. Chain constants are uniform by deployment contract, so this is a lying leader, not a tuning difference. Verdict: Invalid — no future knowledge makes this block acceptable.',
      },
      forged: {
        verdict: 'Invalid',
        text: 'The block includes deposit #4217 — and our own L1 watcher saw different bytes for #4217. A committee never takes the leader\'s word for anything that originated outside the chain. Verdict: Invalid.',
      },
      phantom: {
        verdict: 'Withhold',
        text: 'The block cites deposit #4291, which our L1 watcher hasn\'t seen at all. Maybe the leader invented it — or maybe our L1 view simply lags. Verdict: Withhold — "I cannot vouch for this yet." Same withheld vote as Invalid, different label: this is the line between "attack" and "my node lags L1" on an operator\'s screen.',
      },
    },
  },
  {
    title: 'find the parent\'s state',
    tag: 'overlay tree',
    desc: 'Does the overlay tree hold the parent\'s branch? Today: yes, one lookup. After a restart: no — speculative state died with the process, so verification walks the ancestry down to the first block whose state we do hold and re-executes forward. Lost speculation is rebuilt, never waited for.',
  },
  {
    title: 're-execute everything',
    tag: 'the VM',
    desc: 'The production VM runs every transaction against the parent branch\'s overlay view. This is the expensive step, and it sits on the vote path on purpose — it is the one check vote-counting can never replace.',
  },
  {
    title: 'compare outcomes, bit for bit',
    tag: 'env.rs',
    desc: 'Our computed outcome against the proposal\'s declared commitment — the block output hash, the header fields. Equality here is what a vote is about to mean.',
    catches: {
      outcome: {
        verdict: 'Invalid',
        text: 'We computed 0x8c41…; the proposal declares 0x77b2…. The leader executed differently than it claims — or didn\'t execute at all. The mismatch is logged with the full block kept for forensics, and the vote is withheld.',
      },
    },
  },
  {
    title: 'the signature',
    tag: 'BLS',
    desc: 'Only now does the BLS key sign a notarize vote. Everything chapter 5 taught you about certificates begins here — after execution, never before. The node vouches only for what it has itself recomputed.',
  },
];

const LIES: { id: Lie; label: string }[] = [
  { id: 'honest', label: 'an honest block' },
  { id: 'outcome', label: '😈 claim a false outcome' },
  { id: 'fees', label: '😈 redirect the fees' },
  { id: 'phantom', label: '😈 cite a deposit L1 hasn\'t shown' },
  { id: 'forged', label: '😈 forge a deposit\'s bytes' },
];

const CONSEQUENCE =
  'Cost to the chain: one view timeout. Cost to the leader: a wasted turn — chapter 4\'s failure unit, now with machinery. Evidence produced: none. Content lies die silently; "no fault evidence" never means "no attack".';

export function initVerifyStepper(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'verify_before_vote — no signature without re-execution');

  let lie: Lie = 'honest';
  let at = 0; // current station index
  let caughtAt = -1; // station index where the armed lie was caught (-1 = not yet)

  const list = el('div', { style: 'padding: 0.6rem 1rem 0.25rem; display: flex; flex-direction: column; gap: 0.3rem' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(list, panel);

  const catchFor = (i: number): Catch | undefined => STATIONS[i]!.catches?.[lie];

  function draw(): void {
    list.replaceChildren(
      ...STATIONS.map((s, i) => {
        const isActive = i === at && caughtAt === -1;
        const isCaught = i === caughtAt;
        const passed = i < at || (caughtAt === -1 && at >= STATIONS.length);
        const c = catchFor(i);
        const mark = isCaught ? '✗' : passed ? '✓' : isActive ? '▶' : '○';
        const color = isCaught
          ? (c?.verdict === 'Withhold' ? 'var(--gold)' : 'var(--danger)')
          : passed ? 'var(--ok)' : isActive ? 'var(--accent)' : '#484f58';
        return el('div', {
          style: [
            'display: flex; gap: 0.6rem; align-items: baseline; font-size: 0.83rem;',
            `padding: 0.3rem 0.6rem; border-radius: 6px; border: 1px solid ${isActive || isCaught ? color : 'transparent'};`,
            `opacity: ${i > at && !isCaught ? 0.55 : 1};`,
          ].join(' '),
        },
          el('span', { style: `font-family: var(--mono); color: ${color}; min-width: 1.1rem` }, mark),
          el('span', { style: `font-weight: ${isActive || isCaught ? 600 : 400}` }, `${i + 1}. ${s.title}`),
          el('span', { style: 'font-family: var(--mono); font-size: 0.68rem; color: #8b949e; margin-left: auto' }, s.tag),
        );
      }),
    );

    if (caughtAt >= 0) {
      const c = catchFor(caughtAt)!;
      const vColor = c.verdict === 'Withhold' ? 'var(--gold)' : 'var(--danger)';
      panel.replaceChildren(
        el('div', { style: 'margin-bottom: 0.35rem' },
          el('strong', { style: `color: ${vColor}` }, `✗ caught at station ${caughtAt + 1} — verdict: ${c.verdict}`)),
        el('div', { style: 'margin-bottom: 0.4rem' }, c.text),
        el('div', { style: 'color: #8b949e' }, CONSEQUENCE),
      );
    } else if (at >= STATIONS.length) {
      panel.replaceChildren(
        el('div', { style: 'margin-bottom: 0.35rem' },
          el('strong', { style: 'color: var(--ok)' }, '✓ notarize vote signed')),
        el('div', {},
          'Seven stations, one signature, zero trust extended. If a quorum of validators just did the same, this block is one finalize round away from forever — and every one of them recomputed it first.'),
      );
    } else {
      const s = STATIONS[at]!;
      panel.replaceChildren(
        el('div', { style: 'margin-bottom: 0.35rem' },
          el('strong', { style: 'color: var(--accent)' }, `station ${at + 1}: ${s.title}`)),
        el('div', {}, s.desc),
      );
    }
    syncButtons();
  }

  function step(): void {
    if (caughtAt >= 0 || at >= STATIONS.length) return;
    if (catchFor(at)) {
      caughtAt = at;
    } else {
      at += 1;
    }
    draw();
  }

  function restart(withLie: Lie): void {
    lie = withLie;
    at = 0;
    caughtAt = -1;
    draw();
  }

  const lieBtns = LIES.map((l) => button(l.label, () => restart(l.id)));
  const stepBtn = button('▶ step', step, 'primary');

  function syncButtons(): void {
    lieBtns.forEach((b, i) => {
      const mine = LIES[i]!.id === lie;
      b.className = mine ? (LIES[i]!.id === 'honest' ? 'primary' : 'danger') : '';
    });
    stepBtn.disabled = caughtAt >= 0 || at >= STATIONS.length;
  }

  controls.append(...lieBtns, stepBtn, button('↺ restart', () => restart(lie)));

  note.append(
    el('span', {},
      'Execution comes before any signature, every time — ',
      el('strong', {}, 'the node vouches only for what it has itself recomputed'),
      '. That ordering is the load-bearing security decision of the whole integration.'),
  );

  // devtools/test handle
  (host as HTMLElement & { verifyStepper?: unknown }).verifyStepper = {
    setLie: (l: Lie) => restart(l),
    step,
    state: () => ({ lie, at, caughtAt }),
    panel: () => panel.textContent,
  };

  draw();
}
