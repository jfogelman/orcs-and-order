import { BUILDINGS, BUILDING_IDS } from '../model/buildings';
import type { BuildingDef } from '../model/buildings';
import { TECHS } from '../model/techs';
import type { BuiltEnding, City, FactionId, GameState, Player, ProductionItem } from '../model/types';
import { contenders, log, playerCities } from './gamestate';

/**
 * Section 110: the two joke endings, and the first way to win a game on purpose
 * that is neither conquest nor outlasting the clock.
 *
 * Built the way a Civilization tech victory is built. One advance at the far end
 * of each tree unlocks **three works**: two that may stand in any city, and a
 * final one -- the Demonic Portal or the Mysterious Object -- that stands only in
 * a city holding one of the others, once both of them do. Each is one of a kind per empire,
 * none can be bought with gold, and:
 *
 * - **everybody is told the moment work begins**, not when it is finished;
 * - everybody is told as each work is finished, so progress can be watched;
 * - when the final work stands, its builder wins if it still holds that city
 *   `portalTurns` or `objectTurns` turns later;
 * - taking a city tears down whatever works are standing in it.
 *
 * The first version was a single capital build, and the Object was silent. It
 * ended seventeen games in thirty-one. Announcing it on completion changed almost
 * nothing -- sixteen -- because the war could not reach a capital in ten turns and
 * whoever finished first won. Three works, known from the start, turn a research
 * race into a production race the other side can watch and interrupt.
 */
export const ALT_VICTORY = {
  /**
   * Whether the endings exist at all. When off, the two advances are not
   * researchable and the works are not offered, so an arm with this off is the
   * game from before section 110 rather than a game with a dead branch in it.
   */
  enabled: true,
  /** Turns the Portal must stay open, in the Horde's hands, before it counts. */
  portalTurns: 15,
  /** Turns between the Object standing and somebody pressing the button. */
  objectTurns: 15,
};

/** The built roads out, named as the simulation has always named them. */
export type EndingKind = BuiltEnding;

/**
 * The ending this side is building towards, if it has one.
 *
 * Read off the buildings rather than branched on the faction. Three `=== 'orc'`
 * branches used to answer this question, each of them meaning "orc, else the
 * other one", and each of them would have quietly told the Hivekin they were
 * building a Mysterious Object.
 */
/**
 * What everybody is told the first time a work goes into production.
 *
 * A table rather than the two-branch `if` this was, which said "orc, else the
 * Kingdom's committee" and would have announced a Mysterious Object the first
 * time a Hive laid a foundation.
 */
const BEGUN: Record<EndingKind, { yours: string; theirs: (name: string) => string }> = {
  portal: {
    yours:
      'Work has begun towards a Demonic Portal, and somebody shouted about it, so everybody ' +
      'knows. Two works in any city, then the Portal itself in a city holding one of them.',
    theirs: (name) =>
      `${name} has begun work towards a Demonic Portal. Two lesser works come first, and ` +
      'the Portal will stand in a city holding one of them.',
  },
  object: {
    yours:
      'A committee has begun work towards the Mysterious Object. Everybody has been told it ' +
      'is coming. Nobody has been told what it does.',
    theirs: (name) =>
      `${name} has formed a committee about an object. Two lesser works come first, it will ` +
      'stand in a city holding one of them, and nobody there will say what it does.',
  },
  hive: {
    yours:
      'Work has begun towards a second Queen. Nobody in the Hive has remarked on it. Two ' +
      'works in any Hive, then the Shell itself in a Hive holding one of them.',
    theirs: (name) =>
      `${name} has begun growing a second Queen. Two lesser works come first, and the Shell ` +
      'will stand in a Hive holding one of them. They do not appear to think this is unusual.',
  },
  circle: {
    yours:
      'Work has begun towards the Circling Caravan. Nobody is entirely sure who agreed to ' +
      'it, and the schedule has been posted anyway. Two works in any settlement, then the ' +
      'Caravan itself where one of them stands.',
    theirs: (name) =>
      `${name} has begun work towards something called a Circling Caravan. Two lesser works ` +
      'come first, and it will stand where one of them does. Nobody has been able to get a ' +
      'straight answer about where it is going.',
  },
  party: {
    yours:
      'Work has begun towards the Spirit Party. Two works in any settlement, then the Party ' +
      'itself where one of them stands. Invitations are understood to be going out.',
    theirs: (name) =>
      `${name} has begun work towards something they are calling a Spirit Party. Two lesser ` +
      'works come first, and it will stand where one of them does. Everyone who has asked ' +
      'about it has been told they are very welcome.',
  },
};

