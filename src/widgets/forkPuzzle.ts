// Widget: the fork puzzle — the chapter's "you are the adversary" endcap.
//
// Committee of four. Two competing blocks, A and B, need certificates of 3
// votes each. The honest validators have already voted (once — that is what
// honest means here). The reader plays Justinian, the byzantine one, and may
// vote for BOTH blocks. Goal: complete both certificates, i.e. fork the chain.
//
// With one traitor of four it is impossible — and the widget shows exactly
// where the attempt dies. Then the reader can recruit Zoe, exceed the fault
// budget, and watch the fork happen. The lesson lands both ways.

import { frame, button, el } from './dom';
import { CAST } from '../site';

type Block = 'A' | 'B';

interface Validator {
  name: string;
  color: string;
  byzantine: boolean;
  honestVote: Block; // which block they honestly voted for (ignored if byzantine)
}

export function initForkPuzzle(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'fork_puzzle — you are Justinian now');

  // Fixed scenario: two proposals raced at the same height. Theodora and Zoe
  // saw A first; Basil woke up late and saw B first. All of them are honest:
  // one vote each. Justinian (the reader) may sign anything.
  const validators: Validator[] = [
    { name: CAST[0]!.name, color: CAST[0]!.color, byzantine: false, honestVote: 'A' }, // Theodora
    { name: CAST[1]!.name, color: CAST[1]!.color, byzantine: false, honestVote: 'B' }, // Basil
    { name: CAST[2]!.name, color: CAST[2]!.color, byzantine: false, honestVote: 'A' }, // Zoe
    { name: CAST[3]!.name, color: CAST[3]!.color, byzantine: true, honestVote: 'A' }, // Justinian = you
  ];
  const QUORUM = 3;

  // placed.get('Zoe|A') === true means Zoe's vote for A is in tray A.
  const placed = new Map<string, boolean>();
  let zoeRecruited = false;

  const row = el('div', { class: 'puzzle-row' });
  const trays = el('div', { class: 'trays' });
  const trayA = el('div', { class: 'tray a' });
  const trayB = el('div', { class: 'tray b' });
  trays.append(trayA, trayB);
  const banner = el('div', { class: 'puzzle-banner' });
  stage.append(row, trays, banner);

  function chipsFor(v: Validator): Block[] {
    return v.byzantine ? ['A', 'B'] : [v.honestVote];
  }

  function votesIn(block: Block): string[] {
    return validators.filter((v) => placed.get(`${v.name}|${block}`)).map((v) => v.name);
  }

  function draw(): void {
    // validator cards with their vote chips
    row.replaceChildren(
      ...validators.map((v) => {
        const card = el('div', { class: `puzzle-validator${v.byzantine ? ' byz' : ''}` });
        card.append(
          el('div', { class: 'vname', style: `color:${v.color}` }, v.name),
          el('div', { class: 'vrole' }, v.byzantine ? (v.name === 'Justinian' ? 'byzantine (you)' : 'byzantine (recruited)') : 'honest — votes once'),
          ...chipsFor(v).map((block) => {
            const key = `${v.name}|${block}`;
            const chip = el(
              'button',
              { class: `chip ${block.toLowerCase()}${placed.get(key) ? ' placed' : ''}`, type: 'button' },
              `vote ${block}`,
            );
            chip.addEventListener('click', () => {
              placed.set(key, !placed.get(key));
              draw();
            });
            return chip;
          }),
        );
        return card;
      }),
    );

    // trays
    for (const [tray, block] of [[trayA, 'A'], [trayB, 'B']] as const) {
      const votes = votesIn(block);
      const done = votes.length >= QUORUM;
      tray.className = `tray ${block.toLowerCase()}${done ? ' done' : ''}`;
      tray.replaceChildren(
        el('div', { class: 'tray-title' }, `certificate for block ${block} — needs ${QUORUM}`),
        el('div', {}, votes.length === 0 ? '—' : votes.join(' · ')),
        el('div', { class: 'cert' }, done ? `⛓ CERTIFIED (${votes.length}/${QUORUM})` : `${votes.length}/${QUORUM}`),
      );
    }

    // verdict
    const aDone = votesIn('A').length >= QUORUM;
    const bDone = votesIn('B').length >= QUORUM;
    if (aDone && bDone) {
      banner.className = 'puzzle-banner fork';
      banner.textContent =
        '⛓ FORK. Two conflicting blocks, both “final”. You needed two traitors out of four — f=1 was the contract, ' +
        'and you broke it with f=2. Small print: the two certificates together are signed, transferable proof of exactly ' +
        'who equivocated. You forked the chain and confessed in the same act.';
    } else if (aDone || bDone) {
      banner.className = 'puzzle-banner safe';
      banner.textContent = zoeRecruited
        ? 'One block certified. Keep going — with two traitors, the other certificate is now reachable…'
        : `Block ${aDone ? 'A' : 'B'} is final. The other certificate is stuck — every honest vote is spent, and honest validators do not vote twice. This is n=4, f=1 doing its job: you cannot fork it alone.`;
    } else {
      banner.className = 'puzzle-banner';
      banner.textContent = zoeRecruited
        ? 'Two byzantine votes are in play now (f exceeded). Try both certificates again.'
        : 'Place votes into the certificate trays. Your goal: get BOTH certificates to 3/3. Honest votes are already fixed — you control only Justinian.';
    }
  }

  const recruitBtn = button('😈 recruit Zoe (exceed f)', () => {
    zoeRecruited = !zoeRecruited;
    validators[2]!.byzantine = zoeRecruited;
    placed.clear();
    recruitBtn.textContent = zoeRecruited ? '↩ Zoe returns to honesty' : '😈 recruit Zoe (exceed f)';
    draw();
  }, 'danger');

  controls.append(
    recruitBtn,
    button('↺ reset votes', () => { placed.clear(); draw(); }),
  );

  note.append(
    el('span', {},
      'Counting argument for why you are stuck: both certificates together need 6 votes. ',
      'Three honest validators contribute one each, you contribute two — that is 5. ',
      'Forever one short. The missing vote ', el('strong', {}, 'is'), ' the safety guarantee.'),
  );

  draw();
}
