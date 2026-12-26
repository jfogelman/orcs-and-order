// Section 221: carriers that arrive together.
//
// The third of the three pieces section 118 named for an invasion, and the
// last one standing. The first -- a better choice of destination -- was built
// and measured in section 220 and was null across 216 games. The second was
// `beachhead`, measured in 114 and *harmful*: troops held on the sand for a
// second boatload that mostly never came, and taking towns halved.
//
// This is the same idea moved one step earlier. Waiting on the beach is an
// army standing still in somebody else's country; waiting at sea is a boat
// going nowhere, which costs nothing, and it arrives *with* the second
// boatload rather than hoping for it.
//
// **The existence question comes first.** Both levers here are worth exactly
// nothing if an empire never has two loaded carriers at once, and no counter
// has ever asked. So `waveWithSibling` and `waveSplit` are counted on every
// arm including the control, and the tests below pin them there -- section 203
// shipped a lever that reached one agent in twenty, and section 210 one that
// reached and bought nothing. The dose has to be countable before an arm is
// paid for.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { NAVAL, NAVAL_TRACE, actShip } from '../src/ai/naval';
import { unitType } from '../src/model/units';
import type { City, GameState, Unit } from '../src/model/types';
import type { NavalHelpers as Helpers } from '../src/ai/naval';

let state: GameState;
let spare = 0;

/** What the land AI lends the sea AI. Nothing here depends on the numbers. */
const helpers: Helpers = { odds: () => 1, siteScore: () => 100, caution: 0.5 };

/**
 * Open water with two islands: ours on the left, theirs on the right.
 *
 * Their island carries two towns, one at each end, and it is **close** -- the
 * water gap is four tiles against a height of twelve. Distance in this game is
 * Chebyshev, so latitude only decides anything when it is the larger of the
 * two differences: with the island fifteen tiles off, two carriers at opposite
 * ends of the sea agree on both towns to the tile and never disagree about
 * anything. A board that cannot produce a split cannot test one.
 *
 * `x = 7` is the water column against their coast, so a landing beside either
 * town is a tile we can name. The boats start at `x = 2`, against our own
 * shore, and not nearer: a raft crosses a four-tile gap in one turn, so from
 * closer in it sets out and lands inside the same call and deletes the voyage
 * it was asked about. They also start within eight rows of each other, which
 * is `FLEET_RANGE` -- two boats further apart than that are two invasions.
 *
 * The map the generator made is thrown away: every unit and city it placed is
 * cleared before anything is spawned, because a stray settler standing on the
 * far island would silently occupy a landing tile and a landing with nowhere
 * to step is the one case these counters have to be able to miss.
 */
function board(): { north: City; south: City } {
  state = createGame({ seed: 11, width: 40, height: 12 });
  state.units.length = 0;
  state.cities.length = 0;
  state.terrain.fill('water');
  for (let y = 0; y < state.height; y++) {
    for (const x of [0, 1, 8, 9, 10]) state.terrain[x + y * state.width] = 'grass';
  }
  spare = 0;

  const north = foundCity(state, spawnUnit(state, 1, 'peon', 9, 1))!;
  const south = foundCity(state, spawnUnit(state, 1, 'peon', 9, 10))!;
  state.players[0].explored.fill(1);
  state.players[0].visible.fill(0);
  return { north, south };
}

/** One of our carriers, on the water, where we put it. */
function carrier(x: number, y: number): Unit {
  return spawnUnit(state, 0, 'raft', x, y);
}

/**
 * Soldiers aboard.
 *
 * This does to the state exactly what `board()` in `ships.ts` does -- out of
 * `state.units`, into `ship.cargo` -- without its adjacency rule, because a
 * land unit cannot stand on the water beside a boat in open sea and the rule
 * is not what is under test. Each one is spawned on its own home tile, since
 * one unit to a tile holds on land as everywhere else.
 */
function load(ship: Unit, n: number): void {
  for (let i = 0; i < n; i++) {
    const unit = spawnUnit(state, ship.owner, 'orc', spare % 2, spare++ % state.height);
    state.units.splice(state.units.indexOf(unit), 1);
    (ship.cargo ??= []).push(unit);
  }
}

