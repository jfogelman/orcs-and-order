# what decides each side's research, held-out (18 games)

Section 230. `chooseResearch` is an ordered list where the first thing that
answers wins: four situational branches, then the side's own `techPriority`
list, then the cheapest researchable advance. This counts every decision and
tags it with whatever answered, so the tags sum to the total.

**The column this was built for is `cheapest`** -- the share of a side's
research decisions where its own list had nothing researchable to say. The
arm it prices is moving the ending branch to sit between the list and that
fallback, which would reach a side only in proportion to this number.

`list depth` is the mean one-based position in the list that answered, so a
side answering at 3 is near the top of its own priorities and one answering
at 20 is near the bottom. Compare it with the list lengths in
`docs/TECH_TREE.md`: 30 to 35 entries.

A decision is one call of the chooser that set a study going, so a side that
finishes twenty advances makes twenty-odd decisions. Counting only; the trace
rolls no dice, and `control()` pins the levers, so these are the games the
sweep plays -- including `ENDING_FOCUS` **off**, which is what shipped, so
the `ending` tag should read zero everywhere here. A non-zero one means the
control drifted.

**Keyed by faction, not by seat.** Two seats of one faction merge, so a twin
run (section 158) would double one row and this probe is not the instrument
for that.

## every game

| side | games | advances | decisions | boat | exorcist | agent | ending | list | cheapest | list depth |
|---|---|---|---|---|---|---|---|---|---|---|
| orc | 18 | 27.3 | 27.1 | · | 0.2 (1%) | · | · | 26.4 (98%) | 0.5 (2%) | 14.5 |
| human | 18 | 29.3 | 28.7 | · | 0.7 (3%) | · | · | 26.7 (93%) | 1.3 (4%) | 14.5 |
| wandering | 18 | 19.9 | 19.6 | · | 1.8 (9%) | · | · | 16.5 (84%) | 1.3 (7%) | 12.0 |
| unbound | 18 | 14.0 | 13.6 | 0.1 (0%) | · | · | · | 13.6 (100%) | · | 10.7 |
| hivekin | 18 | 20.3 | 20.2 | · | 0.4 (2%) | · | · | 19.6 (97%) | 0.2 (1%) | 12.0 |

## games the side was still standing at the end

| side | games | advances | decisions | boat | exorcist | agent | ending | list | cheapest | list depth |
|---|---|---|---|---|---|---|---|---|---|---|
| orc | 13 | 30.8 | 30.6 | · | 0.2 (1%) | · | · | 29.7 (97%) | 0.7 (2%) | 15.7 |
| human | 17 | 30.5 | 29.8 | · | 0.8 (3%) | · | · | 27.7 (93%) | 1.4 (5%) | 14.7 |
| wandering | 13 | 24.8 | 24.4 | · | 1.8 (8%) | · | · | 20.8 (85%) | 1.8 (7%) | 12.6 |
| unbound | 12 | 18.8 | 18.3 | 0.1 (0%) | · | · | · | 18.2 (100%) | · | 11.5 |
| hivekin | 13 | 23.4 | 23.2 | · | 0.5 (2%) | · | · | 22.4 (97%) | 0.3 (1%) | 12.9 |

## games the side was eliminated

| side | games | advances | decisions | boat | exorcist | agent | ending | list | cheapest | list depth |
|---|---|---|---|---|---|---|---|---|---|---|
| orc | 5 | 18.0 | 18.0 | · | · | · | · | 18.0 (100%) | · | 9.7 |
| human | 1 | 10.0 | 10.0 | · | · | · | · | 10.0 (100%) | · | 5.5 |
| wandering | 5 | 7.2 | 7.2 | · | 1.8 (25%) | · | · | 5.4 (75%) | · | 6.2 |
| unbound | 6 | 4.3 | 4.3 | · | · | · | · | 4.3 (100%) | · | 3.4 |
| hivekin | 5 | 12.4 | 12.4 | · | 0.2 (2%) | · | · | 12.2 (98%) | · | 7.6 |

