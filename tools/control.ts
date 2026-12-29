/**
 * The game as it actually ships, as a function every measurement can call.
 *
 * This lived inside `sweep.run.test.ts` as a local `control()`, which meant the
 * sweeps played the shipped game and **the probes did not**. One lever was
 * enough to matter: `RUINS.aiOdds` ships at 0.4 and every sweep since section
 * 123 has measured it at 0.25, so every probe was running a game where all
 * three sides were markedly more cautious about attacking a ruin. Section 125's
 * ladder probe and ladder sweep then disagreed about the sign, which is how it
 * was found.
 *
 * A probe that contradicts a sweep should be a finding about the game, never a
 * finding about which file you ran it from. One definition, imported by both.
 */
import { AI_TUNING, PERSONALITIES, PRODUCTION_TRACE, ROAD_TRACE } from '../src/ai/ai';
import { WANT_TRACE } from '../src/ai/wants';
import { CALM, POSTING } from '../src/sim/city';
import { DOMINANCE } from '../src/sim/turn';
import { TRADE } from '../src/sim/trade';
import { PILLAGE } from '../src/sim/roads';
import { POSTS } from '../src/sim/posts';
import { SPECIALS } from '../src/model/terrain';
import { ALT_VICTORY, ENDING_FOCUS, ENDING_HOIST, ENDING_LIST } from '../src/sim/endings';
import { GOBLIN_SCOUT } from '../src/model/units';
import { NAVAL } from '../src/ai/naval';
import { INTIMIDATE, LEGION, RAIDER_TIERS } from '../src/sim/wilds';
import { RUINS } from '../src/sim/ruins';
import { HIVE_ENDING, HIVEKIN } from '../src/sim/hivekin';
import { BUILD_ORDER, ENDING_ROAD } from '../src/sim/research';
import { ARRIVALS } from '../src/sim/arrivals';
import { TECHS_BY_ID } from '../src/model/techs';
import { PREY } from '../src/sim/barbarians';
import { PEACE, STANDING, TRIBUTE } from '../src/sim/diplomacy';
import { CONTACT } from '../src/sim/contact';
import { NEGOTIATION } from '../src/model/factions';
import { DISGUISE } from '../src/sim/disguise';
import { SPY } from '../src/sim/spying';
import { SABOTAGE } from '../src/sim/sabotage';
import { TURNING } from '../src/sim/turning';
import { GOSSIP } from '../src/sim/gossip';
import { INCITE } from '../src/sim/incite';
import { BRIBE } from '../src/sim/bribery';
import { SETTLERS, applySettlerCosts } from '../src/sim/founding';
import { HIVE_WORKS } from '../src/sim/hivekin';
import { DIPLOMACY_AI } from '../src/ai/diplomacy';
import { NEW_GAME } from './sweep';
import { FOLLIES } from '../src/sim/follyEffects';
import { TERRAFORM } from '../src/sim/terraform';
import { AUTO_TILES } from '../src/sim/city';

/** The Horde's research list as it stands, kept so an arm can put it back. */
const HORDE_LIST = [...PERSONALITIES.orc.techPriority];

