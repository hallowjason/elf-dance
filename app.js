const $ = s => document.querySelector(s), cv = $('#stage'), ctx = cv.getContext('2d');
let W, H, S = .5, railY, railZ, railEnd, dolls = [], mode = 'dance', held = null, edit = null, part = 'hat', side = -1, slot = 0, time = 0;
const HINT = '掛著的人在休息，拉下來就上場';
const say = t => $('#status').textContent = t;
const button = (txt, on, fn) => { const b = document.createElement('button'); b.textContent = txt; b.setAttribute('aria-pressed', !!on); b.onclick = fn; return b; };

// ── 收納與存檔 ──
function save() {
  try { localStorage.paperdolls = JSON.stringify(dolls.map(({ name, head, look, on, act }) => ({ name, head, look, on, act }))); }
  catch { say('瀏覽器的空間滿了，新的人關掉網頁後不會留下。先下載再刪掉幾個'); }
}
function make(o) { const d = rig({ on: true, act: '', look: dress(), ...o }); d.z = S; d.look.prop ||= { style: 'none', c: [], x: 0, y: 0, s: 1, r: 0, l: 1 };
  d.head.nose ||= window.CREW?.find(c => c.head.src === d.head.src)?.head.nose;      // 舊存檔沒有鼻子位置
  return d;
}
function place(d) {                                  // 直接放到定位
  d.z = d.on ? S : railZ; const u = d.on ? d.home / d.z : d.hook / d.z;
  d.x = u; d.y = d.on ? d.floor / d.z - sole(d) : railY / d.z + HANG; d.a = 0; still(d, 1);
}
function layout() {
  W = innerWidth; H = innerHeight; const small = W < 640, dpr = min(devicePixelRatio || 1, 2);
  cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  railY = small ? 102 : 86; railZ = small ? .13 : .19; railEnd = railY + 800 * railZ;
  const on = dolls.filter(d => d.on), off = dolls.filter(d => !d.on), n = on.length || 1, bottom = H - (small ? 84 : 92);
  const tall = max(770, ...on.map(d => TOP + sole(d))) + 10, room = bottom - railEnd; let best = { s: 0 };
  for (let rows = 1; rows < 6; rows++) {
    const per = Math.ceil(n / rows), s = min(W / (per * 385 + 120), room / (tall + (rows - 1) * 480), .85);
    if (s > best.s * 1.25) best = { s, rows, per };
  }
  S = best.s;
  on.forEach((d, i) => {
    const r = Math.floor(i / best.per), count = min(best.per, n - r * best.per); d.row = r;
    d.home = W / 2 + (i % best.per - (count - 1) / 2) * 385 * S; d.floor = bottom - (best.rows - 1 - r) * 480 * S;
  });
  const pad = small ? 34 : 70, gap = min(small ? 62 : 100, (W - pad * 2) / max(1, off.length - 1));
  off.forEach((d, i) => { d.hook = pad + i * gap; d.gap = gap; d.floor = bottom; d.row = 0; });
}
const editView = d => {
  const small = W < 640, floor = small ? H * .48 : H - 60, top = small ? railY + 8 : railEnd;
  return { x: small ? W / 2 : (W - 356) / 2, floor, z: min(1.1, (floor - top) / (TOP + sole(d) + 20)) };
};

