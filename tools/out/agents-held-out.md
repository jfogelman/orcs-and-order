# why the hoarding sides field one agent, held-out (18 games)

*18 games, held-out seeds — measured 2026-12-22 01:16 UTC at `afdeafa` + uncommitted changes on `probe/double-episodes`.*

*True as of that commit and no later. Before quoting these figures, run `git log afdeafa..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.3 / 36.5 | 215.4 | 28.2 | 89.1 |
| human | **100%** | 36.4 / 34 | 218.2 | 29.2 | 454.7 |
| wandering | **89%** | 110.1 / 105.5 | 138.8 | 21.9 | 167.8 |
| unbound | **78%** | 98.9 / 99 | 153.9 | 15.1 | 156.9 |
| hivekin | **94%** | 92.2 / 89 | 161.7 | 21.7 | 346.9 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 23.1 | 20.4 | 5.3 | 2.6 | **100%** | 51.4 |
| human | 17.3 | 14.1 | 5.2 | 3.2 | **94%** | 81.5 |
| wandering | 13.9 | 11.8 | 3.8 | 2.1 | **78%** | 117.2 |
| unbound | 11.1 | 9.3 | 2.6 | 1.8 | **67%** | 117.3 |
| hivekin | 14.3 | 12.9 | 3.1 | 1.4 | **89%** | 105.8 |

## was the offer ever on the table

Section 211, and **availability rather than uptake**. The double is player-only, and a probe has no player, so nothing here says how often it is taken. It says how often the board put an uncovered enemy agent next to one of a side's own, asked once a side a **half-turn** and without the movement gate -- a probe looks at one fixed moment and a unit that has already moved would read as no opportunity. The denominator is side-half-turns where that side **had an agent and the advance**, because a side that could never ask did not decline.

Side-half-turns the offer was on the table: **1122** of 54645 (**2.1%**).

A player searching deliberately beats an AI searching incidentally, so read this as a **floor** under a player's chances and never as a player's rate.

Distinct pairings that stood at least once: **221** over 18 games (**12.3** a game). Side-games with at least one offer: **54** of 90 (**60%**). Longest a single pairing stood: **44** half-turns.

**This is the reading the half-turn rate could not give.** A pairing keyed `buyer|spy|target` counts once however long the two stand there, so `longest` is what says which way to read the rate above: near 1 and those were separate chances, large and it was one standoff counted over and over. **Side-games is the number that matters to a player** -- not how often the offer stood, but whether it ever stood at all in a game, which is the only form of the question a player meets.

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 8.1 | 5.6 | 1.5 |
| human | 4.9 | 4.3 | 1.2 |
| wandering | 3.2 | 2.7 | 1.2 |
| unbound | 4.2 | 3.1 | 1.3 |
| hivekin | 1.9 | 1.7 | 1.1 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.4 / 54 | 199.2 |
| human | 100% | **100%** | 45.0 / 42 | 209.7 |
| wandering | 89% | **78%** | 135.4 / 125.5 | 122.1 |
| unbound | 78% | **44%** | 156.4 / 136.5 | 109.1 |
| hivekin | 94% | **67%** | 141.9 / 140.5 | 106.8 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 28 | 11 | 17 | 6286 | 1.6 attempts |
| a soldier (136) | 752 | 419 | 333 | 45480 | 41.8 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 5 | 0.3 | 0% |
| **bought a town** | 28 | 1.6 | 0% |
| **turned a soldier** | 752 | 41.8 | 9% |
| incited a town | 147 | 8.2 | 2% |
| asked around | 137 | 7.6 | 2% |
| read a town | 538 | 29.9 | 6% |
| could not get there | 1406 | 78.1 | 17% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 5487 | 304.8 | 65% |
| **all of them** | **8500** | **472.2** | |

Of the walking turns, **30** (1.7 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 310 | 22% |
| a free tile, but `routeTo` found no way | 1096 | 78% |
| **`turnStuck`, which must be their sum** | **1406** | sums |
| — of those, the town was on another landmass | 1058 | 75% |
| — of those, it was on ours and the path was blocked | 38 | 3% |

Of those stuck turns, **1332** (95%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 4363 times. The towns it could not reach averaged **13.0 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## and the ones that went to sea

Section 209, `SPY.crosses`. The same `turnNoTarget` denominator: these are idle turns the agent spent getting itself across water instead, asked before the home watch because 208 priced the home watch at nothing.

| | turns | share of idle |
|---|---|---|
| something across the water was worth it | 0 | -- |
| — walked to a hull, or stood by for one | 0 | -- |
| — asked, but no hull is built yet | 0 | -- |
| — stood down for a settler or another agent | 0 | -- |


**City-turns answered with a carrier: 282, of which 233 with somebody waiting on a shore.** Turns, **not hulls**: `chooseProduction` re-runs every turn for every city, so one raft under construction is counted once a turn until it finishes. A proxy for production attention and nothing more. Read it arm against arm -- settlers and a blind coastline ask for carriers too, and an agent cannot be told from a settler in it.

**Put ashore on another landmass: 0.** That is the number this section lives or dies by, and the one 199 did not ask for -- it read a destination without reading whether anybody arrived. A large `asked` with a small `landed` is an agent that spends its life on a beach, which is worse than the standing still it replaced; the three rows above say which of the three ways that happened.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16587** | 100% |
| orc | spy | 0 | 14210 | 1373 | **1004** | 42% |
| orc | unseen-agent | 0 | 7169 | 722 | **8696** | 92% |
| orc | exorcist | 5400 | 578 | 50 | **10559** | 100% |
| orc | reform-doorway | 16587 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16587 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **20556** | 100% |
| human | spy | 0 | 18715 | 832 | **1009** | 55% |
| human | unseen-agent | 0 | 13291 | 1487 | **5778** | 80% |
| human | exorcist | 6556 | 5916 | 629 | **7455** | 92% |
| human | reform-doorway | 20556 | 0 | 0 | **0** | 0% |
| human | reform-site | 20556 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **11699** | 100% |
| wandering | spy | 0 | 8464 | 952 | **2283** | 71% |
| wandering | unseen-agent | 0 | 6059 | 552 | **5088** | 90% |
| wandering | exorcist | 3147 | 6654 | 1122 | **776** | 41% |
| wandering | reform-doorway | 11699 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 11699 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10521** | 100% |
| unbound | spy | 0 | 8073 | 497 | **1951** | 80% |
| unbound | unseen-agent | 0 | 3574 | 109 | **6838** | 98% |
| unbound | exorcist | 10521 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4368 | 1075 | **5078** | 83% |
| unbound | reform-site | 0 | 7941 | 1898 | **682** | 26% |
| hivekin | burrower | 0 | 4532 | 938 | **3115** | 77% |
| hivekin | spy | 0 | 4313 | 2090 | **2182** | 51% |
| hivekin | unseen-agent | 0 | 4569 | 154 | **3862** | 96% |
| hivekin | exorcist | 2938 | 1053 | 75 | **4519** | 98% |
| hivekin | reform-doorway | 8585 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8585 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 100% | 23.4 | 82.9 |
| orc | gone | 2 | 100% | 20.0 | 138.0 |
| human | survived | 17 | 100% | 18.2 | 464.8 |
| human | gone | 1 | 100% | 2.0 | 283.0 |
| wandering | survived | 14 | 100% | 16.6 | 197.7 |
| wandering | gone | 4 | 50% | 4.5 | 63.3 |
| unbound | survived | 10 | 100% | 16.9 | 191.3 |
| unbound | gone | 8 | 50% | 3.9 | 113.9 |
| hivekin | survived | 13 | 100% | 18.3 | 364.4 |
| hivekin | gone | 5 | 80% | 4.0 | 301.6 |

