import { describe, expect, it } from 'vitest';
import { FACTION_IDS } from '../src/model/factions';
import { rawRows, report, summarise } from '../tools/sweep';
import type { ArmResult, Outcome, PerSide } from '../tools/sweep';
import type { VictoryKind } from '../src/model/types';

/**
 * Section 140: the sweep report, and the two-sidedness that outlived its
 * reason.
 *
 * Every per-side figure used to be `[number, number]` -- seat 0 and seat 1,
 * which meant the Horde and the Kingdom for as long as those were the only
 * seats there could be. Section 139 made the sides in a game a choice, so a
 * column headed `hum` reporting whatever sat in seat 1 would have been wrong
 * without ever looking wrong.
 *
 * **It was already losing data before that.** The Hivekin have been in the
 * game since section 125 and the report has never shown their cities, their
 * population, their units or their advances -- only their wins. Fourteen
 * sections of measurement with the third side's whole economy off the page.
 *
 * The machinery is exercised against hand-built outcomes rather than a played
 * game, because what is being tested is the arithmetic and the layout, and a
 * sweep takes an hour.
 */
function outcome(over: Partial<Outcome> & { sides: string[] }): Outcome {
  const flat = (v: number): PerSide =>
    Object.fromEntries(over.sides.map((f) => [f, v])) as PerSide;
  return {
    seed: 1,
    turns: 200,
    winner: 0,
    winnerFaction: over.sides[0] ?? null,
    combats: 10,
    captures: 2,
    cities: flat(5),
    population: flat(40),
    units: flat(20),
    techs: flat(25),
    // Section 227: a share and a count, so the defaults are a side that
    // learned its ending advance and has nothing standing yet.
    endRoad: flat(1),
    endWorks: flat(0),
    ladder: flat(3),
    victory: 'conquest',
    sacks: flat(0),
    map: 'abc',
    roadTiles: 50,
    joined: flat(0.5),
    links: flat(1),
    routeGold: flat(2),
    gold: flat(400),
    tributePaid: flat(0),
    tributeGot: flat(0),
    tributeBilled: flat(0),
    tributeTook: flat(0),
    townsBought: flat(0),
    townsLost: flat(0),
    spySweeps: 700,
    spyRollsDressed: 5,
    spyRollsHidden: 1,
    spyFinds: 2,
    spyFindsHidden: 1,
    spyReads: 1,
    spyCovered: 1,
    kinMet: 0,
    otherMet: 0,
    kinSigned: 0,
    kinBroke: 0,
    otherSigned: 0,
    otherBroke: 0,
    kinMetBy: {},
    kinSignedBy: {},
    kinBrokeBy: {},
    kinPairsBy: {},
    spyWrecked: 0,
    spyLost: 0,
    spyHeld: 0,
    invasionPicks: 0,
    invasionSofter: 0,
    invasionAtPeace: 0,
    invasionSkipped: 0,
    waveWithSibling: 0,
    waveSplit: 0,
    waveJoined: 0,
    invasionLandings: 0,
    invasionLanded: 0,
    invasionLandedBeside: 0,
    rendezvousWaits: 0,
    rendezvousGaveUp: 0,
    invasionDepartures: 0,
    invasionDepartSoldiers: 0,
    invasionDepartTimeout: 0,
    invasionBerths: 0,
    invasionStuck: 0,
    beachPicks: 0,
    beachRoomChosen: 0,
    beachRoomBest: 0,
    shellTurns: 0,
    shellChances: 0,
    shellShots: 0,
    shellDamage: 0,
    shellKills: 0,
    shellAtTarget: 0,
    shellDry: 0,
    shellRestocks: 0,
    shellDryTry: 0,
    holdChances: 0,
    holdStarts: 0,
    holdTurns: 0,
    holdGaveUp: 0,
    holdShells: 0,
    holdShelled: 0,
    holdCleared: 0,
    agents: flat(1),
    agentsLost: flat(0),
    spyFindTurns: 200,
    ...over,
  };
}

const arm = (label: string, outcomes: Outcome[]): ArmResult =>
  ({ arm: label, set: 'tuned', outcomes }) as ArmResult;

