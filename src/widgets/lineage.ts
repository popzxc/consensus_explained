// Widget: the lineage — forty years of consensus, as a clickable timeline.
//
// Six moments: two theory results that framed the problem (Byzantine Generals,
// FLP) and four protocols that answered each other's pain (PBFT, Tendermint,
// HotStuff, Simplex). Clicking a moment shows two things: the pain it answered,
// and the pain it left behind — because the next protocol is always a reaction
// to the second one.
//
// Teaching goal: history as a chain of reactions, not a parade of inventions.

import { frame, button, el, svg } from './dom';

interface Moment {
  year: number;
  name: string;
  authors: string;
  kind: 'theory' | 'protocol';
  answered: string; // the pain this moment responded to
  left: string; // the pain it left behind (what the next reaction is about)
}

const MOMENTS: Moment[] = [
  {
    year: 1982,
    name: 'Byzantine Generals',
    authors: 'Lamport, Shostak, Pease',
    kind: 'theory',
    answered:
      'Nothing — it created the problem instead. Agreement among machines that may not just crash but lie gets its name, its story, and its first bounds: the 3f + 1 you met in chapter 2 first appears here.',
    left: 'A problem statement, not a system. Byzantine tolerance stays a theory topic for seventeen years.',
  },
  {
    year: 1985,
    name: 'FLP impossibility',
    authors: 'Fischer, Lynch, Paterson',
    kind: 'theory',
    answered:
      'The hope that a clever enough protocol could guarantee agreement in a fully asynchronous network. It cannot — not even if only one participant may crash, and crash is the polite fault.',
    left: 'A fork in the road every later protocol must pick from: dodge FLP with timeouts (partial synchrony) or with randomness. The family below picks timeouts.',
  },
  {
    year: 1999,
    name: 'PBFT',
    authors: 'Castro & Liskov',
    kind: 'protocol',
    answered:
      'The belief that BFT was hopelessly academic. PBFT ran a byzantine-tolerant network filesystem about 3% slower than the unreplicated one. Practical was in the title, and for once it was true.',
    left:
      'The view change: replacing a failed leader is a separate, heavyweight subprotocol that fires precisely on the system’s worst day. Implementors feared it for a decade.',
  },
  {
    year: 2014,
    name: 'Tendermint',
    authors: 'Kwon & Buchman',
    kind: 'protocol',
    answered:
      'Open networks with money on them. Blockchains made "the leader is basically trustworthy" unaffordable, so Tendermint rotates the proposer every block and handles failure with ordinary votes — no special election, ever.',
    left:
      'The locking rule that keeps rotation safe is subtle enough to earn years of scrutiny, and the chain decides one block at a time, in lockstep.',
  },
  {
    year: 2018,
    name: 'HotStuff',
    authors: 'Yin, Malkhi, Reiter, Gueta, Abraham',
    kind: 'protocol',
    answered:
      'Two pains at once: view changes and scale. Leader replacement becomes "the next view simply starts", and votes aggregate through the leader into one certificate — linear cost, committees of hundreds. Diem industrialized it.',
    left:
      'Three phases to finality, and pipelining welds views together: fast, but edge cases now arrive three at a time. The complexity didn’t die — it moved into certificate bookkeeping.',
  },
  {
    year: 2023,
    name: 'Simplex',
    authors: 'Chan & Pass',
    kind: 'protocol',
    answered:
      'Twenty years of accumulated cleverness. Simplex makes failure a first-class vote — a dead view gets certified exactly like a good block — and the whole protocol fits in one head.',
    left:
      'All-to-all voting: O(n²) messages per view. A committee of 4–40 never feels it; a committee of 400 would. Simplicity, priced honestly.',
  },
];

