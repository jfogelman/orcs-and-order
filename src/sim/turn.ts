import { checkEndings, isEndingPiece } from './endings';
import {
  knitsRegardless,
  movesThisTurn,
  REGROWING,
  RETRIEVER,
  retrievesAxe,
  tendTheWounded,
  upgradeMoves,
} from './upgradeEffects';
import { payForTheRisen } from './raising';
import { collectDebts } from './turning';
import { checkFollies } from './follies';
import { empireBonus, isFolly, onOwnLand } from './follyEffects';
import { advanceImproveWork } from './terraform';
import { resumeAutoWork, resumeIrrigateOrders } from './autowork';
import { resumeExplore } from './explore';
import { recordTurn } from './history';
import { checkContacts } from './contact';
import { forgetSlowly, lapsePeace } from './diplomacy';
import { refreshCargo } from './ships';
import { unitType, maxHp } from '../model/units';
import { TECHS_BY_ID } from '../model/techs';
import { hasPerk } from '../model/perks';
import { BUILDINGS } from '../model/buildings';
import type { GameState, Player, Unit } from '../model/types';
import {
  buildingUpkeep,
  civicPride,
  workingBuildings,
  cityIncome,
  supplyQuality,
  autoBuildOf,
  defaultProduction,
  nextProduction,
  processCity,
} from './city';
import { destroyUnit, rearm } from './combat';
import { FREEZE_SLOW, hasStatus, tickStatuses } from './status';
import { contenders, log, playerCities, playerUnits, recomputeVisibility, tilesChanged, withRng } from './gamestate';
import { noticeStrangers } from './noticing';
import { UNSEEN_TRACE, forgetSpotted, goesUnseen } from './unseen';
import { reportSightings, runRaiders, spawnWave } from './barbarians';
import { intimidateNeighbours } from './wilds';
import { claimRuins, sleepRuins, tickRuins } from './ruins';
import { maybeArrive, tickSuccession } from './hivekin';
import { clearAmbush } from './burrow';
import { resumeGotoOrders, resumeRoadOrders } from './movement';
import { advanceRoadWork } from './roads';
import { advancePostWork } from './posts';
import { advanceCaravanWork } from './caravans';
import { reformScattered } from './dispersal';
import { updateTradeLinks } from './trade';
import { prideOffer } from '../model/palace';
import { addBeakers, techCost } from './research';
import { effectiveMove } from './rules';

/**
 * The turn pipeline.
 *
 * Each player's turn begins with their empire ticking over — cities grow and
 * build, trade becomes gold and research, units refresh and heal — and then
 * control passes to them. The calendar advances once everyone has played.
 */

/**
 * Fraction of maximum health recovered per turn, by situation. The best
 * applicable rate applies; they do not stack.
 *
 * Everything regenerates a little now. A damaged unit previously had no way
 * back except a long walk home, so a scratched Ten Orcs was devalued for the
 * rest of the game. Recovering slowly in the field makes withdrawing a real
 * option and gives fortifying a purpose beyond the defence bonus.
 */
export const REGEN = {
  /** Standing in the open, having done something with its turn. */
  afield: 0.05,
  sentry: 0.08,
  fortified: 0.15,
  inCity: 1 / 3,
  /** Somewhere with people whose job is putting soldiers back together. */
  barracks: 1,
} as const;

function regenRateFor(state: GameState, unit: Unit): number {
  const city = state.cities.find(
    (c) => c.x === unit.x && c.y === unit.y && c.owner === unit.owner,
  );
  if (city) return workingBuildings(state, city).includes('barracks') ? REGEN.barracks : REGEN.inCity;

  // In the field, two things decide it: what the unit is doing, and whether
  // anyone can reach it with bandages. Beyond the supply line that second
  // factor is zero, and an army out there does not recover at all.
  const posture =
    unit.order === 'fortified'
      ? REGEN.fortified
      : unit.order === 'sentry'
        ? REGEN.sentry
        : REGEN.afield;
  // Somebody who can patch themselves up out there does so, slowly, whatever
  // the supply situation.
  const supplied = supplyQuality(state, unit);
  if (hasPerk(unit, 'field-repairs')) return posture * Math.max(supplied, 0.5);
  return posture * supplied;
}

function healUnits(state: GameState, playerId: number): void {
  for (const unit of state.units) {
    if (unit.owner !== playerId) continue;
    // A troll that has just torn itself in half is in no state to knit back
    // together, and neither is anything else that has been left spent.
    // Section 155 slice 6, `bonebound-regrowing`: the troll is a long-term
    // investment, and knits whether or not it has just been in a fight.
    if (hasStatus(unit, 'spent') && !knitsRegardless(unit)) continue;
    const type = unitType(unit.type);
    const max = maxHp(unit);
    if (unit.hp >= max) continue;
    const rate = regenRateFor(state, unit) * type.regenMultiplier;
    // A rate of zero means zero. The floor below exists so that a very small
    // unit still recovers *something* from a small percentage, and without
    // this guard it would quietly heal anyone out of supply by a point a turn.
    if (rate <= 0) continue;
    const healed = Math.max(1, Math.round(max * rate));
    // `bonebound-regrowing` is a **floor**, not a replacement. Written as a
    // replacement it healed a troll in a barracks town *less* than no upgrade
    // at all -- the ordinary heal is a share of a growing maximum, so it
    // overtakes three points as soon as anything raises the rate, and an
    // upgrade that is worse than not buying it is the one outcome none of
    // these ninety may have.
    unit.hp = Math.min(
      max,
      unit.hp + (knitsRegardless(unit) ? Math.max(healed, REGROWING.heals) : healed),
    );
  }
}

