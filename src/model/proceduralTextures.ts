import * as THREE from 'three';

export interface F22TextureSet {
  airframeMap: THREE.CanvasTexture;
  airframeRoughness: THREE.CanvasTexture;
  airframeMetalness: THREE.CanvasTexture;
  airframeNormal: THREE.CanvasTexture;
  wingMap: THREE.CanvasTexture;
  wingRoughness: THREE.CanvasTexture;
  wingNormal: THREE.CanvasTexture;
  radomeMap: THREE.CanvasTexture;
  nozzleOuterMap: THREE.CanvasTexture;
  nozzleOuterRoughness: THREE.CanvasTexture;
  nozzleOuterNormal: THREE.CanvasTexture;
  nozzleInnerMap: THREE.CanvasTexture;
  mfdMap: THREE.CanvasTexture;
  hudMap: THREE.CanvasTexture;
  bayWallMap: THREE.CanvasTexture;
  tireMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic pseudo-random hash for crisp, repeatable procedural noise. */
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

/** Converts a grayscale height canvas to a tangent-space normal map via Sobel filter. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d')!;
  const dstImg = oCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sampleH = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const i = (y * w + x) * 4;
      dst[i] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  oCtx.putImageData(dstImg, 0, 0);
  return outCanvas;
}

/** Draws crisp sawtooth stealth RAM edge tape along a path. */
function drawSawtoothBand(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  teeth: number,
  amplitude: number,
  color: string,
  lineWidth = 10,
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const nx = -dy / Math.max(1e-5, len);
  const ny = dx / Math.max(1e-5, len);

  for (let i = 1; i <= teeth * 2; i++) {
    const t = i / (teeth * 2);
    const side = i % 2 === 1 ? 1 : -1;
    ctx.lineTo(x0 + dx * t + nx * amplitude * side, y0 + dy * t + ny * amplitude * side);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.restore();
}

/** Draws diamond/hexagon RAM maintenance access door outline & fastener ticks. */
function drawDiamondHatch(
  aCtx: CanvasRenderingContext2D,
  hCtx: CanvasRenderingContext2D,
  rCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tapeColor: string,
  fillTint: string,
) {
  const drawPoly = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx, cy - ry * 0.25);
    ctx.lineTo(cx + rx, cy + ry * 0.25);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx, cy + ry * 0.25);
    ctx.lineTo(cx - rx, cy - ry * 0.25);
    ctx.closePath();
  };

  drawPoly(aCtx);
  aCtx.fillStyle = fillTint;
  aCtx.fill();
  aCtx.strokeStyle = tapeColor;
  aCtx.lineWidth = 4;
  aCtx.stroke();

  drawPoly(aCtx);
  aCtx.strokeStyle = 'rgba(30, 34, 40, 0.75)';
  aCtx.lineWidth = 1.4;
  aCtx.stroke();

  drawPoly(hCtx);
  hCtx.strokeStyle = '#383838';
  hCtx.lineWidth = 2.6;
  hCtx.stroke();

  drawPoly(rCtx);
  rCtx.strokeStyle = 'rgb(142,142,142)';
  rCtx.lineWidth = 5;
  rCtx.stroke();
}

