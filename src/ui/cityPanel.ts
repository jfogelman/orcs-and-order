import { idx } from '../engine/grid';
import { palaceArt, palaceLayout, palacePieces } from '../model/palace';
import { goldBuildingIn, linksForCity, otherEnd } from '../sim/trade';
import { BUILDINGS } from '../model/buildings';
import { TERRAIN, specialAt } from '../model/terrain';
import type {
  AutoBuild,
  City,
  GameState,
  ProductionItem,
  Unit,
  UnitOrder,
  UnitTypeId,
} from '../model/types';
import {
  CALM_BONUS,
  autoBuildOf,
  unitsInCity,
  buildOptions,
  capitalOf,
  cityYield,
  contentLimit,
  foodSurplus,
  cityGoldBonus,
  cityScienceBonus,
  foodToGrow,
  freeSupport,
  productionCost,
  productionName,
  unitUpkeep,
  garrisonNeededBy,
  soldiersFor,
  rushBlocked,
  rushBuy,
  rushCost,
  productionCostIn,
  syncCitizens,
  isRuined,
  tileYield,
  tileWorkable,
  toggleChosenTile,
  clearChosenTiles,
} from '../sim/city';
import { bar, closeModal, escapeHtml, openModal, HELP_DOT } from './dom';
import { splitTrade } from '../sim/research';
import { openPedia } from './pedia';
import { CITIZEN_BY_ID, MOOD_LADDER, moodAt, moodTally } from '../model/citizens';
import { unitType } from '../model/units';
import { workBanked } from '../sim/endings';

/**
 * Edge of one citizen portrait **as rendered**, which is what the offset below
 * has to be counted in.
 *
 * Not the 64px the sheet is cut at: `.citizen` sets `background-size: auto
 * 32px`, so the four faces occupy 128px on screen rather than 256. Stepping by
 * the source size walked straight off the end of the sheet -- a city of size 4
 * asked for -128px on a 128px-wide image and drew nothing at all. Size 1
 * looked fine only because its offset is zero either way.
 *
 * If the CSS height changes, this changes with it.
 */
/**
 * What a unit standing in a city is doing, in words the panel can show.
 *
 * `none` is the interesting one: the raw order reads as "nothing", when what it
 * means is that the unit is awake and has not been told to do anything -- which
 * is every unit the city has just finished building.
 */
const POSTURE: Record<UnitOrder, string> = {
  none: 'ready',
  skip: 'passed',
  sunk: 'underground',
  sentry: 'sentry',
  fortified: 'fortified',
  road: 'laying a road',
  improve: 'working the land',
  post: 'building a post',
  caravan: 'raising a Caravan',
};

/**
 * The capital, composited from what the empire has been given.
 *
 * The arrangement itself is `palaceLayout`, which hangs every piece from a
 * hand-marked place on the chassis. This only turns its list into pictures.
 *
 * `arriving` names the art of a piece the empire has just been given, which fades
 * into place so the gain is something seen rather than a line in the log.
 */
function palaceView(state: GameState, city: City, arriving?: string): string {
  const player = state.players[city.owner];
  const faction = player.faction;
  const standing = palacePieces(player);
  // The frame can grow past the box for a big yard, and the column is not much
  // wider than 250 -- so a frame that would pass that is laid out smaller.
  const ROOM = 250;
  const wide = palaceLayout(faction, standing, 210);
  const layout =
    wide.width > ROOM ? palaceLayout(faction, standing, Math.floor((210 * ROOM) / wide.width)) : wide;
  const sprites = layout.pieces
    .map(
      (p) =>
        `<img class="palace-piece${p.flip ? ' flipped' : ''}${p.art === arriving ? ' arriving' : ''}" src="${escapeHtml(palacePath(p.art))}" alt=""
          style="left:${Math.round(p.left)}px; top:${Math.round(p.top)}px; width:${Math.round(p.width)}px" />`,
    )
    .join('');

  return `
        <div class="panel-title">The Capital</div>
        <div class="panel-body palace-body">
          <div class="palace" style="width:${layout.width}px; height:${layout.height}px">${sprites}</div>
          <div class="palace-parts">
            ${
              standing.length === 0
                ? '<span class="muted">Four walls and a roof. Whether it stays that way is a matter of civic pride, and of how the empire is doing.</span>'
                : standing
                    .map(
                      ({ module, tier }) =>
                        `<span class="chip${palaceArt(faction, module.id, tier) === arriving ? ' arriving' : ''}">${escapeHtml(module.tiers[faction][tier - 1])}</span>`,
                    )
                    .join('')
            }
          </div>
        </div>`;
}

