// 紙娃娃的骨架、物理、繪製。座標以身體中心為原點，1 單位大約是原尺寸 1 像素。
const { PI, sin, cos, hypot, atan2, min, max, abs, sign } = Math;
const CHIN = -92, NECK = -95, SHOULDER = [84, -66], HIP = [50, 74], ARM = 98, LEG = 110, TOP = 530, HANG = 492, EDGE = 7;
const armL = d => ARM * d.look.arm.l, legL = d => LEG * d.look.leg.l;
const sole = d => HIP[1] + legL(d) + 82 * d.look.shoe.s + d.look.shoe.y;   // 身體中心到鞋底
const spin = (x, y, a) => ({ x: x * cos(a) - y * sin(a), y: x * sin(a) + y * cos(a) });
const len = (d, l) => l.kind === 'arm' ? armL(d) : legL(d);
function root(d, l) {
  const j = l.kind === 'arm' ? SHOULDER : HIP, p = spin(l.side * j[0], j[1], d.a);
  return { x: d.x + p.x, y: d.y + p.y };
}

function rig(d) {
  Object.assign(d, { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, h: 0, vh: 0, up: 1, air: false, seed: Math.random() * 99 });
  d.limbs = [['arm', -1], ['arm', 1], ['leg', -1], ['leg', 1]].map(([kind, side]) => ({ kind, side, mid: {}, end: {} }));
  still(d, 1);
  if (d.head.src) { d.img = new Image(); d.img.onload = () => silhouette(d); d.img.src = d.head.src; }
  return d;
}
// 站好不動的姿勢（編輯與下載用）
function still(d, q) {
  for (const l of d.limbs) {
    const r = root(d, l), L = len(d, l), arm = l.kind === 'arm', ex = r.x + (arm ? l.side * L * .64 : 0), ey = r.y + (arm ? L * .74 : L * .99);
    const go = (n, x, y) => { n.x = q === 1 ? x : n.x + (x - n.x) * q; n.y = q === 1 ? y : n.y + (y - n.y) * q; n.px = n.x; n.py = n.y; };
    go(l.end, ex, ey); go(l.mid, (r.x + ex) / 2 + l.side * (arm ? L * .1 : 3), (r.y + ey) / 2 - (arm ? L * .04 : 0));
  }
}
// 換顯示比例時，畫面上的位置不變
function rescale(d, z) {
  const k = d.z / z; d.z = z;
  for (const p of ['x', 'y', 'vx', 'vy']) d[p] *= k;
  for (const l of d.limbs) for (const n of [l.mid, l.end]) for (const p of ['x', 'y', 'px', 'py']) n[p] *= k;
}

function pose(d, l, t, m) {
  const s = l.side, b = t * PI * 3.8 + (d.row || 0), k = d.seed, L = len(d, l);
  if (l.kind === 'arm') {
    if (m === 'dance') return { x: s * L * (.72 + .12 * cos(b)), y: -s * L * .73 * sin(b / 2) };
    if (m === 'wave') return s > 0 ? { x: L * (.66 + .32 * sin(t * 11 + k)), y: -L * .74 } : { x: -L * .6, y: L * .74 };
    if (m === 'jump') return { x: s * L * .64, y: L * (.5 - 1.25 * max(0, sin(t * 5 + k))) };
    if (m === 'flail') return { x: s * L * .46 + L * .76 * sin(t * 13 + k * s), y: L * .96 * sin(t * 10.3 + k * 2 + s) };
    return { x: s * L * .6, y: L * .76 + 3 * sin(t * 2 + k) };
  }
  if (m === 'dance') return { x: s * 6, y: -48 * max(0, s * sin(b / 2)) };
  if (m === 'flail') { const f = max(0, sin(t * 9 + k + s * 1.6)); return { x: s * (14 + 45 * f), y: -60 * f }; }
  return { x: 0, y: 0 };
}

