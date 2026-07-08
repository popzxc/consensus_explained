// Widget: the design workbench — reinvent forty years with three dials.
//
// The chapter's thesis made tactile: the whole protocol family is one skeleton
// with three design choices — who leads, what happens when a view fails, and
// how votes travel. Every combination is judged honestly: four of them are the
// protocols from the timeline (plus one hidden bonus), and every other cell
// names the specific way that design hurts. The reader's mission: rediscover
// all four ancestors, then try to find a cell that strictly beats Simplex —
// and fail, which is the point.
//
// The verdict table is hand-written from the literature, not composed by
// rules: each cell should survive an expert's raised eyebrow.

import { frame, button, el } from './dom';

type Leader = 'stable' | 'rotate';
type Failure = 'election' | 'locks' | 'implicit' | 'skip';
type Votes = 'broadcast' | 'leader';

interface Verdict {
  medal?: string; // named protocol this combo reinvents (also the medallion key)
  year?: string;
  text: string;
}

const MEDALS = ['PBFT', 'Tendermint', 'HotStuff', 'Simplex', 'Streamlet'] as const;
type Medal = (typeof MEDALS)[number];

const VERDICTS: Record<`${Leader}|${Failure}|${Votes}`, Verdict> = {
  'stable|election|broadcast': {
    medal: 'PBFT', year: '1999',
    text: 'You rebuilt PBFT — the protocol that made "practical" true. It ran a byzantine filesystem at roughly a 3% penalty and settled the argument. The fine print: your unhappy path is a whole second protocol, and it fires exactly when the system is having its worst day.',
  },
  'stable|election|leader': {
    text: 'A leaner PBFT: aggregation slims the happy path nicely — but the election subprotocol is still there, still feared, and now it leans on a collector who might be the very node that failed. Research explored this corner; the next real jump was making the election disappear, not cheaper.',
  },
  'stable|locks|broadcast': {
    text: 'A trap: your leader is permanent, but your failure story is "time out and move on" — move on to whom? You now need a successor rule, which is rotation, which this dial says you refused. Stable leadership and silent timeouts don’t compose.',
  },
  'stable|locks|leader': {
    text: 'Same missing successor as the cell before, one worse: your votes route through the leader you are timing out on. When the leader is the fault, a leader-shaped pipe is exactly what you can’t use.',
  },
  'stable|implicit|broadcast': {
    text: 'A permanent leader whose failure is handled by walking away — to where? "The freshest certificate carries safety" only helps if someone new shows up to extend it. Here, silence loops back to the node that went silent. Safe, and going nowhere.',
  },
  'stable|implicit|leader': {
    text: 'Every road runs through a leader who never changes and whose death is never even provable. Nothing conflicting will ever finalize — because nothing will ever finalize. The dial you are missing is rotation.',
  },
  'stable|skip|broadcast': {
    text: 'The committee can now certify "this view is dead"… and then the same leader leads the next one. You have built a beautifully documented way to be stuck. Skip certificates only buy progress if leadership moves when a view dies.',
  },
  'stable|skip|leader': {
    text: 'Two problems stacked: the skip certificate must be assembled by someone other than the failed leader, and even certified, the next view belongs to the same node. Rotation isn’t decoration — it is what makes "skip" mean something.',
  },
  'rotate|election|broadcast': {
    text: 'Rotation and an election subprotocol: you pay PBFT’s scariest machinery on every hiccup, without keeping the stable leader it was built to protect. Protocols near this corner shipped (Istanbul BFT’s round-change lives close by) — and the round-change logic is famously where their bugs pooled.',
  },
  'rotate|election|leader': {
    text: 'An elected leader per view, votes aggregated by that leader — you are circling HotStuff’s insight without landing it: if a fresh leader starts every view anyway, the election can just be… the view starting. Drop the ceremony and you arrive one click away.',
  },
  'rotate|locks|broadcast': {
    medal: 'Tendermint', year: '2014',
    text: 'You rebuilt Tendermint — the protocol that carried BFT onto open networks. One protocol for good days and bad: rotation, timeouts, and a locking rule so you can never be tricked into contradicting your earlier vote. The bill: the lock rule is genuinely subtle, and the chain decides one block at a time, in lockstep.',
  },
  'rotate|locks|leader': {
    text: 'Tendermint’s shape with HotStuff’s plumbing. It can be made to work, but locks travel badly through an aggregator: proving "I may unlock now" wants everyone’s lock state — the very thing leader-side aggregation compresses away. HotStuff’s actual answer was to replace locks with certificate freshness.',
  },
  'rotate|implicit|broadcast': {
    medal: 'Streamlet', year: '2020',
    text: 'A hidden ancestor: Streamlet, the protocol famous for fitting on an index card — beloved for teaching, and a direct relative of Simplex’s mindset. Its price: time marches in fixed synchronized epochs and finality arrives lazily, several blocks late. Simplex kept the simplicity and bought the latency back with one move: the skip vote.',
  },
  'rotate|implicit|leader': {
    medal: 'HotStuff', year: '2018',
    text: 'You rebuilt HotStuff — rotation so routine that replacing a leader is just "the next view begins", votes aggregated into one certificate per view, views chained into a pipeline. The lineage Diem industrialized; it scales to committees of hundreds. The bill: three phases to finality, and edge cases that arrive pipelined, three at a time.',
  },
  'rotate|skip|broadcast': {
    medal: 'Simplex', year: '2023',
    text: 'You rebuilt Simplex. Failure is a first-class vote: "this view is dead" gets certified exactly like "this block is good", so the committee moves on evidence, never on silence — no locks, no election, no pipeline obligations. The honest bill: all-to-all voting is O(n²) messages, which a committee of 4–40 never feels and a committee of 400 would.',
  },
  'rotate|skip|leader': {
    text: 'Skip certificates assembled by… the next leader? Now the proof that view N died is hostage to view N+1’s leader being alive; two unlucky leaders in a row and no one can prove anything happened. Skip votes want broadcast — the point is that everyone learns "it’s dead" at once, from no one in particular.',
  },
};

