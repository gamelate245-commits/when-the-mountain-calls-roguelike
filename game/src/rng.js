// Seeded randomness for When the Mountain Calls.
// One small deterministic generator drives the whole game: the same seed always
// builds the same pass, the same quest and the same encounters.

/** mulberry32: a tiny fast seeded PRNG with a full 32-bit period. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn any short string into a 32-bit seed. */
export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Integer in [min, max] inclusive. */
export function ri(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** True with probability p (0..1). */
export function chance(rng, p) {
  return rng() < p;
}

/** One random element of a non-empty array. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/** A shuffled copy of an array (Fisher-Yates, driven by rng). */
export function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}
