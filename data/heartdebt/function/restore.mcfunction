# Возвращает до #amount потерянных сердец
scoreboard players operation #amount hd.var < @s hd.debt
execute unless score #amount hd.var matches 1.. run return 0
scoreboard players operation @s hd.debt -= #amount hd.var
execute if score @s hd.debt matches 0 run scoreboard players set @s hd.timer 0
function heartdebt:sync
tellraw @s [{text:"❤ Восстановлено сердец: ",color:"green"},{score:{name:"#amount",objective:"hd.var"}},". Теперь у вас ",{score:{name:"#hearts",objective:"hd.var"}}," из ",{score:{name:"#max_hearts",objective:"hd.config"}},"."]
