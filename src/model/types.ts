/**
 * The shape of the world.
 *
 * `GameState` is a plain, JSON-serialisable object with no methods and no
 * cyclic references — every rule lives in `src/sim/` as a function over this
 * state. That is what makes saves trivial and the simulation testable.
 */

// ---------------------------------------------------------------- identifiers

/**
 * The sides. Three of them since section 125.
 *
 * Widening this is the cheapest part of adding a faction and the compiler finds
 * most of the rest: every `Record<FactionId, ...>` in the game goes red at once.
 * What it does *not* find are the places that said "the other one" in prose --
 * `otherFaction`, a single global peace, and the handful of `=== 'orc'` branches
 * that meant "orc, else human". Those are listed in `HIVEKIN_PLAN.md`.
 */
export type FactionId = 'orc' | 'human' | 'hivekin' | 'wandering' | 'unbound';
export type TerrainId =
  | 'deep'
  | 'water'
  | 'grass'
  | 'forest'
  | 'hills'
  | 'mountains'
  | 'swamp'
  | 'desert';

export type UnitTypeId = string;
export type TechId = string;
export type BuildingId = string;

// -------------------------------------------------------------------- players

export type Controller = 'human' | 'ai';

/** Section 113's five levels. Saves before it all say `'normal'`. */
export type DifficultyId = 'easiest' | 'easy' | 'normal' | 'hard' | 'hardest';

/**
 * A spirit that is scattered and has not yet tried to come back. Section 152.
 *
 * Lives here rather than in `sim/dispersal.ts` because `Player` carries a list
 * of them, and this file imports nothing -- it is the bottom of the stack, and
 * a type the state holds belongs in the file that describes the state.
 */
export interface Scattered {
  /** What it was, group variant and all, so it comes back as what it was. */
  type: UnitTypeId;
  /** Promotions it had earned. A spirit that reforms has not forgotten. */
  rank: number;
  /** The turn it was scattered, so it tries on a later one than it fell. */
  turn: number;
  /** Where it fell, for the message and for the camera. */
  at: readonly [number, number];
  /**
   * The upgrade it had chosen, so it comes back as what it was.
   *
   * **This was a bug, found while wiring section 155.** The comment on `rank`
   * two lines up says *"a spirit that reforms has not forgotten"*, and it did
   * forget: an upgraded Revenant scattered and stood up plain, having quietly
   * refunded two gold of a permanent choice. It also makes the two Revenant
   * upgrades askable at all -- both of them are about reforming, and the thing
   * that reforms had no idea which upgrade it held.
   */
  upgrade?: string;
}

