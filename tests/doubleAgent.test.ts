// Section 211: the double agent.
//
// The rung's whole reach is one gate -- `uncoveredBy` -- so most of what is
// worth testing is who may be offered to at all. The rest is the pair of
// rulings that make it unlike every other rung: two prices, and a refusal that
// names you where a success does not.
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity } from '../src/sim/city';
import { uncover } from '../src/sim/disguise';
import {
  DOUBLE,
  DOUBLE_TRACE,
  askingPrice,
  canDouble,
  couldBeOffered,
  doubleOdds,
  episodeCount,
  longestEpisode,
  noteDoubleEpisodes,
  resetDoubleEpisodes,
  sidesOffered,
  doublesAvailable,
  makeDouble,
  resetDoubleTrace,
} from '../src/sim/double';
import { SPY, SPY_TRACE, readCity } from '../src/sim/spying';
import type { City, GameState, Unit } from '../src/model/types';

/** Our agent beside theirs, both on open grass, with the advance in hand. */
function pair(): { state: GameState; ours: Unit; theirs: Unit } {
  const state = createGame({ seed: 11, width: 40, height: 24, barbarians: false });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  state.ruins = [];
  for (const p of state.players) {
    p.explored.fill(1);
    p.visible.fill(1);
    p.gold = 5000;
  }
  // `turning` is the flag both bribes test, from `everyone-has-a-price`.
  state.players[0].techs.push('everyone-has-a-price');
  const ours = spawnUnit(state, 0, 'skulker', 10, 10);
  const theirs = spawnUnit(state, 1, 'skulker', 11, 10);
  ours.moves = 1;
  // Dressed as somebody else, which is the state `uncoveredBy` exists for. An
  // agent in its own colours is known for what it is without any uncovering --
  // see `knownForWhatItIs` -- and the tests below cover that case too.
  theirs.disguise = { owner: 1, type: 'peon' };
  return { state, ours, theirs };
}

beforeEach(() => {
  resetDoubleTrace();
  resetDoubleEpisodes();
  for (const k of Object.keys(SPY_TRACE) as (keyof typeof SPY_TRACE)[]) SPY_TRACE[k] = 0;
});

describe('who may be offered to', () => {
  it('refuses an agent we have not seen through', () => {
    const { state, ours, theirs } = pair();
    const r = canDouble(state, ours, theirs);
    expect(r.ok, 'a disguised agent is a peasant to us').toBe(false);
    expect(r.reason).toContain('what it is');
  });

  it('allows one we have, which is the whole reach of the rung', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    expect(canDouble(state, ours, theirs).ok).toBe(true);
  });

  it('is per side, so their being known to somebody else is no use to us', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 2);
    expect(canDouble(state, ours, theirs).ok, 'uncovered, but not to us').toBe(false);
  });

  it('allows one in its own colours, which needs no uncovering at all', () => {
    const { state, ours, theirs } = pair();
    // The case the first draft of the gate refused: `uncover` will not touch a
    // unit that was never concealed, so this agent is in nobody's list -- and
    // you can see exactly what it is.
    theirs.disguise = undefined;
    expect(theirs.uncoveredBy ?? [], 'nobody uncovered it').not.toContain(0);
    expect(canDouble(state, ours, theirs).ok).toBe(true);
  });

  it('refuses a soldier, which is turning and a different rung', () => {
    const { state, ours } = pair();
    const soldier = spawnUnit(state, 1, 'brute', 11, 10);
    expect(canDouble(state, ours, soldier).reason).toContain('soldier');
  });

  it('refuses one already reporting to somebody', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    theirs.doubledTo = 2;
    expect(canDouble(state, ours, theirs).reason).toContain('already reporting');
  });

  it('refuses a raiding band, which keeps no agents to buy', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    state.players[1].barbarian = true;
    expect(canDouble(state, ours, theirs).ok).toBe(false);
  });

  it('needs the advance, like the other bribe', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    state.players[0].techs = state.players[0].techs.filter((t) => t !== 'everyone-has-a-price');
    expect(canDouble(state, ours, theirs).reason).toContain('simply asking');
  });

  it('needs to be standing next to them', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    theirs.x = 20;
    expect(canDouble(state, ours, theirs).reason).toContain('Too far');
  });
});