export function endingFor(faction: FactionId): EndingKind | null {
  for (const b of Object.values(BUILDINGS)) {
    if (b.faction === faction && b.victory) return b.victory;
  }
  return null;
}

/** Whether a building is one of the works towards an ending. */
export function isEndingPiece(b: BuildingDef | undefined): boolean {
  return !!(b?.victory || b?.endingPart);
}

/** Which ending a work belongs to. */
export function endingKindOf(b: BuildingDef): EndingKind | null {
  return b.victory ?? b.endingPart ?? null;
}

/** Every work towards one ending, the lesser ones first and the final one last. */
export function endingWorks(kind: EndingKind): BuildingDef[] {
  const works = BUILDING_IDS.map((id) => BUILDINGS[id]).filter((b) => endingKindOf(b) === kind);
  return [...works.filter((b) => !b.victory), ...works.filter((b) => b.victory)];
}

/** The final work standing in a city, if there is one. */
export function endingIn(city: City): BuildingDef | null {
  for (const id of city.buildings) {
    const b = BUILDINGS[id];
    if (b?.victory) return b;
  }
  return null;
}

/** Whether a city holds any work towards an ending. */
export function hasEndingPiece(city: City): boolean {
  return city.buildings.some((id) => isEndingPiece(BUILDINGS[id]));
}

/** Whether this empire has its final work standing somewhere. */
export function endingBuilt(state: GameState, playerId: number): boolean {
  return playerCities(state, playerId).some((c) => endingIn(c) !== null);
}

/** Whether a work stands in any of this empire's cities. */
export function workStanding(state: GameState, playerId: number, id: string): boolean {
  return playerCities(state, playerId).some((c) => c.buildings.includes(id));
}

/**
 * Whether a side with towns enough to build its works goes and learns how.
 * Section 230.
 *
 * **The sixth situational branch in `chooseResearch`, and the reason it is a
 * branch rather than a list entry.** Section 230 measured what gates an
 * ending, and it is not the price of the road: on the held-out set the Unbound
 * learn 14.7 advances a game against the Wandering Folk's 17.4, with the same
 * 44 eliminations per 108, on a road of 1035 against 700 -- and reach their
 * ending advance 52% of the time against 18%. The poorer side on the longer
 * road gets there three times as often.
 *
 * What differs is where each side's own `techPriority` asks for it: the Hive
 * 3rd of 32, the Unbound 20th of 30, the Kingdom 27th of 30, the Horde 30th of
 * 35, and the Wandering Folk **not at all** -- their list names neither
 * `nowhere-left-but-up` nor `caravan-building`, the stop before it. They reach
 * it only when the list runs out and the cheapest-available fallback climbs to
 * the dearest advance on their tree, which is why section 229's near-maximal
 * discount on that road bought nothing and why `circle` endings are **0 in 216
 * games** while the Unbound took theirs 10 times.
 *
 * Jeremy's ruling of 2026-12-27, given both options: the branch, not two more
 * list entries. Five sections running have found a hand-kept list stale --
 * 125, 142, 152, 164, 194 -- and this reads the `ending` flag, the same field
 * `techCost` reads for `ENDING_ROAD`, so a sixth faction is covered the day it
 * has an ending rather than the day somebody remembers.
 *
 * **It fires for every side**, which is also his ruling and is what the other
 * three situational branches do. The Hive is unaffected either way, since its
 * list asks 3rd; the Kingdom's and the Horde's endings move substantially
 * forward, and that is the part the sweep has to price.
 *
 * **It ships off**, and where it is asked is now the live question rather
 * than the floor: see `afterList`. In front of the list it was measured over
 * 324 games and refused; below the list it reaches a side only as often as
 * that side's list runs dry, which is the arm `SWEEP_FOCUS` now holds.
 */
