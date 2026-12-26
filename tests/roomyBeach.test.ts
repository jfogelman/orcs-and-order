// Section 222: the beach, and whether there was ever a better one.
//
// Section 221 decomposed a landing party of 1.65 soldiers and found the
// binding step at the shore: 1.99 free tiles against 2.49 aboard, so two get
// off and the third has nowhere to stand. The beach is chosen at `coastOf`,
// which sorts the island's whole coast by distance to the town and stops
// caring. Nothing asks how many free tiles a candidate touches.
//
// **That is a hypothesis about the shape of maps, not a bug**, and it is cheap
// to be wrong about it. A coast can be uniformly cramped, in which case there
// is nothing to choose between and no lever here can reach anything. So the
// counters come first and run on every arm, the way 221's did: `beachPicks`,
// the room at the beach actually taken, and the best room on offer. The gap
// between the last two is the whole section.
//
// The lever is a floor and not a score, on Jeremy's call: a beach scored on
// room against distance lands the wave a long walk from the town, and soldiers
// walking in one at a time are 221's piecemeal attack moved inland where no
// counter is watching.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { NAVAL, NAVAL_TRACE, actShip } from '../src/ai/naval';
import { unitType } from '../src/model/units';
import type { City, GameState, Unit } from '../src/model/types';
import type { NavalHelpers as Helpers } from '../src/ai/naval';

let state: GameState;
let spare = 0;

const helpers: Helpers = { odds: () => 1, siteScore: () => 100, caution: 0.5 };

/**
 * Open water, our shore on the left at `x = 0..1`, their island on the right.
 *
 * The island's columns and the town's tile are the arguments, because the
 * three boards below differ in nothing else and the whole point is what shape
 * does to the choice. The water gap is `x = 2..8`, six steps, which is wider
 * than a raft moves: from nearer in the boat sets out and lands inside the
 * same call, and then there is no voyage left to ask about.
 *
 * Everything the generator placed is cleared first. A stray unit standing on
 * the far shore would quietly occupy a landing tile, and a tile with somebody
 * on it is exactly what these counters are meant to notice.
 */
function board(cols: number[], townX: number, townY: number): City {
  state = createGame({ seed: 11, width: 40, height: 12 });
  state.units.length = 0;
  state.cities.length = 0;
  state.terrain.fill('water');
  for (let y = 0; y < state.height; y++) {
    for (const x of [0, 1, ...cols]) state.terrain[x + y * state.width] = 'grass';
  }
  spare = 0;
  const town = foundCity(state, spawnUnit(state, 1, 'peon', townX, townY))!;
  state.players[0].explored.fill(1);
  state.players[0].visible.fill(0);
  return town;
}

/**
 * A three-wide island with the town **on its west shore** at (9, 4).
 *
 * The town's own tile is somebody else's and never a landing, so the three
 * beaches level with it offer two free tiles each while the ones a little
 * north or south offer three. That is the gap the section is about, and it is
 * the ordinary shape of an assault: the nearest beach to a coastal town is
 * cramped *because* the town is on it.
 *
 * Window of six, nearest first: (8,3) (8,4) (8,5) at two tiles of room, then
 * (8,2) (8,6) (8,1) at three.
 */
function coastalTown(): City {
  return board([9, 10, 11], 9, 4);
}

/**
 * The same island with the town one step inland at (10, 4).
 *
 * Now no beach touches it, every candidate offers three, and there is nothing
 * to choose between them. This is the board on which the section ends.
 */
function inlandTown(): City {
  return board([9, 10, 11], 10, 4);
}

/**
 * A two-tile islet at (9,4)-(9,5) with the town on half of it.
 *
 * One free tile anywhere on the coast, which is less than a boatload. The
 * floor cannot be met by any beach here, and what the carrier does then is a
 * thing worth pinning: it sails anyway.
 */
