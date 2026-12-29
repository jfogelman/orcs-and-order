import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'vitest';
import type { Arm } from './sweep';
import { NEW_GAME, estimate, rawRows, report, runSweep, seedSet } from './sweep';
import { NAVAL } from '../src/ai/naval';
import { DOMINANCE } from '../src/sim/turn';
import { ENDING_ROAD } from '../src/sim/research';
import { ENDING_FOCUS, ENDING_HOIST, ENDING_LIST } from '../src/sim/endings';

// The shipped game, shared with the probes. See the note at the top of it.
import { control } from './control';

/**
 * The question this sweep is currently asking.
 *
 * **Edit `ARMS` and run `npm run sweep`.** This file is the question; `sweep.ts`
 * is the machinery, and there is no reason to touch it. It does not run with
 * the ordinary suite -- it plays hundreds of whole games -- so it lives behind
 * its own config.
 *
 * The rules that are not negotiable, and that `runSweep` enforces:
 *
 * - **At least two arms, and they must really differ.** Emulate a control by
 *   moving a constant, never by stashing the source: `git stash push --
 *   <paths>` rejects the entire pathspec when any one path is untracked, so a
 *   control arm that stashes `src/` next to a new file stashes nothing and runs
 *   the new code twice. Section 59.
 * - **Two seed sets.** One to tune against, one to decide with. Section 19's
 *   numbers reversed between them.
 *
 * The arms below are whatever is being asked right now. Replace them.
 */

// Declared rather than pulled in via @types/node, matching the balance suite.
declare const process: { env: Record<string, string | undefined> };

/**
 * Every arm sets **every** knob, including the ones it is not changing.
 *
 * An arm that only sets what it moves inherits whatever the previous arm left
 * behind, which is a different bug from section 59's and the same kind of wrong
 * answer.
 */
// The shipped game lives in `control.ts` now, so the probes can play it too.
// See the note at the top of that file: they were not, and it showed.

