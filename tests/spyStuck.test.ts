// Section 197: the two conditions that were wearing one counter.
//
// Section 196 measured that `turnStuck` is the single biggest thing an agent
// abroad does with its turns -- 34% of them on one seed set and 19% on the
// other -- and that it covers two different failures at the end of the walk:
// every tile of the ring around the chosen town is occupied or water, or there
// is a free tile and `routeTo` cannot find a way to it. They want opposite
// fixes, so before anything is built on that 34% these tests show that each
// condition drives its own counter and that the two partition the old one.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { runAiTurn } from '../src/ai/ai';
import { SPY, SPY_TRACE, lastReading, readCity, resetSpyWants } from '../src/sim/spying';
import { idx } from '../src/engine/grid';
import type { GameState, Unit } from '../src/model/types';

/** A board with one rival town far away and one agent of ours, on grass. */
function board(): { state: GameState; spy: Unit; town: { id: number; x: number; y: number } } {
  const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(0);
  }
  const town = foundCity(state, spawnUnit(state, 1, 'peasant', 28, 12))!;
  state.units.length = 0;
  const spy = spawnUnit(state, 0, 'skulker', 6, 12);
  return { state, spy, town };
}

/** A board with a reachable town and a staler one across deep water. */
function twoTowns(): { state: GameState; spy: Unit; near: number; island: number } {
  const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(0);
  }
  // A town on our ground, and one on an island: both unread, so the island
  // one wins `worth()` on nothing but being further away being cheaper than
  // nothing -- which is the bug.
  const near = foundCity(state, spawnUnit(state, 1, 'peasant', 12, 12))!;
  const island = foundCity(state, spawnUnit(state, 1, 'peasant', 34, 12))!;
  state.units.length = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 24; x <= 26; x++) state.terrain[idx(x, y, state.width)] = 'deep';
  }
  // **And the near town's file is fresh**, which is what the bug needs.
  // Both unread, the near one wins on distance alone and nothing goes wrong;
  // it is once the neighbourhood has been read that an unread town across
  // water -- stale for ever, discounted only by straight-line distance --
  // takes the sort and keeps it. That is why this costs a third of a career
  // and not all of it.
  const reader = spawnUnit(state, 0, 'skulker', near.x - 1, near.y);
  reader.rank = 3;
  for (let i = 0; i < 40 && !lastReading(state, 0, near.id); i++) {
    reader.moves = 1;
    readCity(state, reader, near);
  }
  state.units = state.units.filter((u) => u !== reader);

  const spy = spawnUnit(state, 0, 'skulker', 6, 12);
  return { state, spy, near: near.id, island: island.id };
}

beforeEach(() => {
  for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
  resetSpyWants();
});

describe('why an agent could not get there', () => {
  it('counts a full ring apart, and not as a routing failure', () => {
    const { state, spy, town } = board();
    // Every tile around the town occupied by somebody. The agent wants the
    // town, has a clear road to it, and has nowhere to stand when it arrives.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        spawnUnit(state, 1, 'footman', town.x + dx, town.y + dy);
      }
    }
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.turnStuck, 'the turn ended stuck').toBe(1);
    expect(SPY_TRACE.turnRingFull, 'because the ring was full').toBe(1);
    expect(SPY_TRACE.turnNoRoute, 'not because of the route').toBe(0);
  });

  it('counts an unreachable town apart, with its ring standing empty', () => {
    const { state, spy } = board();
    // A channel of deep water from top to bottom between the two of them. The
    // ring is empty grass, so a spot is found; there is no way to walk to it.
    for (let y = 0; y < state.height; y++) {
      for (let x = 18; x <= 20; x++) state.terrain[idx(x, y, state.width)] = 'deep';
    }
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.turnStuck, 'the turn ended stuck').toBe(1);
    expect(SPY_TRACE.turnNoRoute, 'because there was no way across').toBe(1);
    expect(SPY_TRACE.turnRingFull, 'the ring itself was free').toBe(0);
    // And across water specifically, which is the half a landmass filter could
    // rule out for nothing. The other half is a blocked path on our own ground.
    expect(SPY_TRACE.noRouteOffLand, 'another landmass').toBe(1);
    expect(SPY_TRACE.noRouteBlocked).toBe(0);
  });

  it('partitions the old counter, which is the point of the split', () => {
    const { state, spy } = board();
    for (let y = 0; y < state.height; y++) {
      for (let x = 18; x <= 20; x++) state.terrain[idx(x, y, state.width)] = 'deep';
    }
    // Several turns of the same hopeless want.
    for (let i = 0; i < 5; i++) {
      spy.moves = 1;
      runAiTurn(state, spy.owner);
    }
    expect(SPY_TRACE.turnStuck).toBeGreaterThan(1);
    expect(SPY_TRACE.turnRingFull + SPY_TRACE.turnNoRoute).toBe(SPY_TRACE.turnStuck);
    // And it re-chose the same town every turn after the first, which is the
    // difference between an agent that is slow and one that is stuck for good.
    expect(SPY_TRACE.stuckSameWant).toBe(SPY_TRACE.turnStuck - 1);
    expect(SPY_TRACE.stuckMiles).toBeGreaterThan(0);
  });
});