/** A carrier loaded to the gunwales, which is what makes it ready to sail. */
function loaded(x: number, y: number): Unit {
  const ship = carrier(x, y);
  load(ship, unitType(ship.type).carries);
  return ship;
}

beforeEach(() => {
  NAVAL.sharedTarget = false;
  NAVAL.rendezvous = 0;
  NAVAL_TRACE.waveWithSibling = 0;
  NAVAL_TRACE.waveSplit = 0;
  NAVAL_TRACE.waveJoined = 0;
  NAVAL_TRACE.invasionLandings = 0;
  NAVAL_TRACE.invasionLanded = 0;
  NAVAL_TRACE.invasionLandedBeside = 0;
  NAVAL_TRACE.rendezvousWaits = 0;
  NAVAL_TRACE.rendezvousGaveUp = 0;
  NAVAL_TRACE.invasionDepartures = 0;
  NAVAL_TRACE.invasionDepartSoldiers = 0;
  NAVAL_TRACE.invasionDepartTimeout = 0;
  NAVAL_TRACE.invasionBerths = 0;
  NAVAL_TRACE.invasionStuck = 0;
});

describe('whether an invasion is ever a fleet', () => {
  it('counts a sibling already bound somewhere, on the control arm', () => {
    const { north } = board();
    const mate = loaded(2, 2);
    mate.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    const ship = loaded(2, 9);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.waveWithSibling, 'both levers are off and it still counts').toBe(1);
  });

  it('counts the two boats going to different towns as a split', () => {
    const { north, south } = board();
    const mate = loaded(2, 2);
    mate.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    const ship = loaded(2, 9);

    actShip(state, ship, helpers);

    // The low boat picks the low town on distance alone, which is the defect:
    // three soldiers at each of two towns rather than six at one.
    expect(ship.voyage?.ty).toBe(south.y);
    expect(NAVAL_TRACE.waveSplit).toBe(1);
    expect(NAVAL_TRACE.waveJoined, 'counted, not fixed').toBe(0);
  });

  it('does not call it a split when both were going to the same town', () => {
    const { south } = board();
    const mate = loaded(2, 9);
    mate.voyage = { x: 7, y: 10, tx: south.x, ty: south.y };
    const ship = loaded(2, 10);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.waveWithSibling).toBe(1);
    expect(NAVAL_TRACE.waveSplit).toBe(0);
  });

  it('counts nothing when there is no second boat', () => {
    board();
    const ship = loaded(2, 9);

    actShip(state, ship, helpers);

    expect(ship.voyage, 'it still sails').toBeTruthy();
    expect(NAVAL_TRACE.waveWithSibling).toBe(0);
    expect(NAVAL_TRACE.waveSplit).toBe(0);
  });
});

describe('joining the sibling instead', () => {
  it('adopts the whole voyage, beach included', () => {
    const { north, south } = board();
    const mate = loaded(2, 2);
    mate.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    const ship = loaded(2, 9);
    NAVAL.sharedTarget = true;

    actShip(state, ship, helpers);

    // The same beach, not merely the same town: one tile is what a rendezvous
    // has to be able to wait at.
    expect(ship.voyage).toEqual(mate.voyage);
    expect(ship.voyage?.ty).toBe(north.y);
    expect(ship.voyage?.ty).not.toBe(south.y);
    expect(NAVAL_TRACE.waveJoined).toBe(1);
  });

  it('leaves a boat that already agreed alone', () => {
    const { south } = board();
    const mate = loaded(2, 9);
    mate.voyage = { x: 7, y: 10, tx: south.x, ty: south.y };
    const ship = loaded(2, 10);
    NAVAL.sharedTarget = true;

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.waveJoined, 'nothing to join: it was already going there').toBe(0);
    expect(ship.voyage?.ty).toBe(south.y);
  });

  it('does not follow a boat carrying settlers', () => {
    const { north, south } = board();
    const mate = carrier(2, 2);
    const settler = spawnUnit(state, 0, 'peon', 0, 0);
    state.units.splice(state.units.indexOf(settler), 1);
    mate.cargo = [settler];
    mate.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    const ship = loaded(2, 9);
    NAVAL.sharedTarget = true;

    actShip(state, ship, helpers);

    // A settler's boat is going somewhere to build, not to fight. Following it
    // would send three soldiers to an empty beach.
    expect(NAVAL_TRACE.waveWithSibling).toBe(0);
    expect(ship.voyage?.ty).toBe(south.y);
  });
});

