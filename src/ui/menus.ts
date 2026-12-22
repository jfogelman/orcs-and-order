import { audio } from '../audio/audio';
import { FACTIONS, FACTION_IDS, STARTING_FACTIONS, TWINS, hasTwin } from '../model/factions';

/**
 * Section 158: what tells a twin's card from its original's in the form.
 *
 * The suffix is stripped on submit, so this is a wire format between two
 * places in this file and never reaches the game. A marker rather than a
 * second input because the row is read by `querySelectorAll` in four places
 * and one of them is the arrival-order note, which must list seats in the
 * order their cards stand.
 */
const TWIN_MARK = '#2';

/** The name on a seat's card: a twin carries its own, not its original's. */
function seatName(value: string): string {
  const twin = value.endsWith(TWIN_MARK);
  const id = value.replace(TWIN_MARK, '') as FactionId;
  return (twin ? TWINS[id]?.civName : undefined) ?? FACTIONS[id].civName;
}
import { perkName } from '../model/perks';
import type { PerkDef } from '../model/perks';
import type { DifficultyId, FactionId, GameState } from '../model/types';
import { DIFFICULTIES } from '../sim/difficulty';
import type { NewGameOptions } from '../sim/gamestate';
import {
  deleteSlot,
  downloadSave,
  listSlots,
  loadFromSlot,
  promptForSaveFile,
  SaveError,
  saveToSlot,
} from '../persist/save';
import { escapeHtml, openModal } from './dom';
import { advisorsFor } from '../model/advisors';
import { portraitPath } from './advisors';

/** Setup and save menus. */

/**
 * A face for a side, on the setup screen. Section 147.
 *
 * **Their diplomat**, which is the one of the six whose entire job is being
 * the side somebody else meets -- so it is the right face for a screen about
 * choosing who to sit down against, and it is the one that already knows how
 * to look at the reader.
 *
 * Returns nothing rather than a broken image when a faction has no portrait.
 * That used to be every Wandering Folk advisor, which is how section 147
 * found out they had none at all.
 */
function factionFace(id: FactionId): string | null {
  const diplomat = advisorsFor(id).find((a) => a.role === 'diplomacy');
  return diplomat ? portraitPath(diplomat.id) : null;
}