/** Generates 1024px high-detail two-tone matte stealth RAM fuselage textures. */
function createAirframeTextureSet(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  metalness: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 1024;
  const albedoC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const metalC = document.createElement('canvas');
  const heightC = document.createElement('canvas');
  albedoC.width = roughC.width = metalC.width = heightC.width = size;
  albedoC.height = roughC.height = metalC.height = heightC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const mCtx = metalC.getContext('2d')!;
  const hCtx = heightC.getContext('2d')!;

  // Base lighter tactical ghost grey (matching reference matte F-22 / stealth paint)
  aCtx.fillStyle = '#8b929a';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(198,198,198)'; // ~0.78 matte roughness
  rCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = 'rgb(48,48,48)'; // ~0.19 subtle metallic sheen in stealth radar-absorbent paint
  mCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = 'rgb(140,140,140)';
  hCtx.fillRect(0, 0, size, size);

  // Two-tone stealth disruptive camouflage polygons (darker slate grey)
  const drawCamoPoly = (pts: Array<[number, number]>, color: string, rough: string, metal: string) => {
    const path = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    path(aCtx);
    aCtx.fillStyle = color;
    aCtx.fill();

    path(rCtx);
    rCtx.fillStyle = rough;
    rCtx.fill();

    path(mCtx);
    mCtx.fillStyle = metal;
    mCtx.fill();
  };

  // Authentic angular Raptor camo regions (mapped u=span [0..1], v=length [0=nose, 1=tail])
  drawCamoPoly(
    [
      [0, 120],
      [390, 260],
      [440, 470],
      [180, 610],
      [0, 560],
    ],
    '#5c636b',
    'rgb(208,208,208)',
    'rgb(60,60,60)',
  );
  drawCamoPoly(
    [
      [500, 310],
      [840, 240],
      [1024, 420],
      [960, 740],
      [620, 650],
    ],
    '#606770',
    'rgb(212,212,212)',
    'rgb(56,56,56)',
  );
  drawCamoPoly(
    [
      [40, 680],
      [490, 740],
      [540, 1024],
      [0, 1024],
    ],
    '#585f67',
    'rgb(205,205,205)',
    'rgb(62,62,62)',
  );
  drawCamoPoly(
    [
      [660, 820],
      [1024, 770],
      [1024, 1024],
      [600, 1024],
    ],
    '#6b727a',
    'rgb(190,190,190)',
    'rgb(52,52,52)',
  );
  // Subtle geometric panel patch variations (classic two-tone F-22 sheen shifts)
  const patches: Array<[number, number, number, number, string]> = [
    [90, 200, 160, 120, 'rgba(110,116,124,0.34)'],
    [320, 420, 210, 140, 'rgba(84,90,98,0.28)'],
    [600, 130, 220, 160, 'rgba(128,134,142,0.26)'],
    [220, 780, 240, 140, 'rgba(146,152,160,0.22)'],
    [540, 560, 180, 180, 'rgba(72,78,86,0.24)'],
  ];
  for (const [x, y, w, h, col] of patches) {
    aCtx.fillStyle = col;
    aCtx.fillRect(x, y, w, h);
  }

  // Authentic lighter RAM sawtooth edge tapes (inspired directly by reference screenshot!)
  const tapeLight = 'rgba(164, 170, 178, 0.55)';
  const tapeDark = 'rgba(74, 80, 88, 0.72)';

  // Longitudinal stealth RAM tape bands
  for (const vx of [150, 320, 512, 704, 880]) {
    aCtx.strokeStyle = tapeLight;
    aCtx.lineWidth = 10;
    aCtx.beginPath();
    aCtx.moveTo(vx, 0);
    aCtx.lineTo(vx, size);
    aCtx.stroke();

    aCtx.strokeStyle = 'rgba(34, 38, 44, 0.65)';
    aCtx.lineWidth = 1.6;
    aCtx.beginPath();
    aCtx.moveTo(vx, 0);
    aCtx.lineTo(vx, size);
    aCtx.stroke();

    hCtx.strokeStyle = 'rgb(70,70,70)';
    hCtx.lineWidth = 2.4;
    hCtx.beginPath();
    hCtx.moveTo(vx, 0);
    hCtx.lineTo(vx, size);
    hCtx.stroke();

    rCtx.strokeStyle = 'rgb(162,162,162)';
    rCtx.lineWidth = 8;
    rCtx.beginPath();
    rCtx.moveTo(vx, 0);
    rCtx.lineTo(vx, size);
    rCtx.stroke();
  }

  // Cross-chord stealth panel seams
  for (const hy of [110, 230, 355, 480, 610, 745, 880]) {
    aCtx.strokeStyle = tapeLight;
    aCtx.lineWidth = 8;
    aCtx.beginPath();
    aCtx.moveTo(0, hy);
    aCtx.lineTo(size, hy);
    aCtx.stroke();

    aCtx.strokeStyle = 'rgba(30, 34, 40, 0.68)';
    aCtx.lineWidth = 1.6;
    aCtx.beginPath();
    aCtx.moveTo(0, hy);
    aCtx.lineTo(size, hy);
    aCtx.stroke();

    hCtx.strokeStyle = 'rgb(64,64,64)';
    hCtx.lineWidth = 2.6;
    hCtx.beginPath();
    hCtx.moveTo(0, hy);
    hCtx.lineTo(size, hy);
    hCtx.stroke();
  }

  // Signature sawtooth zig-zag RAM seams along radome / wing-body blend / bay margins
  drawSawtoothBand(aCtx, 0, 145, size, 145, 16, 12, tapeDark, 7);
  drawSawtoothBand(aCtx, 0, 480, size, 480, 14, 10, tapeDark, 6);
  drawSawtoothBand(aCtx, 0, 745, size, 745, 12, 11, tapeLight, 6);
  drawSawtoothBand(hCtx, 0, 145, size, 145, 16, 12, 'rgb(95,95,95)', 2.5);
  drawSawtoothBand(hCtx, 0, 480, size, 480, 14, 10, 'rgb(95,95,95)', 2.2);

  // Diagonal chevron maintenance seams
  aCtx.strokeStyle = 'rgba(42,46,52,0.58)';
  aCtx.lineWidth = 1.5;
  for (const [x0, y0, x1, y1] of [
    [150, 230, 320, 355],
    [704, 230, 512, 355],
    [320, 610, 512, 745],
    [704, 610, 880, 745],
    [150, 480, 320, 610],
    [512, 355, 704, 480],
  ]) {
    aCtx.beginPath();
    aCtx.moveTo(x0, y0);
    aCtx.lineTo(x1, y1);
    aCtx.stroke();
    hCtx.strokeStyle = 'rgb(75,75,75)';
    hCtx.lineWidth = 2.0;
    hCtx.beginPath();
    hCtx.moveTo(x0, y0);
    hCtx.lineTo(x1, y1);
    hCtx.stroke();
  }

  // Signature diamond/hex stealth inspection hatches (matching reference photo!)
  drawDiamondHatch(aCtx, hCtx, rCtx, 235, 292, 42, 36, tapeLight, 'rgba(98,105,114,0.45)');
  drawDiamondHatch(aCtx, hCtx, rCtx, 608, 416, 48, 38, tapeLight, 'rgba(130,136,144,0.35)');
  drawDiamondHatch(aCtx, hCtx, rCtx, 416, 676, 54, 40, tapeLight, 'rgba(92,98,106,0.40)');
  drawDiamondHatch(aCtx, hCtx, rCtx, 790, 548, 44, 34, tapeLight, 'rgba(116,122,130,0.38)');
  drawDiamondHatch(aCtx, hCtx, rCtx, 235, 815, 36, 30, tapeLight, 'rgba(104,110,118,0.42)');
  drawDiamondHatch(aCtx, hCtx, rCtx, 610, 815, 42, 34, tapeLight, 'rgba(84,90,98,0.42)');

  // Subtle aerospace fastener rows along seams
  aCtx.fillStyle = 'rgba(28,32,38,0.42)';
  hCtx.fillStyle = 'rgb(102,102,102)';
  for (const hy of [118, 238, 363, 488, 618, 753]) {
    for (let x = 12; x < size; x += 18) {
      aCtx.fillRect(x, hy, 2, 2);
      hCtx.fillRect(x, hy, 2, 2);
    }
  }

  // Subtle low-vis tactical markings / warning triangles (inspired by reference image)
  const drawStencilTriangle = (x: number, y: number, sc: number) => {
    aCtx.save();
    aCtx.translate(x, y);
    aCtx.scale(sc, sc);
    aCtx.strokeStyle = 'rgba(210,214,220,0.65)';
    aCtx.lineWidth = 2;
    aCtx.beginPath();
    aCtx.moveTo(0, -14);
    aCtx.lineTo(13, 10);
    aCtx.lineTo(-13, 10);
    aCtx.closePath();
    aCtx.stroke();
    aCtx.fillStyle = 'rgba(210,214,220,0.55)';
    aCtx.fillRect(-1.5, -5, 3, 8);
    aCtx.fillRect(-1.5, 5, 3, 2.5);
    aCtx.restore();
  };
  drawStencilTriangle(196, 178, 1.0);
  drawStencilTriangle(820, 690, 0.85);
  aCtx.fillStyle = 'rgba(215,220,226,0.45)';
  aCtx.font = 'bold 11px monospace';
  aCtx.fillText('NO STEP', 355, 502);
  aCtx.fillText('NO STEP', 735, 376);
  aCtx.fillText('RESCUE', 214, 200);

  // Subtle multi-octave noise wear & airflow streaks (desgaste leve)
  const aImg = aCtx.getImageData(0, 0, size, size);
  const rImg = rCtx.getImageData(0, 0, size, size);
  const mImg = mCtx.getImageData(0, 0, size, size);
  const hImg = hCtx.getImageData(0, 0, size, size);
  const ad = aImg.data;
  const rd = rImg.data;
  const md = mImg.data;
  const hd = hImg.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nBroad = fbm(x * 0.011, y * 0.011, 3) - 0.5;
      const nStreak = valueNoise(x * 0.09, y * 0.012) - 0.5;
      const nFine = hash2(x, y) - 0.5;
      const wear = nBroad * 24 + nStreak * 11 + nFine * 8;

      ad[idx] = Math.max(0, Math.min(255, ad[idx] + wear));
      ad[idx + 1] = Math.max(0, Math.min(255, ad[idx + 1] + wear));
      ad[idx + 2] = Math.max(0, Math.min(255, ad[idx + 2] + wear + 1));

      // Roughness subtle grime variation
      const rw = -nBroad * 34 + nStreak * 18 + nFine * 10;
      const rv = Math.max(125, Math.min(238, rd[idx] + rw));
      rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;

      // Metalness subtle scuffing
      const mw = nBroad * 16 + nFine * 6;
      const mv = Math.max(24, Math.min(92, md[idx] + mw));
      md[idx] = md[idx + 1] = md[idx + 2] = mv;

      // Very gentle oil-canning waviness on skin heightmap
      const hv = Math.max(0, Math.min(255, hd[idx] + nBroad * 10 + nFine * 3));
      hd[idx] = hd[idx + 1] = hd[idx + 2] = hv;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);

  const normalC = heightToNormalCanvas(heightC, 2.3);

  const configure = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    map: configure(albedoC, true),
    roughness: configure(roughC, false),
    metalness: configure(metalC, false),
    normal: configure(normalC, false),
  };
}