describe('waiting at the beach', () => {
  /** A boat at its landing, and a loaded mate bound for the same one. */
  function atTheBeach(mateX: number, mateY: number): { ship: Unit; mate: Unit } {
    const { north } = board();
    const ship = loaded(7, 1);
    ship.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    const mate = loaded(mateX, mateY);
    mate.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    return { ship, mate };
  }

  it('holds for a mate still at sea', () => {
    const { ship } = atTheBeach(3, 1);
    NAVAL.rendezvous = 3;

    actShip(state, ship, helpers);

    expect(ship.cargo?.length, 'nobody ashore yet').toBe(3);
    expect(ship.rendezvousWait).toBe(1);
    expect(NAVAL_TRACE.rendezvousWaits).toBe(1);
    expect(NAVAL_TRACE.invasionLandings).toBe(0);
  });

  it('lands at once with the lever off, which is the old game', () => {
    const { ship } = atTheBeach(3, 1);
    NAVAL.rendezvous = 0;

    actShip(state, ship, helpers);

    expect(ship.cargo?.length ?? 0).toBe(0);
    expect(NAVAL_TRACE.rendezvousWaits).toBe(0);
    expect(NAVAL_TRACE.invasionLandings).toBe(1);
    expect(NAVAL_TRACE.invasionLanded, 'three soldiers, one boat').toBe(3);
  });

  it('goes in alone once the allowance runs out', () => {
    const { ship } = atTheBeach(3, 1);
    NAVAL.rendezvous = 3;
    ship.rendezvousWait = 3;

    actShip(state, ship, helpers);

    expect(ship.cargo?.length ?? 0).toBe(0);
    expect(NAVAL_TRACE.rendezvousGaveUp).toBe(1);
    expect(NAVAL_TRACE.rendezvousWaits, 'this turn added no wait').toBe(0);
    expect(NAVAL_TRACE.invasionLandings).toBe(1);
  });

  it('does not wait for a mate that has already pulled alongside', () => {
    const { ship } = atTheBeach(7, 2);
    NAVAL.rendezvous = 3;

    actShip(state, ship, helpers);

    // One water tile holds one boat, so alongside is as close as a second
    // carrier can get. Treating that as "still on its way" would make the
    // first boat wait out the whole allowance every single time.
    expect(ship.cargo?.length ?? 0).toBe(0);
    expect(NAVAL_TRACE.rendezvousWaits).toBe(0);
    expect(NAVAL_TRACE.invasionLandedBeside, 'it landed in company').toBe(1);
  });

  it('lets the second boat unload from alongside', () => {
    const { ship, mate } = atTheBeach(7, 2);
    NAVAL.rendezvous = 3;

    // The first boat holds the beach tile itself; the second can never stand
    // there. Before this section it steered for an occupied tile, failed to
    // arrive, and eventually threw its voyage away.
    actShip(state, mate, helpers);

    expect(mate.cargo?.length ?? 0, 'ashore from one tile over').toBe(0);
    expect(ship.cargo?.length, 'the one on the beach has not moved').toBe(3);
    expect(NAVAL_TRACE.invasionLandings).toBe(1);
  });

  it('keeps the second boat at sea when the lever is off', () => {
    const { mate } = atTheBeach(7, 2);
    NAVAL.rendezvous = 0;

    actShip(state, mate, helpers);

    // The old behaviour, pinned so the alongside rule cannot be mistaken for
    // something that was always true.
    expect(mate.cargo?.length).toBe(3);
    expect(NAVAL_TRACE.invasionLandings).toBe(0);
  });

  it('counts a lone landing as lone', () => {
    const { ship, mate } = atTheBeach(3, 1);
    state.units.splice(state.units.indexOf(mate), 1);
    NAVAL.rendezvous = 3;

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.invasionLandings).toBe(1);
    expect(NAVAL_TRACE.invasionLandedBeside).toBe(0);
    expect(NAVAL_TRACE.rendezvousWaits, 'nobody to wait for').toBe(0);
  });
});