export const control = () => {
  CALM.base = 6;
  PERSONALITIES.orc.targetCities = 5;
  PERSONALITIES.human.targetCities = 6;
  AI_TUNING.calmBuildAhead = 1;
  AI_TUNING.calmRateAtLimit = 1;
  AI_TUNING.buildRoads = true;
  AI_TUNING.citiesPerRoadWorker = 4;
  // Section 177: and the road-crew budget counting the unit that digs, which
  // shipped on 216 games. Pinned here, like every lever above, or a later
  // probe measures a game that is not the one that ships.
  AI_TUNING.roadBudgetByWork = true;
  AI_TUNING.guardTheGold = true;
  POSTING.enabled = false;
  SPECIALS.chance = 0.06;
  SPECIALS.rules = true;
  SPECIALS.ruleTiles = true;
  TRADE.enabled = true;
  PILLAGE.enabled = true;
  AI_TUNING.pillage = true;
  POSTS.enabled = true;
  AI_TUNING.buildPosts = true;
  // Back to the quiet game for section 102: the baseline it has to beat is
  // section 101's Posting table, which was measured without raiders.
  NEW_GAME.barbarians = false;
  NEW_GAME.world = 'continent';
  NEW_GAME.difficulty = 'normal';
  // Seat 0 is the Horde, which is what every measurement in this project has
  // been taken with. A probe that wants somebody else sets it after calling
  // this, and says so.
  NEW_GAME.playerFaction = undefined;
  // Section 125: what the Hive arrives with, named here rather than left to
  // the harness putting the levers back. The arms below are about the bar they
  // swing at, and an arm that silently depends on a default it does not state
  // is the shape of mistake this file's own rule is against.
  // **Set, not assumed.** This was missing, and section 136's hive-seat probe
  // found it the hard way: an arm that turned emergence off leaked into every
  // arm after it, including one that was supposed to be today's game, and two
  // rows of the table came back byte-identical for what should have been two
  // different measurements. Section 59's rule is "every arm sets every knob",
  // and `control()` is where the knobs nobody is asking about get set.
  HIVEKIN.enabled = true;
  // Section 136: the ending priced by when they arrived. On is the shipped
  // game; off is section 125's flat six hundred, which is identical for every
  // Hive that emerges in its own window and differs only for an early one.
  HIVE_ENDING.scaled = true;
  // Section 161: the multiplier on the Hive's ending price. 1 is the shipped
  // game, which charges 735-915 rather than the six hundred in `buildings.ts`.
  HIVE_ENDING.works = 1;
  // Section 171: every faction's road to its ending advance at its shipped
  // length. All five pinned rather than only the Hive's, because the open
  // question in section 169 is explicitly two-directional -- lengthen one road
  // or shorten three -- and an arm that shortens the Unbound's must inherit a
  // Hive that was not left long by the arm before it.
  for (const f of Object.keys(ENDING_ROAD)) ENDING_ROAD[f] = 1;
  // Section 174: the production step counter off, and its tally emptied. Off
  // because it is instrumentation and a probe that wants it says so; emptied
  // because the counts are module state and would otherwise pool across two
  // arms of the same run and read as one.
  // Section 176: both halves of the build-choice fault at the game as
  // measured. Pinned here rather than left to the arms, because the control
  // arm has to be the shipped game and these are two independent switches.
  BUILD_ORDER.cheapest = true;
  AI_TUNING.keepBuilding = false;
  // Section 190: the ordering arm, pinned off. The shipped game asks the
  // garrison step first for every town, whatever the side holds.
  AI_TUNING.firstTownExpandsFirst = false;
  // Section 192: the clearance check counts every town, Hives included, since
  // the arm. A future `as shipped` arm will NOT reproduce section 188's: the
  // game changed here, and that is the point.
  HIVEKIN.clearOfCountsHive = true;
  PRODUCTION_TRACE.on = false;
  for (const k of Object.keys(PRODUCTION_TRACE.counts)) delete PRODUCTION_TRACE.counts[k];
  // Section 177: and the road-crew counter, for the same two reasons.
  ROAD_TRACE.on = false;
  for (const k of Object.keys(ROAD_TRACE.counts)) delete ROAD_TRACE.counts[k];
  // Section 193: and the standing-want counter, for the same two reasons.
  WANT_TRACE.on = false;
  for (const k of Object.keys(WANT_TRACE.counts)) delete WANT_TRACE.counts[k];
  // Section 136: and the Hive opens able to build a fighter, as both empires
  // always have. Pinned here so an arm that is not asking about it inherits
  // the shipped game rather than whatever the previous arm left behind.
  (TECHS_BY_ID['first-hivekin'] as { units: string[] }).units = ['grub', 'worker', 'fodder'];
  (TECHS_BY_ID['caste-fodder'] as { units: string[] }).units = [];
  HIVEKIN.founders = 2;
  HIVEKIN.escort = 2;
  // Section 157: the escort is a shields budget now, and `escort` above is the
  // superseded count. Set here so the probes play the shipped arrival rather
  // than whatever an arm left behind -- which is the whole point of this file.
  HIVEKIN.escortShields = 40;
  // Section 179: the floor on escort bodies, which ships inert at 1.
  HIVEKIN.escortFloor = 1;
  // Section 160: the arrival order. Pinned here so a probe plays the shipped
  // order rather than whatever arm ran last, and so flipping the shipped
  // default is one edit in two files rather than a hunt.
  ARRIVALS.enabled = true;
  ARRIVALS.jitter = 8;
  ARRIVALS.shuffle = 'latecomers';
  NAVAL.enabled = true;
  NAVAL.overseasExtra = 3;
  NAVAL.crossFor = 1.2;
  NAVAL.beachhead = 1;
  // Section 220: the sea has taken the nearest known town since ships
  // existed, and the control is the game as it stands.
  NAVAL.softTarget = 0;
  // Section 220 slice 2: shipped on, so the control is on.
  NAVAL.onlyAtWar = true;
  // Section 221: carriers have always picked their targets one boat at a
  // time and landed the moment they arrived. Both off in the control.
  NAVAL.sharedTarget = false;
  NAVAL.rendezvous = 0;
  // Section 222: the beach has always been the one nearest the town, chosen
  // out of the six nearest coast tiles. Both off in the control.
  NAVAL.beachRoom = 0;
  NAVAL.beachWindow = 6;
  // Section 223: a warship shells the shore, and this ships **on** -- so the
  // control says 1, because the control is the game as played and not the game
  // as it was. The sweep's counterfactual arm is the one that turns it off.
  NAVAL.bombard = 1;
  // Section 224: a carrier that holds at the beach while its escort shells.
  // Off; a boat arrives and unloads in the same turn, which is the game as
  // played.
  NAVAL.escortHold = 0;
  // Section 225: pinned, because this file's whole purpose is that a probe and
  // a sweep play the same game, and dominance was still reading straight off
  // the module. `share` is the number section 225 says nobody has re-derived
  // since the built endings shipped.
  DOMINANCE.enabled = true;
  DOMINANCE.share = 0.75;
  DOMINANCE.turns = 10;
  RAIDER_TIERS.enabled = true;
  // Section 120 measured the chieftain's summons on and shipped them on, so a
  // control that left them off would be measuring a game nobody plays.
  RAIDER_TIERS.leader.summons = true;
  // Section 121's bellow, likewise on in the shipped game; the arms move it.
  INTIMIDATE.enabled = true;
  // Section 122: the Sunken Legion, and how often a due wave comes by sea.
  LEGION.enabled = true;
  LEGION.share = 0.2;
  // Section 123: ruins are a map feature rather than a raider one, so they are
  // on in the quiet game too -- which is the game this baseline measures.
  RUINS.enabled = true;
  RUINS.perLand = 100;
  RUINS.wardenDefence = 1;
  // **0.4, which is what the game ships.** This said 0.25 from the day ruins
  // landed: PR #126 added `aiOdds: 0.4` to `ruins.ts` and `RUINS.aiOdds = 0.25`
  // to the control in the same commit, the 0.25 being a leftover of the arm
  // that *lost*. So every sweep since has measured a game where the AI attacks
  // a thing standing in a doorway at one-in-four odds -- the behaviour section
  // 123 measured as costing the Horde fifteen games and then rejected.
  //
  // Paired comparisons survive it, since both arms had it. Absolute numbers do
  // not: anything quoted from a sweep before 2026-10-05 describes a game
  // nobody plays.
  RUINS.aiOdds = 0.4;
  RUINS.aiSeeks = true;
  RUINS.wardensStrike = false;
  RUINS.wardensHold = true;
  RUINS.soldiersOnly = true;
  // Section 120: what a band walks at. On in the shipped game; off is the old
  // rule, which is the arm this was measured against.
  PREY.enabled = true;
  PREY.town = 4;
  PREY.works = 3;
  PREY.mob = 3;
  PEACE.enabled = true;
  // Section 135: the standing between each pair, and meeting somebody. Pinned
  // here as the shipped game so an arm that is not asking about them inherits
  // them rather than whatever the previous arm left behind.
  STANDING.enabled = true;
  CONTACT.enabled = true;
  // Slice 3b: and the Hive comes to the table, which is the shipped game from
  // here on.
  NEGOTIATION.hivekin = true;
  // Section 136: spies exist and may lie about themselves. Pinned so an arm
  // not asking about them inherits the shipped game.
  DISGUISE.enabled = true;
  // And the other side builds one and walks it to somebody's gate. Pinned
  // for the same reason as the digger in section 125: a mechanic only the
  // player ever uses measures as no mechanic at all.
  SPY.enabled = true;
  SPY.ai = true;
  // Section 210: what the agent will walk for, and how long a report is worth
  // believing. **Pinned because neither was**, which is the leak section 158's
  // identity guard cannot see: an arm that moved either of these left it moved
  // for every arm after it in the same run, and no column would have said so.
  SPY.travelWeight = 1.5;
  SPY.remembers = 12;
  // Section 158: five sides, once each, which is the game every number in
  // this project was measured on. A twin is a lever like any other and an arm
  // that wants one must ask -- left unpinned, an arm that seated seven would
  // have left them seated for every arm after it in the run, and the identity
  // guard compares settings rather than outcomes so nothing would have said
  // so. Exactly the leak that made these two lines necessary.
  // Section 212: the shipped value since the 216-game run of 2026-12-23. It is
  // pinned rather than left alone for the usual reason -- an arm that turns the
  // rule off must not leave it off for every arm after it -- and pinning it at
  // the shipped 0 is what stops a sweep measuring a game nobody plays. Runs
  // before that date replayed with the rule off and no longer replay.
  SPY.strandedWants = 0;
  NEW_GAME.opponents = undefined;
  // The 300 in `gamestate.ts`. The screen scales its default for a crowded
  // game and the harness does not, so an arm that wants the longer clock has
  // to say so -- and one that does must not leave it set for the next arm.
  NEW_GAME.maxTurns = undefined;
  // Section 158: and the kinship term that only a twin can ever trigger. It
  // is pinned even though a five-sided game never reaches it, because an arm
  // that turns it off must leave it off for that arm alone.
  DIPLOMACY_AI.kinship = true;
  DIPLOMACY_AI.kin.human = { warmth: 0.45, sours: 0 };
  DIPLOMACY_AI.kin.orc = { warmth: 0.5, sours: 1.3 };
  DIPLOMACY_AI.soursBy = 200;
  // Section 194: the situational research branch, and the hoard that triggers
  // it. Pinned to the shipped values so an arm that is not asking about them
  // inherits the game rather than the previous arm.
  SPY.aiResearches = false;
  SPY.aiHoard = 200;
  // Section 195: the espionage pair is walked from position 5 in every list,
  // which is what shipped after the 324-game ladder. `null` is the written
  // order, the game as it was before, and an arm wanting that has to say so.
  SPY.aiListAt = 5;
  // Section 198: the agent still chooses towns it cannot walk to, which is
  // 34% and 19% of its turns on the two seed sets. Off, and **not awaiting an
  // arm** -- this comment said it was for seven days after section 199
  // cancelled the arm, and section 208 is the cleanup.
  SPY.reachableWants = false;
  // Section 199: and when it has nothing it can walk to, it stands still
  // rather than watching our own ground. Off, because watching our own ground
  // is worth nothing: 4,155 such sweeps across sections 199 and 208 caught
  // **nobody**, on both seed sets, at one agent abroad and at two. The three
  // arms were cancelled rather than run and the cancellation holds. See the
  // note on `SPY.comesHome` for the mechanism.
  SPY.comesHome = false;
  // Section 209: and the destination 208 left standing -- a boat. Off until an
  // arm says what it does, which this time is a live question and not a
  // cancelled one: `landed` is the read, and it has never been measured.
  // Implies `reachableWants`, so an arm must set both.
  SPY.crosses = false;
  SPY.crossStaleness = 2;
  // Slice 5: and agents wreck what somebody is building, both sides.
  SABOTAGE.enabled = true;
  SABOTAGE.ai = true;
  // Slice 6: and agents buy somebody else's soldiers.
  TURNING.enabled = true;
  TURNING.ai = true;
  // Slice 7: and agents ask towns what they think of their neighbours.
  GOSSIP.enabled = true;
  GOSSIP.ai = true;
  // Slice 8: and agents set towns talking against their own rulers.
  INCITE.enabled = true;
  INCITE.ai = true;
  // Section 184: and agents buy towns outright. Pinned the day the rule was
  // written, levers and all -- section 59's omission is the one mistake this
  // file exists to stop, and SPY itself was missing from here for two slices.
  BRIBE.enabled = true;
  BRIBE.ai = true;
  // Section 188: settler prices, pinned onto the unit table. A no-op on the
  // shipped game -- every figure is what the creature table already says --
  // and the reason it exists is that `UNIT_TYPES` is module state shared by
  // every game in a run, so an arm that moved a price without this would leak
  // into the next arm.
  SETTLERS.wanderer = 25;
  applySettlerCosts();
  // **Pinned, and this is not decoration.** An arm that sets `BRIBE.floor = 1`
  // mutates the shared object, so without this line the *next* arm inherits
  // it and two arms silently become one. Section 59's omission, which is the
  // mistake this file exists to stop.
  BRIBE.floor = 4;
  // #144: the Hive has a full set of ordinary buildings.
  HIVE_WORKS.enabled = true;
  // Slice 4: and the AI reads the number and weighs how the war has gone.
  DIPLOMACY_AI.readsStanding = true;
  DIPLOMACY_AI.weighsTheWar = true;
  // Section 180: what a treaty carries is a share of the payer's purse rather
  // than a flat 25 or 30. Pinned whole, bands included, because the band is a
  // lever of its own and an arm that moves the share should not inherit a band
  // the previous arm widened.
  TRIBUTE.proportional = true;
  TRIBUTE.offers = 0.2;
  TRIBUTE.demands = 0.25;
  TRIBUTE.cap = 120;
  TRIBUTE.floor = 10;
  TRIBUTE.offersWhenOutmatched = 1.3;
  TRIBUTE.demandsWhenAhead = 0.8;
  GOBLIN_SCOUT.enabled = true;
  // Section 110's endings, at their shipping settings -- fifteen turns, not the
  // ten they were first measured at. Left at ten here, every arm since would have
  // been measuring a game nobody plays.
  ALT_VICTORY.enabled = true;
  ALT_VICTORY.portalTurns = 15;
  ALT_VICTORY.objectTurns = 15;
  // Section 230: the fourth situational branch in `chooseResearch` -- a side
  // with towns enough to build its works goes and learns how. **Off**, which
  // is what shipped: at a floor of three it ends every game in the fixture
  // search before turn 299, so it is inert until a sweep prices it. Pinned
  // anyway, because a lever left unpinned is a lever a probe and a sweep can
  // disagree about.
  ENDING_FOCUS.enabled = false;
  ENDING_FOCUS.afterList = true;
  ENDING_FOCUS.minCities = 3;
  // Section 231. On, which is the shipped game: the Wandering Folk's own
  // ending road is on their research list. Off reproduces every game played
  // before that section, which is what the control arm needs.
  ENDING_LIST.enabled = true;
  ENDING_LIST.ids = ['caravan-building', 'nowhere-left-but-up'];
  // Section 232. Rung 20 ships, measured over 324 games: a side's ending road
  // may not sink past position 20 of its own list. `null` is off and returns
  // the list untouched, which is what the control arm of the ladder needs.
  ENDING_HOIST.at = 20;
  // Section 111's follies ship too, so the game being measured has them.
  FOLLIES.enabled = true;
  AI_TUNING.sharedFollyFirst = true;
  PERSONALITIES.orc.techPriority = [...HORDE_LIST];
  // Section 112: terraforming ships, so the game being measured has it.
  TERRAFORM.enabled = true;
  // And a city at its content limit stops chasing food, which is what keeps it.
  AUTO_TILES.spareFoodAtLimit = true;
};

