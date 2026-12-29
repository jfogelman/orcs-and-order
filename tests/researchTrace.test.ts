// Section 230: the counter that prices the fallback-position arm.
//
// The 324-game run asked for the ending *before* the list, reached, and
// rewrote the game -- points endings 10 to 1, object 16 to 80, the Kingdom up
// sixteen games at p = 0.017. The arm the diagnosis points at instead is a
// position: between the list and the cheapest-available fallback. That arm
// reaches a side only in proportion to how often its list runs dry, and a list
// runs dry when no entry is *researchable* rather than when every entry is
// learned -- so the share cannot be reasoned out from list lengths. Nothing
// counted it.
//
// What is asserted here is that the counter means what its names say. Sections
// 193 and 196 are both cases of a share computed against a denominator that
// had stopped being the denominator, so the load-bearing test is the last one:
// **the tags sum to the number of decisions**, with no residual for a future
// branch to hide in.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PERSONALITIES, RESEARCH_TRACE, runAiTurn } from '../src/ai/ai';
import { TECHS_BY_ID } from '../src/model/techs';
import { foundCity } from '../src/sim/city';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { ENDING_FOCUS, ENDING_LIST } from '../src/sim/endings';
import { NAVAL } from '../src/ai/naval';
import { researchOrder } from '../src/sim/spying';
import type { FactionId, GameState, Player } from '../src/model/types';

const WAS = { ...ENDING_FOCUS };
const NAVAL_WAS = NAVAL.enabled;
const LIST_WAS = ENDING_LIST.enabled;
/**
 * The boats are switched off for these tests, and finding out why was the
 * point of writing them.
 *
 * The board below is solid grass with no water on it, and the first draft
 * assumed that meant nothing to sail to. It does not: a fresh side on it
 * answers `boat` and studies `mapmaking`, because `passageWanted` is about
 * somewhere it wants to reach rather than about water it can see. So the
 * branch that is supposed to be shut was answering every first decision, and
 * the list tag read zero.
 *
 * That is a finding for the probe rather than a nuisance -- `boat` is going to
 * be a real share of early decisions -- and it is exactly what the counter was
 * built to see. Here it is simply turned off, so each test is about the one
 * branch it names.
 */
beforeEach(() => {
  NAVAL.enabled = false;
});
afterEach(() => {
  NAVAL.enabled = NAVAL_WAS;
  Object.assign(ENDING_FOCUS, WAS);
  ENDING_LIST.enabled = LIST_WAS;
  RESEARCH_TRACE.on = false;
  RESEARCH_TRACE.counts = {};
});

const TAGS = ['boat', 'exorcist', 'agent', 'ending', 'list', 'cheapest'] as const;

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

