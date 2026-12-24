// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../../src/sim/gamestate';
import { foundCity } from '../../src/sim/city';
import { FACTIONS } from '../../src/model/factions';
import type { GameState, Unit } from '../../src/model/types';

/**
 * Section 182 slice 3: the shell on a phone.
 *
 * Jeremy's ruling was bottom sheets over the map, one at a time, rather than
 * the desktop columns squeezed. Almost all of that is stylesheet, and jsdom
 * does no layout and applies no media queries -- so what can be asserted here
 * splits in two, and both halves are worth having:
 *
 * - **The state the stylesheet reads.** Which classes are on `#game` and
 *   `#sidebar` is ordinary logic, it is where the one-at-a-time rule actually
 *   lives, and it is testable. Where those classes are *honoured* is a width
 *   question the browser answers; that was checked by driving the real thing
 *   at 375x812 and is written up in the queue.
 * - **That the rules exist at all.** A source assertion, for the same reason
 *   slice 1 asserted `touch-action`: these rules are invisible in every
 *   desktop run, and nothing else in the suite would notice them going.
 */

interface App {
  state: GameState;
  selected: Unit | null;
  viewerId: number;
  overlay: { showGrid: boolean; showBorders?: boolean };
  adopt(state: GameState): void;
  select(unit: Unit | null): void;
}

let app: App;
const css = () => readFileSync('src/style.css', 'utf8');

/** The one media block that governs the shell, as its own text. */
function phoneBlock(): string {
  const text = css();
  const at = text.indexOf('@media (max-width: 640px)');
  expect(at, 'the phone breakpoint is still here').toBeGreaterThan(-1);
  // Brace-matched rather than regexed: the block holds nested rules.
  let depth = 0;
  for (let i = text.indexOf('{', at); i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(at, i + 1);
  }
  throw new Error('unbalanced braces after the phone breakpoint');
}

beforeAll(async () => {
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
    foundCity(state, spawnUnit(state, p.id, FACTIONS[p.faction].settlerUnit, 2 + i * 3, 14));
  });
  return state;
}

const game = () => document.getElementById('game')!;
const sidebar = () => document.getElementById('sidebar')!;

