import { distance, idx } from '../engine/grid';
import {
  axesCarried,
  breathShare,
  breathSpares,
  conditionDefence,
  KNIT,
  knitsMidFight,
  sparedByBlast,
  SERGEANT,
  BULWARK,
  blastRadius,
  burstsOnDeath,
  catchesBystander,
  FIRE_HIRED,
  flattensGround,
  setsAlight,
  breaksOff,
  corrodesDefence,
  ignoresWalls,
  plunderFor,
  shieldedByBulwark,
  WRECKER,
  wrecksCities,
  RECKONER,
  reckons,
  firstStrikesOf,
  hasUpgrade,
  shrugsFirstBlow,
  upgradeAttack,
  upgradeDefence,
  piercesDefence,
  wardShare,
} from './upgradeEffects';
import { noteClash, noteFight } from './diplomacy';
import { noteAttacked, noteDied } from './detection';
import { uncover } from './disguise';
import { drownCargo } from './ships';
import { BUILDINGS } from '../model/buildings';
import { RAISED } from '../model/upgrades';
import { hasPerk } from '../model/perks';
import { defenseOf } from '../model/terrain';
import { headcount, needsAmmo, unitType, maxHp } from '../model/units';
import type { DamageKind, City, GameState, Unit } from '../model/types';
import { cityAt, log, tilesChanged, unitAt, withRng } from './gamestate';
import { militiaStrength, supplyQuality, workingBuildings, SUPPLY } from './city';
import { hasFlag } from './rules';
import { COWED, SPELL_TURNS, applyStatus, hasStatus } from './status';
import { RUINS, isWarden } from './ruins';
import { cityFollyBonus, empireBonus, heldFollies, isMounted, isShellCaste } from './follyEffects';
import { BURROW } from './burrow';
import { OMNISCIENCE, knowsEverything } from './research';
import { WATERSIDE, besideWater, inviteIn, scatter } from './dispersal';

/**
 * Civ2-flavoured combat: two strengths, repeated coin flips, one survivor.
 *
 * Because a "Ten Orcs" unit has ten orcs' worth of both strength and health,
 * a large group is genuinely, deliberately powerful — and dies all at once
 * when it finally loses. That asymmetry is the whole point of the tech ladder.
 */

export const VETERAN_BONUS = 1.5;

/** What a chosen perk is worth where it simply multiplies something. */
export const PERK_BONUS = 1.25;

/**
 * What each rank multiplies strength by.
 *
 * Rank 1 is the old veteran bonus exactly, so the common case is unchanged and
 * the balance measured against it still holds. The two above are new and
 * deliberately smaller steps -- a unit that has survived three wars should be
 * frightening, not decisive on its own.
 */
export const RANK_BONUS = [1, VETERAN_BONUS, 1.75, 2] as const;
export const MAX_RANK = RANK_BONUS.length - 1;

/**
 * Experience, and where it comes from.
 *
 * Killing teaches most, surviving a fight teaches something, and damage a unit
 * did not choose teaches nothing at all -- a dragon's breath catching a
 * bystander, or a sapper going up, is not a lesson. That rule is mechanical as
 * much as thematic: a blast hits both sides, so counting it would have a
 * sapper promoting the survivors it was aimed at.
 *
 * Divided by the size of the group, because Ten Orcs winning a fight is ten
 * orcs each learning a tenth of it. Without that the counting ladder would
 * double as an experience ladder, and the biggest unit would both hit hardest
 * and improve fastest.
 */
export const XP = {
  kill: 50,
  survive: 15,
  /** Taking a city off somebody. */
  city: 60,
  /** Taking one off somebody so thoroughly that it stops being a city. */
  raze: 120,
  thresholds: [0, 100, 300, 700],
} as const;

export function rankBonus(unit: Unit): number {
  return RANK_BONUS[Math.min(unit.rank, MAX_RANK)] ?? 1;
}

/** Give a unit experience, and promote it if that is enough. */
export function awardXp(state: GameState, unit: Unit, amount: number): boolean {
  unit.xp += amount / Math.max(1, unitType(unit.type).count);
  let promoted = false;
  while (unit.rank < MAX_RANK && unit.xp >= XP.thresholds[unit.rank + 1]) {
    unit.rank++;
    promoted = true;
  }
  if (promoted) {
    log(state, `${unitType(unit.type).name} is promoted.`, 'good', unit.owner, 'promote', [
      unit.x,
      unit.y,
    ]);
  }
  return promoted;
}
/**
 * What digging in is worth to a defender.
 *
 * Held in an object as well as a constant so a sweep can vary it. This is the
 * lever that decides whether attack or defence is the better buy: defence is
 * multiplied by this, by terrain, and by any city building, where attack is
 * multiplied by nothing except a siege bonus. A faction that trades defence for
 * attack -- which is the Horde, by design -- is paying for the weaker currency.
 */
export const FORTIFY_BONUS_REF = { value: 1.5 };

/** The value itself, for anything that only needs to read it. */
export const FORTIFY_BONUS = FORTIFY_BONUS_REF.value;
/** Chance a survivor is promoted after winning a fight. */
export const PROMOTION_CHANCE = 0.25;

export interface StrengthBreakdown {
  total: number;
  base: number;
  veteran: boolean;
  fortified: boolean;
  terrainMult: number;
  wallsMult: number;
  siegeMult: number;
  /** Attack multiplier from sallying out of a city that has the means. */
  sallyMult: number;
  berserk: boolean;
  /** Section 121: something enormous shouted at it, and it is swinging softly. */
  cowed?: boolean;
}

/**
 * What a thrower is worth once it has thrown the thing it fights with.
 *
 * Deliberately brutal. The throw itself hits hard and from two tiles away with
 * no reply, so the price of using it has to be steep enough that an axethrower
 * is a decision rather than a free opening move every turn.
 */
export const DISARMED_ATTACK = 0.25;

/**
 * Turns before a thrower has fetched its own axe back.
 *
 * Two, so it throws every other fight rather than once and then never again.
 * Lives here rather than in `abilities` because the axe now leaves the hand
 * during a first strike, and `abilities` already imports from this module --
 * the other direction would be a cycle.
 */
export const REARM_TURNS = 2;

/** Extra magical resistance per rank, on top of a creature's own. */
export const RESIST_PER_RANK = 0.08;

/** Nothing is ever immune. A cap keeps a notorious dragon killable. */
export const MAX_RESIST = 0.75;

/**
 * How much of a blow of this kind the unit shrugs off, 0..1.
 *
 * Currently zero for everything, because no creature declares `magicResist`
 * yet -- see the note on that field. The mechanism is here so the advances in
 * DESIGN_QUEUE section 11 have something to switch on, and so the numbers can
 * be measured when they are chosen rather than arriving with them.
 */
export function resistance(unit: Unit, kind: DamageKind): number {
  // Section 155, `mage-warden`: half of any attack, whatever it is made of.
  // Here rather than in the combat loop for the reason the note on
  // `applyDamage` gives -- this is the one place health comes off a unit, so
  // a ward put here cannot be forgotten at one of the half-dozen sites that
  // deal damage. Burning is not an attack and takes its health directly, so
  // it is not covered, which is the right answer rather than an oversight.
  const ward = wardShare(unit);
  if (kind !== 'magic') return ward;
  const base = unitType(unit.type).magicResist ?? 0;
  if (base <= 0) return ward;
  return Math.min(MAX_RESIST, base + unit.rank * RESIST_PER_RANK + ward);
}

