import type { DamageKind, FactionId, UnitTypeId } from './types';
import { RAISED, UPGRADES, UPGRADES_BY_ID } from './upgrades';

/**
 * Units are singleton, Civ2 style: one tile, one unit, one health bar.
 *
 * "Two Orcs" is not a stack — it is a unit type whose sprite happens to have
 * two orcs drawn on it and whose numbers are doubled. Every count variant is
 * generated from its base creature at module load, so adding a whole new rung
 * of the ladder means adding a number to a `counts` array.
 *
 * The trade is deliberate: N orcs cost N orcs' worth of shields but occupy one
 * tile and spend one movement point, which is efficient — right up until they
 * lose one battle and you lose all ten of them at once.
 */

export type UnitRole = 'worker' | 'melee' | 'ranged' | 'siege' | 'caster' | 'flying' | 'naval';

/** Shapes the placeholder art generator knows how to draw. */
export type SilhouetteId =
  | 'worker'
  | 'small'
  | 'brute'
  | 'thrower'
  | 'rider'
  | 'robed'
  | 'winged'
  | 'engine'
  | 'armored'
  | 'ship';

export interface CreatureDef {
  id: string;
  /** Singular form, used when count is 1: "Orc". */
  name: string;
  /** Plural form, used for every other count: "Orcs". */
  plural: string;
  faction: FactionId;
  /**
   * Not part of either empire's roster: something the map produces.
   *
   * `faction` still says orc or human because half the game indexes by it and
   * a third value would want a third set of advisor lines, perk names and
   * faction blurbs that nobody would ever read. This flag is what actually
   * means "belongs to nobody" -- it keeps the creature out of the Orcpedia's
   * rosters, and no advance unlocks it, so nobody can build one.
   */
  wild?: boolean;
  role: UnitRole;
  attack: number;
  defense: number;
  hp: number;
  /** Movement points per turn. */
  move: number;
  /** Shield cost of a single one. */
  cost: number;
  sight: number;
  /** Group sizes that exist for this creature. Always includes 1. */
  counts: number[];
  /**
   * The Horde is willing to load this one into a catapult.
   *
   * Only ever read when something is being reloaded by `sacrifice`, and set on
   * the two creatures the Horde has in quantity and no particular regard for.
   * A rule rather than a price threshold, so that nothing ever works out that
   * a dragon is cheap enough to fire at a wall.
   */
  expendable?: boolean;
  /** Can found cities. */
  settler?: boolean;
  /**
   * Improves the ground: roads, ditches, mines, clearing, Auto work.
   *
   * **Separate from `settler`, which is about founding.** The two empires do
   * both with one unit, so for a hundred sections "is a settler" was a
   * serviceable stand-in for "can dig" -- and then section 125 split the job
   * in two. The Hivekin grow a Grub that founds and a Worker that *"digs,
   * drains and improves the ground"*, and every work rule still asked whether
   * the unit could found a city, so the Worker could not lay a road, dig a
   * ditch, or be set to Auto work. Reported from play.
   *
   * A unit that founds is not necessarily one that digs, and the one that digs
   * is not necessarily one that founds. Asked separately now.
   */
  works?: boolean;
  /**
   * A spy: wears a disguise, gathers rather than fights, and never swings.
   *
   * Section 136. The `attack: 0` below is what actually stops it fighting --
   * that gate is already asked everywhere in this codebase -- and this flag is
   * what makes the disguise orders available and marks it as the thing a
   * search is looking for.
   */
  spy?: boolean;
  /**
   * Not drawn at all, to anybody but its owner. Section 138.
   *
   * The high tier of spies. `spy` above is what makes the orders available;
   * this is what takes the unit off everybody else's map. It is deliberately
   * **not** a second kind of disguise -- a disguised unit is seen and
   * misread, and one of these is not seen. `seenBy` in `sim/burrow.ts` is the
   * one place that distinction lives, and this is its second reason to say no.
   */
  hidden?: boolean;
  /**
   * Goes on water and only on water. Ships: built in a city beside the sea,
   * launched onto it, and never set foot ashore.
   */
  sails?: boolean;
  /**
   * Land units this ship can carry. They ride inside it, off the map, until
   * they step ashore -- one unit to a tile holds at sea as everywhere else.
   */
  carries?: number;
  /** Ignores terrain movement costs. */
  flies?: boolean;
  /**
   * Walks out of the shallows. Section 122's Sunken Legion, and nothing else.
   *
   * Not `sails` and not `flies`: a wader may stand in **shallow water** and on
   * land, and may not cross the deep. That is the whole rule, and it is what
   * makes a coastline a thing to watch rather than a wall -- they rise a few
   * tiles out and come ashore, and you can see them coming.
   */
  wades?: boolean;
  /**
   * Hurts whoever hits it, in hand-to-hand. The Animated Guardian, section 123.
   *
   * A flat number of health off the attacker after the blow lands, whichever
   * way the fight went. Ranged attacks are exempt: the point of it is that
   * hitting a thing made of stone is bad for you, and an arrow does not touch
   * it.
   */
  reflects?: number;
  /**
   * Walls are no help against it. The Bilge Wraith, out of the raider bible.
   *
   * A defender otherwise multiplies its strength by whatever its city has
   * standing; this ignores the buildings that are walls and leaves the rest of
   * the stack -- ground, fortifying, veterancy -- exactly as it was. Note it is
   * *not* `siegeBonus`, which also makes the attacker hit a city harder: this
   * takes something off the defence and adds nothing to the attack.
   */
  ignoresWalls?: boolean;
  /**
   * Counts as siege **for the walls only**: the buildings marked
   * `negatedBySiege` do not help the defender, exactly as against a catapult.
   *
   * Deliberately *not* `siegeBonus`, which the warships this was written for
   * must not have. That field does two other things besides the walls -- it
   * doubles the blow struck against a city, and it is what the AI's build
   * chooser looks for when it wants an answer to somebody turtling. A warship
   * is neither of those: it cannot reach an inland town at all, and nothing
   * about a broadside says it hits a town's people harder than it hits
   * anybody else. This takes the wall off the defence and adds nothing.
   */
  breaksWalls?: boolean;
  /**
   * What this creature's blows are made of. Physical unless stated.
   *
   * Only matters against something that resists a kind. Setting it changes
   * nothing on its own, which is why it can be declared honestly now and the
   * resistances that read it can wait to be measured.
   */
  damageKind?: DamageKind;
  /**
   * Share of magical damage this creature shrugs off, before rank.
   *
   * Left unset on every creature for the moment. It is the half of this that
   * moves the balance -- it favours the best units on each side and the Horde
   * has two of the three candidates -- so it wants measuring alongside the
   * advances that make it matter, not switching on quietly underneath them.
   */
  magicResist?: number;
  /**
   * Free rounds at the start of a fight, in which only this creature lands
   * blows.
   *
   * Civ4's first strikes, and the answer to what an archer or an axethrower is
   * *for*. They used to be artillery, firing from exactly two tiles for the
   * whole turn and unable to take a city -- which made an army half made of
   * them very bad at finishing a war. Section 38 measured a third of all sieges
   * consisting of besiegers who could not walk in.
   *
   * Only the difference between the two sides counts, so two units that both
   * strike first simply fight.
   */
  firstStrikes?: number;
  /**
   * Shots this creature carries before it needs reloading. Absent means it
   * never runs out.
   *
   * Artillery is the only thing in the game that can hit without being hit
   * back and keep doing it, and the chooser rated a ballista the Kingdom's best
   * purchase on that basis -- it built a hundred and eleven a game. A magazine
   * is the structural answer: a hundred and eleven ballistas cannot all be kept
   * in missiles. See DESIGN_QUEUE section 40.
   */
  ammo?: number;
  /**
   * Where a reload comes from.
   *
   * `labour` -- a neighbour spends its turn making one.
   * `sacrifice` -- a neighbour *is* the ammunition, and is informed of its new
   * job. Reserved for the Horde's artillery, which throws goblins.
   */
  reloadsBy?: 'labour' | 'sacrifice';
  /** Multiplier when attacking a city. */
  siegeBonus?: number;
  /** Multiplies this creature's natural healing. Trolls are famously hard to keep down. */
  regenMultiplier?: number;
  /**
   * Fraction of each neighbour's maximum health lost when this creature is
   * killed *defending*. Friend and enemy alike — the joke is that you cannot
   * aim it.
   */
  explodes?: number;
  /**
   * Spends itself bringing a city's walls down, once. Expendable by design.
   */
  demolishes?: boolean;
  /**
   * Chance of destroying a wounded defender outright instead of fighting it.
   * Only ever applies to a defender no larger than the attacker.
   */
  executeChance?: number;
  /**
   * How far this creature can strike without closing. 1, the default, means it
   * has to walk up to whatever it is hitting.
   */
  range?: number;
  /**
   * Throws the weapon it fights with, so a ranged attack costs it that weapon
   * until it can get another. Hits harder for the throw; much weaker after.
   */
  throwsWeapon?: boolean;
  /**
   * Breath carries past whatever it hits, into the tile directly behind.
   * Friend or enemy — it does not look first.
   */
  lineBreath?: boolean;
  /**
   * Fraction of a wounded friend's maximum health this creature can restore,
   * per member of the group: one Paladin patches a unit up to half, two get it
   * all the way. Absent for everyone who cannot do it at all.
   */
  healFraction?: number;
  /**
   * How large this creature is drawn, relative to an Orc at 1.0.
   *
   * Art is trimmed and scaled to fill a fixed frame, so without this a goblin
   * renders exactly as tall as an ogre. Applied at draw time rather than baked
   * into the file, so one number governs the real art, the procedural
   * placeholder, and the composed group sprites alike.
   */
  artScale?: number;
  silhouette: SilhouetteId;
  body: string;
  trim: string;
  blurb: string;
}

// -------------------------------------------------------------- creatures

