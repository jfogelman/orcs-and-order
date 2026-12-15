import { describe, it } from 'vitest';
import { estimate, playGame, seedSet, HELD_OUT_BASES, TUNED_BASES } from './sweep';
import { TILE_TRACE, resetTileTrace } from '../src/sim/gamestate';

declare const process: { env: Record<string, string | undefined> };
const PER_BASE = Number(process.env.SWEEP_PER_BASE ?? 1);

/**
 * Section 207: what the tile lookups cost, before anybody indexes them.
 *
 * "Who is standing on this square?" is asked by walking the whole unit list.
 * There were 35 of these open-coded around the simulation; they now all go
 * through `unitAt` / `anyUnitAt` / `unitsAt`, which is the precondition for
 * indexing rather than the optimisation itself -- an index can only be added
 * at a seam every caller uses, and before this one 26 of the 35 bypassed it.
 *
 * The question this answers is whether the index is worth building:
 *
 * - `calls` is how many lookups a game asks for.
 * - `visited` is how many units were actually compared. A `find` stops at the
 *   first hit and a `filter` never stops, so this is counted rather than
 *   assumed to be `calls x board`.
 * - **`visited - calls` is the saving**, because an index answers in about
 *   one step. Quoted as a share of `visited` so it does not depend on the
 *   length of a game.
 *
 * What it deliberately does **not** claim is a share of runtime. Comparisons
 * are not seconds, and the honest way to get that number is to build the
 * index behind the same seam and time the same seeds twice -- which is cheap
 * now that the seam exists, and was not possible before it.
 */
describe('tile lookups', () => {
  it('counts what the scans cost', () => {
    console.log(estimate((TUNED_BASES.length + HELD_OUT_BASES.length) * PER_BASE));
    for (const [name, bases] of [
      ['tuned', TUNED_BASES],
      ['held-out', HELD_OUT_BASES],
    ] as const) {
      const set = seedSet(name, bases, PER_BASE);
      let calls = 0;
      let visited = 0;
      let units = 0;
      let turns = 0;
      let ms = 0;
      for (const seed of set.seeds) {
        resetTileTrace();
        const began = Date.now();
        let last = 0;
        playGame(seed, undefined, (s) => {
          last = s.turn;
        });
        ms += Date.now() - began;
        calls += TILE_TRACE.calls;
        visited += TILE_TRACE.visited;
        units += TILE_TRACE.units;
        turns += last;
      }
      const n = set.seeds.length;
      const per = (x: number) => (x / n).toFixed(0);
      const saved = visited - calls;
      console.log(
        `${name}: ${per(calls)} lookups a game, ${per(visited)} units compared ` +
          `(${(visited / Math.max(1, calls)).toFixed(1)} deep on a board of ` +
          `${(units / Math.max(1, calls)).toFixed(1)}) | an index saves ` +
          `${per(saved)} comparisons a game, ${((100 * saved) / Math.max(1, visited)).toFixed(1)}% of them | ` +
          `${per(turns)} turns, ${(ms / n / 1000).toFixed(1)}s a game`,
      );
    }
  }, 900_000);
});
