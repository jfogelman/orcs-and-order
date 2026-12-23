// Section 212: a side that cannot reach anybody stops paying for the agent
// that would have gone there.
//
// Section 198 left three destinations for a stranded agent's turn. 199/208
// sent it home (4,155 sweeps, nobody caught) and 209 put it on a boat (78
// landings, no more reads). This is the third and the only one never built:
// do not buy the agent. The payoff is hammers, which is why the two nulls
// above do not settle it -- every other rung in the arc was priced in reports.
//
// These tests cover the detector, the want that reads it, and the three
// counters, because section 203 shipped a lever whose reach was one agent in
// twenty and section 207's index skipped 98.9% of its comparisons. The reach
// figure has to be countable before an arm is paid for.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { anyApproachable } from '../src/ai/reach';
import { wantedHere } from '../src/ai/wants';
import { buildOptions } from '../src/sim/city';
import { SPY, SPY_TRACE } from '../src/sim/spying';
import { idx } from '../src/engine/grid';
import type { GameState } from '../src/model/types';

/**
 * Our town and one rival town, both on grass, everything explored.
 *
 * `gap` cuts a channel of deep water down the middle when asked, which is the
 * only thing that distinguishes stranded from merely distant: `anyApproachable`
 * reads static terrain and nothing else.
 */
function board(opts: { gap?: boolean; explored?: boolean } = {}): GameState {
  const state = createGame({ seed: 23, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(opts.explored === false ? 0 : 1);
    p.visible.fill(0);
  }
  foundCity(state, spawnUnit(state, 0, 'peasant', 6, 12));
  foundCity(state, spawnUnit(state, 1, 'peasant', 34, 12));
  state.units.length = 0;
  if (opts.gap) {
    for (let y = 0; y < state.height; y++) {
      for (let x = 20; x <= 22; x++) state.terrain[idx(x, y, state.width)] = 'deep';
    }
  }
  return state;
}

/** The shipped default, read at import before any test resets the lever. */
const SHIPPED = SPY.strandedWants;

/** The advance that puts a cheap agent in the yard. */
function knowsAgents(state: GameState): GameState {
  state.players[0].techs.push('someone-elses-business');
  return state;
}

describe('section 212: the detector', () => {
  it('says a rival town on our own landmass is reachable', () => {
    expect(anyApproachable(board(), 0)).toBe(true);
  });

  it('says a rival town across deep water is not', () => {
    expect(anyApproachable(board({ gap: true }), 0)).toBe(false);
  });

  it('counts a town it has not found yet as out of reach', () => {
    // The town is on our own ground and perfectly walkable, but this side has
    // not explored it and the detector answers from the explored map. So early
    // reads the same as stranded, and that is most of the ~394 yard decisions
    // a game the shipped rule holds: it defers the agent rather than denying
    // it, and the yard buys one on the turn a reachable town is found.
    const state = board({ explored: false });
    expect(anyApproachable(state, 0)).toBe(false);
    state.players[0].explored.fill(1);
    expect(anyApproachable(state, 0)).toBe(true);
  });

  it('reads terrain and never units', () => {
    // A ring packed with somebody else's garrison is still approachable: that
    // case is discovered by walking there, because an AI that routes around
    // soldiers it has not seen is cheating.
    const state = board();
    const town = state.cities.find((c) => c.owner === 1)!;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        spawnUnit(state, 1, 'footman', town.x + dx, town.y + dy);
      }
    }
    expect(anyApproachable(state, 0)).toBe(true);
  });
});

describe('section 212: the want that reads it', () => {
  it('ships on, at nought', () => {
    // Read before `beforeEach` touches it: the 216-game run of 2026-12-23 put
    // this lever in the shipped game, so a side with nowhere to walk stops
    // buying the agent by default.
    expect(SHIPPED).toBe(0);
  });

  beforeEach(() => {
    SPY.strandedWants = undefined;
    SPY_TRACE.strandedAsked = 0;
    SPY_TRACE.strandedYards = 0;
    SPY_TRACE.strandedHeld = 0;
  });

  /** What `wantedHere` is asked, from the one yard this side has. */
  function ask(state: GameState) {
    const city = state.cities.find((c) => c.owner === 0)!;
    return wantedHere(state, state.players[0], buildOptions(state, city));
  }

  it('is off until a number is set, and asks nothing when off', () => {
    ask(board({ gap: true }));
    expect(SPY_TRACE.strandedAsked, 'the rule was never consulted').toBe(0);
  });

  it('counts the question and the stranding apart', () => {
    SPY.strandedWants = 0;
    ask(board());
    expect([SPY_TRACE.strandedAsked, SPY_TRACE.strandedYards]).toEqual([1, 0]);
    ask(board({ gap: true }));
    expect([SPY_TRACE.strandedAsked, SPY_TRACE.strandedYards]).toEqual([2, 1]);
  });

  it('holds a build only when the lowered want is already met', () => {
    SPY.strandedWants = 0;
    // No agents at all: at a want of nought the side is at its target, so the
    // build this would otherwise have made is the one held.
    ask(knowsAgents(board({ gap: true })));
    expect(SPY_TRACE.strandedHeld, 'nothing built, and that is the point').toBe(1);
  });

  it('does not hold anything on ground it can walk', () => {
    SPY.strandedWants = 0;
    ask(knowsAgents(board()));
    expect(SPY_TRACE.strandedHeld).toBe(0);
  });

  it('does not count a side that could not have built one anyway', () => {
    // The advance is the gate, and `wantedHere` would have tagged this
    // decision `blocked` rather than `live`. Counting it as held is section
    // 211's counter overstating its own reach, which it did sixfold for a
    // whole pull request.
    SPY.strandedWants = 0;
    ask(board({ gap: true }));
    expect(SPY_TRACE.strandedYards, 'still stranded').toBe(1);
    expect(SPY_TRACE.strandedHeld, 'but nothing was going to be built').toBe(0);
  });

  it('never raises the want above the shipped one', () => {
    // A mis-set lever must only ever buy fewer agents. 99 is nonsense and has
    // to behave as `aiWants`.
    SPY.strandedWants = 99;
    const state = knowsAgents(board({ gap: true }));
    const city = state.cities.find((c) => c.owner === 0)!;
    wantedHere(state, state.players[0], buildOptions(state, city));
    expect(SPY_TRACE.strandedYards, 'it was stranded').toBe(1);
    expect(SPY_TRACE.strandedHeld, 'but nothing was held back').toBe(0);
  });
});
