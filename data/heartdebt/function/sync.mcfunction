# Приводит долг игрока к границам и выставляет максимум здоровья
scoreboard players operation #cap hd.var = #max_hearts hd.config
scoreboard players operation #cap hd.var -= #min_hearts hd.config
scoreboard players add @s hd.debt 0
execute if score #cap hd.var matches 0 if score @s hd.debt matches 1.. run scoreboard players set @s hd.timer 0
scoreboard players operation @s hd.debt < #cap hd.var

scoreboard players operation #hearts hd.var = #max_hearts hd.config
scoreboard players operation #hearts hd.var -= @s hd.debt
execute store result storage heartdebt:tmp health int 2 run scoreboard players get #hearts hd.var
function heartdebt:set_health with storage heartdebt:tmp
scoreboard players operation @s hd.rev = #rev hd.var
