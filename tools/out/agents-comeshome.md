# why the hoarding sides field one agent, tuned (18 games), **with `SPY.reachableWants` and `SPY.comesHome` on**

*18 games, tuned seeds — measured 2026-12-09 21:41 UTC at `cdf2a32` + uncommitted changes on `probe/stamp-agentprobe`.*

*True as of that commit and no later. Before quoting these figures, run `git log cdf2a32..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 202.3 | 27.5 | 67.5 |
| human | **100%** | 41.1 / 38.5 | 199.4 | 28.4 | 573.3 |
| unbound | **83%** | 86.0 / 80 | 156.7 | 17.7 | 406.2 |
| wandering | **67%** | 100.5 / 98.5 | 151.0 | 18.6 | 519.9 |
| hivekin | **83%** | 91.5 / 93 | 151.1 | 19.1 | 410.2 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 13.8 | 11.3 | 4.4 | 2.5 | **100%** | 51.7 |
| human | 14.2 | 11.0 | 4.9 | 3.2 | **100%** | 73.2 |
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
| a town (184) | 31 | 16 | 15 | 7729 | 1.7 attempts |
| a soldier (136) | 493 | 269 | 224 | 30809 | 27.4 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 3 | 0.2 | 0% |
| **bought a town** | 31 | 1.7 | 1% |
| **turned a soldier** | 493 | 27.4 | 9% |
| incited a town | 64 | 3.6 | 1% |
| asked around | 82 | 4.6 | 2% |
| read a town | 285 | 15.8 | 5% |
| could not get there | 225 | 12.5 | 4% |
| nowhere to go | 1480 | 82.2 | 28% |
| walked | 2652 | 147.3 | 50% |
| **all of them** | **5315** | **295.3** | |

Of the walking turns, **27** (1.5 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 188 | 84% |
| a free tile, but `routeTo` found no way | 37 | 16% |
| **`turnStuck`, which must be their sum** | **225** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 37 | 16% |

Of those stuck turns, **206** (92%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 1695 times. The towns it could not reach averaged **11.2 tiles** away.

Of the **1480** turns with nowhere to go, **1480** (100%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **1479** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16159** | 100% |
| orc | spy | 0 | 14208 | 786 | **1165** | 60% |
| orc | unseen-agent | 0 | 5831 | 599 | **9729** | 94% |
| orc | exorcist | 4444 | 724 | 119 | **10872** | 99% |
| orc | reform-doorway | 16159 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16159 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18217** | 100% |
| human | spy | 0 | 16174 | 778 | **1265** | 62% |
| human | unseen-agent | 0 | 10100 | 1023 | **7094** | 87% |
| human | exorcist | 5023 | 3826 | 506 | **8862** | 95% |
| human | reform-doorway | 18217 | 0 | 0 | **0** | 0% |
| human | reform-site | 18217 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9830** | 100% |
| unbound | spy | 0 | 7796 | 568 | **1466** | 72% |
| unbound | unseen-agent | 0 | 3443 | 128 | **6259** | 98% |
| unbound | exorcist | 9830 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4797 | 1303 | **3730** | 74% |
| unbound | reform-site | 0 | 6739 | 2579 | **512** | 17% |
| wandering | burrower | 0 | 67 | 0 | **10030** | 100% |
| wandering | spy | 0 | 7756 | 761 | **1580** | 67% |
| wandering | unseen-agent | 0 | 5598 | 133 | **4366** | 97% |
| wandering | exorcist | 2506 | 5952 | 1094 | **545** | 33% |
| wandering | reform-doorway | 10097 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10097 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4277 | 849 | **2422** | 74% |
| hivekin | spy | 0 | 4495 | 1359 | **1694** | 55% |
| hivekin | unseen-agent | 0 | 3565 | 120 | **3863** | 97% |
| hivekin | exorcist | 1986 | 1268 | 317 | **3977** | 93% |
| hivekin | reform-doorway | 7548 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7548 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 17 | 100% | 14.0 | 62.5 |
| orc | gone | 1 | 100% | 10.0 | 153.0 |
| human | survived | 17 | 100% | 13.4 | 594.8 |
| human | gone | 1 | 100% | 28.0 | 208.0 |
| unbound | survived | 11 | 100% | 9.3 | 570.5 |
| unbound | gone | 7 | 57% | 2.4 | 148.1 |
| wandering | survived | 12 | 100% | 11.1 | 756.3 |
| wandering | gone | 6 | 0% | 0.0 | 47.2 |
| hivekin | survived | 16 | 88% | 6.9 | 423.6 |
| hivekin | gone | 2 | 50% | 8.0 | 303.0 |

