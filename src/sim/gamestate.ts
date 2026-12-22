import { EVEN_RATES } from './research';
import { Rng } from '../engine/rng';
import { addRaiders } from './barbarians';
import { placeRuins } from './ruins';
import { idx, inBounds, neighbors8 } from '../engine/grid';
import { revealAround } from '../engine/fov';
import { TERRAIN } from '../model/terrain';
import { FACTIONS, TWINS } from '../model/factions';
import { atStartOf, rosterOrder } from './arrivals';
import { unitType } from '../model/units';
import type {
  City,
  FactionId,
  GameSettings,
  GameState,
  LogEntry,
  Player,
  Unit,
  UnitTypeId,
} from '../model/types';
import { ARCHIPELAGO, generateWorld } from './worldgen';
import { citySight, effectiveMove, effectiveSight } from './rules';
import { cityFollyBonus, citySightUnblocked } from './follyEffects';
import { difficultyOf, handicapFor } from './difficulty';
import { applyUpgrades, upgradesAsked } from '../model/upgrades';

// 2: units carry `disarmed`, for the axethrower that has thrown its axe.
// 3: cities carry `citizens`, naming who lives in them.
// 4: units carry `rank` and `xp` instead of a `veteran` flag.
export const SAVE_VERSION = 4;

export interface NewGameOptions {
  seed?: number;
  width?: number;
  height?: number;
  landRatio?: number;
  difficulty?: GameSettings['difficulty'];
  maxTurns?: number;
  /** Which side the person at the keyboard plays. */
  playerFaction?: FactionId;
  /** Whether the wilds send raiding parties. Off unless asked for. */
  barbarians?: boolean;
  /** Islands, for ships. The ordinary world unless asked for. */
  world?: 'continent' | 'archipelago';
  /**
   * Whether the thirty-six unit upgrades are in this game. Section 155.
   *
   * Absent takes `UPGRADES.enabled` rather than `false`, so a sweep that sets
   * the lever in `control.ts` and then calls this gets the arm it asked for.
   * See `upgradesAsked`.
   */
  upgrades?: boolean;
  /**
   * Who else is in this game, in the order they turn up. Section 139.
   *
   * The first is on the map at turn one and the rest arrive on a staggered
   * clock. Absent means everybody else, which is every game before that
   * section.
   */
  opponents?: FactionId[];
}

// ------------------------------------------------------------- accessors

/**
 * Section 207: what the tile lookups cost, and the index behind them.
 *
 * Every lookup here answers a question about one square. Without an index it
 * answers by walking the whole unit list, which is the shape of an N+1: work
 * done per item that could be done once. There were 35 of these open-coded
 * around the simulation and this helper already existed, so the first job was
 * routing them through it -- an index from tile to units can only be added at
 * a seam everybody uses.
 *
 * `calls` is how many lookups were asked for, `visited` how many units were
 * actually compared (a `find` stops at the first hit, a `filter` never stops),
 * and `units` the size of the list each time, so the mean board is
 * `units / calls`. **An index takes `visited` down to roughly `calls`, so
 * `visited - calls` is what it is worth.** Counted rather than reasoned about,
 * because the arithmetic for "how much is this costing" is exactly the kind
 * that reads convincingly and comes out wrong.
 *
 * `hits` and `hitDepth` are the scan's own answer to a question the first
 * probe could only guess at. A mean depth of four fifths of the list implied
 * that most calls were finding nothing and paying the whole array -- but only
 * under an assumption about where hits sit. `hits / calls` measures it.
 *
 * `rebuilds` and `rebuilt` are the index's cost: how many times it was built
 * and how many units were walked doing it. An index that is rebuilt on every
 * lookup is slower than no index at all, and these two columns are how that
 * shows up rather than being argued about.
 */
export const TILE_TRACE = {
  calls: 0,
  visited: 0,
  units: 0,
  hits: 0,
  hitDepth: 0,
  rebuilds: 0,
  rebuilt: 0,
  moves: 0,
};

