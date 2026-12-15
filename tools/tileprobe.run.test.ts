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
 * indexing rather than the optimisation itself.
 *
 * Two arms, the same seeds, one flag apart:
 *
 * - **`scan`** is `TILE_INDEX.enabled = false`, the list walk the index
 *   replaced. It is the only arm that can fill in `visited`, `hits` and
 *   `hitDepth`, because an index does not compare units to find them.
 * - **`index`** is the shipped path.
 *
 * ### Why the arms interleave, which the first two runs had to teach
 *
 * The first version ran all the scan games, then all the index games, and
 * reported the difference in their totals. Then the same scan arm, on the
 * same seeds and the same unchanged code, came back at **27.57s a game in one
 * run and 34.27s in the next** -- 24% apart, against an index win being
 * quoted at 6%. The machine's own drift was four times the effect.
 *
 * So the arms now **alternate game by game**, and which of the two goes first
 * flips on each seed. A paired delta per seed is the measurement; the mean of
 * those deltas and how many seeds agree on the sign are what to read. Totals
 * compared across runs are not.
 *
 * It is still only `3 x PER_BASE` seeds a set. `SWEEP_PER_BASE=3` is 36 games
 * and the honest sample if the answer looks close.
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
        const tally = {
          scan: { s: 0, calls: 0, visited: 0, units: 0, hits: 0, hitDepth: 0, turns: 0 },
          index: { s: 0, calls: 0, rebuilds: 0, rebuilt: 0, moves: 0, turns: 0 },
        };
        const deltas: number[] = [];

        set.seeds.forEach((seed, i) => {
          // Flip the order on alternate seeds, so whichever arm runs second
          // does not collect every warm cache or every thermal throttle.
          const order = i % 2 === 0 ? (['scan', 'index'] as const) : (['index', 'scan'] as const);
          const took: Record<string, number> = {};
          for (const arm of order) {
            TILE_INDEX.enabled = arm === 'index';
            resetTileTrace();
            const began = Date.now();
            let last = 0;
            playGame(seed, undefined, (s) => {
              last = s.turn;
            });
            took[arm] = Date.now() - began;
            if (arm === 'scan') {
              const t = tally.scan;
              t.s += took[arm] / 1000;
              t.calls += TILE_TRACE.calls;
              t.visited += TILE_TRACE.visited;
              t.units += TILE_TRACE.units;
              t.hits += TILE_TRACE.hits;
              t.hitDepth += TILE_TRACE.hitDepth;
              t.turns += last;
            } else {
              const t = tally.index;
              t.s += took[arm] / 1000;
              t.calls += TILE_TRACE.calls;
              t.rebuilds += TILE_TRACE.rebuilds;
              t.rebuilt += TILE_TRACE.rebuilt;
              t.moves += TILE_TRACE.moves;
              t.turns += last;
            }
          }
          deltas.push((took.scan - took.index) / 1000);
        });

        const per = (x: number) => (x / n).toFixed(0);
        const s = tally.scan;
        const ix = tally.index;
        const safe = Math.max(1, s.calls);
        console.log(
          `${name} scan : ${per(s.calls)} lookups a game, ${per(s.visited)} units compared ` +
            `(${(s.visited / safe).toFixed(1)} deep on a board of ${(s.units / safe).toFixed(1)}) | ` +
            `${((100 * s.hits) / safe).toFixed(1)}% of lookups find somebody, at depth ` +
            `${(s.hitDepth / Math.max(1, s.hits)).toFixed(1)} | an index skips ` +
            `${per(s.visited - s.calls)} comparisons a game | ${per(s.turns)} turns, ` +
            `${(s.s / n).toFixed(2)}s a game`,
        );
        console.log(
          `${name} index: ${per(ix.calls)} lookups a game, ${per(ix.rebuilds)} rebuilds ` +
            `(${(ix.calls / Math.max(1, ix.rebuilds)).toFixed(0)} lookups a rebuild, ` +
            `${per(ix.rebuilt)} units walked rebuilding) | ${per(ix.moves)} moves maintained ` +
            `in place | ${per(ix.turns)} turns, ${(ix.s / n).toFixed(2)}s a game`,
        );

        const mean = deltas.reduce((a, b) => a + b, 0) / n;
        const spread =
          n > 1
            ? Math.sqrt(deltas.reduce((a, d) => a + (d - mean) ** 2, 0) / (n - 1)) /
              Math.sqrt(n)
            : 0;
        const faster = deltas.filter((d) => d > 0).length;
        console.log(
          `${name} A/B  : paired per seed, the index saves ${mean.toFixed(2)} +/- ` +
            `${spread.toFixed(2)}s a game (${((100 * mean) / Math.max(0.001, s.s / n)).toFixed(1)}%), ` +
            `faster on ${faster} of ${n} seeds | per-seed deltas ` +
            `[${deltas.map((d) => d.toFixed(2)).join(', ')}]`,
        );
      }
    } finally {
      TILE_INDEX.enabled = was;
    }
  }, 3_600_000);
});
