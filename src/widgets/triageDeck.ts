// Widget: the triage deck — five pages, and what to check first.
//
// Each card is a paging scenario played against a small dashboard excerpt,
// rendered as actual dashboard tiles — a staleness gauge with the heartbeat
// bound marked, counters that are red exactly when they mean adversary,
// sparklines whose *shape* (flat, regular, climbing) is the signal. Reading
// instruments instead of prose is the chapter's thesis, so the widget makes
// the reader do it. The tile colors teach the vocabulary: gold = weather and
// lag, red = strictly fault/adversary (invalid verdicts, evidence).
//
// The reader picks what to check first (every option can be explored; they
// are marked "first", "useful, second", or "not where the answer lives"),
// then makes the call and reads the diagnosis. The deck is authored from the
// alarm table and incident playbook in docs/src/consensus/operating.md —
// every reading is what that check would actually show, verified at writing
// time. Framed as practice, not quiz: exploring wrong options is the point.

import { frame, button, el, svg } from './dom';

type Quality = 'first' | 'useful' | 'herring';

interface Option {
  label: string;
  quality: Quality;
  reading: string; // what you see when you run this check
}

interface Tile {
  label: string; // the metric's name, mono
  value: string;
  sub?: string;
  state: 'plain' | 'warn' | 'alarm'; // gold = weather/lag · red = fault/adversary only
  spark?: 'flat' | 'comb' | 'climb'; // the shape IS the signal
  bar?: { value: number; bound: number }; // gauge with the alarm bound marked
  dots?: { on: number; of: number };
}

interface Card {
  pager: string;
  tiles: Tile[]; // the dashboard excerpt, drawn
  options: [Option, Option, Option];
  call: string; // diagnosis + action
  lesson: string;
}

