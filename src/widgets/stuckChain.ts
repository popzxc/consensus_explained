// Widget: the circularity — why on-chain governance needs a floor beneath it.
//
// The chapter's break-it endcap. The committee must change (a validator's key
// is compromised; schedule it out) but the chain is HALTED. The reader tries
// each lever and discovers the trap: a rotation written to the registry has to
// be included and finalized by the very committee that is stuck — governance
// through chain state cannot fix a chain that cannot make state. The escape is
// the break-glass floor: a config schedule entry takes precedence over the
// registry for its epochs, so operators can restart onto the new committee out
// of band.
//
// Purely operational/defensive — no attack content. Authored from
// docs/src/consensus/enabling.md ("The on-chain validator registry",
// "Break-glass: config overrides the registry").

import { frame, button, el } from './dom';

type Lever = 'registry' | 'wait' | 'breakglass';

interface Outcome {
  moved: boolean;
  title: string;
  body: string;
}

const OUTCOMES: Record<Lever, Outcome> = {
  registry: {
    moved: false,
    title: 'still stuck',
    body:
      'A rotation written to the on-chain registry is just another transaction: it has to be included in a block and finalized — by the very committee that is currently below quorum and finalizing nothing. The fix depends on the thing that is broken. This is the trap at the heart of any pure on-chain control plane: governance through chain state cannot move a chain that cannot make state.',
  },
  wait: {
    moved: false,
    title: 'still stuck (and it will stay that way)',
    body:
      'Nothing self-heals here. The compromised member is not merely offline — even if it were, waiting only helps when the pause is a lost-quorum blip that restoring a node fixes. A committee that must change its membership to recover will wait forever, because the mechanism to change membership is the one that is down.',
  },
  breakglass: {
    moved: true,
    title: 'the chain moves',
    body:
      'Break-glass: a config schedule entry takes precedence over the registry for its epochs. Operators agree the corrected committee out of band, deploy it as ordinary config, and restart — the same procedure as any committee change, no chain state required to land it. The entry is loud by design (it is meant to be temporary, and visible while it lasts); once the chain is healthy and governance has written the correct schedule on-chain, the override comes back out.',
  },
};

export function initStuckChain(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'stuck_chain — you cannot fix it from inside');

  let picked: Lever | null = null;

  const scene = el('div', { style: 'padding: 0.7rem 1rem 0.4rem' });
  const panel = el('div', { class: 'readout', style: 'line-height: 1.55' });
  stage.append(scene, panel);

  function draw(): void {
    const moved = picked ? OUTCOMES[picked].moved : false;
    const stateColor = moved ? 'var(--ok)' : 'var(--danger)';
    const stateText = moved
      ? 'chain RESUMING — new committee active, finality advancing again'
      : 'chain HALTED — committee below quorum, no blocks, no finalized state';

    scene.replaceChildren(
      el('div', {
        style: `border: 1px solid ${stateColor}; border-radius: 8px; padding: 0.5rem 0.8rem; font-family: var(--mono); font-size: 0.78rem; color: ${stateColor}; margin-bottom: 0.5rem`,
      }, stateText),
      el('div', { style: 'font-size: 0.85rem; color: #8b949e; line-height: 1.5' },
        'The situation: one validator\'s signing key is compromised, so the committee must change to exclude it. But with that member out of action the committee is below quorum — the chain has halted. You need to rotate the committee. How?'),
    );

    if (picked) {
      const o = OUTCOMES[picked];
      panel.replaceChildren(
        el('div', { style: 'margin-bottom: 0.35rem' },
          el('strong', { style: `color: ${o.moved ? 'var(--ok)' : 'var(--danger)'}` },
            `${o.moved ? '✓' : '✗'} ${o.title}`)),
        el('div', {}, o.body),
      );
    } else {
      panel.replaceChildren(el('div', { style: 'color: #8b949e' },
        'Pick a lever. Two of the three cannot work, and understanding *why* is the whole lesson — try them in any order.'));
    }

    leverBtns.registry.className = picked === 'registry' ? 'danger' : '';
    leverBtns.wait.className = picked === 'wait' ? 'danger' : '';
    leverBtns.breakglass.className = picked === 'breakglass' ? 'primary' : '';
  }

  const leverBtns: Record<Lever, HTMLButtonElement> = {
    registry: button('📝 write the rotation to the registry', () => { picked = 'registry'; draw(); }),
    wait: button('⏳ wait for it to recover', () => { picked = 'wait'; draw(); }),
    breakglass: button('🔨 break-glass: config override', () => { picked = 'breakglass'; draw(); }),
  };

  controls.append(
    leverBtns.registry, leverBtns.wait, leverBtns.breakglass,
    button('↺ reset', () => { picked = null; draw(); }),
  );

  note.append(
    el('span', {},
      'The rule underneath: ', el('strong', {}, 'a recovery path must never depend on the thing being recovered'),
      '. On-chain governance is powerful precisely because it lives in chain state — and useless for exactly the same reason when there is no chain state to live in. Config is the floor beneath it.'),
  );

  // devtools/test handle
  (host as HTMLElement & { stuckChain?: unknown }).stuckChain = {
    pick: (l: Lever) => { picked = l; draw(); },
    moved: () => (picked ? OUTCOMES[picked].moved : false),
    panel: () => panel.textContent,
  };

  draw();
}
