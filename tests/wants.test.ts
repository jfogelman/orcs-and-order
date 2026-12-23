import { describe, expect, it } from 'vitest';
import { createGame, spawnUnit } from '../src/sim/gamestate';
import { foundCity, buildOptions } from '../src/sim/city';
import { STANDING_WANTS, WANT_TRACE, wantedHere } from '../src/ai/wants';
import { TECHS } from '../src/model/techs';
import { UNIT_TYPES } from '../src/model/units';
import type { City, GameState, Player } from '../src/model/types';

/**
 * Section 155 slice 1: the standing wants, declared once instead of four times.
 *
 * **This file guards a class of bug, not a rule.** `chooseProduction` ranks
 * units on strength, health and price and buildings on gold, science, defence
 * and a barracks. Anything whose reason to exist is none of those is the worst
 * thing in the yard by every number it reads, forever -- so it is never built,
 * the mechanic never reaches the board, and a sweep of it returns identical
 * numbers on both arms having measured nothing.
 *
 * That has happened four times: the Burrower-caste (125), the spy (136), the
 * unseen agent (138) and the reform sites (152). Each was found by a probe
 * after shipping.
 *
 * So what is asserted here is **reachability** -- that each declared want can
 * actually fire -- and the order, because the order is balance and a refactor
 * must not move it. What cannot be asserted is completeness: no test can know
 * about a mechanic nobody wrote a want for, which is why the fifth instance
 * will still be found by a probe if somebody forgets.
 */

/** A town with everything learned, so the yard offers the whole catalogue. */
/**
 * A city of `faction`'s, with everything researched and nothing standing.
 *
 * `alsoUnbound` seats a fifth faction beside them, which section 164's
 * `exorcist` want needs: it is guarded on there being something to exorcise,
 * so in a game without the Unbound it is correctly switched off and a
 * reachability test run in one would be testing the guard rather than the
 * want.
 */
function yard(
  faction: 'human' | 'unbound' | 'hivekin' = 'human',
  alsoUnbound = false,
): {
  state: GameState;
  city: City;
  owner: Player;
} {
  const state = createGame({
    seed: 5,
    width: 30,
    height: 20,
    barbarians: false,
    playerFaction: 'orc',
    opponents: alsoUnbound && faction !== 'unbound' ? [faction, 'unbound'] : [faction],
    // The level with no stagger, because **a latecomer is not in
    // `state.players` at all until it arrives** -- at any other level this
    // game has two seats and the fifth faction is not one of them, so the
    // `exorcist` want would read as switched off for the right reason and
    // the wrong test.
    ...(alsoUnbound ? { difficulty: 'hardest' as const } : {}),
  });
  state.terrain.fill('grass');
  state.units.length = 0;
  state.cities.length = 0;
  for (const p of state.players) {
    p.explored.fill(1);
    p.techs = TECHS.map((t) => t.id);
  }
  const seat = state.players.findIndex((p) => p.faction === faction);
  const city = foundCity(state, spawnUnit(state, seat, 'peasant', 10, 10))!;
  city.size = 6;
  // Section 212: somebody to spy on, on walkable ground and explored. The spy
  // and unseen-agent wants now read `anyApproachable`, and a board with one
  // town on it is a side with nobody to send an agent to -- which would test
  // 212's detector rather than the want, the same mistake `alsoUnbound` is
  // there to avoid for the exorcist.
  const other = state.players.findIndex((p, i) => i !== seat && !p.barbarian);
  if (other >= 0) foundCity(state, spawnUnit(state, other, 'peasant', 20, 10));
  state.units.length = 0;
  return { state, city, owner: state.players[seat] };
}

const offer = (state: GameState, city: City) => {
  const o = buildOptions(state, city);
  return { units: o.units.filter((u) => !u.sails), buildings: o.buildings };
};