export const ENDING_FOCUS = {
  /**
   * Whether the branch exists. A mutable object in the style of `DOMINANCE`
   * and `BEAKERS_PER_TRADE` so an arm can switch it without a stashed edit,
   * which is section 59's rule.
   *
   * **Off until a sweep prices it**, which is what section 221 did with both
   * of its levers. The 324-game run of the in-front-of-the-list version is in
   * `afterList` below; it was refused on its own pre-registered secondary.
   *
   * The cheap instrument on both versions is `tests/fixtures.test.ts`, which
   * searches twenty-five seeds for a game reaching turn 299 with both original
   * empires still standing. It separates them completely:
   *
   * | | seeds tried | reaches turn 299 | run |
   * |---|---|---|---|
   * | off | 1 | yes, the first one | 35s |
   * | on, in front of the list | **all 25** | **none** | 255s |
   * | on, below the list | 1 | yes, the first one | 39s |
   *
   * Measured all three ways rather than assumed: a red fixture after a change
   * is not evidence the change caused it until the baseline is run, and a
   * green one is not evidence of nothing until the other arm is. Two of the
   * three late fixtures still drift below the list, so the rule does change
   * games -- it does not abolish the long ones, which is exactly what
   * `RESEARCH_TRACE`'s 7-12% said it should do.
   *
   * **Refused in both positions, so this stays off for good.** The below-the-
   * list version was measured over 216 games and is inert: `cir` 0 in all four
   * cells against the other version's 15 per 216, the Wandering road 16 to 23
   * of 64 survivors at p = 0.249, every other side flat to the integer and
   * turns identical in both arms. The rule reaches -- seven more survivors
   * learn the stop -- and not one of them builds.
   *
   * Position was the whole effect: it pays only where it preempts the list,
   * and preempting the list buys a different game. The code is kept with both
   * measurements on it rather than deleted, because the next section's cheaper
   * answer (`ENDING_LIST`, below) is the one the diagnosis actually pointed at
   * and this is what it is measured against.
   */
  enabled: false,
  /**
   * Towns a side must hold before it will drop what it is studying.
   *
   * **The gate, and the whole reason this is not simply "research your
   * ending".** The three works cost 800 to 1200 shields between them, and none
   * of them exists before the advance -- so works standing cannot be the
   * condition, and without any condition a one-town side about to be
   * eliminated spends its last forty turns on a 200-beaker advance it could
   * never have built. That is the mistake section 164 argued against in its
   * own terms: a research reordering for everybody, bought for nothing.
   *
   * Three, as a first number and **unmeasured**. Sides average 2.7 to 7.9
   * towns at the end of a game and the Wandering Folk 3.4, so three is near
   * the bottom of the range rather than in the middle of it: it is meant to
   * exclude the side that is dying, not to make the rule rare. The dose is the
   * obvious thing to sweep, and section 229's lesson is that a lever wants a
   * dose-response rather than one arm.
   */
  /**
   * Whether the branch is asked **after** the priority list rather than in
   * front of it. Section 230, and the thing that section's whole arc comes
   * down to.
   *
   * In front of the list it is the fourth situational branch and it reaches
   * every side equally. Measured over 324 games: the Wandering ending went
   * from 0 of 108 to 15 of 216 (p = 0.005) and the game went with it -- points
   * endings 10 to 1, object 16 to 80, portal 3 to 37, the Kingdom up sixteen
   * games (p = 0.017), the Hive down four (p = 0.022), and fights down a fifth.
   * The pre-registered secondary was exactly that, so it was refused.
   *
   * Below the list it sits between a list that has run dry and the
   * cheapest-available fallback, and it reaches a side only as often as that
   * side's list runs dry. `RESEARCH_TRACE` measured that over 36 games:
   *
   * | side | share of decisions at the fallback |
   * |---|---|
   * | hivekin, unbound | 0-1% |
   * | orc | 2% |
   * | human | 4-5% |
   * | **wandering, games it survived** | **7-12%, 1.8 to 3.0 a game** |
   * | **wandering, games it was eliminated** | **0 on both sets** |
   *
   * So this position discriminates, which the other does not -- two to seven
   * times the reach on the one side whose list omits its ending -- and the
   * zero in the bottom row means it cannot spend a dying side's research
   * either. **True**, because that is the only version of this rule worth
   * measuring; `enabled` is what decides whether it runs at all.
   */
  afterList: true,
  minCities: 3,
};

