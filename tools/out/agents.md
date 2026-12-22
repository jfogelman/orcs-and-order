# why the hoarding sides field one agent, tuned (18 games)

*18 games, tuned seeds — measured 2026-12-22 01:17 UTC at `afdeafa` + uncommitted changes on `probe/double-episodes`.*

*True as of that commit and no later. Before quoting these figures, run `git log afdeafa..HEAD -- src/sim/spying.ts src/ai/ai.ts src/ai/wants.ts src/sim/unseen.ts tools/sweep.ts` and read what has changed since.*

Every faction's cheap agent arrives on one 60-beaker advance, `someone-elses-business`, and `buildOptions` offers only `unlockedUnits`. `SPY.aiWants` is **2** and `SPY.abroad` is **2**.

**Two things to read this against.** The latecomers arrive clear of everybody's towns when `HIVEKIN.clearOfCountsHive` is on, which it **is** here -- so their columns are the longer lives section 192 shipped, and the three hoarders this is about are the Hive, the Unbound and the Wandering Folk, only one of which 192 leaves alone. And in the want table below, a row with **0 `live`** is a want this faction can never be offered at all (the Burrower is a Hive caste, the exorcist needs an Unbound to face), which is a different thing from an advance arriving late -- `blocked` counts both, and only a row with some `live` in it is about timing.

## the advance, which is the thing this probe is for

| side | knew it | turn learned (mean / median) | turns left after | techs at end | gold at end |
|---|---|---|---|---|---|
| orc | **100%** | 38.2 / 39.5 | 207.1 | 29.0 | 234.1 |
| human | **100%** | 41.1 / 38.5 | 204.3 | 27.9 | 596.3 |
| unbound | **89%** | 87.9 / 82.5 | 158.4 | 18.1 | 466.7 |
| wandering | **67%** | 100.9 / 97.5 | 140.8 | 16.5 | 430.7 |
| hivekin | **89%** | 90.4 / 92.5 | 153.1 | 18.8 | 425.7 |

## agents built, lost, and held

| side | built | lost | peak held | at end | ever went abroad | first abroad (turn) |
|---|---|---|---|---|---|---|
| orc | 16.7 | 14.4 | 4.7 | 2.2 | **100%** | 49.8 |
| human | 17.1 | 14.2 | 4.6 | 2.9 | **100%** | 78.3 |
| unbound | 7.8 | 5.9 | 2.8 | 1.8 | **61%** | 104.4 |
| wandering | 8.6 | 7.0 | 2.7 | 1.6 | **44%** | 108.5 |
| hivekin | 8.1 | 6.8 | 2.3 | 1.3 | **61%** | 105.1 |

## was the offer ever on the table

Section 211, and **availability rather than uptake**. The double is player-only, and a probe has no player, so nothing here says how often it is taken. It says how often the board put an uncovered enemy agent next to one of a side's own, asked once a side a **half-turn** and without the movement gate -- a probe looks at one fixed moment and a unit that has already moved would read as no opportunity. The denominator is side-half-turns where that side **had an agent and the advance**, because a side that could never ask did not decline.

Side-half-turns the offer was on the table: **714** of 48960 (**1.5%**).

A player searching deliberately beats an AI searching incidentally, so read this as a **floor** under a player's chances and never as a player's rate.

Distinct pairings that stood at least once: **119** over 18 games (**6.6** a game). Side-games with at least one offer: **45** of 90 (**50%**). Longest a single pairing stood: **55** half-turns.

**This is the reading the half-turn rate could not give.** A pairing keyed `buyer|spy|target` counts once however long the two stand there, so `longest` is what says which way to read the rate above: near 1 and those were separate chances, large and it was one standoff counted over and over. **Side-games is the number that matters to a player** -- not how often the offer stood, but whether it ever stood at all in a game, which is the only form of the question a player meets.

## how much of the map, as against how many reports

Section 210. `read a town` in the census counts **reports**, and a side that re-reads the two towns next door all game scores well on it while knowing almost nothing. `covered` is distinct towns read at least once; `per town` is reports divided by that, so **1.0 is a side that never went back and a large number is a side that never went anywhere**. This is the column `SPY.travelWeight` moves and the one that was missing when 209 proposed moving it.

