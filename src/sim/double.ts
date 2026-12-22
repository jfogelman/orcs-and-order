/**
 * Section 211: the double agent, which is the last rung of 136's ladder.
 *
 * **The feed, not the defection.** Their agent stays theirs. It moves under
 * their orders, costs them its upkeep and shows in their roster exactly as
 * before -- that is the whole point of a double, and it is why the convert was
 * not built: an agent that changes colour is gone from somebody's panel and
 * they will notice on the next redraw. What changes is one thing. Every town
 * it reads is filed twice, once for its owner and once for the side that
 * bought it, in `remember()`.
 *
 * ## Why this rung is not another 210
 *
 * 210 measured a side knowing a tenth more of the map and winning no more
 * games, so a rung whose payoff is *reports* has to answer for that. The
 * answer is that a double's reports are not more of the same:
 *
 * - **They come from home ground.** Their agent stands behind their lines, in
 *   the towns 198's filter says ours will never walk to. Every null in this
 *   arc -- 198, 199, 208, 209, 210 -- priced something about where *our* agent
 *   goes. This is the only espionage effect in the game that does not depend
 *   on ours going anywhere.
 * - **It is paid once.** Every other rung costs the turn it is used on. This
 *   one costs a turn and a purse once, and then reports for as long as the
 *   agent lives.
 * - **It outlives the buyer.** 204 measured being seen through as lethal,
 *   promptly, at the finder's hands. A double does not die when ours does.
 *
 * That case is written here rather than discovered afterwards, so it can be
 * tested. If a measurement says reports from home ground are worth no more
 * than reports from anywhere else, this comment is what was wrong.
 *
 * ## Two prices, which no other rung has
 *
 * Jeremy's ruling: **gold to make the offer, and the 4.5 exposure only if it
 * is refused.** Turning a soldier is the nearest precedent and it is priced in
 * gold alone, off the ladder, because a refusal names you for certain. The
 * double is both because it is both things at once -- an offer to a
 * professional, and the one rung performed in front of somebody whose trade is
 * noticing. A refusal names you; a success does not.
 */
import type { GameState, Unit } from '../model/types';
import { headcount, unitType } from '../model/units';
import { adjustStanding } from './diplomacy';
import { isDisguised, uncover } from './disguise';
import { log, withRng } from './gamestate';
import { hiddenFrom } from './unseen';
import { hasFlag } from './rules';
import { SPY, SPY_ACTIONS, bareExposure } from './spying';

export const DOUBLE = {
  /** The switch, for sweeps. */
  enabled: true,
  /**
   * What a double costs, per shield the agent cost to build.
   *
   * **Dearer than turning a soldier** (2.5), because of what the three bullets
   * at the top of this file claim: a soldier bought is one unit, once, and a
   * double is a stream of reports for the rest of its life. If that claim is
   * wrong, this number is the first thing to move.
   */
  perShield: 4,
  /** Added per rank of the target: a decorated agent knows what it is worth. */
  perRank: 0.4,
  /**
   * What the asking price buys. The same shape as `TURNING`, deliberately:
   * this is a second bribe and a player who has learned one should not have to
   * learn the other.
   */
  atAsking: 0.55,
  best: 0.85,
  worst: 0.05,
  /** Added to the odds per rank of the agent making the offer. */
  perAgentRank: 0.05,
};

export const DOUBLE_TRACE = {
  /** Offers made. */
  offers: 0,
  /** Offers taken. */
  taken: 0,
  /** Offers refused -- and every one of these names the buyer. */
  refused: 0,
  /**
   * Section 211: side-half-turns on which a side *could* have made the offer.
   *
   * **Availability, not uptake, and it is nobody's rate but the board's.** The
   * rung is player-only in its first slice, so no probe can measure how often
   * it is used -- there is no player in a probe. What a probe can count is how
   * often the board arranges the situation at all: an agent of ours standing
   * beside an enemy agent we have already seen through. A player who searches
   * deliberately will beat an AI that searches incidentally, so this is a
   * floor under the player's chances and must never be quoted as the player's
   * rate.
   *
   * It exists because 203 shipped a lever whose reach was one agent in twenty
   * and measured as nothing for that reason alone.
   */
  couldHave: 0,
  /**
   * Side-half-turns that could have had one: the denominator.
   *
   * A side with no agent, or without the advance, is not a side that declined
   * the offer -- it is a side the question was never put to. Counting those in
   * would be 196's mistake, a share of the wrong denominator.
   */
  couldHaveOf: 0,
};

/**
 * Section 211: the pairings seen, so an episode can be told from a standoff.
 *
 * **`couldHave` counts half-turns and that is the wrong unit.** Two agents
 * standing beside each other for forty half-turns score forty, so the first
 * measurement could not say whether ~40 a game was forty chances or one
 * encounter that lasted -- and that is the distinction that decides whether a
 * player ever meets the rung, because a player needs it to happen in *their*
 * game once.
 *
 * Keyed `buyer|spy|target`, so the same two agents meeting again after walking
 * apart is **not** a new episode. That is the conservative choice: it reports
 * fewer episodes than a looser key would, and the risk being guarded against
 * is a number that flatters the rung.
 */
