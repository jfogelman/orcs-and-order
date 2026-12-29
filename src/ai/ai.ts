import { canApproach, ringAround } from './reach';
import { wantedHere } from './wants';
import {
  BURROW,
  burrow,
  burrowTargets,
  burrows,
  isSunk,
  seenBy,
  sink,
  sinkBlocked,
  surface,
} from '../sim/burrow';
import { HIVEKIN } from '../sim/hivekin';
import { flagsOf, hasFlag } from '../sim/rules';
import { STANDING, hostile, standing } from '../sim/diplomacy';
import { appearsTo, canDisguise, wearDisguise } from '../sim/disguise';
import { DETECT, noteOffered, noteSearchResult } from '../sim/detection';
import {
  SPY,
  SPY_TRACE,
  SPY_WANTS,
  canReach,
  canRead,
  missingAgentTech,
  readCity,
  researchOrder,
  searchFrom,
  wantsAnAgentBadly,
} from '../sim/spying';
import { goesUnseen } from '../sim/unseen';
import { GOSSIP, askAround, canAsk, heardIsDistracted, lastGossip } from '../sim/gossip';
import { INCITE, canIncite, incite, inciteExposure } from '../sim/incite';
import {
  BRIBE,
  aiTownOffer,
  buyExposure,
  buyTown,
  canBuyTown,
  townPrice,
} from '../sim/bribery';
import { TURNING, aiOffer, askingPrice, canTurn, turnUnit } from '../sim/turning';
import {
  SABOTAGE,
  canSabotage,
  isEndingWork,
  sabotage,
  sabotageExposure,
  sabotagePhase,
} from '../sim/sabotage';
import { DIPLOMACY_AI, aiDiplomacy } from './diplomacy';
import {
  NAVAL,
  acrossTheWater,
  actShip,
  bestAbroad,
  holdTheBeach,
  landmasses,
  passageWanted,
  roomAbroad,
  roomAtHome,
  seekPassage,
  shipToBuild,
  stranded,
} from './naval';
import type { NavalHelpers } from './naval';
import { allUnitsOf } from '../sim/ships';
import { DIRS8, distance, fatCrossIndices, idx } from '../engine/grid';
import { TERRAIN } from '../model/terrain';
import { BUILDINGS } from '../model/buildings';
import type { UnitTypeDef } from '../model/units';
import { UNIT_TYPES, ammoLeft, holdsGround, unitType, maxHp } from '../model/units';
import type { City, FactionId, GameState, Player, ProductionItem, Unit } from '../model/types';
import { owedPerks, perkChoices } from '../model/perks';
import {
  SETTLER,
  SUPPLY,
  buildOptions,
  canFoundCity,
  capitalOf,
  cityYield,
  POSTING,
  contentLimit,
  garrisonNeededBy,
  garrisonSize,
  soldiersFor,
  workingBuildings,
  foundCity,
  rushBlocked,
  rushBuy,
  rushCost,
  suppliesArmy,
  supplyChain,
  supplyQuality,
  tileYield,
} from '../sim/city';
import { rankBonus } from '../sim/combat';
import { COWED, hasStatus } from '../sim/status';
import { RUINS, expectedGuard, isWarden, standingRuins } from '../sim/ruins';
import { faceAnUnbound, missingExorcismTech } from '../sim/exorcism';
import {
  ENDING_FOCUS,
  endingOpen,
  hasEndingPiece,
  isEndingPiece,
  missingEndingTech,
  wantsItsEnding,
} from '../sim/endings';
import { HARD_TARGET, townHardness } from './hardness';
import { anyUnitAt, playerCities, playerUnits, unitAt, withRng } from '../sim/gamestate';
import { buyUpgrade, upgradeBlocked, upgradeFee } from '../sim/upgrading';
import { UPGRADES } from '../model/upgrades';
import { unitReach, abilityReady, abilityTargets, useAbility } from '../sim/abilities';
import { resupply, resupplyBlocked } from '../sim/combat';
import {
  attackTargets,
  moveToward,
  wentSomewhere,
  reachableTiles,
  routeTo,
  startRoadTo,
  tryStep,
} from '../sim/movement';
import { canLayRoads, connectedByRoad, pillage } from '../sim/roads';
import { POSTS, startPost } from '../sim/posts';
import { CARAVANS, caravansOf, startCaravan } from '../sim/caravans';
import { aiAsks, canRecruit, recruitUnit } from '../sim/recruiting';
import { TRADE_STEPS, researchableTechs, setResearch, techCost } from '../sim/research';
import { isFolly } from '../sim/follyEffects';
import { TERRAFORM } from '../sim/terraform';
import { improveWorkToDo, takeImproveJob } from '../sim/autowork';

/**
 * The opposition.
 *
 * Deliberately simple and deliberately in character: the Horde builds the
 * biggest thing it can afford and walks it at the nearest enemy, while the
 * Kingdom expands and garrisons first and only then goes looking for trouble.
 * The interface is one function, so a better brain can replace this wholesale.
 */

export interface AiPersonality {
  /** Cities the AI wants before it stops prioritising settlers. */
  targetCities: number;
  /** Share of production spent on defenders rather than attackers. */
  garrisonPerCity: number;
  /** Preferred research, tried in order before falling back to cheapest. */
  techPriority: string[];
  /** How readily it attacks at poor odds. 1 = only good odds, 0 = always. */
  caution: number;
  /** Units it wants gathered around a city before storming it. */
  stormingParty: number;
}

/**
 * Exported so a measurement can vary one trait and hold the rest still.
 * Tuning these by reasoning about them has produced four wrong answers; the
 * only thing that has ever worked is swapping a number and counting.
 */
/**
 * One a side, and **typed so the compiler counts them**. Section 152.
 *
 * It was `Record<string, AiPersonality>`, which meant a faction with no entry
 * fell silently to the Horde's -- see the note on the Unbound's entry below.
 * Three factions in a row shipped that way and each was found by playing the
 * game and noticing it only ever fielded the free unit.
 */
export const PERSONALITIES: Record<FactionId, AiPersonality> = {
  orc: {
    // The Horde is supposed to be the numerous one. Expanding to only four
    // cities left it permanently behind on trade, and therefore permanently
    // stuck at the bottom of its own counting ladder.
    //
    // Then six stopped being enough, for a reason worth writing down rather
    // than just bumping past. Both sides cap their *own* founding at this
    // number, but only the Kingdom reliably exceeds its cap by conquest -- its
    // 8.4 cities were six founded plus two taken, where the Horde's 5.8 were
    // six founded minus losses. A symmetric target produces an asymmetric
    // result the moment the war stops being symmetric, so this number has to
    // track what the other side actually *achieves*, not what it is told to
    // aim at. Measured over two seed sets, thirty games, Horde wins:
    //
    //   6   7/30  (23%)  cities 5.8/8.4 and 6.2/7.8 -- beaten to the land
    //   7  18/30  (60%)  cities 7.9/8.2 and 7.7/7.6 -- level
    //   8  19/30  (63%)  cities 8.8/8.4 and 8.7/7.8 -- Horde ahead
    //  10   9/12  (75%)  one set only, plainly overcorrected
    //
    // Seven and eight are one game apart over thirty and cannot be told apart
    // at this sample size; seven is chosen because it levels the city counts
    // rather than tipping them, and because it is the smaller move.
    //
    // **Back to six**, and everything above is the record of a game that no
    // longer exists. That measurement was taken when a stack bought damage and
    // health together and the AI reached for the biggest one it could afford;
    // six then meant being beaten to the land and losing 77% of the time.
    // Since sections 33 and 34 the Horde fields dragons and ogres instead of
    // fifty goblins, and seven cities became an advantage rather than a
    // rescue. Re-measured over three seed sets, 54 games:
    //
    //   6   25-24  cities 7.5/8.1   148 turns   -- level
    //   7   32-16  cities 9.4/7.7   157 turns   -- Horde ahead
    //
    // Worth noting how far the individual sets swing: six returns 7-11, 11-5
    // and 7-8 on the three sets. Any one of them alone would have argued
    // something different, which is the argument for all three.
    //
    // **Five since section 109**, and it is the only balance change in the whole
    // roads arc. Six changes between sections 101 and 102 each measured as "not
    // established" and all leaned the same way; together they moved the game from
    // 54% to 65% for the Horde, 24 seeds flipping its way against 11 at
    // p = 0.04. Nearly three quarters of games now end on points, points are
    // mostly size, and size is mostly cities -- so this takes score off the Horde
    // where it was winning rather than taking calm off everybody, which is what
    // `CALM.base` at five did: that corrected eleven points with eighteen and
    // cost an advance and a half at p = 0.0000002, in a game whose joke is the
    // counting ladder.
    //
    // At five, over 216 games: 19 seeds to the Kingdom against 5 (p = 0.007),
    // pooled 65% to 52%, advances down 0.66 and **not** significant (p = 0.09),
    // and fights up four and a half a game -- a Horde with one fewer city sends
    // more of it out. Even, and still the louder side.
    targetCities: 5,
    // See the note on the Kingdom's copy of this field: one defender per city
    // is right for both sides, for opposite reasons.
    garrisonPerCity: 1,
    /*
     * Roughly cost-ordered, and deliberately not all military. An earlier
     * version listed only weapons; once the list was actually being consulted
     * that left the Horde with no economy at all and it fell behind on every
     * measure. Cheap enablers first, then the counting ladder interleaved with
     * the things that pay for it.
     */
    techPriority: [
      'mapmaking',
      // Unlocks the outpost, which is the only answer to fighting out of
      // supply. Left off this list it was rarely researched at all, so half
      // the games had an AI that could not respond to the penalty.
      'bridge-building',
      'goblin-smarts',
      'orc-meaning',
      'orc-together',
      'not-you-again',
      'to-be-an-orc',
      'suicidal-goblins',
      'axes',
      'tree-hugging',
      'idiots-stick-together',
      'joy-making',
      'hammers-of-glory',
      'throwing-buddies',
      'wall-building',
      'next-level-stupid',
      'happiness',
      // Section 136, and the same story the note on `insanity` below tells.
      // Left off this list entirely, the advance was reached only when the
      // cheapest-thing fallback found it -- measured at **turn 182 of ~240**,
      // with five games in twenty-four never learning it at all. An agent
      // first existed on turn 184, so the whole of espionage lived for the
      // last fifth of a game: 1.4 readings, zero sabotage, and two rounds of
      // me fixing spy behaviour that was never the problem. Asked for here, it
      // arrives on turn 37 and every counter comes off zero.
      //
      // **After the fighting advances, not before them.** The first attempt
      // put it high, straight after `not-you-again`, and the army-composition
      // test caught it at once: three seeds in twelve fielded a single kind of
      // fighter, because sixty beakers of espionage had displaced the weapons.
      // A side with one sort of soldier and a good spy is worse off than one
      // with three sorts and a late spy. After `tree-hugging` it still cost
      // one seed in twelve, so it sits after `happiness` -- the end of the
      // economy run and still a hundred and forty turns before where the
      // fallback used to find it.
      'someone-elses-business',
      // Section 136 slice 6, and asked for **the same day it was written**,
      // which is the whole lesson of the slice before it: left out of these
      // lists, `someone-elses-business` was reached only by the cheapest-thing
      // fallback on turn 182 of ~240, and an entire half of espionage measured
      // zero for three slices running. Straight after its own prerequisite.
      'everyone-has-a-price',
      // Slice 7, asked for the same day it was written, as slice 6 was.
      'asking-around',
      // Slice 8, asked for the same day it was written.
      'a-word-in-the-wrong-ear',
      // Section 138, asked for the same day it was written. Fourth time of
      // asking and the reason has not changed: an advance nobody lists is an
      // advance the cheapest-thing fallback reaches around turn 190.
      'nobody-in-particular',
      // Section 111: straight after its own prerequisite, because three things hang
      // off Insanity -- the Long Peace rides on it, and both magics sit under it --
      // and the list asked for none of them. Left off entirely, the Horde reached
      // the branch only when the cheapest-thing fallback found it, around turn 190
      // against the Kingdom's 110, and the Kingdom took every late shared folly it
      // raced for. Asked for at the same depth as the Kingdom's own it still
      // arrived forty turns late, because what stands in front of it here is the
      // Horde's own long line rather than a handful of cheap advances.
      'insanity',
      'axes-crazy',
      'beyond-stupid',
      'my-little-friend',
      // The clubs sit behind this, and without it here the advance is only ever
      // picked up by the cheapest-thing fallback -- so the whole of section 11's
      // ogre line was reachable in principle and researched almost never. Clubs
      // were taken 0.2 times a game on one seed set. See DESIGN_QUEUE 44.
      'club-improvement',
      'not-just-stupid',
      'dead-messed-up',
      // Section 110: the ending, straight after its own line's prerequisite -- the
      // same place the Kingdom's list puts it, right after Lordship. Placed after
      // Full of Fire instead, the Horde learned it in ten games in thirty-one to the
      // Kingdom's twenty-six: the two dearest advances in its tree stood in front of
      // it, and nothing in the Kingdom's list does. It no longer needs Insanity.
      'somebody-knocked',
      'stupidity-for-all',
      'full-of-fire',
      // Section 111: the one folly with an advance of its own needs both elements.
      // Left off every list, no AI ever built it in eight probed games.
      'pyromancy',
      'cryomancy',
      'sky-argument',
    ],
    caution: 0.25,
    stormingParty: 3,
  },
  human: {
    targetCities: 6,
    /*
     * Was 2, and that turned out to be the single biggest lever on faction
     * balance -- in the opposite direction to the obvious guess. Measured over
     * 12 seeds, as orc/human garrison:
     *
     *   1 / 2   orc c7.9  hum c12.0   wins 5-7
     *   2 / 2   orc c5.6  hum c11.3   wins 2-10
     *   1 / 1   orc c9.9  hum c 8.5   wins 7-5
     *
     * Garrisoning helps the Kingdom and cripples the Horde, because it
     * interacts with `caution`. A cautious AI was not going to attack with
     * those units anyway, so posting them on a wall is free defence. An
     * aggressive one is spending its whole army on the offensive, and every
     * unit told to stand still is one not taking a city.
     *
     * At 1/1 over 18 seeds the game comes out 9-9, with each faction leading
     * the columns it should: the Kingdom on cities and population, the Horde
     * on advances.
     */
    garrisonPerCity: 1,
    techPriority: [
      'mapmaking',
      // The Forward Depot, for the same reason as the Horde's outpost.
      'bridge-building',
      'brotherhood',
      'archery',
      'not-you-again',
      'join-army',
      'tree-hugging',
      'horses-sneeze',
      'joy-making',
      'hammers-of-glory',
      'bunches-footmen',
      'wall-building',
      'happiness',
      // Section 136, and the same story the note on `insanity` below tells.
      // Left off this list entirely, the advance was reached only when the
      // cheapest-thing fallback found it -- measured at **turn 182 of ~240**,
      // with five games in twenty-four never learning it at all. An agent
      // first existed on turn 184, so the whole of espionage lived for the
      // last fifth of a game: 1.4 readings, zero sabotage, and two rounds of
      // me fixing spy behaviour that was never the problem. Asked for here, it
      // arrives on turn 37 and every counter comes off zero.
      //
      // **After the fighting advances, not before them.** The first attempt
      // put it high, straight after `not-you-again`, and the army-composition
      // test caught it at once: three seeds in twelve fielded a single kind of
      // fighter, because sixty beakers of espionage had displaced the weapons.
      // A side with one sort of soldier and a good spy is worse off than one
      // with three sorts and a late spy. After `tree-hugging` it still cost
      // one seed in twelve, so it sits after `happiness` -- the end of the
      // economy run and still a hundred and forty turns before where the
      // fallback used to find it.
      'someone-elses-business',
      // Section 136 slice 6, and asked for **the same day it was written**,
      // which is the whole lesson of the slice before it: left out of these
      // lists, `someone-elses-business` was reached only by the cheapest-thing
      // fallback on turn 182 of ~240, and an entire half of espionage measured
      // zero for three slices running. Straight after its own prerequisite.
      'everyone-has-a-price',
      // Slice 7, asked for the same day it was written, as slice 6 was.
      'asking-around',
      // Slice 8, asked for the same day it was written.
      'a-word-in-the-wrong-ear',
      // Section 138, asked for the same day it was written. Fourth time of
      // asking and the reason has not changed: an advance nobody lists is an
      // advance the cheapest-thing fallback reaches around turn 190.
      'nobody-in-particular',
      'pointed-ears',
      'ten-heads',
      'let-us-ride',
      'arrows-glory',
      'run-you-through',
      'rumbling-voice',
      'lordship',
      // Section 110, as for the Horde.
      'insanity',
      'do-not-touch',
      // Section 111, as for the Horde.
      'pyromancy',
      'cryomancy',
      'sky-argument',
    ],
    // The single most sensitive number in the file, and the only one that
    // moved faction balance at all. Measured over 18 seeds:
    //
    //   0.60   orc 14-4   at this setting the Kingdom declined fights it
    //                     would have won and was picked apart a unit at a time
    //   0.52   orc 12-6
    //   0.48   orc 10-8   populations 51.9 / 53.8 -- level
    //   0.45   orc  7-11  overcorrected
    //
    // Garrison size, by contrast, changed the win split not at all: 1 and 2
    // both gave 7-11 at caution 0.45.
    caution: 0.48,
    stormingParty: 3,
  },
  /**
   * Section 125. **Not having one of these was a bug, not an omission.**
   *
   * `PERSONALITIES[faction] ?? PERSONALITIES.orc` meant the Hivekin inherited
   * the Horde's priority list, every entry of which is either an orc advance
   * they cannot research or a shared one they can. So they worked straight down
   * the shared spine -- mapmaking, bridges, tree-hugging, walls, happiness,
   * insanity -- and never researched a single caste. A probe over six games
   * found them holding exactly one caste advance (the free one), fielding
   * nothing but Grubs and the Queen, and studying Pyromancy.
   *
   * That is the whole of why they won none of 216 games in slice A's
   * measurement: they had no army, and nothing in the numbers said so, because
   * "wins: 0" looks the same whatever the reason.
   *
   * The list leads with the castes, because a side whose entire identity is
   * which shape it can grow next has nothing at all until it can grow one.
   */
  hivekin: {
    targetCities: 5,
    garrisonPerCity: 1,
    techPriority: [
      // Something to fight with, before anything else whatsoever.
      'caste-fodder',
      'caste-soldier',
      // Then the way out, fifth of twenty-five, which looks absurd on a
      // victory advance and is the only position that works. They research
      // 11.8 advances in a game -- the number does not move whatever this list
      // says -- so an ending asked for twenty-second is an ending asked for
      // never, and that is exactly what happened: twice in twelve games, no
      // works ever built. Asked for here it is 165 beakers behind two advances
      // they already have, and they finish it in a third of their games.
      'all-is-the-hive',
      // Then quantity, which is two advances and 120 beakers for a rung on
      // every shape they have. Here rather than later because it is the
      // cheapest fighting strength in their tree: three Soldier-caste on one
      // tile is 9/6/12 for sixty shields, and a side that declines fights on
      // odds is a side that should be bringing more of itself to them.
      'always-this-many',
      'mapmaking',
      'bridge-building',
      'caste-spitter',
      // Seventh rather than twelfth. They research about ten advances in a
      // whole game, so a caste asked for twelfth is a caste they often never
      // grow -- and a Burrower is the only shape that can go under a wall. It
      // was 0.17 of one a game.
      'caste-burrower',
      'assumed-fewer',
      'tree-hugging',
      'caste-elite',
      'not-you-again',
      'joy-making',
      'wall-building',
      'hammers-of-glory',
      'caste-bloat',
      'burrower-veteran',
      'caste-broodlord',
      'happiness',
      // Section 136, and the same story the note on `insanity` below tells.
      // Left off this list entirely, the advance was reached only when the
      // cheapest-thing fallback found it -- measured at **turn 182 of ~240**,
      // with five games in twenty-four never learning it at all. An agent
      // first existed on turn 184, so the whole of espionage lived for the
      // last fifth of a game: 1.4 readings, zero sabotage, and two rounds of
      // me fixing spy behaviour that was never the problem. Asked for here, it
      // arrives on turn 37 and every counter comes off zero.
      //
      // **After the fighting advances, not before them.** The first attempt
      // put it high, straight after `not-you-again`, and the army-composition
      // test caught it at once: three seeds in twelve fielded a single kind of
      // fighter, because sixty beakers of espionage had displaced the weapons.
      // A side with one sort of soldier and a good spy is worse off than one
      // with three sorts and a late spy. After `tree-hugging` it still cost
      // one seed in twelve, so it sits after `happiness` -- the end of the
      // economy run and still a hundred and forty turns before where the
      // fallback used to find it.
      'someone-elses-business',
      // Section 136 slice 6, and asked for **the same day it was written**,
      // which is the whole lesson of the slice before it: left out of these
      // lists, `someone-elses-business` was reached only by the cheapest-thing
      // fallback on turn 182 of ~240, and an entire half of espionage measured
      // zero for three slices running. Straight after its own prerequisite.
      'everyone-has-a-price',
      // Slice 7, asked for the same day it was written, as slice 6 was.
      'asking-around',
      // Slice 8, asked for the same day it was written.
      'a-word-in-the-wrong-ear',
      // Section 138, asked for the same day it was written. Fourth time of
      // asking and the reason has not changed: an advance nobody lists is an
      // advance the cheapest-thing fallback reaches around turn 190.
      'nobody-in-particular',
      'caste-princess',
      'burrower-deep',
      'burrower-ambush',
      'caste-warden',
      'insanity',
      'pyromancy',
      'cryomancy',
      'sky-argument',
    ],
    /**
     * How good the odds have to look before a caste will swing.
     *
     * **This was the reason they never fought.** Set at 0.5 to begin with --
     * twice the Horde's, on the reasoning that glass units should not be
     * thrown away -- and then measured: when something is standing next to a
     * Hivekin unit, the best odds on offer average **0.44**. So the bar sat
     * just above everything they were ever offered and they declined eleven
     * adjacent fights in twelve, attacking eight times a game against the two
     * empires' hundred.
     *
     * Probed over twelve games at three bars, and 0.35 is the peak of every
     * column at once -- 2.8 Hives to 3.5, eighteen per cent of the world to
     * twenty-two, survival ten games in twelve to eleven, captures tripled.
     * Dropping all the way to the Horde's 0.25 attacks more often still (18.2
     * a game) and ends with *less* of everything, which is what throwing glass
     * units away looks like in a table. So the original instinct was right and
     * the number was wrong.
     */
    caution: 0.35,
    stormingParty: 3,
  },
  /**
   * Section 142. **The third time of writing this comment**, and the reason
   * has not changed since section 125 wrote it about the Hivekin.
   *
   * Without an entry here a faction falls to `PERSONALITIES.orc`, whose every
   * priority is either an orc advance it cannot research or a shared one it
   * can. So it works straight down the shared spine and never researches a
   * single one of its own units. Measured before this existed, over sixty
   * turns against the Horde: **nine advances to fifteen, three cities to six,
   * and the only two unit types ever built were the Wanderer and the
   * Skirmisher** -- the free one and the twenty-beaker one, both reached by
   * the cheapest-thing fallback rather than by any intention.
   *
   * The list leads with the cheap line and the ranged tier, because a faction
   * with no homeland roster has nothing at all until it can field something,
   * and because `tier-warband` gates both the Mystic and the whole upper half
   * of the fork.
   *
   * **Section 231 put their own ending road on it, which section 142 did not.**
   * The list named every unit tier and both gold sinks and neither
   * `caravan-building` nor `nowhere-left-but-up` -- the same omission section
   * 142 is written about, one level up: a faction's own *ending* reached only
   * by the cheapest-thing fallback rather than by any intention. The symptom
   * was the one this comment already describes, measured again in a different
   * column: 18-33% of games ever reaching the advance, against the Hive's
   * 98-100% from effective position 3 and the Unbound's 52% from position 20.
   * `ENDING_LIST` in `src/sim/endings.ts` is the lever that takes it back out,
   * and carries the whole measurement.
   */
  wandering: {
    // Between the Horde's spread and the Hive's five. They expand like an
    // empire rather than a brood -- `startsOnMap` and an ordinary settler --
    // but every unit costs them a quarter more, so the same ground buys less
    // army. Not measured yet; the obvious first thing to probe.
    targetCities: 6,
    garrisonPerCity: 1,
    techPriority: [
      // Something to fight with, before anything else whatsoever.
      'tier-skirmisher',
      'tier-warband',
      // The free opening blow, early, for the reason section 137 had to write
      // down at all: a ranged unit here is not artillery, it is a unit that
      // strikes first, and that is worth more than the point of attack it
      // looks like it is trading for.
      'tier-slinger',
      'mapmaking',
      'bridge-building',
      // The upper half of the fork. A quarter dearer per unit than anybody
      // else's means the cheap tiers stop paying sooner, so the heavy ones
      // are not a luxury for this side the way they are for the Horde.
      'tier-outcast',
      'tree-hugging',
      'signature-mystic',
      'not-you-again',
      'tier-brute',
      'joy-making',
      'wall-building',
      // **Section 231, and each of these sits directly behind its own last
      // prerequisite rather than at the bottom.** This is the Unbound's
      // `archon-tech` note below, applied before it had to be learned twice:
      // listed last, an entry on a list this side only gets seventeen deep is
      // an entry nobody reaches. `caravan-building` needs `wall-building`,
      // immediately above; `nowhere-left-but-up` needs `caravan-building` and
      // `signature-champion`, immediately above it in turn.
      //
      // Before this they were on no list at all, which section 230 measured:
      // this side reached its own ending advance 18-33% of the time against
      // every other faction's 34-100%, on nothing but the cheapest-available
      // fallback, 1.8 to 3.0 decisions a game.
      'caravan-building',
      'hammers-of-glory',
      'signature-champion',
      'nowhere-left-but-up',
      'happiness',
      // Espionage after the fighting advances, exactly as the Hive's note
      // explains: asked for earlier, sixty beakers of it displaces a weapon
      // and the side ends up with one sort of soldier and a good spy.
      'someone-elses-business',
      'everyone-has-a-price',
      'asking-around',
      'a-word-in-the-wrong-ear',
      'nobody-in-particular',
      'signature-bonebound',
      'signature-drake',
      'insanity',
      'pyromancy',
      'cryomancy',
      'sky-argument',
    ],
    /**
     * How good the odds have to look before one of them will swing.
     *
     * The Horde's 0.25, not the Hive's 0.35, and not measured either way yet.
     * The reasoning: these are ordinary troops on ordinary stat lines rather
     * than the Hive's glass castes, so the Hive's caution does not obviously
     * transfer -- but they cost a quarter more to replace than the same unit
     * costs anybody else, which argues the other way. Both halves of that are
     * guesses and the probe is the thing that settles it.
     */
    caution: 0.25,
    stormingParty: 3,
  },
  /**
   * Section 152. **The fourth time of writing this comment**, and the reason
   * has not changed since section 125 wrote it about the Hivekin and section
   * 142 wrote it about the Wandering Folk.
   *
   * Without an entry here a faction falls to `PERSONALITIES.orc`, whose every
   * priority is either an orc advance it cannot research or a shared one it
   * can -- so it works down the shared spine and never researches one of its
   * own units. The type above is `Record<FactionId, …>` now, for exactly that
   * reason: three sections in a row found this by playing the faction and
   * noticing it only fielded whatever was free, and a compile error is
   * cheaper than a sixty-turn probe.
   *
   * The list leads with the line trooper and then **the road back**, which is
   * the one ordering decision that is specific to this side. Every other
   * faction's early list is "something to fight with"; for these, a Retrieval
   * Circle is something to fight with, because without one every loss is
   * permanent and they are paying their whole premium for nothing. A Revenant
   * is a Footman at a Footman's price, so an Unbound army with no reform is an
   * ordinary army that is slightly worse at scouting.
   *
   * **`archon-tech` and `arrangement-permanent` sit directly behind The Ankh
   * rather than at the bottom, and that was a measurement.** Listed last,
   * `tools/unboundprobe.run.test.ts` came back with an Archon fielded in none
   * of twelve games and 0.2 of three ending works standing -- which is the
   * Hive's own note on `all-is-the-hive` above, word for word, and this list
   * should have been written from it. This side researches about twenty-three
   * advances a game, so a twenty-sixth entry is an entry nobody reaches.
   *
   * Listing one above its own prerequisites costs nothing: `chooseResearch`
   * takes the first *researchable* entry and skips the rest, so an Archon
   * asked for here is simply passed over until The Ankh and A Binding,
   * Offered are both in.
   */
  unbound: {
    // The Kingdom's and the Hive's five rather than the Horde's spread. They
    // found a place that was already theirs and settle in rather than out, and
    // the faction's premium is infrastructure -- two buildings a town, before
    // anything a town is normally for -- so the same ground buys fewer towns
    // worth having. **Not measured yet**; the obvious first thing to probe.
    targetCities: 5,
    // One, like everybody. Worth noting that it is cheaper for this side than
    // for any other, which is a thing a probe should look at before this
    // number is trusted: a garrison that scatters and gathers again in the
    // town behind it is a garrison that was not really spent.
    garrisonPerCity: 1,
    techPriority: [
      // Something to fight with, before anything else whatsoever.
      'tier-revenant',
      // Then somewhere to come back to, which for this side is the same
      // sentence said again. See the note above.
      'retrieval-circle',
      'tier-sylph',
      'sigil-bound',
      'mapmaking',
      'bridge-building',
      'tier-yaksha',
      'tier-jinn',
      'tree-hugging',
      'anchor-totem',
      'not-you-again',
      'tier-naiad',
      'joy-making',
      'wall-building',
      'hammers-of-glory',
      'the-ankh',
      // **Measured, and moved.** Both of these sat at the bottom of this list
      // on the first pass and the probe came back `ever fielded an Archon:
      // 0/12` with `works standing 0.2/3`. See the note above.
      'archon-tech',
      'arrangement-permanent',
      'happiness',
      // Espionage after the fighting advances, exactly as the Hive's and the
      // Wandering Folk's notes explain: asked for earlier, sixty beakers of it
      // displaces a weapon and the side ends up with one sort of soldier and a
      // good spy.
      'someone-elses-business',
      'everyone-has-a-price',
      'asking-around',
      'a-word-in-the-wrong-ear',
      'nobody-in-particular',
      'tier-drowned',
      'tier-cairn',
      'insanity',
      'pyromancy',
      'cryomancy',
      'sky-argument',
    ],
    /**
     * How good the odds have to look before one of them will swing.
     *
     * **The Horde's 0.25, and the one personality number on this side that is
     * an argument rather than a copy.** A side whose losses mostly come back
     * should be the least cautious in the game, and 0.15 was the first draft
     * on that basis -- but reform is gated on a building it may not have
     * built, costs a roll it may fail, and does nothing at all for the Effigy.
     * A recklessness priced off a safety net the AI has not yet built is a
     * recklessness that simply loses armies, which is what section 142's note
     * about the Wandering Folk's quarter-dearer units is the mirror of.
     *
     * So: the ordinary number, and a probe that should look at whether it
     * ought to fall once a Retrieval Circle is standing. **Unmeasured.**
     */
    caution: 0.25,
    stormingParty: 3,
  },
};

