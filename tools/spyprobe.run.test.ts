import { describe, it } from 'vitest';
declare const process: { env: Record<string, string | undefined> };
import { readFileSync, writeFileSync } from 'node:fs';
import { playerUnits } from '../src/sim/gamestate';
import { unitType } from '../src/model/units';
import { SPY, SPY_TRACE, resetSpyWants } from '../src/sim/spying';
import { UNSEEN, UNSEEN_TRACE, goesUnseen, resetUnseenTrace } from '../src/sim/unseen';
import type { GameState } from '../src/model/types';
import { estimate, playGame, seedSet, TUNED_BASES } from './sweep';
// The shipped game, not the levers as they stand. See the note in sweep.run.
import { control } from './control';

/**
 * Section 136 slice 3: does any of this ever happen?
 *
 * **The only question worth asking first**, and the one section 125 did not
 * ask. The Burrower-caste shipped, a sweep measured Sink against Burrow, and
 * the two arms came back byte-identical -- because `worth()` ranks a unit on
 * strength and price and the AI had built 0.2 diggers a game. A whole mechanic
 * measured as no mechanic at all, and the measurement was not wrong: there was
 * nothing on the board to measure.
 *
 * A spy has `attack: 0`. It is the worst soldier in every yard by every number
 * the chooser looks at. So before any sweep of espionage is believed, this
 * counts the things that have to be non-zero for such a sweep to mean
 * anything: agents built, towns read, agents caught, and reports acted on.
 *
 * A zero here is not a finding about espionage. It is a finding about the
 * instrument.
 */
interface Tally {
  /** Times an agent stood at a gate and tried. Counted as it happens. */
  attempts: number;
  read: number;
  missed: number;
  caught: number;
  swept: number;
  found: number;
  wrecks: number;
  wrecked: number;
  lostAtWorks: number;
  wreckedEndings: number;
  turnRead: number;
  turnWrecked: number;
  turnWalked: number;
  turnStuck: number;
  turnNoTarget: number;
  turnFresh: number;
  asked: number;
  incites: number;
  incitesTook: number;
  incitesCaught: number;
  offers: number;
  offersTaken: number;
  offersLater: number;
  offersRefused: number;
  goldSpentBuying: number;
  /**
   * Section 201: which gate in `searchFrom` refused, one per `continue`.
   * `gateCandidates` is the denominator and the rest partition it, finds
   * included. `sweepRefused` is outside the partition: a call that never
   * swept for want of a move.
   */
  gateCandidates: number;
  gateRange: number;
  gateKnown: number;
  gatePlain: number;
  gateUnseen: number;
  gateOdds: number;
  sweepRefused: number;
  /** Section 184: offers for a whole town, towns bought, and what that cost. */
  townOffers: number;
  townsBought: number;
  townOffersRefused: number;
  goldSpentOnTowns: number;
  /** Distinct towns ever filed. A floor on reads, not a count of them. */
  filed: number;
  /** Agents still alive at the end -- the rest were caught out and killed. */
  lived: number;
}

