import { talks } from '../model/factions';
import type { GameState } from '../model/types';
import { log } from './gamestate';

/**
 * Section 116: peace, tribute, and going back on it.
 *
 * With one other empire, a peace is an agreement to stop -- which is only a
 * decision because the game has endings that do not need a war. Peace is time
 * to build and favours whoever is ahead on works; war favours whoever is ahead
 * on army. It stops being a decision the moment breaking it is free, so it is
 * not: the side that breaks a peace has restless cities for a while, and the
 * other side remembers.
 *
 * **A peace stops the fighting and only the fighting.** Units still walk
 * through each other's land. Borders are not drawn in this game, and a rule
 * nobody can see is a rule nobody can plan around -- so while it holds, nobody
 * attacks anybody and no town changes hands, and that is all.
 *
 * **It runs a fixed term.** Two sides sitting still would otherwise turn every
 * game into a points win at the turn limit, which is the least satisfying
 * ending there is. A peace lapses unless it is renewed, and the renewing is the
 * decision.
 *
 * The raiders are never party to any of it. They refuse every conversation.
 */
export const PEACE = {
  /** The switch, for sweeps: off is the game before diplomacy existed. */
  enabled: true,
  /** Turns a peace runs before it lapses, unless renewed. */
  term: 20,
  /** Turns a peace must have held before the AI will think about breaking it. */
  settle: 6,
  /** Turns the breaker's cities are restless for, after going back on its word. */
  shameTurns: 5,
  /** How much less patient those cities are, in citizens, while they are. */
  shameContent: 1,
  /** Turns an AI waits after an offer of its own before making another. */
  offerCooldown: 12,
  /** Turns since the two empires last fought that still count as a war on. */
  warMemory: 15,
  /**
   * Turns a war has to have run before it counts as a long one.
   *
   * Jeremy, asked for a shape rather than a guess: *"Give our general 300 end
   * state, I'd put 20 as a little low, but let's say 25 is 'long'."* So a
   * twelfth of the game, and a war at this length is tiring whoever is in it
   * regardless of how it is going.
   */
  longWar: 25,
};

/**
 * What gold rides on a treaty. Section 180.
 *
 * **A share of the payer's purse, not a figure.** The figures this replaces --
 * 25 offered and 30 demanded, unchanged since section 135 -- were set when the
 * question was whether gold could move at the table at all. Section 154
 * measured the answer and it makes them absurd: sides end on 500 to 730
 * banked, so 25 gold was never a term in anybody's decision, and section 168
 * saw the same thing from the other end as peace terms moving 3 to 49 gold in
 * a whole game.
 *
 * The share is on the **payer's** treasury in both directions, which is the
 * shape of the one gold sink in this game that works: section 136 prices
 * turning a spy as `min(gold, buyer.gold)`, so it drains the rich more than
 * the poor, and it got there for reasons that had nothing to do with the
 * economy. This is that on purpose.
 */
export const TRIBUTE = {
  /**
   * The switch, for sweeps. Off is the flat 25 and 30 of sections 135 to 179,
   * exactly -- see `tributeOf`, which keeps the old path floorless so the off
   * arm is the old game rather than nearly it.
   */
  proportional: true,
  /** Share of its own purse a side offers, to buy a peace it badly wants. */
  offers: 0.2,
  /** Share of the other side's purse a stronger side demands for one. */
  demands: 0.25,
  /**
   * The most one treaty can carry, however deep the purse.
   *
   * `aiAccepts` adds `gold / DIPLOMACY_AI.goldScale` to wanting peace, and
   * `goldScale` is 100, so this is **1.2 points of wanting**. The strength
   * ratio -- the thing the whole decision was built around -- is clamped to
   * 1.5 for the reason `tiringCap` gives at length: a term that can exceed the
   * entire decision on its own is a bug wearing a number. This sits under that
   * clamp deliberately, so gold can outweigh a grudge and never outweigh the
   * balance of power.
   */
  cap: 120,
  /** Below this it is not worth writing into the terms at all. */
  floor: 10,
  /**
   * How lopsided the war has to be before gold is on the table at all, as
   * their strength over ours. Above the first, we are outmatched and offer;
   * below the second, we are ahead and demand; between them nobody pays.
   *
   * Unchanged from section 135, and levers only so a sweep can ask whether the
   * *band* is what keeps gold off the table -- section 154 suspected it, and
   * making the payment bigger does not make it more frequent.
   */
  offersWhenOutmatched: 1.3,
  demandsWhenAhead: 0.8,
  /** The flat figures, for the off arm only. */
  flatOffer: 25,
  flatDemand: 30,
};

