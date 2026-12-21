# why the hoarding sides field one agent, tuned (18 games)

*18 games, tuned seeds — measured 2026-12-16 16:32 UTC at `25c7400` + uncommitted changes on `probe/travel-and-memory`.*

*True as of that commit and no later. Before quoting these figures, run `git log 25c7400..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 220.1 | 28.3 | 184.0 |
| human | **100%** | 41.1 / 38.5 | 217.3 | 28.8 | 683.2 |
| unbound | **89%** | 87.4 / 82.5 | 169.4 | 18.9 | 494.3 |
| wandering | **72%** | 106.8 / 99 | 150.5 | 19.4 | 321.8 |
| hivekin | **94%** | 94.4 / 93 | 163.5 | 20.1 | 400.8 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 17.8 | 15.3 | 3.9 | 2.6 | **100%** | 49.8 |
| human | 18.7 | 15.7 | 5.1 | 3.1 | **100%** | 75.3 |
| unbound | 9.9 | 8.2 | 2.9 | 1.7 | **61%** | 105.2 |
| wandering | 12.1 | 10.2 | 2.9 | 1.9 | **56%** | 117.8 |
| hivekin | 11.3 | 9.9 | 2.7 | 1.4 | **78%** | 118.8 |

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 11.4 | 5.3 | 2.2 |
| human | 10.4 | 4.1 | 2.6 |
| unbound | 3.5 | 2.5 | 1.4 |
| wandering | 2.8 | 2.1 | 1.4 |
| hivekin | 2.7 | 1.7 | 1.6 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.4 / 59 | 201.9 |
| human | 100% | **100%** | 52.7 / 49 | 205.6 |
| unbound | 89% | **61%** | 139.8 / 132 | 125.5 |
| wandering | 72% | **72%** | 138.1 / 135 | 119.2 |
| hivekin | 94% | **67%** | 150.8 / 134 | 114.1 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 26 | 14 | 12 | 6332 | 1.4 attempts |
| a soldier (136) | 660 | 355 | 305 | 39064 | 36.7 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 15 | 0.8 | 0% |
| **bought a town** | 26 | 1.4 | 0% |
| **turned a soldier** | 660 | 36.7 | 6% |
| incited a town | 131 | 7.3 | 1% |
| asked around | 128 | 7.1 | 1% |
| read a town | 732 | 40.7 | 7% |
| could not get there | 4274 | 237.4 | 38% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 5270 | 292.8 | 47% |
| **all of them** | **11236** | **624.2** | |

Of the walking turns, **840** (46.7 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 201 | 5% |
| a free tile, but `routeTo` found no way | 4073 | 95% |
| **`turnStuck`, which must be their sum** | **4274** | sums |
| — of those, the town was on another landmass | 4020 | 94% |
| — of those, it was on ours and the path was blocked | 53 | 1% |

Of those stuck turns, **4058** (95%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 7307 times. The towns it could not reach averaged **15.1 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **17425** | 100% |
| orc | spy | 0 | 14779 | 1481 | **1165** | 44% |
| orc | unseen-agent | 0 | 8001 | 480 | **8944** | 95% |
| orc | exorcist | 6038 | 1012 | 36 | **10339** | 100% |
| orc | reform-doorway | 17425 | 0 | 0 | **0** | 0% |
| orc | reform-site | 17425 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **20346** | 100% |
| human | spy | 0 | 17732 | 1348 | **1266** | 48% |
| human | unseen-agent | 0 | 12158 | 1201 | **6987** | 85% |
| human | exorcist | 5259 | 5183 | 597 | **9307** | 94% |
| human | reform-doorway | 20346 | 0 | 0 | **0** | 0% |
| human | reform-site | 20346 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **11284** | 100% |
| unbound | spy | 0 | 9351 | 462 | **1471** | 76% |
| unbound | unseen-agent | 0 | 3934 | 152 | **7198** | 98% |
| unbound | exorcist | 11284 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 6627 | 1105 | **3552** | 76% |
| unbound | reform-site | 0 | 7738 | 2877 | **669** | 19% |
| wandering | burrower | 0 | 0 | 0 | **11056** | 100% |
| wandering | spy | 0 | 8249 | 1024 | **1783** | 64% |
| wandering | unseen-agent | 0 | 5820 | 226 | **5010** | 96% |
| wandering | exorcist | 3149 | 6227 | 1210 | **470** | 28% |
| wandering | reform-doorway | 11056 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 11056 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4105 | 1085 | **2528** | 70% |
| hivekin | spy | 0 | 3990 | 2023 | **1705** | 46% |
| hivekin | unseen-agent | 0 | 3978 | 233 | **3507** | 94% |
| hivekin | exorcist | 2562 | 1156 | 134 | **3866** | 97% |
| hivekin | reform-doorway | 7718 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7718 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 14 | 100% | 16.9 | 192.8 |
| orc | gone | 4 | 100% | 21.0 | 153.3 |
| human | survived | 17 | 100% | 19.6 | 714.3 |
| human | gone | 1 | 100% | 4.0 | 155.0 |
| unbound | survived | 11 | 100% | 15.0 | 668.3 |
| unbound | gone | 7 | 71% | 1.9 | 221.0 |
| wandering | survived | 12 | 100% | 16.3 | 442.7 |
| wandering | gone | 6 | 17% | 3.7 | 80.2 |
| hivekin | survived | 15 | 93% | 12.7 | 443.8 |
| hivekin | gone | 3 | 100% | 4.0 | 186.0 |