/**
 * Whether a faction's own ending road may appear in its own research list.
 *
 * **The cheap answer section 230 spent two sweeps arriving at.** That section
 * asked why a side on a longer road reaches its ending advance less than half
 * as often as a poorer side on a shorter one, ruled out income, and found the
 * cause in the list: the Wandering Folk's `techPriority` named neither
 * `caravan-building` nor `nowhere-left-but-up`, so the only way they ever
 * reached their own ending was the cheapest-available fallback. Every other
 * faction's ending sits in its list -- the Hive's at effective 3 of 32
 * reaching 98-100% of the time, the Unbound's at 20 of 30 reaching 52%, the
 * Kingdom's at 27 of 30 reaching 62% -- and the Wandering Folk's was the one
 * omission.
 *
 * Section 230 then built `ENDING_FOCUS` to route *around* the list, and both
 * positions were refused: in front of it the branch rewrites the game, behind
 * it the branch is inert. So this section does the thing the diagnosis
 * pointed at in the first place and puts the two advances in the list, which
 * is a data change in `PERSONALITIES.wandering` and needs no branch at all.
 *
 * **`ids` exists so the sweep can take the change back out.** A data edit to
 * a personality list is invisible to the sweep's identity guard, which
 * fingerprints `LEVERS`; without a lever the control arm would have to be a
 * stashed edit, which is section 59's trap. Off, `researchOrder` filters these
 * ids out of whatever list it is handed, which reproduces the shipped game
 * before this section exactly -- and that identity is what `control()` and the
 * `as shipped` arm rely on.
 *
 * Named rather than derived from the `ending` flag, for the same reason
 * `SINK_PAIR` is: `nowhere-left-but-up` carries the flag but `caravan-building`
 * carries `anyone-parks`, and "the advances this section added to one list" is
 * not a shape the tech table can be asked for.
 */
export const ENDING_LIST = {
  enabled: true,
  ids: ['caravan-building', 'nowhere-left-but-up'],
};

/**
 * How deep a side is allowed to let its own ending road sink in its list.
 *
 * **Section 232, and the Horde is the case that prompted it.** Section 231
 * fixed the Wandering Folk by *naming* two advances their list never asked
 * for. The Horde's problem is the other one: every stop on their road is
 * listed and `somebody-knocked` is already placed deliberately -- "straight
 * after its own line's prerequisite", which section 110 measured and moved it
 * to -- and the road is the cheapest in the game bar the Hive's, 480 beakers
 * marked up against the Kingdom's 1199. It still sits at 30 of 35, because
 * the *tail* of the road is interleaved with everything else:
 *
 * | their road | list position |
 * |---|---|
 * | The Meaning of Orc | 4 |
 * | To Be An Orc | 9 |
 * | Axes | 11 |
 * | **Axes Make You Crazy** | **24** |
 * | **The Dead are Messed Up** | **29** |
 * | **Somebody Knocked** | **30** |
 *
 * Twelve advances and 1065 beakers between position 11 and 24, four more and
 * 482 between 24 and 29. So the question this lever asks is not "is it
 * listed" but "how deep may it sink", and unlike section 231's on-or-off that
 * is a dose with a ladder.
 *
 * **General rather than scoped to the Horde, which was Jeremy's ruling.** A
 * faction-scoped version would be a special case written for one caller, and
 * the Kingdom (27 of 30) and the Unbound (20 of 30) have the same shape --
 * it would be rebuilt for them later. The cost of generality is the guard:
 * section 231 could say "four sides provably flat" and this cannot, so the
 * read is the whole field.
 *
 * **Rung 20 ships, measured over 324 games across three arms.** `null` is off:
 * `researchOrder` returns the list untouched, which is the identity the arm's
 * control cell relies on. The ladder, per 108 games pooled over both seed sets:
 *
 * | Horde | off | **20** | 14 |
 * |---|---|---|---|
 * | `road`, of survivors | 31/75 | **51/80**, p = 0.0063 | 60/72, p = 2.1e-07 |
 * | `works` | 0.8 / 0.5 | **1.3 / 1.0** | 1.5 / 1.3 |
 * | `por`, their ending | 4 | **16**, p = 0.0083 | 21, p = 0.00044 |
 * | wins | 8 | **17**, p = 0.087 | 22, p = 0.0096 |
 *
 * Every column rose at 20 and rose further at 14 on both sets independently,
 * which is the dose-response the arm was built to show. The pre-registered
 * refusal did not fire: Kingdom wins are 32 -> 29 -> 32 (p = 0.76, p = 1.0)
 * even though the Kingdom moves four stops at 20 and five at 14.
 *
 * **Why 20 and not 14, which measured better.** At 20 only the Horde and the
 * Kingdom move a stop at all, so the other three sides are a guard in their
 * own right, and they read as pure redistribution (Hive 26 -> 23, Wandering
 * 12 -> 9, Unbound 15 -> 13; p = 0.75, 0.65, 0.84). At 14 all of them but the
 * Hive move stops, the Horde pays about a quarter of its army and a tenth of
 * its advances for the extra effect, and the run's one directional cost sits
 * on the Wandering Folk -- 12 -> 6 wins and `cir` 11 -> 5 (p = 0.22, p = 0.19),
 * on the side section 231 had just taken from 4 to 12. Inside chance, but not
 * worth buying five more Horde wins with when 20 is free of it. Rung 14 is
 * kept in the sweep as the next rung up if the Horde needs more later.
 */