export function initLineage(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'lineage — forty years of reactions');

  let selected = 0;

  const scene = svg('svg', {
    viewBox: '0 0 700 130',
    role: 'img',
    'aria-label': 'Timeline from 1982 to 2023: Byzantine Generals, FLP, PBFT, Tendermint, HotStuff, Simplex',
  });
  const card = el('div', { class: 'readout', style: 'padding-bottom: 0.9rem; line-height: 1.55' });
  stage.append(scene, card);

  const AXIS_Y = 72;
  const x = (year: number): number => 50 + ((year - 1978) / (2027 - 1978)) * 600;

  function draw(): void {
    scene.replaceChildren();

    // axis
    scene.append(svg('line', { x1: 30, y1: AXIS_Y, x2: 670, y2: AXIS_Y, stroke: '#30363d', 'stroke-width': 1.5 }));

    // the fifteen-year gap has a reason; mark it
    const btcX = x(2009);
    // caption hugs the left of its dashed line so it stays clear of the
    // Tendermint label sitting just to the right
    scene.append(
      svg('line', { x1: btcX, y1: AXIS_Y - 26, x2: btcX, y2: AXIS_Y + 14, stroke: '#484f58', 'stroke-dasharray': '3 3' }),
      svg('text', { x: btcX - 7, y: AXIS_Y + 26, 'text-anchor': 'end', 'font-size': 8.5, fill: '#8b949e' }, '2009: bitcoin ships —'),
      svg('text', { x: btcX - 7, y: AXIS_Y + 37, 'text-anchor': 'end', 'font-size': 8.5, fill: '#8b949e' }, 'open networks hold money now'),
    );

    // reaction arrows along the protocol chain
    const protos = MOMENTS.filter((m) => m.kind === 'protocol');
    for (let i = 0; i < protos.length - 1; i++) {
      const a = x(protos[i]!.year) + 9;
      const b = x(protos[i + 1]!.year) - 9;
      scene.append(
        svg('line', { x1: a, y1: AXIS_Y, x2: b - 4, y2: AXIS_Y, stroke: 'var(--accent)', 'stroke-width': 1.5, opacity: 0.45 }),
        svg('path', { d: `M ${b - 5} ${AXIS_Y - 3.5} L ${b} ${AXIS_Y} L ${b - 5} ${AXIS_Y + 3.5}`, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.5, opacity: 0.45 }),
      );
    }

    MOMENTS.forEach((m, i) => {
      const cx = x(m.year);
      const isSel = i === selected;
      const color = m.kind === 'theory' ? '#8b949e' : 'var(--accent)';
      // labels alternate above/below so the crowded right end stays readable
      const above = i % 2 === 0;
      const labelY = above ? AXIS_Y - 34 : AXIS_Y + 26;
      const yearY = above ? AXIS_Y - 22 : AXIS_Y + 38;

      const g = svg('g', { style: 'cursor: pointer' });
      if (m.kind === 'theory') {
        g.append(svg('rect', { x: cx - 6, y: AXIS_Y - 6, width: 12, height: 12, fill: '#161b22', stroke: color, 'stroke-width': isSel ? 2.5 : 1.5, transform: `rotate(45 ${cx} ${AXIS_Y})` }));
      } else {
        g.append(svg('circle', { cx, cy: AXIS_Y, r: 7, fill: '#161b22', stroke: color, 'stroke-width': isSel ? 2.5 : 1.5 }));
      }
      if (isSel) {
        g.append(m.kind === 'theory'
          ? svg('rect', { x: cx - 10, y: AXIS_Y - 10, width: 20, height: 20, fill: 'none', stroke: '#e6edf3', 'stroke-width': 1, opacity: 0.7, transform: `rotate(45 ${cx} ${AXIS_Y})` })
          : svg('circle', { cx, cy: AXIS_Y, r: 11, fill: 'none', stroke: '#e6edf3', 'stroke-width': 1, opacity: 0.7 }));
      }
      g.append(
        svg('text', { x: cx, y: labelY, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': isSel ? 700 : 600, fill: isSel ? '#e6edf3' : color }, m.name),
        svg('text', { x: cx, y: yearY, 'text-anchor': 'middle', 'font-size': 9, fill: '#8b949e', 'font-family': 'var(--mono)' }, String(m.year)),
      );
      g.addEventListener('click', () => select(i));
      scene.append(g);
    });

    const m = MOMENTS[selected]!;
    card.replaceChildren(
      el('div', { style: 'margin-bottom: 0.45rem' },
        el('strong', { style: m.kind === 'protocol' ? 'color: var(--accent)' : '' }, `${m.name} (${m.year})`),
        el('span', { style: 'color: #8b949e' }, ` — ${m.authors}`)),
      el('div', { style: 'margin-bottom: 0.45rem' },
        el('span', { style: 'color: #8b949e; font-family: var(--mono); font-size: 0.8em' }, m.kind === 'theory' ? 'established · ' : 'answered · '),
        m.answered),
      el('div', {},
        el('span', { style: 'color: #8b949e; font-family: var(--mono); font-size: 0.8em' }, 'left behind · '),
        m.left),
    );
    syncButtons();
  }

  function select(i: number): void {
    selected = i;
    draw();
  }

  const momentBtns = MOMENTS.map((m, i) => button(m.name, () => select(i)));
  function syncButtons(): void {
    momentBtns.forEach((b, i) => { b.className = i === selected ? 'primary' : ''; });
  }
  controls.append(...momentBtns, button('↺ start over', () => select(0)));

  note.append(
    el('span', {},
      'Every arrow is a grudge: each protocol exists because the previous one hurt somewhere specific. ',
      'Read each moment’s ', el('strong', {}, 'left behind'), ' line, then click the next — it’s the reply.'),
  );

  // devtools/test handle
  (host as HTMLElement & { lineage?: unknown }).lineage = {
    select,
    selected: () => MOMENTS[selected]!.name,
  };

  draw();
}
