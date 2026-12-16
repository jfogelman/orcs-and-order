// Section 209: the agent gets on a boat.
//
// Section 198 found that a third of an agent-abroad's turns have no foreign
// town it can walk to, and offered three ways to spend them. 199 built the
// cheap one -- watch our own ground -- and 208 priced it at nothing: 4,155 of
// those sweeps caught nobody, across two measurements and both seed sets. That
// leaves 198's option 2, the one it called "the fix that makes the agent good".
//
// These tests are about **whether it ever happens at all**, which is the
// question `ai-spying.test.ts` exists to keep asking. The branch has four
// outcomes and three of them look identical from outside -- asked and waiting,
// asked with no hull, and stood down for somebody more useful -- so each one
// is pinned separately here. A large `asked` with a small `landed` is an agent
// that spends its life on a beach, which is worse than the standing still it
// replaced.
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { runAiTurn } from '../src/ai/ai';
import { NAVAL, actShip } from '../src/ai/naval';
import { SPY, SPY_TRACE, lastReading, readCity, resetSpyWants } from '../src/sim/spying';
import { idx } from '../src/engine/grid';
import { unitType } from '../src/model/units';
import type { GameState, Unit } from '../src/model/types';

/**
 * Our ground on the left, a rival town on an island on the right, deep water
 * between. Nothing of theirs on our side, so the on-foot list is empty by
 * construction and the crossing branch is the only one that can fire.
 */
function island(): { state: GameState; spy: Unit; town: { id: number; x: number; y: number } } {
  const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(0);
  }
  const town = foundCity(state, spawnUnit(state, 1, 'peasant', 34, 12))!;
  state.units.length = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 24; x <= 26; x++) state.terrain[idx(x, y, state.width)] = 'deep';
  }
  const spy = spawnUnit(state, 0, 'skulker', 6, 12);
  return { state, spy, town };
}

beforeEach(() => {
  for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
  resetSpyWants();
  // The filter is the prerequisite: without it the island town is still in the
  // candidate list and the agent walks at the water instead, which is 198.
  SPY.reachableWants = true;
  SPY.crosses = true;
});

afterEach(() => {
  SPY.reachableWants = false;
  SPY.crosses = false;
  SPY.crossStaleness = 2;
  NAVAL.enabled = true;
});

