# what decides each side's research, tuned (18 games)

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
| orc | 18 | 27.9 | 27.8 | · | 0.2 (1%) | · | · | 27.1 (98%) | 0.5 (2%) | 15.0 |
| human | 18 | 29.2 | 28.6 | · | 0.6 (2%) | · | · | 26.7 (94%) | 1.2 (4%) | 14.5 |
| unbound | 18 | 19.4 | 19.2 | 0.1 (1%) | · | · | · | 18.8 (98%) | 0.2 (1%) | 12.9 |
| wandering | 18 | 17.0 | 16.6 | 0.1 (1%) | 1.4 (8%) | · | · | 13.4 (81%) | 1.7 (10%) | 11.3 |
| hivekin | 18 | 19.8 | 19.7 | 0.1 (1%) | 0.4 (2%) | · | · | 19.1 (97%) | 0.1 (1%) | 11.8 |

## games the side was still standing at the end

| side | games | advances | decisions | boat | exorcist | agent | ending | list | cheapest | list depth |
|---|---|---|---|---|---|---|---|---|---|---|
| orc | 13 | 32.2 | 31.9 | · | 0.2 (1%) | · | · | 31.0 (97%) | 0.7 (2%) | 16.2 |
| human | 16 | 30.5 | 29.9 | · | 0.7 (2%) | · | · | 27.8 (93%) | 1.4 (5%) | 14.7 |
| unbound | 11 | 26.5 | 26.1 | 0.2 (1%) | · | · | · | 25.5 (98%) | 0.4 (1%) | 13.9 |
| wandering | 10 | 26.7 | 26.0 | 0.2 (1%) | 1.9 (7%) | · | · | 20.9 (80%) | 3.0 (12%) | 12.4 |
| hivekin | 16 | 20.2 | 20.1 | 0.1 (1%) | 0.4 (2%) | · | · | 19.4 (97%) | 0.1 (1%) | 12.0 |

## games the side was eliminated

| side | games | advances | decisions | boat | exorcist | agent | ending | list | cheapest | list depth |
|---|---|---|---|---|---|---|---|---|---|---|
| orc | 5 | 17.0 | 17.0 | · | · | · | · | 17.0 (100%) | · | 9.2 |
| human | 2 | 19.0 | 18.0 | · | · | · | · | 18.0 (100%) | · | 11.6 |
| unbound | 7 | 8.3 | 8.3 | · | · | · | · | 8.3 (100%) | · | 8.1 |
| wandering | 8 | 4.9 | 4.9 | · | 0.8 (15%) | · | · | 4.1 (85%) | · | 3.9 |
| hivekin | 2 | 16.5 | 16.5 | · | · | · | · | 16.5 (100%) | · | 10.2 |

