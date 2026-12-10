# why the hoarding sides field one agent, held-out (18 games), **with `SPY.reachableWants` and `SPY.comesHome` on**

*18 games, held-out seeds — measured 2026-12-09 21:49 UTC at `cdf2a32` + uncommitted changes on `probe/stamp-agentprobe`.*

*True as of that commit and no later. Before quoting these figures, run `git log cdf2a32..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.6 / 36.5 | 203.6 | 26.8 | 166.3 |
| human | **100%** | 36.4 / 34 | 206.7 | 29.6 | 591.3 |
| wandering | **72%** | 101.5 / 98 | 139.3 | 19.6 | 376.2 |
| unbound | **78%** | 101.8 / 100.5 | 135.1 | 14.0 | 210.6 |
| hivekin | **100%** | 92.2 / 86 | 150.9 | 20.2 | 344.4 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 14.8 | 12.2 | 4.5 | 2.6 | **100%** | 54.1 |
| human | 8.8 | 5.4 | 4.6 | 3.4 | **100%** | 76.7 |
| wandering | 6.3 | 4.6 | 2.6 | 1.8 | **61%** | 117.4 |
| unbound | 7.2 | 5.2 | 2.5 | 2.0 | **50%** | 122.0 |
| hivekin | 11.2 | 9.6 | 3.0 | 1.6 | **89%** | 99.6 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.7 / 54.5 | 187.4 |
| human | 100% | **100%** | 45.1 / 42 | 198.1 |
| wandering | 72% | **67%** | 128.9 / 122.5 | 114.8 |
| unbound | 78% | **50%** | 159.6 / 182 | 80.4 |
| hivekin | 100% | **67%** | 140.8 / 142.5 | 105.4 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 26 | 13 | 13 | 6685 | 1.4 attempts |
| a soldier (136) | 514 | 285 | 229 | 32543 | 28.6 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 4 | 0.2 | 0% |
| **bought a town** | 26 | 1.4 | 1% |
| **turned a soldier** | 514 | 28.6 | 10% |
| incited a town | 72 | 4.0 | 1% |
| asked around | 74 | 4.1 | 1% |
| read a town | 334 | 18.6 | 7% |
| could not get there | 392 | 21.8 | 8% |
| nowhere to go | 482 | 26.8 | 9% |
| walked | 3199 | 177.7 | 63% |
| **all of them** | **5097** | **283.2** | |

Of the walking turns, **29** (1.6 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 381 | 97% |
| a free tile, but `routeTo` found no way | 11 | 3% |
| **`turnStuck`, which must be their sum** | **392** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 11 | 3% |

Of those stuck turns, **364** (93%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 2358 times. The towns it could not reach averaged **9.7 tiles** away.

Of the **482** turns with nowhere to go, **482** (100%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **482** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **14977** | 100% |
| orc | spy | 0 | 12780 | 1180 | **1017** | 46% |
| orc | unseen-agent | 0 | 6653 | 534 | **7790** | 94% |
| orc | exorcist | 4931 | 513 | 52 | **9481** | 99% |
| orc | reform-doorway | 14977 | 0 | 0 | **0** | 0% |
| orc | reform-site | 14977 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18848** | 100% |
| human | spy | 0 | 17421 | 418 | **1009** | 71% |
| human | unseen-agent | 0 | 12246 | 931 | **5671** | 86% |
| human | exorcist | 6180 | 4864 | 595 | **7209** | 92% |
| human | reform-doorway | 18848 | 0 | 0 | **0** | 0% |
| human | reform-site | 18848 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **10237** | 100% |
| wandering | spy | 0 | 7490 | 484 | **2263** | 82% |
| wandering | unseen-agent | 0 | 5076 | 261 | **4900** | 95% |
| wandering | exorcist | 2180 | 6678 | 667 | **712** | 52% |
| wandering | reform-doorway | 10237 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10237 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9226** | 100% |
| unbound | spy | 0 | 6936 | 312 | **1978** | 86% |
| unbound | unseen-agent | 0 | 2965 | 63 | **6198** | 99% |
| unbound | exorcist | 9226 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 3725 | 930 | **4571** | 83% |
| unbound | reform-site | 0 | 6723 | 1764 | **739** | 30% |
| hivekin | burrower | 0 | 5173 | 873 | **3042** | 78% |
| hivekin | spy | 0 | 5257 | 1781 | **2050** | 54% |
| hivekin | unseen-agent | 0 | 4103 | 164 | **4821** | 97% |
| hivekin | exorcist | 2612 | 838 | 150 | **5488** | 97% |
| hivekin | reform-doorway | 9088 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 9088 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 16.4 | 170.1 |
| orc | gone | 3 | 100% | 6.7 | 147.0 |
| human | survived | 17 | 100% | 9.2 | 604.8 |
| human | gone | 1 | 100% | 3.0 | 361.0 |
| wandering | survived | 11 | 100% | 9.1 | 466.3 |
| wandering | gone | 7 | 29% | 2.0 | 234.7 |
| unbound | survived | 11 | 100% | 11.7 | 255.4 |
| unbound | gone | 7 | 43% | 0.1 | 140.1 |
| hivekin | survived | 15 | 100% | 12.5 | 319.7 |
| hivekin | gone | 3 | 100% | 5.0 | 468.3 |