/**
 * The one place health comes off a unit, so resistance cannot be forgotten at
 * one of the half-dozen sites that deal damage.
 *
 * Returns what was actually dealt, which is not always what was asked for --
 * the caller usually wants that figure for the log rather than the number it
 * passed in.
 */
/**
 * The one killing blow a Mostly Volatile sapper walks away from.
 *
 * Section 11 left a question open: does the saved sapper detonate on the blow
 * it survived, or does the blast wait for the second? It waits, and it does so
 * *by falling out of the rules already there* rather than by a special case --
 * a sapper only detonates when it dies, and this one did not die. Surviving
 * and going off would have been a lot of value out of one perk.
 *
 * Intercepted here rather than in the combat loop so it covers every way a
 * unit can be killed: an exchange, somebody else's blast, or a fire.
 */
function survivesOnce(unit: Unit, wouldBeFatal: boolean): boolean {
  if (!wouldBeFatal) return false;
  if (!hasPerk(unit, 'mostly-volatile')) return false;
  if (unit.reprieved) return false;
  unit.reprieved = true;
  return true;
}

export function applyDamage(unit: Unit, amount: number, kind: DamageKind): number {
  if (amount <= 0) return 0;
  const dealt = Math.round(amount * (1 - resistance(unit, kind)));
  unit.hp -= dealt;
  // Left standing on one hit point, the once. Reported as the full damage
  // dealt regardless, so nothing downstream has to know it was interrupted.
  if (survivesOnce(unit, unit.hp <= 0)) unit.hp = 1;
  return dealt;
}

/** What this creature's blows are made of. */
export function damageKindOf(unit: Unit): DamageKind {
  return unitType(unit.type).damageKind ?? 'physical';
}

/**
 * Magic that leaves something behind.
 *
 * Only magical damage carries a spell, which is what makes the two advances
 * worth reaching for a side that has magical units and worth nothing at all to
 * a side that has none. An axe stays an axe.
 *
 * Applied to a target that survived: setting a corpse alight teaches nobody
 * anything, and a status on a unit about to be removed is a wasted lookup.
 */
export function applySpellEffects(state: GameState, attacker: Unit, target: Unit): void {
  if (target.hp <= 0) return;
  if (damageKindOf(attacker) !== 'magic') return;
  const owner = state.players[attacker.owner];
  const fire = hasFlag(owner, 'pyromancy');
  const ice = hasFlag(owner, 'cryomancy');
  if (!fire && !ice) return;

  // One spell per blow. Casting both left a target burning *and* frozen, which
  // is not a thing that happens to anybody; and simply letting the second
  // overwrite the first would have quietly made whichever advance ran first
  // worthless to anyone holding both, which is a worse bug for being invisible.
  //
  // Alternated on the turn rather than rolled for, deliberately: this runs on
  // every blow in the game, and drawing from the seeded stream here would shift
  // everything downstream of it to answer a question that does not need
  // randomness.
  const casts: 'burning' | 'frozen' =
    fire && ice ? (state.turn % 2 === 0 ? 'burning' : 'frozen') : fire ? 'burning' : 'frozen';
  // Section 111: with the Argument With The Sky, the weather holds its grudge longer.
  const lasts = heldFollies(state, attacker.owner).reduce((m, b) => m * (b.spellTurnsMult ?? 1), 1);
  applyStatus(target, casts, SPELL_TURNS[casts] * lasts);
}

/** What a dragon's breath does to whatever is standing behind its target. */
export const BREATH_CARRY = 0.6;

/**
 * Give a thrower its weapon back.
 *
 * Two ways to earn it, both requiring the unit to do something rather than
 * wait: walk into a friendly city, or kill somebody and pick their axe up off
 * the floor.
 */
/**
 * Why this unit cannot pick up a fresh axe, or null if it can.
 *
 * Reaching a city is enough; it does not have to get inside one. A thrower that
 * had to stand on the tile would be turned away by its own garrison, which is
 * an absurd way to lose a unit's usefulness for the rest of a war.
 */
export function resupplyBlocked(state: GameState, unit: Unit): string | null {
  const type = unitType(unit.type);
  const wantsAxe = type.throwsWeapon && unit.disarmed;
  const wantsMissiles = needsAmmo(unit);
  if (!type.throwsWeapon && type.ammo <= 0) return 'This unit has nothing to restock.';
  if (!wantsAxe && !wantsMissiles) {
    return type.throwsWeapon ? 'It already has its axe.' : 'It is already loaded.';
  }
  if (unit.moves <= 0) return 'No movement left this turn.';
  const near = state.cities.some(
    (c) => c.owner === unit.owner && distance(c.x, c.y, unit.x, unit.y) <= 1,
  );
  if (!near) return 'No city of yours within reach.';
  return null;
}

/**
 * Draw a fresh axe from a neighbouring city.
 *
 * Costs the rest of the turn, which is what stops it being free: a thrower can
 * loose its axe or restock it, not both, so the reach it gets in exchange for
 * being weak afterwards still has a price.
 */
export function resupply(state: GameState, unit: Unit): boolean {
  if (resupplyBlocked(state, unit) !== null) return false;
  const type = unitType(unit.type);
  // A city has a whole armoury in it, so this fills the magazine rather than
  // handing over one missile the way a neighbour in the field does.
  if (type.ammo > 0 && needsAmmo(unit)) {
    unit.ammo = type.ammo;
    log(state, `${type.name} loads up from the city stores.`, 'good', unit.owner, 'promote', [unit.x, unit.y]);
  }
  rearm(state, unit, 'draws a fresh axe from the stores');
  unit.moves = 0;
  return true;
}

export function rearm(state: GameState, unit: Unit, how: string): void {
  if (!unit.disarmed) return;
  unit.disarmed = false;
  // Whichever way the axe came back, the slow way is no longer pending.
  delete unit.rearmIn;
  // And it has a full hand again, which for a Twin Thrower is two.
  delete unit.axesThrown;
  log(state, `${unitType(unit.type).name} ${how}.`, 'good', unit.owner, 'promote', [unit.x, unit.y]);
}

/**
 * A dragon's breath carries past whatever it hit, into the tile directly
 * behind, along the line it was already travelling.
 *
 * It does not check whose side that unit is on. Positioning is the whole
 * mechanic: a dragon lined up behind your own front rank will cook it.
 *
 * Returns whatever it caught, or null.
 */
