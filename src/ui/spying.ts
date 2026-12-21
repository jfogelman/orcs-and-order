import type { City, GameState, Unit } from '../model/types';
import { unitType } from '../model/units';
import type { CityReading } from '../sim/spying';
import type { SabotageOutcome, SabotagePhase } from '../sim/sabotage';
import type { TurnOutcome } from '../sim/turning';
import type { StandingReading } from '../sim/gossip';
import type { InciteOutcome } from '../sim/incite';
import { TURNING, askingPrice, turnOdds } from '../sim/turning';
import type { DoubleOutcome } from '../sim/double';
import { askingPrice as doublePrice, doubleExposure, doubleOdds } from '../sim/double';
import type { BuyOutcome } from '../sim/bribery';
import { BRIBE, buyOdds, townPrice } from '../sim/bribery';
import { talkingAlready } from '../sim/unrest';
import { escapeHtml, openModal } from './dom';

/**
 * Section 136: what the spy came back with.
 *
 * A plain report rather than a scene. The joke in this feature lives in the
 * units and in what the other side is told, not in a banner -- and a dialog
 * that arrives every time a spy does its job is a dialog that wants reading
 * quickly.
 *
 * Everything here is read off the city as it stands at the moment of the
 * reading. It is a snapshot and is not kept: a spy tells you what is there
 * today, and tomorrow is another turn's work. That is deliberate and is the
 * difference between a spy and a permanent window.
 */
/**
 * Whether anybody noticed, said as its own bordered box.
 *
 * **The most important line in any of these dialogs**, and it was a clause at
 * the end of a flavour paragraph. Whether the spy got away with it decides
 * whether the unit still exists as an asset and whether a rival is now holding
 * a grudge -- it is not a footnote on the size of a town. Same box, same place,
 * same dashed border in all three dialogs, so a player learns where to look
 * once and then always looks there.
 */
function noticedBox(safe: boolean, said: string): string {
  return `<div class="spy-notice ${safe ? 'safe' : 'blown'}">
      <strong>${safe ? 'Nobody noticed.' : 'We were noticed.'}</strong> ${said}
    </div>`;
}

export function openReading(reading: CityReading, name: string): void {
  const line = (label: string, value: string) =>
    `<div class="stat-row"><span class="label">${escapeHtml(label)}</span><span class="value">${escapeHtml(
      value,
    )}</span></div>`;
  const work = reading.greatWork;
  openModal({
    title: `A Report on ${name}`,
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        ${line('Size', String(reading.size))}
        ${line('Building', reading.building ?? 'nothing in particular')}
        ${line(
          'Garrison',
          reading.garrison === 0
            ? 'nobody at all'
            : `${reading.garrison}, the stoutest a ${reading.strongest ?? 'something'}`,
        )}
        ${line(
          'Standing structures',
          reading.standing.length === 0 ? 'none worth the ink' : reading.standing.join(', '),
        )}
        ${
          work
            ? line(
                `Work on ${work.name}`,
                work.parts > 0
                  ? `${work.parts} ${work.parts === 1 ? 'piece' : 'pieces'} of it standing here`
                  : work.begun
                    ? 'begun, though not in this town'
                    : 'nothing of it started anywhere, that we can tell',
              )
            : ''
        }
      </div>
      <div class="panel-body">
        ${noticedBox(true, 'Nobody there has any idea you asked.')}
        <p class="flavor">Good for today only. Towns are not in the habit of staying
        the same.</p>
      </div>`,
  });
}

/**
 * Said when a spy comes back with nothing and nobody minded.
 *
 * **Every spy action gets a dialog, including this one.** The first version put
 * the quiet failure in the log instead, which put it one line under the
 * *caught* entry from an earlier attempt with no turn marker between them -- so
 * "they know whose it was" and "nobody seems to have minded" read as one
 * sentence contradicting itself. Three outcomes, three dialogs, and the player
 * is never left to work out which of two log lines was about this turn.
 */
export function openQuiet(unit: Unit, city: City): void {
  openModal({
    title: 'Nothing To Report',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">The ${escapeHtml(
          unitType(unit.type).name,
        )} spent the day outside ${escapeHtml(city.name)} and learned nothing useful.</p>
        ${noticedBox(true, 'It is still where it was, and still nobody’s business but ours.')}
        <p class="flavor">A wasted day and nothing worse. Try again tomorrow.</p>
      </div>`,
  });
}

