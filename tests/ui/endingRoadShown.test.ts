// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openTechPanel } from '../../src/ui/techPanel';
import { openPedia } from '../../src/ui/pedia';
import { createGame } from '../../src/sim/gamestate';
import { endingRoadIds } from '../../src/sim/endings';
import { TECHS_BY_ID } from '../../src/model/techs';
import type { FactionId, GameState, Player } from '../../src/model/types';

/**
 * Section 233: the player can see their own ending road.
 *
 * Sections 229 to 232 established that the research list is the whole gate on
 * an ending, and shipped the machine a guarantee that its own road surfaces by
 * list position 20. **None of it reached the player.** The book named the three
 * works and what they cost in shields and said nothing whatever about research;
 * the advances screen marked the destination with "Leads to a way to end the
 * game" and marked none of the way there, giving every stop before it only
 * "opens the way to <the next one>", one hop at a time. So a Kingdom player
 * could find their own road only by chaining eleven cards by hand across a tree
 * of thirty. `docs/TECH_TREE.md` had all of it, for a developer.
 *
 * These assert the two screens, and each of them fails against the code before
 * the section: the panel had no road marker at all, and the book had no topic.
 */

beforeEach(() => {
  // `openModal` mounts into a root the real page carries in its HTML.
  document.body.innerHTML = '<div id="modal-root"></div>';
});

afterEach(() => {
  document.body.innerHTML = '';
});

function game(faction: FactionId): { state: GameState; player: Player } {
  const state: GameState = createGame({
    seed: 233,
    width: 30,
    height: 20,
    barbarians: false,
    playerFaction: faction,
    opponents: [faction === 'orc' ? 'human' : 'orc'],
  });
  return { state, player: state.players[0] };
}

function panel(faction: FactionId, learn: string[] = []): string {
  const { state, player } = game(faction);
  player.techs = [...player.techs, ...learn];
  openTechPanel(state, player, () => {});
  return document.body.textContent ?? '';
}

function book(faction: FactionId, learn: string[] = []): string {
  const { state, player } = game(faction);
  player.techs = [...player.techs, ...learn];
  openPedia(state, player);
  return document.body.textContent ?? '';
}

describe('the advances screen marks the road, section 233', () => {
  it('names the destination on every stop, not only on the last one', () => {
    const road = endingRoadIds('orc');
    const text = panel('orc');
    const goal = TECHS_BY_ID[road[road.length - 1]].name;
    // The stop in the middle is the one that was silent: it is neither the
    // ending advance nor anything a player would guess leads to one.
    expect(text).toContain('Axes Make You Crazy');
    expect(text, 'the road says where it goes').toContain(`On the road to ${goal}`);
  });

  it('numbers the stops, so a card says how far along it is', () => {
    const road = endingRoadIds('orc');
    const text = panel('orc');
    for (let i = 0; i < road.length - 1; i++) {
      expect(text, `stop ${i + 1}`).toContain(`stop ${i + 1} of ${road.length}`);
    }
  });

  it('counts what is left on the last stop rather than numbering it', () => {
    const text = panel('orc');
    const road = endingRoadIds('orc');
    expect(text).toContain('The end of your road');
    expect(text).toContain(`${road.length} of ${road.length} still to learn`);
    // The end is the one card that must not be numbered: where it sits is the
    // question, and "stop 6 of 6" would answer it with the wrong number.
    expect(text).not.toContain(`stop ${road.length} of ${road.length}`);
  });

  it('counts down as the road is walked', () => {
    const road = endingRoadIds('orc');
    const text = panel('orc', road.slice(0, 2));
    expect(text).toContain(`${road.length - 2} of ${road.length} still to learn`);
  });

  it('says the work is ready once the whole road is known', () => {
    const text = panel('orc', endingRoadIds('orc'));
    expect(text).toContain('the last work is yours to begin');
    expect(text).not.toContain('still to learn');
  });

  it('marks nothing on a side whose road it is not, shared advances included', () => {
    // The trap, and the reason this is asserted on the DOM and not on the
    // text: a side's road is not all its own. Happiness and Insanity are
    // shared advances that sit on the *Kingdom's* road, and both are drawn on
    // an Orc screen as ordinary cards. A marker keyed off "is on somebody's
    // ending road" rather than off this player's would mark them here.
    panel('orc');
    const theirs = new Set(endingRoadIds('orc'));
    const shared = endingRoadIds('human').filter((id) => !theirs.has(id));
    const drawn = [...document.querySelectorAll('.tech-card')];
    const byName = new Map(
      drawn.map((c) => [c.getAttribute('data-id') ?? '', c.classList.contains('road')]),
    );
    const overlap = shared.filter((id) => byName.has(id));
    expect(overlap.length, 'shared advances of their road are on this screen').toBeGreaterThan(0);
    for (const id of overlap) {
      expect(byName.get(id), `${TECHS_BY_ID[id].name} is not on the Horde's road`).toBe(false);
    }
  });

  it('still marks a stop that is locked, which is where it matters most', () => {
    // The far end of the road is locked for most of a game, and a locked card
    // is exactly the one a player cannot reason about from its prerequisites.
    const html = document.body.innerHTML;
    panel('orc');
    const cards = [...document.querySelectorAll('.tech-card.road')];
    expect(cards.length).toBe(endingRoadIds('orc').length);
    expect(
      cards.filter((c) => c.classList.contains('locked')).length,
      'at least one of them is out of reach at the start',
    ).toBeGreaterThan(0);
    expect(html).not.toBe(document.body.innerHTML);
  });
});

describe('the book has the road, section 233', () => {
  it('has a topic of its own, listed in the pane contents', () => {
    const text = book('orc');
    expect(text).toContain('And the road to each of them');
  });

  it('names every side’s ending advance and how many stops it is behind', () => {
    const text = book('orc');
    for (const faction of ['orc', 'human', 'hivekin', 'wandering', 'unbound'] as FactionId[]) {
      const road = endingRoadIds(faction);
      const goal = TECHS_BY_ID[road[road.length - 1]];
      expect(text, faction).toContain(goal.name);
    }
    // The Hive's four is the shortest road and the Horde's six the cheapest;
    // both are the numbers the comparison is for.
    expect(text).toContain(String(endingRoadIds('hivekin').length));
  });

  it('walks the reader’s own road in order and prices what is left', () => {
    const road = endingRoadIds('orc');
    const text = book('orc');
    expect(text).toContain('Your own road, in the order you would walk it');
    for (const id of road) expect(text, id).toContain(TECHS_BY_ID[id].name);
    expect(text).toContain(`${road.length} of ${road.length} still to learn`);
  });

  it('prices the road higher than the sum of today’s prices, because it escalates', () => {
    // The honest number. Summing `techCost` for every stop as it stands now
    // understates the road, because learning each stop marks up the next -- so
    // the book walks the road with the earlier stops counted as learned. If
    // this ever reads as the naive sum, the page has started lying by 10%.
    const { player } = game('orc');
    const road = endingRoadIds('orc');
    const naive = road.reduce(
      (n, id) => n + Math.round(TECHS_BY_ID[id].cost * (1 + (player.techs.length - 1) * 0.035)),
      0,
    );
    const text = book('orc');
    const quoted = Number(/(\d+) beakers at today/.exec(text)?.[1] ?? '0');
    expect(quoted).toBeGreaterThan(naive);
  });

  it('says the work is ready once the road is walked', () => {
    const text = book('orc', endingRoadIds('orc'));
    expect(text).toContain('You have all of it');
    expect(text).not.toContain('still to learn');
  });
});