export const ENDING_HOIST = {
  /**
   * A **0-based index**, like `SPY.aiListAt` and for the same reason -- both
   * are used to slice the list, and one of them being a 1-based position
   * would be a bug waiting for whoever reads them side by side.
   * `docs/TECH_TREE.md` prints 1-based positions, so an `at` of 14 puts the
   * hoisted stops at the reference's 15 and down.
   */
  at: 20 as number | null,
};

/**
 * Every advance on the way to this side's ending, in dependency order.
 *
 * Read off the `ending` flag rather than a table of five roads, which is the
 * construction `missingEndingTech` and `exorcistOf` both use: a tree edit that
 * re-roots an ending keeps this right without anybody editing it. Free
 * advances are dropped -- a side begins the game holding them, so they are
 * never on a list and hoisting them would do nothing but shuffle.
 */
export function endingRoadIds(faction: FactionId): string[] {
  const goal = TECHS.find((t) => t.faction === faction && t.flags.includes('ending'));
  if (!goal) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string): void => {
    if (seen.has(id)) return;
    seen.add(id);
    const def = TECHS.find((t) => t.id === id);
    if (!def) return;
    for (const prereq of def.prereqs) walk(prereq);
    if (def.cost > 0) out.push(id);
  };
  walk(goal.id);
  return out;
}

/**
 * Pull the stops that sit deeper than `ENDING_HOIST.at` up to it.
 *
 * **Only the deep ones move, which was the other half of Jeremy's ruling and
 * is not a refinement.** Lifting the whole road would drag the Horde's three
 * early unit advances *down* from positions 4, 9 and 11, and this list's own
 * history is two separate cases of exactly that: `someone-elses-business`
 * placed high cost three seeds in twelve an army with one kind of fighter,
 * twice, and the army-composition test caught it both times. A hoist that
 * starves the army of weapons to buy an ending is the same mistake in a new
 * hat.
 *
 * The hoist runs **after** section 195's splice, so `at` counts positions in
 * the list the AI really walks -- the same frame `docs/TECH_TREE.md` prints
 * and the only one in which "30 of 35" means anything.
 */
export function hoistEndingRoad(list: string[], faction: FactionId | null): string[] {
  const at = ENDING_HOIST.at;
  if (at === null || faction === null) return list;
  const deep = endingRoadIds(faction).filter((id) => {
    const where = list.indexOf(id);
    return where >= 0 && where >= at;
  });
  if (deep.length === 0) return list;
  const rest = list.filter((id) => !deep.includes(id));
  const where = Math.max(0, Math.min(at, rest.length));
  return [...rest.slice(0, where), ...deep, ...rest.slice(where)];
}