/**
 * Anybody who dug in to heal and has finished healing gets up.
 *
 * After `healUnits`, so a unit that was made whole this morning is up the same
 * morning rather than a turn later, and before the idle cycle is asked for:
 * the whole point is that it offers itself back to you.
 */
function wakeTheMended(state: GameState, playerId: number): void {
  for (const unit of state.units) {
    if (unit.owner !== playerId || !unit.mending) continue;
    if (unit.hp < maxHp(unit)) continue;
    delete unit.mending;
    unit.order = 'none';
    log(state, `${unitType(unit.type).name} is patched up and ready.`, 'good', playerId, undefined, [
      unit.x,
      unit.y,
    ]);
  }
}

function refreshUnits(state: GameState, player: Player): void {
  // Section 111: the Long March, once per turn rather than once per unit.
  const march = empireBonus(state, player.id, (b) => b.homeMoves);
  for (const unit of state.units) {
    if (unit.owner !== player.id) continue;
    // Frozen slows rather than stops. A unit that cannot act at all is a unit
    // removed from the game for the duration, which is strictly better than
    // damage; halving is a real cost that leaves it playing. Never below one,
    // so a one-move unit is slowed rather than frozen in place forever.
    const slowed = upgradeMoves(unit);
    const full =
      effectiveMove(player, unit.type) +
      (march > 0 && onOwnLand(state, player.id, unit.x, unit.y) ? march : 0) +
      // Section 146: the Unnamed Marker, which is a fact about the unit and
      // goes with it everywhere, unlike the Long March above.
      (unit.strides ?? 0) +
      // Section 155: `knight-errant` adds one and `orc-guardian` takes one
      // away, which is the only negative movement modifier in the game.
      slowed;
    unit.moves = hasStatus(unit, 'frozen')
      ? Math.max(1, Math.floor(full * FREEZE_SLOW))
      : // **The floor applies only when an upgrade is taking something away**,
        // and that is not fussiness. An unconditional `Math.max(1, full)` here
        // makes the Hivekin Queen mobile -- she has `move: 0` on purpose, sits
        // in the first Hive and never leaves it -- in a game with the box
        // unticked. Three fixtures moved and said so.
        //
        // Where it does apply, a Guardian keeps one move rather than none.
        // An orc has one to begin with, so the honest reading of "-1 movement"
        // would leave it unable to move at all for the rest of the game, which
        // is a joke the blurb does not make. Flagged for Jeremy rather than
        // decided quietly: see the queue.
        slowed < 0
        ? Math.max(1, full)
        : full;
    // Section 155: and a Guardian stands still on the turns between. Jeremy's
    // ruling of 2026-10-29 -- "-1 movement" could not be a number, because an
    // orc has one and the Guardian would never move again. One tile every two
    // turns is a cost it can still play around.
    if (!movesThisTurn(state, unit)) unit.moves = 0;
    // And whoever it was standing in front of, it is not any more: covering
    // buys exactly the one turn it cost. Cleared before the order is given
    // again, so a Guardian that covers every turn simply does.
    delete unit.covering;
    if (unit.order === 'skip') unit.order = 'none';
    // Section 155 slice 6: a new turn, and nobody has come for it yet.
    delete unit.foughtThisTurn;
    // Digging carries on at the top of the owner's turn, and a road is laid the
    // turn its last shift is done.
    if (unit.order === 'road') {
      if (advanceRoadWork(state, unit) === 'done') {
        log(state, `${unitType(unit.type).name} finishes a road.`, 'good', player.id, undefined, [
          unit.x,
          unit.y,
        ]);
      }
    } else if (unit.order === 'post') {
      if (advancePostWork(state, unit) === 'done') {
        log(
          state,
          `${unitType(unit.type).name} finishes a garrison post.`,
          'good',
          player.id,
          undefined,
          [unit.x, unit.y],
        );
      }
    } else if (unit.order === 'caravan') {
      if (advanceCaravanWork(state, unit) === 'done') {
        log(
          state,
          `${unitType(unit.type).name} finishes a Caravan.`,
          'good',
          player.id,
          undefined,
          [unit.x, unit.y],
        );
      }
    } else if (unit.order === 'improve') {
      // Section 112: a ditch, a mine or a cleared field, the turn its last shift is done.
      const done = advanceImproveWork(state, unit);
      if (done.status === 'done') {
        log(state, `${unitType(unit.type).name} finishes ${done.what}.`, 'good', player.id, undefined, [
          unit.x,
          unit.y,
        ]);
      }
    } else if (unit.work !== undefined) {
      delete unit.work;
      delete unit.job;
    }
    // The axe was thrown, not destroyed. Given a moment, it is fetched back.
    //
    // Section 155, `axethrower-retriever`: *"chance to recover a thrown axe at
    // the start of next turn"*. Rolled before the countdown rather than
    // instead of it, so a Retriever that is unlucky still gets its axe back
    // the slow way and is never worse off than an ordinary thrower.
    if (unit.disarmed && retrievesAxe(unit) && withRng(state, (rng) => rng.chance(RETRIEVER.odds))) {
      delete unit.rearmIn;
      rearm(state, unit, 'spots its axe lying nearby and has it back at once');
    }
    if (unit.disarmed && unit.rearmIn !== undefined) {
      unit.rearmIn -= 1;
      if (unit.rearmIn <= 0) {
        delete unit.rearmIn;
        rearm(state, unit, 'wanders over and picks its axe back up');
      }
    }
  }
}

