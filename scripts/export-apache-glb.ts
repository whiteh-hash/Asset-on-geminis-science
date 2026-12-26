import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildApacheAirframe } from '../src/model/apache/apacheAirframe.ts';
import { buildApacheAnimationClips } from '../src/model/apache/apacheAnimations.ts';
import { buildApacheRotorsAndGear } from '../src/model/apache/apacheRotorsAndGear.ts';
import { countObjectTriangles } from '../src/model/geometryUtils.ts';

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
  ihdr[8] = 8;
  ihdr[9] = 6;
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

function generateHeloDrabMaps(size = 512): {
  albedoPng: Buffer;
  roughMetalPng: Buffer;
  normalPng: Buffer;
} {
  const albedo = new Uint8Array(size * size * 4);
  const orm = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const seams = [0.25, 0.5, 0.75];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;

      let r = 71;
      let g = 76;
      let b = 61;
      let rough = 198;
      let metal = 52;
      let hVal = 0.55;

      const nBroad = fbm(u * 8.5, v * 8.5, 4) - 0.5;
      const nStreak = valueNoise(u * 64, v * 10) - 0.5;
      const nFine = hash2(x, y) - 0.5;

      let nearSeam = false;
      for (const s of seams) {
        if (Math.abs(u - s) < 0.004 || Math.abs(v - s) < 0.004) nearSeam = true;
      }
      if (nearSeam) {
        r *= 0.42;
        g *= 0.42;
        b *= 0.42;
        metal = 148;
        rough = 172;
        hVal = 0.2;
      }

      const wear = nBroad * 28 + nStreak * 15 + nFine * 8;
      albedo[i] = clamp255(r + wear);
      albedo[i + 1] = clamp255(g + wear * 1.02);
      albedo[i + 2] = clamp255(b + wear * 0.88);
      albedo[i + 3] = 255;

      orm[i] = 255;
      orm[i + 1] = clamp255(rough - nBroad * 42 + nStreak * 20);
      orm[i + 2] = clamp255(metal + nBroad * 16);
      orm[i + 3] = 255;

      height[y * size + x] = hVal + nBroad * 0.05;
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

function generateGrillePNG(size = 256): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const line = x % 14 < 3 || y % 14 < 3;
      rgba[i] = line ? 56 : 18;
      rgba[i + 1] = line ? 61 : 20;
      rgba[i + 2] = line ? 48 : 16;
      rgba[i + 3] = 255;
    }
  }
  return encodePNG(size, size, rgba);
}

