# why the hoarding sides field one agent, held-out (18 games), **with `SPY.aiResearches` on**

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **94%** | 63.1 / 63 | 185.2 | 25.6 | 161.9 |
| human | **100%** | 60.3 / 50.5 | 185.9 | 29.2 | 424.2 |
| wandering | **72%** | 113.9 / 99 | 132.3 | 20.5 | 222.8 |
| unbound | **56%** | 139.1 / 135.5 | 107.7 | 15.7 | 274.3 |
| hivekin | **94%** | 102.4 / 104 | 143.5 | 21.5 | 497.9 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 13.3 | 11.2 | 3.9 | 2.1 | **94%** | 72.6 |
| human | 8.4 | 4.9 | 4.3 | 3.4 | **89%** | 92.8 |
| wandering | 7.2 | 4.6 | 3.3 | 2.6 | **67%** | 117.9 |
| unbound | 3.4 | 1.8 | 1.8 | 1.7 | **39%** | 161.6 |
| hivekin | 10.9 | 9.5 | 3.1 | 1.4 | **89%** | 113.4 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 94% | **83%** | 139.7 / 133 | 112.6 |
| human | 100% | **94%** | 87.1 / 85 | 158.8 |
| wandering | 72% | **67%** | 171.5 / 161 | 74.2 |
| unbound | 56% | **33%** | 226.3 / 232.5 | 35.0 |
| hivekin | 94% | **50%** | 186.2 / 183 | 56.6 |

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **15126** | 100% |
| orc | spy | 0 | 11659 | 857 | **2610** | 75% |
| orc | unseen-agent | 0 | 7243 | 699 | **7184** | 91% |
| orc | exorcist | 4438 | 703 | 34 | **9951** | 100% |
| orc | reform-doorway | 15126 | 0 | 0 | **0** | 0% |
| orc | reform-site | 15126 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **19326** | 100% |
| human | spy | 0 | 16129 | 240 | **2957** | 92% |
| human | unseen-agent | 0 | 14477 | 999 | **3850** | 79% |
| human | exorcist | 5264 | 6774 | 406 | **6882** | 94% |
| human | reform-doorway | 19326 | 0 | 0 | **0** | 0% |
| human | reform-site | 19326 | 0 | 0 | **0** | 0% |
| wandering | burrower | 0 | 0 | 0 | **11503** | 100% |
| wandering | spy | 0 | 7951 | 439 | **3113** | 88% |
| wandering | unseen-agent | 0 | 6025 | 287 | **5191** | 95% |
| wandering | exorcist | 2503 | 7237 | 1026 | **737** | 42% |
| wandering | reform-doorway | 11503 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 11503 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10421** | 100% |
| unbound | spy | 0 | 4655 | 221 | **5545** | 96% |
| unbound | unseen-agent | 0 | 6273 | 39 | **4109** | 99% |
| unbound | exorcist | 10421 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 3885 | 1154 | **5382** | 82% |
| unbound | reform-site | 0 | 7470 | 2202 | **749** | 25% |
| hivekin | burrower | 0 | 5022 | 1097 | **3271** | 75% |
| hivekin | spy | 0 | 4833 | 1579 | **2978** | 65% |
| hivekin | unseen-agent | 0 | 5147 | 222 | **4021** | 95% |
| hivekin | exorcist | 1558 | 1687 | 228 | **5917** | 96% |
| hivekin | reform-doorway | 9390 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 9390 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 15.1 | 114.0 |
| orc | gone | 3 | 67% | 4.3 | 401.3 |
| human | survived | 17 | 100% | 8.9 | 429.9 |
| human | gone | 1 | 100% | 0.0 | 327.0 |
| wandering | survived | 15 | 87% | 8.7 | 255.9 |
| wandering | gone | 3 | 0% | 0.0 | 57.3 |
| unbound | survived | 14 | 71% | 4.4 | 321.0 |
| unbound | gone | 4 | 0% | 0.0 | 110.8 |
| hivekin | survived | 15 | 100% | 11.9 | 533.2 |
| hivekin | gone | 3 | 67% | 6.0 | 321.7 |