// env：{ mode, floor, home, left, right, hook, grab, still }，長度都已換成這個娃娃的單位
function step(d, dt, t, env) {
  const m = env.mode, g = env.grab, b = t * PI * 3.8 + (d.row || 0), stand = env.floor - sole(d);
  if (env.still) {
    const q = min(1, dt * 12);
    d.x += (env.home - d.x) * q; d.y += (stand - d.y) * q; d.a += (0 - atan2(sin(d.a), cos(d.a))) * q; d.h *= 1 - q;
    d.vx = d.vy = d.va = d.vh = 0; d.air = false; d.up = 1; return still(d, 1);
  }
  if (env.hook) {                                   // 掛在衣架上：帽子頂端固定，身體像鐘擺
    const top = spin(0, -HANG, d.a), q = min(1, dt * 9), hx = d.x + top.x, hy = d.y + top.y, nx = hx + (env.hook.x - hx) * q, ny = hy + (env.hook.y - hy) * q;
    d.va += (-13 * sin(d.a) - .9 * d.va + max(-25, min(25, (nx - hx) * .25)) + .5 * sin(t * 1.3 + d.seed)) * dt; d.a += d.va * dt;
    const n = spin(0, -HANG, d.a); d.x = nx - n.x; d.y = ny - n.y; d.vx = d.vy = 0; d.h *= .97; d.air = true;
  } else {
    let fx = 0, fy = 2600, tq = 0;
    if (g) {
      d.air = true; let ax, ay, ex, ey;
      if (g.limb) {
        const r = root(d, g.limb), L = len(d, g.limb), w = hypot(g.x - r.x, g.y - r.y) || 1, over = max(0, w - L);
        ax = r.x - d.x; ay = r.y - d.y; ex = (g.x - r.x) / w * over; ey = (g.y - r.y) / w * over;
        if (!over) d.air = d.y < stand - 8;
      } else { const p = spin(g.lx, g.ly, d.a); ax = p.x; ay = p.y; ex = g.x - d.x - ax; ey = g.y - d.y - ay; }
      if (ex || ey) {
        const px = 420 * ex - 26 * (d.vx - d.va * ay), py = 420 * ey - 26 * (d.vy + d.va * ax);
        fx += px; fy += py; tq = (ax * py - ay * px) / max(26000, (ax * ax + ay * ay) * .5);
      }
    }
    if (d.air) d.va += (tq - d.va * 2.2 - (g ? 0 : 30 * sin(d.a))) * dt;
    else {
      const sway = m === 'dance' ? 16 * sin(b / 2) : m === 'flail' ? 14 * sin(t * 8 + d.seed) : 0;
      const bob = m === 'dance' ? 14 * (.5 + .5 * cos(b)) : m === 'flail' ? 12 * abs(sin(t * 9 + d.seed)) : 3 + 3 * sin(t * 2 + d.seed);
      const tilt = m === 'dance' ? .07 * sin(b / 2) : m === 'flail' ? .16 * sin(t * 7 + d.seed) : 0;
      fx = 130 * max(-400, min(400, env.home + sway - d.x)) - 18 * d.vx; fy = 420 * (stand + bob - d.y) - 26 * d.vy;
      d.va += (190 * (tilt - d.a) - 17 * d.va) * dt;
      if (m === 'jump' && sin(t * 5 + d.seed) > .9 && !g) { d.vy = -1050; d.air = true; }
    }
    d.vx += fx * dt; d.vy += fy * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
    if (d.air && d.y > stand && !(g && g.limb)) {
      d.y = stand; d.vx *= .8;
      if (g) d.vy = min(0, d.vy); else if (d.vy > 700) d.vy *= -.32; else { d.air = false; d.a = atan2(sin(d.a), cos(d.a)); }
    } else if (d.y > env.floor - 90) { d.y = env.floor - 90; d.vy = min(0, d.vy); }
    if (d.x < env.left + 110 || d.x > env.right - 110) { d.x = max(env.left + 110, min(env.right - 110, d.x)); d.vx *= -.5; }
    d.vh += (-170 * d.h - 11 * d.vh - max(-60, min(60, fx * .012)) - d.va * 3) * dt; d.h = max(-.38, min(.38, d.h + d.vh * dt));
  }
  d.up += ((d.air ? 0 : 1) - d.up) * min(1, dt * 12);

  for (const l of d.limbs) {
    const L = len(d, l), r = root(d, l), leg = l.kind === 'leg', pin = g && g.limb === l, p = pose(d, l, t, m), ankle = env.floor - (sole(d) - HIP[1] - legL(d));
    const T = d.air ? null : leg ? { x: d.x + l.side * HIP[0] + p.x, y: ankle + p.y } : { x: r.x + p.x, y: r.y + p.y };
    if (leg && T && !pin) {                        // 站著：腳踩在定點，膝蓋微微朝外
      const q = min(1, dt * 22), w = hypot(l.end.x - r.x, l.end.y - r.y), out = 3 + min(16, max(0, L - w) * .5);
      const go = (n, x, y) => { n.px = n.x; n.py = n.y; n.x += (x - n.x) * q; n.y += (y - n.y) * q; };
      go(l.end, T.x, T.y); go(l.mid, (r.x + l.end.x) / 2 + l.side * out, (r.y + l.end.y) / 2); continue;
    }
    for (const n of [l.mid, l.end]) {
      let ux = (n.x - n.px) * .985, uy = (n.y - n.py) * .985, gx = 0, gy = d.air ? 2000 : 500; n.px = n.x; n.py = n.y;
      if (T && n === l.end) { gx = 620 * (T.x - n.x); gy = 620 * (T.y - n.y); ux *= .86; uy *= .86; }
      if (n === l.mid) gx += l.side * (leg ? 700 : 300);
      n.x += ux + gx * dt * dt; n.y += uy + gy * dt * dt;
    }
    for (let i = 0; i < 6; i++) {
      if (pin) { const q = min(1, L / (hypot(g.x - r.x, g.y - r.y) || 1)); l.end.x = r.x + (g.x - r.x) * q; l.end.y = r.y + (g.y - r.y) * q; }
      if (leg && !pin && !env.hook) l.end.y = min(l.end.y, ankle);
      link(r, l.mid, L / 2, 0); link(l.mid, l.end, L / 2, pin ? 1 : .5);
    }
    link(r, l.mid, L / 2, 0);
  }
}
function link(a, b, L, share) {
  const dx = b.x - a.x, dy = b.y - a.y, w = hypot(dx, dy) || 1, k = (w - L) / w;
  if (share) { a.x += dx * k * share; a.y += dy * k * share; }
  b.x -= dx * k * (1 - share); b.y -= dy * k * (1 - share);
}

