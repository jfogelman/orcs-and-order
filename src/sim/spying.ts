import { distance, idx } from '../engine/grid';
import { BUILDINGS } from '../model/buildings';
import type { City, FactionId, GameState, Player, Unit } from '../model/types';
import { UNIT_TYPES, headcount, unitType } from '../model/units';
import { TECHS } from '../model/techs';
import { awardXp, XP } from './combat';
import { STANDING, adjustStanding } from './diplomacy';
import { noteFound } from './detection';
import { isDisguised, uncover } from './disguise';
import {
  ENDING_LIST,
  endingFor,
  endingWorks,
  hoistEndingRoad,
  isEndingPiece,
} from './endings';
import { log, unitsAt, withRng } from './gamestate';
import { seenBy } from './burrow';
import { UNSEEN_TRACE, hiddenFrom, unseenOdds } from './unseen';

/**
 * Section 136 slice 2: what a spy is actually for.
 *
 * Reading a city is the first thing on the ladder and the one that makes the
 * unit worth its thirty shields. Everything about it is information: it takes
 * nothing, breaks nothing, and the side being read is not told it happened
 * unless the spy is *caught*.
 *
 * **Failure and exposure are two different rolls**, which is the shape the
 * whole feature hangs off. A spy that fails has wasted a turn. A spy that is
 * *noticed* has caused a diplomatic incident, and it is the only moment the
 * other side learns whose spy it was -- everything a spy does is anonymous
 * until then. That separation is what lets a promotion make a spy **safe**
 * rather than merely effective, which is the more interesting thing to promote
 * toward.
 */