describe('an agent with nothing it can walk to', () => {
  it('asks for a boat, and the request stands so a yard hears it', () => {
    const { state, spy } = island();
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.turnNoTarget, 'the on-foot list was empty').toBe(1);
    expect(SPY_TRACE.crossAsked, 'and something across the water was worth it').toBe(1);
    expect(SPY_TRACE.crossNoHull, 'with no carrier built yet').toBe(1);
    expect(SPY_TRACE.crossWaited, 'so it walked to nothing').toBe(0);
    // The whole point of the no-hull case: `passageWanted` reads this, and
    // that is what puts a boat in a build queue.
    expect(spy.wantsPassage, 'the request is left standing').toBe(true);
  });

  it('does not ask when the lever is off, which is the shipped game', () => {
    SPY.crosses = false;
    const { state, spy } = island();
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.turnNoTarget, 'still an idle turn').toBe(1);
    expect(SPY_TRACE.crossAsked, 'but nothing asked').toBe(0);
    expect(spy.wantsPassage, 'and no boat wanted').toBeUndefined();
  });

  it('does not ask when there is no navy in the game at all', () => {
    NAVAL.enabled = false;
    const { state, spy } = island();
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.crossAsked, 'no ships, no crossing').toBe(0);
  });

  it('goes aboard a carrier that is already alongside', () => {
    const { state, spy } = island();
    const raft = spawnUnit(state, 0, 'raft', spy.x + 1, spy.y);
    state.terrain[idx(raft.x, raft.y, state.width)] = 'deep';
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.crossAsked, 'asked').toBe(1);
    expect(SPY_TRACE.crossWaited, 'and spent the turn on it').toBe(1);
    expect(SPY_TRACE.crossNoHull, 'a hull existed').toBe(0);
    // Boarding takes the unit off the board and into the hold, which is how
    // `board()` has always worked -- so this is the assertion that says the
    // agent is actually going somewhere.
    expect(raft.cargo?.includes(spy), 'the agent is in the hold').toBe(true);
    expect(state.units.includes(spy), 'and off the map while it is').toBe(false);
  });

  it('walks toward a carrier that is further off', () => {
    const { state, spy } = island();
    const raft = spawnUnit(state, 0, 'raft', 23, 12);
    state.terrain[idx(raft.x, raft.y, state.width)] = 'deep';
    const was = spy.x;
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.crossWaited, 'the turn went on getting there').toBe(1);
    expect(spy.x, 'and it moved toward the water').toBeGreaterThan(was);
  });

  it('stands down when somebody is already in the queue, one at a time', () => {
    const { state, spy } = island();
    // The hull is across the map, so the first agent spends its turn walking
    // and its request stays standing -- which is the state the second one has
    // to see. Alongside, it would board and clear the flag instead; that case
    // is the test below.
    const raft = spawnUnit(state, 0, 'raft', 23, 12);
    state.terrain[idx(raft.x, raft.y, state.width)] = 'deep';
    // A second agent, behind the first in unit order, so the first asks and
    // the second meets a queue that already has somebody in it. Both of them
    // go abroad: `SPY.abroad` is two since section 206.
    //
    // **The flag is set within the turn, not before it.** `runAiTurn` clears
    // every `wantsPassage` at the top and each unit asks again, so the yield
    // is "whoever asked first this turn" rather than a standing priority --
    // which is exactly what the settler branch at `ai.ts:2345` does, and the
    // reason this cannot be tested by pre-setting the flag on a settler.
    spawnUnit(state, 0, 'skulker', 9, 12);
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.crossAsked, 'both wanted to go').toBe(2);
    expect(SPY_TRACE.crossWaited, 'one of them took the seat').toBe(1);
    expect(SPY_TRACE.crossYielded, 'and the other stood down').toBe(1);
    expect(raft.cargo?.length ?? 0, 'nobody is aboard yet, it is miles off').toBe(0);
  });

  it('is a queue on the shore and not a rule about seats', () => {
    // The distinction the test above would hide if the hull were alongside.
    // `seekPassage` clears `wantsPassage` the moment a unit steps aboard, so a
    // boarded agent is not in the queue any more and the next one is free to
    // follow it up the plank -- a raft takes three. What the rule stops is two
    // agents *waiting* for one hull, which is one agent travelling and one
    // standing still, and standing still is what the section exists to end.
    const { state, spy } = island();
    const raft = spawnUnit(state, 0, 'raft', spy.x + 1, spy.y);
    state.terrain[idx(raft.x, raft.y, state.width)] = 'deep';
    spawnUnit(state, 0, 'skulker', spy.x + 1, spy.y + 1);
    state.terrain[idx(spy.x + 1, spy.y + 1, state.width)] = 'grass';
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.crossAsked, 'both asked').toBe(2);
    expect(SPY_TRACE.crossYielded, 'and neither had to wait for the other').toBe(0);
    expect(raft.cargo?.length ?? 0, 'both aboard, because there was room').toBe(2);
  });

  it('will not cross for news fresher than the bar, and will once it is lowered', () => {
    // **The window this lever lives in.** Fresher than `SPY.remembers` and the
    // agent never gets this far: the errand gate above sends it sweeping
    // instead, which is why reading the town outright tests nothing at all.
    // So the file is aged to sit *between* the walking bar and the crossing
    // one -- stale enough to be an errand, too fresh to be worth a hull.
    const aged = (): { state: GameState; spy: Unit } => {
      const { state, spy, town } = island();
      const reader = spawnUnit(state, 0, 'skulker', town.x - 1, town.y);
      reader.rank = 3;
      for (let i = 0; i < 40 && !lastReading(state, 0, town.id); i++) {
        reader.moves = 1;
        readCity(state, reader, town);
      }
      state.units = state.units.filter((u) => u !== reader);
      const filed = state.players[0].readings?.[town.id];
      expect(filed, 'the town was actually read').toBeTruthy();
      state.turn = filed!.turn + SPY.remembers + 1;
      for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
      return { state, spy };
    };

    const tooFresh = aged();
    runAiTurn(tooFresh.state, tooFresh.spy.owner);
    expect(SPY_TRACE.turnNoTarget, 'an errand, so the walk was tried').toBe(1);
    expect(SPY_TRACE.crossAsked, 'but thirteen turns old is not worth a carrier').toBe(0);

    for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
    const lowered = aged();
    // Same board, same file, same age: only the bar moves. Without this half
    // the assertion above passes for any reason at all, including the town
    // having quietly dropped out of the candidate list.
    SPY.crossStaleness = 1;
    runAiTurn(lowered.state, lowered.spy.owner);
    expect(SPY_TRACE.crossAsked, 'the only thing between them was the bar').toBe(1);
  });

  it('prefers a town it can walk to, and does not ask at all', () => {
    const { state, spy } = island();
    foundCity(state, spawnUnit(state, 1, 'peasant', 14, 12));
    runAiTurn(state, spy.owner);
    expect(SPY_TRACE.turnNoTarget, 'there was somewhere to walk').toBe(0);
    expect(SPY_TRACE.crossAsked, 'so the sea never came up').toBe(0);
  });
});

describe('and when it gets there', () => {
  it('counts an agent put ashore on the far landmass', () => {
    const { state, spy } = island();
    // A carrier at its destination with the agent already in the hold, which
    // is the state `actShip` unloads from. Built by hand rather than sailed,
    // because the counter is what is under test and a whole voyage would make
    // this a test of `actShip`.
    const raft = spawnUnit(state, 0, 'raft', 27, 12);
    state.terrain[idx(raft.x, raft.y, state.width)] = 'deep';
    state.units = state.units.filter((u) => u !== spy);
    raft.cargo = [spy];
    raft.voyage = { x: raft.x, y: raft.y, tx: 28, ty: 12 };
    actShip(state, raft, {
      odds: () => 1,
      siteScore: () => 0,
      caution: 0,
    });
    expect(SPY_TRACE.crossLanded, 'one agent ashore').toBe(1);
    expect(raft.cargo?.length ?? 0, 'and out of the hold').toBe(0);
    expect(
      state.units.some((u) => u.id === spy.id && unitType(u.type).spy),
      'back on the map',
    ).toBe(true);
  });

  it('does not count a passenger that had nowhere to step', () => {
    const { state, spy } = island();
    const raft = spawnUnit(state, 0, 'raft', 27, 12);
    state.terrain[idx(raft.x, raft.y, state.width)] = 'deep';
    // Every tile the agent could step onto is water, so `unloadAll` finds no
    // berth and the passenger stays aboard. The counter has to be able to miss
    // this one, which is why it reads the hold rather than the call's total.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        state.terrain[idx(raft.x + dx, raft.y + dy, state.width)] = 'deep';
      }
    }
    state.units = state.units.filter((u) => u !== spy);
    raft.cargo = [spy];
    raft.voyage = { x: raft.x, y: raft.y, tx: raft.x + 1, ty: raft.y };
    actShip(state, raft, {
      odds: () => 1,
      siteScore: () => 0,
      caution: 0,
    });
    expect(SPY_TRACE.crossLanded, 'nobody got off').toBe(0);
    expect(raft.cargo?.length ?? 0, 'still aboard').toBe(1);
  });
});
