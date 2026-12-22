import { describe, expect, it } from 'vitest';
import { FACTION_IDS, SEAT_IDS, TWINS, TWIN_MARK, factionOfSeat, hasTwin, seatName } from '../src/model/factions';

/**
 * Section 158: the couplings that make singular lookups safe.
 *
 * Fourteen places in this project ask `players.find(p => p.faction === x)` and
 * take the one answer. Measured, **thirteen of them are sound** -- every one
 * asks after a side that cannot be seated twice. They are not bugs and
 * rewriting them would be fourteen changes to working code.
 *
 * What they are is a **standing assumption**, and the cost of it coming
 * untrue is silence: the lookup would go on returning the first of two seats
 * and nothing would report it. So the assumption is written down here, where
 * adding a twin to one of those sides fails loudly and names the caller it
 * would break.
 */

describe('the sides that may never be seated twice', () => {
  const singular: Array<[string, string]> = [
    ['hivekin', '`hivekin.ts` hivekinOf, which the ending price and emergence both read'],
    ['wandering', 'the escort and wanderer probes, which measure one seat as the side'],
    ['unbound', 'the unbound probe, same'],
  ];

  for (const [faction, who] of singular) {
    it(`${faction} has no twin, because ${who} assumes it`, () => {
      expect(hasTwin(faction as never), `a twin here silently halves ${who}`).toBe(false);
    });
  }

  it('only the two Jeremy named duplicate, so seven seats is the ceiling', () => {
    expect(Object.keys(TWINS).sort()).toEqual(['human', 'orc']);
    expect(SEAT_IDS).toHaveLength(FACTION_IDS.length + 2);
  });
});

describe('reading a seat id back', () => {
  it('gives the faction behind either seat', () => {
    expect(factionOfSeat('orc')).toBe('orc');
    expect(factionOfSeat(`orc${TWIN_MARK}`)).toBe('orc');
  });

  it('names a twin by its own name', () => {
    expect(seatName('orc')).toBe('The Bleeding Skull Horde');
    expect(seatName(`orc${TWIN_MARK}`)).toBe(TWINS.orc!.civName);
    expect(seatName(`orc${TWIN_MARK}`)).not.toBe(seatName('orc'));
  });

  it('leaves a side with no twin reading exactly as its faction id', () => {
    // The property every unchanged report depends on.
    for (const f of FACTION_IDS) {
      if (!hasTwin(f)) expect(SEAT_IDS.filter((s) => factionOfSeat(s) === f)).toEqual([f]);
    }
  });
});
