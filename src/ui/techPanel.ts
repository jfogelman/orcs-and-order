import { BUILDINGS } from '../model/buildings';
import { UPGRADE_BY_TECH, branchGivenUp, rivalBranch } from '../model/upgrades';
import { TECHS, techsForFaction, TECHS_BY_ID } from '../model/techs';
import type { TechDef } from '../model/techs';
import { UNIT_TYPES } from '../model/units';
import type { GameState, Player } from '../model/types';
import { knowsTech, researchableTechs, setResearch, techCost, techInPlay } from '../sim/research';
import { turnsToLearn } from '../sim/turn';
import { advisorSuggestions } from '../model/suggestions';
import { portraitPath } from './advisors';
import { afterModalCloses, bar, escapeHtml, openModal } from './dom';
import { openPedia } from './pedia';
import { ALT_VICTORY, endingRoadIds } from '../sim/endings';
import type { TechFlag } from '../model/techs';

/**
 * How long the current study has to run, said in words.
 *
 * Shared between the advances screen and the status bar so the two cannot
 * disagree, and phrased rather than printed: "3" alone is ambiguous about
 * whether this turn counts, and an empire whose cities are all rioting earns
 * nothing at all, which is a different answer rather than a bigger number.
 */
export function etaText(state: GameState, playerId: number): string {
  const turns = turnsToLearn(state, playerId);
  if (turns === null) return 'not at this rate';
  if (turns === 0) return 'this turn';
  return turns === 1 ? '1 turn' : `${turns} turns`;
}

/**
 * The tech tree, laid out in dependency tiers.
 *
 * Depth is computed from the prerequisite graph rather than hand-assigned, so
 * adding another rung to the counting ladder places itself.
 */
function depthOf(t: TechDef, cache = new Map<string, number>()): number {
  const seen = cache.get(t.id);
  if (seen !== undefined) return seen;
  cache.set(t.id, 0); // guards against a malformed cyclic entry
  const d =
    t.prereqs.length === 0
      ? 0
      : 1 + Math.max(...t.prereqs.map((p) => (TECHS_BY_ID[p] ? depthOf(TECHS_BY_ID[p], cache) : 0)));
  cache.set(t.id, d);
  return d;
}

/**
 * Where an advance's icon lives. Missing files are expected: the icon is
 * hidden on error, and the card reads perfectly well without one.
 */
