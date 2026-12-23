import { describe, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { reportName } from './reportname';
import { estimate, HELD_OUT_BASES, NEW_GAME, playGame, seedSet, TUNED_BASES } from './sweep';
import { reportStamp } from './stamp';
import { control } from './control';
import { WANT_TRACE } from '../src/ai/wants';
import { SPY, SPY_TRACE, readsBy, resetSpyCoverage, resetSpyWants, townsCovered } from '../src/sim/spying';
import { HIVEKIN } from '../src/sim/hivekin';
import {
  DOUBLE_TRACE,
  couldBeOffered,
  doublesAvailable,
  episodeCount,
  longestEpisode,
  noteDoubleEpisodes,
  resetDoubleEpisodes,
  resetDoubleTrace,
  sidesOffered,
} from '../src/sim/double';
import { NAVAL_TRACE } from '../src/ai/naval';
import { unitType } from '../src/model/units';
import { hasFlag } from '../src/sim/rules';
import type { GameState } from '../src/model/types';

/**
 * Section 193: **why the sides with the dead gold field one agent.**
 *
 * Section 154's item 1 has had two sinks built for it -- turning a soldier
 * (136) and buying a town (184) -- and section 183 measured why neither
 * reaches the sides that hoard: **both need an agent abroad, and the hoarders
 * do not go abroad.** Agents a game, with the purse beside it:
 *
 * | side | agents | gold |
 * |---|---|---|
 * | human | 3.21 | 716 |
 * | orc | 2.71 | 119 |
 * | hivekin | 1.38 | **490** |
 * | unbound | 1.29 | **356** |
 * | wandering | 1.17 | **376** |
 *
 * `SPY.aiWants` is **2**, so the three hoarders sit *below the want*, which
 * means this is not a side choosing something else over an agent. Four things
 * could produce it, and they want opposite fixes:
 *
 * 1. **The advance.** Every faction's cheap agent arrives on one 60-beaker
 *    advance, `someone-elses-business` (prereq `mapmaking`), and
 *    `buildOptions` offers only `unlockedUnits`. The hoarders know 13 to 19
 *    advances against the Kingdom's 28 to 30 (section 192's table), so they
 *    may simply not have it, or have it with no game left to use it.
 * 2. **The yard.** The want sits at step 2b, after the garrison and the
 *    settler, so a one-town side may answer it only when those two are quiet.
 * 3. **Built and killed.** `agents` in 183 is a count at the *end*. A side
 *    that builds three and loses three reads the same as a side that built
 *    one, and section 186 was caught by exactly this distinction in the
 *    settler column.
 * 4. **The want is met.** `have` counts every spy the side holds, so a side
 *    that keeps two at home reads as satisfied while having nobody abroad.
 *
 * `WANT_TRACE` separates 1 and 2 from 4: a want that was live and could not be
 * answered is tagged `blocked`, which for the spy means the advance is not
 * known. Following agents by unit id separates 3. And **the turn the advance
 * lands, against the turn the game ends**, is the figure this is really for:
 * an advance known on turn 240 of a 250-turn game is not a sink.
 *
 * No rule changes here. `WANT_TRACE` is pinned off in `control()`.
 */

declare const process: { env: Record<string, string | undefined> };

/** The one advance every faction's cheap agent arrives on. */
const SPY_TECH = 'someone-elses-business';

interface Side {
  faction: string;
  /** Turn the agent advance was learned, or -1. */
  knewOn: number;
  /** Agents held when it was learned -- always 0 unless something else gives one. */
  goldWhenKnew: number;
  built: number;
  lost: number;
  peak: number;
  atEnd: number;
  goldAtEnd: number;
  /** Turn this side stopped having cities, or -1. */
  goneOn: number;
  /** Turns between learning the advance and the game ending. */
  turnsWith: number;
  /** First turn an agent of this side stood more than `homeReach` from home. */
  firstAbroad: number;
  techs: number;
  /**
   * Section 194: the turn the `turning` flag arrived, or -1.
   *
   * **The second door, and the one that is actually shut.** Both sinks test
   * `hasFlag(player, 'turning')` -- `canBuyTown` in bribery.ts and `canTurn`
   * in turning.ts -- and that flag comes from `everyone-has-a-price`, 110
   * beakers behind the agent advance and 19th to 21st of the same priority
   * lists. So an agent abroad is necessary and not sufficient, which is the
   * only reading that fits a probe where reach doubled and the purse did not
   * move. Counted rather than argued, because a zero explains nothing.
   */
  turningOn: number;
  /** Section 210: distinct towns this side read at least once, all game. */
  covered: number;
  /** Section 210: successful reads this side made, coverage's numerator. */
  reads: number;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const share = (xs: boolean[]) => (xs.length ? Math.round((xs.filter(Boolean).length / xs.length) * 100) : 0);
const f1 = (n: number) => n.toFixed(1);

describe('agents', () => {
  it('asks why the hoarding sides field one agent', () => {
    control();
    WANT_TRACE.on = true;
    const raiders = process.env.PROBE_RAIDERS === '1';
    // Section 194 asks this probe the follow-up question it was built for: the
    // sweep says the rule changes every game and drains no purse, so the thing
    // to know is whether the advance arrives and an agent follows it. Runnable
    // with the rule on for that reason.
    const researching = process.env.PROBE_AGENT_RESEARCH === '1';
    if (researching) SPY.aiResearches = true;
    // Section 195 asks the same question of the lever that moves the pair
    // together, because the sweep cannot answer it: at `aiListAt` 10 the Hive
    // ends 80 gold poorer with its cities, population, units, advances, route
    // income, tribute and towns bought all unmoved. Four of the game's six
    // gold sinks have no column in the sweep, so this is the only instrument
    // that can name the one that took it.
    const listAtEnv = process.env.PROBE_LIST_AT;
    const listAt = listAtEnv === undefined ? null : Number(listAtEnv);
    if (listAt !== null) SPY.aiListAt = listAt;
    // Section 198's first read, and the one the sweep cannot give: the fix is
    // a filter on what the agent *wants*, and the thing it claims to remove is
    // `turnStuck`, which only this probe counts. 197 measured the two halves
    // of that counter -- ring-full 11%/40%, no route 89%/60% -- and 98% of the
    // routing failures on both seed sets were a town on another landmass. So
    // this arm should drop `turnStuck` by roughly the off-land share plus the
    // water part of ring-full, and if it does not, the filter is not doing
    // what the section says and no sweep column would mean anything.
    const reachable = process.env.PROBE_REACHABLE === '1';
    if (reachable) SPY.reachableWants = true;
    // Section 199: and what it does with the turns the filter freed, which is
    // the question 198 answered badly -- 1,499 of 1,599 went to standing
    // still. Implies the filter, because without it `turnNoTarget` is zero on
    // both seed sets and the branch cannot fire at all.
    const comesHome = process.env.PROBE_COMES_HOME === '1';
    if (comesHome) {
      SPY.reachableWants = true;
      SPY.comesHome = true;
    }
    // Section 209: and the destination 208 left as the only one standing. Also
    // implies the filter, for the reason 198 gave and 209 repeats: without it
    // the stalest town in the world wins the sort from across an ocean and
    // every agent queues for a hull on turn one.
    const crosses = process.env.PROBE_CROSSES === '1';
    if (crosses) {
      SPY.reachableWants = true;
      SPY.crosses = true;
    }
    // Section 210: the pair that prices the walk. Moved together because they
    // are the same question asked from two ends -- `travelWeight` is what a
    // tile of walking costs in the sort, `remembers` is how soon a town is
    // worth walking to again -- and 209's census put ten turns of walking
    // behind every town read, on all four of its arms and both seed sets.
    //
    // **A paired arm answers "does the pair matter", not "which of them did
    // it".** That is deliberate and it is the cheap question; a 2x2 is four
    // probe arms a seed set and nobody should pay for it before the pair has
    // shown it moves anything at all.
    // Section 212: 198's third option, and the only one of its three that does
    // not spend the stranded turn somewhere. `PROBE_STRANDED` is how many
    // agents a side wants when it can reach nobody -- 1 keeps the home watch,
    // 0 says an agent with nowhere to walk is thirty shields of nothing.
    //
    // **It does not imply the filter**, unlike `comesHome` and `crosses`.
    // Those two are branches inside `actSpy` and cannot fire until
    // `reachableWants` makes the candidate list empty; this one asks
    // `anyApproachable` directly, from the build planner, so the chooser is
    // left exactly as it ships. That isolates the hammers from any change to
    // where the agents that *do* exist choose to walk.
    const stranded = process.env.PROBE_STRANDED;
    if (stranded !== undefined) SPY.strandedWants = Number(stranded);
    const travel = process.env.PROBE_TRAVEL;
    if (travel !== undefined) SPY.travelWeight = Number(travel);
    const memory = process.env.PROBE_REMEMBERS;
    if (memory !== undefined) SPY.remembers = Number(memory);
    if (raiders) NEW_GAME.barbarians = true;
    const held = process.env.PROBE_SEEDS === 'held-out';
    const which = held ? 'held-out' : 'tuned';
    const perBase = Number(process.env.PROBE_PER_BASE ?? 6);
    const seeds = seedSet(which, held ? HELD_OUT_BASES : TUNED_BASES, perBase).seeds;

    // The house estimate on line one, as `spyprobe` prints it. Quoted rather
    // than computed: nine runs of this probe is the kind of bill that should
    // be read off the harness and never off arithmetic.
    console.log(
      `${estimate(seeds.length)} -- agents, ${which}${researching ? ', researching' : ''}${
        listAt === null ? '' : `, listAt ${listAt}`
      }${reachable && !comesHome && !crosses ? ', reachable' : ''}${
        comesHome ? ', comesHome' : ''
      }${crosses ? ', crosses' : ''}` +
        `${travel === undefined ? '' : `, travelWeight ${SPY.travelWeight}`}` +
        `${memory === undefined ? '' : `, remembers ${SPY.remembers}`}` +
        `${stranded === undefined ? '' : `, strandedWants ${stranded}`}`,
    );

    const rows: Side[] = [];
    /**
     * Section 194: what the two sinks were actually *attempted*.
     *
     * `SPY_TRACE` counts these for every side at once, so this cannot be
     * attributed to a faction -- and it does not need to be. The question it
     * settles is whether an agent that is abroad, with the licence in hand,
     * ever reaches the branch at all: an offer made and refused is a priced
     * risk, an offer never made is a gate further up. Both sinks, because
     * buying a town (184) and turning a soldier (136) sit on the same ladder
     * in `actSpy` behind sabotage.
     */
    const sinks = { townOffers: 0, townsBought: 0, townRefused: 0, townGold: 0, offers: 0, offersTaken: 0, offersRefused: 0, soldierGold: 0 };
    /**
     * Section 196: what the one agent abroad did with each of its turns.
     *
     * The ladder in `actSpy` is wreck, buy a town, turn a soldier, incite,
     * gossip, read, sweep, walk -- **one rung per turn, one agent abroad per
     * side**, chosen by seniority. So a side's whole capacity to spend gold is
     * one purchase a turn, on a turn when nothing above it fires, and the
     * question section 195 left is how many turns the rungs above the two
     * sinks are taking. Four of these were counted nowhere until now.
     */
    const census: Record<string, number> = {};
    const CENSUS: [string, keyof typeof SPY_TRACE][] = [
      ['wrecked works', 'turnWrecked'],
      ['**bought a town**', 'turnBought'],
      ['**turned a soldier**', 'turnTurned'],
      ['incited a town', 'turnIncited'],
      ['asked around', 'turnGossiped'],
      ['read a town', 'turnRead'],
      ['could not get there', 'turnStuck'],
      ['nowhere to go', 'turnNoTarget'],
      ['walked', 'turnWalked'],
    ];
    /**
     * `turnFresh` is **not** one of these, and that is the one trap in here.
     *
     * It does not `return` -- `if (canReach(unit, want)) SPY_TRACE.turnFresh++`
     * falls straight through to the disguise and the walk, so the same turn is
     * also counted as `turnWalked` or `turnStuck`. Summing it with the rest
     * inflates the denominator. It is an overlay on the walking turns ("it was
     * already standing at the town it chose"), reported on its own line.
     */
    const overlay: Record<string, number> = {};
    /**
     * Section 197: the two conditions inside `turnStuck`, and whether the
     * agent keeps re-choosing the same town it cannot reach.
     */
    const stuck = { ringFull: 0, noRoute: 0, sameWant: 0, miles: 0, repeat: 0, offLand: 0, blocked: 0, watched: 0, watchSwept: 0, watchFound: 0 };
    /** Section 209: the crossing branch, which is also an overlay on `turnNoTarget`. */
    const sea = { asked: 0, waited: 0, noHull: 0, yielded: 0, landed: 0, hulls: 0, hullsForPassage: 0 };
    /**
     * Section 212: what the build planner was asked and what it held back.
     *
     * **Yard decisions, not side-turns**: `wantedHere` runs once per city with
     * a free yard, so these do not divide by games or by turns into anything
     * meaningful. `held` is the only one that says the lever changed an
     * answer, and it is the figure that decides whether a sweep is worth
     * paying for -- 203's lever reached one agent in twenty and 207's index
     * skipped 98.9% of its comparisons, both measured at nothing for reach
     * alone.
     */
    const dry = { asked: 0, yards: 0, held: 0 };
    /** Section 211: side-turns the board offered a double, and side-turns it could have. */
    const dbl = { could: 0, of: 0, episodes: 0, sideGames: 0, sidesAble: 0, longest: 0, games: 0 };
    /** `faction|want|tag` summed over every game, from `WANT_TRACE`. */
    const wants: Record<string, number> = {};

    for (const seed of seeds) {
      for (const k of Object.keys(WANT_TRACE.counts)) delete WANT_TRACE.counts[k];
      // Everything in `SPY_TRACE`, generically, because every counter this
      // probe reads it accumulates per game below -- so one left standing
      // double-counts, and a hand-written list of them rots the moment a
      // section adds a counter.
      //
      // Section 199 is why this is a loop and not a list. The list zeroed the
      // census generically and the other fifteen keys by name; `comesHome`
      // added a sixteenth, the list did not, and the smoke run printed a share
      // of **300%** -- `stuck.watched` summing a running total across three
      // games. Every key accumulated below was in that list, so no earlier
      // figure was wrong, but only by luck of someone remembering each time.
      //
      // Safe because `SPY_TRACE` is all numbers by rule: section 197's
      // `SPY_WANTS` lives outside it for exactly this reason, since
      // `spyprobe` zeroes it generically too.
      const counters = SPY_TRACE as unknown as Record<string, number>;
      for (const k of Object.keys(counters)) counters[k] = 0;
      // Section 209's hull counter, by the same rule and for the same reason:
      // a module global nothing resets grows down the run and the last game
      // looks like a finding.
      NAVAL_TRACE.carrierCityTurns = 0;
      NAVAL_TRACE.carrierCityTurnsForPassage = 0;
      // Instrument state, keyed by unit id, so it must not cross games.
      resetSpyWants();
      // Section 210: coverage is per game too, and it is a `Record` rather
      // than a number, so the generic zeroing above cannot reach it.
      resetSpyCoverage();
      resetDoubleTrace();
      resetDoubleEpisodes();

      const sides: Record<string, Side> = {};
      /** Spy unit ids seen last look, per faction. */
      const seen: Record<string, Set<number>> = {};
      let end: GameState | null = null;

      playGame(seed, undefined, (s: GameState) => {
        end = s;
        // Section 211: availability, sampled once a side a **half-turn**.
        //
        // **Not uptake.** The rung is player-only, and there is no player in a
        // probe, so nothing here can say how often it is taken. What it says
        // is how often the board put the offer in front of somebody at all,
        // asked without the movement gate for the reason `doublesAvailable`
        // gives. `playGame` calls this after every half-turn, so the unit here
        // is a side-half-turn and not a side-turn -- naming it the other thing
        // would halve the rate and be a column named for the wrong field. A player searching deliberately will beat an AI searching
        // incidentally, so this is a floor under a player's chances and must
        // never be quoted as a player's rate.
        for (const p of s.players) {
          if (p.barbarian) continue;
          if (couldBeOffered(s, p.id)) {
            DOUBLE_TRACE.couldHaveOf++;
            if (doublesAvailable(s, p.id, true) > 0) DOUBLE_TRACE.couldHave++;
            noteDoubleEpisodes(s, p.id);
          }
        }
        for (const p of s.players) {
          if (p.barbarian) continue;
          const f = p.faction as string;
          const side = (sides[f] ??= {
            faction: f,
            knewOn: -1,
            goldWhenKnew: -1,
            built: 0,
            lost: 0,
            peak: 0,
            atEnd: 0,
            goldAtEnd: 0,
            goneOn: -1,
            turnsWith: 0,
            firstAbroad: -1,
            techs: 0,
            turningOn: -1,
            covered: 0,
            reads: 0,
          });

          if (side.knewOn < 0 && p.techs.includes(SPY_TECH)) {
            side.knewOn = s.turn;
            side.goldWhenKnew = p.gold;
          }
          if (side.turningOn < 0 && hasFlag(p, 'turning')) side.turningOn = s.turn;

          const mine = s.units.filter((u) => u.owner === p.id && unitType(u.type).spy);
          const ids = new Set(mine.map((u) => u.id));
          const was = (seen[f] ??= new Set());
          for (const id of ids) if (!was.has(id)) side.built += 1;
          for (const id of was) if (!ids.has(id)) side.lost += 1;
          seen[f] = ids;
          if (ids.size > side.peak) side.peak = ids.size;

          // Abroad: further from any of our own towns than the watcher's reach,
          // which is the division `actSpy` itself makes between the first agent
          // and the rest.
          if (side.firstAbroad < 0) {
            const ours = s.cities.filter((c) => c.owner === p.id);
            const out = mine.some(
              (u) =>
                ours.length > 0 &&
                Math.min(
                  ...ours.map((c) => Math.max(Math.abs(c.x - u.x), Math.abs(c.y - u.y))),
                ) > SPY.homeReach,
            );
            if (out) side.firstAbroad = s.turn;
          }

          const cities = s.cities.filter((c) => c.owner === p.id).length;
          if (cities === 0 && side.goneOn < 0 && s.turn > 1) side.goneOn = s.turn;
          if (cities > 0) side.goneOn = -1;
        }
      });

      const last = end as GameState | null;
      for (const side of Object.values(sides)) {
        const p = last?.players.find((q) => (q.faction as string) === side.faction);
        side.atEnd = last ? last.units.filter((u) => u.owner === p?.id && unitType(u.type).spy).length : 0;
        side.goldAtEnd = p?.gold ?? 0;
        side.techs = p?.techs.length ?? 0;
        side.turnsWith = side.knewOn < 0 ? 0 : (last?.turn ?? 0) - side.knewOn;
        side.covered = p === undefined ? 0 : townsCovered(p.id);
        side.reads = p === undefined ? 0 : readsBy(p.id);
        rows.push(side);
      }
      dbl.could += DOUBLE_TRACE.couldHave;
      dbl.of += DOUBLE_TRACE.couldHaveOf;
      dbl.episodes += episodeCount();
      dbl.sideGames += sidesOffered();
      dbl.longest = Math.max(dbl.longest, longestEpisode());
      dbl.games++;
      dbl.sidesAble += (end as GameState | null)?.players.filter((p) => !p.barbarian).length ?? 0;
      for (const [k, v] of Object.entries(WANT_TRACE.counts)) wants[k] = (wants[k] ?? 0) + v;
      sinks.townOffers += SPY_TRACE.townOffers;
      sinks.townsBought += SPY_TRACE.townsBought;
      sinks.townRefused += SPY_TRACE.townOffersRefused;
      sinks.townGold += SPY_TRACE.goldSpentOnTowns;
      sinks.offers += SPY_TRACE.offers;
      sinks.offersTaken += SPY_TRACE.offersTaken;
      sinks.offersRefused += SPY_TRACE.offersRefused;
      sinks.soldierGold += SPY_TRACE.goldSpentBuying;
      for (const [, key] of CENSUS) {
        census[key] = (census[key] ?? 0) + (SPY_TRACE[key] as number);
      }
      overlay.turnFresh = (overlay.turnFresh ?? 0) + SPY_TRACE.turnFresh;
      stuck.ringFull += SPY_TRACE.turnRingFull;
      stuck.noRoute += SPY_TRACE.turnNoRoute;
      stuck.sameWant += SPY_TRACE.stuckSameWant;
      stuck.miles += SPY_TRACE.stuckMiles;
      stuck.repeat += SPY_TRACE.wantRepeat;
      stuck.offLand += SPY_TRACE.noRouteOffLand;
      stuck.blocked += SPY_TRACE.noRouteBlocked;
      stuck.watched += SPY_TRACE.noTargetWatched;
      stuck.watchSwept += SPY_TRACE.noTargetSwept;
      stuck.watchFound += SPY_TRACE.noTargetFound;
      sea.asked += SPY_TRACE.crossAsked;
      sea.waited += SPY_TRACE.crossWaited;
      sea.noHull += SPY_TRACE.crossNoHull;
      sea.yielded += SPY_TRACE.crossYielded;
      sea.landed += SPY_TRACE.crossLanded;
      dry.asked += SPY_TRACE.strandedAsked;
      dry.yards += SPY_TRACE.strandedYards;
      dry.held += SPY_TRACE.strandedHeld;
      sea.hulls += NAVAL_TRACE.carrierCityTurns;
      sea.hullsForPassage += NAVAL_TRACE.carrierCityTurnsForPassage;
    }

    const sides = [...new Set(rows.map((r) => r.faction))];
    const out: string[] = [];
    out.push(
      `# why the hoarding sides field one agent, ${which} (${seeds.length} games)` +
        (researching ? ', **with `SPY.aiResearches` on**' : '') +
        (listAt === null ? '' : `, **with \`SPY.aiListAt\` at ${listAt}**`) +
        (reachable && !comesHome ? ', **with `SPY.reachableWants` on**' : '') +
        (comesHome ? ', **with `SPY.reachableWants` and `SPY.comesHome` on**' : ''),
    );
    out.push('');
    // Section 201's stamp, arriving here at last. Everything sections 196
    // through 199 argued came out of these nine reports, and not one of them
    // said which game it described -- which is how 199 came to quote a rate
    // that was seven-fold wrong, for three weeks. The paths are what would
    // invalidate the figures below: the rules this probe sets levers on, the
    // AI that spends the agent's turns, and the harness that makes the maps.
    out.push(
      reportStamp(`${seeds.length} games, ${which} seeds`, [
        'src/sim/spying.ts',
        'src/ai/ai.ts',
        'src/ai/wants.ts',
        'src/sim/unseen.ts',
        'tools/sweep.ts',
      ]),
    );
    out.push('');
    out.push(
      'Every faction\'s cheap agent arrives on one 60-beaker advance, ' +
        `\`${SPY_TECH}\`, and \`buildOptions\` offers only \`unlockedUnits\`. ` +
        `\`SPY.aiWants\` is **${SPY.aiWants}** and \`SPY.abroad\` is ` +
        `**${SPY.abroad}**.`,
    );
    out.push('');
    out.push(
      '**Two things to read this against.** The latecomers arrive clear of ' +
        'everybody\'s towns when `HIVEKIN.clearOfCountsHive` is on, which it ' +
        `**${HIVEKIN.clearOfCountsHive ? 'is' : 'is not'}** here -- so their ` +
        'columns are the ' +
        `${HIVEKIN.clearOfCountsHive ? 'longer lives section 192 shipped' : 'old, shorter lives'}` +
        ', and the three hoarders this is about are the Hive, the Unbound and ' +
        'the Wandering Folk, only one of which 192 leaves alone. And in the want ' +
        'table below, a row with **0 `live`** is a want this faction can never ' +
        'be offered at all (the Burrower is a Hive caste, the exorcist needs an ' +
        'Unbound to face), which is a different thing from an advance arriving ' +
        'late -- `blocked` counts both, and only a row with some `live` in it is ' +
        'about timing.',
    );
    out.push('');
    out.push('## the advance, which is the thing this probe is for');
    out.push('');
    out.push('| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |');
    out.push('|---|---|---|---|---|---|');
    for (const f of sides) {
      const rs = rows.filter((r) => r.faction === f);
      const knew = rs.filter((r) => r.knewOn >= 0);
      out.push(
        `| ${f} | **${share(rs.map((r) => r.knewOn >= 0))}%** | ` +
          `${knew.length ? `${f1(mean(knew.map((r) => r.knewOn)))} / ${median(knew.map((r) => r.knewOn))}` : '--'} | ` +
          `${knew.length ? f1(mean(knew.map((r) => r.turnsWith))) : '--'} | ` +
          `${f1(mean(rs.map((r) => r.techs)))} | ${f1(mean(rs.map((r) => r.goldAtEnd)))} |`,
      );
    }
    out.push('');
    out.push('## agents built, lost, and held');
    out.push('');
    out.push('| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |');
    out.push('|---|---|---|---|---|---|---|');
    for (const f of sides) {
      const rs = rows.filter((r) => r.faction === f);
      const ab = rs.filter((r) => r.firstAbroad >= 0);
      out.push(
        `| ${f} | ${f1(mean(rs.map((r) => r.built)))} | ${f1(mean(rs.map((r) => r.lost)))} | ` +
          `${f1(mean(rs.map((r) => r.peak)))} | ${f1(mean(rs.map((r) => r.atEnd)))} | ` +
          `**${share(rs.map((r) => r.firstAbroad >= 0))}%** | ` +
          `${ab.length ? f1(mean(ab.map((r) => r.firstAbroad))) : '--'} |`,
      );
    }
    out.push('');
    out.push('## was the offer ever on the table');
    out.push('');
    out.push(
      'Section 211, and **availability rather than uptake**. The double is ' +
        'player-only, and a probe has no player, so nothing here says how often ' +
        'it is taken. It says how often the board put an uncovered enemy agent ' +
        "next to one of a side's own, asked once a side a **half-turn** and " +
        'without the ' +
        'movement gate -- a probe looks at one fixed moment and a unit that has ' +
        'already moved would read as no opportunity. The denominator is ' +
        'side-half-turns where that side **had an agent and the advance**, because a ' +
        'side that could never ask did not decline.',
    );
    out.push('');
    out.push(
      `Side-half-turns the offer was on the table: **${dbl.could}** of ${dbl.of} ` +
        `(**${dbl.of === 0 ? '--' : ((100 * dbl.could) / dbl.of).toFixed(1)}%**).`,
    );
    out.push('');
    out.push(
      dbl.could === 0
        ? '**Zero, which decides it.** The board never arranged the situation in ' +
            'these games, so a rung that needs it is a corridor nobody walks ' +
            'down -- 203 shipped a lever with a reach of one agent in twenty and ' +
            'measured nothing for that reason alone. A player who searches on ' +
            'purpose will do better than an AI that does not, so this is a floor ' +
            'and not a verdict on the player. But a floor of nothing is a floor.'
        : 'A player searching deliberately beats an AI searching incidentally, ' +
            'so read this as a **floor** under a player\'s chances and never as ' +
            "a player's rate.",
    );
    out.push('');
    out.push(
      `Distinct pairings that stood at least once: **${dbl.episodes}** over ` +
        `${dbl.games} games (**${(dbl.episodes / Math.max(1, dbl.games)).toFixed(1)}** a game). ` +
        `Side-games with at least one offer: **${dbl.sideGames}** of ${dbl.sidesAble} ` +
        `(**${dbl.sidesAble === 0 ? '--' : ((100 * dbl.sideGames) / dbl.sidesAble).toFixed(0)}%**). ` +
        `Longest a single pairing stood: **${dbl.longest}** half-turns.`,
    );
    out.push('');
    out.push(
      '**This is the reading the half-turn rate could not give.** A pairing ' +
        'keyed `buyer|spy|target` counts once however long the two stand there, ' +
        'so `longest` is what says which way to read the rate above: near 1 and ' +
        'those were separate chances, large and it was one standoff counted over ' +
        'and over. **Side-games is the number that matters to a player** -- not ' +
        'how often the offer stood, but whether it ever stood at all in a game, ' +
        'which is the only form of the question a player meets.',
    );
    out.push('');
    out.push('## how much of the map, as against how many reports');
    out.push('');
    out.push(
      'Section 210. `read a town` in the census counts **reports**, and a side ' +
        'that re-reads the two towns next door all game scores well on it while ' +
        'knowing almost nothing. `covered` is distinct towns read at least ' +
        'once; `per town` is reports divided by that, so **1.0 is a side that ' +
        'never went back and a large number is a side that never went ' +
        'anywhere**. This is the column `SPY.travelWeight` moves and the one ' +
        'that was missing when 209 proposed moving it.',
    );
    out.push('');
    out.push('| side | reports | towns covered | per town |');
    out.push('|---|---|---|---|');
    for (const f of sides) {
      const rs = rows.filter((r) => r.faction === f);
      const reports = mean(rs.map((r) => r.reads));
      const cov = mean(rs.map((r) => r.covered));
      out.push(
        `| ${f} | ${f1(reports)} | ${f1(cov)} | ${cov === 0 ? '--' : f1(reports / cov)} |`,
      );
    }
    out.push('');
    out.push('## the licence to spend, which is the second door');
    out.push('');
    out.push(
      "Both sinks test `hasFlag(player, 'turning')`, from " +
        '`everyone-has-a-price` -- 110 beakers behind the agent advance, and ' +
        '19th to 21st of the same lists. An agent abroad without this flag ' +
        'cannot buy a town or turn a soldier, whatever it is standing next to.',
    );
    out.push('');
    out.push('| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |');
    out.push('|---|---|---|---|---|');
    for (const f of sides) {
      const rs = rows.filter((r) => r.faction === f);
      const got = rs.filter((r) => r.turningOn >= 0);
      out.push(
        `| ${f} | ${share(rs.map((r) => r.knewOn >= 0))}% | ` +
          `**${share(rs.map((r) => r.turningOn >= 0))}%** | ` +
          `${got.length ? `${f1(mean(got.map((r) => r.turningOn)))} / ${median(got.map((r) => r.turningOn))}` : '--'} | ` +
          `${got.length ? f1(mean(got.map((r) => (r.turnsWith > 0 ? r.knewOn + r.turnsWith - r.turningOn : 0)))) : '--'} |`,
      );
    }
    out.push('');
    out.push('## and what the sinks were actually asked for');
    out.push('');
    out.push(
      'Every side together, not per faction, because `SPY_TRACE` is one set of ' +
        'counters. **An offer refused is a priced risk; an offer never made is ' +
        'a gate further up**, and that is the distinction this table exists ' +
        'for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.',
    );
    out.push('');
    out.push(`| sink | attempts | taken | refused | gold spent | per game |`);
    out.push('|---|---|---|---|---|---|');
    out.push(
      `| a town (184) | ${sinks.townOffers} | ${sinks.townsBought} | ${sinks.townRefused} | ` +
        `${sinks.townGold} | ${f1(sinks.townOffers / seeds.length)} attempts |`,
    );
    out.push(
      `| a soldier (136) | ${sinks.offers} | ${sinks.offersTaken} | ${sinks.offersRefused} | ` +
        `${sinks.soldierGold} | ${f1(sinks.offers / seeds.length)} attempts |`,
    );
    out.push('');
    out.push('## what the agent abroad did with its turns');
    out.push('');
    out.push(
      `One rung per turn, up to ${SPY.abroad} agent${SPY.abroad === 1 ? '' : 's'} ` +
        'abroad a side, and the two sinks sit third ' +
        'and fourth. **This is the denominator section 195 did not have**: the ' +
        'census was written when the ladder was wreck-read-sweep-walk and the ' +
        'four rungs built on top of it were counted nowhere, so a share of it ' +
        'would have been a share of the wrong thing.',
    );
    out.push('');
    const turns = CENSUS.reduce((sum, [, k]) => sum + (census[k] ?? 0), 0);
    out.push(`| what it did | turns | per game | share |`);
    out.push('|---|---|---|---|');
    for (const [label, key] of CENSUS) {
      const n = census[key] ?? 0;
      out.push(
        `| ${label} | ${n} | ${f1(n / seeds.length)} | ` +
          `${turns === 0 ? '--' : `${Math.round((n / turns) * 100)}%`} |`,
      );
    }
    out.push(`| **all of them** | **${turns}** | **${f1(turns / seeds.length)}** | |`);
    out.push('');
    out.push(
      `Of the walking turns, **${overlay.turnFresh ?? 0}** ` +
        `(${f1((overlay.turnFresh ?? 0) / seeds.length)} a game) were spent at the ` +
        'town it had chosen, with a file too fresh to read again -- `turnFresh`, ' +
        'which does not `return` and so is also counted as walked or stuck. It is ' +
        'an overlay on the rows above, not a row of its own.',
    );
    out.push('');
    out.push('## why it could not get there');
    out.push('');
    const stuckTurns = census.turnStuck ?? 0;
    out.push(
      'Section 196 found this is the biggest single thing an agent does with ' +
        'its turns, and `turnStuck` is **two conditions wearing one counter**. ' +
        'They want opposite fixes: a full ring is the agent choosing a town it ' +
        'cannot stand beside, and no route is it choosing one it cannot get to ' +
        'at all.',
    );
    out.push('');
    out.push(`| | turns | share of stuck |`);
    out.push('|---|---|---|');
    const shareOf = (n: number) =>
      stuckTurns === 0 ? '--' : `${Math.round((n / stuckTurns) * 100)}%`;
    out.push(`| every ring tile occupied or water | ${stuck.ringFull} | ${shareOf(stuck.ringFull)} |`);
    out.push(`| a free tile, but \`routeTo\` found no way | ${stuck.noRoute} | ${shareOf(stuck.noRoute)} |`);
    out.push(`| **\`turnStuck\`, which must be their sum** | **${stuckTurns}** | ${stuck.ringFull + stuck.noRoute === stuckTurns ? 'sums' : '**DOES NOT SUM**'} |`);
    out.push(
      `| — of those, the town was on another landmass | ${stuck.offLand} | ${shareOf(stuck.offLand)} |`,
    );
    out.push(
      `| — of those, it was on ours and the path was blocked | ${stuck.blocked} | ${shareOf(stuck.blocked)} |`,
    );
    out.push('');
    out.push(
      `Of those stuck turns, **${stuck.sameWant}** (${shareOf(stuck.sameWant)}) ` +
        'chose the **same town as the turn before**, which is the difference ' +
        'between an agent that is slow and one that is stuck forever. Across ' +
        `all turns the agent re-chose its previous town ${stuck.repeat} times. ` +
        'The towns it could not reach averaged ' +
        `**${stuckTurns === 0 ? '--' : f1(stuck.miles / stuckTurns)} tiles** away.`,
    );
    out.push('');
    // Section 199: and what became of the turns the filter freed. The share is
    // of `turnNoTarget`, not of stuck turns -- it is the idle total that the
    // branch is trying to empty, and 198 measured 1,499 of 1,599 freed turns
    // landing there.
    const idle = census.turnNoTarget ?? 0;
    out.push(
      `Of the **${idle}** turns with nowhere to go, **${stuck.watched}** ` +
        `(${idle === 0 ? '--' : `${Math.round((stuck.watched / idle) * 100)}%`}) ` +
        'were spent watching our own ground instead of standing still -- ' +
        '`SPY.comesHome`. The rest are turns the agent spent doing nothing at ' +
        'all, which is what 198 left behind.',
    );
    out.push('');
    out.push(
      `Of those, **${stuck.watchSwept}** actually swept (the others were ` +
        'walking home, which takes the turn too) and they caught ' +
        `**${stuck.watchFound}** disguised or hidden agent${
          stuck.watchFound === 1 ? '' : 's'
        }. **That last number is the whole case for the section**: a sweep ` +
        'that never catches anybody is a turn wasted more tidily than before.',
    );
    out.push('');
    out.push('## and the ones that went to sea');
    out.push('');
    out.push(
      'Section 209, `SPY.crosses`. The same `turnNoTarget` denominator: these ' +
        'are idle turns the agent spent getting itself across water instead, ' +
        'asked before the home watch because 208 priced the home watch at ' +
        'nothing.',
    );
    out.push('');
    out.push('| | turns | share of idle |');
    out.push('|---|---|---|');
    const seaShare = (n: number): string => (idle === 0 ? '--' : `${Math.round((n / idle) * 100)}%`);
    out.push(`| something across the water was worth it | ${sea.asked} | ${seaShare(sea.asked)} |`);
    out.push(`| — walked to a hull, or stood by for one | ${sea.waited} | ${seaShare(sea.waited)} |`);
    out.push(`| — asked, but no hull is built yet | ${sea.noHull} | ${seaShare(sea.noHull)} |`);
    out.push(`| — stood down for a settler or another agent | ${sea.yielded} | ${seaShare(sea.yielded)} |`);
    out.push('');
    out.push('');
    out.push(
      `**City-turns answered with a carrier: ${sea.hulls}, of which ${sea.hullsForPassage} ` +
        'with somebody waiting on a shore.** Turns, **not hulls**: ' +
        '`chooseProduction` re-runs every turn for every city, so one raft ' +
        'under construction is counted once a turn until it finishes. A proxy ' +
        'for production attention and nothing more. Read it arm against arm -- ' +
        'settlers and a blind coastline ask for carriers too, and an agent ' +
        'cannot be told from a settler in it.',
    );
    out.push('');
    out.push(
      `**Put ashore on another landmass: ${sea.landed}.** That is the number ` +
        'this section lives or dies by, and the one 199 did not ask for -- it ' +
        'read a destination without reading whether anybody arrived. A large ' +
        '`asked` with a small `landed` is an agent that spends its life on a ' +
        'beach, which is worse than the standing still it replaced; the three ' +
        'rows above say which of the three ways that happened.',
    );
    if (sea.asked > 0 && sea.waited + sea.noHull + sea.yielded !== sea.asked) {
      out.push('');
      out.push(
        `**The three rows do not sum to \`asked\` (${sea.waited + sea.noHull + sea.yielded} ` +
          `against ${sea.asked}).** They are meant to partition it, so this is ` +
          'an instrument fault and not a finding.',
      );
    }
    if (stranded !== undefined) {
      out.push('');
      out.push('## section 212: the agent that was not built');
      out.push('');
      out.push(
        'Section 198 left three destinations for a stranded turn and this is ' +
          'the third: do not buy the turns. `asked` is yard decisions at which ' +
          'the rule was consulted, `stranded` the subset where no foreign town ' +
          'was reachable from any of this side\'s own ground, and `held` the ' +
          'subset of *those* where the lowered want was already met, so a build ' +
          'that `aiWants` would have made did not happen. **Yard decisions, not ' +
          'side-turns** -- a side with eight towns asks eight times a turn.',
      );
      out.push('');
      out.push('| | decisions | share of asked |');
      out.push('|---|---|---|');
      const dryShare = (n: number): string =>
        dry.asked === 0 ? '--' : `${Math.round((n / dry.asked) * 100)}%`;
      out.push(`| asked | ${dry.asked} | -- |`);
      out.push(`| nobody reachable | ${dry.yards} | ${dryShare(dry.yards)} |`);
      out.push(`| **a build held** | **${dry.held}** | ${dryShare(dry.held)} |`);
      out.push('');
      out.push(
        `**\`held\` is ${dry.held}.** It is the only column here that says the ` +
          'lever changed an answer, and it is what decides whether the sweep is ' +
          'worth paying for. A `stranded` in the hundreds with a `held` near ' +
          'zero means the sides that cannot reach anybody were never going to ' +
          'build the agent anyway -- the want was already met, or the advance ' +
          'is not known -- and there is nothing to measure. Compare it against ' +
          'the `spy` row of the want table below, whose `live` count is how ' +
          'often an agent actually was ordered.',
      );
    }
    out.push('');
    out.push('## what the standing want was doing, per decision');
    out.push('');
    out.push(
      '`blocked` is a want that was live and the yard had nothing to offer, ' +
        'which for the spy means the advance is not known. `met` is a side that ' +
        'already holds as many as it wants -- including a side holding them all at home.',
    );
    out.push('');
    out.push('| side | want | off | met | live | **blocked** | blocked share |');
    out.push('|---|---|---|---|---|---|---|');
    const ids = [...new Set(Object.keys(wants).map((k) => k.split('|')[1]))];
    for (const f of sides) {
      for (const id of ids) {
        const get = (tag: string) => wants[`${f}|${id}|${tag}`] ?? 0;
        const live = get('live');
        const blocked = get('blocked');
        if (get('off') + get('met') + live + blocked === 0) continue;
        const asked = live + blocked;
        out.push(
          `| ${f} | ${id} | ${get('off')} | ${get('met')} | ${live} | **${blocked}** | ` +
            `${asked ? Math.round((blocked / asked) * 100) : 0}% |`,
        );
      }
    }
    out.push('');
    out.push('## the games a side ended with no town, against the rest');
    out.push('');
    out.push('| side | outcome | n | knew the advance | built | gold at end |');
    out.push('|---|---|---|---|---|---|');
    for (const f of sides) {
      for (const [name, rs] of [
        ['survived', rows.filter((r) => r.faction === f && r.goneOn < 0)],
        ['gone', rows.filter((r) => r.faction === f && r.goneOn >= 0)],
      ] as [string, Side[]][]) {
        if (!rs.length) continue;
        out.push(
          `| ${f} | ${name} | ${rs.length} | ${share(rs.map((r) => r.knewOn >= 0))}% | ` +
            `${f1(mean(rs.map((r) => r.built)))} | ${f1(mean(rs.map((r) => r.goldAtEnd)))} |`,
        );
      }
    }
    out.push('');

    const report = out.join('\n');
    console.log(report);
    // A smoke run must not overwrite the real one. `spyprobe` got this guard
    // at section 201, after a three-game smoke clobbered the 24-game report
    // that two sections were citing. This probe never got it, and a
    // `PROBE_PER_BASE=1` smoke run while the stamp above was being added
    // promptly overwrote the canonical 18-game `agents.md` with three games.
    // It came back out of git, which is the only reason that was cheap.
    const arm =
      `${held ? '-held-out' : ''}${raiders ? '-raiders' : ''}` +
      `${researching ? '-researching' : ''}` +
      `${listAt === null ? '' : `-at${listAt}`}` +
      `${reachable && !comesHome && !crosses ? '-reachable' : ''}` +
      `${comesHome ? '-comeshome' : ''}${crosses ? '-crosses' : ''}` +
      `${travel === undefined ? '' : `-tw${travel}`}${memory === undefined ? '' : `-rem${memory}`}`;
    const name = reportName(`agents${arm}.md`, perBase, 6);
    writeFileSync(`tools/out/${name}`, `${report}\n`, 'utf8');
    WANT_TRACE.on = false;
  });
});