/**
 * Said when a spy is caught.
 *
 * **This is the only moment the other side learns whose it was**, and the
 * dialog says so plainly, because the cost of being caught is the whole price
 * of the feature and a player who does not notice paying it will not weigh it.
 */
export function openCaught(state: GameState, unit: Unit, city: City, wore: boolean): void {
  const them = state.players[city.owner]?.name ?? 'They';
  openModal({
    title: 'Our Agent Was Noticed',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">The ${escapeHtml(
          unitType(unit.type).name,
        )} outside ${escapeHtml(city.name)} was noticed, and came back with nothing.</p>
        ${noticedBox(
          false,
          `${escapeHtml(them)} now know whose it was, and will remember it.${
            wore ? ' Whatever it was wearing, it is not wearing it convincingly any more.' : ''
          }`,
        )}
        <p class="flavor">Everything a spy does is anonymous until it is caught. This one
        was caught.</p>
      </div>`,
  });
}

/**
 * What a sweep turned up, or did not.
 *
 * **The empty result gets a dialog too**, and the same one, because most
 * sweeps find nothing and a player who is only told when it works cannot tell
 * "nobody is here" from "the button did nothing". It also says plainly that
 * the people found do not know they were found, since that is the entire prize
 * and it is invisible on the map -- their sprites do not change for anybody but
 * you.
 */
export function openSearch(state: GameState, unit: Unit, found: Unit[]): void {
  const named = found
    .map((u) => {
      const side = state.players[u.owner]?.name ?? 'somebody';
      return `<li>A ${escapeHtml(unitType(u.type).name)} of ${escapeHtml(side)}, at ${u.x}, ${u.y}</li>`;
    })
    .join('');
  openModal({
    title: found.length > 0 ? 'Not What They Appear' : 'Nothing Out Of Place',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">The ${escapeHtml(
          unitType(unit.type).name,
        )} spent the day watching the ground around it.</p>
        ${
          found.length > 0
            ? `<ul class="spy-found">${named}</ul>
               <div class="spy-notice safe">
                 <strong>They do not know.</strong> Being seen through is something only
                 we have learned. They will go on walking those about as though the
                 disguise still holds, which is the whole of what this was worth.
               </div>`
            : `<p class="flavor">Everything out there is what it says it is, as far as
               anybody of ours can tell. That is not the same as nobody being there.</p>`
        }
      </div>`,
  });
}

/**
 * What came of putting sand in the gears.
 *
 * The three outcomes are genuinely different here in a way the reading
 * ladder's are not, so the dialog says which plainly. A *failure* is a wasted
 * day. A *wreck* is somebody's season gone, and the victim is told it happened
 * and not by whom -- which the dialog says, because a player who does not
 * realise they stayed anonymous will not weigh the risk of the time they do
 * not. And being *caught* here costs the agent, which is the whole reason the
 * top of this ladder is a decision.
 */
