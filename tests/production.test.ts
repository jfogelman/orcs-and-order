import { describe, expect, it } from 'vitest';
import { unitType } from '../src/model/units';
import { createGame, playerCities } from '../src/sim/gamestate';
import { runAiTurn } from '../src/ai/ai';
import { beginPlayerTurn, endPlayerTurn, isOver } from '../src/sim/turn';

/** Everything one side ever put on the board, by base creature. */
/**
 * What one side built over `turns` **calendar turns**, whatever the seats.
 *
 * The loop counted half-turns, which made the measured window shrink every
 * time a faction was added -- see the note on `playOut` in `game.test.ts`,
 * which was caught by the same thing on the same day. The bars below were
 * measured on a two-seat game, so the call sites carry half their old
 * numbers: the same game length, honestly counted.
 *
 * **And the opponent is pinned**, which is a deliberate narrowing. The bars
 * below (mean 2.92 before slice 4, 2.67 after) were measured on the two-empire
 * game; run against section 153's five-sided default the same seeds produce
 * **1, 9, 7, 8, 6, 9, 10, 7, 12, 8, 7, 6** -- a mean near seven and one seed
 * at one. A bar calibrated at 2.5 means nothing against those numbers, so it
 * would be passing by accident rather than measuring anything.
 *
 * The one seed at one is a real observation and does not belong here: *does a
 * side get strangled on a crowded map* is a balance question for a sweep, not
 * a regression test for the production chooser. It is written up in section
 * 153's open items.
 */
/**
 * Whether the side was still standing at the horizon, for the run of
 * `armyOf` that has just finished. A side that is wiped out stops building,
 * and a count of kinds cannot tell "built one thing over and over" -- the
 * collapse this file guards against -- from "was killed before it built a
 * second thing". Section 206 made that difference fire: on seed 20260824 the
 * human is eliminated either way, 26 turns earlier at `SPY.abroad: 2`, and
 * got 7 footmen out instead of 14 fighters of 4 kinds.
 */
let survived = true;

function armyOf(seed: number, playerId: number, turns: number): Map<string, number> {
  const state = createGame({ seed, width: 40, height: 30, opponents: ['human'] });
  for (const p of state.players) p.controller = 'ai';
  const seen = new Set<number>();
  const built = new Map<string, number>();
  const until = state.turn + turns;
  for (let t = 0; t < turns * 12 && !isOver(state) && state.turn < until; t++) {
    beginPlayerTurn(state, state.activePlayer);
    runAiTurn(state, state.activePlayer);
    endPlayerTurn(state);
    for (const u of state.units) {
      if (seen.has(u.id) || u.owner !== playerId) continue;
      seen.add(u.id);
      const type = unitType(u.type);
      if (type.attack <= 0 || type.settler) continue;
      built.set(type.base, (built.get(type.base) ?? 0) + 1);
    }
  }
  // Cities, not `isOver`: most of these games end before turn 140 because
  // somebody won, and a side can be alive and holding towns when they do.
  survived = playerCities(state, playerId).length > 0;
  return built;
}

/**
 * Production used to sort candidates by value and take the single best one it
 * could afford, so a unit's value never mattered -- only whether it *crossed*
 * another unit in the ranking. Moving a ballista's value by 17% moved
 * production from half a ballista a game to ninety-three. Every constant in
 * DESIGN_QUEUE was a cliff edge rather than a dial. See section 40.
 */
