import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildF22Airframe } from './f22Airframe';
import { buildF22AnimationClips } from './f22Animations';
import { buildF22Details, type F22AnimatedRefs } from './f22Details';
import { countObjectTriangles } from './geometryUtils';
import { createF22Textures, type F22TextureSet } from './proceduralTextures';

export interface F22ModelStats {
  triangles: number;
  vertices: number;
  meshes: number;
}

export interface F22Assembly {
  root: THREE.Group;
  stats: F22ModelStats;
  textures: F22TextureSet;
  refs: F22AnimatedRefs;
  clips: THREE.AnimationClip[];
  materials: THREE.Material[];
  setWireframe: (enabled: boolean) => void;
  setAfterburner: (enabled: boolean) => void;
  applyAnimationState: (state: {
    canopyOpen: number;
    baysOpen: number;
    gearDown: number;
    nozzlePitch: number;
  }) => void;
  dispose: () => void;
}

/**
 * Constructs the complete, game-ready mirrored F-22 Raptor THREE.Group with
 * PBR textures, recessed cockpit, hollow caret intakes, flat 2D nozzles,
 * articulated weapons bays/doors, landing gear, and integrated wing lights.
 */
export function buildF22Model(maxAniso: number, isSoftwareGl: boolean): F22Assembly {
  const textures = createF22Textures(maxAniso);

  const fuselageMat = new THREE.MeshStandardMaterial({
    name: 'Stealth_RAM_TwoTone_Fuselage',
    color: 0xffffff,
    map: textures.airframeMap,
    roughnessMap: textures.airframeRoughness,
    metalnessMap: textures.airframeMetalness,
    normalMap: textures.airframeNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 0.95,
  });

  const wingMat = new THREE.MeshStandardMaterial({
    name: 'Stealth_RAM_TwoTone_Wing',
    color: 0xffffff,
    map: textures.wingMap,
    roughnessMap: textures.wingRoughness,
    normalMap: textures.wingNormal,
    normalScale: new THREE.Vector2(0.52, 0.52),
    roughness: 1.0,
    metalness: 0.22,
    envMapIntensity: 0.92,
  });

  const radomeMat = new THREE.MeshStandardMaterial({
    name: 'Dielectric_Radome_Grey',
    color: 0xffffff,
    map: textures.radomeMap,
    roughness: 0.62,
    metalness: 0.08,
    envMapIntensity: 0.85,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    name: 'Brushed_Titanium',
    color: 0x8e959c,
    roughness: 0.34,
    metalness: 0.86,
    envMapIntensity: 1.15,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    name: 'Oxidized_Dark_Steel',
    color: 0x31363c,
    roughness: 0.48,
    metalness: 0.72,
    envMapIntensity: 0.9,
  });

  const darkSeamMat = new THREE.MeshStandardMaterial({
    name: 'RAM_Edge_Seam',
    color: 0x3f454c,
    roughness: 0.76,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const intakeInnerMat = new THREE.MeshStandardMaterial({
    name: 'Intake_Acoustic_Liner',
    color: 0x22262b,
    roughness: 0.86,
    metalness: 0.14,
  });

  const nozzleOuterMat = new THREE.MeshStandardMaterial({
    name: 'Burned_Titanium_Nozzle_Outer',
    color: 0xffffff,
    map: textures.nozzleOuterMap,
    roughnessMap: textures.nozzleOuterRoughness,
    normalMap: textures.nozzleOuterNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1.0,
    metalness: 0.88,
    envMapIntensity: 1.25,
  });

  const nozzleInnerMat = new THREE.MeshStandardMaterial({
    name: 'Burned_Inconel_Nozzle_Inner',
    color: 0xffffff,
    map: textures.nozzleInnerMap,
    roughness: 0.68,
    metalness: 0.62,
    envMapIntensity: 0.9,
  });

  const afterburnerGlowMat = new THREE.MeshBasicMaterial({
    name: 'Afterburner_Core_Glow',
    color: 0xffa638,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  // Iconic golden stealth ITO bubble canopy
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    name: 'Golden_ITO_Canopy_Glass',
    color: 0xd99e30,
    emissive: 0x1a1000,
    emissiveIntensity: 0.25,
    metalness: 0.48,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: isSoftwareGl ? 0.35 : 0.92,
    iridescenceIOR: 1.48,
    ior: 1.56,
    transparent: true,
    opacity: isSoftwareGl ? 0.56 : 0.50,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.45,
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
    map: textures.mfdMap,
    emissiveMap: textures.mfdMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.1,
  });

  const hudGlassMat = new THREE.MeshBasicMaterial({
    name: 'HUD_Combiner_Glass',
    map: textures.hudMap,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const bayWallMat = new THREE.MeshStandardMaterial({
    name: 'Weapons_Bay_Structural_Liner',
    map: textures.bayWallMap,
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
    map: textures.tireMap,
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

  const allMaterials: THREE.Material[] = [
    fuselageMat,
    wingMat,
    radomeMat,
    titaniumMat,
    darkMetalMat,
    darkSeamMat,
    intakeInnerMat,
    nozzleOuterMat,
    nozzleInnerMat,
    afterburnerGlowMat,
    canopyGlassMat,
    cockpitDarkMat,
    seatCushionMat,
    yellowHazardMat,
    mfdScreenMat,
    hudGlassMat,
    bayWallMat,
    missileBodyMat,
    missileBlueMat,
    missileYellowMat,
    tireMat,
    wheelRimMat,
    navRedMat,
    navGreenMat,
    navWhiteMat,
    slimeLightMat,
  ];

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

  root.add(airframe, detailsGroup);

  const applyAnimationState = (state: {
    canopyOpen: number;
    baysOpen: number;
    gearDown: number;
    nozzlePitch: number;
  }) => {
    // Canopy swings open upward around rear hinge
    refs.canopyPivot.rotation.x = -state.canopyOpen * 0.72;

    // Main ventral weapons bay doors swing outward ~98°
    const bayAng = state.baysOpen * 1.62;
    refs.mainBayDoorsR[0].rotation.z = bayAng;
    refs.mainBayDoorsR[1].rotation.z = -bayAng;
    refs.mainBayDoorsL[0].rotation.z = -bayAng;
    refs.mainBayDoorsL[1].rotation.z = bayAng;

    refs.sideBayDoorR.rotation.z = state.baysOpen * 1.48;
    refs.sideBayDoorL.rotation.z = -state.baysOpen * 1.48;
    refs.interiorWeapons.visible = state.baysOpen > 0.04;

    // Landing gear retract rotation & visibility
    const gearVisible = state.gearDown > 0.02;
    refs.noseGearPivot.visible = gearVisible;
    refs.mainGearPivotL.visible = gearVisible;
    refs.mainGearPivotR.visible = gearVisible;
    refs.noseGearPivot.rotation.x = (1 - state.gearDown) * 1.55;
    refs.mainGearPivotL.rotation.x = -(1 - state.gearDown) * 1.45;
    refs.mainGearPivotR.rotation.x = -(1 - state.gearDown) * 1.45;

    refs.noseGearDoorR.rotation.z = state.gearDown * 1.5;
    refs.noseGearDoorL.rotation.z = -state.gearDown * 1.5;
    refs.mainGearDoorR.rotation.z = state.gearDown * 1.45;
    refs.mainGearDoorL.rotation.z = -state.gearDown * 1.45;

    // 2D Thrust-Vectoring pitch paddles
    for (const tp of refs.nozzlePaddlesTop) {
      tp.rotation.x = -0.08 + state.nozzlePitch * 0.28;
    }
    for (const bp of refs.nozzlePaddlesBot) {
      bp.rotation.x = 0.08 + state.nozzlePitch * 0.28;
    }
  };

  // Start in clean stealth flight posture
  applyAnimationState({ canopyOpen: 0, baysOpen: 0, gearDown: 0, nozzlePitch: 0 });

  const setWireframe = (enabled: boolean) => {
    for (const mat of allMaterials) {
      if ('wireframe' in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  };

  const setAfterburner = (enabled: boolean) => {
    for (const g of refs.afterburnerMeshes) {
      g.visible = enabled;
    }
  };

  const stats = countObjectTriangles(root);
  const clips = buildF22AnimationClips();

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
    refs,
    clips,
    materials: allMaterials,
    setWireframe,
    setAfterburner,
    applyAnimationState,
    dispose,
  };
}

/** Exports the live F-22 Raptor assembly (including embedded AnimationClips) to a binary .glb download. */
export async function exportF22ToGLB(
  root: THREE.Group,
  includeAllSubAssemblies = true,
  clips: THREE.AnimationClip[] = [],
): Promise<{
  bytes: number;
  filename: string;
}> {
  const exporter = new GLTFExporter();
  const filename = 'f22-raptor-game-ready.glb';

  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('El exportador no devolvió un archivo binario GLB válido.'));
        }
      },
      (err) => reject(err instanceof Error ? err : new Error('Error al exportar GLB')),
      {
        binary: true,
        onlyVisible: !includeAllSubAssemblies,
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
