// Single source of truth for the site: the validator cast and the chapter list.
// Widgets import CAST for names/colors; layouts emit the colors as CSS variables.

export interface CastMember {
  name: string;
  color: string; // must read well on the dark background
  blurb: string; // one line, shown on the cover and wherever the cast is introduced
}

// The recurring committee. Byzantine emperors, because of course.
// Rules of use (see TONE.md): the same four appear in every diagram and every
// simulation, same colors everywhere. Justinian is the default villain when a
// scene needs one. Irene joins when a scene needs n >= 5.
export const CAST: CastMember[] = [
  { name: 'Theodora', color: '#2dd4bf', blurb: 'Decisive. Proposes first, usually right.' },
  { name: 'Basil', color: '#fbbf24', blurb: 'Honest, but naps at the worst possible times.' },
  { name: 'Zoe', color: '#a78bfa', blurb: 'Meticulous. Verifies everything before signing.' },
  { name: 'Justinian', color: '#fb7185', blurb: 'Ambitious. Turns villain when the plot needs one.' },
  { name: 'Irene', color: '#7dd3fc', blurb: 'The reserve. Joins when the committee grows.' },
];

export interface Chapter {
  slug: string; // /chapters/<slug>/
  title: string;
  tagline: string;
  status: 'live' | 'soon';
  minutes?: number; // main-path reading time, only for live chapters
}

export const CHAPTERS: Chapter[] = [
  {
    slug: 'one-sequencer',
    title: 'One sequencer is a promise',
    tagline: 'What validity proofs promise, what they can\'t, and why a committee.',
    status: 'live',
    minutes: 8,
  },
  {
    slug: 'bft-fundamentals',
    title: 'Agreement by arithmetic',
    tagline: 'Byzantine faults, quorums, and why n = 3f + 1.',
    status: 'live',
    minutes: 15,
  },
  {
    slug: 'history',
    title: 'A short history of not trusting each other',
    tagline: 'PBFT → Tendermint → HotStuff → Simplex, each one a response to pain.',
    status: 'live',
    minutes: 12,
  },
  {
    slug: 'simplex',
    title: 'Simplex, live',
    tagline: 'Views, three kinds of votes, and a committee you can break.',
    status: 'live',
    minutes: 18,
  },
  {
    slug: 'signatures',
    title: 'Signatures & certificates',
    tagline: 'Real BLS in your browser. Aggregation, thresholds, light clients.',
    status: 'live',
    minutes: 17,
  },
  {
    slug: 'commonware',
    title: 'Commonware: the parts we stand on',
    tagline: 'The library ideology, the crates we pin, the traits we implement.',
    status: 'live',
    minutes: 14,
  },
  {
    slug: 'our-node',
    title: 'How it lives in our node',
    tagline: 'Verify-before-vote, speculative state, and the finality store.',
    status: 'live',
    minutes: 15,
  },
  {
    slug: 'ops',
    title: 'Now you’re dangerous',
    tagline: 'Operating and evolving a chain that has a committee.',
    status: 'live',
    minutes: 15,
  },
  {
    slug: 'testing',
    title: 'How we know it works',
    tagline: 'Six rungs from a smoke test to the chaos rig — why consensus is test-first.',
    status: 'live',
    minutes: 16,
  },
  {
    slug: 'capstone',
    title: 'Capstone: run the real thing',
    tagline: 'Spin up the devnet, kill a validator, watch the metrics.',
    status: 'live',
    minutes: 45,
  },
  {
    slug: 'registry',
    title: 'The chain governs itself',
    tagline: 'The on-chain validator registry — self-governance, and why config stays the floor.',
    status: 'live',
    minutes: 14,
  },
  {
    slug: 'disaster',
    title: 'DISASTER! — the worst can happen',
    tagline: 'When settlement and consensus disagree, and the remedies ranked by trust spent.',
    status: 'live',
    minutes: 15,
  },
  {
    slug: 'more-disaster',
    title: 'More DISASTER! — the other ways',
    tagline: 'Development risks: the protocol, the library, our own glue — and what watches each.',
    status: 'live',
    minutes: 13,
  },
];
