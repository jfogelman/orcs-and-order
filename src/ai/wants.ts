import type { BuildingDef } from '../model/buildings';
import type { GameState, Player, ProductionItem, Unit } from '../model/types';
import type { UnitTypeDef } from '../model/units';
import { unitType } from '../model/units';
import { allUnitsOf } from '../sim/ships';
import { unlockedUnits } from '../sim/research';
import { BURROW, burrows } from '../sim/burrow';
import { SPY, SPY_TRACE } from '../sim/spying';
import { anyApproachable } from './reach';
import { UNSEEN, goesUnseen } from '../sim/unseen';
import { DISPERSAL, REFORM_SITES, dispersingSide, reformBuildings } from '../sim/dispersal';
import {
  EXORCISM,
  couldExorcise,
  exorcistOf,
  exorcistsOf,
  faceAnUnbound,
} from '../sim/exorcism';

function agentsOf(state: GameState, player: Player): number {
  return allUnitsOf(state, player.id).filter((u: Unit) => unitType(u.type).spy).length;
}

/**
 * Section 212: how many agents this side wants, which is `SPY.aiWants` unless
 * it cannot walk an agent to anybody.
 *
 * Section 198's option 3, and the one place in this arc where the payoff is
 * **hammers rather than reports**. Options 1 and 2 gave the stranded turn
 * somewhere to go and both measured nothing; this one declines to buy the
 * turns. That the espionage half is worth nothing on these maps is the
 * argument *for* it.
 *
 * Three things this deliberately does not do:
 *
 * - **It never raises the want.** `Math.min` against `aiWants`, so a
 *   mis-set lever can only ever buy fewer agents than the shipped game does.
 * - **It does not disband.** A side that is already at `aiWants` when the last
 *   reachable town goes under water keeps the agents it paid for; the want is
 *   met and nothing more is built. Taking units away from a side because a
 *   build rule changed its mind is a different and much ruder feature.
 * - **It leaves the expensive agent alone.** The `unseen-agent` want below
 *   gates on `SPY.aiWants`, which a stranded side now never reaches, so the
 *   high tier stops being wanted as a consequence rather than as a second
 *   rule. That is the intended behaviour and not an oversight.
 *
 * The counters are named for yard decisions because that is what they count:
 * `wantedHere` runs once per city with a free yard. `strandedHeld` is the only
 * one of the three that says the lever changed an answer, and it is the one to
 * read before paying for an arm.
 */
function agentsWanted(state: GameState, player: Player): number {
  const stranded = SPY.strandedWants;
  if (stranded === undefined) return SPY.aiWants;
  SPY_TRACE.strandedAsked++;
  if (anyApproachable(state, player.id)) return SPY.aiWants;
  SPY_TRACE.strandedYards++;
  const want = Math.min(stranded, SPY.aiWants);
  const have = agentsOf(state, player);
  // **And only if a yard could actually have offered one.** A stranded side
  // that has not learned the advance was never going to build an agent, so
  // counting it here would be section 211's overstated counter again -- that
  // one read six times the reach it had, and it read that way for a whole PR.
  // `wantedHere` would have tagged this decision `blocked`, not `live`.
  const could = unlockedUnits(player).some((u) => u.spy);
  if (could && have >= want && have < SPY.aiWants) SPY_TRACE.strandedHeld++;
  return want;
}

/**
 * Things a side should keep a couple of, that nothing else will ever ask for.
 *
 * **This list exists because the same bug has been found four times.**
 * `chooseProduction` ranks units on strength, health and price and buildings
 * on gold, science, defence and a barracks. Anything whose reason to exist is
 * none of those is, by every number the chooser reads, the worst thing in the
 * yard -- forever, in every city, on every map.
 *
 * | section | the thing | what it measured before the fix |
 * |---|---|---|
 * | 125 | Burrower-caste | 0.2 built a game; the sweep arms were identical |
 * | 136 | the spy | no attack at all, so the worst soldier buildable |
 * | 138 | the unseen agent | a Skulker at nearly twice the price |
 * | 152 | the reform sites | 0 of 12 games ever had one standing |
 *
 * Every one was found by a probe **after shipping**, and every fix was the
 * same four lines pasted into `chooseProduction` with a fresh comment
 * explaining the same thing. Section 154 asked for the class to be retired
 * rather than the fifth instance fixed, and this is that: the want is
 * declared next to the rule it belongs to, and the chooser reads the list.
 *
 * **What this does not do is notice.** A new mechanic with no entry here is
 * still invisible to the AI; what has changed is that adding one is a
 * declaration rather than an edit to the chooser, and that the four existing
 * ones are in one place where a fifth is an obvious omission. The test that
 * guards it asserts every want is reachable, not that the list is complete --
 * no test can know about a rule nobody wrote down.
 */