// ── 每個部位放在哪 ──
const deg = r => r * 180 / PI;
function frameOf(d, part, side = -1) {
  const body = new DOMMatrix().translate(d.x, d.y).rotate(deg(d.a));
  if (part === 'top') return body;
  if (part === 'hat' || part === 'face' || part === 'prop') return body.translate(0, NECK).rotate(deg(d.h)).translate(0, -NECK).translate(...WEAR[part].at).translate(...(part === 'prop' && d.head.nose || [0, 0]));
  const l = d.limbs.find(l => l.side === side && l.kind === (part === 'hand' || part === 'arm' ? 'arm' : 'leg'));
  let dir = atan2(l.end.y - l.mid.y, l.end.x - l.mid.x) - PI / 2; dir = atan2(sin(dir), cos(dir));
  if (l.kind === 'leg') dir *= 1 - d.up * .8;
  return new DOMMatrix().translate(l.end.x, l.end.y).rotate(deg(dir)).scale(-side, 1);
}
function placed(d, part, side) { const k = d.look[part]; return frameOf(d, part, side).translate(k.x, k.y).rotate(deg(k.r)).scale(k.s); }
function boxOf(d, part) {
  if (part !== 'face') return WEAR[part].styles[d.look[part].style].box || WEAR[part].box;
  const h = d.head; if (!h.src) return [-122, -135, 122, 118];
  const cx = h.x, cy = CHIN + h.y - WEAR.face.at[1]; return [max(-150, cx - h.w / 2), max(-160, cy - h.h / 2), min(150, cx + h.w / 2), min(130, cy + h.h / 2)];
}