// -------------------------------------------------------------- evaluation

export function siteScore(state: GameState, x: number, y: number): number {
  let score = 0;
  let land = 0;
  for (const i of fatCrossIndices(x, y, state.width, state.height)) {
    const y2 = tileYield(state, i, false);
    if (!TERRAIN[state.terrain[i]].water) land++;
    score += y2.food * 3 + y2.shields * 2 + y2.trade;
  }
  if (land < 10) return -1;
  return score;
}

/** Rough odds the attacker wins, used to keep the AI from obvious suicide. */
export function attackOdds(state: GameState, attacker: Unit, defender: Unit): number {
  const a = unitType(attacker.type);
  const d = unitType(defender.type);
  const terrain = TERRAIN[state.terrain[idx(defender.x, defender.y, state.width)]];
  // Section 121: something bellowed at it last turn, and this is the number the
  // real fight will use. Left out, the AI would throw cowed units at things on
  // odds it no longer has -- which is exactly the mistake the rule is for.
  const swing = hasStatus(attacker, 'cowed')
    ? Math.max(COWED.floor, a.attack - COWED.attack)
    : a.attack;
  const atk = swing * rankBonus(attacker) * (attacker.hp / a.hp);
  const def =
    d.defense *
    rankBonus(defender) *
    terrain.defense *
    (defender.order === 'fortified' ? 1.5 : 1);
  return atk / Math.max(0.0001, atk + def);
}

/**
 * How much a well-held city adds to how far away it feels.
 *
 * At 0.6 a city nobody is standing in is worth walking up to sixty per cent
 * further for. Deliberately a preference rather than a rule: a strong city that
 * is right there is still a better idea than a weak one across the map.
 */


/**
 * How much nearer a city with an ending counting down counts, as a multiple of
 * its real distance.
 *
 * Everybody is told when a Portal opens or an Object appears, and exactly where,
 * so marching on it is using something the AI was told rather than something the
 * fog should hide. Without this each side would go on attacking whatever sat on
 * its border while the count ran out behind the front. Section 110.
 */
const ENDING_PULL = 0.35;

/**
 * The same pull, gentler, once the other side has begun work towards its ending:
 * its capital, where the final work will stand, and any city holding a work
 * already finished. Everybody was told when the work began.
 */
const BEGUN_PULL = 0.6;

/** Defence at which a city counts as thoroughly held. */


/**
 * Where to march.
 *
 * Used to be the nearest enemy thing, full stop, and that turned out to be the
 * reason wars never went anywhere. An army always engaged whatever sat on its
 * own border; take that city and the next-nearest target is the next border
 * city, while the defender retakes the first. The front oscillated instead of
 * advancing, and eighty-five per cent of attacks on cities happened within four
 * tiles of home -- not because supply stopped there, which was the theory, but
 * because that is where the AI was choosing to go. See DESIGN_QUEUE 53.
 *
 * So weakness counts as well as distance. What it does *not* do is read a
 * garrison it cannot see: a city whose tile is not currently visible is scored
 * at the midpoint, so the AI is neither drawn to nor warned off a defence it
 * has no business knowing about.
 */
/**
 * How much more attractive a target is for being somebody we hate.
 *
 * Section 135 slice 4, and the first rule in the game to read `standing` at
 * all. A multiplier on the effective distance, so **below one is nearer**: at
 * the bottom of the scale a city is worth walking `grudgePull` as far for, and
 * at the top of it the number is 1 and nothing changes.
 *
 * Only ever makes a hated side *more* attractive and never a liked one less.
 * Sides at peace are already out of this list entirely -- `hostile` drops them
 * before we get here -- so the alternative would be an AI that declines to
 * fight a war it is in, which is a different and much larger decision than
 * choosing which of two enemies to walk at.
 */
function grudge(state: GameState, playerId: number, owner: number): number {
  if (!DIPLOMACY_AI.readsStanding) return 1;
  const where = standing(state, playerId, owner);
  if (where >= 0) return 1;
  const hate = Math.min(1, where / STANDING.worst);
  return 1 - hate * (1 - DIPLOMACY_AI.grudgePull);
}

/**
 * How much more attractive a side is for being busy fighting somebody else.
 *
 * Section 136 slice 7, and the reason asking around is worth a turn. A
 * multiplier on effective distance, so below one is nearer: an empire with a
 * war on its far side has its army somewhere else, and that is the moment to
 * walk at it.
 *
 * **Keyed to what we have been told, never to what is true.** `heardIsDistracted`
 * reads a *filed report*, so a war nobody has reported is a war this side is
 * not entitled to take advantage of. Reading the live relations here would be
 * the AI seeing through the fog, and would make the agent who went and asked
 * pointless -- which is the whole failure mode slice 3 was built to avoid, and
 * the one the Burrowers and the spies both fell into.
 */
function distracted(state: GameState, playerId: number, owner: number): number {
  if (!GOSSIP.enabled) return 1;
  return heardIsDistracted(state, playerId, owner) ? DISTRACTED_PULL : 1;
}

/**
 * What a war on somebody's far side is worth, as a share of real distance.
 *
 * Gentler than the ending pulls: those are about losing the game, and this is
 * only about catching somebody at a bad moment.
 */
const DISTRACTED_PULL = 0.75;

export function nearestEnemyTarget(
  state: GameState,
  playerId: number,
  from: Unit,
): { x: number; y: number } | null {
  const player = state.players[playerId];
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;

  // Section 204 made this return the score it computed. The instrument needs
  // the number this function used, not a second copy of the formula in the
  // probe -- that copy would read correctly today and drift the first time
  // anybody tunes `HARD_TARGET` or a pull. Returns null when the tile is
  // unexplored, which is "not a candidate" rather than "scored badly".
  const consider = (x: number, y: number, weight: number, hardness: number): number | null => {
    if (!player.explored[idx(x, y, state.width)]) return null;
    const dist = distance(from.x, from.y, x, y) * weight * (1 + hardness * HARD_TARGET);
    if (dist < bestDist) {
      bestDist = dist;
      best = { x, y };
    }
    return dist;
  };

  for (const c of state.cities) {
    if (c.owner === playerId) continue;
    // Section 116: a town of a side at peace with us is not a target.
    if (!hostile(state, playerId, c.owner)) continue;
    // Section 220: the same reading the sea now uses, moved to `hardness.ts`
    // so there is one of it. Section 136's spy report is inside it.
    const hardness = townHardness(state, playerId, c);
    const begun =
      state.players[c.owner]?.endingBegunAt !== undefined &&
      (hasEndingPiece(c) || capitalOf(state, c.owner)?.id === c.id);
    const pull = endingOpen(c) ? ENDING_PULL : begun ? BEGUN_PULL : 1;
    consider(c.x, c.y, pull * grudge(state, playerId, c.owner) * distracted(state, playerId, c.owner), hardness);
  }
  for (const u of state.units) {
    // Section 123: a thing standing in a ruin is furniture, not an enemy army.
    //
    // It never leaves its doorway and, since guardians stopped swinging first,
    // it never comes for anybody -- so an army that marches at it is an army
    // that has been distracted by a statue. Measured: with passive guardians
    // left in this list, fights across the whole game fell from twenty-odd a
    // game to eleven and captures more than halved, because both sides spent
    // the war walking at ruins and standing next to them. `seekRuin` is the
    // one route to a ruin, and it is a deliberate errand with its own rules.
    if (isWarden(u)) continue;
    // Section 136: asked of what this side *thinks* it is looking at. A spy
    // wearing their colours reads as one of their own, so it is not a target --
    // which is the whole of what the disguise buys, and it falls out of asking
    // the question honestly rather than from a rule about spies.
    const seen = appearsTo(u, playerId);
    if (seen.owner !== playerId && hostile(state, playerId, seen.owner) && seenBy(state, u, playerId)) {
      const score = consider(u.x, u.y, 1.6 * grudge(state, playerId, seen.owner), 0);
      // Section 204. A unit is weighed at 1.6 -- treated as over half again
      // as far as it is -- with `hardness` 0, against towns that carry their
      // own pulls and a hardness term. Whether an uncovered agent ever wins
      // that race is the question, and `offered` against `chosen` separates
      // "never a candidate" from "a candidate that always loses".
      if (DETECT.watching && score !== null) noteOffered(u.id, playerId, score);
    }
  }
  if (DETECT.watching) noteSearchResult(best, bestDist);
  return best;
}

/**
 * Explored land tiles that still touch the unknown — the places worth walking
 * to in order to see more.
 *
 * Computed once per AI turn rather than per unit: scanning the whole map for
 * every soldier every turn was the AI's other hot spot.
 */
