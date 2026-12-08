'use strict';

/* 生成托盘与应用图标（无第三方依赖）。用法：node scripts/make-icons.cjs */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head, body, tail]);
}

function png(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function draw(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 32;
  const inRoundRect = (x, y, left, top, right, bottom, radius) => {
    if (x < left || x >= right || y < top || y >= bottom) return false;
    const r = radius;
    const cx = x < left + r ? left + r : (x >= right - r ? right - r : x + 0.5);
    const cy = y < top + r ? top + r : (y >= bottom - r ? bottom - r : y + 0.5);
    return (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r;
  };
  const inRect = (x, y, left, top, right, bottom) =>
    x >= left && x < right && y >= top && y < bottom;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      if (inRoundRect(x, y, 1.5 * scale, 1.5 * scale, 30.5 * scale, 30.5 * scale, 6 * scale)) {
        r = 26; g = 115; b = 232; a = 255;
        const stem = inRect(x, y, 10.2 * scale, 7.5 * scale, 13.8 * scale, 24.5 * scale);
        const bowlTop = inRect(x, y, 13.8 * scale, 7.5 * scale, 21.8 * scale, 10.6 * scale);
        const bowlRight = inRect(x, y, 18.7 * scale, 10.6 * scale, 21.8 * scale, 14.4 * scale);
        const bowlMid = inRect(x, y, 13.8 * scale, 14.4 * scale, 21.8 * scale, 17.4 * scale);
        const bowlInner = inRect(x, y, 13.8 * scale, 10.6 * scale, 16.8 * scale, 14.4 * scale);
        if ((stem || bowlTop || bowlRight || bowlMid) && !bowlInner) {
          r = 255; g = 255; b = 255;
        }
        if (x >= 22.5 * scale && x < 24.5 * scale && y >= 18 * scale && y < 24.5 * scale) {
          r = 255; g = 255; b = 255;
        }
      }
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = a;
    }
  }
  return png(size, size, pixels);
}

function ico(pngData, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngData.length, 8);
  entry.writeUInt32LE(22, 12);
  return Buffer.concat([header, entry, pngData]);
}

const out = path.join(__dirname, '..', 'assets');
const sizeArg = process.argv.indexOf('--size');
if (sizeArg !== -1) {
  const size = Number(process.argv[sizeArg + 1]);
  if (![32, 256].includes(size)) throw new Error('只支持 32 或 256');
  const data = draw(size);
  process.stdout.write(process.argv.indexOf('--ico') !== -1 ? ico(data, size) : data);
} else {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'tray.png'), draw(32));
  fs.writeFileSync(path.join(out, 'icon.png'), draw(256));
  fs.writeFileSync(path.join(out, 'icon.ico'), ico(draw(256), 256));
  console.log('icons written to', out);
}
