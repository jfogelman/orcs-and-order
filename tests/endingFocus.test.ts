// Section 230: a side with towns enough to build its works goes and learns how.
//
// The fourth situational branch in `chooseResearch`, and Jeremy's ruling of
// 2026-12-27 over two more entries in the Wandering Folk's priority list.
// Section 230 measured that the list, not the road, is what gates an ending:
// on the held-out set the Unbound learn 14.7 advances a game against the
// Wandering Folk's 17.4, with the same 44 eliminations per 108 and a road of
// 1035 against 700, and reach their ending advance 52% against 18%. Their
// list names theirs at 20 of 30; the Wandering Folk's names neither
// `nowhere-left-but-up` nor `caravan-building`, the stop before it.
//
// What is asserted here is the branch's **shape**, not its balance: that it
// fires for a side whose list would never ask, that the city floor shuts it,
// that it walks to a step that is actually researchable, and that it goes
// quiet for good once the advance is in.
//
// **The rule ships off**, so these tests turn it on. The one measurement
// there is came free from `tests/fixtures.test.ts`, which searches 25 seeds
// for a game reaching turn 299 with both original empires alive: without the
// branch the first seed gives one in 35 seconds, with it at a floor of three
// none of the 25 does. Both halves were run, because a red fixture after a
// change is not evidence until the baseline is measured too. That is a large
// dose and section 230's `SWEEP_FOCUS` is what prices it.
//
// The discriminating board matters, for `agentResearch.test.ts`'s reason. A
// side on its first turn studies cheap shared advances anyway, so a test run
// from a standing start measures nothing -- these boards hand the side the
// road up to its last stop, which is the only state in which the branch and
// the list disagree.
//
// **Section 231 turned `ENDING_LIST` off for this whole file, and the reason
// is the branch's epitaph.** That section put `caravan-building` and
// `nowhere-left-but-up` into the Wandering Folk's list, which is the last
// faction whose list omitted its own ending. With every ending listed, a list
// can only be dry once its ending is learned -- and `missingEndingTech`
// returns null the moment it is -- so the `afterList` branch, which sits
// *between* a dry list and the fallback, is unreachable by construction for
// all five factions.
//
// So these tests now describe the branch against the list as it stood before
// section 231, which is also the list the 216-game run was measured on. They
// are kept rather than deleted because `enabled` is the thing that would have
// to be flipped to revisit the branch, and a lever with no tests under it is
// worse than a dead end with them.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PERSONALITIES, runAiTurn } from '../src/ai/ai';
import { TECHS, TECHS_BY_ID } from '../src/model/techs';
import { foundCity } from '../src/sim/city';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import {
  ALT_VICTORY,
  ENDING_FOCUS,
  ENDING_LIST,
  missingEndingTech,
  wantsItsEnding,
} from '../src/sim/endings';
import { researchOrder } from '../src/sim/spying';
import type { FactionId, GameState, Player } from '../src/model/types';

const WAS = { ...ENDING_FOCUS };
const LIST_WAS = ENDING_LIST.enabled;
// The rule ships **off** -- see `ENDING_FOCUS.enabled` -- so every test below
// that exercises it has to turn it on, and one test asserts the default
// itself. Restored afterwards so a leak cannot make the next file's game a
// different game.
//
// `ENDING_LIST` goes off with it, for the reason in the header note: with
// section 231's two entries in the list the branch cannot be reached at all,
// so turning only `ENDING_FOCUS` on would measure the list instead and every
// assertion here would be about the wrong mechanism.
beforeEach(() => {
  ENDING_FOCUS.enabled = true;
  ENDING_FOCUS.afterList = true;
  ENDING_FOCUS.minCities = 3;
  ENDING_LIST.enabled = false;
});
afterEach(() => {
  Object.assign(ENDING_FOCUS, WAS);
  ENDING_LIST.enabled = LIST_WAS;
});