export interface Player {
  id: number;
  faction: FactionId;
  /**
   * Not a side in the game, just something that lives on the map.
   *
   * Barbarians hold a `Player` slot because units are owned by index and every
   * lookup in the game assumes that. What they are not is a **contender**: they
   * are skipped by victory, elimination, score and the dominance clock, so a
   * game with them in it is still won or lost between the two empires.
   *
   * Optional so every save without them loads as "no barbarians here".
   */
  barbarian?: boolean;
  /** The civilisation name, e.g. "The Bleeding Skull Horde". */
  name: string;
  /** The leader's name, e.g. "Grunk the Reasonably Confident". */
  leader: string;
  controller: Controller;
  /**
   * Section 113: what the difficulty gave this seat at the start. `content` is
   * extra patience in its cities, `cost` scales what it pays to build and to
   * research. Absent means Normal, which is every save before section 113.
   */
  handicap?: { content: number; cost: number };
  /**
   * Turn until which nothing may attack this side. Section 125.
   *
   * Only ever set on the Hivekin, and only for the few turns after they emerge:
   * they arrive as a Grub and two Fodder-caste on open ground, and a wandering
   * band that happened to be nearby would otherwise end a whole faction on the
   * turn it appeared. Absent on every side that started on the map.
   */
  /**
   * The turn this side joined the game. Absent means turn one.
   *
   * Only section 125's Hivekin ever set it, and the one rule that reads it is
   * the capitulation grace: how long you may hold no city is counted from when
   * you started, which is the same number for everybody and a different turn.
   */
  /** City the Queen sits in. Section 125, Hivekin only. */
  queenSeat?: number;
  /** Turn the seat is given up if no Queen has been grown by then. */
  succession?: number;
  joinedAt?: number;
  safeUntil?: number;
  /** Map / UI colour, as a CSS hex string. */
  color: string;
  gold: number;
  /** Research points accumulated toward the current advance. */
  beakers: number;
  researching: TechId | null;
  techs: TechId[];
  /** Share of trade sent to the treasury, 0..10. The remainder becomes science. */
  /**
   * How the empire divides what its cities earn, in twelfths.
   *
   * Optional so that a save written before this existed still loads: absent
   * means the even split everyone starts on. Read through `tradeRates` rather
   * than directly, which is what applies that default.
   */
  rates?: TradeRates;
  /** Superseded by `rates`. Kept so old saves still open. */
  taxRate?: number;
  /**
   * Section 67's Civic Pride: which piece of the capital stands at which tier.
   *
   * Held by the empire rather than by the city, because a capital that falls is
   * still an empire that built all that. Optional, so a game where nobody has
   * been offered anything carries nothing.
   */
  palace?: Record<string, number>;
  /**
   * How many pieces this empire has been offered, which is what the next
   * milestone is counted against.
   */
  prideTaken?: number;
  /**
   * The turn the last piece of the capital was taken.
   *
   * One a turn. A good turn can push the score past two milestones at once --
   * a city founded, a folly finished, an advance in -- and the council then
   * offered a second and a third piece in the same breath, which read as a
   * bug and rather spoiled the ceremony. Reported from play (2026-09-28).
   */
  prideTurn?: number;
  /**
   * Trade routes this player had last turn, as `linkKey` strings.
   *
   * Kept so the turn can say what opened and what closed rather than only
   * handing over the gold. Optional, and deleted when there are none, so a game
   * with no roads in it -- and every save from before trade routes -- carries
   * nothing. Section 106.
   */
  tradeLinks?: string[];
  /**
   * The turn this empire first put one of section 110's ending works into
   * production, which is when everybody was told. Absent until then, and in
   * every save from before the endings existed.
   */
  endingBegunAt?: number;
  /**
   * Shields put into each of section 110's works so far, by building id. Kept by
   * the empire rather than in a city's shield box, so a riot, a change of orders
   * or moving the work to another city spends none of it. Absent until a work is
   * begun, and a work's entry is deleted when it is finished.
   */
  worksBanked?: Record<string, number>;
  /**
   * Shared follies this empire has already been told somebody started, by
   * building id, so the announcement is made once each. Section 111. Absent
   * until the first one is begun, and in every save from before them.
   */
  folliesTold?: string[];
  /**
   * What a spy last reported about a rival town, by city id. Section 136.
   *
   * The empire's standing file on somebody else's gates, and the reason to pay
   * thirty shields for a unit that cannot fight: a town nobody can currently
   * see is a town whose strength has to be *guessed at*, and a report replaces
   * the guess with a number until it goes stale. Absent until a spy reports,
   * and in every save from before there were spies.
   */
  readings?: Record<number, { turn: number; held: number }>;
  /**
   * What an agent last heard a side say about its neighbours, by player id.
   *
   * Section 136 slice 7. The thing nothing else in the game tells you: the
   * Talks screen says what *you* and they think of each other, and there has
   * never been a way to learn what two other sides think of one another. An
   * empire at war on its far side is a different proposition from one that is
   * not, and until now nobody could find that out.
   */
  gossip?: Record<number, { turn: number; atWarWith: number[]; standings: Record<number, number> }>;
  /** 0/1 per tile: has this player ever seen it? Drives the terrain memory. */
  explored: number[];
  /** 0/1 per tile: can this player see it right now? Recomputed each turn. */
  visible: number[];
  alive: boolean;
  /**
   * Crises the council has already demanded an audience about.
   *
   * Exactly what is wrong right now, rewritten each time it is checked, so a
   * crisis that clears is forgotten and can be raised again if it returns. A
   * council that asked every turn of a long riot would be trained away in
   * three turns.
   *
   * Optional so every existing save loads unchanged and means "nothing said
   * yet", which at worst raises one audience the player has already had.
   */
  warnedOf?: string[];
  /**
   * Turn this player first held a commanding share of the map without
   * interruption, or absent if they do not hold one now.
   *
   * Optional so old saves load unchanged. Cleared the moment the share slips,
   * so it measures an unbroken run rather than a total.
   */
  dominantSince?: number;
  /**
   * Raiders this player can currently see, by unit id.
   *
   * Held so a sighting is announced when it *happens* rather than every turn a
   * band spends walking along your border. Rewritten each turn from what is
   * actually visible, which also means a band that slips back into the trees
   * and comes out again is reported again -- correctly, because that is a new
   * sighting.
   *
   * Optional so every existing save loads unchanged and means "nothing seen
   * yet", which at worst re-announces a band already on screen once.
   */
  sightedRaiders?: number[];
  /**
   * Spirits of this empire's that are scattered and not yet back. Section 152.
   *
   * Only the Unbound ever carry any. Held on the player rather than left on
   * the board, because a scattered spirit is not anywhere -- it cannot be
   * seen, stood on, attacked or walked past -- and `sim/dispersal.ts` is the
   * only thing that reads it.
   *
   * Optional so every existing save loads unchanged and means "nothing of
   * ours is away", which is the truth in any game without this faction in it.
   */
  scattered?: Scattered[];
}

// ---------------------------------------------------------------------- units

export type UnitOrder =
  | 'none'
  | 'fortified'
  | 'sentry'
  | 'skip'
  | 'road'
  | 'post'
  // Section 145: planting a Caravan, which is a post that asks questions.
  | 'caravan'
  | 'improve'
  // Section 125: underground, and not there as far as anybody else can tell.
  // An order rather than a status because it is a stance held until something
  // ends it, not a condition that wears off after a few turns.
  | 'sunk';

