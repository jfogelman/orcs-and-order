# why the hoarding sides field one agent, tuned (3 games), **with `SPY.reachableWants` and `SPY.comesHome` on**

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.0 / 39 | 180.0 | 24.3 | 62.7 |
| human | **100%** | 34.7 / 34 | 184.3 | 30.7 | 595.0 |
| unbound | **33%** | 59.0 / 59 | 190.0 | 11.7 | 292.0 |
| wandering | **33%** | 110.0 / 110 | 139.0 | 8.3 | 185.7 |
| hivekin | **33%** | 63.0 / 63 | 167.0 | 11.3 | 141.3 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 9.7 | 7.3 | 3.7 | 2.3 | **100%** | 44.7 |
| human | 8.3 | 6.0 | 4.0 | 2.3 | **100%** | 80.0 |
| unbound | 1.0 | 0.0 | 1.0 | 1.0 | **0%** | -- |
| wandering | 4.3 | 2.0 | 2.3 | 2.3 | **33%** | 119.0 |
| hivekin | 6.0 | 6.0 | 1.0 | 0.0 | **33%** | 71.0 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 59.0 / 59 | 160.0 |
| human | 100% | **100%** | 42.0 / 42 | 177.0 |
| unbound | 33% | **33%** | 93.0 / 93 | 156.0 |
| wandering | 33% | **33%** | 154.0 / 154 | 95.0 |
| hivekin | 33% | **33%** | 117.0 / 117 | 113.0 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 7 | 4 | 3 | 2118 | 2.3 attempts |
| a soldier (136) | 51 | 26 | 25 | 3586 | 17.0 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 0 | 0.0 | 0% |
| **bought a town** | 7 | 2.3 | 2% |
| **turned a soldier** | 51 | 17.0 | 11% |
| incited a town | 8 | 2.7 | 2% |
| asked around | 12 | 4.0 | 3% |
| read a town | 36 | 12.0 | 8% |
| could not get there | 11 | 3.7 | 2% |
| nowhere to go | 53 | 17.7 | 11% |
| walked | 283 | 94.3 | 61% |
| **all of them** | **461** | **153.7** | |

Of the walking turns, **1** (0.3 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 11 | 100% |
| a free tile, but `routeTo` found no way | 0 | 0% |
| **`turnStuck`, which must be their sum** | **11** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 0 | 0% |

Of those stuck turns, **10** (91%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 161 times. The towns it could not reach averaged **11.0 tiles** away.

Of the **53** turns with nowhere to go, **53** (100%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **53** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **2741** | 100% |
| orc | spy | 0 | 2464 | 99 | **178** | 64% |
| orc | unseen-agent | 0 | 461 | 13 | **2267** | 99% |
| orc | exorcist | 1542 | 0 | 0 | **1199** | 100% |
| orc | reform-doorway | 2741 | 0 | 0 | **0** | 0% |
| orc | reform-site | 2741 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **2942** | 100% |
| human | spy | 0 | 2647 | 81 | **214** | 73% |
| human | unseen-agent | 0 | 1910 | 103 | **929** | 90% |
| human | exorcist | 1709 | 547 | 13 | **673** | 98% |
| human | reform-doorway | 2942 | 0 | 0 | **0** | 0% |
| human | reform-site | 2942 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **1074** | 100% |
| unbound | spy | 0 | 986 | 25 | **63** | 72% |
| unbound | unseen-agent | 0 | 506 | 14 | **554** | 98% |
| unbound | exorcist | 1074 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 851 | 62 | **161** | 72% |
| unbound | reform-site | 0 | 744 | 294 | **36** | 11% |
| wandering | burrower | 0 | 0 | 0 | **809** | 100% |
| wandering | spy | 0 | 635 | 41 | **133** | 76% |
| wandering | unseen-agent | 0 | 192 | 5 | **612** | 99% |
| wandering | exorcist | 13 | 707 | 76 | **13** | 15% |
| wandering | reform-doorway | 809 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 809 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 293 | 65 | **337** | 84% |
| hivekin | spy | 0 | 270 | 137 | **288** | 68% |
| hivekin | unseen-agent | 0 | 425 | 0 | **270** | 100% |
| hivekin | exorcist | 616 | 0 | 0 | **79** | 100% |
| hivekin | reform-doorway | 695 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 695 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 3 | 100% | 9.7 | 62.7 |
| human | survived | 3 | 100% | 8.3 | 595.0 |
| unbound | survived | 1 | 100% | 3.0 | 751.0 |
| unbound | gone | 2 | 0% | 0.0 | 62.5 |
| wandering | survived | 1 | 100% | 13.0 | 479.0 |
| wandering | gone | 2 | 0% | 0.0 | 39.0 |
| hivekin | survived | 2 | 50% | 9.0 | 159.0 |
| hivekin | gone | 1 | 0% | 0.0 | 106.0 |

