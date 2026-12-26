import { DIRS8, distance, idx } from '../engine/grid';
import { CHAMPION, hasUpgrade, keepsItsTurn, upgradeReach } from './upgradeEffects';
import { UPGRADES } from '../model/upgrades';
import { hostile, noteClash } from './diplomacy';
import { TERRAIN } from '../model/terrain';
import { applyStatus } from './status';
import { heldFollies } from './follyEffects';
import { hasPerk } from '../model/perks';
import { ammoLeft, needsAmmo, unitType, maxHp } from '../model/units';
import type { GameState, Unit } from '../model/types';
import {
  attackStrength,
  defenseStrength,
  applyDamage,
  applySpellEffects,
  damageKindOf,
  damagePerRound,
  destroyUnit,
  rearm,
  awardXp,
  XP
} from './combat';
import { anyUnitAt, log, recomputeVisibility, spawnUnit, withRng } from './gamestate';

/**
 * Actions that pick a *target* rather than a destination.
 *
 * Everything here is knowledge-aware: the legal target list is built from what
 * the acting player can actually see, never from the true board. Otherwise the
 * interface would light up a tile containing a unit the player has not found
 * yet, which gives the position away just as surely as drawing the unit would.
 */

export type AbilityId = 'ranged' | 'heal' | 'reload' | 'split' | 'drain' | 'cover';

export interface AbilitySpec {
  id: AbilityId;
  /** Shown on the button. */
  label: string;
  /** Single key that arms it. */
  key: string;
  /** Picks a friend instead of an enemy. */
  friendly: boolean;
  /** Sentence explaining why it is unavailable, when it is. */
  verb: string;
}

export const ABILITIES: Record<AbilityId, AbilitySpec> = {
  ranged: { id: 'ranged', label: 'Ranged', key: 'r', friendly: false, verb: 'strike at range' },
  heal: { id: 'heal', label: 'Heal', key: 'h', friendly: true, verb: 'patch anyone up' },
  reload: { id: 'reload', label: 'Reload', key: 'l', friendly: true, verb: 'hand over a missile' },
  split: { id: 'split', label: 'Split', key: 'k', friendly: true, verb: 'make a friend' },
  drain: { id: 'drain', label: 'Drain', key: 'd', friendly: true, verb: 'take what it needs' },
  // **Not `c`**, which centres the view and is a key a player uses constantly.
  // One unit type in eighty should not take a universal key away, so Cover
  // gets an arbitrary free one and is discovered from its button rather than
  // guessed. The single-letter space is nearly full; the next ability will
  // want a better answer than this.
  cover: { id: 'cover', label: 'Cover', key: 'y', friendly: true, verb: 'stand in front of anybody' },
};

/**
 * What a Dark Bargain costs the one being bargained with, and returns.
 *
 * Half of what they have left, doubled on the way across -- so a healthy donor
 * is worth far more than a nearly-dead one, and nobody breeds cheap units as
 * batteries. Below half they do not survive the transaction, which is the
 * buyer-beware the design asked for.
 */
export const DRAIN = { takesFraction: 0.5, returnsMultiple: 2, survivesAbove: 0.5 };

/**
 * What making a Swampy Friend costs.
 *
 * Nearly everything, and then no healing for a while -- which for a troll,
 * whose whole character is healing twice as fast as anyone, is the real price.
 */
export const SPLIT = { keepsFraction: 0.1, spentTurns: 3, needsFraction: 0.5 };

/** Re-exported: they live in the model, so `combat` can use them too. */
export { ammoLeft, needsAmmo } from '../model/units';

/** Rounds a ranged attack resolves before both sides stop. */
export const RANGED_ROUNDS = 3;

/**
 * How far this unit can actually strike: what its kind can do, plus whatever the
 * city it was built in added (section 111's Rumbling Archive).
 *
 * One answer, in one place, because the rule and the AI asking "where can I shoot
 * from" have to agree -- they did not, and a mage with the extra tile was given a
 * range it would never stand at.
 */
export function unitReach(unit: Unit): number {
  // Section 155: `archer-longbow` and `mage-archmage` both read "range
  // increases to 3", and both creatures have a base of 2. Added through the
  // same sum as the Rumbling Archive's `reach`, so an Archmage built beside
  // one is not quietly capped at whichever of the two is larger.
  return unitType(unit.type).range + (unit.reach ?? 0) + upgradeReach(unit);
}

/** How much harder a thrown weapon hits than the same creature swinging it. */
export const THROW_BONUS = 1.5;

