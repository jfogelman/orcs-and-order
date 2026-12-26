import { DIRS8, distance, idx } from '../engine/grid';
import { TERRAIN } from '../model/terrain';
import { maxHp, unitType } from '../model/units';
import type { City, GameState, ProductionItem, TerrainId, Unit } from '../model/types';
import type { UnitTypeDef } from '../model/units';
import { MIN_CITY_SPACING, canFoundCity } from '../sim/city';
import { hostile } from '../sim/diplomacy';
import { cityAt, playerCities, unitAt } from '../sim/gamestate';
import { abilityTargets, ammoLeft, unitReach, useAbility } from '../sim/abilities';
import { resupply, resupplyBlocked } from '../sim/combat';
import { moveToward, routeTo, tryStep } from '../sim/movement';
import { canBoard, isCoastal, landingTiles, roomAboard, unloadAll } from '../sim/ships';
import { SPY_TRACE } from '../sim/spying';
import { HARD_TARGET, townHardness } from './hardness';

/**
 * Section 209: how much production attention went to carriers.
 *
 * **These are city-turns, not hulls, and the difference matters.**
 * `chooseProduction` is re-run every turn for every city (`ai.ts:3597`), so a
 * city that spends six turns building a raft answers "carrier" up to six times
 * and is counted each time. 612 of these over 18 games is about 34 a game
 * across a 250-turn game -- plainly decisions and not a navy.
 *
 * It was called `carriersChosen` and described as "hulls the yards were asked
 * for" when it was written, which is the defect
 * [[a-column-can-be-named-for-the-wrong-field]] is about: the figure was right
 * and the name turned it into a claim about ships. Renamed before any of it
 * was quoted.
 *
 * Read arm against arm and as a proxy only. The honest column for hammers is a
 * counter on the carrier that actually *completes*, which nothing has yet.
 */
export const NAVAL_TRACE = {
  carrierCityTurns: 0,
  carrierCityTurnsForPassage: 0,
  /** Section 220: times a loaded carrier chose where to go. */
  invasionPicks: 0,
  /** Of those, times weighing the garrison changed the answer. The dose. */
  invasionSofter: 0,
  /**
   * Of those, times the town picked belongs to a side we are **not** at war
   * with. `invasionTarget` has never asked, while `nearestEnemyTarget` has
   * since section 116; soldiers put ashore there will not attack, because
   * the land AI does ask. Counted, not fixed: a fix inside this slice would
   * be a second cause in the same arm.
   */
  invasionAtPeace: 0,
  /**
   * Towns struck off a pick for being at peace with us. The dose of slice 2,
   * and a different question from `invasionAtPeace`, which is whether the
   * town finally chosen was one of them -- zero on any arm with
   * `onlyAtWar` on, by construction, and the canary that says so.
   */
  invasionSkipped: 0,
  /**
   * Section 221: invasion voyages begun while another loaded carrier of ours
   * was already bound somewhere nearby. **The existence read** -- a rendezvous
   * cannot help a navy that never has two full boats at once, and nothing has
   * ever asked whether it does.
   */
  waveWithSibling: 0,
  /**
   * Of those, times the sibling was bound for a *different* town. Two boats
   * leaving the same shore the same week for two different wars, three
   * soldiers each. The defect this section is about.
   */
  waveSplit: 0,
  /** Of those, times the sibling's voyage was adopted instead. The dose of `sharedTarget`. */
  waveJoined: 0,
  /** Times an invasion carrier put anybody ashore. */
  invasionLandings: 0,
  /** Soldiers landed across those landings; the ratio is the size of a landing party. */
  invasionLanded: 0,
  /**
   * Of those landings, ones made with another of our loaded carriers within
   * two tiles of the same beach -- a landing that was part of a fleet rather
   * than a lone boatload. Counted on every arm.
   */
  invasionLandedBeside: 0,
  /** Turns a carrier held at its beach waiting for a sibling. The dose of `rendezvous`. */
  rendezvousWaits: 0,
  /** Times the wait ran out and the boat went in alone anyway. */
  rendezvousGaveUp: 0,
  /**
   * Section 221, the second instrument: **why a landing party is 1.65 and not
   * three.**
   *
   * Section 118's hypothesis was three soldiers beside a walled town and three
   * sections were built on it, but the first counter to ask -- landings
   * against soldiers landed -- came back at 1.65. Two candidates, and the
   * columns above cannot separate them: boats setting out part-loaded, or
   * boats arriving full at a beach with nowhere to put anybody.
   *
   * These settle it. `departures` is voyages, counted once each however many
   * times a blocked carrier re-decides where to go, which is what makes it a
   * denominator `invasionPicks` could never be. `departSoldiers / departures`
   * is how full a boat sails and tests the first candidate; `berths` and
   * `stuck` test the second.
   */
  invasionDepartures: 0,
  /** Soldiers aboard at the moment a voyage was set. */
  invasionDepartSoldiers: 0,
  /** Of those voyages, ones that set out on the clock rather than full up. */
  invasionDepartTimeout: 0,
  /** Free tiles to step onto, summed over arrivals: what the beach could take. */
  invasionBerths: 0,
  /** Passengers still aboard after unloading, because there was nowhere to go. */
  invasionStuck: 0,

  /**
   * Section 222, the existence read: **is there a roomier beach to pick?**
   *
   * 221 measured a landing party of 1.65 and found the binding step at the
   * shore -- 1.99 free tiles against 2.49 soldiers aboard. The beach is chosen
   * at `coastOf`, which sorts the island's whole coast by distance to the town
   * and looks no further; nothing asks how many free tiles a candidate
   * touches. So a boat can be sent to a tile wedged in a cove while a tile two
   * steps along an open shore would take the whole boatload.
   *
   * That is a *hypothesis about the map*, and it is cheap to be wrong about.
   * These three say whether a better beach was ever on offer before any lever
   * is built to reach for it. If chosen and best come back equal, the coast
   * near a town is uniformly cramped, there is nothing to choose between, and
   * this section ends here.
   */
  beachPicks: 0,
  /** Free tiles at the beach actually sailed for, summed over picks. */
  beachRoomChosen: 0,
  /**
   * The best room among the candidates in the window, summed over picks.
   *
   * An **upper bound**: unlike the chosen tile this is not tested for a sea
   * route, because testing all six would cost five extra pathfinds a decision
   * on every arm to answer a question that may well be "no". A lever that
   * acted on this would have to pay that, and only when it is on.
   */
  beachRoomBest: 0,
  //
  // Section 223: shelling the shore.
  //
  /** Warship turns, as the denominator for everything below. */
  shellTurns: 0,
  /**
   * Warship turns on which a legal shot was actually available.
   *
   * **Counted on every arm**, and that is the whole reason it exists. Section
   * 222's lesson was to answer "does this situation ever arise" off the
   * control before paying for a treatment, and a warship that is never within
   * two tiles of anything would make the lever measure null for a reason that
   * has nothing to do with bombardment.
   */
  shellChances: 0,
  /** Shots taken. */
  shellShots: 0,
  /** Damage those shots did. */
  shellDamage: 0,
  /** Targets killed outright by one. */
  shellKills: 0,
  /**
   * Of the shots, those at somebody standing in a town one of our own loaded
   * carriers is sailing for -- section 118's actual sentence, as opposed to a
   * warship shelling whatever happened to be standing about.
   */
  shellAtTarget: 0,
  /** Warship turns begun with an empty magazine. */
  shellDry: 0,
  /** Magazines filled alongside a port. */
  shellRestocks: 0,
  //
  // Section 224: a carrier that holds at the beach while its escort shells.
  //
  /**
   * Landings that arrived at a beach where the hold's conditions were met: a
   * garrison we can see in the target town, and a warship of ours with shot in
   * it within escort range.
   *
   * **Counted on every arm**, which is the whole point. Section 222's lesson
   * and section 223's best read both came from asking the control how often
   * the situation arises before paying to treat it, and a navy whose warship
   * is never near its own boat cannot deliver this however long the boat waits.
   */
  holdChances: 0,
  /** Of those, landings that actually held a turn. */
  holdStarts: 0,
  /** Turns spent holding, across all of them. */
  holdTurns: 0,
  /** Holds that ran out the clock and landed into an unshelled garrison. */
  holdGaveUp: 0,
  /**
   * Holds that ended with the garrison dead or hurt -- the thing the wait is
   * for, and the column that says whether any of it worked. Read against
   * `holdStarts`, not against `holdTurns`.
   */
  holdSoftened: 0,
  /** Holds ended early because the garrison was gone before the clock ran out. */
  holdCleared: 0,
  /** Warship turns spent sailing to a firing position for a held landing. */
  holdAimed: 0,
  /** Of those, the ones that ended in a shot at the held town's garrison. */
  holdAimHit: 0,
  /**
   * Dry warship turns that reached the restock branch at all.
   *
   * Against `shellDry` this says whether an empty warship is going home or
   * being kept out by the hunt, which still runs on an empty magazine and is
   * right to -- ramming needs no ammunition.
   */
  shellDryTry: 0,
};

