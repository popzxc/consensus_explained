// ---------------------------------------------------------------------------
// The tiny deterministic heart of every animation in this guide.
//
// A discrete-event simulator: nodes exchange messages over links that have
// latency, jitter, drop probability, and partitions. A "protocol" is a plugin
// with three handlers (start / message / timer). Time is virtual; a widget
// advances it however it likes (usually a play button driving advanceTo()).
//
// Everything is seeded: the same seed always produces the exact same run.
// This mirrors how the real consensus code is tested in zksync-os-server
// (commonware's deterministic runtime) — the guide teaches with the same
// methodology the repo tests with.
//
// Deliberately "stupid" code: arrays, plain objects, no cleverness. The
// committees in this guide have at most ~a dozen members; nothing here needs
// to be fast.
// ---------------------------------------------------------------------------

import { mulberry32, type Rng } from './rng';

export type Message = { kind: string } & Record<string, unknown>;

/** Everything a protocol handler is allowed to do. */
export interface Ctx<S> {
  me: number;
  n: number;
  now: number;
  state: S;
  /** Send a message to one peer (it may be dropped, delayed, or partitioned away). */
  send(to: number, msg: Message): void;
  /** Send a message to every other node. */
  broadcast(msg: Message): void;
  /** Arrange for onTimer(tag) to fire on this node after `delay` ms of virtual time. */
  timer(delay: number, tag: string): void;
  /** Deterministic randomness — never use Math.random() in a protocol. */
  rand(): number;
}

/** A protocol is a skin over the engine: the same engine runs two-generals in
 *  one chapter and (later) full simplex in another. */
export interface Protocol<S> {
  init(me: number, n: number): S;
  onStart?(ctx: Ctx<S>): void;
  onMessage(ctx: Ctx<S>, from: number, msg: Message): void;
  onTimer?(ctx: Ctx<S>, tag: string): void;
}

/** One message in flight, kept around so widgets can draw it. */
export interface Flight {
  from: number;
  to: number;
  msg: Message;
  sentAt: number;
  arriveAt: number; // for dropped flights: the time the drop becomes "visible"
  /** Dropped messengers never deliver; they fall at `dropAt` (0..1 along the path). */
  dropped: boolean;
  dropAt: number;
  delivered: boolean;
}

export interface LinkModel {
  latency: number; // base one-way ms
  jitter: number; // extra 0..jitter ms, drawn per message
  dropRate: number; // 0..1
  blocked: boolean; // partitioned links deliver nothing
}

interface QueuedEvent {
  at: number;
  seq: number; // insertion order breaks ties → fully deterministic ordering
  run: () => void;
}

export interface SimOptions<S> {
  n: number;
  seed: number;
  protocol: Protocol<S>;
  link?: Partial<LinkModel>; // default link model for every pair
}

export class Sim<S> {
  readonly n: number;
  now = 0;
  flights: Flight[] = [];
  states: S[] = [];
  crashed: boolean[] = [];

  private readonly protocol: Protocol<S>;
  private readonly rng: Rng;
  private links: LinkModel[][] = []; // links[from][to]
  private queue: QueuedEvent[] = [];
  private seq = 0;

  constructor(opts: SimOptions<S>) {
    this.n = opts.n;
    this.protocol = opts.protocol;
    this.rng = mulberry32(opts.seed);

    const def: LinkModel = {
      latency: 800,
      jitter: 400,
      dropRate: 0,
      blocked: false,
      ...opts.link,
    };
    for (let a = 0; a < this.n; a++) {
      this.links[a] = [];
      this.crashed[a] = false;
      for (let b = 0; b < this.n; b++) {
        this.links[a]![b] = { ...def };
      }
    }
    for (let i = 0; i < this.n; i++) {
      this.states[i] = this.protocol.init(i, this.n);
    }
  }

  /** Call once after construction to run every node's onStart. */
  start(): void {
    for (let i = 0; i < this.n; i++) {
      this.protocol.onStart?.(this.ctxFor(i));
    }
  }

  /** Mutate the link in one direction (use both calls for a symmetric change). */
  setLink(from: number, to: number, patch: Partial<LinkModel>): void {
    Object.assign(this.links[from]![to]!, patch);
  }

  /** Convenience: apply a patch to every link in both directions. */
  setAllLinks(patch: Partial<LinkModel>): void {
    for (let a = 0; a < this.n; a++) {
      for (let b = 0; b < this.n; b++) {
        if (a !== b) this.setLink(a, b, patch);
      }
    }
  }

  crash(node: number): void {
    this.crashed[node] = true;
  }

  /** Bring a crashed node back. Its state survived (it "kept its journal");
   *  the protocol should be poked via deliver() so it can re-arm timers. */
  revive(node: number): void {
    this.crashed[node] = false;
  }

  /** Inject a message directly into a node, bypassing the network — used by
   *  widgets to poke a protocol (e.g. a wake-up after revive). */
  deliver(node: number, from: number, msg: Message): void {
    if (this.crashed[node]) return;
    this.protocol.onMessage(this.ctxFor(node), from, msg);
  }

  /** Process every event up to (and including) virtual time t. */
  advanceTo(t: number): void {
    while (this.queue.length > 0 && this.queue[0]!.at <= t) {
      const ev = this.queue.shift()!;
      this.now = ev.at;
      ev.run();
    }
    this.now = t;
  }

  /** True if nothing is scheduled (the run has gone quiet). */
  idle(): boolean {
    return this.queue.length === 0;
  }

  // -- internals -------------------------------------------------------------

  private schedule(at: number, run: () => void): void {
    const ev = { at, seq: this.seq++, run };
    // Sorted insert; queues here are tiny and this stays obvious.
    let i = this.queue.length;
    while (i > 0 && (this.queue[i - 1]!.at > at)) i--;
    this.queue.splice(i, 0, ev);
  }

  private ctxFor(me: number): Ctx<S> {
    const sim = this;
    return {
      me,
      n: sim.n,
      get now() {
        return sim.now;
      },
      state: sim.states[me]!,
      send(to, msg) {
        sim.sendFrom(me, to, msg);
      },
      broadcast(msg) {
        for (let to = 0; to < sim.n; to++) {
          if (to !== me) sim.sendFrom(me, to, msg);
        }
      },
      timer(delay, tag) {
        sim.schedule(sim.now + delay, () => {
          if (sim.crashed[me]) return;
          sim.protocol.onTimer?.(sim.ctxFor(me), tag);
        });
      },
      rand: () => sim.rng(),
    };
  }

  private sendFrom(from: number, to: number, msg: Message): void {
    if (this.crashed[from]) return;
    const link = this.links[from]![to]!;
    const travel = link.latency + link.jitter * this.rng();
    const lost = link.blocked || this.rng() < link.dropRate;

    const flight: Flight = {
      from,
      to,
      msg,
      sentAt: this.now,
      arriveAt: this.now + travel,
      dropped: lost,
      dropAt: 0.25 + 0.55 * this.rng(), // where along the path the messenger falls
      delivered: false,
    };
    this.flights.push(flight);

    if (lost) return; // the flight is drawn falling; nothing is delivered

    this.schedule(flight.arriveAt, () => {
      if (this.crashed[to]) return;
      flight.delivered = true;
      this.protocol.onMessage(this.ctxFor(to), from, msg);
    });
  }
}