function generateRotorBladePNG(w = 256, h = 64): Buffer {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (y < 11) {
        rgba[i] = 111;
        rgba[i + 1] = 116;
        rgba[i + 2] = 111;
      } else if ((x >= w - 28 && x < w - 20) || (x >= w - 14 && x < w - 8)) {
        rgba[i] = 163;
        rgba[i + 1] = 168;
        rgba[i + 2] = 158;
      } else {
        rgba[i] = 45;
        rgba[i + 1] = 48;
        rgba[i + 2] = 43;
      }
      rgba[i + 3] = 255;
    }
  }
  return encodePNG(w, h, rgba);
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

  const drab = generateHeloDrabMaps(512);
  const grillePng = generateGrillePNG(256);
  const bladePng = generateRotorBladePNG(256, 64);

  const chunks: Buffer[] = [Buffer.from(origBin)];
  let cursor = origBin.length;
  const appendBin = (data: Buffer) => {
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

  const oliveAlbedoIdx = addTexture('CARC_Helo_Drab_Albedo', drab.albedoPng);
  const oliveOrmIdx = addTexture('CARC_Helo_Drab_RoughMetal', drab.roughMetalPng);
  const oliveNormalIdx = addTexture('CARC_Helo_Drab_Normal', drab.normalPng);
  const grilleIdx = addTexture('Cooling_Louver_Mesh_Albedo', grillePng);
  const bladeIdx = addTexture('Composite_Rotor_Blade_Albedo', bladePng);

  for (const mat of gltf.materials || []) {
    mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
    if (mat.name === 'CARC_Helo_Drab_Olive') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: oliveAlbedoIdx };
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: oliveOrmIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
      mat.pbrMetallicRoughness.metallicFactor = 1.0;
      mat.pbrMetallicRoughness.roughnessFactor = 1.0;
      mat.normalTexture = { index: oliveNormalIdx, scale: 0.85 };
    } else if (mat.name === 'CARC_Helo_Drab_Dark_Trim') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: oliveAlbedoIdx };
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: oliveOrmIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [0.72, 0.74, 0.68, 1];
      mat.normalTexture = { index: oliveNormalIdx, scale: 0.75 };
    } else if (mat.name === 'Cooling_Louver_Mesh') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: grilleIdx };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
    } else if (mat.name === 'Composite_Rotor_Blade') {
      mat.pbrMetallicRoughness.baseColorTexture = { index: bladeIdx };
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
  if (jsonPad > 0) newJson = Buffer.concat([newJson, Buffer.alloc(jsonPad, 0x20)]);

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
  const outFile = path.join(outDir, 'ah64e-apache.glb');

  const oliveMat = new THREE.MeshStandardMaterial({ name: 'CARC_Helo_Drab_Olive', color: 0x474c3d, roughness: 0.78, metalness: 0.2 });
  const oliveDarkMat = new THREE.MeshStandardMaterial({ name: 'CARC_Helo_Drab_Dark_Trim', color: 0x3b3f33, roughness: 0.84, metalness: 0.28 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ name: 'Gunmetal_Ordnance_Steel', color: 0x26292d, roughness: 0.42, metalness: 0.82 });
  const brushedTitaniumMat = new THREE.MeshStandardMaterial({ name: 'Brushed_Rotor_Titanium', color: 0x6f757a, roughness: 0.32, metalness: 0.88 });
  const rubberMat = new THREE.MeshStandardMaterial({ name: 'Aircraft_Rubber_Tire', color: 0x1b1c1e, roughness: 0.93, metalness: 0.04 });
  const grilleMat = new THREE.MeshStandardMaterial({ name: 'Cooling_Louver_Mesh', color: 0x2b2f26, roughness: 0.76, metalness: 0.45 });
  const rotorBladeMat = new THREE.MeshStandardMaterial({ name: 'Composite_Rotor_Blade', color: 0x2d302b, roughness: 0.56, metalness: 0.35 });
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    name: 'Armored_Canopy_Glass',
    color: 0x8ea9b8,
    metalness: 0.22,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
  });
  const interiorDarkMat = new THREE.MeshStandardMaterial({ name: 'Cockpit_Matte_Interior', color: 0x1d2122, roughness: 0.88, metalness: 0.14 });
  const mfdScreenMat = new THREE.MeshStandardMaterial({ name: 'Cockpit_MFD_Green', color: 0x071510, emissive: 0x34d399, emissiveIntensity: 1.1, roughness: 0.18 });
  const opticsBlueMat = new THREE.MeshStandardMaterial({ name: 'TADS_Optical_Cyan', color: 0x2563eb, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.06, metalness: 0.85 });
  const opticsAmberMat = new THREE.MeshStandardMaterial({ name: 'PNVS_IR_Amber_Glass', color: 0x7c2d12, emissive: 0xd97706, emissiveIntensity: 0.38, roughness: 0.08, metalness: 0.78 });
  const hazardYellowMat = new THREE.MeshStandardMaterial({ name: 'Hellfire_Live_Band_Yellow', color: 0xeab308, roughness: 0.44, metalness: 0.12 });
  const inertBlueMat = new THREE.MeshStandardMaterial({ name: 'Ordnance_Blue_Band', color: 0x2563eb, roughness: 0.44, metalness: 0.12 });
  const navRedMat = new THREE.MeshStandardMaterial({ name: 'Nav_Port_Red', color: 0xff2a2a, emissive: 0xff1e1e, emissiveIntensity: 1.6 });
  const navGreenMat = new THREE.MeshStandardMaterial({ name: 'Nav_Starboard_Green', color: 0x1ee06b, emissive: 0x14d862, emissiveIntensity: 1.6 });
  const navWhiteMat = new THREE.MeshStandardMaterial({ name: 'Nav_Tail_White', color: 0xfff8e7, emissive: 0xffeed2, emissiveIntensity: 1.5 });
  const decalSideMat = new THREE.MeshBasicMaterial({ name: 'Decal_AH64E_Stencil', color: 0x121411, transparent: true, opacity: 0.0 });
  const decalTailMat = new THREE.MeshBasicMaterial({ name: 'Decal_US_Army_Stencil', color: 0x121411, transparent: true, opacity: 0.0 });

  const root = new THREE.Group();
  root.name = 'AH64E_Apache_Guardian';

  const airframe = buildApacheAirframe({
    olive: oliveMat,
    oliveDark: oliveDarkMat,
    darkMetal: darkMetalMat,
    rubber: rubberMat,
    grille: grilleMat,
    canopyGlass: canopyGlassMat,
    interiorDark: interiorDarkMat,
    mfdScreen: mfdScreenMat,
    navRed: navRedMat,
    navGreen: navGreenMat,
    navWhite: navWhiteMat,
    decalSide: decalSideMat,
    decalTail: decalTailMat,
  });

  const mechanical = buildApacheRotorsAndGear({
    olive: oliveMat,
    oliveDark: oliveDarkMat,
    darkMetal: darkMetalMat,
    brushedTitanium: brushedTitaniumMat,
    rubber: rubberMat,
    rotorBlade: rotorBladeMat,
    opticsBlue: opticsBlueMat,
    opticsAmber: opticsAmberMat,
    hazardYellow: hazardYellowMat,
    inertBlue: inertBlueMat,
  });

  // Remove empty decal placeholder planes from exported GLB so there are zero invisible dummy planes!
  const toRemove: THREE.Object3D[] = [];
  airframe.group.traverse((o) => {
    if (o instanceof THREE.Mesh && (o.material === decalSideMat || o.material === decalTailMat)) {
      toRemove.push(o);
    }
  });
  toRemove.forEach((o) => o.parent?.remove(o));

  root.add(airframe.group, mechanical.mechanicalGroup);

  const stats = countObjectTriangles(root);
  const clips = buildApacheAnimationClips();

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
    `AH-64E Apache GLB exported: ${outFile}\n  Size: ${mb} MB (${finalGLB.length} bytes)\n  Triangles: ${stats.triangles}\n  Vertices: ${stats.vertices}\n  Meshes: ${stats.meshes}\n  Embedded PNG Textures: 5\n  Animations: ${clips.length} (${clips.map((c) => c.name).join(', ')})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
