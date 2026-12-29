# Tech trees

> Generated from `src/model/techs.ts` by `tools/tech-tree.run.test.ts` -- do not edit by hand.
> Regenerate with `npx vitest run --config vitest.sweep.config.ts tools/tech-tree.run.test.ts`.

Costs are base prices. The real price of an advance is marked up by 3.5% for every advance already known (`techCost` in `src/sim/research.ts`), so the same advance costs more the later it is learned.

- **Horde**: 60 advances -- 18 shared, 42 its own.
- **Kingdom**: 48 advances -- 18 shared, 30 its own.
- **Hive**: 53 advances -- 18 shared, 35 its own.
- **Wandering Folk**: 54 advances -- 18 shared, 36 its own.
- **Unbound**: 47 advances -- 18 shared, 29 its own.

## The road to each ending

Everything a side must learn to reach its section 110 ending advance, in the order a straight run at it would take, and what that costs from a standing start with the markup applied. The AI does not take a straight run: the last columns say what its research list asks for instead.

Section 230 added the three list columns. The road is only half of what gates an ending: a side reaches an advance when its own `techPriority` list asks for it, and an advance the list never names is reached only once the list runs out, or by the cheapest-available fallback at the end of `chooseResearch`. **Where the ending sits** is its place in the list; **road advances unlisted** counts the stops on its own road that the side's list never asks for at all.

Section 232 then put a ceiling on how deep that can sink. `ENDING_HOIST.at` ships at 20: any stop on a side's own ending road that its list would otherwise leave past position 20 is pulled up to 20, in dependency order. The positions printed below are after that hoist, because they are the order the AI really walks -- off the lever, the Horde's ending sits at 30 of 35 and the Kingdom's at 27 of 30. The other three sides have nothing that deep and are untouched.

| Side | Ending advance | Advances on the road | Base cost | Straight run, marked up | Where the ending sits | Road advances unlisted | Asked for first, not on the road | Their base cost |
|---|---|---|---|---|---|---|---|---|
| Horde | Somebody Knocked | 7 | 430 | 480 | 23 of 35 | 0 | 17 | 1070 |
| Kingdom | Do Not Touch That | 12 | 965 | 1199 | 24 of 30 | **1** (See the World) | 14 | 1156 |
| Hive | All Is The Hive | 4 | 165 | 174 | 3 of 32 | 0 | 0 | 0 |
| Wandering Folk | Nowhere Left But Up | 10 | 700 | 839 | 18 of 28 | 0 | 9 | 665 |
| Unbound | The Arrangement Became Permanent | 10 | 1035 | 1230 | 20 of 30 | 0 | 11 | 675 |

**Horde:** First Orc (0) → The Meaning of Orc (25) → To Be An Orc (45) → Axes (50) → Axes Make You Crazy (80) → The Dead are Messed Up (130) → Somebody Knocked (100)

**Kingdom:** First Human (0) → Mapmaking (25) → See the World (30) → Brotherhood (30) → Tree-Hugging (55) → Join the Army (55) → Joy Making (65) → Rumbling Voice (100) → Happiness (105) → Lordship (150) → Insanity (150) → Do Not Touch That (200)

**Hive:** There Was A Hive (0) → A Shape For This (20) → A Sturdier Shape (45) → All Is The Hive (100)

**Wandering Folk:** Whoever Was Left (0) → Mapmaking (25) → The First Ones Who Stayed (20) → Bridge Building (45) → A Proper Line (45) → Wall Building (75) → Somewhere To Ask From (80) → Exile, Reclassified (85) → An Order Of One (125) → Nowhere Left But Up (200)

**Unbound:** It Did Not Stay Gone (0) → One Who Returns (25) → A Place To Call Back To (55) → Sigil-Bound (80) → What Was Left To Guard (85) → A Binding, Offered (90) → Something To Hold Onto (130) → The Ankh (150) → A Ruler, Assembled (220) → The Arrangement Became Permanent (200)

## The Horde's tree

Shared advances are pale; the ending advance is gold.

```mermaid
flowchart LR
  mapmaking["Mapmaking<br/>25"]
  tree_hugging["Tree-Hugging<br/>55"]
  bridge_building["Bridge Building<br/>45"]
  wall_building["Wall Building<br/>75"]
  tower_building["Tower Building<br/>115"]
  not_you_again["Not You Again!<br/>45"]
  hammers_of_glory["Hammers of Glory<br/>85"]
  joy_making["Joy Making<br/>65"]
  happiness["Happiness<br/>105"]
  pyromancy["Setting Things Alight<br/>165"]
  cryomancy["The Cold Shoulder<br/>180"]
  sky_argument["The Argument With The Sky<br/>70"]
  insanity["Insanity<br/>150"]
  first_orc["First Orc<br/>0"]
  goblin_smarts["Goblin 'Smarts'<br/>20"]
  suicidal_goblins["'Suicidal' Goblins<br/>45"]
  underground_smarts["Underground Smarts<br/>95"]
  orc_meaning["The Meaning of Orc<br/>25"]
  orc_together["Let's Orc Together<br/>40"]
  idiots_stick_together["Idiots Stick Together<br/>60"]
  next_level_stupid["The Next Level of Stupid<br/>85"]
  beyond_stupid["Beyond Stupid<br/>105"]
  not_just_stupid["Not Just Stupid Anymore<br/>132"]
  stupidity_for_all["And Stupidity for All<br/>168"]
  to_be_an_orc["To Be An Orc<br/>45"]
  axes["Axes<br/>50"]
  axes_crazy["Axes Make You Crazy<br/>80"]
  throwing_buddies["Throwing Buddies<br/>65"]
  club_improvement["Improvements to the Club<br/>150"]
  my_little_friend["My Little Friend<br/>95"]
  dead_messed_up["The Dead are Messed Up<br/>130"]
  bone_speaker["The Unpopular Sort<br/>140"]
  full_of_fire["Full of Fire<br/>185"]
  somebody_knocked["Somebody Knocked<br/>100"]
  a_word_in_the_wrong_ear["A Word In The Wrong Ear<br/>120"]
  asking_around["Asking Around<br/>85"]
  everyone_has_a_price["Everyone Has A Price<br/>110"]
  nobody_in_particular["Nobody In Particular<br/>160"]
  someone_elses_business["Someone Else's Business<br/>60"]
  digging_instead_of_running["Digging Instead of Running<br/>70"]
  load_bearing_grudges["Load-Bearing Grudges<br/>110"]
  group_cowardice["Group Cowardice<br/>110"]
  doing_this_before["Doing This Before<br/>65"]
  losing_it["Losing It<br/>100"]
  standing_still_on_purpose["Standing Still On Purpose<br/>100"]
  second_axe_radical["A Second Axe (Radical)<br/>75"]
  getting_it_back["Getting It Back<br/>115"]
  sharper_wobbling["Sharper Wobbling<br/>115"]
  bigger_trolls["Bigger Trolls<br/>70"]
  trolls_arguing_less["Trolls Arguing Less<br/>105"]
  personal_space_issues["Personal Space Issues<br/>105"]
  meaner_little_friend["Meaner Little Friend<br/>80"]
  actual_leadership_one_head_only["Actual Leadership (One Head Only)<br/>120"]
  the_other_heads_turn["The Other Head's Turn<br/>120"]
  dead_owe_us["The Dead Owe Us<br/>100"]
  worse_reputation["Worse Reputation<br/>140"]
  longer_contract["A Longer Contract<br/>140"]
  even_more_fire["Even More Fire<br/>150"]
  very_trusting_volunteer["A Very Trusting Volunteer<br/>190"]
  bigger_everything["Bigger Everything<br/>190"]
  mapmaking --> tree_hugging
  mapmaking --> bridge_building
  bridge_building --> wall_building
  wall_building --> tower_building
  mapmaking --> not_you_again
  not_you_again --> hammers_of_glory
  tree_hugging --> joy_making
  joy_making --> happiness
  insanity --> pyromancy
  insanity --> cryomancy
  pyromancy --> sky_argument
  cryomancy --> sky_argument
  happiness --> insanity
  first_orc --> goblin_smarts
  goblin_smarts --> suicidal_goblins
  suicidal_goblins --> underground_smarts
  first_orc --> orc_meaning
  orc_meaning --> orc_together
  orc_together --> idiots_stick_together
  idiots_stick_together --> next_level_stupid
  next_level_stupid --> beyond_stupid
  beyond_stupid --> not_just_stupid
  not_just_stupid --> stupidity_for_all
  orc_meaning --> to_be_an_orc
  orc_meaning --> axes
  axes --> axes_crazy
  axes --> throwing_buddies
  my_little_friend --> club_improvement
  throwing_buddies --> my_little_friend
  to_be_an_orc --> dead_messed_up
  axes_crazy --> dead_messed_up
  dead_messed_up --> bone_speaker
  dead_messed_up --> full_of_fire
  dead_messed_up --> somebody_knocked
  asking_around --> a_word_in_the_wrong_ear
  someone_elses_business --> asking_around
  someone_elses_business --> everyone_has_a_price
  not_you_again --> everyone_has_a_price
  a_word_in_the_wrong_ear --> nobody_in_particular
  mapmaking --> someone_elses_business
  suicidal_goblins --> digging_instead_of_running
  digging_instead_of_running --> load_bearing_grudges
  digging_instead_of_running --> group_cowardice
  orc_meaning --> doing_this_before
  doing_this_before --> losing_it
  doing_this_before --> standing_still_on_purpose
  throwing_buddies --> second_axe_radical
  second_axe_radical --> getting_it_back
  second_axe_radical --> sharper_wobbling
  axes --> bigger_trolls
  bigger_trolls --> trolls_arguing_less
  bigger_trolls --> personal_space_issues
  my_little_friend --> meaner_little_friend
  meaner_little_friend --> actual_leadership_one_head_only
  meaner_little_friend --> the_other_heads_turn
  dead_messed_up --> dead_owe_us
  dead_owe_us --> worse_reputation
  dead_owe_us --> longer_contract
  full_of_fire --> even_more_fire
  even_more_fire --> very_trusting_volunteer
  even_more_fire --> bigger_everything
  classDef shared fill:#e8e2d0,stroke:#8a7a55,color:#222
  classDef ending fill:#f3d36b,stroke:#9a6b00,color:#222,stroke-width:2px
  class mapmaking,tree_hugging,bridge_building,wall_building,tower_building,not_you_again,hammers_of_glory,joy_making,happiness,pyromancy,cryomancy,sky_argument,insanity,a_word_in_the_wrong_ear,asking_around,everyone_has_a_price,nobody_in_particular,someone_elses_business shared
  class somebody_knocked ending
```

