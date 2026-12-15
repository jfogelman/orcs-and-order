import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  TILE_INDEX,
  TILE_TRACE,
  createGame,
  moveUnitTo,
  resetTileTrace,
  spawnUnit,
  tilesChanged,
  unitAt,
  unitsAt,
} from '../src/sim/gamestate';
import { playGame } from '../tools/sweep';

/**
 * Section 207. The tile index, and the only thing that can catch it lying.
 *
 * An index from square to units is correct exactly while every write that
 * moves a unit, adds one or removes one tells it so. Nothing in the type
 * system enforces that: a new `state.units.push` without a `tilesChanged()`
 * compiles, passes review, and then hands out a stale answer to a question
 * about an empty square -- once, in one game, at one turn.
 *
 * So `TILE_INDEX.verify` answers every lookup both ways and throws on a
 * disagreement, and the last test here plays a whole real game with it on.
 * That is the regression test for write sites that do not exist yet.
 */

// The index ships off -- see `TILE_INDEX` -- so these turn it on rather than
// assuming it. Every test here is about the index being right if it is used.
beforeEach(() => {
  TILE_INDEX.enabled = true;
});

afterEach(() => {
  TILE_INDEX.enabled = false;
  TILE_INDEX.verify = false;
});

function tinyGame() {
  return createGame({ seed: 7, width: 32, height: 24 });
}

