import { describe, expect, it } from 'vitest';
import { idx } from '../src/engine/grid';
import { CREATURES, maxHp, unitType } from '../src/model/units';
import type { CreatureDef } from '../src/model/units';
import type { City, GameState, Unit } from '../src/model/types';
import {
  abilitiesOf,
  abilityReady,
  abilityTargets,
  ammoLeft,
  useAbility,
} from '../src/sim/abilities';
import { attackStrength, defenseStrength, resupply, resupplyBlocked } from '../src/sim/combat';
import { createGame, recomputeAllVisibility, spawnUnit, unitAt } from '../src/sim/gamestate';
import { abilityNotes } from '../src/ui/pedia';

/**
 * Section 223: warships shell the shore.
 *
 * Section 114 gave the game four warships whose blurbs said they threw things
 * at the shore, and section 118 named shore bombardment as the first of three
 * pieces a real invasion would need. Neither shipped it: a warship closed to
 * one tile and swung, exactly as a footman does, and `bombard` was nowhere in
 * the source.
 *
 * The rule is the ranged strike the artillery has had since section 38, given
 * to the hulls that were already advertising it -- from exactly two tiles, for
 * a few rounds, with no blow coming back, costing the whole turn, and unable
 * to take a town. What is new is the two edges around it: a broadside is not
 * kept out by stonework it can knock down, and **nobody reloads a ship at
 * sea**, which is the entire price of the magazine.
 */

/** Read off the data, so a new faction's hulls are tested the day they land. */
const SHIPS = CREATURES.filter((c) => c.sails === true);
const WARSHIPS = SHIPS.filter((c) => (c.carries ?? 0) === 0).map((c) => c.id);
const CARRIERS = SHIPS.filter((c) => (c.carries ?? 0) > 0).map((c) => c.id);

/** Land in columns 0-9, sea from 10 to 19, land again from 20. */
function strait(): GameState {
  const state = createGame({ seed: 7, width: 30, height: 12 });
  state.units.length = 0;
  state.cities.length = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.terrain[idx(x, y, state.width)] = x >= 10 && x <= 19 ? 'water' : 'grass';
    }
  }
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  recomputeAllVisibility(state);
  // Fog is never the variable in here: the legality rules are what is on test,
  // and a target that cannot be seen is refused for a reason of its own.
  for (const p of state.players) p.visible.fill(1);
  return state;
}

/** A town on the coast, on the land side of the strait. */
function town(state: GameState, owner: number, x: number, y: number, buildings: City['buildings'] = []): City {
  const city: City = {
    id: state.cities.length + 1,
    owner,
    name: `Port ${state.cities.length + 1}`,
    x,
    y,
    size: 3,
    food: 0,
    shields: 0,
    buildings,
    producing: { kind: 'coin' },
    workedTiles: [],
    disorder: false,
    foundedTurn: 1,
  };
  state.cities.push(city);
  return city;
}

/** Every note the Orcpedia prints for a unit, as one lowercase haystack. */
function card(id: string): string {
  return abilityNotes(unitType(id)).join(' | ').toLowerCase();
}

describe('what a warship is', () => {
  it('strikes at range, carries a magazine, and is not kept out by walls', () => {
    expect(WARSHIPS.length, 'there are warships to test').toBeGreaterThan(0);
    for (const id of WARSHIPS) {
      const def = unitType(id);
      expect(def.range, `${id} should shell the shore`).toBe(2);
      expect(def.ammo, `${id} should carry a magazine`).toBeGreaterThan(0);
      expect(def.breaksWalls, `${id} should come through the stonework`).toBe(true);
    }
  });

  it('does not hit a town any harder for coming through its walls', () => {
    // `breaksWalls` and `siegeBonus` answer the same question about walls and
    // then part company: the second doubles the blow struck at a city and is
    // what the AI's build chooser looks for when somebody is turtling. A
    // warship cannot reach an inland town at all, so it must not have it.
    for (const id of WARSHIPS) {
      expect(unitType(id).siegeBonus, `${id} is not a siege train`).toBe(1);
    }
  });

  it('leaves the carriers exactly as they were', () => {
    expect(CARRIERS.length, 'there are carriers to test').toBeGreaterThan(0);
    for (const id of CARRIERS) {
      const def = unitType(id);
      expect(def.range, `${id} carries people, it does not shoot`).toBe(1);
      expect(def.ammo, `${id} has no magazine`).toBe(0);
      expect(def.breaksWalls, `${id} knocks nothing down`).toBe(false);
    }
  });

  it('puts a Ranged button on a warship and nothing else', () => {
    const state = strait();
    for (const id of WARSHIPS) {
      const ship = spawnUnit(state, 0, id, 12, 1);
      expect(abilitiesOf(ship), `${id} should have reach and no other trick`).toEqual(['ranged']);
    }
    for (const id of CARRIERS) {
      const ship = spawnUnit(state, 0, id, 14, 1);
      expect(abilitiesOf(ship), `${id} should have nothing to click`).toEqual([]);
    }
  });
});