export interface StandingWant {
  /** For tests and for reading a trace; never shown to a player. */
  id: string;
  /**
   * Whether this side is playing with the rule on and should want the thing.
   *
   * Carries the lever's own `enabled` and `ai` switches, because a want for a
   * mechanic that is switched off would have the chooser build it anyway.
   */
  when: (state: GameState, player: Player) => boolean;
  /** How many the side already has, counted across the whole empire. */
  have: (state: GameState, player: Player) => number;
  /** How many it should keep. Read each time, so a sweep can move it. */
  target: (state: GameState, player: Player) => number;
  /** Which of the things this city is offered satisfies the want. */
  pick: (offered: Offered) => ProductionItem | null;
}

/** What a city can build this turn, ships already removed. */
export interface Offered {
  units: UnitTypeDef[];
  buildings: BuildingDef[];
}

const unit = (def: UnitTypeDef | undefined): ProductionItem | null =>
  def ? { kind: 'unit', id: def.id } : null;

const building = (def: BuildingDef | undefined): ProductionItem | null =>
  def ? { kind: 'building', id: def.id } : null;

/**
 * In the order they are asked, which is the order they were added except where
 * a comment says otherwise. A want that returns something stops the search, so
 * this is a priority list and not a set.
 */
export const STANDING_WANTS: StandingWant[] = [
  {
    // Section 125. Two, and a small number on purpose: a Burrower hides,
    // crosses what cannot be walked round, and swings harder coming up out of
    // the ground, and the chooser can see none of those. By the numbers it is
    // a Soldier-caste costing three quarters again as much.
    id: 'burrower',
    when: () => BURROW.ai && BURROW.enabled,
    have: (state, player) => allUnitsOf(state, player.id).filter((u: Unit) => burrows(u)).length,
    target: () => BURROW.aiWants,
    pick: (offered) => unit(offered.units.find((u) => burrows({ type: u.id }))),
  },
  {
    // Section 136. One: a second spy reads the same towns the first one does.
    id: 'spy',
    when: () => SPY.ai && SPY.enabled,
    have: (state, player) => agentsOf(state, player),
    // Section 212: `SPY.aiWants` unless this side cannot reach anybody.
    target: (state, player) => agentsWanted(state, player),
    // The cheap one, explicitly. Once section 138's advance is known both
    // tiers are offered, and taking whichever happens to be first would have
    // the chooser spending fifty-five shields on its *first* agent, in a yard
    // that is usually also the yard that should be building the garrison.
    pick: (offered) =>
      unit(offered.units.find((u) => u.spy && !u.hidden) ?? offered.units.find((u) => u.spy)),
  },
  {
    // Section 138. A want of its own rather than a larger `SPY.aiWants`,
    // because the two tiers are not interchangeable and the chooser cannot
    // tell them apart: by every number it reads a Nobody is a Skulker that
    // costs very nearly twice as much, so a shared want would buy two
    // Skulkers every time and the high tier would sit in the tree unbuilt.
    //
    // One, and only once the side already has its cheap agents: the expensive
    // one is a thing you add to a programme, not a thing you start with.
    id: 'unseen-agent',
    when: () => UNSEEN.ai && UNSEEN.enabled,
    have: (state, player) =>
      allUnitsOf(state, player.id).filter((u: Unit) => unitType(u.type).spy && goesUnseen(u)).length,
    target: (state, player) =>
      allUnitsOf(state, player.id).filter((u: Unit) => unitType(u.type).spy).length >= SPY.aiWants
        ? UNSEEN.aiWants
        : 0,
    pick: (offered) => unit(offered.units.find((u) => u.hidden)),
  },
  {
    // Section 152. `chooseProduction` ranks buildings on gold, science,
    // defence and a barracks, and a Retrieval Circle carries none of those --
    // by every number that function reads it is fifty-five shields of
    // nothing. The first Unbound probe measured 0 of 12 games with a reform
    // site ever standing, which means every spirit that fell was lost and the
    // faction was its stat line, which is deliberately nobody's own.
    //
    // **Last of the four, which is where section 152 put it**, and worth a
    // note because its own comment reads as though it should be first: it
    // says the site belongs "ahead of the riots and the endings below", and
    // it is -- all four of these are. It was never ahead of the diggers and
    // the spies, and moving it here would be a balance change wearing a
    // refactor's clothes.
    /**
     * The one unit that can end them, on the one map where that matters.
     * Section 164.
     *
     * `UNBOUND_PLAN.md` makes exactly one promise about the faction --
     * *"there is always a hard counter (exorcism), so 'hard to kill' never
     * quietly becomes 'impossible to kill'"* -- and section 164 measured that
     * promise having **no instance in a played game**: an exorcist killed
     * **0 of 1535** of their units in twelve, was on the board for 7% of
     * turns, and was **never once adjacent to a spirit.**
     *
     * Two links were broken and this is the second. The first is research,
     * fixed in `chooseResearch`, which situationally takes the advance when
     * there is an Unbound on the map. This is the build: the Hive learned
     * `caste-warden` in one game of twelve and built a Warden in **none**,
     * which is this file's whole reason for existing said a fifth time.
     *
     * Guarded on an Unbound actually being in the game, because the answer
     * costs an advance and a soldier and against nobody it is a tax.
     */
    id: 'exorcist',
    when: (state, player) => faceAnUnbound(state, player) && !!exorcistOf(player.faction),
    have: (state, player) => exorcistsOf(state, player.id).length,
    target: () => EXORCISM.aiWants,
    pick: (offered) => {
      const who = offered.units.find((u) => couldExorcise(u.id));
      return unit(who);
    },
  },
  {
    /**
     * A doorway that is open when it is needed. Section 163.
     *
     * Asked **before** `reform-site` below and falling through to it, which is
     * the whole shape of the fix: build the Totem where one can be built at
     * all, and the Circle where one cannot. `pick` returns null when this yard
     * does not offer a Totem, and `wantedHere` moves on.
     *
     * Last-but-one rather than first, so the three wants above it keep the
     * priority section 154 gave them. Only the two reform wants are ordered
     * against each other here.
     *
     * Why a second want rather than a bigger `aiWants`: the two buildings are
     * not interchangeable and a single count cannot say so. See
     * `DISPERSAL.aiWantsTotem` for the twelve games that measured it --
     * briefly, the door was open a third of the time in general and **never**
     * at the moment a spirit fell, because their own soldiers were standing
     * in it.
     */
    id: 'reform-doorway',
    when: (_state, player) => DISPERSAL.ai && DISPERSAL.enabled && dispersingSide(player),
    have: (state, player) =>
      reformBuildings(state, player.id).filter((c) =>
        c.buildings.includes(REFORM_SITES[0]),
      ).length,
    target: () => DISPERSAL.aiWantsTotem,
    pick: (offered) => building(offered.buildings.find((b) => b.id === REFORM_SITES[0])),
  },
  {
    id: 'reform-site',
    when: (_state, player) => DISPERSAL.ai && DISPERSAL.enabled && dispersingSide(player),
    have: (state, player) => reformBuildings(state, player.id).length,
    target: () => DISPERSAL.aiWants,
    pick: (offered) => {
      // The Totem first where both are offered, which `reform-doorway` above
      // now asks for outright; this stays as the tie-break for the *second*
      // site. A Circle only works while nothing stands in its town, so it is
      // the one this side can afford early rather than the one it wants.
      const sites = offered.buildings.filter((b) =>
        (REFORM_SITES as readonly string[]).includes(b.id),
      );
      return building(sites.find((b) => b.id === REFORM_SITES[0]) ?? sites[0]);
    },
  },
];

