// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../../src/sim/gamestate';
import { foundCity } from '../../src/sim/city';
import { openCityPanel } from '../../src/ui/cityPanel';
import { closeModal, isModalOpen } from '../../src/ui/dom';
import { idx } from '../../src/engine/grid';
import { TERRAIN } from '../../src/model/terrain';
import type { City, GameState, Unit } from '../../src/model/types';

/**
 * Section 202: three things the city panel got wrong with perfect data.
 *
 * None of them is a rule, a number, or anything a sweep could see. They are
 * what `harden` is for: the panel works, and then you click twice.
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

/** Our town, with somebody standing in it. */
function town(): { city: City; guard: Unit } {
  const city = foundCity(state, spawnUnit(state, 0, 'peon', 10, 10))!;
  const guard = spawnUnit(state, 0, 'goblin', city.x, city.y);
  guard.order = 'fortified';
  return { city, guard };
}

const click = (el: Element | null) => (el as HTMLElement).click();

describe('the way back out survives the panel re-rendering', () => {
  /**
   * The garrison buttons are the only route back to a unit standing in a city
   * -- the panel's own comment says so, because those units are not on the map
   * to click. The panel redraws itself after almost every click, and four of
   * the six redraws used to drop the callback that does the selecting.
   */
  it('still selects a woken unit after choosing what to build', () => {
    const { city, guard } = town();
    const woken: Unit[] = [];
    openCityPanel(state, city, () => {}, (u) => woken.push(u));

    // The most ordinary click in the panel: pick something off the build list.
    const option = document.querySelector('.build-option:not(.active)');
    expect(option, 'there is something to build').not.toBeNull();
    click(option);

    // Now use the way out.
    const wake = document.querySelector(`[data-wake="${guard.id}"]`);
    expect(wake, 'the garrison button is still there').not.toBeNull();
    click(wake);

    expect(guard.order, 'it woke the unit').toBe('none');
    expect(woken, 'and handed it back to be selected').toEqual([guard]);
  });

  it('still selects one after a standing order is set', () => {
    const { city, guard } = town();
    const woken: Unit[] = [];
    openCityPanel(state, city, () => {}, (u) => woken.push(u));
    click(document.querySelector('[data-auto="coin"]'));
    click(document.querySelector(`[data-wake="${guard.id}"]`));
    expect(woken).toEqual([guard]);
  });

  it('still selects one after the tile picker, which always carried it', () => {
    // The two paths that were already right, so the fix cannot be a wash that
    // breaks them while mending the others.
    const { city, guard } = town();
    const woken: Unit[] = [];
    openCityPanel(state, city, () => {}, (u) => woken.push(u));
    const tile = document.querySelector('.crop-cell[data-tile]:not(.blocked)');
    if (tile) click(tile);
    click(document.querySelector(`[data-wake="${guard.id}"]`));
    expect(woken).toEqual([guard]);
  });
});

describe('a land special draws its own picture', () => {
  /**
   * `spriteCache` names the first special of a terrain `<terrain>.png` and the
   * rest `<terrain>_2.png` upward. The panel built the unsuffixed name from
   * the terrain alone, so the second special of a terrain drew the first one's
   * art -- and the file exists, so nothing caught it. Grass has three.
   */
  function grassWithSpecial(index: number): City {
    const { city } = town();
    // A tile in the fat cross but not the centre.
    const i = idx(city.x + 1, city.y, state.width);
    state.terrain[i] = 'grass';
    state.specials[i] = index;
    return city;
  }

  it('asks for the unsuffixed file for the first special', () => {
    const city = grassWithSpecial(1);
    openCityPanel(state, city, () => {});
    const art = document.querySelector<HTMLImageElement>('.crop-special');
    expect(art, 'the special is drawn at all').not.toBeNull();
    expect(art!.getAttribute('src')).toMatch(/specials\/grass\.png$/);
  });

  it('asks for the numbered file for the second, which is the bug', () => {
    const city = grassWithSpecial(2);
    openCityPanel(state, city, () => {});
    const art = document.querySelector<HTMLImageElement>('.crop-special');
    expect(art!.getAttribute('src')).toMatch(/specials\/grass_2\.png$/);
  });

  it('and for the third, since grass has three', () => {
    expect(TERRAIN.grass.specials?.length ?? 0, 'grass still has three').toBeGreaterThanOrEqual(3);
    const city = grassWithSpecial(3);
    openCityPanel(state, city, () => {});
    const art = document.querySelector<HTMLImageElement>('.crop-special');
    expect(art!.getAttribute('src')).toMatch(/specials\/grass_3\.png$/);
  });
});

describe('the panel says each thing once', () => {
  it('has one Trade row, not two', () => {
    const { city } = town();
    openCityPanel(state, city, () => {});
    const labels = [...document.querySelectorAll('.stat-row .label')].map((n) =>
      n.textContent?.trim(),
    );
    expect(labels.filter((l) => l === 'Trade'), 'one row, the one that breaks it down').toHaveLength(1);
  });
});