/** Dedicated wing / tail panel texture with crisp leading-edge RAM tape & control-surface seams. */
function createWingTextureSet(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 1024;
  const aC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const hC = document.createElement('canvas');
  aC.width = rC.width = hC.width = size;
  aC.height = rC.height = hC.height = size;

  const aCtx = aC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;
  const hCtx = hC.getContext('2d')!;

  // Base lighter matte grey
  aCtx.fillStyle = '#8b929a';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(200,200,200)';
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = 'rgb(140,140,140)';
  hCtx.fillRect(0, 0, size, size);

  // Darker stealth wing inner trapezoid matching F-22 upper surface camouflage
  aCtx.fillStyle = '#5e656d';
  aCtx.beginPath();
  aCtx.moveTo(0, 120);
  aCtx.lineTo(740, 180);
  aCtx.lineTo(660, 790);
  aCtx.lineTo(0, 860);
  aCtx.closePath();
  aCtx.fill();

  rCtx.fillStyle = 'rgb(212,212,212)';
  rCtx.beginPath();
  rCtx.moveTo(0, 120);
  rCtx.lineTo(740, 180);
  rCtx.lineTo(660, 790);
  rCtx.lineTo(0, 860);
  rCtx.closePath();
  rCtx.fill();

  // Leading-edge & trailing-edge lighter RAM bands
  aCtx.fillStyle = '#a2a9b1';
  aCtx.fillRect(0, 0, size, 95);
  aCtx.fillRect(0, 865, size, 160);
  aCtx.fillRect(910, 0, 114, size);

  // Crisp flap / flaperon / aileron hinge seams (v = chordwise [0=LE, 1=TE])
  for (const v of [125, 765, 835]) {
    aCtx.strokeStyle = 'rgba(26, 30, 36, 0.85)';
    aCtx.lineWidth = 4;
    aCtx.beginPath();
    aCtx.moveTo(0, v);
    aCtx.lineTo(size, v);
    aCtx.stroke();

    hCtx.strokeStyle = 'rgb(42,42,42)';
    hCtx.lineWidth = 5;
    hCtx.beginPath();
    hCtx.moveTo(0, v);
    hCtx.lineTo(size, v);
    hCtx.stroke();
  }

  // Spanwise spar seams
  for (const u of [180, 385, 595, 780]) {
    aCtx.strokeStyle = 'rgba(166,172,180,0.45)';
    aCtx.lineWidth = 7;
    aCtx.beginPath();
    aCtx.moveTo(u, 125);
    aCtx.lineTo(u, 835);
    aCtx.stroke();

    aCtx.strokeStyle = 'rgba(34,38,44,0.65)';
    aCtx.lineWidth = 1.6;
    aCtx.beginPath();
    aCtx.moveTo(u, 125);
    aCtx.lineTo(u, 835);
    aCtx.stroke();

    hCtx.strokeStyle = 'rgb(65,65,65)';
    hCtx.lineWidth = 2.4;
    hCtx.beginPath();
    hCtx.moveTo(u, 125);
    hCtx.lineTo(u, 835);
    hCtx.stroke();
  }

  // Sawtooth access panel tape on wing mid-chord
  drawDiamondHatch(aCtx, hCtx, rCtx, 282, 430, 56, 46, 'rgba(165,171,179,0.6)', 'rgba(84,90,98,0.35)');
  drawDiamondHatch(aCtx, hCtx, rCtx, 490, 560, 46, 38, 'rgba(165,171,179,0.6)', 'rgba(128,134,142,0.32)');
  drawDiamondHatch(aCtx, hCtx, rCtx, 688, 360, 38, 32, 'rgba(165,171,179,0.6)', 'rgba(92,98,106,0.32)');

  // Subtle noise weathering
  const ai = aCtx.getImageData(0, 0, size, size);
  const ri = rCtx.getImageData(0, 0, size, size);
  const ad = ai.data;
  const rd = ri.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = (fbm(x * 0.015, y * 0.015, 3) - 0.5) * 20 + (hash2(x + 7, y) - 0.5) * 7;
      ad[idx] = Math.max(0, Math.min(255, ad[idx] + n));
      ad[idx + 1] = Math.max(0, Math.min(255, ad[idx + 1] + n));
      ad[idx + 2] = Math.max(0, Math.min(255, ad[idx + 2] + n));
      const rv = Math.max(130, Math.min(238, rd[idx] - n * 1.1));
      rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
    }
  }
  aCtx.putImageData(ai, 0, 0);
  rCtx.putImageData(ri, 0, 0);

  const normalC = heightToNormalCanvas(hC, 2.2);

  const configure = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = maxAniso;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    map: configure(aC, true),
    roughness: configure(rC, false),
    normal: configure(normalC, false),
  };
}