describe('shelling the shore', () => {
  /** A Horde warship on the water, and a Kingdom soldier standing on the beach. */
  function engagement(shipX: number): { state: GameState; ship: Unit; ashore: Unit } {
    const state = strait();
    const ship = spawnUnit(state, 0, 'warboat', shipX, 5);
    const ashore = spawnUnit(state, 1, 'footman', 9, 5);
    return { state, ship, ashore };
  }

  it('reaches a soldier on the shore from exactly two tiles', () => {
    const { state, ship, ashore } = engagement(11);
    expect(abilityTargets(state, ship, 'ranged').map((u) => u.id)).toContain(ashore.id);
  });

  it('cannot shell what it is lying alongside', () => {
    // The drawback that makes the reach worth having, and the reason a warship
    // still has an attack value: alongside, it fights the ordinary way.
    const { state, ship, ashore } = engagement(10);
    expect(abilityTargets(state, ship, 'ranged').map((u) => u.id)).not.toContain(ashore.id);
  });

  it('hurts the shore and takes nothing back, and the turn is gone', () => {
    const { state, ship, ashore } = engagement(11);
    const before = ship.hp;
    const out = useAbility(state, ship, 'ranged', ashore);
    expect(out.ok).toBe(true);
    expect(ashore.hp, 'the soldier should be the worse for it').toBeLessThan(maxHp(ashore));
    expect(ship.hp, 'nothing on land can reach a ship').toBe(before);
    expect(ship.moves, 'a broadside costs the rest of the turn').toBe(0);
  });

  it('spends a round of the magazine, and an empty one is refused', () => {
    const { state, ship, ashore } = engagement(11);
    const full = unitType('warboat').ammo;
    useAbility(state, ship, 'ranged', ashore);
    expect(ammoLeft(ship)).toBe(full - 1);
    ship.ammo = 0;
    ship.moves = 1;
    expect(abilityReady(ship, 'ranged')).toMatch(/missiles/i);
    expect(useAbility(state, ship, 'ranged', ashore).ok).toBe(false);
  });

  it('cannot take a town, however long it keeps firing', () => {
    const state = strait();
    const ship = spawnUnit(state, 0, 'warboat', 11, 5);
    const port = town(state, 1, 9, 5);
    const garrison = spawnUnit(state, 1, 'footman', 9, 5);
    // Fire until the garrison is gone. Each round costs the whole turn and a
    // missile; both are handed back here, because what is on test is the tile
    // the defender was standing on and not how long it took.
    for (let i = 0; i < 40 && garrison.hp > 0; i++) {
      ship.moves = 1;
      ship.ammo = unitType('warboat').ammo;
      useAbility(state, ship, 'ranged', garrison);
    }
    expect(garrison.hp, 'the garrison should be gone').toBeLessThanOrEqual(0);
    expect(port.owner, 'a ship takes no town').toBe(1);
    expect(unitAt(state, 9, 5), 'the tile is left empty for somebody to walk into').toBeUndefined();
    expect(ship.x, 'and the ship is still at sea').toBe(11);
  });
});

describe('walls are no help against a broadside', () => {
  /** A walled Kingdom port with a footman in it. */
  function walled(): { state: GameState; garrison: Unit } {
    const state = strait();
    town(state, 1, 9, 5, ['walls']);
    return { state, garrison: spawnUnit(state, 1, 'footman', 9, 5) };
  }

  it('takes the stonework off, exactly as a catapult does', () => {
    const { state, garrison } = walled();
    const ship = spawnUnit(state, 0, 'warboat', 11, 5);
    const engine = spawnUnit(state, 0, 'goblincatapult', 7, 5);
    const soldier = spawnUnit(state, 0, 'orc', 8, 5);

    const vsShip = defenseStrength(state, garrison, ship).total;
    const vsEngine = defenseStrength(state, garrison, engine).total;
    const vsSoldier = defenseStrength(state, garrison, soldier).total;

    expect(vsShip, 'the walls should not count against a broadside').toBeCloseTo(vsEngine, 5);
    expect(vsShip, 'and they very much should against somebody at the gate').toBeLessThan(vsSoldier);
  });

  it('and adds nothing to what the broadside is worth', () => {
    // Two identical defenders on identical ground, one of them in a town. A
    // catapult hits the one in the town twice as hard; a warship hits them the
    // same, because all it did was walk past the wall.
    const state = strait();
    town(state, 1, 9, 5);
    const inTown = spawnUnit(state, 1, 'footman', 9, 5);
    const inField = spawnUnit(state, 1, 'footman', 9, 8);
    const ship = spawnUnit(state, 0, 'warboat', 11, 5);
    const engine = spawnUnit(state, 0, 'goblincatapult', 7, 5);

    expect(attackStrength(state, ship, inTown).total).toBeCloseTo(
      attackStrength(state, ship, inField).total,
      5,
    );
    expect(attackStrength(state, engine, inTown).total).toBeGreaterThan(
      attackStrength(state, engine, inField).total,
    );
  });
});