const endingOf = (faction: FactionId) =>
  TECHS.find((t) => t.faction === faction && t.flags.includes('ending'))!;

/** Every advance needed to learn one, itself included. */
function road(id: string): string[] {
  const seen = new Set<string>();
  const walk = (at: string) => {
    if (seen.has(at)) return;
    const t = TECHS_BY_ID[at];
    if (!t) return;
    seen.add(at);
    for (const p of t.prereqs) walk(p);
  };
  walk(id);
  return [...seen];
}

/**
 * A side alone on grass with `towns` towns, nobody to exorcise and no money.
 *
 * **Not "nothing to sail to".** Section 230's trace found that a fresh side on
 * a board of solid grass still answers `boat` and studies `mapmaking`, because
 * `passageWanted` is about somewhere it wants to reach rather than about water
 * it can see. What shuts that branch in these tests is that every board below
 * has already learned `mapmaking`, so no carrier advance is left to find.
 * `tests/researchTrace.test.ts` switches `NAVAL` off instead and says why.
 */
function board(
  faction: FactionId,
  knows: string[],
  towns = 3,
): { state: GameState; them: Player } {
  const state = createGame({
    seed: 11,
    width: 30,
    height: 20,
    barbarians: false,
    playerFaction: 'orc',
    opponents: [faction],
  });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  const them = state.players[1];
  for (let i = 0; i < towns; i++) {
    const city = foundCity(state, spawnUnit(state, them.id, 'peasant', 6 + i * 5, 10))!;
    city.size = 4;
  }
  state.units.length = 0;
  them.gold = 0;
  them.techs = [...new Set([...them.techs, ...knows])];
  them.researching = null;
  them.beakers = 0;
  return { state, them };
}

/** The order the AI really walks, section 195's hoist included. */
const listOf = (faction: FactionId) =>
  researchOrder(PERSONALITIES[faction].techPriority, faction);

/** Their whole priority list and their whole road bar the last stop. */
function allBarTheEnding(faction: FactionId): string[] {
  const id = endingOf(faction).id;
  return [...listOf(faction), ...road(id)].filter((x) => x !== id);
}

describe('the ending branch, section 230', () => {
  it('sends the Wandering Folk after an advance their list never names', () => {
    const { state, them } = board('wandering', allBarTheEnding('wandering'));
    runAiTurn(state, them.id);
    expect(them.researching).toBe('nowhere-left-but-up');

    // The same board with the branch switched off, which is the game as it was
    // before this section: the list is exhausted, the fallback takes the
    // cheapest thing available, and at 200 base the ending is the dearest
    // advance on their tree. **This half is what the rule changes**, and it is
    // asserted here rather than left to a stash so the pair cannot drift.
    ENDING_FOCUS.enabled = false;
    const off = board('wandering', allBarTheEnding('wandering'));
    runAiTurn(off.state, off.them.id);
    expect(off.them.researching).not.toBe('nowhere-left-but-up');
  });

  it('does not fire below the town floor, so a dying side is left alone', () => {
    const { state, them } = board('wandering', allBarTheEnding('wandering'), 2);
    expect(wantsItsEnding(state, them)).toBe(false);
    runAiTurn(state, them.id);
    expect(them.researching).not.toBe('nowhere-left-but-up');
  });

  it('fires at exactly the floor and not one town below it', () => {
    const knows = allBarTheEnding('wandering');
    ENDING_FOCUS.minCities = 4;
    expect(wantsItsEnding(board('wandering', knows, 3).state, board('wandering', knows, 3).them)).toBe(
      false,
    );
    const at = board('wandering', knows, 4);
    expect(wantsItsEnding(at.state, at.them)).toBe(true);
  });

  it('ships off, and is shut by its own lever and by the endings being off', () => {
    // The shipped default, read before `beforeEach`'s override is undone --
    // asserted off the captured copy so this says what `endings.ts` says.
    expect(WAS.enabled).toBe(false);
    expect(WAS.minCities).toBe(3);
    // Below the list is the only version worth measuring, so it is the
    // shape the field ships in; `enabled` is what holds it back.
    expect(WAS.afterList).toBe(true);

    const knows = allBarTheEnding('wandering');
    const { state, them } = board('wandering', knows);
    expect(wantsItsEnding(state, them)).toBe(true);

    ENDING_FOCUS.enabled = false;
    expect(wantsItsEnding(state, them)).toBe(false);
    ENDING_FOCUS.enabled = true;

    ALT_VICTORY.enabled = false;
    try {
      expect(wantsItsEnding(state, them)).toBe(false);
    } finally {
      ALT_VICTORY.enabled = true;
    }
  });

  it('goes quiet for good once the advance is learned', () => {
    const id = endingOf('wandering').id;
    const { state, them } = board('wandering', [...allBarTheEnding('wandering'), id]);
    expect(missingEndingTech(them)).toBeNull();
    expect(wantsItsEnding(state, them)).toBe(false);
  });
});