/** Burned titanium / inconel heat-tinted nozzle material maps. */
function createNozzleTextureSet(maxAniso: number): {
  outerMap: THREE.CanvasTexture;
  outerRoughness: THREE.CanvasTexture;
  outerNormal: THREE.CanvasTexture;
  innerMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const aC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const hC = document.createElement('canvas');
  const inC = document.createElement('canvas');
  aC.width = rC.width = hC.width = inC.width = w;
  aC.height = rC.height = hC.height = inC.height = h;

  const aCtx = aC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;
  const hCtx = hC.getContext('2d')!;
  const inCtx = inC.getContext('2d')!;

  // Heat-tempering gradient along exhaust axis (y: 0=cool forward root, h=hot charred lip)
  const grad = aCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#6a6f75'); // raw titanium
  grad.addColorStop(0.28, '#7a6850'); // straw bronze
  grad.addColorStop(0.52, '#5e4b5b'); // heat-blued plum/violet
  grad.addColorStop(0.76, '#39414d'); // oxidized gunmetal blue
  grad.addColorStop(1.0, '#222124'); // charred inconel soot
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, w, h);

  const rGrad = rCtx.createLinearGradient(0, 0, 0, h);
  rGrad.addColorStop(0, 'rgb(88,88,88)'); // ~0.34 brushed metal
  rGrad.addColorStop(0.55, 'rgb(112,112,112)');
  rGrad.addColorStop(1, 'rgb(185,185,185)'); // ~0.72 soot near lip
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = 'rgb(140,140,140)';
  hCtx.fillRect(0, 0, w, h);

  // Overlapping heat-shield tile ribs & anisotropic directional streaks
  for (let x = 0; x < w; x += 64) {
    aCtx.fillStyle = 'rgba(20,18,16,0.36)';
    aCtx.fillRect(x, 0, 3, h);
    hCtx.fillStyle = 'rgb(70,70,70)';
    hCtx.fillRect(x, 0, 4, h);
    aCtx.fillStyle = 'rgba(210,195,165,0.12)';
    aCtx.fillRect(x + 3, 0, 2, h);
  }
  for (let y = 0; y < h; y += 85) {
    aCtx.fillStyle = 'rgba(18,16,18,0.42)';
    aCtx.fillRect(0, y, w, 4);
    hCtx.fillStyle = 'rgb(60,60,60)';
    hCtx.fillRect(0, y, w, 5);
  }

  // Brushed metal streak noise
  for (let i = 0; i < 600; i++) {
    const x = hash2(i, 1.3) * w;
    const len = 40 + hash2(i, 5.7) * 200;
    const y = hash2(i, 9.1) * h;
    aCtx.strokeStyle = i % 2 === 0 ? 'rgba(255,220,175,0.06)' : 'rgba(10,12,18,0.1)';
    aCtx.lineWidth = 1;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x, y + len);
    aCtx.stroke();
  }

  // Inner ceramic-coated dark charcoal louver liner
  const iGrad = inCtx.createLinearGradient(0, 0, 0, h);
  iGrad.addColorStop(0.0, '#1c1816');
  iGrad.addColorStop(0.55, '#2b2522');
  iGrad.addColorStop(0.88, '#3d332d');
  iGrad.addColorStop(1.0, '#191716');
  inCtx.fillStyle = iGrad;
  inCtx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 24) {
    inCtx.fillStyle = 'rgba(12,10,9,0.55)';
    inCtx.fillRect(x, 0, 5, h);
    inCtx.fillStyle = 'rgba(145,112,82,0.18)';
    inCtx.fillRect(x + 6, 0, 3, h);
  }
  for (let y = 0; y < h; y += 42) {
    inCtx.fillStyle = 'rgba(20,18,16,0.4)';
    inCtx.fillRect(0, y, w, 3);
  }

  const normalC = heightToNormalCanvas(hC, 2.8);

  const cfg = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = maxAniso;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    outerMap: cfg(aC, true),
    outerRoughness: cfg(rC, false),
    outerNormal: cfg(normalC, false),
    innerMap: cfg(inC, true),
  };
}

