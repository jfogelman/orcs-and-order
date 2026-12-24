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
    expect(game().className.split(/\s+/).sort()).toEqual(['minimap-up', 'sheet-up']);
    expect(phoneBlock(), 'and that the stylesheet settles it in the minimap\u2019s favour').toMatch(
      /#game\.minimap-up #sidebar/,
    );
  });
});
