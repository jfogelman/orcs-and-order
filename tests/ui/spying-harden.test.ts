// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../../src/sim/gamestate';
import { foundCity } from '../../src/sim/city';
import { openTownResult } from '../../src/ui/spying';
import { closeModal, isModalOpen } from '../../src/ui/dom';
import type { City, GameState } from '../../src/model/types';

/**
 * Section 202: the third kind of answer.
 *
 * `BuyOutcome` has three kinds and the dialog read two. The one it did not
 * read fell into the refusal's words, which say an offer was made, that it
 * named us, and that the money is gone -- in the single case where none of
 * those happened.
 *
 * The compile-time half of this is the `never` in `openTownResult`, which a
 * test cannot assert. It is verified by adding a fourth kind and watching the
 * build fail, which is recorded in the queue rather than here.
 */
let state: GameState;

beforeAll(async () => {
  await import('../../src/main');
});

beforeEach(async () => {
  for (let i = 0; i < 20 && isModalOpen(); i++) {
    closeModal();
    await Promise.resolve();
  }
  state = createGame({ seed: 31, width: 30, height: 20 });
});

function town(): City {
  return foundCity(state, spawnUnit(state, 0, 'peon', 10, 10))!;
}

const text = () => document.querySelector('.modal')?.textContent ?? '';
const title = () => document.querySelector('.modal h2')?.textContent ?? '';

describe('an offer that was never made', () => {
  it('does not claim we were named, or that the money is gone', () => {
    openTownResult(town(), 'The Radiant Kingdom of Bram', { kind: 'impossible' });
    expect(title(), 'not the refusal').not.toBe('Not For Sale');
    expect(text(), 'nobody was named').not.toMatch(/We were named/);
    expect(text(), 'and nothing was spent').not.toMatch(/money is gone/);
    expect(text(), 'it says so plainly').toMatch(/money is still ours/);
  });

  it('does not report an offer of nothing', () => {
    openTownResult(town(), 'The Radiant Kingdom of Bram', { kind: 'impossible' });
    expect(text(), 'no phantom 0 gold offer').not.toMatch(/offer of\s*0 gold/);
  });

  it('still says the refusal plainly, with the real figure', () => {
    openTownResult(town(), 'The Radiant Kingdom of Bram', { kind: 'refused', gold: 275 });
    expect(title()).toBe('Not For Sale');
    expect(text()).toMatch(/offer of\s*275 gold/);
    expect(text(), 'a refusal does name us').toMatch(/We were named/);
  });

  it('still says the purchase plainly', () => {
    openTownResult(town(), 'The Radiant Kingdom of Bram', { kind: 'bought', gold: 410 });
    expect(title()).toBe('Bought');
    expect(text()).toMatch(/410 gold/);
    expect(text(), 'a purchase is quiet').not.toMatch(/We were named/);
  });
});
