# who a latecomer lands next to, held-out (18 games)

`arrivalSpot` wants ground `HIVEKIN.clearOf` tiles from everybody —
**10** — and falls back to 7 and then
4 if nothing qualifies, so a crowded map lands the arrival
closer rather than refusing it. Nothing has recorded which tier a game used.

`away` is the distance to the nearest rival town at the first look the side
exists. `checked` is the same distance **as the placement rule measures it**,
which skips `hivekin` — a leftover from section 125, when this code placed
the Hive and nobody else. Where the two differ, the rule was looking past a
town that was really there.

`crowd` counts rival bodies within 6 tiles. Nothing here is read by a rule.

## every arrival

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| human | 18 | 1 | **30.2** / 30 / 24 | 30.2 | 0% | 0.0 | 0.1 | 13.2 |
| wandering | 18 | 32 | **15.8** / 14 / 10 | 17.0 | 17% | 0.3 | 0.6 | 9.4 |
| unbound | 18 | 46 | **13.2** / 12 / 10 | 13.8 | 11% | 0.4 | 1.7 | 8.6 |
| hivekin | 18 | 39 | **13.7** / 12 / 10 | 13.7 | 0% | 0.3 | 2.6 | 6.9 |

## games the side survived

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| human | 18 | 1 | **30.2** / 30 / 24 | 30.2 | 0% | 0.0 | 0.1 | 13.2 |
| wandering | 15 | 33 | **16.7** / 17 / 10 | 18.1 | 20% | 0.1 | 0.4 | 10.4 |
| unbound | 13 | 42 | **14.2** / 12 / 10 | 14.9 | 15% | 0.1 | 1.4 | 9.7 |
| hivekin | 16 | 40 | **14.1** / 13 / 10 | 14.1 | 0% | 0.4 | 2.6 | 7.1 |

## games the side was eliminated

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| wandering | 3 | 29 | **11.7** / 11 / 10 | 11.7 | 0% | 1.7 | 1.5 | 4.3 |
| unbound | 5 | 54 | **10.8** / 10 / 10 | 10.8 | 0% | 1.4 | 2.4 | 5.8 |
| hivekin | 2 | 30 | **10.5** / 11 / 10 | 10.5 | 0% | 0.0 | 2.4 | 6.0 |

## which clearance tier the placement had to settle for

Read off `away` as the rule reads it: at or past 10 is the first
choice, 7 the second, 4 the third, and nearer
than that means it took what it could get.

| side | n | first choice | second | third | closer still |
|---|---|---|---|---|---|
| human | 18 | 100% | 0% | 0% | 0% |
| wandering | 18 | 100% | 0% | 0% | 0% |
| unbound | 18 | 100% | 0% | 0% | 0% |
| hivekin | 18 | 100% | 0% | 0% | 0% |

## who the neighbour was, and who took the first town

| side | outcome | nearest: hivekin | nearest: human | nearest: orc | nearest: unbound | nearest: wandering | first town lost (turn) | to |
|---|---|---|---|---|---|---|---|---|
| orc | survived (13) | 0% | 0% | 0% | 0% | 0% | 13/13 (74) | razed 5 |
| orc | eliminated (5) | 0% | 0% | 0% | 0% | 0% | 5/5 (79) | razed 2 |
| human | survived (18) | 0% | 0% | 100% | 0% | 0% | 17/18 (108) | razed 11 |
| wandering | survived (15) | 20% | 13% | 60% | 7% | 0% | 14/15 (127) | razed 6 |
| wandering | eliminated (3) | 0% | 0% | 100% | 0% | 0% | 3/3 (51) | razed 3 |
| unbound | survived (13) | 15% | 8% | 54% | 0% | 23% | 12/13 (160) | razed 5 |
| unbound | eliminated (5) | 0% | 20% | 60% | 0% | 20% | 5/5 (80) | razed 4 |
| hivekin | survived (16) | 0% | 31% | 56% | 0% | 13% | 15/16 (81) | razed 13 |
| hivekin | eliminated (2) | 0% | 0% | 100% | 0% | 0% | 2/2 (53) | razed 2 |

