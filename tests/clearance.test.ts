// Section 192: the clearance check that cannot see a Hive town.
//
// `arrivalSpot` wants ground `HIVEKIN.clearOf` tiles from everybody, falling
// back to 7 and then 4. The distance it measures comes from
// `awayFromEveryone`, which has skipped `hivekin` since section 125 — when
// this code placed the Hive and nobody else, and the line meant "do not
// measure my distance from myself". Section 160 made every latecomer arrive
// through it, and the skip came along.
//
// The thing worth testing is the *consequence*, not the flag: with the skip in
// place, a latecomer is placed next to a Hive town it should have been kept
// away from — and with the lever on, it is not.
import { describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { HIVEKIN, arrivalSpot } from '../src/sim/hivekin';
import type { GameState } from '../src/model/types';

/** A map that is empty except for one side's towns, so the choice is forced. */
function board(owner: number): GameState {
  const state = createGame({ seed: 11, width: 24, height: 16, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  // A line of towns down the middle, so every spot on the map is within the
  // clearance of one of them and the rule has to measure rather than wander.
  for (let y = 2; y < state.height - 2; y += 3) {
    foundCity(state, spawnUnit(state, owner, 'peon', 12, y));
  }
  state.units.length = 0;
  return state;
}

const away = (state: GameState, at: { x: number; y: number }) =>
  Math.min(
    ...state.cities.map((c) => Math.max(Math.abs(c.x - at.x), Math.abs(c.y - at.y))),
  );

function withLever<T>(on: boolean, body: () => T): T {
  const was = HIVEKIN.clearOfCountsHive;
  HIVEKIN.clearOfCountsHive = on;
  try {
    return body();
  } finally {
    HIVEKIN.clearOfCountsHive = was;
  }
}

describe('the clearance a latecomer is placed at', () => {
  it('keeps away from an ordinary empire’s towns', () => {
    // The Horde is player 0 in the default roster, and nothing skips it.
    const state = board(0);
    const spot = withLever(false, () => arrivalSpot(state))!;
    expect(spot).not.toBeNull();
    expect(away(state, spot)).toBeGreaterThanOrEqual(HIVEKIN.clearOf - 6);
  });

  it('walks straight past a Hive town as shipped', () => {
    const state = board(0);
    // Make those towns the Hive's, changing nothing else about the board.
    // The Hive is a latecomer, so it is not in the roster at turn one: the
    // side that owns the towns has its faction changed instead, which is
    // exactly the field `awayFromEveryone` branches on.
    state.players[0].faction = 'hivekin';

    const blind = withLever(false, () => arrivalSpot(state))!;
    const seeing = withLever(true, () => arrivalSpot(state))!;

    // The rule that cannot see them puts the arrival nearer than the one that
    // can. This is the whole of section 192 in one assertion.
    expect(away(state, blind)).toBeLessThan(away(state, seeing));
  });

  it('gives the same answer either way when no Hive town exists', () => {
    const state = board(0);
    const blind = withLever(false, () => arrivalSpot(state));
    const seeing = withLever(true, () => arrivalSpot(state));
    expect(blind).toEqual(seeing);
  });
});