/** Re-exported: the constant lives in `combat`, where the axe now leaves. */
export { REARM_TURNS } from './combat';

/** What a unit is in principle capable of, ignoring its current state. */
export function abilitiesOf(unit: Unit): AbilityId[] {
  const type = unitType(unit.type);
  const out: AbilityId[] = [];
  if (type.range > 1) out.push('ranged');
  if (type.healsTo > 0) out.push('heal');
  // Anything that is not itself a piece of artillery can pass one a missile.
  // Nor a ship: it cannot come ashore to hand anything over.
  if (type.ammo <= 0 && !type.settler && !type.sails) out.push('reload');
  // Only a troll, only a lone one, and only one that learned how. Section 11
  // settled the "lone" part deliberately: a group splitting into another group
  // is an exponent, and this is instead the first thing in the game that gives
  // anyone a reason to build the *small* unit.
  if (type.base === 'troll' && type.count === 1 && hasPerk(unit, 'swampy-friend')) {
    out.push('split');
  }
  if (type.base === 'deathknight' && hasPerk(unit, 'dark-bargain')) out.push('drain');
  // Section 155: an Orc Guardian can stand in front of somebody. The other
  // half of Jeremy's ruling on that upgrade -- it moves one tile every two
  // turns, and this is what it is doing in between.
  if (hasUpgrade(unit, 'orc-guardian')) out.push('cover');
  return out;
}

/**
 * Whether the unit could use this right now, ignoring whether anything is
 * actually in reach. Kept separate from the target list so the interface can
 * explain *why* a button is dead rather than just hiding it.
 */
export function abilityReady(unit: Unit, ability: AbilityId): string | null {
  if (!abilitiesOf(unit).includes(ability)) return 'This unit cannot do that.';
  // **Covering is the one thing a Guardian can do on a turn it cannot move**,
  // which is half the point of it: on the turns between its steps it is not
  // out of the game, it is standing in front of somebody. Every other ability
  // still costs movement.
  if (unit.moves <= 0 && ability !== 'cover') return 'No movement left this turn.';
  if (ability === 'cover' && unit.covering !== undefined) {
    return 'It is already standing in front of somebody.';
  }
  // You get one axe. Having thrown it, there is nothing to throw.
  if (ability === 'ranged' && unit.disarmed && unitType(unit.type).throwsWeapon) {
    return 'It has thrown its axe and has not got it back yet.';
  }
  // An empty magazine is the whole point of a magazine.
  if (ability === 'ranged' && ammoLeft(unit) <= 0) {
    return 'Out of missiles. Reload it, or take it back to a city.';
  }
  if (ability === 'split') {
    if (unit.hp < maxHp(unit) * SPLIT.needsFraction) {
      return 'Not enough of it left to share.';
    }
  }
  if (ability === 'drain' && unit.hp >= maxHp(unit)) {
    return 'It wants for nothing at present.';
  }
  return null;
}

/**
 * Every unit this one could legally target right now.
 *
 * Only units the acting player can see are considered, which is what keeps an
 * armed ability from doubling as a fog-of-war probe.
 */
export function abilityTargets(state: GameState, unit: Unit, ability: AbilityId): Unit[] {
  if (abilityReady(unit, ability) !== null) return [];
  const type = unitType(unit.type);
  const seen = state.players[unit.owner].visible;
  const w = state.width;

  // The only ability whose target is the unit itself, so it is answered before
  // the rule that everything else relies on -- you cannot heal or shoot
  // yourself, but you can certainly split.
  if (ability === 'split') return [unit];

  return state.units.filter((other) => {
    if (other.id === unit.id) return false;
    if (!seen[other.y * w + other.x]) return false;
    const d = distance(unit.x, unit.y, other.x, other.y);

    if (ability === 'ranged') {
      // Exactly at reach: a ranged unit cannot lob one at somebody standing
      // next to it, which is the drawback that makes the range worth having.
      if (other.owner === unit.owner) return false;
      // Section 116: nobody shoots at a side it has made peace with.
      if (!hostile(state, unit.owner, other.owner)) return false;
      // Section 111: a mage from the Rumbling Archive may also stand further back.
      return d >= type.range && d <= unitReach(unit);
    }

    // Section 155: anybody of ours standing next to it, whatever state they
    // are in -- including one inside a city, which is the case Jeremy named.
    // Unlike healing, there is no "needs it" test: covering a unit at full
    // health before the blow lands is the whole idea.
    if (ability === 'cover') {
      if (other.owner !== unit.owner) return false;
      return d <= 1;
    }

    if (ability === 'drain') {
      // Anybody of ours standing next to it. They are not consulted.
      if (other.owner !== unit.owner) return false;
      return d <= 1;
    }

    if (ability === 'reload') {
      // A neighbour of ours with a magazine that is not full...
      if (other.owner !== unit.owner) return false;
      if (d > 1) return false;
      if (!needsAmmo(other)) return false;
      // ...and not a ship. Section 223 gave the warships a magazine, and the
      // whole price of it is having to go back to a port: a soldier on the
      // beach passing shot out to a frigate would hand that back. A ship has
      // never been able to come ashore to reload anybody either, which is the
      // same rule looked at from the other end.
      if (unitType(other.type).sails) return false;
      // ...and we have to be the right sort of neighbour. A ballista is fed by
      // people who make missiles, which is the archery line; a piece that
      // reloads by sacrifice is fed by whoever is standing closest and least
      // able to argue.
      if (unitType(other.type).reloadsBy === 'sacrifice') return type.expendable;
      return type.firstStrikes > 0;
    }

    // Healing is for a neighbour who actually needs it.
    if (other.owner !== unit.owner) return false;
    if (d > 1) return false;
    return other.hp < maxHp(other);
  });
}

