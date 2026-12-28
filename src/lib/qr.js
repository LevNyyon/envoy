// A QR code of a text, as rows of 0 and 1 (1 is dark), and as an SVG. Pure, no library: the line code a phone scans in Setup is a
// secret, so it is drawn here and never handed to somebody else's script.
// ponytail: byte mode, error level L, versions 1 to 10 (up to 271 bytes). A longer text throws; add versions to the tables if one is needed.
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346]; // codewords in a code of version v
const EC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18];             // error codewords per block, level L
const BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4];                  // blocks, level L
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

// the field of 256 elements the error codewords are worked out in
const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function errorWords(data, n) {
  const div = new Array(n).fill(0); div[n - 1] = 1;
  for (let i = 0, root = 1; i < n; i++, root = mul(root, 2)) for (let j = 0; j < n; j++) { div[j] = mul(div[j], root); if (j + 1 < n) div[j] ^= div[j + 1]; }
  const rem = new Array(n).fill(0);
  for (const b of data) { const f = b ^ rem.shift(); rem.push(0); div.forEach((c, i) => { rem[i] ^= mul(c, f); }); }
  return rem;
}

export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const room = (v) => Math.floor(((TOTAL[v] - EC[v] * BLOCKS[v]) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((x) => bytes.length <= room(x));
  if (!v) throw new Error('too long for a QR code here');
  const nData = TOTAL[v] - EC[v] * BLOCKS[v];

  // the data: mode, length, the bytes, a terminator, then padding to the full count
  const bits = []; const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, nData * 8 - bits.length)); put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < nData * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  // split into blocks (the last ones a byte longer), add each block's error words, and deal them out in turn
  const short = Math.floor(nData / BLOCKS[v]), long = nData % BLOCKS[v], blocks = [];
  for (let i = 0, at = 0; i < BLOCKS[v]; i++) { const len = short + (i >= BLOCKS[v] - long ? 1 : 0); const d = data.slice(at, at + len); at += len; blocks.push({ d, e: errorWords(d, EC[v]) }); }
  const words = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.d.length) words.push(b.d[i]);
  for (let i = 0; i < EC[v]; i++) for (const b of blocks) words.push(b.e[i]);

  const n = v * 4 + 17, m = Array.from({ length: n }, () => new Array(n).fill(0)), fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, dark) => { if (x >= 0 && x < n && y >= 0 && y < n) { m[y][x] = dark ? 1 : 0; fixed[y][x] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } // timing
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); } // finders
  const A = ALIGN[v];
  for (const ax of A) for (const ay of A) if (!((ax === 6 && ay === 6) || (ax === 6 && ay === n - 7) || (ax === n - 7 && ay === 6))) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  // format (error level L and the mask), written twice; called once now to reserve its cells, and again per mask
  const format = (mask) => {
    const d = (1 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const f = ((d << 10) | r) ^ 0x5412, bit = (i) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  if (v >= 7) { // the version, written twice
    let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const f = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const dark = ((f >>> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, dark); set(b, a, dark); }
  }
  // the words, in the zigzag from the bottom right
  let k = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert;
      if (!fixed[y][x] && k < words.length * 8) { m[y][x] = (words[k >>> 3] >>> (7 - (k & 7))) & 1; k++; }
    }
  }
  // the mask that leaves the calmest picture (long runs, 2 by 2 blocks and an uneven share of dark all count against one)
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const flip = (mask) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASK[mask](x, y) === 0) m[y][x] ^= 1; };
  const score = () => {
    let s = 0, dark = 0;
    for (let y = 0; y < n; y++) for (let x = 0, runR = 0, runC = 0; x < n; x++) {
      dark += m[y][x];
      runR = x && m[y][x] === m[y][x - 1] ? runR + 1 : 1; if (runR === 5) s += 3; else if (runR > 5) s++;
      runC = x && m[x][y] === m[x - 1][y] ? runC + 1 : 1; if (runC === 5) s += 3; else if (runC > 5) s++;
      if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) s += 3;
    }
    return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  };
  let best = 0, low = Infinity;
  for (let mask = 0; mask < 8; mask++) { flip(mask); format(mask); const s = score(); if (s < low) { low = s; best = mask; } flip(mask); }
  flip(best); format(best);
  return m;
}

// the same as a picture: dark squares on white, with the quiet border a scanner needs
export function qrSvg(text, { size = 260 } = {}) {
  const m = qr(text), n = m.length;
  const d = m.map((row, y) => row.map((on, x) => (on ? `M${x + 4},${y + 4}h1v1h-1z` : '')).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" width="${size}" height="${size}" role="img" aria-label="A code for the phone's camera" style="background:#fff;border-radius:8px"><path fill="#000" d="${d}"/></svg>`;
}