/**
 * The AI at sea.
 *
 * Deliberately a thin layer over the land AI rather than a second brain. A land
 * unit that has somewhere to be across the water -- a settler with no room left
 * on its island, a soldier whose war is on another one -- asks for passage and
 * walks to a carrier. A carrier fetches whoever is asking, sails them to a
 * landing beside where they were going, and puts them ashore; from there the
 * land AI takes over as if they had walked. With nothing to carry, it explores.
 * A warship sinks what it can beat, stays near a loaded carrier, and otherwise
 * shells the shore or looks around.
 *
 * Ships are asked for only when somebody is waiting for one, or when the AI is
 * stranded on an island with nobody in sight -- so on a continent, where
 * everybody can walk to everybody, this mostly never happens.
 */
export const NAVAL = {
  /** The switch, for sweeps: off is the game before ships had an AI. */
  enabled: true,
  /** Carriers an empire keeps at most. */
  maxCarriers: 4,
  /** Warships an empire keeps at most. */
  maxWarships: 2,
  /** Turns a part-loaded carrier waits at the shore for more before it sails. */
  waitTurns: 3,
  /**
   * Turns a part-loaded carrier of *soldiers* waits. Longer: three soldiers
   * landed beside a walled town one boat at a time are three dead soldiers.
   */
  invasionWait: 8,
  /**
   * Section 223: whether a warship shells the shore at all. **Ships on.** Off
   * is how the AI played before this section -- `actShip` had four branches
   * and none of them had ever heard of `takeAim`, so every warship in every
   * game closed to one tile and swung.
   *
   * It stays a lever so the counterfactual arm can turn it off; the sweep's
   * `no shelling` arm is the one that now overrides it, not the other way
   * round.
   *
   * There was a second lever here, `bombardAim`, for a warship that would
   * **move** to line up on the town a boatload of ours was sailing for --
   * section 118's actual sentence. Three smokes killed it. The last one found
   * the reason was structural rather than a threshold: the positions a warship
   * can reach a distance-2 firing ring from with a move still in hand are
   * mostly positions already within two tiles of the town, where the branch
   * above fires and returns first. With three moves against a ring at two, the
   * gap that branch lived in is empty. It is gone rather than pinned at zero,
   * because a branch nothing can reach is not a lever, it is rot.
   */
  bombard: 1,
  /**
   * Section 224: turns a loaded carrier will hold at its landing while a
   * warship of ours shells the garrison it is about to walk into. **0 is off**,
   * and off is how the game ships today -- a carrier arrives at the beach and
   * unloads in the same turn, so there has never been a turn in which the
   * landing site was both known and standing still.
   *
   * That is the real reason section 118's sentence has never happened: not the
   * warship's move economy, which section 223 measured to death, but that
   * nothing ever gave the warship a stationary thing to aim at.
   */
  escortHold: 0,
  /**
   * Whether a warship will **move** to a firing position for a landing that is
   * being held, as against only taking a shot it already has.
   *
   * This is section 223's aim branch, brought back for the one case its
   * post-mortem does not cover. That branch died because it chased a voyage
   * that was over before the ship arrived; a held landing is stationary for
   * `escortHold` turns, which is the condition the structural objection needs
   * and never had. Split from `escortHold` because they are two claims, and
   * means nothing with the hold off.
   */
  escortAim: 0,
  /** How far a warship will go to sink something or to keep a carrier company. */
  huntRange: 8,
  /**
   * Section 220: how much a held town is worth sailing past, as a multiple of
   * the weight the land AI has used since section 136.
   *
   * 0 is where the sea has been since ships existed -- `invasionTarget` took
   * the nearest known enemy town and nothing else, so three soldiers were
   * routinely landed at the strongest town on the facing coast. 1 is the land
   * AI's own weight, `HARD_TARGET`, applied to the voyage.
   *
   * **Off until a sweep says otherwise.** Section 118 measured two conquests
   * in 108 island games and named this as one of three pieces an invasion
   * needs; naming is not measuring.
   */
  softTarget: 0,
  /**
   * Section 220 slice 2: a town of a side we are not at war with is not an
   * invasion target.
   *
   * `nearestEnemyTarget` has asked this since section 116 and the sea never
   * did, so a carrier would sail three soldiers across the map to a town
   * belonging to somebody we had signed with -- and the soldiers, once
   * ashore, would not attack it, because the land AI *does* ask. Slice 1's
   * counters measured it at **two in five picks** on the held-out set.
   *
   * **Shipped on**, which is not how a lever usually arrives here. This is a
   * defect rather than a tuning question: the voyage was already incoherent
   * with the rule the land side has followed for a hundred sections. The
   * lever exists so the arm can put it back.
   */
  onlyAtWar: true,
  /**
   * Towns past its usual target an empire will found *overseas*, when its own
   * island is full and there is good ground across the water.
   *
   * Section 114 measured the archipelago as a building race: settlers seldom
   * crossed, because each island already held about as many towns as the AI
   * wants in total, so it stopped making settlers long before it ran out of
   * world. An island is a reason to want more towns than usual, not fewer.
   */
  overseasExtra: 3,
  /**
   * Soldiers ashore on a foreign island before they go at a town. **One, which
   * is to say off**, and measured off.
   *
   * The reasoning was sound: they arrive three to a boat, and three soldiers
   * walking one at a time into a defended town are three dead soldiers. The
   * measurement disagreed. Holding the beach *halved* the towns taken --
   * 1.2 a game against 2.6 -- and won nothing: two conquests in 108 games
   * either way. Troops wait on the sand for a second boatload that mostly
   * never comes, and a beachhead nobody reinforces is just an army standing
   * still in somebody else's country.
   *
   * Kept, with its rule, for the day carriers run in pairs; see section 114.
   */
  beachhead: 1,
  /**
   * Section 221: whether a carrier setting out joins a sibling's invasion
   * instead of starting its own.
   *
   * Two carriers loading on the same shore have always picked their targets
   * separately, and `invasionTarget` is a function of where the *ship* is, so
   * two boats a few tiles apart can disagree and sail at two different towns.
   * Each then lands three soldiers somewhere nobody else is attacking, which
   * is the failure section 118 named, arrived at twice over.
   *
   * **Off until measured.** `waveSplit` is the read that says whether it
   * happens at all.
   */
  sharedTarget: false,
  /**
   * Section 221: turns a loaded carrier holds at its beach for a sibling bound
   * for the same one, so the party goes ashore together. 0 is off.
   *
   * This is the precondition `beachhead` never had. Holding the beach was
   * measured in section 114 and *halved* the towns taken, because troops sat
   * on the sand waiting for a second boatload that mostly never came. Waiting
   * at sea costs nothing and arrives with the second boatload rather than
   * hoping for it -- but only if there is a second boat, which is what
   * `waveWithSibling` is counted to find out.
   */
  rendezvous: 0,
  /**
   * Section 222: free land tiles an invasion beach must offer before it is
   * preferred over a nearer one. **0 is off**, and off is how the game has
   * always chosen: nearest the town wins, however cramped it is.
   *
   * The floor is capped at the soldiers actually aboard, so 3 reads as "room
   * for the whole boatload" and never rejects a beach a two-man load would
   * have filled anyway. If no candidate in the window clears the floor the
   * nearest is taken regardless, so the worst this can do is what happens now.
   *
   * It is a floor and not a score on purpose. A beach scored on room against
   * distance will happily land the wave a long walk from the town, and
   * soldiers walking in one at a time are the same piecemeal attack that 221
   * found at the shore, moved inland where no counter is watching.
   */
  beachRoom: 0,
  /**
   * How many of the nearest coast tiles are considered at all.
   *
   * Six is what the game has always used and the control keeps it. It is a
   * lever because it is the other candidate explanation for a cramped
   * landing: if the roomy beaches are mostly the seventh-nearest and further,
   * `beachRoom` will measure null for a reason that has nothing to do with
   * room. Each extra tile costs a pathfind per decision, so widening is not
   * free and is not done until something says it is worth it.
   */
  beachWindow: 6,
  /** Turns a beachhead waits for the rest before going in anyway. */
  beachWait: 10,
  /**
   * How much better ground across the water has to be before a settler takes a
   * boat rather than walking.
   *
   * Measured on an archipelago at turn 120: the home island still had 454 legal
   * sites at a median score of 110, while the islands nobody had settled ran to
   * 152 -- so "no room at home" was never true and nobody ever crossed. The
   * question is not whether there is room but whether the room is better, and a
   * fifth better is worth a sea voyage.
   */
  crossFor: 1.2,
};

