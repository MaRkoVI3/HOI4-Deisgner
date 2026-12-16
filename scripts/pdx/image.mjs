// Image helpers for the importer: decode DirectDraw Surface (.dds) and Targa
// (.tga) textures to RGBA, and encode RGBA as PNG. Only Node's standard
// library (zlib) is used.
//
// Supported DDS formats: DXT1 (BC1), DXT3 (BC2), DXT5 (BC3), and uncompressed
// 8-bit-per-channel RGB(A) with any channel masks. That covers HOI4's UI art.

import { deflateSync, crc32 } from 'node:zlib';

/** @typedef {{ width: number, height: number, data: Uint8Array }} Image  RGBA, row-major */

// ----------------------------------------------------------------------- DDS

const fourCC = (buf, off) => String.fromCharCode(buf[off], buf[off + 1], buf[off + 2], buf[off + 3]);

export function decodeDDS(buf) {
  if (fourCC(buf, 0) !== 'DDS ') throw new Error('not a DDS file');
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u32 = (o) => dv.getUint32(o, true);
  const height = u32(12);
  const width = u32(16);
  const pfFlags = u32(80);
  const cc = fourCC(buf, 84);
  let offset = 128;
  const out = new Uint8Array(width * height * 4);

  if (pfFlags & 0x4) {
    if (cc === 'DX10') throw new Error('DX10 DDS is not supported');
    const kind = { DXT1: 1, DXT3: 3, DXT5: 5 }[cc];
    if (!kind) throw new Error(`unsupported DDS format ${cc}`);
    decodeBlocks(buf.subarray(offset), width, height, kind, out);
    return { width, height, data: out };
  }

  // Uncompressed: bit count + channel masks.
  const bits = u32(88);
  const masks = [u32(92), u32(96), u32(100), (pfFlags & 0x1) ? u32(104) : 0];
  const bpp = bits / 8;
  const pitch = Math.ceil((width * bits) / 8);
  const chan = masks.map((m) => {
    if (!m) return null;
    const s = 31 - Math.clz32(m & -m);
    const max = m >>> s;
    return { m, s, max };
  });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = offset + y * pitch + x * bpp;
      let px = 0;
      for (let b = 0; b < bpp; b++) px |= buf[o + b] << (8 * b);
      px >>>= 0;
      const i = (y * width + x) * 4;
      for (let c = 0; c < 4; c++) {
        const ch = chan[c];
        out[i + c] = ch ? Math.round((((px & ch.m) >>> ch.s) * 255) / ch.max) : c === 3 ? 255 : 0;
      }
    }
  }
  return { width, height, data: out };
}

function rgb565(c) {
  const r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

function decodeBlocks(src, width, height, kind, out) {
  const bw = Math.max(1, Math.ceil(width / 4));
  const bh = Math.max(1, Math.ceil(height / 4));
  const blockSize = kind === 1 ? 8 : 16;
  let p = 0;
  const alpha = new Uint8Array(16);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      alpha.fill(255);
      let c = p;
      if (kind === 3) {
        for (let i = 0; i < 16; i++) {
          const byte = src[p + (i >> 1)];
          const a = (i & 1) ? byte >> 4 : byte & 15;
          alpha[i] = a * 17;
        }
        c = p + 8;
      } else if (kind === 5) {
        const a0 = src[p], a1 = src[p + 1];
        const pal = [a0, a1];
        if (a0 > a1) for (let i = 1; i < 7; i++) pal.push(Math.round(((7 - i) * a0 + i * a1) / 7));
        else { for (let i = 1; i < 5; i++) pal.push(Math.round(((5 - i) * a0 + i * a1) / 5)); pal.push(0, 255); }
        // 48 bits of 3-bit indices
        let bitsLo = src[p + 2] | (src[p + 3] << 8) | (src[p + 4] << 16);
        let bitsHi = src[p + 5] | (src[p + 6] << 8) | (src[p + 7] << 16);
        for (let i = 0; i < 8; i++) { alpha[i] = pal[bitsLo & 7]; bitsLo >>= 3; }
        for (let i = 8; i < 16; i++) { alpha[i] = pal[bitsHi & 7]; bitsHi >>= 3; }
        c = p + 8;
      }
      const c0 = src[c] | (src[c + 1] << 8);
      const c1 = src[c + 2] | (src[c + 3] << 8);
      const col0 = rgb565(c0), col1 = rgb565(c1);
      const cols = [col0, col1];
      if (kind !== 1 || c0 > c1) {
        cols.push(col0.map((v, i) => Math.round((2 * v + col1[i]) / 3)), col0.map((v, i) => Math.round((v + 2 * col1[i]) / 3)));
      } else {
        cols.push(col0.map((v, i) => Math.round((v + col1[i]) / 2)), [0, 0, 0]);
      }
      const idx = (src[c + 4] | (src[c + 5] << 8) | (src[c + 6] << 16) | (src[c + 7] << 24)) >>> 0;
      for (let i = 0; i < 16; i++) {
        const x = bx * 4 + (i & 3), y = by * 4 + (i >> 2);
        if (x >= width || y >= height) continue;
        const ci = (idx >>> (2 * i)) & 3;
        const o = (y * width + x) * 4;
        out[o] = cols[ci][0]; out[o + 1] = cols[ci][1]; out[o + 2] = cols[ci][2];
        out[o + 3] = kind === 1 ? (c0 <= c1 && ci === 3 ? 0 : 255) : alpha[i];
      }
      p += blockSize;
    }
  }
}

