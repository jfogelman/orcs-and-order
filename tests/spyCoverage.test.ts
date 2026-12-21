// Section 210: reports and coverage are two different numbers.
//
// 209's census put ten turns of walking behind every town read, on four arms
// and both seed sets, and the pair that prices that walk is `SPY.travelWeight`
// and `SPY.remembers`. Raising `travelWeight` makes a near town win the sort --
// which is the point -- and the failure mode is an agent that re-reads the two
// towns next door for the rest of the game. `SPY_TRACE.read` scores that as a
// success. Nothing in the harness could tell the two apart, so this is the
// column before the arm, and these are the tests that say the column is real.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import {
  SPY,
  SPY_COVERAGE,
  SPY_TRACE,
  readCity,
  readsBy,
  resetSpyCoverage,
  townsCovered,
} from '../src/sim/spying';
import type { City, GameState, Unit } from '../src/model/types';

/** Two rival towns and one agent of ours, all on open grass. */
function board(): { state: GameState; spy: Unit; a: City; b: City } {
  const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(0);
  }
  const a = foundCity(state, spawnUnit(state, 1, 'peasant', 12, 12))!;
  const b = foundCity(state, spawnUnit(state, 1, 'peasant', 20, 12))!;
  state.units.length = 0;
  const spy = spawnUnit(state, 0, 'skulker', 11, 12);
  spy.rank = 3;
  return { state, spy, a, b };
}

/** Read until it lands, since the read itself is a roll. */
function readUntilDone(state: GameState, spy: Unit, city: City): void {
  for (let i = 0; i < 60; i++) {
    const before = SPY_TRACE.read;
    spy.moves = 1;
    spy.x = city.x - 1;
    spy.y = city.y;
    readCity(state, spy, city);
    if (SPY_TRACE.read > before) return;
  }
  throw new Error('the read never succeeded, so the test proves nothing');
}

beforeEach(() => {
  for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
  resetSpyCoverage();
});

describe('coverage, as against volume', () => {
  it('counts a town once however often it is read', () => {
    const { state, spy, a } = board();
    readUntilDone(state, spy, a);
    readUntilDone(state, spy, a);
    readUntilDone(state, spy, a);
    expect(townsCovered(0), 'one town, whatever the reports say').toBe(1);
    expect(readsBy(0), 'and three reports off it').toBe(3);
    expect(SPY_TRACE.read, 'which is what the old counter saw, and all it saw').toBe(3);
  });

  it('counts two towns as two, with the same number of reports', () => {
    const { state, spy, a, b } = board();
    readUntilDone(state, spy, a);
    readUntilDone(state, spy, b);
    readUntilDone(state, spy, a);
    // **The pair of tests is the point.** Three reports either way, and the
    // old counter cannot tell this board from the one above. Coverage can.
    expect(SPY_TRACE.read, 'same volume as the test above').toBe(3);
    expect(townsCovered(0), 'but twice the map').toBe(2);
    expect(readsBy(0)).toBe(3);
  });

  it('keeps each side own, so a ratio is never mixed across them', () => {
    const { state, spy, a, b } = board();
    const theirs = spawnUnit(state, 1, 'skulker', 1, 1);
    theirs.rank = 3;
    const ours = foundCity(state, spawnUnit(state, 0, 'peon', 30, 12))!;
    readUntilDone(state, spy, a);
    readUntilDone(state, spy, b);
    readUntilDone(state, theirs, ours);
    expect(townsCovered(0), 'ours').toBe(2);
    expect(townsCovered(1), 'theirs').toBe(1);
    expect(readsBy(0)).toBe(2);
    expect(readsBy(1)).toBe(1);
    // `SPY_TRACE.read` is every side at once, which is why dividing it by one
    // side's coverage would be a ratio over two different populations.
    expect(SPY_TRACE.read, 'the old counter pools them').toBe(3);
  });

  it('does not count a read that failed', () => {
    const { state, a } = board();
    // A rank-0 agent against a town, rolled until something is recorded: a
    // miss must leave coverage alone, because a failed read teaches the reader
    // nothing about that town.
    const green = spawnUnit(state, 0, 'skulker', a.x - 1, a.y);
    let misses = 0;
    for (let i = 0; i < 200 && misses === 0; i++) {
      green.moves = 1;
      green.x = a.x - 1;
      green.y = a.y;
      const before = SPY_TRACE.read;
      readCity(state, green, a);
      if (SPY_TRACE.read === before && SPY_TRACE.attempts > 0) misses++;
      if (SPY_TRACE.read > before) {
        // It succeeded; wipe and try again for a miss.
        resetSpyCoverage();
        for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
      }
    }
    expect(misses, 'a miss was actually produced').toBeGreaterThan(0);
    expect(townsCovered(0), 'and it covered nothing').toBe(0);
  });

  it('is emptied between games, since it is a record and not a number', () => {
    const { state, spy, a } = board();
    readUntilDone(state, spy, a);
    expect(Object.keys(SPY_COVERAGE).length).toBeGreaterThan(0);
    resetSpyCoverage();
    expect(Object.keys(SPY_COVERAGE).length, 'the generic zeroing cannot reach a Record').toBe(0);
    expect(townsCovered(0)).toBe(0);
  });

  it('is pinned by the control settings, both halves of the pair', async () => {
    // Section 210 pinned `travelWeight` and `remembers` in `control()` because
    // neither was, and an arm that moved one left it moved for every arm after
    // it in the same run. This is the assertion that says the pin is there.
    const { control } = await import('../tools/control');
    SPY.travelWeight = 99;
    SPY.remembers = 99;
    control();
    expect(SPY.travelWeight, 'what a tile of walking costs').toBe(1.5);
    expect(SPY.remembers, 'how long a report is believed').toBe(12);
  });
});