export interface Unit {
  id: number;
  owner: number;
  type: UnitTypeId;
  x: number;
  y: number;
  hp: number;
  /** Movement points remaining this turn. */
  moves: number;
  /**
   * How many times this unit has been promoted, 0 to 3.
   *
   * Replaces a single `veteran` flag. Rank 1 is worth exactly what veteran
   * was, so nothing about an ordinary promoted unit has changed; the two
   * ranks above it are new.
   */
  rank: number;
  /** Experience toward the next rank. */
  xp: number;
  /**
   * Perks chosen on promotion, one per rank.
   *
   * Optional so old saves and test fixtures need not declare it; a unit owes a
   * choice whenever it has fewer of these than it has ranks.
   */
  perks?: string[];
  /**
   * Which upgrade this unit carries, as an `UPGRADES_BY_ID` key. Section 155.
   *
   * **Not a `UnitTypeId`.** The creature keeps its own type and its row in
   * every table; this says which variant of it is standing there, the way
   * `rank` says how practised it is. Optional, so every save and every test
   * fixture written before section 155 loads as a unit that has not been
   * upgraded -- which is also every unit in a game with the box unticked.
   *
   * A unit built after the advance comes out with this set; one already
   * standing gets it by paying in a city of its own.
   */
  upgrade?: string;
  /**
   * Fights this unit has been in and come out of. Section 155 slice 5.
   *
   * Counted rather than read off `xp`, which is awarded for razing a city,
   * taking one, and reading a spy's dispatches, and would make a scholar of
   * anybody. Only two upgrades read it -- `orc-veteran` and `footman-veteran`,
   * both "after surviving 2 combats" -- and both want the thing the words say.
   *
   * Optional, so every save and fixture from before this counts as nought.
   */
  fights?: number;
  /**
   * The unit this one is standing in front of. Section 155, `orc-guardian`.
   *
   * Set by the `cover` ability and cleared at the top of the coverer's next
   * turn, so it lasts exactly the one turn it cost. Holds a unit **id** rather
   * than a reference, like `homeCity`, so a save is still plain JSON.
   *
   * Read through `coveringFor`, which re-checks adjacency: both of them may
   * have moved since the order was given, and a bodyguard three tiles away is
   * not covering anybody.
   */
  covering?: number;
  order: UnitOrder;
  /** Standing destination; the unit resumes walking there each turn. */
  goto: { x: number; y: number } | null;
  /** City that supports this unit, or null for free units. */
  homeCity: number | null;
  /**
   * Has thrown its one weapon and not yet got it back. Only ever true for
   * creatures that throw the thing they fight with.
   */
  disarmed: boolean;
  /**
   * Sunk, and the ground shows it. Section 125.
   *
   * An enemy who can see the tile knows *something* went down here, and nothing
   * else -- not what, and not whether it is still there. `burrower-veteran`
   * stops the mark being written, which is the whole of that advance.
   */
  sinkMark?: boolean;
  /**
   * Came up beside somebody this turn, and the Hive has learned to be already
   * waiting. Worth a harder first swing, and true for exactly one turn.
   */
  ambushing?: boolean;
  /**
   * Turns until a thrower has walked over and picked its axe back up.
   *
   * The axe is not gone, it is lying over there. Resupplying at a city is the
   * fast way to get one; this is the slow way, and it exists because a single
   * throw per game was priced for a unit with three times the health this one
   * now has. See DESIGN_QUEUE section 38.
   */
  rearmIn?: number;
  /**
   * Axes thrown since it last picked one up. Section 155.
   *
   * `disarmed` is a boolean and an ordinary thrower has one axe, so the two
   * said the same thing and only one of them was needed. `axethrower-twin`
   * carries a second, which is a count -- and a count is what `disarmed` can
   * no longer be inferred from. Cleared by `rearm`, absent on every save
   * before this, which reads as nothing thrown.
   */
  axesThrown?: number;
  /**
   * Whether this sapper has spent its one crossing. Section 155.
   *
   * `sapper-tunnel` goes under impassable ground once -- water, which is the
   * only thing impassable to it -- and never again. Set the moment it steps
   * on, so the pass is gone whether or not it ever steps off.
   */
  tunnelled?: boolean;
  /**
   * Whether this one has already come apart once and gathered again.
   *
   * Set by `reformScattered` and nowhere else, which is also why it needed
   * adding: `revenant-insistent` is *"+2 attack when reformed"*, and until
   * slice 6 a spirit that gathered again was indistinguishable from one that
   * had been bought this morning. Only the Unbound ever have it.
   */
  reformed?: boolean;
  /**
   * Fights this unit has been in since its side's turn began. Section 155.
   *
   * Only `yaksha-reckoner` reads it -- *"counter-attacks every attacker in a
   * turn"* -- and "in a turn" is a fact about the turn, so it is counted here
   * and cleared where every other per-turn thing is. Distinct from `fights`,
   * which is a career total two other upgrades read.
   */
  foughtThisTurn?: number;
  /**
   * The Grave Knight that pulled this one out of the ground. Section 155.
   *
   * Truthy means **this unit is a raised skeleton**: half the numbers of
   * whatever it is a copy of, no upkeep, no score, and it cannot take a city.
   * Holds the raiser's unit id rather than a flag, because `deathknight-
   * soulbound` bleeds a point a turn for each of its skeletons still standing
   * and has to be able to count them.
   *
   * The raiser may be dead; a skeleton outlives the hand that raised it.
   */
  raised?: number;
  /**
   * The turn this raised unit crumbles. Absent on a Soul-Bound Knight's, which
   * is the whole of that upgrade: they no longer expire, and the price is paid
   * in the Knight's own health instead.
   */
  fadesOn?: number;
  /**
   * Whether this unit has already used its one reprieve.
   *
   * Only ever set on a sapper that took Mostly Volatile. Absent means it still
   * has it, so nothing needs writing out for the units that never will.
   */
  reprieved?: boolean;
  /**
   * Attack added for good by the city it was built in -- section 111's Loudest
   * Rock. Absent means none, so every older save and fixture loads unchanged.
   */
  drilled?: number;
  /**
   * Section 146: extra movement this unit keeps for good, because the city
   * that built it holds the Unnamed Marker. Stored on the unit rather than
   * recomputed, exactly as `drilled` is, so it survives the city changing
   * hands or being sacked -- what was issued was issued.
   */
  strides?: number;
  /**
   * Tiles of extra reach, from the city it was built in -- section 111's Rumbling
   * Archive. A ranged unit may strike from its own range or up to this much
   * further. Absent means none.
   */
  reach?: number;
  /**
   * Shots left, for a creature that carries a finite number.
   *
   * Absent means "as its type says" -- a fresh piece is loaded, and old saves
   * and fixtures need not declare it. Only ever spent by firing at range.
   */
  ammo?: number;
  /**
   * Conditions this unit is under, with the turns left on each.
   *
   * Optional so old saves and test fixtures need not declare it; absent and
   * empty mean the same thing.
   */
  statuses?: Status[];
  /**
   * Turns of digging left on the job this worker is doing where it stands.
   *
   * Only while `order` is `road`. Optional so every save and fixture from before
   * roads loads unchanged, and absent means no job.
   */
  work?: number;
  /** Which of section 112's jobs a worker on `improve` is doing. */
  job?: 'irrigate' | 'mine' | 'clear';
  /**
   * A standing Irrigate To: dig ditches along the way to this tile, section 112.
   * Absent in every older save.
   */
  irrigateTo?: { x: number; y: number };
  /** Auto work: the worker finds land to improve by itself each turn. Section 112. */
  autoWork?: boolean;
  /**
   * Explore: walks toward the unknown each turn and halts at the first new
   * sighting. Section 15's auto-scout. Absent in every older save.
   */
  exploring?: boolean;
  /**
   * Fortified, and staying fortified until the wounds close. Asked for from
   * play (2026-09-28).
   *
   * Digging in is already how a hurt unit heals fastest, and the tedious part
   * was remembering to come back for it: a unit set to heal was either woken
   * by hand every turn to see how it was doing, or forgotten in a corner for
   * forty turns. This wakes it the moment it is whole -- and only then, so it
   * stays out of the idle cycle in the meantime.
   */
  mending?: boolean;
  /**
   * Land units riding in this ship, off the map until they step ashore. Only
   * ever set on a carrier. Absent in every older save.
   */
  cargo?: Unit[];
  /** AI only: a land unit that has somewhere to be across the water. */
  wantsPassage?: boolean;
  /** AI only: where a loaded carrier is bound -- the landing, and what it is for. */
  voyage?: { x: number; y: number; tx: number; ty: number };
  /** AI only: turns a part-loaded carrier has waited at the shore. */
  voyageWait?: number;
  /**
   * AI only: turns a loaded carrier has held at its landing for the rest of
   * the fleet. Section 221; absent on every older save.
   */
  rendezvousWait?: number;
  /**
   * AI only: soldiers aboard when this carrier set out, so one voyage counts
   * as one departure however many times its route fails and it picks again.
   * Cleared when the hold empties. Section 221; absent on every older save.
   */
  sailedWith?: number;
  /**
   * AI only: turns a loaded carrier has held at its landing while a warship of
   * ours shells the garrison it is about to walk into.
   *
   * Separate from `rendezvousWait`, which is section 221's hold for the rest of
   * the fleet, because the two wait for different things and a boat can want
   * both. Section 224; absent on every older save.
   */
  holdWait?: number;
  /**
   * AI only: shells of ours that have landed on the town this carrier is
   * holding off, during this hold. Cleared with `holdWait`.
   *
   * Set by the strike itself rather than inferred at the landing from whether
   * anybody is still standing in the town, because that inference cannot tell
   * our shell from a garrison that walked out. Section 224; absent on every
   * older save.
   */
  holdHits?: number;
  /**
   * The wilds only: the turn a Warband Chieftain may next call somebody. Absent
   * on everything else, and on every save from before section 115.
   */
  summonAt?: number;
  /**
   * AI only: the turn this unit first stood on an island where we have no
   * town, so a beachhead knows how long it has been waiting for the rest.
   */
  beachedAt?: number;
  /**
   * A road this worker is laying all the way to a tile: dig wherever the ground
   * wants a road, walk over road that is already there, stop at the end.
   *
   * Beside `goto` rather than folded into it, because a march and a road-to are
   * interrupted by different things -- a march does not stop to dig. Optional so
   * every save from before it loads unchanged.
   */
  roadTo?: { x: number; y: number };
  /**
   * What everybody but the owner is shown instead. Section 136.
   *
   * `owner` and `type` above stay honest -- upkeep, supply, elimination and who
   * may be attacked are all keyed off them -- and this is the lie told to
   * everyone else. See `sim/disguise.ts`.
   */
  disguise?: { owner: number; type: string };
  /**
   * Somebody has bought this unit, and it changes sides on this turn.
   *
   * Section 136 slice 6. Absent for everybody who has not been bought, which
   * is almost everybody. **The unit goes on being its owner's in every rule
   * that asks** -- it fights for them, is supplied by them, holds their gate
   * -- until the turn comes round. That is the whole of what a delayed
   * betrayal is: a unit that is still theirs, and will not be.
   */
  bought?: { by: number; on: number };
  /**
   * Which side this unit was raised by, if it is not the side that holds it.
   *
   * Set when a unit changes hands and never cleared. Nothing in the rules
   * reads it -- it exists so a measurement can tell "this side built more
   * units" apart from "this side bought more units", which is the question
   * three sweeps in a row have failed to answer.
   */
  boughtFrom?: number;
  /**
   * Section 145: who this unit belonged to before the Wandering Folk asked.
   *
   * Kept for measurement in the same way `boughtFrom` is, and for the same
   * reason -- a sweep wants to know how much of an army was recruited rather
   * than built, and the unit itself no longer carries any sign of it once it
   * has renormalised.
   */
  recruitedFrom?: number;
  /**
   * Sides that have seen through the disguise, by player id.
   *
   * Per side, so finding a spy is worth something to the finder rather than
   * being an announcement to the map. Permanent once it happens.
   */
  uncoveredBy?: number[];
  /**
   * Section 211: the side this agent also reports to, by player id.
   *
   * **It is still its owner's unit.** It moves under their orders, costs them
   * its upkeep, and shows in their roster exactly as before -- the whole point
   * of a double is that nothing about it looks different. What changes is that
   * every town it reads is filed twice: once for its owner, once for here.
   *
   * One side at a time. An agent already doubled cannot be doubled again,
   * because the second buyer would be buying a thing the first already owns
   * and neither would know.
   */
  doubledTo?: number;
  /**
   * Sides that can see this hidden agent *just now*, by player id. Section 138.
   *
   * The difference between this and `uncoveredBy` is the whole of what being
   * trodden on costs. Somebody who walks into an agent in the dark has found
   * it for the rest of their turn and not for the rest of the game: cleared at
   * the start of the agent's owner's own turn, which is its chance to walk
   * away before the news is any use to anybody.
   *
   * The probe is what argued for it. With a collision uncovering permanently,
   * `found underfoot` ran at 4.42 a game against 0.79 for both designed
   * counters put together -- so the commonest end for a fifty-five shield
   * agent was an accident, and a unit whose life is decided by somebody else's
   * marching orders is not a unit anybody will build twice.
   */
  spottedBy?: number[];
}