function tallyOf(state: GameState): Tally {
  const t: Tally = {
    attempts: SPY_TRACE.attempts,
    read: SPY_TRACE.read,
    missed: SPY_TRACE.missed,
    caught: SPY_TRACE.caught,
    swept: SPY_TRACE.swept,
    found: SPY_TRACE.found,
    wrecks: SPY_TRACE.wrecks,
    wrecked: SPY_TRACE.wrecked,
    lostAtWorks: SPY_TRACE.lostAtWorks,
    wreckedEndings: SPY_TRACE.wreckedEndings,
    turnRead: SPY_TRACE.turnRead,
    turnWrecked: SPY_TRACE.turnWrecked,
    turnWalked: SPY_TRACE.turnWalked,
    turnStuck: SPY_TRACE.turnStuck,
    turnNoTarget: SPY_TRACE.turnNoTarget,
    turnFresh: SPY_TRACE.turnFresh,
    asked: SPY_TRACE.asked,
    incites: SPY_TRACE.incites,
    incitesTook: SPY_TRACE.incitesTook,
    incitesCaught: SPY_TRACE.incitesCaught,
    offers: SPY_TRACE.offers,
    offersTaken: SPY_TRACE.offersTaken,
    offersLater: SPY_TRACE.offersLater,
    offersRefused: SPY_TRACE.offersRefused,
    goldSpentBuying: SPY_TRACE.goldSpentBuying,
    gateCandidates: SPY_TRACE.gateCandidates,
    gateRange: SPY_TRACE.gateRange,
    gateKnown: SPY_TRACE.gateKnown,
    gatePlain: SPY_TRACE.gatePlain,
    gateUnseen: SPY_TRACE.gateUnseen,
    gateOdds: SPY_TRACE.gateOdds,
    sweepRefused: SPY_TRACE.sweepRefused,
    townOffers: SPY_TRACE.townOffers,
    townsBought: SPY_TRACE.townsBought,
    townOffersRefused: SPY_TRACE.townOffersRefused,
    goldSpentOnTowns: SPY_TRACE.goldSpentOnTowns,
    filed: 0,
    lived: 0,
  };
  for (const p of state.players) {
    if (p.barbarian) continue;
    // Keyed by city, so an agent that read one gate forty times files one
    // entry. Kept as a cross-check on the counters, never as the measurement.
    t.filed += Object.keys(p.readings ?? {}).length;
    t.lived += playerUnits(state, p.id).filter((u) => unitType(u.type).spy).length;
  }
  return t;
}

