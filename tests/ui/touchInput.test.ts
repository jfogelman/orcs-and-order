// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../../src/sim/gamestate';
import { MIN_CITY_SPACING, foundCity } from '../../src/sim/city';
import { beginPlayerTurn, isOver } from '../../src/sim/turn';
import { closeModal, isModalOpen } from '../../src/ui/dom';
import { FACTIONS } from '../../src/model/factions';
import { installOverflowTips } from '../../src/ui/overflowTips';
import { HELP_DOT } from '../../src/ui/dom';
import { TOUCH, allControls, controlsMarkup } from '../../src/ui/controls';
import type { GameState, Unit } from '../../src/model/types';

/**
 * Section 182 slice 1: the map under a finger.
 *
 * The map has been wired on pointer events with capture, a 4px tap/drag slop
 * and a `pointercancel` path since long before any touch work -- and none of it
 * ran on a phone, because `touch-action` was never set and the browser claimed
 * every gesture before a handler saw it. So the first thing asserted here is a
 * line of CSS, which is not usually worth a test and is this time: it is the
 * one line the rest of the slice rests on, it is invisible in every desktop
 * run, and nothing else in the suite would notice it going away.
 */

interface App {
  state: GameState;
  selected: Unit | null;
  viewerId: number;
  actOn(x: number, y: number): void;
  adopt(state: GameState): void;
  select(unit: Unit | null): void;
  camera: { zoomIndex: number; centerOnTile(x: number, y: number): void };
  overlay: {
    hover: { x: number; y: number } | null;
    reachable?: Set<number>;
    attacks?: Set<number>;
  };
}

let app: App;

beforeAll(async () => {
  // Muted before `main.ts` is imported, not after: `pointerdown` is one of the
  // audio-unlock events, so every tap below would otherwise try to start the
  // music, and jsdom has no media stack to start it with.
  // This jsdom has no `localStorage` of its own, so the preference needs
  // somewhere to live before it can be set. `audio.ts` reads it in a try/catch
  // and falls back to unmuted defaults, which is exactly the fallback to avoid.
  const store = new Map<string, string>([
    ['orcs-and-order:audio', JSON.stringify({ muted: true, sfxVolume: 0, musicVolume: 0 })],
  ]);
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      },
    },
  });
  await import('../../src/main');
  app = (window as unknown as { game: App }).game;
  expect(app, 'main.ts exposes the running game in dev').toBeTruthy();
});

/** A quiet board, every side alive so nothing ends the game mid-test. */
function board(): GameState {
  const state = createGame({ seed: 99, width: 24, height: 16, barbarians: false });
  state.units.length = 0;
  state.cities.length = 0;
  state.terrain.fill('grass');
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
  }
  state.ruins = [];
  state.players.forEach((p, i) => {
    if (i === 0) return;
    foundCity(state, spawnUnit(state, p.id, FACTIONS[p.faction].settlerUnit, 2 + i * 3, 14));
  });
  return state;
}

/**
 * A pointer event jsdom will carry.
 *
 * jsdom has no `PointerEvent`, so this is a `MouseEvent` with the two fields
 * the handlers actually read bolted on. That is enough precisely because the
 * handlers read `pointerId`, `pointerType`, `button` and the client
 * coordinates and nothing else -- if they ever reach for `pressure` or
 * `isPrimary`, this helper is where it will show up as a failure.
 */
function finger(type: string, id: number, x: number, y: number, kind = 'touch'): MouseEvent {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
  Object.defineProperty(e, 'pointerId', { value: id });
  Object.defineProperty(e, 'pointerType', { value: kind });
  return e;
}

function map(): HTMLCanvasElement {
  return document.getElementById('map') as HTMLCanvasElement;
}

describe('section 182: the map takes a gesture at all', () => {
  it('hands touch gestures to the handlers instead of the browser', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const rule = /#map\s*\{([^}]*)\}/.exec(css);
    expect(rule, 'the #map rule is still there to carry it').toBeTruthy();
    expect(rule![1]).toMatch(/touch-action:\s*none/);
  });

  it('stops the page being dragged out from under the map', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const rule = /html,\s*\nbody\s*\{([^}]*)\}/.exec(css);
    expect(rule![1]).toMatch(/overscroll-behavior:\s*none/);
  });

  it('keeps the minimap tappable, since it jumps the camera on pointerdown', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const rule = /#minimap-panel\s*\{([^}]*)\}/.exec(css);
    expect(rule![1]).toMatch(/touch-action:\s*none/);
  });
});