// --------------------------------------------------------------------- cities

/**
 * What a city does when it finishes something and needs a new order.
 *
 * `ask` leaves it on Coin for the interface to raise with the player.
 * `repeat` goes back to making the unit it was making. `coin` banks the
 * shields and stops asking --
 * which, before this existed, could not be expressed at all: a city left on
 * Coin was quietly given something to build on the following turn whether that
 * was wanted or not.
 */
export type AutoBuild = 'ask' | 'repeat' | 'coin' | 'beakers';

/**
 * A condition a unit is under for a few turns.
 *
 * Deliberately separate from `disarmed`, which is a bare boolean with no
 * duration and ends by killing something rather than by waiting.
 */
export type StatusKind = 'burning' | 'frozen' | 'confused' | 'spent' | 'cowed' | 'blessed';

export interface Status {
  kind: StatusKind;
  /** Turns left, counted down at the start of the owner's turn. */
  turns: number;
}

/** What is left in a ruin for whoever clears it. Section 123. */
export type RuinPrize = 'gold' | 'advance' | 'unit' | 'promotion';

/**
 * Something old, still standing, with something in it.
 *
 * Deliberately a short list rather than a per-tile layer: there are a few dozen
 * on a map at most, every one of them has state of its own, and the code that
 * asks about them always asks "is there one near here" rather than "what is on
 * this tile".
 */
