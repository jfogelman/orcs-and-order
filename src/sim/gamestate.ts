import { EVEN_RATES } from './research';
import { Rng } from '../engine/rng';
import { addRaiders } from './barbarians';
import { placeRuins } from './ruins';
import { idx, inBounds, neighbors8 } from '../engine/grid';
import { revealAround } from '../engine/fov';
import { TERRAIN } from '../model/terrain';
import { FACTIONS } from '../model/factions';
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
 */
export const TILE_INDEX = { enabled: true, verify: false };

/**
 * Bumped by every write that could move a unit between squares, or add or
 * remove one. A cached index is valid only while this has not moved.
 *
 * It is one counter for all states rather than one per state. A game that
 * nobody is touching then rebuilds its index on the next lookup for a change
 * made in a different game, which is wasteful and never wrong -- and the
 * alternative, a stamp per state, is one more thing a new write site can
 * forget. Only one game is ever being stepped.
 */
let generation = 0;

/**
 * Tell the index that the board changed.
 *
 * Call it after any write to `state.units`, and use `moveUnitTo` rather than
 * assigning `x` and `y` by hand. **A write that forgets this hands out stale
 * answers, silently** -- which is what `TILE_INDEX.verify` and
 * `tests/tileIndex.test.ts` exist to catch, since no type can.
 */
export function tilesChanged(): void {
  generation++;
}

/** Move a unit to a square, and tell the index. */
export function moveUnitTo(u: Unit, x: number, y: number): void {
  u.x = x;
  u.y = y;
  generation++;
}

type TileIndex = { gen: number; arr: Unit[]; at: Map<number, Unit[]> };

const INDEX = new WeakMap<GameState, TileIndex>();

/**
 * One number per square. The stride is a fixed 4096 rather than the map's own
 * width, so the key cannot collide whatever the map is; `rebuild` asserts the
 * bound instead of every lookup paying to check it.
 */
function tileKey(x: number, y: number): number {
  return y * 4096 + x;
}

/**
 * Tile to units, in the order the unit list holds them.
 *
 * Built by walking `state.units` forwards and pushing, so each square's list
 * is in list order. That is what makes the index a drop-in: `unitAt` returned
 * the *first* match in list order and still does.
 */
function indexFor(state: GameState): Map<number, Unit[]> {
  const got = INDEX.get(state);
  // Two checks, because they catch different things. `gen` catches a write
  // through `moveUnitTo` or a splice into the list that is already there.
  // `arr` catches the whole list being swapped for another one -- which no
  // rule in `src/` does and twenty-odd tests do, with
  // `state.units = state.units.filter(...)`. A reference compare is cheap
  // enough to pay on every lookup and it means that shape cannot go stale.
  if (got !== undefined && got.gen === generation && got.arr === state.units) {
    return got.at;
  }
  const at = new Map<number, Unit[]>();
  for (const u of state.units) {
    if (u.x < 0 || u.x >= 4096 || u.y < 0 || u.y >= 4096) {
      throw new Error(`unit ${u.id} is at ${u.x},${u.y}, outside the index`);
    }
    const key = tileKey(u.x, u.y);
    const list = at.get(key);
    if (list === undefined) at.set(key, [u]);
    else list.push(u);
  }
  INDEX.set(state, { gen: generation, arr: state.units, at });
  TILE_TRACE.rebuilds++;
  TILE_TRACE.rebuilt += state.units.length;
  return at;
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
  const list = indexFor(state).get(tileKey(x, y));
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
  const list = indexFor(state).get(tileKey(x, y));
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
): Player {
  const def = FACTIONS[faction];
  return {
    id,
    faction,
    name: def.civName,
    leader: def.leader,
    controller,
    color: def.color,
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
      ...onMap.map((f, i) => makePlayer(i + 1, f, 'ai', tileCount)),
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