/**
 * Count down every condition on this player's units, and bury whatever the
 * counting killed.
 *
 * Runs before movement is handed out rather than after, so a unit that burns to
 * death does not get a turn first, and before healing, so a unit put out this
 * turn can still recover from it.
 *
 * Iterated over a copy: a unit that dies here is removed from `state.units`.
 */
function tickUnitStatuses(state: GameState, playerId: number): void {
  for (const unit of [...state.units]) {
    if (unit.owner !== playerId) continue;
    if (tickStatuses(state, unit)) destroyUnit(state, unit, 'is consumed');
  }
}

/**
 * Empire bookkeeping: cities, treasury, research.
 *
 * Trade is split into gold and beakers per city rather than once for the whole
 * empire, because a treasury or a library only enriches the city it stands in.
 */
function runEconomy(state: GameState, player: Player): void {
  let goldIncome = 0;
  let beakerIncome = 0;
  let upkeep = 0;

  for (const city of playerCities(state, player.id)) {
    // Section 124: a city told to calm itself does so while it riots, and goes
    // back to what it was doing when the riot ends. Read off the disorder flag
    // set by last turn's `processCity`, which is exactly what a player looking
    // at the panel would be reacting to.
    if (city.autoCalm && state.players[city.owner].controller === 'human') {
      if (city.disorder && city.producing.kind !== 'calm') {
        city.calmFrom = city.producing;
        city.producing = { kind: 'calm' };
        log(state, `${city.name} turns to calming itself.`, 'info', city.owner);
      } else if (!city.disorder && city.producing.kind === 'calm' && city.calmFrom) {
        city.producing = city.calmFrom;
        delete city.calmFrom;
        log(state, `${city.name} is quiet again, and back to work.`, 'good', city.owner);
      }
    }

    if (city.producing.kind === 'coin' && city.size > 0) {
      // A city left on Coin picks something up as soon as it can -- unless its
      // owner has said otherwise.
      //
      // The AI is exempt from the setting and always picks up, because it has
      // no interface to be asked through and `chooseProduction` can legitimately
      // return Coin. Leaving it out of this keeps its behaviour exactly what it
      // was before the setting existed, which is what the balance runs measured.
      const auto = autoBuildOf(city);
      const managed = state.players[city.owner].controller !== 'human';
      if (managed) {
        const suggestion = defaultProduction(state, city);
        if (suggestion.kind !== 'coin') city.producing = suggestion;
      } else if (auto === 'repeat') {
        const suggestion = nextProduction(state, city);
        if (suggestion.kind !== 'coin') city.producing = suggestion;
      } else if (auto === 'beakers') {
        // Section 124: the other thing a city with nothing to build can do
        // with itself. Coin was the only standing answer, and a game whose
        // endings are advances wants the other one on the same shelf.
        city.producing = { kind: 'beakers' };
      }
    }
    const events = processCity(state, city);
    const income = cityIncome(state, city, player);
    goldIncome += income.gold;
    beakerIncome += income.beakers;
    // **Study, which was being thrown away.** `processCity` empties the shield
    // box for a standing choice and hands back what it was worth; Coin adds
    // itself to the treasury on the spot, and this did not. So a city set to
    // Study spent its production every turn and the beakers went nowhere --
    // reported from a game where two Hives sat on Study from turn two and the
    // player had **nought** at turn ten while both empires had finished an
    // advance.
    //
    // The field was declared, typed and commented ("Production turned straight
    // into research this turn") and simply never read. Nothing failed; there
    // was nothing to fail.
    beakerIncome += events.beakers;
    upkeep += buildingUpkeep(state, city);

    if (events.grew) {
      log(state, `${city.name} grows to ${city.size}.`, 'growth', player.id, 'growth');
    }
    if (events.starved) log(state, `${city.name} is starving.`, 'bad', player.id);
    if (events.enteredDisorder) {
      log(state, `${city.name} has fallen into disorder.`, 'bad', player.id);
    }
    if (events.completed) {
      // A folly's own announcement carries the fanfare; the chime would only talk over it.
      log(state, `${city.name} completes ${events.completed}.`, 'good', player.id, events.folly ? undefined : 'built');
    }
    if (events.blocked) {
      log(
        state,
        events.tooSmall
          ? `${city.name} has nobody it can spare, and holds off sending anyone out.`
          : `${city.name} has nowhere to put what it just built.`,
        'bad',
        player.id,
      );
    }
  }

  // Section 106: a road between two cities that both have something to sell pays
  // for the digging. Through `updateTradeLinks` rather than `tradeGold`, because
  // a route that opens or closes has to be said out loud -- gold that simply
  // starts arriving is a rule nobody can see.
  goldIncome += updateTradeLinks(state, player);

  player.gold += goldIncome - upkeep;
  addBeakers(state, player, beakerIncome);

  // Bankruptcy sells something off rather than going negative forever -- the
  // newest thing first, but never a work towards an ending. Those are not for
  // sale in either direction (section 110): selling the newest building sold a
  // Mysterious Object two turns into its count, and left the count running on
  // nothing, so the game could never end the way it said it would.
  while (player.gold < 0) {
    const victim = playerCities(state, player.id).find((c) =>
      c.buildings.some((b) => !isEndingPiece(BUILDINGS[b]) && !isFolly(BUILDINGS[b])),
    );
    if (!victim) {
      player.gold = 0;
      break;
    }
    const sold = [...victim.buildings].reverse().find((b) => !isEndingPiece(BUILDINGS[b]) && !isFolly(BUILDINGS[b]))!;
    victim.buildings = victim.buildings.filter((b) => b !== sold);
    player.gold += Math.floor(BUILDINGS[sold].cost / 2);
    log(state, `${victim.name} sells its ${BUILDINGS[sold].name} to cover the books.`, 'bad', player.id);
  }
}

