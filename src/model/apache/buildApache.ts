import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { countObjectTriangles } from '../geometryUtils';
import { buildApacheAirframe } from './apacheAirframe';
import { buildApacheAnimationClips } from './apacheAnimations';
import { buildApacheRotorsAndGear } from './apacheRotorsAndGear';
import { createApacheTextures, type ApacheTextureSet } from './apacheTextures';

export interface ApacheModelStats {
  triangles: number;
  vertices: number;
  meshes: number;
}

export interface ApacheAssembly {
  root: THREE.Group;
  stats: ApacheModelStats;
  textures: ApacheTextureSet;
  clips: THREE.AnimationClip[];
  materials: THREE.Material[];
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

export function buildApacheModel(maxAniso: number, isSoftwareGl: boolean): ApacheAssembly {
  const textures = createApacheTextures(maxAniso);

  const oliveMat = new THREE.MeshStandardMaterial({
    name: 'CARC_Helo_Drab_Olive',
    color: 0xffffff,
    map: textures.oliveMap,
    roughnessMap: textures.oliveRoughness,
    metalnessMap: textures.oliveMetalness,
    normalMap: textures.oliveNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 0.92,
  });

  const oliveDarkMat = new THREE.MeshStandardMaterial({
    name: 'CARC_Helo_Drab_Dark_Trim',
    color: 0x3b3f33,
    map: textures.oliveMap,
    roughnessMap: textures.oliveRoughness,
    normalMap: textures.oliveNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.84,
    metalness: 0.28,
    envMapIntensity: 0.9,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    name: 'Gunmetal_Ordnance_Steel',
    color: 0x26292d,
    roughness: 0.42,
    metalness: 0.82,
    envMapIntensity: 1.05,
  });

  const brushedTitaniumMat = new THREE.MeshStandardMaterial({
    name: 'Brushed_Rotor_Titanium',
    color: 0x6f757a,
    roughness: 0.32,
    metalness: 0.88,
    envMapIntensity: 1.25,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    name: 'Aircraft_Rubber_Tire',
    color: 0x1b1c1e,
    roughness: 0.93,
    metalness: 0.04,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    name: 'Cooling_Louver_Mesh',
    color: 0xffffff,
    map: textures.grilleMap,
    roughness: 0.76,
    metalness: 0.45,
  });

  const rotorBladeMat = new THREE.MeshStandardMaterial({
    name: 'Composite_Rotor_Blade',
    color: 0xffffff,
    map: textures.rotorBladeMap,
    roughness: 0.56,
    metalness: 0.35,
    envMapIntensity: 1.0,
  });

  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    name: 'Armored_Canopy_Glass',
    color: 0x8ea9b8,
    metalness: 0.22,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    transparent: true,
    opacity: isSoftwareGl ? 0.46 : 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.5,
  });

  const interiorDarkMat = new THREE.MeshStandardMaterial({
    name: 'Cockpit_Matte_Interior',
    color: 0x1d2122,
    roughness: 0.88,
    metalness: 0.14,
  });

  const mfdScreenMat = new THREE.MeshStandardMaterial({
    name: 'Cockpit_MFD_Green',
    color: 0xffffff,
    map: textures.mfdMap,
    emissiveMap: textures.mfdMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.1,
  });

  const opticsBlueMat = new THREE.MeshStandardMaterial({
    name: 'TADS_Optical_Cyan',
    color: 0x2563eb,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    roughness: 0.06,
    metalness: 0.85,
    envMapIntensity: 1.6,
  });

  const opticsAmberMat = new THREE.MeshStandardMaterial({
    name: 'PNVS_IR_Amber_Glass',
    color: 0x7c2d12,
    emissive: 0xd97706,
    emissiveIntensity: 0.38,
    roughness: 0.08,
    metalness: 0.78,
  });

  const hazardYellowMat = new THREE.MeshStandardMaterial({
    name: 'Hellfire_Live_Band_Yellow',
    color: 0xeab308,
    roughness: 0.44,
    metalness: 0.12,
  });

  const inertBlueMat = new THREE.MeshStandardMaterial({
    name: 'Ordnance_Blue_Band',
    color: 0x2563eb,
    roughness: 0.44,
    metalness: 0.12,
  });

  const navRedMat = new THREE.MeshStandardMaterial({
    name: 'Nav_Port_Red',
    color: 0xff2a2a,
    emissive: 0xff1e1e,
    emissiveIntensity: 1.6,
  });

  const navGreenMat = new THREE.MeshStandardMaterial({
    name: 'Nav_Starboard_Green',
    color: 0x1ee06b,
    emissive: 0x14d862,
    emissiveIntensity: 1.6,
  });

  const navWhiteMat = new THREE.MeshStandardMaterial({
    name: 'Nav_Tail_White',
    color: 0xfff8e7,
    emissive: 0xffeed2,
    emissiveIntensity: 1.5,
  });

  const decalSideMat = new THREE.MeshBasicMaterial({
    name: 'Decal_AH64E_Stencil',
    map: textures.decalSideMap,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const decalTailMat = new THREE.MeshBasicMaterial({
    name: 'Decal_US_Army_Stencil',
    map: textures.decalTailMap,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const allMaterials: THREE.Material[] = [
    oliveMat,
    oliveDarkMat,
    darkMetalMat,
    brushedTitaniumMat,
    rubberMat,
    grilleMat,
    rotorBladeMat,
    canopyGlassMat,
    interiorDarkMat,
    mfdScreenMat,
    opticsBlueMat,
    opticsAmberMat,
    hazardYellowMat,
    inertBlueMat,
    navRedMat,
    navGreenMat,
    navWhiteMat,
    decalSideMat,
    decalTailMat,
  ];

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

  root.add(airframe.group, mechanical.mechanicalGroup);

  const stats = countObjectTriangles(root);
  const clips = buildApacheAnimationClips();

  const setWireframe = (enabled: boolean) => {
    for (const mat of allMaterials) {
      if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    for (const m of allMaterials) m.dispose();
    textures.dispose();
  };

  return {
    root,
    stats,
    textures,
    clips,
    materials: allMaterials,
    setWireframe,
    dispose,
  };
}

/** Exports the live AH-64E Apache Guardian (including embedded PBR textures & all 6 AnimationClips) as ah64e-apache.glb. */
export async function exportApacheToGLB(
  root: THREE.Group,
  clips: THREE.AnimationClip[],
): Promise<{ bytes: number; filename: string }> {
  const exporter = new GLTFExporter();
  const filename = 'ah64e-apache.glb';

  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error('El exportador no devolvió un archivo binario GLB válido.'));
      },
      (err) => reject(err instanceof Error ? err : new Error('Error al exportar ah64e-apache.glb')),
      { binary: true, onlyVisible: false, animations: clips },
    );
  });

  const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { bytes: arrayBuffer.byteLength, filename };
}