export function openSabotage(
  state: GameState,
  unit: Unit,
  city: City,
  outcome: SabotageOutcome,
  phase: SabotagePhase,
): void {
  const them = state.players[city.owner]?.name ?? 'They';
  const name = unitType(unit.type).name;
  if (outcome.kind === 'caught') {
    openModal({
      title: 'Taken At The Works',
      width: 'min(560px, 96vw)',
      body: `
        <div class="panel-body">
          <p style="font-size:15px">The ${escapeHtml(name)} was caught at the works in
          ${escapeHtml(city.name)}, with their hands full.</p>
          <div class="spy-notice blown">
            <strong>We were caught.</strong> ${escapeHtml(them)} know whose it was, and
            will remember it.${
              outcome.lost ? ' The agent is not coming back.' : ''
            }</div>
          <p class="flavor">${
            phase.ending
              ? 'There was never going to be a quiet way to do that to a thing that ends the world. Every eye in their empire was already on it.'
              : 'Looking at a town is one thing. Being found inside its works is another.'
          }</p>
        </div>`,
    });
    return;
  }
  if (outcome.kind === 'failed') {
    openModal({
      title: 'Nothing Came Of It',
      width: 'min(560px, 96vw)',
      body: `
        <div class="panel-body">
          <p style="font-size:15px">The ${escapeHtml(name)} spent the day at
          ${escapeHtml(city.name)} and achieved nothing in particular.</p>
          <div class="spy-notice safe"><strong>Nobody noticed.</strong> The works are
          as they were, and so is the agent.</div>
        </div>`,
    });
    return;
  }
  openModal({
    title: 'The Works Are Wrecked',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <div class="stat-row"><span class="label">Town</span><span class="value">${escapeHtml(city.name)}</span></div>
        <div class="stat-row"><span class="label">What they were building</span><span class="value">${escapeHtml(outcome.what)}</span></div>
        <div class="stat-row"><span class="label">Shields gone</span><span class="value">${outcome.shields}</span></div>
        <div class="spy-notice safe">
          <strong>Nobody noticed.</strong> ${escapeHtml(them)} will find the works
          wrecked in the morning and will have no idea whose doing it was. Being caught
          is the only thing that ever puts a name to this.
        </div>
        ${
          phase.ending
            ? `<p class="flavor">And that was the thing they meant to win with. They will
               start it again, from nothing.</p>`
            : ''
        }
      </div>`,
  });
}

/**
 * The offer, before it is made.
 *
 * **Three named offers and two timings, rather than a slider and a number
 * box.** The same reasoning as sabotage's phases: a player should be deciding
 * *how generous to be* and *whether to wait*, which are questions with
 * characters, not solving for a gold figure. The odds are shown because they
 * are a fact about the offer and hiding them would make the dial meaningless.
 */
export function openOffer(
  state: GameState,
  spy: Unit,
  target: Unit,
  onChoose: (gold: number, delay: number) => void,
): void {
  const purse = state.players[spy.owner]?.gold ?? 0;
  const them = state.players[target.owner]?.name ?? 'they';
  const row = (label: string, share: number, delay: number) => {
    const gold = Math.round(askingPrice(target, delay) * share);
    const odds = Math.round(turnOdds(spy, target, gold, delay) * 100);
    const afford = gold <= purse;
    return `<button class="small${afford ? '' : ' disabled'}" data-gold="${gold}" data-delay="${delay}"
              ${afford ? '' : 'disabled'}>${escapeHtml(label)} &middot; ${gold}g &middot; ${odds}%</button>`;
  };
  openModal({
    title: `An Offer To A ${unitType(target.type).name}`,
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <div class="stat-row"><span class="label">They are asking</span><span class="value">${askingPrice(target)}g</span></div>
        <div class="stat-row"><span class="label">We have</span><span class="value">${purse}g</span></div>
        <p class="flavor">The money is spent whatever they say. A refusal is not a
        refund, and ${escapeHtml(them)} will be told exactly whose offer it was &mdash;
        this is the one thing a spy does by walking up and speaking.</p>
      </div>
      <div class="panel-body">
        <div class="stat-row"><span class="label">Now</span></div>
        <div class="button-row">
          ${row('Thin', 0.5, 0)}${row('Fair', 1, 0)}${row('Generous', 1.6, 0)}
        </div>
      </div>
      <div class="panel-body">
        <div class="stat-row"><span class="label">In ${TURNING.maxDelay} turns</span></div>
        <div class="button-row">
          ${row('Thin', 0.5, TURNING.maxDelay)}${row('Fair', 1, TURNING.maxDelay)}${row('Generous', 1.6, TURNING.maxDelay)}
        </div>
        <p class="flavor">Cheaper, because a soldier will agree to a great deal when
        the bill is some other week's problem. It stays theirs until then &mdash;
        fighting for them, holding their gate &mdash; and you choose the week.</p>
      </div>
      <div class="modal-actions"><button class="small" data-act="never-mind">Never mind</button></div>`,
    onMount: (root, close) => {
      root.querySelectorAll<HTMLElement>('[data-gold]').forEach((b) => {
        b.addEventListener('click', () => {
          close();
          onChoose(Number(b.dataset.gold), Number(b.dataset.delay));
        });
      });
      root.querySelector('[data-act="never-mind"]')?.addEventListener('click', () => close());
    },
  });
}

