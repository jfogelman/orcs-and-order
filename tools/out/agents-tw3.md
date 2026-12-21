# why the hoarding sides field one agent, tuned (18 games)

*18 games, tuned seeds — measured 2026-12-16 16:32 UTC at `25c7400` + uncommitted changes on `probe/travel-and-memory`.*

*True as of that commit and no later. Before quoting these figures, run `git log 25c7400..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 219.0 | 30.1 | 268.3 |
| human | **100%** | 41.1 / 38.5 | 216.2 | 29.0 | 654.2 |
| unbound | **89%** | 89.1 / 82.5 | 168.2 | 18.8 | 549.1 |
| wandering | **67%** | 100.9 / 97.5 | 154.3 | 17.4 | 344.6 |
| hivekin | **89%** | 90.7 / 92.5 | 166.2 | 19.2 | 319.9 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 19.4 | 16.7 | 4.5 | 2.7 | **100%** | 49.8 |
| human | 17.7 | 14.7 | 5.1 | 3.0 | **100%** | 78.6 |
| unbound | 8.2 | 6.3 | 3.0 | 1.9 | **61%** | 106.5 |
| wandering | 8.6 | 6.9 | 2.7 | 1.6 | **50%** | 112.2 |
| hivekin | 9.4 | 8.2 | 2.6 | 1.2 | **67%** | 111.3 |

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 8.2 | 5.9 | 1.4 |
| human | 7.1 | 4.6 | 1.5 |
| unbound | 1.8 | 1.6 | 1.1 |
| wandering | 2.6 | 2.4 | 1.1 |
| hivekin | 2.3 | 1.8 | 1.3 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.4 / 59 | 200.8 |
| human | 100% | **100%** | 52.2 / 49 | 205.0 |
| unbound | 89% | **67%** | 139.8 / 133 | 118.9 |
| wandering | 67% | **67%** | 132.5 / 128 | 122.7 |
| hivekin | 89% | **67%** | 151.8 / 136.5 | 108.4 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 28 | 20 | 8 | 7022 | 1.6 attempts |
| a soldier (136) | 637 | 361 | 276 | 39780 | 35.4 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 5 | 0.3 | 0% |
| **bought a town** | 28 | 1.6 | 0% |
| **turned a soldier** | 637 | 35.4 | 6% |
| incited a town | 100 | 5.6 | 1% |
| asked around | 102 | 5.7 | 1% |
| read a town | 517 | 28.7 | 5% |
| could not get there | 3858 | 214.3 | 39% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 4636 | 257.6 | 47% |
| **all of them** | **9883** | **549.1** | |

Of the walking turns, **325** (18.1 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 274 | 7% |
| a free tile, but `routeTo` found no way | 3584 | 93% |
| **`turnStuck`, which must be their sum** | **3858** | sums |
| — of those, the town was on another landmass | 3539 | 92% |
| — of those, it was on ours and the path was blocked | 45 | 1% |

Of those stuck turns, **3690** (96%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 6394 times. The towns it could not reach averaged **16.1 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **18213** | 100% |
| orc | spy | 0 | 15818 | 1230 | **1165** | 49% |
| orc | unseen-agent | 0 | 8638 | 625 | **8950** | 93% |
| orc | exorcist | 7059 | 902 | 89 | **10163** | 99% |
| orc | reform-doorway | 18213 | 0 | 0 | **0** | 0% |
| orc | reform-site | 18213 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 6 | 0 | **19035** | 100% |
| human | spy | 0 | 16654 | 1121 | **1266** | 53% |
| human | unseen-agent | 0 | 11121 | 1257 | **6663** | 84% |
| human | exorcist | 6489 | 3476 | 409 | **8667** | 95% |
| human | reform-doorway | 19041 | 0 | 0 | **0** | 0% |
| human | reform-site | 19041 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10074** | 100% |
| unbound | spy | 0 | 7852 | 687 | **1535** | 69% |
| unbound | unseen-agent | 0 | 4114 | 233 | **5727** | 96% |
| unbound | exorcist | 10074 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 5326 | 1264 | **3484** | 73% |
| unbound | reform-site | 0 | 7091 | 2469 | **514** | 17% |
| wandering | burrower | 0 | 0 | 0 | **10019** | 100% |
| wandering | spy | 0 | 7671 | 637 | **1711** | 73% |
| wandering | unseen-agent | 0 | 5043 | 189 | **4787** | 96% |
| wandering | exorcist | 3235 | 5204 | 1086 | **494** | 31% |
| wandering | reform-doorway | 10019 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10019 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4482 | 940 | **2684** | 74% |
| hivekin | spy | 0 | 4583 | 1830 | **1693** | 48% |
| hivekin | unseen-agent | 0 | 4005 | 143 | **3958** | 97% |
| hivekin | exorcist | 2707 | 998 | 146 | **4255** | 97% |
| hivekin | reform-doorway | 8106 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8106 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 19.0 | 292.0 |
| orc | gone | 3 | 100% | 21.3 | 149.7 |
| human | survived | 14 | 100% | 17.1 | 746.5 |
| human | gone | 4 | 100% | 19.8 | 331.3 |
| unbound | survived | 9 | 100% | 13.2 | 855.4 |
| unbound | gone | 9 | 78% | 3.2 | 242.8 |
| wandering | survived | 10 | 100% | 13.8 | 538.4 |
| wandering | gone | 8 | 25% | 2.0 | 102.3 |
| hivekin | survived | 17 | 94% | 10.0 | 330.5 |
| hivekin | gone | 1 | 0% | 0.0 | 140.0 |

