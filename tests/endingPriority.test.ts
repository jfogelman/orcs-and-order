// Section 230: the road is not what gates an ending. The list is.
// Section 231: so put it on the list.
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
// Wandering Folk were off the end of the scale: their list named neither the
// advance nor one of its ten stops. (The advances-a-game column is not
// conditional on being alive, so it reads low for a side that dies often --
// which is why the pair at the top of this note, matched on eliminations, is
// the comparison that carries the argument and the five-way ordering is only
// the shape around it.)
// They got there only when the list ran out and the cheapest-available
// fallback at the foot of `chooseResearch` happened to reach it -- which is
// what `nobody fielded an Archon: 0/12` looked like before section 152 moved
// two entries up, and what sections 164 and 194 each wrote down in turn.
//
// **Section 230 tried to route around the list and was refused twice.**
// `ENDING_FOCUS` asks for a side's own ending as a situational branch, and
// both positions were measured: in front of the list (324 games) it works and
// rewrites the game -- object endings 16 to 80, the Kingdom's wins tripled --
// and behind the list (216 games) it is inert, `cir` 0 in all four cells.
// Position was the whole effect, so the branch ships off and the direct
// reading of the diagnosis is what section 231 does: name the two advances in
// the list, which is a data change and needs no branch.
//
// So the census tests below have flipped from "the Wandering Folk are the
// exception" to "nobody is", and they are still asserted *exactly*, so a sixth
// faction cannot repeat the omission quietly and somebody reads this note.
//
// The mechanism tests are a matched set run against `ENDING_LIST.enabled`,
// which is the lever the sweep's control arm uses: the same engine, the same
// board, the same turn, with the two entries in the list and out of it.
import { afterEach, describe, expect, it } from 'vitest';
import { PERSONALITIES } from '../src/ai/ai';
import { FACTION_IDS } from '../src/model/factions';
import { TECHS, TECHS_BY_ID } from '../src/model/techs';
import { foundCity } from '../src/sim/city';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { runAiTurn } from '../src/ai/ai';
import { techCost } from '../src/sim/research';
import { ENDING_LIST } from '../src/sim/endings';
import { researchOrder } from '../src/sim/spying';
import type { FactionId, GameState, Player } from '../src/model/types';

const WAS = { enabled: ENDING_LIST.enabled, ids: [...ENDING_LIST.ids] };
afterEach(() => {
  ENDING_LIST.enabled = WAS.enabled;
  ENDING_LIST.ids = [...WAS.ids];
});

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
 *
 * It also applies section 231's filter, which is the point of going through
 * the function rather than reading the field: with `ENDING_LIST` off this
 * returns the list exactly as it stood before that section.
 */
const listOf = (faction: FactionId) =>
  researchOrder(
    PERSONALITIES[faction].techPriority.filter((x, i, all) => all.indexOf(x) === i),
    faction,
  );