export const CREATURES: CreatureDef[] = [
  // ------------------------------------------------------------- orc side
  {
    id: 'peon',
    name: 'Peon',
    plural: 'Peons',
    faction: 'orc',
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1],
    settler: true,
    works: true,
    artScale: 0.86,
    silhouette: 'worker',
    body: '#7e9b46',
    trim: '#4a3a26',
    blurb: 'Digs holes. Occasionally a city happens.',
  },
  // ------------------------------------------------------- the wilds
  {
    id: 'skirmisher',
    name: 'Beastfolk Skirmisher',
    plural: 'Beastfolk Skirmishers',
    // Nominal. `wild` is what decides anything, and nothing asks a raiding
    // party which empire it belongs to.
    faction: 'orc',
    wild: true,
    role: 'melee',
    // The bible's grunt: loses to one garrisoned unit most of the time, which
    // is the teaching moment. Fast, so an undefended border is found quickly.
    attack: 2,
    defense: 1,
    hp: 8,
    move: 3,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 0.8,
    silhouette: 'small',
    body: '#8a7248',
    trim: '#d8c9a3',
    blurb:
      'Comes out of the long grass at a jog, carrying something sharpened by ' +
      'hand. Wants what you have and has not thought much past that.',
  },

  {
    // The wilds' second rung. Section 115: a wave of grunts stops being news
    // once an empire has an army, so the wilds grow with the empires -- the
    // Ogre Clan Brute turns up once both sides are some way along.
    id: 'brute',
    name: 'Ogre Clan Brute',
    plural: 'Ogre Clan Brutes',
    faction: 'orc',
    wild: true,
    role: 'melee',
    // Between an Orc and a Troll: two garrisoned units, or one good one.
    attack: 4,
    defense: 3,
    hp: 12,
    move: 2,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 1.2,
    silhouette: 'brute',
    body: '#8a7a52',
    trim: '#c9b98a',
    blurb:
      'Nomad ogre with a bone-studded club and a clan tattoo nobody can read. ' +
      'Arrives with the wave, leaves with whatever it can carry.',
  },
  {
    // The third rung, and the one worth hunting: it carries the warband's
    // takings, which is what makes chasing it down worth a detour.
    id: 'chieftain',
    name: 'Warband Chieftain',
    plural: 'Warband Chieftains',
    faction: 'orc',
    wild: true,
    role: 'melee',
    attack: 5,
    defense: 3,
    hp: 14,
    move: 2,
    cost: 0,
    sight: 3,
    counts: [1],
    artScale: 1.26,
    silhouette: 'armored',
    body: '#7a6a44',
    trim: '#d8c07a',
    blurb:
      'Feathered headdress, bone totems, and a very large curved axe. Leads ' +
      'from the front, which is the one good thing about it.',
  },
  /*
   * Section 122: the Sunken Legion, the bible's second barbarian faction and
   * the coastal counterpart to the Wildland Raiders above.
   *
   * Slow, hard to kill, and they arrive from the one direction nobody garrisons.
   * Where a Skirmisher is quick and thin -- 2/1 at three moves -- every one of
   * these is 1 move and expensive to shift, so a coastline is answered by being
   * ready rather than by chasing.
   */
  {
    id: 'drowned',
    name: 'Drowned Sailor',
    plural: 'Drowned Sailors',
    faction: 'human',
    wild: true,
    wades: true,
    role: 'melee',
    // The bible's grunt, at this game's scale, and checked against the fight
    // maths rather than guessed at. The design note that governs a grunt is
    // that it *loses to one garrisoned unit most of the time*: at defence three
    // an Orc attacking one was a coin flip, which is not most of the time. At
    // two it is three in five to the Orc, and the sailor is still the tougher
    // grunt in the game -- the Skirmisher defends at one -- which is the
    // Legion's whole shape. Slow, hard to shift, no threat in a hurry.
    attack: 2,
    defense: 2,
    hp: 10,
    move: 1,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 0.9,
    silhouette: 'small',
    body: '#4e6f63',
    trim: '#9fc4a8',
    blurb:
      'Bloated, barnacled, and still wearing most of a coat. Walks up out of ' +
      'the surf at the pace of a man with nowhere in particular to be.',
  },
  {
    id: 'wraith',
    name: 'Bilge Wraith',
    plural: 'Bilge Wraiths',
    faction: 'human',
    wild: true,
    wades: true,
    ignoresWalls: true,
    role: 'melee',
    // Weaker in the hand than the Ogre Clan Brute it sits level with -- the
    // bible has the wraith at 3/2 against the brute's 4/3 -- because what it
    // brings is not strength, it is that your walls are scenery.
    attack: 3,
    defense: 2,
    hp: 11,
    move: 1,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 1.0,
    silhouette: 'robed',
    body: '#3f6b66',
    trim: '#bfe6d2',
    blurb:
      'Comes through the wall rather than over it, trailing weed and a smell ' +
      'of low tide. A gate is a courtesy it has never needed.',
  },
  {
    id: 'captain',
    name: 'Drowned Captain',
    plural: 'Drowned Captains',
    faction: 'human',
    wild: true,
    wades: true,
    role: 'melee',
    // The mirror of the Warband Chieftain, which is 5/3: the captain hits less
    // hard and is far harder to put down, which is the bible's own shape for
    // the two leaders and makes killing him a job rather than a lucky swing.
    attack: 4,
    defense: 5,
    hp: 14,
    move: 1,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 1.2,
    silhouette: 'armored',
    body: '#35564f',
    trim: '#d8cfa0',
    blurb:
      'Still has the hat, the coat, and the crew. Takes a dim view of ' +
      'floating things, and of anybody who has not drowned yet.',
  },
  /*
   * Section 123: the Tomb Wardens, the bible's third barbarian faction and the
   * one that does not roam. They stand in a ruin until somebody walks into it,
   * and then they are a problem that stays exactly where it was.
   *
   * All three defend far better than they attack, which is the whole design: a
   * ruin is a fight you chose to start, and the choosing is the decision. None
   * of them will follow you home -- see `RUINS.leash`.
   */
  {
    id: 'sentinel',
    name: 'Bone Sentinel',
    plural: 'Bone Sentinels',
    faction: 'human',
    wild: true,
    role: 'melee',
    attack: 2,
    defense: 4,
    hp: 10,
    move: 1,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 0.95,
    silhouette: 'armored',
    body: '#b9b19a',
    trim: '#7fa8c9',
    blurb:
      'Stood in the doorway long enough to be mistaken for the doorway. ' +
      'Objects, slowly, to being walked past.',
  },
  {
    id: 'guardian',
    name: 'Animated Guardian',
    plural: 'Animated Guardians',
    faction: 'human',
    wild: true,
    reflects: 2,
    role: 'melee',
    attack: 4,
    defense: 4,
    hp: 12,
    move: 1,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 1.15,
    silhouette: 'brute',
    body: '#8f8a7d',
    trim: '#79b4d6',
    blurb:
      'Carved standing up and never once sat down. Hitting it is a decision ' +
      'your hands will remember.',
  },
  {
    id: 'keeper',
    name: 'Vault Keeper',
    plural: 'Vault Keepers',
    faction: 'human',
    wild: true,
    reflects: 2,
    role: 'melee',
    attack: 5,
    defense: 6,
    hp: 14,
    move: 1,
    cost: 0,
    sight: 2,
    counts: [1],
    artScale: 1.3,
    silhouette: 'armored',
    body: '#9a9079',
    trim: '#d9c37a',
    blurb:
      'Comes up the stairs three turns after the noise starts, which is how ' +
      'long it takes to be certain you are still there.',
  },
  {
    /**
     * Section 155: what comes up when a Grave Knight kills one of the Unbound.
     *
     * It cannot make a skeleton out of a ghost, so it digs one up instead --
     * something that was already in the ground long before any of this, and
     * is not a copy of anything. That is why it needs its own entry: every
     * other raised skeleton is a halved copy of whatever died, and this one
     * has nothing to be half of.
     *
     * **`wild` and costed at nothing, which is how this game already models a
     * creature a rule produces.** The Sunken Legion and the raiders are the
     * same shape: they carry a faction for their art, no advance unlocks
     * them, and nothing can buy one.
     *
     * That matters for more than tidiness. A first draft gave this a nominal
     * cost of twenty and left `wild` off, and **three rosters that select by
     * faction quietly took it**: the ruins' old garrison began handing out
     * Ancient Skeletons, a spy could wear one as a disguise, and the game
     * played out differently from turn one with the upgrade lever off. Three
     * fixtures said so. Priced at nothing it falls out of all three by the
     * same rule that already excludes every other rule-produced creature,
     * rather than by three exclusions somebody has to remember.
     */
    id: 'ancient-skeleton',
    wild: true,
    name: 'Ancient Skeleton',
    plural: 'Ancient Skeletons',
    faction: 'orc',
    role: 'melee',
    attack: 4,
    defense: 3,
    hp: 12,
    move: 1,
    cost: 0,
    sight: 1,
    counts: [1],
    artScale: 0.85,
    silhouette: 'robed',
    body: '#6b6256',
    trim: '#8a6fb0',
    blurb:
      'Older than the war it has been dug into. Blackened, broken, and ' +
      'patient about both.',
  },
  {
    id: 'goblin',
    expendable: true,
    name: 'Goblin',
    plural: 'Goblins',
    faction: 'orc',
    role: 'melee',
    attack: 1,
    defense: 1,
    hp: 10,
    move: 2,
    cost: 10,
    sight: 2,
    counts: [1, 2, 3, 5],
    artScale: 0.7,
    silhouette: 'small',
    body: '#93b24d',
    trim: '#c2452b',
    blurb: 'Fast, cheap, and entirely expendable — a fact the goblins are aware of.',
  },
  {
    // The Horde's answer to the Outrider, and section 15's Goblin Scout: the
    // one goblin sent on ahead because it is the one that runs fastest. Built
    // for Explore (E), which it was asked for alongside.
    id: 'scout',
    name: 'Goblin Scout',
    plural: 'Goblin Scouts',
    faction: 'orc',
    role: 'melee',
    attack: 1,
    defense: 1,
    hp: 8,
    move: 3,
    cost: 15,
    sight: 3,
    counts: [1],
    artScale: 0.72,
    silhouette: 'small',
    body: '#9cb85a',
    trim: '#6b4a2a',
    blurb: 'Sent on ahead because it runs fastest. Comes back, eventually, with opinions about what it saw.',
  },
  {
    id: 'sapper',
    name: 'Goblin Sapper',
    plural: 'Goblin Sappers',
    faction: 'orc',
    role: 'siege',
    attack: 3,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 25,
    sight: 1,
    counts: [1, 2],
    siegeBonus: 2,
    explodes: 0.4,
    demolishes: true,
    artScale: 0.72,
    silhouette: 'engine',
    body: '#7f9440',
    trim: '#d8722a',
    blurb: 'Carries the explosives. Has been told repeatedly not to run.',
  },
  {
    id: 'orc',
    expendable: true,
    name: 'Orc',
    plural: 'Orcs',
    faction: 'orc',
    role: 'melee',
    attack: 3,
    defense: 2,
    hp: 12,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1, 2, 3, 4, 6, 8, 10],
    artScale: 1.0,
    silhouette: 'brute',
    body: '#6f9138',
    trim: '#a8371f',
    blurb: 'The backbone of the Horde, and the subject of its entire research programme.',
  },
  {
    id: 'axethrower',
    throwsWeapon: true,
    // The axe leaves its hand as you close, and lands before you arrive. That
    // is the first strike, and the reason it then has no axe.
    firstStrikes: 1,
    name: 'Axethrower',
    plural: 'Axethrowers',
    faction: 'orc',
    role: 'ranged',
    attack: 4,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 25,
    sight: 2,
    counts: [1, 2, 3],
    artScale: 0.94,
    silhouette: 'thrower',
    body: '#6a8a3c',
    trim: '#8f8f96',
    blurb: 'Throws the axe. Then has no axe. This remains an active area of study.',
  },
  {
    id: 'troll',
    name: 'Troll',
    plural: 'Trolls',
    faction: 'orc',
    role: 'melee',
    attack: 5,
    defense: 3,
    hp: 15,
    move: 1,
    // Dearer than the raw numbers justify, because it heals at twice the rate
    // and that never appears in a value figure. See DESIGN_QUEUE section 35.
    cost: 42,
    sight: 1,
    counts: [1, 2, 3],
    regenMultiplier: 2,
    artScale: 1.14,
    silhouette: 'brute',
    body: '#4f7f6a',
    trim: '#b8503a',
    blurb: 'Regenerates, given enough time and no further trolls to argue with.',
  },
  {
    id: 'ogre',
    name: 'Ogre',
    plural: 'Ogres',
    faction: 'orc',
    role: 'melee',
    attack: 7,
    defense: 4,
    hp: 20,
    move: 1,
    // Was 50, which made it the best buy in the game by a distance.
    cost: 62,
    sight: 1,
    counts: [1, 2],
    artScale: 1.28,
    silhouette: 'brute',
    body: '#9aa05c',
    trim: '#6b3a2a',
    blurb: 'Two heads, one opinion, which is the ideal ratio.',
  },
  {
    id: 'deathknight',
    // A death knight's touch is not a weapon blow.
    damageKind: 'magic',
    // Magical things are hard to do magic to. Improves with rank, capped well
    // short of immunity -- see resistance() in sim/combat.
    magicResist: 0.3,
    name: 'Death Knight',
    plural: 'Death Knights',
    faction: 'orc',
    role: 'caster',
    attack: 6,
    defense: 3,
    hp: 15,
    move: 2,
    // Cheaper: it was priced as a heavyweight and fought like a middleweight,
    // so nothing ever picked it even once the AI started valuing units properly.
    cost: 48,
    sight: 2,
    counts: [1, 2],
    executeChance: 0.3,
    artScale: 1.1,
    silhouette: 'robed',
    body: '#3d3348',
    trim: '#7f3fbf',
    blurb: 'Formerly a person. Currently a policy.',
  },
  // ------------------------------------------------------------ section 150
  //
  // The Bone-Speaker: the Horde's answer to a thing that does not stay dead.
  //
  // `UNBOUND_PLAN.md` describes it and deliberately leaves its `TechDef` to
  // the orc tree, *"same as how Warden-caste's tech lives inside Hivekin's own
  // tree"*. It gives the art, the advance and the reasoning, and **no stats at
  // all** -- so the numbers below are mine, derived rather than invented.
  //
  // Derived from the Death Knight directly above it, which the bible names as
  // its opposite: *"living, not armored-undead, marked as doing the unpopular
  // 'send them back' job rather than the 'command them' one."* Same tier, same
  // tree, same role, same magic damage. What differs is what the two are for.
  // The Death Knight executes and drains; this one trades a point of attack
  // for a point of defence, because its value is being **present** when the
  // Unbound are and surviving to be present again, not winning the exchange.
  //
  // No `executeChance`: finishing the wounded is the other one's trick, and
  // giving both to both would make this a better Death Knight than the Death
  // Knight. Priced a shade above it for the same reason the Paladin is priced
  // above a Knight -- the exorcism is the premium, and it is not on the line.
  {
    id: 'orc-shaman',
    // Sending something back is not a weapon blow.
    damageKind: 'magic',
    // **And no `magicResist`, deliberately.** The first draft copied the Death
    // Knight's 0.3 on the reasoning that magical things are hard to do magic
    // to -- which is true, and is the reason it does not apply here. The
    // bible is explicit that this one is *"living, not armored-undead"*: its
    // blow is an exorcism, but the thing swinging it is an orc with a rattle.
    // `tests/status.test.ts` caught it, and that list is a recorded decision
    // -- death knights, mages and dragons -- rather than an oversight, so the
    // right fix was the unit and not the test.
    // **Id is the art's, name is the bible's.** The drop filed this under
    // `orc-shaman` -- in the Unbound's folder, because they are its whole
    // reason for existing -- and all four sprites are processed under that
    // name. The advance is `bone-speaker`, which is what the Horde calls it.
    name: 'Bone-Speaker',
    plural: 'Bone-Speakers',
    faction: 'orc',
    role: 'caster',
    attack: 5,
    defense: 4,
    hp: 15,
    move: 2,
    cost: 54,
    sight: 2,
    counts: [1],
    artScale: 1.1,
    silhouette: 'robed',
    body: '#b8ae94',
    trim: '#6e5a3c',
    blurb:
      'Somebody has to send them back. This has never been a popular job, and ' +
      'has never stopped being a job.',
  },
  {
    id: 'dragon',
    // Breath, not bite.
    damageKind: 'magic',
    // Magical things are hard to do magic to. Improves with rank, capped well
    // short of immunity -- see resistance() in sim/combat.
    magicResist: 0.3,
    lineBreath: true,
    name: 'Dragon',
    plural: 'Dragons',
    faction: 'orc',
    role: 'flying',
    attack: 10,
    defense: 6,
    hp: 25,
    move: 4,
    // The capstone of the tree, and it should be expensive enough to feel like
    // one. At 90 it was better value than anything the Kingdom could field.
    cost: 110,
    sight: 3,
    counts: [1],
    flies: true,
    artScale: 1.34,
    silhouette: 'winged',
    body: '#8f2f2f',
    trim: '#e8a33a',
    blurb: 'The Horde has exactly one plan for the late game and this is it.',
  },

  // ----------------------------------------------------------- human side
  {
    id: 'peasant',
    name: 'Peasant',
    plural: 'Peasants',
    faction: 'human',
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1],
    settler: true,
    works: true,
    artScale: 0.88,
    silhouette: 'worker',
    body: '#b98a55',
    trim: '#5a4128',
    blurb: 'Founds cities, pays taxes, and asks surprisingly pointed questions.',
  },
  {
    id: 'footman',
    name: 'Footman',
    plural: 'Footmen',
    faction: 'human',
    role: 'melee',
    attack: 2,
    defense: 3,
    hp: 12,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1, 2, 3, 5, 10],
    artScale: 1.0,
    silhouette: 'armored',
    body: '#c9d2dc',
    trim: '#2f5fa8',
    blurb: 'Holds the line, holds the shield, holds several strong views about pay.',
  },
  {
    id: 'outrider',
    name: 'Outrider',
    plural: 'Outriders',
    faction: 'human',
    role: 'melee',
    attack: 1,
    defense: 1,
    hp: 8,
    move: 3,
    cost: 15,
    sight: 3,
    counts: [1],
    artScale: 1.04,
    silhouette: 'rider',
    body: '#a8b0bb',
    trim: '#4a7f3a',
    blurb: 'Sees the world. Writes it down. Is very pleased about both.',
  },
  {
    id: 'archer',
    firstStrikes: 1,
    name: 'Archer',
    plural: 'Archers',
    faction: 'human',
    role: 'ranged',
    attack: 4,
    defense: 2,
    hp: 10,
    move: 1,
    cost: 25,
    sight: 2,
    counts: [1, 2, 3],
    artScale: 0.94,
    silhouette: 'thrower',
    body: '#5f7f4a',
    trim: '#c9b06a',
    blurb: 'Keeps the arrow. This is considered the decisive military insight of the age.',
  },
  {
    id: 'knight',
    name: 'Knight',
    plural: 'Knights',
    faction: 'human',
    role: 'melee',
    attack: 5,
    defense: 3,
    // Sixteen rather than fourteen. The Kingdom had nothing in the middle of
    // its roster worth building next to the Horde's ogres.
    hp: 16,
    move: 2,
    cost: 40,
    sight: 2,
    counts: [1, 2, 3],
    artScale: 1.16,
    silhouette: 'rider',
    body: '#d8dde4',
    trim: '#2f5fa8',
    blurb: 'Expensive, mounted, and deeply committed to being seen being mounted.',
  },
  {
    id: 'goblincatapult',
    range: 2,
    // Five goblins in the hopper, matching the ballista's magazine. Three was
    // picked out of the air and quietly made this the weaker piece -- 1.81
    // against the ballista's 2.04, which under weighted choice put it fifth on
    // the Horde's list where the ballista sits near the top of the Kingdom's.
    // Reloading is a matter of finding five more goblins, which the Horde has
    // never once found difficult.
    ammo: 5,
    reloadsBy: 'sacrifice',
    // Not `catapult`: that id already belongs to the Broken Catapult, which is
    // a building, and two things answering to one name breaks the Orcpedia.
    name: 'Goblin Catapult',
    plural: 'Goblin Catapults',
    faction: 'orc',
    role: 'siege',
    attack: 7,
    defense: 1,
    hp: 12,
    move: 1,
    cost: 40,
    sight: 1,
    counts: [1],
    siegeBonus: 2,
    artScale: 1.08,
    silhouette: 'engine',
    body: '#6f7a3a',
    trim: '#3f3128',
    blurb: 'The goblins have been told it is a promotion.',
  },
  {
    id: 'ballista',
    range: 2,
    // Five bolts, then somebody has to fetch more.
    //
    // Chosen by measurement rather than by feel, and the measurement is worth
    // knowing about: at three the AI built half a ballista a game, at five it
    // builds five, and at eight it builds ninety-three. The value only moves
    // 17% across that range. See DESIGN_QUEUE section 40.
    ammo: 5,
    reloadsBy: 'labour',
    name: 'Ballista',
    plural: 'Ballistae',
    faction: 'human',
    role: 'siege',
    attack: 8,
    defense: 1,
    hp: 12,
    move: 1,
    cost: 45,
    sight: 1,
    counts: [1],
    siegeBonus: 2,
    artScale: 1.08,
    silhouette: 'engine',
    body: '#8a6a45',
    trim: '#3f3128',
    blurb: 'Turns a wall into a former wall.',
  },
  {
    id: 'mage',
    // The whole point of a mage.
    damageKind: 'magic',
    // Magical things are hard to do magic to. Improves with rank, capped well
    // short of immunity -- see resistance() in sim/combat.
    magicResist: 0.3,
    range: 2,
    name: 'Mage',
    plural: 'Mages',
    faction: 'human',
    role: 'caster',
    attack: 6,
    defense: 2,
    hp: 12,
    move: 1,
    // Was 55, which made it the worst buy on either roster despite being the
    // Kingdom's only answer to a dragon.
    cost: 45,
    sight: 3,
    counts: [1, 2],
    artScale: 0.98,
    silhouette: 'robed',
    body: '#4b57a8',
    trim: '#e0d18a',
    blurb: 'Has read every book in the Kingdom and will tell you about all of them.',
  },
  {
    id: 'paladin',
    healFraction: 0.5,
    name: 'Paladin',
    plural: 'Paladins',
    faction: 'human',
    role: 'melee',
    attack: 8,
    defense: 6,
    hp: 18,
    move: 2,
    cost: 70,
    sight: 2,
    counts: [1, 2],
    artScale: 1.22,
    silhouette: 'rider',
    body: '#e8d9a0',
    trim: '#c9a33a',
    blurb: 'Morally certain, heavily armoured, and correct about roughly half of it.',
  },

  // ----------------------------------------------------------------- ships
  // Four of them, a carrier and a fighter a side. They only go on water, and a
  // carrier's passengers ride inside it off the map, since one unit to a tile
  // holds at sea as everywhere else.
  {
    id: 'raft',
    name: 'A Raft (Mostly)',
    plural: 'Rafts (Mostly)',
    faction: 'orc',
    role: 'naval',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 3,
    cost: 35,
    sight: 2,
    counts: [1],
    sails: true,
    carries: 3,
    artScale: 1.3,
    silhouette: 'ship',
    body: '#6b5436',
    trim: '#7e9b46',
    blurb:
      'Logs, rope, and a firm belief that orcs float. Carries three units at a ' +
      'time, and most of the time it carries them all the way.',
  },
  {
    id: 'warboat',
    // Section 223: the blurb below has promised this since section 114 and
    // nothing in the code delivered it. A warship now strikes from exactly
    // two tiles -- which is what shelling a shore is -- carries a magazine so
    // that a coast cannot be ground down for nothing, and does not have to
    // argue with a seawall.
    range: 2,
    ammo: 5,
    breaksWalls: true,
    name: 'The Big Angry Boat',
    plural: 'Big Angry Boats',
    faction: 'orc',
    role: 'naval',
    attack: 5,
    defense: 2,
    hp: 12,
    move: 3,
    cost: 60,
    sight: 2,
    counts: [1],
    sails: true,
    artScale: 1.4,
    silhouette: 'ship',
    body: '#4a3a26',
    trim: '#b33a2a',
    blurb:
      'A raft with a ram, a drum and a crew who were told there would be ' +
      'boarding. Sinks ships. Throws things at the shore.',
  },
  {
    id: 'barge',
    name: 'The Committee Barge',
    plural: 'Committee Barges',
    faction: 'human',
    role: 'naval',
    attack: 0,
    defense: 2,
    hp: 10,
    move: 3,
    cost: 40,
    sight: 2,
    counts: [1],
    sails: true,
    carries: 3,
    artScale: 1.3,
    silhouette: 'ship',
    body: '#8a6a44',
    trim: '#3a64b0',
    blurb:
      'Seats three units, in order of precedence. The minutes of every crossing ' +
      'are kept, and read aloud on arrival.',
  },
  {
    id: 'frigate',
    // Section 223: it shells the shore.
    range: 2,
    ammo: 5,
    breaksWalls: true,
    name: 'The Strongly Worded Frigate',
    plural: 'Strongly Worded Frigates',
    faction: 'human',
    role: 'naval',
    attack: 4,
    defense: 3,
    hp: 12,
    move: 3,
    cost: 60,
    sight: 2,
    counts: [1],
    sails: true,
    artScale: 1.4,
    silhouette: 'ship',
    body: '#d8d0b8',
    trim: '#3a64b0',
    blurb:
      'Cannon, a chaplain, and a letter of complaint for every port. Sinks ' +
      'ships, and shells the shore while the letter is being drafted.',
  },
  //
  // Every one of them has `counts: [1]`, and that absence is the whole point.
  // The Horde's identity is a counting ladder and the Kingdom's is a committee
  // that approves one; the Hivekin field numbers by growing Fodder cheaply and
  // have no headcount tech at all. Nothing here should ever acquire a `counts`
  // array without that being a deliberate change of what they are.
  {
    id: 'grub',
    name: 'Grub',
    plural: 'Grubs',
    faction: 'hivekin',
    role: 'worker',
    settler: true,
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1],
    artScale: 0.68,
    silhouette: 'worker',
    body: '#d9cfa8',
    trim: '#8a7340',
    blurb: 'Founds a Hive. It was going to be founded somewhere. This is where it stopped.',
  },
  {
    id: 'worker',
    name: 'Worker',
    plural: 'Workers',
    faction: 'hivekin',
    works: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 15,
    sight: 1,
    // No ladder, and this is the one place the joke would be a straight loss. A
    // group is N times the attack, N times the defence and N times the price --
    // but its *actions* do not scale, because nothing scales them: `makeVariant`
    // multiplies cost and leaves `move` alone, and terraforming never reads the
    // count at all. Two Workers at fifteen each dig two tiles and can be in two
    // places; Two Workers as one unit costs thirty and digs one.
    //
    // Taken out on that argument alone. It is **not** what cost the Hive
    // anything measurable: 144 games with the rung and without came back
    // identical in all eleven columns, which can only mean the AI never built
    // one. The reason to keep it out is the player who will be able to pick the
    // Hivekin one day, and whose unit card would show doubled attack and
    // defence while saying nothing about digging.
    counts: [1],
    artScale: 0.76,
    silhouette: 'worker',
    body: '#c4b183',
    trim: '#6f5a33',
    blurb: 'Digs, drains and improves the ground. Has not been told why, and has not asked.',
  },
  {
    // Expendable, which today feeds nothing: the Hivekin's artillery is loaded
    // by labour, not by sacrifice. Jeremy's call, and kept as asked -- it costs
    // nothing, says something true about them, and is already correct if a
    // caste that eats its loader is ever grown.
    id: 'fodder',
    expendable: true,
    name: 'Fodder-caste',
    plural: 'Fodder-caste',
    faction: 'hivekin',
    role: 'melee',
    attack: 1,
    defense: 1,
    hp: 10,
    // One, where the Goblin has two. The Hivekin have no scout of any kind, and
    // a cheap unit that is also the fastest would quietly become one.
    move: 1,
    cost: 10,
    sight: 1,
    // The Goblin's ladder exactly, because this *is* the Goblin: 1/1/10 at ten
    // shields, down to the last number. Nothing here needed calibrating, only
    // unlocking -- see the two advances in `techs.ts` that do it.
    counts: [1, 2, 3, 5],
    artScale: 0.7,
    silhouette: 'small',
    body: '#b9a878',
    trim: '#7d5f2e',
    blurb: 'A shape existed for this. It has been made, in quantity.',
  },
  {
    id: 'soldier',
    name: 'Soldier-caste',
    plural: 'Soldier-caste',
    faction: 'hivekin',
    role: 'melee',
    attack: 3,
    defense: 2,
    hp: 12,
    move: 1,
    cost: 20,
    sight: 1,
    // Three rungs of the Orc's seven, because this is the Orc -- 3/2/12 at
    // twenty -- and the Horde needs six advances to climb the rest. The Hive
    // researches twelve advances in a whole game and cannot buy a ladder.
    counts: [1, 2, 3],
    artScale: 0.85,
    silhouette: 'armored',
    body: '#a8976a',
    trim: '#5d4a22',
    blurb: 'The last shape held. A better one was owed regardless.',
  },
  {
    id: 'elite',
    name: 'Elite-caste',
    plural: 'Elite-caste',
    faction: 'hivekin',
    role: 'melee',
    attack: 5,
    defense: 4,
    hp: 16,
    // The Knight's tier without the Knight's horse, which is what the extra
    // point of defence is paying for.
    move: 1,
    cost: 40,
    sight: 2,
    counts: [1, 2],
    artScale: 0.95,
    silhouette: 'armored',
    body: '#9d8a5c',
    trim: '#c9a23f',
    blurb: 'Better shapes remain possible. This one will do for now.',
  },
  {
    // `firstStrikes`, as the Archer and the Axethrower have, which also makes it
    // the only thing that can reload a Bloat-caste -- see section 125 slice 0.
    id: 'spitter',
    name: 'Spitter-caste',
    plural: 'Spitter-caste',
    faction: 'hivekin',
    role: 'ranged',
    firstStrikes: 1,
    attack: 4,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 25,
    sight: 2,
    counts: [1, 2],
    artScale: 0.8,
    silhouette: 'thrower',
    body: '#a9b06a',
    trim: '#6c7a2c',
    blurb: 'Distance was the only thing missing. It no longer is.',
  },
  {
    id: 'burrower',
    name: 'Burrower-caste',
    plural: 'Burrower-caste',
    faction: 'hivekin',
    role: 'melee',
    attack: 3,
    defense: 2,
    hp: 12,
    move: 2,
    cost: 35,
    sight: 2,
    counts: [1],
    artScale: 0.82,
    silhouette: 'brute',
    body: '#8f7b52',
    trim: '#4f3d1c',
    blurb: 'The ground was already hollow. This was noticed, and then used.',
  },
  {
    id: 'broodlord',
    name: 'Broodlord-caste',
    plural: 'Broodlord-caste',
    faction: 'hivekin',
    role: 'melee',
    attack: 7,
    defense: 4,
    hp: 18,
    move: 1,
    cost: 58,
    sight: 1,
    counts: [1],
    artScale: 1.15,
    silhouette: 'brute',
    body: '#8a7444',
    trim: '#b4832a',
    blurb: 'Two arms were doing the work of four. This has been corrected.',
  },
  {
    id: 'princess',
    name: 'Princess-caste',
    plural: 'Princess-caste',
    faction: 'hivekin',
    role: 'worker',
    attack: 0,
    defense: 2,
    hp: 12,
    move: 1,
    cost: 60,
    sight: 1,
    counts: [1],
    artScale: 0.9,
    silhouette: 'robed',
    body: '#e2d8b4',
    trim: '#c6a94e',
    blurb:
      'She was always going to be needed eventually. Eventually has not ' +
      'arrived. She waits regardless.',
  },
  {
    // Section 125 holds the exorcism rule back until the Unbound exist to be
    // exorcised, so for now this is simply the best defensive caste there is.
    id: 'warden',
    name: 'Warden-caste',
    plural: 'Warden-caste',
    faction: 'hivekin',
    role: 'melee',
    attack: 4,
    defense: 7,
    hp: 18,
    move: 1,
    cost: 65,
    sight: 2,
    counts: [1],
    artScale: 1.0,
    silhouette: 'armored',
    body: '#ded5bd',
    trim: '#7f8c6a',
    blurb: 'Something was needed against what does not have a shape to begin with.',
  },
  {
    // Immobile, and the only unit in the game that is. She is not granted by any
    // advance: she is placed in the first Hive when it is founded, and grown
    // again out of a Princess if she is lost. The cost is here because the type
    // wants one, and is set high enough that a bug which offered her for sale
    // would be obvious rather than cheap.
    id: 'queen',
    name: 'The Queen',
    plural: 'Queens',
    faction: 'hivekin',
    role: 'melee',
    attack: 0,
    defense: 6,
    hp: 25,
    move: 0,
    cost: 200,
    sight: 2,
    counts: [1],
    artScale: 1.3,
    silhouette: 'brute',
    body: '#e6d49a',
    trim: '#b8862c',
    blurb:
      'Does not move, and has never been asked to. Production in her Hive is ' +
      'a thing she is doing, not a thing it is doing.',
  },
  {
    id: 'tidecaste',
    name: 'Tide-caste',
    plural: 'Tide-caste',
    faction: 'hivekin',
    role: 'naval',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 3,
    cost: 30,
    sight: 2,
    counts: [1],
    sails: true,
    carries: 3,
    artScale: 1.25,
    silhouette: 'ship',
    body: '#9a8558',
    trim: '#5d4a22',
    blurb:
      'A shape existed for crossing water. It floats, and carries three other ' +
      'shapes without complaint. The complaint was considered and removed early.',
  },
  {
    id: 'riptidecaste',
    // Section 223: it shells the shore.
    range: 2,
    ammo: 5,
    breaksWalls: true,
    name: 'Riptide-caste',
    plural: 'Riptide-caste',
    faction: 'hivekin',
    role: 'naval',
    attack: 5,
    defense: 2,
    hp: 12,
    move: 3,
    cost: 55,
    sight: 2,
    counts: [1],
    sails: true,
    artScale: 1.3,
    silhouette: 'ship',
    body: '#8d7647',
    trim: '#c08a30',
    blurb:
      'A shape that opens other shapes, even at sea. This has been demonstrated ' +
      'repeatedly, and the demonstrations have stopped needing an audience.',
  },
  {
    id: 'bloatcaste',
    name: 'Bloat-caste',
    plural: 'Bloat-caste',
    faction: 'hivekin',
    role: 'siege',
    attack: 8,
    defense: 1,
    hp: 12,
    move: 1,
    cost: 45,
    sight: 1,
    counts: [1],
    range: 2,
    siegeBonus: 2,
    ammo: 5,
    reloadsBy: 'labour',
    artScale: 1.05,
    silhouette: 'engine',
    body: '#a69156',
    trim: '#9fae4e',
    blurb:
      'Built low and wide around one enormous sac, filled with something the ' +
      'wall will not enjoy. Emptied once, from the correct distance, then ' +
      'discouraged from doing anything else for the rest of the day.',
  },
  // ------------------------------------------------------------ section 136
  //
  // The low tier of spies, one a side. They never swing -- `attack: 0` is what
  // enforces that, and this codebase already screens on it everywhere a unit is
  // sent at anything -- so "uncovered by attacking" is really "uncovered by
  // being attacked", which is a smaller rule and a better one. There is no way
  // to use a spy badly, because there is no way to use it as a soldier.
  //
  // No counting ladder on any of them. The joke is that there are more orcs
  // than anybody expected; the joke about a spy is that there is one and you do
  // not know where.
  {
    id: 'skulker',
    name: 'Skulker',
    plural: 'Skulkers',
    faction: 'orc',
    spy: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 30,
    sight: 2,
    counts: [1],
    artScale: 0.8,
    silhouette: 'small',
    body: '#6b6f4a',
    trim: '#2f3320',
    blurb:
      'Has been told to be quiet and is trying very hard. Wears whatever was left on the line.',
  },
  {
    id: 'factor',
    name: 'Factor',
    plural: 'Factors',
    faction: 'human',
    spy: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 30,
    sight: 2,
    counts: [1],
    artScale: 0.8,
    silhouette: 'robed',
    body: '#8a7352',
    trim: '#3f3626',
    blurb:
      'A commercial agent with a satchel of entirely genuine paperwork. All of it checks out.',
  },
  {
    id: 'mimic',
    name: 'Mimic-caste',
    plural: 'Mimic-caste',
    faction: 'hivekin',
    spy: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 30,
    sight: 2,
    counts: [1],
    artScale: 0.8,
    silhouette: 'worker',
    body: '#b9ae8e',
    trim: '#5e5a3c',
    blurb:
      'Grown to look like whatever it has been looking at. The likeness is close and not close enough.',
  },
  // ------------------------------------------------ section 138: the high tier
  //
  // The last rung, and the structurally different one. Everything the low tier
  // does is an answer to **what am I looking at** -- `appearsTo`, a disguise, a
  // lie that a fight breaks. These three answer **can I see it at all**, which
  // is `seenBy`, and the only thing in the game that has ever asked it is a
  // Burrower under the ground.
  //
  // Keeping the two apart is the whole design: a spy that hid *and* lied would
  // be two mechanics wearing one name, and neither would be legible. So the
  // high tier does not wear colours at all. There is nothing to see through,
  // which is why finding one is a different roll from finding a Skulker.
  //
  // Dearer, and with a tile further of sight, because searching is the job the
  // expensive agent is best at and eyeline is what a search is measured in.
  // No counting ladder, for the same reason the low tier has none.
  {
    id: 'nobody',
    name: 'Nobody',
    plural: 'Nobody',
    faction: 'orc',
    spy: true,
    hidden: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 55,
    sight: 3,
    counts: [1],
    artScale: 0.8,
    silhouette: 'small',
    body: '#4c4f3a',
    trim: '#23261a',
    blurb:
      'Nobody was there. Nobody saw anything. Nobody has been in the treasury, and the Horde ' +
      'considers the matter closed.',
  },
  {
    id: 'intelligencer',
    name: 'Intelligencer',
    plural: 'Intelligencers',
    faction: 'human',
    spy: true,
    hidden: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 55,
    sight: 3,
    counts: [1],
    artScale: 0.8,
    silhouette: 'robed',
    body: '#6d6256',
    trim: '#2b2620',
    blurb:
      'Files. Nobody has met one, nobody has approved the budget for one, and the files ' +
      'arrive regardless, which everyone has agreed to find reassuring.',
  },
  {
    id: 'hollow',
    name: 'Hollow-caste',
    plural: 'Hollow-caste',
    faction: 'hivekin',
    spy: true,
    hidden: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 55,
    sight: 3,
    counts: [1],
    artScale: 0.8,
    silhouette: 'worker',
    body: '#9a937c',
    trim: '#45412f',
    blurb:
      'The Mimic-caste is grown to look like whatever it has been looking at. This one is ' +
      'grown to look like nothing, which took considerably longer to get right.',
  },
  // ------------------------------------------------ section 142: the Wandering Folk
  //
  // `WANDERERS_PLAN.md` has the design. It gives every tier a **rough
  // equivalent** on an existing roster rather than a stat line, plus one
  // rule about pricing: *"Create costs noticeably more per tier than the
  // equivalent unit costs either established faction."*
  //
  // So the fighting numbers are the equivalent's, unchanged -- a Warband is
  // an Orc, an Outcast is a Troll -- and the **cost carries a flat quarter
  // on top**, rounded to the nearest shield. One multiplier, written down
  // here, so retuning the whole faction's half of its identity is one pass
  // rather than thirteen opinions. The other half, Recruit, is the cheaper
  // path and is not built yet.
  //
  // Two ids are prefixed `wf-`: the wilds already own `skirmisher` and
  // `brute`, and the first art run overwrote both. See section 141. The
  // **names** are the bible's -- a Brute is still called a Brute.
  //
  // Counting ladders are mine, not the bible's, which is silent on them. The
  // Hive's pattern is followed: ladders on the cheap tiers, none on the
  // signatures, because a signature is a thing you have one of.
  {
    id: 'wanderer',
    name: 'Wanderer',
    plural: 'Wanderers',
    faction: 'wandering',
    settler: true,
    works: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 25,
    sight: 1,
    counts: [1],
    artScale: 0.86,
    silhouette: 'worker',
    body: '#b08a5e',
    trim: '#5a3b22',
    blurb: 'Never had a homeland to leave in the first place, which saved a great deal of fuss.',
  },
  {
    id: 'wf-skirmisher',
    name: 'Skirmisher',
    plural: 'Skirmishers',
    faction: 'wandering',
    role: 'melee',
    attack: 1,
    defense: 1,
    hp: 10,
    move: 2,
    cost: 13,
    sight: 2,
    counts: [1, 2, 3, 5],
    artScale: 0.8,
    silhouette: 'small',
    body: '#8a9a4a',
    trim: '#4a5524',
    blurb:
      'Left the Horde once it became clear that "disposable" was a permanent job ' +
      'description there rather than a phase.',
  },
  {
    id: 'warband',
    name: 'Warband',
    plural: 'Warbands',
    faction: 'wandering',
    role: 'melee',
    attack: 3,
    defense: 2,
    hp: 12,
    move: 1,
    cost: 25,
    sight: 1,
    counts: [1, 2, 3, 5],
    artScale: 0.95,
    silhouette: 'armored',
    body: '#9a7a52',
    trim: '#4a3320',
    blurb: 'Deserted, exiled, or the paperwork simply never got filed either way.',
  },
  {
    id: 'slinger',
    name: 'Slinger',
    plural: 'Slingers',
    faction: 'wandering',
    role: 'ranged',
    // The same free opening round an Archer and an Axethrower get. See
    // section 137's note on what "ranged" actually means in this game.
    firstStrikes: 1,
    attack: 4,
    defense: 2,
    hp: 10,
    move: 1,
    cost: 32,
    sight: 2,
    counts: [1, 2, 3],
    artScale: 0.92,
    silhouette: 'thrower',
    body: '#7f9a6a',
    trim: '#3f5230',
    blurb:
      'Left once the Kingdom’s committees developed opinions about how an elf ought to ' +
      'feel about things.',
  },
  {
    id: 'outcast',
    name: 'Outcast',
    plural: 'Outcasts',
    faction: 'wandering',
    role: 'melee',
    attack: 5,
    defense: 3,
    hp: 15,
    move: 1,
    cost: 52,
    sight: 1,
    counts: [1, 2, 3],
    artScale: 1.0,
    silhouette: 'brute',
    body: '#7d8a46',
    trim: '#45331e',
    blurb: 'Exiled outright. The tier name and the story are the same word for a reason.',
  },
  {
    id: 'wf-brute',
    name: 'Brute',
    plural: 'Brutes',
    faction: 'wandering',
    role: 'melee',
    attack: 7,
    defense: 4,
    hp: 20,
    move: 1,
    cost: 78,
    sight: 1,
    counts: [1, 2],
    artScale: 1.08,
    silhouette: 'brute',
    body: '#9c7b4e',
    trim: '#4e3418',
    blurb:
      'Grown with only one head, and made to feel it every day it stayed among ogres who ' +
      'had two.',
  },
  {
    id: 'mystic',
    name: 'Mystic',
    plural: 'Mystics',
    faction: 'wandering',
    role: 'caster',
    attack: 6,
    defense: 2,
    hp: 12,
    move: 1,
    cost: 56,
    sight: 3,
    counts: [1],
    artScale: 0.92,
    silhouette: 'robed',
    body: '#6f7fa0',
    trim: '#34405c',
    blurb:
      'Abandoned proper ledger-keeping to learn a kind of magic no dwarven institution — ' +
      'and no Kingdom archmage either — would agree to teach.',
  },
  {
    id: 'champion',
    name: 'Champion',
    plural: 'Champions',
    faction: 'wandering',
    role: 'melee',
    attack: 8,
    defense: 6,
    hp: 18,
    move: 2,
    cost: 88,
    sight: 2,
    counts: [1],
    artScale: 1.0,
    silhouette: 'armored',
    body: '#b09a5e',
    trim: '#5a4420',
    blurb:
      'Belonged fully to neither side from birth, so declared an order of exactly one ' +
      'rather than wait for somebody else to decide where they fit.',
  },
  {
    id: 'bonebound',
    name: 'Bonebound',
    plural: 'Bonebound',
    faction: 'wandering',
    role: 'melee',
    attack: 6,
    defense: 3,
    hp: 15,
    move: 2,
    cost: 60,
    sight: 2,
    counts: [1],
    artScale: 1.0,
    silhouette: 'brute',
    body: '#7a8a72',
    trim: '#3a4436',
    blurb:
      'Regenerates fast enough that whatever it is bound to has never quite finished ' +
      'leaving.',
  },
  {
    id: 'drake',
    name: 'Drake',
    plural: 'Drakes',
    faction: 'wandering',
    role: 'flying',
    flies: true,
    attack: 10,
    defense: 6,
    hp: 25,
    move: 4,
    cost: 138,
    sight: 3,
    counts: [1],
    artScale: 1.2,
    silhouette: 'winged',
    body: '#8a6a3e',
    trim: '#46301a',
    blurb:
      'Not a defector at all, and the one entry on this roster with no "why they left" ' +
      'story: nobody asked it to leave anywhere. It was simply caught.',
  },
  // ------------------------------------------------------------ section 152
  //
  // The Unbound. Orcs answer "how many", humans "how organised", Hivekin
  // "what grows next", the Wandering Folk "whoever's left standing" -- and
  // these answer **"it did not take"**.
  //
  // `UNBOUND_PLAN.md` has the design. Stats are **the named equivalent's,
  // unchanged**, which is the rule sections 125 and 142 both set: a faction
  // written later must not be quietly stronger for it, and the bible gives a
  // "rough equivalent" column precisely so nobody has to invent a line. Where
  // a unit has no equivalent -- the Naiad -- that is said out loud rather than
  // guessed at.
  //
  // What they pay for dispersal is **not** a stat premium the way the
  // Wandering Folk pay for Recruit. It is `sim/dispersal.ts`: reform needs a
  // building standing somewhere, and with neither on the map a spirit is gone
  // for good. The faction's cost is infrastructure, not arithmetic.
  {
    id: 'effigy',
    name: 'Effigy',
    plural: 'Effigies',
    faction: 'unbound',
    role: 'worker',
    // Peon's line. **And the one that is only an object**: the bible makes it
    // the designed exception -- *"purely physical, a bound idol, not a proper
    // spirit. No dispersal, no reform, no exorcism requirement at all."* The
    // "checkable, not broken" promise lives in the power curve rather than in
    // a special case in combat, so the cheapest thing they field is the one
    // thing anybody can simply kill.
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1],
    works: true,
    artScale: 0.9,
    silhouette: 'worker',
    body: '#8d8477',
    trim: '#4b453c',
    blurb:
      'A shape somebody made on purpose and nobody got round to finishing. It ' +
      'does as it is told and stops when it is broken, which is unusual here.',
  },
  {
    id: 'domovoi',
    name: 'Domovoi',
    plural: 'Domovoi',
    faction: 'unbound',
    role: 'worker',
    // Grub's line, and the founder.
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1],
    settler: true,
    works: true,
    artScale: 0.9,
    silhouette: 'worker',
    body: '#9fa6a8',
    trim: '#44504f',
    blurb:
      'A hearth spirit with no hearth yet. It will pick somewhere, settle in, ' +
      'and thereafter be extremely particular about it.',
  },
  {
    id: 'revenant',
    name: 'Revenant',
    plural: 'Revenants',
    faction: 'unbound',
    role: 'melee',
    // The Footman's line, which is the Orc's with the numbers the other way
    // round. Taken as the Kingdom's rather than the Horde's: this is a line
    // that holds rather than one that swings.
    attack: 2,
    defense: 3,
    hp: 12,
    move: 1,
    cost: 20,
    sight: 1,
    counts: [1, 2, 4],
    artScale: 1,
    silhouette: 'armored',
    body: '#a8a090',
    trim: '#54484a',
    blurb: 'Came back. Has not said why, and nobody has asked directly.',
  },
  {
    id: 'yaksha',
    name: 'Yaksha',
    plural: 'Yakshas',
    faction: 'unbound',
    role: 'melee',
    // The Troll's line. The bible offers "Ogre / Troll" and the Troll is the
    // closer read: a guardian that holds a thing, not a heavyweight that
    // breaks one. It is also what `anchor-totem` hangs off -- the one kind of
    // spirit that stays where it is put, which is where an Anchor Totem's
    // whole idea comes from. See section 151.
    attack: 5,
    defense: 3,
    hp: 15,
    move: 1,
    cost: 42,
    sight: 1,
    counts: [1, 2],
    artScale: 1.15,
    silhouette: 'brute',
    body: '#7f8d86',
    trim: '#3c4a46',
    blurb:
      'Guards something. Will tell you what, at length, if you stop. Most ' +
      'people have learned not to stop.',
  },
  {
    id: 'sylph',
    name: 'Sylph',
    plural: 'Sylphs',
    faction: 'unbound',
    role: 'melee',
    // The Outrider's line exactly: fast, blind-spot filler, barely a soldier.
    attack: 1,
    defense: 1,
    hp: 8,
    move: 3,
    cost: 15,
    sight: 3,
    counts: [1],
    artScale: 0.95,
    silhouette: 'rider',
    body: '#c6cfd6',
    trim: '#6e7f8c',
    blurb: 'Arrives before it is sent and is already somewhere else by the time it matters.',
  },
  {
    id: 'naiad',
    name: 'Naiad',
    plural: 'Naiads',
    faction: 'unbound',
    role: 'melee',
    // **The one with no equivalent.** The bible says so plainly: *"genuinely
    // new, not a reskin of anything on another roster -- meaningfully
    // stronger when adjacent to water terrain... not yet specified how much
    // stronger."*
    //
    // So this is the Revenant's line at the Troll's price, and the water
    // bonus is `WATERSIDE` in `sim/dispersal.ts` rather than baked in here --
    // a conditional bonus written into base stats is a unit that is simply
    // better, which is the opposite of conditional. Unmeasured; flagged.
    attack: 3,
    defense: 3,
    hp: 12,
    move: 1,
    cost: 38,
    sight: 2,
    counts: [1],
    artScale: 1,
    silhouette: 'armored',
    body: '#7fa8b8',
    trim: '#2f5566',
    blurb:
      'Belongs to a particular stretch of water and is only really itself ' +
      'near it. Elsewhere it is polite about the arrangement.',
  },
  {
    id: 'jinn',
    name: 'Jinn',
    plural: 'Jinn',
    faction: 'unbound',
    // Its reach is not a thrown thing.
    damageKind: 'magic',
    role: 'caster',
    // The Mage's line. The bible offers "Mage / Spitter"; the Mage is the one
    // that matches a caster rather than a thrower.
    attack: 6,
    defense: 2,
    hp: 12,
    move: 1,
    cost: 45,
    sight: 3,
    counts: [1],
    artScale: 1.05,
    silhouette: 'robed',
    body: '#6b5f7a',
    trim: '#2e2740',
    blurb:
      'Offers an arrangement. The arrangement is binding, which is the part ' +
      'people hear last.',
  },
  {
    id: 'archon',
    name: 'Archon',
    plural: 'Archons',
    faction: 'unbound',
    damageKind: 'magic',
    // Magical things are hard to do magic to, as the Death Knight and the
    // Dragon both are. This one genuinely is one.
    magicResist: 0.3,
    role: 'caster',
    // The Death Knight's slot rather than the Dragon's. The bible offers
    // "Dragon / Death Knight slot", and the Dragon's line at 110 would make
    // the one unit that **comes back from an ordinary defeat at full
    // strength** also the strongest thing on the board. Its cost is the open
    // question the bible flags -- *"high enough that the pay-to-rebuild
    // penalty actually stings"* -- and 72 is a first answer, not a measured
    // one: half as dear again as a Death Knight, for a unit that only truly
    // dies to an exorcism.
    attack: 6,
    defense: 4,
    hp: 18,
    move: 2,
    cost: 72,
    sight: 3,
    counts: [1],
    artScale: 1.2,
    silhouette: 'robed',
    body: '#d8cfa8',
    trim: '#6a5a2e',
    blurb:
      'Rules by arrangement rather than by force, and has never had to ' +
      'explain which arrangement.',
  },
  {
    id: 'ferrymansdue',
    name: "The Ferryman's Due",
    plural: "Ferryman's Dues",
    faction: 'unbound',
    role: 'naval',
    // The bible's own table: 0/1/10/3 at 35s, which is the Wandering Folk's
    // Ferry Contract exactly. Two transports priced the same is the point.
    attack: 0,
    defense: 1,
    hp: 10,
    move: 3,
    cost: 35,
    sight: 2,
    counts: [1],
    sails: true,
    carries: 3,
    artScale: 1.3,
    silhouette: 'ship',
    body: '#9aa7ad',
    trim: '#44565e',
    blurb:
      'Passage was always going to be paid for. Nobody has ever been clear ' +
      'on when, which has not slowed the crossings.',
  },
  {
    // **Not `drowned`.** That is the Kingdom's Drowned Sailor, and the
    // collision destroyed three shipped sprites in section 141 before
    // anybody noticed. The bible still said `drowned` until section 150's
    // audit caught it; the art has been `ub-drowned` since the rename.
    id: 'ub-drowned',
    // Section 223: it shells the shore.
    range: 2,
    ammo: 5,
    breaksWalls: true,
    name: 'The Undertow',
    plural: 'Undertows',
    faction: 'unbound',
    role: 'naval',
    // The bible's table: 5/2/12/3 at 55s.
    attack: 5,
    defense: 2,
    hp: 12,
    move: 3,
    cost: 55,
    sight: 2,
    counts: [1],
    sails: true,
    artScale: 1.4,
    silhouette: 'ship',
    body: '#7e8f96',
    trim: '#2f4249',
    blurb:
      'The water was already occupied before it had traffic. This is now ' +
      'relevant to ships that were not expecting company.',
  },
  {
    id: 'cairn',
    range: 2,
    // Five, as all three other engines carry. The bible gives this one no
    // magazine of its own, and picking a different number would be inventing
    // a balance decision in a unit meant to sit beside the Ballista.
    ammo: 5,
    reloadsBy: 'labour',
    name: 'The Cairn',
    plural: 'Cairns',
    faction: 'unbound',
    role: 'siege',
    // The bible's table: 8/1/12/1 at 45s, which is the Ballista's line.
    attack: 8,
    defense: 1,
    hp: 12,
    move: 1,
    cost: 45,
    sight: 1,
    counts: [1],
    siegeBonus: 2,
    artScale: 1.08,
    silhouette: 'engine',
    body: '#8f9490',
    trim: '#434a46',
    blurb:
      'Built to guard something, once. Repurposed to remove something ' +
      'instead. Neither job required much explaining to it.',
  },
  // The two spies, from `NEW_FACTION_SPIES.md`. Stats are the Hive's
  // equivalents unchanged, as the Wandering Folk's were in section 147.
  {
    id: 'borrowedface',
    name: 'Borrowed Face',
    plural: 'Borrowed Faces',
    faction: 'unbound',
    spy: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 30,
    sight: 2,
    counts: [1],
    artScale: 0.8,
    silhouette: 'worker',
    body: '#b3b0a6',
    trim: '#4f4c44',
    blurb:
      'Wearing somebody. It is not clear to anyone, including it, whose idea ' +
      'the arrangement originally was.',
  },
  {
    id: 'unreturned',
    name: 'The Unreturned',
    plural: 'The Unreturned',
    faction: 'unbound',
    spy: true,
    hidden: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 55,
    sight: 3,
    counts: [1],
    artScale: 0.8,
    silhouette: 'worker',
    body: '#8e9aa0',
    trim: '#38444a',
    blurb:
      'Went somewhere and did not come back. Is, nonetheless, here. Nobody ' +
      'has managed to hold both of those at once for long enough to object.',
  },
  // ------------------------------------------------------------ section 147
  //
  // The two spies, and **they were missing entirely** -- every other side has
  // a low tier that wears somebody else's colours and a high tier nobody can
  // see at all, and the Wandering Folk had neither, so espionage was simply
  // unavailable to them. Both sprites have been on disk since the faction
  // drop. Found by the art audit in `tests/art-manifest.test.ts`, which is
  // the first thing in this project to ask the question the other way round:
  // not "does this id have a picture" but "does this picture have an id".
  //
  // Names and reasoning are `NEW_FACTION_SPIES.md`'s. Stats are the Hive's
  // equivalents unchanged, deliberately, for the reason section 142 gave
  // about the buildings: a faction written later must not be quietly
  // stronger for it. The quarter-more premium does not apply, as with the
  // ships and the engine, because a spy cannot be Recruited either.
  {
    id: 'tagalong',
    name: 'Tag-Along',
    plural: 'Tag-Alongs',
    faction: 'wandering',
    spy: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 30,
    sight: 2,
    counts: [1],
    artScale: 0.8,
    silhouette: 'worker',
    body: '#c0a882',
    trim: '#5a4430',
    blurb:
      'Every band picks people up along the way, and nobody remembers formally admitting ' +
      'any of them. This one is no different, which is the whole of the method.',
  },
  {
    id: 'offbooks',
    name: 'Off The Books',
    plural: 'Off The Books',
    faction: 'wandering',
    spy: true,
    hidden: true,
    role: 'worker',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 1,
    cost: 55,
    sight: 3,
    counts: [1],
    artScale: 0.8,
    silhouette: 'worker',
    body: '#9d8468',
    trim: '#403224',
    blurb:
      'A faction that thinks in ledgers has exactly one person who was never entered in ' +
      'one. Nothing written down is nothing to trace back.',
  },
  // ------------------------------------------------------------ section 146
  //
  // Two naval and one siege, finishing the roster. Stats are
  // `WANDERERS_PLAN.md`'s tables unchanged -- including the costs, which are
  // the one place the faction's quarter-more premium is **not** applied,
  // because the bible prices these three itself rather than giving a "rough
  // equivalent" to mark up. A Ferry Contract at 35 is cheaper than the
  // Committee Barge at 40; a Corsair at 55 undercuts the Frigate at 60.
  //
  // That is not an oversight to correct. These are the only units this
  // faction cannot Recruit -- there is no ship or engine in `RECRUIT_AS`,
  // because renormalising a frigate into a nomad makes no sense -- so they
  // are the only ones it must always build, and the premium would be charged
  // twice if it landed here too.
  {
    id: 'ferrycontract',
    name: 'The Ferry Contract',
    plural: 'Ferry Contracts',
    faction: 'wandering',
    role: 'naval',
    attack: 0,
    defense: 1,
    hp: 10,
    move: 3,
    cost: 35,
    sight: 2,
    counts: [1],
    sails: true,
    carries: 3,
    artScale: 1.3,
    silhouette: 'ship',
    body: '#a98a5e',
    trim: '#b5683a',
    blurb:
      'Everyone aboard has signed something. Nobody remembers reading it closely. The ' +
      'crossing happens on schedule regardless, and the paperwork is filed somewhere on ' +
      'the far bank.',
  },
  {
    id: 'corsair',
    // Section 223: it shells the shore.
    range: 2,
    ammo: 5,
    breaksWalls: true,
    name: 'Corsair',
    plural: 'Corsairs',
    faction: 'wandering',
    role: 'naval',
    attack: 4,
    defense: 3,
    hp: 12,
    move: 3,
    cost: 55,
    sight: 2,
    counts: [1],
    sails: true,
    artScale: 1.4,
    silhouette: 'ship',
    body: '#8f6a4a',
    trim: '#b5683a',
    blurb:
      'Passage was offered. The alternative was also offered, clearly and up front. Most ' +
      'parties, on reflection, choose passage.',
  },
  {
    id: 'collector',
    range: 2,
    // Five, as both the other engines carry. The bible gives this one no
    // magazine of its own, and picking a different number would be inventing
    // a balance decision in a unit meant to sit beside the Ballista.
    ammo: 5,
    reloadsBy: 'labour',
    name: 'Debt Collector',
    plural: 'Debt Collectors',
    faction: 'wandering',
    role: 'siege',
    attack: 7,
    defense: 1,
    hp: 12,
    move: 1,
    cost: 40,
    sight: 1,
    counts: [1],
    siegeBonus: 2,
    artScale: 1.08,
    silhouette: 'engine',
    body: '#8a6a44',
    trim: '#4a3526',
    blurb:
      'The debt was the wall. The debt has now been collected in full, and a receipt has ' +
      'been left where the gate used to be.',
  },
];

