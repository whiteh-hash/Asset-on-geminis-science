import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finalizePBRGeometry } from '../geometryUtils';
import { ABRAMS, sampleTrackLoop } from './abramsDimensions';

export interface AbramsTrackMaterials {
  armor: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  trackMetal: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
}

export interface AbramsRunningGearResult {
  group: THREE.Group;
  roadWheelArmsL: THREE.Group[];
  roadWheelArmsR: THREE.Group[];
  roadWheelsL: THREE.Group[];
  roadWheelsR: THREE.Group[];
  idlerL: THREE.Group;
  idlerR: THREE.Group;
  sprocketL: THREE.Group;
  sprocketR: THREE.Group;
  rollersL: THREE.Group[];
  rollersR: THREE.Group[];
  trackLinksL: THREE.Group[];
  trackLinksR: THREE.Group[];
}

function createRoadWheelGeometry(): {
  rimGeo: THREE.BufferGeometry;
  tireGeo: THREE.BufferGeometry;
  hubGeo: THREE.BufferGeometry;
} {
  const r = ABRAMS.roadWheelRadius; // 0.315
  // Detailed dished dual steel wheel rim profile via LatheGeometry (axis Y -> rotated to X!)
  const rimPts = [
    new THREE.Vector2(0.06, -0.10),
    new THREE.Vector2(r * 0.88, -0.10),
    new THREE.Vector2(r * 0.88, -0.068),
    new THREE.Vector2(r * 0.78, -0.048),
    new THREE.Vector2(r * 0.70, -0.025),
    new THREE.Vector2(r * 0.70, 0.025),
    new THREE.Vector2(r * 0.78, 0.048),
    new THREE.Vector2(r * 0.88, 0.068),
    new THREE.Vector2(r * 0.88, 0.10),
    new THREE.Vector2(0.06, 0.10),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 36);
  rimGeo.rotateZ(Math.PI / 2);
  finalizePBRGeometry(rimGeo);

  // Outer rubber tire band wrapped tightly around rim with chamfered sidewalls
  const tirePts = [
    new THREE.Vector2(r * 0.87, -0.106),
    new THREE.Vector2(r * 0.96, -0.105),
    new THREE.Vector2(r, -0.088),
    new THREE.Vector2(r, 0.088),
    new THREE.Vector2(r * 0.96, 0.105),
    new THREE.Vector2(r * 0.87, 0.106),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 36);
  tireGeo.rotateZ(Math.PI / 2);
  finalizePBRGeometry(tireGeo);

  // Center armored grease cap + stepped ring + 10 lug bolts
  const hubCyl = new THREE.CylinderGeometry(0.105, 0.118, 0.24, 24);
  hubCyl.rotateZ(Math.PI / 2);
  const hubRing = new THREE.CylinderGeometry(0.145, 0.145, 0.22, 24);
  hubRing.rotateZ(Math.PI / 2);
  const parts: THREE.BufferGeometry[] = [hubCyl.toNonIndexed(), hubRing.toNonIndexed()];
  for (let b = 0; b < 10; b++) {
    const ang = (b / 10) * Math.PI * 2;
    const bolt = new THREE.CylinderGeometry(0.017, 0.017, 0.235, 6);
    bolt.rotateZ(Math.PI / 2);
    bolt.translate(0, Math.sin(ang) * 0.185, Math.cos(ang) * 0.185);
    parts.push(bolt.toNonIndexed());
  }
  const hubGeo = finalizePBRGeometry(mergeGeometries(parts, false)!);
  parts.forEach((p) => p.dispose());
  hubCyl.dispose();
  hubRing.dispose();

  return { rimGeo, tireGeo, hubGeo };
}

function createSprocketGeometry(): THREE.BufferGeometry {
  const r = ABRAMS.sprocketRadius;
  const parts: THREE.BufferGeometry[] = [];
  const drum = new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.44, 32);
  drum.rotateZ(Math.PI / 2);
  parts.push(drum.toNonIndexed());

  const cap = new THREE.CylinderGeometry(r * 0.36, r * 0.42, 0.50, 24);
  cap.rotateZ(Math.PI / 2);
  parts.push(cap.toNonIndexed());

  for (const offset of [-0.21, 0.21]) {
    const ring = new THREE.CylinderGeometry(r * 0.90, r * 0.90, 0.06, 36);
    ring.rotateZ(Math.PI / 2);
    ring.translate(offset, 0, 0);
    parts.push(ring.toNonIndexed());

    // 11 machined drive teeth engaging track pins
    for (let t = 0; t < 11; t++) {
      const ang = (t / 11) * Math.PI * 2;
      const tooth = new THREE.CylinderGeometry(0.022, 0.036, 0.095, 6);
      tooth.rotateX(-ang);
      tooth.translate(offset, Math.sin(ang) * (r * 0.96), Math.cos(ang) * (r * 0.96));
      parts.push(tooth.toNonIndexed());
    }
    // 10 hub retaining bolts per ring
    for (let b = 0; b < 10; b++) {
      const ang = (b / 10) * Math.PI * 2;
      const bolt = new THREE.CylinderGeometry(0.014, 0.014, 0.09, 6);
      bolt.rotateZ(Math.PI / 2);
      bolt.translate(offset, Math.sin(ang) * (r * 0.56), Math.cos(ang) * (r * 0.56));
      parts.push(bolt.toNonIndexed());
    }
  }
  const merged = finalizePBRGeometry(mergeGeometries(parts, false)!);
  parts.forEach((p) => p.dispose());
  drum.dispose();
  cap.dispose();
  return merged;
}

