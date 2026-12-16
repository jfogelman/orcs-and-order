# why the hoarding sides field one agent, held-out (18 games)

*18 games, held-out seeds — measured 2026-12-16 16:43 UTC at `25c7400` + uncommitted changes on `probe/travel-and-memory`.*

*True as of that commit and no later. Before quoting these figures, run `git log 25c7400..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.3 / 36.5 | 213.8 | 26.9 | 110.1 |
| human | **100%** | 36.4 / 34 | 216.6 | 29.4 | 582.4 |
| wandering | **89%** | 109.3 / 105.5 | 139.5 | 21.4 | 203.7 |
| unbound | **78%** | 99.6 / 99 | 153.6 | 15.5 | 196.3 |
| hivekin | **94%** | 92.2 / 89 | 159.1 | 21.0 | 409.4 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 22.7 | 20.4 | 5.2 | 2.3 | **100%** | 51.4 |
| human | 15.2 | 11.2 | 5.5 | 3.9 | **94%** | 81.2 |
| wandering | 10.9 | 9.2 | 3.3 | 1.8 | **72%** | 113.6 |
| unbound | 11.3 | 9.0 | 2.9 | 2.3 | **61%** | 114.4 |
| hivekin | 12.2 | 10.9 | 2.9 | 1.2 | **89%** | 109.5 |

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 8.1 | 5.6 | 1.5 |
| human | 5.7 | 4.0 | 1.4 |
| wandering | 3.2 | 2.2 | 1.5 |
| unbound | 5.1 | 3.2 | 1.6 |
| hivekin | 2.1 | 1.7 | 1.2 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.4 / 54 | 197.6 |
| human | 100% | **100%** | 45.0 / 42 | 208.1 |
| wandering | 89% | **78%** | 135.6 / 125.5 | 121.4 |
| unbound | 78% | **56%** | 167.5 / 156.5 | 89.7 |
| hivekin | 94% | **72%** | 158.1 / 155 | 89.7 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 31 | 14 | 17 | 7680 | 1.7 attempts |
| a soldier (136) | 682 | 387 | 295 | 41483 | 37.9 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 9 | 0.5 | 0% |
| **bought a town** | 31 | 1.7 | 0% |
| **turned a soldier** | 682 | 37.9 | 8% |
| incited a town | 144 | 8.0 | 2% |
| asked around | 122 | 6.8 | 1% |
| read a town | 560 | 31.1 | 7% |
| could not get there | 1568 | 87.1 | 19% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 5243 | 291.3 | 63% |
| **all of them** | **8359** | **464.4** | |

Of the walking turns, **246** (13.7 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 444 | 28% |
| a free tile, but `routeTo` found no way | 1124 | 72% |
| **`turnStuck`, which must be their sum** | **1568** | sums |
| — of those, the town was on another landmass | 1098 | 70% |
| — of those, it was on ours and the path was blocked | 26 | 2% |

Of those stuck turns, **1494** (95%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 4534 times. The towns it could not reach averaged **13.3 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **15267** | 100% |
| orc | spy | 0 | 12797 | 1466 | **1004** | 41% |
| orc | unseen-agent | 0 | 6218 | 754 | **8295** | 92% |
| orc | exorcist | 4596 | 467 | 18 | **10186** | 100% |
| orc | reform-doorway | 15267 | 0 | 0 | **0** | 0% |
| orc | reform-site | 15267 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **21715** | 100% |
| human | spy | 0 | 20020 | 686 | **1009** | 60% |
| human | unseen-agent | 0 | 14883 | 1076 | **5756** | 84% |
| human | exorcist | 7051 | 6874 | 592 | **7198** | 92% |
| human | reform-doorway | 21715 | 0 | 0 | **0** | 0% |
| human | reform-site | 21715 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **10400** | 100% |
| wandering | spy | 0 | 7276 | 837 | **2287** | 73% |
| wandering | unseen-agent | 0 | 5230 | 452 | **4718** | 91% |
| wandering | exorcist | 2634 | 5879 | 1115 | **772** | 41% |
| wandering | reform-doorway | 10400 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10400 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10568** | 100% |
| unbound | spy | 0 | 8200 | 453 | **1915** | 81% |
| unbound | unseen-agent | 0 | 3464 | 106 | **6998** | 99% |
| unbound | exorcist | 10568 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4682 | 995 | **4891** | 83% |
| unbound | reform-site | 0 | 8118 | 1789 | **661** | 27% |
| hivekin | burrower | 0 | 4163 | 1132 | **3022** | 73% |
| hivekin | spy | 0 | 4069 | 2068 | **2180** | 51% |
| hivekin | unseen-agent | 0 | 4705 | 169 | **3443** | 95% |
| hivekin | exorcist | 2431 | 1232 | 73 | **4581** | 98% |
| hivekin | reform-doorway | 8317 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8317 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 12 | 100% | 23.8 | 92.9 |
| orc | gone | 6 | 100% | 20.3 | 144.3 |
| human | survived | 17 | 100% | 15.9 | 600.1 |
| human | gone | 1 | 100% | 2.0 | 283.0 |
| wandering | survived | 11 | 100% | 13.6 | 223.6 |
| wandering | gone | 7 | 71% | 6.7 | 172.3 |
| unbound | survived | 11 | 100% | 16.5 | 241.2 |
| unbound | gone | 7 | 43% | 3.0 | 125.7 |
| hivekin | survived | 15 | 100% | 13.9 | 447.1 |
| hivekin | gone | 3 | 67% | 3.7 | 221.0 |