| side | reports | towns covered | per town |
|---|---|---|---|
| orc | 8.1 | 5.7 | 1.4 |
| human | 5.5 | 3.7 | 1.5 |
| unbound | 2.3 | 1.9 | 1.2 |
| wandering | 1.4 | 1.3 | 1.1 |
| hivekin | 1.9 | 1.7 | 1.1 |

## the licence to spend, which is the second door

Both sinks test `hasFlag(player, 'turning')`, from `everyone-has-a-price` -- 110 beakers behind the agent advance, and 19th to 21st of the same lists. An agent abroad without this flag cannot buy a town or turn a soldier, whatever it is standing next to.

| side | had the agent advance | **had `turning`** | turn it arrived | turns left after |
|---|---|---|---|---|
| orc | 100% | **100%** | 56.4 / 59 | 188.9 |
| human | 100% | **100%** | 52.2 / 49 | 193.1 |
| unbound | 89% | **56%** | 129.6 / 130 | 118.0 |
| wandering | 67% | **67%** | 133.5 / 128 | 108.3 |
| hivekin | 89% | **61%** | 146.5 / 138 | 106.5 |

## and what the sinks were actually asked for

Every side together, not per faction, because `SPY_TRACE` is one set of counters. **An offer refused is a priced risk; an offer never made is a gate further up**, and that is the distinction this table exists for. Both sinks sit on the same ladder in `actSpy`, behind sabotage.

| sink | attempts | taken | refused | gold spent | per game |
|---|---|---|---|---|---|
| a town (184) | 23 | 12 | 11 | 6305 | 1.3 attempts |
| a soldier (136) | 595 | 363 | 232 | 35611 | 33.1 attempts |

## what the agent abroad did with its turns

One rung per turn, up to 2 agents abroad a side, and the two sinks sit third and fourth. **This is the denominator section 195 did not have**: the census was written when the ladder was wreck-read-sweep-walk and the four rungs built on top of it were counted nowhere, so a share of it would have been a share of the wrong thing.

| what it did | turns | per game | share |
|---|---|---|---|
| wrecked works | 5 | 0.3 | 0% |
| **bought a town** | 23 | 1.3 | 0% |
| **turned a soldier** | 595 | 33.1 | 6% |
| incited a town | 111 | 6.2 | 1% |
| asked around | 84 | 4.7 | 1% |
| read a town | 445 | 24.7 | 5% |
| could not get there | 4066 | 225.9 | 43% |
| nowhere to go | 0 | 0.0 | 0% |
| walked | 4086 | 227.0 | 43% |
| **all of them** | **9415** | **523.1** | |

Of the walking turns, **57** (3.2 a game) were spent at the town it had chosen, with a file too fresh to read again -- `turnFresh`, which does not `return` and so is also counted as walked or stuck. It is an overlay on the rows above, not a row of its own.

## why it could not get there

Section 196 found this is the biggest single thing an agent does with its turns, and `turnStuck` is **two conditions wearing one counter**. They want opposite fixes: a full ring is the agent choosing a town it cannot stand beside, and no route is it choosing one it cannot get to at all.

| | turns | share of stuck |
|---|---|---|
| every ring tile occupied or water | 318 | 8% |
| a free tile, but `routeTo` found no way | 3748 | 92% |
| **`turnStuck`, which must be their sum** | **4066** | sums |
| — of those, the town was on another landmass | 3705 | 91% |
| — of those, it was on ours and the path was blocked | 43 | 1% |

Of those stuck turns, **3891** (96%) chose the **same town as the turn before**, which is the difference between an agent that is slow and one that is stuck forever. Across all turns the agent re-chose its previous town 6195 times. The towns it could not reach averaged **15.7 tiles** away.

Of the **0** turns with nowhere to go, **0** (--) were spent watching our own ground instead of standing still -- `SPY.comesHome`. The rest are turns the agent spent doing nothing at all, which is what 198 left behind.

Of those, **0** actually swept (the others were walking home, which takes the turn too) and they caught **0** disguised or hidden agents. **That last number is the whole case for the section**: a sweep that never catches anybody is a turn wasted more tidily than before.

## and the ones that went to sea

Section 209, `SPY.crosses`. The same `turnNoTarget` denominator: these are idle turns the agent spent getting itself across water instead, asked before the home watch because 208 priced the home watch at nothing.