interface Dial<T extends string> {
  title: string;
  options: { value: T; label: string }[];
}

const LEADER_DIAL: Dial<Leader> = {
  title: 'who leads?',
  options: [
    { value: 'stable', label: 'one leader, until it fails' },
    { value: 'rotate', label: 'a new leader every view' },
  ],
};
const FAILURE_DIAL: Dial<Failure> = {
  title: 'when a view fails?',
  options: [
    { value: 'election', label: 'run an election subprotocol' },
    { value: 'locks', label: 'time out; carry locks forward' },
    { value: 'implicit', label: 'walk away; freshest certificate wins' },
    { value: 'skip', label: 'vote to skip — certify the failure' },
  ],
};
const VOTES_DIAL: Dial<Votes> = {
  title: 'how do votes travel?',
  options: [
    { value: 'broadcast', label: 'everyone, to everyone' },
    { value: 'leader', label: 'through the leader, aggregated' },
  ],
};

export function initBftDesigner(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'design_workbench — reinvent forty years');

  // History starts where you start: 1999.
  let leader: Leader = 'stable';
  let failure: Failure = 'election';
  let votes: Votes = 'broadcast';
  const found = new Set<Medal>();

  const dials = el('div', { style: 'padding: 0.5rem 1rem 0.25rem; display: flex; flex-direction: column; gap: 0.55rem' });
  const verdictPanel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  const medallions = el('div', { style: 'padding: 0 1rem 0.9rem; display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: center' });
  stage.append(dials, verdictPanel, medallions);

  const optionBtns: HTMLButtonElement[] = [];
  function dialRow<T extends string>(dial: Dial<T>, get: () => T, set: (v: T) => void): HTMLElement {
    const row = el('div', { style: 'display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: baseline' });
    row.append(el('span', {
      style: 'font-family: var(--mono); font-size: 0.75rem; color: #8b949e; min-width: 10.5rem',
    }, dial.title));
    for (const opt of dial.options) {
      const b = button(opt.label, () => { set(opt.value); draw(); });
      b.dataset['value'] = opt.value;
      b.dataset['dial'] = dial.title;
      const sync = (): void => { b.className = get() === opt.value ? 'primary' : ''; };
      optionBtns.push(b);
      syncFns.push(sync);
      row.append(b);
    }
    return row;
  }
  const syncFns: (() => void)[] = [];

  dials.append(
    dialRow(LEADER_DIAL, () => leader, (v) => { leader = v; }),
    dialRow(FAILURE_DIAL, () => failure, (v) => { failure = v; }),
    dialRow(VOTES_DIAL, () => votes, (v) => { votes = v; }),
  );

  function draw(): void {
    const verdict = VERDICTS[`${leader}|${failure}|${votes}`];
    if (verdict.medal) found.add(verdict.medal as Medal);

    verdictPanel.replaceChildren(
      verdict.medal
        ? el('div', { style: 'margin-bottom: 0.4rem' },
            el('strong', { style: 'color: var(--accent)' }, `⚙ you invented ${verdict.medal} (${verdict.year})`))
        : el('div', { style: 'margin-bottom: 0.4rem' },
            el('strong', { style: 'color: var(--gold)' }, '⚠ nobody ships this one')),
      el('div', {}, verdict.text),
    );

    medallions.replaceChildren(
      el('span', { style: 'font-family: var(--mono); font-size: 0.75rem; color: #8b949e' }, 'rediscovered:'),
      ...MEDALS.map((m) => {
        const isBonus = m === 'Streamlet';
        const got = found.has(m);
        if (isBonus && !got) {
          return el('span', { class: 'chip', style: 'opacity: 0.4; cursor: default' }, '?????');
        }
        return el('span', {
          class: 'chip',
          style: got
            ? `border-color: var(--accent); color: var(--accent); cursor: default${isBonus ? '; border-style: dashed' : ''}`
            : 'opacity: 0.4; cursor: default',
        }, m);
      }),
    );
    syncFns.forEach((f) => f());
  }

  controls.append(
    button('↺ back to 1999 (and forget discoveries)', () => {
      leader = 'stable'; failure = 'election'; votes = 'broadcast';
      found.clear();
      draw();
    }),
  );

  note.append(
    el('span', {},
      'No cell on this board beats Simplex without paying somewhere else — heavier machinery, subtler rules, or slower finality. ',
      'At committee scale, ', el('strong', {}, 'simplicity is the feature'), '. That’s the chapter.'),
  );

  // devtools/test handle
  (host as HTMLElement & { bftDesigner?: unknown }).bftDesigner = {
    set: (l: Leader, f: Failure, v: Votes) => { leader = l; failure = f; votes = v; draw(); },
    verdict: () => verdictPanel.textContent,
    found: () => [...found],
  };

  draw();
}
