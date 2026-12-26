execute unless score #max_hearts hd.config matches 1..512 run return 0
execute unless score #min_hearts hd.config matches 1.. run return 0
execute if score #min_hearts hd.config > #max_hearts hd.config run return 0
execute unless score #hearts_per_death hd.config matches 0..512 run return 0
execute unless score #restore_seconds hd.config matches 1.. run return 0
execute unless score #hearts_per_restore hd.config matches 0.. run return 0
execute unless score #hearts_per_pie hd.config matches 0.. run return 0
execute unless score #max_bonus_hearts hd.config matches 0..512 run return 0
execute unless score #bonus_seconds hd.config matches 1.. run return 0
execute unless score #hearts_per_bonus hd.config matches 0..512 run return 0
return 1
