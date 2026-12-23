import { describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { tryStep, attackTargets } from '../src/sim/movement';
import { foundCity, contentLimit } from '../src/sim/city';
import { endPlayerTurn } from '../src/sim/turn';
import {
  PEACE,
  atPeace,
  ashamed,
  atWarLately,
  betrayals,
  breakPeace,
  hostile,
  noteClash,
  peaceLeft,
  signPeace,
  peaceSince,
  pairKey,
  migrateRelations,
  lapsePeace,
  standing,
  adjustStanding,
  moodName,
  STANDING,
  noteFight,
  noteCityTaken,
  forgetSlowly,
  talksWith,
  warLength,
  lossesIn,
  TRIBUTE,
  tributeOf,
  tributeTally,
  PAIR_TRACE,
  resetPairTrace,
  countPairs,
} from '../src/sim/diplomacy';
import {
  DIPLOMACY_AI,
  HIVE_TABLE,
  aiAccepts,
  aiDiplomacy,
  aiTerms,
  kinship,
  wantPeace,
  willTalkTo,
} from '../src/ai/diplomacy';
import { nearestEnemyTarget } from '../src/ai/ai';
import { deserialize, serialize } from '../src/persist/save';
import type { GameState } from '../src/model/types';
import { FACTIONS } from '../src/model/factions';

function board(): GameState {
  const state = createGame({ seed: 12, width: 30, height: 20 });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.turn = 50;
  for (const p of state.players) p.visible.fill(1);
  return state;
}

/** A third side on the board, which since slice 3b also comes to the table. */
function withHive(state: GameState): number {
  const id = state.players.length;
  state.players.push({
    ...state.players[1],
    id,
    faction: 'hivekin',
    name: FACTIONS.hivekin.civName,
    leader: FACTIONS.hivekin.leader,
    alive: true,
    techs: ['first-hivekin'],
    explored: new Array(state.width * state.height).fill(1),
    visible: new Array(state.width * state.height).fill(1),
  });
  return id;
}

describe('a peace (section 116)', () => {
  it('stops the fighting while it holds', () => {
    const state = board();
    const ours = spawnUnit(state, 0, 'orc', 10, 10);
    spawnUnit(state, 1, 'footman', 11, 10);
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(atPeace(state, 0, 1)).toBe(true);
    expect(attackTargets(state, ours).size).toBe(0);
    const tried = tryStep(state, ours, 11, 10);
    expect(tried.kind).toBe('blocked');
    expect(state.units).toHaveLength(2);
  });

  it('keeps their towns theirs', () => {
    const state = board();
    const theirs = foundCity(state, spawnUnit(state, 1, 'peasant', 15, 10))!;
    state.units = state.units.filter((u) => !(u.x === theirs.x && u.y === theirs.y));
    const ours = spawnUnit(state, 0, 'orc', 14, 10);
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(tryStep(state, ours, 15, 10).kind).toBe('blocked');
    expect(theirs.owner).toBe(1);
  });

  it('never covers the wilds', () => {
    const state = board();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(hostile(state, 0, 1)).toBe(false);
    // A made-up third side stands in for the raiders: at war with everybody.
    expect(hostile(state, 0, 2)).toBe(true);
  });

  it('runs its term and lapses', () => {
    const state = board();
    // Somewhere to live, or both sides are eliminated on the first end of turn.
    foundCity(state, spawnUnit(state, 0, 'peon', 4, 4));
    foundCity(state, spawnUnit(state, 1, 'peasant', 25, 15));
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(peaceLeft(state, 0, 1)).toBe(PEACE.term);
    for (let i = 0; i < PEACE.term * state.players.length + 2; i++) endPlayerTurn(state);
    expect(atPeace(state, 0, 1)).toBe(false);
    expect(state.log.some((l) => l.text.includes('lapsed'))).toBe(true);
  });

  it('renews for a full term from now, keeping when it began', () => {
    const state = board();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    state.turn += 15;
    signPeace(state, { from: 1, to: 0, gold: 0 });
    expect(peaceSince(state, 0, 1), 'when it began is kept').toBe(50);
    expect(peaceLeft(state, 0, 1)).toBe(PEACE.term);
  });

  it('moves the gold, in either direction, and not beyond what somebody has', () => {
    const state = board();
    state.players[0].gold = 60;
    state.players[1].gold = 10;
    expect(signPeace(state, { from: 0, to: 1, gold: 50 })).toBe(true);
    expect([state.players[0].gold, state.players[1].gold]).toEqual([10, 60]);
    delete state.diplomacy!.peace;
    // Demanding more than they hold is not a deal that can be signed.
    expect(signPeace(state, { from: 1, to: 0, gold: -40 })).toBe(false);
  });
});

describe('breaking one', () => {
  it('ends it at once, shames the breaker, and is remembered', () => {
    const state = board();
    const town = foundCity(state, spawnUnit(state, 0, 'peon', 5, 5))!;
    town.size = 3;
    const patient = contentLimit(state, town);
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(breakPeace(state, 0)).toBe(true);
    expect(atPeace(state, 0, 1)).toBe(false);
    expect(ashamed(state, 0)).toBe(true);
    expect(ashamed(state, 1)).toBe(false);
    expect(betrayals(state, 0)).toBe(1);
    expect(contentLimit(state, town)).toBe(patient - PEACE.shameContent);
    state.turn += PEACE.shameTurns;
    expect(contentLimit(state, town)).toBe(patient);
  });

  it('makes the next offer harder to land', () => {
    const state = board();
    state.players[1].controller = 'ai';
    const before = aiAccepts(state, { from: 0, to: 1, gold: 30 });
    state.diplomacy = { distrust: { 0: 3 } };
    const after = aiAccepts(state, { from: 0, to: 1, gold: 30 });
    // Distrust can only ever turn a yes into a no, never the reverse.
    expect(before || !after).toBe(true);
    expect(after).toBe(false);
  });
});

describe('the AI at the table', () => {
  it('does not ask for peace before there has been a war', () => {
    const state = board();
    for (const p of state.players) p.controller = 'ai';
    // A Horde vastly outnumbered, which would want peace badly -- if there were a war.
    for (let i = 0; i < 8; i++) spawnUnit(state, 1, 'knight', 20 + (i % 4), 5 + Math.floor(i / 4));
    spawnUnit(state, 0, 'goblin', 3, 3);
    aiDiplomacy(state, 0);
    expect(atPeace(state, 0, 1)).toBe(false);
    // Once they have fought, it asks, and the stronger side answers.
    noteClash(state, 0, 1);
    expect(atWarLately(state, 0, 1)).toBe(true);
    aiDiplomacy(state, 0);
    // Keyed by the pair since slice 3b, not by the side doing the asking: with
    // two sides to ask, one cooldown per player meant opening talks with one
    // of them silenced this AI toward the other for a dozen turns.
    expect(state.diplomacy?.lastOffer?.[pairKey(0, 1)]).toBe(state.turn);
  });

  it('asks each side it can sign with, rather than whichever one came first', () => {
    const state = board();
    for (const p of state.players) p.controller = 'ai';
    const hive = withHive(state);
    // Outnumbered by both, and freshly at war with both.
    spawnUnit(state, 0, 'goblin', 3, 3);
    for (let i = 0; i < 6; i++) spawnUnit(state, 1, 'knight', 20 + (i % 3), 5);
    for (let i = 0; i < 6; i++) spawnUnit(state, hive, 'soldier', 20 + (i % 3), 15);
    noteClash(state, 0, 1);
    noteClash(state, 0, hive);

    aiDiplomacy(state, 0);
    // Both, in one morning. `rival()` returned a single side until slice 3b,
    // so the one it did not pick was never spoken to at all.
    expect(state.diplomacy?.lastOffer?.[pairKey(0, 1)]).toBe(state.turn);
    expect(state.diplomacy?.lastOffer?.[pairKey(0, hive)]).toBe(state.turn);
  });

  it('puts its offer to a human rather than answering for them', () => {
    const state = board();
    state.players[0].controller = 'human';
    state.players[1].controller = 'ai';
    for (let i = 0; i < 8; i++) spawnUnit(state, 0, 'ogre', 3 + (i % 4), 3 + Math.floor(i / 4));
    spawnUnit(state, 1, 'peasant', 25, 15);
    noteClash(state, 0, 1);
    aiDiplomacy(state, 1);
    expect(state.diplomacy?.pending?.from).toBe(1);
    expect(atPeace(state, 0, 1)).toBe(false);
  });

  it('keeps it all through a save', () => {
    const state = board();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    breakPeace(state, 1);
    const loaded = deserialize(serialize(state));
    expect(loaded.diplomacy).toEqual(state.diplomacy);
  });
});

/**
 * Section 135, slice 1: one record per pair of sides.
 *
 * `state.diplomacy.peace` was one flag for the whole game. That was a fair
 * simplification with two empires and section 125 caught it being a lie the
 * moment a third side arrived -- `empires()` carries the note. Nothing here
 * changes what the game *does*; it changes where the answer is kept, and these
 * tests exist to say that the two are not the same thing.
 */
describe('relations, one record per pair', () => {
  function threeSided(): GameState {
    const state = board();
    // A third side that talks, so there are two pairs to tell apart.
    state.players.push({
      ...state.players[1],
      id: 2,
      faction: 'orc',
      name: 'The Other Horde',
      alive: true,
    });
    return state;
  }

  it('spells a pair one way round only', () => {
    expect(pairKey(2, 0)).toBe(pairKey(0, 2));
    expect(pairKey(0, 2)).toBe('0:2');
  });

  it('keeps one pair out of another pair’s treaty', () => {
    const state = threeSided();
    signPeace(state, { from: 0, to: 1, gold: 0 });

    expect(atPeace(state, 0, 1), 'the pair that signed').toBe(true);
    expect(atPeace(state, 0, 2), 'a pair that did not').toBe(false);
    expect(atPeace(state, 1, 2), 'nor this one').toBe(false);
    // The whole point: the third side is still fair game to both signatories.
    expect(hostile(state, 0, 2) && hostile(state, 1, 2)).toBe(true);
  });

  it('tears up only the treaty it was told to', () => {
    const state = threeSided();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    signPeace(state, { from: 0, to: 2, gold: 0 });

    expect(breakPeace(state, 0, 2)).toBe(true);

    expect(atPeace(state, 0, 2), 'the one broken').toBe(false);
    expect(atPeace(state, 0, 1), 'the one left alone').toBe(true);
  });

  it('remembers a fight between the two who had it, and nobody else', () => {
    const state = threeSided();
    noteClash(state, 0, 2);
    expect(atWarLately(state, 0, 2)).toBe(true);
    expect(atWarLately(state, 0, 1), 'not our quarrel').toBe(false);
  });

  it('lapses one treaty without touching another', () => {
    const state = threeSided();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    state.turn += 5;
    signPeace(state, { from: 0, to: 2, gold: 0 });

    state.turn += PEACE.term - 4;   // the first has run out, the second has not
    lapsePeace(state);

    expect(atPeace(state, 0, 1), 'the older one lapsed').toBe(false);
    expect(atPeace(state, 0, 2), 'the newer one holds').toBe(true);
  });

  it('carries an old save mid-treaty onto the pair it was between', () => {
    const state = threeSided();
    // A save from before pairs existed: one peace, no pairs at all.
    state.diplomacy = { peace: { since: state.turn, until: state.turn + 10 }, lastClash: state.turn };

    migrateRelations(state);

    expect(atPeace(state, 0, 1), 'still mid-treaty').toBe(true);
    expect(atWarLately(state, 0, 1), 'and still remembers the war').toBe(true);
    expect(state.diplomacy?.peace, 'the old field is emptied').toBeUndefined();
  });
});

/**
 * Section 135, slice 2: the number, and the seven names for it.
 *
 * A window onto slice 1 rather than a rule: the standing accrues and is shown,
 * and nothing in the game reads it yet. That is deliberate -- a slice that
 * changes no behaviour can be measured by finding no difference, which is the
 * only way to tell a rewrite that kept its promises from one that did not.
 */
describe('where two sides stand', () => {
  it('starts at nothing and stays on the scale', () => {
    const state = board();
    expect(standing(state, 0, 1), 'nothing either way').toBe(0);

    adjustStanding(state, 0, 1, -1000);
    expect(standing(state, 0, 1), 'floored').toBe(STANDING.worst);
    adjustStanding(state, 0, 1, 1000);
    expect(standing(state, 0, 1), 'and capped').toBe(STANDING.best);
  });

  it('reads the same from either side, because it is one relationship', () => {
    const state = board();
    adjustStanding(state, 1, 0, -20);
    expect(standing(state, 0, 1)).toBe(standing(state, 1, 0));
  });

  it('names every rung of the ladder', () => {
    const state = board();
    const at = (n: number) => {
      state.diplomacy = { pairs: { [pairKey(0, 1)]: { standing: n } } };
      return moodName(state, 0, 1);
    };
    expect(at(-50)).toBe('Angered');
    expect(at(-29)).toBe('Tense');
    expect(at(-14)).toBe('Concerned');
    expect(at(0)).toBe('Uneasy');
    expect(at(10)).toBe('Peace');
    expect(at(50)).toBe('Joyful');
  });

  it('calls it War while they are shooting, whatever they otherwise think', () => {
    const state = board();
    adjustStanding(state, 0, 1, 40);
    expect(moodName(state, 0, 1), 'friendly, until').toBe('Joyful');

    noteClash(state, 0, 1);

    expect(moodName(state, 0, 1), 'they started shooting').toBe('War');
    // And a treaty puts the word back, because that is what a treaty is for.
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(moodName(state, 0, 1)).not.toBe('War');
  });

  it('sours when a city is taken, and barely when the Hive loses a unit', () => {
    const state = board();
    state.players[1].faction = 'hivekin';
    const before = standing(state, 0, 1);

    noteFight(state, 0, 1, 1);
    const afterHiveLoss = standing(state, 0, 1);
    expect(before - afterHiveLoss, 'the Hive does not take it personally')
      .toBeLessThan(Math.abs(STANDING.fight));

    noteCityTaken(state, 0, 1);
    expect(standing(state, 0, 1), 'a Hive is another matter')
      .toBe(afterHiveLoss + STANDING.hiveTaken);
  });

  it('forgets a grudge slowly, and never invents a friendship', () => {
    const state = board();
    adjustStanding(state, 0, 1, -20);
    forgetSlowly(state);
    expect(standing(state, 0, 1)).toBe(-20 + STANDING.forgets);

    // All the way back, and no further.
    for (let n = 0; n < 100; n++) forgetSlowly(state);
    expect(standing(state, 0, 1), 'indifference, not affection').toBe(0);
  });

  it('leaves a pair under treaty alone, because time is not healing that', () => {
    const state = board();
    adjustStanding(state, 0, 1, -20);
    signPeace(state, { from: 0, to: 1, gold: 0 });
    const held = standing(state, 0, 1);
    forgetSlowly(state);
    expect(standing(state, 0, 1)).toBe(held);
  });
});

/**
 * Section 135 slice 3b. The Hive sits down, and wants different things.
 *
 * Jeremy: *"the Hive's standing means something to the hive mechanically, in
 * that survival trumps all else, and expansion means survival too."* So these
 * pin the shape of the sum rather than its numbers -- the weights will move
 * when somebody measures them, and none of the assertions below should have to
 * move with them.
 */
describe('the Hive at the table (section 135)', () => {
  /** A Hive and an empire with nothing between them but armies. */
  function table(ours: number, theirs: number) {
    const state = board();
    const hive = withHive(state);
    state.players[hive].faction = 'hivekin';
    // Enough Hives that it is not short of ground, so `cramped` is out of the
    // way and these measure the thing they say they measure.
    for (let i = 0; i < 6; i++) foundCity(state, spawnUnit(state, hive, 'grub', 2 + i * 3, 2));
    foundCity(state, spawnUnit(state, 1, 'peasant', 2, 18));
    for (let i = 0; i < ours; i++) spawnUnit(state, hive, 'soldier', 20 + (i % 5), 8);
    for (let i = 0; i < theirs; i++) spawnUnit(state, 1, 'knight', 20 + (i % 5), 12);
    return { state, hive };
  }

  it('signs things at all, which it could not before', () => {
    const state = board();
    const hive = withHive(state);
    expect(talksWith(state, 0)).toContain(hive);
    expect(signPeace(state, { from: 0, to: hive, gold: 0 })).toBe(true);
    expect(atPeace(state, 0, hive)).toBe(true);
    expect(hostile(state, 0, hive)).toBe(false);
    // And still not on anybody else's behalf, which is slice 1's guarantee
    // now doing real work rather than being protected by `talks()`.
    expect(atPeace(state, 1, hive)).toBe(false);
  });

  it('takes almost anything when it would not survive the war', () => {
    const { state, hive } = table(1, 12);
    const want = wantPeace(state, state.players[hive], state.players[1]);
    expect(want).toBeGreaterThan(DIPLOMACY_AI.asks);
    // Harder than an empire in the same position: *"they won't attack if they
    // know they will be destroyed as that counters survival."*
    const theirs = wantPeace(state, state.players[1], state.players[hive]);
    expect(want).toBeGreaterThan(Math.abs(theirs));
  });

  it('is only mildly interested in a war it is winning', () => {
    const { state, hive } = table(12, 1);
    const want = wantPeace(state, state.players[hive], state.players[1]);
    expect(want).toBeLessThan(0);
    // Survival is not appetite. An empire this far ahead is far keener to
    // press on than the Hive is.
    const theirs = wantPeace(state, state.players[1], state.players[hive]);
    expect(want).toBeGreaterThan(Math.min(theirs, -HIVE_TABLE.sated - 0.0001));
    expect(want).toBeGreaterThanOrEqual(-HIVE_TABLE.sated);
  });

  it('does not hold a broken promise against anybody', () => {
    const { state, hive } = table(6, 6);
    const before = wantPeace(state, state.players[hive], state.players[1]);
    (state.diplomacy ??= {}).distrust = { 1: 3 };
    expect(betrayals(state, 1)).toBe(3);
    // An empire would knock the offer down for this. The Hive gains nothing by
    // remembering it: a side that reneged last century is exactly as strong as
    // it is now, and strength is the question.
    expect(wantPeace(state, state.players[hive], state.players[1])).toBe(before);
  });

  it('wants ground while it is short of Hives', () => {
    const { state, hive } = table(6, 6);
    const roomy = wantPeace(state, state.players[hive], state.players[1]);
    // Take all but one away: now it needs somewhere to grow, and ground is
    // what somebody else is standing on.
    const keep = state.cities.find((c) => c.owner === hive)!;
    state.cities = state.cities.filter((c) => c.owner !== hive || c === keep);
    expect(wantPeace(state, state.players[hive], state.players[1])).toBeLessThan(roomy);
  });
});

/**
 * Section 135 slice 4: the number finally gets read.
 *
 * Until here `standing` accrued, the Talks screen showed it, and not one rule
 * in the game consulted it. Two things read it now -- who the AI walks at, and
 * whether it will come to the table at all -- and separately the AI weighs how
 * the war has *gone* as well as how it stands.
 */
describe('standing in the AI’s decisions (section 135)', () => {
  /** Two sides at war, with somewhere to live so nobody is eliminated. */
  function atWar() {
    const state = board();
    foundCity(state, spawnUnit(state, 0, 'peon', 4, 4));
    foundCity(state, spawnUnit(state, 1, 'peasant', 25, 15));
    for (let i = 0; i < 5; i++) spawnUnit(state, 0, 'orc', 6 + i, 6);
    for (let i = 0; i < 5; i++) spawnUnit(state, 1, 'footman', 20 + i, 13);
    noteClash(state, 0, 1);
    return state;
  }

  it('starts a war clock on the first shot, and not on the next one', () => {
    const state = board();
    expect(warLength(state, 0, 1)).toBe(0);
    noteClash(state, 0, 1);
    expect(warLength(state, 0, 1)).toBe(0);
    state.turn += 10;
    // Still the same war, so the clock reads from the first shot.
    noteClash(state, 0, 1);
    expect(warLength(state, 0, 1)).toBe(10);
  });

  it('starts a new clock when a war has gone quiet and begun again', () => {
    const state = board();
    noteClash(state, 0, 1);
    state.turn += PEACE.warMemory + 5;
    expect(atWarLately(state, 0, 1)).toBe(false);
    noteClash(state, 0, 1);
    expect(warLength(state, 0, 1)).toBe(0);
  });

  it('counts what the war has cost each side, and forgets it on a peace', () => {
    const state = atWar();
    noteFight(state, 0, 1, 1);
    noteFight(state, 0, 1, 1);
    noteFight(state, 0, 1, 0);
    expect(lossesIn(state, 0, 1, 1)).toBe(2);
    expect(lossesIn(state, 0, 1, 0)).toBe(1);
    signPeace(state, { from: 0, to: 1, gold: 0 });
    // The next war is its own war, argued about on its own terms.
    expect(lossesIn(state, 0, 1, 1)).toBe(0);
    expect(warLength(state, 0, 1)).toBe(0);
  });

  it('wants a long war over more than a short one', () => {
    const state = atWar();
    const fresh = wantPeace(state, state.players[0], state.players[1]);
    // Kept current with a shot every few turns, or it lapses: a war nobody has
    // fought for `warMemory` turns is over, and the clock stops with it. The
    // first draft of this test simply advanced the calendar and measured a war
    // that had quietly ended.
    for (let i = 0; i < 5; i++) {
      state.turn += PEACE.longWar / 5;
      noteClash(state, 0, 1);
    }
    expect(warLength(state, 0, 1)).toBe(PEACE.longWar);
    const tired = wantPeace(state, state.players[0], state.players[1]);
    expect(tired).toBeGreaterThan(fresh);
    expect(tired - fresh).toBeCloseTo(DIPLOMACY_AI.tiring, 5);
  });

  it('wants a costly war over more than a cheap one, counting only its own dead', () => {
    const state = atWar();
    // Each side measured against *itself* before and after. Comparing the two
    // sides' numbers directly is what the first draft did, and it compared the
    // Horde's lean against the Kingdom's rather than the dead against nothing.
    const hordeBefore = wantPeace(state, state.players[0], state.players[1]);
    const kingdomBefore = wantPeace(state, state.players[1], state.players[0]);
    for (let i = 0; i < 5; i++) noteFight(state, 0, 1, 0);

    const hordeAfter = wantPeace(state, state.players[0], state.players[1]);
    expect(hordeAfter - hordeBefore).toBeCloseTo(5 * DIPLOMACY_AI.bleeding, 5);
    // And from the other chair those same five deaths are somebody else's,
    // which is the asymmetry that makes a one-sided war end.
    expect(wantPeace(state, state.players[1], state.players[0])).toBe(kingdomBefore);
  });

  it('leaves all of that alone with the lever off', () => {
    const state = atWar();
    DIPLOMACY_AI.weighsTheWar = false;
    try {
      const fresh = wantPeace(state, state.players[0], state.players[1]);
      state.turn += PEACE.longWar * 2;
      for (let i = 0; i < 10; i++) noteFight(state, 0, 1, 0);
      expect(wantPeace(state, state.players[0], state.players[1])).toBe(fresh);
    } finally {
      DIPLOMACY_AI.weighsTheWar = true;
    }
  });

  it('will not come to the table with a side it is Angered at', () => {
    const state = atWar();
    expect(willTalkTo(state, 0, 1)).toBe(true);
    adjustStanding(state, 0, 1, STANDING.worst);
    expect(moodName(state, 0, 1)).toBe('War');
    expect(standing(state, 0, 1)).toBeLessThanOrEqual(DIPLOMACY_AI.refuses);
    expect(willTalkTo(state, 0, 1)).toBe(false);
    // And no amount of gold moves it, which is what a floor means.
    state.players[1].gold = 500;
    expect(aiAccepts(state, { from: 1, to: 0, gold: 400 })).toBe(false);
  });

  it('still tears up a treaty with a side it will not talk to', () => {
    const state = atWar();
    signPeace(state, { from: 0, to: 1, gold: 0 });
    adjustStanding(state, 0, 1, STANDING.worst);
    expect(willTalkTo(state, 0, 1)).toBe(false);
    // Refusing to talk is not refusing to act, and a side that hates you is
    // exactly the side that goes back on its word.
    expect(breakPeace(state, 0, 1)).toBe(true);
  });

  it('walks at a side it hates before one it merely dislikes', () => {
    const state = board();
    for (const p of state.players) p.explored.fill(1);
    const hive = withHive(state);
    const ours = spawnUnit(state, 0, 'orc', 15, 10);
    // Two enemy towns exactly as far away in opposite directions.
    foundCity(state, spawnUnit(state, 1, 'peasant', 5, 10));
    foundCity(state, spawnUnit(state, hive, 'grub', 25, 10));
    state.units = state.units.filter((u) => u === ours || u.owner === 0);

    // Level standing: the tie is broken by whatever the scan finds first.
    const even = nearestEnemyTarget(state, 0, ours);
    expect(even).not.toBeNull();

    // Now hate one of them.
    adjustStanding(state, 0, hive, STANDING.worst);
    const hated = nearestEnemyTarget(state, 0, ours);
    expect(hated).toEqual({ x: 25, y: 10 });

    // And with the lever off, the grudge is invisible again.
    DIPLOMACY_AI.readsStanding = false;
    try {
      expect(nearestEnemyTarget(state, 0, ours)).toEqual(even);
    } finally {
      DIPLOMACY_AI.readsStanding = true;
    }
  });

  it('costs the breaker standing with everybody who was watching', () => {
    const state = atWar();
    const hive = withHive(state);
    signPeace(state, { from: 0, to: 1, gold: 0 });
    const watchedBefore = standing(state, 0, hive);
    breakPeace(state, 0, 1);
    // The victim pays full price; the onlooker a smaller one.
    expect(standing(state, 0, hive)).toBe(watchedBefore + STANDING.brokenElsewhere);
    expect(STANDING.brokenElsewhere).toBeGreaterThan(STANDING.broken);
  });
});

describe('what a treaty carries (section 180)', () => {
  it('prices a tribute as a share of the payer, capped under the balance of power', () => {
    // A fifth of the purse, offered; a quarter, demanded.
    expect(tributeOf(400, 'offer')).toBe(80);
    expect(tributeOf(400, 'demand')).toBe(100);

    // The cap binds before a hoard can. It is below `goldScale` times the
    // strength clamp on purpose, so gold never outweighs the war itself.
    expect(tributeOf(10_000, 'offer')).toBe(TRIBUTE.cap);
    expect(TRIBUTE.cap / DIPLOMACY_AI.goldScale).toBeLessThan(1.5);

    // Nobody pays what they do not have, and a rung the floor swallows is
    // nothing rather than a token.
    expect(tributeOf(40, 'offer')).toBe(0);
    expect(tributeOf(0, 'demand')).toBe(0);
    expect(tributeOf(60, 'offer')).toBe(12);
  });

  it('is the old flat figure, floorless, with the lever off', () => {
    // Saved and put back, not set back to `true`: a test that restores the
    // shipped value by name leaves every test after it measuring the shipped
    // game whatever the source says, and this one hid exactly that.
    const was = TRIBUTE.proportional;
    TRIBUTE.proportional = false;
    try {
      expect(tributeOf(400, 'offer')).toBe(25);
      expect(tributeOf(400, 'demand')).toBe(30);
      // Floorless, which is the point: the off arm has to be the old game and
      // the old game let a pauper offer its last five coins.
      expect(tributeOf(5, 'offer')).toBe(5);
    } finally {
      TRIBUTE.proportional = was;
    }
  });

  it('offers out of its own purse when outmatched and demands out of theirs when ahead', () => {
    const state = board();
    state.players[0].gold = 300;
    state.players[1].gold = 800;
    const [me, them] = [state.players[0], state.players[1]];

    // Evenly matched: nothing on the table either way.
    spawnUnit(state, 0, 'orc', 5, 5);
    spawnUnit(state, 1, 'orc', 20, 5);
    expect(aiTerms(state, me, them).gold).toBe(0);

    // Badly outmatched, it offers a fifth of its own 300 -- not of their 800.
    for (let i = 0; i < 6; i++) spawnUnit(state, 1, 'orc', 20 + i, 7);
    expect(aiTerms(state, me, them).gold).toBe(60);

    // Well ahead, it demands a quarter of their purse, and the cap binds.
    state.units.length = 0;
    for (let i = 0; i < 8; i++) spawnUnit(state, 0, 'orc', 5 + i, 5);
    spawnUnit(state, 1, 'orc', 20, 5);
    expect(aiTerms(state, me, them).gold).toBe(-TRIBUTE.cap);
    state.players[1].gold = 200;
    expect(aiTerms(state, me, them).gold).toBe(-50);
  });
});

/**
 * Section 183. The tally exists because section 180 pre-registered "read
 * banked gold per side" and then measured 324 games that could not answer it:
 * nothing in the game recorded a payment, and nothing noticed.
 */
describe('what a treaty was actually billed (section 183)', () => {
  it('records the payment on both sides, in gold and in treaties', () => {
    const state = board();
    state.players[0].gold = 100;
    state.players[1].gold = 10;
    signPeace(state, { from: 0, to: 1, gold: 40 });

    expect(tributeTally(state, 0), 'the payer').toEqual({
      paid: 40,
      got: 0,
      bills: 1,
      takes: 0,
    });
    expect(tributeTally(state, 1), 'the payee').toEqual({
      paid: 0,
      got: 40,
      bills: 0,
      takes: 1,
    });
  });

  it('counts a demand as the other side paying, and adds a second treaty up', () => {
    const state = board();
    state.players[0].gold = 100;
    state.players[1].gold = 100;
    // Negative gold is a demand: 0 signs, 1 pays.
    signPeace(state, { from: 0, to: 1, gold: -30 });
    delete state.diplomacy!.pairs![pairKey(0, 1)]!.peace;
    signPeace(state, { from: 0, to: 1, gold: -25 });

    expect(tributeTally(state, 1)).toEqual({ paid: 55, got: 0, bills: 2, takes: 0 });
    expect(tributeTally(state, 0)).toEqual({ paid: 0, got: 55, bills: 0, takes: 2 });
  });

  it('reads zeroes for a side that has never been billed, rather than nothing', () => {
    const state = board();
    // A treaty with no gold on it is not a bill, and a side that has signed
    // nothing at all is not missing from the table -- "never billed" is the
    // answer section 180 could not tell apart from "not recorded".
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(tributeTally(state, 0)).toEqual({ paid: 0, got: 0, bills: 0, takes: 0 });
    expect(tributeTally(state, 1)).toEqual({ paid: 0, got: 0, bills: 0, takes: 0 });
    expect(state.diplomacy?.tribute, 'and nothing is stored at all').toBeUndefined();
  });

  it('survives a save and a load', () => {
    const state = board();
    state.players[0].gold = 100;
    signPeace(state, { from: 0, to: 1, gold: 60 });
    const back = deserialize(serialize(state));
    expect(tributeTally(back, 0).paid).toBe(60);
    expect(tributeTally(back, 1).takes).toBe(1);
  });
});

describe('section 158: how a side feels about another seat of itself', () => {
  /** A twin of the player's own side, seated as a third player. */
  function withTwin(state: GameState, faction: 'orc' | 'human'): number {
    const id = state.players.length;
    state.players.push({ ...state.players[1], id, faction, name: 'The Other One' });
    state.players[0].faction = faction;
    return id;
  }

  it('is nothing at all between two different sides', () => {
    const state = board();
    // The whole test is `a.faction === b.faction`, which is why this costs
    // the other three sides nothing to carry.
    expect(kinship(state, state.players[0], state.players[1])).toBe(0);
  });

  it('warms two Kingdoms and keeps them warm', () => {
    const state = board();
    const twin = withTwin(state, 'human');
    state.turn = 1;
    const early = kinship(state, state.players[0], state.players[twin]);
    state.turn = 400;
    const late = kinship(state, state.players[0], state.players[twin]);
    expect(early, 'Kingdoms prefer each other').toBeGreaterThan(0);
    expect(late, 'and go on preferring each other').toBeCloseTo(early, 5);
  });

  it('warms two Hordes and then turns them on each other', () => {
    const state = board();
    const twin = withTwin(state, 'orc');
    state.turn = 1;
    const early = kinship(state, state.players[0], state.players[twin]);
    state.turn = 400;
    const late = kinship(state, state.players[0], state.players[twin]);
    expect(early, 'they start as kin').toBeGreaterThan(0);
    expect(late, 'and do not end that way').toBeLessThan(0);
  });

  it('stops souring rather than souring for ever', () => {
    const state = board();
    const twin = withTwin(state, 'orc');
    state.turn = DIPLOMACY_AI.soursBy;
    const at = kinship(state, state.players[0], state.players[twin]);
    state.turn = DIPLOMACY_AI.soursBy * 4;
    expect(kinship(state, state.players[0], state.players[twin])).toBeCloseTo(at, 5);
  });

  it('carries a soured Horde pair past the bar that tears up a treaty', () => {
    // The reason there is no second lever: breaking is `want <= breaksAt(me)`
    // on this same number, so souring does not merely decline peace.
    const state = board();
    const twin = withTwin(state, 'orc');
    state.turn = 400;
    const soured = kinship(state, state.players[0], state.players[twin]);
    expect(soured, 'past the Horde s own break bar on its own').toBeLessThanOrEqual(
      DIPLOMACY_AI.breaks.orc,
    );
  });

  it('moves what the AI actually wants, not only its own number', () => {
    const state = board();
    const twin = withTwin(state, 'orc');
    state.turn = 1;
    const warm = wantPeace(state, state.players[0], state.players[twin]);
    state.turn = 400;
    const cold = wantPeace(state, state.players[0], state.players[twin]);
    expect(cold, 'the same pair, later').toBeLessThan(warm);
  });

  it('is off when the switch is off, for a sweep arm that asks', () => {
    const state = board();
    const twin = withTwin(state, 'orc');
    const was = DIPLOMACY_AI.kinship;
    DIPLOMACY_AI.kinship = false;
    try {
      expect(kinship(state, state.players[0], state.players[twin])).toBe(0);
    } finally {
      DIPLOMACY_AI.kinship = was;
    }
  });
});

describe('section 158 second run: the pair tallies name which side', () => {
  /**
   * The first run seated one twin, so `kinMade` and `kinBroke` were Horde
   * figures wearing a neutral name -- and the claim they were built to test
   * is that the sides *differ*. A pooled count cannot show a difference
   * between its own halves, however many games it is taken over.
   */
  function seatTwins(state: GameState): { orc2: number; human2: number } {
    const orc2 = state.players.length;
    state.players.push({ ...state.players[0], id: orc2, faction: 'orc', name: 'Other Horde' });
    const human2 = state.players.length;
    state.players.push({ ...state.players[1], id: human2, faction: 'human', name: 'Other Kingdom' });
    state.players[0].faction = 'orc';
    state.players[1].faction = 'human';
    return { orc2, human2 };
  }

  it('counts a pair of each side, and keeps them apart', () => {
    const state = board();
    resetPairTrace();
    seatTwins(state);
    countPairs(state);
    expect(PAIR_TRACE.pairsKin, 'one Horde pair and one Kingdom pair').toBe(2);
    expect(PAIR_TRACE.pairsKinBy.orc).toBe(1);
    expect(PAIR_TRACE.pairsKinBy.human).toBe(1);
  });

  it('files a broken treaty under the side that broke it', () => {
    const state = board();
    resetPairTrace();
    const { orc2, human2 } = seatTwins(state);
    signPeace(state, { from: 0, to: orc2, gold: 0 });
    signPeace(state, { from: 1, to: human2, gold: 0 });
    breakPeace(state, 0, orc2);
    expect(PAIR_TRACE.brokeKin, 'one broken, pooled').toBe(1);
    expect(PAIR_TRACE.brokeKinBy.orc, 'and it was the Hordes').toBe(1);
    expect(PAIR_TRACE.brokeKinBy.human, 'the Kingdoms broke nothing').toBeUndefined();
    expect(PAIR_TRACE.signedKinBy.orc).toBe(1);
    expect(PAIR_TRACE.signedKinBy.human).toBe(1);
  });

  it('leaves a treaty between two different sides out of the kin tallies', () => {
    const state = board();
    resetPairTrace();
    seatTwins(state);
    signPeace(state, { from: 0, to: 1, gold: 0 });
    expect(PAIR_TRACE.signedKin).toBe(0);
    expect(PAIR_TRACE.signedOther).toBe(1);
    expect(Object.keys(PAIR_TRACE.signedKinBy)).toHaveLength(0);
  });

  it('empties the by-side tallies between games', () => {
    const state = board();
    resetPairTrace();
    const { orc2 } = seatTwins(state);
    signPeace(state, { from: 0, to: orc2, gold: 0 });
    expect(PAIR_TRACE.signedKinBy.orc).toBe(1);
    resetPairTrace();
    expect(PAIR_TRACE.signedKinBy.orc, 'a stale key is a count from last game').toBeUndefined();
  });
});
