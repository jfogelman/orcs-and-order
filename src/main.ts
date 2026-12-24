import { flagsOf } from './sim/rules';
import './style.css';

import { runAiTurn } from './ai/ai';
import { POSTS, canBuildPost, startPost } from './sim/posts';
import { CARAVANS, canBuildCaravan, startCaravan } from './sim/caravans';
import {
  canRecruit,
  poachingSeen,
  recruitFailOdds,
  recruitPrice,
  recruitTargets,
  recruitUnit,
  recruitsAs,
} from './sim/recruiting';
import {
  canBuildRoad,
  canLayRoads,
  canPillage,
  formatMoves,
  pillage,
  roadTurns,
  startRoad,
} from './sim/roads';
import { estimateRoadTurns, roadRouteTo, startRoadTo } from './sim/movement';
import {
  burrow,
  burrowBlocked,
  burrowTargets,
  burrows,
  isSunk,
  sink,
  sinkBlocked,
  surface,
} from './sim/burrow';
import { audio } from './audio/audio';
import type { SfxId } from './audio/audio';
import { distance, idx } from './engine/grid';
import { FACTIONS, talks as canTalk } from './model/factions';
import { TERRAIN, specialAt } from './model/terrain';
import { TECHS_BY_ID } from './model/techs';
import { unitType, maxHp } from './model/units';
import type { City, GameState, Player, Unit, VictoryKind } from './model/types';
import { owedPerks, perkChoices, perkName, PERK_BY_ID } from './model/perks';
import { Camera } from './render/camera';
import { EffectLayer } from './render/effects';
import type { EffectId } from './render/effects';
import { EMPTY_OVERLAY, MapRenderer } from './render/mapRenderer';
import type { MapOverlay, RoutePreview } from './render/mapRenderer';
import { Minimap } from './render/minimap';
import { canFoundCity, foundCity, inSupply, needsOrders, productionName } from './sim/city';
import type { NewGameOptions } from './sim/gamestate';
import { cityAt, createGame, log, playerCities, playerUnits, unitAt } from './sim/gamestate';
import {
  attackTargets,
  estimateTurns,
  moveToward,
  reachableTiles,
  routeTo,
  stepsThisTurn,
  tryStep,
} from './sim/movement';
import { researchableTechs, techCost } from './sim/research';
import { buyUpgrade, upgradeBlocked, upgradeFee, upgradeOffered } from './sim/upgrading';
import { seatsOn } from './sim/upgradeEffects';
import {
  beginPlayerTurn,
  continuePlaying,
  endPlayerTurn,
  awaitingDecision,
  idleUnits,
  isOver,
  scoreBreakdown,
} from './sim/turn';
import { openCityPanel } from './ui/cityPanel';
import {
  disband,
  disbandRefund,
  refundWouldStick,
  resupply,
  resupplyBlocked,
} from './sim/combat';
import { attackOdds } from './ai/ai';
import { openAdvisors, openCrisisCall, situationOf } from './ui/advisors';
import { openPrideOffer } from './ui/pride';
import { openNotice } from './ui/notice';
import { RUINS, expectedGuard, isWarden, ruinState } from './sim/ruins';
import { endingTurnsLeft, portalOpen } from './sim/endings';
import { installOverflowTips } from './ui/overflowTips';
import { installTopbarMore } from './ui/topbarMore';
import { JOBS, JOB_VERB, TERRAFORM, canImprove, jobName, jobTurns, startImprove } from './sim/terraform';
import { canIrrigateTo, startIrrigateTo } from './sim/autowork';
import { canExplore, startExplore } from './sim/explore';
import { canBoard, landingTiles, roomAboard, unload, unloadAll } from './sim/ships';
import { BROKEN, PEACE, atPeace, peaceLeft } from './sim/diplomacy';
import { openPeaceBroken, openPeaceOffer, openTalks } from './ui/talks';
import {
  openCaught,
  openOffer,
  openDouble,
  openGossip,
  openIncite,
  openOfferResult,
  openDoubleResult,
  openQuiet,
  openReading,
  openSabotage,
  openSearch,
  openTownOffer,
  openTownResult,
} from './ui/spying';
import { canRead, canSearch, readCity, riskBand, searchFrom } from './sim/spying';
import { goesUnseen } from './sim/unseen';
import { canSabotage, sabotage, sabotageBand, sabotagePhase } from './sim/sabotage';
import { askingPrice, canTurn, turnUnit } from './sim/turning';
import { askingPrice as doublePrice, canDouble, makeDouble } from './sim/double';
import { askAround, canAsk } from './sim/gossip';
import { canIncite, incite } from './sim/incite';
import { buyTown, canBuyTown, townPrice } from './sim/bribery';
import { appearsTo, couldWear, wearDisguise } from './sim/disguise';
import { openFirstContact } from './ui/contact';
import { metSides } from './sim/contact';
import type { Job } from './sim/terraform';

/** The key each of section 112's jobs answers to, with Shift, on a worker. */
const JOB_KEY: Record<Job, string> = { irrigate: 'I', mine: 'M', clear: 'C' };
import { capitalOf } from './sim/city';
import { prideDue } from './sim/turn';
import { openHordeReport } from './ui/hordeReport';
import {
  afterModalCloses,
  closeModal,
  confirmAction,
  el,
  escapeHtml,
  isModalOpen,
  openModal, HELP_DOT, } from './ui/dom';
import { ABILITIES, abilitiesOf, abilityReady, abilityTargets, useAbility } from './sim/abilities';
import type { AbilityId } from './sim/abilities';
import { controlsMarkup } from './ui/controls';
import { chooseFocus } from './ui/watch';
import { newCrises } from './model/advisors';
import { COWED, STATUS_RULES, hasStatus, statusesOf } from './sim/status';
import { openAudioMenu, openNewGameMenu, openPerkMenu, openSaveMenu, openTitleMenu } from './ui/menus';
import { openPedia } from './ui/pedia';
import { canReplay, openReplay } from './ui/replay';
import { etaText, openTechPanel } from './ui/techPanel';

/** Turns the battle theme keeps playing after the last enemy is lost from sight. */
const BATTLE_LINGER_TURNS = 2;

/** Any of these count as the user gesture browsers require before playback. */
const AUDIO_UNLOCK_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'keydown'] as const;

/**
 * Section 182: how far two fingers must spread to be worth one zoom level.
 *
 * 1.25 rather than something smaller because the camera's levels are coarse:
 * a step is a visible jump, and a pinch that fires one every few pixels feels
 * like the map is fighting back.
 */
const PINCH_STEP = 1.25;

/**
 * The list of every control, printed from the tables the game itself reads.
 *
 * There were two lists of shortcuts once. The buttons in the unit panel print
 * their own key -- `Fortify (F)`, and the ability buttons read theirs straight
 * out of `ABILITIES` -- while the handler had its own hand-written switch. They
 * drifted: Reload, Split and Drain each advertised a key that did nothing,
 * because only `ranged` and `heal` were ever wired.
 *
 * So there is one table, in `ui/controls`, and both this panel and the
 * Orcpedia's own tab print from it. There was no way at all to learn most of
 * these otherwise: the unit panel shows the five or six on its own buttons, and
 * the mouse was written down nowhere.
 */
function openShortcuts(): void {
  openModal({
    title: 'Controls',
    body: `<div class="panel-body">${controlsMarkup()}</div>`,
  });
}

const PAN_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

class App {
  private canvas = el<HTMLCanvasElement>('map');
  private minimapCanvas = el<HTMLCanvasElement>('minimap');
  private state: GameState;
  private camera: Camera;
  private renderer: MapRenderer;
  private minimap: Minimap;
  private effects = new EffectLayer();
  /**
   * The ability the selected unit has armed, if any. While this is set the map
   * is in target-select mode: the next click picks a *target* rather than a
   * destination, and nothing but a legal target does anything.
   */
  private armed: AbilityId | null = null;
  private overlay: MapOverlay = { ...EMPTY_OVERLAY };

  /** The person at the keyboard. */
  private readonly viewerId = 0;
  private lastFrame = performance.now();
  private held = new Set<string>();
  private dragging = false;
  /**
   * The camera owes the new turn a look back. Section 123.
   *
   * `playLogCues` deliberately turns the view to the thing worth watching --
   * the fight, the raiders, the agent caught -- and for a long time nothing
   * ever turned it back, so a turn that had anything happen in it handed you a
   * unit somewhere off the edge of the screen and left the view on the event.
   * Reported from a played game: end the turn, and the next unit is not on it.
   *
   * It cannot simply be re-centred straight away, because the whole point of
   * the cue camera is that the animations play where you can see them. So the
   * look is owed, and paid once the animator is finished.
   */
  private owedLook = false;
  /**
   * The earliest the owed look may be paid back, as a timestamp.
   *
   * **Section 149, reported from a played game**: a Goblin attacked a Wanderer
   * that was part-way through raising a Caravan, and the view never moved.
   *
   * It did move. `playLogCues` turned the camera to the fight exactly as it
   * should -- and `owedLook` handed it straight back on the very next frame,
   * because the pay-back waits on `animator.busy` and **a defence that holds
   * spawns no animation at all**. There was nothing playing, so "once it has
   * finished playing" was true immediately. The camera arrived and left inside
   * one frame.
   *
   * So the animation is a floor on the dwell rather than the whole of it. If
   * the cue camera moved, the view stays on what it moved to for at least
   * `LOOK_DWELL`, whether or not anything is being drawn there.
   */
  private lookHeldUntil = 0;
  private dragMoved = 0;
  private lastPointer: { x: number; y: number } | null = null;
  /**
   * Section 182: every finger currently on the map, by `pointerId`.
   *
   * Pointer events already unify mouse and touch, so the pan and tap code
   * below needed nothing for one finger. Two is a different gesture, and the
   * only way to know a second one has arrived is to count them.
   */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  /** Finger spread the current pinch is measured from, or null if not pinching. */
  private pinchFrom: number | null = null;
  /**
   * Section 182: the tile a tap has offered to order into, and who would go.
   *
   * Set only where a tap means **select** rather than **act** -- see
   * `onLeftClick`. Null the rest of the time, which is almost always.
   */
  private tapAgain: { x: number; y: number; unitId: number } | null = null;
  /**
   * Section 182: whether the selection sheet is showing everything.
   *
   * A preference rather than a per-selection state, because a player
   * comparing two units should not have to ask twice. Not saved to disk: it
   * is a reading of this screen on this visit, not a setting.
   */
  private sheetExpanded = false;
  /** Turn on which the battle theme may give way to the world theme again. */
  private calmAgainOnTurn = -1;
  /** How much of the log has already been turned into noise. */
  /**
   * True once End Turn has been pressed with units still waiting, so the very
   * next press ends the turn regardless.
   *
   * **Only the very next press.** It used to stay armed for the rest of the
   * turn, which meant a warning given at one moment silently authorised an end
   * of turn several actions later -- reported from a played game: warned, then
   * a fortified unit was walked out of a city, then one press ended the turn
   * with a freshly built unit still standing about with its moves unspent.
   * Anything the player does in between takes the arming off again, through
   * `disarmEndTurn`.
   */
  private endTurnArmed = false;
  /** Answered "yes" to one ruin risk, good for the next `actOn` only. */
  private ruinRiskConfirmed = false;
  /** Where the city cycle got to, so the next press carries on from it. */
  private lastCityLooked: number | null = null;
  /** Cities already asked what to build this turn, so none is asked twice. */
  private readonly askedCities = new Set<number>();
  /** Whether research has been offered this turn. */
  private askedResearch = false;
  private soundedLogEntries = 0;

  constructor() {
    this.state = createGame({ playerFaction: 'orc' });
    beginPlayerTurn(this.state, this.viewerId);
    this.camera = new Camera(this.state.width, this.state.height);
    this.renderer = new MapRenderer(this.canvas);
    this.minimap = new Minimap(this.minimapCanvas);

    this.resize();
    this.centerOnHome();
    this.bindEvents();
    this.selectNextIdle();
    this.refreshHud();
    // The map behind this is a real game, generated so there is something to
    // look at rather than a blank canvas -- but it is nobody's game until a
    // choice is made here, and New Game replaces it wholesale.
    this.openTitle();
    requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------- lifecycle

  private centerOnHome(): void {
    const own = playerUnits(this.state, this.viewerId);
    if (own.length > 0) this.camera.centerOnTile(own[0].x, own[0].y);
  }

  /**
   * Put the view where the new turn is, which is not always where the last one
   * left it.
   *
   * `selectNextIdle` already carries the camera to whatever it puts in your
   * hand, so the ordinary turn looks after itself. The gap is the turn that
   * hands you *nothing* -- every unit fortified, or every unit still marching
   * -- and the view then stayed wherever you had last dragged it. Scroll across
   * the map to look at somebody else's border, end the turn, and the new one
   * opens on their border.
   *
   * So: whatever is in hand, else the seat of government, else anything of ours
   * at all. The point is that a turn begins somewhere deliberate.
   */
  /**
   * Whether the borrowed look may be handed back yet. Section 149.
   *
   * **A method rather than a condition inline in the frame loop**, because a
   * test cannot reach the frame loop -- and the first test written for this
   * re-implemented the condition beside it, which meant deleting the fix from
   * the game did not fail it. A test that passes against its own copy of the
   * rule is not a test.
   */
  private lookIsDue(): boolean {
    if (!this.owedLook) return false;
    // Something is still playing where the camera was sent.
    if (this.renderer.animator.busy) return false;
    // Or nothing is, and it has not been there long enough to be seen. An
    // animation is the floor on the dwell, not the whole of it: a defence
    // that holds draws nothing at all, and used to be handed back before a
    // single frame of it had been looked at.
    if (performance.now() < this.lookHeldUntil) return false;
    // The end-of-turn questions are asked over the piece of map they concern.
    return !isModalOpen();
  }

  private lookAtTheNewTurn(): void {
    const held = this.selected;
    if (held && this.state.units.includes(held)) {
      this.camera.centerOnTile(held.x, held.y);
      return;
    }
    const seat = capitalOf(this.state, this.viewerId);
    if (seat) {
      this.camera.centerOnTile(seat.x, seat.y);
      return;
    }
    this.centerOnHome();
  }

  private startGame(options: NewGameOptions): void {
    closeModal();
    this.adopt(createGame(options));
    beginPlayerTurn(this.state, this.viewerId);
    this.selectNextIdle();
    this.refreshHud();
    this.promptResearchIfIdle();
  }

  /** Swap in a different game state — new game, or one loaded from a save. */
  private adopt(state: GameState): void {
    this.state = state;
    // A new or loaded game is not half way through somebody else's turn.
    this.endTurnArmed = false;
    // Section 182: nor half way through a tap. An offer to send unit 11 into
    // the town on tile (2, 4) means nothing in a game where unit 11 is
    // somebody else, and the id would be looked up in the new state and found.
    this.tapAgain = null;
    // Nor does it replay a peace broken before it was loaded -- nor the
    // follies, nor anything critical, which is the same rule three times: news
    // from before you sat down is not news. (The follies had this bug the
    // other way round, holding an index from the *previous* game that was
    // longer than the new log, so the first few notices of a new game were
    // silently dropped.)
    this.peaceNewsSeen = state.log.length;
    this.follyNewsSeen = state.log.length;
    this.criticalSeen = state.log.length;
    // The same rule, and it was missing from the one that makes noise. Loading
    // a save whose log is longer than this counter would have drained every
    // entry between the two at once -- hundreds of sounds on one frame, and an
    // explosion over every tile something once died on.
    this.soundedLogEntries = state.log.length;
    // And the same rule for the introductions: a save is loaded with everybody
    // in it already introduced, because they were -- the record says the
    // meeting happened and the player was there when it did. Seeded from the
    // record rather than from the log, which is what makes it survive a log
    // that has rolled past four hundred entries.
    this.metShown = new Set(metSides(state, this.viewerId));
    this.raidersAtTheGate.clear();
    // A new or loaded game starts from a clean slate musically.
    this.calmAgainOnTurn = -1;
    this.camera.setMapSize(state.width, state.height);
    this.overlay = {
      ...EMPTY_OVERLAY,
      showGrid: this.overlay.showGrid,
      showBorders: this.overlay.showBorders,
    };
    this.centerOnHome();
    this.refreshHud();
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.camera.setViewport(w, h);
  }

  // ------------------------------------------------------------- selection

  private get selected(): Unit | undefined {
    return this.state.units.find((u) => u.id === this.overlay.selectedUnitId);
  }

  /**
   * Take the arming off End Turn, because the player has just done something
   * else. Called from everywhere an action begins.
   */
  private disarmEndTurn(): void {
    if (!this.endTurnArmed) return;
    this.endTurnArmed = false;
    this.refreshEndTurn();
  }

  private select(unit: Unit | null): void {
    // Selecting anything at all abandons an armed ability; keeping it armed
    // across a change of unit is how you fire the wrong thing at the wrong
    // target.
    this.disarm(false);
    this.roadArmed = false;
    this.landingArmed = null;
    if (unit && this.overlay.selectedUnitId !== unit.id) audio.play('select');
    this.overlay.selectedUnitId = unit?.id ?? null;
    this.refreshOverlays();
    this.refreshSidebar();
  }

  private refreshOverlays(): void {
    // Target-select mode owns the overlay while it is armed.
    if (this.armed !== null) {
      const unit = this.selected;
      const tiles = unit
        ? abilityTargets(this.state, unit, this.armed).map((t) => idx(t.x, t.y, this.state.width))
        : [];
      this.overlay.targets = new Set(tiles);
      if (tiles.length === 0) this.disarm(false);
    } else if (this.landingArmed !== null && this.selected) {
      // Where a passenger can step ashore, lit the way an ability's targets are.
      this.overlay.targets = new Set(
        landingTiles(this.state, this.selected).map(([x, y]) => idx(x, y, this.state.width)),
      );
    } else {
      this.overlay.targets = null;
    }
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) {
      this.overlay.reachable = null;
      this.overlay.attacks = null;
      this.overlay.path = null;
      this.overlay.gotoPath = null;
      return;
    }
    this.overlay.reachable = new Set(reachableTiles(this.state, unit).keys());
    this.overlay.attacks = attackTargets(this.state, unit);
    // A standing order is invisible otherwise, and looks like it was forgotten.
    this.overlay.gotoPath = unit.goto
      ? this.previewTo(unit, unit.goto.x, unit.goto.y)
      : unit.roadTo
        ? this.previewTo(unit, unit.roadTo.x, unit.roadTo.y, true)
        : null;
    this.updatePathPreview();
  }

  private updatePathPreview(): void {
    const unit = this.selected;
    const hover = this.overlay.hover;
    if (!unit || !hover || unit.owner !== this.viewerId) {
      this.overlay.path = null;
      return;
    }
    if (hover.x === unit.x && hover.y === unit.y) {
      this.overlay.path = null;
      return;
    }
    // Hovering the end of a worker's own road-to previews the road, not a march
    // to the same tile: the cursor is still sitting there the moment the order is
    // given, and a "4" beside a sixteen-turn road reads as the road's estimate.
    const ownRoadEnd = unit.roadTo !== undefined && hover.x === unit.roadTo.x && hover.y === unit.roadTo.y;
    this.overlay.path = this.previewTo(unit, hover.x, hover.y, this.roadArmed || ownRoadEnd);
  }