describe('the report counts sides rather than seats', () => {
  it('credits a win to the faction that won, not to whoever sat in seat one', () => {
    // **The bug this replaces.** `hiveWins` was `winner > 1` -- "anything past
    // seat one is the Hive" -- which held only while the Hive could never be
    // picked. Section 139 lets it be the first opponent, which puts it in
    // seat 1, where that test counted its wins as the Kingdom's.
    const rows = summarise([
      arm('a', [
        outcome({ sides: ['orc', 'hivekin'], winner: 1, winnerFaction: 'hivekin' }),
        outcome({ sides: ['orc', 'hivekin'], winner: 0, winnerFaction: 'orc' }),
      ]),
    ]);
    expect(rows[0].wins.hivekin).toBe(1);
    expect(rows[0].wins.orc).toBe(1);
    expect(rows[0].wins.human, 'the Kingdom was not in this game at all').toBeUndefined();
  });

  it('gives a side that played and never won a zero, not a blank', () => {
    // Absent and nil are different facts and the report must not merge them.
    const rows = summarise([
      arm('a', [outcome({ sides: ['orc', 'human'], winner: 0, winnerFaction: 'orc' })]),
    ]);
    expect(rows[0].wins.human).toBe(0);
    expect(rows[0].wins.hivekin).toBeUndefined();
  });

  it('counts the games a side ended with no city, and shows them', () => {
    // Section 179, and the same lesson as the Hive's missing economy above.
    // `cities` is a mean, and section 178 found that for the two latecomers it
    // is mostly reporting how often they are wiped out rather than how big
    // they get: the Unbound end on zero in 8 or 9 games of 18, and on 6 or 7
    // when they do not. A mean cannot show a bimodal side, so the arm that
    // tries to fix it needs a column of its own to move.
    const rows = summarise([
      arm('a', [
        outcome({ sides: ['orc', 'unbound'], cities: { orc: 6, unbound: 0 } }),
        outcome({ sides: ['orc', 'unbound'], cities: { orc: 5, unbound: 4 } }),
      ]),
    ]);
    expect(rows[0].wipedOut.unbound).toBe(1);
    // Absent and nil are different facts here too: a side that played every
    // game and survived every one is a zero, and a side that was not in the
    // arm has no key at all.
    expect(rows[0].wipedOut.orc, 'played twice, never wiped out').toBe(0);
    expect(rows[0].wipedOut.hivekin, 'not in this arm').toBeUndefined();
    // And the mean it is there to disambiguate still folds the zero in, which
    // is the whole reason the column is needed rather than a nicety.
    expect(rows[0].cities.unbound).toBe(2);

    const text = report([
      arm('a', [outcome({ sides: ['orc', 'unbound'], cities: { orc: 6, unbound: 0 } })]),
    ]);
    expect(text, 'the column has to be on the page, not just in the data').toMatch(/gone/);
  });

  it('averages a side over the games it was in, not over the whole arm', () => {
    // **The half of this that is not cosmetic.** Dividing by every game would
    // report a faction present in half of them at half its real size, which
    // reads as a weak side rather than a rare one -- and with the opponents
    // now a choice, "in half the games" is an ordinary thing for an arm to be.
    const rows = summarise([
      arm('a', [
        outcome({ sides: ['orc', 'human'] }),
        outcome({ sides: ['orc', 'human', 'hivekin'], cities: { orc: 5, human: 5, hivekin: 8 } }),
      ]),
    ]);
    expect(rows[0].cities.hivekin, 'halved by the game it was not in').toBe(8);
    expect(rows[0].cities.orc).toBe(5);
  });

  it('shows the third side’s economy at all, which it never has', () => {
    // Not merely "has a key": the rendered report has to carry it, because the
    // report is the thing anybody reads. The Hivekin have had cities since
    // section 125 and no column to put them in.
    const text = report([
      arm('a', [outcome({ sides: ['orc', 'human', 'hivekin'], cities: { orc: 4, human: 6, hivekin: 9 } })]),
    ]);
    expect(text).toMatch(/Hivekin/);
    expect(text, 'the Hive’s cities should be on the page').toMatch(/9\.00/);
  });

  /**
   * Section 156, and it is section 140's own finding arriving a second time.
   *
   * The summary row named six victory kinds by hand. That was right with
   * three factions and silently wrong with five: section 153's sweep won
   * **sixteen games by Spirit Party** and reported them nowhere, and the
   * Wandering Folk's Circling Caravan had no column at all. The data was
   * never missing -- `routes` counts every kind -- only the printing.
   *
   * Asked of `VictoryKind` rather than of a list here, so the next faction's
   * road out appears in the report on the day it compiles.
   */
  it('gives every road out a column, including the ones added last', () => {
    const ends: VictoryKind[] = ['portal', 'object', 'hive', 'circle', 'party'];
    const text = report([
      arm(
        'a',
        ends.map((victory) => outcome({ sides: ['orc', 'unbound'], victory })),
      ),
    ]);
    const row = text.split('\n').find((l) => /^a\s/.test(l))!;
    expect(row, 'one game of each kind should be five ones').toMatch(/1\/1\/1\/1\/1/);
    // And the header has to name as many columns as the row prints numbers.
    const header = text.split('\n').find((l) => /^arm\s/.test(l))!;
    expect(header.trim().split(/\s+/).pop()!.split('/')).toHaveLength(
      row.trim().split(/\s+/).pop()!.split('/').length,
    );
  });

  it('prints a block per side that was there, and none for one that was not', () => {
    const text = report([arm('a', [outcome({ sides: ['orc', 'hivekin'] })])]);
    expect(text).toMatch(/Orcs/);
    expect(text).toMatch(/Hivekin/);
    expect(text, 'a side nobody played should not get a table of dashes').not.toMatch(/Humans/);
  });

  it('keeps the columns lined up when one arm has a side and another does not', () => {
    // Taken across all the arms rather than per arm, so a reader comparing
    // two rows down the page is comparing the same column.
    const text = report([
      arm('with', [outcome({ sides: ['orc', 'human', 'hivekin'] })]),
      arm('without', [outcome({ sides: ['orc', 'human'] })]),
    ]);
    const hive = text.split('\n').filter((l) => /^without/.test(l) && / - /.test(`${l} `));
    expect(text).toMatch(/Hivekin/);
    // The arm that had no Hive still gets a row in the Hive block, dashed.
    expect(hive.length, 'the arm without a Hive should still have a row').toBeGreaterThan(0);
  });
});

