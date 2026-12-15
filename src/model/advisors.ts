import type { BuiltEnding, FactionId } from './types';

/**
 * The six people who will tell you what to do, per side.
 *
 * Text only, in the manner of Civ2's advisors, using art the game already has.
 * `docs/advisor_bible.md` is the brief they are written from: role, appearance,
 * personality and a sample line each.
 *
 * The point of them is not advice. A player who wants to know how their empire
 * is doing has the report; an advisor is there to have an opinion about it, and
 * to be wrong in a way that is in character. The Knight-Marshal wants walls
 * whether or not walls are the answer. The Ledger-Thane would rather you spent
 * nothing at all, ever. Reading them as a panel of experts is a mistake the
 * game is happy for you to make once.
 */

/** What an advisor is nominally responsible for. Mirrored across the sides. */
export type AdvisorRole = 'military' | 'faith' | 'domestic' | 'trade' | 'diplomacy' | 'arcane';

export const ROLE_NAMES: Record<AdvisorRole, string> = {
  military: 'Military',
  faith: 'Faith',
  domestic: 'Domestic',
  trade: 'Trade',
  diplomacy: 'Diplomacy',
  arcane: 'Arcane',
};

/**
 * What to call each of them to their face.
 *
 * `ROLE_NAMES` is the *subject* -- the word for the area, used where something
 * is being filed under it. This is the **post**, and it is what belongs beside
 * a person's name: six titles that look like titles rather than six category
 * labels. A council of "Blademaster / MILITARY" reads as a database; a council
 * of "Blademaster (War Advisor)" reads as a room with people in it, and tells a
 * new player which of the six to listen to about what.
 *
 * War rather than Military, because that is the thing he advises about and the
 * word this game uses everywhere else for it.
 */
export const ROLE_TITLES: Record<AdvisorRole, string> = {
  military: 'War Advisor',
  faith: 'Faith Advisor',
  domestic: 'Domestic Advisor',
  trade: 'Trade Advisor',
  diplomacy: 'Diplomacy Advisor',
  arcane: 'Arcane Advisor',
};

/**
 * A snapshot of an empire, in the terms advisors care about.
 *
 * Gathered once and handed to all six, so nobody re-walks the city list, and
 * so two advisors looking at the same thing cannot disagree about the facts --
 * only about what should be done, which is the entire joke.
 */
export interface Situation {
  turn: number;
  faction: FactionId;
  cities: number;
  /** Cities currently rioting. */
  rioting: number;
  /** Cities at or one short of the point where they riot. */
  restless: number;
  /** Cities losing food. */
  starving: number;
  gold: number;
  goldPerTurn: number;
  beakersPerTurn: number;
  /** Twelfths, as set on the empire report. */
  rates: { coin: number; beakers: number; calm: number };
  researching: string | null;
  /** Cities of ours with nobody standing in them. */
  undefended: number;
  /** Enemy fighters we can currently see. */
  enemiesSeen: number;
  /** Ours: everything that can fight. */
  army: number;
  /** Ours: creatures that strike with magic. */
  magicUnits: number;
  /** Ours: the cheap, numerous ones. The Death Knight has views. */
  rankAndFile: number;
  /** Ours: paladins specifically, which is all the Paladin counts. */
  paladins: number;
  /** Cities with walls, and whether walls can be built at all yet. */
  walled: number;
  wallsAvailable: boolean;
  /** Cities with a barracks of some kind. */
  barracks: number;
  /** Cities with something that makes money. */
  coinBuildings: number;
  /** Cities with something that keeps people calm. */
  calmBuildings: number;
  /**
   * Whether anything that calms a city can be built at all yet, and what
   * advance would change that.
   *
   * Separate from `calmBuildings`, which counts what is standing. A player with
   * riots everywhere and no Totem may be failing to build one or unable to --
   * and those are opposite problems with opposite answers. Read from a played
   * save at turn 143 where eight cities held forty-five people, four of them
   * were rioting, half the trade was going to calm, and the advance that
   * unlocks the Horde's happiness building had simply never been taken. Nothing
   * in the game said so.
   */
  calmAvailable: boolean;
  /** The advance that would unlock one, when there is none. */
  calmNeedsAdvance: string | null;
  /**
   * Roads, as the council sees them. Section 106: the war advisor wants them for
   * the marching and the trade advisor wants them for the money, and they are
   * exactly the kind of thing section 76 said the council knows and nobody is
   * being told.
   */
  /** Whether this side can lay a road at all yet. */
  roadsKnown: boolean;
  /** Our cities with no road home to the capital. */
  unjoinedCities: number;
  /** Our cities with something to sell that no trade route reaches. */
  unlinkedGoldCities: number;
  /** Gold a turn our trade routes actually pay. */
  routeGold: number;
  /** Structures that push supply further out. */
  supplyPosts: number;
  /**
   * Section 112, as the council sees it: whether the land can be worked yet, the
   * workers with nothing to do, and the worked tiles a worker could still improve.
   * Optional so a situation written before terraforming still holds.
   */
  terraformKnown?: boolean;
  idleWorkers?: number;
  landToWork?: number;
  /**
   * Section 116, as the diplomacy advisors see it: turns the peace has left
   * (0 at war), whether our own people are ashamed of a peace we broke, and
   * whether the other side has ever broken one. Optional, as above.
   */
  peaceLeft?: number;
  ashamed?: boolean;
  theyBroke?: boolean;
  /**
   * Turns until somebody wins by holding most of the world, and who.
   *
   * Null when nobody is close. Reported here rather than shouted into the log
   * every turn: the game ended on turn 137 in a played game and the losing side
   * had never been told the clock was running, but a line repeated for ten
   * turns is one people learn to skip. An advisor says it when asked, which is
   * what advisors are for.
   */
  dominance: { turnsLeft: number; theirs: boolean } | null;
  /**
   * An ending counting down somewhere: turns until it lands, whose, and which.
   * Section 110. Everybody is told when one begins, so an advisor saying so is
   * not an advisor knowing something the fog should hide.
   *
   * Optional so a situation written before the endings existed still holds.
   */
  ending?: { turnsLeft: number; theirs: boolean; kind: BuiltEnding } | null;
  /**
   * How far this empire is along the road to its own ending, before it is built:
   * the advance can be researched, the build can be started, or the capital is
   * building it. Null before any of that, once it is standing, and when the
   * endings are switched off.
   *
   * Only two advisors a side want to hear about it. The Horde's Death Mage and
   * Death Knight are the ones who would open a door to something below; the
   * Kingdom's Court Archmage wants to know what the button does, and its Paladin
   * sees a way to end a war that nobody has to die in.
   */
  endingRoad?: 'researchable' | 'buildable' | 'building' | null;
  /**
   * The other side has begun work towards its ending, and which ending. Null once
   * anything is counting down, when `ending` says so more urgently. Section 110.
   */
  rivalEnding?: BuiltEnding | null;
  /**
   * The deadline, once it is close enough to be worth planning around.
   *
   * Null until then, so an advisor can simply ask whether it is set rather than
   * doing arithmetic about the turn limit in every line that mentions it.
   * `ahead` is the points standing as it currently stands, which is the only
   * part of it a player can still do anything about.
   */
  deadline: { turnsLeft: number; ahead: boolean; level: boolean } | null;
  /**
   * Raiders we can currently see, and whether any is at somebody's door.
   *
   * Null in a game without them, so an advisor asks whether there are raiders
   * at all rather than comparing a count to zero -- which would have every line
   * about them written for a game that never has any.
   */
  raiders: { seen: number; atTheGate: boolean } | null;
}

/** One thing an advisor might be exercised about, and what they say about it. */
export interface Concern {
  /** Whether this is what is on their mind right now. */
  when: (s: Situation) => boolean;
  say: (s: Situation) => string;
  /**
   * What this line is *about*, so somebody else can object to it.
   *
   * A tag rather than a rule between two advisors: six people who each disagree
   * with two or three others is thirty-odd relationships to write and maintain,
   * and every new advisor multiplies it. A topic is one word on the line and one
   * word on whoever objects, and it stays true when the cast changes.
   *
   * Untagged lines are simply nobody's business, which is most of them.
   */
  about?: Topic;
}

/**
 * The things this council argues about.
 *
 * Deliberately few and deliberately blunt. These are not policy areas, they are
 * the handful of subjects on which these particular people are known to be
 * tiresome.
 */
export type Topic =
  | 'magic'
  | 'walls'
  | 'war'
  | 'money'
  | 'expansion'
  | 'the-dead'
  | 'the-little-ones'
  | 'the-spiral'
  // Added for the crisis audience: when the council asks to be heard, the
  // advisors have to talk about the thing they interrupted for, and a topic is
  // how a crisis finds the lines that speak to it.
  | 'the-clock'
  | 'unrest'
  | 'hunger'
  | 'the-treasury'
  | 'raiders'
  // Section 112: the land itself, and the workers standing about beside it.
  | 'the-land'
  // Section 116: the peace, and what is owed for having broken one.
  | 'peace';

export interface AdvisorDef {
  id: string;
  name: string;
  role: AdvisorRole;
  faction: FactionId;
  /** One line on who they are, shown under the portrait. */
  blurb: string;
  /**
   * Checked in order; the first that applies is what they say. So the order
   * is the character: the Knight-Marshal checks for enemies before he checks
   * for walls, because he would always rather attack than build.
   */
  concerns: Concern[];
  /** When nothing they care about is happening. Chosen by turn, not at random,
   *  so an advisor does not change their mind while you are looking at them. */
  idle: string[];
  /**
   * What they say when somebody else raises a subject they object to.
   *
   * Keyed by topic. Having one is what makes an advisor an interruption rather
   * than a row in a list -- and not having one is fine, since somebody who
   * agrees with everybody is a perfectly good advisor and a bad argument.
   */
  retorts?: Partial<Record<Topic, string>>;
}

/**
 * Who speaks up when this line is said, and what they say.
 *
 * Never the speaker themselves, and only advisors on the same council -- the
 * two sides never meet, and an orc heckling the Kingdom's Archmage would be a
 * fog-of-war leak in the shape of a joke.
 */
export function objectionsTo(
  speaker: AdvisorDef,
  line: Concern | null,
): Array<{ advisor: AdvisorDef; says: string }> {
  if (!line?.about) return [];
  const topic = line.about;
  return advisorsFor(speaker.faction)
    .filter((a) => a.id !== speaker.id && a.retorts?.[topic])
    .map((a) => ({ advisor: a, says: a.retorts![topic]! }));
}

/**
 * The concern an advisor is currently voicing, rather than the text of it.
 *
 * `advisorLine` returns a string, which is all the panel needed until the panel
 * needed to know what the line was *about*.
 */
/**
 * Something bad enough that the council asks to be heard rather than waiting to
 * be asked.
 *
 * The advisors have always had opinions and no way to raise them: you had to
 * press A and go looking. That is fine for an opinion and useless for a crisis,
 * because the player who most needs the council is the one who does not know
 * anything is wrong.
 *
 * These are **thresholds being crossed**, not states being in. Each is raised
 * once when it starts and again only if it clears and comes back, which is why
 * `newCrises` takes what has already been raised and hands back what to
 * remember. A council that demanded an audience every turn of a long riot would
 * be trained away in three turns.
 *
 * The headline is what the player reads *before* deciding whether to listen, so
 * it says what is wrong and nothing about what to do -- the advice is the thing
 * they are choosing to hear.
 */
export interface Crisis {
  /** Stable, because it is what "already raised this one" is keyed on. */
  id: string;
  headline: string;
  /**
   * What the council has to talk about, having interrupted for it.
   *
   * Reported from play: two crises were raised and the advisors then discussed
   * farms, walls and the dead. The lines that address a crisis already existed
   * -- the Quartermaster has one about losing money -- but each advisor says
   * their *first* applicable concern, and something else was above it. So a
   * crisis names its topic, and an advisor summoned about that topic leads with
   * the line they have on it.
   */
  topic: Topic;
}

/**
 * How long is left, said the way somebody would say it.
 *
 * `turnsLeft` is `maxTurns - turn`, so on the final turn it is **zero** -- and
 * `count(0, 'turn')` is "no turns", which produced "No turns to the deadline"
 * on a turn the player could still act in. Reported from play. There is one
 * turn left when it says zero; this says so.
 */
function toGo(n: number): string {
  return n <= 0 ? 'one last turn' : count(n, 'turn');
}

/** How many turns of the current loss the treasury can still take. */
function runway(s: Situation): number {
  if (s.goldPerTurn >= 0) return Infinity;
  return s.gold / -s.goldPerTurn;
}

