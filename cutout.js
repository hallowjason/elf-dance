// 自動去背：照片只在這台裝置的瀏覽器裡處理，不會上傳。
(() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
  const HAIR = 1, FACE = 3, OTHER = 5, N = 256;
  let ready;
  const load = () => ready ||= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import(CDN + '/vision_bundle.mjs');
    return ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks(CDN + '/wasm'), {
      baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE',
      outputConfidenceMasks: true, outputCategoryMask: false });
  })().catch(e => { ready = null; throw e; });

  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  // 回傳每個類別 256x256 的機率圖
  async function segment(src) {
    const seg = await load(), res = seg.segment(src), out = {};
    for (const k of [HAIR, FACE, OTHER]) {
      const m = res.confidenceMasks[k], a = m.getAsFloat32Array(), o = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
        o[y * N + x] = a[Math.floor((y + .5) * m.height / N) * m.width + Math.floor((x + .5) * m.width / N)];
      out[k] = o;
    }
    res.close();
    return out;
  }
  // 最大的一塊相連區域
  function largest(test) {
    const seen = new Uint8Array(N * N); let best = null;
    for (let s = 0; s < N * N; s++) {
      if (seen[s] || !test(s)) continue;
      const q = [s]; seen[s] = 1; let x0 = N, x1 = 0, y0 = N, y1 = 0;
      for (let i = 0; i < q.length; i++) {
        const p = q[i], x = p % N, y = (p / N) | 0;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const [n, ok] of [[p - 1, x > 0], [p + 1, x < N - 1], [p - N, y > 0], [p + N, y < N - 1]])
          if (ok && !seen[n] && test(n)) { seen[n] = 1; q.push(n); }
      }
      if (!best || q.length > best.q.length) best = { q, x0, x1, y0, y1 };
    }
    return best && best.q.length > 60 ? best : null;
  }

  window.cutout = async file => {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const full = canvas(Math.round(bmp.width * k), Math.round(bmp.height * k)), fc = full.getContext('2d');
    fc.fillStyle = '#fff'; fc.fillRect(0, 0, full.width, full.height);
    fc.drawImage(bmp, 0, 0, full.width, full.height);
    const S = 640, head = canvas(S, S), hc = head.getContext('2d');
    hc.fillStyle = '#fff'; hc.fillRect(0, 0, S, S);

    const first = await segment(full), f = largest(i => first[FACE][i] > .5);
    if (!f) return null;
    const sx = full.width / N, sy = full.height / N;
    const size = Math.max((f.y1 - f.y0) * sy, (f.x1 - f.x0) * sx) * 2.2;
    const left = (f.x0 + f.x1) / 2 * sx - size / 2, top = (f.y0 + f.y1) / 2 * sy - size * .54;
    hc.drawImage(full, -left * S / size, -top * S / size, full.width * S / size, full.height * S / size);

    const m = await segment(head), g = largest(i => m[FACE][i] > .5);
    if (!g) return null;
    const faceH = g.y1 - g.y0, inFace = i => { const x = i % N, y = i / N | 0; return x > g.x0 - 8 && x < g.x1 + 8 && y > g.y0 && y < g.y1; };
    const a = i => m[HAIR][i] + m[FACE][i] + (inFace(i) ? m[OTHER][i] : 0);
    const blob = largest(i => a(i) > .3), mask = canvas(N, N), mc = mask.getContext('2d'), id = mc.createImageData(N, N);
    for (const i of blob.q) {
      const below = ((i / N | 0) - g.y1) / (faceH * .22);
      const t = Math.min(1, Math.max(0, (a(i) - .4) / .35)) * Math.min(1, Math.max(0, (1 - below) * 4));
      id.data[i * 4 + 3] = 255 * t * t * (3 - 2 * t);
    }
    mc.putImageData(id, 0, 0);
    hc.globalCompositeOperation = 'destination-in'; hc.imageSmoothingQuality = 'high'; hc.drawImage(mask, 0, 0, S, S);
    return { src: head.toDataURL('image/webp', .88), cx: (g.x0 + g.x1) / 2 / N, chin: g.y1 / N, faceH: faceH / N };
  };
})();