/** What the land AI lends the sea AI, so neither file has to import the other. */
export interface NavalHelpers {
  odds: (attacker: Unit, defender: Unit) => number;
  siteScore: (x: number, y: number) => number;
  caution: number;
}

// ------------------------------------------------------------------ landmasses

let cached: { terrain: TerrainId[]; width: number; labels: Int32Array } | null = null;

/**
 * Which landmass every land tile is on; -1 for water. Water never changes in a
 * game, so this is worked out once per map and kept.
 */
export function landmasses(state: GameState): Int32Array {
  if (cached && cached.terrain === state.terrain && cached.width === state.width) return cached.labels;
  const w = state.width;
  const h = state.height;
  const labels = new Int32Array(w * h).fill(-1);
  let next = 0;
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== -1 || TERRAIN[state.terrain[start]].water) continue;
    const stack = [start];
    labels[start] = next;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % w;
      const y = Math.floor(i / w);
      for (const [dx, dy] of DIRS8) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = idx(nx, ny, w);
        if (labels[ni] !== -1 || TERRAIN[state.terrain[ni]].water) continue;
        labels[ni] = next;
        stack.push(ni);
      }
    }
    next++;
  }
  cached = { terrain: state.terrain, width: w, labels };
  return labels;
}

function landmassAt(state: GameState, x: number, y: number): number {
  return landmasses(state)[idx(x, y, state.width)];
}

function isWater(state: GameState, x: number, y: number): boolean {
  return TERRAIN[state.terrain[idx(x, y, state.width)]].water;
}

function carriers(state: GameState, playerId: number): Unit[] {
  return state.units.filter((u) => u.owner === playerId && unitType(u.type).carries > 0);
}

function warships(state: GameState, playerId: number): Unit[] {
  return state.units.filter((u) => u.owner === playerId && unitType(u.type).sails && unitType(u.type).attack > 0);
}

// ------------------------------------------------------------------ passengers

/**
 * Whether there is anywhere left to found a city on this unit's own island.
 * A settler with room at home walks; only one without asks for a boat.
 */
export function roomAtHome(state: GameState, unit: Unit, helpers: NavalHelpers): boolean {
  const home = landmassAt(state, unit.x, unit.y);
  const labels = landmasses(state);
  const seen = state.players[unit.owner].explored;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] !== home || !seen[i]) continue;
    const x = i % state.width;
    const y = Math.floor(i / state.width);
    if (canFoundCity(state, unit, x, y).ok && helpers.siteScore(x, y) > 0) return true;
  }
  return false;
}

/**
 * Somewhere across the water worth founding a town on: explored, dry, far
 * enough from every existing town, and on ground nobody of ours lives on.
 *
 * Asked of the empire rather than of a settler, because it decides whether to
 * *make* a settler at all.
 */
export function roomAbroad(state: GameState, playerId: number, siteScore: (x: number, y: number) => number): boolean {
  const labels = landmasses(state);
  const seen = state.players[playerId].explored;
  const ours = new Set(playerCities(state, playerId).map((c) => labels[idx(c.x, c.y, state.width)]));
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] < 0 || !seen[i] || ours.has(labels[i])) continue;
    const x = i % state.width;
    const y = Math.floor(i / state.width);
    if (state.cities.some((c) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) < MIN_CITY_SPACING)) continue;
    if (siteScore(x, y) > 0) return true;
  }
  return false;
}

/**
 * The best site across the water, as this empire sees it: explored, legal, and
 * on ground none of our towns stand on. Zero if there is nowhere.
 */
let abroadCache: { key: string; best: number } | null = null;

export function bestAbroad(state: GameState, playerId: number, siteScore: (x: number, y: number) => number): number {
  // Once per player per turn: it walks the map, and several settlers ask it the
  // same question on the same turn.
  const key = `${playerId}:${state.turn}:${state.cities.length}`;
  if (abroadCache?.key === key) return abroadCache.best;
  const labels = landmasses(state);
  const seen = state.players[playerId].explored;
  const ours = new Set(playerCities(state, playerId).map((c) => labels[idx(c.x, c.y, state.width)]));
  let best = 0;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] < 0 || !seen[i] || ours.has(labels[i])) continue;
    const x = i % state.width;
    const y = Math.floor(i / state.width);
    if (state.cities.some((c) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) < MIN_CITY_SPACING)) continue;
    const score = siteScore(x, y);
    if (score > best) best = score;
  }
  abroadCache = { key, best };
  return best;
}

/**
 * A soldier newly ashore on somebody else's island: hold the beach until the
 * rest of the party lands.
 *
 * Only where we have no town of our own, so this never fires at home. Returns
 * whether the unit's turn was spent waiting.
 */
export function holdTheBeach(state: GameState, unit: Unit): boolean {
  if (!NAVAL.enabled) return false;
  const labels = landmasses(state);
  const here = labels[idx(unit.x, unit.y, state.width)];
  if (here < 0) return false;
  if (playerCities(state, unit.owner).some((c) => labels[idx(c.x, c.y, state.width)] === here)) {
    return false;
  }
  const ashore = state.units.filter(
    (u) => u.owner === unit.owner && !unitType(u.type).sails && labels[idx(u.x, u.y, state.width)] === here,
  );
  if (ashore.length >= NAVAL.beachhead) return false;
  // Somebody is still coming: a carrier with our people aboard, bound here.
  const coming = carriers(state, unit.owner).some((c) => (c.cargo?.length ?? 0) > 0);
  const waited = (unit.beachedAt ??= state.turn);
  if (!coming || state.turn - waited >= NAVAL.beachWait) return false;
  // Dig in where we stand. A beachhead that wanders is not a beachhead.
  unit.order = 'fortified';
  return true;
}

/** Whether a target on land is somewhere this unit cannot walk to. */
export function acrossTheWater(state: GameState, unit: Unit, x: number, y: number): boolean {
  if (isWater(state, x, y)) return false;
  return landmassAt(state, x, y) !== landmassAt(state, unit.x, unit.y);
}

/**
 * Ask for a boat, and go to one if there is one. Returns whether the unit's turn
 * was spent on it; false means there is no carrier yet, and the request stands
 * so that one gets built.
 */
export function seekPassage(state: GameState, unit: Unit): boolean {
  if (!NAVAL.enabled) return false;
  unit.wantsPassage = true;
  const home = landmassAt(state, unit.x, unit.y);
  const ships = carriers(state, unit.owner)
    .filter((s) => canBoard(unit, s) && !s.voyage)
    .sort((a, b) => distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y));
  const ship = ships[0];
  if (!ship) return false;
  if (distance(unit.x, unit.y, ship.x, ship.y) === 1) {
    tryStep(state, unit, ship.x, ship.y);
    delete unit.wantsPassage;
    return true;
  }
  // The shore beside the ship, on our side of the water.
  const shore = DIRS8.map(([dx, dy]) => ({ x: ship.x + dx, y: ship.y + dy }))
    .filter(
      (p) =>
        p.x >= 0 &&
        p.y >= 0 &&
        p.x < state.width &&
        p.y < state.height &&
        !isWater(state, p.x, p.y) &&
        landmassAt(state, p.x, p.y) === home,
    )
    .sort((a, b) => distance(unit.x, unit.y, a.x, a.y) - distance(unit.x, unit.y, b.x, b.y));
  for (const spot of shore.slice(0, 3)) {
    if (routeTo(state, unit, spot.x, spot.y)) {
      moveToward(state, unit, spot.x, spot.y);
      return true;
    }
  }
  // The ship is somewhere else for now; it will come. Wait where we are.
  return true;
}