function crampedIslet(): City {
  state = createGame({ seed: 11, width: 40, height: 12 });
  state.units.length = 0;
  state.cities.length = 0;
  state.terrain.fill('water');
  for (let y = 0; y < state.height; y++) for (const x of [0, 1]) state.terrain[x + y * state.width] = 'grass';
  state.terrain[9 + 4 * state.width] = 'grass';
  state.terrain[9 + 5 * state.width] = 'grass';
  spare = 0;
  const town = foundCity(state, spawnUnit(state, 1, 'peon', 9, 4))!;
  state.players[0].explored.fill(1);
  state.players[0].visible.fill(0);
  return town;
}

function carrier(x: number, y: number): Unit {
  return spawnUnit(state, 0, 'raft', x, y);
}

/** Soldiers aboard, out of `state.units` and into the hold. */
function load(ship: Unit, n: number): void {
  for (let i = 0; i < n; i++) {
    const unit = spawnUnit(state, ship.owner, 'orc', spare % 2, spare++ % state.height);
    state.units.splice(state.units.indexOf(unit), 1);
    (ship.cargo ??= []).push(unit);
  }
}

/** Full, which is what makes a carrier ready to sail. */
function loaded(x: number, y: number): Unit {
  const ship = carrier(x, y);
  load(ship, unitType(ship.type).carries);
  return ship;
}

/** Part-loaded, and on the clock, which is the other way to be ready. */
function partLoaded(x: number, y: number, n: number): Unit {
  const ship = carrier(x, y);
  load(ship, n);
  ship.voyageWait = NAVAL.invasionWait;
  return ship;
}

beforeEach(() => {
  NAVAL.beachRoom = 0;
  NAVAL.beachWindow = 6;
  NAVAL.sharedTarget = false;
  NAVAL.rendezvous = 0;
  NAVAL_TRACE.beachPicks = 0;
  NAVAL_TRACE.beachRoomChosen = 0;
  NAVAL_TRACE.beachRoomBest = 0;
});

describe('what the coast was offering', () => {
  it('counts the pick, and the room at the beach it took', () => {
    coastalTown();
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    expect(ship.voyage).toBeTruthy();
    expect(NAVAL_TRACE.beachPicks).toBe(1);
    // The nearest beach is level with the town, whose own tile is not a
    // landing, so it can take two of the three aboard.
    expect(NAVAL_TRACE.beachRoomChosen).toBe(2);
  });

  it('reports a roomier beach in the window than the one it chose', () => {
    coastalTown();
    actShip(state, loaded(2, 4), helpers);

    expect(NAVAL_TRACE.beachRoomBest).toBe(3);
    expect(NAVAL_TRACE.beachRoomBest - NAVAL_TRACE.beachRoomChosen).toBe(1);
  });

  it('reports no gap at all when the whole coast is the same', () => {
    inlandTown();
    actShip(state, loaded(2, 4), helpers);

    expect(NAVAL_TRACE.beachPicks).toBe(1);
    expect(NAVAL_TRACE.beachRoomChosen).toBe(3);
    // Nothing better was on offer. On a map of these the section is over.
    expect(NAVAL_TRACE.beachRoomBest).toBe(3);
  });

  it('says nothing about a boatload of settlers', () => {
    coastalTown();
    const ship = carrier(2, 4);
    load(ship, 1);
    ship.cargo![0].type = 'peon';
    actShip(state, ship, helpers);

    // Settlers go to a site, not a town, and pick their shore by a different
    // rule. Counting them here would put two populations in one column.
    expect(NAVAL_TRACE.beachPicks).toBe(0);
  });

  it('counts the beach the boat is actually sailing for', () => {
    coastalTown();
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    expect(ship.voyage?.x).toBe(8);
    expect([3, 4, 5]).toContain(ship.voyage?.y);
  });
});