// ------------------------------------------------------- generated types

const NUMBER_WORDS = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];

/**
 * Switch for the Goblin Scout, so a sweep can measure the game without it. Off,
 * it is never offered to build.
 */
export const GOBLIN_SCOUT = { enabled: true };

/** Groups of this size or larger cannot agree on a direction. */
export const CROWD_THRESHOLD = 5;

export interface UnitTypeDef {
  id: UnitTypeId;
  /** Creature this variant is built from. */
  base: string;
  /** How many of them are on the tile — and on the sprite. */
  count: number;
  name: string;
  faction: FactionId;
  role: UnitRole;
  attack: number;
  defense: number;
  hp: number;
  move: number;
  cost: number;
  sight: number;
  settler: boolean;
  /** Improves the ground. Separate from founding -- see `CreatureDef.works`. */
  works: boolean;
  /** Wears a disguise and gathers. See `CreatureDef.spy`. */
  spy: boolean;
  /** Not on anybody else's map at all. See `CreatureDef.hidden`. */
  hidden: boolean;
  flies: boolean;
  /** Water only. See CreatureDef.sails. */
  sails: boolean;
  /** Shallow water and land both. See CreatureDef.wades. */
  wades: boolean;
  /** A city's walls do nothing against it. See CreatureDef.ignoresWalls. */
  ignoresWalls: boolean;
  /** Health taken off whoever strikes it in hand-to-hand. See CreatureDef.reflects. */
  reflects: number;
  /** Land units it can carry; 0 for everything that is not a carrier. */
  carries: number;
  firstStrikes: number;
  expendable: boolean;
  ammo: number;
  reloadsBy: 'labour' | 'sacrifice';
  siegeBonus: number;
  /** Walls that can be knocked down are no help against it. See CreatureDef. */
  breaksWalls: boolean;
  /**
   * True when the group is big enough to lose a movement point to internal
   * disagreement, until the owner researches their coordination advance.
   */
  crowded: boolean;
  regenMultiplier: number;
  /** Fraction of a neighbour's health lost when this dies defending; 0 for most. */
  explodes: number;
  /** What its blows are made of. */
  damageKind: DamageKind;
  /** Share of magical damage it shrugs off before rank; 0 for everything today. */
  magicResist: number;
  demolishes: boolean;
  executeChance: number;
  /** Tiles this unit can strike across. 1 means adjacent only. */
  range: number;
  /** Throws its weapon when it strikes at range, and is the worse for it. */
  throwsWeapon: boolean;
  /** Attacks carry into the tile beyond the target. */
  lineBreath: boolean;
  /**
   * Health a target is restored to, as a fraction of its maximum. Scales with
   * the group, so Two Paladins heal outright where one leaves the job half
   * done, and is capped at full health.
   */
  healsTo: number;
  /** Drawn size relative to an Orc. See CreatureDef.artScale. */
  artScale: number;
  silhouette: SilhouetteId;
  body: string;
  trim: string;
  blurb: string;
}

