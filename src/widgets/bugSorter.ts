// Widget: the bug sorter — the chapter's endcap. Six bug shapes, four rungs:
// file each bug at the lowest layer that can catch it.
//
// The verdicts teach two things the prose claims: the sorting rule ("if a
// case can be expressed at a lower layer, it must be") and the
// discover-vs-pin distinction (chaos finds a bug once; a lower layer then
// pins it forever). Bug shapes are representative classes — the kinds of
// failures each layer exists for — not a tour of the codebase's history.

import { frame, button, el } from './dom';

type Layer = 'unit' | 'simulation' | 'integration' | 'chaos';

interface Bug {
  symptom: string;
  answer: Layer;
  why: string;
  pinned: string; // where it gets pinned once understood
}

const LAYERS: Layer[] = ['unit', 'simulation', 'integration', 'chaos'];

const BUGS: Bug[] = [
  {
    symptom: 'The quorum check accepts one vote fewer than it should — an off-by-one in the tally arithmetic.',
    answer: 'unit',
    why: 'Pure logic on one component: feed the tally votes, assert the threshold. No network, no committee, no process — the cheapest rung that can express it, so it must live there.',
    pinned: 'it already is the pin — a table-driven unit test over the arithmetic.',
  },
  {
    symptom: 'After a 2|2 partition heals, the committee never resumes: the certificate that concluded a view was lost in the split, and nothing ever re-broadcasts it.',
    answer: 'simulation',
    why: 'This needs a whole committee, a scripted partition, and exact message loss — cross-node protocol state that no unit test can hold. Integration might stumble onto it once a month; a simulated network with a seeded scheduler replays the deadly interleaving on demand, every run. (Chapter 4\'s toy simulator found precisely this shape while this guide was being built.)',
    pinned: 'a partition/heal scenario in the simulation corpus, run across seeds on every pull request.',
  },
  {
    symptom: 'A validator restarted with yesterday\'s configuration file boots into a state that cannot rejoin — a config-migration path regressed.',
    answer: 'integration',
    why: 'The bug lives in real config parsing and the real boot path — machinery the simulation deliberately does not model (it constructs its committees in code). This is a wiring truth, and wiring truths are the integration layer\'s whole job.',
    pinned: 'a restart-with-modified-config case in the multi-node integration harness.',
  },
  {
    symptom: 'Under sustained block production, block timestamps slowly outrun the wall clock; some forty minutes in, honest proposals start failing a validity bound and the chain sawtooths.',
    answer: 'chaos',
    why: 'A rate-times-drift interaction that needs real elapsed time to accumulate: per-scenario tests end long before it shows, and virtual clocks do not drift against wall time the way a live cadence does. Sustained, boring hours are the reagent — exactly what the rig has and no faster rung does.',
    pinned: 'once understood, the bound\'s arithmetic gets a unit test and the cadence a scenario — the rig discovers, the lower rungs pin.',
  },
  {
    symptom: 'One restart in roughly fifty panics: a background task still holds a storage lock while the next process is already starting.',
    answer: 'chaos',
    why: 'Teardown races need thousands of genuine process teardowns on a real kernel to fire. Simulated teardown is cooperative; the integration suite tears down tens of processes per run; the rig kills and restarts containers all night. This class is the rig\'s home turf.',
    pinned: 'a startup gate (refuse to start until the lock is actually free) plus an integration regression for the gate.',
  },
  {
    symptom: 'After a dependency upgrade, the bytes of a finality certificate changed.',
    answer: 'unit',
    why: 'The scariest-sounding bug on this list dies at the cheapest rung: golden fixtures pin every released encoding byte-for-byte, and the rule is that goldens pass unmodified — a fixture diff is the alarm, on the first pull request, before anything runs. Severity and layer are different axes.',
    pinned: 'it already is the pin — the golden corpus, plus the policy that released encodings are never edited, only versioned.',
  },
];

export function initBugSorter(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'bug_sorter — file it at the right layer');

  let at = 0;
  const chosen: (Layer | null)[] = BUGS.map(() => null);

  const header = el('div', { style: 'padding: 0.7rem 1rem 0.2rem; font-family: var(--mono); font-size: 0.75rem; color: #8b949e' });
  const symptom = el('div', { style: 'padding: 0 1rem 0.5rem; font-size: 0.92rem; line-height: 1.5' });
  const choices = el('div', { style: 'padding: 0 1rem 0.5rem; display: flex; gap: 0.35rem; flex-wrap: wrap' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(header, symptom, choices, panel);

  function score(): string {
    const answered = chosen.filter(Boolean).length;
    const right = chosen.filter((c, i) => c === BUGS[i]!.answer).length;
    return `${right}/${answered} filed at the lowest possible rung`;
  }

  function draw(): void {
    const b = BUGS[at]!;
    const c = chosen[at];
    header.textContent = `bug ${at + 1}/${BUGS.length} · ${score()}`;
    symptom.textContent = `“${b.symptom}”`;

    choices.replaceChildren(
      el('span', { style: 'font-size: 0.78rem; color: #8b949e; align-self: center' }, 'lowest layer that can catch it:'),
      ...LAYERS.map((l) => {
        const btn = button(l, () => { chosen[at] = l; draw(); });
        if (c) {
          btn.disabled = true;
          if (l === b.answer) btn.className = 'primary';
          else if (l === c) btn.className = 'danger';
        }
        return btn;
      }),
    );

    if (!c) {
      panel.replaceChildren(el('div', { style: 'color: #8b949e' },
        'Commit to an answer first — the point of the drill is the moment before the reveal.'));
    } else {
      const right = c === b.answer;
      panel.replaceChildren(
        el('div', { style: 'margin-bottom: 0.35rem' },
          el('strong', { style: right ? 'color: var(--accent)' : 'color: var(--gold)' },
            right ? `✓ ${b.answer}` : `filed at ${c} — it belongs at ${b.answer}`)),
        el('div', { style: 'margin-bottom: 0.4rem' }, b.why),
        el('div', { style: 'color: #8b949e' }, el('strong', {}, 'pinned at: '), b.pinned),
      );
    }
    backBtn.disabled = at === 0;
    nextBtn.disabled = at === BUGS.length - 1;
  }

  const backBtn = button('◀ previous', () => { at = Math.max(0, at - 1); draw(); });
  const nextBtn = button('next bug ▶', () => { at = Math.min(BUGS.length - 1, at + 1); draw(); }, 'primary');
  controls.append(backBtn, nextBtn, button('↺ reset', () => {
    at = 0; chosen.fill(null); draw();
  }));

  note.append(
    el('span', {},
      'Two of the six die at the cheapest rung — ', el('strong', {}, 'severity and layer are different axes'),
      '. And the two chaos bugs both end with a lower rung holding the pin: the rig discovers, it never guards.'),
  );

  // devtools/test handle
  (host as HTMLElement & { bugSorter?: unknown }).bugSorter = {
    go: (i: number) => { at = Math.max(0, Math.min(BUGS.length - 1, i)); draw(); },
    choose: (l: Layer) => { chosen[at] = l; draw(); },
    panel: () => panel.textContent,
    bugs: () => BUGS.length,
  };

  draw();
}
