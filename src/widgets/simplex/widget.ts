// Widget: Simplex, live — the flagship simulator of the guide.
//
// Four validators run the real vote logic from ./protocol.ts over the shared
// deterministic network engine. The reader watches views tick, then plays
// adversary: crash validators, partition the network, stretch latency until
// timeouts race real progress, or make Justinian equivocate. Everything the
// chain panel shows (skipped views, stalls, notarized-then-abandoned blocks)
// emerges from protocol logic meeting network conditions — nothing scripted.
//
// Three displays, one truth: the committee strip shows validators and votes
// in flight; the chain panel shows what an omniscient observer could assemble
// from everyone's certificates; the event log narrates it.

import { Sim } from '../../engine/sim';
import { frame, button, slider, svg, el, prefersReducedMotion } from '../dom';
import { CAST } from '../../site';
import { makeSimplex, GENESIS, type Block, type SimplexEvent, type SimplexState } from './protocol';

const N = 4;
const QUORUM = 3; // n − f with f = 1
const TIMEOUT_MS = 1200;
const THINK_MS = 120;
const NAMES = CAST.slice(0, N).map((c) => c.name);
const ZOE = 2; // index used by the "isolate" partition preset
const JUSTINIAN = 3;

const VOTE_COLORS: Record<string, string> = {
  proposal: '#e6edf3',
  notarize: '#6ea8fe',
  nullify: '#f85149',
  finalize: '#3fb950',
  'sync-req': '#8b949e',
  'sync-resp': '#8b949e',
};

const EVENT_COLORS: Record<SimplexEvent['kind'], string> = {
  propose: '#e6edf3',
  timeout: '#8b949e',
  notarized: '#6ea8fe',
  nullified: '#f85149',
  finalized: '#3fb950',
  evidence: '#f0883e',
  sync: '#8b949e',
  wake: '#8b949e',
};

type PartitionMode = 'none' | 'split' | 'isolate';