describe('is espionage ever on the board', () => {
  it('counts agents, readings and incidents across a set of games', () => {
    control();
    const lines: string[] = [];
    const zero = (): Tally => ({
      attempts: 0, read: 0, missed: 0, caught: 0, swept: 0, found: 0,
      wrecks: 0, wrecked: 0, lostAtWorks: 0, wreckedEndings: 0,
      turnRead: 0, turnWrecked: 0, turnWalked: 0, turnStuck: 0, turnNoTarget: 0, turnFresh: 0,
      asked: 0, incites: 0, incitesTook: 0, incitesCaught: 0, offers: 0, offersTaken: 0, offersLater: 0, offersRefused: 0, goldSpentBuying: 0,
      gateCandidates: 0, gateRange: 0, gateKnown: 0, gatePlain: 0, gateUnseen: 0, gateOdds: 0, sweepRefused: 0,
      townOffers: 0, townsBought: 0, townOffersRefused: 0, goldSpentOnTowns: 0,
      filed: 0, lived: 0,
    });
    const totals: Tally = zero();
    // Section 138: the high tier, asked the same question as everything else
    // in this file -- does it ever happen at all? A Nobody costs fifty-five
    // shields and has no attack, so it is the worst purchase in every yard by
    // an even wider margin than a Skulker, and `built: 0` here would mean any
    // sweep of UNSEEN was measuring the same game twice.
    const unseen = { ...UNSEEN_TRACE };
    for (const k of Object.keys(unseen) as (keyof typeof unseen)[]) unseen[k] = 0;
    let unseenAlive = 0;
    // Section 201: a size hook, so the partition can be checked on three
    // games before anybody pays for twenty-four. Eight a base is the real run.
    const perBase = Number(process.env.SPYPROBE_PER_BASE ?? 8);
    const seeds = seedSet('spy probe', TUNED_BASES, perBase).seeds;
    // Section 201: print the house estimate, like the sweep does.
    //
    // This probe has never said how long it takes, so the only answer
    // available was arithmetic from memory -- which is the one thing the
    // estimate exists to replace. `SECONDS_PER_GAME` is recalibrated off real
    // runs (18s, median of three 324-game sweeps) and carries its own spread.
    console.log(`Spy probe: ${estimate(seeds.length)}.`);
    // **The standing question, chased at last.** `Kingdom units` has moved in
    // all three espionage sweeps (+1.54, +1.20, +1.86) and no single story
    // covers them. Counted per side here: agents, every unit, the purse, and
    // how many soldiers were bought -- which is the only way to tell "the
    // Kingdom builds more agents" from "the Kingdom buys more soldiers".
    const perSide: Record<string, { agents: number; units: number; gold: number; bought: number }> =
      {};
    const firstAgentTurns: number[] = [];
    const knewItTurns: number[] = [];

    for (const seed of seeds) {
      // `playGame` returns an Outcome and not the board. The observer it takes
      // is handed the same state object every half-turn, so holding the last
      // one is how a probe gets to look at the game it just played.
      let last: GameState | null = null;
      // Zeroed per game, or every row would be the running total of the ones
      // before it and the last game would look like the busiest.
      for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
      resetUnseenTrace();
      // Section 197: unit ids must not answer for the previous game.
      resetSpyWants();
      // **When does an agent first exist at all?** The branch counts said the
      // agent abroad takes about ten turns in a two-hundred-and-forty-turn
      // game, which is not a unit choosing badly -- it is a unit that is
      // hardly ever on the board. Watched here rather than counted in the sim,
      // because it is a question about the game and not about the rule.
      let firstAgent = 0;
      let knewIt = 0;
      const out = playGame(seed, undefined, (s) => {
        last = s;
        if (!firstAgent && s.units.some((u) => unitType(u.type).spy)) firstAgent = s.turn;
        if (
          !knewIt &&
          s.players.some((p) => !p.barbarian && p.techs.includes('someone-elses-business'))
        ) {
          knewIt = s.turn;
        }
      });
      firstAgentTurns.push(firstAgent);
      knewItTurns.push(knewIt);
      const board = last! as GameState;
      for (const p of board.players) {
        if (p.barbarian || !p.faction) continue;
        const row = (perSide[p.faction] ??= { agents: 0, units: 0, gold: 0, bought: 0 });
        const mine = playerUnits(board, p.id);
        row.agents += mine.filter((u) => unitType(u.type).spy).length;
        row.units += mine.length;
        row.gold += p.gold;
        row.bought += mine.filter((u) => u.boughtFrom !== undefined).length;
      }
      const t = tallyOf(last!);
      for (const k of Object.keys(totals) as (keyof Tally)[]) totals[k] += t[k];
      // Section 138. Summed here because `resetUnseenTrace` runs per game, the
      // way SPY_TRACE does -- a running total would make the last game look
      // like the busiest, which is the bug the note above describes.
      for (const k of Object.keys(UNSEEN_TRACE) as (keyof typeof UNSEEN_TRACE)[]) {
        unseen[k] += UNSEEN_TRACE[k];
      }
      unseenAlive += last!.units.filter((u) => goesUnseen(u)).length;
      lines.push(
        `seed ${String(seed).padStart(9)} T${String(out.turns).padStart(4)} ` +
          `tried ${String(t.attempts).padStart(3)} | read ${String(t.read).padStart(3)} ` +
          `| quiet ${String(t.missed).padStart(3)} | caught ${String(t.caught).padStart(3)} ` +
          `| swept ${String(t.swept).padStart(3)} found ${t.found} ` +
          `| wrecks ${String(t.wrecks).padStart(2)} (${t.wrecked} done, ${t.wreckedEndings} endings, ${t.lostAtWorks} lost) ` +
          `| alive ${t.lived}`,
      );
    }

    const n = seeds.length;
    lines.push('');
    lines.push(`games                 ${n}`);
    lines.push(`readings attempted    ${(totals.attempts / n).toFixed(2)} per game`);
    lines.push(`  of which read       ${(totals.read / n).toFixed(2)}`);
    lines.push(`  quiet failures      ${(totals.missed / n).toFixed(2)}`);
    lines.push(`  caught              ${(totals.caught / n).toFixed(2)}`);
    lines.push(`distinct towns filed  ${(totals.filed / n).toFixed(2)} per game`);
    lines.push(`agents alive at end   ${(totals.lived / n).toFixed(2)} per game`);
    lines.push('');
    lines.push('per side, at the end of the game:');
    for (const [who, v] of Object.entries(perSide)) {
      lines.push(
        `  ${who.padEnd(8)} agents ${(v.agents / n).toFixed(2)}  ` +
          `all units ${(v.units / n).toFixed(1)}  gold ${(v.gold / n).toFixed(0)}  ` +
          `bought ${(v.bought / n).toFixed(2)}`,
      );
    }
    lines.push('');
    lines.push(`sweeps run            ${(totals.swept / n).toFixed(2)} per game`);
    lines.push(`  disguises seen thru ${(totals.found / n).toFixed(2)}`);
    // Section 201: and why the second number is so much smaller than the
    // first. Shares of candidates examined, because the question is where in
    // the loop a sweep stops -- and the last gate is the only one `SPY.finds`
    // can move. If the odds row is small, raising them changes nothing.
    {
      const cand = totals.gateCandidates;
      const inRange = cand - totals.gateRange;
      const sum =
        totals.gateRange + totals.gateKnown + totals.gatePlain + totals.gateUnseen + totals.gateOdds + totals.found;
      // **Two denominators, and only the second one is a diagnosis.** The
      // loop examines every foreign unit on the map for every sweep, so
      // `out of range` is mostly an artefact of that: dozens of units a
      // sweep, almost all of them far away. Reported against candidates, it
      // reads 99%+ and says nothing. The rows below it are shares of what
      // was actually **in range**, which is the number a sweep could have
      // done something about.
      const pcIn = (x: number) => (inRange === 0 ? '   --' : `${((x / inRange) * 100).toFixed(1)}%`.padStart(6));
      lines.push('');
      lines.push(`why a sweep stops     ${cand} candidates examined (${(cand / n).toFixed(0)} a game), of which`);
      lines.push(
        `  out of range        ${totals.gateRange} -- an artefact of scanning every unit on the map`,
      );
      lines.push(`  IN RANGE            ${inRange}, ${(inRange / n).toFixed(1)} a game, and of those:`);
      lines.push(`    already seen thru ${pcIn(totals.gateKnown)}  ${totals.gateKnown}`);
      lines.push(`    in plain colours  ${pcIn(totals.gatePlain)}  ${totals.gatePlain}`);
      lines.push(`    disguised, in fog ${pcIn(totals.gateUnseen)}  ${totals.gateUnseen}`);
      lines.push(`    LOST THE ROLL     ${pcIn(totals.gateOdds)}  ${totals.gateOdds}`);
      lines.push(`    found             ${pcIn(totals.found)}  ${totals.found}`);
      lines.push(
        `  rolls ever made     ${totals.gateOdds + totals.found}, ` +
          `${((totals.gateOdds + totals.found) / n).toFixed(2)} a game ` +
          '-- the only number `SPY.finds` can move',
      );
      lines.push(`  partition           ${sum === cand ? 'sums' : `DOES NOT SUM (${sum} vs ${cand})`}`);
      lines.push(`sweeps refused (no move) ${totals.sweepRefused}`);
    }
    lines.push(`sabotage attempted    ${(totals.wrecks / n).toFixed(2)} per game`);
    lines.push(`  works wrecked       ${(totals.wrecked / n).toFixed(2)}`);
    lines.push(`  of those, endings   ${(totals.wreckedEndings / n).toFixed(2)}`);
    lines.push(`  agents lost at them ${(totals.lostAtWorks / n).toFixed(2)}`);
    lines.push('');
    lines.push(`hidden agents built   ${(unseen.built / n).toFixed(2)} per game`);
    lines.push(`  alive at the end    ${(unseenAlive / n).toFixed(2)}`);
    lines.push(`  turns on enemy land ${(unseen.abroad / n).toFixed(1)}`);
    lines.push(`  found by a search   ${(unseen.foundBySearch / n).toFixed(2)}`);
    lines.push(`  found by a town     ${(unseen.foundByTown / n).toFixed(2)}`);
    lines.push(`  walked into         ${(unseen.foundByFoot / n).toFixed(2)} (temporary)`);
    lines.push(`  and slipped away    ${(unseen.walkedAway / n).toFixed(2)}`);
    lines.push(`disguised found by town ${(unseen.disguisedFoundByTown / n).toFixed(2)} per game`);
    lines.push(`town rolls made       ${(unseen.townRolls / n).toFixed(1)} per game`);
    if (unseen.built === 0) {
      lines.push('  **NOBODY EVER BUILT ONE.** Any arm of UNSEEN measures nothing.');
    } else if (unseen.abroad === 0) {
      lines.push('  **BUILT AND NEVER WALKED ANYWHERE.** The expensive half is unmeasured.');
    }
    lines.push('');
    lines.push(`asked around          ${(totals.asked / n).toFixed(2)} per game`);
    lines.push(`words in wrong ears   ${(totals.incites / n).toFixed(2)} per game`);
    lines.push(`  towns set talking   ${(totals.incitesTook / n).toFixed(2)}`);
    lines.push(`  caught at it        ${(totals.incitesCaught / n).toFixed(2)}`);
    lines.push(`offers made           ${(totals.offers / n).toFixed(2)} per game`);
    lines.push(`  taken               ${(totals.offersTaken / n).toFixed(2)}`);
    lines.push(`  of those, for later ${(totals.offersLater / n).toFixed(2)}`);
    lines.push(`  refused (and named) ${(totals.offersRefused / n).toFixed(2)}`);
    lines.push(`  gold spent buying   ${(totals.goldSpentBuying / n).toFixed(0)}`);
    if (totals.offers === 0) {
      lines.push('  **NOBODY EVER MADE AN OFFER.** Any arm of turning measures nothing.');
    }
    lines.push('');
    lines.push(`offers for a whole town ${(totals.townOffers / n).toFixed(2)} per game`);
    lines.push(`  towns bought          ${(totals.townsBought / n).toFixed(2)}`);
    lines.push(`  refused (and named)   ${(totals.townOffersRefused / n).toFixed(2)}`);
    lines.push(`  gold spent on towns   ${(totals.goldSpentOnTowns / n).toFixed(0)}`);
    // Section 184, and the guard is the point of the probe rather than a
    // decoration: a rung the AI never reaches measures as a rung that does
    // nothing, which is how section 136 spent a sweep on an agent that was
    // hardly ever on the board.
    if (totals.townOffers === 0) {
      lines.push('  **NOBODY EVER OFFERED FOR A TOWN.** Any arm of BRIBE measures nothing.');
    } else if (totals.townsBought === 0) {
      lines.push('  **OFFERED AND NEVER ONCE ACCEPTED.** The price or the odds is wrong.');
    }
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    const had = firstAgentTurns.filter((t) => t > 0);
    const knew = knewItTurns.filter((t) => t > 0);
    lines.push('');
    lines.push(`games with an agent at all   ${had.length}/${n}`);
    lines.push(`  first one appears on turn  ${mean(had).toFixed(0)} (of ~240)`);
    lines.push(`games where somebody learned Someone Else's Business  ${knew.length}/${n}`);
    lines.push(`  learned on turn            ${mean(knew).toFixed(0)}`);
    lines.push('');
    lines.push('what the agent abroad did with its turns, per game:');
    lines.push(`  read a town         ${(totals.turnRead / n).toFixed(1)}`);
    lines.push(`  wrecked works       ${(totals.turnWrecked / n).toFixed(1)}`);
    lines.push(`  walked              ${(totals.turnWalked / n).toFixed(1)}`);
    lines.push(`  stood beside a town it had already read  ${(totals.turnFresh / n).toFixed(1)}`);
    lines.push(`  could not get there ${(totals.turnStuck / n).toFixed(1)}`);
    lines.push(`  nowhere to go       ${(totals.turnNoTarget / n).toFixed(1)}`);
    if (totals.wrecks === 0) {
      // The whole reason this file exists. A sweep of SABOTAGE with this at
      // zero would be measuring the same game twice and calling it balance.
      lines.push('  **NO SABOTAGE EVER HAPPENED.** Any arm of it measures nothing.');
    }
    if (totals.attempts > 0) {
      // The shape the rules predict at rank 0: three readings in four, and one
      // in eight of the whole attempts caught. A measured shape far off that
      // means agents are not surviving long enough to be promoted, or are
      // dying before they ever reach a gate.
      lines.push('');
      lines.push(
        `read ${((100 * totals.read) / totals.attempts).toFixed(0)}% ` +
          `quiet ${((100 * totals.missed) / totals.attempts).toFixed(0)}% ` +
          `caught ${((100 * totals.caught) / totals.attempts).toFixed(0)}% ` +
          `(rank 0 predicts 75 / 12.5 / 12.5)`,
      );
    }
    lines.push('');
    lines.push(
      totals.attempts === 0
        ? '**ZERO.** No agent ever tried. A sweep of SPY would measure the same game twice.'
        : 'Espionage happens. A sweep of it is measuring something.',
    );
    lines.push(`(SPY.ai ${SPY.ai}, SPY.aiWants ${SPY.aiWants}, remembers ${SPY.remembers})`);
    lines.push(
      `(UNSEEN.ai ${UNSEEN.ai}, UNSEEN.aiWants ${UNSEEN.aiWants}, finds ${UNSEEN.finds}, notice ${UNSEEN.notice})`,
    );

    // Section 201: stamp the commit, because this file's figures were quoted
    // for three weeks after they stopped being true.
    //
    // '17,543 sweeps for 8 finds' was written here at section 184 and cited by
    // 199 and 201 as the shipped game's rate. Twelve commits had touched
    // `spying.ts`, `ai.ts`, `unseen.ts` and `disguise.ts` by then, and the
    // real figure was 27,119 and 57. Nothing in `spyprobe.txt` said which game
    // it described. Now the first line does, so the next reader can run
    // `git log <sha>..HEAD -- src/sim/spying.ts` and find out in one command.
    // Read out of `.git` rather than by shelling out: `node:child_process`
    // has no types under this tsconfig, and the two files involved are a
    // stable format.
    let stamp = 'unknown commit';
    try {
      const head = readFileSync('.git/HEAD', 'utf8').trim();
      stamp = head.startsWith('ref: ')
        ? readFileSync(`.git/${head.slice(5)}`, 'utf8').trim().slice(0, 7)
        : head.slice(0, 7);
    } catch {
      // A checkout without git, or a packed ref, is not a reason to lose the
      // report. It says 'unknown commit' and the reader knows to be careful.
    }
    lines.unshift(
      `measured at commit ${stamp} -- figures are true AS OF THIS COMMIT, ` +
        'check `git log ..HEAD -- src/sim/spying.ts` before quoting them',
      '',
    );
    const report = lines.join('\n');
    console.log(report);
    // Section 201: a smoke run must not overwrite the real one.
    //
    // Written after a three-game smoke clobbered the 24-game report that 199
    // and 201 both cite for '17,543 sweeps, 8 finds' -- the evidence
    // destroyed twice by the instrument built to check it. The full run keeps
    // the canonical name; anything smaller is marked as what it is.
    const out =
      perBase === 8 ? 'tools/out/spyprobe.txt' : `tools/out/spyprobe-smoke-${perBase}.txt`;
    writeFileSync(out, report + '\n', 'utf8');
  }, 1_800_000);
});
