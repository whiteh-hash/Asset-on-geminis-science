import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finalizePBRGeometry } from '../geometryUtils';
import { APACHE } from './apacheDimensions';

export interface ApacheMechanicalMaterials {
  olive: THREE.MeshStandardMaterial;
  oliveDark: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  brushedTitanium: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  rotorBlade: THREE.MeshStandardMaterial;
  opticsBlue: THREE.MeshStandardMaterial;
  opticsAmber: THREE.MeshStandardMaterial;
  hazardYellow: THREE.MeshStandardMaterial;
  inertBlue: THREE.MeshStandardMaterial;
}

export interface ApacheMechanicalResult {
  mechanicalGroup: THREE.Group;
  mainRotorPivot: THREE.Group;
  tailRotorPivot: THREE.Group;
  sensorTurretPivot: THREE.Group;
  cannonYawPivot: THREE.Group;
  cannonPitchPivot: THREE.Group;
  landingGearRPivot: THREE.Group;
  landingGearLPivot: THREE.Group;
  tailGearPivot: THREE.Group;
  weaponsR: THREE.Group;
  weaponsL: THREE.Group;
}

function makeBeveledBox(w: number, h: number, d: number, bevel = 0.014, segs = 2): THREE.BufferGeometry {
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

function createRibbedTireGeometry(radius: number, halfWidth: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(radius * 0.48, -halfWidth * 0.85),
    new THREE.Vector2(radius * 0.78, -halfWidth),
    new THREE.Vector2(radius * 0.96, -halfWidth * 0.92),
    new THREE.Vector2(radius, -halfWidth * 0.56),
    new THREE.Vector2(radius * 0.985, -halfWidth * 0.44),
    new THREE.Vector2(radius, -halfWidth * 0.32),
    new THREE.Vector2(radius, halfWidth * 0.32),
    new THREE.Vector2(radius * 0.985, halfWidth * 0.44),
    new THREE.Vector2(radius, halfWidth * 0.56),
    new THREE.Vector2(radius * 0.96, halfWidth * 0.92),
    new THREE.Vector2(radius * 0.78, halfWidth),
    new THREE.Vector2(radius * 0.48, halfWidth * 0.85),
  ];
  const geo = new THREE.LatheGeometry(pts, 72);
  geo.rotateZ(Math.PI / 2);
  return finalizePBRGeometry(geo);
}

function createAirfoilBladeGeometry(length: number, chord: number, thickness: number): THREE.BufferGeometry {
  // Asymmetric cambered airfoil section extruded cleanly along +X span with swept tip taper
  const shape = new THREE.Shape();
  const c = chord;
  const t = thickness;
  shape.moveTo(-c * 0.45, 0);
  shape.bezierCurveTo(-c * 0.42, t * 0.62, -c * 0.05, t * 0.72, c * 0.55, 0);
  shape.bezierCurveTo(-c * 0.05, -t * 0.32, -c * 0.42, -t * 0.38, -c * 0.45, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    steps: 28,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 4,
  });
  // Orient span along +X, chord along Z, thickness along Y
  geo.rotateY(Math.PI / 2);
  // Subtle Apache swept tip taper on outer 14%
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    if (x > length * 0.86) {
      const f = (x - length * 0.86) / (length * 0.14);
      pos.setZ(i, pos.getZ(i) * (1 - f * 0.24) - f * 0.18);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return finalizePBRGeometry(geo);
}