export function openNewGameMenu(
  current: FactionId,
  onStart: (options: NewGameOptions) => void,
): void {
  const factionCards = STARTING_FACTIONS.map((id) => {
    const f = FACTIONS[id];
    const face = factionFace(id);
    return `
      <label class="choice-card faction${id === current ? ' selected' : ''}" data-faction="${id}"
             style="--side:${f.color}">
        <input type="radio" name="faction" value="${id}" ${id === current ? 'checked' : ''} />
        ${
          face
            ? `<img class="choice-face" src="${escapeHtml(face)}" alt="" loading="lazy" />`
            : '<span class="choice-face empty"></span>'
        }
        <span class="choice-name" style="color:${f.color}">${escapeHtml(f.civName)}</span>
        <span class="choice-sub">${escapeHtml(f.leader)}</span>
        <span class="choice-blurb">${escapeHtml(f.blurb)}</span>
      </label>`;
  }).join('');

  /**
   * Who to play against. Section 139.
   *
   * Every side but the one being played, and at least one of them. The
   * **order** is what decides who is on the map at turn one and who arrives
   * later -- the first checked is there from the start and the rest turn up
   * on a staggered clock, later on an easy game and earlier on a hard one.
   * So the note under the row is not decoration: without it the difference
   * between two ticks and three is invisible until turn ninety.
   */
  //
  // Section 158: a twin is its **own card**, not a toggle on its original.
  //
  // The obvious design puts "and a second one" inside the Horde's card, and it
  // fails on the one configuration this feature exists for: a Horde player
  // asking for a rival Horde. Your own side's card is *hidden* rather than
  // unchecked, so a control living inside it disappears exactly when it is
  // most wanted. A card of its own is also the honest picture -- seven cards
  // for the seven seats that exist, which is the ceiling rather than a start.
  //
  // Twins begin **unchecked**. Every balance number in this project was
  // measured at five sides, and a feature should not quietly re-seat the
  // default game on its way in.
  const seats: Array<{ value: string; faction: FactionId; twin: boolean }> = [];
  for (const id of FACTION_IDS) {
    seats.push({ value: id, faction: id, twin: false });
    if (hasTwin(id)) seats.push({ value: `${id}${TWIN_MARK}`, faction: id, twin: true });
  }
  const opponentCards = seats
    .map(({ value, faction: id, twin }) => {
      const def = FACTIONS[id];
      const alt = twin ? TWINS[id] : undefined;
      const f = { ...def, ...alt };
      const face = factionFace(id);
      return `
      <label class="choice-card opponent${twin ? ' twin' : ''}" data-opponent="${value}" style="--side:${f.color}">
        <input type="checkbox" name="opponent" value="${value}"${twin ? '' : ' checked'} />
        ${
          face
            ? `<img class="choice-face small" src="${escapeHtml(face)}" alt="" loading="lazy" />`
            : '<span class="choice-face small empty"></span>'
        }
        <span class="choice-name" style="color:${f.color}">${escapeHtml(f.civName)}</span>
        <span class="choice-sub">${escapeHtml(f.leader)}</span>
      </label>`;
    })
    .join('');

  // Section 113: five levels, Normal picked unless the player asks otherwise.
  const difficultyCards = DIFFICULTIES.map(
    (d) => `
      <label class="choice-card${d.id === 'normal' ? ' selected' : ''}" data-difficulty="${d.id}">
        <input type="radio" name="difficulty" value="${d.id}" ${d.id === 'normal' ? 'checked' : ''} />
        <span class="choice-name">${escapeHtml(d.name)}</span>
        <span class="choice-sub">${escapeHtml(d.blurb)}</span>
      </label>`,
  ).join('');

  openModal({
    title: 'A New World',
    width: 'min(720px, 94vw)',
    body: `
      <div class="panel-body">
        <div class="field-label">Play as</div>
        <div class="choice-row">${factionCards}</div>
        <div class="faction-note" id="faction-note"></div>

        <div class="field-label" style="margin-top:12px">Against</div>
        <div class="choice-row" id="opponent-row">${opponentCards}</div>
        <p class="flavor" id="opponent-note"></p>

        <div class="field-label" style="margin-top:12px">World size</div>
        <div class="choice-row">
          <label class="choice-card" data-size="small">
            <input type="radio" name="size" value="small" />
            <span class="choice-name">Cramped</span>
            <span class="choice-sub">48 x 36 — you will meet early</span>
          </label>
          <label class="choice-card selected" data-size="normal">
            <input type="radio" name="size" value="normal" checked />
            <span class="choice-name">Normal</span>
            <span class="choice-sub">64 x 48</span>
          </label>
          <label class="choice-card" data-size="large">
            <input type="radio" name="size" value="large" />
            <span class="choice-name">Roomy</span>
            <span class="choice-sub">88 x 60 — time to build</span>
          </label>
        </div>

        <div class="field-label" style="margin-top:12px">World</div>
        <div class="choice-row">
          <label class="choice-card selected" data-world="continent">
            <input type="radio" name="world" value="continent" checked />
            <span class="choice-name">A Continent</span>
            <span class="choice-sub">One great landmass. You can walk to them.</span>
          </label>
          <label class="choice-card" data-world="archipelago">
            <input type="radio" name="world" value="archipelago" />
            <span class="choice-name">An Archipelago</span>
            <span class="choice-sub">Islands, and you each start on your own. You will need a boat.</span>
          </label>
        </div>

        <div class="field-label" style="margin-top:12px">
          Difficulty <span class="muted">(decided now, kept for the whole game)</span>
        </div>
        <div class="choice-row compact">${difficultyCards}</div>

        <div class="field-row" style="margin-top:12px">
          <label class="field">
            <span class="field-label">Seed <span class="muted">(blank for random)</span></span>
            <input type="text" id="seed-input" placeholder="e.g. 20250813" />
          </label>
          <label class="field">
            <span class="field-label">Turn limit</span>
            <input type="number" id="turns-input" value="300" min="50" max="2000" step="50" />
          </label>
        </div>
        <p class="flavor">
          At the turn limit, whoever has built the most is declared the winner, which
          nobody involved finds satisfying.
        </p>

        <label class="field-check">
          <input type="checkbox" id="barbarians-input" />
          <span>
            <strong>Raiders in the wilds</strong>
            <span class="muted">
              &mdash; a third lot, from nowhere in particular, who attack both sides and
              hold nothing. Waves get bigger as the two empires do. Decided now and kept
              for the whole game.
            </span>
          </span>
        </label>

        <label class="field-check">
          <input type="checkbox" id="upgrades-input" />
          <span>
            <strong>Unit upgrades</strong>
            <span class="muted">
              &mdash; every creature can be improved once, and then down one of two
              roads that cannot both be taken. The road is chosen for the whole empire
              and never changed. Units already built go back to a city and pay for it.
              Decided now and kept for the whole game.
            </span>
          </span>
        </label>
      </div>
      <div class="button-row" style="justify-content:flex-end">
        <button class="primary" id="btn-start">Begin</button>
      </div>`,
    onMount: (root, close) => {
      // Keep the visual selection in step with the radio buttons.
      root.querySelectorAll<HTMLElement>('.choice-card').forEach((card) => {
        card.addEventListener('click', () => {
          const group = card.dataset.faction
            ? 'faction'
            : card.dataset.difficulty
              ? 'difficulty'
              : card.dataset.world
                ? 'world'
                : 'size';
          root
            .querySelectorAll<HTMLElement>(`.choice-card[data-${group}]`)
            .forEach((c) => c.classList.remove('selected'));
          card.classList.add('selected');
        });
      });

      /**
       * Keep the opponent row honest as the player changes sides.
       *
       * Your own side is not an opponent, so its card is hidden rather than
       * merely unchecked -- an unchecked card you cannot tick reads as a bug.
       * And the last remaining tick is refused, because a game against nobody
       * is not a game and the start button would simply do nothing.
       */
      const syncOpponents = (): void => {
        const mine =
          root.querySelector<HTMLInputElement>('input[name="faction"]:checked')?.value ?? current;
        const boxes = [...root.querySelectorAll<HTMLInputElement>('input[name="opponent"]')];
        for (const box of boxes) {
          const card = box.closest<HTMLElement>('.choice-card');
          // Section 158: only the *original* seat of your side is you. The
          // twin's card stays on the row, which is what lets a Horde player
          // ask for a rival Horde at all.
          const isMe = box.value === mine;
          if (card) card.hidden = isMe;
          if (isMe) box.checked = false;
          else if (card?.dataset.touched !== 'yes' && !box.value.includes(TWIN_MARK))
            box.checked = true;
        }
        const live = boxes.filter((b) => b.value !== mine && b.checked);
        // The last one cannot be turned off.
        for (const box of boxes) box.disabled = live.length === 1 && box.checked;
        for (const box of boxes) {
          box.closest<HTMLElement>('.choice-card')?.classList.toggle('selected', box.checked);
        }
        // Section 158: the default turn limit follows the side count.
        //
        // Section 154 already measured that three quarters of games end on the
        // limit rather than on a victory, and more sides makes that worse: more
        // ground to take, and more of it defended. 50 a side keeps the value on
        // the input's own step so the number in the box is one a player could
        // have typed -- 300 at five sides, 400 at seven.
        //
        // **Only upward, from five.** A two-sided game at 300 is already
        // generous and shortening it is a change nobody asked for; this slice
        // is about the crowded game. And the box is still a text input: typing
        // in it stops this touching the value, because a default that argues
        // with the player is worse than no default.
        const turns = root.querySelector<HTMLInputElement>('#turns-input');
        if (turns && turns.dataset.touched !== 'yes') {
          turns.value = String(300 + 50 * Math.max(0, live.length + 1 - 5));
        }
        const note = root.querySelector('#opponent-note');
        if (note) {
          const names = live.map((b) => seatName(b.value));
          note.textContent =
            names.length <= 1
              ? `${names[0] ?? 'Nobody'} is on the map from the first turn.`
              : `${names[0]} is on the map from the first turn. ` +
                `${names.slice(1).join(' and ')} ` +
                // A civ name is singular -- "The Radiant Kingdom of Bram
                // arrive later" is wrong, and wrong in the one sentence that
                // explains the whole feature.
                `${names.length > 2 ? 'arrive' : 'arrives'} later, on ground nobody has ` +
                'claimed — later on an easy game, sooner on a hard one.';
        }
      };
      root.querySelectorAll<HTMLInputElement>('input[name="opponent"]').forEach((box) => {
        box.addEventListener('change', () => {
          const card = box.closest<HTMLElement>('.choice-card');
          if (card) card.dataset.touched = 'yes';
          syncOpponents();
        });
      });
      const turnsBox = root.querySelector<HTMLInputElement>('#turns-input');
      turnsBox?.addEventListener('input', () => {
        turnsBox.dataset.touched = 'yes';
      });
      root.querySelectorAll<HTMLInputElement>('input[name="faction"]').forEach((box) => {
        box.addEventListener('change', syncOpponents);
      });
      syncOpponents();

      /**
       * The short list, under the row. Section 181.
       *
       * Hovering shows that side's; moving off shows the one actually picked,
       * so the note is never blank and never lies about which side is
       * selected. The chosen side is also what it opens on, because a player
       * who has already decided should see their own list rather than an
       * empty box inviting them to go hunting for it.
       *
       * `mouseenter`, not `mouseover`: the card has children, and `mouseover`
       * refires on every one of them.
       */
      const noteBox = root.querySelector<HTMLElement>('#faction-note');
      const showPrimer = (id: FactionId, hovered: boolean) => {
        if (!noteBox) return;
        const f = FACTIONS[id];
        noteBox.innerHTML = `
          <div class="faction-note-head" style="color:${f.color}">
            ${escapeHtml(f.civName)}${hovered ? '' : ' — your pick'}
          </div>
          <ul class="faction-note-list">
            ${f.differs.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
          </ul>`;
      };
      const picked = (): FactionId =>
        (root.querySelector<HTMLInputElement>('input[name="faction"]:checked')?.value as
          | FactionId
          | undefined) ?? current;
      root.querySelectorAll<HTMLElement>('.choice-card.faction').forEach((card) => {
        const id = card.dataset.faction as FactionId | undefined;
        if (!id) return;
        card.addEventListener('mouseenter', () => showPrimer(id, id !== picked()));
        card.addEventListener('focusin', () => showPrimer(id, id !== picked()));
        card.addEventListener('mouseleave', () => showPrimer(picked(), false));
      });
      root.querySelectorAll<HTMLInputElement>('input[name="faction"]').forEach((box) => {
        box.addEventListener('change', () => showPrimer(picked(), false));
      });
      showPrimer(picked(), false);

      root.querySelector('#btn-start')?.addEventListener('click', () => {
        const faction =
          (root.querySelector<HTMLInputElement>('input[name="faction"]:checked')?.value as
            | FactionId
            | undefined) ?? current;
        const size =
          root.querySelector<HTMLInputElement>('input[name="size"]:checked')?.value ?? 'normal';
        const dims =
          size === 'small'
            ? { width: 48, height: 36 }
            : size === 'large'
              ? { width: 88, height: 60 }
              : { width: 64, height: 48 };

        const rawSeed = root.querySelector<HTMLInputElement>('#seed-input')?.value.trim() ?? '';
        const parsedSeed = rawSeed.length > 0 ? Number(rawSeed) : NaN;
        const maxTurns = Number(
          root.querySelector<HTMLInputElement>('#turns-input')?.value ?? 300,
        );

        const difficulty =
          (root.querySelector<HTMLInputElement>('input[name="difficulty"]:checked')?.value as
            | DifficultyId
            | undefined) ?? 'normal';

        const world =
          root.querySelector<HTMLInputElement>('input[name="world"]:checked')?.value === 'archipelago'
            ? ('archipelago' as const)
            : ('continent' as const);

        // Section 158: a seat value is a faction plus a marker, so the roster
        // may legitimately name one side twice. The filter here used to drop
        // the player's own faction -- a fourth hand-written copy of a rule
        // `seatable` now owns -- and keeping it would have silently discarded
        // the twin. Only the *original* seat of your own side is dropped, and
        // only because its card is hidden and cannot have been ticked anyway.
        const opponents = [
          ...root.querySelectorAll<HTMLInputElement>('input[name="opponent"]:checked'),
        ]
          .filter((b) => b.value !== faction)
          .map((b) => b.value.replace(TWIN_MARK, '') as FactionId);

        close();
        onStart({
          playerFaction: faction,
          // Empty would mean "everybody", which is not what an empty row
          // means to the person who emptied it -- but the row cannot be
          // emptied, so this is belt and braces rather than a real case.
          ...(opponents.length > 0 ? { opponents } : {}),
          difficulty,
          world,
          ...dims,
          maxTurns: Number.isFinite(maxTurns) ? maxTurns : 300,
          barbarians:
            root.querySelector<HTMLInputElement>('#barbarians-input')?.checked === true,
          upgrades:
            root.querySelector<HTMLInputElement>('#upgrades-input')?.checked === true,
          ...(Number.isFinite(parsedSeed) ? { seed: parsedSeed >>> 0 } : {}),
        });
      });
    },
  });
}