const buildArms = (): Arm[] => {
  /**
   * Section 161: **the Hive wins more than anybody and only ever one way.**
   *
   * Of 108 games of the shipped arm: Hivekin 40, Kingdom 33, Horde 16,
   * Wandering Folk 3, Unbound 3, 13 unfinished. Five sides, so an even share
   * is about 20. Every one of the 40 is their own ending -- not one win by
   * conquest, dominance or points, in any arm -- and they finish it on turn
   * **193** against 270 for the Mysterious Object and 283 for the Portal.
   *
   * It is not a small side punching up. It is two games wearing one average:
   *
   * | | games | cities | pop | units | wins |
   * |---|---|---|---|---|---|
   * | it established | 52 | 5.92 | 40.1 | 29.7 | **40 (77%)** |
   * | it did not | 56 | 1.15 | 9.6 | 2.9 | **0** |
   *
   * Nothing drifted to get here. Section 125 gave them the shortest road to
   * an ending in the game and the cheapest ending, on purpose, because before
   * that they could not win at all -- and tuned it to 4 wins in 12, which in
   * a *three-sided* game was exactly even. Sections 142 and 152 then added
   * two more sides and nobody re-asked. Jeremy: *"hivekin shouldn't just be
   * the default winners, definitely not."*
   *
   * ## What the arms actually charge, which is not what they are named
   *
   * `buildings.ts` prices the three works at 180/180/240. **The Hive has not
   * paid that since section 153.** Section 136 made the price a lerp on how
   * early they arrive, anchored at turn `HIVEKIN.from` (90); section 153
   * replaced the single turn-90 arrival with one gap per slot, so on Normal
   * they land in turns 20-60 and pay **735-915**. Turn ninety is no longer
   * reachable at any level, so six hundred is a price the game cannot charge
   * and the control arm is not "six hundred".
   *
   * | arm | `works` | base | **effective, turns 20-60** |
   * |---|---|---|---|
   * | `as shipped` | 1 | 600 | **735-915** |
   * | `half again` | 4/3 | 800 | **980-1220** |
   * | `double-ish` | 5/3 | 1000 | **1225-1525** |
   *
   * For scale, the other four endings are flat: Portal, Caravan and Party at
   * 1000, the Mysterious Object at 1200.
   *
   * ## What would count
   *
   * The win column is the point here, which is unusual -- `attribution-
   * needs-the-same-bar` normally forbids reading rare-event counts, but 40 of
   * 108 is not a rare event and the three arms are a monotone ladder, so a
   * monotone fall across both seed sets is the thing to look for. The column
   * that should move with it is **the turn the Hive's ending lands**: if the
   * price bites, 193 moves toward the 270-283 the empires take, and the
   * ending race becomes a race.
   *
   * The failure mode to watch for is the lever being a cliff rather than a
   * slope -- section 125 found exactly that when it repriced the *road*
   * (860, 710 and 610 beakers all gave zero wins). If `half again` and
   * `double-ish` both give roughly nothing, the answer is "somewhere under
   * 800" and the next sweep is a narrower ladder, not a wider one.
   */
  /**
   * ## Section 171, and the arms above are spent
   *
   * The ladder above ran on 2026-10-28 and shipped `works` at 800. Section 169
   * then measured the column it never looked at: the **road** to each ending
   * advance, cumulative over prerequisites, runs 165 / 430 / 700 / 965 / 1035
   * for hive / orc / wandering / human / unbound, and how often a side learns
   * its ending advance is monotone in that number. The Hive learns its own in
   * **18 games of 18**; the Unbound learn theirs in **three**.
   *
   * Jeremy, 2026-11-08, given both directions: *"Hivekin lengthen to match the
   * others more closely."*
   *
   * ## Why these three numbers and not the obvious ones
   *
   * **Section 125 already swept this lever and found a cliff.** Roads of 860,
   * 710 and 610 beakers all returned **0 wins of 12**, and the column that
   * explains it is `advances`: **11.8 in every arm**. At 9.9 beakers a turn
   * against the Horde's 19.1 and the Kingdom's 32.4, a 610-beaker road is the
   * Hive's whole research life. Its words: *"860 to 710 to 610 are the same
   * answer wearing different numbers."* Only 165 produced a win at all.
   *
   * So the faithful minimal reading of the ruling -- parity with the nearest
   * other road, the Horde's 430 -- sits **above two settings already measured
   * at zero**, and a ladder reaching for 700 or 1035 would be three arms of
   * nothing. That is the sweep section 125 already paid for.
   *
   * **What is genuinely unknown is whether the cliff is still there.** Section
   * 125 probed a Hive arriving around turn 105 with 3.5 cities; section 153's
   * stagger lands it in turns 20-60, so it now has a much longer life and more
   * income than the 9.9/turn that made the cliff. The cliff is a fact about
   * throughput, and throughput moved.
   *
   * | arm | multiplier | road | what it tests |
   * |---|---|---|---|
   * | `as shipped` | 1 | **165** | the control, and section 161's 21% |
   * | `twice the road` | 2.35 | **300** | still well under the old cliff |
   * | `horde parity` | 3.65 | **430** | the ruling, at its gentlest |
   *
   * ## What would count
   *
   * `advances` is the column to read first, not wins. If it pins near 12 in
   * the two longer arms the way it did in section 125, the cliff has not moved
   * and the ruling cannot be delivered by this lever at any setting -- which is
   * a finding, and the one that sends this back to Jeremy with throughput or
   * depth as the alternative rather than price.
   *
   * If `advances` rises with the longer roads, the cliff has moved, the ladder
   * is a slope again, and the question becomes where on it 20% sits.
   *
   * The road is `65 + 100 x multiplier`: `all-is-the-hive` costs 100 of its
   * own and its prerequisites sum to 65.
   */
  /**
   * ## Section 176: the two halves of the build-choice fault, as a 2x2
   *
   * The road ladder above is spent -- section 172 measured it inert. Sections
   * 174 and 175 then found two faults in how a city decides what to build, and
   * they are in series:
   *
   * - **`BUILD_ORDER.cheapest`.** `unlockedBuildings` returns buildings in the
   *   order their advances were learned, because it fills a Set by walking
   *   `player.techs`. Five rules take the *first match* over that list, so
   *   research order silently decides which content building, ending work,
   *   supply house, economy building and barracks every AI builds. Measured in
   *   one of the five: cheap-learned-first is **45/45** for the three factions
   *   that build a library and **0/37** for the two that never do. The sibling
   *   `unlockedUnits` sorts by cost and this function never got the line.
   * - **`AI_TUNING.keepBuilding`.** Production is re-chosen every turn and step
   *   4 commits on a 40% roll, so a city holds a building two turns in five and
   *   a completing unit spends the shields in between. Section 174 measured the
   *   ceiling: 112 and 118 shields banked toward a 130-shield building, and the
   *   Hive stalling at 57 of 60.
   *
   * **Four arms rather than three, which is 432 games and the reason for it.**
   * The ordering fault points two factions at a 130-shield building; the churn
   * fault is what makes 130 unreachable. Fix the order alone and they are
   * pointed at a 60-shield building they can finish. Fix the churn alone and
   * they can finish the 130 one. Either arm alone would be credited with the
   * other's effect, and a three-arm ladder cannot separate them. `attribution-
   * needs-the-same-bar`, applied before the measurement instead of after.
   *
   * ## What would count
   *
   * `cheapest` is the one with a prediction attached: the Unbound and the
   * Wandering Folk should start building libraries at all, from 0 and 1 of 36.
   * If that column does not move, section 175's mechanism is wrong.
   *
   * `keepBuilding` has **no prediction and is the one to be suspicious of**.
   * Section 4e's rush-buying and section 53's forward bases were both repairs
   * this obvious and both measured as harmful or inert. A guard that makes
   * every empire finish more buildings also makes the Kingdom finish more
   * buildings, and the Kingdom is already on 31.5%.
   *
   * The column to watch beside the win shares is **unfinished games**: both
   * levers move shields out of soldiers and into buildings, and section 160
   * retired a measured gain for costing a third of all games to the turn limit.
   */
  /**
   * ## Section 177: the road-crew budget, counted by the flag that digs
   *
   * Step 3d builds `options.units.find((u) => u.works)` and then budgets
   * against units flagged `settler`. For the two empires and the Wandering
   * Folk that is one unit, and `ROAD_TRACE` measures the two counts as
   * identical to two decimals over 72 games on both seed sets: the budget
   * closes 98.5 to 99.6% of the time and the step fires about 1%. The Hive's
   * Worker (15, and the cheapest thing they own, so the cost sort always
   * reaches it first) and the Unbound's Effigy (20, declared before the
   * equally-priced Domovoi, so the tie-break takes it) are `works` and not
   * `settler`. Their budgets therefore count something they rarely build --
   * the Unbound's reads **0.8** while the field holds **11 to 14** diggers --
   * and step 3d answers **53 to 57%** of their production decisions against
   * everyone else's 1%.
   *
   * Two arms, not four: there is one lever and no second fault in series with
   * it.
   *
   * ## What would count
   *
   * The mechanism is already measured, so this arm is only about the
   * consequence. `ROAD_TRACE`'s `would be full` column is the prediction, and
   * it is a *different* prediction per faction:
   *
   * - **Unbound 99.7 and 99.3%.** Counted by `works` their budget lands
   *   exactly where the empires already sit, so step 3d should fall from 57%
   *   of their decisions to about 1% and roughly half their production should
   *   go somewhere else. That is a large redirection, not a tidy-up: section
   *   176 shipped on a change worth 0 to 2 wins in 108, and this is not that
   *   shape.
   * - **Hive 49.0 and 86.4%.** Their digger costs 15 and does not survive, so
   *   the budget would be full far less often. Expect step 3d roughly halved
   *   rather than ended.
   *
   * **No prediction on wins, and that is the point.** Section 4e's
   * rush-buying, section 53's forward bases and section 176's production guard
   * were all repairs this obvious, and all three measured harmful or inert to
   * the sides they were meant to help -- twice because the side with the least
   * slack valued flexibility over the thing the repair bought it. The Unbound
   * currently spend half their production on Effigies and finish 1 library in
   * 36; if the redirected shields go into soldiers that die, this will read as
   * harmful and should stay off.
   *
   * Columns to watch beside the win shares: **unfinished games** (shields
   * moving out of roads and into anything else), the Unbound's **cities** and
   * **routes** (roads are what their trade rides on, and 8 to 14 diggers do
   * lay a network), and **fights** -- the guard in section 176 bought fewer
   * fights for exactly the two factions it was meant to help.
   */
  /**
   * ## Section 179: what a latecomer arrives with
   *
   * Section 178 went looking for the Unbound being ground down and found the
   * opposite: their peak-to-final drop is the *smallest* in the game, and what
   * actually happens is that they are **wiped out in 8 or 9 games of 18**,
   * while when they survive they finish on 6 to 7 cities, second only to the
   * Kingdom. They are bimodal, and it is decided early -- median elimination
   * turn 72 to 79, and the games they lose have a median peak of **one or two
   * cities**. They never establish.
   *
   * Section 160 had already found the arrival *slot* beats the faction, and
   * section 178 confirmed it from a second direction: in all four
   * faction-by-set cells, the eliminated games drew later slots than the
   * survived ones, by 10 to 18 turns. But the slot cannot explain a lifespan
   * whose median is 25 turns and 14 and whose minimum is **5 on both sets**. A
   * side gone five turns after arriving is not dying of a late slot.
   *
   * ## The lever, and the arithmetic that makes it a candidate
   *
   * Every latecomer arrives through one routine, `maybeArrive`, governed by
   * constants that happen to live under `HIVEKIN`: `founders` is a count (2)
   * and the escort is a **shields budget** since section 157 -- deliberately,
   * so that "a dearer founder should not mean a lonelier one" while the escort
   * stays "what it costs". Divided by each faction's own starter:
   *
   * | faction | starter | cost | escort at 40 | at 60 | at 80 |
   * |---|---|---|---|---|---|
   * | hivekin | fodder | 10 | **4** | 6 | 8 |
   * | wandering | wf-skirmisher | 13 | **3** | 4 | 6 |
   * | unbound | revenant | 20 | **2** | 3 | 4 |
   *
   * So the faction with the dearest starter arrives with **half the guard the
   * Hive does** out of an identical budget -- and it is the one that dies
   * within 5 to 25 turns of arriving, half the time. The Hive, on four bodies,
   * is wiped out in 3 or 4 games of 18.
   *
   * **Three arms, a dose ladder rather than a switch.** 40 is the shipped
   * game; 60 and 80 are the two readings of "the dearest starter still gets
   * three or four". A ladder because a monotone response across three doses is
   * evidence and a single better arm is a coin landing the right way up --
   * section 172 spent a whole section learning that from a two-arm ladder that
   * turned out to be flat.
   *
   * ## What would count
   *
   * The column is **`gone`**, added to the report in this section: games a
   * side ended holding no city. The sweep has reported `cities` as a mean
   * since the beginning and could not see this at all, which is why section
   * 178 needed a probe of its own to find it. The Unbound sit at 8 or 9 of 18.
   * If a bigger guard is the answer, that falls and their `cities` mean rises
   * *because* the zeroes leave it, not because the survivors get bigger.
   *
   * **No prediction on wins, and a specific reason to distrust the obvious
   * one.** This is the fourth repair in this arc that looked obvious: section
   * 4e's rush-buying, 53's forward bases and 176's production guard all
   * measured harmful or inert to the sides they were built for, twice because
   * the side with the least slack valued flexibility over what the repair
   * bought it.
   *
   * **And the attribution is confounded by design, which has to be said
   * plainly.** A shared budget moves all three latecomers: the Hive goes from
   * four bodies to six and eight, and it is already on an even win share after
   * section 161. So an improvement in the Unbound cannot be cleanly separated
   * from a board where every latecomer arrives stronger. The design that
   * *would* isolate it is a floor on bodies rather than a bigger budget --
   * `Math.max(3, floor(shields / cost))` -- which leaves the cheap-starter
   * factions exactly where they are. That is a different design claim, so it
   * is not smuggled in here; if this ladder moves the `gone` column, the floor
   * is the arm that says whose guard did it.
   *
   * Columns to watch beside `gone`: the **Hive's** win share and cities, since
   * it gains most in absolute bodies; **unfinished games**, because a side
   * that survives instead of dying is a side still playing at the turn limit;
   * and **fights**, which rose the last time more soldiers appeared on the map.
   */
  /**
   * ## Section 179b: the same four bodies, bought the other way
   *
   * The ladder above ran. The column moved: the Unbound ended with no city in
   * **56 games of 108 at 40 shields and 41 at 80**, non-increasing in both
   * sets, paired by seed 21 rescued against 6 lost, exact McNemar **p =
   * 0.006**. Conditioned on surviving they end slightly *smaller*, so it is an
   * elimination result and not a strength one -- which is exactly what `gone`
   * was added to be able to say.
   *
   * **And the route to it was wasteful.** 80 shields takes the Hive from four
   * bodies to eight, and the Hive is the faction that moves least in the whole
   * run (`gone` 24 → 19 → 22, p = 0.87; wins 25 → 31 → 26). Meanwhile the
   * board stops resolving: games out of turns 16 → 22 → **28** of 108, paired
   * p = 0.023, and pooled over all 324 games the chance of running out is set
   * almost entirely by how many sides are still standing -- 0% at two, 5% at
   * three, 26% at four, **66% at five**.
   *
   * So this arm buys the same four Revenants with a **floor on bodies** at the
   * shipped budget, which is section 157's own reasoning about founders -- "a
   * dearer founder should not mean a lonelier one" -- applied to the escort,
   * and keeps what the budget was for: the class is priced, the dear end has a
   * minimum, faction six still needs no entry.
   *
   * | faction | starter | cost | **shipped** | floor 4 | floor 6 |
   * |---|---|---|---|---|---|
   * | hivekin | fodder | 10 | **4** | 4 | 6 |
   * | wandering | wf-skirmisher | 13 | **3** | 4 | 6 |
   * | unbound | revenant | 20 | **2** | 4 | 6 |
   *
   * **The middle arm is the one that discriminates**, and it does what 80
   * shields could not: it moves the Unbound to four and the Hive not at all.
   * Written down before the run, because it is the whole reason to spend
   * another 97 minutes:
   *
   * - If **four bodies** is what the Unbound were missing, floor 4 reproduces
   *   most of the `gone` drop -- 56 towards 41 of 108 -- while the unfinished
   *   column stays near 16 rather than going to 28.
   * - If what actually happened at 80 was **every latecomer arriving
   *   stronger**, floor 4 moves `gone` far less, because two of the three
   *   factions barely change.
   * - Either way the Hive is the control: it is on four in both of the first
   *   two arms, so anything that moves for it between them is noise, and the
   *   run carries its own noise estimate for once.
   *
   * Floor 6 is there because 80 shields was not a clean reading of "more is
   * better" either -- it is the dose arm, and if the unfinished cost comes
   * back at floor 6 with the Hive back up at six bodies, that is a second
   * pointer at whose guard was buying it.
   *
   * It also re-asks the one cell section 179 left unresolved. The Wandering
   * Folk's best arm there was 60 shields -- four bodies, `gone` 65 → 53 of
   * 108, p = 0.029, with cities, population and units up in both sets -- but
   * it broke monotonicity (3 → 6 bodies did nothing), section 159's own probe
   * found 2 and 6 bodies alike for them, and it was the best of six cells. It
   * was written up as unresolved. Floor 4 puts them on four again on the same
   * 108 maps, which is an independent test of that cell rather than a
   * re-reading of it.
   *
   * **Three bodies is not an arm**, and that is a saving rather than an
   * omission: a floor of 3 only changes the Unbound, from two to three, and
   * the 60-shield arm already measured the Unbound at three bodies as inert
   * (52 of 108 against 56, paired p = 0.56).
   */
  /**
   * ## Section 180: what a treaty is worth, and whether it is ever offered
   *
   * Section 154's item 1 measured where gold actually goes and found **one
   * sink that matters, and it is espionage**: turning a spy is the largest
   * outgoing for every side that spends anything. The Kingdom banks 728 and
   * spends 952 a game; the Hive banks 612 and spends 67; the Unbound bank 546
   * and spend 80. Gold is not dead, it is dead **for three of the five**.
   *
   * Section 180 built the one option that survived that item's own
   * re-measurement. Tribute is the only gold sink proposed here that cannot
   * compound a lead: a sink that buys *power* pays whoever has the most gold,
   * which is what retired rush-buying and killed the mercenary market, but a
   * sink that buys *peace* is worth most to whoever is losing.
   *
   * ## The two things that could be wrong, and they are different things
   *
   * `aiTerms` attaches gold to a treaty only when the strength ratio passes
   * **1.3 or 0.8**, and then a flat **25 or 30**. Section 168 measured the
   * result as peace terms moving 3 to 49 gold in a whole game. There are two
   * candidate explanations and the ladder is built to separate them:
   *
   * - **The figure.** 25 gold against a 600-gold treasury is not a term in
   *   anybody's decision, whatever the band does.
   * - **The band.** Most wars are not lopsided enough to open it, so most
   *   treaties carry nothing however large the payment would have been.
   *
   * Making the payment bigger does not make it more frequent, so these do not
   * substitute for each other and one arm cannot answer both.
   *
   * | arm | what a treaty carries | when it carries it |
   * |---|---|---|
   * | flat 25 and 30 | the game up to section 179 | 1.3 / 0.8 |
   * | a share of the purse | 0.2 of the payer, 0.25 demanded, cap 120 | 1.3 / 0.8 |
   * | and offered more often | the same share | **1.1 / 0.9** |
   *
   * Each step moves exactly one thing: arm 1 to 2 is the figure at the
   * shipped band, arm 2 to 3 is the band at the shipped share.
   *
   * ## The first arm is also a canary
   *
   * `TRIBUTE.proportional = false` is the old game *exactly* -- `tributeOf`
   * keeps that path floorless for this reason -- so arm 1 should reproduce
   * section 179c's shipped arm **bit for bit**, on the same seeds. Section
   * 179c established that a shared arm replays identically across runs, and
   * that is what let two three-arm ladders pool into one five-arm design.
   *
   * So check it before reading anything else. If arm 1 differs from 179c's
   * shipped rows, something unpinned has leaked into `control()` since, and
   * every comparison in both runs is void. It costs nothing and it is the only
   * cheap test of that there is.
   *
   * ## What would count, and what the risk is
   *
   * The sink works if the three hoarding sides **end with less banked**. That
   * is the point of the section.
   *
   * But banked gold alone cannot tell a drained hoard from a transfer, and the
   * risk was written into section 180 before it was built: **the coin flows to
   * whoever is winning the war**, who already has a working sink in espionage.
   * So read banked gold per side together with `wins` and `gone`. If the
   * Kingdom's banked gold rises while nobody else's falls, this is a transfer
   * to the strongest side wearing a sink's clothes and should come back out.
   *
   * A second thing to read rather than assume: the Hive may **never be
   * billed**. It wins by its own ending without contesting the military
   * dimension, so a band keyed to a lopsided war may simply never open for it
   * -- in which case the faction with the deadest gold is untouched by both
   * arms, and the band, not the share, is the whole lever. Arm 3 is the one
   * that can say so.
   */
  /**
   * Section 184: **buying a town, and whether the price is anywhere near
   * right.**
   *
   * Section 183 reopened section 154's item 1 rather than closing it --
   * tribute is a real sink, it reaches the Hive, and all three hoarding sides
   * still end on 250 to 500 banked. Section 184 is that item's last untouched
   * option: an agent beside a town makes an offer for the whole place.
   *
   * ## The question is the price, not whether it works
   *
   * `npm run spyprobe` over 24 games already answered "does it happen at all",
   * which is the question that has wasted sweeps here before: 1.92 offers a
   * game, **1.21 towns bought**, 537 gold spent. So the rung is on the board
   * and an arm of it measures something.
   *
   * 1.21 towns a game against sides holding three to seven is a lot. The
   * ladder is therefore a **price** ladder and not a switch-and-see:
   *
   * | arm | what a town costs | what it is |
   * |---|---|---|
   * | not for sale | -- | the game up to section 183 |
   * | towns for sale | 80 + 45/size + 40/building + 20/body + 0.15 of theirs | as built |
   * | dearer by half again | 160 + 90/size, the rest unchanged | the first lever 184 names |
   *
   * Arm 3 moves `base` and `perSize` only, deliberately leaving
   * `ofTheirPurse` alone: that term is the anti-runaway argument and changing
   * it in the same step would confuse "too cheap" with "pays the leader".
   *
   * ## The first arm is also a canary
   *
   * `BRIBE.enabled = false` consumes no dice -- `canBuyTown` refuses before
   * any roll and the AI errand is gated on the same flag -- so arm 1 should
   * reproduce **section 183's shipped arm, bit for bit**, on the same seeds.
   * Check that before reading anything else. If it differs, something unpinned
   * has leaked into `control()` since, and every comparison here is void.
   *
   * ## What to read, in columns that exist
   *
   * Section 180 pre-registered a reading against a column the harness did not
   * have and spent 92 minutes finding out. Every quantity below is a column
   * section 183 added or one that was already printed:
   *
   * - **`gold` per side**, which is the point: a sink should leave the three
   *   hoarders with less banked. Tribute moved only the Hive, by a tenth.
   * - **`cities` and `gone`**, read together. A town bought is a town moved
   *   with no fight, so `cities` should move between sides while captures do
   *   not. `gone` is the elimination column and it is the risk below.
   * - **`wins`**, last. A sink that changes nobody's chances is a success
   *   here, not a null: dead gold was the complaint.
   *
   * ## The risks, written down before the arm runs
   *
   * **The rush-buying shape.** If the Kingdom's `wins` rise while its `gold`
   * falls, this is the leader converting a dead hoard into cities and
   * `ofTheirPurse` has failed; that lever comes up rather than the rung coming
   * out.
   *
   * **The Wandering Folk.** 1 win in 54 and 331 banked: the cheapest source of
   * towns and the least able to buy one. Their last town is not for sale, so
   * they cannot be eliminated this way -- but `cities` falling for them with
   * `gone` flat is the signature of being bought down to one, and that wants a
   * floor at two.
   *
   * **The agent's day.** No fixture game bought a town, yet all three diverge:
   * a refused offer still spends the turn. Whatever the cheap rungs stop doing
   * is part of what this arm costs, and `read`/`gossip` are not in the table.
   */
  /**
   * Section 184's floor: **does it change who is for sale, or only how often?**
   *
   * The rule was measured at a floor of **one** -- a side's last town is not
   * for sale, which is only the elimination case. Jeremy's number after that
   * run is **four**: a purse can take from an empire but cannot finish one
   * off. Against measured city counts (Kingdom 7.4, Horde 5.1, Unbound 3.1,
   * Hive 3.0-3.6, Wandering 2.4-3.4) that is close to *only the two large
   * empires are for sale*.
   *
   * ## Why this is worth machine time when the probe already said "cheap"
   *
   * The probe put offers at 1.71 a game against 1.92, and towns bought at 1.13
   * against 1.21 -- but it is **unpaired**: 24 different games, not the same 24
   * twice, because the floor changes behaviour and the games diverge from the
   * first offer it blocks. That difference is inside what the tool can
   * resolve, so it establishes that the rung survives and nothing finer.
   *
   * The question it cannot touch at all is the interesting one. *Whose* towns
   * are for sale? The comfortable story -- that the sellers were already the
   * large empires, being the ones an agent can reach -- is a story. Nothing
   * counted it. Section 138 wanted the same instrument for an unexplained
   * Horde gain, so two sections have now reasoned around it.
   *
   * ## So the columns came first
   *
   * `townsBought` and **`townsLost`** per side, written in `buyTown` and
   * carried on `state.bribes`. `townsLost` is the per-victim figure, and it is
   * also the repair for the one reading the last run could not answer:
   * `captures` counts *every* change of a city's owner, so a bought town is a
   * capture by that definition and "cities move but captures do not" was
   * unanswerable.
   *
   * ## The arms, and arm 1 is a canary again
   *
   * | arm | floor | what it is |
   * |---|---|---|
   * | floor at one | 1 | the rule as measured over 324 games |
   * | floor at four | 4 | as shipped, Jeremy's number |
   *
   * Recording a sale is bookkeeping and rolls no dice, so **arm 1 should
   * reproduce the previous run's `towns for sale` arm bit for bit** on the
   * same seeds. Check that before reading anything else; if it differs, the
   * new columns are not inert and every figure here is void.
   *
   * ## What to read, pre-registered
   *
   * - **`sold` per side** (`townsLost`), first and for its own sake. If the
   *   floor only lowers everyone's figure, it changed how often. If the
   *   Wandering Folk's, the Hive's and the Unbound's go to nearly nothing
   *   while the Kingdom's and the Horde's hold up, it changed **who** -- which
   *   is the design property the floor was added for, measured rather than
   *   argued.
   * - **`bought` per side**, as the other half: who is doing the buying should
   *   barely move, because the floor is a fact about the seller.
   * - **`gold`, `wins`, `cities`, `gone`** after that. The 324-game run found
   *   a real sink with a flat win column; the floor should not disturb either,
   *   and if it does the reason will be in the two columns above.
   *
   * **The risk, written down first:** a floor that is nearly the median city
   * count could take the rung off the board in the games that matter, and the
   * probe cannot see that because it is unpaired. If `bought` collapses toward
   * zero for every side, four is too high and the answer is three.
   */
  /**
   * Section 188: **a Wanderer at 20 instead of 25.**
   *
   * The last candidate standing for the Wandering Folk, and the first one in
   * this arc that arrives with a mechanism rather than a story. Sections 185
   * to 187 closed the rest:
   *
   * - **not the map** (185): a side arriving on turn 38 still finds ~810 legal
   *   founding sites and ~150 within reach of its own units, and the games
   *   they are eliminated in have *more* reachable room than the games they
   *   survive;
   * - **not lateness alone** (185): the Hive arrives as late and is eliminated
   *   3 times and once in eighteen;
   * - **not the arrival package** (179c, agreed from three directions);
   * - **not protection** (186): losses are 1.7 in eliminated games against 1.0
   *   in survived ones, far too small when the other column is zero;
   * - **not the chooser's priorities** (187): expansion's *share* of decisions
   *   moves in opposite directions on the two seed sets.
   *
   * What 186 found instead is that **in the games they are eliminated, the
   * median side builds no settlers at all** in its first forty turns -- not
   * fewer, none -- and what 187 adds is the scale: those games hold about one
   * settler's worth of production turns, at a steady eight to eleven turns per
   * settler. They land just short of the first one.
   *
   * At a threshold, a fifth off the price is not "one settler in five". It is
   * whether the first one finishes before the side is overrun. Section 186
   * dismissed this price on the "one in five" reading and **section 187
   * withdrew the dismissal**; this arm is what that withdrawal is worth.
   *
   * ## The arms
   *
   * | arm | a Wanderer costs |
   * |---|---|
   * | as shipped | 25 |
   * | a Wanderer at 20 | 20, like every other faction's settler |
   *
   * Arm 1 is also the canary: it should reproduce section 184's `floor at
   * four` arm bit for bit, since `applySettlerCosts` writes the figures the
   * creature table already holds and rolls no dice. Check that first.
   *
   * ## What to read, pre-registered
   *
   * **`gone` for the Wandering Folk first, and on its own merits.** The claim
   * is not that they get stronger. It is that fewer of their games end before
   * they have a second town. They are `gone` in 30 and 33 of 54 at the shipped
   * price, which is the number this is aimed at.
   *
   * **`cities` second**, which should rise with it, and **`wins` third**,
   * which may not move at all: a side that stops being eliminated six games in
   * ten has been fixed even if it still wins rarely, and 3 wins in 108 was
   * never the thing worth fixing on its own.
   *
   * **The risk, written down first.** A cheaper settler is cheaper for the
   * *survived* games too, where they already finish as the largest empire on
   * the board (7.7 and 6.9 cities). If `cities` rises and `gone` does not
   * move, this made a strong side stronger and did nothing for the problem --
   * and the answer then is not a smaller price but a different lever, because
   * the threshold reading will have been wrong.
   */
  /**
   * Section 192: **the clearance check that cannot see a Hive town.**
   *
   * `arrivalSpot` wants ground `HIVEKIN.clearOf` (10) tiles from everybody and
   * falls back to 7 and then 4. The distance comes from `awayFromEveryone`,
   * which has skipped `hivekin` since section 125 -- when this code placed the
   * Hive and nobody else, and the line meant *do not measure my distance from
   * myself*. Section 160 made every latecomer arrive through the same
   * function and the skip came with it.
   *
   * Section 191 measured what that is worth. The Wandering Folk land a median
   * of **one tile** from a rival town while the check believes it has fourteen
   * -- the two readings disagree in two arrivals of three -- and the Hive's own
   * two figures match exactly, as they must, because the faction being skipped
   * is the only one the check is honest about.
   *
   * This is the first candidate in nine sections that is **outside the town**,
   * which is where sections 186 to 190 said to look: each of them opened the
   * town and found the thing it looked for flat between the games a latecomer
   * survives and the games it dies.
   *
   * ## The arms
   *
   * | arm | the clearance check |
   * |---|---|
   * | as shipped | skips Hive towns |
   * | counting the Hive | counts everybody |
   *
   * Arm 1 is the canary: it should reproduce section 188's `as shipped` arm bit
   * for bit, since the lever is read in one place and defaults to the old
   * behaviour. Check it before reading anything else.
   *
   * ## What to read, pre-registered
   *
   * **`gone` for the Wandering Folk first**, as in 188, and for the Unbound
   * beside it -- they are the two sides placed by a rule that is blind to a
   * neighbour, and 191 measured the mismatch for both. 30 and 33 of 54 is the
   * figure this is aimed at.
   *
   * **`cities` second**, and **`wins` third**, which may not move at all.
   *
   * ## The risks, and there are two
   *
   * **It moves everybody, not only the weak.** Counting more towns makes every
   * latecomer land further out, the Hive included -- the Hive's own arrivals
   * are unaffected, but the Unbound and the Wandering Folk now also keep away
   * from each other's seats, and a side pushed to the edge of the map may do
   * worse rather than better. `gone` for *all three* latecomers is the honest
   * read, not only the two this was aimed at.
   *
   * **And it may simply run out of map.** The fallback tiers exist because a
   * late arrival often cannot find ten clear tiles; adding towns to the count
   * means more arrivals drop to the third tier or past it, which is the thing
   * the fix was supposed to avoid. 191's tier table is the place that shows it.
   */
  /**
   * Section 194: **a hoard, and no way to spend it.**
   *
   * Section 154's item 1 -- the AI banks hundreds of gold into nothing -- has
   * outlived two sinks. Section 193 measured why, and it is not a missing
   * sink: both sinks need an agent abroad, every cheap agent arrives on one
   * advance (`someone-elses-business`, 60 beakers over `mapmaking`'s 25), and
   * the sides that hoard learn it on turn 140 to 200 or not at all.
   *
   * **Section 193 gave the wrong reason for that and this section was built on
   * it.** 193 said the advance is in no `personality.techPriority` list; it is
   * in **all five**, 16th to 20th of lists 26 to 35 long, and has been since
   * section 136 slice 8. The real cause is position against depth -- a side
   * that learns 13 to 21 advances in a game reaches entry 20 at the end or
   * never -- which fits every figure below and is checkable rather than
   * asserted. The arm is unaffected: it front-runs the advance either way.
   *
   * | side | knew it | turn learned | ever had one abroad |
   * |---|---|---|---|
   * | human | 94 / 100% | 95 / 80 | 94 / 94% |
   * | orc | 94 / 100% | 120 / 131 | 94 / 100% |
   * | wandering | 33 / 61% | 141 / 158 | 17 / 44% |
   * | unbound | 56 / 28% | 197 / 196 | 39 / 17% |
   * | hivekin | 56 / 50% | 182 / 194 | 28 / 44% |
   *
   * `SPY.aiResearches` adds a third situational branch to `chooseResearch`,
   * after section 164's exorcist: a side holding `SPY.aiHoard` (200) gold and
   * no agent studies the next step towards one, and goes back to its list the
   * moment it has it.
   *
   * ## The arms
   *
   * | arm | `chooseResearch` |
   * |---|---|
   * | as shipped | the five priority lists, then cheapest-first |
   * | a hoard buys an agent | that, plus the situational branch |
   *
   * Arm 1 is the canary, and against a different run than usual: it must
   * reproduce **section 192's `counting the Hive` arm**, because that is the
   * game `main` plays now. Check it before reading anything else.
   *
   * ## What to read, pre-registered
   *
   * **`gold` for the three hoarders first** -- hivekin, unbound, wandering.
   * This is a sink-reach rule, so the thing it has to do is drain a purse that
   * ended on 448 to 468 (§192's columns). If `gold` does not fall for them,
   * the rule did not reach, whatever else moved.
   *
   * **`bought` and `sold` second**, the section 184 columns: the mechanism this
   * is meant to open is buying a town, and the hoarders bought 0.07 to 0.19 a
   * game. More agents should show up there before anywhere else.
   *
   * **`wins` third, and this one is a risk rather than a hope.** See below.
   *
   * ## The risks, and there are three
   *
   * **It arms the winningest side.** The Hive wins 11 and 22 of 54 and every
   * win is its own ending (§161); it is also the clearest hoarder. Handing it
   * a working purse is a buff to the side least in need of one, and if `wins`
   * moves for the Hive and `gold` does not fall, this bought a stronger leader
   * and no sink at all. That is the shape that retired rush-buying in §154 and
   * it applies here in full.
   *
   * **An advance costs something.** 85 beakers spent on agents is 85 not spent
   * on the tree, for a side that knows 13 to 21 advances in a whole game. The
   * honest cost column is `techs`, and a side that ends with fewer advances and
   * the same gold has been made worse by this.
   *
   * **The Wandering Folk's figures move for a different reason.** Section 192
   * merged five days of their arc, and their surviving games end on 1045 gold.
   * Their `gold` is the noisiest column in the table and the one most likely to
   * move for reasons that have nothing to do with this branch, so the Hive is
   * the side to read first -- it is the one §193 could measure without the
   * survival confound.
   */
  /**
   * Section 198: **an agent will not choose a town it cannot walk to.**
   *
   * Sections 196 and 197 built the census that made this findable. The one
   * agent a side sends abroad does one rung a turn, and **four turns in five
   * go into travelling**: walked 48%/61%, failed to arrive 34%/19% on the two
   * seed sets. Of the failures to arrive, 98% on both sets are a town on
   * another landmass, and 93-95% of them re-chose the town they had failed to
   * reach the turn before.
   *
   * The cause is `worth()` in `actSpy`: staleness minus straight-line
   * distance, asking nothing about reachability. An unread town across water
   * is stale for ever, and **once the neighbourhood has been read** it takes
   * the sort and keeps it -- a fresh file nearby scores -9 against the
   * island's -6. (That qualifier is 198's, found by a test that passed when it
   * should have failed; 197 had written "wins every turn forever", which is
   * wrong at the start of a game and right from the middle of one.)
   *
   * `SPY.reachableWants` requires a candidate town to have one ring tile that
   * is dry land **on the agent's own landmass** -- `landmasses()` is a cached
   * flood-fill, so an array lookup per candidate. Static terrain only: a ring
   * crowded with garrison is not filtered, because the chooser may not read
   * units the player has not seen, which is the rule `costFnFor`'s comment
   * states. That leaves 2% of routing failures and the unit half of
   * ring-full to be discovered by walking there, as now.
   *
   * ## Measured, and it bought nothing
   *
   * The pre-registered first read was `turnStuck` through `npm run agents`,
   * and it came back exactly as specified: off-land routing failures **1,599
   * to 0** on tuned and **559 to 0** on held-out, with ring-full and
   * blocked-on-our-own-ground unmoved. So the water part of ring-full was
   * approximately nothing -- every full ring in this game is full of *units*.
   *
   * And the freed turns went nowhere. **1,499 of the 1,599 became
   * `turnNoTarget`**, a bare `return` that spends the turn standing still;
   * about 43 became walks; reads fell by 7; neither gold rung moved. The
   * columns this was pre-registered on are all downstream of reads and
   * purchases, so the sweep was cancelled rather than run: 216 games would
   * only have put an interval around zero.
   *
   * The filter is a **detector, not a fix**. What it detected is larger than
   * what it was after: `turnNoTarget` read zero on both sets before it
   * existed, because the agent could not tell a town it had not reached yet
   * from one it never would, and reads **28% of a tuned agent-abroad's career**
   * with it on. A quarter of those turns have no reachable foreign town in the
   * world, and no filter on the choice can fix an empty choice.
   */
  /**
   * Section 199: **nothing reachable, so watch our own ground.**
   *
   * 198's finding is this section's premise: a quarter of the tuned set's
   * agent-turns (28%, and 9% held-out) are spent with nothing abroad the agent
   * can walk to. `SPY.comesHome` gives those turns to `watchOurOwnGround` --
   * the same call the seniority branch above already makes for every agent
   * that is not the one going abroad.
   *
   * **Nothing new happens in the game.** The agent wears its own colours and
   * sweeps our fields for somebody else's agent, on turns it was standing
   * still. That is why this is one line and not a naval rewrite, which is the
   * other way to spend those turns and is written up in the queue as such.
   *
   * ## Three arms, because attribution would otherwise be ambiguous
   *
   * `comesHome` cannot fire without `reachableWants`: without the filter,
   * `turnNoTarget` is zero on both seed sets. So arm 3 has to turn both on,
   * and arm 2 exists to say which of the two did whatever arm 3 does. 198 is
   * inert across 36 games of *probe turns*, which is not the same claim as
   * inert across 108 games of wins, and this is the cheap place to find out.
   *
   * ## What to read, pre-registered
   *
   * **`noTargetWatched` against `turnNoTarget` first, through `npm run
   * agents`.** It should be close to all of them -- the branch is
   * unconditional once the list is empty -- and if it is not, something below
   * `watchOurOwnGround` is refusing the turn and no column here means
   * anything.
   *
   * Then, on the sweep: **arm 3 against arm 2, not against arm 1**, which is
   * the comparison that isolates this section. `wins` for the Kingdom, which
   * fields the most agents; `fights`, because counter-espionage at home is the
   * one thing those turns now do and catching an agent is a fight; and
   * `techs`, since nothing here is supposed to change what anybody researches
   * and a move there is a sign the arm is doing something unintended.
   *
   * ## The risk, written down first
   *
   * **It is counter-espionage, so it defends the side that is already ahead.**
   * The Kingdom wins 29 of 108 and fields the most agents, so it both sends
   * the most abroad and has the most standing idle to bring home. If `wins`
   * moves, that is the likely direction. A second, smaller one: the agent is
   * no longer parked next to a coast staring at an island, so it is somewhere
   * else when a town *does* become reachable -- the walk back out is a cost
   * this does not pay for and `reads` is where it would show.
   */
  const research = (label: string, apply: () => void): Arm => ({
    label,
    apply: () => {
      control();
      apply();
    },
  });

  // Section 199's three arms were cancelled before they ran. `noTargetWatched`
  // was 1,480 of 1,480 idle turns on tuned and 482 of 482 on held-out, 1,479
  // of them actually sweeping -- and the sweeps caught **nobody**, 0 on both
  // sets across 1,961 of them. That verdict stands and both levers stay
  // pinned false in `control()`.
  //
  // **The arithmetic that used to be written here was wrong, and section 201
  // found out why.** It read "17,543 sweeps for 8 finds, 0.046% each" off
  // `tools/out/spyprobe.txt` and concluded the expected yield of 199's extra
  // sweeps was 0.89 catches with P(zero) = 41% -- a rate that made the zero
  // unremarkable. That file had been written at section 184 and twelve commits
  // had touched `spying.ts`, `ai.ts`, `unseen.ts` and `disguise.ts` since. The
  // current rate is **0.21%**, so the expectation was about **4** and P(zero)
  // about **2%**. See [[a-report-on-disk-is-dated]].
  //
  // Which makes the zero a finding rather than a shrug: those 1,961 sweeps
  // were materially worse than an average sweep, and the reason is in what
  // chose them. They happen on ground the agent fell back to *because it could
  // reach no foreign town*, which is the last place a foreign agent is
  // standing. An idle sweep at home is not a cheap version of a sweep abroad.
  //
  // ## Section 203: the odds in `searchFrom`, taken to the ceiling
  //
  // Section 201 put counters on every gate in the sweep and found the lever
  // 199 blamed is not the one that refuses. Over 24 games, of 4,041 candidates
  // in range: **89.6% were in plain colours** (nothing to see through, so no
  // roll is owed), 6.7% were already seen through, and the roll was **reached
  // 137 times, 5.71 a game**. 57 of those were won. So the odds are a live
  // lever and not a dead one -- at the caps, 5.71 rolls a game is about 4.9
  // finds instead of 2.4 -- and 201 ended on the question it could not answer:
  // **whether doubling detection is worth anything.**
  //
  // ### One rate, two ladders
  //
  // 201 read 57 of 137 as 41.6% "against `SPY.finds` 0.40". That was one
  // number over two prices. A disguised agent is scored by `findOdds` off
  // `SPY.finds` (0.40, cap 0.85); a hidden one by `unseenOdds` off
  // `UNSEEN.finds` (0.20, cap 0.60). The agreement with 0.40 was therefore
  // partly luck, and an arm that moved one base could not be read against a
  // total mixing both. `SPY_TRACE.rollDressed` and `rollHidden` split the
  // denominator, and the run reports them.
  //
  // Both bases are moved here, because both are the same question and neither
  // is reached anywhere else: between them `findOdds` and `unseenOdds` have
  // one call site, the roll in `searchFrom`. The town's own eyes are a
  // different rule on different inputs (`townNotice`, off contentment and the
  // garrison) and this arm does not touch it.
  //
  // ### Why a ceiling and not a dose ladder
  //
  // | arm | `SPY.finds` | `UNSEEN.finds` |
  // |---|---|---|
  // | `as shipped` | 0.40 | 0.20 |
  // | `at the ceiling` | **0.85** | **0.60** |
  //
  // Each base goes to its own cap, so the clamp leaves rank able only to pull
  // a roll *down* from certainty-ish rather than up. **This is a bracket, not
  // a candidate.** Nothing here is shippable: an agent seen through 85% of the
  // time it is looked at is not a design anybody has asked for. It is the
  // largest effect this lever can have, and if the largest effect moves
  // nothing then no setting between does either and the gradient costs nothing
  // to skip. Section 125 spent three arms (860, 710, 610) learning that a
  // ladder of doses below a dead ceiling is three arms of nothing.
  //
  // ### What would count, in columns that exist
  //
  // All eight are printed by the detection table added in this section, which
  // is the section 183 guard: section 180 pre-registered a reading against a
  // column the harness did not have and spent 92 minutes finding out.
  //
  // 1. **`finds` or `when`, and the reach test is the pair of them.** The
  //    12-game smoke says the lever reaches the roll -- held-out, the dressed
  //    win rate goes from 3.33 finds on 7.00 rolls to 2.33 on 2.67 -- and then
  //    says something 201 did not expect: the rolls collapse with it, 13.33 a
  //    game to 5.00, and total finds go *down*, 5.00 to 4.00. A find is per
  //    viewer per unit and permanent, so the stock of findable pairs is
  //    bounded by how many agents are on the board, which the odds do not
  //    touch. Better odds may buy the same finds **sooner** rather than more,
  //    which is why `when` exists. One of the two must move.
  // 2. **`dressed` and `hidden` should *fall*.** An uncovered unit is skipped
  //    by `gateKnown` on every later sweep, so finding agents sooner removes
  //    them from the denominator. If the rolls hold flat, sides are not
  //    sweeping the same agents twice and the feedback does not exist.
  // 3. **`reads` and `wrecked`**: the work the other side's agents still get
  //    done. This is the one the section is actually about. Detection is only
  //    worth something if being seen through *stops* an agent.
  // 4. **`agents` per side.** A find makes `appearsTo` stop lying to the
  //    finder, so the AI's target picking begins scoring that unit as an
  //    enemy -- a mechanism nobody has ever measured. If `reads` falls while
  //    `agents` holds, the finds are costing the victim turns rather than
  //    bodies, and that is a different rule.
  //
  //    The picking is `nearestEnemyTarget` (ai.ts:850), with `threatNear` and
  //    `lieInWait` the other two consumers of the seam. Named `pickTarget`
  //    here and in section 201 until somebody grepped for it: no such
  //    function. Nothing in these arms touches the AI, so the measurement
  //    stands, but the mechanism behind it was described from memory.
  // 5. **`wins`, last.** A counter-rule that changes nobody's chances is not a
  //    null result here; it is the rung working as a tax.
  //
  // ### The risk, written down first
  //
  // **It is counter-espionage, so it defends whoever already fields the most
  // agents.** The Kingdom wins 29 of 108 and spends more gold on spies than
  // anybody; doubling what a sweep catches gives the leader the best shield as
  // well. If `wins` move, the Kingdom rising is the likely direction and it is
  // a reason to leave the lever where it is rather than a success.
  //
  // **And there is no canary arm this run.** Sections 180 and 184 could both
  // check arm 1 against the previous run bit for bit, because their first arm
  // was the game the previous run had shipped. Section 195 has shipped a
  // research pair into `control()` since the last sweep, so `as shipped` here
  // is a new baseline and the only honest thing to do is say so.
  // Section 206 shipped `SPY.abroad: 2`, so `as shipped` **is** the old
  // `two abroad` arm and naming both would have been two arms running one
  // game -- the thing section 158's identity guard exists to catch, written
  // in by hand. The ladder keeps its shape by naming the old default as the
  // arm that now has to be asked for.
  // ## Section 210: far and seldom
  //
  // 209's census put about ten turns of walking behind every town read, and
  // 210 moved the two levers that price that walk over four probe arms and
  // both seed sets. Three of the four results were nothing. The exception:
  // **`travelWeight` 0.75 with `remembers` 24 covered 8% and 10% more towns**,
  // on both seed sets, at the lowest re-read rate in the ladder (1.16 on both)
  // and with reports flat. The same intelligence spread over a tenth more of
  // the map, and the opposite direction from the one the census implied.
  //
  // It is the only coverage movement in 144 games that both sets support, and
  // **no probe arm touches the result of a game**, which is what this asks.
  //
  // ### What the pair does, so a null can be read
  //
  // Lower `travelWeight` makes distance matter less in `worth()`, so a far
  // stale town can beat a near one. Higher `remembers` raises the bar a town
  // must be stale by to be an errand at all -- and, through `lastReading` at
  // `ai.ts:893`, **leaves the army believing a file for twice as long**. That
  // second job is why this arm is not a pure espionage change and why the
  // probe could not price it: an older file acted on is a target chosen off
  // intelligence that may have gone wrong since.
  //
  // So the arm can lose in a way the probe cannot see, and the honest reading
  // of a loss is "one of these two, and this run cannot say which".
  //
  // ### Pre-registered
  //
  // 1. **`cover`** -- the canary. 210's probe says +8-10% distinct towns. If
  //    this arm does not show it, the sweep did not reach the mechanism and
  //    nothing below is worth reading. Section 204 had to go back for exactly
  //    this, which is why the column shipped before the run.
  // 2. **wins**, per faction, both seed sets agreeing. The Kingdom and the
  //    Horde are the sides with agents to spare; the Hive's espionage is thin.
  // 3. `reads` -- expected flat. Rising reads with flat cover is the pair's
  //    other direction and would mean the lever went the wrong way.
  // 4. `captures` and `combats`, since a better-targeted army is the only
  //    route by which knowing more towns could pay at all.
  /**
   * Section 158: the first measurement of a game with a twin in it.
   *
   * **Arms two and three are the comparison; arm one is not.** Five sides and
   * seven sides are different games on different maps with different
   * densities -- the five-side row is here for context and nothing is
   * attributed to it. The controlled question is kinship, and arms two and
   * three differ in that lever alone.
   *
   * Pre-registered, before the run:
   *
   * - **Does a crowded game finish?** `unfinished` and `turns`. Section 154
   *   measured three quarters of games already ending on the limit, and the
   *   400-turn default was a guess at making room. If seven sides are *more*
   *   unfinished than five at 400 turns, the default is too low and the
   *   number to change is that one, not the game.
   * - **Is a twin a contender or a passenger?** `Orcs#2` and `Humans#2` wins
   *   and cities against their originals'. These are two seats of one side
   *   with one roster between them, so a large gap is a seating or arrival
   *   problem rather than a balance one.
   * - **Does kinship reach anything?** `kinKept` against `othKept`. The claim
   *   is that Kingdoms keep treaties with their own kind and Hordes do not.
   *   **The stranger column is what makes this readable**: a lever that moves
   *   both has not done what it says.
   * - **The null that would be honest.** If arms two and three agree on every
   *   column, kinship is 203 again -- a lever that reached nothing -- and it
   *   should be said plainly rather than tuned until it shows something.
   *
   * ## What it measured: six sides, not seven
   *
   * **The arm was mislabelled and the run is still worth reading.** `crowded`
   * is a list of *opponents*, and the player makes one more, so five entries
   * seat six. Only one of them is a twin: the duplicate is the player's own
   * side, the Horde, so `Orcs#2` was seated and `Humans#2` never was. A real
   * seven-sided game needs `'human'` in the list twice as well, and nobody has
   * paid for that run. The labels here now say six, which is what they build.
   *
   * **The turn cap was 300, not 400.** The scaled default shipped in section
   * 158 lives in the new-game screen; the harness builds its games through
   * `createGame` and takes the 300 in `gamestate.ts`. So the first read below
   * holds the cap fixed and asks what a sixth side costs at it -- which is the
   * question the scaled default was answering, but it is not a test *of* the
   * scaled default.
   *
   * 324 games, both seed sets, 83.9 minutes. `sweep-results/
   * 2026-12-22T04-36-19-894Z.txt`.
   *
   * ### A sixth side does not finish: 25% -> 41% unfinished
   *
   * Five sides left 27 of 108 games on the limit; six left 44, and the no-kin
   * arm 43. Both seed sets move the same way and by about the same amount
   * (15 -> 22 tuned, 12 -> 22 held-out), and mean `turns` barely moves (252/250
   * -> 249/243) because the cap is what both arms are pressed against. At a
   * fixed 300 turns, **two games in five with six sides have no winner.** That
   * is the evidence for scaling the default, after the fact; what it does not
   * say is whether 400 is enough, because no arm here ran at 400.
   *
   * ### The twin is a contender, and the stronger Horde
   *
   * Pooled over both six-side arms and both sets, `Orcs#2` won 27 of 216 and
   * `Orcs` 12. The win counts only separate on the tuned set (8 vs 3; held-out
   * is 5 vs 4, which is nothing), **but every supporting column separates on
   * both**: cities 6.09/4.96 against 4.22/4.61, techs 29.7/28.4 against
   * 26.1/26.3, units 24.3/26.1 against 19.9/19.9, banked gold 274/195 against
   * 105/154, `joined` 75%/65% against 55%/57%. So the twin is not a passenger,
   * and the gap runs the other way from the worry -- seat 0 is the weaker one.
   *
   * **It is not a handicap artifact.** `playGame` sets
   * `state.players[0].controller = 'ai'`, and `control()` pins difficulty to
   * `normal`, where `handicapFor` returns `undefined` for every seat. Whatever
   * favours seat 1 over seat 0 is start slot or arrival order, which this run
   * cannot separate, and both Hordes are below the 5.3 wins a seat would take
   * by lot anyway. The one that is clearly above it is the Hive, at 13 and 15.
   *
   * ### Kinship is a null, and a very clean one
   *
   * `kinMet` says the two Hordes met in **100 of 108 games**, so this is not
   * section 204 -- the lever reached. With kinship on they signed 34 treaties
   * with each other and broke 26; with it off, 35 and 25. `kinKept` reads
   * 28%/19% against 28%/29%, on a denominator of roughly a third of a treaty
   * per game, which is to say on nothing at all.
   *
   * The sharpest version: arms two and three share all 108 maps, and **80 of
   * the 108 games are byte-identical across every column with the switch
   * flipped**. The 28 that diverge shuffle wins inside noise (the Hive takes 7
   * either way). A term of 0.45 to 0.5 on `wantPeace`, souring to about -0.85
   * by turn 400, moves one treaty in a hundred and eight games.
   *
   * This is the honest null that was written down first, so it is recorded
   * rather than tuned. `DIPLOMACY_AI.kinship` stays `true` and pinned in
   * `control()`: it costs nothing, it is the rule the Orcpedia describes, and
   * the next person to care about it should raise the term or find out what in
   * `wantPeace` is drowning it -- not re-run this.
   *
   * ### Not pre-registered: a second Horde ruins the Kingdom
   *
   * The largest number in the run is one nobody asked for. The Kingdom went
   * from 16/12 wins to 4/4, cities 7.74/7.43 to 3.06/5.20, population
   * 58.9/57.1 to 20.2/34.4 -- and **was wiped out in 29 and 17 games of 54,
   * against 4 and 3 before**. Dilution does not explain it: a seat's share of
   * finished games falls from 7.8 to 5.3, and the Hive went *up*, 10/20 to
   * 13/15.
   *
   * It is a finding about a different map with a different roster, so it is a
   * lead and not a result -- the arms are not paired and section 158 did not
   * ask this. It is written here because it is where the next person will look.
   */
  /**
   * ## Section 158, second run: the seven-sided game, with both twins
   *
   * The first run asked for seven and built six. `crowded` lists *opponents*
   * and the player adds one more, and because the duplicate was the player's
   * own side only `Orcs#2` was ever seated. So every kin figure in that run
   * was a Horde figure, and section 158's actual claim -- *"Kingdoms keep
   * treaties with their own kind and Hordes do not"*, which is
   * `kin.human.sours = 0` against `kin.orc.sours = 1.3` -- had nothing to be
   * read against. `'human'` appears twice below, and the player's `'orc'`
   * makes the second Horde, so this seats all seven.
   *
   * ### The comparison is inside each game, not between the arms
   *
   * The first run spent a third of its machine time on a kinship on/off arm
   * and got the cleanest null this project has produced: the two Hordes met
   * in 100 of 108 games, signed 34 treaties with the lever on and 35 with it
   * off, and **80 of the 108 games were byte-identical with the switch
   * flipped**. Running that arm again would buy another interval around zero.
   *
   * With both twins seated there is a better test and it is free. Two kin
   * pairs now exist in every game -- one Horde, one Kingdom -- on the same
   * map, in the same turn, among the same neighbours, differing only in which
   * side they are. That is a paired comparison where the on/off arm was an
   * unpaired one, and it is read off the new `kin by side` table rather than
   * off a third arm. So the kinship arm is **retired**, not forgotten.
   *
   * ### Why two arms and not one
   *
   * The harness caps every game at the 300 in `gamestate.ts`; the new-game
   * screen scales its default to 400 for a crowded game and the sweep has
   * never gone through the screen. At 300, six sides left **two games in five
   * with no winner** and seven would be worse -- so an arm at 300 alone would
   * hand back a table whose every per-side column is short of half its games.
   *
   * `seven, 400 turns` is therefore the game a player is actually handed, and
   * `seven sides` at 300 is the rung that makes the ladder read: five 25%,
   * six 41%, seven ?. One says what the shipped game does; the other says
   * what the seventh side costs with the clock held still.
   *
   * ### Pre-registered
   *
   * 1. **`kept` in `kin by side`, Kingdom against Horde.** The claim, at
   *    last testable. A Kingdom pair should keep treaties a Horde pair tears
   *    up. `met` and `pairs` sit beside it so a zero is readable as reach or
   *    as kinship, which is the distinction section 204 had to go back for.
   *    The first run puts the floor at about a third of a treaty per pair per
   *    game, so expect roughly 35 treaties a side over 108 games -- thin, and
   *    **a ten-point gap in `kept` on one seed set alone is noise.**
   * 2. **`unfinished`, both arms.** Against 27 of 108 at five sides and 44 at
   *    six. If seven at 400 is no better than six at 300, the scaled default
   *    is not the fix and the queue should say so.
   * 3. **Is the Kingdom still ruined?** The unasked finding of the first run
   *    was the Kingdom falling from 16/12 wins to 4/4 and being wiped out in
   *    29 and 17 games of 54 when a second Horde sat down. It now has a twin
   *    of its own. `Humans` and `Humans#2` wins, cities and `gone` against
   *    that 4/4 and that 29/17 say whether the collapse was Horde pressure or
   *    simply being outnumbered.
   * 4. **Both twins against their originals.** The first run found `Orcs#2`
   *    the stronger Horde on every column in both sets. If `Humans#2` beats
   *    `Humans` the same way, it is the seat and not the side, and the next
   *    item is start slots rather than balance.
   *
   * ### Slot 0 is the Wandering Folk on purpose
   *
   * At `normal`, `atStartOf` puts **one** opponent on the map and staggers
   * every other in, and `rosterOrder` holds slot 0 still while it shuffles
   * the queue behind it. So slot 0 is a privileged seat and whoever sits in
   * it is not taking the same lottery as anybody else.
   *
   * Put the player's own side there -- which is what the first draft of this
   * roster did -- and `Orcs#2` starts on the map while `Humans#2` arrives
   * last, so the twin comparison mixes the seat with the arrival and section
   * 160 has already established that the arrival wins. The Wandering Folk
   * take it instead: both twins then face the same shuffled queue, and the
   * one seat that gets a head start is the side that won 0 of 216 games with
   * one. It is a constant across every game in both arms, not a confound
   * between the numbers being compared.
   *
   * ### What this run cannot say
   *
   * The arms are different rosters on different maps and are **not paired**
   * with the first run or with each other on anything but the turn cap. Every
   * cross-roster number here is a lead. The five-side baseline is deliberately
   * absent: `control()` and the game code are unchanged since
   * `2a824bd`, so that arm would replay the 2026-12-22 file bit for bit and
   * cost half an hour to do it.
   *
   * ### Measured: 216 games, 68.1 min at 18.9s a game
   *
   * Full write-up in `DESIGN_QUEUE.md` section 158. The short of it, against
   * the four reads above:
   *
   * 1. **`kept` was the wrong column.** The Horde pair's 0% rests on one or
   *    two treaties in 54 games. `made` against `met` is what separates: the
   *    Kingdom pair signs in 83-96% of the games where it meets, the Horde
   *    pair in 2.6-5%, four cells of four. Non-kin `othKept` is 55-60%; the
   *    Kingdom pair keeps 92-100% of 19-24. The lever reaches and does what
   *    `DIPLOMACY_AI.kin` says it does.
   * 2. **The cap is the fix.** 71 of 108 unfinished at 300, 31 at 400, on the
   *    same maps -- the arms are paired and the 34 games that end before turn
   *    300 replay identically. The longer clock also buys the *kinds* of
   *    ending: dominance 19 -> 24, every alternative victory multiplies.
   * 3. **The Kingdom collapse was slot 0**, which it held at five sides and
   *    lost at six. A twin of its own did not bring it back.
   * 4. **Read 4 cannot be asked this way.** The `#2` label is handed out by
   *    arrival order in both seating paths, so the original is the earlier
   *    seat by construction and had to win. It retires the first run's
   *    headline too: `Orcs#2` was not the stronger Horde, it was in slot 0.
   *
   * Nothing to tune. Two queue items came out of it, both about seats.
   */
  /**
   * ## Section 212: the agent that is not built
   *
   * Section 198's third option, and the only one of its three never built.
   * The arc that chased `turnStuck` closed on four nulls -- 199 and 208 sent
   * the stranded agent home (4,155 sweeps, nobody caught), 209 put it on a
   * boat (78 landings, no more reads), 210 priced the walk itself. Every one
   * of them spent the stranded turn somewhere and measured the spending at
   * zero.
   *
   * **This arm does not spend the turn. It declines to buy it.** A side that
   * cannot walk an agent to any foreign town stops wanting the agent that
   * would have gone there, and the payoff is **hammers** -- which is why the
   * four nulls above do not settle it. They each priced an espionage effect
   * and found none; the hammers are real whether or not the agent's turns
   * were ever worth anything. If the espionage half is worthless on these
   * maps, that is the argument *for* this lever.
   *
   * ### It does not need section 198's filter, which 198 did not foresee
   *
   * 198 said its filter "should ship as part of whichever of the three above
   * is built, or not at all", and both 199 and 209 duly implied it: they are
   * branches inside `actSpy` that cannot fire until `reachableWants` empties
   * the candidate list. This one asks `anyApproachable` from the build
   * planner instead, so `SPY.reachableWants` stays **false** and the chooser
   * ships exactly as it is. That isolates the hammers from any change to
   * where the agents that still exist choose to walk, and it means 212 can
   * ship without 198's behaviour change riding along.
   *
   * ### Reach, read before the machine time
   *
   * Three games of `npm run agents` with `PROBE_STRANDED=0`:
   *
   * | | decisions | share |
   * |---|---|---|
   * | yard decisions the rule was asked at | 7,815 | -- |
   * | no foreign town reachable from our ground | 1,670 | 21% |
   * | **a build held** | **1,106** | 14% |
   *
   * against 527 decisions in the same games where the spy want was `live` --
   * an agent actually ordered. So the lever bites: it changes about two
   * decisions for every one agent the shipped game orders.
   *
   * **The first version of that counter read 1,541** and was wrong, because
   * it counted stranded sides that had not learned the advance and so would
   * have been tagged `blocked` rather than `live`. That is section 211's
   * counter overstating its own reach a second time, caught here before it
   * reached a design document. `strandedHeld` now checks `unlockedUnits`.
   *
   * ### Two arms, because one is not allowed
   *
   * The plan was one arm, pooled against the 2026-12-22 run: with the rule off
   * the whole of 212 is inert, and a 6-seed smoke confirmed a control arm here
   * replayed that run on 113 columns with zero mismatches. `runSweep` refuses
   * it. "A sweep needs at least two arms; one arm is a measurement of
   * nothing" is the section 59 guard and has no escape, unlike `allowOneSet`.
   * So the run was paid for in full, which also bought a control measured on
   * the same commit as the code that moved `canApproach` into `ai/reach.ts`.
   *
   * Since the rule now ships, `control()` pins it at **0** and this ladder's
   * second arm turns it **off**: the direction of the comparison is reversed
   * from the run below, so read its signs backwards against what follows.
   *
   * ### Pre-registered
   *
   * 1. **`agents`, per side.** The reach figure counts yard decisions; this
   *    counts units. If `agents` does not fall, the lever is not saving
   *    anything and nothing downstream can be attributed to it.
   * 2. **`cities`, `units` and `techs` on the sides that fall.** The hammers
   *    have to turn into something. An agent is thirty shields, so a side
   *    that builds one fewer should show it somewhere, and if it shows
   *    nowhere the saving is being banked or wasted.
   * 3. **`wins`, both sets.** The headline, and the one most likely to be a
   *    null -- four of them in a row on this arc. **A five-game swing on one
   *    seed set is noise**; believe it when both sets agree and reads 1 and 2
   *    move with it.
   * 4. **`reads` and `sweeps`.** The cost side. Fewer agents is less
   *    espionage, and 206 measured the home watch at 504 sweeps a find, so a
   *    fall in `sweeps` is the saving working rather than a loss. A fall in
   *    `reads` on a side that is stranded would be odd -- a stranded agent
   *    was not reading anybody -- and would mean the detector is firing on
   *    sides that could reach somebody after all.
   *
   * ### What it measured: 216 games, 2026-12-23, 75.5 min
   *
   * Paired on every map -- 54 of 54 seeds share a map hash on each set. The
   * reads in order, the lever being `strandedWants = 0` against off:
   *
   * 1. **It fires and barely moves units.** `held` +395.3 and +392.2 a game.
   *    Agents per side move 0.02-0.35 on the three sides that fall on both
   *    sets; the Kingdom *rises* on both. **The counter is a ceiling, not an
   *    effect**, which is section 207's lesson in its third form.
   * 2. **The hammers show up nowhere.** All thirty cells of `cities`,
   *    `units` and `techs` on those sides are null, the largest consistent
   *    move being about a unit a game at p>=0.37.
   * 3. **Wins unmoved**, the fifth null of the arc: pooled over 216 games,
   *    Horde 9->8, Kingdom 28->31, Hive 30->26, Wandering 1->4, Unbound
   *    13->13.
   * 4. **The cost side is where it pays.** `sweeps` 580->481 (-17%,
   *    p=0.017) and 573->415 (-28%, p=0.0004) while `finds` held at
   *    1.83->1.91 and 1.83->2.43 and `reads` went nowhere (+1.6 / -1.5, both
   *    p~0.28). Same catches, a quarter less fruitless watching.
   *
   * The saving also passes a dose test the pre-registration did not ask for:
   * splitting each arm's own games by `held`, the lowest third saves nothing
   * (+55, -53 sweeps) and the highest third saves 205 and 170.
   *
   * ### The one column that moved against it, and why it was not believed
   *
   * The Horde's `cities` fell on both sets -- -0.94 (p=0.028) and -1.19
   * (p=0.035) -- which is exactly the shape the two-seed-set rule says to
   * take seriously. Two further checks sank it. There is **no dose-response**
   * (r = -0.06 and +0.18, opposite signs, and the held-out set's *lowest*-dose
   * third shows its *largest* loss), and the mechanism **flips between sets**:
   * tuned keeps eliminations flat (14->15) and shrinks the survivors by 1.1
   * cities, held-out leaves survivors alone (+0.20) and takes eliminations
   * 7->18. Two mechanisms for one headline is what a butterfly looks like when
   * a single changed build decision reshapes 250 turns. Note also that ~50
   * paired tests buy ~2.5 false positives at p<0.05 before anything is caused.
   */
  /**
   * ## Section 220: the archipelago war, piece one
   *
   * Section 118 measured islands twice and wrote the same sentence both
   * times -- two conquests in 108 games, the Portal or the Object decides
   * about 95% of them -- then named three pieces an invasion AI would need.
   * This is the one that needs no new rule: `invasionTarget` took the nearest
   * known enemy town and nothing else, so a carrier carrying three soldiers
   * sailed at whatever was closest, which on an archipelago is routinely the
   * strongest town on the facing coast. `nearestEnemyTarget` has weighed the
   * same question on land since section 136.
   *
   * **Both arms are archipelago.** The continent is not the question and an
   * arm of it would buy nothing but noise; section 114 and section 118 both
   * measured the continent untouched by naval work.
   *
   * **The read is pre-registered**: conquest endings, confirmed only if
   * `captures` or `townsLost` moves with them. A swing in one column at this
   * sample size is chance. The `invasion` table carries the dose --
   * `softer/picks`, the share of voyages the weighting actually redirected --
   * and a result on an arm that moved one pick in forty is a result about
   * something else.
   *
   * `SWEEP_SOFT` overrides the weight: 1 is the land AI's own `HARD_TARGET`,
   * above that is this game caring more about a garrison at sea than on land,
   * which wants its own argument.
   */
  const soft = Number(process.env.SWEEP_SOFT ?? 1);
  if (process.env.SWEEP_SOFT) {
    return [
      research('archipelago', () => {
        NEW_GAME.world = 'archipelago';
      }),
      research(`soft targets ${soft}`, () => {
        NEW_GAME.world = 'archipelago';
        NAVAL.softTarget = soft;
      }),
    ];
  }

  /**
   * ### Section 221: carriers that arrive together
   *
   * The last of section 118's three pieces. The other two are spent: the
   * destination was measured in 220 and was null across 216 games, and the
   * beachhead was measured in 114 and *halved* the towns taken.
   *
   * **The existence read comes first and comes off the control arm.** Both
   * levers are worth nothing if an empire never has two loaded carriers at
   * once, and nothing has ever counted. So read the `fleet` table top-down:
   * `withMate` says whether a fleet is even possible, `split%` says whether
   * the two boats were going to different towns, and `party` -- soldiers per
   * landing -- is the figure 118's whole hypothesis rests on. If `withMate` is
   * near zero, stop: the rest of the row is noise about an event that does
   * not happen, and the honest write-up is that the piece has no reach.
   *
   * **The read is pre-registered**: towns taken (`caps`) on the archipelago,
   * confirmed only if conquest endings or `townsLost` move with it. Terciled
   * against `joined` or `held`, whichever lever the arm turned, never taken
   * whole.
   *
   * `SWEEP_FLEET=share` runs the shared target alone, `=wait` the rendezvous
   * alone, and anything else runs both together -- which is the arm worth
   * paying for only once each has shown it reaches something, because two
   * causes in one arm cannot be told apart afterwards.
   */
  /**
   * ### Section 222: a roomier beach
   *
   * The existence read needs **no arm at all**: `beachPicks`, `chosen` and
   * `best` are counted on every game, so the archipelago control of any
   * archipelago run already answers whether a better beach was on offer. Run
   * these arms only once that gap has shown itself worth reaching for.
   *
   * `SWEEP_BEACH=<n>` sets the floor in free tiles, capped at the soldiers
   * aboard, so 3 is "room for the whole boatload". `SWEEP_WINDOW=<n>` widens
   * how many coast tiles are considered at all -- the other candidate
   * explanation for a cramped landing, and the one that costs a pathfind per
   * extra tile. Set either or both.
   */
  if (process.env.SWEEP_BEACH || process.env.SWEEP_WINDOW) {
    const room = Number(process.env.SWEEP_BEACH ?? 0);
    const window = Number(process.env.SWEEP_WINDOW ?? NAVAL.beachWindow);
    const name = [room > 0 ? `room ${room}` : '', window !== 6 ? `window ${window}` : ''].filter(Boolean).join(', ');
    return [
      research('archipelago', () => {
        NEW_GAME.world = 'archipelago';
      }),
      research(name || 'beach', () => {
        NEW_GAME.world = 'archipelago';
        NAVAL.beachRoom = room;
        NAVAL.beachWindow = window;
      }),
    ];
  }

  /**
   * Section 223: the warships shell the shore.
   *
   * **The arms are the other way round from every earlier run of this pair.**
   * Shelling ships on, so the shipped game is the second arm and the first is
   * the counterfactual that turns it off. Three smokes read as `archipelago`
   * against `shell, aimed`; this reads as `no shelling` against `archipelago`,
   * and every sign is therefore reversed against those write-ups.
   *
   * `SWEEP_SHELL=aim` is gone with the lever it set. A warship that moved to
   * line up on a landing measured dead three times, the last of them for a
   * structural reason -- see `bombard` in `naval.ts`.
   *
   * As with the beach, the existence read comes free off either arm:
   * `chances` in the `shell` table counts the shots a warship had, taken or
   * not, so the arm with shelling off still says whether one is ever within
   * two tiles of anything worth hitting.
   */
  /**
   * Section 224: a carrier that holds at the beach while its escort shells.
   *
   * `SWEEP_HOLD=2` holds for two turns; the number is the lever.
   *
   * There was a `2a` form that also let a warship **move** to a firing
   * position for a held landing -- section 223's aim branch, back for the one
   * case its post-mortem did not cover. It failed a second time: `aimed` 1.7
   * and 1.0 a game, `hit` 0.0 and 0.3. A stationary target removes the
   * structural objection and the branch is still squeezed, because a warship
   * inside escort range usually already has a shot and the branch above it
   * returns first. Gone with its lever.
   *
   * The existence read comes free off the control: `chances` in the `hold`
   * table counts landings that arrived at a defended town with a warship of
   * ours in range and shot in it, whether or not anybody waited. If that is
   * near zero the warship is never near its own boat and no length of wait can
   * change it.
   */
  /**
   * Section 225: re-deriving the dominance share.
   *
   * `DOMINANCE.share` is 0.75 because conquest was measured ending thirty-five
   * games of fifty-four on its own, so dominance only had to catch a stall.
   * That was 2026-08-27. The Portal and the Object shipped three weeks later,
   * the Hive's ending followed, and conquest now ends 1.2% of decided
   * continent games while dominance ends 20.4%. The number has never been
   * re-derived against the game it is now in.
   *
   * The same three arms its own comment names -- three fifths, three quarters,
   * off -- with the shipped figure as the control, so the ladder is read the
   * way section 23's was. **The reads are all columns the harness already
   * has**, checked before the run rather than after: wins a side from the
   * `pair` block, mean `turns` and the `dom` ending count from the headline,
   * and decisiveness from `unfin`. Nothing new to thread.
   *
   * Three arms, so this is 324 games rather than 216.
   */
  /**
   * Section 229: is the Wandering Folk's ending stopped by the road?
   *
   * They survive now -- section 192 took their eliminations from 63 of 108 to
   * 40 -- they finish with the largest empire on the board in the games they
   * survive, and they win **4 of 108**, the only seat the field can tell from
   * an even share (p = 0.0002). Their `circle` ending fired **0 times in 108**
   * against the Unbound's 10 on identical works.
   *
   * **The control arm is the measurement here and the treatment is the spare
   * seat.** Section 227 put `road` and `works` in every per-side block, so the
   * control diagnoses road-against-price by itself -- but the harness refuses
   * a one-arm run, correctly, so a second arm costs nothing that could have
   * been kept. This is the one worth spending it on: `ENDING_ROAD` is already
   * registered in `LEVERS`, so it needs no plumbing.
   *
   * **The dose is deliberately near-maximal.** `ENDING_ROAD` reaches only
   * advances flagged `ending`, which for this side is `nowhere-left-but-up` at
   * 200 base -- the largest single item on a road whose other five sit at
   * 75-85, and the last learned, so escalation weights it further. A quarter
   * takes roughly 30% off their whole road, which is close to all this lever
   * can do. A small dose that measured nothing would not separate "the road is
   * not the gate" from "the dose was too small", and section 172's null on the
   * Hive was measured on the *Hive* and never shown to generalise.
   *
   * Pre-registered read, control arm first: `road` for `wandering`. High with
   * `works` near zero is **price or clock**, not road, and the treatment arm is
   * then expected to do nothing -- which is a result and not a wasted arm. Low
   * is **road**, and the treatment arm is already in the same run.
   */
  /*
   * Section 230: the ending branch, asked below the list.
   *
   * **The second arm of this section, and the first one's result is why it is
   * shaped like this.** Asked in front of the list, at town floors of 5 and 3,
   * the branch reached -- the Wandering ending went from 0 of 108 to 15 of 216,
   * p = 0.005 -- and rewrote the game around it: points endings 10 to 1, object
   * 16 to 80, portal 3 to 37, the Kingdom up sixteen games at p = 0.017, the
   * Hive down four at p = 0.022, fights down a fifth. That was the secondary
   * pre-registered to kill it. It also failed to pay the Wandering Folk, whose
   * wins moved at p = 0.15. And the two floors were indistinguishable, because
   * the floor is a latch rather than a filter: a side that touches it on any
   * turn it has nothing to study starts up the road and never asks again.
   *
   * So the floor is not the lever and is not swept again. **The position is.**
   * `RESEARCH_TRACE` (36 games) measured how often each side's list runs dry,
   * which is exactly how often this position can reach it: 0-1% of decisions
   * for the Hive and the Unbound, 2% for the Horde, 4-5% for the Kingdom, and
   * **7-12% for a surviving Wandering Folk** -- 1.8 to 3.0 decisions a game,
   * against **0 on both sets** in the games they are eliminated.
   *
   * Two arms, not three, because there is no dose to ladder: the position is
   * on or off. The floor stays at 3 and is not varied, since the fallback share
   * is already zero for a dying side -- the position subsumes the gate, and
   * varying a lever the mechanism has made redundant is section 207's mistake.
   *
   * Pre-registered reads, in order: the Wandering Folk's `road` and `works`
   * up, `cir` above 0, and -- this is the one that matters -- **no movement in
   * `obj`, `por`, `poi` or in the Kingdom's and the Horde's wins.** The first
   * arm moved all of those and that is what refused it. This arm has a
   * mechanism for leaving them alone, and if they move anyway the mechanism is
   * not what I think it is.
   *
   * The honest expectation: a *partial* fix. Two stops on the Wandering road
   * are unlisted and this offers 1.8 to 3.0 chances a game from a 25%
   * baseline, so their road should rise materially and nowhere near the Hive's
   * 99%. A `road` that goes to 100% would mean the position is not doing what
   * the trace says it does.
   */
  if (process.env.SWEEP_FOCUS) {
    return [
      research('as shipped', () => {}),
      research('after list', () => {
        ENDING_FOCUS.enabled = true;
        ENDING_FOCUS.afterList = true;
      }),
    ];
  }

  /*
   * Section 231: the Wandering Folk's own ending road, on their own list.
   *
   * **The cheap answer, after section 230 spent two sweeps establishing that
   * the list is the gate and then failing twice to route around it.** In front
   * of the list the branch rewrote the game (324 games: object endings 16 to
   * 80, the Kingdom's wins tripled, turns 251 to 224) and was refused on its
   * own pre-registered secondary. Behind the list it was inert (216 games:
   * `cir` 0 in all four cells, road 16 to 23 of 64 survivors at p = 0.249,
   * every other side flat to the integer). Position was the whole effect.
   *
   * So this arm does the thing the diagnosis pointed at: `caravan-building` and
   * `nowhere-left-but-up` go into `PERSONALITIES.wandering.techPriority`, each
   * directly behind its own last prerequisite. **The control arm is the lever,
   * not a stashed edit** -- `ENDING_LIST` is in `LEVERS`, and off,
   * `researchOrder` filters both ids back out and reproduces the list exactly
   * as every game before this section played it.
   *
   * The dose is not a number and cannot be laddered: the entries are in the
   * list or they are not. What *is* a dose is where they sit, and they sit as
   * shallow as the road allows -- behind `wall-building` and
   * `signature-champion` respectively -- because the Unbound's `archon-tech`
   * note already paid for the lesson that an entry at the bottom of a list is
   * an entry nobody reaches.
   *
   * **Pre-registered read.** `docs/TECH_TREE.md` regenerated off this change
   * says the ending now sits at **18 of 28** on their effective list, with
   * **nothing** left unlisted on its road and the off-road detours asked for
   * ahead of it down from 19 advances and 2015 beakers to 9 and 665. The
   * reference points in the same table: the Unbound at 20 of 30 reach theirs
   * 52-68% of the time and the Kingdom at 27 of 30 reach 62%. So the primary is
   * `road` for `wandering`, from a baseline of 16 of 64 survivors (25%), and
   * the registered expectation is **a rise into the 50-65% band** -- materially
   * short of the Hive's 98-100% from position 3, which would mean something
   * other than the list moved.
   *
   * Secondary, and the one that decides whether this is worth shipping:
   * **`works` and `cir`**. Section 230's below-the-list arm lifted the advance
   * by seven survivors of 64 and produced **zero** circling caravans, and left
   * open whether that is a clock -- an advance learned near turn 240 against
   * three works costing a thousand shields. This arm learns it on the research
   * curve instead of as a late fallback, which is the only version of the
   * question that can answer it. A road that rises with `works` still at 0.1
   * says the clock, not the list, is what is left.
   *
   * Guard: every other side flat. This is one faction's list and touches no
   * shared advance, so a Kingdom or Hive column that moves means the lever is
   * reaching further than it should and the run is void, not interesting.
   */
  /*
   * Section 232: how deep a side may let its own ending road sink.
   *
   * **The Horde, and the first lever in this arc with a real dose.** Section
   * 231 moved the Wandering Folk from the field's one distinguishable seat (4
   * wins of 108, p = 0.0002) to inside chance at 12, and the seat that stands
   * out now is the Horde: **8 of 108 against a field mean of 21, p = 0.016**,
   * read off that section's treatment arm rather than measured fresh.
   *
   * Their problem is not section 231's. Every stop on their road is listed,
   * `somebody-knocked` was already placed deliberately behind its own line's
   * prerequisite by section 110, and the road is the cheapest in the game bar
   * the Hive's -- 480 marked up against the Kingdom's 1199. It sits at 30 of
   * 35 because the *tail* is interleaved: twelve advances and 1065 beakers
   * between road stops three and four, four more and 482 before the fifth.
   *
   * **The ladder, off `tests/endingHoist.test.ts`'s printed table**, which is
   * where the two rungs come from rather than from a guess:
   *
   * | side | off | at 20 | at 14 |
   * |---|---|---|---|
   * | **Horde** | 30/35 | **23/35** | **17/35** |
   * | Kingdom | 27/30 | 24/30 | 19/30 |
   * | Hive | 3/32 | 3/32 | 3/32 |
   * | Wandering | 18/28 | 18/28 | 17/28 |
   * | Unbound | 20/30 | 20/30 | 17/30 |
   *
   * At 20 only two sides move, so three are a guard in their own right; at 14
   * every side but the Hive does. That is a dose *and* a cleanliness gradient,
   * which is more than section 229 asked for when it said a lever wants a
   * dose-response rather than one arm.
   *
   * **Pre-registered read.** Primary: `road` and `works` for `orc`, baseline
   * 46%/34% and 0.8/0.4, expected to rise at 20 and rise further at 14 -- a
   * step that is flat between the rungs says the hoist is not the mechanism.
   * Then `por`, the Horde's ending, at 2 and 1 per 108.
   *
   * **The risk to name before the run, not after.** The Kingdom moves at both
   * rungs and the Kingdom is already the strongest seat at 32 wins of 108. A
   * lever meant for the weakest side could widen the gap it was aimed at
   * closing, and if Kingdom wins rise while the Horde's do not, this is
   * refused however good the Horde's `road` column looks. The three sides
   * that do not move at 20 are the check on whether anything is leaking.
   *
   * **Measured, and rung 20 ships.** The Horde's `road` went 31/75 survivors
   * off to 51/80 at 20 (p = 0.0063) to 60/72 at 14 (p = 2.1e-07), `por` 4 to
   * 16 to 21 per 108, wins 8 to 17 to 22, every column rising on both seed
   * sets independently. The refusal did not fire -- Kingdom wins 32, 29, 32.
   * Rung 14 measured better and was not taken: it moves stops on four sides
   * instead of two, costs the Horde about a quarter of its army, and carries
   * the run's one directional cost (Wandering 12 -> 6 wins, `cir` 11 -> 5,
   * p = 0.22) on the side section 231 had just lifted.
   *
   * **The labels now read the other way round.** `no deeper than 20` is the
   * shipped game and `off` is the control, so a later reader of this arm is
   * measuring *against* the default rather than towards it; the arm is kept
   * because rung 14 is the next step up if the Horde ever needs more.
   */
  if (process.env.SWEEP_HOIST) {
    return [
      research('off', () => {
        ENDING_HOIST.at = null;
      }),
      research('no deeper than 20', () => {
        ENDING_HOIST.at = 20;
      }),
      research('no deeper than 14', () => {
        ENDING_HOIST.at = 14;
      }),
    ];
  }

  if (process.env.SWEEP_LIST) {
    return [
      // Not 'as shipped': this section's change is already the default, so
      // the control is the list as it stood *before* it, and the labels say so
      // rather than leaving a reader of the report to guess which way round the
      // lever is. Both fit the 18-wide arm column.
      research('list omits it', () => {
        ENDING_LIST.enabled = false;
      }),
      research('list names it', () => {
        ENDING_LIST.enabled = true;
      }),
    ];
  }

  if (process.env.SWEEP_WROAD) {
    const road = Number(process.env.SWEEP_WROAD) || 0.25;
    return [
      research('as shipped', () => {}),
      // Short enough for the 18-wide arm column: the smoke printed
      // `wandering road x0.25tuned` with no gap where the set should start.
      research(`road x${road}`, () => {
        ENDING_ROAD.wandering = road;
      }),
    ];
  }

  if (process.env.SWEEP_DOM) {
    return [
      research('as shipped', () => {}),
      research('share 0.6', () => {
        DOMINANCE.share = 0.6;
      }),
      research('dominance off', () => {
        DOMINANCE.enabled = false;
      }),
    ];
  }

  if (process.env.SWEEP_HOLD) {
    const turns = Number(process.env.SWEEP_HOLD) || 2;
    return [
      research('archipelago', () => {
        NEW_GAME.world = 'archipelago';
      }),
      research(`hold ${turns}`, () => {
        NEW_GAME.world = 'archipelago';
        NAVAL.escortHold = turns;
      }),
    ];
  }

  if (process.env.SWEEP_SHELL) {
    return [
      research('no shelling', () => {
        NEW_GAME.world = 'archipelago';
        NAVAL.bombard = 0;
      }),
      research('archipelago', () => {
        NEW_GAME.world = 'archipelago';
      }),
    ];
  }

  if (process.env.SWEEP_FLEET) {
    const which = process.env.SWEEP_FLEET;
    const wait = Number(process.env.SWEEP_WAIT ?? 4);
    const name = which === 'share' ? 'one target' : which === 'wait' ? `rendezvous ${wait}` : `fleet ${wait}`;
    return [
      research('archipelago', () => {
        NEW_GAME.world = 'archipelago';
      }),
      research(name, () => {
        NEW_GAME.world = 'archipelago';
        if (which !== 'wait') NAVAL.sharedTarget = true;
        if (which !== 'share') NAVAL.rendezvous = wait;
      }),
    ];
  }

  /**
   * ### Slice 2, and the arms are the other way round
   *
   * The hostility gate **ships on**: it is a defect rather than a tuning
   * question, since the land AI has refused a town at peace since section
   * 116 and the sea was carrying soldiers to one in two picks in five. So
   * `control()` has it on, the control arm is the fixed game, and the second
   * arm puts the old behaviour back to price it.
   *
   * Read `peace%` as the canary: it must be **0.0% on the control arm and
   * non-zero on `friends are targets`**, or the gate is not reaching the
   * thing slice 1 counted.
   */
  return [
    research('archipelago', () => {
      NEW_GAME.world = 'archipelago';
    }),
    research('friends are targets', () => {
      NEW_GAME.world = 'archipelago';
      NAVAL.onlyAtWar = false;
    }),
  ];
};