// ── 每一格 ──
let last = performance.now(), acc = 0;
function frame(now) {
  acc += min(.05, (now - last) / 1000); last = now; const v = edit && editView(edit);
  for (const d of dolls) { const z = d === edit ? v.z : d.on || held?.d === d ? S : railZ; if (abs(d.z - z) > .0005) rescale(d, d.z + (z - d.z) * .16); }
  for (; acc > 1 / 120; acc -= 1 / 120) {
    time += 1 / 120;
    for (const d of dolls) {
      const z = d.z, g = held?.d === d && d !== edit ? { ...held, x: held.px / z, y: held.py / z } : null, me = d === edit;
      step(d, 1 / 120, time, { mode: d.act || mode, floor: (me ? v.floor : d.floor) / z, home: (me ? v.x : d.home ?? 0) / z, left: 0, right: W / z, still: me, grab: g, hook: !d.on && !g && !me && { x: d.hook / z, y: railY / z } });
    }
  }
  paint(); requestAnimationFrame(frame);
}
function paint() {
  const ink = '#2f2d26', off = dolls.filter(d => !d.on && d !== edit && held?.d !== d);
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W < 640 ? 14 : 28, railY - 12); ctx.lineTo(W - (W < 640 ? 14 : 28), railY - 12); ctx.stroke();
  const order = [...off, ...dolls.filter(d => d.on && d !== edit && held?.d !== d && !edit).sort((a, b) => a.row - b.row), ...dolls.filter(d => d === edit || held?.d === d)];
  for (const d of order) {
    if (off.includes(d)) {
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.hook, railY - 12, 5, PI, 0); ctx.lineTo(d.hook + 5, railY - 4); ctx.lineTo(d.hook, railY + 4); ctx.stroke();
      if (d.gap > 58) { ctx.fillStyle = '#6b675c'; ctx.font = '12px GenSeki, "PingFang TC"'; ctx.textAlign = 'center'; ctx.fillText(d.name.slice(0, 5), d.hook, railEnd + 4); }
    } else {
      const f = d === edit ? editView(d).floor : d.floor, lift = max(0, f - (d.y + sole(d)) * d.z);
      ctx.fillStyle = `rgba(70,62,40,${.13 / (1 + lift / 90)})`; ctx.beginPath(); ctx.ellipse(d.x * d.z, f - 2, 140 * d.z, 14 * d.z, 0, 0, 7); ctx.fill();
    }
    ctx.save(); ctx.scale(d.z, d.z); drawDoll(ctx, d); ctx.restore();
  }
  if (edit && edit.look[part].style !== 'none') handles();
  if (!dolls.some(d => d.on) && !edit && !held) {
    ctx.fillStyle = '#6b675c'; ctx.textAlign = 'center'; ctx.font = '22px GenSeki, "PingFang TC"';
    ctx.fillText(dolls.length ? '大家都下班了。拉一個下來。' : '一個人都沒有。放張照片吧。', W / 2, (railEnd + H) / 2);
  }
}

// ── 換裝時的選取框 ──
const limbPart = p => p === 'arm' || p === 'leg';
const toScreen = (m, x, y) => { const p = m.transformPoint({ x, y }); return { x: p.x * edit.z, y: p.y * edit.z }; };
function corners() {
  const b = boxOf(edit, part), m = placed(edit, part, side);
  return [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(p => toScreen(m, ...p));
}
function knob() {
  if (!limbPart(part)) return corners()[2];
  const l = edit.limbs.find(l => l.side === side && l.kind === part); return { x: l.end.x * edit.z, y: l.end.y * edit.z };
}
function handles() {
  ctx.strokeStyle = '#2f2d26'; ctx.lineWidth = 1.5;
  if (!limbPart(part)) { ctx.setLineDash([5, 6]); ctx.beginPath(); corners().forEach(p => ctx.lineTo(p.x, p.y)); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]); }
  const k = knob(); ctx.fillStyle = '#e66f4a'; ctx.beginPath(); ctx.arc(k.x, k.y, 10, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
}
function partAt(x, y) {
  const ux = x / edit.z, uy = y / edit.z;
  for (const [p, s] of [['hand', -1], ['hand', 1], ['shoe', -1], ['shoe', 1], ['prop', -1], ['hat', -1], ['top', -1], ['face', -1]]) {
    if (edit.look[p].style === 'none') continue;
    const q = placed(edit, p, s).inverse().transformPoint({ x: ux, y: uy }), b = boxOf(edit, p);
    if (q.x > b[0] && q.x < b[2] && q.y > b[1] && q.y < b[3]) return [p, s];
  }
  for (const l of edit.limbs) { const r = root(edit, l); for (const n of [r, l.mid, l.end, { x: (r.x + l.mid.x) / 2, y: (r.y + l.mid.y) / 2 }]) if (hypot(n.x - ux, n.y - uy) < 36) return [l.kind, l.side]; }
}
function editDown(x, y) {
  const k = knob(); let way = 'move';
  if (edit.look[part].style !== 'none' && hypot(k.x - x, k.y - y) < 22) way = limbPart(part) ? 'stretch' : 'turn';
  else { const p = partAt(x, y); if (!p) return false; [part, side] = p; slot = 0; panel(); if (limbPart(part)) way = 'stretch'; }
  const L = edit.look[part], c = limbPart(part) ? null : toScreen(frameOf(edit, part, side).translate(L.x, L.y), 0, 0);
  held = { d: edit, way, sx: x, sy: y, from: { ...L }, c, moved: false }; return true;
}
function editMove(x, y) {
  const L = edit.look[part], f = held.from, cap = (v, a, b) => max(a, min(b, v));
  if (held.way === 'move') {
    const m = frameOf(edit, part, side), k = m.a * m.d - m.b * m.c, dx = (x - held.sx) / edit.z, dy = (y - held.sy) / edit.z;
    L.x = cap(f.x + (m.d * dx - m.c * dy) / k, -160, 160); L.y = cap(f.y + (m.a * dy - m.b * dx) / k, -160, 160);
  } else if (held.way === 'turn') {
    const a0 = atan2(held.sy - held.c.y, held.sx - held.c.x), a1 = atan2(y - held.c.y, x - held.c.x), flip = (part === 'hand' || part === 'shoe') && side > 0 ? -1 : 1;
    L.r = atan2(sin(f.r + flip * (a1 - a0)), cos(f.r + flip * (a1 - a0)));
    L.s = cap(f.s * hypot(x - held.c.x, y - held.c.y) / (hypot(held.sx - held.c.x, held.sy - held.c.y) || 1), .3, 2.5);
  } else {
    const l = edit.limbs.find(l => l.side === side && l.kind === part), r = root(edit, l), at = (px, py) => hypot(px / edit.z - r.x, py / edit.z - r.y);
    L.l = cap(f.l * at(x, y) / (held.len ||= max(30, at(held.sx, held.sy))), .5, 2.5);
  }
  sliders();
}

