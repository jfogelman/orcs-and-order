// Section 224: a carrier that holds at the beach while its escort shells.
//
// Section 223 gave the warships a gun and three smokes said the one thing they
// never did with it was section 118's actual sentence -- soften a garrison the
// turn before a landing. The post-mortem blamed the warship's move economy. It
// was half the answer. The other half is here: a carrier arrives at its beach
// and unloads **in the same turn**, so there has never been a turn in which the
// landing site was both known and standing still, and a warship was being asked
// to intercept a target that was always one turn from gone.
//
// One lever. `escortHold` makes the boat wait, but only where waiting can buy
// something: a garrison it can see, and a warship of ours in range with shot in
// it.
//
// There was a second, `escortAim`, which brought back the branch section 223
// removed, for the one case that post-mortem did not cover -- a boat standing
// still. It failed a second time (`aimed` 1.7 and 1.0 a game, `hit` 0.0 and
// 0.3) because a warship inside escort range usually already has a shot and the
// branch above it returns first, and it is gone with its lever.
//
// `holdShelled` is set by the strike itself rather than inferred at the landing
// from whether anybody is still standing in the town. The first version did
// infer it, and could not tell our shell from a garrison that walked out.
//
// `holdChances` is counted on **every** arm, because the question that decides
// this is one the control can answer: does a landing ever arrive at a defended
// town with its own warship near enough to help?
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { NAVAL, NAVAL_TRACE, actShip } from '../src/ai/naval';
import { maxHp, unitType } from '../src/model/units';
import type { City, GameState, Unit } from '../src/model/types';
import type { NavalHelpers as Helpers } from '../src/ai/naval';

let state: GameState;
let spare = 0;

const helpers: Helpers = { odds: () => 1, siteScore: () => 100, caution: 0.5 };

/** Our shore at `x = 0..1`, open water from 2 to 8, their island at 9..11. */
function board(): City {
  state = createGame({ seed: 11, width: 40, height: 12 });
  state.units.length = 0;
  state.cities.length = 0;
  state.terrain.fill('water');
  for (let y = 0; y < state.height; y++) {
    for (const x of [0, 1, 9, 10, 11]) state.terrain[x + y * state.width] = 'grass';
  }
  spare = 0;
  const town = foundCity(state, spawnUnit(state, 1, 'peon', 9, 4))!;
  reveal();
  return town;
}

/** Founding recomputes the owner's visibility, so this is called after each. */
function reveal(): void {
  state.players[0].explored.fill(1);
  state.players[0].visible.fill(1);
}

function garrison(town: City): Unit {
  return spawnUnit(state, 1, 'footman', town.x, town.y);
}

function warship(x: number, y: number): Unit {
  return spawnUnit(state, 0, 'warboat', x, y);
}

/**
 * One of ours, loaded, standing **on** its landing beach with the voyage set.
 *
 * Set the way `actCarrier` sets it rather than by sailing a boat across for
 * several turns, so each test below is about one turn and says which.
 */
/**
 * Two of the three get ashore, on every board below.
 *
 * The beach at `x = 8` has exactly two free land tiles beside it -- the town
 * tile itself is never one -- so the third passenger stays aboard. That is
 * section 222's subject and not this one's; it is named here so the counts
 * below read as the rule and not as an accident.
 */
const BERTHS = 2;

function atTheBeach(town: City, settlers = false): Unit {
  const ship = spawnUnit(state, 0, 'raft', 8, town.y);
  for (let i = 0; i < unitType(ship.type).carries; i++) {
    const rider = spawnUnit(state, 0, settlers ? 'peon' : 'orc', spare % 2, spare++ % state.height);
    state.units.splice(state.units.indexOf(rider), 1);
    (ship.cargo ??= []).push(rider);
  }
  ship.voyage = { x: 8, y: town.y, tx: town.x, ty: town.y };
  ship.sailedWith = ship.cargo?.length;
  return ship;
}

beforeEach(() => {
  NAVAL.escortHold = 0;
  NAVAL.bombard = 1;
  NAVAL.sharedTarget = false;
  NAVAL.rendezvous = 0;
  NAVAL.beachRoom = 0;
  for (const k of [
    'holdChances',
    'holdStarts',
    'holdTurns',
    'holdGaveUp',
    'holdShells',
    'holdShelled',
    'holdCleared',
    'invasionLandings',
    // Section 223's counters too: they are module state and a shot taken in
    // one test is otherwise still on the books in the next.
    'shellShots',
    'shellAtTarget',
  ] as const) {
    NAVAL_TRACE[k] = 0;
  }
});

