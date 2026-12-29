import { AI_TUNING, PERSONALITIES, runAiTurn } from '../src/ai/ai';
import { ATTRITION, unitType } from '../src/model/units';
import { DRAIN, SPLIT } from '../src/sim/abilities';
import { CALM, DISORDER, MILITIA, POSTING, RESETTLE, RUIN, SETTLER, SUPPLY } from '../src/sim/city';
import { FORTIFY_BONUS_REF, XP } from '../src/sim/combat';
import { DIFFICULTIES } from '../src/sim/difficulty';
import { NAVAL, NAVAL_TRACE } from '../src/ai/naval';
import { INTIMIDATE, LEGION, RAIDER_TIERS } from '../src/sim/wilds';
import {
  PAIR_TRACE,
  PEACE,
  STANDING,
  TRIBUTE,
  countPairs,
  resetPairTrace,
  tributeTally,
} from '../src/sim/diplomacy';
import { bribeTally } from '../src/sim/bribery';
import { CONTACT, haveMet } from '../src/sim/contact';
import { NEGOTIATION } from '../src/model/factions';
import { DISGUISE } from '../src/sim/disguise';
import { SPY, SPY_TRACE, resetSpyCoverage, townsCovered } from '../src/sim/spying';
import { UNSEEN, UNSEEN_TRACE } from '../src/sim/unseen';
import { SABOTAGE } from '../src/sim/sabotage';
import { TURNING } from '../src/sim/turning';
import { GOSSIP } from '../src/sim/gossip';
import { INCITE } from '../src/sim/incite';
import { BRIBE } from '../src/sim/bribery';
import { SETTLERS } from '../src/sim/founding';
import { HIVE_WORKS } from '../src/sim/hivekin';
import { DISPERSAL, GUEST_LIST } from '../src/sim/dispersal';
import { BUILD_ORDER, ENDING_ROAD } from '../src/sim/research';
import { UPGRADES } from '../src/model/upgrades';
import { DIPLOMACY_AI } from '../src/ai/diplomacy';
import { GOBLIN_SCOUT } from '../src/model/units';
import type { DifficultyId, FactionId, GameState, VictoryKind } from '../src/model/types';
import { FACTIONS, SEAT_IDS, TWIN_MARK, factionOfSeat } from '../src/model/factions';
import { PREY, RAIDED } from '../src/sim/barbarians';
import { RUINS } from '../src/sim/ruins';
import { HIVE_ENDING, HIVEKIN, QUEEN } from '../src/sim/hivekin';
import { ARRIVALS } from '../src/sim/arrivals';
import { TECHS, TECHS_BY_ID } from '../src/model/techs';
import { BURROW } from '../src/sim/burrow';
import { PILLAGE, ROADS, connectedByRoad } from '../src/sim/roads';
import { POSTS } from '../src/sim/posts';
import { TRADE, tradeGold, tradeLinks } from '../src/sim/trade';
import { capitalOf } from '../src/sim/city';
import { createGame, playerCities, playerUnits } from '../src/sim/gamestate';
import { SACKING } from '../src/sim/movement';
import { BEAKERS_PER_TRADE } from '../src/sim/research';
import { SPECIALS } from '../src/model/terrain';
import { SPELL_TURNS } from '../src/sim/status';
import {
  ALT_VICTORY,
  ENDING_FOCUS,
  ENDING_HOIST,
  ENDING_LIST,
  endingFor,
  endingWorks,
  workStanding,
} from '../src/sim/endings';

/**
 * The advance that opens this faction's works, read off the tech table.
 *
 * Copied deliberately from `endingsprobe.run.test.ts` rather than imported
 * from it: a probe importing the sweep is the direction this repo's
 * dependencies run, and the reverse would make every sweep load a probe. It
 * reads the advance off `endingWorks` and `TECHS`, so re-rooting an ending
 * keeps both right without either being edited.
 */
function openingAdvance(faction: FactionId): string | null {
  const kind = endingFor(faction);
  if (!kind) return null;
  const works = endingWorks(kind).map((w) => w.id);
  return TECHS.find((x) => x.buildings.some((b) => works.includes(b)))?.id ?? null;
}

/**
 * Whether this side has learned the advance that opens its own ending --
 * `undefined` for a side that no longer holds a city.
 *
 * Exported so the rule can be tested without playing a game. The `undefined`
 * is the entire point of the function and a test that cannot reach it is a
 * test of `meanPerSide` instead, which is how the first version of this
 * shipped green against code that did not have it.
 */
export function endingRoadOf(state: GameState, id: number): number | undefined {
  if (playerCities(state, id).length === 0) return undefined;
  const advance = openingAdvance(state.players[id].faction);
  return advance && state.players[id].techs.includes(advance) ? 1 : 0;
}

/** How many of this side's works stand; `undefined` once it holds no city. */
export function endingWorksOf(state: GameState, id: number): number | undefined {
  if (playerCities(state, id).length === 0) return undefined;
  const kind = endingFor(state.players[id].faction);
  if (!kind) return 0;
  return endingWorks(kind).filter((w) => workStanding(state, id, w.id)).length;
}
import { DOMINANCE, REGEN, SCORE_WEIGHTS, beginPlayerTurn, endPlayerTurn } from '../src/sim/turn';
import { FOLLIES } from '../src/sim/follyEffects';
import { TERRAFORM } from '../src/sim/terraform';
import { AUTO_TILES } from '../src/sim/city';

/**
 * A repeatable way to measure a rules change.
 *
 * Every balance question so far was answered by a script written from scratch
 * for that question, and two of them were invalid in ways that looked like
 * results (section 59). The methodology was sound and lived nowhere: two arms,
 * two seed sets, controls emulated through the mutable constants rather than
 * through `git stash`. This is that methodology as code, so the next question
 * is a dozen lines of arms rather than two hundred lines of fresh harness with
 * fresh ways to be wrong.
 *
 * What it will not let you do is the thing that went wrong before: **two arms
 * that are secretly the same code**. `git stash push -- <paths>` rejects the
 * entire pathspec when any one path is untracked, so a control arm that stashed
 * `src/` alongside a new test file stashed nothing and ran the new code twice.
 * The output was two arms identical to the decimal. Here, the settings are read
 * back after each arm sets itself up and compared, and a sweep whose arms leave
 * the game in the same state refuses to run at all.
 */

// ------------------------------------------------------------------- levers

/**
 * How each game is set up, as opposed to the rules it is played under.
 *
 * A lever like the others so the identity check can see it. Raiders are a
 * setting chosen at the start of a game rather than a constant a rule reads, so
 * nothing in `LEVERS` moved when they were switched on -- and an arm with raiders
 * against an arm without would have been refused as the same arm run twice,
 * which is section 59's check being right about the wrong thing.
 *
 * Off by default, so every earlier number in this file and the balance band in
 * `tests/balance.test.ts` still describe the game they were taken from.
 */
export const NEW_GAME: {
  barbarians: boolean;
  difficulty: DifficultyId;
  world: 'continent' | 'archipelago';
  /**
   * Which side seat 0 is created as. Undefined is the Horde, which is what
   * `createGame` defaults to and what every measurement in this project has
   * been taken with.
   *
   * Here so a probe can ask "what if the person at the keyboard were somebody
   * else" without building its own runner -- which is the thing
   * `probe-and-sweep-same-game` exists to stop.
   */
  playerFaction?: FactionId;
  /**
   * Section 158: who is in the game, when it is not everybody once each.
   *
   * Undefined is the five-sided default every measurement in this project has
   * been taken with, and it must stay the default -- a crowded game is a
   * different game, not a better-sampled one. This exists so an arm can ask
   * for one, which is the only way the seat columns are ever exercised.
   */
  opponents?: FactionId[];
  /**
   * Section 158, second run: the turn limit, because a crowded game needs a
   * longer one and the harness was never told.
   *
   * The new-game screen scales its default -- 300 at five sides, 400 at seven
   * -- and the sweep does not go through the screen, so every arm the first
   * run played was capped at the 300 in `gamestate.ts`. Six sides left two
   * games in five with no winner at that cap, and seven would be worse. An
   * arm that wants to measure the game a player is actually handed has to ask
   * for the cap that player gets.
   *
   * Undefined is `createGame`'s own 300, which is what every measurement
   * before this one was taken at. It stays the default.
   */
  maxTurns?: number;
} = {
  barbarians: false,
  playerFaction: undefined,
  // Ships: the archipelago is its own world, measured as an arm of its own.
  world: 'continent',
  // Section 113. Seat 0 is created as the player's and handed to the AI, so it
  // keeps the player's side of the level: patience at home, full prices, while
  // seat 1 gets the AI's discount. That is how a level is measured.
  difficulty: 'normal',
};

/**
 * Every constant a sweep is allowed to move, by name.
 *
 * The list is here rather than at each call site so that the identity check
 * below sees the whole surface: an arm that changes something missing from this
 * table would be invisible to it, and the sweep would refuse to run a
 * comparison that is in fact real.
 */
export const LEVERS: Record<string, object> = {
  AI_TUNING,
  ALT_VICTORY,
  FOLLIES,
  TERRAFORM,
  AUTO_TILES,
  DIFFICULTIES,
  NAVAL,
  GOBLIN_SCOUT,
  RAIDER_TIERS,
  INTIMIDATE,
  LEGION,
  RUINS,
  HIVEKIN,
  // Section 160: the arrival order and the stagger switch. Registered the day
  // the order became a lever, because the identity guard compares *settings*
  // and an arm moving something it cannot see is refused as a duplicate --
  // which is how `no want` and `no dispersal` turned out to be one arm.
  ARRIVALS,
  HIVE_ENDING,
  BURROW,
  QUEEN,
  PREY,
  PEACE,
  /**
   * Section 180: what a treaty carries, and when it carries anything.
   *
   * Registered the day the arm was written, and the guard still caught it
   * first: the smoke run refused `flat 25 and 30` and `a share of the purse`
   * as one arm run twice, because the fingerprint could not see the setting
   * that separates them. That is the third time this comment has been written
   * about a different constant, which is the argument for the rule rather
   * than against it.
   */
  TRIBUTE,
  // Section 135. Both of them, because an arm that moved one and not the other
  // would otherwise be invisible to the identity check below -- which is what
  // happened the first time slice 3's arms were run, and the guard caught it.
  STANDING,
  CONTACT,
  NEGOTIATION,
  DISGUISE,
  SPY,
  // Section 138: the high tier. In the table the day it was written, so an
  // arm that turns it off is a real arm rather than a duplicate the identity
  // check refuses.
  UNSEEN,
  SABOTAGE,
  TURNING,
  GOSSIP,
  INCITE,
  // Section 184: buying a town. In the fingerprint the day the rule was
  // written, so the arm that measures it is a real arm and not a duplicate.
  BRIBE,
  // Section 188: what a settler costs. Registered before the arm was written,
  // for the reason the two comments above give.
  SETTLERS,
  HIVE_WORKS,
  /**
   * Section 153: the Unbound's whole rule, and the thing their ending does.
   *
   * In the table before the first arm that moves them, which is the point of
   * the two comments above: an arm that changes a lever the fingerprint
   * cannot see is an arm the identity check calls a duplicate, and a sweep
   * that refuses to run is the *good* outcome of that mistake.
   */
  DISPERSAL,
  /**
   * Section 155: the upgrade switch and the fee for one already standing.
   *
   * Registered with the mechanism rather than with the first arm that moves
   * it, for the reason the two notes above give. It is also the first lever
   * here a *player* can set, so the fingerprint is doing double duty: an arm
   * that ticks the box is a different game, and `createGame` takes this as the
   * default for `settings.upgrades` precisely so that setting it here is
   * enough to get it.
   */
  UPGRADES,
  /**
   * Section 171: the length of each faction's road to its ending advance.
   *
   * Registered the moment the lever exists, for the reason the notes above
   * give -- and this one especially, because section 169 found the road is the
   * column that explains the win shares, so an arm on it that the fingerprint
   * could not see would be the most expensive duplicate this guard has ever
   * refused to catch.
   */
  ENDING_ROAD,
  /**
   * Section 230: the fourth situational branch, and its town floor.
   *
   * **The smoke caught this missing.** Registered after the arms were written,
   * which meant the identity guard read all three as the same settings and
   * refused the run in 1.6 seconds -- the `SWEEP_FOCUS` ladder moves nothing
   * else, so without this entry it is one arm run three times. Exactly what
   * the guard is for, and the second time this arc has been handed the answer
   * by an eighteen-game smoke before paying for the real thing.
   */
  ENDING_FOCUS,
  /**
   * Section 231: whether the Wandering Folk's own ending road is on their
   * research list.
   *
   * Registered with the lever this time rather than after the arms, which is
   * what `ENDING_FOCUS` above had to learn from a refused smoke. It matters
   * more here than for most entries, because the change this gates is a data
   * edit in `PERSONALITIES.wandering` -- the identity guard can only see it
   * through this table, so without the entry a two-arm ladder would
   * fingerprint as one arm run twice and be refused, or worse, the control arm
   * would have had to be a stashed edit.
   */
  ENDING_LIST,
  /**
   * Section 232: how deep a side may let its own ending road sink in its list.
   *
   * A number rather than a flag, so this one has a dose and a ladder -- which
   * is what section 229 asked for and section 231 could not give, its change
   * being on or off with nothing in between.
   */
  ENDING_HOIST,
  /**
   * Section 176: whether what a city can build arrives in cost order or in the
   * order its advances did. Registered with the lever, as everything above is
   * -- and this one matters especially, because `AI_TUNING` is already in this
   * table and an arm that moved only `keepBuilding` would fingerprint as
   * different while an arm that moved only this one would not.
   */
  BUILD_ORDER,
  GUEST_LIST,
  DIPLOMACY_AI,
  ATTRITION,
  BEAKERS_PER_TRADE,
  CALM,
  DISORDER,
  DOMINANCE,
  DRAIN,
  FORTIFY_BONUS_REF,
  MILITIA,
  NEW_GAME,
  POSTING,
  REGEN,
  RESETTLE,
  PERSONALITIES,
  PILLAGE,
  POSTS,
  ROADS,
  TRADE,
  RUIN,
  SACKING,
  SCORE_WEIGHTS,
  SETTLER,
  SPECIALS,
  SPELL_TURNS,
  SPLIT,
  SUPPLY,
  XP,
  /**
   * Two advances, registered as levers because section 136 measures a change
   * to *what they grant* rather than to a tuning number.
   *
   * Unusual, and the alternative is worse: an arm that mutates a tech table
   * the fingerprint cannot see is an arm the identity check calls a duplicate,
   * which is the section 59 trap wearing a different hat. `PERSONALITIES` is
   * already in here for the same reason -- `control()` rewrites its
   * `techPriority` and the snapshot has to notice.
   */
  FIRST_HIVEKIN: TECHS_BY_ID['first-hivekin'],
  CASTE_FODDER: TECHS_BY_ID['caste-fodder'],
};