export const SPY = {
  /** The switch, for sweeps. Off, a spy is a thirty-shield unit that walks. */
  enabled: true,
  /** How far a spy can read from: its own tile, or the one beside it. */
  reach: 1,
  /** Chance of getting a reading at all, at rank 0. */
  reads: 0.75,
  /** Added to that per rank. */
  readsPerRank: 0.07,
  /**
   * Chance that a *failed* reading is noticed, at rank 0.
   *
   * The number a promotion is really buying down. A spy that fails quietly can
   * try again next turn; one that is noticed is uncovered, and the side it was
   * reading now knows whose it was.
   */
  noticed: 0.5,
  /** Taken off that per rank, so rank 3 is noticed one time in five. */
  noticedPerRank: 0.1,
  /**
   * What a reading is worth in experience, and what a quiet failure is worth.
   *
   * **A spy cannot earn experience any other way.** `XP` is awarded for
   * fighting, and a spy never fights -- `attack: 0` sees to that -- so without
   * this the promotion half of the feature does not exist at all. The quiet
   * failure pays something because it learned where not to stand.
   */
  xpRead: XP.survive * 2,
  xpQuietFailure: XP.survive / 2,
  /** What being caught costs between the two sides. */
  caught: STANDING.fight,
  /**
   * A thumb on the scale for every risk on the ladder at once.
   *
   * Nothing moves it today. It is here because the interesting lever on a spy
   * programme is not any one action's odds but *the weather* -- a folly, a
   * building or an advance that makes the whole country harder or easier to
   * work in. One multiplier that everything goes through means such a thing
   * lands in one place rather than in five action tables.
   */
  weather: 1,
  /**
   * The part of being seen that no amount of experience drills away.
   *
   * Scaled by how far up the ladder the action sits, so spying on a town has
   * none of it and turning somebody's soldier has the most.
   *
   * **Without this the top of the ladder collapses.** Exposure is the product
   * of two rolls that *both* improve with rank, so a rank-3 spy came out at
   * under one percent on every action in the table -- turning an enemy unit
   * included -- and the risk words all read "barely any risk" at once. A
   * promotion should make an agent good, not make the act invisible: a
   * sabotaged building is a sabotaged building whoever did it, and somebody
   * whose soldier has changed sides knows that much happened.
   */
  irreducible: 0.03,
  /**
   * How many turns a report is worth acting on before it is only a rumour.
   *
   * The dialog says a reading is good for today, and it is: what it *reports*
   * is a snapshot. This is a different question -- how long an empire goes on
   * planning off the last thing it heard -- and the answer is not one turn, or
   * a spy would be worth nothing to anybody who could not act in the same
   * breath.
   */
  remembers: 12,
  /**
   * Whether the other side builds spies, and how many it wants.
   *
   * **Section 125 is the reason this exists.** The Burrower-caste shipped with
   * no want of its own, `worth()` ranks a unit on strength and price, and a
   * digger is an expensive soldier by those lights -- so the AI built 0.2 a
   * game and a sweep of the mechanic came back with *identical numbers on both
   * arms*, because it was never once on the board. A spy has `attack: 0`. It
   * would have ranked dead last of everything, forever, and the measurement
   * would have said espionage changes nothing.
   */
  ai: true,
  /**
   * How many agents a side keeps.
   *
   * **Two, since the probe.** One is not enough to do both halves of this: an
   * agent abroad reading towns is never at home sweeping, and with one agent
   * the counter-espionage half of the feature measured `0.00 sweeps per game`
   * over twenty-four games -- built, documented, and never once on the board.
   *
   * The second is the home one. See `actSpy`: the side's first agent works
   * abroad and the rest watch their own ground, which is also the division
   * the disguise rules already describe -- wearing your own colours buys
   * nothing abroad and everything at home.
   */
  aiWants: 2,
  /**
   * Section 194: **a side with a hoard and no agent researches the way to one.**
   *
   * Section 193 measured why section 154's item 1 has outlived two sinks.
   * Every cheap agent in the game arrives on one advance
   * (`someone-elses-business`, 60 beakers over `mapmaking`'s 25), both built
   * sinks need an agent abroad, and the three hoarders have that advance in 28
   * to 61% of games, around turn 140 to 200, against the Kingdom's turn 62.
   *
   * **Not because it is unlisted.** Section 193 said it was in no
   * `personality.techPriority` list and that was wrong -- it is 16th to 20th
   * of every one of the five, which are 26 to 35 entries long. The cause is
   * **position against depth**: a side that learns 13 to 21 advances in a
   * whole game reaches entry 20 at the end of it or never.
   *
   * The Hive is the measured case, because it is not the side that dies: it
   * survived 15 and 17 of 18 games, banked 531 and 440 gold in them, and knew
   * the advance in **67% and 53%** of those -- on turn 182 and 194, with 57
   * turns left to spend it.
   *
   * **Situational, like section 164's exorcist, and for the same stated
   * reason.** Reordering the five priority lists would change what those
   * factions research in *every* game, including the ones where the gold is
   * already moving. This fires only while the condition holds and goes back to
   * the list the moment it does not.
   *
   * **Off until an arm says what it does**, the same discipline section 192's
   * clearance lever shipped under: a lever, not a correction, until 216 games
   * have an opinion. It also buys a canary -- an `as shipped` arm here must
   * reproduce 192's `counting the Hive` arm, which is the game `main` plays
   * now.
   */
  aiResearches: false,
  /**
   * How much idle gold counts as a hoard.
   *
   * **200**, which is a deliberate choice between two bad ones. The three
   * hoarders end on 250 to 600 and the Horde on 101 to 123, so a floor here
   * decides whether this is a rule about hoarding or a rule about everybody:
   * at 0 it is "every side always", which is the reordering this was written
   * to avoid. 200 is above the Horde's whole game and below every hoarder's
   * finish -- and section 183's own figure, the Hive's 490, has twice the room
   * it needs.
   *
   * It is a lever and not a constant because the arm has to be able to ask
   * whether the floor matters at all, the way section 184's price ladder did.
   */
  aiHoard: 200,
  /**
   * Section 195: **the pair, moved up the priority lists together.**
   *
   * **5 as shipped, measured over 324 games.** `null` is the written order,
   * which is what the game did before this; a number is the list position both
   * espionage advances are walked from instead of their written ones.
   *
   * Section 194 measured why moving one of them is not enough.
   * `someone-elses-business` unlocks the agent and `everyone-has-a-price`
   * grants the `turning` flag that both sinks test, and they sit at 18/19,
   * 14/15, 20/21, 16/17 and 20/21 of lists that are 26 to 35 entries long. A
   * side that learns 13 to 21 advances in a whole game reaches entry 20 at the
   * end of the game or never, which is why the three hoarders have the first
   * of the pair in 22 to 61% of games and around turn 150 to 191.
   *
   * 194's branch front-ran the first one on a condition and the second one
   * stayed where it was: the Hive got its agent 81 turns earlier and its
   * licence to spend two turns *later*, because the walk resumed at its own
   * first researchable entry and position 21 still waited for the walk. So the
   * pair has to move together or not at all.
   *
   * **Uniform, with no faction special case, and that is the design.** Section
   * 164 refused a reordering because the advance it wanted was in *no* list,
   * so reaching it meant adding one to five lists and changing what every side
   * researches in every game. These two are already in all five, and one
   * position applied to all five concentrates itself where the problem is
   * without naming anybody: the Kingdom walks 29 entries deep and has the pair
   * by turn 62 either way, while the Hive walks 19 to 21 and does not.
   *
   * ## Why 5, and not 10
   *
   * A ladder of `null`, 10 and 5 over 324 games. Both rungs drain the Hive and
   * **the two cannot be told apart** on it (+27 gold between them, p=0.27):
   * −80 at ten, −53 at five, both seed sets agreeing in direction. The probe
   * names the sink -- offers to turn a soldier rise 41% and the gold spent on
   * them 37%, while the town sink does not move at all.
   *
   * The rungs differ in what they cost the Horde, which walks 19 entries and
   * pays for nine deferred positions the Kingdom's 29-deep walk never notices.
   * At ten it is eliminated in 29 of 108 games against 16; at five, 16. Wins
   * move nowhere at either rung, `fights` does not rise, and no victory kind
   * shifts. So 5 is the rung that buys the drain for nothing measurable in
   * lives, and the lower bound is not a judgement call: the walk takes the
   * first *researchable* entry, `someone-elses-business` needs `mapmaking`,
   * and `mapmaking` is 1st to 5th in all five lists.
   *
   * It does not fix section 154's item 1. A 446-gold hoard becomes a 389-gold
   * hoard, and the next lever is the `actSpy` ladder that puts both sinks
   * behind sabotage rather than another position on this list.
   */
  aiListAt: 5 as number | null,
  /**
   * How many agents a side sends abroad at once. Section 206.
   *
   * **One, since section 136, and the reason was a different bug.** The first
   * version sent every agent out and swept only when there was no town worth
   * reading anywhere -- and an unread town is infinitely stale, so there was
   * always an errand and the sweep was never reached. `0.00 sweeps a game`
   * over twenty-four games. Keeping one abroad and the rest at home fixed
   * that, and the number was never the point of the fix.
   *
   * What makes it a question now is 204: a search reaches **one agent in
   * twenty**, and it is reach, not the catch rate, that makes counter-
   * espionage inert -- being found is lethal, death rate five to sevenfold.
   * 199's `comesHome` was declined on 482 sweeps catching nobody, which is
   * what 482 sweeps at that reach should catch.
   *
   * And there is material for it. The stamped `tools/out/agents.md` has sides
   * holding **2.2 to 4.6 agents at peak** and 1.1 to 2.9 at the end, with
   * exactly one of them abroad. The rest are already built, already paid for,
   * and watching our own fields.
   *
   * At 1 the selection is the one 136 and 138 describe, agent for agent: the
   * most senior hidden agent if any is hidden, else the most senior. Above 1
   * it takes that same order and sends the first N, so a side with one agent
   * behaves identically at any setting.
   *
   * **Two, since 206, measured on 324 games.** Reads rise 51% and 61% on the
   * two seed sets; agents lost rise with them at a near-constant five to six
   * reads an agent, so reach is bought at a flat price. Sweeps fall by two
   * thirds and our own finds with them -- and **nothing follows from that**:
   * works wrecked does not move on either set, which is 199's 482 sweeps that
   * caught nobody, confirmed at scale. The home watch was costing 504 sweeps
   * a find.
   *
   * Wins do not move: Kingdom 30/28, Hive 31/30, Unbound 10/13, Horde 4/9
   * (p = 0.25), Wandering 2/1, over 108 games an arm. So this is a change to
   * what agents are seen doing and not to who wins, and it ships on that
   * basis. Three abroad was measured too and dropped: a further 24 points of
   * reads for another half an agent a game, and finds halved again.
   */
  abroad: 2,
  /** How near one of our own towns counts as "at home", for the watcher. */
  homeReach: 2,
  /**
   * What a tile of walking is worth against a turn of staleness, when an agent
   * abroad is choosing where to go next.
   *
   * Above one, so a town going stale next door beats an unread one across the
   * world. At one the agent still crossed the map for marginally older news,
   * which is how it came to spend its life walking.
   */
  travelWeight: 1.5,
  /**
   * Section 198: **an agent will not choose a town it cannot walk to.**
   *
   * **`false`, and section 208 says it stays there.** This comment read "false
   * until an arm says what it does" for seven days after section 199 cancelled
   * that arm, which is how v0.12.0's notes came to call it a pending lever.
   * The arm is not pending: it was declined, and 208 re-confirmed the decline
   * at `SPY.abroad: 2`. `worth()` is staleness minus
   * straight-line distance and asks nothing about reachability, so a town
   * across water is maximally stale, discounted only by distance, and wins the
   * sort **every turn for the rest of the game**. Sections 196 and 197
   * measured the cost of that:
   *
   * | | tuned | held-out |
   * |---|---|---|
   * | turns the agent abroad failed to arrive | 34% | 19% |
   * | of those, the town was on another landmass | 87% | 58% |
   * | of those, its ring was entirely occupied or water | 11% | 40% |
   * | stuck turns that re-chose the same town as last turn | **95%** | **93%** |
   *
   * 98% of the routing failures on both sets are another landmass, which this
   * rules out for the price of an array lookup -- `landmasses()` is a cached
   * flood-fill. The second filter is a ring with at least one non-water tile:
   * a town whose every neighbour is sea cannot be stood beside by anybody on
   * foot. Both read **static terrain only**, never unit positions, so no part
   * of this lets an AI route around something it has not seen -- which is the
   * trap `costFnFor`'s own comment was written about.
   *
   * What it does *not* fix: a reachable town whose ring is full of garrison
   * that turn. That is 2% of routing failures and is left to be discovered by
   * walking there, because filtering it in the chooser would mean reading
   * units the player cannot see.
   */
  reachableWants: false,
  /**
   * Section 199: **nothing reachable, so watch our own ground.**
   *
   * **`false`, measured twice, declined twice.** Useless without
   * `reachableWants`, which is the whole reason it exists. 198 shipped the
   * filter above and measured it inert: off-land routing failures went 1,599
   * to 0 on tuned and 559 to 0 on held-out, and **1,499 of those 1,599 turns
   * became `turnNoTarget`** -- a bare `return` that spends the turn standing
   * still. Reads fell by 7. Neither gold rung moved. The filter converted an
   * expensive lie into a cheap truth and bought nothing.
   *
   * | share of an agent-abroad's turns | tuned | held-out |
   * |---|---|---|
   * | failed to arrive, filter off | 34% | 19% |
   * | failed to arrive, filter on | 4% | 8% |
   * | **nowhere to go, filter on** | **28%** | **9%** |
   *
   * So a quarter of the tuned set's agent-turns are spent with no reachable
   * foreign town in the world. No filter on the *choice* can fix that: the
   * choice is already empty. What can is giving those turns the job every
   * junior agent already has -- `watchOurOwnGround`, the same call the
   * seniority branch makes for everyone who is not the one going abroad.
   *
   * Nothing new happens in the game as a result. The agent wears its own
   * colours and sweeps our fields for somebody else's agent, which is a thing
   * it could already do, on turns it was previously standing still.
   *
   * **What those turns actually bought, which is why this is off.** Section
   * 199 gave them to `watchOurOwnGround` and they caught nobody: 1,961 sweeps,
   * 0 finds, both seed sets. Section 208 re-ran it at `SPY.abroad: 2`, where
   * the waste is larger -- **3,105 idle turns on tuned (34%) and 1,052 on
   * held-out (12%), 4,155 sweeps between them, still 0 finds.** 208 refreshed
   * the per-sweep find rate rather than quoting 201's -- 48 finds over 13,950
   * sweeps, **0.344%** -- so those 4,155 expect **14.3 catches** and P(zero)
   * is **6e-7**, or 3.5e-5 at the low end of the rate's own interval.
   *
   * The mechanism is in what chose the ground: these turns happen where the
   * agent fell back *because it could reach no foreign town*, which is the
   * last place a foreign agent is standing. Section 206 confirmed it at scale
   * from the other direction -- home sweeps cut by two thirds over 324 games,
   * `works wrecked` unmoved on both sets. An idle sweep at home is not a cheap
   * sweep abroad.
   *
   * So the three arms are **not pending**; they were cancelled at 199 and the
   * cancellation holds. The turns are real and still unspent: a third of a
   * tuned agent's career abroad has nothing it can walk to, and the only
   * destination left is a boat.
   */
  comesHome: false,
  /**
   * Section 209: **nothing on foot, but something across the water -- so ask
   * for a boat.**
   *
   * Section 198's option 2, which 199 deferred and 208 left as the only one
   * standing: "if the agent is better at home than it was at the coast, option
   * 3 gets harder to argue, and if it is no better, option 2 is the one left."
   * It is no better at home. 4,155 idle sweeps across 199 and 208 caught
   * nobody.
   *
   * **It is not the naval rewrite the queue called it.** `seekPassage` in
   * `ai/naval.ts` already does the whole job for settlers and soldiers -- it
   * flags `wantsPassage`, walks the unit to the nearest carrier with room, and
   * returns false only when no hull exists, which is the signal the yards read
   * to build one. An agent is a ground unit that does not fly, so `canBoard`
   * already admits it. This lever is the branch that calls it, not a new
   * system.
   *
   * **Requires `reachableWants`**, and that is the point rather than an
   * awkwardness: 198 said its filter "should ship as part of whichever of the
   * three above is built, or not at all", and this is the one being built. The
   * filter is what makes the empty list mean *nothing on foot* instead of
   * *nothing found yet*. Without it the stalest town in the world wins the
   * sort from across an ocean and every agent queues for a hull on turn one,
   * which is the pathology 198 was written about, with a boat bolted to it.
   *
   * **One at a time, and settlers first.** Copied from the settler branch at
   * `ai.ts:2345` -- "a queue of settlers on the shore is an empire that has
   * stopped working" -- because a carrier crosses with one passenger anyway
   * and an agent is the least urgent thing on the beach.
   */
  /**
   * **Measured, and it stays false.** Four probe arms, 18 games each, both
   * seed sets, against the filter alone as the baseline:
   *
   * | | tuned | held-out |
   * |---|---|---|
   * | put ashore | **78** vs 0 | **30** vs 0 |
   * | nowhere to go | 3,113 to 1,529 | 1,052 to 514 |
   * | **read a town** | 433 to 460 (+6%) | 567 to 545 (**-4%**) |
   * | turned a soldier | +14% | -2% |
   *
   * The mechanism fires -- agents ask, wait, board, sail and step ashore, 78
   * and 30 of them, at about 18 to 20 asked turns each -- and **the work it
   * was for does not move**: reads, soldiers turned and towns bought all
   * disagree in sign between the seed sets. 209 wrote the failure mode down
   * before the run and then met it: "landed without reads is 198's expensive
   * lie in a new place."
   *
   * Three destinations for an idle agent-turn have now been priced and all
   * three came back at nothing: standing still (198), the home watch (199,
   * 208) and a boat (209). What is left is 198's option 3, which is about how
   * many agents get built rather than what they do, and lives in a different
   * seam.
   */
  crosses: false,
  /**
   * Section 209: how stale a foreign town must be to be worth a crossing.
   *
   * A multiple of `SPY.remembers`, not a second staleness scale. At 1 it is
   * the same bar as walking next door, which would send an agent to sea for a
   * town it read forty turns ago; the crossing costs a carrier's turn, the
   * yard that built it, and ten to twenty turns of the agent's life, so the
   * bar is **2** and the arm can ask whether that matters.
   */
  crossStaleness: 2,
  /**
   * Section 212: **how many agents a side wants when it cannot reach anybody.**
   *
   * Section 198's third option, and the only one of its three never built.
   * Options 1 and 2 both spent the freed turn somewhere -- `comesHome` on a
   * home sweep, `crosses` on a boat -- and both measured nothing: 4,155 idle
   * sweeps caught nobody across 199 and 208, and 78 agents put ashore read no
   * more towns in 209. **This one does not spend the turn. It declines to buy
   * the agent whose turns those were.**
   *
   * That is why the two nulls above do not settle it. Every other rung in this
   * arc was priced in espionage -- reads, finds, gold spent through an agent --
   * and measured at zero because the agent had nowhere useful to be. This rung
   * is priced in **hammers**, and the hammers are real whether or not the
   * agent's turns were ever worth anything. If the espionage half is worth
   * nothing on these maps, that is an argument *for* this lever, not against
   * it.
   *
   * **Ships at `0`**: an agent with nowhere to walk is thirty shields of
   * nothing. `undefined` turns the rule off and is the arm; `1` is the middle
   * reading, keeping the home watch and dropping only the one that would have
   * gone abroad, and is unmeasured.
   *
   * Measured on 216 games (2026-12-23), paired on every map. It fires about
   * **394 yard decisions a game** and cuts the home watch by **17% and 28%**
   * on the two seed sets (p=0.017, p=0.0004) while `finds` holds at 1.8-2.4,
   * so the same catches cost a quarter less fruitless watching. Wins moved on
   * nobody. The Horde's cities fell on both sets, and that fall has no
   * dose-response and a different mechanism per set, so it is read as the
   * sweep's own chaos rather than a cost of this rule.
   *
   * **Unreached counts as unreachable.** `anyApproachable` in `ai/reach.ts`
   * requires the rival town to be *explored*, so a side that has not found
   * anybody yet is held too, not only a side across deep water. That is most
   * of the 394: it defers rather than denies, and the yard buys the agent on
   * the turn the first reachable town is found. Splitting the island case from
   * the early case would need the probe's own 212 block and has not been done,
   * so no number here is attributable to islands alone.
   */
  strandedWants: 0 as number | undefined,
  /**
   * Chance of seeing through a disguise, between agents of equal rank.
   *
   * Under a half on purpose. A sweep that reliably found everybody would make
   * the disguise half of this feature pointless the turn the advance landed;
   * one that reliably found nobody would make searching a wasted turn. At even
   * rank it is a coin that lands wrong slightly more often than right, and
   * rank is what moves it.
   */
  finds: 0.4,
  /** How much a rank of difference between the two is worth. */
  findPerRank: 0.12,
  /** Nobody is ever impossible to find, and nobody is ever certain to be found. */
  findFloor: 0.1,
  findCap: 0.85,
};

