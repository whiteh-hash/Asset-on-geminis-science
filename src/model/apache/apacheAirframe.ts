import * as THREE from 'three';
import { finalizePBRGeometry } from '../geometryUtils';
import { APACHE } from './apacheDimensions';

export interface ApacheAirframeMaterials {
  olive: THREE.MeshStandardMaterial;
  oliveDark: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  grille: THREE.MeshStandardMaterial;
  canopyGlass: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
  interiorDark: THREE.MeshStandardMaterial;
  mfdScreen: THREE.MeshStandardMaterial;
  navRed: THREE.MeshStandardMaterial;
  navGreen: THREE.MeshStandardMaterial;
  navWhite: THREE.MeshStandardMaterial;
  decalSide: THREE.MeshBasicMaterial;
  decalTail: THREE.MeshBasicMaterial;
}

export interface ApacheAirframeResult {
  group: THREE.Group;
  doorCpgPivot: THREE.Group;
  doorPilotPivot: THREE.Group;
  wingFlapRPivot: THREE.Group;
  wingFlapLPivot: THREE.Group;
}

function makeBeveledBox(w: number, h: number, d: number, bevel = 0.018, segs = 3): THREE.BufferGeometry {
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
  bevelSize = 0.024,
  bevelThickness = 0.024,
  bevelSegments = 3,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pointsZY[0][0], pointsZY[0][1]);
  for (let i = 1; i < pointsZY.length; i++) shape.lineTo(pointsZY[i][0], pointsZY[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, widthX - bevelThickness * 2),
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
  });
  geo.translate(0, 0, -(widthX - bevelThickness * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  return finalizePBRGeometry(geo);
}

function createStrutBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  radialSegs = 10,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegs);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return finalizePBRGeometry(geo);
}

