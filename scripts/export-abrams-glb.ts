import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildAbramsAnimationClips } from '../src/model/abrams/abramsAnimations.ts';
import { buildAbramsHull } from '../src/model/abrams/abramsHull.ts';
import { buildAbramsRunningGear } from '../src/model/abrams/abramsTracks.ts';
import { buildAbramsTurret } from '../src/model/abrams/abramsTurret.ts';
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
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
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

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function generateDesertArmorMaps(size = 512): {
  albedoPng: Buffer;
  roughMetalPng: Buffer;
  normalPng: Buffer;
} {
  const albedo = new Uint8Array(size * size * 4);
  const orm = new Uint8Array(size * size * 4); // glTF metallicRoughness: G=roughness, B=metalness
  const height = new Float32Array(size * size);

  const seamPositions = [0.25, 0.5, 0.75];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;

      // CARC Desert Tan base matching reference image
      let r = 180;
      let g = 146;
      let b = 99;
      let rough = 208;
      let metal = 42;
      let hVal = 0.55;

      // Subtle weathered tonal blotches
      const nBroad = fbm(u * 8.5, v * 8.5, 4) - 0.5;
      const nStreak = valueNoise(u * 62, v * 9.5) - 0.5;
      const nFine = hash2(x, y) - 0.5;

      // Armor plate weld seams & hex bolts
      let nearSeam = false;
      for (const sp of seamPositions) {
        if (Math.abs(u - sp) < 0.004 || Math.abs(v - sp) < 0.004) nearSeam = true;
      }
      if (nearSeam) {
        r *= 0.42;
        g *= 0.42;
        b *= 0.42;
        metal = 132;
        rough = 178;
        hVal = 0.2;
      }

      // Dust gradient + oil streaks + fine noise
      const dust = v * 12;
      const wear = nBroad * 34 + nStreak * 18 + nFine * 10;

      albedo[i] = clamp255(r + wear + dust * 0.9);
      albedo[i + 1] = clamp255(g + wear * 0.92 + dust * 0.72);
      albedo[i + 2] = clamp255(b + wear * 0.78 + dust * 0.45);
      albedo[i + 3] = 255;

      orm[i] = 255;
      orm[i + 1] = clamp255(rough - nBroad * 32 + nStreak * 18);
      orm[i + 2] = clamp255(metal + nBroad * 16);
      orm[i + 3] = 255;

      height[y * size + x] = hVal + nBroad * 0.06;
    }
  }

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

function generateTrackSteelPNG(size = 256): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dust = valueNoise(x * 0.09, y * 0.09);
      const fine = (hash2(x, y) - 0.5) * 18;
      if (dust > 0.64) {
        rgba[i] = clamp255(116 + fine);
        rgba[i + 1] = clamp255(94 + fine);
        rgba[i + 2] = clamp255(68 + fine);
      } else {
        rgba[i] = clamp255(52 + fine);
        rgba[i + 1] = clamp255(48 + fine);
        rgba[i + 2] = clamp255(44 + fine);
      }
      rgba[i + 3] = 255;
    }
  }
  return encodePNG(size, size, rgba);
}

function generateAntiSlipPNG(size = 256): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grit = (hash2(x, y) - 0.5) * 42;
      rgba[i] = clamp255(76 + grit);
      rgba[i + 1] = clamp255(70 + grit);
      rgba[i + 2] = clamp255(60 + grit);
      rgba[i + 3] = 255;
    }
  }
  return encodePNG(size, size, rgba);
}

function generateGrillePNG(size = 256): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const slat = y % 20;
    const isLight = slat < 7;
    const isMid = slat >= 7 && slat < 11;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      rgba[i] = isLight ? 90 : isMid ? 45 : 24;
      rgba[i + 1] = isLight ? 77 : isMid ? 38 : 21;
      rgba[i + 2] = isLight ? 60 : isMid ? 32 : 18;
      rgba[i + 3] = 255;
    }
  }
  return encodePNG(size, size, rgba);
}

