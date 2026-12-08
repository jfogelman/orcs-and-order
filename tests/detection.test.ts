import { beforeEach, describe, expect, it } from 'vitest';
import {
  DETECT,
  DETECT_TRACE,
  closeDetection,
  noteAttacked,
  noteDied,
  noteFound,
  noteOffered,
  noteSearchResult,
  noteSpyOnBoard,
  recordsFor,
  resetDetection,
} from '../src/sim/detection';
import type { GameState, Unit } from '../src/model/types';

/**
 * Section 204's instrument, tested on its own before it is believed.
 *
 * Everything in this module is gated on `DETECT.watching`, which means the
 * suite and the sweep exercise none of it -- so without these tests the whole
 * probe is code that has never run, and a probe can be broken and green. The
 * two failures worth guarding against are the ones that have actually happened
 * in this repository: a trace that is never reset grows down a run until the
 * last game looks like a finding, and a counter that is structurally zero
 * reads as a result.
 */

const unit = (id: number, owner: number): Unit =>
  ({ id, owner, type: 'skulker', x: 0, y: 0, hp: 10, moves: 1 }) as unknown as Unit;

const at = (turn: number): GameState => ({ turn }) as unknown as GameState;

describe('the detection trace (section 204)', () => {
  beforeEach(() => {
    resetDetection();
    DETECT.watching = true;
  });

  it('records nothing at all while nobody is watching', () => {
    DETECT.watching = false;
    const spy = unit(1, 0);
    noteSpyOnBoard(at(5), spy);
    noteFound(at(6), spy, 1, 'dressed');
    noteAttacked(at(7), spy, 1);
    noteDied(at(8), spy, 'killed', unit(2, 1));
    expect(DETECT_TRACE.records).toHaveLength(0);
    expect(DETECT_TRACE.seen.size).toBe(0);
    expect(DETECT_TRACE.departures).toEqual({});
  });

  it('keeps one record per viewer, because being seen through is per side', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(5), spy);
    noteFound(at(10), spy, 1, 'dressed');
    noteFound(at(14), spy, 2, 'dressed');
    expect(DETECT_TRACE.records).toHaveLength(2);
    expect(recordsFor(1)).toHaveLength(2);
    expect(DETECT_TRACE.records.map((r) => r.viewer)).toEqual([1, 2]);
    expect(DETECT_TRACE.records.map((r) => r.foundAt)).toEqual([10, 14]);
  });

  it('dates the birth from the board watcher, not from the find', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(5), spy);
    noteFound(at(40), spy, 1, 'hidden');
    // The whole hazard comparison rests on this: the turns between 5 and 40
    // are the agent's own baseline, and reading `bornAt` as 40 would throw
    // them away and leave the before-row empty.
    expect(DETECT_TRACE.records[0].bornAt).toBe(5);
    expect(DETECT_TRACE.records[0].foundAt).toBe(40);
  });

  it('does not re-date an agent the watcher sees on every half-turn', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(5), spy);
    noteSpyOnBoard(at(6), spy);
    noteSpyOnBoard(at(90), spy);
    expect(DETECT_TRACE.seen.get(1)?.bornAt).toBe(5);
  });

  it('scores an offer against whatever won, and calls it chosen only if it won', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteFound(at(2), spy, 1, 'dressed');

    // Offered at 8 while something scored 4: it lost, by a factor of two.
    noteOffered(1, 1, 8);
    noteSearchResult({ x: 3, y: 3 }, 4);
    expect(recordsFor(1)![0].offered).toBe(1);
    expect(recordsFor(1)![0].chosen).toBe(0);
    expect(recordsFor(1)![0].closest).toBeCloseTo(2);

    // Offered at 4 and 4 was the winning score: it won.
    noteOffered(1, 1, 4);
    noteSearchResult({ x: 0, y: 0 }, 4);
    expect(recordsFor(1)![0].offered).toBe(2);
    expect(recordsFor(1)![0].chosen).toBe(1);
    expect(recordsFor(1)![0].closest).toBeCloseTo(1);
  });

  it('keeps the best ratio it ever managed, not the last one', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteFound(at(2), spy, 1, 'dressed');
    noteOffered(1, 1, 10);
    noteSearchResult({ x: 1, y: 1 }, 2);
    noteOffered(1, 1, 3);
    noteSearchResult({ x: 1, y: 1 }, 2);
    noteOffered(1, 1, 90);
    noteSearchResult({ x: 1, y: 1 }, 2);
    // 1.5 is the closest it came; the 45 and the 5 are not the question.
    expect(recordsFor(1)![0].closest).toBeCloseTo(1.5);
  });

  it('empties the offer scratch even when nothing was offered', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteFound(at(2), spy, 1, 'dressed');
    noteOffered(1, 1, 5);
    noteSearchResult(null, Infinity);
    const after = recordsFor(1)![0].offered;
    // A second search that offers nothing must not re-score the first one's
    // offer. This is the leak that would make `chosen` climb on its own.
    noteSearchResult({ x: 9, y: 9 }, 1);
    expect(recordsFor(1)![0].offered).toBe(after);
    expect(recordsFor(1)![0].chosen).toBe(0);
  });

  it('ignores offers about an agent nobody has seen through', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteOffered(1, 1, 5);
    noteSearchResult({ x: 1, y: 1 }, 5);
    expect(DETECT_TRACE.records).toHaveLength(0);
  });

  it('ignores offers to a side that did not find it', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteFound(at(2), spy, 1, 'dressed');
    noteOffered(1, 2, 5);
    noteSearchResult({ x: 1, y: 1 }, 5);
    expect(recordsFor(1)![0].offered).toBe(0);
  });

  it('separates an attack by the finder from an attack by anybody', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteFound(at(10), spy, 1, 'dressed');
    noteAttacked(at(12), spy, 3);
    expect(recordsFor(1)![0].attackedAt).toBe(12);
    expect(recordsFor(1)![0].attackedByViewerAt).toBeUndefined();
    noteAttacked(at(20), spy, 1);
    expect(recordsFor(1)![0].attackedAt, 'the first attack keeps its turn').toBe(12);
    expect(recordsFor(1)![0].attackedByViewerAt).toBe(20);
  });

  it('counts every spy departure by cause, found or not', () => {
    const seenAndFound = unit(1, 0);
    const seenOnly = unit(2, 0);
    noteSpyOnBoard(at(1), seenAndFound);
    noteSpyOnBoard(at(1), seenOnly);
    noteFound(at(5), seenAndFound, 1, 'dressed');
    noteDied(at(30), seenAndFound, 'killed', unit(9, 1));
    noteDied(at(40), seenOnly, 'upkeep');
    expect(DETECT_TRACE.departures).toEqual({ killed: 1, upkeep: 1 });
    expect(recordsFor(1)![0].diedAt).toBe(30);
    expect(recordsFor(1)![0].killedByViewer).toBe(true);
  });

  it('does not credit the finder with a kill somebody else made', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteFound(at(5), spy, 1, 'dressed');
    noteDied(at(30), spy, 'killed', unit(9, 4));
    expect(recordsFor(1)![0].killedByViewer).toBe(false);
  });

  it('ignores a death it never saw arrive', () => {
    // A spy the watcher never registered is not in the denominator, so it must
    // not turn up in the causes either -- otherwise the two halves of section
    // 203's open question are counted over different populations.
    noteDied(at(30), unit(77, 0), 'killed');
    expect(DETECT_TRACE.departures).toEqual({});
  });

  it('gives every never-found spy a record when the game closes', () => {
    const found = unit(1, 0);
    const never = unit(2, 3);
    noteSpyOnBoard(at(4), found);
    noteSpyOnBoard(at(7), never);
    noteFound(at(20), found, 1, 'dressed');
    noteDied(at(50), never, 'killed');
    closeDetection();
    expect(DETECT_TRACE.records).toHaveLength(2);
    const control = DETECT_TRACE.records.find((r) => r.unit === 2)!;
    expect(control.viewer, 'no viewer, because nobody found it').toBe(-1);
    expect(control.foundAt).toBeUndefined();
    expect(control.bornAt).toBe(7);
    expect(control.diedAt, 'but it still has a death, which is the whole point').toBe(50);
    expect(control.cause).toBe('killed');
  });

  it('does not give a found agent a second, viewer-less record', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(4), spy);
    noteFound(at(20), spy, 1, 'dressed');
    closeDetection();
    closeDetection();
    expect(DETECT_TRACE.records).toHaveLength(1);
  });

  it('is emptied by reset, so one game cannot pile onto the next', () => {
    const spy = unit(1, 0);
    noteSpyOnBoard(at(1), spy);
    noteFound(at(2), spy, 1, 'dressed');
    noteDied(at(3), spy, 'killed');
    expect(DETECT_TRACE.records).toHaveLength(1);
    resetDetection();
    expect(DETECT_TRACE.records).toHaveLength(0);
    expect(DETECT_TRACE.seen.size).toBe(0);
    expect(DETECT_TRACE.deaths.size).toBe(0);
    expect(DETECT_TRACE.departures).toEqual({});
    expect(DETECT_TRACE.vanished).toBe(0);
    // And the id index with it: a record about unit 1 from the last game would
    // otherwise collect this game's offers.
    expect(recordsFor(1)).toBeUndefined();
  });
});