/**
 * What a spy can be told to do, and how exposed each one leaves it.
 *
 * `risk` is **relative to spying on a town, which is 1**. Walking up to a gate
 * and taking an interest is the cheapest thing on the ladder; everything else
 * involves doing something to somebody, and a thing that is done is a thing
 * that can be traced.
 *
 * **The unbuilt ones are listed deliberately.** A risk band means nothing in
 * isolation -- "slight" is only slight next to something that is not -- so the
 * scale has to be calibrated against the whole ladder, or every slice would
 * recalibrate it and the word printed on the button would change meaning under
 * a player who had learned it. They are marked `ready: false` and are not
 * offered anywhere.
 */
export interface SpyAction {
  /** What it is called where it is offered. */
  verb: string;
  /** Exposure relative to spying on a town. */
  risk: number;
  /** Whether it can be ordered yet. */
  ready: boolean;
}

export const SPY_ACTIONS: Record<string, SpyAction> = {
  /**
   * Looking, rather than doing. **The only rung that costs nothing to try.**
   *
   * Everything else on this ladder is something done *to* somebody, and a
   * thing that is done can be traced back. Standing still and paying attention
   * is not: there is nobody to notice you looking. What it costs is the turn,
   * which for a unit that cannot fight is the whole of its day.
   *
   * It is also the only defensive rung, and a counter-espionage move that
   * might itself blow your agent would be one nobody used at home -- which is
   * exactly where it is meant to be used.
   */
  search: { verb: 'Search for spies', risk: 0, ready: true },
  read: { verb: 'Spy on', risk: 1, ready: true },
  /**
   * Asking a town what it thinks of its neighbours.
   *
   * Dearer than watching a town and cheaper than doing anything to one: you
   * are not hiding in a hedge, you are standing in a market talking to people,
   * and people remember a stranger who asked a lot of questions.
   */
  gossip: { verb: 'Ask around in', risk: 1.4, ready: true },
  incite: { verb: 'Foment discontent in', risk: 2.2, ready: true },
  sabotage: { verb: 'Sabotage the works at', risk: 2.8, ready: true },
  turn: { verb: 'Turn', risk: 3.6, ready: false },
  /**
   * Section 184: buying the town itself.
   *
   * **Above turning a soldier and below the double**, which is a judgement
   * about who notices rather than about what it is worth. Buying a town is the
   * largest thing on this ladder by a distance, but it is one conversation
   * with one magistrate -- where turning a soldier means standing in front of
   * somebody whose trade is standing watch, and the double means making an
   * offer to a professional.
   *
   * As with every other weight here, the number means nothing in isolation and
   * is only worth reading against the whole ladder.
   */
  buy: { verb: 'Buy', risk: 4.0, ready: true },
  /**
   * Section 211: buying somebody else's agent, who stays somebody else's.
   *
   * **The top of the ladder and the only rung charged twice** -- gold to make
   * the offer, and this exposure only if it is refused. Turning a soldier is
   * the nearest thing to it and sits off the ladder entirely, priced in gold
   * alone; the double is on it because it is the one offer made in front of
   * somebody whose trade is noticing.
   *
   * Above buying a town by the same judgement 184 recorded there: that rung is
   * one conversation with one magistrate, and this one is an approach to a
   * professional who will recognise the approach for what it is.
   */
  double: { verb: 'Buy their agent', risk: 4.5, ready: true },
};

