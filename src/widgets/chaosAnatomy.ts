// Widget: the chaos rig, one soak at a time — driver, watcher, and the
// expectation journal between them.
//
// A stepper through a representative soak. The load-bearing idea to install:
// the driver journals what it broke and what liveness it therefore expects
// BEFORE the fault lands, and the watcher checks the committee against that
// journal — which is what makes "the driver took quorum away" distinguishable
// from "the chain stalled unexplained". The toggle replays the same soak with
// a real bug hiding in it, so the reader sees a finding freeze the scene.
//
// This is a guided diagram (authored, not simulated): the timeline is
// representative, its semantics verified against tools/chaos/README.md and
// docs/src/consensus/testing.md at writing time.

import { frame, button, el, svg } from './dom';

type VState = 'up' | 'killed' | 'partitioned' | 'dead';

interface Step {
  title: string;
  validators: [VState, VState, VState, VState];
  journal: string[]; // cumulative driver-journal lines up to and including this step
  watcher: { text: string; kind: 'ok' | 'expected' | 'finding' | 'none' };
  narration: string;
}

const J0 = 'seed 1 → schedule derived; reruns replay the experiment (not the execution)';
const J1 = 'kill validator-2 · healthy_after: 3 · liveness expected: yes';
const J2 = 'heal validator-2 · healthy_after: 4 · liveness expected: yes';
const J3 = 'partition 2|2 (sanctioned outage) · healthy_after: 2 · liveness expected: no';
const J4 = 'heal partition · healthy_after: 4 · liveness expected: yes';

function cleanSteps(): Step[] {
  return [
    {
      title: 'the setup',
      validators: ['up', 'up', 'up', 'up'],
      journal: [J0],
      watcher: { text: 'watching: hash agreement · height monotonicity · progress vs expectations · evidence counters · process deaths · a log oracle', kind: 'none' },
      narration:
        'Four validators and a local L1, in containers, built from the production image. One seed derives the whole fault schedule — kills, freezes, partitions, packet loss — so the experiment replays exactly. The system\'s responses will not (real kernels, real time); that asymmetry is the point.',
    },
    {
      title: 'the driver breaks something — and journals it first',
      validators: ['up', 'up', 'killed', 'up'],
      journal: [J0, J1],
      watcher: { text: 'tick: hashes agree at common height · heights monotone · progress observed (expected: yes) · evidence 0 · deaths: validator-2, accounted for', kind: 'ok' },
      narration:
        'kill -9 to validator-2. The order of operations is the design: the expectation — three healthy, liveness still expected — is journaled before the signal is sent. The watcher never has to guess whether an outage was injected; it reads the journal.',
    },
    {
      title: 'a sanctioned outage: quorum deliberately broken',
      validators: ['partitioned', 'partitioned', 'up', 'up'],
      journal: [J0, J1, J2, J3],
      watcher: { text: 'tick: no progress observed — journal says liveness expected: no → matches expectation, not a finding', kind: 'expected' },
      narration:
        'Validator-2 was healed; now the network splits 2|2. No side has a quorum of 3, so nothing can conclude — and the watcher sees the stall, checks the journal, and stays quiet. Without the expectation journal, every injected outage would look identical to a real one; with it, silence has a signature.',
    },
    {
      title: 'heal, and load under fire',
      validators: ['up', 'up', 'up', 'up'],
      journal: [J0, J1, J2, J3, J4],
      watcher: { text: 'tick: chain resumed on its own · transfers flowing (senders funded via real L1 deposits) · hash agreement re-checked under traffic', kind: 'ok' },
      narration:
        'The partition heals; the chain resumes with no operator help. Meanwhile the load generator has been streaming real transfers through the committee the whole time — so the strongest check, identical hashes on every validator, is being asserted under fire, not in a quiet room.',
    },
    {
      title: 'a clean exit',
      validators: ['up', 'up', 'up', 'up'],
      journal: [J0, J1, J2, J3, J4, 'duration reached · heal everything · exit 0'],
      watcher: { text: 'final: dozens of actions, zero findings, every sender\'s last transaction confirmed', kind: 'ok' },
      narration:
        'The soak ends: heal-on-exit, statistics, exit 0. Hold the epistemology honestly — a clean soak is evidence, not proof. Tomorrow\'s seed draws a different schedule, and the rig\'s job is to keep looking for the run that isn\'t clean.',
    },
  ];
}