/** What came of the offer. */
export function openOfferResult(
  state: GameState,
  target: Unit,
  outcome: TurnOutcome,
): void {
  const who = unitType(target.type).name;
  if (outcome.kind === 'bought') {
    const later = outcome.on > state.turn;
    openModal({
      title: later ? 'They Will Remember' : 'Bought',
      width: 'min(560px, 96vw)',
      body: `
        <div class="panel-body">
          <p style="font-size:15px">${escapeHtml(who)} took the ${outcome.gold} gold.</p>
          <div class="spy-notice safe"><strong>Nobody noticed.</strong> ${
            later
              ? `They stay where they are and go on being somebody else's, right up until turn ${outcome.on}.`
              : 'They are ours, where they stand.'
          }</div>
        </div>`,
    });
    return;
  }
  openModal({
    title: 'They Said No',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">${escapeHtml(who)} heard the offer of ${outcome.gold} gold,
        turned it down, and went to tell somebody.</p>
        <div class="spy-notice blown"><strong>We were named.</strong> This is the one
        thing a spy does by walking up and speaking, so there was never a version of
        it that stayed anonymous once it failed. The money is gone too.</div>
      </div>`,
  });
}

/**
 * Section 211: an offer to somebody in the same trade.
 *
 * **The one dialog in the game that has to show two prices**, because this is
 * the one rung charged in gold *and* in exposure. Both are on screen before
 * the button is pressed: the gold on the button, the exposure beside it, and
 * the asymmetry spelled out -- a refusal names you, a success does not.
 *
 * It is deliberately the same shape as `openOffer`, which buys a soldier: a
 * player who has learned one bribe should not have to learn another. What it
 * does not copy is the pay-later row. A soldier can be bought on credit
 * because it stays where it is until the bill falls due; a double starts
 * reporting the moment it agrees, and there is nothing to defer.
 */
