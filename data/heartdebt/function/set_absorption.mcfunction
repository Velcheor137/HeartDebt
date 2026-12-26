# Команды для точного поглощения нет: эффект наполняет его с избытком, а снятие обрезает до базового максимума
$attribute @s minecraft:max_absorption base set $(absorption)
effect give @s minecraft:absorption 1 255 true
effect clear @s minecraft:absorption