// ── 抓人 ──
function hit(x, y) {
  const list = [...dolls].filter(d => edit ? !d.on && d !== edit : true).sort((a, b) => b.on - a.on || b.row - a.row);
  for (const d of list) {
    const ux = x / d.z, uy = y / d.z;
    if (d.on) for (const l of d.limbs) {
      const a = atan2(l.end.y - l.mid.y, l.end.x - l.mid.x), q = l.kind === 'leg' ? 40 : 42;
      if (hypot(ux - l.end.x - cos(a) * q, uy - l.end.y - sin(a) * q) < max(48, 24 / d.z)) return { d, limb: l };
    }
    const q = spin(ux - d.x, uy - d.y, -d.a);
    if (abs(q.x) < (d.on ? 130 : 170) && q.y > -TOP && q.y < (d.on ? 100 : 260)) return { d, lx: q.x, ly: q.y };
  }
}
cv.onpointerdown = ev => {
  const x = ev.clientX, y = ev.clientY;
  if (edit && editDown(x, y)) cv.setPointerCapture(ev.pointerId);
  else {
    const h = hit(x, y); if (edit) { if (h) open(h.d); else open(null); return; }
    if (!h) return;
    held = { ...h, px: x, py: y, sx: x, sy: y }; cv.setPointerCapture(ev.pointerId);
  }
  cv.classList.add('held');
};
cv.onpointermove = ev => {
  if (!held) return; const x = ev.clientX, y = ev.clientY;
  if (edit) return editMove(x, y);
  held.px = x; held.py = y; held.moved ||= hypot(x - held.sx, y - held.sy) > 6;
};
cv.onpointerup = cv.onpointercancel = ev => {
  cv.classList.remove('held'); if (!held) return; const { d, moved, py, limb } = held; held = null;
  if (edit) { layout(); return save(); }
  if (!moved) { if (d.on) open(d); else stage(d, true); }
  else if (!limb || py < railEnd) stage(d, py > railEnd - 10);
};
function stage(d, on) { if (d.on !== on) { d.on = on; if (on) { dolls.splice(dolls.indexOf(d), 1); dolls.push(d); } } layout(); save(); }
const all = on => { open(null); dolls.forEach(d => d.on = on); layout(); save(); };
$('#allon').onclick = () => all(true); $('#alloff').onclick = () => all(false);

