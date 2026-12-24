import { ABILITIES } from '../sim/abilities';
import { escapeHtml } from './dom';

/**
 * Every way of telling the game what to do, in one table.
 *
 * Printed in two places -- the list on `?` and the Orcpedia's own tab -- from
 * the same source the key handler reads, because the whole reason section 73
 * exists is that three advertised shortcuts had been dead for a while and
 * nobody could tell. A second hand-written copy for the Orcpedia would rot the
 * same way, only slower.
 */
export interface Control {
  group: string;
  keys: string;
  does: string;
}

export const SHORTCUTS: Control[] = [
  { group: 'Units', keys: 'Space', does: 'Skip this one for now' },
  { group: 'Units', keys: 'N', does: 'Next one with something left to do' },
  { group: 'Units', keys: 'F', does: 'Fortify, or wake something fortified' },
  { group: 'Units', keys: 'H', does: 'Fortify until healed' },
  { group: 'Units', keys: 'S', does: 'Sentry: sleep until something happens' },
  { group: 'Units', keys: 'B', does: 'Found a city' },
  { group: 'Units', keys: 'R', does: 'Lay a road: a worker, after Bridge Building (Ranged for anyone else)' },
  { group: 'Units', keys: 'Shift+R', does: 'Lay a road all the way to a tile you click next' },
  { group: 'Units', keys: 'X', does: 'Halt a march, a road or ditch on its way somewhere, or an explorer' },
  { group: 'Units', keys: 'E', does: 'Explore: walk toward the unknown, halting at the first new sighting' },
  { group: 'Units', keys: 'Right-click your ship', does: 'Go aboard it, from the shore next to it' },
  { group: 'Units', keys: 'W', does: 'All ashore: everybody off the ship, onto the free shore beside it' },
  { group: 'Map', keys: 'V', does: "Show or hide each side's land, edged in its own colour" },
  { group: 'Units', keys: 'Shift+I', does: 'Irrigate: a worker, after Tree-Hugging, beside water' },
  { group: 'Units', keys: 'Shift+M', does: 'Mine hills or mountains: a worker, after Tree-Hugging' },
  { group: 'Units', keys: 'Shift+C', does: 'Clear a forest or swamp to grassland: a worker' },
  { group: 'Units', keys: 'Shift+W', does: 'Dig ditches all the way to a tile you click next' },
  { group: 'Units', keys: 'Shift+A', does: 'Auto work: a worker finds land to improve by itself' },
  { group: 'Units', keys: 'U', does: 'Resupply' },
  { group: 'Units', keys: 'Shift+U', does: 'Upgrade: in a city of yours, for gold, if the game has upgrades in it' },
  { group: 'Units', keys: 'Y', does: 'Cover: an Orc Guardian spends its turn standing in front of a neighbour' },
  { group: 'Units', keys: 'C', does: 'Centre the view on it' },
  { group: 'Units', keys: 'Esc', does: 'Put down an ability, then deselect' },
  { group: 'Cities', keys: ', / .', does: 'Previous or next city of yours' },
  { group: 'Cities', keys: 'O', does: 'Open the city under the selected unit' },
  { group: 'The map', keys: 'Arrows', does: 'Pan' },
  { group: 'The map', keys: '+ / -', does: 'Zoom in or out' },
  { group: 'The map', keys: '0', does: 'Back to the middle zoom' },
  { group: 'The map', keys: 'G', does: 'Show or hide the grid' },
  { group: 'Screens', keys: 'T', does: 'Advances' },
  { group: 'Screens', keys: 'A', does: 'Advisors' },
  { group: 'Screens', keys: 'I', does: 'The empire report' },
  { group: 'Screens', keys: 'P', does: 'Orcpedia' },
  { group: 'Screens', keys: 'Ctrl+S', does: 'Saves' },
  { group: 'Screens', keys: '?', does: 'This list' },
  { group: 'Everything else', keys: 'Enter', does: 'End the turn' },
  { group: 'Everything else', keys: 'M', does: 'Sound on or off' },
];