export function openAudioMenu(onChange: () => void): void {
  const pct = (v: number) => Math.round(v * 100);

  openModal({
    title: 'Sound',
    width: 'min(460px, 94vw)',
    body: `
      <div class="panel-body">
        <label class="slider-row">
          <span class="field-label" style="margin:0">Music</span>
          <input type="range" id="vol-music" min="0" max="100" value="${pct(audio.musicVolume)}" />
          <span class="slider-value" id="vol-music-out">${pct(audio.musicVolume)}%</span>
        </label>
        <label class="slider-row">
          <span class="field-label" style="margin:0">Effects</span>
          <input type="range" id="vol-sfx" min="0" max="100" value="${pct(audio.sfxVolume)}" />
          <span class="slider-value" id="vol-sfx-out">${pct(audio.sfxVolume)}%</span>
        </label>
        <div class="button-row" style="padding-left:0">
          <button id="btn-toggle-mute">${audio.muted ? 'Unmute everything' : 'Mute everything'}</button>
          <button class="small" id="btn-test-sfx">Test</button>
        </div>
        <p class="flavor">Settings are remembered in this browser. <b>M</b> mutes at any time.</p>
      </div>`,
    onMount: (root) => {
      const music = root.querySelector<HTMLInputElement>('#vol-music')!;
      const sfx = root.querySelector<HTMLInputElement>('#vol-sfx')!;
      const musicOut = root.querySelector<HTMLElement>('#vol-music-out')!;
      const sfxOut = root.querySelector<HTMLElement>('#vol-sfx-out')!;

      // `input` rather than `change`, so the music volume tracks the drag live
      // and you can find the right level by ear instead of by guessing.
      music.addEventListener('input', () => {
        const v = Number(music.value) / 100;
        audio.setMusicVolume(v);
        musicOut.textContent = `${music.value}%`;
      });
      sfx.addEventListener('input', () => {
        const v = Number(sfx.value) / 100;
        audio.setSfxVolume(v);
        sfxOut.textContent = `${sfx.value}%`;
      });
      // Preview on release, so dragging does not machine-gun the sound.
      sfx.addEventListener('change', () => audio.play('sword', 0));

      root.querySelector('#btn-test-sfx')?.addEventListener('click', () => audio.play('sword', 0));
      const muteBtn = root.querySelector<HTMLButtonElement>('#btn-toggle-mute')!;
      muteBtn.addEventListener('click', () => {
        const muted = audio.toggleMute();
        muteBtn.textContent = muted ? 'Unmute everything' : 'Mute everything';
        onChange();
      });
    },
  });
}