/**
 * Whose department a crisis is, so the right person answers for it.
 *
 * Without this the assignment ran in list order and gave the treasury to the
 * Blademaster -- who does have a line about not being paid -- while the
 * Quartermaster said the same thing anyway off his own concern list. Two voices
 * on the money and none on the clock, which is a tidier version of the bug
 * being fixed.
 *
 * The clock belongs to the domestic advisor rather than the trade one on
 * purpose: points are citizens, advances and buildings, and giving trade both
 * the money and the counting puts the same person on both fires.
 */
const TOPIC_OWNER: Partial<Record<Topic, AdvisorRole>> = {
  'the-treasury': 'trade',
  raiders: 'military',
  'the-clock': 'domestic',
  unrest: 'domestic',
  hunger: 'domestic',
  'the-spiral': 'faith',
};

/**
 * Who says what, when the council has summoned itself.
 *
 * One advisor per crisis where that is possible, **worst crisis first**. The
 * naive version -- let every advisor prefer any raised topic -- put the
 * Quartermaster on the clock and left the treasury unspoken, because he owns
 * both topics and his clock line is first in his own list. Reported from play
 * as exactly that: two crises raised, one addressed.
 *
 * So crises claim advisors, and an advisor already claimed is not asked again.
 * Where nobody is left who can speak to a crisis it stays in the list the
 * screen prints at the top, which is why that list exists.
 */
export function councilConcerns(
  advisors: readonly AdvisorDef[],
  s: Situation,
  raised: readonly Crisis[],
): Map<string, Concern | null> {
  const said = new Map<string, Concern | null>();

  for (const crisis of raised) {
    // The department it belongs to first, then anybody else who has a line.
    const owner = TOPIC_OWNER[crisis.topic];
    const order = owner
      ? [...advisors].sort((a, b) => Number(b.role === owner) - Number(a.role === owner))
      : advisors;
    for (const a of order) {
      if (said.has(a.id)) continue;
      const line = a.concerns.find((c) => c.about === crisis.topic && c.when(s));
      if (line) {
        said.set(a.id, line);
        break;
      }
    }
  }
  // Everybody not speaking to a fire says whatever is on their mind, which is
  // how five of six still sound like themselves.
  for (const a of advisors) {
    if (!said.has(a.id)) said.set(a.id, advisorConcern(a, s));
  }
  return said;
}

/**
 * Everything currently wrong enough to interrupt for, worst first.
 *
 * Ordered, because the headline list is read top down and the first line is the
 * one that decides whether anybody clicks.
 */
export function crises(s: Situation): Crisis[] {
  const out: Crisis[] = [];

  if (s.dominance?.theirs) {
    out.push({
      id: 'dominance-theirs',
      topic: 'the-clock',
      headline: `They hold most of the known world. ${count(s.dominance.turnsLeft, 'turn')} and it is over.`,
    });
  }
  if (s.ending?.theirs) {
    out.push({
      id: `${s.ending.kind}-theirs`,
      topic: 'the-clock',
      headline:
        s.ending.kind === 'portal'
          ? `Something is coming through their Portal. ${count(s.ending.turnsLeft, 'turn')} to take the city.`
          : `They have a grey object with a button on it. ${count(s.ending.turnsLeft, 'turn')} to take the city before somebody presses it.`,
    });
  }
  // The spiral of section 77: rioting with nothing that can be built to stop it.
  // Worse than ordinary unrest, because waiting does not fix it.
  if (s.rioting > 0 && !s.calmAvailable && s.calmNeedsAdvance) {
    out.push({
      id: 'calm-spiral',
      topic: 'the-spiral',
      headline:
        `${sentence(count(s.rioting, 'city'))} rioting and nothing we can build will stop it. ` +
        `We have never researched ${s.calmNeedsAdvance}.`,
    });
  } else if (s.rioting >= 2) {
    out.push({ id: 'riots', topic: 'unrest', headline: `${sentence(count(s.rioting, 'city'))} rioting.` });
  }
  if (runway(s) < 5) {
    out.push({
      id: 'bankrupt',
      topic: 'the-treasury',
      headline: `The treasury runs dry in ${count(Math.max(0, Math.floor(runway(s))), 'turn')}.`,
    });
  }
  if (s.raiders?.atTheGate) {
    out.push({
      id: 'raiders',
      topic: 'raiders',
      headline:
        `${sentence(count(s.raiders.seen, 'raider'))} in sight, and at least one of them is ` +
        `standing next to something of ours.`,
    });
  }
  if (s.deadline && !s.deadline.ahead && s.deadline.turnsLeft <= 10) {
    out.push({
      id: 'deadline-behind',
      topic: 'the-clock',
      headline: `${sentence(toGo(s.deadline.turnsLeft))} to the deadline, and we are behind on points.`,
    });
  }
  if (s.starving >= 2) {
    out.push({ id: 'starving', topic: 'hunger', headline: `${sentence(count(s.starving, 'city'))} losing people to hunger.` });
  }
  return out;
}

/**
 * What is newly wrong, and what to remember having said.
 *
 * `warned` comes back as exactly what is wrong *now*, so a crisis that clears
 * is forgotten and can raise again later. That is the whole difference between
 * a threshold and a state.
 */
export function newCrises(
  s: Situation,
  alreadyWarned: readonly string[] = [],
): { raise: Crisis[]; warned: string[] } {
  const now = crises(s);
  return {
    raise: now.filter((c) => !alreadyWarned.includes(c.id)),
    warned: now.map((c) => c.id),
  };
}

export function advisorConcern(
  a: AdvisorDef,
  s: Situation,
  /**
   * Topics the council has been summoned about.
   *
   * An advisor with something to say on one of these says *that*, even if
   * something they care about more is also true. Ordering is the character --
   * the Knight-Marshal checks for enemies before walls -- and being asked
   * directly about the fire is the one time character gives way.
   *
   * Falls through to their own first concern when they have nothing on any of
   * it, which is how five of six still sound like themselves.
   */
  prefer: readonly Topic[] = [],
): Concern | null {
  if (prefer.length > 0) {
    const onTopic = a.concerns.find((c) => c.about && prefer.includes(c.about) && c.when(s));
    if (onTopic) return onTopic;
  }
  return a.concerns.find((c) => c.when(s)) ?? null;
}

const NUMBER_WORDS = [
  'no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen', 'twenty',
];

/**
 * Numbers up to twenty in words, and in figures after that.
 *
 * These are people talking, and people say "three cities". A digit in the
 * middle of a spoken line reads as a readout rather than a sentence, which is
 * the difference between an advisor and a status bar. Zero is "no" rather than
 * "nought", because "no cities rioting" is what somebody would actually say.
 */
/**
 * Has nobody touched the trade split?
 *
 * Perfectly even is what the game ships and what a player who never opens the
 * empire report keeps. Measured, that costs about seven games in a hundred and
 * eight, a quarter of a side's population and a fifth of its army -- see
 * DESIGN_QUEUE section 64. The AI was taught to manage its own split in section
 * 47 and the human was told nothing, so the game shipped a default its opponent
 * automatically improves on.
 *
 * Tested by equality rather than against the literal four, so a deliberate even
 * split reads the same as an untouched one. Somebody who has chosen an even
 * split has heard the advice and can stop listening to it; somebody who has not
 * is exactly who this is for, and the two are indistinguishable from here.
 *
 * Not before `SETTLED_BY`, because an opening where nothing has been built yet
 * is not a state anybody has failed to manage.
 */
const SETTLED_BY = 12;

export function ratesUntouched(s: Situation): boolean {
  return (
    s.turn >= SETTLED_BY &&
    s.rates.coin === s.rates.beakers &&
    s.rates.beakers === s.rates.calm
  );
}

export function spell(n: number): string {
  return n >= 0 && n <= 20 ? NUMBER_WORDS[n] : String(n);
}