// ----------------------------------------------------------------------- TGA

export function decodeTGA(buf) {
  const idLen = buf[0], cmapType = buf[1], type = buf[2];
  if (cmapType !== 0 || ![2, 10].includes(type)) throw new Error(`unsupported TGA type ${type}`);
  const width = buf[12] | (buf[13] << 8);
  const height = buf[14] | (buf[15] << 8);
  const bpp = buf[16] / 8;
  const topDown = (buf[17] & 0x20) !== 0;
  let p = 18 + idLen;
  const px = new Uint8Array(width * height * 4);
  const put = (i, o) => { px[i * 4] = buf[o + 2]; px[i * 4 + 1] = buf[o + 1]; px[i * 4 + 2] = buf[o]; px[i * 4 + 3] = bpp === 4 ? buf[o + 3] : 255; };
  let i = 0;
  const total = width * height;
  if (type === 2) { for (; i < total; i++, p += bpp) put(i, p); }
  else {
    while (i < total) {
      const h = buf[p++];
      const n = (h & 127) + 1;
      if (h & 128) { for (let k = 0; k < n; k++) put(i++, p); p += bpp; }
      else for (let k = 0; k < n; k++, p += bpp) put(i++, p);
    }
  }
  const img = { width, height, data: px };
  return topDown ? img : flipY(img);
}

// --------------------------------------------------------------- transforms

export function flipY(img) {
  const { width, height, data } = img;
  const out = new Uint8Array(data.length);
  const row = width * 4;
  for (let y = 0; y < height; y++) out.set(data.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
  return { width, height, data: out };
}

export function crop(img, x0, y0, w, h) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) out.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + w) * 4), y * w * 4);
  return { width: w, height: h, data: out };
}

/** Trim fully transparent borders (keeps at least 1×1). */
export function trim(img) {
  const { width, height, data } = img;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return img;
  return crop(img, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

// ----------------------------------------------------------------------- PNG

export function encodePNG({ width, height, data }) {
  const row = width * 4;
  const raw = Buffer.alloc((row + 1) * height);
  const prev = new Uint8Array(row);
  const cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(row));
  for (let y = 0; y < height; y++) {
    const cur = data.subarray(y * row, (y + 1) * row);
    // Try each filter, keep the one with the smallest sum of absolute values.
    let best = 0, bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      const o = cand[f];
      let score = 0;
      for (let i = 0; i < row; i++) {
        const a = i >= 4 ? cur[i - 4] : 0, b = y ? prev[i] : 0, c = i >= 4 && y ? prev[i - 4] : 0;
        let pred = 0;
        if (f === 1) pred = a; else if (f === 2) pred = b; else if (f === 3) pred = (a + b) >> 1;
        else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        const v = (cur[i] - pred) & 255;
        o[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) { bestScore = score; best = f; }
    }
    raw[y * (row + 1)] = best;
    raw.set(cand[best], y * (row + 1) + 1);
    prev.set(cur);
  }
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const tb = Buffer.concat([Buffer.from(type, 'latin1'), body]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(tb) >>> 0);
    return Buffer.concat([len, tb, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
