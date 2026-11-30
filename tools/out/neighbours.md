# who a latecomer lands next to, tuned (18 games)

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
| human | 18 | 1 | **31.4** / 31 / 17 | 31.4 | 0% | 0.0 | 0.2 | 14.4 |
| unbound | 18 | 38 | **10.2** / 10 / 1 | 15.9 | 39% | 4.9 | 3.2 | 5.6 |
| wandering | 18 | 38 | **10.4** / 12 / 1 | 14.9 | 33% | 2.8 | 0.9 | 6.2 |
| hivekin | 18 | 45 | **13.8** / 13 / 10 | 13.8 | 0% | 0.1 | 2.8 | 5.6 |

## games the side survived

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| human | 17 | 1 | **31.7** / 31 / 17 | 31.7 | 0% | 0.0 | 0.2 | 14.2 |
| unbound | 10 | 32 | **13.7** / 15 / 1 | 16.4 | 20% | 1.5 | 2.9 | 8.0 |
| wandering | 7 | 35 | **14.6** / 14 / 11 | 14.6 | 0% | 0.0 | 0.2 | 10.1 |
| hivekin | 15 | 45 | **14.0** / 13 / 10 | 14.0 | 0% | 0.1 | 2.3 | 5.7 |

## games the side was eliminated

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| human | 1 | 1 | **27.0** / 27 / 27 | 27.0 | 0% | 0.0 | 0.0 | 19.0 |
| unbound | 8 | 46 | **5.8** / 1 / 1 | 15.3 | 63% | 9.3 | 3.6 | 2.6 |
| wandering | 11 | 40 | **7.8** / 1 / 1 | 15.2 | 55% | 4.5 | 1.4 | 3.7 |
| hivekin | 3 | 45 | **13.0** / 12 / 10 | 13.0 | 0% | 0.0 | 5.3 | 5.0 |

## which clearance tier the placement had to settle for

Read off `away` as the rule reads it: at or past 10 is the first
choice, 7 the second, 4 the third, and nearer
than that means it took what it could get.

| side | n | first choice | second | third | closer still |
|---|---|---|---|---|---|
| human | 18 | 100% | 0% | 0% | 0% |
| unbound | 18 | 100% | 0% | 0% | 0% |
| wandering | 18 | 100% | 0% | 0% | 0% |
| hivekin | 18 | 100% | 0% | 0% | 0% |

## who the neighbour was, and who took the first town

| side | outcome | nearest: hivekin | nearest: human | nearest: orc | nearest: unbound | nearest: wandering | first town lost (turn) | to |
|---|---|---|---|---|---|---|---|---|
| orc | survived (16) | 0% | 0% | 0% | 0% | 0% | 16/16 (105) | razed 10 |
| orc | eliminated (2) | 0% | 0% | 0% | 0% | 0% | 2/2 (85) | hivekin 1 |
| human | survived (17) | 0% | 0% | 100% | 0% | 0% | 15/17 (102) | razed 10 |
| human | eliminated (1) | 0% | 0% | 100% | 0% | 0% | 1/1 (48) | razed 1 |
| unbound | survived (10) | 20% | 20% | 50% | 0% | 10% | 9/10 (97) | razed 7 |
| unbound | eliminated (8) | 63% | 25% | 13% | 0% | 0% | 7/8 (62) | razed 5 |
| wandering | survived (7) | 0% | 43% | 43% | 14% | 0% | 6/7 (145) | razed 3 |
| wandering | eliminated (11) | 55% | 9% | 36% | 0% | 0% | 8/11 (72) | razed 6 |
| hivekin | survived (15) | 0% | 33% | 53% | 0% | 13% | 13/15 (82) | razed 13 |
| hivekin | eliminated (3) | 0% | 33% | 67% | 0% | 0% | 3/3 (79) | razed 2 |

