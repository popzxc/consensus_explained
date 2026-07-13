// Widget: the trust ladder — the stack beneath the guarantees.
//
// Chapter 9's test-ladder sorted *bugs* by the cheapest rung that catches
// them; this one sorts *beliefs*. Each rung is a layer the running chain
// stands on — our glue, the library, the algorithm, the model's assumptions,
// and (beside the stack) the shared state-transition spec. Each card states
// what we take on trust, why we believe it, and which instrument watches it.
// The break-it is the "⚠ suppose it breaks" button on every rung: pull all
// five and discover there is no silent one — and exactly one boundary no
// instrument moves (the arithmetic itself, drawn back in chapter 2). Facts
// verified at writing time against docs/src/consensus/{testing,upgrading,
// disaster}.md and lib/consensus/core/src/conformance.rs.

import { frame, button, el } from './dom';

interface Rung {
  name: string;
  oneliner: string; // row label, next to the name
  believe: string; // what we take on trust
  why: string; // why we believe it
  watch: string; // what watches it
  breaks: string; // "suppose it breaks" narration
  beside?: boolean; // drawn offset: not below consensus, next to it
}

const RUNGS: Rung[] = [
  {
    name: 'our glue',
    oneliner: 'the adapters we wrote',
    believe: 'Our integration honors the contracts the engine assumes: commit delivery absorbed at-least-once (redelivered blocks are no-ops, never panics), heights spoken era-relative (the anchor is zero), digests meaning one block forever.',
    why: 'It\'s the smallest surface we could build — two traits and an execution environment (chapter 6) — and it ships test-first (chapter 9).',
    watch: 'The conformance surface: the contract stated once as executable checks that every environment runs against itself — the mock, the real-STF simulation env, and the production node env alike. Around it, the whole simulation corpus and the integration wiring tests.',
    breaks: 'This rung has already broken — before launch, which is the point of the story. An operational review hammering the real node outside the test suite caught the production implementation violating both contract clauses (redelivery mishandled, heights answered chain-absolute) while every simulation stayed green — the sims are the model, so precisely where production must match them, they cannot check it. The fix made the contract itself executable; production now runs it in its own suite, so a regression is caught at unit-test time, on the pull request. And the timing was the payoff: caught pre-launch, both bugs arrived together, with reproducers. In production they would have arrived one at a time, under conditions nobody could replay.',
  },
  {
    name: 'the library',
    oneliner: 'commonware\'s engine, runtime, p2p, journals',
    believe: 'The pinned library implements Simplex correctly, and the runtime, networking, and storage under it do what they say.',
    why: 'It\'s built deterministic-first (chapter 6\'s whole argument), we pin the exact version we tested, and upstream publishes its own per-primitive stability levels — their site, not this guide, is the source of truth for the library\'s maturity and audit status.',
    watch: 'We treat it as suspect input, not gospel: the smoke test proves the pinned version even turns; the simulation corpus drives their engine through our committees across thousands of seeds; the replay gate reopens their on-disk formats after every bump; and the findings register keeps every known wart executable — an ignored reproducer, a log allowance, a drill — re-judged against every new release.',
    breaks: 'A library bug lands on chapter 9\'s ladder at whichever rung can see its shape — most at pull-request time in the simulation corpus, the timing-and-teardown kind in the upgrade soak. What escapes to a soak gets reproduced, registered, worked around executably, and re-tried at the next upgrade; a workaround must not outlive its wart. The register is what makes upstream bugs cumulative knowledge instead of recurring surprises.',
  },
  {
    name: 'the algorithm',
    oneliner: 'Simplex, the protocol itself',
    believe: 'Safety and liveness follow from the model: no two conflicting finalizations ever, progress once the network settles down — both with up to f corrupt members.',
    why: 'Pen-and-paper proofs in the published paper — reviewed math, in the open, for a protocol short enough to audit (that was chapter 3\'s whole thesis). Not machine-checked. And a proof covers the protocol on paper, never any implementation of it.',
    watch: 'Nothing of ours re-proves the math. What we watch are its observable consequences: every simulation scenario and the chaos watcher assert the theorems\' outputs — identical hashes everywhere, finality never moving backward — across every fault schedule we can compose.',
    breaks: 'A safety flaw would be loud twice over: hash agreement fails on a committee whose own certificates prove it was honest — reproducible evidence indicting the protocol layer itself. A liveness flaw would surface as unexplained stalls, inside alarms that already exist. Either way the failure is observable and attributable; what no test can do is prove the flaw absent — that assurance lives in the proof, which is exactly why this rung is on the ladder.',
  },
  {
    name: 'the model',
    oneliner: 'what the proof assumes',
    believe: 'At most f of n members corrupt. Messages eventually delivered. Signatures unforgeable. Keys in the hands they were issued to.',
    why: 'It\'s the standard model of four decades of BFT literature (chapter 3) — and because every operational chapter of this guide has been servicing it: the arithmetic, the ceremonies, the alarms.',
    watch: 'Each assumption has an operational face: evidence counters catch a corrupt member the moment it equivocates (chapter 8\'s one adversary alarm); a misbehaving network degrades liveness only — stall, never fork (chapter 2\'s asymmetry); key custody is the registry\'s proof-of-possession ceremony and never-reused identities (chapter 11); the curves are the ones the wider industry stakes value on (chapter 5).',
    breaks: 'Here is the honest edge: more than f coordinated corruptions can fork the chain, and no instrument in this guide prevents it. The arithmetic is the boundary — drawn in chapter 2, never moved since. What survives even that: certificates. A beyond-budget fork produces signed, conflicting finalizations — attributable forever, deniable never. Prevention past the boundary is people, not software: operator diversity, custody discipline, the registry ceremony.',
  },
  {
    name: 'the shared spec',
    oneliner: 'the one STF build everyone runs',
    beside: true,
    believe: 'The single state-transition build every validator runs actually computes the spec.',
    why: 'Chapter 9\'s harness tests it relentlessly — but every validator replicates the same binary, so the committee can never catch its bugs: agreement is replication, not diversity.',
    watch: 'The proving stack — the one independent implementation in the loop — rendering its verdict at settlement time. Late, by construction: which is why detection depth got its own chapter.',
    breaks: 'Chapter 12, in full: finalized-but-will-not-settle, one triage question, four classes, remedies priced from time up to finalized blocks. This is the quietest failure in the stack before settlement — the reason the canary\'s depth is a safety parameter, and the reason this card sits beside the ladder rather than on it: it fails sideways, not downward.',
  },
];

