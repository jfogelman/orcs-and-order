import { afterEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { unitType } from '../src/model/units';
import { foundCity } from '../src/sim/city';
import { nearestEnemyTarget } from '../src/ai/ai';
import { destroyUnit, resolveCombat } from '../src/sim/combat';
import { SPY, searchFrom } from '../src/sim/spying';
import { uncover, wearDisguise } from '../src/sim/disguise';
import { DETECT, DETECT_TRACE, recordsFor, resetDetection } from '../src/sim/detection';
import type { GameState, Unit } from '../src/model/types';

/**
 * Section 204: the four hooks, and the arithmetic behind the question.
 *
 * `tests/detection.test.ts` tests the trace module on its own. This tests that
 * the simulation reports into it -- four call sites that are each one line
 * behind a boolean, which is exactly the shape of a counter that reads zero
 * because it was never wired rather than because the thing never happens. See
 * `check it exists before fixing it`.
 *
 * The last three tests are not instrument tests at all. They pin the
 * arithmetic that section 203's null made worth knowing: an uncovered agent is
 * offered to the target search at `weight` **1.6** with `hardness` **0**,
 * against a town nobody can see at `1 x (1 + 0.5 x 0.6)` = **1.3**. So the
 * agent wins only while it is nearer than **13/16 = 81.25%** of that town's
 * distance. That is a fact about the code rather than a measurement, so it
 * belongs somewhere that fails when a constant is retuned, not in a probe
 * report that goes quietly stale.
 */

/** Side 0 is the Horde, side 1 the Kingdom, so their agents differ. */
const AGENT = ['skulker', 'factor'];

function board(width = 60): { state: GameState; soldier: Unit } {
  const state = createGame({ seed: 23, width, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    // Explored everywhere, so `consider` never refuses a tile for not being
    // known; visible nowhere, so a town is the "no idea, assume middling"
    // case at hardness 0.5. Each test lights the tiles it needs.
    p.explored.fill(1);
    p.visible.fill(0);
  }
  const soldier = spawnUnit(state, 0, 'orc', 0, 12);
  return { state, soldier };
}

function lit(state: GameState): { state: GameState } {
  for (const p of state.players) p.visible.fill(1);
  return { state };
}

describe('the hooks report into the trace (section 204)', () => {
  afterEach(() => {
    DETECT.watching = false;
    resetDetection();
  });

  /** A searcher of side 0 and a disguised agent of side 1, in plain sight. */
  function searchable(): { state: GameState; searcher: Unit; spy: Unit } {
    const { state } = board(30);
    lit(state);
    const searcher = spawnUnit(state, 0, AGENT[0], 10, 10);
    const spy = spawnUnit(state, 1, AGENT[1], 11, 10);
    expect(wearDisguise(state, spy, 0), 'the agent could not put a disguise on').toBe(true);
    return { state, searcher, spy };
  }

  /** Search with the roll rigged to succeed, so this is not a test of odds. */
  function findIt(state: GameState, searcher: Unit): void {
    // `canSearch` refuses a unit with no movement left, and a freshly spawned
    // one has none until its side's turn comes round.
    searcher.moves = unitType(searcher.type).move;
    // `findOdds` clamps to `findCap`, which ships at 0.85 -- so pinning
    // `finds` alone still leaves a roll that misses one time in seven, and a
    // test of the wiring would fail at random. The cap goes up with it.
    const was = { finds: SPY.finds, cap: SPY.findCap, floor: SPY.findFloor };
    SPY.finds = 1;
    SPY.findCap = 1;
    SPY.findFloor = 1;
    try {
      searchFrom(state, searcher);
    } finally {
      SPY.finds = was.finds;
      SPY.findCap = was.cap;
      SPY.findFloor = was.floor;
    }
  }

  it('records a find made by searching, with the tier that priced it', () => {
    const { state, searcher, spy } = searchable();
    resetDetection();
    DETECT.watching = true;
    findIt(state, searcher);

    expect(DETECT_TRACE.records, 'the find was not reported').toHaveLength(1);
    const record = DETECT_TRACE.records[0];
    expect(record.unit).toBe(spy.id);
    expect(record.viewer, 'the record is about the side that searched').toBe(0);
    expect(record.owner).toBe(1);
    expect(record.tier).toBe('dressed');
    expect(record.foundAt).toBe(state.turn);
  });

  it('records nothing when nobody is watching, which is the sweep and the suite', () => {
    const { state, searcher } = searchable();
    resetDetection();
    DETECT.watching = false;
    findIt(state, searcher);
    expect(DETECT_TRACE.records).toHaveLength(0);
  });

  it('records a spy death, by the cause destroyUnit was given', () => {
    const { state } = board();
    const spy = spawnUnit(state, 1, AGENT[1], 5, 12);
    resetDetection();
    DETECT.watching = true;
    // Registered the way the probe's watcher registers it. An agent the
    // watcher never saw is not in the denominator and must not be in the
    // causes either, or the two halves of section 203's open question are
    // counted over different populations.
    DETECT_TRACE.seen.set(spy.id, { owner: spy.owner, bornAt: 1 });
    destroyUnit(state, spy, 'tested');
    expect(DETECT_TRACE.departures).toEqual({ tested: 1 });
  });

  it('does not record the death of a unit that is not a spy', () => {
    const { state, soldier } = board();
    resetDetection();
    DETECT.watching = true;
    DETECT_TRACE.seen.set(soldier.id, { owner: 0, bornAt: 1 });
    destroyUnit(state, soldier, 'tested');
    expect(DETECT_TRACE.departures).toEqual({});
  });

  it('attributes an attack to the finder, and dates it', () => {
    const { state, searcher, spy } = searchable();
    const soldier = spawnUnit(state, 0, 'orc', 12, 10);
    resetDetection();
    DETECT.watching = true;
    DETECT_TRACE.seen.set(spy.id, { owner: spy.owner, bornAt: 1 });
    findIt(state, searcher);
    expect(recordsFor(spy.id), 'the find itself was not recorded').toHaveLength(1);

    state.turn += 7;
    resolveCombat(state, soldier, spy);
    const record = recordsFor(spy.id)![0];
    expect(record.attackedAt).toBe(state.turn);
    expect(record.attackedByViewerAt, 'and side 0 is the side that found it').toBe(state.turn);
  });

  it('leaves an agent alone that no search has found', () => {
    // The combat hook writes only onto agents a search had already seen
    // through, so an ordinary fight with an undetected spy records nothing.
    const { state, spy } = searchable();
    const soldier = spawnUnit(state, 0, 'orc', 12, 10);
    resetDetection();
    DETECT.watching = true;
    DETECT_TRACE.seen.set(spy.id, { owner: spy.owner, bornAt: 1 });
    resolveCombat(state, soldier, spy);
    expect(DETECT_TRACE.records).toHaveLength(0);
  });
});

describe('what the target search does with an uncovered agent (section 204)', () => {
  afterEach(() => {
    DETECT.watching = false;
    resetDetection();
  });

  /**
   * A soldier of side 0 at x = 0, a town of side 1 at x = D that nobody can
   * see, and side 1's agent at x = d, disguised, which side 0 has or has not
   * seen through. Both belong to side 1, so `grudge` cancels and the only
   * thing left in the comparison is the weighting.
   */
  function race(d: number, D: number, uncovered: boolean) {
    const { state, soldier } = board();
    const town = foundCity(state, spawnUnit(state, 1, 'peasant', D, 12))!;
    const spy = spawnUnit(state, 1, AGENT[1], d, 12);
    expect(wearDisguise(state, spy, 0)).toBe(true);
    // Lit, because a disguise does not make somebody visible through fog and
    // `nearestEnemyTarget` asks `seenBy` before it considers a unit at all.
    state.players[0].visible[12 * state.width + d] = 1;
    if (uncovered) uncover(spy, 0);
    resetDetection();
    DETECT.watching = true;
    DETECT_TRACE.seen.set(spy.id, { owner: spy.owner, bornAt: 1 });
    const target = nearestEnemyTarget(state, 0, soldier);
    return { target, town, spy };
  }

  it('does not consider an agent it still believes is one of its own', () => {
    // The disguise working as designed, and the baseline for the two below:
    // four tiles away against a town at twenty, and the town still wins.
    const { target, town } = race(4, 20, false);
    expect(target).toEqual({ x: town.x, y: town.y });
  });

  it('marches at an uncovered agent nearer than 81% of the town', () => {
    // 1.6 x 16 = 25.6 against 1.3 x 20 = 26.
    const { target, spy } = race(16, 20, true);
    expect(target, 'the agent should have won this race').toEqual({ x: spy.x, y: spy.y });
  });

  it('and ignores one a shade further off, because a unit is weighed at 1.6', () => {
    // 1.6 x 17 = 27.2 against 1.3 x 20 = 26. Seventeen tiles from the soldier
    // and the town twenty, and the town still wins. Whether real games put
    // agents inside that 81% is exactly what the probe is for.
    const { target, town } = race(17, 20, true);
    expect(target).toEqual({ x: town.x, y: town.y });
  });
});
