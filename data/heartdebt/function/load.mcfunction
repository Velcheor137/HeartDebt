# hd.config — настройки, hd.var — служебные переменные
scoreboard objectives add hd.config dummy
scoreboard objectives add hd.var dummy
# hd.debt — потерянные сердца, hd.timer — секунды онлайн до следующего сердца (обычного или жёлтого), hd.deaths — необработанные смерти
scoreboard objectives add hd.debt dummy
scoreboard objectives add hd.timer dummy
scoreboard objectives add hd.deaths deathCount
# hd.rev — версия настроек, применённая к игроку
scoreboard objectives add hd.rev dummy

# Значения по умолчанию: заданные ранее настройки не перезаписываются
execute unless score #max_hearts hd.config matches -2147483648.. run scoreboard players set #max_hearts hd.config 10
execute unless score #min_hearts hd.config matches -2147483648.. run scoreboard players set #min_hearts hd.config 3
execute unless score #hearts_per_death hd.config matches -2147483648.. run scoreboard players set #hearts_per_death hd.config 1
execute unless score #restore_seconds hd.config matches -2147483648.. run scoreboard players set #restore_seconds hd.config 900
execute unless score #hearts_per_restore hd.config matches -2147483648.. run scoreboard players set #hearts_per_restore hd.config 1
execute unless score #hearts_per_pie hd.config matches -2147483648.. run scoreboard players set #hearts_per_pie hd.config 1
execute unless score #max_bonus_hearts hd.config matches -2147483648.. run scoreboard players set #max_bonus_hearts hd.config 3
execute unless score #bonus_seconds hd.config matches -2147483648.. run scoreboard players set #bonus_seconds hd.config 3600
execute unless score #hearts_per_bonus hd.config matches -2147483648.. run scoreboard players set #hearts_per_bonus hd.config 1

scoreboard players set #-1 hd.var -1
scoreboard players set #200 hd.var 200

# Новая версия настроек: каждый игрок будет синхронизирован один раз
scoreboard players add #rev hd.var 1
function heartdebt:second
