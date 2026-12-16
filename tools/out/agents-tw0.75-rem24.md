# why the hoarding sides field one agent, tuned (18 games)

*18 games, tuned seeds — measured 2026-12-16 16:30 UTC at `25c7400` + uncommitted changes on `probe/travel-and-memory`.*

*True as of that commit and no later. Before quoting these figures, run `git log 25c7400..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 215.9 | 30.0 | 279.0 |
| human | **100%** | 41.1 / 38.5 | 213.1 | 27.8 | 697.9 |
| unbound | **89%** | 88.0 / 82.5 | 165.1 | 18.2 | 341.9 |
| wandering | **67%** | 101.3 / 98.5 | 153.0 | 17.8 | 375.9 |
| hivekin | **89%** | 91.2 / 92.5 | 162.3 | 19.1 | 292.9 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 18.7 | 16.4 | 5.0 | 2.2 | **100%** | 49.8 |
| human | 14.7 | 11.9 | 4.4 | 2.8 | **100%** | 74.8 |
| unbound | 9.5 | 7.5 | 2.7 | 2.0 | **56%** | 100.4 |
| wandering | 9.3 | 7.8 | 2.7 | 1.5 | **44%** | 110.4 |
| hivekin | 9.6 | 8.5 | 2.6 | 1.1 | **78%** | 112.6 |

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 6.3 | 5.5 | 1.1 |
| human | 5.0 | 4.0 | 1.3 |
| unbound | 2.3 | 2.0 | 1.1 |
| wandering | 2.2 | 1.9 | 1.1 |
| hivekin | 2.2 | 2.1 | 1.1 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.4 / 59 | 197.7 |
| human | 100% | **100%** | 52.2 / 49 | 201.9 |
| unbound | 89% | **61%** | 140.7 / 132 | 121.0 |
| wandering | 67% | **61%** | 130.9 / 128 | 122.1 |
| hivekin | 89% | **56%** | 139.7 / 131.5 | 117.7 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 32 | 19 | 13 | 8047 | 1.8 attempts |
| a soldier (136) | 653 | 359 | 294 | 38615 | 36.3 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 4 | 0.2 | 0% |
| **bought a town** | 32 | 1.8 | 0% |
| **turned a soldier** | 653 | 36.3 | 7% |
| incited a town | 104 | 5.8 | 1% |
| asked around | 100 | 5.6 | 1% |
| read a town | 420 | 23.3 | 4% |
| could not get there | 4203 | 233.5 | 44% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 4095 | 227.5 | 43% |
| **all of them** | **9611** | **533.9** | |

Of the walking turns, **0** (0.0 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 336 | 8% |
| a free tile, but `routeTo` found no way | 3867 | 92% |
| **`turnStuck`, which must be their sum** | **4203** | sums |
| — of those, the town was on another landmass | 3819 | 91% |
| — of those, it was on ours and the path was blocked | 48 | 1% |

Of those stuck turns, **4018** (96%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 6268 times. The towns it could not reach averaged **16.7 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **17170** | 100% |
| orc | spy | 0 | 14735 | 1270 | **1165** | 48% |
| orc | unseen-agent | 0 | 8626 | 624 | **7920** | 93% |
| orc | exorcist | 5505 | 2280 | 110 | **9275** | 99% |
| orc | reform-doorway | 17170 | 0 | 0 | **0** | 0% |
| orc | reform-site | 17170 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18821** | 100% |
| human | spy | 0 | 16467 | 1088 | **1266** | 54% |
| human | unseen-agent | 0 | 11280 | 866 | **6675** | 89% |
| human | exorcist | 5642 | 3902 | 386 | **8891** | 96% |
| human | reform-doorway | 18821 | 0 | 0 | **0** | 0% |
| human | reform-site | 18821 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10464** | 100% |
| unbound | spy | 0 | 8140 | 792 | **1532** | 66% |
| unbound | unseen-agent | 0 | 3307 | 223 | **6934** | 97% |
| unbound | exorcist | 10464 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 5228 | 1700 | **3536** | 68% |
| unbound | reform-site | 0 | 7099 | 2829 | **536** | 16% |
| wandering | burrower | 0 | 0 | 0 | **9811** | 100% |
| wandering | spy | 0 | 7366 | 703 | **1742** | 71% |
| wandering | unseen-agent | 0 | 4886 | 254 | **4671** | 95% |
| wandering | exorcist | 3161 | 4980 | 1165 | **505** | 30% |
| wandering | reform-doorway | 9811 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 9811 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4526 | 892 | **2532** | 74% |
| hivekin | spy | 0 | 4742 | 1503 | **1705** | 53% |
| hivekin | unseen-agent | 0 | 3836 | 125 | **3989** | 97% |
| hivekin | exorcist | 2843 | 1142 | 191 | **3774** | 95% |
| hivekin | reform-doorway | 7950 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7950 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 14 | 100% | 19.0 | 340.6 |
| orc | gone | 4 | 100% | 17.5 | 63.5 |
| human | survived | 15 | 100% | 15.4 | 790.1 |
| human | gone | 3 | 100% | 11.3 | 237.0 |
| unbound | survived | 11 | 100% | 14.8 | 422.8 |
| unbound | gone | 7 | 71% | 1.1 | 214.7 |
| wandering | survived | 9 | 100% | 15.3 | 628.8 |
| wandering | gone | 9 | 33% | 3.3 | 123.1 |
| hivekin | survived | 15 | 93% | 11.2 | 308.8 |
| hivekin | gone | 3 | 67% | 1.3 | 213.7 |

