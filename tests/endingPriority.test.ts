// Section 230: the road is not what gates an ending. The list is.
//
// Section 229 asked why a side on a *longer* road learns its ending advance
// more than twice as often, and offered two candidates: the research economy,
// and the AI's choice of what to study. They are separable and this file is
// the second one.
//
// The Unbound's road is 1035 beakers and the Wandering Folk's is 700. On the
// held-out set the Unbound learn **14.7** advances a game against the
// Wandering Folk's **17.4**, with the same 44 eliminations per 108 -- so the
// Unbound are poorer, not richer -- and they reach their ending advance 52%
// of the time against 18%. The economy is not the cause.
//
// What differs is where each side's own `techPriority` list asks for it:
//
//   | side     | list position  | advances a game | reaches it |
//   |----------|----------------|-----------------|------------|
//   | hivekin  | 3 of 32        | 18.6            | 98-100%    |
//   | unbound  | 20 of 30       | 16.3            | 52-68%     |
//   | human    | 27 of 30       | 29.4            | 62%        |
//   | orc      | 30 of 35       | 25.8            | 34-46%     |
//   | wandering| **not listed** | 17.0            | **18-33%** |
//
// The three sides whose ending sits past where they get to reach it between
// 34 and 68% of the time, the one asked third reaches it always, and the
// Wandering Folk are off the end of the scale: their list never names the
// advance at all, nor one of its ten stops. (The advances-a-game column is
// not conditional on being alive, so it reads low for a side that dies often
// -- which is why the pair at the top of this note, matched on eliminations,
// is the comparison that carries the argument and the five-way ordering is
// only the shape around it.)
// They get there only when the list runs out and the cheapest-available
// fallback at the foot of `chooseResearch` happens to reach it -- which is
// what `nobody fielded an Archon: 0/12` looked like before section 152 moved
// two entries up, and what sections 164 and 194 each wrote down in turn.
//
// The census tests below exist so that a sixth faction cannot repeat it
// quietly: the set of sides whose list omits its own ending is asserted
// *exactly*, so adding one fails here and somebody reads this note.
//
// The two mechanism tests are a matched pair: the same engine, the same turn,
// one side whose list names its ending and one whose list does not.
//
// **They describe the list, not the game as it now plays.** Jeremy's ruling
// was a situational branch over two more list entries, so the Wandering Folk
// do now reach their ending -- `ENDING_FOCUS` in `src/sim/endings.ts`, tested
// in `endingFocus.test.ts`. These boards hold **one** town, below that rule's
// floor of three, which is what keeps the list itself visible here. The
// census still holds because the list was never edited.
import { describe, expect, it } from 'vitest';
import { PERSONALITIES } from '../src/ai/ai';
import { FACTION_IDS } from '../src/model/factions';
import { TECHS, TECHS_BY_ID } from '../src/model/techs';
import { foundCity } from '../src/sim/city';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { runAiTurn } from '../src/ai/ai';
import { techCost } from '../src/sim/research';
import { researchOrder } from '../src/sim/spying';
import type { FactionId, GameState, Player } from '../src/model/types';

/** The one advance flagged `ending` for this faction, as `techCost` reads it. */
function endingAdvance(faction: FactionId) {
  return TECHS.find((t) => t.faction === faction && t.flags.includes('ending'));
}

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
 * The order the AI really walks, not the raw field.
 *
 * `researchOrder` lifts section 195's two espionage advances out of the list
 * and splices them back in at `SPY.aiListAt`, so every entry below that point
 * sits two places deeper than `techPriority` reads. The first draft of the
 * Unbound test below used the raw field, learned the seventeen entries it said
 * were ahead of the ending, and watched the side study
 * `someone-elses-business` instead -- which is the hoist, from raw 20 to
 * effective 6, and was invisible until the assertion failed.
 */
const listOf = (faction: FactionId) =>
  researchOrder(PERSONALITIES[faction].techPriority.filter((x, i, all) => all.indexOf(x) === i));