function frontierTiles(state: GameState, player: Player): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const i = idx(x, y, state.width);
      if (!player.explored[i]) continue;
      if (TERRAIN[state.terrain[i]].water) continue;
      let touchesUnknown = false;
      for (const [dx, dy] of DIRS8) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= state.width || ny >= state.height) continue;
        if (!player.explored[idx(nx, ny, state.width)]) {
          touchesUnknown = true;
          break;
        }
      }
      if (touchesUnknown) out.push([x, y]);
    }
  }
  return out;
}

function nearestFrontier(
  frontier: Array<[number, number]>,
  from: Unit,
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (const [x, y] of frontier) {
    const dist = distance(from.x, from.y, x, y);
    if (dist > 0 && dist < bestDist) {
      bestDist = dist;
      best = { x, y };
    }
  }
  return best;
}

// ------------------------------------------------------------- production

/**
 * What a fighting unit is worth, per shield spent.
 *
 * The chooser used to sort candidates by raw `attack` and take the dearest it
 * could afford, which was defensible only while health scaled with the group:
 * attack alone then stood in for everything. It no longer does. Ten Orcs have
 * attack 30 and twelve hit points for two hundred shields, and sorting on
 * attack puts that at the top of the list -- so the AI was not merely failing
 * to notice the dragons, it was actively buying the worst thing available.
 *
 * Strength multiplied by health is what a fight is actually decided on: how
 * hard the blows land and how many of them the unit stays up for. Divided by
 * price, it is what a shield buys. See DESIGN_QUEUE sections 31 to 34.
 */
/**
 * What reach is worth, on top of the raw numbers.
 *
 * A ranged attacker strikes without being struck back, which no figure built
 * out of attack, health and price can see. Leaving it out had a precise cost:
 * the Horde's only ranged unit is its *worst* combat buy at 1.60 against an
 * ogre's 2.26, so it was never built once in eighteen games, while the
 * Kingdom's ballista tops its list and gets built ten times a game. Teaching
 * the AI to shoot therefore handed the Kingdom eighty-seven free attacks a game
 * and the Horde nothing at all. See DESIGN_QUEUE section 38.
 *
 * Switched off once, and back on now, for a reason worth recording. On its own
 * it was poison: it never produced the axethrower it was added for -- zero at
 * 1.05, 1.15 and 1.4 alike -- and it took the Kingdom from ten ballistas a game
 * to a hundred and eleven, because nothing in the formula pushed back against a
 * unit that could hit without being hit and keep doing it forever.
 *
 * Ammunition is that push-back. Reach is worth something real, and now that a
 * ballista runs dry after three shots the two can be priced against each other
 * rather than one of them being left out. See DESIGN_QUEUE section 40.
 */

/**
 * What a free opening blow is worth, per strike.
 *
 * Shipped in the same commit as the mechanic on purpose. A mechanic the chooser
 * cannot see is a mechanic that never happens -- sections 30, 31, 34, 37 and 38
 * are all the same finding in different clothes.
 *
 * A fight runs a handful of rounds, so one free round is worth something like a
 * sixth of it. Deliberately modest, for the reason directly above.
 */
const FIRST_STRIKE_EDGE = 0.16;

/**
 * Turns a reload costs somebody, for pricing a magazine.
 *
 * A piece fires its whole magazine, then a neighbour spends a turn handing over
 * one missile -- or it walks back to a city. So what a shooter is worth is the
 * share of its turns it spends shooting: `ammo / (ammo + this)`. A ballista
 * with three bolts is therefore three quarters of an unlimited one, which is
 * roughly what turned a hundred and eleven of them into a sane number.
 */
const RELOAD_COST = 1;
const RANGED_EDGE = 1.15;

export function worth(u: UnitTypeDef, defending: boolean): number {
  const strength = defending ? u.defense : u.attack;
  // Only on the attack: reach does nothing for you when something has already
  // closed and is swinging at you, which is exactly a ranged unit's problem.
  const reach = !defending && u.range > 1 ? RANGED_EDGE : 1;
  // First strikes count on both attack and defence: the free blow lands
  // whichever side of the fight this unit is standing on.
  const opener = 1 + u.firstStrikes * FIRST_STRIKE_EDGE;
  // A magazine is a duty cycle. Without this the chooser sees only that a
  // ballista hits hard and cannot be hit back, which is how it came to build a
  // hundred and eleven of them and keep none of them loaded.
  const supply = u.ammo > 0 ? u.ammo / (u.ammo + RELOAD_COST) : 1;
  return (strength * reach * opener * supply * u.hp) / Math.max(1, u.cost);
}

/**
 * Ranks candidates by value, preferring the bigger of two equals.
 *
 * The counting ladder now scales every stat linearly, so a rung is worth
 * exactly what its members are worth and one orc ties with ten. The tie is
 * broken towards the group on purpose: upkeep is charged per *unit* rather
 * than per orc, and a group also holds one tile and spends one movement point.
 * That efficiency is the whole reason the ladder exists, and it is real even
 * though it does not show up in the value figure.
 */
function byWorth(defending: boolean) {
  return (a: UnitTypeDef, b: UnitTypeDef): number => {
    const wa = worth(a, defending);
    const wb = worth(b, defending);
    if (Math.abs(wa - wb) > Math.max(wa, wb) * 0.05) return wb - wa;
    return b.cost - a.cost;
  };
}

/**
 * How sharply the chooser prefers the better unit.
 *
 * Weights are `worth ** this`, so 1 buys almost at random and a large number
 * reproduces the old behaviour of always taking the best. Four keeps a good
 * unit several times likelier than a mediocre one -- on the Kingdom's list a
 * paladin comes out about eight times as often as a footman -- while still
 * fielding a mixture.
 */
const MIX_SHARPNESS = 4;

/**
 * Buy in proportion to worth rather than always buying the best.
 *
 * Step 4 used to sort by value and take the single best affordable unit, which
 * meant a unit's value never mattered -- only whether it *crossed* another unit
 * in the ranking. Measured: moving a ballista's value by 17% moved production
 * from half a ballista a game to ninety-three, because it stepped over a knight
 * and then a paladin. Every constant in DESIGN_QUEUE was a cliff edge rather
 * than a dial, and much of the tuning recorded there was really an attempt to
 * land a number in the gap between two other numbers. See section 40.
 *
 * It also produces an army worth having. A hundred ballistas and nothing to
 * storm a city with is not a strategy, and section 38 measured exactly that.
 *
 * Uses the seeded RNG, so a game stays reproducible from its seed.
 */
function pickWeighted(
  state: GameState,
  candidates: UnitTypeDef[],
  defending: boolean,
): UnitTypeDef {
  if (candidates.length <= 1) return candidates[0];
  const weights = candidates.map((u) =>
    Math.pow(Math.max(0.01, worth(u, defending)), MIX_SHARPNESS),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  return withRng(state, (rng) => {
    let roll = rng.float() * total;
    for (let i = 0; i < candidates.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  });
}

/**
 * Which step of `chooseProduction` actually answered, tallied by faction.
 * Section 174, and off unless a probe turns it on.
 *
 * **Section 173 needed this and could not have it.** It measured that the three
 * newest factions learn the advance that unlocks a science building in 71 games
 * and raise one in 2, where the two empires manage 53 of 72 -- with identical
 * prices, an identical bonus and the same shared advance opening it for all
 * five. The step that would build it is faction-blind and can see their
 * buildings, so something earlier in this function is answering first, every
 * time, for three factions and not for two. Which step was a guess, and
 * section 172 had just finished paying for a guess that fitted the numbers.
 *
 * Counts rather than a trace of the last call, because the question is a
 * distribution: *what does this faction build instead?*
 */
export const PRODUCTION_TRACE: { on: boolean; counts: Record<string, number> } = {
  on: false,
  counts: {},
};

/** Record which step answered, and hand the choice straight back. */
function step(player: Player, tag: string, choice: ProductionItem): ProductionItem {
  if (PRODUCTION_TRACE.on) {
    const key = `${player.faction}|${tag}`;
    PRODUCTION_TRACE.counts[key] = (PRODUCTION_TRACE.counts[key] ?? 0) + 1;
  }
  return choice;
}

/**
 * Section 177: inside the road-crew step, which of its three conditions says no.
 *
 * `PRODUCTION_TRACE` can only see which step *answered*, and the question here
 * is about a step that answers far too often for two factions and never for
 * three. The share alone does not say why: the outer gate, the digger's
 * existence and the worker budget are three separate conditions, and I had
 * narrowed it to the budget by elimination -- which is an argument, not a
 * measurement. This counts each condition where it is actually evaluated.
 *
 * It also carries `would be full`, the same budget read with the count the
 * step arguably meant -- units flagged `works` rather than `settler` -- so one
 * run says both whether the budget is the culprit and whether counting
 * diggers would close it.
 */
export const ROAD_TRACE: { on: boolean; counts: Record<string, number> } = {
  on: false,
  counts: {},
};

function roadTally(player: Player, tag: string, n = 1): void {
  const key = `${player.faction}|${tag}`;
  ROAD_TRACE.counts[key] = (ROAD_TRACE.counts[key] ?? 0) + n;
}

export function chooseProduction(
  state: GameState,
  city: City,
  personality: AiPersonality,
): ProductionItem {
  const owner = state.players[city.owner];
  const inYard = buildOptions(state, city);
  // Ships are asked for separately, and never as an army: a warship's attack
  // would otherwise rate it the best soldier in the yard.
  const options = { ...inYard, units: inYard.units.filter((u) => !u.sails) };
  if (options.units.length === 0) return step(owner, '0 nothing buildable', { kind: 'coin' });

  // A garrison is whoever is standing on or beside the city. Counting only the
  // city tile would never reach two, because only one unit fits on a tile.
  const garrison = state.units.filter(
    (u) =>
      u.owner === city.owner &&
      distance(u.x, u.y, city.x, city.y) <= 1 &&
      // A ship in the harbour does not hold the gate, and neither does a
      // digger -- the Hive's Worker is `works` and not `settler`, so this used
      // to count one and stop asking for a defender.
      holdsGround(unitType(u.type)),
  ).length;
  const cities = playerCities(state, city.owner).length;
  // Aboard a ship counts: a settler on its way across is not a settler to replace.
  const settlers = allUnitsOf(state, city.owner).filter((u) => unitType(u.type).settler).length;

  // 0a. Section 190: a side down to its one town puts the settler first.
  //
  // Ahead of the garrison deliberately -- it is the only step that can be,
  // since the garrison is what otherwise answers every time the target dips.
  // Gated on having no settler already walking, or a side with one town would
  // ask for a second settler while the first is still looking for a spot.
  //
  // Off by default; see `AI_TUNING.firstTownExpandsFirst` for the measured
  // reasoning and for the risk that this makes the town easier to take.
  if (AI_TUNING.firstTownExpandsFirst && cities <= 1 && settlers === 0) {
    const first = options.units.find((u) => u.settler);
    if (first) return step(owner, '0a first town expands', { kind: 'unit', id: first.id });
  }

  // 1. Somebody has to hold the gate.
  if (garrison < personality.garrisonPerCity) {
    const defender = [...options.units]
      .filter((u) => u.attack > 0)
      .sort(byWorth(true))[0];
    if (defender) return step(owner, '1 garrison', { kind: 'unit', id: defender.id });
  }

  // 2. Expand while there is room to expand into -- and past the usual target
  // when the room is across the water. Section 114 measured the archipelago as
  // a building race because an island holds about as many towns as the AI wants
  // in total, so it stopped making settlers with half a world unclaimed.
  const roomOverseas =
    NAVAL.enabled &&
    cities + settlers < personality.targetCities + NAVAL.overseasExtra &&
    roomAbroad(state, city.owner, (x, y) => siteScore(state, x, y));
  if (cities + settlers < personality.targetCities || roomOverseas) {
    const settler = options.units.find((u) => u.settler);
    if (settler) return step(owner, '2 expand', { kind: 'unit', id: settler.id });
  }

  // 2a. A boat, when somebody is waiting on the shore for one or the empire is
  // stranded on its island with nobody in sight. Asked of the yard as offered,
  // since ships were taken out of `options` above.
  const ship = shipToBuild(state, city, inYard.units);
  if (ship) return ship;

  // 2b. The standing wants: the things a side should keep a couple of that
  // nothing else in this function will ever ask for.
  //
  // **Four separate sections pasted four nearly identical blocks here** --
  // the Burrower-caste (125), the spy (136), the unseen agent (138) and the
  // reform sites (152) -- each found by a probe after shipping, each with a
  // fresh comment explaining the same thing. Section 154 asked for the class
  // to be retired rather than the fifth instance fixed. They are declared in
  // `ai/wants.ts` now, in the order they were asked in before, and this is
  // the whole of the chooser's side of it.
  const standing = wantedHere(state, owner, options);
  if (standing) return standing;
  // 3. Keep the lid on first. A city at its content limit stops growing and
  // produces nothing at all, so a happiness building is worth more than any
  // amount of economy sitting on top of a riot.
  if (city.size >= contentLimit(state, city) - AI_TUNING.calmBuildAhead) {
    // Only one it would actually get the benefit of. A Posting calms a city
    // while two soldiers stand around it, and this AI keeps one -- so without
    // this check it would spend thirty shields and an upkeep on a building
    // that does nothing, and go on rioting. Asked through `soldiersFor`, the
    // same question the rule asks: this used to count the city tile, which can
    // only ever hold one, so the answer was always no (section 101).
    const calming = options.buildings.find(
      (b) =>
        b.contentBonus &&
        !(!POSTING.enabled && b.garrisonNeeded) &&
        garrisonNeededBy(b) <= soldiersFor(state, city, b),
    );
    if (calming) return step(owner, '3 content building', { kind: 'building', id: calming.id });
    // Only when it is actually rioting, and only when there is nothing left to
    // build that would help. Placating costs the city its whole production,
    // which is no loss at all while it is producing nothing anyway -- but a
    // city merely approaching its limit is still working, and should carry on.
    if (city.disorder) return step(owner, '3 placate', { kind: 'calm' });
  }

  // 3a. A work towards an ending, where one can be built. Behind the garrison,
  // because a work in an empty city is a work the other side walks in and tears
  // down; and behind the lid on the riots, because a rioting city builds nothing.
  // This first sat ahead of both, and the Horde's Portal stood at 134 shields of
  // 240 for sixty-four turns in a capital that rioted the whole time and was
  // never once told to build a Totem. After expanding, which rarely applies this
  // late, and ahead of everything else. `buildOptions` already keeps each work to
  // one city at a time and the final one to the capital. Section 110.
  // A lesser work only in one of the empire's two busiest cities: the first come
  // took it before, and a Knocking Stones begun in a town of size one needed forty
  // turns while nobody else was allowed to start one. The final work is the
  // capital's anyway.
  const ending = options.buildings.find(
    (b) => isEndingPiece(b) && (!!b.victory || amongBusiest(state, city, 2)),
  );
  if (ending) return step(owner, '3a ending work', { kind: 'building', id: ending.id });

  // 3a'. A folly (section 111), in one of the empire's two busiest cities, and only
  // one under way at a time. After the endings, which win the game; ahead of the
  // rest, because there is only one of each and somebody else may get there first.
  // One at a time so twelve of them cannot crowd out an army.
  const follyUnderWay = playerCities(state, city.owner).some(
    (c) => c.id !== city.id && c.producing.kind === 'building' && isFolly(BUILDINGS[c.producing.id]),
  );
  // A shared one first, always: it is the only kind that can be lost to somebody
  // else, and an empire that spends its one folly slot on a building nobody is
  // racing it for hands over every contested one. The Kingdom took the Long Peace
  // five times of five and the Spire six of six while both sides built in the
  // order the list happened to offer.
  const offered = options.buildings.filter((b) => isFolly(b) && amongBusiest(state, city, 2));
  const folly = follyUnderWay
    ? undefined
    : ((AI_TUNING.sharedFollyFirst ? offered.find((b) => b.folly === 'world') : undefined) ?? offered[0]);
  if (folly) return step(owner, "3a' folly", { kind: 'building', id: folly.id });

  // 3b. If the enemy is turtling behind walls, build something that ignores
  // them. Without this the AI keeps making melee units that cannot get in.
  const enemyHasWalls = state.cities.some(
    (c) => c.owner !== city.owner && c.buildings.includes('walls'),
  );
  if (enemyHasWalls) {
    const siege = options.units.find((u) => u.siegeBonus > 1);
    const haveSiege = playerUnits(state, city.owner).some(
      (u) => unitType(u.type).siegeBonus > 1,
    );
    if (siege && !haveSiege) return step(owner, '3b siege', { kind: 'unit', id: siege.id });
  }

  // 3c. A forward city with hungry troops around it wants a depot.
  //
  // Conditional on there actually being somebody out there in need of one.
  // An unconditional rule crowded out every economy building the moment the
  // advance was researched -- a city builds one depot and compounds forever
  // off a treasury, so the depot has to earn its place rather than take it.
  const seat = capitalOf(state, city.owner);
  const covered = seat !== null && distance(seat.x, seat.y, city.x, city.y) <= SUPPLY.range;
  if (!covered && !suppliesArmy(state, city)) {
    // Only where it would actually join the chain. Supply is carried hand to
    // hand from the capital, so a depot beyond the last link supplies nothing
    // at all -- and the further out it is the more it costs, which would make
    // a stranded one the most expensive way in the game to achieve nothing.
    const chain = supplyChain(state, city.owner);
    const linked = state.cities.some(
      (c) => chain.has(c.id) && distance(c.x, c.y, city.x, city.y) <= SUPPLY.linkRange,
    );
    const hungry = playerUnits(state, city.owner).some(
      (u) =>
        distance(u.x, u.y, city.x, city.y) <= SUPPLY.range && supplyQuality(state, u) < 1,
    );
    const supplyHouse =
      linked && hungry ? options.buildings.find((b) => b.suppliesArmy) : undefined;
    if (supplyHouse) return step(owner, '3c supply', { kind: 'building', id: supplyHouse.id });
  }

  // 3d. Roads, once there is nothing left to found.
  //
  // Only after expansion is done, so a Peon built to dig can never be counted
  // against a city that still wants founding -- the entanglement section 28
  // warned about. Counted with the workers already being built elsewhere,
  // because every city chooses in turn and would otherwise all pick one at once.
  if (
    AI_TUNING.buildRoads &&
    cities >= personality.targetCities &&
    city.size >= SETTLER.minCitySize &&
    hasFlag(owner, 'bridges')
  ) {
    // Section 177: by the flag that digs, or by the flag that founds. Both
    // halves have to read the same flag, or a city would count what it is
    // building differently from what is already standing.
    const inBudget = (id: string): boolean =>
      AI_TUNING.roadBudgetByWork ? unitType(id).works === true : unitType(id).settler === true;
    const workers =
      allUnitsOf(state, city.owner).filter((u) => inBudget(u.type)).length +
      playerCities(state, city.owner).filter(
        (c) => c.id !== city.id && c.producing.kind === 'unit' && inBudget(c.producing.id),
      ).length;
    const wanted = Math.max(1, Math.floor(cities / AI_TUNING.citiesPerRoadWorker));
    // The one that digs, not the one that founds. For the two empires they are
    // the same unit and this never mattered; for the Hive it meant building a
    // **Grub** -- their founder, and the expensive one -- every time the AI
    // wanted a road crew.
    const worker = options.units.find((u) => u.works);
    // Same condition as before, named so the counter below can report which
    // half of it said no. The predicates are still only reached when there is
    // a digger to build and room in the budget for it.
    const underBudget = workers < wanted;
    const work =
      worker !== undefined &&
      underBudget &&
      (roadWorkToDo(state, city.owner) ||
        (AI_TUNING.buildPosts && postWorkToDo(state, city.owner)) ||
        improveWorkToDo(state, city.owner));
    if (ROAD_TRACE.on) {
      // Instrumentation only: the budget as it would read if it counted the
      // unit that digs instead of the unit that founds.
      const diggers =
        allUnitsOf(state, city.owner).filter((u) => unitType(u.type).works).length +
        playerCities(state, city.owner).filter(
          (c) => c.id !== city.id && c.producing.kind === 'unit' && unitType(c.producing.id).works,
        ).length;
      roadTally(owner, 'gate open');
      roadTally(owner, 'sum workers', workers);
      roadTally(owner, 'sum diggers', diggers);
      roadTally(owner, 'sum wanted', wanted);
      if (diggers >= wanted) roadTally(owner, 'would be full');
      roadTally(
        owner,
        !worker ? 'no digger' : !underBudget ? 'budget full' : work ? 'fires' : 'no work',
      );
    }
    if (worker && work) {
      return step(owner, '3d road crew', { kind: 'unit', id: worker.id });
    }
  }

  // 4. Then infrastructure. Economy buildings come before a second barracks:
  // a city that pays for its own research compounds, and a barracks does not.
  const wanted =
    options.buildings.find((b) => b.scienceBonus || b.goldBonus) ??
    options.buildings.find(
      (b) => b.id === 'barracks' || b.defenseMult !== undefined || b.sallyBonus !== undefined,
    );
  if (wanted && city.size >= 3 && withRng(state, (r) => r.chance(0.4))) {
    // The id, not just the step. Section 174: the Wandering Folk answer here
    // more often than anybody -- 16.3% and 17.1% of all decisions -- and build
    // a science building in 1 game of 36, so *what* this picks is the question
    // and the step alone cannot answer it.
    return step(owner, `4 economy/defence:${wanted.id}`, { kind: 'building', id: wanted.id });
  }

  // 4. Otherwise: the biggest stick currently affordable in reasonable time.
  const attackers = [...options.units]
    .filter((u) => u.attack > 0 && !u.settler)
    .sort(byWorth(false));
  const budget = 40 + city.size * 22;
  const affordable = attackers.filter((u) => u.cost <= budget);
  // Weighted among everything this city could actually finish, rather than
  // always the single best -- see pickWeighted. Falls back to whatever is
  // cheapest when nothing is affordable, rather than to the bottom of the value
  // ranking, which is the worst unit on the list and not the one a small city
  // can finish.
  const pick =
    affordable.length > 0
      ? pickWeighted(state, affordable, false)
      : [...attackers].sort((a, b) => a.cost - b.cost)[0];
  if (pick) return step(owner, '5 biggest stick', { kind: 'unit', id: pick.id });
  // `void owner` stood here to silence the unused warning. `step` uses it now.
  return step(owner, '5 nothing affordable', { kind: 'coin' });
}

// ------------------------------------------------------------------ turn

/**
 * Enemy attackers this player can *see* near a tile.
 *
 * Reads `visible` rather than the true board, the same rule the interface
 * follows: an AI that dodged a stack it had not found yet would be cheating,
 * and would also be impossible to play against convincingly.
 */
function threatNear(state: GameState, playerId: number, x: number, y: number, radius = 3): number {
  const seen = state.players[playerId].visible;
  const w = state.width;
  let count = 0;
  for (const u of state.units) {
    if (u.owner === playerId) continue;
    if (unitType(u.type).attack <= 0) continue;
    // Section 123: and a guardian is not a threat to anything. It cannot leave
    // its doorway and it does not swing first, so a town that garrisons itself
    // against one is a town garrisoning itself against masonry.
    if (isWarden(u)) continue;
    // A side at peace with us is standing about, not threatening anybody --
    // and so, to this side's eyes, is a spy wearing its colours. Section 136:
    // counting the threat around a town is a judgement made by looking, which
    // is exactly the sort a disguise is for.
    if (!hostile(state, playerId, appearsTo(u, playerId).owner)) continue;
    if (!seen[u.y * w + u.x]) continue;
    if (distance(u.x, u.y, x, y) <= radius) count++;
  }
  return count;
}

/** Something of ours next door that can fight for the new city. */
function guardedAt(state: GameState, playerId: number, x: number, y: number): boolean {
  return state.units.some(
    (u) =>
      u.owner === playerId &&
      unitType(u.type).attack > 0 &&
      distance(u.x, u.y, x, y) <= 1,
  );
}

/** What a visible attacker nearby takes off a site's score. */
const THREAT_PENALTY = 45;

/** Whether any city of this player's is not yet joined to its capital by road. */
/**
 * Walk at the nearest ruin worth walking at, and stand in it.
 *
 * What counts as worth it, and why each guard is here:
 *
 * - **Explored ground only.** An AI that walked to a ruin it had not found
 *   would be reading the map through the fog, which is the one thing section 51
 *   says the AI must never do.
 * - **Healthy units only.** Whatever is standing in there defends far better
 *   than it attacks, so arriving at half health is how you feed it. At three
 *   quarters it is a fight worth having.
 * - **Nothing already cleared, and nothing too far.** `RUIN_RANGE` keeps this a
 *   local errand rather than a march across the map, which is what would
 *   actually cost the war.
 *
 * Standing on a cleared one is not "arriving" -- `claimRuins` hands the prize
 * over at the top of the next turn, so the unit simply holds its ground for a
 * turn, which is also what stops it walking in and out again.
 */
const RUIN_RANGE = 10;

function seekRuin(state: GameState, unit: Unit): boolean {
  const type = unitType(unit.type);
  if (type.settler || type.attack <= 0 || type.sails) return false;
  if (unit.hp < maxHp(unit) * 0.75) return false;
  const seen = state.players[unit.owner].explored;
  const here = standingRuins(state)
    .filter((r) => seen[idx(r.x, r.y, state.width)] === 1)
    .sort(
      (a, b) =>
        distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y) ||
        a.x - b.x ||
        a.y - b.y,
    )[0];
  if (!here) return false;
  const away = distance(unit.x, unit.y, here.x, here.y);
  if (away > RUIN_RANGE) return false;

  // **Never start what you cannot finish.** Measured, and it was the whole of
  // section 123's balance problem in its final form: a soldier would walk to a
  // ruin it had no chance against, stand in the doorway for the rest of the
  // game, keep the ruin awake so its guard never lay back down, and feed itself
  // to that guard a hit at a time. At turn 150 the Horde had six units parked
  // at ruins, thirteen guardians standing about the map, and had lost
  // seventeen units to them against the Kingdom's six -- and captures across
  // the war had halved, because both armies were somewhere else.
  //
  // So the errand is only for a unit that would win the fight at the end of it.
  // Anything else leaves, and goes back to the war it was walking to.
  const guard = state.units
    .filter((u) => isWarden(u) && distance(u.x, u.y, here.x, here.y) <= RUINS.leash)
    .sort((a, b) => attackOdds(state, unit, a) - attackOdds(state, unit, b))[0];
  if (guard) {
    if (attackOdds(state, unit, guard) < RUINS.aiOdds) return false;
  } else {
    // Nothing standing there *yet*, which is the case that was doing the
    // damage: the gate above only ever asked about ruins somebody had already
    // opened, so every soldier within ten tiles of a sleeping one still walked
    // in and woke it. The Horde woke five a game to the Kingdom's one and a
    // half and lost a dozen units to what stood up.
    //
    // So ask the same question of what *would* stand up. The tier is public --
    // it is read off how far along the world is -- and what stays hidden is
    // the prize, and therefore how many of them there are.
    const likely = unitType(expectedGuard(state));
    if (unitType(unit.type).attack + (unit.drilled ?? 0) < likely.defense) return false;
  }

  // Already in the doorway: hold it, and the prize comes in the morning.
  if (away === 0) {
    unit.order = 'fortified';
    return true;
  }
  if (!routeTo(state, unit, here.x, here.y)) return false;
  moveToward(state, unit, here.x, here.y);
  return true;
}

/**
 * Cities of ours that want a garrison post and have not got enough.
 *
 * Only cities that are actually unhappy -- at their content limit or one short
 * of it. Section 108's lesson applied before it had to be learned twice: a rule
 * that spends workers and pins soldiers everywhere costs more than it can
 * possibly pay, so this only fires where there is a riot to stop.
 */
function cityWantsPost(state: GameState, city: City): boolean {
  if (!POSTS.enabled) return false;
  if (city.size < contentLimit(state, city) - 1) return false;
  return postsAround(state, city) < POSTS.maxPerCity;
}

/** Garrison posts standing on this city's own land, manned or not. */
function postsAround(state: GameState, city: City): number {
  if (!state.posts) return 0;
  let n = 0;
  for (const i of fatCrossIndices(city.x, city.y, state.width, state.height)) {
    if (state.posts[i] === 1) n++;
  }
  return n;
}

/** Whether any city of ours is short of a post, which is what a worker is for. */
function postWorkToDo(state: GameState, playerId: number): boolean {
  return playerCities(state, playerId).some((c) => cityWantsPost(state, c));
}

/**
 * Give a worker a post to build: the nearest unhappy city of ours that wants
 * one, on the free tile beside it.
 *
 * Beside it rather than out at the edge of its land, because a soldier has to
 * walk there too and every tile further out is another turn of somebody not
 * fighting. A city another worker is already walking to is left to that one.
 */
function takePostJob(state: GameState, unit: Unit): boolean {
  if (!POSTS.enabled || !unitType(unit.type).settler) return false;
  const claimed = playerUnits(state, unit.owner)
    .filter((u) => u.id !== unit.id && u.goto && unitType(u.type).settler)
    .map((u) => u.goto!);
  const wanting = playerCities(state, unit.owner)
    .filter((c) => cityWantsPost(state, c))
    .filter((c) => !claimed.some((g) => distance(g.x, g.y, c.x, c.y) <= 1))
    .sort(
      (a, b) =>
        distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y) || a.id - b.id,
    )[0];
  if (!wanting) return false;

  const spot = DIRS8.map(([dx, dy]) => ({ x: wanting.x + dx, y: wanting.y + dy }))
    .filter((t) => {
      if (t.x < 0 || t.y < 0 || t.x >= state.width || t.y >= state.height) return false;
      const i = idx(t.x, t.y, state.width);
      if (TERRAIN[state.terrain[i]].water || state.posts?.[i] === 1) return false;
      if (state.cities.some((c) => c.x === t.x && c.y === t.y)) return false;
      return !anyUnitAt(state, t.x, t.y, (u) => u.id !== unit.id);
    })
    .sort(
      (a, b) =>
        distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y) ||
        a.y - b.y ||
        a.x - b.x,
    )[0];
  if (!spot) return false;
  if (unit.x !== spot.x || unit.y !== spot.y) {
    if (!routeTo(state, unit, spot.x, spot.y)) return false;
    moveToward(state, unit, spot.x, spot.y);
    if (unit.x !== spot.x || unit.y !== spot.y) return true;
  }
  return startPost(state, unit);
}