export function breatheThrough(
  state: GameState,
  attacker: Unit,
  target: Unit,
  damageDealt: number,
): Unit | null {
  if (!unitType(attacker.type).lineBreath || damageDealt <= 0) return null;
  const bx = target.x + (target.x - attacker.x);
  const by = target.y + (target.y - attacker.y);
  const behind = unitAt(state, bx, by);
  if (!behind) return null;
  // Section 155, `dragon-wyrm`: *"no longer has the carries-into-the-tile-
  // behind friendly-fire risk"*. It still carries on -- that is the whole
  // mechanic -- it simply stops at its own. Finally learns to aim.
  if (behind.owner === attacker.owner && breathSpares(attacker)) return null;

  // Section 155, `dragon-elder`: an older dragon's breath carries further through.
  const carried = Math.max(1, Math.round(damageDealt * breathShare(attacker, BREATH_CARRY)));
  applyDamage(behind, carried, damageKindOf(attacker));
  log(
    state,
    `The breath carries on into ${unitType(behind.type).name} for ${carried}.`,
    behind.owner === attacker.owner ? 'bad' : 'combat',
    attacker.owner,
    undefined,
    [behind.x, behind.y],
  );
  if (behind.hp <= 0) destroyUnit(state, behind, 'is burned away behind the line');
  return behind;
}

export function attackStrength(state: GameState, attacker: Unit, defender: Unit): StrengthBreakdown {
  const type = unitType(attacker.type);
  const owner = state.players[attacker.owner];
  const defenderCity = cityAt(state, defender.x, defender.y);
  const berserk = hasFlag(owner, 'berserk');

  // Section 155 slice 6, `wf-brute-wrecker`: charged by the wall, not by the
  // hour. Through the siege multiplier, which is the figure this game already
  // uses for "brought along to knock something down".
  const siegeMult =
    defenderCity && wrecksCities(attacker, true)
      ? type.siegeBonus * WRECKER.againstCities
      : defenderCity
        ? type.siegeBonus
        : 1;

  // Charging out of your own city with something encouraging behind you. The
  // Horde's answer to walls: no help at all if you sit still, considerable
  // help if you come out and meet them.
  const homeCity = cityAt(state, attacker.x, attacker.y);
  const sallyMult =
    homeCity && homeCity.owner === attacker.owner
      ? 1 + workingBuildings(state, homeCity).reduce((sum, b) => sum + (BUILDINGS[b]?.sallyBonus ?? 0), 0)
      : 1;

  // Section 111: built beside the Loudest Rock, and it swings a little harder for good.
  let total = type.attack + (attacker.drilled ?? 0);
  // Section 155: and whatever its upgrade is worth, plus whatever is standing
  // around it. Added to the base beside `drilled` so it scales with the
  // headcount, which is the rule every other flat addition here follows --
  // and floored, since a Dread Knight is allowed to make a creature worse and
  // not to switch it off.
  //
  // **Guarded on the bonus being non-zero, which matters more than it looks.**
  // An unconditional `Math.max(COWED.floor, ...)` here would quietly raise the
  // attack of anything whose base is below one -- in a game with the box
  // unticked, where nothing of section 155 is supposed to happen at all.
  // Section 155 slice 6: the defender is passed now, because nine of the new
  // factions' upgrades are conditional on *what they are swinging at* -- a
  // city, a Horde unit, a spirit, something standing in the open.
  const upgraded = upgradeAttack(state, attacker, defender);
  if (upgraded !== 0) total = Math.max(COWED.floor, total + upgraded);
  // Section 155: and a raised skeleton swings at half what it was a copy of.
  // Read straight off the field rather than through `sim/raising`, which
  // imports the mover, which imports this -- and `RAISED` is model data with
  // no such problem.
  if (attacker.raised !== undefined) total *= RAISED.scale;
  // Section 125: and the Old Queen's Shell, which is empire-wide and only ever
  // about two castes. Added to the base alongside `drilled` so it scales with
  // the headcount below, exactly as a point of drill does.
  if (isShellCaste(attacker)) {
    total += empireBonus(state, attacker.owner, (b) => b.casteAttack);
  }
  // Section 121: and a point off it for anything an Ogre Clan Brute bellowed at
  // last turn. Taken here, off the base, so it scales with the stack the way
  // every other attack number does -- and floored, so the cheapest units are
  // made worse rather than switched off.
  const cowed = hasStatus(attacker, 'cowed');
  if (cowed) total = Math.max(COWED.floor, total - COWED.attack);
  // Losses. Ten Orcs that have taken half the damage they can take are Five
  // Orcs, and swing like five, which is what stops a big enough stack being
  // the answer to every question in the game. A singleton is unaffected.
  total *= headcount(attacker);
  // Nothing left to fight with but hands and regret.
  if (attacker.disarmed) total *= DISARMED_ATTACK;
  // Hungry, lost, and a long way from anyone who knows the way home. Graded
  // rather than a cliff edge: a step past the line is slightly worse off, not
  // suddenly useless.
  const supplied = supplyQuality(state, attacker);
  if (supplied < 1) total *= SUPPLY.attackPenalty + (1 - SUPPLY.attackPenalty) * supplied;
  total *= rankBonus(attacker);
  if (hasPerk(attacker, 'bloodied')) total *= PERK_BONUS;
  total *= siegeMult;
  total *= sallyMult;
  // Section 125: it was there first, and simply waited to be noticed. Applied
  // after the multipliers rather than to the base, because what is being paid
  // for is the surprise rather than the creature.
  if (attacker.ambushing) total *= BURROW.ambush;
  if (berserk) total *= 1.25;
  // Section 152: a Naiad is only really itself near its own water. The one
  // tier on the Unbound roster the bible says maps onto no existing template,
  // and the condition is read off the map here rather than written into the
  // creature's line -- a conditional bonus baked into base stats is a unit
  // that is simply better, which is the opposite of conditional.
  if (besideWater(state, attacker)) total *= 1 + WATERSIDE.bonus;
  // Section 124: there is nothing left to learn, and it shows in the swing.
  if (knowsEverything(owner)) total *= 1 + OMNISCIENCE.attack;

  return {
    total,
    base: type.attack,
    veteran: attacker.rank > 0,
    fortified: false,
    terrainMult: 1,
    wallsMult: 1,
    siegeMult,
    sallyMult,
    berserk,
    cowed,
  };
}

/**
 * Defensive strength, optionally against a specific attacker.
 *
 * The attacker matters because siege engines are built to ignore walls. A
 * defender otherwise stacks terrain (up to x3), the free fortify bonus for
 * standing in a city (x1.5), walls (x2) and veterancy (x1.5) — up to x13.5,
 * which put a walled hill city beyond anything the AI would willingly attack
 * and left almost every game to be decided on points.
 */