export function openDouble(
  state: GameState,
  spy: Unit,
  target: Unit,
  onChoose: (gold: number) => void,
): void {
  const purse = state.players[spy.owner]?.gold ?? 0;
  const them = state.players[target.owner]?.name ?? 'they';
  const named = Math.round(doubleExposure(spy) * 100);
  const row = (label: string, share: number) => {
    const gold = Math.round(doublePrice(target) * share);
    const odds = Math.round(doubleOdds(spy, target, gold) * 100);
    const afford = gold <= purse;
    return `<button class="small${afford ? '' : ' disabled'}" data-gold="${gold}"
              ${afford ? '' : 'disabled'}>${escapeHtml(label)} &middot; ${gold}g &middot; ${odds}%</button>`;
  };
  openModal({
    title: 'An Offer To A Professional',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <div class="stat-row"><span class="label">They are asking</span><span class="value">${doublePrice(target)}g</span></div>
        <div class="stat-row"><span class="label">We have</span><span class="value">${purse}g</span></div>
        <div class="stat-row"><span class="label">If they refuse, we are named</span><span class="value">${named}%</span></div>
        <p class="flavor">They stay ${escapeHtml(them)}'s. They go on doing exactly what
        they were doing &mdash; same orders, same colours, same place in
        ${escapeHtml(them)}'s muster &mdash; and every town they look at, we read over
        their shoulder. Nobody is told, because there is nothing to tell.</p>
      </div>
      <div class="panel-body">
        <div class="button-row">
          ${row('Thin', 0.5)}${row('Fair', 1)}${row('Generous', 1.6)}
        </div>
        <p class="flavor">The money is spent whatever they say. <strong>A refusal is
        the dangerous half</strong>: you have walked up to somebody whose trade is
        noticing and made them an offer. Agree, and the one person who will never
        report you is the one holding your purse.</p>
      </div>
      <div class="modal-actions"><button class="small" data-act="never-mind">Never mind</button></div>`,
    onMount: (root, close) => {
      root.querySelectorAll<HTMLElement>('[data-gold]').forEach((b) => {
        b.addEventListener('click', () => {
          close();
          onChoose(Number(b.dataset.gold));
        });
      });
      root.querySelector('[data-act="never-mind"]')?.addEventListener('click', () => close());
    },
  });
}

/** What came of the offer to their agent. */
export function openDoubleResult(state: GameState, target: Unit, outcome: DoubleOutcome): void {
  const them = state.players[target.owner]?.name ?? 'They';
  if (outcome.kind === 'doubled') {
    openModal({
      title: 'Ours Now, And Still Theirs',
      width: 'min(560px, 96vw)',
      body: `
        <div class="panel-body">
          <p style="font-size:15px">They took the ${outcome.gold} gold.</p>
          <div class="spy-notice safe"><strong>Nothing about them changes.</strong>
          ${escapeHtml(them)} will go on sending them wherever they please, and we will
          know what they find there &mdash; including the places our own agents will
          never walk to.</div>
        </div>`,
    });
    return;
  }
  openModal({
    title: 'They Said No',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">They heard the offer of ${outcome.gold} gold and turned it down.</p>
        <div class="spy-notice ${outcome.named ? 'blown' : 'safe'}">${
          outcome.named
            ? `<strong>We were named.</strong> ${escapeHtml(them)} know whose agent walked up to theirs, and our disguise is no use against them any more.`
            : `<strong>They cannot say who asked.</strong> Somebody made ${escapeHtml(them)}'s agent an offer, and that is all anybody knows.`
        }</div>
        <p class="flavor">The money is gone either way.</p>
      </div>`,
  });
}

/**
 * What the market had to say.
 *
 * Laid out as a list of *their* neighbours rather than as numbers about us,
 * because the whole value of this rung is that it is about somebody who is not
 * in the room. The side asked is named once at the top and never again; every
 * row is "what they make of <somebody>".
 */
export function openGossip(state: GameState, reading: StandingReading, where: string): void {
  const them = state.players[reading.about]?.name ?? 'They';
  const rows = reading.rows
    .map((r) => {
      const other = state.players[r.other]?.name ?? 'somebody';
      const sign = r.standing > 0 ? '+' : '';
      // Three separate facts, said separately. The mood is how they feel, the
      // truce is what they have signed, and the fighting is whether anybody is
      // actually shooting -- and a pair can be any combination of those.
      const note = [
        r.fighting ? '<strong>fighting</strong>' : '',
        r.truce ? 'truce' : '',
      ]
        .filter(Boolean)
        .join(', ');
      return `<div class="stat-row"><span class="label">${escapeHtml(other)}</span><span class="value">${escapeHtml(
        r.mood,
      )} <span class="muted">(${sign}${r.standing})</span>${
        note ? ` &mdash; ${note}` : ''
      }</span></div>`;
    })
    .join('');
  openModal({
    title: `What They Say In ${where}`,
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">What ${escapeHtml(them)} make of their neighbours.</p>
        ${rows || '<p class="flavor">They have not met anybody worth an opinion.</p>'}
      </div>
      <div class="panel-body">
        <div class="spy-notice safe"><strong>Nobody minded.</strong> Asking who people
        are cross with is not a thing anybody has thought to forbid.</div>
        <p class="flavor">Opinions move slowly, so this is worth knowing for a good
        while &mdash; unlike a garrison, which is worth knowing until tomorrow.</p>
      </div>`,
  });
}