describe('section 198: it will not choose a town it cannot walk to', () => {
  it('is stuck on the island town with the lever off, which is the bug', () => {
    const { state, spy } = twoTowns();
    SPY.reachableWants = false;
    try {
      for (let i = 0; i < 4; i++) {
        spy.moves = 1;
        runAiTurn(state, spy.owner);
      }
    } finally {
      SPY.reachableWants = false;
    }
    expect(SPY_TRACE.turnStuck, 'every turn wasted').toBeGreaterThan(0);
    expect(SPY_TRACE.noRouteOffLand).toBe(SPY_TRACE.turnStuck);
  });

  it('walks to the reachable one instead with the lever on', () => {
    const { state, spy } = twoTowns();
    const was = SPY.reachableWants;
    SPY.reachableWants = true;
    try {
      for (let i = 0; i < 4; i++) {
        spy.moves = 1;
        runAiTurn(state, spy.owner);
      }
    } finally {
      SPY.reachableWants = was;
    }
    expect(SPY_TRACE.turnStuck, 'nothing wasted').toBe(0);
    expect(SPY_TRACE.turnWalked, 'it went somewhere').toBeGreaterThan(0);
    // East towards the island would be away from the only town it can reach.
    expect(spy.x, 'and it went towards the town on its own land').toBeGreaterThan(6);
    expect(spy.x).toBeLessThan(24);
  });

  it('leaves a ring of pure water alone, and says so by not being stuck', () => {
    const { state, spy } = twoTowns();
    // Drown everything around the near town but the tile it stands on, so the
    // only town on our landmass cannot be stood beside either.
    for (const [dx, dy] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] as const) {
      state.terrain[idx(12 + dx, 12 + dy, state.width)] = 'deep';
    }
    const was = SPY.reachableWants;
    SPY.reachableWants = true;
    try {
      spy.moves = 1;
      runAiTurn(state, spy.owner);
    } finally {
      SPY.reachableWants = was;
    }
    expect(SPY_TRACE.turnStuck).toBe(0);
    expect(SPY_TRACE.turnNoTarget, 'nowhere worth going, which is the truth').toBe(1);
  });
});

describe('section 199: nothing reachable, so it watches our own ground', () => {
  /**
   * Our own town at one end, a rival town on an island at the other, and our
   * agent standing a long way from home. With `reachableWants` on, the rival
   * town is filtered out and the candidate list is empty -- which is the only
   * way `turnNoTarget` ever fires, since an unfiltered agent always has some
   * explored foreign town to chase.
   */
  function nothingReachable(): { state: GameState; spy: Unit; home: number } {
    const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
    state.terrain.fill('grass');
    state.units.length = 0;
    state.cities.length = 0;
    state.ruins = [];
    for (const p of state.players) {
      p.explored.fill(1);
      p.visible.fill(0);
    }
    const home = foundCity(state, spawnUnit(state, 0, 'peasant', 4, 12))!;
    foundCity(state, spawnUnit(state, 1, 'peasant', 34, 12))!;
    state.units.length = 0;
    for (let y = 0; y < state.height; y++) {
      for (let x = 24; x <= 26; x++) state.terrain[idx(x, y, state.width)] = 'deep';
    }
    // Far from home, so `watchOurOwnGround` has to walk rather than sweep
    // where it stands -- that is the difference the test can see.
    const spy = spawnUnit(state, 0, 'skulker', 20, 12);
    return { state, spy, home: home.id };
  }

  it('stands still with the lever off, which is what 198 left behind', () => {
    const { state, spy } = nothingReachable();
    const was = { reach: SPY.reachableWants, home: SPY.comesHome };
    SPY.reachableWants = true;
    SPY.comesHome = false;
    try {
      spy.moves = 1;
      runAiTurn(state, spy.owner);
    } finally {
      SPY.reachableWants = was.reach;
      SPY.comesHome = was.home;
    }
    expect(SPY_TRACE.turnNoTarget, 'nowhere it can walk to').toBe(1);
    expect(SPY_TRACE.noTargetWatched, 'and it did nothing with the turn').toBe(0);
    expect(spy.x, 'it did not move').toBe(20);
  });

  it('walks home with the lever on, on the turn it would have wasted', () => {
    const { state, spy } = nothingReachable();
    const was = { reach: SPY.reachableWants, home: SPY.comesHome };
    SPY.reachableWants = true;
    SPY.comesHome = true;
    try {
      for (let i = 0; i < 3; i++) {
        spy.moves = 1;
        runAiTurn(state, spy.owner);
      }
    } finally {
      SPY.reachableWants = was.reach;
      SPY.comesHome = was.home;
    }
    expect(SPY_TRACE.turnNoTarget, 'still nowhere abroad to go').toBe(3);
    expect(SPY_TRACE.noTargetWatched, 'and every one of them watched').toBe(3);
    // West is home at x=4; the island it cannot reach is east.
    expect(spy.x, 'it headed for our own town').toBeLessThan(20);
  });

  it('does nothing when there is somewhere to go, so it cannot mask a want', () => {
    // The 198 board: a town on our own landmass, reachable. The branch must
    // not fire at all -- if it did, `comesHome` would be an agent that stays
    // home rather than one that stops standing still.
    const { state, spy } = twoTowns();
    const was = { reach: SPY.reachableWants, home: SPY.comesHome };
    SPY.reachableWants = true;
    SPY.comesHome = true;
    try {
      for (let i = 0; i < 4; i++) {
        spy.moves = 1;
        runAiTurn(state, spy.owner);
      }
    } finally {
      SPY.reachableWants = was.reach;
      SPY.comesHome = was.home;
    }
    expect(SPY_TRACE.noTargetWatched, 'it had a town to chase').toBe(0);
    expect(SPY_TRACE.turnWalked, 'and it went there').toBeGreaterThan(0);
  });
});
