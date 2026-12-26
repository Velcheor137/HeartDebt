# Единственный цикл датапака: раз в секунду вместо каждого тика
schedule function heartdebt:second 1s replace
execute as @a unless score @s hd.rev = #rev hd.var run function heartdebt:sync
execute as @a[scores={hd.deaths=1..}] run function heartdebt:death
scoreboard players add @a hd.timer 1
execute as @a[scores={hd.debt=1..}] if score @s hd.timer >= #restore_seconds hd.config run function heartdebt:timer
execute as @a[scores={hd.debt=0}] if score @s hd.timer >= #bonus_seconds hd.config run function heartdebt:bonus