// ── 換裝面板 ──
function open(d) {
  edit = d; held = null; $('#panel').hidden = !d; $('#actions').hidden = !!d; $('#remove').textContent = '刪除';
  if (d) { $('#name').value = d.name; $('#act').value = d.act || ''; $('#hang').textContent = d.on ? '掛回去' : '叫上場'; panel(); say('直接拖衣服，橘點可以放大和旋轉'); }
  else { say(HINT); layout(); save(); }
}
function panel() {
  const L = edit.look[part], w = WEAR[part], st = w.styles[L.style];
  $('#suits').replaceChildren(...Object.entries(SUITS).map(([name, suit]) => button(name, PARTS.every(p => !suit[p] || suit[p][0] === edit.look[p].style), () => {
    for (const [p, [style, ...c]] of Object.entries(suit)) Object.assign(edit.look[p], { style, c });
    slot = 0; panel(); save();
  })));
  $('#tabs').replaceChildren(...PARTS.map(p => button(WEAR[p].label, p === part, () => { part = p; slot = 0; panel(); })));
  $('#styles').replaceChildren(...Object.entries(w.styles).map(([k, s]) => button(s.name, k === L.style, () => { L.style = k; slot = 0; while (L.c.length < s.n) L.c.push(any(COLORS)); panel(); save(); })));
  const n = st?.n || 0;
  $('#slots').hidden = $('#colors').hidden = !n;
  $('#slots').replaceChildren(...L.c.slice(0, n).map((c, i) => { const b = button('', i === slot, () => { slot = i; panel(); }); b.style.background = c; b.ariaLabel = `第 ${i + 1} 個顏色`; return b; }));
  const pickColor = c => { L.c[slot] = c; $('#slots').children[slot].style.background = c; save(); };
  const own = document.createElement('label'), inp = Object.assign(document.createElement('input'), { type: 'color', value: L.c[slot] || '#e66f4a', ariaLabel: '自選顏色' });
  inp.oninput = () => pickColor(inp.value); own.append('自選', inp);
  $('#colors').replaceChildren(...COLORS.map(c => { const b = button('', false, () => pickColor(c)); b.removeAttribute('aria-pressed'); b.style.background = c; b.ariaLabel = c; return b; }), own);
  const rows = limbPart(part) ? [['長短', 'l', .5, 2.5], ['粗細', 's', .4, 1.8]] : [['左右', 'x', -160, 160], ['上下', 'y', -160, 160], ['大小', 's', .3, 2.5], ['旋轉', 'r', -PI, PI]];
  $('#sliders').replaceChildren(...rows.map(([t, k, a, b]) => {
    const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'range', min: a, max: b, step: 'any' });
    i.dataset.k = k; i.oninput = () => { edit.look[part][k] = +i.value; }; i.onchange = save; l.append(t, i); return l;
  }));
  sliders();
}
function sliders() { document.querySelectorAll('#sliders input').forEach(i => i.value = edit.look[part][i.dataset.k]); }
$('#done').onclick = () => open(null);
$('#name').oninput = ev => { edit.name = ev.target.value.trim() || '無名氏'; };
$('#act').onchange = ev => { edit.act = ev.target.value; save(); };
$('#reset').onclick = () => { Object.assign(edit.look[part], { x: 0, y: 0, s: 1, r: 0, l: 1 }); sliders(); save(); };
$('#random').onclick = () => { const f = edit.look.face; edit.look = dress(); edit.look.face = f; slot = 0; panel(); save(); };
$('#hang').onclick = () => { const d = edit; open(null); stage(d, !d.on); };
$('#remove').onclick = ev => { if (ev.target.textContent === '刪除') return ev.target.textContent = '真的刪除？'; dolls.splice(dolls.indexOf(edit), 1); open(null); };
addEventListener('keydown', ev => { if (ev.key === 'Escape' && edit) open(null); });

function setMode(m) { mode = m; document.querySelectorAll('[data-act]').forEach(b => b.setAttribute('aria-pressed', b.dataset.act === m)); }
document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => setMode(b.dataset.act));