export interface AbilityOutcome {
  ok: boolean;
  /** Why not, when `ok` is false. */
  reason?: string;
  /** Whether the target was killed outright. */
  killed?: boolean;
  /** Damage dealt, or health restored. */
  amount?: number;
}

/**
 * A strike from two tiles away.
 *
 * Unlike a normal attack this is not a fight to the death: a fixed few rounds
 * of damage land and that is the end of it. The defender never strikes back,
 * which is the entire point of having reach, and the attacker spends the rest
 * of its turn doing it.
 *
 * Deliberately cannot take a city. Killing the last defender leaves the tile
 * empty for somebody else to walk into — a ballista should not be able to
 * capture a capital from outside the walls.
 */
function fireAtRange(state: GameState, unit: Unit, target: Unit): AbilityOutcome {
  noteClash(state, unit.owner, target.owner);
  const type = unitType(unit.type);
  const atk = attackStrength(state, unit, target);
  const def = defenseStrength(state, target, unit);
  const dmg = damagePerRound(maxHp(unit), maxHp(target));
  // A thrown weapon lands harder than a swung one -- that is what you are
  // buying with the axe you are about to be without.
  const power = type.throwsWeapon ? atk.total * THROW_BONUS : atk.total;
  const pHit = power / Math.max(0.0001, power + def.total);

  const landed = withRng(state, (rng) => {
    let hits = 0;
    for (let i = 0; i < RANGED_ROUNDS; i++) if (rng.float() < pHit) hits++;
    return hits;
  });

  // An arrow and a fireball are not the same thing to something that resists
  // one of them, so a thrown blow carries its thrower's kind.
  const amount = applyDamage(target, landed * dmg, damageKindOf(unit));
  applySpellEffects(state, unit, target);
  // Section 155, `mage-battle`: still talks the whole time, somehow also still
  // swings. Everything else about the strike is unchanged -- it is only the
  // turn it stops costing.
  if (!keepsItsTurn(unit, 'ranged')) unit.moves = 0;
  if (unitType(unit.type).ammo > 0) unit.ammo = Math.max(0, ammoLeft(unit) - 1);
  // Shooting at somebody and living is worth less than closing with them.
  awardXp(state, unit, target.hp <= 0 ? XP.kill : XP.survive);
  if (target.hp > 0) awardXp(state, target, XP.survive);
  // Nothing that fires at range throws its weapon away any more. The only
  // creature that does is the axethrower, and it now closes and strikes first
  // instead -- the disarm lives in `resolveCombat` with the blow that causes it.

  const attackerName = unitType(unit.type).name;
  const targetName = unitType(target.type).name;
  const killed = target.hp <= 0;

  log(
    state,
    amount === 0
      ? `${attackerName} looses at ${targetName} and misses entirely.`
      : `${attackerName} hits ${targetName} from range for ${amount}.`,
    'combat',
    unit.owner,
    // No cue: an arrow, an axe and a fireball do not sound alike, and picking
    // between them is the interface's job, not this one's.
    undefined,
    [target.x, target.y],
    unit.id,
  );

  if (killed) {
    const where: readonly [number, number] = [target.x, target.y];
    destroyUnit(state, target, 'is shot down where it stands');
    // Killing somebody means there is an axe on the ground to pick up.
    rearm(state, unit, 'retrieves its axe from the wreckage');
    recomputeVisibility(state, unit.owner);
    recomputeVisibility(state, target.owner);
    log(state, `${targetName} falls.`, 'combat', unit.owner, undefined, where);
  }
  return { ok: true, killed, amount };
}