export function defenseStrength(
  state: GameState,
  defender: Unit,
  attacker?: Unit,
): StrengthBreakdown {
  const type = unitType(defender.type);
  const owner = state.players[defender.owner];
  const here = idx(defender.x, defender.y, state.width);
  const ground = defenseOf(state.terrain[here], state.specials[here]);
  const city = cityAt(state, defender.x, defender.y);
  const berserk = hasFlag(owner, 'berserk');

  // Siege units bring the walls down; that is what they are for. Anything a
  // siege engine cannot simply knock over still counts.
  //
  // Section 223: and so does a warship's broadside. `breaksWalls` is the same
  // answer to this question without the rest of what `siegeBonus` means -- see
  // CreatureDef, where the distinction is spelled out.
  const siegeAttacker =
    attacker !== undefined &&
    (unitType(attacker.type).siegeBonus > 1 || unitType(attacker.type).breaksWalls);
  // Section 122: and a Bilge Wraith simply comes through them. Every wall in
  // the city, siege-proof or not -- it is not knocking anything down, it is
  // ignoring the question. Note it takes nothing off the defender's own
  // strength, the ground it stands on or its fortifying: only the buildings.
  const throughWalls = attacker !== undefined && unitType(attacker.type).ignoresWalls;
  // Section 155 slice 6, `slinger-quiver`: having the arrows turns out to
  // matter. `defenseStrength` is computed once and held for the fight, so
  // there is no "first round" to ignore -- this is the whole wall.
  const wallsMult =
    city && !throughWalls && !ignoresWalls(attacker)
      ? workingBuildings(state, city).reduce((mult, id) => {
          const def = BUILDINGS[id];
          if (!def?.defenseMult) return mult;
          if (siegeAttacker && def.negatedBySiege) return mult;
          return mult * def.defenseMult;
        }, 1)
      : 1;
  const fortified = defender.order === 'fortified' || city !== undefined;

  // Section 111: the Long Vigil, for anything that rides.
  let total = type.defense + (isMounted(defender) ? empireBonus(state, defender.owner, (b) => b.mountedDefense) : 0);
  // Section 155, the other foot. Floored at zero rather than at `COWED.floor`,
  // since a Berserker deliberately gives a point up and ought to be allowed
  // to -- and guarded the same way, so a game without upgrades is untouched.
  //
  // `piercesDefence` is the attacker's contribution: a Heavy Thrower's target
  // holds the line one point worse. Taken off the base with everything else,
  // so it scales with the headcount the way a point of drill does.
  const shielded =
    upgradeDefence(state, defender) + conditionDefence(defender) - piercesDefence(attacker);
  if (shielded !== 0) total = Math.max(0, total + shielded);
  // Section 155, the other foot: half of what it was, holding the line too.
  if (defender.raised !== undefined) total *= RAISED.scale;
  // Slice 6, `spitter-corrosive`: it does not strike harder, it simply
  // arrives in more places. Applied after the multipliers rather than to the
  // base, because what is being got past is the whole of the defence.
  total *= corrodesDefence(attacker);
  // Section 152: The Standing Watch, which guards one settlement and has not
  // been told what it used to guard. Added to the base, so it scales with the
  // stack the way a point of drill does on the other side -- and only where
  // the thing is standing, which is what makes it a city folly rather than an
  // empire one.
  if (city && city.owner === defender.owner) {
    total += cityFollyBonus(city, (b) => b.garrisonDefense);
  }
  // Section 123: and what a thing that guards a ruin is worth holding it, which
  // is a number measurement has opinions about -- see `RUINS.wardenDefence`.
  if (RUINS.wardenDefence !== 1 && isWarden(defender)) total *= RUINS.wardenDefence;
  // The same losses, on the other foot: fewer of them left to hold the line.
  total *= headcount(defender);
  total *= rankBonus(defender);
  if (hasPerk(defender, 'dug-in')) total *= PERK_BONUS;
  // Through `defenseOf`, so a tile whose special is a rule rather than a
  // number -- section 66's defensive ground -- reaches the fight.
  // Section 155 slice 6, `sylph-stilled`: the air is still, and so is
  // whatever the hill was going to be worth. Its own defence still counts --
  // this takes away the attacker's view of the ground, not the spirit.
  total *= flattensGround(defender) ? 1 : ground;
  if (fortified) total *= FORTIFY_BONUS_REF.value;
  total *= wallsMult;
  if (berserk) total *= 0.75;
  // Section 152, the other foot: the same water, worth the same share. Both
  // directions, because what the bonus is about is the Naiad being somewhere
  // it belongs rather than it being on the front foot.
  if (besideWater(state, defender)) total *= 1 + WATERSIDE.bonus;

  return {
    total,
    base: type.defense,
    veteran: defender.rank > 0,
    fortified,
    terrainMult: ground,
    wallsMult,
    siegeMult: 1,
    sallyMult: 1,
    berserk,
  };
}

/**
 * Damage per exchange, scaled so that a fight resolves in a bounded number of
 * rounds no matter how large the units are. Both sides use the same figure, so
 * a health advantage still translates fully into rounds survived.
 */
export function damagePerRound(attackerMaxHp: number, defenderMaxHp: number): number {
  return Math.max(1, Math.round(Math.max(attackerMaxHp, defenderMaxHp) / 15));
}

export interface CombatResult {
  attackerId: number;
  defenderId: number;
  attackerWon: boolean;
  rounds: number;
  attackerHp: number;
  defenderHp: number;
  attackStrength: number;
  defenseStrength: number;
  /** Set when the winner earned a promotion out of it. */
  promoted: boolean;
  /** The defender was finished off outright rather than fought. */
  executed: boolean;
  /**
   * The attacker broke off rather than dying, and is owed a step backwards.
   * The caller must move it or finish it: it is standing on one hit point in
   * front of the thing that nearly killed it.
   */
  withdrew?: boolean;
}

/**
 * Can this attacker simply finish off a wounded defender?
 *
 * Deliberately restricted to a defender no larger than the attacker. Without
 * that guard a single Death Knight could delete Ten Orcs by catching them
 * wounded, which would make it far and away the strongest thing in the game.
 */
export function canExecute(attacker: Unit, defender: Unit): boolean {
  const a = unitType(attacker.type);
  const d = unitType(defender.type);
  if (a.executeChance <= 0) return false;
  // Measured in shields rather than health. Health used to stand in for how
  // big a thing was, because it scaled with the count; now that it does not,
  // price is the honest measure -- and without this a Death Knight could once
  // again delete Ten Orcs, which is the exact thing the guard exists to stop.
  if (d.cost > a.cost) return false;
  return defender.hp < d.hp * 0.5;
}

/** Share of a neighbour's health an exploding club takes off. */
export const CLUB_BLAST = 0.15;
/** What the ogre keeps of its own blast. It minds, but less. */
export const CLUB_SELF = 0.4;
/** Share of health the ground taking sides costs everyone nearby. */
export const CLUB_QUAKE = 0.12;

/**
 * What an ogre's club does after the swing has landed.
 *
 * DESIGN_QUEUE section 11 asked for three, and they differ in *who* they catch
 * rather than in how hard they hit:
 *
 * - **Fiery** sets the target alight and nothing else. The only one that is
 *   safe to swing next to your own line.
 * - **Exploding** goes off at the target, catching everything around it, friend
 *   and enemy alike, and the ogre takes a share of its own blast.
 * - **Quake** shakes the ground under everything next to the *ogre*, which is a
 *   different shape entirely: it is a way out of being surrounded.
 *
 * All three run after the fight resolves, so a dead ogre swings no club and a
 * dead target still burns nobody.
 */
/**
 * Section 155, `ogre-brawler`: *"attacks hit the defender and one adjacent
 * unit at half damage"*.
 *
 * One bystander, not all of them: a wide flat arc catches the next thing
 * along, and an ogre that hit everything standing near its target would be a
 * sapper. Picked as the **nearest to the attacker**, ties by lower health,
 * which is the one it would plausibly have caught on the way through.
 *
 * Taken off the damage actually dealt rather than off the ogre's strength, so
 * a swing that barely landed barely splashes.
 */