  /** A route, split at the point this turn's movement runs out. */
  private previewTo(unit: Unit, x: number, y: number, road = false): RoutePreview | null {
    // A road-to follows its own route and takes as long as the digging does. The
    // march estimate here first said "4" for a road that took eight turns to lay.
    const tiles = road ? roadRouteTo(this.state, unit, x, y) : routeTo(this.state, unit, x, y);
    if (!tiles || tiles.length < 2) return null;
    return {
      tiles,
      // A road-to digs before it walks, so none of the route is covered this turn.
      thisTurn: road ? 1 : stepsThisTurn(this.state, unit, tiles),
      turns: road ? estimateRoadTurns(this.state, unit, tiles) : estimateTurns(this.state, unit, tiles),
    };
  }

  /** Jump to the next unit that still has something to do. */
  /**
   * Say why the turn did not end, on the button that did not end it.
   *
   * The count matters more than the wording: "3 still waiting" tells you
   * whether one more press is reasonable, where a bare warning does not.
   */
  private flashEndTurn(): void {
    this.endTurnArmed = true;
    this.refreshEndTurn();
    audio.play('blocked', 0);
  }

  /**
   * Put the count on the button, or take it off again.
   *
   * Derived on every refresh rather than latched when the press happened. The
   * first version wrote the label once and only cleared it when the turn ended,
   * so it went on insisting two units were waiting long after both had been
   * dealt with -- and a count that does not count is worse than no count.
   *
   * Dropping to zero also disarms it, so the next turn starts from a plain
   * button rather than one that is already primed to skip the check.
   */
  private refreshEndTurn(): void {
    const btn = el<HTMLButtonElement>('btn-endturn');
    const waiting = idleUnits(this.state, this.viewerId).length;
    if (this.endTurnArmed && waiting > 0) {
      btn.classList.add('armed');
      btn.textContent = `${waiting} waiting — End anyway`;
      return;
    }
    this.endTurnArmed = false;
    btn.classList.remove('armed');
    btn.textContent = 'End Turn';
  }

  /**
   * Draw a fresh axe from a neighbouring city.
   *
   * Says why when it cannot, rather than doing nothing: a button that has
   * quietly declined is indistinguishable from one that is broken.
   */
  /**
   * Call off a standing march.
   *
   * A unit could be sent somewhere and then never told to stop: the order
   * resumed every turn and the only way out was to walk it somewhere by hand,
   * which the standing order would then override again the following turn.
   *
   * Leaves the unit where it is with its remaining movement intact, so calling
   * off a march and doing something else with it is one decision rather than a
   * wasted turn.
   */
  private orderHalt(): void {
    const unit = this.selected;
    if (!unit?.goto && !unit?.roadTo && !unit?.irrigateTo && !unit?.exploring) return;
    unit.goto = null;
    // Section 112's ditches and section 15's explorer stop the same way a march does.
    delete unit.irrigateTo;
    delete unit.exploring;
    // A road-to stops where it is. Every stretch already dug stays dug, and the
    // tile being dug right now is finished -- that is a road order of its own,
    // the same one R gives. Walking the worker off is how to abandon that too.
    delete unit.roadTo;
    this.overlay.gotoPath = null;
    this.refreshSidebar();
  }

  private orderResupply(): void {
    const unit = this.selected;
    if (!unit) return;
    const blocked = resupplyBlocked(this.state, unit);
    if (blocked) {
      this.flash(blocked);
      return;
    }
    resupply(this.state, unit);
    audio.play('built', 0);
    this.refreshSidebar();
    this.playLogCues();
  }

  /**
   * Take the selected unit back to the works. Section 155.
   *
   * Same shape as `orderResupply`, down to the flash when it cannot: the
   * blocked message is the whole explanation, so there is nothing for this to
   * add beyond showing it.
   */
  private orderUpgrade(): void {
    const unit = this.selected;
    if (!unit) return;
    const blocked = upgradeBlocked(this.state, unit);
    if (blocked) {
      this.flash(blocked);
      return;
    }
    buyUpgrade(this.state, unit);
    audio.play('built', 0);
    this.refreshSidebar();
    this.playLogCues();
  }

  /**
   * Step through your own cities in a fixed order.
   *
   * Sorted by id, which is founding order, so the list does not reshuffle
   * underneath somebody halfway along it. Sorting by anything the game changes
   * -- size, say -- would mean pressing the same key twice could land you back
   * where you started.
   */
  private cycleCity(step: number): void {
    const cities = playerCities(this.state, this.viewerId).sort((a, b) => a.id - b.id);
    if (cities.length === 0) return;
    const at =
      this.lastCityLooked === null
        ? -1
        : cities.findIndex((c) => c.id === this.lastCityLooked);
    const n = cities.length;
    const next = cities[(((at + step) % n) + n) % n];
    this.lastCityLooked = next.id;
    this.select(null);
    this.camera.centerOnTile(next.x, next.y);
  }

  /**
   * Move focus to the next unit still waiting for orders.
   *
   * **Holding on to the last one is deliberate.** A unit that has just spent
   * its final movement point is not idle any more -- `idleUnits` asks for
   * `moves > 0` -- so this used to clear the selection outright, and with it
   * the Fortify button. Walk a freshly built unit into the city you have just
   * walked the garrison out of and there was no way to tell it to hold the
   * place: the panel was empty and End Turn sat there as though the turn were
   * done. Reported from a real game.
   *
   * Nothing is idle means nothing left to *move*, which is not the same as
   * nothing left to *decide*. Fortify, Sentry and Skip all still apply to a
   * unit with no movement left, so the unit stays selected and keeps offering
   * them.
   */
  private selectNextIdle(): void {
    const idle = idleUnits(this.state, this.viewerId);
    if (idle.length === 0) {
      const here = this.selected;
      // **Narrowed in section 136, to the case it was written for.** Holding
      // the last unit was right for a garrison swap -- walk a fresh unit into
      // the settlement you have just emptied and it wants Fortify, which an
      // empty panel cannot offer. It was wrong everywhere else: a unit that
      // spent its last point in open country also satisfied this, so the turn
      // ended with somebody still lit up and the board still looking as though
      // it wanted something. Reported twice.
      //
      // So the keep is now exactly the `settling` condition `actOn` already
      // uses: ours, undecided, and standing in one of our own settlements.
      // Anywhere else the selection clears, which is what makes End Turn the
      // only thing left to do.
      const held = here ? cityAt(this.state, here.x, here.y) : null;
      const settling =
        held?.owner === this.viewerId && awaitingDecision(this.state, this.viewerId, here);
      if (!settling) {
        this.select(null);
        return;
      }
      // **Keeping it still has to redraw it.** Reported from play, section 136:
      // the last unit to move went on showing the movement it had before the
      // move, every time and whatever the faction. Every other path through
      // here ends in `select`, which refreshes; this one returned early, so the
      // panel kept whatever it was showing when the unit still had a point to
      // spend. Nothing was wrong with the unit -- only with the picture of it.
      this.refreshSidebar();
      return;
    }
    const current = this.selected;
    const startAt = current ? idle.findIndex((u) => u.id === current.id) + 1 : 0;
    const next = idle[startAt % idle.length] ?? idle[0];
    this.select(next);
    this.camera.centerOnTile(next.x, next.y);
  }

  // ---------------------------------------------------------------- action

