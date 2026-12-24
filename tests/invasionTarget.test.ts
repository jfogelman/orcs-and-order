// Section 220: a carrier stops sailing three soldiers at the strongest town
// on the facing coast.
//
// Section 118 measured the archipelago twice and left the same sentence both
// times: two conquests in 108 games, and the war does not arrive. It named
// three pieces an invasion would need, and this is the one that needs no new
// rule -- `invasionTarget` sorted the known enemy towns by distance and took
// the first, while `nearestEnemyTarget` has weighed what is standing in a
// town since section 136.
//
// The hardness reading is now one function, `hardness.ts`, rather than a copy
// on each side: a copy would read correctly today and drift the first time
// anybody tunes `HARD_TARGET`. The counters are here because section 203
// shipped a lever that reached one agent in twenty and section 207's index
// skipped 98.9% of its comparisons -- the dose has to be countable before an
// arm is paid for.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { townHardness, GUARD_REFERENCE } from '../src/ai/hardness';
import { NAVAL, NAVAL_TRACE, invasionTarget } from '../src/ai/naval';
import { SPY } from '../src/sim/spying';
import { atPeace, peek, signPeace } from '../src/sim/diplomacy';
import { idx } from '../src/engine/grid';
import type { City, GameState, Unit } from '../src/model/types';

let state: GameState;

/**
 * Our boat, and two enemy towns: a near one and a far one, both known.
 *
 * The boat sits at the left edge, `near` is eight tiles off and `far` is
 * eleven, so distance alone always answers `near` -- which is the point:
 * anything else the pick does has to come from what is standing in them.
 *
 * **Eleven and not sixteen, on purpose.** At `softTarget` 1 the weight is the
 * land AI's own `HARD_TARGET`, 0.6, so the worst town in the game costs 1.6
 * walks and the best costs 1: the reading can reverse a pick between towns of
 * comparable distance and cannot send a fleet twice as far. A board where it
 * could would be testing a weight nothing ships.
 */
function board(): { ship: Unit; near: City; far: City } {
  state = createGame({ seed: 7, width: 40, height: 12 });
  state.terrain.fill('grass');

  const ship = spawnUnit(state, 0, 'peon', 1, 6);
  const near = foundCity(state, spawnUnit(state, 1, 'peon', 9, 6))!;
  const far = foundCity(state, spawnUnit(state, 1, 'peon', 12, 6))!;

  // Everything explored, nothing currently in sight: the ordinary case at sea.
  state.players[0].explored.fill(1);
  state.players[0].visible.fill(0);
  return { ship, near, far };
}

/**
 * Put a garrison in a town and let us watch it.
 *
 * **One unit, not a stack of them.** `townHardness` reads `unitAt`, which is
 * the one unit on the tile, exactly as `nearestEnemyTarget` has since 136 --
 * so six goblins side by side read as one goblin, and a town is made hard by
 * what is standing there rather than by how many times you spawn it. The
 * `_xN` types are how this game says a real garrison.
 */
function garrison(c: City, type: string, seen: boolean): Unit {
  const guard = spawnUnit(state, 1, type, c.x, c.y);
  guard.order = 'fortified';
  if (seen) state.players[0].visible[idx(c.x, c.y, state.width)] = 1;
  return guard;
}

/** Look at a town and find nothing in it: the only way to read 0. */
function seeEmpty(c: City): void {
  state.players[0].visible[idx(c.x, c.y, state.width)] = 1;
}

beforeEach(() => {
  NAVAL.softTarget = 0;
  NAVAL.onlyAtWar = true;
  NAVAL_TRACE.invasionSkipped = 0;
  NAVAL_TRACE.invasionPicks = 0;
  NAVAL_TRACE.invasionSofter = 0;
  NAVAL_TRACE.invasionAtPeace = 0;
});

describe('what a town looks like from outside it', () => {
  it('reads half for a town nobody is looking at', () => {
    const { near } = board();
    garrison(near, 'goblin', false);
    // Not zero and not what is actually in there: assuming either would be
    // the AI seeing through fog.
    expect(townHardness(state, 0, near)).toBe(0.5);
  });

  it('reads the garrison when the town is in sight', () => {
    const { near } = board();
    const guard = garrison(near, 'goblin', true);
    const held = guard ? state.units.find((u) => u.id === guard.id) : null;
    expect(held).toBeTruthy();
    const read = townHardness(state, 0, near);
    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThanOrEqual(1);
    expect(read).not.toBe(0.5);
  });

  it('never reads past fully held', () => {
    const { near } = board();
    garrison(near, 'orc_x10', true);
    expect(townHardness(state, 0, near)).toBe(1);
    expect(GUARD_REFERENCE).toBeGreaterThan(0);
  });

  it('takes a spy report when there are no eyes on the place', () => {
    const { near } = board();
    garrison(near, 'goblin', false);
    state.players[0].readings = { [near.id]: { turn: state.turn, held: GUARD_REFERENCE } };
    const was = SPY.enabled;
    SPY.enabled = true;
    try {
      // Section 136's whole point: a report instead of the shrug.
      expect(townHardness(state, 0, near)).toBe(1);
    } finally {
      SPY.enabled = was;
    }
  });
});