const CARDS: Card[] = [
  {
    pager: 'PAGE · chain stalled: latest block is 14 minutes old (idle heartbeat: 10m)',
    tiles: [
      { label: 'block staleness', value: '14m', sub: 'heartbeat bound: 10m · climbing', state: 'warn', bar: { value: 14, bound: 10 } },
      { label: 'finalized view', value: 'frozen', sub: 'all reachable nodes agree', state: 'warn', spark: 'flat' },
      { label: 'fault evidence', value: '0', sub: 'all counters', state: 'plain' },
    ],
    options: [
      {
        label: 'count reachable validators vs quorum',
        quality: 'first',
        reading: 'Two of four validators unreachable (a cloud zone is having a day). Quorum is 3 — the committee cannot conclude anything: no notarizations, no nullifications, nothing. The chain is not broken; it is below quorum, pausing by design.',
      },
      {
        label: 'grep every validator\'s logs for panics',
        quality: 'useful',
        reading: 'The two reachable validators log timeouts and re-broadcast skip votes, nothing else. Useful confirmation, but it cannot tell you what the unreachable half is doing — the count could.',
      },
      {
        label: 'check the L1 provider',
        quality: 'herring',
        reading: 'L1 is fine. L1 trouble shows up as withhold verdicts and stalled deposits, not a fully frozen view counter. Not where this answer lives.',
      },
    ],
    call: 'Below-quorum committee. Restore either validator and the chain resumes on its own — no restart choreography, no operator action on the survivors. Nothing forked, nothing needs rolling back; you lost minutes of liveness and zero safety.',
    lesson: 'The first tool is always counting. A stopped chain with zero evidence is arithmetic, not mystery.',
  },
  {
    pager: 'PAGE? · dashboard oddity: view counter climbing forever on a chain with no traffic',
    tiles: [
      { label: 'block staleness', value: '8m', sub: 'heartbeat bound: 10m — inside it', state: 'plain', bar: { value: 8, bound: 10 } },
      { label: 'nullifications', value: '+1 / timeout', sub: 'steady as a metronome', state: 'plain', spark: 'comb' },
      { label: 'skipped views', value: 'elevated', sub: 'perfectly regular', state: 'plain', spark: 'comb' },
    ],
    options: [
      {
        label: 'compare block staleness against the heartbeat',
        quality: 'first',
        reading: '8 minutes since the last block, heartbeat is 10 — inside the bound. The next pulse is due in ~2 minutes; if it lands, everything is healthy.',
      },
      {
        label: 'watch the nullification counter',
        quality: 'useful',
        reading: 'Steady, regular ticks — one per leader timeout. That is the designed idle behavior: leaders with empty mempools decline their turns, consensus nullifies and rotates, forever. Rhythm this regular is a heartbeat, not a struggle.',
      },
      {
        label: 'restart the current leader',
        quality: 'herring',
        reading: 'There is no "current leader" to fix — leadership rotates every view, and every leader is declining on purpose. The restart accomplishes nothing except resetting that node\'s counters.',
      },
    ],
    call: 'Not an incident. An idle chain is not a quiet chain: between heartbeats, views time out and rotate by design, and dashboards tick on a chain producing nothing. The alarm line is block staleness beyond the heartbeat plus a margin — and it hasn\'t crossed.',
    lesson: 'Skipped views are a weather report. The signal is staleness against the heartbeat, never view churn — and a perfectly regular sparkline is rhythm, not distress.',
  },
  {
    pager: 'PAGE · validator-2 cannot vouch: withhold verdicts climbing; chain healthy otherwise',
    tiles: [
      { label: 'verify: withhold', value: '+40/h', sub: 'validator-2 only', state: 'warn', spark: 'climb' },
      { label: 'verify: invalid', value: '0', sub: 'everywhere', state: 'plain' },
      { label: 'chain', value: 'finalizing', sub: 'quorum holds without validator-2', state: 'plain' },
    ],
    options: [
      {
        label: 'check validator-2\'s L1 provider',
        quality: 'first',
        reading: 'Its L1 RPC has been timing out for an hour. Proposals cite L1 deposits this node hasn\'t observed yet, so its authenticity checks answer "cannot vouch for this yet" — withhold. Lag, not lies.',
      },
      {
        label: 'grep validator-2 for "speculative state at capacity"',
        quality: 'useful',
        reading: 'Not present — so it isn\'t a backlogged pipeline this time. That line is the other classic withhold cause, and worth ruling out; the alarm row lists all three.',
      },
      {
        label: 'check clock sync on validator-2 and recent proposers',
        quality: 'useful',
        reading: 'NTP is fine on all of them. Timestamp skew is the third withhold cause — a proposer\'s clock running ahead of the verifier\'s — and also not it today.',
      },
    ],
    call: 'Withholds are this validator saying "I can\'t vouch yet" — here because its L1 view lags. Fix the L1 provider; the condition clears itself when the cause does. The committee never needed your urgency: it has quorum without validator-2, and the verdict labels told you this was lag, not attack.',
    lesson: 'Withhold and invalid are different words on purpose: one means "my node lags", the other means "someone lied". Triage reads the label first — that\'s why the withhold tile is gold, not red.',
  },
  {
    pager: 'PAGE · red counter: invalid verify verdicts on three of four validators — during a rolling deploy',
    tiles: [
      { label: 'verify: invalid', value: 'climbing', sub: 'every validator but one', state: 'alarm', spark: 'climb' },
      { label: 'rejected proposals', value: '100%', sub: 'all from the upgraded node', state: 'alarm' },
      { label: 'rollout', value: '1 / 4', sub: 'binaries updated', state: 'plain', dots: { on: 1, of: 4 } },
    ],
    options: [
      {
        label: 'halt the rollout',
        quality: 'first',
        reading: 'Done — and this is the alarm table\'s literal first response. Three honest validators permanently rejecting one node\'s blocks is the operational signature of a state-transition divergence: the new binary executes differently.',
      },
      {
        label: 'read the rejecting validators\' logs',
        quality: 'useful',
        reading: '"block failed re-execution; rejecting" — with the height and the proposer. The upgraded node builds blocks whose outcomes nobody else can reproduce. The committee is refusing them before finality, exactly as designed; its blocks simply never get votes.',
      },
      {
        label: 'restart the three rejecting validators',
        quality: 'herring',
        reading: 'They are the healthy ones. Restarting the majority because it disagrees with the minority is triage upside-down — and it would change nothing: they would re-execute and reject again.',
      },
    ],
    call: 'A diverging binary, caught by verify-before-vote: the chain rode through it, the bad node only wasted its leader turns. Halt the rollout, investigate the execution change, and rebuild the diverged validator from a floor once the cause is fixed. Note what did not happen: nothing invalid finalized.',
    lesson: 'Invalid verdicts are never lag. On an honest committee they mean divergence — freeze rollouts first, investigate second.',
  },
  {
    pager: 'PAGE · fault evidence: conflicting notarize votes recorded — culprit named: validator-3',
    tiles: [
      { label: 'conflicting_notarize', value: '2', sub: 'identical on every validator', state: 'alarm' },
      { label: 'culprit', value: 'validator-3', sub: 'signed votes, twice, same view', state: 'alarm' },
      { label: 'chain', value: 'finalizing', sub: 'normally', state: 'plain' },
    ],
    options: [
      {
        label: 'count the fault budget',
        quality: 'first',
        reading: 'n = 4, f = 1: one equivocating member is inside the budget. Safety held by arithmetic the whole time — the overlap argument from chapter 2 needed no operator. You have time to do this properly.',
      },
      {
        label: 'confirm the evidence in the logs',
        quality: 'useful',
        reading: 'Two signed, conflicting votes from validator-3\'s key, same view — transferable proof naming the culprit, recorded identically on every validator. This is not a heuristic; it is a signed confession.',
      },
      {
        label: 'check the chain fingerprint across nodes',
        quality: 'herring',
        reading: 'All identical. Fingerprint drift is misconfiguration; equivocation is a key signing two conflicting things. Different diseases, different tests.',
      },
    ],
    call: 'Treat validator-3\'s key as compromised (equivocation is what a stolen key does, and honest software cannot do it — the journal forbids it). Schedule the validator out of the committee at an epoch boundary — the calm append-and-restart you stepped through above. What to do beyond removal is deliberately a policy question; the protocol\'s job was keeping the chain safe, and it did.',
    lesson: 'Evidence counters are the one alarm that means adversary — and even then the response is scheduling, not heroics.',
  },
];

