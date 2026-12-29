// Section 232: how deep a side may let its own ending road sink.
//
// Section 231 fixed the Wandering Folk by *naming* two advances their list had
// never asked for, and measured it: `road` 16 of 64 survivors to 40 of 59,
// `cir` 0 of 108 to 11, every other side flat. That moved them from the one
// seat the field could distinguish (4 wins of 108, p = 0.0002) to inside
// chance at 12.
//
// The seat that stands out now is the Horde, at 8 of 108 against a field mean
// of 21 -- and their problem is the other one. Every stop on their road is
// listed, `somebody-knocked` is already placed deliberately behind its own
// line's prerequisite (section 110 measured that and moved it there), and the
// road is the cheapest in the game bar the Hive's: 480 beakers marked up,
// against the Kingdom's 1199 and the Unbound's 1230. It still sits at 30 of
// 35, because the tail of the road is interleaved with everything else.
//
//   | their road           | position |
//   |----------------------|----------|
//   | The Meaning of Orc   | 4        |
//   | To Be An Orc         | 9        |
//   | Axes                 | 11       |
//   | Axes Make You Crazy  | **24**   |
//   | The Dead are Messed Up | **29** |
//   | Somebody Knocked     | **30**   |
//
// Twelve advances and 1065 beakers stand between position 11 and 24, four more
// and 482 between 24 and 29.
//
// So this lever asks "how deep may it sink", not "is it listed", and unlike
// section 231's change that is a dose with a ladder.
//
// **Two rulings of Jeremy's, 2026-12-29, and both are asserted below.**
// General rather than Horde-scoped, because the Kingdom (27 of 30) and the
// Unbound (20 of 30) have the same shape and a faction-scoped lever would be
// rebuilt for them later. And only the stops *below* the line move: lifting a
// whole road would drag the Horde's three early unit advances down from 4, 9
// and 11, which is the failure the army-composition test caught twice when
// `someone-elses-business` was placed high.
//
// The last test is the one to read before choosing a ladder: it prints what
// each side's hoist actually does at a given depth, so the arms are picked off
// the mechanism rather than off the Horde's row alone.
import { afterEach, describe, expect, it } from 'vitest';
import { PERSONALITIES } from '../src/ai/ai';
import { FACTION_IDS } from '../src/model/factions';
import { TECHS, TECHS_BY_ID } from '../src/model/techs';
import { ENDING_HOIST, endingRoadIds, hoistEndingRoad } from '../src/sim/endings';
import { researchOrder } from '../src/sim/spying';
import type { FactionId } from '../src/model/types';

const WAS = ENDING_HOIST.at;
afterEach(() => {
  ENDING_HOIST.at = WAS;
});

const listOf = (faction: FactionId) =>
  researchOrder(
    PERSONALITIES[faction].techPriority.filter((x, i, all) => all.indexOf(x) === i),
    faction,
  );

describe('the road a hoist would move, section 232', () => {
  it('reads the road off the ending flag, in dependency order', () => {
    const road = endingRoadIds('orc');
    expect(road[road.length - 1]).toBe('somebody-knocked');
    // Dependency order, so no advance appears before one it needs. Asserted
    // generally rather than against a written-out road, because the point of
    // reading it off the flag is that a tree edit keeps it right.
    for (const faction of FACTION_IDS) {
      const ids = endingRoadIds(faction);
      ids.forEach((id, at) => {
        for (const prereq of TECHS_BY_ID[id].prereqs) {
          const where = ids.indexOf(prereq);
          if (where >= 0) expect(where, `${faction}: ${prereq} before ${id}`).toBeLessThan(at);
        }
      });
    }
  });

  it('leaves out the free advance every side starts with', () => {
    // A side holds it from turn one, so it is on no list and hoisting it would
    // shuffle the list for nothing.
    for (const faction of FACTION_IDS) {
      for (const id of endingRoadIds(faction)) {
        expect(TECHS_BY_ID[id].cost, `${faction}: ${id}`).toBeGreaterThan(0);
      }
    }
  });

  it('ships at rung 20, and off is still the identity', () => {
    // The shipped rung is pinned here rather than left to `control()`, because
    // it is the one number the 324-game ladder bought and a later edit to it
    // should have to come past a failing test. Off has to stay the exact
    // identity -- `toBe`, not `toEqual` -- because the control cell of that
    // ladder is the claim that the lever off is the game before the section.
    expect(ENDING_HOIST.at).toBe(20);
    ENDING_HOIST.at = null;
    for (const faction of FACTION_IDS) {
      const list = PERSONALITIES[faction].techPriority;
      expect(hoistEndingRoad(list, faction)).toBe(list);
    }
  });
});

