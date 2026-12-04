// 下載動畫：用同一套動作逐格算出來，不是錄螢幕。每個動作都剛好 PI 秒循環一次，首尾接得起來。
const LIB = 'https://cdn.jsdelivr.net/npm/', LOOP = Math.PI;
const breathe = () => new Promise(r => setTimeout(r));

function simulate(list, act, count, sub) {           // 回傳每一格所有人的姿勢
  const n = list.length, rows = n < 8 ? 1 : n < 17 ? 2 : Math.ceil(n / 9), per = Math.ceil(n / rows);
  const cast = list.map((d, i) => {
    const r = Math.floor(i / per), c = { ...d, limbs: d.limbs.map(l => ({ ...l, mid: {}, end: {} })), row: r, a: 0, va: 0, h: 0, vh: 0, vx: 0, vy: 0, up: 1, air: false };
    c.home = (i % per - (min(per, n - r * per) - 1) / 2) * 385; c.floor = r * 480; c.x = c.home; c.y = c.floor - sole(c); still(c, 1); return c;
  });
  const dt = LOOP / (count * sub), frames = [], lead = [], K = 10;
  for (let f = -count * 4; f < count; f++) {          // 先跑四圈讓動作穩定
    if (f >= -K) (f < 0 ? lead : frames).push(cast.map(c => ({ ...c, limbs: c.limbs.map(l => ({ ...l, mid: { ...l.mid }, end: { ...l.end } })) })));
    for (let s = 0; s < sub; s++) for (const c of cast) step(c, dt, (f * sub + s) * dt + LOOP * 4, { mode: act || c.act || mode, floor: c.floor, home: c.home, left: -1e6, right: 1e6 });
  }
  for (let i = 0; i < K; i++) frames[count - K + i].forEach((c, j) => {      // 最後幾格慢慢接回開頭前的動作
    const o = lead[i][j], w = (i + 1) / K, mix = (a, b, keys) => { for (const k of keys) a[k] += (b[k] - a[k]) * w; };
    mix(c, o, ['x', 'y', 'a', 'h', 'up']); c.limbs.forEach((l, n) => { mix(l.mid, o.limbs[n].mid, ['x', 'y']); mix(l.end, o.limbs[n].end, ['x', 'y']); });
  });
  return frames;
}
function bounds(frames) {                            // 整段動畫會用到的範圍
  const k = .2, pad = 1500, span = max(...frames[0].map(c => abs(c.home))) + pad, low = max(...frames[0].map(c => c.floor)) + 400;
  const t = Object.assign(document.createElement('canvas'), { width: span * 2 * k, height: (pad * 1.4 + low) * k }), x = t.getContext('2d', { willReadFrequently: true });
  x.scale(k, k); x.translate(span, pad * 1.4);
  for (const f of frames) for (const c of f) drawDoll(x, c, true);
  const { width: w, height: h } = t, px = new Uint32Array(x.getImageData(0, 0, w, h).data.buffer); let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let i = 0; i < px.length; i++) if (px[i] >>> 24) { const a = i % w, b = i / w | 0; x0 = min(x0, a); x1 = max(x1, a); y0 = min(y0, b); y1 = max(y1, b); }
  return { x: x0 / k - span - 20, y: y0 / k - pad * 1.4 - 20, w: (x1 - x0 + 1) / k + 40, h: (y1 - y0 + 1) / k + 40 };
}
function screen(b, maxW, maxH, back) {
  const k = min(maxW / b.w, maxH / b.h), even = v => Math.round(v * k / 2) * 2;
  const cv = Object.assign(document.createElement('canvas'), { width: even(b.w), height: even(b.h) }), c = cv.getContext('2d', { willReadFrequently: !back });
  return { cv, c, draw(frame) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    if (back) { c.fillStyle = back; c.fillRect(0, 0, cv.width, cv.height); }
    c.scale(k, k); c.translate(-b.x, -b.y);
    for (const d of frame) {
      if (back) { const lift = max(0, d.floor - d.y - sole(d)); c.fillStyle = `rgba(70,62,40,${.13 / (1 + lift / 150)})`; c.beginPath(); c.ellipse(d.x, d.floor - 3, 140, 14, 0, 0, 7); c.fill(); }
      drawDoll(c, d, !!back);
    }
  } };
}

async function makeGif(list, act, tell) {
  const { GIFEncoder, quantize } = await import(LIB + 'gifenc@1.0.3/dist/gifenc.esm.js');
  const frames = simulate(list, act, 63, 6), s = screen(bounds(frames), list.length > 1 ? 1000 : 600, 640), { width: w, height: h } = s.cv;
  const read = f => { s.draw(f); return s.c.getImageData(0, 0, w, h).data; };
  const some = [];                                   // 整段共用一組顏色，臉才不會閃
  for (let i = 0; i < 63; i += 9) { const p = new Uint32Array(read(frames[i]).buffer); for (let j = i % 5; j < p.length; j += 5) if (p[j] >>> 24 > 127) some.push(p[j]); }
  const flat = [...new Set(['#ffffff', '#fffdf6', '#2b2a24', '#f0a53a', SKIN, ...list.flatMap(d => PARTS.flatMap(k => d.look[k].c))])].slice(0, 90).map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const palette = [...flat, ...quantize(new Uint8Array(Uint32Array.from(some).buffer), 255 - flat.length)], clear = palette.length; palette.push([0, 0, 0]);
  const seen = new Int16Array(1 << 24).fill(-1), nearest = (r, g, b) => {    // 同一個顏色每格都對到同一色
    const key = r << 16 | g << 8 | b; if (seen[key] >= 0) return seen[key]; let best = 1e9, at = 0;
    for (let i = 0; i < clear; i++) { const q = palette[i], e = (q[0] - r) ** 2 * 2 + (q[1] - g) ** 2 * 4 + (q[2] - b) ** 2 * 3; if (e < best) { best = e; at = i; } }
    return seen[key] = at;
  };
  const gif = GIFEncoder();
  for (let i = 0; i < frames.length; i++) {
    const data = read(frames[i]), index = new Uint8Array(w * h);
    for (let j = 0, k = 0; j < index.length; j++, k += 4) index[j] = data[k + 3] < 128 ? clear : nearest(data[k], data[k + 1], data[k + 2]);
    gif.writeFrame(index, w, h, { palette: i ? undefined : palette, delay: 50, repeat: 0, transparent: true, transparentIndex: clear, dispose: 2 });
    tell((i + 1) / frames.length); await breathe();
  }
  gif.finish(); return new Blob([gif.bytes()], { type: 'image/gif' });
}

