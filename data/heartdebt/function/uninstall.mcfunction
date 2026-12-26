# Возвращает игрокам онлайн ванильный максимум здоровья и удаляет данные датапака
schedule clear heartdebt:second
execute as @a run attribute @s minecraft:max_health base reset
execute as @a run attribute @s minecraft:max_absorption base reset
scoreboard objectives remove hd.config
scoreboard objectives remove hd.var
scoreboard objectives remove hd.debt
scoreboard objectives remove hd.timer
scoreboard objectives remove hd.deaths
scoreboard objectives remove hd.rev
data remove storage heartdebt:tmp health
data remove storage heartdebt:tmp absorption
tellraw @s {text:"HeartDebt отключён. Теперь удалите датапак из папки datapacks.",color:"gold"}
