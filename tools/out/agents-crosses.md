# why the hoarding sides field one agent, tuned (18 games)

*18 games, tuned seeds — measured 2026-12-16 16:04 UTC at `08b6412` + uncommitted changes on `feat/agent-crossings`.*

*True as of that commit and no later. Before quoting these figures, run `git log 08b6412..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 209.1 | 29.0 | 158.8 |
| human | **100%** | 41.1 / 38.5 | 206.3 | 27.6 | 569.9 |
| unbound | **89%** | 87.9 / 82.5 | 160.3 | 17.8 | 413.3 |
| wandering | **67%** | 100.9 / 97.5 | 142.3 | 16.7 | 191.9 |
| hivekin | **89%** | 90.4 / 92.5 | 155.6 | 18.9 | 310.8 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 18.4 | 15.7 | 5.1 | 2.7 | **100%** | 49.8 |
| human | 17.4 | 15.2 | 4.6 | 2.3 | **100%** | 83.3 |
| unbound | 10.3 | 8.6 | 3.1 | 1.8 | **83%** | 121.5 |
| wandering | 12.7 | 11.4 | 2.9 | 1.3 | **61%** | 111.3 |
| hivekin | 12.3 | 11.5 | 2.6 | 0.8 | **78%** | 112.3 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.4 / 59 | 190.9 |
| human | 100% | **100%** | 52.2 / 49 | 195.1 |
| unbound | 89% | **56%** | 129.7 / 130 | 120.9 |
| wandering | 67% | **67%** | 133.1 / 128 | 110.2 |
| hivekin | 89% | **61%** | 147.3 / 138 | 111.1 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 29 | 17 | 12 | 7636 | 1.6 attempts |
| a soldier (136) | 713 | 400 | 313 | 43398 | 39.6 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 3 | 0.2 | 0% |
| **bought a town** | 29 | 1.6 | 0% |
| **turned a soldier** | 713 | 39.6 | 9% |
| incited a town | 106 | 5.9 | 1% |
| asked around | 90 | 5.0 | 1% |
| read a town | 460 | 25.6 | 6% |
| could not get there | 147 | 8.2 | 2% |
| nowhere to go | 1529 | 84.9 | 20% |
| walked | 4546 | 252.6 | 60% |
| **all of them** | **7623** | **423.5** | |

Of the walking turns, **83** (4.6 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 100 | 68% |
| a free tile, but `routeTo` found no way | 47 | 32% |
| **`turnStuck`, which must be their sum** | **147** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 47 | 32% |

Of those stuck turns, **127** (86%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 2779 times. The towns it could not reach averaged **14.5 tiles** away.

Of the **1529** turns with nowhere to go, **0** (0%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## and the ones that went to sea

Section 209, `SPY.crosses`. The same `turnNoTarget` denominator: these are idle turns the agent spent getting itself across water instead, asked before the home watch because 208 priced the home watch at nothing.

| | turns | share of idle |
|---|---|---|
| something across the water was worth it | 1529 | 100% |
| — walked to a hull, or stood by for one | 750 | 49% |
| — asked, but no hull is built yet | 132 | 9% |
| — stood down for a settler or another agent | 647 | 42% |


**Hulls the yards were asked for: 603, of which 461 with somebody waiting on a shore.** This is the bill, and read it arm against arm rather than on its own -- settlers and a blind coastline ask for carriers too, and an agent cannot be told from a settler in this number. A rise between arms is what the lever cost in hammers, at 35 to 40 shields a hull.

**Put ashore on another landmass: 78.** That is the number this section lives or dies by, and the one 199 did not ask for -- it read a destination without reading whether anybody arrived. A large `asked` with a small `landed` is an agent that spends its life on a beach, which is worse than the standing still it replaced; the three rows above say which of the three ways that happened.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **17188** | 100% |
| orc | spy | 0 | 14809 | 1214 | **1165** | 49% |
| orc | unseen-agent | 0 | 7998 | 507 | **8683** | 94% |
| orc | exorcist | 6167 | 958 | 91 | **9972** | 99% |
| orc | reform-doorway | 17188 | 0 | 0 | **0** | 0% |
| orc | reform-site | 17188 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18001** | 100% |
| human | spy | 0 | 15608 | 1127 | **1266** | 53% |
| human | unseen-agent | 0 | 10195 | 1108 | **6698** | 86% |
| human | exorcist | 5424 | 3310 | 318 | **8949** | 97% |
| human | reform-doorway | 18001 | 0 | 0 | **0** | 0% |
| human | reform-site | 18001 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9920** | 100% |
| unbound | spy | 0 | 7538 | 856 | **1526** | 64% |
| unbound | unseen-agent | 0 | 3706 | 160 | **6054** | 97% |
| unbound | exorcist | 9920 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4693 | 1597 | **3630** | 69% |
| unbound | reform-site | 0 | 6713 | 2699 | **508** | 16% |
| wandering | burrower | 0 | 0 | 0 | **10018** | 100% |
| wandering | spy | 0 | 7421 | 859 | **1738** | 67% |
| wandering | unseen-agent | 0 | 4423 | 215 | **5380** | 96% |
| wandering | exorcist | 3050 | 5366 | 1110 | **492** | 31% |
| wandering | reform-doorway | 10018 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10018 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4770 | 945 | **2550** | 73% |
| hivekin | spy | 0 | 4517 | 2061 | **1687** | 45% |
| hivekin | unseen-agent | 0 | 4312 | 192 | **3761** | 95% |
| hivekin | exorcist | 2665 | 1179 | 278 | **4143** | 94% |
| hivekin | reform-doorway | 8265 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8265 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 18.3 | 178.2 |
| orc | gone | 3 | 100% | 19.0 | 62.0 |
| human | survived | 14 | 100% | 17.9 | 680.5 |
| human | gone | 4 | 100% | 16.0 | 183.0 |
| unbound | survived | 10 | 100% | 15.8 | 568.6 |
| unbound | gone | 8 | 75% | 3.5 | 219.1 |
| wandering | survived | 11 | 100% | 20.7 | 244.5 |
| wandering | gone | 7 | 14% | 0.1 | 109.3 |
| hivekin | survived | 18 | 89% | 12.3 | 310.8 |