describe('the ending advance in each side\'s own research list, sections 230 and 231', () => {
  it('gives every faction exactly one ending advance, which is what the flag is read for', () => {
    for (const faction of FACTION_IDS) {
      const flagged = TECHS.filter((t) => t.faction === faction && t.flags.includes('ending'));
      expect(flagged.map((t) => t.id), faction).toHaveLength(1);
    }
  });

  it('is named by all five lists now, with no exception left', () => {
    const missing = FACTION_IDS.filter((f) => !listOf(f).includes(endingAdvance(f)!.id));
    // Asserted exactly rather than as "at most one", so this fails when a
    // sixth faction arrives without listing its ending. It is what section 230
    // left behind to fail when somebody fixed the Wandering list, and section
    // 231 is that somebody.
    expect(missing).toEqual([]);
  });

  it('leaves no stop on the Wandering road that their list never asks for', () => {
    const id = endingAdvance('wandering')!.id;
    const list = listOf('wandering');
    const unlisted = road(id)
      .map((x) => TECHS_BY_ID[x])
      .filter((t) => t.cost > 0 && !list.includes(t.id))
      .map((t) => t.id)
      .sort();
    expect(unlisted).toEqual([]);
    // Each new entry sits directly behind its own last prerequisite, which is
    // the shape the Unbound's `archon-tech` note argues for and the thing that
    // keeps them reachable on a list this side only gets seventeen deep.
    expect(list.indexOf('caravan-building')).toBeGreaterThan(list.indexOf('wall-building'));
    expect(list.indexOf('nowhere-left-but-up')).toBeGreaterThan(
      list.indexOf('signature-champion'),
    );
    expect(list.indexOf('nowhere-left-but-up')).toBeGreaterThan(list.indexOf('caravan-building'));
  });

  it('is the lever, not the tech table, that decides -- off, the two stops go back to missing', () => {
    // The control arm the sweep needs, asserted rather than assumed. Without
    // this the arm could filter nothing and the ladder would be one arm run
    // twice, which the identity guard cannot catch: it fingerprints settings,
    // not the list they produce.
    ENDING_LIST.enabled = false;
    const list = listOf('wandering');
    expect(list).not.toContain('caravan-building');
    expect(list).not.toContain('nowhere-left-but-up');
    const missing = FACTION_IDS.filter((f) => !listOf(f).includes(endingAdvance(f)!.id));
    expect(missing).toEqual(['wandering']);
  });

  it('keeps the gold sinks where section 195 put them, with the lever either way', () => {
    // The filter runs *before* the splice, and this is why that matters.
    // `SPY.aiListAt` is an index: dropping two entries afterwards would shift
    // the sink pair relative to everything below it, and the control arm would
    // differ from the shipped game in a second way nobody had asked for.
    const on = listOf('wandering').indexOf('someone-elses-business');
    ENDING_LIST.enabled = false;
    const off = listOf('wandering').indexOf('someone-elses-business');
    expect(on).toBe(off);
    expect(on).toBeGreaterThanOrEqual(0);
  });

  it('asks every side for its ending no deeper than its list is long', () => {
    for (const faction of FACTION_IDS) {
      const list = listOf(faction);
      const at = list.indexOf(endingAdvance(faction)!.id);
      expect(at, faction).toBeGreaterThanOrEqual(0);
      expect(at, faction).toBeLessThan(list.length);
    }
  });
});

/**
 * A side alone on a grass map with one town, nobody to exorcise and no money.
 *
 * Not "nothing to sail to": a fresh side on solid grass still answers the boat
 * branch and studies `mapmaking`, because `passageWanted` is about somewhere it
 * wants to reach rather than water it can see. What shuts that branch here is
 * that every board below already knows `mapmaking`, which every one of these
 * roads and lists contains.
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

/** Everything the list asks for ahead of `id`, plus `id`'s road, bar `id`. */
function allBarTheEnding(faction: FactionId, id: string): string[] {
  const list = listOf(faction);
  const at = list.indexOf(id);
  return [...(at < 0 ? list : list.slice(0, at)), ...road(id)].filter((x) => x !== id);
}

describe('what the engine does with an ending advance it can reach, sections 230 and 231', () => {
  it('takes the Unbound ending the moment their list gets down to it', () => {
    // Entries after it are deliberately left unlearned -- the list is not
    // exhausted, so this is the list answering and not the fallback.
    const { state, them } = board('unbound', allBarTheEnding('unbound', 'arrangement-permanent'));
    runAiTurn(state, them.id);
    expect(them.researching).toBe('arrangement-permanent');
  });

  it('now takes the Wandering ending the same way, which is the whole of section 231', () => {
    const id = 'nowhere-left-but-up';
    const { state, them } = board('wandering', allBarTheEnding('wandering', id));
    runAiTurn(state, them.id);
    expect(them.researching).toBe(id);
  });

  it('asks for the stop before it too, which was the other unlisted advance', () => {
    const id = 'caravan-building';
    const { state, them } = board('wandering', allBarTheEnding('wandering', id));
    runAiTurn(state, them.id);
    expect(them.researching).toBe(id);
  });

  it('passes it over with the lever off, taking the cheapest thing instead', () => {
    // The control arm, and the behaviour every game before section 231 had.
    ENDING_LIST.enabled = false;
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