// ------------------------------------------------------------------ carriers

/** Water next to land on the given landmass, nearest the given point first. */
function coastOf(state: GameState, landmass: number, nearX: number, nearY: number, within: number): Array<[number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let y = Math.max(0, nearY - within - 1); y <= Math.min(state.height - 1, nearY + within + 1); y++) {
    for (let x = Math.max(0, nearX - within - 1); x <= Math.min(state.width - 1, nearX + within + 1); x++) {
      if (!isWater(state, x, y)) continue;
      const touches = DIRS8.some(([dx, dy]) => {
        const lx = x + dx;
        const ly = y + dy;
        if (lx < 0 || ly < 0 || lx >= state.width || ly >= state.height) return false;
        return landmassAt(state, lx, ly) === landmass && distance(lx, ly, nearX, nearY) <= within;
      });
      if (touches) out.push([x, y, distance(x, y, nearX, nearY)]);
    }
  }
  return out.sort((a, b) => a[2] - b[2]).map(([x, y]) => [x, y]);
}

/** The first of these water tiles the ship can actually sail to. */
function reachable(state: GameState, ship: Unit, tiles: Array<[number, number]>): [number, number] | null {
  for (const [x, y] of tiles.slice(0, 6)) {
    if (x === ship.x && y === ship.y) return [x, y];
    if (routeTo(state, ship, x, y)) return [x, y];
  }
  return null;
}

/**
 * How many passengers this water tile could actually put ashore on the island
 * we came for: free land next to it, on that landmass.
 *
 * Deliberately the same test `landingTiles` makes -- land, nobody standing on
 * it, not somebody else's town -- with the landmass added, because a tile
 * touching two islands offers no way onto the one with the target on it.
 * Section 221's `invasionBerths` left the landmass out and is an upper bound
 * for that reason; this is the honest count.
 *
 * It is read when the voyage is set and the carrier may be a dozen turns away,
 * so it is a forecast. Units move, and the beach found on arrival is whatever
 * is there then.
 */
function beachRoom(state: GameState, ship: Unit, x: number, y: number, mass: number): number {
  let n = 0;
  for (const [dx, dy] of DIRS8) {
    const lx = x + dx;
    const ly = y + dy;
    if (lx < 0 || ly < 0 || lx >= state.width || ly >= state.height) continue;
    if (landmassAt(state, lx, ly) !== mass) continue;
    if (unitAt(state, lx, ly)) continue;
    const city = cityAt(state, lx, ly);
    if (city && city.owner !== ship.owner) continue;
    n++;
  }
  return n;
}

/**
 * Pick the beach for an invasion, and count what the choice was between.
 *
 * Nearest-first is still the rule. With `beachRoom` off this returns exactly
 * what `reachable` returned before -- the first tile in the window the ship
 * can sail to -- and the only new work is counting, which costs no pathfinds.
 * With it on, the window is walked once for a tile that clears the floor, and
 * only then does the nearest-overall answer stand in.
 */
function invasionBeach(state: GameState, ship: Unit, mass: number, tx: number, ty: number): [number, number] | null {
  const tiles = coastOf(state, mass, tx, ty, Math.max(state.width, state.height)).slice(
    0,
    NAVAL.beachWindow,
  );
  const sailable = (x: number, y: number) => (x === ship.x && y === ship.y) || routeTo(state, ship, x, y) !== null;

  // The best room anywhere in the window, routability not asked. This is the
  // existence read and it is an upper bound on purpose: see `beachRoomBest`.
  let best = 0;
  for (const [x, y] of tiles) best = Math.max(best, beachRoom(state, ship, x, y, mass));

  const aboard = (ship.cargo ?? []).length;
  const need = NAVAL.beachRoom > 0 ? Math.min(NAVAL.beachRoom, aboard) : 0;

  let nearest: [number, number] | null = null;
  let roomy: [number, number] | null = null;
  for (const [x, y] of tiles) {
    // Nothing left to learn: we have the fallback, and either found a roomy
    // tile or were never looking for one. With the lever off this breaks as
    // soon as the first sailable tile is in hand, which is where the old code
    // returned, so the control arm pays no extra pathfind.
    if (nearest !== null && (roomy !== null || need === 0)) break;
    if (!sailable(x, y)) continue;
    if (nearest === null) nearest = [x, y];
    if (roomy === null && beachRoom(state, ship, x, y, mass) >= need && need > 0) roomy = [x, y];
  }

  const landing = roomy ?? nearest;
  if (landing) {
    NAVAL_TRACE.beachPicks++;
    NAVAL_TRACE.beachRoomChosen += beachRoom(state, ship, landing[0], landing[1], mass);
    NAVAL_TRACE.beachRoomBest += best;
  }
  return landing;
}

/** Where a load of settlers should go: the best free site across the water. */
function settleTarget(state: GameState, ship: Unit, settler: Unit, helpers: NavalHelpers): { x: number; y: number } | null {
  const seen = state.players[ship.owner].explored;
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = 1; y < state.height - 1; y++) {
    for (let x = 1; x < state.width - 1; x++) {
      if (!seen[idx(x, y, state.width)] || isWater(state, x, y)) continue;
      if (!canFoundCity(state, settler, x, y).ok) continue;
      const score = helpers.siteScore(x, y) - distance(ship.x, ship.y, x, y) * 2;
      if (score > 0 && (!best || score > best.score)) best = { x, y, score };
    }
  }
  return best;
}

/**
 * Where a load of soldiers should go.
 *
 * The nearest enemy town we know of, until `NAVAL.softTarget` says to weigh
 * what is standing in it -- the reading `nearestEnemyTarget` has used on land
 * since section 136, shared from `hardness.ts`. Distance still decides between
 * towns that look equally held, and an unseen town reads as middling rather
 * than as empty, so this cannot send a fleet at a town because nobody has
 * looked at it.
 */
export function invasionTarget(state: GameState, ship: Unit): City | null {
  const seen = state.players[ship.owner].explored;
  const candidates = state.cities.filter(
    (c) => c.owner !== ship.owner && seen[idx(c.x, c.y, state.width)] && !state.players[c.owner]?.barbarian,
  );
  const atWar = candidates.filter((c) => hostile(state, ship.owner, c.owner));
  NAVAL_TRACE.invasionSkipped += candidates.length - atWar.length;
  const known = NAVAL.onlyAtWar ? atWar : candidates;
  // No war on anybody we can reach is a reason to stay home, not a reason to
  // sail at a friend. `actCarrier` has a no-target path and it is the right
  // one.
  if (!known.length) return null;

  const byDistance = (a: City, b: City) => distance(ship.x, ship.y, a.x, a.y) - distance(ship.x, ship.y, b.x, b.y);
  const nearest = [...known].sort(byDistance)[0];

  const cost = (c: City) =>
    distance(ship.x, ship.y, c.x, c.y) *
    (1 + townHardness(state, ship.owner, c) * HARD_TARGET * NAVAL.softTarget);
  const pick = NAVAL.softTarget ? known.reduce((best, c) => (cost(c) < cost(best) ? c : best), known[0]) : nearest;

  // Counted in **both** arms. `invasionPicks` is the denominator the other two
  // are read against, and `invasionAtPeace` is a reading on what the game does
  // today, which an arm that only counts when the lever is on cannot give.
  NAVAL_TRACE.invasionPicks++;
  if (pick.id !== nearest.id) NAVAL_TRACE.invasionSofter++;
  if (!hostile(state, ship.owner, pick.owner)) NAVAL_TRACE.invasionAtPeace++;
  return pick;
}

/**
 * Explored water worth sailing to, to see more: the most unknown within sight
 * of it for the distance.
 *
 * Not simply the nearest edge of the unknown. Behind a forest or a mountain
 * there is always a tile nobody at sea will ever see, and "nearest edge" sent
 * carriers round and round the same islands for a hundred turns looking at it
 * while the other side's whole empire sat in the open sea unexplored.
 */
