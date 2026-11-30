// Section 194: a side with a hoard and no agent researches the way to one.
//
// Section 193 measured the gate. Both gold sinks in the game need an agent
// abroad, every cheap agent arrives on one advance, and that advance sits at
// list position 16 to 20 of 26 to 35 -- which a side learning 13 to 21
// advances in a whole game reaches at the end of it or never.
//
// (Section 193 said the advance was in no list at all, and section 194 was
// built on that. It is in all five. The measured turns are unaffected; the
// correction is in the queue.)
//
// What is asserted here is the **consequence**: the side picks the advance it
// needs rather than what it would otherwise have picked, and stops the moment
// any one of the three conditions fails.
//
// The discriminating board matters. A fresh side studies `mapmaking` anyway,
// so a test run from turn one measures nothing -- it was written that way
// first, and the failure is what found the real flaw: a helper that returns
// only the unlock can name an advance that is not researchable yet, and the
// branch then falls through. See `missingAgentTech`.
import { describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { runAiTurn } from '../src/ai/ai';
import { SPY, missingAgentTech, wantsAnAgentBadly } from '../src/sim/spying';
import type { GameState, Player } from '../src/model/types';

/** A side with one town, a purse, and nothing learned beyond the start. */
function board(knows: string[] = []): { state: GameState; them: Player } {
  const state = createGame({
    seed: 9,
    width: 30,
    height: 20,
    barbarians: false,
    playerFaction: 'orc',
    opponents: ['human'],
  });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  const them = state.players[1];
  const city = foundCity(state, spawnUnit(state, them.id, 'peasant', 15, 10))!;
  city.size = 4;
  state.units.length = 0;
  them.gold = 500;
  them.techs = [...them.techs, ...knows];
  them.researching = null;
  return { state, them };
}

function withLevers<T>(over: Partial<typeof SPY>, body: () => T): T {
  const was = { ...SPY };
  Object.assign(SPY, over);
  try {
    return body();
  } finally {
    Object.assign(SPY, was);
  }
}

/** What this side starts studying, with the rule on or off. */
function studies(on: boolean, state: GameState, them: Player): string | null {
  return withLevers({ aiResearches: on }, () => {
    them.researching = null;
    runAiTurn(state, them.id);
    return them.researching;
  });
}

describe('a side with a hoard and no agent', () => {
  it('names the next step on the chain, not the unlock it cannot start', () => {
    // From the start, two steps away: the answer is the step it can begin.
    const fresh = board();
    expect(missingAgentTech(fresh.them)).toBe('mapmaking');

    // One step away.
    const nearly = board(['mapmaking']);
    expect(missingAgentTech(nearly.them)).toBe('someone-elses-business');

    // And once an agent is buildable there is nothing left to ask for -- the
    // 55-shield tier has its own advance and this does not want it.
    const done = board(['mapmaking', 'someone-elses-business']);
    expect(missingAgentTech(done.them)).toBeNull();
  });

  it('wants one only when all three conditions hold', () => {
    const { state, them } = board(['mapmaking']);
    // The rule ships off until the arm, so the condition tests ask it on.
    const wants = () =>
      withLevers({ aiResearches: true }, () => wantsAnAgentBadly(state, them));
    expect(wants()).toBe(true);
    // And off is what ships, so the bare call is false.
    expect(wantsAnAgentBadly(state, them)).toBe(false);

    them.gold = SPY.aiHoard - 1;
    expect(wants()).toBe(false);
    them.gold = 500;

    // Counted as units, not as the advance: a side holding an agent does not
    // qualify, and a side that knows the advance and lost its agents does.
    const spy = spawnUnit(state, them.id, 'factor', 15, 11);
    expect(wants()).toBe(false);
    state.units = state.units.filter((u) => u.id !== spy.id);
    expect(wants()).toBe(true);

    withLevers({ aiResearches: false }, () => {
      expect(wantsAnAgentBadly(state, them)).toBe(false);
    });
  });

  it('changes what a hoarding side studies, which is the whole of 194', () => {
    // `mapmaking` known, so the agent advance is the next step and the side
    // has to choose between it and its own priority list.
    const { state, them } = board(['mapmaking']);
    const on = studies(true, state, them);
    const off = studies(false, state, them);

    expect(on).toBe('someone-elses-business');
    // The line that makes this about the rule: left to itself it studies
    // something else, because the advance sits twenty entries down the list
    // and the walk has not reached it.
    expect(off).not.toBe('someone-elses-business');
  });

  it('leaves a side with no hoard exactly as it was', () => {
    const { state, them } = board(['mapmaking']);
    them.gold = 0;
    expect(studies(true, state, them)).toBe(studies(false, state, them));
  });

  it('goes back to the list the moment an agent is buildable', () => {
    const { state, them } = board(['mapmaking', 'someone-elses-business']);
    expect(
      withLevers({ aiResearches: true }, () => wantsAnAgentBadly(state, them)),
    ).toBe(false);
    expect(studies(true, state, them)).toBe(studies(false, state, them));
  });
});