/**
 * "one city", "three cities". Nobody with a written voice says "1 cities", and
 * an advisor who does stops sounding like a person immediately.
 */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${spell(n)} ${n === 1 ? one : many}`;
}

// ------------------------------------------------------------ the Kingdom

const KINGDOM: AdvisorDef[] = [
  {
    id: 'knight-marshal',
    name: 'Knight-Marshal',
    role: 'military',
    faction: 'human',
    blurb: 'Dented breastplate, never repaired, out of pride.',
    concerns: [
      {
        // Section 110: the other side's ending counting down is a place to march on.
        when: (s) => (s.ending ?? null) !== null && s.ending!.theirs,
        about: 'the-clock',
        say: (s) => {
          const left = sentence(count(s.ending!.turnsLeft, 'turn'));
          return s.ending!.kind === 'portal'
            ? `There is a Portal open in one of their cities. ${left} to take the city. March, or explain ` +
                `to whatever comes out of it why we did not.`
            : `They have built something in one of their cities that nobody will explain. ${left} to take ` +
                `the city. I do not need to know what it does to take it off them.`;
        },
      },
      {
        about: 'raiders',
        when: (s) => s.raiders !== null && s.raiders.seen > 0,
        say: (s) =>
          `${sentence(count(s.raiders!.seen, 'raider'))} in the open, flying no colours and ` +
          `owed no courtesy. I have wanted a war nobody could object to for some time.`,
      },
      {
        about: 'war',
        when: (s) => s.enemiesSeen > 0,
        say: (s) =>
          `Orcs. ${sentence(spell(s.enemiesSeen))} of them, in the open, unpunished. Every hour we do not ` +
          `ride out is an hour they will tell their children about.`,
      },
      {
        when: (s) => s.undefended > 0,
        say: (s) =>
          `${count(s.undefended, 'city', 'cities')} standing with the gate open and nobody behind it. ` +
          `I do not ask for much. I ask for a man with a spear. One man. One spear.`,
      },
      {
        about: 'walls',
        when: (s) => s.wallsAvailable && s.walled < s.cities,
        say: (s) =>
          `${count(s.cities - s.walled, 'city', 'cities')} without walls. Stone does not sleep, sire. ` +
          `Stone does not desert. Stone asks for no wages.`,
      },
      {
        when: (s) => !s.wallsAvailable,
        say: () =>
          `Our scholars have not yet worked out how to stack one stone upon another for ` +
          `defensive purposes. I am assured this is difficult.`,
      },
      {
        when: (s) => s.barracks < Math.max(1, Math.floor(s.cities / 2)),
        say: () =>
          `Our soldiers are being trained by their own enthusiasm. It shows. A barracks, ` +
          `sire, before enthusiasm gets them all killed.`,
      },
      {
        when: (s) => s.supplyPosts === 0 && s.cities > 2,
        say: () =>
          `An army marches on its stomach and ours is marching on optimism. Forward posts. ` +
          `Now, ideally before the marching.`,
      },
      {
        // Section 106: roads are a military matter before they are a treasurer's.
        // A third of a move a step means reinforcements that arrive during the
        // battle rather than after it.
        about: 'war',
        when: (s) => s.roadsKnown && s.unjoinedCities >= 2,
        say: (s) =>
          `${sentence(count(s.unjoinedCities, 'town', 'towns'))} with no road home. A column on a ` +
          `road covers three times the ground, sire, and the enemy has never once waited at the ` +
          `border while we waded through a field.`,
      },
      {
        // Soldiers are paid. A treasury that runs dry is a military problem
        // before it is anybody else's, which is a thing he will explain.
        about: 'the-treasury',
        when: (s) => s.goldPerTurn < 0 && s.gold < 60,
        say: (s) =>
          `${sentence(count(s.gold, 'coin'))} in the vault and falling. I am not a treasurer, ` +
          `but I know what an unpaid garrison does, and it is not garrison.`,
      },
      {
        // Section 110: they have begun work towards an ending. Said only when there is
        // nothing more pressing, since it can stay true for a long time.
        when: (s) => (s.rivalEnding ?? null) !== null,
        say: (s) =>
          s.rivalEnding === 'portal'
            ? `The Horde has begun work towards a Portal. It will stand in one of their cities. I would ` +
              `rather we stood there first.`
            : `They have begun work towards something they will not explain. It will stand in ` +
              `one of their cities. I do not need an explanation to take a city.`,
      },
    ],
    idle: [
      'Our footmen stand idle while orcs sharpen their axes on our fenceposts. Idle. Steel rusts from disuse faster than from blood.',
      'The men ask what we are waiting for. I tell them strategy. I would like, one day, to be telling the truth.',
      'A quiet season. I do not trust it, and neither should you.',
    ],
  },
  {
    id: 'paladin',
    name: 'Paladin',
    role: 'faith',
    faction: 'human',
    blurb: 'Radiant, humourless, standing suspiciously straight.',
    concerns: [
      {
        // Section 110: our own ending counting down. Ahead of everything else.
        when: (s) => (s.ending ?? null) !== null && !s.ending!.theirs,
        about: 'the-clock',
        say: (s) => {
          const left = sentence(count(s.ending!.turnsLeft, 'turn'));
          return `${left} until the button is pressed. Hold the city. There is honour in a victory ` +
            `nobody has to die for.`;
        },
      },
      {
        about: 'magic',
        when: (s) => s.magicUnits > 0,
        say: (s) =>
          `We field ${count(s.magicUnits, 'practitioner')} of the arcane. I have said nothing about ` +
          `this. I continue to say nothing about it, at length, whenever asked.`,
      },
      {
        when: (s) => s.paladins === 0 && s.army > 6,
        say: (s) =>
          `An army of ${spell(s.army)}, and not one paladin among them. A host without virtue is ` +
          `simply a mob that has been issued equipment.`,
      },
      {
        when: (s) => s.rates.coin > s.rates.calm + 3,
        say: () =>
          `We spend on gold and call it governance. The people are not comforted by a full ` +
          `treasury. I merely mention it.`,
      },
      {
        when: (s) => s.rioting > 0,
        about: 'unrest',
        say: (s) =>
          `${count(s.rioting, 'city', 'cities')} in open disorder. This is what happens. I shall ` +
          `not say what it is what happens *because of*. I shall simply stand here.`,
      },
      {
        // Section 110: the road to our own ending, said only when nothing else is
        // worth saying -- it can stay true for fifty turns, and a councillor who
        // talks about nothing else for fifty turns is not being listened to.
        when: (s) => (s.endingRoad ?? null) !== null,
        say: (s) => {
          switch (s.endingRoad) {
            case 'researchable':
              return `There may be a way to end this war without another charge. Do Not Touch That. I ` +
                `believe it is an honourable road.`;
            case 'buildable':
              return `Build the Object. If a button can end a war, that is a better use of a button than ` +
                `most.`;
            default:
              return `The Object rises. Guard it as you would a shrine.`;
          }
        },
      },
    ],
    retorts: {
      magic: 'I withdraw my earlier silence on the subject of mages.',
    },
    idle: [
      'The orcs raise death knights from fallen heroes. We could simply... not do that. I merely mention it.',
      'A righteous realm needs no advice. I remain available, regardless, in case that changes.',
      'I have prayed on the matter. The answer was ambiguous, which I attribute to the question.',
    ],
  },
  {
    id: 'stonewarden',
    name: 'Stonewarden',
    role: 'domestic',
    faction: 'human',
    blurb: 'Dwarf engineer. Checks a spirit-level while you talk.',
    concerns: [
      {
        // The spiral, named. A riot with nothing buildable to end it is a
        // different problem from a riot with something buildable to end it,
        // and the difference is one advance the player has not taken.
        about: 'the-spiral',
        when: (s) => s.rioting > 0 && !s.calmAvailable && s.calmNeedsAdvance !== null,
        say: (s) =>
          `${count(s.rioting, 'city', 'cities')} rioting, and not one thing we may lawfully build to ` +
          `stop it. The advance is called ${s.calmNeedsAdvance}. I have written it down. Twice.`,
      },
      {
        when: (s) => s.rioting > 0,
        about: 'unrest',
        say: (s) =>
          `${count(s.rioting, 'city', 'cities')} rioting. Have you tried a sturdier roof? Works for morale, ` +
          `works for mine collapses. Same principle, mostly.`,
      },
      {
        when: (s) => s.starving > 0,
        about: 'hunger',
        say: (s) =>
          `${count(s.starving, 'city', 'cities')} eating less than it grows. You cannot encourage a ` +
          `granary, sire. The arithmetic sits there until somebody changes it.`,
      },
      {
        // Section 112, after the fires and the famine: an engineer looking at unworked ground and idle hands.
        about: 'the-land',
        when: (s) => !!s.terraformKnown && (s.idleWorkers ?? 0) > 0 && (s.landToWork ?? 0) > 0,
        say: (s) =>
          `${sentence(count(s.idleWorkers ?? 0, 'peasant', 'peasants'))} idle, and ` +
          `${count(s.landToWork ?? 0, 'worked field')} that would take a furrow or a mine. I have ` +
          `drawn up a schedule. Set them to auto work and they will even follow it.`,
      },
      {
        when: (s) => s.restless > 0 && s.calmBuildings < s.cities,
        say: (s) =>
          `${count(s.restless, 'city', 'cities')} a bad week from trouble, and ${spell(s.cities - s.calmBuildings)} ` +
          `with nothing built to hold them steady. Build the thing. Then we shall see.`,
      },
      {
        when: (s) => s.rates.calm === 0 && s.cities > 2,
        say: () =>
          `Not a copper going to keeping folk content. You can hold a wall up with nothing, ` +
          `too, right up until you cannot.`,
      },
      {
        about: 'the-clock',
        when: (s) => s.deadline !== null,
        say: (s) =>
          `${sentence(toGo(s.deadline!.turnsLeft))} before the reckoning, and reckonings count ` +
          `people and roofs. Both of those take longer than you have. Start anyway.`,
      },
    ],
    retorts: {
      magic: 'Stone does not need feeding, does not sulk, and has never once set a granary alight.',
      war: 'Attack, then. I shall be here. Behind the stone. When it goes badly.',
    },
    idle: [
      'Your peasants are unhappy. Have you tried a sturdier roof? Works for morale, works for mine collapses.',
      'Everything is standing. I have checked twice. I shall check again shortly.',
      'Good foundations, this season. Nobody ever thanks you for foundations.',
    ],
  },
  {
    id: 'ledger-thane',
    name: 'Ledger-Thane',
    role: 'trade',
    faction: 'human',
    blurb: 'Gold-threaded beard. Abacus of carved stone beads.',
    concerns: [
      {
        // Above even the dominance clock: that one is somebody winning, this
        // one is time running out on everybody, and it cannot be reversed.
        when: (s) => s.deadline !== null,
        about: 'the-clock',
        say: (s) =>
          s.deadline!.level
            ? `${sentence(toGo(s.deadline!.turnsLeft))} until the ledger closes, and the ` +
              `two columns are the same length. I have checked. Twice.`
            : s.deadline!.ahead
              ? `${sentence(toGo(s.deadline!.turnsLeft))} until the ledger closes and we ` +
                `are the longer column. Do not do anything expensive and interesting.`
              : `${sentence(toGo(s.deadline!.turnsLeft))} until the ledger closes and we ` +
                `are the shorter column. Citizens, advances, structures. In that order. Now.`,
      },
      {
        // Before the money, because there shortly may not be a treasury.
        when: (s) => s.dominance !== null,
        about: 'the-clock',
        say: (s) =>
          s.dominance!.theirs
            ? `They hold most of the known world. ${sentence(count(s.dominance!.turnsLeft, 'turn'))} ` +
              `of that and the ledger closes. I do not have a column for this.`
            : `We hold most of the known world. ${sentence(count(s.dominance!.turnsLeft, 'turn'))} more ` +
              `and it is settled. I have already ruled the line.`,
      },
      {
        when: (s) => s.goldPerTurn < 0,
        about: 'the-treasury',
        say: (s) =>
          `We are losing ${spell(Math.abs(s.goldPerTurn))} a turn. Losing. I have written it down ` +
          `in the ledger, in a colour I do not enjoy using.`,
      },
      {
        when: ratesUntouched,
        say: () =>
          `Four parts, four parts, four parts. Somebody has divided the trade of a nation the way ` +
          `one divides a cake among children who are watching. It is on the empire report. It can ` +
          `be *changed*. I shall raise this again.`,
      },
      {
        when: (s) => s.rates.coin < 3,
        say: (s) =>
          `${sentence(spell(s.rates.coin))} parts in twelve to the treasury. I have seen shipwrecks with ` +
          `better arrangements. At least they were *trying* to keep the gold aboard.`,
      },
      {
        when: (s) => s.coinBuildings < s.cities && s.cities > 1,
        say: (s) =>
          `${count(s.cities - s.coinBuildings, 'city', 'cities')} with nowhere to put the money. An unbanked ` +
          `coin always finds a project, and the project is never one of mine.`,
      },
      {
        about: 'money',
        when: (s) => s.roadsKnown && s.unlinkedGoldCities >= 2,
        say: (s) =>
          `${sentence(count(s.unlinkedGoldCities, 'counting-house', 'counting-houses'))} with no ` +
          `road between them. Trade does not travel by hope. A road, and each pair of them pays ` +
          `every turn, forever, for one season of digging.`,
      },
      {
        when: (s) => s.gold > 400,
        say: (s) =>
          `${sentence(spell(s.gold))} in the vault. Beautiful. Do not touch it. I shall know.`,
      },
    ],
    idle: [
      'We could sell the surplus grain, or we could hoard it and watch the price triple. I know which I would choose. I know which I have chosen.',
      'The books balance. I take no pleasure in it. Pleasure is an expense.',
      'Somebody has been rounding. I will find them.',
    ],
  },
  {
    id: 'herald',
    name: 'Herald',
    role: 'diplomacy',
    faction: 'human',
    blurb: 'Elf. Patient to the point of insult.',
    concerns: [
      {
        // Section 124: whether to go and talk in the first place.
        //
        // Every peace line here was about a treaty that already existed, so an
        // advisor had opinions about *keeping* a peace and none at all about
        // making one -- and the Talks button sat there all game with nobody
        // ever mentioning it. Reported from play.
        //
        // The opinion is read off the board rather than off a preference:
        // being plainly behind is a reason to talk, and a quiet house with a
        // war going our way is a reason not to.
        //
        // Deliberately *not* keyed on an ending counting down, though that is
        // the sharpest reason of all to sue for peace. Four advisors a side own
        // the endings and the council is better for the curation: six voices on
        // one clock is the panel section 46 was built to avoid. The mages will
        // tell you about the clock; this one tells you about the score.
        about: 'peace',
        when: (s) => (s.peaceLeft ?? 0) === 0 && !!s.dominance?.theirs,
        say: () =>
          `We are behind, and behind is when a treaty is worth most: it buys turns, and turns are ` +
          `the only thing that beats somebody who is winning. I can have terms on the table within ` +
          `the hour. I have had them drafted since the spring.`,
      },
      {
        about: 'peace',
        when: (s) =>
          (s.peaceLeft ?? 0) === 0 &&
          !s.dominance?.theirs &&
          (s.ending ?? null) === null &&
          s.rioting === 0 &&
          s.enemiesSeen === 0,
        say: () =>
          `Nothing is burning and nobody is at the gate, which is the worst possible moment to ` +
          `sue for peace. One negotiates from a quiet house, not into one.`,
      },
      {
        // Section 116: four centuries of waiting, and finally a treaty to mind.
        about: 'peace',
        when: (s) => (s.peaceLeft ?? 0) > 0 && (s.peaceLeft ?? 0) <= 3,
        say: (s) =>
          `The peace lapses in ${count(s.peaceLeft ?? 0, 'turn')}. It can be renewed. It can ` +
          `also be allowed to lapse, which the orcs will take as an invitation.`,
      },
      {
        about: 'peace',
        when: (s) => !!s.ashamed,
        say: () =>
          `We gave our word and then took it back. The people have noticed. So, I assure ` +
          `you, have the orcs, who keep a very short list of such things.`,
      },
      {
        about: 'peace',
        when: (s) => !!s.theyBroke && (s.peaceLeft ?? 0) > 0,
        say: () =>
          `A treaty with a people who have broken one before. I have signed worse. I have ` +
          `rarely signed one I trusted less.`,
      },
      {
        when: (s) => s.cities < 3,
        say: (s) =>
          `${count(s.cities, 'city', 'cities')}. A modest holding. Modest holdings become great ones by ` +
          `growing, which is a thing that happens to those who permit it.`,
      },
      {
        when: (s) => s.enemiesSeen > 2,
        say: () =>
          `The orcs are about. They are always about. In four centuries they have never ` +
          `once been elsewhere. Do try not to hurry.`,
      },
      {
        when: (s) => s.starving > 0,
        about: 'hunger',
        say: () =>
          `A city that does not eat does not grow, and a realm that does not grow is simply ` +
          `a long, well-attended decline.`,
      },
    ],
    idle: [
      'The orcs demand tribute. I recall a similar demand from their ancestors, four centuries ago. We said no then, too.',
      'Nothing requires your attention. Very little ever does, in my experience.',
      'Patience. It costs nothing, which I understand is a consideration here.',
    ],
  },
  {
    id: 'archmage',
    name: 'Court Archmage',
    role: 'arcane',
    faction: 'human',
    blurb: 'Elf. Treats your spellcraft as charming tinkering.',
    concerns: [
      {
        // Section 110: our own ending counting down. Ahead of everything else.
        when: (s) => (s.ending ?? null) !== null && !s.ending!.theirs,
        about: 'the-clock',
        say: (s) => {
          const left = sentence(count(s.ending!.turnsLeft, 'turn'));
          return `${left} until somebody presses the button. I have asked to be the somebody. A committee ` +
            `is considering it.`;
        },
      },
      {
        // Section 124, and see the Death Mage's copy of this: the road line at
        // the bottom of the list is for the long haul, and "we could build it
        // now" is news that was being buried under the week's riot.
        when: (s) => s.endingRoad === 'buildable' || s.endingRoad === 'building',
        about: 'magic',
        say: (s) =>
          s.endingRoad === 'buildable'
            ? `The Object can be built. Today. I have read what we know of it twice and I still ` +
              `could not tell you what it does, which is precisely why I should like to find out.`
            : `The Object is under construction. I have moved my desk. I am told this was not ` +
              `necessary and I am told it by people standing considerably further away than I am.`,
      },
      {
        when: (s) => s.researching === null,
        say: () =>
          `We are researching nothing whatsoever. A bold curriculum. I look forward to its ` +
          `findings.`,
      },
      {
        when: (s) => s.rates.beakers < 3,
        say: (s) =>
          `${sentence(spell(s.rates.beakers))} parts in twelve to study. One cannot discover very much on ` +
          `${spell(s.rates.beakers)}. One can barely discover the problem.`,
      },
      {
        about: 'magic',
        when: (s) => s.magicUnits === 0 && s.army > 8,
        say: (s) =>
          `${count(s.army, 'soldier')}, and not one of them able to do anything a horse could not. ` +
          `Mages, your majesty. The word is mages.`,
      },
      {
        when: (s) => s.beakersPerTurn < 3 && s.cities > 2,
        say: (s) =>
          `${count(s.beakersPerTurn, 'beaker')} a turn from ${count(s.cities, 'city', 'cities')}. Your alchemists have ` +
          `discovered fire again. We are delighted for them.`,
      },
      {
        // Section 110: the road to our own ending, said only when nothing else is
        // worth saying -- it can stay true for fifty turns, and a councillor who
        // talks about nothing else for fifty turns is not being listened to.
        when: (s) => (s.endingRoad ?? null) !== null,
        say: (s) => {
          switch (s.endingRoad) {
            case 'researchable':
              return `Do Not Touch That is within reach. I have always wanted to know what it is we are ` +
                `not supposed to touch. Purely academically.`;
            case 'buildable':
              return `The Object may now be commissioned. Nobody knows its purpose, which makes it ` +
                `the most interesting thing this court has ever commissioned.`;
            default:
              return `The Object is taking shape. I have been told not to touch it. I have ` +
                `been told this several times.`;
          }
        },
      },
    ],
    retorts: {
      'the-spiral': 'One advance, yes. *One.* And then the rest of the tree, which is where the interesting things are.',
      walls: 'A wall is a solved problem. Somebody solved it. That is rather the difficulty with walls.',
      war: 'By all means. Send them. I shall be in the tower, being useful.',
    },
    idle: [
      'Your alchemists have discovered fire again. We are delighted for them.',
      'The work proceeds. It would proceed faster with funding, but it proceeds.',
      'I have been reading. You would not enjoy it.',
    ],
  },
];

// -------------------------------------------------------------- the Horde

const HORDE: AdvisorDef[] = [
  {
    id: 'blademaster',
    name: 'Blademaster',
    role: 'military',
    faction: 'orc',
    blurb: 'Trophies sewn into the armour. Not all of them old.',
    concerns: [
      {
        // Section 110: the other side's ending counting down is a place to march on.
        when: (s) => (s.ending ?? null) !== null && s.ending!.theirs,
        about: 'the-clock',
        say: (s) => {
          const left = sentence(count(s.ending!.turnsLeft, 'turn'));
          return s.ending!.kind === 'object'
            ? `The humans have a grey thing with a button in one of their cities. ${left} to take the city. ` +
                `I do not need to know what it does to break it.`
            : `Something is coming through a hole in one of their cities. ${left}. Go and stand in front ` +
                `of the hole.`;
        },
      },
      {
        // Reported as the shape of the thing: they are not us, and that is the
        // whole of the analysis.
        about: 'raiders',
        when: (s) => s.raiders !== null && s.raiders.seen > 0,
        say: (s) =>
          `Barbarians spotted! We don't trust 'em cuz they ain't us. ` +
          `${sentence(count(s.raiders!.seen, 'of them', 'of them'))} out there, boss.`,
      },
      {
        about: 'war',
        when: (s) => s.enemiesSeen > 0,
        say: (s) =>
          `${sentence(spell(s.enemiesSeen))} of them. Standing there. Being alive. I do not know what else ` +
          `you want me to say about it.`,
      },
      {
        // Section 106, his half of it: a road is the difference between arriving
        // at the fight and arriving at the aftermath.
        about: 'war',
        when: (s) => s.roadsKnown && s.unjoinedCities >= 2,
        say: (s) =>
          `${sentence(count(s.unjoinedCities, 'town', 'towns'))} with no road to them. Lads run ` +
          `faster on flat ground. Lads who arrive after the fighting are just witnesses.`,
      },
      {
        when: (s) => s.army < s.cities * 2,
        say: (s) =>
          `${count(s.army, 'warrior')} for ${count(s.cities, 'city', 'cities')}. That is not a horde. That is a ` +
          `queue.`,
      },
      {
        when: (s) => s.undefended > 0,
        say: (s) =>
          `${count(s.undefended, 'city', 'cities')} with nobody inside. Fine by me — nothing to defend means ` +
          `everyone is free to attack. But you will complain later, so I mention it.`,
      },
      {
        when: (s) => s.barracks === 0 && s.cities > 1,
        say: () =>
          `Our young are learning to fight by fighting and then by dying. It works. It is ` +
          `slow. A barracks is faster and I am impatient.`,
      },
      {
        about: 'the-treasury',
        when: (s) => s.goldPerTurn < 0 && s.gold < 60,
        say: (s) =>
          `${sentence(count(s.gold, 'coin'))} left. I do not understand coin. I understand that ` +
          `when it runs out somebody tells me to stop, and I do not enjoy being told to stop.`,
      },
      {
        // Section 110: they have begun work towards an ending. Said only when there is
        // nothing more pressing, since it can stay true for a long time.
        when: (s) => (s.rivalEnding ?? null) !== null,
        say: (s) =>
          s.rivalEnding === 'object'
            ? `The humans have a committee and a pedestal. Next comes whatever goes on the pedestal, ` +
              `in one of their cities. Break the pedestal.`
            : `They are digging towards something under one of their cities. Go and stand on it.`,
      },
    ],
    idle: [
      'You want more farms? I have yet to see a turnip hold a line. Though I suppose someone must feed the axe-swingers.',
      'Nothing to kill today. I have made a list for tomorrow.',
      'Quiet. I hate it. Give me something to do before I invent something.',
    ],
  },
  {
    id: 'goblin-overseer',
    name: 'Goblin Overseer',
    role: 'domestic',
    faction: 'orc',
    blurb: 'Clipboard made of bone. Fewer fingers than last week.',
    concerns: [
      {
        about: 'the-spiral',
        when: (s) => s.rioting > 0 && !s.calmAvailable && s.calmNeedsAdvance !== null,
        say: (s) =>
          `${count(s.rioting, 'city', 'cities')} rioting, boss, and we got nothing to build at dem. ` +
          `Da clever ones say we need ${s.calmNeedsAdvance}. I do not know what dat is. Dey do.`,
      },
      {
        when: (s) => s.rioting > 0,
        about: 'unrest',
        say: (s) =>
          `${count(s.rioting, 'city', 'cities')} rioting, boss. Very energetic. Could be worse — could be ` +
          `rioting *at us*. Give them something shiny, is my advice, I have no other advice.`,
      },
      {
        when: (s) => s.starving > 0,
        about: 'hunger',
        say: (s) =>
          `${count(s.starving, 'city', 'cities')} running out of food. We tried eating optimism. Results ` +
          `disappointing, boss.`,
      },
      {
        // Section 112, after the fires and the famine: he oversees Peons, and some of them are standing about.
        about: 'the-land',
        when: (s) => !!s.terraformKnown && (s.idleWorkers ?? 0) > 0 && (s.landToWork ?? 0) > 0,
        say: (s) =>
          `${sentence(count(s.idleWorkers ?? 0, 'Peon', 'Peons'))} standing about wid shovels and ` +
          `nuffing to hit, boss, and ${count(s.landToWork ?? 0, 'field')} out dere wid no ditch in it. ` +
          `Tell dem to get on wid it — Shift and A — and dey find it demselves.`,
      },
      {
        when: (s) => s.restless > 0,
        say: (s) =>
          `${count(s.restless, 'city', 'cities')} getting *ideas*, boss. Dat is how it starts. First ideas, ` +
          `then opinions, then me on a spike.`,
      },
      {
        when: (s) => s.rates.calm === 0,
        say: () =>
          `Nothing set aside for keeping the lads happy, boss. A cheerful lad digs where he is ` +
          `pointed. A sulky one digs too, but at the wrong things.`,
      },
      {
        about: 'the-clock',
        when: (s) => s.deadline !== null,
        say: (s) =>
          `${sentence(toGo(s.deadline!.turnsLeft))} left, boss. Dey count heads at da end. ` +
          `We got heads. We could have more heads. Just saying.`,
      },
    ],
    idle: [
      'City is very stable now, boss. Mostly. The east wall wobbles but that is a feature — extra ventilation.',
      'All good, boss. Do not look in the second cellar.',
      'Nobody has died in four days. I have put up a sign.',
    ],
  },
  {
    id: 'troll-headhunter',
    name: 'Troll Headhunter',
    role: 'diplomacy',
    faction: 'orc',
    blurb: 'Draped in bones. Disturbingly calm about it.',
    concerns: [
      {
        // Section 124: whether to talk at all, which nobody was ever asked. See
        // the Herald's copy of this.
        about: 'peace',
        when: (s) => (s.peaceLeft ?? 0) === 0 && !!s.dominance?.theirs,
        say: () =>
          `We is losing, boss. Losing is when talking is cheap. Talk to dem now, break it later -- ` +
          `dat is two turns of quiet and one very good morning.`,
      },
      {
        about: 'peace',
        when: (s) =>
          (s.peaceLeft ?? 0) === 0 &&
          !s.dominance?.theirs &&
          (s.ending ?? null) === null &&
          s.army > 0 &&
          s.enemiesSeen === 0,
        say: () =>
          `Do not talk to dem, boss. Dey only want to talk when dey is tired, and a tired elf is ` +
          `da whole point of an elf.`,
      },
      {
        // Section 116: at last, something that is actually his to mind.
        about: 'peace',
        when: (s) => (s.peaceLeft ?? 0) > 0 && (s.peaceLeft ?? 0) <= 3,
        say: (s) =>
          `Da peace runs out in ${count(s.peaceLeft ?? 0, 'turn')}. Talk to dem, boss, or ` +
          `sharpen something. Doing neither is how heads come off.`,
      },
      {
        about: 'peace',
        when: (s) => !!s.ashamed,
        say: () =>
          `We broke our word. Da lads are ashamed, which I did not know orcs could be. ` +
          `It passes. Do not do it again soon.`,
      },
      {
        when: (s) => s.undefended > 0,
        say: (s) =>
          `${count(s.undefended, 'town')} with nobody in dem. Dis is not safe. I like safe. ` +
          `Safe is where da heads stay on.`,
      },
      {
        when: (s) => s.enemiesSeen > 2,
        say: (s) =>
          `${spell(s.enemiesSeen)} of dem out dere. We could rush dem. Or we could wait, and let ` +
          `dem come to us, tired. I prefer tired.`,
      },
      {
        when: (s) => s.army < 4,
        say: () =>
          `We are small. Small is fine. Small and careful lives longer dan big and hasty. ` +
          `I have seen both. I have da heads of both.`,
      },
      {
        when: (s) => s.walled === 0 && s.cities > 2,
        say: () =>
          `No walls anywhere. Walls is patience made of stone. I approve of patience.`,
      },
    ],
    idle: [
      'Dey want peace talks. We bring dem a gift. I know a good... gift. Very persuasive gift.',
      'Nothing is happening. Dis is da best kind of thing to happen.',
      'Be still. Be patient. Da world brings you what you need, eventually, and often by da hair.',
    ],
  },
  {
    id: 'death-mage',
    name: 'Death Mage',
    role: 'arcane',
    faction: 'orc',
    blurb: 'Trails cold mist. Finds the living inconvenient.',
    concerns: [
      {
        // Section 110: our own ending counting down. Ahead of everything else.
        when: (s) => (s.ending ?? null) !== null && !s.ending!.theirs,
        about: 'the-clock',
        say: (s) => {
          const left = sentence(count(s.ending!.turnsLeft, 'turn'));
          return `${left} until the Portal finishes breathing in. Hold the city. Whatever comes through ` +
            `will remember who held the door.`;
        },
      },
      {
        // Section 124: and *asking* for it, once it is close enough to be a
        // decision rather than a daydream.
        //
        // The road line at the bottom of this list is deliberately last -- it
        // can be true for fifty turns and a councillor who says the same thing
        // for fifty turns stops being heard. But "we could build it now" is not
        // that line: it is news, it is briefly true, and it was being buried
        // under whichever riot happened to be running. Reported from play, by
        // somebody who won on the Portal and never once heard a mage ask for it.
        when: (s) => s.endingRoad === 'buildable' || s.endingRoad === 'building',
        about: 'magic',
        say: (s) =>
          s.endingRoad === 'buildable'
            ? `We can open the Portal. Now, I mean -- the stones are known, the pit is known, and ` +
              `what is on the other side has been polite enough to wait. Say the word and I shall ` +
              `stop asking.`
            : `The Portal is being built as we speak. I would like it noted that I asked first, and ` +
              `that I shall be standing at the front.`,
      },
      {
        when: (s) => s.researching === null,
        say: () =>
          `We study nothing at all. It is a patient subject, and it never asks for ` +
          `funding, but the findings are thin.`,
      },
      {
        when: (s) => s.rates.beakers < 3,
        say: (s) =>
          `${spell(s.rates.beakers)} parts of twelve to study. Progress is slow. The dead make poor ` +
          `assistants — motivated, but forgetful.`,
      },
      {
        about: 'magic',
        when: (s) => s.magicUnits === 0,
        say: () =>
          `Not one of our number can do anything a strong arm cannot. It is embarrassing. ` +
          `The dead are *watching*, and they expected better of us.`,
      },
      {
        when: (s) => s.rioting > 0,
        about: 'unrest',
        say: (s) =>
          `${count(s.rioting, 'city', 'cities')} in uproar. Delicious. Nothing motivates study like a deadline ` +
          `made of angry people.`,
      },
      {
        // Section 110: the road to our own ending, said only when nothing else is
        // worth saying -- it can stay true for fifty turns, and a councillor who
        // talks about nothing else for fifty turns is not being listened to.
        when: (s) => (s.endingRoad ?? null) !== null,
        say: (s) => {
          switch (s.endingRoad) {
            case 'researchable':
              return `Somebody Knocked is within our reach. Something under the ground has been knocking ` +
                `for a very long time. It would be rude not to answer.`;
            case 'buildable':
              return `We know how to open the way now. First the stones, then the pit, then the Portal. ` +
                `The dead are very keen. So am I, and I am mostly dead.`;
            default:
              return `The Portal takes shape. Keep away from it anybody who might want it ` +
                `to stop.`;
          }
        },
      },
    ],
    retorts: {
      war: 'Swing harder, by all means. The dead swung harder too, once.',
      walls: 'Build it. I shall be interested to see what walks through it.',
      'the-little-ones': 'Goblins are not a resource. They are barely a species. Use them.',
    },
    idle: [
      'Progress is slow. The dead make poor assistants — motivated, but forgetful.',
      'I have been experimenting. Do not drink from the north well for a while.',
      'All is well, which I say without enthusiasm, as you would expect.',
    ],
  },
  {
    id: 'death-knight',
    name: 'Death Knight',
    role: 'faith',
    faction: 'orc',
    blurb: 'Black armour, fel-green eyes, unsettlingly calm.',
    concerns: [
      {
        // Section 110: our own ending counting down. Ahead of everything else.
        when: (s) => (s.ending ?? null) !== null && !s.ending!.theirs,
        about: 'the-clock',
        say: (s) => {
          const left = sentence(count(s.ending!.turnsLeft, 'turn'));
          return `${left}. Hold the capital, and the thing on the other side will owe us. I intend to ` +
            `collect.`;
        },
      },
      {
        about: 'the-little-ones',
        when: (s) => s.rankAndFile > s.army * 0.6 && s.army > 6,
        say: (s) =>
          `${spell(s.rankAndFile)} of our ${spell(s.army)} are goblins and common orcs. They will break. ` +
          `They always break. Spend them somewhere it matters and let the rest of us hold ` +
          `the line.`,
      },
      {
        when: (s) => s.enemiesSeen > 0,
        say: () =>
          `An enemy in sight is an oath waiting to be sworn. Let us swear it. Let us swear ` +
          `it at them.`,
      },
      {
        when: (s) => s.rioting > 0,
        about: 'unrest',
        say: (s) =>
          `${count(s.rioting, 'city', 'cities')} forgetting itself. Good. A realm that never suffers never ` +
          `learns what it is for.`,
      },
      {
        when: (s) => s.army < 5,
        say: () =>
          `We are few, which is honourable. It is also brief, and I would rather we were ` +
          `honourable for longer.`,
      },
      {
        // Section 110: the road to our own ending, said only when nothing else is
        // worth saying -- it can stay true for fifty turns, and a councillor who
        // talks about nothing else for fifty turns is not being listened to.
        when: (s) => (s.endingRoad ?? null) !== null,
        say: (s) => {
          switch (s.endingRoad) {
            case 'researchable':
              return `There is an oath older than the Horde, sworn under the ground. Learn to answer the ` +
                `knocking and I will swear it for us.`;
            case 'buildable':
              return `Build the Portal. I have served one master already. I would like a bigger one.`;
            default:
              return `Every shield we have should be going into the Portal. The rest is noise ` +
                `with a sword.`;
          }
        },
      },
    ],
    retorts: {
      'the-spiral': 'Or we take a city that already has one. Faster, and the walk does them good.',
      magic: 'A spell is a thing that can fail. A blade is a thing that has already been tested.',
      walls: 'Walls are what a realm builds when it has stopped intending to win.',
    },
    idle: [
      'Our warriors fear death less than dishonour. This is either our greatest strength or the reason our graveyards are so full.',
      'The oaths hold. For now. Oaths are like walls that way.',
      'I have nothing to report. This is, in its own way, a kind of failure.',
    ],
  },
  {
    id: 'ogre-quartermaster',
    name: 'Ogre Quartermaster',
    role: 'trade',
    faction: 'orc',
    blurb: 'Two heads. One does the maths, one eats the samples.',
    concerns: [
      {
        when: (s) => s.deadline !== null,
        about: 'the-clock',
        say: (s) =>
          s.deadline!.level
            ? `Both heads counted the turns. ${sentence(toGo(s.deadline!.turnsLeft))} left. ` +
              `Both heads counted the score. Same number. Neither head likes this.`
            : s.deadline!.ahead
              ? `${sentence(toGo(s.deadline!.turnsLeft))} left and we are winning on the ` +
                `counting. Right head wants to attack something. Do not listen to right head.`
              : `${sentence(toGo(s.deadline!.turnsLeft))} left and we are losing on the ` +
                `counting. More citizens, more advances, more buildings. Both heads agree, which is rare.`,
      },
      {
        when: (s) => s.dominance !== null,
        about: 'the-clock',
        say: (s) =>
          s.dominance!.theirs
            ? `Both heads counted the world. Both heads say most of it is theirs. ` +
              `${sentence(count(s.dominance!.turnsLeft, 'turn'))} left and there is nothing to count.`
            : `Both heads counted the world. Most of it is ours. ` +
              `${sentence(count(s.dominance!.turnsLeft, 'turn'))} more and we stop counting.`,
      },
      {
        // Section 106: two piles of gold and no road between them, which is the
        // kind of arithmetic both heads can agree about.
        about: 'money',
        when: (s) => s.roadsKnown && s.unlinkedGoldCities >= 2,
        say: (s) =>
          `${sentence(count(s.unlinkedGoldCities, 'pile of gold', 'piles of gold'))}. No road ` +
          `between them. Left head says gold does not visit itself. Right head has gone to find a ` +
          `shovel, which for once is the correct answer.`,
      },
      {
        when: (s) => s.goldPerTurn < 0,
        about: 'the-treasury',
        say: (s) =>
          `Left head says we lose ${spell(Math.abs(s.goldPerTurn))} coin every turn. Right head ` +
          `says that is fine because coin is not food. Left head is upset.`,
      },
      {
        when: (s) => s.gold < 20,
        about: 'the-treasury',
        say: (s) =>
          `${spell(s.gold)} coin. Both heads counted. Both heads got ${spell(s.gold)}. Left head is ` +
          `worried, right head is hungry, nobody is happy.`,
      },
      {
        when: ratesUntouched,
        say: () =>
          `Four, four, four. Left head says that is a very tidy way to split the trade and asks who ` +
          `decided it. Right head says nobody decided it, it came like that. Left head would like ` +
          `you to decide it. Empire report. Left head is pointing.`,
      },
      {
        when: (s) => s.rates.coin < 3,
        say: (s) =>
          `Only ${spell(s.rates.coin)} bits of twelve go in the coin pile. Left head says that is ` +
          `not many bits. Right head has eaten a bit. Now fewer bits.`,
      },
      {
        when: (s) => s.gold > 300,
        say: (s) =>
          `Big pile now. ${spell(s.gold)}. Right head wants to eat it. Left head says no. This is ` +
          `an ongoing disagreement and you should probably spend it before it resolves.`,
      },
    ],
    retorts: {
      war: 'Right head says war is expensive. Left head says right head has never bought anything.',
      'the-little-ones': 'Goblins eat. Goblins carry. Left head has the figures and does not like them.',
    },
    idle: [
      'Left head says trade is good this season. Right head already ate the trade.',
      'Supplies counted. Twice. Different answers. Averaging.',
      'Everything is where it should be, or somewhere near there, or eaten.',
    ],
  },
];