/** Where a palace piece's art lives. */
function palacePath(name: string): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}palace/${name}.png`;
}

const CITIZEN_FACE = 32;

/** Terrain and land-special art, for the tiles in the fat cross. */
function terrainIconPath(id: string): string {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith('/') ? base : `${base}/`}terrain/${id}_0.png`;
}

/**
 * Where a land special's art lives, **which terrain alone does not say**.
 *
 * Section 202: this took only the terrain id, so every special on a tile drew
 * `specials/<terrain>.png` -- the *first* one. Grass has three and hills,
 * forest, desert and mountains have two, so a tile carrying the second drew a
 * picture of the first and drew it confidently: the file exists, so the
 * `onerror` handler that hides a missing icon never fired. The fat cross is
 * where a player chooses which tile to work, and section 16 built it precisely
 * because "choosing between things the player cannot see, and choosing wrongly
 * is invisible".
 *
 * The naming is `spriteCache`'s and this mirrors it rather than restating it:
 * the first special of a terrain is unsuffixed and the rest are numbered from
 * two. `index` is the one-based value held in `state.specials`.
 */
function specialIconPath(terrain: string, index: number): string {
  const base = import.meta.env.BASE_URL;
  const root = base.endsWith('/') ? base : `${base}/`;
  return `${root}specials/${terrain}${index > 1 ? `_${index}` : ''}.png`;
}

/**
 * The twenty-one tiles this city can reach, drawn as they sit on the map.
 *
 * Section 16: the greedy assignment was fine while every tile of a kind was
 * worth the same, and stopped being fine when land specials arrived -- at that
 * point it is choosing between things the player cannot see, and choosing
 * wrongly is invisible. So the yields are on the tiles, and the tiles can be
 * clicked.
 *
 * The four corners of the five-by-five are not in the fat cross, so they are
 * rendered as holes rather than left out, which would collapse the grid.
 */
function fatCross(state: GameState, city: City): string {
  const worked = new Set(city.workedTiles);
  const chosen = new Set(city.chosenTiles ?? []);
  const cells: string[] = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const x = city.x + dx;
      const y = city.y + dy;
      const corner = Math.abs(dx) === 2 && Math.abs(dy) === 2;
      if (corner || x < 0 || y < 0 || x >= state.width || y >= state.height) {
        cells.push('<div class="crop-cell empty"></div>');
        continue;
      }
      const i = idx(x, y, state.width);
      const t = state.terrain[i];
      const def = TERRAIN[t];
      const y2 = tileYield(state, i, dx === 0 && dy === 0);
      const special = specialAt(state.terrain[i], state.specials[i]);
      if (dx === 0 && dy === 0) {
        cells.push(
          `<div class="crop-cell centre" title="${escapeHtml(city.name)} itself, worked for free">
             <img src="${terrainIconPath(t)}" alt="" />
             <span class="crop-here">&#9733;</span>
             <span class="crop-yield">${y2.food}/${y2.shields}/${y2.trade}</span>
           </div>`,
        );
        continue;
      }
      const canWork = tileWorkable(state, city, i);
      const isWorked = worked.has(i);
      const isChosen = chosen.has(i);
      const classes = [
        'crop-cell',
        isWorked ? 'worked' : '',
        isChosen ? 'chosen' : '',
        !canWork && !isWorked ? 'blocked' : '',
      ].filter(Boolean).join(' ');
      const why = !canWork
        ? 'Somebody else has this one.'
        : isChosen
          ? 'Picked by you. Click to let it go.'
          : isWorked
            ? 'Worked by the usual arrangement. Click to keep it that way on purpose.'
            : 'Click to put somebody on it.';
      cells.push(
        `<button class="${classes}" data-tile="${i}" title="${escapeHtml(`${def.name}${special ? ` — ${special.name}` : ''}. ${why}`)}">
           <img src="${terrainIconPath(t)}" alt="" />
           ${special ? `<img class="crop-special" src="${specialIconPath(t, state.specials[i])}" alt="" />` : ''}
           <span class="crop-yield">${y2.food}/${y2.shields}/${y2.trade}</span>
         </button>`,
      );
    }
  }
  return cells.join('');
}