/**
 * What a one-off tribute comes to, out of a treasury this size.
 *
 * `side` is which end of it is being priced: what a supplicant offers, or what
 * a victor demands. Both are shares of whoever ends up paying.
 */
export function tributeOf(treasury: number, side: 'offer' | 'demand'): number {
  const purse = Math.max(0, treasury);
  if (!TRIBUTE.proportional) {
    // The game before this section, exactly: a flat figure or the whole purse,
    // whichever is less, and no floor. An off arm that is nearly the old game
    // is not a control.
    return Math.min(purse, side === 'offer' ? TRIBUTE.flatOffer : TRIBUTE.flatDemand);
  }
  const share = side === 'offer' ? TRIBUTE.offers : TRIBUTE.demands;
  const gold = Math.min(Math.round(purse * share), TRIBUTE.cap, purse);
  return gold < TRIBUTE.floor ? 0 : gold;
}

/**
 * What moves the number between two sides, and by how much. Section 135.
 *
 * Small, auditable, and nothing clever: every one of these is a thing that
 * visibly happened, so "why are they angry" always has an answer a player
 * could have worked out by watching.
 */
export const STANDING = {
  /** The switch, for sweeps. Off, every pair sits at nothing for ever. */
  enabled: true,
  /** Floor and ceiling. A scale a player can be shown without a manual. */
  worst: -50,
  best: 50,
  /** A fight between them. Charged per fight, not per casualty. */
  fight: -12,
  /** A city taken off somebody. */
  cityTaken: -25,
  /**
   * The same, when what was taken was a Hive.
   *
   * The Hivekin do not mind losing units and mind losing *ground* enormously:
   * expansion is the whole of what they are for. Jeremy, 2026-10-07.
   */
  hiveTaken: -45,
  /**
   * What a fight costs when the side losing units is the Hive: next to
   * nothing. "Uncaring about units except from a hive survival perspective."
   *
   * **This is one number for the pair, not two.** A symmetric record cannot
   * hold "they mind and we do not", so what it holds instead is how much the
   * *relationship* sours, weighted by who is actually suffering. If a later
   * section wants the Hive cheerful while the Kingdom seethes, this becomes
   * two numbers per pair and everything else here survives unchanged.
   */
  hiveFight: -1,
  /** Signing. */
  signed: 20,
  /** Keeping one all the way to its end. */
  kept: 10,
  /** Going back on it. */
  broken: -45,
  /**
   * What going back on it costs with everybody *else*.
   *
   * Jeremy: *"Yes, although we haven't implemented a 'reputation' yet...
   * breaking a truce affects how trustworthy you are and how likely you are to
   * be attacked without warning in the future."* Small, because it is not
   * their treaty and not their business -- but not nothing, because nobody
   * likes a side that breaks its word, and it gives `betrayals` something to
   * do beyond the pair that actually suffered it.
   */
  brokenElsewhere: -10,
  /**
   * Drift back toward indifference, per turn, for a pair with no treaty.
   *
   * Without this one bad century is permanent, and a player who has not seen
   * that side for eighty turns is still being punished for a border skirmish.
   * It only ever climbs, and only to nothing: time forgets a grudge, it does
   * not manufacture a friendship.
   */
  forgets: 1,
};

/** The seven names, worst first. A plain ladder on one number. */
export const MOODS = [
  { name: 'Angered', from: -50 },
  { name: 'Tense', from: -29 },
  { name: 'Concerned', from: -14 },
  { name: 'Uneasy', from: -4 },
  { name: 'Peace', from: 10 },
  { name: 'Joyful', from: 35 },
] as const;

/** One offer of peace, with the gold that goes with it, if any. */
export interface PeaceTerms {
  /** Who is asking. */
  from: number;
  /** Who is being asked. */
  to: number;
  /**
   * Gold paid at signing. Positive: `from` pays `to` to accept. Negative: `from`
   * demands that much of `to` as the price of stopping.
   */
  gold: number;
}