/**
 * Section 125: the Hive's six, in the same roles as everybody else's.
 *
 * One register throughout, and it is the hardest of the three to write badly:
 * **nothing is remarkable and everything was always going to happen.** They do
 * not boast, complain, hedge or encourage. A loss and a replacement are the
 * same category of fact and are reported in the same tone, which is none.
 *
 * The one rule worth stating outright, because it is the one that breaks: an
 * exclamation, a rhetorical question or a word like "disaster" puts them in
 * somebody else's mouth. If a line could be said by the Blademaster or the
 * Knight-Marshal with the nouns swapped, it is wrong.
 */
const HIVE: AdvisorDef[] = [
  {
    id: 'bladeguard',
    name: 'The Bladeguard',
    role: 'military',
    faction: 'hivekin',
    blurb: 'Elite-caste, twin bone-shard blades crossed at rest. Discusses war the way an accountant discusses invoices.',
    concerns: [
      {
        // Somebody else's ending, running. The soldiers' line on both other
        // sides, and theirs: a fact, and the shortest route to changing it.
        when: (s) => (s.ending ?? null) !== null && s.ending!.theirs,
        about: 'the-clock',
        say: () =>
          'Another hive is finishing something. The shortest answer is to be standing in that ' +
          'city when it does. Simple enough to say, at least.',
      },
      {
        when: (s) => (s.rivalEnding ?? null) !== null,
        say: () =>
          'Work has begun elsewhere on something that ends this. It will take them some time. ' +
          'That time is the whole of what we have been given.',
      },
      {
        when: (s) => s.dominance !== null,
        say: (s) =>
          s.dominance!.theirs
            ? `They hold most of the world. ${sentence(count(s.dominance!.turnsLeft, 'turn'))} ` +
              'remain. Taking some of it back is the only available response.'
            : `We hold most of the world. ${sentence(count(s.dominance!.turnsLeft, 'turn'))} more ` +
              'and it is settled. Nothing needs to be done differently.',
      },
      {
        when: (s) => s.undefended > 0,
        about: 'war',
        say: (s) =>
          `${sentence(count(s.undefended, 'Hive'))} with nothing standing in ${
            s.undefended === 1 ? 'it' : 'them'
          }. ` + 'A Hive with nothing in it is a Hive somebody else is going to have.',
      },
      {
        when: (s) => s.enemiesSeen > 0,
        say: (s) =>
          `${sentence(count(s.enemiesSeen, 'shape'))} of theirs in sight. They were going to be ` +
          'somewhere. They are here.',
      },
      {
        when: (s) => s.army === 0,
        say: () =>
          'Nothing of ours is armed. This is not yet a problem. It becomes one at a time not of ' +
          'our choosing.',
      },
      {
        when: (s) => s.army > 0 && s.rankAndFile === s.army && s.army > 4,
        say: (s) =>
          `${sentence(count(s.army, 'shape'))}, all of the cheap kind. They will do what the ` +
          'cheap kind does, which is die first and in order.',
      },
      {
        when: (s) => s.wallsAvailable && s.walled === 0 && s.cities > 2,
        say: () =>
          'No Hive of ours is walled. Shells are understood. These ones have simply not been ' +
          'grown yet.',
      },
    ],
    retorts: {
      war: 'The undefended Hives have been noted a second time. The number has not changed.',
    },
    idle: [
      'Three Soldier-caste were lost. Four were grown to replace them. This is considered adequate.',
      'Nothing is attacking us at present. This has happened before and did not last.',
      'The blades are maintained. There has been no occasion to use them. Both facts are reported.',
    ],
  },
  {
    id: 'tender',
    name: 'The Tender',
    role: 'domestic',
    faction: 'hivekin',
    blurb: 'Worker-caste, woven sac still on its back. Reports happiness with total indifference to whether the news is good.',
    concerns: [
      {
        when: (s) => s.rioting > 0,
        about: 'unrest',
        say: (s) =>
          `${sentence(count(s.rioting, 'Hive'))} ${s.rioting === 1 ? 'is' : 'are'} unhappy and ` +
          'has stopped. This has been noted. It will likely resolve, or it will not.',
      },
      {
        when: (s) => s.starving > 0,
        about: 'hunger',
        say: (s) =>
          `${sentence(count(s.starving, 'Hive'))} ${s.starving === 1 ? 'is' : 'are'} losing ` +
          'shapes to hunger. Fewer shapes need less food, so this does correct itself.',
      },
      {
        when: (s) => s.restless > 1,
        say: (s) =>
          `${sentence(count(s.restless, 'Hive'))} close to stopping. The usual remedies are ` +
          'available and have not been applied.',
      },
      {
        when: (s) => s.calmAvailable && s.calmBuildings === 0 && s.cities > 1,
        say: () =>
          'Nothing has been built anywhere to keep the Hive content. It was never going to build ' +
          'itself.',
      },
      {
        when: (s) => s.calmNeedsAdvance !== null,
        say: (s) => `${s.calmNeedsAdvance} would help with the unhappiness. It is not yet known.`,
      },
      {
        when: (s) => s.cities === 1 && s.turn > 25,
        say: (s) =>
          `One Hive, on turn ${s.turn}. One Hive grows at the speed of one Hive. This is ` +
          'arithmetic rather than criticism.',
      },
      {
        when: (s) => (s.idleWorkers ?? 0) > 0,
        say: (s) =>
          `${sentence(count(s.idleWorkers ?? 0, 'Worker'))} standing still. The ground is not ` +
          'going to improve on its own, though it would eventually.',
      },
    ],
    retorts: {
      unrest: 'The unhappiness continues. I have nothing to add to the earlier report.',
    },
    idle: [
      'The Hive is content. This has been noted. It is not expected to be permanent.',
      'Nothing requires attention. I have checked twice, in case something did.',
      'Everything is where it grew. That is usually where it should be.',
    ],
  },
  {
    id: 'voice',
    name: 'The Voice',
    role: 'diplomacy',
    faction: 'hivekin',
    blurb: 'Relays whatever the Queen has decided, without softening any of it.',
    concerns: [
      {
        // Their whole portfolio, and the joke in it: a diplomat with no table.
        // Said early and plainly so a player does not spend the game looking
        // for a Talks button that is never going to appear.
        when: (s) => s.enemiesSeen > 0 || s.turn > 20,
        say: () =>
          'They have asked to speak with us. She says: "No." She has not elaborated. She does ' +
          'not intend to.',
      },
      {
        when: (s) => s.dominance?.theirs === true,
        say: (s) =>
          `They hold most of the world and ${count(s.dominance!.turnsLeft, 'turn')} remain. I am ` +
          'told there is nothing to discuss. I have conveyed this accurately.',
      },
      {
        when: (s) => s.cities > 4,
        say: (s) =>
          `${sentence(count(s.cities, 'Hive'))}. Other powers have begun to describe this as a ` +
          'position. She has not read their descriptions.',
      },
      {
        when: (s) => s.army === 0 && s.enemiesSeen > 0,
        say: () =>
          'They are in sight and we are unarmed. Were we the sort to ask for terms, this would ' +
          'be when. We are not, so it is merely when.',
      },
      {
        when: (s) => s.turn > 60,
        say: () =>
          'Messages continue to arrive. They are received, recorded, and not answered. The ' +
          'record is thorough.',
      },
    ],
    retorts: {},
    idle: [
      'She says: "No." She has not elaborated. She does not intend to.',
      'A message came. It was about an arrangement. There are no arrangements.',
      'I speak for her. She has not spoken. I continue to speak for her.',
    ],
  },
  {
    id: 'cultivator',
    name: 'The Cultivator',
    role: 'arcane',
    faction: 'hivekin',
    blurb: 'Examines a larval pod. Treats every discovery as inevitable rather than exciting.',
    concerns: [
      {
        // Our own ending, counting down. The arcane seat carries it on all
        // three sides, which is what `tests/advisors.test.ts` asserts.
        when: (s) => (s.ending ?? null) !== null && !s.ending!.theirs,
        about: 'the-clock',
        say: (s) =>
          `${sentence(count(s.ending!.turnsLeft, 'turn'))} until there are two of her. Hold the ` +
          'Hive. The rest has already been arranged.',
      },
      {
        when: (s) => (s.endingRoad ?? null) !== null,
        say: (s) => {
          switch (s.endingRoad) {
            case 'researchable':
              return 'All Is The Hive can be studied now. Two queens should not be possible. The ' +
                'schedule disagrees.';
            case 'buildable':
              return 'The Molting Chamber and the Second Feeding can be built. Then the Shell, in ' +
                'a Hive holding one of them. This was always the order.';
            default:
              return 'The Shell is being grown. Nothing further is required of anyone, which is ' +
                'the part most often misunderstood.';
          }
        },
      },
      {
        when: (s) => s.researching === null,
        say: () =>
          'Nothing is being studied. The next shape is therefore not coming. These two facts are ' +
          'the same fact.',
      },
      {
        when: (s) => s.beakersPerTurn === 0 && s.turn > 12,
        say: () =>
          'No study at all this turn. The schedule has not stopped. We have simply stopped being ' +
          'on it.',
      },
      {
        when: (s) => s.rates.beakers < 3 && s.turn > 30,
        say: () =>
          'Very little goes to study. The next shape is further away than it was. It remains ' +
          'exactly as far away as the arithmetic says.',
      },
      {
        when: (s) => s.beakersPerTurn > 0 && s.researching !== null && s.turn > 20,
        say: (s) =>
          `${s.researching} continues. It was always going to take this long. This is simply ` +
          'when this long ends.',
      },
    ],
    retorts: {
      'the-clock': 'The count has not changed since you asked. It would not.',
    },
    idle: [
      'The next shape is thirty turns away. It was always going to be thirty turns away. This is simply when thirty turns ends.',
      'A pod was opened to see what was inside. What was inside was what was expected.',
      'Nothing has been discovered. Several things have been confirmed.',
    ],
  },
  {
    id: 'heir',
    name: 'The Heir',
    role: 'faith',
    faction: 'hivekin',
    blurb: 'Princess-caste, wings folded. Her entire portfolio is the Queen’s eventual death, and she finds it unremarkable.',
    concerns: [
      {
        when: (s) => (s.ending ?? null) !== null && !s.ending!.theirs,
        about: 'the-clock',
        say: (s) =>
          `${sentence(count(s.ending!.turnsLeft, 'turn'))} until the second Shell is finished. ` +
          'Then there are two of her. I have no view on whether that is strange.',
      },
      {
        when: (s) => s.cities > 2 && s.turn > 40,
        say: (s) =>
          `${sentence(count(s.cities, 'Hive'))} and one Queen. Should she die, a Princess will be ` +
          'grown in her place. There should be Princesses.',
      },
      {
        when: (s) => s.undefended > 0,
        say: (s) =>
          `${sentence(count(s.undefended, 'Hive'))} undefended. She is in one of them, or she is ` +
          'not. Either way the arrangement should not depend on which.',
      },
      {
        when: (s) => s.rioting > 0,
        say: () =>
          'The Hive is unhappy. She has not been informed. She would not find it interesting.',
      },
      {
        when: (s) => s.gold < 0,
        say: () => 'We are spending what we do not have. Succession is cheaper than collapse.',
      },
      {
        when: (s) => s.turn > 80,
        say: () =>
          'She is older than she was. That is the entire report. It is the same report every ' +
          'time and it is always accurate.',
      },
    ],
    retorts: {},
    idle: [
      'Should she die, a Princess will be grown in her place. Three are currently waiting. This is not a concerning number. It is a prudent one.',
      'I have been ready for some time. There has been no occasion. I remain ready.',
      'Nothing has happened to her. I report this daily, because the day it is untrue I will report that instead.',
    ],
  },
  {
    id: 'harvester',
    name: 'The Harvester',
    role: 'trade',
    faction: 'hivekin',
    blurb: 'Handles a fragment of chitin vein. Resources are what is available, never a windfall or a shortfall.',
    concerns: [
      {
        when: (s) => s.gold < 0,
        about: 'the-treasury',
        say: (s) =>
          `The treasury is at ${s.gold}. Below nothing, things are sold. They are sold whether or ` +
          'not anybody decides to sell them.',
      },
      {
        when: (s) => s.goldPerTurn < 0,
        say: (s) =>
          `We lose ${Math.abs(s.goldPerTurn)} a turn. The direction is the fact. The number is ` +
          'only how fast.',
      },
      {
        when: (s) => s.coinBuildings === 0 && s.cities > 2,
        say: () =>
          'Nothing anywhere is built to gather coin. The hive spends what the hive collects, and ' +
          'at present it collects nothing.',
      },
      {
        when: (s) => s.unjoinedCities > 0 && s.roadsKnown,
        say: (s) =>
          `${sentence(count(s.unjoinedCities, 'Hive'))} not joined to the first one. Nothing ` +
          'travels along ground that has not been made to travel on.',
      },
      {
        when: (s) => s.routeGold > 0,
        say: (s) =>
          `The joined Hives provide ${s.routeGold} a turn. Its purpose remains undisclosed. Its ` +
          'effect does not.',
      },
      {
        when: (s) => s.supplyPosts === 0 && s.cities > 3,
        say: () =>
          'No depots anywhere. Shapes far from home fight worse. They are not told why, and it ' +
          'would not help them.',
      },
      {
        when: (s) => s.rates.coin > 8,
        say: () =>
          'Nearly everything goes to the treasury. Coin accumulates. Shapes do not. Both were ' +
          'choices.',
      },
    ],
    retorts: {
      'the-treasury': 'The treasury is where it was. I have checked, as asked.',
    },
    idle: [
      'Marrow Salt continues to be provided. Its purpose remains undisclosed. Its effect does not.',
      'The season was adequate. Every season has been adequate. One of them will not be.',
      'Output was counted. It was the number it was going to be.',
    ],
  },
];

