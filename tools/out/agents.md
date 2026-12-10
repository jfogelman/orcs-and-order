# why the hoarding sides field one agent, tuned (18 games)

*18 games, tuned seeds — measured 2026-12-09 20:53 UTC at `cdf2a32` + uncommitted changes on `probe/stamp-agentprobe`.*

*True as of that commit and no later. Before quoting these figures, run `git log cdf2a32..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 205.6 | 27.6 | 92.8 |
| human | **100%** | 41.1 / 38.5 | 202.7 | 28.8 | 536.9 |
| unbound | **83%** | 86.0 / 80 | 159.3 | 17.8 | 425.8 |
| wandering | **67%** | 100.5 / 98.5 | 155.9 | 18.7 | 444.0 |
| hivekin | **83%** | 91.5 / 93 | 155.0 | 19.0 | 423.9 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 13.4 | 11.2 | 4.1 | 2.2 | **100%** | 51.7 |
| human | 13.2 | 10.2 | 4.6 | 2.9 | **100%** | 73.2 |
| unbound | 6.6 | 4.7 | 2.9 | 1.9 | **61%** | 111.9 |
| wandering | 7.2 | 5.1 | 2.9 | 2.1 | **50%** | 112.7 |
| hivekin | 6.8 | 5.8 | 2.2 | 1.1 | **56%** | 104.0 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.3 / 59 | 187.5 |
| human | 100% | **100%** | 52.2 / 49 | 191.6 |
| unbound | 83% | **61%** | 137.1 / 133 | 112.5 |
| wandering | 67% | **67%** | 134.3 / 128.5 | 122.2 |
| hivekin | 83% | **67%** | 139.9 / 127 | 109.9 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 35 | 21 | 14 | 9015 | 1.9 attempts |
| a soldier (136) | 488 | 266 | 222 | 30719 | 27.1 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 1 | 0.1 | 0% |
| **bought a town** | 35 | 1.9 | 1% |
| **turned a soldier** | 488 | 27.1 | 9% |
| incited a town | 74 | 4.1 | 1% |
| asked around | 87 | 4.8 | 2% |
| read a town | 288 | 16.0 | 5% |
| could not get there | 1832 | 101.8 | 34% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 2588 | 143.8 | 48% |
| **all of them** | **5393** | **299.6** | |

Of the walking turns, **22** (1.2 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 198 | 11% |
| a free tile, but `routeTo` found no way | 1634 | 89% |
| **`turnStuck`, which must be their sum** | **1832** | sums |
| — of those, the town was on another landmass | 1599 | 87% |
| — of those, it was on ours and the path was blocked | 35 | 2% |

Of those stuck turns, **1749** (95%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 3172 times. The towns it could not reach averaged **15.8 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16335** | 100% |
| orc | spy | 0 | 14331 | 839 | **1165** | 58% |
| orc | unseen-agent | 0 | 5945 | 524 | **9866** | 95% |
| orc | exorcist | 4966 | 515 | 138 | **10716** | 99% |
| orc | reform-doorway | 16335 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16335 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18699** | 100% |
| human | spy | 0 | 16703 | 731 | **1265** | 63% |
| human | unseen-agent | 0 | 10534 | 1047 | **7118** | 87% |
| human | exorcist | 5392 | 3968 | 478 | **8861** | 95% |
| human | reform-doorway | 18699 | 0 | 0 | **0** | 0% |
| human | reform-site | 18699 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10069** | 100% |
| unbound | spy | 0 | 8048 | 555 | **1466** | 73% |
| unbound | unseen-agent | 0 | 3585 | 110 | **6374** | 98% |
| unbound | exorcist | 10069 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 5070 | 1266 | **3733** | 75% |
| unbound | reform-site | 0 | 6851 | 2700 | **518** | 16% |
| wandering | burrower | 0 | 67 | 0 | **10067** | 100% |
| wandering | spy | 0 | 7921 | 633 | **1580** | 71% |
| wandering | unseen-agent | 0 | 5634 | 162 | **4338** | 96% |
| wandering | exorcist | 2627 | 5736 | 1226 | **545** | 31% |
| wandering | reform-doorway | 10134 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10134 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4091 | 952 | **2422** | 72% |
| hivekin | spy | 0 | 4418 | 1353 | **1694** | 56% |
| hivekin | unseen-agent | 0 | 3448 | 148 | **3869** | 96% |
| hivekin | exorcist | 1891 | 1309 | 286 | **3979** | 93% |
| hivekin | reform-doorway | 7465 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7465 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 100% | 13.3 | 90.4 |
| orc | gone | 2 | 100% | 15.0 | 112.5 |
| human | survived | 18 | 100% | 13.2 | 536.9 |
| unbound | survived | 11 | 100% | 9.3 | 602.2 |
| unbound | gone | 7 | 57% | 2.4 | 148.7 |
| wandering | survived | 11 | 100% | 11.1 | 694.2 |
| wandering | gone | 7 | 14% | 1.0 | 50.9 |
| hivekin | survived | 16 | 88% | 6.9 | 452.6 |
| hivekin | gone | 2 | 50% | 6.5 | 194.0 |

