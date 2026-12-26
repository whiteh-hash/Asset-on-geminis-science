import * as THREE from 'three';
import { finalizePBRGeometry } from '../geometryUtils';
import { ABRAMS } from './abramsDimensions';

export interface AbramsTurretMaterials {
  armor: THREE.MeshStandardMaterial;
  armorDark: THREE.MeshStandardMaterial;
  antiSlip: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  interior: THREE.MeshStandardMaterial;
  interiorScreen: THREE.MeshStandardMaterial;
  optics: THREE.MeshStandardMaterial;
  opticsAmber: THREE.MeshStandardMaterial;
}

export interface AbramsTurretResult {
  turretPivot: THREE.Group;
  cannonPivot: THREE.Group;
  commanderHatchPivot: THREE.Group;
  loaderHatchPivot: THREE.Group;
  antennaRPivot: THREE.Group;
  antennaLPivot: THREE.Group;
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

function createExtrudedTurretShell(
  pointsXZ: Array<[number, number]>,
  heightY: number,
  bevelSize = 0.025,
  bevelThickness = 0.025,
  bevelSegments = 3,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pointsXZ[0][0], pointsXZ[0][1]);
  for (let i = 1; i < pointsXZ.length; i++) {
    shape.lineTo(pointsXZ[i][0], pointsXZ[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: heightY - bevelThickness * 2,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
  });
  // Rotate so shape (x, y) lies on XZ plane and depth extrudes upward along +Y!
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevelThickness, 0);
  return finalizePBRGeometry(geo);
}

