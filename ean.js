// EAN-13 / UPC-A from a camera picture, without a library. A row of brightness values in, 13 digits or null out.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const runs = s => [...s.matchAll(/(.)\1*/g)].map(m => m[0].length);
const LW = L.map(runs), GW = LW.map(w => [...w].reverse());
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
export const check = d => typeof d === 'string' && /^\d{12,13}$/.test(d) && [...d].reverse().reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
// Bars and gaps as [dark, width]: edges lie where the brightness crosses the middle between the brightest and darkest of the surroundings, measured between two pixels; ripples that are too weak are noise.
export function bars(row, w = Math.max(10, row.length >> 4)) {
  const n = row.length;
  // Darkest and brightest within w pixels on both sides, with two queues, so that the work grows with the length only.
  const d = new Float64Array(n), lo = [], hi = []; let a = 0, b = 0;
  for (let i = 0, k = 0; i < n; i++) {
    for (; k < Math.min(n, i + w + 1); k++) { while (lo.length > a && row[lo.at(-1)] >= row[k]) lo.pop(); lo.push(k); while (hi.length > b && row[hi.at(-1)] <= row[k]) hi.pop(); hi.push(k); }
    while (lo[a] < i - w) a++; while (hi[b] < i - w) b++;
    d[i] = (row[lo[a]] + row[hi[b]]) / 2 - row[i];
  }
  let raw = [], from = 0, peak = Math.abs(d[0]);
  for (let i = 1; i < n; i++) { if (d[i] > 0 !== d[i - 1] > 0) { const edge = i - 1 + d[i - 1] / (d[i - 1] - d[i]); raw.push([d[i - 1] > 0 ? 1 : 0, from, edge, peak]); from = edge; peak = 0; } peak = Math.max(peak, Math.abs(d[i])); }
  raw.push([d[n - 1] > 0 ? 1 : 0, from, n - 1, peak]);
  const strong = raw.map(r => r[3]).sort((x, y) => y - x)[Math.min(raw.length - 1, 12)], out = [];
  for (const r of raw) { const last = out.at(-1); if (last && (r[3] < strong * .3 || last[0] === r[0])) last[1] += r[2] - r[1]; else out.push([r[0], r[2] - r[1]]); }
  return out;
}
function digit(four, sets) {
  const t = four.reduce((a, b) => a + b, 0); let best = [9, null], second = 9;
  for (const [name, W] of sets) W.forEach((w, d) => { const e = w.reduce((s, x, i) => s + Math.abs(x - four[i] * 7 / t), 0); if (e < best[0]) { second = best[0]; best = [e, [name, d]]; } else if (e < second) second = e; });
  return best[0] < 1.5 && second - best[0] > .1 ? best[1] : null;
}
function from(r) {
  for (let i = 0; i + 59 <= r.length; i++) {
    if (r[i][0] !== 1) continue; const w = r.slice(i, i + 59).map(x => x[1]), unit = (w[0] + w[1] + w[2]) / 3, near = k => Math.abs(w[k] - unit) < unit * .8;
    if (!near(0) || !near(1) || !near(2) || ![27, 28, 29, 30, 31, 56, 57, 58].every(near)) continue;
    const total = w.reduce((a, b) => a + b, 0); if (Math.abs(total / 95 - unit) > unit * .4) continue;
    let left = '', par = '', right = '', ok = true;
    for (let d = 0; d < 6 && ok; d++) { const x = digit(w.slice(3 + 4 * d, 7 + 4 * d), [['L', LW], ['G', GW]]); if (x) { par += x[0]; left += x[1]; } else ok = false; }
    for (let d = 0; d < 6 && ok; d++) { const x = digit(w.slice(32 + 4 * d, 36 + 4 * d), [['R', LW]]); if (x) right += x[1]; else ok = false; }
    const f = ok ? FIRST.indexOf(par) : -1; if (f < 0) continue; const code = f + left + right; if (check(code)) return code;
  }
  return null;
}
// A narrow window helps with a small code beside something dark, a wide one with a large code.
export function decodeRow(row) { for (const w of [row.length >> 4, row.length >> 6, row.length >> 3]) { if (w < 5) continue; const r = bars(row, w), code = from(r) ?? from([...r].reverse()); if (code) return code; } return null; }
// Lines across the whole picture in several directions. Two of them have to agree, so that a chance pattern is not taken for a code.
export function decodeImage({ data, width, height }, { angles = [0, 90, 15, -15, 75, -75, 35, -35, 55, -55], lines = 32 } = {}) {
  if (![width, height, lines].every(v => Number.isInteger(v) && v > 0) || width > 65535 || height > 65535 || lines > 1000 || ![...angles].every(Number.isFinite) || !(data?.length >= width * height * 4)) throw new RangeError('decodeImage needs { data, width, height } as from getImageData, 1 to 1000 lines and angles in degrees');
  const seen = new Map(), mx = width / 2, my = height / 2;
  // The same direction given twice, or turned round by 180 degrees, is one direction.
  for (const a of new Set([...angles].map(a => ((a % 180) + 180) % 180))) {
    const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), half = (Math.abs(s) * width + Math.abs(c) * height) / 2;
    const m = Math.max(1, Math.min(lines, Math.floor(half)));      // at least 2 pixels apart: the same pixels must not count twice
    for (let k = 0; k < m; k++) {
      const off = half * ((2 * k + 1) / m - 1), row = [], path = [];
      const reach = Math.ceil((Math.abs(c) * width + Math.abs(s) * height) / 2);
      for (let q = -reach; q <= reach; q++) { const x = Math.round(mx + q * c - off * s), y = Math.round(my + q * s + off * c); if (x < 0 || y < 0 || x >= width || y >= height) { if (row.length) break; continue; } const p = (y * width + x) * 4; path.push(p); row.push(.3 * data[p] + .59 * data[p + 1] + .11 * data[p + 2]); }
      if (row.length < 95) continue;
      const code = decodeRow(row); if (!code) continue;
      // The second line has to look elsewhere: at most half of its pixels may be those of an earlier one.
      const before = seen.get(code) ?? []; if (before.some(b => path.filter(p => b.has(p)).length <= path.length / 2)) return code;
      before.push(new Set(path)); seen.set(code, before);
    }
  }
  return null;
}
export function draw(code) { if (!check(code)) throw new RangeError('draw needs a valid code of 12 or 13 digits'); code = String(code).padStart(13, '0'); const p = FIRST[code[0]]; return '101' + [...code.slice(1, 7)].map((c, i) => p[i] === 'L' ? L[c] : [...L[c]].reverse().map(b => 1 - b).join('')).join('') + '01010' + [...code.slice(7)].map(c => [...L[c]].map(b => 1 - b).join('')).join('') + '101'; }
