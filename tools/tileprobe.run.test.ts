import { describe, it } from 'vitest';
import { estimate, playGame, seedSet, HELD_OUT_BASES, TUNED_BASES } from './sweep';
import { TILE_INDEX, TILE_TRACE, resetTileTrace } from '../src/sim/gamestate';

declare const process: { env: Record<string, string | undefined> };
const PER_BASE = Number(process.env.SWEEP_PER_BASE ?? 1);

/**
 * Section 207: what the tile lookups cost, and what the index buys.
 *
 * "Who is standing on this square?" was asked by walking the whole unit list.
 * There were 35 of these open-coded around the simulation; they now all go
 * through `unitAt` / `anyUnitAt` / `unitsAt`, which was the precondition for
 * indexing rather than the optimisation itself -- an index can only be added
 * at a seam every caller uses, and before this one 26 of the 35 bypassed it.
 *
 * Two arms, the same seeds, one flag apart, in one process:
 *
 * - **`scan`** is `TILE_INDEX.enabled = false`, the list walk the index
 *   replaced. It is the only arm that can fill in `visited`, `hits` and
 *   `hitDepth`, because an index does not compare units to find them.
 * - **`index`** is the shipped path.
 *
 * `visited - calls` is the comparisons the index does not make. **The seconds
 * beside it are the only part that says whether anybody can feel that**, and
 * they are the reason this runs both arms rather than printing a share of
 * runtime computed from the comparisons -- which would read convincingly and
 * come out wrong.
 *
 * The games replay bit for bit, so the two arms differ in wall clock and in
 * nothing else. The counters themselves cost something, and they are on in
 * both arms, so they bias the comparison towards no difference rather than
 * towards one.
 */
describe('tile lookups', () => {
  it('counts what the scans cost and times the index against them', () => {
    console.log(estimate((TUNED_BASES.length + HELD_OUT_BASES.length) * PER_BASE * 2));
    const was = TILE_INDEX.enabled;
    try {
      for (const [name, bases] of [
        ['tuned', TUNED_BASES],
        ['held-out', HELD_OUT_BASES],
      ] as const) {
        const set = seedSet(name, bases, PER_BASE);
        const n = set.seeds.length;
        const seconds: Record<string, number> = {};
        for (const arm of ['scan', 'index'] as const) {
          TILE_INDEX.enabled = arm === 'index';
          let calls = 0;
          let visited = 0;
          let units = 0;
          let hits = 0;
          let hitDepth = 0;
          let rebuilds = 0;
          let rebuilt = 0;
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
            hits += TILE_TRACE.hits;
            hitDepth += TILE_TRACE.hitDepth;
            rebuilds += TILE_TRACE.rebuilds;
            rebuilt += TILE_TRACE.rebuilt;
            turns += last;
          }
          seconds[arm] = ms / n / 1000;
          const per = (x: number) => (x / n).toFixed(0);
          const safe = Math.max(1, calls);
          if (arm === 'scan') {
            const saved = visited - calls;
            console.log(
              `${name} scan : ${per(calls)} lookups a game, ${per(visited)} units compared ` +
                `(${(visited / safe).toFixed(1)} deep on a board of ${(units / safe).toFixed(1)}) | ` +
                `${((100 * hits) / safe).toFixed(1)}% of lookups find somebody, at depth ` +
                `${(hitDepth / Math.max(1, hits)).toFixed(1)} | an index skips ${per(saved)} ` +
                `comparisons a game, ${((100 * saved) / Math.max(1, visited)).toFixed(1)}% of them | ` +
                `${per(turns)} turns, ${seconds[arm].toFixed(2)}s a game`,
            );
          } else {
            console.log(
              `${name} index: ${per(calls)} lookups a game, ${per(rebuilds)} rebuilds ` +
                `(${(calls / Math.max(1, rebuilds)).toFixed(0)} lookups a rebuild, ` +
                `${per(rebuilt)} units walked rebuilding) | ${per(turns)} turns, ` +
                `${seconds[arm].toFixed(2)}s a game`,
            );
          }
        }
        const gain = seconds.scan - seconds.index;
        console.log(
          `${name} A/B  : ${seconds.scan.toFixed(2)}s scan vs ${seconds.index.toFixed(2)}s index, ` +
            `${gain >= 0 ? 'saving' : 'costing'} ${Math.abs(gain).toFixed(2)}s a game, ` +
            `${((100 * gain) / Math.max(0.001, seconds.scan)).toFixed(1)}% -- and ${n} games is a ` +
            `small timing sample, so read this as a direction, not a figure`,
        );
      }
    } finally {
      TILE_INDEX.enabled = was;
    }
  }, 1_800_000);
});
