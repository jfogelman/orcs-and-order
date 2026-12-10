# why the hoarding sides field one agent, held-out (18 games), **with `SPY.aiResearches` on**

*18 games, held-out seeds — measured 2026-12-09 21:14 UTC at `cdf2a32` + uncommitted changes on `probe/stamp-agentprobe`.*

*True as of that commit and no later. Before quoting these figures, run `git log cdf2a32..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.6 / 36.5 | 200.8 | 26.6 | 191.1 |
| human | **100%** | 36.4 / 34 | 203.9 | 29.3 | 558.2 |
| wandering | **72%** | 101.0 / 94 | 136.0 | 19.3 | 350.8 |
| unbound | **78%** | 101.8 / 100.5 | 131.6 | 14.2 | 225.9 |
| hivekin | **100%** | 92.2 / 86 | 148.2 | 20.2 | 356.2 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 14.5 | 12.1 | 4.4 | 2.4 | **100%** | 53.2 |
| human | 8.8 | 5.4 | 4.5 | 3.3 | **100%** | 76.7 |
| wandering | 6.7 | 4.8 | 2.9 | 1.9 | **67%** | 116.9 |
| unbound | 7.0 | 4.9 | 2.4 | 2.1 | **56%** | 132.2 |
| hivekin | 10.8 | 9.3 | 2.8 | 1.6 | **89%** | 99.3 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.7 / 54.5 | 184.7 |
| human | 100% | **100%** | 45.1 / 42 | 195.3 |
| wandering | 72% | **67%** | 128.8 / 122.5 | 110.8 |
| unbound | 78% | **50%** | 158.3 / 182 | 80.0 |
| hivekin | 100% | **61%** | 133.1 / 137 | 106.0 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 33 | 16 | 17 | 8062 | 1.8 attempts |
| a soldier (136) | 519 | 290 | 229 | 32151 | 28.8 attempts |

## what the agent abroad did with its turns

One rung per turn, one agent abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 6 | 0.3 | 0% |
| **bought a town** | 33 | 1.8 | 1% |
| **turned a soldier** | 519 | 28.8 | 10% |
| incited a town | 75 | 4.2 | 1% |
| asked around | 72 | 4.0 | 1% |
| read a town | 334 | 18.6 | 7% |
| could not get there | 927 | 51.5 | 18% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 3139 | 174.4 | 61% |
| **all of them** | **5105** | **283.6** | |

Of the walking turns, **24** (1.3 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 365 | 39% |
| a free tile, but `routeTo` found no way | 562 | 61% |
| **`turnStuck`, which must be their sum** | **927** | sums |
| — of those, the town was on another landmass | 550 | 59% |
| — of those, it was on ours and the path was blocked | 12 | 1% |

Of those stuck turns, **861** (93%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 2773 times. The towns it could not reach averaged **13.7 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **14844** | 100% |
| orc | spy | 0 | 12666 | 1161 | **1017** | 47% |
| orc | unseen-agent | 0 | 6547 | 517 | **7780** | 94% |
| orc | exorcist | 4932 | 535 | 106 | **9271** | 99% |
| orc | reform-doorway | 14844 | 0 | 0 | **0** | 0% |
| orc | reform-site | 14844 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18512** | 100% |
| human | spy | 0 | 17078 | 425 | **1009** | 70% |
| human | unseen-agent | 0 | 11842 | 962 | **5708** | 86% |
| human | exorcist | 6161 | 4426 | 594 | **7331** | 93% |
| human | reform-doorway | 18512 | 0 | 0 | **0** | 0% |
| human | reform-site | 18512 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **9833** | 100% |
| wandering | spy | 0 | 7095 | 515 | **2223** | 81% |
| wandering | unseen-agent | 0 | 4682 | 253 | **4898** | 95% |
| wandering | exorcist | 2211 | 6171 | 739 | **712** | 49% |
| wandering | reform-doorway | 9833 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 9833 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9201** | 100% |
| unbound | spy | 0 | 6893 | 343 | **1965** | 85% |
| unbound | unseen-agent | 0 | 3197 | 94 | **5910** | 98% |
| unbound | exorcist | 9201 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 3839 | 882 | **4480** | 84% |
| unbound | reform-site | 0 | 6574 | 1890 | **737** | 28% |
| hivekin | burrower | 0 | 5094 | 902 | **2953** | 77% |
| hivekin | spy | 0 | 5184 | 1723 | **2042** | 54% |
| hivekin | unseen-agent | 0 | 4037 | 164 | **4748** | 97% |
| hivekin | exorcist | 2730 | 897 | 123 | **5199** | 98% |
| hivekin | reform-doorway | 8949 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8949 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 16.1 | 199.9 |
| orc | gone | 3 | 100% | 6.7 | 147.0 |
| human | survived | 17 | 100% | 9.1 | 569.8 |
| human | gone | 1 | 100% | 3.0 | 361.0 |
| wandering | survived | 11 | 100% | 9.5 | 493.0 |
| wandering | gone | 7 | 29% | 2.1 | 127.3 |
| unbound | survived | 11 | 100% | 11.4 | 275.5 |
| unbound | gone | 7 | 43% | 0.1 | 147.9 |
| hivekin | survived | 16 | 100% | 11.5 | 340.2 |
| hivekin | gone | 2 | 100% | 5.5 | 484.0 |