function embedTexturesIntoGLB(glbBuffer: Buffer): Buffer {
  const magic = glbBuffer.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB header');

  const jsonLen = glbBuffer.readUInt32LE(12);
  const jsonStart = 20;
  const gltf = JSON.parse(glbBuffer.subarray(jsonStart, jsonStart + jsonLen).toString('utf8'));

  const binChunkOffset = jsonStart + jsonLen;
  const binLen = glbBuffer.readUInt32LE(binChunkOffset);
  const origBin = glbBuffer.subarray(binChunkOffset + 8, binChunkOffset + 8 + binLen);

  const armor = generateDesertArmorMaps(512);
  const trackPng = generateTrackSteelPNG(256);
  const antiSlipPng = generateAntiSlipPNG(256);
  const grillePng = generateGrillePNG(256);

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
  gltf.samplers = gltf.samplers || [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];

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

  const armorAlbedoIdx = addTexture('CARC_Desert_Tan_Albedo', armor.albedoPng);
  const armorOrmIdx = addTexture('CARC_Desert_Tan_RoughMetal', armor.roughMetalPng);
  const armorNormalIdx = addTexture('CARC_Desert_Tan_Normal', armor.normalPng);
  const trackIdx = addTexture('T158_Track_Steel_Albedo', trackPng);
  const antiSlipIdx = addTexture('Deck_AntiSlip_Albedo', antiSlipPng);
  const grilleIdx = addTexture('Exhaust_Louver_Grille_Albedo', grillePng);

  for (const mat of gltf.materials || []) {
    mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
    if (mat.name === 'CARC_Desert_Tan_Armor') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: armorAlbedoIdx };
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: armorOrmIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
      mat.pbrMetallicRoughness.metallicFactor = 1.0;
      mat.pbrMetallicRoughness.roughnessFactor = 1.0;
      mat.normalTexture = { index: armorNormalIdx, scale: 0.85 };
    } else if (mat.name === 'Chobham_Composite_Dark_Armor') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: armorAlbedoIdx };
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: armorOrmIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [0.45, 0.39, 0.30, 1];
      mat.normalTexture = { index: armorNormalIdx, scale: 0.75 };
    } else if (mat.name === 'T158_Track_Steel') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: trackIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
    } else if (mat.name === 'Deck_AntiSlip_Coating') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: antiSlipIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
    } else if (mat.name === 'Exhaust_Louver_Grille') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: grilleIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
    }
  }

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
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(newJson.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(mergedBin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);

  return Buffer.concat([header, jsonHeader, newJson, binHeader, mergedBin]);
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public', 'models');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'm1-abrams-game-ready.glb');

  const armorMat = new THREE.MeshStandardMaterial({
    name: 'CARC_Desert_Tan_Armor',
    color: 0xb49263,
    roughness: 0.82,
    metalness: 0.16,
  });
  const armorDarkMat = new THREE.MeshStandardMaterial({
    name: 'Chobham_Composite_Dark_Armor',
    color: 0x73634d,
    roughness: 0.86,
    metalness: 0.24,
  });
  const antiSlipMat = new THREE.MeshStandardMaterial({
    name: 'Deck_AntiSlip_Coating',
    color: 0x4c463c,
    roughness: 0.96,
    metalness: 0.08,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    name: 'Gunmetal_Forged_Steel',
    color: 0x2c2f33,
    roughness: 0.44,
    metalness: 0.82,
  });
  const trackMetalMat = new THREE.MeshStandardMaterial({
    name: 'T158_Track_Steel',
    color: 0x332f2a,
    roughness: 0.68,
    metalness: 0.62,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    name: 'Vulcanized_Rubber_Pad',
    color: 0x1e1f22,
    roughness: 0.94,
    metalness: 0.04,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    name: 'Exhaust_Louver_Grille',
    color: 0x3d3428,
    roughness: 0.74,
    metalness: 0.48,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    name: 'Cabin_Interior_Seafoam_Dark',
    color: 0x2d3832,
    roughness: 0.85,
    metalness: 0.14,
  });
  const interiorScreenMat = new THREE.MeshStandardMaterial({
    name: 'FCS_Display_Monitor',
    color: 0x1c221d,
    emissive: 0x38d39f,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.1,
  });
  const opticsMat = new THREE.MeshStandardMaterial({
    name: 'Ballistic_Periscope_Glass',
    color: 0x122628,
    roughness: 0.08,
    metalness: 0.65,
  });
  const opticsAmberMat = new THREE.MeshStandardMaterial({
    name: 'CITV_Thermal_Optic',
    color: 0x451a10,
    emissive: 0xaa3814,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.7,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    name: 'Halogen_Headlight_Lens',
    color: 0xfff3d6,
    emissive: 0xffdf99,
    emissiveIntensity: 1.5,
    roughness: 0.12,
  });
  const taillightRedMat = new THREE.MeshStandardMaterial({
    name: 'Rear_Taillight_Red',
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.18,
  });
  const taillightAmberMat = new THREE.MeshStandardMaterial({
    name: 'Rear_Taillight_Amber',
    color: 0xf59e0b,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.2,
    roughness: 0.18,
  });

  const root = new THREE.Group();
  root.name = 'M1_Abrams';

  const hull = buildAbramsHull({
    armor: armorMat,
    armorDark: armorDarkMat,
    antiSlip: antiSlipMat,
    darkSteel: darkSteelMat,
    rubber: rubberMat,
    grille: grilleMat,
    interior: interiorMat,
    interiorScreen: interiorScreenMat,
    optics: opticsMat,
    headlight: headlightMat,
    taillightRed: taillightRedMat,
    taillightAmber: taillightAmberMat,
  });

  const gear = buildAbramsRunningGear({
    armor: armorMat,
    darkSteel: darkSteelMat,
    trackMetal: trackMetalMat,
    rubber: rubberMat,
  });

  const turret = buildAbramsTurret({
    armor: armorMat,
    armorDark: armorDarkMat,
    antiSlip: antiSlipMat,
    darkSteel: darkSteelMat,
    rubber: rubberMat,
    interior: interiorMat,
    interiorScreen: interiorScreenMat,
    optics: opticsMat,
    opticsAmber: opticsAmberMat,
  });

  root.add(hull.group, gear.group, turret.turretPivot);

  const stats = countObjectTriangles(root);
  const clips = buildAbramsAnimationClips();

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
    `M1 Abrams GLB exported: ${outFile}\n  Size: ${mb} MB (${finalGLB.length} bytes)\n  Triangles: ${stats.triangles}\n  Vertices: ${stats.vertices}\n  Meshes: ${stats.meshes}\n  Embedded PNG Textures: 6\n  Animations: ${clips.length} (${clips.map((c) => c.name).join(', ')})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