/**
 * Section 147: the Wandering Folk's six, in the same roles as everybody else's.
 *
 * `ADVISORS` was `[...KINGDOM, ...HORDE, ...HIVE]` and this faction had
 * **nobody** -- so `advisorsFor('wandering')` returned an empty array, the
 * Advisors panel opened blank, and six finished portraits sat unprocessed in
 * `art_src/` because the art list is keyed by advisor id and there were no
 * ids. Found by building a faction-select screen that wanted to show each
 * side's diplomat.
 *
 * One register throughout, and `WANDERERS_PLAN.md` names it: **pragmatic and
 * transactional, dry rather than mournful.** Loyalty is a topic everybody here
 * discusses openly, in the same tone they would use about grain, and that is
 * the running joke across all six.
 *
 * The rule that breaks it: *sentiment*. These people left somewhere. They are
 * not sad about it and they are not defiant about it either -- it was a
 * transaction that went a particular way. A line that mourns, or that boasts
 * about not mourning, belongs to somebody else.
 */
const WANDERING: AdvisorDef[] = [
  {
    id: 'reclaimer',
    name: 'The Reclaimer',
    role: 'military',
    faction: 'wandering',
    blurb:
      'A scarred Warband veteran in patchwork plate. Discusses losses the way a quartermaster ' +
      'discusses stock.',
    concerns: [
      {
        when: (s) => s.army === 0 && s.enemiesSeen > 0,
        say: () =>
          'We have nobody in the field and somebody else does. I would file that under matters ' +
          'arising, near the top, before it files itself.',
      },
      {
        when: (s) => s.undefended > 0,
        say: (s) =>
          `${sentence(count(s.undefended, 'town'))} with nobody standing in ${
            s.undefended === 1 ? 'it' : 'them'
          }. Everyone here was somebody else's loss once. I would rather not add to the total.`,
      },
      {
        when: (s) => s.enemiesSeen > 2 && s.army < s.enemiesSeen,
        say: (s) =>
          `${sentence(count(s.enemiesSeen, 'of theirs'))} in sight against ${count(s.army, 'of ours')}. ` +
          'We lost four last month. We recruited six. The arithmetic works out eventually, but ' +
          'not on its own.',
      },
      {
        when: (s) => s.barracks === 0 && s.cities > 2,
        say: () =>
          'Nowhere to drill anybody. Recruits arrive knowing whatever they knew, which varies ' +
          'more than you would like.',
      },
      {
        when: (s) => s.rankAndFile > 6,
        say: (s) =>
          `${sentence(count(s.rankAndFile, 'under arms'))}. Most of them used to be under ` +
          'somebody else. Nobody has raised it, which is how I prefer it.',
      },
    ],
    retorts: {},
    idle: [
      'We lost four. We will recruit six. The maths works out, eventually.',
      'Everyone in this camp was a loss on somebody else’s ledger first. We call that sourcing ' +
        'and sleep well enough.',
      'Stock is adequate. I will tell you plainly when it is not.',
    ],
  },
  {
    id: 'campkeeper',
    name: 'The Campkeeper',
    role: 'domestic',
    faction: 'wandering',
    blurb:
      'A Gnome Wanderer bustling between mismatched tents. Treats contentment as a resource to ' +
      'manage, not a feeling to soothe.',
    concerns: [
      {
        when: (s) => s.rioting > 0,
        say: (s) =>
          `${sentence(count(s.rioting, 'camp'))} has stopped working. They are unhappy because ` +
          'they miss somewhere that is not here. Nothing to be done about that specifically. ' +
          'More stew, maybe.',
      },
      {
        when: (s) => s.starving > 0,
        say: (s) =>
          `${sentence(count(s.starving, 'camp'))} is eating more than it grows. That one does ` +
          'solve itself, in the direction you would not choose.',
      },
      {
        when: (s) => s.restless > 1,
        say: (s) =>
          `${sentence(count(s.restless, 'camp'))} close to packing up in protest. Contentment ` +
          'is a supply like any other. We are short of it.',
      },
      {
        when: (s) => s.calmBuildings === 0 && s.cities > 2,
        say: () =>
          'Nothing built anywhere for keeping people settled. We have been relying on the ' +
          'weather being pleasant, which it will not always be.',
      },
      {
        when: (s) => s.cities > 4,
        say: (s) =>
          `${sentence(count(s.cities, 'place'))} that have stopped moving. I am not sentimental ` +
          'about it. It does make the stew easier.',
      },
    ],
    retorts: {},
    idle: [
      'They are unhappy because they miss somewhere that is not here. Nothing to be done about ' +
        'that specifically. More stew, maybe.',
      'Everyone is fed and nobody is shouting. I will not call that good. I will call it today.',
      'Half this camp arrived last season. They have stopped asking when we move on, which is ' +
        'the nearest thing to settled I measure.',
    ],
  },
  {
    id: 'broker',
    name: 'The Broker',
    role: 'diplomacy',
    faction: 'wandering',
    blurb:
      'An Elf Slinger with arms crossed, appraising. Says the terms everybody else would only ' +
      'think.',
    concerns: [
      {
        when: (s) => s.peaceLeft !== undefined && s.peaceLeft > 0,
        say: (s) =>
          `The arrangement has ${count(s.peaceLeft!, 'turn')} left on it. Arrangements end. ` +
          'That is what distinguishes them from friendships, which we also do not have.',
      },
      {
        when: (s) => s.theyBroke === true,
        say: () =>
          'They broke terms. I would like it noted that I quoted them a price and they chose ' +
          'the other thing. People do.',
      },
      {
        when: (s) => s.ashamed === true,
        say: () =>
          'We broke terms. Our own camps have opinions about that, which is new and which I ' +
          'did price in, for what it is worth.',
      },
      {
        when: (s) => s.enemiesSeen > 0 && s.gold > 150,
        say: (s) =>
          `${sentence(count(s.gold, 'coin'))} in hand and somebody else's soldiers within ` +
          'sight of a Caravan. They will ally with us for grain. Everyone allies with us for ' +
          'grain. It is not complicated.',
      },
      {
        when: (s) => s.dominance?.theirs === true,
        say: (s) =>
          `They hold most of it, with ${count(s.dominance!.turnsLeft, 'turn')} to run. I can ` +
          'open a conversation. I cannot open a good one.',
      },
    ],
    retorts: {},
    idle: [
      'They will ally with us for grain. Everyone allies with us for grain. It is not complicated.',
      'Nobody is talking to anybody. That is cheaper than the alternative and I will take it.',
      'Everything is negotiable. People say that as a warning. I have never understood why.',
    ],
  },
  {
    id: 'self-taught',
    name: 'The Self-Taught',
    role: 'arcane',
    faction: 'wandering',
    blurb: 'The Dwarf Mystic, staff in hand. Openly admits nobody trained them for this.',
    concerns: [
      {
        when: (s) => s.magicUnits === 0 && s.turn > 40,
        say: () =>
          'Nobody here is doing any of this. I have been doing all of it. I would like that to ' +
          'be a smaller share of the total.',
      },
      {
        when: (s) => s.beakersPerTurn < 3 && s.turn > 30,
        say: (s) =>
          `${sentence(count(s.beakersPerTurn, 'beaker'))} a turn. I learned by watching. It is ` +
          'slower than being taught, and this is slower than that.',
      },
      {
        when: (s) => s.researching === null,
        say: () =>
          'Nothing is being worked out. I am not sure that has ever improved a situation, ' +
          'though I admit I am mostly guessing.',
      },
      {
        when: (s) => s.magicUnits > 2,
        say: (s) =>
          `${sentence(count(s.magicUnits, 'of us'))} now. We compare notes. The notes do not ` +
          'always agree, which I am told is normal and which nobody can confirm.',
      },
    ],
    retorts: {},
    idle: [
      'I am mostly guessing. It has worked so far. That is not nothing.',
      'Nobody trained me. I watched somebody who had been trained, until they stopped.',
      'It worked again. I will write down what I did, in case that was the reason.',
    ],
  },
  {
    id: 'self-sworn',
    name: 'The Self-Sworn',
    role: 'faith',
    faction: 'wandering',
    blurb:
      'The Half-orc Champion, hand-painted heraldry at the chest. Sincere about an order of one.',
    concerns: [
      {
        when: (s) => s.ashamed === true,
        say: () =>
          'We gave our word and then we did not keep it. Nobody swore me in, so nobody can ' +
          'release me from minding about that.',
      },
      {
        when: (s) => s.rioting > 0,
        say: () =>
          'People are shouting. I have been down there. They are not wrong, which is the part ' +
          'that needs answering.',
      },
      {
        when: (s) => s.paladins === 0 && s.turn > 60,
        say: () =>
          'There is one of me. I had assumed that was temporary. I am increasingly treating it ' +
          'as the arrangement.',
      },
      {
        when: (s) => s.army > 8,
        say: (s) =>
          `${sentence(count(s.army, 'under arms'))}, and most of them came to us from ` +
          'somewhere. I ask each of them once whether they meant it. They always say yes.',
      },
    ],
    retorts: {},
    idle: [
      'Nobody else swore me in. I did it myself. That does not make the oath less real.',
      'An order of one is still an order. The paperwork is simply shorter.',
      'I painted the heraldry. It is not inherited. I would say that is the point of it.',
    ],
  },
  {
    id: 'fair-dealer',
    name: 'The Fair Dealer',
    role: 'trade',
    faction: 'wandering',
    blurb:
      'A patchwork trader with a well-used ledger. Discusses the economics of recruiting people ' +
      'without any euphemism at all.',
    concerns: [
      {
        when: (s) => s.gold < 20 && s.turn > 25,
        say: (s) =>
          `${sentence(count(s.gold, 'coin'))} in the box. Recruiting is cheaper than building. ` +
          'Neither is free, and one of them needs the box.',
      },
      {
        when: (s) => s.coinBuildings === 0 && s.cities > 2,
        say: () =>
          'Nothing anywhere that turns the day into money. We are carrying everything we own, ' +
          'which is traditional and is not a strategy.',
      },
      {
        // `roadsKnown` first, or this asks a side that cannot lay a road why
        // it has not laid one. Every other advisor in this file carries the
        // same guard, and a test sweeps all of them for it.
        when: (s) => s.roadsKnown && s.unlinkedGoldCities > 0,
        say: (s) =>
          `${sentence(count(s.unlinkedGoldCities, 'counting-house'))} with no road to anywhere. ` +
          'A route that nobody can walk is a column of noughts.',
      },
      {
        when: (s) => s.gold > 300,
        say: (s) =>
          `${sentence(count(s.gold, 'coin'))} sitting still. Recruiting is cheaper. Building ` +
          'from nothing is safer. Pick your risk, but pick one.',
      },
      {
        when: (s) => s.routeGold > 0,
        say: (s) =>
          `The roads bring in ${count(s.routeGold, 'coin')} a turn. Nobody had to be talked ` +
          'into any of it, which makes it my favourite line in the book.',
      },
    ],
    retorts: {},
    idle: [
      'Recruiting is cheaper. Building from nothing is safer. Pick your risk.',
      'Everything in this ledger was somebody else’s first. That is not a confession, it is a ' +
        'supply chain.',
      'The books balance. They balance in a slightly unusual way, but they balance.',
    ],
  },
];