/** Where a building's icon lives. Missing icons are removed on error. */
function buildingIconPath(id: string): string {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith('/') ? base : `${base}/`}buildings/${id}.png`;
}

/**
 * Where a creature's portrait lives.
 *
 * Keyed on the *base* creature rather than the group, because Three Orcs are
 * orcs: the map composes a group sprite at runtime by stamping the single
 * portrait, and a list one line high has no room for the crowd anyway.
 */
function unitIconPath(id: UnitTypeId): string {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith('/') ? base : `${base}/`}units/${unitType(id).base}.png`;
}

/**
 * Where the icon for a standing order lives -- banking coin, study, or buying
 * the mob a drink. Optional, like every other icon: a missing one leaves the
 * slot empty rather than breaking the column.
 */
function orderIconPath(kind: 'coin' | 'beakers' | 'calm'): string {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith('/') ? base : `${base}/`}orders/${kind}.png`;
}

/**
 * The little picture beside a line in the build list.
 *
 * Deliberately its own class rather than the one the chips use. A missing icon
 * here is *hidden* rather than removed, because removing it would collapse the
 * grid column and step every name on the list left by twenty-six pixels.
 */
function productionIcon(item: ProductionItem): string {
  const src =
    item.kind === 'unit'
      ? unitIconPath(item.id)
      : item.kind === 'building'
      ? buildingIconPath(item.id)
      : orderIconPath(item.kind);
  return `<img class="build-icon" src="${src}" alt="" />`;
}

/**
 * What one citizen's hover says. Section 143.
 *
 * Three things, in the order somebody hovering wants them: who this is, how
 * they feel, and **why** -- which is the part that was not anywhere in the
 * interface before. A town showed "Content up to 7" and seven faces, and
 * working out that the seventh face was the one the 7 did not cover was left
 * as an exercise.
 *
 * Written as one line, because the pop-up collapses whitespace.
 */
function citizenTip(name: string, blurb: string, mood: number, n: number, city: City, limit: number): string {
  const feeling = MOOD_LADDER[mood].name;
  const why = city.disorder
    ? 'the city is rioting'
    : `citizen ${n} of ${city.size}, content up to ${limit}`;
  return `${name}, ${feeling} — ${why}. ${blurb}`;
}

/**
 * A face per citizen.
 *
 * The roster is filled in on demand rather than required to exist, so a city
 * from an older save simply acquires people the first time it is opened.
 *
 * Section 143: each face now shows **its own** mood rather than the city's,
 * and carries the hover that says which one it is. See `moodAt` for why that
 * is a drawing change and not a rules change.
 */
function citizenFaces(state: GameState, city: City, limit: number): string {
  const folk = syncCitizens(state, city);
  const base = import.meta.env.BASE_URL;
  const root = base.endsWith('/') ? base : `${base}/`;
  return folk
    .map((raceId, i) => {
      const race = CITIZEN_BY_ID[raceId];
      const name = race ? race.name : raceId;
      const mood = moodAt(!!city.disorder, limit, i + 1);
      // Alternate the two sheets where a race has both, so a crowd is not
      // uniformly one or the other.
      const variant = race?.hasFemale && i % 2 === 1 ? `${raceId}-female` : raceId;
      // `title` and `data-tip` carry the same words on purpose: the styled
      // pop-up reads the second, and the first is what is left if its script
      // never ran. `installOverflowTips` folds two identical ones into one.
      const tip = escapeHtml(citizenTip(name, race?.blurb ?? '', mood, i + 1, city, limit));
      return (
        `<span class="citizen" title="${tip}" data-tip="${tip}" ` +
        `style="background-image:url('${root}citizens/${variant}.png');` +
        `background-position:-${mood * CITIZEN_FACE}px 0"></span>`
      );
    })
    .join('');
}

/**
 * The town's whole mood as one bar. Section 143.
 *
 * The faces above say how each person feels and the bar says how the town
 * does, which is the thing you actually steer by -- a wall of green means
 * there is room to grow, and red creeping in from the right is the warning
 * that the next citizen born here is the one who tips it over.
 *
 * Each rung gets `flex-grow` equal to its headcount, so the bar is a count
 * rather than a picture of one: six delighted and two furious is three
 * quarters green, and you can read the 2 off it.
 */