/** Zero the counters, for a probe that wants one game at a time. */
export function resetTileTrace(): void {
  TILE_TRACE.calls = 0;
  TILE_TRACE.visited = 0;
  TILE_TRACE.units = 0;
  TILE_TRACE.hits = 0;
  TILE_TRACE.hitDepth = 0;
  TILE_TRACE.rebuilds = 0;
  TILE_TRACE.rebuilt = 0;
  TILE_TRACE.moves = 0;
}

/**
 * The index, and whether to check it against the thing it replaces.
 *
 * `enabled` off restores the linear scan exactly, which is what makes the A/B
 * possible: the same seeds, the same process, one flag apart. It is also the
 * only path that can fill in `visited`, `hits` and `hitDepth`, since an index
 * does not compare units to find them.
 *
 * `verify` answers every lookup **both ways** and throws if they disagree. It
 * is how a missed invalidation gets caught, and it is on in the suite rather
 * than in a run anybody pays for.
 *
 * **`enabled` ships off, because the A/B could not tell the index from the
 * scan.** Maintained rather than rebuilt it skips 99% of the comparisons and
 * saves, at the outside, 1.7% of a game -- a median of +0.28s and +0.35s a
 * game on the two seed sets, with the *means* disagreeing in sign (+3.6% and
 * -4.3%) because single games swung by +4.3s and -8.0s on a runtime of 16-21s.
 * The board is 110-120 units; an index pays as that grows, and the probe is
 * how to find out whether it has. Until then this is a correctness hazard the
 * scan does not have, held at zero cost rather than thrown away.
 */
export const TILE_INDEX = { enabled: false, verify: false };

/**
 * The one index there is, for the one game being stepped.
 *
 * It was a `WeakMap` keyed by state while the index was rebuilt from scratch.
 * Maintaining it in `moveUnitTo` needs the index from a unit, and a unit does
 * not know its state -- so there is one live index instead, and a lookup
 * against any other state rebuilds. Only one game is ever being stepped; a
 * test that alternates between two states pays a rebuild each time it
 * switches, which is a price only tests pay.
 *
 * `seq` is the ordering key and the membership test at once. A unit's place
 * in `state.units` **is not its id order** -- `board` splices a passenger out
 * of the list and `land` pushes it back on the end, so a unit that has sailed
 * sits after units created long after it. So the index records the position
 * each unit had when the index was built, and keeps every square's list
 * sorted by that. `seq.has(u)` is then also how `moveUnitTo` knows whether a
 * unit belongs to the indexed game at all.
 */
type Live = {
  state: GameState;
  arr: Unit[];
  at: Map<number, Unit[]>;
  seq: Map<Unit, number>;
};

let live: Live | null = null;

/**
 * Throw the index away.
 *
 * Adding or removing a unit goes through here rather than being maintained.
 * It could be maintained -- but a splice renumbers `seq` for everything after
 * it, and deaths and births are a handful a turn against seventy-odd moves,
 * so the cheap half is the half worth doing. If that ever stops being true,
 * `rebuilds` in the probe is the column that will say so.
 */
export function tilesChanged(): void {
  live = null;
}

/**
 * One number per square. The stride is a fixed 4096 rather than the map's own
 * width, so the key cannot collide whatever the map is.
 */
function tileKey(x: number, y: number): number {
  return y * 4096 + x;
}

function offBoard(x: number, y: number): boolean {
  return x < 0 || x >= 4096 || y < 0 || y >= 4096;
}

/**
 * Move a unit to a square, and keep the index right rather than binning it.
 *
 * This is the whole point of the second attempt. Rebuilding cost 98 units
 * walked to answer 17 questions, which measured as no saving at all; taking
 * the unit out of one square's list and putting it into another's is work
 * proportional to the units on those two squares, which is one or two.
 *
 * **Every move must come through here.** A bare `u.x = 5` leaves the index
 * holding the unit on its old square and is not a type error, which is what
 * `TILE_INDEX.verify` and `tests/tileIndex.test.ts` are for.
 */