/**
 * Everybody, in table order.
 *
 * Section 147 added the Wandering Folk, who had **no entry here at all** --
 * `advisorsFor` returned nothing for them and the panel opened blank. The
 * list is still written out, because each faction's set is a `const` in this
 * file and there is nothing to derive it from; the test that catches the next
 * omission sweeps `FACTION_IDS` instead.
 */
/**
 * The Unbound's six. Section 152.
 *
 * `UNBOUND_PLAN.md` gives all six their role, their appearance and a sample
 * line, and the sample lines are used as idle lines rather than paraphrased --
 * they are the register, and the register is the whole character: **flat,
 * clinical, and faintly bureaucratic about being dead.** Nobody on this
 * council raises their voice, because nothing on it has anything left to be
 * urgent about.
 *
 * Which makes them the opposite problem to write. The other four councils are
 * funny because somebody is exercised about something: the Knight-Marshal
 * wants walls, the Ledger-Thane wants nothing spent, the Reclaimer counts
 * people as stock. These six are funny because **nobody is exercised about
 * anything** -- a town has stopped working and that is a matter for the
 * minutes. So the concerns are ordered the way an in-tray is, and the joke is
 * in what each of them considers somebody else's department.
 *
 * The Effigy is the exception the bible asks for out loud: *"the only advisor
 * who sounds like an ordinary person, because it's the only one who is, in any
 * conventional sense, still a thing rather than a presence."* It is also the
 * only one of the six that can be permanently killed, which is not a
 * coincidence and is never said.
 */