/**
 * How many Caravans this side would like standing, by how many towns it holds.
 *
 * One per town and never fewer than two, because a Caravan is useless where
 * nobody walks and the point of a second one is to cover a different road.
 * Not measured yet; the obvious first thing a sweep should push on.
 */
export const CARAVAN_WANT = { perCity: 1, least: 2, cap: 6 };

/** Whether this side still wants another Caravan. */
function wantsCaravan(state: GameState, playerId: number): boolean {
  if (state.players[playerId]?.faction !== 'wandering') return false;
  if (!hasFlag(state.players[playerId], 'caravans')) return false;
  const want = Math.min(
    CARAVAN_WANT.cap,
    Math.max(CARAVAN_WANT.least, playerCities(state, playerId).length * CARAVAN_WANT.perCity),
  );
  return caravansOf(state, playerId).length < want;
}

/**
 * Give a worker a Caravan to raise: out towards whoever is nearest, since a
 * Caravan nobody walks past is a Caravan that never asks anybody anything.
 *
 * Deliberately *not* beside our own towns the way a post is. A post is for a
 * city of ours to feel calmer about; this is for somebody else's soldier to
 * wander into.
 */
function takeCaravanJob(state: GameState, unit: Unit): boolean {
  if (!unitType(unit.type).works) return false;
  if (unit.order === 'caravan') return true;
  if (!wantsCaravan(state, unit.owner)) return false;
  // Somewhere between our nearest town and the nearest thing that is not ours,
  // which is where traffic is.
  const seat = capitalOf(state, unit.owner);
  const toward = nearestEnemyTarget(state, unit.owner, unit);
  const aim = toward ?? (seat ? { x: seat.x, y: seat.y } : null);
  if (!aim) return false;
  const spot = DIRS8.concat([[0, 0]])
    .map(([dx, dy]) => ({ x: unit.x + dx, y: unit.y + dy }))
    .filter((t) => {
      if (t.x < 0 || t.y < 0 || t.x >= state.width || t.y >= state.height) return false;
      const i = idx(t.x, t.y, state.width);
      if (TERRAIN[state.terrain[i]].water || state.caravans?.[i] === 1) return false;
      if (state.cities.some((c) => c.x === t.x && c.y === t.y)) return false;
      // Not on top of another of ours: two Caravans a tile apart see the same
      // ground and the second one is paid for twice.
      return !caravansOf(state, unit.owner).some((j) => {
        const cx = j % state.width;
        const cy = Math.floor(j / state.width);
        return Math.max(Math.abs(cx - t.x), Math.abs(cy - t.y)) <= CARAVANS.sight;
      });
    })
    .sort((a, b) => distance(a.x, a.y, aim.x, aim.y) - distance(b.x, b.y, aim.x, aim.y))[0];
  if (!spot) return false;
  if (unit.x !== spot.x || unit.y !== spot.y) {
    if (!routeTo(state, unit, spot.x, spot.y)) return false;
    moveToward(state, unit, spot.x, spot.y);
    if (unit.x !== spot.x || unit.y !== spot.y) return true;
  }
  return startCaravan(state, unit);
}

/**
 * Section 145: the Wandering Folk ask, once per Caravan, best first.
 *
 * `askFromCaravans` rather than `askAround`, which section 136 already uses
 * for a spy asking around in a town. Two functions of that name in one file
 * would be a mix-up waiting to be made.
 *
 * Run at the top of their turn rather than off a unit, because Recruit has no
 * agent -- the Caravan is the reach, and `canRecruit` is what stops one
 * Caravan asking twice.
 */
function askFromCaravans(state: GameState, playerId: number): void {
  if (state.players[playerId]?.faction !== 'wandering') return;
  for (const mark of aiAsks(state, playerId)) {
    if (!canRecruit(state, playerId, mark).ok) continue;
    recruitUnit(state, playerId, mark);
  }
}

function roadWorkToDo(state: GameState, playerId: number): boolean {
  const seat = capitalOf(state, playerId);
  if (!seat) return false;
  const joined = connectedByRoad(state, playerId, seat.x, seat.y);
  return playerCities(state, playerId).some((c) => !joined.has(idx(c.x, c.y, state.width)));
}

/**
 * Give a worker a road to lay: join the nearest city of ours to the capital.
 *
 * The capital because that is the shape of the supply chain, and joining every
 * city to one place joins every city to every other. The nearest unjoined city
 * because a worker walking across the empire before it starts is a worker not
 * digging. A city another worker is already marching to is left to that one.
 *
 * The road itself is Road To, the same order a person gives: dig where the
 * ground wants it, walk over road already down, stop at the capital.
 */
function takeRoadJob(state: GameState, unit: Unit): boolean {
  if (!canLayRoads(state, unit).ok) return false;
  const seat = capitalOf(state, unit.owner);
  if (!seat) return false;
  const joined = connectedByRoad(state, unit.owner, seat.x, seat.y);
  // Other road crews only. This used to be every unit of ours with a goto, which
  // quietly included a soldier marching to hold that same city -- and since
  // section 108 a claim covers the doorstep too, so counting soldiers would have
  // made half the empire look taken.
  const claimed = playerUnits(state, unit.owner)
    .filter((u) => u.id !== unit.id && u.goto && unitType(u.type).settler)
    .map((u) => u.goto!);
  const open = playerCities(state, unit.owner).filter((c) => {
    if (joined.has(idx(c.x, c.y, state.width))) return false;
    // Claimed by somebody walking to the city or to a tile beside it: since
    // section 108 a crew often cannot stand in the gate, so a claim is a claim
    // on the neighbourhood.
    return !claimed.some((g) => distance(g.x, g.y, c.x, c.y) <= 1);
  });
  if (open.length === 0) return false;
  const target = open.reduce((a, b) =>
    distance(unit.x, unit.y, a.x, a.y) <= distance(unit.x, unit.y, b.x, b.y) ? a : b,
  );
  const spot = roadStart(state, unit, target);
  if (!spot) return false;
  if (!(unit.x === spot.x && unit.y === spot.y)) {
    if (!routeTo(state, unit, spot.x, spot.y)) return false;
    moveToward(state, unit, spot.x, spot.y);
    if (!(unit.x === spot.x && unit.y === spot.y)) return true;
  }
  return startRoadTo(state, unit, seat.x, seat.y).ok;
}

/**
 * Where a road crew stands to start a job at this city.
 *
 * The gate itself when it is free, and otherwise the nearest open tile beside
 * it. Since section 108 a soldier stands in every city and one unit to a tile
 * means the crew can no longer walk in -- and it does not need to. A road that
 * ends beside a city is joined to it: `connectedByRoad` counts a city tile as
 * road and walks diagonals, so a road to the doorstep is a road to the door.
 */
function roadStart(state: GameState, unit: Unit, city: City): { x: number; y: number } | null {
  const free = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < state.width &&
    y < state.height &&
    !TERRAIN[state.terrain[idx(x, y, state.width)]].water &&
    !anyUnitAt(state, x, y, (u) => u.id !== unit.id);
  if (free(city.x, city.y)) return { x: city.x, y: city.y };
  const around = DIRS8.map(([dx, dy]) => ({ x: city.x + dx, y: city.y + dy }))
    .filter((t) => free(t.x, t.y))
    .sort(
      (a, b) =>
        distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y) ||
        a.y - b.y ||
        a.x - b.x,
    );
  return around[0] ?? null;
}

/**
 * Whether this city would be over its limit if this soldier walked off the post
 * it is standing on.
 *
 * Asked that way round because the calm the post pays is already inside the
 * limit: "is the city unhappy" is false precisely because the soldier is doing
 * its job, so it would walk off and the riot would start.
 */
function needsUsHere(state: GameState, city: City, unit: Unit): boolean {
  const onIts = fatCrossIndices(city.x, city.y, state.width, state.height).includes(
    idx(unit.x, unit.y, state.width),
  );
  return onIts && city.size >= contentLimit(state, city) - POSTS.contentBonus;
}

/** The nearest empty post on the land of a city of ours that is close to rioting. */
function emptyPostFor(
  state: GameState,
  unit: Unit,
  mine: City[],
): { x: number; y: number } | null {
  if (!state.posts) return null;
  let best: { x: number; y: number } | null = null;
  let away = Infinity;
  for (const city of mine) {
    if (city.size < contentLimit(state, city)) continue;
    for (const i of fatCrossIndices(city.x, city.y, state.width, state.height)) {
      if (state.posts[i] !== 1) continue;
      const x = i % state.width;
      const y = Math.floor(i / state.width);
      if (anyUnitAt(state, x, y)) continue;
      const d = distance(unit.x, unit.y, x, y);
      if (d < away) {
        away = d;
        best = { x, y };
      }
    }
  }
  return best;
}

/**
 * Whether the ground here is somebody else's.
 *
 * The nearest city decides it, which is the same rough answer a player would
 * give looking at the map and costs nothing to work out. Roads have no owner --
 * a road does not know whose it is -- so "their road" can only ever mean a road
 * in their part of the world.
 */
function onEnemyGround(state: GameState, unit: Unit): boolean {
  let best: City | null = null;
  let away = Infinity;
  for (const c of state.cities) {
    const d = distance(unit.x, unit.y, c.x, c.y);
    if (d < away) {
      away = d;
      best = c;
    }
  }
  return !!best && best.owner !== unit.owner;
}

/**
 * Whether this city has something in it that pays nothing without a soldier
 * standing in the city itself.
 *
 * The treasury's question, not the Posting's: `garrisonNeeded` counts the ring
 * around the city and is somebody else's problem, while `needsGarrison` means
 * one body in the gate, which is a job a single soldier can finish.
 */