export function moveUnitTo(u: Unit, x: number, y: number): void {
  if (live === null || !TILE_INDEX.enabled) {
    // The scan arm must not be charged for upkeep it does not use, or the
    // A/B measures the maintenance rather than the index.
    if (!TILE_INDEX.enabled) live = null;
    u.x = x;
    u.y = y;
    return;
  }
  const place = live.seq.get(u);
  if (place === undefined) {
    // Not in the indexed game, so the index has nothing to say about it. It
    // cannot be a unit of that game the index has not heard of: anything
    // added to the list called `tilesChanged` and dropped the index.
    u.x = x;
    u.y = y;
    return;
  }
  if (offBoard(x, y)) {
    live = null;
    u.x = x;
    u.y = y;
    return;
  }
  const from = tileKey(u.x, u.y);
  const leaving = live.at.get(from);
  if (leaving !== undefined) {
    const i = leaving.indexOf(u);
    if (i >= 0) leaving.splice(i, 1);
    if (leaving.length === 0) live.at.delete(from);
  }
  u.x = x;
  u.y = y;
  const to = tileKey(x, y);
  const arriving = live.at.get(to);
  if (arriving === undefined) {
    live.at.set(to, [u]);
  } else {
    // Back-to-front, because a square almost always holds one or two units
    // and the newcomer usually belongs at the end.
    let i = arriving.length;
    while (i > 0 && (live.seq.get(arriving[i - 1]) ?? -1) > place) i--;
    arriving.splice(i, 0, u);
  }
  TILE_TRACE.moves++;
}

/**
 * Tile to units, in the order the unit list holds them.
 *
 * Built by walking `state.units` forwards and pushing, so each square's list
 * is in list order. That is what makes the index a drop-in: `unitAt` returned
 * the *first* match in list order and still does, and `moveUnitTo` keeps that
 * order by `seq` rather than by appending.
 */
function indexFor(state: GameState): Live {
  // `arr` catches the whole list being swapped for another one -- which no
  // rule in `src/` does and twenty-eight test files do, with
  // `state.units = state.units.filter(...)`. A reference compare is cheap
  // enough to pay on every lookup and it means that shape cannot go stale.
  if (live !== null && live.state === state && live.arr === state.units) {
    return live;
  }
  const at = new Map<number, Unit[]>();
  const seq = new Map<Unit, number>();
  let i = 0;
  for (const u of state.units) {
    if (offBoard(u.x, u.y)) {
      throw new Error(`unit ${u.id} is at ${u.x},${u.y}, outside the index`);
    }
    seq.set(u, i++);
    const key = tileKey(u.x, u.y);
    const list = at.get(key);
    if (list === undefined) at.set(key, [u]);
    else list.push(u);
  }
  live = { state, arr: state.units, at, seq };
  TILE_TRACE.rebuilds++;
  TILE_TRACE.rebuilt += state.units.length;
  return live;
}

/** The scan the index replaces. Kept whole, because the A/B needs it. */
function scanForUnitAt(
  state: GameState,
  x: number,
  y: number,
  also?: (u: Unit) => boolean,
): Unit | undefined {
  let seen = 0;
  for (const u of state.units) {
    seen++;
    if (u.x === x && u.y === y && (also === undefined || also(u))) {
      TILE_TRACE.visited += seen;
      TILE_TRACE.hits++;
      TILE_TRACE.hitDepth += seen;
      return u;
    }
  }
  TILE_TRACE.visited += seen;
  return undefined;
}

/**
 * The first unit standing on a tile, or the first one there that `also`
 * accepts.
 *
 * `also` is the rest of the caller's test. It is only asked about units that
 * are already on the tile, which is what `u.x === x && u.y === y && rest`
 * did, so moving a predicate in here does not change who matches.
 */