const SLOTS = ['1', '2', '3'];

export function openSaveMenu(
  state: GameState,
  onLoad: (loaded: GameState) => void,
  /** `ok` distinguishes 'saved' from 'that would not load'. */
  onNotice: (message: string, ok: boolean) => void,
): void {
  const existing = new Map(listSlots().map((s) => [s.slot, s]));
  const rows = SLOTS.map((slot) => {
    const info = existing.get(slot);
    return `
      <div class="slot-row">
        <span class="slot-name">Slot ${slot}</span>
        <span class="slot-info muted">${
          info
            ? escapeHtml(`${info.civ} — turn ${info.turn}`)
            : 'empty'
        }</span>
        <button class="small" data-save="${slot}">Save</button>
        <button class="small" data-load="${slot}" ${info ? '' : 'disabled'}>Load</button>
        <button class="small" data-del="${slot}" ${info ? '' : 'disabled'}>Erase</button>
      </div>`;
  }).join('');

  openModal({
    title: 'Saved Games',
    width: 'min(620px, 94vw)',
    body: `
      <div class="panel-body">
        ${rows}
        <p class="flavor" style="margin-top:10px">
          Slots live in this browser only. Use the file buttons to keep a copy
          somewhere real, or to move a game to another machine.
        </p>
      </div>
      <div class="button-row" style="justify-content:flex-end">
        <button id="btn-download">Save to File</button>
        <button id="btn-upload">Load from File</button>
      </div>`,
    onMount: (root, close) => {
      root.querySelectorAll<HTMLButtonElement>('[data-save]').forEach((b) =>
        b.addEventListener('click', () => {
          saveToSlot(state, b.dataset.save!);
          onNotice(`Game saved to slot ${b.dataset.save}.`, true);
          close();
        }),
      );
      root.querySelectorAll<HTMLButtonElement>('[data-load]').forEach((b) =>
        b.addEventListener('click', () => {
          try {
            const loaded = loadFromSlot(b.dataset.load!);
            if (loaded) {
              close();
              onLoad(loaded);
            }
          } catch (err) {
            onNotice(err instanceof SaveError ? err.message : 'That save would not load.', false);
          }
        }),
      );
      root.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) =>
        b.addEventListener('click', () => {
          deleteSlot(b.dataset.del!);
          close();
          openSaveMenu(state, onLoad, onNotice);
        }),
      );

      root.querySelector('#btn-download')?.addEventListener('click', () => {
        downloadSave(state);
        onNotice('Save file downloaded.', true);
        close();
      });
      root.querySelector('#btn-upload')?.addEventListener('click', () => {
        promptForSaveFile()
          .then((loaded) => {
            close();
            onLoad(loaded);
          })
          .catch((err: unknown) => {
            onNotice(err instanceof SaveError ? err.message : 'That file would not load.', false);
          });
      });
    },
  });
}

