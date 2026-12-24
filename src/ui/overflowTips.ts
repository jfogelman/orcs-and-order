/**
 * The full text of anything the layout has cut short, on hover.
 *
 * Asked for because a narrow window shrinks the interface into fragments -- the
 * top bar's last buttons run off the edge and read "Advis", the research readout
 * ellipses itself to "Re...", a long build option clips -- and there was no way to
 * find out what the rest said. Two ways text goes missing, and both are caught:
 *
 * - the element overflows its own box (an ellipsis, or a `nowrap` label wider than
 *   the button holding it);
 * - something around it clips it: a panel with `overflow: hidden`, or the window
 *   edge itself, which is what cuts the top bar.
 *
 * Only then -- **or** when the element carries a `data-tip` of its own, which is
 * a thing saying outright that it has more to tell than it can show. That is how
 * a citizen portrait gets one: it is 32 pixels of face with no text at all, so
 * the overflow rule could never fire on it.
 *
 * A tooltip on every button would be noise; this appears exactly when a
 * player cannot read what is there. An element with its own native `title` has it
 * folded in and held back while the pop-up shows, so there are never two -- and
 * where the two say the same thing, as the citizens' do, only one is shown.
 */

/** What counts as a thing with a label worth reading. */
const CANDIDATES =
  'button, a, .stat, .chip, .panel-title, .build-option, .citizen, [data-tip], [data-help]';

/** Whether any of this element's text is out of sight. */
function isCutShort(el: HTMLElement): boolean {
  if (el.scrollWidth > el.clientWidth + 1) return true;
  const r = el.getBoundingClientRect();
  if (r.right > window.innerWidth + 1 || r.left < -1) return true;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const style = getComputedStyle(p);
    if (style.overflowX === 'visible' && style.overflow === 'visible') continue;
    const pr = p.getBoundingClientRect();
    if (r.right > pr.right + 1 || r.left < pr.left - 1) return true;
  }
  return false;
}

/** Put the pop-up under the element, or over it near the bottom, inside the window. */
function place(tip: HTMLElement, el: HTMLElement): void {
  const r = el.getBoundingClientRect();
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const left = Math.max(4, Math.min(r.left, window.innerWidth - w - 4));
  const below = r.bottom + 6;
  const top = below + h > window.innerHeight - 4 ? Math.max(4, r.top - h - 6) : below;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

export function installOverflowTips(): void {
  const tip = document.createElement('div');
  tip.className = 'overflow-tip';
  tip.hidden = true;
  document.body.appendChild(tip);

  let current: HTMLElement | null = null;
  let heldTitle: string | null = null;

  const hide = () => {
    tip.hidden = true;
    if (current && heldTitle !== null) current.title = heldTitle;
    current = null;
    heldTitle = null;
  };

  const show = (el: HTMLElement | null): void => {
    // Section 143: an element that **declares** a tip always has one, where
    // everything else has to have lost text to earn it. The rule above is
    // "you cannot read what is there", and a 32px citizen portrait has no
    // text to cut short -- it is unreadable in the other direction, by being
    // a picture. `isCutShort` would never have fired on one.
    // Section 182: a help dot says "my text is the title of the thing before
    // me". It holds no words itself, so the sentence a mouse reads by
    // hovering the button and the one a finger reads by tapping the dot are
    // the same sentence, and cannot come apart.
    if (!el) return;
    const borrowed =
      el.dataset.help !== undefined
        ? (el.previousElementSibling?.getAttribute('title') ?? '')
        : null;
    if (borrowed === null && el.dataset.tip === undefined && !isCutShort(el)) return;
    const full = (borrowed ?? el.dataset.tip ?? el.innerText).replace(/\s+/g, ' ').trim();
    if (!full) return;
    current = el;
    if (el.title) {
      heldTitle = el.title;
      el.removeAttribute('title');
    }
    tip.textContent = heldTitle && heldTitle !== full ? `${full} — ${heldTitle}` : full;
    tip.hidden = false;
    place(tip, el);
  };

  const candidate = (e: Event): HTMLElement | null =>
    (e.target as Element | null)?.closest<HTMLElement>(CANDIDATES) ?? null;

  document.addEventListener('mouseover', (e) => {
    const el = candidate(e);
    if (el === current) return;
    hide();
    show(el);
  });
  document.addEventListener('mouseout', (e) => {
    if (current && !current.contains(e.relatedTarget as Node | null)) hide();
  });

  /**
   * Section 182: a help dot can be tabbed to, so tabbing to it has to do
   * something.
   *
   * It is the one candidate that takes focus deliberately -- it exists to be
   * read, and it holds nothing else. Adding a tab stop that did nothing when
   * you landed on it would have left a keyboard worse off than before, not
   * better, so focus reads it and blur puts it away.
   */
  document.addEventListener('focusin', (e) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-help]') ?? null;
    if (!el || el === current) return;
    hide();
    show(el);
  });
  document.addEventListener('focusout', (e) => {
    if (current && current === (e.target as Element | null)?.closest('[data-help]')) hide();
  });

  /**
   * Section 182: a tap, which is the only reading of hover a phone has.
   *
   * This replaces the `mousedown` listener that used to hide the pop-up. A
   * tap on a touch screen also synthesises a `mousedown` afterwards, so
   * showing on one event and hiding on the other would have shown nothing --
   * handling the whole thing on `pointerdown`, where the pointer type is
   * known, avoids racing the compatibility events.
   *
   * **Buttons and links are left out on touch**, and they are most of
   * `CANDIDATES`. A tap on one of them already does something, and a pop-up
   * that appears over the panel the tap just changed is worse than no pop-up.
   * What is left is everything with no other way to be read: the stats, the
   * citizen portraits, the mood bar, panel titles, and anything carrying its
   * own `data-tip`. A narrow window's clipped buttons are not stranded by
   * this -- `ui/topbarMore.ts` moves them into a menu rather than cutting
   * them -- but a tap path for the eight `title`s that carry real prose is
   * still owed, and the build list's two are on a button.
   */
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'touch') {
        // Anything that moves the element out from under it takes it away.
        hide();
        return;
      }
      const el = candidate(e);
      const again = el !== null && el === current;
      hide();
      if (!again && el && !el.closest('button, a')) show(el);
    },
    true,
  );
  window.addEventListener('scroll', hide, true);
  window.addEventListener('blur', hide);
}