const QUALITY_STYLE: Record<Quality, { tag: string; color: string }> = {
  first: { tag: 'check this first', color: 'var(--accent)' },
  useful: { tag: 'useful, second', color: 'var(--gold)' },
  herring: { tag: 'not where the answer lives', color: '#8b949e' },
};

const STATE_COLOR: Record<Tile['state'], string> = {
  plain: 'var(--text, #e6edf3)',
  warn: 'var(--gold)',
  alarm: 'var(--danger)',
};

// ---- tile graphics: the shape is the signal --------------------------------

function sparkSvg(kind: NonNullable<Tile['spark']>, color: string): SVGSVGElement {
  const kids: SVGElement[] = [];
  if (kind === 'flat') {
    kids.push(svg('line', { x1: 2, y1: 8, x2: 62, y2: 8, stroke: color, 'stroke-width': 1.5 }));
  } else if (kind === 'comb') {
    for (let i = 0; i < 8; i++) {
      kids.push(svg('line', { x1: 5 + i * 8, y1: 13, x2: 5 + i * 8, y2: 3, stroke: color, 'stroke-width': 1.5 }));
    }
  } else {
    kids.push(svg('polyline', {
      points: '2,13 14,13 14,10 26,10 26,8 38,8 38,5 50,5 50,3 62,3',
      fill: 'none', stroke: color, 'stroke-width': 1.5,
    }));
  }
  return svg('svg', { viewBox: '0 0 64 16', width: 64, height: 16, 'aria-hidden': 'true' }, ...kids);
}

function barSvg(cfg: NonNullable<Tile['bar']>, color: string): SVGSVGElement {
  const scale = 92 / (cfg.bound * 1.5); // bound sits at 2/3 of the track
  const fill = Math.min(92, cfg.value * scale);
  const boundX = 2 + cfg.bound * scale;
  return svg('svg', { viewBox: '0 0 96 16', width: 96, height: 16, 'aria-hidden': 'true' },
    svg('rect', { x: 2, y: 6, width: 92, height: 4, rx: 2, fill: '#30363d' }),
    svg('rect', { x: 2, y: 6, width: fill, height: 4, rx: 2, fill: color }),
    svg('line', { x1: boundX, y1: 1, x2: boundX, y2: 15, stroke: '#8b949e', 'stroke-width': 1.2, 'stroke-dasharray': '2 2' }),
  );
}

function dotsRow(cfg: NonNullable<Tile['dots']>): SVGSVGElement {
  const kids: SVGElement[] = [];
  for (let i = 0; i < cfg.of; i++) {
    kids.push(svg('circle', {
      cx: 8 + i * 16, cy: 8, r: 4.5,
      fill: i < cfg.on ? 'var(--accent)' : 'transparent',
      stroke: i < cfg.on ? 'var(--accent)' : '#8b949e', 'stroke-width': 1.2,
    }));
  }
  return svg('svg', { viewBox: '0 0 64 16', width: 64, height: 16, 'aria-hidden': 'true' }, ...kids);
}

function tileEl(t: Tile): HTMLElement {
  const color = STATE_COLOR[t.state];
  const border = t.state === 'plain' ? 'var(--border, #30363d)' : `color-mix(in srgb, ${color} 55%, transparent)`;
  const kids: (Node | string)[] = [
    el('div', { style: 'font-family: var(--mono); font-size: 0.62rem; color: #8b949e; margin-bottom: 0.1rem' }, t.label),
    el('div', { style: `font-family: var(--mono); font-size: 0.95rem; color: ${t.state === 'plain' ? 'var(--text, #e6edf3)' : color}` }, t.value),
  ];
  if (t.bar) kids.push(barSvg(t.bar, t.state === 'plain' ? '#8b949e' : color));
  if (t.spark) kids.push(sparkSvg(t.spark, t.state === 'plain' ? '#8b949e' : color));
  if (t.dots) kids.push(dotsRow(t.dots));
  if (t.sub) kids.push(el('div', { style: 'font-size: 0.65rem; color: #8b949e; margin-top: 0.1rem' }, t.sub));
  return el('div', {
    style: `border: 1px solid ${border}; border-radius: 8px; padding: 0.4rem 0.6rem; min-width: 118px; flex: 1 1 auto; display: flex; flex-direction: column; align-items: flex-start`,
  }, ...kids);
}

