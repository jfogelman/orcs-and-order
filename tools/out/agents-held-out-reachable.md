# why the hoarding sides field one agent, held-out (18 games), **with `SPY.reachableWants` on**

*18 games, held-out seeds — measured 2026-12-16 16:04 UTC at `08b6412` + uncommitted changes on `feat/agent-crossings`.*

*True as of that commit and no later. Before quoting these figures, run `git log 08b6412..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.3 / 36.5 | 217.8 | 28.4 | 112.4 |
| human | **100%** | 36.4 / 34 | 220.6 | 29.3 | 442.7 |
| wandering | **89%** | 110.1 / 105.5 | 141.5 | 22.3 | 176.3 |
| unbound | **78%** | 99.1 / 99 | 156.8 | 15.4 | 168.3 |
| hivekin | **94%** | 91.6 / 89 | 164.8 | 20.8 | 271.3 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 23.7 | 21.0 | 5.2 | 2.7 | **100%** | 52.2 |
| human | 18.3 | 14.8 | 5.3 | 3.4 | **94%** | 81.6 |
| wandering | 14.3 | 12.3 | 3.7 | 2.1 | **72%** | 116.8 |
| unbound | 11.1 | 9.3 | 2.5 | 1.8 | **61%** | 116.9 |
| hivekin | 14.9 | 13.7 | 2.9 | 1.2 | **89%** | 105.3 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.4 / 54 | 201.6 |
| human | 100% | **100%** | 45.0 / 42 | 212.1 |
| wandering | 89% | **78%** | 135.6 / 125.5 | 124.9 |
| unbound | 78% | **44%** | 154.1 / 136.5 | 112.3 |
| hivekin | 94% | **67%** | 144.3 / 148.5 | 108.1 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 33 | 15 | 18 | 7705 | 1.8 attempts |
| a soldier (136) | 730 | 416 | 314 | 44154 | 40.6 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 3 | 0.2 | 0% |
| **bought a town** | 33 | 1.8 | 0% |
| **turned a soldier** | 730 | 40.6 | 9% |
| incited a town | 148 | 8.2 | 2% |
| asked around | 146 | 8.1 | 2% |
| read a town | 567 | 31.5 | 7% |
| could not get there | 345 | 19.2 | 4% |
| nowhere to go | 1052 | 58.4 | 12% |
| walked | 5520 | 306.7 | 65% |
| **all of them** | **8544** | **474.7** | |

Of the walking turns, **52** (2.9 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 301 | 87% |
| a free tile, but `routeTo` found no way | 44 | 13% |
| **`turnStuck`, which must be their sum** | **345** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 44 | 13% |

Of those stuck turns, **301** (87%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 3308 times. The towns it could not reach averaged **12.3 tiles** away.

Of the **1052** turns with nowhere to go, **0** (0%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## and the ones that went to sea

Section 209, `SPY.crosses`. The same `turnNoTarget` denominator: these are idle turns the agent spent getting itself across water instead, asked before the home watch because 208 priced the home watch at nothing.

| | turns | share of idle |
|---|---|---|
| something across the water was worth it | 0 | 0% |
| — walked to a hull, or stood by for one | 0 | 0% |
| — asked, but no hull is built yet | 0 | 0% |
| — stood down for a settler or another agent | 0 | 0% |


**Hulls the yards were asked for: 199, of which 174 with somebody waiting on a shore.** This is the bill, and read it arm against arm rather than on its own -- settlers and a blind coastline ask for carriers too, and an agent cannot be told from a settler in this number. A rise between arms is what the lever cost in hammers, at 35 to 40 shields a hull.

**Put ashore on another landmass: 0.** That is the number this section lives or dies by, and the one 199 did not ask for -- it read a destination without reading whether anybody arrived. A large `asked` with a small `landed` is an agent that spends its life on a beach, which is worse than the standing still it replaced; the three rows above say which of the three ways that happened.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16772** | 100% |
| orc | spy | 0 | 14374 | 1394 | **1004** | 42% |
| orc | unseen-agent | 0 | 7115 | 751 | **8906** | 92% |
| orc | exorcist | 5177 | 582 | 57 | **10956** | 99% |
| orc | reform-doorway | 16772 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16772 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **20736** | 100% |
| human | spy | 0 | 18873 | 854 | **1009** | 54% |
| human | unseen-agent | 0 | 13467 | 1484 | **5785** | 80% |
| human | exorcist | 6359 | 6430 | 489 | **7458** | 94% |
| human | reform-doorway | 20736 | 0 | 0 | **0** | 0% |
| human | reform-site | 20736 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **11979** | 100% |
| wandering | spy | 0 | 8795 | 901 | **2283** | 72% |
| wandering | unseen-agent | 0 | 6297 | 592 | **5090** | 90% |
| wandering | exorcist | 2918 | 6882 | 1403 | **776** | 36% |
| wandering | reform-doorway | 11979 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 11979 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10611** | 100% |
| unbound | spy | 0 | 8153 | 514 | **1944** | 79% |
| unbound | unseen-agent | 0 | 3528 | 98 | **6985** | 99% |
| unbound | exorcist | 10611 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4370 | 1205 | **5036** | 81% |
| unbound | reform-site | 0 | 7981 | 1948 | **682** | 26% |
| hivekin | burrower | 0 | 4529 | 913 | **3111** | 77% |
| hivekin | spy | 0 | 4184 | 2236 | **2133** | 49% |
| hivekin | unseen-agent | 0 | 4629 | 155 | **3769** | 96% |
| hivekin | exorcist | 2669 | 965 | 59 | **4860** | 99% |
| hivekin | reform-doorway | 8553 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8553 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 100% | 24.2 | 109.2 |
| orc | gone | 2 | 100% | 20.0 | 138.0 |
| human | survived | 17 | 100% | 19.2 | 452.1 |
| human | gone | 1 | 100% | 2.0 | 283.0 |
| wandering | survived | 15 | 100% | 16.9 | 199.3 |
| wandering | gone | 3 | 33% | 1.3 | 61.0 |
| unbound | survived | 11 | 100% | 15.5 | 215.4 |
| unbound | gone | 7 | 43% | 4.3 | 94.3 |
| hivekin | survived | 12 | 100% | 19.7 | 264.7 |
| hivekin | gone | 6 | 83% | 5.5 | 284.5 |