export function initTrustLadder(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'trust_ladder — the stack beneath the guarantees');

  let selected = 0;
  const pulled = new Set<number>();

  const cap = el('div', {
    style: 'margin: 0.7rem 1rem 0.15rem; padding: 0.4rem 0.8rem; border: 1px dashed #8b949e; border-radius: 8px; font-family: var(--mono); font-size: 0.72rem; color: #8b949e; text-align: center',
  }, 'your running chain — every guarantee in this guide');
  const rows = el('div', { style: 'padding: 0 1rem; display: flex; flex-direction: column; gap: 0.3rem' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  const closing = el('div', { style: 'padding: 0 1rem 0.5rem; font-size: 0.82rem; line-height: 1.55; display: none' });
  stage.append(cap, rows, panel, closing);

  function field(label: string, text: string): HTMLElement {
    return el('div', { style: 'margin-bottom: 0.4rem' },
      el('div', { style: 'font-family: var(--mono); font-size: 0.68rem; color: #8b949e; margin-bottom: 0.1rem' }, label),
      el('div', {}, text),
    );
  }

  function draw(): void {
    rows.replaceChildren(
      ...RUNGS.map((r, i) => {
        const isSel = i === selected;
        const isPulled = pulled.has(i);
        const b = el('button', {
          type: 'button',
          style: [
            'width: 100%; text-align: left; display: flex; gap: 0.6rem; align-items: baseline; flex-wrap: wrap',
            r.beside ? 'margin-left: 1.4rem; width: calc(100% - 1.4rem); border-style: dashed' : '',
            isSel ? 'border-color: var(--accent)' : '',
          ].filter(Boolean).join('; '),
          'aria-pressed': isSel ? 'true' : 'false',
        },
          el('span', { style: `font-weight: 600; color: ${isSel ? 'var(--accent)' : 'inherit'}` },
            `${r.beside ? '⤷ beside' : `rung ${RUNGS.length - 1 - i}`} · ${r.name}`),
          el('span', { style: 'font-size: 0.78rem; color: #8b949e' }, r.oneliner),
          isPulled ? el('span', { style: 'font-family: var(--mono); font-size: 0.68rem; color: var(--gold)' }, '⚠ pulled') : '',
        );
        b.addEventListener('click', () => { selected = i; draw(); });
        return b;
      }),
    );

    const r = RUNGS[selected]!;
    const pullBtn = button('⚠ suppose it breaks', () => { pulled.add(selected); draw(); }, 'danger');
    pullBtn.disabled = pulled.has(selected);
    panel.replaceChildren(
      el('div', { style: 'margin-bottom: 0.45rem' },
        el('strong', { style: 'color: var(--accent)' }, r.name),
        el('span', { style: 'color: #8b949e' }, ` — ${r.oneliner}`)),
      field('what we take on trust', r.believe),
      field('why we believe it', r.why),
      field('what watches it', r.watch),
      pulled.has(selected)
        ? el('div', { style: 'padding: 0.35rem 0 0.1rem 0.4rem; border-left: 2px solid var(--gold); margin: 0.3rem 0 0.1rem 0.2rem' },
            el('div', { style: 'font-family: var(--mono); font-size: 0.68rem; color: var(--gold); margin-bottom: 0.1rem' }, 'suppose it breaks'),
            el('div', {}, r.breaks))
        : el('div', {}, pullBtn),
    );

    if (pulled.size === RUNGS.length) {
      closing.style.display = 'block';
      closing.replaceChildren(
        el('strong', { style: 'color: var(--ok)' }, 'All five pulled, none silent. '),
        el('span', {},
          'Every failure in this stack has a watcher and a wake — what varies is when it fires and what the morning costs. ' +
          'And one boundary no instrument moves: the arithmetic. Inside it, everything is watched; past it, certificates can only make history honest. ' +
          'That line was drawn in chapter 2 — and the whole system above it exists so you never learn where it is the hard way.'),
      );
    } else {
      closing.style.display = 'none';
    }

    progress.textContent = `rungs pulled: ${pulled.size}/${RUNGS.length}`;
  }

  const progress = el('span', { style: 'font-family: var(--mono); font-size: 0.72rem; color: #8b949e; align-self: center' });
  controls.append(
    button('↺ reset', () => { selected = 0; pulled.clear(); draw(); }),
    progress,
  );

  note.append(
    el('span', {},
      'Click a rung to read its card; ', el('strong', {}, 'suppose it breaks'), ' is the game — ',
      'try to find a rung whose failure would be silent.'),
  );

  // devtools/test handle
  (host as HTMLElement & { trustLadder?: unknown }).trustLadder = {
    select: (i: number) => { selected = Math.max(0, Math.min(RUNGS.length - 1, i)); draw(); },
    pull: () => { pulled.add(selected); draw(); },
    pulledCount: () => pulled.size,
    panel: () => panel.textContent,
    closing: () => (closing.style.display === 'none' ? '' : closing.textContent),
    rows: () => RUNGS.length,
  };

  draw();
}
