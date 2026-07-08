// Widget: the BLS playground — real keys, real signatures, real aggregation.
//
// Each cast member gets an actual BLS12-381 keypair (deterministic, so reloads
// reproduce it). The reader signs a message as each validator, watches
// verification pass, tampers and watches it fail, edits the message and
// watches every existing signature die — then folds all signatures into ONE
// 96-byte aggregate that verifies against the summed public keys.
//
// Teaching goal: a vote is just a signature; signatures bind exact bytes; and
// aggregation is why a committee of 40 doesn't cost 40× the space.

import { frame, button, el } from './dom';
import { CAST } from '../site';
import { validatorKeypair, sign, verify, aggregateSignatures, toHex, type Keypair } from '../crypto/bls';

const N = 4;

interface Signer {
  keys: Keypair;
  color: string;
  signature: Uint8Array | null;
  tampered: boolean;
}

export function initBlsPlayground(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'bls_playground — sign, tamper, aggregate');

  const signers: Signer[] = CAST.slice(0, N).map((m) => ({
    keys: validatorKeypair(m.name),
    color: m.color,
    signature: null,
    tampered: false,
  }));

  let message = 'attack at dawn ⚔';

  // --- message input ---
  const msgInput = el('input', { type: 'text', value: message, 'aria-label': 'message to sign' });
  msgInput.addEventListener('input', () => {
    message = msgInput.value;
    draw(); // old signatures now verify against different bytes — watch them die
  });
  stage.append(el('div', { class: 'msgbox' }, el('span', { style: 'color:var(--muted); font-size:0.84rem' }, 'message:'), msgInput));

  const rows = el('div');
  const aggregateOut = el('div');
  stage.append(rows, aggregateOut);

  const short = (b: Uint8Array) => `${toHex(b).slice(0, 20)}…${toHex(b).slice(-6)}`;

  function draw(): void {
    rows.replaceChildren(
      ...signers.map((s) => {
        const row = el('div', { class: 'keyrow' });
        const signBtn = button('✍ sign', () => {
          s.signature = sign(message, s.keys.secretKey);
          s.tampered = false;
          draw();
        });
        row.append(
          el('span', { class: 'kname', style: `color:${s.color}` }, s.keys.name),
          el('span', { class: 'khex', title: `public key (48 B): 0x${toHex(s.keys.publicKey)}` }, `pk 0x${short(s.keys.publicKey)}`),
          signBtn,
        );
        if (s.signature) {
          const ok = verify(s.signature, message, s.keys.publicKey);
          row.append(
            el('span', { class: 'khex', title: `signature (96 B): 0x${toHex(s.signature)}` }, `sig 0x${short(s.signature)}`),
            el('span', { class: `verdict ${ok ? 'ok' : 'bad'}` }, ok ? '✓ verifies' : '✗ invalid'),
          );
        } else {
          row.append(el('span', { class: 'verdict' }, '— no vote yet'));
        }
        return row;
      }),
    );
  }

  function drawAggregate(): void {
    const withSig = signers.filter((s) => s.signature);
    if (withSig.length === 0) {
      aggregateOut.replaceChildren();
      return;
    }
    // A tampered signature is usually not even a point on the curve — then
    // aggregation itself refuses, before verification gets a say.
    let agg: Uint8Array | null = null;
    try {
      agg = aggregateSignatures(withSig.map((s) => s.signature!));
    } catch {
      aggregateOut.replaceChildren(
        el('div', { class: 'aggcard bad' },
          el('div', { style: 'color:var(--danger); font-family:var(--mono); font-size:0.8rem' },
            '✗ aggregation refused: one of these "signatures" is not even a point on the curve.'),
          el('div', { style: 'color:var(--muted); font-size:0.8rem; margin-top:0.3rem' },
            'A flipped byte rarely lands on the curve at all — most tampering dies before verification even runs.'),
        ),
      );
      return;
    }
    const ok = verify(agg, message, withSig.map((s) => s.keys.publicKey));
    aggregateOut.replaceChildren(
      el('div', { class: `aggcard${ok ? '' : ' bad'}` },
        el('div', {}, `aggregate of ${withSig.length} signature${withSig.length > 1 ? 's' : ''} (${withSig.map((s) => s.keys.name).join(', ')}):`),
        el('div', { class: 'khex' }, `0x${toHex(agg)}`),
        el('div', { style: `color:var(--${ok ? 'ok' : 'danger'}); font-family:var(--mono); font-size:0.8rem; margin-top:0.3rem` },
          ok
            ? `✓ one 96-byte signature, verified against ${withSig.length} public keys added together`
            : `✗ does not verify — at least one folded-in signature is bad, and the aggregate inherits the rot`),
        el('div', { style: 'color:var(--muted); font-size:0.8rem; margin-top:0.3rem' },
          `${withSig.length} × 96 B of votes → 96 B on the wire. At n = 40 that's 3,840 B → 96 B.`),
      ),
    );
  }

  controls.append(
    button('✍ everyone signs', () => {
      for (const s of signers) {
        s.signature = sign(message, s.keys.secretKey);
        s.tampered = false;
      }
      draw();
      drawAggregate();
    }, 'primary'),
    button('😈 tamper with Justinian’s signature', () => {
      const j = signers[3]!;
      if (!j.signature) j.signature = sign(message, j.keys.secretKey);
      j.signature = j.signature.slice();
      j.signature[50]! ^= 0xff; // one flipped byte, anywhere, is fatal
      j.tampered = true;
      draw();
      drawAggregate();
    }, 'danger'),
    button('Σ aggregate the votes', () => drawAggregate()),
    button('↺ reset', () => {
      for (const s of signers) { s.signature = null; s.tampered = false; }
      message = 'attack at dawn ⚔';
      msgInput.value = message;
      draw();
      drawAggregate();
    }),
  );

  note.append(
    el('span', {},
      'These are real BLS12-381 operations running in your browser — the same MinPk flavor our node uses ',
      '(48-byte public keys, 96-byte signatures). Try editing the message ', el('strong', {}, 'after'), ' signing: ',
      'every signature dies instantly, because a signature binds those exact bytes and nothing else.'),
  );

  // devtools/test handle
  (host as HTMLElement & { blsPlayground?: unknown }).blsPlayground = {
    signAll: () => { for (const s of signers) s.signature = sign(message, s.keys.secretKey); draw(); drawAggregate(); },
    setMessage: (m: string) => { message = m; msgInput.value = m; draw(); drawAggregate(); },
    tamper: () => { const j = signers[3]!; if (j.signature) { j.signature = j.signature.slice(); j.signature[50]! ^= 0xff; } draw(); drawAggregate(); },
    verdicts: () => signers.map((s) => s.signature ? verify(s.signature, message, s.keys.publicKey) : null),
    aggregateOk: () => {
      const withSig = signers.filter((s) => s.signature);
      if (withSig.length === 0) return false;
      try {
        return verify(aggregateSignatures(withSig.map((s) => s.signature!)), message, withSig.map((s) => s.keys.publicKey));
      } catch {
        return false;
      }
    },
  };

  draw();
}