function createHellfireMissile(mats: ApacheMechanicalMaterials): THREE.Group {
  const m = new THREE.Group();
  const bodyPts = [
    new THREE.Vector2(0.001, 0.84),
    new THREE.Vector2(0.055, 0.80),
    new THREE.Vector2(0.088, 0.64),
    new THREE.Vector2(0.088, -0.78),
    new THREE.Vector2(0.068, -0.82),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 40);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, mats.darkMetal);
  m.add(body);

  // Optical seeker nose dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 16), mats.opticsBlue);
  dome.position.z = 0.80;
  m.add(dome);

  // Live yellow HE band + forward yellow laser band
  const yBand = new THREE.Mesh(new THREE.CylinderGeometry(0.090, 0.090, 0.085, 32).rotateX(Math.PI / 2), mats.hazardYellow);
  yBand.position.z = 0.34;
  const bBand = new THREE.Mesh(new THREE.CylinderGeometry(0.090, 0.090, 0.055, 32).rotateX(Math.PI / 2), mats.hazardYellow);
  bBand.position.z = 0.12;
  m.add(yBand, bBand);

  // Cruciform rear steering fins & small forward strakes
  const finGeo = makeBeveledBox(0.32, 0.012, 0.24, 0.003, 2);
  for (const ang of [0, Math.PI / 2]) {
    const f = new THREE.Mesh(finGeo, mats.darkMetal);
    f.position.z = -0.64;
    f.rotation.z = ang + Math.PI / 4;
    m.add(f);
  }
  return m;
}

function createHydraRocketPod(mats: ApacheMechanicalMaterials): THREE.Group {
  const pod = new THREE.Group();
  pod.name = 'M261_Hydra_19Tube_Pod';

  // Outer cylindrical aluminum tube shell
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 1.56, 48).rotateX(Math.PI / 2), mats.olive);
  outer.castShadow = true;
  pod.add(outer);

  // Chamfered front bezel ring
  const frontRing = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.024, 18, 48), mats.oliveDark);
  frontRing.position.z = 0.78;
  pod.add(frontRing);

  // Dark recessed face plate behind launch tubes
  const facePlate = new THREE.Mesh(new THREE.CircleGeometry(0.195, 40), mats.darkMetal);
  facePlate.position.z = 0.74;
  pod.add(facePlate);

  // Real 19-tube honeycomb launch rings (1 center + 6 inner ring + 12 outer ring!)
  const tubeCoords: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    tubeCoords.push([Math.cos(a) * 0.072, Math.sin(a) * 0.072]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    tubeCoords.push([Math.cos(a) * 0.145, Math.sin(a) * 0.145]);
  }
  const tubeGeo = new THREE.CylinderGeometry(0.029, 0.029, 0.10, 22).rotateX(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(0.030, 0.005, 12, 22);
  const parts: THREE.BufferGeometry[] = [];
  for (const [tx, ty] of tubeCoords) {
    const t = tubeGeo.clone();
    t.translate(tx, ty, 0.745);
    parts.push(t.toNonIndexed());
    const r = rimGeo.clone();
    r.translate(tx, ty, 0.79);
    parts.push(r.toNonIndexed());
  }
  const mergedFace = finalizePBRGeometry(mergeGeometries(parts, false)!);
  parts.forEach((p) => p.dispose());
  tubeGeo.dispose();
  rimGeo.dispose();

  const tubesMesh = new THREE.Mesh(mergedFace, mats.brushedTitanium);
  pod.add(tubesMesh);

  // Rear aerodynamic exhaust cone fairing
  const rearRing = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.18, 0.18, 32).rotateX(Math.PI / 2), mats.oliveDark);
  rearRing.position.z = -0.84;
  pod.add(rearRing);

  return pod;
}

