// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { closeModal, openModal } from '../../src/ui/dom';

/**
 * Section 202: the dialog a keyboard player cannot get out of, and the one
 * they could not get into.
 *
 * `openModal` is 13 of the 18 files in `src/ui/`, so everything here is a
 * statement about every dialog in the game at once. Before this section it
 * announced itself as a plain `<div>`, never took focus, and let Tab walk out
 * of itself onto the map behind the backdrop -- where the player could still
 * operate a game the backdrop had covered up.
 *
 * jsdom and not the stub in `tests/modalchain.test.ts`, because focus is the
 * thing under test and a stub has nowhere for focus to be.
 */

/** A button on the page, standing in for whatever the player clicked. */
function trigger(): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = 'Open it';
  document.body.appendChild(b);
  return b;
}

beforeEach(() => {
  // `openModal` keeps the live modal in module state, so a test that leaves
  // one up makes the next one think it is replacing rather than opening --
  // and inherit a stale way back instead of reading the trigger.
  closeModal();
  document.body.innerHTML = '<div id="modal-root"></div>';
});

describe('a modal says what it is', () => {
  it('is a dialog, and is labelled by its own heading', () => {
    openModal({ title: 'The Counting Ladder', body: '<p>Rungs.</p>' });
    const dialog = document.querySelector('.modal')!;
    expect(dialog.getAttribute('role'), 'announced as a dialog').toBe('dialog');
    expect(dialog.getAttribute('aria-modal'), 'and as a modal one').toBe('true');
    const labelId = dialog.getAttribute('aria-labelledby');
    expect(labelId, 'labelled by something').toBeTruthy();
    const heading = document.getElementById(labelId!);
    expect(heading?.textContent, 'and that something is the title').toBe('The Counting Ladder');
  });

  it('gives each dialog its own heading id, so a replacement cannot collide', () => {
    openModal({ title: 'First', body: '' });
    const one = document.querySelector('.modal')!.getAttribute('aria-labelledby');
    openModal({ title: 'Second', body: '' });
    const two = document.querySelector('.modal')!.getAttribute('aria-labelledby');
    expect(two).not.toBe(one);
  });
});

describe('focus goes in and comes back', () => {
  it('focuses the dialog itself when it opens, not its first button', () => {
    openModal({ title: 'Ask', body: '<button id="inside">Yes</button>' });
    const dialog = document.querySelector('.modal')!;
    expect(document.activeElement, 'the dialog has it').toBe(dialog);
    expect(document.activeElement?.id, 'the button has not been pressed into').not.toBe('inside');
  });

  it('hands focus back to whatever opened it', () => {
    const button = trigger();
    button.focus();
    openModal({ title: 'Ask', body: '<button>Yes</button>' });
    expect(document.activeElement, 'not on the page behind').not.toBe(button);
    closeModal();
    expect(document.activeElement, 'back where the player was').toBe(button);
  });

  it('hands it back past a chain of replacements, not to a removed node', () => {
    // The end-of-turn chain replaces one question with the next. The second
    // dialog's "trigger" is a button inside the first, which is gone by the
    // time anybody asks where focus should return to.
    const button = trigger();
    button.focus();
    openModal({ title: 'Promotion', body: '<button id="a">A</button>' });
    document.getElementById('a')!.focus();
    openModal({ title: 'Research', body: '<button id="b">B</button>' });
    closeModal();
    expect(document.activeElement, 'the original trigger, still in the document').toBe(button);
  });
});

describe('Tab stays inside', () => {
  const tab = (shift = false) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, cancelable: true }));

  it('wraps from the last control round to the first', () => {
    openModal({ title: 'Ask', body: '<button id="one">1</button><button id="two">2</button>' });
    const stops = document.querySelectorAll<HTMLElement>('.modal-backdrop button');
    // The Close button lives in the head, which precedes the content, so the
    // first stop is Close and the last is the final button of the body.
    expect(stops[0].className, 'first stop').toBe('modal-close');
    expect(stops[stops.length - 1].id, 'last stop').toBe('two');
    stops[stops.length - 1].focus();
    tab();
    expect(document.activeElement, 'round to the first').toBe(stops[0]);
  });

  it('wraps backwards off the dialog itself, which is where focus starts', () => {
    openModal({ title: 'Ask', body: '<button id="one">1</button>' });
    const stops = document.querySelectorAll<HTMLElement>('.modal-backdrop button');
    tab(true);
    expect(document.activeElement, 'to the last control').toBe(stops[stops.length - 1]);
  });

  it('traps a sticky modal too, which is the one with nothing behind it', () => {
    openModal({ title: 'Title screen', body: '<button id="go">Begin</button>', sticky: true });
    const stops = document.querySelectorAll<HTMLElement>('.modal-backdrop button');
    expect(stops.length, 'sticky has no Close button, so only the one').toBe(1);
    stops[0].focus();
    // Asserted on `defaultPrevented` and not on where focus ended up: jsdom
    // does not move focus on Tab by itself, so "it stayed on the button"
    // would read true even with no trap at all. Cancelling the event is the
    // observable proof that the trap ran.
    const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented, 'the trap took the keystroke').toBe(true);
    expect(document.activeElement?.id, 'and put focus back on the only stop').toBe('go');
  });

  it('still lets Escape through on an ordinary modal, and not on a sticky one', () => {
    openModal({ title: 'Ask', body: '' });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.modal'), 'dismissed').toBeNull();

    openModal({ title: 'Title screen', body: '', sticky: true });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.modal'), 'still up').not.toBeNull();
  });
});