/**
 * Every road out, in one place, so the summary row cannot miss one.
 *
 * Section 156. The row named six kinds by hand -- `conquest`, `dominance`,
 * `points`, `portal`, `object`, `hive` -- which was right when there were
 * three factions and silently wrong once there were five. Section 153's sweep
 * reported **sixteen Spirit Party wins as nothing at all**, and the Wandering
 * Folk's Circling Caravan had no column either.
 *
 * That is section 140's own finding repeated: its note says *"a report that
 * cannot name the third side's ending cannot show the third side winning"* --
 * and then the fourth and fifth arrived and nobody read the row again. The
 * `routes` field held every kind the whole time; only the printing dropped
 * them.
 */
const VICTORY_KINDS: readonly VictoryKind[] = [
  'conquest',
  'dominance',
  'points',
  'draw',
  'portal',
  'object',
  'hive',
  'circle',
  'party',
];

/** What every lever says right now, as one comparable string. */
export function settingsSnapshot(): string {
  return JSON.stringify(
    Object.fromEntries(Object.keys(LEVERS).sort().map((k) => [k, LEVERS[k]])),
  );
}

/** Put every lever back where it was. Always called, even when a sweep throws. */
function restoreLevers(saved: Record<string, object>): void {
  for (const [name, values] of Object.entries(saved)) {
    Object.assign(LEVERS[name], values);
  }
}

function saveLevers(): Record<string, object> {
  return Object.fromEntries(
    Object.entries(LEVERS).map(([k, v]) => [k, structuredClone(v)]),
  );
}

// -------------------------------------------------------------------- games

/**
 * A measure taken per side, keyed by **faction** rather than by seat.
 *
 * Section 140. Every one of these used to be `[number, number]`, meaning seat
 * 0 and seat 1 -- which meant the Horde and the Kingdom for as long as those
 * were the only two seats there could be. Section 139 made the sides in a game
 * a choice, so seat 1 is now whoever was picked first and a seat may not exist
 * at all. A column headed `hum` that reported whatever sat in seat 1 would
 * have been wrong without ever looking wrong.
 *
 * **A missing key means that side was not in the game**, which is not the same
 * as a side that was in it and ended with nothing. The averages below count
 * only the games a side actually played, or a faction present in half the
 * games would report half its real size and read as weak.
 */
export type PerSide = Partial<Record<string, number>>;

/**
 * Section 158: which seat of its side this player is, as a column key.
 *
 * Computed from the state rather than handed round, because three callers
 * need it and two of them run *during* the game -- a sack and an agent abroad
 * are both recorded long before the end-of-game roll-up exists. Seats are
 * counted in player-id order, which is stable for the whole game: a side that
 * emerges late, as the Hive does, is appended and keeps its place.
 *
 * The first seat of a side is its plain faction id, so a five-sided game is
 * byte-identical to what this file has always written.
 */
export function seatIdOf(state: GameState, playerId: number): string {
  const me = state.players[playerId];
  if (!me) return 'unknown';
  let n = 0;
  for (const p of state.players) {
    if (p.barbarian || p.faction !== me.faction) continue;
    n++;
    if (p.id === playerId) break;
  }
  return n <= 1 ? me.faction : `${me.faction}${TWIN_MARK}`;
}

export interface Outcome {
  seed: number;
  turns: number;
  winner: number | null;
  /**
   * The side that won, by faction.
   *
   * `winner` is a seat, and a seat is no longer a side: section 139 lets the
   * Hive be picked as the first opponent, in which case it sits in seat 1 and
   * the old `winner > 1` test for "the Hive won" counted it as the Kingdom.
   */
  /**
   * Section 158: a **seat**, not a faction -- so a twin's win is its own and
   * is not added to its original's. Plain faction id for a side's only seat.
   */
  winnerFaction: string | null;
  /** Every non-barbarian side that was in this game, in seat order. */
  /** Section 158: the **seats** in this game, so two Hordes are two entries. */
  sides: string[];
  combats: number;
  /**
   * Cities that changed hands, counted by watching ownership rather than by
   * reading the log: `log()` keeps only the last 400 entries, so anything
   * counted from it over a 300-turn game is a floor and not a total.
   */
  captures: number;
  cities: PerSide;
  /** Total citizens. Weighted heavily by the score, so worth watching. */
  population: PerSide;
  units: PerSide;
  techs: PerSide;
  /**
   * Section 227: whether this side learned the advance that opens its own
   * ending, and how many of its three works are standing at the end.
   *
   * The split section 154 named and `endingsprobe` already reports -- a side
   * that never learns the advance is stopped by **the road**, one that learns
   * it and builds none is stopped by **the price**. It lives here because the
   * probe cannot answer it: at nine seeds a set the Wandering Folk and the
   * Unbound both read 3/18 learned and 0/18 built, while the sweep's 108 games
   * say one of them converts ten endings and the other none. The discriminating
   * signal is in this file's sample size, not the probe's.
   *
   * Computed exactly as `endingsprobe` computes it, off `endingWorks` and the
   * tech table rather than a hard-coded list, so re-rooting an ending does not
   * silently stop this counting.
   */
  endRoad: PerSide;
  endWorks: PerSide;
  ladder: PerSide;
  /** How it ended, or null for a game still going when the half-turns ran out. */
  victory: VictoryKind | null;
  /**
   * Cities of each side raided, counted as it happens for the same reason
   * combats are. Always zero in a game without raiders.
   */
  sacks: PerSide;
  /**
   * A fingerprint of the map and starting positions this game was played on.
   *
   * Two arms can only be compared seed by seed if they played the same map.
   * Section 94 compared an arm with the rule tiles absent against one with them
   * present -- and choosing between two specials draws one more random number
   * in world generation, so the terrain came out identical and every starting
   * position moved. More than half the games changed winner. That was two sets
   * of different games, not one change, and it hid a real effect.
   */
  map: string;
  /** Road tiles on the map when the game ended. Roads have no owner, so one number. */
  roadTiles: number;
  /**
   * Share of each side's cities joined to its own capital by road at the end,
   * orc and human. Here so a roads arm cannot come back "no effect" for the
   * reason section 91 did: because the AI never used the thing at all.
   */
  joined: PerSide;
  /**
   * Trade routes standing at the end, orc and human, and what they pay a turn.
   *
   * Section 106 is an economy change, and these are the same guard as the roads
   * columns: an arm that moves nothing because no AI ever earned a route should
   * say so here rather than read as "no effect".
   */
  links: PerSide;
  routeGold: PerSide;
  /**
   * Gold **banked** at the end, per side. Section 183.
   *
   * Not to be confused with `routeGold` above, which is income a turn from
   * trade routes. Section 180 pre-registered "read banked gold per side" as
   * the first thing to look at, ran 324 games, and then found that the only
   * gold column in this file was the other one. The reading was specified in
   * prose against a column that did not exist, nothing caught it -- not the
   * identity guard, not the suite, not the smoke, because nothing was broken
   * -- and a 92-minute run came back unable to answer the question it was
   * built for. This is that column.
   */
  gold: PerSide;
  /** Tribute gold handed over across the game, per side. */
  tributePaid: PerSide;
  /** Tribute gold taken across the game, per side. */
  tributeGot: PerSide;
  /**
   * 1 if this side was ever billed for tribute in this game, 0 if never. A
   * mean over the arm is therefore the **share of games** it paid in.
   *
   * A share and not a count of treaties, because the question section 180
   * could not answer is "is the Hive ever billed **at all**", and a mean of
   * 0.02 treaties a game prints as `0.0` and reads as never. 2% does not.
   */
  tributeBilled: PerSide;
  /** The same, for being paid: 1 if it ever took tribute, 0 if never. */
  tributeTook: PerSide;
  /**
   * Towns this side bought, and towns bought out from under it. Section 184.
   *
   * **`townsLost` is the column the section was actually missing.** `captures`
   * counts every change of a city's owner, however it happened, so a town
   * bought for gold is a capture by that definition -- which made section
   * 184's pre-registered reading ("cities should move while captures do not")
   * unanswerable. These two separate a war from a purse, and `townsLost`
   * answers the one nobody has measured: *whose* towns are for sale.
   */
  townsBought: PerSide;
  townsLost: PerSide;
  /**
   * Detection, this game. Section 203.
   *
   * Eight numbers rather than one because the question is a chain, and a
   * single `finds` column can only answer the first link of it: the sweep is
   * run (`spySweeps`), a roll is reached and priced by one of two ladders
   * (`spyRollsDressed`, `spyRollsHidden`), some of those are won
   * (`spyFinds`, of which `spyFindsHidden` were against the hidden tier), and
   * then the thing the section is actually about -- whether an agent that has
   * been seen through goes on doing its work (`spyReads`, `spyWrecked`) or
   * stops (`spyLost`).
   *
   * **Not per side**, and they cannot be: `SPY_TRACE` counts the simulation,
   * not the seats. The per-side half of this reading is `agents` below and the
   * win column.
   */
  spySweeps: number;
  spyRollsDressed: number;
  spyRollsHidden: number;
  spyFinds: number;
  spyFindsHidden: number;
  /** Reads taken, works wrecked, and agents lost in the act, across the game. */
  spyReads: number;
  /**
   * Section 210: distinct towns read, summed over the sides.
   *
   * **The canary, not the decision.** `spyReads` counts reports, and 210's
   * probe found a lever that moves reports 43-60% without moving coverage at
   * all. So an arm that changes one and not the other is telling the truth,
   * and an arm that moves neither never reached the mechanism -- which is the
   * distinction 204 had to go back for, and the reason this column is here
   * before the run rather than after it.
   */
  spyCovered: number;
  /**
   * Section 158: treaties signed and torn up, **per pair**, kin against the
   * rest, in the same games. The ratio is the only honest form of the
   * question -- a lever that makes everybody break more has not done what it
   * says, and without the stranger column that would read as a success.
   */
  /** Pairs that had actually met, which is what makes a zero readable. */
  kinMet: number;
  otherMet: number;
  kinSigned: number;
  kinBroke: number;
  otherSigned: number;
  otherBroke: number;
  /**
   * The three kin tallies again, split by which side the pair are two of.
   *
   * The first run seated one twin and could not test its own claim; see the
   * note on `PAIR_TRACE.signedKinBy`. A side with no twin in this game is
   * absent from the record rather than present as a zero -- the table prints
   * a row per side that had a pair, and a zero row would be a pair that
   * signed nothing rather than a pair that did not exist.
   */
  kinMetBy: Partial<Record<string, number>>;
  kinSignedBy: Partial<Record<string, number>>;
  kinBrokeBy: Partial<Record<string, number>>;
  kinPairsBy: Partial<Record<string, number>>;
  spyWrecked: number;
  spyLost: number;
  /**
   * Section 212: yard decisions at which the stranded want held a build back.
   *
   * Zero on every arm but 212's, by construction -- `SPY.strandedWants` is
   * `undefined` in `control()`. It is here so the arm that sets it can be read
   * for reach in the same file as its effect, which section 204 had to go back
   * for. **Yard decisions, not agents**: a side with four towns stranded for
   * fifty turns counts two hundred of these and may have skipped two agents.
   * The column that counts agents is `agents`, per side, further down.
   */
  spyHeld: number;
  /**
   * Section 220: where a loaded carrier decided to go, counted in **both**
   * arms.
   *
   * `invasionPicks` is the denominator. `invasionSofter` is the dose -- the
   * share of those picks that weighing the garrison actually moved, which is
   * zero on any arm leaving `NAVAL.softTarget` at 0 and is what a result
   * should be terciled against rather than taken whole. `invasionAtPeace` is
   * not about the lever at all: it counts picks landing on a side we are not
   * at war with, which `invasionTarget` has never checked.
   */
  invasionPicks: number;
  invasionSofter: number;
  invasionAtPeace: number;
  invasionSkipped: number;
  /**
   * Section 221: whether a landing was ever part of a fleet.
   *
   * `waveWithSibling` is the **existence read** and comes off every arm: how
   * often a carrier set out while another loaded one was already going
   * somewhere. `waveSplit` is how often the two were going to different towns,
   * `waveJoined` the dose of `sharedTarget`. `invasionLanded / landings` is
   * the size of a landing party, which is the number section 118 guessed at
   * and nothing has ever reported.
   */
  waveWithSibling: number;
  waveSplit: number;
  waveJoined: number;
  invasionLandings: number;
  invasionLanded: number;
  invasionLandedBeside: number;
  rendezvousWaits: number;
  rendezvousGaveUp: number;
  /**
   * Section 221, the second instrument: why a landing party is 1.65.
   *
   * `departSoldiers / departures` is how full a boat sails, out of three
   * seats; `departTimeout / departures` is the share that sailed on the clock
   * rather than full. `berths` is what the beach could take and `stuck` is who
   * was left aboard for want of a tile. Between them they say whether the
   * boats leave half empty or arrive with nowhere to go.
   */
  invasionDepartures: number;
  invasionDepartSoldiers: number;
  invasionDepartTimeout: number;
  invasionBerths: number;
  invasionStuck: number;
  beachPicks: number;
  beachRoomChosen: number;
  beachRoomBest: number;
  shellTurns: number;
  shellChances: number;
  shellShots: number;
  shellDamage: number;
  shellKills: number;
  shellAtTarget: number;
  shellDry: number;
  shellRestocks: number;
  shellDryTry: number;
  holdChances: number;
  holdStarts: number;
  holdTurns: number;
  holdGaveUp: number;
  holdShells: number;
  holdShelled: number;
  holdCleared: number;
  /**
   * Spy units alive at the end, per side.
   *
   * The one column that can say an agent *died* of being found. Section 201
   * established what a find is worth on paper -- `appearsTo` stops lying to
   * the finder, so `nearestEnemyTarget` starts scoring that unit as an enemy
   * -- and nothing has ever measured whether the AI then kills it.
   */
  agents: PerSide;
  /**
   * Spy units that left the board during the game, per side.
   *
   * **The column the mechanism actually needs.** `spyLost` above counts the
   * two ways the *rules* take an agent -- caught reading a town, taken at a
   * works -- and neither of them is section 203's route. A found agent dies in
   * an ordinary fight, because `appearsTo` has stopped lying to the finder
   * and `nearestEnemyTarget` now scores it as an enemy, and no counter in the
   * simulation knows that fight was about a spy.
   *
   * Counted here by watching the board rather than by instrumenting
   * `destroyUnit`, which lives in `combat.ts`: `spying.ts` already imports
   * `awardXp` from it, so a counter there would make the two files a cycle.
   *
   * "Left the board" and not "was killed": an agent that is turned leaves this
   * way too, and from the losing side's books that is the same entry.
   */
  agentsLost: PerSide;
  /**
   * Turns summed over the finds made in them, so the arm can report **when** a
   * find happens and not only how many there were.
   *
   * The smoke asked for this. Section 201 priced the ceiling as "5.71 rolls a
   * game would yield 4.9 finds instead of 2.4", which assumes the rolls stay
   * at 5.71 -- and the prediction written beside it says they should *fall*,
   * because an uncovered unit is skipped by the already-seen gate ever after.
   * Both cannot be true, and the 12-game smoke came back with rolls down and
   * finds down with them.
   *
   * There is a reason to expect that rather than noise: a find is per viewer
   * per unit and permanent, so the stock of findable pairs is **bounded** by
   * how many agents are on the board, which the odds do not change. Better
   * odds may therefore buy the same finds *sooner* rather than more of them --
   * and sooner is worth something, since an agent found on turn 90 has 200
   * turns left to be useless in. Without this column that result reads as "the
   * lever does nothing", which is a different and wrong conclusion.
   *
   * A sum rather than a mean per game: the arm's figure is total turns over
   * total finds, so a game with no find contributes nothing to either and
   * there is no division to do here and no empty game to special-case.
   */
  spyFindTurns: number;
}

