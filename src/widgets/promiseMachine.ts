// Widget: the promise machine — three ways to keep every promise and still
// ruin your day, plus one way to break the promise itself.
//
// A single sequencer produces blocks under a green "validity proofs" badge.
// The reader triggers each failure verb — stop, censor, reorder — and watches
// the badge stay green through all three: validity proofs constrain what is
// computed, never whether, for whom, or in what order. Then they swap the
// single box for a committee and trigger the same verbs again — and the scene
// must visibly change with the story: a censored transaction lands one block
// late under a different leader's pen, reordering shrinks from
// between-blocks to within-one-block.
//
// The fourth control breaks the proving cryptography itself — the badge's one
// genuine red state. Single sequencer: fiction settles, the proof was the only
// check. Committee: validators re-execute every block before signing, so
// broken math alone still buys nothing without a quorum of liars. That thread
// (verify-before-vote) is picked up properly in the our-node chapter.
//
// Teaching goal: the exact boundary of what proofs buy, and what a committee
// adds — honestly (rotation dilutes ordering power; it does not extinguish it).

import { frame, button, el, svg } from './dom';
import { CAST } from '../site';

type Mode = 'single' | 'committee';
type Fault = 'none' | 'stop' | 'censor' | 'reorder' | 'forge';

const MUTED = '#8b949e';
const FAINT = '#484f58';
const PANEL = '#161b22';
const TEXT = '#e6edf3';

// Who holds the pen for the three visible blocks in committee mode. Justinian
// gets the middle block so the censor/reorder stories have their villain.
const PEN = [0, 3, 2]; // Theodora, Justinian, Zoe (CAST indices)

const CAPTIONS: Record<Mode, Record<Fault, string>> = {
  single: {
    none: 'Business as usual: you send a transaction, the sequencer orders it into a block, a validity proof certifies the result. Nothing here can lie about state — the proofs see to that. Note the pen dot on every block: same pen, every time.',
    stop: 'Height frozen. Maybe an outage, maybe a datacenter fire, maybe a very official letter. Nobody can move funds — and the proofs are still perfect, because there is nothing new to prove. Liveness was never their department.',
    censor: 'Everyone else lands; you never do. No proof is violated — proofs certify what was included, and say nothing about what wasn\'t. Selective deafness is invisible to validity.',
    reorder: 'Your trade was headed for #1339; it executes in #1340, right after someone who saw it coming. Ordering is worth real money to whoever holds the pen — and the pen never changes hands, so this can repeat every block, provably valid every time.',
    forge: 'Now the math itself breaks: forged proofs verify. With one operator holding the only pen, the proof was the only check — fiction settles as smoothly as truth. This is the badge\'s one genuine red state, and notice it has nothing to do with the three verbs.',
  },
  committee: {
    none: 'Same chain, four operators who don\'t trust each other. The colored dot on each block is the pen: who led it. Leadership rotates every block, and a block counts only once enough of the committee has signed it.',
    stop: 'Basil sleeps through his turn; three of four turns out to be enough, and the chain barely blinks — check the pens: his slot simply went to the next leader. What exactly counts as "enough" — and why — is chapter 2\'s whole story.',
    censor: 'Justinian leaves you out of his block, #1339 — but your transaction has gossiped to all four, and the next pen is honest: you land in #1340, one block late. Censoring you forever means corrupting most of the committee, forever.',
    reorder: 'Honest limits: within #1339, Justinian still holds the pen — he orders himself first and you last, inside that one block, and the proof is green. But the pen moves on the very next block, and everyone can see what he did with his turn. Ordering power comes in short, visible turns.',
    forge: 'Same broken math — and yet the chain stays honest. Validators never trusted proofs to judge each other: every peer re-executes every block before signing it, so the forged block finds no quorum. Fiction now needs broken cryptography and most of the committee.',
  },
};