describe('why a boatload is what it is', () => {
  it('counts a full boat setting out as three seats, no clock', () => {
    board();
    const ship = loaded(2, 9);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.invasionDepartures).toBe(1);
    expect(NAVAL_TRACE.invasionDepartSoldiers).toBe(3);
    expect(NAVAL_TRACE.invasionDepartTimeout, 'it was full, not late').toBe(0);
    expect(ship.sailedWith).toBe(3);
  });

  it('counts a part-loaded boat that sailed on the clock', () => {
    board();
    const ship = carrier(2, 9);
    load(ship, 1);
    // `invasionWait` turns of waiting for a second soldier who never came. The
    // readiness test lets it go, and this is the case that makes a landing
    // party smaller than a boat.
    ship.voyageWait = NAVAL.invasionWait;

    actShip(state, ship, helpers);

    expect(ship.voyage, 'it sailed').toBeTruthy();
    expect(NAVAL_TRACE.invasionDepartures).toBe(1);
    expect(NAVAL_TRACE.invasionDepartSoldiers, 'one of three seats').toBe(1);
    expect(NAVAL_TRACE.invasionDepartTimeout).toBe(1);
  });

  it('holds a part-loaded boat that still has time', () => {
    board();
    const ship = carrier(2, 9);
    load(ship, 1);

    actShip(state, ship, helpers);

    expect(ship.voyage).toBeFalsy();
    expect(NAVAL_TRACE.invasionDepartures, 'nothing has set out').toBe(0);
  });

  it('counts one departure however often the route fails', () => {
    board();
    const ship = loaded(2, 9);

    actShip(state, ship, helpers);
    // What `actCarrier` itself does to a voyage it cannot path to. Without
    // `sailedWith` the next call would count a second boatload setting out,
    // which is exactly how `invasionPicks` came to be twice the landings and
    // useless as a denominator.
    delete ship.voyage;
    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.invasionDepartures).toBe(1);
    expect(NAVAL_TRACE.invasionDepartSoldiers).toBe(3);
  });

  it('reports the beach it found and who it could not put down', () => {
    const { north } = board();
    const ship = loaded(7, 1);
    // Planted rather than sailed, so `sailedWith` is set by hand to what a
    // real departure would have left on it.
    ship.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    ship.sailedWith = 3;
    // Two of the three tiles beside the beach are taken, so a full boat can
    // only land one and the other two ride on. This is the other candidate for
    // a party of 1.65, and the counters have to be able to tell it apart.
    spawnUnit(state, 1, 'goblin', 8, 0);
    spawnUnit(state, 1, 'goblin', 8, 2);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.invasionBerths, 'one tile to step onto').toBe(1);
    expect(NAVAL_TRACE.invasionLanded).toBe(1);
    expect(NAVAL_TRACE.invasionStuck, 'two still aboard').toBe(2);
    expect(ship.cargo?.length).toBe(2);
    expect(ship.voyage, 'the voyage is not over: the other two land next turn').toBeTruthy();
    expect(ship.sailedWith, 'and it is still the same boatload').toBe(3);
  });

  it('forgets the boatload once the hold is empty', () => {
    const { north } = board();
    const ship = loaded(7, 1);
    ship.voyage = { x: 7, y: 1, tx: north.x, ty: north.y };
    ship.sailedWith = 3;

    actShip(state, ship, helpers);

    expect(ship.cargo?.length ?? 0).toBe(0);
    expect(ship.voyage).toBeUndefined();
    expect(NAVAL_TRACE.invasionStuck).toBe(0);
    expect(NAVAL_TRACE.invasionBerths, 'three free tiles beside the beach').toBe(3);
    expect(ship.sailedWith).toBeUndefined();
  });
});
