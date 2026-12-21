# why the hoarding sides field one agent, tuned (18 games), **with `SPY.reachableWants` on**

*18 games, tuned seeds — measured 2026-12-16 16:04 UTC at `08b6412` + uncommitted changes on `feat/agent-crossings`.*

*True as of that commit and no later. Before quoting these figures, run `git log 08b6412..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 208.8 | 28.8 | 205.5 |
| human | **100%** | 41.1 / 38.5 | 205.9 | 27.8 | 507.2 |
| unbound | **89%** | 87.9 / 82.5 | 158.5 | 18.0 | 456.9 |
| wandering | **67%** | 100.9 / 97.5 | 143.3 | 17.3 | 415.8 |
| hivekin | **89%** | 90.4 / 92.5 | 154.9 | 19.1 | 418.9 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 16.4 | 14.2 | 4.8 | 2.3 | **100%** | 49.8 |
| human | 17.7 | 14.6 | 4.8 | 3.1 | **100%** | 78.3 |
| unbound | 8.3 | 6.4 | 2.8 | 1.8 | **61%** | 104.4 |
| wandering | 9.8 | 8.2 | 2.7 | 1.6 | **44%** | 108.5 |
| hivekin | 8.1 | 6.9 | 2.3 | 1.2 | **56%** | 101.8 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.4 / 59 | 190.6 |
| human | 100% | **100%** | 52.2 / 49 | 194.8 |
| unbound | 89% | **56%** | 129.6 / 130 | 119.2 |
| wandering | 67% | **67%** | 133.1 / 128.5 | 111.2 |
| hivekin | 89% | **61%** | 146.5 / 138 | 110.2 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 22 | 13 | 9 | 6002 | 1.2 attempts |
| a soldier (136) | 626 | 360 | 266 | 37245 | 34.8 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 4 | 0.2 | 0% |
| **bought a town** | 22 | 1.2 | 0% |
| **turned a soldier** | 626 | 34.8 | 7% |
| incited a town | 111 | 6.2 | 1% |
| asked around | 90 | 5.0 | 1% |
| read a town | 433 | 24.1 | 5% |
| could not get there | 325 | 18.1 | 4% |
| nowhere to go | 3113 | 172.9 | 34% |
| walked | 4470 | 248.3 | 49% |
| **all of them** | **9194** | **510.8** | |

Of the walking turns, **74** (4.1 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 282 | 87% |
| a free tile, but `routeTo` found no way | 43 | 13% |
| **`turnStuck`, which must be their sum** | **325** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 43 | 13% |

Of those stuck turns, **298** (92%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 2939 times. The towns it could not reach averaged **17.0 tiles** away.

Of the **3113** turns with nowhere to go, **0** (0%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## and the ones that went to sea

Section 209, `SPY.crosses`. The same `turnNoTarget` denominator: these are idle turns the agent spent getting itself across water instead, asked before the home watch because 208 priced the home watch at nothing.

| | turns | share of idle |
|---|---|---|
| something across the water was worth it | 0 | 0% |
| — walked to a hull, or stood by for one | 0 | 0% |
| — asked, but no hull is built yet | 0 | 0% |
| — stood down for a settler or another agent | 0 | 0% |


**Hulls the yards were asked for: 612, of which 457 with somebody waiting on a shore.** This is the bill, and read it arm against arm rather than on its own -- settlers and a blind coastline ask for carriers too, and an agent cannot be told from a settler in this number. A rise between arms is what the lever cost in hammers, at 35 to 40 shields a hull.

**Put ashore on another landmass: 0.** That is the number this section lives or dies by, and the one 199 did not ask for -- it read a destination without reading whether anybody arrived. A large `asked` with a small `landed` is an agent that spends its life on a beach, which is worse than the standing still it replaced; the three rows above say which of the three ways that happened.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16635** | 100% |
| orc | spy | 0 | 14267 | 1203 | **1165** | 49% |
| orc | unseen-agent | 0 | 7869 | 511 | **8255** | 94% |
| orc | exorcist | 6010 | 1043 | 59 | **9523** | 99% |
| orc | reform-doorway | 16635 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16635 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18593** | 100% |
| human | spy | 0 | 16190 | 1137 | **1266** | 53% |
| human | unseen-agent | 0 | 10841 | 1023 | **6729** | 87% |
| human | exorcist | 5984 | 3270 | 407 | **8932** | 96% |
| human | reform-doorway | 18593 | 0 | 0 | **0** | 0% |
| human | reform-site | 18593 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9823** | 100% |
| unbound | spy | 0 | 7496 | 801 | **1526** | 66% |
| unbound | unseen-agent | 0 | 3577 | 124 | **6122** | 98% |
| unbound | exorcist | 9823 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4902 | 1287 | **3634** | 74% |
| unbound | reform-site | 0 | 6797 | 2518 | **508** | 17% |
| wandering | burrower | 0 | 0 | 0 | **10434** | 100% |
| wandering | spy | 0 | 7939 | 757 | **1738** | 70% |
| wandering | unseen-agent | 0 | 4785 | 125 | **5524** | 98% |
| wandering | exorcist | 3126 | 5673 | 1143 | **492** | 30% |
| wandering | reform-doorway | 10434 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10434 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4779 | 848 | **2548** | 75% |
| hivekin | spy | 0 | 4763 | 1725 | **1687** | 49% |
| hivekin | unseen-agent | 0 | 4059 | 138 | **3978** | 97% |
| hivekin | exorcist | 2587 | 1313 | 214 | **4061** | 95% |
| hivekin | reform-doorway | 8175 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8175 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 17.0 | 229.3 |
| orc | gone | 3 | 100% | 13.7 | 86.7 |
| human | survived | 15 | 100% | 17.5 | 585.5 |
| human | gone | 3 | 100% | 18.7 | 115.7 |
| unbound | survived | 10 | 100% | 12.1 | 648.0 |
| unbound | gone | 8 | 75% | 3.5 | 218.1 |
| wandering | survived | 11 | 100% | 16.0 | 610.9 |
| wandering | gone | 7 | 14% | 0.1 | 109.3 |
| hivekin | survived | 18 | 89% | 8.1 | 418.9 |

