import * as THREE from 'three';

export interface AbramsTextureSet {
  armorMap: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  armorMetalness: THREE.CanvasTexture;
  armorNormal: THREE.CanvasTexture;
  antiSlipMap: THREE.CanvasTexture;
  trackMap: THREE.CanvasTexture;
  grilleMap: THREE.CanvasTexture;
  interiorMap: THREE.CanvasTexture;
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

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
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

function createDesertArmorMaps(maxAniso: number) {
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

  // Rich CARC Desert Tan / Sand Khaki base matching reference image
  aCtx.fillStyle = '#b49263';
  aCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = 'rgb(206,206,206)'; // matte armor paint (~0.81)
  rCtx.fillRect(0, 0, s, s);
  mCtx.fillStyle = 'rgb(42,42,42)'; // ~0.16 subtle bare steel/CARC sheen
  mCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = 'rgb(140,140,140)';
  hCtx.fillRect(0, 0, s, s);

  // Subtle darker sand/olive tonal patches & rain/oil grime streaks
  const patchList: Array<[number, number, number, number, string]> = [
    [40, 120, 260, 180, 'rgba(136,108,72,0.28)'],
    [420, 60, 310, 210, 'rgba(196,166,118,0.22)'],
    [680, 440, 290, 240, 'rgba(122,96,64,0.30)'],
    [160, 680, 380, 260, 'rgba(84,70,52,0.24)'],
    [540, 760, 340, 220, 'rgba(154,124,84,0.26)'],
  ];
  for (const [x, y, w, h, col] of patchList) {
    aCtx.fillStyle = col;
    aCtx.fillRect(x, y, w, h);
  }

  // Armor weld plate seams & panel borders
  for (const pos of [256, 512, 768]) {
    aCtx.strokeStyle = 'rgba(42,34,24,0.68)';
    aCtx.lineWidth = 3;
    aCtx.beginPath();
    aCtx.moveTo(pos, 0);
    aCtx.lineTo(pos, s);
    aCtx.moveTo(0, pos);
    aCtx.lineTo(s, pos);
    aCtx.stroke();

    hCtx.strokeStyle = 'rgb(52,52,52)';
    hCtx.lineWidth = 5;
    hCtx.beginPath();
    hCtx.moveTo(pos, 0);
    hCtx.lineTo(pos, s);
    hCtx.moveTo(0, pos);
    hCtx.lineTo(s, pos);
    hCtx.stroke();

    // Subtle bare metal edge chipping along plate joints
    mCtx.strokeStyle = 'rgb(138,138,138)';
    mCtx.lineWidth = 5;
    mCtx.beginPath();
    mCtx.moveTo(pos, 0);
    mCtx.lineTo(pos, s);
    mCtx.stroke();
  }

  // Heavy hex armor bolt rows along panel margins
  for (const edge of [18, 238, 274, 494, 530, 750, 786, 1006]) {
    for (let k = 24; k < s; k += 46) {
      aCtx.fillStyle = 'rgba(46,38,28,0.72)';
      aCtx.beginPath();
      aCtx.arc(k, edge, 4, 0, Math.PI * 2);
      aCtx.fill();
      hCtx.fillStyle = 'rgb(218,218,218)';
      hCtx.beginPath();
      hCtx.arc(k, edge, 4.5, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  // Vertical soot / oil / desert dust streaks + fine fBm wear noise
  const ai = aCtx.getImageData(0, 0, s, s);
  const ri = rCtx.getImageData(0, 0, s, s);
  const hi = hCtx.getImageData(0, 0, s, s);
  const ad = ai.data;
  const rd = ri.data;
  const hd = hi.data;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const nBroad = fbm(x * 0.009, y * 0.009, 4) - 0.5;
      const nStreak = valueNoise(x * 0.085, y * 0.011) - 0.5;
      const nFine = hash2(x, y) - 0.5;
      const grime = nBroad * 34 + nStreak * 18 + nFine * 10;

      // Subtle vertical dust gradient (slightly dustier near bottom edges)
      const dustBoost = (y / s) * 10;

      ad[i] = Math.max(0, Math.min(255, ad[i] + grime + dustBoost * 0.9));
      ad[i + 1] = Math.max(0, Math.min(255, ad[i + 1] + grime * 0.92 + dustBoost * 0.72));
      ad[i + 2] = Math.max(0, Math.min(255, ad[i + 2] + grime * 0.78 + dustBoost * 0.45));

      const rv = Math.max(138, Math.min(242, rd[i] - nBroad * 32 + nStreak * 18));
      rd[i] = rd[i + 1] = rd[i + 2] = rv;

      const hv = Math.max(0, Math.min(255, hd[i] + nBroad * 12 + nFine * 5));
      hd[i] = hd[i + 1] = hd[i + 2] = hv;
    }
  }
  aCtx.putImageData(ai, 0, 0);
  rCtx.putImageData(ri, 0, 0);
  hCtx.putImageData(hi, 0, 0);

  const normalC = heightToNormalCanvas(hC, 2.5);

  const cfg = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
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

function createAntiSlipTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4c463c';
  ctx.fillRect(0, 0, s, s);
  const img = ctx.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (hash2((i / 4) % s, Math.floor(i / 4 / s)) - 0.5) * 42;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function createTrackTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#332f2a';
  ctx.fillRect(0, 0, s, s);
  // Sand dust packed in track crevices
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(156,126,84,0.22)' : 'rgba(18,18,20,0.28)';
    ctx.fillRect(hash2(i, 1.7) * s, hash2(i, 4.3) * s, 10, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function createGrilleTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181512';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 20) {
    ctx.fillStyle = '#5a4d3c';
    ctx.fillRect(0, y, s, 7);
    ctx.fillStyle = '#2d2620';
    ctx.fillRect(0, y + 7, s, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function createInteriorPanelTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1c221d';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#38d39f';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 110, 92);
  ctx.beginPath();
  ctx.moveTo(73, 28);
  ctx.lineTo(73, 100);
  ctx.moveTo(28, 64);
  ctx.lineTo(118, 64);
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(150, 26, 86, 22);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(150, 62, 54, 18);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(150, 90, 72, 12);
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
  const g = ctx.createRadialGradient(256, 256, 65, 256, 256, 240);
  g.addColorStop(0, 'rgba(10, 10, 12, 0.72)');
  g.addColorStop(0.55, 'rgba(10, 10, 12, 0.35)');
  g.addColorStop(1, 'rgba(10, 10, 12, 0)');
  ctx.save();
  ctx.translate(256, 256);
  ctx.scale(0.62, 1.0);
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

export function createAbramsTextures(maxAniso: number): AbramsTextureSet {
  const armor = createDesertArmorMaps(maxAniso);
  const antiSlipMap = createAntiSlipTexture(maxAniso);
  const trackMap = createTrackTexture(maxAniso);
  const grilleMap = createGrilleTexture(maxAniso);
  const interiorMap = createInteriorPanelTexture(maxAniso);
  const contactShadowMap = createContactShadowTexture();

  const all: THREE.Texture[] = [
    armor.map,
    armor.roughness,
    armor.metalness,
    armor.normal,
    antiSlipMap,
    trackMap,
    grilleMap,
    interiorMap,
    contactShadowMap,
  ];

  return {
    armorMap: armor.map,
    armorRoughness: armor.roughness,
    armorMetalness: armor.metalness,
    armorNormal: armor.normal,
    antiSlipMap,
    trackMap,
    grilleMap,
    interiorMap,
    contactShadowMap,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