/** What came of a word in the wrong ear. */
export function openIncite(
  state: GameState,
  unit: Unit,
  city: City,
  outcome: InciteOutcome,
): void {
  const them = state.players[city.owner]?.name ?? 'They';
  if (outcome.kind === 'caught') {
    openModal({
      title: 'Caught Talking',
      width: 'min(560px, 96vw)',
      body: `
        <div class="panel-body">
          <p style="font-size:15px">The ${escapeHtml(
            unitType(unit.type).name,
          )} was noticed saying a great deal to the wrong people in ${escapeHtml(city.name)}.</p>
          <div class="spy-notice blown"><strong>We were noticed.</strong> ${escapeHtml(
            them,
          )} know whose it was, and will remember it. The agent got away, which is more
          than can be said for being found in somebody's works.</div>
        </div>`,
    });
    return;
  }
  openModal({
    title: 'They Are Talking',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">${escapeHtml(city.name)} is chewing over its grievances,
        and will go on doing so until turn ${outcome.until}.</p>
        <div class="spy-notice safe"><strong>Nobody noticed.</strong> ${escapeHtml(them)}
        can see perfectly well that something has got into the place. They have no idea
        who to blame for it.</div>
        <p class="flavor">It takes patience away rather than forcing a riot. A town with
        room to spare will shrug this off; a town already stretched will not.</p>
      </div>`,
  });
}

/**
 * The offer for a whole town, before it is made. Section 184.
 *
 * **Three named offers, as with a soldier**, and for the same reason: the
 * decision is how generous to be, not what number to solve for. What is
 * different is the panel above them, which exists because the price here is
 * made of four things the player can *do something about* -- and one of them,
 * the owner's bank, is a fact about somebody else that nothing else in the
 * game shows you.
 */
export function openTownOffer(
  state: GameState,
  spy: Unit,
  city: City,
  onChoose: (gold: number) => void,
): void {
  const purse = state.players[spy.owner]?.gold ?? 0;
  const them = state.players[city.owner]?.name ?? 'they';
  const asking = townPrice(state, city);
  const softened = talkingAlready(state, city) || city.disorder;
  const row = (label: string, share: number) => {
    const gold = Math.round(asking * share);
    const odds = Math.round(buyOdds(state, spy, city, gold) * 100);
    const afford = gold <= purse;
    return `<button class="small${afford ? '' : ' disabled'}" data-gold="${gold}"
              ${afford ? '' : 'disabled'}>${escapeHtml(label)} &middot; ${gold}g &middot; ${odds}%</button>`;
  };
  openModal({
    title: `Buying ${city.name}`,
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <div class="stat-row"><span class="label">The asking price</span><span class="value">${asking}g</span></div>
        <div class="stat-row"><span class="label">We have</span><span class="value">${purse}g</span></div>
        ${
          softened
            ? `<div class="spy-notice safe"><strong>They are already unhappy</strong>, which
               is ${Math.round(BRIBE.unrestCut * 100)}% off the asking price. This is what
               fomenting discontent is for.</div>`
            : ''
        }
        <p class="flavor">Nothing is sacked and nobody dies: every building is left
        standing and the walls with them. That is the whole difference between this and
        an army, and it is what the money is for.</p>
        <p class="flavor">The price is the size of the place, what is standing in it, how
        many soldiers are billeted there &mdash; and how much ${escapeHtml(them)} have in
        the bank. A rich empire is dear to buy from, and a side down to
        ${BRIBE.floor} towns sells nothing at all.</p>
      </div>
      <div class="panel-body">
        <div class="button-row">
          ${row('Thin', 0.5)}${row('Fair', 1)}${row('Generous', 1.6)}
        </div>
        <p class="flavor">The money is spent whatever the answer is, and a refusal names
        us to ${escapeHtml(them)}. The garrison will not serve a bought magistrate and
        marches home; the townsfolk will be sore about it for ${BRIBE.resentment} turns.</p>
      </div>
      <div class="modal-actions"><button class="small" data-act="never-mind">Never mind</button></div>`,
    onMount: (root, close) => {
      root.querySelectorAll<HTMLElement>('[data-gold]').forEach((b) => {
        b.addEventListener('click', () => {
          close();
          onChoose(Number(b.dataset.gold));
        });
      });
      root.querySelector('[data-act="never-mind"]')?.addEventListener('click', () => close());
    },
  });
}