function brawlerSwing(state: GameState, attacker: Unit, defender: Unit): void {
  // Section 155 slice 6: the Volley Spitter shares this. *"Hits every enemy
  // on the target tile and one adjacent tile"* -- and every enemy on a tile
  // is one enemy, because this game puts one unit on a tile.
  const share = catchesBystander(attacker);
  if (share <= 0 || attacker.hp <= 0) return;
  const dealt = maxHp(defender) - Math.max(0, defender.hp);
  if (dealt <= 0) return;
  const bystander = state.units
    .filter(
      (u) =>
        u.id !== defender.id &&
        u.id !== attacker.id &&
        u.owner !== attacker.owner &&
        u.hp > 0 &&
        distance(u.x, u.y, defender.x, defender.y) === 1,
    )
    .sort(
      (a, b) =>
        distance(a.x, a.y, attacker.x, attacker.y) - distance(b.x, b.y, attacker.x, attacker.y) ||
        a.hp - b.hp,
    )[0];
  if (!bystander) return;
  applyDamage(bystander, Math.max(1, Math.round(dealt * share)), damageKindOf(attacker));
  log(
    state,
    `${unitType(attacker.type).name} catches ${unitType(bystander.type).name} on the backswing.`,
    'combat',
    attacker.owner,
    undefined,
    [bystander.x, bystander.y],
    attacker.id,
  );
  if (bystander.hp <= 0) destroyUnit(state, bystander, 'is caught on the backswing', attacker);
}

function clubEffects(state: GameState, attacker: Unit, target: Unit): void {
  if (attacker.hp <= 0) return;
  if (unitType(attacker.type).base !== 'ogre') return;

  if (hasPerk(attacker, 'fiery-club') && target.hp > 0) {
    applyStatus(target, 'burning', SPELL_TURNS.burning);
    log(state, `${unitType(target.type).name} is set alight.`, 'combat', attacker.owner,
        undefined, [target.x, target.y], target.id);
  }

  const sweep = (centre: Unit, share: number, hostileOnly: boolean, cue: string, how: string) => {
    const caught = state.units.filter(
      (u) =>
        u.id !== attacker.id &&
        u.hp > 0 &&
        distance(u.x, u.y, centre.x, centre.y) <= 1 &&
        (!hostileOnly || u.owner !== attacker.owner),
    );
    if (caught.length === 0 && !hostileOnly) return;
    const killed: Unit[] = [];
    for (const victim of caught) {
      // A blast is a blast: nothing magical resists being stood next to one.
      applyDamage(victim, Math.max(1, Math.round(maxHp(victim) * share)), 'physical');
      if (victim.hp <= 0) killed.push(victim);
    }
    if (caught.length > 0) {
      log(state, `${unitType(attacker.type).name} ${how}, catching ${caught.length} unit(s).`,
          'combat', attacker.owner, cue as never, [centre.x, centre.y], attacker.id);
      heardBy(state, caught, attacker.owner, `A ${unitType(attacker.type).name}'s club goes off beside`, [
        centre.x,
        centre.y,
      ]);
    }
    // Section 165: out through the one door, not around it.
    //
    // This used to splice each one straight out of `state.units` and log it,
    // which skipped everything `destroyUnit` does on the way: an Unbound unit
    // caught by a club **did not scatter**, was never offered to a Spirit
    // Party, and was told *"does not get up"* -- the one sentence that
    // faction's whole rule exists to make untrue.
    //
    // The `cause` argument is what makes this a replacement rather than an
    // addition: `destroyUnit` logs `${name} ${cause}.`, so the line a player
    // reads is the same line, and a spirit that comes apart instead gets the
    // scatter line rather than both.
    for (const victim of killed) {
      destroyUnit(state, victim, 'does not get up', attacker);
    }
  };

  if (hasPerk(attacker, 'exploding-club')) {
    sweep(target, CLUB_BLAST, false, 'explosion', 'brings the club down and it goes off');
    // Its own blast, at a discount. Never enough to kill it outright, because a
    // unit that explodes itself on a win is a perk nobody would ever choose.
    const self = Math.max(1, Math.round(maxHp(attacker) * CLUB_BLAST * CLUB_SELF));
    attacker.hp = Math.max(1, attacker.hp - self);
  }

  if (hasPerk(attacker, 'quake-club')) {
    sweep(attacker, CLUB_QUAKE, true, 'explosion', 'hits the ground rather than the ogre in front');
  }
}