describe('the AI builds an army rather than a single unit type', () => {
  it('fields several kinds of fighter', () => {
    // Averaged over three seeds rather than read off one.
    //
    // A single game is hostage to its own flow: since the AI learned to march,
    // games end around turn 110 instead of 200, and one that resolves early
    // simply has not built much of anything. That is not the same as building
    // one thing over and over, which is what this test is for. It failed on a
    // single seed after a change that measurement showed was an improvement --
    // fewer settlers lost and more cities founded -- so the test was wrong
    // about what it was watching rather than the change being wrong.
    //
    // Widened from three seeds to six after section 125 changed the map for
    // everybody: three new specials in the roll moved one game of the three
    // from three kinds to two, and a mean over three games is hostage to
    // exactly that. More games, same bar.
    //
    // **And widened again to twelve in section 135, this time with the bar
    // moved -- because the bar was the part that could not survive more
    // games.** Six seeds and a bar of three had been passing for months, and
    // it turned out that was a fact about those six seeds rather than about
    // the game: measured over twelve, the code it was passing for scored
    // **2.92**. It had no headroom at all, so any change costing one kind on
    // one seed failed it, and slice 4 (which the sweep then showed makes the
    // game rounder, not worse) duly did at 2.67.
    //
    // So the bar is now set from measurement rather than from six seeds'
    // luck, and it is set to catch what this test is actually for. **It
    // watches for the AI building one thing over and over** -- the section 40
    // failure, where production sorted candidates and took the single best, so
    // a unit's value never mattered except when it crossed another in the
    // ranking. That collapse reads as a mean near one. It is *not* a detector
    // of fine variation, and it was never calibrated to be one; pretending
    // otherwise is how it came to be a tripwire nobody could change the game
    // past.
    //
    // Measured when this was set: 2.92 on the code before slice 4, 2.67 after.
    //
    // **Re-based in section 177, and the bar is 4.0.** The game now scores
    // `4, 7, 2, 11, 3, 4, 6, 3, 9, 11, 10, 2` over these twelve seeds -- mean
    // **6.0**, min 2, max 11 -- so the documented 2.92 above was stale by
    // better than a factor of two and a bar of 2.5 could not see variety
    // halving. Section 135 widened the roster and the measurement roughly
    // doubled with it; nothing re-read the bar at the time.
    //
    // 4.0 rather than something tighter, which is the whole argument: **the
    // number this test measures moves by whole kinds for legitimate reasons.**
    // Section 135's change moved it by 3.0 all by itself, which is six times
    // the margin a bar at 5.5 would leave. A tripwire half a kind below the
    // current reading is a tripwire that fails the next time somebody adds a
    // unit, and the paragraph above is the record of where that ends up. 4.0
    // catches variety falling by a third, leaves a collapse (near one) failing
    // by a mile, and does not argue about decimals.
    //
    // The seeds play orc against human only (`opponents: ['human']`), so
    // section 177's own change -- which moves production for the Hive and the
    // Unbound and nobody else -- cannot reach this measurement. It read 6.0
    // before and after, as it must.
    const seeds = [
      20260824, 4242, 31337, 90125, 5150, 112358,
      7, 1618, 27182, 86753, 404, 999331,
    ];
    const counts: number[] = [];
    const standing: number[] = [];
    for (const seed of seeds) {
      const built = armyOf(seed, 1, 140);
      counts.push(built.size);
      if (survived) standing.push(built.size);
    }
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    const where =
      `kinds per game: ${counts.join(', ')}` +
      ` (still standing at 140: ${standing.join(', ')})`;
    // The section 40 collapse itself, stated directly rather than inferred
    // from an average: a side that built one thing over and over would show up
    // here as a one whatever the mean did. Added while the bar was being
    // re-based, because a tripwire that can only see a mean is a tripwire that
    // argues about decimals -- and the margin above is about two seeds wide.
    //
    // Section 177 kept this and did not re-base it, because it states the
    // collapse directly rather than through an average. It is the tight one
    // now: two seeds currently score 2, so a single seed losing a single kind
    // trips it. That is the correct definition of the failure, so if it ever
    // goes off, read the seeds before touching the assertion.
    //
    // **Section 206 read the seed and narrowed the population rather than
    // the bar.** `SPY.abroad: 2` changed which games go which way, and on
    // seed 20260824 the human -- eliminated at turn 109 before the change --
    // is eliminated at turn 83 after it, with 7 footmen built instead of 14
    // fighters of 4 kinds. That is a dead side, not a side building one thing
    // over and over, and the two are the same number here. So the collapse
    // check now asks only of the sides that were still standing at the
    // horizon. The bar is untouched: a surviving side at one kind still
    // fails, which is the thing worth catching.
    // Six of the twelve sides hold towns at the horizon today, scoring
    // 5, 10, 8, 6, 11, 8 -- min 5, where the whole-population min was 2. The
    // floor is 4 and not 6 for the reason the paragraphs above give twice
    // over: a bar set at the current reading fails the next time a seed goes
    // the other way. It is here so that the collapse check cannot be quietly
    // emptied of seeds and keep passing.
    expect(standing.length, where).toBeGreaterThanOrEqual(4);
    expect(Math.min(...standing), where).toBeGreaterThan(1);
    expect(mean, where).toBeGreaterThanOrEqual(4);
    // Section 177: twelve whole games to turn 140, which needs 46s in a file
    // of its own and measured 123546ms and 120571ms under a loaded suite --
    // against `vitest.config.ts`'s 120_000. Both failures were this timeout
    // rather than either assertion above, and the second came with the suite
    // at 122 files. Per-test rather than raising the global cap, because
    // nothing else in the suite wants two minutes and a cap that hides a
    // genuinely hung test is worth keeping.
  }, 300_000);

  it('still prefers the better unit rather than buying at random', () => {
    const built = armyOf(20260824, 1, 70);
    const total = [...built.values()].reduce((a, b) => a + b, 0);
    const worst = built.get('outrider') ?? 0;
    // The weakest thing on the Kingdom's list should be a minority interest.
    // Weighted choice is meant to blunt the cliff, not to abolish judgement.
    expect(worst / Math.max(1, total)).toBeLessThan(0.34);
  });

  it('is still reproducible from its seed', () => {
    // Weighted choice draws from the seeded RNG, so two runs of the same seed
    // have to agree exactly or every measurement in this project is worthless.
    const a = armyOf(4242, 0, 30);
    const b = armyOf(4242, 0, 30);
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort());
  });
});
