# Section 204: what happens to an agent after it is seen through

*36 games, tuned seeds, measured 2026-12-08 22:19 UTC against df428d5 + uncommitted changes on `probe/found-agents`.*

Games 36, mean length 252.7 turns.
Spies seen on the board: **1829** records over 36 games (50.8 a game), of which **98** were found by a search (2.7 a game) and 1731 never were.

`SPY_TRACE.found` counted **98** over the same games, against this probe's 98 records: the sweep's counter and this one sit a line apart in `searchFrom`, and a gap between them is a wiring fault, not a finding.

## 1. Was the agent ever a candidate, and did it ever win?

| | records | share |
|---|---|---|
| found by a search | 98 | |
| ...ever **offered** to the finder's target search | 63 | 64% |
| ...ever **chosen** as the finder's target | 23 | 23% |

`offered` kills or confirms explanation 1 (never a candidate); `chosen` is explanation 2 (a candidate that always loses).

**How close it came**, as the best ratio of its own score to the winner's (1.0 means it won; 2.0 means the chosen target scored twice as well):

| margin | records | share |
|---|---|---|
| won (<= 1.0) | 23 | 37% |
| 1.0 - 1.5 | 21 | 33% |
| 1.5 - 3 | 13 | 21% |
| 3 - 10 | 4 | 6% |
| over 10 | 2 | 3% |

Median best ratio **1.24**, mean 2.06.

This is the number that says whether a constant would fix it. The unit weight is 1.6 and a town nobody can see carries 1.3, so a median near 1.2 means the agent is losing by less than the weight it is charged.

## 2. Does being found shorten its life?

Deaths per 100 agent-turns at risk. The first two rows are the **same agents**, before and after the find, so nothing about which agents get found can explain a difference between them.

| group | deaths per 100 agent-turns |
|---|---|
| found agents, **before** the find | 0.00 (0/3027) |
| found agents, **after** the find | 10.31 (89/863) |
| never-found agents, whole life | 2.11 (1351/64153) |

(The before row has no deaths by construction -- an agent has to be alive to be found -- so it contributes the time at risk and the comparison is against that time, not against a zero.)

| of the found agents | records | share |
|---|---|---|
| died at all | 89 | 91% |
| died within 5 turns of the find | 62 | 63% |
| died within 20 turns | 83 | 85% |
| died within 50 turns | 89 | 91% |
| **killed by the finder** | 76 | 78% |
| attacked by anybody | 88 | 90% |
| attacked by the finder | 77 | 79% |

**The gap**: median 3.0 turns from the find to the finder's first attack, mean 4.4, over 77 records. This is explanation 3 -- a find at turn 175 of a 250-turn game leaves little room for a slow answer.

## 3. What actually takes an agent (section 203's open number)

The board watcher saw **1439** spy departures over 36 games, 40.0 a game. `destroyUnit` reported **1434**, 39.8 a game. Departures with no cause recorded: **5**, 0.35% of what the watcher saw.

That last figure is the **difference between the two totals above**. It was written into this report as `0` by a counter that `resetDetection` empties at the top of every game and that the harness read once after the last one, so a 36-game run reported only the final game. Both totals were right the whole time and their difference was always the answer; this one sentence was corrected in place, and the probe now derives it.

203 put this at ~36 a game summed over five sides, against 2.5 by the two routes the rules count, and could only argue the rest die as ordinary units. A watcher figure that matches `destroyUnit` makes 203's `aGone` quotable; a gap between them means the watcher is counting something that is not a death, and 203's column should be withdrawn.

The causes are the strings the simulation itself passes to `destroyUnit`. `is wiped out` is the **ordinary combat death** -- an attacker won a fight in `movement.ts` -- and not an elimination, which is worth saying because it is the first thing a reader gets wrong about this table.

| cause | departures | a game | share |
|---|---|---|---|
| is wiped out | 1422 | 39.5 | 99% |
| is shot down where it stands | 6 | 0.2 | 0% |
| is taken at the works | 5 | 0.1 | 0% |
| is burned away behind the line | 1 | 0.0 | 0% |

## 4. By tier

| tier | found | ever offered | ever chosen | died at all |
|---|---|---|---|---|
| dressed | 80 | 69% | 26% | 91% |
| hidden | 18 | 44% | 11% | 89% |

The hidden tier is the one to watch for a bug rather than a balance finding: `seenBy` ends at `!hiddenFrom(unit, viewer)`, so uncovering is what makes a hidden agent visible to the target search at all. If `offered` is near zero for `hidden` while `dressed` is high, that is a defect in the high tier and not a thing to tune.