/** Patch a neighbour up. The first thing in the game that is not violence. */
function healFriend(state: GameState, unit: Unit, target: Unit): AbilityOutcome {
  const max = maxHp(target);
  const ceiling = Math.round(max * unitType(unit.type).healsTo);
  // Section 155, `paladin-warden`: the same sentence as `mage-battle`, for the
  // other ability that costs a whole turn.
  if (!keepsItsTurn(unit, 'heal')) unit.moves = 0;
  // Section 155, `paladin-champion`: *"heal also grants +1 defense for one
  // turn to the healed unit"*. Applied before the "already full" branch
  // below, because a Champion standing over somebody unhurt is still worth
  // standing next to -- and that is the half of this upgrade that makes it
  // more than a bigger heal.
  if (UPGRADES.enabled && hasUpgrade(unit, 'paladin-champion')) {
    applyStatus(target, 'blessed', CHAMPION.turns);
  }

  if (target.hp >= ceiling) {
    log(
      state,
      `${unitType(unit.type).name} looks ${unitType(target.type).name} over and finds nothing it can fix.`,
      'info',
      unit.owner,
      undefined,
      [target.x, target.y],
    );
    return { ok: true, amount: 0 };
  }

  const amount = ceiling - target.hp;
  target.hp = ceiling;
  log(
    state,
    `${unitType(unit.type).name} patches up ${unitType(target.type).name} for ${amount}.`,
    'good',
    unit.owner,
    'holy',
    [target.x, target.y],
  );
  return { ok: true, amount };
}

/**
 * Run an ability against a target, re-checking legality first.
 *
 * The interface has already filtered the click to a legal target, but this is
 * the only place that actually changes anything, so it does not take that on
 * trust.
 */
/**
 * Hand a missile to the artillery next door.
 *
 * Costs the helper its whole turn for one shot, which is the point: a battery
 * of ballistas needs a tail of people feeding it, and that is a real price paid
 * in turns rather than a number in a table. A piece that reloads by
 * `sacrifice` eats the helper instead -- see DESIGN_QUEUE section 40.
 */
function handOverMissile(state: GameState, unit: Unit, target: Unit): AbilityOutcome {
  if (!needsAmmo(target)) return { ok: false, reason: 'It is already loaded.' };
  const type = unitType(target.type);
  const eaten = type.reloadsBy === 'sacrifice';

  // A sacrifice loads the whole group -- Three Goblins is three shots -- which
  // is what makes the counting ladder worth something to a siege train.
  const loaded = eaten ? unitType(unit.type).count : 1;
  target.ammo = Math.min(type.ammo, ammoLeft(target) + loaded);
  unit.moves = 0;

  log(
    state,
    eaten
      ? `${unitType(unit.type).name} is informed of its new job by the ${type.name}.`
      : `${unitType(unit.type).name} hands the ${type.name} a missile.`,
    eaten ? 'bad' : 'good',
    unit.owner,
    undefined,
    [target.x, target.y],
    target.id,
  );

  if (eaten) destroyUnit(state, unit, 'is loaded, aimed, and released');
  return { ok: true, amount: 1 };
}

/**
 * A lone troll on a swamp spends nearly all of itself to make another troll.
 *
 * The new one arrives in the same state as the one that made it rather than at
 * full health, so nothing is conjured: a split turns one healthy troll into two
 * nearly-dead ones. The parent also cannot heal for a few turns, which for the
 * creature whose entire character is healing twice as fast as anybody is the
 * part that actually costs something.
 *
 * Requires swamp underfoot -- checked here rather than in `abilityReady`, which
 * knows nothing about the map.
 */
