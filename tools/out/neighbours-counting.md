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
| unbound | 18 | 38 | **14.0** / 12 / 10 | 14.0 | 0% | 0.4 | 1.8 | 8.1 |
| wandering | 18 | 38 | **14.6** / 14 / 10 | 15.3 | 6% | 0.3 | 1.0 | 9.5 |
| hivekin | 18 | 45 | **13.8** / 13 / 10 | 13.8 | 0% | 0.1 | 2.1 | 7.8 |

## games the side survived

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| human | 16 | 1 | **32.1** / 32 / 17 | 32.1 | 0% | 0.0 | 0.3 | 13.9 |
| unbound | 12 | 37 | **14.7** / 14 / 10 | 14.7 | 0% | 0.0 | 1.6 | 8.8 |
| wandering | 10 | 35 | **15.0** / 16 / 11 | 16.3 | 10% | 0.0 | 0.2 | 10.7 |
| hivekin | 12 | 48 | **13.8** / 14 / 10 | 13.8 | 0% | 0.2 | 1.3 | 8.3 |

## games the side was eliminated

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| human | 2 | 1 | **26.5** / 27 / 26 | 26.5 | 0% | 0.0 | 0.0 | 18.5 |
| unbound | 6 | 40 | **12.7** / 11 / 10 | 12.7 | 0% | 1.3 | 2.1 | 6.8 |
| wandering | 8 | 43 | **14.1** / 13 / 10 | 14.1 | 0% | 0.8 | 1.9 | 8.0 |
| hivekin | 6 | 40 | **13.8** / 11 / 10 | 13.8 | 0% | 0.0 | 3.7 | 6.8 |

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
| orc | survived (16) | 0% | 0% | 0% | 0% | 0% | 16/16 (104) | razed 11 |
| orc | eliminated (2) | 0% | 0% | 0% | 0% | 0% | 2/2 (64) | hivekin 1 |
| human | survived (16) | 0% | 0% | 100% | 0% | 0% | 12/16 (103) | razed 9 |
| human | eliminated (2) | 0% | 0% | 100% | 0% | 0% | 2/2 (46) | razed 2 |
| unbound | survived (12) | 0% | 25% | 67% | 0% | 8% | 11/12 (104) | razed 8 |
| unbound | eliminated (6) | 0% | 33% | 50% | 0% | 17% | 6/6 (71) | razed 3 |
| wandering | survived (10) | 10% | 30% | 50% | 10% | 0% | 9/10 (151) | razed 3 |
| wandering | eliminated (8) | 0% | 38% | 63% | 0% | 0% | 8/8 (78) | razed 7 |
| hivekin | survived (12) | 0% | 17% | 67% | 0% | 17% | 10/12 (111) | razed 8 |
| hivekin | eliminated (6) | 0% | 67% | 33% | 0% | 0% | 6/6 (87) | razed 4 |