function deepestGroup(types: string[]): number {
  return types.reduce((max, t) => Math.max(max, Number(t.split('_x')[1] ?? 1)), 1);
}

/** Turns past the limit the loop will run, so every game reaches a verdict. */
const TURN_SLACK = 50;

/**
 * How many half-turns a game needs to reach its verdict.
 *
 * Was a flat 700, which is 350 turns for two players and quietly assumed there
 * would only ever be two. A game with raiders has three slots in the turn order,
 * so 700 half-turns ran out at turn 234 -- sixty-six turns short of the limit --
 * and those games came back with no winner. In a table that counted a game with
 * no winner as a draw, a harness running out of loop read as raiders making
 * games shorter and more often drawn, which was the very thing being measured.
 * Counted from the players actually in the game now.
 */
export function halfTurnsFor(state: GameState): number {
  // Section 123 is the same trap a second time. A quiet game now acquires a
  // wilds slot *part-way through* -- the first time anybody disturbs a ruin --
  // so a budget counted off the players present at turn one ran out around
  // turn 220 and every one of those games came back with no winner. Budget for
  // the seat whether or not it has been taken yet.
  const mayWake = RUINS.enabled && !state.players.some((p) => p.barbarian);
  // Section 125 is the same trap a third time, and this one was caught by the
  // measurement rather than before it: six of 108 three-sided games stopped at
  // turn 294 to 299 with nobody having won, because the Hivekin take a seat of
  // their own around turn a hundred and the budget was counted without them.
  // An unfinished game is not a draw -- it is a game missing from every column.
  const mayEmerge = HIVEKIN.enabled && !state.players.some((p) => p.faction === 'hivekin');
  const seats = state.players.length + (mayWake ? 1 : 0) + (mayEmerge ? 1 : 0);
  return (state.settings.maxTurns + TURN_SLACK) * seats;
}

/**
 * Share of this player's cities, other than the capital, on the capital's road
 * network. The capital itself is left out, or an empire with no roads at all
 * reads as one city in n joined.
 */
function joinedShare(state: GameState, playerId: number): number {
  const seat = capitalOf(state, playerId);
  if (!seat) return 0;
  const others = playerCities(state, playerId).filter((c) => c.id !== seat.id);
  if (others.length === 0) return 0;
  const net = connectedByRoad(state, playerId, seat.x, seat.y);
  return others.filter((c) => net.has(c.y * state.width + c.x)).length / others.length;
}

