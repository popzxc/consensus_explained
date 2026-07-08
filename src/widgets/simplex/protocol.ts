// Simplex, small but honest — the protocol plugin behind the chapter-4 widget.
//
// This is the real vote logic, not a scripted animation: views, round-robin
// leaders, and the three vote kinds with the same names (and meanings) the
// zksync-os-server code and metrics use:
//
//   notarize(v, b) — "this proposal is well-formed and I vouch for it"
//   nullify(v)     — "this view is going nowhere; let's move on"
//   finalize(v, b) — "I notarized this and saw no reason to skip the view"
//
// A quorum of notarize votes is a notarization; of nullify votes, a
// nullification (the view is skipped); of finalize votes, a finalization —
// the block and its whole ancestry are final. Every outcome the widget shows
// (stalls, skipped views, notarized-then-abandoned blocks, byzantine leaders
// wasting their turn) emerges from these rules meeting the network.
//
// Simplifications vs. the real thing, on purpose: blocks carry no
// transactions and verification always passes (verify-before-vote is a later
// chapter); certificates aren't separate messages (every validator counts the
// votes it sees); catch-up is a naive "send me everything after view X". The
// vote rules themselves are not simplified.

import type { Ctx, Message, Protocol } from '../../engine/sim';

export interface Block {
  id: string;
  parent: string;
  height: number;
  proposer: number;
  view: number;
}

export const GENESIS: Block = { id: 'genesis', parent: '', height: 0, proposer: -1, view: -1 };

/** One narrated moment, for the widget's event log. `key` deduplicates the
 *  same fact observed by several validators. */
export interface SimplexEvent {
  key: string;
  view: number;
  text: string;
  kind: 'propose' | 'timeout' | 'notarized' | 'nullified' | 'finalized' | 'evidence' | 'sync' | 'wake';
}

export interface SimplexOptions {
  quorum: number;
  timeoutMs: number;
  thinkMs: number; // delay before a leader proposes / a voter answers
  names: string[]; // for event text
  onEvent(nodeId: number, ev: SimplexEvent): void;
}

type VoteTally = Map<number, Map<string, Set<number>>>; // view → blockId → voters

export interface SimplexState {
  view: number;
  blocks: Map<string, Block>;
  notarizeVotes: VoteTally;
  finalizeVotes: VoteTally;
  nullifyVotes: Map<number, Set<number>>;
  notarizations: Map<number, string>; // view → blockId (certificate observed)
  nullifications: Set<number>;
  myNotarize: Map<number, string>; // my own notarize vote per view
  myNullified: Set<number>;
  finalized: Set<string>; // block ids
  finalizedView: number;
  byzantine: boolean; // equivocate as leader, withhold votes
  syncAt: number; // virtual time of the last sync request (-Infinity = never)
}

