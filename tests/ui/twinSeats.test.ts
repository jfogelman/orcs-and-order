// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TWINS } from '../../src/model/factions';
import { openNewGameMenu } from '../../src/ui/menus';
import { closeModal, isModalOpen } from '../../src/ui/dom';

/**
 * Section 158: the second seat, on the screen that has to offer it.
 *
 * The sim half is covered in `tests/arrivals.test.ts`. What can only break
 * here is the wiring: a twin's card surviving the row's own rule that your
 * own side is not an opponent, and the seat value making it back out of the
 * form as a duplicate rather than being filtered away.
 */

beforeAll(async () => {
  await import('../../src/main');
});

beforeEach(async () => {
  for (let i = 0; i < 20 && isModalOpen(); i++) {
    closeModal();
    await Promise.resolve();
  }
  document.getElementById('modal-root')!.innerHTML = '';
});

function seat(value: string): HTMLInputElement {
  const found = document.querySelector<HTMLInputElement>(
    `.choice-card.opponent[data-opponent="${value}"] input`,
  );
  expect(found, `the row offers the seat ${value}`).toBeTruthy();
  return found!;
}

function tick(value: string): void {
  const box = seat(value);
  box.checked = true;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('the second seat on the new-game screen', () => {
  it('offers seven seats, two of them twins', () => {
    openNewGameMenu('orc', () => {});
    const cards = document.querySelectorAll('.choice-card.opponent');
    expect(cards, 'five sides and the two that duplicate').toHaveLength(7);
    expect(document.querySelectorAll('.choice-card.opponent.twin')).toHaveLength(2);
  });

  it('names a twin by its own name, not its original s', () => {
    openNewGameMenu('orc', () => {});
    const card = seat('orc#2').closest('.choice-card')!;
    expect(card.textContent).toContain(TWINS.orc!.civName);
    expect(card.textContent).not.toContain('Bleeding Skull');
  });

  it('starts unticked, so the default game is still five sides', () => {
    openNewGameMenu('orc', () => {});
    expect(seat('orc#2').checked, 'the Horde twin').toBe(false);
    expect(seat('human#2').checked, 'the Kingdom twin').toBe(false);
  });

  it('keeps your own side s twin on the row when your own card is hidden', () => {
    // The configuration the whole feature is for. The row hides your own
    // side's card, and a toggle living inside that card would vanish exactly
    // here -- which is why the twin is a card of its own.
    openNewGameMenu('orc', () => {});
    expect(seat('orc').closest<HTMLElement>('.choice-card')!.hidden, 'you are not an opponent').toBe(
      true,
    );
    expect(seat('orc#2').closest<HTMLElement>('.choice-card')!.hidden, 'but your twin is').toBe(
      false,
    );
  });

  it('raises the default turn limit with the side count, and stops once typed in', () => {
    openNewGameMenu('orc', () => {});
    const turns = document.querySelector<HTMLInputElement>('#turns-input')!;
    expect(turns.value, 'four opponents and the player').toBe('300');
    tick('orc#2');
    expect(turns.value, 'six sides').toBe('350');
    tick('human#2');
    expect(turns.value, 'seven sides').toBe('400');

    turns.value = '900';
    turns.dispatchEvent(new Event('input', { bubbles: true }));
    seat('human#2').checked = false;
    seat('human#2').dispatchEvent(new Event('change', { bubbles: true }));
    expect(turns.value, 'a default must not argue with the player').toBe('900');
  });

  it('puts the twin in the roster the game is started with', () => {
    let opts: Record<string, unknown> | undefined;
    openNewGameMenu('orc', (o) => {
      opts = o as unknown as Record<string, unknown>;
    });
    tick('orc#2');
    document.querySelector<HTMLElement>('#btn-start')!.click();
    expect(opts, 'the screen started a game').toBeTruthy();
    // Two Hordes: the player's own seat plus the twin, which must survive the
    // row's filter rather than being struck off as "the player's faction".
    expect(opts!.opponents as string[]).toContain('orc');
  });
});
