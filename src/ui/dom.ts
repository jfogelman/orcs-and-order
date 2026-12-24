/** Small DOM helpers shared by the panels. Deliberately not a framework. */

export function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

export function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}

export interface ModalOptions {
  title: string;
  /** Rendered as trusted HTML — callers are responsible for escaping. */
  body: string;
  width?: string;
  /** Wired up after the modal is in the document. */
  onMount?: (root: HTMLElement, close: () => void) => void;
  /**
   * No close button, no escape, no clicking the backdrop away.
   *
   * For the title screen, which has nothing behind it worth dismissing to --
   * closing it would leave the player looking at a map they never asked for.
   */
  sticky?: boolean;
}

let closeCurrent: (() => void) | null = null;
let pendingAfterClose: Array<() => void> = [];
/** True while `openModal` is dismissing whatever it is about to replace. */
let replacing = false;
/**
 * Whatever had focus before the **first** modal of a chain went up.
 *
 * Section 202. Not the trigger of the modal currently on screen: the
 * end-of-turn chain replaces one dialog with the next three times in a row,
 * and handing focus back to the button that opened the second of them would
 * be handing it to a node that has already been removed from the document.
 * This is inherited across a replacement and only spent on a real close.
 */
let returnFocusTo: HTMLElement | null = null;
/** Ids for `aria-labelledby`. One modal is up at a time; the counter is cheap insurance. */
let modalSeq = 0;

/**
 * What a player can Tab to. Deliberately a plain selector and not a library.
 *
 * `[tabindex="-1"]` is excluded on purpose: the dialog itself carries one, so
 * that it can be focused when it opens without becoming a stop on the way
 * round.
 */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function isModalOpen(): boolean {
  return closeCurrent !== null;
}

/**
 * Run something once the modal on screen has gone.
 *
 * The end of a turn asks up to three questions -- a promotion, what to
 * research, what to build -- and every one of them declines to open while
 * another is up. Asked in a row that meant only the first was ever asked: a
 * player with a promotion waiting was never asked what to build, and the city
 * quietly banked its shields as Coin instead. This is how each answer hands on
 * to the next question.
 *
 * Not fired when a modal is merely being replaced by another, which would
 * reopen the chain underneath the modal that replaced it.
 */
export function afterModalCloses(fn: () => void): void {
  if (!isModalOpen()) {
    fn();
    return;
  }
  pendingAfterClose.push(fn);
}

export function closeModal(): void {
  closeCurrent?.();
}

