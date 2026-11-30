# why the hoarding sides field one agent, held-out (18 games)

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 131.2 / 126.5 | 109.6 | 26.7 | 106.7 |
| human | **100%** | 80.3 / 79.5 | 160.4 | 31.7 | 431.3 |
| wandering | **61%** | 158.3 / 149 | 76.2 | 17.4 | 251.9 |
| unbound | **28%** | 196.0 / 194 | 47.6 | 12.9 | 253.8 |
| hivekin | **50%** | 193.7 / 188 | 56.8 | 21.3 | 448.2 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 10.4 | 7.7 | 4.2 | 2.7 | **100%** | 135.9 |
| human | 9.9 | 5.9 | 5.5 | 3.9 | **94%** | 92.2 |
| wandering | 4.5 | 1.9 | 2.9 | 2.6 | **44%** | 157.8 |
| unbound | 1.1 | 0.2 | 0.9 | 0.9 | **17%** | 199.7 |
| hivekin | 3.9 | 3.4 | 1.4 | 0.6 | **44%** | 195.6 |

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16146** | 100% |
| orc | spy | 0 | 7658 | 539 | **7949** | 94% |
| orc | unseen-agent | 0 | 11971 | 648 | **3527** | 84% |
| orc | exorcist | 6116 | 583 | 29 | **9418** | 100% |
| orc | reform-doorway | 16146 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16146 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **19706** | 100% |
| human | spy | 0 | 15200 | 292 | **4214** | 94% |
| human | unseen-agent | 0 | 15983 | 1049 | **2674** | 72% |
| human | exorcist | 7609 | 5971 | 611 | **5515** | 90% |
| human | reform-doorway | 19706 | 0 | 0 | **0** | 0% |
| human | reform-site | 19706 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **10172** | 100% |
| wandering | spy | 0 | 4297 | 149 | **5726** | 97% |
| wandering | unseen-agent | 0 | 8223 | 251 | **1698** | 87% |
| wandering | exorcist | 2351 | 6662 | 529 | **630** | 54% |
| wandering | reform-doorway | 10172 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 10172 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **8992** | 100% |
| unbound | spy | 0 | 1172 | 91 | **7729** | 99% |
| unbound | unseen-agent | 0 | 8177 | 80 | **735** | 90% |
| unbound | exorcist | 8992 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 3103 | 1353 | **4536** | 77% |
| unbound | reform-site | 0 | 6372 | 2161 | **459** | 18% |
| hivekin | burrower | 0 | 5072 | 1098 | **2605** | 70% |
| hivekin | spy | 0 | 929 | 322 | **7524** | 96% |
| hivekin | unseen-agent | 0 | 8108 | 194 | **473** | 71% |
| hivekin | exorcist | 3693 | 1503 | 329 | **3250** | 91% |
| hivekin | reform-doorway | 8775 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8775 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 100% | 9.8 | 104.4 |
| orc | gone | 2 | 100% | 15.0 | 125.5 |
| human | survived | 18 | 100% | 9.9 | 431.3 |
| wandering | survived | 11 | 100% | 7.4 | 382.8 |
| wandering | gone | 7 | 0% | 0.0 | 46.3 |
| unbound | survived | 11 | 45% | 1.8 | 360.4 |
| unbound | gone | 7 | 0% | 0.0 | 86.3 |
| hivekin | survived | 17 | 53% | 4.2 | 440.0 |
| hivekin | gone | 1 | 0% | 0.0 | 587.0 |