/**
 * The next advance on the road to this side's own ending, or null.
 *
 * **It walks to the first step that is open now**, which is not a refinement.
 * `missingExorcismTech` returns the unlock whether or not its prerequisites
 * are in, and section 194 found what that costs: the branch looks for it in
 * `researchableTechs`, does not find it, and falls through -- so the rule
 * fires only for a side that has already got itself most of the way there by
 * accident. This is `missingAgentTech`'s walk, for that reason.
 *
 * Read off the `ending` flag rather than a table of five ids, which is the
 * same construction as `exorcistOf` and the point of the whole exercise.
 * Returns null once the advance is learned, which closes the loop: the
 * personality list takes over again and never hears about this.
 */
export function missingEndingTech(player: Player): string | null {
  const goal = TECHS.find((t) => t.faction === player.faction && t.flags.includes('ending'));
  if (!goal || player.techs.includes(goal.id)) return null;

  // Depth-first to the first open step. `seen` is there so a malformed tree
  // edit cannot hang a turn, exactly as in `missingAgentTech`.
  const seen = new Set<string>();
  const firstOpen = (id: string): string | null => {
    if (seen.has(id)) return null;
    seen.add(id);
    const def = TECHS.find((t) => t.id === id);
    if (!def || player.techs.includes(id)) return null;
    for (const p of def.prereqs) {
      if (player.techs.includes(p)) continue;
      return firstOpen(p);
    }
    return id;
  };
  return firstOpen(goal.id);
}

/**
 * Whether this side should drop what it is researching and go and learn its
 * ending. Section 230.
 *
 * Three conditions, each doing work, in `wantsAnAgentBadly`'s shape:
 *
 * - **the rule is on**, and the endings are on at all -- without the second a
 *   switched-off subsystem's advance is not in the tree, so this would be
 *   asking for something `researchableTechs` will never offer;
 * - **it holds `minCities` towns**, so a side that cannot build the works is
 *   not studying the way to them;
 * - **it has not learned the advance**, via `missingEndingTech`, which closes
 *   the loop for good once it has.
 *
 * Deliberately not conditioned on whether anybody else is close to winning.
 * That would need the AI to read other empires' works, which section 206 is
 * the standing argument against: a rule priced off knowledge the side has not
 * paid for.
 */
export function wantsItsEnding(state: GameState, player: Player): boolean {
  if (!ENDING_FOCUS.enabled || !ALT_VICTORY.enabled) return false;
  if (playerCities(state, player.id).length < ENDING_FOCUS.minCities) return false;
  return missingEndingTech(player) !== null;
}

/**
 * Whether this city may be offered this work.
 *
 * Everything else about a building is decided by `buildOptions`; this is only
 * what makes a work a work. One of a kind: not if it stands anywhere in the
 * empire, and not if another city is already building it. The final work only in
 * a city that holds one of the other two, and only once both of them stand.
 *
 * **Not the capital.** It was, and the capital is the one city an empire cannot
 * choose: a Horde capital that rioted Placated for forty-eight turns (seed 42) with
 * both lesser works standing and a thousand gold in the treasury, and the Portal,
 * which nowhere else could build, waited. A city that already holds a work is still
 * somewhere everybody has been told about.
 */
export function endingOffered(state: GameState, city: City, b: BuildingDef): boolean {
  if (!isEndingPiece(b)) return true;
  if (!ALT_VICTORY.enabled) return false;
  const mine = playerCities(state, city.owner);
  if (mine.some((c) => c.buildings.includes(b.id))) return false;
  if (mine.some((c) => c.id !== city.id && c.producing.kind === 'building' && c.producing.id === b.id)) {
    return false;
  }
  if (!b.victory) return true;
  const lesser = endingWorks(b.victory).filter((w) => !w.victory);
  return (
    lesser.some((w) => city.buildings.includes(w.id)) &&
    lesser.every((w) => workStanding(state, city.owner, w.id))
  );
}

/**
 * Shields this city's empire has already put into a work -- the one it is building
 * unless another is named -- or 0 for anything that is not a work.
 *
 * A work's shields are banked with the empire, not left in the city's box. Left in
 * the box, a Horde city that rioted halfway through switched to a temple or a
 * unit, the half-built work paid for it, and the work began again from nothing --
 * so the Horde learned its advance in 22 games of 31 and finished the works in
 * none. Banked, every shield put in stays put in, the way Civilization keeps a
 * wonder's progress when a city switches between wonders.
 */
