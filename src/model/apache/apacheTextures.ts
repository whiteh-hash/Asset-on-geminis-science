import * as THREE from 'three';

export interface ApacheTextureSet {
  oliveMap: THREE.CanvasTexture;
  oliveRoughness: THREE.CanvasTexture;
  oliveMetalness: THREE.CanvasTexture;
  oliveNormal: THREE.CanvasTexture;
  grilleMap: THREE.CanvasTexture;
  rotorBladeMap: THREE.CanvasTexture;
  mfdMap: THREE.CanvasTexture;
  decalSideMap: THREE.CanvasTexture;
  decalTailMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dstImg = oCtx.createImageData(w, h);
  const dst = dstImg.data;
  const sampleH = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    return src[(cy * w + cx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const i = (y * w + x) * 4;
      dst[i] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  oCtx.putImageData(dstImg, 0, 0);
  return out;
}

function createOliveDrabMaps(maxAniso: number) {
  const s = 1024;
  const aC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const mC = document.createElement('canvas');
  const hC = document.createElement('canvas');
  aC.width = rC.width = mC.width = hC.width = s;
  aC.height = rC.height = mC.height = hC.height = s;

  const aCtx = aC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;
  const mCtx = mC.getContext('2d')!;
  const hCtx = hC.getContext('2d')!;

  // Authentic US Army CARC Helo Drab (dark matte olive green-charcoal matching reference photo)
  aCtx.fillStyle = '#474c3d';
  aCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = 'rgb(198,198,198)'; // ~0.78 matte olive tactical coating
  rCtx.fillRect(0, 0, s, s);
  mCtx.fillStyle = 'rgb(52,52,52)'; // ~0.20 slight anodized sheen
  mCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = 'rgb(138,138,138)';
  hCtx.fillRect(0, 0, s, s);

  // Subtle tonal modulation panels & hydraulic/exhaust oil patches
  const patches: Array<[number, number, number, number, string]> = [
    [30, 40, 290, 210, 'rgba(60,64,52,0.34)'],
    [380, 90, 320, 240, 'rgba(84,90,72,0.22)'],
    [660, 420, 280, 300, 'rgba(42,46,38,0.38)'],
    [120, 560, 410, 290, 'rgba(78,82,66,0.24)'],
    [520, 740, 360, 230, 'rgba(44,44,40,0.32)'],
  ];
  for (const [x, y, w, h, col] of patches) {
    aCtx.fillStyle = col;
    aCtx.fillRect(x, y, w, h);
  }

  // Crisp aircraft skin panel lines & inspection access hatches
  for (const p of [256, 512, 768]) {
    aCtx.strokeStyle = 'rgba(20,22,18,0.72)';
    aCtx.lineWidth = 3;
    aCtx.beginPath();
    aCtx.moveTo(p, 0);
    aCtx.lineTo(p, s);
    aCtx.moveTo(0, p);
    aCtx.lineTo(s, p);
    aCtx.stroke();

    hCtx.strokeStyle = 'rgb(48,48,48)';
    hCtx.lineWidth = 4;
    hCtx.beginPath();
    hCtx.moveTo(p, 0);
    hCtx.lineTo(p, s);
    hCtx.moveTo(0, p);
    hCtx.lineTo(s, p);
    hCtx.stroke();

    // Subtle bare titanium/aluminum wear along panel joints
    mCtx.strokeStyle = 'rgb(148,148,148)';
    mCtx.lineWidth = 4;
    mCtx.beginPath();
    mCtx.moveTo(p, 0);
    mCtx.lineTo(p, s);
    mCtx.stroke();
  }

  // Fine aircraft rivet rows along every panel margin
  for (const edge of [16, 240, 272, 496, 528, 752, 784, 1008]) {
    for (let k = 20; k < s; k += 28) {
      aCtx.fillStyle = 'rgba(22,24,18,0.68)';
      aCtx.beginPath();
      aCtx.arc(k, edge, 2.8, 0, Math.PI * 2);
      aCtx.fill();
      hCtx.fillStyle = 'rgb(220,220,220)';
      hCtx.beginPath();
      hCtx.arc(k, edge, 3.0, 0, Math.PI * 2);
      hCtx.fill();

      aCtx.fillStyle = 'rgba(22,24,18,0.68)';
      aCtx.beginPath();
      aCtx.arc(edge, k, 2.8, 0, Math.PI * 2);
      aCtx.fill();
      hCtx.fillStyle = 'rgb(220,220,220)';
      hCtx.beginPath();
      hCtx.arc(edge, k, 3.0, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  // Multi-octave weathering wear noise + vertical exhaust soot/dust streaks
  const ai = aCtx.getImageData(0, 0, s, s);
  const ri = rCtx.getImageData(0, 0, s, s);
  const hi = hCtx.getImageData(0, 0, s, s);
  const ad = ai.data;
  const rd = ri.data;
  const hd = hi.data;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const nBroad = fbm(x * 0.0085, y * 0.0085, 4) - 0.5;
      const nStreak = valueNoise(x * 0.085, y * 0.012) - 0.5;
      const nFine = hash2(x, y) - 0.5;
      const delta = nBroad * 28 + nStreak * 15 + nFine * 8;

      ad[i] = Math.max(0, Math.min(255, ad[i] + delta));
      ad[i + 1] = Math.max(0, Math.min(255, ad[i + 1] + delta * 1.02));
      ad[i + 2] = Math.max(0, Math.min(255, ad[i + 2] + delta * 0.88));

      const rv = Math.max(122, Math.min(238, rd[i] - nBroad * 42 + nStreak * 20));
      rd[i] = rd[i + 1] = rd[i + 2] = rv;

      const hv = Math.max(0, Math.min(255, hd[i] + nBroad * 14 + nFine * 6));
      hd[i] = hd[i + 1] = hd[i + 2] = hv;
    }
  }
  aCtx.putImageData(ai, 0, 0);
  rCtx.putImageData(ri, 0, 0);
  hCtx.putImageData(hi, 0, 0);

  const normalC = heightToNormalCanvas(hC, 2.5);

  const cfg = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    map: cfg(aC, true),
    roughness: cfg(rC, false),
    metalness: cfg(mC, false),
    normal: cfg(normalC, false),
  };
}

function createGrilleTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121410';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#383d30';
  ctx.lineWidth = 3;
  for (let i = 0; i < s; i += 14) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function createRotorBladeTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d302b';
  ctx.fillRect(0, 0, w, h);
  // Metallic titanium leading-edge erosion strip
  ctx.fillStyle = '#6f746f';
  ctx.fillRect(0, 0, w, 11);
  // Subtle tip caution stripe
  ctx.fillStyle = '#a3a89e';
  ctx.fillRect(w - 28, 12, 8, h - 12);
  ctx.fillRect(w - 14, 12, 6, h - 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function createMFDTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#071510';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 228, 228);
  // Artificial horizon & TSD radar rings
  ctx.beginPath();
  ctx.arc(128, 128, 76, 0, Math.PI * 2);
  ctx.arc(128, 128, 42, 0, Math.PI * 2);
  ctx.moveTo(42, 128);
  ctx.lineTo(214, 128);
  ctx.moveTo(128, 42);
  ctx.lineTo(128, 214);
  ctx.stroke();
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(28, 26, 48, 14);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(180, 26, 48, 14);
  ctx.fillRect(28, 216, 62, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function createStencilDecal(text: string, maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.font = 'bold 62px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = 'rgba(18, 20, 17, 0.88)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  const g = ctx.createRadialGradient(256, 256, 45, 256, 256, 240);
  g.addColorStop(0, 'rgba(8, 10, 12, 0.72)');
  g.addColorStop(0.55, 'rgba(8, 10, 12, 0.34)');
  g.addColorStop(1, 'rgba(8, 10, 12, 0)');
  ctx.save();
  ctx.translate(256, 256);
  ctx.scale(0.56, 1.0);
  ctx.translate(-256, -256);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(256, 256, 240, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function createApacheTextures(maxAniso: number): ApacheTextureSet {
  const olive = createOliveDrabMaps(maxAniso);
  const grilleMap = createGrilleTexture(maxAniso);
  const rotorBladeMap = createRotorBladeTexture(maxAniso);
  const mfdMap = createMFDTexture(maxAniso);
  const decalSideMap = createStencilDecal('AH-64E', maxAniso);
  const decalTailMap = createStencilDecal('UNITED STATES ARMY', maxAniso);
  const contactShadowMap = createContactShadowTexture();

  const all: THREE.Texture[] = [
    olive.map,
    olive.roughness,
    olive.metalness,
    olive.normal,
    grilleMap,
    rotorBladeMap,
    mfdMap,
    decalSideMap,
    decalTailMap,
    contactShadowMap,
  ];

  return {
    oliveMap: olive.map,
    oliveRoughness: olive.roughness,
    oliveMetalness: olive.metalness,
    oliveNormal: olive.normal,
    grilleMap,
    rotorBladeMap,
    mfdMap,
    decalSideMap,
    decalTailMap,
    contactShadowMap,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