function seaFrontier(state: GameState, ship: Unit): [number, number] | null {
  const seen = state.players[ship.owner].explored;
  const R = 2;
  let best: [number, number] | null = null;
  let bestScore = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (!seen[idx(x, y, state.width)] || !isWater(state, x, y)) continue;
      const d = distance(ship.x, ship.y, x, y);
      if (d === 0) continue;
      let unknown = 0;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= state.width || ny >= state.height) continue;
          if (!seen[idx(nx, ny, state.width)]) unknown++;
        }
      }
      // Three unseen tiles is a glimpse round a corner, not new sea.
      if (unknown < 4) continue;
      const score = unknown / (4 + d);
      if (score > bestScore) {
        bestScore = score;
        best = [x, y];
      }
    }
  }
  return best;
}

/** Go and look at the unknown, or go home if there is none left. */
function wander(state: GameState, ship: Unit): void {
  const edge = seaFrontier(state, ship);
  if (edge && routeTo(state, ship, edge[0], edge[1])) {
    moveToward(state, ship, edge[0], edge[1]);
    return;
  }
  const home = playerCities(state, ship.owner)
    .filter((c) => isCoastal(state, c))
    .sort((a, b) => distance(ship.x, ship.y, a.x, a.y) - distance(ship.x, ship.y, b.x, b.y))[0];
  if (!home || distance(ship.x, ship.y, home.x, home.y) <= 1) return;
  const berth = reachable(state, ship, coastOf(state, landmassAt(state, home.x, home.y), home.x, home.y, 1));
  if (berth) moveToward(state, ship, berth[0], berth[1]);
}

/** Another carrier of ours nearby, still taking on soldiers for the same crossing. */
function fleetLoading(state: GameState, ship: Unit): boolean {
  return carriers(state, ship.owner).some(
    (c) =>
      c.id !== ship.id &&
      !c.voyage &&
      (c.cargo?.length ?? 0) > 0 &&
      roomAboard(c) > 0 &&
      (c.voyageWait ?? 0) < NAVAL.invasionWait &&
      distance(c.x, c.y, ship.x, ship.y) <= 6,
  );
}

/** How far apart two boats can be and still be one invasion. */
const FLEET_RANGE = 8;

/**
 * Another loaded carrier of ours, already bound for a town, close enough to be
 * part of the same invasion. Section 221.
 *
 * Deliberately only ones that already have a `voyage`: a carrier still taking
 * soldiers on has no target to share yet, and `fleetLoading` is what holds the
 * boat for *that* case. This is the next question -- not "is anyone else still
 * loading" but "is anyone else already going somewhere".
 */
function invasionSibling(state: GameState, ship: Unit): Unit | undefined {
  return carriers(state, ship.owner).find(
    (c) =>
      c.id !== ship.id &&
      !!c.voyage &&
      (c.cargo?.length ?? 0) > 0 &&
      !c.cargo?.some((u) => unitType(u.type).settler) &&
      distance(c.x, c.y, ship.x, ship.y) <= FLEET_RANGE,
  );
}

/**
 * A loaded carrier of ours bound for this same beach and still on its way. The
 * boat a rendezvous is waiting for.
 *
 * "Still on its way" is more than one tile out, not "not on the tile": one
 * water tile holds one boat, so a second carrier can never stand where the
 * first is. Alongside is as close as it gets, and alongside counts as here --
 * otherwise the first boat waits out the whole allowance for a mate that has
 * already arrived.
 */
function mateInbound(state: GameState, ship: Unit, x: number, y: number): Unit | undefined {
  return carriers(state, ship.owner).find(
    (c) =>
      c.id !== ship.id &&
      (c.cargo?.length ?? 0) > 0 &&
      c.voyage?.x === x &&
      c.voyage?.y === y &&
      distance(c.x, c.y, x, y) > 1,
  );
}

/** Whether this ship could put anybody ashore on that landmass from where it is. */
function canLandOnMass(state: GameState, ship: Unit, mass: number): boolean {
  return landingTiles(state, ship).some(([x, y]) => landmassAt(state, x, y) === mass);
}

/**
 * Whoever is standing in a town, if we can see them and they are not ours.
 *
 * The one question both halves of section 224 ask, and section 223's
 * `landingsAhead` asks it too: a garrison we have not found is not a target the
 * rules would let us shoot at, and an empty town is one a landing walks into
 * without any help from the fleet.
 */
function garrisonSeen(state: GameState, playerId: number, tx: number, ty: number): Unit | undefined {
  if (!state.players[playerId].visible[idx(tx, ty, state.width)]) return undefined;
  const there = unitAt(state, tx, ty);
  if (!there || there.owner === playerId) return undefined;
  return there;
}

/**
 * A warship of ours, near enough to this landing and with shot left in it.
 *
 * The hold's second condition, and the reason it is a condition at all: a boat
 * that waits for an escort it has not got is a boat that has given the garrison
 * two free turns of nothing. Escort range, because that is the distance at
 * which a warship keeps a loaded carrier company in the first place.
 */
function escortReady(state: GameState, ship: Unit, x: number, y: number): Unit | undefined {
  return warships(state, ship.owner).find(
    (w) =>
      unitType(w.type).carries === 0 &&
      ammoLeft(w) > 0 &&
      distance(w.x, w.y, x, y) <= NAVAL.huntRange,
  );
}

