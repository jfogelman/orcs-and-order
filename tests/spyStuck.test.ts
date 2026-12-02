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
import { SPY_TRACE, resetSpyWants } from '../src/sim/spying';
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