/** Whether this city is among its owner's `n` most productive, by shields a turn. */
function amongBusiest(state: GameState, city: City, n: number): boolean {
  return playerCities(state, city.owner)
    .map((c) => ({ id: c.id, shields: cityYield(state, c).shields }))
    .sort((a, b) => b.shields - a.shields)
    .slice(0, n)
    .some((r) => r.id === city.id);
}

function wantsKeeper(state: GameState, city: City): boolean {
  // Section 110: a city building or holding a work towards an ending. The first
  // production rule refills an empty city, and the shields saved for the work pay
  // for the new defender -- the Horde's Portal fell from 168 of 240 to 24 in eight
  // turns that way. Somebody stays home instead, and the work keeps its shields.
  const item = city.producing;
  if (hasEndingPiece(city) || (item.kind === 'building' && isEndingPiece(BUILDINGS[item.id]))) {
    return true;
  }
  return workingBuildings(state, city).some((b) => {
    const def = BUILDINGS[b];
    return !!def && def.needsGarrison && def.garrisonNeeded === undefined;
  });
}

/**
 * The best site within a walk of this settler, as it scores them.
 *
 * Deliberately local: what this is weighed against is a sea voyage, so the
 * question is where *this* settler should go rather than where the empire's
 * best remaining ground is.
 */
function bestAtHome(state: GameState, unit: Unit, radius = 8): number {
  let best = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = unit.x + dx;
      const y = unit.y + dy;
      if (x < 1 || y < 1 || x >= state.width - 1 || y >= state.height - 1) continue;
      if (!canFoundCity(state, unit, x, y).ok) continue;
      const score = siteScore(state, x, y) - distance(unit.x, unit.y, x, y) * 4;
      if (score > best) best = score;
    }
  }
  return best;
}

/**
 * What the other side does with an agent. Section 136.
 *
 * Deliberately a short list, because a spy that cannot fight has very few
 * honest things to do and inventing more would be inventing a sense the player
 * does not have. It wears somebody's colours, it walks to a rival gate, and it
 * stands there taking an interest. Everything it learns is filed, and the file
 * is read by `nearestEnemyTarget` when it is picking a town to march on.
 *
 * **It wears the colours of the side it is going to read.** Its own would hide
 * it from nobody abroad; theirs means their armies will not come for it, which
 * is the whole of how a spy survives a walk through somebody's country. It is
 * also the riskier of the two if anything touches it, and that is the trade the
 * player is offered, so the AI should be taking it too.
 */
/**
 * Which of a side's agents are abroad this turn, most eligible first.
 *
 * Exported so the rule can be tested as a rule. Inferring it from what the
 * units then did -- who walked home, who swept -- is how you get a test that
 * passes because it asserts its own fixture back at itself.
 *
 * The order is sections 136 and 138's, unchanged: hidden agents before
 * visible ones, and within each by seniority, which here is id order. Section
 * 206 takes the first `SPY.abroad` of them instead of only the first.
 */
export function agentsAbroad(state: GameState, owner: number): Unit[] {
  const ours = playerUnits(state, owner).filter((u) => unitType(u.type).spy);
  const bySeniority = (a: Unit, b: Unit) => a.id - b.id;
  const order = [
    ...ours.filter((u) => goesUnseen(u)).sort(bySeniority),
    ...ours.filter((u) => !goesUnseen(u)).sort(bySeniority),
  ];
  return order.slice(0, Math.max(1, SPY.abroad));
}

/**
 * Section 209: is there a foreign town worth crossing water for?
 *
 * Asked only once the on-foot list is already empty, so this is not a rival to
 * the walk -- it is what is left when there is no walk. Deliberately a
 * `some()` and not a sort: the agent is not choosing *which* town to sail to,
 * because it does not get to choose where the carrier goes. `actShip` picks
 * the voyage for its own reasons and the agent is a passenger; the only
 * question here is whether any foreign landmass holds news old enough to be
 * worth the fare.
 *
 * That is also why the staleness bar is `crossStaleness` times the walking
 * one. A crossing spends a carrier's turns and a yard's hammers as well as the
 * agent's, and none of those are the agent's to spend.
 */
function crossingWanted(state: GameState, unit: Unit): boolean {
  const bar = SPY.remembers * SPY.crossStaleness;
  return state.cities.some(
    (c) =>
      c.owner !== unit.owner &&
      !state.players[c.owner]?.barbarian &&
      state.players[unit.owner].explored[idx(c.x, c.y, state.width)] &&
      staleness(state, unit.owner, c) >= bar &&
      acrossTheWater(state, unit, c.x, c.y),
  );
}

/**
 * Section 209: somebody more useful is already waiting on the shore.
 *
 * The settler half is `ai.ts`'s own rule, one line up the file: a queue of
 * settlers on the shore is an empire that has stopped working, and a carrier
 * crosses with one passenger anyway. The agent half is the same argument
 * applied to itself -- two agents waiting for one hull is one agent waiting
 * and one agent standing still, and standing still is what this section exists
 * to stop.
 */
function queuedForPassage(state: GameState, unit: Unit): boolean {
  return state.units.some(
    (u) =>
      u.id !== unit.id &&
      u.owner === unit.owner &&
      u.wantsPassage &&
      (unitType(u.type).settler || unitType(u.type).spy),
  );
}

function actSpy(state: GameState, unit: Unit): void {
  if (!SPY.enabled) return;

  // **One agent abroad, the rest at home.** Section 136, after the probe.
  //
  // The first version sent every agent out and swept only when there was "no
  // town worth reading" anywhere in the world -- and an *unread* town counts
  // as infinitely stale, so there was always an errand and the sweep was
  // unreachable. It measured `0.00 sweeps per game` over twenty-four games: a
  // whole half of the feature built, documented and never once on the board.
  //
  // The division is by seniority rather than by what is out there, so it is
  // still a fact about this side's own arrangements and not a peek at
  // somebody's disguises. It is also the division the disguise rules already
  // describe: wearing your own colours buys nothing abroad and everything at
  // home.
  //
  // Section 138: and the one that goes is the one nobody can see, if there is
  // one. The whole price of a hidden agent is paid for the walk in -- keeping
  // it at home to sweep our own fields would be spending fifty-five shields
  // on the one job a thirty-shield Skulker does equally well.
  //
  // Section 206: *how many* go abroad is `SPY.abroad`, and the order is the
  // one above rather than a new one -- hidden agents first, then by seniority.
  // At 1 that picks exactly the agent the two paragraphs above describe, so
  // the shipped game is unchanged and a side holding one agent behaves the
  // same at every setting.
  const abroad = agentsAbroad(state, unit.owner);
  // An empty roster cannot happen -- `unit` is one of `ours` -- but if it ever
  // did, the old code sent `unit` itself rather than standing it down.
  if (abroad.length > 0 && !abroad.some((a) => a.id === unit.id)) {
    watchOurOwnGround(state, unit);
    return;
  }

  // Section 136 slice 5: wreck it, if what is in there is worth the agent.
  //
  // **Worth it is a phase, not only an ending.** The first version would only
  // wreck something that ends the game, on the grounds that a side spending
  // its one agent on a granary is a side wasting it. That was right about
  // granaries and wrong about everything in between -- and it made the order
  // unreachable, because an ending work sits at 0.70 exposure for a rank-0
  // agent against a bar of 0.45. A green agent could never clear it, agents
  // barely rank up, and the probe measured `0.00 sabotage attempted per game`.
  //
  // So the value test is the same phase ladder the player sees: enough banked
  // to be worth a turn, or an ending at any depth. The bar then does the rest,
  // and does it as a gradient -- a green agent will wreck a half-built
  // something readily, and only a veteran dares the Portal.
  if (SABOTAGE.enabled && SABOTAGE.ai) {
    const worth = state.cities.find(
      (c) =>
        canSabotage(unit, c, state).ok &&
        hostileOrNot(state, unit.owner, c.owner) &&
        (isEndingWork(c) || sabotagePhase(state, c).band >= SABOTAGE.aiBand) &&
        sabotageExposure(state, unit, c) <= SABOTAGE.aiOdds,
    );
    if (worth) {
      SPY_TRACE.turnWrecked++;
      sabotage(state, unit, worth);
      return;
    }
  }

  // Section 184: the town itself, if we can afford it.
  //
  // **Behind sabotage and ahead of turning a soldier**, which is the whole
  // ordering argument in one line: wrecking an ending work stops somebody
  // winning, and nothing else on this ladder is worth more than that -- but a
  // town is worth more than a soldier, by about the margin of its own walls.
  //
  // The dearest affordable town first, for the same reason as the dearest
  // soldier: the price is a fact about the target, so the most expensive thing
  // a purse can be sure of is the best use of a purse that is otherwise never
  // spent at all.
  if (BRIBE.enabled && BRIBE.ai && buyExposure(unit) <= BRIBE.aiNamed) {
    const forSale = state.cities
      .filter((c) => canBuyTown(state, unit, c).ok && hostileOrNot(state, unit.owner, c.owner))
      .sort((a, b) => townPrice(state, b) - townPrice(state, a));
    for (const town of forSale) {
      const offer = aiTownOffer(state, unit, town);
      if (offer) {
        SPY_TRACE.turnBought++;
        buyTown(state, unit, town, offer.gold);
        return;
      }
    }
  }

  // Section 136 slice 6: somebody standing next to us who could be bought.
  //
  // Ahead of reading, because a soldier who changes sides is worth more than
  // anything a report will tell you -- it is the only spy order that *takes*
  // something rather than learning about it. Behind sabotage, because an
  // ending work decides the game and a Footman does not.
  //
  // The dearest target first: the asking price is a fact about the unit, so
  // the most expensive thing it can afford to be sure about is the best use of
  // a purse the AI otherwise never spends.
  if (TURNING.enabled && TURNING.ai) {
    const marks = state.units
      .filter((u) => canTurn(state, unit, u).ok && hostileOrNot(state, unit.owner, u.owner))
      .sort((a, b) => askingPrice(b) - askingPrice(a));
    for (const mark of marks) {
      const offer = aiOffer(state, unit, mark);
      if (offer) {
        SPY_TRACE.turnTurned++;
        turnUnit(state, unit, mark, offer.gold, offer.delay);
        return;
      }
    }
  }

  // Section 136 slice 8: a word in the wrong ear, in a town big enough to be
  // worth the trouble.
  //
  // **Chosen on size, which is public, and not on how close the town is to
  // rioting**, which is not. Patience is made of buildings, trade rates and
  // half a dozen other things the fog has no reason to hand over, and an AI
  // picking the town it *knows* is one citizen from the edge would be reading
  // the defender's own books. Size is on the map for anybody with eyes, and a
  // big town is the better bet anyway.
  if (INCITE.enabled && INCITE.ai) {
    const ripe = state.cities.find(
      (c) =>
        canIncite(state, unit, c).ok &&
        hostileOrNot(state, unit.owner, c.owner) &&
        c.size >= INCITE.aiSize &&
        inciteExposure(unit) <= INCITE.aiOdds,
    );
    if (ripe) {
      SPY_TRACE.turnIncited++;
      incite(state, unit, ripe);
      return;
    }
  }

  // Section 136 slice 7: and if we have never asked this town what it thinks
  // of its neighbours, that is worth a day.
  //
  // Behind buying and wrecking, which take things, and **ahead of reading**,
  // because a town's garrison changes every few turns and its opinion of its
  // neighbours does not -- so the gossip is the better use of a visit that is
  // only going to happen once in a while, and the file keeps far longer.
  if (GOSSIP.enabled && GOSSIP.ai) {
    const unasked = state.cities.find(
      (c) =>
        canAsk(state, unit, c).ok &&
        hostileOrNot(state, unit.owner, c.owner) &&
        lastGossip(state, unit.owner, c.owner) === null,
    );
    if (unasked) {
      SPY_TRACE.turnGossiped++;
      askAround(state, unit, unasked);
      return;
    }
  }

  // Standing at a gate already: that is the job. Read the one it can read,
  // preferring the town it knows least about.
  //
  // **But only if the file on it has gone cold.** The first version read
  // whatever it was standing next to, every turn, forever -- one game in the
  // probe tried sixty-eight readings and filed two towns, which is an agent
  // re-reading one gate for sixty turns. Every one of those carried a chance of
  // being caught, and bought information the empire already had. An agent with
  // a fresh file walks on instead, and if there is nowhere else to go it simply
  // waits, which costs nothing.
  const here = state.cities
    .filter((c) => canRead(unit, c).ok && hostileOrNot(state, unit.owner, c.owner))
    .filter((c) => staleness(state, unit.owner, c) >= SPY.remembers)
    .sort((a, b) => staleness(state, unit.owner, b) - staleness(state, unit.owner, a))[0];
  if (here) {
    SPY_TRACE.turnRead++;
    readCity(state, unit, here);
    return;
  }

  // Nothing worth reading from here. Section 136 slice 4: an agent with no
  // errand sweeps the ground it is standing on instead of walking.
  //
  // **Asked without looking first.** The tempting version checks whether there
  // is a disguised unit in range and searches only then, which would be the AI
  // seeing exactly what searching is supposed to find out. So the trigger is
  // "nothing better to do", which is a fact about its own orders, and the
  // sweep finds whatever it finds -- usually nothing, which is what a real
  // counter-espionage turn mostly is.
  const errand = state.cities.some(
    (c) =>
      c.owner !== unit.owner &&
      !state.players[c.owner]?.barbarian &&
      state.players[unit.owner].explored[idx(c.x, c.y, state.width)] &&
      staleness(state, unit.owner, c) >= SPY.remembers,
  );
  if (!errand) {
    searchFrom(state, unit);
    return;
  }

  // Somewhere to walk. The oldest news first, so an agent does not spend the
  // game re-reading one town, and nearness breaks the tie.
  // **Weighed against the walk, not sorted ahead of it.** This used to order
  // by staleness and break ties on distance, which sounds the same and is not:
  // the stalest town anywhere on the map always won, so an agent would set off
  // across the world, and by the time it arrived something else was staler and
  // it set off back. Measured at **1.21 readings a game** over two hundred and
  // forty turns -- an agent that spends its whole life walking.
  //
  // Staleness is capped so that "never read" is a strong want and not an
  // infinite one: without the cap an unread town at any distance beats a town
  // going stale next door, which is the same `MAX_SAFE_INTEGER` trap that made
  // sweeping unreachable, in a second place.
  const worth = (c: City): number =>
    Math.min(staleness(state, unit.owner, c), SPY.remembers * 3) -
    distance(unit.x, unit.y, c.x, c.y) * SPY.travelWeight;
  const want = state.cities
    .filter((c) => c.owner !== unit.owner && !state.players[c.owner]?.barbarian)
    .filter((c) => state.players[unit.owner].explored[idx(c.x, c.y, state.width)])
    // Section 198: and one it can actually walk to and stand beside. Static
    // terrain only -- see `SPY.reachableWants`.
    .filter((c) => !SPY.reachableWants || canApproach(state, unit, c))
    .sort((a, b) => worth(b) - worth(a) || a.id - b.id)[0];
  if (!want) {
    SPY_TRACE.turnNoTarget++;
    // Section 209: nothing it can walk to -- but perhaps something it can sail
    // to. Asked before the home watch because 208 priced the home watch at
    // nothing: 4,155 of those sweeps caught nobody across two measurements.
    // A turn spent walking to a hull is a turn spent on the only destination
    // left.
    if (SPY.crosses && NAVAL.enabled && crossingWanted(state, unit)) {
      SPY_TRACE.crossAsked++;
      if (queuedForPassage(state, unit)) {
        SPY_TRACE.crossYielded++;
        // Falls through to the home watch, which is worth nothing but is also
        // what this agent was doing before the section existed.
      } else if (seekPassage(state, unit)) {
        SPY_TRACE.crossWaited++;
        return;
      } else {
        // No hull anywhere. `seekPassage` has left `wantsPassage` standing,
        // which is exactly what `passageWanted` reports to the yards, so the
        // turn bought a request even though it moved nobody.
        SPY_TRACE.crossNoHull++;
        return;
      }
    }
    // Section 199: there is nothing out there it can walk to, so it does the
    // job every agent that stayed home is already doing. Same call as the
    // seniority branch above, which is the point: no new behaviour, just a
    // turn that was being spent standing still.
    if (SPY.comesHome) {
      SPY_TRACE.noTargetWatched++;
      // What the turn amounted to. `watchOurOwnGround` returns void, so this
      // reads the difference across the call: whether it looked at all (it
      // walks instead when home is far) and whether it caught anybody.
      const sweptBefore = SPY_TRACE.swept;
      const foundBefore = SPY_TRACE.found;
      watchOurOwnGround(state, unit);
      SPY_TRACE.noTargetSwept += SPY_TRACE.swept - sweptBefore;
      SPY_TRACE.noTargetFound += SPY_TRACE.found - foundBefore;
    }
    return;
  }
  // Section 197: the same town as its own last turn, or a different one.
  // Instrument only -- nothing below reads it.
  const sameWant = SPY_WANTS[unit.id] === want.id;
  SPY_WANTS[unit.id] = want.id;
  if (sameWant) SPY_TRACE.wantRepeat++;

  // Standing beside the town it chose, with a file still fresh: nothing to do
  // here, and it is about to walk somewhere else.
  if (canReach(unit, want)) SPY_TRACE.turnFresh++;

  if (canDisguise(unit) && unit.disguise?.owner !== want.owner) {
    wearDisguise(state, unit, want.owner);
  }
  // A gate is occupied by whoever holds it, so the agent walks to the ring
  // around it rather than onto it -- and a spy that tried to walk onto a town
  // would be a spy attacking a town, which it has no attack to do.
  // `routeTo` only asks whether there is a way; `moveToward` is what walks it.
  const spot = ringAround(state, want)
    .filter((t) => !unitAt(state, t.x, t.y) && !TERRAIN[state.terrain[idx(t.x, t.y, state.width)]].water)
    .sort((a, b) => distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y))[0];
  if (!spot || !routeTo(state, unit, spot.x, spot.y)) {
    SPY_TRACE.turnStuck++;
    // Section 197: and which of the two it was, since they want opposite fixes.
    if (!spot) SPY_TRACE.turnRingFull++;
    else {
      SPY_TRACE.turnNoRoute++;
      // Instrument only: across water, or blocked on our own ground?
      const land = landmasses(state);
      const mine = land[idx(unit.x, unit.y, state.width)];
      const theirs = land[idx(spot.x, spot.y, state.width)];
      if (mine !== theirs) SPY_TRACE.noRouteOffLand++;
      else SPY_TRACE.noRouteBlocked++;
    }
    if (sameWant) SPY_TRACE.stuckSameWant++;
    SPY_TRACE.stuckMiles += distance(unit.x, unit.y, want.x, want.y);
    return;
  }
  SPY_TRACE.turnWalked++;
  moveToward(state, unit, spot.x, spot.y);
}

/**
 * What an agent that is not the one abroad does: watch our own ground.
 *
 * It walks to one of our own towns and sweeps from there, which is where
 * somebody else's agent is most likely to be standing -- a disguise is worn to
 * get *close* to something, and the things worth getting close to are ours.
 *
 * It sweeps every turn it is at home, including the many turns it finds
 * nothing, because that is what a counter-espionage turn mostly is and because
 * the alternative -- sweeping only when there is somebody to find -- is the
 * AI being told the answer.
 */
function watchOurOwnGround(state: GameState, unit: Unit): void {
  const home = playerCities(state, unit.owner).sort(
    (a, b) => distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y),
  )[0];
  // No towns left: it is as well standing where it is and watching that.
  if (!home || distance(unit.x, unit.y, home.x, home.y) <= SPY.homeReach) {
    // Its own colours, for the reason the Orcpedia gives: nobody can tell
    // which of our units is the one doing the looking.
    if (canDisguise(unit) && unit.disguise?.owner !== unit.owner) {
      wearDisguise(state, unit, unit.owner);
    }
    searchFrom(state, unit);
    return;
  }
  const spot = ringAround(state, home)
    .filter((t) => !unitAt(state, t.x, t.y) && !TERRAIN[state.terrain[idx(t.x, t.y, state.width)]].water)
    .sort((a, b) => distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y))[0];
  if (!spot || !routeTo(state, unit, spot.x, spot.y)) {
    searchFrom(state, unit);
    return;
  }
  moveToward(state, unit, spot.x, spot.y);
}

