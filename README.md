# Consensus, Explained

I am working on integration of consensus for [zksync](https://github.com/matter-labs/zksync-os-server), and
the problem I have is that the team lacks experience with consensus-driven chains. To onboard the team
and make it easier for them to operate consensus-based chains, I've decided to write this book.

Idea, structure, shape are mine, implementation is by Claude Fable 5.

The book is intentionally tied to the implementation I'm going to present to the team, but it should (hopefully)
be interesting as a stand-alone artifact too.

You can find it hosted at [https://popzxc.github.io/consensus_explained](https://popzxc.github.io/consensus_explained).

---

An interactive field guide to BFT consensus for engineers working on
[zksync-os-server](https://github.com/matter-labs/zksync-os-server) — the intuition
layer that makes the reference docs (`docs/src/consensus/` in that repo) and the
consensus code (`lib/consensus/`) comfortable to read.

**This is not** a mirror of the reference docs (they stay the source of truth for how
our node works), and not a research curriculum. It teaches the concepts — BFT,
quorums, Simplex, certificates, the commonware stack — through simulations you can
poke and protocols you can try to break.

## Run it

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # static site → dist/
npm run check      # typecheck (tsc --noEmit)
```

No backend, no external requests at runtime; `dist/` deploys on any static host.

## Layout

```
TONE.md                     editorial contract — read before writing a chapter
src/
  site.ts                   the cast (names/colors) + chapter list — single source of truth
  engine/                   the deterministic message-passing simulator
    rng.ts                  seeded RNG (mulberry32)
    sim.ts                  discrete-event core: links, latency, drops, partitions, timers
  widgets/                  interactive islands (vanilla TS, no framework)
    dom.ts                  element helpers + the shared widget frame/controls
    index.ts                registry: data-widget attribute → init function
    generals.ts             two generals over a lossy valley (engine-based)
    quorum.ts               quorum-overlap visualizer (the n ≥ 3f+1 argument)
    forkPuzzle.ts           "you are the adversary" certificate puzzle
  components/W.astro        <W kind="..."/> placeholder used inside chapters
  layouts/                  Base (shell + palette) and Chapter (nav + widget hydration)
  pages/
    index.astro             cover: manifesto, cast, table of contents
    chapters/*.mdx          one file per chapter
```

## Design rules (the short version)

- **One engine.** Anything with messages-over-time is a protocol plugin for
  `engine/sim.ts` — never a second message-passing implementation. This mirrors the
  deterministic-simulation testing philosophy of the real consensus integration.
- **Deterministic widgets.** Seeded randomness only; Reset replays the identical run.
- **Honest simulations.** Outcomes emerge from real mechanism logic (vote counting,
  quorum checks), never from a scripted `if`.
- **Minimal runtime dependencies**: Astro, plus `@noble/curves`/`@noble/hashes` for
  the signatures chapter — real BLS12-381 in-browser, loaded only on that page
  (widgets are code-split via dynamic imports in `src/widgets/index.ts`). All
  library specifics live behind `src/crypto/bls.ts`.
- Prose and pedagogy rules live in [TONE.md](TONE.md).

## Adding a chapter

1. Add the entry to `CHAPTERS` in `src/site.ts` (it appears on the cover; flip
   `status` to `live` when ready — prev/next nav picks it up automatically).
2. Create `src/pages/chapters/<slug>.mdx` with the `Chapter.astro` layout
   (see `bft-fundamentals.mdx` for the shape: takeaways box up front, asides as
   `<details class="aside">`, break-it endcap, "where this lives in our stack" close).
3. New widgets: one file in `src/widgets/`, register it in `src/widgets/index.ts`,
   embed with `<W kind="..." />`. Follow the widget rules in TONE.md.
4. Verify any repo paths/test names you cite against zksync-os-server at writing time.

## Roadmap

The full arc (statuses live in `src/site.ts` and on the cover page):

1. One sequencer is a promise — *planned*
2. **Agreement by arithmetic — live (pilot)**
3. A short history of not trusting each other — *planned*
4. **Simplex, live — live (flagship simulator)**
5. **Signatures & certificates — live (real BLS in-browser)**
6. Commonware: the parts we stand on — *planned*
7. How it lives in our node — *planned*
8. Now you're dangerous (ops & evolution) — *planned*
9. Capstone: run the real thing — *planned; drives the actual devnet*
