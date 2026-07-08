// Widget: the threshold magic trick — any t shares, the same signature.
//
// A 4-member committee holds SHARES of one secret that has never existed in
// one place. The reader picks any 3 of the 4 shares, combines their partial
// signatures — and gets the exact same 96 bytes every time, verifying against
// ONE 48-byte group public key. Pick a different trio: same bytes. Pick only
// two: well-formed garbage, because below the threshold the key simply isn't
// there.
//
// Teaching goal: threshold signatures make the committee LOOK like a single
// signer — which is why a light client needs one key instead of a member
// list, and why bridges and light clients love this scheme.

import { frame, button, el } from './dom';
import { CAST } from '../site';
import {
  thresholdSetup, thresholdPartial, thresholdCombine, verify, toHex, sha256Of, voteMessage,
} from '../crypto/bls';

const N = 4;
const T = 3; // == the quorum, and that is not a coincidence

export function initThreshold(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'threshold_signing — any 3 of 4, same 96 bytes');

  const setup = thresholdSetup(N, T, 'consensus-explained:threshold-demo');
  // The same finalize message as the certificate inspector above — one story.
  const digestHex = toHex(sha256Of('zksync-os block #421, proposed by Zoe'));
  const message = voteMessage(7, 1337, digestHex);

  // Partial signatures exist up front; the reader's job is choosing subsets.
  const partials = setup.shares.map((share) => ({ x: share.x, signature: thresholdPartial(message, share) }));

  const selected = new Set<number>([0, 2, 3]); // Theodora, Zoe, Justinian — Basil naps again

  // --- group key card ---
  stage.append(
    el('div', { class: 'aggcard', style: 'border-color: var(--accent)' },
      el('div', {}, 'the committee\'s ONE public key (48 B) — no validator holds the secret behind it:'),
      el('div', { class: 'khex' }, `0x${toHex(setup.groupPublicKey)}`),
    ),
  );

  // --- share cards ---
  const grid = el('div', { class: 'sharegrid' });
  const checkboxes: HTMLInputElement[] = [];
  CAST.slice(0, N).forEach((m, i) => {
    const box = el('input', { type: 'checkbox' });
    box.checked = selected.has(i);
    box.addEventListener('change', () => {
      box.checked ? selected.add(i) : selected.delete(i);
      drawCount();
    });
    checkboxes.push(box);
    grid.append(
      el('div', { class: 'sharecard' },
        el('label', { style: `color:${m.color}` }, box, `${m.name} — share #${i + 1}`),
        el('div', { class: 'khex', title: `partial signature: 0x${toHex(partials[i]!.signature)}` },
          `partial: 0x${toHex(partials[i]!.signature).slice(0, 18)}…`),
      ),
    );
  });
  stage.append(grid);

  const countLine = el('div', { class: 'readout' });
  const attempts = el('ul', { class: 'attempts', 'aria-label': 'combination attempts' });
  stage.append(countLine, attempts);

  const history: { names: string; hex: string; ok: boolean }[] = [];

  function drawCount(): void {
    countLine.innerHTML =
      `${selected.size} of ${N} shares selected — threshold t = ${T}` +
      (selected.size >= T ? ' <span class="ok">(enough)</span>' : ' <span class="bad">(not enough)</span>');
  }

  function combineSelected(): void {
    const chosen = [...selected].sort();
    if (chosen.length === 0) return;
    const combined = thresholdCombine(chosen.map((i) => partials[i]!));
    const ok = verify(combined, message, setup.groupPublicKey);
    const hex = toHex(combined);
    const names = `{${chosen.map((i) => CAST[i]!.name).join(', ')}}`;
    history.unshift({ names, hex, ok });
    if (history.length > 8) history.pop();

    // Mark every successful combination whose bytes match another successful
    // one — with distinct subsets, that's the whole magic trick.
    const goodHexCounts = new Map<string, number>();
    for (const h of history) {
      if (h.ok) goodHexCounts.set(h.hex, (goodHexCounts.get(h.hex) ?? 0) + 1);
    }
    attempts.replaceChildren(
      ...history.map((h) =>
        el('li', {},
          `${h.names} → 0x${h.hex.slice(0, 14)}…${h.hex.slice(-6)} `,
          el('span', { class: h.ok ? 'ok' : 'bad' }, h.ok ? '✓ verifies vs the group key' : '✗ garbage — the key is not there'),
          h.ok && (goodHexCounts.get(h.hex) ?? 0) > 1 ? el('span', { class: 'same' }, '  ← identical bytes') : '',
        ),
      ),
    );
  }

  controls.append(
    button('⚡ combine selected shares', combineSelected, 'primary'),
    button('↺ clear attempts', () => { history.length = 0; attempts.replaceChildren(); }),
  );

  note.append(
    el('span', {},
      'The signed message is the same finalize vote as in the certificate above. ',
      'Every quorum-sized subset reconstructs the ', el('strong', {}, 'identical'), ' signature — as if one signer ',
      'with one key had signed — so a verifier needs no member list, no bitmap, and never learns who participated. ',
      'Here a demo dealer dealt the shares; production replaces the dealer with a ', el('strong', {}, 'DKG ceremony'),
      ' so the whole secret never exists anywhere. The combining math is exactly what you just clicked.'),
  );

  // devtools/test handle
  (host as HTMLElement & { thresholdDemo?: unknown }).thresholdDemo = {
    combine: (indices: number[]) => {
      const combined = thresholdCombine(indices.map((i) => partials[i]!));
      return { hex: toHex(combined), ok: verify(combined, message, setup.groupPublicKey) };
    },
  };

  drawCount();
}