/** FNV-1a over the terrain, the specials and where everybody starts. */
export function mapSignature(state: GameState): string {
  const text = [
    state.terrain.join(','),
    state.specials.join(','),
    state.units.map((u) => `${u.owner}:${u.type}:${u.x},${u.y}`).join(' '),
  ].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * The detection counters, read as a **delta across one game** rather than as
 * a total. Section 203.
 *
 * `SPY_TRACE` and `UNSEEN_TRACE` are module globals that nothing in the
 * simulation resets, and `playGame` is shared with both probes, which zero
 * them themselves per game. Zeroing them here would be action at a distance
 * inside a function three tools call; a difference is right whoever else is
 * counting, and costs a dozen reads a game.
 */
const spyCounts = () => ({
  spySweeps: SPY_TRACE.swept,
  spyRollsDressed: SPY_TRACE.rollDressed,
  spyRollsHidden: SPY_TRACE.rollHidden,
  spyFinds: SPY_TRACE.found,
  spyFindsHidden: UNSEEN_TRACE.foundBySearch,
  spyReads: SPY_TRACE.read,
  spyWrecked: SPY_TRACE.wrecked,
  spyLost: SPY_TRACE.caught + SPY_TRACE.lostAtWorks,
  spyHeld: SPY_TRACE.strandedHeld,
  invasionPicks: NAVAL_TRACE.invasionPicks,
  invasionSofter: NAVAL_TRACE.invasionSofter,
  invasionAtPeace: NAVAL_TRACE.invasionAtPeace,
  invasionSkipped: NAVAL_TRACE.invasionSkipped,
  waveWithSibling: NAVAL_TRACE.waveWithSibling,
  waveSplit: NAVAL_TRACE.waveSplit,
  waveJoined: NAVAL_TRACE.waveJoined,
  invasionLandings: NAVAL_TRACE.invasionLandings,
  invasionLanded: NAVAL_TRACE.invasionLanded,
  invasionLandedBeside: NAVAL_TRACE.invasionLandedBeside,
  rendezvousWaits: NAVAL_TRACE.rendezvousWaits,
  rendezvousGaveUp: NAVAL_TRACE.rendezvousGaveUp,
  invasionDepartures: NAVAL_TRACE.invasionDepartures,
  invasionDepartSoldiers: NAVAL_TRACE.invasionDepartSoldiers,
  invasionDepartTimeout: NAVAL_TRACE.invasionDepartTimeout,
  invasionBerths: NAVAL_TRACE.invasionBerths,
  invasionStuck: NAVAL_TRACE.invasionStuck,
  beachPicks: NAVAL_TRACE.beachPicks,
  beachRoomChosen: NAVAL_TRACE.beachRoomChosen,
  beachRoomBest: NAVAL_TRACE.beachRoomBest,
  shellTurns: NAVAL_TRACE.shellTurns,
  shellChances: NAVAL_TRACE.shellChances,
  shellShots: NAVAL_TRACE.shellShots,
  shellDamage: NAVAL_TRACE.shellDamage,
  shellKills: NAVAL_TRACE.shellKills,
  shellAtTarget: NAVAL_TRACE.shellAtTarget,
  shellDry: NAVAL_TRACE.shellDry,
  shellRestocks: NAVAL_TRACE.shellRestocks,
  shellDryTry: NAVAL_TRACE.shellDryTry,
  holdChances: NAVAL_TRACE.holdChances,
  holdStarts: NAVAL_TRACE.holdStarts,
  holdTurns: NAVAL_TRACE.holdTurns,
  holdGaveUp: NAVAL_TRACE.holdGaveUp,
  holdShells: NAVAL_TRACE.holdShells,
  holdShelled: NAVAL_TRACE.holdShelled,
  holdCleared: NAVAL_TRACE.holdCleared,
});

type SpyCounts = ReturnType<typeof spyCounts>;

const spySince = (before: SpyCounts): SpyCounts =>
  Object.fromEntries(
    Object.entries(spyCounts()).map(([k, v]) => [k, v - before[k as keyof SpyCounts]]),
  ) as SpyCounts;

/**
 * One whole game, both sides played by the AI.
 *
 * The single runner. It was private to the balance regression, so every sweep
 * grew its own near-copy, and the near-copies disagreed about things that
 * mattered -- one of them read fights off the tail of a trimmed log and
 * reported none.
 */
export function playGame(
  seed: number,
  halfTurns?: number,
  /**
   * Called after every half-turn, for a diagnostic that needs to watch a game
   * rather than only read its result.
   *
   * An observer rather than a second loop, because a second loop is how the
   * near-copies got out of step in the first place -- see the note above.
   */
  watch?: (state: GameState) => void,
): Outcome {
  const state = createGame({
    seed,
    barbarians: NEW_GAME.barbarians,
    difficulty: NEW_GAME.difficulty,
    world: NEW_GAME.world,
    playerFaction: NEW_GAME.playerFaction,
    ...(NEW_GAME.opponents ? { opponents: NEW_GAME.opponents } : {}),
    ...(NEW_GAME.maxTurns ? { maxTurns: NEW_GAME.maxTurns } : {}),
  });
  const map = mapSignature(state);
  const spyBefore = spyCounts();
  // Section 210: coverage is keyed `owner|cityId`, and city ids repeat from
  // one game to the next -- so unlike every counter in `spyCounts`, it cannot
  // be read as a difference. Emptied per game instead.
  resetSpyCoverage();
  // Section 158: and the pair tallies, which like coverage cannot be a
  // before/after difference -- they are counts of events in one game, and the
  // denominator is counted at the end when the roster is final (the Hive may
  // not have emerged yet at turn one).
  resetPairTrace();
  state.players[0].controller = 'ai';
  beginPlayerTurn(state, 0);

  const owners = new Map<number, number>();
  let captures = 0;
  // Counted as it happens, for the same reason captures are: `log()` keeps only
  // the last 400 entries, and a game that runs to the turn limit pushes its
  // early fighting straight out of the window. Read off the tail, a seed with
  // thirty-seven fights reports none.
  let combats = 0;
  // Keyed by faction as everything else now is, and counted for every side
  // rather than only seats 0 and 1 -- a latecomer takes whatever seat is free
  // and would have been counted as nobody.
  const sacks: PerSide = {};
  /**
   * The last line already counted, held **by reference** rather than by index.
   *
   * An index does not survive a trim and the guard that was meant to catch one
   * could not fire. `log()` splices the front off at 400 and leaves the length
   * at exactly 400, so `before < readLog` -- the old test -- is false from the
   * moment the log fills, `countCombat` iterates zero times, and **`combats`
   * and `sacks` stop counting for the rest of the game.** A busy six-player
   * map fills 400 entries well before turn a hundred, so both columns were
   * reporting roughly the opening of each game and calling it the whole.
   *
   * A trim drops the oldest and never the newest, so an anchor held by
   * reference is still in the window on the next half-turn and everything
   * after it is new. Same shape as `hiveprobe.run.test.ts`, which got this
   * right and whose version this is.
   */
  let anchor: GameState['log'][number] | null = null;
  const countCombat = () => {
    const at = anchor ? state.log.lastIndexOf(anchor) : -1;
    for (let i = at + 1; i < state.log.length; i++) {
      const entry = state.log[i];
      if (entry.kind === 'combat') combats++;
      if (entry.subject === RAIDED && entry.player !== null) {
        const who = state.players[entry.player];
        if (who && !who.barbarian) {
          const k = seatIdOf(state, who.id);
          sacks[k] = (sacks[k] ?? 0) + 1;
        }
      }
    }
    anchor = state.log[state.log.length - 1] ?? anchor;
  };
  /**
   * Agents that have gone since the last half-turn, by the side that had them.
   *
   * Same shape as `sweepOwners` below and for the same reason: read off the
   * board as it happens, because nothing in the log survives a 300-turn game
   * and nothing in the rules counts this at all.
   */
  const agentsLost: PerSide = {};
  const agentsAbout = new Map<number, string>();
  /** Finds already attributed to a turn, so each one is counted once. */
  let findsSeen = SPY_TRACE.found;
  let findTurns = 0;
  const sweepAgents = () => {
    findTurns += (SPY_TRACE.found - findsSeen) * state.turn;
    findsSeen = SPY_TRACE.found;
    const now = new Set<number>();
    for (const u of state.units) {
      if (!unitType(u.type).spy) continue;
      now.add(u.id);
      const side = state.players[u.owner];
      if (side && !side.barbarian) agentsAbout.set(u.id, seatIdOf(state, side.id));
    }
    for (const [id, faction] of agentsAbout) {
      if (now.has(id)) continue;
      agentsLost[faction] = (agentsLost[faction] ?? 0) + 1;
      agentsAbout.delete(id);
    }
  };

  const sweepOwners = () => {
    for (const c of state.cities) {
      const was = owners.get(c.id);
      if (was !== undefined && was !== c.owner) captures++;
      owners.set(c.id, c.owner);
    }
  };
  sweepOwners();
  const budget = halfTurns ?? halfTurnsFor(state);
  for (let i = 0; i < budget && state.winner === null; i++) {
    runAiTurn(state, state.activePlayer);
    endPlayerTurn(state);
    countCombat();
    sweepOwners();
    sweepAgents();
    watch?.(state);
  }
  const per = (p: number) => playerUnits(state, p).map((u) => u.type);
  // Everybody who was in this game, barbarians excluded -- they are a seat but
  // not a side, and averaging the wilds' cities would be a column of zeroes
  // pretending to be a contender.
  const contending = state.players.filter((p) => !p.barbarian);
  // Section 158: the denominator, counted now that the roster is final.
  countPairs(state);
  /**
   * And the denominator that actually decides whether a zero means anything.
   *
   * Two sides that never met cannot sign anything, so "no treaties between
   * the twins" is two different findings wearing one number: a kinship that
   * does nothing, or a pair that was never in the same room. The smoke said
   * kin treaties are near zero, and without this column that would have been
   * unreadable -- section 204's lesson, which is to measure the reach before
   * blaming the mechanism.
   */
  const met = (() => {
    const live = state.players.filter((p) => !p.barbarian);
    let kin = 0;
    let other = 0;
    // Section 158's second run: and which side each met kin pair is two of,
    // because the claim under test is a difference between the sides and a
    // pooled figure cannot show one.
    const by: Record<string, number> = {};
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        if (!haveMet(state, live[i].id, live[j].id)) continue;
        if (live[i].faction === live[j].faction) {
          kin++;
          by[live[i].faction] = (by[live[i].faction] ?? 0) + 1;
        } else other++;
      }
    }
    return { kin, other, by };
  })();
  /**
   * Section 158: these columns are keyed by **seat**, not by faction.
   *
   * `each` built its keys from `p.faction`, so the moment a side had two seats
   * the second overwrote the first and the sweep reported one Horde having
   * quietly dropped the other -- no error, no warning, and a column that still
   * looked right. Section 140 moved these off seats and onto factions on
   * purpose; this is the case that moves them back.
   *
   * A seat id is the plain faction id for a side's first seat, so **a
   * five-sided game writes exactly the bytes it always wrote**: every existing
   * report, column header and saved fixture is untouched until a twin is
   * actually in the game.
   */
  const seat = (id: number): string => seatIdOf(state, id);
  const sides = contending.map((p) => seat(p.id));
  /** A measure taken for every side that was in the game, keyed by seat. */
  const each = (f: (id: number) => number): PerSide =>
    Object.fromEntries(contending.map((p) => [seat(p.id), f(p.id)]));
  /**
   * Section 227: the same, for a column that is only defined for some sides.
   *
   * A seat whose value is `undefined` is left out of the row entirely rather
   * than written as a zero, because `meanPerSide` divides by the values it
   * saw -- so leaving it out is what makes a mean conditional, and writing a
   * zero is what would quietly make it wrong.
   */
  const eachWhere = (f: (id: number) => number | undefined): PerSide =>
    Object.fromEntries(
      contending.map((p) => [seat(p.id), f(p.id)]).filter(([, v]) => v !== undefined),
    );
  const winnerSeat = state.winner;
  return {
    seed,
    turns: state.turn,
    winner: winnerSeat,
    winnerFaction:
      winnerSeat === null ? null : seatIdOf(state, winnerSeat),
    sides,
    combats,
    captures,
    cities: each((id) => playerCities(state, id).length),
    population: each((id) => playerCities(state, id).reduce((n, c) => n + c.size, 0)),
    units: each((id) => playerUnits(state, id).length),
    techs: each((id) => state.players[id].techs.length),
    // Both of these are **conditional on the side still holding a city**, and
    // emit `undefined` otherwise -- `meanPerSide` skips those and divides by
    // what it saw, so the mean reads "of the games it was still in".
    //
    // Section 227 built them as flat means over every game and that was wrong.
    // Section 185 measured these sides bimodal: survivors finish largest on
    // the board, eliminated games peak at one town. A flat road of 0.17 is
    // then either "a sixth of survivors learn it" or "every survivor learns it
    // and only a sixth survive", and those want opposite fixes. The `gone`
    // column sits in the same row and is the denominator for both.
    endRoad: eachWhere((id) => endingRoadOf(state, id)),
    endWorks: eachWhere((id) => endingWorksOf(state, id)),
    ladder: each((id) => deepestGroup(per(id))),
    victory: state.victory ?? null,
    // Every side that was raided gets a key, and one that never was gets a
    // zero rather than being missing -- it was in the game.
    sacks: { ...each(() => 0), ...sacks },
    map,
    roadTiles: (state.roads ?? []).reduce((n, r) => n + r, 0),
    joined: each((id) => joinedShare(state, id)),
    links: each((id) => tradeLinks(state, id).length),
    routeGold: each((id) => tradeGold(state, id)),
    gold: each((id) => state.players[id].gold),
    tributePaid: each((id) => tributeTally(state, id).paid),
    tributeGot: each((id) => tributeTally(state, id).got),
    tributeBilled: each((id) => (tributeTally(state, id).bills > 0 ? 1 : 0)),
    tributeTook: each((id) => (tributeTally(state, id).takes > 0 ? 1 : 0)),
    townsBought: each((id) => bribeTally(state, id).bought),
    townsLost: each((id) => bribeTally(state, id).lost),
    ...spySince(spyBefore),
    // Section 210: summed over the sides that were in this game, because
    // `townsCovered` is per owner and the rest of this block is not.
    kinMet: met.kin,
    otherMet: met.other,
    kinSigned: PAIR_TRACE.signedKin,
    kinBroke: PAIR_TRACE.brokeKin,
    otherSigned: PAIR_TRACE.signedOther,
    otherBroke: PAIR_TRACE.brokeOther,
    kinMetBy: { ...met.by },
    kinSignedBy: { ...PAIR_TRACE.signedKinBy },
    kinBrokeBy: { ...PAIR_TRACE.brokeKinBy },
    kinPairsBy: { ...PAIR_TRACE.pairsKinBy },
    spyCovered: state.players
      .filter((p) => !p.barbarian)
      .reduce((n, p) => n + townsCovered(p.id), 0),
    spyFindTurns: findTurns,
    agents: each((id) => playerUnits(state, id).filter((u) => unitType(u.type).spy).length),
    // A side that was in the game and never lost one gets a zero, not a gap.
    agentsLost: { ...each(() => 0), ...agentsLost },
  };
}

// -------------------------------------------------------------------- seeds

export interface SeedSet {
  name: string;
  seeds: number[];
}

/**
 * Eighteen seeds on each of three map bases, which is the shape every sweep
 * here has used: 54 games an arm.
 *
 * Three bases rather than 54 seeds off one, because a single base can hand both
 * arms the same unusual continent and a difference that is really about one map
 * reads as a difference about the rule.
 */
export function seedSet(name: string, bases: number[], perBase = 18): SeedSet {
  const seeds: number[] = [];
  for (const base of bases) {
    for (let i = 0; i < perBase; i++) seeds.push((base + i * 7919) >>> 0);
  }
  return { name, seeds };
}

/**
 * The set a rule gets tuned against, and the set that decides whether it worked.
 *
 * Two sets is not ceremony. Section 19's resettlement numbers came back "costs
 * the Horde three games" on the tuned seeds and reversed on the held-out ones,
 * 54-54 against 50-58. One set would have shipped the wrong rule with a
 * confident number attached to it.
 */
export const TUNED_BASES = [1, 1_000_003, 2_000_011];
export const HELD_OUT_BASES = [7_654_321, 8_000_011, 9_000_017];
export const TUNED = seedSet('tuned', TUNED_BASES);
export const HELD_OUT = seedSet('held-out', HELD_OUT_BASES);

// -------------------------------------------------------------------- sweeps

export interface Arm {
  label: string;
  /** Move the levers this arm needs. Called once before its games. */
  apply: () => void;
}

export interface ArmResult {
  arm: string;
  set: string;
  outcomes: Outcome[];
}

export interface SweepOptions {
  arms: Arm[];
  sets?: SeedSet[];
  halfTurns?: number;
  /** Told what it is about to cost before it starts. */
  say?: (line: string) => void;
  /**
   * Run against one seed set. Only for a look, never for a decision -- see
   * `TUNED` and `HELD_OUT` above for why.
   */
  allowOneSet?: boolean;
}

/**
 * Measured, so a sweep can be quoted before it runs rather than after.
 *
 * Section 60's table says 54 games took 2.6 to 4.5 minutes, which is 2.9 to 5.0
 * seconds a game. A run today came in at 8.2, and the reason is in that same
 * section: cost tracks **total simulated turns**, not games. Those runs averaged
 * 110 to 132 turns because somebody won; games now reach the 300-turn limit far
 * more often, so each one costs more.
 *
 * `runSweep` prints what it actually took against this number, so it can be
 * recalibrated from real output rather than guessed at again.
 *
 * Recalibrated to 15 for section 125, off two 216-game runs that came in at
 * 13.4 and 15.7 seconds a game. Same reason as before, one seat further on:
 * three sides take more turns each than two, and almost every game now runs to
 * the limit. At 8 this told Jeremy to expect 29 minutes for a run that took 57.
 *
 * **Recalibrated to 18 for section 179b**, off the three 324-game runs since
 * the fifth faction: 15.2s a game for section 159, **19.6** for 177 and
 * **18.0** for 179. Fifteen was right for the first of those and has told
 * Jeremy 81 minutes for the last two runs, which took 106 and 97. The median
 * of the three is what this is now, and the estimate's own spread (0.6x to
 * 1.3x) covers the rest.
 *
 * It is deliberately a single number for a whole run and not a per-arm one: an
 * arm that keeps more sides alive plays longer games, which is most of the
 * variance here and is not knowable before the run.
 */
export const SECONDS_PER_GAME = 18;

/** Below this, a run is dominated by warm-up. See `SMOKE_SECONDS`. */
const SMOKE_BELOW = 30;

