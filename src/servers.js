/* дописывает серверы в servers.dat, не трогая уже записанные байты */
const fs = require('fs');
const path = require('path');
const { readNBT } = require('./files');

const str = s => { const b = Buffer.from(s, 'utf8'), n = Buffer.alloc(2); n.writeUInt16BE(b.length); return Buffer.concat([n, b]); };
const entry = s => Buffer.concat([Buffer.from([8]), str('name'), str(s.name || s.ip), Buffer.from([8]), str('ip'), str(s.ip), Buffer.from([0])]);
const int = n => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const header = Buffer.concat([Buffer.from([10]), str(''), Buffer.from([9]), str('servers'), Buffer.from([10])]);

/* где в файле начинается и заканчивается список servers */
function findList(b) {
  let p = 0, steps = 0;
  const take = n => { if (n < 0 || p + n > b.length) throw new Error('nbt'); const at = p; p += n; return at; };
  const u8 = () => b[take(1)], i32 = () => b.readInt32BE(take(4)), name = () => { const n = b.readUInt16BE(take(2)); return b.toString('utf8', take(n), p); };
  const skip = (t, d) => {
    if (d > 64 || ++steps > 500000) throw new Error('nbt');
    if (t >= 1 && t <= 6) take([1, 2, 4, 8, 4, 8][t - 1]);
    else if (t === 7) take(i32()); else if (t === 8) name(); else if (t === 11) take(i32() * 4); else if (t === 12) take(i32() * 8);
    else if (t === 9) { const it = u8(), n = i32(); for (let i = 0; i < n; i++) skip(it, d + 1); }
    else if (t === 10) for (let it = u8(); it; it = u8()) { name(); skip(it, d + 1); }
    else throw new Error('nbt');
  };
  if (u8() !== 10) throw new Error('nbt');
  name();
  for (let t = u8(); t; t = u8()) {
    if (name() === 'servers' && t === 9) {
      const typeAt = p, it = u8(), countAt = p, count = i32();
      if (count > 0 && it !== 10) throw new Error('nbt');
      for (let i = 0; i < count; i++) skip(it, 1);
      return { typeAt, countAt, count, end: p };
    }
    skip(t, 1);
  }
  throw new Error('nbt');
}

function addServers(file, wanted) {
  const old = fs.existsSync(file) ? fs.readFileSync(file) : null;
  const have = new Set((old ? readNBT(file).servers || [] : []).map(x => String(x?.ip).toLowerCase()));
  const fresh = wanted.filter(s => !have.has(s.ip.toLowerCase()));
  if (!fresh.length) return 0;
  let out;
  if (!old) out = Buffer.concat([header, int(fresh.length), ...fresh.map(entry), Buffer.from([0])]);
  else {
    const l = findList(old); /* непонятный файл не переписываем: будет ошибка */
    out = Buffer.concat([old.subarray(0, l.typeAt), Buffer.from([10]), int(l.count + fresh.length), old.subarray(l.countAt + 4, l.end), ...fresh.map(entry), old.subarray(l.end)]);
    fs.copyFileSync(file, file + '.ember-backup');
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', out); fs.renameSync(file + '.tmp', file);
  return fresh.length;
}
module.exports = { addServers };