export function unitAt(
  state: GameState,
  x: number,
  y: number,
  also?: (u: Unit) => boolean,
): Unit | undefined {
  TILE_TRACE.calls++;
  TILE_TRACE.units += state.units.length;
  if (!TILE_INDEX.enabled) return scanForUnitAt(state, x, y, also);
  const list = indexFor(state).at.get(tileKey(x, y));
  const found =
    list === undefined
      ? undefined
      : also === undefined
        ? list[0]
        : list.find(also);
  if (TILE_INDEX.verify) {
    const want = scanByHand(state, x, y, also);
    if (found !== want) {
      throw new Error(
        `tile index disagrees at ${x},${y}: index says ${found?.id ?? 'nobody'}, ` +
          `the list says ${want?.id ?? 'nobody'}`,
      );
    }
  }
  if (found !== undefined) TILE_TRACE.hits++;
  return found;
}

/** Whether anybody (that `also` accepts) is standing on a tile. */
export function anyUnitAt(
  state: GameState,
  x: number,
  y: number,
  also?: (u: Unit) => boolean,
): boolean {
  return unitAt(state, x, y, also) !== undefined;
}

/** Everybody standing on a tile, in the order the unit list holds them. */
export function unitsAt(
  state: GameState,
  x: number,
  y: number,
  also?: (u: Unit) => boolean,
): Unit[] {
  TILE_TRACE.calls++;
  TILE_TRACE.units += state.units.length;
  if (!TILE_INDEX.enabled) {
    TILE_TRACE.visited += state.units.length;
    const all = state.units.filter(
      (u) => u.x === x && u.y === y && (also === undefined || also(u)),
    );
    if (all.length > 0) TILE_TRACE.hits++;
    return all;
  }
  const list = indexFor(state).at.get(tileKey(x, y));
  // A fresh array either way: callers sort and splice what they get back.
  const all =
    list === undefined ? [] : also === undefined ? list.slice() : list.filter(also);
  if (TILE_INDEX.verify) {
    const want = state.units.filter(
      (u) => u.x === x && u.y === y && (also === undefined || also(u)),
    );
    const same =
      all.length === want.length && all.every((u, i) => u === want[i]);
    if (!same) {
      throw new Error(
        `tile index disagrees at ${x},${y}: index says ` +
          `[${all.map((u) => u.id).join(',')}], the list says ` +
          `[${want.map((u) => u.id).join(',')}]`,
      );
    }
  }
  if (all.length > 0) TILE_TRACE.hits++;
  return all;
}

/** The scan again, without touching the counters -- for `verify` only. */
function scanByHand(
  state: GameState,
  x: number,
  y: number,
  also?: (u: Unit) => boolean,
): Unit | undefined {
  for (const u of state.units) {
    if (u.x === x && u.y === y && (also === undefined || also(u))) return u;
  }
  return undefined;
}


export function cityAt(state: GameState, x: number, y: number): City | undefined {
  return state.cities.find((c) => c.x === x && c.y === y);
}

export function findUnit(state: GameState, id: number): Unit | undefined {
  return state.units.find((u) => u.id === id);
}

export function findCity(state: GameState, id: number): City | undefined {
  return state.cities.find((c) => c.id === id);
}

export function playerUnits(state: GameState, owner: number): Unit[] {
  return state.units.filter((u) => u.owner === owner);
}

/**
 * The two empires: everybody who can actually win.
 *
 * Every loop that decides something -- who is eliminated, who is ahead, who
 * holds most of the world -- asks for these rather than `state.players`, so
 * adding a third thing to the map cannot quietly become a third contender.
 */
export function contenders(state: GameState): Player[] {
  return state.players.filter((p) => !p.barbarian);
}

/** The barbarian slot, if this game has one. */
export function barbarianOf(state: GameState): Player | null {
  return state.players.find((p) => p.barbarian) ?? null;
}

export function playerCities(state: GameState, owner: number): City[] {
  return state.cities.filter((c) => c.owner === owner);
}