  private actOn(x: number, y: number): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId || isOver(this.state)) return;
    if (unit.x === x && unit.y === y) return;
    // Moving a worker by hand is a new plan, and replaces a road-to -- and an
    // Irrigate To or Auto work with it.
    delete unit.roadTo;
    delete unit.irrigateTo;
    delete unit.autoWork;
    delete unit.exploring;

    // Note both types up front: either combatant may not survive the call.
    const attackerType = unit.type;
    const defenderType = unitAt(this.state, x, y)?.type;

    // Going aboard one of our own ships: a step onto it from the shore.
    const ship = unitAt(this.state, x, y);
    // Section 155: `seatsOn` rather than the type's own `carries`, so a
    // Dragon Rider is something a footman can step onto. Everything past this
    // point already worked on `canBoard` and `roomAboard`, both of which
    // learned about the dragon in `ships.ts`.
    if (ship && ship.owner === unit.owner && seatsOn(ship) > 0) {
      if (!canBoard(unit, ship)) {
        this.flash(roomAboard(ship) === 0 ? 'That ship is full.' : `${unitType(unit.type).name} cannot go aboard.`);
        return;
      }
      if (distance(unit.x, unit.y, x, y) !== 1) {
        this.flash('Walk down to the shore beside the ship first.');
        return;
      }
      tryStep(this.state, unit, x, y);
      audio.play('move');
      this.select(ship);
      this.playLogCues();
      this.refreshHud();
      return;
    }

    const targets = attackTargets(this.state, unit);
    const attacking = targets.has(idx(x, y, this.state.width));
    // Section 123 made a ruin an optional fight and the interface never said
    // so: a right-click that meant "walk over there" swung at a Tomb Warden
    // instead, and the first a player knew of it was the corpse. The AI has had
    // a higher bar for exactly this fight since the day ruins landed
    // (`RUINS.aiOdds`); this is the player's version of that bar, and it is a
    // question rather than a refusal because risking it is a legitimate play.
    if (!this.ruinRiskConfirmed) {
      const guard = attacking ? unitAt(this.state, x, y) : undefined;
      // Any warden, not only one standing on the ruin tile. The first one up
      // holds the doorway now, but a ruin with more than one guard still puts
      // the rest around it, and a fight with either is the same decision.
      if (guard && isWarden(guard)) {
        this.askAboutTheGuard(unit, guard, x, y);
        return;
      }
      // **The one that matters, and the one asked for.** Walking in is where
      // the risk is taken: it wakes whatever is in there, spends the rest of
      // the turn, and cannot be undone by walking out again. Asking only before
      // the fight was asking after the decision.
      if (!attacking && ruinState(this.state, x, y) === 'undisturbed') {
        this.askAboutGoingIn(unit, x, y);
        return;
      }
    }
    this.ruinRiskConfirmed = false;
    // Started before the fight resolves, so the swing is already playing while
    // the result is worked out -- and so it still plays if the attacker dies.
    if (attacking) this.animateAttack(unit);
    // Moving is doing something else, whether or not it lands: the warning that
    // armed End Turn was about the board as it stood before this.
    this.disarmEndTurn();
    // Noted before the step so the notice afterwards names only what *this*
    // walk woke, never something that has been standing there for a week.
    const wardensBefore = new Set(
      this.state.units.filter((u) => isWarden(u)).map((u) => u.id),
    );
    const outcome = attacking
      ? tryStep(this.state, unit, x, y)
      : moveToward(this.state, unit, x, y);
    const woken = this.state.units.filter((u) => isWarden(u) && !wardensBefore.has(u.id));

    if (outcome.kind === 'blocked') {
      // Nothing happened, so take the swing back. It was started before the
      // step resolved so that a unit dying in the attempt is still seen to
      // try; when the attempt was refused outright there was no attempt, and
      // a unit swinging at a city that then sits there unharmed is precisely
      // what made the resettlement rule read as a broken attack.
      if (attacking) this.renderer.animator.cancel(unit.id);
      this.flash(outcome.reason);
    } else if (outcome.kind === 'queued') {
      // Section 136: it had nothing left to walk with, and the march is
      // written down for next turn. Said out loud, because the alternative is
      // a right-click that appears to do nothing at all.
      this.flash('Marching orders set. It will set off next turn.');
    } else if (outcome.kind === 'moved') {
      audio.play('move');
    } else if (outcome.kind === 'combat') {
      audio.playForUnit(attackerType, 'attack');
      const loser = outcome.defenderDied ? defenderType : attackerType;
      // Let the swing land before the scream.
      if (loser) window.setTimeout(() => audio.playForUnit(loser, 'death'), 280);
    }
    // The unit may have died attacking.
    if (!this.state.units.includes(unit)) {
      this.select(null);
    } else if (unit.moves <= 0) {
      // Let the swing finish before moving on. Advancing immediately centred
      // the camera on the next idle unit somewhere else entirely, so the
      // animation played faithfully off the edge of the screen -- which is
      // why attacks looked like they simply were not animated.
      window.setTimeout(() => {
        // Staying put in one of our own settlements is its own answer.
        //
        // A unit that has just walked into a city of ours and has no order is a
        // unit about to be told to hold it -- that is what walking in *was*. So
        // focus stays, and `F` is one key away. Everywhere else the cycle moves
        // on as it always has, because being carried to the next unit is the
        // point of the cycle.
        //
        // Without this the garrison you walked out to make room, still holding
        // a movement point, is what the cycle jumps to -- and the unit you were
        // in the middle of a plan about is gone from the panel.
        const held = cityAt(this.state, unit.x, unit.y);
        const settling =
          held?.owner === this.viewerId && awaitingDecision(this.state, this.viewerId, unit);
        if (this.state.units.includes(unit) && unit.moves <= 0 && !settling) {
          this.selectNextIdle();
        }
        this.promptPerkIfOwed();
      }, ATTACK_HOLD_MS);
    }

    // Whatever came up out of the ground, by name. After the move has resolved
    // and after the selection has been dealt with, so the dialog is the last
    // thing to happen rather than something the next step talks over.
    this.sayWhatWokeUp(woken);

    // Drain here, not only at end of turn. Without this a city razed by the
    // player's own move produced its animation on the *next* drain, which is
    // the end of the turn -- so the settlement came apart minutes after it
    // stopped existing.
    this.playLogCues();
    this.refreshHud();
    this.refreshOverlays();
  }

  /**
   * Break up the selected unit, for half its shields if it is in a city.
   *
   * Asked about first, always. It is the only button in the game that destroys
   * something of yours on purpose, and a misclick that quietly deletes a dragon
   * is not a thing anybody should have to find out about from the log.
   */
  /**
   * The buttons a spy gets: what it can read, and what it can wear.
   *
   * Section 136. The disguise is offered as one button a side rather than a
   * menu, because there are three sides at most and a menu for three things is
   * a menu nobody opens. Wearing your own colours is the counter-spy setting --
   * it buys nothing abroad and everything at home, since nobody can tell which
   * of your six goblins is the one doing the looking.
   */
  private spyActions(unit: Unit): string {
    const near = this.state.cities.filter(
      (c) => c.owner !== unit.owner && canRead(unit, c).ok,
    );
    const read = near
      .map(
        (c) =>
          // "Spy on", not "Read". There is no reason to be coy about what the
          // order is -- the unit is a spy, the button is the spying, and a verb
          // that could mean three other things is a verb nobody presses.
          //
          // The risk rides on the button the way the road's cost does, because
          // it is the same kind of fact: what pressing this will take from you.
          // It is the honest compound chance of being uncovered, so a promoted
          // spy watches it fall as it ranks, which is the whole argument for
          // promoting one.
          `<button class="small" data-act="read" data-city="${c.id}" title="Spend the turn finding out what is in it, and what it is building toward">Spy on ${escapeHtml(
            c.name,
          )} &middot; <span class="risk">${escapeHtml(riskBand(unit, 'read'))}</span></button>${HELP_DOT}`,
      )
      .join('');
    // Section 136 slice 5: wrecking the works. Priced per town rather than per
    // action, because what it costs you depends on what they are building --
    // so the word on the button moves as the town banks shields, and jumps
    // when they start something that would end the game.
    const wreck = near
      .filter((c) => canSabotage(unit, c, this.state).ok)
      .map(
        (c) =>
          `<button class="small" data-act="wreck" data-city="${c.id}" title="Spend the turn putting sand in the gears. Being caught at this costs the agent.">Sabotage ${escapeHtml(
            c.name,
          )} &middot; <span class="risk">${escapeHtml(sabotageBand(this.state, unit, c))}</span></button>${HELP_DOT}`,
      )
      .join('');
    // Section 136 slice 4. Offered wherever the spy is standing rather than
    // beside anything in particular: the whole point is that you do not know
    // where somebody's agent is, so a sweep you could only run in the right
    // place would be a sweep you could never run.
    const sweep = canSearch(unit).ok
      ? `<button class="small" data-act="sweep" title="Spend the turn looking for anybody who is not what they appear to be">Search for spies &middot; <span class="risk">${escapeHtml(
          riskBand(unit, 'search'),
        )}</span></button>${HELP_DOT}`
      : '';
    // Section 136 slice 8: a word in the wrong ear.
    const stir = near
      .filter((c) => canIncite(this.state, unit, c).ok)
      .map(
        (c) =>
          `<button class="small" data-act="stir" data-city="${c.id}" title="Spend the day mentioning the right grievance to the right people. Takes patience away rather than forcing a riot.">Foment discontent in ${escapeHtml(
            c.name,
          )} &middot; <span class="risk">${escapeHtml(riskBand(unit, 'incite'))}</span></button>${HELP_DOT}`,
      )
      .join('');
    // Section 184: buying the town itself. Quotes a price in gold rather than
    // a risk band, exactly as the offer to a soldier does and for the same
    // reason -- what the player is choosing here is how much to pay, and the
    // thing that can go wrong is certain to be reported either way.
    const purchases = near
      .filter((c) => canBuyTown(this.state, unit, c).ok)
      .map(
        (c) =>
          `<button class="small" data-act="buytown" data-city="${c.id}" title="Make an offer for the whole place. Nothing is sacked, the garrison marches home, and a refusal names us.">Buy ${escapeHtml(
            c.name,
          )} &middot; <span class="risk">${townPrice(this.state, c)}g</span></button>${HELP_DOT}`,
      )
      .join('');
    // Section 136 slice 7: ask a town what it thinks of its neighbours.
    const gossip = near
      .filter((c) => canAsk(this.state, unit, c).ok)
      .map(
        (c) =>
          `<button class="small" data-act="ask" data-city="${c.id}" title="Spend the day listening. Comes back with what they make of everybody else.">Ask around in ${escapeHtml(
            c.name,
          )} &middot; <span class="risk">${escapeHtml(riskBand(unit, 'gossip'))}</span></button>${HELP_DOT}`,
      )
      .join('');
    // Section 136 slice 6: somebody standing next to us who might be bought.
    // Offered per unit rather than per town, because the thing being bought is
    // a person and the price is a fact about that person.
    const buyable = this.state.units.filter((u) => canTurn(this.state, unit, u).ok);
    const offers = buyable
      .map(
        (u) =>
          `<button class="small" data-act="offer" data-unit="${u.id}" title="Walk up and make an offer. Refused is caught, and the money is gone either way.">Make an offer to ${escapeHtml(
            unitType(appearsTo(u, this.viewerId).type).name,
          )} &middot; <span class="risk">${askingPrice(u)}g</span></button>${HELP_DOT}`,
      )
      .join('');
    // Section 211: and somebody in the same trade, which is its own rung and
    // its own list. Separate from `offers` because `canTurn` refuses a spy and
    // `canDouble` refuses everything else -- the two lists cannot overlap, and
    // keeping them apart is what stops one button meaning two things.
    const doubles = this.state.units
      .filter((u) => canDouble(this.state, unit, u).ok)
      .map(
        (u) =>
          `<button class="small" data-act="double" data-unit="${u.id}" title="Pay their agent to report to us as well. They stay theirs and nothing about them changes. Refused, they may name us.">Buy ${escapeHtml(
            this.state.players[u.owner]?.name ?? 'their',
          )}&rsquo;s agent &middot; <span class="risk">${doublePrice(u)}g</span></button>${HELP_DOT}`,
      )
      .join('');
    const worn = unit.disguise?.owner;
    const dress = couldWear(this.state, unit)
      .map((id) => {
        const side = this.state.players[id];
        const mine = id === this.viewerId;
        const label = mine ? 'our own colours' : escapeHtml(side.name);
        return `<button class="small${worn === id ? ' armed' : ''}" data-act="wear" data-side="${id}"
                        title="${
                          mine
                            ? 'Pass for one of ours. Nobody can tell which of them is doing the looking.'
                            : 'Pass for one of theirs. They will not come for it, and anything that touches it will know.'
                        }">${worn === id ? 'Wearing' : 'Wear'} ${label}</button>`;
      })
      .join('');
    const off = unit.disguise
      ? '<button class="small" data-act="wear" data-side="none" title="Be yourself again">Take it off</button>'
      : '';
    return read + gossip + stir + wreck + offers + doubles + purchases + sweep + dress + off;
  }

  /** Spend the turn reading a town, and say what came of it. */
  private orderRead(cityId: number): void {
    const unit = this.selected;
    const city = this.state.cities.find((c) => c.id === cityId);
    if (!unit || !city || unit.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canRead(unit, city);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    const outcome = readCity(this.state, unit, city);
    this.playLogCues();
    this.refreshHud();
    this.refreshSidebar();
    // All three outcomes get a dialog. A quiet failure used to `flash`, which
    // writes straight into the log box -- so it landed one line under the
    // *caught* entry from an earlier attempt, with no turn marker between them,
    // and "they know whose it was" read as the same breath as "nobody seems to
    // have minded". What a spy came back with is never log furniture.
    if (outcome.kind === 'read') openReading(outcome.reading, city.name);
    else if (outcome.kind === 'caught') openCaught(this.state, unit, city, outcome.wore);
    else openQuiet(unit, city);
    this.selectNextIdle();
  }

  /** Spend the turn wrecking what a town has been building. */
  private orderWreck(cityId: number): void {
    const unit = this.selected;
    const city = this.state.cities.find((c) => c.id === cityId);
    if (!unit || !city || unit.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canSabotage(unit, city, this.state);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    const phase = sabotagePhase(this.state, city);
    const out = sabotage(this.state, unit, city);
    this.playLogCues();
    this.refreshHud();
    this.refreshOverlays();
    this.refreshSidebar();
    openSabotage(this.state, unit, city, out, phase);
    this.selectNextIdle();
  }

  /** Spend the day mentioning the right grievance to the right people. */
  private orderStir(cityId: number): void {
    const unit = this.selected;
    const city = this.state.cities.find((c) => c.id === cityId);
    if (!unit || !city || unit.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canIncite(this.state, unit, city);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    const out = incite(this.state, unit, city);
    this.playLogCues();
    this.refreshHud();
    this.refreshOverlays();
    this.refreshSidebar();
    openIncite(this.state, unit, city, out);
    this.selectNextIdle();
  }

  /**
   * Make an offer for a whole town. Section 184.
   *
   * Two steps, as with an offer to a soldier: the dialog asks how generous to
   * be, and only the choice made in it spends anything. The town's name and
   * its owner are read **before** the purchase, because afterwards both have
   * changed and the result dialog is about who it belonged to.
   */
  private orderBuyTown(cityId: number): void {
    const unit = this.selected;
    const city = this.state.cities.find((c) => c.id === cityId);
    if (!unit || !city || unit.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canBuyTown(this.state, unit, city);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    const former = this.state.players[city.owner]?.name ?? 'They';
    openTownOffer(this.state, unit, city, (gold) => {
      const out = buyTown(this.state, unit, city, gold);
      this.playLogCues();
      this.refreshHud();
      this.refreshOverlays();
      this.refreshSidebar();
      openTownResult(city, former, out);
      this.selectNextIdle();
    });
  }

  /** Spend the day listening to what a town says about its neighbours. */
  private orderAsk(cityId: number): void {
    const unit = this.selected;
    const city = this.state.cities.find((c) => c.id === cityId);
    if (!unit || !city || unit.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canAsk(this.state, unit, city);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    const reading = askAround(this.state, unit, city);
    this.playLogCues();
    this.refreshHud();
    this.refreshSidebar();
    if (reading) openGossip(this.state, reading, city.name);
    this.selectNextIdle();
  }

  /** Walk up to somebody else's soldier and make them an offer. */
  private orderOffer(unitId: number): void {
    const spy = this.selected;
    const target = this.state.units.find((u) => u.id === unitId);
    if (!spy || !target || spy.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canTurn(this.state, spy, target);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    openOffer(this.state, spy, target, (gold, delay) => {
      const out = turnUnit(this.state, spy, target, gold, delay);
      this.playLogCues();
      this.refreshHud();
      this.refreshOverlays();
      this.refreshSidebar();
      afterModalCloses(() => openOfferResult(this.state, target, out));
      this.selectNextIdle();
    });
  }

  /**
   * Section 211: walk up to somebody else's agent and buy its reports.
   *
   * The same shape as `orderOffer` and deliberately so, with one difference
   * that matters: there is no delay to choose, because a double begins
   * reporting the moment it agrees.
   */
  private orderDouble(unitId: number): void {
    const spy = this.selected;
    const target = this.state.units.find((u) => u.id === unitId);
    if (!spy || !target || spy.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canDouble(this.state, spy, target);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    openDouble(this.state, spy, target, (gold) => {
      const out = makeDouble(this.state, spy, target, gold);
      this.playLogCues();
      this.refreshHud();
      this.refreshOverlays();
      this.refreshSidebar();
      afterModalCloses(() => openDoubleResult(this.state, target, out));
      this.selectNextIdle();
    });
  }

  /** Spend the turn looking for anybody who is not what they appear to be. */
  private orderSweep(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId || isOver(this.state)) return;
    const refused = canSearch(unit);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not from here.');
      return;
    }
    const out = searchFrom(this.state, unit);
    this.playLogCues();
    this.refreshHud();
    this.refreshOverlays();
    this.refreshSidebar();
    openSearch(this.state, unit, out.kind === 'found' ? out.found : []);
    this.selectNextIdle();
  }

  /** Put a disguise on, take one off, or change it. */
  private orderWear(side: string): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId || isOver(this.state)) return;
    const as = side === 'none' ? null : Number(side);
    if (!wearDisguise(this.state, unit, as)) {
      this.flash('There is nothing of theirs worth passing for.');
      return;
    }
    this.flash(
      as === null
        ? 'It is itself again.'
        : as === this.viewerId
          ? 'It passes for one of ours now.'
          : `It passes for one of ${this.state.players[as].name} now.`,
    );
    this.refreshOverlays();
    this.refreshSidebar();
  }

  private orderDisband(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId || isOver(this.state)) return;
    const refund = disbandRefund(this.state, unit);
    const sticks = refundWouldStick(this.state, unit);
    const name = unitType(unit.type).name;
    confirmAction({
      title: `Disband ${name}?`,
      body:
        refund <= 0
          ? `It is dismissed. Nothing comes back for it out here -- disband inside a city of yours to recover half its shields.`
          : sticks
          ? `It is broken up where it stands and ${refund} shields go into this city's work. It does not come back.`
          : // Paying shields into a city that empties its box every turn is the
            // rules working correctly and looking exactly like a bug.
            `It is broken up where it stands, but this city is not building anything to put ` +
            `the ${refund} shields into -- they will be spent on its standing orders and lost. ` +
            `Set it building something first if you want them kept.`,
      confirm: 'Disband',
      onConfirm: () => {
        disband(this.state, unit);
        this.select(null);
        this.selectNextIdle();
        this.refreshHud();
        this.refreshOverlays();
        this.playLogCues();
      },
    });
  }

  /**
   * "There is a thing in the doorway. Do you want it?"
   *
   * Everything in here is something the player could work out by looking, said
   * plainly at the moment it matters: what is standing there, how the fight
   * looks, and that walking away costs nothing. The prize stays secret, because
   * a ruin whose contents you can read before deciding is a shop.
   */
  private askAboutTheGuard(unit: Unit, guard: Unit, x: number, y: number): void {
    const mine = unitType(unit.type);
    const theirs = unitType(guard.type);
    const odds = attackOdds(this.state, unit, guard);
    const chance = Math.round(odds * 100);
    const grim = odds < RUINS.aiOdds;
    openModal({
      title: `${theirs.name} is standing in it`,
      width: 'min(460px, 92vw)',
      body: `
        <div class="panel-body">
          <p class="flavor">It has not moved and it is not coming for you. The
          ruin keeps what it keeps until somebody takes it off the thing in the
          doorway.</p>
          <div class="stat-row"><span class="label">Your ${escapeHtml(mine.name)}</span><span class="value">${mine.attack} attack</span></div>
          <div class="stat-row"><span class="label">${escapeHtml(theirs.name)}</span><span class="value">${theirs.defense} defence, ${guard.hp}/${theirs.hp} health</span></div>
          <div class="stat-row"><span class="label">Roughly</span><span class="value">${chance}%</span></div>
          ${grim ? '<p class="flavor">Your advisors would walk away from this one.</p>' : ''}
        </div>
        <div class="modal-actions">
          <button class="small" data-act="ruin-leave">Leave it</button>
          <button class="small primary" data-act="ruin-fight">Risk it</button>
        </div>`,
      onMount: (root, close) => {
        root.querySelector('[data-act="ruin-leave"]')?.addEventListener('click', () => close());
        root.querySelector('[data-act="ruin-fight"]')?.addEventListener('click', () => {
          close();
          // Set for exactly one pass through `actOn`, which clears it: a
          // standing "yes" would quietly answer the next ruin too.
          this.ruinRiskConfirmed = true;
          this.select(unit);
          this.actOn(x, y);
        });
      },
    });
  }

  /**
   * "There is a ruin here. Do you want to find out?"
   *
   * Asked before the step, because the step *is* the decision: walking in wakes
   * whatever is inside, spends the rest of the turn, and cannot be taken back
   * by walking out again. The first version of this asked before attacking the
   * guard instead, which is asking after the risk has already been taken --
   * reported, correctly, as still no prompt before exploring the ruin.
   *
   * What it will not say is what is inside. It says what usually stands up,
   * which is a thing the player could work out from the last ruin they opened.
   */
  private askAboutGoingIn(unit: Unit, x: number, y: number): void {
    const likely = expectedGuard(this.state);
    // What a ruin can hold, in the order it tends to hold it. The weights are
    // the ones the roll uses, so this cannot drift into a promise the game does
    // not keep -- and it names the *kinds*, never which one is in this ruin.
    const spoils = Object.entries(RUINS.prizes)
      .sort((a, b) => b[1] - a[1])
      .map(([kind]) => PRIZE_NAMES[kind as keyof typeof PRIZE_NAMES] ?? kind);
    openModal({
      title: 'A ruin, undisturbed',
      width: 'min(460px, 92vw)',
      body: `
        <div class="panel-body">
          <p class="flavor">The world is old, and ruins are scattered
          throughout. Disturb one and what is inside <strong>stands up in the
          doorway</strong> &mdash; this unit stays where it is and the rest of its
          turn goes on having knocked. Put the guardians down and the ruin is
          yours to walk into afterwards.</p>
          <div class="stat-row">
            <span class="label">The likeliest guardian</span>
            <span class="value"><a href="#" class="pedia-link" data-pedia="${escapeHtml(likely)}"
              title="Look it up in the Orcpedia">${escapeHtml(unitType(likely).name)}</a></span>
          </div>
          <div class="stat-row"><span class="label">Knocking</span><span class="value">${escapeHtml(unitType(unit.type).name)}</span></div>
          <div class="stat-row"><span class="label">What ruins hold</span><span class="value">${escapeHtml(spoils.join(', '))}</span></div>
          <p class="flavor">Commonest first, and which of them is in <em>this</em>
          one is nobody's business until it is open.</p>
        </div>
        <div class="modal-actions">
          <button class="small" data-act="ruin-stay">Leave it</button>
          <button class="small primary" data-act="ruin-enter">Knock</button>
        </div>`,
      onMount: (root, close) => {
        // The guardian's own card, which is where its numbers live. Leaves the
        // question open behind it -- looking something up is not an answer.
        root.querySelectorAll<HTMLElement>('[data-pedia]').forEach((link) => {
          link.addEventListener('click', (e) => {
            e.preventDefault();
            close();
            openPedia(this.state, this.state.players[this.viewerId], link.dataset.pedia);
          });
        });
        root.querySelector('[data-act="ruin-stay"]')?.addEventListener('click', () => close());
        root.querySelector('[data-act="ruin-enter"]')?.addEventListener('click', () => {
          close();
          this.ruinRiskConfirmed = true;
          this.select(unit);
          this.actOn(x, y);
        });
      },
    });
  }

  /**
   * And what came out of it, by name.
   *
   * The log said "something in the ruin stands up", which is the right line for
   * the log and no use at all for deciding what to do next -- the player has
   * just spent a unit's turn and wants to know what they are now standing in
   * front of. Only for what *this* step woke, so it never reports a warden that
   * has been there since last week.
   */
  private sayWhatWokeUp(woken: Unit[]): void {
    if (woken.length === 0) return;
    const names = woken.map((u) => unitType(u.type).name);
    const first = unitType(woken[0].type);
    openNotice(
      names.length === 1 ? `${names[0]} stands up` : 'Something stands up',
      [
        names.length === 1
          ? `A ${first.name} was in there, and is not any more. ${first.attack} attack, ${first.defense} defence, ${first.hp} health.`
          : `${names.join(' and ')} were in there, and are not any more.`,
        'It will not come for you. The ruin keeps what it keeps until somebody takes it off whatever is standing in the doorway.',
      ],
    );
  }

  /**
   * Dig in, or get up again -- and move on only when it was the first.
   *
   * Every other standing order carries the cycle forward: Sentry, Skip and
   * Mend all hand over to the next unit, because giving a unit its orders is
   * finishing with it. Fortify did not, so the one order a player gives most
   * often was the one that left them pressing Next afterwards.
   *
   * The reason it was left out is real, though, and it is why this is not
   * simply another `selectNextIdle()`: **F is a toggle.** Pressing it on a
   * dug-in unit wakes it, and a unit you have just woken is one you are about
   * to move -- so moving the camera off it would be exactly wrong. The press
   * that digs in moves on; the press that gets up stays put.
   */
  private orderFortify(): void {
    const unit = this.selected;
    if (!unit) return;
    if (unitType(unit.type).sails) {
      this.flash('A ship cannot dig in. Sentry keeps it at anchor.');
      return;
    }
    const diggingIn = unit.order !== 'fortified';
    unit.order = diggingIn ? 'fortified' : 'none';
    unit.goto = null;
    delete unit.roadTo;
    // Waking by hand ends a mending watch too: you have decided it is well
    // enough, which is your call to make.
    delete unit.mending;
    if (diggingIn) this.selectNextIdle();
    else this.refreshSidebar();
  }

  /**
   * Dig in, and stay dug in until the wounds close. Section 124.
   *
   * Fortifying is already the fastest way to heal; this is the part that was
   * missing, which is being told when it is done. `wakeTheMended` puts the
   * unit back in the idle cycle the morning it is whole.
   */
  private orderMend(): void {
    const unit = this.selected;
    if (!unit) return;
    const type = unitType(unit.type);
    if (type.sails) {
      this.flash('A ship cannot dig in. Sentry keeps it at anchor.');
      return;
    }
    if (unit.mending) {
      delete unit.mending;
      unit.order = 'none';
      this.refreshSidebar();
      return;
    }
    if (unit.hp >= maxHp(unit)) {
      this.flash('Nothing to mend.');
      return;
    }
    unit.mending = true;
    unit.order = 'fortified';
    unit.goto = null;
    delete unit.roadTo;
    this.selectNextIdle();
  }

  private orderSentry(): void {
    const unit = this.selected;
    if (!unit) return;
    unit.order = 'sentry';
    unit.goto = null;
    delete unit.roadTo;
    this.selectNextIdle();
  }

  private orderSkip(): void {
    const unit = this.selected;
    if (!unit) return;
    unit.order = 'skip';
    // **Its movement is left alone.** Skip used to spend the turn, which made
    // it a decision rather than a deferral: a unit skipped by accident, or
    // skipped while you looked at something else, could not be picked up again
    // until next turn. Reported from play (2026-09-28).
    //
    // Dropping out of the cycle is `order`'s doing, not the movement's --
    // `idleUnits` asks for `order === 'none'` -- so the unit stops being
    // offered, stays selectable, and can still act if you come back to it.
    // `refreshUnits` clears the order at the top of the next turn as before.
    this.selectNextIdle();
  }

  private orderFound(): void {
    const unit = this.selected;
    if (!unit) return;
    const check = canFoundCity(this.state, unit, unit.x, unit.y);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not here.');
      return;
    }
    const city = foundCity(this.state, unit);
    this.select(null);
    this.refreshHud();
    this.playLogCues();
    if (city) this.openCity(city);
  }

  private orderRoad(): void {
    const unit = this.selected;
    if (!unit) return;
    const check = canBuildRoad(this.state, unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not here.');
      return;
    }
    delete unit.roadTo;
    startRoad(this.state, unit);
    this.selectNextIdle();
  }

  /**
   * Explore: walk toward the unknown each turn and halt at the first new sighting.
   * Section 15's auto-scout, for any soldier. E again, or X, or a move by hand,
   * stops it.
   */
  private orderExplore(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    if (unit.exploring) {
      delete unit.exploring;
      this.refreshSidebar();
      return;
    }
    const check = canExplore(unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not this unit.');
      return;
    }
    startExplore(this.state, unit);
    this.playLogCues();
    this.refreshOverlays();
    if (unit.moves <= 0 || !unit.exploring) this.selectNextIdle();
    else this.refreshSidebar();
  }

  /** Improve the land where the worker stands. Section 112. */
  private orderImprove(job: Job): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    const check = canImprove(this.state, unit, job);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not here.');
      return;
    }
    startImprove(this.state, unit, job);
    this.selectNextIdle();
  }

  /** Put up a garrison post where the worker stands. Section 102. */
  private orderPost(): void {
    const unit = this.selected;
    if (!unit) return;
    const check = canBuildPost(this.state, unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not here.');
      return;
    }
    delete unit.roadTo;
    startPost(this.state, unit);
    this.selectNextIdle();
  }

  /** Plant a Caravan where the worker stands. Section 145. */
  private orderCaravan(): void {
    const unit = this.selected;
    if (!unit) return;
    const check = canBuildCaravan(this.state, unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not here.');
      return;
    }
    delete unit.roadTo;
    startCaravan(this.state, unit);
    this.selectNextIdle();
  }

  /**
   * Everybody the Caravans can ask today. Section 145.
   *
   * **Not hung off a selected agent**, because Recruit has no agent: the
   * Caravan is the reach, so the offer belongs to the empire rather than to
   * whatever is standing nearby. It renders beside whatever unit happens to
   * be in hand, which is the one place a player is always looking.
   *
   * Price and odds are both shown, because the bible makes them move
   * together and a player who can see only one of them is being told half of
   * a rule.
   */
  private caravanAsks(): string {
    if (this.state.players[this.viewerId]?.faction !== 'wandering') return '';
    const targets = recruitTargets(this.state, this.viewerId);
    if (targets.length === 0) return '';
    const rows = targets
      .slice(0, 6)
      .map((u) => {
        const price = recruitPrice(this.state, this.viewerId, u);
        const fail = Math.round(recruitFailOdds(this.state, this.viewerId, u) * 100);
        const becomes = unitType(recruitsAs(u)!).name;
        const seen = poachingSeen(this.state, u) ? ' &middot; they are watching' : '';
        return `<button class="small" data-act="recruit" data-unit="${u.id}"
                  title="They would join as a ${escapeHtml(becomes)}. The gold goes whether they come or not${
                    poachingSeen(this.state, u) ? ', and they can see us asking' : ''
                  }.">Ask ${escapeHtml(
          unitType(appearsTo(u, this.viewerId).type).name,
        )} &middot; <span class="risk">${price}g, ${fail}% refuse${seen}</span></button>`;
      })
      .join('');
    return `<div class="panel-title">The Caravans</div><div class="button-row">${rows}</div>`;
  }

  /** Ask somebody else's soldier to come and work here. Section 145. */
  private orderRecruit(unitId: number): void {
    const target = this.state.units.find((u) => u.id === unitId);
    if (!target || isOver(this.state)) return;
    const refused = canRecruit(this.state, this.viewerId, target);
    if (!refused.ok) {
      this.flash(refused.reason ?? 'Not now.');
      return;
    }
    const out = recruitUnit(this.state, this.viewerId, target);
    if (out.kind === 'blocked') {
      this.flash(out.reason);
      return;
    }
    this.playLogCues();
    this.refreshHud();
    this.refreshOverlays();
    this.refreshSidebar();
  }

  /**
   * Tear up the road underfoot. Section 96.
   *
   * No confirmation: it costs this unit's turn and nothing else, and the road
   * can be dug again. What it can cost is a trade route, and the log says so by
   * name the moment it does.
   */
  private orderPillage(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    const check = canPillage(this.state, unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not here.');
      return;
    }
    pillage(this.state, unit);
    this.playLogCues();
    // The log says what just happened, so the log has to be redrawn now rather
    // than at the next turn: an order whose only visible effect is a line in the
    // log is an order that looks like it did nothing.
    this.refreshHud();
    this.selectNextIdle();
  }

  /** Whether the next click on the map is where the selected worker's road goes. */
  private roadArmed = false;
  /** Section 125: picking where a Burrower comes up. */
  private burrowArmed = false;
  /** How much of the log has already been raised as folly news. Section 111. */
  private follyNewsSeen = 0;
  /** How far into the log the critical-news check has read. Section 124. */
  private criticalSeen = 0;
  /** Towns already warned about, so one band earns one warning. */
  private raidersAtTheGate = new Set<number>();

  /**
   * Arm "Road To": the next click on the map sets where the road goes.
   *
   * Armed the way an ability is, and for the same reason -- a left click on open
   * ground is already a march, so the click has to know it means something else
   * this time. Refuses up front when the worker cannot lay roads at all, rather
   * than arming into a click that will only be refused.
   */
  private orderRoadTo(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    if (this.roadArmed) {
      this.roadArmed = false;
      this.refreshSidebar();
      return;
    }
    const check = canLayRoads(this.state, unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not this unit.');
      return;
    }
    this.disarm(false);
    this.roadArmed = true;
    this.refreshSidebar();
    this.notify('Road To: click where the road should go — either button. Escape to cancel.');
  }

  /** Section 112: Irrigate To, armed the same way Road To is. */
  private irrigateArmed = false;

  /** A passenger picked to step ashore: the next click on the shore puts it there. */
  private landingArmed: number | null = null;

  /** Pick one passenger to go ashore, where the player clicks next. */
  private orderAshore(passengerId: number): void {
    const ship = this.selected;
    if (!ship || ship.owner !== this.viewerId) return;
    if (this.landingArmed === passengerId) {
      this.landingArmed = null;
      this.refreshOverlays();
      this.refreshSidebar();
      return;
    }
    const passenger = ship.cargo?.find((u) => u.id === passengerId);
    if (!passenger) return;
    if (passenger.moves <= 0) {
      this.flash(`${unitType(passenger.type).name} went aboard this turn, and steps off next turn.`);
      return;
    }
    if (landingTiles(this.state, ship).length === 0) {
      this.flash('There is no free shore next to the ship.');
      return;
    }
    this.disarm(false);
    this.landingArmed = passengerId;
    this.refreshOverlays();
    this.refreshSidebar();
    this.notify('Ashore: click a lit tile of shore next to the ship. Escape to cancel.');
  }

  /** Handle a click while a passenger is picked to land. Returns whether it was consumed. */
  private clickWhileLandingArmed(x: number, y: number): boolean {
    if (this.landingArmed === null) return false;
    const id = this.landingArmed;
    this.landingArmed = null;
    const ship = this.selected;
    if (!ship) return true;
    if (!unload(this.state, ship, id, x, y)) {
      this.flash('Not there: a free tile of land next to the ship.');
    } else {
      audio.play('move');
      this.playLogCues();
    }
    this.refreshOverlays();
    this.refreshSidebar();
    return true;
  }

  /** Everybody off, onto the free shore next to the ship. */
  private orderAllAshore(): void {
    const ship = this.selected;
    if (!ship || ship.owner !== this.viewerId || !ship.cargo?.length) return;
    const landed = unloadAll(this.state, ship);
    if (landed === 0) {
      this.flash(
        ship.cargo.every((u) => u.moves <= 0)
          ? 'They went aboard this turn, and step off next turn.'
          : 'There is no free shore next to the ship.',
      );
    } else {
      audio.play('move');
      this.playLogCues();
    }
    this.refreshOverlays();
    this.refreshSidebar();
  }

  /**
   * Arm "Irrigate To": the next click on the map sets where the ditches go. The
   * same shape as Road To, because it is the same chore -- a field has to be walked
   * inland from the water one ditch at a time.
   */
  private orderIrrigateTo(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    if (this.irrigateArmed) {
      this.irrigateArmed = false;
      this.refreshSidebar();
      return;
    }
    const check = canIrrigateTo(this.state, unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not this unit.');
      return;
    }
    this.disarm(false);
    this.roadArmed = false;
    this.irrigateArmed = true;
    this.refreshSidebar();
    this.notify('Irrigate To: click where the ditches should reach -- either button. Escape to cancel.');
  }

  /** Handle a click while Irrigate To is armed. Returns whether the click was consumed. */
  private clickWhileIrrigateArmed(x: number, y: number): boolean {
    if (!this.irrigateArmed) return false;
    this.irrigateArmed = false;
    const unit = this.selected;
    if (!unit) return true;
    delete unit.autoWork;
    const started = startIrrigateTo(this.state, unit, x, y);
    if (!started.ok) {
      this.flash(started.reason ?? 'No ditch can go there.');
    } else {
      audio.play('move');
      this.playLogCues();
      if (unit.moves <= 0 || unit.order === 'improve') this.selectNextIdle();
    }
    this.refreshOverlays();
    this.refreshSidebar();
    return true;
  }

  /**
   * Auto work, on or off: the worker finds land to improve by itself each turn,
   * the way the AI's own workers do. Section 112.
   */
  private toggleAutoWork(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId || !unitType(unit.type).works) return;
    if (unit.autoWork) {
      delete unit.autoWork;
      this.refreshSidebar();
      return;
    }
    const check = canIrrigateTo(this.state, unit);
    if (!check.ok) {
      this.flash(check.reason ?? 'Not this unit.');
      return;
    }
    unit.autoWork = true;
    delete unit.roadTo;
    delete unit.irrigateTo;
    this.selectNextIdle();
  }

  /**
   * Go to ground where you stand. Section 125.
   *
   * Toggles, because coming back up is the other half of the same button and a
   * player who has sunk something wants the same key to undo it.
   */
  private orderSink(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    if (isSunk(unit)) {
      surface(this.state, unit);
      this.playLogCues();
      this.refreshSidebar();
    this.refreshOverlays();
      return;
    }
    const blocked = sinkBlocked(this.state, unit);
    if (blocked) {
      this.flash(blocked);
      return;
    }
    sink(this.state, unit);
    audio.play('move');
    this.playLogCues();
    this.refreshSidebar();
    this.refreshOverlays();
    this.selectNextIdle();
  }

  /** Arm the Burrow, so the next click says where it comes up. */
  private orderBurrow(): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    if (this.burrowArmed) {
      this.burrowArmed = false;
      this.refreshSidebar();
      return;
    }
    const blocked = burrowBlocked(this.state, unit);
    if (blocked) {
      this.flash(blocked);
      return;
    }
    if (burrowTargets(this.state, unit).length === 0) {
      this.flash('Nowhere to come up within reach.');
      return;
    }
    this.disarm(false);
    this.burrowArmed = true;
    this.refreshSidebar();
    this.refreshOverlays();
  }

  /** Handle a click while Burrow is armed. Returns whether the click was consumed. */
  private clickWhileBurrowArmed(x: number, y: number): boolean {
    if (!this.burrowArmed) return false;
    this.burrowArmed = false;
    const unit = this.selected;
    if (!unit) return true;
    if (!burrow(this.state, unit, x, y)) {
      this.flash('It cannot come up there.');
    } else {
      audio.play('move');
      this.playLogCues();
      this.selectNextIdle();
    }
    this.refreshSidebar();
    this.refreshOverlays();
    return true;
  }

  /** Handle a click while Road To is armed. Returns whether the click was consumed. */
  private clickWhileRoadArmed(x: number, y: number): boolean {
    if (!this.roadArmed) return false;
    this.roadArmed = false;
    const unit = this.selected;
    if (!unit) return true;
    const started = startRoadTo(this.state, unit, x, y);
    if (!started.ok) {
      this.flash(started.reason ?? 'No road can go there.');
    } else {
      audio.play('move');
      this.playLogCues();
      if (
        unit.moves <= 0 ||
        unit.order === 'road' ||
        unit.order === 'post' ||
        unit.order === 'caravan'
      )
        this.selectNextIdle();
    }
    this.refreshOverlays();
    this.refreshSidebar();
    return true;
  }

  private openCity(city: City): void {
    openCityPanel(this.state, city, () => this.refreshHud(), (u) => this.select(u));
  }

  /**
   * Play a sound for anything that happened to the viewing player since last
   * checked. Driven off the log rather than hooked into each rule, so events
   * that happen during the AI's turn are heard too.
   */
  private playLogCues(): void {
    const entries = this.state.log.slice(this.soundedLogEntries);
    this.soundedLogEntries = this.state.log.length;
    const heard = new Set<string>();
    let shown = 0;
    // Decided over the whole batch by `chooseFocus`, not inside the loop below.
    // Where to look is a question about all of the turn's events together --
    // which of them most deserves the camera -- and answering it one entry at a
    // time is what made it "whichever came first".
    const look = chooseFocus(
      this.state,
      this.viewerId,
      entries,
      (x, y) => this.canSee(x, y),
      (x, y) => this.onScreen(x, y),
      (x, y) => this.hasSeen(x, y),
    );
    // **Turn and look, and then let it play.** The choice above is made against
    // where the camera was when the batch started, which is why it is computed
    // first -- but the *move* belongs here, before a single animation is
    // spawned. It used to happen after the loop, so every swing and every
    // explosion was started while the view was still wherever the player had
    // left it, and the camera arrived to show the aftermath: a unit already
    // dead, a fight already over. The thing worth watching had happened off
    // screen every time.
    if (look) {
      this.camera.centerOnTile(look[0], look[1]);
      // Section 149: and hold it there long enough to be seen. Only when the
      // camera actually moved -- an event already on screen needs no dwell,
      // and adding one would freeze the view for no reason.
      this.lookHeldUntil = performance.now() + LOOK_DWELL;
    }

    for (const entry of entries) {
      // Sound is addressed: you hear about your own empire.
      const addressed = entry.player === null || entry.player === this.viewerId;
      if (addressed && entry.cue) {
        // One of each per batch: ten cities growing on one turn is a machine gun.
        if (!heard.has(entry.cue)) {
          heard.add(entry.cue);
          audio.play(entry.cue as SfxId, 0);
        }
      }

      // Sight is not addressed. A fight happening next to you is one you can
      // watch, whoever the message was written for -- and the common case is
      // an enemy killing one of your units, where the message is addressed to
      // them. Filtering visuals by the recipient meant most of the fighting on
      // screen animated nothing at all.
      const doer =
        entry.actor === undefined
          ? undefined
          : this.state.units.find((u) => u.id === entry.actor);
      if (doer && this.canSee(doer.x, doer.y)) this.animateAttack(doer);

      if (!entry.at) continue;
      const [ex, ey] = entry.at;
      // Never show an event the viewer cannot see. The effect layer will
      // happily paint over unexplored black, and an explosion in fog would
      // give away exactly where an enemy is.
      if (!this.canSee(ex, ey)) continue;

      // Only what to draw is decided here now; the camera was lifted out of
      // this loop entirely, which is the point.
      //
      // The two were one statement once, and the camera was the loser: the
      // effect checks ran first and `continue`d past it. A death is logged as
      // 'bad' and `effectFor` gives 'bad' no picture at all, so a unit dying
      // off screen -- the single case most worth turning to look at -- could
      // never move the camera. The burst cap did the same thing to a busy turn:
      // once enough animations were queued, every later entry was skipped
      // whole, camera included. Both were fixed by ordering, and ordering kept
      // being the thing that broke. Nothing in this loop can reach the camera
      // any more.
      //
      // Animations are not deduplicated the way sounds are -- three separate
      // fights should be three explosions -- but they are staggered and
      // capped, because a whole AI turn drains at once and would otherwise
      // play every one of them on a single frame.
      const effect = effectFor(entry);
      if (!effect || shown >= EFFECT_BURST) continue;
      this.effects.spawn(effect, ex, ey, { delay: shown * EFFECT_STAGGER });
      shown++;
    }
  }

  /** Whether a tile is inside the part of the map currently being drawn. */
  private onScreen(x: number, y: number): boolean {
    const r = this.camera.visibleTileRange();
    // A tile half off the edge is one you cannot really watch, so the edges
    // are trimmed rather than taken at face value.
    return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
  }


  /**
   * End the turn, unless somebody is still standing about with moves left.
   *
   * The first press selects the next unit that has not been dealt with rather
   * than ending anything, which is what you almost always meant. The second
   * press ends the turn regardless, so nobody is trapped by a unit they have
   * deliberately left alone.
   *
   * Deliberately a jump rather than a modal. A dialog on every end of turn is
   * forty dismissals a game, and the thing the player actually wants is to be
   * looking at the unit.
   */
  private endTurn(): void {
    if (isOver(this.state)) return;
    const waiting = idleUnits(this.state, this.viewerId);
    if (waiting.length > 0 && !this.endTurnArmed) {
      this.selectNextIdle();
      this.flashEndTurn();
      return;
    }
    this.endTurnArmed = false;
    closeModal();
    endPlayerTurn(this.state);

    // Play out every AI in sequence until control returns here.
    let guard = 0;
    while (
      !isOver(this.state) &&
      this.state.players[this.state.activePlayer].controller === 'ai' &&
      guard++ < 64
    ) {
      runAiTurn(this.state, this.state.activePlayer);
      endPlayerTurn(this.state);
    }

    this.select(null);
    this.endTurnArmed = false;
    this.selectNextIdle();
    // After the selection, because what it chose is the best answer to where
    // the new turn is -- and before the prompts, so a dialog opens over the
    // right piece of map rather than the one you wandered off to.
    this.lookAtTheNewTurn();
    this.refreshHud();
    this.playLogCues();
    // `playLogCues` may have turned the camera to something that happened
    // while the other sides moved. Come back to whatever is being handed over
    // once that has finished playing -- a turn begins where the turn is.
    this.owedLook = true;
    // A drawn game is over too, and has an ending to show.
    if (isOver(this.state)) {
      this.showVictory();
      return;
    }
    audio.play('turn', 0);
    // Promotions first: they are about something that already happened, and
    // the other two are about what to do next.
    this.askedCities.clear();
    this.askedResearch = false;
    this.promptPending();
  }

  /**
   * Ask the end-of-turn questions in order, one modal at a time.
   *
   * They used to be three calls in a row, and every one of them declines to
   * open while another modal is up -- so only the first was ever asked. A
   * player with a promotion waiting was never asked what to build, and the city
   * banked its shields as Coin instead, which reads as the "ask me" setting
   * being broken.
   *
   * Each question now hands on to the next when its modal closes. A question
   * closed without an answer is not asked again this turn, or closing the panel
   * would immediately reopen it.
   */
  private promptPending(): void {
    if (isOver(this.state)) return;
    const chain = () => afterModalCloses(() => this.promptPending());
    // Wait rather than give up. Answering one question can open the next
    // itself -- a unit owed two perks asks again the moment the first is
    // taken -- and dropping the chain there meant the turn's remaining
    // questions were never asked at all.
    if (isModalOpen()) return chain();

    // Before everything else: a promotion and a build order are about what to
    // do next, and a crisis is about whether any of that matters.
    this.promptCrisis();
    if (isModalOpen()) return chain();

    this.promptPerkIfOwed();
    if (isModalOpen()) return chain();

    this.promptPrideIfDue();
    if (isModalOpen()) return chain();

    // Before the follies and everything else: this is the list that changes
    // what the turn is for.
    this.promptCriticalNews();
    if (isModalOpen()) return chain();

    this.promptFollyNews();
    if (isModalOpen()) return chain();

    // Section 135: somebody you had never seen before. Ahead of the peace
    // news and the offers, because meeting a side is the thing that makes an
    // offer from it make sense at all -- and because a declaration of war
    // delivered after the dialog asking you to sign one reads as the game
    // having lost track of the order things happened in.
    this.promptFirstContact();
    if (isModalOpen()) return chain();

    // Section 116: a peace broken since you last looked, then an offer the
    // other side has made. Broken first, since an offer after it is read in its
    // light.
    this.promptPeaceNews();
    if (isModalOpen()) return chain();
    if (openPeaceOffer(this.state, this.viewerId, () => this.afterTalks())) return chain();

    if (!this.askedResearch) {
      this.askedResearch = true;
      this.promptResearchIfIdle();
      if (isModalOpen()) return chain();
    }

    this.promptBuildIfIdle();
    if (isModalOpen()) chain();
  }

  /**
   * Ask what to research next rather than choosing silently.
   *
   * Beakers bank up while nothing is selected, so being asked never costs
   * progress -- but the direction of an empire's research is exactly the sort
   * of decision that should not happen behind the player's back.
   */
  /**
   * Let the council interrupt, when something has actually gone wrong.
   *
   * Raised on a threshold being crossed rather than on a state being in, so a
   * long riot asks once. `newCrises` hands back what to remember, and it is
   * remembered whether or not the player listens -- being waved away is an
   * answer, and asking again next turn would be nagging.
   *
   * The headlines also go to the log, because a player who dismisses this is
   * entitled to find out later what it was about.
   */
  private promptCrisis(): void {
    if (isModalOpen() || isOver(this.state)) return;
    const player = this.state.players[this.viewerId];
    const situation = situationOf(this.state, this.viewerId);
    const { raise, warned } = newCrises(situation, player.warnedOf ?? []);
    player.warnedOf = warned;
    if (raise.length === 0) return;

    for (const c of raise) {
      log(this.state, `Your advisors are alarmed: ${c.headline}`, 'bad', this.viewerId);
    }
    this.playLogCues();
    audio.play('blocked');
    openCrisisCall(raise.map((c) => c.headline), player.faction, () =>
      // Passed through, so the room talks about what it interrupted for.
      openAdvisors(this.state, this.viewerId, raise),
    );
  }

  /**
   * Section 111: a shared folly has been begun, or won, somewhere.
   *
   * Straight off the log, by cue, rather than by watching the rules: the sim
   * already says these things to whoever they concern, and the only thing
   * missing was that a line in the log is not enough to act on. There is one of
   * each shared folly in the whole game, so somebody else starting one changes
   * what your cities should be building.
   */
  /** Sides already introduced on screen, so each meeting is said once. */
  private metShown = new Set<number>();

  /**
   * Section 135: somebody out there you had not met.
   *
   * Asked of the record rather than the log, which is the difference between
   * this and `promptPeaceNews`: a meeting is a lasting fact about a pair, so
   * the question "is this side new to us" does not depend on a log that has
   * rolled past four hundred entries. `adopt` seeds the set from the same
   * record, so loading a save does not re-introduce everybody. One dialog per
   * turn, and the
   * next one waits for the one on screen to go -- meeting two sides on the
   * same turn is rare and stacking two modals is never right.
   */
  private promptFirstContact(): void {
    if (isOver(this.state)) return;
    const fresh = metSides(this.state, this.viewerId).filter((id) => !this.metShown.has(id));
    const who = fresh[0];
    if (who === undefined) return;
    this.metShown.add(who);
    audio.play('discovery');
    openFirstContact(this.state, this.viewerId, who);
    if (fresh.length > 1) afterModalCloses(() => this.promptFirstContact());
  }

  /** How far through the log the peace news has been read. */
  private peaceNewsSeen = 0;

  /** A peace broken since the last look, said over the picture of it. */
  private promptPeaceNews(): void {
    if (isOver(this.state)) return;
    const fresh = this.state.log.slice(this.peaceNewsSeen);
    this.peaceNewsSeen = this.state.log.length;
    const broken = fresh.find((e) => e.subject === BROKEN && e.player === this.viewerId);
    if (!broken) return;
    // Whoever broke it is the one whose own line says "its own people".
    const breaker =
      fresh.find((e) => e.subject === BROKEN && e.text.includes('Its own people'))?.player ?? this.viewerId;
    openPeaceBroken(this.state, this.viewerId, breaker ?? this.viewerId);
  }

  /** After anything in the talks changed: the HUD, the map and the log. */
  private afterTalks(): void {
    this.refreshHud();
    this.refreshOverlays();
    this.refreshSidebar();
    this.playLogCues();
    this.promptPeaceNews();
  }

  /**
   * Section 124: the news that stops the turn.
   *
   * Reported from play: *"the log is extremely easy to ignore, critical
   * notifications should be modal popups instead with appropriate sound
   * effects"*. He is right, and the fix is not more logging -- it is deciding
   * which handful of things are allowed to interrupt somebody, and then
   * interrupting them properly.
   *
   * **The list is short on purpose.** A dialog that opens every turn is a
   * dialog that gets clicked away without reading, which is the log's problem
   * again with an extra click. Four things qualify, and each of them changes
   * what you should do next:
   *
   * - **an ending opened or a work towards one finished** (`ending`), by either
   *   side: the clock everybody is now playing against;
   * - **a city of yours lost** (`city-lost`), which is the game's worst news;
   * - **raiders at the gate** -- not merely sighted, but standing next to a
   *   town of yours, which is the moment a garrison is worth more than whatever
   *   that city was building.
   *
   * Follies keep their own notice below, since they had one first and it works.
   */
  /** Whether the player has been told what a scattered spirit needs. Section 152. */
  private toldAboutGathering = false;

  private promptCriticalNews(): void {
    if (isOver(this.state)) return;
    const fresh = this.state.log.slice(this.criticalSeen);
    this.criticalSeen = this.state.log.length;
    const lines = fresh
      .filter(
        (e) =>
          (e.cue === 'ending' || e.cue === 'city-lost') &&
          (e.player === null || e.player === this.viewerId),
      )
      .map((e) => e.text);

    // Section 152: the first spirit of yours that comes apart with nowhere to
    // gather. **Once a game**, which is the rule the note above sets and the
    // one this cue most needs: an Unbound empire with no Retrieval Circle
    // loses every fight permanently, so an alert on each would be forty
    // dialogs and the first one is the only one that tells you anything.
    //
    // It is here rather than in the log for the reason section 112 wrote
    // down: this is news that changes what to build, and what it changes is
    // the one building the whole faction is about.
    if (!this.toldAboutGathering) {
      const gone = fresh.find(
        (e) => e.cue === 'lost-spirit' && (e.player === null || e.player === this.viewerId),
      );
      if (gone) {
        this.toldAboutGathering = true;
        lines.push(
          `${gone.text} Nothing of yours will come back until a Retrieval Circle or an ` +
            'Anchor Totem is standing somewhere.',
        );
      }
    }

    // And the one that is read off the board rather than the log, because
    // nothing logs "they are still there": a band within reach of a town.
    const wild = this.state.players.find((p) => p.barbarian);
    if (wild) {
      const atTheGate = this.state.cities.filter(
        (c) =>
          c.owner === this.viewerId &&
          this.state.units.some(
            (u) => u.owner === wild.id && Math.max(Math.abs(u.x - c.x), Math.abs(u.y - c.y)) <= 1,
          ),
      );
      for (const city of atTheGate) {
        if (this.raidersAtTheGate.has(city.id)) continue;
        this.raidersAtTheGate.add(city.id);
        lines.push(`There are raiders at the gate of ${city.name}. Somebody should be standing in it.`);
      }
      // Forgotten once they have gone, so the next band gets its own warning.
      for (const id of [...this.raidersAtTheGate]) {
        if (!atTheGate.some((c) => c.id === id)) this.raidersAtTheGate.delete(id);
      }
    }

    if (lines.length === 0) return;
    audio.play('alarm', 0);
    openNotice(lines.length === 1 ? 'Something has happened' : 'Things have happened', lines);
  }

  private promptFollyNews(): void {
    if (isOver(this.state)) return;
    const fresh = this.state.log.slice(this.follyNewsSeen);
    this.follyNewsSeen = this.state.log.length;
    const lines = fresh
      .filter(
        (e) =>
          (e.cue === 'folly' || e.cue === 'folly-race') &&
          (e.player === null || e.player === this.viewerId),
      )
      .map((e) => e.text);
    if (lines.length === 0) return;
    openNotice(lines.length === 1 ? 'A folly' : 'The follies', lines);
  }

  /**
   * Section 67: ask what to add to the capital, when the empire has earned one.
   *
   * Offered rather than sold, and asked at the top of the turn beside the other
   * things the council wants a decision about. `prideDue` owns when -- a score
   * milestone, and an empire that is content and fed right now -- so this only
   * has to put the question.
   */
  private promptPrideIfDue(): void {
    if (isModalOpen() || isOver(this.state)) return;
    if (!prideDue(this.state, this.viewerId)) return;
    openPrideOffer(this.state, this.viewerId, (arriving) => {
      this.playLogCues();
      this.refreshHud();
      // Then show it: the capital, with the new piece fading into place.
      const seat = capitalOf(this.state, this.viewerId);
      if (seat) {
        openCityPanel(this.state, seat, () => this.refreshHud(), (u) => this.select(u), arriving);
      }
    });
  }

  /**
   * Ask about any promotion the player has not answered yet.
   *
   * Driven off what a unit is owed rather than a queue of events, so
   * promotions earned during an AI turn, or several at once, all get asked
   * about eventually and none can be lost. One at a time, and only when
   * nothing else is open.
   */
  private promptPerkIfOwed(): void {
    if (isModalOpen() || isOver(this.state)) return;
    const unit = playerUnits(this.state, this.viewerId).find((u) => owedPerks(u) > 0);
    if (!unit) return;
    const options = perkChoices(unit, flagsOf(this.state.players[this.viewerId]));
    if (options.length === 0) return;
    openPerkMenu(unitType(unit.type).name, this.state.players[this.viewerId].faction, options, (id) => {
      unit.perks = [...(unit.perks ?? []), id];
      this.refreshSidebar();
      // There may be more than one waiting -- but the menu that took this
      // answer is still on screen, and a second one cannot open underneath it.
      afterModalCloses(() => this.promptPerkIfOwed());
    });
  }

  /**
   * Raise a city that has finished what it was making and has no new orders.
   *
   * Only cities set to `ask`, which is the default. A city told to pick the
   * next thing itself, or to bank the shields, has already answered this and is
   * never raised again.
   *
   * One a turn, deliberately. Walking the player through every idle city in one
   * go would mean re-opening the panel from inside its own change handler,
   * which re-renders itself -- and the two would fight. The per-city setting is
   * the real answer to not wanting to be asked, and it is two clicks away in
   * the panel this opens.
   */
  private promptBuildIfIdle(): void {
    if (isModalOpen() || isOver(this.state)) return;
    // Coin, Study and Placating all mean "nothing in particular", and a city on
    // any of them is a city waiting to be told. This used to ask about Coin
    // alone, so a city parked on Study under Ask me was never asked again --
    // reported from a real game.
    const city = needsOrders(this.state, this.viewerId).find(
      (c) => !this.askedCities.has(c.id),
    );
    if (!city) return;
    // Remembered whether or not anything is chosen, so that closing the panel
    // moves on to the next city rather than reopening this one for ever.
    this.askedCities.add(city.id);
    openCityPanel(this.state, city, () => this.refreshHud(), (u) => this.select(u));
  }

  private promptResearchIfIdle(): void {
    const player = this.state.players[this.viewerId];
    if (player.researching || isModalOpen() || isOver(this.state)) return;
    if (researchableTechs(player).length === 0) return;
    openTechPanel(this.state, player, () => this.refreshHud());
  }

  /**
   * The picture for how this game ended, from the winner's point of view.
   *
   * Conquest and dominance share a scene: both are "you beat them", and the
   * difference between wiping somebody out and merely holding most of the
   * world is not one a picture can carry. Points has its own, because losing
   * patience is a different ending from winning.
   *
   * A save from before the ending was recorded falls back to conquest, which
   * is right for two routes out of three.
   */
  private victoryArt(winner: Player | null): string {
    const base = import.meta.env.BASE_URL;
    const root = base.endsWith('/') ? base : `${base}/`;
    // A draw has no side, so it has one picture with both of them in it.
    if (!winner) return `${root}victory/draw.jpg`;
    // The two built endings have one scene each, whoever is looking at it.
    if (
      this.state.victory === 'portal' ||
      this.state.victory === 'object' ||
      this.state.victory === 'hive'
    ) {
      // The Hive's own screen is filed under the advance that grants it rather
      // than under the victory kind, as the other two are under theirs.
      const art = this.state.victory === 'hive' ? 'all-is-the-hive' : this.state.victory;
      return `${root}victory/${art}.jpg`;
    }
    const kind = this.state.victory === 'points' ? 'points' : 'conquest';
    return `${root}victory/${kind}-${winner.faction}.jpg`;
  }

  /** One line about how it ended, rather than merely that it did. */
  private victoryLine(winner: Player | null, you: boolean): string {
    if (!winner) {
      return (
        'Everything was counted twice and came out the same both times. ' +
        'Both sides have declared the result a technicality and gone home.'
      );
    }
    if (this.state.victory === 'portal') {
      return you
        ? 'Something came through the Portal and everybody cheered. It has put collars on ' +
          'everybody. Everybody is still cheering.'
        : 'Ten turns was the whole of the warning. Something came through, and the Horde is ' +
          'delighted about it for reasons nobody can follow.';
    }
    if (this.state.victory === 'object') {
      return you
        ? 'Somebody pressed the button. The wars have stopped and there is a quiz on ' +
          'Thursdays. Nobody remembers voting for this.'
        : 'Nobody was told there was a button. Somebody pressed it anyway, and now there is ' +
          'a quiz night, and the Horde turns out to be quite good at it.';
    }
    if (this.state.victory === 'points') {
      return you
        ? 'Turn ' + this.state.settings.maxTurns +
          ' arrives and somebody totals the columns. It is you. Nobody cheers.'
        : 'The clock ran out and the sums were done by people who were not there.';
    }
    if (this.state.victory === 'dominance') {
      return you
        ? 'Most of the world is yours and has stayed that way long enough that ' +
          'the rest has stopped arguing about it.'
        : `${escapeHtml(winner.name)} holds most of the world, and holding it is the whole argument.`;
    }
    return you
      ? 'History will record this as inevitable. History was not watching turns 4 through 30.'
      : 'The survivors have agreed never to discuss what happened here.';
  }

  private showVictory(): void {
    // Null on a draw, which is the whole point of it: nobody won.
    const winner = this.state.winner === null ? null : this.state.players[this.state.winner];
    const you = winner !== null && winner.id === this.viewerId;
    audio.playMusic('victory');
    // Show the breakdown, not just a total: a player who lost on points
    // deserves to see which column beat them.
    const scores = this.state.players
      .map((p) => {
        const s = scoreBreakdown(this.state, p.id);
        return `
          <div class="stat-row">
            <span class="label" style="color:${p.color}">${escapeHtml(p.name)}</span>
            <span class="value">${s.total} pts</span>
          </div>
          <div class="stat-row">
            <span class="label muted" style="padding-left:12px">citizens · advances · structures</span>
            <span class="value muted">${s.population} + ${s.advances} + ${s.buildings}</span>
          </div>`;
      })
      .join('');

    openModal({
      title: !winner ? 'Nobody has won' : you ? 'You have won' : 'You have lost',
      width: 'min(760px, 96vw)',
      // No way to dismiss it onto a finished map. The game is over: there is
      // nothing behind this to go back to, and closing it used to leave the
      // player looking at a board that would never move again with no way
      // forward but the toolbar.
      sticky: true,
      body: `
        <img class="victory-art" src="${this.victoryArt(winner)}" alt="" />
        <div class="panel-body">
          <p style="font-size:16px">${
            winner
              ? `${escapeHtml(winner.name)} comes out on top after ${this.state.turn} ` +
                `${this.state.turn === 1 ? 'turn' : 'turns'}.`
              : `After ${this.state.turn} ${this.state.turn === 1 ? 'turn' : 'turns'} ` +
                'the two sides are exactly level.'
          }</p>
          <div class="stat-row">
            <span class="label">How it ended</span>
            <span class="value">${escapeHtml(VICTORY_ROUTES[this.state.victory ?? 'conquest'])}</span>
          </div>
          ${scores}
          <p class="flavor">${this.victoryLine(winner, you)}</p>
        </div>
        <div class="button-row" style="justify-content:flex-end">
          <button class="small" id="btn-keep" title="${
            you
              ? 'Carry on. Nobody will declare a winner again.'
              : 'Carry on regardless. Nobody will declare a winner again.'
          }">Keep Playing</button>
          <button class="small" id="btn-load">Load a Game</button>
          ${
            canReplay(this.state)
              ? '<button class="small" id="btn-replay" title="The whole game again, turn by turn">Watch It Again</button>'
              : ''
          }
          <button class="primary" id="btn-again">Another Go</button>
        </div>`,
      onMount: (root, close) => {
        // Art that has not been drawn yet leaves a broken-image icon in the
        // middle of the ending, which is worse than no picture. The draw
        // scene is prompted but not yet made.
        const art = root.querySelector<HTMLImageElement>('.victory-art');
        art?.addEventListener('error', () => art.remove());
        root.querySelector('#btn-again')?.addEventListener('click', () => {
          close();
          this.openNewGame();
        });
        root.querySelector('#btn-load')?.addEventListener('click', () => {
          close();
          this.openSaves();
        });
        root.querySelector('#btn-replay')?.addEventListener('click', () => {
          close();
          openReplay(this.state, () => this.showVictory());
        });
        root.querySelector('#btn-keep')?.addEventListener('click', () => {
          continuePlaying(this.state);
          close();
          // Back off the victory theme: the game is running again.
          audio.playMusic('world');
          this.refreshHud();
          this.refreshSidebar();
          this.selectNextIdle();
          this.playLogCues();
        });
      },
    });
  }

  /** Something the player tried to do and could not. Sounds like refusal. */
  private flash(message: string): void {
    audio.play('blocked');
    this.notify(message, 'k-bad');
  }

  /**
   * A neutral or positive aside, such as "Game saved". Deliberately separate
   * from `flash`: routing both through one method meant saving a game played
   * the rejection sound.
   */
  private notify(message: string, cls = 'k-info'): void {
    const box = el('logbox');
    const div = document.createElement('div');
    div.className = `entry ${cls}`;
    div.textContent = message;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    this.markLogScrolled();
  }

  /**
   * Say whether the log has anything above what it is showing.
   *
   * The box pins itself to the newest line, so as soon as there is more news
   * than room the oldest visible line is cut through the middle -- which
   * reads as a broken panel rather than a scrolled one. The class lets the
   * stylesheet fade that edge, and only while it is true.
   */
  private markLogScrolled(): void {
    const box = el('logbox');
    box.classList.toggle('scrolled', box.scrollTop > 1);
  }

  // ----------------------------------------------------------------- input

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resize());
    // Scrolling the log by hand is the other way the top edge stops being the
    // top of the news.
    el('logbox').addEventListener('scroll', () => this.markLogScrolled());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Browsers block all playback until the user has interacted with the page,
    // so the soundtrack starts on whatever they touch first.
    // Listen for several kinds of first contact, not just pointerdown: some
    // input paths deliver mousedown or touchstart without a pointer event, and
    // missing the gesture means the soundtrack never starts at all.
    const startAudio = () => {
      audio.unlock();
      // Pick the theme that fits the situation rather than always opening calm.
      this.updateMusic();
      this.refreshMuteButton();
      for (const type of AUDIO_UNLOCK_EVENTS) {
        window.removeEventListener(type, startAudio);
      }
    };
    for (const type of AUDIO_UNLOCK_EVENTS) {
      window.addEventListener(type, startAudio);
    }

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        const t = this.tileFromEvent(e);
        // Road To is answered by whichever button the player reaches for.
        // Right-click is *this game's* gesture for "go there", so a player who
        // arms Road To and then right-clicks has said exactly what they meant --
        // and used to get a plain march, because only the left button was
        // listening. Reported from a real game at turn 31.
        if (t && this.clickWhileBurrowArmed(t.x, t.y)) return;
        if (t && this.clickWhileRoadArmed(t.x, t.y)) return;
        if (t && this.clickWhileIrrigateArmed(t.x, t.y)) return;
        if (t && this.clickWhileLandingArmed(t.x, t.y)) return;
        if (t) this.actOn(t.x, t.y);
        return;
      }
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Capture is an optimisation for dragging outside the canvas; if the
        // browser refuses it, panning still works without it.
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size > 1) {
        // Section 182: a second finger means pinch, and never a pan or a tap.
        // `dragMoved` is pushed past the slop so the lift at the end of a
        // pinch is not read as a click on whatever was under one of them.
        this.pinchFrom = this.pinchSpread();
        this.dragging = false;
        this.dragMoved = Infinity;
        this.canvas.classList.remove('panning');
        return;
      }

      this.dragging = true;
      // Taking hold of the view cancels the look the turn was owed. A camera
      // that yanks itself out of your hand is worse than one that stayed put.
      this.owedLook = false;
      this.dragMoved = 0;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.pointers.has(e.pointerId)) {
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (this.pointers.size > 1) {
        this.pinch();
        return;
      }

      const t = this.tileFromEvent(e);
      this.overlay.hover = t;
      this.updatePathPreview();
      if (!this.selected) this.refreshSidebar();

      if (!this.dragging || !this.lastPointer) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.dragMoved += Math.abs(dx) + Math.abs(dy);
      if (this.dragMoved > 4) {
        this.canvas.classList.add('panning');
        this.camera.panByScreen(dx, dy);
      }
      this.lastPointer = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('pointerup', (e) => {
      this.releasePointer(e.pointerId);
      if (!this.dragging) return;
      this.dragging = false;
      this.canvas.classList.remove('panning');
      if (this.dragMoved <= 4) {
        const t = this.tileFromEvent(e);
        if (t) this.onLeftClick(t.x, t.y, e.pointerType === 'touch');
      }
      this.lastPointer = null;
    });
    this.canvas.addEventListener('pointercancel', (e) => {
      this.releasePointer(e.pointerId);
      this.dragging = false;
      this.canvas.classList.remove('panning');
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        this.camera.zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - rect.left, e.clientY - rect.top);
      },
      { passive: false },
    );

    this.minimapCanvas.addEventListener('pointerdown', (e) => {
      const rect = this.minimapCanvas.getBoundingClientRect();
      const t = this.minimap.tileAt(e.clientX - rect.left, e.clientY - rect.top);
      this.camera.centerOnTile(t.x, t.y);
    });

    // The full text of any label a narrow window has cut short, on hover.
    installOverflowTips();
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.held.delete(e.key));
    window.addEventListener('blur', () => this.held.clear());

    el<HTMLButtonElement>('btn-new').addEventListener('click', () => this.openNewGame());
    el<HTMLButtonElement>('btn-save').addEventListener('click', () => this.openSaves());
    el<HTMLButtonElement>('btn-advisors').addEventListener('click', () =>
      openAdvisors(this.state, this.viewerId),
    );
    el<HTMLButtonElement>('btn-talks').addEventListener('click', () =>
      openTalks(this.state, this.viewerId, () => this.afterTalks()),
    );
    el<HTMLButtonElement>('btn-report').addEventListener('click', () =>
      openHordeReport(this.state, this.viewerId, (c) => this.openCity(c), () => this.refreshHud()),
    );
    el<HTMLButtonElement>('btn-pedia').addEventListener('click', () =>
      openPedia(this.state, this.state.players[this.viewerId], this.selected?.type),
    );
    el<HTMLButtonElement>('btn-mute').addEventListener('click', () =>
      openAudioMenu(() => this.refreshMuteButton()),
    );
    // Section 182: on a phone the minimap is a sheet rather than a corner
    // panel, and this is the one tap that brings it up. The button is hidden
    // by CSS on anything wide enough to show the minimap where it has always
    // been, so on a desktop this listener never fires.
    el<HTMLButtonElement>('btn-minimap').addEventListener('click', () =>
      this.showMinimapSheet(!el('game').classList.contains('minimap-up')),
    );
    // Section 182 slice 5: the four controls that were a key and nothing
    // else. They live in the map sheet because every one of them answers
    // "what am I looking at", which is the sheet's own question. Wired once:
    // unlike the panel's buttons these elements are never rebuilt.
    el<HTMLButtonElement>('btn-grid').addEventListener('click', () => {
      this.overlay.showGrid = !this.overlay.showGrid;
      this.refreshMapSheet();
    });
    el<HTMLButtonElement>('btn-borders').addEventListener('click', () => {
      this.overlay.showBorders = !this.overlay.showBorders;
      this.refreshMapSheet();
    });
    el<HTMLButtonElement>('btn-zoomreset').addEventListener('click', () =>
      this.camera.zoomAt(2 - this.camera.zoomIndex, this.canvas.width / 2, this.canvas.height / 2),
    );
    el<HTMLButtonElement>('btn-centre').addEventListener('click', () => {
      const unit = this.selected;
      if (!unit) return;
      this.camera.centerOnTile(unit.x, unit.y);
      // Same reasoning as a tap on the small map: you asked to be taken
      // somewhere, so the sheet that took you there gets out of the way.
      this.showMinimapSheet(false);
    });
    // Tapping the small map is "take me there", and taking you there is the
    // end of the errand: the sheet closes so you can see where you landed.
    this.minimapCanvas.addEventListener('pointerup', () => this.showMinimapSheet(false));
    // Said from the stored preference at once, not on the first click. The page
    // ships reading "Sound: on", and this only ran when somebody touched something
    // -- so a player who had muted the game reloaded into a button claiming the
    // sound was on while it was not, and pressing M then did the opposite of what
    // the label promised.
    this.refreshMuteButton();
    el<HTMLButtonElement>('btn-endturn').addEventListener('click', () => this.endTurn());
    // Whatever a narrow window has no room for folds into a More menu. After the
    // buttons are wired, because the menu clicks the real ones.
    installTopbarMore();
    el<HTMLButtonElement>('btn-tech').addEventListener('click', () =>
      openTechPanel(this.state, this.state.players[this.viewerId], () => this.refreshHud()),
    );
  }

  /** Any enemy unit the local player can see right now. */
  private enemyInSight(): boolean {
    const viewer = this.state.players[this.viewerId];
    for (const u of this.state.units) {
      if (u.owner === this.viewerId) continue;
      if (viewer.visible[idx(u.x, u.y, this.state.width)]) return true;
    }
    return false;
  }

  /**
   * Switch between the world and battle themes as enemies come and go.
   *
   * Deliberately only enemy *units* count. Enemy cities never move, so once
   * your border touched theirs the battle theme would simply never stop.
   *
   * The linger is what makes it listenable: without it, a scout stepping in and
   * out of sight would flip the soundtrack back and forth every single turn.
   */
  private updateMusic(): void {
    // The victory theme outranks everything.
    if (isOver(this.state)) return;
    if (this.enemyInSight()) {
      this.calmAgainOnTurn = this.state.turn + BATTLE_LINGER_TURNS;
    }
    audio.playMusic(this.state.turn <= this.calmAgainOnTurn ? 'battle' : 'world');
  }

  private toggleMute(): void {
    audio.toggleMute();
    this.refreshMuteButton();
  }

  private refreshMuteButton(): void {
    el('btn-mute').textContent = audio.muted ? 'Sound: off' : 'Sound: on';
  }

  /** The first screen: start something, or pick up something saved. */
  private openTitle(): void {
    openTitleMenu(
      () => this.openNewGame(),
      () => this.openSaves(),
    );
  }

  private openNewGame(): void {
    openNewGameMenu(this.state.players[this.viewerId].faction, (options) =>
      this.startGame(options),
    );
  }

  private openSaves(): void {
    openSaveMenu(
      this.state,
      (loaded) => {
        this.adopt(loaded);
        this.selectNextIdle();
        this.notify('Game loaded.', 'k-good');
      },
      (message, ok) => (ok ? this.notify(message, 'k-good') : this.flash(message)),
    );
  }

  private tileFromEvent(e: PointerEvent): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const t = this.camera.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
    if (t.x < 0 || t.y < 0 || t.x >= this.state.width || t.y >= this.state.height) return null;
    return t;
  }

  /**
   * Arm an ability, so the next click on the map picks a target for it.
   *
   * Refuses up front and says why rather than arming into a state where every
   * click is silently rejected -- a mode you cannot get out of and that does
   * nothing is worse than no mode at all.
   */
  private arm(ability: AbilityId): void {
    const unit = this.selected;
    if (!unit || unit.owner !== this.viewerId) return;
    if (this.armed === ability) {
      this.disarm();
      return;
    }
    const blocked = abilityReady(unit, ability);
    if (blocked) {
      this.flash(blocked);
      return;
    }
    const targets = abilityTargets(this.state, unit, ability);
    if (targets.length === 0) {
      this.flash(`Nothing in reach to ${ABILITIES[ability].verb}.`);
      return;
    }
    this.armed = ability;
    this.refreshOverlays();
    this.refreshSidebar();
    this.notify(`${ABILITIES[ability].label}: pick a target. Escape to cancel.`);
  }

  private disarm(redraw = true): void {
    if (this.armed === null) return;
    this.armed = null;
    this.overlay.targets = null;
    if (redraw) {
      this.refreshOverlays();
      this.refreshSidebar();
    }
  }

  /**
   * Handle a click while an ability is armed. Returns whether the click was
   * consumed, so a miss cannot fall through and order a march instead.
   */
  /**
   * Play a unit's attack animation, if it has art for one.
   *
   * Asked of the sprite cache rather than a table, so a creature whose
   * animation has not loaded (or does not exist) simply does not animate.
   */
  /** Can the viewer see this tile right now? */
  private canSee(x: number, y: number): boolean {
    return this.state.players[this.viewerId].visible[idx(x, y, this.state.width)] === 1;
  }

  /** Ground the viewer has laid eyes on at some point, lit or not. */
  private hasSeen(x: number, y: number): boolean {
    return this.state.players[this.viewerId].explored[idx(x, y, this.state.width)] === 1;
  }

  private animateAttack(unit: Unit): void {
    const frames = this.renderer.sprites.attackFrames(unit.type);
    if (frames) this.renderer.animator.attack(unit.id, frames.length);
  }

  private clickWhileArmed(x: number, y: number): boolean {
    const unit = this.selected;
    const ability = this.armed;
    if (!unit || ability === null) return false;

    const target = abilityTargets(this.state, unit, ability).find((t) => t.x === x && t.y === y);
    if (!target) {
      this.disarm();
      this.flash('Not a target. Ability cancelled.');
      return true;
    }

    const from = { x: unit.x, y: unit.y };
    this.animateAttack(unit);
    const outcome = useAbility(this.state, unit, ability, target);
    this.disarm(false);
    if (!outcome.ok) {
      this.flash(outcome.reason ?? 'That did not work.');
      return true;
    }

    // The interface knows which creature acted, so it can throw the right
    // thing; the log only knows that a fight happened.
    const thrown = PROJECTILES[unitType(unit.type).base];
    if (ability === 'ranged' && thrown) {
      this.effects.spawn(thrown.effect, x, y, { from });
      audio.play(thrown.sound, 0);
    }
    this.playLogCues();
    this.refreshOverlays();
    this.refreshSidebar();
    this.refreshHud();
    this.promptPerkIfOwed();
    return true;
  }

  /** Distance between the first two fingers, or 0 if there are not two. */
  private pinchSpread(): number {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /**
   * Section 182: pinch to zoom, in the steps the camera actually has.
   *
   * `camera.zoomAt` moves by whole levels out of `ZOOM_LEVELS` -- there is no
   * continuous zoom to drive, and inventing one here would mean the pinch and
   * the wheel disagreed about what the zoom is. So a pinch is read the way a
   * wheel notch is: each `PINCH_STEP` of spread is one level, and the spread it
   * is measured from resets after every step, which lets a long slow pinch walk
   * the whole range without ever letting go.
   *
   * The midpoint between the fingers is the pin, so the thing between them
   * stays put -- the same contract `zoomAt` keeps for the pointer.
   */
  private pinch(): void {
    const spread = this.pinchSpread();
    if (!spread || this.pinchFrom === null) return;
    const ratio = spread / this.pinchFrom;
    const step = ratio >= PINCH_STEP ? 1 : ratio <= 1 / PINCH_STEP ? -1 : 0;
    if (step === 0) return;
    const [a, b] = [...this.pointers.values()];
    const rect = this.canvas.getBoundingClientRect();
    this.camera.zoomAt(step, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
    this.pinchFrom = spread;
  }

  /** A finger lifted or was taken away; the pinch it was half of is over. */
  private releasePointer(id: number): void {
    this.pointers.delete(id);
    if (this.pointers.size < 2) this.pinchFrom = null;
  }

  /**
   * Section 182: tap again to order, **and only where a tap would not already**.
   *
   * Jeremy's ruling, narrowed twice by what the code turned out to do. A left
   * click on open ground is already a march at any distance, and the four
   * armed confirms already run on it, so charging every order two taps would
   * have paid for a case two tiles wide: your own town, and a tile one of your
   * own units stands on. On both a tap means *select* -- open the town, pick
   * up the other unit -- and right-click is the only way to say "no, walk this
   * one in there".
   *
   * **Then the second of those two turned out not to exist.** `movement.ts`:
   * "Tiles occupied by friendly units are pathable but not valid
   * destinations." There is one unit to a tile, so a right-click there does
   * not move anybody either, and an offer to send one would have been an offer
   * the game refuses. Found by driving the real thing in a browser, where the
   * tap armed, fired, re-selected and moved nobody. So this is your own town,
   * and nothing else.
   *
   * The first tap does its ordinary thing and remembers the pair. Nothing is
   * remembered unless the held unit could actually be ordered there, so a tap
   * on a city across the sea arms nothing and the next tap opens it as usual.
   * There is **no timer**: the offer is cancelled by tapping anywhere else,
   * which is predictable in a way that "within two seconds" is not.
   *
   * Returns true when it has handled the tap.
   */
  private tapAgainHandled(x: number, y: number, ourTown: boolean): boolean {
    const armed = this.tapAgain;
    if (armed && armed.x === x && armed.y === y) {
      const unit = this.state.units.find((u) => u.id === armed.unitId);
      this.tapAgain = null;
      if (unit && unit.owner === this.viewerId) {
        this.select(unit);
        this.actOn(x, y);
        return true;
      }
      return false;
    }

    this.tapAgain = null;
    const held = this.selected;
    if (!ourTown || !held || (held.x === x && held.y === y)) return false;
    const i = idx(x, y, this.state.width);
    const couldGo =
      this.overlay.attacks?.has(i) || this.overlay.reachable?.has(i) || !!routeTo(this.state, held, x, y);
    if (!couldGo) return false;
    this.tapAgain = { x, y, unitId: held.id };
    this.flash(`Tap again to send the ${unitType(held.type).name} here.`);
    return false;
  }

  private onLeftClick(x: number, y: number, fromTouch = false): void {
    if (this.clickWhileBurrowArmed(x, y)) return;
    if (this.clickWhileRoadArmed(x, y)) return;
    if (this.clickWhileIrrigateArmed(x, y)) return;
    if (this.clickWhileLandingArmed(x, y)) return;
    if (this.clickWhileArmed(x, y)) return;
    const unit = unitAt(this.state, x, y);
    const city = cityAt(this.state, x, y);
    const visible = this.state.players[this.viewerId].visible[idx(x, y, this.state.width)] === 1;
    const mine = unit && unit.owner === this.viewerId && visible;
    const myCity = city && city.owner === this.viewerId;

    if (fromTouch && this.tapAgainHandled(x, y, !!myCity)) return;

    // Your own city wins the tile, whatever is standing on it. Resting units
    // were already handled this way -- they are drawn as a number on the city
    // rather than on the tile, so selecting one would select something
    // invisible. A unit with no orders yet was not, and it took the first click
    // while the city took the second.
    //
    // Which made the double click start exactly when a city finished building
    // something, because what a city builds stands on the tile awake. The city
    // panel lists everything standing here, so nothing is stranded by this.
    if (myCity) {
      this.openCity(city);
      return;
    }

    if (mine && this.overlay.selectedUnitId !== unit.id) {
      this.select(unit);
      return;
    }

    // Left-click on open ground is a move order at any distance. It used to
    // act only within this turn's reach, so clicking anywhere further simply
    // deselected the unit and nothing happened -- which reads as the game
    // ignoring the click. Longer marches are carried over turn by turn.
    const selected = this.selected;
    if (selected) {
      const i = idx(x, y, this.state.width);
      if (this.overlay.attacks?.has(i) || this.overlay.reachable?.has(i)) {
        this.actOn(x, y);
        return;
      }
      if (routeTo(this.state, selected, x, y)) {
        this.actOn(x, y);
        return;
      }
    }
    this.select(null);
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      this.openSaves();
      return;
    }
    if (e.key in PAN_KEYS) {
      this.held.add(e.key);
      e.preventDefault();
      return;
    }
    if (isModalOpen()) return;
    const unit = this.selected;
    // Section 112: Shift and a letter sets a worker to work the land, the way
    // Shift+R sends it off laying a road. Asked first, because I, M and C already
    // mean the report, the sound and centring -- and still do without Shift, or on
    // anybody who is not a worker.
    if (e.shiftKey && unit && unit.owner === this.viewerId && unitType(unit.type).works) {
      const job = JOBS.find((j) => JOB_KEY[j].toLowerCase() === e.key.toLowerCase());
      if (job) {
        this.orderImprove(job);
        return;
      }
      if (e.key.toLowerCase() === 'w') {
        this.orderIrrigateTo();
        return;
      }
      if (e.key.toLowerCase() === 'a') {
        this.toggleAutoWork();
        return;
      }
    }
    switch (e.key.toLowerCase()) {
      case 'enter':
        this.endTurn();
        break;
      case ' ':
        e.preventDefault();
        this.orderSkip();
        break;
      case 'g':
        // **Three things have wanted this key, and two of them were dead.**
        //
        // Section 102 put Build Post in the `default:` branch below, which only
        // runs when no `case` matched. Section 125 then added this `case 'g'`
        // for the Hive's burrowing -- and a third `case 'g'`, the grid toggle,
        // sat further down the same switch where JavaScript could never reach
        // it, because a duplicate case label is unreachable code.
        //
        // So the button said "Build Post (G)", the Orcpedia said G, and the key
        // sank a Burrower or did nothing at all. Measured in the running game
        // before changing it: a Peon standing on legal ground, pressing G,
        // started no post and did not toggle the grid.
        //
        // Dispatched by what the selected unit can actually do, worst-specific
        // first, with the view toggle as the fallback for when no unit claims
        // it. Shift still asks where, matching Road To.
        if (unit && canBuildPost(this.state, unit).ok) {
          this.orderPost();
          return;
        }
        if (unit && unit.owner === this.viewerId && burrows(unit)) {
          if (e.shiftKey) this.orderBurrow();
          else this.orderSink();
          return;
        }
        this.overlay.showGrid = !this.overlay.showGrid;
        return;
      case 'f':
        this.orderFortify();
        break;
      case 'h':
        this.orderMend();
        break;
      case 's':
        this.orderSentry();
        break;
      case 'b':
        this.orderFound();
        break;
      case 'n':
        this.selectNextIdle();
        break;
      case 'c':
        if (unit) this.camera.centerOnTile(unit.x, unit.y);
        break;
      case 't':
        openTechPanel(this.state, this.state.players[this.viewerId], () => this.refreshHud());
        break;
      case 'v':
        // Section 117: each side's land, on or off.
        this.overlay.showBorders = !this.overlay.showBorders;
        this.notify(this.overlay.showBorders ? 'Borders shown.' : 'Borders hidden.');
        break;
      case 'm':
        this.toggleMute();
        break;
      case 'p':
        openPedia(this.state, this.state.players[this.viewerId], this.selected?.type);
        break;
      case 'a':
        openAdvisors(this.state, this.viewerId);
        break;
      case 'i':
        openHordeReport(this.state, this.viewerId, (c) => this.openCity(c), () => this.refreshHud());
        break;
      case 'u':
        if (e.shiftKey) this.orderUpgrade();
        else this.orderResupply();
        break;
      case 'x':
        this.orderHalt();
        break;
      case 'e':
        this.orderExplore();
        break;
      case 'w':
        this.orderAllAshore();
        break;
      case ',':
        this.cycleCity(-1);
        break;
      case '.':
        this.cycleCity(1);
        break;
      case 'o': {
        // The city under the selected unit, which is the one the panel is
        // already offering a button for.
        const here = unit && cityAt(this.state, unit.x, unit.y);
        if (here && here.owner === this.viewerId) this.openCity(here);
        break;
      }
      case '+':
      case '=':
        this.camera.zoomAt(1, this.canvas.width / 2, this.canvas.height / 2);
        break;
      case '-':
        this.camera.zoomAt(-1, this.canvas.width / 2, this.canvas.height / 2);
        break;
      case '0':
        this.camera.zoomAt(2 - this.camera.zoomIndex, this.canvas.width / 2, this.canvas.height / 2);
        break;
      case '?':
      case '/':
        openShortcuts();
        break;
      case 'escape':
        // Back out of the ability first: escape should undo the most recent
        // thing, not drop the selection out from under it.
        if (this.burrowArmed) {
          this.burrowArmed = false;
          this.refreshSidebar();
        }
        if (this.roadArmed || this.irrigateArmed || this.landingArmed !== null) {
          this.roadArmed = false;
          this.irrigateArmed = false;
          this.landingArmed = null;
          this.refreshOverlays();
          this.refreshSidebar();
        } else if (this.armed !== null) this.disarm();
        else this.select(null);
        break;
      default: {
        // Abilities answer to the key printed on their own button, whatever
        // that key is. Hardcoding two of the five is how Reload, Split and
        // Drain came to advertise shortcuts that did nothing.
        if (!unit) break;
        const pressed = e.key.toLowerCase();
        // R lays a road for a worker. No worker has Ranged, so the key is free on
        // exactly the units that can dig, and is still Ranged for everyone else.
        if (pressed === 'r' && unitType(unit.type).works) {
          // Shift+R lays one all the way to a tile you click; R lays one here.
          if (e.shiftKey) this.orderRoadTo();
          else this.orderRoad();
          break;
        }
        // G puts up a garrison post, on the units that can build one. No
        // ability uses G, and no soldier can build one anyway.
        if (pressed === 'g' && canBuildPost(this.state, unit).ok) {
          this.orderPost();
          break;
        }
        // Q raises a Caravan. **Not V**, which was the first choice and would
        // have been a fourth dead shortcut: `case 'v'` toggles borders above,
        // and this branch only runs when no case matched. Q is claimed by no
        // case and no ability, which is the whole of the test.
        if (pressed === 'q' && canBuildCaravan(this.state, unit).ok) {
          this.orderCaravan();
          break;
        }
        // P tears up a road. Free on every unit that can do it: no soldier has an
        // ability on P, and a worker cannot pillage at all.
        if (pressed === 'p' && canPillage(this.state, unit).ok) {
          this.orderPillage();
          break;
        }
        const ability = abilitiesOf(unit).find((a) => ABILITIES[a].key === pressed);
        if (ability) this.arm(ability);
        break;
      }
    }
  }

  // ------------------------------------------------------------------- HUD

  /**
   * Section 124: the countdown, where it can be seen.
   *
   * Fifteen turns of holding a city is the tensest stretch the game has, and
   * it was a line of text in a log that scrolls. Reported from play: *"for the
   * portal we should visibly see a countdown of turns left in the UI"*.
   *
   * Shown to **both sides**, because the opening is told to everybody -- it is
   * the one secret the game deliberately does not keep -- and the side that
   * did not build it needs the number far more than the side that did. The
   * edge burns while it is somebody else's.
   */
  private refreshEndingClock(): void {
    const chip = el('stat-ending');
    const open = this.state.cities
      .map((c) => ({ city: c, left: endingTurnsLeft(this.state, c) }))
      .filter((o): o is { city: City; left: number } => o.left !== null)
      // The one about to land, if somehow two are running.
      .sort((a, b) => a.left - b.left)[0];
    if (!open) {
      chip.hidden = true;
      chip.classList.remove('theirs');
      return;
    }
    const mine = open.city.owner === this.viewerId;
    const what = portalOpen(open.city) ? 'Portal' : 'Object';
    chip.hidden = false;
    chip.classList.toggle('theirs', !mine);
    chip.textContent = mine
      ? `${what} · ${open.left} ${open.left === 1 ? 'turn' : 'turns'} to hold`
      : `${what} in ${open.city.name} · ${open.left} ${open.left === 1 ? 'turn' : 'turns'}`;
    chip.title = mine
      ? 'Hold the city until this runs out.'
      : 'Take that city before this runs out.';
  }

  private refreshHud(): void {
    this.refreshEndTurn();
    const p = this.state.players[this.viewerId];
    const faction = FACTIONS[p.faction];
    el('stat-civ').textContent = faction.civName;
    el('stat-turn').textContent = `Turn ${this.state.turn}`;
    el('stat-gold').textContent = `${p.gold}g`;
    // Section 116: the talks, and how long the peace has left while there is one.
    const talks = el<HTMLButtonElement>('btn-talks');
    // Section 125: somebody who will actually sit down. The Hivekin hold a
    // player slot and are a contender in every other respect, but they do not
    // come to a table, so offering the button against them would open a screen
    // that has nobody to put in it.
    const rival = this.state.players.find(
      (o) => o.id !== p.id && !o.barbarian && o.alive && canTalk(o.faction),
    );
    talks.hidden = !PEACE.enabled || !rival || !canTalk(p.faction);
    talks.textContent = rival && atPeace(this.state, p.id, rival.id) ? `Peace · ${peaceLeft(this.state, p.id, rival.id)}` : 'Talks';

    const research = p.researching ? TECHS_BY_ID[p.researching] : null;
    // The turns are on the chip and not only behind the advances screen: doing
    // the division yourself every turn was the whole complaint.
    el('stat-research').textContent = research
      ? `${research.name} — ${p.beakers}/${techCost(p, research)} · ${etaText(this.state, p.id)}`
      : 'Researching nothing in particular';

    this.refreshEndingClock();
    this.refreshLog();
    this.refreshOverlays();
    this.refreshSidebar();
    this.updateMusic();
  }

  private refreshLog(): void {
    const box = el('logbox');
    const mine = this.state.log.filter((e) => e.player === null || e.player === this.viewerId);
    box.innerHTML = mine
      .slice(-40)
      .map(
        (e) =>
          `<div class="entry k-${e.kind}"><span class="muted">T${e.turn}</span> ${escapeHtml(e.text)}</div>`,
      )
      .join('');
    box.scrollTop = box.scrollHeight;
  }

  /**
   * Section 182: raise or lower the minimap sheet, and nothing else with it.
   *
   * Jeremy's ruling is one sheet at a time. Rather than a controller that
   * knows about every sheet there might be, the state is a single class on
   * `#game` and the stylesheet decides what that means -- which keeps the
   * one-at-a-time rule in the place that can see the whole layout, and keeps
   * this method to the one fact it knows.
   */
  private showMinimapSheet(up: boolean): void {
    el('game').classList.toggle('minimap-up', up);
    if (up) this.refreshMapSheet();
    this.syncSheetRoom();
  }

  /**
   * Section 182 slice 5: what the map sheet says besides the small map.
   *
   * Four controls that a finger could not reach at all -- the grid, each
   * side's land, the middle zoom, and centring on the unit in hand -- and
   * the list of your towns, which on a keyboard is the `,` and `.` keys.
   * The list is better than the keys it replaces: you pick the town rather
   * than cycling past the ones you did not want.
   *
   * Rebuilt when the sheet goes up rather than every frame. A town's size
   * and what it is building change on a turn boundary, and the sheet is
   * closed for almost all of one.
   */
  private refreshMapSheet(): void {
    el('btn-grid').classList.toggle('armed', this.overlay.showGrid);
    el('btn-borders').classList.toggle('armed', !!this.overlay.showBorders);
    el<HTMLButtonElement>('btn-centre').disabled = !this.selected;

    const list = el('map-cities');
    list.innerHTML = this.cityList();
    list.querySelectorAll<HTMLElement>('[data-city]').forEach((row) => {
      row.addEventListener('click', () => {
        const city = this.state.cities.find((c) => c.id === Number(row.dataset.city));
        if (!city) return;
        this.camera.centerOnTile(city.x, city.y);
        this.showMinimapSheet(false);
        this.openCity(city);
      });
    });
  }

  /**
   * Section 182: tell the stylesheet how tall the sheet that is up actually
   * is, so the log can sit just above it.
   *
   * The sheets have a *cap* -- 46vh, or 34vh folded -- and almost never reach
   * it: a peon's folded sheet is 174px where the cap is 276. Positioning the
   * log off the cap left it floating a hundred pixels clear of the thing it
   * was supposed to be sitting on. The one number CSS cannot work out for
   * itself is passed in.
   *
   * Deliberately **not** used for the Map button, which is an opener: a
   * button that moves whenever something is selected is harder to find than
   * one that never moves.
   */
  private syncSheetRoom(): void {
    const game = el('game');
    const up = game.classList.contains('minimap-up')
      ? el('minimap-panel')
      : game.classList.contains('sheet-up')
        ? el('sidebar')
        : null;
    game.style.setProperty('--sheet-h', `${up?.offsetHeight ?? 0}px`);
  }

  /**
   * Section 182: what the selection sheet says while it is folded away.
   *
   * On a phone the panel was 328 pixels of an 812-pixel screen and most of it
   * never changed. Attack and defence are a property of the unit **type**, so
   * they are the same for every peon you will ever select; health is already
   * a bar over the unit's head; the blurb is the Orcpedia's, a tap away on
   * the name. What is worth the room is what the unit has left to spend and
   * what is wrong with it.
   *
   * **The marks are the map's marks.** A unit out of supply already wears a
   * gold `!` and a disarmed one a red cross, drawn on the tile since long
   * before any of this. The sheet used to answer with five lines of red prose
   * saying the same thing in words; now it shows the same glyph, and the
   * words are in the tip behind it -- which a finger can open, because slice
   * 1 gave the tips a tap path.
   */
  private unitBrief(unit: Unit): string {
    const t = unitType(unit.type);
    const pill = (kind: string, glyph: string, label: string, tip: string) =>
      `<span class="cond ${kind}" title="${escapeHtml(tip)}" tabindex="0">` +
      `<span class="cond-mark">${glyph}</span>${escapeHtml(label)}</span>`;

    const conds: string[] = [];
    if (!inSupply(this.state, unit)) {
      conds.push(
        pill(
          'warn',
          '!',
          'Out of supply',
          'Too far from your capital, an outpost or a town you have long held \u00b7 fights weakly and cannot heal',
        ),
      );
    }
    if (unit.disarmed) {
      conds.push(
        pill('bad', '\u00d7', 'Disarmed', 'Threw its axe \u00b7 quarter strength until it gets one back'),
      );
    }
    for (const st of statusesOf(unit)) {
      conds.push(
        pill(
          'bad',
          '\u00d7',
          STATUS_RULES[st.kind].label,
          `${STATUS_RULES[st.kind].blurb} \u00b7 ${st.turns} ${st.turns === 1 ? 'turn' : 'turns'} left`,
        ),
      );
    }
    return (
      `<span class="brief-moves" title="Movement left this turn">` +
      `${formatMoves(unit.moves)} / ${t.move}</span>${conds.join('')}`
    );
  }

  private refreshSidebar(): void {
    // Most unit actions land here rather than in refreshHud, and dealing with a
    // unit is exactly what changes how many are still waiting -- so this is also
    // where an armed End Turn stops being armed. The warning press arms itself
    // *after* its own jump to the next unit, so the escape hatch survives.
    this.disarmEndTurn();
    this.refreshEndTurn();
    const panel = el('selection');
    const unit = this.selected;
    // Section 182: on a phone the sidebar is a bottom sheet, and a sheet
    // reading "Nothing selected." is a sheet in the way. The classes say what
    // is true -- something is selected, a sheet is up -- and the stylesheet
    // decides what that looks like at each width.
    el('sidebar').classList.toggle('empty', !unit);
    el('game').classList.toggle('sheet-up', !!unit);
    // On `#game` rather than on the sheet itself: the log sits outside the
    // sheet and has to know how much room the sheet is taking.
    el('game').classList.toggle('compact', !this.sheetExpanded);

    if (unit) {
      const t = unitType(unit.type);
      const canSettle = t.settler && canFoundCity(this.state, unit, unit.x, unit.y).ok;
      const canRoad = canBuildRoad(this.state, unit).ok;
      const canRoadTo = unit.owner === this.viewerId && canLayRoads(this.state, unit).ok;
      const canWreck = unit.owner === this.viewerId && canPillage(this.state, unit).ok;
      const canPost = unit.owner === this.viewerId && canBuildPost(this.state, unit).ok;
      const canCaravan =
        unit.owner === this.viewerId && canBuildCaravan(this.state, unit).ok;
      const cityHere = cityAt(this.state, unit.x, unit.y);
      // Left-clicking one of your own cities opens it, so there was no obvious
      // gesture for "go and stand in it". Right-click always did; this says so.
      const garrisonTarget = this.state.cities.find(
        (c) =>
          c.owner === this.viewerId &&
          Math.max(Math.abs(c.x - unit.x), Math.abs(c.y - unit.y)) === 1 &&
          !unitAt(this.state, c.x, c.y),
      );
      panel.innerHTML = `
        <div class="panel-title">
          <span class="panel-name"><a href="#" class="pedia-link" data-pedia="${escapeHtml(t.id)}"
             title="Look it up in the Orcpedia">${escapeHtml(t.name)}</a>${unit.rank > 0 ? ` <span class="muted">· ${RANK_NAMES[unit.rank] ?? 'veteran'}</span>` : ''}</span>
          <span class="panel-brief">${this.unitBrief(unit)}</span>
          <button class="panel-expand" data-act="sheet" title="${
            this.sheetExpanded ? 'Fold the panel away and see more map' : 'The rest of what is known about it'
          }">${this.sheetExpanded ? 'Less ▴' : 'More ▾'}</button>
        </div>
        <div class="panel-body">
          <div class="stat-row"><span class="label">Attack / Defence</span><span class="value">${
            // Section 121: the number it will actually swing with, when an ogre
            // has been shouting at it. A panel that still reads "4" while the
            // fight uses three is a panel telling you something untrue.
            hasStatus(unit, 'cowed')
              ? `<span class="k-bad">${Math.max(COWED.floor, t.attack - COWED.attack)}</span> / ${t.defense}`
              : `${t.attack} / ${t.defense}`
          }</span></div>
          <div class="stat-row"><span class="label">Health</span><span class="value">${unit.hp} / ${maxHp(unit)}</span></div>
          <div class="stat-row"><span class="label">Movement</span><span class="value">${formatMoves(unit.moves)} / ${t.move}</span></div>
          ${
            t.crowded
              ? `<div class="stat-row"><span class="label">Crowd</span><span class="value k-bad">${t.count} of them, nobody agreeing</span></div>`
              : ''
          }
          ${
            (unit.perks?.length ?? 0) > 0
              ? `<div class="stat-row"><span class="label">Learned</span><span class="value">${unit
                  .perks!.map((id) =>
                    escapeHtml(
                      PERK_BY_ID[id]
                        ? perkName(PERK_BY_ID[id], this.state.players[unit.owner].faction)
                        : id,
                    ),
                  )
                  .join(', ')}</span></div>`
              : ''
          }
          ${
            unit.disarmed
              ? `<div class="stat-row"><span class="label">Disarmed</span><span class="value k-bad">threw its axe &middot; quarter strength until it gets one back</span></div>`
              : ''
          }
          ${
            // What is currently wrong with it. The map draws a mark for these,
            // but a mark cannot say how long it lasts or what it does, and the
            // panel is where you look when you have picked the unit up to
            // decide what to do with it.
            statusesOf(unit)
              .map(
                (st) =>
                  `<div class="stat-row"><span class="label k-bad">${escapeHtml(
                    STATUS_RULES[st.kind].label,
                  )}</span><span class="value k-bad">${escapeHtml(
                    STATUS_RULES[st.kind].blurb,
                  )} &middot; ${st.turns} ${st.turns === 1 ? 'turn' : 'turns'} left</span></div>`,
              )
              .join('')
          }
          ${
            !inSupply(this.state, unit)
              ? `<div class="stat-row"><span class="label k-bad">Out of supply</span><span class="value k-bad">too far from your capital, an outpost or a town you have long held &middot; fights weakly and cannot heal</span></div>`
              : ''
          }
          ${
            // Section 138: who can see this agent, and who cannot.
            //
            // Said on the unit rather than left to the map, because the map
            // cannot show it -- the whole point is that nothing is drawn, and
            // a player with a fifty-five shield unit standing in somebody's
            // capital deserves to be told whether the trick is still working.
            goesUnseen(unit) && unit.owner === this.viewerId
              ? (() => {
                  const rumbled = (unit.uncoveredBy ?? []).filter(
                    (id) => this.state.players[id]?.alive,
                  );
                  return rumbled.length === 0
                    ? `<div class="stat-row"><span class="label">Unseen</span><span class="value">nobody else can see it at all &middot; a search, a watchful town or somebody treading on it</span></div>`
                    : `<div class="stat-row"><span class="label k-bad">Found out</span><span class="value k-bad">${escapeHtml(
                        rumbled.map((id) => this.state.players[id].name).join(', '),
                      )} can see it, and always will &middot; it is an ordinary unit to them now</span></div>`;
                })()
              : ''
          }
          ${
            unit.order === 'road' ||
            unit.order === 'post' ||
            unit.order === 'caravan' ||
            unit.order === 'improve'
              ? `<div class="chip">${
                  unit.order === 'road'
                    ? 'laying a road'
                    : unit.order === 'post'
                      ? 'building a post'
                      : unit.order === 'caravan'
                        ? 'raising a Caravan'
                        : escapeHtml(
                          jobName(
                            unit.job ?? 'irrigate',
                            this.state.players[unit.owner].faction,
                            this.state.terrain[unit.y * this.state.width + unit.x],
                          ),
                        )
                } &middot; ${unit.work ?? '?'} ${unit.work === 1 ? 'turn' : 'turns'} left</div>`
              : unit.order !== 'none'
                ? `<div class="chip">${unit.order}</div>`
                : ''
          }
          ${unit.irrigateTo ? `<div class="chip">digging ditches to (${unit.irrigateTo.x}, ${unit.irrigateTo.y})</div>` : ''}
          ${unit.autoWork ? '<div class="chip">working the land by itself</div>' : ''}
          ${unit.exploring ? '<div class="chip">exploring</div>' : ''}
          ${
            t.carries > 0
              ? `<div class="chip">aboard: ${unit.cargo?.length ?? 0} of ${t.carries}</div>${(unit.cargo ?? [])
                  .map(
                    (p) => `<div class="stat-row cargo-row">
                      <span class="label">${escapeHtml(unitType(p.type).name)}${
                        p.moves <= 0 ? ' <span class="muted">(ashore next turn)</span>' : ''
                      }</span>
                      ${
                        unit.owner === this.viewerId
                          ? `<button class="small${this.landingArmed === p.id ? ' armed' : ''}" data-act="ashore" data-id="${p.id}">Ashore</button>`
                          : ''
                      }
                    </div>`,
                  )
                  .join('')}`
              : ''
          }
          ${
            unit.goto
              ? `<div class="chip">marching to (${unit.goto.x}, ${unit.goto.y})${
                  this.overlay.gotoPath ? ` &middot; ~${this.overlay.gotoPath.turns} turns` : ''
                }</div>`
              : ''
          }
          ${
            unit.roadTo
              ? `<div class="chip">road to (${unit.roadTo.x}, ${unit.roadTo.y})${
                  this.overlay.gotoPath ? ` &middot; ~${this.overlay.gotoPath.turns} turns` : ''
                }</div>`
              : ''
          }
          <p class="flavor">${escapeHtml(t.blurb)}</p>
        </div>
        <div class="button-row">
          ${canSettle ? '<button class="small" data-act="found">Found City (B)</button>' : ''}
          ${
            unit.owner === this.viewerId && (unit.cargo?.length ?? 0) > 0
              ? '<button class="small" data-act="allashore" title="Everybody off, onto the free shore next to the ship">All Ashore (W)</button>${HELP_DOT}'
              : ''
          }
          ${
            unit.owner === this.viewerId && !t.settler && !t.works && !t.spy
              ? `<button class="small${unit.exploring ? ' armed' : ''}" data-act="explore" title="Walk toward the unknown, halting at the first new sighting">${
                  unit.exploring ? 'Stop exploring' : 'Explore'
                } (E)</button>${HELP_DOT}`
              : ''
          }
          ${
            // Section 136: what a spy is for, and what it can wear while doing
            // it. The read is offered only beside somebody else's town, since
            // that is the only place it means anything.
            unit.owner === this.viewerId && t.spy ? this.spyActions(unit) : ''
          }
          ${
            canRoad
              ? `<button class="small" data-act="road">Build Road (R) &middot; ${roadTurns(
                  this.state.terrain[unit.y * this.state.width + unit.x],
                )} turns</button>`
              : ''
          }
          ${
            canRoadTo
              ? `<button class="small${this.roadArmed ? ' armed' : ''}" data-act="roadto">Road To&hellip; (Shift+R)</button>`
              : ''
          }
          ${
            // Section 112: whatever this ground could be made into, by its owner's name for it.
            unit.owner === this.viewerId && t.works
              ? JOBS.filter((j) => canImprove(this.state, unit, j).ok)
                  .map((j) => {
                    const ground = this.state.terrain[unit.y * this.state.width + unit.x];
                    const faction = this.state.players[unit.owner].faction;
                    return `<button class="small" data-act="improve" data-job="${j}" title="${escapeHtml(
                      jobName(j, faction, ground),
                    )}">${JOB_VERB[j]} (Shift+${JOB_KEY[j]}) &middot; ${jobTurns(j, ground)} turns</button>`;
                  })
                  .join('')
              : ''
          }
          ${
            unit.owner === this.viewerId && t.works && TERRAFORM.enabled && canIrrigateTo(this.state, unit).ok
              ? `<button class="small${this.irrigateArmed ? ' armed' : ''}" data-act="irrigateto">Irrigate To&hellip; (Shift+W)</button>
                 <button class="small${unit.autoWork ? ' armed' : ''}" data-act="autowork">${
                   unit.autoWork ? 'Stop auto work' : 'Auto work'
                 } (Shift+A)</button>`
              : ''
          }
          ${
            canPost
              ? `<button class="small" data-act="post" title="A hut with a spear leaning on it. A soldier standing here calms the nearest city of yours.">Build Post (G) &middot; ${POSTS.turns} turns</button>${HELP_DOT}`
              : ''
          }
          ${
            canCaravan
              ? `<button class="small" data-act="caravan" title="A ring of parked wagons. Anybody else's soldier that comes within sight of it can be asked to join you.">Raise Caravan (Q) &middot; ${CARAVANS.turns} turns</button>${HELP_DOT}`
              : ''
          }
          ${
            canWreck
              ? '<button class="small" data-act="pillage" title="Tear up this road. Costs the rest of this turn.">Pillage (P)</button>${HELP_DOT}'
              : ''
          }
          ${
            cityHere
              ? `<button class="small" data-act="city">Open ${escapeHtml(cityHere.name)}</button>`
              : ''
          }
          ${
            !cityHere && garrisonTarget
              ? `<button class="small" data-act="garrison">Enter ${escapeHtml(garrisonTarget.name)}</button>`
              : ''
          }
          ${abilitiesOf(unit)
            .map((a) => {
              const spec = ABILITIES[a];
              const on = this.armed === a ? ' armed' : '';
              return `<button class="small${on}" data-act="ability" data-ability="${a}">${spec.label} (${spec.key.toUpperCase()})</button>`;
            })
            .join('')}
          ${
            unit.goto || unit.roadTo ? '<button class="small" data-act="halt">Halt (X)</button>' : ''
          }
          ${
            resupplyBlocked(this.state, unit) === null
              ? '<button class="small" data-act="resupply">Resupply (U)</button>'
              : ''
          }
          ${
            upgradeBlocked(this.state, unit) === null
              ? `<button class="small" data-act="upgrade" title="${
                  upgradeOffered(this.state, unit)?.blurb ?? ''
                }">Upgrade to ${
                  upgradeOffered(this.state, unit)?.name ?? ''
                } &mdash; ${upgradeFee(this.state, unit)} gold (Shift+U)</button>`
              : ''
          }
          <button class="small danger" data-act="disband" title="${
            disbandRefund(this.state, unit) <= 0
              ? 'Dismiss it. Nothing comes back outside a city.'
              : refundWouldStick(this.state, unit)
              ? `Break it up here for ${disbandRefund(this.state, unit)} shields`
              : 'Break it up here — but this city is banking its shields, so they would be lost'
          }">Disband</button>
          ${
            t.sails
              ? ''
              : `<button class="small" data-act="fortify">${unit.order === 'fortified' ? 'Wake (F)' : 'Fortify (F)'}</button>`
          }
          ${
            // Only when there is something to mend, and not to a ship: a unit
            // at full health being offered "until healed" is a button that
            // does nothing, which is worse than no button.
            !t.sails && unit.hp < maxHp(unit)
              ? `<button class="small" data-act="mend">${
                  unit.mending ? 'Stop mending (H)' : 'Until healed (H)'
                }</button>`
              : ''
          }
          ${
            // Section 125: only the caste that has somewhere to go.
            burrows(unit)
              ? `<button class="small" data-act="sink">${
                  isSunk(unit) ? 'Come up (G)' : 'Sink (G)'
                }</button>` +
                `<button class="small${this.burrowArmed ? ' armed' : ''}" data-act="burrow">Burrow&hellip; (Shift+G)</button>`
              : ''
          }
          <button class="small" data-act="sentry">Sentry (S)</button>
          <button class="small" data-act="skip">Skip (Space)</button>
          <button class="small" data-act="next">Next (N)</button>
          ${this.caravanAsks()}
        </div>`;
      panel.querySelectorAll<HTMLElement>('[data-pedia]').forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          openPedia(this.state, this.state.players[this.viewerId], link.dataset.pedia);
        });
      });
      panel.querySelectorAll<HTMLButtonElement>('button[data-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          switch (btn.dataset.act) {
            case 'ability':
              this.arm(btn.dataset.ability as AbilityId);
              break;
            case 'found':
              this.orderFound();
              break;
            case 'sheet':
              this.sheetExpanded = !this.sheetExpanded;
              this.refreshSidebar();
              break;
            case 'road':
              this.orderRoad();
              break;
            case 'roadto':
              this.orderRoadTo();
              break;
            case 'improve':
              this.orderImprove(btn.dataset.job as Job);
              break;
            case 'irrigateto':
              this.orderIrrigateTo();
              break;
            case 'autowork':
              this.toggleAutoWork();
              break;
            case 'explore':
              this.orderExplore();
              break;
            case 'read':
              this.orderRead(Number(btn.dataset.city));
              break;
            case 'wear':
              this.orderWear(btn.dataset.side ?? 'none');
              break;
            case 'sweep':
              this.orderSweep();
              break;
            case 'wreck':
              this.orderWreck(Number(btn.dataset.city));
              break;
            case 'offer':
              this.orderOffer(Number(btn.dataset.unit));
              break;
            case 'double':
              this.orderDouble(Number(btn.dataset.unit));
              break;
            case 'recruit':
              this.orderRecruit(Number(btn.dataset.unit));
              break;
            case 'ask':
              this.orderAsk(Number(btn.dataset.city));
              break;
            case 'stir':
              this.orderStir(Number(btn.dataset.city));
              break;
            case 'buytown':
              this.orderBuyTown(Number(btn.dataset.city));
              break;
            case 'ashore':
              this.orderAshore(Number(btn.dataset.id));
              break;
            case 'allashore':
              this.orderAllAshore();
              break;
            case 'pillage':
              this.orderPillage();
              break;
            case 'post':
              this.orderPost();
              break;
            case 'caravan':
              this.orderCaravan();
              break;
            case 'halt':
              this.orderHalt();
              break;
            case 'sink':
              this.orderSink();
              break;
            case 'burrow':
              this.orderBurrow();
              break;
            case 'upgrade':
              this.orderUpgrade();
              break;
            case 'resupply':
              this.orderResupply();
              break;
            case 'disband':
              this.orderDisband();
              break;
            case 'fortify':
              this.orderFortify();
              break;
            case 'mend':
              this.orderMend();
              break;
            case 'sentry':
              this.orderSentry();
              break;
            case 'skip':
              this.orderSkip();
              break;
            case 'next':
              this.selectNextIdle();
              break;
            case 'city':
              if (cityHere) this.openCity(cityHere);
              break;
            case 'garrison':
              if (garrisonTarget) this.actOn(garrisonTarget.x, garrisonTarget.y);
              break;
          }
        });
      });
      this.syncSheetRoom();
      return;
    }

    panel.innerHTML = `${this.tileReadout()}${this.cityList()}`;
    panel.querySelectorAll<HTMLElement>('[data-city]').forEach((row) => {
      row.addEventListener('click', () => {
        const city = this.state.cities.find((c) => c.id === Number(row.dataset.city));
        if (city) {
          this.camera.centerOnTile(city.x, city.y);
          this.openCity(city);
        }
      });
    });
    this.syncSheetRoom();
  }

  private tileReadout(): string {
    const h = this.overlay.hover;
    if (!h) {
      return `<div class="panel-title">Nothing selected</div>
        <div class="panel-body muted">Left-click a unit to select it. Right-click to send it somewhere &mdash; including into your own cities.</div>`;
    }
    const i = idx(h.x, h.y, this.state.width);
    const viewer = this.state.players[this.viewerId];
    if (!viewer.explored[i]) {
      return `<div class="panel-title">Unknown</div>
        <div class="panel-body muted">Nobody has been here. Nobody is volunteering.</div>`;
    }
    const def = TERRAIN[this.state.terrain[i]];
    const special = specialAt(this.state.terrain[i], this.state.specials[i]);
    const occupant = viewer.visible[i] ? unitAt(this.state, h.x, h.y) : undefined;
    const city = cityAt(this.state, h.x, h.y);
    return `
      <div class="panel-title">${escapeHtml(def.name)} <span class="muted">(${h.x}, ${h.y})</span></div>
      <div class="panel-body">
        <div class="stat-row"><span class="label">Food / Shields / Trade</span><span class="value">${special ? special.food : def.food} / ${special ? special.shields : def.shields} / ${special ? special.trade : def.trade}</span></div>
        <div class="stat-row"><span class="label">Move cost</span><span class="value">${def.moveCost}</span></div>
        <div class="stat-row"><span class="label">Defence</span><span class="value">x${def.defense}</span></div>
        ${special ? `<div class="chip">${escapeHtml(special.name)}</div>` : ''}
        ${this.ruinChip(h.x, h.y)}
        ${city ? `<div class="chip ${this.state.players[city.owner].faction}">${escapeHtml(city.name)} (${city.size})</div>` : ''}
        ${occupant ? `<div class="chip ${this.state.players[occupant.owner].faction}">${escapeHtml(unitType(occupant.type).name)}</div>` : ''}
      </div>`;
  }

  /**
   * What the readout says about a ruin, which until now was nothing at all.
   *
   * A ruin is drawn on the map and was described nowhere: hovering one gave
   * the terrain under it and no hint that the thing on the tile was anything
   * but scenery -- so the first time most players learn what a ruin is, it is
   * because something came out of one.
   *
   * It does **not** say what is inside. That is the whole of a ruin: you are
   * buying a sealed box with a fight. What it says is which of the three states
   * the box is in, because all three are things the player can see for
   * themselves on the map and should not have to infer.
   */
  private ruinChip(x: number, y: number): string {
    const state = ruinState(this.state, x, y);
    if (!state) return '';
    if (state === 'emptied') return `<div class="chip muted">Ruin &mdash; emptied</div>`;
    const note =
      state === 'held'
        ? 'something is standing in it'
        : state === 'awake'
          ? 'awake, and nothing is standing in it'
          : 'undisturbed';
    return `<div class="chip">Ruin &mdash; ${note}</div>
      <div class="panel-body muted" style="margin-top:4px">Old, standing, and holding
      something. What, nobody knows until it is opened.</div>`;
  }

  private cityList(): string {
    const cities = playerCities(this.state, this.viewerId);
    if (cities.length === 0) return '';
    const rows = cities
      .map(
        (c) => `
        <div class="city-row" data-city="${c.id}">
          <span>${escapeHtml(c.name)} <span class="muted">(${c.size})</span></span>
          <span class="muted">${escapeHtml(productionName(c.producing))}</span>
        </div>`,
      )
      .join('');
    return `<div class="panel-title" style="margin-top:8px">Cities</div><div class="panel-body">${rows}</div>`;
  }

  // ------------------------------------------------------------------ loop

  /**
   * One full render. Split out from the animation loop so a headless check or
   * a screenshot tool can paint a frame without an animation frame firing.
   */
  renderOnce(dt = 0): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round((this.canvas.clientWidth || window.innerWidth) * dpr)) {
      this.resize();
    }
    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.renderer.draw(this.state, this.viewerId, this.camera, this.overlay, dt);
      // Over the map and under nothing: these are meant to read as happening
      // on the battlefield, not as part of the interface.
      this.effects.update(dt);
      this.effects.draw(ctx, this.camera);
    }
    this.minimap.draw(this.state, this.viewerId, this.camera);
  }

  private frame = (now: number): void => {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (this.held.size > 0) {
      let dx = 0;
      let dy = 0;
      for (const key of this.held) {
        const d = PAN_KEYS[key];
        if (d) {
          dx += d[0];
          dy += d[1];
        }
      }
      if (dx || dy) this.camera.panByScreen(-dx * 900 * dt, -dy * 900 * dt);
    }

    // Pay back the look the cue camera borrowed, once the thing worth watching
    // has finished playing. Not while a dialog is up: the end-of-turn questions
    // are asked over the piece of map they are about.
    if (this.lookIsDue()) {
      this.owedLook = false;
      this.lookAtTheNewTurn();
    }

    this.renderOnce(dt);
    requestAnimationFrame(this.frame);
  };
}

/**
 * What each ranged creature throws. Keyed on the base creature, so Two Archers
 * loose the same arrow as one.
 */

/**
 * How long the view rests on something the cue camera turned to look at.
 *
 * Section 149. Long enough to register as "something happened over there"
 * and short enough that a turn with news in it does not feel paused. The
 * animator usually outlasts it -- a swing and an explosion run longer than
 * this -- so in the common case this changes nothing at all. It is the
 * floor for the events that draw nothing: a defence that holds, a unit
 * that starves, a building finished somewhere you were not looking.
 */
const LOOK_DWELL = 1400;

const PROJECTILES: Record<string, { effect: EffectId; sound: SfxId } | undefined> = {
  archer: { effect: 'arrow', sound: 'arrow' },
  ballista: { effect: 'bolt', sound: 'siege' },
  spitter: { effect: 'spit', sound: 'arrow' },
  // Artillery, and it arrives like artillery: the Bloat-caste reuses the bolt
  // on purpose rather than wanting a strip of its own.
  bloatcaste: { effect: 'bolt', sound: 'siege' },
  goblincatapult: { effect: 'goblin-toss', sound: 'siege' },
  mage: { effect: 'magic', sound: 'magic' },
  // The axethrower used to be here. It is not artillery any more -- it closes
  // and throws the axe as its opening blow -- and this table is only read for
  // the `ranged` ability, so the entry was dead. The axe animation and its
  // sound are both still in the game and want re-homing onto the first strike;
  // that needs the effect to fire from `resolveCombat` rather than from an
  // ability, which nothing does yet. See DESIGN_QUEUE section 43.
};

/**
 * How long to leave a unit alone after it attacks, before jumping the
 * selection onward. Slightly longer than the swing itself.
 */
/**
 * The four things a ruin can hold, in the player's words rather than the
 * record's.
 *
 * Said positively and in the open: a ruin is a sealed box, and a sealed box
 * nobody will describe at all is a box nobody opens. What stays secret is which
 * of these is in *this* one.
 */
const PRIZE_NAMES = {
  gold: 'gold',
  promotion: 'a promotion',
  unit: 'something that joins you',
  advance: 'an advance',
} as const;

const ATTACK_HOLD_MS = 420;

/** What each rank is called in the readout. Index 0 is never shown. */
/**
 * How a game ended, said plainly.
 *
 * The flavour line underneath hints at it, and hinting is not the same as
 * saying: a game won on the turn limit looked exactly like one won by conquest
 * except for a joke about totting up columns, so nobody could tell which had
 * happened.
 */
const VICTORY_ROUTES: Record<VictoryKind, string> = {
  conquest: 'Conquest — the other side has nothing left',
  dominance: 'Dominance — most of the world, held long enough that it counted',
  points: 'Points — the turn limit arrived and the columns were totalled',
  draw: 'A draw — the turn limit arrived and the columns matched',
  portal: 'The Demonic Portal — held open long enough for something to come through',
  object: 'The Mysterious Object — somebody pressed the button',
  hive: "The Second Queen's Shell — there are two of her now, and nobody has reacted",
  circle: 'The Circling Caravan — there was nowhere left, so the circle became the destination',
  party: 'The Spirit Party — death was solved, and the invitations went out',
};

const RANK_NAMES = ['', 'veteran', 'hardened', 'notorious'] as const;

/** Most animations played for one drain of the log. */
const EFFECT_BURST = 8;
/** Seconds between them, so a busy turn reads as a sequence, not a flash. */
const EFFECT_STAGGER = 0.11;

/**
 * What an event looks like, if it looks like anything.
 *
 * Keyed off the cue the simulation already emits wherever there is one, so the
 * two presentation layers stay in step and `sim/` gains nothing new to know.
 */
function effectFor(entry: { kind: string; cue?: string; subject?: string }): EffectId | null {
  // A subject names its own picture, which is how a razed city shows the
  // settlement that was actually standing there rather than a generic puff.
  if (entry.subject?.startsWith('razed-')) return entry.subject as EffectId;
  // A troll pulling another troll out of the swamp. Named by subject for the
  // same reason a razed city is: the position alone does not say what to draw,
  // and the art already existed with nothing triggering it.
  if (entry.subject === 'troll-split') return 'troll-split';
  // A death knight taking what it needs. Section 13 asked for this to be
  // visible: a unit vanishing from your own line with no explanation reads as
  // a bug rather than as a bargain.
  if (entry.subject === 'death-touch') return 'death-touch';
  // The Broken Catapult's garrison going out to meet them. The picture was drawn
  // long before anything said when to show it.
  if (entry.subject === 'sally') return 'sally';
  // Section 122: a Legion wave standing up out of the shallows. Only ever
  // logged to somebody who can see the tile, so it cannot paint a picture over
  // fog -- and it is drawn where they surfaced, which is the one thing a rumour
  // about the wilds could never tell you.
  if (entry.subject === 'surf') return 'surf';
  switch (entry.cue) {
    case 'explosion':
      return 'explosion';
    case 'capture':
    case 'city-lost':
      return 'demolish';
    case 'holy':
      return 'heal';
    // The axethrower's opening blow. It stopped being artillery in section 39,
    // so this no longer comes from the ranged ability -- it comes from the
    // first strike, and the sim says so with this cue.
    case 'axe-throw':
      return 'axe';
    default:
      return entry.kind === 'combat' ? 'clash' : null;
  }
}

const app = new App();

// Development handle: lets a console (or a headless check) poke at the running
// game and force a repaint without waiting for an animation frame.
if (import.meta.env.DEV) {
  const scope = window as unknown as Record<string, unknown>;
  scope.game = app;
  scope.effects = (app as unknown as { effects: unknown }).effects;
  // The audio manager is a module singleton; exposing the app's own reference
  // avoids a console `import()` handing back a second, unrelated instance.
  scope.audio = audio;
}