/** How long since this side heard anything about this town. Unread is forever. */
function staleness(state: GameState, viewerId: number, city: City): number {
  const filed = state.players[viewerId]?.readings?.[city.id];
  return filed ? state.turn - filed.turn : Number.MAX_SAFE_INTEGER;
}

/** Whether this town belongs to anybody worth reading: anybody but us. */
function hostileOrNot(state: GameState, viewerId: number, ownerId: number): boolean {
  return ownerId !== viewerId && !state.players[ownerId]?.barbarian;
}

/** The eight tiles around a town, in a stable order. */
/**
 * Section 198's `canApproach` and its `ringAround` now live in `./reach`,
 * because section 212 asks the same question from `wants.ts` and `ai.ts`
 * imports `wants.ts`. The doc comment moved with them.
 */

function actSettler(state: GameState, unit: Unit, personality: AiPersonality): void {
  const cities = playerCities(state, unit.owner).length;

  // Section 114: a boat, before anything else this settler might be given.
  //
  // This sits at the top because of where it used to sit. Once an empire has
  // the towns it wants, its settlers become road crews and diggers in the
  // branches just below -- so a crossing tested after them was never reached,
  // and the archipelago stayed two empires on two islands with better ground
  // between them. Traced from a played-out game: every carrier in it was full
  // of soldiers and no settler ever asked for one.
  if (
    NAVAL.enabled &&
    unit.order === 'none' &&
    !unit.roadTo &&
    !unit.autoWork &&
    cities < personality.targetCities + NAVAL.overseasExtra &&
    // One at a time. A queue of settlers on the shore is an empire that has
    // stopped working, and a carrier crosses with one of them anyway.
    !state.units.some((u) => u.id !== unit.id && u.wantsPassage && unitType(u.type).settler)
  ) {
    const abroad = bestAbroad(state, unit.owner, (x, y) => siteScore(state, x, y));
    if (abroad > bestAtHome(state, unit) * NAVAL.crossFor && seekPassage(state, unit)) return;
  }

  // Once there is nothing left to found, a worker digs. Below the target it is a
  // settler exactly as before.
  if (AI_TUNING.buildRoads && cities >= personality.targetCities) {
    if (unit.roadTo || unit.order === 'road') return;
    if (takeRoadJob(state, unit)) return;
  }
  // Section 102: a post for a city that is about to riot. After roads, which are
  // worth more and are wanted by every city rather than only the unhappy ones.
  if (AI_TUNING.buildPosts && cities >= personality.targetCities) {
    if (unit.order === 'post') return;
    if (takePostJob(state, unit)) return;
  }
  // Section 145: and for the Wandering Folk, a Caravan -- which is not an
  // improvement to the land but the whole of how they raise an army. Asked
  // **before** the land jobs rather than after them, because a side that
  // irrigates first is a side that never recruits anybody.
  if (CARAVANS.enabled && takeCaravanJob(state, unit)) return;
  // Section 112: with the roads laid and the posts up, the land itself -- which is
  // what section 107's diggers were standing around for.
  if (TERRAFORM.enabled && cities >= personality.targetCities) {
    if (unit.order === 'improve') return;
    if (takeImproveJob(state, unit)) return;
  }
  const helpers = navalHelpers(state, personality);

  if (cities >= personality.targetCities + 2) {
    // Enough cities; park it somewhere safe rather than wandering forever.
    unit.order = 'sentry';
    return;
  }

  // Founding on top of an enemy stack with nothing to defend the place is a
  // gift: the city is taken next turn and the settler is spent doing it. So a
  // site with attackers in sight is only acceptable if something of ours is
  // stood next to it.
  const here = canFoundCity(state, unit, unit.x, unit.y);
  const exposed =
    threatNear(state, unit.owner, unit.x, unit.y) > 0 &&
    !guardedAt(state, unit.owner, unit.x, unit.y);
  const hereScore = here.ok && !exposed ? siteScore(state, unit.x, unit.y) : -1;
  if (hereScore >= 90 || (cities === 0 && here.ok && !exposed)) {
    foundCity(state, unit);
    return;
  }

  // Look for somewhere better within a short walk.
  let best: { x: number; y: number; score: number } | null = null;
  const radius = 7;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = unit.x + dx;
      const y = unit.y + dy;
      if (x < 1 || y < 1 || x >= state.width - 1 || y >= state.height - 1) continue;
      if (!canFoundCity(state, unit, x, y).ok) continue;
      const score =
        siteScore(state, x, y) -
        distance(unit.x, unit.y, x, y) * 4 -
        threatNear(state, unit.owner, x, y) * THREAT_PENALTY;
      if (score > 0 && (!best || score > best.score)) best = { x, y, score };
    }
  }

  // Section 114: ground across the water, clearly better than anything left
  // within a walk. Measured: an island is never actually *full*, so waiting for
  // it to be was waiting for something that never happens -- what sends a
  // settler to sea is that the sea leads somewhere better.
  if (NAVAL.enabled) {
    const abroad = bestAbroad(state, unit.owner, helpers.siteScore);
    const athome = Math.max(hereScore, best?.score ?? 0);
    if (abroad > athome * NAVAL.crossFor && seekPassage(state, unit)) return;
  }

  if (best && best.score > hereScore) {
    if (!routeTo(state, unit, best.x, best.y)) {
      if (here.ok && !exposed) foundCity(state, unit);
      return;
    }
    moveToward(state, unit, best.x, best.y);
    // Arrived this turn? Settle immediately rather than idling a turn.
    if (unit.x === best.x && unit.y === best.y && canFoundCity(state, unit, unit.x, unit.y).ok) {
      foundCity(state, unit);
    }
    return;
  }
  if (here.ok && !exposed) {
    foundCity(state, unit);
    return;
  }
  // Nowhere safe and nowhere better. A player with no cities at all founds
  // anyway, because having none is worse than having one that may be taken;
  // anybody else walks away and tries again next turn.
  if (here.ok && cities === 0) {
    foundCity(state, unit);
    return;
  }
  // Nowhere at all on this island: find a boat.
  if (!best && !roomAtHome(state, unit, helpers)) seekPassage(state, unit);
}

/**
 * Go and get another axe.
 *
 * A thrower that has thrown its axe fights at a quarter strength until it
 * restocks, and `resupply` was called from the interface and nowhere else --
 * so the moment the AI learned to shoot, the Horde's only ranged unit became a
 * quarter of a unit permanently. The Kingdom's three ranged units all keep
 * their weapons, so this asymmetry cost the Horde the war rather than a fight:
 * 18-16 became 12-20 on the same seeds. See DESIGN_QUEUE section 38.
 *
 * Capped on distance. Walking eight tiles home is a fair price for getting a
 * unit back; walking twenty is worse than fighting on with a rock.
 */
const RESTOCK_RANGE = 8;

function restockIfNeeded(state: GameState, unit: Unit): boolean {
  const type = unitType(unit.type);
  const wantsAxe = unit.disarmed && type.throwsWeapon;
  // Only when it is completely dry. A piece with one bolt left should spend it,
  // not walk across the map to make the number tidy.
  const wantsMissiles = type.ammo > 0 && ammoLeft(unit) <= 0;
  if (!wantsAxe && !wantsMissiles) return false;
  if (resupplyBlocked(state, unit) === null) return resupply(state, unit);

  const cities = playerCities(state, unit.owner);
  if (cities.length === 0) return false;
  const nearest = cities.reduce((a, b) =>
    distance(unit.x, unit.y, b.x, b.y) < distance(unit.x, unit.y, a.x, a.y) ? b : a,
  );
  if (distance(unit.x, unit.y, nearest.x, nearest.y) > RESTOCK_RANGE) return false;
  return wentSomewhere(moveToward(state, unit, nearest.x, nearest.y));
}

/**
 * Shoot something, if anything is standing at exactly the right distance.
 *
 * The AI has never once used an ability -- `useAbility` was called from the
 * interface and nowhere else -- so every archer, axethrower, ballista and mage
 * it has ever built walked into melee and swung. That is the worst possible use
 * of them: a ballista has a defence of one and twelve hit points, and the
 * production chooser rates it the Kingdom's best buy off an attack of eight.
 * See DESIGN_QUEUE section 38.
 *
 * Targets are ranked by worth over remaining health, which prefers finishing
 * something valuable and wounded to scratching something fresh.
 */
function fireIfPossible(state: GameState, unit: Unit): boolean {
  if (abilityReady(unit, 'ranged') !== null) return false;
  const targets = abilityTargets(state, unit, 'ranged');
  if (targets.length === 0) return false;
  const rank = (t: Unit) => worth(unitType(t.type), false) / Math.max(1, t.hp);
  const best = targets.reduce((a, b) => (rank(b) > rank(a) ? b : a));
  useAbility(state, unit, 'ranged', best);
  return true;
}

/**
 * Step to somewhere a shot is actually possible.
 *
 * Reach is a band, not a line: a ranged unit cannot lob one at somebody standing
 * next to it, and a mage built beside section 111's Rumbling Archive may also
 * stand a tile further back. A unit that simply marches at the enemy walks
 * straight through its own firing position and ends up in a brawl, so this looks
 * for a reachable tile within the band and with nothing closer -- which also
 * walks a unit that is already in a brawl back out of one.
 *
 * It asks `unitReach`, the same answer `abilityTargets` gives. Asking the unit's
 * *kind* instead is what left the Archive's extra tile unused: the shot was legal
 * from there and the AI would never stand there.
 */
function takeAim(state: GameState, unit: Unit): boolean {
  const near = unitType(unit.type).range;
  const far = unitReach(unit);
  if (far <= 1) return false;
  const seen = state.players[unit.owner].visible;
  const w = state.width;
  const enemies = state.units.filter(
    (u) => u.owner !== unit.owner && seen[u.y * w + u.x],
  );
  if (enemies.length === 0) return false;

  let bestIdx: number | null = null;
  let bestCost = Infinity;
  let bestRoom = -1;
  for (const [idx, cost] of reachableTiles(state, unit)) {
    const x = idx % w;
    const y = Math.floor(idx / w);
    const nearest = Math.min(...enemies.map((e) => distance(x, y, e.x, e.y)));
    // Within the band, and nothing has closed inside it.
    if (nearest < near || nearest > far) continue;
    // The far edge of the band first: a tile further out is a tile the enemy has
    // to spend another turn crossing, and the shot is the same either way.
    if (nearest > bestRoom || (nearest === bestRoom && cost < bestCost)) {
      bestRoom = nearest;
      bestCost = cost;
      bestIdx = idx;
    }
  }
  if (bestIdx === null) return false;
  return wentSomewhere(moveToward(state, unit, bestIdx % w, Math.floor(bestIdx / w)));
}

/**
 * A tile beside the target that can actually be walked to.
 *
 * The pathfinder refuses to enter enemy ground -- "entered by attacking or
 * capturing, never by pathing" -- and `nearestEnemyTarget` returns exactly
 * that: an enemy city or an enemy unit. So asking for a route *to* the target
 * returned null every single time, and the march on the enemy has never once
 * moved a unit. Instrumented over six games: the branch was reached 31,826
 * times, found a target 31,576 times, and moved somebody on none of them.
 *
 * That is why wars stayed on the border. Units only ever travelled by the
 * explore branch or the jam-breaking shuffle below, so they drifted rather than
 * marched, and fought whatever they happened to bump into. See DESIGN_QUEUE 55.
 *
 * Neighbours are tried nearest-first and the first reachable one wins, so this
 * is usually a single path search rather than eight.
 */
function approachTile(
  state: GameState,
  unit: Unit,
  tx: number,
  ty: number,
): { x: number; y: number } | null {
  const spots = DIRS8.map(([dx, dy]) => ({ x: tx + dx, y: ty + dy }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < state.width && p.y < state.height)
    .sort(
      (a, b) =>
        distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y),
    );
  for (const spot of spots) {
    if (unit.x === spot.x && unit.y === spot.y) return spot;
    if (routeTo(state, unit, spot.x, spot.y)) return spot;
  }
  return null;
}

/** How far a soldier will go out of its way to walk beside a settler. */
const ESCORT_RANGE = 6;

/**
 * Walk with a settler that has nobody with it.
 *
 * `guardedAt` was the only escort-shaped code here, and all it asked was
 * whether something of ours *happened* to be next to a settler at the moment of
 * founding. Nothing arranged a guard and nothing walked one alongside; settlers
 * travelled alone, every time. See DESIGN_QUEUE section 18.
 *
 * Deliberately placed after fighting and after holding a bare city, so this is
 * what a soldier does when it has nothing more urgent on -- an army that
 * abandoned a siege to chaperone a peon would be a worse bug than the one being
 * fixed. Bounded by `ESCORT_RANGE` for the same reason: a soldier on the far
 * side of the map is not the right escort even if it is the only volunteer.
 *
 * A settler counts as escorted the moment anything of ours that can fight is
 * beside it, so once one soldier arrives the rest stop volunteering.
 */
function escortDuty(state: GameState, unit: Unit): boolean {
  if (unitType(unit.type).settler || unitType(unit.type).attack <= 0) return false;

  let best: Unit | null = null;
  let bestDist = ESCORT_RANGE + 1;
  for (const settler of playerUnits(state, unit.owner)) {
    if (!unitType(settler.type).settler) continue;
    // Only ones actually going somewhere. A settler parked on sentry once the
    // empire has enough cities would otherwise hold a guard beside it for the
    // rest of the game, and an army slowly evaporates into chaperones.
    if (settler.order === 'sentry' || settler.order === 'fortified') continue;
    // Nor ones digging a road. A road crew works at home, between cities that
    // are already ours, and pulling a soldier off the front to stand beside it
    // is the chaperone problem above in a new coat.
    if (settler.order === 'road' || settler.roadTo) continue;
    const guarded = state.units.some(
      (u) =>
        u.owner === unit.owner &&
        u.id !== settler.id &&
        !unitType(u.type).settler &&
        unitType(u.type).attack > 0 &&
        distance(u.x, u.y, settler.x, settler.y) <= 1,
    );
    if (guarded) continue;
    const d = distance(unit.x, unit.y, settler.x, settler.y);
    if (d < bestDist) {
      bestDist = d;
      best = settler;
    }
  }
  if (!best) return false;

  // Already alongside: hold, rather than shuffling, so the pair travels together
  // instead of the guard orbiting it. Movement is left unspent so the escort
  // can still be pulled into a fight next to it -- burning the turn here froze
  // guards in place and thinned the army enough to show up in the variety test.
  if (bestDist <= 1) return true;
  return wentSomewhere(moveToward(state, unit, best.x, best.y));
}

/**
 * Which branch of `actSoldier` each side's units actually leave through.
 *
 * Off by default and read only by `npm run hiveprobe`. It is here rather than
 * in the probe because the branches are inside this function and nothing
 * outside it can see which one a turn went out of -- and that turned out to be
 * the only question worth asking about section 125's Hivekin.
 *
 * It has already paid for itself twice. The probe's own fight counter read the
 * log by index and so counted nothing once the 400-entry window saturated,
 * which reported **zero attacks** for a side making eight a game; this said
 * otherwise in one run. And it found where the turns really go: forty-eight per
 * cent of every Hivekin soldier-turn is spent walking to one of their own
 * undefended cities, against nine per cent marching on anybody.
 *
 * Keyed `branch|faction`, so the two empires are always the control.
 */
export const AI_TRACE: { on: boolean; hits: Record<string, number> } = { on: false, hits: {} };

/**
 * Section 230: which part of `chooseResearch` answered, by side.
 *
 * `PRODUCTION_TRACE`'s shape, for `PRODUCTION_TRACE`'s reason -- the question
 * is a distribution, *what decides this side's research?*, and the chooser is
 * an ordered list where the first thing that answers wins.
 *
 * **The question it exists to answer.** Section 230 measured that the list is
 * what gates an ending, and its 324-game treatment -- asking for the ending
 * before the list -- reached (the Wandering ending went from 0 of 108 to 15 of
 * 216) and rewrote the game around it: points endings 10 to 1, the Kingdom up
 * sixteen games, the Hive down. The arm that follows from the diagnosis
 * instead is a *position*: ask for the ending road after the list is exhausted
 * and before the cheapest-available fallback, which would leave alone every
 * side whose list still has something to say.
 *
 * That arm is worth nothing unless sides actually reach the fallback, and a
 * list "runs out" when no entry is **researchable** rather than when every
 * entry is learned -- so the share cannot be reasoned out from list lengths
 * and advances learned. Nothing in the project counts it. Sections 193 and 196
 * are both cases of a share computed against the wrong denominator, so this
 * counts **every** decision and tags it, and the tags sum to the total by
 * construction.
 *
 * Tags: `boat`, `exorcist`, `agent`, `ending` (the four situational branches,
 * in the order they are asked), `list` (an entry answered), `cheapest` (the
 * fallback). `listDepth` is not a tag but a running **sum of positions**, so
 * the probe can divide it by `list` and report how deep into its own list a
 * side is answering.
 *
 * Keyed by faction rather than by player id, as `PRODUCTION_TRACE` is. Two
 * seats of one faction (section 158's twins) therefore merge, which is wrong
 * for a twin run and right for every other, and the probe says so.
 *
 * Off by default: in ordinary play this costs nothing at all.
 */
export const RESEARCH_TRACE: { on: boolean; counts: Record<string, number> } = {
  on: false,
  counts: {},
};

function researchStep(player: Player, tag: string, n = 1): void {
  if (!RESEARCH_TRACE.on) return;
  const key = `${player.faction}|${tag}`;
  RESEARCH_TRACE.counts[key] = (RESEARCH_TRACE.counts[key] ?? 0) + n;
}
function trace(state: GameState, unit: Unit, where: string): void {
  if (!AI_TRACE.on) return;
  const faction = state.players[unit.owner]?.faction;
  if (!faction) return;
  const key = where + '|' + faction;
  AI_TRACE.hits[key] = (AI_TRACE.hits[key] ?? 0) + 1;
}

/**
 * Go to ground to wait for somebody, when that is worth a turn.
 *
 * **This used to require the Ambush advance and therefore never happened.**
 * `burrower-ambush` sits twenty-second in a research plan that reaches about
 * ten advances, so gating the behaviour on it gated it on nothing -- measured,
 * 0.0 sinks a game. The same arithmetic that made their ending road unwalkable,
 * for the third time in this section.
 *
 * It does not need the advance. Going down hides the unit outright: nobody can
 * see it, nothing marches at it, and it comes up swinging when something walks
 * into reach. Ambush makes that *better* rather than making it possible, which
 * is what the advance should have been doing all along.
 *
 * Still only with something near enough to arrive, because lying in wait on an
 * empty map is a Burrower that never fights; and only with nothing to swing at
 * already, because a fight worth taking standing up should be taken.
 */
function lieInWait(state: GameState, unit: Unit): boolean {
  if (sinkBlocked(state, unit) !== null) return false;
  if (attackTargets(state, unit).size > 0) return false;
  const coming = state.units.some(
    (u) =>
      u.owner !== unit.owner &&
      !isWarden(u) &&
      // Likewise: something that reads as one of their own is not somebody
      // coming, so a Burrower does not go to ground for it.
      hostile(state, unit.owner, appearsTo(u, unit.owner).owner) &&
      seenBy(state, u, unit.owner) &&
      distance(unit.x, unit.y, u.x, u.y) <= BURROW.aiLieInWait,
  );
  return coming && sink(state, unit);
}

/**
 * Go *through* what cannot be walked round.
 *
 * The half of the Burrower that needs no advance at all -- two tiles from the
 * moment one exists -- and the half the AI was never taught, so every number
 * this section took on Sink and Burrow was taken on a side that only ever
 * walked. A wall, a river, a mountain, somebody's army: the crossing is what is
 * being bought, which is why it costs the whole turn however far it goes.
 *
 * Only when walking cannot do as well. If a step gets as close, step -- that
 * keeps the turn and leaves the burrow for the thing it is for.
 */