describe('the raw rows name their own columns', () => {
  it('writes a header built from the same list as the rows', () => {
    // The old header was written out by hand in `sweep.run.test.ts`, some
    // distance from the code that produced the columns, and had drifted: it
    // called the deepest-group pair `orcL/humL` and offered no units column
    // at all. Section 138 then wrote a prediction about "Kingdom units"
    // against it, which could not be tested.
    const rows = rawRows([arm('a', [outcome({ sides: ['orc', 'human', 'hivekin'] })])]);
    const [header, first] = rows.split('\n');
    expect(header).toContain('hivekinCities');
    expect(header).toContain('orcUnits');
    expect(header, 'the winner is a faction now, not a seat').toContain('winner');
    expect(
      header.split('\t').length,
      'every column in the header has a value under it',
    ).toBe(first.split('\t').length);
  });

  it('names the winner by faction, so a column can be grouped on it', () => {
    const rows = rawRows([
      arm('a', [outcome({ sides: ['orc', 'hivekin'], winner: 1, winnerFaction: 'hivekin' })]),
    ]);
    const header = rows.split('\n')[0].split('\t');
    const line = rows.split('\n')[1].split('\t');
    expect(line[header.indexOf('winner')]).toBe('hivekin');
  });

  it('has a column for every faction in the table, and no more', () => {
    const rows = rawRows([arm('a', [outcome({ sides: FACTION_IDS })])]);
    const header = rows.split('\n')[0];
    for (const f of FACTION_IDS) {
      expect(header, `${f} has no columns`).toContain(`${f}Cities`);
    }
  });
});

/**
 * Section 183: banked gold and the tribute tally, in the report.
 *
 * These are here because of the *way* section 180 failed. It wrote down what
 * to read before it ran, the reading named a quantity, and the quantity had
 * no column -- so 324 games came back unable to answer the question they were
 * run for. Nothing was broken, so nothing caught it. A test that the column
 * reaches the page is the cheapest thing that would have.
 */
describe('banked gold and what a treaty billed (section 183)', () => {
  it('puts banked gold on the same line as wins and gone, not in a table of its own', () => {
    const text = report([
      arm('a', [
        outcome({ sides: ['orc', 'human'], gold: { orc: 700, human: 200 } }),
        outcome({ sides: ['orc', 'human'], gold: { orc: 500, human: 100 } }),
      ]),
    ]);
    const block = text.split('\n\n').find((b) => b.startsWith('Orcs'))!;
    const [head, , row] = block.split('\n');
    // The reading section 180 asked for is gold *together with* wins and
    // gone, so the test is that one line carries all three.
    for (const col of ['wins', 'gone', 'gold']) {
      expect(head, `${col} is not on the side's line`).toContain(col);
    }
    expect(row, 'the mean of 700 and 500').toContain('600');
  });

  it('tells never-billed from rarely-billed, which a mean of treaties cannot', () => {
    // One game in fifty is 2%. As a mean number of treaties a game it is
    // 0.02, which prints as 0.0 and reads as never -- and "is the Hive ever
    // billed at all" is the question the column exists for.
    const once = outcome({ sides: ['hivekin'], tributeBilled: { hivekin: 1 } });
    const never = outcome({ sides: ['hivekin'], tributeBilled: { hivekin: 0 } });
    const text = report([arm('a', [once, ...Array.from({ length: 49 }, () => never)])]);
    const block = text.split('\n\n').find((b) => b.startsWith('Hivekin'))!;
    expect(block.split('\n')[0]).toContain('billed');
    expect(block, 'one game in fifty is 2%, not 0.0').toContain('2%');

    const none = report([arm('a', Array.from({ length: 50 }, () => never))]);
    expect(
      none.split('\n\n').find((b) => b.startsWith('Hivekin'))!,
      'and never billed reads 0%',
    ).toContain('0%');
  });

  it('gives the raw rows a gold column that cannot be mistaken for route income', () => {
    const rows = rawRows([arm('a', [outcome({ sides: ['orc', 'human'] })])]);
    const header = rows.split('\n')[0].split('\t');
    for (const col of ['orcGold', 'orcRouteGold', 'humanTributePaid', 'humanTributeBilled']) {
      expect(header, `${col} is missing`).toContain(col);
    }
    expect(header.indexOf('orcGold')).not.toBe(header.indexOf('orcRouteGold'));
  });
});

