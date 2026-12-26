// Section 223, slice 2: the AI learns to shell the shore.
//
// Slice 1 gave the five warships the artillery's ranged strike, and the AI
// could not use a word of it: `runAiTurn` skips every hull in the land loop
// and hands ships to `actShip`, whose four branches -- ram what is alongside,
// hunt a hull, escort a carrier, wander -- have never heard of `takeAim`.
//
// Two pieces, behind one lever that ships on. `bombard` takes a shot that is
// already there, which is free, and sends an empty warship home.
//
// There was a third, behind a second lever: a warship that *moved* to get a
// shot, at the town a boatload of ours was sailing for, which is section 118's
// actual sentence. Three smokes killed it -- the last of them for a structural
// reason rather than a threshold, written up in the design queue and in
// `bombard`'s own comment. What survives is the target *ordering*: a warship
// with a choice still prefers the garrison of a town one of ours is heading
// for, which costs nothing and is where every on-target shot in those smokes
// actually came from.
//
// `shellChances` is counted on **every** arm, above the lever, because the
// question that decides whether any of this can reach is one the control can
// answer: is a warship ever within two tiles of anything worth hitting?
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { NAVAL, NAVAL_TRACE, actShip } from '../src/ai/naval';
import { ammoLeft } from '../src/sim/abilities';
import { maxHp, unitType } from '../src/model/units';
import type { City, GameState, Unit } from '../src/model/types';
import type { NavalHelpers as Helpers } from '../src/ai/naval';

let state: GameState;
let spare = 0;

const helpers: Helpers = { odds: () => 1, siteScore: () => 100, caution: 0.5 };

/**
 * Our shore at `x = 0..1`, open water from 2 to 8, their island at 9..11.
 *
 * The same shape section 222 used, and for the same reason: the gap is wider
 * than a hull moves, so a ship cannot cross it and act in one call, and every
 * test below gets to say which turn it is talking about.
 */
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

/**
 * Everything on, for us.
 *
 * Called again after **every** `foundCity`, because founding recomputes the
 * owner's visibility and quietly undoes a `fill(1)` done earlier -- which is
 * how one of these tests came to assert that a warship declined a fight it
 * could not see.
 */
function reveal(): void {
  state.players[0].explored.fill(1);
  state.players[0].visible.fill(1);
}

/** Somebody standing in the town, which is what a landing has to beat. */
function garrison(town: City): Unit {
  return spawnUnit(state, 1, 'footman', town.x, town.y);
}

function warship(x: number, y: number): Unit {
  return spawnUnit(state, 0, 'warboat', x, y);
}

/**
 * One of ours, full, already under way to that town.
 *
 * `voyage` is what the warship reads to find out where a landing is coming,
 * so it is set the way `actCarrier` sets it rather than by sailing a boat
 * about for several turns to get there.
 */
function convoyTo(x: number, y: number, town: City): Unit {
  const ship = spawnUnit(state, 0, 'raft', x, y);
  for (let i = 0; i < unitType(ship.type).carries; i++) {
    const soldier = spawnUnit(state, 0, 'orc', spare % 2, spare++ % state.height);
    state.units.splice(state.units.indexOf(soldier), 1);
    (ship.cargo ??= []).push(soldier);
  }
  ship.voyage = { x: 8, y: town.y, tx: town.x, ty: town.y };
  return ship;
}

beforeEach(() => {
  // Off, so each test says for itself which half of the rule it is about.
  // The shipped default is 1.
  NAVAL.bombard = 0;
  NAVAL.sharedTarget = false;
  NAVAL.rendezvous = 0;
  NAVAL.beachRoom = 0;
  for (const k of [
    'shellTurns',
    'shellChances',
    'shellShots',
    'shellDamage',
    'shellKills',
    'shellAtTarget',
    'shellDry',
    'shellRestocks',
    'shellDryTry',
  ] as const) {
    NAVAL_TRACE[k] = 0;
  }
});

describe('what the control arm finds out without firing a shot', () => {
  it('counts every warship turn, so the rest has a denominator', () => {
    board();
    const ship = warship(4, 4);
    actShip(state, ship, helpers);
    expect(NAVAL_TRACE.shellTurns).toBe(1);
  });

  it('counts the shot it had and does not take it', () => {
    const town = board();
    const target = garrison(town);
    const ship = warship(7, 4);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellChances, 'two tiles out, with a garrison in sight').toBe(1);
    expect(NAVAL_TRACE.shellShots, 'and the lever is off').toBe(0);
    expect(target.hp).toBe(maxHp(target));
    expect(ammoLeft(ship)).toBe(unitType('warboat').ammo);
  });

  it('counts no chance when there is nothing within reach', () => {
    board();
    garrison(board());
    const ship = warship(3, 4);
    actShip(state, ship, helpers);
    expect(NAVAL_TRACE.shellChances).toBe(0);
  });

  it('counts a turn begun with an empty magazine', () => {
    const town = board();
    garrison(town);
    const ship = warship(7, 4);
    ship.ammo = 0;
    actShip(state, ship, helpers);
    expect(NAVAL_TRACE.shellDry).toBe(1);
    // And an empty ship has no shot to have, which is the whole cost of it.
    expect(NAVAL_TRACE.shellChances).toBe(0);
  });
});