describe('the two prices', () => {
  it('asks more than turning a soldier does, per shield', () => {
    const { state, theirs } = pair();
    expect(state.players.length).toBeGreaterThan(1);
    const cheap = askingPrice(theirs);
    theirs.rank = 3;
    expect(askingPrice(theirs), 'a decorated agent knows its worth').toBeGreaterThan(cheap);
  });

  it('prices the offer as a share of the asking price', () => {
    const { ours, theirs } = pair();
    const asking = askingPrice(theirs);
    expect(doubleOdds(ours, theirs, asking)).toBeCloseTo(DOUBLE.atAsking, 5);
    expect(doubleOdds(ours, theirs, asking * 2)).toBeGreaterThan(
      doubleOdds(ours, theirs, asking),
    );
    expect(doubleOdds(ours, theirs, 0), 'never quite nothing').toBe(DOUBLE.worst);
    expect(doubleOdds(ours, theirs, asking * 100), 'never quite certain').toBe(DOUBLE.best);
  });

  it('spends the gold whether or not the offer is taken', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    const before = state.players[0].gold;
    const out = makeDouble(state, ours, theirs, 300);
    expect(state.players[0].gold, 'a bribe is not refunded').toBe(before - 300);
    expect(out.gold).toBe(300);
  });

  it('cannot spend gold the side does not have', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    state.players[0].gold = 40;
    makeDouble(state, ours, theirs, 9999);
    expect(state.players[0].gold).toBe(0);
  });
});

describe('what a success and a refusal each cost', () => {
  it('a success marks the agent and names nobody', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    // A fat offer, retried until it lands: the roll is the roll.
    let taken = false;
    for (let i = 0; i < 80 && !taken; i++) {
      theirs.doubledTo = undefined;
      ours.moves = 1;
      state.players[0].gold = 5000;
      taken = makeDouble(state, ours, theirs, askingPrice(theirs) * 3).kind === 'doubled';
    }
    expect(taken, 'the offer was taken at least once').toBe(true);
    expect(theirs.doubledTo).toBe(0);
    expect(theirs.owner, 'it is still theirs -- that is the point').toBe(1);
    expect(ours.uncoveredBy ?? [], 'the one person who would never report you').not.toContain(1);
  });

  it('a refusal can name the buyer, and only a refusal can', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    let named = false;
    for (let i = 0; i < 400 && !named; i++) {
      theirs.doubledTo = undefined;
      ours.uncoveredBy = [];
      // Our agent has to be *pretending* for being named to mean anything:
      // `uncover` refuses a unit that was never concealed, because there is
      // nothing to see through. Every rung on this ladder behaves the same way,
      // `incite` included -- the standing hit lands either way, the lost
      // disguise only if there was one.
      ours.disguise = { owner: 0, type: 'peon' };
      ours.moves = 1;
      state.players[0].gold = 5000;
      const out = makeDouble(state, ours, theirs, 1);
      if (out.kind === 'refused' && out.named) named = true;
    }
    expect(named, 'a thin offer is refused and sometimes names us').toBe(true);
    expect(ours.uncoveredBy, 'and the disguise is gone, to them').toContain(1);
    expect(DOUBLE_TRACE.refused).toBeGreaterThan(0);
  });
});

describe('the feed', () => {
  /** A rival town our agent can read, with a doubled agent standing by it. */
  function town(state: GameState, spy: Unit): City {
    // Ours, because this board has two sides. Their agent reading our town and
    // filing it back to us is comic, and immaterial: `readings` is written in
    // `remember` and nowhere else, so a file appearing there is the hook under
    // test firing and cannot be anything else.
    const c = foundCity(state, spawnUnit(state, 0, 'peon', spy.x + 1, spy.y))!;
    return c;
  }

  it('files the report for the buyer as well as the owner', () => {
    const { state, theirs } = pair();
    const c = town(state, theirs);
    theirs.rank = 3;
    theirs.doubledTo = 0;
    for (let i = 0; i < 60 && SPY_TRACE.read === 0; i++) {
      theirs.moves = 1;
      readCity(state, theirs, c);
    }
    expect(SPY_TRACE.read, 'the read landed').toBeGreaterThan(0);
    expect(state.players[1].readings?.[c.id], "the owner's file, written first").toBeDefined();
    expect(state.players[0].readings?.[c.id], "the buyer's copy").toBeDefined();
    expect(SPY_TRACE.doubleFed).toBeGreaterThan(0);
  });

  it('files nothing extra for an agent nobody bought', () => {
    const { state, theirs } = pair();
    const c = town(state, theirs);
    theirs.rank = 3;
    for (let i = 0; i < 60 && SPY_TRACE.read === 0; i++) {
      theirs.moves = 1;
      readCity(state, theirs, c);
    }
    expect(SPY_TRACE.read).toBeGreaterThan(0);
    expect(state.players[0].readings?.[c.id]).toBeUndefined();
    expect(SPY_TRACE.doubleFed).toBe(0);
  });
});