/**
 * The chance an action ends with this spy uncovered.
 *
 * **Not the notice roll.** Being noticed is conditional on having failed, so
 * the number a player actually wants is the compound one: a rank-0 spy fails a
 * quarter of the time and is noticed half of those, which is one in eight, not
 * one in two. Quoting the notice roll would have told them the truth about a
 * number they never face.
 */
/**
 * The chance this agent is noticed doing *something*, before the action it is
 * doing is taken into account.
 *
 * Pulled out so the rungs that price themselves off the board -- sabotage
 * scales with what is being wrecked -- multiply the same number everything
 * else does, instead of writing the two rolls out again and drifting from it.
 */
export function bareExposure(unit: Unit): number {
  return (1 - readOdds(unit)) * noticeOdds(unit);
}

export function exposureOdds(unit: Unit, action = 'read'): number {
  const act = SPY_ACTIONS[action];
  if (!act) return 0;
  const bare = bareExposure(unit);
  // Never below nothing: an action milder than reading a town (searching is
  // `risk: 0`) would otherwise be handed a negative floor.
  const floor = Math.max(0, (act.risk - 1) * SPY.irreducible);
  return Math.max(floor, Math.min(0.95, bare * act.risk * SPY.weather));
}

/** The bands a risk is reported in, loosest first. */
export const RISK_BANDS: { under: number; label: string }[] = [
  { under: 0.05, label: 'barely any risk' },
  // A green spy reading a town is exposed one time in eight, and the first cut
  // of this put that a hair the wrong side of the line and called it "fair".
  // The mildest thing on the ladder should read as mild, or the scale has
  // nowhere left to go when the ladder gets longer.
  { under: 0.15, label: 'slight risk' },
  { under: 0.25, label: 'fair risk' },
  { under: 0.45, label: 'real risk' },
  { under: 0.65, label: 'reckless' },
  // Section 136 slice 5 added a rung that can reach here: sabotaging something
  // that would win the game. The ladder needed a word above `reckless` or the
  // most dangerous order available would have read the same as a merely bad
  // one, and the whole point of pricing sabotage off what is being wrecked is
  // that the player can see the difference.
  { under: 1.01, label: 'all but certain' },
];

/**
 * What to call a risk where a player can see it.
 *
 * Words rather than a percentage, and on purpose. A spy programme is a thing
 * you are meant to have a *feeling* about; a number invites arithmetic, and
 * arithmetic on a figure the game could change next patch is a false promise.
 * The bands are read off the real odds, so they cannot drift from the rules.
 */
export function riskBand(unit: Unit, action = 'read'): string {
  const odds = exposureOdds(unit, action);
  // Said plainly when it is actually nothing. "Barely any risk" for an action
  // that carries none is a small lie, and the one rung that is free is worth
  // being able to recognise at a glance.
  if (odds <= 0) return 'no risk';
  return (RISK_BANDS.find((b) => odds < b.under) ?? RISK_BANDS[RISK_BANDS.length - 1]).label;
}

/**
 * A tally of what agents actually did, for probes. Section 136.
 *
 * **Counted here rather than read off the log or the board afterwards.** The
 * first probe asked how many towns were on file at the end of a game and got
 * 0.71, which cannot tell a spy that read one town forty times from one that
 * read forty towns once -- `readings` is keyed by city, so re-reading the same
 * gate every turn files one entry. And the log is a 400-entry window on a
 * 300-turn game, so counting incidents from it is counting the end of the game.
 *
 * Nothing in the game reads this. It is off to one side on purpose.
 */
/**
 * Section 197: the town each agent abroad chose last turn, by unit id.
 *
 * Instrument state, not game state -- no rule reads it, nothing is saved from
 * it, and `resetSpyWants` clears it between a probe's games so unit ids from
 * one game cannot answer for another. It lives beside `SPY_TRACE` rather than
 * inside it because that object is all numbers and is zeroed key by key.
 */
export const SPY_WANTS: Record<number, number> = {};

export function resetSpyWants(): void {
  for (const k of Object.keys(SPY_WANTS)) delete SPY_WANTS[Number(k)];
}