describe('what the hoist moves, section 232', () => {
  it('moves only the stops below the line, and leaves the early ones alone', () => {
    const before = listOf('orc');
    const early = ['orc-meaning', 'to-be-an-orc', 'axes'].map((id) => before.indexOf(id));
    ENDING_HOIST.at = 14;
    const after = listOf('orc');
    // The three deep stops arrive at the line, in road order.
    expect(after.slice(14, 17)).toEqual(['axes-crazy', 'dead-messed-up', 'somebody-knocked']);
    // And the three shallow ones have not moved at all. This is the assertion
    // the ruling is about: a hoist that pushed these down to buy the ending
    // would be the army-composition mistake again.
    expect(['orc-meaning', 'to-be-an-orc', 'axes'].map((id) => after.indexOf(id))).toEqual(early);
  });

  it('keeps every entry, exactly once', () => {
    for (const at of [0, 5, 14, 20, 999]) {
      ENDING_HOIST.at = at;
      for (const faction of FACTION_IDS) {
        const before = listOf('orc') && PERSONALITIES[faction].techPriority;
        const after = listOf(faction);
        expect(after, `${faction} at ${at}`).toHaveLength(new Set(after).size);
        expect([...after].sort(), `${faction} at ${at}`).toEqual([...new Set(before)].sort());
      }
    }
  });

  it('does nothing to a side whose road is already above the line', () => {
    // The Hive's ending is third. There is nothing to pull up, and a lever
    // that reshuffled their list anyway would be reaching past what it says.
    ENDING_HOIST.at = 14;
    const hive = listOf('hivekin');
    ENDING_HOIST.at = null;
    expect(hive).toEqual(listOf('hivekin'));
  });

  it('is monotone in the dose: a shallower line is a shallower ending', () => {
    const where = (at: number | null) => {
      ENDING_HOIST.at = at;
      return listOf('orc').indexOf('somebody-knocked');
    };
    const off = where(null);
    const twenty = where(20);
    const fourteen = where(14);
    expect(twenty).toBeLessThan(off);
    expect(fourteen).toBeLessThan(twenty);
  });

  it('treats a line past the end as off, because nothing is deeper than it', () => {
    // Not the sink pair's clamp, and the difference is the point. `aiListAt`
    // is where two entries are *put*, so a position past the end has to be
    // pulled back or they fall off. `at` is a depth they may not exceed, so a
    // line past the end is a depth nothing exceeds -- the list is untouched,
    // which is the same thing `null` does and is the honest reading of the
    // number. Asserted so nobody 'fixes' it into a clamp later.
    ENDING_HOIST.at = null;
    const off = listOf('orc');
    ENDING_HOIST.at = 999;
    expect(listOf('orc')).toEqual(off);
    // And one short of the ending's own position is still off: the stop sits
    // at that depth rather than past it.
    ENDING_HOIST.at = off.indexOf('somebody-knocked') + 1;
    expect(listOf('orc')).toEqual(off);
  });

  it('runs after section 195 splice, so the line counts walked positions', () => {
    // `docs/TECH_TREE.md` prints positions in the walked list and this lever's
    // numbers have to mean the same thing, or "30 of 35" is about one list and
    // `at` is about another.
    ENDING_HOIST.at = 14;
    const list = listOf('orc');
    expect(list.indexOf('someone-elses-business')).toBe(5);
    expect(list.indexOf('everyone-has-a-price')).toBe(6);
  });
});

describe('the dose, per side, which is what picks the ladder', () => {
  it('reports where each side ends up at each candidate line', () => {
    const ending = (f: FactionId) =>
      TECHS.find((t) => t.faction === f && t.flags.includes('ending'))!.id;
    const rows: string[] = [];
    for (const faction of FACTION_IDS) {
      const cells: string[] = [];
      for (const at of [null, 20, 14]) {
        ENDING_HOIST.at = at;
        const list = listOf(faction);
        const road = endingRoadIds(faction);
        const moved = road.filter((id) => {
          ENDING_HOIST.at = null;
          const was = listOf(faction).indexOf(id);
          ENDING_HOIST.at = at;
          return was !== listOf(faction).indexOf(id);
        });
        cells.push(`${list.indexOf(ending(faction)) + 1}/${list.length} (${moved.length} moved)`);
      }
      rows.push(`  ${faction.padEnd(10)} off ${cells[0].padEnd(22)} 20 ${cells[1].padEnd(22)} 14 ${cells[2]}`);
    }
    // Printed rather than asserted against written-out numbers: this is the
    // table the ladder is chosen from, and a list edit should change it
    // without failing a test that is not about the edit.
    console.log('\nending position by hoist line:\n' + rows.join('\n'));
    expect(rows).toHaveLength(FACTION_IDS.length);
  });
});