export function unitTypeId(baseId: string, count: number): UnitTypeId {
  return count === 1 ? baseId : `${baseId}_x${count}`;
}

export function countName(creature: CreatureDef, count: number): string {
  if (count === 1) return creature.name;
  const word = NUMBER_WORDS[count] ?? String(count);
  return `${word} ${creature.plural}`;
}

function makeVariant(c: CreatureDef, count: number): UnitTypeDef {
  return {
    id: unitTypeId(c.id, count),
    base: c.id,
    count,
    name: countName(c, count),
    faction: c.faction,
    role: c.role,
    attack: c.attack * count,
    defense: c.defense * count,
    /*
     * Health does *not* scale with the count, and that is the single most
     * important number in the game.
     *
     * When it did, a rung of the ladder bought N times the damage and N times
     * the health for N times the price -- and the two multiply, so a stack was
     * effectively N-squared for a linear cost. Nothing priced linearly could
     * compete, which is why the AI never once built a dragon and why the whole
     * right-hand side of the tech tree was scenery. See DESIGN_QUEUE 31 and 32.
     *
     * Flat health is also what the design document always claimed the trade
     * was: N orcs are efficient because they hold one tile and spend one
     * movement point, and the price is that you lose all of them at once. That
     * price was never actually being charged.
     */
    hp: c.hp,
    move: c.move,
    cost: c.cost * count,
    sight: c.sight,
    settler: c.settler === true,
    works: c.works === true,
    spy: c.spy === true,
    hidden: c.hidden === true,
    flies: c.flies === true,
    sails: c.sails === true,
    wades: c.wades === true,
    ignoresWalls: c.ignoresWalls === true,
    reflects: c.reflects ?? 0,
    carries: c.carries ?? 0,
    firstStrikes: c.firstStrikes ?? 0,
    expendable: c.expendable === true,
    // Not multiplied by the count: three ballistas share the supply wagon.
    ammo: c.ammo ?? 0,
    reloadsBy: c.reloadsBy ?? 'labour',
    siegeBonus: c.siegeBonus ?? 1,
    breaksWalls: c.breaksWalls === true,
    crowded: count >= CROWD_THRESHOLD,
    regenMultiplier: c.regenMultiplier ?? 1,
    explodes: c.explodes ?? 0,
    damageKind: c.damageKind ?? 'physical',
    magicResist: c.magicResist ?? 0,
    demolishes: c.demolishes === true,
    executeChance: c.executeChance ?? 0,
    range: c.range ?? 1,
    throwsWeapon: c.throwsWeapon === true,
    lineBreath: c.lineBreath === true,
    // Still scaled by the count, unlike health. This is a share of the
    // *patient's* health bar rather than the healer's, and "one paladin
    // patches you up halfway, two finish the job" is a designed mechanic that
    // has nothing to do with how tough the healer is.
    healsTo: Math.min(1, (c.healFraction ?? 0) * count),
    artScale: c.artScale ?? 1,
    silhouette: c.silhouette,
    body: c.body,
    trim: c.trim,
    blurb: c.blurb,
  };
}