describe('what the branch asks for, section 230', () => {
  it('names the stop before the last one when that is what is missing', () => {
    // Everything on their list, and everything on the road except
    // `caravan-building` and the ending: the list is dry, so the branch is
    // reached, and the ending is two steps off -- asking for it would name
    // something `researchableTechs` will not offer and the branch would fall
    // through, which is section 194's bug and the reason for the walk.
    const knows = [...listOf('wandering'), ...road('nowhere-left-but-up')].filter(
      (x) => x !== 'caravan-building' && x !== 'nowhere-left-but-up',
    );
    const { state, them } = board('wandering', knows);
    expect(missingEndingTech(them)).toBe('caravan-building');
    runAiTurn(state, them.id);
    expect(them.researching).toBe('caravan-building');
  });

  it('is the position, not the branch, that decides who it reaches', () => {
    // The matched pair the whole section comes down to, on one board and one
    // turn. The side's list still has `tier-slinger` to offer, which is the
    // state four sides in five are in for nearly every decision they make.
    const knows = road('nowhere-left-but-up').filter((x) => x !== 'nowhere-left-but-up');

    // Below the list: the list answers and the ending waits. This is the arm.
    ENDING_FOCUS.afterList = true;
    const below = board('wandering', knows);
    runAiTurn(below.state, below.them.id);
    expect(below.them.researching).not.toBe('nowhere-left-but-up');
    expect(listOf('wandering')).toContain(below.them.researching!);

    // In front of the list: the branch answers and the list waits. This is the
    // version measured over 324 games, which reached every side equally and
    // took sixteen games to the Kingdom.
    ENDING_FOCUS.afterList = false;
    const front = board('wandering', knows);
    runAiTurn(front.state, front.them.id);
    expect(front.them.researching).toBe('nowhere-left-but-up');
  });

  it('walks a side with nothing learned to a step it can start today', () => {
    for (const faction of ['orc', 'human', 'hivekin', 'wandering', 'unbound'] as const) {
      const { them } = board(faction, []);
      const next = missingEndingTech(them);
      expect(next, faction).not.toBeNull();
      // Startable now: every prerequisite already in hand.
      expect(TECHS_BY_ID[next!].prereqs.every((p) => them.techs.includes(p)), faction).toBe(true);
    }
  });

  it('reads the ending flag, so it covers a faction nobody listed', () => {
    // The whole point of the branch over two list entries. Every side gets an
    // answer here; only four of five have the advance in their own list.
    for (const faction of ['orc', 'human', 'hivekin', 'wandering', 'unbound'] as const) {
      expect(endingOf(faction), faction).toBeTruthy();
    }
    const listed = researchOrder(PERSONALITIES.wandering.techPriority, 'wandering');
    expect(listed).not.toContain('nowhere-left-but-up');
  });
});
