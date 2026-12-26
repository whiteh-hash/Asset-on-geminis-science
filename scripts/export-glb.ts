import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildF22Airframe } from '../src/model/f22Airframe.ts';
import { buildF22AnimationClips } from '../src/model/f22Animations.ts';
import { buildF22Details } from '../src/model/f22Details.ts';
import { countObjectTriangles } from '../src/model/geometryUtils.ts';

// Minimal FileReader polyfill for Three.js GLTFExporter in Node.js
if (typeof globalThis.FileReader === 'undefined') {
  class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onloadend: (() => void) | null = null;
    onerror: ((err: unknown) => void) | null = null;
    readAsArrayBuffer(blob: Blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
    readAsDataURL(blob: Blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
  }
  (globalThis as Record<string, unknown>).FileReader = NodeFileReader;
}

/* ============================================================================
 * Pure-Node PNG Encoder (zero native dependencies)
 * ============================================================================ */
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width: number, height: number, rgba: Uint8Array): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

/* ============================================================================
 * Deterministic procedural noise & PBR map pixel generators
 * ============================================================================ */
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

function fbm(x: number, y: number, octaves = 3): number {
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

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function pointInPoly(px: number, py: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function generateStealthRAMMaps(size = 512): {
  albedoPng: Buffer;
  roughMetalPng: Buffer;
  normalPng: Buffer;
} {
  const albedo = new Uint8Array(size * size * 4);
  const orm = new Uint8Array(size * size * 4); // glTF metallicRoughness: G=roughness, B=metalness
  const height = new Float32Array(size * size);

  const camo1: Array<[number, number]> = [
    [0, 0.12],
    [0.38, 0.25],
    [0.43, 0.46],
    [0.18, 0.60],
    [0, 0.55],
  ];
  const camo2: Array<[number, number]> = [
    [0.49, 0.30],
    [0.82, 0.23],
    [1.0, 0.41],
    [0.94, 0.72],
    [0.60, 0.63],
  ];
  const camo3: Array<[number, number]> = [
    [0.04, 0.66],
    [0.48, 0.72],
    [0.53, 1.0],
    [0, 1.0],
  ];

  const seamXs = [0.15, 0.31, 0.5, 0.69, 0.86];
  const seamYs = [0.11, 0.23, 0.35, 0.47, 0.60, 0.73, 0.86];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;

      // Two-tone stealth matte ghost grey / dark slate grey
      const isDark = pointInPoly(u, v, camo1) || pointInPoly(u, v, camo2) || pointInPoly(u, v, camo3);
      let r = isDark ? 94 : 139;
      let g = isDark ? 101 : 146;
      let b = isDark ? 109 : 154;
      let rough = isDark ? 208 : 194; // ~0.76 - 0.82 matte
      let metal = isDark ? 56 : 46; // ~0.18 - 0.22
      let hVal = 0.55;

      // RAM tape bands + dark crisp panel grooves
      let nearTape = false;
      let nearGroove = false;
      for (const sx of seamXs) {
        const d = Math.abs(u - sx);
        if (d < 0.0022) nearGroove = true;
        else if (d < 0.0085) nearTape = true;
      }
      for (const sy of seamYs) {
        const d = Math.abs(v - sy);
        if (d < 0.0022) nearGroove = true;
        else if (d < 0.0078) nearTape = true;
      }
      // Sawtooth zig-zag RAM seams
      for (const sy of [0.145, 0.47, 0.73]) {
        const saw = Math.abs(((u * 14) % 1) - 0.5) * 2 - 0.5;
        const d = Math.abs(v - (sy + saw * 0.018));
        if (d < 0.0022) nearGroove = true;
        else if (d < 0.009) nearTape = true;
      }

      if (nearTape) {
        r = r * 0.45 + 164 * 0.55;
        g = g * 0.45 + 170 * 0.55;
        b = b * 0.45 + 178 * 0.55;
        rough = 162;
      }
      if (nearGroove) {
        r *= 0.42;
        g *= 0.42;
        b *= 0.42;
        hVal = 0.2;
      }

      // Mild multi-octave weathering wear noise & airflow streaks
      const nBroad = fbm(u * 11, v * 11, 3) - 0.5;
      const nStreak = valueNoise(u * 90, v * 12) - 0.5;
      const nFine = hash2(x, y) - 0.5;
      const wear = nBroad * 24 + nStreak * 10 + nFine * 8;

      albedo[i] = clamp255(r + wear);
      albedo[i + 1] = clamp255(g + wear);
      albedo[i + 2] = clamp255(b + wear + 1);
      albedo[i + 3] = 255;

      // glTF metallicRoughness packing: R=255(AO unused), G=roughness, B=metalness
      orm[i] = 255;
      orm[i + 1] = clamp255(rough - nBroad * 30 + nStreak * 14);
      orm[i + 2] = clamp255(metal + nBroad * 14);
      orm[i + 3] = 255;

      height[y * size + x] = hVal + nBroad * 0.04;
    }
  }

  // Sobel height -> tangent-space normal PNG
  const norm = new Uint8Array(size * size * 4);
  const sampleH = (xx: number, yy: number) =>
    height[Math.max(0, Math.min(size - 1, yy)) * size + Math.max(0, Math.min(size - 1, xx))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * 4.2;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * 4.2;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const i = (y * size + x) * 4;
      norm[i] = clamp255((dx * inv * 0.5 + 0.5) * 255);
      norm[i + 1] = clamp255((-dy * inv * 0.5 + 0.5) * 255);
      norm[i + 2] = clamp255((dz * inv * 0.5 + 0.5) * 255);
      norm[i + 3] = 255;
    }
  }

  return {
    albedoPng: encodePNG(size, size, albedo),
    roughMetalPng: encodePNG(size, size, orm),
    normalPng: encodePNG(size, size, norm),
  };
}