## The Kingdom's tree

Shared advances are pale; the ending advance is gold.

```mermaid
flowchart LR
  mapmaking["Mapmaking<br/>25"]
  tree_hugging["Tree-Hugging<br/>55"]
  bridge_building["Bridge Building<br/>45"]
  wall_building["Wall Building<br/>75"]
  tower_building["Tower Building<br/>115"]
  not_you_again["Not You Again!<br/>45"]
  hammers_of_glory["Hammers of Glory<br/>85"]
  joy_making["Joy Making<br/>65"]
  happiness["Happiness<br/>105"]
  pyromancy["Setting Things Alight<br/>165"]
  cryomancy["The Cold Shoulder<br/>180"]
  sky_argument["The Argument With The Sky<br/>70"]
  insanity["Insanity<br/>150"]
  first_human["First Human<br/>0"]
  brotherhood["Brotherhood<br/>30"]
  join_army["Join the Army<br/>55"]
  bunches_footmen["Bunches of Footmen<br/>88"]
  ten_heads["10 Heads are Better than One<br/>128"]
  see_the_world["See the World<br/>30"]
  archery["Archery<br/>40"]
  pointed_ears["Pointed Ears Anyone?<br/>65"]
  arrows_glory["Arrows to Glory<br/>90"]
  horses_sneeze["Horses Make Me Sneeze<br/>50"]
  let_us_ride["Let us Ride!<br/>85"]
  run_you_through["We'll Run You Through!<br/>125"]
  rumbling_voice["Rumbling Voice<br/>100"]
  lordship["Lordship<br/>150"]
  do_not_touch["Do Not Touch That<br/>200"]
  a_word_in_the_wrong_ear["A Word In The Wrong Ear<br/>120"]
  asking_around["Asking Around<br/>85"]
  everyone_has_a_price["Everyone Has A Price<br/>110"]
  nobody_in_particular["Nobody In Particular<br/>160"]
  someone_elses_business["Someone Else's Business<br/>60"]
  holding_the_line_longer["Holding the Line Longer<br/>60"]
  standing_closer_together["Standing Closer Together<br/>95"]
  yelling_as_a_tactic["Yelling as a Tactic<br/>95"]
  bigger_bow["Bigger Bow<br/>65"]
  aiming_up_not_at["Aiming Up, Not At<br/>100"]
  fewer_better_arrows["Fewer, Better Arrows<br/>100"]
  better_horse["A Better Horse<br/>65"]
  pointier_stick["Pointier Stick<br/>100"]
  going_first_badly["Going First, Badly<br/>100"]
  run_you_through_again["We'll Run You Through, Again<br/>110"]
  fewer_doubts["Fewer Doubts<br/>145"]
  healing_while_winning["Healing While Winning<br/>145"]
  rumbling_voice_louder["Rumbling Voice, Louder<br/>115"]
  fighting_while_talking["Fighting While Talking<br/>150"]
  reading_ahead["Reading Ahead<br/>150"]
  mapmaking --> tree_hugging
  mapmaking --> bridge_building
  bridge_building --> wall_building
  wall_building --> tower_building
  mapmaking --> not_you_again
  not_you_again --> hammers_of_glory
  tree_hugging --> joy_making
  joy_making --> happiness
  insanity --> pyromancy
  insanity --> cryomancy
  pyromancy --> sky_argument
  cryomancy --> sky_argument
  happiness --> insanity
  first_human --> brotherhood
  brotherhood --> join_army
  join_army --> bunches_footmen
  bunches_footmen --> ten_heads
  first_human --> see_the_world
  first_human --> archery
  archery --> pointed_ears
  pointed_ears --> arrows_glory
  first_human --> horses_sneeze
  horses_sneeze --> let_us_ride
  let_us_ride --> run_you_through
  join_army --> run_you_through
  see_the_world --> rumbling_voice
  join_army --> rumbling_voice
  rumbling_voice --> lordship
  lordship --> do_not_touch
  insanity --> do_not_touch
  asking_around --> a_word_in_the_wrong_ear
  someone_elses_business --> asking_around
  someone_elses_business --> everyone_has_a_price
  not_you_again --> everyone_has_a_price
  a_word_in_the_wrong_ear --> nobody_in_particular
  mapmaking --> someone_elses_business
  first_human --> holding_the_line_longer
  holding_the_line_longer --> standing_closer_together
  holding_the_line_longer --> yelling_as_a_tactic
  archery --> bigger_bow
  bigger_bow --> aiming_up_not_at
  bigger_bow --> fewer_better_arrows
  horses_sneeze --> better_horse
  better_horse --> pointier_stick
  better_horse --> going_first_badly
  run_you_through --> run_you_through_again
  run_you_through_again --> fewer_doubts
  run_you_through_again --> healing_while_winning
  rumbling_voice --> rumbling_voice_louder
  rumbling_voice_louder --> fighting_while_talking
  rumbling_voice_louder --> reading_ahead
  classDef shared fill:#e8e2d0,stroke:#8a7a55,color:#222
  classDef ending fill:#f3d36b,stroke:#9a6b00,color:#222,stroke-width:2px
  class mapmaking,tree_hugging,bridge_building,wall_building,tower_building,not_you_again,hammers_of_glory,joy_making,happiness,pyromancy,cryomancy,sky_argument,insanity,a_word_in_the_wrong_ear,asking_around,everyone_has_a_price,nobody_in_particular,someone_elses_business shared
  class do_not_touch ending
```

## The Hive's tree

Shared advances are pale; the ending advance is gold.

```mermaid
flowchart LR
  mapmaking["Mapmaking<br/>25"]
  tree_hugging["Tree-Hugging<br/>55"]
  bridge_building["Bridge Building<br/>45"]
  wall_building["Wall Building<br/>75"]
  tower_building["Tower Building<br/>115"]
  not_you_again["Not You Again!<br/>45"]
  hammers_of_glory["Hammers of Glory<br/>85"]
  joy_making["Joy Making<br/>65"]
  happiness["Happiness<br/>105"]
  pyromancy["Setting Things Alight<br/>165"]
  cryomancy["The Cold Shoulder<br/>180"]
  sky_argument["The Argument With The Sky<br/>70"]
  insanity["Insanity<br/>150"]
  first_hivekin["There Was A Hive<br/>0"]
  caste_fodder["A Shape For This<br/>20"]
  caste_soldier["A Sturdier Shape<br/>45"]
  always_this_many["There Were Always This Many<br/>40"]
  assumed_fewer["You Had Assumed Fewer<br/>80"]
  caste_spitter["A Shape That Reaches<br/>50"]
  caste_burrower["The Ground Was Already Hollow<br/>65"]
  caste_riptide["A Shape That Opens Other Shapes<br/>70"]
  burrower_veteran["The Last Tile Forgotten<br/>90"]
  caste_bloat["A Shape That Empties Once<br/>95"]
  burrower_deep["Further Down<br/>120"]
  burrower_ambush["Already Waiting<br/>120"]
  caste_elite["The Best Shape So Far<br/>85"]
  caste_broodlord["A Shape With Four Arms<br/>130"]
  caste_warden["A Shape That Dissolves Things<br/>140"]
  caste_princess["A Shape That Waits<br/>110"]
  all_is_the_hive["All Is The Hive<br/>100"]
  a_word_in_the_wrong_ear["A Word In The Wrong Ear<br/>120"]
  asking_around["Asking Around<br/>85"]
  everyone_has_a_price["Everyone Has A Price<br/>110"]
  nobody_in_particular["Nobody In Particular<br/>160"]
  someone_elses_business["Someone Else's Business<br/>60"]
  fodder_hardened["A Thicker Shell<br/>60"]
  fodder_swarm["More of the Same Shape<br/>95"]
  fodder_burst["A Shell That Does Not Hold<br/>95"]
  soldier_seasoned["A Shape That Has Been Used<br/>70"]
  soldier_reaver["The Blade Gets Longer<br/>105"]
  soldier_carapace["The Shell Gets Wider<br/>105"]
  spitter_long["A Longer Reach<br/>75"]
  spitter_corrosive["A Sharper Fluid<br/>110"]
  spitter_volley["Several at Once<br/>110"]
  elite_crested["A Taller Crest<br/>100"]
  elite_warform["The Blades Come Apart<br/>140"]
  elite_bulwark["The Plates Come Together<br/>140"]
  broodlord_grown["Still Growing<br/>130"]
  broodlord_many["Two More Arms<br/>170"]
  broodlord_keeper["Tending What It Spawned<br/>170"]
  warden_tempered["A Longer Cure<br/>140"]
  warden_purging["Nothing Stays<br/>180"]
  warden_anchored["A Shape That Stays<br/>180"]
  mapmaking --> tree_hugging
  mapmaking --> bridge_building
  bridge_building --> wall_building
  wall_building --> tower_building
  mapmaking --> not_you_again
  not_you_again --> hammers_of_glory
  tree_hugging --> joy_making
  joy_making --> happiness
  insanity --> pyromancy
  insanity --> cryomancy
  pyromancy --> sky_argument
  cryomancy --> sky_argument
  happiness --> insanity
  first_hivekin --> caste_fodder
  caste_fodder --> caste_soldier
  caste_soldier --> always_this_many
  always_this_many --> assumed_fewer
  caste_fodder --> caste_spitter
  caste_fodder --> caste_burrower
  caste_soldier --> caste_riptide
  caste_burrower --> burrower_veteran
  caste_spitter --> caste_bloat
  burrower_veteran --> burrower_deep
  burrower_veteran --> burrower_ambush
  caste_soldier --> caste_elite
  caste_elite --> caste_broodlord
  caste_elite --> caste_warden
  hammers_of_glory --> caste_warden
  caste_elite --> caste_princess
  happiness --> caste_princess
  caste_soldier --> all_is_the_hive
  asking_around --> a_word_in_the_wrong_ear
  someone_elses_business --> asking_around
  someone_elses_business --> everyone_has_a_price
  not_you_again --> everyone_has_a_price
  a_word_in_the_wrong_ear --> nobody_in_particular
  mapmaking --> someone_elses_business
  caste_fodder --> fodder_hardened
  fodder_hardened --> fodder_swarm
  fodder_hardened --> fodder_burst
  caste_soldier --> soldier_seasoned
  soldier_seasoned --> soldier_reaver
  soldier_seasoned --> soldier_carapace
  caste_spitter --> spitter_long
  spitter_long --> spitter_corrosive
  spitter_long --> spitter_volley
  caste_elite --> elite_crested
  elite_crested --> elite_warform
  elite_crested --> elite_bulwark
  caste_broodlord --> broodlord_grown
  broodlord_grown --> broodlord_many
  broodlord_grown --> broodlord_keeper
  caste_warden --> warden_tempered
  warden_tempered --> warden_purging
  warden_tempered --> warden_anchored
  classDef shared fill:#e8e2d0,stroke:#8a7a55,color:#222
  classDef ending fill:#f3d36b,stroke:#9a6b00,color:#222,stroke-width:2px
  class mapmaking,tree_hugging,bridge_building,wall_building,tower_building,not_you_again,hammers_of_glory,joy_making,happiness,pyromancy,cryomancy,sky_argument,insanity,a_word_in_the_wrong_ear,asking_around,everyone_has_a_price,nobody_in_particular,someone_elses_business shared
  class all_is_the_hive ending
```

