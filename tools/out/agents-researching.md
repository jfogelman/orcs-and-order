# why the hoarding sides field one agent, tuned (18 games), **with `SPY.aiResearches` on**

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **94%** | 66.3 / 65 | 191.8 | 28.4 | 209.9 |
| human | **94%** | 62.4 / 55 | 193.5 | 28.9 | 573.9 |
| unbound | **78%** | 101.1 / 87.5 | 150.4 | 19.2 | 532.2 |
| wandering | **61%** | 118.0 / 99 | 146.7 | 18.4 | 425.0 |
| hivekin | **72%** | 110.2 / 105 | 141.5 | 19.1 | 389.3 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 11.8 | 9.4 | 3.9 | 2.3 | **94%** | 74.7 |
| human | 10.6 | 7.7 | 4.4 | 2.9 | **94%** | 80.8 |
| unbound | 7.2 | 4.7 | 3.1 | 2.6 | **50%** | 122.4 |
| wandering | 6.9 | 5.2 | 3.1 | 1.7 | **44%** | 134.8 |
| hivekin | 7.3 | 5.9 | 2.1 | 1.3 | **50%** | 116.7 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 94% | **89%** | 138.2 / 143 | 127.9 |
| human | 94% | **94%** | 101.4 / 97 | 154.5 |
| unbound | 78% | **50%** | 214.8 / 226 | 49.9 |
| wandering | 61% | **56%** | 172.1 / 165.5 | 93.7 |
| hivekin | 72% | **44%** | 192.3 / 189.5 | 67.1 |

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **17471** | 100% |
| orc | spy | 0 | 12750 | 642 | **4079** | 86% |
| orc | unseen-agent | 0 | 9854 | 486 | **7131** | 94% |
| orc | exorcist | 6240 | 1210 | 124 | **9897** | 99% |
| orc | reform-doorway | 17471 | 0 | 0 | **0** | 0% |
| orc | reform-site | 17471 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18390** | 100% |
| human | spy | 0 | 13825 | 483 | **4082** | 89% |
| human | unseen-agent | 0 | 12648 | 1050 | **4692** | 82% |
| human | exorcist | 5052 | 4180 | 339 | **8819** | 96% |
| human | reform-doorway | 18390 | 0 | 0 | **0** | 0% |
| human | reform-site | 18390 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **11716** | 100% |
| unbound | spy | 0 | 8675 | 306 | **2735** | 90% |
| unbound | unseen-agent | 0 | 4468 | 119 | **7129** | 98% |
| unbound | exorcist | 11716 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 6828 | 1186 | **3702** | 76% |
| unbound | reform-site | 0 | 7536 | 3361 | **819** | 20% |
| wandering | burrower | 0 | 0 | 0 | **10614** | 100% |
| wandering | spy | 0 | 7334 | 438 | **2842** | 87% |
| wandering | unseen-agent | 0 | 6736 | 186 | **3692** | 95% |
| wandering | exorcist | 1540 | 7640 | 891 | **543** | 38% |
| wandering | reform-doorway | 10614 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10614 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4624 | 895 | **2311** | 72% |
| hivekin | spy | 0 | 3906 | 1109 | **2815** | 72% |
| hivekin | unseen-agent | 0 | 4450 | 332 | **3048** | 90% |
| hivekin | exorcist | 1958 | 1843 | 245 | **3784** | 94% |
| hivekin | reform-doorway | 7830 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7830 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 93% | 12.5 | 195.3 |
| orc | gone | 3 | 100% | 8.3 | 283.0 |
| human | survived | 15 | 93% | 10.8 | 599.6 |
| human | gone | 3 | 100% | 9.3 | 445.3 |
| unbound | survived | 12 | 100% | 9.9 | 701.1 |
| unbound | gone | 6 | 33% | 1.8 | 194.5 |
| wandering | survived | 11 | 100% | 11.3 | 666.3 |
| wandering | gone | 7 | 0% | 0.0 | 45.9 |
| hivekin | survived | 13 | 92% | 8.5 | 492.5 |
| hivekin | gone | 5 | 20% | 4.2 | 121.0 |

