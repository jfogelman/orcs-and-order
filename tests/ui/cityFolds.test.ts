// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../../src/sim/gamestate';
import { foundCity } from '../../src/sim/city';
import { openCityPanel } from '../../src/ui/cityPanel';
import { closeModal, isModalOpen } from '../../src/ui/dom';
import type { City, GameState } from '../../src/model/types';

/**
 * Section 182: the town's sections, folded away on a phone.
 *
 * Putting the production column first made you land on what you came for; it
 * did not make the panel shorter. Measured at 390px, folding took it from
 * 1,709 pixels of content to 413 -- the whole town in one screen, with no
 * scrolling at all.
 *
 * The width is read from `matchMedia` where there is one and from
 * `innerWidth` where there is not, which is what lets this file ask for a
 * phone by setting a number.
 */
let state: GameState;
const css = () => readFileSync('src/style.css', 'utf8');

/** Pretend to be a phone, or stop pretending. */
function width(px: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: px });
}

function town(): City {
  return foundCity(state, spawnUnit(state, 0, 'peon', 10, 10))!;
}

const sections = () =>
  [...document.querySelectorAll<HTMLElement>('.city-section')].map((s) => ({
    title: (s.querySelector('.panel-title')?.textContent ?? '').trim(),
    folded: s.classList.contains('folded'),
  }));

const titleOf = (match: RegExp): HTMLElement =>
  [...document.querySelectorAll<HTMLElement>('.city-section > .panel-title')].find((t) =>
    match.test(t.textContent ?? ''),
  )!;

beforeAll(async () => {
  // Silenced before `main.ts` is imported, the way the other interface tests
  // do it. The Enter and Space below reach the document, which is where the
  // game waits for a first keypress to unlock its audio, and jsdom's
  // `audio.play()` returns nothing to call `.then` on -- an unhandled
  // rejection that passes every test and fails the run.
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
});

beforeEach(async () => {
  for (let i = 0; i < 20 && isModalOpen(); i++) {
    closeModal();
    await Promise.resolve();
  }
  state = createGame({ seed: 31, width: 30, height: 20 });
  width(390);
});

afterEach(() => {
  // Back to a desktop, or the next file to open a town inherits a phone.
  width(1024);
  for (let i = 0; i < 20 && isModalOpen(); i++) closeModal();
});

describe('section 182: the town, folded', () => {
  it('makes a section of every heading, including the conditional ones', () => {
    openCityPanel(state, town(), () => {});
    const found = sections().map((s) => s.title);
    // Built from what was rendered rather than written into the markup, so a
    // section added later folds without anybody remembering to wrap it.
    expect(found.length).toBeGreaterThanOrEqual(5);
    expect(found.some((t) => /^Building:/.test(t))).toBe(true);
    expect(found.some((t) => /^Garrison/.test(t))).toBe(true);
    expect(
      document.querySelectorAll('.city-section .city-section').length,
      'and never a section inside a section',
    ).toBe(0);
  });

  it('opens on what the town is making, and on nothing else', () => {
    openCityPanel(state, town(), () => {});
    for (const s of sections()) {
      expect(s.folded, s.title).toBe(!/^Building:/.test(s.title));
    }
  });

  it('opens and shuts a section when its heading is pressed', () => {
    openCityPanel(state, town(), () => {});
    const heading = titleOf(/^Garrison/);
    expect(heading.getAttribute('aria-expanded')).toBe('false');

    heading.click();
    expect(heading.closest('.city-section')!.classList.contains('folded')).toBe(false);
    expect(heading.getAttribute('aria-expanded')).toBe('true');

    heading.click();
    expect(heading.closest('.city-section')!.classList.contains('folded')).toBe(true);
  });

  it('takes Enter and Space, because the heading is a button now', () => {
    openCityPanel(state, town(), () => {});
    const heading = titleOf(/^Garrison/);
    expect(heading.getAttribute('role')).toBe('button');
    expect(heading.tabIndex).toBe(0);

    heading.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(heading.closest('.city-section')!.classList.contains('folded')).toBe(false);
    heading.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(heading.closest('.city-section')!.classList.contains('folded')).toBe(true);
  });

  it('remembers what you left open when the panel redraws itself', () => {
    // The panel reopens itself after almost every click in it, and a fold
    // that forgot would undo the player's work on each one.
    const city = town();
    openCityPanel(state, city, () => {});
    titleOf(/^Garrison/).click();
    expect(titleOf(/^Garrison/).closest('.city-section')!.classList.contains('folded')).toBe(false);

    openCityPanel(state, city, () => {});
    expect(
      titleOf(/^Garrison/).closest('.city-section')!.classList.contains('folded'),
      'still open, without being asked twice',
    ).toBe(false);

    titleOf(/^Garrison/).click();
    openCityPanel(state, city, () => {});
    expect(titleOf(/^Garrison/).closest('.city-section')!.classList.contains('folded')).toBe(true);
  });

  it('leaves the headings alone where there is nothing to fold', () => {
    // On a wide screen the stylesheet hides nothing, so a heading that took
    // a tab stop and a pointer cursor would be promising something it does
    // not do.
    width(1024);
    openCityPanel(state, town(), () => {});
    const heading = titleOf(/^Garrison/);
    expect(heading.getAttribute('role')).toBeNull();
    expect(heading.tabIndex).toBe(-1);
    heading.click();
    expect(
      heading.closest('.city-section')!.classList.contains('folded'),
      'and pressing it changes nothing',
    ).toBe(true);
  });

  it('unfolds the palace when something is arriving in it', () => {
    // The panel scrolls to the palace so a two-second fade is seen. A folded
    // section would have swallowed the thing it scrolled to.
    const city = town();
    openCityPanel(state, city, () => {}, undefined, 'granary');
    const capital = titleOf(/^The Capital/).closest('.city-section');
    expect(capital!.classList.contains('folded')).toBe(false);
  });

  it('hides the body and not the heading, and only on a narrow screen', () => {
    const text = css();
    const at = text.indexOf('@media (max-width: 640px)');
    const block = text.slice(at, text.indexOf('\n}\n', at));
    expect(block).toMatch(/\.city-section\.folded > :not\(\.panel-title\) \{\s*\n\s*display: none;/);
    expect(block, 'the chevron lives here too').toMatch(/\.city-section\.folded > \.panel-title::after/);
  });
});
