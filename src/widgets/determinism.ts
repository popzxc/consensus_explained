// Widget: the twin timelines — determinism you can try (and fail) to break.
//
// Two complete simplex committees run headlessly, side by side, through twelve
// virtual seconds of a lossy network. Every protocol event goes into a trace,
// and a rolling fingerprint is computed over the traces — deliberately the same
// shape as the audit fingerprint commonware's deterministic runtime keeps and
// the repo's test harness compares between the two runs of every seed.
//
// Same seed: identical traces, identical fingerprints, every time — even with
// packet loss turned up. Different seed: a different universe, and the widget
// shows the exact first event where the two histories fork.
//
// This is chapter 4's simulator with the animation stripped off; nothing here
// is mocked for effect.

import { Sim } from '../engine/sim';
import { frame, button, el } from './dom';
import { CAST } from '../site';
import { makeSimplex, type SimplexState } from './simplex/protocol';

const N = 4;
const QUORUM = 3;
const TIMEOUT_MS = 1200;
const THINK_MS = 120;
const RUN_MS = 12_000; // virtual — costs nothing real
const NAMES = CAST.slice(0, N).map((c) => c.name);

// Enough randomness that "identical" means something.
const CALM = { latency: 150, jitter: 90, dropRate: 0.05 };
const HARSH = { latency: 300, jitter: 200, dropRate: 0.2 };

// A fixed seed progression keeps the widget itself deterministic: the k-th
// press of "new fate" always lands on the same seed.
const SEED_A = 20260708;
const FATES = [7, 42, 1999, 2023, 463];

interface RunResult {
  seed: number;
  trace: string[];
  fingerprint: string; // rolling FNV-1a over every event line, hex
}

function fnv1aStep(h: number, line: string): number {
  for (let i = 0; i < line.length; i++) {
    h ^= line.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function runCommittee(seed: number, harsh: boolean): RunResult {
  const trace: string[] = [];
  const sim = new Sim<SimplexState>({
    n: N,
    seed,
    protocol: makeSimplex({
      quorum: QUORUM,
      timeoutMs: TIMEOUT_MS,
      thinkMs: THINK_MS,
      names: NAMES,
      onEvent: (nodeId, ev) => {
        trace.push(`${NAMES[nodeId]}: ${ev.text}`);
      },
    }),
    link: harsh ? HARSH : CALM,
  });
  sim.start();
  sim.advanceTo(RUN_MS);

  let h = 2166136261 >>> 0;
  for (const line of trace) h = fnv1aStep(h, line);
  return { seed, trace, fingerprint: h.toString(16).padStart(8, '0') };
}

export function initDeterminism(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'twin_timelines — one seed, one universe');

  let seedB = SEED_A;
  let fateIndex = 0;
  let harsh = false;

  const panels = el('div', { style: 'display: flex; flex-wrap: wrap; gap: 0.75rem; padding: 0.75rem 1rem 0.25rem' });
  const verdict = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(panels, verdict);

  function panel(title: string, color: string, r: RunResult): HTMLElement {
    const tail = r.trace.slice(-3).map((line) =>
      el('div', { style: 'color: #8b949e; font-size: 0.72rem; font-family: var(--mono); white-space: nowrap; overflow: hidden; text-overflow: ellipsis' }, line));
    return el('div', { style: `flex: 1 1 16rem; border: 1px solid ${color}; border-radius: 8px; padding: 0.6rem 0.8rem; min-width: 0` },
      el('div', { style: `color: ${color}; font-weight: 600; font-size: 0.85rem; margin-bottom: 0.35rem` }, title),
      el('div', { style: 'font-family: var(--mono); font-size: 0.75rem; color: #8b949e' }, `seed ${r.seed} · ${r.trace.length} events · 12 virtual seconds`),
      el('div', { style: 'font-family: var(--mono); font-size: 1.05rem; margin: 0.4rem 0; letter-spacing: 0.06em' }, `fingerprint ${r.fingerprint}`),
      el('div', { style: 'border-top: 1px solid var(--border); padding-top: 0.35rem' }, ...tail),
    );
  }

  function draw(): void {
    const a = runCommittee(SEED_A, harsh);
    const b = runCommittee(seedB, harsh);
    panels.replaceChildren(
      panel('run A', 'var(--accent)', a),
      panel('run B', 'var(--gold)', b),
    );

    // First divergence, if any.
    let split = -1;
    const len = Math.max(a.trace.length, b.trace.length);
    for (let i = 0; i < len; i++) {
      if (a.trace[i] !== b.trace[i]) { split = i; break; }
    }

    if (split === -1) {
      verdict.replaceChildren(
        el('div', {},
          el('strong', { style: 'color: var(--ok)' }, `✓ bit-for-bit identical — ${a.trace.length} events, same fingerprint`),
          el('span', { style: 'color: #8b949e' },
            harsh ? ' — through 20% packet loss. Chaos is in the seed, so chaos replays too.' : ''),
        ),
        el('div', { style: 'color: #8b949e; margin-top: 0.3rem' },
          'This equality is what the repo\'s test harness asserts for every scenario, every seed, twice per run: same seed in, same universe out.'),
      );
    } else {
      verdict.replaceChildren(
        el('div', {}, el('strong', { style: 'color: var(--gold)' }, `histories fork at event #${split + 1} of ${len}`)),
        el('div', { style: 'font-family: var(--mono); font-size: 0.75rem; margin-top: 0.3rem; color: var(--accent)' }, `A: ${a.trace[split] ?? '(run over — no more events)'}`),
        el('div', { style: 'font-family: var(--mono); font-size: 0.75rem; color: var(--gold)' }, `B: ${b.trace[split] ?? '(run over — no more events)'}`),
        el('div', { style: 'color: #8b949e; margin-top: 0.3rem' },
          'Different seed, different universe — but each universe is still perfectly replayable. A failing seed is a bug with a deterministic reproducer.'),
      );
    }
    syncButtons();
  }

  const harshBtn = button('🌩 harsher network', () => { harsh = !harsh; draw(); });
  const fateBtn = button('🎲 new fate for B', () => {
    seedB = FATES[fateIndex % FATES.length]!;
    fateIndex++;
    draw();
  });
  const sameBtn = button('⟲ same seed for both', () => { seedB = SEED_A; draw(); });

  function syncButtons(): void {
    harshBtn.textContent = harsh ? '☀ calmer network' : '🌩 harsher network';
    harshBtn.className = harsh ? 'danger' : '';
    sameBtn.className = seedB === SEED_A ? 'primary' : '';
  }

  controls.append(
    fateBtn,
    sameBtn,
    harshBtn,
    button('↺ reset', () => { seedB = SEED_A; fateIndex = 0; harsh = false; draw(); }),
  );

  note.append(
    el('span', {},
      'Notice what\'s missing: a button that makes the ', el('strong', {}, 'same'), ' seed produce two different histories. ',
      'There isn\'t one — and that absence is the entire testing strategy.'),
  );

  // devtools/test handle
  (host as HTMLElement & { determinism?: unknown }).determinism = {
    run: (seed: number, h: boolean) => runCommittee(seed, h),
    set: (b: number, h: boolean) => { seedB = b; harsh = h; draw(); },
    verdict: () => verdict.textContent,
  };

  draw();
}