function generateBurnedNozzlePNG(w = 256, h = 256): { albedoPng: Buffer; roughMetalPng: Buffer } {
  const albedo = new Uint8Array(w * h * 4);
  const orm = new Uint8Array(w * h * 4);
  const stops = [
    { t: 0.0, c: [106, 111, 117] }, // raw titanium
    { t: 0.3, c: [122, 104, 80] }, // straw bronze
    { t: 0.54, c: [94, 75, 91] }, // heat-blued plum violet
    { t: 0.78, c: [57, 65, 77] }, // oxidized gunmetal
    { t: 1.0, c: [34, 33, 36] }, // charred soot lip
  ];

  const sampleStop = (t: number) => {
    for (let i = 0; i < stops.length - 1; i++) {
      if (t >= stops[i].t && t <= stops[i + 1].t) {
        const u = (t - stops[i].t) / (stops[i + 1].t - stops[i].t);
        return [
          stops[i].c[0] + (stops[i + 1].c[0] - stops[i].c[0]) * u,
          stops[i].c[1] + (stops[i + 1].c[1] - stops[i].c[1]) * u,
          stops[i].c[2] + (stops[i + 1].c[2] - stops[i].c[2]) * u,
        ];
      }
    }
    return stops[stops.length - 1].c;
  };

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const base = sampleStop(v);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const rib = x % 32 < 2 ? 0.65 : 1.0;
      const tile = y % 42 < 2 ? 0.7 : 1.0;
      const streak = (hash2(x * 0.8, 2.1) - 0.5) * 18;
      albedo[i] = clamp255((base[0] + streak) * rib * tile);
      albedo[i + 1] = clamp255((base[1] + streak) * rib * tile);
      albedo[i + 2] = clamp255((base[2] + streak) * rib * tile);
      albedo[i + 3] = 255;

      orm[i] = 255;
      orm[i + 1] = clamp255(86 + v * 92 + (hash2(x, y) - 0.5) * 16);
      orm[i + 2] = clamp255(230 - v * 48);
      orm[i + 3] = 255;
    }
  }

  return {
    albedoPng: encodePNG(w, h, albedo),
    roughMetalPng: encodePNG(w, h, orm),
  };
}

/* ============================================================================
 * Inject embedded PNG textures directly into a valid glTF 2.0 binary GLB
 * ============================================================================ */