describe('who bought a town and who was bought from (section 184)', () => {
  it('prints towns bought and towns sold beside the gold they cost', () => {
    const text = report([
      arm('a', [
        outcome({ sides: ['human', 'wandering'], townsBought: { human: 2, wandering: 0 } }),
        outcome({ sides: ['human', 'wandering'], townsBought: { human: 1, wandering: 0 } }),
      ]),
    ]);
    const block = text.split('\n\n').find((b) => b.startsWith('Humans'))!;
    const [head, , row] = block.split('\n');
    for (const col of ['gold', 'bought', 'sold']) {
      expect(head, `${col} is not on the side's line`).toContain(col);
    }
    expect(row, 'the mean of 2 and 1').toContain('1.50');
  });

  /**
   * **The column the section was actually missing.** `captures` counts every
   * change of a city's owner however it happened, so a bought town is a
   * capture by that definition -- which is why "cities move but captures do
   * not" could not be read off the last run. Two sides can have identical
   * captures and opposite stories about why.
   */
  it('tells a side that buys from a side that is bought from', () => {
    const text = report([
      arm('a', [
        outcome({
          sides: ['human', 'wandering'],
          townsBought: { human: 1, wandering: 0 },
          townsLost: { human: 0, wandering: 1 },
        }),
      ]),
    ]);
    const buyer = text.split('\n\n').find((b) => b.startsWith('Humans'))!.split('\n')[2];
    const seller = text.split('\n\n').find((b) => b.startsWith('Wanderin'))!.split('\n')[2];
    expect(buyer, 'the buyer bought one and lost none').toMatch(/1\.00\s+0\.00/);
    expect(seller, 'the seller bought none and lost one').toMatch(/0\.00\s+1\.00/);
  });

  it('gives the raw rows both halves, per side', () => {
    const rows = rawRows([arm('a', [outcome({ sides: ['orc', 'human'] })])]);
    const header = rows.split('\n')[0].split('\t');
    for (const col of ['orcTownsBought', 'orcTownsLost', 'humanTownsBought', 'humanTownsLost']) {
      expect(header, `${col} is missing`).toContain(col);
    }
  });
});

/**
 * Section 203: detection, in columns, before the arm that moves it runs.
 *
 * The same guard as section 183's above, and for the same reason. Section 201
 * ended with a lever and a question it could not answer -- whether doubling
 * the odds in `searchFrom` is worth anything -- and every quantity in that
 * question was a `SPY_TRACE` field the harness did not print. Section 180
 * spent 92 minutes finding out what that costs.
 */