export const CREATURES_BY_ID: Record<string, CreatureDef> = Object.fromEntries(
  CREATURES.map((c) => [c.id, c]),
);

export const UNIT_TYPES: Record<UnitTypeId, UnitTypeDef> = (() => {
  const out: Record<UnitTypeId, UnitTypeDef> = {};
  for (const c of CREATURES) {
    for (const n of c.counts) {
      const v = makeVariant(c, n);
      out[v.id] = v;
    }
  }
  return out;
})();

export const UNIT_TYPE_IDS = Object.keys(UNIT_TYPES);

export function unitType(id: UnitTypeId): UnitTypeDef {
  const t = UNIT_TYPES[id];
  if (!t) throw new Error(`Unknown unit type: ${id}`);
  return t;
}

/**
 * How many of the creature are still on their feet.
 *
 * A count unit is one unit with N drawn on it, so damage has to mean something
 * other than "the same N, slightly tired". It means losses: Ten Orcs at half
 * health is Five Orcs, and fights like Five Orcs until it heals.
 *
 * **A singleton never degrades.** A dragon on its last legs still breathes the
 * same fire, because there is only ever one of it and it is either there or it
 * is not. That asymmetry is the point rather than a side effect -- see
 * DESIGN_QUEUE section 32.
 *
 * Rounds up, so a unit is never reduced below one while it is still alive.
 */
