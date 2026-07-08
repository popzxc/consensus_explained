// Real BLS12-381, in the browser — the thin wrapper the chapter-5 widgets use.
//
// This is NOT a toy implementation: it is @noble/curves doing actual pairing
// cryptography, in the same MinPk configuration our node runs (48-byte public
// keys on G1, 96-byte signatures on G2 — see lib/consensus/core/src/types.rs
// in zksync-os-server). Everything library-specific stays in this file so the
// widgets read as plain "sign / verify / aggregate / combine".
//
// Two honest simplifications, called out in the chapter prose too:
// - Our domain-separation string is this guide's own, not the node's real
//   consensus namespace (same idea, different bytes).
// - The threshold demo derives shares from a demo "dealer"; production would
//   run a DKG ceremony precisely so that no dealer (and no one at all) ever
//   holds the whole secret. The reconstruction math is identical.

import { bls12_381, bls12_381_Fr as Fr } from '@noble/curves/bls12-381.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';

// "Long signatures": public keys on G1 (48 B), signatures on G2 (96 B) = MinPk.
const bls = bls12_381.longSignatures;

const utf8 = (s: string) => new TextEncoder().encode(s);

export function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function sha256Of(text: string): Uint8Array {
  return sha256(utf8(text));
}

export interface Keypair {
  name: string;
  secretKey: Uint8Array;
  publicKey: Uint8Array; // 48 bytes, compressed G1
}

/** Deterministic keypair per cast member — same keys on every page load. */
export function validatorKeypair(name: string): Keypair {
  const seed = sha512(utf8(`consensus-explained:bls:${name}`)).slice(0, 48);
  const { secretKey, publicKey } = bls.keygen(seed);
  return { name, secretKey, publicKey: publicKey.toBytes(true) };
}

/** The message a finalize vote signs in this guide's toy encoding. The real
 *  node signs commonware's namespaced encoding — different bytes, same idea:
 *  domain separation + epoch + view + digest. */
export function voteMessage(epoch: number, view: number, digestHex: string): string {
  return `consensus-explained/v1|finalize|epoch:${epoch}|view:${view}|digest:${digestHex}`;
}

export function sign(message: string, secretKey: Uint8Array): Uint8Array {
  return bls.sign(bls.hash(utf8(message)), secretKey).toBytes(true);
}

/** Verify a (possibly aggregated) signature. Pass one public key for a single
 *  vote, or several to verify an aggregate of same-message votes — they are
 *  added together first, which is the whole multisig trick. Tampered bytes
 *  that aren't even a curve point throw inside the library; that still just
 *  means "invalid" here. */
export function verify(signature: Uint8Array, message: string, publicKeys: Uint8Array | Uint8Array[]): boolean {
  try {
    const pks = Array.isArray(publicKeys) ? publicKeys : [publicKeys];
    if (pks.length === 0) return false;
    const pk = pks.length === 1 ? pks[0]! : bls.aggregatePublicKeys(pks).toBytes(true);
    return bls.verify(signature, bls.hash(utf8(message)), pk);
  } catch {
    return false;
  }
}

/** Fold any number of same-message signatures into one 96-byte signature. */
export function aggregateSignatures(signatures: Uint8Array[]): Uint8Array {
  return bls.aggregateSignatures(signatures).toBytes(true);
}

// --- threshold (t-of-n) ------------------------------------------------------

type G2Point = ReturnType<typeof bls.sign>;

export interface ThresholdShare {
  x: number; // share index, 1-based (x = 0 is the secret itself — never dealt)
  secretKey: Uint8Array;
}

export interface ThresholdSetup {
  n: number;
  t: number;
  groupPublicKey: Uint8Array; // ONE 48-byte key for the whole committee
  shares: ThresholdShare[];
}

const ORDER = Fr.ORDER;
const mod = (v: bigint) => ((v % ORDER) + ORDER) % ORDER;

function scalarFromText(text: string): bigint {
  return mod(BigInt('0x' + toHex(sha256(utf8(text))))) || 1n;
}

function scalarToSecretKey(s: bigint): Uint8Array {
  const hex = s.toString(16).padStart(64, '0');
  return Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
}

/** Deal a secret into n shares with threshold t (Shamir over the BLS scalar
 *  field): a random degree-(t−1) polynomial with the secret at x = 0; share i
 *  is the polynomial evaluated at x = i. Any t points pin the polynomial down;
 *  t − 1 points pin down nothing at all. */
export function thresholdSetup(n: number, t: number, seedText: string): ThresholdSetup {
  const coeffs = Array.from({ length: t }, (_, k) => scalarFromText(`${seedText}:coeff:${k}`));
  const evalAt = (x: bigint) => {
    let acc = 0n;
    let xPow = 1n;
    for (const c of coeffs) {
      acc = mod(acc + c * xPow);
      xPow = mod(xPow * x);
    }
    return acc;
  };
  return {
    n,
    t,
    groupPublicKey: bls.getPublicKey(scalarToSecretKey(coeffs[0]!)).toBytes(true),
    shares: Array.from({ length: n }, (_, i) => ({
      x: i + 1,
      secretKey: scalarToSecretKey(evalAt(BigInt(i + 1))),
    })),
  };
}

/** A partial signature: the share holder signs the message like any signer. */
export function thresholdPartial(message: string, share: ThresholdShare): Uint8Array {
  return sign(message, share.secretKey);
}

/** Combine partial signatures via Lagrange interpolation *in the signature
 *  group*: multiply each partial by its Lagrange coefficient at x = 0 and add
 *  the points. With ≥ t distinct shares this reconstructs exactly the
 *  signature the (never-assembled) group secret would have produced — the
 *  same 96 bytes no matter which subset was used. With fewer, it produces
 *  well-formed garbage. */
export function thresholdCombine(parts: { x: number; signature: Uint8Array }[]): Uint8Array {
  let acc: G2Point | null = null;
  for (const part of parts) {
    let num = 1n;
    let den = 1n;
    for (const other of parts) {
      if (other.x === part.x) continue;
      num = mod(num * BigInt(other.x));
      den = mod(den * mod(BigInt(other.x) - BigInt(part.x)));
    }
    const lambda = mod(num * Fr.inv(den));
    const term = bls12_381.G2.Point.fromBytes(part.signature).multiply(lambda);
    acc = acc === null ? term : acc.add(term);
  }
  if (!acc) throw new Error('no parts to combine');
  return acc.toBytes(true);
}