function actCarrier(state: GameState, ship: Unit, helpers: NavalHelpers): void {
  const cargo = ship.cargo ?? [];

  if (cargo.length > 0) {
    // Wait for the rest of the party while anybody else is on the way.
    const coming = state.units.some(
      (u) => u.owner === ship.owner && u.wantsPassage && distance(u.x, u.y, ship.x, ship.y) <= 6,
    );
    const hasSettler = cargo.some((u) => unitType(u.type).settler);
    const waited = ship.voyageWait ?? 0;
    // An invasion goes full, or after a long wait -- and never before the other
    // carriers loading beside it are full too, so they land together. The two
    // reasons are named apart because section 221 has to report which one sent
    // each boat: a boat that sailed on the clock sailed part-loaded.
    const full = roomAboard(ship) === 0 && !fleetLoading(state, ship);
    const onTheClock = waited >= NAVAL.invasionWait;
    const ready = hasSettler
      ? roomAboard(ship) === 0 || !coming || waited >= NAVAL.waitTurns || cargo.some((u) => !unitType(u.type).settler)
      : full || onTheClock;
    if (!ship.voyage && !ready) {
      ship.voyageWait = (ship.voyageWait ?? 0) + 1;
      return;
    }

    // Where to: a site for settlers, a town for soldiers.
    if (!ship.voyage) {
      const settler = cargo.find((u) => unitType(u.type).settler);
      const target = settler ? settleTarget(state, ship, settler, helpers) : invasionTarget(state, ship);
      if (!target) {
        // Nowhere known yet. Carry them while looking.
        wander(state, ship);
        return;
      }
      // The beach nearest the target, however far inland the target is: a town
      // six tiles from the sea was unreachable when this looked only three out.
      const mass = landmassAt(state, target.x, target.y);
      // Section 222: still nearest-first, but counting what it was choosing
      // between, and able to step past a cramped beach when `beachRoom` is on.
      const landing = settler
        ? reachable(state, ship, coastOf(state, mass, target.x, target.y, Math.max(state.width, state.height)))
        : invasionBeach(state, ship, mass, target.x, target.y);
      if (!landing) {
        wander(state, ship);
        return;
      }
      ship.voyage = { x: landing[0], y: landing[1], tx: target.x, ty: target.y };
      delete ship.voyageWait;

      // One departure a voyage, however many times the route fails and this
      // block runs again: `sailedWith` is set here and cleared only when the
      // hold empties, so a carrier that discards a blocked voyage and picks
      // another town is still the same boatload setting out.
      if (!settler && ship.sailedWith === undefined) {
        ship.sailedWith = cargo.length;
        NAVAL_TRACE.invasionDepartures++;
        NAVAL_TRACE.invasionDepartSoldiers += cargo.length;
        if (!full && onTheClock) NAVAL_TRACE.invasionDepartTimeout++;
      }

      // Section 221: a sibling already going somewhere. Counted on every arm,
      // because whether that ever happens is itself the question -- a fleet
      // rule is worth nothing to a navy that never has two full boats at once.
      if (!settler) {
        const mate = invasionSibling(state, ship);
        if (mate?.voyage) {
          NAVAL_TRACE.waveWithSibling++;
          const apart = mate.voyage.tx !== target.x || mate.voyage.ty !== target.y;
          if (apart) NAVAL_TRACE.waveSplit++;
          // Adopt the whole voyage, beach included, so the two boats converge
          // on one tile and `rendezvous` has something to wait for. Only if we
          // can actually get there: a sibling eight tiles off may still be on
          // the other side of a headland.
          if (NAVAL.sharedTarget && apart && routeTo(state, ship, mate.voyage.x, mate.voyage.y) !== null) {
            ship.voyage = { ...mate.voyage };
            NAVAL_TRACE.waveJoined++;
          }
        }
      }
    }

    const v = ship.voyage;
    const mass = landmassAt(state, v.tx, v.ty);
    // Section 221: the beach is one water tile and one water tile holds one
    // boat, so a fleet converging on a single landing would have its second
    // boat blocked out of the destination for good. Alongside the beach counts
    // as arrived -- but only if people can actually step ashore from here onto
    // the island we came for, which is the thing the beach tile was chosen to
    // guarantee and a neighbouring tile is not.
    const alongside =
      NAVAL.rendezvous > 0 &&
      distance(ship.x, ship.y, v.x, v.y) === 1 &&
      carriers(state, ship.owner).some((c) => c.id !== ship.id && c.x === v.x && c.y === v.y) &&
      canLandOnMass(state, ship, mass);
    const there = (ship.x === v.x && ship.y === v.y) || alongside;
    if (!there) {
      const step = moveToward(state, ship, v.x, v.y);
      if (step.kind === 'blocked' && !routeTo(state, ship, v.x, v.y)) delete ship.voyage;
      if (!(ship.x === v.x && ship.y === v.y)) return;
    }

    // Section 221: hold at the beach for the rest of the fleet, so six soldiers
    // step ashore in one turn rather than three now and three into whatever the
    // first three stirred up. The wait is bounded; when it runs out the boat
    // goes in alone, which is the old behaviour and is counted as such.
    if (NAVAL.rendezvous > 0 && !hasSettler) {
      const held = ship.rendezvousWait ?? 0;
      if (mateInbound(state, ship, v.x, v.y)) {
        if (held < NAVAL.rendezvous) {
          ship.rendezvousWait = held + 1;
          NAVAL_TRACE.rendezvousWaits++;
          return;
        }
        NAVAL_TRACE.rendezvousGaveUp++;
      }
    }
    delete ship.rendezvousWait;

    // Section 224: hold at the beach while a warship of ours shells whoever is
    // standing in the town, so the soldiers walk into a garrison that has
    // already been hit rather than one at full strength.
    //
    // Both conditions are read **on every arm** and counted before the lever,
    // because "does this situation ever arise" is the question three sections
    // running have been decided by. The hold is bounded and gives up, exactly
    // as section 221's rendezvous does: a landing is delayed, never cancelled.
    if (!hasSettler) {
      const garrison = garrisonSeen(state, ship.owner, v.tx, v.ty);
      const escort = garrison ? escortReady(state, ship, v.x, v.y) : undefined;
      const held = ship.holdWait ?? 0;
      if (held === 0 && garrison && escort) NAVAL_TRACE.holdChances++;
      if (NAVAL.escortHold > 0 && garrison && escort) {
        if (held < NAVAL.escortHold) {
          if (held === 0) NAVAL_TRACE.holdStarts++;
          ship.holdWait = held + 1;
          NAVAL_TRACE.holdTurns++;
          return;
        }
        // The clock ran out with somebody still standing there. Counted,
        // because a hold that always ends this way has bought the garrison two
        // turns and the landing nothing.
        NAVAL_TRACE.holdGaveUp++;
      } else if (held > 0) {
        // Held, and the reason to hold is gone. Either the garrison is dead or
        // hurt enough to have moved, or the escort is out of shot -- the first
        // is what the wait is for and the second is why it is bounded.
        if (!garrison) NAVAL_TRACE.holdCleared++;
      }
      if (held > 0) {
        NAVAL_TRACE.holdSoftened +=
          garrison === undefined || garrison.hp < maxHp(garrison) ? 1 : 0;
      }
    }
    delete ship.holdWait;

    // Whether this landing had company. A **lower bound**: a sibling that has
    // already unloaded this turn has neither cargo nor voyage left and cannot
    // be told from a boat that was never here, so a fleet landing counts twice
    // only when the second boat is processed first.
    const beside = carriers(state, ship.owner).some(
      (c) => c.id !== ship.id && (c.cargo?.length ?? 0) > 0 && distance(c.x, c.y, v.x, v.y) <= 2,
    );
    // Section 209: who actually got ashore, which is the number 199 forgot to
    // ask for. Counted here and not in `ships.ts`, which cannot import
    // `spying.ts` without closing the cycle `combat.ts` already opens, and
    // counted as a *difference* across the call because `unloadAll` returns a
    // total rather than a manifest -- a passenger with nowhere to step stays
    // aboard, and that is the case this counter has to be able to miss.
    const spiesAboard = (ship.cargo ?? []).filter((u) => unitType(u.type).spy).length;
    const aboard = (ship.cargo ?? []).length;
    // What the beach can take, asked before anybody steps off: `landingTiles`
    // is the free land next to the boat, so after the first passenger lands it
    // is a different number.
    const berths = landingTiles(state, ship).length;
    unloadAll(state, ship, v.tx, v.ty);
    SPY_TRACE.crossLanded += spiesAboard - (ship.cargo ?? []).filter((u) => unitType(u.type).spy).length;
    const landed = aboard - (ship.cargo ?? []).length;
    if (!hasSettler && landed > 0) {
      NAVAL_TRACE.invasionLandings++;
      NAVAL_TRACE.invasionLanded += landed;
      NAVAL_TRACE.invasionBerths += berths;
      NAVAL_TRACE.invasionStuck += aboard - landed;
      if (beside) NAVAL_TRACE.invasionLandedBeside++;
    }
    if (!ship.cargo?.length) {
      delete ship.voyage;
      delete ship.sailedWith;
    }
    return;
  }

  delete ship.voyage;
  delete ship.voyageWait;
  delete ship.rendezvousWait;
  delete ship.holdWait;
  delete ship.sailedWith;

  // Fetch whoever is asking, nearest first.
  const asking = state.units
    .filter((u) => u.owner === ship.owner && u.wantsPassage && !unitType(u.type).sails)
    .sort((a, b) => distance(ship.x, ship.y, a.x, a.y) - distance(ship.x, ship.y, b.x, b.y))[0];
  if (asking) {
    if (distance(ship.x, ship.y, asking.x, asking.y) <= 1) return; // alongside: hold for them
    const pickup = reachable(
      state,
      ship,
      coastOf(state, landmassAt(state, asking.x, asking.y), asking.x, asking.y, 4),
    );
    if (pickup) {
      if (pickup[0] !== ship.x || pickup[1] !== ship.y) moveToward(state, ship, pickup[0], pickup[1]);
      return;
    }
  }
  wander(state, ship);
}

// ------------------------------------------------------------------ warships

/**
 * Section 223: shelling the shore.
 *
 * Section 118 named three pieces a real invasion would need and this is the
 * third: *warships that bombard a town's garrison the turn before a landing*.
 * The rule shipped in slice 1 and the AI could not use it -- `runAiTurn` skips
 * every hull in the land loop, so `fireIfPossible` and `takeAim`, which the
 * land AI has had since section 38, have never once been asked of a ship.
 *
 * Two pieces here, in the order a warship's turn considers them: take a shot
 * that is already there, and go home when the magazine is empty. There was a
 * third -- sail to a firing position at a town a boatload of ours is heading
 * for -- and three smokes measured it dead; see `bombard` for why it could not
 * be made to work rather than merely tuned.
 *
 * What survives of that idea is the *ordering*: a warship with a choice of
 * targets still prefers the garrison of a town one of our own carriers is
 * sailing for. That costs nothing, and it is where every on-target shot in
 * those three smokes actually came from.
 */