| | turns | share of idle |
|---|---|---|
| something across the water was worth it | 0 | -- |
| — walked to a hull, or stood by for one | 0 | -- |
| — asked, but no hull is built yet | 0 | -- |
| — stood down for a settler or another agent | 0 | -- |


**City-turns answered with a carrier: 612, of which 440 with somebody waiting on a shore.** Turns, **not hulls**: `chooseProduction` re-runs every turn for every city, so one raft under construction is counted once a turn until it finishes. A proxy for production attention and nothing more. Read it arm against arm -- settlers and a blind coastline ask for carriers too, and an agent cannot be told from a settler in it.

**Put ashore on another landmass: 0.** That is the number this section lives or dies by, and the one 199 did not ask for -- it read a destination without reading whether anybody arrived. A large `asked` with a small `landed` is an agent that spends its life on a beach, which is worse than the standing still it replaced; the three rows above say which of the three ways that happened.

## what the standing want was doing, per decision

`blocked` is a want that was live and the yard had nothing to offer, which for the spy means the advance is not known. `met` is a side that already holds as many as it wants -- including a side holding them all at home.

| side | want | off | met | live | **blocked** | blocked share |
|---|---|---|---|---|---|---|
| orc | burrower | 0 | 0 | 0 | **16730** | 100% |
| orc | spy | 0 | 14385 | 1180 | **1165** | 50% |
| orc | unseen-agent | 0 | 7805 | 413 | **8512** | 95% |
| orc | exorcist | 5781 | 1037 | 88 | **9824** | 99% |
| orc | reform-doorway | 16730 | 0 | 0 | **0** | 0% |
| orc | reform-site | 16730 | 0 | 0 | **0** | 0% |
| human | burrower | 0 | 0 | 0 | **18551** | 100% |
| human | spy | 0 | 16151 | 1134 | **1266** | 53% |
| human | unseen-agent | 0 | 10855 | 1037 | **6659** | 87% |
| human | exorcist | 5853 | 3283 | 375 | **9040** | 96% |
| human | reform-doorway | 18551 | 0 | 0 | **0** | 0% |
| human | reform-site | 18551 | 0 | 0 | **0** | 0% |
| unbound | burrower | 0 | 0 | 0 | **10102** | 100% |
| unbound | spy | 0 | 7770 | 806 | **1526** | 65% |
| unbound | unseen-agent | 0 | 3962 | 137 | **6003** | 98% |
| unbound | exorcist | 10102 | 0 | 0 | **0** | 0% |
| unbound | reform-doorway | 0 | 5170 | 1294 | **3638** | 74% |
| unbound | reform-site | 0 | 7101 | 2493 | **508** | 17% |
| wandering | burrower | 0 | 0 | 0 | **9576** | 100% |
| wandering | spy | 0 | 7099 | 739 | **1738** | 70% |
| wandering | unseen-agent | 0 | 4499 | 86 | **4991** | 98% |
| wandering | exorcist | 2996 | 5231 | 857 | **492** | 36% |
| wandering | reform-doorway | 9576 | 0 | 0 | **0** | 0% |
| wandering | reform-site | 9576 | 0 | 0 | **0** | 0% |
| hivekin | burrower | 0 | 4612 | 820 | **2559** | 76% |
| hivekin | spy | 0 | 4573 | 1731 | **1687** | 49% |
| hivekin | unseen-agent | 0 | 3885 | 150 | **3956** | 96% |
| hivekin | exorcist | 2580 | 1147 | 205 | **4059** | 95% |
| hivekin | reform-doorway | 7991 | 0 | 0 | **0** | 0% |
| hivekin | reform-site | 7991 | 0 | 0 | **0** | 0% |

## the games a side ended with no town, against the rest

| side | outcome | n | knew the advance | built | gold at end |
|---|---|---|---|---|---|
| orc | survived | 15 | 100% | 15.9 | 270.3 |
| orc | gone | 3 | 100% | 20.7 | 53.3 |
| human | survived | 15 | 100% | 16.8 | 692.5 |
| human | gone | 3 | 100% | 18.7 | 115.7 |
| unbound | survived | 10 | 100% | 11.2 | 665.6 |
| unbound | gone | 8 | 75% | 3.5 | 218.1 |
| wandering | survived | 10 | 100% | 13.8 | 672.9 |
| wandering | gone | 8 | 25% | 2.1 | 128.0 |
| hivekin | survived | 18 | 89% | 8.1 | 425.7 |