function moodBar(city: City, limit: number): string {
  const tally = moodTally(!!city.disorder, limit, city.size);
  const words = tally
    .map((n, m) => (n > 0 ? `${n} ${MOOD_LADDER[m].name}` : ''))
    .filter(Boolean)
    .join(' · ');
  const tip = city.disorder
    ? `Rioting — nothing is produced and nothing is collected until it stops.`
    : `${words}. The city is content up to ${limit}.`;
  const segments = tally
    .map((n, m) =>
      n > 0
        ? `<span class="mood-seg" style="flex-grow:${n};background:${MOOD_LADDER[m].color}"></span>`
        : '',
    )
    .join('');
  return `
          <div class="mood-bar" title="${escapeHtml(tip)}" data-tip="${escapeHtml(tip)}">${segments}</div>
          <div class="mood-legend${city.disorder ? ' k-bad' : ''}">${escapeHtml(city.disorder ? 'Rioting' : words)}</div>`;
}

/** Turns remaining on the current build, or null when it will never finish. */
function turnsLeft(state: GameState, city: City, perTurn: number): number | null {
  const cost = productionCost(city.producing);
  // None of the standing choices finishes, so none of them has a countdown.
  if (city.producing.kind !== 'unit' && city.producing.kind !== 'building') return null;
  if (perTurn <= 0) return null;
  // A section 110 work counts what its empire has banked, not only this box.
  return Math.max(1, Math.ceil((cost - city.shields - workBanked(state, city)) / perTurn));
}

/**
 * Section 182: the town's sections, foldable on a phone.
 *
 * Putting the production column first made you *land* on what you came for;
 * it did not make the panel shorter, and at 390px it is still some 1,700
 * pixels of it. Folding does: what the town is making stays open, and the
 * land, the garrison, the palace and the rest are a line each until asked
 * for.
 *
 * **Wrapped here rather than in the markup above.** A section is a
 * `.panel-title` and everything after it up to the next one, and three of
 * them are conditional -- trade routes, the palace, the garrison's empty
 * case. Building the wrappers from what was rendered means a section added
 * later folds without anybody remembering to wrap it, which is the same
 * argument section 73 made for one table over two.
 */
const foldedSections = new Set<string>();
const knownSections = new Set<string>();

/** The one that stays open: what the town is making. */
const KEPT_OPEN = 'building';

/**
 * A key that survives the panel re-rendering itself.
 *
 * Titles carry live text -- "Building: Goblin (5 turns)", "The State of
 * Skullgrind" -- so the whole string is no good as a name: it changes when
 * the town changes its mind or you rename the place. Everything up to the
 * colon, with the town's own name taken out, does not.
 */
function sectionKey(title: string, cityName: string): string {
  return title.split(':')[0].replace(cityName, '').trim().toLowerCase() || 'section';
}

function foldSections(root: HTMLElement, cityName: string, keepOpen: string[]): void {
  // The affordance and the hiding both live in the phone breakpoint, so on a
  // wider screen a toggle would be a tab stop and a pointer cursor on
  // something that never changes. Bound only where it does something.
  //
  // `matchMedia` is the right question and is not always there to ask --
  // jsdom has no media engine at all, and eighteen existing tests opened a
  // town and died on it. The width is the same question answered coarsely.
  const narrow = window.matchMedia
    ? window.matchMedia('(max-width: 640px)').matches
    : window.innerWidth <= 640;

  root.querySelectorAll<HTMLElement>('.city-grid > div').forEach((column) => {
    let section: HTMLElement | null = null;
    for (const child of [...column.children]) {
      if (child.classList.contains('panel-title')) {
        section = document.createElement('section');
        section.className = 'city-section';
        column.insertBefore(section, child);
      }
      if (section) section.appendChild(child);
    }
  });

  root.querySelectorAll<HTMLElement>('.city-section').forEach((section) => {
    const title = section.querySelector<HTMLElement>('.panel-title');
    if (!title) return;
    const key = sectionKey(title.textContent ?? '', cityName);

    // A section is folded the first time it is seen unless it is the one
    // worth opening on, and after that it is whatever the player left it.
    if (!knownSections.has(key)) {
      knownSections.add(key);
      if (key !== KEPT_OPEN) foldedSections.add(key);
    }
    if (keepOpen.includes(key)) foldedSections.delete(key);

    const paint = () => {
      const shut = foldedSections.has(key);
      section.classList.toggle('folded', shut);
      if (narrow) title.setAttribute('aria-expanded', String(!shut));
    };
    paint();
    if (!narrow) return;

    title.setAttribute('role', 'button');
    title.tabIndex = 0;
    const toggle = () => {
      if (foldedSections.has(key)) foldedSections.delete(key);
      else foldedSections.add(key);
      paint();
    };
    title.addEventListener('click', toggle);
    title.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      toggle();
    });
  });
}

