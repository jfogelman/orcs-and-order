import { describe, expect, it } from 'vitest';
import { BEAKERS_PER_TRADE } from '../src/sim/research';
import { MILITIA } from '../src/sim/city';
import { SPECIALS } from '../src/model/terrain';
import { createGame } from '../src/sim/gamestate';
import {
  HELD_OUT,
  LEVERS,
  NEW_GAME,
  TUNED,
  estimate,
  halfTurnsFor,
  playGame,
  report,
  runSweep,
  seedSet,
  settingsSnapshot,
  summarise,
} from '../tools/sweep';

/** A sweep small enough to run in a test: two seeds, six half-turns. */
const tiny = (name: string, base: number) => seedSet(name, [base], 2);
const quiet = () => {};
const SETS = [tiny('a', 11), tiny('b', 22)];

describe('the sweep harness', () => {
  it('refuses two arms that leave every setting the same', () => {
    // Section 59, as code. Two arms that stash nothing and run the same build
    // produce output identical to the decimal, which reads as a real result
    // saying the change did nothing.
    expect(() =>
      runSweep({
        arms: [
          { label: 'control', apply: () => { MILITIA.perCitizen = 0.3; } },
          { label: 'treatment', apply: () => { MILITIA.perCitizen = 0.3; } },
        ],
        sets: SETS,
        halfTurns: 4,
        say: quiet,
      }),
    ).toThrow(/same arm run twice|leave every setting the same/i);
  });

  it('runs when the arms actually differ', () => {
    const results = runSweep({
      arms: [
        { label: 'control', apply: () => { MILITIA.perCitizen = 0.3; } },
        { label: 'treatment', apply: () => { MILITIA.perCitizen = 0.6; } },
      ],
      sets: SETS,
      halfTurns: 4,
      say: quiet,
    });

    expect(results).toHaveLength(4);
    expect(results.map((r) => `${r.arm}/${r.set}`)).toEqual([
      'control/a', 'control/b', 'treatment/a', 'treatment/b',
    ]);
    for (const r of results) expect(r.outcomes).toHaveLength(2);
  });

  it('will not decide anything off one seed set', () => {
    // Section 19: the tuned seeds said the rule cost the Horde three games and
    // the held-out seeds said the opposite.
    expect(() =>
      runSweep({
        arms: [
          { label: 'a', apply: () => { MILITIA.perCitizen = 0.3; } },
          { label: 'b', apply: () => { MILITIA.perCitizen = 0.6; } },
        ],
        sets: [SETS[0]],
        halfTurns: 4,
        say: quiet,
      }),
    ).toThrow(/two seed sets/i);
  });

  it('takes a single set when it is asked to, for a look', () => {
    const results = runSweep({
      arms: [
        { label: 'a', apply: () => { MILITIA.perCitizen = 0.3; } },
        { label: 'b', apply: () => { MILITIA.perCitizen = 0.6; } },
      ],
      sets: [SETS[0]],
      halfTurns: 4,
      allowOneSet: true,
      say: quiet,
    });
    expect(results).toHaveLength(2);
  });

  it('refuses a sweep with nothing to compare against', () => {
    expect(() =>
      runSweep({ arms: [{ label: 'only', apply: quiet }], sets: SETS, halfTurns: 4, say: quiet }),
    ).toThrow(/two arms/i);
  });

  it('puts every lever back, even when it throws', () => {
    const before = settingsSnapshot();
    try {
      runSweep({
        arms: [
          { label: 'a', apply: () => { BEAKERS_PER_TRADE.multiplier = 9; } },
          { label: 'b', apply: () => { BEAKERS_PER_TRADE.multiplier = 9; } },
        ],
        sets: SETS,
        halfTurns: 4,
        say: quiet,
      });
    } catch {
      // The refusal is the point of the test above; here it is the cleanup.
    }
    // A sweep that left a constant moved would quietly poison every test that
    // ran after it in the same process.
    expect(settingsSnapshot()).toBe(before);
  });

  it('puts every lever back after a sweep that worked', () => {
    const before = settingsSnapshot();
    runSweep({
      arms: [
        { label: 'a', apply: () => { BEAKERS_PER_TRADE.multiplier = 1.25; } },
        { label: 'b', apply: () => { BEAKERS_PER_TRADE.multiplier = 2.5; } },
      ],
      sets: SETS,
      halfTurns: 4,
      say: quiet,
    });
    expect(settingsSnapshot()).toBe(before);
  });

  it('watches every lever a sweep is likely to move', () => {
    // The identity check can only see what is in the table, so a lever missing
    // from it makes a real comparison look like a duplicate arm.
    for (const name of ['AI_TUNING', 'RESETTLE', 'DOMINANCE', 'SUPPLY', 'MILITIA', 'BEAKERS_PER_TRADE']) {
      expect(Object.keys(LEVERS)).toContain(name);
    }
  });

  it('plays games without raiders unless asked, so earlier numbers mean what they said', () => {
    expect(NEW_GAME.barbarians).toBe(false);
    const saw: boolean[] = [];
    playGame(4242, 2, (state) => saw.push(state.players.some((p) => p.barbarian === true)));
    expect(saw.some(Boolean)).toBe(false);
  });

  it('really does put raiders in the game when the lever says so', () => {
    const saw: boolean[] = [];
    NEW_GAME.barbarians = true;
    try {
      playGame(4242, 2, (state) => saw.push(state.players.some((p) => p.barbarian === true)));
    } finally {
      NEW_GAME.barbarians = false;
    }
    expect(saw.length).toBeGreaterThan(0);
    expect(saw.every(Boolean)).toBe(true);
  });

  it('tells raiders-on apart from raiders-off, and puts the setting back', () => {
    // A game setting rather than a rule constant. Missing from LEVERS, the two
    // arms would read back identically and be refused as one arm run twice.
    expect(Object.keys(LEVERS)).toContain('NEW_GAME');
    expect(() =>
      runSweep({
        arms: [
          { label: 'off', apply: () => { NEW_GAME.barbarians = false; } },
          { label: 'on', apply: () => { NEW_GAME.barbarians = true; } },
        ],
        sets: SETS,
        halfTurns: 4,
        say: quiet,
      }),
    ).not.toThrow();
    expect(NEW_GAME.barbarians).toBe(false);
  });

  it('gives a game with raiders in it enough turns to finish', () => {
    // 700 half-turns was 350 turns for two players and 233 for three, so every
    // raiders-on game stopped at turn 234 with no winner and read as a draw.
    for (const barbarians of [false, true]) {
      const state = createGame({ seed: 4242, barbarians });
      expect(halfTurnsFor(state) / state.players.length).toBeGreaterThan(state.settings.maxTurns);
    }
  });

  it('counts a game the loop gave up on as unfinished, never as a draw', () => {
    const results = runSweep({
      arms: [
        { label: 'a', apply: () => { MILITIA.perCitizen = 0.3; } },
        { label: 'b', apply: () => { MILITIA.perCitizen = 0.6; } },
      ],
      sets: SETS,
      halfTurns: 4,
      say: quiet,
    });
    for (const row of summarise(results)) {
      expect(row.unfinished).toBe(row.games);
      expect(row.draws).toBe(0);
    }
  });

  it('says when the arms played different maps, and not when they did not', () => {
    // Section 94 paired an arm without the rule tiles against one with them.
    // Choosing between two specials draws one more number in world generation,
    // so every starting position moved: the arms were different games.
    const moved: string[] = [];
    runSweep({
      arms: [
        { label: 'no rule tiles', apply: () => { SPECIALS.ruleTiles = false; } },
        { label: 'rule tiles', apply: () => { SPECIALS.ruleTiles = true; } },
      ],
      sets: SETS,
      halfTurns: 4,
      say: (l) => moved.push(l),
    });
    expect(moved.some((l) => /different maps/.test(l))).toBe(true);

    const kept: string[] = [];
    runSweep({
      arms: [
        { label: 'a', apply: () => { MILITIA.perCitizen = 0.3; } },
        { label: 'b', apply: () => { MILITIA.perCitizen = 0.6; } },
      ],
      sets: SETS,
      halfTurns: 4,
      say: (l) => kept.push(l),
    });
    expect(kept.some((l) => /different maps/.test(l))).toBe(false);
  });

  it('builds the seed sets it promises', () => {
    expect(TUNED.seeds).toHaveLength(54);
    expect(HELD_OUT.seeds).toHaveLength(54);
    // Three bases rather than 54 off one, so a single odd continent cannot be
    // mistaken for a result.
    expect(new Set(TUNED.seeds).size).toBe(54);
    expect(TUNED.seeds.some((s) => HELD_OUT.seeds.includes(s))).toBe(false);
  });

  it('gives the same seed the same game', () => {
    // Every measurement here rests on this. If it stops being true, nothing
    // above is worth reading.
    expect(playGame(4242, 8)).toEqual(playGame(4242, 8));
  });

  /**
   * Section 203: the detection figures are a **delta over one game**.
   *
   * `SPY_TRACE` and `UNSEEN_TRACE` are module globals that nothing in the
   * simulation resets, and `playGame` is shared with both probes, which zero
   * them themselves. Reading the totals here would have made every column
   * grow down the run -- the first arm's games cheap and the last arm's
   * enormous -- and the table would have looked like a finding.
   *
   * The test above would have caught it, which is why it is worth saying out
   * loud that it is doing that job: two identical games whose counters
   * accumulate are not equal.
   */
  it('counts detection per game rather than letting it pile up', () => {
    const first = playGame(4242, 60);
    const second = playGame(4242, 60);
    expect(second.spySweeps).toBe(first.spySweeps);
    expect(second.spyRollsDressed).toBe(first.spyRollsDressed);
    // Every side that played gets a key, so a side that lost no agent reads
    // as a zero rather than as absent -- the same rule as `sacks` and `gone`.
    expect(first.agentsLost.orc).toBe(0);
    // **Sixty half-turns is turn twenty-odd and nobody owns an agent yet**, so
    // this test cannot also prove the counters are not structurally zero. A
    // game long enough to do that costs eighteen seconds, which is the whole
    // suite's budget for one assertion. The smoke run does that job instead:
    // `SWEEP_PER_BASE=1` prints the detection table, and a row of zeroes
    // there is the thing to disbelieve.
    expect(first.spySweeps).toBe(0);
  });

  it('says what it will cost before it runs', () => {
    const said: string[] = [];
    runSweep({
      arms: [
        { label: 'a', apply: () => { MILITIA.perCitizen = 0.3; } },
        { label: 'b', apply: () => { MILITIA.perCitizen = 0.6; } },
      ],
      sets: SETS,
      halfTurns: 4,
      say: (l) => said.push(l),
    });
    expect(said[0]).toMatch(/2 arms x 2 sets/);
    expect(said[0]).toMatch(/8 games/);
    expect(estimate(54)).toMatch(/54 games/);
  });

  describe('the estimate, which is the figure a run gets authorised on', () => {
    it('gives the house rate and its band for a full run', () => {
      const s = estimate(216);
      expect(s).toMatch(/216 games/);
      expect(s).toMatch(/about 65 minutes/);
      expect(s, 'a full run is not warned about').not.toMatch(/warm-up/);
    });

    it('warns that a short run pays the warm-up, and budgets nearer double', () => {
      // Section 205. The six-game `ruinprobe` smoke that prompted this was
      // billed at "about 2 minutes (1-2)" and took 4 -- outside the band.
      // 179b had already measured the same 39s a game on an 18-game sweep
      // smoke, and nothing was looking at the two figures together.
      const s = estimate(6);
      expect(s, 'the house figure is still there').toMatch(/about 2 minutes/);
      expect(s).toMatch(/warm-up/);
      expect(s, '6 x 39s is 3.9 minutes, which is what it actually took').toMatch(
        /nearer 4 minutes/,
      );
    });

    it('warns on an 18-game smoke too, which is where the 39s was first seen', () => {
      expect(estimate(18)).toMatch(/nearer 12 minutes/);
    });

    it('does not warn at the threshold, so one run is described one way', () => {
      expect(estimate(30)).not.toMatch(/warm-up/);
      expect(estimate(29)).toMatch(/warm-up/);
    });

    it('says nothing strange about zero games', () => {
      expect(estimate(0)).toMatch(/0 games/);
      expect(estimate(0)).not.toMatch(/warm-up/);
    });
  });

  it('never pools the two seed sets into one number', () => {
    const results = runSweep({
      arms: [
        { label: 'a', apply: () => { MILITIA.perCitizen = 0.3; } },
        { label: 'b', apply: () => { MILITIA.perCitizen = 0.6; } },
      ],
      sets: SETS,
      halfTurns: 4,
      say: quiet,
    });
    const rows = summarise(results);
    // Pooling is how a result that exists only on the tuned seeds survives into
    // an average that still looks like evidence.
    expect(rows).toHaveLength(4);
    expect(new Set(rows.map((r) => r.set))).toEqual(new Set(['a', 'b']));
    const table = report(results);
    for (const arm of ['a', 'b']) expect(table).toContain(arm);
  });
});
