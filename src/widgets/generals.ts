// Widget: the Two Generals problem, played by Theodora and Basil.
//
// Theodora has a plan and sends messengers across a valley where each one may
// be lost. Both sides retry forever, so the "knowledge ladder" (I know / you
// know I know / I know you know I know / ...) keeps climbing — but the top
// rung, shared *certainty*, is not a rung you can reach. Whoever sent the most
// recent message must act without knowing it arrived.
//
// Teaching goal: certainty over a lossy network is impossible; protocols must
// be designed to decide *safely while unsure*.

import { Sim, type Ctx, type Protocol } from '../engine/sim';
import { frame, button, slider, svg, el, prefersReducedMotion } from './dom';
import { CAST } from '../site';

const THEODORA = CAST[0]!;
const BASIL = CAST[1]!;

const THINK_MS = 300; // pause before answering a messenger
const RESEND_MS = 2600; // patience before sending a replacement messenger

interface GState {
  lastReceived: number; // highest rung this general has received (-1 = none)
  lastSent: number; // highest rung this general has sent (-1 = none)
}

const generalsProtocol: Protocol<GState> = {
  init: () => ({ lastReceived: -1, lastSent: -1 }),

  onStart(ctx) {
    if (ctx.me === 0) {
      // Theodora sends the plan itself: rung 0.
      ctx.state.lastSent = 0;
      ctx.send(1, { kind: 'rung', k: 0 });
    }
    ctx.timer(RESEND_MS, 'retry');
  },

  onMessage(ctx, from, msg) {
    const k = msg['k'] as number;
    if (k > ctx.state.lastReceived) {
      // News! Acknowledge it with the next rung after a moment's thought.
      ctx.state.lastReceived = k;
      ctx.timer(THINK_MS, `send:${k + 1}`);
    } else {
      // A duplicate — our earlier answer must have been lost. Answer again.
      resend(ctx, from);
    }
  },

  onTimer(ctx, tag) {
    if (tag === 'retry') {
      // Still no answer to our last messenger? Send a replacement.
      if (ctx.state.lastSent >= 0 && ctx.state.lastReceived < ctx.state.lastSent + 1) {
        resend(ctx, other(ctx.me));
      }
      ctx.timer(RESEND_MS, 'retry');
      return;
    }
    if (tag.startsWith('send:')) {
      const k = Number(tag.slice('send:'.length));
      ctx.state.lastSent = Math.max(ctx.state.lastSent, k);
      ctx.send(other(ctx.me), { kind: 'rung', k });
    }
  },
};

function resend(ctx: Ctx<GState>, to: number): void {
  if (ctx.state.lastSent >= 0) ctx.send(to, { kind: 'rung', k: ctx.state.lastSent });
}

function other(me: number): number {
  return me === 0 ? 1 : 0;
}

// -- rendering ---------------------------------------------------------------

// The valley path, one quadratic bezier from camp to camp.
const P0 = { x: 120, y: 104 };
const PC = { x: 320, y: 236 };
const P1 = { x: 520, y: 104 };

function pathPoint(t: number): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * P0.x + 2 * u * t * PC.x + t * t * P1.x,
    y: u * u * P0.y + 2 * u * t * PC.y + t * t * P1.y,
  };
}

function rungLabel(k: number): string {
  if (k === 0) return `${BASIL.name} has the plan`;
  const who = k % 2 === 1 ? THEODORA.name : BASIL.name;
  return `${who} knows ↑`;
}