function buggySteps(): Step[] {
  const s = cleanSteps();
  s[4] = {
    title: 'a finding freezes the scene',
    validators: ['up', 'dead', 'up', 'up'],
    journal: [J0, J1, J2, J3, J4, '— no entry for validator-1 —'],
    watcher: { text: 'tick: validator-1 is not running — the journal has no entry saying it should be → finding: unexpected death', kind: 'finding' },
    narration:
      'Same soak, but this time a real bug was hiding: validator-1 just died on its own (say, a teardown race that only fires one restart in fifty). The journal has no entry covering it — so this is a finding. The rig stops healing immediately, captures the scene — the expectation journal, findings.json, every container\'s logs — and exits nonzero. Then the human loop starts: reproduce, understand, and pin it as a deterministic regression at the lowest layer that can express it. The rig discovers; the lower rungs pin.',
  };
  return s;
}

const VSTYLE: Record<VState, { label: string; style: string }> = {
  up: { label: 'up', style: 'border: 1px solid var(--border, #30363d);' },
  killed: { label: 'killed (journaled)', style: 'border: 1px dashed #8b949e; opacity: 0.55;' },
  partitioned: { label: 'partitioned (journaled)', style: 'border: 1px dashed var(--gold); opacity: 0.7;' },
  dead: { label: 'dead — no journal entry', style: 'border: 1px solid var(--danger);' },
};

const WSTYLE = {
  ok: 'var(--accent)',
  expected: 'var(--gold)',
  finding: 'var(--danger)',
  none: '#8b949e',
} as const;