/**
 * The two sides of this game that can make peace: never the wilds, and never
 * anybody who does not come to a table.
 *
 * **The `talks` clause is load-bearing, and was a bug waiting for a third
 * side.** The peace below is a *single global agreement*, not one per pair --
 * which was a fair simplification while there were exactly two empires and is
 * not one any more. Without this, a Horde-Kingdom treaty would have quietly
 * made the Hivekin peaceful toward both: `atPeace` would have seen two
 * contenders and a running peace and said yes, and `hostile` would have agreed
 * that nobody could attack them.
 *
 * Section 125's "fought, not talked to" is what makes the cheap fix the correct
 * one. If a later faction *does* negotiate, this is the line that has to become
 * a peace per pair rather than a flag.
 */
function empires(state: GameState, a: number, b: number): boolean {
  const pa = state.players[a];
  const pb = state.players[b];
  if (!pa || !pb || a === b) return false;
  if (pa.barbarian || pb.barbarian || !pa.alive || !pb.alive) return false;
  return talks(pa.faction) && talks(pb.faction);
}

/** The standing record between the sides, created on first use. */
function relations(state: GameState) {
  return (state.diplomacy ??= {});
}

/**
 * The two ids that make a pair, smaller first.
 *
 * One spelling per pair and no ordered relationships: "the Horde is at peace
 * with the Kingdom" and the reverse are the same sentence, and a record that
 * could hold both would eventually hold two different answers.
 */
/**
 * Section 158: what the sides did to each other, split kin from stranger.
 *
 * The sweep had **no diplomacy column at all** -- no peace, no war, no treaty
 * count -- so the question kinship was built to answer had nothing to answer
 * it with. That is the section 183 trap, and the fix is a column before the
 * machine time rather than a theory after it.
 *
 * **Both halves are counted, and that is the point.** "The Hordes broke 1.2
 * peaces a game" means nothing on its own; it means something beside the same
 * figure for pairs who are not kin, measured in the same games. A lever that
 * makes everybody break more has not done what it says on the tin.
 */
export const PAIR_TRACE = {
  /** Treaties signed between two seats of one side. */
  signedKin: 0,
  /** Treaties signed between sides that are not kin. */
  signedOther: 0,
  /** Treaties torn up by one seat of a side against the other. */
  brokeKin: 0,
  /** Treaties torn up between sides that are not kin. */
  brokeOther: 0,
  /** Pairs of each sort that existed at all, as the denominator. */
  pairsKin: 0,
  pairsOther: 0,
  /**
   * The same three kin tallies again, split by **which** side the pair are two
   * of.
   *
   * Section 158's first run could not test its own claim. The claim is
   * differential -- *"Kingdoms keep treaties with their own kind and Hordes do
   * not"*, which is `kin.human.sours = 0` against `kin.orc.sours = 1.3` -- and
   * the roster that ran seated one twin, the Horde, because the duplicate was
   * the player's own side. Every kin figure in that run was a Horde figure,
   * and a pooled `kinKept` had nothing to be compared against.
   *
   * Two pairs in one game makes the comparison **paired**: same map, same
   * turn, same neighbours, and the only difference between the two numbers is
   * the side. That is a better test than the on/off arm the first run used,
   * and it costs no machine time at all.
   */
  signedKinBy: {} as Record<string, number>,
  brokeKinBy: {} as Record<string, number>,
  pairsKinBy: {} as Record<string, number>,
};

/** Add one to a by-side tally. */
function bump(into: Record<string, number>, side: string): void {
  into[side] = (into[side] ?? 0) + 1;
}

export function resetPairTrace(): void {
  PAIR_TRACE.signedKin = 0;
  PAIR_TRACE.signedOther = 0;
  PAIR_TRACE.brokeKin = 0;
  PAIR_TRACE.brokeOther = 0;
  PAIR_TRACE.pairsKin = 0;
  PAIR_TRACE.pairsOther = 0;
  for (const by of [PAIR_TRACE.signedKinBy, PAIR_TRACE.brokeKinBy, PAIR_TRACE.pairsKinBy]) {
    for (const k of Object.keys(by)) delete by[k];
  }
}

/** Whether two seats are two of one side -- the whole of section 158's test. */
export function areKin(state: GameState, a: number, b: number): boolean {
  const x = state.players[a];
  const y = state.players[b];
  return x !== undefined && y !== undefined && a !== b && x.faction === y.faction;
}

