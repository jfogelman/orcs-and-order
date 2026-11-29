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
| human | 18 | 1 | **30.2** / 30 / 24 | 30.2 | 0% | 0.0 | 0.1 | 13.4 |
| wandering | 18 | 32 | **13.3** / 14 / 1 | 15.9 | 28% | 2.3 | 1.0 | 9.2 |
| unbound | 18 | 46 | **8.6** / 8 / 1 | 14.7 | 56% | 5.1 | 3.3 | 6.3 |
| hivekin | 18 | 39 | **13.7** / 12 / 10 | 13.7 | 0% | 0.3 | 3.2 | 5.2 |

## games the side survived

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| human | 18 | 1 | **30.2** / 30 / 24 | 30.2 | 0% | 0.0 | 0.1 | 13.4 |
| wandering | 11 | 25 | **18.0** / 17 / 12 | 18.2 | 9% | 0.0 | 0.2 | 12.9 |
| unbound | 11 | 40 | **12.3** / 12 / 1 | 16.8 | 36% | 1.3 | 2.1 | 8.7 |
| hivekin | 17 | 40 | **13.8** / 11 / 10 | 13.8 | 0% | 0.2 | 3.3 | 5.3 |

## games the side was eliminated

| side | n | arrives | away (mean / median / min) | checked | away < checked | crowd at arrival | crowd over window | closest ever |
|---|---|---|---|---|---|---|---|---|
| wandering | 7 | 43 | **6.0** / 1 / 1 | 12.3 | 57% | 5.9 | 2.1 | 3.3 |
| unbound | 7 | 54 | **2.7** / 1 / 1 | 11.4 | 86% | 11.0 | 5.3 | 2.4 |
| hivekin | 1 | 24 | **12.0** / 12 / 12 | 12.0 | 0% | 2.0 | 1.9 | 3.0 |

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
| orc | survived (16) | 0% | 0% | 0% | 0% | 0% | 15/16 (81) | razed 6 |
| orc | eliminated (2) | 0% | 0% | 0% | 0% | 0% | 2/2 (84) | human 1 |
| human | survived (18) | 0% | 0% | 100% | 0% | 0% | 16/18 (118) | razed 9 |
| wandering | survived (11) | 9% | 9% | 73% | 9% | 0% | 10/11 (128) | razed 3 |
| wandering | eliminated (7) | 57% | 0% | 43% | 0% | 0% | 5/7 (53) | razed 5 |
| unbound | survived (11) | 36% | 9% | 45% | 0% | 9% | 11/11 (136) | razed 6 |
| unbound | eliminated (7) | 86% | 14% | 0% | 0% | 0% | 6/7 (69) | razed 5 |
| hivekin | survived (17) | 0% | 24% | 65% | 0% | 12% | 17/17 (74) | razed 15 |
| hivekin | eliminated (1) | 0% | 100% | 0% | 0% | 0% | 1/1 (107) | human 1 |