export function initSimplex(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'simplex_live — a committee you can hurt');

  // --- committee strip -------------------------------------------------------
  const NET_W = 680;
  const NET_H = 186;
  const AVATAR_Y = 118;
  const avatarX = (i: number) => 100 + i * ((NET_W - 200) / (N - 1));

  const net = svg('svg', {
    viewBox: `0 0 ${NET_W} ${NET_H}`,
    role: 'img',
    'aria-label': 'Four validators exchanging consensus votes',
  });
  const partitionLayer = svg('g');
  const flightLayer = svg('g');
  const avatarLayer = svg('g');
  net.append(partitionLayer, flightLayer, avatarLayer);
  stage.append(net);

  // --- chain panel ------------------------------------------------------------
  const COL = 62;
  const chainWrap = el('div', { style: 'overflow-x:auto; border-top:1px solid var(--border); padding:0.6rem 1rem 0.2rem;' });
  const chainSvg = svg('svg', { height: 148, role: 'img', 'aria-label': 'The chain of blocks produced per view' });
  chainWrap.append(chainSvg);
  stage.after(chainWrap);

  // --- readout + log ----------------------------------------------------------
  const stats = el('div', { class: 'readout' });
  const log = el('ul', { class: 'ladder', 'aria-label': 'event log', style: 'padding-bottom:0.5rem' });
  chainWrap.after(stats, log);

  // --- simulation state --------------------------------------------------------
  let seed = 20260708;
  let latency = 90;
  let loss = 0;
  let speed = 1;
  let playing = !prefersReducedMotion();
  let partition: PartitionMode = 'none';
  let byzantine = false;
  let crashed: boolean[] = Array(N).fill(false);

  const seenEvents = new Set<string>();
  let events: { view: number; text: string; kind: SimplexEvent['kind'] }[] = [];

  function pushEvent(ev: SimplexEvent): void {
    // One "timed out" line per view is narrative; four are noise.
    const key = ev.kind === 'timeout' ? `timeout:${ev.view}` : ev.key;
    if (seenEvents.has(key)) return;
    seenEvents.add(key);
    const text = ev.kind === 'timeout' ? `view ${ev.view}: leader silent or too slow — timeouts fire → nullify votes` : ev.text;
    events.push({ view: ev.view, text, kind: ev.kind });
    if (events.length > 60) events = events.slice(-40);
  }

  function makeSim(): Sim<SimplexState> {
    seenEvents.clear();
    events = [];
    crashed = Array(N).fill(false);
    const s = new Sim<SimplexState>({
      n: N,
      seed,
      protocol: makeSimplex({
        quorum: QUORUM,
        timeoutMs: TIMEOUT_MS,
        thinkMs: THINK_MS,
        names: NAMES,
        onEvent: (_node, ev) => pushEvent(ev),
      }),
      link: { latency, jitter: latency / 2, dropRate: loss },
    });
    s.start();
    return s;
  }

  let sim = makeSim();

  function applyPartition(): void {
    // Clear all blocks, then re-block the crossing pairs for the active mode.
    for (let a = 0; a < N; a++) {
      for (let b = 0; b < N; b++) {
        if (a !== b) sim.setLink(a, b, { blocked: false });
      }
    }
    const crossing = (a: number, b: number): boolean => {
      if (partition === 'split') return a < 2 !== b < 2; // {Theodora,Basil} | {Zoe,Justinian}
      if (partition === 'isolate') return (a === ZOE) !== (b === ZOE);
      return false;
    };
    for (let a = 0; a < N; a++) {
      for (let b = 0; b < N; b++) {
        if (a !== b && crossing(a, b)) sim.setLink(a, b, { blocked: true });
      }
    }
  }

  function applyByzantine(): void {
    sim.states[JUSTINIAN]!.byzantine = byzantine;
  }

  function resetSim(): void {
    partition = 'none';
    byzantine = false;
    sim = makeSim();
    sim.setAllLinks({ latency, jitter: latency / 2 });
    syncControlLabels();
  }

  // --- controls ----------------------------------------------------------------
  const playBtn = button(playing ? '⏸ pause' : '⏵ play', () => {
    playing = !playing;
    playBtn.textContent = playing ? '⏸ pause' : '⏵ play';
  }, 'primary');

  const crashBtns = NAMES.map((name, i) =>
    button(`💤 ${name}`, () => {
      crashed[i] = !crashed[i];
      if (crashed[i]) {
        sim.crash(i);
        pushEvent({ key: `crash:${i}:${sim.now}`, view: sim.states[i]!.view, kind: 'wake', text: `${name} goes dark 💤` });
      } else {
        sim.revive(i);
        sim.deliver(i, i, { kind: 'wake' });
      }
      syncControlLabels();
    }),
  );

  const splitBtn = button('✂ split 2|2', () => {
    partition = partition === 'split' ? 'none' : 'split';
    applyPartition();
    pushEvent({
      key: `part:${sim.now}`,
      view: maxView(),
      kind: 'wake',
      text: partition === 'split' ? 'network splits 2|2 — no side has a quorum' : 'partition heals',
    });
    syncControlLabels();
  });

  const isolateBtn = button(`✂ isolate ${NAMES[ZOE]}`, () => {
    partition = partition === 'isolate' ? 'none' : 'isolate';
    applyPartition();
    pushEvent({
      key: `part:${sim.now}`,
      view: maxView(),
      kind: 'wake',
      text: partition === 'isolate' ? `${NAMES[ZOE]} is cut off — the other three still have a quorum` : 'partition heals',
    });
    syncControlLabels();
  });

  const byzBtn = button(`😈 ${NAMES[JUSTINIAN]} turns byzantine`, () => {
    byzantine = !byzantine;
    applyByzantine();
    pushEvent({
      key: `byz:${sim.now}`,
      view: maxView(),
      kind: 'evidence',
      text: byzantine ? `${NAMES[JUSTINIAN]} turns byzantine: equivocates as leader, withholds votes` : `${NAMES[JUSTINIAN]} rejoins the honest`,
    });
    syncControlLabels();
  });

  function syncControlLabels(): void {
    crashBtns.forEach((b, i) => {
      b.textContent = crashed[i] ? `⚡ wake ${NAMES[i]}` : `💤 ${NAMES[i]}`;
    });
    splitBtn.className = partition === 'split' ? 'danger' : '';
    isolateBtn.className = partition === 'isolate' ? 'danger' : '';
    byzBtn.className = byzantine ? 'danger' : '';
    byzBtn.textContent = byzantine ? `↩ ${NAMES[JUSTINIAN]} repents` : `😈 ${NAMES[JUSTINIAN]} turns byzantine`;
  }

  controls.append(
    playBtn,
    button('↺ reset', resetSim),
    button('🎲 new fate', () => { seed = (seed * 48271 + 11) % 2147483647; resetSim(); }),
    slider({
      label: 'latency',
      min: 40, max: 450, step: 10, value: latency,
      format: (v) => `${v}ms`,
      onInput: (v) => { latency = v; sim.setAllLinks({ latency: v, jitter: v / 2 }); },
    }),
    slider({
      label: 'packet loss',
      min: 0, max: 30, step: 5, value: loss * 100,
      format: (v) => `${v}%`,
      onInput: (v) => { loss = v / 100; sim.setAllLinks({ dropRate: loss }); },
    }),
    slider({
      label: 'speed',
      min: 0.5, max: 4, step: 0.5, value: speed,
      format: (v) => `${v}×`,
      onInput: (v) => { speed = v; },
    }),
    ...crashBtns,
    splitBtn,
    isolateBtn,
    byzBtn,
  );

  note.append(
    el('span', {},
      'Vote colors: ',
      legend('#e6edf3', 'proposal'), legend('#6ea8fe', 'notarize'), legend('#f85149', 'nullify'),
      legend('#3fb950', 'finalize'), legend('#8b949e', 'backfill'),
      el('span', {}, ' — the view timeout is 1200ms of virtual time. ↺ replays the same fate; 🎲 rerolls it.'),
    ),
  );

  function legend(color: string, label: string): HTMLElement {
    return el('span', { style: 'margin-right:0.6rem; white-space:nowrap' },
      el('span', { style: `color:${color}` }, '● '), label);
  }

  // --- union observer (for the chain panel and stats) ---------------------------
  function maxView(): number {
    return Math.max(...sim.states.map((s) => s.view));
  }

  interface UnionView {
    blocks: Map<string, Block>;
    notarizations: Map<number, string>;
    nullifications: Set<number>;
    finalized: Set<string>;
    finalizedView: number;
  }

  function union(): UnionView {
    const u: UnionView = {
      blocks: new Map(),
      notarizations: new Map(),
      nullifications: new Set(),
      finalized: new Set(),
      finalizedView: -1,
    };
    for (const s of sim.states) {
      for (const [id, b] of s.blocks) u.blocks.set(id, b);
      for (const [v, id] of s.notarizations) if (!u.notarizations.has(v)) u.notarizations.set(v, id);
      for (const v of s.nullifications) u.nullifications.add(v);
      for (const id of s.finalized) u.finalized.add(id);
      u.finalizedView = Math.max(u.finalizedView, s.finalizedView);
    }
    return u;
  }

  // --- rendering -----------------------------------------------------------------
  function drawNet(): void {
    // partition dividers
    partitionLayer.replaceChildren();
    if (partition === 'split') {
      const x = (avatarX(1) + avatarX(2)) / 2;
      partitionLayer.append(svg('line', { x1: x, y1: 18, x2: x, y2: NET_H - 8, stroke: '#f85149', 'stroke-dasharray': '6 5', 'stroke-width': 2 }));
    } else if (partition === 'isolate') {
      partitionLayer.append(svg('circle', {
        cx: avatarX(ZOE), cy: AVATAR_Y, r: 36, fill: 'none',
        stroke: '#f85149', 'stroke-dasharray': '6 5', 'stroke-width': 2,
      }));
    }

    // flights
    flightLayer.replaceChildren();
    for (const f of sim.flights) {
      const total = f.arriveAt - f.sentAt;
      const p = Math.min((sim.now - f.sentAt) / total, 1);
      if (p >= 1 && (f.delivered || sim.now - f.arriveAt > 600)) continue;
      const x0 = avatarX(f.from);
      const x1 = avatarX(f.to);
      const lift = 46 + 16 * ((f.from * 7 + f.to * 3) % 3);
      const color = VOTE_COLORS[f.msg.kind] ?? '#8b949e';

      const at = (t: number) => {
        const u = 1 - t;
        return {
          x: u * u * x0 + 2 * u * t * ((x0 + x1) / 2) + t * t * x1,
          y: u * u * AVATAR_Y + 2 * u * t * (AVATAR_Y - lift) + t * t * AVATAR_Y,
        };
      };
      if (f.dropped && p >= f.dropAt) {
        const d = at(f.dropAt);
        const age = (p - f.dropAt) / (1 - f.dropAt);
        flightLayer.append(svg('text', { x: d.x, y: d.y, fill: '#f85149', 'font-size': 12, 'text-anchor': 'middle', opacity: (1 - age).toFixed(2) }, '✕'));
        continue;
      }
      const pos = at(p);
      flightLayer.append(svg('circle', { cx: pos.x, cy: pos.y, r: 4.5, fill: color }));
    }
    if (sim.flights.length > 400) {
      sim.flights = sim.flights.filter((f) => sim.now - f.arriveAt < 2500);
    }

    // avatars
    avatarLayer.replaceChildren();
    for (let i = 0; i < N; i++) {
      const s = sim.states[i]!;
      const x = avatarX(i);
      const cast = CAST[i]!;
      const isLeader = s.view % N === i && !crashed[i];
      const g = svg('g', { opacity: crashed[i] ? 0.35 : 1 });
      if (isLeader) {
        g.append(svg('text', { x, y: AVATAR_Y - 30, 'text-anchor': 'middle', 'font-size': 15 }, '👑'));
      }
      g.append(
        svg('circle', { cx: x, cy: AVATAR_Y, r: 19, fill: cast.color }),
        svg('text', { x, y: AVATAR_Y + 5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#0d1117' }, cast.name[0]!),
        svg('text', { x, y: AVATAR_Y + 38, 'text-anchor': 'middle', 'font-size': 11, fill: cast.color, 'font-weight': 600 }, cast.name),
        svg('text', { x, y: AVATAR_Y + 52, 'text-anchor': 'middle', 'font-size': 10, fill: '#8b949e', 'font-family': 'var(--mono)' },
          crashed[i] ? '💤' : `view ${s.view}${s.byzantine ? ' 😈' : s.myNullified.has(s.view) ? ' ⏱' : ''}`),
      );
      avatarLayer.append(g);
    }
  }

  function drawChain(): void {
    const u = union();
    const byView = new Map<number, Block[]>();
    let lastView = 0;
    for (const b of u.blocks.values()) {
      if (b.id === GENESIS.id) continue;
      const list = byView.get(b.view) ?? [];
      list.push(b);
      byView.set(b.view, list);
      lastView = Math.max(lastView, b.view);
    }
    for (const v of u.nullifications) lastView = Math.max(lastView, v);
    lastView = Math.max(lastView, maxView());

    const firstView = Math.max(0, lastView - 40); // keep the panel bounded
    const width = (lastView - firstView + 2) * COL + 20;
    chainSvg.setAttribute('width', String(width));
    chainSvg.setAttribute('viewBox', `0 0 ${width} 148`);
    chainSvg.replaceChildren();

    // genesis marker
    chainSvg.append(
      svg('rect', { x: 4, y: 30, width: 30, height: 30, rx: 6, fill: '#30363d' }),
      svg('text', { x: 19, y: 49, 'text-anchor': 'middle', 'font-size': 12, fill: '#8b949e' }, 'G'),
    );

    for (let v = firstView; v <= lastView; v++) {
      const x = 44 + (v - firstView) * COL;
      const blocks = (byView.get(v) ?? []).sort((a, b) => a.id.localeCompare(b.id));
      const nullified = u.nullifications.has(v);
      const notarizedId = u.notarizations.get(v);

      blocks.slice(0, 2).forEach((b, row) => {
        const y = 22 + row * 44;
        const isFinal = u.finalized.has(b.id);
        const isNotarized = notarizedId === b.id;
        const abandoned = !isFinal && u.finalizedView > b.view;
        const castColor = b.proposer >= 0 ? CAST[b.proposer]!.color : '#8b949e';
        const g = svg('g', { opacity: abandoned ? 0.35 : 1 });
        g.append(
          svg('rect', {
            x, y, width: 50, height: 32, rx: 6,
            fill: isFinal ? 'rgba(63,185,80,0.16)' : '#161b22',
            stroke: isFinal ? '#3fb950' : isNotarized ? '#6ea8fe' : '#30363d',
            'stroke-width': isFinal || isNotarized ? 2 : 1,
          }),
          svg('text', { x: x + 25, y: y + 14, 'text-anchor': 'middle', 'font-size': 10.5, fill: '#e6edf3', 'font-family': 'var(--mono)' }, `#${b.height}`),
          svg('text', { x: x + 25, y: y + 26, 'text-anchor': 'middle', 'font-size': 9, fill: castColor }, NAMES[b.proposer] ?? '?'),
        );
        if (isFinal) {
          g.append(svg('text', { x: x + 50, y: y + 6, 'text-anchor': 'middle', 'font-size': 10, fill: '#3fb950' }, '✓'));
        } else if (isNotarized) {
          g.append(svg('text', { x: x + 50, y: y + 6, 'text-anchor': 'middle', 'font-size': 9, fill: '#6ea8fe', 'font-family': 'var(--mono)' }, 'N'));
        }
        if (abandoned) {
          g.append(svg('line', { x1: x + 4, y1: y + 16, x2: x + 46, y2: y + 16, stroke: '#8b949e', 'stroke-width': 1.5 }));
        }
        chainSvg.append(g);
      });

      if (nullified) {
        chainSvg.append(svg('text', { x: x + 25, y: 122, 'text-anchor': 'middle', 'font-size': 12, fill: '#f85149', 'font-family': 'var(--mono)' }, '∅'));
      }
      chainSvg.append(svg('text', { x: x + 25, y: 140, 'text-anchor': 'middle', 'font-size': 9, fill: '#484f58', 'font-family': 'var(--mono)' }, String(v)));
    }

    if (!chainWrap.matches(':hover')) {
      chainWrap.scrollLeft = chainWrap.scrollWidth;
    }
  }

  function drawStats(): void {
    const u = union();
    let finalHeight = 0;
    let tipHeight = 0;
    for (const b of u.blocks.values()) {
      if (u.finalized.has(b.id)) finalHeight = Math.max(finalHeight, b.height);
      if (u.notarizations.get(b.view) === b.id) tipHeight = Math.max(tipHeight, b.height);
    }
    stats.textContent =
      `view ${maxView()} · finalized height ${finalHeight} · notarized tip ${tipHeight} ` +
      `(finality trails by ${Math.max(tipHeight - finalHeight, 0)}) · views skipped ${u.nullifications.size}`;

    log.replaceChildren(
      ...events.slice(-9).reverse().map((ev) =>
        el('li', { class: 'lit' },
          el('span', { style: `color:${EVENT_COLORS[ev.kind]}` }, '● '),
          ev.text),
      ),
    );
  }

  // --- main loop --------------------------------------------------------------------
  function drawAll(): void {
    drawNet();
    drawChain();
    drawStats();
  }

  // Devtools/test handle: from the console, grab the element and poke
  // `el.simplexSim.advanceTo(...)` to fast-forward virtual time.
  (host as HTMLElement & { simplexSim?: unknown }).simplexSim = {
    get sim() { return sim; },
    advance: (ms: number) => { sim.advanceTo(sim.now + ms); drawAll(); },
  };

  let lastReal = performance.now();
  function tick(nowReal: number): void {
    const dt = Math.min(nowReal - lastReal, 100);
    lastReal = nowReal;
    if (playing) sim.advanceTo(sim.now + dt * speed);
    drawAll();
    requestAnimationFrame(tick);
  }
  drawAll(); // paint the initial state even if animation never starts (hidden tab, reduced motion)
  requestAnimationFrame(tick);
}