/**
 * What a short run actually costs per game, measured twice.
 *
 * Section 179b: the sweep's `SWEEP_PER_BASE=1` smoke, 18 games, came in at
 * **39.2s a game** against the 18.0s the same code averaged over 324. Section
 * 205: a six-game `ruinprobe` smoke came in at **39.5s**. Section 206: the
 * same 18-game three-arm sweep smoke as 179b's came in at **26.4s**.
 *
 * So the figure is not the 39 that two observations suggested -- it is
 * somewhere in **26 to 40**, and this constant is the top of that rather than
 * the middle, because over-billing a run is the error that costs nothing.
 * What all four agree on is the shape: a short run pays all of the warm-up
 * and none of the amortisation, and the plain house rate under-bills it.
 *
 * So the estimate below would have told you "about 2 minutes (1-2)" for a run
 * that took 4, which is outside its own band and is the kind of quote that
 * gets somebody to start a run they would not have started.
 *
 * Not modelled as a warm-up constant plus a per-game rate: fitting the sweep's
 * two points gives a 403s fixed cost, which then predicts 8 minutes for the
 * `ruinprobe` smoke that took 4. Different probes have different game lengths
 * and the two observations are not commensurable. A heuristic that says "this
 * one is short, expect roughly double" is what the data supports.
 */
const SMOKE_SECONDS = 39;

export function estimate(games: number): string {
  const mins = (games * SECONDS_PER_GAME) / 60;
  const main =
    `${games} games, about ${mins.toFixed(0)} minutes ` +
    `(${(mins * 0.6).toFixed(0)}-${(mins * 1.3).toFixed(0)}, depending on how many run to the turn limit)`;
  if (games >= SMOKE_BELOW || games <= 0) return main;
  const warm = (games * SMOKE_SECONDS) / 60;
  return (
    `${main} -- but a run this short pays all of the warm-up, measured at ` +
    `26-${SMOKE_SECONDS}s a game, so budget up to ${warm.toFixed(0)} minutes`
  );
}

/**
 * Run every arm over every seed set.
 *
 * Refuses two things outright, both of which have already produced a wrong
 * answer in this project:
 *
 * - **Arms that are secretly identical.** Section 59: the settings are read
 *   back after each arm applies itself, and two arms that leave the game in the
 *   same state are not a comparison.
 * - **A single seed set.** Section 19: the tuned seeds said one thing and the
 *   held-out seeds said the opposite.
 */
export function runSweep(opts: SweepOptions): ArmResult[] {
  const sets = opts.sets ?? [TUNED, HELD_OUT];
  const say = opts.say ?? ((line: string) => console.log(line));

  if (opts.arms.length < 2) {
    throw new Error('A sweep needs at least two arms; one arm is a measurement of nothing.');
  }
  if (sets.length < 2 && !opts.allowOneSet) {
    throw new Error(
      'A sweep needs two seed sets, one to tune against and one to decide with. ' +
        'Pass allowOneSet for a look that will not be used to decide anything.',
    );
  }

  const saved = saveLevers();
  try {
    // Every arm set up and read back *before* any game runs, so an invalid
    // comparison costs nothing rather than half an hour.
    const shapes = new Map<string, string>();
    for (const arm of opts.arms) {
      restoreLevers(saved);
      arm.apply();
      const shape = settingsSnapshot();
      const twin = [...shapes.entries()].find(([, s]) => s === shape)?.[0];
      if (twin) {
        throw new Error(
          `Arms "${twin}" and "${arm.label}" leave every setting the same, so they are ` +
            'the same arm run twice. This is the section 59 trap: emulate a control by ' +
            'moving a constant, and make sure the constant you moved is in LEVERS.',
        );
      }
      shapes.set(arm.label, shape);
    }

    const games = opts.arms.length * sets.reduce((n, s) => n + s.seeds.length, 0);
    say(`Sweep: ${opts.arms.length} arms x ${sets.length} sets. ${estimate(games)}.`);

    const started = Date.now();
    const results: ArmResult[] = [];
    for (const arm of opts.arms) {
      for (const set of sets) {
        restoreLevers(saved);
        arm.apply();
        const at = Date.now();
        const outcomes = set.seeds.map((seed) => playGame(seed, opts.halfTurns));
        results.push({ arm: arm.label, set: set.name, outcomes });
        // Only when nobody capped the games on purpose, as the tests do.
        const unfinished = outcomes.filter((o) => o.victory === null).length;
        if (unfinished > 0 && opts.halfTurns === undefined) {
          say(
            `  WARNING: ${unfinished} of these games ran out of turns before anybody won. ` +
              'They are not draws, and every number below is short of them.',
          );
        }
        say(
          `  ${arm.label} / ${set.name}: ${outcomes.length} games in ` +
            `${((Date.now() - at) / 1000 / 60).toFixed(1)} min`,
        );
      }
    }
    // Seed-by-seed pairing assumes every arm played the same map. An arm that
    // changes what world generation draws plays different games altogether, so
    // this is said rather than refused -- some questions cannot be asked any
    // other way -- but it is said, because section 94 read one as a control.
    for (const set of sets) {
      const byArm = results.filter((r) => r.set === set.name);
      const moved = set.seeds.filter(
        (seed) => new Set(byArm.map((r) => r.outcomes.find((o) => o.seed === seed)?.map)).size > 1,
      ).length;
      if (moved > 0) {
        say(
          `  NOTE: on ${moved} of ${set.seeds.length} ${set.name} seeds the arms played different maps. ` +
            'Read the totals, which include map luck; do not pair these games seed by seed.',
        );
      }
    }
    const actual = (Date.now() - started) / 1000;
    say(
      `Done in ${(actual / 60).toFixed(1)} min ` +
        `(${(actual / games).toFixed(1)}s a game; SECONDS_PER_GAME says ${SECONDS_PER_GAME}).`,
    );
    return results;
  } finally {
    restoreLevers(saved);
  }
}

// ------------------------------------------------------------------ reading

const mean = (ns: number[]) => (ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : 0);

const countBy = (keys: string[]): Record<string, number> =>
  keys.reduce<Record<string, number>>((acc, k) => ({ ...acc, [k]: (acc[k] ?? 0) + 1 }), {});

export interface Summary {
  arm: string;
  set: string;
  games: number;
  /**
   * Wins per faction, keyed by faction. Section 140.
   *
   * Was three fixed fields, the last of which read `winner > 1` -- "anything
   * past seat one is the Hive". Section 139 lets the Hive be picked as the
   * first opponent, which puts it in seat 1, where that test counted it as
   * the Kingdom. Counted off the winner's actual faction now.
   */
  wins: PerSide;
  draws: number;
  /**
   * Games the loop gave up on before anybody won or the limit came. Should
   * always be zero in a real sweep, and is printed so it cannot hide again.
   */
  unfinished: number;
  turns: number;
  cities: PerSide;
  /**
   * Games this side ended holding no city at all, per side.
   *
   * Section 179. The sweep has reported `cities` as a mean since section 1,
   * and section 178 found that for the two latecomers the mean is mostly
   * reporting *this* rather than how big a side gets: the Unbound end on zero
   * in 8 or 9 games of 18, and when they do not they finish on 6 or 7, which
   * is second only to the Kingdom. A single mean cannot show a bimodal side,
   * and a column the report does not have is a fact nobody can read across --
   * which is the section 125 lesson about the missing `hive` ending, in a
   * different column.
   */
  wipedOut: PerSide;
  population: PerSide;
  units: PerSide;
  techs: PerSide;
  /** Section 227: share of games the side learned its ending advance in. */
  endRoad: PerSide;
  /** And how many of its three works stand at the end, on average. */
  endWorks: PerSide;
  combats: number;
  captures: number;
  /**
   * Games by how they ended: conquest, dominance, points, and each side's own
   * ending.
   *
   * The `hive` column was missing for the whole of section 125, so the twenty-
   * seven games the Hivekin won off their own ending appeared only as a
   * discrepancy: the five printed numbers summed to 38 of 54 and the sixteen
   * missing games were the ones that mattered most. A report that cannot name
   * the third side's ending cannot show the third side winning.
   */
  routes: Record<string, number>;
  /** Mean cities raided per game, per side. */
  sacks: PerSide;
  /** Mean road tiles at the end of a game. */
  roadTiles: number;
  /** Mean share of cities joined to the capital by road, per side. */
  joined: PerSide;
  /** Mean trade routes standing at the end, and mean gold a turn from them. */
  links: PerSide;
  routeGold: PerSide;
  /** Mean gold banked at the end, per side. Section 183. */
  gold: PerSide;
  /** Mean tribute paid and taken over a game, per side. */
  tributePaid: PerSide;
  tributeGot: PerSide;
  /** Share of games in which this side was ever billed, and ever paid. */
  tributeBilled: PerSide;
  tributeTook: PerSide;
  /** Mean towns bought, and mean towns bought from this side. Section 184. */
  townsBought: PerSide;
  townsLost: PerSide;
  /** Mean detection figures a game. Section 203, and see `Outcome` for each. */
  spySweeps: number;
  spyRollsDressed: number;
  spyRollsHidden: number;
  spyFinds: number;
  spyFindsHidden: number;
  spyReads: number;
  spyCovered: number;
  spyWrecked: number;
  spyLost: number;
  spyHeld: number;
  invasionPicks: number;
  invasionSofter: number;
  invasionAtPeace: number;
  invasionSkipped: number;
  waveWithSibling: number;
  waveSplit: number;
  waveJoined: number;
  invasionLandings: number;
  invasionLanded: number;
  invasionLandedBeside: number;
  rendezvousWaits: number;
  rendezvousGaveUp: number;
  invasionDepartures: number;
  invasionDepartSoldiers: number;
  invasionDepartTimeout: number;
  invasionBerths: number;
  invasionStuck: number;
  beachPicks: number;
  beachRoomChosen: number;
  beachRoomBest: number;
  shellTurns: number;
  shellChances: number;
  shellShots: number;
  shellDamage: number;
  shellKills: number;
  shellAtTarget: number;
  shellDry: number;
  shellRestocks: number;
  shellDryTry: number;
  holdChances: number;
  holdStarts: number;
  holdTurns: number;
  holdGaveUp: number;
  holdShells: number;
  holdShelled: number;
  holdCleared: number;
  /**
   * Section 158: treaties a game, kin against the rest. Reported as a pair
   * because either on its own is unreadable.
   */
  kinMet: number;
  otherMet: number;
  kinSigned: number;
  kinBroke: number;
  otherSigned: number;
  otherBroke: number;
  /**
   * The same, per twinned side, **summed over the arm rather than averaged**.
   *
   * A share of treaties kept is a ratio of two totals, and a ratio of two
   * per-game means is not the same number once the games differ in how many
   * treaties they hold. The table divides these, so they are counts.
   */
  kinMetBy: Partial<Record<string, number>>;
  kinSignedBy: Partial<Record<string, number>>;
  kinBrokeBy: Partial<Record<string, number>>;
  kinPairsBy: Partial<Record<string, number>>;
  /**
   * The mean turn a find was made on, over every find in the arm.
   *
   * Zero where the arm made none, which is not a turn and cannot be mistaken
   * for one: turn zero does not exist in a played game.
   */
  spyFindTurn: number;
  /** Mean spy units alive at the end, and mean lost over a game, per side. */
  agents: PerSide;
  agentsLost: PerSide;
  /**
   * Every side that appeared in this arm, in table order.
   *
   * So the report can print a block per side that was actually there, rather
   * than a fixed two and a guess about the rest.
   */
  sides: string[];
}

/**
 * Mean of a per-side measure, over **the games that side was in**.
 *
 * Section 140, and the half of this change that is not cosmetic. Dividing by
 * every game in the arm would report a faction present in half of them at
 * half its real size, which reads as a weak side rather than a rare one --
 * and with section 139 letting the opponents be chosen, "present in half the
 * games" is now an ordinary thing for an arm to be.
 */
/**
 * Count the games in which a side's value was zero, per side.
 *
 * Section 179. Keyed off every side that *played*, like `winsPerSide`, so a
 * faction that was never wiped out reads as a zero rather than as absent --
 * a missing key and a zero mean opposite things here.
 */
function zeroesPerSide(outcomes: Outcome[], pick: (o: Outcome) => PerSide): PerSide {
  const out: Record<string, number> = {};
  for (const o of outcomes) {
    for (const f of o.sides) out[f] ??= 0;
    for (const [faction, value] of Object.entries(pick(o))) {
      if (value === 0) out[faction] = (out[faction] ?? 0) + 1;
    }
  }
  return out as PerSide;
}

/**
 * Totals rather than means, for the tallies a ratio is taken of.
 *
 * `meanPerSide` divides by the games a side appeared in, which is right for
 * cities and wrong for "what share of treaties survived": that is one total
 * over another, and dividing two per-game means gives a different number as
 * soon as the games hold different counts.
 */
function sumPerSide(
  outcomes: Outcome[],
  pick: (o: Outcome) => Partial<Record<string, number>>,
): Partial<Record<string, number>> {
  const sum: Record<string, number> = {};
  for (const o of outcomes) {
    for (const [side, value] of Object.entries(pick(o))) {
      if (value === undefined) continue;
      sum[side] = (sum[side] ?? 0) + value;
    }
  }
  return sum;
}