/**
 * What the history books count.
 *
 * Deliberately measures what a civilisation *built*, not how much ground it
 * claimed. An earlier version paid a flat 10 points per city on top of
 * population, which meant planting a settlement and never developing it was
 * worth 13 points for the act of planting it. Since most games run to the turn
 * limit and are decided here, that quietly made "found cities everywhere and
 * ignore them" the winning strategy, and the sprawlier AI won 78% of games
 * while being behind on both research and army size.
 *
 * So there is no per-city term at all now. Cities still count, through the
 * citizens living in them and the things built there — which is the same
 * reward, paid for the parts that took effort.
 */
export const SCORE_WEIGHTS = {
  /** Citizens fed and housed. The main measure of a civilisation's size. */
  population: 4,
  /** The whole point of the game, so it had better be worth something. */
  advance: 6,
  /** Standing structures: what a city has actually invested in. */
  building: 4,
} as const;

export interface ScoreBreakdown {
  population: number;
  advances: number;
  buildings: number;
  total: number;
}

export function scoreBreakdown(state: GameState, playerId: number): ScoreBreakdown {
  const cities = playerCities(state, playerId);
  const population = cities.reduce((sum, c) => sum + c.size, 0);
  const buildings = cities.reduce((sum, c) => sum + c.buildings.length, 0);
  const advances = state.players[playerId].techs.length;

  const parts = {
    population: population * SCORE_WEIGHTS.population,
    advances: advances * SCORE_WEIGHTS.advance,
    buildings: buildings * SCORE_WEIGHTS.building,
  };
  return { ...parts, total: parts.population + parts.advances + parts.buildings };
}

export function playerScore(state: GameState, playerId: number): number {
  return scoreBreakdown(state, playerId).total;
}

/**
 * Section 67: how good a game has to be going before the capital grows.
 *
 * Counted in score, which is the number the game already uses for "how well is
 * this going" -- population, advances and buildings together -- so this cannot
 * be farmed by any one of them. A step of thirty-five puts a dozen pieces in a
 * strong game and the full fifteen only in an excellent one, which is the point:
 * a finished palace should mean something happened.
 */
export const PRIDE = { step: 35 };

/**
 * Whether the council owes this empire a piece of its capital.
 *
 * Two conditions and they are different in kind. **Earned**: the score has
 * passed another milestone since the last piece was taken. **Deserved**: the
 * empire is content and fed right now, because a capital growing a garden while
 * a town riots is a different game's joke. An empire that earns a piece while
 * rioting has not lost it -- the milestone is counted against what has been
 * taken, so it is waiting whenever the riots stop.
 */
export function prideDue(state: GameState, playerId: number): boolean {
  const player = state.players[playerId];
  if (!player || player.barbarian) return false;
  // One a turn, whatever the score did. See `Player.prideTurn`.
  if (player.prideTurn === state.turn) return false;
  if (prideOffer(player).length === 0) return false;
  if (!civicPride(state, playerId)) return false;
  return Math.floor(playerScore(state, playerId) / PRIDE.step) > (player.prideTaken ?? 0);
}

/**
 * Turns a side may hold no city before that counts as losing the game.
 *
 * Counted from **when that side started**, not from the calendar. It used to be
 * a calendar turn, which was the same thing while everybody started on turn one
 * -- and was not, the moment section 125's third side began arriving around
 * turn ninety with a Grub and nowhere to put it. They were eliminated on the
 * first check after emerging, every seed, having never founded anything.
 */
export const CAPITULATION_TURN = 15;

/**
 * Winning by being obviously in front, rather than by wiping anybody out.
 *
 * The game had exactly two endings: total elimination, and the clock. Section
 * 4i measured that the first never happens -- the fewest cities either side
 * ever holds averages 3.4 and 4.1, so nobody comes close to losing -- and every
 * attempt since to make the war more decisive has either done nothing or made
 * the sides more equal and therefore less decisive. Thirty-three games in
 * thirty-six were being settled on points.
 *
 * So this converts "effectively decided" into "decided". It asks for a share
 * held *without interruption*, because 4i also measured that late-game swings
 * of three hundred points are routine -- a threshold met for one turn would
 * fire on noise.
 */
/**
 * Is this game finished?
 *
 * Not the same question as "is there a winner", which is why this exists. A
 * drawn game has no winner and is over, and `winner === null` was read as
 * "still playing" in a dozen places before a draw was possible.
 *
 * The `winner` clause carries saves from before draws existed, where a finished
 * game recorded its winner and nothing about how.
 */
