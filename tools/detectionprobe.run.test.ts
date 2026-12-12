import { describe, it } from 'vitest';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { reportName } from './reportname';
import { HELD_OUT_BASES, NEW_GAME, estimate, playGame, seedSet, TUNED_BASES } from './sweep';
import { control } from './control';
import { reportStamp } from './stamp';
import {
  DETECT,
  DETECT_TRACE,
  closeDetection,
  noteSpyOnBoard,
  resetDetection,
} from '../src/sim/detection';
import type { AgentRecord } from '../src/sim/detection';
import { SPY, SPY_TRACE } from '../src/sim/spying';
import { UNSEEN } from '../src/sim/unseen';
import { unitType } from '../src/model/units';
import type { GameState } from '../src/model/types';

/**
 * Section 204: what happens to an agent after it is seen through.
 *
 * Section 203's result is the reason this exists. Taking the detection odds
 * to their cap won a third more finds (+0.75 a game, t = +3.86) and moved
 * nothing downstream: towns read −0.08 a game on a baseline of 13.86, 95% CI
 * [−7.1%, +5.9%], with works wrecked, agents lost and agents alive all flat
 * and no faction's wins past p = 0.38. Three different things explain that,
 * and they want different fixes:
 *
 * 1. The finder's target search never sees it.
 * 2. It is scored and always loses to something else.
 * 3. It is picked, but too late to matter.
 *
 * **Already half-answered by reading the code, which is why this probe is
 * shaped the way it is.** `nearestEnemyTarget` asks `appearsTo` and `seenBy`,
 * and both of those honour `uncoveredBy` -- so explanation 1 is unlikely on
 * its face. What the reading turned up instead is the arithmetic: a unit is
 * offered at `weight` **1.6** with `hardness` **0**, while a town is offered
 * at its pull times a `(1 + hardness × 0.6)` term that is 1.3 for a town
 * nobody can see. So an uncovered agent beats an unseen town only while it is
 * nearer than about **81%** of that town's distance. That is a race it can
 * win, not a gate it cannot pass, which makes explanation 2 the live one --
 * and a margin, not a yes or no.
 *
 * So the instrument records `offered`, `chosen`, and `closest`: the best ratio
 * the agent ever managed against whatever did win. A side that is offered at
 * 1.05 is losing a race that one constant would turn around; one offered at
 * 12 is not in the race at all.
 *
 * ### The control group, which the section as queued did not ask for
 *
 * "A third of found agents die within fifty turns" is unreadable on its own.
 * An agent is a 30-shield unit with `attack: 0` standing in somebody else's
 * country; it dies anyway. And the obvious comparison -- found agents against
 * never-found ones, counted from birth -- is wrong in the other direction,
 * because an agent that got found had already survived long enough to be
 * found.
 *
 * What is comparable is a **hazard**: deaths per agent-turn at risk. This
 * reports three, and the first two are the same agents:
 *
 * - found agents, over the turns **before** the find
 * - found agents, over the turns **after** it
 * - never-found agents, over their whole lives
 *
 * If being seen through does anything at all, the second is bigger than the
 * first. That comparison is within-agent and within-game, so it survives
 * every difference between the kind of agent that gets found and the kind
 * that does not.
 *
 * ### And the number 203 could not stand behind
 *
 * 203 measured ~36 spy departures a game summed over the five sides, against
 * 2.5 by the two routes the rules count (caught reading a town, taken at a
 * works). It argued the rest die as ordinary units and could not show it,
 * because the counter watched the board and the board cannot say what took
 * anybody. `destroyUnit` can, so this prints departures **by cause** and
 * checks the board watcher against them. Either 203's `aGone` becomes
 * quotable or it gets withdrawn.
 *
 * ### What it costs
 *
 * `PROBE_PER_BASE` games a base over 3 bases, default 6, so 18 games;
 * `PROBE_SEEDS=held-out` for the other set. Everything is gated on
 * `DETECT.watching`, so this instrument is inert in the sweep and in the
 * suite.
 */

declare const process: { env: Record<string, string | undefined> };

const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);
const pct = (num: number, den: number) => (den === 0 ? '--' : `${Math.round((100 * num) / den)}%`);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const median = (xs: number[]) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Deaths per 100 agent-turns, with the two counts it came from. */
function hazard(deaths: number, turns: number): string {
  if (turns === 0) return '--';
  return `${f2((100 * deaths) / turns)} (${deaths}/${turns})`;
}