/** Dielectric smooth fiberglass nose radome with lightning-diverter strips. */
function createRadomeTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9aa1a9';
  ctx.fillRect(0, 0, s, s);

  const img = ctx.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const px = (i / 4) % s;
    const py = Math.floor(i / 4 / s);
    const n = (fbm(px * 0.02, py * 0.02, 3) - 0.5) * 14 + (hash2(px, py) - 0.5) * 5;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Subtle lightning diverter strips radiating from nose tip
  ctx.strokeStyle = 'rgba(205, 210, 216, 0.55)';
  ctx.lineWidth = 2;
  for (const x of [96, 256, 416]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, s);
    ctx.stroke();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

/** 4-screen glass cockpit MFD tactical display canvas. */
function createMFDTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#071110';
  ctx.fillRect(0, 0, w, h);

  // Draw 3 glass cockpit MFDs side by side
  const drawFrame = (x: number, y: number, bw: number, bh: number) => {
    ctx.strokeStyle = '#2d4540';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = '#091815';
    ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
  };

  // Left: Radar scope
  drawFrame(12, 24, 152, 200);
  ctx.strokeStyle = '#38d39f';
  ctx.lineWidth = 1.6;
  for (let r = 24; r <= 66; r += 21) {
    ctx.beginPath();
    ctx.arc(88, 178, r, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(88, 178);
  ctx.lineTo(40, 112);
  ctx.moveTo(88, 178);
  ctx.lineTo(136, 112);
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(78, 118, 6, 6);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(108, 102, 6, 6);

  // Center: Primary flight display / artificial horizon
  drawFrame(178, 16, 156, 216);
  ctx.fillStyle = '#183b56';
  ctx.fillRect(184, 24, 144, 100);
  ctx.fillStyle = '#473422';
  ctx.fillRect(184, 124, 144, 100);
  ctx.strokeStyle = '#e5f9ef';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(184, 124);
  ctx.lineTo(328, 124);
  ctx.stroke();
  for (const dy of [-30, -15, 15, 30]) {
    ctx.beginPath();
    ctx.moveTo(234, 124 + dy);
    ctx.lineTo(278, 124 + dy);
    ctx.stroke();
  }

  // Right: Twin-engine EGT & weapons bay status
  drawFrame(348, 24, 152, 200);
  ctx.fillStyle = '#38d39f';
  ctx.fillRect(374, 80, 22, 110);
  ctx.fillRect(410, 80, 22, 110);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(450, 115, 32, 75);
  ctx.fillStyle = '#8ef0ce';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('ENG 1  2', 368, 60);
  ctx.fillText('BAY OK', 376, 212);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

/** Transparent glowing green HUD combiner pitch ladder. */
function createHUDTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(74, 255, 148, 0.92)';
  ctx.lineWidth = 3;
  // Horizon line
  ctx.beginPath();
  ctx.moveTo(28, 134);
  ctx.lineTo(106, 134);
  ctx.moveTo(150, 134);
  ctx.lineTo(228, 134);
  ctx.stroke();
  // Velocity vector circle
  ctx.beginPath();
  ctx.arc(128, 134, 10, 0, Math.PI * 2);
  ctx.stroke();
  // Pitch bars
  for (const y of [68, 98, 168, 198]) {
    ctx.beginPath();
    ctx.moveTo(70, y);
    ctx.lineTo(105, y);
    ctx.moveTo(151, y);
    ctx.lineTo(186, y);
    ctx.stroke();
  }
  // Heading tape
  ctx.beginPath();
  ctx.moveTo(48, 34);
  ctx.lineTo(208, 34);
  ctx.stroke();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

/** Internal weapons bay structural white-grey bulkhead texture with wiring conduits. */
function createBayWallTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c4cbd2';
  ctx.fillRect(0, 0, s, s);

  // Structural ribs
  for (let y = 0; y < s; y += 64) {
    ctx.fillStyle = '#9aa3ac';
    ctx.fillRect(0, y, s, 8);
    ctx.fillStyle = '#6c747e';
    ctx.fillRect(0, y + 8, s, 4);
  }
  for (let x = 0; x < s; x += 96) {
    ctx.fillStyle = 'rgba(72,78,86,0.35)';
    ctx.fillRect(x, 0, 5, s);
  }
  // Hydraulic & avionics conduit stripes (red/blue/steel like the reference photo!)
  ctx.fillStyle = '#993333';
  ctx.fillRect(36, 0, 6, s);
  ctx.fillStyle = '#2e5d8c';
  ctx.fillRect(52, 0, 6, s);
  ctx.fillStyle = '#484f58';
  ctx.fillRect(420, 0, 8, s);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

/** Radial aircraft tire tread canvas. */
function createTireTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#24262a';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#121316';
  for (let y = 24; y < s - 24; y += 36) {
    ctx.fillRect(0, y, s, 10);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

/** Soft elliptical aircraft silhouette contact shadow map. */
function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const drawBlob = (x: number, y: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    g.addColorStop(0, `rgba(12, 18, 28, ${alpha})`);
    g.addColorStop(0.55, `rgba(12, 18, 28, ${alpha * 0.42})`);
    g.addColorStop(1, 'rgba(12, 18, 28, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Fuselage core shadow + wing shadow silhouette
  drawBlob(256, 256, 95, 215, 0.55);
  drawBlob(256, 286, 225, 86, 0.36);
  drawBlob(256, 396, 150, 56, 0.25);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function createF22Textures(maxAniso: number): F22TextureSet {
  const airframe = createAirframeTextureSet(maxAniso);
  const wing = createWingTextureSet(maxAniso);
  const nozzle = createNozzleTextureSet(maxAniso);
  const radomeMap = createRadomeTexture(maxAniso);
  const mfdMap = createMFDTexture(maxAniso);
  const hudMap = createHUDTexture(maxAniso);
  const bayWallMap = createBayWallTexture(maxAniso);
  const tireMap = createTireTexture(maxAniso);
  const contactShadowMap = createContactShadowTexture();

  const all: THREE.Texture[] = [
    airframe.map,
    airframe.roughness,
    airframe.metalness,
    airframe.normal,
    wing.map,
    wing.roughness,
    wing.normal,
    radomeMap,
    nozzle.outerMap,
    nozzle.outerRoughness,
    nozzle.outerNormal,
    nozzle.innerMap,
    mfdMap,
    hudMap,
    bayWallMap,
    tireMap,
    contactShadowMap,
  ];

  return {
    airframeMap: airframe.map,
    airframeRoughness: airframe.roughness,
    airframeMetalness: airframe.metalness,
    airframeNormal: airframe.normal,
    wingMap: wing.map,
    wingRoughness: wing.roughness,
    wingNormal: wing.normal,
    radomeMap,
    nozzleOuterMap: nozzle.outerMap,
    nozzleOuterRoughness: nozzle.outerRoughness,
    nozzleOuterNormal: nozzle.outerNormal,
    nozzleInnerMap: nozzle.innerMap,
    mfdMap,
    hudMap,
    bayWallMap,
    tireMap,
    contactShadowMap,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