describe('the magazine is filled in port', () => {
  it('fills alongside a town of ours, without going into it', () => {
    const state = strait();
    const ship = spawnUnit(state, 0, 'warboat', 10, 5);
    ship.ammo = 0;
    expect(resupplyBlocked(state, ship), 'nowhere to restock in open water').not.toBeNull();
    town(state, 0, 9, 5);
    expect(resupplyBlocked(state, ship)).toBeNull();
    expect(resupply(state, ship)).toBe(true);
    expect(ammoLeft(ship)).toBe(unitType('warboat').ammo);
    expect(ship.moves, 'and it costs the rest of the turn').toBe(0);
  });

  it('is not filled by anybody standing on the beach', () => {
    // The whole price of a warship's magazine is having to go home for it. An
    // archer on the shore passing shot out to a frigate would hand that back,
    // and a ship has never been able to come ashore to reload anybody either.
    const state = strait();
    const ship = spawnUnit(state, 0, 'warboat', 10, 5);
    ship.ammo = 0;
    const engine = spawnUnit(state, 0, 'ballista', 9, 4);
    engine.ammo = 0;
    const archer = spawnUnit(state, 0, 'axethrower', 9, 5);

    const canFeed = abilityTargets(state, archer, 'reload').map((u) => u.id);
    expect(canFeed, 'the engine beside it, yes').toContain(engine.id);
    expect(canFeed, 'the ship at the end of the jetty, no').not.toContain(ship.id);
  });

  it('and a warship cannot hand a missile to anybody either', () => {
    const state = strait();
    const ship = spawnUnit(state, 0, 'warboat', 10, 5);
    expect(abilitiesOf(ship)).not.toContain('reload');
  });
});

describe('the book says so', () => {
  it('tells a warship captain it strikes from two tiles', () => {
    for (const id of WARSHIPS) {
      expect(card(id), id).toContain('strikes from exactly 2 tiles');
    }
  });

  it('tells them nobody reloads a ship at sea', () => {
    for (const id of WARSHIPS) {
      expect(card(id), id).toContain('nobody reloads a ship at sea');
      // And it must not print the generic line, which names feeders who are
      // standing on a beach the ship cannot reach.
      expect(card(id), id).not.toContain('reloaded in the field');
    }
  });

  it('says the walls do not keep it out, and that the town is no worse for it', () => {
    for (const id of WARSHIPS) {
      expect(card(id), id).toContain('walls it can knock down are no help');
      expect(card(id), id).not.toContain('attacking a city');
    }
  });

  it('still explains a magazine to the artillery the old way', () => {
    const ballista = card('ballista');
    expect(ballista).toContain('reloaded in the field');
    expect(ballista).not.toContain('nobody reloads a ship at sea');
  });
});

/** Nothing above should have given a carrier a gun by accident. */
describe('a carrier is still a carrier', () => {
  it('has nothing to shoot with and nothing to shoot at', () => {
    const state = strait();
    const raft = spawnUnit(state, 0, 'raft', 11, 5);
    spawnUnit(state, 1, 'footman', 9, 5);
    expect(abilityTargets(state, raft, 'ranged')).toEqual([]);
    expect(abilityReady(raft, 'ranged')).not.toBeNull();
  });
});

/** A guard on the data, not on any one hull. */
describe('nothing else in the game broke a wall by accident', () => {
  it('only warships carry the new flag', () => {
    const flagged = CREATURES.filter((c: CreatureDef) => c.breaksWalls === true).map((c) => c.id);
    expect(flagged.sort()).toEqual([...WARSHIPS].sort());
  });
});