function createTrackLinkGeometries(): { steelGeo: THREE.BufferGeometry; padGeo: THREE.BufferGeometry } {
  const w = ABRAMS.trackHalfWidth * 2; // 0.63m
  const l = 0.205; // pitch length along loop
  const steelParts: THREE.BufferGeometry[] = [];

  // Main link shoe plate + twin outer end connectors + transverse hinge pin barrels + center guide horn
  const basePlate = new THREE.BoxGeometry(w, 0.034, l * 0.86);
  steelParts.push(basePlate.toNonIndexed());

  // Cross steel stiffener rib dividing twin rubber pads
  const midRib = new THREE.BoxGeometry(0.065, 0.044, l * 0.82);
  steelParts.push(midRib.toNonIndexed());

  // Front & rear forged hinge pin barrels (6-sided hex silhouette across 144 links)
  for (const sz of [-l * 0.41, l * 0.41]) {
    const pin = new THREE.CylinderGeometry(0.016, 0.016, w * 1.04, 6);
    pin.rotateZ(Math.PI / 2);
    pin.translate(0, 0, sz);
    steelParts.push(pin.toNonIndexed());
  }

  for (const sx of [-w * 0.495, w * 0.495]) {
    const conn = new THREE.BoxGeometry(0.056, 0.052, l * 0.58);
    conn.translate(sx, 0.0, l * 0.36);
    steelParts.push(conn.toNonIndexed());

    // Wedge bolt head on each outer end connector
    const nut = new THREE.BoxGeometry(0.028, 0.026, 0.028);
    nut.translate(sx + Math.sign(sx) * 0.026, 0.0, l * 0.36);
    steelParts.push(nut.toNonIndexed());
  }

  // Tapered inner steel center guide horn keeping track locked between dual road wheels
  const horn = new THREE.CylinderGeometry(0.016, 0.028, 0.095, 5);
  horn.scale(0.85, 1.0, 1.45);
  horn.translate(0, -0.055, 0);
  steelParts.push(horn.toNonIndexed());

  const steelGeo = finalizePBRGeometry(mergeGeometries(steelParts, false)!);
  steelParts.forEach((p) => p.dispose());

  // Twin replaceable vulcanized rubber road-contact pads with raised traction lugs
  const padParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.158, 0.158]) {
    const pad = new THREE.BoxGeometry(0.235, 0.028, l * 0.72);
    pad.translate(sx, 0.028, 0);
    padParts.push(pad.toNonIndexed());
    const tread = new THREE.BoxGeometry(0.21, 0.008, l * 0.32);
    tread.translate(sx, 0.039, 0);
    padParts.push(tread.toNonIndexed());
  }
  const padGeo = finalizePBRGeometry(mergeGeometries(padParts, false)!);
  padParts.forEach((p) => p.dispose());

  return { steelGeo, padGeo };
}