export function isOver(state: GameState): boolean {
  return state.winner !== null || state.victory !== undefined;
}

/**
 * Carry on after winning, the way every other game of this shape offers.
 *
 * The result is cleared rather than remembered, because a game with a winner
 * in it is a game `isOver` stops dead -- the turn pipeline, the end-turn
 * button and the questions at the end of a turn all check it. What is kept is
 * `playingOn`, which stops anybody winning a second time.
 *
 * Deliberately one-way. There is no route back to the ending, and the score
 * screen is gone for good: it described a game that has now continued past it,
 * and showing it again later would be showing a result that is no longer true.
 */
export function continuePlaying(state: GameState): void {
  if (!isOver(state)) return;
  state.playingOn = true;
  state.winner = null;
  delete state.victory;
  log(
    state,
    'The matter was settled and you have decided to keep going anyway. ' +
      'Nobody will stop you, and nobody will declare it again.',
    'info',
  );
}

export const DOMINANCE = {
  /**
   * Share of every city on the map.
   *
   * Three quarters, not the three fifths this started at. Section 23 set the
   * lower figure when conquest ended three games in thirty-six and something
   * had to end the other thirty-three. That is no longer the game: since the AI
   * learned to march, conquest ends thirty-five of fifty-four on its own, and
   * turning dominance off entirely costs exactly one game of decisiveness --
   * 53/54 becomes 52/54, because the games it was ending were about to be won
   * outright anyway.
   *
   * So it stops being a routine ending and becomes a backstop. Measured across
   * 108 games, three fifths against three quarters against off:
   *
   *   share 0.6   54-54, 117 turns, a third of games end this way
   *   share 0.75  56-52, 125 turns, one game in six
   *   off         56-52, 126 turns
   *
   * Three quarters matches *off* on pace and on balance while still catching a
   * game that stalls, which is the only part of section 23 that still earns its
   * place. The two games it hands back to the Horde are section 23's own
   * warning coming true: a mechanic denominated in X favours whoever is better
   * at X, and section 20 measured that the Kingdom holds cities better.
   */
  /**
   * Section 225 re-derived this, because the reasoning above had gone stale.
   *
   * It argued for three quarters on the ground that conquest ends the game on
   * its own -- "thirty-five of fifty-four" -- so dominance only had to catch a
   * stall. Section 110 shipped the Portal and the Object three weeks after that
   * was written, the Hive's ending followed, and conquest now ends **1.2%** of
   * decided games. The premise is gone.
   *
   * The number survived it. The same three arms, 324 games, five seats now
   * rather than two:
   *
   *   share 0.6   99 of 108 games end this way, 164 turns, Kingdom 64 wins
   *   share 0.75  21 of 108, 251 turns, Kingdom 34
   *   off         --          261 turns, Kingdom 27
   *
   * Three fifths is no longer a looser threshold, it is *the* ending: it takes
   * 92% of games, ninety turns early, and hands the Kingdom nearly twice the
   * wins (p < 0.0001) while halving the Hive's (p = 0.011). A mechanic
   * denominated in cities held goes to whoever holds cities best, which is
   * section 23's own warning, and at five seats the margin it warned about is
   * no longer two games.
   *
   * Three quarters still matches *off* on balance -- the Kingdom's 34 against
   * 27 is p = 0.36, and no other seat moves -- while finishing about ten turns
   * sooner and leaving three games a set fewer at the turn limit. So it is
   * still a backstop and still worth its place; only the sentence explaining
   * why it is needed had to change. It is not catching stalled conquests any
   * more, it is catching games where nobody's ending matures.
   *
   * One thing turning it off reveals: conquest goes 0 to 4 of 216. Dominance
   * was pre-empting the last few eliminations. Four games is not a finding
   * (p = 0.12) and it is noted so the next person does not re-find it.
   */
  share: 0.75,
  /**
   * Whether holding most of the world ends the game at all.
   *
   * The *off* column of the table above, as a lever rather than as a number to
   * push past 1. Ships on, because off is not the game.
   */
  enabled: true,
  /** Consecutive turns it must be held. */
  turns: 10,

  /**
   * Below this many cities in total, the share means nothing.
   *
   * Six was the first guess and was far too low: a side that founded four
   * cities while the other founded two won outright, having never met them.
   * The threshold has to describe a settled map rather than an early lead.
   */
  minCities: 12,
  /**
   * And not before this turn, whatever the share.
   *
   * A dominance win should mean the other side was beaten, not that they were
   * slower to settle. Winning the opening is not winning.
   */
  notBefore: 120,
};

/**
 * The share of the world one side has to hold, given how many are in the game.
 *
 * Three quarters was measured with two contenders, where it means "twice as
 * much as the only other side". With three it would mean three times as much as
 * both of them put together, which is not a backstop, it is an ending that
 * never fires -- and a game that cannot end on dominance decides on points
 * instead, which section 23 spent a whole section trying to avoid.
 *
 * So the figure is held against the *rest of the field* rather than against the
 * map: whatever `DOMINANCE.share` means when there is one rival, it means the
 * same thing when there are two. At two contenders this returns 0.75 exactly,
 * which is what every number in this file was measured at.
 */