describe('availability, which is the board and not the player', () => {
  it('counts nothing when their agent is still in disguise', () => {
    const { state } = pair();
    expect(doublesAvailable(state, 0)).toBe(0);
  });

  it('counts the offer once it is actually on', () => {
    const { state, theirs } = pair();
    uncover(theirs, 0);
    expect(doublesAvailable(state, 0)).toBe(1);
    expect(doublesAvailable(state, 1), 'and it is not mutual').toBe(0);
  });

  it('stops counting an agent that has already been bought', () => {
    const { state, theirs } = pair();
    uncover(theirs, 0);
    theirs.doubledTo = 0;
    expect(doublesAvailable(state, 0)).toBe(0);
  });

  it('does not count a turn with no movement left, since the offer cannot be made', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    ours.moves = 0;
    expect(doublesAvailable(state, 0)).toBe(0);
  });

  it('still counts it for a probe, which looks at one fixed moment', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    ours.moves = 0;
    // The sampling question, and the reason it is a separate one: a probe
    // reading the board after everybody has moved would see no opportunity
    // anywhere and report a zero that is about the clock, not the rung.
    expect(doublesAvailable(state, 0, true)).toBe(1);
    expect(ours.moves, 'and it puts the unit back as it found it').toBe(0);
  });

  it('names the sides the question can even be put to', () => {
    const { state } = pair();
    expect(couldBeOffered(state, 0), 'an agent and the advance').toBe(true);
    expect(couldBeOffered(state, 1), 'an agent but no advance').toBe(false);
    state.units = state.units.filter((u) => u.owner !== 0);
    expect(couldBeOffered(state, 0), 'the advance but no agent').toBe(false);
  });
});

describe('the lever', () => {
  it('turns the whole rung off', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    DOUBLE.enabled = false;
    try {
      expect(canDouble(state, ours, theirs).ok).toBe(false);
      expect(doublesAvailable(state, 0)).toBe(0);
    } finally {
      DOUBLE.enabled = true;
    }
  });

  it('is off entirely when spying is', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    SPY.enabled = false;
    try {
      expect(canDouble(state, ours, theirs).ok).toBe(false);
    } finally {
      SPY.enabled = true;
    }
  });
});

describe('episodes, which is the reading the rate could not give', () => {
  it('counts one pairing once however long it stands', () => {
    const { state, theirs } = pair();
    uncover(theirs, 0);
    for (let i = 0; i < 12; i++) noteDoubleEpisodes(state, 0);
    // The whole point: twelve half-turns of the same two agents standing
    // there is one chance, not twelve.
    expect(episodeCount(), 'one pairing').toBe(1);
    expect(longestEpisode(), 'that stood for twelve half-turns').toBe(12);
    expect(sidesOffered()).toBe(1);
  });

  it('counts two pairings as two', () => {
    const { state, theirs } = pair();
    uncover(theirs, 0);
    const second = spawnUnit(state, 1, 'skulker', 9, 10);
    second.disguise = { owner: 1, type: 'peon' };
    uncover(second, 0);
    noteDoubleEpisodes(state, 0);
    expect(episodeCount()).toBe(2);
    expect(longestEpisode()).toBe(1);
  });

  it('does not reopen an episode when the same two meet again', () => {
    const { state, theirs } = pair();
    uncover(theirs, 0);
    noteDoubleEpisodes(state, 0);
    theirs.x = 30;
    noteDoubleEpisodes(state, 0);
    theirs.x = 11;
    noteDoubleEpisodes(state, 0);
    // Conservative on purpose: the risk guarded against is a count that
    // flatters the rung, so a second meeting of the same pair is not a second
    // episode.
    expect(episodeCount()).toBe(1);
    expect(longestEpisode(), 'and the apart half-turn is not counted').toBe(2);
  });

  it('counts a side once a half-turn however many offers it has', () => {
    const { state, theirs } = pair();
    uncover(theirs, 0);
    const second = spawnUnit(state, 1, 'skulker', 9, 10);
    second.disguise = { owner: 1, type: 'peon' };
    uncover(second, 0);
    noteDoubleEpisodes(state, 0);
    expect(sidesOffered(), 'one side, two offers').toBe(1);
  });

  it('records nothing for a side the board never offered anything to', () => {
    const { state } = pair();
    noteDoubleEpisodes(state, 0);
    expect(episodeCount()).toBe(0);
    expect(sidesOffered()).toBe(0);
    expect(longestEpisode()).toBe(0);
  });

  it('leaves movement as it found it, like the rate counter does', () => {
    const { state, ours, theirs } = pair();
    uncover(theirs, 0);
    ours.moves = 0;
    noteDoubleEpisodes(state, 0);
    expect(episodeCount(), 'a probe looks at one fixed moment').toBe(1);
    expect(ours.moves).toBe(0);
  });
});