describe('what the control arm finds out without waiting a turn', () => {
  it('counts the landing that could have waited, and lands anyway', () => {
    const town = board();
    garrison(town);
    warship(6, 4);
    const boat = atTheBeach(town);

    actShip(state, boat, helpers);

    expect(NAVAL_TRACE.holdChances, 'a garrison in sight and an escort in range').toBe(1);
    expect(NAVAL_TRACE.holdStarts, 'and the lever is off').toBe(0);
    expect(NAVAL_TRACE.holdTurns).toBe(0);
    expect(boat.cargo ?? [], 'so they went ashore at once').toHaveLength(3 - BERTHS);
    expect(NAVAL_TRACE.invasionLandings).toBe(1);
  });

  it('counts no chance at an empty town, which a landing walks into', () => {
    const town = board();
    warship(6, 4);
    const boat = atTheBeach(town);
    actShip(state, boat, helpers);
    expect(NAVAL_TRACE.holdChances).toBe(0);
    expect(boat.cargo ?? []).toHaveLength(3 - BERTHS);
  });

  it('counts no chance with no warship of ours in range', () => {
    // The escort is the point. A boat waiting for help it has not got hands
    // the garrison two free turns and gets nothing for them.
    const town = board();
    garrison(town);
    warship(6, 4).x = 30;
    const boat = atTheBeach(town);
    actShip(state, boat, helpers);
    expect(NAVAL_TRACE.holdChances).toBe(0);
  });

  it('counts no chance when the escort has nothing left to fire', () => {
    const town = board();
    garrison(town);
    warship(6, 4).ammo = 0;
    const boat = atTheBeach(town);
    actShip(state, boat, helpers);
    expect(NAVAL_TRACE.holdChances).toBe(0);
  });

  it('counts no chance for a garrison we cannot see', () => {
    const town = board();
    garrison(town);
    warship(6, 4);
    state.players[0].visible.fill(0);
    const boat = atTheBeach(town);
    actShip(state, boat, helpers);
    expect(NAVAL_TRACE.holdChances).toBe(0);
  });
});

describe('holding at the beach', () => {
  it('waits, and keeps everybody aboard while it does', () => {
    NAVAL.escortHold = 2;
    const town = board();
    garrison(town);
    warship(6, 4);
    const boat = atTheBeach(town);

    actShip(state, boat, helpers);

    expect(NAVAL_TRACE.holdStarts).toBe(1);
    expect(NAVAL_TRACE.holdTurns).toBe(1);
    expect(boat.holdWait).toBe(1);
    expect(boat.cargo ?? [], 'nobody stepped off').toHaveLength(3);
    expect(NAVAL_TRACE.invasionLandings).toBe(0);
    expect(boat.x, 'and it is still at its beach').toBe(8);
  });

  it('counts one landing however many turns it holds', () => {
    NAVAL.escortHold = 2;
    const town = board();
    garrison(town);
    warship(6, 4);
    const boat = atTheBeach(town);

    actShip(state, boat, helpers);
    actShip(state, boat, helpers);

    expect(NAVAL_TRACE.holdStarts, 'one landing').toBe(1);
    expect(NAVAL_TRACE.holdTurns, 'two turns of it').toBe(2);
    expect(boat.cargo ?? []).toHaveLength(3);
  });

  it('gives up when the clock runs out, and lands into the garrison anyway', () => {
    // Bounded, exactly as section 221's rendezvous is bounded: a landing is
    // delayed, never cancelled. The column exists because a hold that always
    // ends this way is worse than not waiting.
    NAVAL.escortHold = 2;
    const town = board();
    garrison(town);
    warship(6, 4);
    const boat = atTheBeach(town);

    actShip(state, boat, helpers);
    actShip(state, boat, helpers);
    actShip(state, boat, helpers);

    expect(NAVAL_TRACE.holdTurns, 'it waited its two').toBe(2);
    expect(NAVAL_TRACE.holdGaveUp).toBe(1);
    expect(NAVAL_TRACE.holdShelled, 'and no shell of ours had landed on it').toBe(0);
    expect(boat.cargo ?? [], 'they went ashore regardless').toHaveLength(3 - BERTHS);
    expect(boat.holdWait, 'and the counter is cleared with the voyage').toBeUndefined();
  });

  it('lands the moment the garrison is gone, without waiting out the clock', () => {
    NAVAL.escortHold = 3;
    const town = board();
    const defender = garrison(town);
    warship(6, 4);
    const boat = atTheBeach(town);

    actShip(state, boat, helpers);
    expect(boat.cargo ?? []).toHaveLength(3);

    // The escort did its work between the two turns.
    state.units.splice(state.units.indexOf(defender), 1);
    actShip(state, boat, helpers);

    expect(NAVAL_TRACE.holdCleared, 'the reason to wait went away').toBe(1);
    expect(NAVAL_TRACE.holdGaveUp, 'and the clock never ran out').toBe(0);
    expect(boat.cargo ?? []).toHaveLength(3 - BERTHS);
    // And it is **not** counted as shelled. This is the whole point of the
    // second version of that column: the garrison went away, and nothing says
    // we are the reason.
    expect(NAVAL_TRACE.holdShelled, 'nobody claims this one').toBe(0);
  });

  it('never holds a boatload of settlers, who are going to empty ground', () => {
    NAVAL.escortHold = 2;
    const town = board();
    garrison(town);
    warship(6, 4);
    const boat = atTheBeach(town, true);

    actShip(state, boat, helpers);

    expect(NAVAL_TRACE.holdChances, 'not even counted as a chance').toBe(0);
    expect(NAVAL_TRACE.holdStarts).toBe(0);
  });
});