describe('stepping past a cramped beach', () => {
  it('takes the nearest beach while the floor is off, roomier one or not', () => {
    coastalTown();
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    // Off is how the game has always chosen, and the control arm keeps it.
    expect(ship.voyage?.y).toBe(3);
    expect(NAVAL_TRACE.beachRoomChosen).toBe(2);
  });

  it('steps past it for one that fits the whole boatload', () => {
    coastalTown();
    NAVAL.beachRoom = 3;
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    // (8,2) is the first tile in the window with three free tiles behind it.
    expect(ship.voyage?.x).toBe(8);
    expect(ship.voyage?.y).toBe(2);
    expect(NAVAL_TRACE.beachRoomChosen).toBe(3);
  });

  it('still aims at the town it set out for', () => {
    const town = coastalTown();
    NAVAL.beachRoom = 3;
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    // A roomier beach is a different landing, not a different war.
    expect(ship.voyage?.tx).toBe(town.x);
    expect(ship.voyage?.ty).toBe(town.y);
  });

  it('does not reject a beach that would have held everyone aboard', () => {
    coastalTown();
    NAVAL.beachRoom = 3;
    const ship = partLoaded(2, 4, 2);
    actShip(state, ship, helpers);

    // Two aboard, so the floor is two however high it is set, and the nearest
    // beach clears it. A floor that ignored the hold would walk this boat
    // north for room it had no use for.
    expect(ship.voyage?.y).toBe(3);
    expect(NAVAL_TRACE.beachRoomChosen).toBe(2);
  });

  it('sails for the nearest beach anyway when no beach clears the floor', () => {
    crampedIslet();
    NAVAL.beachRoom = 3;
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    // One free tile on the whole islet, and **none at all** at the nearest
    // beach, whose only land neighbour is the town itself. The floor cannot
    // be met, so the fallback is what the game does today: the worst this
    // lever can do is nothing.
    expect(ship.voyage).toBeTruthy();
    expect(NAVAL_TRACE.beachPicks).toBe(1);
    expect(NAVAL_TRACE.beachRoomChosen).toBe(0);
    expect(NAVAL_TRACE.beachRoomBest).toBe(1);
  });

  it('takes a floor it can meet, even one short of the boatload', () => {
    crampedIslet();
    NAVAL.beachRoom = 1;
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    // The nearest beach here puts nobody ashore at all. A floor of one is
    // worth something even on an islet that can never take three, which is
    // why the lever is a number and not a switch -- the arm can ask for less
    // than the whole boatload.
    expect(NAVAL_TRACE.beachRoomChosen).toBe(1);
  });
});

describe('the window the choice is made in', () => {
  it('cannot reach a roomy beach outside the window', () => {
    coastalTown();
    NAVAL.beachRoom = 3;
    NAVAL.beachWindow = 3;
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    // The three nearest are the three cramped ones. A null measured here
    // would be about the window, not about room -- which is why the width is
    // a lever and not a constant.
    expect(ship.voyage?.y).toBe(3);
    expect(NAVAL_TRACE.beachRoomChosen).toBe(2);
    expect(NAVAL_TRACE.beachRoomBest).toBe(2);
  });

  it('reaches it again once the window is wide enough', () => {
    coastalTown();
    NAVAL.beachRoom = 3;
    NAVAL.beachWindow = 6;
    const ship = loaded(2, 4);
    actShip(state, ship, helpers);

    expect(ship.voyage?.y).toBe(2);
    expect(NAVAL_TRACE.beachRoomBest).toBe(3);
  });

  it('narrows what the existence read can see, not just what it can take', () => {
    coastalTown();
    NAVAL.beachWindow = 3;
    actShip(state, loaded(2, 4), helpers);

    // `best` is read over the window, so a narrow window reports a small gap
    // for a reason that has nothing to do with the coast.
    expect(NAVAL_TRACE.beachRoomBest).toBe(2);
    expect(NAVAL_TRACE.beachRoomChosen).toBe(2);
  });
});