describe('section 182: pinch to zoom', () => {
  beforeEach(() => {
    app.adopt(board());
    app.camera.zoomIndex = 2;
  });

  // **Put the fingers down again.** A real browser always delivers a
  // `pointerup` or a `pointercancel`; a test that dispatches `pointerdown`
  // and walks away leaves the app believing two fingers are still on the
  // glass, and every tap in every later test is then read as half a pinch and
  // dropped. Three tests below this one failed that way, and the gesture code
  // they were blaming was correct.
  afterEach(() => {
    for (const id of [1, 2, 3]) map().dispatchEvent(finger('pointerup', id, 0, 0));
  });

  it('zooms in a step when two fingers spread far enough', () => {
    const c = map();
    c.dispatchEvent(finger('pointerdown', 1, 100, 100));
    c.dispatchEvent(finger('pointerdown', 2, 200, 100));
    // 100px apart, then 130: one PINCH_STEP of 1.25 exactly.
    c.dispatchEvent(finger('pointermove', 2, 230, 100));
    expect(app.camera.zoomIndex).toBe(3);
  });

  it('zooms out when they close by the same ratio', () => {
    const c = map();
    c.dispatchEvent(finger('pointerdown', 1, 100, 100));
    c.dispatchEvent(finger('pointerdown', 2, 200, 100));
    c.dispatchEvent(finger('pointermove', 2, 170, 100));
    expect(app.camera.zoomIndex).toBe(1);
  });

  it('does nothing until the spread has earned a whole level', () => {
    const c = map();
    c.dispatchEvent(finger('pointerdown', 1, 100, 100));
    c.dispatchEvent(finger('pointerdown', 2, 200, 100));
    c.dispatchEvent(finger('pointermove', 2, 215, 100));
    expect(app.camera.zoomIndex, 'the camera has no half-steps to give').toBe(2);
  });

  it('walks the range on one long pinch, because each step resets the baseline', () => {
    const c = map();
    c.dispatchEvent(finger('pointerdown', 1, 100, 100));
    c.dispatchEvent(finger('pointerdown', 2, 200, 100));
    for (const x of [230, 290, 370, 470]) c.dispatchEvent(finger('pointermove', 2, x, 100));
    expect(app.camera.zoomIndex, 'the top of ZOOM_LEVELS, without letting go').toBe(4);
  });

  it('forgets the pinch once a finger lifts', () => {
    const c = map();
    c.dispatchEvent(finger('pointerdown', 1, 100, 100));
    c.dispatchEvent(finger('pointerdown', 2, 200, 100));
    c.dispatchEvent(finger('pointerup', 2, 200, 100));
    // With one finger left this is a pan, and must not zoom on the old spread.
    c.dispatchEvent(finger('pointermove', 1, 400, 100));
    expect(app.camera.zoomIndex).toBe(2);
  });
});

describe('section 182: a second finger is not a tap', () => {
  beforeEach(() => {
    app.adopt(board());
    app.select(null);
  });

  afterEach(() => {
    for (const id of [1, 2]) map().dispatchEvent(finger('pointerup', id, 0, 0));
  });

  it('does not select whatever a pinching finger happened to lift over', () => {
    const c = map();
    // Which tile a tap at (0, 0) lands on is a question for the app, not for
    // arithmetic about a canvas jsdom gives no size: a move puts the answer in
    // `overlay.hover`, and the unit goes there.
    c.dispatchEvent(finger('pointermove', 9, 0, 0));
    const at = app.overlay.hover;
    expect(at, 'the map answers where a pointer is').toBeTruthy();
    const unit = spawnUnit(app.state, 0, 'footman', at!.x, at!.y);

    // The control, and it is load-bearing: with one finger the same lift in
    // the same place *does* select, so the assertion below is about the second
    // finger rather than about taps never working in jsdom at all. If the
    // canvas ever reports a real size here, this is the line that will say so.
    c.dispatchEvent(finger('pointerdown', 1, 0, 0));
    c.dispatchEvent(finger('pointerup', 1, 0, 0));
    expect(app.selected, 'a one-finger tap on this tile selects the unit on it').toBe(unit);

    app.select(null);
    c.dispatchEvent(finger('pointerdown', 1, 0, 0));
    c.dispatchEvent(finger('pointerdown', 2, 60, 0));
    c.dispatchEvent(finger('pointerup', 1, 0, 0));
    expect(app.selected ?? null, 'the lift ended a pinch, not a tap').toBeNull();
  });
});

