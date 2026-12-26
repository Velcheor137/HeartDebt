// Интеграционные тесты HeartDebt на настоящем Fabric-сервере. Запуск описан в README.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import net from 'node:net';
import { Client } from './client.mjs';

const [serverDir, pack, java = 'java'] = process.argv.slice(2).map((a, i) => (i < 2 ? resolve(a) : a));
if (!pack) { console.error('node tests/run.mjs <папка сервера> <датапак: zip или папка> [java]'); process.exit(2); }
const PORT = 25599, RCON = 25598;
const report = (name) => JSON.parse(readFileSync(join(serverDir, 'reports', name)));
const packets = report('packets.json');
const attributes = report('registries.json')['minecraft:attribute'].entries;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- сервер ----------
let server, rcon, log = '';
async function until(what, check, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) if (await check()) return;
  throw new Error('Не дождались: ' + (typeof what === 'function' ? what() : what));
}
async function start() {
  let out = '';
  server = spawn(java, ['-Xmx2G', '-jar', 'fabric-server.jar', 'nogui'], { cwd: serverDir });
  const read = (d) => { out += d; log += d; };
  server.stdout.on('data', read);
  server.stderr.on('data', read);
  server.done = new Promise((r) => server.on('exit', r));
  await until('запуск сервера', () => { if (server.exitCode !== null) throw new Error(out); return /RCON running/.test(out); }, 180000);
  rcon = net.connect(RCON, '127.0.0.1');
  rcon.on('error', () => {});
  await rconSend(3, 'test');
}
const rconSend = (type, body) => new Promise((res, rej) => {
  const b = Buffer.from(body), p = Buffer.alloc(14 + b.length);
  p.writeInt32LE(10 + b.length, 0); p.writeInt32LE(1, 4); p.writeInt32LE(type, 8); b.copy(p, 12);
  const timer = setTimeout(() => rej(new Error('RCON не ответил: ' + body)), 60000);
  let got = Buffer.alloc(0);
  const onData = (d) => {
    got = Buffer.concat([got, d]);
    if (got.length < 4 || got.length < 4 + got.readInt32LE(0)) return;
    clearTimeout(timer); rcon.off('data', onData); res(got.subarray(12, 2 + got.readInt32LE(0)).toString());
  };
  rcon.on('data', onData); rcon.write(p);
});
const cmd = (c) => rconSend(2, c);
async function stop() { await cmd('stop').catch(() => {}); await server.done; }