// ── 下載（去背 PNG；全部下載時包成一個 zip）──
async function png(d) {
  const c = { ...d, x: 0, y: 0, a: 0, h: 0, up: 1, limbs: d.limbs.map(l => ({ ...l, mid: {}, end: {} })) }; still(c, 1);
  const k = 1.5, hw = 420 + armL(d), up = 900, t = Object.assign(document.createElement('canvas'), { width: hw * 2 * k, height: (up + sole(d) + 200) * k }), x = t.getContext('2d', { willReadFrequently: true });
  x.scale(k, k); x.translate(hw, up); drawDoll(x, c, false);
  const { width: w, height: h } = t, px = new Uint32Array(x.getImageData(0, 0, w, h).data.buffer); let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let i = 0; i < px.length; i++) if (px[i] >>> 24) { const a = i % w, b = i / w | 0; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }
  const o = Object.assign(document.createElement('canvas'), { width: x1 - x0 + 21, height: y1 - y0 + 21 }); o.getContext('2d').drawImage(t, 10 - x0, 10 - y0);
  return new Promise(r => o.toBlob(r, 'image/png'));
}
function give(blob, name) { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9e3); }
const clean = s => s.replace(/[\\/:*?"<>|]/g, '_');
function zip(files) {
  const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
  const body = [], dir = []; let at = 0, dirLen = 0;
  const rec = (sig, f) => { const v = new DataView(new ArrayBuffer(f.reduce((s, [n]) => s + n, 4))); v.setUint32(0, sig, true); let p = 4; for (const [n, x] of f) { n === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += n; } return v.buffer; };
  for (const { name, data } of files) {
    const n = new TextEncoder().encode(name); let c = -1; for (const b of data) c = T[(c ^ b) & 255] ^ c >>> 8; c = ~c >>> 0;
    const info = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, c], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    const h = rec(0x04034b50, info), e = rec(0x02014b50, [[2, 20], ...info, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
    body.push(h, n, data); dir.push(e, n); at += h.byteLength + n.length + data.length; dirLen += e.byteLength + n.length;
  }
  return new Blob([...body, ...dir, rec(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, dirLen], [4, at], [2, 0]])], { type: 'application/zip' });
}
$('#dl').onclick = async () => give(await png(edit), clean(edit.name) + '.png');
$('#dlall').onclick = async () => {
  if (!dolls.length) return say('還沒有人可以下載，先放張照片');
  say('正在打包…'); const files = [], used = {};
  for (const d of dolls) { const n = clean(d.name), k = used[n] = (used[n] || 0) + 1; files.push({ name: n + (k > 1 ? `-${k}` : '') + '.png', data: new Uint8Array(await (await png(d)).arrayBuffer()) }); }
  give(zip(files), '小矮人.zip'); say(`打包好了，一共 ${files.length} 個人`);
};

// ── 放照片 ──
async function upload(files) {
  let ok = 0; const bad = []; open(null);
  for (const f of files) {
    say('正在把頭剪下來…');
    try {
      const c = await cutout(f); if (!c) { bad.push(`「${f.name}」找不到臉，換一張正面照試試`); continue; }
      const z = 220 / c.faceH, d = make({ name: '新人' + (dolls.length + 1), head: { src: c.src, w: z, h: z, x: (.5 - c.cx) * z, y: (.5 - c.chin) * z + 8 } });
      dolls.push(d); layout(); d.z = S; d.x = d.home / S; d.y = -300; d.air = true; still(d, 1); ok++;
    } catch (err) { console.warn(err); bad.push(err.name === 'InvalidStateError' ? `「${f.name}」打不開，請改用 JPG 或 PNG` : '去背工具載入失敗，請確認網路後再放一次'); }
  }
  if (ok) save(); say(bad[0] || '報到完成。點一下可以換裝');
}
$('#file').onchange = ev => { const f = [...ev.target.files]; ev.target.value = ''; upload(f); };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/')); if (f.length) upload(f); });
addEventListener('paste', e => { const f = [...e.clipboardData.files].filter(f => f.type.startsWith('image/')); if (f.length) upload(f); });
addEventListener('resize', layout);

// ── 開場 ──
let saved; try { saved = JSON.parse(localStorage.paperdolls); } catch {}
if (!saved) {
  const styles = [{ hat: 'elf', top: 'elf', arm: 'plain', hand: 'mitten', leg: 'stripe', shoe: 'elf' }, { hat: 'knit', top: 'suit', arm: 'plain', hand: 'palm', leg: 'plain', shoe: 'flip' }, { hat: 'party', top: 'knit', arm: 'stripe', hand: 'mitten', leg: 'stripe', shoe: 'sneaker' }, { hat: 'deer', top: 'coat', arm: 'plain', hand: 'mitten', leg: 'stripe', shoe: 'elf' }];
  const crew = window.CREW || ['代班的', '路過的', '充人數的'].map(name => ({ name, head: {} }));
  saved = crew.map((c, i) => ({ ...c, on: i < Math.ceil(crew.length * .6), look: dress(SETS[i % SETS.length], p => styles[i % 4][p]) }));
  try {                                              // 上一版放過的照片也帶過來
    for (const e of JSON.parse(localStorage.elves).filter(e => e.src.startsWith('data:'))) {
      const k = 220 / (e.body === 'body-1' ? 232 : 208), ax = e.body === 'body-1' ? 0 : e.flip ? 7 : -7;
      saved.push({ name: '舊人' + (saved.length + 1), on: false, look: dress(), head: { src: e.src, w: e.hw * k * e.scale, h: e.hh * k * e.scale, x: (e.hx + e.ox - ax) * k, y: (e.hy + e.oy) * k } });
    }
  } catch {}
}
layout(); dolls = saved.map(make); layout(); dolls.forEach(place);
setMode('dance'); say(HINT); requestAnimationFrame(frame);