export function buildAbramsTurret(mats: AbramsTurretMaterials): AbramsTurretResult {
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Turret_Pivot';
  turretPivot.position.set(0, ABRAMS.turretRingY, ABRAMS.turretRingZ);

  // 1. Armored turret race-ring collar seating flush onto hull roof
  const ringGeo = new THREE.CylinderGeometry(ABRAMS.turretRingRadius + 0.04, ABRAMS.turretRingRadius + 0.12, 0.12, 36);
  const ringMesh = new THREE.Mesh(ringGeo, mats.armorDark);
  ringMesh.name = 'Turret_Race_Ring';
  ringMesh.position.y = 0.04;
  ringMesh.castShadow = true;
  ringMesh.receiveShadow = true;
  turretPivot.add(ringMesh);

  // 2. Main Chobham wedge-turret core (lower vertical skirt + upper bustle overhang)
  const turretPlanXZ: Array<[number, number]> = [
    [-0.44, 1.56], // front gun slot left
    [0.44, 1.56], // front gun slot right
    [1.46, 0.92], // starboard Chobham cheek corner
    [1.58, -0.32], // starboard mid turret side
    [1.48, -2.18], // starboard rear bustle edge
    [-1.48, -2.18], // port rear bustle edge
    [-1.58, -0.32], // port mid turret side
    [-1.46, 0.92], // port Chobham cheek corner
  ];
  // Remember rotateX(-PI/2) maps shape Y -> world -Z, so negate Z in shape coordinates!
  const shapePts: Array<[number, number]> = turretPlanXZ.map(([x, z]) => [x, -z]);
  const mainBodyGeo = createExtrudedTurretShell(shapePts, 0.72, 0.028, 0.028, 5);
  const mainBody = new THREE.Mesh(mainBodyGeo, mats.armor);
  mainBody.name = 'Turret_Main_Armor';
  mainBody.position.y = 0.05;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  turretPivot.add(mainBody);

  // Heavily sloped Chobham wedge cheek plates (mirrored left & right, iconic Abrams silhouette!)
  const cheekGeo = makeBeveledBox(1.18, 0.68, 0.16, 0.02, 4);
  const cheekPanelGeo = makeBeveledBox(0.58, 0.44, 0.04, 0.008, 2);
  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const cheek = new THREE.Mesh(cheekGeo, mats.armor);
    cheek.name = `Turret_Chobham_Cheek_${sfx}`;
    cheek.position.set(side * 0.92, 0.43, 1.24);
    cheek.rotation.y = side * 0.56;
    cheek.rotation.x = -0.32;
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    turretPivot.add(cheek);

    // Dark composite chevron armor inlay matching reference photo
    const inlay = new THREE.Mesh(cheekPanelGeo, mats.armorDark);
    inlay.position.set(side * 0.88, 0.44, 1.325);
    inlay.rotation.y = side * 0.56;
    inlay.rotation.x = -0.32;
    turretPivot.add(inlay);

    // Side turret angled armor stowage boxes
    const sideBox = new THREE.Mesh(makeBeveledBox(0.18, 0.48, 1.48, 0.014, 2), mats.armor);
    sideBox.position.set(side * 1.60, 0.46, -0.68);
    sideBox.castShadow = true;
    sideBox.receiveShadow = true;
    turretPivot.add(sideBox);

    // Side armor box latch straps & grab bars
    for (const sz of [-1.18, -0.68, -0.18]) {
      const strap = new THREE.Mesh(makeBeveledBox(0.03, 0.46, 0.035, 0.005, 1), mats.darkSteel);
      strap.position.set(side * 1.69, 0.46, sz);
      turretPivot.add(strap);
    }

    // Twin vertical bustle smoke-grenade mounting shields
    const cheekRail = new THREE.Mesh(makeBeveledBox(0.16, 0.56, 0.62, 0.014, 2), mats.armor);
    cheekRail.position.set(side * 1.54, 0.45, 0.42);
    cheekRail.castShadow = true;
    turretPivot.add(cheekRail);
  }

  // Roof deck plate & dark anti-slip non-skid mats
  const roofAntiSlip = new THREE.Mesh(makeBeveledBox(2.55, 0.025, 2.38, 0.008, 1), mats.antiSlip);
  roofAntiSlip.position.set(0, 0.775, -0.45);
  roofAntiSlip.receiveShadow = true;
  turretPivot.add(roofAntiSlip);

  // Rear ammo blowout roof panels with recessed blast seams & corner tie-down rings
  const blowoutGeo = makeBeveledBox(0.92, 0.03, 0.88, 0.008, 1);
  for (const bx of [-0.54, 0.54]) {
    const bp = new THREE.Mesh(blowoutGeo, mats.armor);
    bp.position.set(bx, 0.785, -1.62);
    turretPivot.add(bp);
    const frame = new THREE.Mesh(makeBeveledBox(0.96, 0.018, 0.03, 0.003, 1), mats.darkSteel);
    frame.position.set(bx, 0.79, -1.17);
    turretPivot.add(frame);
  }

  // 3. Basic Turret Interior (visible beneath commander & loader hatches when opened)
  const interiorGrp = new THREE.Group();
  interiorGrp.name = 'Turret_Cabin_Interior';
  interiorGrp.position.set(0, 0.14, -0.25);

  // Circular turret basket floor
  const basketFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.04, 24), mats.interior);
  interiorGrp.add(basketFloor);

  // 120mm Gun Breech Block & Recoil Housing
  const breech = new THREE.Mesh(makeBeveledBox(0.46, 0.34, 0.95, 0.016, 2), mats.darkSteel);
  breech.position.set(0, 0.32, 0.62);
  const recoilCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 12).rotateX(Math.PI / 2), mats.armorDark);
  recoilCyl.position.set(0.18, 0.44, 0.72);
  const recoilCylL = recoilCyl.clone();
  recoilCylL.position.x = -0.18;
  interiorGrp.add(breech, recoilCyl, recoilCylL);

  // Commander & Gunner interior seats + glowing FCS CRT monitor
  for (const sx of [-0.54, 0.54]) {
    const sSeat = new THREE.Mesh(makeBeveledBox(0.36, 0.07, 0.36, 0.008, 1), mats.rubber);
    sSeat.position.set(sx, 0.18, -0.05);
    const sBack = new THREE.Mesh(makeBeveledBox(0.34, 0.38, 0.06, 0.008, 1), mats.rubber);
    sBack.position.set(sx, 0.36, -0.22);
    interiorGrp.add(sSeat, sBack);
  }
  const fcsScreen = new THREE.Mesh(makeBeveledBox(0.28, 0.22, 0.05, 0.006, 1), mats.interiorScreen);
  fcsScreen.position.set(0.50, 0.44, 0.32);
  fcsScreen.rotation.y = -0.28;
  const readyRackDoor = new THREE.Mesh(makeBeveledBox(0.85, 0.44, 0.06, 0.01, 1), mats.interior);
  readyRackDoor.position.set(0, 0.32, -0.82);
  interiorGrp.add(fcsScreen, readyRackDoor);
  turretPivot.add(interiorGrp);

  // 4. Articulated 120mm M256 Smoothbore Cannon (Cannon_Pivot)
  const cannonPivot = new THREE.Group();
  cannonPivot.name = 'Cannon_Pivot';
  cannonPivot.position.set(0, ABRAMS.cannonPivotLocalY, ABRAMS.cannonPivotLocalZ);

  // Heavy armored gun mantlet shield covering turret slot across elevation arc
  const mantlet = new THREE.Mesh(makeBeveledBox(0.86, 0.52, 0.58, 0.024, 3), mats.armor);
  mantlet.name = 'Cannon_Mantlet';
  mantlet.position.set(0, 0, 0.08);
  mantlet.castShadow = true;
  mantlet.receiveShadow = true;
  cannonPivot.add(mantlet);

  const mantletCollar = new THREE.Mesh(makeBeveledBox(0.46, 0.44, 0.36, 0.018, 2), mats.armorDark);
  mantletCollar.position.set(0, 0, 0.40);
  cannonPivot.add(mantletCollar);

  // Detailed M256 120mm Barrel profile via LatheGeometry (Y -> rotated to +Z forward!)
  const barrelProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.060, 5.20), // recessed hollow bore inner lip
    new THREE.Vector2(0.060, 4.92), // inner bore cavity depth
    new THREE.Vector2(0.088, 5.22), // chamfered muzzle outer edge
    new THREE.Vector2(0.095, 5.18),
    new THREE.Vector2(0.095, 4.86),
    new THREE.Vector2(0.086, 4.82),
    new THREE.Vector2(0.086, 2.75), // forward thermal shroud tube
    new THREE.Vector2(0.118, 2.66), // bore evacuator front taper
    new THREE.Vector2(0.132, 2.52), // concentric bore evacuator body
    new THREE.Vector2(0.132, 1.72),
    new THREE.Vector2(0.112, 1.62), // bore evacuator rear taper
    new THREE.Vector2(0.100, 1.56),
    new THREE.Vector2(0.104, 0.90), // rear thermal jacket
    new THREE.Vector2(0.128, 0.80), // heavy recoil sleeve collar
    new THREE.Vector2(0.132, 0.30),
    new THREE.Vector2(0.132, 0.00),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelProfile, 56);
  barrelGeo.rotateX(Math.PI / 2);
  finalizePBRGeometry(barrelGeo);
  const barrelMesh = new THREE.Mesh(barrelGeo, mats.armor);
  barrelMesh.name = 'M256_120mm_Barrel';
  barrelMesh.castShadow = true;
  barrelMesh.receiveShadow = true;
  cannonPivot.add(barrelMesh);

  // Dark inner bore cap closing off inner tube deeply
  const boreCap = new THREE.Mesh(new THREE.CircleGeometry(0.062, 32), mats.darkSteel);
  boreCap.position.set(0, 0, 4.93);
  cannonPivot.add(boreCap);

  // Dark thermal sleeve clamping bands matching reference photo
  const clampGeo = new THREE.CylinderGeometry(0.098, 0.098, 0.075, 40);
  clampGeo.rotateX(Math.PI / 2);
  for (const cz of [1.05, 1.48, 2.78, 4.46, 4.86]) {
    const radScale = cz < 1.6 ? 1.09 : cz < 3.0 ? 0.96 : 0.96;
    const band = new THREE.Mesh(clampGeo, mats.darkSteel);
    band.scale.set(radScale, radScale, 1);
    band.position.z = cz;
    cannonPivot.add(band);
  }
  // Muzzle Reference Sensor (MRS) mast on top of muzzle tip
  const mrsPost = new THREE.Mesh(makeBeveledBox(0.032, 0.11, 0.055, 0.004, 1), mats.darkSteel);
  mrsPost.position.set(0, 0.125, 5.04);
  cannonPivot.add(mrsPost);

  // Coaxial M240C 7.62mm machine gun barrel protruding beside main gun mantlet
  const coaxGeo = new THREE.CylinderGeometry(0.015, 0.018, 0.42, 10);
  coaxGeo.rotateX(Math.PI / 2);
  const coax = new THREE.Mesh(coaxGeo, mats.darkSteel);
  coax.position.set(-0.30, 0.05, 0.48);
  cannonPivot.add(coax);

  turretPivot.add(cannonPivot);

  // 5. Twin 6-Tube M250 Smoke Grenade Launchers on angled front turret cheeks
  const tubeGeo = new THREE.CylinderGeometry(0.036, 0.038, 0.24, 12);
  tubeGeo.rotateX(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.039, 0.039, 0.025, 12);
  capGeo.rotateX(Math.PI / 2);
  for (const side of [1, -1] as const) {
    const slGrp = new THREE.Group();
    slGrp.name = `Smoke_Launcher_${side === 1 ? 'R' : 'L'}`;
    slGrp.position.set(side * 1.48, 0.48, 0.65);
    slGrp.rotation.y = side * 0.42;

    const mount = new THREE.Mesh(makeBeveledBox(0.22, 0.24, 0.14, 0.01, 1), mats.armorDark);
    slGrp.add(mount);

    const offsets: Array<[number, number, number]> = [
      [-0.07, 0.06, 0.16],
      [0, 0.08, 0.20],
      [0.07, 0.06, 0.16],
      [-0.07, -0.05, 0.12],
      [0, -0.03, 0.18],
      [0.07, -0.05, 0.12],
    ];
    for (const [ox, oy, pitch] of offsets) {
      const tGrp = new THREE.Group();
      tGrp.position.set(ox, oy, 0.08);
      tGrp.rotation.x = -pitch;
      tGrp.rotation.y = ox * 1.6;
      const tube = new THREE.Mesh(tubeGeo, mats.darkSteel);
      tube.position.z = 0.08;
      const cap = new THREE.Mesh(capGeo, mats.rubber);
      cap.position.z = 0.20;
      tGrp.add(tube, cap);
      slGrp.add(tGrp);
    }
    turretPivot.add(slGrp);
  }

  // 6. Gunner's Primary Sight (GPS) Doghouse (front-right roof)
  const gps = new THREE.Group();
  gps.name = 'Gunners_Primary_Sight';
  gps.position.set(0.76, 0.88, 0.72);
  const gpsBox = new THREE.Mesh(makeBeveledBox(0.46, 0.28, 0.48, 0.016, 2), mats.armor);
  gpsBox.castShadow = true;
  gps.add(gpsBox);
  const gpsWindow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.03), mats.optics);
  gpsWindow.position.set(0, 0, 0.235);
  gps.add(gpsWindow);
  turretPivot.add(gps);

  // 7. CITV (Commander's Independent Thermal Viewer — front-left roof)
  const citv = new THREE.Group();
  citv.name = 'CITV_Panoramic_Sight';
  citv.position.set(-0.78, 0.90, 0.52);
  const citvPed = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.20, 18), mats.armorDark);
  const citvHead = new THREE.Mesh(makeBeveledBox(0.28, 0.22, 0.28, 0.016, 2), mats.armor);
  citvHead.position.y = 0.20;
  citvHead.castShadow = true;
  const citvLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.03), mats.opticsAmber);
  citvLens.position.set(0, 0.20, 0.135);
  citv.add(citvPed, citvHead, citvLens);
  turretPivot.add(citv);

  // 8. Commander's Cupola + 6 Armored Vision Blocks + Articulated Commander Hatch
  const cupolaBase = new THREE.Group();
  cupolaBase.name = 'Commander_Cupola';
  cupolaBase.position.set(0.56, 0.79, -0.22);
  const cRing = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.41, 0.15, 24), mats.armor);
  cRing.position.y = 0.075;
  cRing.castShadow = true;
  cupolaBase.add(cRing);

  for (let v = 0; v < 6; v++) {
    const ang = (v / 6) * Math.PI * 2;
    const vb = new THREE.Mesh(makeBeveledBox(0.16, 0.08, 0.06, 0.008, 1), mats.armorDark);
    vb.position.set(Math.sin(ang) * 0.36, 0.11, Math.cos(ang) * 0.36);
    vb.rotation.y = ang;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.042, 0.015), mats.optics);
    glass.position.set(Math.sin(ang) * 0.388, 0.11, Math.cos(ang) * 0.388);
    glass.rotation.y = ang;
    cupolaBase.add(vb, glass);
  }
  turretPivot.add(cupolaBase);

  const commanderHatchPivot = new THREE.Group();
  commanderHatchPivot.name = 'Commander_Hatch_Pivot';
  commanderHatchPivot.position.set(0.56, 0.94, -0.54);
  const cLid = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.06, 24), mats.armor);
  cLid.position.set(0, 0.02, 0.32);
  cLid.castShadow = true;
  const cGrab = new THREE.Mesh(makeBeveledBox(0.18, 0.035, 0.03, 0.005, 1), mats.darkSteel);
  cGrab.position.set(0, 0.065, 0.32);
  commanderHatchPivot.add(cLid, cGrab);
  turretPivot.add(commanderHatchPivot);

  // 9. Loader's Hatch (port roof)
  const loaderRing = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.09, 22), mats.armorDark);
  loaderRing.position.set(-0.62, 0.81, -0.34);
  turretPivot.add(loaderRing);

  const loaderHatchPivot = new THREE.Group();
  loaderHatchPivot.name = 'Loader_Hatch_Pivot';
  loaderHatchPivot.position.set(-0.62, 0.86, -0.62);
  const lLid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.055, 22), mats.armor);
  lLid.position.set(0, 0.02, 0.28);
  lLid.castShadow = true;
  const lHandle = new THREE.Mesh(makeBeveledBox(0.16, 0.03, 0.028, 0.004, 1), mats.darkSteel);
  lHandle.position.set(0, 0.06, 0.28);
  loaderHatchPivot.add(lLid, lHandle);
  turretPivot.add(loaderHatchPivot);

  // 10. CROWS II Remote Weapon Station with M2HB .50 Cal Heavy Machine Gun
  const crows = new THREE.Group();
  crows.name = 'CROWS_M2_RWS';
  crows.position.set(0.06, 0.80, -0.02);

  const crowsBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 16), mats.armorDark);
  crowsBase.position.y = 0.07;
  const crowsYokeL = new THREE.Mesh(makeBeveledBox(0.07, 0.34, 0.18, 0.008, 1), mats.armor);
  crowsYokeL.position.set(-0.18, 0.28, -0.02);
  const crowsYokeR = new THREE.Mesh(makeBeveledBox(0.07, 0.34, 0.18, 0.008, 1), mats.armor);
  crowsYokeR.position.set(0.18, 0.28, -0.02);
  const crowsCross = new THREE.Mesh(makeBeveledBox(0.42, 0.08, 0.20, 0.008, 1), mats.armorDark);
  crowsCross.position.set(0, 0.14, -0.02);
  crows.add(crowsBase, crowsYokeL, crowsYokeR, crowsCross);

  // Optical camera pod
  const crowsOptic = new THREE.Mesh(makeBeveledBox(0.16, 0.16, 0.22, 0.01, 1), mats.armor);
  crowsOptic.position.set(0.24, 0.42, 0.06);
  const crowsLens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.025, 14).rotateX(Math.PI / 2), mats.opticsAmber);
  crowsLens.position.set(0.24, 0.42, 0.17);
  crows.add(crowsOptic, crowsLens);

  // Ammo box
  const ammoBox = new THREE.Mesh(makeBeveledBox(0.14, 0.18, 0.24, 0.008, 1), mats.armorDark);
  ammoBox.position.set(-0.22, 0.40, 0.04);
  crows.add(ammoBox);

  // M2HB .50 Cal receiver, perforated barrel shroud, and heavy barrel
  const m2Receiver = new THREE.Mesh(makeBeveledBox(0.12, 0.16, 0.56, 0.01, 1), mats.darkSteel);
  m2Receiver.position.set(0, 0.44, 0.02);
  const m2Jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.38, 12).rotateX(Math.PI / 2), mats.darkSteel);
  m2Jacket.position.set(0, 0.45, 0.46);
  const m2Barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.62, 12).rotateX(Math.PI / 2), mats.darkSteel);
  m2Barrel.position.set(0, 0.45, 0.88);
  const m2Tip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.055, 10).rotateX(Math.PI / 2), mats.darkSteel);
  m2Tip.position.set(0, 0.45, 1.18);
  crows.add(m2Receiver, m2Jacket, m2Barrel, m2Tip);

  turretPivot.add(crows);

  // 11. Rear Bustle Rack Cage with Tubular Steel Rails & Stowed Gear
  const bustle = new THREE.Group();
  bustle.name = 'Turret_Bustle_Rack';
  bustle.position.set(0, 0.48, -2.42);

  const tubeR = 0.018;
  const barXGeo = new THREE.CylinderGeometry(tubeR, tubeR, 2.84, 8).rotateZ(Math.PI / 2);
  for (const by of [-0.18, 0.04, 0.24]) {
    const bar = new THREE.Mesh(barXGeo, mats.armorDark);
    bar.position.set(0, by, -0.22);
    bustle.add(bar);
  }
  const barZGeo = new THREE.CylinderGeometry(tubeR, tubeR, 0.46, 8).rotateX(Math.PI / 2);
  for (const bx of [-1.42, -0.82, 0, 0.82, 1.42]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(tubeR, tubeR, 0.46, 8), mats.armorDark);
    post.position.set(bx, 0.03, -0.22);
    bustle.add(post);

    const railBot = new THREE.Mesh(barZGeo, mats.armorDark);
    railBot.position.set(bx, -0.18, 0.0);
    const railTop = new THREE.Mesh(barZGeo, mats.armorDark);
    railTop.position.set(bx, 0.24, 0.0);
    bustle.add(railBot, railTop);
  }
  // Bottom steel rack floor slats
  const slatFloorGeo = new THREE.BoxGeometry(2.82, 0.018, 0.08);
  for (const sz of [-0.16, -0.02, 0.12]) {
    const sf = new THREE.Mesh(slatFloorGeo, mats.darkSteel);
    sf.position.set(0, -0.19, sz);
    bustle.add(sf);
  }
  // Stowed tactical packs, jerry cans & spare ammo boxes inside rack
  const pack1 = new THREE.Mesh(makeBeveledBox(0.68, 0.28, 0.34, 0.025, 2), mats.armorDark);
  pack1.position.set(-0.84, -0.02, -0.02);
  const pack2 = new THREE.Mesh(makeBeveledBox(0.56, 0.32, 0.32, 0.025, 2), mats.rubber);
  pack2.position.set(0.0, 0.0, -0.02);
  const pack3 = new THREE.Mesh(makeBeveledBox(0.42, 0.34, 0.28, 0.016, 2), mats.armor);
  pack3.position.set(0.76, 0.01, -0.02);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.96, 14).rotateZ(Math.PI / 2), mats.armorDark);
  roll.position.set(0.45, 0.18, -0.06);
  bustle.add(pack1, pack2, pack3, roll);
  turretPivot.add(bustle);

  // 12. Twin Coiled-Spring Whip Antennas (Antenna_R_Pivot & Antenna_L_Pivot)
  const buildAntenna = (name: string, x: number, z: number): THREE.Group => {
    const piv = new THREE.Group();
    piv.name = name;
    piv.position.set(x, 0.78, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.058, 0.14, 18), mats.darkSteel);
    base.position.y = 0.07;

    // Actual coiled steel spring helix around base mount
    const helixPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 48; k++) {
      const f = k / 48;
      const a = f * Math.PI * 10;
      helixPts.push(new THREE.Vector3(Math.cos(a) * 0.026, 0.13 + f * 0.16, Math.sin(a) * 0.026));
    }
    const springCurve = new THREE.CatmullRomCurve3(helixPts);
    const spring = new THREE.Mesh(new THREE.TubeGeometry(springCurve, 64, 0.006, 8, false), mats.darkSteel);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.012, 1.55, 10), mats.darkSteel);
    mast.position.y = 1.06;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), mats.rubber);
    tip.position.y = 1.84;
    piv.add(base, spring, mast, tip);
    return piv;
  };

  const antennaRPivot = buildAntenna('Antenna_R_Pivot', 1.18, -1.98);
  const antennaLPivot = buildAntenna('Antenna_L_Pivot', -1.18, -1.98);
  turretPivot.add(antennaRPivot, antennaLPivot);

  return {
    turretPivot,
    cannonPivot,
    commanderHatchPivot,
    loaderHatchPivot,
    antennaRPivot,
    antennaLPivot,
  };
}
