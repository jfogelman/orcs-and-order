# why the hoarding sides field one agent, tuned (18 games), **with `SPY.reachableWants` on**

*18 games, tuned seeds — measured 2026-12-09 21:22 UTC at `cdf2a32` + uncommitted changes on `probe/stamp-agentprobe`.*

*True as of that commit and no later. Before quoting these figures, run `git log cdf2a32..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 202.3 | 27.6 | 71.6 |
| human | **100%** | 41.1 / 38.5 | 199.4 | 28.4 | 553.2 |
| unbound | **83%** | 86.0 / 80 | 156.7 | 17.7 | 406.2 |
| wandering | **67%** | 100.5 / 98.5 | 151.0 | 18.6 | 518.5 |
| hivekin | **83%** | 91.5 / 93 | 151.1 | 19.1 | 408.7 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 13.7 | 11.3 | 4.4 | 2.4 | **100%** | 51.7 |
| human | 14.1 | 10.8 | 4.8 | 3.2 | **100%** | 73.2 |
| unbound | 6.6 | 4.7 | 2.9 | 1.9 | **61%** | 111.9 |
| wandering | 7.4 | 5.4 | 2.7 | 2.0 | **50%** | 112.7 |
| hivekin | 7.0 | 5.9 | 2.2 | 1.1 | **50%** | 99.8 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.3 / 59 | 184.2 |
| human | 100% | **100%** | 52.2 / 49 | 188.3 |
| unbound | 83% | **61%** | 137.6 / 133 | 111.0 |
| wandering | 67% | **67%** | 134.7 / 128.5 | 116.8 |
| hivekin | 83% | **67%** | 139.8 / 127 | 105.1 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 35 | 18 | 17 | 8981 | 1.9 attempts |
| a soldier (136) | 485 | 265 | 220 | 30288 | 26.9 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 2 | 0.1 | 0% |
| **bought a town** | 35 | 1.9 | 1% |
| **turned a soldier** | 485 | 26.9 | 9% |
| incited a town | 62 | 3.4 | 1% |
| asked around | 79 | 4.4 | 1% |
| read a town | 281 | 15.6 | 5% |
| could not get there | 233 | 12.9 | 4% |
| nowhere to go | 1499 | 83.3 | 28% |
| walked | 2631 | 146.2 | 50% |
| **all of them** | **5307** | **294.8** | |

Of the walking turns, **12** (0.7 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 196 | 84% |
| a free tile, but `routeTo` found no way | 37 | 16% |
| **`turnStuck`, which must be their sum** | **233** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 37 | 16% |

Of those stuck turns, **214** (92%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 1687 times. The towns it could not reach averaged **10.9 tiles** away.

Of the **1499** turns with nowhere to go, **0** (0%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16155** | 100% |
| orc | spy | 0 | 14200 | 790 | **1165** | 60% |
| orc | unseen-agent | 0 | 5832 | 568 | **9755** | 94% |
| orc | exorcist | 4440 | 724 | 119 | **10872** | 99% |
| orc | reform-doorway | 16155 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16155 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18138** | 100% |
| human | spy | 0 | 16095 | 778 | **1265** | 62% |
| human | unseen-agent | 0 | 10034 | 1005 | **7099** | 88% |
| human | exorcist | 4944 | 3826 | 506 | **8862** | 95% |
| human | reform-doorway | 18138 | 0 | 0 | **0** | 0% |
| human | reform-site | 18138 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9830** | 100% |
| unbound | spy | 0 | 7796 | 568 | **1466** | 72% |
| unbound | unseen-agent | 0 | 3443 | 128 | **6259** | 98% |
| unbound | exorcist | 9830 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4797 | 1303 | **3730** | 74% |
| unbound | reform-site | 0 | 6739 | 2579 | **512** | 17% |
| wandering | burrower | 0 | 67 | 0 | **9931** | 100% |
| wandering | spy | 0 | 7657 | 761 | **1580** | 67% |
| wandering | unseen-agent | 0 | 5503 | 125 | **4370** | 97% |
| wandering | exorcist | 2407 | 5952 | 1094 | **545** | 33% |
| wandering | reform-doorway | 9998 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 9998 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4260 | 854 | **2422** | 74% |
| hivekin | spy | 0 | 4483 | 1359 | **1694** | 55% |
| hivekin | unseen-agent | 0 | 3552 | 121 | **3863** | 97% |
| hivekin | exorcist | 1974 | 1268 | 317 | **3977** | 93% |
| hivekin | reform-doorway | 7536 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7536 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 17 | 100% | 13.9 | 66.8 |
| orc | gone | 1 | 100% | 10.0 | 153.0 |
| human | survived | 17 | 100% | 13.2 | 573.5 |
| human | gone | 1 | 100% | 28.0 | 208.0 |
| unbound | survived | 11 | 100% | 9.3 | 570.5 |
| unbound | gone | 7 | 57% | 2.4 | 148.1 |
| wandering | survived | 12 | 100% | 11.1 | 754.2 |
| wandering | gone | 6 | 0% | 0.0 | 47.2 |
| hivekin | survived | 16 | 88% | 6.9 | 421.9 |
| hivekin | gone | 2 | 50% | 8.0 | 303.0 |