export function buildAbramsRunningGear(mats: AbramsTrackMaterials): AbramsRunningGearResult {
  const group = new THREE.Group();
  group.name = 'Abrams_Running_Gear';

  const { rimGeo, tireGeo, hubGeo } = createRoadWheelGeometry();
  const sprocketGeo = createSprocketGeometry();
  const { steelGeo: linkSteelGeo, padGeo: linkPadGeo } = createTrackLinkGeometries();

  const idlerRimGeo = new THREE.CylinderGeometry(ABRAMS.idlerRadius, ABRAMS.idlerRadius, 0.13, 36);
  idlerRimGeo.rotateZ(Math.PI / 2);
  finalizePBRGeometry(idlerRimGeo);
  const idlerHubGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.34, 20);
  idlerHubGeo.rotateZ(Math.PI / 2);
  finalizePBRGeometry(idlerHubGeo);

  const rollerGeo = new THREE.CylinderGeometry(ABRAMS.returnRollerRadius, ABRAMS.returnRollerRadius, 0.14, 24);
  rollerGeo.rotateZ(Math.PI / 2);
  finalizePBRGeometry(rollerGeo);

  const armGeo = new THREE.BoxGeometry(0.11, 0.10, 0.36);
  finalizePBRGeometry(armGeo);

  const roadWheelArmsL: THREE.Group[] = [];
  const roadWheelArmsR: THREE.Group[] = [];
  const roadWheelsL: THREE.Group[] = [];
  const roadWheelsR: THREE.Group[] = [];
  const rollersL: THREE.Group[] = [];
  const rollersR: THREE.Group[] = [];
  const trackLinksL: THREE.Group[] = [];
  const trackLinksR: THREE.Group[] = [];

  let idlerL = new THREE.Group();
  let idlerR = new THREE.Group();
  let sprocketL = new THREE.Group();
  let sprocketR = new THREE.Group();

  const buildDualWheel = (name: string) => {
    const w = new THREE.Group();
    w.name = name;
    for (const dx of [-0.15, 0.15]) {
      const rim = new THREE.Mesh(rimGeo, mats.armor);
      rim.position.x = dx;
      rim.castShadow = true;
      rim.receiveShadow = true;
      const tire = new THREE.Mesh(tireGeo, mats.rubber);
      tire.position.x = dx;
      const hub = new THREE.Mesh(hubGeo, mats.darkSteel);
      hub.position.x = dx;
      w.add(rim, tire, hub);
    }
    return w;
  };

  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const xBase = side * ABRAMS.trackCenterX;

    // 7 articulated torsion-bar swing arms + dual road wheels
    ABRAMS.roadWheelZs.forEach((wz, i) => {
      const arm = new THREE.Group();
      arm.name = `RoadWheel_Arm_${sfx}_${i}`;
      // Swing arm hinges slightly forward/upward from hull lower wall
      arm.position.set(xBase, ABRAMS.roadWheelY, wz);

      const armBeam = new THREE.Mesh(armGeo, mats.darkSteel);
      armBeam.position.set(-side * 0.28, 0.08, 0.12);
      armBeam.rotation.x = -0.35;
      arm.add(armBeam);

      const wheel = buildDualWheel(`RoadWheel_${sfx}_${i}`);
      arm.add(wheel);
      group.add(arm);

      if (side === 1) {
        roadWheelArmsR.push(arm);
        roadWheelsR.push(wheel);
      } else {
        roadWheelArmsL.push(arm);
        roadWheelsL.push(wheel);
      }
    });

    // Front Idler Wheel (dual steel disc)
    const idler = new THREE.Group();
    idler.name = `Idler_${sfx}`;
    idler.position.set(xBase, ABRAMS.idlerY, ABRAMS.idlerZ);
    for (const dx of [-0.15, 0.15]) {
      const ir = new THREE.Mesh(idlerRimGeo, mats.armor);
      ir.position.x = dx;
      ir.castShadow = true;
      idler.add(ir);
    }
    idler.add(new THREE.Mesh(idlerHubGeo, mats.darkSteel));
    group.add(idler);
    if (side === 1) idlerR = idler;
    else idlerL = idler;

    // Rear Toothed Drive Sprocket
    const sprocket = new THREE.Group();
    sprocket.name = `Sprocket_${sfx}`;
    sprocket.position.set(xBase, ABRAMS.sprocketY, ABRAMS.sprocketZ);
    const spMesh = new THREE.Mesh(sprocketGeo, mats.darkSteel);
    spMesh.castShadow = true;
    sprocket.add(spMesh);
    group.add(sprocket);
    if (side === 1) sprocketR = sprocket;
    else sprocketL = sprocket;

    // 2 Upper Return Rollers
    ABRAMS.returnRollerZs.forEach((rz, i) => {
      const roller = new THREE.Group();
      roller.name = `Roller_${sfx}_${i}`;
      roller.position.set(xBase, ABRAMS.returnRollerY, rz);
      for (const dx of [-0.14, 0.14]) {
        const rm = new THREE.Mesh(rollerGeo, mats.rubber);
        rm.position.x = dx;
        roller.add(rm);
      }
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 10).rotateZ(Math.PI / 2), mats.darkSteel);
      axle.position.x = -side * 0.12;
      roller.add(axle);
      group.add(roller);
      if (side === 1) rollersR.push(roller);
      else rollersL.push(roller);
    });

    // Individual articulated track links wrapped tightly around closed perimeter curve
    const count = ABRAMS.trackLinkCountPerSide;
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const pt = sampleTrackLoop(u);
      const link = new THREE.Group();
      link.name = `Track_Link_${sfx}_${i}`;
      link.position.set(xBase, pt.y, pt.z);
      // Orient local +Y along outward normal (pt.normalZ, pt.normalY), +Z along tangent
      const angleX = Math.atan2(pt.tangentY, pt.tangentZ);
      link.rotation.x = -angleX;

      const sMesh = new THREE.Mesh(linkSteelGeo, mats.trackMetal);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      const pMesh = new THREE.Mesh(linkPadGeo, mats.rubber);
      link.add(sMesh, pMesh);

      group.add(link);
      if (side === 1) trackLinksR.push(link);
      else trackLinksL.push(link);
    }
  }

  return {
    group,
    roadWheelArmsL,
    roadWheelArmsR,
    roadWheelsL,
    roadWheelsR,
    idlerL,
    idlerR,
    sprocketL,
    sprocketR,
    rollersL,
    rollersR,
    trackLinksL,
    trackLinksR,
  };
}