export function openCityPanel(
  state: GameState,
  city: City,
  onChange: () => void,
  onWake?: (unit: Unit) => void,
  /**
   * The art of a capital piece just chosen, to fade in. Only for this opening:
   * the panel re-renders itself without it, so the piece arrives once.
   */
  arriving?: string,
): void {
  const yields = cityYield(state, city);
  const surplus = foodSurplus(state, city);
  const options = buildOptions(state, city);
  const limit = contentLimit(state, city);
  const upkeep = unitUpkeep(state, city);
  const goldBonus = cityGoldBonus(state, city);
  const scienceBonus = cityScienceBonus(state, city);
  // What this city actually contributes, worked out the same way runEconomy
  // does it. Trade comes from worked tiles and every citizen works one, so
  // this is where a city's size turns into research -- which was true before
  // and simply never shown.
  const split = splitTrade(state.players[city.owner], yields.trade);
  const goldPerTurn = Math.round(split.gold * (1 + goldBonus));
  const beakersPerTurn = Math.round(split.beakers * (1 + scienceBonus));
  // A building that has stopped paying because nobody is standing in the city
  // otherwise just shows as a bonus of zero, which reads as the building being
  // broken rather than as a rule the player can act on.
  const idleGuarded = city.buildings.filter((b) => {
    const def = BUILDINGS[b];
    // Asked as a count, not a yes/no: a Posting wants two, and one soldier
    // standing there would otherwise read as "working" while paying nothing.
    // Through `soldiersFor`, so it asks what the rule asks -- around the city
    // for a Posting, the city tile for a treasury.
    return def ? garrisonNeededBy(def) > soldiersFor(state, city, def) : false;
  });
  // Section 106: roads that join this city to another that has something to
  // sell. Listed even when there are none, as long as this city could have one,
  // because an unlinked treasury is money left in the ground and nothing else
  // in the interface says so.
  // Section 67: the capital, drawn as whatever has been built onto it. Every
  // city has a picture of a city; the capital is the one that changes.
  const seat = capitalOf(state, city.owner);
  const palace = seat?.id === city.id ? palaceView(state, city, arriving) : '';

  const sells = goldBuildingIn(state, city);
  const routes = linksForCity(state, city);
  const netShields = yields.shields - upkeep;
  const eta = turnsLeft(state, city, netShields);

  // What this city does when it runs out of orders. Marked with the same
  // `armed` style the ability buttons use, so a set city reads at a glance.
  // Everything standing here, not only what is resting out of sight. Clicking
  // the city opens the city, so for a unit with no orders yet -- anything this
  // city has just built -- this list is the only way back to it.
  const garrison = unitsInCity(state, city);
  const auto = autoBuildOf(city);
  const autoBtn = (mode: AutoBuild, label: string, title: string) =>
    `<button class="small${auto === mode ? ' armed' : ''}" data-auto="${mode}"
             title="${escapeHtml(title)}">${escapeHtml(label)}</button>`;

  const optionRow = (item: ProductionItem, name: string, cost: number, blurb: string) => {
    const active =
      (city.producing.kind === item.kind &&
        'id' in city.producing &&
        'id' in item &&
        city.producing.id === item.id) ||
      // The standing choices carry no id, so matching on kind is the whole of it.
      (city.producing.kind === item.kind && !('id' in item));
    const turns = netShields > 0 ? Math.max(1, Math.ceil((cost - city.shields - workBanked(state, city, item)) / netShields)) : null;
    return `
      <button class="build-option${active ? ' active' : ''}"
              data-kind="${item.kind}" data-id="${'id' in item ? escapeHtml(item.id) : ''}">
        ${productionIcon(item)}
        <span class="build-name">${escapeHtml(name)}</span>
        <span class="build-cost">${cost > 0 ? `${cost}s` : '—'}${turns !== null && cost > 0 ? ` · ${turns}t` : ''}</span>
        ${
          'id' in item
            ? `<span class="build-info" data-pedia="${escapeHtml(item.id)}" title="Look it up in the Orcpedia">?</span>`
            : ''
        }
        <span class="build-blurb">${escapeHtml(blurb)}</span>
      </button>`;
  };

  const body = `
    <div class="city-grid">
      <div>
        <div class="panel-title">The State of ${escapeHtml(city.name)}</div>
        <div class="panel-body">
          <div class="stat-row"><span class="label">Citizens</span><span class="value">${city.size}${city.disorder ? ' <span class="k-bad">(disorder)</span>' : ''}</span></div>
          <div class="stat-row"><span class="label">Content up to</span><span class="value">${limit}</span></div>
          <div class="citizen-row">${citizenFaces(state, city, limit)}</div>
          ${moodBar(city, limit)}
          <div class="crop-head">
            <span class="label">Land worked</span>
            ${
              city.chosenTiles?.length
                ? `<button class="small" data-clear-tiles>Let the game decide</button>`
                : '<span class="muted">Click a tile to work it yourself</span>'
            }
          </div>
          <div class="crop-grid">${fatCross(state, city)}</div>
          <div class="stat-row"><span class="label">Food</span><span class="value">${yields.food} (${surplus >= 0 ? '+' : ''}${surplus})</span></div>
          ${
            isRuined(state, city)
              ? `<div class="stat-row"><span class="label k-bad">Resettling</span><span class="value k-bad">the old lot are still leaving &middot; ${(city.ruinedUntil ?? 0) - state.turn} more turns before anyone grows, builds, or opens up</span></div>`
              : ''
          }
          ${bar(city.food, foodToGrow(city.size))}
          <div class="stat-row"><span class="label">Trade</span><span class="value">${yields.trade}/turn <span class="muted">(${goldPerTurn}g, ${beakersPerTurn} beakers)</span></span></div>
          <div class="stat-row"><span class="label">Shields</span><span class="value">${netShields}/turn${upkeep > 0 ? ` <span class="muted">(${yields.shields} − ${upkeep} rations)</span>` : ''}</span></div>
          <div class="stat-row"><span class="label">Supports free</span><span class="value">${freeSupport(city)} units</span></div>
          ${
            goldBonus > 0
              ? `<div class="stat-row"><span class="label">Gold here</span><span class="value">+${Math.round(goldBonus * 100)}%</span></div>`
              : ''
          }
          ${
            scienceBonus > 0
              ? `<div class="stat-row"><span class="label">Research here</span><span class="value">+${Math.round(scienceBonus * 100)}%</span></div>`
              : ''
          }
          ${
            idleGuarded.length
              ? `<div class="stat-row"><span class="label k-bad">Unguarded</span><span class="value k-bad">${idleGuarded
                  .map((b) => {
                    const def = BUILDINGS[b];
                    const name = escapeHtml(def?.name ?? b);
                    // Said per building, because they want different things. A
                    // treasury wants somebody home; a Posting wants soldiers in
                    // the city or right beside it, and "a unit stands here" was
                    // wrong about both how many and where (section 101).
                    return def?.garrisonNeeded
                      ? `${name} pays nothing until ${def.garrisonNeeded} soldiers stand in or beside the city`
                      : `${name} pays nothing until a unit stands here`;
                  })
                  .join('; ')}</span></div>`
              : ''
          }
          <div class="stat-row"><span class="label">Founded</span><span class="value">Turn ${city.foundedTurn}</span></div>
        </div>
        <div class="panel-title">Garrison</div>
        <div class="panel-body garrison-row">
          ${
            garrison.length === 0
              ? '<span class="muted">Nobody is watching the gate.</span>'
              : garrison
                  .map(
                    (u) =>
                      `<button class="small garrison-unit" data-wake="${u.id}"
                               title="${escapeHtml(unitType(u.type).blurb)}">
                         <img class="unit-icon" src="${unitIconPath(u.type)}" alt="" />
                         ${escapeHtml(unitType(u.type).name)}
                         <span class="muted">${escapeHtml(POSTURE[u.order])}${
                           u.rank > 0 ? ` &middot; rank ${u.rank}` : ''
                         }</span>
                       </button>`,
                  )
                  .join(' ')
          }
        </div>
        ${palace}
        <div class="panel-title">Standing Structures</div>
        <div class="panel-body">
          ${
            city.buildings.length === 0
              ? '<span class="muted">Nothing but tents and optimism.</span>'
              : city.buildings
                  .map(
                    (b) =>
                      `<a href="#" class="chip building-chip pedia-link" data-pedia="${escapeHtml(b)}"
                          title="${escapeHtml(BUILDINGS[b]?.blurb ?? '')}">
                        <img class="building-icon" src="${buildingIconPath(b)}" alt="" />
                        ${escapeHtml(BUILDINGS[b]?.name ?? b)}
                      </a>`,
                  )
                  .join('')
          }
        </div>
        ${
          sells || routes.length > 0
            ? `<div class="panel-title">Trade Routes</div>
        <div class="panel-body">
          ${
            routes.length === 0
              ? '<span class="muted">Nothing joined yet. A road to another city that also has something to sell pays gold every turn, and the longer the road the more it pays.</span>'
              : routes
                  .map((l) => {
                    const far = otherEnd(state, l, city.id);
                    return `<div class="stat-row"><span class="label">${escapeHtml(far?.name ?? 'somewhere')}</span><span class="value">${l.gold}g/turn <span class="muted">&middot; ${l.distance} tiles</span>${
                      l.paying
                        ? ''
                        : ' <span class="k-bad">&middot; paying nothing while a gold building stands unguarded</span>'
                    }</span></div>`;
                  })
                  .join('')
          }
        </div>`
            : ''
        }
      </div>

      <div>
        <div class="panel-title">Building: ${escapeHtml(productionName(city.producing))}${eta !== null ? ` <span class="muted">(${eta} turns)</span>` : ''}</div>
        <div class="panel-body">
          ${bar(city.shields + workBanked(state, city), Math.max(1, productionCost(city.producing)))}
          ${
            rushCost(state, city) > 0
              ? `<button class="small rush" data-rush="1"${rushBlocked(state, city) ? ' disabled' : ''}>
                   Buy for ${rushCost(state, city)}g
                 </button>
                 <span class="muted">${escapeHtml(rushBlocked(state, city) ?? `you have ${state.players[city.owner].gold}g`)}</span>`
              : ''
          }
        </div>
        <div class="panel-body auto-build">
          <span class="muted">When it finishes:</span>
          ${autoBtn('ask', 'Ask me', 'Stop and wait to be told what to build next')}
          ${autoBtn('repeat', 'Auto same unit', 'Go back to making the unit it was making')}
          ${autoBtn('coin', 'Auto coin', 'Bank the shields as gold and stop asking')}
          ${autoBtn('beakers', 'Auto study', 'Put the shields into study and stop asking')}
          <button class="small${city.autoCalm ? ' armed' : ''}" data-calm="1"
                  title="Placate by itself while this city riots, then go back to work">Auto calm</button>${HELP_DOT}
        </div>
        <div class="panel-title">Units</div>
        <div class="build-list">
          ${options.units.map((u) => optionRow({ kind: 'unit', id: u.id }, u.name, u.cost, u.blurb)).join('')}
        </div>
        <div class="panel-title">Structures</div>
        <div class="build-list">
          ${
            options.buildings.length === 0
              ? '<div class="panel-body muted">Nothing new to put up.</div>'
              : options.buildings
                  .map((b) =>
                    optionRow(
                      { kind: 'building', id: b.id },
                      b.name,
                      // What this city will actually charge, which for an
                      // outpost depends on how far out it is.
                      productionCostIn(state, city, { kind: 'building', id: b.id }),
                      b.blurb,
                    ),
                  )
                  .join('')
          }
          ${optionRow({ kind: 'coin' }, 'Coin', 0, 'Turn production straight into gold.')}
          ${optionRow({ kind: 'beakers' }, 'Study', 0, 'Turn production straight into research.')}
          ${optionRow(
            { kind: 'calm' },
            'Placating',
            0,
            `Spend everything on keeping people calm. Worth ${CALM_BONUS} content citizens, and the one thing a rioting city can always get on with.`,
          )}
        </div>
      </div>
    </div>`;

  openModal({
    title: `${city.name} — size ${city.size}`,
    body,
    width: 'min(920px, 94vw)',
    onMount: (root) => {
      // Section 182: before anything else, because every handler below looks
      // the elements up again and this moves them into wrappers.
      //
      // A piece arriving at the palace unfolds the palace: the fade it is
      // about to play is the whole reason the panel scrolls there, and a
      // folded section would have swallowed it.
      foldSections(root, city.name, arriving ? ['the capital'] : []);
      // A piece just given to the capital fades in for under two seconds, and the
      // capital sits below the fold of this panel -- so without this the whole
      // arrival happened where nobody was looking. Instant, not smooth, so the
      // fade is on screen from its first frame.
      if (arriving) root.querySelector('.palace')?.scrollIntoView({ block: 'center' });
      // Waking is the way back out: these units are not on the map to click.
      //
      // Section 202: which is why every re-render below passes `onWake` on.
      // Four of the six dropped it -- buying, the three standing orders, and
      // choosing what to build -- so after the most ordinary click in the
      // panel the garrison buttons still closed the panel and woke the unit,
      // and then selected nothing. The way out was there and did nothing.
      root.querySelectorAll<HTMLButtonElement>('[data-wake]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const unit = garrison.find((u) => u.id === Number(btn.dataset.wake));
          if (!unit) return;
          unit.order = 'none';
          closeModal();
          onWake?.(unit);
        });
      });
      // Icons that sit inline -- on a structure chip or a garrison button --
      // are removed outright when the art is missing, because the text beside
      // them closes the gap tidily.
      root.querySelectorAll<HTMLImageElement>('.building-icon, .unit-icon').forEach((img) => {
        img.addEventListener('error', () => img.remove());
      });
      // Icons in the build list hold a grid column open, so a missing one is
      // hidden in place. Removing it would shunt every name on the list left.
      root.querySelectorAll<HTMLImageElement>('.build-icon').forEach((img) => {
        img.addEventListener('error', () => {
          img.style.visibility = 'hidden';
        });
      });
      root.querySelectorAll<HTMLElement>('[data-pedia]').forEach((link) => {
        link.addEventListener('click', (e) => {
          // Stop the click reaching the build button underneath it.
          e.preventDefault();
          e.stopPropagation();
          openPedia(state, state.players[city.owner], link.dataset.pedia);
        });
      });
      // The fat cross. Redrawn wholesale after a click rather than patched:
      // one pick can move several citizens, since the greedy fill runs again
      // over whatever is left.
      root.querySelectorAll<HTMLButtonElement>('[data-tile]').forEach((cell) => {
        cell.addEventListener('click', () => {
          if (!toggleChosenTile(state, city, Number(cell.dataset.tile))) return;
          onChange();
          openCityPanel(state, city, onChange, onWake);
        });
      });
      root.querySelector<HTMLButtonElement>('[data-clear-tiles]')?.addEventListener('click', () => {
        clearChosenTiles(state, city);
        onChange();
        openCityPanel(state, city, onChange, onWake);
      });
      // Terrain art is optional like everything else; a missing tile picture
      // leaves the cell showing its yields, which is the part that matters.
      root.querySelectorAll<HTMLImageElement>('.crop-cell img').forEach((img) => {
        img.addEventListener('error', () => img.remove());
      });
      root.querySelector<HTMLButtonElement>('[data-rush]')?.addEventListener('click', () => {
        if (!rushBuy(state, city)) return;
        onChange();
        openCityPanel(state, city, onChange, onWake);
      });
      root.querySelectorAll<HTMLButtonElement>('[data-auto]').forEach((btn) => {
        btn.addEventListener('click', () => {
          city.autoBuild = btn.dataset.auto as AutoBuild;
          onChange();
          openCityPanel(state, city, onChange, onWake);
        });
      });
      // Section 124: placating itself is a separate switch rather than a fourth
      // standing order, because it is about *while it riots* rather than about
      // what to do next -- a city can perfectly well be on Auto study and still
      // want to calm itself when the shouting starts.
      root.querySelector<HTMLButtonElement>('[data-calm]')?.addEventListener('click', () => {
        if (city.autoCalm) {
          delete city.autoCalm;
          // Stop placating now rather than next turn, and put back what it was
          // building: leaving a city on Calm after the switch was turned off is
          // the setting doing something nobody asked for.
          if (city.producing.kind === 'calm' && city.calmFrom) {
            city.producing = city.calmFrom;
            delete city.calmFrom;
          }
        } else {
          city.autoCalm = true;
        }
        onChange();
        openCityPanel(state, city, onChange, onWake);
      });
      root.querySelectorAll<HTMLButtonElement>('.build-option').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.kind as ProductionItem['kind'];
          const id = btn.dataset.id ?? '';
          // Switching build targets keeps accumulated shields, Civ2 style.
          city.producing = id
            ? ({ kind, id } as ProductionItem)
            : ({ kind } as ProductionItem);
          onChange();
          openCityPanel(state, city, onChange, onWake);
        });
      });
    },
  });
}