export function resolveCombat(state: GameState, attacker: Unit, defender: Unit): CombatResult {
  // Section 136: a lie does not survive contact. Whichever of these two is
  // pretending, the other now knows -- and each is uncovered only to the side
  // that touched it, because finding a spy should be worth something to the
  // finder rather than being an announcement to the map.
  //
  // Here rather than in the mover, because this is the one place every fight
  // in the game goes through, however it started.
  uncover(defender, attacker.owner);
  uncover(attacker, defender.owner);
  // Section 204: the turn somebody finally swung at it, which is the gap the
  // section is really measuring. Both ways round -- an agent has `attack: 0`
  // and cannot start a fight, but it can be the attacker of record when a
  // disguised one is walked into.
  noteAttacked(state, defender, attacker.owner);
  noteAttacked(state, attacker, defender.owner);
  // Section 116: a war is something that has actually been fought.
  noteClash(state, attacker.owner, defender.owner);
  // Section 135: and it sours what stands between them. Charged to whoever is
  // about to lose somebody -- which is the attacker unless it wins, and that
  // is known below rather than here, so the call is made at the end.
  const souredBy = (loser: number) => noteFight(state, attacker.owner, defender.owner, loser);
  if (canExecute(attacker, defender)) {
    const executed = withRng(state, (rng) => rng.chance(unitType(attacker.type).executeChance));
    if (executed) {
      defender.hp = 0;
      return {
        attackerId: attacker.id,
        defenderId: defender.id,
        attackerWon: true,
        rounds: 0,
        attackerHp: attacker.hp,
        defenderHp: 0,
        attackStrength: 0,
        defenseStrength: 0,
        promoted: false,
        executed: true,
      };
    }
  }

  const atk = attackStrength(state, attacker, defender);
  const def = defenseStrength(state, defender, attacker);
  const atkMax = maxHp(attacker);
  const defMax = maxHp(defender);
  const dmg = damagePerRound(atkMax, defMax);
  // The strengths above already count the losses each side arrived with, so
  // divide those out to get the part that does not change during the fight.
  // Everything else -- terrain, walls, rank, supply -- is fixed for the
  // duration; only the headcount moves, and it moves every round.
  const atkStatic = atk.total / Math.max(0.0001, headcount(attacker));
  const defStatic = def.total / Math.max(0.0001, headcount(defender));

  // Section 155, `footman-sergeant`: *"adjacent Footmen ignore the first point
  // of damage taken each combat"*.
  //
  // **"The first" is a fact about the fight**, and `applyDamage` has no idea
  // which fight it is in -- so the reprieve is worked out once, here, and
  // spent by the first blow that lands on whoever has it. A closure rather
  // than a flag on the unit, because it belongs to this combat and nothing
  // outside it should be able to see it.
  const reprieve = new Set<number>();
  if (shrugsFirstBlow(state, attacker)) reprieve.add(attacker.id);
  if (shrugsFirstBlow(state, defender)) reprieve.add(defender.id);
  // Section 155, `mage-warden`: **half the damage, at a granularity where a
  // half does not exist.**
  //
  // The ward is a 50% resistance and `applyDamage` honours it, which works
  // for a blast, a dragon's breath or a militia -- blows big enough to halve.
  // The ordinary exchange is not one of those: of the 6561 creature matchups
  // in this game, **6084 deal exactly one point a round**, and
  // `Math.round(1 * 0.5)` is 1. So for ninety-three per cent of fights the
  // percentage is rounded away and the ward does nothing at all.
  //
  // Half the blows is half the damage when a blow is indivisible, so that is
  // what happens instead: every second one that the percentage failed to
  // reduce is shrugged off entirely. Guarded on it having failed, so a blow
  // the resistance *did* halve is not halved twice.
  const shrugged = new Map<number, number>();
  const hurt = (unit: Unit, amount: number, kind: DamageKind): number => {
    let asked = reprieve.delete(unit.id) ? Math.max(0, amount - SERGEANT.ignores) : amount;
    // Slice 6, `elite-bulwark`: the plates overlap, and so does the
    // responsibility. Unlike the Sergeant's one-off reprieve above this holds
    // for every blow, which is what makes it the Hive's defensive branch
    // rather than a smaller copy of the Kingdom's.
    if (asked > 0 && shieldedByBulwark(state, unit)) {
      asked = Math.max(0, asked - BULWARK.shrugs);
    }
    const ward = wardShare(unit);
    // Did the percentage achieve anything? If rounding gave the blow back
    // whole, the ward has to be paid some other way.
    const roundedAway = ward > 0 && asked > 0 && Math.round(asked * (1 - ward)) === asked;
    if (roundedAway) {
      const n = (shrugged.get(unit.id) ?? 0) + 1;
      shrugged.set(unit.id, n);
      if (n % 2 === 0) return 0;
    }
    return applyDamage(unit, asked, kind);
  };

  // Free rounds before the fight proper, to whoever strikes first and by how
  // much more than the other. Netting them is what stops two archers giving
  // each other a free hit and calling it even.
  // Section 155: through `firstStrikesOf`, because `archer-marksman` trades
  // this away for two points of attack and the trade has to be visible from
  // both sides of the subtraction.
  const edge = firstStrikesOf(attacker, defender) - firstStrikesOf(defender, attacker);
  if (edge !== 0) {
    const striker = edge > 0 ? attacker : defender;
    const struck = edge > 0 ? defender : attacker;
    for (let i = 0; i < Math.abs(edge) && struck.hp > 0; i++) {
      hurt(struck, dmg, damageKindOf(striker));
    }
    // Section 155, `archer-longbow`. **Not range** -- this game's Archer has
    // none; its bow is the free opening shot. Jeremy's ruling of 2026-10-29
    // reads the bible's longer reach as *twice*: it looses, is answered, and
    // looses again, all before the fight proper starts.
    //
    // Hung off the free shot rather than standing on its own, so it nets the
    // way every first strike in this game nets: two archers cancel each other
    // out and neither opens, which is section 11's rule and not a special case
    // for this one.
    if (hasUpgrade(striker, 'archer-longbow') && struck.hp > 0) {
      hurt(striker, dmg, damageKindOf(struck));
      if (striker.hp > 0 && struck.hp > 0) hurt(struck, dmg, damageKindOf(striker));
    }
    // And for a thrower, the free blow *is* the axe leaving its hand. It gets
    // the rest of the fight without one, and fetches it back afterwards.
    if (unitType(striker.type).throwsWeapon && !striker.disarmed) {
      // Section 155, `axethrower-twin`: a second axe, so the hand is not
      // empty until both have gone. An ordinary thrower carries one and is
      // disarmed by its first throw, exactly as before.
      const thrown = (striker.axesThrown ?? 0) + 1;
      striker.axesThrown = thrown;
      if (thrown >= axesCarried(striker)) {
        striker.disarmed = true;
        striker.rearmIn = REARM_TURNS;
      }
      // Says so out loud, which is also what puts the axe on the screen: the
      // interface reads this cue and throws the animation along the same line.
      // Without it the one throw in the game had no picture at all.
      log(
        state,
        `${unitType(striker.type).name} throws its axe at ${unitType(struck.type).name}.`,
        'combat',
        striker.owner,
        'axe-throw',
        [struck.x, struck.y],
        striker.id,
      );
    }
  }

  let rounds = 0;
  let withdrew = false;
  const result = withRng(state, (rng) => {
    while (attacker.hp > 0 && defender.hp > 0) {
      rounds++;
      // Recomputed per round rather than fixed at the start. A stack that is
      // being cut down swings weaker with every exchange, which is the whole
      // of DESIGN_QUEUE section 31: fixed odds plus health that scales with
      // the count is what made a big enough stack unbeatable by anything.
      // Section 155, `troll-regen`: a troll knits while the fight is still
      // going on. Before the exchange, so the point it gets back is a point
      // it can spend on this round rather than on the next one.
      for (const side of [attacker, defender]) {
        if (knitsMidFight(side) && rounds % KNIT.everyRounds === 0 && side.hp > 0) {
          side.hp = Math.min(maxHp(side), side.hp + KNIT.amount);
        }
      }
      const a = atkStatic * headcount(attacker);
      const d = defStatic * headcount(defender);
      // A defence of zero would make the fight a certainty; keep it a contest.
      const pAttack = a / Math.max(0.0001, a + d);
      if (rng.float() < pAttack) hurt(defender, dmg, damageKindOf(attacker));
      else {
        hurt(attacker, dmg, damageKindOf(defender));
        // Knowing when to stop. A fight here runs until somebody dies, so
        // "fails to kill what it attacked" can only ever mean *losing* -- this
        // is Civ4's withdrawal, and it is the only reading of section 11's
        // brief that can actually happen. The caller does the stepping back,
        // and kills it after all if there is nowhere to go.
        // Section 155 slice 6: and the mercenary who is paid to go last. The
        // perk beside it has been in the game since section 11 and fired zero
        // times in 2160 fights, because nothing carries it.
        if (
          attacker.hp <= 0 &&
          (hasPerk(attacker, 'better-part-of-valour') || breaksOff(attacker))
        ) {
          attacker.hp = 1;
          withdrew = true;
          break;
        }
      }
      // Runaway guard: an unwinnable matchup should not spin forever.
      if (rounds > 500) break;
    }
    const attackerWon = defender.hp <= 0;
    const winner = attackerWon ? attacker : defender;
    // Experience rather than a coin toss; awarded after the fight resolves,
    // outside this RNG block, so the message lands in the right order.
    const promoted = false;
    void winner;
    souredBy(attackerWon ? defender.owner : attacker.owner);
    return { attackerWon, promoted };
  });

  // Section 123: hitting a thing made of stone is bad for you. Taken after the
  // fight rather than per round, so it is a flat, readable cost of having
  // swung at all -- and only in hand-to-hand, because an arrow does not touch
  // it. It applies whichever way the fight went: winning against a guardian
  // still means having punched a wall repeatedly.
  const stone = unitType(defender.type).reflects;
  if (stone > 0 && attacker.hp > 0 && unitType(attacker.type).range <= 1) {
    applyDamage(attacker, stone, 'physical');
    log(
      state,
      `${unitType(defender.type).name} does not give, and ${unitType(attacker.type).name} feels it.`,
      'combat',
      attacker.owner,
      undefined,
      [defender.x, defender.y],
      attacker.id,
    );
  }

  attacker.hp = Math.max(0, attacker.hp);
  defender.hp = Math.max(0, defender.hp);

  // Section 155: whoever walked away from it has been in one more fight.
  //
  // Here rather than beside `awardXp`, because the two count different things
  // on purpose -- experience is given for razing a city, taking one and
  // reading a spy's post, and "survived two combats" is meant to mean combats.
  // Counted for both sides, since surviving somebody else's attack is the way
  // a Footman is most likely to earn it.
  // Slice 6: a cutpurse does not check whose coat it is going through.
  if (defender.hp <= 0 && attacker.hp > 0) {
    const purse = plunderFor(attacker);
    const owner = state.players[attacker.owner];
    if (purse > 0 && owner) {
      owner.gold += purse;
      log(
        state,
        `${unitType(attacker.type).name} comes away ${purse} gold better off.`,
        'good',
        attacker.owner,
        'coin',
        [attacker.x, attacker.y],
      );
    }
  }

  if (attacker.hp > 0) attacker.fights = (attacker.fights ?? 0) + 1;
  if (defender.hp > 0) defender.fights = (defender.fights ?? 0) + 1;

  // Section 155 slice 6, `fodder-burst`: it was always going to come apart.
  for (const [gone, killer] of [
    [attacker, defender],
    [defender, attacker],
  ] as const) {
    const burst = gone.hp <= 0 ? burstsOnDeath(gone) : 0;
    if (burst > 0 && killer.hp > 0) {
      // Straight onto the health: the bible says it ignores armour, and
      // `applyDamage` is where resistance lives.
      killer.hp -= burst;
      log(
        state,
        `${unitType(gone.type).name} comes apart on ${unitType(killer.type).name}.`,
        'combat',
        gone.owner,
        undefined,
        [killer.x, killer.y],
      );
    }
  }

  // Section 155 slice 6, `yaksha-reckoner`: every attacker is entered in the
  // record, and the record is balanced. Counted for the defender only --
  // being swarmed is the thing this punishes, and a unit attacks once a turn
  // so an attacker can never be the one swarmed.
  const swarmed = (defender.foughtThisTurn ?? 0) + 1;
  defender.foughtThisTurn = swarmed;
  if (reckons(defender) && swarmed > 1 && attacker.hp > 0) {
    applyDamage(attacker, RECKONER.hurtsEachAfterTheFirst, damageKindOf(defender));
    log(
      state,
      `${unitType(attacker.type).name} is entered in the record, and the record is balanced.`,
      'combat',
      defender.owner,
      undefined,
      [attacker.x, attacker.y],
    );
  }

  // Whatever the magical one did, it leaves behind. Both directions: a mage
  // that fought off an orc has still set it alight.
  applySpellEffects(state, attacker, defender);
  applySpellEffects(state, defender, attacker);
  clubEffects(state, attacker, defender);
  brawlerSwing(state, attacker, defender);
  // Section 155 slice 6, `drake-fire`: billed separately, extra for the fire.
  if (setsAlight(attacker) && defender.hp > 0) {
    applyStatus(defender, 'burning', FIRE_HIRED.turns);
    log(
      state,
      `${unitType(defender.type).name} is left burning.`,
      'combat',
      attacker.owner,
      undefined,
      [defender.x, defender.y],
    );
  }
  return {
    attackerId: attacker.id,
    defenderId: defender.id,
    attackerWon: result.attackerWon,
    rounds,
    attackerHp: attacker.hp,
    defenderHp: defender.hp,
    attackStrength: atk.total,
    defenseStrength: def.total,
    promoted: result.promoted,
    executed: false,
    withdrew,
  };
}