## The Wandering Folk's tree

Shared advances are pale; the ending advance is gold.

```mermaid
flowchart LR
  mapmaking["Mapmaking<br/>25"]
  tree_hugging["Tree-Hugging<br/>55"]
  bridge_building["Bridge Building<br/>45"]
  wall_building["Wall Building<br/>75"]
  tower_building["Tower Building<br/>115"]
  not_you_again["Not You Again!<br/>45"]
  hammers_of_glory["Hammers of Glory<br/>85"]
  joy_making["Joy Making<br/>65"]
  happiness["Happiness<br/>105"]
  pyromancy["Setting Things Alight<br/>165"]
  cryomancy["The Cold Shoulder<br/>180"]
  sky_argument["The Argument With The Sky<br/>70"]
  insanity["Insanity<br/>150"]
  a_word_in_the_wrong_ear["A Word In The Wrong Ear<br/>120"]
  asking_around["Asking Around<br/>85"]
  everyone_has_a_price["Everyone Has A Price<br/>110"]
  first_wanderers["Whoever Was Left<br/>0"]
  caravan_building["Somewhere To Ask From<br/>80"]
  tier_skirmisher["The First Ones Who Stayed<br/>20"]
  tier_warband["A Proper Line<br/>45"]
  tier_slinger["Aim, Borrowed<br/>50"]
  tier_outcast["Exile, Reclassified<br/>85"]
  tier_brute["The One-Headed Sort<br/>95"]
  signature_mystic["Taught By Watching<br/>100"]
  mystic_exorcism["Sending Them Back<br/>90"]
  signature_champion["An Order Of One<br/>125"]
  signature_bonebound["A Guide, Picked Up<br/>130"]
  signature_drake["Caught, Not Bred<br/>185"]
  nowhere_left_but_up["Nowhere Left But Up<br/>200"]
  tier_corsair["A Fee, Negotiated<br/>70"]
  tier_collector["The Debt Comes Due<br/>90"]
  nobody_in_particular["Nobody In Particular<br/>160"]
  someone_elses_business["Someone Else's Business<br/>60"]
  wf_skirmisher_paid["Regular Wages<br/>60"]
  wf_skirmisher_cutpurse["Finders, Keepers<br/>95"]
  wf_skirmisher_rearguard["Paid to Be Last<br/>95"]
  warband_seasoned["Another Season Out<br/>70"]
  warband_caravanguard["Standing Contract<br/>105"]
  warband_sergeant["Appointed Without Ceremony<br/>105"]
  slinger_steady["Fewer Misses<br/>75"]
  slinger_quiver["Bought in Bulk<br/>110"]
  slinger_marksman["Paid Per Hit<br/>110"]
  outcast_hardened["Exile, Extended<br/>100"]
  outcast_grudge["A Debt From the Old Place<br/>140"]
  outcast_ironback["Dressed for the Road<br/>140"]
  wf_brute_seasoned["A Larger Share<br/>110"]
  wf_brute_hauler["Carries the Load<br/>150"]
  wf_brute_wrecker["Hired for Walls<br/>150"]
  bonebound_charmed["More Beads, Fewer Questions<br/>130"]
  bonebound_regrowing["Pays for Itself<br/>170"]
  bonebound_rattling["Terms and Conditions Apply<br/>170"]
  drake_harnessed["A Better Saddle<br/>150"]
  drake_courier["Express Rates<br/>190"]
  drake_fire["Danger Pay<br/>190"]
  mapmaking --> tree_hugging
  mapmaking --> bridge_building
  bridge_building --> wall_building
  wall_building --> tower_building
  mapmaking --> not_you_again
  not_you_again --> hammers_of_glory
  tree_hugging --> joy_making
  joy_making --> happiness
  insanity --> pyromancy
  insanity --> cryomancy
  pyromancy --> sky_argument
  cryomancy --> sky_argument
  happiness --> insanity
  asking_around --> a_word_in_the_wrong_ear
  someone_elses_business --> asking_around
  someone_elses_business --> everyone_has_a_price
  not_you_again --> everyone_has_a_price
  first_wanderers --> caravan_building
  wall_building --> caravan_building
  first_wanderers --> tier_skirmisher
  tier_skirmisher --> tier_warband
  tier_skirmisher --> tier_slinger
  tier_warband --> tier_outcast
  tier_outcast --> tier_brute
  tier_warband --> signature_mystic
  signature_mystic --> mystic_exorcism
  tier_outcast --> signature_champion
  tier_brute --> signature_bonebound
  signature_bonebound --> signature_drake
  caravan_building --> nowhere_left_but_up
  signature_champion --> nowhere_left_but_up
  tier_warband --> tier_corsair
  tier_outcast --> tier_collector
  a_word_in_the_wrong_ear --> nobody_in_particular
  mapmaking --> someone_elses_business
  tier_skirmisher --> wf_skirmisher_paid
  wf_skirmisher_paid --> wf_skirmisher_cutpurse
  wf_skirmisher_paid --> wf_skirmisher_rearguard
  tier_warband --> warband_seasoned
  warband_seasoned --> warband_caravanguard
  warband_seasoned --> warband_sergeant
  tier_slinger --> slinger_steady
  slinger_steady --> slinger_quiver
  slinger_steady --> slinger_marksman
  tier_outcast --> outcast_hardened
  outcast_hardened --> outcast_grudge
  outcast_hardened --> outcast_ironback
  tier_brute --> wf_brute_seasoned
  wf_brute_seasoned --> wf_brute_hauler
  wf_brute_seasoned --> wf_brute_wrecker
  signature_bonebound --> bonebound_charmed
  bonebound_charmed --> bonebound_regrowing
  bonebound_charmed --> bonebound_rattling
  signature_drake --> drake_harnessed
  drake_harnessed --> drake_courier
  drake_harnessed --> drake_fire
  classDef shared fill:#e8e2d0,stroke:#8a7a55,color:#222
  classDef ending fill:#f3d36b,stroke:#9a6b00,color:#222,stroke-width:2px
  class mapmaking,tree_hugging,bridge_building,wall_building,tower_building,not_you_again,hammers_of_glory,joy_making,happiness,pyromancy,cryomancy,sky_argument,insanity,a_word_in_the_wrong_ear,asking_around,everyone_has_a_price,nobody_in_particular,someone_elses_business shared
  class nowhere_left_but_up ending
```

## The Unbound's tree

Shared advances are pale; the ending advance is gold.

