/* чтение форматов игры без сторонних библиотек: zip (jar), PNG, NBT */
const fs = require('fs');
const zlib = require('zlib');

function readZip(file) {
  const buf = fs.readFileSync(file);
  let e = buf.length - 22;
  while (e >= 0 && e > buf.length - 65558 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0 || buf.readUInt32LE(e) !== 0x06054b50) throw new Error('не zip');
  const count = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const map = new Map();
  for (let i = 0; i < count && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const nl = buf.readUInt16LE(p + 28);
    map.set(buf.toString('utf8', p + 46, p + 46 + nl), { method: buf.readUInt16LE(p + 10), size: buf.readUInt32LE(p + 20), at: buf.readUInt32LE(p + 42) });
    p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return name => {
    const f = map.get(name);
    if (!f) return null;
    const start = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28);
    const data = buf.subarray(start, start + f.size);
    return f.method === 8 ? zlib.inflateRawSync(data, { maxOutputLength: 1 << 20 }) : Buffer.from(data);
  };
}

/* проверка скина 64×64; slim — пустая полоса справа от правой руки (пиксель 55,20) */
function skinInfo(b) {
  const bad = () => new Error('нужен скин в формате PNG 64×64');
  if (!b || b.length < 33 || b.toString('hex', 0, 8) !== '89504e470d0a1a0a' || b.readUInt32BE(16) !== 64 || b.readUInt32BE(20) !== 64) throw bad();
  const depth = b[24], type = b[25], interlace = b[28];
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!channels || ![1, 2, 4, 8, 16].includes(depth)) throw bad();
  const idat = []; let trns = null;
  for (let p = 8; p + 8 <= b.length;) {
    const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n);
    if (t === 'IDAT') idat.push(d); else if (t === 'tRNS') trns = d;
    p += 12 + n;
  }
  let raw;
  try { raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: 1 << 17 }); } catch { throw new Error('файл повреждён'); }
  if (interlace) return { slim: false };
  const stride = Math.ceil(64 * channels * depth / 8), bpp = Math.max(1, channels * depth / 8);
  if (raw.length < (stride + 1) * 64) throw new Error('файл повреждён');
  let prev = Buffer.alloc(stride), row;
  for (let y = 0; y <= 20; y++) {
    const filter = raw[y * (stride + 1)];
    row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0, up = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = up;
      else if (filter === 3) add = (a + up) >> 1;
      else if (filter === 4) { const q = a + up - c, pa = Math.abs(q - a), pb = Math.abs(q - up), pc = Math.abs(q - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      row[x] = (row[x] + add) & 255;
    }
    prev = row;
  }
  const sz = depth / 8;
  if (type === 6) return { slim: row[55 * 4 * sz + 3 * sz] === 0 };
  if (type === 4) return { slim: row[55 * 2 * sz + sz] === 0 };
  if (type === 3 && trns) {
    const per = 8 / depth, idx = (row[Math.floor(55 / per)] >> (8 - depth * (55 % per + 1))) & ((1 << depth) - 1);
    return { slim: idx < trns.length && trns[idx] === 0 };
  }
  return { slim: false };
}

function readNBT(file) {
  try {
    let b = fs.readFileSync(file);
    if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b, { maxOutputLength: 1 << 25 });
    let p = 0, nodes = 0;
    const need = n => { if (n < 0 || p + n > b.length) throw new Error('nbt'); const at = p; p += n; return at; };
    const u8 = () => b[need(1)], i32 = () => b.readInt32BE(need(4));
    const str = () => { const n = b.readUInt16BE(need(2)), at = need(n); return b.toString('utf8', at, at + n); };
    const val = (t, depth) => {
      if (depth > 64 || ++nodes > 500000) throw new Error('nbt');
      switch (t) {
        case 1: return u8();
        case 2: return b.readInt16BE(need(2));
        case 3: return i32();
        case 4: return Number(b.readBigInt64BE(need(8)));
        case 5: return b.readFloatBE(need(4));
        case 6: return b.readDoubleBE(need(8));
        case 7: need(i32()); return null;
        case 8: return str();
        case 9: { const it = u8(), n = i32(), out = []; for (let i = 0; i < n && it; i++) out.push(val(it, depth + 1)); return out; }
        case 10: { const o = Object.create(null); for (let it = u8(); it; it = u8()) { const k = str(); o[k] = val(it, depth + 1); } return o; }
        case 11: need(i32() * 4); return null;
        case 12: need(i32() * 8); return null;
        default: throw new Error('nbt');
      }
    };
    if (u8() !== 10) return {};
    str();
    return val(10, 0);
  } catch { return {}; }
}

module.exports = { readZip, skinInfo, readNBT };