export function initTriageDeck(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'triage_deck — you are on call now');

  let at = 0;
  const explored: Set<number>[] = CARDS.map(() => new Set());
  const called: boolean[] = CARDS.map(() => false);

  const pager = el('div', {
    style: 'margin: 0.7rem 1rem 0.4rem; padding: 0.5rem 0.8rem; border: 1px solid var(--gold); border-radius: 8px; font-family: var(--mono); font-size: 0.78rem; color: var(--gold)',
  });
  const dash = el('div', { style: 'padding: 0 1rem 0.45rem; display: flex; gap: 0.4rem; flex-wrap: wrap' });
  const optionsBox = el('div', { style: 'padding: 0 1rem; display: flex; flex-direction: column; gap: 0.35rem' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(pager, dash, optionsBox, panel);

  function draw(): void {
    const c = CARDS[at]!;
    const seen = explored[at]!;
    pager.textContent = `${at + 1}/${CARDS.length} · ${c.pager}`;
    dash.replaceChildren(...c.tiles.map(tileEl));

    optionsBox.replaceChildren(
      el('div', { style: 'font-size: 0.8rem; color: #8b949e; margin-bottom: 0.1rem' }, 'What do you check first?'),
      ...c.options.map((o, i) => {
        const isSeen = seen.has(i);
        const q = QUALITY_STYLE[o.quality];
        const row = el('div', {});
        const b = button(o.label, () => { seen.add(i); draw(); });
        if (isSeen) {
          b.className = '';
          b.disabled = true;
          row.append(
            el('div', { style: 'display: flex; gap: 0.5rem; align-items: baseline; flex-wrap: wrap' },
              b,
              el('span', { style: `font-family: var(--mono); font-size: 0.68rem; color: ${q.color}` }, q.tag)),
            el('div', { style: 'font-size: 0.82rem; color: var(--text, #e6edf3); padding: 0.25rem 0 0.15rem 0.4rem; border-left: 2px solid ' + q.color + '; margin: 0.2rem 0 0.2rem 0.2rem' }, o.reading),
          );
        } else {
          row.append(b);
        }
        return row;
      }),
    );

    if (called[at]) {
      panel.replaceChildren(
        el('div', { style: 'margin-bottom: 0.35rem' }, el('strong', { style: 'color: var(--accent)' }, 'the call')),
        el('div', { style: 'margin-bottom: 0.4rem' }, CARDS[at]!.call),
        el('div', { style: 'color: #8b949e' }, el('strong', {}, 'keep: '), CARDS[at]!.lesson),
      );
    } else if (seen.size > 0) {
      panel.replaceChildren(
        el('div', { style: 'color: #8b949e' }, 'Explore more checks, or make the call when you\'re ready.'),
      );
    } else {
      panel.replaceChildren(
        el('div', { style: 'color: #8b949e' }, 'Read the page and the dashboard tiles, then pick a first check. Wrong picks cost nothing here — that\'s why we practice.'),
      );
    }
    callBtn.disabled = called[at] || explored[at]!.size === 0;
    backBtn.disabled = at === 0;
    nextBtn.disabled = at === CARDS.length - 1;
  }

  const callBtn = button('⚖ make the call', () => { called[at] = true; draw(); }, 'primary');
  const backBtn = button('◀ previous page', () => { at = Math.max(0, at - 1); draw(); });
  const nextBtn = button('next page ▶', () => { at = Math.min(CARDS.length - 1, at + 1); draw(); });
  controls.append(backBtn, nextBtn, callBtn, button('↺ reset deck', () => {
    at = 0;
    explored.forEach((s) => s.clear());
    called.fill(false);
    draw();
  }));

  note.append(
    el('span', {},
      'Five pages, one reflex: read the ', el('strong', {}, 'labels'), ' before touching anything — staleness vs heartbeat, withhold vs invalid, evidence vs everything else. ',
      'Gold means weather or lag; red is reserved for fault and adversary. The dashboard was designed so the first question answers itself.'),
  );

  // devtools/test handle
  (host as HTMLElement & { triageDeck?: unknown }).triageDeck = {
    go: (i: number) => { at = Math.max(0, Math.min(CARDS.length - 1, i)); draw(); },
    explore: (i: number) => { explored[at]!.add(i); draw(); },
    call: () => { called[at] = true; draw(); },
    at: () => at,
    panel: () => panel.textContent,
    cards: () => CARDS.length,
    tiles: () => CARDS[at]!.tiles.map((t) => `${t.label}: ${t.value}`),
  };

  draw();
}
