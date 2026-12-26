import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { countObjectTriangles } from '../geometryUtils';
import { buildAbramsAnimationClips } from './abramsAnimations';
import { buildAbramsHull } from './abramsHull';
import { createAbramsTextures, type AbramsTextureSet } from './abramsTextures';
import { buildAbramsRunningGear } from './abramsTracks';
import { buildAbramsTurret } from './abramsTurret';

export interface AbramsModelStats {
  triangles: number;
  vertices: number;
  meshes: number;
}

export interface AbramsAssembly {
  root: THREE.Group;
  stats: AbramsModelStats;
  textures: AbramsTextureSet;
  clips: THREE.AnimationClip[];
  materials: THREE.Material[];
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

/**
 * Constructs the complete M1 Abrams Main Battle Tank assembly with procedural PBR maps,
 * individual articulated track links, road wheels, rotating turret, elevating 120mm cannon,
 * cabin interiors, hatches, whip antennas, and 6 embedded AnimationClips.
 */
export function buildAbramsModel(maxAniso: number): AbramsAssembly {
  const textures = createAbramsTextures(maxAniso);

  const armorMat = new THREE.MeshStandardMaterial({
    name: 'CARC_Desert_Tan_Armor',
    color: 0xffffff,
    map: textures.armorMap,
    roughnessMap: textures.armorRoughness,
    metalnessMap: textures.armorMetalness,
    normalMap: textures.armorNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 0.9,
  });

  const armorDarkMat = new THREE.MeshStandardMaterial({
    name: 'Chobham_Composite_Dark_Armor',
    color: 0x73634d,
    map: textures.armorMap,
    roughnessMap: textures.armorRoughness,
    normalMap: textures.armorNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.86,
    metalness: 0.24,
    envMapIntensity: 0.85,
  });

  const antiSlipMat = new THREE.MeshStandardMaterial({
    name: 'Deck_AntiSlip_Coating',
    color: 0xffffff,
    map: textures.antiSlipMap,
    roughness: 0.96,
    metalness: 0.08,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    name: 'Gunmetal_Forged_Steel',
    color: 0x2c2f33,
    roughness: 0.44,
    metalness: 0.82,
    envMapIntensity: 1.05,
  });

  const trackMetalMat = new THREE.MeshStandardMaterial({
    name: 'T158_Track_Steel',
    color: 0xffffff,
    map: textures.trackMap,
    roughness: 0.68,
    metalness: 0.62,
    envMapIntensity: 0.9,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    name: 'Vulcanized_Rubber_Pad',
    color: 0x1e1f22,
    roughness: 0.94,
    metalness: 0.04,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    name: 'Exhaust_Louver_Grille',
    color: 0xffffff,
    map: textures.grilleMap,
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
    color: 0xffffff,
    map: textures.interiorMap,
    emissiveMap: textures.interiorMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.1,
  });

  const opticsMat = new THREE.MeshStandardMaterial({
    name: 'Ballistic_Periscope_Glass',
    color: 0x122628,
    roughness: 0.08,
    metalness: 0.65,
    envMapIntensity: 1.4,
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

  const allMaterials: THREE.Material[] = [
    armorMat,
    armorDarkMat,
    antiSlipMat,
    darkSteelMat,
    trackMetalMat,
    rubberMat,
    grilleMat,
    interiorMat,
    interiorScreenMat,
    opticsMat,
    opticsAmberMat,
    headlightMat,
    taillightRedMat,
    taillightAmberMat,
  ];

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

  const runningGear = buildAbramsRunningGear({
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

  root.add(hull.group, runningGear.group, turret.turretPivot);

  const stats = countObjectTriangles(root);
  const clips = buildAbramsAnimationClips();

  const setWireframe = (enabled: boolean) => {
    for (const mat of allMaterials) {
      if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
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

/** Exports the live M1 Abrams assembly (including embedded PBR textures and all 6 AnimationClips) to binary .glb. */
export async function exportAbramsToGLB(
  root: THREE.Group,
  clips: THREE.AnimationClip[],
): Promise<{ bytes: number; filename: string }> {
  const exporter = new GLTFExporter();
  const filename = 'm1-abrams-game-ready.glb';

  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error('El exportador no devolvió un archivo binario GLB válido.'));
      },
      (err) => reject(err instanceof Error ? err : new Error('Error al exportar GLB del M1 Abrams')),
      {
        binary: true,
        onlyVisible: false,
        animations: clips,
      },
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