export function aliveCount(unit: { type: UnitTypeId; hp: number; upgrade?: string }): number {
  const type = unitType(unit.type);
  if (unit.hp <= 0) return 0;
  if (type.count <= 1) return 1;
  return Math.max(1, Math.min(type.count, Math.ceil(type.count * (unit.hp / maxHp(unit)))));
}

/**
 * The most health this unit can have. Section 155.
 *
 * **`unitType(u.type).hp` was written out in about fifteen places** and every
 * one of them meant this -- a heal ceiling, a split threshold, a drain limit,
 * the scale damage is measured against, the share of a group still standing.
 * `troll-brute` is *"+2 HP"* and could not be wired at all while that number
 * had fifteen homes, which is the shape of bug this project keeps finding:
 * a fact about the game repeated until one copy disagrees.
 *
 * Here in the model rather than beside the other upgrade rules, because
 * `headcount` and `aliveCount` need it and nothing in `model/` may reach into
 * `sim/`. `upgrades.ts` imports only types, so this costs no cycle.
 */
export function maxHp(unit: { type: UnitTypeId; upgrade?: string; raised?: number }): number {
  const base = unitType(unit.type).hp;
  // Section 155: a raised skeleton is half of what it was a copy of. Before
  // the upgrade below, because a raised copy of an upgraded creature is a
  // skeleton rather than an upgrade -- the thing that came out of the ground
  // is not still carrying the branch its owner researched.
  if (unit.raised !== undefined) return Math.max(1, Math.round(base * RAISED.scale));
  if (!UPGRADES.enabled || !unit.upgrade) return base;
  const bonus = UPGRADES_BY_ID[unit.upgrade]?.effect?.hp ?? 0;
  // Scaled by the headcount, like every other flat addition in this game:
  // two more hit points each for Three Trolls is six.
  return base + bonus * unitType(unit.type).count;
}

