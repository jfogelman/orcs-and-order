# Design Queue

Agreed but not yet built, with enough mechanical detail to implement without
re-deciding anything. Nothing here is in the game yet.

---

## 1. Special unit capabilities

The big one. Turns units from "numbers that collide" into things with behaviour, and
gives health a reason to exist between fights.

### Ordering — build it in this sequence

Each step is shippable on its own, and the later ones depend on machinery the earlier
ones introduce.

| # | Feature | Needs |
|---|---|---|
| 1 | Regeneration | nothing new |
| 2 | Troll regeneration | (1) |
| 3 | Sapper death blast | a hook in `destroyUnit` |
| 4 | Ranged attack | ~~target-select mode~~ — **done** |
| 5 | Axethrower disarm | ~~(4), plus a new `Unit` field~~ — **done**, `SAVE_VERSION` now 2 |
| 6 | Death Knight execution | nothing new |
| 7 | Dragon line attack | ~~(4)~~ — **done** (needed no target select in the end) |
| 8 | Paladin heal | ~~(4), plus friendly targeting~~ — **done** |

~~**Steps 4–8 all hang off one piece of UI that does not exist yet:**~~ **Built.**
`src/sim/abilities.ts` holds the rules and `arm`/`disarm`/`clickWhileArmed` in
`main.ts` hold the mode. Ranged (4) and heal (8) are in and playable; 5 and 7 are now
small, as predicted.

What the mode does, for whatever plugs in next: `abilitiesOf` says what a unit could
ever do, `abilityReady` says why it cannot right now, `abilityTargets` returns the
legal targets **filtered by what the acting player can see**, and `useAbility`
re-checks all of it before changing anything. Adding an ability means a new entry in
`ABILITIES`, a branch in `abilityTargets`, and a resolver — no UI work.

### 1.1 Regeneration — all units

Replaces the current heal rules in `sim/turn.ts`, which only heal in cities or when
fortified.

| Situation | Recovered per turn |
|---|---|
| Moved or attacked this turn | 5% of max |
| Sentry | 8% |
| Fortified | 15% |
| In a friendly city | 33% |
| In a friendly city with Barracks | 100% |

Always at least 1 HP, never above max. Take the best applicable rate rather than
stacking them.

**Why this matters more than it looks:** a damaged unit currently has no way back
except a long walk home, so a scratched Ten Orcs is permanently devalued. Regeneration
makes withdrawing a real tactic and gives fortify a use beyond the defence bonus.

### 1.2 Trolls regenerate faster

Troll regeneration is doubled in every row above. Add `regenMultiplier?: number` to
`CreatureDef`, defaulting to 1; troll gets 2.

Note this is per *unit*, so Three Trolls regenerate 2× as a unit — consistent with
everything else, since the group is one unit.

### 1.3 Sapper — dies loudly

- Drop sapper attack from 3 to **1**. It is not a fighter.
- Keep defence 1 and the glass jaw.
- **When a sapper is destroyed *while defending*, it detonates**: every unit on the
  eight surrounding tiles takes 40% of its own maximum health as damage, friend or
  enemy alike, including the attacker.
- Detonation does not chain — a sapper killed *by* a blast does not itself explode, or
  a line of sappers wipes a continent.
- Sappers killed while attacking do not detonate. The joke is that you cannot aim it.

Implement as a hook in `destroyUnit`, which already exists and is the only place units
leave the board.

### 1.4 Ranged attack — mage, archer, axethrower, ballista

- Attack a unit **exactly 2 tiles away** (Chebyshev), no adjacency needed.
- **Consumes all remaining movement**, and requires at least 1 to start.
- The defender **does not strike back**. This is the whole point of ranged.
- Damage is one combat round's worth rather than a fight to the death: attacker
  strength versus defender strength as now, but resolve a fixed 3 rounds and stop.
- Cannot capture a city — killing the last defender leaves the tile empty for someone
  else to walk into.
- Add `range?: number` to `CreatureDef` (default 1).

### 1.5 Axethrower — one axe

- A ranged throw from an axethrower hits at **1.5× attack**.
- Afterwards the unit is **disarmed**: attack drops to 25% until it recovers.
- Recovery happens by either **entering a friendly city** or **killing an enemy unit**
  (picking the axe back up off the corpse).
- Needs a new `disarmed: boolean` on `Unit` → **bumps `SAVE_VERSION` to 2.**
- Show it plainly in the readout and as a badge on the map sprite; a player who cannot
  see this state will think the unit is bugged.

### 1.6 Death Knight — execution

When attacking, if the defender is below **50% health**, roll a **30% chance** to
destroy it outright instead of fighting.

Restrict "weaker" to *defender's max HP ≤ attacker's max HP*, so a Death Knight cannot
delete Ten Orcs by catching them wounded. Without that guard this is the strongest
ability in the game by a wide margin.

### 1.7 Dragon — breath in a line

- Attacking hits the target **and the tile directly beyond it**, along the same
  direction.
- The second unit takes 60% of the damage the first did.
- Hits friendly units in the second tile too. Positioning matters.
- Already has `flies` and ignores terrain cost, so nothing to change there.

### 1.8 Paladin — field medicine

- Target a **friendly unit within 1 tile**, consuming all movement.
- `paladin` heals to **50%** of maximum, or does nothing if already above it.
- `paladin_x2` heals to **100%**.
- Cannot heal itself.

The first genuinely non-combat action in the game, and the one that most needs the
target-select UI to be friendly-aware.

---

## 2. Sound effects still needed

> **Resolved.** Everything below is wired in `src/audio/audio.ts`: the explosion is
> `xplosion.mp3`, and every interface cue in the second list (discovery, city
> founded and lost, built, growth, blocked, turn) has a sound. The one gap left
> turned out to be who *hears* a blast -- sound is addressed, and blasts were only
> written for whoever set them off, so the side losing units heard nothing. Each
> side caught in one now gets its own line with the cue. The list is kept as the
> record of what was asked for.

Current mapping is in `src/audio/audio.ts`. Twenty effects are wired, all combat.

### Needed by the abilities above

| Cue | Notes |
|---|---|
| **Explosion** | For the sapper. **There is nothing close in the current set** — this is the one real gap. Wants a deep body-hit boom, not a firework. |
| Heal | Already have it: `coghezzi-holy-healing-spell`, currently used as the paladin's *attack*. Move it to the heal and give the paladin a sword hit. |
| Execution | `yodguard-casting-magic-4` (currently the Death Knight attack) works as-is. |
| Ranged release | Covered: arrow swish, axe whoosh, magic whoosh, ballista. |

### Missing regardless of the abilities

The game currently makes **no sound at all outside combat**, which is the bigger gap.
In rough priority:

1. **Advance discovered** — a short bright chime. The single most satisfying moment in
   a 4X and it is currently silent.
2. **City founded** — a settling thud with a little fanfare.
3. **Production completed** — a soft anvil or bell, distinct from (1).
4. **City grows** — a quiet positive blip.
5. **Blocked / invalid action** — a dull thunk. There is a `flash()` message but
   nothing audible, so mis-clicks feel unresponsive.
6. **Turn begins** — a soft drum, easy to overdo; make it very quiet or optional.
7. **City lost / captured** — currently reuses a sword clash. Deserves something
   bleaker.

All royalty-free, all short. Filenames stay as downloaded; map them in `audio.ts`.

---

## 3. Rebalancing

### Resolved: the orcs were winning 78% of games

Eighteen seeds of AI-vs-AI found the orcs taking **14 of 18** while *behind* on both
advances and units. Three things turned out to be involved, and it is worth recording
which of them mattered, because the first guess was wrong.

**1. The scoring formula (fixed, changed nothing).** It paid a flat 10 points per city
on top of population, so planting a settlement and never developing it was worth 13
points. That is a genuine design flaw and is now gone — the formula is
`population × 4 + advances × 6 + buildings × 4`, and buildings count at all for the
first time. But measured on the same eighteen seeds it produced **identical results**:
still 14–4, the same winner in every game. The flat term was worth about 6 points to
the orcs; their real lead was population, worth about 44. Fixing it was right, but it
was not the cause.

**2. Rioting cities kept growing (the actual bug).** `cityYield` zeroed shields and
trade during disorder but returned food in full, so a city past its content limit grew
forever while producing nothing. Content limits are 5–6 and the AI never built a totem
or chapel, yet average city size was 7.9–9.1: most cities in a typical game were
permanently rioting. Fixing that lifted advance counts (17.7 → 20.5) and finally put
the **deep end of the counting ladder in reach** — ×8 and ×10 units now appear, which
they never did before.

It also made the imbalance *worse* — orcs went to 4–0, leading on every metric — which
was the useful part, because it isolated the cause.

**3. The human AI was the problem all along** — and specifically one number in it.
`caution` is how good the odds must look before the AI will attack. At 0.6 the Kingdom
declined fights it would have won, and the Horde picked it apart a unit at a time.

Swept over 18 seeds each:

| `caution` | wins (orc–human) | orc pop | human pop |
|---|---|---|---|
| 0.60 | 14–4 | 74.9 | 60.4 |
| 0.52 | 12–6 | 54.1 | 53.4 |
| **0.48** | **10–8** | **51.9** | **53.8** |
| 0.45 | 7–11 | 48.5 | 63.5 |

Settled at **0.48**: wins 10–8, populations within 4%, cities 8.2 / 8.6. Each side
leads a different column — orcs on advances (23.6 vs 21.5), humans on army size
(52.3 vs 42.5) — which is the intended shape of the two factions.

`garrisonPerCity` turned out to be a red herring: 1 and 2 gave *identical* 7–11 splits
at caution 0.45, so it was left at 2, which suits the Kingdom's character.

**The lesson worth keeping:** the win column pointed at the factions, the metrics
pointed at the score, and the cause was neither. Always check whether a fix actually
moved the number before believing it.

### Still open: nearly every game reaches the turn limit

Even now, essentially all games run to turn 300 and are decided on points rather than
conquest. That remains the largest structural problem — see below.

### The ladder costs are lopsided, and it is not obvious which way

### The ladder costs are lopsided, and it is not obvious which way

Reaching the ×10 unit costs:

- **Orcs:** 25 + 40 + 60 + 85 + 105 + 132 + 168 = **615 beakers** across 7 advances.
- **Humans:** 30 + 55 + 88 + 128 = **301 beakers** across 4 advances.

Humans reach the top of their ladder for **less than half** the research. That is a
real, structural human advantage that the AI is currently too passive to exploit.

It is also arguably *correct*: orcs being slow to learn to count is the entire joke,
and the orc ×10 is an offensive unit (attack 30 / defence 20) where the human ×10 is
defensive (attack 20 / defence 30). But it should be a deliberate choice, not an
accident — and if it stays, the orcs need something back for those extra 314 beakers.

### Candidate levers, cheapest first

1. **Human AI caution 0.6 → 0.45.** It currently declines fights it would win. Likely
   the single biggest factor in observed win rates, and a one-number change.
2. **Human `garrisonPerCity` 2 → 1 once Walls are built.** Two units per city ties up
   most of the human army doing nothing.
3. **Give orcs something for the longer ladder** — the cleanest option is a small
   flat bonus on the orc counting techs (a free unit, or shields) rather than making
   the human ladder more expensive, which would blunt their joke.
4. **Intermediate human rungs** (×4, ×6, ×8) to match the orc granularity. More work,
   more content, and makes the two trees feel less distinct — probably the wrong call.

### Measuring it again

```bash
BALANCE_SEEDS=18 npx vitest run tests/balance.test.ts --reporter=verbose
```

The report now prints population, the win split, and how many games reached the turn
limit — that last number is the one to watch, because while it stays near 100% the
score formula is deciding the game and faction tuning is close to pointless.

---

## 4. Fortification, resolved — and what it left behind

The orcs no longer get walls at all. Walls are human-only; **Wall Building** now yields
a **Broken Catapult** for the Horde instead, which gives no defensive bonus whatsoever
and doubles the attack of any unit attacking *out of* the city.

> *This would have been a marvellous ranged weapon if anybody here understood wheels.
> As it stands, everyone gets very worked up and runs out to fight instead, which turns
> out to work.*

Both factions research the same advance and get the thing they are capable of, which
is the joke the whole tech tree is built on. Mechanically it makes an orc city
dangerous to stand next to rather than hard to get into — you cannot starve them out
behind a wall, because there is no wall and they are coming out.

### Answered: why the Kingdom finishes with more cities

The premise was wrong, and so was the first round of measurement.

Counting foundings and captures **from the log undercounts badly**: `log()` keeps only
the last 400 entries, so over a 300-turn game most of the history has already been
discarded. Every capture figure quoted before this — 5.5, then 9.4, then 11.4 per game
— was a floor, not a total. Counting properly, by diffing city ownership every
half-turn:

| | founded | captured | lost | final |
|---|---|---|---|---|
| orc | 11.7 | 18.8 | 21.5 | 9.0 |
| human | 9.8 | 21.5 | 18.8 | 12.5 |

Three things fall out of that.

**Neither side over-expands.** The orcs actually found *more* cities than the humans.
`targetCities` is respected at every instant — what happens is that both sides keep
*losing* cities and re-founding, twenty-odd times a game each, so the number founded
over a whole game bears no relation to the target at any moment in it.

**Cities change hands about 40 times per game.** Conquest is not failing; it is
happening constantly. The map is a meat grinder.

**The Kingdom's extra cities are entirely a combat margin.** It captures 21.5 and loses
18.8; the Horde captures 18.8 and loses 21.5. The +2.7 swing is exactly the difference
in final city count. Nothing to do with expansion behaviour at all.

### Answered: it was the garrison, working backwards

Two hypotheses, both wrong, and the second was wrong in an interesting way.

**Walls were not it.** Giving the Broken Catapult a x1.35 defensive bonus changed
nothing at all (cities 8.3→7.9, wins 5–7 either way). The Horde was not losing the
exchange for want of fortification.

**The garrison was it, in reverse.** The guess was that the Kingdom held its cities
because it kept two defenders on each and the Horde kept one. Raising the Horde to two
made it *dramatically worse* — cities 7.9→5.6, population 46.8→29.0, wins 5–7→2–10.
Setting both to one produced the best balance yet.

| orc / human garrison | orc cities | human cities | orc pop | human pop | wins |
|---|---|---|---|---|---|
| 1 / 2 | 7.9 | 12.0 | 46.8 | 68.3 | 5–7 |
| 2 / 2 | 5.6 | 11.3 | 29.0 | 66.8 | 2–10 |
| **1 / 1** | **9.9** | **8.5** | **56.8** | **52.7** | **7–5** |

**The mechanism is an interaction with `caution`.** A cautious AI was never going to
attack with those units, so posting them on a wall is free defence. An aggressive one
is spending its entire army on the offensive, and every unit told to stand still is a
city not taken. The same setting is a gain for one personality and a tax on the other.

That is worth remembering before touching either dial again: **`garrisonPerCity` and
`caution` cannot be tuned independently.**

At 1/1 over 18 seeds the game comes out **9–9**, with each side leading the columns it
should — the Kingdom on cities (10.6 v 8.9) and population (64.1 v 49.5), the Horde on
advances (25.2 v 21.7). The scoring formula nets those against each other, which is
exactly what it is for.

### And it reframes the turn-limit problem

Around fifty city changes per game. The war is not stalled — it is close to
*reciprocal*, both sides taking cities at nearly the rate they lose them, so little
compounds into a collapse.

It is no longer absolute, though: at garrison 1/1, **3 of 18 games ended by conquest**
rather than on points, where previously it was none. Fewer defenders means cities fall
faster than they can be replaced, at least sometimes. Pushing further in that direction
— rather than raising the turn limit — is the thing most likely to make conquest a
normal way for a game to end.

## 4a. Effect animations

The art is processed (`public/effects/`, ten strips) and the playback layer exists
(`src/render/effects.ts`, wired into the frame loop). What is left is the wiring that
decides *when* one plays.

The natural seam is the one the audio already uses: `LogEntry.cue`, drained by
`playLogCues` after the AI has moved, so events from another player's turn are seen
and not just the viewer's own. Audio does not care where a thing happened, though, and
an animation does — so this needs a position on the log entry as well, `at?: [x, y]`,
set where combat, capture and demolition are logged. That keeps `sim/` free of any
render import, exactly as `cue` does today.

Two things a first pass will get wrong:

- **Effects must be gated on visibility.** The layer happily draws over unexplored
  black, so an explosion in fog would announce where an enemy is — the same class of
  leak as the pathfinder using the true board instead of the player's map.
- **A batch arrives at once.** Ten fights resolved during an AI turn would all play on
  the same frame. `spawn` takes a `delay` for this; the drain should stagger them.

## 4b. Why the Kingdom keeps what it takes — measured

**Answered in part, and the remaining part is not what was expected.**

### It is retention, and only retention

Eighteen seeds, tracking every city's ownership turn by turn rather than reading a
combined churn figure:

| | took | kept to the end | median hold | founded | final |
|---|---|---|---|---|---|
| Horde | 23.8 | 5.6 | **14.1 turns** | **11.7** | 8.4 |
| Kingdom | 27.1 | 9.6 | **30.9 turns** | 9.3 | 12.7 |

Three things this kills off:

- **Expansion is not the problem.** The Horde founds *more* cities, 11.7 to 9.3.
- **Capture rate is not the problem.** A 14% edge cannot make a 4.3-city gap.
- **Retention is the whole of it.** The gap in cities kept to the end is 4.0 against a
  final gap of 4.3. Nothing else needs to be invoked.

Also worth keeping: 15.2 distinct cities are ever conquered across 50.9 changes of
hands, about 3.3 changes each. That is not a front moving, it is a see-saw over the
same handful of tiles — the same fact underneath the turn-limit problem in 3.

### Swapping `caution` answers half of it

A controlled swap: give the Horde the Kingdom's 0.48 and the Kingdom the Horde's 0.25.

| | median hold, control | median hold, swapped |
|---|---|---|
| Horde | 14.1 | **22.3** |
| Kingdom | 30.9 | **29.8** |

- **The Horde's half follows the number.** Made cautious, it holds cities 58% longer.
  So `caution` genuinely drives how long the Horde keeps a city.
- **The Kingdom's half does not.** Made reckless, it still holds for ~30 turns. Its
  retention advantage is **faction-intrinsic and still unexplained** — not caution,
  and not anything tuned so far.

### The part that does not add up yet

Wins went 7–11 to **9–9** on the swap, but final city counts barely moved (Horde 8.4
to 8.6, Kingdom 12.7 to 12.4). So the win swing did **not** come through city count,
and therefore came through population, advances or buildings — none of which this
measurement collected. **Do not treat 9–9 as a fix until that is measured.** It is
exactly the shape of the four hypotheses that were already wrong: a number that moved
in the right direction for a reason nobody has established.

### Next, in order

1. Re-run the swap collecting population, advances and buildings, and find where the
   9–9 actually comes from. Until then the mechanism is unknown.
2. Find what makes a Kingdom-held city hard to retake independently of caution.
   Candidates not yet separated: Walls (human-only, and captured cities keep them),
   defender unit stats, and which advances each side reaches first.
3. Only then decide whether to raise the Horde's `caution`. Note the design cost:
   0.48 makes the Horde play carefully, which is backwards for the faction whose whole
   joke is that it does not think things through. A fix that wins on the numbers and
   loses the character is not obviously the right trade — worth asking before taking.

## 4c. Unit-driven buildings: measured, and balance-neutral

Built and tested as a balance lever. **It is not one.** Eighteen seeds, three arms:

| arm | wins | orc score | human score |
|---|---|---|---|
| flat 50%, no condition | 7 – 11 | 378.9 | 546.4 |
| doubled + gated, both sides | 6 – 12 | 359.7 | 559.8 |
| doubled + gated, Horde only | 6 – 12 | 373.8 | 554.6 |

One win in eighteen is noise, so the honest reading is **no measurable effect either
way**. Keep it for the flavour — the Goblin Treasury's blurb finally describes a real
rule — but it is not a lever and should not be tuned as one.

The reason is structural and was visible before the run: the AI's garrison logic
governs *production* (whether to build a defender), not whether a unit stays put.
Units leave whenever odds beat `caution`. A reward for garrisoning that the AI cannot
perceive changes outcomes by a rounding error.

## 4d. The score gap is population, and gold is a dead resource

The three-arm run collected the score breakdown that every previous measurement
missed. Taking the unmodified arm:

| | population | advances | buildings | total |
|---|---|---|---|---|
| Horde | 186.8 | 146.4 | 45.2 | 378.9 |
| Kingdom | 323.6 | 143.4 | 79.2 | 546.4 |

**Population is 82% of the gap** (136.8 of 167.5). Research is level — the Horde is
marginally *ahead*. Buildings are the rest. Everything therefore reduces to cities
held and how big they grow, which is the retention finding in 4b restated in points.

### Gold buys nothing, and the Horde has the most of it

Final treasuries: **Horde 475.6, Kingdom 189.6.**

There is no rush-buy, no hurry-production, no sink of any kind. Grep for
`player.gold -=` and there are no hits: gold's only use is covering building upkeep,
and a bankruptcy path that sells a building off. `taxRate` defaults to 4 of 10 and no
AI ever changes it.

So roughly half a thousand gold per game is trade converted into a number that does
nothing at all, and the Horde accumulates two and a half times as much of it. The
Kingdom's is lower precisely because it *spends*: 19.8 buildings at 1g upkeep against
the Horde's 11.3, and those buildings are worth 4 points each.

**This is the most promising lever left, and it is a mechanic rather than an AI
constant.** Giving gold something to buy — rush-buying production is the obvious
candidate — turns the Horde's dead 476 into buildings or units. It needs measuring
like everything else, but unlike `caution` it does not cost the faction its character:
an orc spending a hoard on getting something built *now* is entirely in keeping.

## 4e. Rush-buying: measured, and actively harmful to the AI

Gold now buys production. As a *feature* this is right -- gold previously had no
sink at all and the Horde banked ~476 a game into nothing. As a **balance lever it is
the worst thing tried all session.**

| arm | wins |
|---|---|
| AI never spends | 6 – 12 |
| reserve 60, cheapest first | 5 – 13 |
| reserve 400, cheapest first | **2 – 16** |
| reserve 400, buildings first | **1 – 17** |

The better the AI got at spending, the worse the Horde did. A six-seed probe had
suggested the opposite, on the strength of the Horde's building count alone (12.2
against 9.8) -- which was true and irrelevant, because over the same arms the Kingdom
went from 12.7 cities to 14.1 and from 83.5 population to 89.2.

**AI rush-buying is off** (`AI_TUNING.rushBuying`). The mechanic stays for the human
player, and the switch is left in place to re-measure if the city gap ever closes.

### The general lesson, which retires a class of ideas

Rush-buying scales with **how many cities you have to spend it in.** The Kingdom has
roughly twice as many, so it gets roughly twice the benefit. The mechanic amplified
the very gap it was meant to close.

That is the same reason the unit-driven buildings did nothing (4c): a per-city bonus
paid to a side with more cities cannot close a city-count deficit. Both ideas failed
for one structural reason, and it generalises:

> **Any per-city mechanic amplifies a city-count lead rather than closing it.**

So the remaining levers are the ones that are *not* per-city:

- **Per-unit**: the Horde fields fewer units too (30 against 76), so this is no better.
- **Flat, per-player**: a fixed bonus regardless of size — untried, and the only
  category that does not scale with the lead.
- **Retention itself**: make a Horde-held city harder to take back, which attacks the
  cause rather than compensating for it. Still the most direct route, and 4b's
  unexplained half — why a Kingdom city survives ~30 turns and a Horde one ~14
  regardless of `caution` — remains the thing to find out.

## 4f. Walls are innocent — and 96% of captures are walk-ins

Walls were the strongest remaining suspect: human-only, kept on capture, so the
Kingdom can add defence to anything it holds while the Horde can only inherit it.
Three arms — as shipped, buildable by both, and standing-but-inert — came back
**byte-identical across all three.** Not similar: identical, meaning no decision
anywhere in any game was affected.

The plumbing was checked before the null was believed (defence 9 with walls, 4.5
inert), so the result is real. The explanation is the finding:

> **Over four games, 237 cities changed hands. 9 of them (4%) were taken from a
> defended city. 228 (96%) were walked into empty.**

A walled city changed hands 3 times in an entire game. Walls cannot matter, because
defence almost never happens: cities are not besieged, they are *found unattended*.

### What this retires

Every defensive lever tried or contemplated, all at once. Walls, the Broken Catapult,
regeneration, terrain, unit defence stats, veterancy — none of them can move retention,
because 96% of the time there is nobody standing there for them to apply to. It also
explains 4b's stubborn half: `caution` changed the Horde's hold time because a cautious
AI leaves units at home, and the Kingdom held on regardless because it simply has more
units (76 to 30) and therefore more cities with somebody in them.

### What is actually left

The war is a see-saw of undefended cities, and the only things that can change that:

1. **Make an empty city not free.** A city that resists on its own — militia, a turn
   spent taking it, population-scaled defence — changes the nature of the war rather
   than adding another bonus nobody is present to receive.
2. **Make units stay.** `garrisonPerCity` is a *production* target, not a standing
   order: it builds a defender when the garrison is short, and that defender then walks
   off to attack. Nothing keeps anyone at home.

Both are mechanics rather than AI constants. (1) is the more interesting and the more
in keeping — an orc city that shrugs off a lone footman is funnier than one with a wall.

## 4g. Empty cities now cost something — measured

Two mechanics, in response to the 96% walk-in finding.

**The citizens fight.** An ungarrisoned city defends at 0.3 per citizen over three
rounds. It cannot hold off an army — Ten Orcs walk in every time — but a lone goblin
no longer annexes a town of eight for free.

**Sacking scales with who turned up.** Up to three citizens and three buildings,
by attacker strength, instead of one of each. Walls still survive, since levelling
them was what caused the original see-saw.

### The militia sweep, eighteen seeds

| toll | wins | changes of hands | orc median hold |
|---|---|---|---|
| 0 | **8 – 10** | 45.8 | 21.3 |
| 0.3 | 5 – 13 | **37.1** | **37.2** |
| 0.6 | 5 – 13 | 42.5 | 34.3 |
| 1.0 | 5 – 13 | 40.2 | 32.4 |

It does exactly what it was built to do: a captured city's median tenure goes from 21
turns to 37 and the see-saw slows markedly. And **it costs three wins**, consistently,
at every non-zero setting — because making cities sticky helps whoever already holds
more of them. That is the per-city lesson from 4e again, in a new coat.

Kept at **0.3** regardless: it does the most good of the three settings for the same
cost, and a game where 96% of cities are taken by walking into them unopposed is a
worse game than one three wins out of eighteen off level. The balance is better
attacked somewhere that is not defensive.

### Sacking, measured properly: it does nothing

The 8-10 control arm looked like sacking had helped, and it was flagged at the time as
suggestive rather than established. It was noise. Militia held at 0.3, sack cap swept:

| sack cap | wins | orc score | human score |
|---|---|---|---|
| 1 (as it was) | 4 – 14 | 324.0 | 558.3 |
| 2 | 5 – 13 | 335.4 | 555.4 |
| 3 (as built) | 5 – 13 | 318.8 | 564.8 |
| 5 | 5 – 13 | 316.8 | 561.4 |

Flat across a fivefold change in severity. **Sacking is balance-neutral**, and the
earlier two-win difference was eighteen seeds being eighteen seeds. Kept for flavour
and for the turn-limit problem — a sacked city is worth less to flip — but it is not
a lever.

So the balance now sits at **5-13**, against roughly 7-11 before this section. The
militia bought a much better game for two or three wins, and those wins have to come
back from somewhere that is neither per-city nor defensive.

## 4h. Supply lines — the first lever that worked

Supply drawn from the **capital plus built outposts**, so the base network does not
scale with empire size. Eighteen seeds:

| arm | wins | orc score | human score | orc cities | human cities |
|---|---|---|---|---|---|
| off | 5 – 13 | 318.8 | 564.8 | 5.9 | 13.7 |
| range 6, ×0.75 | 5 – 13 | 352.1 | 565.0 | 6.8 | 13.8 |
| **range 4, ×0.6** | **6 – 12** | **425.1** | **477.2** | **10.1** | **10.4** |
| range 3, ×0.45 | 7 – 11 | 357.0 | 528.8 | 7.3 | 12.8 |

At range 4 the **city gap closes almost completely — 10.1 against 10.4**, from 5.9
against 13.7. The score gap goes from 246 points to 52, a 79% reduction. Nothing else
tried this session moved the structural numbers at all, let alone that far.

Why this one and not the others: it is the first lever that was neither per-city nor
defensive. Supply from one capital is identical for both sides regardless of how much
either owns, and extending it costs shields in a building a sacking destroys. It
punishes over-extension, which is what the Horde does, and rewards consolidating,
which is what it fails to do.

### What it did not fix

**Wins moved much less than the scores: 5-13 to 6-12.** A mean score gap of 52 still
resolves to the Kingdom winning most games, so the variance is doing the work. The
harsher arm gets 7-11 with a *wider* mean gap, which says the same thing from the
other side.

It also made the turn-limit problem worse -- changes of hands up from 37.1 to 47.7,
and only 1 of 18 games decided before turn 300. Supply lets an army push, and pushing
flips cities.

### The finer sweep, and a correction

Separating the two dimensions produced an alarming shape. The control reproduced
exactly, and every neighbour was far worse:

| arm | mean score gap |
|---|---|
| range 3, ×0.6 | 205.0 |
| range 4, ×0.45 | 194.3 |
| **range 4, ×0.6** | **52.1** |
| range 4, ×0.75 | 193.2 |
| range 5, ×0.45 | 130.1 |
| range 5, ×0.6 | 214.0 |

A real mechanism varies smoothly. An isolated spike ringed by flat neighbours is what
fitting to the sample looks like — so the same setting was run on a **completely
different eighteen seeds**:

| | gap, seed set A | gap, seed set B |
|---|---|---|
| off | 246 | 170 |
| range 4, ×0.6 | **52** | **96** |
| wins | 5-13 → 6-12 | 5-13 → 7-11 |

**The effect is real, and roughly half the size first reported.** It reduces the score
gap by 40–60% and is worth about one to two wins, consistently, on two independent
samples. What was *not* real is the dramatic version — "the city gap closes to 10.1
against 10.4" was set A being kind. On set B the Horde's cities barely move (8.2 to
8.1) and the Kingdom's fall instead (13.0 to 11.7).

Note the neighbours were only ever measured on set A, where they sat at ~195 against
an off-baseline of 246 — so they help too, modestly. The spike was luck stacked on a
real but gentle slope.

### The methodological finding, which matters more

**Eighteen seeds cannot separate settings whose true difference is small.** The gap
between neighbouring arms in that table is smaller than the difference the same
setting shows between two seed sets. That noise floor explains a good share of this
session's false positives, and the rule that follows is:

- Judge a mechanic on whether it survives a *fresh* seed set, never on the sweep it
  was found in.
- Do not fine-tune parameters on eighteen seeds. Pick a defensible middle value and
  leave it.

Range 4, penalty 0.6 stays on those grounds — a sensible middle, not a measured
optimum, and it should not be tuned further without far more seeds.

## 4i. Why games never finish: it is a stalemate, measured

Eighteen seeds, instrumented to tell a stalemate from a clock problem, because the two
want opposite fixes.

**Nobody ever comes close to losing.** The fewest cities the Horde ever held across a
whole game averages 3.4; the Kingdom 4.1. Only **1 game in 18** saw either side fall
below two cities — and that one game is the only one that ended before the limit, at
turn 250. Elimination is not nearly happening.

**The score gap does not diverge, it oscillates.**

| turn | 50 | 100 | 150 | 200 | 250 | 300 |
|---|---|---|---|---|---|---|
| mean gap | -4.3 | 45.0 | 55.3 | 139.3 | 146.4 | **93.2** |

It peaks around 250 and falls back. Nobody is pulling away, so more turns would not
produce a winner — this is not a game that needs lengthening or shortening.

**The war gets busier, not more decisive.** Captures up to turn 150: 16.4. After turn
150: **31.3**. Both sides keep taking cities off each other right to the end and it
settles nothing.

### The bit that matters beyond this problem

Individual games swing enormously late on. Seed 63353 runs +172 at turn 200 and −168
at turn 300; seed 15839 goes +188 to −56; seed 31677 +276 to +18. Three-hundred-point
reversals in the last third are routine, because a handful of cities changing hands at
the end moves the score more than a hundred turns of development.

**That is the noise floor from 4h, explained.** Who wins on points is substantially
decided by which cities happen to be held on turn 300, so eighteen seeds could never
separate two settings whose true difference was small — the outcome is close to a coin
flip regardless of the mechanic being tested. Any future balance work should either
use far more seeds or, better, fix this first: a game whose result is largely
end-state churn cannot be tuned.

### Where to attack it

The war is reciprocal and nothing compounds. A side that loses cities takes them
straight back, so no lead ever becomes a win. Candidates, none measured yet:

- **A captured city cannot change hands again for N turns.** Attacks the see-saw
  directly and is a flat rule rather than a per-city bonus, which is the category that
  has failed repeatedly.
- **Make losing compound.** Losing a city should weaken the loser's ability to retake
  it; at present it does not, because the retaking army is already next to it.
- **A victory condition that can actually be met** — holding some share of all cities
  for a few consecutive turns, say. Ends games that are effectively decided without
  requiring total elimination.

## 4j. Razing and the supply chain, measured

Four arms, eighteen seeds each. The razing arm also restores the citizen loss from
sacking, since turning sacking off is how razing is disabled -- so it reads as
"sacking and razing" against "neither".

| arm | ended before the limit | changes of hands | cities razed | on the map | gap |
|---|---|---|---|---|---|
| neither | 2/18 | 42.4 | 0 | 21.2 | 210.2 |
| supply only | 1/18 | 51.4 | 0 | 22.5 | 138.8 |
| razing only | **4/18** | **28.3** | 0.8 | 18.2 | 201.3 |
| both, as built | **4/18** | **27.4** | 0.9 | 16.4 | 164.8 |

**The see-saw is a third smaller.** Changes of hands drop 42.4 to 27.4, the largest
movement on that number anything has produced. Decisive games double, 2/18 to 4/18.

**It is not enough.** Fourteen games in eighteen still reach turn 300.

**Wins are 5-13 in every single arm.** Neither mechanic touches the balance, which is
worth knowing: they are turn-limit work, not balance work, and they can be tuned
without disturbing the other problem.

### Why razing does not bite harder

Only **0.9 cities are razed per game**. The churn reduction is therefore mostly the
*sacking*, not the destruction: cities are ground smaller and become less worth
retaking. Razing itself almost never fires, because a city sacked to size 2 regrows to
8 long before anyone comes back for it.

So the limiter is regrowth, and the obvious next lever is to stop a recently sacked
city recovering as if nothing had happened -- a ruined place should stay ruined for a
while. That would let repeated capture actually reach zero.

### Supply lines increase churn

51.4 against 42.4 with neither. Supply lets an army push, and pushing flips cities --
the same effect noted in 4h. It reduces the score gap (210 to 139) while making the
turn-limit problem slightly worse. The two mechanics pull in opposite directions on
churn and roughly cancel, which is why "both" and "razing only" land together.

## 6. Requested, and what state it is actually in

Five of these were asked for after they had already been built, which is a
reporting problem rather than a design one -- they are listed here with what
exists so nothing gets built twice.

### Already done

- ~~**A captured city loses citizens based on the attacker.**~~ `sackSeverity`
  scales with the attacker's strength, and now takes a share of the city as well,
  so a large place costs about as many visits to erase as a small one.
- ~~**A weakened look, and a nearly-dead one.**~~ Below half health and below a
  tenth, from the two poses on each `unit states` sheet.
- ~~**The axethrower looks different without its axe.**~~ Three sheets: swinging
  armed, swinging with nothing, and the pose for getting one back, with the
  promotion sound.
- ~~**Outposts cost more the further out, and a chain is worth more than one.**~~
  Supply walks outward from the capital, an outpost only counts if it links back,
  and its price scales with distance from the capital.

### Already done, continued

- ~~**The troll regeneration animation.**~~ Plays when a creature's health goes
  up, watched by the renderer rather than triggered from the rules. Only
  creatures with the art animate, which is trolls alone, so it needed no rule
  about who regenerates visibly.

### Pending

- **Mood changes output.** Very happy citizens double what the city produces;
  disorder halves it. Note the existing disorder rule already zeroes shields and
  trade, so this is a softening as much as an addition -- halving is *kinder*
  than what happens today, and the interesting half is the bonus at the top end.
  Wants measuring: a doubling multiplier on a score dominated by population is
  a large lever.
- ~~**Experience and promotion choices.**~~ Built: six perks, one chosen per
  rank, each hooking into a rule that already exists rather than adding a
  subsystem. The two sides take the same perks under different names.
  Deliberately excludes the three from section 7 that change how a fight works
  -- Twice, Riposte and Overrun -- which stay in "later" where you put them.

### Later

- **A promoted unit attacking more than once**, and **defenders striking back**
  rather than the attacker simply taking damage. Both change the shape of every
  fight in the game, so they want measuring rather than eyeballing -- the second
  especially, since it makes attacking strictly worse and the AI attacks a lot.
- **An animation for the Broken Catapult**, which currently has none.

## 7. Experience and promotion — ideas to pick from

What exists: `veteran` is a single boolean, earned at a flat 25% chance on
winning, worth a flat 1.5x. There is no experience and nothing to choose.

A menu, deliberately over-long so it can be cut down. The suggestion is
experience from damage dealt and taken, two or three promotions per unit, and a
choice of one perk each time.

**Straightforward**
- *Bloodied* — attacks harder.
- *Dug In* — defends harder.
- *Hardened* — more maximum health.
- *Quick* — one more movement point.
- *Far-Eyed* — one more tile of sight.

**Interacting with what already exists**
- *Quartermaster* — counts as supplied a tile or two further out than it is.
- *Field Repairs* — heals even when out of supply, slowly.
- *Butcher* — sacks harder, taking more of a city when it takes one.
- *Reputation* — the townsfolk do not bother resisting; skips the militia stand.
- *Spare Axe* — the axethrower keeps a second one, so its first throw costs it
  nothing.
- *Braced* — takes less from a sapper going up nearby.

**The ones that change how a fight works** (also in "later" above)
- *Twice* — attacks a second time in a turn.
- *Riposte* — hits back while defending.
- *Overrun* — moving into a city it captures does not end its turn.

**Flavour, if the two sides should promote differently**
The Horde's perks could be things that happen *to* it -- angrier, harder to
kill, less careful -- while the Kingdom's are things it has *arranged*:
paperwork, drill, supply. Same numbers, different names, and it costs nothing
but the writing.

**Answered**

- **Where experience comes from.** Most from killing something, less from
  surviving a fight, and **none at all from damage a unit did not choose** --
  a dragon's breath catching a bystander, or a sapper going up, teaches nobody
  anything. That last rule matters mechanically as well as thematically: the
  blast hits friend and enemy alike, so counting it would have a sapper
  promoting its own side's survivors.
- **Groups earn slower, divided by the count.** Ten Orcs winning a fight is ten
  orcs each getting a tenth of the lesson. This also stops the counting ladder
  from doubling as an experience ladder, where the biggest unit would both hit
  hardest and improve fastest.
- **Promotions show on the map sprite**, not only in the readout. Prompts are in
  ART_PROMPTS.md; the current marker is a drawn asterisk and would be replaced.
- **No captured units this iteration**, so promotions never change hands.

## 4k. Sacking depth: the see-saw finally slows

Sacking now takes a share of the city as well as a flat toll, because a flat
toll of three could never finish a city of twelve and captures at a given city
land about ninety turns apart.

| fraction | ended early | changes of hands | cities razed | gap |
|---|---|---|---|---|
| 0 (flat only) | 2/18 | 33.2 | 0.9 | 191 |
| 0.25 | 4/18 | 28.9 | 0.8 | 103 |
| 0.4 | 3/18 | 25.6 | 1.2 | 159 |
| **0.6** | 5/18 | **14.4** | **2.4** | 130 |

A **clean dose-response** -- churn falls at every step, razing rises with it.
That is the shape of a real mechanism, as against the isolated spike with flat
neighbours that turned out to be fitted to the sample in 4h.

**Confirmed on a fresh seed set**, which is the rule written down after that
overfit: changes of hands 21.4 to 12.2 and razing 0.9 to 1.6. Same direction,
similar size, different maps. Set to 0.6.

### What it does not fix

Decisive games move by +3 on the original seeds and +1 on the fresh ones, so the
turn limit is barely touched. **Slowing the see-saw and ending the game turn out
to be separable**: the churn is now half what it was and most games still reach
turn 300, because neither side can eliminate the other. Wins stay in the 5-13 to
7-11 noise band throughout, so none of this is balance work.

### Two defects it exposed

- **The AI often never researched Bridge Building**, which is what unlocks the
  outpost. So in a good share of games it simply could not answer the supply
  penalty -- exactly the failure the linked-outpost rule was meant to prevent,
  hiding one level further up. Now high on both priority lists, and the earlier
  supply measurements were partly measuring an AI that had no answer.
- **The outpost rule crowded out every economy building** once the advance was
  actually researched. It now fires only where there are troops nearby genuinely
  short of supply, so a depot earns its place rather than taking it.

Two tests had to stop assuming a single seed produces a long game -- games now
end by conquest often enough that a five-hundred-turn loop can exit at turn
ninety with nothing built.

## 8. City size limited by the land — ideas to pick from

**What exists already.** A city has a `contentLimit` -- base plus buildings plus the
Happiness advance -- and going over it causes disorder rather than stopping growth.
Separately, poor land already caps a city *silently*: citizens eat, tiles feed, and a
city ringed by mountains starves back down without ever being told it cannot grow.
Eight named specials exist per terrain (Suspiciously Good Grass, A Very Deep Hole,
Bones Worth Something) and currently do nothing but change a tile's yield.

So the honest framing is not "add a limit" -- there are two -- but **make the land's
limit legible and worth planning around**, and stop the second one being invisible.

### The catch, before any of it

Population is **82% of the score gap** (4d). Anything that caps population is one of
the largest levers in the game, larger than most of what has been swept so far, and it
will hit whichever side builds bigger cities. It also interacts with sacking, which
already cuts cities down. Whatever is chosen wants measuring on two seed sets before
it is believed, per 4h.

### Also: how close two cities may be

**What exists.** `MIN_CITY_SPACING` is 3, checked in `canFoundCity` as a Chebyshev
distance, and a settler is simply refused with "Too close to Skullgrind." There is no
middle ground: legal or not, nothing in between.

**Wanted.** A hard block within two spaces, and beyond that allowed but *warned* --
the cities will share tiles and the player should know before they commit rather than
wonder later why two cities are both starving.

Worth noting the arithmetic, because it decides whether the warning is rare or
constant: the work radius is a fat cross, so two cities overlap whenever they are
within four tiles of each other. A three-tile spacing therefore already guarantees
overlap in every legal placement -- the warning would fire on almost everything and
mean nothing. Either the block moves to two and the warning starts at five or six, or
the warning needs to say *how much* is shared rather than merely that some is.

The second reading is the more useful one: "this site shares 6 of its 20 tiles with
Skullgrind" is information, where "shares tiles" is noise. It also needs no change to
the spacing at all.

### Options

**A. Support from the land.** Each terrain in the fat cross contributes a support
number -- grass 1, forest and hills 0.5, mountains and wastes 0 -- and the city's
ceiling is the sum, rounded. Computable from data that already exists, legible as one
number in the panel, and it makes *where* you settle the decision rather than *whether*
you settle. Downside: it is another ceiling next to `contentLimit`, and two ceilings
need visibly different names or the panel becomes confusing.

**B. Fresh water.** A city cannot pass some size without water in its cross. One rule,
trivially legible, immediately understandable, and it makes coasts and lakes worth
fighting over -- which the map currently has no reason to care about. Downside: binary,
so it is a gate rather than a gradient, and worldgen would need checking to be sure
water is not so common the rule never bites.

**C. Specials raise the ceiling.** The eight that exist stop being a yield tweak and
become the reason a site is worth taking. Suspiciously Good Grass feeds more people; A
Very Deep Hole does not. Pairs naturally with A -- specials add support -- and gives
the existing content a job it does not have.

**D. Make the silent limit loud.** Add no rule at all; show the ceiling the land
already imposes. The panel would say "this land feeds 7" from the same arithmetic that
currently just starves people quietly. Cheapest by a distance, changes no balance, and
removes a genuine confusion where a city shrinks and nothing explains why.

### Suggested shape

**D first, then A and C together.** D is nearly free, cannot break the balance, and
fixes a real legibility problem on its own; if the land's implicit ceiling turns out to
be doing most of the work already, A may not be needed at all. A and C then make it a
decision rather than a report, and C finally gives the eight specials a purpose.

B is the most fun thematically -- an orc settlement with nowhere to get water is very
much this game -- but it is the one most likely to be either irrelevant or brutal
depending on how much water worldgen makes, so it wants that checked first.

Art for the specials is prompted in ART_PROMPTS.md; they currently share one generic
drawn diamond, which is the reason none of them read as anything in particular.

## 9. Situational advisors

Text only -- no video, no voice -- in the manner of Civ2's advisors, using the
animation the game already has rather than anything new. Twelve of them are drawn,
six a side, and `docs/advisor_bible.md` has the full brief: role,
appearance, personality and a sample line for each.

The pairs are mirrored by role, which is the useful part for implementation:

| role | Kingdom | Horde |
|---|---|---|
| Military | Knight-Marshal | Blademaster |
| Faith / Honour | Paladin | Death Knight |
| Domestic | Stonewarden | Goblin Overseer |
| Trade | Ledger-Thane | Ogre Quartermaster |
| Diplomacy | Herald | Troll Headhunter |
| Arcane | Court Archmage | Death Mage |

So a situation picks a *role*, not an advisor, and the faction decides who says it.
The bible's own design note is the thing to build against: the two sides fail
differently -- the Kingdom through propriety and bureaucracy, the Horde through
recklessness -- so the same event wants two lines, not one line in two voices.

**Situations the game can already detect**, none of which currently say anything:

- Domestic: a city in disorder, one starving, one still a ruin, one sitting on Coin.
- Military: an enemy stack next to a city, a unit out of supply, an axethrower that
  has thrown its axe and wandered off.
- Trade: gold piling up with nothing to spend it on, a treasury nobody is guarding.
- Arcane: research idle with beakers banking, or an advance finished.
- Faith: a city sacked out of existence -- the Death Knight gets *more* pleased, per
  the bible's crisis-state inversion.

**The shape that fits what is here.** Advisors read the same log the effects and
sounds already read, with a rule per situation. That keeps `sim/` unaware of them,
exactly as the animation layer is.

**Two ways in, which between them settle the volume problem.** Six advisors with
something to say every turn is a nuisance rather than a joke, and the answer is that
most of the time they do not speak unless spoken to:

- **Asked.** The player can consult any advisor on any turn and gets their current
  read. They are allowed to repeat themselves -- an advisor who says the same thing
  three turns running because nothing has changed is *in character*, especially the
  Knight-Marshal, and it costs nothing to let them.
- **Triggered.** They interrupt only for something major: a city lost, a city sacked
  out of existence, an advance finished, a war going badly enough to notice. This is
  the path that needs the cooldown and the discipline, since an interruption has to
  earn itself.

Which reframes the design work. Asked-for lines are cheap and can be many, because
nobody is forced to read them. Triggered lines are the expensive ones, and the list of
what counts as major should start far shorter than it ends up.

## 10. Alternative victories

> **Built, as section 110.** The design questions below were settled there.

Both are absurd, both end the game, and they are the first victory route that is
neither conquest nor outlasting the clock -- which matters more than the joke, because
**13 of 18 games currently reach turn 300** and are decided on points. A tech-based
finish is a way for a game to end on purpose.

**The Horde: the Demonic Portal.** Demonic figures overrun the world and the Horde
celebrates its victory, despite having also been enslaved.

**The Kingdom: the Mysterious Object.** It has a button. Pressing it grants everyone
empathy. Wars end permanently, and humans and orcs begin a long-running trivia game
instead.

Points worth settling before building:

- **What they cost.** A wonder-like build, an advance at the end of a branch, or both.
  A build gives the opponent something to see coming and a chance to take the city; an
  advance is invisible until it lands.
- **Whether the other side can see it happening.** The Portal should probably be
  visible -- a race is more interesting than a surprise -- and the Object probably
  should not, since nobody knowing what the button does is the joke.
- **Whether they are symmetric.** They need not be. One side racing to finish
  something while the other tries to reach them first is a better endgame than both
  building the same thing.
- **Measuring.** If either lands too easily, every game ends the same way and the
  turn-limit problem is replaced by a turn-90 problem. Wants the same treatment as
  everything else: two seed sets, watching how often each finishes and by which route.

## 5. Also queued, from earlier

- ~~**Unit-driven buildings.**~~ Built and measured in 4c: `needsGarrison` on the
  Goblin Treasury and Simple Market. Balance-neutral, kept for the flavour.
- **Two pieces of art sitting unwired**: `broken catapult attack.jpg`, and the
  celebration, unrest and damaged city overlays, which are waiting on the extra
  logic you wanted with them.
  *Done 2026-09-19.* Celebration and unrest went in with section 92. **Damaged** now
  means a city that lost something to force in the last five turns (`CITY_DAMAGE`):
  raiders sacking it, or sappers bringing its walls down. The catapult picture is
  the `sally` effect, played over a city when a garrison charges out past its Broken
  Catapult, which is the one thing that building does.
- ~~**Manual city tile assignment.**~~ Built: `city.chosenTiles` holds what the
  player picked, `workedFor` honours it ahead of the greedy assignment, and the
  city panel draws the fat cross as a grid of clickable tiles. *Marked done
  2026-11-04, having been done some time before that and never crossed off.*
- **Unit movement animation.** Units teleport between tiles.
- **End-of-turn summary.** What happened while you were not looking.
- **Naval units**, which would make the map's islands mean something.

## 11. Enhancements that come with advances — the tech-based ending

The point of these is that the tree currently **dead-ends**. Eleven advances are
leaves that nothing depends on -- `full-of-fire`, `insanity`, `my-little-friend`,
`stupidity-for-all`, `tower-building`, `hammers-of-glory`, `underground-smarts`,
`ten-heads`, `arrows-glory`, `run-you-through`, `lordship` -- and each one unlocks
a single unit and then stops. Research past that point buys nothing, which is
exactly why a game that has not been won by turn 200 has nothing left to do but
walk units at each other. Hanging enhancements off those leaves gives the back
half of the tree somewhere to go, and is the cheapest route to an ending that is
won by teching rather than by attrition.

The design so far is that a perk is **chosen** on promotion. These are different:
they are **unlocked** by an advance and then available to be chosen, so a unit
type's menu grows as the tree does. Worth keeping that distinction, because it is
what makes a late advance feel like it landed.

### Two things missing underneath — built

**A lasting status on a unit.** `Unit` has no field for a condition with a
duration -- only `disarmed`, which is a bare boolean. Burning, frozen, confused
and the troll's halted regeneration are all *the same missing feature*, so they
should be built once rather than four times. Three constraints on it: it has to
serialise into a save, it has to tick deterministically for replays, and it has to
be **visible on the map**. A unit quietly losing health for three turns with
nothing drawn on it does not read as on fire; it reads as a bug.

**Damage with a type.** There is no `resist` anywhere in `src/`, and combat has
attack and defence and nothing subtractive. Resistance *to magic specifically*
means damage has to carry a kind, which nothing does today. It is a small change
and much cheaper made at the same time as statuses than after them.

**Both are now in.** `Unit.statuses` holds a list of conditions with turns
remaining, optional so old saves load unchanged; `tickStatuses` counts them down
at the start of the owner's turn without touching the RNG, so replays are
identical. Frozen takes a unit's movement, spent stops it regenerating, and
burning costs a share of maximum health -- a share rather than a flat figure, so
fire frightens a Goblin and Ten Trolls equally. The renderer draws the overlay
for each, swapping to the guttering version on the last turn, which is how the
map says how much longer a condition has to run.

Damage now carries a kind. Every site that takes health off a unit goes through
one `applyDamage`, so a resistance cannot be forgotten at one of the six places
that deal damage, and the mage, death knight and dragon are declared as striking
with magic rather than steel.

**Deliberately not switched on: no creature has `magicResist` yet.** That is the
half that moves the balance -- it favours the best units on each side and the
Horde has two of the three candidates -- so it belongs with the advances that
make it matter, measured alongside them, rather than arriving quietly underneath
them. A game played today contains no statuses and no resistances, so none of
the measurements in this file need redoing. A test asserts that, and should be
changed rather than deleted when the first resistance is set.

### The list

**Magical resistance** -- deathknights, mages and dragons take less from magic,
improving with rank. Note that this is the first mechanic that is **good for the
AI's best units and no one else's**, and the Horde has two of the three. Wants
measuring on both sides before it stays.

**Pyromancer** -- sets the target alight; it takes damage for a few turns.
**Cryomancer** -- freezes the target for a few turns.

Both are advances off the magic line rather than new unit types. Freezing is the
sharper of the two: a unit that cannot act is a unit removed from the game for
three turns, which is strictly better than damage and historically the thing that
breaks a strategy game's balance. Suggest it costs movement rather than the whole
turn, at least to begin with.

**Deathknight -- confuse.** The target stops differentiating for a few turns and
will attack anything next to it, including its own side. The most interesting item
on the list and the most dangerous to build:

- The XP rule already answers what it teaches: *nothing*, since damage a unit did
  not choose earns nobody anything. A confused unit's kills are exactly that.
- The AI has to not fall over when one of its own units is a legal target of
  another. Worth checking `abilityTargets` and the AI's target selection together.
- It **must** be visible on the target, or a player watching their own unit hit
  their own line will file it as a bug rather than a spell.

**Ogre clubs** -- three variants off the ogre line. *Fiery club* burns. *Exploding
club* damages everything around it including the ogre, but the ogre takes less.
*Quake club* hits the surrounding tiles. All three share machinery with the
sapper's existing `detonate`, which already handles a blast that catches both
sides and deliberately does not chain.

**Sapper -- "Mostly Volatile."** Survives one killing blow, not two. Sappers
currently detonate when killed (`explodes: 0.4`), so this needs deciding: does the
saved sapper detonate on the blow it survived, or does the blast wait for the
second? Surviving *and* going off is a lot of value from one perk.

**Knight -- "Better Part of Valour."** Retreats one tile when it fails to kill
what it attacked. This is the first thing in the game that moves a unit during
somebody else's turn, and it needs a rule for having nowhere to go -- surrounded,
or backed onto water. Also worth checking it cannot retreat *into* a city and
thereby garrison it for free.

**Troll -- "Swampy Friend."** On a swamp tile, spends 90% of its health and its
regeneration for a few turns to make another troll.

Treat this one with the suspicion earned in 4c and 4e. A unit that makes units is
a per-unit multiplier, and every per-unit and per-city multiplier measured so far
has **amplified whoever was already ahead** rather than closing a gap. The
counting ladder makes it worse: Three Trolls spending 90% of a very large health
pool to produce another Three Trolls is an exponent.

**Decided: only a singleton Troll may do it.** Two Trolls and Three Trolls do not
get the option at all, rather than getting a reduced version of it. That kills the
exponent outright instead of trying to price it, and it hands the game something
it has never had -- **a reason to build the small unit**. Every other mechanic in
the game rewards stacking upward, because N creatures on one tile spend one
movement point and that is strictly efficient. This is the first thing that points
the other way, and it is worth more for that than for the troll it makes.

### Measuring

These are unit-level rather than empire-level, so the 18-seed harness will
struggle to separate them individually -- the same limit found in 4c through 4k.
The honest approach is to measure them **as a block**: does a game where the back
half of the tree is worth reaching end sooner than one where it is not? That is
the question the section is actually for, and it is a big enough effect that
eighteen seeds can see it.

## 12. Two requests that fell out of the queue

Both arrived in the same playtest message as five things that did get built -- the
capital crown, beakers in the city readout, the destruction delay, and experience
for razing. These two were never written down and never built. That is a
bookkeeping failure rather than a decision, so they are recorded here properly.

### Auto-build: "auto next" and "auto coin"

Asked for: when a building finishes, a prompt to choose the next thing, with
**auto next** and **auto coin** as standing options so the prompt can be skipped.

**Most of the machinery already exists**, which makes this smaller than it sounds.

- `CityTurnEvents.completed` already reports the turn a city finishes something,
  so the trigger needs no new detection.
- `'coin'` is already a `ProductionItem` kind, and a city set to it already turns
  production into gold. **Auto coin is therefore not a new mechanic at all** -- it
  is a default for what happens when nothing is chosen.

**The question left open at the time was per-city or global.** Per-city is the
better answer: a frontier city turning out units on repeat while the capital is
managed by hand is exactly the case worth having, and a global switch cannot
express it across an empire of a dozen cities in different situations.

Which brings the constraint that actually matters:

**It belongs in the simulation, not the interface.** A standing order resolves
during turn processing, so it has to serialise into a save and replay
identically. That makes it game state, like a unit's `goto` -- which is the
precedent to copy, a standing order stored on the thing it governs. Worth
settling before a line is written, because retrofitting it means touching saves.

**"Next" needs a definition.** Repeat the same item is the honest default for
units and meaningless for buildings, which cannot be built twice. A workable
rule, which doubles as the explanation of what the setting does: repeat it if it
was a unit, otherwise the cheapest structure the city does not have, otherwise
Coin.

**This is not a balance lever.** The game should play out identically whether a
human chose the item or the standing order did. Worth saying plainly, because the
finding in 4c and 4e -- that per-city mechanics amplify a city-count lead -- is
about mechanics and does not apply to a convenience that changes no rule.

The `idle` city overlay already written into ART_PROMPTS.md was drawn for this: a
city sitting on Coin with nothing chosen.

### The Horde Report

Asked for by name, and now specified: **an easy way to see your full current
empire at a glance.** Your own only -- no intelligence on anybody else, since
there are no spying mechanics at this stage and inventing one to feed a screen
would be the tail wagging the dog.

Worth correcting an earlier guess in this file: this is **not** the end-of-turn
summary queued in section 5. That one answers *what happened while you were not
looking*, and is a log of events. This one answers *where do I stand*, and is a
snapshot of state. They are complementary and neither replaces the other.

What it wants to show, all of it derivable from state that already exists:

- **Cities** -- size, what each is building and how many turns are left, food and
  whether any are starving or in disorder, and which is the capital. This is the
  bulk of it and the reason to have it: the information exists today only by
  opening each city in turn.
- **The army** -- unit counts by type, how many are promoted, and which are out
  of supply. `supplyQuality` already computes the last one per unit.
- **The economy** -- gold in hand and per turn, beakers per turn, and what is
  being researched with turns remaining.

Two notes on building it:

- **Read-only, and derived.** Everything above can be computed from `GameState`
  on open. It should store nothing and change nothing, which keeps it out of
  saves entirely and makes it impossible to break a game with.
- **Opened, not pushed.** A screen you choose to look at is ignorable; one that
  appears every turn is a click to dismiss forty times a game. The advisors in
  section 9 are the thing that interrupts, and only for major reasons -- this is
  the one you go and read.

The Kingdom needs its own name for it. Same screen, drier register: the Horde
gets a Report and the Kingdom gets something like a Survey or a Return.

## 13. Disbanding, and a death knight who spends his own side

Two asked for together, and they are the same idea seen from two ends: a unit
you no longer want is worth something if you are willing to be unpleasant about
it.

### Disbanding

There is currently no way to get rid of a unit. A Peon that has founded every
city worth founding, or a Goblin left over from an advance three tiers ago,
costs upkeep forever and can only be disposed of by walking it into something.

The obvious shape: disband where it stands, and disband **in a city** for a
partial refund of its shields, the way most of the genre does it. The second is
the more interesting of the two, because it turns obsolete units into a way of
finishing a building -- and it wants a rate low enough that nobody builds units
in order to melt them. A half refund is the usual answer and is probably right;
anything higher makes a unit a better shield store than a shield is.

Worth settling: whether a disbanding unit gives its **home city** the refund or
whichever city it is standing in, since the second lets an army walk its value
to wherever it is wanted. The first is duller and harder to abuse.

### The death knight's sacrifice

A promotion that heals the death knight by killing one of your own units next to
it. Thematically exact for the faction, and mechanically it is the first thing
in the game that treats your own army as a resource.

Points to settle before building:

- **What it is worth.** Scaling with the sacrificed unit's *remaining* health is
  the honest reading -- a nearly-dead Goblin should not be worth as much as a
  fresh one -- and it also stops the obvious exploit of breeding cheap units as
  batteries. Scaling with the counting ladder needs care for the same reason:
  Ten Orcs are ten orcs, and should heal accordingly rather than count as one.
- **What it teaches.** Nothing. The experience rule already says damage a unit
  did not choose earns nobody anything, and a unit killed by its own side is
  the purest case of that.
- **Whether the AI may use it.** If it can, it needs to not spend a Dragon to
  patch a scratch; if it cannot, the perk is a player-only advantage and the
  balance runs will not see it at all. The second is probably the honest
  starting point, stated rather than left to happen.
- **It needs to be visible.** A unit vanishing from your own line with no
  explanation reads as a bug. The `death-touch` effect already exists and is
  the obvious thing to play on the tile.

Both of these want the disband machinery first: the sacrifice is a disband with
a beneficiary attached, and building it twice would be the usual mistake.

## 14. Two things the map should say for itself — built

**Both are in.** Each of your cities carries a border around the ground it
claims -- one perimeter around the whole fat cross, not a box per tile, and your
own only. The first attempt drew a hairline per worked tile and was wrong twice
over: it vanished into the terrain, and even visible it drew the grid rather
than the shape, which is the thing you need in order to see where a new city
would overlap an old one. The claim is the fat cross rather than the tiles being
worked today, because those move every time a city grows and a border that
shifts with citizen assignment is not a border. A unit fortified or on sentry inside its own city is drawn as a
count on the city rather than on the tile, clicking the tile opens the city, and
the panel lists the garrison with a click to wake each one -- which is the half
that matters, since the drawing change without it would hide units where nobody
could reach them.

### Thin outlines on worked tiles

Every city works a fat cross of tiles and nothing on the map says which. The
consequence is not cosmetic: choosing where to put the next city means guessing
which ground is already spoken for, and the spacing rule in section 8 makes that
guess matter.

A one-pixel border in the owner's colour around each worked tile is enough --
worked tiles are already tracked per city as `workedTiles`, so this is drawing
rather than bookkeeping. Two things to decide:

- **Whose.** Your own only is the safe answer, and consistent with the fog rules:
  drawing an enemy city's worked tiles would say how big it is and which tiles it
  has assigned, which is more than seeing the city tells you.
- **Always, or while founding.** Always is simpler and probably right, but it is
  a lot of lines on a busy map. Worth trying always first and only reaching for
  a toggle if it turns out to be noise.

### A fortified unit should hide inside its city

Right now a unit fortified in a city sits on top of it, so the city is hard to
click and the unit has to be woken by finding it rather than by opening the
place it is standing in. Both halves are the same wrong idea: the unit is the
thing on the tile, when what the player is thinking about is the city.

The shape: a garrisoned unit that is fortified or sentried draws as a small mark
on the city rather than as itself, clicking the tile opens the city, and the
city panel lists what is inside it with a way to wake each one. That last part
is the actual feature -- the drawing change without it just hides the unit
somewhere you cannot reach.

Worth keeping: a garrison you cannot see at all is how a player loses a city
they thought was defended, so the mark has to say *how many* are in there.

## 15. Later

Bigger than the queue above, and none of them blocking.

**A post-game summary that replays the game.** Territory changing hands turn by
turn, cities founded and lost, the score pulling apart. It needs the game to
retain a per-turn record it currently throws away -- city ownership and unit
counts per player would carry most of it, and both are small enough to keep for
three hundred turns. Worth deciding early whether that record is part of the
save, because retrofitting it means old saves can never be replayed.

*Done, as **Watch It Again** on the final screen (`src/sim/history.ts`,
`src/ui/replay.ts`).* It answers the "decide early" question: **the record is in
the save.**
- **What is kept:** one `TurnRecord` each time the calendar turns. It holds each
  side's score, cities, citizens, units and advances, plus every city's owner and
  size. `state.sites` remembers where each city stood, so a razed city can still
  be drawn on the turns it existed.
- **Size:** measured at 27 KB of a 116 KB save at turn 200.
- **Old saves** replay from the turn they were first loaded, and the replay says so.
- **What the replay shows:**
  - the map with each side's land tinted (the city working radius, to the nearest
    city) and cities sized by population;
  - a play and scrub bar;
  - a score chart with a cursor;
  - every city taken or lost, as a list to jump to.
- **Only once the game is over**, because it shows the whole map without fog.
- **The great works** (2026-09-19, asked for after a played game): every folly and
  ending work is kept in `state.landmarks` as it is finished, with the turn, the city
  and whose it was. The replay lists them beside the cities taken and lost, and marks
  the town holding one with a gold pip from that turn on. There is one of each in the
  world, so they are what a game is remembered by; without them the replay was a list
  of towns changing hands.

**A palace.** The capital is currently derived rather than built, which is why
it could be taken by conquering somebody older (fixed, but it shows the shape of
the problem). A palace would make the seat of government a thing you own and can
move at a cost, rather than an accident of founding order.

**More than two factions.** The counting joke is the spine of both current
sides, so a third should not simply be a third set of numbers. Spitballing:
a faction that cannot count past one and compensates with size; a faction whose
advances are all administrative and whose units are all committees; undead who
gain citizens from other people's losses. Each wants its own reason to exist
rather than its own colour.

**Auto-scout**, for the Outrider and for a new Goblin Scout to be added
alongside it. Walks toward unexplored ground on its own and **halts the moment
it sees an enemy or a city**, which is the part that makes it useful rather than
a way to lose a unit unattended. Reuses the standing-order machinery that `goto`
already has, and wants the same Halt action the march does.

*Done, as **Explore** (E), in `src/sim/explore.ts`.* An order any soldier can
take, the way Civ2's was, since the Horde has no scout and a new one wants art.
It steps one tile at a time toward the nearest *reachable* dark edge, checking
for a new enemy or foreign city after every step, so the halt is mid-turn and
not just at the top of one. It never attacks: an occupied tile ahead ends the
order. X, E again, or a move by hand stops it. The AI does not use it; it has
its own frontier search. *The Goblin Scout followed on 2026-09-19:* the Horde's
Outrider, 1/1, 8 health, 3 moves, sight 3, 15 shields, taught by Goblin "Smarts".
`GOBLIN_SCOUT` switches it off for a sweep. Measured 2026-09-19 (108 games an arm): Horde 56–52 without it, 55–53
with it. The tuned set moved one way and the held-out set the other, which is a new
option reshuffling games rather than an effect. It ships.

## 16. Choosing which tiles a city works -- DONE

Citizens are assigned greedily and the player cannot overrule it. That is
tolerable while every tile of a kind is worth the same, and stops being
tolerable the moment the terrain modifiers and land specials land -- at that
point the greedy pick is choosing between things it has no way to weigh, and
choosing wrongly is invisible.

Wants: the fat cross drawn in the city screen with each tile's yield on it,
click to assign or unassign, and the greedy assignment as the default so nobody
who does not care is made to care. Two things follow from that:

- **It has to survive growth.** A hand-assigned tile must not be silently
  reshuffled when the city grows or a citizen starves, or the choice was
  pointless. That means a per-city flag saying "these were chosen" and
  `assignWorkers` filling only the remainder.
- **It has to survive losing the tile.** An enemy standing on a worked tile, or
  taking the city next door, can make a chosen tile unworkable. Falling back to
  the greedy pick for that one citizen is right, but it should say so.

The map border added in section 14 is the other half of this: the border says
which ground is yours to assign, and this says what to do with it.

**Built.** The city screen draws the twenty-one tiles as they sit on the map,
each with its yields and its land special, and clicking one puts a citizen on
it. `chosenTiles` on the city holds the picks; `assignWorkers` lays those down
first and fills the remainder greedily, so the default for a city nobody has
touched is unchanged and absent on every old save.

Both survival rules are implemented and tested. **Growth and starvation** leave
a pick alone, because the picks are re-laid before the greedy fill rather than
being part of what the fill recomputes. **Losing a tile** -- an enemy standing
on it, or a neighbour claiming it -- drops it for as long as that lasts and
*keeps it on the list*, so it comes back when they leave. `tileWorkable` is
shared between the player's picks and the greedy assignment, because two
answers to "may a citizen stand here" is how a hand-picked tile silently stops
working.

Two decisions worth recording:

- **Picking more tiles than there are citizens drops the oldest pick** rather
  than refusing. Refusing means a player at full assignment has to work out
  which tile to release before expressing a preference, which is a puzzle about
  the interface rather than about the city.
- **The gate this section named was already met.** It said the greedy pick
  stops being tolerable "the moment the terrain modifiers and land specials
  land". They landed some time ago, with real yields read by `tileYield` -- but
  all eight specials rendered as the same diamond until the art was wired, so
  the choice existed and was invisible. The art had to come first for this to be
  a fair question to ask a player.

## 17. The settler cost, measured

Two changes landed recently that move the numbers and have not been measured:

- **The AI no longer founds cities into an enemy stack** (section 14 work). A
  clear improvement in play, but it changes what the AI does with settlers.
- **Second-tier gold and science buildings**, which are per-city multipliers --
  the exact class that measured badly in 4c and 4e by amplifying whoever already
  had more cities.
- **Settlers now cost a citizen**, which is the largest of the three. Expansion
  was very nearly free: a city of one could produce settlers forever without
  shrinking, so the only brake on city count was shields and walking time. City
  count is the dominant term in every measurement in this file, so this is the
  first change in a long while that acts directly on it.

The last of those is the one to measure first, and the interesting question is
not whether it slows expansion -- it must -- but **whether it slows the AI more
than the player**, since the AI expands by rule and the player expands by
judgement. If it does, the see-saw in 4i gets worse rather than better.

### What the sweep said

Two arms over the same maps, `SETTLER.costsCitizen` off and on, eighteen seeds
each, then the whole thing repeated on a fresh seed set. AI against AI, which is
worth remembering: it cannot answer the question above about player versus AI,
because there is no player in it.

| | free | costs a citizen | free (fresh) | costs (fresh) |
|---|---|---|---|---|
| peak cities, both sides | 19.33 | 17.44 | 18.22 | 18.39 |
| peak cities, Kingdom | 11.06 | 9.33 | 9.72 | 10.11 |
| population, Horde | 23.83 | 29.89 | 32.00 | 27.78 |
| reached the turn limit | 13/18 | 15/18 | 16/18 | 17/18 |
| wins, Horde | 5 | 3 | 7 | 3 |

**The headline from the first set did not survive the second.** It looked like
the rule cut total expansion by a tenth and took almost all of it out of the
Kingdom, narrowing the gap between the sides on every territorial measure. On
fresh seeds total expansion did not fall at all (+1%), the Kingdom's peak went
*up* rather than down, and the Horde's population fell instead of rising. Every
part of that story reversed sign, so none of it is real.

**What did replicate is the thing dismissed as noise the first time.** The Horde
won less under the rule in both sets, 5 to 3 and then 7 to 3. Pooled over
thirty-six seeds that is twelve wins down to six -- about 2.1 standard
deviations, which is suggestive rather than settled, but it is the only
direction that held across two independent sets.

The likely mechanism is city size. Horde cities are much smaller than Kingdom
ones -- 24 to 32 population against 54 to 58 -- so a flat one-citizen charge is
a far larger share of an orc city, and a city of one or two is gated out of
settlers entirely. A cost expressed in citizens is regressive against whoever
builds small cities.

**The turn limit got slightly worse in both sets**, 13 to 15 and 16 to 17, with
games five to twelve turns longer. Small, but consistent, and pointing the wrong
way for section 4i.

### What to do about it

The rule is still worth having on its own terms: a size-one city producing
settlers forever was an exploit, and expansion being entirely free is not a
thing anyone designed. But it is currently a tax on the side that was already
losing, which is the opposite of what a balance change should do.

Worth trying, in order of how little they disturb:

- **Gate on size rather than charge a citizen** -- only cities of three or more
  may build settlers. Same brake on early runaway expansion, no ongoing charge,
  and it does not scale with how small your cities are.
- **Charge the citizen but make the Horde's settler cheaper in shields**, which
  is the compensation the flavour already suggests -- peons are expendable.
- **Leave it and fix the Horde elsewhere.** Defensible, but it means carrying a
  known regression while looking for the offset.

Whichever, it wants the same two-set treatment. `SETTLER.costsCitizen` exists so
the control arm can be run without editing the rules.

### The size gate, measured: same result, better brake

Option one built and swept the same way, two seed sets, control against
`minCitySize: 3`.

| | set A control | set A gated | set B control | set B gated |
|---|---|---|---|---|
| peak cities, both | 19.33 | 18.17 | 18.22 | 17.78 |
| population, Horde | 23.83 | 30.67 | 32.00 | 21.67 |
| reached the turn limit | 13/18 | 14/18 | 16/18 | 14/18 |
| wins, Horde | 5 | 4 | 7 | 2 |

**As a brake it is the better of the two.** Expansion fell in both sets this time
-- 6% and 2.4% -- where the citizen charge fell 10% and then rose 1%. And it does
not drag on the turn limit: +1 then −2, no direction, against the charge's
consistent worsening.

**But it costs the Horde exactly as much.** Pooled over thirty-six seeds per arm:

| arm | Horde wins |
|---|---|
| no brake | 12 / 36 (33%) |
| citizen charge | 6 / 36 (17%) |
| size-3 gate | 6 / 36 (17%) |

Two different interventions, the same number. That is what makes the mechanism
credible rather than a coincidence: **both brakes are denominated in city size,
and Horde cities are smaller** -- measured directly in section 20, 4.5 to 5.5
citizens against 6.4 to 6.5, so about a quarter to a third smaller. (An earlier
draft here said "about half", read off total population, which is a city-count
gap and not a size gap. A later correction called them "nearly identical", which
was measured off one arm's aggregates and was further wrong. The direct figure
is the one above.) A charge of one citizen is a bigger share of a small city; a
threshold of three citizens takes a small city longer to reach.
Either way the brake binds harder on whoever builds small, and that is the Horde
by design.

### The finding that matters more than either

The control arm is **12 wins in 36 for the Horde**, about two standard
deviations below an even split. The Horde was already losing two games in three
*before any of this was added*. Both attempts then took it to one in six.

So expansion is probably the wrong thing to be tuning. Nothing here has found a
brake that does not land on the weaker side, and the weaker side is weak for
reasons this file has not identified yet. Worth attacking that directly:

- **Where does the Horde actually lose?** Both arms have it peaking at a similar
  city count to the Kingdom (8 against 9--11) but finishing with fewer and with
  half the population. It is not failing to expand -- it is failing to *hold* and
  failing to *grow*. That points at content limits, food, or losing cities back,
  not at settlers.
- **A brake denominated in something other than city size**, if one is still
  wanted. Cost scaling with the number of cities already held would tax the side
  that is running away rather than the side with small cities, which is the
  opposite of both attempts here.

**Set to `minCitySize: 2`**, which closes the degenerate case a
size-one city producing settlers forever without being much of a brake at all,
and leave the balance question to the growth work above.

### Re-checked, and the mechanism went when its premise did

This section's central claim was that both brakes are **denominated in city
size**, and that Horde cities are smaller, so either one binds harder on the
Horde. Two different interventions landing on exactly 6 wins in 36 was treated
as evidence the mechanism was real rather than a coincidence, which was a fair
reading of the numbers at the time.

Section 20's re-check removed the premise: **Horde cities are now the larger
ones.** So the prediction is that the effect should weaken or reverse. Re-run
the same way -- three arms, two seed sets, 108 games each:

| arm | orc wins | vs control | held across both sets | ran to the limit |
|---|---|---|---|---|
| control, size 2, no charge | 56/108 | -- | -- | 2/54, 2/54 |
| size-3 gate | 52/108 | -4 | yes (-1, -3) | 3/54, 2/54 |
| citizen charge | 60/108 | +4 | **no** (-1, +5) | **8/54, 8/54** |

**The halving is gone.** Twelve-to-six became fifty-six-to-fifty-two for the
gate, and the citizen charge does not move the Horde in a consistent direction
at all -- minus one on one seed set, plus five on the other, which is the same
failure to replicate this section originally caught in its own first table.

Horde cities were larger than Kingdom ones in all six arms, 5.27--5.76 against
4.82--5.26. The mechanism was real when it was measured and stopped being real
when the size relationship inverted; nothing about either brake changed.

**What did replicate, and harder.** The citizen charge drags on the turn limit.
This section called that "small, but consistent" at 13/18 to 15/18. It is now
**eight games in fifty-four running to the limit against the control's two**,
with games at 149 turns against 119. That is a serious pull against section 4i,
and it is the reason to leave the charge off -- not the faction balance it was
originally rejected for.

**`minCitySize: 2` stands, for a different reason than it was chosen.** It was
picked as a compromise because the stronger brakes were thought to tax the
losing side. They mostly no longer do -- but they also do not buy anything: the
gate moves peak cities 8.69 to 8.48 and 8.83 to 8.39, which is not a brake worth
four games. The conclusion survives; the argument behind it does not.

## 18. The AI should escort its settlers -- DONE, and the last point of defence stays


It does not. `guardedAt` is the only escort-shaped code in `ai.ts`, and all it
asks is whether something of ours *happens* to be adjacent at the moment of
founding. Nothing arranges a guard, and nothing walks one alongside a settler.
They travel alone, every time.

That is worth fixing on its own, but it is also a **prerequisite** for something
else. Settlers already have `attack: 0`; dropping `defense` to 0 as well, so they
must be escorted the way later Civ games do it, is a tempting rule and currently
a trap. A rule that punishes unescorted settlers punishes whoever cannot escort,
and today that is the AI and only the AI -- a human escorts by habit. It would
land entirely on one side, and the Horde is already the weaker one.

Two more things to settle before that rule, separate from the AI:

- **With `defense: 0` it is not a fight, it is an auto-delete.** `pAttack` is
  `atk / (atk + def)`, so zero defence means every round lands, every time.
- **There is no unit capture**, so a caught settler simply vanishes. Civ softens
  the same rule by handing the settler over; here it would not.

So: escort first, measure, and only then consider taking the last point of
defence away.

**Escorting landed.** `escortDuty` in `ai.ts` sends any soldier within
`ESCORT_RANGE` to walk beside the nearest settler that has nobody with it,
before it considers holding a city or marching. Settlers parked on sentry are
skipped -- an empire that has finished expanding keeps its idle peons at home,
and chaperoning those would slowly turn an army into an honour guard.

Measured over 54 games against a control with the change stashed:

| | settlers alone | escorted |
|---|---|---|
| settlers that never founded | 8.4 | **7.0** |
| cities founded | 19.9 | **20.6** |
| cities at end | 12.3 | 11.8 |
| wins orc-human | 28-26 | 30-24 |
| decided / mean turns | 53/54, 111 | 53/54, 110 |

A sixth fewer settlers thrown away, slightly more cities founded, and the win
split unmoved. Modest, and in the right direction, which is what the change
claimed it would do.

**The prerequisite is now met, and the answer is still no.** The whole reason to
escort first was to find out whether `defense: 0` on settlers could be made fair.
It cannot, and the measurement is why: escorting saves 1.4 settlers a game out of
8.4 lost. The other seven still travel alone at some point, because the soldier
has to be within six tiles and not already needed somewhere. A rule that deletes
an unescorted settler outright would land on those seven, and a human -- who
escorts by habit and by looking at the map -- would lose far fewer. It is the
same asymmetry the section warned about, now with a number on it. Leave settlers
their one point of defence.

## 19. Resettlement: a captured city takes time to become yours -- DONE

Thematically an orc cannot simply move into a human town and carry on. There
should be a period after capture where the old population is leaving and the new
one arriving -- **longer for a larger city**, since there are more people to
move -- during which the place can build **Coin and neutral structures only**,
and **no units at all**.

Three things in the code this has to reckon with:

- **There is already a timer, and it is flat.** Capture sets
  `ruinedUntil = turn + RUIN.turns`, a fixed fifteen turns whatever the size,
  during which nothing grows. Resettlement is a better-motivated version of the
  same idea, so it should almost certainly **replace** that timer rather than run
  a second one beside it. Two overlapping penalties for the same event is how a
  captured city becomes not worth capturing.
- **"Neutral" is thinner than it sounds.** Only two buildings are `faction:
  'both'` -- Barracks and Granary. So in practice the rule reads "Coin, or one of
  two things", which may be the right amount of nothing to do, but is worth
  knowing before it is called a choice.
- **The buildings already standing there are the open question.** Capture
  destroys a few at random and the rest change hands intact, so an orc currently
  inherits a working Chapel of Mild Optimism. The theme says it should not work
  for them. Options: it stops working during resettlement and then does, it stops
  permanently, or it is destroyed on capture. The middle one is the most
  interesting and the easiest to explain.

**Settler capture stays out**, and for the same reason: an orc has no use for a
human settler. It only makes sense in a game where both sides can be the same
kind -- the multiple-factions idea in section 15 -- so it belongs there rather
than here, if anywhere.

**Built, and it steadies the game rather than costing anybody.**

`RESETTLE` is `6 + 1` per citizen, capped at fifteen, read off the size the city
was *sacked down to*. It replaces the flat fifteen rather than running beside it,
so there is still exactly one clock. While it runs: no units at all, buildings
limited to the two shared ones, and the buildings already standing there stop
working -- `workingBuildings` is the new chokepoint, threaded through content,
gold, science, granary, veteran rank, sally bonus, barracks healing and depot
supply. Masonry is the exception, since a wall does not need staffing to be in
the way. Shut buildings charge no upkeep: paying for a building that does nothing
would be a third penalty on one event.

The first numbers I picked were wrong and the sweep is why. `6 + 2` per citizen
capped at twenty *reads* like a reshaping of a flat fifteen and is actually a
lengthening -- a typical captured city runs 14 to 20 turns. Measured in parts:

| arm | orc-human | conquest | turns | retaken |
|---|---|---|---|---|
| control, flat fifteen | 30-24 | 38 | 110 | 1.2 |
| scaled clock only, 6+2 cap 20 | 27-27 | 36 | 115 | 1.3 |
| + build restriction | 24-30 | 30 | 114 | 1.4 |
| + buildings shut | 23-31 | 30 | 114 | 1.4 |
| full rules, 4+1 cap 12 | 26-28 | 38 | 121 | 2.2 |
| **full rules, 6+1 cap 15** | **27-27** | 35 | 111 | 1.7 |

The clock and the build restriction cost about three games each; shutting the
buildings costs one, inside noise -- the thematically nicest part is the cheap
one. `4+1 cap 12` looked close on wins but is structurally worse: turns to 121,
points endings quadrupled, recaptures nearly doubled. That is section 4i's
see-saw coming back, because a short protection window lets cities flip.

**On a held-out seed set the ranking reversed, which is the actual result.**

| | flat fifteen | resettlement |
|---|---|---|
| tuned seeds | 30-24 | 27-27 |
| held-out seeds | 20-34 | 27-27 |
| combined, 108 games | 50-58 (46%) | **54-54 (50%)** |

Resettlement reads 27-27 on both sets while the flat timer swings from 30-24 to
20-34. It is not costing the Horde three games; it is removing a dependence on
the map draw that the flat timer had. Judging this on the tuned set alone would
have got the sign wrong.

**The one cost to watch.** On the held-out set turns rose 107 to 122, captures
7.9 to 9.5, and recaptures 1.2 to 2.1. Protection is the resettlement window, so
shortening it for small cities brings back some of the see-saw section 4i fixed.
It is nowhere near the old symptom -- late captures are 1.2 of 9.5, and no game
approaches the turn limit -- but if it worsens, the move is to decouple the two:
protection is a benefit to the holder rather than a penalty, so a flat protection
window beside a scaled resettlement clock would not be the double penalty this
section warns about.

**Reported from play, and fixed here.** A dragon at turn 238 stood beside an
undefended Duke's Rest and would not go in. The rule was right -- the Kingdom had
retaken the place nine turns earlier and section 4i's protection was doing its
job -- but the refusal did not say for how long, so it read as the game declining
a legal move. It now says: "changed hands too recently -- the new lot are still
moving in, with six turns to go." Under the new clock that same size-2 city waits
eight turns rather than fifteen.

**Settler capture stays out**, as the section said, and for its own reason.

## 20. Why the Horde loses: measured

Eighteen seeds, twice, base game, both sides AI. Every city a player stops
holding left by exactly one of two doors, so counting both says which.

| | orc (A) | human (A) | orc (B) | human (B) |
|---|---|---|---|---|
| cities founded | 11.94 | 11.94 | 11.28 | 12.50 |
| taken from enemy | 5.67 | 7.89 | 6.11 | 7.28 |
| lost to capture | 7.89 | 5.67 | 7.28 | 6.11 |
| avg city size | 4.54 | 6.43 | 5.51 | 6.47 |
| **% turns unhappy** | **31.2** | 20.4 | **33.6** | 20.5 |
| **% turns in disorder** | **30.9** | 20.2 | **33.3** | 20.3 |
| % turns starving | 0.2 | 0.6 | 0.5 | 0.7 |
| units alive | 26.22 | 57.89 | 32.22 | 46.61 |
| advances | 21.83 | 22.50 | 22.17 | 23.11 |

### Expansion was never the problem

**Both sides found the same number of cities** -- 11.94 against 11.94, and 11.28
against 12.50. The Horde is not slower to settle and never was. Every measurement
in section 17 was aimed at a mechanism that does not exist, which is worth
remembering the next time a number looks like it needs a brake.

What differs is what happens afterwards. The Horde **loses more cities than it
takes** and the Kingdom does the reverse, by the same margin, in both sets.

### The root is disorder, and disorder is a trap

The Horde spends **a third of all city-turns in disorder** against the Kingdom's
fifth, consistently. Food is not involved at all -- both sides starve under 1% of
the time.

That matters more than the ratio suggests, because of what disorder does:

```ts
if (city.disorder) return { food: total.food, shields: 0, trade: 0 };
```

**A city in disorder produces no shields.** It therefore cannot build the very
building that would end its disorder. The AI already tries -- `chooseProduction`
reaches for a `contentBonus` building the moment a city riots -- and it can never
finish one, because there is nothing to finish it with. Growth is capped at zero
in the same breath, so the city cannot shrink its way out either. **The only
escape is an empire-wide advance raising the limit for everybody.**

That is a design defect rather than a balance knob, and it is not faction
specific. It simply catches the Horde half again as often.

### Everything else follows from it

- **Half the army.** 26 units against 58, and 32 against 47. A third of your
  cities producing nothing is most of that gap.
- **Smaller cities**, 4.5--5.5 against 6.4--6.5, because disorder caps growth.
- **Fewer advances than the trade would suggest**, since disorder zeroes trade
  as well as shields.

### Two structural asymmetries underneath

Neither is a bug, but both point the same way and neither was deliberate as far
as this file records.

**A Kingdom city defends at more than twice a Horde one, for the same cost.**

| | unit (20 shields) | atk / def | city building | fortified defence |
|---|---|---|---|---|
| Kingdom | footman | 2 / 3 | **Walls x2** (human only) | **9.00** |
| Horde | orc | 3 / 2 | Broken Catapult x1.35 | **4.05** |

Two things compound. The orc trades a point of defence for a point of attack at
equal cost, and **defence multiplies while attack does not** -- fortify x1.5,
terrain, and the city building all apply to defence, where attack gets only a
siege bonus. Then Walls are Kingdom-only at x2 against the Horde's x1.35.

The result inverts the flavour: an orc attacking a Kingdom city wins a round
**25%** of the time, and a footman attacking a Horde city **33%**. The Kingdom is
better at taking cities than the Horde is, at every rung of the ladder -- the
same 25/33 holds for orc_x10 against footman_x10.

**And the Horde pays roughly 1.8x the research for the same rung.**

| | rungs to x10 | beakers |
|---|---|---|
| Horde | x3, x4, x6, x8, x10 | 550 |
| Kingdom | x2, x3, x5, x10 | 301 |

Its whole reachable tree is 2190 beakers against 1801.

### What to do, in order

1. **Fix the disorder trap.** A city that cannot act its way out of a state is a
   dead end wherever it appears. Options: leave a floor of shields during
   disorder so the calming building is reachable; let disorder decay on its own
   after some turns; or let a city in disorder still finish something it had
   already started. This helps both sides and the Horde more, which is exactly
   the shape a fix should have.
2. **Re-measure.** The two structural asymmetries may not need touching at all
   once cities stop freezing solid. Changing three things at once is how the
   last two sweeps ended up unreadable.
3. **Only then** consider Walls, the orc's stat line, or the ladder cost.

### Re-measured against an AI that can march

Section 55 warned that everything here was measured against armies that drifted.
Re-run on two seed sets, 108 games, current code. The **structural** claims are
arithmetic over the data tables and were checked directly rather than simulated.

**The combat asymmetry is exactly as recorded, to two decimal places.**

| | section 20 | now |
|---|---|---|
| Kingdom city, fortified defence | 9.00 | 9.00 |
| Horde city, fortified defence | 4.05 | 4.05 |
| orc attacking a Kingdom city | 25% | 25.0% |
| footman attacking a Horde city | 33% | 33.1% |

A bare city is 40% both ways, so the whole of it is Walls at x2 against the
Broken Catapult at x1.35, exactly as diagnosed.

**The research gap has widened, and nothing in this file records why.** The
counting spine was 550 against 301 beakers; it is now **590 against 301**, the
Horde having picked up an `orc_x2` rung the original list does not mention.
Across the whole reachable tree the drift is larger: 2190 against 1801 then,
**1575 against 1036** now -- from 1.22x to 1.52x.

**But almost every consequence this section drew has gone.**

| | orc then | orc now | human then | human now |
|---|---|---|---|---|
| cities founded | 11.94 / 11.28 | **9.76 / 10.81** | 11.94 / 12.50 | 12.39 / 12.17 |
| taken from enemy | 5.67 / 6.11 | 4.48 / 5.02 | 7.89 / 7.28 | 4.74 / 5.57 |
| lost to capture | 7.89 / 7.28 | 4.74 / 5.57 | 5.67 / 6.11 | 4.48 / 5.02 |
| avg city size | 4.54 / 5.51 | **5.27 / 5.72** | 6.43 / 6.47 | 4.96 / 5.26 |
| % turns in disorder | 30.9 / 33.3 | **13.7 / 14.9** | 20.2 / 20.3 | 6.2 / 7.8 |
| units alive | 26.2 / 32.2 | **19.9 / 19.7** | 57.9 / 46.6 | 20.7 / 25.6 |

- **The army gap is gone.** Twenty-six against fifty-eight was this section's
  most dramatic number. It is now twenty against twenty-one, and twenty against
  twenty-six.
- **The city-size gap has reversed.** Horde cities are now the larger ones.
- **The capture asymmetry has nearly vanished.** The Horde was down 2.22 cities
  a game on the exchange and is now down 0.26 and 0.55. Section 21 and the work
  after it did what this section asked for.
- **Disorder is less than half what it was** on both sides, though the *ratio*
  is worse: 2.2x the Kingdom's rate where it used to be 1.5x.

**And one claim has inverted.** "Both sides found the same number of cities --
the Horde is not slower to settle and never was" was the headline here, and it
is no longer true: 9.76 against 12.39, and 10.81 against 12.17. Both
personalities target six cities, so this is **not** an AI setting and the
mechanism is unidentified. It is recorded as an observation, not explained --
this file has twice explained a number with a mechanism that turned out not to
be running.

### What this does to the sections that cite it

Section 23, section 55 and the dominance change all lean on "the Kingdom is
better at taking and holding cities". **Half of that is now wrong.** Taking is
level. Founding is not -- 9.76 against 12.39 -- and that is where the difference
between the sides now lives.

**Correction, and it was mine.** An earlier draft of this re-check said the
Kingdom holds "12.65 cities against 9.50, a third more". That figure was
`founded + taken - lost` accumulated over a whole game, which is not holdings at
all: it counts churn, so a side that founds and loses the same city repeatedly
scores higher without ever holding more. Measured properly, **mean cities held
through a game is 5.81 against 5.87** -- level. The Kingdom founds a quarter
more cities and ends up holding the same number, because it loses them again.
Where it is genuinely ahead is at the *end*: 5.56 against 5.81 on one seed set
and 5.28 against 6.48 on the other.

The dominance rule is denominated in cities held and fires late, so the
end-of-game figures above are the ones that matter to it: it still favours the
Kingdom and the two games it cost the Horde still stand. But the fix this
section recommends "at source" -- Walls, the orc stat line, the ladder price --
**would not touch it**, because the skew no longer comes from combat. Anyone
reaching for the combat asymmetry to explain a city-count result should check
that first.

## 21. The disorder fix, measured

A rioting city may now work on a building that would calm it, and Placating is
always available as a standing choice, so disorder is a setback rather than a
dead end. Same eighteen seeds, twice, before and after.

| | orc before | orc after | human before | human after |
|---|---|---|---|---|
| % turns in disorder | 31 / 33 | **18 / 18** | 20 / 20 | **12 / 10** |
| population | ~25 | **45.5 / 43.9** | ~57 | 54.2 / 57.8 |
| units alive | 26 / 32 | **35 / 39** | 58 / 47 | 51 / 55 |
| final cities | 5.6 / 6.3 | **6.4 / 6.6** | 8.8 / 7.9 | 7.8 / 8.2 |
| wins | 5 / 7 | **5 / 7** | 13 / 11 | 13 / 11 |
| reached the turn limit | 13/18, 16/18 | **17/18, 18/18** | | |

### It worked, economically

Disorder is down by nearly half on both sides. **Horde population very nearly
doubled**, from about 25 to about 45, and the gap that looked like the whole
problem -- 25 against 57 -- closed to 45 against 54. Units and cities moved the
same way. A third of Horde cities were frozen solid; now they are not.

That was worth doing on its own merits. A city that cannot act its way out of a
state is a defect wherever it appears, and this one was eating a third of one
side's economy.

### It changed nothing about who wins

**The win counts are identical.** Twelve to the Horde in thirty-six, before and
after, seed for seed in both sets.

That is the useful part. Roughly doubling the Horde's economy did not move the
result at all, which rules out the economy as the cause and leaves what section
20 measured underneath it:

- A Kingdom city defends at **9.00** against a Horde city's **4.05**, because
  defence is what multiplies and Walls are Kingdom-only.
- So an orc takes a Kingdom city **25%** of the time and a footman takes a Horde
  city **33%**, at every rung of the ladder.

The Horde now has the material to fight with and still loses, so **the combat
asymmetry is the whole of it**. That is where to go next, and it is now isolated
rather than tangled up with an economy three sizes too small.

### It made the turn limit worse, and that is now urgent

**35 games in 36 reach turn 300**, against 29 before. Nearly every game is
decided on points.

This is the second time the same shape has appeared: the settler sweep in
section 17 found that closing the gap between the sides produced more
stalemates, and this does it again and harder. Two sides that are evenly matched
and both solvent cannot finish each other.

Section 4i has been the oldest open problem in this file for a long time. It is
no longer possible to postpone it: every balance improvement makes it worse,
because a fair fight between two healthy empires is exactly the fight nobody
wins. Whatever is done about it has to make *finishing* easier rather than
making the sides more equal, and the two goals genuinely pull against each other.

### Re-checked: the fix matters more, and every conclusion drawn from it is void

Four arms, two seed sets, the fix switched off through the new `DISORDER`
constant rather than by editing the rule.

| | fix on (A/B) | fix off (A/B) |
|---|---|---|
| orc wins | 29 / 27 | 28 / 22 |
| human wins | 25 / 27 | 26 / 32 |
| orc units | 19.9 / 19.7 | **13.4 / 12.7** |
| human units | 20.7 / 25.6 | 20.0 / 22.9 |
| orc population | 28.0 / 32.3 | 25.4 / 21.8 |
| orc disorder | 13.7% / 14.9% | 20.8% / 19.0% |
| **orc riots lasting 20+ turns** | **0.9% / 0.7%** | **6.6% / 5.1%** |
| human riots lasting 20+ turns | 0.3% / 0.6% | 3.2% / 3.7% |

**The fix is still load-bearing, and by a wider margin than the headline rate
suggests.** Disorder as a share of city-turns only rises by about half without
it, but riots that run past twenty turns -- the trap, as opposed to a setback --
go up **six or seven times**. It is worth about a third of the Horde's army.

**But "it changed nothing about who wins" has reversed.** That was the finding
this section leaned on hardest: twelve wins in thirty-six before and after, seed
for seed. Pooled over 108 games it is now **56-52 with the fix and 50-58
without** -- six games, and the direction held on both seed sets.

The reason is worth stating, because it explains the whole shape of section 55.
When this was measured, thirty-five games in thirty-six ran to turn 300 and were
decided on points, so an economic advantage had nowhere to cash out. Games are
now decided by conquest, where an army a third larger decides fights. **The fix
did not change; what a bigger army is worth changed.**

**So the inference this section is famous for is void, on both of its premises.**
"The Horde now has the material to fight with and still loses, so the combat
asymmetry is the whole of it" required the Horde to lose, and it no longer does
-- 56-52 across 108 games. Section 20's re-check separately found the asymmetry
itself unchanged at 25/33 while the capture exchange went level. A correctly
measured mechanism stopped producing the effect it was blamed for.

**And the urgency is gone.** "35 games in 36 reach turn 300" is now two in
fifty-four. Games without the fix are *shorter*, not longer, because the Horde
collapses faster.

## 22. Section 4i, candidate 1: measured and rejected

"A captured city cannot change hands again for N turns" was the candidate 4i
liked best -- a flat rule rather than a per-city bonus, which is the category
that had failed repeatedly. Built by reusing `ruinedUntil`, which capture
already sets, so the period a city spends clearing rubble is the period it
cannot be taken. Two seed sets, immunity on against off, everything else equal.

| | captures/game | decided before the limit | Horde wins |
|---|---|---|---|
| no immunity | 15.50 / 15.06 | 1/18, 0/18 | 5, 7 |
| immunity | 16.06 / 16.06 | 2/18, 1/18 | 7, 6 |

**It changes nothing.** Captures are identical, slightly higher if anything, in
both sets. Decisiveness moves from one game in thirty-six to three, which is
inside noise on that sample. Wins do not move.

### Why, which is the useful part

4i assumed the see-saw was *the same city* flipping back and forth, and that
stopping the immediate retake would slow the war. It is not that. **The churn is
distributed**: blocked from retaking one city, the army walks to a different one
and takes that instead. Total captures come out the same because the war is not
short of targets.

That retires a whole line of thinking, not just this rule. Anything that makes an
individual city harder to take will be routed around as long as there are other
cities. **Candidate 2 -- "make losing compound" -- is the same shape and should
be expected to fail the same way** unless it attacks the attacker's ability to
keep attacking, rather than the defender's vulnerability.

### The rule is kept, reclassified

It stays in, but as groundwork for the resettlement in section 19 rather than as
a fix for anything. It is thematically right -- a city mid-resettlement has no
functioning government to capture -- it costs nothing measurable, and section 19
wants exactly this window for its other effects. `RUIN.protects` turns it off.

What it is *not* is an answer to 4i.

### What is left

Only **candidate 3: a victory condition that can actually be met.** The evidence
now points there hard. 4i measured that nobody ever comes close to losing -- the
fewest cities either side ever holds averages 3.4 and 4.1 -- and every attempt
since to make the war more decisive has either done nothing or made the sides
more equal and therefore *less* decisive. The game has exactly two endings, total
elimination and the clock, and the first never happens.

A dominance condition converts "effectively decided" into "decided" without
requiring anyone to be wiped out. It is the only candidate that does not depend
on the war becoming something it has repeatedly refused to become.

## 23. Section 4i solved: a victory that can be met

Hold 60% of every city on the map for ten consecutive turns and the game ends.
Two seed sets, on against off, everything else equal.

| | captures <=150 | captures >150 | avg turns | decided before the limit | Horde wins |
|---|---|---|---|---|---|
| control | 7.67 / 7.17 | 8.39 / 8.89 | 295 / 296 | 2/18, 1/18 | 7, 6 |
| dominance | 7.00 / 6.78 | **2.44 / 2.61** | **189 / 181** | **15/18, 16/18** | 4, 5 |

**Three games in thirty-six became thirty-one.** Games run about forty per cent
shorter, and the late-game churn that 4i identified -- "the war gets busier, not
more decisive" -- collapses by seventy per cent, because games now end instead of
grinding on. Captures before turn 150 barely move, which is the right shape: it
does not change how the war is fought, it ends it once it is decided.

This is the first thing tried against 4i that worked, after a flat rule that did
nothing (section 22) and two balance changes that made it worse by making the
sides more equal (sections 17 and 21).

### Why the other candidates could not have worked

4i measured that nobody ever comes close to losing. Every other candidate tried
to make the *war* decisive, and the war refuses: block a retake and the army
takes a different city, improve a side's economy and the sides become more evenly
matched and finish each other less. **The game had two endings and one of them
never happened.** Adding a third that does not require anyone to be wiped out was
the only move left.

### The catch, which is real

**Horde wins fall from 13 in 36 to 9.** About 1.4 standard deviations --
suggestive rather than settled, but it points the same way as everything else and
the mechanism is obvious: the condition is denominated in **cities held**, and
section 20 measured that the Kingdom is better at taking and holding cities than
the Horde is. A victory measured in the thing one side is better at rewards that
side.

That is the same pattern as the settler brakes in section 17, which were
denominated in city size and hurt whoever built small. It is worth stating as a
rule of thumb: **a mechanic denominated in X favours whoever is better at X**, so
choose the denominator deliberately.

The fix is not to abandon the condition -- 3/36 to 31/36 is worth far more than
four games of faction drift -- but to fix the cause at source. Section 20 has it:
a Kingdom city defends at 9.00 against a Horde city's 4.05, so an orc takes a
Kingdom city 25% of the time and a footman takes a Horde city 33%.

### A bonus worth noting

4i also warned that "a game whose result is largely end-state churn cannot be
tuned" -- outcomes were substantially decided by which cities happened to be held
on turn 300, which is why eighteen seeds could never separate two settings.
Games that end when they are decided, seventy per cent fewer late captures, are
games whose results mean something. **Every future measurement in this file gets
easier because of this one.**

## 24. There is no combat asymmetry

Section 20 claimed one, on the strength of this comparison:

> a Kingdom city defends at 9.00 against a Horde city's 4.05, because Walls are
> Kingdom-only at x2 against the Broken Catapult's x1.35

**That table describes a matchup that does not happen.** Played out to the end,
**Walls stand in 0 cities out of 14 and the Catapult in 1.** Neither building is
ever really built, so the multipliers were theory. Raising the Catapult to x2 to
match Walls produced results identical to the control on every metric, in both
seed sets, to two decimal places -- which is what varying a number nothing reads
looks like. It has been put back to 1.35.

Without the buildings, which is the ordinary case, the mirrored stat lines
already balance exactly: orc 3 against a fortified footman at 4.50 takes it 40%
of the time, and footman 2 against a fortified orc at 3.00 takes it 40%.

### And the fortify bonus is not it either

The remaining theory was that defence is simply worth more than attack -- it is
multiplied by fortifying, by terrain and by buildings, where attack is
multiplied by nothing but a siege bonus -- so the faction that trades defence
for attack pays in the weaker currency. Lowering the fortify bonus from 1.5 to
1.25 to test it moved Horde wins from 9 in 36 to 10, with the two seed sets
disagreeing on the direction. Noise.

### What the numbers actually say

| | founded | took | lost | own razed | final |
|---|---|---|---|---|---|
| Horde | **7.67** | 4.39 | 5.06 | 1.11 | 5.89 |
| Kingdom | **11.28** | 5.06 | 4.39 | 3.39 | 8.56 |

**Captures are balanced.** The Horde takes 4.39 and loses 5.06; the Kingdom takes
5.06 and loses 4.39 -- the same numbers mirrored, which is what a fair fight
looks like. The Kingdom actually loses *more* cities to razing.

**The entire gap is founding**, 7.67 against 11.28, and it is there from the
start: by turn 100 it is already 6.17 against 8.00. The Horde finishes below its
expansion target of six while the Kingdom sits at the cap of eight.

It is not the settler gate either. Turning it off narrows the founding gap to
8.17 against 10.00 and Horde wins go *down*, from 4 to 2.

### So the question changes

The Horde does not lose fights and is not held back by a rule anyone has found.
**It fails to expand as far as it is trying to.** Both AI personalities aim at
six cities; one reaches eight and the other stops at six. Where the settlers go,
or why they are not built, is the thing to measure next -- and it is a question
about production and priorities rather than about combat.

Three theories have now been wrong in a row here -- the economy (fixed, changed
nothing), the buildings (never built), the fortify multiplier (noise). The
common thread is that each was reasoned from a table rather than from what a
played game contains. **Check that a mechanic occurs before explaining anything
with it.**

## 25. The Horde stopped at six because it was told to

Section 24 left the question as "why does the Horde found 7.67 cities to the
Kingdom's 11.28". The answer was in the personality table the whole time:
`targetCities: 6`, and production step 2 reads `if (cities + settlers <
targetCities) build a settler`. Six cities, and it stops for good.

The Kingdom has the *same* target. It reaches 8.4 anyway, because it exceeds its
cap by conquest -- six founded plus two taken -- where the Horde's 5.8 is six
founded minus losses. **A symmetric expansion target produces an asymmetric
result the moment the war stops being symmetric.**

Two seed sets, thirty games:

| target | Horde wins | final cities, orc / human |
|---|---|---|
| 6 | 7/30 (23%) | 5.8 / 8.4 and 6.2 / 7.8 |
| **7** | **18/30 (60%)** | 7.9 / 8.2 and 7.7 / 7.6 |
| 8 | 19/30 (63%) | 8.8 / 8.4 and 8.7 / 7.8 |
| 10 | 9/12 (75%) | one set only, plainly overcorrected |

Seven and eight are one game apart over thirty and cannot be separated at this
sample size. Seven is taken because it levels the city counts rather than
tipping them, and because it is the smaller move -- this file already records an
overcorrection from going one step too far on the Kingdom's caution.

### Also measured -- and then withdrawn

The first pass here reported that raising the Horde's `caution` from 0.25
towards the Kingdom's 0.48 **fixed settler production**, 8.67 built to 11.08,
on the reasoning that a reckless AI empties its own garrisons and production
step 1 rebuilds a defender before step 2 ever reaches a settler. Final cities
and wins did not move, which was put down to the cap being the binding
constraint rather than the supply.

**That was one seed set, and it does not replicate.** Re-measured across two
sets at the new cap -- see section 26 -- settler production rises with caution
on one set and falls on the other. The mechanism was a plausible story fitted to
a single sample.

### Five wrong theories, and what they had in common

| theory | outcome |
|---|---|
| the Horde's economy | fixed -- population nearly doubled, wins unchanged |
| Walls and the Broken Catapult | the buildings are never built; the table described nothing |
| the fortify multiplier | noise, the two seed sets disagreed on direction |
| the settler brakes | measured twice, rejected twice |
| the Horde's caution | inert; the "confirmed mechanism" did not replicate |

Every one was reasoned from a table in the source. The answer came from counting
what a played game actually contains -- settlers built against cities founded
against legal sites available -- which killed three of them in a single ten
minute run.

**Explain the thing that is preventing the next step, not the symptom.** The
symptom was "fewer cities"; four of the five theories were plausible stories
about fewer cities. The question that worked was "what stops it founding the
seventh", and that has exactly one answer.

## 26. Caution re-tested at the new cap: inert

Section 25 left caution as a mechanism that worked but was blocked by the
expansion cap. With the cap moved from six to seven, it was worth asking again.
Three levels, two seed sets, thirty games each level.

| caution | set A wins | set B wins | combined |
|---|---|---|---|
| 0.25 (current) | 7/12 | 11/18 | 18/30 |
| 0.35 | 6/12 | 11/18 | 17/30 |
| 0.45 | 7/12 | 11/18 | 18/30 |

**Flat.** Set B returns eleven wins at every level. Final cities barely move
either -- 7.9 / 7.8 / 7.9 on one set, 7.7 / 8.3 / 7.7 on the other.

**And the settler effect does not replicate.** Set A has settler production
rising with caution, 11.42 to 13.83; set B has it falling, 11.06 to 9.67. The
two sets point in opposite directions, which is what a null result looks like
when it has been read off one sample and dressed as a mechanism.

So `caution` stays at 0.25 and is not a lever. The Kingdom's copy of the number
was measured properly and *is* sensitive; that does not make the Horde's copy
sensitive, and assuming it did was the error.

### The withdrawal is the point

Section 25 reported this as "mechanism confirmed, outcome unmoved" and offered a
tidy explanation for why the outcome refused to follow. The explanation was
wrong because there was nothing to explain: the mechanism was noise on one seed
set.

That is a more dangerous failure than the five wrong theories before it, because
those were contradicted by the numbers while this one was *supported* by them --
until it was asked twice. **A mechanism confirmed on one seed set is a
hypothesis, not a finding**, and the tell was there in plain sight: an effect
large enough to matter that nonetheless moved no outcome at all.

One observation kept as unexplained rather than as a result: on set B alone,
Horde units rise from 32 to 42 and Kingdom units fall from 34 to 29 as caution
rises. Monotonic, sizeable, and absent from set A. Recorded so that nobody
including me builds a story on it without checking the other set first.

## 27. Roads and terrain work

Peons and peasants dig holes for a living and currently do nothing with the
ground except stand on it. Roads, and whatever else the terrain modifiers bring,
are the obvious thing for them to be for.

### What the map can and cannot take today

`state.terrain` is a flat array of terrain ids and `state.specials` a parallel
0/1 array, and **nothing writes to either after worldgen** -- every reference in
`sim/` and `ai/` reads. So the map is currently a constant, and the first piece
of terrain work makes it a variable. That is the real change here, more than any
particular improvement.

A road is not a terrain, it is something *on* a terrain, so it wants **a third
parallel array** rather than a new `TerrainId`. Replacing the terrain would lose
what the tile was, and the tile's food, shields, defence and blend all still
have to come from underneath.

Consequences worth knowing before starting:

- **It changes the save.** The map is currently reproducible from its seed,
  which is why saves are small. Anything that edits tiles has to be stored
  tile-by-tile, or as a diff against the generated map. The second is smaller
  and is what the README already promises: "map stored as seed + diffs".
- **It changes pathfinding.** `terrainMoveCost` is read in four places in
  `movement.ts` and in the pathfinder. A road that costs less to enter has to be
  consulted everywhere terrain currently is, and the AI's routing has to notice
  roads or it will walk beside them.
- **It gives the fog something new to hide.** Whether an enemy's roads are
  visible on explored-but-unseen ground is a real question, and the answer
  should match how cities are already treated.

Worth doing in the order: the overlay array and the save format first, then
movement cost, then trade, then anything that changes the tile's yield. The
first two are the parts that are hard to change later.

## 28. A separate settler unit

The peon is both the worker and the settler, and section 27 gives it a second
job it cannot do at the same time as the first. Splitting them is the obvious
answer, and it is more entangled than it looks.

`settler: true` is read in **eight places** outside the unit table -- the AI's
garrison count, its expansion count, its production choice, its unit dispatch,
the interface's Found City button, the city's own garrison check, and the
minimum-city-size gate. Each of those means something slightly different by
"settler":

- the garrison counts want "cannot fight", which is really `attack === 0`
- the expansion counts want "will become a city"
- the size gate wants "costs the city something to send"

Splitting the unit without splitting those meanings is how a worker ends up
counting toward the expansion target, or a settler ends up garrisoning a city.
**Give the flags the meanings the call sites actually want first**, then add the
unit; the reverse order will produce a fortnight of small strange bugs.

Also worth settling:

- **What the peon keeps.** If it stops founding cities, the joke in its blurb --
  "Digs holes. Occasionally a city happens." -- stops being true, and that joke
  is the reason the unit is called a peon.
- **What it costs.** A settler that costs more than the current 20 shields
  changes expansion rates, which section 25 just finished measuring; expect to
  re-measure `targetCities` afterwards, because the two numbers are coupled.
- **Whether the AI needs both.** It currently builds settlers by one rule and
  everything else by another. A worker has no rule at all yet, and an AI that
  never builds one makes roads a player-only advantage -- which is the same trap
  as section 18's escorts, where a rule the AI cannot follow lands entirely on
  one side.

## 29. The points ending cannot express a tie

`checkElimination` sorts the survivors by score and takes the first:

```ts
const ranked = [...survivors].sort((a, b) => playerScore(b) - playerScore(a));
state.winner = ranked[0].id;
```

`Array.sort` is stable, so on an exact tie `ranked[0]` is **whoever comes first
in player order** -- the Horde, always -- and the game then logs that they are
"declared ahead on points". They are not. It is the one line in the game that
can state something false.

**Measured over thirty-six games: no exact tie occurred**, the closest being four
points. Two of the three endings do not involve scores at all, and dominance now
takes 78% of games, so points endings are only 7 in 36 to begin with. This is a
correctness problem rather than a frequency one -- and a human playing
deliberately to the limit will reach it far sooner than two AIs did.

### Where a draw would have to live

`winner: number | null` has no room for one, because **`null` already means
"still playing"** and is read that way in twelve places. So a draw needs either

- a separate `over` flag, with those twelve reads becoming `!isOver(state)`; or
- `winner` widened to carry a draw, which changes every read rather than twelve.

The first is the smaller change and the one to take. It also leaves `winner`
meaning exactly what it says, which the second does not.

### And what a draw should be

Worth deciding rather than defaulting:

- **A genuine draw**, ending with nobody winning. Fits the game's own opinion of
  the points ending, which it already describes as satisfying nobody, and is
  the funniest of the options.
- **Broken on something secondary** -- cities held, or population -- which keeps
  every game producing a winner at the cost of the joke.

A tie screen is prompted in ART_PROMPTS. It is deliberately **one picture rather
than one per faction**: conquest and points have a side that is winning them,
and a draw is the only ending where both sides have to be in the frame.

## 30. Section 11, first slice: built, and unmeasurable

Magical resistance, and two advances off the back of the tree that make magical
damage leave something behind -- **Setting Things Alight** (burning) and **The
Cold Shoulder** (slowed). Both `faction: 'both'`, both requiring Insanity, which
is where section 11 wanted them.

Also, section 11's own warning about freezing taken seriously: it said a unit
that cannot act is *"strictly better than damage and historically the thing that
breaks a strategy game"*. The groundwork had implemented frozen as `moves = 0`,
so it now halves movement with a floor of one -- otherwise a one-move unit is
frozen in place for the duration, which is exactly the failure being warned
about.

### It cannot be measured, and the reason is a defect

Both arms came out **identical to two decimal places** on turns, cities and
wins. The cause:

| | orc | human |
|---|---|---|
| magic units ever built, per game | **0.00** | **0.00** |
| magic units alive at the end | 0.00 | 0.00 |
| advances that unlock them, held | 0.94 | 1.22 |

**The AI never builds a death knight, a dragon or a mage.** Not rarely -- never,
in eighteen games, while holding the advances that unlock them. So resistance
protects nobody, magical damage never happens, and neither spell can fire.

That is the third time a mechanic has been explained before checking that it
occurs -- after the walls in section 24 and the caution in section 26. The rule
written down after the second time was *check that a mechanic occurs before
explaining anything with it*, and it should have been applied **before building
this**, not after.

The feature itself is correct and tested: eleven tests cover the advances, the
resistance, and that an axe carries no spell. A human player who builds a dragon
will get all of it. What cannot be claimed is that it does anything to a game
between two AIs.

### The defect is worth more than the feature

The dragon is the strongest unit in the game -- attack 10, defence 6, four
movement, and it flies -- and the AI has never once built one. Production step 4
sorts the attackers by attack and takes the first it can afford, so a dragon
should be the obvious pick the moment `full-of-fire` lands. Something between
those two facts is wrong, and until it is fixed:

- the back half of the tree buys the AI nothing, which is the whole complaint
  section 11 exists to answer;
- every remaining item in section 11 that touches a magical unit is equally
  unmeasurable, so **this wants fixing before the rest of the section is built**;
- and the AI is fighting every war with goblins and footmen while holding the
  advances for better.

Worth checking first: whether step 4 is ever reached at all, given steps 1 and 2
now return a defender or a settler far more often with `targetCities` at seven.

## 31. The joke ate the game

Section 30 asked why the AI never builds a dragon. It is not a bug in the
chooser. The chooser is right.

| | attack | defence | hp | cost | attack per shield |
|---|---|---|---|---|---|
| Four Orcs | 12 | 8 | 48 | 80 | 0.15 |
| **Dragon** | **10** | **6** | **25** | **90** | **0.11** |
| Three Trolls | 15 | 9 | 45 | 105 | 0.14 |
| **Two Death Knights** | **12** | **6** | **30** | **110** | **0.11** |
| Ten Orcs | 30 | 20 | 120 | 200 | 0.15 |

A dragon is weaker than four orcs, frailer than four orcs, and costs more than
four orcs. There is no situation in which building one is correct. The same is
true of every mage, death knight and ogre on the list -- the counting ladder
sits at 0.14-0.15 attack per shield and the specials sit at 0.11.

### Why it is worse than the table looks

The ladder multiplies **attack and health together**. Ten Orcs is ten times the
damage *and* ten times the hit points for ten times the price, and two
quantities multiplied is a square: a stack twice the size wins roughly four
times as hard, not twice. Cost is linear, effectiveness is quadratic.

Nothing priced linearly can ever compete with that, which means the specials
were never going to be built no matter what was hung off them. **This is why
section 11 measured as inert, and it would have made every later item in
section 11 inert too.**

The gag -- that N orcs on one tile is strictly efficient -- turns out to be
*too* true. It is the correct answer to every question in the game, and it has
quietly turned the entire right-hand half of the tech tree into scenery.

### The proposal on the table

From the design conversation: attacks are answered -- **a defender strikes
back** -- **advanced units may strike more than once**, and **ranged attackers
are not struck back at all**. Plus the sanity check that gives it its shape: an
ogre should not lose to a footman, nor a knight to a goblin, unless it was
nearly dead already.

That is not decoration, it is the counter to the square law, for a reason worth
writing down:

- **Extra attacks multiply damage without multiplying health.** This is the
  only shape of bonus the ladder cannot copy, because the ladder buys both at
  once and this buys one.
- **Ranged units taking no answering blow removes their health from the
  equation entirely.** Their worth stops depending on the quantity the ladder is
  good at, so an axethrower becomes a different thing rather than a worse orc.
- **A tough unit shrugging off a weak one** means defence has to stop trading
  proportionally somewhere -- some floor or threshold -- and a threshold is
  exactly what a linear ladder cannot buy its way past.

Each of the three attacks the same weakness from a different side, which is
promising, and is also three separate mechanics that want measuring one at a
time rather than as a bundle.

**Nothing else in section 11 should be built until this is settled.** Clubs and
perks hung on units that are never built are three more inert features, and the
lesson from sections 24, 26 and 30 is that this gets checked first.

## 32. Losses, and what Civilization actually does

Two changes, and then the reason neither is enough on its own.

**A count unit fights with what it has left.** `aliveCount` reads the health bar
and reports survivors: Ten Orcs at half health is Five Orcs, swings like five,
holds like five, and the badge on the map shows `5` in red rather than the `10`
that set out. **A singleton never degrades** -- a dragon on its last legs
breathes the same fire, because there is only ever one of it.

**Odds are recomputed every round.** They were computed once before the fight
and reused, so losses could not bite inside a battle -- a stack fought at full
strength down to its last hit point. That single line is what made the first
version of this measure as nothing at all.

### What it bought

Duels, 400 runs each, attacker's win rate:

| | before | after |
|---|---|---|
| Dragon attacks Four Orcs | 1% | **20%** |
| Four Orcs attacks Dragon | 97% | **81%** |
| Two Ogres attacks Three Footmen | 62% | 72% |
| Dragon attacks Ten Orcs | 0% | 0% |

Real movement, right direction, nowhere near enough -- and across full games it
is close to inert, because **the AI buys on the type's paper stats** and on
paper a dragon is still worse than four orcs at a higher price. Wins went 6-9
to 5-10 and specials built stayed at 0.00.

### What Civilization does, and why it cannot have our problem

From Civ4's combat rules and the Civ3 probability derivation:

- **Strength is multiplied by current HP over maximum.** Civ4 has done exactly
  the losses idea since 2005, and applies it to every unit rather than only to
  stacks.
- **Per round, the attacker wins with `R/(1+R)` where `R = A/D`** -- which is
  `A/(A+D)`, algebraically the same as ours. That part already matched.
- **Damage per round is `floor(20*(3A+D)/(3D+A))`, floored at 6 and capped at
  60.** Ours is a function of *maximum health* and ignores strength entirely.
  This is the real gap: in Civ4 a stronger unit hits harder *and* takes less,
  which compounds, so quality kills quickly instead of grinding.
- **First strikes** are free rounds in which only one side does damage -- which
  is the "ranged attackers are not struck back" idea, already in the game it
  came from.
- **Withdrawal** lets a losing *attacker* retreat at its pre-final-round health.
  That is "Better Part of Valour" from section 11, near enough exactly.

Three of the four things proposed in this conversation turn out to be things
Civ4 already does. That is a good sign for all three.

**And the fourth thing is the one that matters most: every Civ4 unit has 100
hit points.** Strength is the only axis that varies. Civ3 is the same within a
narrow veteran band. The Civ3 derivation shows why that is not an accident --
win probability compounds over *both* the strength ratio and the hit point
counts, so a system where one number raises both is exponential in that number.

Our ladder raises both. Ten Orcs is ten times the damage and ten times the
health for ten times the price, and the two multiply. **That is the root, and
nothing bolted on beside it will fix it.**

### The fork

- **(a) Flatten health.** Count scales attack and defence; health stays at the
  base creature's. Kills the square law at the root and makes the original joke
  *sharper* -- a ten-stack is terrifying and no harder to kill than one orc, so
  losing it is the catastrophe the design document always said it was. Biggest
  change to the feel of the game.
- **(b) Health scales as the square root of count.** Ten Orcs gets 3.2x health
  and 10x attack. Keeps a stack meaningfully tough while dropping the exponent
  from 2 to about 1.5.
- **(c) Price the count superlinearly** and leave the stats alone. Honest, but
  it makes the top of the ladder unaffordable, which retires the joke rather
  than fixing it.
- **(d) Adopt Civ4's damage formula** so strength decides how hard blows land.
  Wanted regardless, and helps quality -- but on its own it does not remove the
  exponent.

**(a) or (b), plus (d), plus the specials repriced against whichever is chosen.**
Then first strikes and withdrawal, measured one at a time.

## 33. Flat health: the duels are fixed, the game is not

Health no longer scales with the count. Ten Orcs have ten orcs' attack, ten
orcs' defence, ten orcs' price, and **one orc's health**. Two supporting
changes fell out of it:

- **Execution is measured in shields.** `canExecute` used health as a stand-in
  for how big a thing was, which only worked while health scaled. Without the
  change a Death Knight could delete Ten Orcs, which is the exact case the
  guard exists to prevent.
- **The paladin heal still scales with the count**, deliberately. It is a share
  of the *patient's* health bar, and "one paladin patches you up halfway, two
  finish the job" is a designed mechanic that never had anything to do with how
  tough the healer was.

Four tests had to be rewritten rather than repaired. One of them required
`bigHits > smallHits * 4` -- it was pinning the bug down as though it were a
rule, and had been passing happily for months.

### Duels, 300 runs each

| attacker vs defender | health scaled | flat health |
|---|---|---|
| Dragon vs Four Orcs | 23% | **98%** |
| Dragon vs Ten Orcs | 0% | **64%** |
| Four Orcs vs Dragon | 84% | **2%** |
| Ten Orcs vs Dragon | 100% | **37%** |
| Death Knight vs Four Orcs | 0% | 44% |
| Ogre vs Three Footmen | 1% | 69% |

That is the target hit almost exactly: a dragon beats four orcs comfortably, and
ten orcs against a dragon is a real fight rather than a formality.

### And in a real game it made things worse

| | health scaled | flat health |
|---|---|---|
| cities, orc/human | 7.61 / 9.72 | **6.00 / 10.78** |
| wins, orc/human | 5 / 10 | **3 / 10** |
| specials built | 0.00 | **0.00** |

**Still zero specials.** The reason is the same one section 30 found and it has
not been addressed yet: production step 4 sorts the available attackers by raw
`attack` and takes the dearest it can afford. Ten Orcs has attack 30 and a
dragon has attack 10, so the AI still reaches for the stack -- except a stack is
now a 200-shield unit with twelve hit points, which is terrible value. **The
chooser is not merely missing the specials, it is now actively buying the worst
thing on the list.**

And the Horde suffers most, because the Horde is the side whose personality
leans on the counting ladder hardest.

So flat health is correct and insufficient. The next piece is not another combat
mechanic -- it is **teaching the AI what a unit is worth**, on some measure that
accounts for health and price rather than reading `attack` alone. Nothing else
in sections 11 or 32 can be measured until the AI will buy the units involved.

## 34. Teaching the AI what a unit is worth

One sort key. Production step 4 ranked candidates by raw `attack` and took the
dearest it could afford; it now ranks by **`attack * hp / cost`**, and step 1
ranks defenders by `defense * hp / cost` in place of `defense / cost`.

Sorting on attack was defensible only while health scaled with the group, when
attack stood in for everything. After section 33 it was actively harmful: Ten
Orcs is attack 30 with twelve hit points for two hundred shields, and it still
topped an attack-ordered list. The AI was not merely failing to notice the
dragons, it was buying the worst thing available.

Ties break towards the larger group on purpose. Every stat now scales linearly,
so one orc and Ten Orcs are worth exactly the same per shield -- but upkeep is
charged per *unit* rather than per orc, and a group holds one tile and spends
one movement point. That efficiency is the whole reason the ladder exists and
it never shows up in the value figure.

### Measured, 18 seeds

| | sorted by attack | valued |
|---|---|---|
| **specials built per game** | **0.00** | **48.11** |
| units built per game | 386.00 | 231.89 |
| x4+ ladder units | 15.28 | 6.33 |
| games decided | 13/18 | **18/18** |
| turns | 171.89 | 146.22 |
| cities, orc/human | 6.00 / 10.78 | 11.56 / 5.06 |
| wins, orc/human | 3 / 10 | **17 / 1** |

Most built, before: goblin 172.8, footman 114.6, peon 25.1, orc 20.7.
Most built, after: **troll 34.9, goblin 27.2, ogre 25.3, dragon 22.8, knight 19.0.**

**The back half of the tech tree is in the game for the first time.** Dragons,
ogres and trolls are built by the dozen where the count was previously zero, the
army is a third smaller and considerably better, and every single game now
reaches a decision instead of five in eighteen timing out.

### And the balance has flipped violently

17-1 to the Horde, from 3-10 against. This is a *different* problem and a much
better one: it is no longer a broken mechanism, it is an uncalibrated roster.

The Horde's specials are simply better buys than the Kingdom's -- a troll
regenerates, and an ogre and a dragon both return about 2.8 attack-health per
shield against a knight's 1.75. Nobody ever noticed, because until this commit
not one of them had ever been built and every fight in the game's history was
goblins against footmen.

**Next: reprice both rosters against the value measure**, now that there is
finally a measure to price them against, and re-check on a fresh seed set.

## 35. Repricing both rosters

Section 34 left the mechanism working and the rosters uncalibrated: the Horde
won 17-1 because its specials were simply the better buys, and nobody had ever
noticed because until that commit none of them had ever been built.

Six changes, aimed at the top of each roster rather than spread across it:

| unit | change | value before | after |
|---|---|---|---|
| Ogre | cost 50 → 62 | 2.80 | 2.26 |
| Dragon | cost 90 → 110 | 2.78 | 2.27 |
| Troll | cost 35 → 42 | 2.14 | 1.79 |
| Death Knight | cost 55 → 48 | 1.64 | 1.88 |
| Knight | hp 14 → 16 | 1.75 | 2.00 |
| Mage | cost 55 → 45 | 1.31 | 1.60 |

Value is `attack * hp / cost`, the same measure the AI now buys on. The troll is
deliberately below the band because it heals at twice the rate and that never
shows up in the figure; the death knight and the mage went *down* in price
because both were priced as heavyweights and fought like middleweights, so
neither was ever picked even after the AI learned to value units properly.

### Result, tuned on one seed set and judged on another

| | tuning set | fresh set |
|---|---|---|
| wins before, orc/human | 17 / 1 | 13 / 2 |
| **wins after, orc/human** | **9 / 6** | **10 / 5** |
| cities before | 11.56 / 5.06 | 10.78 / 5.78 |
| cities after | 8.72 / 8.11 | 10.06 / 8.17 |
| turns | 146 → 164 | 151 → 165 |
| games decided | 18/18 → 15/18 | 15/18 → 15/18 |

The fresh set moved the same way as the tuning set, which is the check that
matters -- this is a real effect and not a fit to eighteen maps. The Kingdom now
fields its best unit in numbers (paladins 21-23 a game, up from nothing) and the
city counts are within a city of each other on the tuning set.

**Two things it did not fix.**

- **The Horde still wins about 63% across the 36 games.** Better than 88%, not
  parity.
- **Decisiveness slipped**, from 18/18 to 15/18 on the tuning set, because games
  now run about 18 turns longer. Section 23 worked hard for that number and it
  should not be quietly given back.

The next lever is probably not more unit pricing. `targetCities` was set to 7
for the Horde in section 25, to rescue a Horde that was *losing* -- under a
combat model that no longer exists. The city counts say expansion, not combat,
is now carrying the remaining gap.

## 36. The Horde no longer needs rescuing

`targetCities` was set to 7 for the Horde in section 25, when six cities meant
being beaten to the land and losing 77% of its games. That number was measured
against a game where a stack bought damage and health together and the AI
reached for the biggest one it could afford. Sections 33 and 34 removed both.

Re-measured across three seed sets, 54 games:

| orc `targetCities` | wins, orc-human | cities | turns | decided |
|---|---|---|---|---|
| **6** | **25 - 24** | 7.5 / 8.1 | 148 | 49/54 |
| 7 | 32 - 16 | 9.4 / 7.7 | 157 | 48/54 |

Six is level -- one game apart over fifty-four -- and its games run about nine
turns shorter for the same decisiveness. Seven is now a 67% advantage. **The
rescue became a handicap on the other side the moment the Horde could field a
dragon instead of fifty goblins.**

### Two notes on method

The individual seed sets returned **7-11, 11-5 and 7-8** for the same setting.
Any one of them on its own would have argued something different -- one says the
Kingdom is comfortably ahead, the next says the Horde is. Eighteen seeds is not
enough to read a four-game swing, and this is the clearest illustration of it so
far in this file.

Second: three separate runs of this sweep were thrown away before this one,
because concurrent processes appended to the same output file and `npm test`
picked the diagnostic up and ran it a second time in parallel. The arms
interleaved and rows could not be attributed to seed sets. **A measurement you
cannot attribute is not a weak measurement, it is not one at all**, and the only
safe thing to do with it is delete it.

### Where that leaves the balance

Across sections 30 to 36 the Horde has gone 3-10, then 17-1, then 9-6, and now
25-24 over 54 games. The mechanism is sound and the rosters are calibrated. What
is *not* yet established is whether any of it holds up against a human, since
every one of these numbers comes from two AIs playing each other -- and the AI
buys on a formula that a person will happily ignore.

## 37. The magic block, re-measured: live, and marginal

Section 30 recorded the magic block as **unmeasurable** -- both arms byte-identical,
because no mage, death knight or dragon had ever been built. Sections 33 and 34
changed that, so the measurement was redone: two arms, two seed sets, 72 games,
with the control neutering `applySpellEffects` and zeroing the three
`magicResist` values.

| | magic on | control |
|---|---|---|
| magic units built (6000 / 31337) | 7.00 / 15.94 | 7.61 / 15.28 |
| spell advances held, of 4 | 2.44 / 3.00 | 2.44 / 3.00 |
| **burns per game** | **1.50 / 5.17** | 0.00 / 0.00 |
| **freezes per game** | **0.56 / 2.94** | 0.00 / 0.00 |
| wins, orc-human | 7-11 / 11-5 | 8-10 / 10-5 |
| turns | 135.89 / 163.78 | 137.00 / 163.11 |
| cities | 6.61/8.39, 9.17/7.78 | 6.67/8.39, 9.17/7.83 |

**It is no longer inert. It is marginal.** The spells fire -- the control's flat
zeroes confirm the arm is isolating the right thing -- but a game contains
roughly three burns and under two freezes across 150 turns and several hundred
combats, and nothing downstream moves. Wins differ by one game per set, which
section 36 established is well inside the swing of an eighteen-seed set.

That is a *better* result than section 30's, because it is a real number rather
than an absence. It is not a good one.

### Why it is rare, and what that implies for the rest of section 11

A spell needs three things to coincide: a magical attacker (7-16 of the ~230
units built), its owner holding one of two advances that cost 165 and 180 and
sit behind Insanity, and a fight happening. The advances land late, and the
units are a small minority even now that they get built at all.

**Any enhancement gated on a late advance and a rare unit will measure the same
way.** That is worth knowing before building confuse, three ogre clubs and three
perks: on this evidence they will each fire a handful of times a game and change
nothing measurable. They may still be worth building as texture -- a game is not
only its win rate -- but they should not be sold as a fix for anything.

### And the premise has partly expired

Section 11 exists because *"a game that has not been won by turn 200 has nothing
left to do but walk units at each other."* That was true when it was written.
Games now finish at 136-164 turns with 33 of 36 decided, and the fix came from
sections 23, 33 and 34 rather than from giving the tree somewhere to go.

So the anti-stalemate argument for section 11 is largely spent. The flavour
argument is not, and the confuse mechanic in particular is interesting on its
own terms. Worth deciding which of those is being bought before building it.

## 38. The AI had never used an ability

`useAbility` was called from `main.ts` and nowhere else. Not rarely -- **never**.
Every archer, axethrower, ballista and mage the AI has ever built walked up and
swung, and since section 34 taught it to value units properly it was buying
ballistas enthusiastically: attack 8 makes one the Kingdom's best purchase on
paper, and it is a twelve-health unit with a defence of one.

Ranged units already could not be struck back -- that was built, and
`fireAtRange` says so. The gap was entirely on the AI's side.

### Three attempts, and two wrong theories

**`fireIfPossible` and `takeAim`.** Shoot whatever is at reach, ranked by worth
over remaining health; otherwise step to a tile at exactly reach with nothing
closer, since reach is an *exact* distance and a unit that simply marches at the
enemy walks through its own firing position. Result: **18-16 became 12-20.**

**Wrong theory 1: the disarm asymmetry.** The Horde's only ranged unit throws
its axe and drops to a quarter strength; the Kingdom's three keep theirs; and
`resupply` had no AI caller either. All true, all verified in the source, and
all irrelevant -- adding a restock produced an arm **byte-identical to the
previous run**, because the code path never executed. That is the fourth time in
this file a result has been explained by a mechanism nobody checked *occurs*.

**What was actually happening**, once instrumented:

| | Horde | Kingdom |
|---|---|---|
| ranged units built | **0.00** | 19.6 |
| ranged attacks fired | **0.00** | **87.4** |

The Horde never builds an axethrower, because at 1.60 it is the worst combat buy
it has -- behind ogre 2.26, dragon 2.27, death knight 1.88 and a plain orc 1.80.
So teaching both sides to shoot handed the Kingdom eighty-seven free attacks a
game and the Horde nothing. **Same shape as sections 31 and 34: a mechanic is
inert because the units carrying it are never bought.**

**Wrong theory 2: `RANGED_EDGE = 1.4`.** `worth` is built from attack, health
and price and none of those can see "strikes without being struck back", so
reach was folded in. At 1.4 it put a ballista at 2.99 and every other ranged
unit level with the best melee in the game:

| | control | edge 1.4 |
|---|---|---|
| ranged built | 18 / 20 | **161 / 134** |
| melee built | 133 / 186 | 100 / 104 |
| decided | 18/18 | 13/18 |

An eighth of the army became two thirds. `worth` can see reach now but still
cannot see *fragility*, so nothing pushed back.

### Where it landed

`RANGED_EDGE` at 1.15, and **the axe is retrievable** -- a thrower that spends a
turn not throwing wanders over and picks it up, so it throws every other turn
rather than once per game. A single throw was priced for a unit with three times
the health this one has; flat health and the one-way disarm landed on the same
creature in the same week.

| | control | reach 1.15 + retrievable axe |
|---|---|---|
| wins, both sets | 18-16 | **15-15** |
| ranged survival | 31% / 19% | **45% / 32%** |
| ranged built | 18 / 20 | 93 / 105 |
| **games decided** | **34/36** | **30/36** |
| turns | 136 / 164 | 156 / 168 |

Ranged units are finally used and they survive, and the win split is level. **It
costs decisiveness**: 34/36 down to 30/36, with games about fifteen turns
longer, and section 23 worked hard for that number.

**Untested hypothesis for why:** `fireAtRange` deliberately cannot take a city,
so an army that is 44% ranged is worse at finishing a war than one that is 8%.
That is a guess with a plausible mechanism and nothing more -- which, given the
two wrong theories above, is exactly the point at which this file should stop
and go and measure rather than carry on reasoning.

## 39. Skirmishers, artillery, and three designs waiting on a decision

Sections 30, 31, 34, 37 and 38 all found the same thing in different clothes: a
mechanic is inert when the units carrying it are never bought. So this section
records the designs *and* what each one needs from `worth` before it can work.

### Built: first strike

Archers and axethrowers are no longer artillery. They close like anything else
and land free rounds at the start of a fight -- Civ4's first strikes, netted, so
two units that both strike first simply fight. Reach is now only on the mage and
the ballista, which is what stops an army half made of units that cannot enter a
city, and section 38 measured a third of all sieges being exactly that.

**The axe leaves the hand during the first strike**, which is both the joke and
now the mechanic: it fights the rest of the exchange bare-handed and fetches the
axe back a couple of turns later.

And a rule nothing in the suite had ever stated: **a ballista sees one tile and
shoots two.** A lone one is blind to everything it is allowed to hit and needs a
unit standing forward to spot for it. Found by accident, pinned by test.

### Measured, and it did not work

| | built per game |
|---|---|
| Horde axethrower | **0.00** |
| Kingdom ballista | **111.39** |

First strike did not get the axethrower bought. It sits at 1.86 against an ogre
at 2.26 and a dragon at 2.27, and it cannot win the garrison slot either, where
it is ranked on a defence of one. **`RANGED_EDGE` has now failed its stated
purpose twice** -- it never produced a single axethrower at any value -- while
taking the Kingdom from ten ballistas a game to a hundred and eleven.

The Horde's problem is not the multiplier. It is that its roster has two
excellent heavy units and the chooser takes the best it can afford.

### Three designs on the table

**Ammunition, for both artillery pieces.** The Goblin Catapult carries a fixed
number of goblins and throws them; goblins or orcs, singly or in groups, can be
*informed of their new job* to reload it. The ballista carries a fixed number of
missiles, and an archer can spend two turns making one, or it returns to a city
to restock.

This is worth building as **one mechanic, not three**: the axethrower's single
axe is already `ammo: 1` with a self-fetch, and the two artillery pieces are the
same idea with a different count and a different way of reloading. It also fixes
the ballista problem structurally rather than by tuning -- a hundred and eleven
ballistas cannot all be kept in missiles.

**Note for `worth`:** finite ammunition makes a unit *worse*, and the chooser
cannot see it. Without a term for it the AI will keep buying ballistas it cannot
feed. This is the same trap as reach and first strike, and it is now predictable
enough to write down in advance.

**The death knight takes health rather than giving it.** Choose one unit, take
half its health, restore twice that to another. The donor must be above half or
it dies -- buyer beware.

**Note on scale:** this idea is worth less than it was a week ago. Health used to
scale with the group, so a Ten Orcs was a 120-point battery. Flat health
compressed every creature in the game into a range of 8 to 25, so the difference
between draining a goblin and draining a dragon is 10 against 25, not 10 against
120. Still a real choice, but not the dramatic one it would have been, and worth
knowing before it is priced.

**A Goblin Catapult for the Horde.** Note `catapult` is already a *building* id
-- the Broken Catapult -- so the unit needs its own.

## 40. Ammunition, and the reason every number in this file is a cliff

Artillery is the only thing in the game that hits without being hit back and can
keep doing it forever, and the chooser rated a ballista the Kingdom's best
purchase on exactly that basis: a hundred and eleven a game. **Ammunition is the
structural answer** -- a hundred and eleven ballistas cannot all be kept in
missiles -- rather than another constant to tune.

Five bolts, then a reload. In the field the archery line hands one over at the
cost of its whole turn; a battery needs a tail, and the tail is paid in turns. A
city fills the magazine outright. `worth` prices it as a duty cycle,
`ammo / (ammo + reload)`, shipped in the same commit as the mechanic.

It also let `RANGED_EDGE` come back on. On its own reach was poison because
nothing pushed back against a unit that could shoot forever; a magazine is that
push-back, so the two can finally be priced against each other.

### And then the actual finding

Sweeping the magazine, on two seed sets:

| magazine | ballista `worth` | built per game |
|---|---|---|
| 3 | 1.84 | **0.5** |
| 5 | 2.04 | **5.3** |
| 8 | 2.15 | **93.7** |

**A 17% change in value moves production by two orders of magnitude.** The
Kingdom's list runs paladin 2.06, knight 2.00, archer 1.86 -- so at 1.84 the
ballista is fourth and never built, at 2.04 it is second and built five times, at
2.15 it is first and built ninety-three times.

**Production step 4 is winner-take-all.** It sorts by value and takes the single
best thing it can afford, so what matters is never a unit's value -- only
whether it *crosses* another unit in the ranking. Which explains, at last, every
strange result in sections 38 to 40:

- `RANGED_EDGE` at 1.05 and 1.15 producing byte-identical games. No crossing.
- 1.4 taking ranged from an eighth of the army to two thirds. One crossing.
- Adding ammunition taking ballistas from eleven to 0.7. One crossing, downward.
- The Horde never building an axethrower at any value, because an ogre and a
  dragon sit permanently above it.

**Every constant in this file is a cliff edge rather than a dial**, and a good
deal of the tuning recorded here was really an attempt to land a value in a gap
between two other values. That is why the numbers kept coming out as 0 or 111
and never as something in between.

### What to do about it

The fix is not a better constant, it is a chooser that builds a **mixture**.
Options, roughly in order of how principled they are:

- **Role quotas.** An army wants some of each thing; build whatever it is
  shortest of. Most like a real 4X, most work.
- **Weighted choice.** Pick among the affordable candidates in proportion to
  worth rather than taking the maximum. Cheap, and turns every cliff into a
  slope immediately.
- **A cap per type**, as a share of the army. Crude, but it would have stopped
  a hundred and eleven ballistas on its own.

An army of one unit type is also simply worse -- it is why the Kingdom fielded
a hundred ballistas and had nothing left to storm a city with. **This should be
fixed before any further unit is priced**, because until it is, every price is
being chosen against a ranking rather than against the game.

## 41. Weighted choice: the cliff becomes a slope, and a shortlist that was noise

Section 40 found that production was winner-take-all -- it sorted by value and
took the single best affordable unit, so a unit's value never mattered, only
whether it *crossed* another unit in the ranking. Candidates are now drawn in
proportion to `worth ** 4` instead.

### It worked, and the proof is the same sweep

Ballistas built, sweeping the magazine over the same seeds:

| magazine | winner-take-all | weighted |
|---|---|---|
| 3 | 0.5 | **7.7** |
| 5 | 5.3 | **10.5** |
| 8 | 93.7 | **18.4** |

Two orders of magnitude of step function became a smooth, proportionate climb.
**Every constant in this file is now a dial rather than a cliff edge.**

And the finding that came free: **the axethrower is built at last**, 17 to 26 a
game, having been 0.00 at every value of every multiplier tried in sections 38
to 40. It never needed to beat the ogre and the dragon. It needed the chooser to
stop giving everything to first place. The whole `RANGED_EDGE` saga was solving
a problem that did not exist.

Both sides now field seven or eight kinds of fighter, against effectively two to
four before.

### The shortlist: proposed, measured, and dropped

Weighting across everything affordable taxes whoever has the worse floor, and
the Horde's is worse -- a goblin at 1.0 and a sapper at 1.2 against a Kingdom
footman at 1.2 and an archer at 1.86. On the tuning seeds the Horde lost 9-24.
So candidates were restricted to the best few, which is what a person does
anyway.

On the tuning seeds a shortlist of six looked like the answer: **16-14**, near
level, against 9-24 without.

On two seed sets that had never been used, it **inverted**:

| | 6000 / 31337 | 77000 / 91234 |
|---|---|---|
| no shortlist | 9-24 | **13-16** |
| shortlist 6 | **16-14** | 11-21 |

The shortlist was a fit to two seed sets, chosen against numbers that swing by
five wins per set. **Dropped.** Plain weighted choice ships; the extra concept
does not.

Two process notes worth as much as the result:

- The confirmation run existed only because section 36 established the ±5 swing,
  and it killed a change that was one commit from shipping. This is the first
  time in this file that a held-out seed set has actually vetoed something.
- The control arm in that run was **mislabelled**. `git stash` removed only the
  uncommitted shortlist, so what ran as "winner-take-all" was really "weighted,
  no shortlist". It was caught by noticing the Horde fielding eight kinds and
  twenty axethrowers -- numbers winner-take-all cannot produce. **Reading the
  composition, not just the win column, is what caught it.**

## 42. The Goblin Catapult: it works, and it does not matter

The Horde's answer to the ballista, off Underground Smarts. Five goblins in the
hopper, attack 7, and like all artillery it cannot take a city. The reload is the
whole difference between the two pieces: the Kingdom's is fed by people who make
missiles, and this one is fed by the missiles.

**A sacrifice loads the whole group**, so Three Goblins is three shots. That is
the first use the counting ladder has ever had other than fighting, and it is
the part of this worth keeping.

Only creatures marked `expendable` go in -- goblins and orcs. A rule rather than
a price threshold, so nothing can ever work out that a dragon is cheap enough to
fire at a wall.

### Measured

| | catapults/game | artillery alive | of those dry | wins orc-human | decided |
|---|---|---|---|---|---|
| no catapult | 0.0 | 3.8 | 0.03 | 11-19 | 30/36 |
| hopper 3 | 3.0 | 6.2 | 0.12 | 10-19 | 29/36 |
| hopper 5 | **4.7** | 6.0 | 0.14 | 10-18 | 28/36 |

**It is built, it stays loaded, and it changes nothing.** Dry catapults run at
0.1 a game, so the goblins reliably volunteer -- the sacrifice reload works
exactly as intended. The win split does not move at any setting.

That is a fine outcome and it should be reported as what it is: **a texture
feature**. It gives the Horde a siege train, gives the ladder a second purpose,
and tells a good joke. It is not a balance fix and should not be recorded as
one.

The hopper went from three to five as a **parity correction rather than a buff**.
Three was picked out of the air and quietly made the Horde's artillery the
weaker piece -- 1.81 against the ballista's 2.04, which under weighted choice is
the difference between fifth on the list and near the top. Matching the
magazines removes an asymmetry that was never intended.

### The outstanding question is elsewhere

Across every recent measurement the Kingdom leads: 10-18 here, and base 6000 in
particular returns 3-12, 4-12 and 4-9 across three separate arms while base
77000 returns 7-7 and 6-9. That is a persistent lean plus a large per-map
effect, and no unit added in sections 38 to 42 has touched it.

**Worth attacking directly rather than through another unit.** The Kingdom's
roster is deeper in the useful middle -- archer, knight, footman, ballista all
land between 1.8 and 2.1 -- while the Horde's splits into two excellent heavies
and a weak floor. Weighted choice buys across the whole list, so depth in the
middle is now worth more than a good top end, and the Horde has the wrong shape.

## 43. Art that has arrived ahead of the code

Processed and live:

- **The three standing orders** -- coin, beakers, calm. The build list has had
  slots held open for these since section 39; they now fill.
- **The Goblin Catapult** -- sprite, attack animation and hurt sheet. It needed
  adding to `CREATURES` in the pipeline, which is a hardcoded list, exactly like
  the tech and building lists were in section 39. **Third time.** Anything added
  to `src/model/units.ts` needs adding there too or its art is silently skipped.
- **`goblin-toss`**, a six-frame effect strip, now wired as the catapult's
  projectile.

### Two things waiting on code

**The three ogre clubs.** `ogre-fiery_attack`, `ogre-exploding_attack` and
`ogre-quake_attack` are processed and sitting in `public/units/`. The units do
not exist -- they are section 11's club variants, still unbuilt. The art is
ready whenever they are.

**The axe throw has nowhere to play.** `PROJECTILES` is only read for the
`ranged` ability, and the axethrower stopped being artillery in section 39 -- it
closes and throws the axe as its opening blow. So its entry was dead code and
has been removed. The animation and the sound are both still in the game and
still good; re-homing them needs an effect to fire from `resolveCombat` when a
first strike lands, which nothing currently does. Worth doing: it is the most
visible mechanic in the game with no visual at all.

## 44. The clubs, and a correction to section 37

Section 11's three clubs, built as promotion choices gated on an advance. They
differ in *who* they catch rather than how hard they hit, which is what makes
choosing between them a decision rather than a ranking.

### Measured, and the gate that nearly made them pointless

| | clubs taken/game | spread |
|---|---|---|
| advance unlisted | 2.1 / **0.2** | uneven; exploding never taken on one set |
| **advance prioritised** | **4.3 / 3.1** | fiery 1.4/0.9, exploding 1.6/1.0, quake 1.3/1.2 |

`club-improvement` was not on the Horde's research list, so it was only ever
picked up by the cheapest-thing fallback -- late, and on one seed set
essentially never. **The whole ogre line was reachable in principle and reached
almost never**, which is section 37's prediction landing exactly: an enhancement
gated on a late advance and a rare unit fires a handful of times a game.

With the advance on the list the clubs are taken three to four times a game and
all three appear in roughly equal numbers. The win split does not move -- 10-19
against 9-20 -- so like the Goblin Catapult this is **texture rather than
balance**, and should be recorded as such.

Two things were caught by inspection rather than measurement, which is a change
from most of this file:

- The AI would never have taken a club at all. Its taste list holds all six
  general perks and rank stops at three, so the fallback that reaches a club is
  never reached. Spotted before the first measurement rather than after it.
- A fixed preference order would have given every ogre in the game the same
  club. The choice is drawn at random among the three instead -- the promotion
  equivalent of section 40's winner-take-all problem.

### Section 37 is superseded

Section 37 concluded the magic block was **live but marginal**: burns at 1.50
and 5.17 a game, "roughly three burns and under two freezes across 150 turns",
and nothing downstream moving.

**Burns now run 24 to 47 a game.** Nothing was done to the magic block. What
changed is section 41: weighted choice means mages, death knights and dragons
are actually built, so the spells that were waiting on them now fire five to ten
times as often.

That verdict should not be trusted as written. It was correct about the game it
was measured in, and that game no longer exists -- which is worth noting as a
general hazard of this file, since **every conclusion here is conditional on the
version of the AI that produced it.** Section 36's `targetCities` finding was
overturned the same way, by the combat model changing underneath it.

## 45. Advisors, and two levers that make disorder survivable

Section 9 had twelve finished portraits, a full brief in `docs/advisor_bible.md`
-- role, appearance, personality and a sample line each -- and **not one line of
code**. It was the largest gap in the project between what was drawn and what
was playable.

### The three pieces

**An empire divides its trade three ways.** Coin, study and keeping people calm,
in twelfths, starting perfectly even, and you cannot raise one without lowering
another. Trade was previously split two ways by a `taxRate` fixed at 4 that had
no interface at all.

Spending on calm raises what a city will put up with, and is deliberately
measured against the trade the *tiles produce* rather than the trade collected,
because collection is zero during disorder. A rule reading the collected figure
would do nothing at the one moment anybody wants it to. The city in a riot is
not gathering that money; the empire is spending on it regardless, which is what
buying your way out of a riot means.

**Rush-buying during disorder was already allowed**, and never had been blocked
-- `rushBlocked` never looked at it. Three tests now pin that down so it cannot
quietly acquire a check later. What cannot be rushed is a standing choice like
Placating, which has no cost to pay.

Between them these are the two ways out of a riot that do not require an advance
to turn up for unrelated reasons, which section 21 measured as most of the gap
between the two sides.

**Twelve advisors.** Each has an ordered list of concerns, and **the order is
the character**: the Knight-Marshal checks for enemies before he checks for
walls, because he would always rather attack than build. They are not experts
and they do not agree -- the Paladin distrusts the mages the Archmage keeps
asking for, and the Death Knight considers your goblins expendable, using the
same flag the Goblin Catapult loads itself with.

### Three details worth keeping

- The situation is gathered **once** and handed to all six, so two advisors
  cannot disagree about the facts. They may only disagree about what to do.
- It reads the viewer's own player only. An advisor alarmed about an enemy the
  viewer has not found would be a fog-of-war leak with a face on it.
- Idle lines are chosen **by turn rather than at random**, so opening the panel
  twice in one turn cannot get two opinions out of the same person.

And a `count` helper, because an advisor who says "1 cities" stops sounding like
a person immediately. Nineteen lines went through it.

### What this does not do

The advisors are read-only and the AI does not consult them, so they touch
nothing.

**The trade split did, and this section originally claimed otherwise. See
section 47 for the correction and the measurement.**

## 46. Advisors that move while they talk

Section 9 asked for advisors "using the animation the game already has rather
than anything new". The still portraits are in and wired; the talking cycles are
drawn and not yet processed.

**What is sitting in `art_src/advisors/Talking Cycles/`:** twelve sheets, one
per advisor, each 512x2064.

### What the implementation has to deal with

- **They are vertical strips.** Every strip the pipeline slices today is
  horizontal -- the Goblin Catapult's attack is four frames from 2064x512, and
  these are the same four frames from 512x2064. `slice_strip` will need to know
  which way round it is looking, rather than assuming.
- **Four frames of 512x516**, not 512x512: 2064 does not divide by four evenly
  at 512, and the existing slicer already handles the horizontal case the same
  way. Worth confirming rather than assuming, since a one-pixel drift per frame
  is exactly the kind of thing that looks like bad art rather than bad maths.
- **Two filenames do not match their ids.** `Ogre talking.jpg` is the Ogre
  Quartermaster and `Troll talking.jpg` is the Troll Headhunter. The aliased
  pass added for the portraits already exists for precisely this and just needs
  a second map.
- **The Blademaster may want redrawing.** Flagged in the design conversation;
  check his cycle against his portrait before wiring the set, since a mismatch
  between the still and the animation is more noticeable than either being
  slightly off on its own.

### The shape it wants: ask one, and let the others interrupt

The panel shows six advisors at once, which is the right shape for "six people
who disagree" and the wrong shape for animation -- six looping faces is a lot of
movement for a screen somebody is trying to read.

**Resolved: you ask one.** Click an advisor and they animate and answer. The
others may then reply, but only if they *disagree*, which is the part that makes
this worth building rather than a hover effect:

- It gives the animation a reason to start and a moment to stop, so nothing
  loops in the corner of the eye.
- **It turns the panel from six opinions into an argument**, which is what the
  characters were written for. The Paladin distrusting the mages the Archmage
  just asked for is already in the writing; this is the shape that lets him say
  so out loud.
- It is the first thing in the game where the advisors relate to each other
  rather than to the empire, so `Concern` will need a notion of who a line
  contradicts -- probably a tag on the concern rather than pairwise rules
  between advisors, which would be thirty-odd relationships to maintain.

That means a GUI change, so it is deliberately **not** an immediate piece of
work. The stills are wired and the cycles are drawn; this is the design they are
waiting on rather than a blocker for anything already shipped.

### The argument is built. The animation is not.

Split deliberately: the *mechanic* needed no art, so it went first and the
talking cycles can follow whenever the slicer learns to read a vertical strip.

`Concern` gained `about?: Topic` and `AdvisorDef` gained `retorts`. **Topics
rather than pairwise rules**, exactly as this section predicted: six people who
each disagree with two or three others is thirty-odd relationships to write and
maintain, and every new advisor multiplies it. A topic is one word on the line
and one word on whoever objects, and it survives the cast changing.

Only advisors whose *current* line is contested are clickable, so the panel
never invites a click that produces nothing. Asking one closes anybody else's
argument, so only one is running at a time, and asking again puts it away.

**A test caught the obvious failure mode before it shipped**: retorts written
for topics no line is tagged with, which are jokes that can never be heard. Four
of the six I wrote were unreachable. Two got their lines tagged -- `war` on both
military advisors, `the-little-ones` on the Death Knight calling the rank and
file expendable, which is the one thing the Goblin Overseer will fight about --
and the rest were deleted. The test now fails if anybody writes a retort about a
subject nobody raises.

Still to do: the talking cycles themselves. Vertical strips of 512x2064, four
frames of 512x516, two filenames that do not match their ids, and the
Blademaster possibly wanting a redraw. All still true, all still art plumbing.

### Done, 2026-09-22

All twelve cycles are wired (`tools/prepare_art.py` `process_talking`,
`src/ui/talking.ts`):

- **Both ways round.** Nine sheets are a column of frames and three a row;
  `grid_of` already read either, so the strip builder only needed a size.
- **Matched to the still by body,** the way unit sheets are, so a face does not
  jump a size larger the moment it speaks.
- **Three were drawn closer in than their stills** -- the Blademaster's face cut
  at the chest, the Ogre Quartermaster's single head, and the Goblin Overseer a
  little. Jeremy's read of it: each is a crop of the same picture, so it should
  be put back into that picture. `inset_talking` finds where the first frame sits
  in the still (a coarse search for scale and place, then a fine one) and pastes
  every frame back in with a feathered edge. The Blademaster keeps his shoulders,
  and the Quartermaster's other head goes on eating while the first one talks. No
  redraw needed after all.
- **Each frame is cut from its own cell,** so a crop window that reaches past
  its frame picks up nothing rather than a sliver of the next pose. That applied
  to every unit sheet too; all 58 were re-checked against their sprites.
- **Only while somebody speaks.** Ask one and their face moves for about as long
  as the line takes to read; then each who objects takes a turn. The talks do the
  same with the case for and the case against. Nothing loops.

## 47. A default nobody adjusts is not a default, it is a rule

Section 45 said of the three-way trade split: *"the AI still leaves it on even,
so every measurement in sections 30 to 44 stands unchanged."*

That was wrong, and it is the most expensive thing written in this file.

The reasoning was "the AI does not touch the new control, therefore nothing
changed". But **the default moved**. Before the split there was no calm heading
at all and `taxRate: 4` meant 40% coin and 60% study. After it, every player --
the AI included -- sat permanently on 33/33/33, and `contentLimit` began
granting luxury contentment to every city in the game.

| | `taxRate 4`, no calm | even split, AI stuck on it |
|---|---|---|
| wins, orc-human | 10-19 | **4-29** |
| advances held, both sides | 52.5 / 53.1 | **44.4 / 40.5** |
| turns | 163 / 172 | 138 / 144 |

**The Horde went from 34% of games to 12%**, the largest single balance swing
recorded here, in a commit whose own message said it touched nothing.

### The fix, and what it restores

The AI now sets its own split each turn. The policy is deliberately dull: two
parts calm per rioting city and one per restless one, capped, with everything
else going to study at roughly the two-to-one study/coin ratio the game had
before there was a third heading.

| | AI stuck on even | **AI manages rates** | `taxRate 4` |
|---|---|---|---|
| wins, orc-human | 4-29 | **8-20** | 10-19 |
| advances held | 44.4 / 40.5 | **53.1 / 52.9** | 52.5 / 53.1 |
| rioting city-turns | 6.4% / 9.9% | **8.1% / 9.8%** | 10.1% / 9.4% |

Research is back to baseline and the win split is back inside the +/-5 per-set
swing section 36 established. Rioting sits *below* where it was before any of
this, so the calm heading earns its place rather than merely paying for itself.

### The lesson, which is not the one it looks like

The obvious reading is "measure everything". The sharper one is about **what
counts as a change**.

A new setting whose default differs from the old fixed behaviour is a balance
change *even when nobody touches the setting* -- and it is the most dangerous
kind, because the commit adding it is naturally written as though it added a
choice rather than as though it moved a number. Every previous mistake in this
file was explaining a result with a mechanism nobody checked occurred. This one
was the reverse: **a mechanism that occurred, in a commit that said it would
not**.

The check that would have caught it is small: whenever a default is introduced,
ask what the behaviour was *before* there was anything to default, and whether
those two are the same. Here they were not, and nothing in the change made that
visible.

## 48. The last three perks, and a mage doing two things at once

Mostly Volatile, Better Part of Valour and Swampy Friend, each hung off an
advance that was previously a dead end -- which is what section 11 exists for.

### Both of section 11's open questions, settled

**Does a saved sapper detonate on the blow it survived?** No, and not by a
special case: a sapper only goes off when it *dies*, and this one did not. The
reprieve sits in `applyDamage` rather than the combat loop, so it covers every
way a unit can be killed -- an exchange, somebody else's blast, or a fire.

**Better Part of Valour could never have fired as written.** "Retreats when it
fails to kill what it attacked" has no case: `resolveCombat` runs until one side
is dead, so an attacker either wins or dies. The only reading that can happen is
Civ4's withdrawal, which section 32 had already recorded -- a *losing* attacker
breaks off instead of dying. Caught by a test rather than by a measurement three
arms later, which is the first time in this file that has happened.

Rebuilding it exposed an assumption baked into the losing branch: it destroyed
the attacker **unconditionally**, because until now losing was dying. A unit
that gets away is the first exception in the game and was being buried on its
way out.

### Measured as a block, which is what section 11 asked for

| | control | three perks |
|---|---|---|
| perks held at end | 0.00 | **2.72 / 3.72** |
| **lone trolls alive** | 2.17 / 2.56 | **3.94 / 3.67** |
| wins, orc-human | 8-20 | 9-18 |
| decided | 28/36 | 27/36 |

They are taken, Swampy Friend visibly works -- lone trolls up about 60% -- and
**nothing measurable changes**. Texture, exactly as section 37 predicted for
anything gated on a late advance and a rare unit. Recorded as such rather than
dressed up.

### And a bug found by playing, not by measuring

A mage holding both Setting Things Alight and The Cold Shoulder left its target
**burning and frozen at the same time**. It is magic, but that is not a thing
that happens to anybody.

Two fixes, and the second matters more than the first:

- **Opposites cancel**, in `applyStatus` rather than in the spell that causes
  it, so anything applying either condition later gets it for free. Cold douses
  a fire; fire thaws ice; whichever lands last wins.
- **One spell per blow.** Left to mutual exclusion alone, whichever line ran
  second would always win, and the other advance would become worthless to
  anyone holding both -- a worse bug than the reported one for being invisible.
  Alternated on the turn rather than rolled for, deliberately: this runs on
  every blow in the game, and drawing from the seeded stream would shift
  everything downstream to answer a question that does not need randomness.

Worth noting how it was found. Sections 30 to 47 are almost entirely things
measurement caught. This one, the build prompt and the camera were all found by
somebody playing the game for a few minutes, and none of the 350 tests would
ever have caught any of them.

## 49. The Kingdom lean, measured: there is not one

Section 42 recorded a persistent Kingdom lead and diagnosed it as roster shape --
the Kingdom deep in the useful middle, the Horde two excellent heavies over a
weak floor, with weighted choice rewarding depth.

**That diagnosis has expired.** Measured now:

| | top | units at or above 1.80 | floor |
|---|---|---|---|
| Horde | **2.27** | **6 of 9** | 1.00 |
| Kingdom | 2.06 | 5 of 7 | 0.53 |

The Goblin Catapult landed at 2.01 and the three perks filled in behind it. The
Horde now has the higher top *and* more units in the good band, and the
Kingdom's floor is the worse of the two.

### And the lead itself is noise

Fifty-four games, three seed sets, each game run to the game's own ending:

| | orc-human | decided before the limit |
|---|---|---|
| base 6000 | 10-8 | 15/18 |
| base 31337 | 9-9 | 13/18 |
| base 77000 | 5-13 | 13/18 |
| **total** | **24-30 (44%)** | **41/54 (76%)** |

Forty-four per cent across fifty-four games, with per-set results of 10-8, 9-9
and 5-13 -- three different stories from one build. That is the +/-5 swing
section 36 measured, not a lean. **Nothing here needs fixing, and repricing the
Horde would have shifted a balance that is currently fine.**

### Two corrections to this file

**Every diagnostic written in sections 30 to 48 capped games at turn 260.** The
game's limit is 300 and it has a points ending at that boundary, so a dominance
win at turn 280 was being counted as a stall. Section 23's figure means *decided
before the limit*, which is a different question from the one those diagnostics
were answering.

In the event it barely mattered -- 74% capped against 76% uncapped -- so the
error was real and the conclusions drawn from it were roughly right anyway.
Worth recording precisely because that is the least useful kind of mistake:
one that would have gone on producing plausible numbers indefinitely.

**Section 23 achieved 31/36, which is 86%, not 94%.** Quoted wrongly earlier in
this session. The real comparison is 86% then against 76% now -- a modest
decline rather than the collapse it was described as.

### What the endings actually look like

conquest **2**, dominance **39**, points **13**, out of fifty-four.

**Conquest is all but extinct**: two games in fifty-four end by one side being
wiped out. Almost every decisive game is a dominance win, and a quarter go to
points. Whether that is a problem is a design question rather than a balance one
-- the dominance rule was added in section 23 precisely because conquest almost
never happened, so this is that fix working. But a 4X where nobody is ever
actually conquered is worth noticing, and nothing in this file has looked at it.

The stalled games sit at 56% of cities against a 60% threshold -- 10/8, 8/9,
7/7, 6/6. Genuinely deadlocked, evenly matched empires. Lowering the threshold
would convert them, but 55% is a thin claim to the word dominance, and the
points ending exists for exactly this case.

## 50. Nobody is ever conquered

Two games in fifty-four end with a side wiped out. Every other decisive game is
a dominance win, and a quarter go to points. **Conquest is effectively not a
route to victory**, and nothing in this file has examined why.

### It is not that the fighting is gentle

| | |
|---|---|
| captures | 12.6 a game |
| peak cities per side | 9.72 |
| lowest after turn 100 | 6.29 |
| **average fall from peak** | **37%** |
| sides driven to one city or fewer | **3 of 108** |
| sides wiped out | **1 of 108** |

Cities change hands constantly and empires lose a *third* of their territory.
Then it stops. The troughs cluster hard at five, six and seven cities: almost
nobody reaches the last stretch, and the three that do are exceptions rather
than the tail of a distribution.

So the question is not "why is there no fighting" -- there is plenty of it. It
is **why the last third of an empire is unreachable**.

### Candidates, none of them checked

- **Supply, most likely.** Section 4h made units fight weakly far from their own
  cities, and it was the first lever in this file that worked. An offensive
  pushing into enemy territory therefore gets weaker exactly as it goes deeper,
  which is a self-limiting war by construction. If this is the cause, conquest
  being unreachable is a *designed* consequence rather than a fault.
- **Re-expansion.** 2.8 cities founded after turn 100 a game. Real, but far too
  small on its own to explain a floor at six.
- **The defender concentrates.** A shrinking empire has shorter lines and more
  units per city, so it gets harder to beat as it loses -- the mirror image of
  the attacker's problem above.

**Check supply first, and check it by measuring.** Does attacker strength at the
moment of capture fall with distance from the attacker's nearest city, across
those 680 captures? That is a question the existing data can answer, and the
answer decides whether there is anything here to fix at all.

### And it may not be a fault

Section 23 added the dominance rule *because* conquest almost never happened.
Two in fifty-four is that fix working as designed, and a game that ends when one
side is clearly winning is better than one that grinds on to a wipe-out.

The open question is whether this game wants conquest **reachable but rare** or
**absent**. Right now it is absent, and that was never decided -- it was
inherited from supply doing its job. Worth deciding on purpose rather than by
accident.

### A note on measuring it

The first two attempts both answered the wrong question. A plain minimum city
count reads nought for everybody on turn one, and one for everybody the moment
they found their first city. Both produced a figure identical across all
fifty-four games -- and **a metric that returns the same constant for every seed
is a broken measurement, not a finding.**

The first was caught only because it contradicted the ending counts already in
section 49; the second should have been caught faster for the same reason.
Keeping a known-good number beside a new one is the cheapest error check
available here, and it has now caught three separate mistakes -- this, the
mislabelled control arm in section 41, and the default that moved in section 47.

## 51. Supply is the reason, measured

Section 50 named the test: does attacker strength at the moment of capture fall
with distance from home? Instrumented across 12,113 attacks in fifty-four games:

| distance from own nearest city | fights | won | supply | attacks on cities | won |
|---|---|---|---|---|---|
| 0-2 | 6,294 | **73%** | 0.56 | 403 | 63% |
| 3-4 | 2,814 | 72% | 0.56 | 273 | 57% |
| 5-6 | 1,472 | 67% | 0.34 | 56 | 45% |
| 7-9 | 991 | 60% | **0.06** | 33 | 39% |
| 10+ | 542 | **45%** | **0.00** | 30 | 47% |

**Confirmed.** Supply quality collapses from 0.56 to nothing across the bands
and the win rate falls with it, 73% to 45%. Section 4h's rule is doing exactly
what it was built to do.

### But the sharper number is the one nobody asked for

Look at the fight counts rather than the percentages. **6,294 attacks happen
within two tiles of home and 542 happen beyond ten.** For attacks on *cities*
the split is starker still: 676 of 795 -- **eighty-five per cent** -- happen
within four tiles of the attacker's own nearest city.

So there are two effects and only one of them was predicted:

1. **Deep attacks are weaker.** The predicted one, and real.
2. **Deep attacks barely happen.** Far larger, and unaccounted for.

An army that will not walk more than four tiles from its own territory cannot
conquer anybody, whatever its win rate would have been when it got there.

### Which raises the question this should have started with

Capturing a city *should* extend the supply chain -- the captured city becomes
yours, your nearest-city distance drops, and the front advances. That is the
mechanism by which a war of conquest is supposed to roll forward.

It plainly is not happening. **The likely culprit is section 4j's ruin:** a
captured city is sacked for fifteen turns, and if a ruined city does not join
the supply chain then conquest cannot compound. Every city you take leaves your
army exactly as unsupplied as it was before taking it, for fifteen turns, by
which time it has been pushed back.

That is a guess with a plausible mechanism and nothing more. **Check whether
`supplyChain` includes ruined cities** before believing a word of it -- it is a
single read of one function, and this file has a long history of explaining
results with mechanisms nobody checked occurred.

If it is true, the fix is a design decision rather than a number: should taking
a city give you a supply point immediately, or should conquest stay expensive
and slow? The first makes conquest reachable; the second is the game as it
stands, and section 23 already built dominance to work around it.

## 52. What supplyChain actually says, and the guess it disproves

Section 51 guessed that section 4j's ruin was stopping captured cities joining
the supply chain. **Wrong. `supplyChain` never looks at `isRuined` at all.**
Ruin is innocent, and acting on that guess would have changed a mechanic that
had nothing to do with it.

What the function actually does is stronger than anything assumed here:

```
chain = the capital, plus cities holding an outpost or depot
supply = full within 4 tiles of a chain city, fading to zero at 8
```

**Ordinary cities supply nothing.** Not the ones you founded, not the ones you
captured. Taking a city genuinely does not extend your reach, which is precisely
why conquest cannot compound -- and it matches section 51's measured curve to
the tile: full near home, 0.06 at seven to nine, zero beyond ten. The fade
reaching nothing at eight is this formula, not a coincidence.

### How severe, measured

| | |
|---|---|
| cities owned per side | **8.18** |
| of those, in the supply chain | **2.46** |
| sides whose chain is the capital and nothing else | **40 of 106** |

**Seventy per cent of an empire's cities contribute nothing to its supply**, and
thirty-eight per cent of sides fight the entire game out of a single eight-tile
bubble around one city. An empire's size is very nearly irrelevant to its reach.

That is the whole explanation for section 50. Not that deep attacks are weak --
they are, but only 73% to 45%. It is that an army cannot *get* anywhere: eighty
five per cent of attacks on cities happen within four tiles of home because four
tiles is where supply is, and supply does not move when the border does.

### The decision, which is a design one rather than a number

- **All owned cities supply.** What most of the genre does. Conquest compounds
  naturally: take a city, your reach extends, the front rolls forward. Biggest
  change, and it would make section 4h's rule much weaker -- that rule was the
  first lever in this file that worked, so weakening it deserves care.
- **Captured cities join once the ruin clears.** Keeps conquest expensive and
  slow but makes it possible, and gives the fifteen-turn sack an actual
  strategic meaning rather than only an economic one.
- **Leave it.** Conquest stays absent, which is the game as it stands and what
  section 23 built dominance to work around.

Worth noting the middle option is the only one that uses a mechanic already in
the game to solve a problem in another, and the only one whose cost is paid by
the attacker rather than by section 4h.

## 53. Forward bases: the rule fires, and it does not deliver

Captured cities now join the supply chain once their sack is over. Measured
against a control on the same seeds and the same harness:

| | control | captured cities supply |
|---|---|---|
| supply chain | 2.46 of 8.18 | **3.15 of 8.16** |
| **captures** | **12.6/game** | **12.6/game** |
| conquest endings | 2 | 4 |
| decided before the limit | 41/54 | 39/54 |
| avg turns | 188 | 197 |
| wins, orc-human | 24-30 (44%) | 25-29 (46%) |

**The rule works and the theory was wrong.** The chain grew by 28%, so captured
cities are genuinely becoming bases. And captures are *identical to one decimal
place*. The front is not advancing. Conquest two to four out of fifty-four is
not distinguishable at those counts, and it cost nine turns of game length and
two games of decisiveness.

### Supply was never the binding constraint

Section 51 found two effects and said so: deep attacks are weaker (73% down to
45%) and deep attacks barely happen (6,294 within two tiles against 542 beyond
ten). It then chased the first, because that was the hypothesis on the table.

The second was always the larger one, and it has a different cause entirely.
`nearestEnemyTarget` picks the **closest** enemy city or unit by distance, so an
army always engages whatever is on its own border and never bypasses anything to
strike deep. Take the border city and the next-nearest target is the next border
city -- meanwhile the defender retakes the first. The front oscillates rather
than advancing, and no amount of supply changes that, because supply was not
what was stopping it.

Eighty-five per cent of attacks on cities happen within four tiles of home
because **that is where the AI chooses to attack**, not because that is as far
as it can reach.

### What to do with the change

It is conceptually right -- taking a city ought to extend your reach -- it is
tested, and its costs are small. It also does nothing measurable for the problem
it was built for.

Section 41 dropped a shortlist that looked right and did not hold up. The same
standard applies here: **a change with measured costs and no measured benefit
should not ship on the grounds that it makes sense.** Recorded either way, since
the finding underneath it -- that AI target selection, not supply, is what keeps
wars on the border -- is worth more than the rule was.

## 54. More than one unit in a city, capped by its size

Requested. A city of size N could hold up to N units, rather than the one that
any tile holds today.

### What it collides with

**One unit per tile is not a detail here, it is the joke's foundation.** From
`movement.ts`: *"the only way to get more soldiers onto a tile is to research
your way to a unit type that already has more soldiers on it."* The entire
counting ladder -- and therefore the entire tech tree -- exists because you
cannot simply put five orcs on a square.

Allowing it **in cities only** keeps that intact where it matters, since the
ladder's advantage is in the field: N creatures marching as one unit, spending
one movement point, arriving together. A garrison is the one place stacking
costs nothing to the joke. So the shape of the request is right.

### What it would actually take

- **`unitAt` returns one unit and is called in thirteen places.** That is the
  real work: every one of them has to decide whether it means "the defender
  here", "anything here", or "everything here". Movement blocking, targeting,
  the click handler and combat all read it, and they do not all mean the same
  thing.
- **`garrisonOf` already returns a list**, and section 14 already draws a
  garrison as a number on the city rather than a sprite on the tile. Half the
  interface for this exists.
- **`freeSupport` is already `max(2, city.size)`** -- the game already ties how
  many units a city can carry to its size, in shields. A stacking cap by size
  would be the same idea expressed twice, and the two should probably be one
  number rather than two that can disagree.

### The question that decides whether it is fun

**What happens when the defender loses?** Civ1 and Civ2 killed the entire stack,
which is famous for being the least popular rule either game ever shipped. The
alternatives are: only the defender dies and the attacker must come back; or the
defender dies and the rest are captured with the city.

This is the whole design, not a detail. A stack-kill makes cities lethal traps
and makes the sapper's blast an instant win. One-at-a-time makes a size-eight
city effectively unconquerable and would undo section 53's work on the front
before it has landed.

**Worth settling before any of the thirteen call sites are touched**, because
the answer changes what the code needs to do rather than merely what it says.

### And it interacts with two things measured recently

- **Section 50's conquest problem.** Making cities harder to take pushes the
  wrong way on a game where conquest is already all but extinct.
- **The sapper.** `detonate` catches everything adjacent, friend and enemy. A
  stacked city beside a dying sapper is a very different proposition, and the
  Goblin Catapult's blast has the same shape.

## 55. The AI had never marched on anything

Sections 50 to 53 asked why conquest never happened, and answered it three
times: supply throttles deep offensives (true, and measured, and not the cause),
captured cities do not extend the chain (true, fixed, changed nothing), and the
AI attacks the nearest thing rather than the weakest (true, fixed, changed
*literally* nothing -- three games came out with identical RNG state).

That last result is what cracked it. A change that alters the chosen target
18.3% of the time cannot leave three games byte-identical. Something downstream
was discarding the choice.

### The bug

`nearestEnemyTarget` returns an enemy city or an enemy unit. The pathfinder
refuses to enter enemy ground -- *"entered by attacking or capturing, never by
pathing"* -- so `routeTo` was being asked for a route to a tile it treats as
impassable. It returned `null`.

Instrumented over six games:

| | |
|---|---|
| march branch reached | **31,826** |
| a target was found | **31,576** |
| a unit actually moved | **0** |

**The AI has never marched on anything, in any measurement this project has
ever recorded.** Units travelled only by the explore branch and the jam-breaking
shuffle, so they drifted rather than advanced and fought whatever they bumped
into. Eighty-five per cent of attacks on cities happened within four tiles of
home because nobody was going anywhere.

### The fix, and what it did

Route to the doorstep rather than the door: the nearest reachable tile beside
the target, tried nearest-first so it is usually one path search rather than
eight. Arriving next door is enough, because the attack branch at the top of
`actSoldier` takes it from there.

| | march dead | march works |
|---|---|---|
| **conquest endings** | **4** | **35** |
| dominance | 35 | 18 |
| points | 15 | **1** |
| decided before the limit | 39/54 | **53/54** |
| avg turns | 197 | **111** |
| captures a game | 12.6 | 7.5 |
| wins, orc-human | 25-29 (46%) | 28-26 (52%) |

Conquest goes from four games in fifty-four to thirty-five. Fewer captures
because games are far shorter, not because less is happening -- the rate per
turn is higher. Balance holds level.

### What this invalidates

**Every balance figure in this file was measured against armies that drifted.**
Sections 20 to 54 tuned rosters, prices, valuation and victory conditions
against an AI that could not advance on anything. Those numbers described a
game that no longer exists.

Not all of it is worthless -- unit values are still unit values -- but anything
about pace, decisiveness, city counts or how wars resolve should be treated as
stale until re-measured. Section 23's dominance rule in particular was built
because conquest never happened; conquest now happens, and the rule may be
solving a problem that has gone away.

**Re-measured, and it was.** Section 23 now carries the numbers: the rule bought
one game of decisiveness in fifty-four rather than the twenty-eight in
thirty-six it was written for, and cost the Horde two games in 108. It is raised
to a backstop rather than deleted.

**Section 20 is checked too, and it came apart differently.** Its structural
arithmetic -- the 9.00 against 4.05 defence, the 25/33 round odds -- is exactly
as recorded. What has gone is nearly every *consequence* it drew: the army gap,
the city-size gap and the capture asymmetry are level or reversed, because
section 21 and the work after it fixed the disorder trap underneath them. One
headline inverted outright. See section 20 for what that does to the sections
citing it.

**Section 17 makes three, and it is the cleanest case of the pattern.** Its
mechanism -- brakes denominated in city size bind harder on the Horde, whose
cities are smaller -- lost its premise when section 20's re-check found Horde
cities are now the larger ones, and the effect went with it: a halving of the
Horde's wins became four games in 108. Nothing about the brakes changed.

**Section 21 makes four, and it fails the other way round.** Its measurement of
the fix understated it -- the fix is worth six games and a third of the Horde's
army now, where it measured as changing nothing at all. Nothing about the fix
changed; games stopped being decided on points, so an economic advantage
acquired somewhere to cash out.

The pattern across all four: a section's **measurements** age better than its
**explanations**. A mechanism can be correctly identified, correctly evidenced,
and then quietly stop applying -- or start applying -- because something
underneath it moved. Note that section 21 moved *toward* mattering: a stale
conclusion is not reliably a conclusion that overstated its case. Four of 20-54
checked; the rest of the warning stands.

### And a new worry, unmeasured

**Games now end at 111 turns rather than 197.** The tech tree is the joke, and
the back half of it was already hard to reach -- section 37 measured the magic
advances landing late and rarely. At a hundred and eleven turns there may not be
time to get there at all, which would make the whole of section 11 unreachable
in practice. That wants measuring before anything else is tuned.

### Re-measured, and it is now a backstop

Section 55 named this rule the prime suspect for solving a vanished problem, and
it was right. Re-run against an AI that can march, on two seed sets, 108 games:

| | share 0.6 | share 0.75 | off |
|---|---|---|---|
| decided | 53/54, 52/54 | 52/54, 52/54 | 52/54, 52/54 |
| endings by dominance | 18, 16 | 7, 11 | -- |
| avg turns | 111, 122 | 119, 131 | 120, 132 |
| late captures | 1.1, 1.2 | 2.2, 2.2 | 2.3, 2.4 |
| wins, orc-human | 54-54 | **56-52** | 56-52 |

**The justification is gone.** Turning the rule off costs one game of
decisiveness in fifty-four, because the games it was ending were about to be won
by conquest anyway -- 3/36 became 31/36 when it was written, and it is 52/54
against 53/54 now.

What it still did was cost the Horde two games in 108, which is this section's
own warning arriving: a mechanic denominated in X favours whoever is better at
X, and section 20 measured the Kingdom holds cities better.

Raised to three quarters, it matches *off* on pace, on balance and on churn
while still ending one game in six. That is a backstop rather than an ending:
if a later change brings back the section 4i grind, it is caught, and the cost
of keeping it is now nothing measurable. Deleting it outright was the other
sound answer and would have read the same in the table; it was kept because the
net is worth more than the rule costs.

**It also helps section 56.** Games run 117 turns at three fifths and 125 at
three quarters. The tech tree being out of reach at 111 turns is that section's
whole complaint, so the two want the same change from opposite ends.

## 56. The tree is now half out of reach

Section 55 asked whether the back half of the tech tree survives games that end
at a hundred and eleven turns instead of a hundred and ninety-seven. Measured
across fifty-four games, both arms:

| | march dead (197 turns) | march works (111 turns) |
|---|---|---|
| advances held per side, of 45 | 26.6 | **21.4** |
| `insanity` | 75% | **37%** |
| `pyromancy` / `cryomancy` | 72% / 69% | 34% / 32% |
| `full-of-fire` | 35% | **19%** |
| `club-improvement` | 44% | 29% |
| **dragons built a game** | 2.6 | **0.5** |
| mages / ogres / catapults | 11.2 / 11.4 / 7.2 | 3.8 / 4.0 / 1.8 |
| clubs held at end | 2.00 | 0.85 |

Roughly halved across the board. A side now finishes holding less than half the
advances that exist, most games contain no dragon at all, and the section 11
work -- the clubs, the spells, the magic block -- lands in a third of games
rather than three quarters.

### The turn limit is not the lever

Fifty-three of fifty-four games now end *before* the limit, by conquest. Raising
the limit changes nothing for a game that never reaches it. This is not a game
running out of time; it is a war finishing before research can traverse the
tree.

### What the lever actually is

Research pace against war pace. The old game got 26.6 advances into 197 turns --
about 0.135 an advance per turn. Reaching the same depth inside 111 turns needs
roughly **0.24 an advance per turn, or 1.8 times faster**.

Three ways, in rough order of how blunt they are:

- **Cheaper advances**, especially the back half. Direct, and it changes what
  the tree *is* rather than how fast anyone moves through it.
- **More beakers.** The three-way split already exists and the AI already
  manages it -- section 47 -- so this is a dial that is already turning.
- **Slower conquest.** Undoing part of section 55, which was a bug fix rather
  than a balance choice, and would be the wrong direction.

### And a caveat about where the question came from

The original observation was from human play: reaching turn 300 having conquered
most but not all, and winning on numbers. **That was against an AI that could
not march.** It never came for you. Whether a human game still runs to the limit
against an opponent that now advances is unknown and unmeasured, and worth one
played game before anything is tuned on the strength of it.

## 57. Deeper research costs balance, measured

Section 56 named the lever: research pace against war pace, with `techCost`'s
escalation as the sharpest dial, since it compounds and therefore governs how
*deep* a game gets rather than how fast it starts. Swept over fifty-four games
each:

| escalation | advances held | turns | `insanity` | dragons a game | wins orc-human |
|---|---|---|---|---|---|
| **0.035** (shipping) | 21.4 | 111 | 37% | **0.5** | 28-26 (**52%**) |
| 0.02 | 22.3 | 117 | 47% | 1.0 | 31-23 (**57%**) |
| 0.01 | 22.9 | 118 | **57%** | **2.1** | 33-21 (**61%**) |

**It works, and it is not free.** Dragons go from half a game to two a game and
`insanity` from a third of sides to well over half -- the section 11 features
become things you actually see. Total advances barely move (21.4 to 22.9, about
7%), which is the point: the depth arrives at the far end of the tree, which is
where it was missing.

The cost is a **monotonic** drift to the Horde, 52% to 57% to 61%. Any one of
those steps is inside the noise section 36 measured, but three settings moving
the same way is not noise -- it is the Horde's best units (dragon, ogre, death
knight) sitting deeper in its tree than the Kingdom's do in theirs. Cheaper deep
research is therefore *structurally* an orc buff, and no amount of re-running
will make it symmetric.

### Which leaves a real choice rather than a tuning problem

- **Ship 0.035.** The tree stays half out of reach, most games contain no
  dragon, and the balance the human player just described as feeling right is
  left exactly where it is.
- **Ship 0.02 or 0.01 and reprice the Horde afterwards** to give the balance
  back. Two changes rather than one, and the second is the sort of roster work
  sections 34 and 35 already did once.
- **Find a lever that is not depth-shaped.** More beakers per point of trade
  raises both sides' research without favouring whoever keeps their good units
  deepest. Untested, and the obvious next thing to measure.

The third is the one worth trying first, because it is the only one that does
not trade the thing that was just confirmed working by somebody playing the
game.

**Measured, and shipped at x1.25.** `BEAKERS_PER_TRADE` multiplies beakers in
`cityIncome`, beside the science bonuses -- not in `splitTrade`, which has to go
on adding up to exactly the trade it was given. Two seed sets, 108 games:

| | advances of 45 | `insanity` | dragons a game | wins orc-human |
|---|---|---|---|---|
| x1.0 | 20.7 / 22.3 | 40% / 45% | 1.2 / 1.4 | 29-25, 27-27 |
| **x1.25** | **23.2 / 23.5** | **56% / 56%** | **2.2 / 2.7** | 26-28, 34-20 |
| x1.5 | 24.9 | 61% | 2.5 | 33-21 |

**The reachability effect replicates exactly** -- `insanity` lands on 56% on
both sets, dragons roughly double on both, advances rise by two to three. That
is the section 11 work becoming something a player sees rather than reads about.

**The hope that it would be balance-neutral was half wrong.** This section
preferred it because it is not depth-shaped, and that reasoning holds as far as
it goes -- but more research still gets you deeper, and the Horde's best units
live deeper, so it inherits a weaker version of the same bias. The win effect
does not replicate in sign: minus three on one set, plus seven on the other,
pooling to about four games toward the Horde. x1.5 was rejected for reaching
61%, which is exactly the number the cheapest escalation setting produced above.

**And section 56 had already partly self-corrected.** It recorded dragons at 0.5
a game and `insanity` at 37%. The baseline measured here is 1.2--1.4 and
40--45%, with nothing aimed at research at all: games run 119--131 turns instead
of 111 since the dominance backstop and resettlement landed. "Half out of reach"
overstated where the game actually was by the time anybody came back to it,
which is the section 55 pattern applied to a section written to warn about
section 55.

**Left undone deliberately.** Four games of drift toward the Horde is real and
is not repriced. These are AI-against-AI numbers, and the criterion this section
set was whether the split stays where a human said it felt right -- which wants
a played game, not another sweep.

## 58. A soldier will not cross the map to babysit

`ESCORT_RANGE` is six tiles, picked because it is roughly two turns' walk for
most things and because a guard that ranges further stops being available for
anything else. It was never measured against other values -- the arms compared
escorting at six against not escorting at all.

Worth an afternoon at some point: three and nine, on the same numbers as section
18 (settlers that never founded, cities founded, the win split). The shape to
watch for is that a longer leash saves more settlers while costing cities,
because the soldiers walking out to meet them are the same soldiers that would
otherwise be taking somebody else's.

Low priority. The gain from escorting at all was modest, so the gain from tuning
the radius is smaller still, and there are unstarted sections above this one.

## 59. Emulate a control with flags, do not stash the source

Two measurements this session were invalid in ways that looked like results.

`git stash push -- <paths>` rejects the **entire** pathspec if any one path is
untracked, so a sweep whose control arm stashes `src/` alongside a newly written
test file stashes nothing and runs the new code twice. The output was two arms
identical to the decimal -- which is the tell, and the same trap that produced
the byte-identical arms behind section 45.

Stashing `src/` on its own then failed the other way: the diagnostic imports
`RESETTLE`, which does not exist on `HEAD`, so the control arm died on import and
silently appended nothing at all.

The fix is not to be more careful with git. Every constant a sweep wants to vary
is already a mutable object in the style of `MILITIA`, `SUPPLY` and now
`RESETTLE`, so the old behaviour can be **emulated through the flags** -- for
this one, `base 15, perCitizen 0, restrictsBuilds off, shutsBuildings off`. No
stash, nothing to restore, and the arm cannot silently run the wrong code.

It is also checkable, which is the real argument: the emulated control
reproduced the stash-based control on the same seeds to every digit. Run that
sanity arm whenever a control is emulated, because it costs three minutes and it
is the only thing standing between a sweep and a confidently reported artifact.

## 60. What a sweep costs, so it can be said up front

Measured runtimes on this machine, so any future run can be quoted before it
starts rather than after it finishes.

| what | games | mean turns | minutes |
|---|---|---|---|
| escort arm | 54 | 110 | 2.6 |
| dominance, rule on | 54 | 111 | 2.7 |
| resettlement arms | 54 | 111--122 | 2.9--3.7 |
| dominance, rule off | 54 | 120 | 3.3 |
| section 20 dynamic, set A | 54 | 119 | 3.6 |
| resettlement, held-out | 54 | 132 | 4.5 |
| section 20 dynamic, set B | 54 | 131 | 4.7 |

**Rules of thumb:**

- **A 54-game arm is three to five minutes.** Quote four.
- **A two-arm A/B is eight to ten minutes**; a three-arm comparison on two seed
  sets -- the treatment section 17 established and section 19 needed -- is
  **twenty-five to thirty**.
- The full test suite is about **1m15s** locally and one to one and a half
  minutes in CI.

**The cost is total simulated turns, not games**, which has a consequence worth
knowing before it surprises somebody: anything that makes games *longer* makes
every future arm slower. Removing an ending condition is the obvious case --
the dominance-off arms ran 4.3 minutes against the rule-on arm's 2.7 for
identical seed counts, purely because the games did not stop.

Before the march fix, games ran 197 turns rather than 111, so the arms behind
sections 20 to 54 cost roughly twice what the same sweep costs now. That is the
one respect in which the stale-measurement problem got cheaper to fix.

## 61. The founding gap: the Horde builds fewer settlers, not worse ones

> **Superseded by section 82.** Re-measured on today's build, this table is
> inverted: the Horde now builds *more* settlers and founds *more* cities than
> the Kingdom. The gap moved from founding to holding. Read this for the
> method and section 82 for the numbers.

Section 20's re-check found its own headline inverted -- "both sides found the
same number of cities" became 9.76 against 12.39 -- and left the mechanism
unidentified rather than guessed at. Instrumented over 108 games:

| | orc (A/B) | human (A/B) |
|---|---|---|
| settlers built | 12.83 / 13.94 | **16.59 / 16.85** |
| settlers lost | 3.85 / 3.96 | 4.00 / 4.44 |
| cities founded | 9.76 / 10.81 | 12.39 / 12.17 |
| mean cities held | 5.81 / 5.90 | 5.87 / 5.99 |
| settlers afoot | 0.52 / 0.54 | 0.63 / 0.69 |
| turns at or over the expansion target | 81.6% / 82.3% | 78.1% / 78.4% |

**It is a production gap, not a survival gap.** The Horde builds about a quarter
fewer settlers and loses almost exactly as many as the Kingdom does. Escorting
them better, or making them tougher, would not close any of it.

The visible driver is the gate in `chooseProduction`: settlers are only built
while `cities + settlers < targetCities`, and the Horde sits at or over that
line about three and a half points more of the time. That is most of the
difference and **not all of it** -- a 3.5 point difference in opportunity
against a 25% difference in output. The remainder is production priority when
below target, where a defender for an undefended city is chosen first, and that
has not been isolated. Recorded as unfinished rather than explained.

**And it does not matter as much as it looks.** Mean cities held is 5.81 against
5.87: the Kingdom founds a quarter more cities and holds the same number,
because it loses them again. The gap only shows up at the end of a game, which
is what the dominance rule reads.

**`targetCities` is the dial if one is ever wanted**, and it is already
characterised in `ai.ts`: six gives 25-24 and seven gives 32-16 to the Horde.
Six was chosen deliberately as the level setting when the Horde was the weaker
side. It is now at parity, so raising it would be a Horde buff and not a fix --
it would paper over the founding gap rather than explain it, and the explanation
is still incomplete.

## 62. A unit dying alone moved the camera nowhere

Reported from play at turn 98: a sentried unit was killed off-screen and the
view stayed where it was.

The interface decides what to look at by reading the turn's log entries, and it
needs two things from one: that the entry concerns the viewer, and a position.
A death had the first and not the second. `destroyUnit` logged `"Two Orcs is cut
down."` addressed to the owner but with **no `at`**, and `worthWatching` opens
with `if (!entry.at) return false`.

The attacker's own line does carry a position, but it is addressed to the
attacker, so the interface asks whether the viewer has a unit or city beside
that tile instead -- and the only one that was there has just been spliced out
of `state.units` by the death itself. **Both routes fail on exactly the case
where a unit is somewhere alone, which is what a sentry is for.** Fixed by
logging where it happened, in `destroyUnit` and in the two blast deaths that had
the same omission.

Worth noting for anything similar: `resolveCombat` works out an outcome and sets
health to zero but removes nobody and logs nothing. The death, and its log line,
happen a level up in `tryStep`. A test that drives `resolveCombat` directly will
never see the entry it is looking for.

## 63. Played at turn 98: one bad game, and a default worth checking

**Read the whole account before acting on the save.** The first report was that
the Horde felt a little weaker. Asked about it across more games, the player's
actual experience is *"wrecking the AI, and sometimes caught flatfooted"* --
which is what balance is supposed to feel like from the inside. So the save
below is one game that went badly, not evidence of a faction problem, and
**nothing should be repriced on it**.

That is worth writing down as a habit rather than a one-off. A single save
arrives with a story already attached, and the story is usually about the game
the player just lost. It took one question to find that the sample was wider and
pointed somewhere else entirely.

The measurement and the play agree, then: section 57's beakers change moved
about four games toward the Horde, and the game feels roughly even to play.

The save says, at turn 98:

| | player (Horde) | AI (Kingdom) |
|---|---|---|
| cities | 4 | 6 |
| population | 25 | 36 |
| **units** | **1** | **40** |
| advances | 9 | 10 |
| trade split | **4/4/4, the default** | 2/3/7 |

Two things stand out and neither is the roster.

**The player is on the even default and the AI is not.** Section 47 measured
exactly this: an even split is the right place for a *human* to start because
they can move off it, and it cost the AI a fifth of its research when it could
not. The AI now manages its own and has moved to 2/3/7. Nothing tells the player
that dial matters, so the game ships a default that the opponent is
automatically better than. That is an interface problem wearing a balance
problem's clothes, and it is cheap to test: measure a side pinned at 4/4/4
against one running `manageRates`.

**One unit against forty** is not a roster gap, it is an army that was lost and
not rebuilt -- and the player's wider account says that is a game going badly
rather than the Horde being weak.

The rates observation survives independently of any of that, because it is not
a balance question. Whatever the factions are worth, the game ships a default
that the opponent improves on and the player is never told about. That is worth
measuring on its own terms.

## 64. The default trade split costs about seven games, and nobody is told

Section 63 noticed the played save sitting on the even 4/4/4 default while the
AI had moved itself to 2/3/7. Measured: one side held at the shipping default
every turn, the other running `manageRates`, two seed sets, 108 games.

| | control (both manage) | Horde pinned | Kingdom pinned |
|---|---|---|---|
| set A wins, orc-human | 26-28 | 26-28 | 26-28 |
| **set B wins, orc-human** | **34-20** | **27-27** | -- |
| orc advances | 24.1 / 24.6 | 20.2 / 21.0 | 24.3 |
| orc population | 30.6 / 40.2 | 27.8 / 30.6 | 32.4 |
| orc cities | 5.20 / 6.63 | 4.44 / 5.13 | 5.37 |
| orc units | 21.8 / 28.9 | 22.4 / 22.0 | 20.6 |
| gold banked by the pinned side | -- | 988 / 979 | **1449** |

**Pooled, pinning the Horde costs it seven games in 108** -- 60-48 becomes
53-55 -- along with a quarter of its population, a fifth of its army, one and a
half cities and three advances. The Kingdom pinned loses the same shape of
things.

**Set A alone would have said the opposite.** All three of its arms returned
26-28 exactly, which read as a null result and looked enough like this session's
two broken sweeps to be worth checking rather than reporting. It was a
coincidence: the other metrics had moved in set A the whole time -- advances 24.1
to 20.2 -- and only the win count happened to land identically three times.
A metric that does not move is not evidence that nothing moved.

### What the gold says, which is the more interesting half

The pinned side **banks the gold and never spends it**: 1449 against a control's
836 for the Kingdom, 979 against 553 for the Horde. The even default sends more
trade to coin than `manageRates` would, and it then sits there. So the default
is not costing a player nothing -- it is converting research into a currency the
AI does not convert back into anything.

Whether *gold itself* is doing enough work in this game is now a fair question,
and a separate one from this section. Rush-buying exists, section 48 gave it to
rioting cities, and a side can still finish a game on top of fifteen hundred
unspent coins.

### What to do about it

This is an interface problem, not a balance one. Section 47 measured the even
split costing the AI a fifth of its research and **fixed it for the AI** by
giving it `manageRates`. The human got nothing, so the game now ships a default
the opponent automatically improves on and never mentions.

**Done: both trade advisors now notice.** `ratesUntouched` is shared between the
councils so they agree on what untouched means, and each says it in its own
voice -- the Ledger-Thane appalled at a nation's trade being divided like a cake
among children, the Ogre Quartermaster's left head pointing at the empire report
while the right head fails to help. Both name the screen, because an advisor who
grumbles without saying where to go has taught nobody anything.

Three deliberate edges:

- **Not before turn twelve.** An opening where nothing has been built yet is not
  a state anybody has failed to manage, and an advisor who says this from turn
  one is one people learn to close.
- **Tested by equality, not against the literal four**, so a deliberate even
  split reads the same as an untouched one. Somebody who chose even has heard
  the advice and can ignore it; from here the two are indistinguishable, and the
  alternative is tracking whether a screen was opened.
- **It yields to actually running out of money.** The order of a list of
  concerns is the character, and a treasury that is draining comes first however
  untidy the split is.

No numbers changed. The split a player leaves alone is worth what it was worth;
they are now told it is there.

### One limit on this measurement

Both sides are the AI. Pinning happens after `runAiTurn`, so the AI still makes
every other decision as though its preferred split were in force. This measures
**what the dial is worth**, not how a person plays with it -- a human choosing
production and research around an even split is a game this cannot simulate.

## 65. The gold pile is deliberate, and the reason given for it was wrong

Section 64 noticed a side finishing on 1449 unspent gold and asked whether gold
does enough work. It turns out the AI is forbidden from spending it:
`rushBuying` is off, measured off, with a comment explaining that rush-buying
scales with how many cities you can spend in and so amplifies a city-count lead.
The mechanic was kept for human players, which is why gold exists at all.

That comment ends: *"Flip this back on to re-measure if the city gap ever
closes."* Section 61 closed it -- mean cities held 5.81 against 5.87. So a
condition earlier work had pre-registered was met, which is a better reason to
spend eighteen minutes than a large number catching the eye.

| | set A control | set A rush on | set B control | set B rush on |
|---|---|---|---|---|
| orc wins | 26 | 24 | **34** | **26** |
| human wins | 28 | 30 | 20 | 28 |
| orc gold left | 533 | 65 | 553 | 70 |
| human gold left | 836 | 64 | 930 | 69 |
| orc units | 21.8 | 19.5 | 28.9 | **18.3** |
| human units | 21.3 | **25.8** | 18.5 | **26.5** |
| orc cities | 5.20 | 4.94 | **6.63** | 5.13 |
| human cities | 6.39 | 6.94 | 4.93 | 6.98 |

**The old finding replicates.** Rush-buying costs the Horde ten games in 108 --
60-48 becomes 50-58. The mechanic works: gold drains from the five-hundreds and
eight-hundreds down to about sixty, and the Kingdom turns it into units and
cities while the Horde goes backwards.

**The stated trigger was the wrong trigger.** In set B the Horde held *more*
cities in the control arm -- 6.63 against 4.93 -- and still lost ground when
spending was switched on. City count cannot be the mechanism if the side with
more cities is the one that suffers.

What the control arms show plainly is that **the Kingdom banks 55 to 70 per cent
more gold**: 836 and 930 against 533 and 553. Allowing anybody to spend hands
the Kingdom proportionally more to spend. The condition for re-opening this is
the **gold** gap closing, and nothing has closed it -- so the comment in
`ai.ts` now says that instead.

### What this means for gold

Gold is not dead. It is **human-only**, deliberately, and a player can still buy
things with it. The 1449 pile shows what an AI forbidden to spend looks like
from the outside, which is not the same as a currency that does nothing.

Whether that is a satisfying design is a separate question this does not answer.
An opponent that never rush-buys is one a human can reliably out-tempo by doing
so, and nobody has measured what that is worth in a played game -- every number
here is AI against AI, where neither side spends in the control and both spend
in the arm.

**A note on re-opening a closed question.** This one carried its own condition
for being re-opened, which is why it got measured instead of argued about. The
condition turned out to be wrong, but having *a* condition is what made the
wrongness visible: the arm that met it produced a result contradicting its own
reasoning. That is a great deal more useful than a comment saying only
"measured, do not change".

## 66. Land specials should not all be the same kind of thing

Every special today does exactly one thing: it **replaces the tile's food,
shields and trade**, and always upward. Eight resources, one shape of effect.
That is a fine first version and it is now visible in the Orcpedia and on the
map -- but it means the eight are only different in degree, not in kind.

Two directions, and they are independent of each other.

### More than one special per terrain

`TerrainDef.special` is a single object, so grassland can only ever offer
Suspiciously Good Grass. Making it a list, drawn from when the tile is rolled,
would let the same terrain surprise somebody twice -- which is most of what
makes a Civ map worth reading. Cheap in the model: `special: TerrainSpecial[]`,
a stored index per tile beside the existing `specials: number[]` flag, and the
map key already rebuilds on seed change.

The costs are honest ones: one art file per special rather than per terrain, and
the Orcpedia table grows from eight rows to however many.

### Specials that do something other than yields

The bigger idea. A special is currently a yield swap, and nothing stops one
being a *rule*:

- **Defensive ground.** A tile that raises the defence multiplier of whoever
  stands on it, rather than what it produces. Reads immediately: the crag
  everybody fights over.
- **Movement.** A ford through swamp, a pass through mountains. Section 27's
  roads are the same family of idea and would share the machinery.
- **Something only one side wants.** The flavour is already asymmetric --
  "Smells Like Money" in a swamp is an orc joke -- so a special worth more to
  the Horde than the Kingdom is a short step, and would be the first terrain
  feature that is not identical for both players.
- **Unlocks rather than adds.** A tile whose resource is a prerequisite for
  building something, which is a different lever from a bigger number.

**Sequencing note.** None of this should land before section 16's tile
assignment UI. A player who cannot choose which tiles a city works cannot act on
a defensive tile or a ford, so the interesting specials would be invisible in
exactly the way the plain ones were until the art landed. Assignment first, then
this.

**And measure the yield ones first.** Nobody has ever measured what the existing
eight are worth -- `SPECIAL_CHANCE` is 0.06 and has never been swept, and the AI
values tiles through `tileScore` at `food*3 + shields*2 + trade`, which is a
guess. Adding new *kinds* of special on top of an unmeasured baseline is how a
sweep becomes unreadable, which sections 17 and 21 both learned the hard way.

## 67. Civic Pride: a capital that shows how well it is going

**Built.** The design and the art were both drafted before any code existed --
`art_src/palace/capital_building_bible (2).md` and the thirty-four images beside
it -- and this section's own sequencing note said what order to do it in:
decorative first, measured second, and only then a word about yields.

### What it is

- **A base chassis per side and five modules of three tiers each**: a watchtower
  at one corner, a gate at the front, a wing at one side, grounds out front and
  banners along the roofline. Both sides get the same five categories in their
  own materials, so nobody has a module the other cannot answer.
- **It is offered, never bought.** When the empire's score passes another
  milestone -- and only while nobody is rioting and nobody is hungry -- the
  council asks which piece to add, and the answer is the whole of the mechanic.
  No shields, no queue, no turn spent, and no way to decline: the choice is
  which, not whether.
- **It does nothing.** No yields, no defence, no content, no upkeep.
- **It belongs to the empire**, not to the city. A capital that falls is still an
  empire that built all that, and the palace is drawn in whichever city is the
  capital now.

### The thing this got wrong first, which is worth writing down

The first build made the modules **buildings you queue with shields**, thirty of
them, gated to the capital. It passed its tests and it was wrong, for a reason
this section had already written down: *"this is a reward for doing well, so it
should not also be how you do well."* A wing that costs a hundred and forty
shields is not a reward -- it is an army you did not build, with a picture
attached, and a player who takes it is paying for the privilege of having done
well. Civ2's throne room never charged for a curtain.

So the mechanic is the asking. `prideDue` owns when: a score milestone
(`PRIDE.step`, thirty-five points of population, advances and buildings together,
which is about a dozen pieces in a strong game and the full fifteen only in an
excellent one), and an empire that is content and fed *at that moment*. Earning
one while rioting does not lose it -- milestones are counted against pieces
taken, so it is waiting when the riots stop.

The AI is not asked at all, which is also the answer to "what does this do to
balance": nothing, in either direction.

### The compositing, which was the actual work

Nothing in the game stacked sprites at named points before this: city art was one
picture per size tier. Getting the capital to read as one building took about
twenty rounds of looking at composites, and nearly everything learned was about
*where to hang things*, so it is written down at some length.

**The pieces are a scene, not stickers.** The art is isometric at one fixed angle
over one horizon, so the pipeline trims each piece to its own picture, keeps its
shape, and measures the points it will be hung by into the generated
`palaceArt.ts`. Nothing is centred in a square.

**Hang a module by a structural point of its own art, on a hand-marked point of
the chassis.** Every broken version got one half of that wrong.

On the module (`PalaceAnchor`):

- `foot` -- the middle of the first row that is structure rather than fringe. The
  banners, on the roof.
- `mid` -- the middle of the picture: the gate, whose lowest row is a wall stub
  off to one side, and the grounds.
- `plinth` -- for a tower, the corner where its base meets the ground on the left
  (the lowest pixel of its leftmost column). Hung on the hall's nearest corner,
  the tower stands on that corner and its skirt wall runs along the hall's wall.
  Centring towers on a corner, hanging them by their front tip, and setting their
  height from the gate's ground line all floated them one way or another; the
  towers that read right had landed on this point by luck.
- `tip` -- for a wing, its lowest point, which is its nearest corner: where its
  front wall meets the blank wall it joins by. Hung on the hall's left-hand
  corner, the wing's front carries on from the hall's and the blank wall runs back
  behind the hall, which is drawn over it. This replaced a chain of seam detection
  -- which edge is flat, which column the wall stands in, how wide its blank face
  is -- that every new piece of art broke: flying buttresses make an edge as
  straight as a seam, a gable reaches past its wall, and a slanted wall has no
  one width.

On the chassis (`PALACE_CHASSIS`), five points in each hall's own pixels: `door`,
`tower` (the nearest corner), `side` (the left-hand corner), `roof` and `yard`.
Marked by hand, because there are two chassis, they never change, and no
measurement can tell a door from a window -- but the corners are read off the
hall's own silhouette, where the walls meet the ground. The first hand-marked
corner stood ten pixels out in the yard.

**Sizes are shares of the box, and a judgement.** Every asset was drawn filling
its own frame, so nothing on disk says a tower is bigger than a gate, and a tower
sprite includes its skirt walls, so its width follows its height.
`PALACE_TIER_SCALE` grows a module with its tier. The Kingdom's wings grow faster,
because the cathedral is meant to tower over the hall; the Horde's towers are set
by eye, because the Iron-Plated Tower's art is a solid block to its crown and read
far taller than a timber lookout drawn at the same height.

**Fitted at the worst case.** The building and what hangs on it are laid out with
every module at its top tier and scaled into the box, and that one transform is
applied to whatever is standing -- so nothing is clipped, and the hall does not
shrink or jump as pieces are added.

**The grounds get a frame of their own.** Fitting the yard in with the building
made every bit of yard cost the hall its size. The yard is centred on the hall's
`yard` point, sized against the finished box, never narrower than what stands on
it (anything past its edge reads as floating), and at the top tier as big as
anything that could ever stand on it -- or the forge yard comes out smaller than
the weapon racks it replaced. The frame grows down and sideways to take it, and
the city view lays the capital out smaller if that frame would pass 250 pixels.

**Wings are drawn behind the hall, whole.** Drawing the top of a tall wing in
front of the hall was tried, and read as a wing half on the building and half off.

### What the art needed

The bible's prompts were checked side by side on magenta, and several failed only
once composited. They are written up as QA round 4 in the bible:

- Wing roofs that "continue past the frame" show as a hard cut edge wherever a
  wing rises above the hall's roof. The totems and the cathedral were re-rolled
  without them.
- "Blank flat wall" wording blanked every wall, not just the joining one.
- A blank attachment wall taller than the hall shows above the hall's roof, where
  nothing covers it.

Two notes for whoever drops in the next file. The pipeline takes the newest file
whose name, minus any note in brackets, is the module's name -- "Cathedral (half
wall)" is not "Cathedral wing", and was silently ignored twice. And a re-drawn
chassis moves every hand-marked point unless it is the same picture: the Grand
Hall's horizontally swapped art was compared against the old art flipped, pixel
for pixel, before it replaced it and the layout stopped flipping it.

`palaceLayout` is the only place this arithmetic lives. The city view draws its
output, and `tools/palace-layout.run.test.ts` dumps the same output so the capital
can be looked at offline -- every arrangement here was judged from that dump,
against the game's own numbers rather than a second copy of them.

### What is left

- **Yields, if ever.** Deliberately not now. If a module is ever worth something
  it wants its own arm, and section 109's table is the baseline it has to beat.
- **The map.** The capital still draws as a city like any other; the palace lives
  in the city view. A tile is thirty-two pixels and a palace is a picture, so
  this is a deliberate stop rather than an omission.
- **The two stylistic calls the bible left open**: the orc banner line jumps in
  material between tier one and tier two, and the orc chassis is busier than the
  human one. Both are visible now that they composite, and both still look fine.
- **The Chapel Wing prompts** still carry the roof-past-the-frame wording. The
  shrine annex and the chapel composite well enough; a re-roll should borrow the
  totems' rewritten prompts rather than repeat the round.

## 68. Unit upgrade branches: thirty-six advances, and one unsolved problem

Drafted in `art_src/unit upgrades/`, with two bibles and seventy-two images
(thirty-six upgrades and an attack animation each). Every one of the twelve base
creatures gets a linear advance and then two branching ones -- Footman into
Veteran, Sergeant or Shieldwall; Dragon into Elder, Rider or Wyrm.

**The blocker is named in the bible and is real.** Several upgrades are combat
rule changes -- "ignore the first point of damage", "ignore intervening units"
-- and the existing `TechFlag` enum is army-wide or global. There is no
mechanism for a unit-specific rule that arrives from an advance. The bible's own
suggestion is a per-unit perk list rather than a global flag, and that is almost
certainly right: `PERKS` already exists, already attaches to individual units,
already has `only` and `flag` fields, and section 11 built it for exactly this
shape of effect. **Resolve that in code before wiring any of the thirty-six.**

**And it collides head-on with section 57.** The tree is forty-five advances and
a side currently finishes holding about twenty-three of them -- half. That was
measured as a problem in section 56, and beakers per trade were raised to 1.25
in section 57 to fix it. **Adding thirty-six advances makes the tree eighty-one
and takes a side straight back to holding under a third**, undoing that work and
more. Any version of this has to come with a decision about whether upgrades are
part of the same beaker pool or a separate track -- and if the same pool, the
reachability measurement in section 57 has to be re-run, not assumed.

Suggested order: perks-not-flags first, then one creature's branch end to end as
a vertical slice, then measure reachability before the other eleven.

## 69. Barbarians: a third party, and what that does to every measurement here

Drafted in `art_src/barbarians/` -- a bible and twelve sprites across several
themed bands, each tiered grunt / elite / leader. Faction-neutral aggressors
with no diplomacy, existing to punish undefended borders and to give both sides
a common enemy occasionally.

The design is thought through: grunts lose to a single garrisoned unit, elites
need two or a defended city, leaders are a punishment spike for ignoring a
threat. Each band has its own palette so the threat type reads at a glance.

**The thing to say out loud before any of it is built.** Every measurement in
this file is two players. `state.players` is a pair, wins are counted as
orc-against-human, and every sweep from section 20 to section 65 assumes a game
with exactly two sides in it. A third actor that takes cities is not a new unit
type; it is a change to what a game *is*, and it would invalidate the balance
baseline the same way section 55's march fix did -- except deliberately, and all
at once.

That is not an argument against it. It is an argument for building it behind a
setting that defaults to off, so the existing arms stay runnable and barbarians
can be measured as an arm rather than becoming the new floor under everything.

**Cheapest honest version first:** one band, grunts only, spawning in unowned
terrain, no cities taken. That answers "does a third party make the game better
to play" without touching the win conditions, the supply chain, or anything
section 4i argued about.

## 70. Soldier Posting: content bought with soldiers rather than coin

A structure that raises what a city will put up with **while somebody is
standing in it** -- martial law, in the sense Civ2 meant it. Working title
Orc Posting / Soldier Posting, and the blurb writes itself: *a friendly
reminder that you are being watched*.

### Why this one is worth trying, in a way the other content levers were not

Every existing way out of a riot is bought with **trade**: a Totem or Chapel
costs shields and then upkeep, Placating spends the city's whole production, and
the calm share of the three-way split spends empire-wide trade. Section 21
measured the disorder trap and fixed it; section 45 added the trade split and
rush-buying. All of them are the same currency wearing different hats.

This one is bought with **soldiers**, which is a currency the game already
charges for elsewhere: units cost shields in upkeep beyond `freeSupport`, and a
soldier standing at home is a soldier not standing on somebody else's city.
**That opportunity cost is the mechanic** -- it is not a discount on happiness,
it is a choice between a quiet city and a bigger push.

**And the denominator is the interesting part.** Section 17's rule of thumb is
that a mechanic denominated in X favours whoever is better at X, which is why
both settler brakes landed on the Horde -- they were denominated in city size.
This one is denominated in *soldiers*, and the Horde is the faction whose whole
identity is having more of them. Section 20's re-check has the Horde still
rioting at over twice the Kingdom's rate, so it is also the side that needs it
most. That is the first content lever in this file whose denominator points the
right way, and it is the reason to prefer it over another building that costs
gold.

### What the code already says, and one gap it reveals

`needsGarrison` exists and does most of this: a building carrying it pays only
while somebody is standing in the city, and `isGarrisoned` already ignores
settlers, so a peon cannot hold a town down by looking stern.

But its comment says it *"only ever gates economic output"*, and that is
enforced by accident rather than on purpose: `sumBonus` checks the flag for gold
and science, while `contentLimit` reads `contentBonus` straight off the building
with no such check. **A building declaring both flags today would hand out its
content bonus unconditionally.** That is a latent trap for whoever writes this
building, and it should be fixed in the same change rather than discovered.

### The design questions, in the order they matter

- **In the city, or nearby?** In-city is `isGarrisoned` and is nearly free to
  build. *Nearby* needs a radius and lets one stack quiet several cities at
  once, which is the version that amplifies whoever already has the bigger army
  -- the trap sections 4c and 4e measured. Start in-city.
- **Flat, or per soldier?** Flat is a switch; per soldier is a dial that a large
  empire can max out everywhere. Flat, capped, is the safer first version, and
  it keeps the mechanic legible: one soldier, one quiet city.
- **Does it stack with a Totem?** Probably yes but with a low ceiling, or the
  two together make disorder a solved problem and section 21's work stops
  mattering.
- **What does it cost when there is nobody in it?** An empty Posting should
  probably still cost upkeep -- an empty barracks does -- so that garrisoning
  everywhere is a real decision rather than a free option taken once.

### Inspired by the complaints, not the mechanisms

The point is not to reimplement a Civ happiness system. Those have been argued
about for thirty years and the arguments are more useful than the designs.

**The complaint this idea walks straight into.** Martial law in every game that
has had it produces *parked units* -- soldiers standing in a city doing nothing,
which is boring to own and worse to look at. In this game it would also make
both sides less aggressive, which is section 4i's oldest problem and not one to
reopen for a happiness building.

There is a fix that suits this game specifically: **let the cheapest unit count
as much as the best one.** The Posting asks for a body, not a hero. Park a
goblin, keep the ogres for the war -- which is exactly the joke the Horde is
built on, costs upkeep rather than fighting strength, and means the mechanic
never competes with the army for anything but shields. If it turns out that a
Ten Orcs garrison should be worth more than one goblin, that is a dial, but the
default should be a body.

**The other complaints worth designing against, none of which need copying:**

- **A happiness cap that punishes expansion.** Whole-empire happiness leashes
  are the most disliked version of this idea in the genre: one bad city taxing
  everything makes success feel like a penalty. Everything here stays per-city
  for that reason, and `contentLimit` already is.
- **Opacity.** The usual complaint is not that a city riots, it is not knowing
  why. This file is well placed on that -- section 45's advisors already report
  rioting and restless cities, and section 64 taught them to name the screen a
  player should go to. A Posting should say what it is doing on the city panel,
  not just quietly add a number.
- **Micromanagement as difficulty.** Sliders and specialist-shuffling are busy
  work rather than decisions. The three-way split in section 45 is one dial for
  a whole empire, deliberately, and the AI manages its own. A Posting is a
  build-it-once decision, which is the same shape.

**The genuinely good idea worth stealing** is not a mechanism at all: later
games in the genre made unhappiness *legible and local* -- you can see which
city is unhappy, why, and what would fix it. That is a presentation goal for
whatever this becomes, and it is cheap here because the city panel already shows
the content limit and the citizen faces.

### How to judge it

Same two numbers as everything else in this file, on two seed sets: the win
split, and **disorder as a share of city-turns per side**, which section 20 and
section 21 both track and which is currently 13.7--14.9% for the Horde against
6.2--7.8% for the Kingdom. If this closes that gap without moving the win split
much, it has done exactly what it was built for. If it moves the win split, the
thing to check first is whether it is being used as a *military* buff --
soldiers parked at home are still soldiers, and a rule that pays you to keep
them there could quietly make both sides less aggressive, which section 4i
would not thank anybody for.

**Not before the balance is watched.** Sections 68 and 69 are parked pending
played games, and this belongs in the same queue: it is a third change to the
happiness economy in a file that has already measured the last two.

## 71. Four things reported from a played game at turn 129

### The camera fix in section 62 did not work, and this is why

Section 62 gave death entries a position, because `worthWatching` refuses
anything without one. That was necessary and not sufficient: the drain loop
checked for a *picture* first and `continue`d past the camera when there was
none, and `effectFor` gives `kind: 'bad'` no picture at all. **Deaths reached
the line that needed the position and were skipped before it.** Reported again
from play -- a goblin hit off screen, and the view stayed put.

The same coupling dropped the camera during a busy turn. Once `EFFECT_BURST`
animations were queued, every later entry was skipped whole, so the fight worth
watching was lost exactly when there was a lot of fighting.

**Now decided separately.** Where to look is worked out for every entry that has
a position and can be seen, before and independently of what to draw. The lesson
is the general one: an interface decision that rides along inside another one
inherits every early return the first has.

### Gridlines over the void

The grid ran the full width and height of the *viewport*. The fog pass repaints
unexplored **tiles**, so it covered the grid inside the map and never touched
anything beyond the world's edge -- where the lines survived, drawing a tidy
grid over nothing. Now bounded by the map rather than the window.

### The retake protection has now confused a player twice

At turn 238 a dragon would not enter an undefended Duke's Rest. At turn 129 an
ogre could not retake Bonechew, **a city the player founded** and lost two turns
earlier, with the army standing right beside it. Both are section 4i's
protection working exactly as designed, and both read as the game refusing a
legal move.

The move is correctly *not* spent -- a refused move should not cost a turn --
but that is itself what makes it feel broken: you can try repeatedly and nothing
happens.

**And it swung.** `actOn` starts the attack animation *before* `tryStep`
resolves, deliberately, so that a unit which dies attacking is still seen to
attack. The cost of starting early is that a refused move had already swung by
the time anybody knew it was refused. So the ogre visibly attacked a city that
then sat there unharmed -- which is not a rule reading oddly, it is the
interface stating that an attack happened when none did.

That is the actual defect behind both reports, and it was missed twice while
the message was treated as the problem. Fixed by cancelling the swing when the
outcome comes back blocked, which keeps the die-attacking case: verified in the
running game both ways round -- a refused move now leaves the animator idle, and
a goblin that attacks a footman and loses still plays its swing while dying.

The lesson generalises past this rule: **an animation that starts before its
outcome is known is a claim the game has not yet checked.** Anything else
started optimistically wants the same treatment.

Two reports is a pattern rather than bad luck, and the message alone has not
fixed it. Worth considering, in order of how little they disturb section 4i:

- **Say it on the map, not only on the refusal.** A city that cannot be taken
  yet could carry its countdown the way a resettling city does in its own panel.
  The player would stop trying, which is the actual complaint.
- **Let the founder back in sooner.** Asymmetric protection -- shorter, or none,
  for the side that founded the place -- keeps the see-saw fix for conquest
  while not telling somebody they may not walk back into their own town. This
  changes section 4i's rule and wants measuring, not assuming.
- **Leave it.** Defensible: it is load-bearing, and section 23's re-check showed
  how much of this file rests on games ending rather than see-sawing.

### A dominance win reads as a points win

The game ended at turn 137 by dominance -- the Kingdom held three quarters of
the world for ten turns, which is section 23's backstop firing as intended. But
the screen shows the **points table** underneath, so an ending that means *you
were beaten* looks like an ending that means *time ran out and they had more
stuff*. The flavour line says the right thing and the numbers under it argue
with it. Worth separating the two endings visually.

### The capital still looks like every other city -- DONE

First read as section 67, the palace modules, which was the wrong thing: the
art meant here was already sitting in `art_src/cities/` as **nine settlement
overlays**, drawn and never processed. The pipeline only knew about the six size
tiers, so `city capital overlay.jpg` and eight others had never been converted
at all.

Now processed and wired. The capital wears its banner instead of the drawn
crown -- which stays as the fallback, since every other piece of art in this
game is optional and this one should be too. A second badge in the free
bottom-left corner says what the place is currently suffering.

**Every state is read from something the rules already track**, rather than
invented to justify a picture: `disorder` is the riot flag, starvation is a food
deficit, a siege is somebody else's fighter standing adjacent, resettling is the
timer capture sets, supplied is `suppliesArmy`. No new game state.

**One badge at a time, worst news first**: besieged, then rioting, then
starving, then resettling, then supplied. A city can be three of those at once
and three markers stacked at twelve pixels is a smudge rather than information,
so the order is the judgement -- about to be lost beats producing nothing, which
beats shrinking, which beats a temporary state, which beats good news.

**Only on cities the viewer owns.** A starving or besieged marker on somebody
else's city would report the inside of a place the player has only looked at
from the outside, which is a fog-of-war leak with a picture on it.

## 72. Three settlement overlays with nothing to attach to

> **Two of the three are attached. See section 92.** Celebration got its
> condition when section 70 landed, exactly as predicted below. Idle turned
> out to have a better meaning than this section credited it with. Damaged
> still has no home, for the reason given here.

`celebration`, `idle` and `damaged` are drawn, processed and unused, because the
game has no state that means any of them. Recorded here rather than left in the
folder to be rediscovered.

- **Celebration** wants a *notably content* city -- comfortably under its
  content limit, or growing steadily. Nothing tracks that today; `contentLimit`
  is only ever compared against size to decide disorder. It is the most
  appealing of the three, because the happiness economy is currently all
  punishment and no reward, and section 70's note on designing against the
  complaints says the same thing from the other end.
- **Idle** presumably means a city with nothing worth building. `autoBuild`
  means a city always has *something* queued, so this would have to mean
  something like "on a standing order with no structure available", which is a
  real state but a thin one.
- **Damaged** has no home at all: cities have no health. It would need either a
  siege mechanic that wears a city down, or a re-reading as "recently sacked",
  which `ruined` already covers.

None of these is worth inventing state for on its own. Celebration is the one to
take if the happiness work in section 70 happens, since it would then have a
condition worth drawing.

## 73. Keyboard shortcuts, and the three that were advertised but dead

The game had a reasonable set of keys and two places that disagreed about them.
The unit panel prints its own -- `Fortify (F)`, and the ability buttons read
theirs straight out of `ABILITIES` -- while `onKeyDown` had a hand-written
switch. They drifted: **Reload, Split and Drain each printed a key that did
nothing**, because only `ranged` and `heal` were ever wired.

Abilities now answer to the key on their own button, looked up in `ABILITIES` at
the point of use, so adding an ability gives it a working key for free. A unit
without the ability still ignores the key, which is why pressing `R` at an
axethrower does nothing -- it stopped being artillery in section 39.

**Added, all of them things that previously needed the mouse:**

| | |
|---|---|
| `,` `.` | previous / next city, in founding order |
| `O` | open the city under the selected unit |
| `+` `-` `0` | zoom in, out, back to the middle |
| `?` | the list of keys |

City cycling sorts by id rather than by anything the game changes. Sorting by
size would mean pressing the same key twice could land you back where you
started, because the list reshuffled underneath you.

### The list is generated from the table the handler reads

Most of these were undiscoverable. The unit panel prints the five or six on its
own buttons; the screens, the grid, the zoom and the sound were findable only by
reading the source. `?` now prints all of them, and the abilities are generated
from `ABILITIES` rather than retyped, so **a shortcut that is listed is a
shortcut that works** -- which is exactly what went wrong before.

**Still missing, deliberately.** There is no key for Disband: it destroys a unit
and the only confirmation is a button that says so. A bare letter for that is
how somebody loses a Ten Orcs to a typo.

## 74. Two things that looked like gridlines, and a countdown nobody could see

### The seams were never the grid

Reported twice. The first fix was real and fixed a different bug: the grid ran
the full width and height of the *viewport*, and the fog pass repaints
unexplored **tiles**, so lines survived past the world's edge where nothing
repainted them. That was worth doing and did nothing about what was actually
being seen.

The second attempt snapped each fog rectangle to whole pixels, which cannot
work: this display reports `devicePixelRatio` **1.5**, so a whole CSS pixel is
one and a half real ones and "snapped" edges still land mid-pixel. Two tiles
that abut exactly each cover the shared edge partially, and two partial fills
composite to about three quarters rather than one. Three quarters of black over
bright terrain is a pale line, and twenty in a row is a grid.

**Fixed by filling the union instead of the tiles.** Unexplored and
explored-but-unseen are gathered into one `Path2D` each and filled once, so the
interior edges do not exist to seam. Verified with the grid off -- which is what
finally proved it was never the grid -- and again with it on.

The lesson worth keeping: **two bugs can look identical**, and fixing one while
the other survives reads as the fix not working. It took toggling the grid off
and seeing the lines stay to stop guessing.

### The dominance clock ran in silence

A played game ended on turn 137. The condition was met fairly -- the Kingdom
held three quarters of the world from turn 127 and held it -- but the losing
player was told nothing for ten turns and then lost. A countdown nobody can see
is indistinguishable from the game stopping for no reason, and was reported as a
bug.

A first attempt logged the countdown every turn and **repeated itself six times
a turn**, because `checkDominance` runs more often than the turn advances. That
is a good argument against the log for this: a line that repeats is a line
people learn to skip.

**It is an advisor's job.** `Situation` now carries `dominance` -- how many turns
are left and whose side it favours -- and both trade advisors lead with it,
above their own money, because there shortly may not be a treasury. The log says
it once, when the clock starts, and then keeps quiet.

## 75. The advances screen: come back, commit, and ask somebody

> **Built. See section 89 for what was made of it**, including the one
> question this section said to check first: beakers do bank, so declining
> was merely odd rather than a trap, and it is now not possible anyway.

Three things from play, which together are one complaint: choosing what to
research is the least supported decision in the game.

### Closing the Orcpedia should go back to the advances screen

Clicking an advance opens the Orcpedia over the top of it, and closing that
closes everything, so looking something up costs you your place. `openModal`
has no notion of a stack -- the Orcpedia is opened from three or four places and
each one currently gets the same behaviour, which is right everywhere except
here. Wants a "return to" rather than a general modal stack, which would be a
larger change than the problem deserves.

### You should not be allowed to research nothing

There is no reason to be able to decline. Beakers accumulate regardless, so
choosing nothing is choosing to throw them away, and nothing in the interface
says so. Either the screen refuses to close without a pick, or -- better --
picking nothing quietly means "carry on with the cheapest thing", the way
`nextProduction` already does for cities. The second is kinder and matches a
pattern the game already uses.

Worth checking what the game does with unspent beakers today before choosing:
if they bank, declining is merely odd; if they evaporate, it is a trap.

### An advisor should suggest one, tongue in cheek

The council already exists, already has an arcane advisor on each side whose
whole character is wanting the next advance, and already reads a `Situation`. A
suggestion on the advances screen is a legitimate utility -- most players will
not know which of six branches leads anywhere -- and it is funnier coming from
somebody with an obvious agenda than from a neutral hint.

The joke writes itself and the utility is real: the Archmage recommends the
magic branch, the Blademaster recommends whatever ends in a bigger weapon, and
the Ogre Quartermaster recommends whichever is cheapest because he has seen the
figures. **They should not agree**, and the player picking between three
self-interested recommendations is a better tutorial than one correct arrow.

Section 46's `Topic` and `retorts` machinery is the same shape and could carry
it: a recommendation is a line with something to disagree about.

**The military advisor always wants a war advance**, and should. That is the
whole design: he is not a hint system with a helmet on, he is a man who has one
idea. The Blademaster recommending axes while the Death Mage recommends anything
at all involving the word *arcane* is the joke and the tutorial at once, and
neither of them is lying -- both branches do lead somewhere.

The thing that makes it a utility rather than a gag is that **the recommendations
have to be real**: each one should name an advance that is actually reachable
now, not a favourite that is four prerequisites away. An advisor who recommends
something you cannot pick has told you nothing, twice.

## 76. Push and pull: the advisors know things nobody is being told

> **Built, by section 88.** Both alerts exist as crises: two or more cities
> rioting, and the treasury keyed on **runway** exactly as this section asked.
>
> The interesting part is what turned out not to be needed. This section
> reasoned that "losing money consistently" is a *trend*, that nothing in the
> game remembers a previous turn, and that it therefore wanted a schema change
> -- a ring of recent `goldPerTurn`, or the turn the balance last went positive.
> None of that was built, because **runway is not a trend**: `gold / -goldPerTurn`
> is a number about right now that answers the question the trend was a proxy
> for. The last paragraph below had the answer in it and this section did not
> notice.

Everything the council says today is **pull**. It waits in a panel until you
open it, so the game can be quietly going wrong for twenty turns while six
people who noticed say nothing.

Section 74 built the first **push** for exactly this reason -- the dominance
clock now announces itself once and then lives in the advisors -- and that split
is the pattern worth generalising rather than a one-off.

Two alerts asked for, and they are not the same difficulty.

### High discontent -- mostly already there

`rioting` and `restless` are in `Situation` and four advisors already have lines
about them. What is missing is only the push: nothing tells you the turn a
second city starts rioting unless you happen to open the panel. Cheap, and the
dominance warning is the template -- say it once when it crosses, not every turn
while it stays true, which is the mistake that first version made.

### Losing money consistently -- needs something the game does not have

This one is a **trend**, and nothing in the game remembers a previous turn.
`Situation` is built fresh each time it is asked for, `Player` has a `gold`
figure and no history, and a save has no room for one either. "We are losing
money this turn" already exists and is not what was asked for -- somebody one
turn into a bad patch does not need telling.

So this needs a small, honest piece of state: a short ring of recent
`goldPerTurn`, or simply "the turn our balance last went positive". The second is
one number and answers the question directly, which is the version to try first.
Whatever it is, it wants to survive a save, which means it is a schema change
rather than a UI one.

**And it should stay quiet until it matters.** A treasury of eight hundred
dropping by three a turn is not an emergency; the same drop with forty gold left
is. The alert is about the *runway*, not the slope -- which is also the version
that cannot fire on turn three and teach everybody to ignore it.

## 77. Why the Kingdom out-produced the Horde at turn 143, and what says so now

Asked from a played save. The answer is not a balance rule, and it is worth
writing down because the numbers look like one.

| at turn 143 | orc (played) | human (AI) |
|---|---|---|
| **advances** | **8** | **26** |
| cities in disorder | **4 of 8** | 0 of 6 |
| buildings | 6 | 16 |
| units | 9 | 50 |
| gold | 11 | 1145 |
| trade to calm | 6/12 | **0/12** |

The Horde had *more* cities and *more* population and was losing on every other
count, which is the shape of a spiral rather than a disadvantage.

**The single decision was `joy-making`**, which unlocks the Totem. It had never
been researched, so no city could build anything that calms anybody. Riots
followed; three cities were set to Placating and two to Study, so five of eight
were producing nothing buildable; that starved both shields and trade; and trade
is what buys advances, including the one that would have ended it. Meanwhile the
Kingdom had chapels everywhere and spent **nothing at all** on calm.

Nothing in the game said any of this. The player was spending half the trade
slider on calm *and* three cities' entire output on placating, and still rioting,
with no indication that the fix was an advance rather than more of the same.

### What now says it

The domestic advisor on each side leads with it when cities riot and nothing
that would calm them can be built, **and names the advance**:

> Four cities rioting, boss, and we got nothing to build at dem. Da clever ones
> say we need *Joy Making*. I do not know what dat is. Dey do.

Checked against the save itself, which is where the wording came from. It is a
`the-spiral` topic under section 46, so it is contested: the Death Knight offers
to take a city that already has one instead, and the Archmage points out that
this is one advance out of a whole tree.

**`calmAvailable` and `calmNeedsAdvance` are new on `Situation`** and are
deliberately separate from `calmBuildings`, which counts what is standing. A
player rioting with no Totem may be failing to build one or unable to, and those
are opposite problems with opposite answers.

One bug found writing it: the advance lookup filtered on `!t.faction ||
t.faction === player.faction`, and Joy Making is `faction: 'both'` -- a real
value, not an absent one. The lookup found nothing, reported no such advance,
and quietly turned the advice back into an observation. It said `needs "null"`
in the first run against the save, which is the only reason it was caught.

### And you can now see who is worth asking

Section 46 made advisors clickable when somebody would argue back, and the only
way to tell was hovering and watching the cursor change, which is not a thing
anybody does to six portraits in turn. Two marks now sit on the portrait corner:

- **a speech bubble** -- ask this one, somebody will disagree
- **a thought bubble**, quieter and smaller -- something they mind about is
  happening, but the room agrees
- **nothing** -- they are talking to fill the silence, which is most of them on
  most turns and is worth being able to see at a glance

Stock art, dropped in by hand, and processed by the same pipeline as everything
else -- they arrive with real alpha rather than a magenta background, so the
background pass reports "not removed" and that is the correct outcome.

## 78. Changing your mind about an advance should not cost everything

`setResearch` zeroed the banked beakers on any switch, with a comment saying it
"discourages dithering". What it actually discouraged was **correcting a
mistake**. Section 77 is the case: a player forty turns into a spiral, rioting
everywhere because the advance that unlocks a Totem had never been taken, could
only go and get it by throwing away all their accumulated work. The rule
punished the one move that would have saved the game.

**Now the work carries over, and only the surplus is at risk.**

- Switch to something dearer, or something you cannot yet afford: nothing is
  lost, and the study simply continues toward the new target.
- Switch onto something you have **already paid for**: you learn it at once, and
  whatever you had banked above its price is gone.

That asymmetry is the whole design, and it is deliberate: **finishing a study on
its own keeps the change** -- `addBeakers` subtracts the cost and banks the
remainder -- while reaching sideways for something cheap forfeits it. So a
player sitting on a large pile can always pivot, and pivoting onto something
trivial to escape a mess costs them the pile. A real decision with a real risk,
rather than a fine for changing your mind.

The log says so when it happens, because an advance that arrives silently
because it was reached sideways is one the player does not know they have:

> *Joy Making was already paid for. The surplus is not coming back.*

`learn()` was extracted from `addBeakers` so both routes announce an advance
identically -- what it unlocked, in units and buildings. An advance reached by
switching should not be quieter than one reached by waiting.

**Still refused:** anything whose prerequisites are missing. Free to change your
mind is not free to skip the tree, and there is a test that says so.

## 79. Troll regeneration is the one ability that compounds with the ladder

Asked directly: does a Three Trolls regenerate like a single troll does? In
health, exactly. In what the healing is *worth*, not remotely -- and the
difference is worth writing down, because it looks like a bug and is being kept.

`regenMultiplier: 2` lives on the creature, and `makeVariant` copies it to
`troll_x2` and `troll_x3` unchanged. Health does not scale with the count
either -- `hp: c.hp`, a flat 15 whether it is one troll or three, which is
sections 31 to 33 and the most important number in the game. So all three
recover the same absolute points per turn.

The interaction is with **section 32**. `aliveCount` is derived from
`hp / type.hp`, and `headcount()` multiplies attack *and* defence. So healing a
count unit does not top up a health bar: **it regrows the dead.** Measured,
fortified and in supply, starting at 1 hp:

| | turn 1 | turn 2 | turn 3 |
|---|---|---|---|
| Troll, field | 6 hp, str 1.00 | 11 hp, str 1.00 | 15 hp |
| Three Trolls, field | 6 hp, **str 0.67** | 11 hp, **str 1.00** | 15 hp |
| Three Trolls, in a city | 11 hp, **str 1.00** | 15 hp | |
| Three Trolls, barracks | **15 hp, str 1.00** | | |
| Ogre, field (regen 1) | 4 hp | 7 hp | 10 hp |

A single troll healing from 1 hp buys survivability only; it was already
swinging at full strength, because a singleton never degrades. A Three Trolls
healing the same points goes from a third of its strength to all of it -- two
turns in the field, one in a barracks. A stack that walks out of a fight on its
last hit point has permanently lost nothing.

Sections 31 and 32 flattened health precisely so that a rung of the ladder could
not buy N times the damage *and* N times the health for a linear price. This is
a version of that returning on a delay, and it is the only ability in the game
that does.

**Kept, deliberately, and not measured.** Three reasons, in order of weight:

1. **It has not overperformed in real games.** Reported from play, which is the
   evidence that counts here.
2. **The cost is already linear** -- 42, 84, 126 -- so a stack pays three times
   for the ability as well as for the bodies. The creature note has always said
   the price is dearer than the raw numbers justify because regeneration never
   appears in a value figure (section 35).
3. **It only pays out if the unit survives**, and attrition makes that least
   likely exactly when the unit is most damaged. A Three Trolls at 1 hp fights
   at a third strength and usually simply dies, which is the natural brake.

Thematically it is also the single most correct thing in the roster: the reason
to field trolls is that they knit back together. The note exists so that nobody
-- including a future pass through this file -- reads `aliveCount` against
`healUnits` and quietly "fixes" it.

## 80. Two ways of having to click twice, and the saves that found them

Reported together from play, and they turned out to share nothing but the
symptom. Worth recording as a pair anyway, because "I have to click it twice"
was the whole report and the two causes are in different subsystems.

### The promotion menu asked again

A unit built in a barracks arrives already promoted, so the end-of-turn chain
asks what it has learned. Answering re-opened the same menu.

The chain drained its queue **inside** `close()`, and every button in the game
answers with `close(); onDo(...)`. So the next question was asked partway
through the click that answered the last one, before the perk had been
recorded. It found the unit still owed one and asked again.

The second symptom is the one nobody could see: picking twice appended a second
perk, so the unit banked **two perks for one rank**. `owedPerks` clamps at zero,
so nothing complained. Measured on the old code, from a fixture save:

| | after one click |
|---|---|
| before | menu still up, still offering all six perks |
| after | moves on to the next question |

and the unit afterwards went from `rank 1, perks ["bloodied", "dug-in"]` to
`rank 1, perks ["bloodied"]`.

Queued callbacks now run once the handler that closed the modal has finished,
which fixes it for every `close(); onDo(...)` rather than for promotions alone.
The perk menu records its answer before dismissing; the follow-up ask for a unit
owed two waits for the close instead of trying to open underneath the menu it
came from; and the chain waits when it finds a modal up rather than giving up,
which used to mean the turn's remaining questions were never asked at all.

**This is the second bug from that seam** -- the comment in `promptPending`
describes the first, where three questions asked in a row meant only the first
ever opened. So it has tests now, against a twenty-line document stub rather
than jsdom: what is under test is *when* callbacks fire, not how HTML parses.

### The city took the second click

Nothing to do with modals. `onLeftClick` gave the tile to a unit standing on it
and the city only to the second click. Resting units were already excepted --
they are drawn as a number on the city rather than on the tile, so selecting one
would select something invisible -- but a unit with **no orders yet** was not.

Which is why it started exactly when a city finished building something: what a
city builds stands on its tile awake. Measured, nothing selected, a fresh unit
in the city:

| | first click | second click |
|---|---|---|
| before | nothing opens | city panel |
| after | city panel | |

Your own city now wins its tile outright. The cost is that selecting a unit
standing in a city is a click inside the panel rather than a click on the map,
so the panel lists **everything** standing there now, not only what is resting
out of sight -- `unitsInCity` beside `garrisonOf`, which still counts only the
hidden ones because that is what the number drawn on the city is for. A unit
with no orders reads as `ready` rather than `none`.

### Fixture saves

Reaching the barracks report by playing is twenty turns, which is why the first
attempt at it was reasoned rather than watched. `fixtures/` now holds six saved
games that load straight into a situation worth looking at: a unit owed one
perk, one owed two, a barracks about to finish, a city set to ask, a rioting
city, a full treasury.

Generated by `tests/fixtures.test.ts` and round-tripped through the real save
format, so a rules change that invalidates a scenario fails the suite rather
than leaving a save that quietly loads into something else. Byte-identical on
regeneration, so rerunning the suite does not churn them in git.

Both bugs above were then reproduced *and* the fixes confirmed against these,
by driving the running game -- including the dev server's `/@fs/` path, which
loads a fixture into a save slot without going near the file picker.

## 81. The sweep harness: the methodology, as code

Every balance question so far was answered by a script written from scratch for
that question. The methodology was sound and lived nowhere -- in section 59, in
section 60, and in whoever last ran one. Two sweeps were invalid in ways that
looked like results.

`tools/sweep.ts` is that methodology as code. `npm run sweep` runs whatever
`tools/sweep.run.test.ts` is currently asking; **the runner is the question and
the harness is not touched.** It is behind its own vitest config rather than a
skip flag, because it plays hundreds of whole games and has no business in a
suite that runs in a minute.

### What it refuses

**Two arms that are secretly the same.** Section 59: `git stash push -- <paths>`
rejects the entire pathspec when any one path is untracked, so a control arm
that stashed `src/` next to a new file stashed nothing and ran the new code
twice. The output was two arms identical to the decimal, which reads as "the
change did nothing".

Every lever a sweep may move is named in `LEVERS`, and each arm is applied and
read back **before any game runs**. Two arms that leave the settings identical
throw, and they throw in a second rather than half an hour in. The levers are
restored afterwards in a `finally`, so a sweep cannot poison whatever runs next.

**A single seed set.** Section 19's resettlement numbers came back "costs the
Horde three games" on the tuned seeds and reversed on the held-out ones, 54-54
against 50-58. `TUNED` and `HELD_OUT` are both there by default, 54 games each
-- eighteen seeds on each of three map bases, because 54 seeds off one base can
hand both arms the same unusual continent. Wins are reported per set and never
pooled, since pooling is how a result that exists only on the tuned seeds
survives into an average that still looks like evidence.

### One game runner

`playGame` was private to the balance regression, so every sweep grew a
near-copy and the copies disagreed: one of them read fights off the tail of a
trimmed log and reported none. `tests/balance.test.ts` now imports the same
function, so the regression and every sweep count fights and captures
identically.

### What it costs

Quoted before it starts, not after it finishes. Section 60's table says 54 games
took 2.6 to 4.5 minutes -- 2.9 to 5.0 seconds a game. A run today came in at
**8.2**, and the reason is in that section: cost tracks total simulated turns,
not games. Those older runs averaged 110 to 132 turns because somebody won;
games now reach the 300-turn limit far more often.

`SECONDS_PER_GAME` is 8, and every sweep prints what it actually took against
that number, so it gets recalibrated from real output rather than guessed at
again. A full two-arm sweep is 216 games, about half an hour.

`SWEEP_PER_BASE=1` runs the same arms in a minute, which is how you find out
that an arm throws without finding out half an hour in.

## 82. The Horde wins a third of its games, and the reason has moved

The militia sweep in section 81 was asking about militia. It answered that (no
effect on wins) and incidentally measured something larger: across its 108
control games, **the Kingdom won 71 and the Horde 37**.

That is 34%, about 3.3 standard deviations from even, so it is not the sample.
The balance regression has been passing throughout, because it only asserts that
neither side is hopeless -- and neither side is.

### Section 61's founding gap has inverted

Re-run with the same instrumentation on today's build, 54 games a set:

| per game | orc (tuned / held-out) | human (tuned / held-out) |
|---|---|---|
| settlers built | **12.70 / 12.24** | 10.65 / 10.52 |
| cities founded | **10.96 / 10.57** | 9.35 / 8.96 |
| cities lost | 5.63 / 5.13 | **4.07 / 3.07** |
| mean cities held | 5.66 / 5.65 | 6.10 / 5.98 |
| cities at the end | 5.07 / 4.69 | **7.50 / 7.78** |

Section 61 had the Horde building a quarter *fewer* settlers (12.83 against
16.59) and founding a quarter fewer cities. Today it builds a fifth more and
founds a fifth more. Whatever closed that gap closed it and kept going.

**The Horde now out-expands the Kingdom and still ends with two and a half
fewer cities**, because it loses nearly twice as many. Founding is not the
problem any more. Holding is.

### It is not the guard rule

Section 61 left one thing unfinished: production priority when below target,
where rule 1 of `chooseProduction` builds a defender for an ungarrisoned city
*before* the settler rule is reached. That is now isolated, by asking the board
the same question the rule asks, every half-turn, without hooking the AI:

| share of below-target city-turns pre-empted by a guard | orc | human |
|---|---|---|
| tuned | 25.7% | **34.7%** |
| held-out | 25.1% | **32.8%** |

**The Kingdom is pre-empted more, on both sets.** The hypothesis was that the
Horde leaves its cities empty, builds guards instead of settlers, and falls
behind; the opposite is true, and the Horde is also the *less* ungarrisoned side
(17.6%/13.9% against 19.4%/17.4%). Recorded as refuted rather than quietly
dropped.

### Where it actually goes wrong: turn 100 onwards

Cities held, averaged over 54 games a set:

| turn | orc (tuned / held-out) | human (tuned / held-out) |
|---|---|---|
| 25 | 3.59 / 3.85 | 4.35 / 4.15 |
| 50 | 5.91 / 6.04 | 5.94 / 5.94 |
| 75 | **6.15 / 6.26** | 6.04 / 5.78 |
| 100 | 5.78 / 5.94 | 6.09 / 6.00 |
| 150 | 4.89 / 5.46 | **6.39 / 6.50** |
| 200 | 3.93 / 4.52 | 4.57 / 5.35 |
| 250 | 3.30 / 3.46 | 3.63 / 3.85 |

**The Horde is ahead at turn 75 and behind from turn 100.** It expands faster,
peaks earlier, and is rolled back for the rest of the game. Both seed sets agree
on the shape and on where it turns.

Research volume is not it: 24.1 against 23.4 advances, and 25.0 against 24.1.
The two sides learn about the same amount. What they learn it *into* has not
been looked at, and that is the obvious next question -- the Kingdom's line runs
through knights, archery and walls, and a rollback starting at turn 100 is the
right shape for a defensive roster arriving.

**Unfinished, deliberately.** The mechanism behind the rollback is not
identified, and this section says so rather than guessing. What is established:
the win rate is real and measured, the founding explanation is dead, the guard
explanation is dead, and the collapse has a start time.

## 83. The endgame was silent, and the ending did not say what it was

Four things from one screenshot and one finished game, all of them the same
complaint: the game knew something and did not say it.

### A selected unit did not mention what was wrong with it

The map draws a mark for burning, frozen, confused and spent. A mark cannot say
how long it lasts or what it does, and the panel -- which is what you are
looking at when you have picked a unit up to decide what to do with it -- listed
disarmed and out-of-supply and nothing else. Now it lists the statuses too, with
the effect and the turns remaining.

### The victory screen did not say how it was won

It showed the score breakdown, which is the *evidence*, and left the route to a
joke in the flavour line. A game won at the turn limit looked exactly like one
won by conquest except for a remark about totting up columns. There is now a
line that says which of the three it was, in as many words:

> **How it ended** — Points, the turn limit arrived and the columns were totalled

### Closing the ending left you nowhere

The victory modal could be dismissed onto a board that would never move again,
with no way forward but the toolbar. It is sticky now, and offers **Another Go**
and **Load a Game**.

**Continue playing** was queued here and is now built. See section 87.

### Nothing warned that the deadline was coming

Turn 300 arrived and decided the game on points, and nothing ever mentioned it
was on the way. **The dominance clock had exactly this complaint made about it
already** -- section 74, reported from a game that ended at turn 137 with the
loser never told. A countdown nobody can see is indistinguishable from the game
stopping for no reason.

Announced now at thirty turns and again at ten, once each, to both sides, with
where they stand:

> *30 turns to the deadline, and The Radiant Kingdom of Bram is ahead on points.
> Long enough to change that, if it is going to be changed.*

> *10 turns to the deadline... Long enough to finish something, not to start one.*

Thirty because that is roughly enough to still swing a points result, and ten
because by then it is about what can be finished. Said from the one place the
calendar actually advances, **not** from `beginPlayerTurn` -- that runs once per
player, which is how the dominance countdown came to say itself six times a
turn.

The advisors get the same clock, above even the dominance concern: that one is
somebody winning, this one is time running out on everybody and cannot be
reversed. They give the advice the score actually rewards, which is not the
advice they usually give:

> *30 turns left and we are losing on the counting. More citizens, more
> advances, more buildings. Both heads agree, which is rare.*

There is still no advisor popup on a critical event -- the advisors have to be
opened to be heard. The log carries the warning on its own so this is useful
without it, and the popup stays queued.

## 84. Level research, unequal armies: where the Horde's game actually goes

Section 82 left one question: research volume is level, so what do the two sides
research *into*? Instrumented over 108 games, at five checkpoints.

### The walls hypothesis is dead, and section 24 still holds

The two building rosters are mirrored item for item at matching prices in every
respect except defence -- Walls give the Kingdom **x2** for 60 shields, the
Broken Catapult gives the Horde **x1.35** for the same. That looked like the
answer, arriving exactly when section 82 says the rollback starts.

It is not, because **neither is ever built**. Per game, at the end:

| | orc | human |
|---|---|---|
| Walls | 0.00 / 0.02 | 0.04 / 0.11 |
| Broken Catapult | 0.19 / 0.41 | 0.00 / 0.00 |

Section 24 said those numbers were theory because nobody builds either one. That
was written a long time ago and is still true. Recorded as refuted; the
asymmetry is real and inert.

### Research composition is not the story either

Advances known, orc against human, tuned / held-out:

| turn | orc | human |
|---|---|---|
| 75 | 13.72 / 13.94 | 12.94 / 13.20 |
| 150 | 20.90 / 21.02 | 21.60 / 22.04 |
| 250 | 26.64 / 27.29 | 25.00 / 24.74 |

Level the whole way, and the Horde is marginally ahead at both ends.

### The armies diverge from turn 75, and that is the story

| turn | units (orc / human) | paper attack | paper defence |
|---|---|---|---|
| 75 | **30.15 / 30.00** | 89.09 / 101.13 | 61.83 / 87.75 |
| 100 | 31.40 / 39.21 | 114.85 / 145.90 | 70.98 / 111.33 |
| 150 | 28.00 / **42.83** | 119.52 / 181.88 | 66.02 / **120.42** |
| 250 | 28.43 / 38.75 | 142.93 / 214.54 | 72.43 / 109.89 |

**The Horde's army peaks at turn 75 and then shrinks.** 30.15 units to 28.00 by
turn 150, and it never recovers. The Kingdom's goes 30.00 to 42.83 over the same
stretch, a 43% rise. Held-out agrees throughout.

Its **defence is flat for the whole game** -- 61.83 at turn 75, 72.43 at turn
250, across 175 turns -- while attack climbs from 89 to 143. It is building
nothing that holds ground.

### Worse units each, and not more of them

The sharpest number is turn 75, where the two sides have the same advances and
the *same unit count*:

| per unit, turn 75 | orc | human |
|---|---|---|
| attack | 2.95 / 2.86 | 3.37 / 3.40 |
| defence | 2.05 / 1.99 | 2.93 / 2.93 |

The Kingdom's units are better on **both** figures. The Horde's are cheaper, so
the compensation is supposed to be *more of them* -- and there are not more of
them. Whatever the ladder is meant to buy, it is not being bought.

### The siege train arrives exactly on time

| turn | orc siege | human siege |
|---|---|---|
| 75 | 1.09 / 0.91 | **0.00 / 0.00** |
| 100 | 1.65 / 1.53 | 0.46 / 0.34 |
| 150 | 1.50 / 1.37 | 1.98 / 2.88 |
| 200 | 1.47 / 1.21 | 4.58 / 5.48 |
| 250 | 2.25 / 2.10 | **6.39 / 6.32** |

The Kingdom fields no siege at all until turn 75 and then builds three times the
Horde's by the end -- Ballistae, 8 attack for 45 shields. Section 82 put the
crossover at turn 100. This is what crosses it.

### And it out-builds the Horde about two to one

Buildings standing at the end, per game, on mirrored rosters at matching prices:

| | orc | human |
|---|---|---|
| happiness | 3.13 (totem + big) | **5.89** (chapel + cathedral) |
| money | 1.58 | **2.97** |
| research | 0.82 | **2.35** |

Same buildings, same costs, half as many of them.

### What this makes the next question

Equal research, converted into roughly half the army and half the buildings.
That is a **production** gap, not a research gap -- and section 82 has the other
half of it: the Horde founds *more* cities and holds fewer, with 31.8 citizens
against 47.4.

More cities, fewer citizens in them. The next question is why Horde cities stay
small, and the candidates are food, happiness, and the churn itself -- a city
taken and retaken is a small city. Not answered here.

## 85. Horde cities are not small. They are on fire.

Section 84 ended by asking why Horde cities stay small, given 31.8 citizens
against 47.4. Instrumented over 108 games, counting every gate on growth --
no surplus, disorder, still smoking from a capture -- from outside the rules.

**The question had a false premise.**

| over every city-turn | orc (tuned / held-out) | human (tuned / held-out) |
|---|---|---|
| mean city size | **5.68 / 5.83** | 5.52 / 5.80 |
| food grown | **14.00 / 14.21** | 13.03 / 13.59 |
| food surplus | **2.65 / 2.55** | 1.98 / 2.00 |
| turns to next citizen | **12.4 / 12.9** | 15.0 / 15.9 |

Horde cities are the same size, sit on **better ground**, run a **larger food
surplus**, and grow about **a fifth faster**. Nothing about growth is wrong with
them. Section 82's population gap is arithmetic on city *count*, not on size --
fewer cities, each of them fine.

### What is wrong is that they riot

| | orc | human |
|---|---|---|
| city-turns rioting | **16.4% / 18.3%** | 9.8% / 9.9% |
| city-turns at the content limit | **28.6% / 29.9%** | 19.0% / 18.9% |
| headroom before rioting | 1.54 / 1.47 | **1.98 / 1.94** |

And it is worst in exactly the half of the game section 82 says the Horde is
supposed to be winning:

| turn | orc rioting | human rioting |
|---|---|---|
| 50 | 12.5% / 9.8% | **4.0% / 3.4%** |
| 75 | 9.6% / 13.9% | **3.1% / 4.2%** |
| 100 | 11.2% / 12.8% | **1.5% / 4.6%** |
| 250 | 21.3% / 26.2% | 21.9% / 19.7% |

At turn 100 the Horde is rioting seven times as much on the tuned set. By turn
250 the two are level, and by then it is over.

### The spiral

A rioting city produces **nothing** -- no shields, no trade -- and cannot grow.
So:

1. Better land and a bigger surplus means Horde cities **grow faster**.
2. Growing faster means passing `contentLimit` sooner -- and the base limit is
   five for everybody, so the side that grows quicker hits it first.
3. Past the limit the city riots and produces nothing.
4. Producing nothing means it cannot build the Totem that would raise the
   limit -- which is why section 84 found the Horde with **half** the happiness
   buildings on a roster where the Totem and the Chapel cost the same and do the
   same thing.
5. Fewer calming buildings, so it riots again.

**The Horde's advantage is the cause of its problem.** It out-grows its own
ability to keep anybody calm, and the AI's rate policy cannot save it: that
policy is identical for both sides and reacts to riots that have already
happened, buying calm after production has already been lost.

This is section 77's spiral -- the played game where Joy Making was never
researched and everything rioted -- except it is not one bad game. It is a
systematic property of the faction, present from turn 50.

### What it does not explain

Rioting 16-18% of city-turns against 10% is a large and consistent gap, and it
is not on its own a factor of two in army and buildings. The Horde also holds
fewer cities. Recorded as **the largest mechanism found so far, not the whole
of it**.

### The obvious levers, unmeasured

Not tried, and deliberately not guessed at:

- **`BASE_CONTENT`**, five for both. The side that grows faster hits it first,
  so a flat limit is not a neutral rule.
- **Building the Totem earlier.** `chooseProduction` only reaches its happiness
  rule at `size >= contentLimit - 1`, which is one turn of warning for a city
  growing every twelve.
- **Buying calm before the riot rather than after.** `manageRates` counts cities
  already rioting at double weight and cities merely at the limit at single, so
  it is always a step behind.

Any of these is a sweep. `npm run growth` is the instrument.

## 86. The content limit was never a neutral rule

Section 85 named three ways to break the Horde's riot loop and pulled none of
them. All three swept against one shared control, 432 games, two seed sets:

| arm | tuned | held-out | orc wins /108 | orc population |
|---|---|---|---|---|
| control (base 5) | 21-33 | 16-38 | 37 (34%) | 31.8 / 30.3 |
| **base 6** | **27-27** | **27-27** | **54 (50%)** | **42.2 / 38.9** |
| build the Totem earlier | 18-36 | 19-35 | 37 (34%) | 24.6 / 32.5 |
| buy calm earlier | 17-37 | 15-39 | 32 (30%) | 22.9 / 26.2 |

**`CALM.base` is now six.**

### Why it is not the Horde buff it looks like

Dead even on both seed sets *independently* -- 27-27 and 27-27 -- which nothing
else came near. And the Kingdom barely notices: its population goes 47.4 to 47.8
and 53.7 to 54.2, its cities 7.50 to 6.91 and 7.78 to 7.48.

That is the argument. The Kingdom was never the side pressed against the limit,
so raising it hands it almost nothing. Only the faster-growing side was, which
is exactly section 85's point: **a flat limit is not a neutral rule when one
side grows a fifth faster.** Five was quietly a handicap applied to whoever
built the better empire.

The Horde also gains three advances (24.1 to 27.2, 25.0 to 27.4), which is the
loop unwinding rather than a second effect: cities that are not rioting produce
trade, and trade is research.

### Both AI levers failed, one of them backwards

**Building the Totem earlier changed nothing** -- 37 wins either way -- and cost
the Horde a city (5.07 to 4.11 on the tuned set). Starting the building sooner
does not create the shields to finish it; it just displaces something else.

**Buying calm earlier was actively worse**, 32 wins against 37, and it is clear
why: research fell with it, 24.1 to 22.4 and 25.0 to 23.7. Trade spent on
luxuries is trade not spent on study, and section 47 already found that a fixed
calm rate cost the AI a fifth of its research and took the Horde from 10-19 to
4-29. This is the same trade, made a little earlier, and it fails the same way.

**The lesson is the one section 61 keeps re-teaching**: when a mechanism is
structural, the AI policy knobs around it move nothing. Both policy arms were
plausible, both were measured, both are recorded as refuted.

### Kept as an arm

`base 5` stays in `tools/sweep.run.test.ts` as a live arm rather than a note, so
the result can be re-run against the old value instead of taken on trust. The
next person to doubt this can spend an hour and find out.

### What is not claimed

Games run about twenty-five turns longer (238 to 267, 252 to 263), so fewer end
in an early conquest. Whether that is better is a matter of taste and has not
been measured. And 50% is parity between two AIs on this map generator; it says
nothing about how the game plays for a person.

## 87. Carrying on after winning

Section 83 queued this rather than building it, because `isOver` gates the whole
turn pipeline and "carry on anyway" means deciding what a game with no win
condition left is actually for.

**It is for the board.** You keep your empire, your units keep moving, the other
side keeps playing if it still exists. What you give up is the verdict.

### The result is cleared, not remembered

`isOver` is `winner !== null || victory !== undefined`, and it stops
`endPlayerTurn` at its first line. So a flag saying "won, but continuing"
alongside a winner would leave the game exactly as stopped as it was. The winner
and the victory kind are therefore **deleted**, and what is kept is `playingOn`,
whose only job is to stop anybody winning a second time.

That guard sits above all three routes at once, since all three are decided in
the same place: conquest, dominance, and the turn limit. **Especially the turn
limit.** Without it, choosing to keep playing on a points ending would last
exactly one turn before handing back the ending it was asked to dismiss.

Elimination still runs above the guard. Units disperse and players die, because
that is the board and not the verdict.

### One-way, deliberately

There is no route back to the ending and the score screen does not return. It
described a game that has since continued past it, and showing it again later
would be showing a result that is no longer true.

### Verified

From a played save one turn from the deadline: the ending arrives at turn 301
with three buttons, Keep Playing clears it, and the game runs on to turn 307
past a deadline it can no longer reach, saying so once in the log:

> *The matter was settled and you have decided to keep going anyway. Nobody will
> stop you, and nobody will declare it again.*

Eight tests, including the two that would each have made this useless on their
own -- that turns pass again at all, and that the turn limit does not end it a
second time -- and that `playingOn` survives a save, since a reloaded game would
otherwise declare its winner again on the next turn.

### Late-game saves, at last

Three throwaway late-game saves were cut from a player's own file during one
session for want of these, and deleted each time. `fixtures/` now carries them
properly: **late-game** at turn 200, **deadline-in-thirty** at 269, and
**about-to-end-on-points** at 299 with both sides alive.

Played rather than assembled. An empire at turn 269 has grown, fought, built and
lost things, and none of that can be faked by placing a city and setting `turn`.
One game supplies all three snapshots, on a seed picked by scouting -- most games
end in conquest well before the deadline, and this one has both sides standing at
299.

One thing they needed fixing for, found by loading one: `playGame` drives both
sides, so the state it hands back has the player's own seat set to `ai`. Saved
that way, the first End Turn ran the rest of the game by itself -- turn 269
straight to 301. The seat is restored on the way out, and a test says so.


## 88. The council asks to be heard

Section 83 shipped the deadline warning and noted what it could not do: the
advisors have to be opened to be heard. That is fine for an opinion and useless
for a crisis, because **the player who most needs the council is the one who
does not know anything is wrong**.

### A doorway, not the advice

Two steps, deliberately. First a small dismissable window that says only what is
wrong:

> **Your advisors request an audience**
> Six of them are outside. They are being unusually polite about it, which is
> itself alarming.
> - *One city rioting and nothing we can build will stop it. We have never
>   researched Joy Making.*
>
> [Not Now] [Hear Them Out]

**Hear Them Out** opens the ordinary advisors screen, where the six of them
explain it and disagree about the fix, which is the mechanism section 46 already
built. Nothing new is written for the crisis: if the council has something to
say about a riot, it is already saying it, and a second voice for emergencies
would drift from the first.

The headline says **what is wrong and nothing about what to do**, and there is a
test for that. The advice is the thing the player is choosing to hear; a
headline that gives it away makes the audience pointless.

### Thresholds, not states

Each crisis is raised **once when it starts**, and again only if it clears and
returns. `Player.warnedOf` is rewritten each check to exactly what is wrong now,
so a crisis that ends is forgotten and can raise again later. A council that
demanded an audience every turn of a long riot would be trained away in three
turns, and then it would be useless for the turn it mattered.

Dismissing is not punished and not remembered differently from listening: the
crisis is marked raised either way. Every headline also goes to the log, so a
player who waves it away can still find out what it was.

### What counts, worst first

| | when |
|---|---|
| someone else is one clock from winning | `dominance.theirs` |
| **the spiral** | rioting, and nothing buildable would stop it |
| ordinary unrest | two or more cities rioting |
| the treasury | **runway** under five turns, not merely losing money |
| the deadline | ten turns out and behind on points |
| hunger | two or more cities losing people |

Two of those are deliberate. The spiral is separated from ordinary rioting
because waiting fixes one and not the other -- it is section 77, the played game
where Joy Making was never researched, and the headline names the advance. And
the treasury is keyed on **runway rather than slope**, which is what section 76
asked for: losing five a turn on a thousand is a rounding error, and losing five
a turn on nine is a crisis.

Us being one clock from winning is not a crisis. Good news can wait to be asked
about.

### Where it sits

First in the end-of-turn chain, ahead of promotions and build orders: those are
about what to do next, and a crisis is about whether any of it matters.

## 89. The advances screen, as section 75 asked for it

Three things, which together were one complaint: choosing what to research is
the least supported decision in the game.

### Looking something up no longer costs your place

Clicking a unit on an advance card opened the Orcpedia over the top and closing
it closed everything. Section 75 called for a "return to" rather than a general
modal stack, and that is what this is: the advances screen registers
`afterModalCloses` **after** opening the Orcpedia, so it reopens when the
Orcpedia closes. A replacement leaves the queue untouched, which is the property
that makes it work at all.

It lives in the advances screen and not in `openPedia`, because the Orcpedia is
opened from four places and only this one wants to come back.

### You cannot decline any more

Section 75 said to check what happens to unspent beakers before choosing a fix.
**They bank.** So declining was merely odd rather than a trap -- but it is still
choosing to leave them in a shed, and nothing ever said so.

The screen is now **sticky when nothing is being studied** and there is something
to study. Not when the tree is finished, which is a different situation and not
one to refuse to close over.

While it is up it says why:

> *Nothing is being studied. Beakers are piling up in a shed. Pick something.*

### The council will tell you what to do, self-servingly

Six advisors, one advance each, chosen from `researchableTechs` so **every
suggestion is something that can actually be started now**. An advisor pointing
at a locked advance would be advice you cannot take.

They are not six attempts at the best advance. Each scores what is on offer
against the one thing their department cares about, so the Blademaster wants
whatever hits hardest whether or not anybody is at war:

> **Blademaster** — *Goblin "Smarts". Hits things. I have not read the rest of it.*
> **Troll Headhunter** — *Goblin "Smarts". They will come. Better we are difficult when they do.*
> **Death Mage** — *Goblin "Smarts". I want to know what happens. That is a reason.*
> **The rest of them** — *Have no view, and would take Goblin "Smarts" to be rid of the question.*

**Everybody with nothing at stake is collapsed into one line.** At turn one only
one advance unlocks anything worth an opinion, so all six would otherwise print
the same row -- true, and a poor screen. One line saying nobody else cares is
just as true and reads better. Clicking any row starts that advance.

Ties break on the cheaper advance, which also makes the list stable between
openings: this screen is re-rendered every time the Orcpedia closes over it, and
advice that changes while you are reading it is not advice.

### And one thing that had gone stale

The screen said *"Switching targets abandons progress on the old one."* Section
78 stopped that being true and the sentence stayed. It now says what actually
happens -- switching keeps the work, and only changing to something already paid
for spends the surplus.

### Faces on the council rows

Each advisor's portrait sits beside their name, from the same `portraitPath` the
advisors screen uses -- two places knowing where the art lives is one too many
the day it moves. The collapsed row is several people and so has nobody's face;
it keeps the slot so the names stay in one column, and a portrait that fails to
load does the same rather than reflowing the list.

Two layout faults, both found by looking rather than by reasoning. The line ran
off the right edge instead of wrapping, because a flex item will not shrink
below its content without `min-width: 0` -- and then it *still* ran off, because
these rows are buttons and inherit `white-space: nowrap`, which is right for a
label on a control and wrong for a sentence. Below 720px the row stacks the
sentence under the name, since a fixed name column is most of a narrow panel.

### The council has to talk about what it interrupted for

Reported from play with a screenshot: the audience was called about the treasury
and the deadline, and the room then discussed farms, walls and the dead. One of
two crises was addressed, by one advisor.

The lines existed. The Quartermaster has one about losing money -- but each
advisor says their **first** applicable concern and something else was above it.
Ordering is the character, so it is not the ordering that gives way: a crisis
names a `Topic`, and the room is assigned across the crises rather than each
advisor deciding alone.

Three separate mistakes on the way to that, all found by looking at the screen
rather than by reasoning about it:

1. **Preferring a topic per advisor was not enough.** The Quartermaster owns both
   money and the clock, so he took the clock and the treasury went unspoken --
   a tidier version of the reported bug. Crises now claim advisors one at a time,
   worst first, and a claimed advisor is not asked twice.
2. **List order decided who answered.** The Blademaster was assigned the treasury
   because he is first in the array, while the Quartermaster said the same thing
   anyway off his own list: two voices on the money, none on the clock. Topics
   now name an owning department, and the clock belongs to *domestic* rather than
   trade precisely so one person is not put on both fires.
3. **The card printed a different line from the one the room chose.** `concern`
   decided the speech bubble and `advisorLine` looked the line up again, so the
   Quartermaster was *marked* as talking about the treasury and said the clock.
   The chosen concern is passed in now.

Four new lines so the common pairs have two voices between them: each military
advisor minds about not being paid, and each domestic one about the reckoning
counting people and roofs. They sit at the **end** of their lists -- available to
a crisis, which searches by topic, and never displacing what the advisor would
say unprompted.

The screen also prints **what they came about** at the top, so a crisis nobody
can speak to is visible rather than silently dropped.

### And "no turns to the deadline"

`turnsLeft` is `maxTurns - turn`, which is **zero on the final turn** -- a turn
the player can still act in -- and `count(0, 'turn')` is "no turns". It now says
*one last turn*.


## 90. A band on the balance regression

Section 86 moved `CALM.base` on the strength of 432 games and left the cheap
per-commit guard asserting only that neither side is *hopeless* on research --
which is why it passed happily through the whole 34% stretch.

### Why the band is on means, and not on wins

Six games is a **deterministic** sample, not a random one: the same seeds give
the same games every run. What it is sensitive to is any change that shifts the
RNG stream, which is most changes to the simulation. A tight assertion on six
win/loss results would therefore not flake -- it would break on work that had
nothing to do with balance, and get widened until it meant nothing.

Means survive that shuffling far better than a binary count, so the bands sit on
**cities, population and advances**, each side required to stay above 45% of the
other. Wins are asserted too, but only once eighteen games have been decided: at
that size a side has to lose fifteen of eighteen to trip it, which is 0.4% under
an even matchup and unmissable if something has actually broken. At six it would
trip on chance often enough to be noise, and saying so is better than pretending
a six-game win count means something.

**The authoritative measurement is still the sweep.** This is the guard that
runs on every commit and notices a collapse; `npm run sweep` is what measures a
win rate, and it keeps `base 5` as a live arm for exactly that.

### Measured, for whoever reads a failure

|  | wins | cities | population | advances |
|---|---|---|---|---|
| 6 seeds (default) | 4-2 | 5.8 / 5.5 | 40.2 / 39.7 | 25.5 / 22.2 |
| 18 seeds | 10-8 | 6.0 / 6.4 | 46.2 / 44.7 | 28.4 / 24.4 |

The bands are nowhere near these on purpose. They are there to catch a side
being crushed, not to pin a balance nobody has agreed to.

### Checked by breaking it

A band nobody has seen fail is a band nobody knows works. Setting the content
limit to zero for the Horde alone -- every city rioting from the first citizen
-- fails three of the four with the side and the measure named:

> *the Horde has almost no cities left: expected 0 to be greater than 2.7*

## 91. Soldier Posting, and a measurement that came back at zero

Section 70 asked for content bought with **soldiers** rather than trade, on the
grounds that every existing way out of a riot spends the same currency wearing a
different hat -- a Totem costs shields and upkeep, Placating spends the city's
whole production, and the calm share spends empire-wide trade.

**Orc Posting / Soldier Posting**: 30 shields, 1 upkeep, **+2 content while two
soldiers stand in the city**. Unlocked by the barracks advance on each side --
`To Be An Orc` and `Join the Army` -- which is the joke: the advance that teaches
you to have soldiers teaches you to point them at your own people. Cheaper and
earlier than a Totem, 30 against 40 from a 45-beaker advance against 65, so the
soldiers are genuinely the price.

### Two soldiers, not one

`needsGarrison` already existed and the gold buildings use it, but it means
**one** -- which is exactly what the AI keeps in every city anyway, so a bonus
gated on it costs nothing at all. `garrisonNeeded: 2` is one more than the
garrison already there, which is the smallest number that is actually a soldier.

And a latent fault found on the way: **`contentLimit` bypassed `sumBonus`
entirely**, adding `contentBonus` straight off the building list. The garrison
gate existed and that function was not asking it. No live effect -- nothing
gated was a content building until now -- and a Posting would have calmed an
empty city.

### The measurement came back at exactly zero

216 games, two seed sets, with and without:

| arm | tuned | held-out | cities | population |
|---|---|---|---|---|
| no posting | 27-27 | 27-27 | 5.96/6.91 | 42.2/47.8 |
| posting | 27-27 | 27-27 | 5.96/6.91 | 42.2/47.8 |

Identical to the decimal on every column, which is precisely the tell section 59
warns about -- so it was checked rather than believed. The lever moves the number
it should (a garrisoned Posting reads 8 against a base of 6, and 6 with the flag
off), and the building **is** offered to a researched Horde. Both verified.

So the zero is real: **the AI never builds one.** It keeps one soldier per city,
the rule needs two, and `chooseProduction` will not spend thirty shields on a
building that would do nothing. The games never diverge because no decision ever
differs.

### It needs a barracks, which gives the barracks a reason to exist

Somewhere to put them first. A posting is soldiers standing about on purpose,
which is what a barracks is for -- and the barracks needed the help: section 84
measured one standing in **0.37 and 0.07 games out of one**, so it was very
nearly dead weight bought for veterancy and little else.

No new plumbing. `needs` already existed for exactly this, and is why a Cathedral
sits behind a Chapel. It gates **building** the thing rather than owning it, so a
barracks lost to a sack does not quietly switch off a posting that is already
standing -- which is how the Cathedral behaves too, and the alternative would be
a cascade nobody could see coming.

### It is not the price of having a guard

Worth stating because it would be a strange rule if it were. A Posting buys
**content**. Everything else a soldier standing in a city does -- hold it,
defend it, raise militia, count as garrisoned -- is unchanged and has nothing to
do with whether anybody built one. There are tests for each: one soldier still
garrisons a city with no Posting anywhere, militia is identical either way, and
so is defence, because a Posting has no `defenseMult`. It buys patience, not
walls.

The city panel's dormant marker was asking `isGarrisoned` -- a yes/no -- which
would have shown a Posting with one soldier in it as working while it paid
nothing. It asks for the count now.

### Which makes it a player's tool, deliberately

There is precedent and it is explicit: `AI_TUNING.rushBuying` is off for the same
shape of reason -- the mechanic exists, a person can use it, the AI does not.
Shipping it means a human playing either side has an option their opponent will
not take. That is worth saying out loud rather than discovering.

It also means this changes no balance, which the numbers above establish about
as firmly as anything in this file.

**The open question is whether the mechanic is any good**, and the measurement
that would answer it is different: teach the AI to hold two soldiers where a
Posting is built, and sweep *that*. If posting two soldiers is worth more than
what those soldiers do elsewhere, an AI that does it should win more. That is a
real change to `garrisonPerCity` and its own piece of work.

## 92. Two of the three overlays now mean something

Section 72 recorded `celebration`, `idle` and `damaged` as drawn, processed and
unused, and said celebration was the one to take **if the happiness work in
section 70 happened**. It has.

### Celebration: content, sizeable, and still growing

Three conditions, and the third is what makes it worth a picture. A city sitting
comfortably at a standstill is *fine*; a city with room to spare and food coming
in is doing well. Three citizens of headroom, because section 85 measured the
average at about one and a half -- so three is genuinely comfortable rather than
merely not-rioting -- and a floor of five citizens, because a new settlement of
two with headroom to spare is empty rather than happy.

The happiness economy was **all punishment and no reward**: every marker on the
map was bad news, and every content mechanic was a way to stop something. This
is the first one that is a way to notice something.

### Idle: waiting to be told, which is better than section 72 thought

That section called it "a real state but a thin one", reasoning that `autoBuild`
means a city always has *something* queued. What it always has is **coin** -- and
a city banking shields because nobody has said what to build is exactly the state
worth finding. It is also the backlog reported from play, where dismissed
build prompts pile up three deep by turn 303.

The distinction that makes it useful: a city set to `coin` **on purpose** is
doing its job and is not idle. Marking that one would train the player to ignore
the marker on the ones that matter.

### Damaged still has no home

Cities have no health, and "recently sacked" is what `ruined` already draws.
Unchanged from section 72, and recorded as still unattached rather than given a
strained meaning to use the art up.

### Where they sit

Worst news first, and the two new ones join a list that was entirely bad news --
so the question is whether either can hide something. Neither can:

> besieged &rarr; unrest &rarr; starving &rarr; ruined &rarr; **idle** &rarr;
> supplied &rarr; **celebration**

Idle sits below the bad news and above the good: a city with nothing on order is
a thing to go and fix, which is a smaller call than a siege and a larger one than
being pleased with itself. Celebration is last because it is the only state not
asking for anything -- a celebrating city that also feeds an army shows the
supply mark, since that is the one you would act on. There are tests for each
of those, including that a rioting city waiting for orders still shows the riot.

**The capital never celebrates**, because it always supplies an army and supply
outranks it. That is correct and worth knowing: the marker is for the quiet
cities behind the line, which is where being pleased with yourself belongs.

### `cityCondition` moved

Out of the renderer and into `sim/city`, because it is a statement about the
board rather than about drawing -- which also means it can be tested without a
canvas. Mapping a condition to a picture stays the renderer's business.

## 93. What the eight specials are worth, which is not nothing

Section 66 wanted two things: more than one special per terrain, and specials
that do something other than swap yields. It also said, plainly, to **measure
the existing eight first** -- `SPECIAL_CHANCE` had sat at 0.06 since it was
written and had never been swept, and adding new kinds on top of an unmeasured
baseline is how a sweep becomes unreadable.

324 games, three arms, two seed sets:

| arm | tuned | held-out | orc wins /108 | fights a game |
|---|---|---|---|---|
| none (0) | 29-25 | 31-23 | **60 (56%)** | 34 / 33 |
| as shipped (0.06) | 27-27 | 27-27 | **54 (50%)** | 27 / 25 |
| plentiful (0.18) | 25-29 | 24-30 | **49 (45%)** | 20 / 19 |

### Specials are a Kingdom lever, and nobody knew

Monotonic, and **both seed sets agree at every step**: the more resources on the
map, the better the Kingdom does. Sixty orc wins down to forty-nine across the
range, an eleven-point swing on a number that was never chosen for balance.

The population figures say where it goes. From none to plentiful, tuned: orc
34.7 to 45.2, human 40.3 to 55.2. Held-out is starker -- orc 41.3 to **41.1**,
human 42.1 to **60.1**. The Horde gains nothing at all there and the Kingdom
gains forty per cent.

The mechanism is almost certainly section 84's. Most specials are trade and
shields -- A Very Deep Hole is 0/2/6, Bones Worth Something 0/1/5, Smells Like
Money 1/4/0 -- and section 84 measured the Kingdom converting level research
into twice the army and twice the buildings. **Specials hand out the currency
the Kingdom is better at spending.** More of them is a bigger gift to whoever
converts it better, which is not the Horde.

### 0.06 is where the balance is, by luck

Both sets return exactly 27-27 at the shipped value. That is either a fortunate
guess or somebody's good instinct, and either way it is now a **measured
constant rather than an arbitrary one**: moving it in either direction moves the
faction balance, and anybody tempted to tune it for map flavour should know they
are tuning the win rate.

Left at 0.06.

### And they buy peace

Fights a game fall by nearly half: 34 with none, 27 as shipped, 20 with plenty.
City captures go the other way, 7.0 to 9.2 to 10.0, so it is not that the map
gets quieter -- it is that prosperity buys off the early skirmishing and what
fighting remains is decisive. Nobody asked for that and it is worth knowing.

### Which inverts section 66's two directions

The obvious reading of section 66 is that **more specials per terrain** is the
cheap, safe, flavourful half and **specials that are rules** is the ambitious
half. The measurement says the opposite about the risk:

- **More yield specials, or more per terrain, is a Kingdom buff** whose size is
  now known. It cannot be added for flavour without being measured for balance.
- **Specials that are not yields** -- defensive ground, a ford, a pass -- do not
  touch the trade economy at all, so they are the direction that does *not* move
  this dial. Section 66's ambitious half is its safer half.

That is the sequencing this section changes, and it is exactly the thing section
66 was worried about not knowing.

## 94. Ground worth standing on, and a control that proved the change is additive

Section 66's two directions, with section 93's measurement deciding the order:
the yield specials are a Kingdom lever, so **more of those** cannot be added for
flavour -- while a special that is a **rule** touches no yields and should not
move the dial at all. This builds the second one and checks that claim.

### What was built

`TerrainDef.special` becomes `specials: TerrainSpecial[]`, and `state.specials[i]`
becomes a **one-based index** into it. One-based deliberately: a save written
when every terrain had exactly one special stored `1`, and `1` still names that
same first special. Nothing needed versioning or migrating.

Three defensive grounds, each yielding **exactly what the bare ground yields**:

| terrain | | defence |
|---|---|---|
| grass | A Very Rude Boulder | x1 &rarr; **x2** |
| forest | The Tanglewood | x1.25 &rarr; **x2.25** |
| desert | The Only Cover For Miles | x1 &rarr; **x2** |

A test enforces the no-yields rule across the whole table, because a rule that
also paid out would be precisely what section 93 warned against.

### The first measurement asked the wrong question

The obvious arm is "turn the rule off", and it is wrong. Turning the *rule* off
leaves the three tiles in the roll, so **both** arms still split grass, forest
and desert between two specials -- which means the yield special turns up about
half as often on that ground either way. Section 93 says that dilution is the
balance-relevant change, and holding it constant in both arms measures the one
thing that was never in question.

`SPECIALS.ruleTiles` exists for that reason: it takes the tiles out of the world
rather than merely making them inert.

### The answer, and a control that came back perfect

| arm | tuned | held-out | orc wins /108 |
|---|---|---|---|
| no rule tiles | 27-27 | 27-27 | **54 (50%)** |
| rule tiles | 28-26 | 24-30 | **52 (48%)** |

Two games in 108, and the sets **disagree in direction** -- tuned +1, held-out
-3. That is noise, and section 93's prediction holds: a special that pays out
nothing does not move the faction balance.

**The control is the better result.** With the rule tiles out of the roll, the
run reproduces section 93's shipped arm *exactly* -- 27-27 and 27-27, cities
5.96/6.91 and 5.07/7.48, population 42.2/47.8 and 38.9/54.2, every figure to the
decimal. So the whole change is **additive**: with the new tiles absent the world
is the world that was there before, down to the seed stream. That also disposes
of a worry raised while setting this up, that rolling *which* special a tile gets
would consume an extra draw and shift every map -- it does not, because a terrain
with one special takes no draw at all.

And the shipping configuration reproduced across two separate sweeps, 28-26 and
24-30 both times, which is the harness saying it is telling the truth.

### One number left unexplained

The discarded arm -- tiles present but inert -- came back at **46**, worse for
the Horde than either shipping configuration. That configuration cannot occur in
any real build, so it is not actionable, but it is not understood either: a
wasted special slot ought to behave like a slightly emptier map, and section 93
measured an emptier map as *better* for the Horde. Recorded as odd rather than
explained.

## 95. Raiders in the wilds

Section 69 asked for barbarians and spent most of itself on the warning: a third
actor is **not a new unit type, it is a change to what a game is**. Every
measurement in this file counts wins as orc-against-human across exactly two
sides. So the shape of this is set by that warning rather than by the feature.

### Off unless a game asks for it, and decided once

`settings.barbarians` is per game and saved with it, set from a checkbox on the
new-game screen. A game started without them never grows them; a game started
with them keeps them. `BARBARIANS.enabled` sits behind that as the code-side
switch, so every existing sweep arm stays runnable and raiders can be measured
as an arm rather than becoming the new floor under every earlier number.

### A player slot, deliberately not a contender

Units are owned by index and the whole game assumes that, so a raiding band has
to hold a `Player`. What it must never be is a **side**. `contenders()` is the
list of everybody who can actually win, and every loop that decides something --
elimination, conquest, the points ranking, the dominance clock, the deadline
warning -- asks for that rather than `state.players`.

It also starts with **nothing**: `makePlayer` hands out the advances every
empire begins with, and a band holding those would have been *scored* for them.
That is exactly how a third party quietly becomes a third contender, and there
is a test that it scores zero.

### Waves, sized by how far along the two empires are

Not by the turn. A slow game should not be punished for being slow, and a
runaway one should still have to look over its shoulder. Averaged across both
empires, so beating the other side does not summon a bigger horde onto you
alone -- there is a test that a lopsided game and an even one with the same
total advances get the same wave.

| | |
|---|---|
| first wave | turn 25, then every 15 |
| size | 1, plus 0.12 per advance known on average, capped at 5 |
| lands | dry ground, four tiles clear of any city |

Clear of cities because a party that materialises next door is a dice roll
rather than a border to garrison, and the band's whole job is pressure on the
edges. The wave arrives **together** at one place: scattered individuals read as
bad luck, a band arriving somewhere reads as a thing that has happened.

Everything it rolls comes off the game's own seeded stream, so a game with
raiders is as reproducible as one without -- which is what lets them be measured
at all.

### What they do, and what they cannot

They walk at the nearest thing that is not theirs and hit it. No supply, no
orders, no plan -- a band that manoeuvred would be a third empire. Movement goes
through `tryStep` so the real combat rules resolve the fight; a raid that
resolved its own would be a second combat model, and two of those drift.

**They take no cities.** Section 69's cheapest version, and the reason the whole
thing changes no win condition.

### The unit

Wildland Raiders, grunt tier: the **Beastfolk Skirmisher**, 2 attack, 1 defence,
8 health, 3 movement. The bible's brief exactly -- loses to one garrisoned unit
most of the time, which is the teaching moment, and fast enough to find an
undefended border.

`CreatureDef.wild` is what marks it as belonging to nobody. `FactionId` stays
two-valued: a third would want a third set of advisor lines, perk names and
faction blurbs that nobody would ever read, to describe something that is not an
empire. The flag keeps it out of both Orcpedia rosters, and no advance unlocks
it, so nobody can build one.

### And the council notices

> **Blademaster** &mdash; *Barbarians spotted! We don't trust 'em cuz they ain't
> us. Three of them out there, boss.*

Seen is a thing to mention; one standing next to something of yours is a thing
to be **interrupted** for, and only that raises an audience. Raiders that nobody
has laid eyes on are not mentioned at all -- a wave lands in fog by design, and
an advisor reporting a sighting he has not had is worse than silence.

### Sacking, which is the half that makes it a raid

They cannot take a city. They can walk into one nobody is defending and **take
something**, which is a different thing and is what keeps this pressure rather
than conquest: the city keeps its owner, its name and its place on the map, and
loses something it will have to replace.

A **building** first, because that is a thing somebody chose to build and will
notice going. **Citizens** only when there is nothing left to break, and never
the last one -- a band with no plan should not be able to decide the game by
erasing somebody. The walls stay, exactly as they do on a capture: hand-
sharpened spears do not level a wall.

The first version of this had them simply stop at an undefended city, which is
not a raid. Reported immediately, and rightly.

### And the Orcpedia explains them

A tab of their own, because they belong to neither roster. It says whether *this*
game has them, since that is decided when a game starts and cannot be changed
after; the wave numbers are read from the constants rather than written out, so
the page cannot drift from the rule the way the terrain page had begun to.

Worth stating as a habit rather than a one-off: **a rule ships with its Orcpedia
entry**. This file records why a thing was built and what was measured, and it is
written for whoever works on the game next -- a player never sees it. A mechanic
that exists only here is one nobody can look up, which is the same failure as the
keyboard shortcuts in section 73: real, working, and discoverable only by reading
the source.

### Not measured, deliberately

Off by default, so nothing that has been measured is disturbed. What a game with
raiders in it plays like is a question for a person, and what it does to the
faction balance is a sweep arm for when somebody wants the answer.

## 96. Pillaging, now that there is something on a tile to ruin

**Built.** This section spent a long time saying why it could not be built:
raiders sacked cities, and out on the map there was nothing to ruin -- terrain
and the odd special, and a special is generated rather than chosen, so losing one
would be bad luck rather than a consequence of leaving a border unwatched.
Section 27 put roads on the ground and section 106 made them worth money, so
there is now something out there that somebody decided to build.

### The rule

- **A soldier standing on a road can tear it up**, and it costs the rest of that
  unit's turn. The same price as laying one, from the other direction.
- **Workers build; soldiers wreck.** A Peon undoing its own morning's work would
  be a different feature -- Civ2 let settlers clear their own improvements -- and
  the point of this one is what somebody else does to you.
- **A city is not a road.** It counts as one for movement and for trade, and
  wrecking a city is sacking it, which is section 95's rule and stays there.
- **Anybody's road.** A road does not know whose it is, so neither does this.
- **Behind `PILLAGE.enabled`,** with `AI_TUNING.pillage` beside it.

### Being told about it

Two notices, and the quiet one matters less than it looks:

- **Everybody who can see the tile is told**, and the line points at it. Which
  means that a raider tearing up a road in the fog says nothing to anybody --
  correct, and worth knowing: roads are lost silently out where you are not
  looking.
- **A trade route says its own name.** Section 106's bookkeeping already
  announces a link that has gone, by both cities, the turn it breaks. That is the
  notice that matters, because it is the one attached to money.

### Who does it without being asked

- **Raiders, on their way past**, but only with nothing in reach worth hitting. A
  band that stopped to dig beside a city would be doing the empire a favour, and
  one that tore up every tile it crossed would never arrive anywhere.
- **The empire AI, on enemy ground only** -- ours is ours -- and after every
  branch that might fight, since a turn spent wrecking is a turn not spent
  fighting.

### What it measured

216 games in the raiders game, which is where an unwatched border is supposed to
cost something. Section 104 measured that same game before there was anything to
pillage.

| arm | set | orc-hum | cities | roads | routes | route gold |
|---|---|---|---|---|---|---|
| no pillaging | tuned | 29-25 | 6.46/7.52 | 45 | 1.7/2.4 | 1.7/2.4 |
| no pillaging | held-out | 27-27 | 6.28/7.39 | 48 | 2.1/2.6 | 2.1/2.7 |
| pillaging | tuned | 33-20-1 | 6.78/7.11 | 44 | 2.0/2.4 | 2.1/2.4 |
| pillaging | held-out | 29-25 | 6.15/7.26 | 45 | 1.9/2.4 | 1.9/2.4 |

Paired over the same 108 maps, **one column moves**: road tiles, **-1.85**
(p = 0.004), down in 44 games and up in 20. Everything else is flat -- cities,
population, captures, length, the joined share, route gold, cities sacked, all
p > 0.07 -- and **97 of 108 games ended with the same winner**. Eight flipped to
the Horde and two to the Kingdom, which is a lean and not a finding: p = 0.11.

Two oddities worth recording rather than smoothing over:

- **Fights and sackings were identical in all 108 pairs.** Not nearly identical:
  the same number in every game. Whatever pillaging changes, it is not who meets
  whom.
- **The road count went *up* in 20 games.** Two games that have diverged are two
  different games, and a raider that stops to dig is a raider that arrives
  somewhere a turn later; the count at the end is not only a count of what was
  torn up.

### Who actually used it, which is the part section 91 taught us to check

Counted off the board rather than the log -- a raider tearing up a road nobody
can see writes no line -- over six full games:

| seed | roads at their peak | torn up |
|---|---|---|
| 1 | 47 | 0 |
| 7919 | 43 | 2 |
| 15838 | 66 | 2 |
| 1000003 | 35 | 4 |
| 7654321 | 40 | 4 |
| 8000011 | 57 | 1 |

About two tiles a game, and **all of it raiders**: not one empire pillage was
logged in those six games, and an empire tearing up a road always writes a line
to itself. The opportunistic branch is real -- it is unit-tested, and it fires
when a soldier is standing on their road with nothing to hit -- but in a played
game an invader is nearly always either fighting or walking toward something to
fight.

So, plainly: **this is a raider's tool and a player's tool.** For the player it is
a real one, because a player can send a unit to cut a road on purpose, which is
the thing the AI never decides to do.

### What would make it matter more

Not to be done now, and worth writing down while the measurement is fresh:

- **A deliberate raid.** The empire AI would need to *choose* to cut a road --
  pick the link that pays the enemy most, send somebody, and accept the turns it
  costs. That is a plan, not a branch, and it wants its own section.
- **A bigger prize.** Section 106's `goldAtFullSpan` is six, which is deliberately
  small; cutting a route worth two gold a turn is not worth a soldier's week. If
  roads are ever made to matter economically, this becomes worth doing on its own
  and should be re-measured then -- the two levers belong in the same arm.

## 97. Turns left, and the raiders get their faces

Two small things, both of which were doing arithmetic the game already knew.

### Turns left on an advance

The status bar has always said `Full of Fire -- 201/340`, and the advances
screen has always said the same in a wider font with a bar under it. Neither
ever said the thing anybody actually wants, which is **when**. You could work it
out -- add up the beakers your cities make, divide, round up -- but you had to do
it *every turn*, because every city that grows or riots changes the answer.

So both now end with it:

    Full of Fire — 201/340 · 18 turns

and the advances screen gains a **Turns left** row of its own above the bar.

**One function, not two.** `beakersPerTurn` and `turnsToLearn` live in
`sim/turn.ts`, beside `turnsLeft`, and both screens go through the same
`etaText`. The obvious home was `sim/research.ts` and it is the wrong one: the
sum needs `cityIncome`, and `city.ts` already reads the trade split out of
`research.ts`, so putting it there closes a loop between two files that are
imported by nearly everything. This is the third time a cycle has been caught by
trying it; the note is here so the fourth attempt goes straight to `turn.ts`.

**It answers in words, not numbers.** `etaText` returns `this turn`, `1 turn`,
`18 turns`, or `not at this rate`. The last is the interesting one: an empire
whose cities are all in disorder earns no trade at all, and the honest answer to
"when" is then a different sentence rather than a bigger number.
`turnsToLearn` returns `null` for it rather than `Infinity`, so a caller has to
decide what to say.

**Rounded up, and zero means this turn.** A study four fifths paid for is not
finished. A study already paid for lands on the turn you are looking at, and
saying "1" there would be a small lie.

### The raiders stop being placeholders

`art_src/barbarians/` has held twelve sprites and a bible since section 95, and
the one wired unit was still drawing its procedural silhouette. The reason was
prosaic: `prepare_art.py` resolves a unit id to `art_src/units/<id>.*`, and the
raider is filed under its creature name in another folder.

Rather than moving the file, `process_aliased` grew an `out_folder`, so art can
be **filed by what it is and served by what uses it** -- the Beastfolk
Skirmisher stays with its band, and `public/units/skirmisher.png` is what the
renderer asks for. The rest of that folder is now one line of `WILDS` away from
being wired, whenever a rule wants a second raider.

### And their attack cycle

Twelve attack strips arrived with the sprites, one per creature in the bible,
and only one has a unit to attach to. `process_unit_effects` scans a folder and
works the creature out of each filename, which would have meant eleven "unknown
creature" warnings on every run -- and a warning list nobody reads is worse than
no warning list.

So the wilds are **named rather than scanned**: `wild_attack_sheets()` asks
`WILDS` for the sheets belonging to units that actually exist, and the other
eleven sit in the folder costing nothing until a rule wants them. Same split as
the sprites -- filed by what it is, served by what uses it -- reached the same
way, which is the point.

### And their weakened poses

The twelve weakened sheets arrived in `art_src/unit states/` rather than with
the band, which is fine and is why `wild_sheets` takes a list of folders -- a
set arrives wherever the artist happened to put it, and looking in both places
costs nothing.

What it did expose is that a scanned folder now holds creatures the game has no
unit for, and the failure is not the warning you would expect. `Ogre Clan Brute
weakened.jpg` parses **cleanly** as the creature `ogre` with the variant
`clan-brute`, so it does not warn at all -- it quietly writes
`units/ogre-clan-brute_hurt.png`, a sheet for a unit that does not exist, into
the shipped bundle.

So `wild_drafts()` reads `art_src/barbarians/` and treats every creature drawn
there as **held** rather than unknown, checked *before* the name is parsed. The
folder is its own register: another raider in the band needs no constant
updated. One line per pass says how many were held, so held art stays visible
without eleven warnings a run burying the real ones.

### Noted while checking it: the second weakened pose is unreachable

`HURT_LEVELS = { hurt: 0.5, dying: 0.1 }`, and the sheets hold two poses --
battered but upright, and down on one knee. The second is drawn at
`share < 0.1`, which for a singleton needs `maxHp > 10`, because the smallest
share a living unit can have is `1 / maxHp`.

Eight of the base creatures have 10 hp or fewer. **For every one of them the
kneeling pose can never be shown**, on any turn, in any game -- a unit at 1 hp
out of 8 is at 0.125 and gets the upright pose. It only ever appears on the
bigger creatures and on groups, whose hp is multiplied by their count.

This is art that was drawn, keyed, sliced and shipped for a state the game
cannot enter. The fix is one number and it is not obviously 0.2: that threshold
decides how a battered army reads at a glance, and moving it changes every
creature at once. Worth measuring against a played game rather than guessed at,
which is why it is written down here instead of changed in this pass.

## 98. How often each weakened pose lands

Section 97 noticed that the kneeling pose is unreachable for creatures with ten
or fewer hit points and declined to fix it by guessing at a number. This is the
measurement it asked for: 108 games, two seed sets, 214,264 unit-turns.

`tools/poses.run.test.ts`, via `npm run poses`. It changes nothing and plays no
arm twice -- it watches games through `playGame`'s observer and records, for
every unit standing on the board at the end of every half-turn, its share of
full health. Every candidate threshold is then scored against those same
recorded observations, which is both cheaper than a sweep and stricter: the
arms cannot differ by anything except the number, because there are no arms.

`HURT_LEVELS` is imported from the renderer rather than restated, since the
whole question is about those two numbers and a measurement holding its own
copy could answer confidently about a game that does not exist.

### What is actually on screen

|                    | per unit-turn | of units, ever |
|---|---|---|
| healthy            | 98.37% | -- |
| weakened, upright  | 1.42%  | 21.65% |
| weakened, kneeling | 0.21%  | 3.39%  |

Both sets agree: 1.61/0.27 tuned against 1.22/0.16 held-out per unit-turn,
22.7/4.0 against 20.6/2.7 per unit ever.

The first thing this says has nothing to do with thresholds. **The weakened art
is on screen about one and a half percent of the time.** Units in this game are
overwhelmingly killed outright from good health rather than ground down -- a
peon is seen weakened 1.1% of the time it exists, a peasant 3.5%. Whatever is
done about the second pose, neither pose is carrying much of the game's look.

Where it does carry: the knight (56% ever weakened), troll (39%), footman (39%),
ogre (35%). Big expensive things that trade blows and survive to do it again.

### The unreachable pose, confirmed

|             | units | ever weakened | ever kneeling |
|---|---|---|---|
| maxHp <= 10 | 902 | 130 | **0** |
| maxHp >  10 | 987 | 279 | 64 |

Zero. Not "rare" -- across 108 games and nine hundred units, the kneeling pose
was shown for a creature with ten or fewer hit points exactly no times, which is
what the arithmetic said would happen.

**Groups do not rescue it, and this corrects an assumption made in section 97.**
`units.ts` sets `hp: c.hp` flat, deliberately -- N orcs are efficient because
they hold one tile and spend one movement point, and the price is losing all of
them at once. So `orc_x2` has the same 12 hp as `orc`, and `archer_x2` inherits
the archer's unreachable pose along with its ten.

Eight of the nineteen base creatures are affected: peon, peasant, goblin,
sapper, archer, axethrower at 10, skirmisher and outrider at 8. That is the
whole human archery line and the whole orc axethrower line, not a handful of
workers.

### What each threshold would buy

| dying < | per unit-turn | of units, ever |
|---|---|---|
| 0.100 (ships) | 0.21% | 3.39% |
| 0.150 | 0.41% | 6.09% |
| 0.200 | 0.55% | 8.26% |
| 0.250 | 0.64% | 10.32% |
| 0.333 | 1.10% | 15.78% |

**The recommendation is 0.15**, and the reason is a boundary rather than a
preference. The smallest share a living unit can have is `1 / maxHp`, which is
0.125 for the 8-hp creatures, so *any* threshold above 0.125 makes the pose
reachable for every creature in the game and every threshold at or below it
leaves the skirmisher and the outrider out. 0.15 is the smallest round number
past that line.

What it buys is modest and honest: roughly double the kneeling pose, from 3.4%
to 6.1% of units. What it mostly means in practice is "down to its last hit
point" for the small creatures and "down to two" for a knight, which is a
defensible reading of a pose that shows something barely still in the fight.

The larger values were not chosen because they change what the pose *means* for
the big creatures -- at 0.333 a dragon kneels at 8 hit points of 25, which is
not barely still in the fight, it is a bad afternoon.

### Decided: it stays at 0.1

Jeremy declined the change. Recorded here so the question is closed rather than
rediscovered every time somebody reads the arithmetic and notices the gap.

What that settles, plainly: **for the eight creatures with ten or fewer hit
points the kneeling frame is dead art.** Peon, peasant, goblin, sapper, archer,
axethrower, skirmisher and outrider ship a weakened sheet whose second pose will
never be drawn, and neither will their group variants'. The first pose still
carries them, and the measurement above is the reason that is an acceptable
trade rather than an oversight: the whole weakened band is 1.6% of what is on
screen, and moving the threshold buys a fraction of a fraction.

The practical consequence is for art rather than code. A weakened sheet for one
of those eight is judged on **frame one alone** -- there is no point re-rolling
a sheet because its kneeling pose reads badly, since nobody will ever see it.

### A methodology note, in the section 59 tradition

The first version of this probe keyed its per-unit map by `u.id`. Unit ids
restart at the top of every game, so 54 games did not produce 54 populations --
they produced one population of about 350 in which "unit 7" was the minimum over
every unit 7 in every game. It reported **68%** of units as ever weakened. Keyed
by seed *and* id, the same six games say **22%**.

The per-unit-turn figures were never affected, because they do not depend on
identity. Only the lifetime figures were, and those are the ones the decision
rests on. Caught because the pooled row claimed 346 units after two sets of 346
and 319, which is not how addition works.

## 99. A sighting is when you see them

From play: *"if barbarians are spotted, focus should move on them! Otherwise how
did we spot them?"*

The camera was not the bug, it was the symptom. `spawnWave` announced every wave
to both empires with the spawn tile attached, and a wave lands in open ground
four tiles clear of every city -- which is almost always inside somebody's fog.
`chooseFocus` then did exactly what section 72 built it to do and refused to
move, because it will not swing the camera to a patch of fog and thereby say
plainly that something is there.

So the game was announcing sightings that had not happened, and the camera was
correctly declining to illustrate them. The question in the report is the right
one and the answer was "we didn't".

### Two events, because there are two things

- **A wave lands.** Everyone hears it, worded as the rumour it is -- *"Something
  has come out of the wilds"* -- and it carries **no position**. Section 69
  wanted raiders to be pressure you can prepare for rather than an ambush, and
  this is what that warning is honestly worth: something is out there, garrison
  up.
- **You see one.** `reportSightings` runs after visibility is recomputed and
  logs *"Raiders spotted"* to that player alone, with the tile, and the camera
  goes there.

The remembered ids live on the player as `sightedRaiders`, rewritten each turn
from what is visible rather than accumulated -- so a band on your border is
announced once and not every turn, the list stays the size of a war band rather
than growing for the length of the game, and a band that goes back into the
trees and comes out again is announced again. That last one is not a bug: it is
a second sighting.

### Where it sits in the camera's ranking

A new tier, `WATCH.sighting`, between `yourLoss` and `yours`. Above ordinary
news because **you cannot answer what you have not seen** and the entire point
of the message is that it is new; below a loss because a band on the horizon is
a thing to deal with and a burning city is a thing that has already happened to
you. Ranking it at `yourLoss` would have let a wave arriving take the camera off
the ogre from section 72, which is the bug that built this file.

Carried as `subject: SIGHTING` on the log entry rather than as a new `kind`,
because it is not a new sort of message. It is the same bad news with a claim
attached: we can see this one.

## 100. The game with raiders in it

Every balance number in this file -- section 94's shipping 28-26 and 24-30, and
section 90's band -- was taken with raiders off, because the sweep could not
turn them on. Raiders are in the games actually being played now, so this is the
measurement of those games. Getting to the point where it meant anything turned
up three problems, each of which would have made it describe something that
should not exist.

### The empire AI was driving the raiders

`addRaiders` marks the band `controller: 'ai'`, and both the game loop in
`main.ts` and the sweep's `playGame` hand every `ai` player to `runAiTurn`. So a
band's turn went: `runRaiders` takes its one deliberately stupid step, and then
the Horde's own AI picks up whatever movement is left and spends it.

Probed over four games before fixing anything:

|                                   | times |
|---|---|
| raider moved by its own brain     | 1,278 |
| raider moved again by the empire AI | 3,864 |
| barbarian turns with research chosen | 777 |

For most of their movement, raiders were not walking at the nearest thing, as
the Orcpedia says and section 69 required. They were being manoeuvred by the
Horde. Section 69 names exactly that -- a band that manoeuvres is a third
empire -- as the thing a raiding band must not be.

`runAiTurn` now returns at once for a barbarian. **This changes the game you
have been playing**: any impression of raiders from played games so far is an
impression of raiders with the Horde's brain.

### They could hold cities

Reported from play, alongside the above. Their own brain never took one --
`stepToward` sacks an empty city instead of stepping onto it. But that rule
lived only in that brain, so when the empire AI was moving them it walked them
onto empty cities like anything else and `captureCity` went through.

The refusal is now in `tryStep`, where captures actually happen: a unit whose
owner is a barbarian cannot move onto a city that is not its own. A rule about
what may happen belongs where it happens, not in one of the things that might
try it.

Saves already carrying a raider-held city are repaired in `deserialize`: the city
goes back to `foundedBy` if that empire is still in the game, and is abandoned
if not -- left standing, it would be a frozen raider camp that grows nothing and
can only be taken back by force.

### The sweep would have lied about them

Two things, one of which is the section 59 trap wearing a different coat.

**The identity check could not see raiders.** They are a setting chosen when a
game is created, not a constant a rule reads, so nothing in `LEVERS` moved when
they were switched on. `NEW_GAME = { barbarians: false }` is now a lever like the
rest. Off by default, so every earlier number still describes the game it came
from.

**The half-turn cap assumed two players.** `HALF_TURNS = 700` is 350 turns for
two players and 233 for three. In the first smoke run every raiders-on game that
nobody had already won stopped at **exactly turn 234**, with no winner, in a
table that counted a game with no winner as a draw. Five of six raiders-on games
came back "drawn" at turn 234 against none of six without raiders -- which reads
precisely as *raiders make games shorter and more often drawn*, the thing being
measured, and would have confirmed the impression from play.

The cap is now `halfTurnsFor(state)`, scaled by the players in the game. The
table prints `unfin` separately from `draw`, and `runSweep` warns in capitals if
any uncapped game runs out. The raiders-off rows of the rerun matched the first
run to the game, so the control did not move.

### What raiders do to the game, measured

216 games: raiders off against raiders on, 54 seeds a set, both sets, the same
seeds in both arms. No game unfinished.

| | tuned | held-out | turns | captures | cities orc/hum |
|---|---|---|---|---|---|
| raiders off | 28-26 | 24-30 | 272 / 271 | 7.2 / 6.8 | 5.83/6.61, 5.13/7.33 |
| raiders on  | 30-24 | 30-24 | 274 / 275 | 6.5 / 6.5 | 5.98/6.48, 6.00/6.69 |

The raiders-off arm is section 94's shipping configuration to the game --
28-26 and 24-30 -- for the third separate sweep running, so the harness changes
above left the control exactly where it was.

**Balance leans toward the Horde, and it is not yet established.** Pooled, 52-56
becomes 60-48: the Horde's share goes from 48% to 56%. Same direction on both
sets, +2 and +6. But paired seed by seed, raiders are a large disturbance with a
small net: about a third of games change winner, 21 toward the Horde against 13
toward the Kingdom. On 34 disagreeing seeds a fair coin splits at least that
lopsidedly, either way, about one time in four. Worth watching in play; not
worth a rule change on this evidence.

**It stays inside the band.** 56% is well within section 90's 15-85%, and every
cities, population and advances ratio is above the 0.45 hopeless line. Raiders
do not need a second band.

**Raiders do not make games faster.** 272 becomes 274, 271 becomes 275 -- a
couple of turns *longer*. Whatever made played games feel quicker, it is not
raiders as they now behave. Either the calm change did it, or the raiders being
played against were the ones with the Horde's brain, which no longer exist.

**The clearest effect is on how games end:**

| ending | off | on |
|---|---|---|
| conquest  | 21 | 23 |
| dominance | **17** (Kingdom 13, Horde 4) | **5** (Kingdom 4, Horde 1) |
| points    | 70 | 80 |

Dominance wins fall by more than two thirds, and they were mostly the Kingdom's.
Those games go to points instead, where the Horde does better -- which is most of
the balance lean above.

**Why is not established, and one explanation is ruled out.** The dominance share
counts cities, and raiders can no longer change who holds a city, so it is not
sacks resetting the clock. Captures fall slightly on both sets, 7.2 to 6.5 and
6.8 to 6.5. The likeliest reading is that raiders cost a runaway leader the
momentum it needs to take three quarters of the map, and that leader is more
often the Kingdom -- section 20 measured that it holds cities better. The
measurement that would settle it counts captures by the would-be dominant side in
the turns before the clock would have started.

**Sacks are rare.** 37 of 108 raiders-on games saw one at all; under half a city
a side a game on average; twelve in the worst game. Raiders mostly apply
pressure by being there rather than by breaking things, which is what section 69
asked of them.

## 101. Nobody can post two soldiers, and nobody ever could

Section 91 measured Soldier Posting at exactly zero and explained it as a
player's tool the AI does not use: the AI keeps one soldier per city and the
building needs two. Setting out to teach the AI to hold two found that the
explanation was wrong. **The rule cannot be satisfied by anybody** -- not the AI,
and not a person at the keyboard.

### Why

A Posting pays out while `garrisonSize(city) >= 2`, and `garrisonSize` counts
units standing **on the city tile**. But the game has been one unit to a tile
since its first commit:

- **Walking in is refused.** `tryStep` blocks any step onto an occupied tile,
  friendly or not -- *"One unit to a tile -- they will not share."* `unitAt`
  has no exception for cities, and the interface moves units through the same
  `tryStep` and `moveToward` as the AI.
- **Building in does not stack either.** `placementFor` puts a finished unit on
  the city tile only if nobody is standing there, and otherwise on the nearest
  free tile around it.

So the most soldiers a city tile can ever hold in play is one, and a Posting
that wants two is a building that does nothing, for everyone, always.

Measured to be sure: six whole AI games, **36,710 city-turns, and never once
more than one unit on a city tile.** No Posting was ever built.

### How section 91 missed it

Its tests put both soldiers in place with `spawnUnit`, which writes a unit
straight into the list without asking whether the tile is free. Every posting
test passed against a situation the game cannot produce. The AI's own
production code already knew -- the comment beside its garrison count reads
*"Counting only the city tile would never reach two, because only one unit fits
on a tile"* -- and counted on-or-beside for that reason. The rule and the AI
had two different definitions of a garrison, and only the AI's was reachable.

The same gap sits under `garrisonOf` and `unitsInCity`, whose tests stack two
resting units in a city by the same route. Those are harmless -- a list that
could hold two and only ever holds one -- but they are the same shape of test.

### What it means for section 91's conclusions

- **Posting never changed balance** -- still true, and now for a stronger reason.
- **"A player's tool the AI does not use"** -- false. No player can use it.
- **"Teach the AI to post two and sweep that"** -- impossible as written.
  There is nothing for the AI to learn until the rule can be met.

How the rule should count soldiers is a design decision rather than a fix, and
is recorded here once it is made.

### Decided: counted around the city, for now

A Posting now counts soldiers standing **on the city tile or on any of the eight
around it** -- two at the gate, looking at everybody, which is what the blurb
always described. It is the same definition the AI's production code was already
using, so the rule and the AI finally agree on what a garrison is.

Deliberately narrow. Only a building that asks for a *number* of soldiers
reaches out to the surrounding tiles. Holding the city, militia, the defence
bonus, and the gold buildings' `needsGarrison` still ask about the city tile
itself, because those are about whether anybody is home -- and a soldier beside
the walls is not home.

**It now does something**, which it never had. The same six AI games that
found no city tile ever holding two units, rerun with the new count:

| | before | after |
|---|---|---|
| cities that built a Posting | 0 | 11 |
| city-turns with one standing | 0 | 1,629 |
| city-turns it was paying out | 0 | 1,203 (74%) |

Nothing was taught to the AI to get there. Its build check already refused a
calming building it would not benefit from, and it now asks the same question
the rule asks, through `soldiersFor` -- so it builds a Posting where two of its
units happen to be standing around a city at its limit, and not otherwise.

Taken as a stopgap, and chosen as one. The better answer is section 102.

## 102. A garrison you build on a tile

**Built**, at half the payout it was first built with, and the halving is the
interesting part.

Section 101 found that a Posting cannot count soldiers standing *in* a city,
because the game is one unit to a tile, and settled for counting the ones
standing around it. That works and is a patch on the rule rather than a reason
for it. This is the reason: the Posting becomes a **thing on the map**.

### What it is

- **A hut with a spear leaning on it**, built by a worker on any dry tile
  (`G`, `POSTS.turns` turns), the way a road is built and saved and drawn.
- **A soldier of the city's owner standing on one** that sits on that city's own
  land -- the same twenty-one tiles it works -- keeps `POSTS.contentBonus` more
  citizen content there.
- **No owner**, for the same reason a road has none. What matters is who is
  standing on it.
- **Settlers do not count.** A Peon standing in a guardhouse is a Peon hiding.
- **Torn down by section 96's pillaging**, which is the third customer that
  section was promised, and it cost one line to honour.
- **`POSTS.maxPerCity` a city**, which is where the measurement comes in.

The Posting buildings stay in the game but stop paying when posts are on: the
arms are the two versions of the same idea, which is what this section asked for
-- "measured against this, not against zero".

### The first version was a Horde mechanic

At **two** posts a city -- section 101's number, since the Posting wanted two
soldiers and two huts can hold them:

| arm | tuned | held-out | pooled |
|---|---|---|---|
| posting building | 30-24 | 33-21 | 63-45 (58%) |
| garrison posts, two | **38-16** | **37-17** | **75-33 (69%)** |

Paired on the same 108 maps: **19 games flipped to the Horde against 7 the other
way, p = 0.029**, with orc population +4.9 (p = 0.010) and **orc advances +1.0
(p = 0.00002)**.

The mechanism was written down in this section before the code existed, quoting
section 101's probe: **only the Horde ever builds a Posting, because only the
Horde riots.** Its cities spend nearly twice as long at their content limit and
more than twice as long in disorder. A calm mechanic priced the same for both
sides is, in play, paid to one of them -- and posts made that worse than the
building did, because they are cheaper: three worker-turns against thirty
shields, an upkeep, and a barracks first.

### Halved, and asked again

`maxPerCity` is **one**. The post is still what the building could never be --
somewhere to stand that is not the gate -- and worth half of what it was.

| arm | tuned | held-out | pooled |
|---|---|---|---|
| posting building | 30-24 | 33-21 | 63-45 (58%) |
| posts, one a city | 36-17-1 | 34-20 | 70-37 (65%) |

Paired: **14 to the Horde against 7, p = 0.19** -- no longer a finding, and the
same direction. Cities +0.23 (p = 0.09) and population +1.75 (p = 0.10) are both
short of saying anything. **Advances are not**: orc +0.50, p = 0.002, which is
the one column that survived the halving, and it is the one that says the Horde's
cities are working rather than rioting.

**Shipped at one**, on the reading that this matches section 101's baseline on
the only column that decides games and keeps the rule that section 102 was for.
The lean is small, unestablished, and pointed the same way as everything else in
this arc -- which is section 109's problem now, not this one's.

### What it cost to build, which is worth knowing

Nothing about the AI was easy in this arc, and this was the easy one: the AI
builds a post only for a city at or one short of its content limit, only after
expansion is done (section 28's gate, the same one roads sit behind), and stands
exactly one soldier on each. Section 108's lesson applied before it had to be
learned twice. A probe over six games: four to twenty posts built, four to
fifteen manned.

### Two things noted rather than fixed

- **A post on land shared by two cities calms both**, for one soldier. It reads
  right -- a garrison between two towns watches both -- and it is a real
  generosity. If posts are ever worth more than a content citizen, this is where
  to look first.
- **The Posting buildings are switched off rather than deleted.**
  `POSTING.enabled` is now false by default: they pay nothing and are no longer
  offered, since a building in the list that can never do anything is a trap.
  They stay defined so a save carrying one still loads, and so section 101's
  tests can still pin the rule they measured. Deleting them for good is a
  save-compatibility question rather than a design one.

## 103. The 46, explained: a control that played different maps

Section 94 left one number recorded as odd rather than explained. Its discarded
arm -- the rule tiles on the map with their rule switched off -- won the Horde
**46** games of 108, worse than either shipping configuration, when section 93
said a map with fewer useful specials should *help* the Horde.

It is not odd. The arm was compared with the wrong thing.

### What the three arms actually were

`SPECIALS.rules` does exactly one thing anywhere in the code: `defenseOf` returns
bare-ground defence when it is off. Nothing else reads it, and the AI reads no
specials at all. So:

| arm | tiles in the world | defensive rule | orc wins |
|---|---|---|---|
| absent ("no rule tiles") | no | -- | 54 |
| inert ("no defensive ground") | yes | off | **46** |
| shipping | yes | on | 52 |

Generated six seeds all three ways and compared the results directly:

- **inert and shipping are the same maps** -- identical terrain, identical
  specials, identical starting positions, on all six. The defensive rule is the
  only difference between them.
- **absent is a different map** -- identical terrain, but **every starting
  position moved, on all six seeds**, and the special counts drift by a few
  (192 against 194, 200 against 197).

The reason is one line of world generation. A terrain with a single rollable
special takes no draw to decide which; a terrain with two takes `rng.int`. Putting
the rule tiles in the roll gives grass, forest and desert two choices each, so
every draw after the first special is shifted -- and starting sites are chosen
*after* specials, because `siteScore` reads them. The terrain survives because it
is generated before; nothing after it does.

### Paired seed by seed, it is obvious

| comparison | same winner | toward Horde | toward Kingdom |
|---|---|---|---|
| inert &rarr; shipping (same maps) | **86** / 108 | 14 | 8 |
| absent &rarr; shipping (different maps) | **50** / 108 | 28 | 30 |
| absent &rarr; inert (different maps) | 53 / 108 | 23 | 31 |

Changing one defence rule on identical maps changes the winner of one game in
five. Changing the starting positions changes more than half of them -- which is
what two unrelated sets of games look like, and what "the control" actually was.

### What that corrects

- **The 46 is the defensive rule's effect, not an oddity.** On identical maps,
  defensive ground takes the Horde from 46 to 52, the same direction on both sets
  (+5 tuned, +1 held-out). Not established -- 22 flipped seeds split 14 to 8,
  which a coin does about three times in ten -- but it is the right comparison,
  and it points the opposite way from section 94's conclusion.
- **Section 94's headline does not hold as written.** "A special that pays out
  nothing does not move the faction balance" came from absent against shipping,
  54 against 52 -- a comparison of different games in which a +6 rule effect and
  the luck of 108 new starting positions happened to cancel. Why defensive ground
  would favour the attacking side is not established.
- **Section 94's control did prove what it narrowly claimed.** With the tiles
  absent the world reproduces section 93's exactly, to the decimal. It just
  cannot also serve as the control for the tiles being present.
- **Section 93 carries the same caveat.** Its arms change `SPECIALS.chance`,
  which changes every `rng.chance` in the special roll and so every starting
  position. Its three arms still run 60, 54, 49 in order on both sets, so the
  direction -- yield specials are a Kingdom lever -- is still evidence. The sizes
  include map luck.

### And the harness now says so

The section 59 trap again, in a new coat: two arms that look paired and are not.
Every outcome carries `map`, a fingerprint of the terrain, the specials and every
starting position, and `runSweep` notes on each seed set how many seeds the arms
played on different maps. Noted rather than refused, because some questions --
anything about world generation -- cannot be asked any other way. But noted,
because section 94 read one as a control.

The sweeps since are unaffected: raiders and Postings act after world generation,
and their no-change arms have reproduced exactly.

## 104. The game as played: raiders and Postings together

Section 100 measured raiders leaning toward the Horde with Postings still
unreachable. Section 101 measured Postings leaning the same way with raiders off.
The games actually being played have both, so this fills in the last cell.

216 games, both seed sets. Neither raiders nor Postings touch world generation,
so every arm below plays the same maps and can be paired seed by seed. The
raiders-without-Postings arm reproduced section 100's raiders-on arm exactly --
wins, cities, population and sacks to the decimal.

| | no Posting | Posting |
|---|---|---|
| **raiders off** | 28-26, 24-30 &nbsp;**52 (48%)** | 30-24, 28-26 &nbsp;**58 (54%)** |
| **raiders on**  | 30-24, 30-24 &nbsp;**60 (56%)** | 33-21, 29-25 &nbsp;**62 (57%)** |

The leans do not add. Raiders are worth about eight games and Postings about six,
but together they are worth ten.

### Paired, one step at a time

| step | same winner | toward Horde | toward Kingdom | a coin does this |
|---|---|---|---|---|
| Postings, raiders off | 86 | 14 | 8 | 3 times in 10 |
| raiders, Postings unreachable | 74 | 21 | 13 | 1 time in 4 |
| Postings on top of raiders | 94 | 8 | 6 | **8 times in 10** |
| **the game as played, against section 94** | **72** | **23** | **13** | **1 time in 8** |

- **Postings add nothing measurable once raiders are in.** Eight flips against six
  is as close to no effect as this harness can report.
- **Every single step is unestablished, and the whole is the nearest thing to
  real in this file today.** From section 94's shipping game to the one being
  played, 23 games move toward the Horde and 13 away -- the same direction on both
  sets, 10-5 and 13-8. Not established by the usual standard, but not the kind of
  number to wave away either.

### What to do with it

**Nothing yet, deliberately.** 57% is well inside section 90's band, and the arc
of this file has been the Horde climbing *toward* even -- 34% at section 82, 50%
after section 86's calm change. It has now drifted a few points past even, in
small steps that were each too small to see.

Worth writing down that there are now **three** shipping mechanics with an
unestablished lean toward the Horde, all pointing the same way: raiders (section
100), Postings (section 101), and defensive ground (section 103). If play says the
Horde is winning too easily, those are where it came from -- and section 100 says
most of the raiders' share arrived as lost Kingdom dominance wins, which is the
first place to look.

## 105. Roads, the first slice

Section 27's first two steps -- the overlay and the save, then movement -- in
Civ2's terms, because Civ2's terms were asked for.

### What shipped

- **A road is a flag per tile**, `state.roads`, and the first thing on the map
  that changes after world generation. Created with the first road rather than
  with the map, so a game nobody builds in, and every save from before roads,
  carries nothing. Saved run-length packed, like the fog.
- **Peons and Peasants lay them where they stand** -- R, or the unit panel.
  Two turns on grass or wastes, four in forest, hills or swamp, six up a
  mountain. The job advances at the top of the owner's turn, and walking off
  abandons it.
- **A step from one road tile to the next costs a third of a move.** Onto a road
  or off one is the ground's price. A city counts as a road. A road does not know
  whose it is.
- **Drawn over the terrain, not baked into it** -- the terrain layer is built once
  per map -- as a spoke from each road tile toward every neighbour that is a road
  or a city, and a hub for a road on its own.
- The Orcpedia's terrain tab, the controls list, and ART_PROMPTS all say how.

### One price for a step

`stepCost` is now the only place a step is priced, and the pathfinder, the march
estimate and the step itself all ask it. They each read `terrainMoveCost`
directly before, which is how section 27 counted four places to change -- and
four copies is how two of them would have disagreed about roads.

Movement is snapped to whole thirds after every step. Three road steps from one
point leave `1e-16` in floating point, and a unit with a sliver of movement reads
as idle forever. Whole points are untouched.

### Section 27's fog question

Remembered on explored ground, the way cities are: an enemy's roads are drawn
wherever the ground has ever been seen, which is exactly what an enemy's cities
already do. If that turns out to give away too much, it gives away cities first.

### The AI does not build roads, and nothing about AI games changed

Deliberately, for this slice. With no road on the map `stepCost` returns the
ground's price without looking, and a city-only "road" can never make a step
cheaper because no two cities are ever adjacent (`MIN_CITY_SPACING = 3`).

Checked rather than assumed: 24 games from the saved raiders-on run -- with and
without Postings -- replayed on this branch came back **identical in every
column**: turns, winner, fights, captures, cities, population, advances, ladder,
ending, sacks.

**So every earlier measurement still stands, and none can see roads.** Until the
AI builds them, roads are an advantage only a person can take, and no sweep will
register them.

### Verified in the game

The button reads "Build Road (R) · 2 turns" on grass; clicking it and pressing R
both start the job; the panel shows "laying a road · 2 turns left"; the road is
laid when the turn comes round and the log says "Peon finishes a road."; the
canvas at a crossroads is the road colour to the pixel; and movement reads "⅔ / 2".

Worth knowing about the look: every road tile joins **all eight** road
neighbours, diagonals included, so a crossroads with a road beside it draws as a
diamond. That is Civ2's rule doing what it did in Civ2. Art can soften it; the
rule should not change for it.

### Also in this change: the save fixtures

`tests/fixtures.test.ts` rewrites `fixtures/*.w2c` on every run, and they had not
been committed since section 95. The versions committed here differ a great deal
from those -- unit counts, cities, the RNG state -- and **none of that is roads**,
which the replay above shows leave AI games identical. It is the AI changes merged
since, most plainly section 101's Postings, which changed what the AI builds.
Committing them was an accident of `git add -A`; keeping them is right, because
they are meant to be the current game.

### Next, in order

1. **The AI building roads.** Until it does, roads are a player-only advantage and
   invisible to every sweep. It wants its own measurement, since faster armies
   are a balance change for whichever side uses them better. **Done: section
   107**, measured over 216 games.
2. **Trade on roads** -- section 27's third step, and Civ2's +1 on open ground.
   Moves the economy, so measured on its own. **Done: section 106**, as gold
   between two cities that both have something to sell rather than as a tile
   yield -- and measured at nothing, for the reason section 108 is about.
3. **Sections 96 and 102 now have their machinery.** A thing on a tile, laid by a
   worker, saved, drawn, and removable is exactly what pillaging and the garrison
   post were waiting for.

### The road art, and what real art changed about drawing roads

The drawn line was a placeholder, and the first real art found three things it
had been hiding.

**Generators will not draw spokes.** Asked for nine stubs from the centre, the
first sheet came back as complete road tiles -- a straight, bends, S-curves, a
T -- in tall bordered frames; a bend joins two edges, so a set of those would need
a piece for every combination of neighbours. The second sheet was mostly the same,
but its straights and diagonals were clean. So the source is now **named straight
pieces** (`hub`, `straight`, `diagonal`, and optionally `across` and
`antidiagonal`) and `prepare_art.py` cuts each straight into two spokes itself,
keeping half the road's width past the middle so two halves meeting at a bend
overlap instead of notching. The renderer lays the hub under every road tile to
round the joint. The output is still the nine-frame strip, so the loader did not
change.

**Drawing every diagonal neighbour looked wrong.** Every road tile joins all eight
road neighbours for movement, and drawing all eight put a brace across every bend
and a diamond around every crossroads -- tolerable as a thin line, plainly wrong as
a textured road. `roadLinks` now draws a diagonal only when neither tile beside it
is a road, the same test the terrain blend uses for a corner. **Movement is
unchanged**: a diagonal step along a road still costs a third.

**Diagonals pinched at every tile corner.** A diagonal crosses a corner, and a
frame that stops at its own tile cuts the road to a point there. Frames now carry
an 8px bleed (48px drawn centred on a 32px tile), filled with the same piece one
tile on -- which is exactly what the neighbour draws there, so the overlap is
seamless. That alone did not fix it: generated diagonals are clipped to their own
square, so the copy one tile on repeats the same narrow neck. A second copy half a
tile along the road puts its full-width middle over the corner, and because the
ruts run along the road they still line up.

Checked in a preview image first (straight, bend, crossroads, two diagonal runs
meeting in a V, a lone road) and then in the game. The current pieces were cut by
hand from the generator's second sheet; ART_PROMPTS now asks for the five pieces
directly, with fainter ruts, since at 32px the strong ones read as planks.

### Decided: Bridge Building teaches roads, and Peons keep the job

Two questions from play, both settled.

**Does a Peon cost a citizen?** No. The worry that it would make roads an
expensive population sink was worth checking, because it used to be true:
`SETTLER.costsCitizen` is off, and has been since section 17 measured it costing
the Horde about half its wins. A Peon costs 20 shields and needs a city of size
two to build it, and the city does not shrink. A worker sent to lay roads costs
shields and upkeep, not people.

**Who lays roads?** Peons and Peasants, still. Section 28 is the reason not to
split out a worker yet: `settler: true` is read in eight places that each mean
something different by it. The split becomes necessary when the AI builds roads,
because a road-working Peon would then count toward its expansion target. Until
then it only matters to a person, who knows which Peon they told to dig.

**Which advance?** Bridge Building. Measured over six games, both sides learn
Mapmaking by a median of turn 12 (Horde) and 15 (Kingdom) -- it is the first thing
both AIs research, 25 beakers with no prerequisite -- so it would barely gate
anything. Bridge Building arrives at a median of turn 21 and 24, latest 30, and is
already the movement advance: forest and swamp cost 1, outposts and depots. Roads
belong with it, and Mapmaking stays about sight.

The gate is on **building**, not walking: anybody may still use a road somebody
else laid. The Build Road button does not appear until the advance is known, and
pressing R before then says what is missing. The AI does not build roads, so no
measurement moves.

### Build Road To

Asked for from play the moment roads existed: laying a road one tile and one
order at a time is not how anybody wants to join two cities.

- **Shift+R, or the Road To… button, then a click.** Armed the way an ability
  is, because a left click on open ground is already a march and has to know it
  means something else this time.
- **The worker follows the route a march would take**, digging on every tile
  that wants a road -- both ends included -- and walking over road that is
  already down, which costs a third, so it can cross several tiles of it in one
  turn. The order ends when the destination has its road.
- **Carried across turns at the top of the owner's turn**, after that morning's
  digging has advanced, so a worker that finishes a stretch walks on to the next
  one the same turn.
- **Interrupted like a march.** A friendly in the way is a traffic jam and waits.
  An enemy coming into view, or a step that cannot be retried, ends the order.
  Halt (X) cancels it, any order given by hand replaces it, and a worker on a
  road-to is not counted among the units with nothing to do.
- **`roadTo` on the unit**, beside `goto` rather than folded into it, because a
  march and a road-to are interrupted by different things. Optional, and saved.

**One thing the first test caught.** On open ground many routes tie -- three
steps east can be taken as east, north-east, south-east -- and the pathfinder
takes whichever it meets first. A march does not care, but a road is left behind
as a record of the route, and the first version laid one that bent off the
straight line for no reason. Road-to routes now add a thousandth of a point to
every diagonal step, which breaks those ties toward the straight line and, since
even sixty-four diagonals add less than one road step, never makes a longer route
win. Marches keep the plain route, so no AI game changes.

## 106. A road between two treasuries

**Built.** Jeremy's idea, from the first road slice: roads should pay for the
time they take, and the natural place for that is the gold buildings. Section
27's third step, after the overlay and the movement.

### The rule as it shipped

- **Two of your own cities joined by road** -- a continuous run of road tiles,
  each city tile counting as road, as it already does for movement. Walked with
  `connectedByRoad`, over road the side has explored and no other.
- **Both ends with a gold building open**: the Goblin Treasury or the Simple
  Market, or the larger buildings that stand on those.
- **Gold a turn, growing with the distance between them**, measured
  **straight** rather than along the road. Measured along the road, a winding
  road would pay more than a direct one, which rewards building badly.
- **Scaled by the map**: half the width plus the height, so a link spanning the
  map is worth about the same on any map size. `goldAtFullSpan` is six.
- **And a floor that does not move with the map**: five tiles. Cities are
  founded three apart at the closest, and without a floor the rounding alone
  would pay a coin for a road three tiles long -- a reward for founding
  cities side by side rather than for digging.
- **Two links a city**, its best two by what they pay. Every pair is n-squared,
  and a web of small cities joined to each other would multiply into an economy
  of its own.
- **It pays only while both ends are earning.** Those buildings pay nothing with
  nobody standing in the city, and a link cannot pay a city that is itself
  paying nothing. The link is still *listed*, marked idle, because a garrison
  that has wandered off is a thing a player should be able to see and fix.

All of it behind `TRADE.enabled`, so the economy is measured as an arm.

### The player is told, and shown

- **A route that opens says so**, names both cities and what it pays, and points
  at one of them. A route that opens while a treasury stands unguarded says what
  it *would* pay instead, and what to do about it -- quoting gold nobody is
  receiving is a lie the player has no way to check.
- **A route that is lost says so too**, whether the road was cut, a building
  sold, or a city taken.
- **The city view lists them**: which city, how far, what it pays, and whether it
  is paying at all.
- **The Orcpedia has the rule**, and the gold buildings now say that they anchor
  one, which is worth knowing while deciding where the second one goes.

### The council wants roads, for two different reasons

Section 76 said the advisors know things nobody is being told, and this is one:

- **The war advisor** wants a road home to any town that has not got one. A
  third of a move a step is the difference between reinforcements arriving
  during the battle and arriving after it. This half does not need trade routes
  at all.
- **The trade advisor** wants a road between any two counting-houses that have
  none. An unlinked pair is money in the ground.

Both are advice, not automation: they name the problem, and a worker still has
to be sent. Road To makes that one order.

### What it measured: almost nothing, and exactly why

216 games, two seed sets, 40 minutes, against the same game with `TRADE.enabled`
off. The control arm reproduced section 107's numbers to the game -- 35-19 and
32-22 -- so trade routes were the only thing that changed.

| arm | set | orc-hum | cities | pop | routes | route gold |
|---|---|---|---|---|---|---|
| no trade routes | tuned | 35-19 | 7.39/7.00 | 56.9/47.8 | 0/0 | 0/0 |
| no trade routes | held-out | 32-22 | 6.78/7.65 | 48.6/50.6 | 0/0 | 0/0 |
| trade routes | tuned | 36-17-1 | 7.46/6.89 | 58.3/47.4 | 2.0/2.1 | 0.6/0.5 |
| trade routes | held-out | 32-21-1 | 6.57/7.50 | 47.3/49.8 | 1.6/2.0 | 0.6/0.2 |

Roads do not touch worldgen, so all 108 seeds played the same map in both arms.
Paired: **103 of 108 games ended with the same winner**, and not one column moved
-- cities, population, advances, fights, captures and length all sit between
p = 0.34 and p = 1.00, with mean changes of a tenth of a city and two thirds of a
citizen. Two seeds flipped to the Horde, one to the Kingdom, two to a draw.

The reason is in the last two columns, and it is the interesting part. The
routes **exist** -- 3.8 of them a game across both empires -- and they pay
**0.95 gold a turn between the two of them**. In 62 games of 108, nothing at all
was paying when the game ended.

### The AI builds treasuries and then leaves them unguarded

Probed on three seeds, counting the ends rather than the links:

| seed | side | cities | with a gold building | actually earning |
|---|---|---|---|---|
| 1 | Horde | 10 | 5 | **1** |
| 1000003 | Horde | 8 | 7 | 5 |
| 1000003 | Kingdom | 6 | 4 | **1** |
| 7654321 | Kingdom | 8 | 4 | **0** |

A Goblin Treasury pays nothing without a soldier standing in the city, and the
AI counts a garrison as anybody within one tile -- which is the right rule for
defending the place and the wrong one for the building. So it spends sixty
shields and an upkeep on a building that earns nothing, and has been doing so
since long before roads existed. Trade routes inherit that: a link cannot pay a
city that is itself paying nothing.

So this rule is, for now, **a rule a person can use and the AI cannot**. That is
section 91's trap walked into with both eyes open, and the difference from
section 91 is that the sweep now carries the two columns that say precisely
where it stopped, the player is told about every route in the log and the city
view, and the fix is a known AI defect with its own section rather than a
mystery.

**Section 108 is the fix**, and it is worth doing for its own sake: an AI that
guards its treasuries is richer whether or not a single road is ever dug. It has
since been built, and it works: 96 games in 108 now end with a route actually
paying, against 46 here, and route gold went from 0.95 a game across both
empires to about two a turn each. Whether that gold changes who wins was then
measured on its own, below: it does not.

The fallback, if the keeper rule had turned out expensive, was to let a link pay
regardless of the garrison -- simpler, but it would pay a city that is itself
earning nothing, which is why it was not the first choice. It was not needed.

### Asked again, with the gold guarded

Section 108 landed, so the question was finally worth asking: 216 games, two seed
sets, both arms with a keeper standing in every counting-house, differing only in
whether the routes pay.

| arm | set | orc-hum | cities | roads | routes | route gold |
|---|---|---|---|---|---|---|
| no trade routes | tuned | 28-26 | 6.00/7.74 | 45 | 0/0 | 0/0 |
| no trade routes | held-out | 33-21 | 7.07/6.04 | 41 | 0/0 | 0/0 |
| trade routes | tuned | 31-23 | 6.07/7.44 | 44 | 2.0/2.6 | 2.0/2.5 |
| trade routes | held-out | 32-22 | 6.63/6.20 | 41 | 2.2/2.0 | 2.4/2.0 |

The paying arm reproduced section 108's shipped numbers to the game -- 31-23 and
32-22 -- so the gold was the only thing that moved.

**The routes are real this time.** Links at the end went up by 2.1 for the Horde
and 2.3 for the Kingdom, in 76 and 77 of 108 games and down in none
(p = 3e-23), and 96 games in 108 ended with a route actually paying: about **two
and a quarter gold a turn each side**.

**And the gold changes nothing.** 98 of 108 games ended with the same winner, six
flipping to the Horde and four to the Kingdom, p = 0.75. Cities, population,
advances, fights, captures and length all sit between p = 0.10 and p = 0.89, with
means inside a quarter of a city or citizen.

### So what is this rule for

It is worth being plain about it rather than dressing up a null result:

- **At six gold a turn at full span, a trade route is flavour with a coin
  attached.** Two and a quarter gold a turn against an empire earning tens of
  them is a rounding error, and the sweep says so.
- **That is not nothing.** The rule exists so that a road a player digs between
  two counting-houses pays them back, and it does: it is visible in the log, in
  the city view and in the Orcpedia, and nobody has to take it on faith. Section
  73's complaint was about rules that existed and were never shown, not about
  rules that are small.
- **It is also proof the economics are safe.** An economy rule that measured at
  nothing cannot be destabilising anything, which is exactly the licence needed
  to turn it up later.
- **The dial, if it should matter, is `goldAtFullSpan`.** Six is the shipped
  value. Anything materially larger is a different rule -- roads become an
  economic strategy rather than a convenience -- and it wants its own arm, since
  the side that digs first would compound it.

The recommendation is to leave it where it is until something else wants roads to
matter economically -- section 96's pillaging is the obvious candidate, since
cutting a road nobody notices is not much of a raid.

### Tests

`tests/tradeRoutes.test.ts`: what a link pays and what the turn actually hands
over; a gap in the road, an end with nothing to sell, two different sides, and
cities too close together all pay nothing; the garrison rule listing an idle
route rather than hiding it; the cap of two a city; the map scaling; the log
opening and closing a route once and only once; and the lever off. Plus the
empire report counting route gold, which it did not until a test said so.

## 107. The AI lays roads

Section 105 put this first, for a reason that outranked everything else about
roads: until the AI builds them, roads are an advantage only a person can take,
no sweep can see them, and section 106's gold cannot be measured at all.

### What it does

- **Only once expansion is done.** When a side holds its target number of cities
  and knows Bridge Building, a spare worker takes a road job. Below the target a
  Peon is a settler exactly as it always was. That is how this avoids section
  28's entanglement without splitting the unit: a Peon that exists to dig is only
  ever built once the settler count no longer matters to expansion.
- **Join every city to the capital.** A worker picks the nearest city not yet on
  the capital's road network, walks there, and lays a road back with Road To --
  the same order a person gives, so it walks over road already down and digs only
  the gaps. The capital because that is the shape of the supply chain, and joining
  everything to one place joins everything to everything. A city another worker
  is already marching to is left to that one.
- **Workers are built, not only reused.** A city builds one while there is road
  left to lay, about one per four cities, counting the ones already queued so
  every city does not pick one at once. Never in a city smaller than a settler
  needs, and after garrison, expansion, calm and siege in the order of things.
- **Soldiers do not escort road crews.** The escort rule walks a soldier beside
  any settler that is going somewhere; a Peon digging at home is not, and pulling
  a soldier off the front to stand beside it is section 18's chaperone problem
  again.
- **It decides from what its side knows.** `connectedByRoad` walks the network
  across explored road only, the same rule as every other AI decision.
- **All of it behind `AI_TUNING.buildRoads`**, with `citiesPerRoadWorker` beside
  it, so roads are measured as an arm.

### The control

With the lever off, six games replayed on this branch came back identical, in all
fifteen columns, to section 101's posting arm. Nothing about AI games moved except
through roads. The full sweep then confirmed it at scale: the lever-off arm
returned **30-24** and **28-26**, section 101's posting arm to the game.

### It really builds them

The first thing checked, because section 91's Posting measured zero for the
simplest possible reason -- the AI never used it. Each outcome now carries the
road tiles on the map at the end and the share of each side's cities, other than
the capital, joined to the capital by road.

| arm | set | orc-hum | turns | cities | pop | fights | caps | roads | joined |
|---|---|---|---|---|---|---|---|---|---|
| no AI roads | tuned | 30-24 | 270 | 6.20/6.11 | 45.8/43.9 | 28 | 6.8 | 0 | 0%/0% |
| no AI roads | held-out | 28-26 | 274 | 5.57/6.80 | 41.1/46.1 | 29 | 6.9 | 0 | 0%/0% |
| AI roads | tuned | 35-19 | 274 | 7.39/7.00 | 56.9/47.8 | 23 | 5.9 | 44 | 67%/65% |
| AI roads | held-out | 32-22 | 263 | 6.78/7.65 | 48.6/50.6 | 25 | 6.7 | 44 | 59%/64% |

216 games, 54 a cell, 39.8 minutes. Forty-four road tiles a game where there were
none, and about six in ten of each side's outlying cities joined to its capital.
The AI uses the thing.

### What roads did to the game, seed by seed

Roads do not touch worldgen, so every seed played the same map in both arms --
checked by map fingerprint, after section 103. That makes this a paired
comparison, 108 pairs, with a sign test on each column:

| column | mean change | up / down | sign test |
|---|---|---|---|
| orc cities | **+1.19** | 67 / 25 | p = 0.0000 |
| human cities | **+0.87** | 56 / 36 | p = 0.047 |
| orc population | **+9.3** | 71 / 34 | p = 0.0004 |
| human population | **+4.2** | 63 / 38 | p = 0.017 |
| fights | **-4.8** | 26 / 73 | p = 0.0000 |
| captures | -0.5 | 41 / 59 | p = 0.089 |
| game length | -3.5 turns | 21 / 31 | p = 0.21 |
| techs, either side | +0.3 / +0.1 | -- | p = 0.19 / 1.00 |

Both sides get bigger and fight less. Bigger is the road doing its job: a worker
that is digging is not standing still, cities reach each other, and the AI that
holds its target city count now keeps growing instead of idling. Fighting falls
because a third of a move is enough to get a garrison home before it is needed --
roads favour the defender who has them, and an attack that would have caught a
city empty now does not. Victory by dominance rose from 14 games to 19 and points
fell from 73 to 68, which is the same story: more empires reach a dominant size.

### The Horde's eight points, and why this does not ship as a finding

Pooled, the Horde went from **58-50** to **67-41** -- 54% to 62%. That is the
largest single swing any lever has produced since section 59, and it would be a
balance problem if it were real. It is probably not, or at least not yet:

- **Paired, it is 20 seeds flipping to the Horde and 11 to the Kingdom.** Sign
  test **p = 0.15**. Seventy-seven of 108 seeds did not change winner at all.
- **Each set on its own is weaker still**: 11-6 tuned (p = 0.33), 9-5 held-out
  (p = 0.42). Two sets leaning the same way is the only reason to take it
  seriously at all.
- **The growth columns are lopsided the same way** -- the Horde gains 9.3
  population to the Kingdom's 4.2 -- and those *are* significant. If the win
  swing is real, this is the mechanism: the orc personality targets fewer cities,
  so it reaches its target sooner, so it starts digging sooner, so it spends more
  of the game growing.

  **Struck by section 109.** Both personalities target six cities; that guess was
  simply wrong, and it survived three sections because nobody checked a number
  that was easy to check. The mechanism section 109 measured is the one sections
  85 and 101 had already found: the Horde is the side held back by disorder, and
  relief is worth most to whoever was constrained.

So: roads ship with the lever on, and the Horde's lean goes in the ledger as
**unresolved, leaning real, not yet significant**. It wants one more look after
section 106, which changes the economics of roads again and would make any
re-measurement now obsolete. If it does firm up, `citiesPerRoadWorker` is the dial
-- raising it for the orc personality delays its first digger, which is exactly
the advantage in question -- and `PERSONALITIES.orc.targetCities` is the deeper
one.

### A cost worth writing down: the diggers pile up

A six-game probe counted the settler-class units alive at the end: **21 with
roads, 5 without**. Once every city is joined, `roadWorkToDo` stops cities
building more, but the ones already walking around do not go away -- there is
nothing for a worker to do in this game once the roads are done. They are not
founding junk cities (cities founded past the target: 22 of 58 with roads, 18 of
64 without, which is the same rate), they are simply standing there eating
shields that were spent. The fix belongs with terraforming, whenever that
arrives: a worker with no road left to lay should improve a tile instead. Until
then it is a known, paid-for inefficiency on both sides.

### Tests

`tests/aiRoads.test.ts`: a worker takes a job once the target is met and not
before, nothing happens without Bridge Building or with the lever off, one city
builds a digger rather than all of them, and none do once the network is whole --
plus `connectedByRoad` joined, broken by a gap, and blind to road the side has
never seen. 663 pass.

## 108. Somebody stays with the gold

**Built**, on the second attempt. Found while measuring section 106, and true
long before it: the AI built gold buildings that earned nothing, and had been
doing it since the buildings existed.

### What was wrong, which turned out to be three things

A Goblin Treasury or a Simple Market pays nothing unless a soldier is standing
**in** the city. The AI had a rule meant to cover that -- a unit with nothing
better to do goes and holds a city nobody is holding -- and it did not work, for
three separate reasons, any one of which was enough on its own:

- **Nothing ever kept a unit there.** The branch that fortified a unit already
  standing in the city could not fire: "bare" meant no unit of ours on the tile,
  so a city with our own unit in it was never the city picked. A garrison walked
  in one turn and marched out to the war the next, every time.
- **The first bare city, not the nearest.** `find` over the city list and then an
  eight-tile range check: a city nine tiles off was given up on **and the cities
  behind it in the list were never looked at**, so a soldier could stand beside
  an empty city and march past it because a distant one came first.
- **A Peon in the gate counted.** Any unit of ours on the tile made the city look
  held, while the treasury beside it went on paying nothing. Settlers are not a
  garrison, which is exactly what the building asks.

Counted at the end of three games, before any of this changed:

| seed | side | cities | with a gold building | actually earning |
|---|---|---|---|---|
| 1 | Horde | 10 | 5 | **1** |
| 1000003 | Horde | 8 | 7 | 5 |
| 1000003 | Kingdom | 6 | 4 | **1** |
| 7654321 | Kingdom | 8 | 4 | **0** |

### The first attempt, and why it is written down rather than deleted

The obvious fix -- **keep a soldier in every city** -- was built, and measured,
and was a disaster. 324 games, three arms, paired on identical maps:

| column | with a keeper in every city | sign test |
|---|---|---|
| games flipping to the Kingdom | **36**, against 9 to the Horde | p = 0.00007 |
| orc cities | **-2.07** | p = 1e-8 |
| orc population | **-19.5** | p = 6e-9 |
| fights | **+20.5** | p = 3e-27 |
| road tiles | **-41** | p = 7e-31 |
| game length | -41 turns | p = 6e-10 |

The Horde wins by attacking, and this parked its army at home. It was overrun,
stayed small, and -- because road building is gated on reaching the target city
count -- never got far enough to dig: road tiles fell from 52 to 10 and cities
joined by road from 80% to 16%. **The change built to make section 106
measurable destroyed section 107 instead**, which is the kind of thing only a
measurement finds. Trade routes in that arm still paid almost nothing, because
the empire that was supposed to be earning them no longer existed.

### What it does now

- **A soldier stays only where a building is waiting on one.** The building's own
  question: `needsGarrison` with no ring requirement, so a treasury or a market
  counts and a Posting -- which wants two soldiers around the city -- stays
  somebody else's problem.
- **The only soldier in such a city stays.** A second one passing through carries
  on to the war, so this is one keeper per counting-house, not a home army.
- **And it will walk to one** within eight tiles that has nobody in it, nearest
  first, where "nobody" means no *soldier*.
- **Behind `AI_TUNING.guardTheGold`.**

That is a handful of cities, and only once a sixty-shield building has been paid
for, which is the whole difference from the first attempt.

### What the narrow rule measured

216 games, two seed sets, against the same game with the lever off:

| arm | set | orc-hum | cities | roads | joined | routes | route gold |
|---|---|---|---|---|---|---|---|
| gold unguarded | tuned | 32-22 | 6.65/7.44 | 52 | 81%/80% | 1.7/2.3 | 1.0/0.2 |
| gold unguarded | held-out | 36-18 | 6.98/6.57 | 50 | 80%/73% | 2.0/2.0 | 0.9/0.4 |
| gold guarded | tuned | 31-23 | 6.07/7.44 | 44 | 75%/81% | 2.0/2.6 | **2.0/2.5** |
| gold guarded | held-out | 32-22 | 6.63/6.20 | 41 | 70%/60% | 2.2/2.0 | **2.4/2.0** |

Paired over the same 108 maps:

- **It does what it was for.** Orc route gold **+1.24** (p = 6e-8), human
  **+1.95** (p = 3e-19), and **96 games in 108 end with a route actually
  paying**, against 46 before. Section 106 is a real rule in AI games at last.
- **And it does not break the balance.** 79 of 108 games ended with the same
  winner, 12 flipping to the Horde and 17 to the Kingdom: **p = 0.46**. No other
  column moved either -- cities, population and length are all p > 0.08.
- **It costs some road.** Road tiles **-8.6** (p = 5e-5) and the joined share
  drifts down a few points, because a keeper standing in the gate is one more
  tile a crew has to walk around and one fewer spare body. Worth the gold, and
  worth watching if section 106's economics are ever widened.

### Two fixes that came with it and are not behind the lever

Both were forced by the first attempt and are right regardless:

- **Road crews start beside the gate.** A crew used to walk *into* the city to
  start a job, which with a garrison standing there is impossible -- one unit to
  a tile. A road that ends beside a city is joined to it, since `connectedByRoad`
  counts a city tile as road and walks diagonals, so the job is the same job.
- **A road job is claimed by other crews**, not by any unit of ours with
  somewhere to be. It always should have been: a soldier marching to hold that
  same city would claim it and send the crew somewhere else.

Measured together, in the control arms of the two sweeps: **road tiles 45 to 52,
and cities joined to the capital from about 66% to about 80%**, with the win
split unchanged. Section 107 got quietly better while section 108 was being
argued about.

### What is left

Section 106 has now been measured with the gold guarded, which was the point of
all this: the routes are real -- two more links a side, 96 games in 108 ending
with one that pays -- and the gold changes nothing, 98 of 108 games keeping the
same winner at p = 0.75. Written up under section 106, along with what that
means for what the rule is for.

## 109. The Horde's drift, across the whole roads arc

**Measured.** Six changes shipped between section 101 and section 102, each one
measured as "not established" on its own, every one leaning the same way. This is
the arm that asks whether the sum of them is real.

### The comparison

216 games, both seed sets, the same maps in both arms. The old arm switches off
everything the arc added -- no AI roads, no trade routes, no guarded treasuries,
no pillaging, no posts -- and puts the Posting building back.

| arm | set | orc-hum | cities | population | fights | captures |
|---|---|---|---|---|---|---|
| section 101 | tuned | 30-24 | 6.20/6.11 | 45.8/43.9 | 28 | 6.8 |
| section 101 | held-out | 28-26 | 5.57/6.80 | 41.1/46.1 | 29 | 6.9 |
| today | tuned | 36-17-1 | 6.80/6.89 | 54.5/50.0 | 25 | 3.9 |
| today | held-out | 34-20 | 6.41/6.63 | 49.5/46.9 | 27 | 4.7 |

**The old arm reproduced section 101 to the game** -- 30-24 and 28-26 -- so
nothing outside `LEVERS` has moved in the whole arc, and the comparison stands.
That check was the first thing asked of it, after section 103.

### It is real, and it is about eleven points

Paired seed by seed: **24 games flipped to the Horde against 11 to the Kingdom,
p = 0.041.** Twelve to five on the tuned set and twelve to six on the held-out
one: the same direction on both, neither significant alone, and significant
together. The Horde's share of 108 games goes **58 to 70, which is 54% to 65%**.

The rest of the board moved too, and this is the part worth reading:

| column | change | sign test |
|---|---|---|
| orc population | **+8.5** | p = 0.003 |
| human population | +3.4 | p = 0.042 |
| orc cities | +0.71 | p = 0.015 |
| human cities | +0.31 | p = 0.18 |
| orc advances | +0.47 | p = 0.014 |
| **fights** | **-2.7** | p = 0.0001 |
| **captures** | **-2.5** | p = 0.00001 |

Both sides are bigger and richer than they were, and there is markedly less
fighting: the arc made this a builder's game. The Horde gained about two and a
half times the population the Kingdom did out of the same six changes.

### Why, and it is not what section 107 guessed

Section 107 explained its own lean by saying the orc personality targets fewer
cities and therefore reaches its target sooner. **That is wrong and should be
struck**: both personalities target six. The mechanism the whole arc points at is
simpler and was already in the queue twice:

- **Section 85 and section 101:** the Horde's cities spend nearly twice as long
  at their content limit and more than twice as long in disorder. Disorder was
  the Horde's specific constraint, and this arc spent six changes loosening
  constraints -- calm from posts, growth from roads and trade, garrisons that
  stay home. **Relief is worth most to whoever was constrained.**
- **Section 23's warning, again:** a mechanic denominated in X favours whoever
  needs X most. The arc added four mechanics denominated in worker-turns and
  calm, and the Horde needed both more than the Kingdom did.
- **Less fighting suits the side that was losing cities.** Captures fell by two
  and a half a game; roads get a garrison home and section 108 keeps one there.
  A quieter game is a game where an early Horde stumble is no longer fatal.

None of the six changes is wrong on its own terms. The sum of them moved the
game, which is what a sum of six unestablished leans in one direction was always
at risk of doing, and is the reason to check.


### The first dial tried: `CALM.base` 6 to 5

Jeremy picked the most targeted of the three, and it is targeted: it works, it
overshoots, and it costs more than the thing it fixed.

| arm | set | orc-hum | cities | population | advances | fights |
|---|---|---|---|---|---|---|
| calm 6, today | tuned | 36-17-1 | 6.80/6.89 | 54.5/50.0 | 28.4/24.9 | 25 |
| calm 6, today | held-out | 34-20 | 6.41/6.63 | 49.5/46.9 | 26.5/24.3 | 27 |
| calm 5 | tuned | **22-32** | 5.44/8.24 | 41.5/55.0 | 26.9/24.5 | 21 |
| calm 5 | held-out | 29-25 | 6.15/7.19 | 43.4/47.3 | 24.7/23.7 | 22 |

Paired on the same 108 maps: **24 games flipped to the Kingdom against 5,
p = 0.0005** -- the strongest single result in the arc, and the tuned set alone
carries it at p = 0.0013. Pooled, the Horde goes **70-37 to 51-57: 65% to 47%**.

**Eleven points of drift, corrected by eighteen.** That is the first problem.
The second is what it cost:

| column | change at calm 5 | sign test |
|---|---|---|
| orc advances | **-1.60** | p = 0.00000017 |
| orc population | **-9.50** | p = 0.002 |
| orc cities | -0.81 | p = 0.018 |
| human cities | +0.95 | p = 0.034 |
| human population | +2.69 | p = 0.55 |
| human advances | -0.48 | p = 0.080 |
| fights | -4.12 | p = 0.00000000002 |

The Horde loses a city, nine and a half citizens and **a whole advance and a
half**, and the Kingdom gains a city without gaining significant population. The
asymmetry that made the arc a Horde arc runs in reverse here for the same reason:
calm is what the Horde uses most, so scarcity takes most from the Horde.

**Not shipped on this evidence.** Balance bought by making the Horde smaller is a
bad trade in this particular game: the counting ladder *is* the joke, and the
side whose entire gag is discovering that more than one orc can stand in the same
place should not be finishing games a citizen short and an advance and a half
behind. Section 86 moved this lever once and the game grew; moving it back costs
more than the eleven points are worth.

### Where that leaves it

Three readings, and the numbers now exist for all of them:

- **The drift is +11 and posts are about +7 of it.** Section 102 measured 14
  games to 7 on its own. Turning posts off would land the game near 58%, which is
  where it sat after roads and before posts, and would cost nobody any size --
  but it would mean shipping a rule and then not using it.
- **Calm 5 lands at 47%**, which is even, and is available at the price above
  whenever a smaller, tighter game is the preferred one.
- **65% with everything on** is the game as it stands: bigger, longer, less
  bloody, and one-sided.

What has not been tried is a dial that takes size off the Horde without taking
calm off everybody -- `PERSONALITIES.orc.targetCities` at five is the obvious
one, since nearly three quarters of these games now end on points and points are
mostly size. That is one arm, and it is the next thing to run if 65% is not
acceptable and 47% is not either.

### The second dial, and the one that shipped: the Horde targets five cities

Aimed at the winning condition rather than at the growth behind it. About three
quarters of these games end on points, points are mostly size, and size is mostly
cities -- so one fewer city takes score off the Horde without making calm scarcer
for anybody.

| arm | set | orc-hum | cities | population | advances | fights |
|---|---|---|---|---|---|---|
| orc targets 6 | tuned | 36-17-1 | 6.80/6.89 | 54.5/50.0 | 28.4/24.9 | 25 |
| orc targets 6 | held-out | 34-20 | 6.41/6.63 | 49.5/46.9 | 26.5/24.3 | 27 |
| orc targets 5 | tuned | 29-25 | 5.41/7.41 | 45.9/53.9 | 27.3/24.4 | 29 |
| orc targets 5 | held-out | 27-27 | 5.74/6.72 | 45.5/47.6 | 26.2/24.8 | 32 |

Paired: **19 games to the Kingdom against 5, p = 0.0066**, ten to three and nine
to two on the two sets. Pooled, **65% to 52%** -- eleven points of drift answered
with thirteen, landing on even rather than past it.

Against the calm dial, on the columns that decide whether the correction is worth
having:

| | `CALM.base` 5 | orc targets 5 |
|---|---|---|
| Horde share | 47% | **52%** |
| orc advances | **-1.60**, p = 0.0000002 | -0.66, p = 0.09 |
| orc population | -9.50 | -6.28 |
| fights | **-4.12** | **+4.45** |

The advance column is the one that settles it. Calm at five took an advance and a
half off the side whose entire joke is the counting ladder; targeting five cities
takes two thirds of one and cannot be distinguished from noise. And it hands back
four and a half fights a game: a Horde with one fewer city sends more of what it
has out of the gate, which undoes a little of the quiet the arc had settled into.

**Shipped**, and it is the only balance change in the whole arc.

### What it cost elsewhere: the per-commit band

Section 90's six-seed guard failed on this change, reporting the Horde at 37% of
the Kingdom's cities where 216 games say 73% and eighteen seeds say the band is
fine. A side that founds fewer cities carries more of its score in each one, so
the spread between games widened and six games stopped being enough.

**The sample grew to twelve rather than the band widening**, which costs about a
minute a run. Widening a band to admit a change is how section 90 described the
guard it replaced -- one that "passed happily through the whole 34% stretch" --
and doing it the same day as a balance change is how that happens.

### What to do about it, which is a decision and not a measurement

The question is not which rule to undo -- each is defensible -- but **how good
the Horde ought to be**, and that is Jeremy's call. Three candidate dials, with
what each would actually do:

1. **`CALM.base` 6 to 5.** The most targeted: calm is the thing the Horde needs
   most, so making it scarcer costs the Horde most. It is also the lever section
   86 already moved once on 432 games, so the ground is known. Risk: it makes
   every city's early game harder, and the Kingdom's too.
2. **`PERSONALITIES.human.caution` 0.48 to about 0.35.** The Kingdom attacks at
   worse odds than it does now, which suits a game with fewer captures in it.
   Leaves every economic rule alone and changes only how the Kingdom plays.
   Risk: a bolder Kingdom throwing units away could make it worse, which is what
   caution 0.45 was measured to do once before.
3. **Nothing, and say so.** 65% is outside anything this project has called even,
   but the arc also made the game longer, bigger and less bloody, which is a
   better game to look at. If the Horde being ahead is acceptable flavour, the
   honest move is to write that down as a decision rather than leave it as a
   drift nobody chose.

Whichever is picked, it is one arm against today's settings, both seed sets, and
the pooled figure to beat is **70-37**. The first one was tried and is written up
above: it works, it overshoots, and it shrinks the Horde by more than the drift
was worth.

## 110. The Demonic Portal and the Mysterious Object

Section 10's two joke endings, built: the first way to win a game **on purpose**
that is neither conquest nor outlasting the clock. The settings live in
`ALT_VICTORY` (`src/sim/endings.ts`) and are on the lever list.

### How each side gets there: three works, known from the start

Built the way a Civilization tech victory is built. One advance at the far end of
each tree unlocks three works: two lesser ones for any city, and a final one for
the capital once both stand.

| | Horde | Kingdom |
|---|---|---|
| advance | **Somebody Knocked** (200) | **Do Not Touch That** (200) |
| needs | The Dead Are Messed Up + Insanity | Lordship + Insanity |
| lesser works, any city | The Knocking Stones (180), The Pit of Offerings (180) | The Committee Chamber (180), A Very Good Pedestal (180) |
| final work, capital | **The Demonic Portal** (240) | **The Mysterious Object** (240) |
| when it stands | opens; the city wears a mark | appears; a grey object with a button, **not explained** |
| lands | if still held **10 turns** later | if still held **10 turns** later |

The rules, all enforced in `endings.ts`:

- **Everybody is told the moment work begins** -- the first time any work goes into
  production -- and again as each work is finished, and when the final one stands.
- **One of each per empire**, and a work cannot be started in a second city while
  it is under way in a first. None can be bought with gold.
- **Taking a city tears down every work standing in it**, the final one included.
- **An ending is only read on its builder's own turn**, or it lands before the
  other side has had its last move to stop it.

**The AI** puts the advance chain on both research lists (the Horde's never asked
for Insanity before), builds works in any garrisoned city ahead of expanding, and
marches towards a rival's capital or finished works once the rival has begun --
more strongly once the count is running.

**The advisors**, as the idea behind each ending would have it. Only the Horde's
Death Mage and Death Knight care about the Portal, and only the Kingdom's Court
Archmage and Paladin about the Object -- the Paladin because it may be an
honourable way to end a war. They speak of the road there only when they have
nothing more pressing to say, and of the count ahead of everything. The other
side's ending is a soldier's business: the Blademaster and the Knight-Marshal.

### The two versions this replaced, and why

**One silent build.** The first version was a single capital build each, the
Portal announced and the Object told to nobody, pressed on the Kingdom's next
turn. Across seeds 20 to 50 it ended **17 games in 31**, around turn 208; the
Portal ended 3; the Horde won 7 to the Kingdom's 24, in a game section 109 had
left at about two in three the other way. Section 10 had predicted exactly this.

**One announced build.** Telling both sides when the Object was finished, with the
same ten turns as the Portal, changed almost nothing: **16 in 31**, the same games
nine turns later, Horde 8 to 23. The war could not reach a capital in ten turns,
so whoever finished first won, and the Kingdom finished first. The fault was the
structure rather than the secrecy.

**So: three works, known from the start**, which is the part of the Civilization
model that matters -- a long, visible build that turns a research race into a
production race the other side can watch, march on, and interrupt, with the two
sides paying the same shields for it.

### The art

The victory screens already existed. Nine small pieces lead to them, specified in
`ART_PROMPTS.md` and all optional: two advance icons, six work icons, and one city
overlay for an open Portal. The Object has no map mark.

### Where this stands: shipped as a first version

**Five fixes found by playing whole games**, all in the code:

- **Bankruptcy sold the works.** It sold the newest building, which is usually a
  final work: a finished Object vanished two turns into its count and the count ran
  on for ever. It now never sells a work, and a count with no final work behind it
  is cleared and announced.
- **The AI's ending rule starved rioting capitals.** Placed ahead of the rule that
  calms a city, a rioting Horde capital held its Portal at 134 of 240 shields for
  sixty-four turns. It now sits after the calm rule (and after expanding).
- **A garrison refill spent the work's shields.** An empty city builds a defender
  first, and the shields saved for a work paid for it: a Portal fell from 168 of 240
  to 24 in eight turns. A city building or holding a work now keeps a soldier home
  (the section 108 keeper rule, extended).
- **Lesser works went to whichever city saw them first**, including a town of size
  one that needed forty turns for the Knocking Stones while no other city could
  start them. They now start only in one of the empire's two busiest cities.
- **The Horde's research list put the ending behind its two dearest advances**
  (Stupidity for All, Full of Fire). Insanity and Somebody Knocked now come straight
  after The Dead Are Messed Up, as the Kingdom's come straight after Lordship.

**Scouted on seeds 20 to 50** (one seed set, a scratch scout since deleted):

| version | Object | Portal | Horde-Kingdom wins | Horde / Kingdom learned the advance |
|---|---|---|---|---|
| endings **off** (baseline) | -- | -- | **14-17** | -- |
| one silent build | 17 | 3 | 7-24 | -- |
| one build, announced | 16 | 4 | 8-23 | -- |
| three works, told at start | 18 | 2 | 6-25 | 10 / 27 |
| + bankruptcy fix | 19 | 3 | 6-25 | 10 / 26 |
| + research list mirrored | 18 | 2 | 5-26 | 14 / 26 |
| + AI rule after the calm rule | 15 | 5 | 7-24 | 14 / 26 |
| + Horde advance at 100 beakers, not 200 | 17 | 3 | 7-24 | 15 / 26 |
| **+ keeper kept home, works in busy cities (current)** | **15** | **5** | **8-23** | 15 / 26 |

So the endings, as they stand, move about six games in thirty-one to the Kingdom.
The Horde now finishes its works in seven of the fifteen games it learns the
advance (the Kingdom sixteen of twenty-six), and twice the two finished within a
turn of each other. What is left is **research speed**: the Kingdom learns its
advance in 26 games to the Horde's 15, twenty to thirty turns sooner.

**It is not the shape of the tree.** `docs/TECH_TREE.md` (generated by
`tools/tech-tree.run.test.ts`) puts the two roads at twelve advances each, 930
base beakers for the Horde and 965 for the Kingdom, with each AI's list asking
for about a thousand more first. The Kingdom simply earns beakers faster. Halving
the Horde's advance from 200 to 100 changed nothing measurable, because the last
advance was never the obstacle; the road in front of it is.

**The full sweep** (`tools/sweep.run.test.ts`, 108 games an arm, both seed sets, the
design as above):

| arm | set | Horde-Kingdom | conquest / dominance / points / Portal / Object | turns |
|---|---|---|---|---|
| endings off | tuned | 32-22 | 12 / 4 / 38 / -- / -- | 271 |
| endings off | held-out | 31-22, one draw | 15 / 5 / 33 / -- / -- | 261 |
| endings on | tuned | **21-33** | 12 / 1 / 2 / **14** / **25** | 210 |
| endings on | held-out | **20-34** | 11 / 4 / 3 / **10** / **26** | 204 |

It replicates on both sets. Pooled, the Horde goes from **63-44** without the endings
to **41-67** with them -- a swing of twenty-two games in 108, from a Horde lead that
section 109 had already left undecided to a Kingdom lead of about the same size.
The endings decide **75 games of 108** (Object 51, Portal 24), points endings fall
from 71 to 5, and games end about sixty turns sooner. So they do what section 10
wanted -- games end on purpose -- but they over-correct the balance and they decide
too many games; the Object lands twice as often as the Portal because the Kingdom
researches faster.

**Second sweep: rarer endings.** Every work made dearer for both sides, 180 / 180 /
240 to **300 / 300 / 400**, everything else the same:

| arm | set | Horde-Kingdom | conquest / dominance / points / Portal / Object | turns |
|---|---|---|---|---|
| endings on, dearer | tuned | 22-32 | 11 / 4 / 13 / 9 / 17 | 244 |
| endings on, dearer | held-out | 25-29 | 17 / 4 / 14 / 3 / 16 | 234 |

Pooled: the endings now decide **45 games of 108** rather than 75 (Object 33, Portal
12), 27 still go to points, and the Horde wins **47-61** against 63-44 without them --
a swing of sixteen games rather than twenty-two. Rarer, and less lopsided, but the
Object still lands nearly three times as often as the Portal: dearer works cost the
side that researches slower the most, because it has fewer turns left to pay for them.
The obvious next lever is the Horde's road -- dropping Insanity from Somebody Knocked.

**Then the Horde's road, shortened** (Somebody Knocked needs only The Dead Are Messed
Up; works still 300 / 300 / 400), scouted on seeds 20 to 50: the Horde learns its
advance in **22 games** (from 16), often before the Kingdom -- and finishes the works
in **none**. Object 10, Portal 0, Horde 7-23. Research was no longer the bottleneck;
building was.

**Why: a riot spends a half-built work.** A city's shields belong to whatever it
builds next, so when a rioting city switches to a calming building, a unit, or
Placating, the progress on its work pays for that instead, and the work starts again
from nothing -- often in another city. Seed 34: the Pit of Offerings reached 154 of
300 in the capital, the capital rioted and spent it on a Great Totem, and the Pit
restarted from zero elsewhere; by turn 157 every work had been started over, and the
Portal stood at 366 of 400 when the Object landed at 253. Seed 42: the Knocking Stones
reached 241 of 300, the city Placated for twenty turns, and they restarted at 28 in
another town, four hops in all. The Horde riots far more than the Kingdom, and the
dearer a work the longer it stays exposed, which is why each of the last two changes
left the Horde further behind. The fix is a decision (next below), and a full sweep
of the shortened road was not run: the scout already shows it worse.

**Decided: a work's shields are banked with the empire** (`Player.worksBanked`,
`bankWork` in `sim/endings.ts`). A city building a work moves its box into the bank
each turn; switching away, rioting, or starting the work in another city loses
nothing, and the city panel and Horde Report count what is banked. Scouted on seeds 20
to 50 (shortened Horde road, works 300 / 300 / 400): Object 12, Portal **2**, Horde
**7-23**; the Horde learns its advance in 21 games, begins work in 21, and its final
work stands in **2** (from none). The Kingdom: 26 / 25 / 12. Better, but not much --
banking stopped the losses and did not make the Horde build faster, so the next
question is where a Horde work's turns actually go (seed 42 learned it on turn 116
and had no Portal by 217).

**Where a banked Horde work's turns go** (seed 42, replayed side by side). Both sides'
cities make about ten shields a turn, so the two roads cost the same to build. The
Kingdom began on turn 139, had both lesser works by about 165, and the Object stood at
207: about seventy turns, never interrupted. The Horde began 23 turns sooner and had
both lesser works by 152 -- slower, because cities still wandered on and off them, but
banked, so nothing was lost. Then **its capital Placated from turn 140 to 188** with
nine hundred to a thousand gold in the treasury, and the Portal, which only the capital
may build, did not begin until about 190. The Object landed at 217 with the Portal at
249 of 400. What is left is not shields but **the one city allowed the final work
rioting for forty turns**.

**Third full sweep: shortened Horde road, works banked** (works 300 / 300 / 400):

| arm | set | Horde-Kingdom | conquest / dominance / points / Portal / Object | turns |
|---|---|---|---|---|
| endings off | tuned | 28-26 | 12 / 5 / 37 / -- / -- | 267 |
| endings off | held-out | 29-24, one draw | 16 / 4 / 33 / -- / -- | 260 |
| endings on | tuned | **17-37** | 11 / 5 / 8 / 7 / 23 | 235 |
| endings on | held-out | **18-35**, one draw | 14 / 4 / 10 / 4 / 21 | 228 |

**The control moved**, from 63-44 in both earlier sweeps to **57-50**. With the endings
off the works do not exist, so banking cannot be the cause: it is the Horde's research
list, which lost Insanity when the road was shortened and now learns something else
in its place. The baseline to judge against is therefore 57-50, not 63-44.

Against it, the endings take the Horde to **35-72** -- a swing of twenty-two games in
108, as large as the very first sweep and worse than the dearer works alone (47-61).
The endings decide **55 games** (Object 44, Portal 11). Banking did not close the gap
the scout already showed was elsewhere: the Kingdom now researches no faster than the
Horde to its advance, but it builds its three works without its capital rioting, and
the Horde does not.

**Decided: the final work stands in a city holding a lesser work**, not in the capital
(`endingOffered` in `sim/endings.ts`). Once both lesser works stand, either city holding
one may build the Portal or the Object; a third city holding neither may not. The one
city an empire cannot choose no longer holds the ending hostage, and the work still
stands somewhere everybody was told about when it began. The announcements, both
final works' blurbs, the Orcpedia and every advisor line that said "capital" now say
so.

Scouted on seeds 20 to 50, against banking alone:

| | banked, capital only | **final work in a works city** |
|---|---|---|
| Horde-Kingdom | 7-23 | **7-24** |
| Portal / Object | 2 / 12 | **5 / 16** |
| Horde's final work stood (of games it learned the advance) | 2 of 21 | **6 of 20** |
| Kingdom's final work stood | 12 of 26 | **18 of 26** |

The rule did what it was for -- the Portal now stands in six games, and wins five --
but the Kingdom gained as much from it, so the win count did not move and the endings
now decide 21 games in 31 rather than 14. Only seed 40 still reaches turn 299 with
both sides alive, and it is the late-game fixture seed now.

**Fourth full sweep: final work in a works city** (banked, shortened Horde road, works
300 / 300 / 400):

| arm | set | Horde-Kingdom | conquest / dominance / points / Portal / Object | turns |
|---|---|---|---|---|
| endings off | tuned | 28-26 | 12 / 5 / 37 / -- / -- | 267 |
| endings off | held-out | 29-24, one draw | 16 / 4 / 33 / -- / -- | 260 |
| endings on | tuned | **19-35** | 13 / 2 / 2 / 13 / 24 | 222 |
| endings on | held-out | **18-36** | 13 / 5 / 3 / 8 / 25 | 218 |

Pooled: Horde **37-71** against 57-50 without the endings (35-72 with banking alone).
The endings decide **70 games of 108** (Portal 21, Object 49, from 11 and 44), and
points endings fall to five. It replicates the scout on both sets: the rule nearly
doubled the Portal, gave the Kingdom almost as much, and moved the balance by two
games. The endings are now common, not rare, and still cost the Horde about twenty
games in 108.

**Then two levers at once, chosen together:** both counts from ten turns to **fifteen**
(rarer, and longer to reach the city), and the Kingdom's works from 300 / 300 / 400 to
**360 / 360 / 480** (at the lean). Scouted on seeds 20 to 50:

| | works-city rule | **+ fifteen-turn counts, dearer Kingdom works** |
|---|---|---|
| Horde-Kingdom | 7-24 | **9-22** |
| Portal / Object | 5 / 16 | **6 / 13** |
| endings deciding | 21 of 31 | **19 of 31** |
| Horde / Kingdom final work stood | 6 of 20 / 18 of 26 | **9 of 20 / 15 of 26** |

The right direction on every line, and not far. Seeds 32 and 36 reach turn 299 with
both sides alive; the late-game fixture is back on 32.

**Fifth full sweep: fifteen-turn counts, Kingdom works 360 / 360 / 480** (works-city
rule, banked, shortened Horde road):

| arm | set | Horde-Kingdom | conquest / dominance / points / Portal / Object | turns |
|---|---|---|---|---|
| endings off | tuned | 28-26 | 12 / 5 / 37 / -- / -- | 267 |
| endings off | held-out | 29-24, one draw | 16 / 4 / 33 / -- / -- | 260 |
| endings on | tuned | **22-32** | 14 / 2 / 4 / 14 / 20 | 229 |
| endings on | held-out | **22-32** | 14 / 5 / 3 / 12 / 20 | 223 |

Pooled: Horde **44-64** against 57-50 without the endings (37-71 before this tuning).
The endings now cost the Horde **thirteen games in 108**, from twenty, and the two seed
sets agree exactly. They decide **66 games** (Portal 26, Object 40, from 21 and 49), so
they are hardly rarer -- the longer counts moved Object wins to the Portal more than
they moved wins to the war -- and the Object still leads about three to two.

**Shipped at this tuning** (Jeremy's call): good enough for a first version, with the
balance to be revisited once it has been played and the art is in.

> **Correction, and the real number.** Every sweep in this section was run with
> `control()` in `tools/sweep.run.test.ts` pinning `portalTurns` and `objectTurns` to
> **ten**, including the fifth one above -- so the 44-64 that decided the shipping
> tuning describes ten-turn endings, not the fifteen that ship. Re-measured at the
> shipped counts, with section 111's follies on in both arms (2026-09-16):
>
> | arm | tuned | held-out | pooled | conquest / dominance / points / Portal / Object |
> |---|---|---|---|---|
> | endings off | 31-23 | 35-19 | **66-42** | 27 / 10 / 71 / -- / -- |
> | endings on | 28-26 | 34-20 | **62-46** | 27 / 15 / 8 / 34 / 24 |
>
> **The endings cost the Horde four games in 108, not thirteen**, and they still do
> what section 10 asked: points endings fall from 71 to 8 and games end 29 turns
> sooner (259 to 230). They decide 58 games of 108, the Portal now ahead of the
> Object, 34 to 24 -- the reverse of the ten-turn measurement, because the extra five
> turns cost the Kingdom more (it finishes later and has to hold longer). The tuning
> above was chosen against numbers that overstated the lean by about nine games; it
> is not wrong to ship, but nothing in this section's tables describes today's game.

**Still open:**

1. The endings decide about three games in five and still cost the Horde about thirteen
   in 108. The next levers, if play agrees: the Kingdom's works dearer still (420 / 420
   / 560), or counts longer still (twenty turns) to make them rarer.
2. Re-run the full sweep after any change: the arms are set in
   `tools/sweep.run.test.ts` (endings off / endings on), and the report has Portal and
   Object columns. The per-seed scout and the two replay tools used above were scratch
   and are not committed; rebuild them from `playGame` in `tools/sweep.ts` if needed.
3. The late-game fixture seed is 32; any AI or rules change can push it off turn 299.
4. The art is in: all nine pieces in ART_PROMPTS.md ("The nine small pieces"), processed
   by `tools/prepare_art.py`.

## 111. Follies: twelve buildings there is only one of

Jeremy's design, from `docs/follies.md` and `docs/follies_bible.md`: the
game's wonders, called follies. Twelve one-of-a-kind buildings -- four shared, four
the Horde's, four the Kingdom's -- split between ones that help the city holding them
and ones that help the whole empire. Eleven ride on an advance already in the tree;
one, **The Argument With The Sky**, is a new advance needing both Setting Things
Alight and The Cold Shoulder. The art for all thirteen arrived with the design.

### The roster, and what each does here

| Folly | Rides on | Scope | Effect as built |
|---|---|---|---|
| The First Ledger | Not You Again! | city, shared | +50% gold from its city |
| The Yelling Wall | Tower Building | city, shared | +2 sight for its city, and nothing blocks it |
| The Long Peace | Insanity | empire, shared | +1 content citizen in every city |
| The Argument With The Sky | The Argument With The Sky (new) | empire, shared | burning and freezing last twice as long |
| The Loudest Rock | To Be An Orc | city, Horde | units built there get +1 attack for good |
| The Bonepit | Axes Make You Crazy | city, Horde | units built there start a rank higher, up to the top |
| The Bargain Stone | The Dead are Messed Up | empire, Horde | a Dark Bargain takes a third of the donor's health, not half, for the same healing |
| The Long March | Full of Fire | empire, Horde | +1 movement for a unit starting its turn on the Horde's own land |
| The Unfinished Cathedral | Hammers of Glory | city, Kingdom | +1 content citizen in its city |
| The Rumbling Archive | Rumbling Voice | city, Kingdom | mages built there may also strike from one tile further |
| The Long Vigil | We'll Run You Through! | empire, Kingdom | +1 defence for mounted units (Outriders, Knights, Paladins) |
| The Learned Committee | Lordship | empire, Kingdom | +1 sight for every unit |

### Decided with Jeremy before building

- **An empire-wide folly works once it is built**, not when its advance is learned,
  and stops if the city holding it falls. Otherwise the building is decoration and
  the advance alone hands out the bonus.
- **The Spire makes spells last twice as long.** The design said magical attacks
  apply burning and freezing together, which is exactly what `applySpellEffects`
  was changed to stop ("not a thing that happens to anybody"). Longer spells reward
  holding both advances without undoing that.
- **The Long March works on the Horde's own land only.** Nearly every Horde foot unit
  moves one tile, so +1 everywhere doubled the whole army's speed. On its own ground
  it gathers and reinforces faster and is no faster once it invades.
- **Losing a shared race costs nothing.** The shields banked towards it (the same
  banking section 110's works use) go into the box of the city that was building it.

### Defaults taken, and open to change

- Never bought with gold, never sold by bankruptcy, never destroyed by sacking.
- Taken with a city: a shared folly changes hands and works for its new owner; a
  faction folly is torn down, and its builder may raise it again elsewhere.
- Everybody is told when one is finished.
- Costs by the depth of the advance they ride on: 150 (45-85 beakers), 200
  (100-130), 250 (150 and up). No upkeep.
- One of each per empire, and one city at a time; a shared one may be under way in
  both empires at once, which is the race.

### As built, beyond what the design said

- **Code:** rules and races in `src/sim/follies.ts`; the effect queries in
  `src/sim/follyEffects.ts` (kept apart because `rules.ts` asks them, and anything
  `rules.ts` imports must not import `gamestate`). The lever is `FOLLIES.enabled`, on
  the sweep's list. Effects live on `BuildingDef` fields (`citySight`,
  `empireContent`, `builtAttack`, `homeMoves` and the rest), so the Orcpedia reads
  them off the data.
- **Own land**, which the Long March needed and nothing had defined: a city of the
  empire's, or any tile one of its cities could work.
- **Mounted**, likewise: Outriders, Knights and Paladins (`MOUNTED`).
- **Units remember their city's gifts.** A unit from beside the Loudest Rock carries
  `drilled`, one from the Rumbling Archive carries `reach`, both saved on the unit, so
  they keep them if the city falls.
- **The AI** starts a folly in one of its two busiest cities, after the endings and
  before anything military, and only one at a time per empire so twelve of them
  cannot crowd out an army. It does not yet aim from its mages' extra reach; they
  still strike from their ordinary range.
- **A fanfare** (`geoffreyburch-handy-introduction`, Jeremy's choice) plays for the
  builder when a folly is finished, in place of the ordinary chime.

### Measured: follies off against on

`tools/sweep.run.test.ts`, 108 games an arm, both seed sets, the section 110 tuning
as shipped. The off arm reproduces section 110's fifth sweep exactly, which is the
control working.

| arm | set | Horde-Kingdom | conquest / dominance / points / Portal / Object | turns |
|---|---|---|---|---|
| follies off | tuned | 22-32 | 14 / 2 / 4 / 14 / 20 | 229 |
| follies off | held-out | 22-32 | 14 / 5 / 3 / 12 / 20 | 223 |
| follies on | tuned | 21-33 | 15 / 6 / 2 / 12 / 19 | 216 |
| follies on | held-out | 25-29 | 17 / 4 / 2 / 12 / 19 | 221 |

Pooled: Horde **46-62** with them against 44-64 without -- two games, one set moving
each way, which is noise. Conquest and dominance endings rise from 35 to 42, the two
build endings fall from 66 to 62, and games end about eight turns sooner. The
Kingdom's cities and population come down slightly (6.60 to 6.27 cities).

**They are built, which is what makes the flat result mean something.** A scratch
probe over seeds 20 to 27 counted 54 follies in 8 games, three to nine a game: the
Kingdom 30, the Horde 24. The First Ledger, the Loudest Rock and the Unfinished
Cathedral stood in every game, and the Horde won the First Ledger race six times in
eight. The late shared ones went to the Kingdom -- the Long Peace five times of five,
the Yelling Wall both times -- and the Long March was built once. **The Argument With
The Sky was never built**: neither AI's research list asks for Setting Things Alight
or The Cold Shoulder, so the advance is reached only by the cheapest-thing fallback.
So twelve buildings arrive in real games and leave the balance where section 110 put
it.

**Then the AI was taught the way to the Spire** (Jeremy's call): Setting Things Alight,
The Cold Shoulder and The Argument With The Sky now close both research lists. The
same eight games again: the Spire stood in **six**, every one of them the Kingdom's,
which reaches the far end of the shared tree first -- the same reason it takes the
Long Peace. Follies built rose from 54 to 60.

**This moved the games, so the sweep above is of the code just before it.** Three of
the eight changed ending (seed 20 from a Horde dominance to the Object, seed 22 from a
Kingdom dominance to the Portal, seed 25 from the Object to points) -- a longer
research list plays differently -- and no sweep was run of the lists as shipped. The
late-game fixture still reaches turn 299.

### Re-measured on the shipped rules, and a correction that matters more

The sweep above predated the research-list change -- and, it turns out, was run
against a control that pinned section 110's endings at **ten** turns, which is not
what ships. `control()` in `tools/sweep.run.test.ts` set `portalTurns` and
`objectTurns` to 10 long after section 110 shipped them at 15. Every arm measured
since that tuning has therefore been describing a game nobody plays. It is now 15,
and this is the first sweep of the game as it actually ships:

| arm | set | Horde-Kingdom | conquest / dominance / points / Portal / Object | turns |
|---|---|---|---|---|
| follies off | tuned | 25-29 | 12 / 4 / 2 / 19 / 17 | 235 |
| follies off | held-out | 33-21 | 12 / 5 / 3 / 20 / 14 | 241 |
| follies on | tuned | 28-26 | 14 / 7 / 4 / 17 / 12 | 231 |
| follies on | held-out | 34-20 | 13 / 8 / 4 / 17 / 12 | 228 |

**The follies are worth about four games to the Horde** (58-50 without them, 62-46
with), moving the same way on both seed sets (+3 and +1) -- small, and no longer the
flat nothing the ten-turn run reported. They also take work away from the endings:
the two build endings fall from 70 games of 108 to 58, conquest and dominance rise
from 33 to 42.

**And section 110's shipped balance is wrong as written.** Its fifth sweep read the
endings as costing the Horde thirteen games in 108 (44-64 against 57-50 off). At the
counts that actually ship the Horde is *ahead* with the endings on and no follies:
58-50. Nothing here says what the endings are worth at fifteen turns -- that wants
its own arm -- but the lean they were tuned against was measured at ten.

### Still open

1. ~~**Re-run section 110's endings arm at the shipped counts.**~~ Done
   (2026-09-16), written up under section 110: the endings cost the Horde four games
   in 108 rather than thirteen, and today's shipped game -- endings and follies both
   on -- is Horde 62-46. That is about 57%, which section 90's band calls
   unestablished, and it is the first honest measurement of the whole arc.
2. **The Kingdom takes every late shared folly** -- attacked, and it costs balance.
   Two causes, both real: the Horde's research list **never asked for Insanity**,
   which the Long Peace and both magics need (it arrived around turn 190 by the
   cheapest-thing fallback, against the Kingdom's 110), and neither side preferred
   the one kind of folly another empire can take from it. Asking for Insanity
   straight after Happiness, and building shared follies first
   (`AI_TUNING.sharedFollyFirst`), moved the shared follies from 6-10 to 10-12 over
   eight probe games -- the Long Peace from 0-5 to 3-2, the Yelling Wall to 2-2.
   Only the Spire stays the Kingdom's, because it needs both magics and those sit
   at the end of the Horde's list.

   **But it hands the Horde the game**: 67-41 against 62-46, and the two seed sets
   disagree about how much (+6 tuned, -1 held-out), which is the shape of a change
   smaller than it looks sitting on top of a game that already leaned Horde 57%.
   Insanity carries `berserk`, so this is tempo, not just buildings. The two halves
   are separable -- the preference is symmetric and free; the research move is the
   lever.

   **Both shipped** (Jeremy's call): the follies are worth contesting and the
   held-out set says the gain is smaller than the pooled figure. **The Horde at
   about 62% is now the thing to watch**, and this research move is the first lever
   to reach for if play agrees -- put Insanity back at four fifths of the way down
   the Horde's list and the Long Peace goes back to the Kingdom.
3. ~~**The AI does not aim from its mages' extra reach**~~ Fixed. Reach was asked
   of the unit's *kind* in `takeAim` and of the unit itself in `abilityTargets`, so
   the shot was legal from the further tile and the AI would never stand there --
   it walked through it into the ordinary one. Both now ask `unitReach` (type range
   plus whatever the city added), and `takeAim` treats reach as a band, preferring
   its far edge: a tile further out is another turn the enemy has to spend crossing,
   and the shot is the same from either. Not swept: with no extra reach the band is
   the single distance it always was and the tie-break is unchanged, so only a mage
   from the Archive behaves differently.

### Two things a played game found (turn 69, Jeremy's save)

**A Road To pointed at your own city waited at the gate for ever.** Both the
player's Peons stood on a road with a standing order to a city of their own, and
did nothing for the rest of the game: a city tile can never take a road and always
has somebody standing in it, so the step was refused as a traffic jam, the worker
waited for the jam to clear, and there was nothing to dig where it stood either.
It read as "Road To does not work when you are on a road". `advanceRoadTo` now
ends the order when nothing on the remaining route wants a road -- a city, water,
or a stretch already laid -- and says so.

**A shared folly stopped being built and nobody noticed.** The Kingdom finished
The First Ledger on turn 47; the player's capital had been building it, stopped,
and the only word of it was a line in the log. From the player's side the build
had vanished. Three changes, and the third is the general one:

- **Everybody is told when work begins on a shared folly**, not only when one is
  finished. There is one in the whole game, so somebody else starting is the thing
  that changes what your cities should build. Told once per folly per empire
  (`Player.folliesTold`).
- **The lost-race line says what happened** -- that the folly is lost, that there
  was only one, and that the shields are kept.
- **These are raised as a dialog**, not left in the log: `openNotice` in
  `src/ui/notice.ts`, driven from `promptFollyNews` in `main.ts`, which reads the
  log by cue (`folly`, `folly-race`) and queues behind the other turn-start
  questions. Jeremy: "the log is not sufficient."

## 112. Terraforming: something for the diggers to do

Section 107 found the diggers piling up: 21 settler-class units standing about at the
end of a game with roads against 5 without, every one costing upkeep, because once
every city was joined a worker had nothing left to do. This gives it the land.

### What was decided (Jeremy)

- **Four jobs:** irrigate grassland or wastes (+1 food), mine hills (+1 shield) and
  mountains (+2), and clear forest or swamp to grassland.
- **Each side its own names, one picture each.** *A Ditch Somebody Fell In* / *Tidy
  Furrows*; *The Big Hole* / *A Respectable Mine*; *Stomping It Flat* / *Managed
  Woodland Reduction* for a forest, *Somebody Fell In Again* / *Reclaiming the Bog*
  for a swamp.
- **Taught by Tree-Hugging**, the Granary advance -- having hugged the trees, everybody
  agrees they are in the way -- and **raiders can tear it up**, as they do roads.

### As built

- **Rules** in `src/sim/terraform.ts`, lever `TERRAFORM` on the sweep's list. A worker
  on `improve` carries a `job` and counts down `work` at the top of its turn, the
  same way a road is dug. Turns: irrigation 3 on grass and 4 on wastes, mines 5 on
  hills and 8 on mountains, clearing 5 for forest and 6 for swamp.
- **Irrigation needs water beside it**: the coast, a city, or a ditch already dug --
  so a field spreads inland from somewhere, as Civ2's did.
- **The yield adds on top** of the terrain and any special, in `tileYield`.
- **Clearing changes the ground**, drops whatever special was on it, and bumps
  `state.terrainEdits`, which is now part of the key the map picture is cached
  under -- the picture is otherwise built once per map and would never show it.
- **Saved** as two more packed layers beside the roads and posts (`irrigation`,
  `mines`), absent from every older save.
- **Controls:** Shift+I, Shift+M and Shift+C on a worker, and a button for each job
  the ground under it allows, named in its side's words with the turns. I, M and C
  alone still mean the report, the sound and centring.
- **Pillage** takes improvements along with roads and posts, in one turn's work.
- **The AI** gives a worker land once the roads and posts are done: the best worked
  tile nobody else has claimed. It irrigates and mines, and clears swamps -- strictly
  worse than the grass they become -- but not forests, which trade two shields for
  one food and one shield.
- **Drawn** under the roads: real art from `terrain/improvements/` when it exists,
  otherwise three furrows and a line of water, and a hole with a prop over it.
- **The Orcpedia** explains it in the Terrain pane, in the reader's side's words.
- **Found on the way:** ten of the sixteen advance flags reached the tech cards as
  bare identifiers ("Granary, terraform"). Every flag has a line now, and the table
  is typed so a new one without a line will not compile.

### Measured: terraforming off against on

`tools/sweep.run.test.ts`, 108 games an arm, both seed sets, the game as it ships
otherwise. The off arm reproduces section 111's last "after" arm exactly (34-20,
33-21), which is the control working.

| arm | set | Horde-Kingdom | cities H/K | population H/K | conquest / dominance / points / Portal / Object |
|---|---|---|---|---|---|
| terraform off | tuned | 34-20 | 6.57 / 6.72 | 49.9 / 43.5 | 14 / 7 / 2 / 21 / 10 |
| terraform off | held-out | 33-21 | 6.63 / 6.11 | 47.1 / 39.5 | 17 / 10 / 5 / 13 / 9 |
| terraform on | tuned | **23-31** | **4.39** / 6.54 | 40.4 / 50.7 | 18 / 6 / 6 / 14 / 10 |
| terraform on | held-out | **27-27** | 5.31 / 5.20 | 42.5 / 42.3 | 23 / 4 / 6 / 9 / 12 |

**Seventeen games from the Horde to the Kingdom**, both sets agreeing (-11, -6):
67-41 becomes 50-58. On the numbers alone that is closer to even than the game it
replaces, but the way it gets there is not a balance change: the Horde's cities fall
from 6.6 to 4.4 on one set and its population by a fifth, while the Kingdom's grow.
Something breaks for the Horde. Not shipped until it is understood.

**Why: the Horde riots.** A scratch probe over seeds 20 to 27, terraforming off and
on: both sides irrigate about equally (153 and 149 worked tiles), but the Horde's
share of city-turns in disorder goes from **4% to 9%** and the Kingdom's from 1% to
2%. More food grows cities past their content limit, a rioting city produces
nothing, and the Horde -- the side that grows fastest and was already pressed against
the limit (section 85) -- pays for it.

**Teaching the AI to irrigate only where a city has room to grow did not fix it.**
Ditches fell from 153 to 114 and mines rose from 3 to 13, and the Horde's disorder
stayed at 9%: a city irrigated while it had room keeps growing past the limit
afterwards. The AI check is kept -- a ditch for a city that cannot use the food is
waste -- but the cause is upstream: cities go on choosing food and growing into
riots, and irrigation hands them more of it.

### The fix, and three things Jeremy asked for on top

- **A city at its content limit stops chasing food** (`AUTO_TILES.spareFoodAtLimit`,
  Jeremy's call). The greedy fill scored food at three times a shield, so a city went
  on taking its richest food tiles however close it was to rioting, and irrigation
  made those richer. At the limit, food beyond what the citizen on the tile eats now
  counts for nothing: irrigated grass (3/1/0) and plain grass score the same, a mined
  hill (1/3/0) beats both, and the city stays fed without growing into a riot.
  Hand-picked tiles are untouched. This changes every game, terraforming or not.
- **Irrigate To** (Shift+W), because irrigation needs water beside it and a field
  has to be walked inland one ditch at a time. Built like Road To, and after its
  lessons: it ends when nothing left on the way could be watered, rather than
  waiting at a city gate, and it follows Road To's straight-leaning route -- on the
  plain march route a chain pointed along a row wandered off it a tile in.
- **Auto work** (Shift+A): the worker finds land to improve by itself each turn,
  with the same job-picking the AI uses, now shared from `src/sim/autowork.ts`.
  Moving the worker by hand ends it; a worker on it is not counted as idle.
- **Tower Building lets workers irrigate away from water** (a `channels` flag,
  Jeremy's pick): mid-game, shared, and already the advance that raises tall stone
  things.

The art arrived: `irrigation` reads well, as a field filling its tile; `mine` came
back on a solid square of dirt (81% of the tile opaque) and hides the hill or
mountain under it. A tighter prompt is in ART_PROMPTS.

The sweep of the game as it would ship -- terraforming on and the tile fix -- against
today's game is recorded below.

### Measured: the game as it would ship

Today's game against terraforming with the tile fix, 108 games an arm, both seed
sets. The "today" arm reproduces the last one exactly.

| arm | set | Horde-Kingdom | cities H/K | population H/K | conquest / dominance / points / Portal / Object |
|---|---|---|---|---|---|
| today | tuned | 34-20 | 6.57 / 6.72 | 49.9 / 43.5 | 14 / 7 / 2 / 21 / 10 |
| today | held-out | 33-21 | 6.63 / 6.11 | 47.1 / 39.5 | 17 / 10 / 5 / 13 / 9 |
| terraform + tiles | tuned | **27-27** | 5.54 / 5.59 | 48.1 / 44.7 | 18 / 3 / 5 / 14 / 14 |
| terraform + tiles | held-out | **30-24** | 6.00 / 5.09 | 47.4 / 40.5 | 20 / 5 / 4 / 13 / 12 |

**Horde 57-51**, against 67-41 today: ten games, both sets moving the same way (-7,
-3). The collapse the first sweep found is mostly gone -- the Horde's population is
back to today's, its cities fall to 5.5-6.0 rather than 4.4 -- and what is left is a
game about as even as this file has recorded: 53% Horde. The two endings come out
level too, the Portal and the Object deciding 27 and 26 games against 34 and 19.
Conquest rises from 31 to 38.

**The tile fix on its own** (2026-09-18, 216 games, terraforming on in both arms,
only `AUTO_TILES.spareFoodAtLimit` moving):

| arm | Horde–Kingdom | Horde cities (tuned/held-out) | Horde pop | disorder |
|---|---|---|---|---|
| tiles off | 53–55 | 5.09 / 5.65 | 45.1 / 44.0 | 60% / 61% |
| tiles on (shipped) | 57–51 | 5.54 / 6.00 | 48.1 / 47.4 | 64% / 63% |

The "tiles on" rows match the earlier terraform + tiles sweep exactly, which is the
determinism check. The fix is worth about four games in 108 to the Horde, who have
more cities and more people with it. It turns a slight Kingdom lead into a slight
Horde one and does not dominate anything; most of the gap from today's 67–41 is
terraforming itself, not the tile rule. It stays on. Nothing further to measure here.

## 113. Difficulty: a choice at the start of the game -- BUILT

Asked for 2026-09-18, after section 112 made the game harder: "the game has become
more challenging, which is good, but it also means I want a difficulty option."

**What exists already.** `GameSettings.difficulty` is typed
`'peaceful' | 'normal' | 'nasty'`, `createGame` defaults it to `'normal'`, and it
is written into every save. **Nothing reads it**, and the new-game screen offers
no choice. So the field and the save format are there; the rules and the menu are
not. Old saves all say `'normal'`, which is what they were played at.

**What Civ2 did, and why most of it fits.** Six levels, and nearly all the
difference fell on the *player*, not the AI: fewer content citizens per city as
you went up, and the AI's production and research costs scaled down. It kept the
AI's play the same and changed the arithmetic around it. That suits this game.
The AI's tuning (`AI_TUNING`, `PERSONALITIES`) is measured by sweep and should not
fork per level; a handful of multipliers applied to one side can be measured the
same way.

**The levers, in order of how much they would do:**

1. **Content limit for the human's cities** (`CALM.base`, read in `contentLimit`):
   +1 at Easy, -1 at Hard. Riots are what made section 112 hard. This is the most
   direct lever and the one Civ2 leaned on.
2. **Build and research cost for the AI sides**: 110% at Easy, 90% at Hard, in
   `productionCost` and the research cost. It never shows the player a changed
   number, since those are the AI's costs.
3. **Raiders** (section 69, when on): fewer and later at Easy, more at Hard.
4. **Starting units**: an extra worker for the human at Easy, or an extra soldier
   for each AI at Hard. Cheap, and felt only early on.

**Decisions for Jeremy before building:**

- **How many levels?** Three fits the existing type. Renaming them is free, since
  nothing reads them. Each side could have its own names, like the terraforming
  jobs. Example: *Snack / Meal / Feast* for the Horde, *Squire / Knight / Paladin*
  for the Kingdom.
- **Which levers**: 1 and 2 only (my recommendation, as the smallest change that
  reads clearly), or all four.
- **Can it change mid-game?** Civ2 allowed it. I would say no, the way raiders
  cannot: it is saved with the game and fixed at the start.

**Measuring it.** The sweep plays AI against AI, so the human-side content lever
never fires there. To measure a level, run it as an arm that applies the human's
multipliers to one seat. Easy and Hard should land near 65% and 35% for that seat.
Normal must not move at all: it is today's game, and the tests should pin that.

**The Orcpedia** gets a line on each level saying what it changes, in numbers,
under the new-game help.

**Jeremy's decisions (2026-09-18):** five levels; fixed once the game starts; the
levers are rioting, raider frequency and the AI's costs. No extra starting units.

**As built** (`src/sim/difficulty.ts`):

| level | your cities riot | AI build and research cost | raiders (when on) |
|---|---|---|---|
| A Picnic | 2 citizens later | 130% | from turn 40, every 25 |
| A Skirmish | 1 later | 115% | from 30, every 20 |
| **A War** (Normal) | as measured | 100% | from 25, every 15 (`BARBARIANS`) |
| A Crusade | 1 sooner | 100% | from 22, every 12 |
| Doom | 1 sooner | 85% | from 20, every 10 |

- The names are shared by both sides, and the whole ladder is a single table.
  Per-faction names can still be added.
- The level is stored as `Player.handicap` at creation: `{content, cost}`, with
  the patience on the human seat and the price on the AI's. It is fixed with the
  game and survives a save.
- At Normal nobody has a handicap and raiders read `BARBARIANS` itself, so
  Normal is the shipped game exactly. `tests/difficulty.test.ts` pins that, plus:
  - every step up is harder on every lever;
  - each lever touches one side only;
  - the level survives a save.
- The two old names the type allowed, `'peaceful'` and `'nasty'`, were never
  written. Anything unrecognised reads as Normal.
- The new-game screen has five cards, Normal preselected. The Orcpedia has a
  Difficulty tab with the table and this game's level marked, and the Wilds
  tab's wave timing follows the level.
- The sweep has `NEW_GAME.difficulty`. Seat 0 is created as the player's and so
  keeps the player's side of the level, which is how a level is measured.

**Measured** (2026-09-18, 108 games a level, raiders off, the Horde in the
player's seat played by the AI):

| level | Horde–Kingdom | player's side wins |
|---|---|---|
| A Picnic | 97–11 | 90% |
| A Skirmish | 74–34 | 69% |
| A War (Normal) | 57–51 | 53% |
| A Crusade | 41–67 | 38% |
| Doom | 19–89 | 18% |

- **The first hard side was too steep.** It had Crusade at 1 sooner and 85%, and
  Doom at 2 sooner and 70%. Those came out 18% and 5%: a 35-point drop for one
  step up, against 16 points for one step down.
- **Split, Crusade's two levers are about equal.** Riots alone gave 38%; the 85%
  price alone gave 33%. They add up.
- **The fix used only measured settings.** Crusade kept only the riots, and its
  old pair became Doom. The ladder now steps 21, 16, 15, 20.
- **Caveat: the AI plays the player's seat here.** A person who manages unrest
  better than the AI will find the riot lever gentler than these numbers say.
- **Raiders were off in all of this.** *Measured with them on, 2026-09-19* (108 games a
  level, A Picnic / Normal / Doom only):

  | level | player's side wins, raiders off | raiders on | cities sacked a game (Horde/Kingdom) |
  |---|---|---|---|
  | A Picnic | 90% | 83% | 0.3 / 0.2 |
  | A War | 53% | 49% | 0.3 / 0.5 |
  | Doom | 18% | 19% | 0.6 / 0.6 |

  The ladder holds its shape with raiders in it. The faster pace at Doom sacks
  about twice as often as A Picnic's slow one, and the raiders hit both sides, so
  the gap between levels barely moves. No change needed.

## 114. Ships, and the Archipelago

Asked for 2026-09-18, after the replay record. Before this, land units could not
cross water, so islands were dead ground.

**Jeremy's decisions:**
- **Scope:** a carrier and a warship for each side.
- **Advances:** existing ones only, no new tech-tree entries.
- **Map:** a new Archipelago world option; the ordinary map is unchanged.
- **Art:** drawn separately for each faction.

**The rules** (`src/sim/ships.ts`):
- **The four ships:**
  - Horde: *A Raft (Mostly)* and *The Big Angry Boat*.
  - Kingdom: *The Committee Barge* and *The Strongly Worded Frigate*.
  - Carriers come with Mapmaking. Warships come with Throwing Buddies (Horde)
    and Join the Army (Kingdom).
- **Where ships go:** water only. They are built in a coastal city, launched onto
  the water beside it, and never enter a city.
- **Passengers:**
  - A carrier holds three. They ride inside it, in `ship.cargo`, off the map, so
    one unit to a tile holds everywhere.
  - Boarding is a step onto your own ship from the shore, and it ends the unit's
    turn.
  - Passengers step ashore onto free land next to the ship, for one move. They
    cannot land straight into a foreign town.
  - If the ship sinks, everyone aboard goes down with it.
- **Fighting:** warships attack the shore without landing. Nothing on land can
  fight a ship.
- **Supply:** ships ignore the supply line.

**The Archipelago** (`ARCHIPELAGO` in worldgen):
- Noise blobs a quarter the continent's size, and 30% land.
- Each side starts on its own island, holding at least 14% of the land. Tested
  over twelve seeds.
- The ordinary world is generated byte for byte as before and saves no `world`
  field.

**The AI at sea** (`src/ai/naval.ts`, lever `NAVAL`):
- **Asking for a boat:** a land unit with somewhere to be across the water asks
  for passage. That is a settler with no site left on its island, or a soldier
  whose target is on another island.
- **Carriers:**
  - They fetch whoever is asking.
  - Settlers sail at once. Invasions wait for a full load, or up to 8 turns, so
    carriers loading together sail together.
  - They land at the beach nearest the target, anywhere on that island's coast.
    The first version looked only three tiles from the target, and every
    invasion of an inland town stalled at sea.
- **Warships** sink what they can beat, escort loaded carriers, and shell the shore.
- **Building ships:** only when someone is waiting, or when the empire is
  *stranded*. Stranded means no enemy town is known and every island it holds
  has been walked end to end. It is asked of the islands because every coast
  touches unexplored sea, so "no frontier left" never comes true.
- **Exploring:** an idle ship heads for the water that reveals the most unknown
  for the distance. "Nearest edge of the unknown" sent carriers circling one
  island for a hundred turns, staring at tiles hidden behind forest.
- **Research:** the AI takes Mapmaking when it needs a boat.

**Measured** (2026-09-18, 108 games an arm):

| arm | Horde–Kingdom | fights a game | endings (cq/dm/pt/po/ob) |
|---|---|---|---|
| continent, no navy | 57–51 | 25 / 27 | 38/8/9/27/26 |
| continent, navy | 56–52 | 25 / 27 | 38/8/9/27/26 |
| archipelago | 52–56 | 3 / 2 | 5/2/8/43/50 |

- **On the continent the navy changes one game in 108.** Everyone can walk to
  everyone, so ships are almost never asked for.
- **The archipelago is close to even, but it is a building race.** Five
  conquests in 108 games, and about three fights a game. The Portal or the
  Object decides 93 of them.
- **What watched games show:**
  - Navies are built and sink each other.
  - Invasions land, and some towns fall, but captures rarely hold.
  - Settlers seldom cross, because each island fits the AI's target number of
    towns.

**Next levers, if the archipelago should be more of a war:**
- Larger invasions: a higher `maxCarriers` and a storming party that waits
  ashore before attacking.
- A settler target that counts other islands' free land, so the AI expands
  across the water.
- Measuring raiders on the archipelago, since they spawn on land.

## 115. Raiders that grow with the empires

Asked for 2026-09-19: "additional raider units, harder ones as the average
faction strength increases."

Waves already grew in *number* with the average advances the two empires know
(`waveSize`), but every raider was a Beastfolk Skirmisher, so a wave that was
news at turn thirty was a chore at turn a hundred and thirty.

**Jeremy's decisions (2026-09-20):** elite and leader tiers; keyed to advances
known rather than the turn; no special rules in this slice; gold for killing the
two big ones.

**As built** (`src/sim/wilds.ts`, lever `RAIDER_TIERS`):

| rung | unit | joins a wave at | stats | pays |
|---|---|---|---|---|
| grunt | Beastfolk Skirmisher | always | 2/1, 8 health, 3 moves | nothing |
| elite | Ogre Clan Brute | 8 advances averaged | 4/3, 12 health, 2 moves | 20 gold |
| leader | Warband Chieftain | 18 advances averaged | 5/3, 14 health, 2 moves | 50 gold |

- **The mix, not a replacement.** About a third of a wave arrives as brutes once
  they are coming at all; the rest stay grunts.
- **One chieftain in the world at a time.** A late game is a parade of waves, and
  a parade of chieftains is a war rather than a raid.
- **Why advances and not turns:** the same reason `waveSize` uses them -- a slow
  game is not punished for being slow and a fast one cannot outrun the wilds.
- **The purse** is what makes hunting one worth the detour. Only the two big ones
  carry anything, so a hundred grunts are still not a living. Paid on either kill
  path: ours attacking them, and theirs dying on our garrison.
- **Where the rules live:** `wilds.ts` rather than `barbarians.ts`, so the
  fighting code can pay a bounty without importing a file that imports movement.
- **Art** was already drawn, from the raider bible: both come with an attack
  strip and a weakened sheet.

**The two specials from the bible, deliberately skipped** (Jeremy asked for them
to be kept on the queue):

- **Chieftain summons: built the same day**, to Jeremy's design. Every three
  turns a chieftain calls up one skirmisher, and three things hold it down:
  - only onto **free land beside it**, so one unit to a tile is the cap and a
    penned-in chieftain calls nobody;
  - never **within sight of a town** -- a *city's* sight, not a unit's, so a
    patrol walking past does not pin it and a town does;
  - so on the turn it wants a body it **retreats** from the nearest town rather
    than attacking it, and the band grows out in the wilds where nobody is
    looking.

  That last part is the balance: growing costs it ground, and a chieftain that
  keeps pressing your walls never grows at all.

  **Measured, and switched off.** Built, tested, documented -- and off in the
  shipped game, because three sweeps in a row put it on the Horde's side of the
  scales:

  | arm | Horde-Kingdom |
  |---|---|
  | grunts only | 56-51 |
  | tiers, no summons | 53-55 |
  | summons every 3, cap 8 | 42-66 |
  | summons every 3, cap 8 (capped mid-run) | 44-64 |
  | summons every 6, cap 5 | 47-61 |

  Each of those is close to what a hundred-odd games can produce by chance;
  three pointing one way is not. **The cause is not the rule.** Extra raiders
  land hardest on whoever keeps the thinner garrisons, and that is the Horde,
  whose army is out -- the same asymmetry section 108 found when it tried
  keeping a soldier in every city. Fix the Horde's garrisons and
  `RAIDER_TIERS.leader.summons` can come on; the code and its tests are kept
  for that day.

  > **That diagnosis was wrong, and section 120 is the correction.** Measured
  > rather than reasoned: the Horde keeps its towns better than the Kingdom
  > does, and sacking is even. What the extra raiders took off the Horde was
  > *soldiers in the field*, because a band walked at the nearest thing and the
  > Horde is the side that marches. The rule changed instead of the garrisons.

  **And a cap, which measurement asked for.** Summons as first built took the
  game off the Horde: 42-66, against 56-51 with grunts alone and 53-55 with the
  tiers and no summons. One chieftain left alone from the mid-game on calls up a
  skirmisher every three turns for the rest of the game, and those bands land on
  whoever keeps the thinner garrisons -- which is the Horde, whose army is out.
  So a chieftain stops calling once the wilds hold `bandCap` raiders (8),
  counted across the wilds rather than per chieftain. A band is pressure; an
  army is a third empire, and section 69 is emphatic that the wilds must not
  become one.
- **Ogre Brute intimidate.** *Units next to it attack at -1 next turn.* Needs a
  new status on *our* units, which is a bigger piece: the status layer exists
  (`unit.statuses`, as frozen and spent use), but nothing there currently
  modifies attack, and the interface would have to say why a unit is swinging
  softly.

**To revisit** (Jeremy, 2026-09-20), in the order they are worth taking:

1. **The chieftain's summons, once the Horde holds its towns.** The rule is
   built, tested and documented; only `RAIDER_TIERS.leader.summons` stands
   between it and the game. The blocker is the Horde AI's garrisons, not the
   summon, so the honest order is: give the Horde a reason to keep a body at
   home, sweep *that* on its own, and then switch summons on and sweep again.
   Expect to retune `summonEvery` and `bandCap` at that point -- the three
   numbers above were measured against today's thin garrisons.
2. **Ogre Brute intimidate.** *Units next to it attack at -1 next turn.* Needs a
   status that modifies attack, which nothing does yet, and a line in the
   interface saying why a unit is swinging softly.
3. **The Sunken Legion**: drowned raiders landing from the sea, which section
   114's ships make possible at last.
4. **The Tomb Wardens**: guardians waking from ruins, which needs ruins.

## 116. Diplomacy: peace, tribute, and going back on it

Asked for 2026-09-20. Two advisors have carried a diplomacy brief since section
88 with nothing to advise on: the Troll Headhunter ("Dey want peace talks. We
bring dem a gift. I know a good... gift") and the Herald ("The orcs demand
tribute. I recall a similar demand from their ancestors, four centuries ago. We
said no then, too"). The voices were written long before the subject existed.

**The difficulty, stated first.** Diplomacy in Civ2 matters because there are six
AIs to play against each other. Here there is one other empire, so a peace is
simply an agreement to stop. That is only a decision because the game now has
endings that do not need a war -- the Portal, the Object, dominance, points -- so
peace is time to build and favours whoever is ahead on works, while war favours
whoever is ahead on army. It stops being a decision the moment breaking a peace
is free.

**Jeremy's decisions (2026-09-20):**

- **What can be agreed:** peace and tribute. A ceasefire either side may offer,
  with gold demanded or offered to get one. No advance trading: in a
  two-player game handing over an advance can hand over the game.
- **What breaking it costs:** unrest at home for a few turns, and the AI
  remembers. Both are visible in play; neither needs a new screen.
- **How talks happen:** a council dialog, open from the top bar at any time, in
  the style the council already uses -- the diplomacy advisor puts the case and
  somebody objects.
- **How long it lasts:** a fixed term, renewable, so that two sides sitting
  still cannot quietly turn every game into a points win at the turn limit.

**Defaults taken without asking** (all levers, all measurable):

- A peace runs **20 turns** and may be renewed while it holds.
- Tribute is gold only, in either direction: pay them to accept, or demand
  payment as the price of accepting.
- Breaking a peace leaves your cities restless for **5 turns**.
- The AI's willingness leans on its personality: the Horde is cheaper to buy and
  quicker to break, the Kingdom slower to agree and slower to renege.

**What to watch when it is measured:** whether peace makes the turn limit the
usual ending. That is the least satisfying ending the game has, and the fixed
term exists to stop it. If points wins climb, shorten the term rather than
making peace harder to get.

**Settled 2026-09-21:**

- **A peace stops the fighting, and only the fighting.** Units may still walk
  through each other's land. Borders are not drawn in this game, and a rule nobody
  can see is a rule nobody can plan around.
- **The AI opens talks itself,** not only answers them: when it is losing, when its
  own ending is nearly finished, or when raiders are hurting it. An AI that never
  asks makes diplomacy a vending machine.

**Still open, to settle while building:** whether raiders change the sums. A wave
landing on both sides is the classic reason to shake hands, and the wilds are in
the game.

**As built** (`src/sim/diplomacy.ts`, `src/ai/diplomacy.ts`, `src/ui/talks.ts`):

- **The rules.** `hostile` is asked everywhere a fight can start: melee,
  ranged shots, a sapper's demolition, a capture, the AI's targets and threat
  counts, and the besieged marker. At peace an attack is *refused*, never taken
  as breaking the peace, so a mis-click cannot start a war.
- **Peace ends a war.** The AI only asks once the two sides have actually fought
  in the last 15 turns (`lastClash`). Without that, the first version had the AIs
  make peace at turn ten and renew it all game; a balance test caught a seed with
  no fighting in it at all.
- **The AI's mind** is one number, `wantPeace`: how the war is going by strength,
  plus its own ending under way, minus the other side's, plus raiders at its
  gates, minus the other side's betrayals, plus a lean by side (the Horde cheaper
  and quicker to renege, the Kingdom slower both ways).
- **The talks** use the council's style and the two scene banners. The advisors
  animate while they speak (section 46): the case for, then the case against, and
  again after every answer. An offer put to you carries your diplomacy advisor's
  read of it -- the same sum the other side uses, from our chair, said in four
  degrees of enthusiasm rather than as a number, so it is advice and occasionally
  wrong.

**Measured** (2026-09-22, 216 games, AI against AI):

| arm | Horde-Kingdom | endings (cq/dm/pt/po/ob) | fights a game |
|---|---|---|---|
| no diplomacy | 55-53 | 41/8/9/27/23 | 24 / 28 |
| diplomacy | 52-56 | 50/5/10/22/21 | 20 / 24 |

- **Balance holds**, within what a hundred-odd games can produce by chance.
- **The feared drift to points wins did not happen**: 9 to 10.
- **Conquest went up**, 41 to 50, with fewer fights but more captures. Peace lets
  an army build, and a broken peace ends in a decisive war rather than a long
  scrappy one -- which is the shape a peace should give a game.
- **It is used**: across twelve watched games, seven had a peace -- eight made,
  thirteen renewals, five broken, three left to lapse -- with the first between
  turns 72 and 189.

**Queued for later -- visible borders** (Jeremy, 2026-09-21). Each side's land drawn
on the map, most likely the tiles its cities work or could work, as the replay
already tints them. That is what would make a "stay out of our land" term possible:
until borders can be seen, a peace can only be about fighting.

## 117. Visible borders

Asked for 2026-09-21, while section 116 was being settled: a peace could only
be about fighting, because there was no way to see whose land was whose, and
"a rule nobody can see is a rule nobody can plan around".

**Jeremy's decisions (2026-09-22):** a side's land is what its cities could
work; it is drawn as a coloured edge; and it does nothing mechanically yet.

**As built** (`src/sim/borders.ts`, `drawBorders` in the renderer):

- **The claim is the fat cross** -- the twenty-one tiles a city can put a
  citizen on, the shape `assignWorkers` already uses. The border therefore
  means something the rules already know: past this line you are standing on
  ground they farm.
- **Overlaps go to the nearer town, ties to the older one,** so a border never
  flickers between owners from one turn to the next.
- **Drawn as edges,** in the owner's colour, along the sides of tiles the
  viewer has explored -- never as a wash over the terrain art, and never
  through fog, which would map an empire nobody has found. Coast counts as an
  edge: their land stops at the water and the line says so.
- **Worked out when the towns change,** not per frame, keyed by who holds what,
  where, and when it was founded. Founding order was missing from that key in
  the first version and a test caught it: two boards alike but for which town
  was older shared one answer.
- **V** hides and shows them; the Orcpedia says so.

**Still nothing is forbidden by it.** That was the decision, and it leaves the
door open: a "keep out of our land" term in the talks is now a thing that could
be asked for, since both sides can see the line.

## 118. The archipelago, revisited: settled, but still not a war

Section 114 left the islands as a building race -- five conquests in 108 games,
settlers that never crossed -- and listed the levers. This is what happened when
they were pulled (2026-09-23).

### What was wrong, and how it was found

**Settlers never asked for a boat.** Traced through a played-out game: every
carrier in it was full of soldiers. The reason was ordering, not intent --
once an empire has the towns it wants, `actSettler` hands its settlers to
roads, posts and terraforming in branches that run *before* any thought of
crossing, so the crossing was unreachable. It is now the first thing a settler
considers.

**"No room at home" was never true.** The first crossing rule waited for the
home island to fill. Measured at turn 120: the home island still had **454
legal sites at a median score of 110**, while the islands nobody had settled
ran to **152**. An island is not full; it is simply the only place anybody
looked. So the test is comparative -- ground a fifth better across the water
earns a voyage (`NAVAL.crossFor`), one settler at a time.

**Nobody knew the world.** Ships were built only when somebody was already
waiting for one, so an empire that had never crossed did not know there was
anywhere to cross to. It now keeps one hull looking while any sea is dark --
*but only once everything it can walk to has been walked*, so a continent never
buys a raft it does not need. Without that guard it fired everywhere, and a
test caught it: `game.test.ts` asserted no unit stands in the sea, which a
ship legitimately does. That test now exempts ships, and a new one says a ship
is never on dry land.

### Measured (2026-09-23, 108 games an arm)

| world | arm | Horde-Kingdom | cities H/K | population | captures a game | conquests |
|---|---|---|---|---|---|---|
| continent | before | 55-53 | 5.3/5.6 | 43/42 | 6.4 | 43 |
| continent | after | 55-53 | 5.5/5.9 | 46/44 | 6.1 | 42 |
| archipelago | before | 53-55 | 5.5/6.4 | 55/61 | 2.3 | 3 |
| archipelago | after | 47-61 | 6.6/7.5 | 68/75 | 1.2 | 2 |

- **The continent is untouched**, which is what the guard was for.
- **Expansion works.** Island empires hold about a town more each, a quarter
  more people, and half again as much road.
- **The war did not arrive.** Two conquests in 108 games. The Portal or the
  Object still decides about 95% of island games.

### The beachhead is off, and measured off

Soldiers newly ashore waiting for the rest before going at a town sounded
right and did the opposite: **captures halved**, 1.2 a game against 2.6, with
two conquests either way. Troops wait for a second boatload that mostly never
comes. `NAVAL.beachhead` is 1 -- off -- with the rule kept behind it.

### What an actual war would need

Not more tuning. The pieces are: warships that bombard a town's garrison the
turn before a landing; carriers that pick weakly-held towns rather than the
nearest; and several carriers arriving together rather than in sequence. That
is multi-turn coordination, which is where this AI is weakest, and it should be
taken as its own piece of work rather than as more levers on this one.

**Until then the archipelago is a building race with raiding at the edges** --
a different game from the continent, which is a fair thing for a second world
type to be, and it is now a *populated* one.

## 119. The one with something to say says it when asked

Section 77 put marks on the portraits -- a speech bubble for "ask this one and
somebody will argue back", a thought bubble for "they mind about this, but the
room agrees". Reported from play (2026-09-23): the bubble was the only thing
that changed, and **the panel still printed all six opinions before anybody was
asked**, so the contested advisor's line was already read by the time the mark
was noticed. Asking then repeated what was on the screen.

### The line is theirs until you ask for it

A card with a speech bubble now shows, in place of its line:

> *Wants a word.* Ask them -- somebody will disagree.

Click, and the line goes up **as they start to say it**, and each objection
appears as its owner cuts in, rather than the argument arriving as a finished
block of text with a face moving somewhere above it. Asking again puts it all
away and the invitation comes back. `takeTurns` gained an optional `before` for
this: a turn may bring its own words on screen as it begins, which is the whole
difference between a room talking and a transcript.

The five who are only agreeing are unchanged -- their lines are still printed,
because there is nothing to draw out of them and hiding those behind a click
would be six clicks for six pieces of flavour.

### And it looks like the one thing worth doing

The contested card gets the warm ground, a gold edge and a little light around
it; the rest stay the flat brown they were. The bobbing bubble said the same
thing in twenty-six pixels, which is not enough to catch an eye scanning six
faces at once.

The council's own note now explains both marks, so the rule ships with the
screen that uses it rather than living only here.

### One thing fixed in passing

Five advisor lines began with a spelled number straight out of `spell`, which
is lower case: "Orcs. one of them, in the open, unpunished." They are wrapped in
`sentence` now. Visible in the Knight-Marshal's war line, which is exactly the
one this section makes you click for.

## 120. What a raiding band is out here for

Asked for as **"the Horde's garrisons"** -- section 115 switched the chieftain's
summons off and named the cause: *"extra raiders land hardest on whoever keeps
the thinner garrisons, and that is the Horde, whose army is out."* That was
reasoning, not measurement, and it was wrong.

### The probe that said so

`tools/garrison.run.test.ts` (`npm run garrison`), which plays whole games with
raiders on and watches where each side's army stands. It counts towns with
nobody on the tile, soldiers at home against soldiers afield, and -- because
there is no "a unit died" event to read -- works out who killed what by watching
the board: a unit that was there last half-turn and is not there now, with a
raider beside where it stood, was killed by raiders.

Seventy-two games, two seed sets, summons off and on:

| | Horde | Kingdom |
|---|---|---|
| towns standing open | **25%** | **45%** |
| sacks a game | 0.39-0.44 | 0.39-0.50 |
| soldiers lost to raiders a game | **10.7-11.7** | **3.6-6.2** |
| settlers lost to raiders a game | 0.2-0.5 | 0.1-0.2 |

**The Horde keeps its towns better than the Kingdom does**, and sacking is not
where the damage is: four tenths of a game each, about evenly. What the wilds
actually take off the Horde is *soldiers in the field* -- three times as many.

### Why the old rule had a side to it

Raiders walked at **the nearest thing that was not theirs**, and `nearestPrey`
counted units and cities alike. The Horde's army is the one out walking, so a
rule that hunts whatever is nearest is a tax on marching -- and every raider
added to the game charged it again. That is why three separate sweeps put the
chieftain's summons on the Horde's side of the scales, and no amount of tuning
`summonEvery` was ever going to fix it.

### What they want now (Jeremy, 2026-09-23)

> Raiders go for towns and terrain improvements, several times over a unit, but
> they will attack a unit if the raider is alone and cannot easily escape, or
> there are a lot of them (even much weaker).

Built as `PREY` in `src/sim/barbarians.ts`:

- **A town** is worth walking `town` (4) times as far as a body in a field.
- **A road, a ditch, a mine or a post** is worth `works` (3) times as far, within
  `worksRange` (8) of where the band is standing. Scored as distance over
  weight, so a ditch three steps off still beats a town across the map.
- **Bodies count only to a mob**: `mob` (3) raiders or more within `together`
  (3) tiles of each other, and then they will have a go at anything, however
  badly it ends.
- **One of them, cornered**, fights: alone, somebody adjacent, and every tile it
  could step to leaves it just as close. Backing away from a fight it cannot
  leave would be worse than swinging.
- Somebody **in the way** is still hit, because the step into them is an attack.
  That is unchanged, and it is most of the fighting raiders ever do.

Two things fell out of building it, both caught by tests:

- **Never the tile underfoot.** Nothing is nearer than where you are standing,
  so a ditch there scored zero and beat a town one step away -- a band tearing
  up a road beside an open gate. Underfoot is the pillage rule's business.
- **A long road is not a trail of targets.** With every neighbouring road tile
  scoring as prey, a band walked the length of the road for ever, each tile
  promising the next. So the pillage rule now turns on *what* is adjacent: a
  town or a body is dealt with first, more road is not.

### Measured

108 games an arm, two seed sets, **all three with raiders in them** -- a rule
about what a band walks at cannot be measured in a quiet game.

| arm | Horde-Kingdom | cities H/K | population | sacked H/K | roads joined |
|---|---|---|---|---|---|
| the wilds as they were | **47-61** | 5.05/6.45 | 47.4/49.8 | 0.7/0.6 | 69%/70% |
| after somebody's work | **52-55** | 5.54/6.19 | 48.2/49.1 | 1.1/0.9 | 67%/65% |
| ...and the summons on | **55-52** | 5.27/6.24 | 45.7/48.9 | 1.1/0.9 | 66%/69% |

- **The wilds stop taxing whoever marches.** Fourteen games in the Kingdom's
  favour becomes three, and the city gap closes from 1.40 to 0.65. Both seed
  sets move the same way (23-31 to 25-29, and 24-30 to 27-26), which is what
  makes a five-game shift worth believing at this sample size.
- **Sacking roughly doubles**, 0.7 to 1.1 a game, and that is the rule doing
  what it says: bands walk at towns now. It lands about evenly on the two
  sides, which is the whole difference from the old rule.
- **Roads survive.** The share of towns joined to their capital is within a few
  points across all three arms, so bands tearing up roads has not quietly
  undone section 106's trade routes.

### And the summons come on

Section 115 parked `RAIDER_TIERS.leader.summons` with a plan: fix the cause,
sweep that alone, then switch summoning on and sweep again. The third arm is
that second sweep, and it says **55-52** -- a game the Horde is very slightly
ahead in, against 42-66 and 47-61 when the same rule was measured against the
old wilds. Whatever those three sweeps were seeing, it was not the summons.

`summonEvery` (6) and `bandCap` (5) are unchanged. They were tuned against the
old rule and could be looked at again, but nothing in this arm asks for it.

### What is still true from section 115

A band is pressure, not a third empire. One chieftain in the world, five
raiders in the wilds, and they still cannot take a city -- section 69's line
holds, and none of this touches how a game is won.

## 121. The Ogre Clan Brute shouts at people

The second of the two specials section 115 skipped, and the one it said was
blocked: *"Units next to it attack at -1 next turn. Needs a new status on our
units, which is a bigger piece: the status layer exists, but nothing there
currently modifies attack."*

### The status layer grows a number

`cowed` joins burning, frozen, confused and spent, and is the first condition in
the game that touches a **fighting number** rather than movement, health or
healing. `COWED` lives in `status.ts` beside `BURN_DAMAGE` and `FREEZE_SLOW`,
because that file's whole job is to have the magnitudes in one readable place:

- **`attack: 1`**, taken off the base before every multiplier, so ten orcs that
  have been bellowed at swing like ten orcs each a point worse rather than the
  stack losing one point between them.
- **`floor: 1`**, and this is section 120's lesson applied before it could bite
  again: a flat minus one switches off the cheapest units in the game -- a
  Goblin attacks at one -- and a rule from the wilds that falls hardest on
  whoever fields cheap units is a rule that falls on the Horde. Anything already
  swinging at the floor is **not marked at all**, so no panel says "swings
  softly" over a number that has not moved.

### Asked at the top of the turn, not when the ogre moves

First built as a thing the brute did when it finished moving, which was wrong
twice over: a brute walks on most turns, so it caught almost nobody, and whether
you were cowed depended on the order the wilds happened to move in. The rule
reads *units next to it attack at -1 next turn*, so the question is now asked at
the **start of each side's turn**, of whoever is standing beside a brute right
then -- after conditions tick down, so the mark laid is the one that turn's
fighting uses. Asking it again every turn is also what ends it.

That makes the cost clean: **standing next to an ogre when the horn goes costs
you the first blow.** Killing the brute afterwards does not undo it. Walking
away does.

### The rest of it

- **The brute swings no harder.** It is already the hardest thing in a wave, and
  an ability that improved its own attacks as well would be two rules in one
  name.
- **The AI's `attackOdds` knows about it**, or it would throw cowed units at
  things on odds it no longer has -- which is precisely the mistake the rule
  exists to create for a *player*.
- **The panel shows the number it will actually swing with**, in red, plus the
  standing status line. A panel reading 3 while the fight uses 2 is a panel
  telling you something untrue.
- **Art:** one more hollow overlay, `cowed` and `cowed-fading`, prompted in
  ART_PROMPTS.md. Until it lands the rule still works and still says so in the
  panel; the overlay loader remembers a miss and draws nothing.

### Measured

108 games an arm, two seed sets, raiders on and carrying section 120's wilds --
an ability only a raider has cannot be measured in a quiet game.

| arm | Horde-Kingdom | cities H/K | population | fights | captures |
|---|---|---|---|---|---|
| a quiet ogre | 55-52 | 5.27/6.24 | 45.7/48.9 | 22.5 | 5.1 |
| it shouts | 52-56 | 5.24/6.33 | 46.0/50.4 | 21.5 | 4.8 |

**Three games, and not established.** Both sets lean the same way -- 27-26 to
26-28 and 28-26 to 26-28 -- which is the first of the two things that make a
shift this size worth believing, but the second is missing: nothing else moved.
Cities are flat to two decimal places on the Horde's side, population is up a
point and a half for the Kingdom, and fights and captures are each down about
half a one. That is a game with a new tactical wrinkle in it, not a game whose
balance moved.

**The direction is the one to expect, and worth naming.** A penalty on
*attacking* costs the side that attacks, and that is the Horde by design -- the
same family of asymmetry section 120 spent itself on. It is much smaller here,
because the mark is one point, floored, and only lands on somebody who chose to
stand next to an ogre. If a later raider change leans the same way again, these
three games are part of the pattern to re-measure rather than a result to
inherit.

Shipping on. `INTIMIDATE.enabled` switches it off, and `COWED.floor` is the
knob that blunts it without removing it.

### What is left of the raider bible

Two of the four specials are now in: the chieftain's summons (section 115, on
since 120) and this. The **Sunken Legion** -- drowned raiders landing from the
sea, which section 114's ships make possible -- and the **Tomb Wardens** --
guardians waking from ruins, which needs ruins -- are still queued.

## 122. The Sunken Legion

The third of the raider bible's four specials, and the first time the wilds
have had **two factions** in them. Asked for 2026-09-24.

### Jeremy's decisions

1. **They wade in from the shallows** -- a new movement capability rather than a
   spawn rule dressed as one.
2. **The same waves, chosen by place.** One wave clock: a due wave rolls for the
   sea where there is one, and a Legion wave lands *instead of* a Wildland wave.
3. **All three specials**, with one constraint of his own on the captain: he may
   sink a ship *"only if it's within 2 vision spots, not any"*.

### Wading, which nothing else does

The game had two answers about water -- a ship keeps to it, everything else
keeps off it -- and now has three. A wader may stand in **shallow water or on
dry land, and never in the deep**. That is `canStandOn` in `movement.ts`, one
function the pathfinder, the step rule and the raiders' own brain all ask, and
`TerrainDef.deepWater` is the one new fact the terrain had to carry.

What it buys is the whole point of the faction: they rise a few tiles offshore
and walk in, so you can see them coming, meet them at the water's edge, and hit
them while they are still in it. A unit on the beach may swing at a drowned
thing standing in the surf, and it may swing back -- the old rule that *nobody
wades out to fight a ship* now asks whether the thing in the water is a ship.

One bug that fell out of it, found in play rather than by a test: a Drowned
Sailor facing a channel of deep water stood still for ever, because the raiders'
`stepToward` picked the tile nearest its target without asking whether it could
stand there. It now skips ground it cannot use -- unless somebody is standing on
it, because that is an attack rather than a step.

### The three of them, to the bible's shape

| rung | unit | in this game | the bible |
|---|---|---|---|
| grunt | Drowned Sailor | 2/2, 10 health, 1 move | 1/2 |
| elite | Bilge Wraith | 3/2, 11 health, walls do not count | 3/2, ignores walls |
| leader | Drowned Captain | 4/5, 14 health, worse dead | 4/5 |

Built once at 2/3, 4/3 and 5/5, which was wrong and was caught by playing it:
an Orc attacking a Drowned Sailor came out at **even odds**, and the bible's
rule for a grunt is that it *loses to one garrisoned unit most of the time*. At
defence two it is three in five to the Orc, and the sailor is still the tougher
grunt in the game -- the Skirmisher defends at one. The Legion is the slow,
hard-to-shift faction whose teeth are its specials, not its numbers.

- **The Bilge Wraith walks through walls.** Not `siegeBonus`, which would also
  make it hit cities harder: this takes the *defender's* buildings out of the
  sum and leaves the ground, the fortifying and the veterancy alone.
- **The Drowned Captain is worse dead than alive.** Two of his crew stand up
  where he fell -- in the shallows as readily as on the sand -- and a ship
  within two tiles goes down with him. Jeremy's constraint, and the right one: a
  captain drowning a transport across the map would be a die roll dressed as a
  rule. Bring the fleet to the fight and it is part of the fight.

### The sea was a thumb on the scales, and the number says how much

First measured as built, at four waves in ten coming by sea, against no Legion
at all. 108 games an arm:

| arm | Horde-Kingdom | cities H/K | population H/K | sacked H/K |
|---|---|---|---|---|
| wilds only | **48-60** | 5.10/6.35 | 42.7/48.2 | 1.45/1.10 |
| sea at 0.4 | **56-52** | 5.51/6.03 | 49.7/46.0 | 1.20/1.30 |
| sea at 0.2 | **48-60** | 5.10/6.38 | 44.0/48.2 | 1.45/1.15 |

Eight games to the Horde at 0.4, both seed sets agreeing and the supporting
columns moving with it, which by section 121's rule makes it real rather than
noise.

**And the cause is in the sackings column, not in the units.** Because a Legion
wave lands *instead of* a Wildland one, the share decides how much of the wilds'
pressure moves from inland to the coast -- and the two empires do not own the
same amount of coastline. The Horde was raided less than before (1.45 down to
1.20) and the Kingdom more (1.10 up to 1.30). Nothing about the drowned
themselves was doing it; it was where the waves stopped going.

**At a fifth, every column is back where the control had it**, and a coastal map
still sees three or four Legion waves in a game. So `LEGION.share` is 0.2, and
it is documented as a *balance* lever: moving it moves the game, and not through
the door anybody would expect.

### Art, and one pipeline fix

All three were drawn in the same drop as the Wildland Raiders and had been
sitting unused since -- sprites in `art_src/barbarians/`, weakened sheets in
`art_src/unit states/`. They needed three lines in the pipeline's name map.

The wave they arrive in was new, and prompted: `surf`, a four-frame breaker
played on each tile they surface on, and **only where somebody of ours could see
it happen** -- an effect drawn over fog would say where the raiders are.

The drop arrived with magenta margins above and below the strip, and the
pipeline read 1408x768 as *two* frames, because it took the frame count from the
file's proportions. It now keys the background first and measures what is
actually drawn: 1329x315, which is four. Per-frame trimming is still refused,
for the reason the old comment gives -- it would re-centre an expanding fireball
on itself every frame.

### What is left of the bible

One: the **Tomb Wardens**, guardians waking from ruins, which still needs ruins.

## 123. Ruins, and the things standing in them

The last of the raider bible's four specials needed something the game did not
have: *"Tomb Wardens -- guardians waking from ruins, which needs ruins."* So
this is the ruins, and the wardens come with them.

### Jeremy's decisions (2026-09-25)

1. **Always guarded.** You wake it, you fight it, and then it is yours. Not a
   Civ2 hut with a chance of teeth, and not loot-now-chased-later.
2. **Placed when the map is made**, well clear of both starts -- part of the
   world rather than something that happens during a game.
3. **Present with raiders off**, because a ruin is a feature of the map and not
   of the wilds.
4. **All four prizes**: gold, an advance, somebody who walks out with you, and a
   promotion for whoever cracked it.

### The bargain, and the three rules that protect it

A ruin is a fight you have decided to start. Everything else follows:

- **Walking in wakes it and costs the rest of that unit's turn.** Strolling in
  and out again would make the guardians a formality.
- **The prize goes to whoever holds it** at the top of a turn with nothing of
  the ruin's left standing within `leash` of it. Holding is what earns it.
- **Guardians never leave the doorway.** A warden stays within two tiles of its
  ruin for ever. Walk away and a ruin stops mattering until you come back --
  which is what makes leaving one for later a real option rather than a
  punishment. A guardian that chased would turn every ruin into a roaming band
  the player never chose to fight.

And one rule that pushes the other way, so that committing beats dithering: a
ruin left awake for `keeperAfter` (3) turns gets a **Vault Keeper**, which is
the worst thing in the wilds. Half-finishing a ruin is the one way to make it
harder than it was.

### The wardens

| rung | unit | here | bible |
|---|---|---|---|
| grunt | Bone Sentinel | 2/4, 10 health | 2/4 |
| elite | Animated Guardian | 4/4, 12 health, hurts whoever hits it | 4/4, reflects 1 |
| leader | Vault Keeper | 5/6, 14 health | 5/6 |

All three defend far better than they attack, which is the point: the cost
falls on the side that started it, and being attacked *by* one is survivable.
The Animated Guardian's `reflects` is the first rule in the game that hurts a
unit for winning -- taken after the fight, in hand-to-hand only, because an
arrow does not touch it.

### Two things this dragged out of the engine

**A wilds slot that arrives mid-game.** Ruins exist in quiet games, so something
has to own what stands up in them -- and a great deal of this project is
written knowing that a quiet game has exactly two players. Creating the slot at
map generation broke seven tests and would have broken more than that. So the
wilds are **conjured the first time anybody disturbs a ruin**, and a game where
nobody ever does keeps its two players to the end.

**The half-turn budget, again.** `halfTurnsFor` counts seats at turn one, which
is why every probe suddenly reported games ending around turn 220 with no
winner: a third seat appeared part-way through and the budget did not know. It
was the exact trap its own comment warns about, written when raiders first
added a seat. It now budgets for the seat whether or not it has been taken.

That also moved the fixture seed. Seed 50 used to run to the deadline and now
ends at turn 194 by conquest. Over five seeds ruins leave the average game
length alone -- 231 turns against 232 -- so this is ruins changing *which* game
a seed is, not shortening games. `LATE_SEED` is 19, which still goes the
distance.

### Art

The three guardians were drawn in the original raider drop and needed only the
name map. What was new is the ruins themselves, and they are **six pictures**,
one per land terrain, because a drowned temple in the swamp is not the same
object as a wind-scoured one in the desert -- plus one shared `awake` overlay,
which is the bible's own suggestion (*"show the ruin itself growing more
ominous as it wakes"*) and cheaper than six more pictures. Prompted in
ART_PROMPTS.md. Until they land the map draws a broken doorway, which is the
one shape that reads as a ruin at sixteen pixels.

### Measured

Five passes, 108 games an arm, on the quiet baseline -- raiders off, as every
balance number in this project is -- because a ruin is a feature of the map.

| pass | arm | Horde-Kingdom | what it said |
|---|---|---|---|
| 1 | as built | **40-68** | against 55-53 with no ruins: fifteen games gone |
| 2 | softer wardens | 48-60 | recovers half |
| 2 | pickier AI | 41-67 | nothing at all |
| 3 | guardians hold | 47-61 | +7, and the better rule anyway |
| 4 | settler prize fixed | 48-60 | my bug, and three passes spent finding it |
| 5 | a soldier's business | **50-58** | tuned level at 27-27; held-out 23-31 |

**Pass 2 is the one worth keeping.** Softening the guardians recovered half the
gap and making the AI pickier did *nothing* -- and the fights column explained
why, by sitting at 27.5 a game in every ruins arm whatever was moved. The AI's
choices could not matter because the AI was never choosing: **the guardians
were lunging at whatever walked past**. That is how the design principle got
written down -- *the cost falls on whoever chose the fight* -- and everything
after it follows.

**Pass 4 was a bug, and it looked exactly like a balance problem.** The prize
that hands you somebody read `orc ? 'goblin' : 'peasant'`, which looks even and
is not: a Peasant is the Kingdom's **settler**. One side was being given a free
city and the other a free skirmisher, seven tenths of a game each. Every arm in
passes 1 to 3 showed the Kingdom gaining about a city and eight population
whatever else was changed, which in hindsight was the bug signing its name --
constancy across arms is the shape of something none of the arms touched.

**Pass 5 came from the probe rather than from more guessing.**
`tools/ruinprobe.run.test.ts` counts who opens ruins and what they find, and it
said the Horde opens *more* of them -- 3.8 a game against 3.2 -- and takes more
of every prize, while finishing with **fewer cities than it has on a map with
no ruins at all** (6.00 down to 5.22, held-out). Settlers were walking over
doorways, waking what slept there, and dying in them; a dead Peon is a town
that never happened, which costs more than anything in the ruin is worth.

So **a ruin is a soldier's business**: a worker neither wakes one nor is touched
by what stands in it. Both halves of one rule, and both follow from the
principle above -- a Peon crossing a tile has chosen nothing. It also turned up
a plain bug in the movement hook, which spent the unit's whole turn even when
nothing had woken.

### Where it lands

Five games short of the control, with the tuned set dead level (27-27 in both
arms) and only the held-out set leaning. By section 121's rule that is **not
established**: both sets have to move the same way before a shift this size is
worth believing, and one of them did not move at all.

The levers, if a later measurement disagrees: `RUINS.perLand` (a hundred tiles
of land per ruin) halves the whole feature in one number, `wardenDefence`
softens what stands in them, and `enabled` takes the map back to what it was.

### Confirmed at double the sample, and it is real

The five-game gap above was called *not established* on the strength of one
seed set staying level. Re-run at **216 games an arm** it is neither five games
nor noise:

| arm | Horde-Kingdom | cities H/K | population H/K | conquests |
|---|---|---|---|---|
| empty map | **117-99** | 5.80/5.50 | 47.0/42.5 | 80 |
| ruins | **97-119** | 5.55/6.64 | 49.1/53.1 | 58 |

Twenty games, both sets moving the same way (58-50 to 50-58, and 59-49 to
47-61), with cities, population and conquests moving with them. **Ruins as they
stand lean Kingdom**, and the earlier "tuned set is level" was the sample being
too small to say so -- which is section 121's rule earning its keep in the
direction nobody enjoys.

**The hypothesis to test first, next time.** The Kingdom gains 1.1 cities and
ten people a game; the Horde gains neither. `PERSONALITIES.orc.targetCities` is
5 and the Kingdom's is 6, and an AI at its target stops founding -- so the free
worker in a ruin becomes a *town* for the Kingdom and a *road crew* for the
Horde. That is the settler-prize bug wearing a second coat: the prize is
symmetric, and what the two sides can do with it is not. Cheapest arms to try:
the prize as a soldier for both sides, and `RUINS.perLand` doubled.

**Not merged.** The branch is `feat/ruins`, the work is sound and the rules are
the right ones; the number is not, and shipping a twenty-game lean because the
feature was interesting would be the thing this file exists to prevent.
## 124. Notes off a played-out game

Jeremy played a full game (2026-09-28), used diplomacy, and won on the Demonic
Portal. Eleven notes came back. Five had a right answer and are done; the rest
are design and are queued below with what they will cost.

### Done

- **Skip no longer spends the turn.** It set `moves = 0`, so a unit skipped by
  accident could not be picked up again until tomorrow. Dropping out of the
  cycle is `order`'s doing -- `idleUnits` asks for `order === 'none'` -- so the
  movement never needed taking.
- **"Out of supply" was telling a lie.** It said *too far from any city of
  yours*, and the rule is the capital, an outpost, or a town held long enough to
  count (`supplyChain`). The rule is right and worth keeping -- it is what
  outposts are *for* -- so the message now says what it means. Two Death Knights
  standing in the gate of an ordinary town, out of supply, were the report.
- **One piece of the capital a turn.** A good turn can cross two milestones at
  once and the council offered two and three pieces in a breath. `Player.prideTurn`
  holds the ceremony to one a day; nothing is lost, since the milestone is
  counted against what has been taken.
- **Fortify until healed** (H). Digging in was already the fastest way to mend;
  what was missing was being told when it was done. `unit.mending` keeps it out
  of the idle cycle and `wakeTheMended` puts it back the morning it is whole.
- **The raider sighting was investigated and is not broken.** A test says the
  camera does turn for a first sighting, and that a raider which leaves view is
  forgotten and announced again when it returns. Two things can still leave the
  screen still: the raider was already on screen, which is deliberate, or
  something of yours died in the same batch and outranked it, which is also
  deliberate. The real complaint is the next item.

### Queued, with what each is

1. ~~Critical news should interrupt.~~ **Done, below.**
2. ~~A visible Portal countdown.~~ **Done, below.**
3. ~~The magic advisor should ask for the Portal, and advisors should have an
   opinion on diplomacy.~~ **Done, below.**
4. ~~The two diplomacy advisors, talking to each other.~~ **Done, below.**
5. ~~Auto-placate and auto-study per city.~~ **Done, below.**
6. ~~A finished palace and a finished tree should mean something.~~ **Done, below.**

### The news that stops the turn, and the clock that says how long

Two of the six, built together because they are the same complaint: *"the log is
extremely easy to ignore"*.

**A short list is the whole design.** A dialog that opens every turn is the log
again with an extra click, so exactly three things interrupt:

- an **ending opened, or a work towards one finished**, by either side -- the
  clock everybody is now playing against, which is why `pieceFinished` and the
  opening now carry an `ending` cue;
- a **town of yours lost**;
- **raiders at the gate** -- not sighted somewhere, but standing next to one of
  your towns, which is the moment a garrison is worth more than whatever that
  city was building. Read off the board rather than the log, because nothing
  logs *"they are still there"*, and remembered per town so one band earns one
  warning.

All three ring `alarm`, a new sound id borrowing `city-lost.mp3` until a horn is
recorded for it (asked for in ART_PROMPTS).

**The countdown is a chip in the top bar**, shown to both sides, because the
opening is told to everybody -- it is the one secret the game deliberately does
not keep -- and the side that did not build it needs the number more. It burns:
a two-second pulse on two box-shadows, and a faster, redder one when the clock
belongs to somebody else. No art; it is CSS.

One bug found on the way: `follyNewsSeen` was never reset when a game was
swapped in, so a new game carried the old game's index and quietly dropped its
first notices. All three news counters reset in `adopt` now.

### The mage asks, and the diplomat has a view

Both lines existed in some form and neither was ever heard, for two different
reasons -- which is worth writing down, because "add a line" was the wrong fix
in both cases.

**The Portal line was last on purpose.** The road to an ending can be true for
fifty turns, and section 110 put that concern at the bottom of the mage's list
so he would not say the same thing all game. The trouble is that the *interesting*
part of it -- "we could build it **now**" -- is brief, and it was being buried
under whichever riot happened to be running. So it is split: `researchable` stays
at the bottom where it belongs, and `buildable` or `building` is a separate
concern near the top. The mage asks once it is a decision rather than a daydream.

**The diplomacy lines were all about a treaty that already existed** -- lapsing,
broken, distrusted -- so an advisor had opinions about keeping a peace and none
at all about making one. The Talks button sat there for a whole game with nobody
mentioning it. Both diplomats now have a view at war: **talk** when the score
says we are being beaten, **do not** when nothing is burning and nobody is at the
gate, which is the worst possible moment to sue for peace.

Deliberately *not* keyed on an ending counting down, though that is the sharpest
reason of all to open talks. Four advisors a side own the endings and the
council is better for the curation -- six voices on one clock is the panel
section 46 exists to avoid. The mages tell you about the clock; the diplomat
tells you about the score. One test changed to say so, rather than being worked
around: it asserted they *say nothing of peace at war*, which was the bug.

### Somebody else in the room

The talks screen had your envoy making the case and your war advisor objecting,
which is a council meeting rather than a negotiation: the other side was a line
of narration and, eventually, a yes or a no.

**Their envoy now answers**, below a dashed rule that is the table, in their own
colours, portrait flipped so the two of them face each other, and captioned with
whose envoy he is. What he says comes off `wantPeace` -- **the same number their
AI decides with** -- so he is not bluffing: a Herald who says the realm is
listening is a realm that will take the offer, and one who says the committee
has made plans is a wasted turn.

The exchange runs **yours, theirs, then your war advisor**, and the order is the
joke: the objection lands after the other side has spoken, which is how it goes
at every table anybody has ever sat at.

### A city that minds itself, and two laps of honour

**Auto study** joins Ask me / Auto same unit / Auto coin as a fourth standing
order: a game whose endings are advances wanted the other answer to "nothing to
build" on the same shelf as banking the shields.

**Auto calm is a separate switch rather than a fifth order**, and that is the
design rather than an accident: the standing orders are about *what to build
next*, and this is about *while it riots*. A city can perfectly well be on Auto
study and still want to placate itself when the shouting starts. It remembers
what it put down (`calmFrom`) and picks it up again when the city is quiet,
which is the half that made doing it by hand tedious -- four actions to take the
only sensible decision available. Human cities only: the AI has its own answer
and changing it would change every balance number in the project.

**A finished palace** pays one content citizen everywhere, and **a finished
tree** pays another plus a tenth on every attack. Both are deliberately small.
They land at the point in a game where the player is usually winning already, so
they are laps of honour rather than levers -- enough to feel, too small to
decide anything, which is the argument section 67 used for the palace itself.

And a lesson about test fixtures. The end-of-tree bonus changed which games run
long, and `LATE_SEED` -- one hard-coded seed the late fixtures are taken from --
broke for the second time in two branches. The comment above it had already
grown into a history of every balance change that shortened games. So it now
**goes and looks**: a fixed list of candidate seeds, played in order, first one
that reaches every turn the scenarios want. Deterministic, self-healing, and it
prints the seed it settled on so a position can still be reproduced by hand.

### How it was actually found, and what it cost

Twelve passes. The first eleven varied what was *in* a ruin and what *stood
over* it, and every one of them came back with the same fourteen-game lean:
settler prize, soldier prize, guard as price tag, AI ignoring ruins entirely.
Four arms, four hours of compute, one answer repeated.

**The probe found it in five minutes.** `npm run ruinprobe` counts who wakes
ruins and who dies beside them, and it said: the Horde loses **eight to ten
units a game to guardians against the Kingdom's one**. That is not a balance
question, it is a mechanism, and it turned out to be three mechanisms wearing
the same coat -- all of them *fights nobody chose*, which is the principle this
whole feature was built on:

| leak | what it did | the rule now |
|---|---|---|
| guardians strike | charged whoever stumbled into a doorway, and the Horde marches | they never swing first |
| guardians never die | thirteen unkillable statues blocking roads; fighting across the whole game halved and games ran twenty turns longer | a ruin nobody bothers lies back down, prize intact |
| the errand never asked | the odds gate only covered *opened* ruins, so every soldier within ten tiles of a sleeping one walked in and woke it | nobody starts a fight they would not win, asked of what *would* stand up |

Guardians are also no longer targets or threats for the AI. A thing that cannot
leave its doorway and will not swing first is furniture, and an army marching at
furniture is an army that is somewhere else.

### Measured, 216 games an arm

| arm | Horde-Kingdom | conquests | cities H/K | population H/K |
|---|---|---|---|---|
| empty map | **118-98** | 79 | 5.74/5.59 | 46.8/43.5 |
| ruins | **128-88** | 45 | 6.04/5.72 | 54.5/46.4 |

The Kingdom lean is gone. What is left is four points the *other* way, both sets
agreeing: ruins make a war less decisive -- conquests nearly halve -- and the
Horde does better on the paths that are left. That is a real effect and a small
one, in the band this project has shipped features in before.

**And a warning sharper than section 121's.** At 108 games an arm this same
comparison read 53-55, a five-game *Kingdom* lean. At 216 it reads 128-88, a
ten-game *Horde* lean. The two runs disagree about the **sign**. A hundred and
eight games an arm could not tell which side a feature favoured, which is worth
remembering the next time a number at that sample size looks conclusive.

### A correction about the art

Section 123 said the three guardians "were already drawn and needed only the
name map". Drawn, yes. **Wired, no** -- `WILDS` never got the three lines, so
every Bone Sentinel, Animated Guardian and Vault Keeper in all twelve sweeps was
a placeholder silhouette. Nothing reported it, because a wild sheet with no unit
asking for it is *held quietly* rather than complained about: the very rule that
keeps eleven undrawn creatures out of the warning list also hid three drawn ones.
Cosmetic only -- the sim never asks what a unit looks like -- but the claim was
wrong when it was made.

Fixed with the drop of weakened sheets (2026-09-29), and one pipeline change
with it: where the same sheet exists in two folders, **the newest copy wins**. A
re-roll dropped beside the sprites used to lose silently to the original filed
with everybody else's, and the run would report the sheet as up to date rather
than take the new one.


## 125. The Hivekin, slice 0: what the artillery never said

The third faction is being built in slices (`HIVEKIN_PLAN.md` carries the design,
the twenty decisions behind it and the order of work). This is slice zero, which
is not about the Hivekin at all -- it is a documentation bug they would otherwise
have inherited, fixed first so it is not tangled up in a new faction.

Reported by Jeremy (2026-10-01): *the Orcpedia for current siege doesn't include
how they run out/replenish.*

### What was actually missing

Not just the magazine. `abilityNotes` printed the city multiplier, the two-tile
strike, the thrown axe, healing, breath, detonation, execution, regeneration and
crowding -- and never once the word *ammunition*. But the rule that reads as a
bug is the other one, in `targetsFor`:

- A **labour** loader is fed only by a neighbour with `firstStrikes > 0`. For the
  Kingdom that is the Archer and nothing else, so a Ballista parked behind a line
  of footmen cannot be reloaded by any of them.
- A **sacrifice** loader is fed only by an `expendable` neighbour -- a Goblin or
  an Orc -- and eats them, a group loading one missile for each creature in it.

Neither predicate was reachable from anywhere in the game. What a player got
instead was `Out of missiles. Reload it, or take it back to a city.`, which names
an action that silently does nothing with the wrong neighbour standing by.

### Both ends of the rule, not one

The first pass wrote it on the artillery, which is half an answer: the player
deciding *what to escort a ballista with* is reading the escort, and the Archer's
card was completely empty. So `feedsWhat` does the reverse lookup off the same two
predicates, and the loader's own card says so -- including telling a Goblin, in as
many words, that it is ammunition. It sits directly above that creature's existing
blurb, *"Fast, cheap, and entirely expendable -- a fact the goblins are aware
of."*, which is where the joke was waiting all along.

Faction-scoped, which falls out correctly rather than needing a special case: the
Axethrower has `firstStrikes` and could feed a labour loader, but the Horde has
not got one, so its card stays quiet.

### Read off the data, as the rest of the card is

Every number and every name comes from the tables -- `def.ammo`, `def.reloadsBy`,
and the two predicates -- so a retune carries onto the card by itself. A test
asserts that anything the pedia offers as a loader satisfies one of the two
predicates, so if `sim/abilities.ts` moves and the pedia does not, the suite says
so. 15 tests; the suite is 969.

One of those tests failed honestly on the way in. It asserted that nothing
without a magazine mentions missiles, which the **Orc** now does -- because it is
one. The assertion was wrong, not the note.

### Slice A: a third side exists

The seat, and nothing with a new mechanic in it. Sink, Burrow, the Queen's
succession and the terrain resources are all slice B, deliberately: if the
numbers move, they moved for a reason that is in this list.

**What the compiler found.** Widening `FactionId` produced thirty-three errors
across seven files -- `FACTIONS`, `PALACE_CHASSIS`, the palace modules' tiers,
perk names, two tables in `suggestions.ts`, `VOICES` in the talks screen, and
two in `tools/`. All of them wanted content rather than thought. `contenders()`
was already a list, and dominance, elimination, points-at-deadline, scoring and
the AI's target selection all iterated it correctly, which is why a third
contender was ever affordable.

**What it could not find** was every place that said "the other side" in prose.
`otherFaction` was a coin flip and could only ever have been; it is
`rivalFactions` now. The rest are below, and two of them were real bugs.

### The three bugs only a third side could have found

**Every seed emerged on turn 117.** `state.rngState` begins as `seed ^
0x1d872b41`, so two small seeds differ only in the low byte. One xorshift round
later `float()` reads the top bits, which have not been mixed yet, so **the
first draw of a fresh game is very nearly seed-independent**. Anything taking a
single early roll from the shared stream gets the same answer whatever the seed.
The arrival turn is hashed off the seed instead -- better anyway, since taking
nothing from the stream means an arm with the Hivekin switched off is the game
from before this section rather than a differently-shuffled one, in the manner
of section 59.

The underlying weakness is left alone on purpose. Warming the generator would
change every seed's worldgen and invalidate the fixtures and every historical
sweep number in this file, which is not a thing to do inside another section.

**They were eliminated the turn after arriving, every seed.** The capitulation
grace was a calendar turn -- hold no city past turn 15 and you are finished --
which was the same thing as "fifteen turns to get started" only while everybody
started on turn one. Counted from `joinedAt` now, which is the rule that was
always meant.

**A new Hive would have opened by building a Footman.** `foundCity` set its
default production with `faction === 'orc' ? 'goblin' : 'footman'`. That is
section 123's settler-prize bug exactly -- the one that cost twenty games and
three sweeps to find, because a side quietly building the wrong thing looks like
nothing at all. Read off `FACTIONS[...].starterUnit` now, with a test that a new
Hive opens on something it can actually grow.

All three were found by one instrumented probe (`tools/hiveprobe.run.test.ts`,
six seeds, forty seconds) rather than by a sweep. Section 123's lesson applied
before the fact rather than after: **when something is not working, go and count
something.**

### Peace was a single global flag

`atPeace` asked only whether both sides were contenders and whether a peace was
running. That was a fair simplification with exactly two empires and a bug the
moment there were three: a Horde-Kingdom treaty would have quietly made the
Hivekin peaceful toward both, and `hostile` would have agreed that nobody could
attack them. `empires()` now requires both sides to be a faction that talks, and
"fought, not talked to" is what makes that the correct fix rather than merely
the cheap one. If a later faction does negotiate, that is the line that has to
become a peace per pair.

### Dominance, with more than one rival

Three quarters of the map was measured when it meant "three times as much as the
only other side". With two rivals it would mean three times as much as both
together, which is not a backstop -- it is an ending that never fires, and a
game that cannot end on dominance decides on points, which section 23 exists to
avoid. The share is held against the rest of the field instead: 0.75 at two
seats, 0.60 at three, 0.50 at four, and **exactly 0.75 at two**, so every
measured number in that file still describes the game it was measured on.

### What the Hivekin are

Fourteen castes, every one with `counts: [1]`. The absence is the point: the
Horde's identity is a counting ladder and the Kingdom's is a committee that
approves one, and the Hivekin field numbers by growing Fodder cheaply. Two
weaknesses are deliberate -- no scout of any kind, which is why the Fodder is M1
where the Goblin is M2, and no caster or flier at all, which is the premise the
Warden-caste exists to preserve.

Three follies rather than four, an asymmetry Jeremy chose and they have not
noticed. Two of the effects wanted fields that did not exist: `cityShields`,
read after the worked tiles rather than as one of them, which is the whole of
the rule that the Undercity keeps producing through a pillaging; and
`unitDiscount`, units only and that city only. The third, `casteAttack`, is
restricted to two named creatures the way the Long Vigil's `mountedDefense`
already was.

Their ending is section 110's three-building shape at the Horde's pricing, down
a road costing 860 beakers against the Horde's 430 and the Kingdom's 965.
**That mixture is nobody's measured setting** and is the first dial to turn.

They are not offered in the faction picker. `startsOnMap` is a field rather than
an inference from `talks`, because a later faction could perfectly well emerge
*and* negotiate: playing as a side that emerges would need an opening of its
own, and leaving the measured opening alone was the entire point of emergence.

### Six advisors, in the one register that is hardest to keep

Nothing is remarkable and everything was always going to happen. A test asserts
no exclamation, no rhetorical question and no word like "disaster" -- if a line
would sound right in the Blademaster's mouth it is wrong in theirs. The Voice
keeps the diplomacy seat and uses it to say there will be no talking, which is
funnier than a table and is also why `VOICES` is `Partial`: a missing key is
what makes `talks()` load-bearing rather than decorative.

### Four fixtures that assumed two seats

The late-game saves budgeted half-turns for three seats and stopped short of
turn 299 with four -- the third time that exact trap has been walked into, so
the budget is per seat now and generous. The dominance test counted two
half-turns to a day. The expansion tally was an array of length two. And three
`every(p => p.alive)` checks became "both of the original empires", since a side
that emerges at turn ninety is a contender rather than a guarantee.

### Slice B: what makes them them

Sink, Burrow, the Queen's succession, and the three resources. Measured against
slice A rather than against the two-sided game, so a shift here is attributable
to this slice and not to the seat existing.

### Nothing in this game had ever been hidden

This is the part that needed a concept rather than a rule. Fog of war is a fact
about **tiles** -- `player.visible` is a bitmap, and "a unit on a lit tile is a
unit you can see" was true everywhere in the game until now. The Sunken Legion
wades, the Ogre Clan Brute shouts, the Tomb Wardens stand still: not one of them
is invisible, and the question "can this player see that unit" had simply never
been asked.

`seenBy` asks it, and is deliberately the only place the answer lives. Four
readers go through it -- the renderer, the AI's target search, `visibleEnemies`,
and the pathfinder's occupant map. A rule about who can see what that is
implemented four times is four different rules within a month.

The pathfinder was the interesting one, because its own comment had already made
the argument from the other direction:

> Route by what this player actually knows, not by the true state of the board.
> An enemy standing unseen in the fog used to block the route, so a move order
> across unexplored ground silently failed and the unit just stood there -- and
> **the failure itself leaked the enemy's position**.

A sunk Burrower is that same leak with the fog taken away.

### And the correction that came with it

The first version routed *and resolved* moves on what the mover could see. That
let an army walk into a defended city and capture it without a fight, because
the defender happened to be standing on an unlit tile -- caught by
`militia.test.ts`, which exists for exactly that.

The distinction is worth writing down: **routing is planned on what a player
knows and resolved on what is true.** Walking into somebody is how you find out
they were there. The one thing genuinely not in the way is a sunk Burrower, and
that is a fact about the Burrower rather than about who is looking -- it is
under the ground, nobody is standing on anybody, and treading on it finds it out
instead of stopping anyone.

Being found out pushes it to free ground and costs it the turn. With nowhere to
be pushed it stays down there, which is the price of hiding under a road
somebody was about to use.

### The Queen

The one unit that cannot move and the one unit a city depends on. Her seat makes
nothing at all while she is not in it -- production there is a thing she is
doing, not a thing the city is doing -- and losing her starts a five-turn clock
rather than ending anything. A single lucky raid deciding a faction outright is
not a thing this game does anywhere else.

Order matters in the tick: a Princess standing in the seat is grown **before**
the countdown is checked, so walking one in on the last turn works. The other
way round would be a turn too late and would feel like a cheat.

Spare Princesses convert to something the Hive keeps, and **the choice is made
at conversion, not at build time**. That is the whole argument for the caste:
insurance you pick the use of after you know whether you needed it. Nobody grows
one and the seat is given up, its units feral in the band that already exists --
the bible's own answer, and it invents no third kind of owner.

### Three tiles, and the thing they taught

The resources ship as **ordinary specials**, per Jeremy: the flavour is the
Hive's and the machinery is everybody's. That turned out to be the interesting
part of the slice.

Adding them broke three tests -- a one-city empire with no beakers, an AI
fielding fewer kinds of unit, a fixture whose towns stopped being fed. Taking
them back out fixed all three, which is section 93's dilution warning landing
exactly as it was written: *adding to an unmeasured baseline is how a sweep
becomes unreadable.*

But the cause was not the extra specials. It was their **profile**. Broodmoss
went in at food 3 / shields 2 on grass, where the two specials it diluted are
food-leaning; a shields-heavy grass special pulls the AI's build order about,
and over six seeds it cost a kind of unit a game. Priced against what they
displace -- Broodmoss food-leaning like the grass it grows on, Chitin Vein
within a point of Shiny Rocks, Marrow Salt within a point of the Deep Hole --
and all three tests pass with the specials still in.

They also have their own switch (`SPECIALS.hiveTiles`), which takes them out of
the **roll** rather than merely making them inert. Section 93 drew that
distinction and it is the only one that measures anything: a tile left in the
roll still dilutes whatever it sits beside. A map change folded in with three
new mechanics is a measurement nobody can read, and that is the mistake section
123 made twelve times before giving up and counting something.

### What is still a placeholder

- **Five turns** for the succession. The bible's number, and nothing has
  measured what it is worth.
- **The two Burrower branches are not exclusive.** The bible calls Deep and
  Ambush "two mutually exclusive specializations" and then writes them as two
  advances off the same prerequisite, which is not a thing the tech tree can
  express -- both are researchable. Shipped as written in the tree; the
  exclusivity is an open question for Jeremy.
- **The brood choice has no dialog yet.** The rule is complete and the AI
  answers it; a human owner gets `pending` and `chooseBrood` is waiting for a
  prompt to call it.

### Measured, and the sweep was the wrong instrument

Two arms either side of Sink, Burrow and the succession came back with
**identical numbers**. That is not a null result, it is an instrument reading
zero, and it was worth more than the sweep would have been.

A probe (`npm run hiveprobe`, six seeds, forty seconds) said why: **zero
Burrowers ever built, zero turns underground, zero turns without a Queen.** The
AI never sinks and never burrows, because nothing taught it to. But it had also
never built a Burrower, which is a different and much larger problem.

It had built nothing at all. One caste advance -- the free one. A roster of
Grubs and the Queen. Studying Pyromancy.

### The Hive had no plan of its own

`PERSONALITIES[player.faction] ?? PERSONALITIES.orc`. With no entry of their own
the Hivekin inherited **the Horde's research plan**, every line of which is
either an orc advance they cannot research or a shared one they can. So they
worked straight down the shared spine -- mapmaking, bridges, tree-hugging,
walls, happiness, insanity -- and never grew a caste in their lives.

**That is why they won none of 216 games in slice A's measurement.** No column
could have said so: `wins: 0` looks identical whether a faction is badly
balanced or has no army at all. A win rate is an outcome, and outcomes do not
explain themselves. Section 123's lesson was written down and then not applied:
the right move after slice A's zero was a probe, not a theory about emerging
late.

With a plan of their own -- leading with the castes, because a side whose whole
identity is which shape it can grow next has nothing until it can grow one --
the same six games give three to seven caste advances and Fodder, Soldier,
Spitter, Elite, Burrower and Tide-caste on the board.

### And they still do not win

216 games, `no plan` against `own plan`, maps paired:

                      orc  hum  hive
  no plan   tuned      34   20     0
  no plan   held-out   26   28     0
  own plan  tuned      36   18     0
  own plan  held-out   26   28     0

**Zero wins out of 108, again.** Checked against the seed rows rather than the
summary: the winner is 0 or 1 in every one of 216 games. They now build an army
and still never convert it.

The fix is balance-neutral, which is the other thing worth knowing: Horde
against Kingdom moves +3.7 points on the tuned seeds and not at all on held-out.

So the roster was never the problem. **The deficit is time.** They arrive around
turn 90 to 120 with one Grub against two empires that have had ninety turns of
growth, and reach one to five Hives where the empires reach six or seven. That
is a ninety-turn head start and no amount of research order closes it. The
levers are the arrival window, what they arrive with, or accepting that they are
pressure rather than a contender -- which contradicts the answer on file, so it
is Jeremy's call and not mine.

### The three tiles are the only thing that moved the balance

Isolated across the two runs, since Sink and the Queen are provably inert and
the only other difference is `SPECIALS.hiveTiles`:

  tuned     tiles off 26-28  ->  tiles on 34-20   Horde +14.8 points
  held-out  tiles off 22-32  ->  tiles on 26-28   Horde  +7.4 points

Both seed sets, same direction, and larger than anything else in this section.

**It is not paired and it cannot be.** Taking specials out of the roll changes
worldgen, so the two arms play different maps by construction -- the harness
said so, on 54 of 54 seeds, which is how the first attempt at this comparison
was caught before being believed. A specials change is measured with more games,
never with paired ones.

Worth doing before the tiles are called settled. The three were priced against
what they displace precisely so they would not do this, and they may still be
doing it.

### Still true, and still a placeholder

- **Sink and Burrow are player-facing only.** The AI has no idea they exist.
  They cannot be swept until it does, and teaching it is its own piece of work.
- Five turns for the succession, unmeasured.
- The two Burrower branches are not mutually exclusive, which the bible says
  they should be and the tech tree cannot express.
- The brood choice has no dialog; the AI answers it and a human owner gets
  `pending`.

### The second Grub bought no win, and said where to look next

216 games, maps paired:

                      orc  hum  hive
  one grub  tuned      30   22     2
  one grub  held-out   29   25     0
  two grubs tuned      36   18     0
  two grubs held-out   33   21     0

**Zero wins out of 108.** The two on the one-Grub tuned row are two games in a
hundred and eight and the other three rows are zero; that is noise around zero,
not a result.

It did do something, and it is worth knowing before anybody tunes the two
empires again: **Horde against Kingdom moved about nine points, on both seed
sets, towards the Horde** -- 30-22 to 36-18 tuned, 29-25 to 33-21 held-out, with
the Kingdom's city count falling in both (6.72 to 6.39, 5.98 to 5.67) and the
Horde's population rising. Both sets, same direction, a supporting column
moving: by this project's own rule that is believable. A healthier Hive costs
the Kingdom more than it costs the Horde, presumably because the Kingdom is the
builder and the one that targets six cities.

Not corrected. Compensating the two empires against a third one that cannot
fight is baking a correction for a bug into the balance.

### Three fixes had each bought ground and none had bought a win

Which is itself a signal, and the right reading of it was *stop fixing the
arrival*. Everything so far -- a research plan of their own, siting the arrival
by what the ground yields, a second founder -- is about how they start. A side
that holds a fifth of the world and never converts it is not failing at setup.

So: count the war.

### What the probe found, and what it found about the probe

`npm run hiveprobe` now watches whole games off the sweep's own tuned bases and
attributes every fight. The first run said the Hive attacks **zero times in
twelve games** while fielding eight Soldier-caste and four Spitter-caste.

That was my counter, not the game. It read the log by index, and `log()` keeps
only the last four hundred entries -- so once the window saturates, the length
and a saved index both sit still while entries scroll past underneath, and the
reader counts nothing from that point on. The Hive arrives around turn 105,
long after saturation. **`playGame`'s own comment warns about exactly this** --
"read off the tail, a seed with thirty-seven fights reports none" -- and I wrote
it again anyway, two hundred lines from where it is written down. Anchored by
identity rather than index, the same twelve games say:

  side   attacks  won  defences held  caps  lost  cities  pop  units
  orc      101.5  48.9      5.8  5.8   3.8   2.8     5.5 52.5   31.6
  human     95.8  57.8     20.1 20.1   4.1   3.5     7.3 50.2   30.9
  hive       7.9   6.4     52.5 52.5   0.2   1.8     2.8 17.7   16.3

They do not attack. They hold. **Fifty-two defences a game and eight attacks**,
against the empires' hundred, and 0.2 cities taken. They are a punching bag
that happens to be good at being punched.

### The bar was set just above everything they are ever offered

A trace inside `actSoldier` (`AI_TRACE`, off by default, read only by the
probe) counts which branch each side's units leave through. Theirs:

  something next to it they could swing at   29% of their turns
  best odds when there was                   0.44
  their bar                                  0.50

I set `caution: 0.5` when writing their personality -- twice the Horde's, on
the reasoning that glass units should not be thrown away. The reasoning was
right and the number was one tick too high: it sits above the average fight
they are offered, so they decline eleven in twelve.

Probed at three bars, twelve games each:

  bar   attacks  won  caps  lost  cities  pop  units  alive  share
  0.50      7.9  6.4   0.2   1.8     2.8 17.7   16.3  10/12    18%
  0.35     13.9  9.8   0.6   1.6     3.5 19.1   19.3  11/12    22%
  0.25     18.2 11.8   0.3   1.2     3.0 17.8   16.3  10/12    19%

**0.35 is the peak of every column at once.** The Horde's own 0.25 attacks more
often and ends with less of everything, which is what throwing glass units away
looks like in a table -- so the instinct behind 0.5 was sound and it only
needed to come down one notch, not all the way. Set to 0.35; sweeping it now.

### And the thing the trace found that is not about the Hivekin at all

The same table, per soldier-turn, across 77,000 of them:

  branch                       orc   human    hive
  11 walks to a bare city      30%     33%     48%
  13 marches on somebody       15%     12%      9%
  06 swings                     3%      2%      1%
  10 keeps the gold            11%     10%      0%
  12 goes to a ruin             1%     14%      5%
  11 *holds* a bare city        0%      0%      0%

Half of every Hivekin soldier-turn, and a third of each empire's, is spent
walking to one of its own undefended cities. **And nobody ever arrives in the
sense of staying.** The fortify branch for standing in a bare city has never
fired once, for any side, in 77,000 turns -- it cannot. `bare` is defined as a
city with none of our units on it, so a unit standing on one makes it not bare
and the condition is unreachable by construction.

What happens instead is a treadmill: a unit walks to the empty city, arrives,
and next turn is sent to the next empty one -- or, if there is no other, marches
off to the war -- leaving the first empty again. **A city is only ever held by
somebody passing through it.** That is also the answer to something section
125's expansion probe found and could not explain: every one of the twenty-two
Hives they lost had a garrison of nobody.

I have not fixed it, and would not inside this section. The obvious repair is
"stay put", and the measured warning against exactly that is already written at
`guardTheGold` twenty lines above: garrisoning every city flipped 36 of 108
games to the Kingdom, because the side that wins by attacking had its army
standing at home. Something narrower might be right -- stay while this is the
only bare city, stay for a few turns, stay if the city is worth more than the
front -- and all of it is its own measurement on the whole game rather than a
line changed in a section about a third faction. **Jeremy's call.** The comment
at the site now says all of this, so the next person to read it does not have to
find it twice.

### Still true, and still a placeholder

- **Sink and Burrow are player-facing only.** The AI has no idea they exist.
- Five turns for the succession, unmeasured.
- The two Burrower branches are not mutually exclusive, which the bible says
  they should be and the tech tree cannot express.
- The brood choice has no dialog; the AI answers it and a human owner gets
  `pending`.
- The three tiles still owe their own unpaired, more-games measurement.
- **The Kingdom is nine points down against the Horde** with the Hive in the
  game, and nothing has been done about it on purpose.

### The fight bar moved the mechanism and not the outcome

216 games, maps paired:

                      orc  hum  hive   caps
  bar 0.50  tuned      36   18     0    5.2
  bar 0.50  held-out   33   21     0    6.0
  bar 0.35  tuned      36   18     0    6.1
  bar 0.35  held-out   28   26     0    6.2

It worked as a bar: captures up on both seed sets and both empires' populations
down on both, which is a side that now fights doing damage. Empire balance
unmoved -- tuned identical, held-out five toward the Kingdom, which is inside
chance on one set. And the Hive wins **0 of 108 for the fourth time**.

Four fixes, four zeros. That pattern was the finding: everything so far was
about how they *arrive*, and a side holding a fifth of the world with 44
defences a game held is not losing the war.

### They were never entered in the race that decides these games

Look at how games end -- `cq/dm/pt/po/ob` = 2 conquest, 7 dominance, 7 points,
**25 portal, 13 object**. Thirty-eight of fifty-four are decided by somebody
finishing an ending. Dominance needs a 50% share and they hold 22%; points need
turn 300 and the average game ends on 246. The ending is the only door they
have.

  side    beakers/turn  advances  got the advance  works standing  finished
  orc             19.1      29.3            10/12             1.8       6/12
  human           32.4      26.8             7/12             1.3       4/12
  hive             9.9      11.8             2/12             0.0       0/12

**Zero works built, in any game, ever.** Ten of the twelve games were won by an
empire finishing its ending.

### The price was never the gate. The road was, and it is arithmetic

Roads to each side's own ending, summed over prerequisites:

  orc     430 over  7 advances, at 19.1 beakers/turn  =  23 turns of research
  human   965 over 12 advances, at 32.4 beakers/turn  =  30 turns
  hive    860 over 11 advances, at  9.9 beakers/turn  =  87 turns

The Kingdom's road is the most expensive in the game and it still finishes,
because it earns three times what the Hive does. The Hive is asked for twice the
Horde's road on half its income, and exists for about 140 turns -- so the road
alone is most of its life before a single caste or work.

Probed, six arms, twelve games each:

  hive ending                        advance  works  finished  wins  advances  units
  as shipped (road 860, 22nd of 25)     2/12    0.0      0/12  0/12      11.8   19.3
  road 710: insanity dropped            2/12    0.0      0/12  0/12      11.8   19.3
  road 610, and asked for 13th          3/12    0.3      0/12  0/12      11.8   19.2
  that, and works at 60%                3/12    0.3      0/12  0/12      11.8   19.0
  road 165: off caste-soldier, 5th      7/12    0.8      2/12  2/12      12.8   14.6
  that, and works at 60%                7/12    1.3      4/12  4/12      12.0   15.3

Two things to read off it.

**The works' price is not a lever at all** while the road is long -- cheapening
the end of a road they never walk changes nothing, and the first probe of this
turned the wrong dial entirely (the final advance's own 200, of an 860 road).

**Repricing the road is not a lever either, within reason.** The telling column
is `advances`: **11.8 in every arm.** Repricing does not buy them research, it
only changes what they spend it on, and an eleven-advance road is their whole
game. 860 to 710 to 610 are the same answer wearing different numbers.

### What does work, and what it costs

The road has to fit inside four or five of their twelve advances. Off
`caste-soldier` at 100 it is **165 beakers over four advances**, all of which
they research anyway -- and that is the first thing in this section to produce a
win: 2 of 12 on the road alone, 4 of 12 with the works at 60% as well. **Every
win is an ending win**, 2 of 2 and 4 of 4, which is the causal chain closing.

The cost is visible and sensible: units fall from 19.3 to about 15, because
shields that were castes are now works. Cities and population barely move.

Twelve games on tuned bases only, so 4/12 is a direction and not a number. It
wants 216 and both sets.

**Not applied.** It moves the ending off `caste-princess` and `insanity`, and
the bible put it there deliberately; it also makes their victory advance
available around turn 130 rather than never, which is a different game and
arguably the right one for a side that comes up late and has to race. That is
Jeremy's call about what the third faction is, not a balance lever.

The alternative with a bigger ceiling is **throughput**: 9.9 beakers a turn
against 19.1 and 32.4, traceable all the way to 3.5 Hives of 5.5 citizens
arriving on turn 105. The fiction is sitting there -- one mind, many bodies --
and beakers off total Hives or total population rather than per-city trade would
move the number that every other lever bounces off. It is a new mechanic and
its own slice.

### Still true, and still a placeholder

- **Sink and Burrow are player-facing only.** The AI has no idea they exist.
- **The garrison treadmill**, which is not a Hivekin problem: half of every
  Hivekin soldier-turn and a third of each empire's goes on walking to one of
  its own undefended cities, and the branch that would make a unit stay has
  never fired in 77,000 turns because it cannot.
- Five turns for the succession, unmeasured.
- The two Burrower branches are not mutually exclusive.
- The brood choice has no dialog.
- The three tiles still owe their own unpaired, more-games measurement.
- **The Kingdom is nine points down against the Horde** with the Hive in the
  game, deliberately uncorrected while the Hive is still changing.

### The short road, measured: 0 of 108 to 27 of 108

216 games, maps paired:

  arm         set        orc  hum  hive   cq/dm/pt/po/ob
  long road   tuned       36   18     0   2/7/7/25/13
  long road   held-out    28   26     0   6/7/9/13/19
  short road  tuned       24   14    16   2/5/3/18/10
  short road  held-out    26   17    11   6/4/9/12/12

**Zero to twenty-five per cent**, on both seed sets, with the ending race
visibly thinning to make room: portals 25 to 18 and objects 13 to 10 on tuned.
An equal third would be 36 of 108 and they are at 27, which for a side that
arrives on turn a hundred against empires six cities deep is about right.

**Every one of those 27 wins is their own ending.** Not inferred -- the five
printed victory-route numbers sum to 38 of 54 on the short-road tuned row, and
the sixteen missing games are exactly the Hive's. The report had no `hive`
column, for the whole of section 125, so the third side's wins could only ever
have shown up as a hole in the arithmetic. Fixed; it reads `cq/dm/pt/po/ob/hv`
now.

The causal chain from section 125 is now closed end to end:

  no research plan  -> no castes      -> no army        (fixed, still 0 wins)
  sited by emptiness -> cities that cannot feed         (fixed, still 0 wins)
  one founder        -> too little ground               (fixed, still 0 wins)
  a bar of 0.50      -> declined every fight            (fixed, still 0 wins)
  an 11-advance road -> never entered the only race     (fixed, 27 wins)

Four of those five were real faults and none of them could have produced a win,
because none was on the path to one. That is the lesson of the section, and it is
the same one as [[a-zero-explains-nothing]] at a larger scale: an outcome needs
the whole chain to the outcome, not the nearest plausible defect.

### What this leaves on the table

**The Kingdom looks down, and that is as strong as it can honestly be put.**
This said "clearly down, 62/38" off one sweep. Three measurements of what is
essentially the shipped game disagree by more than the effect:

  short road arm    orc 50  hum 31   62%
  ladder arm        orc 52  hum 39   57%
  no-ladder arm     orc 44  hum 36   55%

55 to 62 across three runs is the spread of the instrument at 108 games an arm,
and the game before the Hivekin ran at 51 to 57. So the third seat *may* have
tilted it and nothing here shows that it did. **It wants its own paired run with
the seat on and off** -- which is measurable, because the Hivekin arrive after
worldgen and switching them off does not change the map. Until then, no
correction to `targetCities` or the Kingdom's prices: tuning against a number
this soft is how a real imbalance gets hidden behind a compensating one.

Worth noting what is *not* disturbed: the Hive takes its wins out of both
empires and inconsistently between seed sets -- tuned costs the Horde twelve
games and the Kingdom four, held-out costs the Horde two and the Kingdom nine --
so the third seat is not systematically eating one side.

### Still true, and still a placeholder

- **The counting ladder is committed and unmeasured.** Five castes stack now,
  two advances at 120 beakers. Expect it in their attack rate rather than their
  win rate: three Soldier-caste on a tile is 9/6/12 for sixty shields, and a
  side that declines fights on odds should be bringing more of itself to them.
- **Sink and Burrow are player-facing only.** The AI has no idea they exist.
- **The garrison treadmill**, its own measured section after 125 closes, per
  Jeremy on 2026-10-04.
- Five turns for the succession, unmeasured.
- The two Burrower branches are not mutually exclusive.
- The brood choice has no dialog.
- The three tiles still owe their own unpaired, more-games measurement.

### The ladder, and an afternoon spent measuring the wrong game

Swept at 216: the counting ladder took the Hivekin from 28 wins in 108 to 17,
both seed sets moving the same way. Probed at 144 games to find out why, and the
probe said it was neutral. They disagreed, so one of them was wrong about the
game rather than about the ladder.

**It was the probe, and it had been wrong all section.** `control()` lived inside
`sweep.run.test.ts`, so the sweeps played the shipped game and the probes played
whatever the modules happened to default to. Comparing all 53 levers, one
differed: `RUINS.aiOdds` ships at **0.4** and every sweep since section 123 has
measured it at **0.25**. Every probe this section -- arrival packages, the fight
bar, the roads, both ladder probes -- ran a game where all three sides were
markedly more cautious about attacking a ruin.

`control()` now lives in `tools/control.ts` and both import it. The check that
it worked: the two instruments' **no ladder** arms agree where they did not
before, 25.9% against 27.8%.

### And the effect was never established in the first place

Run the arithmetic on the sweep that started this: 28 of 108 against 17 of 108
is **1.85 sigma**. Each seed set alone is about 1.3. Both sets agreeing is a
good filter against map luck and it is *not* a substitute for an effect being
big enough to see, which is what it was treated as. Section 123's rule in this
file says believe a shift when both sets agree and a supporting column moves;
it should also say, and when it clears two sigma.

On the corrected game, 72 games an arm:

  arm        advance on turn  advances  beakers  works  finished  wins
  no ladder      156 (53/72)       9.6      7.4   1.24        24    20
  ladder         156 (53/72)       9.6      5.5   1.11        23    19

**No research cost**, and not by luck: `all-is-the-hive` is fourth in their plan
and the ladder fifth and tenth, so everything up to the ending advance is
identical by construction. Wins 20 against 19 is nothing. So the ladder is about
neutral and stays.

### The Worker rung, removed for a reason that turned out not to be the measured one

`makeVariant` multiplies attack, defence and **cost** by the count, leaves
`move` alone, and terraforming never reads the count: a group's *actions* do not
scale. Two Workers at fifteen each dig two tiles and stand in two places; Two
Workers as one unit costs thirty and digs one.

I removed it and claimed it explained the 7.4 to 5.5 beakers gap. **It did not.**
The re-run came back identical in all eleven columns, which for a deterministic
simulation can only mean the AI had never built one. Kept out anyway, on the
argument rather than the measurement: the Hivekin are to be playable, and a
player's unit card would show doubled attack and defence while saying nothing
about digging. A test pins the rule rather than the list -- a caste may only
group if it has an attack to multiply.

### Open

- **Beakers 7.4 to 5.5 with the ladder on, unexplained.** It is the one column
  that moved, it is the Hive's binding constraint, and the Worker was not it.
  Worth a probe with cities, population and trade routes in the table.
- Whether the sweep's -11 reproduces at all, now that both instruments agree on
  the game. The honest position is that the ladder's cost is unmeasured rather
  than small.

### The digging, measured properly — and a null worth having

    arm           set        orc  hum  hive
    no digging    tuned       25   19    10
    no digging    held-out    22   17    15
    digging       tuned       23   18    13
    digging       held-out    23   16    15

25 of 108 against 28, one seed set moving three games and the other none. Half a
sigma. **No effect on the win rate.**

What makes this a null worth having rather than slice B's is that the mechanism
was counted before the outcome was believed: 1.08 Burrower-caste owned, 1.8
sinks and fourteen turns underground a game, against 0.08 / 0.0 / 0.0 before.
Slice B's two arms agreed because nothing was ever on the board; these two
agree because two Burrowers in an army of fifteen is a small lever.

It took three passes to get there, and two of the faults were mine: the first
sweep measured a version where the AI owned Burrowers and never dug, because the
crossing was never implemented and lying in wait was gated on an advance that
sits twenty-second in a ten-advance research budget.

**And it hands over the number the section was missing.** Both arms ran on the
corrected control and `digging` is the shipped configuration, so the Hivekin's
win rate on the game people actually play is **28 of 108**. The figure quoted
before the control bug was 27. It did not move — which is luck, not vindication.

### Still open

- **Whether the third seat moved the Horde-Kingdom split.** The one measurement
  125 still owes: seat on against seat off, paired, which works because the
  Hivekin arrive after worldgen. It answers the balance question and re-baselines
  the two empires on a corrected control in the same run.
- ~~The two Burrower branches are not mutually exclusive.~~ **Settled
  2026-10-06: both, on purpose.** The bible called them mutually exclusive, the
  tech tree has no way to say so, and nothing else in the game has ever needed
  one. Jeremy's reasoning is the part worth keeping: exclusivity here would be
  guarding a boundary that is not under threat, because both branches are the
  Burrower-caste being more itself and nothing bleeds between *castes*. Further
  Down is mobility, Already Waiting is damage, and paying 90 + 240 beakers out
  of a ten-advance game is the specialisation. The tech tree earns an `excludes`
  field the first time a caste wants branches that genuinely oppose each other --
  and then it belongs to everybody, rather than being invented for one pair.
- Beakers 7.4 to 5.5 with the ladder on, unexplained.
- The garrison treadmill, its own section.
- Five turns for the succession, unmeasured; the brood choice has no dialog,
  which only matters once the Hivekin are playable; the three tiles still owe an
  unpaired measurement.

### The third seat did not tilt the empires — it narrows them

The last thing section 125 owed, paired, 216 games, both arms on the corrected
control:

    arm           set        orc  hum  hive   cq/dm/pt/po/ob/hv
    two sides     tuned       34   20     0   13/6/8/15/12/0
    two sides     held-out    32   22     0   14/4/6/14/16/0
    three sides   tuned       23   18    13   2/8/4/17/10/13
    three sides   held-out    23   16    15   8/6/3/11/11/15

                   Horde  Kingdom  split
    two sides         66       42    61%
    three sides       46       34  57.5%

**The Horde's lead exists without the Hivekin and is slightly larger without
them.** This file said "the Kingdom is now clearly down" off one sweep, then
"looks down, not shown" after the arithmetic; it is now refuted. The Kingdom does
*better* with the Hive in the game -- 5.50 cities to 7.02 on tuned, 45.2
population to 54.6.

The mechanism is in the victory routes: **conquest collapses from 13 to 2**.
The Horde's edge in the two-sided game is substantially conquest, and a third
side suppresses it -- nobody finishes the Kingdom while something else is taking
ground. That is the third seat doing exactly what a third seat should.

The Hive's **28 of 108 reproduced exactly** (13 + 15), on a different arm pair
from the run that first measured it.

### What this leaves, and it is not this section's

**66-42 is about 2.3 sigma, so the two-sided game really is Horde-favoured.**
That is a balance problem the Hivekin did not cause and do not fix.

A hypothesis worth one run before anybody tunes anything: the control bug was
hiding it. At `RUINS.aiOdds` 0.25 all three sides threw armies at ruin
guardians, which section 123 measured as costing the *Horde* fifteen games;
correcting it to the shipped 0.4 should help the Horde specifically, and the
two-sided split now reads 61% where the historical figure was nearer 53%. That
is consistent, not established. **Measure 0.25 against 0.4 on two sides before
touching `targetCities` or the Kingdom's prices** -- otherwise the correction
lands on top of a cause nobody has confirmed, which is how a real imbalance ends
up hidden behind a compensating one.

## 131. A browser for the interface to be tested in

Two bugs reached a real game in one week, and both lived where the suite could
not reach: the tests run in node, so anything in `src/ui/` or `src/main.ts` was
only ever verified by somebody clicking it. A unit that could not be told to
hold the city it had just walked into, and a ruin that asked whether you wanted
to risk it *after* you had already opened it.

**jsdom, per file, opted into.** `vitest.config.ts` stays on the node
environment -- a thousand simulation tests have no use for a browser and pay for
one in start-up -- and a test that wants the interface says
`// @vitest-environment jsdom` at the top of the file. `tests/ui/setup.ts` runs
for every test file and does nothing at all unless there is a document.

What the browser needs, and nothing more:

- **The page shell out of `index.html`**, imported through Vite as `?raw`
  rather than copied, so the fixture cannot drift from what is served -- and
  rather than read off disk, because this project does not install
  `@types/node` and `tools/` already makes that bargain for `process`.
- **A canvas that accepts everything.** jsdom has none, and the alternative is
  the `canvas` package, which is a native build. Nothing here tests what the map
  *looks* like, so a proxy that answers every call is the whole requirement.
  `Path2D` and `ResizeObserver` likewise: they have to exist, not work.
- **No animation frame.** The loop is deliberately never called back; a test
  drives the game by calling into it.

The seam is `window.game`, which `main.ts` already hangs the running `App` on in
dev for the console. Tests drive the real thing rather than a copy of its logic.

### Two tests that passed against the bugs they were written for

Worth recording, because both are the same mistake and it is an easy one.

**The selection test asserted before the interface had done anything.** Moving
on to the next unit is deferred by `ATTACK_HOLD_MS` so a swing can play, and the
assertion ran straight after the move -- so it passed on the broken code. It is
a test of this only with `vi.useFakeTimers()` and the clock run forward.

**"Never says what the prize is" passed because no dialog existed at all.** An
absent modal also fails to mention gold. It asserts the dialog is there first
now. And modals leak between tests through the one shared document, which is how
it was reading the *previous* test's dialog -- cleared in `afterEach`.

Every one of these was found by checking the tests fail against the code from
before the fix. That check is the point of writing them.

### And the fix they then found

Holding focus only when *nothing else* was idle was not enough for the reported
case: the garrison you walk out to make room still has a movement point, so the
cycle jumped to it and the unit you were in the middle of a plan about left the
panel anyway. A unit that has just walked into one of our own settlements and
has no order now keeps focus outright -- walking in *was* the decision, and `F`
is one key away. Everywhere else the cycle moves on as it always has.

### Still open

- `src/ui/` has a dozen modules and this covers the two that had bugs in them.
  The harness is the point; the coverage will follow whatever breaks next.

## A target was not what the war was short of (section 135)

Slice 3's reveal was argued for mechanically and specifically:
`nearestEnemyTarget` refuses to consider a tile the AI has not explored, so an
empire that never scouted its way to a rival's land has nothing to march at --
hand it a town on first sight and the war has somewhere to go.

**The argument was wrong, and it is wrong in an interesting place.** Paired over
108 seeds, `CONTACT.enabled` off against on:

| | mean change | t |
|---|---|---|
| fights | -0.46 | -0.59 |
| captures | +0.10 | +0.21 |
| turns | -1.44 | -0.39 |

Conquest endings 10 against 9. Nothing.

The first thing to rule out was the lever not reaching, so `CONTACT.trace`
counts how many tiles a meeting *newly* explores -- a number nothing else in the
game keeps. Over 18 games: **0% of meetings told nobody anything, at 35-39 fresh
tiles a meeting.** The reveal lands, on ground the AI had genuinely never
walked. So the flat result is honest and the premise is what failed.

Which leaves the open question, and it is about the AI rather than about
diplomacy: **what is the war actually short of, if not somewhere to go?**
Section 55 found `nearestEnemyTarget` returning a target 31,576 times and moving
a unit on none of them, because it asked for a route *to* an occupied tile. That
was fixed. Something else is now the binding constraint, and `AI_TRACE` plus a
count of how far a unit assigned a target actually travels is the cheap way in.

One thing not to repeat: the empires meet on turn 52-67 and the Hive is met
around 134. A reveal that arrives at turn 60 is information handed to an AI with
nothing to march *with*, which may be the whole of it.

## The Hive never swings (section 135 slice 3b)

> **Corrected by section 167. The title of this subsection is false.** The
> Hive swings **16.6 times a game** on the tuned seeds and **37.9** on the
> held-out. The zero below came from a reader that stopped counting on turn
> 68 of games the Hive enters around turn 100 -- it counted a faction from
> turns before it existed. The identity evidence in the next paragraph (80 of
> 108 seeds byte-identical) stands; everything drawn from the fight count does
> not. Read section 167 instead of this, and see section 166 for why.

Slice 3b gave the Hivekin a table and was measured flat: **80 of 108 seeds
byte-identical**, the Hive's win count unchanged on every single seed (6/13
against 6/13), and `fights` moving by exactly **+0.000** -- 2217 against 2217,
differing in not one seed, while captures, cities, population and turns all
moved in twenty-odd.

A treaty stops fighting, so a fight count that does not move by one is a treaty
binding nothing. The probe (`npm run hivetalk`) walked the chain and found it
completes: the Hive can talk, has fought lately, wants peace past the asking
bar, makes offers, and **signs** -- in one of six games on the tuned seeds and
three of six held-out, around turn 151-169, for the full twenty-turn term.

Then the count that explains it. Combats are logged against `attacker.owner`,
so counting them per player answers "who swings":

```
tuned     14.8 fights a game, swung by [p0 2.7, p1 8.5, p2 3.7]
held-out  19.8 fights a game, swung by [p0 5.7, p1 11.0, p2 3.2]
```

p0 is the Horde, p1 the Kingdom, p2 the wilds. **The Hive is p3, and it does
not appear at all.** Zero swings across twelve games. Meanwhile it loses 24-31
units a game.

So the Hive is a side that is attacked and never attacks, and a way to stop a
war is worth very little to somebody who was never prosecuting one. That is why
slice 3b measures as a no-op, and it is a finding about the Hive's *war* rather
than about its diplomacy -- the same shape as section 125's "wins: 0 looks the
same whatever the reason".

It also sits beside the other flat result above. Two levers aimed at the war --
slice 3's reveal and slice 3b's table -- both measured as nothing, and the
reason is looking less like either lever and more like there not being much of
a war to move.

**Worth chasing**, and `AI_TRACE` is the way in: find where `actSoldier` decides
not to attack for the Hive, and whether `PERSONALITIES.hivekin.caution` at 0.35
or the Burrower branch added in section 125 is swallowing every attack. One
honest caution about the number above: "units lost" counts every disappearance,
including upkeep and starvation, so 24-31 a game is not 24-31 killed.

## The double agent (spies, queued)

Jeremy's, and recorded here as well as in `SPIES_PLAN.md` because it is the one
part of the spy design that changes a rule the rest of the game already has: a
spy can **turn another spy** rather than killing it, and the turned agent keeps
serving its original owner while paying you the mirror of whatever it takes.

It steals an advance, you steal an advance. It reads a city, you read one. It
borrows gold, the same sum arrives from their treasury.

The value is not the ability, it is that **catching a spy stops being an
outcome and becomes a decision** -- kill it and the leak stops and you learn
whose it was, or turn it and keep being robbed in order to rob back. Up to that
point a successful search is one roll and no choice.

Seam: the unit's `owner` stays theirs and its behaviour does not change at all;
one `turnedBy` field, and a hook where a spy action resolves. A field and a
hook is the test for whether an idea belongs in this game, and this passes it.

The open question that decides whether it is a contest or a freebie is whether
a side can search its *own* spies for traitors. If it can, a turn is
recoverable; if not, turning is strictly better than killing and nobody will
ever kill anybody again.

## A weakened sheet in a faction folder builds a junk attack strip

Found while putting section 136's spy art through the pipeline, and it is
**pre-existing** -- every Hivekin caste has had one shipping in `public/` since
section 125.

`public/units/` currently holds sixteen files named `<id>-weakened_attack.png`:
bloatcaste, broodlord, burrower, elite, fodder, grub, princess, queen,
riptidecaste, soldier, spitter, tidecaste, warden, worker, and now the two Hive
spies. Each one is a `<id> weakened.jpg` from `art_src/factions/<f>/units/`
being read twice -- correctly as that creature's hurt sheet, and again as the
attack strip of a creature called `<id>-weakened`, which does not exist.

Nothing asks for these files, so nothing is visibly broken. What it costs is
sixteen files of committed junk in `public/`, and a pipeline that will invent a
seventeenth for every caste anybody adds.

The fix is in the faction-folder walk: a name ending in a state word
(`weakened`, and whatever else `unit states/` recognises -- there is a table of
them around line 1428) is a state sheet and is never a creature id of its own.

## An old roll kept beside its replacement silently wins

Cost an hour in section 136 and will cost it again. `nameForm` in
`prepare_art.py` strips a parenthetical from a filename to get the id, because
a re-roll tag means "the same picture, generated again" and must collapse onto
the base name. `VARIANTS` is the explicit exception list for notes that mean a
genuinely different picture.

So `uncovered (haze).jpg` and `uncovered.jpg` sitting in the same folder are
**two candidates for one output**, and which wins is directory-walk order. The
replacement was dropped in, the old one renamed rather than moved, and every
rebuild -- including `--force` -- confidently regenerated the wrong source.
Nothing warned, because from the pipeline's point of view nothing was wrong.

Cheap fix worth making: when two source files collapse to the same id and
neither carries a known `VARIANTS` note, say so. One line of output would have
turned an hour into ten seconds. `art_src/unused/` is where the loser belongs.

## 137. The book had no topics, and several cards said nothing

Two complaints off a played game, and they turned out to be the same one:
**the Orcpedia had grown by accretion.** Every slice since section 123 added a
paragraph to the end of whichever pane was nearest, and nothing ever went back
and asked what the pane was now about.

Diplomacy was the worst of it -- twenty-three consecutive `<p class="flavor">`
with no heading between any of them, and **two unrelated subjects in one
scroll**. Diplomacy is what you say to somebody who knows you are saying it;
espionage is the whole of what you do because they do not. They shared a pane
for the accident that both arrived in sections 135 and 136, and by the eighth
rung the ladder was ten unheaded paragraphs buried under the peace rules. The
Wilds and the Hive's rules were going the same way.

What shipped:

- **Espionage is its own pane.** Six topics, with the ladder as one of them and
  a sub-heading per rung, read off `SPY_ACTIONS` so the words in the book are
  the words on the buttons.
- **`topicPane`** -- a heading per topic and a contents strip at the top of the
  pane. The strip is the half worth having: a heading helps somebody already
  scrolling past it, and the strip answers *is the answer to my question even
  in here*. A topic with an empty body drops out of both, so a pane whose lever
  is off does not advertise a heading that goes nowhere.
- **Every long pane**, not only the three complained about. Structures,
  Terrain and Controls had the same wall -- Terrain carried six unrelated
  subjects above its table, and Controls four -- and leaving them would have
  been exactly the inconsistency the complaint was about.
- **Cross-references in the prose**, `seeTopic` and `seeEntry`. A topic link
  does not name its pane -- `onMount` switches to whichever pane the anchor is
  sitting in -- and an entry link goes through the same `locate` the `focus`
  argument does, so a link written in the prose and a link arriving from the
  ruin dialog cannot land in two different places.

And three sets of cards that said nothing the unit does:

- **Ranged.** An Archer does not shoot from a distance. It walks up and fights
  like everything else and the whole of the difference is a free opening round,
  which was written down in `combat.ts` and nowhere a player could reach. So a
  card reading A4 D1 beside a Footman's A3 D2 made the unit look like a worse
  soldier wearing a misleading label, which is exactly backwards.
- **Spies.** Eight rungs shipped across section 136's slices and every word
  about them lived in one pane, so the card for the unit itself showed A0 D1
  and a joke. It now says what it cannot do, what it can, what an order risks,
  and -- the line to keep -- that **an agent is in plain sight the whole time**.
  A disguise answers *what am I looking at*. It never answers *can I see it*.
- **The Burrower-caste.** Sink and Burrow were written up in the Hive's rules
  and not on the Burrower.

### Left for the high tier

When the invisible rung lands it wants a topic in the Espionage pane and a note
on its own card, and the pair of lines above are what it is defined against:
the low tier is seen and mistaken for somebody else, the high tier is not seen
at all. The `seenBy` seam the Burrower already uses is the one it shares -- so
the Burrower's card and the high tier's should end up saying the same thing in
two different voices, and the Hive's rules already point at Espionage for it.

### The one that nearly shipped wrong

The group note on first strikes was written as `if (def.count > 1)`, which is
perfectly correct and **never renders**: the book draws the single card for a
creature and hangs its ladder off it as chips, so no card with `count > 1` is
ever built. The test passed, against a string no player could reach. Keyed to
the creature having a ladder instead. Third cousin of the `numeric proxy is not
what the thing is` family -- here it was *the entry I am describing* standing in
for *the entry anybody will read*.

## 138. The high tier: the agent nobody can see

The last rung of section 136's ladder, and the only one that is a different
question. Everything in slices 2–8 answers **what am I looking at** — a
Skulker stands on the map like anything else and what it changes is whose
people think it is, which is `appearsTo` and a disguise and a fight that
breaks it. Nobody, the Intelligencer and the Hollow-caste answer **can I see
it at all**, which is `seenBy`, and until now exactly one thing in this game
had ever made that question interesting: a Burrower under the ground.

Keeping the two apart is the design. A spy that hid *and* lied would be two
mechanics wearing one name, so the high tier wears no colours and cannot —
`canDisguise` refuses it. There is nothing to see through, which is why
finding one is a different roll from seeing through a Skulker.

It is a **unit, not a stance**: no order to go quiet, never drawn from the
turn it is built. Charging a turn for it, the way the Burrower pays for Sink,
would only mean every one of them spent its first turn doing the one thing it
was built to do.

Three new units at 55 shields with a tile more sight, one advance
(`nobody-in-particular`, behind `a-word-in-the-wrong-ear` so the counter
exists before the thing it counters), and the art was already on disk from
the original plan.

### The leaks, which are the real work

A unit nobody can see is only unseen if nothing else on the screen quietly
says where it is.

**The pathfinder.** If a hidden agent blocked movement, the one tile on an
empty plain a mover could not be sent to would be the tile it was standing
on, and any player reads that in a heartbeat. So it does not block —
`blockerFor` and `reachableTiles` both let it past — and `tryStep` catches the
contact before the step commits.

**First contact, which was a real bug and silent.** `checkContacts` asked the
visibility *bitmap* — "is that tile lit" — rather than `seenBy`. A lit tile is
not a visible unit, and two things stand on lit tiles without being visible: a
sunk Burrower and a hidden agent. So an empire could be *met* — told a side
existed and handed the bearing of its nearest town, since a meeting reveals
both ways — by something nobody could see walking past. Found by reading every
consumer of `seenBy` and noticing one subsystem that was not a consumer at
all. It was a pre-existing Burrower bug too.

### What the probe changed

Built first, measured second, as every rung since slice 3 has been. 24 games:

```
hidden agents built   6.88 per game
  alive at the end    1.79
  found by a search   0.08
  found by a town     0.71
  found underfoot     4.42
```

**The dominant counter was one nobody designed**, by a factor of five over
both intended ones put together. Agents were built, walked into, killed and
rebuilt; the commonest end for a 55-shield unit was somebody else's marching
orders, which is not a risk any amount of play can dodge.

Jeremy's call: treading on one finds it **for now, not for good**. `spottedBy`
beside `uncoveredBy`, cleared at the start of the agent's own next turn — so
whoever walked into it has the rest of their turn and everybody else's turn in
between to bring something over, and then it is a secret again. Exactly the
Burrower's bargain, which is also found by being stood on and also lives to go
back down.

### A town that is pleased with itself

The passive defence, and the only one a side with no agents has — which is the
side least able to cope with somebody else's. Read off contentment and the
garrison rather than off a building, because there is no building for this and
there should not be: a happy, well-watched town is one where everybody knows
everybody and the stranger is conspicuous, and the payoff is that keeping
towns content is finally worth something in a currency that is not score. A
rioting town is at the floor.

Jeremy's call that it covers **both tiers** — the tell for the low one being a
garrison that comes to a different number depending on who counts it.

### Measured

324 games, three arms, 73 minutes. **No winner shift anywhere** — the largest
p-value gap is Kingdom at 0.68, and the totals barely move. What the high tier
buys is **+6.62 turns (t = +2.39)**, with both seed sets agreeing closely
(+6.81, +6.43), turn-limit games 21 → 26, and endings shifting from conquest
to points (7/26 against 12/20). Fights and captures are flat, so it is the
same amount of war resolving more slowly: the espionage-entire signature at a
fifth the size, which is about right for one more rung.

**The watchful towns do nothing to game length** — +0.95 turns, t = 0.60, and
the two seed sets disagree in direction. The third arm was run on the
prediction that they would *shorten* games and mask the high tier's effect;
that was wrong, and the two-arm version of this sweep would have been right.

**Unpredicted, and unexplained:** with watchful towns on, the Horde gains
population (+2.84, t = +2.92) and cities (+0.26, t = +2.30), both seed sets
agreeing. The story that fits is that the Kingdom builds the most agents, so
Horde towns have the most to catch — but that story was invented after seeing
the number, and twenty tests at a 2σ bar expect about one false positive.
Confirming it wants a probe counting incidents by **victim** side, which is
cheap and has not been done.

### Still open

- A probe counting espionage incidents by victim side, to settle the Horde
  gain above rather than leaving it as a plausible story.
- The **double agent** is still queued (the entry further up this file), and
  it is now the only espionage idea left unbuilt.
- `plausibleAs` still picks the *cheapest* fighting unit as a disguise rather
  than the commonest, so Kingdom agents wear Outrider colours. Fourth instance
  of "a numeric proxy is not what the thing is", and still open.

## 139. Choosing who is in the game, and when they turn up

Jeremy's queue item: *"allowing choosing 2-3 (potentially more later) factions
in play to play against"*, with arrival staggered by difficulty.

**The rule is about the slot, not the faction.** Asked what decides whether a
chosen opponent starts on the map or arrives later, Jeremy took the uniform
answer: the first opponent is there from turn one, and every one after that
arrives on its own staggered clock — later on an easy game, earlier on a hard
one. That is a deliberate demotion of section 125's Hivekin, who used to be
the only side that emerged. Pick the Hive as your only opponent and it starts
on the map like anybody else.

His ruling on the documentation, given with it: **the Hivekin pane stops
describing when they arrive**, because arrival is no longer theirs. It belongs
to the difficulty section, which is where it now lives — along with a new
column in the level table.

### What it cost, which was less than expected

Almost nothing was still two-sided. Sections 125 and 135 had already done the
work: per-pair diplomacy, `rivalFactions`, and a `generateWorld` that takes a
seat count. A grep for `players[1]` and for two-sided ternaries came back
empty. So this is a selection screen, a setting, a seating rule and a
generalised arrival — not a rewrite.

`sim/arrivals.ts` owns the queue and the clock. `maybeEmerge` became
`maybeArrive` and lost its only two Hive-specific lines: founders and escort
are `settlerUnit` and `starterUnit` off the faction table, which every side
has had since section 125.

**The default game is identical, not merely equivalent.** An Orc player facing
the Kingdom from turn one and the Hive around ninety is the configuration
every balance number in this project was taken on. The arrival turn is hashed
so the *first* latecomer draws exactly what section 125 drew — `n` is mixed in
after the first round, so `n = 0` is untouched.

**A Hive player's game does change**, knowingly: it used to face both empires
at turn one and now faces one at turn one and the other on the clock. That is
what "the slot, not the faction" means, and the alternative was keeping the
special case the section exists to remove.

### Three fixtures were seating three sides by accident

`gossip.test.ts` and `disguise.test.ts` both got a third party by playing as
the Hive, because that used to seat everybody. Gossip's three tests died in
`foundCity` with `players[2]` undefined — loudly, which is the good case.

**Disguise's did not fail**, because nothing in it had ever asserted the third
side existed: the fixture's comment claimed a third party and no test used
one. It now flips `ARRIVALS.enabled` to ask for what it means, and `couldWear`
asserts the third side as the comment always implied it did.

### Still open

- **The sweep report is two-sided** — `orcC/humC`, `cities[0]/cities[1]`. A
  sweep of an Orc-versus-Hive game would report the Kingdom's columns as
  zeroes. That is a limit on *measuring* multi-faction games, not on playing
  them, and it wants doing before any arm varies the opponents.
- **No player-facing "everybody from turn one"**. The lever exists for sweeps
  and tests; the new-game screen does not offer it, because staggering is the
  rule Jeremy chose. Worth revisiting if the staggered game plays badly.
- The Hive's thin espionage participation (0.46 agents a game against 2.71 and
  3.38) was ruled out of scope for section 138 pending this decision. It is
  now decidable, and has not been looked at.

## 140. The sweep report was two-sided, and losing the third side entirely

Flagged at the end of section 139 as a limit on *measuring* multi-faction
games. It turned out to be worse than that: it had been losing data for
fourteen sections.

Every per-side figure in `Outcome` and `Summary` was `[number, number]` —
seat 0 and seat 1, which meant the Horde and the Kingdom for as long as those
were the only seats there could be. Two things had since broken that.

**Section 139 made the sides a choice.** Seat 1 is now whoever was picked
first, so a column headed `hum` reporting seat 1 would have been wrong without
ever looking wrong. The same assumption was in `hiveWins`, which counted
`winner > 1` — "anything past seat one is the Hive". Pick the Hive as the
first opponent and it sits in seat 1, where that test credits its wins to the
Kingdom.

**And the Hivekin have been in the game since section 125** with no columns at
all. The report showed their wins and nothing else: not their cities, not
their population, not their units, not their advances. Every sweep since
section 125 has had a third economy on the board and off the page.

### What it is now

`PerSide = Partial<Record<FactionId, number>>` throughout. A missing key means
that side was not in the game, which is not the same as a side that was in it
and ended with nothing — and the averages count only the games a side
actually played, or a faction present in half an arm reports at half its real
size and reads as weak rather than rare.

The report is a compact game-level table plus **one block per side that
appeared**. A block rather than more columns: the old row was already 180
characters wide with two sides on it, and five are coming.

`rawRows` now generates its own header from the same list it generates the
rows from.

### The thing the old header cost

It was written out by hand in `sweep.run.test.ts`, some distance from the code
that produced the columns, and it had drifted. It called the deepest-group
pair `orcL/humL`, and there was **no units column at all** — so section 138's
prediction about "Kingdom units" was written against a column that did not
exist and could not be tested. There is a units column now, and the header
cannot drift again because nobody writes it.

### Still open

- The per-arm statistics (McNemar, paired t) are still done by hand in a
  throwaway script each time. Now that the columns are named, that script
  could be a tool rather than something retyped per sweep — and retyping it is
  how section 138 came to reference a column that was not there.

## 141. The Wandering Folk and the Unbound: the designs arrive

Jeremy handed over two complete faction bibles and 229 art files. Copied
into the repo as `WANDERERS_PLAN.md`, `UNBOUND_PLAN.md`,
`NEW_FACTION_BUILDINGS.md`, `NEW_FACTION_SPIES.md` and
`NEW_FACTION_ART_PROMPTS.md` — the `HIVEKIN_PLAN.md` precedent, so the
design is version-controlled beside the code that will implement it.

Two of the source files existed in several numbered copies. The ones Jeremy
named are the current ones: `art_prompts_wandering_unbound (2).md` is the
newest at 332 lines, and the two `buildings` copies are byte-identical. The
hazard is the one in `art-src-old-rolls-win`, and it is worth saying which
copy was taken.

### The art was drawn and doing nothing

`prepare_art.py` discovers `art_src/factions/*` by itself, so it found both
folders — but `CREATURES` is hand-maintained, and **not one of the 229 files
reached `public/`**. Exactly the failure the comment above the spy entries
warns about, and the same one that cost section 125 a fortnight of fallback
diamonds.

Twenty-nine creature ids added, and the drop went from 34 files landing to
149. Processed and banked, waiting for the rules; no `units.ts` entry exists
for any of them.

Note that `orc-shaman` — the Horde's Bone-Speaker — is filed in the Unbound's
folder, because the Unbound are the only reason it exists. Its advance belongs
in the orc tree; only the picture lives over there.

### Three id collisions, and one had already clobbered shipped art

**The worst thing found this section, and it was found by reading a commit
listing rather than by any test.** Three of the new factions' ids are already
taken by the wilds:

| new unit | collides with |
|---|---|
| Wandering Folk `skirmisher` | the raiders' grunt (`RAIDER_GRUNT`) |
| Wandering Folk `brute` | the Ogre Clan Brute (`RAIDER_TIERS.elite`) |
| Unbound `drowned` | the Drowned Sailor (`LEGION.grunt`) |

The first run of the art pipeline **overwrote all three in `public/`** --
`brute_attack.png`, `skirmisher_attack.png` and `drowned_hurt.png`, shipped
art for three creatures a player can be killed by, replaced by art for units
that do not exist yet. Nothing warned. The only reason it surfaced was that
`brute.png` appeared as *modified* in a commit otherwise full of additions.

Restored from the previous commit, and the source files renamed `wf-brute`,
`wf-skirmisher` and `ub-drowned` so it cannot happen again. The citizen
sheets had already got this right -- they have used `wf-` and `ub-` prefixes
from the start -- so this is the drop being made consistent with itself
rather than a new convention.

**The display names are unchanged**: a Wandering Folk Brute is still called a
Brute. Only the internal id is prefixed, and only for the three that clash.

### Two gaps in the art, neither blocking

- **`drake attacl.jpg`** is a typo for `attack`, so the Drake's attack strip
  is not found. One rename fixes it.
- **No naval or siege unit on any faction has an attack strip**, Hivekin
  included — Ballista and Goblin Catapult have one, and none of the six new
  ships and engines do. The art-prompts doc flags this against itself, so it
  is known rather than discovered.

### What building these actually involves

Far more than one section. Per faction: ~14 units with stats, a tech fork of
~15 advances, 10 city buildings, 3 follies, 6 advisors, a capital, an ending,
two spies, and a core mechanic that touches the simulation — **Recruit and
the Caravan** for the Wandering Folk, **dispersal and reform** for the
Unbound.

And one cross-cutting piece: the Unbound's whole fairness promise is that
there is always a hard counter, so **exorcism has to land in the same slice
as dispersal**, and it touches all five factions — Paladin (exists),
Bone-Speaker (new, Horde), Warden-caste (new, Hive), and the Mystic's
upgrade (new, Wandering Folk).

Suggested order, to be confirmed:

1. Art wired and banked. *(this section)*
2. The faction table: both sides in `FACTIONS` and `FACTION_IDS`, so section
   139's picker offers them — which must land **with** their rosters, or the
   picker offers a side that cannot build anything.
3. Rosters, tech forks and city buildings. Both factions plainly playable:
   they expand, research, build and fight.
4. The Wandering Folk's Caravan and Recruit.
5. The Unbound's dispersal and reform, **with** exorcism across all five.
6. Follies, advisors, capitals, endings, spy rows.

Section 140's n-sided sweep report should merge before any of these is
measured, or a five-sided sweep reports two of them.

## 142. The Wandering Folk, playable

Jeremy: *"We'll therefore do wanderers first"*, with the Bone-Speaker to join
the orc tree when the Unbound arrive.

Ten units, ten advances, ten city buildings, a faction entry, a palace, perks,
advisor lines and an AI personality. They expand, research, build and fight.
**Their own mechanic — the Caravan and Recruit — is not here**, nor are the
Caravan and ending advances that unlock buildings which do not exist yet.

### Stats were derived, because the bible gives equivalents

`WANDERERS_PLAN.md` gives every tier a *rough equivalent* on an existing
roster rather than a stat line, plus one rule: *"Create costs noticeably more
per tier than the equivalent unit costs either established faction."* So the
fighting numbers are the equivalent's unchanged, and the cost carries a flat
quarter on top. One multiplier, written down in `units.ts`, so retuning half
the faction's identity is one pass rather than thirteen opinions.

Counting ladders are mine — the bible is silent — and follow the Hive's
pattern: ladders on the cheap tiers, none on the signatures.

Four things the bible does not give and I drafted, all flagged in place and
all trivially replaceable: the civ name, the leader, the colour and the
twenty-four city names.

### A faction with everything, invisible to the game

`FACTION_IDS` was a hand-written array. The Wandering Folk had units, a tech
fork, a palace, perks and advisor lines — and nothing offered them, because
that one line had not been edited. The opponent picker, the Orcpedia's tabs,
`rivalFactions` and `opponentsOf` all read it.

Nothing failed. Two Orcpedia tests caught it, and only because they sweep the
creature table rather than a list somebody maintains. **`FACTION_IDS` is
derived from `FACTIONS` now** — which is an exhaustive `Record`, so it cannot
drift again.

### Four tests found four real gaps

- **`tech-useful.test.ts`** reported that the Wandering Folk *"cannot keep a
  city calm, cannot study, cannot make gold, cannot supply an army abroad,
  cannot send units out hardened"*. A faction that could fight and never
  develop. That is what prompted the ten city buildings, whose mechanical
  fields are copied from the Hive's equivalent slot unchanged so all four
  sides stay on one economy.
- **`art-present.test.ts`** caught the advance and building icons — the
  third and fourth hand-maintained art lists this drop has tripped over.

### The AI personality is the third time of writing this comment

Without one, a faction falls to `PERSONALITIES.orc`, whose every priority is
an orc advance it cannot research. Measured before the entry existed, sixty
turns against the Horde: **nine advances to fifteen, three cities to six, and
the only two unit types ever built were the free one and the twenty-beaker
one.** With it: six to eight cities, fifteen to seventeen advances, four to
five unit kinds, and games that finish.

### Open, and wants Jeremy

**The default game is four-sided now.** Section 139's rule is "everybody else
unless you choose", so every default game gets the Wandering Folk arriving
around turn 150. That is the honest reading of the rule and it moves the
baseline every measurement in this project was taken against. Worth deciding
deliberately rather than inheriting.

Also open: the palace chassis points are the Horde's, borrowed, because the
Wandering Folk's palace art has not been processed — `prepare_art.py` keeps
its own list for those too. The tier names match the art's own filenames
(`Wing, On Credit`), so no art needs renaming.

## 143. How each citizen feels, and four bugs found by asking

Jeremy, after playing the Hivekin: *"we should be able to mouse over a citizen
and see their contentment, and I think also a small colour heat bar of the
total contentment count — red is rioting, green joyful. This should help
especially for ones like the hivekin citizens."*

A city's mood was one number and one word. The panel drew N identical heads
and said "2 unhappy" underneath, so **which** two was not a thing you could
find out, and the Hive — whose citizens are castes with different faces —
made that worse rather than better.

`MOOD_LADDER` in `model/citizens.ts` is the rungs, `moodAt(disorder, limit, n)`
answers for the nth citizen, and `moodTally` counts the lot. The bar is a
flex row, one segment per rung, so it reads as a temperature rather than a
legend.

### The rename that was the whole risk

`MOODS` already existed, in `sim/diplomacy.ts`, meaning the seven names for
what an empire thinks of you. Two exported `MOODS` in one codebase is a
`import { MOODS }` away from a very confusing afternoon, so this one is
`MOOD_LADDER`. Worth recording because the collision was found by looking
rather than by failing — nothing imports both today, and nothing would have
told us on the day something did.

### Four bugs found by asking the question

Asking "what does citizen *n* feel" required the panel to know things it had
never had to know, and each one turned out to be wrong somewhere else too.
This is the pattern worth keeping: **a feature that reads existing state is a
test of that state**, and it is a cheaper test than most.

---

## 144. The Wandering Folk's capital, and the sixth hand-maintained list

`PALACE` in `prepare_art.py` is a dict of sixteen pieces a side, mapping the
id the game asks for to the name the generator gave the file. It is
hand-written. The Wandering Folk's sixteen had been in `art_src/` since the
faction drop and **not one had been processed**, so `PALACE_ART['wandering-base']`
was undefined and opening your own capital as the Wandering Folk threw.

That is the sixth copy of a list the model already holds, and the second
faction to lose art to this exact shape. The art was never what was missing.

### The chassis points, marked off the real art

Section 142 could not mark them, because there was no processed image to read
a pixel grid from, so they were the Horde's borrowed. With the art through the
pipeline they were marked properly — and the lesson is that **a ring is not a
hall**: the Standing Caravan is wagons around an open compound, so the three
points that mean "a corner of a building" have no corner to mean, and the
regalia stands *in* the compound rather than on a roof there is none of.

### The tower's `size`, and why a share is not a share

The Wandering Folk's tower art is 128×126 where the Horde's is 104×128 — wide
rather than tall. Scaled by the same share it stood a storey too high. This is
the same lesson section 125 learned on the Hive's mound by matching width and
then height and getting it wrong in opposite directions: **match on drawn
area**.

---

## 145–146. The Caravan, Recruit, and the rest of the bible

The Wandering Folk's two signature mechanics, and the first faction rule in
this game that is about *somebody else's units*.

### The Caravan

`sim/caravans.ts`. A ring of parked wagons on any dry tile, raised by a worker
in six turns, permanent once it stands, seeing two tiles in every direction.
Not a city: it grows nothing and holds nothing. What it is for is **reach** —
it is the thing Recruit asks from.

Jeremy settled two open questions:

- **Destroyed by pillaging.** It is a structure on a tile and the game already
  has a verb for tearing one of those up.
- **A Caravan on turn one**, with no advance first. *"The balance is that gold
  is a premium early game"* — the limit on asking anybody early is the purse,
  not the technology, which is a better limiter because it is one the player
  can feel.

Later, `anyone-parks` lets *any* of their units raise one rather than only a
worker, which he proposed as a way to make the advance flow pay: the army
plants them where it has got to instead of walking a worker out.

### Recruit

`sim/recruiting.ts`, written as a sibling of `turning.ts`. Anybody else's
soldier standing inside a Caravan's ring can be asked to change sides for
gold. It can fail, failure costs the gold anyway, and asking where the other
side can see it is a hostile act whether or not it works — the diplomacy hit
**is** the retaliation, which is why there is no separate `provokeRetaliation`
flag (`ai.ts`'s `grudge()` reads `standing`, so one rule covers it).

### The Hive, and something shiny

The first draft refused the Hivekin outright: a caste was grown for a job and
there is nobody in there to make an offer to. Jeremy: *"I worry that
disallowing hivekin from recruitment is problematic from a balance
perspective — potentially we could have the lower castes be susceptible to
'something shiny' (i.e. gold), but higher castes are built too loyal
(literally). Keep it in character, tricking the lower castes into accidentally
betraying the hive instead of outright buying them."*

So the lower castes come **cheap and unreliable**, which is the opposite of a
raider in both directions, and whoever arrives does not appear to have noticed
anything has happened. The Broodlord, Princess, Warden and Queen were built
loyal and no shiny thing moves them.

### The mistake worth keeping

The test for "cheaper than Create" compared **gold to shields** and passed
everywhere except the cheapest tier, where it failed and looked like a balance
problem. It was a units error in the test. Comparing against `rushCost` is the
comparison that was meant.

---

## 147. The art manifest: closing the hand-maintained list from both ends

Jeremy, after the sixth one: *"How can we avoid this hand maintained for the
next faction 'unbound'?"*

By section 146 the count was seven lists in `prepare_art.py` — creatures,
advance icons, building icons, settlement tiers, capital pieces, advisor
portraits, garrison posts — each a copy of something `src/model/` already
knew, and **every faction since the second had shipped art that existed, was
correct, was committed, and was never processed.**

The failure is always silent. Nothing throws: the pipeline simply never looks,
the game asks for a PNG that is not there, and the renderer draws its
fallback.

### `tools/manifest.ts`, and what it cannot do

`buildManifest()` derives what the game asks for from the model. A piece is
`{id, sources[]}` — the name the game wants, and **every name it might
reasonably have arrived under**, derived rather than typed: its id, its name
in the game, the tier it stands for. That is what replaces most of the
aliasing, and what is left is genuinely arbitrary.

What it cannot do is invent the name somebody saved a file under, which is why
`sources` is a list and not a string.

### Three directions, and the third was Jeremy's

`tests/art-manifest.test.ts` audits:

1. **Model to disk** — everything the game asks for has an output, or is a
   listed gap with a reason.
2. **Disk to model** — *every source file is reachable by something*. This is
   the new direction and the one that mattered, because every failure above
   was art that existed and was unreachable. A file nobody will ever process
   is a file drawn for nothing.
3. **Bible to art** — Jeremy asked for it directly: *"We should also audit the
   bible vs the art to ensure there's nothing missing."* It parses the
   `| \`id\` |` rows out of the three plan documents.

It found three real gaps on the first run — the Wandering Folk had **no
advisor portraits, no settlement sprites and no spy units at all** — and a
live id collision before it could be repeated.

### The gap it did not close, found five sections later

The model-to-disk direction covered settlements, capitals, advisors and posts
and stopped there. Promotion marks, citizen sheets and victory screens were
unaudited in that direction until section 152 lost `unbound-1` silently and
went looking. All three are in now. **The lesson is that an audit written
against the failures you have had covers the failures you have had**, and the
cheap defence is to ask which *kinds* exist rather than which ones have bitten.

---

## 148. The Wandering Folk could not build anything on turn one

Found by playing them. Their first city offered an empty Units list.

`first-wanderers` granted only the Wanderer, which is a settler — and a
size-1 city filters settlers out, because a city of one cannot send anybody
away without ceasing to exist. So the list was empty and the town could build
nothing at all.

**Section 136 had already documented this for the Hive**, and section 142 did
not read the note. The rule is now stated once, where a faction's first
advance is written: *a faction's opening advance grants the starter as well as
the founder.*

### Two advances repurposed rather than deleted

Jeremy: *"let's repurpose tier-skirmisher rather than delete it."* An advance
whose unit has moved elsewhere becomes the first rung of something else rather
than a hole in the tree — which is also what happened to the Unbound's
`tier-revenant` four sections later, for the same reason and with the same
answer.

## 149. The cue camera arrived and left inside one frame

Jeremy, with a save attached: *"goblin attacked my wanderer settler but the
focus didn't shift."*

The camera owes you a look at anything that happens to one of yours while you
are not looking at it. It was paying that debt on the next frame, which for a
fight that produced no animation was the same frame — the camera arrived and
left before anything was drawn.

`lookHeldUntil` and `LOOK_DWELL` hold it there. The condition came out into
`lookIsDue()` as a function, which mattered more than the fix:

### My test did not test the fix

The first test re-implemented the condition locally, so deleting the fix
failed nothing. Extracted into `lookIsDue()` and asserted through, it **still**
passed — because a modal was open and the real condition includes
`!isModalOpen()`. Only after `closeModal()` and an explicit assertion did it
bite, and then it was broken two ways round to confirm.

Three attempts to write one test, and the general rule is the one from the
memory: **always check a new test fails against the old code.**

### 149b. An attack on one of yours outranks a sighting

My first reading of Jeremy's report was that the camera should move for a
fight you *lose*. His correction: *"No, absolutely not — any attack should get
focus, a near miss is still missable if you didn't see it."*

`WATCH.yours` became `WATCH.yourFight` and moved above `sighting`:
`yourLoss: 4, yourFight: 3, sighting: 2, beside: 1, no: 0`. A fight you are in
outranks noticing somebody on a hill, which it did not, and that was the
actual bug rather than the dwell.

---

## 150. Exorcism, before the thing it answers

The Unbound's whole design rests on one promise: *"there is always a hard
counter, so 'hard to kill' never quietly becomes 'impossible to kill.'"*

So the counter shipped **first, as its own section, with nothing to counter
yet.** The alternative was writing dispersal and its answer in one go, and the
answer is the half that touches every other faction's tree — which would have
meant a stretch of sections in which one side could not be permanently beaten
by anybody.

`sim/exorcism.ts` is a table keyed on the creature's **base**, so a group of
two Paladins exorcises as readily as one. `null` means the unit can do it by
existing; a flag means it has to be taught.

| side | answer | needs |
|---|---|---|
| Kingdom | Paladin | nothing — it was already theirs |
| Hive | Warden-caste | nothing — grown for standing in front of things |
| Horde | **Bone-Speaker** | nothing — new, and the reason for this section |
| Wandering Folk | Mystic | `mystic-exorcism` — self-taught, as it learned everything |
| Unbound | Archon | nothing — added in 152 with the faction |

The test that matters is not any of the rows. It is *"gives every faction at
least one exorcist it can reach"*, asked of `FACTION_IDS`, because a faction
added later with no exorcist is a faction the Unbound can never be permanently
beaten by — and that cannot be written as a list.

### The Bone-Speaker, and a decision the test remembered

Written as the Death Knight's opposite: living rather than armoured-undead,
doing the unpopular *send them back* job rather than the popular *command
them* one. I gave it `magicResist: 0.3` and `status.test.ts` caught it —
that list is a recorded decision about which creatures are magical, and a
living shaman is not one. The unit was wrong, not the test.

---

## 151. The Anchor Totem's prereq, and the last outstanding art

Small. `UNBOUND_PLAN.md` left the Anchor Totem's prerequisite open; Jeremy
settled it as `tier-yaksha` — *you learn to anchor a spirit from the one kind
that already anchors itself*, which is where the building's whole idea comes
from.

### The ceiling that was raised and put back the same afternoon

Two Regalia pieces were refused by `remove_background` at 0.971 and 0.945
removed against a `MAX_REMOVED` of 0.93. Adding a `PALACE_MAX_REMOVED` made
them work, and was wrong: **a false refusal is loud and a false acceptance is
silent.** A runaway fill that is quietly accepted eats the subject and nobody
notices until the sprite is on the map.

Jeremy re-rolled them filling the frame, removal dropped to 0.80/0.63/0.48,
and the strict default went back. The same argument settled `unbound-1` a
section later without needing to be had again.

---

## 152. The Unbound, and what happens when they lose

The fifth faction, and the last of the three Jeremy designed. `UNBOUND_PLAN.md`
has the design; what follows is what building it taught.

### The rule

`sim/dispersal.ts`. Beaten by anything that cannot exorcise, an Unbound unit
**scatters** rather than dying and gets one attempt, at the top of its own
next turn, to gather again. It needs a site standing: an Anchor Totem
anywhere, or a Retrieval Circle in a city with nobody in it. With neither on
the map the spirit is gone for good.

**What they pay is infrastructure, not arithmetic.** Their stats are the named
equivalent's unchanged — a Revenant is a Footman at a Footman's price — so the
cost of coming back is two buildings a town before anything a town is normally
for. An Unbound empire that never raises a Circle is an ordinary army that is
slightly worse at scouting.

### The seam, and why it is where it is

The hook is inside `destroyUnit`, which now takes the killer, rather than at
the two combat call sites in `movement.ts`. That is the one door out of the
game: a rule installed at the call sites would have been true of a fight and
false of a blast, a dragon's breath, a fire or a ship going down — and for
this faction *nobody in particular* is the ordinary case rather than the odd
one, so "no killer named" has to mean "scatters".

### The three exceptions, each the bible's own

- **The Effigy** is an object and simply dies. The cheapest thing they field
  is the one thing anybody can just kill, which puts the fairness promise in
  the power curve rather than in a special case in combat.
- **The Archon** is unique, is sent to the *nearest* town whole and at once by
  any ordinary defeat, and is destroyed outright by an exorcist — and is
  itself an exorcist, which is what stops a war between two Unbound empires
  being unwinnable by either. Nearest rather than the capital: appearing
  across the map reads as a retreat rather than as not having been
  interrupted.
- **The Naiad** is markedly stronger beside water, on both feet. It lives in
  `WATERSIDE` rather than in the creature's line, because a conditional bonus
  written into base stats is a unit that is simply better.

### The ending does something, and the something is derived

Jeremy picked **converts what it kills** from four shapes: while the Spirit
Party counts down, anything that falls near it joins them. It is the only one
of the four that extends the faction's own rule rather than bolting a system
beside it, and it is answerable without learning anything new — fight further
off, or take the city.

What a guest comes back *as* is `guestAs`, and it is **derived off the model
rather than tabulated**: the Unbound tier that does the same job for about the
same money. Section 146's hand-written `RECRUIT_AS` was stale twice over by
then — once when the Hive's castes arrived and once when this faction did — so
a sixth faction appears in this one for nothing.

### The probe found the rule had never happened

`tools/unboundprobe.run.test.ts` is an existence check, not a balance pass.
First run, twelve games:

> `ever had somewhere to gather: 0/12` — `scattered 0.0 a game`

**The second of those two figures was an artefact and section 163 corrects
it.** The probe's log reader stopped counting once `log()` trimmed at 400
entries, so every log-derived number here reported the opening of a game as
the whole of it. `0/12` is sound -- it was counted off `state.cities` -- and
with no site anywhere a spirit genuinely could not gather, so the conclusion
of this section survives. **The same figure quoted after the want was added
does not**: the rule fires ~87 times a game.

`chooseProduction` ranks buildings on gold, science, defence and a barracks. A
Retrieval Circle carries none of those, so by every number the AI reads it is
fifty-five shields of nothing. **Fourth instance**: the Burrower-caste in 125,
the spy in 136, the unseen agent in 138. The fix is the same standing want
each time.

| | first run | with the want |
|---|---|---|
| games with a reform site | 0/12 | 12/12, first ~turn 48 |
| scattered / gathered a game | 0.0 / 0.0 | 1.3 / 0.8 |
| units at the end | 20.8 | 30.8 |
| ending works standing | 0.2/3 | 0.8/3 |

`PERSONALITIES` is `Record<FactionId, …>` now, so the next faction with no AI
entry is a compile error rather than a side that quietly plays as the Horde.
That comment had been written three times.

### Two holes in the art audit, found by losing a file

The gates did not process on the first run: `process_palace` looked a piece up
by its *tier name* and nothing else, where every other processor tries the id
first. They had arrived named `unbound-gate-1.jpg`, so they were invisible to
it and reported as missing art that was sitting right there.

And `unbound-1` went missing **without failing anything**, because the
model-to-disk audit covered settlements, capitals, advisors and posts and
stopped there. Promotion marks, citizen sheets and victory screens are in it
now, each confirmed to bite by deleting a file. `names()` strips `.jpg` too —
the victory screens are the one kind left as photographs.

### Still open

- Every number in `DISPERSAL`, `GUEST_LIST` and the Unbound's personality is a
  first answer. **Nothing is measured.**
- The Archon reaches the board in 1 game of 12. Its road is ~560 beakers and
  this side researches about 21 advances. That may be right — it is the
  Dragon's and the Death Knight's slot — or the road may be one advance too
  long.
- ~~**No Spirit Party has ever been built**~~ -- **wrong, and corrected in
  section 156.** True of this twelve-game probe; false at three hundred. The
  Spirit Party won sixteen games of 324, and four of the Unbound's six wins in
  the shipped arm are it. The summary row could not show it because it named
  six victory kinds by hand.
- `unbound-gate-2`'s measured standing point is 0.70 across where tiers 1 and
  3 are ~0.49, so the middle gate sits right of the other two when it
  upgrades. Cosmetic.

## 153. The stagger is the difficulty, and nothing else

Open since section 142 as *"the default game is four-sided now, and that is
the honest reading of the rule rather than a decision anybody made."* Section
152 made it five-sided and the question stopped being philosophical.

### The arithmetic nobody had done

Sections 136 and 139 put the first latecomer in a window at turn 90–120, each
one after that 60 turns behind, and let difficulty shift the whole schedule
±60. At two opponents that is a good rule. At four:

| level | four latecomers arrive |
|---|---|
| A Picnic | 165, 225, 285, **345** |
| A Skirmish | 135, 195, 255, **315** |
| A War | 105, 165, 225, 285 |
| A Crusade | 80, 140, 200, 260 |
| Doom | 45, 105, 165, 225 |

The turn limit is **300**. So on the two easiest levels the fifth faction
**never arrived at all**, and on Normal it turned up on turn 285 and existed
for fifteen turns. Nothing failed — every test passed, because every test
either pinned its opponents or did not run long enough to notice.

### Jeremy's rule

> *"No staggered entry except for the difficulty level increasing — meaning
> hardest level is everyone simultaneously, easiest is staggered slightly."*

So the window and the shift are both gone, and one number per level does the
whole job: `stagger`, the turns between one arrival and the next.

| level | gap | four latecomers |
|---|---|---|
| A Picnic | 40 | 40, 80, 120, 160 |
| A Skirmish | 30 | 30, 60, 90, 120 |
| A War | 20 | 20, 40, 60, 80 |
| A Crusade | 10 | 10, 20, 30, 40 |
| **Doom** | **0** | nobody is late; everybody is there on turn one |

**Zero is not a very small stagger.** At Doom `opponentsAtStart` returns
everybody and `latecomers` returns nothing, which is what makes it the hardest
game rather than merely an expensive one.

Jitter scales with the gap — `min(8, floor(gap / 3))` — because an eight-turn
jitter on a ten-turn gap is not a stagger, it is a coin toss about who comes
first.

**The numbers are mine and unmeasured. The shape is Jeremy's.**

### What it costs, said plainly

Section 139 took real trouble to keep the default game bit-identical to what a
hundred sections had been measured on, and hashed the first latecomer's turn
specifically so that it drew *exactly* what section 125 drew. **This throws
that away**, knowingly, because the alternative was a rule that silently
dropped a whole faction out of the game on half the difficulty levels.

Every balance number in this file older than section 153 was taken on a
different game. That is the honest statement and it should be read before any
of them is cited again.

### Four tests failed, and only one of them was the rule

Worth recording because the triage is the interesting part.

- **`disorder.test.ts`** builds a dominance board by hand and sets
  `state.turn` straight to a late number. With arrivals every twenty turns,
  every latecomer is overdue the instant the clock moves, so they piled in one
  a turn and changed the share the test had just built. **The fixture was
  wrong, not the rule** — these tests are about dominance and never meant to
  have five factions in them. They pin `opponents` now.
- **`fixtures.test.ts`** budgets half-turns as `(300 + 10) * 4`, counted for
  four seats. **Fourth time this trap has been walked into** — two seats broke
  when the wilds took a slot, three when the Hive did, four when the Unbound
  did. It reads `FACTION_IDS.length + 1` now, so the next faction costs it
  some wasted iterations rather than a failure nobody remembers the reason
  for.
- **`game.test.ts`** and **`production.test.ts`** are measurements of the
  two-empire game — army composition, and both empires growing. See below.

### The probe, and the bug in what had just been written

Fifteen games, three seeds at each level, through the shipped loop.

**Doom seated two sides.** `due: nobody is late`, and then `cities orc 6 huma
6` and nothing else. `createGame` **kept its own copy of the start rule** --
`const onMap = ARRIVALS.enabled ? chosen.slice(0, 1) : chosen` -- and nothing
in `src/` called `opponentsAtStart` at all. Teaching the helper about a
stagger of zero taught the tests and left the game unchanged.

That is the hand-maintained-list failure wearing a function's clothes, and it
is worth counting as one: the duplicate was a *second definition of a rule*,
it was silent, and every test passed because every test asked the helper. The
test that catches it now asks `state.players` instead, and was confirmed by
putting the old line back.

**And the Wandering Folk are being strangled.** Across the twelve staggered
games they finish with 0 cities and 1 advance in seven of them, while the
Unbound in the same games reach 32 advances and nine cities. It is not the
stagger -- they arrive earlier than they used to -- it is that they arrive
onto a map two empires have been settling since turn one and find nowhere to
put a town. The old schedule hid this by making it worse for everybody.

### Still open

- The arrival turns are **not measured**. A sweep should ask whether 20 at
  Normal is a game or a scrum.
- **A latecomer with nowhere to go.** The probe above is the evidence and it
  is the biggest open question this section raises. `arrivals.ts` places a
  side on "ground nobody has claimed"; what it does not do is check that the
  ground is worth claiming.
- **Does a side get strangled on a crowded map?** Pinned out of
  `production.test.ts` rather than answered: one seed in twelve had the
  Kingdom build a single kind of fighter in a five-sided game, against nine to
  twelve kinds in the others.
- Whether seating everybody at Doom wants a different worldgen. Five starting
  positions on a 40x28 map is tighter than anything worldgen has been asked
  for, and it is not obvious it refuses gracefully.

## 154. What I think this game is short of — QUEUED, an analysis

Jeremy asked for *"analysis of potential features to add from you"*, so this is
mine rather than a list of what is in the bibles. The rule I have held myself
to is the one this file already uses: **an idea is worth writing down when it
is a field and a hook**, and worth doing when it answers something that has
been *measured* rather than something that sounds good.

Everything below is ranked by that second test, which is why the first two
items are not features at all.

### 1. Gold is still dead, and now it is dead only for the AI

> **Acted on in section 180**, which builds the one option this item's own
> re-measurement left standing: tribute, as a share of the payer's purse rather
> than a flat 25. Mercenaries are closed here as measured-and-wrong, bribing a
> city is untouched, and rush-buying stays retired. Read 180 for what shipped
> and what it has not yet been measured doing.

Section 4d measured a Horde that banked **475.6 gold a game into nothing** and
a Kingdom on 189.6 — the Kingdom's lower because it *spends*. Section 4e gave
gold a sink (rush-buying) and then measured the AI using it as **the worst
thing tried that session**, so `AI_TUNING.buyProduction` is off.

That is a half-solved problem wearing the clothes of a solved one. A human
player has a sink; every AI in the game still accumulates a number that does
nothing, and the Horde accumulates the most of it.

Section 146 is the existence proof that a *good* gold sink exists: Recruit
costs gold, the AI uses it, and it is in character. What it is not is
universal — it belongs to one faction.

**What I would try, cheapest first:**

- **Tribute, both ways.** Diplomacy already has standing and a mood ladder.
  A side that is much the weaker paying to keep a peace is a gold sink, an AI
  decision, and a thing a player can accept or refuse. One number on a treaty.
- **Mercenaries at a Caravan or a post.** Gold buys a unit that is not built,
  with no shields and no city. This is Recruit's seam with the target swapped
  from somebody's soldier to nobody's.
- **Bribing a city** rather than storming it. Expensive, visible, refuseable,
  and it is the one thing an empire with 475 gold and no army should be able
  to do.

I would **not** retry rush-buying for the AI. Section 4e's note retires that
whole class, and the reason is still true: rush-buying scales with how many
cities you have to spend it in, so it pays the side that is already winning.

### Re-measured 2026-11-08, and the premise above has gone stale

This item says *"every AI in the game still accumulates a number that does
nothing"*. **That is no longer true as written**, and the figures it rests on
— section 4d's 475.6 a game, and `AI_TUNING.rushBuying`'s 836 and 930 against
533 and 553 — predate section 146's Recruit, section 136's turning and
section 155's upgrade fee.

Measured on both seed sets, nine games each, with a counter on every line in
the game that takes gold out of a treasury:

| side | banked at the end | spent a game | of which, turning a spy |
|---|---|---|---|
| **human** | 728 / 723 | **952 / 946** | **949 / 940** |
| orc | **101 / 119** | 308 / 547 | 263 / 498 |
| hivekin | 612 / 509 | 67 / 228 | 61 / 222 |
| wandering | 312 / 343 | 109 / 407 | 9 / 253 |
| unbound | 546 / 78 | 80 / 36 | 65 / 0 |

(tuned / held-out. `tools/out/gold.md` and `gold-held-out.md`.)

**Gold is not dead. It has one sink, and it is espionage.** Turning a spy is
the largest outgoing for every side that spends anything at all, on both sets.
The Kingdom's figures barely move between sets — banked 728 and 723, spent 952
and 946 — so this is structural rather than a seed's accident.

Three things follow, and none of them is what this item expected.

**1. The sink nobody designed is the only one that works.** Section 136 priced
turning as a spy dial: `paid = Math.max(0, Math.min(gold, buyer.gold))`. That
makes it **wealth-proportional** — the richer the buyer, the more each turned
spy costs it — which is exactly the shape a gold sink wants, and it was
arrived at for unrelated reasons.

**2. The sink that *was* designed moves almost nothing.** Recruit, section
146's deliberate answer, moves 82 and 143 a game, for one faction. Peace terms
move between 3 and 49, which corroborates section 168 from the other side:
`aiTerms` only attaches gold when the strength ratio passes 1.3 or 0.8, so most
offers carry none.

**3. Upgrades contribute nothing to a measured game**, because
`UPGRADES.enabled` is `false` by default and `control()` does not turn it on.
Section 155's fee is a real sink in a game a player ticks the box for, and
invisible to every sweep ever run.

### Tried and dropped: spend the trade on study instead

The obvious cheap answer, and it is **measured and wrong**, which is worth more
written down than discovered twice.

`manageRates` takes a hardcoded third of every side's trade as coin --
`coin = max(1, round(rest / 3))` -- for ever, whatever the treasury is doing.
So the argument was: the cost of dead gold is not the gold, it is **the
beakers not taken**, and a side hoarding 600 it will never spend should study
instead.

Built as a rule that reads **flow rather than stock**, which the measurement
above makes necessary: the Kingdom banks 725 and spends 950, so its deep
treasury is working capital, and `turnOdds` reads *what was paid* -- capping
the hoard would have quietly broken the one faction that uses gold well. So it
counted turns the balance had not fallen, and cut coin to the floor after
twenty idle turns above 200 gold.

**It fires often and buys nothing.** A clean A/B on one branch, same seeds,
only the lever moved:

| | rule off | rule on |
|---|---|---|
| advances | 21.2 | 21.4 |
| cities | 5.8 | 5.9 |
| ending advance reached | 7/12 | 6/12 |

And it is not that the rule sat idle. Counted per side, the coin was cut on
**576 of the Hive's 2478 turns -- 23 per cent** -- 389 of the Horde's, 236 of
the Unbound's.

So the conversion simply does not matter: **a fifth more of a fifth of the
turns' trade, pointed at study, does not buy an advance.** Trade is not what
limits research here, and the "dead gold costs beakers" theory is false rather
than untested.

Two things to keep from it:

- The rule also fired **244 times for the Kingdom**, the one side with a
  working gold economy, because a side between bribes looks idle. Any future
  version of this needs to tell "not spending" from "not spending *yet*", and
  twenty turns does not.
- `turnOdds` reading the amount paid means **a treasury is not inert for a
  side with spies** -- it is odds. That is the reason the obvious version of
  this idea (cap the hoard) is wrong, and it will be the reason the next
  obvious version is wrong too.

The code is reverted. Nothing shipped.

### So the question is narrower than this item asks

Not *"gold does nothing"*. It is:

> Gold has exactly one sink that matters, it was built for espionage rather
> than for the economy, and it drains a side in proportion to how often that
> side happens to catch a spy worth turning.

For the Kingdom, gold is a working economy. For the Hive and the Unbound,
banking 509 to 612 while spending under 100 on the tuned set, it is still
dead. **The target is three factions, not five.**

### And the rush-buying condition has arguably been met

`AI_TUNING.rushBuying`'s note sets its own re-opening condition: *"the gold gap
closing, not the city gap"*, on the Kingdom banking 55 to 70 per cent more than
the Horde. Today the **Horde ends on 101 and 119** against the Kingdom's 728
and 723 — the gap has not closed, it has **widened the other way**, with the
Horde now the poor one.

That is not an argument for switching rush-buying on. It is a warning that the
note's condition is written against a two-empire world that no longer exists,
and that re-reading it as written would give the wrong answer. Section 166's
lesson, in a different column.

### Measured: who would actually buy a mercenary, and the answer kills it

The case for a market is a side that is **cash-rich and army-poor** -- it has
gold, it cannot turn gold into soldiers, and that is the gap a market fills.
Measured at the last turn of each game, by faction, on both seed sets:

| side | gold banked | army strength | **gold per point** |
|---|---|---|---|
| hivekin | 612 / 509 | 93 / 58 | **6.61 / 8.80** |
| unbound | 546 / 78 | 108 / 26 | 5.04 / 2.96 |
| wandering | 312 / 343 | 65 / 198 | 4.81 / 1.73 |
| human | 728 / 723 | 273 / 345 | 2.67 / 2.10 |
| orc | 101 / 119 | 204 / 157 | **0.50 / 0.76** |

(tuned / held-out; strength on `strength()`'s own reckoning. `tools/out/merc.md`.)

**Only the Hive is reliably the customer.** The Unbound and the Wandering Folk
looked like customers on the tuned set and do not replicate -- they are the
latecomers, and their fortunes swing. The Horde is reliably the opposite
corner: poorest, and second strongest.

### And the one reliable customer is the side that already wins

Section 161: *"The Hive is the winningest side in the game, and **every single
win is its own ending** -- not one by conquest, dominance or points, in any
arm."*

So the Hive's small army is **not a weakness, it is the route**. It does not
contest the military dimension and wins anyway. A market that converts its
idle gold into soldiers would arm the winningest faction in the one dimension
it has chosen not to fight in.

Section 161 also records the Hive as *"two games wearing one average"*: 47 of
108 establish, and the other 61 average 1.15 cities and 2.9 units and **have
never won a game**. The poor half could not afford a mercenary anyway, so the
market would sell only to the half that is already winning.

**So every effect points the wrong way:**

- it arms the winningest side, in its chosen weakness;
- it reaches none of the Hive's 61 failed games, which have no gold;
- it misses the Horde entirely, which has 101 gold and needs nothing;
- and the Kingdom banks the **most gold in absolute terms** -- 728 against the
  Hive's 612 -- while already fielding the strongest army, so a second use for
  gold is as likely to be bought by the leader as by anyone.

**Recommendation: do not build it.** Not because the idea is bad, but because
the measurement says it has one customer and that customer should not be a
customer. This item's own bar is *"worth doing when it answers something that
has been measured"*; measured, this answers nothing that wants answering.

### Where this leaves the three options above

- **Tribute** gains an argument this item did not make for it. The objection
  that retired rush-buying is that a gold sink which buys *power* pays the side
  that already has the most gold. Tribute buys **peace**, which is worth most
  to whoever is losing, so its value per coin runs *opposite* to wealth. It is
  the one option of the three that cannot compound a lead.
- **Mercenaries** buy power and therefore inherit the rush-buying objection in
  full. Cheapest to build, most likely to repeat a measured mistake.
- **Bribing a city** also buys power, but only once and visibly, and an empire
  with 475 gold and no army is exactly the case it is for. The objection
  applies but weakly.

**Nothing is built and nothing is recommended yet.** The measurement changes
which question is being asked, and the question should be settled before a
feature is chosen for it.

### 2. Three quarters of games end on the turn limit

Longstanding (section 3's *"nearly every game reaches the turn limit"*, never
closed). Four alternative endings now exist and section 152's probe says the
fifth side builds **0.8 of three works** and reaches its ending advance in half
its games.

So the endings are not a road most games walk. That is either a price problem
(1000 shields for the Wandering Folk, 600 for the Hive) or a road problem (the
Archon sits ~560 beakers deep and is fielded in 1 game of 12). **Both are
measurable and neither is a feature.** I would measure before building
anything new, because an ending nobody reaches is content nobody sees, and
this game now has five of them.

### Measured 2026-11-08: the premise is false, and the fork answers "road"

**Games do not end on the clock.** Eighteen games, both seed sets,
`npm run endingsprobe`:

| how it ended | of 18 |
|---|---|
| somebody's **ending** | **12** |
| dominance or points | 4 |
| **nobody, the clock ran out** | **2** |

Section 3's *"nearly every game reaches the turn limit"* and this item's
*"three quarters"* were both true and are both dead. The endings arrived and
closed it, and nobody went back to look. **Two games in eighteen.**

### And the fork this item posed has an answer

It asked whether an unreached ending is a **price** problem (600 to 1000
shields of works) or a **road** problem (the advance sits too deep). Separable,
and separated:

| side | learned the advance | built every work | of those who learned |
|---|---|---|---|
| **hivekin** | **18/18** | 7/18 | 39% |
| human | 10/18 | 4/18 | 40% |
| orc | 5/18 | 1/18 | 20% |
| wandering | 4/18 | 1/18 | 25% |
| unbound | 3/18 | 1/18 | 33% |

**The road is the larger filter, and it is not close.** Four of five factions
reach their opening advance in **under half** their games; the Unbound managed
it three times in eighteen and none at all on the held-out set. The price is
real but second: of the sides that do get there, a quarter to two fifths
finish the works.

**The Hive is the control that makes it legible.** Same works, same costs,
same three buildings — and it learns its advance **18 times out of 18**,
because that advance sits on its own early line. It converts that into seven
completed sets and most of the game's wins. Nothing about the Hive's *price*
is different. Only its road is.

So if this is worth moving, the lever is **where an ending advance sits in the
tree**, not what the works cost — and that is much the cheaper change, since
it is a prereq and a beaker cost rather than a re-pricing of fifteen
buildings across five factions.

**One caution before anybody pulls it.** Section 161 already found the Hive is
the winningest side *because* every win is its own ending. Shortening four
other roads to match the Hive's is, on this evidence, handing four factions
the thing that makes the Hive win — so it wants a sweep on win rates, not just
on endings reached.

### 3. A unit that survives should become something

Jeremy's own next item, and I agree with it — see section 155 below. The
argument from this file rather than from the bible: the only thing that
happens to a unit that lives is a rank and, occasionally, a perk. The counting
ladder makes units *numerous*; nothing makes one **yours**. Dispersal gave the
Unbound a version of this by accident — a Revenant that gathers again keeps
its rank, and it is the first unit in the game anybody has a reason to care
about individually.

### 4. The things I would not build

Recorded because a queue that only lists what to do is a queue somebody
re-proposes the same bad idea into.

- **More factions.** Five is already more than the balance work has caught up
  with; section 152's own numbers are entirely unmeasured.
- **A tech tree that branches more.** `tech-useful.test.ts` exists because
  three factions shipped unable to keep a city calm. Width has cost more than
  it has paid.
- **Anything that adds a per-turn decision to every city.** The one measured
  cost in this game that never goes away is the player's attention: section
  124's play notes are mostly about things that asked too often.
- **Another faction arriving onto a settled map.** Section 153's probe shows
  the Wandering Folk finishing with no cities and one advance in seven games
  of twelve, because they turn up where there is nowhere to go. That is a
  defect in what already exists, and adding to it is not a feature.
- **A second resource.** Food, shields, trade, gold and beakers already
  interact in ways nobody has fully measured. A fifth would not be measured
  either.

### 5. The structural thing, which is not a feature

Four separate sections have now found the same bug: **a mechanic the AI never
uses, because `chooseProduction` ranks on numbers the thing does not have.**
The Burrower-caste (125), the spy (136), the unseen agent (138), the reform
sites (152). Each was found by a probe, after shipping, and each fix is the
same standing want.

The general version is a `wants` list on the thing itself rather than a
branch in the chooser — a building or unit that declares *how many of me a
side should keep*, with the chooser reading it. That retires the class instead
of fixing the fifth instance. It is a field and a hook, and it is the one
piece of refactoring in this file I would argue for on its own merits.

---

## 155. Upgraded units, as an option — SHIPPED

> **Jeremy's three rulings, 2026-10-28.** The branch choice is **empire-wide
> and permanent**; units already built **upgrade in a friendly city for a
> fee**, which is the Civ2 idiom and not the cheaper new-builds-only I
> suggested; and the **Horde and Kingdom go first**, the three newer factions
> following, because their own balance is too fresh to layer an untested
> system on. Costs come from the bible as provisional, to be swept later.
>
> **Shipped so far.** Slice 1 (PR #165): the standing wants, which section 154
> argued for on its own merits and which this needs, since an AI that will not
> buy an upgrade makes the whole system invisible to a sweep. Slice 2 (this
> one): the thirty-six advances and thirty-six upgrade definitions as data,
> transcribed by script and guarded by a both-directions pairing test.
>
> **Slice 8** finishes the effects: **90 of 90**. Two of the last nine priced
> themselves in scales the game did not have -- exorcism was a boolean, reform
> was always the next turn -- so both became levers with the shipped game at
> one end, and a third card turned out to mean the opposite of what it said.
> See *Slice 8* below, and in particular the bug it found: **a reformed spirit
> had been losing its upgrade.**
>
> **Slice 5a** is the first of the effects: 13 of 36 do something,
> and the other 23 are listed in `tests/upgradeEffects.test.ts` with a reason
> each. See *Slice 5a, in detail* below, and in particular **the Archer**,
> which turns out not to be a ranged unit in this game at all.
>
> **Slice 4** is the mechanism: a unit carries an upgrade, the
> branch locks, and one already standing can be paid for. See *Slice 4, in
> detail* below. **Jeremy drew the sixteen outstanding sheets the same day**,
> so the art is 144/144 and counted by `art-present.test.ts` every run.
>
> **Slice 3** wired `art_src/unit upgrades/` into the pipeline:
> 36/36 idle sprites and 36/36 advance icons, 29/36 attack strips and 27/36
> weakened sheets, 128 new files and **nothing overwritten**. The attack and
> weakened passes needed only to be told where to look, since `split_variant`
> already reads `orc-veteran` the way it reads `ogre-quake`. The sprites and
> icons are **scanned rather than listed**, because `CREATURES` and
> `TECH_ICONS` are hand-maintained copies of `src/model/*.ts` and seventy-two
> more lines of that is the shape this project keeps getting caught by.
>
> Still undrawn after it: **7 attack strips and 9 weakened sheets**, listed by
> filename with their prompts under *Unit upgrades* in `ART_PROMPTS.md` --
> the sappers and ogres want attack strips, the ogres, Death Knights and
> dragons want weakened sheets, and the four Death Knight files key against
> green rather than magenta for the same reason the Heir did. The 13 files in
> `skeletal versions/` are raised-skeleton sprites for the Grave Knight's
> effect and wait for that rule.
>
> **And a renderer gap worth knowing before slice 4**: `attackFrames` takes a
> variant and falls back to the base sheet, but `hurtFrames` takes no variant
> at all, so an upgrade's weakened sheet cannot be reached by any code path
> today. Wiring it belongs with the mechanism.
>
> **The two things slice 2 found.** Adding the advances moved a late-game
> fixture *with the lever off*, because `knowsEverything` counted them and a
> side that had been omniscient silently stopped being — so there is a
> `techInPlay` now and gating lives in one place. And the ~210 upgrade art
> files have never been converted: `prepare_art.py` does not mention
> `art_src/unit upgrades/` at all. That is slice 3.

Jeremy's, with the design and the art already done: *"Upgraded Units Option
(similar to barbarians). I already have the full upgrade bible and assets."*

**"Similar to barbarians" is the important half.** Raiders are a checkbox on
the new-game screen, decided once and kept for the whole game, and they are
off by default in every measurement. This is asked for the same way, which
means the balance question is "does it work" rather than "does it move the
baseline" — the baseline is the box unticked.

### The design, as it stands

One **linear** upgrade per base unit, then **two mutually exclusive branches**
built on top of it. Twelve base units for the Horde and the Kingdom is 36
advances; the three newer factions have their own doc.

Sources, all four of them Jeremy's and all complete:

| file | what |
|---|---|
| `unit upgrades/unit_upgrades.md` | the orc/human design and sprite prompts |
| `unit upgrades/unit_upgrade_techs.md` | the 36 `TechDef` entries and icon prompts |
| `factions/unit_upgrades_new_factions.md` | Hivekin, Wandering Folk, Unbound |
| `factions/unit_upgrade_techs_new_factions.md` | their advances |

Art, already drawn — about **210 files**:

| folder | files |
|---|---|
| `unit upgrades/` | 36 sprites |
| `unit upgrades/attack animations/` | 30 |
| `unit upgrades/weakened state/` | 27 |
| `unit upgrades/tech updates/` | 36 advance icons |
| `unit upgrades/skeletal versions/` | 13 |
| `factions/hivekin/units/upgrades/` | 21 |
| `factions/wanderers/units/upgrades/` | 24 |
| `factions/unbound/units/upgrades/` | 18 |

Two copies of `unit_upgrades.md` exist and are **byte-identical**, so the
hazard in `art-src-old-rolls-win` does not apply here — but it is worth saying
which was read, as section 141 did.

### The question the bible itself raises, and the answer it did not see

`unit_upgrade_techs.md` flags it directly:

> *"Several of these upgrades are combat-rule changes that don't map to any
> existing `TechFlag`. The current flag enum is army-wide or global — none of
> it is unit-specific like these need to be. That likely means either new
> flags per-effect, or a different mechanism entirely (a per-unit perk list
> rather than a global flag). Worth resolving in code before wiring these."*

**The per-unit perk list already exists.** `src/model/perks.ts` is exactly
that mechanism, shipped, tested, and already carrying per-unit combat rules
(`bloodied`, `dug-in`, `better-part-of-valour`, `reputation`, `volatile`). The
bible is reaching for a thing the game has.

So the shape I would propose, before anything is built:

- An upgrade is a **perk granted on build**, not a new creature. The base
  creature keeps its id, its art is swapped by variant the way the Ogre's club
  variants already are, and `UNIT_TYPES` does not grow by 36 entries.
- The advance grants the perk's *availability*; the branch choice is a
  per-city or per-empire pick, which is a field.
- The 36 sprites become variant art on an existing id rather than 36 new
  creature ids with 36 new rows in every hand-maintained list this project has
  been caught by.

That last point is the one worth insisting on. **Thirty-six new creature ids
would be the largest single addition to every list in the game**, and sections
141, 144, 147 and 152 are all the same story about what that costs.

### What has to be decided before it is built

1. **Jeremy: is an upgrade a choice or a purchase?** The doc says "mutually
   exclusive branches", which is a choice — but it does not say *who* chooses,
   or whether a side that researched Branch A can ever field Branch B.
2. **Does an existing unit upgrade, or only a new one?** A game where
   researching an advance improves the army you already have is a very
   different game from one where it improves the next army.
3. **What the costs are.** The doc says outright: *"costs below are suggested
   starting points, not final balance."*
4. **Whether the three newer factions ship with it or follow.** Their own
   numbers are unmeasured as of section 152, and layering an untested system
   on an untested faction is two unknowns in one measurement.

### Why it is worth doing

It answers the thing I listed third in section 154: the only thing that
happens to a unit that survives is a rank. And it is the rare queue item where
**the design and the art are done and the code is the only part left** —
which, on this project's record, is the half that goes missing rather than the
half that goes wrong.

### Slice 4, in detail — the mechanism

**What a unit carries.** `Unit.upgrade?: string`, an `UPGRADES_BY_ID` key, not
a `UnitTypeId`: the creature keeps its own type and its row in every table,
and the upgrade is a variant of it the way `rank` is a fact about it. Optional,
so every save and fixture written before this loads as a unit that has not
been upgraded — which is every unit in a game with the box unticked.

**Where "empire-wide and permanent" actually lives.** In `researchableTechs`,
and nowhere else. Learning Branch A makes Branch B *unresearchable*, which is
the honest way for a game built on a tech tree to say a door has closed. No
new field on `Player`, so there is no second record of the decision that could
disagree with the books: the advance you took **is** the decision.

**And the trap that came with it, which is slice 2's trap in a new shape.**
Slice 2 added thirty-six advances and `knowsEverything` counted them, so a side
that had been omniscient silently stopped being and a fixture moved with the
lever off. The locked branch does the same thing from the other direction:
twelve of the thirty-six are doors an empire has shut itself, and counting
them would put `OMNISCIENCE` permanently out of reach in **every** game with
the box ticked — a rule nobody asked for that would fail nowhere. Both halves
are now one function, `techOpenTo`, and both callers read it.

**The fee.** `UPGRADES.fee` gold per shield of the creature's build cost,
through `handicapCost` so a level that makes building and studying dearer does
not leave a cheap back door. Two gold a shield is a first answer by argument:
an Orc for twenty, a Dragon for ninety, deliberately well under `rushCost`,
which charges two a shield *plus* a quadratic term and then doubles it from
cold. Improving what you have should beat replacing it, or nobody would ever
pay this. **Unswept**, like every first number in this project.

It also costs the rest of that unit's turn, the price `resupply` charges, which
is what stops a column upgrading itself mid-march.

**The two routes in.** Paid, in `upgrading.ts`: the unit stands in a city of
its own and goes back to the works. Free, in `city.ts`: a unit that has just
been built comes out as whatever the current model is. That split is Jeremy's
second ruling and it is the Civ2 idiom.

**A lever a player can set is new here.** `techInPlay` is asked about a
`TechDef` with no game in hand, so this cannot become a field on `GameState`
without threading state through thirty-seven call sites of
`researchableTechs`. So `settings.upgrades` is the record and `UPGRADES.enabled`
is the live copy, and `applyUpgrades` is the only thing that writes it —
called by `createGame` and by `deserialize`, so **opening a save is enough to
get its rules**. `createGame` takes the lever as the *default* rather than
clearing it, so a sweep that sets it in `control.ts` still gets the arm it
asked for. `UPGRADES` is in `LEVERS` from the day the mechanism landed, for
the reason section 160 gives: an arm that moves a lever the fingerprint cannot
see is refused as a duplicate.

**The renderer gap, closed.** `hurtFrames` had no variant parameter at all, so
after slice 3 the twenty-seven weakened sheets in `public/` could not be
reached by any code path. It takes one now, with the same fallback
`attackFrames` has. The idle sprite needed the same: `SpriteCache.unit` and
`resolveArt` are keyed by type *plus* variant, and a variant with no art of its
own wears the plain creature's.

**One thing genuinely given up, and it is worth naming.** The art convention
has a single variant slot, so an upgraded ogre carrying a fiery club swings
with its upgraded body and without the fire. The upgrade wins because it is
what the creature now *is* and shows standing still as well as mid-swing; the
club is one flourish on one animation. A combined
`ogre-brawler-fiery_attack.png` would be picked up with no code change if the
nine of them are ever drawn.

**The AI pays, and only when it costs nothing extra.** `upgradeArmy` takes
units that were *already standing still* — fortified or sentried, in a city of
their own — dearest first, three a turn, never below the gold reserve.
Upgrading something about to march is paying twice, and an AI that froze its
field army the turn an advance landed would be worse for the option.
`tests/upgrading.test.ts` asserts it actually fires, which is the lesson from
the Burrower-caste, the spy, the unseen agent and the reform sites: a mechanic
the AI never uses makes a sweep measure nothing.

### Slice 5a, in detail — the first thirteen effects

**The seam.** Five of the thirty-six blurbs are a flat modifier to a figure the
game already computes; the other thirty-one are rules. So `UpgradeDef.effect`
holds the flat ones as data and the rest are named checks -- `hasUpgrade(unit,
'orc-berserker')` -- in the subsystem that owns them, exactly as `hasPerk` is.
Trying to express all thirty-six as data would mean inventing a little
language, and the moment a table needs a predicate it has stopped being a table.

**The test this slice is really for.** An upgrade whose blurb promises
something and whose code does nothing is a card that lies, and **nothing else
in the suite would fail because of it**: the unit builds, the sprite loads, the
advance researches, the fee is paid, and the thing simply does not happen.
So `upgradeEffects.test.ts` insists each of the thirty-six is data, **or**
named in a file under `src/`, **or** declared unwired with a reason -- the
sources read through `import.meta.glob` with `?raw`, so "is it wired" is
answered by looking rather than by a second list somebody maintains. The two
halves check each other: if the grep always said yes, the stale-entry test
would name all twenty-three; if it always said no, the orphan test would name
the nine wired by rule.

**Wired (13).** Flat: `orc-guardian`, `knight-errant`, `mage-archmage`,
`archer-marksman`. By rule: `orc-berserker`, `orc-veteran`, `footman-veteran`,
`knight-vanguard`, `ogre-warlord`, `ogre-grinder`, `deathknight-dread`,
`paladin-templar`, `footman-shieldwall`.

**Two small things the game did not have.** `neighbours(state, unit, side)`,
because three auras all wanted adjacency and it had been computed inline
wherever it was needed -- two auras disagreeing about what "adjacent" means is
the quietest possible bug. And `Unit.fights`, because "after surviving 2
combats" means combats, where `xp` is awarded for razing a city, taking one,
and reading a spy's post.

**A guard worth remembering.** The flat bonus is added to the base beside
`drilled`, under a floor so a Dread Knight cannot switch a creature off. An
*unconditional* `Math.max(COWED.floor, ...)` there would have quietly raised
the attack of anything with a base below one -- in a game with the box
unticked, where none of this is supposed to happen. Guarded on the bonus being
non-zero.

### The Archer is not what the upgrade bible thought it was

The bible describes a Civ-style bowman. **This game's Archer has `range: 1`.**
What makes it "ranged" here is `firstStrikes: 1` -- section 11's free opening
blow. The only units with a real range are the Mage, the catapult, the
ballista, the Bloat-caste, the Cairn and the Collector.

So of its three lines:

- `archer-marksman` -- *"+2 attack, but loses the 'not struck back'
  protection"* -- **ports exactly**, and better than it reads: the protection
  it gives up *is* the first strike. Wired, both halves together, because the
  +2 on its own is a free bonus.
- `archer-longbow` -- *"range increases to 3"* -- **is a design call, not a
  wiring one.** +1 contradicts the card; a floor at 3 would give the Archer a
  longer reach than the Mage, which is a balance change dressed as a port.
  Left for Jeremy.
- `archer-volley` -- *"any unit in range regardless of intervening units"* --
  means nothing at range 1.

`mage-archmage` says the same words as `archer-longbow` and **does** get the
+1, because the Mage's base really is 2 and 2+1 really is 3.

### Who the Grave Knight can raise (Jeremy, 2026-10-29)

Settled before the rule exists, because it is the question that decides which
art is worth drawing. **The obvious reading -- anything it kills -- is wrong
in six ways**, and they are rules in `src/model/raising.ts` rather than a list
of ids, because the roster is eighty creatures and growing.

**The Unbound are banished instead.** A Grave Knight that kills one ends it
for good -- no dispersal, no reform -- and raises something that was already
in the ground from long before any of this. One sprite rather than nine, no
reference image, and the better joke: it cannot make a skeleton out of a
ghost, so it digs one up. Prompt in `ART_PROMPTS.md`.

And five exclusions: **no boats**, **no spies**, **no sappers** (it went off
when it died), **no machinery**, and **not the Hive's Grub, Princess or
Queen**.

**The Bloat-caste is the exception to the machinery rule, and the reason the
rule could not be structural.** All six siege creatures share `silhouette:
'engine'`, which is a drawing hint that says nothing about biology -- the
Bloat-caste is a bloated insect that walks up and bursts. So it is a named
exception with a test that makes anybody adding a seventh siege creature
decide which kind it is rather than inherit an answer.

That leaves **45 creatures**: 13 Horde, 13 Kingdom, 9 Hivekin, 10 Wandering
Folk. One sheet per creature, not per group size.

**Four filenames in `skeletal versions/` do not resolve against the roster**
and are Jeremy's to name: `dwarf mystic`, `gnome`, and the pair
`soldier_spitter` / `worker_fodder`, which look like one sheet covering two
castes and which the pipeline has no convention for.

### The second batch: six more, and the number that had fifteen homes

**`knight-lance`**, the only upgrade in the thirty-six whose effect depends on
*what it is fighting* -- hence a second parameter on `firstStrikesOf` that
every other caller omits. "Cavalry-type" is `isMounted`, which the Long Vigil
already defined.

**`mage-battle` and `paladin-warden`** landed together, as the unwired note
said they should: one sentence between them, asked at each of the two places
in `abilities.ts` that spend the turn.

**`footman-sergeant`**, where *"the first point of damage each combat"* turned
out to be the interesting half. `applyDamage` has no idea which fight it is
in, so the reprieve is worked out once at the top of `resolveCombat` and spent
by the first blow that lands -- a closure rather than a flag on the unit,
because it belongs to that combat and nothing outside it should see it.

**`sapper-deep`**, one line, now that the blast has a radius at all.

**And `troll-brute`, which was the cheapest-looking and was not cheap.** `+2
HP` needed `maxHp(unit)`, because `unitType(u.type).hp` was written out in
**about fifteen places** and every one meant the same thing: a heal ceiling, a
split threshold, a drain limit, the scale damage is measured against, the
share of a group still standing, the point at which a sprite starts looking
hurt. A Brute at full health has to read as full health to every one of them
or it is permanently one heal short of itself.

The helper lives in `model/units.ts` rather than with the other upgrade rules,
because `headcount` and `aliveCount` need it and nothing in `model/` may reach
into `sim/`. `upgrades.ts` imports only types, so it costs no cycle.

**`ogre-brawler`** catches one bystander on the backswing -- the nearest to
the attacker, off the damage actually dealt rather than off the ogre's
strength, so a swing that barely landed barely splashes. One, not all of them:
an ogre that hit everything standing near its target would be a sapper.

### `mage-warden`, which took three readings and taught us something

**The bible's version is a no-op, and that was measured rather than argued.**
*"First strike against this unit deals reduced damage"*: `damagePerRound` is
`max(1, round(maxHp / 15))`, so a free blow is **one hit point for
seventy-eight of the game's eighty-one creatures**, and half of one is one. A
mage, which is the creature that gets this upgrade, saves nothing at all. It
was wired, tested and green before anybody asked what it was worth, which is
exactly the card-that-lies the completeness test exists to catch.

**Jeremy's answer, 2026-10-30:** half the damage from *any* attack, and no
free first strike against it at all. The first-strike half is one line in
`firstStrikesOf` and works perfectly.

**And the damage half ran into the same wall, one level down.** Of the 6561
creature matchups in this game, **6084 deal exactly one point a round**, and
`Math.round(1 * 0.5)` is 1. A percentage cannot halve an indivisible blow, so
a 50% resistance is rounded away in ninety-three per cent of fights.

So the ward is paid two ways, and the seam is deliberate:

- **`resistance`**, which `applyDamage` consults, halves anything big enough
  to halve -- a blast, a dragon's breath, a militia. Burning is not an attack
  and takes its health directly, so it is untouched, which is right.
- **In `resolveCombat`**, every second blow that the percentage *failed* to
  reduce is shrugged off whole. Half the blows is half the damage when a blow
  is indivisible. Guarded on the percentage having failed, so nothing is
  halved twice.

**The general lesson is worth more than the upgrade.** This game's damage
granularity is one point for almost every exchange, so *any* percentage
reduction is a coin that lands on "nothing" unless it exceeds 50%. Three
upgrades in this bible are written as percentages; the next one wants this
checked before it is believed.

### The third batch: the axethrower, a blessing, and a dragon that aims

**The axethrower's three were one mechanism**, as the unwired list had said.
`axethrower-twin` forced `Unit.axesThrown` to exist: `disarmed` is a boolean,
and for a creature with one axe a boolean and a count are the same thing,
which is why nothing noticed until there were two. `axethrower-retriever`
rolls *before* the countdown rather than instead of it, so an unlucky
Retriever still gets its axe back the slow way and is never worse off than an
ordinary thrower.

**`axethrower-heavy` needed a new reading**, the third of those. *"Thrown
strikes ignore 1 point of target defense"*, and in this engine a thrown strike
does not consult defence at all -- the free opening blow deals
`damagePerRound`, which is a function of health. The nearest true sentence is
about the fight the throw opens, so a Heavy Thrower's target holds the line
one point worse, read in `defenseStrength`, which already takes the attacker
for the sake of siege engines.

**`paladin-champion`** brought the game its first condition applied by an
upgrade rather than a spell: `blessed`, worth a point of defence for a turn.
Applied even to somebody already at full health, because a Champion standing
over the unhurt is still worth standing next to, and that is the half of it
that makes it more than a bigger heal.

**`dragon-wyrm`** stops the breath at its own front rank. It still carries on
-- that is the whole mechanic -- it simply stops cooking orcs.

### And a fourth thing the engine would not do

**`troll-bonebreaker` was built, wired and deleted again.** *"Attacks reduce
target's defense by 1 for 2 turns"* needs the target to still be standing, and
a probe over **2160 melee fights found not one that left both sides alive**.
`resolveCombat` runs until somebody dies; the one exception is a withdrawal
perk that did not fire a single time in that sample. The `broken` status went
in and came straight back out with it.

Two readings would work, and the choice is Jeremy's: apply it at the *start*
of the fight, which makes it `axethrower-heavy` under another name, or make it
an aura on adjacent enemies like `deathknight-dread`.

**That is now four upgrades whose wording describes a different game** -- the
Archer's range, the orc's movement point, the Warden's percentage and this.
All four were found by measuring rather than reading, and three of them only
after they had been written and were passing their tests.

### The fourth batch, and a fifth thing the engine would not do

**`sapper-cadre`** -- one of a pair does not take the other with it, which is
the whole point of being allowed to stand together. Everything else is still
caught, and a blast still does not chain.

**`troll-regen`**, where the rate was the whole question. A blow in this game
is one point and lands about half the time, so a troll takes roughly half a
point a round -- **anything faster than one point every two rounds is a troll
that cannot be killed**. One in four is a quarter of a point a round. The
number is invented, and that arithmetic is why it is not larger.

Its test measures **rounds, not health**: a troll loses to a footman either
way, and two corpses have the same health. What the knitting buys is time --
thirty rounds against twenty-four.

**`dragon-elder` cannot be wired, and this one is structural.** *"Flying over
enemy cities costs double movement"*, and in this game **no unit may enter an
enemy city tile by pathing at all**: `costFnFor` returns null for every one of
them, flier included, because enemy ground is taken by attacking and never by
walking over. The drawback describes a manoeuvre the game has no rule for, and
wiring the breath half alone would hand the Horde a free buff -- the
`archer-marksman` hazard, where a pair must land together or the upgrade is a
bonus with no price.

**And a miss of mine, found on the way.** The `maxHp` refactor left six sites
still reading `type.hp` -- including the regeneration ceiling, so a Troll
Brute would have healed two short of its own maximum for ever. Also the health
bar, the sidebar's `12 / 15`, the AI's retreat threshold and the recruiting
discount. All six read `maxHp` now.

### Jeremy's three rulings, 2026-10-30

All three lines had been written as something this engine cannot do, and all
three were found by measuring rather than reading.

**`archer-volley`** -- *"any unit in range regardless of intervening units"*,
at range 1. What an Archer has instead of range is the free opening blow, so a
Volley Archer gets **two of them**.

**`troll-bonebreaker`** -- the lasting debuff that could never land, since no
melee fight leaves a survivor. Applied **during the fight** instead, where the
bone actually breaks. It shares `piercesDefence` with `axethrower-heavy`,
which is the cost of this reading and was the stated trade-off.

**`dragon-elder`** -- keep the stronger breath, pay for it somewhere the game
can express. An Elder Dragon is a **slower** dragon, which is also what
"circling to line up the shot" should look like. Four movement points, so one
off is a real price rather than the standstill `orc-guardian` would have been.

### The last two

**`dragon-rider` came in through the door that was already there.** Every
piece of the cargo machinery -- `cargo`, `board`, `unload`, `landingTiles`,
`refreshCargo` -- worked on anything with a hold and only ever asked `sails`,
because until now a ship was the only thing that had one. So the dragon is
let in through the same door rather than given a second one: `carrier()` is
`sails || ridesAlong`, and `roomAboard` counts `seatsOn` instead of the
type's own `carries`. Two log lines had to learn the difference, because a
passenger set down by a dragon does not *wade* ashore and does not *go down
with the ship*.

A dragon will not carry another flier, which is the upgrade's own words --
"one ground unit" -- and also stops two dragons giving each other lifts.

**`sapper-tunnel` is one crossing of water**, which is the only ground
impassable to a sapper in this game: mountains cost three and cross fine. A
sapper going under a lake, once.

**And it is deliberately invisible to the pathfinder.** A one-use pass and a
route planner do not mix -- `costFnFor` would happily lay out a five-tile sea
crossing on a budget of one, and the march would strand halfway. So only
`tryStep` knows about it: a goto is never routed through water, the step has
to be taken by hand, and the pass is spent the moment it is taken rather than
when it is finished with.

### The Orcpedia: a fold on every creature's card

Jeremy asked for this once the effects were in, and he was right that the
bullet was not enough. It named the three and stopped. A player choosing a
branch wants to know what each one *does* and which advance buys it, and the
only place that existed was the tech tree, one card at a time, with no way to
see the pair side by side.

So each creature's card carries a `<details>` fold: the linear upgrade, then
*"and then **one** of these, for the whole empire, for good"*, then the two
branches -- each with its advance, its blurb and its joke. Read off
`upgradesFor`, so a card can never describe an upgrade the game does not
offer. Shut by default, because three rows on twelve creatures is thirty-six
rows of small print in front of somebody who came to compare two attacks.

**The bullet came out.** The fold's own summary says what the bullet said;
two sentences of one fact on one card is one too many.

**Each row carries its own sprite**, which costs nothing to find: the sprite
*is* the id, which is the whole reason these are variants rather than
thirty-six new creatures. Dropped on error rather than replaced with a
procedural placeholder, because `placeholderFor` wants a real `UnitTypeId`
and an upgrade is deliberately not one.

**And a colour bug that no test could have caught.** The upgrade's name was
given `color: var(--ink)` on the reasoning that `--ink` is the text colour.
It is not: it is `#12100c`, the dark ink for *light* surfaces, and on a card
over a dark panel all three names rendered invisible -- while the DOM
insisted each was sixty-odd pixels wide, present and `visibility: visible`.
Only looking at the thing found it. It inherits its colour now, as
`.pedia-name` above it does.

**And it caught an old fragility on the way in.** The group-size ladder was
spliced into the finished card with a `.replace` that matched its last two
closing divs -- which worked exactly as long as the card ended in two closing
divs. The fold added some of its own, and the ladder landed **inside** it: a
player would have found "group sizes" by expanding a list of upgrades. It is
passed into `unitCard` now rather than spliced onto the end of it.

### Slice 6: the three newer factions, as data and art

Jeremy held the merge for this, and he was right to: thirty-six upgrades for
two sides and none for the other three is not a game anybody should tick a box
on. **54 upgrades and 54 advances**, which takes the five sides to 21 / 15 /
18 / 21 / 15 across thirty families.

Six, seven and five families rather than twelve each, because the second
bible's own *"Skipped on purpose"* section leaves out the workers, the spies,
the naval transports, the siege attackers and the one-of-a-kinds -- and the
Burrower and the Mystic, which already had upgrades from sections 125 and 150.

**Transcribed by script, as slice 2 was**, and every structural guard that
slice wrote passed untouched: both-directions pairing, unique ids, real base
creatures, advances that root in the tree, linear before branches. Only two
hard-coded counts needed changing, which is the test suite doing exactly what
it was built for.

### Two families had to be renamed

The bible calls them `skirmisher-*` and `brute-*`. **Both of those names are
wild orc raiders in this game** -- the Wandering Folk's are `wf-skirmisher`
and `wf-brute` precisely because the raiders got there first. The renderer
takes a creature off the front of an upgrade id, so `skirmisher-paid` would
have put a mercenary in a raider's sprite.

They are `wf-skirmisher-*` and `wf-brute-*`, and the advances are renamed with
them so the bible's *"the tech id equals the unit id it grants"* still holds.

### The art needed no pipeline change

Filed alongside the Horde's and the Kingdom's in `art_src/unit upgrades/`
rather than under each faction. The upgrades are a cross-faction system and
that tree is already scanned by name -- `process_upgrade_art` for the sprites
and the advance icons, `EXTRA_SOURCE_DIRS` for the attack strips and the
weakened sheets -- so filing them there is the whole of the wiring. Ninety
upgrades' art in one place also beats thirty-six in one and fifty-four in
three.

**54 sprites, 54 attack strips, 54 advance icons, 53 of 54 weakened sheets.**

Three files would have been skipped silently for their names, and each was
taken on purpose rather than left to make the count quietly short:
`fodder-swarm swarm.jpg` (suffixed for the wrong thing), `slinger-quiver
attack (extra hands).jpg` (a parenthesised roll with no plain sibling), and
`yaksha-posted -- remove drop.jpg` -- **which is a note to Jeremy rather than
a filename**, and the icon may still have the drop he meant to remove.

`warband-sergeant weakened` is the one sheet in the drop that was never drawn.

### And a convention that broke the completeness test

Every one of the fifty-four read as **already wired**, because the second
bible's convention is that the advance id *equals* the upgrade id --
`fodder-hardened` is both -- so `techs.ts` mentions all fifty-four and the
grep counted a declaration as a use.

The Horde's and the Kingdom's had hidden this: their advances are named for
the joke rather than the unit, so `orc-veteran` and `doing-this-before` are
different strings and a declaration could never look like a use. `techs.ts`
joins `upgrades.ts` in the declarations list.

### Slice 8: the last nine, and two systems that had to grow a dial

**All ninety upgrades now do everything their card says.** The last of them
needed a ruling rather than a rule; it is at the bottom of this entry.

The nine that were outstanding split cleanly into three that were ordinary
wiring and **six that priced themselves in units the game did not have**. Four
of those six are the Hive Warden's and the Revenant's, and between them they
named two scales that did not exist:

- *"Exorcism strength +1"* and *"+3"*, on a system where `exorcises()` was a
  **boolean**. There was no strength to add to. A unit either sent a spirit
  back or it did not.
- *"Reforms in 1 turn instead of 2"*, on a system where reform was
  `s.turn < state.turn` -- always the next turn. There was no 2 to improve on.

Jeremy's ruling of 2026-11-02 was to **build the scales rather than drop the
cards**, and both come with the same safeguard: each is a lever whose *old end
is the shipped game*. `EXORCISM.chance = 1` is section 150 exactly, and
`REFORM.turns = 1` is section 152 exactly. That matters more than usual here,
because these are the only two changes in ninety upgrades that alter what a
unit with **no upgrade at all** does, and both touch the Unbound's core rule.
Neither new number is measured: an exorcist now lands it three times in four,
and a Warden buys that back.

### Making a dial out of a boolean found three things, none of them the dial

**A reformed spirit had been losing its upgrade.** `Scattered` carried `type`
and `rank`, and the comment on `rank` says *"a spirit that reforms has not
forgotten"* -- it did forget. Two gold of a permanent, empire-wide choice was
being quietly refunded by dying. Found only because both Revenant upgrades are
*about* reforming, so the thing that reforms needed to know which upgrade it
held. Fixed, and the Orcpedia now says so out loud.

**A read-only query would have rolled the dice.** `exorcistsOf` is what the
advisor panel counts exorcists with, and it filtered on `exorcises` -- which
now consumes randomness. A panel repaint would have moved the game's random
stream. Split into `isExorcist`, the capability question, which is also the
question an advisor was actually asking. The pair to watch for next time any
predicate in this engine learns to roll.

**Six shipped tests asserted the old certainty**, and one in four runs would
have failed. They are about the *ladder* -- that an exorcist's kill is the rung
where a spirit simply dies -- not about the odds, so they now pin the lever at
one and say why in a helper. A test that drifts into testing a probability it
did not mean to test is worse than no test.

### Four cards were describing a different game, and now do not

`warden-tempered` promised "exorcism strength +1" in a unit nobody can read;
`warden-purging` promised that spirits "cannot reform on the tile", which read
literally was **already true** -- nothing reforms on an occupied tile, and an
enemy standing in your city has taken it. `warden-anchored`'s *"the tile it
holds cannot be entered"* was the same sentence again: one unit to a tile, so
nobody enters anybody's. That is the **third and fourth** clause in this bible
to describe something the game already does, after the Yaksha's two.

Both are read as **ground held rather than a tile occupied**, which is the
reading Jeremy already gave the Immovable Yaksha, and the Purging one as
**adjacency**, which is the reading he already gave "stack". So a Purging
Warden camped outside a town shuts the doorway -- the closest thing in this
game to besieging a mechanic -- and an Anchored Warden closes the ground
around it **to spirits only**, leaving everybody else to walk past.

And `revenant-insistent` promised *"+2 attack when reformed"* while carrying
**no effect data at all**. "When reformed" was unaskable until this slice
taught reform to carry the upgrade home; now the spirit also carries a
`reformed` flag, so an Insistent Revenant bought this morning gets nothing and
one that has already been put down once comes back cross about it. It is the
only upgrade in ninety that is worth more the worse the war has gone, which is
the right card for that faction to have.

`revenant-settled`'s *"reforms at +1 HP"* got the opposite treatment: a spirit
reforms at **full** HP, so a bonus paid on reform is paid into a unit that is
already full. It is +1 HP flatly, and the card says that, because a card
promising a condition the game has not got is worse than a smaller card.

### Three fixtures moved, and the cause was not in this section at all

The three six-player games diverged wholesale -- eighteen cities became twenty,
production differs everywhere -- which means the random stream forked early
rather than anything changing locally. Four candidates, all of them mine, so
the paths were **instrumented rather than reasoned about**, which is the
section 147 lesson and took one 24-second run:

> `regrow=0 regrowDiffers=0 zeroWinner=2 zeroWinnerDestroyed=1 cling=0 burst=0`

`bonebound-regrowing`, `revenant-clinging` and `fodder-burst` never fire in
these games at all. The mover is the fourth, and it is **not an upgrade**:

**Twice in these three games an attacker won its fight and finished at nought
hit points or below. Once, it was left standing on the board.** The other had
already been removed by a blast, which is the one case `movement.ts` had a
branch for.

That is a bug the game has had since **section 11**, when losing stopped
meaning dying. `resolveCombat` decides `attackerWon` from the defender's
health, and nothing then asked after the winner's: an attacker that traded its
last point for the kill was reported as the victor, kept its tile, and sat
there on nought for the rest of the game -- unkillable, since every death path
in this engine runs through `destroyUnit` and nothing was calling it, and
invisible, since the renderer draws whatever is in `state.units`.

`fodder-burst` is what found it. Wiring *"it was always going to come apart"*
meant asking what happens to a winner that a corpse finishes off, which is a
question nobody had asked of the ordinary case either. The fix is in the
ordinary case and asks about the **health rather than the cause**, so the next
thing that kills a winner after its own fight needs no third clause.

So the fixture movement is a **correction, not a regression**: one unit that
should have been dead for a hundred and forty sections is dead, and three
long games play out differently from the turn it dies. Worth saying plainly
because a fixture diff this large normally means something went wrong, and
here the diff is the evidence it went right.

### And then the probe said both dials have nothing to turn

With only the two new levers in the tree -- before the zero-health winner above
was fixed -- the fixtures came back **byte-identical**, which looked like a
clean result and is not one. An exorcist's kill now draws a random number, so a
single one in two hundred turns of six-player play would have shifted the
stream. Unmoved fixtures therefore say **the rule never fired**.

So `tools/unboundprobe.run.test.ts`, twelve games, as it ships:

> `scattered 0.0 a game, gathered again 0.0, lost 0.8`
> `ever had somewhere to gather: 12/12, first on turn 43`

Read against the figure recorded in section 152 above -- `0/12` sites and the
same `0.0` scattered -- **half of that has been fixed and the half that
matters has not.** The standing want works: every game now raises a doorway,
and raises it by turn 43. And in twelve games **not one spirit scattered with
a doorway open**, while 0.8 a game came apart with nowhere to go.

**What that is and is not evidence of**, because this is a rare-event count and
section 147 is a memory about exactly this. The per-seed rows show the losses
in four games of the twelve -- 3, 4, 2 and 1 -- so the whole sample is about
**ten spirit deaths**, not hundreds. Nought of ten is consistent with the
doorway being open at the moment of death as often as a quarter of the time;
it does not establish *never*. What it does establish is the thing this slice
needed to know and is not a probability at all: **both new levers had zero
opportunities to act in twelve games.** A dial needs one event to turn it, and
there were none.

The cause is in `reformSites` and has been all along: *"a Retrieval Circle only
works while nothing stands in its city, and this AI keeps a garrison in every
city."* The comment on `DISPERSAL.aiWants` says exactly that and was written
about a *different* failure -- the want would have measured zero usable sites
and laid circles forever. It is the same sentence from the other end: the site
is usable at some point in every game, and never at the moment a spirit dies.

**Which means neither of this slice's two levers can be measured yet, and
neither is a balance risk today.** An exorcism roll needs an exorcist beating
a spirit that would otherwise have scattered; a reform delay needs something in
the scattered list. Both are at zero. Sweeping `EXORCISM.chance` or
`REFORM.turns` now would be measuring noise against noise, which section 152
already said of `failBase` for the same reason.

The fix is not in this section, and it is one of two things, neither measured:

- **Keep the Circle town clear.** Teach the AI that a city with a Circle and
  no Totem is a doorway rather than a barracks. Cheapest, and it makes the
  building's awkwardness a decision the AI actually takes, which was the point
  of there being two buildings.
- **Get the Totem earlier.** The Totem has no empty-city condition, so an
  Unbound empire that reaches one has the mechanic unconditionally. A research
  priority rather than an AI rule.

Worth noting what this does *not* say: the faction is not broken, and nothing
here is a regression. They have been playing as "an ordinary army that is
slightly better at scouting" since section 152, which is the arm that bible
deliberately made measurable. This slice did not change that and could not
have; it only made it visible by giving the rule a dial and watching the dial
not move.

### The ninetieth, and the card meant the opposite of what it said

`revenant-clinging` was *"+3 defence; cannot be dispersed by non-Warden attacks
while defending a city"* -- and for this faction **dispersal is how a unit
survives**, so a Revenant that cannot be dispersed is a Revenant that dies
instead. As written it was a penalty with a defence bonus stapled to it.

**Jeremy's ruling, 2026-11-02: flip it.** Holding one of its own cities, a
Clinging Revenant cannot be *destroyed* -- everything scatters it instead,
exorcist or not.

Flipping it also turns out to be the only reading with anything in it, which is
worth recording because the literal one looked wireable. An ordinary attack
*already* only scatters a spirit, so "cannot be dispersed by non-Warden
attacks" was describing the behaviour the faction already had; the clause can
only be about the three things that genuinely end one, and those are the
exorcists, the Grave Knight's banishment, and having nowhere to gather.

So the Warden exception is doing real work rather than flavour: it is the one
unit in ninety upgrades that can still end it indoors, and a **Purging
Warden** beside the town shuts the doorway it would gather through. The two
halves of this slice turn out to be each other's answer, which was not
designed and is the nicest thing about it.

Two limits keep it off the faction's own forbidden word, *"impossible to
kill"*: it works **only in a city of its own**, so the answer is to not fight
it indoors, and it still needs **somewhere to gather**, so an Unbound player
with no site has bought three points of defence and an interesting death.

### Slice 7: the new factions' effects, and a third category

**66 of 90 upgrades now do everything their card says**, up from 36. The flat
half of every one is data -- 50 defs carry an `effect` -- and the rules reuse
the seams slice 5 opened, which is most of why 54 more effects was a smaller
job than the first 36 were.

**The completeness test grew a third list, and that is an admission.** It can
tell whether an upgrade is *mentioned* anywhere; it cannot tell whether what
it does is *all* its card promises. A Carapace Soldier really is three points
harder to kill and does not yet mind rough ground. So `PART_WIRED` names the
nineteen whose number is in and whose rule is not, each with the missing
clause, beside the five with no effect at all. Both are counted, so neither
can grow quietly.

### Jeremy's four rulings, 2026-11-02

**"Stack" means adjacent**, because this game is one unit to a tile and says
so out loud. One ruling covered four upgrades.

**Extra attacks became extra opening blows** -- and that list grew to *five*.
The Spitter and the Slinger have `range: 1` exactly as the Archer does, so
three more "+1 range" clauses described nothing. Jeremy had already ruled that
shape twice for the Archer, both times the same way, so it was applied by
precedent rather than asked a third time. `OPENS_TWICE` is the record of which
five took the reading and why.

**The Reckoner** counts who has come for it this turn and charges everyone
after the first, since every defender already fights back every time.

**The Rearguard is now the only thing in the game that carries the
withdrawal.** `better-part-of-valour` has existed since section 11 and fired
**zero times in 2160 fights** because nothing had it. A mercenary paid to go
last is the right owner, and this makes a dead rule live rather than adding a
second beside it.

### The zone of control, which is the one with reach

`yaksha-immovable` is the only upgrade in ninety whose effect touches units
other than its own, so two deliberate limits:

- **Asked in `tryStep`, not the pathfinder.** A planner that knew about it
  would thread around one and look clairvoyant; one that did not would strand
  a march against it. The same trade `sapper-tunnel` makes.
- **It never closes a city tile.** A rule that can strand a unit in its own
  town is a bug wearing a mechanic's coat.

Fixtures unmoved, which is the check that matters for a movement rule.

### Thirty-six of thirty-six

The unwired list is empty, which is the state it should normally be in.

**That cost the completeness test half its guard**, and it is worth knowing
why. While something was on the list the two halves checked each other: a
grep that always said yes made the stale-entry test name everything, and one
that always said no made the orphan test do it. With the list empty the
stale-entry test is vacuous and the orphan test is alone -- so a grep that
had quietly broken would pass it having checked nothing. There is a canary
now: an id that is certainly nowhere must be reported as nowhere.

And the two Death Knight lines, which are **built**: see below.

### The Grave Knight, built

Jeremy's two answers, 2026-10-30:

1. **A raised copy has half the original's numbers** -- attack, defence and
   health all halved. "Copy" then means something: raising a dragon is worth
   more than raising a peon, and it needs no second table of stats. The known
   risk is that half a dragon is still a serious unit; if that plays badly the
   fix is a cap, which was the option not taken.
2. **The ancient skeleton is a new creature, never buildable.** One new id in
   `UNIT_TYPES`, Horde faction, unlocked by no advance, so no city can ever
   build one and it still gets a proper Orcpedia card. Cost: one more entry in
   every hand-maintained list, which is this project's least favourite kind of
   cost and was judged worth it here.

My defaults for the rest, all provisional and all for a sweep to decide:

| | |
|---|---|
| lifespan of a raised copy | 3 turns |
| chance on a kill | 1 in 3 |
| Soul-Bound drain | 1 HP a turn per live skeleton |

And four rulings that are not numbers:

- **Only kills the Grave Knight makes itself, in combat, raise anything.** Not
  a blast, not a dragon's breath, not a militia. Otherwise a sapper going up
  next to one would populate a graveyard.
- A raised skeleton has **no upkeep, counts for no score, and cannot take a
  city**. It is a few turns of help, not an empire.
- **No cap on Soul-Bound skeletons.** The drain is the cap, and that is the
  joke the flavour text makes -- *the pyramid scheme finally has overhead*.
- The Unbound are **banished** rather than copied, which means `scatters()`
  has to answer `false` when the killer is a Grave Knight -- the same seam
  `exorcises` already uses, which is why that rule is cheap.

### What building it turned up

**Two of the four rulings were already true and needed no code.** Score counts
population, advances and buildings and has never counted units at all; and
`spawnUnit` leaves `homeCity` null, so a raised skeleton is a free unit that
no city supports. Worth checking rather than assuming -- the alternative was
two rules enforcing something nothing was doing.

**The third needed a refusal rather than a silence.** A raised skeleton
walking onto a town is *blocked*, with a reason, rather than quietly failing:
a Soul-Bound Knight whose skeletons never expire would otherwise have a free
standing army that conquers, which is a long way past "a weak skeletal copy".

**And the halving lives in three places, not one.** `maxHp` in the model,
because `headcount` needs it; attack and defence in `combat.ts`, read straight
off `unit.raised` rather than through `sim/raising` -- that module imports the
mover, which imports combat, and `RAISED` is model data with no such problem.

**The one thing only a test would have caught**: the fixture needs the hardest
difficulty, because every other level staggers the latecomers and at turn one
there is no Unbound seat on the board to banish.

### And the one thing only the fixtures caught

The Ancient Skeleton shipped with `cost: 20` and no `wild`, on the reasoning
that a nominal cost keeps disband refunds and the AI's sense of worth sane.
**Three rosters in this game select by faction and a few stats, not by "could
a city ever build this"**: the ruins' old garrison, a spy's plausible
disguise, and the Unbound's roster. So ruins began handing out Ancient
Skeletons from turn one -- **with the upgrade lever off** -- and the whole
game played out differently.

Every test passed. Three fixtures moved, same seed and a diverged `rngState`,
which is the only place it showed.

The fix is to model it the way this game already models a creature a rule
produces: **`wild: true` and `cost: 0`**, exactly like the raiders and the
Sunken Legion. It is the zero cost that does the work -- `oldGarrison` filters
on `cost >= starterUnit.cost`, so a nominal price walks straight in while
`wild` alone does not stop it. Priced at nothing it falls out of all three by
the same rule that already excludes every other rule-produced creature, rather
than by three exclusions somebody has to remember.

### The sprite naming, decided with the rule rather than ahead of it

One mapping for `art_src/unit upgrades/skeletal versions/`, with no special
cases: **`<name> skeleton.jpg` becomes `<name>-skeleton.png`**.

So `orc skeleton.jpg` is the variant sprite an upgraded orc's corpse wears,
reached by `artVariant` exactly as the upgrades are; and `ancient
skeleton.jpg` becomes `ancient-skeleton.png`, which is also the new creature's
id. The two cases fall out of one rule rather than needing a branch, which is
why it was worth waiting for the rule to decide it.

**And a name may carry two creatures.** `soldier_spitter skeleton.jpg` writes
both `soldier-skeleton.png` and `spitter-skeleton.png` -- Jeremy's call on
2026-11-01, that two castes close enough to share a drawing should share one
rather than cost a second generation. The underscore is the join, and it is
the only place in this pipeline that means anything.

Files whose names match no creature -- `dwarf mystic`, `gnome` -- convert to
sprites nothing asks for, which is harmless: `art-present.test.ts` checks what
the model wants, not what the folder holds.

**23 of the 45 raisable creatures have a sheet.** The rest wear their living
sprite, which is the usual harmless-but-wrong, so the count is a control in
the suite rather than a line here.

**Still nothing swept.** Every number slice 5a invented is in one object per
rule at the foot of `upgradeEffects.ts`. A sweep now would compare a game with
upgrades against a game where two thirds of them are inert.

### Both questions answered (Jeremy, 2026-10-29)

**The Longbow looses twice.** The bible's longer reach could not be range --
this game's Archer has `range: 1` and its bow *is* the free opening shot -- so
it is read as **twice**: it looses, is answered, and looses again, all before
the fight proper. Hung off the free shot rather than standing alone, so it
nets against another first-striker the way section 11 says every first strike
does; two archers still cancel.

**The Guardian moves one tile every two turns**, rather than taking a flat -1
it could not afford. Every Guardian steps on the same turns, which is
predictable to play against and, for a creature whose joke is that it has
finally learned to wait, rather the point.

**And in exchange it can Cover.** A turn spent standing in front of an
adjacent unit -- including one inside a city -- so that whatever comes for
them meets the Guardian instead: its defence, its health, its death. The one
thing it can do on a turn it cannot move, which is half of what makes the
slower pace bearable.

The substitution is in `movement.ts`, before the fight rather than inside
`resolveCombat`, because everything downstream reads the defender for the
logs, the experience, the bounty and `destroyUnit`. **It works because the
attacker does not advance onto the tile it attacked** in this game, so a
defender standing somewhere else costs the geometry nothing. Melee only: a
ranged strike goes through `abilities.ts` and does not consult it, which is a
gap rather than a decision.

Cover took the key **Y**, not C, because C centres the view and one unit type
in eighty should not take a universal key away. The single-letter ability
space is nearly full and the next one will want a better answer.

### And a weakness in how the fixtures protect us

`tests/fixtures.test.ts` **writes** the `.w2c` files rather than comparing
them, so a change that moves the game makes the suite rewrite its own oracle
and pass. The Queen bug above was caught by `git diff --stat fixtures/` and
not by any test. The signal is the diff; somebody has to look at it.

**And "the fixture moved" has two very different meanings**, which cost an
hour here. The Queen bug changed `seed` from 71 to 75: the late fixtures
search a fixed list of seeds for one where both empires are still standing at
turn 299, so a different seed means the *game* moved. Slice 5a's remaining
diff is `fights` appearing on 20 units of 118, with the same seed, the same
`rngState` and every other field identical: that is the save format carrying
one more fact, not the game changing.

So diff field by field before concluding anything. Bisecting by "does the file
match HEAD" is a trap, because removing the write also removes the field --
which looks exactly like fixing a behaviour change and is not.

### What slice 4 did not do

**No upgrade has an effect yet.** All thirty-six blurbs describe one and none
of them is wired; a Berserker is an Orc with a different sprite and a different
name. That is slice 5, and it is the slice where the numbers start to matter.

**Nothing has been swept.** The fee, the AI's three-a-turn, and the whole
question of whether the system is worth having are all unmeasured, and must
stay so until the effects exist — an arm measured now would compare a game
with upgrades against a game with upgrades that do nothing.

**The Advances pane is still a list, not topics.** The upgrade rule went in as
two gated paragraphs beside the endings paragraph, which is the shape that
pane has. It should become a `topicPane` the next time somebody has reason to
open it.

**The three newer factions are still waiting**, per Jeremy's third ruling, and
their art is drawn: 21 Hivekin, 24 Wandering Folk, 18 Unbound files in
`art_src/factions/*/units/upgrades/`.

## 156. The Unbound measured: the rule buys an army and the army buys nothing

324 games, three arms, two seed sets, the Unbound seated at turn one in every
arm. The sweep's own estimate was *"about 81 minutes (49-105)"*; it took
**94.7 minutes at 17.5s a game**.

### What moved

Everything is the Unbound's own block, `no dispersal` against `as it ships`,
tuned and held-out side by side.

| | no dispersal | as it ships | always gathers |
|---|---|---|---|
| units (tuned) | 20.5 | **34.2** | 39.4 |
| units (held-out) | 15.2 | **31.1** | 29.4 |
| population (tuned) | 31.5 | 37.5 | 38.7 |
| population (held-out) | 28.4 | 36.9 | 36.6 |
| cities (tuned) | 4.06 | 4.46 | 4.46 |
| cities (held-out) | 3.48 | 4.63 | 4.57 |

**Dispersal is worth about two-thirds of an army.** Three columns move
together, both seed sets agree on direction and the magnitude is large, which
is the bar `sweep-noise-at-108-games` sets. The mechanic is not cosmetic and
it is not marginal.

### What did not move: wins

Out of 108 games an arm:

| arm | Hivekin | Orcs | Humans | **Unbound** | Wandering |
|---|---|---|---|---|---|
| as it ships | 45 | 23 | 19 | **6** | 0 |
| no dispersal | 48 | 19 | 24 | **7** | 0 |
| always gathers | 42 | 26 | 19 | **9** | 0 |

6, 7, 9. No order, no agreement between the sets (`no dispersal` is 7 on the
tuned seeds and **0** on the held-out), and the control arm is in the middle.
**Not established**, and it is not a near miss.

So the finding is a sentence: **the rule buys an army and the army buys
nothing.** That is a more useful answer than a win delta would have been,
because it says where to look -- the Unbound convert strength into victories
worse than anybody else does, and that is a question about their AI and their
ending rather than about `failBase`.

### `failBase` is not the lever

`always gathers` -- failure at zero, a spirit with a site *always* returns --
is within noise of `as it ships` on every column in both sets. Certainty adds
nothing over a one-in-three failure rate.

Taken with the smoke run that found `no want` **byte-identical** to `no
dispersal` (with no site anywhere, scattering and dying are the same thing),
the mechanic is **binary**: what matters is whether a Retrieval Circle exists,
and the roll on top of it is decoration. Tuning `failBase` further would be
measuring noise, so section 152's open item about it is **closed**: leave it
where it is.

### Two things the sweep found that it was not asking about

**The Hive wins 42 to 48 games of 108, in every arm** -- about 42%, as a
*latecomer*, against an Unbound seated from turn one on 6%. Nothing in this
sweep touched the Hive, so this is the shipped game saying something loudly
while being asked about something else. It wants its own sweep.

**The Wandering Folk won 0 of 324** and hold 0.44 to 1.80 cities. Section
153's probe said this at twelve games and this says it at three hundred.
They are not a faction that loses, they are a faction that never starts.
See section 153's open items.

### And the report was hiding one of the five endings

The summary row named six victory kinds by hand -- `cq/dm/pt/po/ob/hv` --
which was right for three factions and silently wrong for five. Recounted off
the raw rows, **the Spirit Party won sixteen games** across the three arms,
and the row showed them nowhere. The Circling Caravan had no column either
(it won nothing, but that could not have been distinguished from having no
column).

This is section 140's own finding arriving a second time; its note reads *"a
report that cannot name the third side's ending cannot show the third side
winning"*, and then the fourth and fifth arrived and nobody read the row
again. `VICTORY_KINDS` is derived from `VictoryKind` now and
`tests/sweep-report.test.ts` fails if a road out has no column.

**It corrects section 152.** That entry says no Spirit Party has ever been
built, which was true of its twelve-game probe and is false at three hundred:
the Unbound's ending fires in about one game in twenty, and **four of their
six wins in the shipped arm are it**. Their ending is not unreachable; it is
most of how they win at all.

### Still open

- ~~**Why the Unbound cannot convert.**~~ **Answered by section 169**, and not
  by the army: they end with 5.8 cities and 40 to 57 units on both seed sets,
  and 0.5 to 0.7 works of three. They reach the *ending advance* in 3 of 18,
  because their road to it is 1035 beakers against the Hive's 165.
- ~~**The Hive at 42%.**~~ **Superseded.** Section 160's arrival shuffle took a
  third off it and section 161's reprice took it to **21%** against an even
  20%. The 42% was a pre-160 number and this line outlived it by five sections.
- ~~**The Wandering Folk at zero.**~~ **Half answered.** Section 160 roughly
  doubled their establishment -- 5 of 18 to 9 and 12 on the two sets, section
  169 -- and their win share did not move off 3%. The remaining half is the
  road, which is section 169's open item.
- `GUEST_LIST.reach` is still unmeasured, and section 169 found the rule does
  fire: **0 of 12 tuned, 2 of 12 held-out**, where this and section 163 both
  recorded a flat zero.

## 157. The Wandering Folk are not short of gold. They are killed on arrival

Section 156 measured them at **0 wins of 324** and under one city. Jeremy put
two hypotheses: the AI under-uses Recruit, and they want a better gold supply.
`tools/wandererprobe.run.test.ts`, eighteen games, says **neither**.

### The answer is bimodal, which is why the averages lied

| | games | founders ever built | cities | advances |
|---|---|---|---|---|
| they establish | **5 of 18** | 9 to 23 | 6 to 11 | 12 to 33 |
| they do not | **13 of 18** | **2** | 1 → 0 | **1** |

Thirteen games in eighteen end with `founders 2` -- the two they *arrived*
with, meaning they never built a single unit -- `techs 1`, meaning they never
finished one advance, and `gold 50 -> 50`, meaning they never earned or spent
anything. They are not playing badly. **They are dead by about turn fifty.**

And in the five games they survive they are **fine**: seed 7920 ends with
eleven cities and thirty-three advances, which is better than the Hive's
average. There is nothing wrong with the faction once it is standing up.

### Both hypotheses are symptoms, and the numbers say so directly

- **Gold.** 145 at their best, and in the dead games exactly the 50 they
  arrived with. A side with no city earns no trade; the gold is the
  consequence.
- **Recruit.** 1,690 targets stood inside a ring over the run, **310 of them
  affordable**, and the AI asked 124 times and got 57. It asks when it can
  afford to. What it cannot do is afford much, because it has no cities --
  again the consequence.
- **Room.** The one that could have been terrain: **70.2 legal founding sites
  within six tiles of where they appeared**, ranging 26 to 146. There was
  nowhere near a shortage of ground.

### The cause: the arrival package was measured for the Hive

A latecomer arrives with `HIVEKIN.founders` founders and `HIVEKIN.escort`
escort -- **two and two** -- and the escort is that faction's `starterUnit`.
Those counts were measured in section 125, carefully, *"over five packages and
ten seeds"*. They were measured for **one faction**, whose starter is a
Fodder-caste.

> **Correction.** The first version of this entry said the Hive's escort is a
> Fodder-caste at 3/2/12 and that the Wandering Folk therefore arrive behind
> "the weakest escort in the game". **Both halves are wrong.** I read the unit
> table with a regex that matched the wrong block and did not check it. The
> real figures are below, and they say something different.

| faction | arrives | escort unit | A/D/HP | cost | how they do |
|---|---|---|---|---|---|
| Hivekin | **~turn 20** | Fodder-caste | 1/1/10 | 10 | wins 42% of games |
| Wandering Folk | ~turn 40 | Skirmisher | 1/1/10 | 13 | dies in 13 of 18 |
| Unbound | ~turn 60 | Revenant | **2/3/12** | 20 | 4.5 cities |

**The Hive and the Wandering Folk arrive behind the same 1/1/10 escort**, two
apiece, and one wins two games in five while the other wins none. So escort
strength alone does not explain it, and the tidy story in the first draft was
a story.

What is actually different is two things at once, and neither is sufficient
alone:

- **When.** The Hive lands around turn 20 onto ground two empires have barely
  touched. The Wandering Folk land around turn 40.
- **What with.** The Unbound land *latest* of the three, around turn 60, and
  are fine -- behind a 2/3/12 Revenant rather than a 1/1/10.

The Wandering Folk are the only side that is **neither early nor strong**, and
their founder costs 25 where everybody else's costs 20 -- the quarter-dearer
premium that is their faction identity, charged at the one moment they have
nothing to spend. That is a coherent reading and it is **still a story**: what
is measured is that they die, not why.

**The count was measured; the strength was inherited.** Two escort was taken
for the Hive in section 125 and given to every faction since as a *number* of
whatever its own starter happens to be, and those range from a 10-shield
1/1/10 to a 20-shield 2/3/12. That much is true however the deaths are
explained.

### What to do about it is open

Three shapes, cheapest first, and none of them measured:

1. **Budget the package in shields rather than units.** `founders: 2, escort:
   2` becomes "about 90 shields of escort", so a side with a cheap starter
   gets more of it and the next faction needs no entry at all. Retires the
   class rather than fixing the instance. **Jeremy picked this**, and it is
   built -- but note what it does with the corrected numbers: at 90 shields
   the Hive gets **nine** Fodder, the Wandering Folk six Skirmishers and the
   Unbound four Revenants, so the budget hands the largest package to the side
   that already wins two games in five. It is a better *rule* than a count and
   the *number* wants measuring before it is trusted.
2. **Scale the grace by how weak the arrival is.** `HIVEKIN.grace` is flat.
   A side that lands with 1/1/10s plainly needs longer than one that lands
   with 3/2/12s.
3. **Give them a better escort unit specifically.** Cheapest to write, and the
   one that will be wrong again for faction six.

Whichever is picked wants a re-run of this probe and then the section 156
sweep, because it moves a side that currently wins nothing.

> **Option 1 was built and is now closed.** Section 159 swept the budget over
> 324 games and probed it over 36: at 40 shields it moves nothing, at 90 it
> leaves the Wandering Folk *smaller* and the Hive larger, and it does not
> change how many of them survive. It ships at 40 for the structural reason
> -- faction six needs no entry -- and not as a fix. **Options 2 and 3 remain
> open**, and section 159 adds a fourth that is better shaped than any of
> them: a package that scales with how late a side arrives rather than with
> what its starter costs.

### Instrumentation added

`RECRUIT_TRACE` in `sim/recruiting.ts` counts targets, affordability, asks and
outcomes. It exists because *"the AI does not use Recruit"* and *"the AI
cannot afford Recruit"* and *"there is nobody to ask"* are three different
claims that all look like a low win rate, and only one of them was testable
before this.

## 158. More than one of a faction, and where the next ones come from — PLANNED

Jeremy's, 2026-10-27, and explicitly **after every other item**. No work until
the queue above it is clear.

> **That condition is now met.** As of 2026-11-04 nothing above this is
> outstanding: section 155 shipped, 162 to 168 are done, and section 154 is an
> analysis rather than a task. This is planned below and ready to start.

### Two of the same side in one game

Two Hordes on one map, told apart by colour and flag rather than by rules.
The appeal is that it is the cheapest possible way to make a crowded game
varied: five factions is already more than the balance work has caught up
with (see section 154), and this adds opponents without adding a roster, a
tech tree, an AI personality or two hundred art files.

What it is not is free. Three things are a faction's *identity* in this
codebase rather than its decoration, and all three are keyed by `FactionId`:

- **Colour**, which is one field and is the easy half.
- **Names.** `FACTIONS[f].cityNames` is one list of twenty-four; two Hordes
  would race each other down it, and `nextCityName` already falls back to
  "Outpost 7" when it runs out.
- **Everything keyed by faction rather than by seat.** `PerSide` is
  `Partial<Record<FactionId, number>>`, so the sweep report would add two
  Hordes together and show one. Section 140 moved those *off* seats and onto
  factions deliberately; this is the case that breaks it the other way, and
  it is a bigger change than the colour is.

So the real shape of this item is **a side identity that is not a faction
id** -- a seat with a faction, a colour, a name list and a flag -- and most of
the work is finding every place that currently says `FactionId` and means
"this player".

### Jeremy's rulings, 2026-11-04 — and they settle most of the scope

**Two duplicates, both named.** The second Horde is **The Unfriendly
Neighborhood Horde**; the second Kingdom is **The Glowing Kingdom of Gram**.
The other three do not duplicate — *"too specific"* — so the ceiling is
**seven sides**, not *n* of anything.

**The twins share a roster and a personality**, and diverge in two ways:

- **Their own upgrade paths**, which costs nothing: section 155's branch lock
  lives in `researchableTechs` and is already empire-wide rather than
  faction-wide, so two Hordes pick different roads for free.
- **Their own attitude to their own kind.** The Kingdoms are *"more likely to
  ally with another human faction against others, but will struggle over
  nearby resources they might want and will be sneaky about it"*. The Hordes
  have *"a similar feeling, but much more likely to turn on each other"*.

**And the game gets bigger**: larger maps for a seven-sided game, and a turn
limit that scales with how many sides are in it.

### Seats and factions, which is the whole question

This entry was written assuming the hard part is **a side identity that is not
a faction id**, and that *"most of the work is finding every place that
currently says `FactionId` and means 'this player'"*. Measured, that is not
where the work is.

**A seat is a player in this game.** `Player.id`, an index into
`state.players`. It owns the cities, the units, the gold, the advances and the
diplomacy. Everything that *happens* belongs to a seat.

**A faction is a lookup key for definitions.** `FactionId` indexes `FACTIONS`,
`PERSONALITIES`, the palace chassis and the perk table — all **static design
data**. Nothing a faction keys is per-game state.

**The game is already seat-based.** Diplomacy pairs are
`pairKey(a: number, b: number)`. `Player` already carries its own `name`
("The Bleeding Skull Horde") and its own leader name. The one-player-per-
faction arrangement is a **convention, not a structural assumption**.

### The two shapes, with what each actually costs

**A. Twin factions** — `orc-b` and `human-b` as new `FactionId`s, sharing
roster and personality by pointing at the originals.

- Every `Record<FactionId, …>` gains two entries. **The compiler demands it**
  — 15 places in `src/` — so this part is tedious and safe.
- The **15 rules written `faction === 'orc'` or `'human'`** must match both
  twins, and here **the compiler cannot help**. A missed one is a rule that
  silently skips the second Horde. (The other 29 such rules are hivekin's and
  unbound's, which do not duplicate, so they are untouched.)
- **The art.** `art_src/factions/<faction>/` is a per-faction tree and palace
  art resolves through `palaceArt(faction, …)`. A new id wants its own folder
  or an aliasing layer. **This is the cost that decides it.**

**B. Twin seats** — two players share `faction: 'orc'`.

- `Player.color` becomes a field; it comes from `FACTIONS[f].color` today. The
  name is already per-seat.
- City names need a per-seat cursor into the shared list, or a second list.
  `nextCityName` already falls back to "Outpost 7" when one runs out.
- `PerSide` keys by seat instead of faction — **36 uses, all in
  `tools/sweep.ts`, no game code**. Two Hordes summed into one column is a
  report bug, not an engine one.
- The **13 `.find(p => p.faction === 'x')`** singular lookups — *"the Hive
  player"* — become explicit. **One is in `src/sim/hivekin.ts`; the other
  twelve are probes.**
- **Roster, personality, palace, perks and all the art are shared for free**,
  because they are still looked up by `'orc'`.

### Recommended: B, twin seats

The first draft of this plan argued for A on the grounds that it avoided
reworking identity. **That was wrong, and measuring it is what showed so**:
the identity rework is mostly already done, and A duplicates the art tree,
which is the one thing in this project that reliably costs real effort.

Jeremy's design points the same way. Under B, *"same kind"* is just
`a.faction === b.faction` — **no new concept at all**, where A would have to
invent one and then keep 15 hand-written rules in step with it.

### What the kin-affinity costs, in the sum section 168 just mapped

A term in `wantPeace` keyed on whether the other side shares your faction,
beside `DIPLOMACY_AI.lean`:

- **Kingdoms**: positive and persistent — they prefer each other to outsiders.
- **Hordes**: positive early and souring with proximity or time — *"much more
  likely to turn on each other"*.

That is a field and a hook, and section 168 has already measured the sum it
drops into, so it can be argued about before it is built rather than after.

**The harder half is "sneaky about nearby resources".** Nothing in the game
models wanting a *specific tile* from a *specific rival* — borders are
computed from city positions and nobody has an opinion about them. That is its
own item and should not be smuggled into this one.

### Map size and turn count: the numbers are already close

| | tiles | per side |
|---|---|---|
| 5 on normal (64×48), today's default | 3,072 | 614 |
| **7 on large (88×60)** | **5,280** | **754** |
| 7 on normal | 3,072 | 439 |

**Large already houses seven at a better density than five-on-normal gives
today**, so a "huge" option is comfort rather than a blocker.

The turn limit is already a text input defaulting to 300, so a longer game is
available now. **Scaling the default with the number of sides** is the real
proposal, and section 154's second item independently argues for it: three
quarters of games already end on the turn limit, and seven sides will make
that worse rather than better.

### Still to decide before building

- **Do the twins differ at the table beyond kin-affinity?**
  `DIPLOMACY_AI.lean` is per-faction, so under B both Hordes share one lean.
  If the Unfriendly Neighborhood Horde should be *generally* touchier and not
  only touchier toward its twin, lean has to move to the seat as well.
- **Who gets the original art?** Two Hordes share one sprite set and are told
  apart by colour. That is the point of B, but it should be a decision rather
  than a discovery on the first screenshot.

### Faction ideas, asked of me

Jeremy asked me to think about what else might go in this world. Recorded
here rather than built, and the bar is the one section 154 sets: **a faction
is worth having when its mechanic is a field and a hook, and when it answers
a question none of the other five answer.**

The five answer: *how many* (Horde), *how organised* (Kingdom), *what grows
next* (Hive), *whoever's left standing* (Wandering Folk), *it did not take*
(Unbound). The gaps are therefore **time**, **terrain** and **knowledge**.

- **Something that plays the map rather than the army.** The one axis nobody
  touches is the ground: every side improves tiles the same way with the same
  verbs. A faction whose cities *move*, or that farms terrain nobody else can
  stand on, would make worldgen matter. Seam: `terraform.ts` and
  `canStandOn`, both of which already exist for the Sunken Legion.
- **Something that remembers.** Every side forgets a dead unit completely.
  The Unbound got half of this by accident -- a Revenant that gathers keeps
  its rank, and it is the first unit anybody has a reason to care about.
  A faction built on *accumulated history* rather than production would be
  the real version, and `model/perks.ts` is the mechanism.
- **Something that is bad at war on purpose.** All five win by holding
  ground. A side that cannot take a city at all and wins by being *needed* --
  trade, tribute, everybody's roads running through it -- would use the
  diplomacy and trade systems that currently decide nothing. It is also the
  one idea here that would make gold matter, which section 154 lists as the
  oldest unfixed measurement in this file.

**What I would not propose**: another roster of twelve units with a different
coat of paint. The last three factions each cost about two hundred art files
and the balance of all three is still unmeasured; the next one should earn
its place by changing a verb, not by adding nouns.

## 159. The escort budget answered: no at 90, nothing at 40, and the arrival order was never chosen

324 games, three arms, two seed sets, the shipped default seating. The sweep's
own estimate was *"about 81 minutes (49-105)"*; it took **82.2 minutes at
15.2s a game**, which is the first time the estimate has been that close.

Section 157 made a latecomer's escort a **shields budget** instead of a count
of its own `starterUnit`, to stop the Wandering Folk arriving behind the
cheapest escort in the game. This is whether that worked.

### It did not. At ninety it does the opposite

The Wandering Folk, tuned and held-out side by side:

| | old count (26) | 40 shields | **90 shields** |
|---|---|---|---|
| cities | 2.17 / 2.37 | 2.20 / 2.39 | **1.81 / 1.85** |
| population | 15.3 / 17.1 | 14.4 / 16.5 | **13.5 / 12.3** |
| units | 10.1 / 12.3 | 11.9 / 11.4 | **8.5 / 9.4** |
| joined | 23% / 25% | 23% / 25% | **19% / 18%** |

Four columns down, both seed sets agreeing on direction, which is the bar
`sweep-noise-at-108-games` sets. And the side the change was not written for:

| Hivekin | old count (26) | 40 shields | **90 shields** |
|---|---|---|---|
| wins /108 | 37 | 40 | **42** |
| cities | 2.74 / 3.57 | 2.61 / 3.22 | **3.24 / 3.94** |
| population | 19.3 / 25.1 | 19.3 / 22.6 | **23.8 / 28.1** |
| units | 10.1 / 17.4 | 9.6 / 16.1 | **11.6 / 19.0** |

**The reason is the cost table, and the cost table was right.** A fixed shields
budget buys the most of the cheapest starter, and the cheapest belongs to the
Hive: Fodder-caste at 10 against a Skirmisher at 13 and a Revenant at 20. At
ninety that is nine, six and four. The lever is pointed at whoever is already
best placed to use it.

The map agrees that it bought violence: game-level `fights` rose 22/21 →
25/23 → **30/28**, monotonically, in both sets.

### Three points, and the middle one is why it was worth three

**40 shields is indistinguishable from the old rule on every column of every
faction in both sets.** The harm appears only between 40 and 90. A two-arm
sweep would have reported "the budget hurts them" and been wrong about where
-- which is exactly what the arms comment said three points were for.

So `escortShields` **ships at 40**: it retires the hand-maintained list, so
faction six needs no entry, and it moves nothing. A lever that does nothing is
the right value for a change whose purpose was structural rather than
numeric.

### Wins did not move and are not quoted as if they did

Of 108 an arm: the Wandering Folk 3 → 3 → 5, the Unbound 2 → 3 → 0. At that
rate neither is distinguishable from chance and `attribution-needs-the-same-bar`
applies. The Hive's 37 → 40 → 42 is the only win column that moves with a
second column, and it moves the wrong way for the game.

### Why, measured: it is not that they are killed

`tools/escortprobe.run.test.ts`, 26 against 90 on eighteen tuned seeds -- a
**subset of the sweep's own fifty-four**, so it is the same games.

| | 26 shields | 90 shields |
|---|---|---|
| escort actually placed | 2.0 | **6.0** |
| arrived on turn | 40.8 | 40.8 |
| never founded anything | 3/18 | 3/18 |
| had a city and lost the last | 10/18, turn **63** | 11/18, turn **69** |
| standing at the end | **5/18** | **5/18** |
| cities at their best | 2.8 | 2.7 |
| founders ever built | 5.4 | 6.5 |
| the Hive when they appeared | 8.5 units | **14.4 units** |

**This falsifies the hypothesis it was written to test.** Reading that the Hive
arrives a full stagger gap earlier and takes the larger share of the budget, I
expected the Wandering Folk to be dying sooner into a bigger Hive. The Hive
*is* nearly twice the size when they land -- and they die **later**, build
*more* founders, and exactly as many of them are left standing. Tripling the
escort does not change who lives.

What it does change is the top of the distribution: the games where they were
getting going. Five seeds peaked at six cities or more at 26 and four did at
90, with two of the five (31677, 1015841) collapsing from six cities to one
and two. That is two seeds, so it is a direction to look and **not a finding**
-- but it is where the sweep's lower averages come from, because survival and
founding are flat and only the peaks moved.

Section 157's bimodality is therefore intact and untouched: **five of eighteen
thrive, thirteen do not, at either budget.** The arrival package is not what
ails the Wandering Folk, and section 157's first option is now closed as
tried. Its other two -- grace scaled to how weak the arrival is, and a better
escort unit specifically -- are untouched.

### The thing this went looking for and found instead: nobody chose the order

Section 157 already recorded the three arrival turns -- ~20, ~40, ~60 -- as an
observation. What it did not say, and what chasing this mechanism through
`arrivals.ts` turned up, is **where those turns come from and that they never
vary**:

```ts
export function latecomers(state: GameState): FactionId[] {
  if (!ARRIVALS.enabled || staggerOf(state).gap <= 0) return [];
  return opponentsOf(state).slice(1);
}
```

`opponentsOf` is `FACTION_IDS.filter(f => f !== player)` -- **the faction
table's own order, never shuffled** -- and `arrivalTurnFor(state, n)` is
`(n + 1) * gap`, with the jitter only moving a side inside its own window. At
Normal, gap 20. So in every game this project has ever measured:

| | arrives |
|---|---|
| Humans | on the map at turn 1 |
| Hivekin | about turn 20 |
| **Wandering Folk** | about turn 40 |
| **Unbound** | about turn 60 |

The probe confirms it from the board: the Wandering Folk arrived on turn 40.8
on average across all thirty-six games, and **never outside turns 35 to 46** in
either arm. There is no game in which they are not third.

**Nobody picked that.** The Hive is first because it was faction three in
section 125, the first latecomer there was. The Unbound are last because they
were written last in section 152. This is the hand-maintained list in its
purest form yet -- the order somebody typed names into `FACTIONS` decides the
shape of every game -- and it is the seventh or eighth instance in this file.

It also explains two numbers that have been sitting unexplained. Section 156:
*"the Unbound arrive last, 4.5 cities"* -- they arrive last **always**, forty
turns after the Hive. Section 157: *"they are dead by about turn fifty"* --
they land at forty.

### Shipped

- `HIVEKIN.escortShields` 90 → **40**, and its comment now carries the
  measurement instead of *"the number is unmeasured"*.
- The same comment's stat table was still the **misread** one -- Fodder-caste
  at 3/2/12 and 20 shields. Corrected in section 157's queue entry at the
  time and not in the source, which is exactly how a wrong number survives.
  Both arrive behind a 1/1/10; the costs are 10, 13 and 20.
- `tools/control.ts` follows, so every probe plays the shipped arrival.
- `tools/escortprobe.run.test.ts` is new and kept: it is the only thing that
  can tell "killed harder" from "wasted it", which no column of end-state
  averages can.

### Still open

- **The arrival order.** Fixed by the table, never chosen, and worth a sweep
  arm of its own: shuffle `latecomers` off the seed. It would invalidate
  nothing already measured -- the control is the current order -- and it is
  the cheapest candidate explanation left for both late factions being weak.
- **A package that scales with lateness rather than with price.** The budget
  rewards a cheap starter, which is the wrong target. What the order finding
  suggests instead is a package that grows with *how late you are*, which
  points at the two sides that need it and at nobody else. Unmeasured, and the
  better-shaped version of section 157's option 1.
- **Section 157's options 2 and 3**, both untried.
- **The Hive's win rate.** 37 to 42 of 108 here, on two to four cities, while
  the Humans hold seven and win 32. Essentially all of it is the Hive's own
  ending (`hiv` 37 / 40 / 40). Section 156 flagged this unasked; it is still
  unasked.
- **Why the peaks moved.** Two seeds is not a finding. If the 90-shield
  collapse of 31677 and 1015841 is real, the mechanism is in what a
  six-Skirmisher escort makes their AI *do*, and that wants the attacks-made
  counter section 156 asked for.

## 160. The slot is worth more than the faction, and nobody had chosen the slots

324 games, three arms, two seed sets. The sweep's own estimate was *"about 81
minutes (49-105)"*; it took **92.5 minutes at 17.1s a game**, over by eleven
and a half because the arms it was measuring make games longer.

Section 159 found, while chasing something else, that `opponentsOf` returned
the faction table's own declaration order, never shuffled, and that
`arrivalTurnFor(state, n)` is `(n + 1) * gap`. So the Hive had always arrived
about turn 20, the Wandering Folk about turn 40 and the Unbound about turn 60,
in every game this project had ever measured, because of where somebody typed
them into `FACTIONS`. This is what that was worth.

### The answer is: more than the faction is worth

The `shuffle all` arm puts every side in every slot, so it reads straight off
as a table. Mean cities, both seed sets pooled:

| | turn 1 | ~20 | ~40 | ~60 |
|---|---|---|---|---|
| Kingdom | 7.37 | 6.00 | 3.76 | 2.77 |
| Hivekin | 3.78 | 3.09 | 3.94 | 2.72 |
| **Wandering Folk** | **7.50** | 5.30 | 3.82 | 2.81 |
| **Unbound** | 5.96 | 4.50 | 3.23 | 2.35 |

Three of the four lose about **sixty per cent of their empire** between the
first slot and the last. Tested properly -- early slots against late, each
seed set on its own, two standard errors:

| | tuned | held-out |
|---|---|---|
| Kingdom | +3.55 ± 1.90 | +3.01 ± 1.45 |
| **Hivekin** | +0.87 ± 1.18 | **−0.44** ± 1.46 |
| Wandering Folk | +2.48 ± 1.98 | +4.21 ± 1.93 |
| Unbound | +2.02 ± 1.49 | +3.19 ± 1.60 |

Both sets, past the bar, same direction, for everybody **except the Hivekin**,
whose gap is inside the error in one set and *negative* in the other. That is
the shape of nothing, and it is the whole finding.

### Which is why the totals do not merely redistribute

A shuffle that only moved luck around would conserve the total. It does not.
The three latecomers between them hold **5.9 cities** under `none`, 9.3 under
`latecomers` and **12.3** under `all`.

The reason is in the table above. The best non-player slot was being handed,
in every game ever played, to **the one side that cannot use it** -- and the
two sides that could were queued behind it. The Hive gets its two-to-four
cities whether it arrives on turn 1 or turn 60; it does not play the expansion
game at all. So a wasted slot was being wasted on purpose, by accident, in every game ever measured.

### The Wandering Folk were never weak

Given turn one they are **the largest empire in the game** -- 7.50 cities,
above the Kingdom's 7.37. Sections 156, 157 and 159 each asked what ailed
them; 159 spent a 324-game sweep and a dedicated probe on it. The answer is
that they were third.

Section 157's bimodality is **not** explained by this and should not be read
as explained: five of eighteen thriving was measured at a fixed slot, and
this says nothing about spread within a slot. What is explained is the level.

### What ships, and the number that decided it

`ARRIVALS.shuffle = 'latecomers'`. Slot 0 keeps its occupant and the queue
behind it is drawn from the map's seed.

| | `none` | **`latecomers`** | `all` |
|---|---|---|---|
| Wandering Folk cities | 2.20 / 2.39 | **3.94 / 2.98** | 5.69 / 4.33 |
| Unbound cities | 1.11 / 1.11 | **2.76 / 2.31** | 3.81 / 3.87 |
| Kingdom cities | 8.24 / 7.22 | **7.44 / 7.07** | 4.17 / 5.63 |
| Orc cities | 5.56 / 5.26 | **5.26 / 5.33** | 5.74 / 5.39 |
| unfinished /108 | 13 | **22** | **36** |

`all` is measured, kept and **not shipped**. It seats the Hivekin beside the
player a quarter of the time, and a non-expansionist neighbour with the real
rival forty turns away leaves a third of all games unresolved at the turn
limit. A game that cannot finish is a worse fault than an arbitrary
neighbour. It also halves the Kingdom, who are the designed rival and the
thing a hundred sections of balance rest on.

`latecomers` buys most of the gain, moves the player's own game not at all
(5.56 / 5.26 against 5.26 / 5.33), and costs nine more unfinished games.

### What this does not fix, said here rather than rediscovered

**Slot 0 of the default roster is still the Kingdom by declaration order.**
That one is defensible -- they are the designed rival, the fiction wants them
next door, and every measurement rests on it -- but it is *defensible*, not
*chosen*, and it is the same mechanism as the bug. Written down so the third
discovery of it is cheaper than the second was.

### Two copies of the seating rule, found before it bit

`createGame` still kept its own `chosen.slice(0, 1)` -- the copy section 153
said it had removed and had not, having fixed the comment and left the line.
Harmless while the order was a constant. The moment it is drawn, the two
copies disagree about *who is in the game*: one side seated twice, another
never arriving. `rosterOrder` and `atStartOf` are now the single definition
and `createGame` is a caller like everything else.

This is the eighth or ninth instance of the hand-maintained list in this file
and the first one caught **before** it cost a measurement.

### Shipped

- `ARRIVALS.shuffle`, defaulting to `latecomers`, drawn off the seed with its
  own salt so the order and the arrival turns stay independent.
- The two copies of the seating rule collapsed into one.
- `tools/sweep.ts`: `ARRIVALS` registered in `LEVERS`, without which the
  identity guard compares settings that do not mention the lever and refuses
  the arms as duplicates. And victory kinds abbreviated to three letters --
  at two, `points` and `portal` were both `po`.
- Six tests that named a faction where they meant "the first in the queue",
  in `arrivals.test.ts` and `hivekin.test.ts`, now assert the shape. They are
  the same assumption the game was making.
- The Orcpedia: *"You pick who is in the game; the map picks the running
  order"*, with what the slot is worth, under **Who turns up, and when**; and
  the Hivekin pane no longer claims they arrive first.

Nine of the ten fixtures regenerated with **only** the recorded `opponents`
order changed and the board byte-identical, which is the proof that the draw
perturbs nothing but the queue. The tenth is `late-game.w2c`, which is made by
playing to turn 299 and therefore plays a different game.

### Still open

> **Answered by Jeremy, and it is the shipped rule:** an explicitly chosen
> opponent list is drawn too, past the first pick.
>
> > You pick who is in the game; the map picks the running order -- and the
> > first one you pick is your neighbour.
>
> The argument for exempting it was that ticking boxes in an order is in some
> sense stating one. The argument against, which is the measurement above: a
> side arriving first ends about sixty per cent larger than the same side
> arriving last, so exempting explicit picks hands that to whichever faction
> the player happened to tick first -- the same accident as the declaration
> order, moved into the UI. Pinned by a test, because the exemption is the
> obvious thing for somebody to add later on the "it must have been
> deliberate" reasoning.
- **The Hivekin do not respond to the map.** Two to four cities from any slot,
  winning 37-46 of 108 almost entirely through their own ending. Section 156
  flagged the win rate unasked; this gives it a mechanism -- their strength is
  decoupled from the board, which is why the best slot was wasted on them and
  why nothing anybody does to the map moves them. Still unasked.
- **A package that scales with lateness** (section 159's fourth option) is now
  better motivated and better targeted: the gradient is measured, and it is
  steep, and it is the same for everybody who expands.
- **Section 157's options 2 and 3**, still untried -- and worth re-asking,
  because they were aimed at a weakness that turns out to have been a slot.

## 161. The Hive priced for a three-sided game, in a five-sided one

324 games, three arms, two seed sets. The sweep's own estimate was *"about 81
minutes (49-105)"*; it took **97.6 minutes at 18.1s a game**.

Jeremy, on the Hive's win rate: *"hivekin shouldn't just be the default
winners, definitely not."* He named six hundred, eight hundred and a thousand
for the works.

### What the question looked like before the sweep

Read off section 160's existing rows at no extra cost:

- The Hive is the winningest side in the game, and **every single win is its
  own ending** -- not one by conquest, dominance or points, in any arm.
- It finishes that ending on **turn 206**, against 270 for the Mysterious
  Object and 283 for the Portal.
- *"Two to four cities"* was never a state it is in. It is two games wearing
  one average: 47 of 108 establish (5.9 cities, 40 pop) and the other 61
  average 1.15 cities and 2.9 units and **have never won a game**.

Nothing had drifted. Section 125 gave them the shortest road to an ending in
the game and the cheapest ending, deliberately, because before that they
could not win at all -- and tuned it to 4 wins in 12, which in a
**three-sided** game was exactly even. Sections 142 and 152 added two more
sides and nobody re-asked. Nothing in the code connects "how many factions
exist" to "what share of wins is fair", and there is no list to maintain, so
nothing could have noticed.

### The correction that changed what the arms meant

`buildings.ts` priced the works at 600. **The Hive had not paid that since
section 153.** Section 136 made the price a lerp on how early they arrive,
anchored at `HIVEKIN.from`, turn ninety; section 153 replaced the single
turn-ninety arrival with one stagger gap per slot, so on Normal they land in
turns 20-60 and pay **735-915**. Turn ninety is unreachable at every
difficulty, so six hundred is a price the game cannot charge.

Measured rather than reasoned, and worth saying plainly: I had recommended
raising 600 toward 1000 without checking whether anything scaled it, and it
was already there. That is three sections running -- 160's arrival order,
136's turn-ninety anchor, 125's three-sided target -- where a number was
anchored to a fact about the world and the world then moved.

### The answer

| arm | base | effective | share | established | win if established | ending lands |
|---|---|---|---|---|---|---|
| `as shipped` | 600 | 735-915 | 27% | 47 | 62% | turn 206 |
| **`half again`** | **800** | **980-1220** | **21%** | 47 | **49%** | **turn 217** |
| `double-ish` | 1000 | 1225-1525 | 15% | 52 | 29% | turn 239 |

Monotone on every column, both sets agreeing on direction (tuned 13 -> 11 ->
8, held-out 16 -> 12 -> 8). An even share of five sides is 20%.

**Establishment does not move** -- 47 / 47 / 52. The price does not touch
whether they get going, only whether they convert it, which is where a price
should bite.

And the reason `double-ish` is wrong is not the Hive:

| | orc | human | hivekin | unbound | wandering | unfinished |
|---|---|---|---|---|---|---|
| as shipped | 14% | 28% | **27%** | 7% | 4% | 20% |
| **half again** | 15% | 30% | **21%** | 6% | 3% | 25% |
| double-ish | 15% | **37%** | 15% | 6% | 3% | 24% |

At a thousand the Kingdom inherits the runaway at 37%, which is the number
the Hive had before section 160. It moves the crown rather than melting it.

**So the works ship at 800.** The Hive lands on 21% against an even 20%, the
Kingdom is unchanged within noise (30 wins against 32), and nobody else moves
at all.

### The control reproduced the previous sweep exactly

`as shipped` and section 160's `shuffle queue` arm are the same game, and
across two sweeps run four hours apart they returned **29 wins, 47
established, 62% conversion** -- identical. That is what a lever pinned at
its control value is supposed to do, and it is cheap to check.

It also caught an error in what was reported to Jeremy: the 37% and 77%
quoted from section 156 were the **pre-160** arm. Shipping the arrival
shuffle had already taken a third of it off, and the game he was asked about
was at 27%.

### Shipped

- The three works at **240/240/320**, and `buildings.ts` now says it is not
  what the Hive actually pays and points at the one place that answers that.
- `HIVE_ENDING.works`, the sweep lever, left at 1.
- `HIVE_ENDING.early` is now `5 / 3` rather than `1000 / 600`. It used to mean
  *an empire's ending*; raising the shipped price a third and keeping the
  ratio raises both anchors, so a turn-one Hive now pays **1333**, more than
  the Kingdom's 1200. The ratio is what was measured and the gloss was not,
  so the gloss is what went.
- The Orcpedia: the endings table is **read off the data** rather than naming
  three of the five by hand, and a new paragraph says the Hive alone is
  charged by when it turned up -- a section 136 rule that had never been
  written down for the player.

### Still open

- **Lifting the floor alone**, leaving the turn-one anchor at an empire's
  thousand. It keeps section 136's reading intact and is a smaller change.
  Unmeasured, and deliberately not guessed at.
- **The cliff.** 49% against 0% is a strange shape at any share: the Hive's
  game is settled by about turn sixty and then plays itself out. Price does
  not touch it and nobody has asked for it.
- **`HIVEKIN.from` is a dead anchor.** Turn ninety is unreachable, so the
  cheap end of the lerp is decorative. Re-anchoring it to the arrival turns
  that actually occur would make the number mean something again -- and is a
  different lever from this one. A test pins the current behaviour so that a
  re-anchoring has something that says what it was for.
- **Nobody re-asks a balance target when a faction is added.** Three sections
  running have found a number anchored to a world that then moved. A sixth
  faction will do it again to this one.

## 162. Click a picture in the Orcpedia and look at it — SHIPPED

Jeremy's ask, 2026-11-03, and it comes straight out of section 155: *"clicking
on an image in orcpedia does a small popout modal window, just so we can see
them more easily (esp the shrunken upgrade images), closes on a second click or
closing the orcpedia."*

He is right about which pictures. The upgrade fold draws what a creature can
become **three times over on its own card at 26 pixels square** — deliberately,
since the fold is there to tell three variants apart at a glance and a gallery
would have buried the card. The cost of that decision is that the art nobody
can see is the art this project spends the most effort on.

Any picture in the book now pops out at 384 pixels with its name under it.
A second click, a click on the darkened background, or <kbd>Esc</kbd> puts it
away; a second <kbd>Esc</kbd> closes the book, which is what the first one did
before there were pictures to close.

### The only real decision: whose child it is

**Not a second modal.** `openModal` allows exactly one at a time and closes
whatever is up to make room for the new one, so showing a picture *from* the
book would have closed the book to show it.

So the overlay is a **child of the pedia's own backdrop**, and that one choice
answers three things at once:

- *"Closes when the Orcpedia closes"* is free. A child goes when its parent
  goes. There is no listener to unhook and nothing to remember, which matters
  because `onMount` has **no teardown hook** to do it in.
- Escape is handled **on the overlay**, which is focused when it opens, rather
  than on `window`. A global listener added in `onMount` would outlive the
  pedia that added it, and the second one would outlive the first.
- A click on it never reaches the backdrop's own dismiss handler, which fires
  only when the backdrop is itself the target.

### The caption is read off the page, not written into the markup

Every picture in the book already sits beside its own name — a row's
`.pedia-tech-name`, an upgrade's `.pedia-upgrade-name`, a special's
`.pedia-special-name`, a card's `.pedia-name` — so **two selector rules cover
all seven places that draw an image**. The alternative was a `data-` attribute
on seven `<img>` tags, which is seven more things to keep in step and the exact
shape of mistake `tools/manifest.ts` exists to stop making.

### A guard with nothing to guard yet, said out loud

Images inside a link or a button are skipped, so following a cross-reference
cannot quietly become looking at it. **Nothing in the book draws one today**,
so that branch never runs. It is written because the building chips in the city
panel are exactly that shape — an icon inside an `<a>` — and the day one is
quoted in here is the day a link stops working.

A test of it in isolation **passed against the code with no popout at all**, so
it was deleted rather than kept: a test that cannot fail is worse than no test,
because the next person counts it. The remaining nine all fail against the
commit before them, which was checked rather than assumed.

Documented in the Orcpedia's own Controls pane, beside the mouse and the keys.

---

## 163. The doorway, and a probe that had been lying for two sections — SHIPPED

Jeremy asked to address "the AI garrisoning issue" — section 155's parting
finding that the Unbound's reform sites were built but never usable. Four
probes later the garrisoning turned out not to be the issue, the finding it
came from turned out to be an artefact, and the artefact turned out to live in
the sweep as well.

### The probe had stopped counting, and nothing could tell

`tools/unboundprobe.run.test.ts` read the game log forward by index:

```ts
for (const entry of state.log.slice(read)) { … }
read = state.log.length;
```

`log()` splices the front off at **400 entries** and leaves the length at
exactly 400. So in a six-player war the length pins at 400, `read` pins at 400,
and `slice(read)` returns nothing **for the rest of the game**. Every
log-derived figure counted the opening and reported it as the whole.

Its own comment had considered a trim and dismissed it — *"a 400-entry window
and a handful of lines a turn never reaches"*. A handful of lines a turn, times
six sides, times two hundred turns, reaches it before turn fifty.

**What it had been reporting, against the truth:**

| | reported | actual |
|---|---|---|
| scattered a game | 0.0 | **87.3** |
| gathered again | 0.0 | **77.6** |
| lost | 0.8 | **34.0** |
| average turn of a loss | 60 | **154** |

The faction's core rule fires constantly and **89% of spirits come back**. The
mechanic was never broken. Section 152 recorded it as never happening, section
155 repeated that and concluded that neither of its two new levers was worth
sweeping, and **that recommendation went to Jeremy, into a memory, and into a
pull request body.** All three are corrected.

**How it was caught, and the only way it could have been.** A counter placed
inside `scatters()` disagreed with the log count by three orders of magnitude.
Nothing else would have: the probe is green either way, writes a tidy report,
and `0.0` is *exactly* what a mechanic that never fires looks like. A broken
counter and a dead mechanic produce the same number.

With the reader fixed the two agree exactly — 1535 deaths reach the rule, 192
are Effigies, 296 find no site, and 87.3 a game scatter — which is the check
that says the fix is right.

### The same bug is in the sweep, with a guard that cannot fire

`tools/sweep.ts` counts `combats` and `sacks` the same way, and had a guard:

```ts
if (before < readLog) readLog = 0;
```

It fires only when the log **shrinks**, and a trim to exactly 400 never shrinks
it below a `readLog` that is also 400. So from the moment the log fills, both
columns stop counting. **Every sweep this project has run has been reporting
roughly the opening of each game as its fight count.**

Fixed the same way, and the fix was already in the codebase:
`hiveprobe.run.test.ts` anchors on the **last entry by reference**, which
survives a trim because a trim drops the oldest and never the newest. That
lesson was learned once and not carried across.

**Measured afterwards, and it is worse than "under-counted".** Both readers
were run over the **same twelve games** -- the fixed one and the old one side
by side, so the gap cannot be divergence:

> fights by the fixed reader: **4308**
> fights by the old index reader: **249**
> the old one saw **6%** of them; worst single game **3%**

And the share is **not a constant**. It ranges from 3% to 15%, and it moves
the wrong way:

| fights actually | the old reader saw | share |
|---|---|---|
| 153 | 23 | **15%** |
| 328 | 10 | **3%** |
| 588 | 33 | 6% |

More fighting fills the 400-entry window sooner, so the index pins sooner and
a **busier game reports a smaller share of its own fights**. The bias is
anti-correlated with the quantity being measured.

So the hopeful reading -- *two arms under-counted alike, so the comparison
survives* -- **is wrong**. An arm with more war could report **fewer**
combats than an arm with less. Any finding that compared `combats` between
arms could have been ordered backwards, not merely compressed.

**Still not audited:** which recorded findings leant on `combats` or `sacks`.
That is now a job worth doing rather than a caveat worth noting, and it is
section 166.

### And then the actual question, which turned out to be real

With a reader that counts, the doorway matters after all. Three hypotheses died
first, each measured:

| | measured | verdict |
|---|---|---|
| the Totem is never researched | learned in **12/12** | no |
| the AI garrisons every city | door open **36%** of turns | no |
| spirits die before a site exists | **0** did | no |

What is true: at the moment of a loss, **320 Circle towns were blocked by one
of their own and none by an enemy.** The AI's units converge on its towns when
there is a war on, and a war is when spirits die — so the Circle is open when
it is not needed and shut when it is. `ai.ts` already knew the cities are
mostly empty; what it does not say is that they are full exactly when it counts.

### The fix: want the building that has no condition

`DISPERSAL.aiWants` counted the two buildings as interchangeable and they are
not. A Circle works while its town is empty; a Totem works always; **two
Circles satisfy the want while leaving a doorway one of your own soldiers can
shut.** A single count cannot say that, so there is a second want.

`reform-doorway` asks for one Anchor Totem, sits immediately before
`reform-site`, and **falls through to it** where a yard cannot build one —
which is "the Totem if you can, the Circle if you cannot" expressed in the want
list's own machinery rather than new machinery. The three wants above it keep
the priority section 154 gave them.

**Both seed sets, twelve games each**, the lever at 0 against 1:

| | tuned 0 | tuned 1 | held-out 0 | held-out 1 |
|---|---|---|---|---|
| a Totem ever stood | 5/12, t129 | **11/12, t113** | 4/12, t162 | **10/12, t122** |
| doorway open | 36% | **52%** | 31% | **49%** |
| lost with nowhere to go | 36.9 | **24.3** | 43.4 | **25.6** |
| came back, of those that scattered | 84.8% | **88.9%** | 83.6% | **87.8%** |

A third to two fifths fewer spirits lost for want of a doorway, and **the
return rate moves +4.1 and +4.2 points** — the same amount on independent
seeds. That is the second column this project asks for before believing a
swing, and the mechanism reproduces too: **320 Circle towns blocked by one of
their own and none by an enemy** on the tuned set, **399 and none** on the
held-out.

The held-out set makes the case more strongly than the tuned one did, which is
the right way round: left alone, those empires raise a Totem in 4 of 12 games
and not until turn 162.

**What is not claimed.** Cities, units and survivors are up in both want arms,
but the ending columns disagree between the sets — 5/12 against 5/12 on tuned,
8/12 against 6/12 on held-out — so none of it is read as an effect. A Totem
costs 120 shields and 2 upkeep and **that bill is unmeasured**; what has been
measured is only what it buys.

Run the second set with `PROBE_SEEDS=held-out`, which the probe now takes.

### Still open, and now queued as sections 164 and 165

- **The hard counter never fires** — section 164. An exorcist killed **0 of 1535** Unbound
  units in twelve games. `UNBOUND_PLAN.md` promises *"there is always a hard
  counter, so 'hard to kill' never quietly becomes 'impossible to kill'"*, and
  in a played game there is not one. Exorcists exist — a Paladin stands in most
  games — they simply never meet a spirit and kill it. **This is a bigger
  problem than the doorway was** and is its own section.
- **The Spirit Party has never taken in a guest.** `0` across twelve games,
  now that the counter works.
- **Two death paths skip the rule** — section 165. `detonate` and `clubEffects` remove units
  with a direct `state.units.splice` rather than `destroyUnit`, so a spirit
  killed by a sapper's blast or an ogre's club quake never scatters and is
  logged *"does not get up"* — which is precisely what this faction's rule says
  is not guaranteed. 1726 units left the board against 1535 that reached
  `destroyUnit`; the 191 difference is these paths and the disbands.

## 164. The hard counter has never once fired — SHIPPED

`UNBOUND_PLAN.md` builds the faction on one rule and makes **one promise about
it**: *"there is always a hard counter (exorcism), so 'hard to kill' never
quietly becomes 'impossible to kill.'"* Section 150 shipped the counter first,
explicitly for that reason. Section 163 counted it used **0 times in 1535** of
their deaths — a counter inside `scatters()`, not a log-reader figure, since
that section is about one of those.

`tools/exorcistprobe.run.test.ts` asks the four questions between *the unit
exists* and *a spirit was sent back*, every one of them off game state. **All
four links were broken**, which is why no single guess would have fixed it.

### What the probe found

| who | side | advance learned | ever built | first |
|---|---|---|---|---|
| Paladin | Kingdom | 7/12 | 3/12 | turn 231 |
| Warden | Hive | **1/12** | **0/12** | — |
| Bone-Speaker | Horde | **2/12** | **0/12** | — |
| Mystic | Folk | 6/12 (**armed 2/12**) | 3/12 | turn 172 |

> armed exorcist on the board: **222 of 2978 turns (7%)**
> within 3 of a spirit: **1 turn**
> **adjacent to a spirit: 0 turns, ever**
> spirit deaths with one beside: **0 of 2005**

The Hive and the Horde are in every game and **never once build theirs**. The
Mystic learns its unit advance half the time and the advance that *arms* it
twice in twelve — four games fielded a Mystic that could not do the one thing a
Mystic is for. The Paladin, when it comes, comes on turn 231 of about 248.

**They do not lose the fight. They are never in the room.**

### Why: the lists, and the chooser

| side | unlocking advance | where it sits |
|---|---|---|
| Kingdom | `run-you-through` | 23rd of 30 |
| Hive | `caste-warden` | 28th of 32 |
| Horde | `bone-speaker` | **in no list at all** |
| Folk | `signature-mystic` | 8th of 26 |
| anyone | `mystic-exorcism` | **in no list at all** |

A side learns about twenty advances in a game, so 23rd and 28th are past the
end of it. And `chooseProduction` ranks a Paladin on attack, health and price
and cannot see the one property it is bought for — the fifth instance of the
thing `src/ai/wants.ts` exists to retire.

### The fix, in two pieces because there were two breaks

**Research — a situational override in `chooseResearch`.** There was already a
precedent in that function: when somebody is stranded and nobody can build a
boat, the boat jumps the list. This is the same shape. When there is an Unbound
on the map and this side cannot yet field an **armed** exorcist, that advance
jumps the list.

Chosen over reordering four priority lists, and the reason matters: two of the
advances are **in no list at all**, so reordering could not have reached them,
and moving the other two up would change what the Kingdom and the Hive research
in **every** game, including the ones with no Unbound in them. This fires only
when there is something to exorcise.

**Build — a standing `exorcist` want.** Guarded on the same condition, because
against nobody the answer is a tax.

Both read off data rather than adding a list. `exorcistOf` matches `EXORCISTS`
against the creature table — the bible's *"exactly one exorcism-capable unit"*
per faction makes the first match the only match — and `missingExorcismTech`
reads `TECHS` for whichever advance unlocks or arms it. **A sixth faction gets
all of this the day it is given an exorcist.**

### Measured, twelve games

| | before | after |
|---|---|---|
| Warden built | **0/12** | **6/12** |
| Bone-Speaker built | **0/12** | **5/12** |
| Mystic armed | 2/12 | **6/12** |
| Paladin built | 3/12, turn 231 | 6/12, turn 177 |
| armed exorcist on the board | 7% of turns | **42%** |
| within 3 of a spirit | 1 turn | **416 (14%)** |
| adjacent to a spirit | **0 turns** | **134 (4%)** |
| spirit deaths with one beside | **0 of 2005** | **86 of 2015** |

**What it did to the faction it counters**, both sets, their non-Effigy
deaths across twelve games each:

| | tuned, broken | tuned, working | held-out, broken | held-out, working |
|---|---|---|---|---|
| units that left the board | 1726 | 1730 | 1544 | 1540 |
| scattered | 1048 | 1046 | 973 | 991 |
| died with no site | 292 | 329 | 282 | 262 |
| **killed outright by an exorcist** | **~0** | **~53** | **~0** | **~57** |
| came back, of those that scattered | 88.9% | 89.2% | 87.8% | 85.4% |

**The kill count replicates** -- about fifty-five a dozen games on either set,
from none -- and that is the claim this section rests on.

**Nothing about whether it hurt them replicates.** Their own columns move in
*opposite directions* between the sets: cities 5.3 to 6.7 and units 55.4 to
64.1 on the tuned seeds, cities 6.1 to 5.6 and units 50.5 to 45.0 on the
held-out; the return rate goes +0.3 points one way and -2.4 the other. Two
sets disagreeing in **sign** is what noise looks like, so **no claim is made
that this is or is not a nerf.** Twelve games of diverging arms cannot say.

What can be said is narrower and is the part that mattered: the mechanic is
untouched. Roughly the same number come apart and roughly the same share
gather again on both sets. The counter kills about four and a half a game and
does not otherwise reach into the rule.

**The held-out set agrees**, and a shade more strongly:

| after the fix | tuned | held-out |
|---|---|---|
| Warden built | 6/12 | **7/12** |
| Bone-Speaker built | 5/12 | **7/12** |
| within 3 of a spirit | 14% of turns | 16% |
| adjacent to a spirit | 4% (134) | **6% (175)** |
| spirit deaths with one beside | 86/2015 | **110/1824** |

Worth noticing in that table: on the held-out seeds *learned* and *built* are
the **same number** for the Warden, the Bone-Speaker and the Mystic. The want
buys one the turn it can, which is what a want that the chooser could never
see looks like once it is declared.

Both the existence figures and the balance columns now have two sets. The
existence ones needed no second set anyway: the Horde building nought
Bone-Speakers in twelve games is a consequence of `bone-speaker` being in no
priority list, which is a fact about the list and not about the seeds.

### Worth knowing before section 155 merges

On this branch `exorcises()` is a **certainty**. PR #172 turns it into a
**0.75 roll** with two Hive Warden upgrades buying it back up. So the day that
merges, this counter fires about a quarter less often than measured here, and
the two sections meet. Neither number has been measured against the other.

### Still open

- **Nothing routes an exorcist towards a spirit.** It is built now and it is
  in the war now, but `nearestEnemyTarget` sees a soldier: 4% of turns adjacent
  is contact, not a hunt. Whether that wants fixing is a design question — a
  counter that seeks its quarry is a different promise from one that exists.
- **`EXORCISM.aiWants` is 1 and unmeasured** against 2.

---

## 165. Two death paths skip the faction's own rule — SHIPPED

`destroyUnit` is *"the one door out of the game"* and its comment says so:

> The hook is here rather than at the two call sites in `movement.ts` because
> this is the one door out of the game: a rule installed at the call sites
> would have been true of a fight and false of everything else, and the three
> sections after it would each have found a new way to kill something.

**Two things found a new way anyway.** `detonate` (a sapper going up) and
`clubEffects` (an ogre's club quake) remove their victims with a direct
`state.units.splice` and never call it. So an Unbound unit killed by either:

- **does not scatter**, whatever sites are standing;
- is not offered to a Spirit Party by `inviteIn`;
- earns its killer no experience and no bounty;
- and is logged **"does not get up"** — which is precisely the sentence this
  faction's rule exists to make untrue.

### Measured first, and it is rarer than the gap suggested

The queued version of this entry read the section 163 figures as *"1726 left
the board against 1535 that reached `destroyUnit`, the 191 difference is these
two paths plus the disbands"*. **That was a wrong reading of the gap**, and
counting the two log lines directly says so:

> killed by a path that skips `destroyUnit` entirely: **4 blasted, 0 clubbed
> (0.2%)** of 1730

The other ~190 are not missed deaths at all. They are units leaving the board
for reasons that are **not** deaths — a settler becoming a city in
`city.ts`, a Princess becoming an heir, cargo going down with a ship — and
every one of those is correctly outside `destroyUnit`. So there is no third
silent door, which is the more reassuring half of the finding.

That settles what kind of work this is: **a correctness fix with no balance
consequence**, and no sweep beside it. It is still worth doing, because it is
the same shape as the zero-health winner section 155 found — a death that did
not go through the one function every death is supposed to go through — and
that one sat unnoticed from section 11 until something finally made it fire.

### The fix

Both loops now call `destroyUnit(state, victim, cause, killer)` instead of
splicing. The `cause` argument is what makes it a replacement rather than an
addition: `destroyUnit` logs `${name} ${cause}.`, so a player reads the same
line as before — and a spirit that comes apart instead reads the scatter line
rather than both.

The worry recorded when this was queued — *"both splice during a loop, and
reentering `destroyUnit` mid-blast is how a one-line fix becomes a different
bug"* — turned out not to bite, and the reason is worth keeping: **`killed` is
built before any of it runs, and it is `killed` that is walked, not
`state.units`.** So `destroyUnit` removing from the latter, or spawning into
it, cannot disturb the iteration. Naming the sapper or the ogre as the
`killer` also matters: that is the argument `scatter` asks about, and neither
is an exorcist, so a spirit caught in a blast scatters, which is what the rule
says should happen.

**The `maxHp` note, and how it resolved itself.** Both computed damage from
`unitType(victim.type).hp`, which ignores a raised copy's halved health and an
upgrade's added health. `maxHp` does not exist on `main` — it arrives with
section 155 — so this was written down as *"nothing to fix here, something to
fix there"*.

**There was nothing to fix there either.** Section 155's own `maxHp` refactor
had already caught both, and merging the two proved it: `detonate` and
`clubEffects` came out computing `maxHp(victim) * power` from that side and
calling `destroyUnit` from this one, on neighbouring lines, without a
conflict. The two sections turned out to be fixing different halves of the
same two functions, neither knowing about the other.

---

## 166. Re-read every finding that quoted a fight count — DONE

Section 163 fixed the sweep's log reader; the follow-up measured that the old
one saw **6% of fights**, biased against busy games. This is the audit that
left behind: which recorded findings leant on it, and which of them move.

### First, what the column actually was

Not "fights, undercounted". The old reader stopped the moment `log()` began
trimming at 400 entries, so the question is *when does that happen*. Measured
over the same twelve games:

> the log first held 400 entries on turn **68** on average — 65 to 76, in
> **12 of 12 games** — while those games ran 167 to 301 turns.

So every `fights` figure in this document is **fights in roughly turns 1–68**,
and the window is *shorter* in a busier game because its log fills sooner. It
is not a scaled version of the whole-game count; it is a different quantity
with a ragged edge. `tools/out/window-check.md` has the per-seed detail.

That gives the rule the rest of this audit runs on:

| the claim | what it is now |
|---|---|
| an absolute figure, "N fights a game" | **wrong by ~16x**, and it means the opening quarter |
| a reported **rise** in fights between arms | **conservative** — the real rise is at least that |
| a reported **fall** | **unreliable** — a busier arm reports fewer |
| a figure about something that happens **after turn 68** | **incapable of being anything but zero** |

### One finding is an artefact, and it is not a small one

**Section 135 slice 3b: "the Hive never swings."** The table read

> `tuned 14.8 fights a game, swung by [p0 2.7, p1 8.5, p2 3.7]` — "p0 is the
> Horde, p1 the Kingdom, p2 the wilds. **The Hive is p3, and it does not
> appear at all.** Zero swings across twelve games."

**The Hive arrives around turn 100. The window shut on turn 68.** That zero was
never capable of being anything else: it is a count of a faction taken entirely
from turns before the faction exists.

The conclusion drawn from it — that the Hivekin's diplomacy table binds nothing
— may still be true. The probe beside it walked the chain and found the Hive
signs treaties in one of six tuned games and three of six held-out, which is
state-derived and stands. But **the evidence that it never fights is void**,
and "a treaty stops fighting, so a fight count that does not move by one is a
treaty binding nothing" rested on it. Queued as section 167.

### One finding is strengthened

**Section 155: "`better-part-of-valour` fired zero times in 2160 fights."** The
zero came from a counter and stands. The denominator did not: 2160 was a sweep
figure, so the real number of fights those games contained is **something like
thirty-five thousand**. The rule was deader than recorded, not less dead.

### Two kinds of claim that survive untouched

**Identity checks.** Section 135's *"`fights` moving by exactly +0.000 — 2217
against 2217, differing in not one seed"* is valid **regardless of the bug**:
identical games produce identical counts under either reader, and the real
evidence there was 80 of 108 seeds byte-identical anyway.

**Every conclusion that rests on something else.** This is most of them. The
roads arc, the keeper-in-every-city disaster, the calm-5 correction, the
Hivekin starting budget — each puts `fights` in a table of six or seven
columns beside wins, cities, population, advances and captures, and the
conclusion is carried by those. Spot-checking the four with p-values on
`fights`:

| finding | what it concluded from | the `fights` row |
|---|---|---|
| roads help the AI | cities +1.19, population +9.3 | −4.8, unreliable (a fall) |
| a keeper in every city is a disaster | **36 games flipped** to the Kingdom | +20.5, conservative (a rise) |
| section 113's correction | 24 games flipped, p = 0.041 | −2.7, unreliable |
| calm 5 | Horde 65% → 47% | −4.12, unreliable |

**No conclusion in this document is overturned by the reader bug except the
Hive's.** That is the result, and it is a better one than the measurement
deserved — the queue has been in the habit of reading the whole table rather
than the one column, and that habit is what saved it.

### What to do with the numbers that are wrong

Not delete them. Every `fights` figure in this document now means *"fights in
the opening sixty-eight turns, measured with a ragged edge"*, which is still a
fact about the game. They are left in place with this section to read them
against, rather than rewritten into a false tidiness — and the sweeps that
produce new ones now count properly.

### And a third instance of the reader, found by asking where the number came from

The swing count came from `tools/hivetalkprobe.run.test.ts`, which read
forward from an index with a comment saying it did so *"because `log()` keeps
only the last 400 entries"* — the right worry and the wrong fix, for the third
time in this codebase. **Fixed here**, anchored by reference like the others.

That makes four readers, three of which were wrong: `sweep.ts`,
`unboundprobe`, `hivetalkprobe` broken; `hiveprobe` correct all along. The one
that got it right is the one the other three were eventually fixed to match.

### Still open

- **Section 167**: re-run section 135 slice 3b's swing count — the probe is
  fixed, so it is a run rather than a repair — and find out whether the Hive
  fights.
- The `sacks` column has the same provenance and has not been spot-checked.
  It appears in section 113's difficulty table and section 115's raider work,
  both of which read it beside wins and cities rather than alone.

---

## 167. Does the Hive ever swing? Yes, constantly — DONE

Section 166 found that section 135 slice 3b's *"the Hive is p3, and it does not
appear at all — zero swings across twelve games"* was taken from turns 1 to 68
of games in which the Hive arrives around turn 100. This re-ran it with the
reader fixed.

### It swings, and the old figure was out by a factor of twenty-six

| a game | old reader | fixed |
|---|---|---|
| total fights, tuned | 14.8 | **391.6** |
| total fights, held-out | 19.8 | **441.7** |
| **the Hive's own swings, tuned** | **"does not appear at all"** | **16.6** |
| **the Hive's own swings, held-out** | **"does not appear at all"** | **37.9** |

So *"a treaty stops fighting, so a fight count that does not move by one is a
treaty binding nothing"* is **not void but false**. There is a great deal of
fighting, and the Hive is doing a sixth of it.

### And the treaty still cannot be shown to bind anything — for a new reason

The obvious next question is whether the Hive loses less while bound. As a
rate, which is the only way the two are comparable:

| | bound | free |
|---|---|---|
| tuned | 0.070 a half-turn (**115** half-turns) | 0.064 (8305) |
| held-out | 0.068 (**103**) | 0.082 (8338) |

The two sets **disagree in sign** — bound is worse on the tuned seeds and
better on the held-out — so there is no effect here to read, and about eight
losses on each side of it.

**But the denominator is the finding.** The Hive spends **1.3% of its
existence bound by a treaty**: 115 half-turns of 8420, and 103 of 8441.

### Which moves the problem, and makes it a better one

Section 135 concluded *the table binds nothing*. The evidence for that was
void, and the replacement evidence says something different and more useful:
**the table is not failing to bind, it is failing to be used.**

| | tuned | held-out |
|---|---|---|
| the Hive existed | 9/9 | 9/9 |
| could talk | 9/9 | 9/9 |
| had fought lately | 9/9 | 9/9 |
| wanted peace past the bar | 9/9 | 8/9 |
| made an offer | 9/9 | 8/9 |
| **signed** | **2/9** | **3/9** |
| first signature | turn 86 | turn 115 |

Every rung of the ladder holds until the last one. They can talk, they have a
reason to, they want it enough, they ask — and it is agreed in a quarter to a
third of games, late, for twenty turns. A rule that applies to 1.3% of a
faction's life cannot be measured and cannot matter, whichever way it would
have gone.

### What this does not say

It does **not** say the table should bind harder, or that peace should be
easier to reach. Those are design questions and the numbers above do not
answer either. What the numbers say is only that **the current shape is
unmeasurable**: any change to what a treaty *does* will be invisible until a
treaty is in force for more than a hundredth of a game.

So the lever worth looking at first is **how often and how early one is
signed**, not what it is worth once signed. `DIPLOMACY_AI.asks` at 0.35 is the
bar they clear 9 times in 9; whatever stops the other side agreeing is on the
far side of that and has not been probed.

### Still open

- **Why does an offer fail?** Nine offers, two signatures, on the tuned set.
  The probe walks the asking side's chain and stops where the answering side
  begins. That is the next probe, and it is section 168.
- The `sacks` column still has the section 166 provenance and is unaudited.

---

## 168. Why does an offer fail? Because the asker is weak — DONE

Section 167 found the Hive asking for peace in nine games of nine and getting
it in two, and left the refusal unexamined because `hivetalkprobe` is built
around the asking side. This instruments the reply.

`aiAccepts` can refuse exactly two ways, so the question is small:

```ts
if (!willTalkTo(state, me.id, them.id)) return false;   // the standing gate
const want = wantPeace(state, me, them) + terms.gold / DIPLOMACY_AI.goldScale;
return want >= 0;                                        // the sum
```

### It is always the sum, and the gate is dead

> **Corrected by section 170, and this heading is wrong.** The gate is not
> dead. Standing reaches -30 or below in **113 of 136 pair-games and 18 games
> of 18**, bottoms out on the **-50 floor** in the median pair-game, and sixty
> per cent of all pair-turns are spent below the gate.
>
> The reason this section saw zero is that its sample was **conditioned on the
> gate having already passed**. `withOne` tests `willTalkTo` at line 365 and
> the asker never asks; `aiAccepts` tests the identical symmetric value at line
> 288. Every offer that reaches the gate below has already passed it. "213
> refusals, zero gate firings" is a tautology, not a measurement.
>
> Everything in this section about **the sum** stands, for the offers that get
> made. What it describes is a filtered population: the pairs still on speaking
> terms. Section 170 has the figures and the mechanism.

**213 refusals across both seed sets. The standing gate fired in none of
them.**

`willTalkTo` refuses below `DIPLOMACY_AI.refuses`, which is **-30** — inside
the **Angered** band, which runs from -50 to -29. In eighteen games of
six-sided war, standing never once got there. The floor section 135 asked for
is in the code and has never been reached.

That is not the same as saying it should move. It says only that the rule
currently decides nothing, so the Angered band is flavour rather than
mechanism, and nobody has established which it should be.

### And the refusals are not near misses

How far short the sum fell, over every refusal:

| | tuned | held-out |
|---|---|---|
| n | 104 | 109 |
| worst | -1.98 | -2.10 |
| p25 | -1.31 | -1.13 |
| **median** | **-0.72** | **-0.43** |
| p75 | -0.28 | -0.18 |
| closest | -0.01 | -0.01 |

A quarter land within 0.28 of agreement and some within a hundredth, so the
bar is not absurd. But the median is a long way out. **Moving a threshold
would buy the top quartile and nothing else.**

### Who is refused, and it is specifically the Hive

| asker → answerer | accepted | refused |
|---|---|---|
| **hivekin → human** | 1 / 2 | **27 / 15** |
| **hivekin → orc** | 0 / 0 | **20 / 15** |
| **hivekin → unbound** | 2 / 0 | 5 / **15** |
| orc → human | **19 / 19** | 3 / 7 |
| wandering → human | 5 / 1 | 5 / 3 |
| unbound → human | 3 / 9 | 4 / 13 |

(tuned / held-out.) The Hive asks about 55 times a set and is agreed with
three times. **The same human AI accepts the Horde in 19 of 22 and the Hive in
1 of 28.** It is not that peace is hard; it is that peace with the Hive is.

### The mechanism, and it is structural rather than a bad number

`wantPeace` opens with the strength ratio:

```ts
let want = Math.max(-1.5, Math.min(1.5, theirs / mine - 1));
```

*"Weaker than them is a reason; stronger is a reason the other way."* Which is
right, and symmetric, and between two empires that grew up together it works —
the Horde and the Kingdom are comparably matched, the ratio sits near 1, and
the small terms (lean, a long war, losses) tip it over. Hence 19 of 22.

**The Hive is not comparably matched, and cannot be.** It arrives around turn
100 into a world that has been growing since turn 1, so it is weak, so
`hiveWants` makes it ask — and *everyone it asks is strong precisely because
the Hive is the latecomer*. The thing that makes it want peace is the thing
that makes the answer no.

**So peace is offered exactly when it will be refused**, and a treaty covering
1.3% of the Hive's existence (section 167) is the arithmetic working, not
failing.

### The design question this now has something under it

Nobody has established that a latecomer *should* be able to make peace, and
this section does not establish it either. What it establishes is that **under
the current sum it structurally cannot**, which was previously unknown and
which the asking-side probe could never have found.

Three shapes, if it is worth changing, cheapest first:

- **Let gold do more.** `aiTerms` only offers gold when the strength ratio
  passes 1.3 or 0.8, so most offers carry **nothing**. A weak asker that
  opened its purse would convert the top quartile, which is the quarter within
  0.28. The smallest change with a measurable effect.
- **Make a latecomer's weakness an argument rather than a liability.** The
  strength ratio reads a weak asker as somebody to finish off. A term for *how
  recently they arrived*, or for a side nobody has fought long, would cut the
  other way.
- **Decide the Angered band means something**, or retire it. It is in the code
  and has never fired.

Nothing above is recommended. They are the three places the sum could move.

### Still open

- ~~**What standing actually reaches.**~~ **Answered by section 170**, and it
  reverses this section's conclusion: standing reaches the gate in 18 games of
  18 and the median pair-game ends on the -50 floor. The gate fires constantly,
  upstream of what was counted here.

## 169. It was never the price. It is the road, and nobody chose its length

Section 161 repriced the Hive's ending because the Hive won too much, and it
worked -- 27% to 21% against an even 20%. This asked the question one column
over, which nothing had asked: **do the other four sides ever reach an ending
at all?**

They mostly do not, and the reason is not what anything in this file had
assumed.

### The table that answers it

Depth and road are read off `TECHS` and are exact rather than sampled. The
counts are `tools/out/endings.md` and `endings-held-out.md`, nine games each.
Win shares are section 161's shipped arm, 108 games each set.

| faction | ending advance | depth | road, cumulative beakers | learned it | wins |
|---|---|---|---|---|---|
| **hivekin** | `all-is-the-hive` | **4** | **165** | **18/18** | 21% |
| orc | `somebody-knocked` | 6 | 430 | 5/18 | 15% |
| wandering | `nowhere-left-but-up` | 6 | 700 | 4/18 | **3%** |
| human | `do-not-touch` | 6 | 965 | 10/18 | 30% |
| **unbound** | `arrangement-permanent` | **7** | **1035** | **3/18** | **6%** |

**The Hive's road is 165 beakers. The Unbound's is 1035 -- 6.3 times as far.**
The Hive learns its ending advance in every game ever measured; the Unbound
learn theirs in three of eighteen. Learning it is monotone in road length
across all five sides, and nothing in the game connects the two numbers, so
nothing could have noticed.

> **Corrected by section 172. The table above is a description and the causal
> reading of it was wrong.** Moving the Hive's road from 165 to 300 to 430 --
> one faction, nothing else touched, 324 games -- left its win share at 20.4%,
> 23.1% and 16.7%, non-monotone, with the two seed sets disagreeing on
> direction, and the Hive still reaching and winning by its ending in every
> arm.
>
> Road length across five factions covaries with income, tree depth, arrival
> turn and whether the ending is that side's only route to a win at all, so the
> correlation compared five different games. In the same run the **Horde swings
> 8.3 points from a lever that cannot touch it**, against the Hive's 3.7 from
> the lever that can.
>
> A table with five rows and a monotone column is not an experiment. The rest
> of this section -- the probes, the establishment figures, the self-blocking
> counts -- is unaffected.

### Which is why section 161's reprice moved so little

Price is the second-order term. Three sides pay **exactly 1000** for their
three works -- orc, wandering and unbound -- and win 15%, 3% and 6%. The
Kingdom pays the **most** at 1200 and wins the **most** at 30%. Across the
five sides the works price has no relationship to the win share at all.

| faction | three works | total |
|---|---|---|
| hivekin | 240 + 240 + 320 | **800** (lerped to 800-1333) |
| orc | 300 + 300 + 400 | 1000 |
| wandering | 300 + 300 + 400 | 1000 |
| unbound | 300 + 300 + 400 | 1000 |
| human | 360 + 360 + 480 | 1200 |

Section 161 was not wrong -- the Hive did win too much and the works were
cheap -- but it corrected the smaller of the two asymmetries it was sitting on
and could not see the larger one from where it stood, because it measured one
faction's price across three arms rather than five factions' roads across one.

### This is the same mistake for the fourth time, and now it has a count

Section 125 gave the Hive the shortest road in the game **deliberately**: at
the time they could not win at all, and the game had **three** sides. Sections
142 and 152 added two more. Section 161 wrote the lesson down -- *"nobody
re-asks a balance target when a faction is added"* -- and then the thing it
had just said went unchecked in the next column over.

The four instances, so the fifth is cheaper to spot: section 160's arrival
order, section 136's turn-ninety anchor, section 125's three-sided win target,
and now section 125's road length.

### The Wandering Folk: section 160 fixed the half nobody was measuring

Section 157 measured them at **5 of 18 establishing**, with thirteen games
ending on `founders 2, techs 1, gold 50 -> 50` -- never built a unit, never
finished an advance, never earned a coin. That was **before** section 160's
arrival shuffle. Re-run on both seed sets:

| | section 157 | tuned | held-out |
|---|---|---|---|
| alive at the end | 5/18 | **9/18** | **12/18** |
| stalled on `founders 2, techs 1` | **13/18** | 6/18 | 3/18 |
| founders ever built | 2 to 23 | 8.4 | 10.0 |
| cities, best -> end | 1 -> 0 (stalled) | 4.8 -> 3.3 | 6.3 -> 4.7 |
| advances | 1 (stalled) | 14.2 | 18.7 |

Establishment roughly doubled and **the win share did not move off 3%**. They
are no longer killed on arrival; they are stopped 700 beakers short of the only
ending they have. The two findings are not in conflict -- they are the two
halves of one game, and section 157 could only see the first.

### The Unbound: the army is not the problem, and section 156 can be closed

Section 156's open item asked *"why the Unbound cannot convert"* and named the
probe: count what their army does. Their army is fine.

| | tuned | held-out |
|---|---|---|
| alive at the end | 10/12 | 10/12 |
| cities | 5.8 | 5.6 |
| units | **57.3** | **40.5** |
| advances | 21.2 | 18.9 |
| **ending advance reached** | **7/12** | **4/12** |
| **works standing** | **0.7 of 3** | **0.5 of 3** |
| doorway shut, of turns it exists | 24% | 31% |
| ever fielded an Archon | 3/12 | 1/12 |

Five or six cities and forty to fifty-seven units, and half a work. Whatever
the Unbound's problem is, it was never that nobody turned up.

### And their own army shuts their own door, 670 times in 24 games

The largest single number either probe produced, and both sets agree:

| at a loss, a Circle town was blocked by... | tuned | held-out |
|---|---|---|
| **one of their own units** | **301** | **369** |
| somebody else's | 0 | 6 |

`reformSites` excludes a Circle city if **any** unit stands on it, which was
written to stop an enemy stack camping the door. Measured, the enemy does it
**six times in twenty-four games** and the Unbound do it to themselves **six
hundred and seventy**. A faction whose rule fields forty-plus units is its own
counter, and the clause meant to protect the door is what closes it.

Not fixed here, because "ignore your own units" and "ignore your own units
unless the city is besieged" are different rules and nobody has chosen.

### Three smaller things the probes settled in passing

- **`GUEST_LIST` is not a permanent zero.** Guests taken in: **0 of 12 tuned,
  2 of 12 held-out**. Sections 156 and 163 both recorded a flat zero and this
  one nearly did too; it fires, rarely. What the rate *should* be is still
  unestablished.
- **Section 165's fix holds in played games.** `0 blasted, 0 clubbed (0.0%)`
  on both sets, where the two death paths used to skip `destroyUnit` entirely.
  That had only ever been shown in its own test.
- **`MOODS` says seven and holds six.** `sim/diplomacy.ts` opens the ladder
  with *"The seven names, worst first"* over a six-entry array. Harmless --
  every reader is a loop -- but it is the ninth or tenth hand-maintained list
  in this file and nothing asserts the count.

### A probe that accepted a flag and ignored it

`wandererprobe` took `PROBE_SEEDS=held-out`, ignored it, replayed the same
eighteen games and overwrote its report with figures **identical to the
decimal**. Which is indistinguishable, from the outside, from a finding that
reproduced perfectly on a second seed set -- the most convincing possible
output and entirely worthless. It was caught only because the identity was too
good.

Fixed: it honours the flag and writes `wanderer-probe-held-out.md`. The salt
stays `wanderers` so section 157's 5-of-18 remains comparable. This is the
fourth probe this arc whose reader was wrong -- sections 166, 167 and the two
in 163 -- and the second failure mode: not a reader that under-counts, but a
flag that silently does nothing.

### Shipped

- `tools/standingprobe.run.test.ts` and `npm run standingprobe`, which is
  section 168's one open item: it samples `standing` for every **met** pair
  every half-turn through `playGame`'s watch hook. An observer, not a counter
  in the rule, because `standing` is a pure read through `peek` and so moves no
  RNG; and met-only, because an unmet pair reads 0 and would bury the
  distribution under fake zeroes. **Run on both sets in section 170**, which
  reverses section 168's conclusion about the gate.
- `wandererprobe` honours `PROBE_SEEDS`.

### Still open

- ~~**The road lengths themselves.**~~ **Answered by section 172, and the
  answer is no.** The knob was built (`ENDING_ROAD`) and swept over 324 games;
  tripling the Hive's road moves nothing, and the mechanism this item assumed
  does not exist. The spread is still unchosen and now known not to matter.
- ~~**Whether a short road is even the right fix.**~~ **Moot.** Neither
  direction is a fix, because the lever is inert in the direction that was
  measurable.
- **The Unbound's self-blocking clause**, above.
- **`GUEST_LIST`'s intended rate**, above.

## 170. The gate was never dead. Section 168 was looking down the wrong barrel

Section 168 found that `aiAccepts`'s standing gate fired in **none of 213
refusals**, and concluded that *"the rule currently decides nothing, so the
Angered band is flavour rather than mechanism"*. It was careful to say it had
measured refusals rather than standing and that the distribution was unknown.

The distribution is now known and **it says the opposite**. Both seed sets,
eighteen games each, `tools/out/standing.md` and `standing-held-out.md`:

| | tuned | held-out |
|---|---|---|
| pairs that met | 136 of 180 | 137 of 180 |
| **pair-games reaching -30 or below** | **113 of 136** | **116 of 137** |
| **games containing one** | **18 of 18** | **18 of 18** |
| pair-games that ever went negative | 133 of 136 | 135 of 137 |
| median worst a pair reached | **-50** | **-50** |
| mean worst | -42.6 | -43.5 |

The median pair-game does not merely reach the Angered band. It bottoms out on
**the floor of the scale**, -50, and it does so in five sides out of five.

### Where pairs spend their lives

| band | tuned | held-out |
|---|---|---|
| Joyful | 2.1% | 1.7% |
| Peace | 4.1% | 5.3% |
| Uneasy | 20.3% | 18.0% |
| Concerned | 7.7% | 6.1% |
| Tense | 7.4% | 7.3% |
| **Angered** | **58.4%** | **61.6%** |

Six-sided war spends roughly **sixty per cent of all pair-turns below the
gate**. Section 135's floor is not decorative and never was.

### So why did section 168 see zero?

**Because the sample was conditioned on the gate having already passed**, and
no number of extra games would ever have shown it. `withOne` in
`ai/diplomacy.ts`:

```ts
const willTalk = willTalkTo(state, me.id, them.id);
...
if (!willTalk) return;              // line 365 -- the asker never asks
...
propose(state, aiTerms(state, me, them));
```

and `aiAccepts`:

```ts
if (!willTalkTo(state, me.id, them.id)) return false;   // line 288
```

`pairKey` sorts its arguments, so one record holds one `standing` for the pair
and **`willTalkTo(a, b)` and `willTalkTo(b, a)` are the same number**. The
asker tests it at line 365 and declines to speak; the answerer tests the
identical value at line 288. Every offer that reaches line 288 has already
passed the test line 288 is about to apply.

**The gate in `aiAccepts` cannot fire on an AI's offer.** Section 168's "213
refusals, zero gate firings" is not a measurement of standing. It is a
tautology, and it reported a structural certainty as an empirical finding.

The line is not dead code: a **human** player's offer reaches `propose` and
then `aiAccepts` without `withOne` ever having gated it, so for a human asker
line 288 is the only gate there is. It is dead for exactly the population
section 168 sampled -- AI against AI -- which is all a sweep contains.

### What this does to section 168's three options

Section 168 offered three places the sum could move and recommended none. One
of them is now answered and one has lost its premise:

- **"Decide the Angered band means something, or retire it."** Answered. It
  means a great deal: it suppresses offers across sixty per cent of pair-turns,
  silently, at a line nobody was watching. Retiring it would be a large
  behavioural change rather than tidying up a dead rule.
- **"Let gold do more."** Unaffected and still the cheapest lever.
- **The refusal distribution** -- median -0.72 and -0.43 short -- is still
  correct for the offers that *get made*. It is now known to describe a
  **filtered** population: the pairs civil enough to be on speaking terms at
  all. The quarter within 0.28 of agreement is a quarter of that remnant, not
  of all hostile pairs.

### And the Hive's refusals are a selection effect too

Section 168's sharpest number was that the same human AI accepts the Horde in
19 of 22 and the Hive in 1 of 28, and explained it by the strength ratio: the
Hive arrives late, so it is weak, so everyone it asks is strong. That
explanation survives, but it is now **half** of one.

The Hive is held at a mean worst of **-46.9 and -46.6**, the angriest of the
five sides on both sets. So the Hive's offers are not merely refused on the
sum -- most of the offers it would have made were never made at all, and the
28 that reached an answer are the civil tail of its relationships.

### The lesson, which is the one this file keeps relearning

A zero means one of two things and they are not close: *the rule never
happened*, or *the rule was upstream of what you counted*. Sections 163 and
164 found the first. This is the second, and it is harder, because the counter
was correct, the sample was real, and the conclusion was still backwards.

The check that would have caught it is cheap and worth naming: **before
concluding a branch never fires, find the other call sites of its condition.**
There were two.

### Shipped

- `tools/standingprobe.run.test.ts` run on both sets, and its figures above.
- Section 168's open item closed, and its conclusion about the Angered band
  corrected in place.

### Still open

- **Whether the floor should be the floor.** Sixty per cent of pair-turns
  below -30 means most of this game's relationships are past talking, which
  may be correct for a game about two hordes and three latecomers, or may mean
  `DIPLOMACY_AI.refuses` is set where nothing can escape it. Unmeasured, and
  it is an arm: -30 against -40 against off.
- **Nothing ever climbs out.** `forgets: 1` only ever walks standing back
  toward zero, and the median pair still ends on -50. Whether a pair can
  recover from the floor at all has not been measured, only assumed.
- **The human asker's path through line 288** is the one place the gate is
  live, and no probe plays a human.

## 172. The road is not the reason. Section 169 measured a confound

324 games, three arms, two seed sets. The sweep's own estimate was *"about 81
minutes (49-105)"*; it took **100.5 minutes at 18.6s a game**.

Section 169 found that how often a side learns its ending advance is monotone
in the cumulative cost of the road to it, across all five factions, and read
that as the explanation for the win shares. Jeremy ruled on it: *"Hivekin
lengthen to match the others more closely."*

**Measured by moving that one number and nothing else, the road does not do
anything at all.**

### The answer

`ENDING_ROAD.hivekin`, which multiplies the cost of `all-is-the-hive` and
reaches nothing else in the game. Wins per 108 games:

| arm | road | hivekin | advances | still wins by its own ending |
|---|---|---|---|---|
| `as shipped` | 165 | **22 (20.4%)** | 16.5 / 19.5 | 8 / 14 |
| `twice the road` | 300 | **25 (23.1%)** | 17.1 / 19.0 | 8 / 16 |
| `horde parity` | 430 | **18 (16.7%)** | 16.4 / 17.3 | 6 / 10 |

Not monotone, and the two sets do not agree on a direction: tuned runs 8, 9, 7
and held-out runs 14, 16, 11. Tripling what the advance costs -- 100 beakers to
365 -- moves the Hive's win share by less than four points, in no consistent
direction, and **they still reach the ending and still win with it in every
arm**.

### And it is not section 125's cliff either

The arms were built expecting a cliff, because section 125 measured roads of
860, 710 and 610 at **0 wins of 12** with `advances` pinned at **11.8** in
every arm. That was the prediction to check: if `advances` pinned near 12
again, the lever could not deliver the ruling at any setting.

`advances` did not pin. It sits at **16.4 to 19.5 in all three arms**, barely
moving. Section 125's cliff is gone -- section 153's stagger replaced the
turn-105 arrival and the Hive now has a far longer life and more income than
the 9.9 beakers a turn that made it -- and what replaced the cliff is not a
slope. **The Hive simply absorbs the cost.** 265 extra beakers is one advance
of seventeen, in a game it now has three hundred turns to play.

### The four untouched factions are the noise gauge, and they are the finding

`ENDING_ROAD.hivekin` cannot affect anybody else. So every move in the other
four columns is chance, by construction, and this sweep measures its own noise
floor for free:

| | `as shipped` | `twice the road` | `horde parity` | swing |
|---|---|---|---|---|
| orc | 14 (13.0%) | 15 (13.9%) | **23 (21.3%)** | **8.3 pts** |
| human | 34 (31.5%) | **40 (37.0%)** | 37 (34.3%) | 5.5 pts |
| unbound | 10 (9.3%) | 10 (9.3%) | 9 (8.3%) | 1.0 pt |
| wandering | 3 (2.8%) | 3 (2.8%) | 4 (3.7%) | 0.9 pt |
| **hivekin** (the lever) | 22 (20.4%) | 25 (23.1%) | 18 (16.7%) | **3.7 pts** |
| unfinished | 25 | 15 | 17 | |

**The Horde swings 8.3 points from nothing whatsoever, and the faction the
lever actually moves swings 3.7.** An arm-to-arm swing of eight points is
inside chance in this design, which is a sharper version of
`sweep-noise-at-108-games` than that memory had: it is not an estimate of the
noise band, it is a direct observation of it, in the same run.

Anything read off the Hive's column here would have been read off noise. The
honest reading is that the lever is **inert**.

### Why section 169's table was wrong, and it is a textbook confound

Section 169 compared **five different factions** and found road length tracked
how often each learned its ending. Road length across those five covaries with
every other thing that differs between them -- income per turn, how deep their
tree is, what turn they arrive, how many cities they hold, and crucially
**whether the ending is their only route to a win at all**. The Kingdom has the
second-longest road and the most wins because it also wins by dominance and
points; the Hive's every win is its own ending.

So the correlation was real and the causal claim on top of it was not. Moving
the road **within one faction**, holding all of that fixed, is the controlled
version of the same question, and it answers no.

This is `attribution-needs-the-same-bar` in a shape that memory does not cover:
not a rare-event count read too confidently, but a five-point cross-sectional
correlation that looked like a mechanism. **A table with five rows and a
monotone column is not an experiment.** The giveaway available at the time and
not taken: section 125 had already run the intervention and found the road
moved the Hive from 2/12 to 0/12 -- a lever worth two wins in twelve, not the
thing holding the other four factions down.

### What this means for the Hive, which is that it was already finished

The control arm puts the Hive on **20.4% against an even share of 20%** for
five sides. Section 161 landed it there by repricing the works, and section 169
reopened a question that was closed, on the strength of a correlation.

Jeremy's ruling was made on section 169's table and the ruling is not wrong --
it is unexecutable, because the lever it would act through does not move the
outcome. Nothing is shipped. `ENDING_ROAD` stays at 1 for all five.

### So the live problem is unchanged and it is the latecomers

| | share | even share |
|---|---|---|
| human | 31.5% | 20% |
| hivekin | 20.4% | 20% |
| orc | 13.0% | 20% |
| **unbound** | **9.3%** | 20% |
| **wandering** | **2.8%** | 20% |

The Wandering Folk win three games in a hundred and eight, which is where
section 156 found them, where section 160 left them after doubling their
establishment, and where this leaves them after three arms that had nothing to
do with them. **Their road was never the reason, so shortening it was never
going to be the fix** -- which this sweep establishes as firmly for them as for
the Hive, since the mechanism it refutes is the same one.

### Shipped

- `ENDING_ROAD` stays, at 1 for every faction. It is a measured dead end rather
  than an untried idea now, which is worth more than deleting it: the next
  section tempted by road length has a 324-game answer.
- Section 169's road table corrected in place: kept as a description, with the
  causal reading struck.

### Still open

- ~~**Why the Wandering Folk win 3%.**~~ **Throughput measured in section 173,
  and it is not that either.** They earn 21.7 and 16.1 beakers a turn -- more
  than the Horde on the tuned set -- with the second-best trade split in the
  game, and win 1 of 36. The Hive has the worst rate in the game and wins 8.
  The recommendation in this section was wrong. What section 173 did find is
  that the three newest factions never build a science building: the advance
  was learned in 71 games and the building raised in 2.
- **Whether the Hive should be at 20% at all**, now that it is. Nobody has
  re-asked whether an even share is the target for a side that arrives late and
  plays no expansion game, as opposed to the right answer being deliberately
  below even.
- **`advances` as a column nobody reads.** It was 11.8 for the Hive in section
  125 and is 16.4 to 19.5 now, and no section recorded that it had tripled. It
  moved because section 153 changed arrivals, which is the fifth instance of a
  number anchored to a world that then moved.

## 173. Throughput measured: it is not the economy, and three factions never build a library

Section 172 ruled out the road and recommended throughput as the next thing to
measure, on the strength of section 125's *"9.9 beakers a turn against 19.1 and
32.4"*. `tools/throughputprobe.run.test.ts`, 18 games on each set.

**The recommendation was wrong and the probe says so on both sets.** The
Wandering Folk are not short of research.

### The decomposition

`manageRates` is faction-neutral -- two parts study to one coin out of whatever
`TRADE_STEPS` is left after `calm` -- so there are only four ways to be short
of advances, and this separates them rather than choosing between them.

| | beakers a turn | turns with a city | beakers all told | advances | wins/18 |
|---|---|---|---|---|---|
| human | 23.9 / 29.6 | 250 / 255 | 5966 / 7546 | 28.8 / 31.9 | 3 / 5 |
| orc | 15.9 / 14.7 | 260 / 233 | 4129 / 3410 | 29.1 / 26.7 | 3 / 2 |
| **hivekin** | **9.5 / 11.0** | 209 / 191 | 1986 / 2110 | 19.3 / 19.3 | **4 / 4** |
| unbound | 16.3 / 12.3 | 156 / 133 | 2550 / 1629 | 16.0 / 13.3 | 3 / 1 |
| **wandering** | **21.7 / 16.1** | **120 / 157** | 2613 / 2515 | 14.7 / 18.2 | **0 / 1** |

**The Wandering Folk out-earn the Horde per turn on the tuned set and win
nothing. The Hive has the worst rate in the game and wins the most.** Whatever
holds the latecomers down, it is not beakers per turn.

### And `calm` is not it either, which was the pre-registered guess

Written down before the run so it could not be fitted afterwards: section 85
found the Horde's cities *"not small, on fire"*, and `calm` is uncapped until
`TRADE_STEPS - 2`, so a side at its content limit everywhere could be left two
steps to split. The Wandering Folk have the **second-best rates in the game**.

| | coin | study | **calm** | rioting | at the limit |
|---|---|---|---|---|---|
| human | 3.7 / 3.8 | 7.3 / 7.5 | **0.9 / 0.8** | 4.5% / 3.4% | 7.0% / 5.4% |
| **wandering** | 3.7 / 3.7 | **7.3 / 7.3** | **1.0 / 1.0** | 3.5% / 4.0% | 11.8% / 12.0% |
| hivekin | 3.6 / 3.6 | 7.2 / 7.2 | 1.3 / 1.2 | 13.5% / 10.8% | 11.9% / 9.6% |
| orc | 3.5 / 3.6 | 6.9 / 7.0 | 1.7 / 1.4 | 9.9% / 8.3% | 14.4% / 14.2% |
| unbound | 3.4 / 3.6 | 6.7 / 7.0 | 1.9 / 1.4 | 12.0% / 9.1% | 15.4% / 13.1% |

The Horde riots nearly three times as much as the Wandering Folk and wins five
times more often. `calm` costs the worst-affected side 1.9 steps of twelve.

### The one thing that is real, mechanical and on both sets

**The three newest factions never build a science building.**

| side | learned the advance | ever built one |
|---|---|---|
| human | 18/18, 18/18 | **13/18, 18/18** |
| orc | 18/18, 18/18 | **13/18, 9/18** |
| hivekin | 11/18, 11/18 | **1/18, 1/18** |
| unbound | 13/18, 12/18 | **0/18, 0/18** |
| wandering | 11/18, 13/18 | **0/18, 1/18** |

Across both sets the three latecomers learned the advance in **71 games and
built the building in 2**. The two empires: **53 of 72**. The measured science
bonus is **0.0% for hivekin and unbound on both sets** and 0.0/0.1% for the
Wandering Folk, against 3.3/6.9% and 6.7/3.9%.

**Nothing about the buildings explains it.** Every faction has two, at the same
130 and 60 shields for the same 0.5 bonus, and the cheap one comes off
`hammers-of-glory` -- **one shared advance, depth 3, road 155, the same for all
five**. Price, road and availability are identical by construction.

**Nor is it a hand-maintained list**, which was the obvious suspect after eight
or nine of them in this file. The step is faction-blind:

```ts
const wanted =
  options.buildings.find((b) => b.scienceBonus || b.goldBonus) ?? ...
if (wanted && city.size >= 3 && withRng(state, (r) => r.chance(0.4))) {
```

So the rule can see their buildings and chooses something else. It sits at
**step 4**, behind the garrison, the riot lid, the ending works, the follies,
expansion and the road crews -- and the three latecomers each have standing
wants the empires do not: Retrieval Circles and an Anchor Totem, Caravans,
Burrowers. The plausible reading is that something earlier always wins, forever.

**That is a hypothesis and this section does not promote it.** Section 172's
lesson is three days old: a mechanism that fits the numbers is not a measured
mechanism.

### A secondary finding nobody asked for: the Kingdom wastes a third of its research

| | banked at the end | turns with nothing researchable |
|---|---|---|
| **human** | **1641 / 2572** | **15% / 19%** |
| orc | 212 / 106 | 1% / 0% |
| hivekin | 47 / 123 | 0% / 1% |

The Kingdom finishes its tree and keeps earning into a void for a fifth of the
game, banking two to three thousand beakers it can never spend. It wins 31.5%
of games while throwing away roughly a third of its research, which says its
share is **understated** rather than lucky, and that the first side to be given
something to do with surplus beakers will not be the one that needs it.

The other three factions' banked figures move between sets (430/134, 690/172)
and are not read as anything.

### Two bugs in the probe, both caught before the real run

- **`turns with a city` was 4x too big.** `playGame`'s watch hook fires about
  four times a game turn, so an observation count is not a turn count. The
  *rate* was unaffected -- each observation reads a per-turn income, so the mean
  is per-turn, which is why the Hive landed on the 9.5 that matches section
  125's 9.9 -- but every cumulative figure was inflated. It counts distinct
  `state.turn` values now.
- **A rate and an absolute count are not comparable.** The Unbound looked
  efficient at 23.9 beakers a turn until `turns with a city` showed they live
  102 turns to the Kingdom's 248. Both columns ship together for that reason.

### Still open

- ~~**Why step 4 never fires for three factions.**~~ **Answered by section
  174, and it does fire.** Starvation was right for the Hive (2.8%/0.9%) and
  the Unbound (5.1%/4.0%) and wrong for the Wandering Folk, who answer at step
  4 more often than anybody (16.3%/17.1%) and pick their science building
  **100% of the time**. It never completes: they bank 112 and 118 shields
  toward a building costing 130, because the 40% roll and the unconditional
  re-choice put a ceiling on what a small, short-lived empire can finish.
- **Whether a science building is worth having.** 0.5 on a 60-shield building
  is untested; the two empires that build it are also the two that live
  longest, which is section 172's confound in miniature. An arm that forces it
  would answer both this and the item above.
- **Why the two latecomers die.** `turns with a city` is 120-157 against
  233-260, and that is **not** offered here as a cause: a side that is killed
  stops counting turns and a side that wins ends the game, so turns-alive is
  partly the outcome it would be explaining. Separating them wants the rate
  measured only over games the side survives, which this probe does not split.
- **Section 125's figure has drifted and nobody noticed.** It measured the Hive
  at 9.9 beakers a turn against 19.1 and 32.4. Today: 9.5-11.0 against
  14.7-15.9 and 23.9-29.6. The Hive is unchanged and **both empires have come
  down by a quarter**, which no section recorded.

## 174. The step-tag counter: a building costing 130 cannot be built

Section 173 found that the three newest factions learn the advance for a
science building in 71 games and raise one in 3, with identical prices, an
identical bonus and the same shared advance opening it for all five. It named
the step that would build one, guessed that something earlier was starving it,
and said explicitly that the guess was a guess. Jeremy: *"do the step-tag
counter"*.

`PRODUCTION_TRACE` in `ai/ai.ts` tags all thirteen of `chooseProduction`'s
return points and tallies them by faction. Off unless a probe asks; `control()`
pins it off **and empties the counts**, which otherwise pool across the two arms
of a run and read as one distribution.

**Verified inert before anything was read off it**: 1730 tests across 120 files
and **zero fixture drift**, `late-game.w2c` included, which replays 299 turns of
AI decisions. Instrumentation that moved the RNG would have described a
different game than section 173 measured.

### The guess was right for two factions and wrong for the third

Share of all production decisions answered by each step:

| | step 4 | what answers instead |
|---|---|---|
| **wandering** | **16.3% / 17.1%** | nothing -- the highest in the game |
| orc | 15.7% / 15.8% | -- |
| human | 14.4% / 16.4% | -- |
| unbound | 5.1% / 4.0% | **road crew 19.4% / 15.0%** |
| hivekin | 2.8% / 0.9% | garrison 27-32%, expand 18.5%, ending work 13-15% |

The Hive is starved exactly as guessed. The Unbound are too. **The Wandering
Folk reach step 4 more often than the Kingdom or the Horde** and still build
nothing, so for them the guess was wrong.

### And step 4 picks their science building every single time

| side | what step 4 bought, commonest first |
|---|---|
| unbound | **sigilStacks 100%** |
| wandering | **knottedRecord 100%** |
| hivekin | theRenderingPit 95%, **theScentRecord** 5% |
| human | market 73%, **scriptorium** 21%, **library** 7% |
| orc | treasury 74%, **thinkingRock** 14%, catapult 8%, barracks 4% |

So nobody is refusing to build a library. **They choose one at every
opportunity and it never finishes.**

### The answer, and it is a number between 118 and 130

| side | cost it works toward | peak shields in **that** city | ever built |
|---|---|---|---|
| human | 60 / 130 | **150 / 159** | 14/18, 18/18 |
| orc | 60 / 60 | **88 / 67** | 14/18, 15/18 |
| hivekin | 60 / 60 | **57 / 57** | 1/18, 1/18 |
| **unbound** | **130** | **81 / 93** | **0/18, 0/18** |
| **wandering** | **130** | **112 / 118** | **0/18, 1/18** |

**The two that never build one approach the line and never cross it** -- 112 of
130, 118 of 130 -- and the Hive stalls at **57 of 60**, which is why it manages
one game in eighteen rather than none.

The mechanism, read off the code rather than inferred from the table:

1. `city.producing = chooseProduction(...)` runs **unconditionally every turn
   for every city**. Nothing preserves what a city was already building.
2. Step 4 commits on a **40% roll**, so three turns in five fall through to
   step 5 and the city builds a soldier.
3. Shields survive a switch, but a **completing unit spends them** --
   `city.shields -= cost`.

So a city banks toward a building only on the turns it happens to be selected,
and the pool keeps draining into cheap soldiers in between. That puts a
**ceiling** on what can ever be finished, set by the city's shield income and
how long it lives. Measured, that ceiling sits around **120** for the
latecomers. A 60-shield building is comfortably under it. A 130-shield building
is just over.

**The Kingdom crosses 130 on the held-out set** -- 159 shields, 18 of 18
libraries -- because it holds 6.6 cities for 255 turns. The ceiling is not a
constant, it is income times survival, and the same 40% churn that is harmless
to a big old empire is fatal to a small young one.

Difficulty is not involved: `aiCost` is **1** on normal, so 130 is 130.

### Which leaves the question of why they pick the dear one

Every faction has a 60-shield science building and a 130-shield one. All five
of the **cheap** ones come off `hammers-of-glory` -- one shared advance, depth
3, road 155. The dear ones come off each faction's own advance.

The Kingdom and the Horde learn `hammers-of-glory` in **18 games of 18**. The
latecomers pick the 130-shield building **100% of the time**, which means the
60-shield one is not in their options -- and since it is a plain building with
no ending or folly handling to divert it, the only thing that can keep it out
is the advance.

**So two faults compound**: they are pushed to the building they cannot afford,
*and* their ceiling is lower than its price. Either alone would be survivable.

That last step is an inference from "picks the dear one 100% of the time"
rather than a counter, and it is the one thing in this section that is not
directly measured. It is a one-line counter and it should be measured before
anything is changed.

### A thing nobody was looking for: the Unbound build road crews

**15.0% to 19.4% of every production decision**, against the two empires'
**0.5% to 0.7%**. Thirty times the rate, on both sets. Whatever that is, it is
not a rounding error, and it is most of why their step 4 fires at 4-5% against
the Wandering Folk's 16-17%.

Unexamined here. `roadWorkToDo || postWorkToDo || improveWorkToDo` with
`workers < wanted` is the gate, and a side that never finishes the work it is
asked for would ask forever.

### The correction I made and then had to take back

Partway through this I read `peak shields anywhere` -- 222 for the Unbound, 180
for the Wandering Folk -- against the 130 cost and announced the mechanism
refuted. That was wrong, and wrong in a way worth recording: **the richest city
in the empire peaking at 180 while it builds soldiers says nothing about
whether the city holding the library can reach 130.** The right column is
shields in *that* city while it is selected, and it had to be measured
separately.

Two bad comparisons in one arc -- section 169's five-row correlation and this
one -- and both had the same shape: a number that looked like it bore on the
question and did not.

### Shipped

- `PRODUCTION_TRACE` and `step()` in `ai/ai.ts`, thirteen tagged returns, off
  by default and pinned off in `control()`.
- `void owner;` removed from the tail of `chooseProduction`; it stood only to
  silence an unused-variable warning that `step(owner, ...)` makes moot.
- The probe reports the step distribution, what step 4 bought, and the shields
  question in the one city that matters.
- **No behaviour changed.** `git diff -- src/` is the trace, the tags and that
  one deleted line.

### Still open

- ~~**Whether the latecomers learn `hammers-of-glory`.**~~ **Measured in
  section 175, and they do** -- in about half their games, with the building
  offered in the yard every time they know it. The inference above is struck.
  They are locked onto the dear building by **research order**:
  `unlockedBuildings` returns advances in the order they were learned and step
  4 takes the first match. Cheap-learned-first is **45/45** for the three
  factions that build a library and **0/37** for the two that never do.
- **The 40% roll and the unconditional re-choice.** This is a **faction-blind
  production fault** that happens to bite whoever's cheapest economy building
  is dear, and it caps what any small or short-lived empire can ever build. A
  guard -- keep building what you were building -- is the obvious change and is
  exactly the kind of obvious change this file has measured and rejected four
  times. It wants an arm, not a patch.
- **The Unbound's road crews**, above.
- **Whether a science building is worth anything.** 0.5 for 60 shields has
  never been tested, and the two factions that build one are also the two that
  live longest, which is section 172's confound again.

## 175. Research order is build priority, and nobody meant it to be

Section 174 left one step inferred rather than measured: it found the Unbound
and the Wandering Folk picking their **130-shield** science building 100% of the
time and never finishing it, and reasoned the **60-shield** one must therefore
not be in their options. Jeremy: *"once it's merged we'll do the counter
check"*.

**The inference was wrong, and what replaced it is a bug.**

### The counter

Each faction has two science buildings. The cheap one costs 60 and comes off
`hammers-of-glory`, one shared advance at depth 3 for all five; the dear one
costs 130 and comes off that faction's own. Three steps can fail -- the advance,
the city's yard, the building -- and `offered` is read from `buildOptions`,
which is what the city is actually shown, rather than re-derived from the tech
list, which would only have reproduced section 174's guess.

| side | cheap: knew / offered / built | dear: knew / offered / built | **cheap learned first** |
|---|---|---|---|
| human | 18/18/**14**, 18/18/**18** | 16/13/1, 18/18/3 | **16/16, 18/18** |
| orc | 18/18/**14**, 18/18/**15** | 2/2/0, 1/0/0 | **2/2, 1/1** |
| hivekin | 11/11/**1**, 11/11/**1** | 5/5/0, 3/3/0 | **5/5, 3/3** |
| **unbound** | 9/9/**0**, 8/8/**0** | 13/13/0, 12/12/0 | **0/9, 0/8** |
| **wandering** | 9/9/**0**, 11/11/**0** | 11/11/0, 13/13/1 | **0/9, 0/11** |

**`knew` equals `offered` in every single row.** Learning the advance always
puts the building in the yard; nothing anywhere fails at availability. And the
latecomers *do* learn the cheap advance -- hivekin 22 of 36, wandering 20,
unbound 17 -- so it is sitting there, offered, in half their games, and they
raise it **once between them**.

### The mechanism, and it is four lines in `unlockedBuildings`

```ts
for (const id of player.techs) {
  const t = TECHS_BY_ID[id];
  for (const b of t.buildings) ids.add(b);
}
return [...ids].map((id) => BUILDINGS[id])
```

It walks `player.techs` **in the order they were learned** and fills a Set in
that order. A Set keeps insertion order, so `options.buildings` is ordered by
*when each advance arrived* -- not by cost, not by the declaration order in
`buildings.ts`. And step 4 takes the first match:

```ts
options.buildings.find((b) => b.scienceBonus || b.goldBonus)
```

**So research order is build priority, permanently.** A side that learns its
130-shield economy advance before `hammers-of-glory` is locked onto the dear
building for the rest of the game: the cheap one enters the yard later and
`find` never reaches it.

### Which the last column measures exactly

**45 of 45 for the three factions that build a library. 0 of 37 for the two
that never do.** Both seed sets, no overlap, no exceptions.

The Unbound and the Wandering Folk learn their own economy advance first in
**every game in which they learn both** -- 0 of 17 and 0 of 20 -- and are
therefore pinned to a 130-shield building, which section 174 measured as above
the ~120-shield ceiling that production churn imposes on a small, short-lived
empire. **Two faults in series: locked onto the dear one, and unable to finish
the dear one.** Either alone would be survivable, and the first is why the
second ever gets to apply.

### And it explains the Hive differently, which is the check that it is right

The Hive learns the cheap one first in **8 of 8** and still builds one in 1 game
of 18 -- because its step 4 answers **0.1% to 2.8%** of decisions, starved by
garrison, expansion and ending works. Its peak shields while building one is
**57 against a cost of 60**.

So the three factions fail for two different reasons and the counters separate
them cleanly: the Hive is starved, the other two are mis-ordered. A single
explanation covering all three would have been the wrong shape.

### Two corrections this cost

- **Section 174's inference is struck**: the cheap building is available in
  about half their games. The reasoning was *"a plain building with no ending or
  folly handling to divert it can only be missing if the advance is unlearned"*,
  which was sound and still wrong, because it assumed `find` would reach the
  building if it existed. Array order was never checked.
- **A contradiction I flagged and then dissolved.** Section 174's step-4 picks
  were `knottedRecord` 100% while the cheap one was offered in half the games,
  which looked like an inconsistency between two measurements. It was not: both
  were right, and the expectation that `find` would reach `routeBook` was the
  thing that was wrong.

### The sibling function sorts, which settles whether anybody meant this

`unlockedUnits`, twelve lines above `unlockedBuildings` in the same file,
builds its Set the same way and then ends:

```ts
  .sort((a, b) => a.cost - b.cost);
```

**`unlockedBuildings` has no sort at all.** The units path was deliberately put
in cost order and the buildings path was never given the same line. That is an
omission rather than a decision, and it is why `options.units.find((u) =>
u.settler)` is safe while `options.buildings.find(...)` is not.

### It is not only step 4

Every first-match read of `options.buildings` is reading research order. There
are six:

| site | what it picks first by research order |
|---|---|
| `ai.ts:1192` | which **content building** calms a city |
| `ai.ts:1218` | which **ending work** is begun |
| `ai.ts:1276` | which **supply house** is built |
| `ai.ts:1317` | **science or gold**, the one measured here |
| `ai.ts:1318` | which **barracks or wall** |
| `wants.ts:197` | immune -- it filters by `id` |

So the same fault silently decides four other things, for every faction. None
of them has been measured, and all of them are fixed by the one missing line.

### The fix, and why it is not applied here

One line: take the cheapest match rather than the first.

```ts
// instead of .find(...)
[...options.buildings].filter((b) => b.scienceBonus || b.goldBonus).sort((a, b) => a.cost - b.cost)[0]
```

It is faction-blind, it is clearly a bug rather than a lever -- nobody designed
build priority to be research order -- and it is also a balance change to every
AI in the game, which is this file's whole subject. Section 174 said the obvious
fix to the churn wants an arm rather than a patch; the same applies here, and
the two belong in the same sweep because they compound.

**Nothing is shipped.** The counter is, and the mechanism is named.

### Still open

- **The arm.** Cheapest-match against first-match, and the production guard --
  keep building what you were building -- as a second lever. They compound, so
  measuring either alone would attribute the other's effect to it.
- **Why they always learn the dear advance first.** `sigil-bound` is road 135
  against `hammers-of-glory`'s 155, so for the Unbound the cheaper road is
  genuinely their own. `signature-mystic` is road **165**, dearer, and the
  Wandering Folk still take it first -- so for them it is the research plan in
  `PERSONALITIES`, not cost. Two different causes again, and unmeasured.
- **Whether a science building is worth having at all.** 0.5 for 60 shields is
  still untested, and the factions that build one are the ones that live
  longest, which is section 172's confound.
- ~~**Whether anything else is ordered this way.**~~ **Counted, above: six
  sites, five of them live.** Content buildings, ending works, supply houses,
  economy and defence all take the first match. What that costs is unmeasured
  for all four of the others.

## 176. The arm: the sort ships, the production guard does not

Sections 174 and 175 both ended the same way -- an obvious fix, deliberately
not applied, because the two compound and measuring either alone would
attribute the other's effect to it. Jeremy: *"yes build the arm"*, then
*"go, start the run"*.

**432 games, four arms, both seed sets, 110.0 minutes.** The estimate printed
at the top of the run said 108.

### The predictions, recorded in the arms before the run

So they could not be fitted afterwards:

- `cheapest first` should move the Unbound and the Wandering Folk off **0 and
  1 libraries in 36**, and section 175 is wrong if it does not.
- `keep building` had **no prediction and was the one to distrust** -- section
  4e's rush-buying and section 53's forward bases were repairs this obvious
  and measured as harmful or inert.
- Watch **unfinished games** beside the win shares, because section 160
  retired a measured gain for costing a third of all games to the turn limit.

### The result, both sets pooled (108 games an arm)

| arm | unfin | turns | fights | orc | human | hive | wander | unbound |
|---|---|---|---|---|---|---|---|---|
| as shipped | 25 | 256 | 455 | 14 | 34 | 22 | **3** | **10** |
| cheapest first | **20** | 255 | 452 | 16 | 35 | 23 | **3** | **11** |
| keep building | 22 | 257 | **344** | 18 | 33 | 28 | **1** | **6** |
| both | 23 | 257 | **348** | 16 | 34 | 27 | 3 | **5** |

Two findings, pointing opposite ways.

### Cheapest first: the mechanism is real, and it is not a balance change

Both of those at once, which is the useful shape for a bug fix.

**Real.** The probe's own counters, re-read with the lever on -- same seeds,
same salt, the arm name kept out of the seed string on purpose:

| side | cheap built, first match | cheap built, cheapest first |
|---|---|---|
| wandering | **0/9, 0/11** | **7/9, 7/11** |
| unbound | 0/9, 0/8 | 1/10, 0/7 |
| human | 14/18, 18/18 | 12/18, 17/18 |
| orc | 14/18, 15/18 | 14/18, 15/18 |
| hivekin | 1/18, 1/18 | 2/18, 0/18 |

The Wandering Folk went from building the cheap science building in **0 games
of 36 to 14**, on both sets. And at the decision site itself, step 4's picks
went from **`knottedRecord` 100%** and **`sigilStacks` 100%** -- the dear
building, every game, both latecomers -- to a spread led by a cheap gold
building.

The sweep's `routes` column agrees independently, which is what makes this
more than one probe's say-so: a trade route needs **two** cities each holding
a gold building (`trade.ts:96`), and the Wandering Folk went from **0.0 routes
a game to 1.2 and 0.7**, with `routeG` moving with it, 0.0 to 1.4 and 0.9.
They had never, in any measured game, held two gold buildings at once.

**Not a balance change.** Every faction moved **0 to 2 wins in 108 games**.
Unfinished games went 25 to 20 -- down on both sets, 16 to 13 and 9 to 7 --
and the five wins that appeared are exactly the five games that stopped
running out of turns. Five on 108 is at the noise floor by this file's own
rule, so the decisiveness gain is suggestive rather than established. The
mechanism behind it is not: it was predicted in advance, it agrees on both
sets, and a second column moved with it.

It also quietly fixes the interface, which I did not predict and only noticed
while checking who else calls this. `cityPanel` renders `options.buildings` in
whatever order it gets them, so the player's **Structures** list was in
research order -- sitting directly beneath a **Units** list that was in cost
order, because `unlockedUnits` has always sorted. The two now match.

So it buys one faction an economy that previously did not exist, fixes a
player-facing list that disagreed with the one above it, costs nobody
anything, and shifts no crowns. **Shipped**, `BUILD_ORDER.cheapest = true`,
with `control()` moved in the same commit -- those two have to move together
or every later probe measures a game that is not the one that ships.

### It does not fix the Unbound, and the counter says why

One library in 36 under the lever. Ordering was never their fault:

| side | step 4 answers | **road crew** | cheap built /18 |
|---|---|---|---|
| orc | 16.3% | 0.6% | 14 |
| wandering | **16.4%** | 0.2% | 7 |
| human | 14.0% | 0.5% | 12 |
| **unbound** | **5.0%** | **17.1%** | **1** |
| hivekin | 3.1% | 5.0% | 2 |

Step-4 share predicts libraries built almost perfectly -- the three factions
where it answers 14% or more build 12 to 14 of 18, the two where it answers
5% or less build 1 or 2. The Unbound's step 4 is starved, and the thing eating
their decisions is the **road crew at step 3d, 17.1% against everyone else's
0.2 to 0.6%**, which answers before step 4 can be reached.

That was logged as an open item in section 175 and left unexamined. It needed
no new instrumentation at all: the counter that found it had been in the same
report since section 174, in a column nobody had read across.

### Keep building: harmful to exactly the factions it was built for

Not shipped. The guard keeps a city on a building it already has shields in
rather than re-choosing every turn, and the case for it was section 174's
measured ~120-shield production ceiling.

It works, in the sense that it does what it says: **fights 455 to 344, -24%**,
and unit counts fall by a third or more for four of five factions -- humans
44.3 to 24.4 mean, Unbound 28.0 to 15.1. A city holding its building is a city
not making soldiers. The arms also ran 40% faster in wall clock, which is an
independent witness to far fewer units in play.

And the two factions the repair was aimed at **both lose**: Wandering 3 wins
to 1, Unbound 10 to 6, down on both sets for both, with their armies halved.
They were the empires with the least slack, so the flexibility was worth more
to them than the finished building. The Hive **gains, 22 to 28** -- it is the
starved one, so finishing what it starts helps it most, and it had already
been brought to an even share in section 161. Over-correcting it again is the
one outcome section 161 says to avoid.

So: an obvious repair, measured, harmful to its intended beneficiaries and
destabilising for the one faction that was already balanced. The third of
three in that pattern, after 4e and 53. The lever stays in the file at
`false`, which is what the other two did.

### And the 2x2 was worth paying for

`both` is not `cheapest` plus `keep`. It tracks `keep building` on fights and
units, restores the Wandering Folk to 3 wins, and takes the Unbound to **5** --
their worst cell anywhere in the run. Had the guard been measured alone it
would have been credited with the sort's effect on the Wandering Folk; had the
sort been measured alone against a shipped guard it would have been blamed for
the Unbound. Section 174 was right that they could not be separated after the
fact.

### A correction to what I escalated

The one-seed smoke before this run showed `keep building` at **182 turns
against 249, and 204 fights against 408**, and I raised it to Jeremy as
possibly a change to what kind of game this is -- fewer wars, faster endings
-- if it held at 432 games.

**Half of it held.** The fights effect is real at -24%, smaller than the
smoke's -50%. Turns are **257 against 257, flat on both sets**: the
faster-endings half was one seed's noise, and the design question I raised
rested on it.

### What the fixtures moved, and one red test that was not this change

Two fixtures drifted, both on-mechanism. `deadline-in-thirty` has one city
switch production from `library` to `exchange` -- a cheaper building taken
first -- and its 400-entry log is **identical**. `about-to-end-on-points` has
one city switch from `skyArgumentSpire` to `yellingWall`, `worksBanked`
follows it, and from there 342 of 400 log entries differ, because a different
build choice at turn 257 moves every later draw off the shared RNG. A cheaper
building and a cascade from it is exactly the signature this change should
leave. `late-game.w2c`, the 299-turn replay, did not move at all.

**And `production.test.ts > fields several kinds of fighter` went red, which
was not this change.** It had run **123546ms** against `vitest.config.ts`'s
`testTimeout: 120_000`: a timeout, not an assertion, and the exit code was
**0** while the `Test Files` line said `1 failed`. Standalone the whole file
passes in 46s.

Measured rather than assumed, because the test watches unit variety and this
change could plausibly have narrowed it by spending more turns on buildings --
same twelve seeds, lever off and on:

| | mean | min | kinds per game |
|---|---|---|---|
| first match | 5.92 | 2 | 4, 7, 2, 11, 3, 4, 6, 3, 9, 10, 10, 2 |
| cheapest first | **6.00** | 2 | 4, 7, 2, 11, 3, 4, 6, 3, 9, **11**, 10, 2 |

**One seed moved by one kind.** Against a bar of 2.5 there is no case that the
sort costs unit variety. I also floated that the change might have made games
slower, on the held-out arm running 15.8 to 17.5 minutes -- the tuned arm went
18.2 to 17.9, so the sets disagree and there is nothing there.

A side-finding: the test documents its own calibration as **"2.92 on the code
before slice 4, 2.67 after"**, and it now scores **5.92**. Unit variety has
roughly doubled since section 135 and nothing re-read the bar, so a tripwire
described in its own comment as having "no headroom at all" now has 2.4 of it.
Not re-based here, because that is a decision about what the test is for.

### Still open

- **The road crews.** 17.1% of the Unbound's production decisions against
  0.2-0.6% for the empires, now named as the thing starving their step 4.
  Whether that is a bug in the road-crew want or a correct reading of a
  faction that needs roads is unmeasured. Next section.
- **Why the latecomers learn the dear advance first**, untouched by this run:
  `cheap learned first` is still 0/10 and 0/7 for the Unbound under the lever,
  because the lever reorders buildings and not research. `sigil-bound` is road
  135 against `hammers-of-glory`'s 155, so for them their own road is
  genuinely the cheaper one; `signature-mystic` is road 165, dearer, and the
  Wandering Folk still take it first, so for them it is the plan in
  `PERSONALITIES`.
- **The four other first-match sites** -- content building, ending work,
  supply house, barracks-or-wall -- are all now sorted by cost, and what that
  changed for each of them is unmeasured. The pooled win shares say it is not
  much in aggregate.
- **Whether a science building is worth 0.5 for 60 shields at all.** Still
  untested, and now slightly harder to test, because the factions that build
  one are the ones that live longest -- section 172's confound.
- **A test sitting on its own timeout.** `fields several kinds of fighter`
  needs 46s alone and took 123.5s under a loaded suite, against a 120s cap.
  Nothing in this section made it slower; section 135 widened it from six
  seeds to twelve and the runtime grew with it. Left alone here because it is
  shared config and the flake is not this change's, but CI will hit it.

## Section 177: the road-crew budget counts the unit that founds

Section 176's step counter left one thing named and unexplained: step 3d, the
road crew, answers **17.1%** of the Unbound's production decisions against
**0.2-0.6%** for the empires, and that is what starves their step 4. I read the
step and narrowed it to the worker budget **by elimination** -- which is an
argument, and this arc has already paid twice for arguments that fitted the
numbers. So the first thing built here is the counter that turns it into a
measurement.

### What the step does

```ts
const workers =
  settlers +                                    // units flagged `settler`
  playerCities(...).filter((c) => ... unitType(c.producing.id).settler).length;
const wanted = Math.max(1, Math.floor(cities / AI_TUNING.citiesPerRoadWorker));
const worker = options.units.find((u) => u.works);   // the unit that DIGS
if (worker && workers < wanted && (roadWorkToDo(...) || ...)) { ... }
```

It builds the unit flagged `works` and budgets against the units flagged
`settler`. Section 136 had already found this seam and fixed two of its three
sites -- the unit choice above, and the dispatch at `ai.ts:3259`, which reads
`type.settler || type.works` -- and left the budget reading one flag while the
step builds the other.

The flag table, off `src/model/units.ts`:

| faction | the digger it builds | cost | `works` | `settler` |
|---|---|---|---|---|
| orc | Peon | 20 | yes | **yes** |
| human | Peasant | 20 | yes | **yes** |
| wandering | Wanderer | 25 | yes | **yes** |
| hivekin | **Worker** | **15** | yes | **no** |
| unbound | **Effigy** | 20 | yes | **no** |

The Hive's Worker is the cheapest unit they own, so section 176's cost sort
reaches it first every time. The Effigy costs 20, the same as the Domovoi that
*does* carry both flags, and is declared first -- so a stable sort by cost
hands `find` the Effigy. Neither faction's road crew is visible to the count
that is meant to limit it.

### ROAD_TRACE, and three conditions counted where they are evaluated

`PRODUCTION_TRACE` can only see which step *answered*. `ROAD_TRACE` counts each
of step 3d's conditions at the point it is evaluated, plus `would be full` --
the same budget read against `works` -- so one run says both what the fault is
and whether the fix would close it. 72 games, both seed sets, tuned / held-out:

| side | gate open | no digger | budget full | no work | fires | mean workers | mean diggers | would be full |
|---|---|---|---|---|---|---|---|---|
| orc | 10778 / 8463 | 0.0% | 98.6 / 98.5% | 0.0 / 0.1% | 1.3 / 1.3% | 1.29 / 1.35 | **1.29 / 1.35** | 98.6 / 98.5% |
| human | 8956 / 11432 | 0.0% | 98.8 / 98.6% | 0.0 / 0.4% | 1.2 / 1.0% | 1.42 / 1.64 | **1.42 / 1.64** | 98.8 / 98.6% |
| wandering | 3718 / 5652 | 0.0% | 99.6 / 98.8% | 0.0% | 0.4 / 1.2% | 2.27 / 1.96 | **2.27 / 1.96** | 99.6 / 98.8% |
| hivekin | 1577 / 1033 | 0.0% | **63.7 / 29.1%** | 0.1 / 5.4% | **36.2 / 65.4%** | 1.49 / 0.61 | **3.68 / 5.95** | 49.0 / 86.4% |
| unbound | 3158 / 2162 | 0.0% | **42.0 / 46.9%** | 0.5 / 0.0% | **57.5 / 53.1%** | 0.88 / 0.79 | **14.14 / 11.33** | **99.7 / 99.3%** |

**The identity is the proof.** For the three factions whose digger also founds
cities, `mean workers` and `mean diggers` are the same number to two decimals
in all six measurements -- they have to be, it is one unit carrying both flags.
Those three close the budget 98.5-99.6% of the time and fire about 1%. The
Unbound's budget reads **0.79-0.88** while the field holds **11.33-14.14**
diggers, and the step answers **more than half** their production decisions.

**And the other two conditions are eliminated by measurement rather than by
argument.** `no digger` is 0.0% for every faction on both sets; `no work`
never exceeds 5.4%. Of the step's three conditions only the budget differs
between factions -- and the Wandering Folk are the control case: thousands of
decisions reaching the step with work to do, and 0.4-1.2% firing, because
their flag sits right.

### Two corrections to the diagnosis I gave before the counter

- **"The budget never closes for the Unbound" was wrong.** It closes 42-47% of
  the time, because they do build Domovoi, which carries both flags. The share
  comes from the gap between 0.8 counted and 11-14 standing, not from a budget
  that never fires.
- **The gate-open figure I reported (78.8-93%) measured the wrong gate.** A
  throwaway probe had instrumented `cities >= targetCities` alone; the step's
  outer gate also wants `city.size >= SETTLER.minCitySize` and `bridges`. The
  Wandering Folk reached the step **zero times** in a six-game smoke, which is
  how that showed up. That probe's `mean cities` column was also inflated
  about fourfold by the watch hook firing several times a turn -- the section
  173 mistake, made again in my own instrument, which is why `ROAD_TRACE`
  counts only shares of a denominator counted the same way.

A six-game smoke of the real counter also put the Unbound's budget at 84.9%
full, against 42-47% over 72 games. One base deep is not a measurement.

### The arm, and why it is an arm

`AI_TUNING.roadBudgetByWork` -- one boolean, both halves of the count reading
the same flag, pinned `false` in `control()` and registered through `AI_TUNING`,
which the sweep's fingerprint already covers. Two arms, because there is one
lever and no second fault in series with it.

The prediction is **per faction**, read off `would be full`:

- **Unbound: 99.7 and 99.3%.** Counted by `works` their budget lands exactly
  where the empires sit, so step 3d should fall from 57% of their decisions to
  about 1%, and roughly half their production should go somewhere else.
- **Hive: 49.0 and 86.4%.** Their digger costs 15 and does not survive, so the
  budget would be full far less often -- expect step 3d roughly halved, not
  ended.

**No prediction on wins, and that is deliberate.** Section 4e's rush-buying,
section 53's forward bases and section 176's production guard were all repairs
this obvious, and all three measured harmful or inert to the sides they were
meant to help -- twice because the side with the least slack valued flexibility
over what the repair bought it. This is also not section 176's shape: that sort
was worth 0-2 wins in 108 and shipped on being *harmless*, where this
redirects half of one faction's production. Columns to watch beside the win
shares: unfinished games, the Unbound's cities and routes (roads are what
their trade rides on, and 8-14 diggers do lay a network), and fights.

`tests/roadBudget.test.ts` locks the asymmetry as data, the lever's contract
both ways, and the shipped default. It cannot be a failing-first test: the
lever did not exist before this section, and the behaviour it would assert is
the behaviour that had not been measured when it was written.

**The arm ran, and the lever shipped.** What follows was written after it.

### The measurement, and what shipped

216 games, two arms, both seed sets. The run printed **"about 54 minutes
(32-70, depending on how many run to the turn limit)"** and took **70.4**, the
top of its range.

| arm | set | unfin | turns | fights | caps | **roads** |
|---|---|---|---|---|---|---|
| counting founders | tuned | 13 | 256 | 464 | 14.7 | **108** |
| counting founders | held-out | 7 | 253 | 440 | 13.2 | **105** |
| counting diggers | tuned | 8 | 252 | 455 | 13.7 | **81** |
| counting diggers | held-out | 8 | 248 | 437 | 13.1 | **84** |

Wins pooled over 108 games an arm: orc 16 -> 11, human 35 -> 40, hive 23 ->
25, wandering 3 -> 3, unbound 11 -> 13.

**`AI_TUNING.roadBudgetByWork = true` ships.** Three reasons, in the order
they carry weight:

- **The step does what it exists for, verified rather than inferred.** A
  second `ROAD_TRACE` run with the lever on: step 3d falls from **53-57%** of
  the Unbound's production decisions to **0.8-1.8%**, and from **36-65%** of
  the Hive's to **3.3-7.4%** -- where the empires have always sat. The Unbound
  field **1.7-2.2** diggers instead of 11-14. `mean workers` and `mean
  diggers` are now identical for every faction and `budget full` equals `would
  be full` in every row, which is the lever's contract read back off a
  measurement. The sweep's `roads` column agrees independently: **108 and 105
  down to 81 and 84**.
- **No faction's balance moves.** Nothing shifted more than five wins in 108,
  and nothing cleared the two-sets-plus-a-second-column bar. The orc's 16 ->
  11 agrees on both sets but has no second column behind it -- their units go
  28.6 -> 25.0 on tuned and 25.6 -> **26.7** on held-out. The human's 35 -> 40
  is +1 on tuned, and their units and pop fall on *both* sets, which is the
  wrong direction for a side winning more. The Hive's sets disagree outright.
- **What did move is the Unbound's position rather than their wins.** Cities
  **3.09 -> 3.50** and **2.69 -> 3.17**, routes **0.0/0.1 -> 0.2/0.3**, both
  sets agreeing: the redirected shields become half a city and their first
  trade routes. Unfinished games 20 -> 16 pooled, turns and fights flat.

No Orcpedia entry: nothing a player can see changes, because the budget is
read only by `chooseProduction`.

### The prediction that was wrong, and why it was wrong

The Unbound landed on the predicted ~1% to the decimal. **The Hive did not.**
`would be full` said 49.0 and 86.4%, so the section predicted "roughly
halved"; the step actually fell to **3.3 and 7.4%**, a fifth to a tenth.

The error is methodological and worth more than the number: `would be full`
measured the counterfactual **at the broken equilibrium**, where the Hive were
carrying 3.68-5.95 diggers. Once the budget counts them the equilibrium moves
to about one, and one is enough to close a budget of one. **A counterfactual
column read off the distribution the fault produced is a lower bound on how
much the fix bites, not an estimate of where it settles.**

### Fixture drift: a cascade, not a signal

All three moved, and `late-game.w2c` -- which section 176 did not move at all
-- went **118 units to 84** and **18 cities to 22**, with 27 of 34 unit-type
counts changing across all five factions. Expected: the lever changes two
factions' production from mid-game onward and the RNG is shared, so a 200-turn
replay reshuffles wholesale. Nothing in it is evidence either way, which is
the point of having 216 games instead.

### Still open

- **The Unbound peak at 11-12 cities and finish with about three.** Visible in
  section 176's gate probe and untouched by this: they expand perfectly well
  and are then ground down. A different problem from this one, with no
  hypothesis yet.
- **`SECONDS_PER_GAME` says 15 and this run measured 19.6.** Section 176's 432
  games averaged 15.3, so one run on a machine I cannot account for is not
  grounds to re-base the constant -- which is the same mistake as the stale
  2.92 calibration, pointed the other way. Noted, left.
- **The stale bar on `fields several kinds of fighter`** (2.92 documented, 5.92
  measured). Its *timeout* is fixed here; its calibration is still a question
  about what the test is for.

## Section 178: the Unbound are not ground down, they are a coin flip

Section 177 closed with a claim of mine: *"the Unbound peak at 11-12 cities and
finish with about three -- they expand fine and are then ground down."* **That
was wrong, and the way it was wrong is worth recording before the numbers.**
The 11-12 came from a column headed **max** cities in section 177's throwaway
gate probe, and I set it against a **mean** final. A maximum against a mean is
not a trend, it is two different questions, and four sections of this arc had
quietly inherited the resulting story.

`tools/citylossprobe.run.test.ts`, 18 games a seed set, reports in
`tools/out/cityloss*.md`. Losses are detected by comparing owner maps between
watch-hook calls -- not read from the log, which trims at about 400 entries and
undercounts worst in exactly the busiest games.

### What is actually there

| side | mean peak (T/H) | mean final | drop | eliminated |
|---|---|---|---|---|
| orc | 7.2 / 6.7 | 5.5 / 4.6 | 1.7 / 2.1 | 2 / 2 of 18 |
| human | 7.9 / 9.0 | 6.5 / 8.2 | 1.4 / 0.8 | 2 / 0 |
| hivekin | 5.7 / 6.0 | 3.7 / 3.0 | 2.0 / 3.0 | 3 / 4 |
| wandering | 4.3 / 5.6 | 2.4 / 3.9 | 1.9 / 1.7 | **9 / 9** |
| unbound | 5.3 / 5.0 | 3.7 / 3.6 | **1.6 / 1.4** | **9 / 8** |

The Unbound's mean peak is **5.0-5.3**, not 11, and their peak-to-final drop is
**the smallest in the game**. They are not ground down. The Hive are: 2.0 and
3.0 off their peak, losing **6.3 and 10.4 cities a game** with **88-92%** of
them cities they founded themselves.

**What the latecomers do instead is die outright, about half the time**, where
the empires almost never do. And a mean final that folds in nine zeroes is
mostly reporting that death rate rather than how big a side gets. Split:

| unbound | tuned | held-out |
|---|---|---|
| survived | 9 of 18 | 10 of 18 |
| final, survivors | **7.3** mean / 6.0 median | **6.4** / 6.0 |
| peak, survivors | 8.1 / 7.0 | 7.3 / 7.0 |
| peak, **eliminated** | 2.6 / **2.0** | 2.1 / **1.0** |
| elim turn | 104 / **79** / 49 earliest | 99 / **72** / 54 |
| before turn 100 | 6 of 8 | 5 of 7 |

**So they are bimodal, not weak.** When the Unbound survive they end on 6 to 7
cities, which is second only to the Kingdom. When they do not, they never got
going at all -- a median peak of **two cities on tuned and one on held-out**.
There is no middle case, and no grinding down: the games are decided by whether
they establish, and decided early.

### The slot, and the part the slot does not explain

Section 160 found the arrival slot beats the faction, and this is the same
finding with a sharper edge. For **both** factions that actually get eliminated,
on **both** seed sets -- four cells out of four -- the games that ended in
elimination had **later** arrival slots than the games the side survived:

| side, set | `due`, survived | `due`, eliminated | gap |
|---|---|---|---|
| unbound, tuned | 29 / 26 (n=9) | 47 / 61 (n=9) | **+18** |
| unbound, held-out | 41 / 39 (n=10) | 52 / 57 (n=8) | **+11** |
| wandering, tuned | 33 / 36 (n=9) | 43 / 42 (n=9) | **+10** |
| wandering, held-out | 24 / 20 (n=9) | 40 / 39 (n=9) | **+16** |

The Hive, which is rarely eliminated, points both ways (46 to 40 on tuned,
37 to 44 on held-out) at n of 3 and 4, which is no signal at all. Four cells
agreeing in direction at 10-18 turns is the strongest thing in this section.

**But the slot cannot be the whole story, and the lifespan column is why.**
Elimination turn minus arrival turn has a median of **25 turns on tuned and 14
on held-out, with a minimum of 5 on both**. A side that is gone five turns after
it arrives is not dying because it arrived late. A late slot raises the risk;
arriving at all is what is fragile.

Two things rule out a scheduling bug as the explanation: `came` minus `due` is
**0.0 in every game on both sets**, so the stagger does exactly what it says;
and `due` spans **14 to 66**, so section 160's `latecomers` shuffle is genuinely
rotating the seats rather than handing the Unbound turn 60 as it did in every
game this project measured before section 160.

### Incidental findings, two of them dead code

- **Raiders have never taken a city.** Not in any game, with the raiders setting
  on *or* off -- the probe was run both ways. Raider-held towns returned to a
  founder: **0**. Deleted with no founder: **0**.
- **`abandonSeat` never fires.** The Hive abandoning its seat is 0.0 a game for
  every faction in every run.
- **Razing is about half of every faction's losses**, and the mean size of a
  lost city is about 3. A capture that would leave nobody alive razes instead,
  so small cities are being *destroyed* rather than changing hands -- which
  removes them from the game rather than transferring them, and is why the
  capture columns do not sum to the loss columns.
- **The Unbound are not passive.** They take 2.7 cities a game by capture,
  third behind the Horde's 4.4 and the Kingdom's 3.5, and they take more from
  the Wandering Folk (1.2) than anyone takes from anyone else in that table.

### What this makes the next question

Not *when* a latecomer arrives -- section 160 measured that and shipped the
shuffle -- but **what it arrives with**. A five-turn lifespan is a side that
appears next to two empires sixty turns into their development and has nothing.
The levers are the founder count, the escort, and the shields budget section 157
turned the escort into; `HIVEKIN.founders` and `HIVEKIN.escort` are the existing
shape of that dial for one faction and there is no equivalent for the other two.

Unmeasured and worth saying out loud: nothing here establishes that a bigger
arrival would help. The three obvious repairs in the preceding arc -- section
4e's rush-buying, 53's forward bases and 176's production guard -- all measured
harmful or inert to the sides they were built for. This wants an arm.

### Limits of this section

Every conditional cell is n of 10 or fewer and several are n of 2 or 3; the
report states each n beside its column. The two sets disagree outright on the
Wandering Folk's lifespan (median 30 against 106) and on their final-cities
figure (4.9 against 7.9), so neither is averaged here. Nothing in this section
is a tested difference. It is a shape, and the shape is consistent across both
sets where it matters.

## 179. The escort budget, answered the other way round: the Unbound stop being wiped out at four bodies

> **The reading in this section is withdrawn by section 179c**, which built the
> arm this one asked for and found no relation between the Unbound's own escort
> and how often they are wiped out. The measurement below stands; the
> explanation of it does not. Read both.

324 games, three arms, two seed sets, the shipped default seating. The sweep's
own estimate was *"about 81 minutes (49-105, depending on how many run to the
turn limit)"*; it took **97.3 minutes at 18.0s a game**. Outside the estimate
and near the top of the stated range, and not a clean comparison this time: the
run overlapped the end of a suite pass for its first few minutes. The 15s in
`SECONDS_PER_GAME` is now wrong in the same direction for the third sweep
running.

Section 178 asked what a latecomer *arrives with*, having found that the
Unbound are not ground down but wiped out -- 8 or 9 games of 18, and 6 or 7
cities when they survive. Since section 157 the escort is a shields budget
divided by each faction's own starter, so the three latecomers arrive behind
very different guards:

| | starter | cost | **40 (shipped)** | 60 | 80 |
|---|---|---|---|---|---|
| Hivekin | Fodder-caste | 10 | **4** | 6 | 8 |
| Wandering Folk | Skirmisher | 13 | **3** | 4 | 6 |
| Unbound | Revenant | 20 | **2** | 3 | 4 |

### The column the arm was built for, and it moved

Games a side ended holding no city, out of 54 an arm and seed set. Every one of
the five factions was in every one of the 324 games, so these are rates out of
54 with nothing to adjust for.

| gone | 40 | 60 | **80** |
|---|---|---|---|
| Unbound, tuned | 26 | 22 | **19** |
| Unbound, held-out | 30 | 30 | **22** |
| **pooled /108** | **56 (52%)** | 52 | **41 (38%)** |

Non-increasing in both sets. Paired by seed -- the same 108 maps in every arm,
one map a game -- 40 against 80 is **21 games rescued against 6 lost, exact
McNemar p = 0.006**; held-out alone is p = 0.039 and tuned alone p = 0.12, the
same direction in both. Unpaired on the pooled totals it is p = 0.055, which is
the figure to quote if the pairing is doubted; the pairing is sound here because
seed fixes the map and the arrival schedule.

Three further Unbound columns move with it, both sets agreeing: cities 3.50 /
3.17 → **4.00 / 4.06**, units 31.1 / 25.6 → **34.2 / 36.3**, advances 13.6 /
13.4 → **16.6 / 16.2**. That is the bar `sweep-noise-at-108-games` sets, met on
the column the arm existed to move.

### And it is composition, not strength -- which is what `gone` was added to show

Conditioning on the games they survived, the Unbound end **smaller**:

| Unbound, survivors only | 40 | 80 |
|---|---|---|
| n | 28 / 24 | **35 / 32** |
| cities | 6.75 / 7.12 | **6.17 / 6.84** |
| population | 48.2 / 49.0 | 44.9 / 47.7 |
| advances | 22.1 / 25.3 | 23.1 / 25.7 |

Every headline rise above is the zeroes leaving the mean. The arm converts dead
games into live, slightly-smaller ones; it does not make a surviving Unbound
empire better at anything. **This is the whole case for the column.** Read off
`cities` alone, 3.50 → 4.00 looks like a side getting stronger, and it is a side
dying less often while its survivors get a little worse.

Wins agree that nothing got stronger: the Unbound take 13 → 13 → **16** of 108,
which at that rate is indistinguishable from chance
(`attribution-needs-the-same-bar`), and is not quoted as a gain.

### Section 159 ran this arm and reported no

This is the uncomfortable part. Section 159 swept 26 / 40 / **90** shields on
this harness, and 90 shields buys 9 / 6 / **4** -- for the two sides that matter
here, *the same arm as 80*. It shipped 40 and wrote the lever off, because at 90
the Wandering Folk went down on four columns in both sets and the Hive went up
on four.

Neither of those reproduced. The Wandering Folk at 80 against 40: cities 3.13 /
2.24 → 3.20 / 3.13, population 23.4 / 17.8 → 24.2 / 24.7, units 15.8 / 10.2 →
17.1 / 16.2, recruiting 36% / 25% → 38% / 33% -- flat to up on all four, which
is section 159's finding with the sign reversed. The Hive's wins are 25 → 31 →
26 of 108 against section 159's monotone 37 → 40 → 42, and its `gone` does not
move in either direction (24 → 19 → 22, p = 0.87). The board is not the one
section 159 measured: section 160 shipped the `latecomers` shuffle -- which
section 159 itself named as the Wandering Folk's real problem -- and 161, 163
and 174-177 followed.

What section 159 could not have seen either way is the Unbound's elimination
rate, because `gone` did not exist and `cities` is a mean. It quoted their wins
(2 → 3 → 0 of 108) and nothing else, and wins are the one column this arm does
not move. **That is the third time a number the report does not print has cost
a section**: section 125's missing hive ending, section 140's fourteen sections
of missing Hive economy, and now a lever rejected while the column it moves was
off the page.

### What the 60 arm says, and why it is not a finding

The Wandering Folk's best arm is 60, not 80: `gone` 65 → **53** → 60 of 108,
paired p = 0.029 at 60, with cities, population and units up in both sets. By
the usual bar that is a result. Three things argue against believing it:

- It is not monotone. 3 bodies → 4 helps, 3 → 6 does nothing.
- Section 159's own probe compared **2** bodies against **6** for this faction
  on a subset of these same seeds and found 5 of 18 standing either way.
  Together with this run, that is "2 and 6 alike, 4 better", which is a bump,
  and a bump across three sections is more often a false positive than a
  mechanism.
- It is one cell of six faction-by-arm comparisons. The bar in
  `sweep-noise-at-108-games` was written for a pre-specified column, not for
  the best of six.

So: unresolved, and worth a note rather than a number.

The pattern it *suggests* -- noticed after the fact, and said plainly as
post-hoc -- is that **four bodies is a threshold and shields are not the
dial**. Each faction improves exactly at the arm that puts it on four (the
Wandering at 60, the Unbound at 80), the Hive sits on four or more in every arm
and never moves, and the Unbound's 3-body arm does nothing at all. The design
that tests this is a floor on bodies rather than a bigger budget, and it is a
different claim, not smuggled in here.

### What it costs, and the cost is the reason not to ship it

Raising a *shared* budget to fix one faction inflates all three, and the board
stops resolving:

| of 108 | 40 | 60 | **80** |
|---|---|---|---|
| ran out of turns | **16** | 22 | **28** |
| Kingdom wins | **40** | 29 | **28** |
| dominance endings | 22 | 13 | 13 |

Unfinished games paired 40 → 80 is **18 against 6, p = 0.023**; the Kingdom's
wins are 21 against 9, p = 0.043. A quarter of games not finishing is a real
cost twice over: the harness's own warning says those games are not draws and
every number above is short of them, and a game nobody can close is worse to
play than an uneven one.

The two are connected, and only partly. Pooled over all 324 games, the chance a
game runs out of turns is set almost entirely by how many sides are still
holding cities at the end:

| sides left standing | 2 | 3 | 4 | 5 |
|---|---|---|---|---|
| games | 34 | 122 | 127 | 41 |
| ran out of turns | **0%** | 5% | 26% | **66%** |

The arm moves that distribution the wrong way -- mean sides standing 3.44 →
3.59, four-survivor games 37 → 47 of 108 -- but only by about two games of the
twelve. The rest is within strata: four-survivor games went 9/37 unfinished to
16/47, five-survivor 7/14 to 10/13, both on small n. So the clock is not what
rescues the Unbound (of the 41 games they ended with nothing, 2 were unfinished,
the same 2 as at 40 shields); it is that a board where more latecomers survive
is a board nobody has the army to finish, and that is the cost of buying
survival with a shared budget rather than a targeted one.

It would be easy to read the win table as balance arriving:

| wins /108 | orc | Kingdom | Hive | Wandering | Unbound | unfinished | spread |
|---|---|---|---|---|---|---|---|
| 40 | 11 | **40** | 25 | 3 | 13 | 16 | 37 |
| 60 | 8 | 29 | 31 | 5 | 13 | 22 | 26 |
| 80 | 7 | 28 | 26 | 3 | 16 | 28 | 25 |

The spread falls 37 → 25, and almost all of it is the unfinished column
absorbing the Kingdom's twelve lost wins. The Wandering Folk are on 3 at both
ends and the orcs lose four. **More even here mostly means less decided**, and
that is the kind of improvement that looks good in a table and bad on a
Saturday.

### What I would ship: not this

Not 80 shields. The finding is real and the route to it is wasteful -- the Hive
goes from four bodies to eight to buy the Unbound their third and fourth, and
the Hive is the faction that moves least in this entire run. The confounding was
recorded before the run was started and it is now load-bearing: nothing here
separates "the Unbound arrive with a guard" from "every latecomer arrives with a
guard, so no latecomer can be finished off" -- and the unfinished column says
the second is happening.

The next arm is a **floor on escort bodies at the shipped 40**, which is worth
being honest about: 40 shields buys at most four of the cheapest starter, so a
floor of four is "everybody arrives with four" with the budget kept as a ceiling
for a future expensive starter. It keeps what section 157 was actually for --
the class is priced, faction six needs no entry, the hand-maintained list stays
retired -- and it gives the Hive nothing it does not already have, which is the
arm this run says to run. It does not contradict section 125 either: two was
measured for the Hive, "three and four add almost nothing" was measured for the
Hive, and the Hive is the one faction already at four.

### Limits of this section

- Three arms, 108 games each. The effect size on the column that moved is 15
  games of 108; a second column agreeing in both sets is the only reason it is
  stated at all.
- Every p-value here is one of about a dozen computed on this run and none are
  corrected. The Unbound's 0.006 survives any correction worth applying; the
  Wandering's 0.029 does not, which is why it is written up as unresolved.
- The arms differ in *three* factions' arrival packages at once. No part of this
  run can attribute an effect to one faction's guard.
- 26% of the 80-shield arm ran out of turns, and those games are missing from
  every mean in it. `gone` is not one of them, which was worth checking rather
  than assuming: of the 41 games the Unbound ended with no city, **2 were
  unfinished**, the same 2 as at 40 shields. The rescued games are not hiding in
  the unfinished bucket.

## 179c. The floor came back null, and it takes 179's reading with it

324 games, three arms, two seed sets. The estimate -- recalibrated to 18s a
game in this section -- said *"about 97 minutes (58-126)"* and it took **114.8
minutes at 21.3s a game**. Inside the range this time, in the top third, and
the first run where the harness's own promise and its outcome were the same
order of thing.

Section 179 measured the Unbound ending with no city in 56 games of 108 at the
shipped budget and 41 at 80 shields, paired 21 rescued against 6, p = 0.006,
and read it as *two Revenants is not enough to hold the ground and four is*. It
also recorded, before the run, that the attribution was confounded by design: 80
shields doubles the Hive too. This section built the arm that was supposed to
separate those. **It does not reproduce.**

### The shipped arm came back bit for bit, which is what makes the rest possible

Before anything else: the shipped arm in this run is **identical to the shipped
arm two days earlier in all 108 games and every column** -- turns, fights,
captures, map hash, every faction's cities, population, units, advances, routes.
Zero rows differ.

That is worth more than a reassurance. It means the two runs' arms sit on the
same 108 maps and can be pooled, so what was three arms and three arms is now
**five arms in one design**, and the thing section 179 could not do -- hold the
Unbound's own escort fixed while changing the others -- can be done after all:

| arm | Hive | Wandering | **Unbound** | Unbound `gone` /108 | p vs shipped | ran out of turns |
|---|---|---|---|---|---|---|
| as shipped | 4 | 3 | **2** | 56 | -- | 16 |
| floor of 4 | 4 | 4 | **4** | 49 | 0.25 | 21 |
| 60 shields | 6 | 4 | **3** | 52 | 0.56 | 22 |
| floor of 6 | 6 | 6 | **6** | 47 | 0.11 | 24 |
| 80 shields | 8 | 6 | **4** | 41 | **0.006** | **28** |

### The contrast the arm existed for

**`floor of 4` and `80 shields` give the Unbound the same four bodies.** They
differ only in what the *other two* latecomers bring. Unbound `gone` is 49
against 41, and paired by map 80 shields is better by 18 to 10, p = 0.18 --
nowhere near a difference, but the direction is the wrong one for the
hypothesis and the hypothesis is the thing being tested. With their own guard
held constant, the gap between the two best readings of this lever is not
theirs.

Order the arms by the Unbound's own bodies and there is no relation at all: 2 →
56, 3 → 52, 4 → **49 and 41**, 6 → 47. The same four bodies reads as a
seven-game improvement in one arm and a fifteen-game improvement in another.

Order them by *total* bodies arriving on the board and one column lines up
perfectly -- the cost:

| bodies on the board | 9 | 12 | 13 | 18 | 18 |
|---|---|---|---|---|---|
| ran out of turns /108 | **16** | 21 | 22 | 24 | **28** |

**The cost is lawful and the benefit is not.** That is the opposite shape from
the one a shippable change has.

### The Hive was the control and the control moved more than the subject

Written into the arms before the run: the Hive is on four bodies in *both*
shipped and `floor of 4`, so anything that moves for it between those two arms
is the run's own noise-plus-side-effects, measured rather than assumed. It gives
a yardstick this project has wanted for a long time.

| between shipped and floor-of-4 | `gone` (t / h) | cities (t / h) |
|---|---|---|
| **Hivekin** -- lever unchanged | 15 / 9 → 10 / 12 | 2.63 / 3.35 → **3.41 / 2.96** |
| **Unbound** -- lever doubled | 26 / 30 → 24 / 25 | 3.50 / 3.17 → **3.28 / 3.52** |

The faction whose escort did not change moved its cities by +0.78 and −0.39. The
faction whose escort went from two bodies to four moved its cities by −0.22 and
+0.35 -- **less than the control, and in disagreeing directions**. Six games of
108 on `gone` against the control's own three-and-five. By the bar in
`sweep-noise-at-108-games` that is not a result, and for once the noise estimate
came out of the same run rather than out of a memory of other runs.

### So nothing ships, and 179's reading is withdrawn

`HIVEKIN.escortFloor` stays at **1**, which is the floor the line always had.
What section 179 should have said is what this pair of runs says together:
**four arms out of four move the Unbound's elimination rate mildly downwards,
one of them clears significance, and the one that clears it is the extreme of
five with no mechanism that survives holding their guard fixed.** The 56 → 41
stands as a measurement and no longer stands as an explanation.

This is `attribution-needs-the-same-bar` and `sweep-noise-at-108-games` arriving
together, and the reason it was catchable at all is that the confound was written
down *before* the first run rather than discovered in the second.

The lever is kept rather than reverted, for three small reasons and no large
one: it replaces a magic `1` with a named constant, the test beside it now
counts units standing on a map where it used to assert `Math.max(1,
Math.floor(1 / 20))` in the test file, and a starter dearer than the whole
budget would need it. It is the same reasoning as `HIVEKIN.escort`, kept since
section 157 as a superseded count.

### What did survive, and it is not nothing

**The Wandering Folk gain from a bigger escort on every arm and both sets, and
it never saves them.** Cities and units against the shipped 3.13 / 2.24 and
15.8 / 10.2:

| | floor 4 | 60 shields | floor 6 | 80 shields |
|---|---|---|---|---|
| cities (t / h) | 3.80 / 2.65 | 3.89 / 3.15 | 3.70 / 2.65 | 3.20 / 3.13 |
| units (t / h) | 18.8 / 13.0 | 18.9 / 15.7 | 20.9 / 12.7 | 17.1 / 16.2 |

Sixteen cells of sixteen, up. Meanwhile `gone` is 65 → 59, 53, 58, 60: better in
all four arms, significant in one (60 shields, p = 0.029, the cell section 179
left unresolved; `floor of 4` puts them on the same four bodies and reads 12
better to 6 worse, p = 0.24 -- agreeing in direction and not in strength, so it
stays unresolved).

That shape is exactly what section 159's probe found by a different route:
tripling their escort made them die **later**, build more founders, and leave
exactly as many standing. A bigger arrival makes the Wandering Folk *bigger
while they last*. Whatever ends them is not what they land with, and this is now
the third section to say so from a third direction. It belongs in whatever
section finally takes up their survival, and the lever to stop reaching for is
the arrival package.

### Limits of this section

- Pooling two runs is licensed by the shipped arm being bit-identical across
  them, and by nothing else. It would not be licensed if any game had differed.
- The five arms were not designed as one experiment; they are two three-arm
  ladders sharing a control. The body counts are badly collinear --
  `floor of 4` against `80 shields` is the only pair that isolates one faction's
  guard, and it is a single pair.
- Every p-value here is one of roughly twenty computed across the two runs and
  none are corrected. The honest reading of the set is the shape, not any cell.
- 21 to 28 games of 108 ran out of turns in the four non-shipped arms and are
  short of every mean in them.

## 180. Tribute is a share of the purse now — MEASURED, 324 games

Jeremy, having read section 154's item 1 back: *"Proportional one-off, I assume
the three factions without mentioning wandering folk was just an error (gold is
critical to their recruitment capability), build it."* Both rulings are taken:
the Wandering Folk are the third side with dead gold, and section 154's own
sentence naming only two was the error.

### What was wrong with the old number

`aiTerms` has priced a treaty the same way since section 135: `min(me.gold, 25)`
offered when outmatched, `min(them.gold, 30)` demanded when ahead. Those were
set when the open question was whether gold could move at the table **at all**.

Section 154 measured what the table now sits at. Sides end on **500 to 730
banked**; the Kingdom banks 728 and spends 952 a game. Against that, 25 gold is
not a term in anybody's decision -- it is a rounding error -- and section 168
saw the same fact from the other end as peace terms moving **3 to 49 gold in a
whole game**.

So the lever was never "does gold work at the table". It was that the figure
had not moved while the economy around it grew by a factor of twenty.

### What ships

`TRIBUTE` in `sim/diplomacy.ts`, pinned whole in `control()`:

| | |
|---|---|
| `offers` | 0.2 of the **payer's own** purse, when badly outmatched |
| `demands` | 0.25 of **their** purse, when well ahead |
| `cap` | 120 in any one treaty |
| `floor` | 10, below which nothing is written into the terms |
| `offersWhenOutmatched` / `demandsWhenAhead` | 1.3 and 0.8, **unchanged** |
| `proportional` | the switch; off is the old game, exactly |

**The share is on the payer in both directions**, which is the shape of the one
gold sink in this game that works. Section 136 priced turning a spy as
`min(gold, buyer.gold)` and thereby made it wealth-proportional -- it drains the
rich more than the poor -- and it got there for reasons that had nothing to do
with the economy. This is that, on purpose, for the second time.

**The cap is set against `goldScale`, not picked.** `aiAccepts` adds
`gold / DIPLOMACY_AI.goldScale` to wanting peace and `goldScale` is 100, so 120
is **1.2 points of wanting**. The strength ratio -- the thing the whole decision
was built around -- is clamped to 1.5, for the reason `tiringCap` gives at
length: a term that can exceed the entire decision on its own is a bug wearing a
number. So gold can outweigh a grudge and can never outweigh the balance of
power. Without the cap a side with 5000 banked buys peace from anybody,
whatever is happening in the field.

**The band is untouched and is now a lever.** Section 154 suspected the band,
not the figure, is why most offers carry no gold. Making a payment bigger does
not make it more frequent, so that stays a separate question with its own arm
rather than being changed in the same breath.

### The player's side of the table, which was the same stale number

`offers()` in `ui/talks.ts` hardcoded 25, 50 and a demand of 25. Left alone,
the player would have haggled in pennies while an AI across the table asked for
a fifth of their treasury. The buttons are now priced off `tributeOf` -- the
full rung and a half rung, out of the player's own purse, and the demand out of
theirs. A rung the floor swallows is left out rather than shown at zero, and
the demand is left out when they have nothing worth demanding, which it could
never have been signed with anyway: `affordable` refuses it.

Driven in the running game: 600 against 800 gives *pay 60 / pay 120 / demand
120* (their 200 capped); 100 against 60 gives *10 / 20 / demand 15*; 30 against
20 gives **"Offer peace" alone**, both rungs and the demand under the floor.

### The Orcpedia

*"Tribute, and why it is never a round number"*, under Diplomacy, between the
talks and breaking it. It reads the constants rather than restating them, so
the share, the cap and the floor cannot drift out of the text.

### What was predicted, before the arm ran

Kept as written, so the section below can be read against it rather than
alongside a tidied-up version of it:

- The three dead-gold sides (Hive, Unbound, Wandering Folk) are the ones with
  deep purses and small armies, so they are the side that **pays**. Their
  banked gold should fall. That is the point of the section.
- The gold goes to whoever is winning the war, who already has a working sink
  in espionage. **This is the risk and it should be read first**: section 154's
  case for tribute over mercenaries is that peace is worth most to the loser,
  so the *value* runs opposite to wealth -- but the *coin* still runs toward
  the leader. If the Kingdom's banked gold rises while nobody else's falls,
  this is a transfer to the strongest side wearing a sink's clothes.
- The Hive may never be billed at all. It wins by its own ending without
  contesting the military dimension, so a band that only opens on a lopsided
  *war* may simply never open for it -- in which case the faction with the
  deadest gold is untouched and the band, not the share, is the lever.

The second and third of those are reasons the arm wants `gone`, `wins` and
banked gold read together, not a treasury column on its own. (The run could not
do it: see below. The harness has no treasury column at all.)

### Measured, 324 games

The harness printed its own estimate and it is the one quoted: *"3 arms x 2
sets. 324 games, about 97 minutes (58-126, depending on how many run to the
turn limit)."* It finished in **92.5 min, 17.1s a game against SECONDS_PER_GAME
of 18**.

**The canary passed at full scale.** Arm 1 against section 179c's `as shipped
(no floor)`: **108 rows compared on the same seeds, 52 data columns each, zero
differing**. So nothing unpinned leaked into `control()` when TRIBUTE was added,
and both runs' comparisons stand.

| arm | Horde | Kingdom | Hive | Wandering | Unbound | nobody |
|---|---|---|---|---|---|---|
| flat 25 and 30 | 11 | **40** | 25 | 3 | 13 | 16 |
| a share of the purse | 12 | **31** | 29 | 3 | 14 | 19 |
| and offered more often | 12 | **30** | 29 | 4 | 15 | 18 |

### The figure moved the game. The band did not.

Paired on 108 maps, the figure step (arm 1 to arm 2) changes the winner on 22 of
them, and the whole of it lands on one side: **the Kingdom loses 11 and gains 2,
net -9, p = 0.022**. Nobody else is significant -- the Hive gains 4 at p = 0.29.

It clears the bar this project set for believing a swing. **Both seed sets
agree**: tuned 18 to 15, held-out 22 to 16. And **a second column moves with
it**: *points* victories fall **13 to 7** (tuned 5 to 1, held-out 4 to 1),
dominance 22 to 19, and fights per game fall in both sets (454.9 to 437.5 tuned,
437.4 to 412.5 held-out).

Those are the war victories, which says what happened without needing a theory
about it. Of the eleven maps the Kingdom lost: it had been winning **five by
dominance, four on points, two by Object**, and they went to the Hive (3), the
Unbound (2), the Horde (2) and **to nobody at all (4)**. Unfinished games rise
16 to 19.

The band step is **dead**: same winner on 91 of 108 maps, the Kingdom net -1,
every side p = 1.000. Widening the band to 1.1 / 0.9 offers tribute in more
treaties and changes no outcome. **It does not ship.** `offersWhenOutmatched`
stays 1.3 and `demandsWhenAhead` stays 0.8, now measured rather than inherited.

So of the two candidate explanations section 180 was built to separate, it was
the **figure**, not the band. That is worth more than the result itself: it
retires the other half of the question instead of leaving it open.

### Is it a balance win? Partly, and one side is untouched.

The Kingdom went into this run at 40 of 92 decided games, nearly half, and the
clear strongest side. 31 of 89 is a flatter table and the Hive is the main
beneficiary. But three of the nine wins taken off it **became nobody's**, and a
game that reaches turn 300 undecided is not a side's win redistributed, it is a
game that got slower. The honest version is: the top came down, and part of the
cost was paid in unfinished games rather than to another faction.

**The Wandering Folk did not move: 3, 3, 4.** They are the side Jeremy named as
the one gold matters most to, and the sink whose figure was just multiplied by
twenty leaves them exactly where they were. Whatever is wrong at 3 wins in 108,
the price of a treaty is not it.

### What this run could not read, and that is a setup error

Section 180 pre-registered **banked gold per side, read with `wins` and
`gone`**, as the first thing to look at -- it is how a drained hoard is told
from a transfer to the leader. **The harness does not record it.** The sweep's
gold column is `routeGold`, which is income per turn from trade routes, not
treasury; section 154's 728-banked figure came from a separate instrumented
probe, not from a sweep.

So the question the section exists to answer is still open after 92 minutes of
measurement, and the reason is that the reading was specified for a column that
was never there. Checking that the pre-registered read is a column the harness
emits costs one grep, and it was not done.

What that leaves genuinely unknown:

- **Whether the three hoarding sides end with less banked.** Unmeasured. The
  win shift is consistent with tribute mattering, which is weaker evidence than
  the number itself.
- **Whether the Hive is ever billed at all.** Also unmeasured, and the third
  arm was supposed to answer it from the band side; since the band step is dead
  in outcomes, it says nothing either way about who pays.
- **Whether this is a sink or a transfer.** The leader losing wins argues
  against the registered risk -- a transfer to the strongest side should not
  cost the strongest side nine wins -- but that is an inference, and the
  treasury column is what would settle it.

The fix is a treasury column in the sweep record (`gold` per side at the end,
beside `routeGold`) plus a tribute counter per side: paid, received, and
billed-at-all. Both are a few lines in `tools/sweep.ts`, and once they exist
every later gold section gets the reading for free instead of re-earning it.

## 181. The short list: what each side changes, before there is an Orcpedia to read

Jeremy: *"I think we should have a modal popup to explain the high level
mechanics of each faction where there are differentiators (like recruitment,
exorcism, etc)"*, and then, on where it goes: *"First contact plus the hover on
the game picker -- the 'complete rules' in the orcpedia is already there for
those that want to read about it in full, but I want to have the short list for
players that are looking for a quick differentiator between factions to decide
which to play. They will always have the full orcpedia once they've started
playing."*

That is the whole specification and it settles the thing that would otherwise
have been got wrong: **this is not the rules.** The Orcpedia has those, in full,
one keypress away for the entire game. This answers one question -- how is this
side different from the other four -- and stops.

### What the audit found first, which changes the shape of it

Before writing a word of it, what is actually different per side:

| side | has |
|---|---|
| Hivekin | `HIVE_RULES` in the Orcpedia: the Queen, burrowing, the arrival-priced ending |
| Unbound | `UNBOUND_RULES`: dispersing, re-forming, exorcism |
| Wandering Folk | Recruit (`recruiting.ts` gates on `faction !== 'wandering'`) -- documented in the **economy** pane, not with the faction |
| Horde | **nothing** |
| Kingdom | **nothing** |

Grepped across the sim: there is no branch on `'orc'` or `'human'` outside
flavour naming, and `endings.ts` records that three `=== 'orc'` were
deliberately taken out. The two empires differ by roster, advance tree and an
AI temperament lean, and that is all.

So two of the five entries say *"no rule of its own"*, and that is the honest
answer rather than a gap to pad. For a player choosing a side it may be the
single most useful line on the screen.

What the roster audit gave, for the lines that needed a fact rather than a
feeling (whole tree, unweighted):

| | fighters | attack | defence | cost |
|---|---|---|---|---|
| orc | 33 | 7.82 | 4.61 | 57.9 |
| human | 25 | 6.84 | 5.88 | 52.6 |
| wandering | 23 | 6.96 | 4.22 | **70.8** |
| hivekin | 20 | 4.15 | 3.20 | 49.4 |
| unbound | 13 | 4.46 | 3.46 | 45.5 |

The Horde leans to attack at 1.70 and the Kingdom is nearly square at 1.16,
which is what *"more ways to hit than to hold"* is standing on. And the
Wandering Folk having the dearest units in the game is not decoration -- it is
`recruiting.ts`'s *"Create, the ordinary training path at a quarter more than
anybody else pays"*, so the two lines in their entry are the same fact from
both ends.

### Where it lives

`FactionDef.differs: string[]`, **required rather than optional**. A sixth
faction cannot be added without somebody deciding what makes it worth picking,
which is the decision that went missing when the Hivekin arrived with no entry
in any roster filter.

Shown in two places off the one array, so they cannot drift:

- **The picker**, under the Play-as row. Hovering a card shows that side's
  list; leaving goes back to the chosen side's, suffixed *"-- your pick"*. It
  opens on the chosen side rather than empty, because a player who has already
  decided should not have to go hunting to see their own.
- **First contact**, in the dialog that already exists, under the mood and
  **above** the two envoys. It was below them at first, which put it under the
  fold at 1280x900: the one place the information is worth having is the one
  place nobody would have scrolled to find it.

### The panel has a fixed floor, and a test holds it there

Measured in the running game, the five lists rendered at 99, 99, 116, 151 and
99 pixels. Sweeping the cards would have shoved the Begin button up and down
**52 pixels under the cursor**, which is the kind of thing that makes a hover
panel feel broken rather than informative. The Wandering Folk's entry was
tightened and the panel floored at 124, and all five now render at exactly
that.

That floor is only safe while the lists stay about the same size, so it is a
test rather than a hope: every list is 2 to 4 lines and no line over 135
characters, checked for every faction in `FACTION_IDS`. A sixth faction with a
paragraph in it fails that test instead of silently making the dialog jump.

### Checked

- `tests/ui/contact.test.ts`: the dialog shows the met side's lines and **not
  the player's own** -- showing your own list on meeting somebody is the dialog
  talking to the wrong side of the table -- plus the length bound above.
- `tests/ui/picker.test.ts`, new: opens on the chosen side and says so, follows
  the cursor, goes back on `mouseleave`, follows a change of choice. Each was
  run against the code with the matching wire cut, and fails there.
- Driven in the browser besides, which is where the below-the-fold problem and
  the 52-pixel jump were found. Neither would have failed a test.

## 182. Playing it on a phone — QUEUED, last

Jeremy, 2026-11-15, placing it himself: *"an item for the end of the queue --
optimize for playing the game on a device (phone/tablet) since the design
currently works best with mouse/keyboard, not touch/tap/etc. But that can be at
the very end of the queue, and doing that work will both help players that want
to play on the go, and potentially help for any future port we might want to do
for an app."*

**It is last, and that is his instruction rather than my ranking.** Written
down now so the shape is not re-derived later, not so it jumps the queue.

### Why it is worth writing down early even though it is last

The second half of his reason is the part that decays if it is left unwritten:
a touch pass is **also the groundwork for a port**, because the things that
make a game awkward on a phone are mostly the things that assume a pointer with
hover, a right button and a keyboard. Every one of those assumptions is cheaper
to find than to fix, and cheapest of all to stop adding.

Which means this item has a job *before* it is started: anything built between
now and then should avoid widening the gap where it costs nothing to avoid it.

Section 181 was checked against that rule rather than assumed to fail it, and
it **passes**: the picker panel is wired on `mouseenter`, but a tap selects the
card, which fires `change`, which shows that side's list. Driven in the browser
with a bare `click()` and no mouse event at all -- *"The Hive As It Stands --
your pick"*. What touch loses is previewing a side without choosing it, and
that is not a touch concept; tapping through the five costs nothing, since
nothing is committed until Begin.

Worth keeping because the first draft of this section asserted the opposite and
was wrong. A hover handler is not automatically a touch bug, and guessing which
ones are is how an audit produces a list of two hundred things that mostly
work.

### What is already known to be in the way

Not an audit -- an audit is part of the work -- but what is visible from having
written the interface:

- **Information that lives only in a `title`.** Eight of them carry real prose
  rather than a label: what a tile yields and *why* in the city panel's crop
  grid, a unit's blurb and a structure's blurb in the build list, the mood bar's
  explanation, a veteran chip's full line in the Orcpedia. A `title` has no tap
  path at all -- it is not a degraded experience on touch, it is nothing -- and
  the mood bar already shows the way out, since it carries the same text twice,
  once as `title` and once as `data-tip`.
- **The keyboard is a first-class input.** The Orcpedia has a whole *Every key*
  topic, and B, F, S, N, Space, Enter, V and T are real controls. A phone has
  none of them, so anything only reachable by key is unreachable.
- **Right-click and drag.** The map pans by drag and the selection model uses
  clicks that a touch surface will deliver as taps with slop; `dragMoved` and
  `lastPointer` in `main.ts` already exist to tell a drag from a click and are
  the right place to look first.
- **The canvas is sized for a desktop viewport**, and the side panel, top bar
  and city panel are laid out beside it rather than over it. A 390-point phone
  is not a narrow desktop.
- **Two-finger gestures do not exist.** Pinch to zoom is the one thing every
  player will try first on a map.

### The cheap thing to do in the meantime

Nothing in this section, but a rule for the sections before it: **when a new
control is added, give it a tap path at the same time or write down that it has
none.** The fixing is not the expensive part. Finding out which of two hundred
interactions quietly assumed a mouse, three years after they were written, is.

## 183. The column section 180 asked for and did not have — DONE, and it answered 180

Jeremy, having read section 180's result: *"Add the gold column and tribute
counter."*

### What went wrong, exactly

Section 180 priced a treaty as a share of the purse and pre-registered its
reading **before** the arm ran, which is the habit this project has spent
twenty sections building:

> read banked gold per side together with `wins` and `gone`. If the Kingdom's
> banked gold rises while nobody else's falls, this is a transfer to the
> strongest side wearing a sink's clothes and should come back out.

Then 324 games ran for 92 minutes and **could not answer it**. The sweep's only
gold column is `routeGold`, which is income a turn from trade routes. Nothing
anywhere recorded a treasury, and nothing recorded a payment. Section 154's
"the Kingdom banks 728" came from a separate instrumented probe that was never
folded back into the harness.

**Nothing caught it, and that is the interesting part.** Not the identity
guard, which compares settings. Not the suite, which was green. Not the smoke,
which ran 18 games and printed a table with no gap in it. Not the canary, which
passed. Pre-registering a reading is the right habit *and* it quietly adds a
new way to be wrong: the reading is now prose, naming a quantity nobody checked
was collected. The arm still runs. The result is still significant. The
question it was run for is still open.

### What ships

Five columns per side in the sweep report, and a tally in the game.

**In the game.** `state.diplomacy.tribute`, by player id:
`{ paid, got, bills, takes }` -- gold handed over, gold taken, and the number
of treaties that carried any in each direction. Written in exactly one place,
`signPeace`, which is the single point where treaty gold changes hands: the AI
path (`aiDiplomacy`) and both player paths in `talks.ts` all go through it, so
there is no second place to forget. `tributeTally(state, id)` reads it and
returns zeroes for a side that has never signed anything.

Four numbers rather than one net figure, because a net figure answers none of
the four questions: **a side that paid 300 and took 300 is not a side that
never paid**.

**In the report**, on the per-side block:

| column | what it is |
|---|---|
| `gold` | mean gold **banked** at the end |
| `paid` | mean tribute handed over in a game |
| `got` | mean tribute taken in a game |
| `billed` | **share of games** this side ever paid in |
| `took` | share of games it ever was paid in |

`billed` is a share and not a mean number of treaties on purpose. The open
question is *"is the Hive ever billed at all"*, and one game in fifty is 0.02
treaties a game, which prints as `0.0` and reads as never. 2% does not. There
is a test for precisely that, because it is the mistake the column exists to
stop.

They go on the **same line as `wins` and `gone`**, which costs the block forty
characters and is the whole point: the pre-registered reading was gold read
*together with* those two, and a gold table on its own page is the version of
this column that still would not answer it.

`Gold` and `RouteGold` sit four characters apart in the raw rows. Both carry the
word they differ by, so neither is "the gold column".

### Tests

- The tally records both sides of a payment, in gold and in treaties; a demand
  bills the other side; two treaties add up. Each fails with the recording in
  `signPeace` cut out -- checked.
- A treaty with no gold on it stores **nothing at all**, and still reads as
  zeroes rather than as a missing side. This one passes against the old code
  too, which is its job: it is the one guarding the distinction section 180
  could not make, between *never billed* and *not recorded*.
- It survives a save and a load.
- `report()` puts `gold` on the same line as `wins` and `gone`; `billed`
  prints 2% for one game in fifty and 0% for none; the raw rows carry
  `orcGold` and `orcRouteGold` as different columns. All three fail with the
  columns cut from the table -- checked.

### What the column could not do by itself

The columns are empty of history: they measure the next run, not the last one.
Answering section 180 meant running its ladder again with them present, which
Jeremy asked for -- see below.

What the column also means is that the *next* gold section gets the reading for
free instead of re-earning it, and that the specific failure of section 180
cannot recur silently: a missing column is now a failing test rather than a
quiet hour.

### What the columns found: the ladder again, 324 games

Jeremy: *"Push it and run the §180 ladder again with the new columns."* The run
is the same ladder on the same seeds, in a local tree with both branches merged
-- neither alone has the arms and the columns together. The harness's own
estimate: *"3 arms x 2 sets. 324 games, about 97 minutes (58-126, depending on
how many run to the turn limit)."* It finished in **96.7 min**, 17.9s a game.

**The instrumentation is inert, proven rather than assumed.** All three arms
reproduce section 180's run **exactly** -- 108 rows each, all 54 pre-existing
columns, zero differences -- and arm 1 still matches section 179c's shipped arm.
So recording a payment does not change the game, the gold figures below are
attached to precisely the games section 180 measured, and its win result stands
unaltered rather than re-measured.

#### 1. The Hive is billed, and the figure was what hid it

Section 180's third open question, answered, and it is the strongest result in
the run:

| | billed: flat | share | gold paid: flat | share |
|---|---|---|---|---|
| Hive, tuned | 13% | **39%** | 3 | **51** |
| Hive, held-out | 17% | **37%** | 4 | **45** |

Paired per map: billed t = +3.43 and +3.05, sign test p = 0.003 and 0.007; gold
paid t = +3.76 in both sets. Both seed sets, both columns, one direction.

So the band **does** open for the Hive. Section 180 guessed it might never --
the Hive wins by its own ending without contesting the war -- and that guess was
wrong. What made the bill invisible was the figure: the Hive was already being
billed in one game in seven and paying **3 gold** for it.

That is the same verdict section 180 reached from the win column, arrived at
from the other end, which is the best kind of agreement available here.

#### 2. The sink drains one of the three hoarders, by about a tenth

The point of the section was that the three dead-gold sides should **end with
less banked**. One does.

| side | tuned | held-out | pooled, paired |
|---|---|---|---|
| Hive | −44 (t −1.38) | **−80 (t −2.38)** | **−62, t = −2.68** |
| Unbound | −31 | +21 | −5, t = −0.20 |
| Wandering | +3 | +38 | +21, t = +0.72 |

Only the Hive moves in one direction in both sets, and it moves by roughly what
it pays: **−62 banked against +44 paid**. The hoard it comes out of is 540, so
this is an **11% dent, not a drained treasury**.

**Taking it no further than it goes.** The pooled t is 0.007 but the sign test
is 0.17, and the per-set signs agree while neither set is significant alone. A
mean that outruns its sign test is a skew: a minority of games where a lot of
gold moves, not a shift across the board. The honest claim is *the Hive's pile
is smaller by about a tenth*, and the second column moving with it -- the gold
it pays -- is what makes that worth believing at all.

The Unbound and Wandering Folk pay substantially more under the share (13 to 59
and 20 to 34) and **bank exactly as much**. They earn it back. Whatever is dead
about their gold, a treaty does not spend it.

#### 3. The registered risk is retired, with a number

Section 180 wrote the risk down before the arm ran: *"the coin still runs
toward the leader... if the Kingdom's banked gold rises while nobody else's
falls, this is a transfer to the strongest side wearing a sink's clothes and
should come back out."*

The coin does run toward the leader, hard. The Kingdom receives **+136 gold a
game** (t = +7.32, up on 71 maps and down on 9), four times what it took before.

And it banks **−10** (t = −0.19, up on 46 maps and down on 43). Nothing.

So the premise of the risk holds and the conclusion does not: the leader
collects the money, ends with no more of it, and -- from section 180 -- wins
nine fewer games. It does not compound a lead. The lever stays in. That is the
first time one of these registered risks has been closed by measurement rather
than by argument, and it is exactly what the column was added for.

(Part of why: the wider the band, the more the Kingdom **pays** as well --
billed 6% to 7% to 22% tuned, 15% to 30% to 43% held-out. The leader is on both
sides of the table.)

#### 4. The band moves money and not outcomes

Section 180 called the band step dead on outcomes -- 91 of 108 same winner,
every side p = 1.000 -- and the gold columns show it is not dead *mechanically*:
widening to 1.1/0.9 bills the Kingdom in more games (t = +3.87 pooled, up on 16
maps and down on 1) while its receipts do not move (t = −0.78).

That is a better statement than "no effect". The extra treaties a wider band
catches are ones where **the money does not matter to the result**, which is a
reason not to widen it rather than an absence of evidence.

#### What this did not fix

Section 154's finding was that gold is dead for three of five sides. After
this: the Hive's pile is down a tenth, and the Unbound's and the Wandering
Folk's are unchanged. All three still end on 250 to 500 banked.

**Tribute is a real sink that now reaches the side it was aimed at, and it is
not an answer to dead gold.** Section 154's item stays open, one faction
narrower and with a measurement seam that the next attempt does not have to
build.

The run is at `sweep-results/2026-11-17T05-23-29-259Z.txt`.

### The rule that comes out of it

**When a section's docblock names what to read, grep the harness for each named
quantity before launching the real run.** The per-game record near `routeGold:`
and the `measures` list in `rawRows` are the two places a column has to appear.
A reading with no column is not a measurement plan, it is a sentence.

## 184. Buying a town, which is section 154's last untouched option — MEASURED, 324 games

Jeremy, having read section 183's result: *"then live thread."* The live
thread is section 154's item 1, which section 183 reopened with a number
rather than closing: tribute is a real sink, it reaches the Hive, and all
three hoarding sides still end on 250 to 500 banked. Of that item's three
cheapest-first options, tribute shipped (180), mercenaries are closed as
measured-and-wrong, and **bribing a city has never been touched**. This is
it.

### Why this one is worth building and rush-buying was not

Section 4e's retirement of rush-buying is the trap to avoid, and its reason is
still true: *rush-buying scales with how many cities you have to spend it in,
so it pays the side that is already winning.* A gold sink that makes the leader
stronger is not a sink, it is a lead.

Buying a town looks like the same shape at first glance and is not, for one
reason that has to be designed in rather than hoped for: **the price has a term
in the victim's treasury.** A rich side is expensive to buy out. So the hoard
that makes a side the best buyer is also what makes it the hardest to buy from,
and the side that spends its hoard down is the side that becomes cheap. That is
a self-correcting shape, it is Civ 2's own (incite cost carries the owner's
gold), and it is the opposite of rush-buying's.

The second reason is that it is **not a military action with a gold price on
it**. Storming a town costs it: `captureCity` takes `sackSeverity` off its size,
razes a building per point of that, and sets `ruinedUntil`. A bought town is
whole — every building standing, nobody dead, the walls intact. That is what
makes it worth a great deal of money, and it is also the entire design
statement: *gold buys you the place as a place, where an army only ever buys
you the ruins of one.*

### What a town is asking

A fact about the target, exactly as `askingPrice` is a fact about a soldier, so
that two agents get quoted the same figure and the dial a player turns is what
they **offer**:

    base 80
    + 45 a point of size
    + 40 a standing building
    + 20 a body in the garrison
    + 0.15 of the owner's banked gold
    x (1 - 0.3 if the town is already talking or rioting)

Worked, against the figures section 183 measured. A Kingdom town of size 7 with
four buildings and eight bodies in it, its owner holding 829: **839 gold**. A
Wandering Folk town of size 3 with one building and three bodies, its owner
holding 331: **365**. Fomented first (section 136 slice 8), that second town is
**256**.

Those are the numbers the whole section turns on, so they are stated before
anything runs: a big fortified town is at the very top of what the richest side
in the game can reach, and a small one on a poor side's frontier is affordable
to the Horde's 243 **only** after an agent has spent a turn making it unhappy.
The garrison term means a defended town is dearer than an empty one without
making the purchase a combat calculation.

### Jeremy's three rulings

Asked before building, because each one changes the code rather than a number.

**The garrison is pushed out, not bought and not killed.** *"Pushed out to
their nearest town."* The soldiers refuse to serve a bought magistrate and will
not fight their own townsfolk either, so they walk home — to their side's
nearest remaining town. He also flagged the edge case, so: a side with no other
town has its garrison put out of the gate onto the nearest tile it can stand
on, and only if there is nowhere at all does it melt away. That ordering matters
because the alternative — enemy soldiers standing inside a town you own — is a
board state nothing else in this game produces.

**A capital is never for sale, at any price.** Not dearer: refused. It takes the
worst case off the board entirely (an empire decapitated by a purse) and gives
every side one place that cannot be taken this way, which is also the answer to
"what stops this ending a game on its own".

**Unrest cuts the price, and the two-step play is intended.** Foment, then buy.
It gives section 136's cheapest offensive rung a second purpose, and it means
the dear rung rewards a player who planned two turns ago rather than one who
happened to be rich today.

### What ships

`src/sim/bribery.ts`, built on `turning.ts`'s shape because the questions are
the same ones: a price that is a fact about the target, gold as the dial, three
named offers rather than a slider, and the money spent whether or not the answer
is yes.

- **A new rung on the ladder**: `buy`, `risk: 4.0`, between turning a soldier
  (3.6) and the double (4.5). Risk is calibrated against the whole ladder and
  not in isolation — the note in `SPY_ACTIONS` says why that matters.
- **Gated on `everyone-has-a-price`**, the advance that already carries
  turning. A sixth spy advance would need a name, and names come from Jeremy's
  design doc rather than from me; the flag is one word if he wants one later.
  The tree is untouched and the cost control is the price, not the research.
- **Refusal is being named**, as with turning and for the same reason: you did
  not watch from a hedge, you walked up and made an offer to somebody who has
  a report to write. The agent lives — a saboteur is caught at the works, a
  negotiator is merely shown the door.
- **A bought town arrives resentful**: `city.unrest` is set for eight turns on
  the new owner. The townsfolk were sold, and they know what they went for.
- **A settling period**: `city.sold` records who bought it and when, and no
  town may be bought again for fifteen turns. Without it the richest two sides
  pass a border town back and forth, which is the same failure
  `razeCity`'s note describes for storming one.

### What is predicted, and the risk, written down before the arm runs

Section 180 is the reason this section states its reading in terms of columns
that exist. All five are in the sweep today, from section 183: `gold` banked
per side, and `wins`, `cities`, `gone` beside it.

**Predicted:** banked gold falls for the Hive and the Kingdom, the two deepest
hoards, and `cities` moves between sides without `captures` moving — a town
changing hands with no fight is the mechanism's own signature. The Wandering
Folk, on 331 banked and 1 win in 54, are the side most likely to *lose* a town
to this and the least able to buy one.

**The registered risk is the one that killed rush-buying**: if the Kingdom's
win count rises while its banked gold falls, this is not a sink, it is the
leader converting a dead hoard into cities, and the owner's-treasury term has
failed to do its job. The lever for that is `ofTheirPurse`, and it comes *up*
rather than the whole rung coming out.

**The second risk is the Wandering Folk**, who cannot defend a frontier town
and would be the cheapest source of them. If their `cities` fall and their
`gone` rises, the floor belongs in the rule — a side's last two towns not being
for sale, the same shape as the capital ruling.

### Two things the tests found, which changed the rules

**Jeremy's edge case does not exist, and his own two rulings are why.** He
asked what happens to a garrison with nowhere to march to. Building the
fallback and then trying to test it showed there is no such case: a side whose
only town is this one cannot sell it, so there is always a town to march to.
That floor arrived by accident — `capitalOf` returns the oldest town a side
*holds* when it founded none of them, so a side down to one town has that town
as its capital, and the capital ruling refused it.

Taking it as settled would have left the floor **existing by accident, in
another module**, to vanish the day `capitalOf` stopped falling back. So it is
now its own rule in `canBuyTown`, asked *before* the capital rule so that the
truer sentence is the one the player is given: *it is all they have left*
rather than *this is their capital*. The two fallbacks behind it are kept and
documented as unreachable, and the deepest one was changed from deleting the
soldier to leaving it standing — an unreachable branch that destroys somebody's
units is the worst thing to be wrong about.

That rule is also **the floor under this section's second registered risk**.
The Wandering Folk, 1 win in 54 and 331 banked, cannot be bought out of the
game: their last town is not for sale at any price. The risk is not retired —
they can still be bought down *to* one town — but the elimination case is
closed by a rule rather than by hoping the numbers are kind.

**The AI reaches the rung, and it reaches it by ending its agent's turn.**
Three whole-game fixtures diverge from turn ~76, and `"sold"` appears nowhere
in any of them: no town was bought in any fixture game. The mechanism is the
`return` — an offer made and refused still spends the agent's day, so the agent
does not then read, gossip or foment, and every roll after that lands
differently. Which means the first thing to measure is not whether buying a
town wins games. It is **how often an agent spends its day being told no**, and
the ladder's cheaper rungs are what it is being spent instead of.

`npm run spyprobe` now counts offers for a town, towns bought, refusals and
gold spent, with the same guard the other rungs have: *nobody ever offered for
a town* and *offered and never once accepted* are both printed as warnings,
because a rung the AI never reaches measures as a rung that does nothing. That
is section 136's dearest lesson and it cost a sweep to learn.

### Does it ever happen? The probe, 24 games

Asked before paying for a sweep, which is the one habit this file has that
reliably saves an hour and a half. `npm run spyprobe`, 24 games:

    offers for a whole town 1.92 per game
      towns bought          1.21
      refused (and named)   0.71
      gold spent on towns   537

Against the same probe's figures for the rung below it — 14.46 offers for a
*soldier* a game, 989 gold — and against banked hoards of 250 to 850 from
section 183. So:

**It is on the board.** No `NOBODY EVER OFFERED` warning, no *offered and never
once accepted*. An arm of `BRIBE` will measure something, which is more than
could be said for the Burrower-caste or for the first cut of the agent abroad.

**It is a real sink.** 537 gold a game leaves a treasury for a town, which is
half again what the soldier rung moves and goes to a single purchase rather
than a dozen.

**And it may well be too strong.** 1.21 towns changing hands a game, by
payment, against sides holding three to seven. That is not a judgement the
probe can make — it counts, it does not weigh — but it is the number to hold in
mind when the sweep comes back, and the first lever to reach for is `base` and
`perSize` rather than switching the rung off.

### What the fixtures prove, and what they do not

Three whole-game fixtures diverge from turn ~76, with 19,000 to 27,000 changed
keys between them: whole different games. Rather than reasoning about that, the
cause was **isolated and measured** — `BRIBE.ai = false`, regenerate, and all
three come back **byte-identical to `main`**.

So the entire drift is the AI errand, and nothing leaked from the parts that
should be inert: not the new optional field on a city, not the new rung in the
`SPY_ACTIONS` table, not the Orcpedia entry, not the price readers. The same
discipline section 183's columns were held to, and the same answer.

What it does *not* prove is that towns were bought in those games: `"sold"`
appears nowhere in any fixture. An offer that is refused still spends the
agent's day and still returns, so the agent does not then read, gossip or
foment — and every roll after that lands differently. **The cheap rungs are
what this is being spent instead of**, and that is a cost the sweep should be
read for as carefully as the win column.

### Measured, 324 games — and it works, on the wrong side

The harness's own estimate: *"3 arms x 2 sets. 324 games, about 97 minutes
(58-126, depending on how many run to the turn limit)."* It finished in **97.4
min**, 18.0s a game. `sweep-results/2026-11-18T01-24-18-018Z.txt`.

**The canary is clean.** Arm 1 reproduces section 183's shipped arm over 108
rows and all 79 columns, zero differences. So the rule is inert when off, and
everything below attaches to precisely the games sections 180 and 183
measured.

#### 1. It is a real sink, and the registered risk is retired

The Kingdom's banked gold falls, on both seed sets, and it is the largest
movement in the run:

| | banked before | after | paired |
|---|---|---|---|
| tuned | 829 | 691 | **−138, t = −2.26** |
| held-out | 1017 | 612 | **−404, t = −3.22**, 8 maps up / 26 down, p = 0.003 |

Pooled, −271 a game at t = −3.84. And the thing the section was most afraid
of **does not happen**: the Kingdom wins **31 of 108 before and 31 after**,
same winner on 93 of 108 maps, every side's McNemar p ≥ 0.25. Money leaves the
deepest treasury in the game and the win column does not move. That is the
rush-buying shape asked for by name and answered no.

Nobody is eliminated either. The Wandering Folk go 3 wins to 4, `gone`
unchanged, and their `cities` **disagree between the seed sets** (+0.1 tuned,
−0.4 held-out) — so the second registered risk does not fire. The last-town
rule is doing its job and the floor at two is not needed on this evidence.

#### 2. The price is not the lever. There is no lever here.

Arm 3 charges half again as much for a town, and **every column disagrees
between the seed sets** — gold, cities, fights, captures, all of them. The
probe's 1.21 towns a game looked like something that wanted reining in; 324
games say the reining-in buys nothing measurable.

So the recommendation is to **ship it as built**, and that is a stronger
statement than it sounds: the one arm designed to find the number wrong failed
to.

#### 3. It drains the one side whose gold was never dead

This is the finding, and it is not a happy one.

Section 154's re-measurement is explicit that the Kingdom is **not** one of the
hoarding sides: it banks 725 and *spends* 950, so its deep treasury is working
capital. The three sides with dead gold are the Hive, the Wandering Folk and
the Unbound.

This sink moves the Kingdom's pile by 271 a game — and for the other four,
**the two seed sets disagree on the sign**: Horde −59 / +1, Hive −44 / +13,
Unbound +2 / −14. Only the Wandering Folk agree, weakly (−31 / −63, sign tests
0.405 and 0.804). Nothing is established for any of the three hoarders.

The mechanism is in the probe, which counts agents per side at the end:

    human    agents 3.21   gold 716
    orc      agents 2.71   gold 119
    hivekin  agents 1.38   gold 490
    unbound  agents 1.29   gold 356
    wandering agents 1.17  gold 376

**Buying a town needs an agent standing beside it**, and the sides with the
dead gold are the sides that do not go abroad. The Kingdom has nearly three
times the Wandering Folk's agents and twice the purse, so it is the side that
can reach the new sink — exactly as it was already the side reaching the old
one, turning soldiers.

**That is the same shape section 180 found and neither section named.** Both
gold sinks built for item 1 are gated behind *doing something to somebody
else*, and a side that hoards is a side that is not out doing things. Section
154's item 1 is still open after two sections of work, and now it has a
diagnosis rather than another candidate: **it wants a sink that does not need
an agent abroad.**

#### 4. A column that cannot answer what it was asked

`caps` rises by 1.08 a game (t = +2.25, 40 maps up / 16 down, p = 0.002), and
this section's pre-registered reading was *"a town bought is a town moved with
no fight, so `cities` should move between sides while captures do not."*

That reading cannot be answered, because `captures` in `sweep.ts` is counted by
`sweepOwners()` — **every change of a city's owner**, however it happened. A
bought town is a capture by that definition, and +1.08 is roughly the 1.21
purchases a game the probe counted. The column is not wrong; the prose assumed
a narrower meaning than the code has.

Which is section 180's error wearing different clothes, and worth stating as
the general form: **grep the column's definition, not its name.** Section 183
added the missing column and the habit survived it. The fix here is the same
and is cheap — a per-game count of towns bought, beside `captures` — and
without it no sweep of this rule can separate a war from a purse.

### A floor at four, and what it is aimed at

Jeremy, having read the run: *"then we'll do floor at four."*

The rule shipped with a floor of **one** — a side's last town is not for sale —
and that was only ever the elimination case. Four is a different statement:
**a purse can take from an empire; it cannot finish one off.** `BRIBE.floor`,
in `LEVERS`, so an arm of it is a real arm.

What makes it more than a rounded-up number is where the measured city counts
sit. From the 324-game run, towns held at the end:

| side | towns |
|---|---|
| Kingdom | 7.4 |
| Horde | 5.1 |
| Unbound | 3.1–3.2 |
| Hive | 3.0–3.6 |
| Wandering Folk | 2.4–3.4 |

So a floor of four is close to **"only the two large empires are for sale"**.
That is the opposite of where a purse naturally points — the cheapest town on
the board belongs to whoever is doing worst — and it is the half of section
184's own finding that the price model could not fix on its own. The
`ofTheirPurse` term makes a *rich* side dear; it does nothing about a poor one
being cheap. The floor does.

It also retires the second registered risk outright rather than by argument.
That risk was the Wandering Folk, on 1 win in 54, being bought down rather than
fought down; at this floor they are almost never for sale at all.

**And it costs something that has to be measured, not assumed.** The 324-game
result above was taken at a floor of one. Every one of those figures — the
Kingdom's −271, the flat win column, the price step being inert — describes a
rule that could buy from anybody with two towns. Narrowing the sellers to the
two largest empires is exactly the kind of change that quietly takes a rung off
the board, which is the failure this project has walked into twice. So the
probe comes before anything else, and the question it is being asked is the
only one that matters first: **does it still happen at all?**

#### The floor is cheap: the probe, 24 games

The question was whether narrowing the sellers to the large empires takes the
rung off the board. It does not.

| `npm run spyprobe`, per game | floor 1 | floor 4 |
|---|---|---|
| offers for a whole town | 1.92 | **1.71** |
| towns bought | 1.21 | **1.13** |
| refused (and named) | 0.71 | 0.58 |
| gold spent on towns | 537 | 493 |

**What that establishes, and what it does not.** It establishes existence and
order of magnitude: no `NOBODY EVER OFFERED` warning, over a town bought a
game, a few hundred gold a game still leaving a treasury. That was the
question, and the answer is that the floor costs roughly a tenth of the rung.

It does **not** establish that the difference is a tenth. The probe is not a
paired instrument — the two runs are 24 different games, not the same 24 games
played twice, because the floor changes behaviour and the games diverge from
the first offer it blocks. 1.92 against 1.71 over 24 unpaired games is inside
what this tool can resolve. Attribution needs the same bar as any other claim
and the probe cannot clear it.

**Why it costs so little is not instrumented, and the obvious answer is not
evidence.** The comfortable story is that the sellers were already the two
large empires, because they are the ones an agent can reach. That is a story,
not a measurement: nothing here counts incidents **by victim**. Section 138
already wanted that counter for an unexplained Horde gain, which makes two
sections asking for the same instrument — the next one that needs it should
build it rather than reason around it a third time.

The corroborating fact that *is* measured: the three whole-game fixtures
regenerate **byte-identical** across this change. Those games diverged
enormously when the rung was first switched on, so their agents are certainly
making offers, and the floor alters not one roll in them. Whatever they were
offering for was never a side at or under four towns.

**Standing recommendation.** Ship the floor as it is. It buys a design
property — a purse can take from an empire but cannot finish one off — at a
cost the instruments cannot distinguish from nothing. If it is ever worth
knowing exactly, it is a two-arm ladder of `BRIBE.floor` on the shared seeds,
and the honest reason to run it would be the *per-victim* question above
rather than the throughput one.

#### The floor arm, 216 games: it changed *who*, and only one of them

The harness's own estimate: *"2 arms x 2 sets. 216 games, about 65 minutes
(39-84, depending on how many run to the turn limit)."* It finished in **62.1
min**, 17.2s a game. `sweep-results/2026-11-20T01-51-31-424Z.txt`.

**The canary is clean.** Arm 1 reproduces the 324-game run's `towns for sale`
arm over 108 rows and all 79 shared columns, zero differences — so recording
who bought and who was sold from rolls no dice, and the ten new columns are
inert additions to the same games.

**The column answered the question it was built for.** Towns bought *from*
each side, paired per map:

| side | tuned | held-out | pooled |
|---|---|---|---|
| **Hivekin** | 0.26 → **0.13** | 0.44 → **0.28** | **−0.148, t = −2.36, 2 maps up / 13 down, sign p = 0.007** |
| Horde | 0.24 → 0.26 | 0.31 → 0.35 | +0.028, p = 1.000 (*up*) |
| Kingdom | 0.28 → 0.26 | 0.07 → 0.07 | −0.009, p = 1.000 |
| Wandering Folk | 0.17 → 0.15 | 0.13 → 0.11 | −0.019, p = 1.000 |
| Unbound | 0.11 → 0.09 | 0.15 → 0.13 | −0.019, p = 0.727 |

Towns sold a game, all sides: 1.06 → 0.89 and 1.11 → 0.94. **Nearly the whole
of that fall is the Hive**, whose exposure roughly halves on both seed sets.

This is a direct measurement of the rule's own action rather than an outcome
that might have drifted — the floor literally forbids a sale from a side
holding four towns or fewer — so the usual demand for a second column moving
with it does not apply in the same way. What it is, is narrower than predicted.

**The prediction was that three small sides would be protected. One was.** And
the reason the other two were not is worth more than the result:

**An end-of-game column cannot justify a rule that fires mid-game.** The case
for four was built on towns held *at the end* — Wandering Folk 2.4-3.4,
Unbound 3.1-3.2 — which made a floor of four look like near-total protection
for both. Their sold figures barely moved, because **a town is bought while a
side still has five**, in the middle of the game, and the end-state count is
what is left after being ground down afterwards. The inference was shaky and
the data says so. The Hive is the side whose town count is low *while agents
are abroad*, which is late, and it is the one the floor reaches.

**Nothing else moved, which is the other half of the result.** Same winner on
**104 of 108 maps**; every side's McNemar p ≥ 0.5 (Kingdom 31→29, Hive 32→31).
Gold, cities and `gone` are null everywhere — the largest is the Hive's gold at
t = −1.83 with a sign test of 0.424, which is nothing. Protecting a side from
0.15 sales a game is too small a thing to move a game, and that is the honest
size of what this buys.

**The registered risk did not fire.** `bought` did not collapse toward zero:
the Kingdom still buys 0.46 and 0.69 towns a game, the total is still about
0.9. Four is not too high, and three is not needed.

**Verdict: ship the floor at four.** It does what it was added for, at a
measured cost of about 15% of the rung's activity and no effect on any outcome
column. It protects one side rather than three, and the two it does not protect
were never being bought from as often as the end-of-game table implied.

## 185. The Wandering Folk do not get ground down, and the map is not full

Jeremy: *"okay let's do the wandering folk check."* Two probes, 72 games, and
both of this arc's standing explanations are now measured and wrong.

### They are bimodal, which the win column cannot show

Section 178's city-loss probe, re-run on today's game (it predates sections
179-184), 18 games a set:

| | tuned | held-out |
|---|---|---|
| survived | 7 of 18 — final **7.7**, median 7 | 11 of 18 — final **6.9**, median 7 |
| eliminated after holding a town | 8 — peak **2.5, median 1.0** | 5 — peak **1.6, median 1.0** |
| never held a town at all | 3 | 2 |
| arrival turn, survived vs eliminated | 35 vs 40 | 25 vs 43 |

**When they survive they finish as the largest empire on the board** — 7.7
cities against the Kingdom's 7.4 and the Horde's 6.3. "The weakest faction" is
the wrong description of a side that either gets going or never gets a second
town. The Unbound are the same shape (10 and 11 survived at 6.8 and 6.0; 7 and
6 eliminated at peak median 1.0).

So **3 wins in 108 is not a strength problem**. It is a survival problem with a
bimodal distribution behind it, and the mean of a bimodal thing describes
nobody.

### The Hive kills the easy explanation

It arrives just as late — due 45 and 39 against the Wandering Folk's 38 and 32
— and is eliminated 3 times and once in eighteen while founding roughly twice
as many towns a game. **"Late means dead" is false as stated**, so the question
is what the lateness costs that the Hive does not pay.

Section 179c had already closed the other standing explanation: a bigger
arrival package makes a weak latecomer larger while it lasts without saving it,
agreed from three directions. So it is not what they arrive *with* either.

### So: is there anywhere left to stand? No — there is plenty

`canFoundCity` blocks a site for exactly three reasons — water, a terrain
nothing grows on, and being within `MIN_CITY_SPACING` of a city — and nothing
about borders or ownership. So "somewhere to put a town" is a count anybody
could have taken at any moment, and nobody ever had. `npm run room`
(`tools/roomprobe.run.test.ts`), measured at the first observation each side
exists, 18 games a set:

| side | arrives | legal sites | within reach | blocked by a neighbour |
|---|---|---|---|---|
| Horde / Kingdom | 1 | 961 | 125-159 | 20 |
| Wandering Folk | 38 / 32 | **806 / 834** | **149 / 161** | 176 / 145 |
| Unbound | 38 / 46 | 814 / 772 | 151 / 155 | 168 / 207 |
| Hivekin | 45 / 39 | 784 / 811 | 154 / 177 | 197 / 168 |

**The map does not fill up.** A side arriving on turn 38 still finds ~810 legal
sites, ~150 of them within eight tiles of its own units. Eighteen per cent of
the legal land has been taken, and the rest is simply there.

And the room does not separate the outcomes. Wandering Folk, reachable sites
at arrival: survivors 131, **eliminated 161** on the tuned set — the games they
died in had *more* room, not less. Held-out: 164 against 155, a difference of
nothing.

**Section 153's note — "they arrive onto a map the empires have been settling
since turn one and find nowhere to put a town" — is measured and false.** It
has been quoted in three sections. It was never checked.

### What does separate them is what they do with it

The same probe, towns founded within forty turns of arriving:

| side | survived | eliminated |
|---|---|---|
| Wandering Folk, tuned | **3.0** | **1.7** (median 1.0) |
| Wandering Folk, held-out | **3.1** | **0.9** (median 1.0) |
| Unbound, tuned | 4.0 | 1.6 |
| Unbound, held-out | 3.9 | 1.4 |
| Hivekin, tuned | 3.5 | 2.7 |

Both sets, every latecomer: **survivors plant three or four towns in their
first forty turns, the eliminated plant one.** And over all games the Wandering
Folk plant the fewest of anybody — 2.2 and 2.2, against the Unbound's 2.9, the
Hive's 3.3 and 3.6, and the starting empires' 3.8 to 4.7 — on the same land,
with the same room in reach.

So the chain is: **same room, fewer towns, more eliminations.** The question is
no longer *where* but *why so few*, and it is a question about the first forty
turns rather than about arrival at all.

### What this does not yet separate, and the next instrument

`founded` counts towns that appeared. It cannot tell **a settler never built**
from **a settler built and killed on the way**, and those want opposite fixes.
The later a side arrives the fewer towns it plants in the *same* forty turns,
which is as consistent with a hostile map as with a slow one.

So the next probe counts, in the window: settlers built, settlers lost and to
what, and towns founded — and it is section 186's, not this one's.

One asymmetry noticed and deliberately not blamed yet: **the Wanderer costs 25
shields where every other faction's settler costs 20.** It is the obvious
suspect for "plants the fewest", it would be a one-line arm, and it is exactly
the kind of thing this arc has already been wrong about twice by reasoning from
a plausible mechanism instead of measuring it.

## 186. In the games they die, they build nothing at all

Section 185 left one thing open on purpose: `founded` counts towns that
appeared, and three different games produce a low count — a settler never
built, a settler built and killed, a settler built and still walking. Those
want opposite fixes. `tools/settlerprobe.run.test.ts` (`npm run settlers`)
follows every settler by unit id between half-turns, 18 games a set.

### One candidate dies immediately

`still walking` is **0.0** for every latecomer on both sets, and
`founded = built − lost` exactly. A settler either plants a town or is
killed; none is ever built and left to wander. So "it builds them and never
uses them" is not a thing that happens, and the question is down to two.

### And the answer is the median, not the mean

| | arrived with | built | founded | lost |
|---|---|---|---|---|
| Kingdom | 2.0 | 4.8 / 4.8 | 6.4 / 6.1 | 0.2 / 0.6 |
| Hivekin | 2.0 | 4.2 / 4.6 | 4.8 / 5.8 | 1.3 / 0.8 |
| Unbound | 2.0 | 2.8 / 2.1 | 3.9 / 3.5 | 0.9 / 0.6 |
| **Wandering Folk** | 2.0 | **2.3 / 2.6** | 2.9 / 3.2 | **1.4 / 1.4** |

Split by what became of the side, in the forty turns after it arrives:

| | survived: built | eliminated: built | eliminated: lost |
|---|---|---|---|
| Wandering, tuned | 3.4 (median 3.0) | 1.6 (**median 0.0**) | 1.7 |
| Wandering, held-out | 3.7 (median 4.0) | 0.7 (**median 0.0**) | 1.6 |
| Unbound, tuned | 4.4 (median 3.5) | 0.9 (**median 0.0**) | 1.1 |
| Unbound, held-out | 3.2 (median 3.0) | 0.4 (**median 0.0**) | 1.0 |

**In the games a latecomer is eliminated, the median one produces no settlers
at all.** Not fewer. None. It arrives with its two founders and never builds a
third in forty turns, on both seed sets and for both factions.

That is a different claim from anything this arc has made, and it rules out
most of what has been proposed:

- **Not the settler price.** A Wanderer costing 25 against everyone's 20 buys
  one fewer settler in a run of them. It does not buy zero.
- **Not protection.** Losses in eliminated games are 1.7 and 1.6 against
  survivors' 1.0 and 1.4 — a difference, and far too small to be the story
  when the other column goes to zero.
- **Not the map, not the package, not lateness**, all three of which section
  185 and section 179c already closed.

### The Hive dies the other way, which is the control working

Its three eliminated games on the tuned set have it building **5.7** settlers
and losing **3.3** — the most of anything in the table. The side that is
eliminated despite building plenty is eliminated by losing them. So the
instrument can see both failure modes and reports different ones for different
factions, which is the best evidence available here that it is measuring what
it claims to. (n = 3, and it is an observation rather than a finding.)

### Two faults of mine, both caught by the data

**The three-game smoke said they build less than half what the Hive does.**
Over 36 games it is 4.3 against 6.2. The smoke was an artefact and the claim
was wrong; it is written here because it was reported before it was checked.

**And the first `built` column counted the arrival.** Every latecomer is given
`HIVEKIN.founders` — two settlers, the same count for every faction — and the
first cut counted those as production, so a side that built *nothing* read as
having built two. The probe now separates `arrived with` from `built`, which
is the difference between "they build fewer" and "they build none" — and the
corrected column is the entire finding above. A measurement that flatters by
two is worse than no measurement when the true value is zero.

### What section 187 asks

**What is their one town building instead?** In an eliminated game a latecomer
holds a town (three and two of those games it never holds one at all, which
needs no explaining) and spends forty turns not putting a settler in it. That
is a production-choice question, and sections 169-176 are the precedent for
answering it: the step counter that found research order acting as build
priority is the same shape of instrument.

The cheap one-line arm is still there and is still worth running *after* that
probe rather than before: `wanderer` at 20 instead of 25. On this evidence it
would change the games they already survive and do nothing for the games they
do not, which is a prediction worth being wrong about on the record.

## 187. It is not the choice. It is that there is nothing to choose with.

Section 186 left the question as *what is the one town building instead?* and
section 174's `PRODUCTION_TRACE` is the instrument for it: `chooseProduction`
is an ordered list of steps and the trace records which one answered.
`tools/buildchoiceprobe.run.test.ts` (`npm run builds`) differences those
counts between half-turns, attributes them to each side's own forty-turn
window, and classifies the game afterwards.

### The expected answer is wrong

The expectation — mine, written into 186 — was that an earlier step was
crowding expansion out, the way section 174 found a step answering first for
three factions and never for two. It is not happening.

Wandering Folk, share of that side's decisions in its window:

| | expand | garrison |
|---|---|---|
| survived, tuned | 46% | 30% |
| **eliminated, tuned** | **34%** | 24% |
| survived, held-out | 35% | 24% |
| **eliminated, held-out** | **39%** | 37% |

**The two seed sets disagree on the direction** — expansion's share falls in
one and rises in the other — and so does the garrison share. By this project's
own bar that is not a finding, and it is the right answer to have got: the
chooser is asking for settlers in the games they die, at about the rate it asks
in the games they live. The three-game smoke suggested otherwise and was read
too early, again.

### What does differ is the volume, and it is nearly circular

In its window a Wandering town takes **12.9 and 8.6** expansion decisions in
the games it is eliminated, against **36.3 and 31.2** in the games it survives.
A decision is one call of the chooser, so those are turns of a town building a
settler.

Against section 186's settler counts, the exchange rate is steady: survivors
spend 36.3 expansion-turns on 3.4 settlers and 31.2 on 3.7 — call it **eight to
eleven turns of production per settler**. The eliminated games have **8.6 to
12.9** expansion-turns, which is one settler's worth, and they produce
**zero** (median).

**They land just short of the first one.**

**The confound, stated rather than buried**: a side that dies has fewer towns
for fewer turns, so its *counts* are lower for free, and that is most of the
gap above. This is why the share table comes first and why its flatness is the
finding. What the volume figure adds is only the scale — that the gap is about
one settler wide, not five.

### Which puts the price back, in a different role

Section 186 ruled the Wanderer's **25 shields against everybody else's 20** out
like this: *"a settler costing 25 buys one fewer settler in a run of them. It
does not buy zero."* **That reasoning was wrong, and this section is where it
is withdrawn.** It assumed a side completing settlers in a run, where the
measured situation is a town that never completes the *first* one. At a
threshold, twenty per cent off the price is not one settler in five — it is the
difference between finishing before the side is overrun and not finishing.

The prediction recorded in 186 — *"it should change the games they already
survive and do nothing for the games they do not"* — is therefore withdrawn
too. The opposite is now the better guess, and both are on the record.

### What to run, and what would be cheaper than it looks

**The arm: `wanderer` at 20 instead of 25**, two arms on the shared seeds.
Every other candidate is closed — the map (185), lateness (185), the arrival
package (179c), protection and the chooser's priorities (186, 187) — so this
is no longer a guess among many, it is the last one standing with a mechanism
attached.

Read `gone` first and `wins` second. The claim being tested is not that they
become stronger; it is that **fewer of their games end before they have a
second town**, which is a column that already exists.

Two measurements that would sharpen it and are not needed to run it: shields a
turn in a one-town latecomer, and whether switching production between the
garrison step and the expansion step keeps the banked shields or spends them
twice. If switching is lossy, the alternation the shares show is itself a cost
and the price is only half the story.

## 188. A Wanderer at 20 — MEASURED, 216 games, and it does not work

Jeremy: *"run the arm."* Sections 185 to 187 closed every candidate for the
Wandering Folk but one, so this is the last one standing: `wanderer` at 20
instead of 25, where every other faction's settler is 20 already.

### The lever came before the arm, and that is the point

A unit's cost is a literal in the creature table, and the sweep's identity
guard compares **settings** — an arm that moves something the fingerprint
cannot see is refused as a duplicate, which is how section 160's `no want` and
`no dispersal` turned out to be one arm run twice and how section 180's first
smoke refused its own ladder.

So `src/sim/founding.ts` holds `SETTLERS` and `applySettlerCosts()`,
`control()` pins them, and `LEVERS` registers them — written before the arm
rather than after it failed. Nothing changes by default: every figure in it is
what the creature table already says. All five settlers are listed rather than
only the suspect, so a later arm on any of them needs no new plumbing.

Pinning in `control()` matters for the reason `BRIBE.floor` is pinned:
`UNIT_TYPES` is module state shared by every game in a run, so an arm that
moved a price without it would leak into the next arm.

### What was predicted, and the risk, written down before the arm ran

**`gone` for the Wandering Folk first and on its own merits.** The claim was
never that they get stronger — it was that fewer of their games end before
they have a second town. 30 and 33 of 54 at the shipped price is the number it
was aimed at. Then `cities`, which should rise with it, and `wins` third,
which may not move at all: a side that stops being eliminated six games in ten
has been fixed even if it still wins rarely.

**The risk**: a cheaper settler is cheaper in the games they *already*
survive, where they finish as the largest empire on the board. If `cities`
rises and `gone` does not move, this made a strong side stronger and did
nothing for the problem — and the answer then is a different lever, not a
smaller price, because the threshold reading will have been wrong.

### Measured, 216 games: the registered risk is what happened

The harness's own estimate: *"2 arms x 2 sets. 216 games, about 65 minutes
(39-84, depending on how many run to the turn limit)."* It finished in **65.1
min**, 18.1s a game. `sweep-results/2026-11-23T05-15-49-581Z.txt`.

**The canary is clean**: arm 1 reproduces section 184's `floor at four` arm
over 108 rows and all 89 columns, zero differences. `applySettlerCosts` writes
what the creature table already held, so the lever machinery is inert and the
comparison is honest.

#### 1. `gone` — the reading this arm was for — does not move

| Wandering Folk, games ending with no city | tuned | held-out |
|---|---|---|
| as shipped | 30 of 54 | 33 of 54 |
| a Wanderer at 20 | **26** | **33** |

Pooled 63 → 59 of 108, t = −1.16, sign test p = 0.388, and **the two seed sets
do not agree**: one moves four games and the other moves none. By this
project's bar that is nothing. Nobody else's `gone` moves either, in either
direction, on both sets.

**The arm fails its own pre-registered primary reading.**

#### 2. `cities` moves, and that is the risk, not the result

| Wandering Folk | tuned | held-out |
|---|---|---|
| cities | **+0.65** (t = +1.46) | **+0.56** (t = +1.76) |
| population | 24.3 → 29.0 | 17.5 → 21.3 |

Both seed sets agree, both at a similar size, and a second column moves with
them — which is the bar this project uses, so it is believable. A cheaper
settler makes the Wandering Folk **bigger**.

And section 188 wrote down before the run what that would mean:

> If `cities` rises and `gone` does not move, this made a strong side stronger
> and did nothing for the problem — and the answer then is not a smaller price
> but a different lever, because the threshold reading will have been wrong.

That is exactly what the run says. The extra towns land in the games they were
already going to survive, where they already finish as the largest empire on
the board; the games they are eliminated in are untouched.

#### 3. `wins` do nothing, as expected

5 → 7 of 108, flips 3 against 5, p = 0.727. Same winner on **70 of 108** maps —
38 maps reshuffled, which is a reminder that the whole board moves when a price
moves, and that any single game is no evidence about any of this.

### So section 187's threshold reading is withdrawn

Section 186 dismissed the price; section 187 withdrew the dismissal on a
threshold argument — *they land one settler short, so a fifth off is the
difference between finishing and not*. **The arm says no.** In the games they
die, a town producing a couple of shields a turn is not two or three turns away
from a settler, and five shields does not reach it.

That is three positions on this one lever across three sections, and the
measured one is the last. Written out rather than tidied away, because the
sequence is the point: a mechanism that sounds right, a prediction made from
it, and an arm that refuses it.

### What is left, and it is no longer a guess

Every candidate this arc raised is now closed by measurement: the map (185),
lateness (185), the arrival package (179c), protection (186), the chooser's
priorities (187), and the settler price (188). What has never been measured is
the thing all of them were standing in front of:

**How much production does a one-town latecomer actually have?** Section 187
asked for it and did not need it; now it is the only question left. Two
figures, both cheap, and `PRODUCTION_TRACE` has nothing to say about either:

- **Shields a turn** in a latecomer's first town, against the 20 to 25 a
  settler costs and the 8 to 11 turns section 187 measured per settler.
- **Whether switching between the garrison step and the expansion step keeps
  the banked shields.** The share table in 187 shows a town alternating
  between the two. If that alternation is lossy, the town is paying for the
  settler twice and the price was never the number that mattered.

**Do not ship the 20.** It is a buff to a side in the games it is already
winning, aimed at a problem it does not touch — and if the Wandering Folk are
wanted larger for their own sake, that is a different decision and should be
made as one.

## 189. They can afford it. They do not live long enough to finish it.

Jeremy: *"lets go after the prod figures now."* Section 188 left exactly one
thing unmeasured — how much production a one-town latecomer actually has — and
two mechanisms to check. `tools/shieldprobe.run.test.ts` (`npm run shields`),
18 games a set, one row per town per half-turn inside the window.

### Three candidates closed before the probe finished

**Switching is not lossy** — read out of `city.ts` rather than measured.
`city.shields` accumulates and is never cleared when the chosen item changes,
so the garrison-then-settler alternation section 187 found costs nothing by
itself. The standing choices (coin, beakers, calm) *do* empty the box every
turn, which is the only way a detour costs anything.

**The forced-calm path is human-only.** `autoCalm` in `turn.ts` is gated on
`controller === 'human'`, so an AI town is never pushed onto `calm` and never
loses its box that way.

**Upkeep never bites.** This was the promising one — a unit built in a town is
homed to it, and `city.shields += cityYield().shields − unitUpkeep()` — so a
small town paying for its own garrison out of the settler's box looked like
the whole answer. It is not happening:

| one-town latecomer | size | gross | upkeep | **net** | net ≤ 0 |
|---|---|---|---|---|---|
| Wandering Folk | 2.0 | 3.6 | **0.0** | **3.6** | **0%** |
| Hivekin | 1.0 | 3.6 | 0.0 | 3.6 | 0% |
| Unbound | 1.5 | 4.7 | 0.0 | 4.7 | 0% |

`freeSupport` is `max(2, size)` and these towns have about one unit homed
against two or more free. **A one-town Wandering Folk town nets 3.6 shields a
turn**, which is a 25-shield Wanderer in seven turns of production — and
section 187 independently measured eight to eleven turns per settler. The two
instruments agree, and **"they cannot afford a settler" is closed.**

### A column of mine that cannot work, and why

To separate *the box reaches 25 and the settler is chosen against* from *the
box never reaches 25*, I added a high-water mark of `city.shields` across the
window. **It is invalid and the result shows it**: the Hive reaches 25 in 27%
and 6% of the games it survives, while section 186 measured it building 4.2
and 4.6 settlers a game at a cost of 20.

A side cannot build four settlers without the box reaching twenty. The
explanation is in the production tick: shields are added and the completion is
checked **in the same half-turn**, so the box is refilled and spent before any
observer between half-turns can see the peak. The mark reads the trough.

Which is the same fault as section 186's `built` column counting the arrival,
and section 186's own lesson restated: a column that cannot see what it claims
to is worse than no column. It is reported here rather than deleted because
the comparison *within* a faction is measured the same wrong way on both sides
and still shows something — the eliminated games bank and finish far less —
but that is the window being cut short, which is the next paragraph.

### What the numbers do say, put together

Nothing new was needed for this; it is four measured figures multiplied out.

- A settler is **seven turns of dedicated production** (3.6 net a turn against
  25), and section 187 measured eight to eleven.
- Expansion takes **34% and 39%** of the chooser's decisions in the games they
  are eliminated (187), so those seven to eleven turns of production are
  spread across roughly **twenty to thirty turns of calendar**.
- A Wandering Folk game that ends in elimination has a lifespan from arrival
  with a **median of 30 and 36 turns** (185).

**They need about as long to finish their first settler as they survive.** It
is a race, they lose it about half the time, and that is the whole of it. No
step is starving them, no price is out of reach, no map is full.

It also explains section 188's failure exactly. Twenty shields instead of
twenty-five is six turns of production instead of seven — **three calendar
turns off a twenty-five turn race**. That is not nothing, and it is far too
little, which is precisely what 216 games said.

### What to try, and it is not a price

The lever this points at is the **share**, not the cost: a latecomer's first
town should finish a settler before it does anything else, because the thing
that kills it is the calendar.

`chooseProduction` puts the garrison step first and re-asks it every turn, so
a town that dips below its garrison target goes back to defenders — three
turns a defender at this net, repeatedly, while the settler waits. **The arm
is to let a side with one town put expansion ahead of the garrison** until it
has a second, which is an ordering change inside a function that already has
an ordering, and is a lever the fingerprint can see if it is added as one.

The risk to write down now: a one-town side with no garrison is a one-town
side that is easier to kill, and the race could get *shorter* by exactly as
much as the settler gets sooner. `gone` is the column to read, as in 188, and
the prediction this time is deliberately weak — the two effects pull opposite
ways and the sign is genuinely unknown.

## 190. The ordering arm is built, and the measurement says not to run it

Jeremy: *"build the ordering arm."* It is built — `AI_TUNING.firstTownExpandsFirst`,
pinned off in `control()`, inside the fingerprint already because `AI_TUNING`
is in `LEVERS`. It puts expansion ahead of the garrison **only while a side
holds one town and has no settler already walking**, and five tests hold both
gates.

Writing those tests found something the arm cannot get past.

### A size-one town is offered no settler at all

The first cut of the test gave a one-town side the lever and watched it build
a **dragon**. Not an ordering fault: `SETTLER.minCitySize` is **2**, and
`buildOptions` filters settlers out below it. A town of one cannot queue a
settler at any price and in any order, so there is nothing there to reorder —
and the wait is **food**, not shields, which is a kind of race no section in
this arc has looked at.

Section 189's probe had the figure sitting unexamined: one-town looks average
size 2.0 for the Wandering Folk, 1.5 for the Unbound, 1.0 for the Hive. So the
gate was measured properly before deciding whether to spend an hour on the arm.

### The gate is real, and it is not the discriminator

| one-town looks | below the gate | at it | food | needed to grow |
|---|---|---|---|---|
| Wandering Folk | **42% / 41%** | 58% / 59% | 7.8 / 8.6 | 22.0 / 22.8 |
| Unbound | 70% / 72% | 30% / 28% | 5.5 / 5.6 | 18.4 / 18.2 |

The Wandering Folk spend about **two-fifths of their one-town time unable to
build a settler at all** — roughly 25 of their first 40 turns are spent holding
exactly one town, and two-fifths of that is below the gate. That is real dead
time and it is worth knowing.

But split by what became of the side:

| below the gate | survived | eliminated |
|---|---|---|
| Wandering, tuned | 38% | 47% |
| Wandering, held-out | 42% | 40% |
| Unbound, tuned | 72% | 69% |
| Unbound, held-out | 64% | 86% |

**The two seed sets disagree, for both factions.** By this project's bar the
size gate does not separate the games they survive from the games they do not.

### So the arm should not be run, and that is the finding

The lever changes the **share** of decisions that go to expansion. Section 187
already measured that share as flat between the two outcomes, with the sets
disagreeing on direction. Section 190 now adds that in two-fifths of the
relevant time there is nothing to reorder at all. An arm whose mechanism is
"change a quantity that was already measured not to differ" is an arm with a
null written on the front of it, and 216 games is an expensive way to confirm
a reading that is already in the file.

It stays built, off, and tested, because the next section that wants it will
want it exactly as it is.

### Where this leaves five sections of looking inside the town

Everything internal is now closed by measurement: the map (185), lateness
(185), the arrival package (179c), protection (186), the chooser's priorities
(187), the settler price (188), production, upkeep and switching (189), and
now the size gate and the ordering (190).

Each of the last five found the thing it looked for to be flat between the
games they survive and the games they die. **That is itself the result.** The
discriminator is not inside the town, and the arc should stop opening it.

What has never been looked at is the neighbour. Section 178's probe already
holds the beginning of it — the Wandering Folk's cities go to the Unbound 1.2
a game, to the Kingdom 0.4, to the Horde 0.3 — and section 185 found their
*settlers* die with "nobody in sight" more often than not, which is a loose
end of the same kind. The question for 191 is **who is standing next to them,
and when**, and it is the first one in nine sections that is about somebody
else.

## 191. They are put down next to the Hive, by a rule that cannot see it

Sections 186 to 190 each opened the town and found the thing they looked for
flat between the games a latecomer survives and the games it dies. Five nulls
said the difference is outside. `tools/neighbourprobe.run.test.ts`
(`npm run neighbours`), 18 games a set, asks who it lands next to.

### The answer, and it is not close

Distance to the nearest rival town at the moment of arrival:

| Wandering Folk | survived | eliminated |
|---|---|---|
| away, tuned (mean / median) | **14.6 / 14** | **7.8 / 1** |
| away, held-out | **18.0 / 17** | **6.0 / 1** |
| rival bodies within 6 at arrival | 0.0 / 0.0 | 4.5 / 5.9 |
| closest a rival town ever got | 10.1 / 12.9 | 3.7 / 3.3 |

| Unbound | survived | eliminated |
|---|---|---|
| away, median | 15 / 12 | **1 / 1** |
| rival bodies at arrival | 1.5 / 1.3 | **9.3 / 11.0** |

**In the games they die, they are put down a median of one tile from somebody
else's town.** In the games they live, fourteen to eighteen. Both seed sets,
both factions, with a second column moving with it in each case.

### Which rule did that, and what it believed at the time

`arrivalSpot` wants ground `HIVEKIN.clearOf` — ten tiles — from everybody, and
falls back to seven and then four. It measures with `awayFromEveryone`, which
**skips `hivekin`**: a line from section 125, when this function placed the
Hive and nobody else and it meant *do not measure my distance from myself*.
Section 160 made every latecomer arrive through it and the skip came along.

So the probe records two numbers: the distance that was there, and the
distance the rule read.

| the two readings disagree | survived | eliminated |
|---|---|---|
| Wandering Folk | 0% / 9% | **55% / 57%** |
| Unbound | 20% / 36% | **63% / 86%** |

The Hive's own arrivals disagree in **0%** of games on both sets, which is
exactly the control this wants: the faction being skipped is the only one the
check is honest about.

### The fallback tiers have never once fired

| which clearance tier the placement settled for | first choice | second | third | closer |
|---|---|---|---|---|
| every faction, both sets | **100%** | 0% | 0% | 0% |

Every arrival in 72 games believes it got its first choice of ground, because
`checked` is at or past ten every time. **The three-tier fallback that exists
for crowded maps cannot fire, because the check never notices the crowd.** A
side can be placed one tile from a neighbour and the rule records it as the
best spot on the map.

### And the neighbour has a name

Share of games where the nearest town was the Hive's:

| nearest neighbour is the Hive | survived | eliminated |
|---|---|---|
| Wandering Folk | 0% / 9% | **55% / 57%** |
| Unbound | 20% / 36% | **63% / 86%** |

With the first town going early in exactly those games — lost on turn **72 and
53** when eliminated, against **145 and 128** when not.

### The chain, with every link measured

1. The clearance check skips Hive towns (read in `awayFromEveryone`).
2. So a non-Hive latecomer can be placed beside the Hive — median **one tile**
   — while the rule believes it has fifteen.
3. The fallback tiers never fire, because the check never sees the crowding.
4. Those are the games where the Hive is the nearest neighbour: **55 to 86%**
   of eliminations against 0 to 36% of survivals.
5. Those are the games the first town falls early, and the side is eliminated.

Nine sections of this arc were spent inside the town. The answer was a
leftover line in the function that decides where the town goes.

**Section 192 is the fix and the arm**, and it is worth saying what this does
*not* establish: that moving them further out helps. Being next to the Hive is
measured; being better off elsewhere is a prediction, and the Hive may simply
be the side that kills neighbours, in which case a different neighbour is a
different death. That is what 216 games are for.

## 192. The clearance check that cannot see a Hive town: measured

Section 191's chain ended at a prediction — that moving them further out
helps. `HIVEKIN.clearOfCountsHive` makes `awayFromEveryone` count every town,
off as shipped and pinned in `control()`; three tests, and the one that matters
asserts the consequence rather than the flag. 216 games, two arms, two seed
sets.

Canary first: arm 1 reproduces section 188's `as shipped` arm across all 108
rows and 89 columns, as it must, since the lever is read in one place.

### `gone`, the pre-registered column

Pooled over both seed sets, paired by seed:

| side | as shipped | counting the Hive | rescued | newly lost | p |
|---|---|---|---|---|---|
| **Wandering Folk** | 63 / 108 | **40** | 27 | 4 | **0.00002** |
| **Unbound** | 53 / 108 | **41** | 17 | 5 | **0.017** |
| Hivekin | 15 | 19 | 8 | 12 | 0.50 |
| Horde | 11 | 16 | 2 | 7 | 0.18 |
| Kingdom | 6 | 7 | 0 | 1 | 1.00 |

Both seed sets move the same way for both target sides — 30 → 24 and 33 → 16,
25 → 18 and 28 → 23. **The Wandering Folk's elimination rate falls from 58% to
37%**, the Unbound's from 49% to 38%. The second column moves with it on the
held-out set: **+1.93 cities** (sign test p = 0.0004), **+10.5 pop**
(p = 0.001), +7.2 units, +7.5 techs. The tuned set agrees in direction and
reaches nothing (+0.41 cities, +1.6 pop), which is this harness's usual split.

**`wins` did not move.** 3/2 → 2/2 for the Wandering Folk, 7/5 → 6/4 for the
Unbound, and nothing anywhere else clears the bar. The fix converts
eliminations into survival and stops there: a side no longer put down beside
the Hive lives, grows, and still does not win. That is the answer to 191's open
prediction — moving them out helps, and the help ends at staying alive.

### What the placement actually does now

`npm run neighbours` again with the lever on, same 18 games a set. The probe
hardcodes the blind reading in `checked`, which makes it a fixed yardstick
across both arms rather than a mirror of the lever.

| Wandering Folk, every arrival | as shipped | counting |
|---|---|---|
| away, mean (tuned / held-out) | 10.4 / 13.3 | **14.6 / 15.8** |
| away, **min** | **1 / 1** | **10 / 10** |
| nearest was a Hive town | 33% / 28% | 6% / 17% |
| rival bodies within 6 at arrival | 2.8 / 2.3 | 0.3 / 0.3 |

| Unbound, every arrival | as shipped | counting |
|---|---|---|
| away, mean | 10.2 / 8.6 | **14.0 / 13.2** |
| away, **min** | **1 / 1** | **10 / 10** |
| nearest was a Hive town | 39% / 56% | 0% / 11% |
| rival bodies within 6 at arrival | 4.9 / 5.1 | 0.4 / 0.4 |

**The minimum is the whole fix in one number: 1 becomes 10.** No arrival lands
inside the clearance any more. And in the games they are still eliminated, the
Hive is the nearest town in **0%** of them, against 55% and 63% before, with
`away` at the median going from one tile to eleven and thirteen. The
eliminations that remain are not placement eliminations.

The Hive's own arrivals read **13.8 and 13.7 in both arms, unchanged to the
decimal**, which is the control working: the lever adds one player's towns to
everybody else's measurement and cannot touch that player's own.

### Both registered risks

**It moves everybody: partly true, and not where it was feared.** The Hive is
untouched, and the Kingdom is flat. The **Horde** is the one that pays — 11
eliminations to 16, and −0.76 cities a game on the held-out set (p = 0.017).
That is below the bar on `gone` (p = 0.18), and the obvious mechanism does not
hold: splitting the games by whether the fix rescued a latecomer, the tuned set
puts the Horde's loss only in rescued games (−0.36 against ±0.00) but the
held-out set loses just as much where nothing was rescued (−0.70 against
−0.83). So the Horde's decline is real enough to log and **unattributed**. It
wants its own section before anybody calls it a cost of this fix.

**It runs out of map: no.** The tier table is **100% first choice** for every
side on both sets in both arms. The fallback tiers did not fire before because
the check could not see the crowd, and they do not fire now because the maps
have the room. The fix costs nothing in placement quality.

The lever is inert in 45 of 108 games, which are the games where no latecomer
lands near a Hive town at all.

### What is left

The fix is worth shipping on `gone` alone, and `wins` says the Wandering Folk's
weakness is now somewhere other than where they are put down — which is where
sections 186 to 190 looked and found five nulls. The arc has moved the question
rather than closed it: they survive now, and they still cannot win.

## 193. Both gold sinks are behind one 60-beaker advance

Section 154's item 1 — *the AI banks hundreds of gold into nothing* — has had
two sinks built for it and neither reached the sides that hoard. Section 183
named the shape and stopped one step short of the cause:

> Both gold sinks built for item 1 are gated behind *doing something to
> somebody else*, and a side that hoards is a side that is not out doing
> things. It wants a sink that does not need an agent abroad.

That is one of two readings of the same table, and the other one is cheaper.
Agents a game against the purse (§183):

| side | agents | gold |
|---|---|---|
| human | 3.21 | 716 |
| orc | 2.71 | 119 |
| hivekin | 1.38 | **490** |
| unbound | 1.29 | **356** |
| wandering | 1.17 | **376** |

**`SPY.aiWants` is 2.** The three hoarders sit *below their own want*, so this
is not a side choosing a soldier over an agent — and before designing a third
sink it is worth knowing why the two that exist are out of reach.

### What the code says before anything is measured

- **Every faction has an agent, and they cost the same.** Skulker, Factor,
  Mimic, Tagalong, Borrowed Face: 30 shields, `attack: 0`, `defense: 1`, with
  a 55-shield second tier each. There is no faction gate and no price gap.
- **The want is asked early.** `wantedHere` sits at step **2b** of
  `chooseProduction`, ahead of calm, economy and the biggest stick — behind
  only the garrison and the settler.
- **But `buildOptions` offers `unlockedUnits`**, and all five cheap agents
  arrive on one advance: **`someone-elses-business`, 60 beakers, prereq
  `mapmaking` (25)** — **85 beakers over two advances** to have an agent at
  all. Exactly one other advance unlocks one, `nobody-in-particular` for the
  five 55-shield tiers, and its chain runs *through* the cheap one: 450 beakers
  over five. So there is a single door, and `someone-elses-business` is it.
- And the hoarders are the low-research sides: **13 to 19 advances** against
  the Kingdom's 28 to 30 (§192's table).

So the suspicion is that item 1 has been a **research** problem wearing a
sink's clothes, and that a third sink would be the third thing built behind the
same door.

### Four things could produce 1.17 agents, and they want opposite fixes

1. **The advance** — not known, or known with no game left to use it.
2. **The yard** — the want is behind the garrison and the settler, so a
   one-town side may reach 2b rarely.
3. **Built and killed** — §183's figure is a count at the *end*. A side that
   built three and lost three reads the same as a side that built one, which is
   exactly the distinction that caught §186 in the settler column.
4. **The want is met** — `have` counts every agent the side holds, so a side
   keeping two at home reads as satisfied while having nobody abroad.

### The instrument

`WANT_TRACE` in `src/ai/wants.ts`, pinned off in `control()`, tags every
standing want on every pass: `off` (the rule is off for this side), `met`,
`live` (wanted and the yard offered one), **`blocked`** (wanted and the yard
had nothing). For the spy, `blocked` means the advance is not known.

`wantedHere` now tags every want rather than returning at the first — the
return is unchanged, because the first live want still wins, and all six wants
are pure reads with no RNG and no mutation. `tests/wants.test.ts` pins that:
the item returned is the first live want's, with a second live want behind it.

`tools/agentprobe.run.test.ts` (`npm run agents`), 18 games a set: the turn the
advance lands against the turn the game ends, agents built and lost by unit id,
whether an agent ever went further from home than `SPY.homeReach`, and the want
table.

**Two things to read the output against**, both written before the run. It
runs on `main`, so the latecomers play the game *before* §192 moved their
arrival off the Hive's doorstep — their lives here are the old short ones, and
of the three hoarders only the Hive is untouched by that fix. And a want row
with **0 `live`** is a thing that faction can never be offered at all (the
Burrower is a Hive caste; the exorcist needs an Unbound to face), which is a
different thing from an advance arriving late: `blocked` counts both, and only
a row with some `live` in it is about timing.

### Measured, 18 games a set

| the advance | human | orc | wandering | unbound | hivekin |
|---|---|---|---|---|---|
| knew it (tuned / held-out) | 94 / 100% | 94 / 100% | 33 / 61% | 56 / 28% | **56 / 50%** |
| turn learned (mean) | 95 / 80 | 120 / 131 | 141 / 158 | 197 / 196 | **182 / 194** |
| turns left after | 159 / 160 | 133 / 110 | 115 / 76 | 64 / 48 | **57 / 57** |
| agents built | 9.5 / 9.9 | 8.3 / 10.4 | 2.0 / 4.5 | 2.2 / 1.1 | 3.0 / 3.9 |
| **ever had one abroad** | 94 / 94% | 94 / 100% | 17 / 44% | 39 / 17% | **28 / 44%** |

The two starting empires learn the agent advance in **94 to 100%** of games,
around turn 80 to 130, and have an agent abroad in **94%**. The three hoarders
learn it in **28 to 61%**, around turn 140 to 200, and get an agent abroad in
**17 to 44%**. Section 183's "the hoarders do not go abroad" is confirmed as a
fact and explained: for the most part they *cannot*.

**The confound, and the one side that removes it.** A side that dies early
researches nothing, so "knew the advance" is 0% in the games a side ended with
no town and 86 to 100% in the games it survived — survival and research are
tangled, and for the two latecomers this probe cannot separate them (which is
also why the Wandering Folk and the Unbound swap places between the seed sets,
exactly as §183 said their fortunes do).

**The Hive is the clean case.** It survived 15 and 17 of 18 games, banked 531
and 440 gold in them, and *still* knew the agent advance in only **67% and
53%** of its surviving games — on turn 182 and 194, with 57 turns of game left
to spend a 490-gold hoard through a rung that needs an agent standing next to
somebody else's town.

### And the reason is three lines further up than the want

`chooseResearch` asks a boat first, then §164's exorcist, then
`personality.techPriority` in order, then falls back to **the cheapest
researchable advance**.

> ### Corrected in section 194, and the correction is mine
>
> This section said **`someone-elses-business` is in no personality's list at
> all — five lists, 34 to 69 advances each**. That is **false**, and section
> 194 was built on it. The advance is in **all five** lists, and has been since
> section 136 slice 8 (`e0e6ff8`), which put it there for this exact reason:
>
> | list | entries | `someone-elses-business` | `everyone-has-a-price` |
> |---|---|---|---|
> | orc | 35 | **18th** | 19th |
> | human | 30 | **14th** | 15th |
> | hivekin | 32 | **20th** | 21st |
> | wandering | 26 | **16th** | 17th |
> | unbound | 30 | **20th** | 21st |
>
> The lists are 26 to 35 entries, not 34 to 69. The quotation from section 164
> below is about the **exorcism** advances, where "in no list at all" is true,
> and this section carried it across to a different advance without checking
> that it still applied — an argument by analogy dressed as a code reading.
>
> **Everything measured above stands, and the mechanism gets sharper.** The
> cause is not absence from the lists but **position in them against how deep a
> side ever gets**: 16th to 20th, for a side that learns 13 to 21 advances in a
> whole game. The Kingdom, 14th of a list it works 29 entries into, has it by
> turn 62. The Hive, 20th of a list it gets 19 to 21 entries into, has it in
> half its games and on turn 177 when it has it at all. That fits every figure
> in both probes, and it is checkable rather than asserted.
>
> It also changes the next lever. This section ruled reordering out on section
> 164's reasoning — but that reasoning is about *adding* an advance to lists
> where it is missing, and this one is already there. Moving it up four places
> in three lists is a far smaller change than section 164 refused, and section
> 193 excluded the cheap fix for a reason that does not hold. See section 194.

**`someone-elses-business` sits late in every personality's list** — 16th to
20th of 26 to 35 — and a side that learns 13 to 21 advances in a whole game
reaches position 20 at the end of the game or never. That is why the Kingdom
has it by turn 62 (it researches fast and works 29 entries down) and why a side
that learns 13 to 21 advances does not.

**This is section 164's finding in a different column**, and that comment
already says what it costs to fix the wrong way — bearing in mind that it is
talking about an advance in *no* list, which this one is not:

> The advance that unlocks an exorcist sits 23rd of 30 in the Kingdom's list,
> 28th of 32 in the Hive's, and is **in no list at all** for the Horde [...]
> Reordering four priority lists would have bought that at the cost of changing
> what those factions research in **every** game.

### What this closes, and the next lever

**Section 154's item 1 is not a missing sink.** Two sinks exist, both work for
the side that can reach them, and the sides that hoard reach the door at the
end of the game or not at all. A third sink built now would be the third thing
behind the same door — which is what §183's recommendation ("a sink that does
not need an agent abroad") would have had us build. (Section 194 found a
*second* door behind the first one: both sinks also want the `turning` flag,
from `everyone-has-a-price`, one place further down the same lists.)

The four candidates this section opened with are answered: the yard is not the
problem (the want sits at 2b and `off` is 0 everywhere), built-and-killed is
not the problem (losses are 0.2 to 3.4 against the empires' 5.9 to 7.7), and
the want being met is not the problem — the Hive's spy want reads `met` in only
**20% and 11%** of the decisions that reach it, against the Kingdom's 70% and
77%. It is the advance — and, section 194 adds, the advance *after* it.

**The next lever is §164's shape, not a reordering**: a situational branch in
`chooseResearch` — *a side with a hoard and no agent researches the agent
advance* — which fires on the condition and returns to the list the moment it
does not. Two numbers to pre-register before the arm: `gold` for the three
hoarders (the sink has to actually drain), and `wins`, because turning a dead
hoard into bought towns and turned soldiers is a buff to whoever was sitting on
the gold, and the Hive is already the winningest side in the game.

**And one instrument limit, found after building it.** `blocked` share is 94 to
99% for *every* side including the Kingdom, because it counts every decision
made before the advance lands and there are thousands of those. The usable form
is the **`met` against `blocked`** ratio above, not the share. The column is
left in, with this note, rather than quietly rescaled.

**Also worth not re-deriving:** the Wandering Folk's *surviving* games end on
**1045 gold** (tuned), the largest pile anywhere in this probe, while winning 3
games in 108. Section 192 ended with "they survive now and still cannot win";
this is one thing they do instead. It is also pre-§192, so the number will
move.

## 194. A hoard, and no way to spend it

Section 193 ended with a diagnosis and a named next lever. This is that lever,
built, measured on 216 games and **not shipped** -- and the diagnosis it was
built on turned out to be wrong, which is corrected in §193 above and explained
below. The rule, the reading and the three risks were written down before the
arm finished; the results follow them.

### The rule

`SPY.aiResearches`, **off as shipped**, pinned in `control()`, inside the
fingerprint already because `SPY` is in `LEVERS`. A third situational branch in
`chooseResearch`, asked after section 164's exorcist:

> A side holding `SPY.aiHoard` gold and **no agent at all** studies the next
> step towards one, and goes back to its priority list the moment it has it.

Three conditions, each doing work:

- **the rule is on**, and espionage is on at all;
- **it is sitting on a hoard** — `SPY.aiHoard` is **200**, which is above the
  Horde's whole game (101 to 123) and below every hoarder's finish (250 to
  600). At 0 this would be "every side, always", which is the research
  reordering section 164 argued against; a lever rather than a constant so the
  arm can ask whether the floor matters, as §184's price ladder did;
- **it has no agent**, counted as *units* rather than as the advance, so a side
  that knows the advance and has lost its agents is not re-researching
  something it already has.

Asked after the exorcist on purpose: that branch is about being able to fight
something on the map, and a side that cannot answer the Unbound has a more
pressing problem than a full purse.

### The flaw a test found, which is the part worth keeping

`missingAgentTech` first returned the advance that unlocks the agent, exactly
like `missingExorcismTech`. That is wrong here, and the test that caught it was
asking whether a fresh side's research changed at all — it did not.

The reason: `mapmaking` → `someone-elses-business` is **two** steps. A helper
that names only the unlock names something that is not in
`researchableTechs` yet, so the branch looks for it, does not find it, and
falls through to the lists. The rule would have fired only on the *last* step,
for a side that had already got most of the way there by accident — which is
precisely the side that does not need it.

It walks the chain now and returns the first advance whose own prereqs are all
known: the step a side can actually start today. `missingExorcismTech` has the
same shape and may have the same hole; that is not this section's to fix, but
it is written down here.

The test board matters for the same reason. A side at turn one studies
`mapmaking` anyway, so a test run from the start measures nothing; the
discriminating board is a side that **already has `mapmaking`** and must choose
between the agent advance and its own list. With the rule on it studies
`someone-elses-business`; with the rule off it studies something else, because
the advance sits twenty entries down the list and the walk has not reached it.

### The arms, and the reading

| arm | `chooseResearch` |
|---|---|
| as shipped | the five priority lists, then cheapest-first |
| a hoard buys an agent | that, plus the situational branch |

Arm 1 is the canary, against a different run than usual: it must reproduce
**section 192's `counting the Hive` arm**, because that is the game `main`
plays now.

**Pre-registered, in order.** `gold` for the three hoarders first — this is a
sink-reach rule, and what it has to do is drain purses that ended on 448 to 468.
If `gold` does not fall for them, the rule did not reach, whatever else moved.
Then **`bought` and `sold`**, §184's columns, because buying a town is the
mechanism this is meant to open and the hoarders bought 0.07 to 0.19 a game.
Then `wins`, which is a risk and not a hope.

### Three risks, written down first

**It arms the winningest side.** The Hive wins 11 and 22 of 54 and every win is
its own ending (§161). It is also the clearest hoarder. If `wins` moves for the
Hive and `gold` does not fall, this bought a stronger leader and no sink — the
shape that retired rush-buying in §154, applying here in full.

**An advance costs something.** 85 beakers spent on agents is 85 not spent on
the tree, for a side that knows 13 to 21 advances in a whole game. `techs` is
the honest cost column, and a side ending with fewer advances and the same gold
has been made worse by this.

**The Wandering Folk will move for other reasons.** §192 merged five sections
of their arc days ago and their surviving games end on 1045 gold; theirs is the
noisiest column in the table. The **Hive** is the side to read first, because it
is the one §193 could measure without the survival confound.

Smoke run of 12 games: the arms differ, the identity guard refused nothing,
17.9s a game against `SECONDS_PER_GAME` 18.

### Measured: 216 games, and the rule does not ship

Arm 1 reproduced §192's `counting the Hive` arm on all 108 rows and 89 shared
columns, so the branch is inert when off and everything below is the lever. The
run took 66.5 min, 18.5s a game against `SECONDS_PER_GAME` 18. The arms differ
in **every** game of both sets.

**`gold`, read first as registered, and the rule did not reach the sink.**

| side | A | B | pooled delta | p(t) | sign |
|---|---|---|---|---|---|
| hivekin | 446 / 470 | 453 / 534 | **+35.9** | 0.180 | 58/48 |
| unbound | 395 / 260 | 363 / 320 | **+13.9** | 0.669 | 57/45 |
| wandering | 335 / 289 | 325 / 262 | **−18.4** | 0.625 | 48/50 |
| human | 722 / 669 | 608 / 562 | −110.6 | 0.163 | 47/61 |

Two of the three hoarders ended **richer**, none of it significant. The Hive —
the side §193 could measure without a survival confound — gained 36 gold.

**`bought` and `sold`, second: nothing.** Hive bought 0.19/0.07 → 0.11/0.06,
Unbound 0.02/0.00 → 0.11/0.00, Wandering 0.13/0.09 → 0.06/0.06, every p from
0.13 to 1.0. The only column that moved is the **Horde's `sold`, −0.15 pooled
(p=0.024**, both sets agreeing at −0.15), which is fewer Horde towns bought
*off* them by a slightly poorer Kingdom — a consequence, not the mechanism.

**`wins`, third: unmoved, and the first registered risk did not land.** Hive
33 → 35 of 108 (p=0.80), Kingdom 29 → 30, Unbound 10 → 12, Horde 7 → 5,
Wandering 4 → 1. The Hive was not armed.

**The second registered risk did land.** The Horde's `techs` fell **−0.94
pooled** (−0.91 tuned, −0.96 held-out, p=0.065): 85 beakers spent on agents are
85 not spent on the tree, exactly as written down before the run.

### Why the purse did not move, which took an instrument

The sweep says the rule changed every game and drained nothing, so the probe
was re-run on current `main` with the lever on and off, both seed sets — and
`SPY.aiResearches` does precisely what it was built to do:

| side (held-out) | knew the advance | turn learned | ever abroad | built | gold |
|---|---|---|---|---|---|
| hivekin | 50% → **94%** | 183 → **102** | 44% → **89%** | 4.6 → 10.9 | 464 → **498** |
| unbound | 22% → **56%** | 186 → 139 | 11% → **39%** | 1.1 → 3.4 | 271 → 274 |
| wandering | 67% → 72% | 156 → 114 | 56% → 67% | 5.6 → 7.2 | 232 → 223 |
| orc | 94% → 94% | 131 → **63** | 94% → 94% | 12.3 → 10.9 | 102 → 162 |

The Hive goes from half its games knowing the advance to nineteen in twenty,
from 44% to 89% with an agent abroad, builds more than twice as many — and ends
richer. **The agent is not what the gold is waiting for.**

**It is the advance after it.** Both sinks test `hasFlag(player, 'turning')` —
`canBuyTown` in bribery.ts, `canTurn` in turning.ts — and that flag comes from
`everyone-has-a-price`, 110 beakers, prereq `someone-elses-business`, sitting
**one place further down the same lists** (19th, 15th, 21st, 17th, 21st). A new
column in the probe follows it:

| side | agent advance (off → on) | **`turning`** (off → on) |
|---|---|---|
| hivekin, held-out | 50% @183 → **94% @102** | 44% @184 → 50% @**186** |
| hivekin, tuned | 50% @177 → 72% @110 | 50% @186 → 44% @**192** |
| unbound, tuned | 56% @191 → 78% @**101** | 50% @202 → 50% @**215** |
| unbound, held-out | 22% @186 → 56% @139 | 22% @193 → 33% @**226** |
| orc, tuned | 94% @119 → 94% @**66** | 94% @128 → 89% @**138** |

**The licence does not follow the key when the key is taken out of order.** The
branch front-runs one advance; the list-walk then resumes at its *first*
researchable entry, and position 21 still waits until the walk reaches 21. The
Hive gets its agent 81 turns earlier and its authority to spend two turns
*later*. Every side's `turning` turn moves **later** with the rule on, both seed
sets agreeing, because the 85 beakers came out of the walk.

One honest note on how this was found: read off the dependency graph, `turning`
looks like a second door, and the **baseline** table says it is not one — it
arrives within about seven turns of the agent advance for every side, because
positions 20 and 21 come back-to-back in walk order. It only separates when one
of them is front-run. The claim was wrong as a graph reading and right as a
measurement, and it is the arm that settled it.

### The decision, and the next lever

**Not shipped.** `SPY.aiResearches` stays `false`: it was registered as a
sink-reach rule, the sink did not drain, and the cost column moved. The lever,
the helpers, the five tests and this arm stay in the tree, because the next
lever is a variant of this one and will want all of it.

**One result worth keeping that nobody asked for.** The Unbound get bigger:
`pop` **+4.94 pooled (p=0.006)**, both sets agreeing (+6.39 and +3.50), sign
test 0.029; `cities` **+0.60 (p=0.032)**, both sets agreeing; eliminations 41 →
35 of 108. Two columns, both seed sets — that clears the bar. `units` is +15.8
tuned against +2.7 held-out, so that one is a tuned-set story and is not
claimed. The plausible mechanism is the cost column read from the other side —
everybody else reaching their exorcist advance later — and **nothing here times
the exorcist advance**, so it is a hypothesis with a matching column, not a
finding.

**The next lever is the one §193 ruled out on a false premise: move the pair.**
§193 refused a reordering on §164's reasoning, which is about an advance missing
from the lists; these two are already in all five, 16th-to-20th and
19th-to-21st. Moving both up a handful of places in the three hoarders' lists is
a far smaller change than §164 declined, and it is the only form that delivers
the key and the licence together — which is what this section measured the
absence of. The arm wants one more instrument first: `SPY_TRACE` already counts
`townOffers`, `townsBought` and `townOffersRefused`, and putting those in the
probe separates *never tried* from *tried and refused* before another rule gets
built on a guess.

## 195. The pair, moved up the lists together

Section 194's lever delivered the key and not the licence. This is the form
that cannot do that, built and running; nothing below the risks is measured
yet, and everything above them was written before the arm finished.

### The rule

`SPY.aiListAt`, **`null` as shipped** and pinned in `control()`, inside the
fingerprint already because `SPY` is in `LEVERS`. `researchOrder(priority)`
lifts the two espionage advances out of a side's `techPriority` and splices
them back in at that position, keeping their own order; at `null` it returns
the list it was given, by identity.

> `someone-elses-business` unlocks the agent. `everyone-has-a-price` grants the
> `turning` flag that both sinks test. They move **together**, or the thing
> §194 measured happens again.

**Uniform, with no faction special case, and that is the design.** §164 refused
a reordering because the advance it wanted was in no list, so reaching it meant
adding one to five lists and changing what every side studies in every game.
These two are already in all five, and one position applied to all five
concentrates itself where the problem is without naming anybody: the Kingdom
walks 29 entries deep and has the pair by turn 62 either way; the Hive walks 19
to 21 and does not.

### What the tests found, which is a constraint on the arm

Two of them failed first, both for the same reason, and it is the reason the
arm's values are 10 and 5 rather than 0 and 5:

**The walk takes the first *researchable* entry.** `someone-elses-business`
needs `mapmaking`. Put the pair at position 0 and it is two entries every side
steps straight over, so the lever reads as *no change* for a reason that has
nothing to do with the idea being tested. `mapmaking` is 1st to 5th in all five
lists, which makes 5 the lowest position that means anything — and that
ordering is now asserted, so a later list edit that moves `mapmaking` down
cannot quietly make a measured position meaningless.

The same shape caught §194's `missingAgentTech` (an advance named but not yet
researchable) and §190's standing gate. It is worth naming once: **a priority
list is walked, not read, so a position is only as early as its prerequisites.**

### The arms

| arm | `SPY.aiListAt` | the pair sits |
|---|---|---|
| as shipped | `null` | 14th to 20th, as written |
| the pair at ten | 10 | 11th and 12th in every list |
| the pair at five | 5 | 6th and 7th in every list |

A ladder rather than one point, because §184's price ladder measured dead and
that was worth knowing. Arm 1 is the canary and must reproduce **§194's arm
1**, which was itself §192's `counting the Hive` arm.

### What to read, pre-registered

**`gold` for the three hoarders first**, as in §194 and for the same reason:
this is a sink-reach rule and what it has to do is drain purses that end on 446
to 470. §194 took the Hive from 50% of games holding the agent advance to 94%
and its purse went *up* 36 gold. **If that happens again with the licence moved
too, the keys were never the lock**, and §154's item 1 needs a different
section entirely rather than a fourth attempt at the same door.

**`bought` and `sold` second**, §184's columns, where the hoarders sit at 0.06
to 0.19 a game.

**`techs` third, and as a cost rather than a curiosity.** §194 cost the Horde
0.94 advances for front-running one chain on a condition. This defers 9 to 15
list positions for **every** side in **every** game, which is the largest
research change made here.

**`wins` fourth.**

### Three risks, written down first

**It arms the winningest side.** The Hive wins 33 of 108 and is the clearest
hoarder. §194's version did not move `wins` at all (33 → 35, p=0.80) — but
§194 never delivered the licence, so that reading does not transfer.

**It is aimed at nobody, so it hits the Kingdom too.** The Kingdom's pair moves
14/15 → 6/7 and it already had agents by turn 62; what it gains is nine
deferred advances for a side that knows 29 of them. If `wins` moves, it is as
likely to be the Kingdom losing as the Hive gaining, and `techs` is where that
shows.

**Earlier agents are not only a purse.** Sabotage, incitement and reading all
arrive on the same advance, and §161's endings can be wrecked. A win column
that moves here may have nothing to do with gold — `fights` and the
victory-kind spread are the places to look before claiming it did.

### The instrument added first

`npm run agents` now also reports, from `SPY_TRACE`, what the two sinks were
actually **asked** for: town offers made, taken and refused, and the same for
turning a soldier, with the gold each spent. §194 could say that purses did not
fall and could not say whether an agent with the means ever tried, and **an
offer refused is a priced risk while an offer never made is a gate further
up**. That distinction is what the next section would otherwise guess at.

Smoke run of 18 games: the three arms differ, the identity guard refused
nothing, 17.8s a game against `SECONDS_PER_GAME` 18.
