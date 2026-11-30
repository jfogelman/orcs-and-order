# why the hoarding sides field one agent, tuned (18 games)

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2**.

**Two things to read this against.** This runs on `main`, so the latecomers play the game *before* section 192 moved their arrival off the Hive's doorstep -- their columns here are the old, shorter lives, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **94%** | 119.0 / 123 | 142.9 | 30.1 | 124.5 |
| human | **94%** | 93.9 / 90 | 161.3 | 29.2 | 577.2 |
| unbound | **56%** | 190.9 / 183 | 64.1 | 19.1 | 521.6 |
| wandering | **44%** | 149.6 / 144 | 109.9 | 17.4 | 510.7 |
| hivekin | **50%** | 177.2 / 168 | 83.0 | 19.5 | 464.7 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 8.8 | 5.9 | 4.4 | 2.9 | **94%** | 125.2 |
| human | 9.8 | 6.7 | 4.5 | 3.1 | **94%** | 105.9 |
| unbound | 2.6 | 1.0 | 1.7 | 1.6 | **39%** | 209.6 |
| wandering | 2.8 | 1.3 | 1.7 | 1.4 | **28%** | 164.6 |
| hivekin | 4.0 | 3.2 | 1.7 | 0.8 | **33%** | 183.5 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 94% | **94%** | 128.4 / 131 | 133.5 |
| human | 94% | **94%** | 102.5 / 98 | 152.8 |
| unbound | 56% | **50%** | 202.0 / 192 | 56.0 |
| wandering | 44% | **44%** | 156.0 / 150 | 103.5 |
| hivekin | 50% | **50%** | 186.4 / 176 | 73.8 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 35 | 22 | 13 | 10573 | 1.9 attempts |
| a soldier (136) | 333 | 181 | 152 | 21479 | 18.5 attempts |

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **18562** | 100% |
| orc | spy | 0 | 10607 | 288 | **7667** | 96% |
| orc | unseen-agent | 0 | 14819 | 517 | **3226** | 86% |
| orc | exorcist | 5682 | 1469 | 180 | **11231** | 98% |
| orc | reform-doorway | 18562 | 0 | 0 | **0** | 0% |
| orc | reform-site | 18562 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **19210** | 100% |
| human | spy | 0 | 13286 | 390 | **5534** | 93% |
| human | unseen-agent | 0 | 14759 | 1160 | **3291** | 74% |
| human | exorcist | 5779 | 5054 | 470 | **7907** | 94% |
| human | reform-doorway | 19210 | 0 | 0 | **0** | 0% |
| human | reform-site | 19210 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10581** | 100% |
| unbound | spy | 0 | 2879 | 203 | **7499** | 97% |
| unbound | unseen-agent | 0 | 9172 | 166 | **1243** | 88% |
| unbound | exorcist | 10581 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 5683 | 1392 | **3506** | 72% |
| unbound | reform-site | 0 | 7409 | 2575 | **597** | 19% |
| wandering | burrower | 0 | 0 | 0 | **9207** | 100% |
| wandering | spy | 0 | 3823 | 89 | **5295** | 98% |
| wandering | unseen-agent | 0 | 8165 | 91 | **951** | 91% |
| wandering | exorcist | 1431 | 6262 | 925 | **589** | 39% |
| wandering | reform-doorway | 9207 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 9207 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 5187 | 775 | **2328** | 75% |
| hivekin | spy | 0 | 1900 | 422 | **5968** | 93% |
| hivekin | unseen-agent | 0 | 6921 | 306 | **1063** | 78% |
| hivekin | exorcist | 2699 | 1845 | 211 | **3535** | 94% |
| hivekin | reform-doorway | 8290 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 8290 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 16 | 94% | 8.9 | 119.2 |
| orc | gone | 2 | 100% | 8.0 | 167.0 |
| human | survived | 16 | 100% | 9.9 | 619.9 |
| human | gone | 2 | 50% | 9.0 | 235.0 |
| unbound | survived | 12 | 75% | 3.8 | 658.2 |
| unbound | gone | 6 | 17% | 0.0 | 248.3 |
| wandering | survived | 10 | 80% | 5.0 | 831.0 |
| wandering | gone | 8 | 0% | 0.0 | 110.3 |
| hivekin | survived | 12 | 58% | 3.8 | 588.8 |
| hivekin | gone | 6 | 33% | 4.5 | 216.5 |