/**
 * Switch for measuring against a control arm, in the manner of
 * `FORTIFY_BONUS_REF`. Off means the old behaviour: full strength until dead.
 */
export const ATTRITION = { enabled: true };

/**
 * Whether this unit improves ground: digs, roads, irrigates, puts up posts.
 *
 * **A predicate rather than a fourth copy of `settler || works`.** The Hive's
 * Worker founds nothing -- a unit that founds is not one that digs -- so it is
 * `works` and not `settler`, and every rule that asked "is this a worker" by
 * asking `settler` quietly excluded it. That has now been found in play four
 * separate times: dispatch, roads, digging, and now posts and Irrigate To. Each
 * fix was correct and each was one gate short, because the gates are scattered
 * and nothing named the idea they share.
 */
export function worksGround(type: UnitTypeDef): boolean {
  return type.settler || type.works;
}

/**
 * Whether this unit is any use holding a gate.
 *
 * Diggers never were, and a **spy** is the new one: `attack: 0`, and it is
 * meant to be somewhere else entirely. Without this a side could satisfy its
 * garrison by building an agent and stand there thinking the town was held.
 */
export function holdsGround(type: UnitTypeDef): boolean {
  return !worksGround(type) && !type.spy && !type.sails;
}

/** The share of its full strength a unit still fights at, from its losses. */
export function headcount(unit: { type: UnitTypeId; hp: number; upgrade?: string }): number {
  if (!ATTRITION.enabled) return 1;
  const type = unitType(unit.type);
  if (type.count <= 1) return 1;
  return aliveCount(unit) / type.count;
}

/**
 * Shots this unit has left. Absent on the unit means it is fully loaded, so a
 * fresh piece and an old save both read correctly without a migration.
 */
export function ammoLeft(unit: { type: UnitTypeId; ammo?: number }): number {
  const max = unitType(unit.type).ammo;
  if (max <= 0) return Infinity;
  return unit.ammo ?? max;
}

/** True for a piece that carries a magazine and has not filled it. */
export function needsAmmo(unit: { type: UnitTypeId; ammo?: number }): boolean {
  const max = unitType(unit.type).ammo;
  return max > 0 && ammoLeft(unit) < max;
}