describe('the tile index', () => {
  it('finds the unit standing on a square, and nobody on an empty one', () => {
    const state = tinyGame();
    const u = spawnUnit(state, 0, 'orc', 5, 6);
    expect(unitAt(state, 5, 6)).toBe(u);
    expect(unitAt(state, 5, 7)).toBeUndefined();
  });

  it('follows a unit that moves, which is the invalidation that matters', () => {
    const state = tinyGame();
    const u = spawnUnit(state, 0, 'orc', 5, 6);
    // The lookup before the move is the point: the index is built lazily, so
    // without one there is no stale copy to be wrong, and a missing bump
    // passes. This is why the whole-game check at the bottom is the real
    // guard and this is only the readable version of it.
    expect(unitAt(state, 5, 6)).toBe(u);
    moveUnitTo(u, 9, 9);
    expect(unitAt(state, 5, 6)).toBeUndefined();
    expect(unitAt(state, 9, 9)).toBe(u);
  });

  it('forgets a unit spliced out of the list once told', () => {
    const state = tinyGame();
    const u = spawnUnit(state, 0, 'orc', 4, 4);
    expect(unitAt(state, 4, 4)).toBe(u);
    state.units.splice(state.units.indexOf(u), 1);
    tilesChanged();
    expect(unitAt(state, 4, 4)).toBeUndefined();
  });

  it('notices the whole list being swapped out, which is what tests do', () => {
    const state = tinyGame();
    const u = spawnUnit(state, 0, 'orc', 4, 4);
    expect(unitAt(state, 4, 4)).toBe(u);
    // No `tilesChanged()`: nothing in `src/` writes this shape, but tests
    // reach for it constantly, so the index checks the array's identity as
    // well as the generation counter.
    state.units = state.units.filter((other) => other.id !== u.id);
    expect(unitAt(state, 4, 4)).toBeUndefined();
  });

  it('returns the first of a stack in unit-list order, as the scan did', () => {
    const state = tinyGame();
    const first = spawnUnit(state, 0, 'orc', 3, 3);
    const second = spawnUnit(state, 0, 'orc', 3, 3);
    expect(unitAt(state, 3, 3)).toBe(first);
    expect(unitsAt(state, 3, 3)).toEqual([first, second]);
    // And with `also`, the first one the predicate accepts -- not the first
    // one on the tile.
    expect(unitAt(state, 3, 3, (u) => u.id === second.id)).toBe(second);
  });

  it('hands back an array the caller may chew on', () => {
    const state = tinyGame();
    const a = spawnUnit(state, 0, 'orc', 2, 2);
    spawnUnit(state, 0, 'orc', 2, 2);
    const got = unitsAt(state, 2, 2);
    got.pop();
    expect(unitsAt(state, 2, 2)).toHaveLength(2);
    expect(unitsAt(state, 2, 2)[0]).toBe(a);
  });

  it('agrees with the scan it replaced, lookup for lookup', () => {
    const state = tinyGame();
    for (let i = 0; i < 12; i++) {
      spawnUnit(state, i % 2, 'orc', 3 + (i % 5), 4 + ((i * 3) % 5));
    }
    for (let x = 0; x < 12; x++) {
      for (let y = 0; y < 12; y++) {
        TILE_INDEX.enabled = false;
        const byScan = unitAt(state, x, y);
        const allByScan = unitsAt(state, x, y);
        TILE_INDEX.enabled = true;
        expect(unitAt(state, x, y)).toBe(byScan);
        expect(unitsAt(state, x, y)).toEqual(allByScan);
      }
    }
  });

  it('keeps list order when a unit moves onto an occupied square', () => {
    const state = tinyGame();
    const early = spawnUnit(state, 0, 'orc', 1, 1);
    const late = spawnUnit(state, 0, 'orc', 6, 6);
    expect(unitAt(state, 6, 6)).toBe(late);

    // `early` is earlier in `state.units`, so once it is standing on 6,6 it
    // is the one a scan would have found. An index that appends the newcomer
    // answers `late` and is wrong -- silently, and only when two units share
    // a square.
    moveUnitTo(early, 6, 6);
    expect(unitAt(state, 6, 6)).toBe(early);
    expect(unitsAt(state, 6, 6)).toEqual([early, late]);
  });

  it('orders a unit that sailed by its place in the list, not its id', () => {
    const state = tinyGame();
    const sailor = spawnUnit(state, 0, 'orc', 1, 1);
    const other = spawnUnit(state, 0, 'orc', 2, 2);
    // What `board` and `land` do between them: out of the list and back on
    // the end, so a low id now sits last. List order is not id order.
    state.units.splice(state.units.indexOf(sailor), 1);
    state.units.push(sailor);
    tilesChanged();

    moveUnitTo(other, 7, 7);
    moveUnitTo(sailor, 7, 7);
    expect(unitsAt(state, 7, 7)).toEqual([other, sailor]);
    expect(unitAt(state, 7, 7)).toBe(other);
  });

  it('moves without rebuilding, which is the whole point of maintaining it', () => {
    const state = tinyGame();
    const u = spawnUnit(state, 0, 'orc', 1, 1);
    expect(unitAt(state, 1, 1)).toBe(u);
    resetTileTrace();
    for (let i = 0; i < 30; i++) moveUnitTo(u, 2 + (i % 7), 3 + (i % 5));
    expect(unitAt(state, u.x, u.y)).toBe(u);
    expect(TILE_TRACE.moves).toBe(30);
    expect(TILE_TRACE.rebuilds).toBe(0);
  });

  it('counts hits, so the miss rate is measured and not derived', () => {
    const state = tinyGame();
    spawnUnit(state, 0, 'orc', 1, 1);
    resetTileTrace();
    unitAt(state, 1, 1);
    unitAt(state, 2, 2);
    unitAt(state, 3, 3);
    expect(TILE_TRACE.calls).toBe(3);
    expect(TILE_TRACE.hits).toBe(1);
  });

  it('rebuilds once for a run of lookups, not once per lookup', () => {
    const state = tinyGame();
    spawnUnit(state, 0, 'orc', 1, 1);
    resetTileTrace();
    for (let i = 0; i < 50; i++) unitAt(state, i % 8, i % 6);
    expect(TILE_TRACE.calls).toBe(50);
    expect(TILE_TRACE.rebuilds).toBe(1);
  });

  /**
   * The one that earns its runtime. A whole game, every lookup answered twice
   * and compared, so any write site that forgets `tilesChanged()` throws here
   * instead of quietly changing a game somebody plays.
   */
  it('agrees with the scan for a whole game, every lookup', () => {
    TILE_INDEX.verify = true;
    expect(() => playGame(12345)).not.toThrow();
  });
});