describe('section 182: the rules that only exist on a narrow screen', () => {
  it('turns the sidebar and the minimap into sheets', () => {
    const block = phoneBlock();
    expect(block).toMatch(/#sidebar[\s\S]*#minimap-panel/);
    expect(block, 'they leave rather than vanish, so the slide says they are still there').toMatch(
      /transform:\s*translateY\(100%\)/,
    );
  });

  it('keeps the title and the research readout out of a 375px bar', () => {
    const block = phoneBlock();
    expect(block).toMatch(/\.brand\s*\{\s*display:\s*none/);
    expect(block).toMatch(/\.stat\.wide\s*\{\s*display:\s*none/);
  });

  it('gives a sheet room for a home indicator and none where there is none', () => {
    expect(phoneBlock()).toMatch(/env\(safe-area-inset-bottom, 0px\)/);
  });

  it('hides the map button everywhere the minimap already has a corner', () => {
    // The default is off; the breakpoint turns it on. Asserted the way round
    // it is written, because the opposite would leave a stray pill on every
    // desktop.
    expect(css()).toMatch(/\.map-fab\s*\{\s*display:\s*none;\s*\}/);
    expect(phoneBlock()).toMatch(/\.map-fab\s*\{\s*display:\s*inline-block/);
  });

  it('gives a modal the screen rather than 13% of it in margin', () => {
    expect(phoneBlock()).toMatch(/\.modal-backdrop\s*\{\s*padding:\s*6px/);
  });
});

describe('section 182: which sheet is up', () => {
  beforeEach(() => {
    app.adopt(board());
    app.select(null);
    game().classList.remove('minimap-up');
  });

  afterEach(() => {
    document.getElementById('modal-root')!.innerHTML = '';
    game().classList.remove('minimap-up');
  });

  it('says so when something is selected, and says nothing when not', () => {
    const unit = spawnUnit(app.state, app.viewerId, 'footman', 8, 8);
    app.select(unit);
    expect(sidebar().classList.contains('empty')).toBe(false);
    expect(game().classList.contains('sheet-up')).toBe(true);

    app.select(null);
    expect(sidebar().classList.contains('empty'), 'a sheet reading "Nothing selected."').toBe(true);
    expect(game().classList.contains('sheet-up')).toBe(false);
  });

  it('raises the minimap on the button, and lowers it on the same button', () => {
    const fab = document.getElementById('btn-minimap') as HTMLButtonElement;
    expect(fab, 'the shell carries the button').toBeTruthy();
    fab.click();
    expect(game().classList.contains('minimap-up')).toBe(true);
    fab.click();
    expect(game().classList.contains('minimap-up')).toBe(false);
  });

  it('puts the minimap away once it has been used, because that was the errand', () => {
    const fab = document.getElementById('btn-minimap') as HTMLButtonElement;
    fab.click();
    expect(game().classList.contains('minimap-up')).toBe(true);
    const tap = new MouseEvent('pointerup', { clientX: 4, clientY: 4, bubbles: true });
    document.getElementById('minimap')!.dispatchEvent(tap);
    expect(game().classList.contains('minimap-up')).toBe(false);
  });

  it('is one sheet at a time, which is the whole of the rule', () => {
    // The stylesheet reads both classes and hides the sidebar while the
    // minimap is up; what is asserted here is that the two facts can both be
    // true, because that is what the CSS is written against.
    const unit = spawnUnit(app.state, app.viewerId, 'footman', 8, 8);
    app.select(unit);
    (document.getElementById('btn-minimap') as HTMLButtonElement).click();
    expect(game().classList.contains('sheet-up')).toBe(true);
    expect(game().classList.contains('minimap-up')).toBe(true);
    expect(phoneBlock(), 'and that the stylesheet settles it in the minimap\u2019s favour').toMatch(
      /#game\.minimap-up #sidebar/,
    );
  });
});

describe('section 182: the folded selection sheet', () => {
  beforeEach(() => {
    app.adopt(board());
    app.select(null);
    game().classList.remove('minimap-up');
  });

  afterEach(() => {
    document.getElementById('modal-root')!.innerHTML = '';
    game().classList.remove('minimap-up');
    // The fold is a preference and outlives a selection on purpose, so it
    // has to be put back or it outlives the test too.
    if (!game().classList.contains('compact')) {
      (document.querySelector('.panel-expand') as HTMLButtonElement | null)?.click();
    }
  });

  /** Far from every town, so the supply rule has something to say. */
  function stranded(): Unit {
    const unit = spawnUnit(app.state, app.viewerId, 'footman', 20, 2);
    app.select(unit);
    return unit;
  }

  it('says what is left to spend, and what is wrong, and nothing else', () => {
    stranded();
    const brief = document.querySelector('.panel-brief')!;
    expect(brief, 'the folded header exists').toBeTruthy();
    expect(brief.querySelector('.brief-moves')!.textContent).toMatch(/\d+ \/ \d+/);
    const warn = brief.querySelector('.cond.warn')!;
    expect(warn.textContent).toContain('Out of supply');
  });

  it('marks it the way the map marks it, and leaves the sentence to the tip', () => {
    // mapRenderer draws a gold ! on the tile for this. The sheet used to
    // answer with a line of red prose saying the same thing; now it shows the
    // same glyph and keeps the words behind a tip a finger can open.
    stranded();
    const warn = document.querySelector('.cond.warn')!;
    expect(warn.querySelector('.cond-mark')!.textContent).toBe('!');
    expect(warn.getAttribute('title')).toMatch(/cannot heal/);
  });

  it('folds and unfolds, and remembers which across the next unit', () => {
    stranded();
    expect(game().classList.contains('compact'), 'folded to start with').toBe(true);

    (document.querySelector('.panel-expand') as HTMLButtonElement).click();
    expect(game().classList.contains('compact')).toBe(false);
    expect(document.querySelector('.panel-expand')!.textContent).toContain('Less');

    app.select(spawnUnit(app.state, app.viewerId, 'footman', 9, 9));
    expect(game().classList.contains('compact'), 'a preference, not a peek').toBe(false);

    (document.querySelector('.panel-expand') as HTMLButtonElement).click();
    expect(game().classList.contains('compact')).toBe(true);
  });

  it('hands the stylesheet the height the sheet actually is', () => {
    // The caps are 46vh and 34vh and a folded sheet rarely reaches either --
    // measured in a browser, 174px against a 276px cap. jsdom does no layout,
    // so what is asserted here is that the number is handed over at all.
    stranded();
    expect(game().style.getPropertyValue('--sheet-h')).toMatch(/px$/);
  });

  it('hides what does not change, and not one button', () => {
    const block = phoneBlock();
    expect(block).toMatch(/#game\.compact #sidebar \.panel-body \.stat-row:not\(\.cargo-row\)/);
    expect(block, 'the cargo rows carry the Ashore button').toMatch(/:not\(\.cargo-row\)/);
    expect(block, 'and the chips say what the unit is in the middle of').not.toMatch(
      /#game\.compact[^\n]*\.chip/,
    );
    expect(css(), 'neither exists on a screen with a column to spare').toMatch(
      /\.panel-brief,\s*\n\.panel-expand \{\s*\n\s*display: none;/,
    );
  });
});

describe('section 182: the four that were a key and nothing else', () => {
  const btn = (id: string) => document.getElementById(id) as HTMLButtonElement;

  beforeEach(() => {
    app.adopt(board());
    app.select(null);
    game().classList.remove('minimap-up');
  });

  afterEach(() => {
    document.getElementById('modal-root')!.innerHTML = '';
    game().classList.remove('minimap-up');
  });

  it('puts the grid and the borders on a button, and says which is on', () => {
    btn('btn-minimap').click();
    const grid = app.overlay.showGrid;
    btn('btn-grid').click();
    expect(app.overlay.showGrid, 'the key and the button do the same thing').toBe(!grid);
    expect(btn('btn-grid').classList.contains('armed')).toBe(app.overlay.showGrid);

    const borders = !!app.overlay.showBorders;
    btn('btn-borders').click();
    expect(!!app.overlay.showBorders).toBe(!borders);
    expect(btn('btn-borders').classList.contains('armed')).toBe(!!app.overlay.showBorders);
  });

  it('offers centring only when there is something to centre on', () => {
    btn('btn-minimap').click();
    expect(btn('btn-centre').disabled, 'nothing in hand').toBe(true);

    app.select(spawnUnit(app.state, app.viewerId, 'footman', 17, 5));
    btn('btn-minimap').click();
    btn('btn-minimap').click();
    expect(btn('btn-centre').disabled).toBe(false);
    btn('btn-centre').click();
    expect(game().classList.contains('minimap-up'), 'it took you there, so it leaves').toBe(false);
  });

  it('lists your towns, which is what , and . used to be for', () => {
    btn('btn-minimap').click();
    const rows = document.querySelectorAll('#map-cities .city-row');
    expect(rows.length, 'one per town the board was given').toBe(
      app.state.cities.filter((c) => c.owner === app.viewerId).length,
    );
    expect(rows.length).toBeGreaterThan(0);

    (rows[0] as HTMLElement).click();
    expect(game().classList.contains('minimap-up'), 'the sheet gets out of the way').toBe(false);
    expect(document.getElementById('modal-root')!.innerHTML.length, 'and the town opens').toBeGreaterThan(0);
  });

  it('rebuilds the list when the sheet goes up, not once at startup', () => {
    btn('btn-minimap').click();
    const before = document.querySelectorAll('#map-cities .city-row').length;
    btn('btn-minimap').click();
    foundCity(app.state, spawnUnit(app.state, app.viewerId, FACTIONS[app.state.players[app.viewerId].faction].settlerUnit, 18, 6));
    btn('btn-minimap').click();
    expect(document.querySelectorAll('#map-cities .city-row').length).toBe(before + 1);
  });

  it('exists only where the keys do not', () => {
    expect(css(), 'nothing of it on a screen with a keyboard').toMatch(
      /#map-extras \{\s*\n\s*display: none;/,
    );
    const block = phoneBlock();
    expect(block).toMatch(/#map-extras \{\s*\n\s*display: block/);
    expect(block, 'and the small map gives up room for it').toMatch(/max-height: 24vh/);
  });
});

describe('section 182: what the phone showed that the emulator did not', () => {
  beforeEach(() => {
    app.adopt(board());
    app.select(null);
    game().classList.remove('minimap-up');
  });

  afterEach(() => {
    document.getElementById('modal-root')!.innerHTML = '';
    game().classList.remove('minimap-up');
  });

  it('does not paint the More menu while it is closed', () => {
    // `hidden` is an attribute and `.topbar-menu { display: flex }` is an
    // author rule, so the rule won and an empty bordered box has sat in the
    // top-left corner since section 73 -- invisible on a dark desktop, and
    // the first thing Jeremy saw on a phone.
    const menu = document.querySelector<HTMLElement>('.topbar-menu');
    expect(menu, 'the menu exists from the start, open or not').toBeTruthy();
    expect(menu!.hidden, 'and starts closed').toBe(true);
    expect(css(), 'so the stylesheet has to honour that').toMatch(
      /\.topbar-menu\[hidden\] \{\s*\n\s*display: none;/,
    );
  });

  it('says when the log has news above what it is showing', () => {
    const box = document.getElementById('logbox')!;
    box.classList.remove('scrolled');
    // jsdom lays nothing out, so `scrollTop` is a constant 0 unless it is
    // told otherwise. What is under test is the rule, not the geometry.
    //
    // **Put back afterwards, and writable while it stands in.** A read-only
    // stand-in threw the moment anything in the app pinned the log to its
    // newest line, and every later test in this file failed somewhere else
    // -- which is the trap `ui-tests-leak-between-tests` is about, walked
    // into while writing a test for a bug found on a phone.
    let faked = 42;
    Object.defineProperty(box, 'scrollTop', {
      configurable: true,
      get: () => faked,
      set: (v: number) => void (faked = v),
    });
    try {
      box.dispatchEvent(new Event('scroll'));
      expect(box.classList.contains('scrolled')).toBe(true);

      faked = 0;
      box.dispatchEvent(new Event('scroll'));
      expect(box.classList.contains('scrolled'), 'and stops saying it').toBe(false);
    } finally {
      delete (box as unknown as Record<string, unknown>).scrollTop;
    }
  });

  it('fades the top edge only while there is something above it', () => {
    expect(css()).toMatch(/#logbox\.scrolled \{[\s\S]*?mask-image/);
    expect(css(), 'Safari wants the prefix as well').toMatch(/-webkit-mask-image/);
  });

  it('turns End Turn into an arrow, and back into words when it warns', () => {
    const block = phoneBlock();
    expect(block).toMatch(/#btn-endturn \{\s*\n\s*font-size: 0;/);
    expect(block, 'the arrow is drawn, the words stay in the DOM').toMatch(
      /#btn-endturn::after \{\s*\n\s*content: '\\25B6'/,
    );
    // Armed it reads "3 waiting -- End anyway", and that sentence is the
    // whole point of the warning press. A glyph cannot say it.
    expect(block).toMatch(/#btn-endturn\.armed \{\s*\n\s*font-size: 11\.5px/);
    expect(block).toMatch(/#btn-endturn\.armed::after \{\s*\n\s*content: none/);
  });

  it('leaves the side its name, rather than shrinking it to nothing', () => {
    // Allowed to shrink freely it collapsed to "Th...". The floor makes the
    // bar fold a button instead.
    expect(phoneBlock()).toMatch(/#stat-civ \{[\s\S]*?min-width: 96px/);
  });

  it('opens a town on what the town is making', () => {
    // 1,709 pixels of panel in a 738-pixel pane, with "Building: Goblin"
    // 1,207 of them down. The columns already stack; this just puts the
    // right one first.
    expect(phoneBlock()).toMatch(/\.city-grid > div:last-child \{\s*\n\s*order: -1;/);
  });

  it('gives the town\u2019s smallest buttons a fingertip', () => {
    expect(phoneBlock()).toMatch(/\.auto-build \.small \{\s*\n\s*min-height: 32px/);
  });
});