describe('the standing wants', () => {
  it('declares each one once, with an id that says which section it came from', () => {
    const ids = STANDING_WANTS.map((w) => w.id);
    expect(new Set(ids).size, `duplicate want: ${ids.join(', ')}`).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(4);
  });

  /**
   * **The order is balance, not housekeeping.**
   *
   * Section 152's reform-site block carries a comment reading "ahead of the
   * riots and the endings below", which is true of all four of these and
   * reads as though it should be first. It was written last and has always
   * been asked last. Moving it would change which thing a short-of-everything
   * city builds first, which is a balance change wearing a refactor's
   * clothes, so it is pinned here rather than left to a reading of a comment.
   */
  it('asks them in the order the sections added them', () => {
    // `reform-doorway` is last but one on purpose: it asks for the Anchor
    // Totem and **falls through to `reform-site`** where a yard cannot build
    // one, which is how "the Totem if you can, the Circle if you cannot" is
    // expressed. The three above it keep the priority section 154 gave them.
    expect(STANDING_WANTS.map((w) => w.id)).toEqual([
      'burrower',
      'spy',
      'unseen-agent',
      'exorcist',
      'reform-doorway',
      'reform-site',
    ]);
  });

  it('can actually fire: every want picks something in a yard that offers it', () => {
    // Asked of the side whose mechanic it is -- the reform sites are the
    // Unbound's and nobody else is ever offered one.
    const unreachable: string[] = [];
    // Each want belongs to a side: a Burrower-caste is the Hive's and a
    // reform site is the Unbound's, and asking a Kingdom yard for either
    // would fail for the wrong reason.
    const whose: Record<string, 'human' | 'unbound' | 'hivekin'> = {
      burrower: 'hivekin',
      // The one want that belongs to everybody *except* the Unbound: it is
      // the answer to them, so it is asked of a side that has to find one.
      exorcist: 'human',
      'reform-doorway': 'unbound',
      'reform-site': 'unbound',
      spy: 'human',
      'unseen-agent': 'human',
    };
    for (const want of STANDING_WANTS) {
      const faction = whose[want.id] ?? 'human';
      const { state, city, owner } = yard(faction, want.id === 'exorcist');
      if (!want.when(state, owner)) {
        unreachable.push(`${want.id}: switched off in the shipped game`);
        continue;
      }
      // Nothing owned, so the want is maximally short.
      if (want.have(state, owner) !== 0) {
        unreachable.push(`${want.id}: starts already satisfied`);
        continue;
      }
      if (want.target(state, owner) <= 0) {
        // Legitimate for a want gated on another: the unseen agent wants
        // nothing until the cheap agents exist. Satisfy every earlier want
        // in full and ask again.
        for (const earlier of STANDING_WANTS) {
          if (earlier.id === want.id) break;
          if (!earlier.when(state, owner)) continue;
          for (let i = 0; i < 8; i++) {
            if (earlier.have(state, owner) >= earlier.target(state, owner)) break;
            const pick = earlier.pick(offer(state, city));
            if (!pick || pick.kind !== 'unit') break;
            spawnUnit(state, owner.id, pick.id, city.x, city.y);
          }
        }
      }
      if (want.target(state, owner) <= 0) {
        unreachable.push(`${want.id}: wants none even once its prerequisite is met`);
        continue;
      }
      if (!want.pick(offer(state, city))) {
        unreachable.push(`${want.id}: nothing in a fully-unlocked yard satisfies it`);
      }
    }
    expect(unreachable, unreachable.join('; ')).toEqual([]);
  });

  it('asks for nothing once every want is satisfied', () => {
    const { state, city, owner } = yard('human');
    // Give the side as many of each as it wants.
    for (const want of STANDING_WANTS) {
      if (!want.when(state, owner)) continue;
      for (let i = 0; i < 6; i++) {
        if (want.have(state, owner) >= want.target(state, owner)) break;
        const pick = want.pick(offer(state, city));
        if (!pick || pick.kind !== 'unit') break;
        spawnUnit(state, owner.id, pick.id, city.x, city.y);
      }
    }
    expect(wantedHere(state, owner, offer(state, city))).toBeNull();
  });

  /**
   * A want that does not apply has to **fall through**, not stop the search.
   *
   * The loop returns the first want that is both short and satisfiable here,
   * so a gate that returned something falsy-but-stopping would silently hide
   * every want below it. The Kingdom is never offered a reform site and never
   * a Burrower, and both sit in the list -- one above the spy and one below
   * it -- so a Kingdom yard asking for an agent is the real test of that.
   */
  it('falls past the wants that are somebody else’s and reaches the next', () => {
    const { state, city, owner } = yard('human');
    const reform = STANDING_WANTS.find((w) => w.id === 'reform-site')!;
    const burrower = STANDING_WANTS.find((w) => w.id === 'burrower')!;
    expect(reform.when(state, owner), 'the Kingdom does not disperse').toBe(false);
    expect(burrower.pick(offer(state, city)), 'no Kingdom yard offers a digger').toBeNull();
    // And the want below the digger is still reached.
    const asked = wantedHere(state, owner, offer(state, city));
    expect(asked, 'the search stopped on a want that did not apply').not.toBeNull();
    expect(asked!.kind).toBe('unit');
  });

  /**
   * Section 193: the counter must not change the answer.
   *
   * `wantedHere` used to return at the first want that could be answered.
   * `WANT_TRACE` needs every want tagged on every pass -- a want that was live
   * and unanswerable is the whole measurement, and a loop that stops at the
   * first answer cannot see the ones behind it. So the loop runs to the end and
   * keeps the *first* item it found.
   *
   * That is only safe because every want is a pure read: no RNG, no mutation.
   * This pins the consequence rather than the comment. Against the old
   * early-return it passes for the wrong reason, so it is written as the
   * stronger claim -- the answer is the FIRST live want's pick, with a second
   * live want standing behind it, and the trace has seen both.
   */
  it('keeps answering with the first live want once the loop runs to the end', () => {
    const { state, city, owner } = yard('hivekin');
    // A Hive yard with everything learned and nothing built has at least two
    // live wants: the Burrower-caste (first) and the spy (second).
    const offered = offer(state, city);
    const live = STANDING_WANTS.filter(
      (w) => w.when(state, owner) && w.have(state, owner) < w.target(state, owner) && w.pick(offered),
    );
    expect(live.length, 'this test needs two live wants to mean anything').toBeGreaterThanOrEqual(2);

    WANT_TRACE.on = true;
    for (const k of Object.keys(WANT_TRACE.counts)) delete WANT_TRACE.counts[k];
    const got = wantedHere(state, owner, offered);
    const tagged = { ...WANT_TRACE.counts };
    WANT_TRACE.on = false;

    // The answer is the first live want's, exactly as before.
    expect(got).toEqual(live[0].pick(offered));
    // And the want behind it was still counted, which the early return could
    // not do: this is the line that fails against the old code.
    expect(tagged[`${owner.faction}|${live[1].id}|live`]).toBe(1);
  });

  it('counts a live want the yard cannot answer as blocked, not as met', () => {
    // The spy's advance taken away again, with everything else left learned:
    // the want is live (nobody holds an agent) and the yard has nothing to
    // offer, which is the one distinction section 193 is measuring.
    const { state, city, owner } = yard('hivekin');
    // BOTH advances that unlock an agent, not just the cheap one: the high
    // tier has its own (`nobody-in-particular`), and taking only
    // `someone-elses-business` away leaves a yard that still offers the
    // 55-shield agent -- a state no real game can be in, since the high tier's
    // prereq chain runs through the cheap one. Found by this assertion failing.
    const unlocksAnAgent = new Set(
      TECHS.filter((t) => t.units.some((u) => UNIT_TYPES[u]?.spy)).map((t) => t.id),
    );
    owner.techs = owner.techs.filter((t) => !unlocksAnAgent.has(t));
    const offered = offer(state, city);
    expect(offered.units.some((u) => u.spy), 'the advance should gate the agent').toBe(false);

    WANT_TRACE.on = true;
    for (const k of Object.keys(WANT_TRACE.counts)) delete WANT_TRACE.counts[k];
    wantedHere(state, owner, offered);
    const tagged = { ...WANT_TRACE.counts };
    WANT_TRACE.on = false;

    expect(tagged[`${owner.faction}|spy|blocked`]).toBe(1);
    expect(tagged[`${owner.faction}|spy|met`]).toBeUndefined();
  });
});