describe('the ending advance in each side\'s own research list, section 230', () => {
  it('gives every faction exactly one ending advance, which is what the flag is read for', () => {
    for (const faction of FACTION_IDS) {
      const flagged = TECHS.filter((t) => t.faction === faction && t.flags.includes('ending'));
      expect(flagged.map((t) => t.id), faction).toHaveLength(1);
    }
  });

  it('is named by four lists of five, and the Wandering Folk are the exception', () => {
    const missing = FACTION_IDS.filter((f) => !listOf(f).includes(endingAdvance(f)!.id));
    // Asserted exactly rather than as "at most one", so this fails both when a
    // sixth faction arrives without listing its ending and when the Wandering
    // Folk's list is fixed. Either way somebody reads this note.
    expect(missing).toEqual(['wandering']);
  });

  it('leaves two stops on the Wandering road that their list never asks for', () => {
    const id = endingAdvance('wandering')!.id;
    const list = listOf('wandering');
    const unlisted = road(id)
      .map((x) => TECHS_BY_ID[x])
      .filter((t) => t.cost > 0 && !list.includes(t.id))
      .map((t) => t.id)
      .sort();
    expect(unlisted).toEqual(['caravan-building', 'nowhere-left-but-up']);
    // The rest of the road is asked for, which is why they reach its
    // second-to-last stop and stop there: `signature-champion` is 14th of 26.
    expect(list.indexOf('signature-champion')).toBeGreaterThanOrEqual(0);
    expect(list.indexOf('wall-building')).toBeGreaterThanOrEqual(0);
  });

  it('asks every other side for its ending no deeper than its list is long', () => {
    for (const faction of FACTION_IDS.filter((f) => f !== 'wandering')) {
      const list = listOf(faction);
      const at = list.indexOf(endingAdvance(faction)!.id);
      expect(at, faction).toBeGreaterThanOrEqual(0);
      expect(at, faction).toBeLessThan(list.length);
    }
  });
});

/**
 * A side alone on a grass map with one town, nothing to sail to, nobody to
 * exorcise and no money -- so none of the three situational branches at the
 * top of `chooseResearch` can fire and the list is the only thing deciding.
 */
function board(faction: FactionId, knows: string[]): { state: GameState; them: Player } {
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
  const city = foundCity(state, spawnUnit(state, them.id, 'peasant', 15, 10))!;
  city.size = 4;
  state.units.length = 0;
  // Below `wantsAnAgentBadly`'s bar, so the gold branch stays shut.
  them.gold = 0;
  them.techs = [...new Set([...them.techs, ...knows])];
  them.researching = null;
  them.beakers = 0;
  return { state, them };
}

describe('what the engine does with an ending advance it can reach, section 230', () => {
  it('takes the Unbound ending the moment their list gets down to it', () => {
    const list = listOf('unbound');
    const at = list.indexOf('arrangement-permanent');
    // Everything the list asks for ahead of it, and every prerequisite, so the
    // advance itself is the first researchable entry on the list. Entries
    // after it are deliberately left unlearned -- the list is not exhausted.
    const knows = [...list.slice(0, at), ...road('arrangement-permanent')].filter(
      (x) => x !== 'arrangement-permanent',
    );
    const { state, them } = board('unbound', knows);
    runAiTurn(state, them.id);
    expect(them.researching).toBe('arrangement-permanent');
  });

  it('passes over the Wandering ending even with the whole list learned', () => {
    const id = 'nowhere-left-but-up';
    // Their entire list, and their entire road bar the last stop: the ending is
    // researchable, the list has nothing left to ask for, and the fallback at
    // the foot of `chooseResearch` takes the *cheapest* thing available.
    const knows = [...listOf('wandering'), ...road(id)].filter((x) => x !== id);
    const { state, them } = board('wandering', knows);
    runAiTurn(state, them.id);
    expect(them.researching).not.toBe(id);
    // Not an accident of this board: what it took instead is cheaper, which is
    // the whole of the reason. At 200 base the ending is the dearest thing on
    // their tree, so it is last in line every time the fallback runs.
    const took = TECHS_BY_ID[them.researching!];
    expect(techCost(them, took)).toBeLessThan(techCost(them, TECHS_BY_ID[id]));
  });
});