/** Count the pairs in this game, so the tallies above have a denominator. */
export function countPairs(state: GameState): void {
  const live = state.players.filter((p) => !p.barbarian);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      if (live[i].faction === live[j].faction) {
        PAIR_TRACE.pairsKin++;
        bump(PAIR_TRACE.pairsKinBy, live[i].faction);
      } else PAIR_TRACE.pairsOther++;
    }
  }
}

export function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * What stands between these two, created on first use.
 *
 * Exported for `sim/contact.ts`, which writes the meeting itself. Nothing
 * outside this file and that one should be reaching in here: everything else
 * wants a question answered (`atPeace`, `standing`, `haveMet`) rather than the
 * record to write on.
 */
export function between(state: GameState, a: number, b: number) {
  const pairs = (relations(state).pairs ??= {});
  return (pairs[pairKey(a, b)] ??= {});
}

/** Read-only: what stands between these two, or nothing if they have no history. */
export function peek(state: GameState, a: number, b: number) {
  return state.diplomacy?.pairs?.[pairKey(a, b)];
}

/**
 * A save written before relations were per-pair.
 *
 * The old single peace belonged to whichever two sides could talk, which in
 * every such save is the two empires -- the Hivekin could not sign anything and
 * the wilds were never party to it. Moved to that pair rather than dropped, so
 * a game loaded mid-treaty is still mid-treaty.
 */
export function migrateRelations(state: GameState): void {
  const rel = state.diplomacy;
  if (!rel || (!rel.peace && rel.lastClash === undefined)) return;
  const talkers = state.players.filter((p) => !p.barbarian && talks(p.faction));
  if (talkers.length >= 2) {
    const pair = between(state, talkers[0].id, talkers[1].id);
    if (rel.peace) pair.peace = rel.peace;
    if (rel.lastClash !== undefined) pair.lastClash = rel.lastClash;
  }
  delete rel.peace;
  delete rel.lastClash;
}

/**
 * Two sides that are actually sides: not the wilds, not dead, not the same one.
 *
 * Deliberately **weaker than `empires()`**, which additionally asks whether
 * both will come to a table. A standing is a fact about how two sides have
 * treated each other, and the Hivekin have been treating people in particular
 * ways since section 125 without being able to sign anything about it. What
 * `talks()` gates is the *treaty*, and that stays where it is until the slice
 * that measures changing it.
 */
function bothReal(state: GameState, a: number, b: number): boolean {
  const pa = state.players[a];
  const pb = state.players[b];
  if (!pa || !pb || a === b) return false;
  return !pa.barbarian && !pb.barbarian && pa.alive && pb.alive;
}

/** Where this pair stands, from -50 to +50. Two sides who have never met: 0. */
export function standing(state: GameState, a: number, b: number): number {
  return peek(state, a, b)?.standing ?? 0;
}

/**
 * Move it, and keep it on the scale.
 *
 * Everything that calls this is an event somebody watched happen, which is the
 * point: "why are they angry" always has an answer a player could have worked
 * out by watching.
 *
 * It said "nothing reads the result yet -- slice 2 is a window, not a rule"
 * until an outside review of the codebase caught it still saying so, two
 * slices after it stopped being true. **Slice 4 reads it**: `willTalkTo`
 * floors the table at the Angered band, and `grudge` in `ai/ai.ts` makes a
 * hated side a nearer target. Both are behind `DIPLOMACY_AI.readsStanding`.
 */
export function adjustStanding(state: GameState, a: number, b: number, by: number): void {
  if (!STANDING.enabled || a === b) return;
  if (!bothReal(state, a, b)) return;
  const pair = between(state, a, b);
  const was = pair.standing ?? 0;
  pair.standing = Math.max(STANDING.worst, Math.min(STANDING.best, was + by));
}

/**
 * What to call it. **War overrides everything**: two sides shooting at each
 * other are at war whatever they otherwise think of one another.
 *
 * Derived, never stored. A stored mood is a mood nobody can explain, and the
 * first thing a player asks is why they are angry.
 */
export function moodName(state: GameState, a: number, b: number): string {
  if (atWarLately(state, a, b) && !atPeace(state, a, b)) return 'War';
  const n = standing(state, a, b);
  let name = MOODS[0].name as string;
  for (const band of MOODS) if (n >= band.from) name = band.name;
  return name;
}

/**
 * A fight the two of them had, and a city one of them lost. Charged by who
 * suffered it -- see the note on `hiveFight`.
 */
