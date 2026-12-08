import type { GameState, Unit } from '../model/types';

/**
 * Section 204: what happens to an agent after it is seen through.
 *
 * Section 203 took the detection odds to their cap, won a third more finds
 * (t = +3.86) and bought nothing with them -- towns read, works wrecked,
 * agents lost and agents alive all held, with towns read bounded to
 * [-7.1%, +5.9%] of its own baseline. So the link that has never been tested
 * is the one *after* the find, and three different things would explain the
 * null:
 *
 * 1. The finder's target search never sees it.
 * 2. It is scored and always loses to something else.
 * 3. It is picked, but too late for the agent's remaining work to matter.
 *
 * A sweep cannot tell those apart, because they want a count per *agent*
 * rather than per game. That is what this module holds.
 *
 * **A leaf on purpose.** It imports types and nothing else, so the four places
 * that have to report into it -- `searchFrom` in `spying.ts`,
 * `nearestEnemyTarget` in `ai/ai.ts`, and `resolveCombat` and `destroyUnit`
 * in `combat.ts` -- can each import it without making a cycle. Section 203
 * had to put its agent counter in the sweep harness instead of in
 * `destroyUnit` for exactly this reason: `spying.ts` already imports
 * `awardXp` from `combat.ts`, so a counter *there* reaching back into
 * `spying.ts` would close the loop. Nothing in here reaches anywhere.
 *
 * **Off unless a probe turns it on.** `DETECT.watching` gates every call
 * site, so ordinary play, the test suite and the sweep pay one boolean read.
 * The records are per game and `resetDetection` is the probe's job between
 * games -- see the note on `a probe can be broken and green`: a module global
 * nothing resets grows down a run and the last game looks like a finding.
 */
export const DETECT = {
  /** Whether the hooks record anything at all. */
  watching: false,
};

/** Which ladder priced the roll that found it. */
export type FoundTier = 'dressed' | 'hidden';

/**
 * One agent, as one side came to know about it.
 *
 * Per **viewer**, not per agent: being seen through is per side and permanent,
 * so one agent found by two empires is two of these. The question "did the
 * finder then kill it" is only answerable against the side that did the
 * finding.
 */
export interface AgentRecord {
  /** The agent. */
  unit: number;
  /** The side that owns it. */
  owner: number;
  /** The side this record is about: the one that found it, if anybody did. */
  viewer: number;
  /** The turn it was first seen on the board, whether found or not. */
  bornAt: number;
  /** The turn a search saw through it, or undefined if none ever did. */
  foundAt?: number;
  /** Which ladder priced the roll. */
  tier?: FoundTier;
  /** Times the viewer's target search was offered this unit as a candidate. */
  offered: number;
  /** Times it came out of that search as the chosen target. */
  chosen: number;
  /**
   * The best it ever scored against the winner, as a ratio of distances.
   *
   * 1 means it won; 2 means the chosen target scored twice as well. This is
   * the number that separates explanation 2 from explanation 1 -- a unit that
   * is never offered has no ratio at all, and one that is offered at 1.1 is
   * losing a race it could be made to win.
   */
  closest?: number;
  /** The turn somebody first attacked it. */
  attackedAt?: number;
  /** The turn the *viewer* first attacked it. */
  attackedByViewerAt?: number;
  /** The turn it left the board. */
  diedAt?: number;
  /** What took it, as `destroyUnit` was told. */
  cause?: string;
  /** Whether the side that killed it is the side this record is about. */
  killedByViewer?: boolean;
}

export const DETECT_TRACE = {
  /** Every agent-viewer pair this game, found or not. */
  records: [] as AgentRecord[],
  /**
   * Every spy unit seen on the board, by id, with the turn it appeared.
   *
   * The denominator. Without it "a third of found agents die within fifty
   * turns" is unreadable, because an agent dies anyway -- it is a cheap unit
   * standing in somebody else's country. The comparison the section needs is
   * found against not-found, and both live in one arm.
   */
  seen: new Map<number, { owner: number; bornAt: number }>(),
  /** Spy departures by the cause `destroyUnit` was given. */
  departures: {} as Record<string, number>,
  /** Every spy departure, by unit id, so a not-found agent has a death too. */
  deaths: new Map<number, { turn: number; cause: string }>(),
  /** Spy units that left the board without `destroyUnit` being called. */
  vanished: 0,
};

/** Fast lookup: unit id -> the records about it, one per viewer. */
const byUnit = new Map<number, AgentRecord[]>();

export function resetDetection(): void {
  DETECT_TRACE.records = [];
  DETECT_TRACE.seen = new Map();
  DETECT_TRACE.departures = {};
  DETECT_TRACE.deaths = new Map();
  DETECT_TRACE.vanished = 0;
  byUnit.clear();
}

/** The records about this unit, if it is being watched at all. */
export function recordsFor(unitId: number): AgentRecord[] | undefined {
  return byUnit.get(unitId);
}

