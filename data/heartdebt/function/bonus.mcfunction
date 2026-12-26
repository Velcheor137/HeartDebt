# Жёлтое сердце за время без смертей. Пока действует золотое яблоко, выдача откладывается
execute if entity @s[nbt={active_effects:[{id:"minecraft:absorption"}]}] run return 0
scoreboard players set @s hd.timer 0

# #yellow — поглощение в сотых долях единицы здоровья, одно сердце = 200
execute store result score #yellow hd.var run data get entity @s AbsorptionAmount 100
scoreboard players operation #limit hd.var = #max_bonus_hearts hd.config
scoreboard players operation #limit hd.var *= #200 hd.var
scoreboard players operation #amount hd.var = #hearts_per_bonus hd.config
scoreboard players operation #amount hd.var *= #200 hd.var
execute unless score #amount hd.var matches 1.. run return 0
execute if score #yellow hd.var >= #limit hd.var run return 0

scoreboard players operation #yellow hd.var += #amount hd.var
scoreboard players operation #yellow hd.var < #limit hd.var
execute store result storage heartdebt:tmp absorption double 0.01 run scoreboard players get #yellow hd.var
function heartdebt:set_absorption with storage heartdebt:tmp

# Неполное сердце в сообщении округляется вверх
scoreboard players add #yellow hd.var 199
scoreboard players operation #yellow hd.var /= #200 hd.var
tellraw @s [{text:"❤ Получено жёлтое сердце. Теперь их ",color:"gold"},{score:{name:"#yellow",objective:"hd.var"}}," из ",{score:{name:"#max_bonus_hearts",objective:"hd.config"}},"."]