export function noteFight(state: GameState, a: number, b: number, loser: number): void {
  const hive = state.players[loser]?.faction === 'hivekin';
  adjustStanding(state, a, b, hive ? STANDING.hiveFight : STANDING.fight);
  // Section 135 slice 4: and what it cost, which is one of the three things a
  // peace is supposed to scale on. Counted per side, because a war going badly
  // for one of them is exactly the situation where one wants out and the other
  // does not.
  if (!bothReal(state, a, b)) return;
  const pair = between(state, a, b);
  (pair.lost ??= {})[loser] = (pair.lost[loser] ?? 0) + 1;
}

/**
 * How long this pair's current war has run, or 0 if they are not in one.
 *
 * Asked of `warSince` rather than `lastClash`: the latter is the most recent
 * shot fired and answers "are they still at it", which is a different
 * question from "how long has this gone on".
 */
export function warLength(state: GameState, a: number, b: number): number {
  const since = peek(state, a, b)?.warSince;
  if (since === undefined || !atWarLately(state, a, b)) return 0;
  return Math.max(0, state.turn - since);
}

/** Units this side has lost in the war it is in with that one. */
export function lossesIn(state: GameState, a: number, b: number, who: number): number {
  return peek(state, a, b)?.lost?.[who] ?? 0;
}

/** A city changing hands, which is the thing sides really remember. */
export function noteCityTaken(state: GameState, taker: number, from: number): void {
  const hive = state.players[from]?.faction === 'hivekin';
  adjustStanding(state, taker, from, hive ? STANDING.hiveTaken : STANDING.cityTaken);
}

/**
 * Time passing. A pair with nothing between them creeps back toward
 * indifference, and never past it.
 */
export function forgetSlowly(state: GameState): void {
  if (!STANDING.enabled) return;
  for (const [key, pair] of Object.entries(state.diplomacy?.pairs ?? {})) {
    if (pair.peace || (pair.standing ?? 0) >= 0) continue;
    const [a, b] = key.split(':').map(Number);
    if (!bothReal(state, a, b)) continue;
    pair.standing = Math.min(0, (pair.standing ?? 0) + STANDING.forgets);
  }
}

/** Whether these two are at peace right now. */
export function atPeace(state: GameState, a: number, b: number): boolean {
  if (!PEACE.enabled || !empires(state, a, b)) return false;
  const peace = peek(state, a, b)?.peace;
  return !!peace && state.turn < peace.until;
}

/**
 * Whether these two may fight: anybody may fight the wilds, and the two
 * empires may fight each other unless they have agreed not to.
 */
export function hostile(state: GameState, a: number, b: number): boolean {
  if (a === b) return false;
  // Section 125: a side that has only just come up out of the ground cannot be
  // attacked for a turn or two. It arrives as a Grub and two Fodder-caste on
  // open ground, and anything that happened to be standing nearby would end a
  // whole faction on the turn it appeared -- which is not an emergence, it is a
  // spawn kill. Short, and only ever set on the one side that emerges.
  if (underGrace(state, a) || underGrace(state, b)) return false;
  return !atPeace(state, a, b);
}

/** Whether this side is still inside the few turns it may not be attacked in. */
function underGrace(state: GameState, id: number): boolean {
  const p = state.players[id];
  return p?.safeUntil !== undefined && state.turn < p.safeUntil;
}

/**
 * Everybody this side could in principle sign something with.
 *
 * The one place "who are my rivals" and "who negotiates" are asked together,
 * so a caller that wants a pair does not have to rediscover the `talks()` rule
 * for itself.
 */
export function talksWith(state: GameState, playerId: number): number[] {
  return state.players
    .filter((p) => p.id !== playerId && empires(state, playerId, p.id))
    .map((p) => p.id);
}

/** When this pair's peace was made, or nothing if they have none. */
export function peaceSince(state: GameState, a: number, b: number): number | undefined {
  return peek(state, a, b)?.peace?.since;
}

/** Turns this pair's peace has left, or 0 at war. */
export function peaceLeft(state: GameState, a: number, b: number): number {
  const peace = peek(state, a, b)?.peace;
  if (!PEACE.enabled || !peace) return 0;
  return Math.max(0, peace.until - state.turn);
}

/** How many times this side has gone back on its word. */
export function betrayals(state: GameState, playerId: number): number {
  return state.diplomacy?.distrust?.[playerId] ?? 0;
}

