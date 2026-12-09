// Section 201: which gate in `searchFrom` refuses.
//
// The shipped game runs 17,543 sweeps for 8 finds -- 0.046% each -- and
// section 199 showed that cannot be fixed from outside, by adding 1,961 more
// sweeps and catching nobody. A rate that low usually means the thing never
// reaches the roll, so before anybody touches `SPY.finds` there is a counter
// on every `continue` in that loop. These tests are what say each counter
// means what its name says: one board per gate, the gate's own counter at 1
// and every other at 0, and the partition holding in all six.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { SPY, SPY_TRACE, searchFrom } from '../src/sim/spying';
import { uncover, wearDisguise } from '../src/sim/disguise';
import { idx } from '../src/engine/grid';
import type { GameState, Unit } from '../src/model/types';

function withLevers<T>(over: Partial<typeof SPY>, body: () => T): T {
  const was = { ...SPY };
  Object.assign(SPY, over);
  try {
    return body();
  } finally {
    Object.assign(SPY, was);
  }
}

/** Our agent on open ground, with the whole map explored and lit for us. */
function board(): { state: GameState; spy: Unit } {
  const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  const spy = spawnUnit(state, 0, 'skulker', 10, 10);
  return { state, spy };
}

/** `gateCandidates` must equal the gates plus whatever was found. */
function partitions(found: number): void {
  const sum =
    SPY_TRACE.gateRange +
    SPY_TRACE.gateKnown +
    SPY_TRACE.gatePlain +
    SPY_TRACE.gateUnseen +
    SPY_TRACE.gateOdds +
    found;
  expect(sum, 'the gates must partition the candidates examined').toBe(SPY_TRACE.gateCandidates);
  // Section 203's two tier counters landed in the same loop, one line above
  // `gateOdds`, and the merge of the two sections makes them each other's
  // cross-check: every roll reached is priced by exactly one ladder, and is
  // then either lost to `gateOdds` or found. Asserted here because the two
  // sets of counters are maintained four lines apart and nothing else ties
  // them together.
  expect(
    SPY_TRACE.rollDressed + SPY_TRACE.rollHidden,
    'every roll reached is priced by one ladder, then lost or won',
  ).toBe(SPY_TRACE.gateOdds + found);
}

beforeEach(() => {
  for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
});

