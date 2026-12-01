# why the hoarding sides field one agent, tuned (18 games), **with `SPY.aiListAt` at 10**

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 66.4 / 70 | 180.0 | 26.6 | 102.1 |
| human | **100%** | 72.7 / 68 | 173.8 | 30.0 | 421.9 |
| unbound | **72%** | 128.3 / 126 | 121.1 | 17.7 | 490.8 |
| wandering | **61%** | 133.4 / 132 | 121.3 | 17.5 | 621.8 |
| hivekin | **83%** | 132.3 / 116 | 115.1 | 20.1 | 401.3 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 11.5 | 9.4 | 4.2 | 2.1 | **100%** | 74.3 |
| human | 10.6 | 7.3 | 4.4 | 3.2 | **100%** | 86.7 |
| unbound | 3.8 | 2.2 | 1.9 | 1.6 | **44%** | 149.5 |
| wandering | 3.7 | 2.0 | 2.2 | 1.7 | **44%** | 151.0 |
| hivekin | 5.3 | 3.8 | 1.9 | 1.6 | **50%** | 117.7 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 82.1 / 85 | 164.3 |
| human | 100% | **100%** | 82.8 / 77.5 | 163.6 |
| unbound | 72% | **67%** | 144.5 / 134.5 | 106.9 |
| wandering | 61% | **56%** | 138.2 / 134.5 | 115.8 |
| hivekin | 83% | **72%** | 143.5 / 136 | 99.7 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 35 | 15 | 20 | 9477 | 1.9 attempts |
| a soldier (136) | 468 | 260 | 208 | 29519 | 26.0 attempts |

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **15579** | 100% |
| orc | spy | 0 | 11597 | 699 | **3283** | 82% |
| orc | unseen-agent | 0 | 7371 | 623 | **7585** | 92% |
| orc | exorcist | 5542 | 762 | 100 | **9175** | 99% |
| orc | reform-doorway | 15579 | 0 | 0 | **0** | 0% |
| orc | reform-site | 15579 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18210** | 100% |
| human | spy | 0 | 13943 | 430 | **3837** | 90% |
| human | unseen-agent | 0 | 12415 | 1048 | **4747** | 82% |
| human | exorcist | 6096 | 3821 | 487 | **7806** | 94% |
| human | reform-doorway | 18210 | 0 | 0 | **0** | 0% |
| human | reform-site | 18210 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **9967** | 100% |
| unbound | spy | 0 | 5969 | 244 | **3754** | 94% |
| unbound | unseen-agent | 0 | 5074 | 167 | **4726** | 97% |
| unbound | exorcist | 9967 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 5314 | 1241 | **3412** | 73% |
| unbound | reform-site | 0 | 7088 | 2243 | **636** | 22% |
| wandering | burrower | 0 | 0 | 0 | **10210** | 100% |
| wandering | spy | 0 | 5631 | 306 | **4273** | 93% |
| wandering | unseen-agent | 0 | 7438 | 97 | **2675** | 97% |
| wandering | exorcist | 2221 | 6247 | 1127 | **615** | 35% |
| wandering | reform-doorway | 10210 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10210 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4986 | 741 | **2333** | 76% |
| hivekin | spy | 0 | 4124 | 723 | **3213** | 82% |
| hivekin | unseen-agent | 0 | 4824 | 131 | **3105** | 96% |
| hivekin | exorcist | 2350 | 1332 | 163 | **4215** | 96% |
| hivekin | reform-doorway | 8060 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8060 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 13 | 100% | 10.6 | 96.4 |
| orc | gone | 5 | 100% | 13.8 | 117.0 |
| human | survived | 17 | 100% | 10.6 | 434.1 |
| human | gone | 1 | 100% | 9.0 | 215.0 |
| unbound | survived | 10 | 100% | 5.9 | 691.0 |
| unbound | gone | 8 | 38% | 1.1 | 240.5 |
| wandering | survived | 11 | 91% | 5.5 | 965.8 |
| wandering | gone | 7 | 14% | 0.9 | 81.3 |
| hivekin | survived | 15 | 87% | 6.0 | 416.7 |
| hivekin | gone | 3 | 67% | 2.0 | 324.7 |