/**
 * Register that this spy exists, so it counts in the denominator.
 *
 * Called from the probe's per-half-turn watcher rather than from wherever
 * units are built, because a unit can also arrive by being turned, by
 * reforming, or with a starting party, and the watcher sees all of those
 * without this module having to know about any of them.
 */
export function noteSpyOnBoard(state: GameState, unit: Unit): void {
  if (!DETECT.watching) return;
  if (DETECT_TRACE.seen.has(unit.id)) return;
  DETECT_TRACE.seen.set(unit.id, { owner: unit.owner, bornAt: state.turn });
}

/** A search saw through it. */
export function noteFound(
  state: GameState,
  unit: Unit,
  viewer: number,
  tier: FoundTier,
): void {
  if (!DETECT.watching) return;
  const record: AgentRecord = {
    unit: unit.id,
    owner: unit.owner,
    viewer,
    bornAt: DETECT_TRACE.seen.get(unit.id)?.bornAt ?? state.turn,
    foundAt: state.turn,
    tier,
    offered: 0,
    chosen: 0,
  };
  DETECT_TRACE.records.push(record);
  const list = byUnit.get(unit.id);
  if (list) list.push(record);
  else byUnit.set(unit.id, [record]);
}

/**
 * The viewer's target search was offered this unit, and scored it this well.
 *
 * `score` is the search's own effective distance, passed in rather than
 * recomputed here -- a second copy of that arithmetic in the instrument is a
 * second implementation, and it would drift the first time somebody tunes the
 * weights.
 */
export function noteOffered(unitId: number, viewer: number, score: number): void {
  const list = byUnit.get(unitId);
  if (!list) return;
  for (const r of list) {
    if (r.viewer !== viewer || r.foundAt === undefined) continue;
    r.offered++;
    offers.push([r, score]);
  }
}

/** Scratch, reused per call so a hot function allocates nothing. */
const offers: Array<[AgentRecord, number]> = [];

/**
 * What that search settled on, so the offers above can be scored against it.
 *
 * Called once at the end of every search, whether anything was offered or not,
 * because the scratch list has to be emptied either way.
 */
export function noteSearchResult(best: { x: number; y: number } | null, bestScore: number): void {
  for (const [record, score] of offers) {
    // It won if nothing scored better. Compared by score rather than by
    // coordinate: two units can share a tile, and the one that won may not be
    // the agent even when the agent is standing on the chosen square.
    if (best !== null && score <= bestScore) record.chosen++;
    const ratio = bestScore > 0 ? score / bestScore : 1;
    if (record.closest === undefined || ratio < record.closest) record.closest = ratio;
  }
  offers.length = 0;
}

/** Somebody swung at it. */
export function noteAttacked(state: GameState, unit: Unit, attackerOwner: number): void {
  if (!DETECT.watching) return;
  const list = byUnit.get(unit.id);
  if (!list) return;
  for (const r of list) {
    if (r.attackedAt === undefined) r.attackedAt = state.turn;
    if (r.viewer === attackerOwner && r.attackedByViewerAt === undefined) {
      r.attackedByViewerAt = state.turn;
    }
  }
}

/**
 * It left the board.
 *
 * Counts the cause for **every** spy, not only the found ones, because
 * section 203 left a number it could only argue was plausible: ~36 agent
 * departures a game summed over five sides, against 2.5 by the two routes the
 * rules count. That figure came from watching the board, which cannot say what
 * took them. This can.
 */
export function noteDied(state: GameState, unit: Unit, cause: string, killer?: Unit): void {
  if (!DETECT.watching) return;
  if (!DETECT_TRACE.seen.has(unit.id)) return;
  DETECT_TRACE.departures[cause] = (DETECT_TRACE.departures[cause] ?? 0) + 1;
  DETECT_TRACE.deaths.set(unit.id, { turn: state.turn, cause });
  const list = byUnit.get(unit.id);
  if (!list) return;
  for (const r of list) {
    if (r.diedAt !== undefined) continue;
    r.diedAt = state.turn;
    r.cause = cause;
    r.killedByViewer = killer !== undefined && killer.owner === r.viewer;
  }
}

/**
 * Close the books on a game: every spy that was seen and never found gets a
 * record too, so the two groups can be compared.
 *
 * Called by the probe after the game, not during it. A not-found agent has no
 * viewer, so `viewer` is -1 and every per-viewer field stays empty -- the only
 * questions asked of this group are the ones about dying.
 */
export function closeDetection(): void {
  for (const [id, { owner, bornAt }] of DETECT_TRACE.seen) {
    if (byUnit.has(id)) continue;
    const gone = DETECT_TRACE.deaths.get(id);
    DETECT_TRACE.records.push({
      unit: id,
      owner,
      viewer: -1,
      bornAt,
      offered: 0,
      chosen: 0,
      diedAt: gone?.turn,
      cause: gone?.cause,
    });
  }
}