/** Whether this side's cities are still restless over a peace it broke. */
export function ashamed(state: GameState, playerId: number): boolean {
  return (state.diplomacy?.shameUntil?.[playerId] ?? 0) > state.turn;
}

/** How much the shame costs a city in patience, in citizens. */
export function shameContent(state: GameState, playerId: number): number {
  return PEACE.enabled && ashamed(state, playerId) ? PEACE.shameContent : 0;
}

/** What a side's tribute tally reads before it has ever signed anything. */
export interface TributeTally {
  /** Gold handed over, across the game. */
  paid: number;
  /** Gold taken, across the game. */
  got: number;
  /** Treaties that billed this side. */
  bills: number;
  /** Treaties that paid this side. */
  takes: number;
}

/**
 * This side's running tally, created on demand.
 *
 * Writable, and the only writer is `signPeace` -- the single place in the game
 * where treaty gold changes hands. Anything that counted payments anywhere
 * else would be counting offers, or log lines, instead.
 */
function tally(state: GameState, playerId: number): TributeTally {
  const all = (relations(state).tribute ??= {});
  return (all[playerId] ??= { paid: 0, got: 0, bills: 0, takes: 0 });
}

/**
 * Read-only: what this side has paid and taken. Zeroes for a side that has
 * never signed anything, and for every save written before section 183.
 *
 * Zeroes rather than `undefined` on purpose. "Never billed" is a real and
 * interesting answer -- section 180 could not tell it from "not recorded" --
 * and a reader that has to handle a missing side will eventually drop it from
 * a table and call it absent instead.
 */
export function tributeTally(state: GameState, playerId: number): TributeTally {
  const got = state.diplomacy?.tribute?.[playerId];
  return { paid: got?.paid ?? 0, got: got?.got ?? 0, bills: got?.bills ?? 0, takes: got?.takes ?? 0 };
}

/** Whether these terms can be paid: nobody signs away gold they do not have. */
export function affordable(state: GameState, terms: PeaceTerms): boolean {
  const payer = terms.gold >= 0 ? terms.from : terms.to;
  return state.players[payer].gold >= Math.abs(terms.gold);
}

/**
 * Sign. Makes a new peace, or renews the one that holds, for a full term from
 * now; and pays the gold in whichever direction the terms say.
 */
export function signPeace(state: GameState, terms: PeaceTerms): boolean {
  if (!PEACE.enabled || !empires(state, terms.from, terms.to)) return false;
  if (!affordable(state, terms)) return false;
  const payer = terms.gold >= 0 ? terms.from : terms.to;
  const payee = terms.gold >= 0 ? terms.to : terms.from;
  const gold = Math.abs(terms.gold);
  state.players[payer].gold -= gold;
  state.players[payee].gold += gold;
  if (gold > 0) {
    const billed = tally(state, payer);
    const paid = tally(state, payee);
    billed.paid += gold;
    billed.bills += 1;
    paid.got += gold;
    paid.takes += 1;
  }

  const renewing = atPeace(state, terms.from, terms.to);
  // Section 158: a renewal is not a new treaty. Counting it as one would read
  // a long quiet alliance as a side signing over and over, which is nearer
  // the opposite of what it is.
  if (!renewing) {
    if (areKin(state, terms.from, terms.to)) {
      PAIR_TRACE.signedKin++;
      bump(PAIR_TRACE.signedKinBy, state.players[terms.from].faction);
    } else PAIR_TRACE.signedOther++;
  }
  const pair = between(state, terms.from, terms.to);
  pair.peace = {
    since: renewing ? (pair.peace?.since ?? state.turn) : state.turn,
    until: state.turn + PEACE.term,
  };
  // The war is over, so its clock and its dead stop counting. The next one is
  // its own war and is argued about on its own terms.
  delete pair.warSince;
  delete pair.lost;
  adjustStanding(state, terms.from, terms.to, STANDING.signed);
  const a = state.players[terms.from].name;
  const b = state.players[terms.to].name;
  const paid =
    gold === 0 ? '' : ` ${state.players[payer].name} pays ${gold} gold for the privilege.`;
  const said = renewing
    ? `${a} and ${b} renew their peace for another ${PEACE.term} turns.${paid}`
    : `${a} and ${b} make peace, for ${PEACE.term} turns.${paid}`;
  for (const id of [terms.from, terms.to]) log(state, said, 'good', id, 'discovery');
  return true;
}