/**
 * Section 210: which towns each side has ever read, as opposed to how often.
 *
 * **`SPY_TRACE.read` cannot answer the question 210 asks.** Raising
 * `SPY.travelWeight` makes a near town win the sort, so reads can rise while
 * the agent re-reads the same two towns next door for the rest of the game --
 * more reports, less of the map. Coverage and volume come apart exactly where
 * this section pushes, and nothing in the harness could tell them apart: the
 * **fifth** time a pre-registered read has gone looking for a column that does
 * not exist, and the second caught before the run.
 *
 * Keyed `owner|cityId`, and outside `SPY_TRACE` for the reason `SPY_WANTS` is:
 * that object is all numbers by rule and the probes zero it generically.
 */
export const SPY_COVERAGE: Record<string, number> = {};

export function resetSpyCoverage(): void {
  for (const k of Object.keys(SPY_COVERAGE)) delete SPY_COVERAGE[k];
}

/** Distinct towns this side has read at least once, over the whole game. */
export function townsCovered(owner: number): number {
  const prefix = `${owner}|`;
  return Object.keys(SPY_COVERAGE).filter((k) => k.startsWith(prefix)).length;
}

/**
 * Successful reads this side made, which is coverage's numerator.
 *
 * `SPY_TRACE.read` is every side's reads at once, so it cannot be divided by
 * one side's coverage -- the mistake `a-census-rots-as-branches-are-added` is
 * about, in its other form: a ratio of two numbers counted over different
 * populations.
 */
export function readsBy(owner: number): number {
  const prefix = `${owner}|`;
  let n = 0;
  for (const [k, v] of Object.entries(SPY_COVERAGE)) if (k.startsWith(prefix)) n += v;
  return n;
}

export const SPY_TRACE = {
  attempts: 0,
  read: 0,
  missed: 0,
  caught: 0,
  /** Sweeps run, and disguises seen through. Slice 4. */
  swept: 0,
  found: 0,
  /**
   * Section 201: which gate in `searchFrom` refuses, one counter per
   * `continue`.
   *
   * The shipped game runs **27,119 sweeps for 57 finds** over the 24 games in
   * `tools/out/spyprobe.txt` -- 0.21% each, 2.38 finds a game. A rate that low
   * usually means the thing never reaches the roll, so these exist to say so
   * before anybody touches `SPY.finds`.
   *
   * **Those are not the numbers this section was opened on.** 199 read
   * 17,543 sweeps for 8 finds, 0.046%, off the same filename -- a copy written
   * at section 184 with twelve commits touching `spying.ts`, `ai.ts`,
   * `unseen.ts` and `disguise.ts` after it. The figures above are this
   * section's re-run of those same 24 seeds. Section 203 cites the corrected
   * rate too, in the arms docblock of `tools/sweep.run.test.ts`, so this is
   * the one place the stale one survived.
   *
   * They partition `gateCandidates`, which counts every foreign unit the loop
   * examined:
   *
   *     gateCandidates = gateRange + gateKnown + gatePlain
   *                    + gateUnseen + gateOdds + (finds made here)
   *
   * `sweepRefused` is outside that: a `searchFrom` call that never swept
   * because the unit had no moves, which is not a gate but is worth knowing
   * apart from a sweep that found nothing.
   */
  gateCandidates: 0,
  /** Outside the searcher's sight radius. */
  gateRange: 0,
  /** This side has already seen through them -- the juniors got there first. */
  gateKnown: 0,
  /** Neither disguised nor hidden: nothing to see through. */
  gatePlain: 0,
  /** Hidden on an unlit tile, or disguised and not visible. */
  gateUnseen: 0,
  /** Reached the roll and lost it. The only gate `SPY.finds` can move. */
  gateOdds: 0,
  /** Calls that never swept at all, for want of a move. */
  sweepRefused: 0,
  /**
   * Section 203: the roll in `searchFrom`, split by which ladder priced it.
   *
   * Section 201 counted 137 rolls over 24 games, 57 of them won, and read
   * 41.6% against `SPY.finds` 0.40. **That was one number over two ladders.**
   * A disguised agent is priced by `findOdds` off `SPY.finds` (0.40, cap
   * 0.85); a hidden one by `unseenOdds` off `UNSEEN.finds` (0.20, cap 0.60).
   * A blend of the two landing near either base is luck, and an arm that
   * moves one of them cannot be read against a total that mixes both.
   *
   * Only the rolls are split here. The finds already are: `found` is the
   * total and `UNSEEN_TRACE.foundBySearch` is the hidden half of it, so the
   * dressed half is the difference and a third counter would be a fourth
   * place for the same fact to go stale.
   */
  rollDressed: 0,
  rollHidden: 0,
  /** Sabotage: tried, works wrecked, agents taken at them. Slice 5. */
  wrecks: 0,
  wrecked: 0,
  lostAtWorks: 0,
  /** Of those wrecks, the ones against something that would end the game. */
  wreckedEndings: 0,
  /**
   * What the other side's agent abroad actually *did* with each of its turns.
   *
   * Added because two rounds of fixing what I thought was wrong moved the
   * readings from 1.21 a game to 1.42, which is the measurement saying my
   * theory was wrong twice. A zero explains nothing; count the branches.
   */
  turnRead: 0,
  turnWrecked: 0,
  turnWalked: 0,
  turnStuck: 0,
  turnNoTarget: 0,
  turnFresh: 0,
  /**
   * Section 196: the four rungs the census was missing.
   *
   * It was written in slice 5, when the ladder was wreck-read-sweep-walk, and
   * four rungs were built on top of it afterwards without being added here --
   * so the six counters above never summed to the agent's turns and a share of
   * them meant nothing. Section 195 asked how often sabotage takes the turn
   * before either gold sink is reached, and that question needs the whole
   * denominator. See [[check-it-exists-before-fixing-it]] in spirit: the
   * number was not missing, the turns it was a share *of* were.
   */
  turnBought: 0,
  turnTurned: 0,
  turnIncited: 0,
  turnGossiped: 0,
  /**
   * Section 197: **why** it could not get there, which `turnStuck` cannot say.
   *
   * 196 measured that a third of the agent's turns on one seed set end at
   * `turnStuck`, and that is two conditions wearing one counter: either every
   * tile of the ring around the town it chose is occupied or water
   * (`turnRingFull`), or there is a free tile and `routeTo` finds no way to it
   * (`turnNoRoute`). The two want opposite fixes, so they are counted apart
   * before anything is built. `turnRingFull + turnNoRoute === turnStuck` is
   * also a check on the split.
   *
   * `wantRepeat` and `stuckSameWant` ask the other half of the question: an
   * agent that re-chooses the same unreachable town every turn is stuck
   * *forever*, which is a bug; one that shuffles between targets is merely
   * slow. `stuckMiles` is the distance to the town it chose, summed over the
   * stuck turns, because a town across deep water looks different from one
   * behind a queue of units.
   *
   * The town each agent chose last turn lives in `SPY_WANTS`, outside this
   * object on purpose: `tools/spyprobe.run.test.ts` zeroes every key of
   * `SPY_TRACE` generically, so a field that is not a number does not belong
   * in here. `tsc` caught that, which is the argument for the split.
   */
  turnRingFull: 0,
  turnNoRoute: 0,
  /**
   * And why there was no route, which decides the size of the fix.
   *
   * `costFnFor` blocks a path on seen units and explored foreign cities as
   * well as on water, so a routing failure is two things: a town on another
   * landmass, which `landmasses()` can rule out for nothing, or a town on this
   * one with something in the way, which only retiring the want can fix.
   */
  noRouteOffLand: 0,
  noRouteBlocked: 0,
  /**
   * Section 199: of the `turnNoTarget` turns, the ones spent watching home.
   *
   * An overlay on `turnNoTarget` and not a row beside it -- the branch counts
   * both, because the question is what share of an idle turn became a useful
   * one, and that is only legible against the idle total.
   */
  noTargetWatched: 0,
  /**
   * Section 209: of the `turnNoTarget` turns, the ones spent getting on a boat.
   *
   * Four counters because the branch has four outcomes and three of them look
   * identical from outside: `asked` is turns where something across the water
   * was worth crossing for, `waited` is turns `seekPassage` spent walking to a
   * hull or standing by for one, `noHull` is turns the request stood with no
   * carrier built yet, and `yielded` is turns an agent stood down because a
   * settler or another agent was already in the queue.
   *
   * `asked` is the denominator the section lives or dies by. 199's mistake was
   * reading a destination without reading whether anybody arrived; `landed`
   * lives in `ai/naval.ts` at the unload, because `ships.ts` cannot import
   * this file without closing the cycle `combat.ts` already opens.
   */
  crossAsked: 0,
  crossWaited: 0,
  crossNoHull: 0,
  crossYielded: 0,
  /** Section 209: agents actually put ashore on another landmass. */
  crossLanded: 0,
  /**
   * Section 212: what the build planner was asked, and what it did about it.
   *
   * **These are yard decisions, not side-turns, and the names say so.**
   * `wantedHere` runs once per city with a free yard, so a side with eight
   * towns asks eight times a turn and a side with one asks once. Dividing
   * `strandedYards` by games or by turns would be section 196's mistake in its
   * other form -- a share of a denominator nobody counted.
   * The column that decides is `strandedHeld`, which is the only one of the
   * three where the lever changed an answer.
   */
  /** Yard decisions at which the rule was consulted at all. */
  strandedAsked: 0,
  /** Of those, the ones where no foreign town was reachable from our ground. */
  strandedYards: 0,
  /**
   * Of those, the ones where the lowered target **suppressed a build** that
   * `aiWants` would have left standing.
   *
   * Section 203 shipped a lever whose reach was one agent in twenty and
   * measured as nothing for that reason alone; section 207's index skipped
   * 98.9% of its comparisons and bought nothing. So the reach figure is
   * counted here before any arm is paid for, and if `strandedHeld` is near
   * zero there is no sweep to run.
   */
  strandedHeld: 0,
  /** Section 211: reports a doubled agent filed for the side that bought it. */
  doubleFed: 0,
  /**
   * Section 199: and what those turns did, which is the only thing that makes
   * coming home worth anything.
   *
   * `watchOurOwnGround` returns void, so these are read as the difference
   * `swept` and `found` make across the call. `swept` is short of
   * `noTargetWatched` by the turns it spent *walking* home rather than looking,
   * and `found` is the whole case for the section: a sweep that never catches
   * anybody is a turn wasted more tidily than before.
   */
  noTargetSwept: 0,
  noTargetFound: 0,
  wantRepeat: 0,
  stuckSameWant: 0,
  stuckMiles: 0,
  /**
   * Slice 6: offers made, taken, taken for later, and refused.
   *
   * Counted from the day the rung was built rather than after a measurement
   * came back zero, which is the one thing this session cost most to learn.
   */
  /** Slice 7: times an agent spent the day listening. */
  asked: 0,
  /** Slice 8: words put in wrong ears, taken, and caught at. */
  incites: 0,
  incitesTook: 0,
  incitesCaught: 0,
  offers: 0,
  offersTaken: 0,
  offersLater: 0,
  offersRefused: 0,
  goldSpentBuying: 0,
  /** Section 184: offers made for a town, towns bought, offers refused. */
  townOffers: 0,
  townsBought: 0,
  townOffersRefused: 0,
  goldSpentOnTowns: 0,
};