function meanPerSide(outcomes: Outcome[], pick: (o: Outcome) => PerSide): PerSide {
  const sum: Record<string, number> = {};
  const seen: Record<string, number> = {};
  for (const o of outcomes) {
    for (const [faction, value] of Object.entries(pick(o))) {
      if (value === undefined) continue;
      sum[faction] = (sum[faction] ?? 0) + value;
      seen[faction] = (seen[faction] ?? 0) + 1;
    }
  }
  return Object.fromEntries(
    Object.entries(sum).map(([faction, total]) => [faction, total / seen[faction]]),
  ) as PerSide;
}

/** Wins per faction, counted by faction rather than by seat. */
function winsPerSide(outcomes: Outcome[]): PerSide {
  const out: Record<string, number> = {};
  for (const o of outcomes) {
    // Every side that played gets a key, so a faction that was in the arm and
    // never won reads as a zero rather than as absent.
    for (const f of o.sides) out[f] ??= 0;
    if (o.winnerFaction) out[o.winnerFaction] = (out[o.winnerFaction] ?? 0) + 1;
  }
  return out as PerSide;
}

export function summarise(results: ArmResult[]): Summary[] {
  return results.map((r) => ({
    arm: r.arm,
    set: r.set,
    games: r.outcomes.length,
    wins: winsPerSide(r.outcomes),
    draws: r.outcomes.filter((o) => o.victory === 'draw').length,
    unfinished: r.outcomes.filter((o) => o.victory === null).length,
    turns: mean(r.outcomes.map((o) => o.turns)),
    cities: meanPerSide(r.outcomes, (o) => o.cities),
    wipedOut: zeroesPerSide(r.outcomes, (o) => o.cities),
    population: meanPerSide(r.outcomes, (o) => o.population),
    units: meanPerSide(r.outcomes, (o) => o.units),
    techs: meanPerSide(r.outcomes, (o) => o.techs),
    endRoad: meanPerSide(r.outcomes, (o) => o.endRoad),
    endWorks: meanPerSide(r.outcomes, (o) => o.endWorks),
    combats: mean(r.outcomes.map((o) => o.combats)),
    captures: mean(r.outcomes.map((o) => o.captures)),
    routes: countBy(r.outcomes.map((o) => o.victory ?? 'unfinished')),
    sacks: meanPerSide(r.outcomes, (o) => o.sacks),
    roadTiles: mean(r.outcomes.map((o) => o.roadTiles)),
    joined: meanPerSide(r.outcomes, (o) => o.joined),
    links: meanPerSide(r.outcomes, (o) => o.links),
    routeGold: meanPerSide(r.outcomes, (o) => o.routeGold),
    gold: meanPerSide(r.outcomes, (o) => o.gold),
    tributePaid: meanPerSide(r.outcomes, (o) => o.tributePaid),
    tributeGot: meanPerSide(r.outcomes, (o) => o.tributeGot),
    tributeBilled: meanPerSide(r.outcomes, (o) => o.tributeBilled),
    tributeTook: meanPerSide(r.outcomes, (o) => o.tributeTook),
    townsBought: meanPerSide(r.outcomes, (o) => o.townsBought),
    townsLost: meanPerSide(r.outcomes, (o) => o.townsLost),
    spySweeps: mean(r.outcomes.map((o) => o.spySweeps)),
    spyRollsDressed: mean(r.outcomes.map((o) => o.spyRollsDressed)),
    spyRollsHidden: mean(r.outcomes.map((o) => o.spyRollsHidden)),
    spyFinds: mean(r.outcomes.map((o) => o.spyFinds)),
    spyFindsHidden: mean(r.outcomes.map((o) => o.spyFindsHidden)),
    spyReads: mean(r.outcomes.map((o) => o.spyReads)),
    spyCovered: mean(r.outcomes.map((o) => o.spyCovered)),
    kinMet: mean(r.outcomes.map((o) => o.kinMet)),
    otherMet: mean(r.outcomes.map((o) => o.otherMet)),
    kinSigned: mean(r.outcomes.map((o) => o.kinSigned)),
    kinBroke: mean(r.outcomes.map((o) => o.kinBroke)),
    otherSigned: mean(r.outcomes.map((o) => o.otherSigned)),
    otherBroke: mean(r.outcomes.map((o) => o.otherBroke)),
    kinMetBy: sumPerSide(r.outcomes, (o) => o.kinMetBy),
    kinSignedBy: sumPerSide(r.outcomes, (o) => o.kinSignedBy),
    kinBrokeBy: sumPerSide(r.outcomes, (o) => o.kinBrokeBy),
    kinPairsBy: sumPerSide(r.outcomes, (o) => o.kinPairsBy),
    spyWrecked: mean(r.outcomes.map((o) => o.spyWrecked)),
    spyLost: mean(r.outcomes.map((o) => o.spyLost)),
    spyHeld: mean(r.outcomes.map((o) => o.spyHeld)),
    invasionPicks: mean(r.outcomes.map((o) => o.invasionPicks)),
    invasionSofter: mean(r.outcomes.map((o) => o.invasionSofter)),
    invasionAtPeace: mean(r.outcomes.map((o) => o.invasionAtPeace)),
    invasionSkipped: mean(r.outcomes.map((o) => o.invasionSkipped)),
    waveWithSibling: mean(r.outcomes.map((o) => o.waveWithSibling)),
    waveSplit: mean(r.outcomes.map((o) => o.waveSplit)),
    waveJoined: mean(r.outcomes.map((o) => o.waveJoined)),
    invasionLandings: mean(r.outcomes.map((o) => o.invasionLandings)),
    invasionLanded: mean(r.outcomes.map((o) => o.invasionLanded)),
    invasionLandedBeside: mean(r.outcomes.map((o) => o.invasionLandedBeside)),
    rendezvousWaits: mean(r.outcomes.map((o) => o.rendezvousWaits)),
    rendezvousGaveUp: mean(r.outcomes.map((o) => o.rendezvousGaveUp)),
    invasionDepartures: mean(r.outcomes.map((o) => o.invasionDepartures)),
    invasionDepartSoldiers: mean(r.outcomes.map((o) => o.invasionDepartSoldiers)),
    invasionDepartTimeout: mean(r.outcomes.map((o) => o.invasionDepartTimeout)),
    invasionBerths: mean(r.outcomes.map((o) => o.invasionBerths)),
    invasionStuck: mean(r.outcomes.map((o) => o.invasionStuck)),
    beachPicks: mean(r.outcomes.map((o) => o.beachPicks)),
    beachRoomChosen: mean(r.outcomes.map((o) => o.beachRoomChosen)),
    beachRoomBest: mean(r.outcomes.map((o) => o.beachRoomBest)),
    shellTurns: mean(r.outcomes.map((o) => o.shellTurns)),
    shellChances: mean(r.outcomes.map((o) => o.shellChances)),
    shellShots: mean(r.outcomes.map((o) => o.shellShots)),
    shellDamage: mean(r.outcomes.map((o) => o.shellDamage)),
    shellKills: mean(r.outcomes.map((o) => o.shellKills)),
    shellAtTarget: mean(r.outcomes.map((o) => o.shellAtTarget)),
    shellDry: mean(r.outcomes.map((o) => o.shellDry)),
    shellRestocks: mean(r.outcomes.map((o) => o.shellRestocks)),
    shellDryTry: mean(r.outcomes.map((o) => o.shellDryTry)),
    holdChances: mean(r.outcomes.map((o) => o.holdChances)),
    holdStarts: mean(r.outcomes.map((o) => o.holdStarts)),
    holdTurns: mean(r.outcomes.map((o) => o.holdTurns)),
    holdGaveUp: mean(r.outcomes.map((o) => o.holdGaveUp)),
    holdShells: mean(r.outcomes.map((o) => o.holdShells)),
    holdShelled: mean(r.outcomes.map((o) => o.holdShelled)),
    holdCleared: mean(r.outcomes.map((o) => o.holdCleared)),
    // Pooled over the arm rather than averaged over per-game means, so a game
    // with one late find does not outweigh a game with nine early ones.
    spyFindTurn: (() => {
      const finds = r.outcomes.reduce((t, o) => t + o.spyFinds, 0);
      return finds === 0 ? 0 : r.outcomes.reduce((t, o) => t + o.spyFindTurns, 0) / finds;
    })(),
    agents: meanPerSide(r.outcomes, (o) => o.agents),
    agentsLost: meanPerSide(r.outcomes, (o) => o.agentsLost),
    /** Every side that appeared in this arm, in a stable order. */
    // Section 158: SEAT_IDS, so a twin gets a column of its own instead of
    // being summed into its original's and read as one very large Horde.
    sides: SEAT_IDS.filter((f) => r.outcomes.some((o) => o.sides.includes(f))),
  }));
}

/**
 * The summary as a table.
 *
 * Wins are printed per seed set and never pooled, because pooling is how a
 * result that only exists on the tuned seeds disappears into an average that
 * still looks like evidence.
 */