/** Rounds the townsfolk will stand there throwing things before giving up. */
export const MILITIA_ROUNDS = 3;

export interface MilitiaResult {
  /** True if the attacker got in. */
  taken: boolean;
  /** Damage the attacker took doing it. */
  damage: number;
}

/**
 * An attempt to walk into a city nobody is guarding.
 *
 * The citizens are not a unit -- they have no health, cannot be killed, and
 * never appear on the board. They simply make the attacker pay something on
 * the way in, and occasionally kill a weak enough attacker outright.
 *
 * A strong attacker still walks in; that is intended. The point is not to make
 * cities safe, it is to stop a single wandering goblin annexing a town of
 * eight people for free.
 */
export function stormEmptyCity(state: GameState, attacker: Unit, city: City): MilitiaResult {
  // Some reputations arrive before the army does, and the townsfolk decide
  // this is somebody else's problem.
  if (hasPerk(attacker, 'reputation')) return { taken: true, damage: 0 };
  const atk = attackStrength(state, attacker, attacker).total;
  const def = militiaStrength(city);
  if (def <= 0) return { taken: true, damage: 0 };

  const dmg = Math.max(1, Math.round(maxHp(attacker) / 12));
  const pAttack = atk / Math.max(0.0001, atk + def);

  const damage = withRng(state, (rng) => {
    let taken = 0;
    for (let i = 0; i < MILITIA_ROUNDS; i++) if (rng.float() >= pAttack) taken += dmg;
    return taken;
  });
  applyDamage(attacker, damage, 'physical');
  return { taken: attacker.hp > 0, damage };
}

/**
 * A sapper killed while defending takes the neighbourhood with it.
 *
 * Deliberately does not chain: a unit killed *by* a blast never detonates in
 * turn, or one sapper in a line clears a continent. And it only fires on
 * defence, because the whole joke is that you cannot aim it.
 *
 * Returns the units it killed, already removed from the board.
 */
export function detonate(state: GameState, sapper: Unit): Unit[] {
  const power = unitType(sapper.type).explodes;
  if (power <= 0) return [];

  // Section 155, `sapper-deep`: the bigger bundle reaches a tile further.
  const reach = blastRadius(sapper);
  const caught = state.units.filter(
    (u) =>
      u.id !== sapper.id &&
      distance(u.x, u.y, sapper.x, sapper.y) <= reach &&
      // Section 155, `sapper-cadre`: one of a pair does not take the other
      // with it, which is the whole point of being allowed to stand together.
      !sparedByBlast(sapper, u),
  );
  const killed: Unit[] = [];
  for (const victim of caught) {
    // A blast is a blast: nothing magical resists being stood next to one.
    applyDamage(victim, Math.max(1, Math.round(maxHp(victim) * power)), 'physical');
    if (victim.hp <= 0) killed.push(victim);
  }
  log(
    state,
    `${unitType(sapper.type).name} goes up, taking ${caught.length} unit(s) with it.`,
    'combat',
    sapper.owner,
    'explosion',
    [sapper.x, sapper.y],
  );
  heardBy(state, caught, sapper.owner, `A ${unitType(sapper.type).name} goes up beside`, [
    sapper.x,
    sapper.y,
  ]);
  // Section 165, and see the note in `clubEffects`: the same hole, the same
  // fix. The sapper is named as the killer, which is the argument `scatter`
  // asks about -- a sapper is not an exorcist, so a spirit caught in a blast
  // scatters, which is what the rule says should happen to it.
  //
  // `killed` is built before any of this runs and is iterated rather than
  // `state.units`, so `destroyUnit` removing from the latter -- or spawning
  // into it, which it can -- cannot disturb the walk.
  for (const victim of killed) {
    destroyUnit(state, victim, 'is caught in the blast', sapper);
  }
  return killed;
}