export function workBanked(state: GameState, city: City, item: ProductionItem = city.producing): number {
  // Section 111's follies bank the same way.
  if (item.kind !== 'building' || !(isEndingPiece(BUILDINGS[item.id]) || BUILDINGS[item.id]?.folly)) return 0;
  return state.players[city.owner]?.worksBanked?.[item.id] ?? 0;
}

/**
 * Move a city's shield box into its empire's bank for the work it is building, and
 * finish the work when the bank covers it. Returns whether it finished; the
 * caller does everything a finished building needs. Anything over the cost goes
 * back in the box.
 */
export function bankWork(state: GameState, city: City, cost: number): boolean {
  const item = city.producing;
  if (item.kind !== 'building') return false;
  const owner = state.players[city.owner];
  const bank = (owner.worksBanked ??= {});
  bank[item.id] = (bank[item.id] ?? 0) + city.shields;
  city.shields = 0;
  if (bank[item.id] < cost) return false;
  city.shields = bank[item.id] - cost;
  delete bank[item.id];
  if (Object.keys(bank).length === 0) delete owner.worksBanked;
  return true;
}

/** An ending counting down, which everybody has been told about. */
export function endingOpen(city: City): boolean {
  return endingIn(city) !== null && city.endingSince !== undefined;
}

/** An open Portal in particular: the one ending with a mark on the map. */
export function portalOpen(city: City): boolean {
  return endingOpen(city) && endingIn(city)?.victory === 'portal';
}

/** Turns left before this city's ending lands, or null if it holds none. */
export function endingTurnsLeft(state: GameState, city: City): number | null {
  const built = endingIn(city);
  if (!built || city.endingSince === undefined) return null;
  // Section 146: a fourth road, and the same wait as every other. The works
  // are dearer for the Wandering Folk -- 1000 shields against the Hive's 800
  // -- and that is where their premium is paid, not in holding the place
  // longer once it stands.
  //
  // Section 225 corrected the figure. This said 600, which was section 125's
  // price and had already stopped being charged when this was written: section
  // 153's staggered arrival made turn ninety unreachable, so `hiveEndingScale`
  // was lerping it to 735-915, and section 161 then lifted the shipped price
  // to 800. The *point* of the comment survives all of that -- the Wandering
  // Folk pay in shields rather than in waiting -- but the gap it names is 1000
  // against 800-and-scaled, not 1000 against 600. `HIVE_ENDING` in
  // sim/hivekin.ts is the number that governs; this is a cross-reference and
  // should read as one.
  const wait =
    built.victory === 'portal' ? ALT_VICTORY.portalTurns : ALT_VICTORY.objectTurns;
  return Math.max(0, wait - (state.turn - city.endingSince));
}

/** Tell everybody, with a line for the builder and a line for everyone else. */
function tellEverybody(
  state: GameState,
  builder: number,
  ours: string,
  theirs: string,
  at: readonly [number, number] | undefined,
): void {
  for (const p of contenders(state)) {
    const mine = p.id === builder;
    // Section 124: cued, because this is the news the game most wants you to
    // have actually read. The interface decides what that means -- a sound,
    // and a dialog rather than a line in a log that scrolls.
    log(state, mine ? ours : theirs, mine ? 'good' : 'bad', p.id, 'ending', at);
  }
}

/** The moment a work is finished. Called from the city's production. */
export function pieceFinished(state: GameState, city: City, built: BuildingDef): void {
  const kind = endingKindOf(built);
  if (!kind) return;
  const owner = state.players[city.owner];
  const at = [city.x, city.y] as const;

  if (!built.victory) {
    const works = endingWorks(kind).filter((w) => !w.victory);
    const done = works.filter((w) => workStanding(state, city.owner, w.id)).length;
    const last = kind === 'portal' ? 'the Portal' : 'the Object';
    tellEverybody(
      state,
      city.owner,
      `${built.name} is finished in ${city.name}, ${done} of ${works.length}. ` +
        (done === works.length ? `Either city holding one can begin ${last}.` : 'One more work to go.'),
      `${owner.name} has finished ${built.name} in ${city.name}, ${done} of ${works.length} ` +
        `towards ${last}.`,
      at,
    );
    return;
  }

  city.endingSince = state.turn;
  if (built.victory === 'portal') {
    tellEverybody(
      state,
      city.owner,
      `The Demonic Portal in ${city.name} is open. Hold the city for ${ALT_VICTORY.portalTurns} ` +
        'turns and whatever is on the other side will be very grateful.',
      `${owner.name} has opened a Demonic Portal in ${city.name}. Take the city within ` +
        `${ALT_VICTORY.portalTurns} turns, or meet whatever comes through it.`,
      at,
    );
    return;
  }
  // Told that it exists, and where, and how long. Never told what it does.
  tellEverybody(
    state,
    city.owner,
    `The Mysterious Object is finished in ${city.name}. It has a button. Nobody knows what the ` +
      `button does. In ${ALT_VICTORY.objectTurns} turns somebody is going to find out.`,
    `Something large, grey and featureless has appeared in ${owner.name}'s ${city.name}, with ` +
      `a single button on top. Nobody there will say what it does. Taking the city within ` +
      `${ALT_VICTORY.objectTurns} turns seems wise.`,
    at,
  );
}

