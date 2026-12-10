# why the hoarding sides field one agent, held-out (18 games)

*18 games, held-out seeds — measured 2026-12-09 20:59 UTC at `cdf2a32` + uncommitted changes on `probe/stamp-agentprobe`.*

*True as of that commit and no later. Before quoting these figures, run `git log cdf2a32..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.6 / 36.5 | 201.8 | 26.8 | 190.1 |
| human | **100%** | 36.4 / 34 | 204.9 | 29.5 | 542.6 |
| wandering | **72%** | 101.5 / 98 | 136.8 | 19.4 | 354.0 |
| unbound | **78%** | 101.8 / 100.5 | 132.9 | 14.2 | 217.8 |
| hivekin | **100%** | 92.2 / 86 | 149.2 | 20.3 | 358.2 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 14.1 | 11.6 | 4.3 | 2.5 | **100%** | 53.2 |
| human | 8.8 | 5.5 | 4.6 | 3.3 | **100%** | 76.7 |
| wandering | 6.5 | 4.7 | 2.7 | 1.8 | **67%** | 118.7 |
| unbound | 7.2 | 5.0 | 2.6 | 2.2 | **56%** | 131.8 |
| hivekin | 11.0 | 9.4 | 2.9 | 1.6 | **89%** | 99.1 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.7 / 54.5 | 185.7 |
| human | 100% | **100%** | 45.1 / 42 | 196.3 |
| wandering | 72% | **67%** | 128.8 / 122.5 | 112.3 |
| unbound | 78% | **50%** | 159.6 / 182 | 80.9 |
| hivekin | 100% | **61%** | 132.5 / 137 | 106.5 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 30 | 16 | 14 | 7562 | 1.7 attempts |
| a soldier (136) | 520 | 289 | 231 | 33128 | 28.9 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 4 | 0.2 | 0% |
| **bought a town** | 30 | 1.7 | 1% |
| **turned a soldier** | 520 | 28.9 | 10% |
| incited a town | 77 | 4.3 | 1% |
| asked around | 73 | 4.1 | 1% |
| read a town | 341 | 18.9 | 7% |
| could not get there | 956 | 53.1 | 19% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 3150 | 175.0 | 61% |
| **all of them** | **5151** | **286.2** | |

Of the walking turns, **24** (1.3 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 385 | 40% |
| a free tile, but `routeTo` found no way | 571 | 60% |
| **`turnStuck`, which must be their sum** | **956** | sums |
| — of those, the town was on another landmass | 559 | 58% |
| — of those, it was on ours and the path was blocked | 12 | 1% |

Of those stuck turns, **890** (93%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 2823 times. The towns it could not reach averaged **13.3 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **14873** | 100% |
| orc | spy | 0 | 12705 | 1151 | **1017** | 47% |
| orc | unseen-agent | 0 | 6642 | 521 | **7710** | 94% |
| orc | exorcist | 4895 | 598 | 76 | **9304** | 99% |
| orc | reform-doorway | 14873 | 0 | 0 | **0** | 0% |
| orc | reform-site | 14873 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18624** | 100% |
| human | spy | 0 | 17190 | 425 | **1009** | 70% |
| human | unseen-agent | 0 | 11967 | 941 | **5716** | 86% |
| human | exorcist | 6111 | 4587 | 620 | **7306** | 92% |
| human | reform-doorway | 18624 | 0 | 0 | **0** | 0% |
| human | reform-site | 18624 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **10024** | 100% |
| wandering | spy | 0 | 7273 | 489 | **2262** | 82% |
| wandering | unseen-agent | 0 | 4818 | 260 | **4946** | 95% |
| wandering | exorcist | 2146 | 6500 | 666 | **712** | 52% |
| wandering | reform-doorway | 10024 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10024 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9473** | 100% |
| unbound | spy | 0 | 7164 | 331 | **1978** | 86% |
| unbound | unseen-agent | 0 | 3198 | 94 | **6181** | 99% |
| unbound | exorcist | 9473 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 3961 | 930 | **4582** | 83% |
| unbound | reform-site | 0 | 7026 | 1721 | **726** | 30% |
| hivekin | burrower | 0 | 5121 | 885 | **2996** | 77% |
| hivekin | spy | 0 | 5200 | 1760 | **2042** | 54% |
| hivekin | unseen-agent | 0 | 4074 | 164 | **4764** | 97% |
| hivekin | exorcist | 2660 | 897 | 144 | **5301** | 97% |
| hivekin | reform-doorway | 9002 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 9002 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 15.6 | 198.7 |
| orc | gone | 3 | 100% | 6.7 | 147.0 |
| human | survived | 17 | 100% | 9.2 | 553.3 |
| human | gone | 1 | 100% | 3.0 | 361.0 |
| wandering | survived | 11 | 100% | 9.3 | 498.3 |
| wandering | gone | 7 | 29% | 2.1 | 127.3 |
| unbound | survived | 11 | 100% | 11.6 | 262.5 |
| unbound | gone | 7 | 43% | 0.1 | 147.6 |
| hivekin | survived | 15 | 100% | 12.2 | 350.5 |
| hivekin | gone | 3 | 100% | 5.0 | 397.0 |