export interface Ruin {
  x: number;
  y: number;
  /**
   * The turn somebody first walked into it, or absent while it still sleeps.
   * What wakes up is decided from this, including how long the Vault Keeper
   * has been on its way.
   */
  wokeOn?: number;
  /** Who woke it, so the news and the reward go to the right side. */
  wokenBy?: number;
  /** The turn it was emptied, after which it is scenery. */
  takenOn?: number;
  /** Which side emptied it. */
  takenBy?: number;
  /**
   * What is in it, rolled when the map is made rather than when it is opened.
   *
   * Rolled at generation because a reward decided on opening would depend on
   * how many rolls had happened first -- so two players opening the same ruin
   * in the same seed could find different things in it, and a replay would not
   * replay. This way it is a fact about the world.
   */
  prize: RuinPrize;
}

/**
 * What a blow is made of.
 *
 * Only exists so that resistance can be to *something* rather than to damage in
 * general. A creature that shrugs off spells should still feel an axe.
 */
export type DamageKind = 'physical' | 'magic';

/**
 * What a city is working on.
 *
 * The three standing choices -- coin, beakers, calm -- are things a city can
 * always do, as opposed to things it can finish. They never complete, so a city
 * set to one stays on it until told otherwise, and none of them can be
 * exhausted the way a building list can.
 *
 * `calm` matters more than it looks. A rioting city produces nothing, so before
 * this existed it could be left with no action that would end the riot once
 * every content building was already up: a trap rather than a setback. Spending
 * production on placating people is always available, so there is always a way
 * out.
 */
/**
 * The three ways a game can end.
 *
 * `conquest` is the last civilisation standing, `dominance` is holding most of
 * the world long enough for it to count, and `points` is the clock running out
 * -- which the game itself describes as satisfying nobody.
 *
 * `draw` is the clock running out with the totals exactly level, and is the one
 * ending with no winner at all: `winner` stays null. Use isOver() rather than a
 * null check to ask whether a game has finished.
 *
 * `portal` and `object` are section 110's two built endings: the Horde's Demonic
 * Portal held open long enough, and the Kingdom's Mysterious Object with its
 * button pressed.
 */
/**
 * What a spare Princess became. Section 125.
 *
 * Chosen when she converts rather than when she was built, which is the point
 * of the caste: insurance you can decide the use of after you know whether you
 * needed it. `pending` is a conversion the player has not answered yet.
 */
export type BroodBonus = 'shields' | 'calm' | 'beakers' | 'gold' | 'pending';

/**
 * The roads out of the game that are *built* rather than fought for.
 *
 * **One type, in the model, since section 146.** This union was written out by
 * hand in four places -- twice in `buildings.ts`, twice in `advisors.ts` --
 * besides `EndingKind` in `sim/endings.ts` and its entry in `VictoryKind`
 * below. Adding the Wandering Folk's road meant four separate compile errors
 * in three files, each one a copy somebody had to find.
 *
 * Here rather than in `sim/endings.ts` because the model cannot import from
 * the simulation; `sim/endings.ts` re-exports it as `EndingKind`, which is the
 * name the rest of the simulation has always called it.
 */
export type BuiltEnding = 'portal' | 'object' | 'hive' | 'circle' | 'party';

export type VictoryKind =
  | 'conquest'
  | 'dominance'
  | 'points'
  | 'draw'
  | 'portal'
  | 'object'
  // Section 125: the Hivekin's Second Queen's Shell.
  | 'hive'
  // Section 146: the Wandering Folk's Circling Caravan.
  | 'circle'
  // Section 152: the Unbound's Spirit Party.
  | 'party';

export type ProductionItem =
  | { kind: 'unit'; id: UnitTypeId }
  | { kind: 'building'; id: BuildingId }
  | { kind: 'coin' }
  | { kind: 'beakers' }
  | { kind: 'calm' };

