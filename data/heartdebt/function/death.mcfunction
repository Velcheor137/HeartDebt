# Без долга таймер отсчитывал жёлтое сердце — смерть начинает отсчёт заново
execute if score @s hd.debt matches 0 run scoreboard players set @s hd.timer 0
execute store result score #yellow hd.var run attribute @s minecraft:max_absorption base get
attribute @s minecraft:max_absorption base reset

scoreboard players operation #lost hd.var = @s hd.debt
scoreboard players operation @s hd.deaths *= #hearts_per_death hd.config
scoreboard players operation @s hd.debt += @s hd.deaths
scoreboard players set @s hd.deaths 0
function heartdebt:sync

# Фактическая потеря с учётом минимума
scoreboard players operation #lost hd.var -= @s hd.debt
scoreboard players operation #lost hd.var *= #-1 hd.var
execute if score #lost hd.var matches 1.. run tellraw @s [{text:"❤ Потеряно сердец: ",color:"red"},{score:{name:"#lost",objective:"hd.var"}},". Теперь у вас ",{score:{name:"#hearts",objective:"hd.var"}}," из ",{score:{name:"#max_hearts",objective:"hd.config"}},"."]
execute if score #yellow hd.var matches 1.. run tellraw @s {text:"❤ Жёлтые сердца потеряны.",color:"red"}