/** What a reading tells you about a city. */
export interface CityReading {
  city: string;
  size: number;
  /** What it is building, by name, or null for a standing choice. */
  building: string | null;
  /** How many units are standing in it. */
  garrison: number;
  /**
   * How much defence is standing in it, counted the way the attacker counts it.
   *
   * The number with teeth. Everything else in a reading is for the player to
   * read; this is the one an empire can *plan* off, and it is deliberately the
   * same arithmetic `nearestEnemyTarget` does when it can see the gate, so a
   * report and a pair of eyes say the same thing about the same town.
   */
  held: number;
  /** The strongest thing in it, by name, or null for an empty town. */
  strongest: string | null;
  /** Buildings already up, by name. */
  standing: string[];
  /**
   * The thing this side wins with, named, and how far along it is here.
   *
   * **Named rather than called "their ending".** That label told a player
   * nothing: it is a word this game uses about itself, not about anything on
   * the board. The Demonic Portal is a thing you can picture, worry about and
   * march on, which is the entire reason to have sent a spy.
   */
  greatWork: { name: string; begun: boolean; parts: number } | null;
}

/** Whether this unit is close enough to a town to do anything to it. */
export function canReach(unit: Unit, city: City): boolean {
  return distance(unit.x, unit.y, city.x, city.y) <= SPY.reach;
}

/** Whether this unit could read this city, and why not. */
export function canRead(unit: Unit, city: City): { ok: boolean; reason?: string } {
  if (!SPY.enabled || !unitType(unit.type).spy) {
    return { ok: false, reason: 'Only a spy reads a town.' };
  }
  if (city.owner === unit.owner) {
    return { ok: false, reason: 'You may simply look at your own towns.' };
  }
  if (unit.moves <= 0) return { ok: false, reason: 'No movement left this turn.' };
  if (distance(unit.x, unit.y, city.x, city.y) > SPY.reach) {
    return { ok: false, reason: 'Too far away to see anything worth reporting.' };
  }
  return { ok: true };
}

/** The chance this unit gets a reading, by rank. */
export function readOdds(unit: Unit): number {
  return Math.min(0.98, SPY.reads + unit.rank * SPY.readsPerRank);
}

/** The chance a failure by this unit is noticed, by rank. */
export function noticeOdds(unit: Unit): number {
  return Math.max(0.05, SPY.noticed - unit.rank * SPY.noticedPerRank);
}

export type ReadOutcome =
  | { kind: 'read'; reading: CityReading }
  | { kind: 'missed' }
  /** `wore` is whether it was in a disguise at the moment it was noticed. */
  | { kind: 'caught'; wore: boolean };

/**
 * Read a town, and spend the turn doing it.
 *
 * The turn goes whatever happens: standing about a rival's gate looking
 * interested is the whole of the action, and it is not something that can be
 * half done and walked away from.
 */
export function readCity(state: GameState, unit: Unit, city: City): ReadOutcome {
  if (!canRead(unit, city).ok) return { kind: 'missed' };
  SPY_TRACE.attempts++;
  unit.moves = 0;
  unit.order = 'none';

  if (withRng(state, (rng) => rng.chance(readOdds(unit)))) {
    awardXp(state, unit, SPY.xpRead);
    SPY_TRACE.read++;
    // Section 210: and *which* town, so volume and coverage can be told apart.
    // Counted on the successful read and nowhere else -- an attempt that failed
    // taught the reader nothing about this town, so it is not covered by it.
    const key = `${unit.owner}|${city.id}`;
    SPY_COVERAGE[key] = (SPY_COVERAGE[key] ?? 0) + 1;
    const reading = readingOf(state, city);
    remember(state, unit.owner, city, reading);
    // Section 211: and again for whoever bought this agent. **The owner's file
    // is written first and is not touched** -- a double does not lie to the
    // side it works for, it reports to two. The buyer's coverage is counted
    // too, so 210's column tells the truth about where these reports came
    // from: their home ground, which is the whole case for the rung.
    if (unit.doubledTo !== undefined && unit.doubledTo !== unit.owner) {
      remember(state, unit.doubledTo, city, reading);
      const fedKey = `${unit.doubledTo}|${city.id}`;
      SPY_COVERAGE[fedKey] = (SPY_COVERAGE[fedKey] ?? 0) + 1;
      SPY_TRACE.doubleFed++;
    }
    return { kind: 'read', reading };
  }

  // Failed. Whether anybody noticed is a second roll, and it is the one that
  // matters: a quiet failure is a wasted turn, and a noticed one is the only
  // way the other side ever learns whose spy this was.
  if (!withRng(state, (rng) => rng.chance(noticeOdds(unit)))) {
    awardXp(state, unit, SPY.xpQuietFailure);
    SPY_TRACE.missed++;
    return { kind: 'missed' };
  }

  SPY_TRACE.caught++;
  const wore = uncover(unit, city.owner);
  adjustStanding(state, unit.owner, city.owner, SPY.caught);
  const them = state.players[unit.owner]?.name ?? 'Somebody';
  log(
    state,
    `Somebody was caught taking an interest in ${city.name}. They were ${them}'s.`,
    'bad',
    city.owner,
    undefined,
    [city.x, city.y],
  );
  log(
    state,
    `Our agent at ${city.name} was noticed. They know whose it was.`,
    'bad',
    unit.owner,
    undefined,
    [city.x, city.y],
  );
  return { kind: 'caught', wore };
}