export function openModal(options: ModalOptions): void {
  // Section 202: read this *before* closing what is on screen. Once the old
  // modal is removed the focused node goes with it, and `document.body` is
  // what is left to hand back to.
  const cameFrom = isModalOpen()
    ? returnFocusTo
    : ((document.activeElement as HTMLElement | null) ?? null);
  replacing = true;
  closeModal();
  replacing = false;
  returnFocusTo = cameFrom;
  const root = el('modal-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const titleId = `modal-title-${++modalSeq}`;
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1" style="width:${options.width ?? 'auto'}">
      <div class="modal-head">
        <h2 id="${titleId}">${escapeHtml(options.title)}</h2>
        <div style="flex:1"></div>
        ${options.sticky ? '' : '<button class="modal-close">Close</button>'}
      </div>
      <div class="modal-content">${options.body}</div>
    </div>`;
  root.appendChild(backdrop);
  // Null in `tests/modalchain.test.ts`, which stubs the document rather than
  // running jsdom. Everything below it is written to survive that.
  const dialog = backdrop.querySelector?.('.modal') as HTMLElement | null;

  const close = () => {
    backdrop.remove();
    if (closeCurrent === close) closeCurrent = null;
    window.removeEventListener('keydown', onKey);
    if (replacing) return;
    // Section 202: back where the player was standing, before the queue below
    // gets a chance to open the next question -- which will then record this
    // same element as its own way back.
    const giveBack = returnFocusTo;
    returnFocusTo = null;
    giveBack?.focus?.();
    const waiting = pendingAfterClose;
    pendingAfterClose = [];
    // Once the handler that closed us has *finished*, not partway through it.
    // Buttons here answer with `close(); onPick(id)`, so running the queue
    // inline asked the next question while the answer was still unrecorded.
    // A unit built in a barracks arrives already promoted, the end-of-turn
    // chain asks what it has learned, and the click that answered reopened the
    // very same menu -- so the player had to pick twice, and the unit quietly
    // banked two perks for one rank.
    queueMicrotask(() => {
      for (const fn of waiting) fn();
    });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      // A sticky modal has nothing behind it worth dismissing to, so Escape
      // does nothing -- but Tab below is still trapped, for the same reason.
      if (options.sticky) return;
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    // Section 202: Tab used to walk straight out of the dialog and onto the
    // map behind it, where a keyboard player could operate a game they could
    // no longer see past the backdrop.
    const stops = Array.from(
      (backdrop.querySelectorAll?.(FOCUSABLE) ?? []) as ArrayLike<HTMLElement>,
    );
    if (stops.length === 0) {
      e.preventDefault();
      dialog?.focus?.();
      return;
    }
    const first = stops[0];
    const last = stops[stops.length - 1];
    const here = document.activeElement;
    if (e.shiftKey && (here === first || here === dialog)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && here === last) {
      e.preventDefault();
      first.focus();
    }
  };
  closeCurrent = close;

  backdrop.querySelector('.modal-close')?.addEventListener('click', close);
  if (!options.sticky) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
  }
  window.addEventListener('keydown', onKey);
  options.onMount?.(backdrop, close);
  // After `onMount`, so a panel that builds its own controls has them in the
  // document first. The dialog itself and not its first button: focusing a
  // control scrolls to it and presses nothing, and the player has not chosen
  // anything yet.
  dialog?.focus?.();
}

/** Progress bar markup used in several panels. */
export function bar(current: number, total: number): string {
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
  return `<div class="bar"><span style="width:${pct}%"></span></div>`;
}

/**
 * Ask before doing something that cannot be undone.
 *
 * The game has exactly one button that destroys something of the player's on
 * purpose, and a misclick that quietly deletes a dragon is not a thing anybody
 * should have to find out about from the log. Escape and the backdrop both
 * cancel, so the safe answer is the easy one.
 */
export function confirmAction(options: {
  title: string;
  body: string;
  confirm: string;
  onConfirm: () => void;
}): void {
  openModal({
    title: options.title,
    width: 'min(420px, 92vw)',
    body: `
      <div class="panel-body">
        <p class="confirm-body">${escapeHtml(options.body)}</p>
        <div class="confirm-row">
          <button class="small" data-choice="no">Cancel</button>
          <button class="small danger" data-choice="yes">${escapeHtml(options.confirm)}</button>
        </div>
      </div>`,
    onMount: (root, close) => {
      root.querySelector('[data-choice="no"]')?.addEventListener('click', () => close());
      root.querySelector('[data-choice="yes"]')?.addEventListener('click', () => {
        close();
        options.onConfirm();
      });
    },
  });
}

/**
 * Section 182: the tip a finger can reach, where the words sit on a button.
 *
 * `overflowTips` deliberately shows nothing when a **button** is tapped: a tap
 * on one already does something, and a pop-up over the panel the tap just
 * changed is worse than no pop-up. That left a handful of buttons whose
 * `title` says what the label cannot -- what the order risks, what it costs,
 * what the thing it builds is for -- readable with a mouse and unreadable
 * with a finger.
 *
 * This is the way in: a dot beside the button, which is not a button, so the
 * tap path shows it like any other declared tip.
 *
 * **It carries no words of its own.** `data-help` means "my text is the title
 * of the thing before me", so there is never a second copy of the sentence to
 * drift from the first -- the same reason section 73 made one table serve the
 * key handler and the Orcpedia both.
 */
export const HELP_DOT =
  '<span class="help" data-help tabindex="0" role="note" aria-label="What this does">i</span>';
