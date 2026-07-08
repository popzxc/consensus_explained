// Widget: quorum overlap — the safety proof you can poke.
//
// n validators sit in a circle. Two decisions (certificates) each require a
// quorum of q = n − f votes. The reader rotates the two quorums trying to pull
// them apart; the arithmetic guarantees they always share at least f+1
// members, so at least one member of the overlap is honest — and an honest
// validator never signs two conflicting decisions. Then "cheat mode" shaves
// one vote off the quorum and the guarantee visibly collapses.
//
// Teaching goal: safety is arithmetic (2q − n ≥ f + 1), not trust.

import { frame, button, svg, el, slider } from './dom';
import { CAST } from '../site';

const GRAY = '#4b5563';

export function initQuorum(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'quorum_overlap — try to pull them apart');

  const scene = svg('svg', {
    viewBox: '0 0 460 430',
    role: 'img',
    'aria-label': 'Validators in a circle with two rotatable quorum arcs',
  });
  const arcLayer = svg('g');
  const dotLayer = svg('g');
  scene.append(arcLayer, dotLayer);
  stage.append(scene);

  const readout = el('div', { class: 'readout' });
  const verdict = el('div', { class: 'readout' });
  const hint = el('div', { class: 'readout' });
  host.insertBefore(readout, controls);
  host.insertBefore(verdict, controls);
  host.insertBefore(hint, controls);

  // --- state ---
  let n = 4;
  let rotA = 0;
  let rotB = 1;
  let cheat = false;

  const faults = () => Math.floor((n - 1) / 3);
  const quorum = () => n - faults() - (cheat ? 1 : 0);

  const CX = 230;
  const CY = 215;
  const R = 130;

  function angle(i: number): number {
    return ((-90 + (i * 360) / n) * Math.PI) / 180;
  }
  function polar(r: number, a: number): { x: number; y: number } {
    return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
  }

  function members(rot: number): Set<number> {
    const s = new Set<number>();
    for (let k = 0; k < quorum(); k++) s.add((rot + k) % n);
    return s;
  }

  function arcPath(rot: number, r: number): string {
    const halfStep = Math.PI / n;
    const a0 = angle(rot) - halfStep * 0.72;
    const a1 = angle(rot + quorum() - 1) + halfStep * 0.72;
    const p0 = polar(r, a0);
    const p1 = polar(r, a1);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p0.x.toFixed(1)},${p0.y.toFixed(1)} A${r},${r} 0 ${large} 1 ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }

  function validatorLook(i: number): { color: string; label: string; name: string } {
    const m = CAST[i];
    if (m) return { color: m.color, label: m.name[0]!, name: m.name };
    return { color: GRAY, label: String(i + 1), name: `Validator ${i + 1}` };
  }

  function draw(): void {
    const f = faults();
    const q = quorum();
    const A = members(rotA);
    const B = members(rotB);
    const overlap = [...A].filter((i) => B.has(i));
    const safe = overlap.length >= f + 1;

    // arcs
    arcLayer.replaceChildren(
      svg('path', { d: arcPath(rotA, R + 32), stroke: 'var(--accent)', 'stroke-width': 9, fill: 'none', 'stroke-linecap': 'round', opacity: 0.9 }),
      svg('path', { d: arcPath(rotB, R + 50), stroke: 'var(--gold)', 'stroke-width': 9, fill: 'none', 'stroke-linecap': 'round', opacity: 0.9 }),
    );

    // dots
    dotLayer.replaceChildren();
    for (let i = 0; i < n; i++) {
      const at = polar(R, angle(i));
      const look = validatorLook(i);
      const inOverlap = A.has(i) && B.has(i);
      const g = svg('g');
      if (inOverlap) {
        g.append(
          svg('circle', {
            cx: at.x, cy: at.y, r: 21,
            fill: 'none',
            stroke: safe ? '#e6edf3' : 'var(--danger)',
            'stroke-width': 2,
            'stroke-dasharray': safe ? '' : '4 3',
          }),
        );
      }
      g.append(
        svg('circle', { cx: at.x, cy: at.y, r: 15, fill: look.color, opacity: A.has(i) || B.has(i) ? 1 : 0.35 }),
        svg('text', {
          x: at.x, y: at.y + 4.5, 'text-anchor': 'middle', 'font-size': 12,
          'font-weight': 700, fill: '#0d1117',
        }, look.label),
      );
      if (inOverlap && !safe) {
        g.append(svg('text', { x: at.x + 14, y: at.y - 14, 'font-size': 13 }, '😈'));
      }
      dotLayer.append(g);
    }

    // center caption
    dotLayer.append(
      svg('text', { x: CX, y: CY - 6, 'text-anchor': 'middle', fill: '#8b949e', 'font-size': 13, 'font-family': 'var(--mono)' }, `n=${n}  f=${f}`),
      svg('text', { x: CX, y: CY + 14, 'text-anchor': 'middle', fill: '#8b949e', 'font-size': 13, 'font-family': 'var(--mono)' }, `quorum=${q}${cheat ? ' (shaved!)' : ''}`),
    );

    // text
    readout.innerHTML =
      `<span style="color:var(--accent)">▰ certificate A</span> and ` +
      `<span style="color:var(--gold)">▰ certificate B</span> each need ${q} signatures` +
      (cheat ? ` — <span class="bad">one less than the protocol demands</span>` : ` (q = n − f = ${n} − ${f})`);

    const minOverlap = Math.max(2 * q - n, 0);
    if (safe) {
      verdict.innerHTML =
        `overlap = ${overlap.length} — even if all f=${f} liars sat here, ` +
        `<span class="ok">an honest validator remains in the overlap → it signed only one → no fork ✔</span>`;
      hint.textContent =
        overlap.length === minOverlap && !cheat
          ? `That's the tightest squeeze possible: 2q − n = ${minOverlap} = f + 1. The margin is exactly one honest witness — and it cannot go lower. This inequality is the whole safety proof.`
          : `Rotate the arcs to pull them apart. How small can the overlap get?`;
    } else {
      verdict.innerHTML =
        overlap.length === 0
          ? `overlap = 0 — <span class="bad">the quorums don't even touch: two disjoint groups each ` +
            `certify their own block, no honest validator connects them → FORK ✖</span>`
          : `overlap = ${overlap.length} ≤ f=${f} — <span class="bad">the entire overlap could be liars: ` +
            `they sign A once and B once, both certificates verify → FORK ✖</span>`;
      hint.textContent =
        `This is why the quorum size cannot be bargained down: one vote cheaper, and “certified” stops meaning anything.`;
    }
    if (n === 3) {
      hint.textContent =
        `n=3 → f=0: this committee tolerates nothing. The quorum is everyone — one nap halts the chain, and the budget for liars is zero. Four is the smallest committee that survives losing a member.`;
    }
  }

  controls.append(
    slider({
      label: 'committee size n',
      min: 3, max: 13, step: 1, value: n,
      onInput: (v) => {
        n = v;
        rotA = rotA % n;
        rotB = rotB % n;
        draw();
      },
    }),
    button('A ⟲', () => { rotA = (rotA + n - 1) % n; draw(); }),
    button('A ⟳', () => { rotA = (rotA + 1) % n; draw(); }),
    button('B ⟲', () => { rotB = (rotB + n - 1) % n; draw(); }),
    button('B ⟳', () => { rotB = (rotB + 1) % n; draw(); }),
  );
  const cheatBtn = button('😈 shave the quorum (q−1)', () => {
    cheat = !cheat;
    cheatBtn.textContent = cheat ? '↩ restore honest quorum' : '😈 shave the quorum (q−1)';
    cheatBtn.className = cheat ? '' : 'danger';
    draw();
  }, 'danger');
  controls.append(cheatBtn);

  note.append(
    el('span', {},
      'Why q = n − f and not more? Because ', el('strong', {}, 'f members might simply never answer'),
      ' (Basil is napping) — wait for more than n − f and a few crashes can make you wait forever. ',
      'Liveness pushes the quorum down; safety needs the overlap. n = 3f + 1 is exactly where both fit.'),
  );

  draw();
}