describe('a shot already in hand', () => {
  it('is taken, and costs the turn and a missile', () => {
    NAVAL.bombard = 1;
    const town = board();
    const target = garrison(town);
    const ship = warship(7, 4);
    const hull = ship.hp;

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellShots).toBe(1);
    expect(target.hp, 'the garrison is the worse for it').toBeLessThan(maxHp(target));
    expect(NAVAL_TRACE.shellDamage).toBeGreaterThan(0);
    expect(ship.hp, 'and nothing on land reaches a ship').toBe(hull);
    expect(ship.moves).toBe(0);
    expect(ammoLeft(ship)).toBe(unitType('warboat').ammo - 1);
  });

  it('still rams what is alongside first', () => {
    // A fight the caution gate has already judged won is worth more than a
    // shot, and a warship cannot shell what it is touching in any case. The
    // turn is therefore not counted as a chance, which is what the counter's
    // own comment claims.
    NAVAL.bombard = 1;
    const town = board();
    const near = spawnUnit(state, 1, 'footman', 9, 2);
    const far = spawnUnit(state, 1, 'footman', town.x, town.y);
    const ship = warship(8, 2);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellShots).toBe(0);
    expect(NAVAL_TRACE.shellChances).toBe(0);
    expect(near.hp, 'it swung at the one alongside').toBeLessThan(maxHp(near));
    expect(far.hp).toBe(maxHp(far));
  });

  it('prefers the garrison of a town a boatload of ours is sailing for', () => {
    NAVAL.bombard = 1;
    const town = board();
    const inTown = garrison(town);
    // Somebody else, equally in reach, standing on open ground and hurt --
    // which is what the ordering would otherwise pick, so this says the
    // invasion's target wins against the tiebreak rather than by default.
    const bystander = spawnUnit(state, 1, 'footman', 9, 6);
    bystander.hp = 1;
    convoyTo(4, 4, town);
    const ship = warship(7, 5);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellShots).toBe(1);
    expect(NAVAL_TRACE.shellAtTarget, "section 118's actual sentence").toBe(1);
    expect(inTown.hp).toBeLessThan(maxHp(inTown));
    expect(bystander.hp).toBe(1);
  });

  it('fires anyway with no landing coming, and says it was not on target', () => {
    NAVAL.bombard = 1;
    const town = board();
    garrison(town);
    const ship = warship(7, 4);

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellShots).toBe(1);
    expect(NAVAL_TRACE.shellAtTarget).toBe(0);
  });
});

describe('the magazine, and whether going home ever gets a turn', () => {
  // What is left of the funnel the second smoke was built on. The aim branch
  // and its five counters are gone with the lever; `dry` against `goHome`
  // stays, because an empty warship kept at sea by the hunt is a different
  // complaint from one that goes home and finds no port.

  it('counts a dry turn that reached the restock branch, and one that did not', () => {
    board();
    const ship = warship(5, 4);
    ship.ammo = 0;
    actShip(state, ship, helpers);
    expect(NAVAL_TRACE.shellDry).toBe(1);
    expect(NAVAL_TRACE.shellDryTry, 'nothing above it wanted the turn').toBe(1);

    // Now give it a hull to chase. Hunting needs no ammunition and is right
    // to run first, so the restock branch never sees this turn at all.
    const prey = spawnUnit(state, 1, 'raft', 7, 4);
    expect(prey.owner).toBe(1);
    const other = warship(5, 6);
    other.ammo = 0;
    actShip(state, other, helpers);
    expect(NAVAL_TRACE.shellDry).toBe(2);
    expect(NAVAL_TRACE.shellDryTry, 'it went hunting instead').toBe(1);
  });
});

describe('an empty magazine goes home', () => {
  /** A port of ours on our own shore, with the water at its door. */
  function port(): City {
    const city = foundCity(state, spawnUnit(state, 0, 'peon', 1, 4))!;
    reveal();
    return city;
  }

  it('fills alongside, without going in', () => {
    NAVAL.bombard = 1;
    board();
    port();
    const ship = warship(2, 4);
    ship.ammo = 0;

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellRestocks).toBe(1);
    expect(ammoLeft(ship)).toBe(unitType('warboat').ammo);
  });

  it('sails for the port when it is further off', () => {
    NAVAL.bombard = 1;
    board();
    port();
    const ship = warship(7, 4);
    ship.ammo = 0;

    actShip(state, ship, helpers);

    expect(ship.x, 'it headed west, toward home').toBeLessThan(7);
    expect(NAVAL_TRACE.shellRestocks).toBe(0);
  });

  it('does not go home while there is something alongside to ram', () => {
    // A warship without missiles is not out of the fight; it is back to what
    // it was before this section. Going home is what it does instead of
    // wandering, not instead of fighting.
    NAVAL.bombard = 1;
    board();
    port();
    const prey = spawnUnit(state, 1, 'footman', 9, 4);
    const ship = warship(8, 4);
    ship.ammo = 0;

    actShip(state, ship, helpers);

    expect(prey.hp).toBeLessThan(maxHp(prey));
    expect(NAVAL_TRACE.shellRestocks).toBe(0);
  });
});

describe('with the lever off the navy is exactly what it was', () => {
  it('does not fire and does not go home', () => {
    const town = board();
    garrison(town);
    convoyTo(4, 6, town);
    const port = foundCity(state, spawnUnit(state, 0, 'peon', 1, 4))!;
    expect(port).toBeTruthy();
    reveal();
    const ship = warship(7, 4);
    ship.ammo = 0;

    actShip(state, ship, helpers);

    expect(NAVAL_TRACE.shellShots).toBe(0);
    expect(NAVAL_TRACE.shellRestocks).toBe(0);
    // Not even counted as a turn that wanted to go home: the convoy is three
    // tiles off, and escorting sits above the restock branch. That is the
    // design -- an empty warship is still an escort.
    expect(NAVAL_TRACE.shellDryTry).toBe(0);
    expect(ammoLeft(ship)).toBe(0);
  });
});
