# why the hoarding sides field one agent, held-out (18 games)

*18 games, held-out seeds — measured 2026-12-16 16:43 UTC at `25c7400` + uncommitted changes on `probe/travel-and-memory`.*

*True as of that commit and no later. Before quoting these figures, run `git log 25c7400..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 39.3 / 36.5 | 217.4 | 28.3 | 129.4 |
| human | **100%** | 36.4 / 34 | 220.3 | 29.2 | 390.1 |
| wandering | **83%** | 104.0 / 103 | 145.9 | 21.1 | 295.0 |
| unbound | **78%** | 97.8 / 99 | 154.1 | 15.4 | 192.9 |
| hivekin | **94%** | 90.8 / 91 | 165.7 | 21.1 | 377.4 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 24.1 | 21.8 | 4.9 | 2.2 | **100%** | 51.4 |
| human | 16.4 | 13.2 | 4.9 | 3.3 | **94%** | 80.8 |
| wandering | 12.1 | 10.1 | 3.5 | 2.0 | **83%** | 118.5 |
| unbound | 13.4 | 11.1 | 3.1 | 2.3 | **72%** | 121.7 |
| hivekin | 16.9 | 16.0 | 2.8 | 0.9 | **89%** | 104.9 |

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 11.7 | 6.2 | 1.9 |
| human | 6.8 | 3.9 | 1.7 |
| wandering | 3.2 | 2.2 | 1.4 |
| unbound | 5.1 | 2.5 | 2.0 |
| hivekin | 5.1 | 2.5 | 2.0 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 55.4 / 54 | 201.3 |
| human | 100% | **100%** | 45.0 / 42 | 211.7 |
| wandering | 83% | **78%** | 128.6 / 125 | 125.0 |
| unbound | 78% | **50%** | 160.4 / 143 | 94.8 |
| hivekin | 94% | **72%** | 147.5 / 137 | 109.9 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 44 | 27 | 17 | 9855 | 2.4 attempts |
| a soldier (136) | 647 | 354 | 293 | 39270 | 35.9 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 8 | 0.4 | 0% |
| **bought a town** | 44 | 2.4 | 0% |
| **turned a soldier** | 647 | 35.9 | 7% |
| incited a town | 173 | 9.6 | 2% |
| asked around | 138 | 7.7 | 2% |
| read a town | 755 | 41.9 | 8% |
| could not get there | 1548 | 86.0 | 17% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 5864 | 325.8 | 64% |
| **all of them** | **9177** | **509.8** | |

Of the walking turns, **593** (32.9 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 394 | 25% |
| a free tile, but `routeTo` found no way | 1154 | 75% |
| **`turnStuck`, which must be their sum** | **1548** | sums |
| — of those, the town was on another landmass | 1115 | 72% |
| — of those, it was on ours and the path was blocked | 39 | 3% |

Of those stuck turns, **1463** (95%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 4865 times. The towns it could not reach averaged **13.6 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16240** | 100% |
| orc | spy | 0 | 13903 | 1333 | **1004** | 43% |
| orc | unseen-agent | 0 | 7127 | 735 | **8378** | 92% |
| orc | exorcist | 5085 | 678 | 66 | **10411** | 99% |
| orc | reform-doorway | 16240 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16240 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **20551** | 100% |
| human | spy | 0 | 18793 | 749 | **1009** | 57% |
| human | unseen-agent | 0 | 13406 | 1436 | **5709** | 80% |
| human | exorcist | 6302 | 6384 | 451 | **7414** | 94% |
| human | reform-doorway | 20551 | 0 | 0 | **0** | 0% |
| human | reform-site | 20551 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **11618** | 100% |
| wandering | spy | 0 | 8222 | 1002 | **2394** | 70% |
| wandering | unseen-agent | 0 | 6159 | 468 | **4991** | 91% |
| wandering | exorcist | 3254 | 6321 | 1179 | **864** | 42% |
| wandering | reform-doorway | 11618 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 11618 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **11073** | 100% |
| unbound | spy | 0 | 8508 | 638 | **1927** | 75% |
| unbound | unseen-agent | 0 | 3457 | 105 | **7511** | 99% |
| unbound | exorcist | 11073 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4415 | 1390 | **5268** | 79% |
| unbound | reform-site | 0 | 7634 | 2711 | **728** | 21% |
| hivekin | burrower | 0 | 4625 | 1118 | **3121** | 74% |
| hivekin | spy | 0 | 3860 | 2907 | **2097** | 42% |
| hivekin | unseen-agent | 0 | 5283 | 244 | **3337** | 93% |
| hivekin | exorcist | 2562 | 854 | 255 | **5193** | 95% |
| hivekin | reform-doorway | 8864 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8864 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 24.9 | 138.3 |
| orc | gone | 3 | 100% | 20.0 | 85.0 |
| human | survived | 17 | 100% | 17.3 | 396.4 |
| human | gone | 1 | 100% | 2.0 | 283.0 |
| wandering | survived | 12 | 100% | 14.9 | 363.7 |
| wandering | gone | 6 | 50% | 6.3 | 157.7 |
| unbound | survived | 12 | 100% | 19.7 | 218.6 |
| unbound | gone | 6 | 33% | 0.8 | 141.7 |
| hivekin | survived | 15 | 93% | 17.8 | 361.3 |
| hivekin | gone | 3 | 100% | 12.3 | 457.7 |