export function buildApacheAirframe(mats: ApacheAirframeMaterials): ApacheAirframeResult {
  const group = new THREE.Group();
  group.name = 'Apache_Airframe';

  // ---------------------------------------------------------------------------
  // 1. Core Lower Fuselage Hull & Transmission Doghouse Spine
  // ---------------------------------------------------------------------------
  const hullProfile: Array<[number, number]> = [
    [4.28, 1.38], // nose bulkhead under TADS mount
    [3.88, 1.12], // lower nose bevel
    [-2.10, 1.08], // main armored belly
    [-3.12, 1.56], // transition to tail boom underside
    [-3.12, 2.38], // upper tail boom bulkhead
    [-2.05, 2.74], // rear transmission/APU spine
    [0.95, 2.74], // rotor mast deck top
    [1.35, 2.94], // tall pilot canopy rear brow
    [1.56, 2.38], // sill behind pilot seat
    [4.12, 1.88], // nose deck sill in front of CPG
  ];
  const hullGeo = createExtrudedProfileX(hullProfile, 1.34, 0.032, 0.032, 5);
  const hullMesh = new THREE.Mesh(hullGeo, mats.olive);
  hullMesh.name = 'Fuselage_Core_Hull';
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Heavy lower nose chin armor cheek fairing around gun pivot
  const chinArmor = new THREE.Mesh(makeBeveledBox(1.18, 0.34, 1.85, 0.025, 4), mats.oliveDark);
  chinArmor.position.set(0, 1.16, 3.12);
  chinArmor.castShadow = true;
  group.add(chinArmor);

  // Upper rotor mast transmission fairing collar
  const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 0.34, 40), mats.oliveDark);
  mastBase.position.set(0, APACHE.mastBaseY + 0.12, APACHE.mastZ);
  mastBase.castShadow = true;
  group.add(mastBase);

  // ---------------------------------------------------------------------------
  // 2. Signature Boxy EFAB Side Avionics Sponsons (left & right cheeks)
  // ---------------------------------------------------------------------------
  const efabProfile: Array<[number, number]> = [
    [3.52, 1.24],
    [3.24, 1.72],
    [2.15, 1.96],
    [-1.42, 1.96],
    [-2.08, 1.56],
    [-1.92, 1.12],
    [3.12, 1.12],
  ];
  const efabGeo = createExtrudedProfileX(efabProfile, 0.56, 0.026, 0.026, 4);
  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const efab = new THREE.Mesh(efabGeo, mats.olive);
    efab.name = `EFAB_Sponson_${sfx}`;
    efab.position.x = side * 0.84;
    efab.castShadow = true;
    efab.receiveShadow = true;
    group.add(efab);

    // Recessed cooling grilles & avionics access hatches with 3D angled louver slats
    for (const [gz, gy, gw, gh] of [
      [2.68, 1.48, 0.34, 0.22],
      [1.82, 1.52, 0.24, 0.36],
      [0.95, 1.50, 0.28, 0.42],
      [-0.65, 1.50, 0.36, 0.28],
    ]) {
      const bezel = new THREE.Mesh(makeBeveledBox(0.035, gh + 0.04, gw + 0.04, 0.006, 2), mats.oliveDark);
      bezel.position.set(side * 1.12, gy, gz);
      const gr = new THREE.Mesh(new THREE.BoxGeometry(0.025, gh, gw), mats.grille);
      gr.position.set(side * 1.132, gy, gz);
      group.add(bezel, gr);
      for (let ls = 0; ls < 5; ls++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, gw - 0.03), mats.darkMetal);
        slat.position.set(side * 1.14, gy - gh * 0.36 + (ls / 4) * gh * 0.72, gz);
        group.add(slat);
      }
    }

    // Double row of crisp structural rivets along EFAB upper & lower panel seams
    const rivetGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.022, 6).rotateZ(Math.PI / 2);
    for (let k = 0; k < 22; k++) {
      const rz = -1.6 + k * 0.22;
      const rTop = new THREE.Mesh(rivetGeo, mats.darkMetal);
      rTop.position.set(side * 1.125, 1.88, rz);
      const rBot = new THREE.Mesh(rivetGeo, mats.darkMetal);
      rBot.position.set(side * 1.125, 1.19, rz);
      group.add(rTop, rBot);
    }

    // Side fuselage "AH-64E" stencil decal plate
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.28), mats.decalSide);
    decal.position.set(side * 1.126, 1.66, 2.28);
    decal.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
    group.add(decal);

    // Lower forward wire-strike cutter blade
    const cutterTop = new THREE.Mesh(makeBeveledBox(0.018, 0.34, 0.08, 0.004, 1), mats.darkMetal);
    cutterTop.position.set(side * 0.0, 3.04, 1.48);
    cutterTop.rotation.x = -0.35;
    if (side === 1) group.add(cutterTop);
  }
  // Lower belly wire-strike cutter
  const cutterBot = new THREE.Mesh(makeBeveledBox(0.018, 0.28, 0.08, 0.004, 1), mats.darkMetal);
  cutterBot.position.set(0, 0.94, 3.45);
  cutterBot.rotation.x = 0.42;
  group.add(cutterBot);

  // ---------------------------------------------------------------------------
  // 3. Stepped Tandem Cockpit Interior (Front CPG + Raised Rear Pilot)
  // ---------------------------------------------------------------------------
  const cockpit = new THREE.Group();
  cockpit.name = 'Tandem_Cockpit_Interior';

  // Dark cockpit tub liner
  const tubFloor = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.06, 2.55), mats.interiorDark);
  tubFloor.position.set(0, 1.62, 2.58);
  cockpit.add(tubFloor);

  // Inter-cockpit blast shield divider between CPG and Pilot
  const divider = new THREE.Mesh(makeBeveledBox(1.02, 0.48, 0.06, 0.01, 1), mats.interiorDark);
  divider.position.set(0, 2.15, 2.38);
  divider.rotation.x = -0.22;
  cockpit.add(divider);

  const buildSeatAndControls = (zSeat: number, yBase: number, label: string, isFrontCpg: boolean) => {
    const sGrp = new THREE.Group();
    sGrp.name = label;
    sGrp.position.set(0, yBase, zSeat);

    const pan = new THREE.Mesh(makeBeveledBox(0.46, 0.08, 0.44, 0.014, 2), mats.rubber);
    pan.position.set(0, 0.14, 0);
    const back = new THREE.Mesh(makeBeveledBox(0.44, 0.58, 0.09, 0.014, 2), mats.rubber);
    back.position.set(0, 0.42, -0.21);
    back.rotation.x = -0.18;
    const head = new THREE.Mesh(makeBeveledBox(0.26, 0.16, 0.08, 0.012, 2), mats.interiorDark);
    head.position.set(0, 0.76, -0.26);
    // Armored side Kevlar wing bolsters
    for (const bx of [-0.24, 0.24]) {
      const bolster = new THREE.Mesh(makeBeveledBox(0.05, 0.52, 0.22, 0.008, 1), mats.interiorDark);
      bolster.position.set(bx, 0.40, -0.12);
      sGrp.add(bolster);
    }

    // Instrument dashboard + dual glowing MFDs tucked cleanly inside sloped canopy envelope
    const dashZ = isFrontCpg ? 0.36 : 0.48;
    const dashY = isFrontCpg ? 0.38 : 0.44;
    const dashW = isFrontCpg ? 0.76 : 0.82;
    const dash = new THREE.Mesh(makeBeveledBox(dashW, 0.24, 0.20, 0.012, 2), mats.interiorDark);
    dash.position.set(0, dashY, dashZ);
    dash.rotation.x = -0.32;
    for (const mx of [-0.19, 0.19]) {
      const mfd = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.16), mats.mfdScreen);
      mfd.position.set(mx, dashY, dashZ - 0.105);
      mfd.rotation.x = -0.32;
      mfd.rotation.y = Math.PI;
      sGrp.add(mfd);
    }

    // Side avionics consoles & rudder pedals differentiating CPG vs Pilot stations
    for (const sx of [-0.34, 0.34]) {
      const console = new THREE.Mesh(makeBeveledBox(0.14, 0.16, 0.52, 0.008, 1), mats.interiorDark);
      console.position.set(sx, 0.18, 0.08);
      sGrp.add(console);
    }
    if (isFrontCpg) {
      // CPG TEDAC optical targeting handgrips mounted at center console
      const tedac = new THREE.Mesh(makeBeveledBox(0.18, 0.12, 0.14, 0.008, 1), mats.darkMetal);
      tedac.position.set(0, 0.36, 0.22);
      sGrp.add(tedac);
    } else {
      // Rear Pilot armored glare shield brow
      const brow = new THREE.Mesh(makeBeveledBox(0.84, 0.04, 0.24, 0.008, 1), mats.darkMetal);
      brow.position.set(0, dashY + 0.12, dashZ + 0.02);
      sGrp.add(brow);
    }

    // Cyclic control stick
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.32, 8), mats.darkMetal);
    stick.position.set(0, 0.25, 0.20);
    stick.rotation.x = -0.18;
    const grip = new THREE.Mesh(makeBeveledBox(0.045, 0.08, 0.055, 0.008, 1), mats.rubber);
    grip.position.set(0, 0.40, 0.17);

    // Collective lever (port side)
    const coll = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.36, 8).rotateX(Math.PI / 2), mats.darkMetal);
    coll.position.set(-0.31, 0.24, 0.12);
    coll.rotation.x = -0.45;

    sGrp.add(pan, back, head, dash, stick, grip, coll);
    return sGrp;
  };

  cockpit.add(buildSeatAndControls(2.76, 1.56, 'CPG_Front_Station', true));
  cockpit.add(buildSeatAndControls(1.88, 1.92, 'Pilot_Rear_Station', false));
  group.add(cockpit);

  // ---------------------------------------------------------------------------
  // 4. Faceted Flat-Pane Armored Canopy Frame & Transparent Glass + Articulated Doors
  // ---------------------------------------------------------------------------
  const canopyFrame = new THREE.Group();
  canopyFrame.name = 'Canopy_Armored_Frame';

  // Spine roof bars & side diagonal mullions forming iconic flat-faceted Apache greenhouse!
  const pNoseL = new THREE.Vector3(-0.56, 1.88, 3.86);
  const pNoseR = new THREE.Vector3(0.56, 1.88, 3.86);
  const pMidTopL = new THREE.Vector3(-0.46, 2.74, 2.66);
  const pMidTopR = new THREE.Vector3(0.46, 2.74, 2.66);
  const pRearTopL = new THREE.Vector3(-0.52, 2.94, 1.38);
  const pRearTopR = new THREE.Vector3(0.52, 2.94, 1.38);
  const pSillMidL = new THREE.Vector3(-0.62, 1.92, 2.45);
  const pSillMidR = new THREE.Vector3(0.62, 1.92, 2.45);
  const pSillRearL = new THREE.Vector3(-0.64, 2.02, 1.35);
  const pSillRearR = new THREE.Vector3(0.64, 2.02, 1.35);

  const bars: Array<[THREE.Vector3, THREE.Vector3]> = [
    [pNoseL, pMidTopL],
    [pNoseR, pMidTopR],
    [pNoseL, pNoseR],
    [pMidTopL, pMidTopR],
    [pMidTopL, pRearTopL],
    [pMidTopR, pRearTopR],
    [pRearTopL, pRearTopR],
    [pMidTopL, pSillMidL],
    [pMidTopR, pSillMidR],
    [pRearTopL, pSillRearL],
    [pRearTopR, pSillRearR],
    [pNoseL, pSillMidL],
    [pNoseR, pSillMidR],
    [pSillMidL, pSillRearL],
    [pSillMidR, pSillRearR],
  ];
  for (const [a, b] of bars) {
    const m = new THREE.Mesh(createStrutBetween(a, b, 0.036, 10), mats.oliveDark);
    m.castShadow = true;
    canopyFrame.add(m);
  }

  // Windshield wiper arm resting on front pane
  const wiper = new THREE.Mesh(createStrutBetween(new THREE.Vector3(0, 1.90, 3.84), new THREE.Vector3(0.28, 2.34, 3.24), 0.011, 6), mats.darkMetal);
  canopyFrame.add(wiper);

  // Solid armored roof cap above pilot/CPG
  const roofCap = new THREE.Mesh(makeBeveledBox(0.98, 0.07, 1.32, 0.016, 2), mats.olive);
  roofCap.position.set(0, 2.84, 2.02);
  roofCap.rotation.x = -0.15;
  roofCap.castShadow = true;
  canopyFrame.add(roofCap);

  // Helper to build flat transparent quad canopy glass panes
  const addGlassQuad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, parent: THREE.Group, name: string) => {
    const pos = new Float32Array([
      a.x, a.y, a.z,
      b.x, b.y, b.z,
      c.x, c.y, c.z,
      a.x, a.y, a.z,
      c.x, c.y, c.z,
      d.x, d.y, d.z,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mats.canopyGlass);
    mesh.name = name;
    parent.add(mesh);
  };

  // Front armored windshield + right-side fixed panes (clean triangle + quad, zero degenerate faces)
  addGlassQuad(pNoseL, pNoseR, pMidTopR, pMidTopL, canopyFrame, 'Canopy_Windshield_Front');
  {
    const triPos = new Float32Array([
      pNoseR.x, pNoseR.y, pNoseR.z,
      pSillMidR.x, pSillMidR.y, pSillMidR.z,
      pMidTopR.x, pMidTopR.y, pMidTopR.z,
    ]);
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute('position', new THREE.BufferAttribute(triPos, 3));
    triGeo.computeVertexNormals();
    const triMesh = new THREE.Mesh(triGeo, mats.canopyGlass);
    triMesh.name = 'Canopy_Glass_CPG_R';
    canopyFrame.add(triMesh);
  }
  addGlassQuad(pSillMidR, pSillRearR, pRearTopR, pMidTopR, canopyFrame, 'Canopy_Glass_Pilot_R');
  group.add(canopyFrame);

  // Articulated Port-Side Doors — hinges snapped precisely onto canopy port roof rails!
  const doorCpgPivot = new THREE.Group();
  doorCpgPivot.name = 'Cockpit_Door_CPG_Pivot';
  doorCpgPivot.position.set(-0.50, 2.38, 3.16);
  const cpgFrame = new THREE.Mesh(makeBeveledBox(0.042, 0.56, 0.88, 0.01, 2), mats.oliveDark);
  cpgFrame.position.set(-0.045, -0.26, -0.02);
  cpgFrame.rotation.z = -0.16;
  const cpgGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.42), mats.canopyGlass);
  cpgGlass.position.set(-0.068, -0.25, -0.02);
  cpgGlass.rotation.y = -Math.PI / 2;
  cpgGlass.rotation.z = 0.0;
  doorCpgPivot.add(cpgFrame, cpgGlass);
  group.add(doorCpgPivot);

  const doorPilotPivot = new THREE.Group();
  doorPilotPivot.name = 'Cockpit_Door_Pilot_Pivot';
  doorPilotPivot.position.set(-0.49, 2.85, 1.98);
  const pFrame = new THREE.Mesh(makeBeveledBox(0.042, 0.78, 0.96, 0.01, 2), mats.oliveDark);
  pFrame.position.set(-0.065, -0.38, 0);
  pFrame.rotation.z = -0.16;
  const pGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.62), mats.canopyGlass);
  pGlass.position.set(-0.088, -0.36, 0);
  pGlass.rotation.y = -Math.PI / 2;
  doorPilotPivot.add(pFrame, pGlass);
  group.add(doorPilotPivot);

  // ---------------------------------------------------------------------------
  // 5. Dual T700 Turboshaft Engine Nacelles with Recessed Intakes & IR Suppressors
  // ---------------------------------------------------------------------------
  const nacellePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -1.55),
    new THREE.Vector2(0.32, -1.48),
    new THREE.Vector2(0.46, -1.18),
    new THREE.Vector2(0.48, 0.95),
    new THREE.Vector2(0.42, 1.38),
    new THREE.Vector2(0.28, 1.52), // inlet outer lip
    new THREE.Vector2(0.18, 1.48), // recessed intake rim
    new THREE.Vector2(0.16, 1.15), // deep intake throat
  ];
  const nacelleGeo = new THREE.LatheGeometry(nacellePts, 64);
  nacelleGeo.rotateX(Math.PI / 2);
  finalizePBRGeometry(nacelleGeo);

  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const nac = new THREE.Group();
    nac.name = `Engine_Nacelle_${sfx}`;
    nac.position.set(side * APACHE.engineX, APACHE.engineY, APACHE.engineZ);

    const pod = new THREE.Mesh(nacelleGeo, mats.olive);
    pod.scale.set(0.88, 0.94, 1.0);
    pod.castShadow = true;
    pod.receiveShadow = true;
    nac.add(pod);

    // Dark recessed turbine inlet cone & 14 radial compressor fan blades
    const inletCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 24).rotateX(Math.PI / 2), mats.darkMetal);
    inletCone.position.set(0, 0, 1.24);
    nac.add(inletCone);
    for (let fb = 0; fb < 14; fb++) {
      const fa = (fb / 14) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.14, 0.04), mats.darkMetal);
      blade.position.set(Math.cos(fa) * 0.11, Math.sin(fa) * 0.11, 1.18);
      blade.rotation.z = fa;
      blade.rotation.y = 0.35;
      nac.add(blade);
    }

    // External hydraulic fuel/wiring conduit pipe draped along side of nacelle
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.41, 0.10, 0.95),
      new THREE.Vector3(side * 0.44, 0.14, 0.15),
      new THREE.Vector3(side * 0.44, 0.08, -0.65),
      new THREE.Vector3(side * 0.40, 0.0, -1.25),
    ]);
    nac.add(new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 28, 0.016, 10, false), mats.darkMetal));

    // Heavy armored IR-suppressing "Black Hole Ocarina" exhaust box at rear of nacelle
    const exhaust = new THREE.Mesh(makeBeveledBox(0.56, 0.44, 0.88, 0.022, 4), mats.oliveDark);
    exhaust.position.set(side * 0.06, -0.02, -1.42);
    exhaust.castShadow = true;
    nac.add(exhaust);

    // 3D louvered IR exhaust suppressor slats over dark recess
    const exGrille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.62), mats.grille);
    exGrille.position.set(side * 0.34, -0.02, -1.42);
    nac.add(exGrille);
    for (let es = 0; es < 6; es++) {
      const eSlat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.58), mats.darkMetal);
      eSlat.position.set(side * 0.355, -0.13 + es * 0.045, -1.42);
      nac.add(eSlat);
    }

    // Nacelle maintenance clamping bands & latches
    for (const bz of [-0.65, 0.15, 0.78]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.014, 12, 48), mats.oliveDark);
      band.scale.set(0.88, 0.94, 1.0);
      band.position.z = bz;
      nac.add(band);
    }

    // Small dorsal fairing antenna / air data probe on rear nacelle
    const probe = new THREE.Mesh(makeBeveledBox(0.06, 0.26, 0.08, 0.008, 1), mats.darkMetal);
    probe.position.set(side * 0.14, 0.46, -0.95);
    const probeTip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.28, 8).rotateX(Math.PI / 2), mats.darkMetal);
    probeTip.position.set(side * 0.14, 0.56, -0.85);
    nac.add(probe, probeTip);

    group.add(nac);
  }

  // ---------------------------------------------------------------------------
  // 6. Angular Tapered Tail Boom, Stabilator & Tall Swept Vertical Tail Fin
  // ---------------------------------------------------------------------------
  const boomProfile: Array<[number, number]> = [
    [-2.52, 1.48],
    [-2.52, 2.38],
    [-8.62, 2.26],
    [-8.78, 1.72],
    [-8.10, 1.56],
  ];
  const boomGeo = createExtrudedProfileX(boomProfile, 0.72, 0.028, 0.028, 3);
  const boom = new THREE.Mesh(boomGeo, mats.olive);
  boom.name = 'Tail_Boom';
  boom.castShadow = true;
  boom.receiveShadow = true;
  group.add(boom);

  // Subtle dorsal tail drive-shaft cover spine
  const spine = new THREE.Mesh(makeBeveledBox(0.32, 0.20, 5.85, 0.022, 2), mats.oliveDark);
  spine.position.set(0, 2.38, -5.55);
  spine.rotation.x = 0.02;
  spine.castShadow = true;
  group.add(spine);

  // Side "UNITED STATES ARMY" decals along tail boom
  for (const side of [1, -1] as const) {
    const td = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 0.42), mats.decalTail);
    td.position.set(side * 0.365, 1.94, -6.25);
    td.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
    group.add(td);
  }

  // Tall swept vertical tail fin (housing tail rotor gearbox at top)
  const finProfile: Array<[number, number]> = [
    [-7.92, 1.62],
    [-8.55, 3.68],
    [-9.36, 3.62],
    [-8.95, 1.70],
  ];
  const finGeo = createExtrudedProfileX(finProfile, 0.38, 0.026, 0.026, 3);
  const fin = new THREE.Mesh(finGeo, mats.olive);
  fin.name = 'Vertical_Tail_Fin';
  fin.castShadow = true;
  fin.receiveShadow = true;
  group.add(fin);

  // Tail rotor gearbox pod on port side of vertical fin
  const tailPod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.46, 22).rotateZ(Math.PI / 2), mats.oliveDark);
  tailPod.position.set(-0.24, APACHE.tailRotorY, APACHE.tailRotorZ);
  tailPod.castShadow = true;
  group.add(tailPod);

  // Swept horizontal stabilator (all-moving rear elevator)
  const stabProfile: Array<[number, number]> = [
    [0.0, 0.0],
    [1.62, -0.34],
    [1.62, -0.78],
    [0.0, -0.82],
  ];
  const stabShape = new THREE.Shape();
  stabShape.moveTo(stabProfile[0][0], stabProfile[0][1]);
  for (let i = 1; i < stabProfile.length; i++) stabShape.lineTo(stabProfile[i][0], stabProfile[i][1]);
  stabShape.closePath();
  const stabGeoR = new THREE.ExtrudeGeometry(stabShape, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2 });
  stabGeoR.rotateX(-Math.PI / 2);
  finalizePBRGeometry(stabGeoR);
  const stabR = new THREE.Mesh(stabGeoR, mats.olive);
  stabR.position.set(0.14, 1.98, -8.35);
  stabR.castShadow = true;
  const stabL = stabR.clone();
  stabL.scale.x = -1;
  stabL.position.x = -0.14;
  group.add(stabR, stabL);

  // Twin slender vertical HF/VHF antennas atop tail fin & boom
  for (const [ax, ay, az] of [
    [0, 3.68, -8.85],
    [0.12, 2.48, -6.95],
  ]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 1.15, 8), mats.darkMetal);
    ant.position.set(ax, ay + 0.57, az);
    group.add(ant);
  }
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), mats.navWhite);
  tailBeacon.position.set(0, 3.70, -9.28);
  group.add(tailBeacon);

  // ---------------------------------------------------------------------------
  // 7. Armored Stub Wings with Wingtip Lights & Articulated Pylon/Flap Mounts
  // ---------------------------------------------------------------------------
  const wingFlapRPivot = new THREE.Group();
  wingFlapRPivot.name = 'Wing_Flap_R_Pivot';
  wingFlapRPivot.position.set(1.88, APACHE.wingY - 0.14, APACHE.wingZ);

  const wingFlapLPivot = new THREE.Group();
  wingFlapLPivot.name = 'Wing_Flap_L_Pivot';
  wingFlapLPivot.position.set(-1.88, APACHE.wingY - 0.14, APACHE.wingZ);

  for (const side of [1, -1] as const) {
    const sfx = side === 1 ? 'R' : 'L';
    const wing = new THREE.Mesh(makeBeveledBox(1.92, 0.28, 1.16, 0.028, 3), mats.olive);
    wing.name = `Stub_Wing_${sfx}`;
    wing.position.set(side * 1.78, APACHE.wingY, APACHE.wingZ);
    wing.rotation.z = side * -0.08; // authentic slight anhedral droop
    wing.castShadow = true;
    wing.receiveShadow = true;
    group.add(wing);

    // Wing root heavy fuselage fairing collar
    const rootFair = new THREE.Mesh(makeBeveledBox(0.54, 0.42, 1.38, 0.028, 2), mats.oliveDark);
    rootFair.position.set(side * 0.96, APACHE.wingY + 0.06, APACHE.wingZ);
    group.add(rootFair);

    // Wingtip rounded pod fairing + integrated red (port) / green (starboard) nav lights
    const tipPod = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.145, 0.92, 10, 18).rotateX(Math.PI / 2),
      mats.oliveDark,
    );
    tipPod.position.set(side * APACHE.wingTipX, APACHE.wingY - 0.08, APACHE.wingZ);
    tipPod.castShadow = true;
    group.add(tipPod);

    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 12, 10),
      side === 1 ? mats.navGreen : mats.navRed,
    );
    navLight.position.set(side * (APACHE.wingTipX + 0.08), APACHE.wingY - 0.08, APACHE.wingZ + 0.36);
    group.add(navLight);

    // Articulated underwing pylons attached to movable Wing_Flap pivot
    const targetPivot = side === 1 ? wingFlapRPivot : wingFlapLPivot;
    for (const px of [APACHE.pylonInnerX, APACHE.pylonOuterX]) {
      const pylon = new THREE.Mesh(makeBeveledBox(0.18, 0.36, 0.88, 0.018, 2), mats.oliveDark);
      pylon.position.set(side * (px - 1.88 * 1) , -0.06, 0.0);
      pylon.castShadow = true;
      targetPivot.add(pylon);
    }
  }
  group.add(wingFlapRPivot, wingFlapLPivot);

  return { group, doorCpgPivot, doorPilotPivot, wingFlapRPivot, wingFlapLPivot };
}
