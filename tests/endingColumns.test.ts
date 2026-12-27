import { describe, expect, it } from 'vitest';
import { createGame } from '../src/sim/gamestate';
import { endingRoadOf, endingWorksOf } from '../tools/sweep';
import { endingFor, endingWorks } from '../src/sim/endings';
import { TECHS } from '../src/model/techs';
import type { City, GameState } from '../src/model/types';

/**
 * Section 227: the sweep's `road` and `works` columns, at the capture.
 *
 * These exist as their own file because the report test cannot reach them.
 * It hand-builds outcomes, so it exercises `meanPerSide` -- which already
 * skipped `undefined` before any of this was written -- and the first test
 * written for the conditional passed against code that did not have it. The
 * rule that caught it is the house one: run a new test against the old code
 * and watch it fail, or it is not testing what its name says.
 */
function game(): GameState {
  const state = createGame({ seed: 20260913, width: 30, height: 20 });
  state.units.length = 0;
  state.cities.length = 0;
  state.terrain.fill('grass');
  return state;
}

/** Give `owner` a city, so they count as still in the game. */
function town(state: GameState, owner: number, x: number, buildings: string[] = []): City {
  const c: City = {
    id: state.cities.length + 1, owner, name: `T${owner}`, x, y: 4, size: 4,
    food: 0, shields: 0, buildings: [...buildings], producing: { kind: 'coin' },
    workedTiles: [], disorder: false, foundedTurn: 1,
  };
  state.cities.push(c);
  return c;
}

/** The advance that opens a faction's works, the way the sweep finds it. */
function advanceFor(state: GameState, id: number): string {
  const kind = endingFor(state.players[id].faction)!;
  const works = endingWorks(kind).map((w) => w.id);
  return TECHS.find((x) => x.buildings.some((b) => works.includes(b)))!.id;
}

describe('the sweep ending columns', () => {
  it('is undefined for a side that holds no city, not zero', () => {
    const state = game();
    // Nobody has a town, so neither column is defined for anyone.
    expect(endingRoadOf(state, 0), 'the road').toBeUndefined();
    expect(endingWorksOf(state, 0), 'and the works').toBeUndefined();
  });

  it('is zero, not undefined, for a surviving side that never learned it', () => {
    const state = game();
    town(state, 0, 4);
    state.players[0].techs = state.players[0].techs.filter(
      (t) => t !== advanceFor(state, 0),
    );
    expect(endingRoadOf(state, 0)).toBe(0);
  });

  it('is one once the side has learned its own opening advance', () => {
    const state = game();
    town(state, 0, 4);
    state.players[0].techs.push(advanceFor(state, 0));
    expect(endingRoadOf(state, 0)).toBe(1);
  });

  it('counts the works standing, and stops counting when the last city goes', () => {
    const state = game();
    const kind = endingFor(state.players[0].faction)!;
    const [first] = endingWorks(kind);
    town(state, 0, 4, [first.id]);
    expect(endingWorksOf(state, 0), 'one work up').toBe(1);
    state.cities.length = 0;
    expect(endingWorksOf(state, 0), 'and nothing to say once they are gone').toBeUndefined();
  });

  it('is the difference between dying early and never researching', () => {
    // The two readings a flat mean would collapse into one number.
    const died = game();
    const lived = game();
    town(lived, 0, 4);
    lived.players[0].techs = lived.players[0].techs.filter(
      (t) => t !== advanceFor(lived, 0),
    );
    expect(endingRoadOf(died, 0), 'eliminated: no opinion').toBeUndefined();
    expect(endingRoadOf(lived, 0), 'alive and never learned it: a real zero').toBe(0);
  });
});
