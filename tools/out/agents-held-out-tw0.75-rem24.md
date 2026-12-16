# why the hoarding sides field one agent, held-out (18 games)

*18 games, held-out seeds — measured 2026-12-16 16:43 UTC at `25c7400` + uncommitted changes on `probe/travel-and-memory`.*

*True as of that commit and no later. Before quoting these figures, run `git log 25c7400..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.3 / 36.5 | 217.3 | 28.3 | 167.2 |
| human | **100%** | 36.4 / 34 | 220.1 | 30.2 | 441.5 |
| wandering | **83%** | 104.2 / 103 | 149.8 | 20.9 | 182.2 |
| unbound | **78%** | 98.1 / 99 | 151.9 | 15.6 | 192.7 |
| hivekin | **94%** | 92.8 / 89 | 162.5 | 19.3 | 363.6 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 19.6 | 17.8 | 4.5 | 1.8 | **100%** | 51.4 |
| human | 15.3 | 11.7 | 4.9 | 3.6 | **94%** | 78.3 |
| wandering | 12.3 | 10.7 | 3.3 | 1.6 | **78%** | 113.6 |
| unbound | 11.3 | 9.2 | 2.8 | 2.1 | **67%** | 116.5 |
| hivekin | 13.2 | 12.2 | 2.5 | 1.0 | **89%** | 106.1 |

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 7.7 | 6.4 | 1.2 |
| human | 5.2 | 4.8 | 1.1 |
| wandering | 3.6 | 3.1 | 1.2 |
| unbound | 3.4 | 3.0 | 1.1 |
| hivekin | 2.3 | 1.9 | 1.2 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.4 / 54 | 201.1 |
| human | 100% | **100%** | 45.0 / 42 | 211.6 |
| wandering | 83% | **83%** | 132.9 / 128 | 121.1 |
| unbound | 78% | **56%** | 165.2 / 165.5 | 81.6 |
| hivekin | 94% | **56%** | 133.2 / 129 | 122.3 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 27 | 12 | 15 | 5888 | 1.5 attempts |
| a soldier (136) | 683 | 391 | 292 | 39519 | 37.9 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 14 | 0.8 | 0% |
| **bought a town** | 27 | 1.5 | 0% |
| **turned a soldier** | 683 | 37.9 | 8% |
| incited a town | 123 | 6.8 | 1% |
| asked around | 124 | 6.9 | 1% |
| read a town | 521 | 28.9 | 6% |
| could not get there | 1867 | 103.7 | 21% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 5477 | 304.3 | 62% |
| **all of them** | **8836** | **490.9** | |

Of the walking turns, **0** (0.0 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 542 | 29% |
| a free tile, but `routeTo` found no way | 1325 | 71% |
| **`turnStuck`, which must be their sum** | **1867** | sums |
| — of those, the town was on another landmass | 1292 | 69% |
| — of those, it was on ours and the path was blocked | 33 | 2% |

Of those stuck turns, **1792** (96%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 5041 times. The towns it could not reach averaged **16.2 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **15343** | 100% |
| orc | spy | 0 | 12970 | 1369 | **1004** | 42% |
| orc | unseen-agent | 0 | 7236 | 476 | **7631** | 94% |
| orc | exorcist | 5961 | 236 | 59 | **9087** | 99% |
| orc | reform-doorway | 15343 | 0 | 0 | **0** | 0% |
| orc | reform-site | 15343 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **20048** | 100% |
| human | spy | 0 | 18333 | 706 | **1009** | 59% |
| human | unseen-agent | 0 | 13126 | 1249 | **5673** | 82% |
| human | exorcist | 6478 | 5339 | 496 | **7735** | 94% |
| human | reform-doorway | 20048 | 0 | 0 | **0** | 0% |
| human | reform-site | 20048 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **11379** | 100% |
| wandering | spy | 0 | 8145 | 995 | **2239** | 69% |
| wandering | unseen-agent | 0 | 5771 | 380 | **5228** | 93% |
| wandering | exorcist | 3656 | 5925 | 989 | **809** | 45% |
| wandering | reform-doorway | 11379 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 11379 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10554** | 100% |
| unbound | spy | 0 | 8079 | 515 | **1960** | 79% |
| unbound | unseen-agent | 0 | 3148 | 45 | **7361** | 99% |
| unbound | exorcist | 10554 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 3731 | 1458 | **5365** | 79% |
| unbound | reform-site | 0 | 7315 | 2509 | **730** | 23% |
| hivekin | burrower | 0 | 3850 | 989 | **2978** | 75% |
| hivekin | spy | 0 | 3823 | 1942 | **2052** | 51% |
| hivekin | unseen-agent | 0 | 4352 | 282 | **3183** | 92% |
| hivekin | exorcist | 2735 | 770 | 47 | **4265** | 99% |
| hivekin | reform-doorway | 7817 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7817 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 20.3 | 183.9 |
| orc | gone | 3 | 100% | 15.7 | 83.3 |
| human | survived | 16 | 100% | 16.2 | 473.2 |
| human | gone | 2 | 100% | 8.0 | 188.0 |
| wandering | survived | 11 | 91% | 13.2 | 254.9 |
| wandering | gone | 7 | 71% | 10.9 | 67.9 |
| unbound | survived | 12 | 100% | 16.6 | 219.7 |
| unbound | gone | 6 | 33% | 0.8 | 138.7 |
| hivekin | survived | 14 | 100% | 15.9 | 384.5 |
| hivekin | gone | 4 | 75% | 3.5 | 290.5 |