```mermaid
flowchart LR
  mapmaking["Mapmaking<br/>25"]
  tree_hugging["Tree-Hugging<br/>55"]
  bridge_building["Bridge Building<br/>45"]
  wall_building["Wall Building<br/>75"]
  tower_building["Tower Building<br/>115"]
  not_you_again["Not You Again!<br/>45"]
  hammers_of_glory["Hammers of Glory<br/>85"]
  joy_making["Joy Making<br/>65"]
  happiness["Happiness<br/>105"]
  pyromancy["Setting Things Alight<br/>165"]
  cryomancy["The Cold Shoulder<br/>180"]
  sky_argument["The Argument With The Sky<br/>70"]
  insanity["Insanity<br/>150"]
  a_word_in_the_wrong_ear["A Word In The Wrong Ear<br/>120"]
  asking_around["Asking Around<br/>85"]
  everyone_has_a_price["Everyone Has A Price<br/>110"]
  first_unbound["It Did Not Stay Gone<br/>0"]
  tier_revenant["One Who Returns<br/>25"]
  tier_sylph["Hard To Pin Down<br/>45"]
  tier_naiad["Wherever The Water Is<br/>65"]
  tier_yaksha["What Was Left To Guard<br/>85"]
  tier_jinn["A Binding, Offered<br/>90"]
  retrieval_circle["A Place To Call Back To<br/>55"]
  sigil_bound["Sigil-Bound<br/>80"]
  anchor_totem["Something To Hold Onto<br/>130"]
  the_ankh["The Ankh<br/>150"]
  archon_tech["A Ruler, Assembled<br/>220"]
  tier_drowned["Already Occupied<br/>85"]
  tier_cairn["What It Guards Now<br/>95"]
  arrangement_permanent["The Arrangement Became Permanent<br/>200"]
  nobody_in_particular["Nobody In Particular<br/>160"]
  someone_elses_business["Someone Else's Business<br/>60"]
  revenant_settled["Set More Firmly<br/>60"]
  revenant_insistent["It Will Be Back<br/>95"]
  revenant_clinging["Will Not Be Moved<br/>95"]
  sylph_quickened["Faster Than Noticed<br/>70"]
  sylph_gale["Weather With Intent<br/>105"]
  sylph_stilled["Weather Declined<br/>105"]
  naiad_deepened["Further Down<br/>80"]
  naiad_tidal["Pulled By Something Else<br/>115"]
  naiad_still["Does Not Recede<br/>115"]
  yaksha_posted["Posted Properly<br/>100"]
  yaksha_immovable["Does Not Yield<br/>140"]
  yaksha_reckoner["Settles Accounts<br/>140"]
  jinn_practiced["Longer on the Terms<br/>110"]
  jinn_fineprint["The Reading Is Literal<br/>150"]
  jinn_taker["Granted, As Specified<br/>150"]
  mapmaking --> tree_hugging
  mapmaking --> bridge_building
  bridge_building --> wall_building
  wall_building --> tower_building
  mapmaking --> not_you_again
  not_you_again --> hammers_of_glory
  tree_hugging --> joy_making
  joy_making --> happiness
  insanity --> pyromancy
  insanity --> cryomancy
  pyromancy --> sky_argument
  cryomancy --> sky_argument
  happiness --> insanity
  asking_around --> a_word_in_the_wrong_ear
  someone_elses_business --> asking_around
  someone_elses_business --> everyone_has_a_price
  not_you_again --> everyone_has_a_price
  first_unbound --> tier_revenant
  first_unbound --> tier_sylph
  tier_revenant --> tier_naiad
  tier_revenant --> tier_yaksha
  tier_revenant --> tier_jinn
  first_unbound --> retrieval_circle
  retrieval_circle --> sigil_bound
  tier_yaksha --> anchor_totem
  sigil_bound --> the_ankh
  anchor_totem --> the_ankh
  the_ankh --> archon_tech
  tier_jinn --> archon_tech
  tier_naiad --> tier_drowned
  tier_yaksha --> tier_cairn
  archon_tech --> arrangement_permanent
  a_word_in_the_wrong_ear --> nobody_in_particular
  mapmaking --> someone_elses_business
  tier_revenant --> revenant_settled
  revenant_settled --> revenant_insistent
  revenant_settled --> revenant_clinging
  tier_sylph --> sylph_quickened
  sylph_quickened --> sylph_gale
  sylph_quickened --> sylph_stilled
  tier_naiad --> naiad_deepened
  naiad_deepened --> naiad_tidal
  naiad_deepened --> naiad_still
  tier_yaksha --> yaksha_posted
  yaksha_posted --> yaksha_immovable
  yaksha_posted --> yaksha_reckoner
  tier_jinn --> jinn_practiced
  jinn_practiced --> jinn_fineprint
  jinn_practiced --> jinn_taker
  classDef shared fill:#e8e2d0,stroke:#8a7a55,color:#222
  classDef ending fill:#f3d36b,stroke:#9a6b00,color:#222,stroke-width:2px
  class mapmaking,tree_hugging,bridge_building,wall_building,tower_building,not_you_again,hammers_of_glory,joy_making,happiness,pyromancy,cryomancy,sky_argument,insanity,a_word_in_the_wrong_ear,asking_around,everyone_has_a_price,nobody_in_particular,someone_elses_business shared
  class arrangement_permanent ending
```

## Shared advances

| Advance | Cost | Needs | Units | Structures | Effect | Depth | Flavour |
|---|---|---|---|---|---|---|---|
| **Mapmaking** `mapmaking` | 25 | -- | A Raft (Mostly), The Committee Barge, Tide-caste, The Ferry Contract, The Ferryman's Due | -- | mapmaking | 0 | The world turns out to have a shape. Everyone is a little put out about it. |
| **Bridge Building** `bridge-building` | 45 | Mapmaking | -- | Attempted Outpost, Forward Depot, The Forward Burrow, The Waystation, The Far Door | bridges | 1 | Walking around the swamp was, in hindsight, a choice. |
| **Not You Again!** `not-you-again` | 45 | Mapmaking | -- | Goblin Treasury, Simple Market, The First Ledger, The Rendering Pit, The Strongbox Wagon, The Tithe Basin | -- | 1 | The same coin keeps turning up. Eventually somebody scratches a number on it and the whole economy follows. |
| **Tree-Hugging** `tree-hugging` | 55 | Mapmaking | -- | Granary | terraform | 1 | If you do not eat the whole forest immediately, there is more forest later. |
| **Someone Else's Business** `someone-elses-business` | 60 | Mapmaking | Skulker, Factor, Mimic-caste, Tag-Along, Borrowed Face | -- | -- | 1 | It turns out you can simply walk over and look. Nobody has written down a rule against it, which everyone agrees is an oversight, and nobody wants to be the one to write it down in case somebody asks how they knew it was needed. |
| **Joy Making** `joy-making` | 65 | Tree-Hugging | -- | Totem of Managed Feelings, Chapel of Mild Optimism, The Hum, The Shared Fire, The Quiet Room | -- | 2 | Morale is discovered, immediately weaponised, and then regulated. |
| **Wall Building** `wall-building` | 75 | Bridge Building | -- | Walls, Broken Catapult, The Narrowing, The Circled Wagons, The Drawn Line | -- | 2 | A bridge, but standing up and unwelcoming. The Horde attends the same lecture and comes away with a catapult. |
| **Hammers of Glory** `hammers-of-glory` | 85 | Not You Again! | -- | The Thinking Rock, Hall of Careful Notes, The Unfinished Cathedral, The Scent Record, The Route Book, The Wall of Names | -- | 2 | It emerges you can build a place specifically for thinking in. The hammers were, in the end, the easy part. |
| **Asking Around** `asking-around` | 85 | Someone Else's Business | -- | -- | gossip | 2 | People will tell you a startling amount about their neighbours if you stand near them and look interested. They will tell you more if you buy the next round, but that is a separate advance and somebody is still costing it. |
| **Everyone Has A Price** `everyone-has-a-price` | 110 | Someone Else's Business, Not You Again! | -- | -- | turning | 2 | Somebody worked out that a soldier is a person, and that a person who is paid once a season can be paid twice. The second payment is the interesting one, and nobody has yet found the argument against it. |
| **Happiness** `happiness` | 105 | Joy Making | -- | -- | contentment | 3 | Formal proof that people who are not miserable work slightly harder. |
| **Tower Building** `tower-building` | 115 | Wall Building | -- | Goblin Vault, Reinforced, Slightly Complicated Market, The Yelling Wall, The Greater Rendering, The Toll Post, The Tithe Vault | watchtower, channels | 3 | A wall, but taller and lonelier. |
| **A Word In The Wrong Ear** `a-word-in-the-wrong-ear` | 120 | Asking Around | -- | -- | incite | 3 | Nothing is invented and nothing is even untrue. The trick is only to mention the right grievance to the right person at the right hour, and then to be somewhere else by the time they have finished agreeing with themselves. |
| **Insanity** `insanity` | 150 | Happiness | -- | Considerably Larger Totem, Cathedral of Firm Conviction, The Long Peace, The Deeper Hum, The Big Tent, The Long Conversation | berserk | 4 | Happiness, taken one step further than anyone recommended. |
| **Nobody In Particular** `nobody-in-particular` | 160 | A Word In The Wrong Ear | Nobody, Intelligencer, Hollow-caste, Off The Books, The Unreturned | -- | unseen | 4 | The discovery is not a method, it is a posture. Walk as though you have every right to be there and are faintly bored of being there, and people will look directly at you and later be quite certain the room was empty. |
| **Setting Things Alight** `pyromancy` | 165 | Insanity | -- | -- | pyromancy | 5 | Fire was always available. What is new is doing it to somebody deliberately, from a distance, and then walking away while it continues. |
| **The Cold Shoulder** `cryomancy` | 180 | Insanity | -- | -- | cryomancy | 5 | Nobody has worked out how to make a thing colder. They have worked out how to make a thing very slow, which for military purposes is the same discovery. |
| **The Argument With The Sky** `sky-argument` | 70 | Setting Things Alight, The Cold Shoulder | -- | The Argument With The Sky | folly | 6 | Fire and cold were each mastered separately and immediately turned on each other. The weather has held a grudge ever since. |

## Horde advances

