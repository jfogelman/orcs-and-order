// Section 195: the pair moves up the priority lists together, or not at all.
//
// Section 194 built a situational branch that front-ran the advance unlocking
// an agent, measured it over 216 games, and found the thing it had not thought
// about: both gold sinks test the `turning` flag, which comes from the *next*
// advance in the chain, and that one stayed where it was written. The Hive got
// its agent 81 turns earlier and its authority to spend two turns later.
//
// So this lever moves both, and the assertions below are about the property
// that failure taught: whatever else `researchOrder` does, the licence must
// still follow the key, and the list must otherwise be the list.
import { describe, expect, it } from 'vitest';
import { createGame } from '../src/sim/gamestate';
import { PERSONALITIES, runAiTurn } from '../src/ai/ai';
import { SINK_PAIR, SPY, researchOrder } from '../src/sim/spying';
import type { GameState, Player } from '../src/model/types';

function withLevers<T>(over: Partial<typeof SPY>, body: () => T): T {
  const was = { ...SPY };
  Object.assign(SPY, over);
  try {
    return body();
  } finally {
    Object.assign(SPY, was);
  }
}

/** A side that knows nothing yet, with a town, so research runs at all. */
function board(): { state: GameState; them: Player } {
  const state = createGame({
    seed: 11,
    width: 30,
    height: 20,
    barbarians: false,
    playerFaction: 'orc',
    opponents: ['hivekin'],
  });
  state.terrain.fill('grass');
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  const them = state.players[1];
  them.researching = null;
  return { state, them };
}

// Section 232 made `researchOrder`'s second argument required. Every call in
// this file passes `null` on purpose: these are tests of section 195's splice,
// and `null` says the list is being read as a list rather than as some side's
// own. A faction here would make them quietly depend on `ENDING_HOIST` too,
// and a hoist arm would start failing tests that are not about it.
describe('the espionage pair in the priority lists', () => {
  it('is the written list when the lever is off, by identity', () => {
    // `null` is no longer the default -- 5 shipped after the 324-game ladder --
    // so this says so out loud. It is still the escape hatch an arm uses to
    // ask for the written order, and it has to cost nothing when it does.
    for (const p of Object.values(PERSONALITIES)) {
      const same = withLevers({ aiListAt: null }, () => researchOrder(p.techPriority, null));
      expect(same).toBe(p.techPriority);
    }
  });

  it('ships at five, which is as low as the prerequisite allows', () => {
    expect(SPY.aiListAt).toBe(5);
    for (const [name, p] of Object.entries(PERSONALITIES)) {
      const moved = researchOrder(p.techPriority, null);
      expect(moved.indexOf(SINK_PAIR[0]), `${name} at the shipped position`).toBe(5);
      expect(moved.indexOf(SINK_PAIR[1]), `${name} keeps the licence second`).toBe(6);
      // And `mapmaking` is still ahead of them, or the walk steps over both.
      expect(moved.indexOf('mapmaking'), `${name} keeps the prereq first`).toBeLessThan(5);
    }
  });

  it('is late in every list as written, which is the finding being acted on', () => {
    for (const [name, p] of Object.entries(PERSONALITIES)) {
      const key = p.techPriority.indexOf(SINK_PAIR[0]);
      const licence = p.techPriority.indexOf(SINK_PAIR[1]);
      expect(key, `${name} should list the agent advance`).toBeGreaterThan(-1);
      expect(licence, `${name} should list the licence`).toBeGreaterThan(-1);
      // 14th at the earliest, of lists 26 to 35 long. If a later section moves
      // these by hand, this test is the one that should start failing.
      expect(key, `${name} lists the agent advance early now`).toBeGreaterThan(12);
      expect(licence, `${name} should keep the licence behind the key`).toBe(key + 1);
    }
  });

  it('moves both, keeps them adjacent, and keeps the licence second', () => {
    for (const p of Object.values(PERSONALITIES)) {
      const moved = withLevers({ aiListAt: 6 }, () => researchOrder(p.techPriority, null));
      expect(moved.indexOf(SINK_PAIR[0])).toBe(6);
      expect(moved.indexOf(SINK_PAIR[1])).toBe(7);
      expect(moved).toHaveLength(p.techPriority.length);
      expect([...moved].sort()).toEqual([...p.techPriority].sort());
    }
  });

  it('leaves the rest of the list in its own order', () => {
    const list = PERSONALITIES.hivekin.techPriority;
    const moved = withLevers({ aiListAt: 4 }, () => researchOrder(list, null));
    const others = (xs: string[]) => xs.filter((id) => !SINK_PAIR.includes(id));
    expect(others(moved)).toEqual(others(list));
  });

  it('clamps a position past the end instead of dropping the pair', () => {
    const list = PERSONALITIES.wandering.techPriority;
    const moved = withLevers({ aiListAt: 999 }, () => researchOrder(list, null));
    expect(moved).toHaveLength(list.length);
    expect(moved.slice(-2)).toEqual(SINK_PAIR);
  });

  it('cannot be put ahead of its own prerequisite, and is not', () => {
    // **The trap this lever has, found by the test below failing at 0.** The
    // walk skips an advance it cannot start, so the pair at position 0 is two
    // entries the side steps straight over -- `someone-elses-business` needs
    // `mapmaking` and nothing has taught it yet. Moving the pair up buys
    // nothing unless `mapmaking` is still ahead of it.
    //
    // It is, in all five lists, and by a wide margin. Asserted so that a later
    // list edit which moves `mapmaking` down cannot quietly make a measured
    // position meaningless.
    for (const [name, p] of Object.entries(PERSONALITIES)) {
      const prereq = withLevers({ aiListAt: null }, () =>
        researchOrder(p.techPriority, null),
      ).indexOf('mapmaking');
      expect(prereq, `${name} should list mapmaking`).toBeGreaterThan(-1);
      expect(prereq, `${name} keeps mapmaking early`).toBeLessThan(5);
    }
  });

  it('changes what a side actually studies, which is the whole of 195', () => {
    // The discriminating board is a side that already has the prerequisite,
    // for the same reason as section 194's: before that, every arm studies
    // `mapmaking` and the lever is invisible.
    const { state, them } = board();
    them.techs = [...them.techs, 'mapmaking'];
    const first = (at: number | null) =>
      withLevers({ aiListAt: at }, () => {
        them.researching = null;
        runAiTurn(state, them.id);
        return them.researching;
      });
    // Position 0 and not the arm's own value, because the walk takes the
    // first *researchable* entry: at 5 the answer is whatever entry 0 is, and
    // the lever would be invisible again for a reason that has nothing to do
    // with it.
    expect(first(0)).toBe(SINK_PAIR[0]);
    // Written as it ships, the Hive's walk reaches this 20th and studies
    // something else for most of the game.
    expect(first(null)).not.toBe(SINK_PAIR[0]);
  });
});