export function buildApacheRotorsAndGear(mats: ApacheMechanicalMaterials): ApacheMechanicalResult {
  const mechanicalGroup = new THREE.Group();
  mechanicalGroup.name = 'Apache_Mechanical_Systems';

  // ---------------------------------------------------------------------------
  // 1. Main Rotor Mast, Static Swashplate & Mast-Mounted AN/APG-78 Longbow Radar
  // ---------------------------------------------------------------------------
  const staticMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.19, 1.48, 28),
    mats.darkMetal,
  );
  staticMast.name = 'Main_Rotor_Mast_Column';
  staticMast.position.set(0, 3.24, APACHE.mastZ);
  staticMast.castShadow = true;
  mechanicalGroup.add(staticMast);

  // Static swashplate collar & hydraulic actuator linkage housing
  const swashLower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.12, 32), mats.darkMetal);
  swashLower.position.set(0, 3.12, APACHE.mastZ);
  mechanicalGroup.add(swashLower);

  // Iconic AN/APG-78 Longbow Fire-Control Radar ("Cheese Wheel" dome atop rotor mast)
  const longbowPts = [
    new THREE.Vector2(0.12, -0.22),
    new THREE.Vector2(0.56, -0.21),
    new THREE.Vector2(0.71, -0.10),
    new THREE.Vector2(0.72, 0.04),
    new THREE.Vector2(0.68, 0.14),
    new THREE.Vector2(0.54, 0.21),
    new THREE.Vector2(0.01, 0.22),
  ];
  const longbowGeo = new THREE.LatheGeometry(longbowPts, 72);
  finalizePBRGeometry(longbowGeo);
  const longbow = new THREE.Mesh(longbowGeo, mats.oliveDark);
  longbow.name = 'Longbow_AN_APG78_Radar';
  longbow.position.set(0, APACHE.longbowY, APACHE.mastZ);
  longbow.castShadow = true;
  longbow.receiveShadow = true;
  mechanicalGroup.add(longbow);

  // Equatorial seam flange & 24 mounting fasteners around Longbow radome
  const lbFlange = new THREE.Mesh(new THREE.TorusGeometry(0.718, 0.012, 10, 64).rotateX(Math.PI / 2), mats.darkMetal);
  lbFlange.position.set(0, APACHE.longbowY + 0.02, APACHE.mastZ);
  mechanicalGroup.add(lbFlange);
  for (let b = 0; b < 24; b++) {
    const a = (b / 24) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.025, 6), mats.brushedTitanium);
    bolt.position.set(Math.cos(a) * 0.56, APACHE.longbowY - 0.215, APACHE.mastZ + Math.sin(a) * 0.56);
    mechanicalGroup.add(bolt);
  }

  const longbowPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 28), mats.darkMetal);
  longbowPedestal.position.set(0, APACHE.longbowY - 0.34, APACHE.mastZ);
  mechanicalGroup.add(longbowPedestal);

  // ---------------------------------------------------------------------------
  // 2. Articulated 4-Blade Main Rotor (Main_Rotor_Pivot)
  // ---------------------------------------------------------------------------
  const mainRotorPivot = new THREE.Group();
  mainRotorPivot.name = 'Main_Rotor_Pivot';
  mainRotorPivot.position.set(0, APACHE.rotorHubY, APACHE.mastZ);

  const hubCore = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.34, 32), mats.brushedTitanium);
  hubCore.castShadow = true;
  mainRotorPivot.add(hubCore);

  const upperSwash = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 32), mats.darkMetal);
  upperSwash.position.y = -0.34;
  mainRotorPivot.add(upperSwash);

  const mainBladeGeo = createAirfoilBladeGeometry(APACHE.rotorRadius - 0.95, APACHE.rotorChord, 0.078);

  for (let i = 0; i < 4; i++) {
    const yaw = (i / 4) * Math.PI * 2;
    const armGrp = new THREE.Group();
    armGrp.rotation.y = yaw;

    // Articulated elastomeric blade grip housing + pitch horn + twin dampers + bolts
    const grip = new THREE.Mesh(makeBeveledBox(0.92, 0.20, 0.32, 0.018, 2), mats.darkMetal);
    grip.position.set(0.68, 0, 0);
    grip.castShadow = true;

    const cuff = new THREE.Mesh(makeBeveledBox(0.36, 0.14, 0.46, 0.016, 2), mats.brushedTitanium);
    cuff.position.set(1.08, 0, 0);

    // Lead-lag elastomeric dampers & vertical pitch control rod
    const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.42, 14).rotateZ(Math.PI / 2), mats.darkMetal);
    damper.position.set(0.72, 0.02, 0.20);
    const pitchRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10), mats.brushedTitanium);
    pitchRod.position.set(0.58, -0.22, -0.18);

    // 4 large titanium retention bolts
    for (const bx of [0.98, 1.16]) {
      for (const bz of [-0.14, 0.14]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.19, 8), mats.brushedTitanium);
        bolt.position.set(bx, 0, bz);
        armGrp.add(bolt);
      }
    }

    const blade = new THREE.Mesh(mainBladeGeo, mats.rotorBlade);
    blade.name = `Main_Rotor_Blade_${i}`;
    blade.position.set(0.96, 0, 0);
    // Subtle realistic collective pitch & slight droop at rest
    blade.rotation.x = 0.09;
    blade.rotation.z = -0.025;
    blade.castShadow = true;
    blade.receiveShadow = true;

    armGrp.add(grip, cuff, damper, pitchRod, blade);
    mainRotorPivot.add(armGrp);
  }
  mechanicalGroup.add(mainRotorPivot);

  // ---------------------------------------------------------------------------
  // 3. Signature X-Configuration 4-Blade Tail Rotor (60°/120° scissor spacing!)
  // ---------------------------------------------------------------------------
  const tailRotorPivot = new THREE.Group();
  tailRotorPivot.name = 'Tail_Rotor_Pivot';
  tailRotorPivot.position.set(APACHE.tailRotorX, APACHE.tailRotorY, APACHE.tailRotorZ);

  const trHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 24).rotateZ(Math.PI / 2), mats.brushedTitanium);
  trHub.castShadow = true;
  tailRotorPivot.add(trHub);

  const tailBladeGeo = createAirfoilBladeGeometry(APACHE.tailRotorRadius - 0.18, APACHE.tailRotorChord, 0.036);
  // Dual stacked rotor planes offset at signature Apache scissor angles (0°, 180°, 60°, 240°)
  const scissorAngles: Array<[number, number]> = [
    [0, -0.06],
    [Math.PI, -0.06],
    [Math.PI / 3, 0.06],
    [Math.PI / 3 + Math.PI, 0.06],
  ];
  scissorAngles.forEach(([ang, xOff], i) => {
    const tGrp = new THREE.Group();
    tGrp.position.x = xOff;
    tGrp.rotation.x = ang;
    // Wrap blade in root holder so span extends radially along +Z from hub rim (0.14m),
    // chord lies upright in the YZ spin plane, and thickness lies along X (thrust axis)!
    const rootPivot = new THREE.Group();
    rootPivot.position.z = 0.14;
    rootPivot.rotation.z = 0.16; // realistic collective blade pitch angle around span axis
    const tb = new THREE.Mesh(tailBladeGeo, mats.rotorBlade);
    tb.name = `Tail_Rotor_Blade_${i}`;
    // tailBladeGeo has span=+X, chord=Z, thickness=Y -> rotateX(+PI/2) then rotateY(-PI/2) maps span->+Z, chord->-Y, thickness->-X!
    tb.rotation.order = 'YXZ';
    tb.rotation.y = -Math.PI / 2;
    tb.rotation.x = Math.PI / 2;
    tb.castShadow = true;
    rootPivot.add(tb);
    tGrp.add(rootPivot);
    tailRotorPivot.add(tGrp);
  });
  mechanicalGroup.add(tailRotorPivot);

  // ---------------------------------------------------------------------------
  // 4. Front TADS/PNVS Dual Electro-Optical Sensor Turret (Sensor_Turret_Pivot)
  // ---------------------------------------------------------------------------
  const sensorTurretPivot = new THREE.Group();
  sensorTurretPivot.name = 'Sensor_Turret_Pivot';
  sensorTurretPivot.position.set(0, APACHE.tadsY, APACHE.tadsZ);

  // Twin armored rounded TADS barrels side by side matching reference photo!
  const tadsPodL = new THREE.Mesh(makeBeveledBox(0.42, 0.46, 0.62, 0.055, 4), mats.olive);
  tadsPodL.position.set(-0.22, 0, -0.08);
  tadsPodL.castShadow = true;
  const tadsPodR = new THREE.Mesh(makeBeveledBox(0.42, 0.46, 0.62, 0.055, 4), mats.olive);
  tadsPodR.position.set(0.22, 0, -0.08);
  tadsPodR.castShadow = true;
  const tadsBridge = new THREE.Mesh(makeBeveledBox(0.48, 0.36, 0.48, 0.025, 2), mats.oliveDark);
  tadsBridge.position.set(0, 0.02, -0.18);
  sensorTurretPivot.add(tadsPodL, tadsPodR, tadsBridge);

  // Dark recessed optical housings + glowing iridescent FLIR/TV lenses
  const eyeConfigs: Array<[number, number, number, THREE.MeshStandardMaterial]> = [
    [-0.22, 0.0, 0.13, mats.opticsBlue],
    [0.22, 0.09, 0.085, mats.opticsBlue],
    [0.22, -0.09, 0.075, mats.opticsAmber],
  ];
  for (const [ex, ey, rad, mat] of eyeConfigs) {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.025, rad + 0.032, 0.09, 24).rotateX(Math.PI / 2), mats.darkMetal);
    shroud.position.set(ex, ey, 0.21);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(rad, 20, 14), mat);
    lens.scale.set(1, 1, 0.35);
    lens.position.set(ex, ey, 0.245);
    sensorTurretPivot.add(shroud, lens);
  }

  // Upper PNVS (Pilot Night Vision Sensor) cylindrical turret dome above TADS
  const pnvsMount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.28, 22), mats.oliveDark);
  pnvsMount.position.set(0, 0.44, -0.22);
  const pnvsCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 26), mats.olive);
  pnvsCap.position.set(0, 0.56, -0.22);
  const pnvsEye = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 20).rotateX(Math.PI / 2), mats.opticsAmber);
  pnvsEye.position.set(0, 0.44, -0.06);
  sensorTurretPivot.add(pnvsMount, pnvsCap, pnvsEye);
  mechanicalGroup.add(sensorTurretPivot);

  // ---------------------------------------------------------------------------
  // 5. Under-Nose M230 30mm Chain Gun (Cannon_Yaw_Pivot -> Cannon_Pitch_Pivot)
  // ---------------------------------------------------------------------------
  const cannonYawPivot = new THREE.Group();
  cannonYawPivot.name = 'Cannon_Yaw_Pivot';
  cannonYawPivot.position.set(0, APACHE.cannonPivotY, APACHE.cannonPivotZ);

  const yokeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.16, 24), mats.darkMetal);
  yokeRing.position.y = 0.08;
  cannonYawPivot.add(yokeRing);

  const cannonPitchPivot = new THREE.Group();
  cannonPitchPivot.name = 'Cannon_Pitch_Pivot';
  cannonPitchPivot.position.set(0, -0.18, 0.08);

  const receiver = new THREE.Mesh(makeBeveledBox(0.26, 0.24, 0.72, 0.016, 2), mats.darkMetal);
  receiver.position.set(0, 0, -0.05);
  receiver.castShadow = true;

  // Dual side hydraulic elevation arms
  for (const sx of [-0.19, 0.19]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.36, 12), mats.brushedTitanium);
    strut.position.set(sx, 0.16, -0.04);
    cannonPitchPivot.add(strut);
  }

  // Stepped 30mm M230 barrel with perforated cooling sleeve ribs, ammo feed chute & flash hider
  const barrelShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.62, 24).rotateX(Math.PI / 2), mats.darkMetal);
  barrelShroud.position.set(0, 0, 0.60);
  for (let r = 0; r < 6; r++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 8, 20), mats.brushedTitanium);
    ring.position.set(0, 0, 0.36 + r * 0.095);
    cannonPitchPivot.add(ring);
  }
  const chuteCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.16, -0.28),
    new THREE.Vector3(-0.22, 0.06, -0.18),
    new THREE.Vector3(-0.15, 0.02, -0.04),
  ]);
  cannonPitchPivot.add(new THREE.Mesh(new THREE.TubeGeometry(chuteCurve, 18, 0.036, 10, false), mats.darkMetal));

  const barrelTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, 1.05, 24).rotateX(Math.PI / 2), mats.brushedTitanium);
  barrelTube.position.set(0, 0, 1.38);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.14, 24).rotateX(Math.PI / 2), mats.darkMetal);
  muzzle.position.set(0, 0, 1.92);

  cannonPitchPivot.add(receiver, barrelShroud, barrelTube, muzzle);
  cannonYawPivot.add(cannonPitchPivot);
  mechanicalGroup.add(cannonYawPivot);

  // ---------------------------------------------------------------------------
  // 6. External Underwing Weapons (Quad Hellfire Racks + 19-Tube Hydra Pods)
  // ---------------------------------------------------------------------------
  const buildSideWeapons = (side: 1 | -1): THREE.Group => {
    const wGrp = new THREE.Group();
    wGrp.name = side === 1 ? 'Wing_Weapons_R' : 'Wing_Weapons_L';

    // Inner pylon: Quad AGM-114 Hellfire M299 launcher rack
    const rack = new THREE.Group();
    rack.position.set(side * APACHE.pylonInnerX, APACHE.wingY - 0.56, APACHE.wingZ + 0.12);
    const beam = new THREE.Mesh(makeBeveledBox(0.32, 0.36, 1.02, 0.016, 2), mats.oliveDark);
    rack.add(beam);
    const offsets: Array<[number, number]> = [
      [-0.22, 0.16],
      [0.22, 0.16],
      [-0.22, -0.16],
      [0.22, -0.16],
    ];
    for (const [ox, oy] of offsets) {
      const m = createHellfireMissile(mats);
      m.position.set(ox, oy, 0.08);
      rack.add(m);
    }
    wGrp.add(rack);

    // Outer pylon: 19-Tube M261 Hydra 70 Rocket Pod
    const pod = createHydraRocketPod(mats);
    pod.position.set(side * APACHE.pylonOuterX, APACHE.wingY - 0.56, APACHE.wingZ + 0.16);
    wGrp.add(pod);

    return wGrp;
  };

  const weaponsR = buildSideWeapons(1);
  const weaponsL = buildSideWeapons(-1);
  mechanicalGroup.add(weaponsR, weaponsL);

  // ---------------------------------------------------------------------------
  // 7. Full Tailwheel Landing Gear (resting strictly at y = 0.000!)
  // ---------------------------------------------------------------------------
  const mainTireGeo = createRibbedTireGeometry(APACHE.mainWheelRadius, 0.155);
  const mainRimGeo = new THREE.CylinderGeometry(APACHE.mainWheelRadius * 0.50, APACHE.mainWheelRadius * 0.50, 0.24, 24).rotateZ(Math.PI / 2);

  const buildMainGear = (side: 1 | -1): THREE.Group => {
    const sfx = side === 1 ? 'R' : 'L';
    const piv = new THREE.Group();
    piv.name = `Landing_Gear_${sfx}_Pivot`;
    piv.position.set(side * APACHE.mainGearX, APACHE.mainGearPivotY, APACHE.mainGearZ);

    // Wheel sits flush at world y = APACHE.mainWheelRadius (0.36m) -> local y = 0.36 - 1.18 = -0.82m!
    const wheelLocalX = side * 0.36;
    const wheelLocalY = APACHE.mainWheelRadius - APACHE.mainGearPivotY; // -0.82
    const wheelLocalZ = 0.24;

    // Primary angled trailing oleo shock strut (outer fixed olive barrel + collar)
    const upperEnd = new THREE.Vector3(
      wheelLocalX * 0.66,
      wheelLocalY * 0.66,
      -0.18 + (wheelLocalZ + 0.18) * 0.66,
    );
    const strutCurve = new THREE.LineCurve3(new THREE.Vector3(0, 0, -0.18), upperEnd);
    const strutMesh = new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 12, 0.068, 16, false), mats.oliveDark);
    strutMesh.castShadow = true;

    // Diagonal forward drag brace anchored to the fixed upper oleo barrel
    const braceAnchor = new THREE.Vector3(
      wheelLocalX * 0.56,
      wheelLocalY * 0.56,
      -0.18 + (wheelLocalZ + 0.18) * 0.56,
    );
    const braceCurve = new THREE.LineCurve3(new THREE.Vector3(0, -0.05, 0.38), braceAnchor);
    const brace = new THREE.Mesh(new THREE.TubeGeometry(braceCurve, 10, 0.036, 12, false), mats.darkMetal);
    brace.castShadow = true;

    // Oleo seal collar ring at the bottom of the fixed outer barrel
    const barrelDir = new THREE.Vector3().subVectors(upperEnd, new THREE.Vector3(0, 0, -0.18)).normalize();
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.076, 0.06, 16), mats.darkMetal);
    collar.position.copy(upperEnd);
    collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), barrelDir);

    // Lower chrome hydraulic oleo piston sleeve + wheel inside telescoping shock pivot (FIXED GEAR!)
    const shockPivot = new THREE.Group();
    shockPivot.name = `Main_Shock_${sfx}_Pivot`;

    const pistonStart = new THREE.Vector3(
      wheelLocalX * 0.44,
      wheelLocalY * 0.44,
      -0.18 + (wheelLocalZ + 0.18) * 0.44,
    );
    const pistonCurve = new THREE.LineCurve3(
      pistonStart,
      new THREE.Vector3(wheelLocalX, wheelLocalY + 0.04, wheelLocalZ),
    );
    const piston = new THREE.Mesh(new THREE.TubeGeometry(pistonCurve, 8, 0.044, 14, false), mats.brushedTitanium);

    // Wheel assembly (ribbed tire + alloy hub + center grease cap)
    const wheelGrp = new THREE.Group();
    wheelGrp.position.set(wheelLocalX, wheelLocalY, wheelLocalZ);
    const tire = new THREE.Mesh(mainTireGeo, mats.rubber);
    tire.castShadow = true;
    tire.receiveShadow = true;
    const rim = new THREE.Mesh(mainRimGeo, mats.oliveDark);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.28, 16).rotateZ(Math.PI / 2), mats.brushedTitanium);
    wheelGrp.add(tire, rim, cap);

    shockPivot.add(piston, wheelGrp);
    piv.add(strutMesh, brace, collar, shockPivot);
    return piv;
  };

  const landingGearRPivot = buildMainGear(1);
  const landingGearLPivot = buildMainGear(-1);
  mechanicalGroup.add(landingGearRPivot, landingGearLPivot);

  // Rear swiveling fixed tailwheel resting strictly at y = 0.000!
  const tailGearPivot = new THREE.Group();
  tailGearPivot.name = 'Tail_Gear_Pivot';
  tailGearPivot.position.set(0, APACHE.tailGearPivotY, APACHE.tailGearZ);

  const tWheelLocalY = APACHE.tailWheelRadius - APACHE.tailGearPivotY; // 0.165 - 1.10 = -0.935
  const tUpperCurve = new THREE.LineCurve3(new THREE.Vector3(0, 0.45, 0.18), new THREE.Vector3(0, -0.35, -0.02));
  const tUpper = new THREE.Mesh(new THREE.TubeGeometry(tUpperCurve, 10, 0.046, 14, false), mats.darkMetal);
  tUpper.castShadow = true;

  const tailShockPivot = new THREE.Group();
  tailShockPivot.name = 'Tail_Shock_Pivot';
  const tLowerCurve = new THREE.LineCurve3(new THREE.Vector3(0, -0.25, 0.0), new THREE.Vector3(0, tWheelLocalY, -0.14));
  const tLower = new THREE.Mesh(new THREE.TubeGeometry(tLowerCurve, 8, 0.032, 12, false), mats.brushedTitanium);
  const tTire = new THREE.Mesh(createRibbedTireGeometry(APACHE.tailWheelRadius, 0.072), mats.rubber);
  tTire.position.set(0, tWheelLocalY, -0.14);
  tTire.castShadow = true;
  const tRim = new THREE.Mesh(new THREE.CylinderGeometry(APACHE.tailWheelRadius * 0.52, APACHE.tailWheelRadius * 0.52, 0.11, 18).rotateZ(Math.PI / 2), mats.oliveDark);
  tRim.position.set(0, tWheelLocalY, -0.14);

  tailShockPivot.add(tLower, tTire, tRim);
  tailGearPivot.add(tUpper, tailShockPivot);
  mechanicalGroup.add(tailGearPivot);

  return {
    mechanicalGroup,
    mainRotorPivot,
    tailRotorPivot,
    sensorTurretPivot,
    cannonYawPivot,
    cannonPitchPivot,
    landingGearRPivot,
    landingGearLPivot,
    tailGearPivot,
    weaponsR,
    weaponsL,
  };
}