export function report(results: ArmResult[]): string {
  const rows = summarise(results);
  const pad = (s: string | number, n: number) => String(s).padStart(n);
  // Every side that appeared anywhere in the run, in table order. Taken across
  // all the arms rather than per arm, so the columns line up down the page
  // even when one arm had a side in it and another did not.
  const sides = SEAT_IDS.filter((f) => rows.some((r) => r.sides.includes(f)));
  // Section 158: a seat's column heading. The mark is kept and the name is
  // cut to make room for it, because the whole value of a twin's column is
  // being able to tell it from its original's at a glance. Eight characters
  // either way, so no existing report shifts a single space.
  const label = (f: string) => {
    const base = FACTIONS[factionOfSeat(f)].name;
    return f.endsWith(TWIN_MARK) ? `${base.slice(0, 6)}${TWIN_MARK}` : base.slice(0, 8);
  };
  /** A per-side figure, or a dash where that side was not in the arm. */
  const cell = (v: PerSide, f: string, dp: number, pct = false): string => {
    const n = v[f];
    if (n === undefined) return '-';
    return pct ? `${Math.round(n * 100)}%` : n.toFixed(dp);
  };

  // ---- the game, which is not per side -----------------------------------
  const head =
    `${'arm'.padEnd(18)}${'set'.padEnd(10)}${pad('games', 6)}${pad('draw', 6)}${pad('unfin', 6)}` +
    `${pad('turns', 7)}${pad('fights', 8)}${pad('caps', 6)}${pad('roads', 7)}` +
    // Three letters, not two: `points` and `portal` both abbreviate to `po`,
    // which is a header that cannot be read back.
    `  ${VICTORY_KINDS.map((k) => k.slice(0, 3)).join('/')}`;
  const body = rows.map(
    (r) =>
      r.arm.padEnd(18) +
      r.set.padEnd(10) +
      pad(r.games, 6) +
      pad(r.draws, 6) +
      pad(r.unfinished, 6) +
      pad(r.turns.toFixed(0), 7) +
      pad(r.combats.toFixed(0), 8) +
      pad(r.captures.toFixed(1), 6) +
      pad(r.roadTiles.toFixed(0), 7) +
      '  ' +
      VICTORY_KINDS.map((k) => r.routes[k] ?? 0).join('/'),
  );

  // ---- detection, which is counted for the simulation and not per side ---
  //
  // **Its own short table rather than more columns on the row above.** The
  // game row already carries nine fields and the nine victory kinds, and this
  // is a chain of eight numbers that only mean anything read in order.
  //
  // Section 183's lesson is the opposite one -- put the column where the
  // reading needs it -- and it is obeyed where it applies: the per-side half
  // of section 203's reading is `agents`, which sits in the side block beside
  // `wins` and `units` for exactly that reason.
  // Section 158: the table kinship is read off. Kin and stranger side by
  // side, because either alone says nothing -- a lever that makes *everybody*
  // break more has not done what it claims, and without the stranger columns
  // that would read as a success.
  const pairHead =
    `${'treaties'.padEnd(18)}${'set'.padEnd(10)}${pad('kinMet', 8)}${pad('othMet', 8)}${pad('kinMade', 9)}${pad('kinBroke', 10)}` +
    `${pad('othMade', 9)}${pad('othBroke', 10)}${pad('kinKept', 9)}${pad('othKept', 9)}`;
  const kept = (made: number, broke: number) => (made <= 0 ? '-' : `${Math.round((1 - broke / made) * 100)}%`);
  const pairBody = rows.map(
    (r) =>
      r.arm.padEnd(18) +
      r.set.padEnd(10) +
      // Pairs that met. A zero in `kinMade` beside a zero here is a reach
      // finding; beside a two it is a kinship finding. Different answers.
      pad(r.kinMet.toFixed(2), 8) +
      pad(r.otherMet.toFixed(2), 8) +
      pad(r.kinSigned.toFixed(2), 9) +
      pad(r.kinBroke.toFixed(2), 10) +
      pad(r.otherSigned.toFixed(2), 9) +
      pad(r.otherBroke.toFixed(2), 10) +
      // The share of treaties that survived. This is the number section 158
      // predicted would differ: Kingdoms keeping theirs, Hordes not.
      pad(kept(r.kinSigned, r.kinBroke), 9) +
      pad(kept(r.otherSigned, r.otherBroke), 9),
  );

  /**
   * And the same split by side, which is the table the claim is actually in.
   *
   * `kinKept` above pools every twinned side together. The claim is that the
   * sides differ -- `kin.human.sours` is 0 and `kin.orc.sours` is 1.3, so a
   * Kingdom pair should keep what a Horde pair tears up -- and a pooled
   * column cannot show a difference between its own halves.
   *
   * One row per side that had a pair in that arm, so a run with no twins
   * prints no table at all rather than a header over nothing. The counts are
   * arm totals, not per-game means: `kept` is one total over another.
   */
  const kinSides = [
    ...new Set(rows.flatMap((r) => Object.keys(r.kinPairsBy))),
  ].sort();
  const kinByHead =
    `${'kin by side'.padEnd(18)}${'set'.padEnd(10)}${'side'.padEnd(10)}${pad('pairs', 8)}${pad('met', 8)}` +
    `${pad('made', 8)}${pad('broke', 8)}${pad('kept', 8)}`;
  const kinByBody = rows.flatMap((r) =>
    kinSides
      .filter((f) => (r.kinPairsBy[f] ?? 0) > 0)
      .map(
        (f) =>
          r.arm.padEnd(18) +
          r.set.padEnd(10) +
          label(f).padEnd(10) +
          pad(String(r.kinPairsBy[f] ?? 0), 8) +
          pad(String(r.kinMetBy[f] ?? 0), 8) +
          pad(String(r.kinSignedBy[f] ?? 0), 8) +
          pad(String(r.kinBrokeBy[f] ?? 0), 8) +
          pad(kept(r.kinSignedBy[f] ?? 0, r.kinBrokeBy[f] ?? 0), 8),
      ),
  );

  const spyHead =
    `${'detection'.padEnd(18)}${'set'.padEnd(10)}${pad('sweeps', 8)}${pad('dressed', 9)}${pad('hidden', 8)}` +
    `${pad('finds', 7)}${pad('fHidden', 9)}${pad('when', 7)}${pad('reads', 7)}${pad('cover', 7)}${pad('wrecked', 9)}${pad('lost', 7)}${pad('held', 7)}`;
  const spyBody = rows.map(
    (r) =>
      r.arm.padEnd(18) +
      r.set.padEnd(10) +
      pad(r.spySweeps.toFixed(0), 8) +
      // Rolls reached, by the ladder that priced each one: a disguised agent
      // off `SPY.finds`, a hidden one off `UNSEEN.finds`. Section 201 read
      // one rate against one of those two bases and the rolls were a mix.
      pad(r.spyRollsDressed.toFixed(2), 9) +
      pad(r.spyRollsHidden.toFixed(2), 8) +
      pad(r.spyFinds.toFixed(2), 7) +
      pad(r.spyFindsHidden.toFixed(2), 9) +
      // The mean turn a find landed on. Zero means the arm found nobody.
      pad(r.spyFindTurn.toFixed(0), 7) +
      pad(r.spyReads.toFixed(2), 7) +
      pad(r.spyCovered.toFixed(2), 7) +
      pad(r.spyWrecked.toFixed(2), 9) +
      pad(r.spyLost.toFixed(2), 7) +
      // Section 212, and zero on every arm that does not set `strandedWants`.
      pad(r.spyHeld.toFixed(1), 7),
  );

  /**
   * Section 220: where the boats went, printed only on runs that sail.
   *
   * `softer` over `picks` is the **dose**, and the reason this is a table
   * rather than three more columns on a row already 180 characters wide: a
   * result on an arm whose lever moved one pick in forty is a result about
   * something else. `peace` is a reading on the game as it stands and is
   * expected to be non-zero on the control arm too.
   */
  const seaHead =
    `${'invasion'.padEnd(18)}${'set'.padEnd(10)}${pad('picks', 9)}${pad('softer', 9)}` +
    `${pad('soft%', 8)}${pad('skipped', 9)}${pad('peace', 8)}${pad('peace%', 8)}`;
  const share = (part: number, whole: number) => (whole > 0 ? `${((100 * part) / whole).toFixed(1)}%` : '-');
  const seaBody = rows
    .filter((r) => r.invasionPicks > 0)
    .map(
      (r) =>
        r.arm.padEnd(18) +
        r.set.padEnd(10) +
        pad(r.invasionPicks.toFixed(1), 9) +
        pad(r.invasionSofter.toFixed(1), 9) +
        pad(share(r.invasionSofter, r.invasionPicks), 8) +
        pad(r.invasionSkipped.toFixed(1), 9) +
        pad(r.invasionAtPeace.toFixed(1), 8) +
        pad(share(r.invasionAtPeace, r.invasionPicks), 8),
    );

  // ---- section 221: was the landing a fleet, or a boat? -------------------
  //
  // `withMate` is the existence read and is the first number to look at: if a
  // carrier almost never sets out while another is already going somewhere,
  // neither lever below can reach anything, and the rest of the row is noise
  // about an event that does not happen. `split` of those is the defect --
  // two boats, two towns. `party` is soldiers per landing, which is the figure
  // section 118's hypothesis rests on and which nothing reported until now.
  const fleetHead =
    `${'fleet'.padEnd(18)}${'set'.padEnd(10)}${pad('withMate', 10)}${pad('split', 8)}` +
    `${pad('split%', 8)}${pad('joined', 8)}${pad('landings', 10)}${pad('party', 8)}` +
    `${pad('beside', 8)}${pad('held', 8)}${pad('alone', 8)}`;
  const fleetBody = rows
    .filter((r) => r.invasionLandings > 0 || r.waveWithSibling > 0)
    .map(
      (r) =>
        r.arm.padEnd(18) +
        r.set.padEnd(10) +
        pad(r.waveWithSibling.toFixed(1), 10) +
        pad(r.waveSplit.toFixed(1), 8) +
        pad(share(r.waveSplit, r.waveWithSibling), 8) +
        pad(r.waveJoined.toFixed(1), 8) +
        pad(r.invasionLandings.toFixed(1), 10) +
        pad(r.invasionLandings > 0 ? (r.invasionLanded / r.invasionLandings).toFixed(2) : '-', 8) +
        pad(share(r.invasionLandedBeside, r.invasionLandings), 8) +
        pad(r.rendezvousWaits.toFixed(1), 8) +
        pad(r.rendezvousGaveUp.toFixed(1), 8),
    );

  // ---- section 221: why a boatload is what it is ------------------------
  //
  // Read `seats` first. Three is a full raft; anything well under it means the
  // boats leave half empty, and `clock%` says whether the eight-turn wait is
  // what sent them. If `seats` is near three and `party` in the table above is
  // not, the beach is the bottleneck instead: `berths` is what it could take
  // and `stuck` is who was left aboard for want of a tile.
  //
  // `trips` is landings a voyage. Above one, a boatload is going ashore in
  // instalments and `party` is measuring instalments rather than parties.
  const loadHead =
    `${'boatload'.padEnd(18)}${'set'.padEnd(10)}${pad('voyages', 9)}${pad('seats', 8)}` +
    `${pad('clock%', 8)}${pad('trips', 8)}${pad('berths', 8)}${pad('stuck', 8)}`;
  const per = (part: number, whole: number, dp = 2) => (whole > 0 ? (part / whole).toFixed(dp) : '-');
  const loadBody = rows
    .filter((r) => r.invasionDepartures > 0)
    .map(
      (r) =>
        r.arm.padEnd(18) +
        r.set.padEnd(10) +
        pad(r.invasionDepartures.toFixed(1), 9) +
        pad(per(r.invasionDepartSoldiers, r.invasionDepartures), 8) +
        pad(share(r.invasionDepartTimeout, r.invasionDepartures), 8) +
        pad(per(r.invasionLandings, r.invasionDepartures), 8) +
        pad(per(r.invasionBerths, r.invasionLandings), 8) +
        pad(per(r.invasionStuck, r.invasionLandings), 8),
    );

  // ---- section 222: was there a roomier beach? ---------------------------
  //
  // One row, and the whole section turns on the gap between two of its
  // numbers. `chosen` is the free land next to the beach the carrier actually
  // sailed for; `best` is the most any candidate in the window offered.
  //
  // If `gap` is near zero the coast around a town is uniformly cramped, there
  // was never a better beach to pick, and no lever here can reach anything.
  // If it is a tile or more, the pick is leaving room on the table and
  // `beachRoom` has something to take.
  //
  // `best` does not ask whether a ship could sail to the tile, so it is an
  // upper bound and `gap` is the most a perfect chooser could win, not what
  // one would win. A lever measured at less than `gap` is not thereby broken.
  const beachHead =
    `${'beach'.padEnd(18)}${'set'.padEnd(10)}${pad('picks', 9)}${pad('chosen', 9)}` +
    `${pad('best', 9)}${pad('gap', 9)}`;
  const beachBody = rows
    .filter((r) => r.beachPicks > 0)
    .map(
      (r) =>
        r.arm.padEnd(18) +
        r.set.padEnd(10) +
        pad(r.beachPicks.toFixed(1), 9) +
        pad(per(r.beachRoomChosen, r.beachPicks), 9) +
        pad(per(r.beachRoomBest, r.beachPicks), 9) +
        pad(per(r.beachRoomBest - r.beachRoomChosen, r.beachPicks), 9),
    );

  // Section 223: what the warships did with the shore.
  //
  // `chances` is the existence read and is counted **on every arm**: a shot
  // the AI declined to take is still a shot it had, so the control says
  // whether a warship is ever within two tiles of anything worth hitting. If
  // that column is near zero the lever cannot reach, whatever else moves.
  //
  // `onTgt` is section 118's actual sentence -- shots at the garrison of a
  // town one of our own boatloads is sailing for, as against a warship
  // shelling whoever happened to be standing about. A run where `shots` is
  // healthy and `onTgt` is nearly zero has built a coastal nuisance and not
  // an invasion.
  //
  // The last three are the magazine's own story, and they only read together:
  // `dry` is turns begun empty, `goHome` the ones of those that got as far as
  // the restock branch rather than being taken by the ram or the hunt above
  // it, and `restock` the ones that ended alongside a port with a full
  // magazine. An empty warship is still a warship -- ramming needs no
  // ammunition -- so a large gap between `dry` and `goHome` is the design and
  // not a defect.
  //
  // There was an `aim` block here, six columns of a funnel for a warship that
  // sailed to a firing position. Three smokes killed that branch and section
  // 223's write-up keeps the numbers; the columns are gone with the code, on
  // the principle that a census of a branch nobody takes is rot.
  const shellHead =
    `${'shell'.padEnd(18)}${'set'.padEnd(10)}${pad('turns', 9)}${pad('chances', 9)}` +
    `${pad('shots', 9)}${pad('onTgt', 9)}${pad('dmg/shot', 9)}${pad('kills', 9)}` +
    `${pad('dry', 9)}${pad('goHome', 9)}${pad('restock', 9)}`;
  const shellBody = rows
    .filter((r) => r.shellTurns > 0)
    .map(
      (r) =>
        r.arm.padEnd(18) +
        r.set.padEnd(10) +
        pad(r.shellTurns.toFixed(1), 9) +
        pad(r.shellChances.toFixed(1), 9) +
        pad(r.shellShots.toFixed(1), 9) +
        pad(r.shellAtTarget.toFixed(1), 9) +
        pad(per(r.shellDamage, r.shellShots), 9) +
        pad(r.shellKills.toFixed(1), 9) +
        pad(r.shellDry.toFixed(1), 9) +
        pad(r.shellDryTry.toFixed(1), 9) +
        pad(r.shellRestocks.toFixed(1), 9),
    );

  // Section 224: the carrier that holds at the beach while its escort shells.
  //
  // `chances` is the existence read and is counted **on every arm**: landings
  // that reached a beach with a garrison in sight and a warship of ours in
  // range with shot in it. A control near zero means an empire's warship is
  // simply never near its own boat, and no length of wait can fix that.
  //
  //   chances -- the situation arose
  //   held    -- of those, landings that actually waited
  //   turns   -- turns spent waiting, across all of them
  //   shells  -- shells of ours that landed on a town being held off
  //   shelled -- holds during which at least one of them did
  //   cleared -- holds that ended with nobody standing in the town
  //   gaveUp  -- holds that ran the clock out with the garrison still there
  //
  // **`shelled` is the only column here that claims a cause**, and it is set
  // by the strike itself, so it means our shot, on that tile, during that
  // wait. `cleared` is deliberately not called softened: a garrison can leave.
  // The two are printed side by side so the share of the clearing we can
  // actually claim is readable rather than assumed.
  //
  // The first version of this table had a `soft` column that fired on "nobody
  // standing there now, or hurt". It read 3.0 of 5.7 held on one base while
  // the on-target shots that would have had to cause it were flat on the
  // other, which is how it was found out. `shelled` is its replacement.
  //
  // `shelled` against `held` is the question. A run where boats wait and no
  // shell ever lands has bought the garrison two free turns and the landing
  // nothing, which is worse than not waiting.
  const holdHead =
    `${'hold'.padEnd(18)}${'set'.padEnd(10)}${pad('chances', 9)}${pad('held', 9)}` +
    `${pad('turns', 9)}${pad('shells', 9)}${pad('shelled', 9)}${pad('cleared', 9)}` +
    `${pad('gaveUp', 9)}`;
  const holdBody = rows
    .filter((r) => r.holdChances > 0 || r.holdTurns > 0)
    .map(
      (r) =>
        r.arm.padEnd(18) +
        r.set.padEnd(10) +
        pad(r.holdChances.toFixed(1), 9) +
        pad(r.holdStarts.toFixed(1), 9) +
        pad(r.holdTurns.toFixed(1), 9) +
        pad(r.holdShells.toFixed(1), 9) +
        pad(r.holdShelled.toFixed(1), 9) +
        pad(r.holdCleared.toFixed(1), 9) +
        pad(r.holdGaveUp.toFixed(1), 9),
    );

  // ---- and then each side, one block apiece ------------------------------
  //
  // **A block rather than more columns.** The old row carried the Horde's and
  // the Kingdom's figures as `a/b` pairs and was already 180 characters wide;
  // a third side would have pushed it past any terminal and a fifth is
  // coming. A side gets its own short table, which also means a run with one
  // side in it prints one table rather than a row full of dashes.
  // The five gold columns go **here**, on the same line as `wins` and `gone`,
  // rather than in a table of their own. That is the whole reason section 183
  // exists: section 180's reading was "banked gold per side read *together
  // with* wins and gone", and a separate table is the version of this column
  // that would still not answer it. It costs the block forty characters.
  const blocks = sides.map((f) => {
    const subhead =
      `${label(f).padEnd(18)}${'set'.padEnd(10)}${pad('wins', 6)}${pad('cities', 8)}${pad('pop', 8)}` +
      `${pad('gone', 6)}${pad('units', 8)}${pad('techs', 8)}${pad('road', 7)}${pad('works', 7)}${pad('sacked', 8)}${pad('joined', 8)}${pad('routes', 8)}${pad('routeG', 8)}` +
      `${pad('gold', 8)}${pad('paid', 7)}${pad('got', 7)}${pad('billed', 8)}${pad('took', 7)}` +
      `${pad('bought', 8)}${pad('sold', 7)}${pad('agents', 8)}${pad('aGone', 7)}`;
    const lines = rows.map(
      (r) =>
        r.arm.padEnd(18) +
        r.set.padEnd(10) +
        pad(r.wins[f] ?? '-', 6) +
        pad(cell(r.cities, f, 2), 8) +
        pad(cell(r.population, f, 1), 8) +
        pad(r.wipedOut[f] ?? '-', 6) +
        pad(cell(r.units, f, 1), 8) +
        pad(cell(r.techs, f, 1), 8) +
        pad(cell(r.endRoad, f, 0, true), 7) +
        pad(cell(r.endWorks, f, 1), 7) +
        pad(cell(r.sacks, f, 1), 8) +
        pad(cell(r.joined, f, 0, true), 8) +
        pad(cell(r.links, f, 1), 8) +
        pad(cell(r.routeGold, f, 1), 8) +
        pad(cell(r.gold, f, 0), 8) +
        pad(cell(r.tributePaid, f, 0), 7) +
        pad(cell(r.tributeGot, f, 0), 7) +
        pad(cell(r.tributeBilled, f, 0, true), 8) +
        pad(cell(r.tributeTook, f, 0, true), 7) +
        // Section 184. `sold` is towns bought *from* this side: the per-victim
        // figure, which is the whole reason the floor arm is worth machine
        // time. Beside the gold it was paid for, deliberately.
        pad(cell(r.townsBought, f, 2), 8) +
        pad(cell(r.townsLost, f, 2), 7) +
        // Section 203, and next to `units` on purpose: a side whose agents
        // are being killed for being seen through loses them out of a column
        // that is otherwise all soldiers.
        pad(cell(r.agents, f, 2), 8) +
        // `aGone` rather than `lost`: the detection table above already has a
        // `lost` column and it counts a different thing -- agents taken by the
        // rules rather than agents killed for having been seen through.
        pad(cell(r.agentsLost, f, 2), 7),
    );
    return [subhead, '-'.repeat(subhead.length), ...lines].join('\n');
  });

  return [
    head,
    '-'.repeat(head.length),
    ...body,
    '',
    spyHead,
    '-'.repeat(spyHead.length),
    ...spyBody,
    '',
    // Nothing sailed on a continent run, and an empty table is a question.
    ...(seaBody.length > 0 ? [seaHead, '-'.repeat(seaHead.length), ...seaBody, ''] : []),
    ...(fleetBody.length > 0 ? [fleetHead, '-'.repeat(fleetHead.length), ...fleetBody, ''] : []),
    ...(loadBody.length > 0 ? [loadHead, '-'.repeat(loadHead.length), ...loadBody, ''] : []),
    ...(beachBody.length > 0 ? [beachHead, '-'.repeat(beachHead.length), ...beachBody, ''] : []),
    ...(shellBody.length > 0 ? [shellHead, '-'.repeat(shellHead.length), ...shellBody, ''] : []),
    ...(holdBody.length > 0 ? [holdHead, '-'.repeat(holdHead.length), ...holdBody, ''] : []),
    pairHead,
    '-'.repeat(pairHead.length),
    ...pairBody,
    '',
    // Printed only where a twin was seated, which is most runs' answer of no.
    ...(kinByBody.length > 0 ? [kinByHead, '-'.repeat(kinByHead.length), ...kinByBody, ''] : []),
    ...blocks.flatMap((b) => [b, '']),
  ]
    .join('\n')
    .trimEnd();
}

