# Портал из Края пересоздаёт игрока и обнуляет поглощение — возвращаем жёлтые сердца
advancement revoke @s only heartdebt:end_exit
execute store result score #yellow hd.var run data get entity @s AbsorptionAmount 100
execute if score #yellow hd.var matches 1.. run return 0
execute store result score #yellow hd.var run attribute @s minecraft:max_absorption base get 100
execute unless score #yellow hd.var matches 1.. run return 0
execute store result storage heartdebt:tmp absorption double 0.01 run scoreboard players get #yellow hd.var
function heartdebt:set_absorption with storage heartdebt:tmp
