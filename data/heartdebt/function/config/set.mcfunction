# /function heartdebt:config/set {key:"max_hearts",value:12}
$execute unless score #$(key) hd.config matches -2147483648.. run return run function heartdebt:config/error
$scoreboard players operation #old hd.var = #$(key) hd.config
$scoreboard players set #$(key) hd.config $(value)
execute store result score #valid hd.var run function heartdebt:config/valid
$execute if score #valid hd.var matches 0 run scoreboard players operation #$(key) hd.config = #old hd.var
execute if score #valid hd.var matches 0 run return run function heartdebt:config/error

scoreboard players add #rev hd.var 1
execute as @a run function heartdebt:sync
function heartdebt:config/show
return 1