export function player(state: GameState, id: number): Player {
  return state.players[id];
}

export function humanPlayer(state: GameState): Player {
  return state.players.find((p) => p.controller === 'human') ?? state.players[0];
}

/**
 * Run a block with the game's shared random stream, committing the new cursor
 * back into the state so saves resume mid-sequence.
 */
export function withRng<T>(state: GameState, fn: (rng: Rng) => T): T {
  const rng = new Rng(state.rngState);
  const result = fn(rng);
  state.rngState = rng.getState();
  return result;
}

export function log(
  state: GameState,
  text: string,
  kind: LogEntry['kind'] = 'info',
  forPlayer: number | null = null,
  cue?: string,
  at?: readonly [number, number],
  actor?: number,
  subject?: string,
): void {
  state.log.push({ turn: state.turn, player: forPlayer, text, kind, cue, at, actor, subject });
  // The log is a UI convenience, not a historical record; keep it bounded.
  if (state.log.length > 400) state.log.splice(0, state.log.length - 400);
}

// ------------------------------------------------------------ visibility

export function recomputeVisibility(state: GameState, playerId: number): void {
  const p = state.players[playerId];
  p.visible.fill(0);
  for (const u of state.units) {
    if (u.owner !== playerId) continue;
    revealAround(
      state.terrain,
      state.width,
      state.height,
      p.visible,
      p.explored,
      u.x,
      u.y,
      effectiveSight(state, p, u),
    );
  }
  for (const c of state.cities) {
    if (c.owner !== playerId) continue;
    revealAround(
      state.terrain,
      state.width,
      state.height,
      p.visible,
      p.explored,
      c.x,
      c.y,
      // Section 111: the Yelling Wall sees further, and over anything.
      citySight(p) + cityFollyBonus(c, (b) => b.citySight),
      citySightUnblocked(c),
    );
  }
}

export function recomputeAllVisibility(state: GameState): void {
  for (const p of state.players) recomputeVisibility(state, p.id);
}

// ----------------------------------------------------------- construction

export function spawnUnit(
  state: GameState,
  owner: number,
  type: UnitTypeId,
  x: number,
  y: number,
  veteran = false,
): Unit {
  const u: Unit = {
    id: state.nextUnitId++,
    owner,
    type,
    x,
    y,
    hp: unitType(type).hp,
    moves: effectiveMove(state.players[owner], type),
    // Barracks-built units start already promoted once.
    rank: veteran ? 1 : 0,
    xp: 0,
    order: 'none',
    goto: null,
    homeCity: null,
    disarmed: false,
  };
  state.units.push(u);
  tilesChanged();
  return u;
}

/** Next unused city name for a faction, falling back to a numbered outpost. */
export function nextCityName(state: GameState, faction: FactionId): string {
  const taken = new Set(state.cities.map((c) => c.name));
  for (const name of FACTIONS[faction].cityNames) {
    if (!taken.has(name)) return name;
  }
  return `Outpost ${state.cities.length + 1}`;
}

/**
 * Section 158: how many seats of this side come before this one.
 *
 * The player holds seat zero, so a roster entry matching the player's own side
 * is already the *second* of that side and must be the twin. Without that the
 * Horde player who asks for a rival Horde gets two Bleeding Skulls, in the same
 * colour, which is the one configuration this feature exists to make legible.
 */
export function twinIndexOf(roster: FactionId[], at: number, player: FactionId): number {
  let n = roster[at] === player ? 1 : 0;
  for (let i = 0; i < at; i++) if (roster[i] === roster[at]) n++;
  return n;
}

/**
 * Breadth-first search for free land tiles near a point, used to lay out
 * starting units without ever putting two on the same tile.
 */