export interface City {
  /**
   * What the spare Princesses in this Hive turned into. Section 125.
   *
   * One entry per converted Princess, so a city that kept three of them is
   * worth three of whatever was chosen. `pending` is one the player still owes
   * an answer about.
   */
  brood?: BroodBonus[];
  id: number;
  owner: number;
  name: string;
  x: number;
  y: number;
  size: number;
  /** Food accumulated toward the next citizen. */
  food: number;
  /** Shields accumulated toward the current production item. */
  shields: number;
  buildings: BuildingId[];
  producing: ProductionItem;
  /**
   * What this city does when it finishes something and needs a new order.
   *
   * Optional so old saves and test fixtures need not declare it; absent means
   * `ask`, which is what a player who has never touched the setting expects.
   */
  autoBuild?: AutoBuild;
  /**
   * Placate by itself while the city is rioting, and go back to work after.
   * Section 124, asked for from play.
   *
   * A riot is the one thing a city cannot trade its way out of by carrying on:
   * production is already zero, so the shields spent on calm cost nothing that
   * was being earned. Doing it by hand meant noticing the riot, opening the
   * city, switching to Calm, and remembering to switch back -- four actions to
   * take the only sensible decision available.
   */
  autoCalm?: boolean;
  /**
   * What it was building before it stopped to placate, so it can go back to it.
   * Absent unless `autoCalm` is currently doing something.
   */
  calmFrom?: ProductionItem;
  /**
   * The last unit this city built, so `repeat` knows what to go back to.
   *
   * Needed because finishing a unit does not clear `producing` -- a city making
   * units already makes more without being told -- so by the time a standing
   * order is consulted at all, what it should repeat has been gone a while.
   */
  lastUnit?: UnitTypeId;
  /**
   * The turn this city's ending was finished: section 110's Demonic Portal or
   * Mysterious Object. Absent everywhere else, and in every save from before the
   * endings existed.
   */
  endingSince?: number;
  /** Flat tile indices currently worked by citizens (excludes the centre). */
  workedTiles: number[];
  /**
   * Tiles the player picked by hand, which the greedy assignment must not undo.
   *
   * Separate from `workedTiles` because that is recomputed from scratch every
   * time the city grows, starves or loses a tile, and a choice that survives
   * none of those is not a choice. Absent on a city nobody has touched, which
   * is most of them and every old save -- so the default stays "the game sorts
   * it out" and nobody who does not care is made to care.
   */
  chosenTiles?: number[];
  /** True while the city is rioting; it produces nothing. */
  disorder: boolean;
  /**
   * Somebody has been talking, and the town is harder to keep calm until this
   * turn. Section 136 slice 8.
   *
   * Absent for almost every city almost always. Deliberately a subtraction
   * from the town's **patience** rather than a flag that forces a riot: a city
   * with room to spare shrugs it off and a city already stretched tips over,
   * which is the judgement the order is asking the player to make.
   */
  unrest?: { until: number };
  /**
   * Who bought this town, and on what turn. Section 184.
   *
   * Set when a town changes hands for gold rather than being stormed, and read
   * for one thing only: no town may be bought again within `BRIBE.settles`
   * turns. **Without that the two richest sides pass a border town back and
   * forth** for the rest of the game, which is the same failure `razeCity`'s
   * note describes for storming one.
   *
   * Absent on every town that has never been sold, which is almost all of them
   * and all of any old save.
   */
  sold?: { by: number; on: number };
  foundedTurn: number;
  /**
   * Who founded it, which is not always who holds it.
   *
   * Optional for old saves, where it is unknown and the holder is assumed.
   */
  foundedBy?: number;
  /**
   * Who actually lives here, one entry per point of size.
   *
   * Purely descriptive -- nothing in the rules reads it. Rolled once when a
   * citizen is born and kept thereafter, so a city that filled up before you
   * could attract ogres keeps the goblins it already had.
   */
  citizens?: string[];
  /**
   * Turn until which this place is still a ruin, after being sacked.
   *
   * A city taken by storm used to regrow to full size long before anybody came
   * back for it, which is why repeated capture never ground one down to
   * nothing. Absent on a city that has never changed hands.
   */
  ruinedUntil?: number;
  /**
   * The turn this city last lost something to force: raiders carried off a
   * building or its people, or sappers brought its walls down. Shown on the map
   * for a few turns. Absent on a city nothing has happened to.
   */
  damagedAt?: number;
}

// ------------------------------------------------------------------ game meta

/**
 * The three things trade can be spent on, in twelfths of the total.
 *
 * Twelve because it divides by three, and the whole point is that an empire
 * starts perfectly even and moves off it deliberately -- you cannot raise one
 * without lowering another.
 */
export interface TradeRates {
  coin: number;
  beakers: number;
  /** Keeping people calm. The way out of a riot that no building can reach. */
  calm: number;
}

export interface LogEntry {
  turn: number;
  /** Player this message is addressed to, or null for everyone. */
  player: number | null;
  text: string;
  kind: 'info' | 'combat' | 'growth' | 'research' | 'bad' | 'good';
  /**
   * Optional name of a sound this event should make. The simulation says what
   * happened; the interface decides what that sounds like, so `sim/` still
   * knows nothing about audio.
   */
  cue?: string;
  /**
   * Where on the map this happened, for anything that wants to draw it there.
   * Sound does not need it, animation does; keeping it beside `cue` means the
   * simulation still says only what happened and where, never how to show it.
   */
  at?: readonly [number, number];
  /**
   * The unit that did it, for anything that wants to animate the doer rather
   * than the place. Kept as an id and not a reference so the log stays
   * serialisable, and looked up defensively -- by the time this is read the
   * unit may well be dead.
   */
  actor?: number;
  /**
   * What this is about, when the interface needs to know which picture to
   * use and the position alone will not say -- a razed city names its
   * faction and size tier, so the right settlement can be shown collapsing.
   */
  subject?: string;
}