describe('section 201: which gate refuses', () => {
  it('charges a far-off agent to range, not to anything cleverer', () => {
    const { state, spy } = board();
    // A disguised agent that would pass every other gate, ten tiles away
    // against a sight of two.
    const them = spawnUnit(state, 1, 'skulker', 20, 10);
    wearDisguise(state, them, 0);
    searchFrom(state, spy);
    expect(SPY_TRACE.swept).toBe(1);
    expect(SPY_TRACE.gateCandidates).toBe(1);
    expect(SPY_TRACE.gateRange).toBe(1);
    expect(SPY_TRACE.gateKnown).toBe(0);
    expect(SPY_TRACE.gateOdds).toBe(0);
    expect(SPY_TRACE.found).toBe(0);
    partitions(0);
  });

  it('charges one we have already seen through to the known gate', () => {
    const { state, spy } = board();
    const them = spawnUnit(state, 1, 'skulker', 11, 10);
    wearDisguise(state, them, 0);
    uncover(them, 0);
    searchFrom(state, spy);
    expect(SPY_TRACE.gateKnown, 'the juniors got there first').toBe(1);
    expect(SPY_TRACE.gateRange, 'and it was in range, which is the point').toBe(0);
    expect(SPY_TRACE.found).toBe(0);
    partitions(0);
  });

  // This is the reordering's own test. With `uncoveredBy` asked before
  // distance -- the order before this section -- an already-seen unit on the
  // far side of the map was charged to the known gate, which is the gate 201
  // exists to suspect. Range must take it.
  it('charges a far-off one we have seen through to range, not to known', () => {
    const { state, spy } = board();
    const them = spawnUnit(state, 1, 'skulker', 30, 10);
    wearDisguise(state, them, 0);
    uncover(them, 0);
    searchFrom(state, spy);
    expect(SPY_TRACE.gateRange, 'distance is asked first').toBe(1);
    expect(SPY_TRACE.gateKnown, 'so the known gate is not blamed for it').toBe(0);
    partitions(0);
  });

  // A guard, and the record of a wrong turn. `combat.ts:777` uncovers both
  // sides of every fight, so I read that as meaning any soldier we had fought
  // carried `uncoveredBy` and was being charged to the already-seen-through
  // gate -- which would have inflated exactly the gate 199 nominated. It is
  // not so: `uncover` returns false unless the unit has a disguise or goes
  // unseen, so a plain unit can never be marked at all and the gate order is
  // innocent. This passes either way; it is here so the next person reading
  // those call sites does not make the same inference.
  it('cannot charge a plain soldier to known, because uncover refuses it', () => {
    const { state, spy } = board();
    const them = spawnUnit(state, 1, 'footman', 11, 10);
    uncover(them, 0);
    searchFrom(state, spy);
    expect(SPY_TRACE.gatePlain, 'there was nothing to see through').toBe(1);
    expect(SPY_TRACE.gateKnown, 'so the known gate is not blamed for it').toBe(0);
    partitions(0);
  });

  it('charges somebody in plain colours to the plain gate', () => {
    const { state, spy } = board();
    // No disguise, not the kind that goes unseen: there is nothing to see
    // through, and a sweep is not supposed to find it.
    spawnUnit(state, 1, 'footman', 11, 10);
    searchFrom(state, spy);
    expect(SPY_TRACE.gatePlain).toBe(1);
    expect(SPY_TRACE.gateUnseen).toBe(0);
    expect(SPY_TRACE.gateOdds).toBe(0);
    partitions(0);
  });

  it('charges a disguise standing in fog to the unseen gate', () => {
    const { state, spy } = board();
    const them = spawnUnit(state, 1, 'skulker', 11, 10);
    wearDisguise(state, them, 0);
    // In range and disguised, but we cannot see that tile: a disguise does
    // not make anybody visible through fog, which is 138's rule.
    state.players[0].visible[idx(11, 10, state.width)] = 0;
    searchFrom(state, spy);
    expect(SPY_TRACE.gateUnseen).toBe(1);
    expect(SPY_TRACE.gateOdds, 'it never reached the roll').toBe(0);
    expect(SPY_TRACE.found).toBe(0);
    partitions(0);
  });

  it('charges a lost roll to the odds gate, which is the only one finds moves', () => {
    const { state, spy } = board();
    const them = spawnUnit(state, 1, 'skulker', 11, 10);
    wearDisguise(state, them, 0);
    // Floor as well as the base, or the clamp holds it at 0.1 and the roll
    // stops being certain.
    withLevers({ finds: 0, findFloor: 0, findPerRank: 0 }, () => searchFrom(state, spy));
    expect(SPY_TRACE.gateOdds, 'it got all the way to the roll').toBe(1);
    expect(SPY_TRACE.gateUnseen).toBe(0);
    expect(SPY_TRACE.found).toBe(0);
    partitions(0);
  });

  it('finds one when every gate is open, so the partition is not a tautology', () => {
    const { state, spy } = board();
    const them = spawnUnit(state, 1, 'skulker', 11, 10);
    wearDisguise(state, them, 0);
    withLevers({ finds: 1, findCap: 1, findPerRank: 0 }, () => searchFrom(state, spy));
    expect(SPY_TRACE.found).toBe(1);
    expect(SPY_TRACE.gateOdds).toBe(0);
    expect(SPY_TRACE.gateCandidates).toBe(1);
    partitions(1);
  });

  it('counts a refused sweep apart from a sweep that found nothing', () => {
    const { state, spy } = board();
    spy.moves = 0;
    searchFrom(state, spy);
    expect(SPY_TRACE.sweepRefused, 'no move, so it never looked').toBe(1);
    expect(SPY_TRACE.swept, 'and it must not read as a sweep').toBe(0);
    expect(SPY_TRACE.gateCandidates).toBe(0);
  });
});