function crossUnderground(
  state: GameState,
  unit: Unit,
  target: { x: number; y: number },
): boolean {
  const landings = burrowTargets(state, unit);
  if (landings.length === 0) return false;
  const away = (x: number, y: number) => distance(x, y, target.x, target.y);
  let best: [number, number] | null = null;
  let bestDist = away(unit.x, unit.y);
  for (const [x, y] of landings) {
    if (away(x, y) < bestDist) {
      bestDist = away(x, y);
      best = [x, y];
    }
  }
  if (!best) return false;
  let walked = away(unit.x, unit.y);
  for (const [i] of reachableTiles(state, unit)) {
    walked = Math.min(walked, away(i % state.width, Math.floor(i / state.width)));
  }
  if (walked <= bestDist) return false;
  return burrow(state, unit, best[0], best[1]);
}

function actSoldier(
  state: GameState,
  unit: Unit,
  personality: AiPersonality,
  frontier: Array<[number, number]>,
): void {
  trace(state, unit, '00 called');
  // An empty-handed thrower is a quarter of a unit; getting it an axe back is
  // worth more than anything else it could do with the turn.
  if (restockIfNeeded(state, unit)) return trace(state, unit, '01 restock');

  // Reach first. A unit that can shoot should shoot, and one that cannot shoot
  // from where it stands should go and stand somewhere it can.
  if (fireIfPossible(state, unit)) return trace(state, unit, '02 fire');
  if (unitType(unit.type).range > 1 && takeAim(state, unit)) {
    trace(state, unit, '03 aim');
    fireIfPossible(state, unit);
    return;
  }

  // Section 114: newly ashore on somebody else's island with the rest of the
  // party still at sea. Hold the beach rather than walking into a town in ones
  // and twos, which is what made invasions land and achieve nothing.
  if (holdTheBeach(state, unit)) return trace(state, unit, '04 beach');

  // Section 125: the Burrower-caste, which until now the AI did not know it had.
  //
  // Deliberately *above* the attack branch, and deliberately not returning when
  // it surfaces, because the timing is the whole mechanic. `surface` is free;
  // `sink` and `burrow` each cost the entire turn; and `clearAmbush` wipes the
  // bonus at the start of its own next turn. So the only sequence that ever
  // collects the Ambush multiplier is **go down one turn and come up swinging
  // the next** -- come up here for nothing, then fall through and let the
  // ordinary attack branch take the better odds.
  if (BURROW.ai && BURROW.enabled && burrows(unit)) {
    if (isSunk(unit)) {
      // Something is standing next to us and we have a whole turn in hand.
      if (attackTargets(state, unit).size > 0) surface(state, unit, true);
      // Nothing to hit, so stay down. A sunk Burrower costs nobody a turn, and
      // being somewhere nobody knows about is the point of it.
      else return trace(state, unit, '04b stays under');
    } else if (lieInWait(state, unit)) {
      return trace(state, unit, '04c goes to ground');
    }
  }

  // Attack anything adjacent that we can beat.
  const targets = attackTargets(state, unit);
  let bestTarget: { x: number; y: number; odds: number } | null = null;
  for (const i of targets) {
    const x = i % state.width;
    const y = Math.floor(i / state.width);
    const defender = unitAt(state, x, y);
    const odds = defender ? attackOdds(state, unit, defender) : 1; // empty city = free
    if (!bestTarget || odds > bestTarget.odds) bestTarget = { x, y, odds };
  }
  // Section 123: a fight nobody has to pick is held to a higher bar. The Horde
  // attacks at one-in-four odds, which is the right setting for a war and a
  // disaster against something standing in a doorway that was never going to
  // come to it. Measured: ruins as first built cost the Horde fifteen games,
  // not by being taken more often by the Kingdom -- the Horde opens more of
  // them -- but by eating the army of the side that attacks.
  const optional =
    bestTarget !== null &&
    anyUnitAt(state, bestTarget!.x, bestTarget!.y, isWarden);
  const bar = optional ? Math.max(personality.caution, RUINS.aiOdds) : personality.caution;
  if (bestTarget) trace(state, unit, '05 had a target');
  if (bestTarget && bestTarget.odds >= bar) {
    const r = tryStep(state, unit, bestTarget.x, bestTarget.y);
    trace(state, unit, '06 swung: ' + r.kind);
    return;
  }

  // Besieging: a city is worth far more than a field unit and is defended by
  // stacked multipliers, so single units thrown at it die one at a time and
  // the war never resolves. Gather next to it first, then everyone goes in.
  const targetCity = state.cities.find(
    (c) =>
      c.owner !== unit.owner &&
      hostile(state, unit.owner, c.owner) &&
      distance(unit.x, unit.y, c.x, c.y) === 1,
  );
  if (targetCity) {
    trace(state, unit, '07 beside a city');
    const besiegers = state.units.filter(
      (u) => u.owner === unit.owner && distance(u.x, u.y, targetCity.x, targetCity.y) === 1,
    ).length;
    const defender = unitAt(state, targetCity.x, targetCity.y);
    const odds = defender ? attackOdds(state, unit, defender) : 1;
    if (besiegers >= personality.stormingParty || odds >= personality.caution) {
      if (tryStep(state, unit, targetCity.x, targetCity.y).kind !== 'blocked') return;
    }
    // Not enough of us yet. Dig in where we stand and wait for the rest.
    unit.order = 'fortified';
    return;
  }

  // Section 96: tear up the enemy's road while standing on it. Only on their
  // ground -- ours is ours, and a road we wrecked at home is a road we dug at
  // home -- and only now, after the attacking branches above, because a turn
  // spent wrecking is a turn not spent fighting.
  if (AI_TUNING.pillage && onEnemyGround(state, unit) && pillage(state, unit)) return trace(state, unit, '08 pillage');

  // A lone troll standing in a swamp, with a friend to make and the health to
  // spare. Before feeding the guns, because it is the rarer opportunity and it
  // costs the same turn.
  if (abilityReady(unit, 'split') === null) {
    const self = abilityTargets(state, unit, 'split');
    if (self.length > 0 && useAbility(state, unit, 'split', self[0]).ok) return;
  }

  // Nothing better to do? Feed the gun next door. Deliberately this late: it
  // costs the helper its whole turn, so it should be what a unit does when it
  // was not going to fight anyway.
  if (abilityReady(unit, 'reload') === null) {
    const dry = abilityTargets(state, unit, 'reload').filter((t) => ammoLeft(t) <= 0);
    if (dry.length > 0) {
      useAbility(state, unit, 'reload', dry[0]);
      return;
    }
  }

  // Somebody has to walk with the settlers.
  if (escortDuty(state, unit)) return trace(state, unit, '09 escort');

  // Somebody has to mind the gold.
  //
  // Section 108: a Goblin Treasury or a Simple Market pays nothing at all
  // unless a soldier is standing in the city, and the AI's cities were empty
  // most of the time -- the rule below could walk a unit to a city, but nothing
  // ever kept it there, so a garrison walked in one turn and marched out to the
  // war the next.
  //
  // Deliberately narrow, and the narrowness is the whole design. Keeping a
  // soldier in *every* city was tried and measured: 36 of 108 games flipped to
  // the Kingdom, the Horde lost two cities and twenty citizens a game, fights
  // rose by twenty and road building collapsed, because the side that wins by
  // attacking had its army standing at home. So this is only the cities that
  // have something in them waiting on a body, which is a handful of them and
  // only once the building has been paid for.
  const ownCities = playerCities(state, unit.owner);
  if (AI_TUNING.guardTheGold) {
    const here = ownCities.find((c) => c.x === unit.x && c.y === unit.y);
    // The only soldier in a city whose building is waiting on one stays. A
    // second one passing through is free to carry on.
    if (here && wantsKeeper(state, here) && garrisonSize(state, here) <= 1) {
      unit.order = 'fortified';
      return trace(state, unit, '10 keeps the gold');
    }
    const wanting = ownCities
      .filter((c) => garrisonSize(state, c) === 0 && wantsKeeper(state, c))
      .sort(
        (a, b) =>
          distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y) || a.id - b.id,
      )[0];
    if (wanting && distance(unit.x, unit.y, wanting.x, wanting.y) <= 8) {
      if (routeTo(state, unit, wanting.x, wanting.y)) {
        moveToward(state, unit, wanting.x, wanting.y);
        return trace(state, unit, '10 walks to the gold');
      }
    }
  }

  // Section 102: stand on a post, which is what a post is for. The same shape as
  // the gold above and the same narrowness -- only where a city is about to
  // riot, and one soldier a post, since one is all a tile holds.
  if (AI_TUNING.buildPosts && POSTS.enabled && state.posts) {
    const onPost = state.posts[idx(unit.x, unit.y, state.width)] === 1;
    const mine = playerCities(state, unit.owner);
    if (onPost && mine.some((c) => needsUsHere(state, c, unit))) {
      unit.order = 'fortified';
      return;
    }
    const empty = emptyPostFor(state, unit, mine);
    if (empty && distance(unit.x, unit.y, empty.x, empty.y) <= 8) {
      if (routeTo(state, unit, empty.x, empty.y)) {
        moveToward(state, unit, empty.x, empty.y);
        return;
      }
    }
  }

  // Hold undefended home cities.
  //
  // **Nobody ever actually holds one, and this is where the army goes.**
  // Measured over 77,000 soldier-turns in section 125: thirty per cent of the
  // Horde's, thirty-three of the Kingdom's and forty-eight of the Hive's leave
  // through the walk below, and the fortify above has *never once* fired for
  // any of them -- it cannot. `bare` is a city with none of our units standing
  // on it, so a unit standing on one makes it not bare, and the condition is
  // unreachable by construction. What happens instead is a treadmill: a unit
  // walks to the empty city, arrives, and next turn is sent to the next empty
  // one (or marches off), leaving the first empty again. A city is only ever
  // held by somebody passing through it -- which is why section 125's probe
  // found every lost Hive had a garrison of nobody.
  //
  // Not fixed here, deliberately. The obvious repair is "stay put", and the
  // comment on `guardTheGold` above is the measured warning against exactly
  // that: garrisoning every city flipped 36 of 108 games to the Kingdom,
  // because the side that wins by attacking had its army standing at home.
  // Something narrower might be right, and it is its own measurement rather
  // than a line changed inside a section about a third faction.
  const bare = ownCities.find(
    (c) => !anyUnitAt(state, c.x, c.y, (u) => u.owner === unit.owner),
  );
  if (bare) {
    if (unit.x === bare.x && unit.y === bare.y) {
      unit.order = 'fortified';
      return trace(state, unit, '11 holds a bare city');
    }
    if (distance(unit.x, unit.y, bare.x, bare.y) <= 8 && routeTo(state, unit, bare.x, bare.y)) {
      moveToward(state, unit, bare.x, bare.y);
      return trace(state, unit, '11 walks to a bare city');
    }
  }

  // Section 123: something old, standing, with something in it.
  //
  // Deliberately here -- after the cities have somebody in them and before the
  // march -- because a ruin is what a soldier does when the empire is safe and
  // the enemy is far away. Sections 37 and 38 are the standing warning about
  // this: a mechanic the AI has no route to is a mechanic that does not happen,
  // and a player who is the only one cracking ruins is playing a different game
  // from the one being measured.
  if (RUINS.enabled && RUINS.aiSeeks && seekRuin(state, unit)) return trace(state, unit, '12 ruin');

  // March on whatever we know about.
  const target = nearestEnemyTarget(state, unit.owner, unit);
  // Across the water, it is a boat before it is a march.
  if (target && acrossTheWater(state, unit, target.x, target.y) && seekPassage(state, unit)) return;
  if (target) {
    // The doorstep, not the door. Routing to the target itself asks the
    // pathfinder for a tile it treats as impassable, which is why this never
    // worked; arriving next door is enough, because the attack branch at the
    // top of this function takes it from there next turn.
    trace(state, unit, '13 knows a target');
    if (BURROW.ai && burrows(unit) && crossUnderground(state, unit, target)) {
      return trace(state, unit, '13b goes under it');
    }
    const spot = approachTile(state, unit, target.x, target.y);
    if (spot && (spot.x !== unit.x || spot.y !== unit.y)) {
      moveToward(state, unit, spot.x, spot.y);
      return trace(state, unit, '13 marches');
    }
    trace(state, unit, '13 no approach tile');
  }

  // Nothing known: go and look.
  const edge = nearestFrontier(frontier, unit);
  if (edge && routeTo(state, unit, edge.x, edge.y)) {
    moveToward(state, unit, edge.x, edge.y);
    // Spent its movement, or queued behind someone: nothing more to do.
    if (unit.moves <= 0 || unit.goto) return;
  }

  // Still here: probably wedged in behind its own army. Shuffle to any open
  // neighbour so the tile frees up and the jam unwinds over a few turns.
  if (unit.moves > 0) {
    for (const [dx, dy] of DIRS8) {
      const x = unit.x + dx;
      const y = unit.y + dy;
      if (x < 0 || y < 0 || x >= state.width || y >= state.height) continue;
      if (TERRAIN[state.terrain[idx(x, y, state.width)]].water) continue;
      if (anyUnitAt(state, x, y)) continue;
      if (state.cities.some((c) => c.x === x && c.y === y && c.owner !== unit.owner)) continue;
      if (tryStep(state, unit, x, y).kind === 'moved') return;
    }
  }
  unit.order = 'fortified';
}

function chooseResearch(state: GameState, player: Player, personality: AiPersonality): void {
  if (player.researching) return;
  const options = researchableTechs(player);
  if (options.length === 0) return;
  // Somebody is waiting on the shore, or the empire is stranded on its island,
  // and nobody knows how to build a boat.
  if (NAVAL.enabled && (passageWanted(state, player.id) > 0 || stranded(state, player.id))) {
    const boats = options.find((t) => t.units.some((u) => UNIT_TYPES[u]?.carries && UNIT_TYPES[u].faction === player.faction));
    if (boats) {
      researchStep(player, 'boat');
      setResearch(state, player, boats.id);
      return;
    }
  }
  // Section 164: there is something on this map that does not stay dead, and
  // we cannot yet field the one unit that makes it.
  //
  // **Situational, exactly like the boat above, and for the same reason.**
  // The advance that unlocks an exorcist sits 23rd of 30 in the Kingdom's
  // list, 28th of 32 in the Hive's, and is **in no list at all** for the
  // Horde or for the Mystic's second, arming advance -- while a side learns
  // about twenty advances in a game. Measured over twelve: the Hive fielded a
  // Warden in **0** games and the Horde a Bone-Speaker in **0**.
  //
  // Reordering four priority lists would have bought that at the cost of
  // changing what those factions research in **every** game, including the
  // ones with no Unbound in them. This fires only when there is something to
  // exorcise, and goes back to the list the moment there is not.
  if (faceAnUnbound(state, player)) {
    const needed = missingExorcismTech(player);
    const match = needed ? options.find((t) => t.id === needed) : undefined;
    if (match) {
      researchStep(player, 'exorcist');
      setResearch(state, player, match.id);
      return;
    }
  }
  // Section 194: a hoard, and no way to spend it.
  //
  // **Third situational branch, and the third one for the same reason.** Both
  // gold sinks in the game -- turning a soldier (136) and buying a town (184)
  // -- need an agent standing next to somebody else's town, and every cheap
  // agent arrives on one advance that sits **16th to 20th of the five
  // `techPriority` lists**, which are 26 to 35 entries long. A side that
  // learns 13 to 21 advances in a whole game reaches entry 20 at the end of
  // the game or never: the Kingdom has it by turn 62 and the three sides whose
  // gold is actually dead have it in 28 to 61% of games, around turn 140 to
  // 200 (section 193, 36 games).
  //
  // (Section 193 said the advance was in no list at all. It was wrong, and
  // section 194 says so at length; the measured turns are unaffected.)
  //
  // Asked after the exorcist on purpose. That one is about being able to fight
  // something on the map; this is about money, and a side that cannot answer
  // the Unbound has a more pressing problem than a full purse.
  if (wantsAnAgentBadly(state, player)) {
    const needed = missingAgentTech(player);
    const match = needed ? options.find((t) => t.id === needed) : undefined;
    if (match) {
      researchStep(player, 'agent');
      setResearch(state, player, match.id);
      return;
    }
  }

  // Section 230: it holds the towns to build its works and does not yet know
  // how.
  //
  // It is a branch rather than two more entries in the Wandering Folk's list
  // because section 230 found the list is what gates an ending -- theirs names
  // neither its last stop nor the one before -- and because five sections
  // running have found a hand-kept list stale. `missingEndingTech` reads the
  // `ending` flag, so a sixth faction is covered on arrival.
  //
  // **Where it is asked is the whole question, and it is a lever.** Asked here,
  // in front of the list like the other three branches, it reaches every side
  // equally: measured over 324 games it took the Wandering ending from 0 of 108
  // to 15 of 216 and rewrote the game around it -- points endings 10 to 1,
  // object 16 to 80, the Kingdom up sixteen games at p = 0.017. Asked below the
  // list instead it reaches a side only as often as that side's list runs dry,
  // which `RESEARCH_TRACE` measured at 1 to 4% of decisions for four sides and
  // 7 to 12% for a surviving Wandering Folk. See `ENDING_FOCUS.afterList`.
  const askEnding = (): boolean => {
    if (!wantsItsEnding(state, player)) return false;
    const needed = missingEndingTech(player);
    const match = needed ? options.find((t) => t.id === needed) : undefined;
    if (!match) return false;
    researchStep(player, 'ending');
    setResearch(state, player, match.id);
    return true;
  };
  if (!ENDING_FOCUS.afterList && askEnding()) return;

  // Section 195: the walk reads the list through `researchOrder`, which is the
  // identity until `SPY.aiListAt` says otherwise.
  const order = researchOrder(personality.techPriority, player.faction);
  for (let at = 0; at < order.length; at++) {
    const match = options.find((t) => t.id === order[at]);
    if (match) {
      researchStep(player, 'list');
      // A sum, not a tag: divided by `list` it is how deep into its own list
      // this side is answering. One-based, so the first entry reads as 1.
      researchStep(player, 'listDepth', at + 1);
      setResearch(state, player, match.id);
      return;
    }
  }

  // The list had nothing researchable to say.
  //
  // Section 230's position arm sits exactly here: between a list that has run
  // dry and a fallback that buys the cheapest thing on the shelf. A side whose
  // list still has something to say never gets this far, which is why this
  // position discriminates where the one above does not.
  if (ENDING_FOCUS.afterList && askEnding()) return;

  researchStep(player, 'cheapest');
  const cheapest = options.reduce((a, b) => (techCost(player, a) <= techCost(player, b) ? a : b));
  setResearch(state, player, cheapest.id);
}

/**
 * Gold kept back rather than spent, to cover upkeep and the bankruptcy path.
 *
 * Without a floor the AI would spend down to nothing every turn and then start
 * selling its own buildings off the moment upkeep exceeded income.
 */