export interface GameSettings {
  /**
   * Who is in this game besides the player, in the order they turn up.
   *
   * Section 139. Absent means everybody else, which is what every game before
   * that section was. The **first** is on the map at turn one and the rest
   * arrive on a staggered clock -- a rule about the slot rather than about the
   * faction, so the Hivekin stop being the only side that emerges.
   */
  opponents?: FactionId[];
  width: number;
  height: number;
  /** 0..1, share of the map that should end up as land. */
  landRatio: number;
  difficulty: DifficultyId;
  /**
   * The shape of the world. `'archipelago'` is islands, the two sides on
   * separate ones, for ships to matter. Absent is the ordinary world, which is
   * every save from before ships.
   */
  world?: 'continent' | 'archipelago';
  /** After this turn, the highest score wins by default. */
  maxTurns: number;
  /**
   * Whether the wilds send raiding parties.
   *
   * Per game and saved with it, so a game started without them never grows
   * them and a game started with them keeps them. Off unless asked for:
   * section 69 is emphatic that a third party changes what a game *is*, and
   * every measurement in this project assumes exactly two sides.
   */
  barbarians?: boolean;
  /**
   * Whether the thirty-six unit upgrades are in this game. Section 155.
   *
   * Asked for "similar to barbarians", and kept the same way: decided on the
   * new-game screen, saved with the game, and absent on every save from
   * before it, which loads as a game without them. The live copy the rules
   * read is `UPGRADES.enabled`; `applyUpgrades` is the only thing that writes
   * it, and this is what it writes.
   */
  upgrades?: boolean;
}

/**
 * One turn of the replay record (section 15's post-game summary).
 * `players[id]` is `[score, cities, citizens, units, advances]`; `cities` is
 * flat triples of `[cityId, owner, size]`.
 */
export interface TurnRecord {
  turn: number;
  players: number[][];
  cities: number[];
}