export function makeSimplex(opts: SimplexOptions): Protocol<SimplexState> {
  const { quorum, timeoutMs, thinkMs, names, onEvent } = opts;

  const leaderOf = (view: number, n: number) => view % n;

  function init(): SimplexState {
    return {
      view: 0,
      blocks: new Map([[GENESIS.id, GENESIS]]),
      notarizeVotes: new Map(),
      finalizeVotes: new Map(),
      nullifyVotes: new Map(),
      notarizations: new Map(),
      nullifications: new Set(),
      myNotarize: new Map(),
      myNullified: new Set(),
      finalized: new Set([GENESIS.id]),
      finalizedView: -1,
      byzantine: false,
      syncAt: -Infinity,
    };
  }

  /** The chain tip a leader builds on: the highest-view notarized block it knows. */
  function tip(s: SimplexState): Block {
    let best = GENESIS;
    for (const [view, blockId] of s.notarizations) {
      const b = s.blocks.get(blockId);
      if (b && view > best.view) best = b;
    }
    return best;
  }

  function addVote(tally: VoteTally, view: number, blockId: string, voter: number): number {
    let perBlock = tally.get(view);
    if (!perBlock) tally.set(view, (perBlock = new Map()));
    let voters = perBlock.get(blockId);
    if (!voters) perBlock.set(blockId, (voters = new Set()));
    voters.add(voter);
    return voters.size;
  }

  function arm(ctx: Ctx<SimplexState>): void {
    ctx.timer(timeoutMs, `timeout:${ctx.state.view}`);
    if (leaderOf(ctx.state.view, ctx.n) === ctx.me) {
      ctx.timer(thinkMs, `propose:${ctx.state.view}`);
    }
  }

  /** Advance past every concluded view (notarized or nullified), re-arming each new one. */
  function advance(ctx: Ctx<SimplexState>): void {
    const s = ctx.state;
    let moved = false;
    while (s.notarizations.has(s.view) || s.nullifications.has(s.view)) {
      s.view += 1;
      moved = true;
    }
    if (moved) arm(ctx);
  }

  /** First sight of a notarization for `view`. The finalize rule, verbatim:
   *  vote finalize iff we never voted nullify in that view. */
  function onNotarization(ctx: Ctx<SimplexState>, view: number, blockId: string): void {
    const s = ctx.state;
    if (s.notarizations.has(view)) return;
    s.notarizations.set(view, blockId);
    onEvent(ctx.me, {
      key: `notarized:${view}:${blockId}`,
      view,
      kind: 'notarized',
      text: `view ${view}: block notarized (${quorum} notarize votes)`,
    });
    if (!s.myNullified.has(view) && !s.byzantine) {
      ctx.broadcast({ kind: 'finalize', view, blockId });
      handleFinalizeVote(ctx, ctx.me, view, blockId);
    }
    advance(ctx);
  }

  function onNullification(ctx: Ctx<SimplexState>, view: number): void {
    const s = ctx.state;
    if (s.nullifications.has(view)) return;
    s.nullifications.add(view);
    onEvent(ctx.me, {
      key: `nullified:${view}`,
      view,
      kind: 'nullified',
      text: `view ${view}: nullified (${quorum} nullify votes) — skipped, next leader please`,
    });
    advance(ctx);
  }

  function handleNotarizeVote(ctx: Ctx<SimplexState>, voter: number, view: number, blockId: string): void {
    const s = ctx.state;
    // Equivocation detection: one validator, two different notarize votes, same view.
    const perBlock = s.notarizeVotes.get(view);
    if (perBlock) {
      for (const [otherId, voters] of perBlock) {
        if (otherId !== blockId && voters.has(voter)) {
          onEvent(ctx.me, {
            key: `evidence:notarize:${view}:${voter}`,
            view,
            kind: 'evidence',
            text: `⚠ ${names[voter]} signed notarize votes for TWO blocks in view ${view} — evidence recorded`,
          });
        }
      }
    }
    if (addVote(s.notarizeVotes, view, blockId, voter) >= quorum) {
      onNotarization(ctx, view, blockId);
    }
  }

  function handleFinalizeVote(ctx: Ctx<SimplexState>, voter: number, view: number, blockId: string): void {
    const s = ctx.state;
    if (addVote(s.finalizeVotes, view, blockId, voter) >= quorum && !s.finalized.has(blockId)) {
      // Finalization covers the block and its entire ancestry.
      let cursor: Block | undefined = s.blocks.get(blockId);
      while (cursor && !s.finalized.has(cursor.id)) {
        s.finalized.add(cursor.id);
        cursor = s.blocks.get(cursor.parent);
      }
      s.finalizedView = Math.max(s.finalizedView, view);
      const height = s.blocks.get(blockId)?.height ?? -1;
      onEvent(ctx.me, {
        key: `finalized:${view}:${blockId}`,
        view,
        kind: 'finalized',
        text: `view ${view}: block #${height} FINALIZED — it and its ancestors are now forever`,
      });
    }
  }

  /** Learn a block (from a proposal, a piggybacked vote, or sync) and check
   *  for proposer equivocation: two different blocks, same view, same author,
   *  are a signed, self-incriminating pair — exactly the "attributable
   *  evidence" idea from chapter 2. */
  function ingestBlock(ctx: Ctx<SimplexState>, block: Block): void {
    const s = ctx.state;
    if (s.blocks.has(block.id)) return;
    for (const other of s.blocks.values()) {
      if (other.view === block.view && other.proposer === block.proposer && other.id !== block.id) {
        onEvent(ctx.me, {
          key: `evidence:proposal:${block.view}:${block.proposer}`,
          view: block.view,
          kind: 'evidence',
          text: `⚠ ${names[block.proposer]} proposed TWO different blocks in view ${block.view} — evidence recorded`,
        });
      }
    }
    s.blocks.set(block.id, block);
  }

  function handleProposal(ctx: Ctx<SimplexState>, block: Block): void {
    const s = ctx.state;
    ingestBlock(ctx, block);
    // Vote rules: only in a view we haven't given up on, only once, only for
    // the current leader's block, only if we know the parent.
    if (block.view !== s.view) return;
    if (s.myNullified.has(block.view) || s.myNotarize.has(block.view)) return;
    if (block.proposer !== leaderOf(block.view, ctx.n)) return;
    if (!s.blocks.has(block.parent)) return;
    if (s.byzantine) return; // withholds votes
    s.myNotarize.set(block.view, block.id);
    // The vote carries the block along. (In the real stack votes carry only a
    // 32-byte digest and full blocks travel on a broadcast channel — either
    // way, everyone ends up seeing what everyone is voting on, which is also
    // how a two-faced proposer gets caught.)
    ctx.broadcast({ kind: 'notarize', view: block.view, blockId: block.id, block });
    handleNotarizeVote(ctx, ctx.me, block.view, block.id);
  }

  /** Ask a peer that is visibly ahead of us to fill the gap — even a gap of
   *  one: certificates are not rebroadcast, so a validator that missed the
   *  certificate concluding its current view would otherwise wait forever
   *  (found the hard way: a healed 2|2 partition deadlocked without this).
   *  Rate-limited so normal in-flight staleness costs one small request. */
  function maybeSync(ctx: Ctx<SimplexState>, from: number, seenView: number): void {
    const s = ctx.state;
    if (seenView <= s.view) return;
    if (ctx.now - s.syncAt < 2 * timeoutMs) return;
    s.syncAt = ctx.now;
    ctx.send(from, { kind: 'sync-req', fromView: s.view });
    onEvent(ctx.me, {
      key: `sync:${ctx.me}:${s.view}:${seenView}`,
      view: s.view,
      kind: 'sync',
      text: `${names[ctx.me]} is behind (view ${s.view} vs ${seenView}) — backfilling from ${names[from]}`,
    });
  }

  return {
    init,

    onStart(ctx) {
      arm(ctx);
    },

    onMessage(ctx, from, msg) {
      const s = ctx.state;
      switch (msg.kind) {
        case 'proposal':
          handleProposal(ctx, msg['block'] as Block);
          break;
        case 'notarize': {
          const view = msg['view'] as number;
          if (msg['block']) ingestBlock(ctx, msg['block'] as Block);
          handleNotarizeVote(ctx, from, view, msg['blockId'] as string);
          maybeSync(ctx, from, view);
          break;
        }
        case 'nullify': {
          const view = msg['view'] as number;
          let voters = s.nullifyVotes.get(view);
          if (!voters) s.nullifyVotes.set(view, (voters = new Set()));
          voters.add(from);
          if (voters.size >= quorum) onNullification(ctx, view);
          maybeSync(ctx, from, view);
          break;
        }
        case 'finalize':
          handleFinalizeVote(ctx, from, msg['view'] as number, msg['blockId'] as string);
          break;
        case 'sync-req': {
          const fromView = msg['fromView'] as number;
          ctx.send(from, {
            kind: 'sync-resp',
            notarizations: [...s.notarizations].filter(([v]) => v >= fromView),
            nullifications: [...s.nullifications].filter((v) => v >= fromView),
            blocks: [...s.blocks.values()],
            finalized: [...s.finalized],
            finalizedView: s.finalizedView,
          });
          break;
        }
        case 'sync-resp': {
          s.syncAt = -Infinity;
          for (const b of msg['blocks'] as Block[]) ingestBlock(ctx, b);
          for (const [view, blockId] of msg['notarizations'] as [number, string][]) {
            if (!s.notarizations.has(view)) s.notarizations.set(view, blockId);
          }
          for (const view of msg['nullifications'] as number[]) s.nullifications.add(view);
          for (const id of msg['finalized'] as string[]) s.finalized.add(id);
          s.finalizedView = Math.max(s.finalizedView, msg['finalizedView'] as number);
          advance(ctx);
          break;
        }
        case 'wake': {
          // Revived after a crash: our votes survived (the journal!), but our
          // timers didn't. Re-arm, and ask around for what we missed.
          onEvent(ctx.me, {
            key: `wake:${ctx.me}:${ctx.now}`,
            view: s.view,
            kind: 'wake',
            text: `${names[ctx.me]} wakes up — journal intact, every past vote still binds`,
          });
          arm(ctx);
          s.syncAt = ctx.now;
          for (let peer = 0; peer < ctx.n; peer++) {
            if (peer !== ctx.me) ctx.send(peer, { kind: 'sync-req', fromView: s.view });
          }
          break;
        }
      }
    },

    onTimer(ctx, tag) {
      const s = ctx.state;
      const [what, viewStr] = tag.split(':');
      const view = Number(viewStr);
      if (view !== s.view) return; // stale timer for a view we've left

      if (what === 'timeout') {
        if (s.notarizations.has(view)) return; // concluded while the timer flew
        if (!s.myNullified.has(view)) {
          s.myNullified.add(view);
          onEvent(ctx.me, {
            key: `timeout:${view}:${ctx.me}`,
            view,
            kind: 'timeout',
            text: `view ${view}: ${names[ctx.me]} timed out → votes nullify`,
          });
        }
        // (Re-)broadcast the nullify vote and re-arm. The rebroadcast matters:
        // a partition can eat the first round of nullify votes, and a healed
        // network must still be able to assemble the nullification.
        if (!s.byzantine) {
          ctx.broadcast({ kind: 'nullify', view });
        }
        let voters = s.nullifyVotes.get(view);
        if (!voters) s.nullifyVotes.set(view, (voters = new Set()));
        voters.add(ctx.me);
        if (voters.size >= quorum) {
          onNullification(ctx, view);
        } else {
          ctx.timer(timeoutMs, `timeout:${view}`);
        }
        return;
      }

      if (what === 'propose') {
        const parent = tip(s);
        if (s.byzantine) {
          // The villain's move: two different blocks, half the room each,
          // and no votes from him. Usually kills the view — and signs a confession.
          const b1: Block = { id: `b${view}-${ctx.me}x`, parent: parent.id, height: parent.height + 1, proposer: ctx.me, view };
          const b2: Block = { id: `b${view}-${ctx.me}y`, parent: parent.id, height: parent.height + 1, proposer: ctx.me, view };
          s.blocks.set(b1.id, b1);
          s.blocks.set(b2.id, b2);
          for (let peer = 0; peer < ctx.n; peer++) {
            if (peer === ctx.me) continue;
            ctx.send(peer, { kind: 'proposal', block: peer % 2 === 0 ? b1 : b2 });
          }
          onEvent(ctx.me, {
            key: `propose:${view}:byz`,
            view,
            kind: 'propose',
            text: `view ${view}: ${names[ctx.me]} (byzantine) proposes #${parent.height + 1} — twice, differently 😈`,
          });
          return;
        }
        const block: Block = { id: `b${view}-${ctx.me}`, parent: parent.id, height: parent.height + 1, proposer: ctx.me, view };
        ctx.broadcast({ kind: 'proposal', block });
        onEvent(ctx.me, {
          key: `propose:${view}:${block.id}`,
          view,
          kind: 'propose',
          text: `view ${view}: ${names[ctx.me]} proposes block #${block.height}`,
        });
        handleProposal(ctx, block); // the leader is also a voter
      }
    },
  };
}
