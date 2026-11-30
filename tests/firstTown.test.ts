// Section 190: a side down to one town puts the settler before the garrison.
//
// Sections 185-189 measured the Wandering Folk's problem as a race rather than
// a shortage: a one-town latecomer earns 3.6 shields a turn net (a settler in
// seven turns of production), expansion takes about a third of its decisions
// so the first settler is twenty to thirty turns of calendar away, and a game
// that ends in elimination gives it a median of thirty to thirty-six turns
// from arriving.
//
// The thing worth testing hardest is the **gate**, not the reorder: the step
// has to stop applying the moment the side has a second town or a settler
// already walking, or a one-town side asks for settlers it will never use and
// a two-town side never builds a defender again.
import { describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { AI_TUNING, PERSONALITIES, chooseProduction } from '../src/ai/ai';
import { TECHS } from '../src/model/techs';
import type { City, GameState } from '../src/model/types';

function board(): { state: GameState; town: City } {
  const state = createGame({ seed: 29, width: 30, height: 20, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
    p.techs = TECHS.map((t) => t.id);
  }
  const town = foundCity(state, spawnUnit(state, 0, 'peon', 10, 10))!;
  // **Size two, because a size-one town is offered no settler at all.**
  // `SETTLER.minCitySize` is 2, so below it `buildOptions` filters settlers
  // out and there is nothing for an ordering to reorder -- which is a fact
  // about this feature worth stating in its own test file, since the first
  // cut of this board was size one and the lever simply could not fire.
  town.size = 2;
  // Nothing standing anywhere, so the garrison step is the one that would
  // otherwise answer: that is the whole point of the ordering.
  state.units.length = 0;
  return { state, town };
}

const pick = (state: GameState, town: City) =>
  chooseProduction(state, town, PERSONALITIES.orc);

function withLever<T>(on: boolean, body: () => T): T {
  const was = AI_TUNING.firstTownExpandsFirst;
  AI_TUNING.firstTownExpandsFirst = on;
  try {
    return body();
  } finally {
    AI_TUNING.firstTownExpandsFirst = was;
  }
}

describe('a side down to one town', () => {
  it('builds a defender first in the shipped game', () => {
    const { state, town } = board();
    const choice = withLever(false, () => pick(state, town));
    expect(choice.kind).toBe('unit');
    // Whatever the cheapest defender is, it is not the settler.
    expect(choice).not.toEqual(expect.objectContaining({ id: 'peon' }));
  });

  it('builds the settler first with the lever on', () => {
    const { state, town } = board();
    const choice = withLever(true, () => pick(state, town));
    expect(choice).toEqual({ kind: 'unit', id: 'peon' });
  });

  it('goes back to the ordinary order once there is a second town', () => {
    const { state, town } = board();
    foundCity(state, spawnUnit(state, 0, 'peon', 16, 10));
    state.units.length = 0;
    const choice = withLever(true, () => pick(state, town));
    // Two towns and no garrison anywhere: the gate is shut and step 1 answers.
    expect(choice).not.toEqual({ kind: 'unit', id: 'peon' });
  });

  it('does not ask for a second settler while one is still walking', () => {
    const { state, town } = board();
    spawnUnit(state, 0, 'peon', 12, 12);
    const choice = withLever(true, () => pick(state, town));
    expect(choice).not.toEqual({ kind: 'unit', id: 'peon' });
  });

  it('leaves everybody else alone', () => {
    const { state, town } = board();
    // A side with towns to spare is not what this is for, and the lever must
    // not reach it: the gate is `cities <= 1`, not the faction.
    for (const [x, y] of [[16, 10], [16, 16], [10, 16]]) {
      foundCity(state, spawnUnit(state, 0, 'peon', x, y));
    }
    state.units.length = 0;
    const on = withLever(true, () => pick(state, town));
    const off = withLever(false, () => pick(state, town));
    expect(on).toEqual(off);
  });
});