const UNBOUND: AdvisorDef[] = [
  {
    id: 'guardian',
    name: 'The Guardian',
    role: 'military',
    faction: 'unbound',
    blurb:
      'A Yaksha, arms crossed, a faint glow along a coiled weapon. Treats casualties as ' +
      'temporary administrative matters, because for this army they usually are.',
    concerns: [
      {
        when: (s) => s.undefended > 0,
        about: 'war',
        say: (s) =>
          `${sentence(count(s.undefended, 'town'))} with nobody standing in ${
            s.undefended === 1 ? 'it' : 'them'
          }. A town cannot disperse and reform. Everybody remembers that on the morning it ` +
          'stops being theoretical.',
      },
      {
        when: (s) => s.army === 0 && s.enemiesSeen > 0,
        // Tagged `the-dead` rather than `war`, which is what it is actually
        // about: *neither fact is permanent* is this council's whole position,
        // and it is the line the Binder and the Effigy both answer. A retort
        // about a subject nobody raises can never be heard -- there is a test
        // for that, and it caught both of theirs.
        about: 'the-dead',
        say: () =>
          'Nothing of ours is in the field. Something of theirs is. Neither fact is permanent; ' +
          'the second is likelier to change on its own.',
      },
      {
        when: (s) => s.enemiesSeen > 2 && s.army < s.enemiesSeen,
        about: 'war',
        say: (s) =>
          `${sentence(count(s.enemiesSeen, 'of theirs'))} in sight against ${count(s.army, 'of ours')}. ` +
          'They will lose what they lose. We will mislay what we mislay. The ledgers are not ' +
          'comparable and I would rather not be asked to compare them.',
      },
      {
        when: (s) => s.barracks === 0 && s.cities > 2,
        about: 'war',
        say: () =>
          'Nowhere to drill anybody. It makes less difference here than it would elsewhere, ' +
          'which is not the same as none.',
      },
      {
        when: (s) => s.ending != null && s.ending.theirs,
        about: 'the-clock',
        say: (s) =>
          `Somebody else's arrangement concludes in ${toGo(s.ending!.turnsLeft)}. It is written ` +
          'to exclude us. That is a thing to be standing somewhere about.',
      },
      {
        when: (s) => s.raiders !== null && s.raiders.atTheGate,
        about: 'raiders',
        say: () =>
          'Somebody unaffiliated is at a gate. They will take what they take and leave. We have ' +
          'outlasted better-organised arrangements than theirs.',
      },
    ],
    retorts: {
      walls:
        'A wall is for something that only gets one attempt. Nothing spent on it is lost, only aimed elsewhere.',
    },
    idle: [
      'It dispersed. It will return, or it will not. Neither outcome requires further discussion.',
      'I have guarded three things. I was told what the first one was.',
      'The field is as it was. Nothing of ours has been ended, only relocated.',
    ],
  },
  {
    id: 'hearthkeeper',
    name: 'The Hearthkeeper',
    role: 'domestic',
    faction: 'unbound',
    blurb:
      'A Domovoi, small and stooped, tending an unseen hearth. Has done this job for longer than ' +
      'anyone currently listening has existed, and mentions it.',
    concerns: [
      {
        when: (s) => s.rioting > 0,
        about: 'unrest',
        say: (s) =>
          `${sentence(count(s.rioting, 'settlement'))} has stopped working. They are upset. They ` +
          'will be upset for a while and then they will not. I have seen this settlement upset ' +
          'before and I expect to see it again, and the hearth has been tended throughout.',
      },
      {
        when: (s) => s.starving > 0,
        about: 'hunger',
        say: (s) =>
          `${sentence(count(s.starving, 'settlement'))} is eating more than it grows. Most of the ` +
          'residents do not eat. The ones who do are, in my experience, the ones who mention it.',
      },
      {
        when: (s) => s.restless > 1,
        about: 'unrest',
        say: (s) =>
          `${sentence(count(s.restless, 'settlement'))} one short of stopping. I raise it now ` +
          'because raising it later would be the same sentence with a worse number in it.',
      },
      {
        when: (s) => s.rioting === 0 && !s.calmAvailable && s.cities > 2,
        about: 'unrest',
        say: (s) =>
          'Nothing we can build keeps anybody calm yet. ' +
          (s.calmNeedsAdvance
            ? `${s.calmNeedsAdvance} would change that. It has not been taken.`
            : 'That will keep.'),
      },
      {
        when: (s) => !!s.terraformKnown && (s.idleWorkers ?? 0) > 1,
        about: 'the-land',
        say: (s) =>
          `${sentence(count(s.idleWorkers ?? 0, 'of ours'))} standing about. They are not resting. ` +
          'They are waiting to be told, which is a different thing and takes just as long.',
      },
    ],
    retorts: {
      war: 'The campaign will end. The hearth will not. I only ask that somebody remembers which is which.',
    },
    idle: [
      'The hearth has been tended for longer than anyone currently present has existed. It will continue to be.',
      'They settle in. They complain about the damp. It is the damp they chose.',
      'Nothing requires attention. I will be here when something does.',
    ],
  },
  {
    id: 'binder',
    name: 'The Binder',
    role: 'diplomacy',
    faction: 'unbound',
    blurb:
      'A Jinn coiled in dark smoke, arms crossed. Every sentence sounds like a contract clause, ' +
      'because to this advisor it is one.',
    concerns: [
      {
        when: (s) => (s.peaceLeft ?? 0) > 0 && !!s.theyBroke,
        about: 'peace',
        say: () =>
          'We are at peace with a party that has broken one before. The terms are the same terms. ' +
          'Their history with terms is the matter I am raising.',
      },
      {
        when: (s) => !!s.ashamed,
        about: 'peace',
        say: () =>
          'We broke an arrangement and our own people are unhappy about it. That is the clause ' +
          'nobody reads: an arrangement binds the party that offered it too.',
      },
      {
        when: (s) => s.enemiesSeen > 0 && (s.peaceLeft ?? 0) === 0,
        about: 'war',
        say: () =>
          'No arrangement is in force and somebody is in the field. An arrangement is available. ' +
          'The terms are simple. Reading them is, as ever, recommended.',
      },
      {
        when: (s) => s.unjoinedCities > 1 && s.roadsKnown,
        about: 'money',
        say: (s) =>
          `${sentence(count(s.unjoinedCities, 'settlement'))} with no road home. A party that ` +
          'cannot be reached cannot be held to anything, including by us.',
      },
    ],
    retorts: {
      'the-dead': 'The dead are a party like any other. They are simply slower to respond.',
      walls:
        'A wall is a position taken in advance of a negotiation, and no substitute for having one.',
    },
    idle: [
      'An arrangement is available. The terms are simple. Reading them is, as ever, recommended.',
      'Every party I have bound read the terms. Several of them read them afterwards.',
      'Nothing is outstanding. There is always something outstanding. I will find it.',
    ],
  },
  {
    id: 'sigilist',
    name: 'The Sigilist',
    role: 'arcane',
    faction: 'unbound',
    blurb:
      'A spirit examining a carved sigil-tablet. Discusses its own binding and reform with the ' +
      'detachment of somebody reading a procedure out to the room.',
    concerns: [
      {
        when: (s) => s.magicUnits === 0 && s.army > 3,
        about: 'magic',
        say: () =>
          'Nothing of ours works by arrangement rather than by force. It is a serviceable army ' +
          'and an incomplete one.',
      },
      {
        when: (s) => s.rates.beakers < 3 && s.cities > 2,
        about: 'magic',
        say: () =>
          'Almost nothing is going to study. The sigil determines whether we return. It was ' +
          'worked out by somebody who was given the time to work it out.',
      },
      {
        when: (s) => s.endingRoad === 'researchable',
        about: 'the-spiral',
        say: () =>
          'The Arrangement Became Permanent can be studied now. I have read what it does. I am ' +
          'obliged to say that I have read it, and not that I recommend it.',
      },
      {
        when: (s) => s.endingRoad === 'building' || s.endingRoad === 'buildable',
        about: 'the-spiral',
        say: () =>
          'The Guest List, then the Standing Invitation, then the Spirit Party. The arrangement ' +
          'is being made permanent. I would like it minuted that permanence was not previously ' +
          'one of our properties.',
      },
      {
        when: (s) => s.researching === null,
        about: 'magic',
        say: () =>
          'Nothing is being studied. We remember the last period during which nothing was being ' +
          'studied. We remember it poorly, which is the point.',
      },
    ],
    retorts: {
      war: 'The campaign is a method. I am describing the mechanism. They are not in competition, except for the funding.',
    },
    idle: [
      'The sigil determines whether we return. We did not always have one. We remember that period poorly.',
      'Reform is reliable at present. Reliable is a figure, and the figure is not one.',
      'I am describing my own dissolution. It is the clearest example to hand.',
    ],
  },
  {
    id: 'archon',
    name: 'The Archon',
    role: 'faith',
    faction: 'unbound',
    blurb:
      'A tall figure of pale light, crown-ridge raised, both arms up. Never persuades, only ' +
      'states, because nothing has ever successfully argued with it.',
    concerns: [
      {
        when: (s) => s.dominance != null && s.dominance.theirs,
        about: 'the-clock',
        say: (s) =>
          `Somebody else holds most of the world and will be acknowledged for it in ${toGo(
            s.dominance!.turnsLeft,
          )}. Acknowledgement is administrative. I would prefer it administered here.`,
      },
      {
        when: (s) => s.deadline != null && !s.deadline.ahead,
        about: 'the-clock',
        say: (s) =>
          `${sentence(toGo(s.deadline!.turnsLeft))} remain and we are not first. This was not the ` +
          'arrangement. It will be corrected.',
      },
      {
        when: (s) => s.cities === 1 && s.turn > 20,
        about: 'expansion',
        say: () =>
          'One settlement. It was not elected. It was, in every meaningful sense, inevitable. ' +
          'There should be more of what is inevitable.',
      },
      {
        when: (s) => s.rioting > 1,
        about: 'unrest',
        say: () =>
          'Several settlements have stopped. They have not been told why they continue. I will ' +
          'tell them. It is not a discussion.',
      },
      {
        when: (s) => s.army > 8,
        about: 'war',
        say: (s) =>
          `${sentence(count(s.army, 'under arms'))}. None of them asked. That is the arrangement ` +
          'working as intended.',
      },
    ],
    retorts: {
      peace: 'An arrangement is offered where there is a question of the outcome. There is not one.',
      money: 'The treasury is a detail of the arrangement. It is not the arrangement.',
    },
    idle: [
      'It was not elected. It was, in every meaningful sense, inevitable. The rest is administrative.',
      'Nothing has ever argued with this. Several things have tried, briefly.',
      'I do not persuade. I have never needed the skill and have not acquired it.',
    ],
  },
  {
    id: 'effigy',
    name: 'The Effigy',
    role: 'trade',
    faction: 'unbound',
    blurb:
      'A small carved idol, entirely physical. The only one of the six who sounds like an ' +
      'ordinary person, being the only one who is, in any conventional sense, still a thing.',
    concerns: [
      {
        when: (s) => s.gold < 0 || (s.goldPerTurn < 0 && runway(s) < 10),
        about: 'the-treasury',
        say: (s) =>
          s.gold < 0
            ? 'We are spending money we do not have. I am aware everyone here finds that less ' +
              'alarming than I do. I would like that noted.'
            : `Losing ${-s.goldPerTurn} a turn, with ${toGo(runway(s))} before the purse is empty. ` +
              'Then things stop arriving. Things stopping is my department.',
      },
      {
        when: (s) => s.coinBuildings === 0 && s.cities > 2,
        about: 'money',
        say: () =>
          'Nothing of ours makes money. Goods moved. Goods were sold. We are not currently doing ' +
          'the second part anywhere.',
      },
      {
        when: (s) => s.unlinkedGoldCities > 0 && s.roadsKnown,
        about: 'money',
        say: (s) =>
          `${sentence(count(s.unlinkedGoldCities, 'settlement'))} with something to sell and no ` +
          'route to sell it along. The goods are real. That is the part I can speak to.',
      },
      {
        when: (s) => s.routeGold > 0 && s.rates.coin < 4,
        about: 'money',
        say: (s) =>
          `The routes pay ${s.routeGold} a turn and almost nothing is set aside to collect on ` +
          'them. I am aware this is a small matter. It is the small matters that have bodies.',
      },
      {
        when: (s) => s.gold > 400,
        about: 'the-treasury',
        say: (s) =>
          `${s.gold} in the purse and nothing being done with it. Money left alone does not ` +
          'improve. I have checked, over a long period.',
      },
    ],
    retorts: {
      'the-dead':
        'Everyone here talks about returning. I will not be returning. I would like the accounts kept accordingly.',
      war: 'A campaign is goods leaving and not being paid for. I say that without objecting. It is simply the entry.',
    },
    idle: [
      'Goods moved. Goods were sold. This part, at least, works the way it always has.',
      'I am the only one in this room who can be broken. It does focus the accounting.',
      'Nothing outstanding. The books balance, and I did them myself, with hands.',
    ],
  },
];

