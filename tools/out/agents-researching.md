# why the hoarding sides field one agent, tuned (18 games), **with `SPY.aiResearches` on**

*18 games, tuned seeds — measured 2026-12-09 21:05 UTC at `cdf2a32` + uncommitted changes on `probe/stamp-agentprobe`.*

*True as of that commit and no later. Before quoting these figures, run `git log cdf2a32..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 205.4 | 27.9 | 103.1 |
| human | **100%** | 41.1 / 38.5 | 202.6 | 28.8 | 680.3 |
| unbound | **83%** | 85.9 / 80 | 159.2 | 18.3 | 420.3 |
| wandering | **67%** | 99.0 / 96.5 | 157.3 | 18.2 | 423.7 |
| hivekin | **83%** | 91.9 / 93 | 154.7 | 19.4 | 439.9 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 14.2 | 11.9 | 4.3 | 2.3 | **100%** | 51.7 |
| human | 13.2 | 10.3 | 4.6 | 2.8 | **100%** | 73.2 |
| unbound | 6.3 | 4.1 | 3.1 | 2.2 | **61%** | 112.1 |
| wandering | 6.2 | 4.3 | 2.8 | 1.9 | **56%** | 116.0 |
| hivekin | 7.0 | 5.8 | 2.3 | 1.2 | **56%** | 105.1 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.3 / 59 | 187.4 |
| human | 100% | **100%** | 52.2 / 49 | 191.5 |
| unbound | 83% | **67%** | 145.4 / 134.5 | 107.3 |
| wandering | 67% | **67%** | 133.2 / 128.5 | 123.1 |
| hivekin | 83% | **67%** | 140.1 / 127 | 108.7 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 32 | 17 | 15 | 8062 | 1.8 attempts |
| a soldier (136) | 484 | 268 | 216 | 30433 | 26.9 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 1 | 0.1 | 0% |
| **bought a town** | 32 | 1.8 | 1% |
| **turned a soldier** | 484 | 26.9 | 9% |
| incited a town | 66 | 3.7 | 1% |
| asked around | 80 | 4.4 | 1% |
| read a town | 294 | 16.3 | 5% |
| could not get there | 1990 | 110.6 | 36% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 2602 | 144.6 | 47% |
| **all of them** | **5549** | **308.3** | |

Of the walking turns, **26** (1.4 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 420 | 21% |
| a free tile, but `routeTo` found no way | 1570 | 79% |
| **`turnStuck`, which must be their sum** | **1990** | sums |
| — of those, the town was on another landmass | 1535 | 77% |
| — of those, it was on ours and the path was blocked | 35 | 2% |

Of those stuck turns, **1907** (96%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 3356 times. The towns it could not reach averaged **14.8 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16717** | 100% |
| orc | spy | 0 | 14731 | 821 | **1165** | 59% |
| orc | unseen-agent | 0 | 6091 | 574 | **10052** | 95% |
| orc | exorcist | 4381 | 923 | 146 | **11267** | 99% |
| orc | reform-doorway | 16717 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16717 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18456** | 100% |
| human | spy | 0 | 16454 | 737 | **1265** | 63% |
| human | unseen-agent | 0 | 10305 | 1026 | **7125** | 87% |
| human | exorcist | 4428 | 4596 | 566 | **8866** | 94% |
| human | reform-doorway | 18456 | 0 | 0 | **0** | 0% |
| human | reform-site | 18456 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **11143** | 100% |
| unbound | spy | 0 | 9038 | 639 | **1466** | 70% |
| unbound | unseen-agent | 0 | 3583 | 177 | **7383** | 98% |
| unbound | exorcist | 11143 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 5883 | 1333 | **3927** | 75% |
| unbound | reform-site | 0 | 7700 | 2925 | **518** | 15% |
| wandering | burrower | 0 | 67 | 0 | **9941** | 100% |
| wandering | spy | 0 | 8088 | 416 | **1504** | 78% |
| wandering | unseen-agent | 0 | 5405 | 149 | **4454** | 97% |
| wandering | exorcist | 1948 | 6253 | 1262 | **545** | 30% |
| wandering | reform-doorway | 10008 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10008 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4067 | 902 | **2424** | 73% |
| hivekin | spy | 0 | 4395 | 1308 | **1690** | 56% |
| hivekin | unseen-agent | 0 | 3447 | 185 | **3761** | 95% |
| hivekin | exorcist | 1809 | 1307 | 297 | **3980** | 93% |
| hivekin | reform-doorway | 7393 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7393 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 100% | 14.1 | 104.7 |
| orc | gone | 2 | 100% | 15.5 | 90.5 |
| human | survived | 18 | 100% | 13.2 | 680.3 |
| unbound | survived | 12 | 100% | 8.2 | 560.2 |
| unbound | gone | 6 | 50% | 2.7 | 140.7 |
| wandering | survived | 10 | 100% | 9.1 | 686.3 |
| wandering | gone | 8 | 25% | 2.5 | 95.5 |
| hivekin | survived | 17 | 82% | 6.6 | 449.2 |
| hivekin | gone | 1 | 100% | 13.0 | 282.0 |