describe('the detection chain (section 203)', () => {
  it('prints the sweep, the two ladders, the finds and what the agents still did', () => {
    const text = report([
      arm('a', [
        outcome({ sides: ['orc', 'human'], spyFinds: 4, spyRollsDressed: 6 }),
        outcome({ sides: ['orc', 'human'], spyFinds: 2, spyRollsDressed: 4 }),
      ]),
    ]);
    const lines = text.split('\n');
    const head = lines.find((l) => l.startsWith('detection'))!;
    for (const col of ['sweeps', 'dressed', 'hidden', 'finds', 'fHidden', 'reads', 'wrecked', 'lost']) {
      expect(head, `${col} is not on the detection line`).toContain(col);
    }
    const row = lines[lines.indexOf(head) + 2];
    expect(row, 'the mean of 4 and 2 finds').toContain('3.00');
    expect(row, 'and the mean of 6 and 4 rolls').toContain('5.00');
  });

  it('keeps the two ladders apart, which is the whole point of the split', () => {
    // A total of eight rolls that is seven dressed and one hidden is a
    // different fact from four and four, and `SPY.finds` prices only one of
    // them. Section 201 read one blended rate against one of the two bases.
    const text = report([
      arm('a', [outcome({ sides: ['orc'], spyRollsDressed: 7, spyRollsHidden: 1 })]),
    ]);
    const row = text.split('\n').find((l) => /^a\s/.test(l) && /7\.00/.test(l))!;
    expect(row).toMatch(/7\.00\s+1\.00/);
  });

  it('puts the agents a side still has beside its wins, not in a table of its own', () => {
    // The per-side half of the reading: a find makes `appearsTo` stop lying to
    // the finder, so the AI starts scoring that unit as an enemy. Whether it
    // then kills it is a per-side question and belongs on the per-side line.
    const text = report([
      arm('a', [
        outcome({ sides: ['orc', 'human'], agents: { orc: 3, human: 1 } }),
        outcome({ sides: ['orc', 'human'], agents: { orc: 1, human: 1 } }),
      ]),
    ]);
    const block = text.split('\n\n').find((b) => b.startsWith('Orcs'))!;
    const [head, , row] = block.split('\n');
    for (const col of ['wins', 'units', 'agents']) {
      expect(head, `${col} is not on the side's line`).toContain(col);
    }
    expect(row, 'the mean of 3 and 1').toContain('2.00');
  });

  it('says when a find landed, pooled over the finds and not over the games', () => {
    // The column exists because section 201's own arithmetic and the
    // prediction beside it cannot both hold: better odds may buy the same
    // bounded stock of finds *sooner* rather than more of them, and a mean
    // over games would let a game with one late find outweigh one with nine
    // early ones.
    const text = report([
      arm('a', [
        outcome({ sides: ['orc'], spyFinds: 9, spyFindTurns: 900 }),
        outcome({ sides: ['orc'], spyFinds: 1, spyFindTurns: 300 }),
      ]),
    ]);
    const lines = text.split('\n');
    const head = lines.find((l) => l.startsWith('detection'))!;
    expect(head).toContain('when');
    // 1,200 turns over 10 finds is 120, not the 150 a mean of per-game means
    // would give.
    expect(lines[lines.indexOf(head) + 2]).toContain('120');
  });

  it('reads zero rather than a turn when nothing was found at all', () => {
    const text = report([arm('a', [outcome({ sides: ['orc'], spyFinds: 0, spyFindTurns: 0 })])]);
    const lines = text.split('\n');
    const head = lines.find((l) => l.startsWith('detection'))!;
    const row = lines[lines.indexOf(head) + 2];
    // Turn zero does not exist in a played game, so it cannot be mistaken for
    // one -- and a NaN here would print as `NaN` and stop the column being
    // read at all.
    expect(row).not.toContain('NaN');
    // Found by name rather than by counting back from the end: this assertion
    // read `slice(-4)[0]` until section 210 added a column to its right, and
    // then silently started asserting about `reads` instead -- which is the
    // same class of fault as a column named for the wrong field.
    const cols = head.trim().split(/\s+/);
    const at = cols.indexOf('when');
    expect(at, 'the `when` column is still in the header').toBeGreaterThan(0);
    expect(row.trim().split(/\s+/)[at]).toBe('0');
  });

  it('counts the agents a side lost, which is not the same as the ones it has', () => {
    // `lost` in the detection table is the two ways the *rules* take an agent.
    // Being killed for having been seen through is not one of them, and it is
    // the whole mechanism this section is about, so it has its own column.
    const text = report([
      arm('a', [
        outcome({
          sides: ['orc', 'human'],
          agents: { orc: 1, human: 1 },
          agentsLost: { orc: 4, human: 0 },
        }),
      ]),
    ]);
    const block = text.split('\n\n').find((b) => b.startsWith('Orcs'))!;
    const [head, , row] = block.split('\n');
    expect(head, 'and it is not called lost, which is taken').toContain('aGone');
    expect(head).not.toContain('lost');
    expect(row).toMatch(/1\.00\s+4\.00/);
  });

  it('gives the raw rows every detection column, the global ones included', () => {
    const rows = rawRows([arm('a', [outcome({ sides: ['orc', 'human'] })])]);
    const [header, first] = rows.split('\n');
    for (const col of [
      'sweeps',
      'rollsDressed',
      'rollsHidden',
      'finds',
      'findsHidden',
      'spyLost',
      'orcAgents',
    ]) {
      expect(header.split('\t'), `${col} is missing`).toContain(col);
    }
    expect(
      header.split('\t').length,
      'every column in the header still has a value under it',
    ).toBe(first.split('\t').length);
  });

  it('names the global loss column for the field it carries, not for the per-side one', () => {
    // The first version of this header called the global column `agentsLost`,
    // which is the name of the per-side field -- so a reader pairing the file
    // by that name got the rules' two routes (caught, lost at the works) while
    // believing they had the board watcher's count of agents that left the map.
    // The two differ by more than an order of magnitude, and nothing failed.
    const rows = rawRows([
      arm('a', [
        outcome({ sides: ['orc', 'human'], spyLost: 3, agentsLost: { orc: 40, human: 50 } }),
      ]),
    ]);
    const [header, first] = rows.split('\n');
    const cols = header.split('\t');
    expect(cols, 'the global column is named after `spyLost`').toContain('spyLost');
    expect(cols, 'and does not wear the per-side name').not.toContain('agentsLost');
    expect(cols).toContain('orcAgentsGone');
    const at = (name: string) => first.split('\t')[cols.indexOf(name)];
    expect(at('spyLost'), 'and it carries spyLost, not either side of the watcher').toBe('3');
    expect(at('orcAgentsGone')).toBe('40');
    expect(at('humanAgentsGone')).toBe('50');
  });
});