export function dominanceShare(seats: number): number {
  const rivals = Math.max(1, seats - 1);
  // `share` against one rival is a ratio: 0.75 is three times as much as they
  // have. Hold that ratio against *each* rival and the share of the whole map
  // falls as the field grows -- 0.75 at two, 0.60 at three, 0.50 at four.
  const perRival = DOMINANCE.share / (1 - DOMINANCE.share);
  return perRival / (perRival + rivals);
}

function checkDominance(state: GameState): void {
  if (isOver(state) || !DOMINANCE.enabled) return;
  const total = state.cities.length;
  const need = dominanceShare(contenders(state).filter((p) => p.alive).length);
  for (const p of contenders(state)) {
    if (!p.alive) {
      delete p.dominantSince;
      continue;
    }
    const share = total > 0 ? playerCities(state, p.id).length / total : 0;
    if (
      state.turn < DOMINANCE.notBefore ||
      total < DOMINANCE.minCities ||
      share < need
    ) {
      // Slipped, so the run starts again from nothing rather than resuming.
      delete p.dominantSince;
      continue;
    }
    if (p.dominantSince === undefined) {
      p.dominantSince = state.turn;
      // Say so, to everybody, the moment the clock starts.
      //
      // Reported as a bug: a game ended on turn 137 and the losing player had
      // spent the previous ten turns one tick from losing without being told
      // once. The condition was met fairly -- three quarters of the world, held
      // -- but a countdown nobody can see is indistinguishable from the game
      // stopping for no reason, which is exactly how it was described.
      for (const other of contenders(state)) {
        log(
          state,
          other.id === p.id
            ? `You hold most of the world. Hold it for ${DOMINANCE.turns} turns and that is that.`
            : `${p.name} holds most of the world. Take some of it back within ` +
              `${DOMINANCE.turns} turns or the argument is over.`,
          other.id === p.id ? 'good' : 'bad',
          other.id,
        );
      }
      continue;
    }
    if (state.turn - p.dominantSince >= DOMINANCE.turns) {
      state.winner = p.id;
      state.victory = 'dominance';
      log(
        state,
        `${p.name} has held most of the world for ${DOMINANCE.turns} turns together. ` +
          'The rest is shouting.',
        'good',
      );
      return;
    }
  }
}

function checkElimination(state: GameState): void {
  for (const p of contenders(state)) {
    if (!p.alive) continue;
    const cities = playerCities(state, p.id).length;
    const units = playerUnits(state, p.id).length;
    const sinceTheyStarted = state.turn - (p.joinedAt ?? 1);
    if (cities > 0 || (units > 0 && sinceTheyStarted < CAPITULATION_TURN)) continue;

    // A power with no cities left is finished, whatever is still wandering
    // around out there. Without this, games never end: a few stray units keep
    // a dead empire technically alive forever.
    p.alive = false;
    for (let i = state.units.length - 1; i >= 0; i--) {
      if (state.units[i].owner === p.id) state.units.splice(i, 1);
      tilesChanged();
    }
    log(state, `${p.name} has no cities left. What remains of them disperses.`, 'bad');
  }

  // Everything below here decides a winner, and a game being played on has
  // already had one and declined to stop. Elimination above still runs: units
  // disperse and players die, because that is the board and not the verdict.
  if (state.playingOn) return;

  // Contenders only. A raiding band holds a player slot so that units can be
  // owned by index, and it must never be mistaken for a side that can win or be
  // eliminated -- section 69's whole warning.
  const survivors = contenders(state).filter((p) => p.alive);
  if (survivors.length === 1 && !isOver(state)) {
    state.winner = survivors[0].id;
    state.victory = 'conquest';
    log(state, `${survivors[0].name} stands alone. That is the whole of it.`, 'good');
    return;
  }

  checkDominance(state);
  // Section 110's two built endings, under the same guard as the rest.
  checkEndings(state);
  checkFollies(state);

  // Nobody has managed it by the deadline: whoever built most, wins.
  if (!isOver(state) && state.turn > state.settings.maxTurns) {
    const ranked = [...survivors].sort(
      (a, b) => playerScore(state, b.id) - playerScore(state, a.id),
    );
    if (ranked.length > 0) {
      // Level on points is a draw, and says so. Sorting is stable, so taking
      // the first of a tie handed the game to whoever came first in player
      // order -- the Horde, every time -- and then announced they were "ahead
      // on points", which was the one line in the game that could be false.
      const tied =
        ranked.length > 1 &&
        playerScore(state, ranked[0].id) === playerScore(state, ranked[1].id);
      if (tied) {
        state.victory = 'draw';
        log(
          state,
          `Turn ${state.settings.maxTurns} passes and the totals agree exactly. ` +
            'Nobody has won, which everyone finds even less satisfying.',
          'info',
        );
        return;
      }
      state.winner = ranked[0].id;
      state.victory = 'points';
      log(
        state,
        `Turn ${state.settings.maxTurns} passes. ${ranked[0].name} is declared ahead on points, which nobody finds satisfying.`,
        'good',
      );
    }
  }
}

/**
 * Turns left before the deadline decides it on points.
 *
 * Announced at these marks, once each, to everybody. Thirty because that is
 * roughly enough time to still swing a points result -- another city, a couple
 * of advances -- and ten because by then it is about what you can finish rather
 * than what you can start.
 *
 * Said the way the dominance clock is said, and for the same reason: a game
 * that ends at the deadline with no warning reads as the game stopping for no
 * reason. That was reported once already.
 */