// ---------- помощники ----------
const score = async (who, objective) => { const m = /has (-?\d+) \[/.exec(await cmd(`scoreboard players get ${who} ${objective}`)); return m && +m[1]; };
const base = async (who) => +/is (-?[\d.]+)$/.exec((await cmd(`attribute ${who} minecraft:max_health base get`)).trim())[1];
const config = (key, value) => cmd(`function heartdebt:config/set {key:"${key}",value:${value}}`);
const gametime = async () => +/(\d+)/.exec(await cmd('time query gametime'))[1];
/** Прокрутить ровно seconds секунд игрового времени */
async function skip(seconds) {
  await cmd('tick freeze');
  const target = await gametime() + seconds * 20;
  await cmd(`tick sprint ${seconds * 20}`);
  await until('прокрутка времени', async () => await gametime() >= target, 120000);
  await cmd('tick unfreeze');
}
const second = () => sleep(1300);
async function die(c, how = `kill ${c.name}`) {
  c.health = undefined;
  await cmd(how);
  await until('смерть ' + c.name, () => c.health === 0);
}
async function respawn(c) { c.respawn(); await until('возрождение ' + c.name, () => c.health > 0); }
async function dieAndRespawn(c, how) { await die(c, how); await second(); await respawn(c); await second(); }
async function hungry(c) {
  await cmd(`effect give ${c.name} minecraft:hunger 100 255 true`);
  await until('голод', () => c.food <= 6);
  await cmd(`effect clear ${c.name}`);
}
async function eat(c, item) {
  await cmd(`item replace entity ${c.name} weapon.mainhand with ${item}`);
  const food = c.food;
  c.useItem();
  await until('еда ' + item, () => c.food > food);
  await sleep(100);
}

// ---------- проверки ----------
let passed = 0, failed = 0;
function eq(what, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? passed++ : failed++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}` + (ok ? '' : `: получено ${JSON.stringify(actual)}, ожидалось ${JSON.stringify(expected)}`));
}
async function test(name, body) {
  console.log(name);
  try { await body(); } catch (e) { failed++; console.log('  FAIL ' + e.stack); }
}
const lost = (n, now, max = 10) => `❤ Потеряно сердец: ${n}. Теперь у вас ${now} из ${max}.`;
const restored = (n, now, max = 10) => `❤ Восстановлено сердец: ${n}. Теперь у вас ${now} из ${max}.`;

// ---------- подготовка ----------
rmSync(join(serverDir, 'world'), { recursive: true, force: true });
const packDir = join(serverDir, 'world', 'datapacks');
mkdirSync(packDir, { recursive: true });
if (pack.endsWith('.zip')) cpSync(pack, join(packDir, basename(pack)));
else for (const f of ['pack.mcmeta', 'data']) cpSync(join(pack, f), join(packDir, 'HeartDebt', f), { recursive: true });
if (!existsSync(join(serverDir, 'eula.txt'))) { console.error('Примите EULA: создайте eula.txt с eula=true'); process.exit(2); }
writeFileSync(join(serverDir, 'server.properties'), `online-mode=false
server-port=${PORT}
server-ip=127.0.0.1
enable-rcon=true
rcon.port=${RCON}
rcon.password=test
network-compression-threshold=-1
level-type=minecraft\\:flat
white-list=false
enforce-whitelist=false
spawn-protection=0
allow-flight=true
view-distance=3
simulation-distance=3
pause-when-empty-seconds=0
max-tick-time=-1
`);
const A = new Client('Alpha', PORT, packets, attributes);
const B = new Client('Bravo', PORT, packets, attributes);

try {
  await start();
  await cmd('gamerule spawn_mobs false');
  await A.join(); await B.join(); await second();

  await test('Новый игрок', async () => {
    eq('максимум 10 сердец', await base('Alpha'), 20);
    eq('долга нет', await score('Alpha', 'hd.debt'), 0);
    eq('сообщений нет', A.takeMessages(), []);
  });

  await test('Смерть отнимает одно сердце', async () => {
    await die(A); await second();
    eq('сообщение приходит ещё на экране смерти', A.takeMessages(), [lost(1, 9)]);
    await respawn(A);
    eq('возрождение сразу с 9 сердцами', A.health, 18);
    eq('клиент видит максимум 9 сердец', A.maxHealth, 18);
    eq('второй игрок сообщений не получил', B.takeMessages(), []);
    eq('второй игрок сердец не потерял', await base('Bravo'), 20);
  });

  await test('Другие причины смерти и тотем', async () => {
    // После возрождения действует ванильная неуязвимость 3 секунды, /kill её обходит, /damage — нет
    await sleep(3500);
    await dieAndRespawn(A, 'damage Alpha 1000 minecraft:fall');
    eq('падение', await base('Alpha'), 16);
    await sleep(3500);
    await dieAndRespawn(A, 'damage Alpha 1000 minecraft:player_attack by Bravo');
    eq('убийство игроком', await base('Alpha'), 14);
    eq('убийца сердец не теряет', await base('Bravo'), 20);
    A.takeMessages();
    await cmd('item replace entity Alpha weapon.offhand with minecraft:totem_of_undying');
    await sleep(3500);
    await cmd('damage Alpha 1000 minecraft:fall'); await second();
    eq('тотем израсходован', /No items were found/.test(await cmd('clear Alpha minecraft:totem_of_undying 0')), true);
    eq('тотем спасает от потери', [await base('Alpha'), A.takeMessages()], [14, []]);
  });

  await test('Нижняя граница', async () => {
    for (let hearts = 6; hearts >= 3; hearts--) {
      await dieAndRespawn(A);
      eq(`осталось ${hearts}`, [A.maxHealth, A.takeMessages()], [hearts * 2, [lost(1, hearts)]]);
    }
    await dieAndRespawn(A);
    eq('при 3 сердцах смерть ничего не отнимает', [A.maxHealth, A.takeMessages()], [6, []]);
  });

  await test('Тыквенный пирог', async () => {
    await hungry(A);
    await cmd('item replace entity Alpha weapon.mainhand with minecraft:pumpkin_pie 2');
    let food = A.food; A.useItem();
    await until('первый пирог', () => A.food > food); await sleep(100);
    eq('сердце возвращено сразу', [A.maxHealth, A.takeMessages()], [8, [restored(1, 4)]]);
    eq('пирог ванильно насыщает на 8', A.food - food, 8);
    await hungry(A);
    food = A.food; A.useItem();
    await until('второй пирог', () => A.food > food); await sleep(100);
    eq('второй пирог тоже срабатывает', [A.maxHealth, A.takeMessages()], [10, [restored(1, 5)]]);
    eq('пироги израсходованы', /No items were found/.test(await cmd('clear Alpha minecraft:pumpkin_pie 0')), true);
    await hungry(A); await eat(A, 'minecraft:bread');
    eq('другая еда сердец не даёт', [A.maxHealth, A.takeMessages()], [10, []]);
    await hungry(B); await eat(B, 'minecraft:pumpkin_pie');
    eq('при 10 сердцах пирог максимум не превышает', [await base('Bravo'), B.takeMessages()], [20, []]);
  });

  await test('Таймер 15 минут', async () => {
    await cmd('scoreboard players set Alpha hd.timer 0');
    await skip(895);
    eq('до 15 минут сердце не возвращается', [A.maxHealth, A.takeMessages()], [10, []]);
    await skip(6); await sleep(200);
    eq('через 15 минут возвращается одно', [A.maxHealth, A.takeMessages()], [12, [restored(1, 6)]]);
    eq('второй игрок сообщений не получил', B.takeMessages(), []);
    await skip(900); await sleep(200);
    eq('ещё через 15 минут — следующее', [A.maxHealth, A.takeMessages()], [14, [restored(1, 7)]]);
    await skip(2700); await sleep(200);
    eq('восстановление до 10', [A.maxHealth, A.takeMessages()], [20, [restored(1, 8), restored(1, 9), restored(1, 10)]]);
    await skip(1000); await sleep(200);
    eq('выше 10 не поднимается', [await base('Alpha'), A.takeMessages()], [20, []]);
  });

  await test('Индивидуальный таймер и переподключение', async () => {
    await dieAndRespawn(A); await skip(300); await dieAndRespawn(B);
    const [a, b] = [await score('Alpha', 'hd.timer'), await score('Bravo', 'hd.timer')];
    eq('таймеры независимы', a - b >= 299, true);
    await A.leave(); await second();
    const saved = await score('Alpha', 'hd.timer'), bravo = await score('Bravo', 'hd.timer');
    await skip(500);
    eq('после выхода таймер стоит', await score('Alpha', 'hd.timer'), saved);
    eq('у оставшегося идёт', await score('Bravo', 'hd.timer') - bravo >= 500, true);
    A.takeMessages(); await A.join(); await second();
    const resumed = await score('Alpha', 'hd.timer');
    eq('после входа продолжается с того же места', resumed > saved && resumed <= saved + 3, true);
    eq('сердца сохранены, лишних сообщений нет', [await base('Alpha'), A.takeMessages()], [18, []]);
  });

  await test('Выход на экране смерти', async () => {
    B.takeMessages();
    await die(B); await B.leave(); await second();
    await B.join(); await second();
    await respawn(B); await second();
    eq('потеряно ровно одно сердце', [await base('Bravo'), await score('Bravo', 'hd.debt')], [16, 2]);
  });

  await test('Перезапуск сервера', async () => {
    const before = [await score('Alpha', 'hd.timer'), await score('Bravo', 'hd.timer')];
    await stop(); await start();
    const saved = [await score('Alpha', 'hd.timer'), await score('Bravo', 'hd.timer')];
    eq('таймеры сохранены', saved.every((t, i) => t >= before[i] && t <= before[i] + 2), true);
    await skip(100);
    eq('без игроков таймеры стоят', [await score('Alpha', 'hd.timer'), await score('Bravo', 'hd.timer')], saved);
    A.takeMessages(); B.takeMessages();
    await A.join(); await B.join(); await second();
    eq('сердца сохранены', [await base('Alpha'), await base('Bravo')], [18, 16]);
    eq('сообщений нет', [A.takeMessages(), B.takeMessages()], [[], []]);
    await skip(900 - await score('Alpha', 'hd.timer') + 1); await sleep(200);
    eq('таймер доработал после перезапуска', [A.maxHealth, A.takeMessages()], [20, [restored(1, 10)]]);
  });

  await test('/reload', async () => {
    await dieAndRespawn(A);
    for (let i = 0; i < 3; i++) { await cmd('reload'); await sleep(500); }
    A.takeMessages(); B.takeMessages();
    const t = await score('Alpha', 'hd.timer');
    await skip(100);
    const passedSeconds = await score('Alpha', 'hd.timer') - t;
    eq('цикл не дублируется', passedSeconds >= 99 && passedSeconds <= 102, true);
    eq('сердца на месте, сообщений нет', [await base('Alpha'), A.takeMessages()], [18, []]);
  });

  await test('Ванильные механики', async () => {
    await cmd('execute in minecraft:the_nether run tp Alpha 0 100 0'); await second();
    eq('смена измерения сердца не меняет', await base('Alpha'), 18);
    await cmd('execute in minecraft:overworld run tp Alpha 0 -60 0'); await second();
    await cmd('gamerule immediate_respawn true');
    A.takeMessages();
    await cmd('kill Alpha'); await cmd('kill Alpha'); await sleep(200);
    A.respawn(); await second();
    eq('мгновенное возрождение', [await base('Alpha'), A.takeMessages()], [16, [lost(1, 8)]]);
    await cmd('gamerule immediate_respawn false');
    await cmd('attribute Alpha minecraft:max_health modifier add test:bonus 4 add_value');
    eq('чужие модификаторы здоровья складываются', /is 20\.0/.test(await cmd('attribute Alpha minecraft:max_health get')), true);
    await cmd('attribute Alpha minecraft:max_health modifier remove test:bonus');
  });

  await test('Жёлтые сердца', async () => {
    const yellow = async () => +/([\d.]+)f/.exec(await cmd('data get entity Alpha AbsorptionAmount'))[1];
    const got = (n) => `❤ Получено жёлтое сердце. Теперь их ${n} из 3.`;
    const hour = async () => { await skip(3600); await sleep(200); };
    await cmd('scoreboard players set Alpha hd.debt 1'); await cmd('scoreboard players set Alpha hd.timer 0');
    await skip(901); await sleep(200); A.takeMessages();
    eq('10 сердец восстановлены', [await base('Alpha'), await yellow()], [20, 0]);
    await skip(3590);
    eq('до часа жёлтых сердец нет', [await yellow(), A.takeMessages()], [0, []]);
    await skip(15); await sleep(200);
    eq('через час — одно', [await yellow(), A.takeMessages()], [2, [got(1)]]);
    await hour(); eq('через два — два', [await yellow(), A.takeMessages()], [4, [got(2)]]);
    await hour(); eq('через три — три', [await yellow(), A.takeMessages()], [6, [got(3)]]);
    await hour(); eq('больше трёх не выдаётся', [await yellow(), A.takeMessages()], [6, []]);
    eq('эффекта поглощения не остаётся', /no elements/i.test(await cmd('data get entity Alpha active_effects')), true);

    await cmd('scoreboard players set Alpha hd.timer 1800');
    await A.leave(); await stop(); await start(); await skip(60);
    eq('час без смертей сохраняется при перезапуске', await score('Alpha', 'hd.timer') - 1800 <= 2, true);
    await A.join(); await B.join(); await second();
    eq('жёлтые сердца сохраняются при перезапуске', await yellow(), 6);

    await cmd('execute in minecraft:the_end run tp Alpha 100 60 0'); await second();
    await cmd('execute at Alpha run setblock ~ ~ ~ minecraft:end_portal'); A.touch(); await second();
    A.respawn(); await second();
    eq('портал из Края', [/overworld/.test(await cmd('data get entity Alpha Dimension')), await yellow()], [true, 6]);

    await cmd('damage Alpha 3 minecraft:generic'); await second();
    eq('урон сначала тратит жёлтые', [await yellow(), A.health], [3, 20]);
    await hour(); eq('потраченное пополняется за час', [await yellow(), A.takeMessages()], [5, [got(3)]]);

    await cmd('effect give Alpha minecraft:absorption 60 3');
    await cmd('scoreboard players set Alpha hd.timer 3600'); await second();
    eq('золотое яблоко не сбивается', [await yellow(), A.takeMessages()], [16, []]);
    await skip(62); await sleep(200);
    eq('после него сердце выдаётся', [await yellow(), A.takeMessages()], [6, [got(3)]]);

    await cmd('scoreboard players set Alpha hd.timer 800');
    await dieAndRespawn(A);
    eq('смерть снимает жёлтые и одно обычное', [await yellow(), A.maxHealth, A.takeMessages()], [0, 18, [lost(1, 9), '❤ Жёлтые сердца потеряны.']]);
    eq('таймер начат заново', await score('Alpha', 'hd.timer') < 10, true);
    await cmd('effect give Alpha minecraft:absorption 2 0'); await sleep(2500);
    eq('золотое яблоко после смерти ванильное', await yellow(), 0);
  });

  await test('Настройки', async () => {
    await cmd('scoreboard players set Alpha hd.debt 0'); await cmd('scoreboard players set Bravo hd.debt 0');
    await config('max_hearts', 12);
    eq('max_hearts=12 применяется сразу', [await base('Alpha'), await base('Bravo')], [24, 24]);
    for (const [k, v] of [['max_hearts', 0], ['max_hearts', 513], ['max_hearts', 2], ['min_hearts', 0], ['min_hearts', 13], ['hearts_per_death', -1], ['restore_seconds', 0], ['hearts_per_restore', -1], ['hearts_per_pie', -1], ['max_bonus_hearts', -1], ['bonus_seconds', 0], ['hearts_per_bonus', -1]]) {
      const before = await score('#' + k, 'hd.config');
      await config(k, v);
      eq(`${k}=${v} отклоняется`, await score('#' + k, 'hd.config'), before);
    }
    await config('unknown', 5);
    eq('неизвестный параметр не создаётся', await score('#unknown', 'hd.config'), null);

    await config('max_bonus_hearts', 0); await cmd('scoreboard players set Alpha hd.timer 3600'); await second();
    eq('max_bonus_hearts=0 отключает жёлтые', /: 0\.0f/.test(await cmd('data get entity Alpha AbsorptionAmount')), true);
    await config('hearts_per_death', 5); await config('min_hearts', 4); A.takeMessages();
    await dieAndRespawn(A);
    eq('hearts_per_death=5', [A.maxHealth, A.takeMessages()], [14, [lost(5, 7, 12)]]);
    await dieAndRespawn(A);
    eq('потеря обрезается по min_hearts=4', [A.maxHealth, A.takeMessages()], [8, [lost(3, 4, 12)]]);
    await config('hearts_per_pie', 6);
    await hungry(A); await eat(A, 'minecraft:pumpkin_pie');
    eq('hearts_per_pie=6', [A.maxHealth, A.takeMessages()], [20, [restored(6, 10, 12)]]);
    await hungry(A); await eat(A, 'minecraft:pumpkin_pie');
    eq('пирог обрезается по максимуму', [A.maxHealth, A.takeMessages()], [24, [restored(2, 12, 12)]]);
    await config('restore_seconds', 5); await config('hearts_per_restore', 2);
    await dieAndRespawn(A); A.takeMessages();
    const began = Date.now();
    await until('таймер в реальном времени', () => A.chat.some((m) => m === restored(2, 9, 12)), 8000);
    A.takeMessages();
    await until('второй интервал', () => A.chat.some((m) => m === restored(2, 11, 12)), 8000);
    eq('интервал 5 секунд в реальном времени', Date.now() - began < 11500, true);

    await A.leave(); await config('restore_seconds', 900); await config('max_hearts', 20); await config('min_hearts', 20);
    await stop(); await start();
    eq('настройки переживают перезапуск', [await score('#max_hearts', 'hd.config'), await score('#hearts_per_pie', 'hd.config')], [20, 6]);
    await A.join(); await second();
    eq('вошедший позже игрок получает новые настройки', await base('Alpha'), 40);
    A.takeMessages(); await dieAndRespawn(A);
    eq('min=max отключает потерю', [await base('Alpha'), A.takeMessages()], [40, []]);
    await cmd('op Alpha'); A.takeMessages();
    await cmd('execute as Alpha run function heartdebt:config/show');
    await sleep(200);
    eq('config/show', A.takeMessages(), ['Настройки HeartDebt (нажмите, чтобы изменить):']);
    await cmd('execute as Alpha run function heartdebt:config/set {key:"max_hearts",value:0}'); await sleep(200);
    eq('ошибка настройки видна администратору', A.takeMessages(), ['HeartDebt: неизвестный параметр или недопустимое значение, настройки не изменены.']);
  });

  await test('Удаление', async () => {
    await cmd('function heartdebt:uninstall'); await second();
    eq('здоровье снова ванильное', [await base('Alpha'), /is 0\.0/.test(await cmd('attribute Alpha minecraft:max_absorption base get'))], [20, true]);
    eq('данные удалены', /hd\./.test(await cmd('scoreboard objectives list')), false);
  });

  const problems = log.split('\n').filter((l) => /heartdebt|datapack|function/i.test(l) && /WARN|ERROR/.test(l));
  eq('в логе нет ошибок датапака', problems, []);
  eq('клиенты без ошибок протокола', [A.error?.message, B.error?.message], [undefined, undefined]);
} catch (e) {
  failed++; console.log('FAIL ' + e.stack);
} finally {
  A.socket?.destroy(); B.socket?.destroy();
  if (server && server.exitCode === null) await stop();
}
console.log(`\nПройдено: ${passed}, провалено: ${failed}`);
process.exit(failed ? 1 : 0);