/**
 * Every game, one per line, for when the summary hides the thing you need.
 *
 * **Named columns, generated per side.** Section 140. The old row was
 * twenty-six positional fields with a hand-written header some distance away,
 * and the per-side pairs in it meant seat 0 and seat 1 — so the little
 * analysis scripts that get written against this file counted tabs and
 * trusted that seat 1 was still the Kingdom. One of them was written in
 * section 138 and had `units` where the file actually held `ladder`, which
 * cost a prediction that could not be tested.
 *
 * Now the header names every column (`hivekinCities`, `orcPop`) and is built
 * from the same list the rows are, so the two cannot drift.
 */
export function rawRows(results: ArmResult[]): string {
  const sides = SEAT_IDS.filter((f) =>
    results.some((r) => r.outcomes.some((o) => o.sides.includes(f))),
  );
  const measures: Array<[string, (o: Outcome) => PerSide]> = [
    ['Cities', (o) => o.cities],
    ['Pop', (o) => o.population],
    ['Units', (o) => o.units],
    ['Techs', (o) => o.techs],
    ['EndRoad', (o) => o.endRoad],
    ['EndWorks', (o) => o.endWorks],
    ['Ladder', (o) => o.ladder],
    ['Sacked', (o) => o.sacks],
    ['Joined', (o) => o.joined],
    ['Links', (o) => o.links],
    ['RouteGold', (o) => o.routeGold],
    // Section 183. `Gold` is banked at the end; `RouteGold` above is income a
    // turn. Two columns four characters apart, so both carry the word they
    // differ by rather than one being "the gold column".
    ['Gold', (o) => o.gold],
    ['TributePaid', (o) => o.tributePaid],
    ['TributeGot', (o) => o.tributeGot],
    ['TributeBilled', (o) => o.tributeBilled],
    ['TributeTook', (o) => o.tributeTook],
    ['TownsBought', (o) => o.townsBought],
    ['TownsLost', (o) => o.townsLost],
    ['Agents', (o) => o.agents],
    ['AgentsGone', (o) => o.agentsLost],
  ];
  // Section 203. Not per side -- see `Outcome` -- so they go in the fixed part
  // of the row rather than in the per-faction block.
  const global: Array<[string, (o: Outcome) => number]> = [
    ['sweeps', (o) => o.spySweeps],
    ['rollsDressed', (o) => o.spyRollsDressed],
    ['rollsHidden', (o) => o.spyRollsHidden],
    ['finds', (o) => o.spyFinds],
    ['findsHidden', (o) => o.spyFindsHidden],
    ['findTurns', (o) => o.spyFindTurns],
    ['reads', (o) => o.spyReads],
    ['covered', (o) => o.spyCovered],
    ['kinMet', (o) => o.kinMet],
    ['othMet', (o) => o.otherMet],
    ['kinMade', (o) => o.kinSigned],
    ['kinBroke', (o) => o.kinBroke],
    ['othMade', (o) => o.otherSigned],
    ['othBroke', (o) => o.otherBroke],
    // Per side, so the kept-share can be rebuilt from the raw file without
    // trusting the table's own arithmetic -- which is how section 203's
    // ceiling was caught.
    ...(['orc', 'human'] as const).flatMap(
      (f) =>
        [
          [`${f}KinPairs`, (o: Outcome) => o.kinPairsBy[f] ?? 0],
          [`${f}KinMet`, (o: Outcome) => o.kinMetBy[f] ?? 0],
          [`${f}KinMade`, (o: Outcome) => o.kinSignedBy[f] ?? 0],
          [`${f}KinBroke`, (o: Outcome) => o.kinBrokeBy[f] ?? 0],
        ] as [string, (o: Outcome) => number][],
    ),
    ['wrecked', (o) => o.spyWrecked],
    // Named for the field it carries, not for the thing a reader might want.
    // It went out of this function once as `agentsLost`, which is the name of
    // the *per-side* field two lines up in the block above -- and the first
    // thing anybody did with the file was pair the wrong column and read the
    // rules' two routes (caught, lost at the works) as the board watcher's
    // count of agents that left the map. The summary table calls this `lost`
    // and the per-side one `aGone`; these two must not nearly-rhyme.
    ['spyLost', (o) => o.spyLost],
    ['spyHeld', (o) => o.spyHeld],
    ['invasionPicks', (o) => o.invasionPicks],
    ['invasionSofter', (o) => o.invasionSofter],
    ['invasionAtPeace', (o) => o.invasionAtPeace],
    ['invasionSkipped', (o) => o.invasionSkipped],
    ['waveWithSibling', (o) => o.waveWithSibling],
    ['waveSplit', (o) => o.waveSplit],
    ['waveJoined', (o) => o.waveJoined],
    ['invasionLandings', (o) => o.invasionLandings],
    ['invasionLanded', (o) => o.invasionLanded],
    ['invasionLandedBeside', (o) => o.invasionLandedBeside],
    ['rendezvousWaits', (o) => o.rendezvousWaits],
    ['rendezvousGaveUp', (o) => o.rendezvousGaveUp],
    ['invasionDepartures', (o) => o.invasionDepartures],
    ['invasionDepartSoldiers', (o) => o.invasionDepartSoldiers],
    ['invasionDepartTimeout', (o) => o.invasionDepartTimeout],
    ['invasionBerths', (o) => o.invasionBerths],
    ['invasionStuck', (o) => o.invasionStuck],
    ['beachPicks', (o) => o.beachPicks],
    ['beachRoomChosen', (o) => o.beachRoomChosen],
    ['beachRoomBest', (o) => o.beachRoomBest],
    ['shellTurns', (o) => o.shellTurns],
    ['shellChances', (o) => o.shellChances],
    ['shellShots', (o) => o.shellShots],
    ['shellDamage', (o) => o.shellDamage],
    ['shellKills', (o) => o.shellKills],
    ['shellAtTarget', (o) => o.shellAtTarget],
    ['shellDry', (o) => o.shellDry],
    ['shellRestocks', (o) => o.shellRestocks],
    ['shellDryTry', (o) => o.shellDryTry],
    ['holdChances', (o) => o.holdChances],
    ['holdStarts', (o) => o.holdStarts],
    ['holdTurns', (o) => o.holdTurns],
    ['holdGaveUp', (o) => o.holdGaveUp],
    ['holdShells', (o) => o.holdShells],
    ['holdShelled', (o) => o.holdShelled],
    ['holdCleared', (o) => o.holdCleared],
  ];
  const cols = [
    'arm',
    'set',
    'seed',
    'turns',
    'winner',
    'fights',
    'caps',
    'victory',
    'map',
    'roadTiles',
    ...global.map(([name]) => name),
    ...sides.flatMap((f) => measures.map(([name]) => `${f}${name}`)),
  ];
  const lines = results.flatMap((r) =>
    r.outcomes.map((o) =>
      [
        r.arm,
        r.set,
        o.seed,
        o.turns,
        // The faction, not the seat. A seat number was never readable and is
        // not stable any more either.
        o.winnerFaction ?? '-',
        o.combats,
        o.captures,
        o.victory ?? '-',
        o.map,
        o.roadTiles,
        ...global.map(([, pick]) => pick(o)),
        ...sides.flatMap((f) => measures.map(([, pick]) => pick(o)[f] ?? '-')),
      ].join('\t'),
    ),
  );
  return [cols.join('\t'), ...lines].join('\n');
}