export const CLOCK_WARNINGS = [30, 10] as const;

/** How many turns are left before the deadline. */
export function turnsLeft(state: GameState): number {
  return state.settings.maxTurns - state.turn;
}

/**
 * What the empire earns toward its current study each turn.
 *
 * Here rather than counted at each screen. The advisors were already summing
 * this inline, and a second copy on the advances screen is the shape of mistake
 * `cityIncome` was extracted to prevent: two formulas with two percentage
 * bonuses in them, agreeing right up until somebody changes one.
 *
 * It lives beside `turnsLeft` rather than in `research.ts` because a sum over
 * cities needs `cityIncome`, and `city.ts` already reads the trade split out of
 * `research.ts`. Putting it there would close a loop between the two.
 */
export function beakersPerTurn(state: GameState, playerId: number): number {
  const player = state.players[playerId];
  return playerCities(state, playerId).reduce(
    (n, city) => n + cityIncome(state, city, player).beakers,
    0,
  );
}

/**
 * Turns until the current study finishes, or null when it will not.
 *
 * Null rather than a big number, because an empire earning nothing is a
 * different sentence rather than a longer wait -- every city in disorder
 * produces no trade at all, and "never at this rate" is the thing worth
 * saying.
 *
 * Rounded **up**, and a study already paid for reads as zero: telling somebody
 * "1" when they mean "it lands this turn" is the sort of small lie an interface
 * should not tell.
 */
export function turnsToLearn(state: GameState, playerId: number): number | null {
  const player = state.players[playerId];
  if (!player.researching) return null;
  const def = TECHS_BY_ID[player.researching];
  if (!def) return null;
  const left = techCost(player, def) - player.beakers;
  if (left <= 0) return 0;
  const rate = beakersPerTurn(state, playerId);
  return rate > 0 ? Math.ceil(left / rate) : null;
}

function warnAboutTheClock(state: GameState): void {
  if (isOver(state)) return;
  const left = turnsLeft(state);
  // Exactly on the mark, so it is said once and needs nothing remembered.
  if (!CLOCK_WARNINGS.includes(left as (typeof CLOCK_WARNINGS)[number])) return;
  const ranked = contenders(state)
    .filter((p) => p.alive)
    .sort((a, b) => playerScore(state, b.id) - playerScore(state, a.id));
  const leader = ranked[0];
  const level = ranked.length > 1 && playerScore(state, ranked[0].id) === playerScore(state, ranked[1].id);
  for (const p of contenders(state)) {
    if (!p.alive) continue;
    const standing = level
      ? 'and the totals are level'
      : leader.id === p.id
        ? 'and you are ahead on points'
        : `and ${leader.name} is ahead on points`;
    log(
      state,
      `${left} turns to the deadline, ${standing}. ` +
        (left > 10
          ? 'Long enough to change that, if it is going to be changed.'
          : 'Long enough to finish something, not to start one.'),
      'info',
      p.id,
    );
  }
}