/**
 * The towns our own loaded carriers are sailing for, worth softening.
 *
 * Read off `voyage.tx/ty`, which the carrier sets when it picks a target and
 * clears when the hold empties, so this is exactly "a landing is coming here".
 * Filtered to towns we can **see** somebody standing in: a garrison we have
 * not found is not a target the rules would allow anyway, and an empty town is
 * one the landing can walk into without any help from the fleet.
 */
function landingsAhead(
  state: GameState,
  playerId: number,
  heldOnly = false,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const carrier of carriers(state, playerId)) {
    const cargo = carrier.cargo ?? [];
    if (cargo.length === 0 || !carrier.voyage) continue;
    // A settler landing has nothing to soften; it is going to empty ground.
    if (cargo.some((u) => unitType(u.type).settler)) continue;
    // Section 224: a boat standing still at its beach, waiting for this.
    if (heldOnly && (carrier.holdWait ?? 0) === 0) continue;
    const { tx, ty } = carrier.voyage;
    if (!garrisonSeen(state, playerId, tx, ty)) continue;
    out.push([tx, ty]);
  }
  return out;
}

interface Shot {
  target: Unit;
  /** Whether this is the garrison of a town a boatload of ours is sailing for. */
  onTarget: boolean;
}

/**
 * The best thing this warship could shell from where it stands.
 *
 * `abilityTargets` is the same answer the interface draws for a player, so the
 * AI cannot take a shot a player could not -- fog, peace, an empty magazine
 * and the exactly-at-reach rule are all already in it.
 *
 * The order: the garrison of a town we are about to land at, then anybody else
 * in a town, then whoever is nearest dead. Finishing something off is worth
 * more than spreading damage, and a strike that costs nothing has no reason to
 * prefer a safe target over a dangerous one.
 */
function shellTarget(state: GameState, ship: Unit, aims: Array<[number, number]>): Shot | null {
  const shots = abilityTargets(state, ship, 'ranged');
  if (shots.length === 0) return null;
  const scored = shots.map((target) => {
    const city = cityAt(state, target.x, target.y);
    return {
      target,
      inTown: city !== undefined,
      onTarget: aims.some(([x, y]) => x === target.x && y === target.y),
    };
  });
  scored.sort(
    (a, b) =>
      Number(b.onTarget) - Number(a.onTarget) ||
      Number(b.inTown) - Number(a.inTown) ||
      a.target.hp - b.target.hp,
  );
  const best = scored[0];
  return { target: best.target, onTarget: best.onTarget };
}

/** Take the shot. */
function shell(state: GameState, ship: Unit, shot: Shot): boolean {
  const out = useAbility(state, ship, 'ranged', shot.target);
  if (!out.ok) return false;
  NAVAL_TRACE.shellShots++;
  NAVAL_TRACE.shellDamage += out.amount ?? 0;
  if (out.killed) NAVAL_TRACE.shellKills++;
  if (shot.onTarget) NAVAL_TRACE.shellAtTarget++;
  return true;
}

/**
 * Go and stand somewhere a **held** landing's town can be shelled from.
 *
 * Section 223 had this for any landing and three smokes killed it: the ship
 * chased a voyage that was over before it arrived, and across six games it
 * softened a garrison not once. Section 224 brings it back for the one case
 * that post-mortem does not cover -- a carrier standing still at its beach,
 * waiting for exactly this.
 *
 * **And without the move-reserve rule, deliberately.** That rule was the third
 * smoke's fix and it refused every crossing, because a ring reachable with a
 * move to spare is mostly a ring you are already shooting from. It was the
 * right answer while the target was running out: arriving spent meant arriving
 * late. Against a boat that is holding, arriving spent on one turn and firing
 * on the next is not a failure, it is the plan -- the shot-already-in-hand
 * branch above takes it as soon as the ship is in position.
 *
 * The nearest water tile at exactly reach, over the ring rather than a step
 * toward the town: a warship that simply closes ends up alongside, where the
 * one thing it cannot do is shell anything.
 */
function aimForHeldLanding(state: GameState, ship: Unit, aims: Array<[number, number]>): boolean {
  if (aims.length === 0 || ammoLeft(ship) <= 0) return false;
  const near = unitType(ship.type).range;
  const far = unitReach(ship);
  if (far <= 1) return false;

  let best: [number, number] | null = null;
  let bestAway = Infinity;
  for (const [tx, ty] of aims) {
    for (let y = Math.max(0, ty - far); y <= Math.min(state.height - 1, ty + far); y++) {
      for (let x = Math.max(0, tx - far); x <= Math.min(state.width - 1, tx + far); x++) {
        const d = distance(x, y, tx, ty);
        if (d < near || d > far) continue;
        if (!isWater(state, x, y)) continue;
        const here = x === ship.x && y === ship.y;
        if (!here && unitAt(state, x, y)) continue;
        const away = distance(ship.x, ship.y, x, y);
        if (away >= bestAway) continue;
        best = [x, y];
        bestAway = away;
      }
    }
  }
  // Already on the best firing tile and still here means there was nothing to
  // shoot from it -- the garrison moved, or the fog closed.
  if (!best || bestAway === 0) return false;
  if (routeTo(state, ship, best[0], best[1]) === null) return false;
  moveToward(state, ship, best[0], best[1]);
  NAVAL_TRACE.holdAimed++;
  return true;
}

/**
 * An empty magazine goes home.
 *
 * Last of the warship's branches but one, so a dry ship still rams what is
 * alongside and still hunts: a warship without missiles is not out of the
 * fight, it is back to what it was before this section. Going home is what it
 * does instead of wandering.
 */
function restockAtSea(state: GameState, ship: Unit): boolean {
  if (ammoLeft(ship) > 0) return false;
  if (resupplyBlocked(state, ship) === null) {
    resupply(state, ship);
    NAVAL_TRACE.shellRestocks++;
    return true;
  }
  const port = playerCities(state, ship.owner)
    .filter((c) => isCoastal(state, c))
    .sort((a, b) => distance(ship.x, ship.y, a.x, a.y) - distance(ship.x, ship.y, b.x, b.y))[0];
  if (!port) return false;
  const alongside = DIRS8.map(([dx, dy]) => [port.x + dx, port.y + dy] as [number, number]).filter(
    ([x, y]) => x >= 0 && y >= 0 && x < state.width && y < state.height && isWater(state, x, y),
  );
  const spot = reachable(state, ship, alongside);
  if (!spot || (spot[0] === ship.x && spot[1] === ship.y)) return false;
  moveToward(state, ship, spot[0], spot[1]);
  return true;
}

