# why the hoarding sides field one agent, held-out (18 games)

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **94%** | 131.0 / 129 | 113.4 | 25.6 | 101.9 |
| human | **100%** | 80.3 / 79.5 | 162.5 | 31.6 | 541.4 |
| wandering | **67%** | 156.3 / 151.5 | 85.7 | 21.1 | 232.2 |
| unbound | **22%** | 185.8 / 190 | 65.5 | 14.8 | 271.2 |
| hivekin | **50%** | 183.2 / 184 | 65.0 | 21.4 | 464.4 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 12.3 | 10.4 | 4.1 | 1.9 | **94%** | 135.5 |
| human | 10.6 | 6.8 | 5.3 | 3.8 | **94%** | 96.2 |
| wandering | 5.6 | 3.2 | 3.0 | 2.4 | **56%** | 160.0 |
| unbound | 1.1 | 0.3 | 0.9 | 0.8 | **11%** | 179.5 |
| hivekin | 4.6 | 3.8 | 1.5 | 0.7 | **44%** | 183.9 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 94% | **94%** | 142.1 / 138 | 102.3 |
| human | 100% | **100%** | 87.4 / 86 | 155.4 |
| wandering | 67% | **67%** | 163.8 / 157.5 | 78.2 |
| unbound | 22% | **22%** | 193.3 / 197.5 | 58.0 |
| hivekin | 50% | **44%** | 183.6 / 184 | 64.9 |

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **15240** | 100% |
| orc | spy | 0 | 6900 | 673 | **7667** | 92% |
| orc | unseen-agent | 0 | 11267 | 747 | **3226** | 81% |
| orc | exorcist | 4145 | 295 | 27 | **10773** | 100% |
| orc | reform-doorway | 15240 | 0 | 0 | **0** | 0% |
| orc | reform-site | 15240 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **20027** | 100% |
| human | spy | 0 | 15519 | 283 | **4225** | 94% |
| human | unseen-agent | 0 | 16218 | 1145 | **2664** | 70% |
| human | exorcist | 5201 | 7193 | 652 | **6981** | 91% |
| human | reform-doorway | 20027 | 0 | 0 | **0** | 0% |
| human | reform-site | 20027 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **10716** | 100% |
| wandering | spy | 0 | 4199 | 248 | **6269** | 96% |
| wandering | unseen-agent | 0 | 8743 | 280 | **1693** | 86% |
| wandering | exorcist | 1460 | 7523 | 852 | **881** | 51% |
| wandering | reform-doorway | 10716 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10716 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **11171** | 100% |
| unbound | spy | 0 | 1189 | 74 | **9908** | 99% |
| unbound | unseen-agent | 0 | 10469 | 84 | **618** | 88% |
| unbound | exorcist | 11171 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 4513 | 1192 | **5466** | 82% |
| unbound | reform-site | 0 | 8259 | 2259 | **653** | 22% |
| hivekin | burrower | 0 | 5607 | 911 | **2564** | 74% |
| hivekin | spy | 0 | 1099 | 363 | **7620** | 95% |
| hivekin | unseen-agent | 0 | 8383 | 197 | **502** | 72% |
| hivekin | exorcist | 2057 | 1685 | 260 | **5080** | 95% |
| hivekin | reform-doorway | 9082 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 9082 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 13 | 100% | 11.4 | 100.5 |
| orc | gone | 5 | 80% | 14.6 | 105.6 |
| human | survived | 18 | 100% | 10.6 | 541.4 |
| wandering | survived | 15 | 80% | 6.7 | 268.3 |
| wandering | gone | 3 | 0% | 0.0 | 52.0 |
| unbound | survived | 13 | 31% | 1.5 | 332.0 |
| unbound | gone | 5 | 0% | 0.0 | 113.2 |
| hivekin | survived | 16 | 56% | 5.1 | 485.2 |
| hivekin | gone | 2 | 0% | 0.0 | 298.5 |