/**
 * What came of an offer for a town. Section 184.
 *
 * Section 202: `BuyOutcome` has **three** kinds and this read two of them.
 * `impossible` fell through to "Not For Sale", which told the player an offer
 * of 0 gold had been made, that they had been named by it, and that the money
 * was gone -- three things that are all false, in the one case where nothing
 * happened at all.
 *
 * Not reachable from today's only caller, which asks `canBuyTown` before it
 * opens the offer and holds the game still behind a modal until the answer.
 * Fixed anyway, and fixed by *narrowing* rather than by adding a branch to the
 * prose: `buyTown` re-checks `canBuyTown` rather than trusting its caller, so
 * the kind exists precisely because somebody expected it to arrive one day.
 * The `never` below means a fourth kind is a compile error here instead of a
 * fourth confident falsehood.
 */
export function openTownResult(
  city: City,
  former: string,
  outcome: BuyOutcome,
): void {
  if (outcome.kind === 'impossible') {
    openModal({
      title: 'No Offer Was Made',
      width: 'min(560px, 96vw)',
      body: `
        <div class="panel-body">
          <p style="font-size:15px">Whatever was true of ${escapeHtml(city.name)} when our
          agent set out, it is not true now, and there was nobody left to make the offer
          to.</p>
          <div class="spy-notice safe"><strong>Nobody noticed.</strong> Nothing was said,
          nothing was signed, and the money is still ours.</div>
        </div>`,
    });
    return;
  }
  if (outcome.kind === 'bought') {
    openModal({
      title: 'Bought',
      width: 'min(560px, 96vw)',
      body: `
        <div class="panel-body">
          <p style="font-size:15px">${escapeHtml(city.name)} is ours, for ${outcome.gold} gold.
          Not a building touched.</p>
          <div class="spy-notice safe"><strong>The garrison would not serve a bought
          magistrate</strong> and has marched home. ${escapeHtml(former)} know what
          happened, and so does everybody who lives here &mdash; expect them to be sore
          about it for ${BRIBE.resentment} turns.</div>
          <p class="flavor">Nobody may buy this place again for ${BRIBE.settles} turns.
          It has had quite enough excitement.</p>
        </div>`,
    });
    return;
  }
  if (outcome.kind !== 'refused') {
    const _exhaustive: never = outcome;
    void _exhaustive;
    return;
  }
  openModal({
    title: 'Not For Sale',
    width: 'min(560px, 96vw)',
    body: `
      <div class="panel-body">
        <p style="font-size:15px">${escapeHtml(city.name)} heard the offer of
        ${outcome.gold} gold and showed our agent the door.</p>
        <div class="spy-notice blown"><strong>We were named.</strong> An offer for a whole
        town is made to somebody who signs for it, and somebody who signs for a town has
        a report to write. The money is gone with it.</div>
      </div>`,
  });
}
