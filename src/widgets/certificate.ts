// Widget: the certificate anatomy inspector — 160 bytes that outlive everything.
//
// Builds a REAL finality certificate for a fictional finalized block: three of
// four validators BLS-sign the finalize message, the signatures aggregate, and
// the whole thing is encoded byte-for-byte in the same layout as
// zksync-os-server's sovereign FinalityCertificate v1 wire format
// (lib/wire/src/finality_certificate.rs): version, scheme, epoch, view,
// digest, committee size, signer bitmap (LSB-first), aggregated signature —
// big-endian integers, length-prefixed byte fields.
//
// The reader inspects every field, then attacks: flip a digest byte, claim a
// signer who never signed, drop below quorum — and watches WHICH of the three
// verification steps catches each lie.

import { frame, button, el } from './dom';
import { CAST } from '../site';
import { validatorKeypair, sign, verify, aggregateSignatures, sha256Of, toHex, voteMessage, type Keypair } from '../crypto/bls';

const N = 4;
const QUORUM = 3;
const EPOCH = 7;
const VIEW = 1337;
const BLOCK_HEIGHT = 421; // display only — deliberately NOT in the certificate

interface Field {
  name: string;
  bytes: Uint8Array;
  color: string;
  value: string;
  meaning: string;
}

export function initCertificate(host: HTMLElement): void {
  const { stage, controls, note } = frame(host, 'certificate_inspector — bytes you can carry');

  const committee: Keypair[] = CAST.slice(0, N).map((m) => validatorKeypair(m.name));
  const names = CAST.slice(0, N).map((m) => m.name);
  const digest = sha256Of(`zksync-os block #${BLOCK_HEIGHT}, proposed by Zoe`);
  const message = voteMessage(EPOCH, VIEW, toHex(digest));

  // The honest signatures exist once; tampering only changes what the
  // certificate CLAIMS. Basil napped through this view (of course he did).
  const honestSigs = committee.map((k) => sign(message, k.secretKey));

  interface CertState {
    digest: Uint8Array;
    bitmapSigners: number[]; // whose bits are SET (the claim)
    sigSigners: number[]; // whose signatures are actually aggregated (the truth)
    label: string;
  }
  const pristine = (): CertState => ({
    digest: digest.slice(),
    bitmapSigners: [0, 2, 3],
    sigSigners: [0, 2, 3],
    label: 'pristine',
  });
  let cert = pristine();

  // --- encoding, mirroring FinalityCertificate v1 exactly ---
  const u16 = (v: number) => Uint8Array.from([v >> 8, v & 0xff]);
  const u32 = (v: number) => Uint8Array.from([v >>> 24, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
  const u64 = (v: number) => {
    const out = new Uint8Array(8);
    let big = BigInt(v);
    for (let i = 7; i >= 0; i--) { out[i] = Number(big & 0xffn); big >>= 8n; }
    return out;
  };
  const bitmap = (positions: number[]) => {
    const out = new Uint8Array(Math.ceil(N / 8));
    for (const p of positions) out[p >> 3]! |= 1 << (p & 7); // LSB-first, like the node
    return out;
  };

  const FIELD_COLORS: Record<string, string> = {
    version: '#8b949e', scheme: '#d2a8ff', epoch: '#79c0ff', view: '#56d4dd',
    digest: '#e6edf3', committee: '#ffa657', bitmap_len: '#bf8700', bitmap: '#e3b341',
    sig_len: '#2ea043', signature: '#7ee787',
  };

  function buildFields(c: CertState): Field[] {
    const bm = bitmap(c.bitmapSigners);
    const agg = aggregateSignatures(c.sigSigners.map((i) => honestSigs[i]!));
    const bmBits = [...Array(N)].map((_, i) => (c.bitmapSigners.includes(i) ? '1' : '0')).reverse().join('');
    return [
      { name: 'version', bytes: Uint8Array.from([1]), color: FIELD_COLORS['version']!, value: '1', meaning: 'encoding version — immutable once released; changes add a new version' },
      { name: 'scheme', bytes: u16(1), color: FIELD_COLORS['scheme']!, value: '1 = BLS12-381 multisig', meaning: 'how to verify the signature; new schemes append, values never reused' },
      { name: 'epoch', bytes: u64(EPOCH), color: FIELD_COLORS['epoch']!, value: String(EPOCH), meaning: 'identifies WHICH committee the bitmap indexes into' },
      { name: 'view', bytes: u64(VIEW), color: FIELD_COLORS['view']!, value: String(VIEW), meaning: 'the consensus round that finalized the block' },
      { name: 'block digest', bytes: c.digest, color: FIELD_COLORS['digest']!, value: `${toHex(c.digest).slice(0, 16)}…`, meaning: 'the block being finalized — content hash, not height' },
      { name: 'committee size', bytes: u32(N), color: FIELD_COLORS['committee']!, value: String(N), meaning: 'width of the signer bitmap' },
      { name: 'bitmap length', bytes: u32(bm.length), color: FIELD_COLORS['bitmap_len']!, value: `${bm.length}`, meaning: 'length prefix for the bitmap bytes' },
      { name: 'signer bitmap', bytes: bm, color: FIELD_COLORS['bitmap']!, value: `0b${bmBits} = ${c.bitmapSigners.map((i) => names[i]).join(', ') || 'nobody'}`, meaning: 'bit i set ⇒ committee position i claims to have signed (LSB-first)' },
      { name: 'signature length', bytes: u32(agg.length), color: FIELD_COLORS['sig_len']!, value: '96', meaning: 'length prefix for the signature bytes' },
      { name: 'aggregated signature', bytes: agg, color: FIELD_COLORS['signature']!, value: `${toHex(agg).slice(0, 16)}…`, meaning: 'every listed vote, folded into one 96-byte BLS signature' },
    ];
  }

  // --- rendering ---
  const dump = el('div', { class: 'hexdump', 'aria-label': 'certificate bytes' });
  const legend = el('div', { class: 'fieldlegend' });
  const checklist = el('ul', { class: 'checklist', 'aria-label': 'verification steps' });
  const banner = el('div', { class: 'puzzle-banner' });
  stage.append(dump, legend, checklist, banner);

  let selected: string | null = null;

  function draw(): void {
    const fields = buildFields(cert);
    const total = fields.reduce((n, f) => n + f.bytes.length, 0);

    // hex dump, 16 bytes per row, colored by field
    dump.replaceChildren();
    const flat: { byte: number; field: Field }[] = fields.flatMap((f) => [...f.bytes].map((byte) => ({ byte, field: f })));
    for (let row = 0; row < flat.length; row += 16) {
      const line = el('div');
      line.append(el('span', { class: 'off' }, '0x' + row.toString(16).padStart(3, '0')));
      for (const cell of flat.slice(row, row + 16)) {
        const span = el('span', {
          class: `b${selected && selected !== cell.field.name ? ' dim' : ''}${selected === cell.field.name ? ' selected' : ''}`,
          style: `color:${cell.field.color}`,
          title: cell.field.name,
        }, cell.byte.toString(16).padStart(2, '0'));
        span.addEventListener('click', () => { selected = selected === cell.field.name ? null : cell.field.name; draw(); });
        line.append(span, ' ');
      }
      dump.append(line);
    }

    // legend
    const table = el('table');
    table.append(el('tr', {}, el('th', {}, ''), el('th', {}, 'field'), el('th', {}, 'value'), el('th', {}, 'why it exists')));
    for (const f of fields) {
      const tr = el('tr', { class: selected === f.name ? 'selected' : '' },
        el('td', {}, el('span', { class: 'swatch', style: `background:${f.color}` }), `${f.bytes.length} B`),
        el('td', {}, f.name),
        el('td', { class: 'fval' }, f.value),
        el('td', { style: 'color:var(--muted)' }, f.meaning),
      );
      tr.addEventListener('click', () => { selected = selected === f.name ? null : f.name; draw(); });
      table.append(tr);
    }
    legend.replaceChildren(el('div', { style: 'color:var(--muted)' }, `${total} bytes total (${cert.label}) — click a field to trace it`), table);

    // the three verification steps, always all shown
    const claimed = cert.bitmapSigners;
    const quorumOk = claimed.length >= QUORUM;
    const agg = aggregateSignatures(cert.sigSigners.map((i) => honestSigs[i]!));
    const msg = voteMessage(EPOCH, VIEW, toHex(cert.digest));
    const cryptoOk = claimed.length > 0 && verify(agg, msg, claimed.map((i) => committee[i]!.publicKey));

    checklist.replaceChildren(
      el('li', { class: 'ok' }, '✓ 1. parse — fields decode, lengths agree'),
      el('li', { class: quorumOk ? 'ok' : 'bad' },
        `${quorumOk ? '✓' : '✗'} 2. quorum — bitmap claims ${claimed.length} of ${N} signers (need ≥ ${QUORUM})`),
      el('li', { class: cryptoOk ? 'ok' : 'bad' },
        `${cryptoOk ? '✓' : '✗'} 3. cryptography — aggregate signature vs. the ${claimed.length} claimed public keys, over epoch|view|digest`),
    );

    const allOk = quorumOk && cryptoOk;
    banner.className = `puzzle-banner ${allOk ? 'safe' : 'fork'}`;
    banner.textContent = allOk
      ? `VALID: block #${BLOCK_HEIGHT} was finalized in epoch ${EPOCH}, view ${VIEW}, by ${claimed.map((i) => names[i]).join(', ')}. Anyone holding these ${total} bytes (and the committee's public keys) can check this — forever, with no network and no trust.`
      : cert.label === 'below quorum'
        ? 'INVALID: the cryptography is genuine — two validators really did sign — but two is not a quorum. Valid signatures are necessary, not sufficient.'
        : 'INVALID: the certificate is lying, and step 3 caught it — the aggregate signature does not match what the bitmap claims.';
  }

  controls.append(
    button('flip one digest byte', () => {
      cert = pristine();
      cert.digest[7]! ^= 0x01;
      cert.label = 'tampered digest';
      draw();
    }, 'danger'),
    button('claim Basil signed (bit only)', () => {
      cert = pristine();
      cert.bitmapSigners = [0, 1, 2, 3]; // the claim grows…
      cert.label = 'bitmap lie'; //          …the signatures don't
      draw();
    }, 'danger'),
    button('drop to 2 honest signers', () => {
      cert = pristine();
      cert.bitmapSigners = [0, 2];
      cert.sigSigners = [0, 2];
      cert.label = 'below quorum';
      draw();
    }, 'danger'),
    button('↺ pristine certificate', () => { cert = pristine(); draw(); }, 'primary'),
  );

  note.append(
    el('span', {},
      'Byte-for-byte the layout of our node\'s sovereign certificate format ',
      '(', el('span', { class: 'pathref' }, 'lib/wire/src/finality_certificate.rs'), '): big-endian integers, ',
      'LSB-first bitmap, length-prefixed fields. Note what\'s ', el('strong', {}, 'missing'), ': the block height. ',
      'The committee signed a digest, not a height — height is an index the node keeps separately.'),
  );

  // devtools/test handle
  (host as HTMLElement & { certInspector?: unknown }).certInspector = {
    verdicts: () => {
      const claimed = cert.bitmapSigners;
      const agg = aggregateSignatures(cert.sigSigners.map((i) => honestSigs[i]!));
      const msg = voteMessage(EPOCH, VIEW, toHex(cert.digest));
      return {
        label: cert.label,
        quorum: claimed.length >= QUORUM,
        crypto: claimed.length > 0 && verify(agg, msg, claimed.map((i) => committee[i]!.publicKey)),
      };
    },
    tamper: (kind: 'digest' | 'bitmap' | 'quorum' | 'reset') => {
      const btns = [...controls.querySelectorAll('button')];
      const idx = { digest: 0, bitmap: 1, quorum: 2, reset: 3 }[kind];
      btns[idx]?.click();
    },
  };

  draw();
}