export const AI_TUNING = {
  /**
   * Whether a side holding one town builds a settler before a garrison.
   * Section 190, and **off is the game as measured**.
   *
   * Sections 185-189 ended on a race rather than a shortage. A one-town
   * latecomer earns 3.6 shields a turn net, which is a settler in seven turns
   * of production; expansion takes about a third of its decisions, so the
   * first settler is twenty to thirty turns of calendar away; and a game that
   * ends in elimination gives it a median of thirty to thirty-six turns from
   * arriving. It needs about as long to finish its first settler as it
   * survives.
   *
   * `chooseProduction` asks the garrison step first and re-asks it every
   * turn, so a town that dips below its garrison target goes back to
   * defenders -- three turns each at this net -- while the settler waits.
   * This moves expansion in front of the garrison, and **only while a side
   * holds one town and has no settler already walking**: the moment it has a
   * second town, or a settler on the road, the ordinary order returns.
   *
   * **The risk, written down with the lever**: a one-town side with no
   * garrison is a one-town side that is easier to take, so the race may
   * shorten by as much as the settler arrives sooner. The two effects pull
   * opposite ways and the sign is genuinely unknown, which is why this is a
   * lever and not a change.
   */
  firstTownExpandsFirst: false,
  /**
   * Whether a city part-way through a building keeps at it. Section 176.
   *
   * **Off is the game as measured.** See the call site in `aiTurn` for the
   * mechanism and section 174 for the figures. In short: production is
   * re-chosen every turn, step 4 commits on a 40% roll, and a completing unit
   * spends the shields a building was accumulating -- so a small or
   * short-lived empire has a ceiling of roughly 120 shields on anything it can
   * ever finish, whatever its income says.
   *
   * It compounds with `BUILD_ORDER.cheapest`, which is why both are levers and
   * why the sweep is a 2x2: the ordering fault points two factions at a
   * 130-shield building, and this fault is what makes 130 unreachable. Fixing
   * either alone would be credited with the other's effect.
   *
   * **This is the kind of obvious repair this file has measured and rejected
   * before** -- section 4e's rush-buying and section 53's forward bases both
   * looked this reasonable -- so it ships only if it measures.
   */
  keepBuilding: false,
  /**
   * Whether a shared folly is preferred over one of its own. Section 111.
   *
   * A shared folly is the only building in the game somebody else can take from
   * you. Spending the one folly a city builds at a time on something nobody is
   * racing for hands over every contested one, which is what happened: the
   * Kingdom took the Long Peace five times of five and the Spire six of six.
   */
  sharedFollyFirst: true,
  /**
   * Whether the AI spends gold on production at all. **Off, and measured.**
   *
   * Rush-buying scales with the number of cities you have to spend it in, so
   * it amplifies a city-count lead instead of closing one. Over eighteen seeds
   * the better the AI got at spending, the worse the Horde did: 6-12 not
   * spending, 5-13 with a thin reserve, 2-16 with a fat one, and 1-17 when
   * taught to prefer buildings. The Kingdom simply had twice as many queues to
   * accelerate.
   *
   * The mechanic stays -- a human player can still buy things, which is the
   * whole reason gold exists now -- but the AI does not use it.
   *
   * **Re-measured once the city gap closed, and the trigger was wrong.** That
   * condition is now met -- section 61 has mean cities held at 5.81 against
   * 5.87 -- and switching this on still costs the Horde ten games in a hundred
   * and eight, 60-48 becoming 50-58 across two seed sets. In one of them the
   * Horde held *more* cities than the Kingdom and lost ground anyway.
   *
   * The driver is not city count and never was. It is that the Kingdom banks
   * 55 to 70 per cent more gold -- 836 and 930 against 533 and 553 in the
   * control arms -- so allowing anybody to spend hands it proportionally more
   * to spend. The condition for re-opening this is therefore **the gold gap
   * closing, not the city gap**, and nothing has closed it.
   *
   * See DESIGN_QUEUE section 65.
   */
  rushBuying: false,

  /**
   * How far below the content limit a city starts building something calming.
   *
   * One means "the turn before it riots", which is one turn of warning for a
   * city that grows every twelve and needs forty shields. Section 85 named this
   * as a lever and did not pull it.
   */
  calmBuildAhead: 1,

  /**
   * What a city merely *at* the limit is worth when the empire decides how much
   * trade to spend on keeping people calm.
   *
   * A city already rioting counts two. This one counts a city that is one
   * citizen from rioting, so raising it buys calm before the production is
   * lost rather than after. Section 85.
   */
  calmRateAtLimit: 1,
  goldReserve: 60,
  /**
   * Buy the thing that lasts, rather than the thing that is cheapest.
   *
   * Cheapest-first turned out to mean "a cheap unit, every single turn": with
   * a thin reserve the AI bought about thirty times a game and finished with
   * *fewer* standing buildings than when it could not spend at all.
   */
  preferBuildings: false,

  /**
   * Whether the AI lays roads.
   *
   * Once it holds its target number of cities and knows Bridge Building, a
   * spare worker joins the nearest city not yet on the road network to the
   * capital, and a city builds a worker while there is still road to lay. Below
   * the target a Peon is a settler exactly as it always was, so nothing about
   * expansion changes. A lever so roads can be measured as an arm, which they
   * could not be while only a person could build one. Section 107.
   */
  buildRoads: true,
  /** Cities per road worker the AI keeps once expansion is done. */
  citiesPerRoadWorker: 4,
  /**
   * Whether that budget counts the unit that digs or the unit that founds.
   *
   * Section 177. The step builds `options.units.find((u) => u.works)` and then
   * budgets against units flagged `settler`, which for the two empires and the
   * Wandering Folk is the same unit -- `ROAD_TRACE` measures their two counts
   * as identical to two decimals, so the budget closes 98.5 to 99.6% of the
   * time and the step fires about 1%. The Hive's Worker and the Unbound's
   * Effigy are `works` and not `settler`, so for them the budget counts
   * something else: the Unbound's reads 0.8 while the field holds 11 to 14
   * diggers, and the step answers more than half their production decisions.
   *
   * Measured as an arm before shipping, because three obvious repairs in this
   * arc (section 4e's rush-buying, 53's forward bases, 176's production guard)
   * measured harmful to the sides they were meant to help. 216 games, two seed
   * sets. It ships because:
   *
   * - **The step does what it was for.** Step 3d falls from 53-57% of the
   *   Unbound's production decisions to **0.8-1.8%** and from 36-65% of the
   *   Hive's to **3.3-7.4%**, landing where the empires have always sat. The
   *   Unbound field 1.7-2.2 diggers instead of 11-14. The sweep's `roads`
   *   column agrees independently: 108 and 105 a game down to 81 and 84.
   * - **Nobody's balance moves.** No faction shifted more than five wins in
   *   108, and none of the shifts cleared the two-set-plus-second-column bar.
   *   Unfinished games went 20 to 16 pooled; turns and fights are flat.
   * - **What did move is the Unbound's position**: cities 3.09 to 3.50 and
   *   2.69 to 3.17, routes 0.0/0.1 to 0.2/0.3, both sets agreeing. The
   *   redirected shields turn into half a city and their first trade routes.
   *
   * Nothing a player can see changes: this is read only by `chooseProduction`.
   */
  roadBudgetByWork: true,
  /**
   * Whether a soldier stays in a city whose buildings are waiting on one.
   *
   * Section 108: with this off, the AI's treasuries and markets -- which pay
   * nothing without somebody standing in the city -- earn nothing for the whole
   * game, because a garrison walks in one turn and marches out the next. Narrow
   * on purpose: holding *every* city was measured and cost the Horde 36 games
   * in 108.
   */
  guardTheGold: true,
  /**
   * Whether the AI tears up roads it finds in enemy country.
   *
   * Section 96. A lever because it trades a turn of fighting for a turn of
   * wrecking, and which of those is worth more is exactly the question.
   */
  pillage: true,
  /**
   * Whether the AI builds garrison posts and stands soldiers on them.
   *
   * Section 102. Both halves behind one lever, because half of it is useless: a
   * post nobody stands on calms nothing, and a soldier standing in a field is a
   * soldier standing in a field.
   */
  buildPosts: true,
  /**
   * Whether the AI pays to upgrade the units it already has. Section 155.
   *
   * A lever because the spend competes with nothing else by default --
   * `rushBuying` is off, so an AI treasury is largely idle -- and because the
   * price of an upgrade is a turn of that unit's time as well as the gold,
   * which is a trade nobody has measured yet.
   */
  upgrading: true,
  /**
   * How many units the AI will take back to the works in one turn.
   *
   * Bounded for the same reason `spendGold` is bounded, and low on purpose: an
   * empire that upgrades its whole garrison the turn an advance lands has also
   * stood its whole garrison still for a turn.
   */
  upgradesPerTurn: 3,
};

/**
 * Turn banked gold into things that exist.
 *
 * Cheapest completion first, so a given pile of gold buys as many finished
 * items as it can rather than one expensive one. Measured before it was
 * believed: the Horde was ending games sitting on ~476 gold, which scored
 * exactly nothing, because there was previously no way to spend it at all.
 */
function spendGold(state: GameState, player: Player): void {
  // Bounded: each purchase is meant to be cheap, and an unbounded loop here
  // would be one rounding error away from hanging a turn.
  for (let bought = 0; bought < 12; bought++) {
    const rank = (c: City) =>
      AI_TUNING.preferBuildings && c.producing.kind === 'building' ? 0 : 1;
    const affordable = playerCities(state, player.id)
      .filter((c) => rushBlocked(state, c) === null)
      .sort((a, b) => rank(a) - rank(b) || rushCost(state, a) - rushCost(state, b))[0];
    if (!affordable) break;
    if (player.gold - rushCost(state, affordable) < AI_TUNING.goldReserve) break;
    if (!rushBuy(state, affordable)) break;
  }
}

/**
 * Send the garrison back to the works. Section 155.
 *
 * **Only units that were already standing still**: fortified or sentried, in a
 * city of their own. `buyUpgrade` costs the rest of the unit's turn as well as
 * the gold, so upgrading something that was about to march is paying twice,
 * and an AI that froze its field army the turn an advance landed would be
 * worse for having the option.
 *
 * Dearest first, which is the opposite of `spendGold`'s cheapest-first and for
 * a different reason: that function is buying *more things*, and this one is
 * improving the things most worth improving. Unmeasured, like the fee itself.
 */
function upgradeArmy(state: GameState, player: Player): void {
  if (!UPGRADES.enabled || !AI_TUNING.upgrading) return;
  const waiting = playerUnits(state, player.id)
    .filter((u) => u.order === 'fortified' || u.order === 'sentry')
    .filter((u) => upgradeBlocked(state, u) === null)
    .sort((a, b) => upgradeFee(state, b) - upgradeFee(state, a));
  let done = 0;
  for (const u of waiting) {
    if (done >= AI_TUNING.upgradesPerTurn) break;
    if (player.gold - upgradeFee(state, u) < AI_TUNING.goldReserve) break;
    if (!buyUpgrade(state, u)) break;
    done++;
  }
}

/**
 * Put the Guardians in front of somebody. Section 155.
 *
 * **Reachability again**, which is the lesson from the Burrower-caste, the
 * spy, the unseen agent and the reform sites: an ability no AI ever uses is a
 * mechanic that never reaches the board, and a sweep of it measures nothing.
 *
 * The heuristic is deliberately plain, because nothing about it has been
 * measured: a Guardian covers the **frailest** neighbour it has -- lowest
 * health as a share of its own maximum, ties broken by the dearer unit --
 * since a bodyguard is worth most in front of something that cannot take a
 * hit. It covers on every turn it is not moving, which is every other turn by
 * construction and any turn it has nothing better to do.
 */
function standGuard(state: GameState, player: Player): void {
  if (!UPGRADES.enabled) return;
  for (const guard of playerUnits(state, player.id)) {
    // **Not one that is on its way somewhere.** Covering costs the whole turn,
    // so an AI that covered at every opportunity would field Guardians that
    // never arrived anywhere -- they would stand where they were built,
    // shielding whoever happened to be next to them, for the whole game.
    if (guard.goto) continue;
    if (abilityReady(guard, 'cover') !== null) continue;
    const worth = (u: Unit) => u.hp / Math.max(1, maxHp(u));
    const frailest = abilityTargets(state, guard, 'cover').sort(
      (a, b) => worth(a) - worth(b) || unitType(b.type).cost - unitType(a.type).cost,
    )[0];
    if (frailest) useAbility(state, guard, 'cover', frailest);
  }
}

/**
 * Take the promotions owed to this player's units.
 *
 * Ordered by taste rather than measured: the Horde reaches for the thing that
 * hits harder, the Kingdom for the thing that keeps an army standing. Neither
 * list has been swept, and both are one array away from being changed once
 * somebody has an opinion backed by numbers.
 */
const PERK_TASTE: Record<string, string[]> = {
  orc: ['bloodied', 'butcher', 'reputation', 'dug-in', 'field-repairs', 'quartermaster'],
  human: ['dug-in', 'quartermaster', 'field-repairs', 'bloodied', 'reputation', 'butcher'],
};

/**
 * Set the empire's trade split the way a player would.
 *
 * The three-way split arrives with an even default, which is the right place
 * for a *human* to start from because they can move off it. The AI never moved
 * off it, and an even split is a poor permanent setting: measured against the
 * old fixed rate it cost the AI a fifth of its research and took the Horde from
 * 10-19 to 4-29. A default nobody adjusts is not a default, it is a rule. See
 * DESIGN_QUEUE section 47.
 *
 * The policy is deliberately dull: buy exactly as much calm as the cities are
 * actually asking for, and put the rest into study, which is what wins games
 * that are not already won.
 */
function manageRates(state: GameState, player: Player): void {
  const cities = playerCities(state, player.id);
  if (cities.length === 0) return;

  let wanted = 0;
  for (const city of cities) {
    // A riot is worth more than a city merely getting close to one, and a
    // riot is also the thing no building can reach in time.
    if (city.disorder) wanted += 2;
    else if (city.size >= contentLimit(state, city)) wanted += AI_TUNING.calmRateAtLimit;
  }
  const calm = Math.min(TRADE_STEPS - 2, wanted);
  const rest = TRADE_STEPS - calm;
  // Roughly the split the game shipped with before there was a third heading:
  // two parts study to one part coin.
  const coin = Math.max(1, Math.round(rest / 3));
  player.rates = { coin, beakers: rest - coin, calm };
}

function takePromotions(state: GameState, player: Player): void {
  const taste = PERK_TASTE[player.faction] ?? PERK_TASTE.orc;
  for (const unit of playerUnits(state, player.id)) {
    while (owedPerks(unit) > 0) {
      const options = perkChoices(unit, flagsOf(player));
      if (options.length === 0) break;
      // A unit-specific perk first, whenever one is going.
      //
      // Without this the clubs would never be taken at all: the taste list
      // holds all six general perks and rank stops at three, so the fallback
      // below is never reached. That is the same trap as sections 37 and 38 --
      // a mechanic the AI has no route to is a mechanic that does not happen --
      // and this time it was spotted before it was measured rather than after.
      //
      // Chosen at random among whatever is on offer rather than in a fixed
      // order, so an army has some of each. A list would give every ogre in the
      // game the same club, which is the promotion equivalent of buying a
      // hundred ballistas.
      //
      // `only` rather than a list of ids, so a perk added for some future
      // creature is picked up here without anybody remembering to come back.
      // Skipping anything marked `manual`: the AI has no route to using it, and
      // taking a perk it will never use spends a promotion on nothing.
      const special = options.filter((o) => o.only && !o.manual);
      const usable = options.filter((o) => !o.manual);
      const pick =
        special.length > 0
          ? withRng(state, (rng) => special[Math.floor(rng.float() * special.length)])
          : taste.map((id) => usable.find((o) => o.id === id)).find(Boolean) ?? usable[0];
      if (!pick) break;
      unit.perks = [...(unit.perks ?? []), pick.id];
    }
  }
}

/** What the sea AI borrows from this one. */
function navalHelpers(state: GameState, personality: AiPersonality): NavalHelpers {
  return {
    odds: (a, d) => attackOdds(state, a, d),
    siteScore: (x, y) => siteScore(state, x, y),
    caution: personality.caution,
  };
}

export function runAiTurn(state: GameState, playerId: number): void {
  const player = state.players[playerId];
  if (!player.alive) return;
  // Raiders are not an empire and do not get an empire's brain.
  //
  // They have their own, deliberately stupid one in `runRaiders`, which has
  // already run by the time anybody calls this -- the band's turn begins with
  // it. Until this line, the empire AI then picked up whatever movement they had
  // left and spent it for them, because `addRaiders` marks the band `ai` and both
  // the game loop and the sweep hand every `ai` player to this function.
  //
  // Measured over four games: their own brain moved them 1,278 times, and this
  // one moved them 3,864 times more -- and chose research, on 777 turns, for a
  // band that cannot study. Section 69 names a raiding band that manoeuvres as
  // the thing it must not be, and the Orcpedia tells players they walk at the
  // nearest thing. For most of their movement, they did not.
  if (player.barbarian) return;
  // Section 116: the table first, so an army does not march on a side it is
  // about to make peace with -- or keep standing still beside one it is about to
  // stop being at peace with.
  aiDiplomacy(state, playerId);
  manageRates(state, player);
  // Section 125: the `??` here was the bug. A faction with no entry inherited
  // the Horde's, which for the Hivekin meant a research plan made entirely of
  // advances they cannot have.
  const own = player.faction !== 'hivekin' || HIVEKIN.ownPlans;
  const personality = (own ? PERSONALITIES[player.faction] : undefined) ?? PERSONALITIES.orc;

  chooseResearch(state, player, personality);
  takePromotions(state, player);
  // Before production, so a city that is about to choose what to build is
  // choosing with the purse this has already drawn on.
  upgradeArmy(state, player);
  standGuard(state, player);

  const frontier = frontierTiles(state, player);
  for (const city of playerCities(state, playerId)) {
    // Section 176: a city that is part-way through a building keeps at it.
    //
    // Off is the game as measured. `chooseProduction` is re-run here every turn
    // for every city and its answer overwrites whatever was under way, and step
    // 4 only commits on a 40% roll -- so a city holds a building for about two
    // turns in five and spends the shields on a soldier in between, because a
    // completing unit takes them out of the same pool. Section 174 measured the
    // ceiling that puts on what can ever be finished: the Unbound and the
    // Wandering Folk bank 112 and 118 shields toward a 130-shield building and
    // the Hive stalls at 57 of 60.
    //
    // Deliberately narrow. Only a **building**, only one already paid into, and
    // only while it is still on offer -- so a city is never stuck on something
    // captured out from under it, already built elsewhere, or no longer legal.
    // Units are left alone: they are cheap, they finish, and a city that will
    // not stop making a soldier is a different and worse bug.
    if (AI_TUNING.keepBuilding && city.producing.kind === 'building' && city.shields > 0) {
      const id = city.producing.id;
      if (buildOptions(state, city).buildings.some((b) => b.id === id)) continue;
    }
    city.producing = chooseProduction(state, city, personality);
  }
  if (AI_TUNING.rushBuying) spendGold(state, player);
  // Section 145: and before the army moves, the Caravans ask. Here rather than
  // in a unit's turn because there is no unit doing it -- and after
  // `spendGold`, so rush-buying gets first call on the purse and asking takes
  // what is left rather than the other way round.
  askFromCaravans(state, playerId);

  // Last turn's requests for a boat have been heard by the yards above. Each
  // unit asks again this turn if it still needs to.
  for (const u of state.units) if (u.owner === playerId) delete u.wantsPassage;

  // Snapshot: units can die (or be consumed founding cities) mid-loop. Ships go
  // last, so they know who asked for passage this turn.
  const mine = [...playerUnits(state, playerId)];
  const helpers = navalHelpers(state, personality);
  for (const unit of mine) {
    if (!state.units.includes(unit)) continue;
    if (unit.moves <= 0) continue;
    const type = unitType(unit.type);
    if (type.sails) continue;
    // Section 136: and a unit that only *works* goes the same way, because
    // `actSettler` is where founding, road crews and diggers all live. The
    // Hive's Worker is no sort of settler and was being handed to
    // `actSoldier`, which has nothing to tell a unit that cannot fight.
    // Section 136: and a spy goes its own way, for the same reason. It cannot
    // fight, so `actSoldier` would march it at the nearest enemy and hand it
    // over -- the Hive Worker bug again, and the one `type.works` above was
    // added to fix.
    if (type.spy) actSpy(state, unit);
    else if (type.settler || type.works) actSettler(state, unit, personality);
    else actSoldier(state, unit, personality, frontier);
  }
  for (const unit of mine) {
    if (!state.units.includes(unit) || unit.moves <= 0 || !unitType(unit.type).sails) continue;
    actShip(state, unit, helpers);
  }
}