export const DOUBLE_EPISODES: Record<string, number> = {};

/** Keyed `buyer`, for side-games with at least one offer. */
export const DOUBLE_SIDES: Record<string, number> = {};

export function resetDoubleEpisodes(): void {
  for (const k of Object.keys(DOUBLE_EPISODES)) delete DOUBLE_EPISODES[k];
  for (const k of Object.keys(DOUBLE_SIDES)) delete DOUBLE_SIDES[k];
}

/**
 * Record every offer standing for this side right now, as episodes.
 *
 * Called where `doublesAvailable` is, and deliberately a second pass rather
 * than a flag on that function: one returns a count for a rate, the other
 * builds a set for a share, and a function that did both would be read as
 * doing whichever the caller remembered.
 */
export function noteDoubleEpisodes(state: GameState, playerId: number): void {
  let any = false;
  for (const spy of state.units) {
    if (spy.owner !== playerId || !unitType(spy.type).spy) continue;
    const had = spy.moves;
    spy.moves = Math.max(spy.moves, 1);
    for (const other of state.units) {
      if (!canDouble(state, spy, other).ok) continue;
      any = true;
      const key = `${playerId}|${spy.id}|${other.id}`;
      DOUBLE_EPISODES[key] = (DOUBLE_EPISODES[key] ?? 0) + 1;
    }
    spy.moves = had;
  }
  if (any) DOUBLE_SIDES[`${playerId}`] = (DOUBLE_SIDES[`${playerId}`] ?? 0) + 1;
}

/** Distinct pairings that stood at least once this game. */
export function episodeCount(): number {
  return Object.keys(DOUBLE_EPISODES).length;
}

/** Sides that saw at least one offer this game. */
export function sidesOffered(): number {
  return Object.keys(DOUBLE_SIDES).length;
}

/**
 * The longest a single pairing stood, in half-turns.
 *
 * The number that says which reading of `couldHave` was right: near one, and
 * the half-turn count was mostly separate chances; large, and it was a standoff
 * counted over and over.
 */
export function longestEpisode(): number {
  let n = 0;
  for (const v of Object.values(DOUBLE_EPISODES)) if (v > n) n = v;
  return n;
}

// The count of reports a double actually filed for its buyer lives in
// `SPY_TRACE.doubleFed`, not here: it is incremented inside `readCity`, and
// `spying.ts` cannot import this module without making the cycle real.


export function resetDoubleTrace(): void {
  for (const k of Object.keys(DOUBLE_TRACE) as (keyof typeof DOUBLE_TRACE)[]) {
    DOUBLE_TRACE[k] = 0;
  }
}

/**
 * Whether this side can tell that unit is an agent at all.
 *
 * **Not simply `uncoveredBy`, and the first draft of this rung had it wrong.**
 * `uncover` refuses a unit that was never concealed -- correctly, since there
 * is nothing to see through -- so an agent walking about in its own colours
 * never appears in anybody's `uncoveredBy` list. Gating on that list alone
 * therefore excluded exactly the agents you can see perfectly well, which is
 * the same mistake `searchFrom` avoids with its `gatePlain` skip: it passes
 * over an undisguised agent because there is nothing to find, not because
 * nobody can see it.
 *
 * So there are three ways an agent is known: it is not disguised, it is not
 * hidden from us, or we have already seen through it.
 */
function knownForWhatItIs(target: Unit, viewerId: number): boolean {
  if (target.uncoveredBy?.includes(viewerId)) return true;
  return !isDisguised(target) && !hiddenFrom(target, viewerId);
}

/**
 * Whether this agent may make the offer to that one.
 *
 * The gate that matters is `uncoveredBy`: **you cannot buy what you cannot
 * see.** An agent still in disguise is, to us, a peasant or a pikeman, and
 * there is nothing to say to it. So the rung is downstream of `searchFrom`,
 * which is the only cheap way to see through one, and that is where its reach
 * is decided.
 */
export function canDouble(
  state: GameState,
  spy: Unit,
  target: Unit,
): { ok: boolean; reason?: string } {
  if (!DOUBLE.enabled || !SPY.enabled || !unitType(spy.type).spy) {
    return { ok: false, reason: 'Only a spy knows how to make that offer.' };
  }
  if (!hasFlag(state.players[spy.owner], 'turning')) {
    return { ok: false, reason: 'Nobody here has thought of simply asking.' };
  }
  if (!unitType(target.type).spy) {
    return { ok: false, reason: 'That one is a soldier. A soldier is bought differently.' };
  }
  if (target.owner === spy.owner) return { ok: false, reason: 'They are already ours.' };
  if (state.players[target.owner]?.barbarian) {
    return { ok: false, reason: 'A raiding band keeps no agents to buy.' };
  }
  if (!knownForWhatItIs(target, spy.owner)) {
    // The whole reach of the rung, in one predicate.
    return { ok: false, reason: 'We do not know that one for what it is.' };
  }
  if (target.doubledTo !== undefined) {
    return { ok: false, reason: 'That one is already reporting to somebody.' };
  }
  if (spy.moves <= 0) return { ok: false, reason: 'No movement left this turn.' };
  if (Math.max(Math.abs(spy.x - target.x), Math.abs(spy.y - target.y)) > SPY.reach) {
    return { ok: false, reason: 'Too far away to say anything to them.' };
  }
  return { ok: true };
}