export function initGenerals(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'two_generals — one plan, lossy valley');

  // --- scene ---
  const scene = svg('svg', { viewBox: '0 0 640 250', role: 'img', 'aria-label': 'Two army camps on hills with messengers crossing the valley between them' });
  scene.append(
    // hills
    svg('path', { d: 'M0,250 L0,150 Q110,70 235,180 L235,250 Z', fill: '#1e2530' }),
    svg('path', { d: 'M405,250 L405,180 Q530,70 640,150 L640,250 Z', fill: '#1e2530' }),
    // valley floor
    svg('line', { x1: 0, y1: 249, x2: 640, y2: 249, stroke: '#30363d', 'stroke-width': 1 }),
    // the messenger path (faint)
    svg('path', {
      d: `M${P0.x},${P0.y} Q${PC.x},${PC.y} ${P1.x},${P1.y}`,
      fill: 'none',
      stroke: '#30363d',
      'stroke-dasharray': '3 5',
    }),
    // camps: a tent is a triangle with a flag
    camp(P0.x, P0.y, THEODORA.color, THEODORA.name),
    camp(P1.x, P1.y, BASIL.color, BASIL.name),
    svg('text', { x: P0.x, y: P0.y - 46, fill: '#8b949e', 'font-size': 11, 'text-anchor': 'middle', 'font-family': 'var(--mono)' }, '“attack at dawn” ⚔'),
  );
  const flightLayer = svg('g');
  scene.append(flightLayer);
  stage.append(scene);

  // --- knowledge ladder ---
  const ladder = el('ul', { class: 'ladder', 'aria-label': 'knowledge ladder' });
  const counters = el('div', { class: 'readout' });
  host.insertBefore(counters, controls);
  host.insertBefore(ladder, controls);

  // --- state & controls ---
  let seed = 1177;
  let dropRate = 0.3;
  let speed = 1.4;
  let playing = !prefersReducedMotion();
  let sim = makeSim();

  function makeSim(): Sim<GState> {
    const s = new Sim<GState>({
      n: 2,
      seed,
      protocol: generalsProtocol,
      link: { latency: 950, jitter: 500, dropRate },
    });
    s.start();
    return s;
  }

  const playBtn = button(playing ? '⏸ pause' : '⏵ play', () => {
    playing = !playing;
    playBtn.textContent = playing ? '⏸ pause' : '⏵ play';
  }, 'primary');

  controls.append(
    playBtn,
    button('↺ reset', () => { sim = makeSim(); }),
    button('🎲 new fate', () => { seed = (seed * 48271 + 11) % 2147483647; sim = makeSim(); }),
    slider({
      label: 'messenger loss',
      min: 0, max: 90, step: 5, value: dropRate * 100,
      format: (v) => `${v}%`,
      onInput: (v) => { dropRate = v / 100; sim.setAllLinks({ dropRate }); },
    }),
    slider({
      label: 'speed',
      min: 0.5, max: 5, step: 0.5, value: speed,
      format: (v) => `${v}×`,
      onInput: (v) => { speed = v; },
    }),
  );

  note.append(
    el('span', {},
      'The list above is the ', el('strong', {}, 'knowledge ladder'), ': each delivered messenger ',
      'adds one rung of “…knows that…”. Turn the loss up. Turn it down. The ladder climbs — ',
      'the top never arrives, because someone always sent the latest messenger and cannot know its fate.'),
  );

  // --- render loop ---
  let lastReal = performance.now();
  function tick(nowReal: number): void {
    const dt = Math.min(nowReal - lastReal, 100);
    lastReal = nowReal;
    if (playing) sim.advanceTo(sim.now + dt * speed);
    draw();
    requestAnimationFrame(tick);
  }

  function draw(): void {
    // messengers
    flightLayer.replaceChildren();
    for (const f of sim.flights) {
      const total = f.arriveAt - f.sentAt;
      const p = Math.min((sim.now - f.sentAt) / total, 1);
      if (p >= 1 && (f.delivered || sim.now - f.arriveAt > 900)) continue;
      const t = f.from === 0 ? p : 1 - p; // direction along the path
      const color = f.from === 0 ? THEODORA.color : BASIL.color;

      if (f.dropped && p >= f.dropAt) {
        // the messenger fell here
        const at = pathPoint(f.from === 0 ? f.dropAt : 1 - f.dropAt);
        const age = (p - f.dropAt) / (1 - f.dropAt);
        flightLayer.append(
          svg('text', {
            x: at.x, y: at.y + 4, fill: '#f85149', 'font-size': 13, 'text-anchor': 'middle',
            opacity: (1 - age).toFixed(2),
          }, '✕'),
        );
        continue;
      }
      const at = pathPoint(t);
      const k = f.msg['k'] as number;
      flightLayer.append(
        svg('circle', { cx: at.x, cy: at.y, r: 6, fill: color }),
        svg('text', {
          x: at.x, y: at.y - 10, fill: color, 'font-size': 10,
          'text-anchor': 'middle', 'font-family': 'var(--mono)',
        }, String(k)),
      );
    }
    if (sim.flights.length > 300) {
      sim.flights = sim.flights.filter((f) => sim.now - f.arriveAt < 3000);
    }

    // counters
    const sent = sim.flights.length;
    const lost = sim.flights.filter((f) => f.dropped).length;
    const top = Math.max(sim.states[0]!.lastReceived, sim.states[1]!.lastReceived);
    counters.textContent = `messengers sent: ${sent} · lost: ${lost} · ladder height: ${top + 1}`;

    // ladder (a sliding window so it doesn't grow forever)
    ladder.replaceChildren();
    const first = Math.max(0, top - 3);
    if (first > 0) ladder.append(el('li', { class: 'lit' }, `⋮ (${first} lower rungs)`));
    for (let k = first; k <= top + 1; k++) {
      ladder.append(el('li', { class: k <= top ? 'lit' : '' }, `${k}. ${rungLabel(k)}`));
    }
    ladder.append(el('li', { class: 'infinity' }, '∞. both are certain — never reached'));
  }

  requestAnimationFrame(tick);
}

function camp(x: number, y: number, color: string, name: string): SVGGElement {
  const g = svg('g');
  g.append(
    svg('polygon', { points: `${x - 22},${y} ${x + 22},${y} ${x},${y - 26}`, fill: color, opacity: 0.9 }),
    svg('line', { x1: x, y1: y - 26, x2: x, y2: y - 40, stroke: color, 'stroke-width': 2 }),
    svg('polygon', { points: `${x},${y - 40} ${x + 14},${y - 36} ${x},${y - 32}`, fill: color }),
    svg('text', { x, y: y + 16, fill: color, 'font-size': 12, 'text-anchor': 'middle', 'font-weight': 600 }, name),
  );
  return g;
}