export function beginPlayerTurn(state: GameState, playerId: number): void {
  // Section 155: whatever a Grave Knight pulled up is a turn older, and a
  // Soul-Bound Knight pays for the ones still standing. Before anything moves,
  // so a skeleton that crumbles this turn never gets to act in it.
  payForTheRisen(state, playerId);
  // Section 155 slice 6: and whoever tends the wounded does so before anybody
  // marches, so a point of health arrives in time to be spent.
  tendTheWounded(state, playerId);
  const player = state.players[playerId];
  if (!player.alive) return;

  // Section 136 slice 6: anybody who was bought some weeks ago turns round
  // now. **Before anything else this side does**, so a unit that has changed
  // hands is not first asked to fight for the side that no longer owns it.
  collectDebts(state, playerId);

  // A raiding band has no economy, no research and nothing to heal for; it
  // gets its movement back and a wave now and then, and that is all it is.
  if (player.barbarian) {
    refreshUnits(state, player);
    spawnWave(state);
    // Section 123: whatever has been woken and not finished gets its Keeper on
    // the wilds' own turn, which is when everything else of theirs happens.
    tickRuins(state);
    // Section 123: and the ones nobody has troubled for a while lie down again.
    sleepRuins(state);
    runRaiders(state, playerId);
    return;
  }

  tickUnitStatuses(state, playerId);
  // Section 138: anybody of ours who was trodden on slips out of sight again.
  //
  // **Before this side moves**, which is the whole of what the mark is worth:
  // whoever walked into one had the rest of their turn, and everybody else's
  // turn in between, to do something about it. Now the agent gets to move, and
  // is a secret once more.
  for (const u of state.units) {
    if (u.owner === playerId && u.spottedBy !== undefined && goesUnseen(u)) {
      UNSEEN_TRACE.walkedAway++;
    }
  }
  forgetSpotted(state, playerId);
  // And the towns have a look around. Early, before this side moves anything,
  // so an agent found at a gate can be dealt with on the turn it was found
  // rather than after everything has already marched past it.
  noticeStrangers(state, playerId);
  // Section 125: "already waiting" is true for exactly one turn. Cleared at the
  // start of its own turn rather than after it swings, because a Burrower that
  // comes up and does not attack has still given away where it is.
  clearAmbush(state, playerId);
  // Section 125: and the Hive finds out whether it still has a Queen. Before
  // the economy runs, so a seat that lost her this turn makes nothing this
  // turn rather than one turn late.
  tickSuccession(state, playerId);
  // Section 121: and then anybody who woke up next to an Ogre Clan Brute is
  // marked afresh. After the tick, so the mark is the one this turn uses.
  intimidateNeighbours(state, playerId);
  // Section 123: a ruin held overnight with nothing left standing over it is a
  // ruin that has been cleared, and hands over what was in it. Before the
  // units get their movement back, so holding it is what earns it rather than
  // walking in and out again.
  claimRuins(state, playerId);
  // Section 152: and whatever of theirs came apart has a go at gathering
  // again. Before `refreshUnits`, so a spirit that stood up this morning has
  // its movement this morning rather than next turn -- it was the *fight* it
  // missed, not the week.
  reformScattered(state, playerId);
  refreshUnits(state, player);
  // Passengers get their legs back too, so they can step ashore this turn.
  refreshCargo(state, playerId);
  healUnits(state, playerId);
  wakeTheMended(state, playerId);
  runEconomy(state, player);
  resumeGotoOrders(state, playerId);
  // After the digging above has advanced, so a worker that finished a stretch
  // this morning walks on to the next one the same turn.
  resumeRoadOrders(state, playerId);
  // Section 112: ditches dug along the way, then workers left to find their own.
  resumeIrrigateOrders(state, playerId);
  resumeAutoWork(state, playerId);
  // Section 15: explorers walk on, and halt at the first new thing they see.
  resumeExplore(state, playerId);
  recomputeVisibility(state, playerId);
  // After visibility and not before: a sighting is a fact about what this
  // player can see this turn, so it has to be asked of the map as it now is.
  reportSightings(state, playerId);
  // Section 135 slice 3: and anybody we can see who we have never seen before
  // has now been met. Beside the sighting report and for the same reason -- it
  // is a question about the map as it now is -- and it catches the meetings
  // that no move caused: a side that emerged in the night, a town founded
  // within sight of somebody, a unit built in a border city.
  checkContacts(state, playerId);
  checkElimination(state);
}

/** Hand control to the next living player, advancing the calendar on wrap. */
export function endPlayerTurn(state: GameState): void {
  if (isOver(state)) return;
  checkElimination(state);

  for (let step = 0; step < state.players.length; step++) {
    state.activePlayer++;
    if (state.activePlayer >= state.players.length) {
      // The turn is over for everybody: keep it for the replay, before the
      // calendar moves on.
      recordTurn(state, (id) => playerScore(state, id));
      state.activePlayer = 0;
      state.turn++;
      // Section 116: a peace that has run its term lapses as the calendar turns.
      lapsePeace(state);
      // Section 135: and a grudge nobody is feeding creeps back toward
      // nothing. Here with the calendar, so it is once a turn rather than once
      // per side.
      forgetSlowly(state);
      // Section 125: and the third side comes up, if this is its turn. Here
      // rather than inside anybody's turn, because it appends to
      // `state.players` and the loop above walks that array by index -- adding
      // a seat mid-walk would have skipped somebody's turn or run it twice.
      // Section 139: whoever is next in the queue, if the calendar has
      // reached them. Was `maybeEmerge`, which only ever meant the Hive.
      maybeArrive(state);
      // Here, not in `beginPlayerTurn`: that runs once per player, so the
      // dominance countdown said itself six times a turn until it was moved.
      // The calendar advances exactly here and nowhere else.
      warnAboutTheClock(state);
    }
    if (state.players[state.activePlayer].alive) break;
  }

  beginPlayerTurn(state, state.activePlayer);
}

/**
 * Whether this unit still has a decision owed, which is not the same as having
 * a move left.
 *
 * `idleUnits` asks for `moves > 0`, because it answers "is there anything left
 * to *move*". Fortify, Sentry and Skip all still apply to a unit that has spent
 * its last point -- so a freshly built unit walked into the city whose garrison
 * you just walked out still wants an answer, and the interface used to drop it
 * the instant it arrived. Reported from a real game at turn 44.
 */
export function awaitingDecision(
  state: GameState,
  playerId: number,
  unit: Unit | null | undefined,
): boolean {
  if (!unit) return false;
  if (!state.units.includes(unit) || unit.owner !== playerId) return false;
  return (
    unit.order === 'none' &&
    !unit.goto &&
    !unit.roadTo &&
    // A worker on Irrigate To or Auto work has its orders, even on a turn it waits.
    !unit.irrigateTo &&
    !unit.autoWork &&
    !unit.exploring
  );
}

/**
 * Units that still have moves and no standing order — the "anything left?" check.
 *
 * Defined as `awaitingDecision` plus a movement point, and **deliberately not
 * written out a second time**: the first version of this pair listed the five
 * standing orders here and checked only `order` over there, so a unit marching
 * under a `goto` was idle to one and undecided to the other. It kept the
 * selection on a unit that had just been sent somewhere, and the player had to
 * press Next for a turn that was already finished. Reported from a real game.
 */
export function idleUnits(state: GameState, playerId: number) {
  return state.units.filter((u) => u.moves > 0 && awaitingDecision(state, playerId, u));
}
