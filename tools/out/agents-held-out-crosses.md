# why the hoarding sides field one agent, held-out (18 games)

*18 games, held-out seeds — measured 2026-12-16 16:04 UTC at `08b6412` + uncommitted changes on `feat/agent-crossings`.*

*True as of that commit and no later. Before quoting these figures, run `git log 08b6412..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.3 / 36.5 | 214.3 | 27.9 | 119.4 |
| human | **100%** | 36.4 / 34 | 217.1 | 29.3 | 460.0 |
| wandering | **89%** | 110.1 / 105.5 | 137.6 | 21.9 | 192.2 |
| unbound | **78%** | 99.0 / 99 | 152.4 | 15.1 | 150.6 |
| hivekin | **94%** | 91.2 / 89 | 161.6 | 21.1 | 303.4 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 23.5 | 21.1 | 5.3 | 2.4 | **100%** | 52.1 |
| human | 17.4 | 14.0 | 5.3 | 3.4 | **94%** | 82.1 |
| wandering | 13.6 | 11.6 | 3.7 | 2.0 | **78%** | 119.2 |
| unbound | 12.8 | 11.1 | 2.7 | 1.8 | **72%** | 119.8 |
| hivekin | 15.2 | 13.9 | 3.0 | 1.2 | **94%** | 104.7 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.4 / 54 | 198.1 |
| human | 100% | **100%** | 45.0 / 42 | 208.6 |
| wandering | 89% | **78%** | 135.6 / 125.5 | 120.4 |
| unbound | 78% | **39%** | 149.0 / 135 | 118.9 |
| hivekin | 94% | **67%** | 141.9 / 137.5 | 105.7 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 31 | 15 | 16 | 7458 | 1.7 attempts |
| a soldier (136) | 713 | 394 | 319 | 43417 | 39.6 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 5 | 0.3 | 0% |
| **bought a town** | 31 | 1.7 | 0% |
| **turned a soldier** | 713 | 39.6 | 9% |
| incited a town | 148 | 8.2 | 2% |
| asked around | 137 | 7.6 | 2% |
| read a town | 545 | 30.3 | 7% |
| could not get there | 320 | 17.8 | 4% |
| nowhere to go | 514 | 28.6 | 7% |
| walked | 5391 | 299.5 | 69% |
| **all of them** | **7804** | **433.6** | |

Of the walking turns, **39** (2.2 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 290 | 91% |
| a free tile, but `routeTo` found no way | 30 | 9% |
| **`turnStuck`, which must be their sum** | **320** | sums |
| — of those, the town was on another landmass | 0 | 0% |
| — of those, it was on ours and the path was blocked | 30 | 9% |

Of those stuck turns, **279** (87%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 3210 times. The towns it could not reach averaged **12.5 tiles** away.

Of the **514** turns with nowhere to go, **0** (0%) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## and the ones that went to sea

Section 209, `SPY.crosses`. The same `turnNoTarget` denominator: these are idle turns the agent spent getting itself across water instead, asked before the home watch because 208 priced the home watch at nothing.

| | turns | share of idle |
|---|---|---|
| something across the water was worth it | 514 | 100% |
| — walked to a hull, or stood by for one | 280 | 54% |
| — asked, but no hull is built yet | 91 | 18% |
| — stood down for a settler or another agent | 143 | 28% |


**Hulls the yards were asked for: 301, of which 277 with somebody waiting on a shore.** This is the bill, and read it arm against arm rather than on its own -- settlers and a blind coastline ask for carriers too, and an agent cannot be told from a settler in this number. A rise between arms is what the lever cost in hammers, at 35 to 40 shields a hull.

**Put ashore on another landmass: 30.** That is the number this section lives or dies by, and the one 199 did not ask for -- it read a destination without reading whether anybody arrived. A large `asked` with a small `landed` is an agent that spends its life on a beach, which is worse than the standing still it replaced; the three rows above say which of the three ways that happened.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16455** | 100% |
| orc | spy | 0 | 14035 | 1416 | **1004** | 41% |
| orc | unseen-agent | 0 | 7011 | 689 | **8755** | 93% |
| orc | exorcist | 5386 | 535 | 48 | **10486** | 100% |
| orc | reform-doorway | 16455 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16455 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **20560** | 100% |
| human | spy | 0 | 18734 | 817 | **1009** | 55% |
| human | unseen-agent | 0 | 13321 | 1446 | **5793** | 80% |
| human | exorcist | 6534 | 5995 | 580 | **7451** | 93% |
| human | reform-doorway | 20560 | 0 | 0 | **0** | 0% |
| human | reform-site | 20560 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **11329** | 100% |
| wandering | spy | 0 | 8140 | 907 | **2282** | 72% |
| wandering | unseen-agent | 0 | 5899 | 449 | **4981** | 92% |
| wandering | exorcist | 3117 | 6293 | 1143 | **776** | 40% |
| wandering | reform-doorway | 11329 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 11329 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10456** | 100% |
| unbound | spy | 0 | 7995 | 502 | **1959** | 80% |
| unbound | unseen-agent | 0 | 3642 | 91 | **6723** | 99% |
| unbound | exorcist | 10456 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4242 | 1133 | **5081** | 82% |
| unbound | reform-site | 0 | 7888 | 1886 | **682** | 27% |
| hivekin | burrower | 0 | 4495 | 907 | **3081** | 77% |
| hivekin | spy | 0 | 4097 | 2251 | **2135** | 49% |
| hivekin | unseen-agent | 0 | 4652 | 161 | **3670** | 96% |
| hivekin | exorcist | 2893 | 1014 | 87 | **4489** | 98% |
| hivekin | reform-doorway | 8483 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8483 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 100% | 23.9 | 117.1 |
| orc | gone | 2 | 100% | 20.0 | 138.0 |
| human | survived | 17 | 100% | 18.3 | 470.4 |
| human | gone | 1 | 100% | 2.0 | 283.0 |
| wandering | survived | 13 | 100% | 16.4 | 219.3 |
| wandering | gone | 5 | 60% | 6.4 | 121.8 |
| unbound | survived | 10 | 100% | 20.1 | 181.6 |
| unbound | gone | 8 | 50% | 3.8 | 111.9 |
| hivekin | survived | 13 | 100% | 19.4 | 316.5 |
| hivekin | gone | 5 | 80% | 4.2 | 269.6 |