export interface GameState {
  /** Bumped when the save format changes incompatibly. */
  version: number;
  seed: number;
  /**
   * Live PRNG cursor for in-game rolls (combat, AI coin flips). Stored in the
   * state rather than a module global so that saving and reloading resumes the
   * exact same random stream.
   */
  rngState: number;
  turn: number;
  width: number;
  height: number;
  terrain: TerrainId[];
  /** 0/1 per tile: does this tile carry its terrain's special resource? */
  specials: number[];
  /**
   * 0/1 per tile: has somebody laid a road here? Cities count as roads without
   * being marked.
   *
   * The first thing on the map that changes after world generation -- terrain
   * and specials are still constants. Optional, and created with the first road
   * rather than with the map, so a save from before roads loads as "no roads"
   * and a game nobody builds in carries nothing. Saved run-length packed, like
   * the fog.
   */
  roads?: number[];
  /**
   * 0/1 per tile: is there a garrison post here?
   *
   * Section 102's answer to section 101: somewhere for a soldier to stand that
   * is not the city tile. Optional and created with the first post, like the
   * roads layer, so a save from before them loads as a map without any, and
   * packed the same way.
   */
  posts?: number[];
  /**
   * 0/1 per tile: irrigated by a worker (section 112). Optional and created with
   * the first ditch, like the roads layer, and packed the same way.
   */
  irrigation?: number[];
  /** 0/1 per tile: mined by a worker (section 112). The same arrangement. */
  mines?: number[];
  /**
   * 0/1 per tile: a Wandering Folk Caravan (section 145). The same arrangement
   * again, and for the same reason -- a save from before them loads as a map
   * without any.
   *
   * No owner is stored, exactly as a post and a road store none. Only one side
   * can use a Caravan at all, so "whose" has a single answer and keeping it on
   * the tile would be a field that can only ever hold one value.
   */
  caravans?: number[];
  /**
   * Which turn each Caravan last asked somebody, by tile index. Section 145.
   *
   * A Caravan gets one attempt a turn, which is the limiter Recruit has in
   * place of the spy's movement -- there is no agent to spend, so the reach
   * itself is what runs out. Keyed by tile because that is all a Caravan is.
   */
  caravanAsked?: Record<number, number>;
  /**
   * How many times a worker has changed the ground itself -- a forest or swamp
   * cleared to grassland. Part of the key the map picture is cached under, so the
   * change is drawn. Absent until the first clearing.
   */
  terrainEdits?: number;
  /**
   * Section 123: what was standing here before anybody arrived.
   *
   * Placed when the map is made and never after, so a seed's ruins are part of
   * its world rather than something that happens to a game. Absent in every
   * save from before them, which loads as a world nobody built in first.
   */
  ruins?: Ruin[];
  players: Player[];
  units: Unit[];
  cities: City[];
  activePlayer: number;
  nextUnitId: number;
  nextCityId: number;
  log: LogEntry[];
  /**
   * The replay record, one entry per finished turn. Absent in saves from before
   * it existed; those replay from the turn they were first loaded.
   */
  history?: TurnRecord[];
  /** Where every city that has ever stood stands, and its name: `[x, y, name]`. */
  sites?: Record<number, [number, number, string]>;
  /**
   * The great works: every folly and every ending work, as it was finished.
   * There is only one of each in the world, so this is the short list of
   * things a game is remembered by. Part of the replay record.
   */
  landmarks?: Array<{ turn: number; city: number; owner: number; id: BuildingId }>;
  /**
   * Towns bought and towns sold out from under somebody, by player id.
   * Section 184.
   *
   * **Two numbers and not one, because the interesting one is `lost`.** Who
   * *buys* towns is easy to guess from a purse; who gets **bought from** is
   * the question two sections have now reasoned around without measuring --
   * section 138 wanted espionage incidents by victim for an unexplained Horde
   * gain, and section 184 wanted them to know whether `BRIBE.floor` changes
   * who is for sale or only how often. A story about which empires are cheap
   * is not evidence, and this is the cheapest thing that would be.
   *
   * Absent until the first town changes hands for money, which is most games
   * and every old save.
   */
  bribes?: Record<number, { bought: number; lost: number }>;
  /**
   * Section 116: how the two empires stand. Absent on every save from before
   * diplomacy, which is a war that nobody has ever tried to end.
   */
  diplomacy?: {
    /**
     * What stands between each pair of sides, keyed `"0:2"` with the smaller id
     * first so there is only one spelling of a pair.
     *
     * Section 135. Everything here used to be one record for the whole game,
     * which was a fair simplification while there were exactly two empires and
     * stopped being one the moment section 125 put a third side on the board --
     * `empires()` carries the note saying so. A Horde-Kingdom treaty would
     * otherwise have quietly made the Hivekin peaceful toward both.
     */
    pairs?: Record<
      string,
      {
        peace?: { since: number; until: number };
        lastClash?: number;
        /**
         * Where they stand, -50 to +50, absent meaning nothing either way.
         * The *name* for it is derived and never stored: see `mood()`.
         */
        standing?: number;
        /**
         * The turn these two first laid eyes on each other, absent meaning
         * they never have. Section 135 slice 3, and the first time this game
         * can tell "at war with" apart from "has not met".
         */
        met?: number;
        /**
         * What each of them said at that meeting, by speaker id -- a greeting,
         * a border warning, a demand for tribute, a declaration, or the Hive's
         * statement. See `sim/contact.ts`.
         *
         * **Per speaker and not one summary for the pair.** The first draft
         * kept the harder of the two, which made the dialog announcing a
         * meeting put the player's *own* declaration in the other side's mouth
         * -- a title reading "They Declare War" over an envoy asking politely
         * for tribute. Who said what is two facts, so it is two entries.
         */
        openings?: Record<number, string>;
        /**
         * The turn the war these two are in now began, absent if they are not
         * in one. Section 135 slice 4.
         *
         * Separate from `lastClash`, which is the most *recent* shot fired:
         * one answers "are they still fighting" and this one answers "how long
         * has this gone on", and a war is easier to end the longer it has run.
         * Cleared when a peace is signed, so the next war is its own war.
         */
        warSince?: number;
        /**
         * Units each side has lost in the war they are in now, by player id.
         *
         * What the war has *cost*, which is the second of the three things
         * Jeremy asked peace to scale on. Cleared with `warSince`: a side does
         * not carry the last war's dead into the next one's arithmetic.
         */
        lost?: Record<number, number>;
      }
    >;
    /**
     * The old single peace, read only when loading a save made before pairs
     * existed. Nothing writes it any more; `migrateRelations` empties it.
     */
    peace?: { since: number; until: number };
    /** Times each side has broken a peace, by player id. */
    distrust?: Record<number, number>;
    /**
     * What tribute each side has handed over and taken across the whole game,
     * by player id. Section 183.
     *
     * `paid` and `got` are gold; `bills` and `takes` are the number of
     * treaties that carried any, in each direction. Four numbers rather than
     * one net figure because they answer four different questions, and a net
     * figure answers none of them: a side that paid 300 and took 300 is not a
     * side that never paid.
     *
     * **Why this is stored at all.** Section 180 priced a treaty as a share of
     * the purse, pre-registered "read banked gold per side" as the first thing
     * to look at, and then measured 324 games that could not answer it --
     * nothing anywhere recorded a treasury or a payment. A tally kept here, at
     * the one place gold actually changes hands, is the version that cannot be
     * read off a trimmed log or inferred from a win count.
     *
     * Absent until the first treaty carries gold, like every other optional
     * field here, so a save from before this loads as a game nobody has paid
     * in -- which is what it is.
     */
    tribute?: Record<number, { paid: number; got: number; bills: number; takes: number }>;
    /** The turn each side's cities stop being ashamed of it, by player id. */
    shameUntil?: Record<number, number>;
    /**
     * The turn an AI last made an offer of its own, by **pair** -- same
     * `"0:2"` spelling as `pairs`.
     *
     * Per player until section 135 slice 3b, which was another two-empire
     * assumption: with two sides to ask, one cooldown meant opening talks with
     * the Horde silenced you toward the Hive for a dozen turns, and which of
     * them you had actually spoken to was unrecoverable.
     */
    lastOffer?: Record<string, number>;
    /** An offer waiting for the human to answer, made by the AI. */
    pending?: { from: number; to: number; gold: number };
    /** The old single clash record, migrated into `pairs` on load. */
    lastClash?: number;
  };
  winner: number | null;
  /**
   * How the game ended, so the ending can be shown rather than described.
   *
   * Optional because a save from before this existed knows it has a winner but
   * not how; the interface falls back to the conquest picture, which is right
   * for two of the three routes.
   */
  victory?: VictoryKind;
  /**
   * The turn section 125's Hivekin come up, drawn once from their window.
   *
   * Stored rather than recomputed: it comes out of the shared random stream, so
   * asking a second time would draw a second number and shift every roll after
   * it -- which is the bug section 110's ending clock had.
   */
  hivekinAt?: number;
  /**
   * The turn each latecomer arrives, by position in the queue. Section 139.
   *
   * Stored rather than recomputed, for the reason `hivekinAt` is: the level
   * shift and the spacing make it cheap to recompute, but a number the player
   * can plan against must not be able to change its mind halfway through a
   * game. Keyed by index so a save carries every side's clock, not just the
   * first one's.
   */
  arrivals?: Record<number, number>;
  /**
   * The game was won and the player asked to carry on anyway.
   *
   * Clears the result and stops anybody winning again -- including the turn
   * limit, or "keep playing" would end the game again on the next turn. The
   * game then runs until the player leaves it, which is what the option means
   * in every other game that offers it.
   *
   * Optional so every existing save loads unchanged and means "no".
   */
  playingOn?: boolean;
  settings: GameSettings;
}