describe('section 158: two seats of one side are two columns', () => {
  /**
   * The failure this guards is silent. `each` keyed its columns by faction,
   * so a second Horde overwrote the first and the report showed one Horde
   * with the twin's numbers -- no error, no warning, and a table that still
   * looked entirely reasonable.
   */
  const twinArm = (): ArmResult =>
    arm('twins', [
      outcome({ sides: ['orc', 'orc#2', 'human'], cities: { orc: 6, 'orc#2': 2, human: 4 } }),
    ]);

  it('gives the twin a column of its own', () => {
    const row = summarise([twinArm()])[0];
    expect(row.sides, 'three seats, two of them Hordes').toEqual(['orc', 'orc#2', 'human']);
    expect(row.cities.orc, "the original's own figure, not the pair summed").toBe(6);
    expect(row.cities['orc#2']).toBe(2);
  });

  it('heads the twin column so it can be told from its original', () => {
    const text = report([twinArm()]);
    expect(text).toContain('#2');
  });

  it('leaves a five-sided report exactly as it was', () => {
    // The reason the seat id of a first seat is the plain faction id: every
    // report, header and saved fixture must be untouched until a twin is
    // actually in the game.
    const plain = arm('plain', [outcome({ sides: ['orc', 'human'] })]);
    expect(summarise([plain])[0].sides).toEqual(['orc', 'human']);
    expect(report([plain])).not.toContain('#2');
  });
});

describe('section 158 second run: the kin table splits by side', () => {
  /**
   * The first run seated one twin, so every kin figure it printed was a Horde
   * figure and the claim -- Kingdoms keep what Hordes tear up -- had nothing
   * to be read against. Pooling the two pairs would make the same table again
   * with twice the denominator.
   */
  const bothTwins = (over: Partial<Outcome> = {}): Outcome =>
    outcome({
      sides: ['orc', 'orc#2', 'human', 'human#2'],
      kinPairsBy: { orc: 1, human: 1 },
      kinMetBy: { orc: 1, human: 1 },
      ...over,
    });

  it('prints a row per twinned side, with its own kept share', () => {
    const text = report([
      arm('seven', [
        bothTwins({ kinSignedBy: { orc: 2, human: 2 }, kinBrokeBy: { orc: 2, human: 0 } }),
      ]),
    ]);
    expect(text, 'the table is printed at all').toContain('kin by side');
    const rows = text.split('\n').filter((l) => l.startsWith('seven') && /\d%|\s-\s/.test(l));
    const horde = rows.find((l) => l.includes('Orcs'));
    const kingdom = rows.find((l) => l.includes('Humans'));
    expect(horde, 'the Horde pair kept none of two').toMatch(/0%\s*$/);
    expect(kingdom, 'the Kingdom pair kept both').toMatch(/100%\s*$/);
  });

  it('keeps the two sides apart rather than pooling them', () => {
    const row = summarise([
      arm('seven', [
        bothTwins({ kinSignedBy: { orc: 3, human: 1 }, kinBrokeBy: { orc: 3, human: 0 } }),
        bothTwins({ kinSignedBy: { orc: 1, human: 1 }, kinBrokeBy: { orc: 1, human: 0 } }),
      ]),
    ])[0];
    // Totals, not per-game means: a kept share is one total over another and
    // a ratio of two means is a different number.
    expect(row.kinSignedBy.orc).toBe(4);
    expect(row.kinSignedBy.human).toBe(2);
    expect(row.kinBrokeBy.orc).toBe(4);
    expect(row.kinBrokeBy.human).toBe(0);
    expect(row.kinPairsBy.orc, 'two games, one pair each').toBe(2);
  });

  it('prints no kin table at all when nobody has a twin', () => {
    const text = report([arm('five', [outcome({ sides: ['orc', 'human'] })])]);
    expect(text, 'a header over nothing is worse than no header').not.toContain('kin by side');
  });

  it('carries the per-side counts into the raw file', () => {
    const rows = rawRows([
      arm('seven', [bothTwins({ kinSignedBy: { orc: 2 }, kinBrokeBy: { orc: 1 } })]),
    ]);
    const lines = rows.split('\n');
    const head = lines[0].split('\t');
    expect(head).toContain('orcKinMade');
    expect(head).toContain('humanKinMade');
    const cell = (name: string) => lines[1].split('\t')[head.indexOf(name)];
    expect(cell('orcKinMade')).toBe('2');
    expect(cell('orcKinBroke')).toBe('1');
    // A side with a pair that signed nothing is a zero, not a gap.
    expect(cell('humanKinMade')).toBe('0');
    expect(cell('humanKinPairs')).toBe('1');
  });
});