/**
 * The screen the game opens on.
 *
 * Loading straight into a playable map meant the first thing anybody saw was
 * somebody else's game already in progress, with the Advances panel over it
 * asking what to research -- a question about a civilisation the player had
 * not chosen and could not see. This asks the two questions that actually come
 * first instead.
 *
 * Sticky: there is nothing behind it worth dismissing to.
 */
export function openTitleMenu(onNew: () => void, onLoad: () => void): void {
  const saves = listSlots();
  openModal({
    title: 'Orcs & Order',
    width: 'min(560px, 94vw)',
    sticky: true,
    body: `
      <div class="panel-body">
        <p class="flavor">
          Two civilisations, neither of them ready. One has to be told what an
          orc is for; the other files a form about it.
        </p>
        <div class="button-row">
          <button class="small" data-act="new">New Game</button>
          <button class="small" data-act="load"${saves.length === 0 ? ' disabled' : ''}>
            Load Game${saves.length > 0 ? ` (${saves.length})` : ''}
          </button>
        </div>
        ${
          saves.length === 0
            ? '<p class="flavor">No saved games yet.</p>'
            : ''
        }
      </div>`,
    onMount: (root, close) => {
      root.querySelector<HTMLButtonElement>('[data-act="new"]')?.addEventListener('click', () => {
        close();
        onNew();
      });
      root.querySelector<HTMLButtonElement>('[data-act="load"]')?.addEventListener('click', () => {
        close();
        onLoad();
      });
    },
  });
}

/**
 * Ask what a newly promoted unit has learned.
 *
 * Sticky, because a promotion the player did not answer would sit owed
 * forever and the unit would quietly never get its perk. There is no wrong
 * choice here, so there is nothing to escape from.
 */
export function openPerkMenu(
  unitName: string,
  faction: FactionId,
  options: PerkDef[],
  onPick: (perkId: string) => void,
): void {
  const cards = options
    .map(
      (p) => `
      <button class="choice-card" data-perk="${escapeHtml(p.id)}">
        <span class="choice-name">${escapeHtml(perkName(p, faction))}</span>
        <span class="choice-blurb">${escapeHtml(p.blurb)}</span>
      </button>`,
    )
    .join('');

  openModal({
    title: `${unitName} has learned something`,
    width: 'min(720px, 94vw)',
    sticky: true,
    body: `<div class="panel-body"><div class="choice-row">${cards}</div></div>`,
    onMount: (root, close) => {
      root.querySelectorAll<HTMLButtonElement>('[data-perk]').forEach((btn) => {
        btn.addEventListener('click', () => {
          // Recorded before the menu goes, so that anything watching for the
          // close sees a unit that has already chosen.
          onPick(btn.dataset.perk ?? '');
          close();
        });
      });
    },
  });
}