export const ADVISORS: AdvisorDef[] = [...KINGDOM, ...HORDE, ...HIVE, ...WANDERING, ...UNBOUND];

export function advisorsFor(faction: FactionId): AdvisorDef[] {
  return ADVISORS.filter((a) => a.faction === faction);
}

/**
 * What this advisor has to say right now.
 *
 * Falls through their concerns in order and takes the first that applies, so
 * the ordering *is* the character. Nothing applying means an idle line, chosen
 * by turn rather than at random so that opening the panel twice on the same
 * turn does not get two different opinions out of the same person.
 */
export function advisorLine(
  advisor: AdvisorDef,
  s: Situation,
  /**
   * The line the room has decided this one is giving, from `councilConcerns`.
   *
   * Passed in rather than looked up again, because it was looked up again --
   * the crisis screen redirected the *bubble mark* and then printed whatever
   * this function found on its own, so the Quartermaster was marked as talking
   * about the treasury and said the clock. Reported from play, twice: once as
   * the original bug and once as this.
   */
  chosen?: Concern | null,
): string {
  if (chosen) return sentence(chosen.say(s));
  for (const concern of advisor.concerns) {
    if (concern.when(s)) return sentence(concern.say(s));
  }
  return sentence(advisor.idle[s.turn % advisor.idle.length]);
}

/**
 * Start the line with a capital.
 *
 * Spelling numbers out put words like "one" and "no" at the front of a
 * sentence, and "one city rioting, boss" reads as a fragment somebody
 * interrupted. Done here rather than in every line, since the first word is
 * only known once the number has been chosen.
 */
function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
