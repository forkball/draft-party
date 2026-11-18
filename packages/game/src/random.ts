// A seeded random generator (mulberry32). Its whole state is one 32-bit
// number kept in `DraftState`, so the same seed and actions give the same draft.

/** Turns any number into a valid generator state. */
export function seedState(seed: number): number {
  return Number.isFinite(seed) ? seed >>> 0 : 0;
}

/** A whole number from 0 to `n - 1`, and the generator's next state. */
export function randomInt(state: number, n: number): [value: number, state: number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const fraction = ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  return [Math.floor(fraction * n), next];
}

/** A shuffled copy of `items` (Fisher–Yates), and the generator's next state. */
export function shuffle<T>(state: number, items: readonly T[]): [shuffled: T[], state: number] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    let j: number;
    [j, state] = randomInt(state, i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return [result, state];
}
