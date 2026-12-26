// Минимальный клиент протокола Minecraft 26.3 (offline-режим) для тестов датапака
import net from 'node:net';
import { createHash } from 'node:crypto';

const PROTOCOL = 777;
const MAX_HEALTH = 'max_health';

const varint = (n) => {
  const out = [];
  n >>>= 0;
  do { out.push((n & 0x7f) | (n > 0x7f ? 0x80 : 0)); n >>>= 7; } while (n);
  return Buffer.from(out);
};
const string = (s) => { const b = Buffer.from(s); return Buffer.concat([varint(b.length), b]); };
const number = (method, size, v) => { const b = Buffer.alloc(size); b[method](v); return b; };
const float = (v) => number('writeFloatBE', 4, v);
const double = (v) => number('writeDoubleBE', 8, v);

class Reader {
  constructor(buf) { this.buf = buf; this.pos = 0; }
  take(n) { this.pos += n; return this.buf.subarray(this.pos - n, this.pos); }
  byte() { return this.take(1)[0]; }
  varint() { let r = 0, s = 0, b; do { b = this.byte(); r |= (b & 0x7f) << s; s += 7; } while (b & 0x80); return r; }
  string() { return this.take(this.varint()).toString(); }
  short() { return this.take(2).readUInt16BE(); }
  int() { return this.take(4).readInt32BE(); }
  float() { return this.take(4).readFloatBE(); }
  double() { return this.take(8).readDoubleBE(); }
  nbt(type = this.byte()) {
    switch (type) {
      case 0: return null;
      case 1: return this.byte();
      case 2: return this.short();
      case 3: return this.int();
      case 4: return this.take(8).readBigInt64BE();
      case 5: return this.float();
      case 6: return this.double();
      case 7: return this.take(this.int());
      case 8: return this.take(this.short()).toString();
      case 9: { const t = this.byte(); return Array.from({ length: this.int() }, () => this.nbt(t)); }
      case 10: { const o = {}; for (let t; (t = this.byte());) { const k = this.take(this.short()).toString(); o[k] = this.nbt(t); } return o; }
      case 11: return Array.from({ length: this.int() }, () => this.int());
      case 12: return Array.from({ length: this.int() }, () => this.nbt(4));
      default: throw new Error('NBT ' + type);
    }
  }
}

const text = (c) => {
  if (typeof c !== 'object') return String(c);
  if (Array.isArray(c)) return c.map(text).join('');
  // Элементы разнородного списка NBT обёрнуты в {"": значение}
  if ('' in c) return text(c['']);
  return (c.text ?? c.translate ?? '') + (c.with ? '(' + c.with.map(text).join(', ') + ')' : '') + (c.extra ?? []).map(text).join('');
};

export class Client {
  /** packets — отчёт packets.json генератора данных, attributes — реестр атрибутов из registries.json */
  constructor(name, port, packets, attributes) {
    Object.assign(this, { name, port, packets });
    this.maxHealthId = attributes['minecraft:' + MAX_HEALTH].protocol_id;
    this.names = {};
    for (const state of ['login', 'configuration', 'play']) {
      this.names[state] = Object.fromEntries(Object.entries(packets[state].clientbound).map(([k, v]) => [v.protocol_id, k.slice(10)]));
    }
    this.chat = [];
  }

  send(name, ...parts) {
    const body = Buffer.concat([varint(this.packets[this.state].serverbound['minecraft:' + name].protocol_id), ...parts]);
    this.socket.write(Buffer.concat([varint(body.length), body]));
  }

  join() {
    return new Promise((resolve, reject) => {
      this.state = 'handshake';
      this.health = this.maxHealth = this.food = undefined;
      let pending = Buffer.alloc(0);
      this.onJoined = resolve;
      this.onRefused = reject;
      this.socket = net.connect(this.port, '127.0.0.1', () => {
        this.send('intention', varint(PROTOCOL), string('localhost'), number('writeUInt16BE', 2, this.port), varint(2));
        this.state = 'login';
        const uuid = createHash('md5').update('OfflinePlayer:' + this.name).digest();
        this.send('hello', string(this.name), uuid);
      });
      this.closed = new Promise((r) => this.socket.on('close', r));
      this.socket.on('error', reject);
      this.socket.on('data', (data) => {
        pending = Buffer.concat([pending, data]);
        for (;;) {
          const r = new Reader(pending);
          let len;
          try { len = r.varint(); } catch { return; }
          if (Number.isNaN(len) || pending.length < r.pos + len) return;
          const packet = new Reader(r.take(len));
          pending = pending.subarray(r.pos);
          try { this.handle(this.names[this.state][packet.varint()], packet); } catch (e) { reject(e); this.error = e; }
        }
      });
    });
  }

  handle(name, p) {
    switch (this.state + ':' + name) {
      case 'login:login_finished': this.send('login_acknowledged'); this.state = 'configuration'; break;
      case 'configuration:select_known_packs': this.send('select_known_packs', p.buf.subarray(p.pos)); break;
      case 'configuration:finish_configuration': this.send('finish_configuration'); this.state = 'play'; break;
      case 'configuration:keep_alive':
      case 'play:keep_alive': this.send('keep_alive', p.take(8)); break;
      case 'configuration:ping':
      case 'play:ping': this.send('pong', p.take(4)); break;
      case 'play:login': this.entityId = p.int(); break;
      case 'play:player_position': {
        const id = p.varint();
        const [x, y, z] = [p.double(), p.double(), p.double()];
        p.take(24);
        const [yaw, pitch] = [p.float(), p.float()];
        this.send('accept_teleportation', varint(id), double(x), double(y), double(z), float(yaw), float(pitch));
        this.send('player_loaded');
        this.position = [x, y, z];
        this.onJoined();
        break;
      }
      case 'play:set_health': this.health = p.float(); this.food = p.varint(); break;
      case 'play:update_attributes': {
        if (p.varint() !== this.entityId) break;
        for (let n = p.varint(); n--;) {
          const id = p.varint(), base = p.double();
          for (let m = p.varint(); m--;) { p.string(); p.double(); p.varint(); }
          if (id === this.maxHealthId) this.maxHealth = base;
        }
        break;
      }
      case 'play:system_chat': this.chat.push(text(p.nbt())); break;
      case 'login:login_disconnect':
      case 'configuration:disconnect':
      case 'play:disconnect': this.onRefused(new Error(this.name + ': сервер отключил клиента')); break;
    }
  }

  /** Сообщения датапака, полученные этим клиентом с прошлого вызова */
  takeMessages() { return this.chat.splice(0).filter((m) => /❤|HeartDebt/.test(m)); }
  respawn() { this.send('client_command', varint(0)); }
  /** Повторяет текущую позицию, чтобы сервер обработал блоки внутри игрока */
  touch() { this.send('move_player_pos', ...this.position.map(double), Buffer.from([0])); }
  useItem() { this.send('use_item', varint(0), varint(1), float(0), float(0)); }
  leave() { this.socket.end(); return this.closed; }
}