/**
 * Go back on it. The peace ends at once, the breaker's cities are restless for
 * a few turns, and the other side remembers -- a second offer will cost more.
 */
export function breakPeace(state: GameState, breaker: number, other?: number): boolean {
  const rel = state.diplomacy;
  if (!rel) return false;
  // Named, or the only side it has a peace with. Picking "whoever else is
  // alive" was right while there were two empires and would tear up the wrong
  // treaty the moment there are two to choose from.
  const victim =
    other ??
    state.players.find((p) => p.id !== breaker && !p.barbarian && p.alive && atPeace(state, breaker, p.id))
      ?.id;
  if (victim === undefined || !atPeace(state, breaker, victim)) return false;
  if (areKin(state, breaker, victim)) {
    PAIR_TRACE.brokeKin++;
    bump(PAIR_TRACE.brokeKinBy, state.players[breaker].faction);
  } else PAIR_TRACE.brokeOther++;
  delete between(state, breaker, victim).peace;
  adjustStanding(state, breaker, victim, STANDING.broken);
  // Section 135 slice 4: and a smaller cost with everybody who was watching.
  // Not their treaty, so not the full price -- but nobody likes a side that
  // breaks its word, and a reputation that only the victim holds is not a
  // reputation.
  for (const p of state.players) {
    if (p.id === breaker || p.id === victim) continue;
    adjustStanding(state, breaker, p.id, STANDING.brokenElsewhere);
  }
  (rel.distrust ??= {})[breaker] = betrayals(state, breaker) + 1;
  (rel.shameUntil ??= {})[breaker] = state.turn + PEACE.shameTurns;
  const who = state.players[breaker].name;
  log(
    state,
    `${who} tears up the peace. Its own people are not sure what to make of that, and say so.`,
    'bad',
    breaker,
    'city-lost',
    undefined,
    undefined,
    BROKEN,
  );
  log(
    state,
    `${who} tears up the peace. They will want watching, and they will not be believed twice.`,
    'bad',
    victim,
    'city-lost',
    undefined,
    undefined,
    BROKEN,
  );
  return true;
}

/**
 * The two empires just fought. A peace is a way to end a war, so nobody is
 * offered one until there has been something to end -- without this the AIs
 * made peace at turn ten and renewed it for the rest of the game, and a game
 * with no fighting in it at all is not what anybody sat down to play.
 */
export function noteClash(state: GameState, a: number, b: number): void {
  if (!empires(state, a, b)) return;
  const pair = between(state, a, b);
  // Section 135 slice 4: the first shot of a *new* war starts its clock. Asked
  // before `lastClash` moves, or the test below would always be false -- the
  // war that has just become current would look like one already running.
  if (!atWarLately(state, a, b)) {
    pair.warSince = state.turn;
    delete pair.lost;
  }
  pair.lastClash = state.turn;
}

/** Whether these two have fought in the last few turns. */
export function atWarLately(state: GameState, a: number, b: number): boolean {
  const last = peek(state, a, b)?.lastClash;
  return last !== undefined && state.turn - last <= PEACE.warMemory;
}

/** Marks the log line that says a peace was broken, for the alert. */
export const BROKEN = 'peace-broken';

/**
 * The end of a turn: a peace that has run its term lapses, and says so. Nobody
 * is to blame for a lapse, so it costs nothing.
 */
export function lapsePeace(state: GameState): void {
  const pairs = state.diplomacy?.pairs;
  if (!pairs) return;
  for (const [key, pair] of Object.entries(pairs)) {
    if (!pair.peace || state.turn < pair.peace.until) continue;
    delete pair.peace;
    // Kept all the way to its end, which is worth something even though
    // nobody renewed it.
    const [x, y] = key.split(':').map(Number);
    adjustStanding(state, x, y, STANDING.kept);
    // Told to the two it was between, and to nobody else: a treaty lapsing
    // across the map is not news to a side that was never party to it.
    for (const id of key.split(':').map(Number)) {
      const p = state.players[id];
      if (!p || p.barbarian || !p.alive) continue;
      const them = state.players[key.split(':').map(Number).find((x) => x !== id) ?? id];
      log(
        state,
        `The peace with ${them?.name ?? 'them'} has run its term and lapsed. Nobody renewed it.`,
        'bad',
        id,
      );
    }
  }
}