function makeSwampyFriend(state: GameState, unit: Unit): AbilityOutcome {
  if (TERRAIN[state.terrain[idx(unit.x, unit.y, state.width)]].id !== 'swamp') {
    return { ok: false, reason: 'It only works in a swamp. Nobody has asked why.' };
  }
  const spot = DIRS8.map(([dx, dy]) => ({ x: unit.x + dx, y: unit.y + dy })).find(
    (p) =>
      p.x >= 0 &&
      p.y >= 0 &&
      p.x < state.width &&
      p.y < state.height &&
      !TERRAIN[state.terrain[idx(p.x, p.y, state.width)]].water &&
      !anyUnitAt(state, p.x, p.y) &&
      !state.cities.some((c) => c.x === p.x && c.y === p.y),
  );
  if (!spot) return { ok: false, reason: 'Nowhere for it to stand.' };

  const left = Math.max(1, Math.round(unit.hp * SPLIT.keepsFraction));
  unit.hp = left;
  applyStatus(unit, 'spent', SPLIT.spentTurns);
  unit.moves = 0;

  const friend = spawnUnit(state, unit.owner, unit.type, spot.x, spot.y, false);
  friend.hp = left;
  friend.moves = 0;
  friend.homeCity = unit.homeCity;

  log(
    state,
    `${unitType(unit.type).name} pulls a friend out of the swamp. Both look unwell.`,
    'good',
    unit.owner,
    undefined,
    [spot.x, spot.y],
    friend.id,
    'troll-split',
  );
  recomputeVisibility(state, unit.owner);
  return { ok: true, amount: 1 };
}

/**
 * A death knight takes what it needs from its own side.
 *
 * Half of whatever the donor has left, and the death knight gains twice that --
 * so a healthy unit is worth far more than a wounded one, which is what stops
 * anybody breeding goblins as batteries. A donor already at or below half does
 * not survive it.
 *
 * Teaches nothing. The experience rule already says damage a unit did not
 * choose earns nobody anything, and a unit killed by its own side is the purest
 * case of that.
 */
function darkBargain(state: GameState, unit: Unit, target: Unit): AbilityOutcome {
  if (target.id === unit.id) return { ok: false, reason: 'It cannot bargain with itself.' };
  const donorMax = maxHp(target);
  const owed = Math.max(1, Math.round(target.hp * DRAIN.takesFraction));
  // Section 111: with the Bargain Stone the terms are written down, and the donor
  // gives up less for the same return.
  const takes = heldFollies(state, unit.owner).reduce(
    (f, b) => Math.min(f, b.bargainTakes ?? f),
    DRAIN.takesFraction,
  );
  const taken = Math.max(1, Math.round(target.hp * takes));
  const fatal = target.hp <= donorMax * DRAIN.survivesAbove;

  const room = maxHp(unit) - unit.hp;
  const healed = Math.min(room, owed * DRAIN.returnsMultiple);
  unit.hp += healed;
  unit.moves = 0;

  log(
    state,
    fatal
      ? `${unitType(target.type).name} is taken apart entirely. ${unitType(unit.type).name} recovers ${healed}.`
      : `${unitType(target.type).name} gives up ${taken}. ${unitType(unit.type).name} recovers ${healed}.`,
    'bad',
    unit.owner,
    undefined,
    [target.x, target.y],
    target.id,
    'death-touch',
  );

  if (fatal) destroyUnit(state, target, 'is spent on somebody else');
  else target.hp -= taken;
  return { ok: true, amount: healed };
}

export function useAbility(
  state: GameState,
  unit: Unit,
  ability: AbilityId,
  target: Unit,
): AbilityOutcome {
  const blocked = abilityReady(unit, ability);
  if (blocked) return { ok: false, reason: blocked };
  if (!abilityTargets(state, unit, ability).some((t) => t.id === target.id)) {
    return { ok: false, reason: 'Not a legal target.' };
  }
  if (ability === 'ranged') return fireAtRange(state, unit, target);
  if (ability === 'reload') return handOverMissile(state, unit, target);
  if (ability === 'split') return makeSwampyFriend(state, unit);
  if (ability === 'drain') return darkBargain(state, unit, target);
  if (ability === 'cover') return standInFrontOf(state, unit, target);
  return healFriend(state, unit, target);
}

/**
 * Take the turn, and stand in front of somebody. Section 155.
 *
 * Costs the rest of the turn -- a Guardian that covers has done its covering
 * and is not also going somewhere. It lasts until the top of the Guardian's
 * next turn, where `refreshUnits` clears it, so the order is given again each
 * turn it is wanted rather than standing until countermanded.
 *
 * What it *does* is in `movement.ts`: whatever comes for the covered unit
 * meets the Guardian in their place, with the Guardian's own defence, its own
 * health and its own death. See `coveringFor`.
 */
function standInFrontOf(state: GameState, unit: Unit, target: Unit): AbilityOutcome {
  unit.covering = target.id;
  unit.moves = 0;
  log(
    state,
    `${unitType(unit.type).name} steps in front of ${unitType(target.type).name}.`,
    'good',
    unit.owner,
    'promote',
    [unit.x, unit.y],
    unit.id,
  );
  return { ok: true };
}