| Advance | Cost | Needs | Units | Structures | Effect | Depth | Flavour |
|---|---|---|---|---|---|---|---|
| **First Orc** `first-orc` | 0 | -- | Peon, Goblin | -- | -- | 0 | There is an orc. This took considerably longer than you would expect. |
| **Goblin "Smarts"** `goblin-smarts` | 20 | First Orc | Two Goblins, Three Goblins, Goblin Scout | -- | -- | 1 | The goblins work it out first. Nobody enjoys this. |
| **The Meaning of Orc** `orc-meaning` | 25 | First Orc | Orc | -- | -- | 1 | A long night of reflection concludes that an orc is a thing that hits. |
| **Let's Orc Together** `orc-together` | 40 | The Meaning of Orc | Two Orcs | -- | -- | 2 | Two orcs can stand in the same place. Nothing is ever the same again. |
| **"Suicidal" Goblins** `suicidal-goblins` | 45 | Goblin "Smarts" | Five Goblins, Goblin Sapper | -- | -- | 2 | The quotation marks are load-bearing. Nobody has explained them. |
| **To Be An Orc** `to-be-an-orc` | 45 | The Meaning of Orc | -- | Barracks, Orc Posting, The Loudest Rock | -- | 2 | It emerges that an orc can be trained, which is to say shouted at on purpose. |
| **Axes** `axes` | 50 | The Meaning of Orc | Troll | -- | -- | 2 | Sharpened on one side. The Horde considers this its finest hour so far. |
| **Doing This Before** `doing-this-before` | 65 | The Meaning of Orc | -- | -- | upgrade | 2 | The Horde's closest thing to an education system. |
| **Idiots Stick Together** `idiots-stick-together` | 60 | Let's Orc Together | Three Orcs | -- | -- | 3 | Three. The number is three. It comes after the other two. |
| **Throwing Buddies** `throwing-buddies` | 65 | Axes | Axethrower, Two Axethrowers, The Big Angry Boat | -- | -- | 3 | The axe goes away from you. This is the entire discovery. |
| **Digging Instead of Running** `digging-instead-of-running` | 70 | "Suicidal" Goblins | -- | -- | upgrade | 3 | Still carries the explosives. Now also carries a shovel. Somehow this was seen as progress. |
| **Bigger Trolls** `bigger-trolls` | 70 | Axes | -- | -- | upgrade | 3 | Heals just as fast, dies slightly less first. |
| **Axes Make You Crazy** `axes-crazy` | 80 | Axes | Two Trolls, Three Trolls | The Bonepit | swampy | 3 | Correlation is established. Causation is declared uninteresting. |
| **Underground Smarts** `underground-smarts` | 95 | "Suicidal" Goblins | Two Goblin Sappers, Goblin Catapult | The Considerably Bigger Rock | volatile | 3 | Everything is better underground, where nobody can see how it is going. |
| **Losing It** `losing-it` | 100 | Doing This Before | -- | -- | upgrade | 3 | Regrets nothing. Will regret this specifically, briefly. |
| **Standing Still On Purpose** `standing-still-on-purpose` | 100 | Doing This Before | -- | -- | upgrade | 3 | Finally, an orc who waits. |
| **A Second Axe (Radical)** `second-axe-radical` | 75 | Throwing Buddies | -- | -- | upgrade | 4 | A genuine institutional breakthrough. |
| **The Next Level of Stupid** `next-level-stupid` | 85 | Idiots Stick Together | Four Orcs | -- | -- | 4 | Four orcs. The Horde is officially past what its hands can represent. |
| **My Little Friend** `my-little-friend` | 95 | Throwing Buddies | Three Axethrowers, Ogre | -- | -- | 4 | Every orc should have someone larger standing behind them. |
| **Trolls Arguing Less** `trolls-arguing-less` | 105 | Bigger Trolls | -- | -- | upgrade | 4 | Annoyingly, the optimal troll. |
| **Personal Space Issues** `personal-space-issues` | 105 | Bigger Trolls | -- | -- | upgrade | 4 | Doesn't need to argue. Just needs to lean on you. |
| **Load-Bearing Grudges** `load-bearing-grudges` | 110 | Digging Instead of Running | -- | -- | upgrade | 4 | Bigger bang, same nerves. |
| **Group Cowardice** `group-cowardice` | 110 | Digging Instead of Running | -- | -- | upgrade | 4 | Misery, appropriately, loves company. |
| **The Dead are Messed Up** `dead-messed-up` | 130 | To Be An Orc, Axes Make You Crazy | Death Knight | The Bargain Stone | bargain | 4 | A finding delivered with unusual confidence and no supporting evidence. |
| **Meaner Little Friend** `meaner-little-friend` | 80 | My Little Friend | -- | -- | upgrade | 5 | Two heads, two targets, finally consistent. |
| **Somebody Knocked** `somebody-knocked` | 100 | The Dead are Messed Up | -- | The Knocking Stones, The Pit of Offerings, The Demonic Portal | ending | 5 | Something under the ground knocked. An orc knocked back. Neither of them has been able to stop since. |
| **The Dead Owe Us** `dead-owe-us` | 100 | The Dead are Messed Up | -- | -- | upgrade | 5 | Formerly a person. Currently a policy. Now also a pyramid scheme. |
| **Beyond Stupid** `beyond-stupid` | 105 | The Next Level of Stupid | Six Orcs | -- | -- | 5 | Six orcs, achieved by doing three orcs twice and refusing to elaborate. |
| **Getting It Back** `getting-it-back` | 115 | A Second Axe (Radical) | -- | -- | upgrade | 5 | Someone finally asked "then why not just pick it up." |
| **Sharper Wobbling** `sharper-wobbling` | 115 | A Second Axe (Radical) | -- | -- | upgrade | 5 | Aerodynamically dubious. Effective anyway. |
| **The Unpopular Sort** `bone-speaker` | 140 | The Dead are Messed Up | Bone-Speaker | -- | -- | 5 | Someone has to send them back. This has never been a popular job. It has always, nonetheless, been a job. |
| **Improvements to the Club** `club-improvement` | 150 | My Little Friend | -- | -- | clubs | 5 | Three of them, and no agreement on which is best. The argument is ongoing and occasionally on fire. |
| **Full of Fire** `full-of-fire` | 185 | The Dead are Messed Up | Two Death Knights, Dragon | The Long March | -- | 5 | The Horde has one plan for the late game and has now finished writing it down. |
| **Actual Leadership (One Head Only)** `actual-leadership-one-head-only` | 120 | Meaner Little Friend | -- | -- | upgrade | 6 | One head does the yelling. The other still just eats. |
| **The Other Head's Turn** `the-other-heads-turn` | 120 | Meaner Little Friend | -- | -- | upgrade | 6 | Surrounding it was, in retrospect, the mistake. |
| **Not Just Stupid Anymore** `not-just-stupid` | 132 | Beyond Stupid | Eight Orcs | -- | coordination | 6 | Eight orcs, all walking the same way. Historians will not believe this part. |
| **Worse Reputation** `worse-reputation` | 140 | The Dead Owe Us | -- | -- | upgrade | 6 | Doesn't need to win the fight. Just needs you to hesitate. |
| **A Longer Contract** `longer-contract` | 140 | The Dead Owe Us | -- | -- | upgrade | 6 | The pyramid scheme finally has overhead. |
| **Even More Fire** `even-more-fire` | 150 | Full of Fire | -- | -- | upgrade | 6 | The Horde's one plan for the late game, now with more commitment to the bit. |
| **And Stupidity for All** `stupidity-for-all` | 168 | Not Just Stupid Anymore | Ten Orcs | The Yelling Grounds | -- | 7 | Ten orcs. One unit. One extremely large mistake waiting to happen. |
| **A Very Trusting Volunteer** `very-trusting-volunteer` | 190 | Even More Fire | -- | -- | upgrade | 7 | The last step in a very short interview process. |
| **Bigger Everything** `bigger-everything` | 190 | Even More Fire | -- | -- | upgrade | 7 | Finally learns to aim. Nobody asked why it took this long. |

## Kingdom advances

| Advance | Cost | Needs | Units | Structures | Effect | Depth | Flavour |
|---|---|---|---|---|---|---|---|
| **First Human** `first-human` | 0 | -- | Peasant, Footman | -- | -- | 0 | A human, with a name, a trade, and three opinions about the tax code. |
| **Brotherhood** `brotherhood` | 30 | First Human | Two Footmen | -- | -- | 1 | A man may stand beside another man. The paperwork runs to forty pages. |
| **See the World** `see-the-world` | 30 | First Human | Outrider | -- | -- | 1 | Someone should go and look. Someone else should write down what they saw. |
| **Archery** `archery` | 40 | First Human | Archer | -- | -- | 1 | Like Throwing Buddies, except you get to keep the pointy thing. |
| **Horses Make Me Sneeze** `horses-sneeze` | 50 | First Human | Knight | -- | -- | 1 | The Kingdom presses on regardless, eyes streaming, into the age of cavalry. |
| **Holding the Line Longer** `holding-the-line-longer` | 60 | First Human | -- | -- | upgrade | 1 | Still holds the line. Now with opinions about pay AND experience. |
| **Join the Army** `join-army` | 55 | Brotherhood | Three Footmen, The Strongly Worded Frigate | Barracks, Soldier Posting | -- | 2 | See the world. Meet interesting people. Stand extremely close to them. |
| **Pointed Ears Anyone?** `pointed-ears` | 65 | Archery | Two Archers | -- | -- | 2 | An enquiry is opened into who exactly has been helping with the archery. |
| **Bigger Bow** `bigger-bow` | 65 | Archery | -- | -- | upgrade | 2 | Keeps the arrow. Now from further away. |
| **A Better Horse** `better-horse` | 65 | Horses Make Me Sneeze | -- | -- | upgrade | 2 | Expensive, mounted, and now also fast about it. |
| **Let us Ride!** `let-us-ride` | 85 | Horses Make Me Sneeze | Two Knights | -- | -- | 2 | Two knights, riding abreast, at considerable expense to everyone. |
| **Standing Closer Together** `standing-closer-together` | 95 | Holding the Line Longer | -- | -- | upgrade | 2 | The shield was always the point. Someone just did the math. |
| **Yelling as a Tactic** `yelling-as-a-tactic` | 95 | Holding the Line Longer | -- | -- | upgrade | 2 | Morale, it turns out, is mostly volume. |
| **Bunches of Footmen** `bunches-footmen` | 88 | Join the Army | Five Footmen | -- | -- | 3 | The official term is "bunches". The Royal Academy fought this and lost. |
| **Arrows to Glory** `arrows-glory` | 90 | Pointed Ears Anyone? | Three Archers, Ballista | -- | -- | 3 | If one arrow is glory, the correct number of arrows is all of them. |
| **Rumbling Voice** `rumbling-voice` | 100 | See the World, Join the Army | Mage | The Rumbling Archive | -- | 3 | It is discovered that saying things in a deeper voice makes them true. |
| **Aiming Up, Not At** `aiming-up-not-at` | 100 | Bigger Bow | -- | -- | upgrade | 3 | Turns out you don't have to see them to hit them. |
| **Fewer, Better Arrows** `fewer-better-arrows` | 100 | Bigger Bow | -- | -- | upgrade | 3 | Trades the safety net for the satisfaction. |
| **Pointier Stick** `pointier-stick` | 100 | A Better Horse | -- | -- | upgrade | 3 | Deeply committed to being seen being mounted, and now also winning because of it. |
| **Going First, Badly** `going-first-badly` | 100 | A Better Horse | -- | -- | upgrade | 3 | All the commitment of a charge, none of the planning. |
| **We'll Run You Through!** `run-you-through` | 125 | Let us Ride!, Join the Army | Three Knights, Paladin | The Long Vigil | valour | 3 | Shouted in advance, as courtesy demands. |
| **We'll Run You Through, Again** `run-you-through-again` | 110 | We'll Run You Through! | -- | -- | upgrade | 4 | Morally certain, heavily armored, and now also a healthcare plan. |
| **Rumbling Voice, Louder** `rumbling-voice-louder` | 115 | Rumbling Voice | -- | -- | upgrade | 4 | Has read every book in the Kingdom. Started skimming for this one. |
| **10 Heads are Better than One** `ten-heads` | 128 | Bunches of Footmen | Ten Footmen | Hall of Cross-Referenced Notes | coordination | 4 | Ten heads, one direction, and a rota for who carries the flag. |
| **Lordship** `lordship` | 150 | Rumbling Voice | Two Mages, Two Paladins | The Parade Ground, The Learned Committee | -- | 4 | The rumbling voice is given a hat, a title, and a great deal of land. |
| **Fewer Doubts** `fewer-doubts` | 145 | We'll Run You Through, Again | -- | -- | upgrade | 5 | Correct about roughly half of it. The other half doesn't scare him either. |
| **Healing While Winning** `healing-while-winning` | 145 | We'll Run You Through, Again | -- | -- | upgrade | 5 | Multitasking, treated as a holy virtue. |
| **Fighting While Talking** `fighting-while-talking` | 150 | Rumbling Voice, Louder | -- | -- | upgrade | 5 | Still talks the whole time. Somehow also still swings. |
| **Reading Ahead** `reading-ahead` | 150 | Rumbling Voice, Louder | -- | -- | upgrade | 5 | Read the book on getting hit. Skipped straight to the ending. |
| **Do Not Touch That** `do-not-touch` | 200 | Lordship, Insanity | -- | The Committee Chamber, A Very Good Pedestal, The Mysterious Object | ending | 5 | A committee has been formed to establish what it does. So far it has agreed on the wording of the sign. |

