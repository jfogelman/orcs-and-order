// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/gamestate';
import { openPedia } from '../../src/ui/pedia';
import { closeModal, isModalOpen } from '../../src/ui/dom';
import { DOMINANCE, SCORE_WEIGHTS, dominanceShare } from '../../src/sim/turn';
import { FACTION_IDS } from '../../src/model/factions';
import type { GameState } from '../../src/model/types';

/**
 * Section 228: the book has to say how the game is won.
 *
 * Three of the four routes were in the game and in no entry anywhere -- only
 * the built endings had a topic. Jeremy's ruling on section 225's measurement
 * (conquest ends 1.2% of games) was to keep it: *"a challenge for players is
 * still worth keeping even if it's very tough"*. A route nobody is told about
 * is not a challenge, so the topic is the other half of that decision.
 *
 * Asserted against the live constants rather than against copied numbers, so
 * the entry cannot quietly drift from the rule the way `DOMINANCE`'s own
 * comment did for three months.
 */
let state: GameState;

beforeAll(async () => {
  // Silenced before `main.ts` is imported, the way the other interface tests
  // do it -- jsdom has no `localStorage` of its own, so the pref has to be
  // handed to it rather than set on it.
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
  state = createGame({ seed: 11, width: 30, height: 20 });
});

beforeEach(async () => {
  for (let i = 0; i < 20 && isModalOpen(); i++) {
    closeModal();
    await Promise.resolve();
  }
  document.getElementById('modal-root')!.innerHTML = '';
});

/** The topic's own text, by the anchor `topicId` builds from its title. */
function topic(): string {
  openPedia(state, state.players[0], 'pedia-s-buildings-the-four-ways-a-game-is-won');
  const card = document.getElementById('pedia-s-buildings-the-four-ways-a-game-is-won');
  return card?.textContent ?? '';
}

describe('the book says how a game is won', () => {
  it('has the topic at all', () => {
    expect(topic().length, 'the four-ways topic is reachable').toBeGreaterThan(0);
  });

  it('names all four routes', () => {
    const text = topic().toLowerCase();
    for (const route of ['last one standing', 'most of the world', 'a work of your own', 'ahead on points']) {
      expect(text, `names "${route}"`).toContain(route);
    }
  });

  it('gives the dominance rule from the live constants', () => {
    const text = topic();
    expect(text, 'the hold').toContain(String(DOMINANCE.turns));
    expect(text, 'the earliest turn').toContain(String(DOMINANCE.notBefore));
    expect(text, 'the settled-map floor').toContain(String(DOMINANCE.minCities));
    // The share is scaled by how many sides are in, so the entry must print
    // the scaled figure and not the raw 0.75.
    expect(text, 'the share for a full field').toContain(
      `${Math.round(dominanceShare(FACTION_IDS.length) * 100)}%`,
    );
  });

  it('gives the scoring weights from the live constants', () => {
    const text = topic();
    expect(text).toContain(String(SCORE_WEIGHTS.population));
    expect(text).toContain(String(SCORE_WEIGHTS.advance));
    expect(text).toContain(String(SCORE_WEIGHTS.building));
    expect(text, 'and the turn the clock runs out on').toContain(
      String(state.settings.maxTurns),
    );
  });

  it('says conquest is the hard one rather than pretending it is routine', () => {
    const text = topic().toLowerCase();
    expect(text, 'honest about how rare it is').toMatch(/almost never|rare|hard one/);
    expect(text, 'and that a player can still go for it').toContain('player');
  });

  it('mentions that a draw is possible', () => {
    expect(topic().toLowerCase()).toContain('draw');
  });
});
