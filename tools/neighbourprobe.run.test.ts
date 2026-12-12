import { describe, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { reportName } from './reportname';
import { estimate, HELD_OUT_BASES, NEW_GAME, playGame, seedSet, TUNED_BASES } from './sweep';
import { control } from './control';
import { HIVEKIN } from '../src/sim/hivekin';
import type { GameState } from '../src/model/types';

declare const process: { env: Record<string, string | undefined> };

/**
 * Section 191: **who is standing next to them, and when?**
 *
 * The first question in nine sections that is about somebody else. Sections
 * 186 to 190 each opened the town and found the thing they looked for *flat*
 * between the games a latecomer survives and the games it is eliminated:
 * protection, the chooser's priorities, the settler price, production and
 * upkeep, the size gate, the ordering. Five sections of nulls is a result, and
 * what it says is that the difference is outside.
 *
 * ## What the placement rule actually promises
 *
 * `arrivalSpot` looks for ground `HIVEKIN.clearOf` (**10**) tiles from
 * everybody, and **falls back to 7 and then 4** if nothing qualifies. So a
 * crowded map does not refuse the arrival, it lands it closer, and nothing
 * has ever recorded which of those three tiers a game used.
 *
 * ## And a quirk worth measuring rather than assuming
 *
 * `awayFromEveryone` skips `hivekin` when it measures that clearance — a
 * leftover from section 125, when this code placed the Hive and nobody else.
 * Section 160 made every latecomer arrive through it. So **a Wandering Folk
 * arrival can be placed beside a Hive town and the clearance check will not
 * see it**, which is a mechanism rather than a finding until there are two
 * columns: the distance the rule checked, and the distance that was there.
 *
 * Section 178 put the Wandering Folk's cities going to the Unbound 1.2 a game
 * against the Kingdom's 0.4, and section 185 found their settlers dying with
 * "nobody in sight" more often than not. Both are about the neighbour.
 *
 * Counting only: nothing here is read by a rule and no dice move.
 *
 * `npm run neighbours`, and `PROBE_SEEDS=held-out` for the other set.
 */

const WINDOW = 40;
/** How near a rival unit has to be to count as standing over somebody. */
const NEAR = 6;

interface Arrival {
  faction: string;
  turn: number;
  eliminated: boolean;
  /** Distance to the nearest rival town, counting everybody. */
  away: number;
  /** The same as the placement rule measures it, which skips the Hive. */
  awayChecked: number;
  /** Whose that nearest town was. */
  neighbour: string;
  /** Rival bodies within `NEAR` at the moment of arrival, and over the window. */
  crowdAtArrival: number;
  crowdMean: number;
  /** The closest a rival town ever got during the window. */
  closest: number;
  /** Turn its first town was taken or razed, and by whom. */
  lostTurn: number | null;
  lostTo: string | null;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const share = (xs: boolean[]) => (xs.length ? Math.round((xs.filter(Boolean).length / xs.length) * 100) : 0);

describe('neighbours', () => {
  it('asks who a latecomer lands next to, and whether it matters', () => {
    control();
    const raiders = process.env.PROBE_RAIDERS === '1';
    // Section 192's second registered risk: counting every town may simply run
    // out of map, dropping arrivals to the fallback tiers. This probe is the
    // only instrument that records which tier fired, so it has to be runnable
    // with the fix on.
    const counting = process.env.PROBE_COUNTS_HIVE === '1';
    if (counting) HIVEKIN.clearOfCountsHive = true;
    if (raiders) NEW_GAME.barbarians = true;
    const held = process.env.PROBE_SEEDS === 'held-out';
    const which = held ? 'held-out' : 'tuned';
    const perBase = Number(process.env.PROBE_PER_BASE ?? 6);
    const seeds = seedSet(which, held ? HELD_OUT_BASES : TUNED_BASES, perBase).seeds;
    console.log(estimate(seeds.length));

    const rows: Arrival[] = [];

    for (const seed of seeds) {
      const seen: Record<string, Arrival> = {};
      const crowd: Record<string, number[]> = {};
      /** Cities each side held last look, to spot the first one lost. */
      let held = new Map<number, { owner: number; faction: string }>();
      let end: GameState | null = null;

      playGame(seed, undefined, (s: GameState) => {
        end = s;
        const faction = (id: number) =>
          (s.players[id]?.barbarian ? 'raiders' : (s.players[id]?.faction as string)) ?? '-';

        for (const p of s.players) {
          if (p.barbarian) continue;
          const f = p.faction as string;
          const mine = s.cities.filter((c) => c.owner === p.id);
          const units = s.units.filter((u) => u.owner === p.id);
          const where = mine[0] ?? units[0];
          if (!where) continue;

          if (seen[f] === undefined) {
            // Measured at the first look the side exists, which is the turn it
            // was placed: `arrivalSpot` has just run and the board is what it
            // chose from.
            let away = Infinity;
            let checked = Infinity;
            let neighbour = '-';
            for (const c of s.cities) {
              if (c.owner === p.id) continue;
              const them = s.players[c.owner];
              if (!them || them.barbarian) continue;
              const d = Math.max(Math.abs(c.x - where.x), Math.abs(c.y - where.y));
              if (d < away) {
                away = d;
                neighbour = them.faction as string;
              }
              // The rule's own reading, which skips the Hive. See the docblock.
              if ((them.faction as string) !== 'hivekin' && d < checked) checked = d;
            }
            seen[f] = {
              faction: f,
              turn: s.turn,
              eliminated: false,
              away: Number.isFinite(away) ? away : -1,
              awayChecked: Number.isFinite(checked) ? checked : -1,
              neighbour,
              crowdAtArrival: s.units.filter(
                (u) =>
                  s.players[u.owner] &&
                  u.owner !== p.id &&
                  !s.players[u.owner].barbarian &&
                  Math.max(Math.abs(u.x - where.x), Math.abs(u.y - where.y)) <= NEAR,
              ).length,
              crowdMean: 0,
              closest: Number.isFinite(away) ? away : 99,
              lostTurn: null,
              lostTo: null,
            };
          }

          const a = seen[f];
          if (s.turn <= a.turn + WINDOW) {
            for (const c of mine) {
              for (const o of s.cities) {
                if (o.owner === p.id || s.players[o.owner]?.barbarian) continue;
                a.closest = Math.min(a.closest, Math.max(Math.abs(o.x - c.x), Math.abs(o.y - c.y)));
              }
            }
            const bodies = s.units.filter(
              (u) =>
                u.owner !== p.id &&
                s.players[u.owner] &&
                !s.players[u.owner].barbarian &&
                mine.some((c) => Math.max(Math.abs(u.x - c.x), Math.abs(u.y - c.y)) <= NEAR),
            ).length;
            (crowd[f] ??= []).push(bodies);
          }
        }

        // The first town a side loses, however it loses it.
        const now = new Map<number, { owner: number; faction: string }>();
        for (const c of s.cities) now.set(c.id, { owner: c.owner, faction: faction(c.owner) });
        for (const [id, was] of held) {
          const is = now.get(id);
          if (is && is.owner === was.owner) continue;
          const a = seen[was.faction];
          if (a && a.lostTurn === null) {
            a.lostTurn = s.turn;
            a.lostTo = is ? is.faction : 'razed';
          }
        }
        held = now;
      });

      const last = end as GameState | null;
      for (const [f, a] of Object.entries(seen)) {
        a.crowdMean = mean(crowd[f] ?? []);
        const p = last?.players.find((q) => (q.faction as string) === f);
        a.eliminated = !!last && !!p && last.cities.filter((c) => c.owner === p.id).length === 0;
        rows.push(a);
      }
    }

    const sides = [...new Set(rows.map((r) => r.faction))];
    const out: string[] = [];
    out.push(`# who a latecomer lands next to, ${which} (${seeds.length} games)${raiders ? ', raiders on' : ''}`);
    out.push('');
    out.push(
      '`arrivalSpot` wants ground `HIVEKIN.clearOf` tiles from everybody —',
      `**${HIVEKIN.clearOf}** — and falls back to ${HIVEKIN.clearOf - 3} and then`,
      `${HIVEKIN.clearOf - 6} if nothing qualifies, so a crowded map lands the arrival`,
      'closer rather than refusing it. Nothing has recorded which tier a game used.',
      '',
      '`away` is the distance to the nearest rival town at the first look the side',
      'exists. `checked` is the same distance **as the placement rule measures it**,',
      'which skips `hivekin` — a leftover from section 125, when this code placed',
      'the Hive and nobody else. Where the two differ, the rule was looking past a',
      'town that was really there.',
      '',
      `\`crowd\` counts rival bodies within ${NEAR} tiles. Nothing here is read by a rule.`,
      '',
    );

    const table = (title: string, pick: (r: Arrival) => boolean) => {
      out.push(`## ${title}`);
      out.push('');
      out.push('| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |');
      out.push('|---|---|---|---|---|---|---|---|---|');
      for (const f of sides) {
        const rs = rows.filter((r) => r.faction === f && pick(r) && r.away >= 0);
        if (!rs.length) continue;
        out.push(
          `| ${f} | ${rs.length} | ${mean(rs.map((r) => r.turn)).toFixed(0)} | ` +
            `**${mean(rs.map((r) => r.away)).toFixed(1)}** / ${median(rs.map((r) => r.away)).toFixed(0)} / ` +
            `${Math.min(...rs.map((r) => r.away))} | ${mean(rs.map((r) => r.awayChecked)).toFixed(1)} | ` +
            `${share(rs.map((r) => r.away < r.awayChecked))}% | ` +
            `${mean(rs.map((r) => r.crowdAtArrival)).toFixed(1)} | ` +
            `${mean(rs.map((r) => r.crowdMean)).toFixed(1)} | ` +
            `${mean(rs.map((r) => r.closest)).toFixed(1)} |`,
        );
      }
      out.push('');
    };

    table('every arrival', () => true);
    table('games the side survived', (r) => !r.eliminated);
    table('games the side was eliminated', (r) => r.eliminated);

    out.push('## which clearance tier the placement had to settle for');
    out.push('');
    out.push(
      `Read off \`away\` as the rule reads it: at or past ${HIVEKIN.clearOf} is the first`,
      `choice, ${HIVEKIN.clearOf - 3} the second, ${HIVEKIN.clearOf - 6} the third, and nearer`,
      'than that means it took what it could get.',
      '',
    );
    out.push('| side | n | first choice | second | third | closer still |');
    out.push('|---|---|---|---|---|---|');
    for (const f of sides) {
      const rs = rows.filter((r) => r.faction === f && r.awayChecked >= 0);
      if (!rs.length) continue;
      const tier = (r: Arrival) =>
        r.awayChecked >= HIVEKIN.clearOf ? 0 : r.awayChecked >= HIVEKIN.clearOf - 3 ? 1 : r.awayChecked >= HIVEKIN.clearOf - 6 ? 2 : 3;
      out.push(
        `| ${f} | ${rs.length} | ${share(rs.map((r) => tier(r) === 0))}% | ` +
          `${share(rs.map((r) => tier(r) === 1))}% | ${share(rs.map((r) => tier(r) === 2))}% | ` +
          `${share(rs.map((r) => tier(r) === 3))}% |`,
      );
    }
    out.push('');

    out.push('## who the neighbour was, and who took the first town');
    out.push('');
    const others = [...new Set(rows.map((r) => r.neighbour))].filter((x) => x !== '-').sort();
    out.push(`| side | outcome | ${others.map((o) => `nearest: ${o}`).join(' | ')} | first town lost (turn) | to |`);
    out.push(`|---|---|${others.map(() => '---').join('|')}|---|---|`);
    for (const f of sides) {
      for (const [label, pick] of [
        ['survived', (r: Arrival) => !r.eliminated],
        ['eliminated', (r: Arrival) => r.eliminated],
      ] as const) {
        const rs = rows.filter((r) => r.faction === f && pick(r));
        if (!rs.length) continue;
        const lost = rs.filter((r) => r.lostTurn !== null);
        const takers = lost.reduce<Record<string, number>>((acc, r) => {
          acc[r.lostTo!] = (acc[r.lostTo!] ?? 0) + 1;
          return acc;
        }, {});
        const top = Object.entries(takers).sort((a, b) => b[1] - a[1])[0];
        out.push(
          `| ${f} | ${label} (${rs.length}) | ${others.map((o) => share(rs.map((r) => r.neighbour === o)) + '%').join(' | ')} | ` +
            `${lost.length}/${rs.length} (${lost.length ? mean(lost.map((r) => r.lostTurn!)).toFixed(0) : '-'}) | ` +
            `${top ? `${top[0]} ${top[1]}` : '-'} |`,
        );
      }
    }
    out.push('');

    const report = out.join('\n');
    writeFileSync(`tools/out/${reportName(`neighbours${held ? '-held-out' : ''}${raiders ? '-raiders' : ''}${counting ? '-counting' : ''}.md`, perBase, 6)}`, `${report}\n`, 'utf8');
    console.log(report);
  });
});