export function initChaosAnatomy(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'one_soak — driver, journal, watcher');

  let buggy = false;
  let steps = cleanSteps();
  let at = 0;

  const header = el('div', { style: 'padding: 0.7rem 1rem 0.2rem; font-weight: 600; font-size: 0.9rem' });
  const timelineBox = el('div', { style: 'padding: 0 0.4rem' });
  const strip = el('div', { style: 'padding: 0 1rem 0.4rem; display: flex; gap: 0.4rem; flex-wrap: wrap' });
  const journalBox = el('div', { style: 'margin: 0 1rem 0.4rem; padding: 0.45rem 0.7rem; border: 1px solid var(--border, #30363d); border-radius: 8px; font-family: var(--mono); font-size: 0.7rem; color: #8b949e' });
  const watcherBox = el('div', { style: 'margin: 0 1rem 0.5rem; padding: 0.45rem 0.7rem; border-radius: 8px; font-family: var(--mono); font-size: 0.72rem' });
  const narration = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(header, timelineBox, strip, journalBox, watcherBox, narration);

  // ---- the soak timeline: hours of wall-clock, one thin axis ---------------
  // Each marker is a driver action at its journal moment; the current step's
  // reach is bright, the future dim. In the buggy replay the end of the axis
  // is the finding — and everything after it is frozen for capture, drawn
  // exactly as the rig leaves it.
  const MARKS: { x: number; label: string; step: number; kind: 'plain' | 'sanctioned' }[] = [
    { x: 40, label: 'seed', step: 0, kind: 'plain' },
    { x: 116, label: 'kill', step: 1, kind: 'plain' },
    { x: 186, label: 'heal', step: 2, kind: 'plain' },
    { x: 248, label: '2|2', step: 2, kind: 'sanctioned' },
    { x: 318, label: 'heal', step: 3, kind: 'plain' },
  ];
  function drawTimeline(): void {
    const kids: SVGElement[] = [];
    const mono = 'var(--mono)';
    const endX = 420;
    kids.push(svg('line', { x1: 24, y1: 18, x2: 448, y2: 18, stroke: '#484f58', 'stroke-width': 1 }));
    // The caption row sits below the marker-label row — they must not share y.
    kids.push(svg('text', { x: 24, y: 48, fill: '#8b949e', 'font-size': 8, 'font-family': mono }, 'hours of wall-clock, under load →'));
    for (const m of MARKS) {
      const reached = at >= m.step;
      const color = m.kind === 'sanctioned' ? 'var(--gold)' : '#8b949e';
      kids.push(svg('line', { x1: m.x, y1: 12, x2: m.x, y2: 24, stroke: color, 'stroke-width': 1.4, opacity: reached ? 1 : 0.35 }));
      kids.push(svg('text', { x: m.x, y: 34, 'text-anchor': 'middle', fill: color, 'font-size': 8.5, 'font-family': mono, opacity: reached ? 1 : 0.35 }, m.label));
    }
    const atEnd = at === steps.length - 1;
    if (buggy) {
      // the unexpected death: a marker no journal entry covers
      kids.push(svg('text', { x: endX, y: 34, 'text-anchor': 'middle', fill: 'var(--danger)', 'font-size': 8.5, 'font-family': mono, opacity: atEnd ? 1 : 0.35 }, '✖ finding'));
      kids.push(svg('line', { x1: endX, y1: 12, x2: endX, y2: 24, stroke: 'var(--danger)', 'stroke-width': 1.6, opacity: atEnd ? 1 : 0.35 }));
      if (atEnd) {
        kids.push(svg('rect', { x: endX, y: 8, width: 448 - endX, height: 20, fill: 'color-mix(in srgb, var(--danger) 10%, transparent)', stroke: 'var(--danger)', 'stroke-width': 0.8, 'stroke-dasharray': '3 2' }));
        kids.push(svg('text', { x: 448, y: 48, 'text-anchor': 'end', fill: 'var(--danger)', 'font-size': 8, 'font-family': mono }, 'frozen for capture — no more healing'));
      }
    } else {
      kids.push(svg('text', { x: endX, y: 34, 'text-anchor': 'middle', fill: '#8b949e', 'font-size': 8.5, 'font-family': mono, opacity: atEnd ? 1 : 0.35 }, 'exit 0'));
      kids.push(svg('line', { x1: endX, y1: 12, x2: endX, y2: 24, stroke: '#8b949e', 'stroke-width': 1.4, opacity: atEnd ? 1 : 0.35 }));
    }
    timelineBox.replaceChildren(svg('svg', {
      viewBox: '0 0 470 52',
      role: 'img',
      'aria-label': 'Soak timeline: driver actions as ticks on a wall-clock axis — seed, kill, heal, a sanctioned 2-2 partition, heal — ending in exit 0 on a clean run, or in a finding that freezes the scene on the buggy one.',
      style: 'width: 100%; height: auto; display: block',
    }, ...kids));
  }

  function draw(): void {
    drawTimeline();
    const s = steps[at]!;
    header.textContent = `step ${at + 1}/${steps.length} — ${s.title}`;
    strip.replaceChildren(
      ...s.validators.map((v, i) => {
        const st = VSTYLE[v];
        return el('span', { style: `padding: 0.25rem 0.55rem; border-radius: 6px; font-family: var(--mono); font-size: 0.72rem; ${st.style}` },
          `validator-${i} · ${st.label}`);
      }),
    );
    journalBox.replaceChildren(
      el('div', { style: 'color: var(--text, #e6edf3); margin-bottom: 0.2rem' }, 'driver\'s expectation journal'),
      ...s.journal.map((l) => el('div', {}, `· ${l}`)),
    );
    const wc = WSTYLE[s.watcher.kind];
    watcherBox.setAttribute('style',
      `margin: 0 1rem 0.5rem; padding: 0.45rem 0.7rem; border-radius: 8px; font-family: var(--mono); font-size: 0.72rem; border: 1px solid ${wc}; color: ${wc}`);
    watcherBox.textContent = `watcher — ${s.watcher.text}`;
    narration.textContent = s.narration;

    backBtn.disabled = at === 0;
    nextBtn.disabled = at === steps.length - 1;
    modeBtn.textContent = buggy ? '☀ run it clean instead' : '😈 hide a real bug in the run';
    modeBtn.className = buggy ? 'danger' : '';
  }

  const backBtn = button('◀ back', () => { at = Math.max(0, at - 1); draw(); });
  const nextBtn = button('▶ next', () => { at = Math.min(steps.length - 1, at + 1); draw(); }, 'primary');
  const modeBtn = button('', () => {
    buggy = !buggy;
    steps = buggy ? buggySteps() : cleanSteps();
    at = 0;
    draw();
  });
  controls.append(backBtn, nextBtn, modeBtn, button('↺ reset', () => {
    buggy = false; steps = cleanSteps(); at = 0; draw();
  }));

  note.append(
    el('span', {},
      'The journal is the whole trick: ', el('strong', {}, 'expectations are written before faults land'),
      ', so the watcher can tell an injected outage from a real one — and a finding freezes the scene instead of healing it away.'),
  );

  // devtools/test handle
  (host as HTMLElement & { chaosAnatomy?: unknown }).chaosAnatomy = {
    go: (i: number) => { at = Math.max(0, Math.min(steps.length - 1, i)); draw(); },
    setBuggy: (b: boolean) => { buggy = b; steps = buggy ? buggySteps() : cleanSteps(); at = 0; draw(); },
    at: () => at,
    narration: () => narration.textContent,
    watcher: () => watcherBox.textContent,
  };

  draw();
}