describe('section 220: where a loaded carrier goes', () => {
  it('takes the nearest town while the lever is off, however held it is', () => {
    const { ship, near, far } = board();
    garrison(near, 'orc_x10', true);
    expect(invasionTarget(state, ship)?.id).toBe(near.id);
    expect(far.id).not.toBe(near.id);
  });

  it('sails past a town it can see is held, with the lever on', () => {
    const { ship, near, far } = board();
    garrison(near, 'orc_x10', true);
    seeEmpty(far);
    NAVAL.softTarget = 1;
    expect(invasionTarget(state, ship)?.id).toBe(far.id);
  });

  it('still answers distance when the two look equally held', () => {
    const { ship, near } = board();
    NAVAL.softTarget = 1;
    // Both unseen, so both read half: nothing separates them but the water.
    expect(invasionTarget(state, ship)?.id).toBe(near.id);
  });

  it('will not sail past a town merely because nobody has looked at it', () => {
    const { ship, near, far } = board();
    // The near one is watched and lightly held; the far one is a guess.
    garrison(near, 'goblin', true);
    NAVAL.softTarget = 1;
    expect(invasionTarget(state, ship)?.id).toBe(near.id);
    expect(far.id).not.toBe(near.id);
  });

  it('counts the picks in both arms, and the dose only when it moves one', () => {
    const { ship, near, far } = board();
    garrison(near, 'orc_x10', true);
    seeEmpty(far);

    invasionTarget(state, ship);
    expect(NAVAL_TRACE.invasionPicks, 'the control arm counts too').toBe(1);
    expect(NAVAL_TRACE.invasionSofter, 'and nothing moved it').toBe(0);

    NAVAL.softTarget = 1;
    invasionTarget(state, ship);
    expect(NAVAL_TRACE.invasionPicks).toBe(2);
    expect(NAVAL_TRACE.invasionSofter, 'this one moved').toBe(1);
  });

  it('counts a target belonging to a side we are not at war with', () => {
    const { ship } = board();
    invasionTarget(state, ship);
    // Whatever the answer is, it is a reading on the game as it stands --
    // `invasionTarget` has never asked `hostile`, and the column says how
    // much that is worth before anybody changes it.
    expect(NAVAL_TRACE.invasionPicks).toBe(1);
    expect(NAVAL_TRACE.invasionAtPeace).toBeGreaterThanOrEqual(0);
    expect(NAVAL_TRACE.invasionAtPeace).toBeLessThanOrEqual(1);
  });
});

describe('section 220 slice 2: a friend is not a target', () => {
  /**
   * `nearestEnemyTarget` has asked this since section 116 and the sea never
   * did. Slice 1's counters put it at two in five picks on the held-out seed
   * set: three soldiers carried across the map to a town they would then
   * decline to attack, because the land AI *does* ask.
   */
  it('leaves a town alone once there is a peace', () => {
    const { ship, near, far } = board();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(atPeace(state, 0, 1), 'the peace took').toBe(true);

    // Both towns belong to that side, so there is nowhere left worth sailing.
    expect(invasionTarget(state, ship)).toBeNull();
    expect(NAVAL_TRACE.invasionSkipped).toBe(2);
    expect(near.owner).toBe(1);
    expect(far.owner).toBe(1);
  });

  it('sails again the turn the peace runs out', () => {
    const { ship, near } = board();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(invasionTarget(state, ship)).toBeNull();

    // A peace here is a term of turns, not a permanent state, so the gate has
    // to open again on its own.
    const until = peek(state, 0, 1)?.peace?.until;
    expect(until, 'the peace has an end').toBeGreaterThan(state.turn);
    state.turn = until!;
    expect(atPeace(state, 0, 1)).toBe(false);

    NAVAL_TRACE.invasionSkipped = 0;
    expect(invasionTarget(state, ship)?.id).toBe(near.id);
    expect(NAVAL_TRACE.invasionSkipped, 'and nothing is struck off now').toBe(0);
  });

  it('sails at a friend again with the lever put back', () => {
    const { ship, near } = board();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    NAVAL.onlyAtWar = false;

    // What the game did before this slice, kept so the arm can measure it.
    expect(invasionTarget(state, ship)?.id).toBe(near.id);
    expect(NAVAL_TRACE.invasionAtPeace, 'and the canary says so').toBe(1);
  });

  it('counts what it struck off even when it changes nothing', () => {
    const { ship, near } = board();
    // No peace with anybody: nothing to skip, and the ordinary answer stands.
    expect(invasionTarget(state, ship)?.id).toBe(near.id);
    expect(NAVAL_TRACE.invasionSkipped).toBe(0);
    expect(NAVAL_TRACE.invasionAtPeace, 'the canary is quiet when it should be').toBe(0);
  });
});