function actWarship(state: GameState, ship: Unit, helpers: NavalHelpers): void {
  NAVAL_TRACE.shellTurns++;
  const viewer = state.players[ship.owner];
  const enemies = state.units.filter(
    (u) => u.owner !== ship.owner && viewer.visible[idx(u.x, u.y, state.width)],
  );

  // Anything next to us we can beat, ship or shore.
  const adjacent = enemies
    .filter((e) => distance(e.x, e.y, ship.x, ship.y) === 1)
    .map((e) => ({ e, odds: helpers.odds(ship, e) }))
    .sort((a, b) => b.odds - a.odds)[0];
  if (adjacent && adjacent.odds >= helpers.caution) {
    tryStep(state, ship, adjacent.e.x, adjacent.e.y);
    return;
  }

  // Section 223. The counters above the lever, so the control arm answers
  // "was there ever a shot" without firing one.
  const aims = landingsAhead(state, ship.owner);
  const shot = shellTarget(state, ship, aims);
  if (shot) NAVAL_TRACE.shellChances++;
  if (ammoLeft(ship) <= 0) NAVAL_TRACE.shellDry++;
  // A shot already in hand, taken before the hunt: steaming off after a hull
  // we may not catch is worth less than damage that lands now and costs
  // nothing. What is *alongside* still comes first, above -- that is a fight
  // already judged won, and a warship cannot shell what it is touching.
  if (NAVAL.bombard > 0 && shot && shell(state, ship, shot)) return;

  // A ship worth sinking within reach: carriers first, they are full of people.
  const prey = enemies
    .filter((e) => unitType(e.type).sails && distance(e.x, e.y, ship.x, ship.y) <= NAVAL.huntRange)
    .filter((e) => helpers.odds(ship, e) >= helpers.caution)
    .sort(
      (a, b) =>
        unitType(b.type).carries - unitType(a.type).carries ||
        distance(ship.x, ship.y, a.x, a.y) - distance(ship.x, ship.y, b.x, b.y),
    )[0];
  if (prey && routeTo(state, ship, prey.x, prey.y) !== null) {
    moveToward(state, ship, prey.x, prey.y);
    return;
  }
  if (prey) {
    // Its own tile is not a place to path to; the water beside it is.
    const beside = DIRS8.map(([dx, dy]) => [prey.x + dx, prey.y + dy] as [number, number]).filter(
      ([x, y]) => x >= 0 && y >= 0 && x < state.width && y < state.height && isWater(state, x, y),
    );
    const spot = reachable(state, ship, beside);
    if (spot) {
      moveToward(state, ship, spot[0], spot[1]);
      return;
    }
  }

  // Section 224: go and get a shot at a town one of our boats is holding off.
  // Above the escort branch because this *is* escorting, and the boat it is
  // escorting is not going anywhere -- it is waiting for this. Below the hunt,
  // so a carrier full of enemy soldiers is still the better prize.
  if (NAVAL.escortHold > 0 && NAVAL.escortAim > 0) {
    const waiting = landingsAhead(state, ship.owner, true);
    if (aimForHeldLanding(state, ship, waiting)) {
      // It may have arrived with a move still in hand, in which case the shot
      // is taken now rather than next turn.
      const now = shellTarget(state, ship, waiting);
      if (now && now.onTarget && shell(state, ship, now)) NAVAL_TRACE.holdAimHit++;
      return;
    }
  }

  // Keep a loaded carrier company.
  const convoy = carriers(state, ship.owner)
    .filter((c) => (c.cargo?.length ?? 0) > 0 && distance(c.x, c.y, ship.x, ship.y) <= NAVAL.huntRange)
    .sort((a, b) => distance(ship.x, ship.y, a.x, a.y) - distance(ship.x, ship.y, b.x, b.y))[0];
  if (convoy) {
    if (distance(convoy.x, convoy.y, ship.x, ship.y) > 1) {
      const beside = DIRS8.map(([dx, dy]) => [convoy.x + dx, convoy.y + dy] as [number, number]).filter(
        ([x, y]) => x >= 0 && y >= 0 && x < state.width && y < state.height && isWater(state, x, y),
      );
      const spot = reachable(state, ship, beside);
      if (spot) moveToward(state, ship, spot[0], spot[1]);
    }
    return;
  }

  // Section 223: nothing to do and nothing to do it with. Go and fill up.
  // The counter above the lever again: `dryTry` against `dry` says whether an
  // empty warship ever gets the chance to go home.
  if (ammoLeft(ship) <= 0) NAVAL_TRACE.shellDryTry++;
  if (NAVAL.bombard > 0 && restockAtSea(state, ship)) return;

  wander(state, ship);
}

/** A ship's turn. */
export function actShip(state: GameState, ship: Unit, helpers: NavalHelpers): void {
  if (!NAVAL.enabled) return;
  if (unitType(ship.type).carries > 0) actCarrier(state, ship, helpers);
  else actWarship(state, ship, helpers);
}

// ------------------------------------------------------------------ production

/** Somebody waiting on the shore for a boat, or aboard one. */
export function passageWanted(state: GameState, playerId: number): number {
  return state.units.filter((u) => u.owner === playerId && u.wantsPassage).length;
}

/**
 * Sea left to look at: explored water with unexplored ground beside it.
 *
 * An empire that has never crossed the water does not know there is anywhere
 * to cross *to*, so it never wants a boat, so it never finds out -- which is
 * how the archipelago stayed a building race. One hull, kept looking while any
 * of the sea is still dark, is what breaks that circle.
 */
export function homeFullyKnown(state: GameState, playerId: number): boolean {
  const seen = state.players[playerId].explored;
  const labels = landmasses(state);
  const ours = new Set(playerCities(state, playerId).map((c) => labels[idx(c.x, c.y, state.width)]));
  if (ours.size === 0) return false;
  for (let i = 0; i < labels.length; i++) {
    if (ours.has(labels[i]) && !seen[i]) return false;
  }
  return true;
}

export function moreSeaToSee(state: GameState, playerId: number): boolean {
  const seen = state.players[playerId].explored;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (!seen[idx(x, y, state.width)] || !isWater(state, x, y)) continue;
      for (const [dx, dy] of DIRS8) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= state.width || ny >= state.height) continue;
        if (!seen[idx(nx, ny, state.width)]) return true;
      }
    }
  }
  return false;
}

/**
 * Stranded: no enemy town known, and every island we hold has been walked
 * end to end. The one case where a ship is wanted before anybody has asked.
 *
 * Asked of the islands themselves rather than of the edge of the unknown,
 * because every coast touches unexplored sea and that edge never empties.
 */
export function stranded(state: GameState, playerId: number): boolean {
  const seen = state.players[playerId].explored;
  const known = state.cities.some(
    (c) => c.owner !== playerId && !state.players[c.owner]?.barbarian && seen[idx(c.x, c.y, state.width)],
  );
  if (known) return false;
  const labels = landmasses(state);
  const ours = new Set(playerCities(state, playerId).map((c) => labels[idx(c.x, c.y, state.width)]));
  if (ours.size === 0) return false;
  for (let i = 0; i < labels.length; i++) {
    if (ours.has(labels[i]) && !seen[i]) return false;
  }
  return true;
}

/**
 * A ship this city should build, if the empire needs one and this is the place.
 * One yard at a time: a carrier already on the slips anywhere counts.
 */
export function shipToBuild(
  state: GameState,
  city: City,
  offered: UnitTypeDef[],
): ProductionItem | null {
  if (!NAVAL.enabled || !isCoastal(state, city)) return null;
  const carrier = offered.find((u) => u.carries > 0);
  const warship = offered.find((u) => u.sails && u.attack > 0);
  const building = (pick: (t: UnitTypeDef) => boolean) =>
    playerCities(state, city.owner).filter(
      (c) => c.producing.kind === 'unit' && pick(unitType(c.producing.id)) && c.id !== city.id,
    ).length;

  const waiting = passageWanted(state, city.owner);
  const lost = stranded(state, city.owner);
  // Or: everything we can walk to has been walked, there is sea nobody has
  // looked at, and nothing afloat to look with. One hull then pays for itself
  // in knowing where the world is -- and the condition is *our own ground is
  // exhausted*, so on a continent, where there is always more to see on foot,
  // this never fires and nobody wastes forty shields on a raft.
  const blind =
    carriers(state, city.owner).length + warships(state, city.owner).length === 0 &&
    homeFullyKnown(state, city.owner) &&
    moreSeaToSee(state, city.owner);
  if (carrier && (waiting > 0 || lost || blind)) {
    const want = Math.min(NAVAL.maxCarriers, Math.max(1, Math.ceil(waiting / carrier.carries)));
    const have = carriers(state, city.owner).length + building((t) => t.carries > 0);
    if (have < want) {
      // Section 209: the lever's bill, which nothing else in the harness could
      // read. An agent asking for passage raises `waiting`, so it can put a
      // hull in a yard -- and a hull is 35 to 40 shields that did not go into
      // a garrison. The sweep and the probe both had **no ships column at
      // all**, which is the fourth time a pre-registered read has gone looking
      // for one; see `a-pre-registered-read-needs-a-column`. Caught before the
      // run this time rather than after it.
      NAVAL_TRACE.carrierCityTurns++;
      if (waiting > 0) NAVAL_TRACE.carrierCityTurnsForPassage++;
      return { kind: 'unit', id: carrier.id };
    }
  }
  if (warship) {
    const viewer = state.players[city.owner];
    const threat = state.units.some(
      (u) => u.owner !== city.owner && unitType(u.type).sails && viewer.visible[idx(u.x, u.y, state.width)],
    );
    const convoys = carriers(state, city.owner).length;
    const want = Math.min(NAVAL.maxWarships, (threat ? 1 : 0) + convoys);
    const have = warships(state, city.owner).length + building((t) => t.sails && t.attack > 0);
    if (have < want) return { kind: 'unit', id: warship.id };
  }
  return null;
}