/**
 * The first standing want this city can do something about, if any.
 *
 * Order is priority: the first want that is short and can be satisfied here
 * wins, and the rest are not asked. A want that is short but not offered
 * anything in this yard falls through to the next, which is what lets a side
 * with one Hive and no Totem still build its garrison.
 */
/**
 * Section 193: which standing want was live, and whether the yard could answer
 * it.
 *
 * `PRODUCTION_TRACE` records the step that *answered*, which cannot tell a
 * want that was satisfied from a want that was live and unanswerable -- both
 * read as some later step having answered. The three hoarding sides field
 * **1.17 to 1.38 agents against a `SPY.aiWants` of 2** (section 183), and the
 * two sinks built for section 154's item 1 both need an agent abroad, so the
 * question is which of these it is:
 *
 * | tag | what it means |
 * |---|---|
 * | `off` | `when()` is false: the rule is switched off for this side |
 * | `met` | already has as many as it wants |
 * | `live` | wants one, and the yard offered one -- answered here |
 * | `blocked` | **wants one, and the yard had nothing to offer** |
 *
 * `blocked` is the one worth counting. For the spy it means the advance is not
 * known yet, because `buildOptions` offers only `unlockedUnits`, and every
 * faction's cheap agent arrives on one 60-beaker advance
 * (`someone-elses-business`).
 */
export const WANT_TRACE: { on: boolean; counts: Record<string, number> } = {
  on: false,
  counts: {},
};

function note(player: Player, id: string, tag: string): void {
  if (!WANT_TRACE.on) return;
  const key = `${player.faction}|${id}|${tag}`;
  WANT_TRACE.counts[key] = (WANT_TRACE.counts[key] ?? 0) + 1;
}

export function wantedHere(
  state: GameState,
  player: Player,
  offered: Offered,
): ProductionItem | null {
  let answer: ProductionItem | null = null;
  for (const want of STANDING_WANTS) {
    if (!want.when(state, player)) {
      note(player, want.id, 'off');
      continue;
    }
    if (want.have(state, player) >= want.target(state, player)) {
      note(player, want.id, 'met');
      continue;
    }
    const item = want.pick(offered);
    // Every want is tagged on every pass, including the ones after the first
    // answer -- the loop used to stop at the first item and so would the
    // counting, which would read "nobody else wanted anything" as a fact about
    // the sides rather than about the return.
    note(player, want.id, item ? 'live' : 'blocked');
    if (item && !answer) answer = item;
  }
  return answer;
}
