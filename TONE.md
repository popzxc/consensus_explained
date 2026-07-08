# Tone & craft spec

This file is the editorial contract for every chapter. When in doubt, re-read this
before writing. When a rule fights the material, the material wins — but note why.

## Who we're writing for

An engineer on the zksync-os-server team. Strong systems background, zero consensus
background, limited patience for theory. They will read this between meetings. If a
section feels like homework, they close the tab — and the whole project fails at its
one job.

## Voice

1. **Second person, present tense.** "You are Justinian. Try to fork it." Not "the
   reader may observe".
2. **Short declaratives over subordinate clauses.** One idea per sentence. Paragraphs
   under ~6 lines.
3. **Concrete numbers over abstractions.** "4 validators, quorum 3" beats "a quorum of
   participants". Never say "several" when you can say how many.
4. **Every metaphor must cash out.** A metaphor earns its place only if we can point at
   the mechanism it stands for within a paragraph or two (messengers → messages;
   napping → crash faults). No decorative metaphors.
5. **Humor from situations, not jokes.** Basil napping through his leader turn is
   funny *and* load-bearing. Max ~one wink per section; when unsure, cut it.
6. **Never condescend, never gatekeep.** No "simply", no "obviously", no "as everyone
   knows". Also no false modesty about hard things: if something is subtle, say it's
   subtle and slow down.
7. **Punchlines get their own line.** The one sentence a chapter exists to install
   should be blockquoted or bolded, once, at the moment it lands — not buried.

## Structure rules

- **Design each chapter backwards from 2–3 "aha" moments.** Write them down first;
  every section either builds toward one or gets cut.
- **Main path ≤ 15 minutes.** Depth goes into collapsible `<details class="aside">`
  blocks ("For the rigor-minded…"). The main path must be complete without opening any
  of them.
- **Prose must stand alone.** Widgets illustrate and let people *verify* claims by
  poking; the argument itself lives in the text. Someone skimming on a phone still
  gets the chapter.
- **Never let a reader meet a widget cold.** Immediately before every widget: 2–5
  sentences saying what the scene shows, what the moving parts stand for, and the
  first thing to try. If the widget has multiple things worth trying, give them as a
  short numbered mission list. (Rule added after review feedback on the pilot: the
  quorum game confused first readers who hadn't been told what the two arcs were.)
- **Open with a scene, not a definition.** Definitions come after the reader has felt
  the problem.
- **Every chapter ends with:** (1) a "break it" interactive challenge, (2) a takeaways
  box, (3) a "where this lives in our stack" section pointing into the repo
  (`docs/src/consensus/`, real file paths, real test names — verify they exist before
  citing), and (4) a one-paragraph teaser for the next chapter.

## The cast

Defined once in `src/site.ts` (names, colors, blurbs). Rules:

- The same four appear in **every** diagram and simulation, same colors everywhere.
  Irene is the fifth, used only when a scene needs n ≥ 5; beyond that, gray
  anonymous validators.
- Theodora proposes/leads by default. Basil is the crash/timeout stand-in. Zoe is the
  careful verifier (she personifies verify-before-vote later). Justinian is the
  default villain — byzantine behavior is *his*, unless the scene needs more traitors.
- The reader, when given control, plays the villain. Breaking things is the teaching
  device: understanding why you *can't* break it is the safety proof, internalized.

## Widgets

- **One flagship widget per chapter, max ~3 total.** Scope creep here is how the
  project dies.
- **Engine first.** Anything with messages-over-time uses `src/engine/sim.ts` with a
  protocol plugin. Bespoke DOM widgets are fine for combinatorial/static ideas (the
  fork puzzle). Never a second message-passing implementation.
- **Deterministic by default.** Seeded RNG only (`src/engine/rng.ts`); "Reset" replays
  the identical run; a separate "new fate" control reseeds. This mirrors — and when
  natural, should be *said* to mirror — the deterministic simulation testing used in
  the repo.
- **Honest simulations only.** A widget may simplify (fewer nodes, coarser time) but
  never fake a mechanism: if the widget shows a fork being impossible, it must be
  impossible because of the actual vote-counting logic, not an `if` statement.
  Readers will read the widget source; some of them should.
- Every widget: a Reset control, `prefers-reduced-motion` respected (start paused),
  real `<button>`/`<input>` elements, an `aria-label` on the SVG scene, and a
  one-sentence "what to notice" note in the frame's footer.
- **The scene must agree with the caption.** If a caption claims a behavioral
  difference (included vs. censored, diluted vs. unlimited), the pixels must draw
  that difference — a caption narrating what the picture contradicts is the
  honest-simulation rule failing at the visual layer. (Rule added after chapter 1
  review: the committee-censor caption promised inclusion while the chain still
  drew the transaction excluded.)
- Widget source code is a teaching artifact: comment the *teaching intent* at the top
  of each file, write "stupid" readable code, no cleverness.

## Visual language

- Palette and cast colors come from CSS variables (`src/styles/global.css`,
  cast injected from `site.ts`). Widgets must not invent new colors: accent (blue) for
  protocol structure A / primary things, gold for B / competing things, `--danger` red
  strictly for byzantine/fault/fork, `--ok` green strictly for safety verdicts.
- Informational diagrams are inline SVG (hand-written or widget-drawn) — never raster
  images. Generated art, if we add any, is per-chapter hero mood only.
- Protocol terms are `code` spans on first introduction: `notarize`, `nullify`,
  `finalize`, `f`, `n = 3f + 1`.

## Accuracy bar

- Simplifications are allowed; **wrong statements are not**. Where we simplify, the
  aside says what was elided ("in the real protocol, X also handles Y").
- Anything stated about *our* system (paths, test names, config semantics, defaults)
  gets verified against the repo at writing time, and phrased so that drift degrades
  gracefully (prefer "the intro chapter of the consensus docs" + path over deep line
  numbers).
- **Never hard-code deployment status into prose.** "What we run today" rots the
  moment the roadmap moves (rule added after review feedback on chapter 5: the
  multisig-vs-threshold section originally said which scheme was deployed — but
  DKG/VRF may land before the team even reads it). Present design alternatives as
  peers with their tradeoffs, keep the evolution-supporting facts (e.g. "the
  certificate format carries a `scheme` field"), and point at the code as the source
  of truth for what's currently in use. This matters most in the repo-heavy
  chapters (6–8): teach the option space, let `types.rs` say what's deployed.
- The reference docs in `zksync-os-server/docs/src/consensus/` remain the source of
  truth. This guide teaches; it never contradicts. If we find them disagreeing, the
  guide yields and we file the discrepancy.
- **Every "go read this" exit lands in our repo.** External codebases that informed
  the design may be acknowledged generically when it genuinely helps the narrative,
  but the guide never routes readers to them — the team's scarce attention goes to
  our stack first; once fluent, people find the wider ecosystem on their own.
  Papers and specs (PBFT, Simplex, commonware docs) are fine to link: they're
  references, not codebases to go live in. (Rule added at the ch1+ch3 slice, owner
  request.)