const ARMS: Arm[] = buildArms();

/**
 * Eighteen seeds a base is the full run. Set SWEEP_PER_BASE=1 to check the
 * plumbing of a new set of arms in a minute rather than finding out half an
 * hour in that one of them throws.
 */
const PER_BASE = Number(process.env.SWEEP_PER_BASE ?? 18);

/** Where each run is kept, so one sweep can be read against another. */
const OUT = 'sweep-results';

const SETS = [
  seedSet('tuned', [1, 1_000_003, 2_000_011], PER_BASE),
  seedSet('held-out', [7_654_321, 8_000_011, 9_000_017], PER_BASE),
];

describe('sweep', () => {
  it(
    'measures the arms in tools/sweep.run.test.ts',
    () => {
      const lines: string[] = [];
      // What the whole run costs, said by the harness rather than worked out
      // by hand -- and said even on a smoke, where `runSweep` can only print
      // the cost of the twelve games it is about to play. See
      // [[measurement-time-estimates]]: the number quoted to Jeremy has to be
      // one the tool printed.
      if (PER_BASE < 18) {
        const full = ARMS.length * SETS.length * 3 * 18;
        console.log(`Full run would be: ${estimate(full)}.`);
      }
      const results = runSweep({
        arms: ARMS,
        sets: SETS,
        say: (line) => {
          lines.push(line);
          console.log(line);
        },
      });
      const table = report(results);
      console.log('\n' + table + '\n');

      // Kept as well as printed, because the comparison that matters is usually
      // against the sweep you ran last week and no longer have on screen.
      if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
      const file = join(OUT, `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`);
      writeFileSync(
        file,
        [
          `arms: ${ARMS.map((a) => a.label).join(' vs ')}`,
          `seeds per base: ${PER_BASE}`,
          '',
          ...lines,
          '',
          table,
          '',
          'seed by seed:',
          // **No hand-written header.** `rawRows` emits its own, built from
          // the same list it builds the rows from, so the two cannot drift.
          // The one that used to live here had drifted: it said `orcL/humL`
          // for a column pair that is the deepest counting-group reached, and
          // section 138 wrote a prediction against "Kingdom units" on the
          // strength of it. There was no units column at all.
          rawRows(results),
          '',
        ].join('\n'),
        'utf8',
      );
      console.log(`Written to ${file}`);
    },
    // Generous, and scaled: an explicit timeout overrides the config entirely,
    // so a fixed one silently caps how many seeds can ever be run.
    //
    // Twenty-five seconds a game, up from fifteen. Section 125's fight-bar
    // sweep took 15.7s a game over 216 games -- 56.6 minutes against a budget
    // of exactly 54 -- so it printed its whole table and *then* failed on the
    // timeout. A third seat makes games longer, and a measurement that has to
    // be read out of a failed test is one somebody will eventually throw away.
    //
    // **The floor was raised to twenty minutes in section 179b, because a
    // smoke run failed on it.** `SWEEP_PER_BASE=1` is 18 games, which scales
    // to 450s and so used to take the 600s floor -- and the three-arm floor
    // smoke took **705s, 39.2s a game** against the 18.0s the same code
    // averaged over 324. A short run pays all of the warm-up and none of the
    // amortisation, so the floor cannot be a per-game figure at all. It
    // printed its whole table and then failed, which is the one outcome this
    // comment already existed to prevent, and a failed smoke is worse than a
    // slow one: the next person reads it as a broken arm.
    Math.max(1_200_000, ARMS.length * SETS.length * PER_BASE * 3 * 25_000),
  );
});