/**
 * Looking along the eyeline for somebody who is not what they appear to be.
 *
 * **The counter to slice 1**, and the reason a disguise is a gamble rather than
 * a free pass. Until now a lie could only be broken by walking into it: a fight
 * uncovered a spy to whoever was in it, which meant the only way to find an
 * agent was to attack something that turned out to be one. This is the
 * deliberate version -- a spy of your own, standing still, paying attention.
 *
 * Three things it is careful about:
 *
 * **It can only find what it can see.** Asked through `seenBy`, the same
 * question everything else asks, so fog and burrowing still hide people.
 * Searching is attention, not omniscience.
 *
 * **Rank tells on both sides.** A searcher is better at looking and a hider is
 * better at being looked at, so the roll is the difference between them. A
 * green agent sweeping for a veteran is the worst version of this and should
 * be.
 *
 * **The side that is found is not told.** Being uncovered is permanent and
 * per-viewer, so what you have won is that *you* know and they do not -- they
 * will walk that agent somewhere believing it still passes. That is the whole
 * prize, and telling them would hand most of it back. It is not a breach of
 * the rule that a victim learns something was done to them: nothing was done
 * to them. They were looked at.
 */
export function canSearch(unit: Unit): { ok: boolean; reason?: string } {
  if (!SPY.enabled || !unitType(unit.type).spy) {
    return { ok: false, reason: 'Only a spy knows what to look for.' };
  }
  if (unit.moves <= 0) return { ok: false, reason: 'No movement left this turn.' };
  return { ok: true };
}

/** The chance this searcher sees through this hider, by the ranks of both. */
export function findOdds(searcher: Unit, hider: Unit): number {
  const edge = (searcher.rank - hider.rank) * SPY.findPerRank;
  return Math.max(SPY.findFloor, Math.min(SPY.findCap, SPY.finds + edge));
}

export type SearchOutcome = { kind: 'found'; found: Unit[] } | { kind: 'nothing' };

/**
 * Spend the turn looking, and name whoever is seen through.
 *
 * Everything in sight is examined, not the first thing found: a sweep is a
 * sweep. Each one is its own roll, so two agents standing together are two
 * separate questions and finding one tells you nothing about the other.
 */
export function searchFrom(state: GameState, unit: Unit): SearchOutcome {
  if (!canSearch(unit).ok) {
    SPY_TRACE.sweepRefused++;
    return { kind: 'nothing' };
  }
  SPY_TRACE.swept++;
  unit.moves = 0;
  unit.order = 'none';

  const reach = unitType(unit.type).sight;
  const found: Unit[] = [];
  const lit = state.players[unit.owner]?.visible;
  for (const other of state.units) {
    if (other.owner === unit.owner) continue;
    SPY_TRACE.gateCandidates++;
    // Section 201: **distance first, and that is a reordering.**
    //
    // `uncoveredBy` used to be asked before this one, which meant every
    // already-seen unit on the far side of the map was charged to the
    // already-uncovered gate -- the gate this section was built to suspect.
    // Every predicate between here and the roll is pure, so their order is
    // free; only the roll has to stay last, because it spends the RNG. So
    // they now run cheapest-and-most-basic first, which is also the order
    // that makes the counters mean what their names say.
    if (distance(unit.x, unit.y, other.x, other.y) > reach) {
      SPY_TRACE.gateRange++;
      continue;
    }
    if (other.uncoveredBy?.includes(unit.owner)) {
      SPY_TRACE.gateKnown++;
      continue;
    }
    // Section 138: one loop, two tiers, two different rolls.
    //
    // A disguised agent is **seen and misread**, so the usual sight rules
    // apply -- `seenBy` says yes and a disguise does not make somebody visible
    // through fog. A hidden one is **not seen at all**, so asking `seenBy`
    // would refuse every single one of them and the high tier would be
    // unfindable by the one thing built to find it. What it needs instead is
    // the tile to be lit, which is the half of `seenBy` that is about the map
    // rather than about the unit.
    const unseenHere = hiddenFrom(other, unit.owner);
    if (!unseenHere && !isDisguised(other)) {
      SPY_TRACE.gatePlain++;
      continue;
    }
    if (unseenHere) {
      if (!lit?.[idx(other.x, other.y, state.width)]) {
        SPY_TRACE.gateUnseen++;
        continue;
      }
    } else if (!seenBy(state, other, unit.owner)) {
      SPY_TRACE.gateUnseen++;
      continue;
    }
    const odds = unseenHere ? unseenOdds(unit, other) : findOdds(unit, other);
    // 203 counts the roll by which ladder priced it; 201 counts the refusal.
    // Both, and in this order, so `rollDressed + rollHidden` is every roll
    // reached and `gateOdds` is the share of them lost -- which makes the two
    // sections' counters each other's cross-check:
    //
    //     rollDressed + rollHidden = gateOdds + finds made here
    if (unseenHere) SPY_TRACE.rollHidden++;
    else SPY_TRACE.rollDressed++;
    if (!withRng(state, (rng) => rng.chance(odds))) {
      SPY_TRACE.gateOdds++;
      continue;
    }
    uncover(other, unit.owner);
    // Section 204, and only when a probe is watching: this is the one find
    // route the section is about. An attack uncovers too (`resolveCombat`),
    // and so do five of the rungs, but a find made by *searching* is the only
    // one where being seen through happened before anything else did.
    noteFound(state, other, unit.owner, unseenHere ? 'hidden' : 'dressed');
    awardXp(state, unit, SPY.xpRead);
    SPY_TRACE.found++;
    if (unseenHere) UNSEEN_TRACE.foundBySearch++;
    found.push(other);
  }

  if (found.length > 0) {
    log(
      state,
      found.length === 1
        ? 'One of the figures out there is not what it has been pretending to be.'
        : `${found.length} of the figures out there are not what they have been pretending to be.`,
      'good',
      unit.owner,
      undefined,
      [unit.x, unit.y],
    );
  }
  return found.length > 0 ? { kind: 'found', found } : { kind: 'nothing' };
}

/**
 * File the report, so the empire can plan off it after the spy has walked away.
 *
 * The player gets this as a dialog they read and remember themselves. An AI
 * cannot read a dialog, so for it the same information has to be *written
 * down* -- and it is written down for the player's empire too, so the two sides
 * are keeping the same kind of file rather than one of them being given a
 * private sense.
 */
function remember(state: GameState, viewerId: number, city: City, reading: CityReading): void {
  const side = state.players[viewerId];
  if (!side) return;
  (side.readings ??= {})[city.id] = { turn: state.turn, held: reading.held };
}