## Hive advances

| Advance | Cost | Needs | Units | Structures | Effect | Depth | Flavour |
|---|---|---|---|---|---|---|---|
| **There Was A Hive** `first-hivekin` | 0 | -- | Grub, Worker, Fodder-caste | -- | -- | 0 | There was a hive. This took considerably less deliberation than usual. |
| **A Shape For This** `caste-fodder` | 20 | There Was A Hive | -- | -- | -- | 1 | A shape existed for this. It has been made. |
| **A Sturdier Shape** `caste-soldier` | 45 | A Shape For This | Soldier-caste | The Standing Niche | -- | 2 | The last shape held. A better one was owed regardless. |
| **A Shape That Reaches** `caste-spitter` | 50 | A Shape For This | Spitter-caste | -- | -- | 2 | Distance was the only thing missing. It no longer is. |
| **A Thicker Shell** `fodder-hardened` | 60 | A Shape For This | -- | -- | upgrade | 2 | The shell was cracked. It has been made less cracked. |
| **The Ground Was Already Hollow** `caste-burrower` | 65 | A Shape For This | Burrower-caste | -- | -- | 2 | The ground was already hollow. This was noticed. |
| **There Were Always This Many** `always-this-many` | 40 | A Sturdier Shape | Two Fodder-caste, Three Fodder-caste, Two Soldier-caste | -- | -- | 3 | The Hive has not grown. The Hive has been counted, which is a different thing, and it would prefer the counting to stop. |
| **A Shape That Opens Other Shapes** `caste-riptide` | 70 | A Sturdier Shape | Riptide-caste | -- | -- | 3 | The sea was previously unclaimed. This has been corrected. |
| **A Shape That Has Been Used** `soldier-seasoned` | 70 | A Sturdier Shape | -- | -- | upgrade | 3 | The shape has been used. The shape remembers. |
| **A Longer Reach** `spitter-long` | 75 | A Shape That Reaches | -- | -- | upgrade | 3 | The gland is the same. The neck is longer. |
| **The Best Shape So Far** `caste-elite` | 85 | A Sturdier Shape | Elite-caste | The Hardening Floor | -- | 3 | Better shapes remain possible. This one will do for now. |
| **The Last Tile Forgotten** `burrower-veteran` | 90 | The Ground Was Already Hollow | -- | -- | quiet-sinking | 3 | Where it was is no longer known. This was arranged on purpose. |
| **A Shape That Empties Once** `caste-bloat` | 95 | A Shape That Reaches | Bloat-caste | -- | -- | 3 | Distance solved the reaching problem. Walls remained. This solves that too. |
| **More of the Same Shape** `fodder-swarm` | 95 | A Thicker Shell | -- | -- | upgrade | 3 | One is a shape. Several is a larger shape. |
| **A Shell That Does Not Hold** `fodder-burst` | 95 | A Thicker Shell | -- | -- | upgrade | 3 | It was always going to come apart. Now it comes apart on someone. |
| **All Is The Hive** `all-is-the-hive` | 100 | A Sturdier Shape | -- | The Molting Chamber, The Second Feeding, The Second Queen's Shell | ending | 3 | Two queens should not have been possible. Two queens were possible. All is the Hive and the Hive are all, and if they were capable of joy, they would be reasonably pleased about this. Not excessively. It is, after all, only the one world. |
| **You Had Assumed Fewer** `assumed-fewer` | 80 | There Were Always This Many | Five Fodder-caste, Three Soldier-caste, Two Spitter-caste, Two Elite-caste | -- | -- | 4 | No additional shapes were made for this. You were simply looking at some of them. |
| **A Taller Crest** `elite-crested` | 100 | The Best Shape So Far | -- | -- | upgrade | 4 | The crest is taller. No one has said why that helps. |
| **The Blade Gets Longer** `soldier-reaver` | 105 | A Shape That Has Been Used | -- | -- | upgrade | 4 | The blade is longer. The shell is the same size. This was noted. |
| **The Shell Gets Wider** `soldier-carapace` | 105 | A Shape That Has Been Used | -- | -- | upgrade | 4 | It is difficult to hit. It is also difficult to move. |
| **A Shape That Waits** `caste-princess` | 110 | The Best Shape So Far, Happiness | Princess-caste | The Old Queen's Shell | -- | 4 | She was always going to be needed eventually. Eventually has not arrived. She waits regardless. |
| **A Sharper Fluid** `spitter-corrosive` | 110 | A Longer Reach | -- | -- | upgrade | 4 | It does not strike harder. It simply arrives in more places. |
| **Several at Once** `spitter-volley` | 110 | A Longer Reach | -- | -- | upgrade | 4 | The shape produces less per spit and spits more often. |
| **Further Down** `burrower-deep` | 120 | The Last Tile Forgotten | -- | The Undercity, The Deep Record | deep-burrowing | 4 | Two tiles became three. The ground did not object. |
| **Already Waiting** `burrower-ambush` | 120 | The Last Tile Forgotten | -- | -- | ambush-burrowing | 4 | It was there first. It simply waited to be noticed. |
| **A Shape With Four Arms** `caste-broodlord` | 130 | The Best Shape So Far | Broodlord-caste | The Broodwarmth | -- | 4 | Two arms were doing the work of four. This has been corrected. |
| **A Shape That Dissolves Things** `caste-warden` | 140 | The Best Shape So Far, Hammers of Glory | Warden-caste | -- | -- | 4 | Something was needed against what does not have a shape to begin with. |
| **Still Growing** `broodlord-grown` | 130 | A Shape With Four Arms | -- | -- | upgrade | 5 | It has not stopped growing. No one has asked it to. |
| **The Blades Come Apart** `elite-warform` | 140 | A Taller Crest | -- | -- | upgrade | 5 | It attacks more. It is not clear that it intends to stop. |
| **The Plates Come Together** `elite-bulwark` | 140 | A Taller Crest | -- | -- | upgrade | 5 | The plates overlap. So does the responsibility. |
| **A Longer Cure** `warden-tempered` | 140 | A Shape That Dissolves Things | -- | -- | upgrade | 5 | The secretion is the same. It has had longer to set. |
| **Two More Arms** `broodlord-many` | 170 | Still Growing | -- | -- | upgrade | 6 | There were four arms. This was found insufficient. |
| **Tending What It Spawned** `broodlord-keeper` | 170 | Still Growing | -- | -- | upgrade | 6 | It no longer needs to kill. It has things to tend. |
| **Nothing Stays** `warden-purging` | 180 | A Longer Cure | -- | -- | upgrade | 6 | What it touches does not come back. The shape considers this the point. |
| **A Shape That Stays** `warden-anchored` | 180 | A Longer Cure | -- | -- | upgrade | 6 | It stands where it is. Things that cannot stand there are noted. |

## Wandering Folk advances