describe('found agents', () => {
  it('asks whether being seen through costs an agent anything', () => {
    control();
    // Section 203's arms, available here so the two instruments can be put on
    // the same game. At the cap there are more finds to follow, which is the
    // only reason to want it: the question is about what happens after a find,
    // and a run with half as many is a run with half the sample.
    const ceiling = process.env.PROBE_ODDS === 'ceiling';
    if (ceiling) {
      SPY.finds = SPY.findCap;
      UNSEEN.finds = UNSEEN.findCap;
    }
    if (process.env.PROBE_RAIDERS === '1') NEW_GAME.barbarians = true;
    const held = process.env.PROBE_SEEDS === 'held-out';
    const which = held ? 'held-out' : 'tuned';
    const perBase = Number(process.env.PROBE_PER_BASE ?? 6);
    const seeds = seedSet(which, held ? HELD_OUT_BASES : TUNED_BASES, perBase).seeds;

    console.log(`Probe: ${estimate(seeds.length)}.`);
    DETECT.watching = true;

    /** Every record from every game, with the game's last turn beside it. */
    const all: Array<{ record: AgentRecord; lastTurn: number }> = [];
    const departures: Record<string, number> = {};
    /** What the board watcher saw leave, to check `destroyUnit` against it. */
    let watcherGone = 0;
    let destroyGone = 0;
    let games = 0;
    let gameTurns = 0;
    /**
     * The sweep's own find counter, read beside this probe's records.
     *
     * Two instruments on one quantity, one line apart in `searchFrom`. The
     * three-game smoke that proved this probe works also matched section
     * 203's raw rows for the same three seeds exactly -- one find, hidden
     * tier, 219.0 turns mean -- and this column is what keeps that true
     * after somebody edits either side of it. A probe that contradicts a
     * sweep is usually a lever difference, and this says so immediately
     * instead of after the argument.
     */
    const foundBefore = SPY_TRACE.found;

    for (const seed of seeds) {
      resetDetection();
      const present = new Set<number>();
      let lastTurn = 0;
      // The same board watcher section 203 used, for the same quantity, so
      // the two are comparable: a spy that is in `state.units` one half-turn
      // and gone the next has left. Here it also does the registering, which
      // is why `noteSpyOnBoard` is not wired into unit creation -- an agent
      // can arrive by being built, by being turned, by reforming or with a
      // starting party, and the watcher sees all four without this module
      // having to learn about any of them.
      const watch = (s: GameState) => {
        lastTurn = s.turn;
        const now = new Set<number>();
        for (const u of s.units) {
          if (!unitType(u.type).spy) continue;
          now.add(u.id);
          present.add(u.id);
          noteSpyOnBoard(s, u);
        }
        for (const id of present) {
          if (now.has(id)) continue;
          present.delete(id);
          watcherGone++;
        }
      };

      const outcome = playGame(seed, undefined, watch);
      closeDetection();
      games++;
      gameTurns += outcome.turns;
      for (const record of DETECT_TRACE.records) all.push({ record, lastTurn });
      for (const [cause, n] of Object.entries(DETECT_TRACE.departures)) {
        departures[cause] = (departures[cause] ?? 0) + n;
        destroyGone += n;
      }
    }

    DETECT.watching = false;

    const found = all.filter((r) => r.record.foundAt !== undefined);
    const unfound = all.filter((r) => r.record.foundAt === undefined);

    // --- reach: was it ever a candidate, and did it ever win ---
    const offered = found.filter((r) => r.record.offered > 0);
    const chosen = found.filter((r) => r.record.chosen > 0);
    const ratios = found
      .map((r) => r.record.closest)
      .filter((x): x is number => x !== undefined);

    // --- the hazard, three ways ---
    const end = (r: { record: AgentRecord; lastTurn: number }) =>
      r.record.diedAt ?? r.lastTurn;
    let beforeDeaths = 0;
    let beforeTurns = 0;
    let afterDeaths = 0;
    let afterTurns = 0;
    for (const r of found) {
      const foundAt = r.record.foundAt!;
      // The turns it lived while still being misread. It cannot have died in
      // them -- it was found, which happens to something alive -- so this
      // contributes time at risk and no deaths, and that is the point: it is
      // the same agent's own baseline.
      beforeTurns += Math.max(0, foundAt - r.record.bornAt);
      afterTurns += Math.max(0, end(r) - foundAt);
      if (r.record.diedAt !== undefined) afterDeaths++;
    }
    let unfoundDeaths = 0;
    let unfoundTurns = 0;
    for (const r of unfound) {
      unfoundTurns += Math.max(0, end(r) - r.record.bornAt);
      if (r.record.diedAt !== undefined) unfoundDeaths++;
    }

    // --- did it die soon after, and did the finder do it ---
    const within = (n: number) =>
      found.filter((r) => r.record.diedAt !== undefined && r.record.diedAt - r.record.foundAt! <= n);
    const byViewer = found.filter((r) => r.record.killedByViewer === true);
    const attacked = found.filter((r) => r.record.attackedAt !== undefined);
    const attackedByViewer = found.filter((r) => r.record.attackedByViewerAt !== undefined);
    const gaps = found
      .filter((r) => r.record.attackedByViewerAt !== undefined)
      .map((r) => r.record.attackedByViewerAt! - r.record.foundAt!);

    const tier = (t: string) => found.filter((r) => r.record.tier === t);

    const lines: string[] = [];
    const say = (s = '') => lines.push(s);

    say('# Section 204: what happens to an agent after it is seen through');
    say();
    // The paths are the ones whose history would invalidate everything below:
    // the trace, the two places that write to it, and the targeting the whole
    // section is a question about. `tools/stamp.ts` turns them into a `git
    // log` the next reader can paste -- which is the part that `spyprobe.txt`
    // lacked while 199 quoted it for three weeks.
    say(
      reportStamp(`${games} games, ${which} seeds${ceiling ? ', odds at the ceiling' : ''}`, [
        'src/sim/detection.ts',
        'src/sim/spying.ts',
        'src/sim/combat.ts',
        'src/ai/ai.ts',
      ]),
    );
    say();
    say(`Games ${games}, mean length ${f1(gameTurns / games)} turns.`);
    const sweepFinds = SPY_TRACE.found - foundBefore;
    say(`Spies seen on the board: **${all.length}** records over ${games} games `
      + `(${f1(all.length / games)} a game), of which **${found.length}** were found by a search `
      + `(${f1(found.length / games)} a game) and ${unfound.length} never were.`);
    say();
    say(`\`SPY_TRACE.found\` counted **${sweepFinds}** over the same games, against this `
      + `probe's ${found.length} records: the sweep's counter and this one sit a line apart `
      + `in \`searchFrom\`, and a gap between them is a wiring fault, not a finding.`);
    say();
    say('## 1. Was the agent ever a candidate, and did it ever win?');
    say();
    say('| | records | share |');
    say('|---|---|---|');
    say(`| found by a search | ${found.length} | |`);
    say(`| ...ever **offered** to the finder's target search | ${offered.length} | ${pct(offered.length, found.length)} |`);
    say(`| ...ever **chosen** as the finder's target | ${chosen.length} | ${pct(chosen.length, found.length)} |`);
    say();
    say('`offered` kills or confirms explanation 1 (never a candidate); `chosen` '
      + 'is explanation 2 (a candidate that always loses).');
    say();
    if (ratios.length > 0) {
      const buckets: Array<[string, (x: number) => boolean]> = [
        ['won (<= 1.0)', (x) => x <= 1.0001],
        ['1.0 - 1.5', (x) => x > 1.0001 && x <= 1.5],
        ['1.5 - 3', (x) => x > 1.5 && x <= 3],
        ['3 - 10', (x) => x > 3 && x <= 10],
        ['over 10', (x) => x > 10],
      ];
      say('**How close it came**, as the best ratio of its own score to the winner\'s '
        + '(1.0 means it won; 2.0 means the chosen target scored twice as well):');
      say();
      say('| margin | records | share |');
      say('|---|---|---|');
      for (const [label, test] of buckets) {
        const n = ratios.filter(test).length;
        say(`| ${label} | ${n} | ${pct(n, ratios.length)} |`);
      }
      say();
      say(`Median best ratio **${f2(median(ratios))}**, mean ${f2(mean(ratios))}.`);
      say();
      say('This is the number that says whether a constant would fix it. The unit '
        + 'weight is 1.6 and a town nobody can see carries 1.3, so a median near '
        + '1.2 means the agent is losing by less than the weight it is charged.');
    } else {
      say('**No agent was ever offered to a target search**, so there is no margin to '
        + 'report and explanation 1 is the answer after all. Read `seenBy` and '
        + '`appearsTo` against `uncoveredBy` before anything else.');
    }
    say();
    say('## 2. Does being found shorten its life?');
    say();
    say('Deaths per 100 agent-turns at risk. The first two rows are the **same '
      + 'agents**, before and after the find, so nothing about which agents get '
      + 'found can explain a difference between them.');
    say();
    say('| group | deaths per 100 agent-turns |');
    say('|---|---|');
    say(`| found agents, **before** the find | ${hazard(beforeDeaths, beforeTurns)} |`);
    say(`| found agents, **after** the find | ${hazard(afterDeaths, afterTurns)} |`);
    say(`| never-found agents, whole life | ${hazard(unfoundDeaths, unfoundTurns)} |`);
    say();
    say('(The before row has no deaths by construction -- an agent has to be alive '
      + 'to be found -- so it contributes the time at risk and the comparison is '
      + 'against that time, not against a zero.)');
    say();
    say('| of the found agents | records | share |');
    say('|---|---|---|');
    say(`| died at all | ${within(10_000).length} | ${pct(within(10_000).length, found.length)} |`);
    say(`| died within 5 turns of the find | ${within(5).length} | ${pct(within(5).length, found.length)} |`);
    say(`| died within 20 turns | ${within(20).length} | ${pct(within(20).length, found.length)} |`);
    say(`| died within 50 turns | ${within(50).length} | ${pct(within(50).length, found.length)} |`);
    say(`| **killed by the finder** | ${byViewer.length} | ${pct(byViewer.length, found.length)} |`);
    say(`| attacked by anybody | ${attacked.length} | ${pct(attacked.length, found.length)} |`);
    say(`| attacked by the finder | ${attackedByViewer.length} | ${pct(attackedByViewer.length, found.length)} |`);
    say();
    if (gaps.length > 0) {
      say(`**The gap**: median ${f1(median(gaps))} turns from the find to the finder's `
        + `first attack, mean ${f1(mean(gaps))}, over ${gaps.length} records. This is `
        + 'explanation 3 -- a find at turn 175 of a 250-turn game leaves little room '
        + 'for a slow answer.');
    } else {
      say('**The finder never attacked a single agent it had seen through.** That is '
        + 'explanation 2 or 3 outright, and the margin table above says which.');
    }
    say();
    say('## 3. What actually takes an agent (section 203\'s open number)');
    say();
    say(`The board watcher saw **${watcherGone}** spy departures over ${games} games, `
      + `${f1(watcherGone / games)} a game. \`destroyUnit\` reported **${destroyGone}**, `
      + `${f1(destroyGone / games)} a game. Departures with no cause recorded: `
      + `**${watcherGone - destroyGone}**, `
      + `${watcherGone === 0 ? '--' : f2((100 * (watcherGone - destroyGone)) / watcherGone)}% `
      + 'of what the watcher saw.');
    say();
    say('That last figure is the **difference between the two totals above**, and it is '
      + 'written that way because the first version of it was not. It counted into '
      + '`DETECT_TRACE.vanished`, which `resetDetection` empties at the top of every '
      + 'game, and then read it once after the last one -- so a 36-game run reported '
      + 'the last game only and printed a confident `0`. Both totals were right '
      + 'the whole time and their difference was always the answer. A counter that is '
      + 'reset per game and read per run is the same mistake section 203 avoided by '
      + 'subtracting a snapshot, made one layer out in the harness that does the '
      + 'subtracting.');
    say();
    say('203 put this at ~36 a game summed over five sides, against 2.5 by the two '
      + 'routes the rules count, and could only argue the rest die as ordinary units. '
      + 'A watcher figure that matches `destroyUnit` makes 203\'s `aGone` quotable; a '
      + 'gap between them means the watcher is counting something that is not a death, '
      + 'and 203\'s column should be withdrawn.');
    say();
    say('The causes are the strings the simulation itself passes to `destroyUnit`. '
      + '`is wiped out` is the **ordinary combat death** -- an attacker won a fight in '
      + '`movement.ts` -- and not an elimination, which is worth saying because it is '
      + 'the first thing a reader gets wrong about this table.');
    say();
    say('| cause | departures | a game | share |');
    say('|---|---|---|---|');
    for (const [cause, n] of Object.entries(departures).sort((a, b) => b[1] - a[1])) {
      say(`| ${cause} | ${n} | ${f1(n / games)} | ${pct(n, destroyGone)} |`);
    }
    say();
    say('## 4. By tier');
    say();
    say('| tier | found | ever offered | ever chosen | died at all |');
    say('|---|---|---|---|---|');
    for (const t of ['dressed', 'hidden']) {
      const rs = tier(t);
      const o = rs.filter((r) => r.record.offered > 0).length;
      const c = rs.filter((r) => r.record.chosen > 0).length;
      const d = rs.filter((r) => r.record.diedAt !== undefined).length;
      say(`| ${t} | ${rs.length} | ${pct(o, rs.length)} | ${pct(c, rs.length)} | ${pct(d, rs.length)} |`);
    }
    say();
    say('The hidden tier is the one to watch for a bug rather than a balance '
      + 'finding: `seenBy` ends at `!hiddenFrom(unit, viewer)`, so uncovering is '
      + 'what makes a hidden agent visible to the target search at all. If `offered` '
      + 'is near zero for `hidden` while `dressed` is high, that is a defect in the '
      + 'high tier and not a thing to tune.');

    const report = lines.join('\n');
    console.log(`\n${report}\n`);
    if (!existsSync('tools/out')) mkdirSync('tools/out', { recursive: true });
    writeFileSync(
      `tools/out/${reportName(`found-agents${held ? '-held-out' : ''}${ceiling ? '-ceiling' : ''}.md`, perBase, 6)}`,
      `${report}\n`,
      'utf8',
    );
  });
});