// ── 畫 ──
function silhouette(d) {                            // 頭像的白色剪紙邊
  const k = 360 / d.head.w, pad = 16, c = (d.cut = {});
  for (const [name, col] of [['edge', '#fff'], ['shade', SHADE]]) {
    const s = Object.assign(document.createElement('canvas'), { width: 360 + pad * 2, height: d.head.h * k + pad * 2 }), x = s.getContext('2d');
    for (let i = 0; i < 20; i++) x.drawImage(d.img, pad + cos(i * PI / 10) * EDGE * k, pad + sin(i * PI / 10) * EDGE * k, 360, d.head.h * k);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, s.width, s.height);
    c[name] = s;
  }
  c.k = k; c.pad = pad;
}
const SHADE = '#d9d4c5';
function shape(c, pass, p, fill, line) {
  c.lineJoin = c.lineCap = 'round';
  if (pass) { c.fillStyle = c.strokeStyle = pass; c.lineWidth = (line || 0) + EDGE * 2; if (!line) c.fill(p); c.stroke(p); }
  else if (line) { c.strokeStyle = fill; c.lineWidth = line; c.stroke(p); } else { c.fillStyle = fill; c.fill(p); }
}
function tube(c, pass, a, m, b, w0, w1, colors) {
  const q = { x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2 }, N = pass ? 12 : colors.length * 4, L = [], R = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t, x = u * u * a.x + 2 * u * t * q.x + t * t * b.x, y = u * u * a.y + 2 * u * t * q.y + t * t * b.y;
    const dx = u * (q.x - a.x) + t * (b.x - q.x), dy = u * (q.y - a.y) + t * (b.y - q.y), w = hypot(dx, dy) || 1, h = (w0 + (w1 - w0) * t) / 2;
    L.push([x - dy / w * h, y + dx / w * h]); R.push([x + dy / w * h, y - dx / w * h]);
  }
  const part = (i0, i1) => { const p = new Path2D(); for (let i = i0; i <= i1; i++) p.lineTo(...L[i]); for (let i = i1; i >= i0; i--) p.lineTo(...R[i]); p.closePath(); return p; };
  if (pass) return shape(c, pass, part(0, N));
  c.fillStyle = colors[0]; c.beginPath(); c.arc(a.x, a.y, w0 / 2, 0, 7); c.fill();
  colors.forEach((col, k) => { const p = part(k * 4, k * 4 + 4); shape(c, 0, p, col); shape(c, 0, p, col, 1); });
}
function piece(c, pass, d, part, side) {
  const k = d.look[part], m = placed(d, part, side); c.save(); c.transform(m.a, m.b, m.c, m.d, m.e, m.f);
  if (part === 'face') face(c, pass, d);
  else for (const [f, p, line] of WEAR[part].styles[k.style].d) shape(c, pass, p, { a: k.c[0], b: k.c[1], c: k.c[2] }[f] || f, line);
  c.restore();
}
const BLANK = new Path2D('M-108,-40C-108,-120 -60,-150 0,-150C60,-150 108,-120 108,-40C112,50 60,122 0,122C-60,122 -112,50 -108,-40Z');
function face(c, pass, d) {
  const h = d.head, cy = CHIN + h.y - WEAR.face.at[1];
  if (h.src) {
    if (!d.cut) return;
    if (!pass) return c.drawImage(d.img, h.x - h.w / 2, cy - h.h / 2, h.w, h.h);
    const s = pass === SHADE ? d.cut.shade : d.cut.edge, { k, pad } = d.cut;
    return c.drawImage(s, h.x - h.w / 2 - pad / k, cy - h.h / 2 - pad / k, s.width / k, s.height / k);
  }
  shape(c, pass, BLANK, SKIN); if (pass) return;      // 還沒放照片：一張面無表情的臉
  c.fillStyle = '#2b2a24'; for (const x of [-42, 42]) { c.beginPath(); c.arc(x, -20, 9, 0, 7); c.fill(); }
  shape(c, 0, new Path2D('M-30,44H30'), '#2b2a24', 8);
}
function limb(c, pass, d, l) {
  const arm = l.kind === 'arm', k = d.look[l.kind], r = root(d, l), n = max(3, Math.round(5 * k.l)) | 1;
  const cols = k.style === 'stripe' ? Array.from({ length: n }, (_, i) => k.c[i % 2]) : [k.c[0], k.c[0], k.c[0]];
  tube(c, pass, r, l.mid, l.end, (arm ? 58 : 62) * k.s, (arm ? 56 : 52) * k.s, cols);
  piece(c, pass, d, arm ? 'hand' : 'shoe', l.side);
}
function drawDoll(c, d, shadow = true) {
  for (const pass of shadow ? [SHADE, '#fff', 0] : ['#fff', 0]) {
    c.save(); if (pass === SHADE) c.translate(5, 9);
    limb(c, pass, d, d.limbs[2]); limb(c, pass, d, d.limbs[3]);
    piece(c, pass, d, 'face'); limb(c, pass, d, d.limbs[0]); limb(c, pass, d, d.limbs[1]);
    piece(c, pass, d, 'top'); piece(c, pass, d, 'prop'); piece(c, pass, d, 'hat'); c.restore();
  }
}
