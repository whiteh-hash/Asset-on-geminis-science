import * as THREE from 'three';
import { finalizePBRGeometry } from '../geometryUtils';
import { ABRAMS } from './abramsDimensions';

export interface AbramsHullMaterials {
  armor: THREE.MeshStandardMaterial;
  armorDark: THREE.MeshStandardMaterial;
  antiSlip: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  grille: THREE.MeshStandardMaterial;
  interior: THREE.MeshStandardMaterial;
  interiorScreen: THREE.MeshStandardMaterial;
  optics: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  taillightRed: THREE.MeshStandardMaterial;
  taillightAmber: THREE.MeshStandardMaterial;
}

export interface AbramsHullResult {
  group: THREE.Group;
  driverHatchPivot: THREE.Group;
}

function makeBeveledBox(w: number, h: number, d: number, bevel = 0.015, segs = 2): THREE.BufferGeometry {
  const hw = Math.max(0.005, w / 2 - bevel);
  const hh = Math.max(0.005, h / 2 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.005, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segs,
  });
  geo.center();
  return finalizePBRGeometry(geo);
}

function createExtrudedProfileX(
  pointsZY: Array<[number, number]>,
  widthX: number,
  bevelSize = 0.02,
  bevelThickness = 0.02,
  bevelSegments = 2,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pointsZY[0][0], pointsZY[0][1]);
  for (let i = 1; i < pointsZY.length; i++) {
    shape.lineTo(pointsZY[i][0], pointsZY[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: widthX - bevelThickness * 2,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
  });
  // Rotate so shape X maps to world +Z and extrude depth maps to world X centered at 0
  geo.translate(0, 0, -(widthX - bevelThickness * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  return finalizePBRGeometry(geo);
}

export function buildAbramsHull(mats: AbramsHullMaterials): AbramsHullResult {
  const group = new THREE.Group();
  group.name = 'Abrams_Hull';

  // 1. Main armored inner tub (between tracks, x ∈ [-1.09, +1.09])
  // Profile in (Z, Y) matching M1A2 lower glacis, sharp beak, steep upper glacis, flat crew deck, stepped rear turbine deck
  const tubProfile: Array<[number, number]> = [
    [3.88, 1.00], // nose beak tip
    [3.08, 0.49], // lower glacis bottom edge
    [-2.78, 0.48], // armored belly plate
    [-3.78, 0.88], // rear lower hull slope
    [-3.84, 1.44], // rear exhaust bulkhead top
    [-1.40, 1.47], // raised engine deck forward step
    [-1.12, 1.38], // main crew roof deck
    [2.05, 1.38], // driver area deck
    [3.86, 1.05], // long sloped upper glacis
  ];
  const tubGeo = createExtrudedProfileX(tubProfile, ABRAMS.hullHalfWidth * 2, 0.025, 0.025, 4);
  const tubMesh = new THREE.Mesh(tubGeo, mats.armor);
  tubMesh.name = 'Hull_Armored_Tub';
  tubMesh.castShadow = true;
  tubMesh.receiveShadow = true;
  group.add(tubMesh);

  // Twin steel recovery tow cables draped cleanly along both upper hull sponsons
  for (const side of [1, -1] as const) {
    const cablePts = [
      new THREE.Vector3(side * 1.15, 1.38, 3.30),
      new THREE.Vector3(side * 1.48, 1.43, 2.35),
      new THREE.Vector3(side * 1.62, 1.44, 0.65),
      new THREE.Vector3(side * 1.58, 1.46, -1.55),
      new THREE.Vector3(side * 1.42, 1.47, -2.95),
    ];
    const cableCurve = new THREE.CatmullRomCurve3(cablePts);
    const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 44, 0.022, 10, false), mats.darkSteel);
    cableMesh.name = `Tow_Cable_${side === 1 ? 'R' : 'L'}`;
    cableMesh.castShadow = true;
    group.add(cableMesh);
  }

  // Subtle dark lower-glacis weld seam & bolted reinforcement bars
  const glacisRibGeo = makeBeveledBox(0.06, 0.05, 0.96, 0.008, 2);
  for (const rx of [-0.62, 0, 0.62]) {
    const rib = new THREE.Mesh(glacisRibGeo, mats.armorDark);
    rib.position.set(rx, 0.74, 3.49);
    rib.rotation.x = 0.56;
    group.add(rib);
  }

  // Heavy upper glacis anti-slip center walkway panels (matching reference photo!)
  const glacisWalkGeo = makeBeveledBox(0.68, 0.025, 1.72, 0.006, 2);
  const glacisWalk = new THREE.Mesh(glacisWalkGeo, mats.antiSlip);
  glacisWalk.name = 'Glacis_AntiSlip_Strip';
  glacisWalk.position.set(0, 1.245, 2.94);
  glacisWalk.rotation.x = 0.185;
  glacisWalk.receiveShadow = true;
  group.add(glacisWalk);

  // Sponson armor overhangs left & right over track runs
  const sponsonProfile: Array<[number, number]> = [
    [3.82, 1.04],
    [3.78, 1.24],
    [3.38, 1.36],
    [2.02, 1.38],
    [-1.12, 1.38],
    [-1.40, 1.46],
    [-3.82, 1.44],
    [-3.82, 1.12],
    [-3.20, 1.06],
    [3.12, 1.04],
  ];
  const sponsonGeo = createExtrudedProfileX(sponsonProfile, 0.72, 0.018, 0.018, 2);
  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const sp = new THREE.Mesh(sponsonGeo, mats.armor);
    sp.name = `Hull_Sponson_${sfx}`;
    sp.position.x = side * 1.43;
    sp.castShadow = true;
    sp.receiveShadow = true;
    group.add(sp);

    // Top deck anti-slip coating strips over sponsons
    const strip = new THREE.Mesh(makeBeveledBox(0.56, 0.02, 4.95, 0.005, 1), mats.antiSlip);
    strip.position.set(side * 1.43, 1.405, -0.78);
    strip.receiveShadow = true;
    group.add(strip);

    // Side fender grab rails & toolbox stowage blocks
    const railGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.85, 8);
    railGeo.rotateX(Math.PI / 2);
    const rail = new THREE.Mesh(railGeo, mats.darkSteel);
    rail.position.set(side * 1.71, 1.47, -2.52);
    group.add(rail);
  }

  // Rear engine deck cooling louver grilles & turbine access hatches
  const deckGrilleGeo = makeBeveledBox(0.92, 0.035, 1.12, 0.008, 1);
  for (const gx of [-0.62, 0.62]) {
    const dg = new THREE.Mesh(deckGrilleGeo, mats.grille);
    dg.position.set(gx, 1.47, -2.18);
    dg.receiveShadow = true;
    group.add(dg);

    const frame = new THREE.Mesh(makeBeveledBox(0.98, 0.04, 0.05, 0.006, 1), mats.armorDark);
    frame.position.set(gx, 1.48, -1.62);
    group.add(frame);
    const frameRear = frame.clone();
    frameRear.position.z = -2.74;
    group.add(frameRear);
  }

  // Raised engine turbine deck exhaust vents (rear slope)
  const centerDeckHatch = new THREE.Mesh(makeBeveledBox(0.46, 0.03, 1.25, 0.008, 1), mats.armor);
  centerDeckHatch.position.set(0, 1.478, -2.25);
  group.add(centerDeckHatch);

  // Bolt studs on rear engine deck rim
  const boltGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.025, 6);
  for (let i = 0; i < 12; i++) {
    const bx = -1.55 + (i / 11) * 3.1;
    const b = new THREE.Mesh(boltGeo, mats.darkSteel);
    b.position.set(bx, 1.465, -3.72);
    group.add(b);
  }

  // 2. Seven segmented ballistic side skirts per side (mirrored) + front armored mudflaps
  const skirtThickness = 0.085;
  const skirtLengths = [0.90, 0.88, 0.86, 0.86, 0.86, 0.84, 0.82];
  const skirtGap = 0.04;
  const skirtHeight = 0.62;
  const skirtBotY = 0.56;
  const skirtCenterY = skirtBotY + skirtHeight / 2;
  const hingeGeo = makeBeveledBox(0.045, 0.09, 0.09, 0.008, 1);
  const latchBoltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.035, 6);
  latchBoltGeo.rotateZ(Math.PI / 2);

  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const xSkirt = side * (ABRAMS.fullHalfWidth - skirtThickness / 2);

    // Front angled mudflap & armored corner fender guard (dark rubber/steel composite matching reference)
    const mudflap = new THREE.Mesh(makeBeveledBox(0.68, 0.24, 0.14, 0.014, 2), mats.rubber);
    mudflap.name = `Front_Mudflap_${sfx}`;
    mudflap.position.set(side * 1.44, 0.99, 3.80);
    mudflap.rotation.x = 0.35;
    mudflap.castShadow = true;
    group.add(mudflap);

    const fenderBevel = new THREE.Mesh(makeBeveledBox(0.68, 0.18, 0.38, 0.015, 2), mats.armor);
    fenderBevel.position.set(side * 1.44, 1.15, 3.66);
    fenderBevel.rotation.x = 0.38;
    fenderBevel.castShadow = true;
    group.add(fenderBevel);

    // Heavy front-most angled skirt block (slightly thicker & darker composite armor)
    const frontSkirt = new THREE.Mesh(makeBeveledBox(0.115, 0.54, 0.64, 0.016, 2), mats.armorDark);
    frontSkirt.name = `Side_Skirt_${sfx}_FrontHeavy`;
    frontSkirt.position.set(side * (ABRAMS.fullHalfWidth - 0.048), 0.90, 3.16);
    frontSkirt.castShadow = true;
    frontSkirt.receiveShadow = true;
    group.add(frontSkirt);

    let cursorZ = 2.80;
    for (let i = 0; i < 7; i++) {
      const len = skirtLengths[i];
      const zCenter = cursorZ - len / 2;
      // Rear skirt tapers slightly upward over drive sprocket
      const h = i === 6 ? skirtHeight - 0.08 : skirtHeight;
      const cy = i === 6 ? skirtCenterY + 0.04 : skirtCenterY;

      const panelMat = i === 0 ? mats.armorDark : mats.armor;
      const panel = new THREE.Mesh(makeBeveledBox(skirtThickness, h, len, 0.012, 2), panelMat);
      panel.name = `Side_Skirt_${sfx}_${i}`;
      panel.position.set(xSkirt, cy, zCenter);
      panel.castShadow = true;
      panel.receiveShadow = true;
      group.add(panel);

      // Top armored hinge brackets & side locking handles/bolts
      for (const hz of [zCenter - len * 0.30, zCenter + len * 0.30]) {
        const hinge = new THREE.Mesh(hingeGeo, mats.darkSteel);
        hinge.position.set(side * (ABRAMS.fullHalfWidth + 0.005), 1.15, hz);
        group.add(hinge);

        const lbTop = new THREE.Mesh(latchBoltGeo, mats.darkSteel);
        lbTop.position.set(side * (ABRAMS.fullHalfWidth + 0.006), cy + h * 0.25, hz);
        group.add(lbTop);

        const lbBot = new THREE.Mesh(latchBoltGeo, mats.darkSteel);
        lbBot.position.set(side * (ABRAMS.fullHalfWidth + 0.006), cy - h * 0.32, hz);
        group.add(lbBot);
      }

      // Recessed dark lower scuff strip on ballistic skirt
      const scuff = new THREE.Mesh(makeBeveledBox(0.016, 0.08, len - 0.05, 0.003, 1), mats.armorDark);
      scuff.position.set(side * (ABRAMS.fullHalfWidth + 0.002), cy - h * 0.41, zCenter);
      group.add(scuff);

      cursorZ -= len + skirtGap;
    }

    // Rear mudflap overhang
    const rearFlap = new THREE.Mesh(makeBeveledBox(0.66, 0.28, 0.08, 0.01, 1), mats.armorDark);
    rearFlap.position.set(side * 1.44, 1.12, -3.82);
    rearFlap.rotation.x = -0.22;
    group.add(rearFlap);
  }

  // 3. Recessed Dual Front Headlights inside armored brush-guard cages
  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const hlGroup = new THREE.Group();
    hlGroup.name = `Headlight_Assembly_${sfx}`;
    hlGroup.position.set(side * 1.24, 1.31, 3.44);

    // Armored shroud box
    const shroud = new THREE.Mesh(makeBeveledBox(0.32, 0.14, 0.24, 0.01, 1), mats.armor);
    hlGroup.add(shroud);

    // Dark recessed cavity inside front face
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.095, 0.04), mats.darkSteel);
    cavity.position.set(0, 0, 0.105);
    hlGroup.add(cavity);

    // Twin glowing halogen lenses
    for (const dx of [-0.065, 0.065]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.025, 14).rotateX(Math.PI / 2), mats.headlight);
      lens.position.set(dx, 0, 0.125);
      hlGroup.add(lens);
    }

    // Protective brush-guard vertical bars & top hoop
    for (const bx of [-0.145, 0, 0.145]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.145, 0.016), mats.darkSteel);
      bar.position.set(bx, 0, 0.155);
      hlGroup.add(bar);
    }
    const guardTop = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.016, 0.08), mats.darkSteel);
    guardTop.position.set(0, 0.072, 0.12);
    hlGroup.add(guardTop);

    group.add(hlGroup);
  }

  // 4. Heavy Forged Front Tow Shackles (U-rings on twin clevis brackets)
  for (const side of [1, -1] as const) {
    const shGroup = new THREE.Group();
    shGroup.name = `Front_Tow_Shackle_${side === 1 ? 'R' : 'L'}`;
    shGroup.position.set(side * 0.72, 0.76, 3.55);

    for (const dx of [-0.048, 0.048]) {
      const lug = new THREE.Mesh(makeBeveledBox(0.032, 0.14, 0.16, 0.006, 1), mats.armorDark);
      lug.position.x = dx;
      shGroup.add(lug);
    }
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 10).rotateZ(Math.PI / 2), mats.darkSteel);
    pin.position.set(0, -0.02, 0.055);
    shGroup.add(pin);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 18, 32, Math.PI * 1.15), mats.darkSteel);
    ring.rotation.z = Math.PI * 0.925;
    ring.position.set(0, -0.08, 0.075);
    ring.rotation.x = -0.35;
    shGroup.add(ring);

    group.add(shGroup);
  }

  // 5. Rear Exhaust Louvered Grille Panel & Dual Armored Taillights
  const rearCavity = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 0.10), mats.darkSteel);
  rearCavity.position.set(0, 1.10, -3.79);
  group.add(rearCavity);

  // Heavy outer armored bezel frame
  const bezelH = makeBeveledBox(1.98, 0.07, 0.12, 0.01, 1);
  const bezelTop = new THREE.Mesh(bezelH, mats.armor);
  bezelTop.position.set(0, 1.38, -3.82);
  const bezelBot = new THREE.Mesh(bezelH, mats.armor);
  bezelBot.position.set(0, 0.82, -3.82);
  group.add(bezelTop, bezelBot);

  const bezelCenter = new THREE.Mesh(makeBeveledBox(0.08, 0.56, 0.12, 0.01, 1), mats.armor);
  bezelCenter.position.set(0, 1.10, -3.82);
  group.add(bezelCenter);

  // 3D angled heat-deflector exhaust louvers
  const slatGeo = makeBeveledBox(0.88, 0.032, 0.095, 0.004, 1);
  for (const sx of [-0.47, 0.47]) {
    for (let k = 0; k < 7; k++) {
      const slat = new THREE.Mesh(slatGeo, mats.armorDark);
      slat.position.set(sx, 0.88 + k * 0.072, -3.825);
      slat.rotation.x = 0.34;
      group.add(slat);
    }
  }

  // Rear dual amber/red taillights inside armored recessed pods
  for (const side of [1, -1] as const) {
    const tlGroup = new THREE.Group();
    tlGroup.name = `Taillight_Cluster_${side === 1 ? 'R' : 'L'}`;
    tlGroup.position.set(side * 1.42, 1.24, -3.83);

    const pod = new THREE.Mesh(makeBeveledBox(0.46, 0.19, 0.14, 0.012, 1), mats.armorDark);
    tlGroup.add(pod);

    const redLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 16).rotateX(Math.PI / 2), mats.taillightRed);
    redLamp.position.set(side * 0.10, 0, -0.068);
    tlGroup.add(redLamp);

    const amberLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 14).rotateX(Math.PI / 2), mats.taillightAmber);
    amberLamp.position.set(-side * 0.09, 0, -0.068);
    tlGroup.add(amberLamp);

    group.add(tlGroup);

    // Rear lower tow hooks
    const rHook = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 8, 14), mats.darkSteel);
    rHook.position.set(side * 0.84, 0.72, -3.72);
    rHook.rotation.y = Math.PI / 2;
    group.add(rHook);
  }

  // Center rear pintle tow hitch
  const pintle = new THREE.Mesh(makeBeveledBox(0.14, 0.14, 0.18, 0.01, 1), mats.darkSteel);
  pintle.position.set(0, 0.68, -3.74);
  group.add(pintle);

  // 6. Driver Cabin Interior + Articulated Driver Hatch (front upper hull deck)
  const driverCabin = new THREE.Group();
  driverCabin.name = 'Driver_Cabin_Interior';
  driverCabin.position.set(0, 1.38, 2.18);

  // Dark recessed cockpit well floor & side walls
  const wellFloor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.78), mats.interior);
  wellFloor.position.set(0, -0.34, 0);
  driverCabin.add(wellFloor);
  const wellWalls = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.04), mats.interior);
  wellWalls.position.set(0, -0.17, 0.37);
  driverCabin.add(wellWalls);

  // Semi-reclined armored driver seat
  const seatPan = new THREE.Mesh(makeBeveledBox(0.42, 0.07, 0.42, 0.01, 1), mats.rubber);
  seatPan.position.set(0, -0.26, -0.12);
  const seatBack = new THREE.Mesh(makeBeveledBox(0.40, 0.36, 0.07, 0.01, 1), mats.rubber);
  seatBack.position.set(0, -0.12, -0.29);
  seatBack.rotation.x = -0.38;
  driverCabin.add(seatPan, seatBack);

  // T-bar steering yoke & glowing instrument dashboard
  const dash = new THREE.Mesh(makeBeveledBox(0.46, 0.14, 0.08, 0.008, 1), mats.interiorScreen);
  dash.position.set(0, -0.07, 0.29);
  dash.rotation.x = -0.3;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), mats.darkSteel);
  stem.position.set(0, -0.14, 0.17);
  stem.rotation.x = -0.45;
  const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 8).rotateZ(Math.PI / 2), mats.rubber);
  yoke.position.set(0, -0.04, 0.12);
  driverCabin.add(dash, stem, yoke);

  // Dark inner coaming rim around hatch opening
  const coaming = new THREE.Mesh(makeBeveledBox(0.64, 0.07, 0.46, 0.01, 1), mats.armorDark);
  coaming.position.set(0, 0.015, 0.06);
  driverCabin.add(coaming);

  group.add(driverCabin);

  // Articulated Driver Hatch Pivot (hinged at front edge so it lifts upward!)
  const driverHatchPivot = new THREE.Group();
  driverHatchPivot.name = 'Driver_Hatch_Pivot';
  driverHatchPivot.position.set(0, 1.43, 2.40);

  const dLid = new THREE.Mesh(makeBeveledBox(0.56, 0.055, 0.42, 0.014, 2), mats.armor);
  dLid.position.set(0, 0.015, -0.20);
  dLid.castShadow = true;
  driverHatchPivot.add(dLid);

  // 3 armored driver periscope vision blocks built into hatch lid
  for (const px of [-0.17, 0, 0.17]) {
    const pHousing = new THREE.Mesh(makeBeveledBox(0.115, 0.07, 0.11, 0.008, 1), mats.armorDark);
    pHousing.position.set(px, 0.065, -0.12);
    const pGlass = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.036, 0.025), mats.optics);
    pGlass.position.set(px, 0.068, -0.065);
    driverHatchPivot.add(pHousing, pGlass);
  }

  group.add(driverHatchPivot);

  return { group, driverHatchPivot };
}
