// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../../src/sim/gamestate';
import { foundCity } from '../../src/sim/city';
import { FACTIONS } from '../../src/model/factions';
import { installOverflowTips } from '../../src/ui/overflowTips';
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
  adopt(state: GameState): void;
  select(unit: Unit | null): void;
  camera: { zoomIndex: number; centerOnTile(x: number, y: number): void };
  overlay: { hover: { x: number; y: number } | null };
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

  it('does not advertise a touch order button, because there is not one yet', () => {
    // Right-click walks a unit onto your own city and a tap opens the city
    // instead. Until the next slice gives that a gesture, the book must not
    // claim it has one.
    const said = TOUCH.map((t) => `${t.keys} ${t.does}`.toLowerCase()).join(' | ');
    expect(said).not.toContain('right');
    expect(said).not.toContain('long press');
  });
});