/**
 * What the mouse does, which until now was written down nowhere at all.
 *
 * The one worth knowing is that **right-click is the order button**: it acts
 * with the unit already in hand and skips every question about what is on the
 * tile, so it is the way to walk a unit onto your own city, where a left click
 * opens the city instead. See section 80.
 */
export const MOUSE: Control[] = [
  { group: 'The mouse', keys: 'Left click', does: 'Your unit: pick it up. Your city: open it' },
  { group: 'The mouse', keys: 'Left click', does: 'Holding a unit: move, attack, or set off on a march' },
  { group: 'The mouse', keys: 'Left click', does: 'Somewhere it cannot get to: put the unit down' },
  { group: 'The mouse', keys: 'Right click', does: 'Order the unit in hand, even onto your own city' },
  { group: 'The mouse', keys: 'Drag', does: 'Pan the map' },
  { group: 'The mouse', keys: 'Wheel', does: 'Zoom, toward the pointer' },
  { group: 'The mouse', keys: 'Minimap', does: 'Jump the view there' },
  { group: 'The mouse', keys: 'A name, anywhere', does: 'Look it up in the Orcpedia' },
];

/**
 * Section 182: what a finger does.
 *
 * Listed beside the mouse rather than instead of it, from the same table, for
 * the reason at the top of this file: a second hand-written copy rots. The map
 * has read pointer events all along, so a tap and a drag are the left click and
 * the drag above arriving by another route -- what is new here is the pinch,
 * and a tap path for the pop-ups that were hover-only.
 *
 * **Right-click is not in this table, and does not need to be.** It is the
 * order button, and the only thing it does that a tap cannot is walk a unit
 * into your own town, which a tap reads as "open the town" instead. That one
 * case takes a second tap. Everywhere else a tap already orders, so charging
 * the whole map two taps would have been paying for a case one tile wide.
 */
export const TOUCH: Control[] = [
  { group: 'By touch', keys: 'Tap', does: 'The same as a left click: pick up, open, or order' },
  {
    group: 'By touch',
    keys: 'Tap again',
    does: 'Your own town, with a unit in hand: walk it in, instead of opening the town',
  },
  { group: 'By touch', keys: 'Drag', does: 'Pan the map' },
  { group: 'By touch', keys: 'Pinch', does: 'Zoom, around the point between your fingers' },
  {
    group: 'By touch',
    keys: 'Map',
    does: 'The small map, on a screen too narrow to keep it in a corner \u00b7 with the grid, the borders, the middle zoom, centring on the unit in hand, and a list of your towns. It puts itself away once you have jumped somewhere',
  },
  { group: 'By touch', keys: 'Tap the minimap', does: 'Jump the view there' },
  {
    group: 'By touch',
    keys: 'Tap the dot beside a button',
    does: 'What the order does, and what it risks \u00b7 the words a mouse gets by resting on the button',
  },
  {
    group: 'By touch',
    keys: 'Tap a face, a stat or the mood bar',
    does: 'Read what it says, where a mouse would hover. Tap it again to put it away',
  },
];

/**
 * The whole list, abilities included.
 *
 * Abilities are generated from `ABILITIES` for the same reason: the handler and
 * the unit buttons read that table, so a key listed here cannot drift from the
 * key that works.
 */
export function allControls(): Control[] {
  return [
    ...MOUSE,
    ...TOUCH,
    ...SHORTCUTS,
    ...Object.values(ABILITIES).map((a) => ({
      group: 'Abilities, when the unit has one',
      keys: a.key.toUpperCase(),
      does: `${a.label}: ${a.verb}`,
    })),
  ];
}

/** The list as rows, grouped in the order the table declares them. */
export function controlsMarkup(): string {
  const listed = allControls();
  return [...new Set(listed.map((k) => k.group))]
    .map((group) => {
      const rows = listed
        .filter((k) => k.group === group)
        .map(
          (k) =>
            `<div class="stat-row"><span class="label"><kbd>${escapeHtml(k.keys)}</kbd></span>` +
            `<span class="value">${escapeHtml(k.does)}</span></div>`,
        )
        .join('');
      return `<div class="panel-title">${escapeHtml(group)}</div>${rows}`;
    })
    .join('');
}