export function initPromiseMachine(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'promise_machine — every proof green, and yet');

  let mode: Mode = 'single';
  let fault: Fault = 'none';

  const scene = svg('svg', {
    viewBox: '0 0 680 188',
    role: 'img',
    'aria-label': 'A user sending a transaction through a sequencer (or committee) into a chain of blocks, with a validity-proof badge',
  });
  const caption = el('div', { class: 'readout', style: 'padding-bottom: 0.8rem; line-height: 1.55' });
  stage.append(scene, caption);

  /** A small right-pointing arrowhead at (x, y). */
  function arrow(x1: number, x2: number, y: number, color = FAINT): SVGElement[] {
    return [
      svg('line', { x1, y1: y, x2: x2 - 5, y2: y, stroke: color, 'stroke-width': 1.2 }),
      svg('path', { d: `M ${x2 - 6} ${y - 3.5} L ${x2} ${y} L ${x2 - 6} ${y + 3.5}`, fill: 'none', stroke: color, 'stroke-width': 1.2 }),
    ];
  }

  function draw(): void {
    scene.replaceChildren();
    const MID = 95; // the pipeline's center line

    // — you, and your transaction on its way in —
    scene.append(
      svg('circle', { cx: 52, cy: MID, r: 16, fill: TEXT }),
      svg('text', { x: 52, y: MID + 5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#0d1117' }, 'you'),
    );
    const bounced = fault === 'censor' && mode === 'single';
    const txColor = bounced ? 'var(--danger)' : TEXT;
    scene.append(...arrow(70, 116, MID));
    scene.append(
      svg('rect', { x: 120, y: MID - 9, width: 30, height: 18, rx: 4, fill: 'none', stroke: txColor, 'stroke-width': 1.5 }),
      svg('text', { x: 135, y: MID + 4, 'text-anchor': 'middle', 'font-size': 9, fill: txColor, 'font-family': 'var(--mono)' }, 'tx'),
    );
    if (bounced) {
      // the transaction comes back
      scene.append(svg('text', { x: 135, y: MID - 15, 'text-anchor': 'middle', 'font-size': 13, fill: 'var(--danger)' }, '↩'));
      scene.append(svg('line', { x1: 154, y1: MID, x2: 220, y2: MID, stroke: 'var(--danger)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3', opacity: 0.6 }));
    } else {
      scene.append(...arrow(154, 220, MID));
    }

    // — the machine in the middle —
    if (mode === 'single') {
      const dead = fault === 'stop';
      scene.append(
        svg('rect', { x: 225, y: 50, width: 130, height: 90, rx: 10, fill: '#1c2129', stroke: dead ? '#30363d' : 'var(--accent)', 'stroke-width': 2, opacity: dead ? 0.5 : 1 }),
        svg('text', { x: 290, y: 90, 'text-anchor': 'middle', 'font-size': 12, fill: dead ? MUTED : TEXT, 'font-weight': 600 }, 'THE sequencer'),
        svg('text', { x: 290, y: 114, 'text-anchor': 'middle', 'font-size': 15 }, dead ? '💤' : '⚙'),
      );
    } else {
      CAST.slice(0, 4).forEach((m, i) => {
        const x = 228 + (i % 2) * 66;
        const y = 52 + Math.floor(i / 2) * 46;
        const dead = fault === 'stop' && i === 1; // Basil, obviously
        scene.append(
          svg('rect', { x, y, width: 58, height: 40, rx: 8, fill: '#1c2129', stroke: dead ? '#30363d' : m.color, 'stroke-width': 1.8, opacity: dead ? 0.45 : 1 }),
          svg('text', { x: x + 29, y: y + 16, 'text-anchor': 'middle', 'font-size': 9.5, fill: dead ? MUTED : m.color, 'font-weight': 600 }, m.name),
          svg('text', { x: x + 29, y: y + 32, 'text-anchor': 'middle', 'font-size': 10.5 }, dead ? '💤' : i === 0 ? '👑' : '⚙'),
        );
      });
    }
    const stopped = fault === 'stop' && mode === 'single';
    scene.append(...arrow(360, 396, MID, stopped ? '#30363d' : FAINT));

    // — the chain coming out —
    // Where does your transaction land? The honest answer per scene:
    //   single: #1339, unless censored (never) or reordered (pushed to #1340)
    //   committee: #1339, unless censored (one block late: #1340)
    const yoursAt = (b: number): boolean => {
      if (stopped) return false;
      if (mode === 'single') {
        if (fault === 'censor' || fault === 'forge') return false;
        return fault === 'reorder' ? b === 2 : b === 1;
      }
      return fault === 'censor' ? b === 2 : b === 1;
    };

    for (let b = 0; b < 3; b++) {
      const x = 400 + b * 62;
      const forged = fault === 'forge' && mode === 'single' && b === 1;
      const yours = yoursAt(b);
      const label = stopped ? '' : forged ? 'forged' : yours ? 'you' : 'them';
      const stroke = stopped ? '#30363d' : forged ? 'var(--danger)' : yours ? 'var(--accent)' : '#30363d';
      scene.append(
        svg('rect', {
          x, y: 72, width: 50, height: 46, rx: 8,
          fill: stopped ? 'transparent' : PANEL,
          stroke,
          'stroke-width': yours || forged ? 2 : 1,
          'stroke-dasharray': stopped ? '4 4' : '',
        }),
        svg('text', { x: x + 25, y: 90, 'text-anchor': 'middle', 'font-size': 9, fill: MUTED, 'font-family': 'var(--mono)' }, stopped ? '' : `#${1338 + b}`),
        svg('text', { x: x + 25, y: 106, 'text-anchor': 'middle', 'font-size': 9.5, fill: forged ? 'var(--danger)' : yours ? 'var(--accent)' : MUTED }, label),
      );
      // the pen: who led this block (one unchanging pen in single mode)
      if (!stopped) {
        const penColor = mode === 'single' ? 'var(--accent)' : CAST[PEN[b]!]!.color;
        scene.append(svg('circle', { cx: x + 9, cy: 81, r: 3.5, fill: penColor }));
      }
      // reorder markers: between blocks (single) vs inside the leader's block (committee)
      if (fault === 'reorder' && mode === 'single' && b === 1) {
        scene.append(svg('text', { x: x + 56, y: 66, 'text-anchor': 'middle', 'font-size': 12, fill: 'var(--danger)' }, '⇄'));
      }
      if (fault === 'reorder' && mode === 'committee' && b === 1) {
        scene.append(svg('text', { x: x + 40, y: 88, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--danger)' }, '⇄'));
      }
    }
    scene.append(svg('text', { x: 592, y: MID + 4, 'font-size': 13, fill: FAINT }, stopped ? '✕' : '…'));

    // committee mode rejecting a forged block: it exists, and goes nowhere
    if (fault === 'forge' && mode === 'committee') {
      scene.append(
        svg('rect', { x: 400, y: 22, width: 50, height: 34, rx: 8, fill: 'transparent', stroke: 'var(--danger)', 'stroke-width': 1.2, 'stroke-dasharray': '4 3', opacity: 0.85 }),
        svg('text', { x: 425, y: 43, 'text-anchor': 'middle', 'font-size': 9.5, fill: 'var(--danger)', 'text-decoration': 'line-through' }, 'forged'),
        svg('text', { x: 458, y: 43, 'font-size': 8.5, fill: MUTED }, '✗ re-executed by all four — no quorum'),
      );
    }

    // — the badge: green through every verb, red only when the math breaks —
    const broken = fault === 'forge';
    const badgeText = broken ? 'proofs: ✗ forgeable' : stopped ? 'proofs: ✓ (idle)' : 'proofs: ✓ all green';
    const badgeColor = broken ? 'var(--danger)' : 'var(--ok)';
    const bw = badgeText.length * 7 + 26;
    scene.append(
      svg('rect', { x: 668 - bw, y: 148, width: bw, height: 30, rx: 15, fill: broken ? 'rgba(248,81,73,0.10)' : 'rgba(63,185,80,0.12)', stroke: badgeColor, 'stroke-width': 1.5 }),
      svg('text', { x: 668 - bw / 2, y: 167, 'text-anchor': 'middle', 'font-size': 11.5, fill: badgeColor, 'font-family': 'var(--mono)' }, badgeText),
    );

    caption.textContent = CAPTIONS[mode][fault];
    syncButtons();
  }

  // --- controls ---
  const faultBtns: Record<Exclude<Fault, 'none'>, HTMLButtonElement> = {
    stop: button('💤 stop', () => { fault = fault === 'stop' ? 'none' : 'stop'; draw(); }),
    censor: button('🙈 censor you', () => { fault = fault === 'censor' ? 'none' : 'censor'; draw(); }),
    reorder: button('🔀 reorder you', () => { fault = fault === 'reorder' ? 'none' : 'reorder'; draw(); }),
    forge: button('🧪 break the proving crypto', () => { fault = fault === 'forge' ? 'none' : 'forge'; draw(); }),
  };
  const modeBtn = button('⇆ replace with a committee', () => {
    mode = mode === 'single' ? 'committee' : 'single';
    draw();
  }, 'primary');

  function syncButtons(): void {
    (Object.keys(faultBtns) as (keyof typeof faultBtns)[]).forEach((k) => {
      faultBtns[k].className = fault === k ? 'danger' : '';
    });
    modeBtn.textContent = mode === 'single' ? '⇆ replace with a committee' : '⇆ back to a single sequencer';
  }

  controls.append(
    faultBtns.stop, faultBtns.censor, faultBtns.reorder,
    modeBtn,
    el('span', { style: 'flex: 1' }), // push the dangerous experiment to the edge
    faultBtns.forge,
    button('↺ reset', () => { mode = 'single'; fault = 'none'; draw(); }),
  );

  note.append(
    el('span', {},
      'The three verbs never touch the badge — ',
      el('strong', {}, 'validity constrains what is computed, never whether, for whom, or in what order'), '. ',
      'That gap is this guide\'s reason to exist. The flask is the one attack on the math itself — and the committee\'s answer even to that is arithmetic.'),
  );

  // devtools/test handle
  (host as HTMLElement & { promiseMachine?: unknown }).promiseMachine = {
    set: (m: Mode, f: Fault) => { mode = m; fault = f; draw(); },
    caption: () => caption.textContent,
    scene: () => scene.outerHTML,
  };

  draw();
}