describe('crediting the wait only for what a shell of ours actually did', () => {
  it('counts the shell, the hold, and lands once the garrison is dead', () => {
    // The warship is already at reach, which is where section 223's three
    // smokes said every on-target shot comes from. The point here is the
    // bookkeeping: the hold is credited by the strike, not by the outcome.
    NAVAL.escortHold = 3;
    const town = board();
    const defender = garrison(town);
    const boat = atTheBeach(town);
    const ship = warship(7, 4);

    actShip(state, boat, helpers);
    expect(boat.holdWait, 'the boat is waiting').toBe(1);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.holdShells, 'our shell, on that tile, during that wait').toBe(1);
    expect(boat.holdHits).toBe(1);
    expect(defender.hp).toBeLessThan(maxHp(defender));
    // Not credited to the hold until the hold ends, because the column counts
    // holds and not shells. `holdShells` is the one that counts shells.
    expect(NAVAL_TRACE.holdShelled).toBe(0);

    ship.ammo = 0;
    actShip(state, boat, helpers);
    expect(NAVAL_TRACE.holdShelled, 'and now the wait is accounted for').toBe(1);
  });

  it('does not credit a shell fired at somebody else', () => {
    // The defect the old column had, from the other end: a garrison that is
    // hurt for reasons of its own is not this rule working.
    NAVAL.escortHold = 2;
    const town = board();
    garrison(town);
    const bystander = spawnUnit(state, 1, 'footman', 9, 8);
    bystander.hp = 1;
    const boat = atTheBeach(town);
    const ship = warship(7, 8);

    actShip(state, boat, helpers);
    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellShots, 'it did fire').toBe(1);
    expect(NAVAL_TRACE.holdShells, 'just not at the town anybody is waiting on').toBe(0);
    expect(boat.holdHits).toBeUndefined();
  });

  it('clears the shell count with the hold, so the next voyage starts at nil', () => {
    NAVAL.escortHold = 1;
    const town = board();
    garrison(town);
    const boat = atTheBeach(town);
    const ship = warship(7, 4);

    actShip(state, boat, helpers);
    actShip(state, ship, helpers);
    expect(boat.holdHits).toBe(1);

    actShip(state, boat, helpers);

    expect(boat.holdWait).toBeUndefined();
    expect(boat.holdHits).toBeUndefined();
  });
});

describe('with the lever off the navy is exactly what it was', () => {
  it('arrives and unloads in the same turn', () => {
    const town = board();
    garrison(town);
    warship(6, 4);
    const boat = atTheBeach(town);

    actShip(state, boat, helpers);

    expect(NAVAL_TRACE.holdStarts).toBe(0);
    expect(NAVAL_TRACE.holdTurns).toBe(0);
    expect(NAVAL_TRACE.holdShells).toBe(0);
    expect(boat.cargo ?? []).toHaveLength(3 - BERTHS);
    expect(boat.voyage, 'and the voyage carries on for the one left aboard').toBeTruthy();
  });
});