| Advance | Cost | Needs | Units | Structures | Effect | Depth | Flavour |
|---|---|---|---|---|---|---|---|
| **Whoever Was Left** `first-wanderers` | 0 | -- | Wanderer, Skirmisher | -- | caravans | 0 | There was no homeland to begin from. This turned out not to matter. |
| **The First Ones Who Stayed** `tier-skirmisher` | 20 | Whoever Was Left | -- | -- | staying | 1 | They were not asked to leave. They left anyway. Close enough. |
| **A Proper Line** `tier-warband` | 45 | The First Ones Who Stayed | Warband | The Hired Post | -- | 2 | Ordinary people, mostly. The paperwork was the only unusual part. |
| **Aim, Borrowed** `tier-slinger` | 50 | The First Ones Who Stayed | Slinger | -- | -- | 2 | Nobody remembers whose technique this originally was. It works regardless. |
| **Regular Wages** `wf-skirmisher-paid` | 60 | The First Ones Who Stayed | -- | -- | upgrade | 2 | Paid on time, which they are not used to, and which they are working out how to exploit. |
| **A Fee, Negotiated** `tier-corsair` | 70 | A Proper Line | Corsair | -- | -- | 3 | The toll was boarding. This was explained in advance, mostly for legal reasons. |
| **Another Season Out** `warband-seasoned` | 70 | A Proper Line | -- | -- | upgrade | 3 | Experience, like everything else, is billed in arrears. |
| **Fewer Misses** `slinger-steady` | 75 | Aim, Borrowed | -- | -- | upgrade | 3 | The arrows are the same. The aim has been paid for. |
| **Somewhere To Ask From** `caravan-building` | 80 | Whoever Was Left, Wall Building | -- | The First Caravan | anyone-parks | 3 | A fort, more or less, except the point of it is conversation. |
| **Exile, Reclassified** `tier-outcast` | 85 | A Proper Line | Outcast | The Wager Ring | -- | 3 | The word "outcast" was already accurate. It was simply adopted. |
| **Finders, Keepers** `wf-skirmisher-cutpurse` | 95 | Regular Wages | -- | -- | upgrade | 3 | Everything on the battlefield is technically unclaimed. |
| **Paid to Be Last** `wf-skirmisher-rearguard` | 95 | Regular Wages | -- | -- | upgrade | 3 | Somebody has to go last. It is in the contract. |
| **Taught By Watching** `signature-mystic` | 100 | A Proper Line | Mystic | The Knotted Record | -- | 3 | No institution agreed to teach this. It was learned regardless, from a distance. |
| **Sending Them Back** `mystic-exorcism` | 90 | Taught By Watching | -- | -- | exorcism | 4 | Nobody taught me this one either. It seems to work, and the alternative is that it keeps happening. |
| **The Debt Comes Due** `tier-collector` | 90 | Exile, Reclassified | Debt Collector | -- | -- | 4 | Every debt is owed to somebody. This one was finally owed to the right people. |
| **The One-Headed Sort** `tier-brute` | 95 | Exile, Reclassified | Brute | The Head Count | -- | 4 | One head was, elsewhere, considered a defect. Here it is simply a head count. |
| **Exile, Extended** `outcast-hardened` | 100 | Exile, Reclassified | -- | -- | upgrade | 4 | Being unwelcome has proven to be a transferable skill. |
| **Standing Contract** `warband-caravanguard` | 105 | Another Season Out | -- | -- | upgrade | 4 | The job was originally to protect the wagons. It has since been extended. |
| **Appointed Without Ceremony** `warband-sergeant` | 105 | Another Season Out | -- | -- | upgrade | 4 | Nobody voted. Several agreed, afterwards. |
| **Bought in Bulk** `slinger-quiver` | 110 | Fewer Misses | -- | -- | upgrade | 4 | Having the arrows turns out to matter. |
| **Paid Per Hit** `slinger-marksman` | 110 | Fewer Misses | -- | -- | upgrade | 4 | Payment is per hit. Misses are not discussed. |
| **An Order Of One** `signature-champion` | 125 | Exile, Reclassified | Champion | -- | -- | 4 | Nobody else was going to found the order. This was considered sufficient reason to do it personally. |
| **A Larger Share** `wf-brute-seasoned` | 110 | The One-Headed Sort | -- | -- | upgrade | 5 | Has been fed on schedule. The results are visible. |
| **A Guide, Picked Up** `signature-bonebound` | 130 | The One-Headed Sort | Bonebound | The Unnamed Marker | -- | 5 | Where it was found has not been disclosed. This is generally considered wise. |
| **A Debt From the Old Place** `outcast-grudge` | 140 | Exile, Extended | -- | -- | upgrade | 5 | It has a specific list of people. It is in no hurry. |
| **Dressed for the Road** `outcast-ironback` | 140 | Exile, Extended | -- | -- | upgrade | 5 | If anyone wants it moved, they will need to move it. |
| **Nowhere Left But Up** `nowhere-left-but-up` | 200 | Somewhere To Ask From, An Order Of One | -- | The Last Map, The Standing Order, The Circling Caravan | ending | 5 | Everyone has joined. There is nowhere further to go and no one left to ask. The caravan keeps moving because stopping was never on the schedule, and one enterprising young beastkin has begun pointing straight up. |
| **More Beads, Fewer Questions** `bonebound-charmed` | 130 | A Guide, Picked Up | -- | -- | upgrade | 6 | Each charm is a favour. They are being collected. |
| **Carries the Load** `wf-brute-hauler` | 150 | A Larger Share | -- | -- | upgrade | 6 | Mostly it carries things. Sometimes it carries people who disagree. |
| **Hired for Walls** `wf-brute-wrecker` | 150 | A Larger Share | -- | -- | upgrade | 6 | Charged by the wall, not by the hour. |
| **Caught, Not Bred** `signature-drake` | 185 | A Guide, Picked Up | Drake | -- | -- | 6 | The drake was not purchased. The drake was convinced. There is a difference, and it involved considerably more fish. |
| **A Better Saddle** `drake-harnessed` | 150 | Caught, Not Bred | -- | -- | upgrade | 7 | Same drake. Better harness. The harness is the product. |
| **Pays for Itself** `bonebound-regrowing` | 170 | More Beads, Fewer Questions | -- | -- | upgrade | 7 | The troll is a long-term investment. |
| **Terms and Conditions Apply** `bonebound-rattling` | 170 | More Beads, Fewer Questions | -- | -- | upgrade | 7 | The noise is considered part of the service. |
| **Express Rates** `drake-courier` | 190 | A Better Saddle | -- | -- | upgrade | 8 | Letters are the product. The drake is the packaging. |
| **Danger Pay** `drake-fire` | 190 | A Better Saddle | -- | -- | upgrade | 8 | Billed separately. Extra for the fire. |

## Unbound advances

| Advance | Cost | Needs | Units | Structures | Effect | Depth | Flavour |
|---|---|---|---|---|---|---|---|
| **It Did Not Stay Gone** `first-unbound` | 0 | -- | Effigy, Domovoi, Revenant | -- | -- | 0 | It did not stay gone. Nobody involved has fully explained why. |
| **One Who Returns** `tier-revenant` | 25 | It Did Not Stay Gone | -- | The Appointed Place, The First Binding | -- | 1 | The name is the whole of the description. It returns. |
| **Hard To Pin Down** `tier-sylph` | 45 | It Did Not Stay Gone | Sylph | -- | -- | 1 | Agreed to be somewhere. Has not been there since. |
| **A Place To Call Back To** `retrieval-circle` | 55 | It Did Not Stay Gone | -- | The Retrieval Circle | -- | 1 | Somewhere to come back to. Empty, ideally, and quiet. |
| **Set More Firmly** `revenant-settled` | 60 | One Who Returns | -- | -- | upgrade | 2 | It is slightly less likely to come apart. This is noted. |
| **Wherever The Water Is** `tier-naiad` | 65 | One Who Returns | Naiad | -- | -- | 2 | It belongs to a stretch of water. The stretch of water has not commented. |
| **Faster Than Noticed** `sylph-quickened` | 70 | Hard To Pin Down | -- | -- | upgrade | 2 | It was there. It is now elsewhere. |
| **Sigil-Bound** `sigil-bound` | 80 | A Place To Call Back To | -- | The Sigil Stacks | sigil-bound | 2 | The marks are for the one coming back, not for anybody reading them. |
| **What Was Left To Guard** `tier-yaksha` | 85 | One Who Returns | Yaksha | The Rehearsal Floor, The Standing Watch | -- | 2 | The treasure is long gone. The guarding has continued regardless. |
| **A Binding, Offered** `tier-jinn` | 90 | One Who Returns | Jinn | The Read Terms | -- | 2 | Every offer is binding. This is mentioned, briefly, near the end. |
| **Further Down** `naiad-deepened` | 80 | Wherever The Water Is | -- | -- | upgrade | 3 | It has been in the water longer. The water has noticed. |
| **Already Occupied** `tier-drowned` | 85 | Wherever The Water Is | The Undertow | -- | -- | 3 | The water had residents before it had traffic. This was inevitable. |
| **What It Guards Now** `tier-cairn` | 95 | What Was Left To Guard | The Cairn | -- | -- | 3 | It was built to guard something. It has been given something else to do. |
| **It Will Be Back** `revenant-insistent` | 95 | Set More Firmly | -- | -- | upgrade | 3 | Nothing prevents it. This is a finding. |
| **Will Not Be Moved** `revenant-clinging` | 95 | Set More Firmly | -- | -- | upgrade | 3 | It was asked to leave. The request is on file. |
| **Posted Properly** `yaksha-posted` | 100 | What Was Left To Guard | -- | -- | upgrade | 3 | It has been given an actual post. It seems to prefer this. |
| **Weather With Intent** `sylph-gale` | 105 | Faster Than Noticed | -- | -- | upgrade | 3 | The weather has a position. It was not asked. |
| **Weather Declined** `sylph-stilled` | 105 | Faster Than Noticed | -- | -- | upgrade | 3 | The air is still. This is also an event. |
| **Longer on the Terms** `jinn-practiced` | 110 | A Binding, Offered | -- | -- | upgrade | 3 | The terms are the same. It has read them more times. |
| **Something To Hold Onto** `anchor-totem` | 130 | What Was Left To Guard | -- | The Anchor Totem | -- | 3 | Driven in once, properly, and not discussed again. |
| **Pulled By Something Else** `naiad-tidal` | 115 | Further Down | -- | -- | upgrade | 4 | The moon is cited. It has not commented. |
| **Does Not Recede** `naiad-still` | 115 | Further Down | -- | -- | upgrade | 4 | Nothing disturbs it. This is considered sufficient. |
| **Does Not Yield** `yaksha-immovable` | 140 | Posted Properly | -- | -- | upgrade | 4 | The request to move was received. It was reviewed. |
| **Settles Accounts** `yaksha-reckoner` | 140 | Posted Properly | -- | -- | upgrade | 4 | Every attacker is entered in the record. The record is balanced. |
| **The Ankh** `the-ankh` | 150 | Sigil-Bound, Something To Hold Onto | -- | -- | the-ankh | 4 | An old symbol for a thing that was never actually a question. |
| **The Reading Is Literal** `jinn-fineprint` | 150 | Longer on the Terms | -- | -- | upgrade | 4 | The wording was agreed. The wording was read. |
| **Granted, As Specified** `jinn-taker` | 150 | Longer on the Terms | -- | -- | upgrade | 4 | Something was asked for. Something was taken. The two are not identical. |
| **A Ruler, Assembled** `archon-tech` | 220 | The Ankh, A Binding, Offered | Archon | -- | -- | 5 | Assembled from the parts of an agreement everybody had forgotten signing. |
| **The Arrangement Became Permanent** `arrangement-permanent` | 200 | A Ruler, Assembled | -- | The Guest List, The Standing Invitation, The Spirit Party | ending | 6 | Death is solved! The spirits embrace their new physical brethren, inviting them to new Undead parties and enjoying a life filled with a lack of food or drink and endless, droning conversations. They will all love it, the Unbound knows -- eventually. |