/** What this agent is asking to report to us as well as to them. */
export function askingPrice(target: Unit): number {
  const type = unitType(target.type);
  const base = type.cost * headcount(target) * DOUBLE.perShield;
  return Math.max(1, Math.round(base * (1 + target.rank * DOUBLE.perRank)));
}

/** The chance an offer of this size is taken. */
export function doubleOdds(spy: Unit, target: Unit, gold: number): number {
  const share = gold / askingPrice(target);
  const odds = DOUBLE.atAsking * share + spy.rank * DOUBLE.perAgentRank;
  return Math.max(DOUBLE.worst, Math.min(DOUBLE.best, odds));
}

/** The chance a refused offer ends with our agent named. */
export function doubleExposure(unit: Unit): number {
  const act = SPY_ACTIONS.double;
  const floor = (act.risk - 1) * SPY.irreducible;
  return Math.max(floor, Math.min(0.95, bareExposure(unit) * act.risk * SPY.weather));
}

export type DoubleOutcome =
  | { kind: 'doubled'; gold: number }
  | { kind: 'refused'; gold: number; named: boolean };

/**
 * Make the offer.
 *
 * The gold is spent either way, as it is for turning: a bribe you get back
 * because somebody said no is a button to press every turn until it works.
 *
 * **A refusal rolls for exposure and a success does not.** That is Jeremy's
 * ruling and it is also the only ordering that makes the fiction work -- the
 * one person who would never report you is the one who just took your money.
 */
export function makeDouble(
  state: GameState,
  spy: Unit,
  target: Unit,
  gold: number,
): DoubleOutcome {
  if (!canDouble(state, spy, target).ok) return { kind: 'refused', gold: 0, named: false };
  const side = state.players[spy.owner];
  const paid = Math.min(gold, side?.gold ?? 0);
  DOUBLE_TRACE.offers++;
  spy.moves = 0;
  spy.order = 'none';
  if (side) side.gold -= paid;

  if (withRng(state, (rng) => rng.chance(doubleOdds(spy, target, paid)))) {
    target.doubledTo = spy.owner;
    DOUBLE_TRACE.taken++;
    log(
      state,
      `Their agent will go on doing exactly what it was doing, and tell us about it.`,
      'good',
      spy.owner,
      undefined,
      [target.x, target.y],
    );
    return { kind: 'doubled', gold: paid };
  }

  DOUBLE_TRACE.refused++;
  const named = withRng(state, (rng) => rng.chance(doubleExposure(spy)));
  if (named) {
    uncover(spy, target.owner);
    adjustStanding(state, spy.owner, target.owner, SPY.caught);
    const them = state.players[spy.owner]?.name ?? 'Somebody';
    log(
      state,
      `One of ours was approached by a stranger with an offer and a purse. They were ${them}'s.`,
      'bad',
      target.owner,
      undefined,
      [target.x, target.y],
    );
  }
  log(
    state,
    named
      ? 'The offer was refused, and they know whose agent made it.'
      : 'The offer was refused. Whoever they tell, they cannot say who asked.',
    'bad',
    spy.owner,
    undefined,
    [spy.x, spy.y],
  );
  return { kind: 'refused', gold: paid, named };
}

/**
 * Whether the board is presenting the offer to this side anywhere.
 *
 * Counted for the probe, and read as **availability** -- see `couldHave`.
 *
 * `ignoreMoves` exists because of *when* a probe looks. `canDouble` requires
 * movement left, which is right for an order and wrong for a sample: a probe
 * reads the board at one fixed moment of the turn, and if every unit has
 * already moved by then the count is zero for a reason that has nothing to do
 * with the rung. **A counter that reads zero for the wrong reason is worse
 * than no counter**, so the probe asks the question without that gate and the
 * report says which question it asked.
 */
export function doublesAvailable(state: GameState, playerId: number, ignoreMoves = false): number {
  let n = 0;
  for (const spy of state.units) {
    if (spy.owner !== playerId || !unitType(spy.type).spy) continue;
    if (!ignoreMoves && spy.moves <= 0) continue;
    const had = spy.moves;
    if (ignoreMoves) spy.moves = Math.max(spy.moves, 1);
    for (const other of state.units) {
      if (canDouble(state, spy, other).ok) n++;
    }
    spy.moves = had;
  }
  return n;
}

/**
 * Whether this side is one the question can even be put to.
 *
 * It needs an agent of its own to make the approach and the advance that pays
 * for it. Without both, a zero is an absence and not a refusal.
 */
export function couldBeOffered(state: GameState, playerId: number): boolean {
  if (!DOUBLE.enabled || !SPY.enabled) return false;
  if (!hasFlag(state.players[playerId], 'turning')) return false;
  return state.units.some((u) => u.owner === playerId && unitType(u.type).spy);
}