describe('section 182: reading a tip without a mouse', () => {
  let host: HTMLElement;

  beforeEach(() => {
    document.body.querySelectorAll('.test-host').forEach((n) => n.remove());
    host = document.createElement('div');
    host.className = 'test-host';
    document.body.appendChild(host);
    installOverflowTips();
  });

  const shown = (): HTMLElement | null => {
    const tip = [...document.querySelectorAll<HTMLElement>('.overflow-tip')].find((t) => !t.hidden);
    return tip ?? null;
  };

  it('shows the full text when a tip-carrying thing is tapped', () => {
    host.innerHTML = '<span class="citizen" data-tip="Two bushels and a grumble">x</span>';
    const el = host.querySelector('.citizen')!;
    el.dispatchEvent(finger('pointerdown', 1, 10, 10));
    expect(shown()?.textContent).toBe('Two bushels and a grumble');
  });

  it('puts it away when the same thing is tapped again', () => {
    host.innerHTML = '<span class="citizen" data-tip="Two bushels and a grumble">x</span>';
    const el = host.querySelector('.citizen')!;
    el.dispatchEvent(finger('pointerdown', 1, 10, 10));
    el.dispatchEvent(finger('pointerdown', 1, 10, 10));
    expect(shown()).toBeNull();
  });

  it('leaves buttons alone, because a tap on one already does something', () => {
    host.innerHTML = '<button data-tip="End the turn">End Turn</button>';
    const el = host.querySelector('button')!;
    el.dispatchEvent(finger('pointerdown', 1, 10, 10));
    expect(shown(), 'no pop-up over the panel the tap just changed').toBeNull();
  });

  // -------------------------------------------- section 182: the help dot

  it('reads a button\u2019s own words when the dot beside it is tapped', () => {
    host.innerHTML = `<button title="Costs the rest of this turn">Wreck</button>${HELP_DOT}`;
    const dot = host.querySelector('.help')!;
    dot.dispatchEvent(finger('pointerdown', 1, 10, 10));
    expect(shown()?.textContent).toBe('Costs the rest of this turn');
  });

  it('holds no words of its own, so the two can never come apart', () => {
    // The dot is a constant. Change the button's title and the dot says the
    // new thing, because there was never a second copy of the old one.
    host.innerHTML = `<button title="First wording">Wreck</button>${HELP_DOT}`;
    const button = host.querySelector('button')!;
    const dot = host.querySelector('.help')!;
    button.setAttribute('title', 'Second wording');
    dot.dispatchEvent(finger('pointerdown', 1, 10, 10));
    expect(shown()?.textContent).toBe('Second wording');
    // The dot's own markup carries a screen-reader label and nothing else of
    // the sentence -- no fragment of the title it is standing beside.
    expect(HELP_DOT).not.toContain('wording');
  });

  it('does not press the button it belongs to', () => {
    let pressed = 0;
    host.innerHTML = `<button title="Costs the rest of this turn">Wreck</button>${HELP_DOT}`;
    host.querySelector('button')!.addEventListener('click', () => pressed++);
    const dot = host.querySelector('.help')!;
    dot.dispatchEvent(finger('pointerdown', 1, 10, 10));
    dot.dispatchEvent(finger('pointerup', 1, 10, 10));
    expect(pressed, 'the dot is a sibling, not part of the button').toBe(0);
    expect(shown()).toBeTruthy();
  });

  it('says nothing when the thing before it has nothing to say', () => {
    host.innerHTML = `<button>Wreck</button>${HELP_DOT}`;
    host.querySelector('.help')!.dispatchEvent(finger('pointerdown', 1, 10, 10));
    expect(shown(), 'no title, no pop-up, rather than an empty box').toBeNull();
  });

  it('reads itself out when a keyboard lands on it', () => {
    // It takes a tab stop deliberately, so landing on it has to do
    // something -- a stop that did nothing would leave a keyboard worse off.
    host.innerHTML = `<button title="Costs the rest of this turn">Wreck</button>${HELP_DOT}`;
    const dot = host.querySelector<HTMLElement>('.help')!;
    dot.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(shown()?.textContent).toBe('Costs the rest of this turn');
    dot.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(shown()).toBeNull();
  });

  it('still hides on a mouse press, which is what it did before', () => {
    host.innerHTML = '<span class="citizen" data-tip="Two bushels and a grumble">x</span>';
    const el = host.querySelector('.citizen')!;
    el.dispatchEvent(finger('pointerdown', 1, 10, 10));
    expect(shown()).toBeTruthy();
    el.dispatchEvent(finger('pointerdown', 1, 10, 10, 'mouse'));
    expect(shown()).toBeNull();
  });
});