/**
 * Announce an ending that has begun, tear down works whose city has fallen, and
 * declare an ending that has landed.
 *
 * Run from `checkElimination`, below the guard for a game being played on, so a
 * game somebody has already won cannot be won again this way.
 *
 * **Only on the builder's own turn.** A final work is finished at the start of its
 * builder's turn; read on the other side's turn as well, it would land before that
 * side had its last move to stop it.
 */
export function checkEndings(state: GameState): void {
  if (state.winner !== null || state.victory !== undefined) return;
  for (const p of contenders(state)) {
    if (!p.alive) continue;
    const cities = playerCities(state, p.id);

    // Begun: told to everybody the first time any work goes into production.
    if (ALT_VICTORY.enabled && p.endingBegunAt === undefined) {
      const starting = cities.find(
        (c) => c.producing.kind === 'building' && isEndingPiece(BUILDINGS[c.producing.id]),
      );
      if (starting) {
        p.endingBegunAt = state.turn;
        const begun = BEGUN[endingFor(p.faction) ?? 'portal'];
        tellEverybody(state, p.id, begun.yours, begun.theirs(p.name), [starting.x, starting.y]);
      }
    }

    for (const city of cities) {
      // Taken. Whoever holds the city now did not build the works standing in it.
      for (const id of [...city.buildings]) {
        const work = BUILDINGS[id];
        if (!isEndingPiece(work) || work.faction === 'both' || work.faction === p.faction) continue;
        city.buildings = city.buildings.filter((b) => b !== id);
        if (work.victory) delete city.endingSince;
        const line =
          work.victory === 'portal'
            ? `The Demonic Portal in ${city.name} closes behind its new owners, with a sound like ` +
              'something very large being disappointed.'
            : work.victory === 'object'
              ? `Nobody in ${city.name} can work out what the grey object with the button is for. ` +
                'It is being used to prop a door open.'
              : `${work.name} in ${city.name} is torn down by its new owners, who could not see the point of it.`;
        for (const q of contenders(state)) {
          log(state, line, q.id === p.id ? 'good' : 'bad', q.id, undefined, [city.x, city.y]);
        }
      }

      // A count with nothing left to count for. A capture is handled above and
      // bankruptcy will not sell a work, but a count left running on an empty
      // plinth is a game that can never end the way it says it will -- which is
      // exactly what selling the newest building once did.
      if (city.endingSince !== undefined && !endingIn(city)) {
        delete city.endingSince;
        for (const q of contenders(state)) {
          log(
            state,
            `Whatever was counting down in ${city.name} is gone, and the count with it.`,
            q.id === p.id ? 'bad' : 'good',
            q.id,
            undefined,
            [city.x, city.y],
          );
        }
      }

      const built = endingIn(city);
      if (!built || !ALT_VICTORY.enabled || city.endingSince === undefined) continue;
      if (state.activePlayer !== p.id) continue;
      if ((endingTurnsLeft(state, city) ?? 1) > 0) continue;

      state.winner = p.id;
      state.victory = built.victory;
      log(
        state,
        built.victory === 'portal'
          ? `The Portal in ${city.name} has been open for ${ALT_VICTORY.portalTurns} turns. ` +
              'Something comes through, and the Horde throws it a party.'
          : `Somebody in ${city.name} pressed the button.`,
        'good',
      );
      return;
    }
  }
}