describe('the shell table, section 223', () => {
  /** Two warship turns in one game, one of them a shot taken. */
  const gunnery = (over: Partial<Outcome>): Outcome =>
    outcome({
      sides: ['orc', 'human'],
      shellTurns: 10,
      shellChances: 4,
      shellShots: 3,
      shellDamage: 12,
      shellKills: 1,
      shellAtTarget: 2,
      shellDry: 4,
      shellDryTry: 2,
      shellRestocks: 1,
      ...over,
    });

  /** The table's own block, header and rows, or nothing if it was dropped. */
  function shellBlock(text: string): string[] | null {
    const block = text.split('\n\n').find((b) => b.startsWith('shell'));
    return block ? block.split('\n').filter((l) => l.trim() !== '' && !/^-+$/.test(l)) : null;
  }

  it('prints nothing at all for a run with no warship in it', () => {
    // A continent sweep must not grow an empty table of naval columns.
    const text = report([arm('a', [outcome({ sides: ['orc', 'human'] })])]);
    expect(shellBlock(text)).toBeNull();
  });

  it('gives every counter a column, and lines the row up under it', () => {
    // The defect this is against is section 207's, where a column was headed
    // for one field and carried another, and 2.5 a game read as 36.
    const text = report([arm('a', [gunnery({})])]);
    const [head, row] = shellBlock(text)!;
    expect(head.trim().split(/\s+/)).toEqual([
      'shell', 'set', 'turns', 'chances', 'shots', 'onTgt', 'dmg/shot', 'kills', 'dry', 'goHome', 'restock',
    ]);
    expect(row.trim().split(/\s+/)).toHaveLength(head.trim().split(/\s+/).length);
  });

  it('reports damage per shot, and the rest a game', () => {
    const text = report([arm('a', [gunnery({}), gunnery({ shellShots: 1, shellDamage: 8 })])]);
    const row = shellBlock(text)![1].trim().split(/\s+/);
    // Two games: four shots and twenty damage between them, so two a game and
    // five a shot. The per-shot figure is the one that cannot be read off the
    // others, which is why it is the one printed.
    expect(row[4], 'shots a game').toBe('2.0');
    expect(Number(row[6]), 'damage a shot').toBeCloseTo(20 / 4, 1);
  });

  it('separates shots on an invasion target from shots at passers-by', () => {
    // Section 118 asked for a garrison softened before a landing. A run where
    // `shots` is healthy and `onTgt` is nearly nil has built a coastal
    // nuisance instead, and the table has to be able to say so.
    const text = report([arm('a', [gunnery({ shellShots: 6, shellAtTarget: 0 })])]);
    const row = shellBlock(text)![1].trim().split(/\s+/);
    expect(row[4], 'shots a game').toBe('6.0');
    expect(row[5], 'none of them at a town anybody is landing at').toBe('0.0');
  });

  it('keeps the three magazine columns together, in the order they read in', () => {
    // `dry` is turns begun empty, `goHome` those of them that reached the
    // restock branch rather than being taken by the ram or the hunt, and
    // `restock` those that ended with a full magazine. A warship kept at sea
    // by the hunt is a different complaint from one that goes home and finds
    // no port, and only the three side by side tell them apart.
    const text = report([
      arm('a', [gunnery({ shellDry: 30, shellDryTry: 4, shellRestocks: 1 })]),
    ]);
    const row = shellBlock(text)![1].trim().split(/\s+/);
    expect(row[8], 'turns begun empty').toBe('30.0');
    expect(row[9], 'of those, turns that got as far as going home').toBe('4.0');
    expect(row[10], 'of those, turns that ended full').toBe('1.0');
  });
});