function freeTilesNear(
  state: GameState,
  x: number,
  y: number,
  count: number,
  typeId: UnitTypeId,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const seen = new Set<number>([idx(x, y, state.width)]);
  const queue: Array<[number, number]> = [[x, y]];
  while (queue.length > 0 && out.length < count) {
    const [cx, cy] = queue.shift()!;
    const t = state.terrain[idx(cx, cy, state.width)];
    const occupied = unitAt(state, cx, cy) !== undefined;
    const passable = unitType(typeId).flies || !TERRAIN[t].water;
    if (passable && !occupied) out.push([cx, cy]);
    for (const [nx, ny] of neighbors8(cx, cy, state.width, state.height)) {
      const i = idx(nx, ny, state.width);
      if (seen.has(i)) continue;
      seen.add(i);
      queue.push([nx, ny]);
    }
  }
  return out;
}

/**
 * A player record. Exported since section 123, because the wilds may now have
 * to be created part-way through a game -- the first time somebody disturbs a
 * ruin -- rather than only when the map is made.
 */
export function makePlayer(
  id: number,
  faction: FactionId,
  controller: Player['controller'],
  tileCount: number,
  /**
   * Section 158: which seat of this side this is. 0 is the original.
   *
   * Only name, leader and colour change. Everything else about a twin is
   * looked up by `faction` and so is shared for free -- which is the entire
   * argument for seats over a second `FactionId`.
   */
  twin = false,
): Player {
  const def = FACTIONS[faction];
  const alt = twin ? TWINS[faction] : undefined;
  return {
    id,
    faction,
    name: alt?.civName ?? def.civName,
    leader: alt?.leader ?? def.leader,
    controller,
    color: alt?.color ?? def.color,
    gold: 50,
    beakers: 0,
    researching: null,
    techs: [def.startTech],
    rates: { ...EVEN_RATES },
    explored: new Array(tileCount).fill(0),
    visible: new Array(tileCount).fill(0),
    alive: true,
  };
}