/**
 * Tell each other side with units caught in a blast that it happened.
 *
 * Sound is addressed: a player hears the entries written for them. Every blast
 * was written for whoever set it off, so the side losing units to a sapper or a
 * club heard nothing at all -- the one sound in the set that is about something
 * happening *to* you. One line a side, with the cue, however many were caught.
 */
function heardBy(
  state: GameState,
  caught: Unit[],
  cause: number,
  what: string,
  at: readonly [number, number],
): void {
  const owners = new Set(caught.map((u) => u.owner).filter((o) => o !== cause));
  for (const owner of owners) {
    const n = caught.filter((u) => u.owner === owner).length;
    log(state, `${what} ${n} of your unit(s).`, 'bad', owner, 'explosion', at);
  }
}

/** Remove a dead unit and narrate it to both sides. */
/**
 * Share of a unit's shields handed back when it is broken up in a city.
 *
 * Half is the usual answer and is probably right: any higher and a unit becomes
 * a better shield store than a shield is, and people would build them to melt
 * them.
 */
export const DISBAND_REFUND = 0.5;

/** Why this unit cannot be disbanded, or null if it can. */
export function disbandBlocked(state: GameState, unit: Unit): string | null {
  if (unit.owner !== state.activePlayer) return 'Not yours to dismiss.';
  return null;
}

/**
 * What breaking this unit up would give back, which is nothing outside a city.
 *
 * Credited to the city it is standing in rather than the one that built it.
 * That does let an army walk its value to wherever it is wanted -- but walking
 * costs turns, which is a real price, and the alternative makes the refund
 * useless exactly when it is most wanted: finishing something in the city you
 * are defending, with the obsolete unit that is standing in it.
 */
export function disbandRefund(state: GameState, unit: Unit): number {
  const city = cityAt(state, unit.x, unit.y);
  if (!city || city.owner !== unit.owner) return 0;
  return Math.floor(unitType(unit.type).cost * DISBAND_REFUND);
}

/**
 * Whether a refund handed to this city would actually be kept.
 *
 * The standing orders empty the shield box every turn -- Coin turns it into
 * gold, Study into beakers, and Placating banks nothing at all by design. So
 * breaking a unit up in a city set to one of them pays the shields in and
 * watches them go straight back out, which is correct behaviour and completely
 * invisible. The interface says so rather than letting somebody find out.
 */
export function refundWouldStick(state: GameState, unit: Unit): boolean {
  const city = cityAt(state, unit.x, unit.y);
  if (!city || city.owner !== unit.owner) return false;
  return city.producing.kind === 'unit' || city.producing.kind === 'building';
}

/**
 * Get rid of a unit on purpose.
 *
 * There was previously no way at all: a Peon that had founded everything worth
 * founding, or a Goblin left over from an advance three tiers ago, cost upkeep
 * for ever and could only be disposed of by walking it into something.
 */
export function disband(state: GameState, unit: Unit): number {
  if (disbandBlocked(state, unit) !== null) return 0;
  const refund = disbandRefund(state, unit);
  if (refund > 0) {
    const city = cityAt(state, unit.x, unit.y)!;
    city.shields += refund;
    log(
      state,
      `${unitType(unit.type).name} is broken up in ${city.name} for ${refund} shields.`,
      'info',
      unit.owner,
      undefined,
      [city.x, city.y],
    );
  } else {
    log(state, `${unitType(unit.type).name} is dismissed.`, 'info', unit.owner, undefined, [unit.x, unit.y]);
  }
  const i = state.units.indexOf(unit);
  if (i >= 0) state.units.splice(i, 1);
  tilesChanged();
  return refund;
}

/**
 * Take a unit off the board for good, saying why.
 *
 * `killer` is whoever did it, where there is one, and exists for exactly one
 * rule: section 152's Unbound scatter rather than die unless the thing that
 * beat them could exorcise. **Optional on purpose** -- a unit killed by a
 * blast, a dragon's breath, a fire it was standing in or a ship going down
 * under it has no killer to name, and for the Unbound that is the ordinary
 * case rather than the odd one, so "nobody in particular" correctly means
 * "scatters".
 *
 * The hook is here rather than at the two call sites in `movement.ts` because
 * this is the one door out of the game: a rule installed at the call sites
 * would have been true of a fight and false of everything else, and the three
 * sections after it would each have found a new way to kill something.
 */
export function destroyUnit(state: GameState, unit: Unit, cause: string, killer?: Unit): void {
  // Section 204, behind `DETECT.watching`: what actually takes an agent.
  // Section 203 measured ~36 spy departures a game against 2.5 by the two
  // routes the rules count, and could only argue the rest die as ordinary
  // units. This is the line that can say so, and it is why `detection.ts`
  // imports nothing: a counter here that reached into `spying.ts` would
  // close the cycle that kept 203's counter out of this function.
  if (unitType(unit.type).spy) noteDied(state, unit, cause, killer);
  const i = state.units.indexOf(unit);
  if (i >= 0) state.units.splice(i, 1);
  tilesChanged();
  // A ship that goes down takes its passengers with it. Before the scatter
  // below, because the passengers are a separate question and are answered
  // the same way whichever of the two happens to their ship.
  drownCargo(state, unit);
  // Section 152: it may not be dead at all. `scatter` says so in the log
  // itself, so a spirit that came apart is never also announced as wiped out.
  if (scatter(state, unit, killer)) return;
  // And if a Spirit Party is being thrown nearby, it is dead and also a guest.
  // Before the message below rather than after, so the two lines read in the
  // order they happened.
  inviteIn(state, unit);
  const type = unitType(unit.type);
  const owner = state.players[unit.owner];
  // Where it happened, which is the whole of what the camera has to go on.
  //
  // The attacker's own "defeats" line carries a position, but it is addressed
  // to the attacker, so the interface works out whether it concerns the viewer
  // by looking for one of their units beside the tile -- and the only one that
  // was there has just been spliced out of the list above. A unit dying alone
  // somewhere nobody was looking, which is exactly what a sentry is for,
  // therefore moved the camera nowhere at all.
  const where = [unit.x, unit.y] as const;
  log(state, `${type.name} ${cause}.`, 'bad', unit.owner, undefined, where);
  if (type.count > 1) {
    log(
      state,
      `All ${type.count} of them, at once. ${owner.name} takes it about as well as expected.`,
      'bad',
      unit.owner,
      undefined,
      where,
    );
  }
}