function techIconPath(id: string): string {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith('/') ? base : `${base}/`}tech/${id}.png`;
}

/**
 * What an advance unlocks, with units linked into the Orcpedia.
 *
 * "Unlocks: Two Orcs" is only useful if you can find out what Two Orcs *is*
 * without closing the screen and hunting for one on the map.
 */
function unlockSummary(t: TechDef, player: Player): string {
  const bits: string[] = [];
  for (const u of t.units) {
    const def = UNIT_TYPES[u];
    if (def && def.faction === player.faction) {
      bits.push(
        `<a href="#" class="pedia-link" data-pedia="${escapeHtml(def.id)}">${escapeHtml(def.name)}</a>`,
      );
    }
  }
  for (const b of t.buildings) {
    const def = BUILDINGS[b];
    if (def && (def.faction === 'both' || def.faction === player.faction)) {
      bits.push(
        `<a href="#" class="pedia-link" data-pedia="${escapeHtml(def.id)}">${escapeHtml(def.name)}</a>`,
      );
    }
  }
  for (const f of t.flags) {
    // Section 155 slice 5: an upgrade advance says *which* upgrade and what it
    // does, rather than "Improves a unit you already have" thirty-six times.
    // Read off `UPGRADE_BY_TECH`, so a card cannot describe one the game does
    // not offer -- and the blurb is the same string the creature's own card
    // shows, so the two can never drift apart.
    const up = f === 'upgrade' ? UPGRADE_BY_TECH[t.id] : undefined;
    if (up) {
      const base = UNIT_TYPES[up.base];
      const who = base
        ? `<a href="#" class="pedia-link" data-pedia="${escapeHtml(base.id)}">${escapeHtml(base.name)}</a>`
        : escapeHtml(up.base);
      bits.push(`${who} &rarr; <strong>${escapeHtml(up.name)}</strong>: ${escapeHtml(up.blurb)}`);
      continue;
    }
    bits.push(escapeHtml(FLAG_LABELS[f]));
  }
  return bits.join(', ');
}

/**
 * What an advance opens the way to, for a side it gives nothing to directly.
 *
 * Three shared advances hand the Hivekin nothing at all: Wall Building, Joy
 * Making and Hammers of Glory each unlock only Horde or Kingdom buildings, and
 * `unlockSummary` correctly filters those out -- leaving a card that looked
 * blank and cost ninety beakers. They are not dead wood, though, and deleting
 * them would break the tree: Wall Building is the only road to Tower Building,
 * Joy Making to Happiness, and Hammers of Glory to the Hive's **own**
 * Warden-caste. Each is a stepping stone, so the card says so rather than
 * saying nothing.
 *
 * Immediate dependents only, and only ones that side can reach. A card is not
 * the place to explain the whole tree.
 */
function opensSummary(t: TechDef, player: Player): string {
  const next = TECHS.filter(
    (n) =>
      n.prereqs.includes(t.id) &&
      (n.faction === 'both' || n.faction === player.faction) &&
      !knowsTech(player, n.id),
  ).map((n) => n.name);
  return next.length === 0 ? '' : `opens the way to ${next.join(', ')}`;
}

/**
 * What each advance flag does, in the words a card shows.
 *
 * Every flag, and typed so: this was a partial table that fell back to the flag's
 * own name, and ten of sixteen reached the player as a bare identifier -- the
 * Tree-Hugging card read "Granary, terraform". A flag added without a line here
 * is now a compile error rather than a word nobody explained.
 */
const FLAG_LABELS: Record<TechFlag, string> = {
  upgrade: 'Improves a unit you already have',
  incite: 'Spies can set a town talking against its rulers',
  gossip: 'Spies can ask a town what it thinks of everybody',
  turning: 'Spies can buy somebody else’s soldier',
  unseen: 'An agent nobody else can see at all',
  coordination: 'Big groups stop losing a movement point',
  mapmaking: '+1 sight for every unit',
  bridges: 'Forest and swamp cost 1 movement; workers can lay roads',
  caravans: 'Wandering Folk workers can plant a Caravan',
  staying: 'Recruiting costs less, everywhere',
  'anyone-parks': 'Any unit can raise a Caravan, not only a worker',
  exorcism: 'Mystics send spirits back instead of scattering them',
  'sigil-bound': 'Scattered spirits reform more reliably',
  'the-ankh': 'Scattered spirits reform more reliably still',
  watchtower: 'Cities see one tile further',
  contentment: '+1 content citizen everywhere',
  berserk: '+25% attack, -25% defence, army-wide',
  pyromancy: 'Magic sets its target alight',
  cryomancy: 'Magic leaves its target slowed',
  clubs: 'Ogres may take a club when promoted',
  volatile: 'Sappers may learn to survive one killing blow',
  valour: 'Knights may learn to withdraw from a fight they are losing',
  swampy: 'A lone troll on a swamp may make another troll',
  bargain: 'Death Knights may take the health of their own side',
  ending: 'Leads to a way to end the game',
  'quiet-sinking': 'A Burrower that sinks leaves no sign of where it went',
  'deep-burrowing': 'A Burrower crosses three tiles underground rather than two',
  'ambush-burrowing': 'A Burrower that comes up beside somebody strikes harder for it',
  folly: 'Unlocks a folly of its own',
  terraform: 'Workers can irrigate, mine and clear the land',
  channels: 'Workers can irrigate away from water',
};

export function openTechPanel(state: GameState, player: Player, onChange: () => void): void {
  const cache = new Map<string, number>();
  // Section 155: **only the advances that are in this game.** This drew the
  // whole of `techsForFaction` and nothing filtered it, so a switched-off
  // subsystem's advances were rendered as ordinary locked cards -- true of
  // section 110's endings and section 111's follies since they were written,
  // and suddenly loud when section 155 added thirty-six more to a lever that
  // is off by default. A card for an advance that can never be researched,
  // with no explanation, is the same failure as the given-up branch below.
  const all = techsForFaction(player.faction).filter(techInPlay);
  const available = new Set(researchableTechs(player).map((t) => t.id));
  // Section 233: this side's own ending road, as a position in it.
  //
  // The screen marked the destination and none of the way there. The ending
  // advance carried `Leads to a way to end the game` from `FLAG_LABELS` and
  // every stop before it said only `opens the way to <the next one>`, one hop
  // at a time -- so finding out what a side was aiming at meant chaining six
  // cards by hand for the Horde and eleven for the Kingdom, across a tree of
  // thirty-odd. Section 232 gave the machine a guarantee that its own road
  // surfaces by list position 20; this is the half of that the player can see.
  //
  // `endingRoadIds` drops the free advance a side begins with, so the
  // positions below count the stops that are actually paid for, and they are
  // the same positions `docs/TECH_TREE.md` and the book's road table print.
  const road = ALT_VICTORY.enabled ? endingRoadIds(player.faction) : [];
  const roadAt = new Map(road.map((id, i) => [id, i]));
  const roadLeft = road.filter((id) => !knowsTech(player, id)).length;
  const roadGoal = road.length > 0 ? TECHS_BY_ID[road[road.length - 1]]?.name : undefined;
  const maxDepth = Math.max(...all.map((t) => depthOf(t, cache)));

  const columns: string[] = [];
  for (let d = 0; d <= maxDepth; d++) {
    const tier = all.filter((t) => depthOf(t, cache) === d);
    if (tier.length === 0) continue;
    const cards = tier
      .map((t) => {
        const known = knowsTech(player, t.id);
        const canResearch = available.has(t.id);
        const active = player.researching === t.id;
        const onRoad = roadAt.get(t.id);
        const cls =
          (known ? 'known' : active ? 'active' : canResearch ? 'open' : 'locked') +
          (onRoad === undefined ? '' : ' road');
        const unlocks = unlockSummary(t, player);
        // A card that unlocks nothing for *this* side says what it is for
        // instead of sitting there blank. See `opensSummary`.
        const opens = unlocks ? '' : opensSummary(t, player);
        const missing = t.prereqs
          .filter((p) => !knowsTech(player, p))
          .map((p) => TECHS_BY_ID[p]?.name ?? p);
        // Section 155: a branch given up has every prerequisite met and will
        // never be researchable again, so it drew a locked card with no "needs"
        // line and no explanation at all -- a player would keep coming back to
        // it. Say which road was taken instead, and name the thing they have.
        const rival = branchGivenUp(player.techs, t.id)
          ? rivalBranch(UPGRADE_BY_TECH[t.id])
          : null;
        return `
          <div class="tech-card ${cls}" data-id="${escapeHtml(t.id)}" ${canResearch ? '' : 'data-locked="1"'}>
            <div class="tech-head">
              <img class="tech-icon" src="${techIconPath(t.id)}" alt="" />
              <div class="tech-name">${escapeHtml(t.name)}</div>
            </div>
            <div class="tech-cost">${known ? 'known' : `${techCost(player, t)} beakers`}</div>
            ${unlocks ? `<div class="tech-unlocks">${unlocks}</div>` : ''}
            ${opens ? `<div class="tech-opens">${escapeHtml(opens)}</div>` : ''}
            ${
              onRoad === undefined || roadGoal === undefined
                ? ''
                : `<div class="tech-road">${
                    onRoad === road.length - 1
                      ? // The last stop says what is left rather than where it
                        // sits, because where it sits is the whole point of it.
                        known
                        ? 'The end of your road &mdash; the last work is yours to begin'
                        : `The end of your road &mdash; ${
                            roadLeft === 1
                              ? 'the only one still to learn'
                              : `${roadLeft} of ${road.length} still to learn`
                          }`
                      : `On the road to <em>${escapeHtml(roadGoal)}</em> &mdash; stop ${
                          onRoad + 1
                        } of ${road.length}`
                  }</div>`
            }
            ${
              rival
                ? `<div class="tech-needs">not any more &mdash; this empire took ${escapeHtml(
                    rival.name,
                  )}, and that cannot be undone</div>`
                : missing.length > 0 && !known
                  ? `<div class="tech-needs">needs ${escapeHtml(missing.join(', '))}</div>`
                  : ''
            }
            <div class="tech-flavor">${escapeHtml(t.flavor)}</div>
          </div>`;
      })
      .join('');
    columns.push(`<div class="tech-col"><div class="tech-tier">Tier ${d + 1}</div>${cards}</div>`);
  }

  const current = player.researching ? TECHS_BY_ID[player.researching] : null;
  const open = researchableTechs(player);
  // Nothing to pick is a different thing from declining to pick, and only the
  // second is worth refusing to close over.
  const mustChoose = !current && open.length > 0;

  // Six people who each want one thing, arguing for their own department. The
  // list is worth more than any one line in it: they disagree, visibly.
  const suggestions = advisorSuggestions(player.faction, open, (t) => techCost(player, t));
  const invested = suggestions.filter((s) => s.stake);
  const shrugging = suggestions.filter((s) => !s.stake);
  // `face` is null for the collapsed row, which is several people and so has
  // nobody's face. The slot is still drawn, so the names stay in one column.
  const row = (who: string, why: string, id: string, face: string | null) => `
      <button class="advice-row" data-id="${escapeHtml(id)}"
              title="Start researching ${escapeHtml(TECHS_BY_ID[id]?.name ?? id)}">
        ${
          face
            ? `<img class="advice-face" src="${portraitPath(face)}" alt="" />`
            : '<span class="advice-face empty"></span>'
        }
        <span class="advice-who">${escapeHtml(who)}</span>
        <span class="advice-why">${escapeHtml(why)}</span>
      </button>`;
  const council = [
    ...invested.map((s) => row(s.advisor.name, s.why, s.tech.id, s.advisor.id)),
    // Everybody with nothing at stake wants the quickest thing, which is the
    // same advance for all of them. Six identical rows would be a worse screen
    // and no more true than one line saying so.
    ...(shrugging.length > 0
      ? [
          row(
            shrugging.length === suggestions.length ? 'The council' : 'The rest of them',
            `Have no view, and would take ${shrugging[0].tech.name} to be rid of the question.`,
            shrugging[0].tech.id,
            null,
          ),
        ]
      : []),
  ].join('');

  const body = `
    <div class="panel-body">
      ${
        current
          ? `<div class="stat-row"><span class="label">Currently researching</span><span class="value">${escapeHtml(current.name)} — ${player.beakers} / ${techCost(player, current)}</span></div>
             <div class="stat-row"><span class="label">Turns left</span><span class="value">${etaText(state, player.id)}</span></div>
             ${bar(player.beakers, techCost(player, current))}`
          : mustChoose
            ? '<span class="k-bad">Nothing is being studied. Beakers are piling up in a shed. Pick something.</span>'
            : '<span class="muted">Nothing left to research.</span>'
      }
      <p class="flavor">
        Click any advance you have the prerequisites for. Switching keeps the work
        you have already done &mdash; but changing to something you have
        <em>already paid for</em> spends the surplus.
      </p>
      ${
        council
          ? `<div class="panel-title">What the council would do</div>
             <div class="advice-list">${council}</div>`
          : ''
      }
    </div>
    <div class="tech-tree">${columns.join('')}</div>`;

  openModal({
    title: `Advances of ${player.name}`,
    body,
    width: 'min(1400px, 97vw)',
    // Beakers bank whether or not anything is being studied, so declining to
    // choose is choosing to leave them in a shed. There is no reason to allow
    // it and nothing in the interface ever said what it cost. Section 75.
    sticky: mustChoose,
    onMount: (root, close) => {
      // No icon yet for this advance is the normal case, not an error.
      root.querySelectorAll<HTMLImageElement>('.tech-icon').forEach((img) => {
        img.addEventListener('error', () => img.remove());
      });
      // Unit links open the Orcpedia rather than picking the advance.
      root.querySelectorAll<HTMLElement>('[data-pedia]').forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openPedia(state, player, link.dataset.pedia);
          // Looking something up should not cost you your place. `openModal`
          // has no stack, and one is more than this problem deserves: the
          // Orcpedia is opened from four places and only this one wants to
          // come back. Registered after the replacement, which leaves the
          // queue alone, so this fires when the Orcpedia itself closes.
          afterModalCloses(() => openTechPanel(state, player, onChange));
        });
      });
      // Art arrives a file at a time; a missing face leaves the name and the
      // line, which is the whole row's content anyway.
      root.querySelectorAll<HTMLImageElement>('.advice-face').forEach((img) => {
        img.addEventListener('error', () => img.classList.add('empty'));
      });
      root.querySelectorAll<HTMLButtonElement>('.advice-row').forEach((row) => {
        row.addEventListener('click', () => {
          const id = row.dataset.id;
          if (!id) return;
          setResearch(state, player, id);
          onChange();
          close();
        });
      });
      root.querySelectorAll<HTMLElement>('.tech-card').forEach((card) => {
        if (card.dataset.locked) return;
        card.addEventListener('click', () => {
          const id = card.dataset.id;
          if (!id) return;
          setResearch(state, player, id);
          onChange();
          close();
        });
      });
    },
  });
}
