// Section 206: how many of a side's agents go abroad.
//
// The thing worth guarding is the **order**, not the count: the most senior
// hidden agent first if any is hidden, else the most senior outright, which is
// what sections 136 and 138 describe agent for agent. The game shipped at 1
// and ships at 2 since 206, and the order is the same ladder at both -- so the
// cases below that are about the order set `SPY.abroad` themselves rather than
// leaning on whatever the default happens to be this month.
//
// These ask `agentsAbroad` directly rather than inferring the answer from who
// walked home afterwards. A test that reads the outcome back out of the units
// ends up asserting its own fixture.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { SPY } from '../src/sim/spying';
import { agentsAbroad } from '../src/ai/ai';
import type { GameState, Unit } from '../src/model/types';

function board(): GameState {
  const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  return state;
}

// The Horde's two agent tiers. A *hidden* agent is a unit type (`nobody`),
// not a disguised `skulker` -- disguise is the other tier entirely, and
// `goesUnseen` reads `unitType(u.type).hidden`. Getting this wrong is how the
// first draft of these tests "passed" while testing nothing about ghosts.
const SEEN = 'skulker';
const GHOST = 'nobody';

/** Agents of ours, spawned in id order so seniority is the spawn order. */
function agents(state: GameState, n: number, type: string = SEEN): Unit[] {
  const out: Unit[] = [];
  for (let i = 0; i < n; i++) out.push(spawnUnit(state, 0, type, 10 + i * 2, 10));
  for (let i = 1; i < out.length; i++) {
    expect(out[i - 1].id, 'the fixture assumes id order is spawn order').toBeLessThan(out[i].id);
  }
  return out;
}

const ids = (us: Unit[]) => us.map((u) => u.id);

describe('section 206: which agents go abroad', () => {
  let saved: number;
  beforeEach(() => {
    saved = SPY.abroad;
  });
  afterEach(() => {
    SPY.abroad = saved;
  });

  // Section 206 measured 1 against 2 and 3 on 324 games and shipped 2: reads
  // up 51% and 61% on the two seed sets, wins flat. A change here is a change
  // to every game, so it is pinned rather than left to be noticed.
  it('ships at two, since section 206 measured it', () => {
    expect(SPY.abroad).toBe(2);
  });

  it('sends the most senior agent when none is hidden', () => {
    const state = board();
    SPY.abroad = 1;
    const [first, second, third] = agents(state, 3);
    expect(ids(agentsAbroad(state, 0))).toEqual([first.id]);
    expect(ids(agentsAbroad(state, 0))).not.toContain(second.id);
    expect(ids(agentsAbroad(state, 0))).not.toContain(third.id);
  });

  it('prefers a hidden agent over a senior visible one, as 138 requires', () => {
    const state = board();
    SPY.abroad = 1;
    const [senior] = agents(state, 2);
    const [ghost] = agents(state, 1, GHOST);
    expect(senior.id, 'the ghost is the junior one').toBeLessThan(ghost.id);
    expect(
      ids(agentsAbroad(state, 0)),
      'the junior ghost goes, because the walk in is already paid for',
    ).toEqual([ghost.id]);
    expect(ids(agentsAbroad(state, 0))).not.toContain(senior.id);
  });

  it('at two, takes the ghost and then the most senior visible one', () => {
    const state = board();
    const [senior, middle] = agents(state, 2);
    const [ghost] = agents(state, 1, GHOST);
    void middle;
    SPY.abroad = 2;
    expect(ids(agentsAbroad(state, 0))).toEqual([ghost.id, senior.id]);
    expect(ids(agentsAbroad(state, 0))).not.toContain(middle.id);
  });

  it('puts every ghost out before any visible agent', () => {
    const state = board();
    const [a, b] = agents(state, 2);
    const [c, d] = agents(state, 2, GHOST);
    SPY.abroad = 3;
    expect(ids(agentsAbroad(state, 0))).toEqual([c.id, d.id, a.id]);
    expect(ids(agentsAbroad(state, 0))).not.toContain(b.id);
  });

  it('asks for more than it has without complaint', () => {
    const state = board();
    const two = agents(state, 2);
    SPY.abroad = 5;
    expect(ids(agentsAbroad(state, 0))).toEqual(ids(two));
  });

  it('a side holding one agent is unchanged at every setting', () => {
    // The claim the docblock makes, so it should fail if that stops being true.
    for (const n of [1, 2, 5]) {
      const state = board();
      const [only] = agents(state, 1);
      SPY.abroad = n;
      expect(ids(agentsAbroad(state, 0)), `abroad=${n}`).toEqual([only.id]);
    }
  });

  it('never stands every agent down, whatever the setting', () => {
    // Without the `Math.max(1, ...)` a zero would send nobody and quietly turn
    // the feature off while the sweep still reported an arm for it.
    const state = board();
    const [first] = agents(state, 2);
    for (const n of [0, -1]) {
      SPY.abroad = n;
      expect(ids(agentsAbroad(state, 0)), `abroad=${n} must still send one`).toEqual([first.id]);
    }
  });

  it('counts only this side, and only agents', () => {
    const state = board();
    const [mine] = agents(state, 1);
    spawnUnit(state, 1, SEEN, 20, 10); // theirs
    spawnUnit(state, 0, 'footman', 11, 11); // ours, not an agent
    SPY.abroad = 4;
    expect(ids(agentsAbroad(state, 0))).toEqual([mine.id]);
  });
});