describe('section 182: the player is told', () => {
  it('lists what a finger does, in the book and on ?', () => {
    const printed = controlsMarkup();
    for (const row of TOUCH) expect(printed, row.keys).toContain(row.does);
    expect(allControls().filter((c) => c.group === 'By touch')).toHaveLength(TOUCH.length);
  });

  it('says pinch, which is the one gesture that is genuinely new', () => {
    expect(TOUCH.map((t) => t.keys)).toContain('Pinch');
  });

  it('says what a second tap is for, and claims no gesture that is not built', () => {
    const said = TOUCH.map((t) => `${t.keys} ${t.does}`.toLowerCase()).join(' | ');
    expect(said, 'the narrow case right-click used to be needed for').toContain('tap again');
    // Neither of these exists, and the book must not say otherwise: there is
    // no long press, and nothing a phone can do is described as a right-click.
    expect(said).not.toContain('right');
    expect(said).not.toContain('long press');
  });
});

describe('section 182: tap again, where a tap would select instead of act', () => {
  /** Which tile a point on the canvas is over, asked of the app itself. */
  function tileAt(sx: number, sy: number): { x: number; y: number } {
    map().dispatchEvent(finger('pointermove', 9, sx, sy));
    const at = app.overlay.hover;
    expect(at, `the map answers for (${sx}, ${sy})`).toBeTruthy();
    return { ...at! };
  }

  /** A point over the tile east of `from`, found by walking right. */
  function eastOf(from: { x: number; y: number }): { sx: number; tile: { x: number; y: number } } {
    for (let sx = 4; sx <= 400; sx += 4) {
      const t = tileAt(sx, 0);
      if (t.x === from.x + 1 && t.y === from.y) return { sx, tile: t };
    }
    throw new Error('no neighbouring tile found on this canvas');
  }

  let here: { x: number; y: number };
  let next: { sx: number; tile: { x: number; y: number } };
  let mine: Unit;

  /**
   * A town of ours, so we exist. See the `beforeEach` below for why.
   *
   * **The return value is checked, and that is the whole point of it.**
   * `foundCity` returns `null` and says nothing when the spot is refused, and
   * `MIN_CITY_SPACING` refuses anything within two tiles of another town. The
   * settler is not consumed, so the tile ends up holding a unit of ours where
   * the test believes there is a city -- and every tap below then aims at a
   * settler. Nothing throws, nothing logs, and the assertions fail somewhere
   * else entirely.
   */
  function town(x: number, y: number): void {
    const faction = app.state.players[app.viewerId].faction;
    const city = foundCity(app.state, spawnUnit(app.state, app.viewerId, FACTIONS[faction].settlerUnit, x, y));
    expect(city, `no town was built at (${x}, ${y}): too close to another one`).not.toBeNull();
  }

  /** Somewhere `town` would not be refused. */
  function couldHoldATown(t: { x: number; y: number }): boolean {
    return app.state.cities.every(
      (c) => Math.max(Math.abs(c.x - t.x), Math.abs(c.y - t.y)) >= MIN_CITY_SPACING,
    );
  }

  beforeEach(() => {
    app.adopt(board());
    // **A town of ours before the turn begins, and the probes after it.** Two
    // traps, one ordering, and both of them silent:
    //
    // - `beginPlayerTurn` runs `checkElimination`, and a side with no city and
    //   no unit is eliminated. Spawning afterwards left the game already over,
    //   `actOn` returns on `isOver` without a word, and every assertion here
    //   read a unit that had never been allowed to move.
    // - It also moves the camera, so probing for a tile before it and tapping
    //   after it asks about one tile and taps another.
    town(1, 1);
    beginPlayerTurn(app.state, app.viewerId);
    expect(isOver(app.state), 'the game is still running, so orders mean something').toBe(false);
    // **And the probe has to land somewhere a second town can stand.** Where
    // the camera stops is not fixed: it depends on the canvas, and the canvas
    // is not the same size under every jsdom. When screen x=0 happens to sit
    // within two tiles of the town above, `town(next.tile)` is refused in
    // silence, its settler stays standing there, and the taps below aim at a
    // settler instead of a city -- which is a passing file here and a failing
    // one on CI, on a commit that changed three version numbers and no code.
    // So pan until there is room, rather than trusting where it stopped.
    for (let panned = 0; ; panned++) {
      here = tileAt(0, 0);
      next = eastOf(here);
      if (couldHoldATown(next.tile)) break;
      expect(panned, 'panned the whole map without finding room for a town').toBeLessThan(
        app.state.width,
      );
      app.camera.centerOnTile(panned, here.y);
    }
    mine = spawnUnit(app.state, app.viewerId, 'footman', here.x, here.y);
    town(next.tile.x, next.tile.y);
    app.select(mine);
  });

  // One document for the whole file, so a panel one test leaves open is a
  // panel the next one finds -- and the city panel is exactly what these tests
  // leave open. `app.test.ts` learned this the same way.
  afterEach(() => {
    closeModal();
    document.getElementById('modal-root')!.innerHTML = '';
  });

  const tap = (sx: number, expected: { x: number; y: number }, kind = 'touch') => {
    // The guard for the trap above: if anything has moved the camera since the
    // probe, this says so instead of letting the assertion fail mysteriously.
    expect(tileAt(sx, 0), 'the camera has not moved since the probe').toEqual(expected);
    map().dispatchEvent(finger('pointerdown', 1, sx, 0, kind));
    map().dispatchEvent(finger('pointerup', 1, sx, 0, kind));
  };

  /**
   * What a player does between the two taps, and the reason the offer has no
   * timer: the first tap opened the city over the map, so the second one
   * cannot happen until that is out of the way. `actOn` declines while it is
   * up, which is how this was found.
   */
  const putThePanelAway = () => closeModal();

  it('opens the city on the first tap, as a mouse would', () => {
    tap(next.sx, next.tile);
    expect([mine.x, mine.y], 'the unit stayed put').toEqual([here.x, here.y]);
    expect(isModalOpen(), 'the city opened, which is what a tap there means').toBe(true);
  });

  it('sends the unit in on the second tap of the same tile', () => {
    tap(next.sx, next.tile);
    putThePanelAway();
    tap(next.sx, next.tile);
    expect([mine.x, mine.y], 'walked into our own city').toEqual([next.tile.x, next.tile.y]);
  });

  it('forgets the offer when something else is tapped', () => {
    tap(next.sx, next.tile);
    putThePanelAway();
    tap(0, here);
    tap(next.sx, next.tile);
    expect([mine.x, mine.y], 'the offer lapsed, so this opened the city again').toEqual([
      here.x,
      here.y,
    ]);
  });

  it('offers nothing on a tile one of your own is standing on', () => {
    // `movement.ts`: friendly-occupied tiles are pathable but never valid
    // destinations. One unit to a tile means right-click does not move
    // anybody there either, so an offer would be an offer the game refuses --
    // which is exactly what the real browser did before this was narrowed:
    // the tap armed, the second tap fired and re-selected, and nobody moved.
    const beyond = eastOf(next.tile);
    const friend = spawnUnit(app.state, app.viewerId, 'footman', beyond.tile.x, beyond.tile.y);
    app.select(mine);

    tap(beyond.sx, beyond.tile);
    expect(app.selected?.id, 'the tap picked the other one up, as it always did').toBe(friend.id);
    expect(
      (app as unknown as { tapAgain: unknown }).tapAgain,
      'and offered nothing, because there is no order to offer',
    ).toBeNull();

    tap(beyond.sx, beyond.tile);
    expect([mine.x, mine.y], 'the one in hand stayed where it was').toEqual([here.x, here.y]);
  });

  it('leaves the mouse alone: two clicks on your own city are two openings', () => {
    tap(next.sx, next.tile, 'mouse');
    putThePanelAway();
    tap(next.sx, next.tile, 'mouse');
    expect([mine.x, mine.y], 'right-click is still the mouse answer').toEqual([here.x, here.y]);
  });

  it('still marches on one tap where a tap already acted', () => {
    // Open ground, nothing to select on it: the thing that must not regress.
    // Two tiles away and one move in hand, so what a single tap buys is the
    // *order*, not the step -- `actOn` sets a march and says it will set off
    // next turn. Asserting the position here would be asserting that the
    // march rule does not exist.
    const open = eastOf(next.tile);
    tap(open.sx, open.tile);
    expect(mine.goto, 'one tap, one order').toEqual({ x: open.tile.x, y: open.tile.y });
  });
});