## Dead ends

Advances nothing else depends on.

- **Shared:** Tower Building, The Argument With The Sky, Everyone Has A Price, Nobody In Particular
- **Horde:** Underground Smarts, And Stupidity for All, Improvements to the Club, The Unpopular Sort, Somebody Knocked, Load-Bearing Grudges, Group Cowardice, Losing It, Standing Still On Purpose, Getting It Back, Sharper Wobbling, Trolls Arguing Less, Personal Space Issues, Actual Leadership (One Head Only), The Other Head's Turn, Worse Reputation, A Longer Contract, A Very Trusting Volunteer, Bigger Everything
- **Kingdom:** 10 Heads are Better than One, Arrows to Glory, Do Not Touch That, Standing Closer Together, Yelling as a Tactic, Aiming Up, Not At, Fewer, Better Arrows, Pointier Stick, Going First, Badly, Fewer Doubts, Healing While Winning, Fighting While Talking, Reading Ahead
- **Hive:** You Had Assumed Fewer, A Shape That Opens Other Shapes, A Shape That Empties Once, Further Down, Already Waiting, A Shape That Waits, All Is The Hive, More of the Same Shape, A Shell That Does Not Hold, The Blade Gets Longer, The Shell Gets Wider, A Sharper Fluid, Several at Once, The Blades Come Apart, The Plates Come Together, Two More Arms, Tending What It Spawned, Nothing Stays, A Shape That Stays
- **Wandering Folk:** Sending Them Back, Nowhere Left But Up, A Fee, Negotiated, The Debt Comes Due, Finders, Keepers, Paid to Be Last, Standing Contract, Appointed Without Ceremony, Bought in Bulk, Paid Per Hit, A Debt From the Old Place, Dressed for the Road, Carries the Load, Hired for Walls, Pays for Itself, Terms and Conditions Apply, Express Rates, Danger Pay
- **Unbound:** Already Occupied, What It Guards Now, The Arrangement Became Permanent, It Will Be Back, Will Not Be Moved, Weather With Intent, Weather Declined, Pulled By Something Else, Does Not Recede, Does Not Yield, Settles Accounts, The Reading Is Literal, Granted, As Specified

## What the AI researches first

Each personality works down its `techPriority` list (`src/ai/ai.ts`), taking the first advance it can research, and falls back to the cheapest available once the list is exhausted. Advances on the road to its ending are marked.

Listed in the order the AI really walks -- `researchOrder` (`src/sim/spying.ts`), which lifts section 195's two espionage advances out and splices them back in at `SPY.aiListAt`, so everything below that point sits two places deeper than the source field reads. Three situational branches at the top of `chooseResearch` can pre-empt the whole list: a boat when somebody is stranded, an exorcism advance when there is an Unbound to answer, and the way to an agent when a side has a hoard it cannot spend.

**Horde**

1. Mapmaking (25)
2. Bridge Building (45)
3. Goblin "Smarts" (20)
4. The Meaning of Orc (25) — *on the road to its ending*
5. Let's Orc Together (40)
6. Someone Else's Business (60)
7. Everyone Has A Price (110)
8. Not You Again! (45)
9. To Be An Orc (45) — *on the road to its ending*
10. "Suicidal" Goblins (45)
11. Axes (50) — *on the road to its ending*
12. Tree-Hugging (55)
13. Idiots Stick Together (60)
14. Joy Making (65)
15. Hammers of Glory (85)
16. Throwing Buddies (65)
17. Wall Building (75)
18. The Next Level of Stupid (85)
19. Happiness (105)
20. Asking Around (85)
21. Axes Make You Crazy (80) — *on the road to its ending*
22. The Dead are Messed Up (130) — *on the road to its ending*
23. Somebody Knocked (100) — *on the road to its ending*
24. A Word In The Wrong Ear (120)
25. Nobody In Particular (160)
26. Insanity (150)
27. Beyond Stupid (105)
28. My Little Friend (95)
29. Improvements to the Club (150)
30. Not Just Stupid Anymore (132)
31. And Stupidity for All (168)
32. Full of Fire (185)
33. Setting Things Alight (165)
34. The Cold Shoulder (180)
35. The Argument With The Sky (70)

**Kingdom**

1. Mapmaking (25) — *on the road to its ending*
2. Bridge Building (45)
3. Brotherhood (30) — *on the road to its ending*
4. Archery (40)
5. Not You Again! (45)
6. Someone Else's Business (60)
7. Everyone Has A Price (110)
8. Join the Army (55) — *on the road to its ending*
9. Tree-Hugging (55) — *on the road to its ending*
10. Horses Make Me Sneeze (50)
11. Joy Making (65) — *on the road to its ending*
12. Hammers of Glory (85)
13. Bunches of Footmen (88)
14. Wall Building (75)
15. Happiness (105) — *on the road to its ending*
16. Asking Around (85)
17. A Word In The Wrong Ear (120)
18. Nobody In Particular (160)
19. Pointed Ears Anyone? (65)
20. 10 Heads are Better than One (128)
21. Rumbling Voice (100) — *on the road to its ending*
22. Lordship (150) — *on the road to its ending*
23. Insanity (150) — *on the road to its ending*
24. Do Not Touch That (200) — *on the road to its ending*
25. Let us Ride! (85)
26. Arrows to Glory (90)
27. We'll Run You Through! (125)
28. Setting Things Alight (165)
29. The Cold Shoulder (180)
30. The Argument With The Sky (70)

**Hive**

1. A Shape For This (20) — *on the road to its ending*
2. A Sturdier Shape (45) — *on the road to its ending*
3. All Is The Hive (100) — *on the road to its ending*
4. There Were Always This Many (40)
5. Mapmaking (25)
6. Someone Else's Business (60)
7. Everyone Has A Price (110)
8. Bridge Building (45)
9. A Shape That Reaches (50)
10. The Ground Was Already Hollow (65)
11. You Had Assumed Fewer (80)
12. Tree-Hugging (55)
13. The Best Shape So Far (85)
14. Not You Again! (45)
15. Joy Making (65)
16. Wall Building (75)
17. Hammers of Glory (85)
18. A Shape That Empties Once (95)
19. The Last Tile Forgotten (90)
20. A Shape With Four Arms (130)
21. Happiness (105)
22. Asking Around (85)
23. A Word In The Wrong Ear (120)
24. Nobody In Particular (160)
25. A Shape That Waits (110)
26. Further Down (120)
27. Already Waiting (120)
28. A Shape That Dissolves Things (140)
29. Insanity (150)
30. Setting Things Alight (165)
31. The Cold Shoulder (180)
32. The Argument With The Sky (70)

**Wandering Folk**

1. The First Ones Who Stayed (20) — *on the road to its ending*
2. A Proper Line (45) — *on the road to its ending*
3. Aim, Borrowed (50)
4. Mapmaking (25) — *on the road to its ending*
5. Bridge Building (45) — *on the road to its ending*
6. Someone Else's Business (60)
7. Everyone Has A Price (110)
8. Exile, Reclassified (85) — *on the road to its ending*
9. Tree-Hugging (55)
10. Taught By Watching (100)
11. Not You Again! (45)
12. The One-Headed Sort (95)
13. Joy Making (65)
14. Wall Building (75) — *on the road to its ending*
15. Somewhere To Ask From (80) — *on the road to its ending*
16. Hammers of Glory (85)
17. An Order Of One (125) — *on the road to its ending*
18. Nowhere Left But Up (200) — *on the road to its ending*
19. Happiness (105)
20. Asking Around (85)
21. A Word In The Wrong Ear (120)
22. Nobody In Particular (160)
23. A Guide, Picked Up (130)
24. Caught, Not Bred (185)
25. Insanity (150)
26. Setting Things Alight (165)
27. The Cold Shoulder (180)
28. The Argument With The Sky (70)

**Unbound**

1. One Who Returns (25) — *on the road to its ending*
2. A Place To Call Back To (55) — *on the road to its ending*
3. Hard To Pin Down (45)
4. Sigil-Bound (80) — *on the road to its ending*
5. Mapmaking (25)
6. Someone Else's Business (60)
7. Everyone Has A Price (110)
8. Bridge Building (45)
9. What Was Left To Guard (85) — *on the road to its ending*
10. A Binding, Offered (90) — *on the road to its ending*
11. Tree-Hugging (55)
12. Something To Hold Onto (130) — *on the road to its ending*
13. Not You Again! (45)
14. Wherever The Water Is (65)
15. Joy Making (65)
16. Wall Building (75)
17. Hammers of Glory (85)
18. The Ankh (150) — *on the road to its ending*
19. A Ruler, Assembled (220) — *on the road to its ending*
20. The Arrangement Became Permanent (200) — *on the road to its ending*
21. Happiness (105)
22. Asking Around (85)
23. A Word In The Wrong Ear (120)
24. Nobody In Particular (160)
25. Already Occupied (85)
26. What It Guards Now (95)
27. Insanity (150)
28. Setting Things Alight (165)
29. The Cold Shoulder (180)
30. The Argument With The Sky (70)
