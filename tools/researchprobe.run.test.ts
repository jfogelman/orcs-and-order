import { describe, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { reportName } from './reportname';
import { estimate, HELD_OUT_BASES, NEW_GAME, playGame, seedSet, TUNED_BASES } from './sweep';
import { control } from './control';
import { RESEARCH_TRACE } from '../src/ai/ai';
import type { GameState } from '../src/model/types';

declare const process: { env: Record<string, string | undefined> };

/**
 * Section 230: **how often does a side reach the cheapest-available fallback?**
 *
 * Section 230 measured that the list, not the road, is what gates an ending.
 * Its treatment -- asking for the ending *before* the list -- reached: the
 * Wandering ending went from 0 of 108 games to 15 of 216, p = 0.005. It also
 * rewrote the game around it. Points endings fell from 10 to 1, object endings
 * climbed from 16 to 80, the Kingdom took sixteen extra games at p = 0.017 and
 * the Hive lost its one structural advantage. That was the secondary
 * pre-registered to kill the arm, and it fired, so the branch ships off.
 *
 * The arm the diagnosis actually points at is a **position** rather than a
 * gate: ask for the ending road after the list is exhausted and before the
 * fallback. A side whose list still has something researchable to say would be
 * untouched -- which is the Kingdom and the Horde, the two the 324 broke -- and
 * a side whose list has run dry would go up its own road instead of buying the
 * cheapest thing on the shelf.
 *
 * **That arm is worth nothing if sides never reach the fallback**, and the
 * share cannot be reasoned out. A list runs out when no entry is
 * *researchable*, not when every entry is learned, so "learns 17 advances off a
 * 26-entry list" says nothing about it either way. Nothing in the project has
 * ever counted it.
 *
 * ## Why a counter and not an argument
 *
 * Because this project has paid for that mistake twice. Section 193 asserted
 * an advance was in no list at all, from an analogy with a sibling advance, and
 * it was in all five. Section 196 divided by a census that four later branches
 * had stopped incrementing. So `RESEARCH_TRACE` counts **every** decision and
 * tags it, and the tags sum to the total by construction -- there is no
 * residual for a future branch to hide in.
 *
 * Counting only: the trace increments integers and rolls no dice, so these are
 * the same games every other probe plays, and `control()` pins the levers.
 *
 * `npm run research`, and `PROBE_SEEDS=held-out` for the other set.
 */

/** Every branch of `chooseResearch` that can answer, in the order asked. */
const TAGS = ['boat', 'exorcist', 'agent', 'ending', 'list', 'cheapest'] as const;

interface Side {
  faction: string;
  /** Tag -> decisions taken in this game. */
  steps: Record<string, number>;
  /** Sum of one-based list positions that answered, for a mean. */
  listDepth: number;
  /** Advances learned by the end, and whether the side was still standing. */
  techs: number;
  alive: boolean;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

describe('research', () => {
  it('asks what decides each side research, and how often the list runs dry', () => {
    control();
    const held = process.env.PROBE_SEEDS === 'held-out';
    const which = held ? 'held-out' : 'tuned';
    const raiders = process.env.PROBE_RAIDERS === '1';
    if (raiders) NEW_GAME.barbarians = true;
    const perBase = Number(process.env.PROBE_PER_BASE ?? 6);
    const seeds = seedSet(which, held ? HELD_OUT_BASES : TUNED_BASES, perBase).seeds;
    console.log(estimate(seeds.length));

    const sides: Side[] = [];

    for (const seed of seeds) {
      RESEARCH_TRACE.on = true;
      RESEARCH_TRACE.counts = {};
      let end: GameState | null = null;
      playGame(seed, undefined, (s: GameState) => {
        end = s;
      });
      const last = end as GameState | null;
      if (!last) continue;

      // Read once at the end rather than differenced per half-turn: the counts
      // are already keyed by faction and this probe asks about a whole game,
      // not a window. `counts` is cleared per seed above, so there is nothing
      // to subtract.
      const byFaction: Record<string, Record<string, number>> = {};
      for (const [key, n] of Object.entries(RESEARCH_TRACE.counts)) {
        const [f, tag] = key.split('|');
        (byFaction[f] ??= {})[tag] = n;
      }
      for (const p of last.players) {
        if (p.barbarian) continue;
        const steps = byFaction[p.faction as string] ?? {};
        sides.push({
          faction: p.faction as string,
          steps,
          listDepth: steps.listDepth ?? 0,
          techs: p.techs.length,
          alive: last.cities.some((c) => c.owner === p.id),
        });
      }
      RESEARCH_TRACE.on = false;
    }

    const order = [...new Set(sides.map((s) => s.faction))];

    const out: string[] = [];
    out.push(
      `# what decides each side's research, ${which} (${seeds.length} games)${raiders ? ', raiders on' : ''}`,
    );
    out.push('');
    out.push(
      'Section 230. `chooseResearch` is an ordered list where the first thing that',
      'answers wins: four situational branches, then the side\'s own `techPriority`',
      'list, then the cheapest researchable advance. This counts every decision and',
      'tags it with whatever answered, so the tags sum to the total.',
      '',
      '**The column this was built for is `cheapest`** -- the share of a side\'s',
      'research decisions where its own list had nothing researchable to say. The',
      'arm it prices is moving the ending branch to sit between the list and that',
      'fallback, which would reach a side only in proportion to this number.',
      '',
      '`list depth` is the mean one-based position in the list that answered, so a',
      'side answering at 3 is near the top of its own priorities and one answering',
      'at 20 is near the bottom. Compare it with the list lengths in',
      '`docs/TECH_TREE.md`: 30 to 35 entries.',
      '',
      'A decision is one call of the chooser that set a study going, so a side that',
      'finishes twenty advances makes twenty-odd decisions. Counting only; the trace',
      'rolls no dice, and `control()` pins the levers, so these are the games the',
      'sweep plays -- including `ENDING_FOCUS` **off**, which is what shipped, so',
      'the `ending` tag should read zero everywhere here. A non-zero one means the',
      'control drifted.',
      '',
      '**Keyed by faction, not by seat.** Two seats of one faction merge, so a twin',
      'run (section 158) would double one row and this probe is not the instrument',
      'for that.',
      '',
    );

    const block = (title: string, pick: (s: Side) => boolean) => {
      const rows = order
        .map((f) => ({ f, gs: sides.filter((s) => s.faction === f && pick(s)) }))
        .filter((r) => r.gs.length);
      if (!rows.length) return;
      out.push(`## ${title}`, '');
      out.push(`| side | games | advances | decisions | ${TAGS.join(' | ')} | list depth |`);
      out.push(`|---|---|---|---|${TAGS.map(() => '---').join('|')}|---|`);
      for (const { f, gs } of rows) {
        const total = mean(gs.map((g) => TAGS.reduce((a, t) => a + (g.steps[t] ?? 0), 0)));
        const cells = TAGS.map((t) => {
          const m = mean(gs.map((g) => g.steps[t] ?? 0));
          if (m === 0) return '·';
          return `${m.toFixed(1)} (${total ? Math.round((m / total) * 100) : 0}%)`;
        });
        const lists = mean(gs.map((g) => g.steps.list ?? 0));
        const depth = lists ? mean(gs.map((g) => g.listDepth)) / lists : 0;
        out.push(
          `| ${f} | ${gs.length} | ${mean(gs.map((g) => g.techs)).toFixed(1)} | ` +
            `${total.toFixed(1)} | ${cells.join(' | ')} | ${depth ? depth.toFixed(1) : '·'} |`,
        );
      }
      out.push('');
    };

    block('every game', () => true);
    block('games the side was still standing at the end', (s) => s.alive);
    block('games the side was eliminated', (s) => !s.alive);

    const report = out.join('\n');
    writeFileSync(
      `tools/out/${reportName(`research${held ? '-held-out' : ''}${raiders ? '-raiders' : ''}.md`, perBase, 6)}`,
      `${report}\n`,
      'utf8',
    );
    console.log(report);
  });
});