/**
 * What this side last heard about a town, if it is still worth acting on.
 *
 * Null for a town nobody has read, and for a report old enough to be a rumour.
 * Callers get the choice of believing it or not; nothing here decides.
 */
export function lastReading(
  state: GameState,
  viewerId: number,
  cityId: number,
): { turn: number; held: number } | null {
  if (!SPY.enabled) return null;
  const filed = state.players[viewerId]?.readings?.[cityId];
  if (!filed) return null;
  return state.turn - filed.turn <= SPY.remembers ? filed : null;
}

/** Everything a reading reports, gathered off the city as it stands. */
function readingOf(state: GameState, city: City): CityReading {
  const garrison = unitsAt(state, city.x, city.y);
  const strongest = garrison.reduce<Unit | null>((best, u) => {
    if (!best) return u;
    return unitType(u.type).defense >= unitType(best.type).defense ? u : best;
  }, null);
  const owner = state.players[city.owner];
  // `isEndingPiece`, not `endingPart`. The first version counted only the
  // lesser works, so a town with the Portal itself standing in it reported
  // nothing of the sort under way -- the one reading worth the whole feature.
  const parts = city.buildings.filter((b) => isEndingPiece(BUILDINGS[b])).length;
  const kind = owner ? endingFor(owner.faction) : null;
  const works = kind ? endingWorks(kind) : [];
  return {
    city: city.name,
    size: city.size,
    building: city.producing.kind === 'unit'
      ? unitType(city.producing.id).name
      : city.producing.kind === 'building'
        ? (BUILDINGS[city.producing.id]?.name ?? null)
        : null,
    garrison: garrison.length,
    // Only the unit on the gate itself, which is what `nearestEnemyTarget`
    // counts when it can see one. A report that counted the whole district
    // would make every read town look harder than a seen one.
    held: (() => {
      const guard = garrison.find((u) => u.x === city.x && u.y === city.y);
      return guard ? unitType(guard.type).defense * headcount(guard) : 0;
    })(),
    strongest: strongest ? unitType(strongest.type).name : null,
    standing: city.buildings.map((b) => BUILDINGS[b]?.name ?? b),
    greatWork:
      owner === undefined || works.length === 0
        ? null
        : {
            name: works[works.length - 1].name,
            begun: owner.endingBegunAt !== undefined,
            parts,
          },
  };
}

/**
 * The two advances both gold sinks are waiting on, in the order they chain.
 *
 * Named rather than derived, unlike `missingAgentTech` -- the flag an advance
 * grants is not something the tech table can be asked for by shape, and
 * `turning` is tested by name in `canBuyTown` and `canTurn` already.
 */
export const SINK_PAIR = ['someone-elses-business', 'everyone-has-a-price'];

/**
 * A side's research priorities, with section 195's reordering applied and
 * section 231's addition taken back out when its lever is off.
 *
 * The pair is lifted out and spliced back in at `SPY.aiListAt`, keeping its
 * own order, so the licence still follows the key -- one entry later, not
 * eighty turns later. Off (`null`) this returns the list it was given, and the
 * identity is what `control()` relies on.
 *
 * **The `ENDING_LIST` filter runs first, before the splice**, which matters
 * and is tested: `SPY.aiListAt` is an index into the list, so dropping two
 * entries after the splice would move the sink pair relative to everything
 * below it and the control arm would differ from the shipped game in a second
 * way. Filtering first means the control arm reproduces the list exactly as it
 * stood before this section, which is the only thing that makes it a control.
 *
 * This is the one chokepoint both readers go through -- `chooseResearch` and
 * the tech-tree generator -- so the lever does not need to be repeated.
 *
 * **`faction` is required, and `null` has to be written out.** Section 232's
 * hoist needs to know whose road it is, and an optional parameter would mean a
 * caller that forgot it quietly got the unhoisted list -- a special case
 * outliving the caller it was written for, which is a mistake this repo has
 * already paid for once. Required, `tsc` names every reader that has to
 * decide; `null` is for a synthetic list belonging to nobody, and says so.
 *
 * Section 232's hoist runs **last**, after the splice, so its index counts
 * positions in the list the AI really walks -- the same frame
 * `docs/TECH_TREE.md` prints.
 */
export function researchOrder(priority: string[], faction: FactionId | null): string[] {
  const given = ENDING_LIST.enabled
    ? priority
    : priority.filter((id) => !ENDING_LIST.ids.includes(id));
  const at = SPY.aiListAt;
  if (at === null) return hoistEndingRoad(given, faction);
  const rest = given.filter((id) => !SINK_PAIR.includes(id));
  const ours = SINK_PAIR.filter((id) => given.includes(id));
  const where = Math.max(0, Math.min(at, rest.length));
  return hoistEndingRoad([...rest.slice(0, where), ...ours, ...rest.slice(where)], faction);
}

/**
 * The next advance to study on the way to an agent, or null if it has one.
 *
 * Read off the tech table rather than named, so a tree edit cannot leave this
 * pointing at nothing -- the same construction as `missingExorcismTech`.
 *
 * **It walks the chain, which the first version did not.** `mapmaking` ->
 * `someone-elses-business` is two steps, and a helper that returns only the
 * unlock can be answered with *nothing researchable right now*: the branch
 * looks for it in `researchableTechs`, does not find it, and falls through --
 * so the rule would have fired only on the last step, for a side that had
 * already got itself most of the way there by accident. Found by a test that
 * expected the rule to change what a fresh side studies and measured it
 * changing nothing.
 *
 * So this returns the first advance on the path whose own prereqs are all
 * known, which is the one a side can actually start today. The 55-shield tier
 * has its own advance and this deliberately does **not** ask for it: an agent
 * is an agent for both sinks' purposes.
 */
export function missingAgentTech(player: Player): string | null {
  const unlock = TECHS.find(
    (t) =>
      !player.techs.includes(t.id) &&
      t.units.some((u) => {
        const def = UNIT_TYPES[u];
        return def?.spy && def.faction === player.faction && !def.hidden;
      }),
  );
  if (!unlock) return null;

  // Depth-first to the first step that is open now. The tree is small and
  // acyclic; `seen` is there so a malformed edit cannot hang a turn.
  const seen = new Set<string>();
  const firstOpen = (id: string): string | null => {
    if (seen.has(id)) return null;
    seen.add(id);
    const def = TECHS.find((t) => t.id === id);
    if (!def || player.techs.includes(id)) return null;
    for (const p of def.prereqs) {
      if (player.techs.includes(p)) continue;
      const deeper = firstOpen(p);
      if (deeper) return deeper;
      return null;
    }
    return id;
  };
  return firstOpen(unlock.id);
}

/**
 * Whether this side should drop what it is researching and go and learn it.
 *
 * Three conditions, and each one is doing work:
 *
 * - **the rule is on** and espionage is on at all;
 * - **it is sitting on a hoard** (`SPY.aiHoard`), because a side with no gold
 *   has nothing for an agent to spend and this would then be a research
 *   reordering for everybody, which section 164 argued against;
 * - **it has no agent**, counted as units and not as the advance, so a side
 *   that knows the advance and has lost its agents is not re-researching
 *   something it already has.
 *
 * `missingAgentTech` being null closes the loop: once it is learned, this
 * returns false for ever and the personality list takes over again.
 */
export function wantsAnAgentBadly(state: GameState, player: Player): boolean {
  if (!SPY.enabled || !SPY.ai || !SPY.aiResearches) return false;
  if (player.gold < SPY.aiHoard) return false;
  const haveOne = state.units.some(
    (u) => u.owner === player.id && unitType(u.type).spy,
  );
  return !haveOne && missingAgentTech(player) !== null;
}
