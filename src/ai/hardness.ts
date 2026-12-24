import { idx } from '../engine/grid';
import type { City, GameState } from '../model/types';
import { headcount, unitType } from '../model/units';
import { unitAt } from '../sim/gamestate';
import { lastReading } from '../sim/spying';

/**
 * Section 220: how hard a town looks, in one place.
 *
 * `nearestEnemyTarget` has weighed this since section 136 and the sea has
 * never asked: `invasionTarget` sorts the known enemy towns by distance and
 * takes the first, so a carrier sails three soldiers at whatever is nearest,
 * which on an archipelago is routinely the strongest town on the facing
 * coast.
 *
 * A leaf module rather than an export from `ai.ts`, because `ai.ts` imports
 * `naval.ts` and a scorer shared between them would close the ring. Nothing
 * here imports anything from `ai/`.
 */

/** A garrison this strong reads as fully held. */
export const GUARD_REFERENCE = 12;

/** How much a held town is worth avoiding, as a share of the walk to it. */
export const HARD_TARGET = 0.6;

/**
 * How hard a town looks **to this side**: 0 open, 1 held in strength.
 *
 * Half means *no idea*. A town nobody can see is assumed middling, because
 * assuming anything else would be the AI seeing through fog -- and this is
 * what a spy is for: a report replaces the guess with a number for as long as
 * it is worth acting on. Eyes still beat a report, since the gate you can see
 * is the gate as it is now.
 */
export function townHardness(state: GameState, playerId: number, c: City): number {
  const player = state.players[playerId];
  if (player?.visible[idx(c.x, c.y, state.width)]) {
    const guard = unitAt(state, c.x, c.y);
    const held = guard ? unitType(guard.type).defense * headcount(guard) : 0;
    return Math.min(1, held / GUARD_REFERENCE);
  }
  const filed = lastReading(state, playerId, c.id);
  if (filed) return Math.min(1, filed.held / GUARD_REFERENCE);
  return 0.5;
}
