# why the hoarding sides field one agent, tuned (18 games)

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **94%** | 119.8 / 123 | 132.5 | 28.8 | 123.4 |
| human | **94%** | 95.4 / 90 | 158.5 | 29.1 | 499.8 |
| unbound | **56%** | 196.8 / 184.5 | 64.2 | 16.4 | 437.3 |
| wandering | **33%** | 140.7 / 139.5 | 115.2 | 14.1 | 463.2 |
| hivekin | **56%** | 181.8 / 169.5 | 56.8 | 19.7 | 468.1 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 8.3 | 5.1 | 4.6 | 3.2 | **94%** | 127.5 |
| human | 9.5 | 6.3 | 4.6 | 3.2 | **94%** | 108.9 |
| unbound | 2.2 | 0.8 | 1.6 | 1.4 | **39%** | 219.0 |
| wandering | 2.0 | 0.7 | 1.4 | 1.3 | **17%** | 153.3 |
| hivekin | 3.0 | 1.7 | 1.8 | 1.3 | **28%** | 177.0 |

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **18211** | 100% |
| orc | spy | 0 | 9774 | 238 | **8199** | 97% |
| orc | unseen-agent | 0 | 14295 | 450 | **3466** | 89% |
| orc | exorcist | 6553 | 1612 | 176 | **9870** | 98% |
| orc | reform-doorway | 18211 | 0 | 0 | **0** | 0% |
| orc | reform-site | 18211 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **19879** | 100% |
| human | spy | 0 | 13961 | 288 | **5630** | 95% |
| human | unseen-agent | 0 | 15845 | 1229 | **2805** | 70% |
| human | exorcist | 7868 | 4947 | 378 | **6686** | 95% |
| human | reform-doorway | 19879 | 0 | 0 | **0** | 0% |
| human | reform-site | 19879 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10524** | 100% |
| unbound | spy | 0 | 3070 | 236 | **7218** | 97% |
| unbound | unseen-agent | 0 | 8913 | 164 | **1447** | 90% |
| unbound | exorcist | 10524 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 6390 | 1105 | **3029** | 73% |
| unbound | reform-site | 0 | 7865 | 2226 | **433** | 16% |
| wandering | burrower | 0 | 0 | 0 | **7361** | 100% |
| wandering | spy | 0 | 3460 | 48 | **3853** | 99% |
| wandering | unseen-agent | 0 | 6575 | 85 | **701** | 89% |
| wandering | exorcist | 1204 | 5005 | 654 | **498** | 43% |
| wandering | reform-doorway | 7361 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 7361 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 5237 | 559 | **2419** | 81% |
| hivekin | spy | 0 | 1669 | 288 | **6258** | 96% |
| hivekin | unseen-agent | 0 | 6985 | 188 | **1042** | 85% |
| hivekin | exorcist | 4131 | 1084 | 155 | **2845** | 95% |
| hivekin | reform-doorway | 8215 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8215 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 100% | 9.0 | 118.5 |
| orc | gone | 2 | 50% | 2.5 | 162.5 |
| human | survived | 17 | 100% | 10.1 | 508.5 |
| human | gone | 1 | 0% | 0.0 | 353.0 |
| unbound | survived | 10 | 90% | 3.9 | 657.4 |
| unbound | gone | 8 | 13% | 0.0 | 162.3 |
| wandering | survived | 7 | 86% | 5.1 | 1045.0 |
| wandering | gone | 11 | 0% | 0.0 | 93.0 |
| hivekin | survived | 15 | 67% | 3.6 | 530.9 |
| hivekin | gone | 3 | 0% | 0.0 | 153.7 |

