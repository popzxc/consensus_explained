// Widget: the triage deck — five pages, and what to check first.
//
// Each card is a paging scenario played against a small dashboard excerpt.
// The reader picks what to check first (every option can be explored; they
// are marked "first", "useful, second", or "not where the answer lives"),
// then makes the call and reads the diagnosis. The deck is authored from the
// alarm table and incident playbook in docs/src/consensus/operating.md —
// every reading is what that check would actually show, verified at writing
// time. Framed as practice, not quiz: exploring wrong options is the point.

import { frame, button, el } from './dom';

type Quality = 'first' | 'useful' | 'herring';

interface Option {
  label: string;
  quality: Quality;
  reading: string; // what you see when you run this check
}

interface Card {
  pager: string;
  dash: string[]; // dashboard excerpt lines (mono)
  options: [Option, Option, Option];
  call: string; // diagnosis + action
  lesson: string;
}

const CARDS: Card[] = [
  {
    pager: 'PAGE · chain stalled: latest block is 14 minutes old (idle heartbeat: 10m)',
    dash: [
      'block staleness: 14m and climbing · every validator agrees',
      'finalized view: frozen on all reachable nodes',
      'fault evidence counters: 0',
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
    dash: [
      'blocks: none for 8 minutes (idle heartbeat: 10m)',
      'nullifications: ticking steadily, ~one per leader timeout',
      'skipped-view rate: elevated and perfectly regular',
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
    lesson: 'Skipped views are a weather report. The signal is staleness against the heartbeat, never view churn.',
  },
  {
    pager: 'PAGE · validator-2 cannot vouch: withhold verdicts climbing; chain healthy otherwise',
    dash: [
      'verify verdicts (withhold): +40/hour on validator-2 only',
      'verify verdicts (invalid): 0 everywhere',
      'chain: finalizing normally (quorum without validator-2)',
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
    lesson: 'Withhold and invalid are different words on purpose: one means "my node lags", the other means "someone lied". Triage reads the label first.',
  },
  {
    pager: 'PAGE · red counter: invalid verify verdicts on three of four validators — during a rolling deploy',
    dash: [
      'verify verdicts (invalid): incrementing on every validator except the one just upgraded',
      'proposer correlation: every rejected block was proposed by the upgraded node',
      'rollout status: 1 of 4 binaries updated',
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
    dash: [
      'consensus activity (conflicting_notarize): 2, on every validator\'s counter',
      'logs: evidence naming validator-3\'s key, twice, same view',
      'chain: finalizing normally',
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

export function initTriageDeck(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'triage_deck — you are on call now');

  let at = 0;
  const explored: Set<number>[] = CARDS.map(() => new Set());
  const called: boolean[] = CARDS.map(() => false);

  const pager = el('div', {
    style: 'margin: 0.7rem 1rem 0.4rem; padding: 0.5rem 0.8rem; border: 1px solid var(--gold); border-radius: 8px; font-family: var(--mono); font-size: 0.78rem; color: var(--gold)',
  });
  const dash = el('div', { style: 'padding: 0 1rem 0.4rem; font-family: var(--mono); font-size: 0.72rem; color: #8b949e; display: flex; flex-direction: column; gap: 0.15rem' });
  const optionsBox = el('div', { style: 'padding: 0 1rem; display: flex; flex-direction: column; gap: 0.35rem' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(pager, dash, optionsBox, panel);

  function draw(): void {
    const c = CARDS[at]!;
    const seen = explored[at]!;
    pager.textContent = `${at + 1}/${CARDS.length} · ${c.pager}`;
    dash.replaceChildren(...c.dash.map((l) => el('div', {}, `· ${l}`)));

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
        el('div', { style: 'color: #8b949e' }, 'Read the page and the dashboard excerpt, then pick a first check. Wrong picks cost nothing here — that\'s why we practice.'),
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
      'The dashboard was designed so the first question answers itself.'),
  );

  // devtools/test handle
  (host as HTMLElement & { triageDeck?: unknown }).triageDeck = {
    go: (i: number) => { at = Math.max(0, Math.min(CARDS.length - 1, i)); draw(); },
    explore: (i: number) => { explored[at]!.add(i); draw(); },
    call: () => { called[at] = true; draw(); },
    at: () => at,
    panel: () => panel.textContent,
    cards: () => CARDS.length,
  };

  draw();
}