export function createGame(opts: NewGameOptions = {}): GameState {
  const settings: GameSettings = {
    width: opts.width ?? 64,
    height: opts.height ?? 48,
    landRatio: opts.landRatio ?? (opts.world === 'archipelago' ? ARCHIPELAGO.landRatio : 0.34),
    difficulty: opts.difficulty ?? 'normal',
    maxTurns: opts.maxTurns ?? 300,
    barbarians: opts.barbarians === true,
    upgrades: upgradesAsked(opts.upgrades),
    ...(opts.world === 'archipelago' ? { world: 'archipelago' as const } : {}),
  };
  // The settings are the record and `UPGRADES.enabled` is the live copy the
  // rules read; this is one of the two places that keeps them the same thing.
  // The other is `deserialize`, so opening a save is enough to get its rules.
  applyUpgrades(settings);
  const seed = (opts.seed ?? Math.floor(Math.random() * 0xffffffff)) >>> 0;
  const playerFaction = opts.playerFaction ?? 'orc';
  const tileCount = settings.width * settings.height;

  // Section 139: who is in this game, and who of them is here at turn one.
  //
  // **A rule about the slot, not the faction.** The first opponent stands on
  // the map; the rest arrive on the level's clock.
  //
  // Section 153: and when that clock has no gap in it -- Doom, where the
  // stagger is zero -- everybody stands on the map and nobody is late, which
  // is what makes it the hardest game rather than merely an expensive one.
  //
  // **The test was asking the wrong function.** `opponentsAtStart` existed and
  // said all of this, and nothing in `src/` called it: this line kept its own
  // copy of the rule, so teaching `opponentsAtStart` about a stagger of zero
  // taught the tests and not the game. A five-sided probe at Doom reported two
  // sides on the board. That is the hand-maintained-list failure wearing a
  // function's clothes, and the fix is the same one: one definition, and the
  // other caller reads it.
  //
  // Section 160: and the copy was still here. Section 153 fixed what that
  // copy *said* and left it a copy -- these two lines resolved the roster and
  // sliced it themselves. That was harmless only while the order was a
  // constant; the moment it is drawn, two copies disagree about who is in the
  // game at all. `rosterOrder` and `atStartOf` are now the definition and
  // this is a caller, which is what section 153 said the fix was.
  const chosen: FactionId[] = rosterOrder(seed, playerFaction, opts.opponents);
  const onMap = atStartOf(chosen, settings);
  // Written down rather than left to the default, so a save remembers who was
  // *meant* to be in this game. Without it a game loaded after a faction was
  // added to the table would quietly acquire a new opponent at turn ninety.
  settings.opponents = chosen;

  // One start a seat. Was a literal two, which is the number of seats there
  // used to be; `generateWorld` has always taken the count.
  const seats = 1 + onMap.length;
  const world = generateWorld(seed, settings, seats);

  const state: GameState = {
    version: SAVE_VERSION,
    seed,
    rngState: (seed ^ 0x1d872b41) >>> 0,
    turn: 1,
    width: settings.width,
    height: settings.height,
    terrain: world.terrain,
    specials: world.specials,
    // Section 123: what was standing here first, settled with the world rather
    // than with the game, so a seed's ruins are part of its map.
    ruins: placeRuins(seed, settings.width, settings.height, world.terrain, world.starts),
    // Seat 0 is whoever is being played, and the rest are whoever would
    // ordinarily be standing on the map at turn one. For an empire that is the
    // other empire and the game is the one measured for a hundred sections --
    // section 125's third side is not here and is not meant to be, it emerges
    // with its own seat around turn 100.
    //
    // For a **Hive** player it is both empires, because the side that would
    // have emerged is the one at the keyboard. Three contenders either way,
    // which is the whole of what playing them needed: not an opening of their
    // own, and not a replacement third side.
    players: [
      makePlayer(0, playerFaction, 'human', tileCount),
      // Section 158: a side that appears twice gets its second seat dressed as
      // the twin. Counted against the *whole* roster and not only the seats on
      // the map, so a latecomer twin is still the twin when it arrives rather
      // than a second original -- the two are seated at different turns and the
      // naming cannot depend on which of them happened to be first.
      ...onMap.map((f, i) =>
        makePlayer(i + 1, f, 'ai', tileCount, twinIndexOf(chosen, i, playerFaction) > 0),
      ),
    ],
    units: [],
    cities: [],
    activePlayer: 0,
    nextUnitId: 1,
    nextCityId: 1,
    log: [],
    winner: null,
    settings,
  };

  // Section 113: the level's gifts, fixed now for the whole game.
  const level = difficultyOf(settings);
  for (const p of state.players) {
    const handicap = handicapFor(level, p.controller);
    if (handicap) p.handicap = handicap;
  }

  // Starting forces: two settlers and two of the faction's first fighting unit.
  const rng = new Rng(seed ^ 0x5bf03635);
  const starts = world.starts;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    const def = FACTIONS[p.faction];
    const start = starts[i] ?? starts[0] ?? { x: 4, y: 4 };
    const roster: UnitTypeId[] = [
      def.settlerUnit,
      def.settlerUnit,
      def.starterUnit,
      def.starterUnit,
    ];
    const spots = freeTilesNear(state, start.x, start.y, roster.length, def.settlerUnit);
    roster.forEach((type, n) => {
      const spot = spots[n];
      if (spot && inBounds(spot[0], spot[1], state.width, state.height)) {
        spawnUnit(state, p.id, type, spot[0], spot[1]);
      }
    });
  }
  // Consume one draw so the seed stream is defined even when nothing shifted.
  rng.next();

  // After the starting forces, so the band cannot land on top of anybody, and
  // before the first turn, so a game either has raiders from the beginning or
  // never does.
  addRaiders(state, tileCount, (id) => makePlayer(id, playerFaction, 'ai', tileCount));

  recomputeAllVisibility(state);
  log(
    state,
    `${FACTIONS[playerFaction].civName} awakens. Somewhere over the horizon, so does everyone else.`,
    'info',
  );
  return state;
}