function embedTexturesIntoGLB(glbBuffer: Buffer): Buffer {
  const magic = glbBuffer.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB header');

  const jsonLen = glbBuffer.readUInt32LE(12);
  const jsonStart = 20;
  const jsonStr = glbBuffer.subarray(jsonStart, jsonStart + jsonLen).toString('utf8');
  const gltf = JSON.parse(jsonStr);

  const binChunkOffset = jsonStart + jsonLen;
  const binLen = glbBuffer.readUInt32LE(binChunkOffset);
  const origBin = glbBuffer.subarray(binChunkOffset + 8, binChunkOffset + 8 + binLen);

  const ram = generateStealthRAMMaps(512);
  const nozzle = generateBurnedNozzlePNG(256, 256);

  const chunks: Buffer[] = [Buffer.from(origBin)];
  let cursor = origBin.length;

  const appendBin = (data: Buffer): { byteOffset: number; byteLength: number } => {
    const pad = (4 - (cursor % 4)) % 4;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad));
      cursor += pad;
    }
    const byteOffset = cursor;
    chunks.push(data);
    cursor += data.length;
    return { byteOffset, byteLength: data.length };
  };

  gltf.bufferViews = gltf.bufferViews || [];
  gltf.images = gltf.images || [];
  gltf.textures = gltf.textures || [];
  gltf.samplers = gltf.samplers || [
    { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
  ];

  const addTexture = (name: string, png: Buffer): number => {
    const { byteOffset, byteLength } = appendBin(png);
    const bvIdx = gltf.bufferViews.length;
    gltf.bufferViews.push({ buffer: 0, byteOffset, byteLength });
    const imgIdx = gltf.images.length;
    gltf.images.push({ name, mimeType: 'image/png', bufferView: bvIdx });
    const texIdx = gltf.textures.length;
    gltf.textures.push({ sampler: 0, source: imgIdx, name });
    return texIdx;
  };

  const ramAlbedoIdx = addTexture('Stealth_RAM_Albedo', ram.albedoPng);
  const ramOrmIdx = addTexture('Stealth_RAM_RoughMetal', ram.roughMetalPng);
  const ramNormalIdx = addTexture('Stealth_RAM_Normal', ram.normalPng);
  const nozAlbedoIdx = addTexture('Burned_Titanium_Nozzle_Albedo', nozzle.albedoPng);
  const nozOrmIdx = addTexture('Burned_Titanium_Nozzle_RoughMetal', nozzle.roughMetalPng);

  // Wire textures cleanly onto exported glTF PBR materials by name
  for (const mat of gltf.materials || []) {
    if (mat.name === 'Stealth_RAM_TwoTone_Fuselage' || mat.name === 'Stealth_RAM_TwoTone_Wing') {
      mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
      mat.pbrMetallicRoughness.baseColorTexture = { index: ramAlbedoIdx };
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: ramOrmIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
      mat.pbrMetallicRoughness.metallicFactor = 1.0;
      mat.pbrMetallicRoughness.roughnessFactor = 1.0;
      mat.normalTexture = { index: ramNormalIdx, scale: 0.55 };
    } else if (mat.name === 'Burned_Titanium_Nozzle_Outer' || mat.name === 'Burned_Inconel_Nozzle_Inner') {
      mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
      mat.pbrMetallicRoughness.baseColorTexture = { index: nozAlbedoIdx };
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: nozOrmIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
      mat.pbrMetallicRoughness.metallicFactor = 1.0;
      mat.pbrMetallicRoughness.roughnessFactor = 1.0;
    }
  }

  // Pad final BIN chunk to 4-byte boundary
  const finalBinPad = (4 - (cursor % 4)) % 4;
  if (finalBinPad > 0) {
    chunks.push(Buffer.alloc(finalBinPad));
    cursor += finalBinPad;
  }
  const mergedBin = Buffer.concat(chunks);
  gltf.buffers[0].byteLength = mergedBin.length;

  let newJson = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (newJson.length % 4)) % 4;
  if (jsonPad > 0) {
    newJson = Buffer.concat([newJson, Buffer.alloc(jsonPad, 0x20)]);
  }

  const totalLength = 12 + 8 + newJson.length + 8 + mergedBin.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(newJson.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(mergedBin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  return Buffer.concat([header, jsonHeader, newJson, binHeader, mergedBin]);
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public', 'models');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'f22-raptor-game-ready.glb');

  // Named PBR materials identical to viewer (embedded PNG maps attached post-export)
  const fuselageMat = new THREE.MeshStandardMaterial({
    name: 'Stealth_RAM_TwoTone_Fuselage',
    color: 0x8b929a,
    roughness: 0.78,
    metalness: 0.2,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    name: 'Stealth_RAM_TwoTone_Wing',
    color: 0x8b929a,
    roughness: 0.78,
    metalness: 0.22,
  });
  const radomeMat = new THREE.MeshStandardMaterial({
    name: 'Dielectric_Radome_Grey',
    color: 0x9aa1a9,
    roughness: 0.62,
    metalness: 0.08,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    name: 'Brushed_Titanium',
    color: 0x8e959c,
    roughness: 0.34,
    metalness: 0.86,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    name: 'Oxidized_Dark_Steel',
    color: 0x31363c,
    roughness: 0.48,
    metalness: 0.72,
  });
  const darkSeamMat = new THREE.MeshStandardMaterial({
    name: 'RAM_Edge_Seam',
    color: 0x3f454c,
    roughness: 0.76,
    metalness: 0.2,
  });
  const intakeInnerMat = new THREE.MeshStandardMaterial({
    name: 'Intake_Acoustic_Liner',
    color: 0x22262b,
    roughness: 0.86,
    metalness: 0.14,
  });
  const nozzleOuterMat = new THREE.MeshStandardMaterial({
    name: 'Burned_Titanium_Nozzle_Outer',
    color: 0x5f5560,
    roughness: 0.38,
    metalness: 0.88,
  });
  const nozzleInnerMat = new THREE.MeshStandardMaterial({
    name: 'Burned_Inconel_Nozzle_Inner',
    color: 0x2b2522,
    roughness: 0.68,
    metalness: 0.62,
  });
  const afterburnerGlowMat = new THREE.MeshBasicMaterial({
    name: 'Afterburner_Core_Glow',
    color: 0xffa638,
    transparent: true,
    opacity: 0.88,
  });
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    name: 'Golden_ITO_Canopy_Glass',
    color: 0xd99e30,
    emissive: 0x1a1000,
    emissiveIntensity: 0.25,
    metalness: 0.48,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.56,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
  });
  const cockpitDarkMat = new THREE.MeshStandardMaterial({
    name: 'Cockpit_Composite',
    color: 0x202429,
    roughness: 0.82,
    metalness: 0.15,
  });
  const seatCushionMat = new THREE.MeshStandardMaterial({
    name: 'Seat_Fabric_Cushion',
    color: 0x3b403c,
    roughness: 0.94,
    metalness: 0.04,
  });
  const yellowHazardMat = new THREE.MeshStandardMaterial({
    name: 'Ejection_Handle_Yellow',
    color: 0xeab308,
    roughness: 0.42,
    metalness: 0.12,
  });
  const mfdScreenMat = new THREE.MeshStandardMaterial({
    name: 'Cockpit_MFD_Display',
    color: 0x091815,
    emissive: 0x25b887,
    emissiveIntensity: 0.8,
    roughness: 0.18,
    metalness: 0.1,
  });
  const hudGlassMat = new THREE.MeshBasicMaterial({
    name: 'HUD_Combiner_Glass',
    color: 0x4aff94,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const bayWallMat = new THREE.MeshStandardMaterial({
    name: 'Weapons_Bay_Structural_Liner',
    color: 0xc4cbd2,
    roughness: 0.58,
    metalness: 0.28,
  });
  const missileBodyMat = new THREE.MeshStandardMaterial({
    name: 'Missile_Airframe_White',
    color: 0xd8dde2,
    roughness: 0.42,
    metalness: 0.14,
  });
  const missileBlueMat = new THREE.MeshStandardMaterial({
    name: 'Missile_Inert_Blue',
    color: 0x2563eb,
    roughness: 0.45,
    metalness: 0.12,
  });
  const missileYellowMat = new THREE.MeshStandardMaterial({
    name: 'Missile_Live_Yellow',
    color: 0xeab308,
    roughness: 0.45,
    metalness: 0.12,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    name: 'Landing_Gear_Rubber_Tire',
    color: 0x24262a,
    roughness: 0.92,
    metalness: 0.05,
  });
  const wheelRimMat = new THREE.MeshStandardMaterial({
    name: 'Landing_Gear_Alloy_Rim',
    color: 0xc2c8ce,
    roughness: 0.36,
    metalness: 0.72,
  });
  const navRedMat = new THREE.MeshStandardMaterial({
    name: 'Nav_Light_Port_Red',
    color: 0xff2a2a,
    emissive: 0xff1e1e,
    emissiveIntensity: 1.6,
    roughness: 0.18,
  });
  const navGreenMat = new THREE.MeshStandardMaterial({
    name: 'Nav_Light_Starboard_Green',
    color: 0x1ee06b,
    emissive: 0x14d862,
    emissiveIntensity: 1.6,
    roughness: 0.18,
  });
  const navWhiteMat = new THREE.MeshStandardMaterial({
    name: 'Nav_Light_Tail_White',
    color: 0xfff8e7,
    emissive: 0xffeed2,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const slimeLightMat = new THREE.MeshStandardMaterial({
    name: 'Formation_Slime_Light',
    color: 0x70cfa0,
    emissive: 0x52c48c,
    emissiveIntensity: 0.75,
    roughness: 0.42,
  });

  const root = new THREE.Group();
  root.name = 'F22_Raptor';

  const airframe = buildF22Airframe({
    fuselage: fuselageMat,
    wing: wingMat,
    radome: radomeMat,
    titanium: titaniumMat,
    darkSeam: darkSeamMat,
    navRed: navRedMat,
    navGreen: navGreenMat,
    navWhite: navWhiteMat,
    slimeLight: slimeLightMat,
  });

  const { detailsGroup, refs } = buildF22Details({
    fuselage: fuselageMat,
    wing: wingMat,
    titanium: titaniumMat,
    darkMetal: darkMetalMat,
    darkSeam: darkSeamMat,
    intakeInner: intakeInnerMat,
    nozzleOuter: nozzleOuterMat,
    nozzleInner: nozzleInnerMat,
    afterburnerGlow: afterburnerGlowMat,
    canopyGlass: canopyGlassMat,
    cockpitDark: cockpitDarkMat,
    seatCushion: seatCushionMat,
    yellowHazard: yellowHazardMat,
    mfdScreen: mfdScreenMat,
    hudGlass: hudGlassMat,
    bayWall: bayWallMat,
    missileBody: missileBodyMat,
    missileBlue: missileBlueMat,
    missileYellow: missileYellowMat,
    tire: tireMat,
    wheelRim: wheelRimMat,
  });

  // Export clean stealth flight posture with internal bays/gear kept in hierarchy for game rigs
  refs.interiorWeapons.visible = true;
  refs.landingGearGroup.visible = true;

  root.add(airframe, detailsGroup);

  const stats = countObjectTriangles(root);

  const clips = buildF22AnimationClips();
  const exporter = new GLTFExporter();
  const rawBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
      (res) => (res instanceof ArrayBuffer ? resolve(res) : reject(new Error('Expected binary GLB ArrayBuffer'))),
      (err) => reject(err),
      { binary: true, onlyVisible: false, animations: clips },
    );
  });

  const finalGLB = embedTexturesIntoGLB(Buffer.from(rawBuffer));
  fs.writeFileSync(outFile, finalGLB);

  const mb = (finalGLB.length / (1024 * 1024)).toFixed(2);
  console.log(
    `GLB exported: ${outFile}\n  Size: ${mb} MB (${finalGLB.length} bytes)\n  Triangles: ${stats.triangles}\n  Vertices: ${stats.vertices}\n  Meshes: ${stats.meshes}\n  Animations: ${clips.length} (${clips.map((c) => c.name).join(', ')})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
