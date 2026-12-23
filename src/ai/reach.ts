import { idx } from '../engine/grid';
import { TERRAIN } from '../model/terrain';
import type { City, GameState, Unit } from '../model/types';
import { playerCities } from '../sim/gamestate';
import { landmasses } from './naval';

/**
 * Section 212: where reachability lives now, because two seams ask it.
 *
 * `canApproach` and `ringAround` were private to `ai.ts`, which was right
 * while only `actSpy` asked. Section 198's option 3 puts the same question in
 * the build planner -- *should this side pay for an agent at all* -- and
 * `ai.ts` imports `wants.ts`, so the predicate cannot live in `ai.ts` and be
 * asked from there. Moved rather than copied: a second copy of a reachability
 * rule is the shape of [[a-skip-outlives-its-caller]], a special case that
 * drifts from the caller it was written for.
 *
 * **Static terrain only, in every function here.** Never unit positions, never
 * unexplored ground beyond what the caller has already filtered. That is the
 * line `costFnFor`'s own comment was written about: an AI that routes around
 * something it has not seen is cheating, and the whole value of these
 * predicates is that they are facts about the map rather than about the board.
 */

/** The eight tiles around a town, clipped to the map. */
export function ringAround(state: GameState, city: City): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = city.x + dx;
      const y = city.y + dy;
      if (x >= 0 && y >= 0 && x < state.width && y < state.height) out.push({ x, y });
    }
  }
  return out;
}

/**
 * Could this unit walk to a tile it could stand on beside this town?
 *
 * Section 198. One array lookup per ring tile: `landmasses` is a cached
 * flood-fill, so this is cheap enough to ask inside a sort's filter.
 */
export function canApproach(state: GameState, unit: Unit, city: City): boolean {
  const land = landmasses(state);
  const mine = land[idx(unit.x, unit.y, state.width)];
  return ringAround(state, city).some((t) => {
    const i = idx(t.x, t.y, state.width);
    return !TERRAIN[state.terrain[i]].water && land[i] === mine;
  });
}

/**
 * Section 212: is there **any** foreign town an agent of this side could walk
 * to and stand beside?
 *
 * The same question `canApproach` asks, lifted from one unit to one side,
 * because the build planner has no unit to ask it about -- the agent it is
 * deciding whether to pay for does not exist yet. The anchor is the side's own
 * towns: a yard builds an agent and the agent walks out of it, so the
 * landmasses this side holds towns on are the landmasses its next agent can
 * start from.
 *
 * **Explored only**, the same filter the chooser uses. A side that has not
 * found anybody yet is not stranded, it is early, and the two must not read
 * alike: suppressing the agent on turn five because nothing has been met would
 * be a different rule with a different and much larger effect.
 *
 * Short-circuits on the first reachable town, which on a continent map is the
 * first town it looks at. The scan only runs to the end in the case this
 * exists to find, which is the rare one.
 */
export function anyApproachable(state: GameState, owner: number): boolean {
  const land = landmasses(state);
  const ours = new Set<number>();
  for (const c of playerCities(state, owner)) {
    const l = land[idx(c.x, c.y, state.width)];
    if (l >= 0) ours.add(l);
  }
  if (ours.size === 0) return false;
  const explored = state.players[owner]?.explored;
  if (!explored) return false;
  return state.cities.some((c) => {
    if (c.owner === owner || state.players[c.owner]?.barbarian) return false;
    if (!explored[idx(c.x, c.y, state.width)]) return false;
    return ringAround(state, c).some((t) => {
      const i = idx(t.x, t.y, state.width);
      return !TERRAIN[state.terrain[i]].water && ours.has(land[i]);
    });
  });
}