async function makeMp4(list, act, tell) {
  const FPS = 30, frames = simulate(list, act, 94, 4), s = screen(bounds(frames), 1920, 1080, getComputedStyle(document.body).backgroundColor), { width, height } = s.cv;
  let config;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    const c = { codec, width, height, bitrate: 8e6, framerate: FPS };
    if (window.VideoEncoder && (await VideoEncoder.isConfigSupported(c).catch(() => ({}))).supported) { config = c; break; }
  }
  if (!config) throw Object.assign(new Error('no h264'), { hint: '這個瀏覽器不能做 MP4。換 Chrome 開，或改選 GIF' });
  const { Muxer, ArrayBufferTarget } = await import(LIB + 'mp4-muxer@5.1.3/build/mp4-muxer.mjs');
  const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width, height, frameRate: FPS }, fastStart: 'in-memory' }); let bad;
  const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => bad = e }); enc.configure(config);
  const total = frames.length * 2;                   // 播放器多半不會循環，所以放兩圈
  for (let i = 0; i < total && !bad; i++) {
    s.draw(frames[i % frames.length]);
    const v = new VideoFrame(s.cv, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(v, { keyFrame: i % 47 === 0 }); v.close();
    tell((i + 1) / total); do await breathe(); while (enc.encodeQueueSize > 6 && !bad);
  }
  if (!bad) await enc.flush(); if (bad) throw bad;
  enc.close(); mux.finalize(); return new Blob([mux.target.buffer], { type: 'video/mp4' });
}

// ── 下載視窗 ──
const save3 = { who: null, kind: 'gif', act: '' }, box3 = $('#save');
const ACTS = { '': '照現在的', dance: '跳舞', wave: '揮手', jump: '跳高', flail: '亂甩', rest: '發呆' }, KINDS = { gif: 'GIF', mp4: 'MP4', png: '圖片' };
function askSave(who) { save3.who = who; saveForm(); box3.showModal(); }
function saveForm() {
  const { who, kind, act } = save3, on = dolls.filter(d => d.on), chips = (o, now, set) => Object.entries(o).map(([k, t]) => button(t, k === now, () => { set(k); saveForm(); }));
  $('#who').replaceChildren(button('全體', !who, () => { save3.who = null; saveForm(); }), ...dolls.map(d => button(d.name, d === who, () => { save3.who = d; saveForm(); })));
  $('#kind').replaceChildren(...chips(KINDS, kind, k => save3.kind = k));
  $('#move').replaceChildren(...chips(ACTS, act, k => save3.act = k)); $('#moves').hidden = kind === 'png';
  const people = who ? '' : kind === 'png' ? `${dolls.length} 個人各一張，包成一個 zip。` : on.length ? `場上的 ${on.length} 個人一起入鏡。` : '場上沒人，所以掛著的都叫來入鏡。';
  $('#note').textContent = people + { gif: '背景透明，會一直循環。', mp4: '米色背景，長度 6 秒。', png: '背景透明。' }[kind];
}
$('#dlall').onclick = () => dolls.length ? askSave(null) : say('還沒有人可以下載，先放張照片');
$('#dl').onclick = () => askSave(edit);
$('#nosave').onclick = () => box3.close();
box3.oncancel = ev => { if ($('#go').disabled) ev.preventDefault(); };
$('#go').onclick = async () => {
  const { who, kind, act } = save3, on = dolls.filter(d => d.on), list = who ? [who] : on.length ? on : dolls, name = who ? clean(who.name) : '小矮人全體';
  const lock = v => box3.querySelectorAll('button').forEach(b => b.disabled = v), tell = p => $('#go').textContent = `製作中 ${Math.round(p * 100)}%`;
  lock(true); tell(0); await breathe();
  try {
    for (let i = 0; i < 50 && list.some(d => d.head.src && !d.cut); i++) await new Promise(r => setTimeout(r, 100));
    if (kind === 'png') who ? give(await png(who), name + '.png') : give(await pngZip(), '小矮人.zip');
    else give(await (kind === 'gif' ? makeGif : makeMp4)(list, act, tell), `${name}.${kind}`);
    box3.close(); say('下載好了');
  } catch (err) { console.warn(err); $('#note').textContent = err.hint || '沒做成。確認網路後再按一次'; }
  lock(false); $('#go').textContent = '下載';
};