describe('the ending road columns, section 227', () => {
  it('prints road and works in every per-side block', () => {
    const text = report([arm('a', [outcome({ sides: ['orc', 'wandering'] })])]);
    const head = text.split('\n').find((l) => l.includes('wins') && l.includes('techs'));
    expect(head, 'the per-side block header').toBeDefined();
    expect(head).toContain('road');
    expect(head).toContain('works');
  });

  it('reads the road column as a share and the works column as a count', () => {
    const sides = ['orc', 'wandering'];
    const text = report([
      arm('a', [
        outcome({ sides, endRoad: { orc: 1, wandering: 1 }, endWorks: { orc: 3, wandering: 3 } }),
        outcome({ sides, endRoad: { orc: 0, wandering: 0 }, endWorks: { orc: 0, wandering: 0 } }),
      ]),
    ]);
    // Half the games learned it, and the works average 1.5 of three.
    expect(text, 'a half-and-half road reads as a percentage').toMatch(/50%/);
    expect(text, 'and the works as a mean').toMatch(/1\.5/);
  });

  it('averages the road over the games that carry it, which the capture relies on', () => {
    // A **contract** test, not a change test: `meanPerSide` already divided by
    // the values it saw, and this passes against the sweep as it was. It is
    // kept because section 227's conditional columns depend on exactly that
    // and would break silently if it ever became "divide by every game".
    // What the conditional itself does is in `tests/endingColumns.test.ts`,
    // which cannot be written here -- this file hand-builds outcomes and so
    // never runs the capture.
    const sides = ['wandering'];
    const text = report([
      arm('a', [
        outcome({ sides, endRoad: { wandering: 1 }, endWorks: { wandering: 2 } }),
        // Eliminated: no city, so the capture emits nothing for either column.
        outcome({ sides, cities: { wandering: 0 }, endRoad: {}, endWorks: {} }),
      ]),
    ]);
    const row = text.split('\n').find((l) => l.startsWith('a ') && l.includes('100%'));
    expect(row, 'the road is a share of the games it was still in').toBeDefined();
  });

  it('separates the road from the works, which is the whole point of the pair', () => {
    // A side that learns the advance every game and builds nothing is stopped
    // by the price; the columns have to be able to say that separately.
    const sides = ['wandering'];
    const text = report([
      arm('a', [
        outcome({ sides, endRoad: { wandering: 1 }, endWorks: { wandering: 0 } }),
        outcome({ sides, endRoad: { wandering: 1 }, endWorks: { wandering: 0 } }),
      ]),
    ]);
    const row = text.split('\n').find((l) => l.startsWith('a ') && l.includes('100%'));
    expect(row, 'the road reads 100% while the works read zero').toBeDefined();
  });
});

describe('the hold table, section 224', () => {
  /** A game with four chances to wait, three taken, two of them worth it. */
  const waiting = (over: Partial<Outcome>): Outcome =>
    outcome({
      sides: ['orc', 'human'],
      holdChances: 4,
      holdStarts: 3,
      holdTurns: 5,
      holdShells: 4,
      holdShelled: 2,
      holdCleared: 1,
      holdGaveUp: 1,
      ...over,
    });

  function holdBlock(text: string): string[] | null {
    const block = text.split('\n\n').find((b) => b.startsWith('hold'));
    return block ? block.split('\n').filter((l) => l.trim() !== '' && !/^-+$/.test(l)) : null;
  }

  it('prints nothing at all for a run where no landing ever had the chance', () => {
    const text = report([arm('a', [outcome({ sides: ['orc', 'human'] })])]);
    expect(holdBlock(text)).toBeNull();
  });

  it('prints on the control, where the chance arose and nobody waited', () => {
    // The existence read. A control row of chances with no held turns is the
    // whole reason the column is counted on every arm.
    const text = report([
      arm('a', [
        waiting({
          holdStarts: 0,
          holdTurns: 0,
          holdShells: 0,
          holdShelled: 0,
          holdCleared: 0,
          holdGaveUp: 0,
        }),
      ]),
    ]);
    const row = holdBlock(text)![1].trim().split(/\s+/);
    expect(row[2], 'the situation arose four times').toBe('4.0');
    expect(row[3], 'and nobody waited').toBe('0.0');
  });

  it('gives every counter a column, and lines the row up under it', () => {
    const text = report([arm('a', [waiting({})])]);
    const [head, row] = holdBlock(text)!;
    expect(head.trim().split(/\s+/)).toEqual([
      'hold', 'set', 'chances', 'held', 'turns', 'shells', 'shelled', 'cleared', 'gaveUp',
    ]);
    expect(row.trim().split(/\s+/)).toHaveLength(head.trim().split(/\s+/).length);
  });

  it('separates a wait that bought something from one that bought two free turns', () => {
    // `shelled` against `held` is the question the table exists to answer. A
    // run where boats wait and no shell ever lands is worse than not waiting,
    // and has to be readable as such at a glance.
    const text = report([
      arm('a', [waiting({ holdStarts: 9, holdShells: 0, holdShelled: 0, holdGaveUp: 9 })]),
    ]);
    const row = holdBlock(text)![1].trim().split(/\s+/);
    expect(row[3], 'nine landings waited').toBe('9.0');
    expect(row[6], 'and not one shell landed on any of them').toBe('0.0');
    expect(row[8], 'every one of them ran the clock out').toBe('9.0');
  });

  it('keeps what was shelled apart from what merely emptied', () => {
    // The defect this replaced: a column that read "nobody standing there now"
    // as the wait having worked, which a garrison stepping out of the town
    // satisfies for free. The pair side by side says how much of the clearing
    // we can actually claim.
    const text = report([
      arm('a', [waiting({ holdStarts: 8, holdShells: 1, holdShelled: 1, holdCleared: 7 })]),
    ]);
    const row = holdBlock(text)![1].trim().split(/\s+/);
    expect(row[6], 'one hold had a shell land on it').toBe('1.0');
    expect(row[7], 'and seven ended with the town empty regardless').toBe('7.0');
  });
});