/** One side alone on grass, with the branches above the list shut. */
function board(faction: FactionId, knows: string[], towns = 3): { state: GameState; them: Player } {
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

const tally = (faction: string, tag: string) => RESEARCH_TRACE.counts[`${faction}|${tag}`] ?? 0;

describe('the research trace, section 230', () => {
  it('counts nothing at all while it is off, which is how it ships', () => {
    expect(RESEARCH_TRACE.on).toBe(false);
    const { state, them } = board('wandering', []);
    runAiTurn(state, them.id);
    expect(them.researching).not.toBeNull();
    expect(RESEARCH_TRACE.counts).toEqual({});
  });

  it('tags a decision the list answered, with the position it answered at', () => {
    RESEARCH_TRACE.on = true;
    const { state, them } = board('wandering', []);
    runAiTurn(state, them.id);
    expect(tally('wandering', 'list')).toBe(1);
    expect(tally('wandering', 'cheapest')).toBe(0);
    // A fresh side takes the first thing its list asks for that it can study,
    // so the depth is small and -- this is the part worth asserting -- it is
    // the *position of what it picked*, not a constant.
    const order = researchOrder(PERSONALITIES.wandering.techPriority, 'wandering');
    expect(tally('wandering', 'listDepth')).toBe(order.indexOf(them.researching!) + 1);
  });

  // The next two are a matched pair on one board, one lever apart, and both
  // run with `ENDING_LIST` **off**: before section 231 the Wandering Folk's
  // list omitted their ending, so a side holding the whole list and the whole
  // road bar the last stop had a dry list and an unlearned ending at the same
  // time. That is the only state in which the fallback and the `afterList`
  // branch disagree, and section 231 removed it -- see the test below the pair.
  // The 36-game probe these tests price was run on this list.
  it('tags the fallback when the list has nothing researchable left', () => {
    RESEARCH_TRACE.on = true;
    ENDING_LIST.enabled = false;
    const id = 'nowhere-left-but-up';
    const knows = [
      ...researchOrder(PERSONALITIES.wandering.techPriority, 'wandering'),
      ...road(id),
    ].filter(
      (x) => x !== id,
    );
    const { state, them } = board('wandering', knows);
    runAiTurn(state, them.id);
    expect(tally('wandering', 'cheapest')).toBe(1);
    expect(tally('wandering', 'list')).toBe(0);
    // No list answered, so there is no depth to report. Dividing by `list`
    // would be a division by zero, which is why the probe guards it.
    expect(tally('wandering', 'listDepth')).toBe(0);
  });

  it('tags the ending branch separately from the fallback it sits in front of', () => {
    RESEARCH_TRACE.on = true;
    ENDING_LIST.enabled = false;
    ENDING_FOCUS.enabled = true;
    ENDING_FOCUS.minCities = 3;
    const id = 'nowhere-left-but-up';
    const knows = [
      ...researchOrder(PERSONALITIES.wandering.techPriority, 'wandering'),
      ...road(id),
    ].filter(
      (x) => x !== id,
    );
    const { state, them } = board('wandering', knows);
    runAiTurn(state, them.id);
    // The same board as the test above, one lever apart: what was the fallback
    // is now the branch, and the counter tells them apart. That pair is the
    // whole reason the tags are separate.
    expect(them.researching).toBe(id);
    expect(tally('wandering', 'ending')).toBe(1);
    expect(tally('wandering', 'cheapest')).toBe(0);
  });

  it('leaves the ending branch nothing to answer once the list names every ending', () => {
    // Section 231, asserted rather than reasoned about. The same board with
    // the lever at its shipped value: the list now asks for the ending, so the
    // side studies it off the list, and the `ending` tag stays empty with the
    // branch switched on. A dry list is now only reachable once the ending is
    // learned, and `missingEndingTech` is null from then on -- so the branch
    // sits between two states that cannot both hold, for any faction.
    RESEARCH_TRACE.on = true;
    ENDING_FOCUS.enabled = true;
    ENDING_FOCUS.minCities = 3;
    const id = 'nowhere-left-but-up';
    const knows = [
      ...researchOrder(PERSONALITIES.wandering.techPriority, 'wandering'),
      ...road(id),
    ].filter(
      (x) => x !== id,
    );
    const { state, them } = board('wandering', knows);
    runAiTurn(state, them.id);
    expect(them.researching).toBe(id);
    expect(tally('wandering', 'list')).toBe(1);
    expect(tally('wandering', 'ending')).toBe(0);
    expect(tally('wandering', 'cheapest')).toBe(0);
  });

  it('leaves the tags summing to the decisions, with no residual', () => {
    RESEARCH_TRACE.on = true;
    const { state, them } = board('unbound', []);
    // Several turns, so more than one decision is taken and a side changes
    // which branch answers as it learns things.
    let decisions = 0;
    for (let i = 0; i < 12; i++) {
      const before = them.researching;
      runAiTurn(state, them.id);
      if (them.researching !== before && them.researching !== null) decisions++;
      them.beakers = 0;
      them.researching = null;
    }
    expect(decisions).toBeGreaterThan(1);
    const tagged = TAGS.reduce((a, t) => a + tally('unbound', t), 0);
    // Every decision carries exactly one tag. `listDepth` is a sum of
    // positions and deliberately not in TAGS, so it must not be counted here.
    expect(tagged).toBe(decisions);
    expect(Object.keys(RESEARCH_TRACE.counts).every((k) => k.startsWith('unbound|'))).toBe(true);
  });

  it('keeps one side out of another side counts', () => {
    RESEARCH_TRACE.on = true;
    const { state } = board('wandering', []);
    runAiTurn(state, 0);
    runAiTurn(state, 1);
    // The player seat is the Horde and the opponent the Wandering Folk, and
    // the key carries the faction, so both appear and neither is the other.
    expect(TAGS.reduce((a, t) => a + tally('orc', t), 0)).toBeGreaterThan(0);
    expect(TAGS.reduce((a, t) => a + tally('wandering', t), 0)).toBeGreaterThan(0);
  });

  it('uses exactly the tags the probe prints, read off the source', () => {
    // A census of the tags against the code, not against itself. The probe
    // hard-codes its columns, so a tag added in `chooseResearch` and not in
    // `TAGS` would be a decision counted and never printed -- and a tag in
    // `TAGS` that nothing emits would be a column of dots that looks like a
    // measurement. Both fail here.
    //
    // A branch added with *no* `researchStep` call at all is caught by the
    // summing test above instead, which is the stronger of the two guards.
    const src = readFileSync('src/ai/ai.ts', 'utf8');
    const used = new Set(
      [...src.matchAll(/researchStep\(player, '([a-zA-Z]+)'/g)].map((m) => m[1]),
    );
    used.delete('listDepth');
    expect([...used].sort()).toEqual([...TAGS].sort());
  });
});
