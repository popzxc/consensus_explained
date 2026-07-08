// Seeded pseudo-random numbers (mulberry32). Every widget draws all of its
// randomness from one of these, so "Reset" replays the exact same run —
// the same property our real consensus tests get from commonware's
// deterministic runtime.

export type Rng = () => number; // returns a float in [0, 1)

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
