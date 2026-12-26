import * as THREE from 'three';
import {
  F22,
  canopyCrownY,
  canopyHalfWidth,
  canopySillY,
  fuselageSolidUpperY,
  sampleFuselageStation,
} from './f22Dimensions';
import { buildLoftedGrid, createMirroredPair, finalizePBRGeometry, mirrorGeometryX } from './geometryUtils';

export interface DetailMaterials {
  fuselage: THREE.MeshStandardMaterial;
  wing: THREE.MeshStandardMaterial;
  titanium: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  darkSeam: THREE.MeshStandardMaterial;
  intakeInner: THREE.MeshStandardMaterial;
  nozzleOuter: THREE.MeshStandardMaterial;
  nozzleInner: THREE.MeshStandardMaterial;
  afterburnerGlow: THREE.MeshBasicMaterial;
  canopyGlass: THREE.MeshPhysicalMaterial;
  cockpitDark: THREE.MeshStandardMaterial;
  seatCushion: THREE.MeshStandardMaterial;
  yellowHazard: THREE.MeshStandardMaterial;
  mfdScreen: THREE.MeshStandardMaterial;
  hudGlass: THREE.MeshBasicMaterial;
  bayWall: THREE.MeshStandardMaterial;
  missileBody: THREE.MeshStandardMaterial;
  missileBlue: THREE.MeshStandardMaterial;
  missileYellow: THREE.MeshStandardMaterial;
  tire: THREE.MeshStandardMaterial;
  wheelRim: THREE.MeshStandardMaterial;
}

export interface F22AnimatedRefs {
  canopyPivot: THREE.Group;
  mainBayDoorsL: THREE.Group[];
  mainBayDoorsR: THREE.Group[];
  sideBayDoorL: THREE.Group;
  sideBayDoorR: THREE.Group;
  noseGearPivot: THREE.Group;
  mainGearPivotL: THREE.Group;
  mainGearPivotR: THREE.Group;
  noseGearDoorL: THREE.Group;
  noseGearDoorR: THREE.Group;
  mainGearDoorL: THREE.Group;
  mainGearDoorR: THREE.Group;
  nozzlePaddlesTop: THREE.Group[];
  nozzlePaddlesBot: THREE.Group[];
  afterburnerMeshes: THREE.Mesh[];
  interiorWeapons: THREE.Group;
  landingGearGroup: THREE.Group;
}

/* ============================================================================
 * 1. HOLLOW CARET AIR INTAKES & DEEP S-DUCTS (MIRRORED)
 * ============================================================================ */
function buildHollowIntakes(mats: DetailMaterials): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'Caret_Air_Intakes';

  // Forward-swept diamond/caret cowl profile sampled into outer & inner hollow loft
  const buildStarboardIntake = () => {
    const outerGrp = new THREE.Group();
    const zSegs = 28;
    const ringSegs = 28;

    // Outer lofted intake cowl blending into fuselage shoulder aft
    const outerRings: Array<Array<[number, number, number, number, number]>> = [];
    const innerRings: Array<Array<[number, number, number, number, number]>> = [];

    // Caret mouth parallelogram corner offsets (swept back outward & downward like real F-22)
    // Positioned cleanly outside forward chine wall (x=1.24m) so hollow mouth stays 100% open!
    const mouthAt = (tZ: number) => {
      // tZ: 0 = front sharp lip, 1 = blended into mid-fuselage flank
      const zBase = THREE.MathUtils.lerp(4.22, 0.25, tZ);
      const innerX = THREE.MathUtils.lerp(1.24, 0.78, tZ);
      const outerX = THREE.MathUtils.lerp(2.04, 2.02, Math.pow(tZ, 0.65));
      const topY = THREE.MathUtils.lerp(0.24, 0.34, tZ);
      const botY = THREE.MathUtils.lerp(-0.49, -0.52, tZ);
      const sweepOffset = (1 - tZ) * 0.62;
      const thick = THREE.MathUtils.lerp(0.032, 0.085, tZ);
      return { zBase, innerX, outerX, topY, botY, sweepOffset, thick };
    };

    for (let zi = 0; zi <= zSegs; zi++) {
      const tZ = zi / zSegs;
      const m = mouthAt(tZ);
      const oRing: Array<[number, number, number, number, number]> = [];
      const iRing: Array<[number, number, number, number, number]> = [];

      for (let ri = 0; ri < ringSegs; ri++) {
        const u = ri / ringSegs;
        // Parameterize 4-edge diamond/rhomboid caret aperture clockwise
        let px = 0;
        let py = 0;
        let zShift = 0;
        if (u < 0.25) {
          // Top lip: inner -> outer (swept back)
          const s = u / 0.25;
          px = THREE.MathUtils.lerp(m.innerX, m.outerX, s);
          py = m.topY - s * 0.10;
          zShift = -s * m.sweepOffset;
        } else if (u < 0.5) {
          // Outer cheek: top -> bottom (canted outward/inward)
          const s = (u - 0.25) / 0.25;
          px = THREE.MathUtils.lerp(m.outerX, m.outerX - 0.14, s);
          py = THREE.MathUtils.lerp(m.topY - 0.10, m.botY, s);
          zShift = -m.sweepOffset + s * 0.16;
        } else if (u < 0.75) {
          // Bottom lip: outer -> inner
          const s = (u - 0.5) / 0.25;
          px = THREE.MathUtils.lerp(m.outerX - 0.14, m.innerX - 0.06, s);
          py = m.botY;
          zShift = -m.sweepOffset + 0.16 + s * (m.sweepOffset - 0.16);
        } else {
          // Inner vertical wall adjacent to diverter plate: bottom -> top
          const s = (u - 0.75) / 0.25;
          px = THREE.MathUtils.lerp(m.innerX - 0.06, m.innerX, s);
          py = THREE.MathUtils.lerp(m.botY, m.topY, s);
          zShift = 0;
        }

        const cx = (m.innerX + m.outerX) * 0.5;
        const cy = (m.topY + m.botY) * 0.5;
        const dx = px - cx;
        const dy = py - cy;
        const dl = Math.max(0.05, Math.hypot(dx, dy));

        oRing.push([px + (dx / dl) * m.thick, py + (dy / dl) * m.thick, m.zBase + zShift, u, tZ * 0.65]);
        // Inner duct bends slightly inward toward centerline engine core (S-duct curve)
        const sCurveX = -Math.pow(tZ, 1.4) * 0.22;
        const innerScale = THREE.MathUtils.lerp(0.95, 0.76, tZ);
        iRing.push([
          cx + dx * innerScale + sCurveX,
          cy + dy * innerScale,
          m.zBase + zShift,
          u,
          tZ,
        ]);
      }
      outerRings.push(oRing);
      innerRings.push(iRing);
    }

    // Outer skin (winding outward!)
    const outerGeo = finalizePBRGeometry(buildLoftedGrid(outerRings, false, true));
    // Inner hollow duct wall (normals flipped inward so camera sees inside tunnel!)
    const innerGeo = finalizePBRGeometry(buildLoftedGrid(innerRings, true, true));

    // Sharp beveled front lip ring connecting outer mouth ring -> inner mouth ring
    const lipRings: Array<Array<[number, number, number, number, number]>> = [outerRings[0], innerRings[0]];
    const lipGeo = finalizePBRGeometry(buildLoftedGrid(lipRings, true, true));

    // Recessed radar-blocker / F119 compressor fan face deep inside S-duct
    const fanZ = 1.05;
    const fanX = 1.44;
    const fanY = -0.10;
    const fanBacking = new THREE.Mesh(new THREE.CircleGeometry(0.46, 22), mats.darkMetal);
    fanBacking.position.set(fanX, fanY, fanZ);

    // 18 radial compressor stator vanes inside duct
    const bladeGrp = new THREE.Group();
    const bladeGeo = new THREE.BoxGeometry(0.42, 0.018, 0.14);
    for (let b = 0; b < 14; b++) {
      const ang = (b / 14) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, mats.titanium);
      blade.position.set(fanX + Math.cos(ang) * 0.20, fanY + Math.sin(ang) * 0.20, fanZ + 0.06);
      blade.rotation.z = ang;
      blade.rotation.y = 0.35;
      bladeGrp.add(blade);
    }
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 16), mats.titanium);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.set(fanX, fanY, fanZ + 0.18);
    bladeGrp.add(spinner);

    // Boundary-layer diverter plate bridging intake inner wall cleanly to fuselage flank
    const divShape = new THREE.Shape();
    divShape.moveTo(4.08, -0.44);
    divShape.lineTo(2.40, -0.48);
    divShape.lineTo(2.40, 0.28);
    divShape.lineTo(4.12, 0.20);
    divShape.closePath();
    const divGeo = new THREE.ExtrudeGeometry(divShape, {
      depth: 0.14,
      bevelEnabled: false,
    });
    divGeo.rotateY(-Math.PI / 2);
    divGeo.translate(1.09, 0, 0);
    finalizePBRGeometry(divGeo);

    const outerMesh = new THREE.Mesh(outerGeo, mats.fuselage);
    outerMesh.castShadow = true;
    outerMesh.receiveShadow = true;
    const innerMesh = new THREE.Mesh(innerGeo, mats.intakeInner);
    const lipMesh = new THREE.Mesh(lipGeo, mats.titanium);
    const divMesh = new THREE.Mesh(divGeo, mats.darkMetal);

    outerGrp.add(outerMesh, innerMesh, lipMesh, divMesh, fanBacking, bladeGrp);
    return outerGrp;
  };

  const rightIntake = buildStarboardIntake();
  rightIntake.name = 'Intake_R';
  grp.add(rightIntake);

  // Create clean mirror copy of intake geometry across X = 0
  const leftIntake = new THREE.Group();
  leftIntake.name = 'Intake_L';
  rightIntake.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mGeo = mirrorGeometryX(child.geometry);
      finalizePBRGeometry(mGeo);
      const clone = new THREE.Mesh(mGeo, child.material);
      clone.castShadow = child.castShadow;
      clone.receiveShadow = child.receiveShadow;
      // Preserve local transform mirrored in X
      clone.position.set(-child.position.x, child.position.y, child.position.z);
      clone.rotation.set(child.rotation.x, -child.rotation.y, -child.rotation.z);
      leftIntake.add(clone);
    }
  });
  grp.add(leftIntake);

  return grp;
}

/* ============================================================================
 * 2. TWIN FLAT 2D THRUST-VECTORING EXHAUST NOZZLES WITH HOLLOW INTERIOR
 * ============================================================================ */
function buildFlatNozzles(mats: DetailMaterials): {
  group: THREE.Group;
  paddlesTop: THREE.Group[];
  paddlesBot: THREE.Group[];
  glowMeshes: THREE.Mesh[];
} {
  const group = new THREE.Group();
  group.name = 'Twin_2D_Vectoring_Nozzles';
  const paddlesTop: THREE.Group[] = [];
  const paddlesBot: THREE.Group[] = [];
  const glowMeshes: THREE.Mesh[] = [];

  for (const side of [1, -1]) {
    const nz = new THREE.Group();
    nz.name = side === 1 ? 'Nozzle_R' : 'Nozzle_L';
    nz.position.set(side * F22.nozzleCenterX, F22.nozzleY, F22.nozzleStartZ);

    const hw = F22.nozzleHalfW; // 0.56
    const hh = F22.nozzleHalfH; // 0.31
    const len = F22.nozzleStartZ - F22.nozzleEndZ; // 1.66

    // Fixed outer rectangular-to-trapezoidal titanium housing shroud (hollow!)
    const shroudOuter: Array<Array<[number, number, number, number, number]>> = [];
    const shroudInner: Array<Array<[number, number, number, number, number]>> = [];
    const zSegs = 16;
    const perimSegs = 28;

    for (let zi = 0; zi <= zSegs; zi++) {
      const t = zi / zSegs;
      const z = -t * len * 0.62; // First 62% is fixed fairing; rear 38% are vectoring paddles
      const w = THREE.MathUtils.lerp(hw + 0.03, hw - 0.02, t);
      const h = THREE.MathUtils.lerp(hh + 0.03, hh - 0.015, t);
      const oRing: Array<[number, number, number, number, number]> = [];
      const iRing: Array<[number, number, number, number, number]> = [];

      for (let pi = 0; pi < perimSegs; pi++) {
        const u = pi / perimSegs;
        const ang = u * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        // Superellipse exponent makes a crisp chamfered rectangular 2D nozzle box
        const exp = 0.28;
        const x = Math.sign(ca) * Math.pow(Math.abs(ca), exp) * w;
        const y = Math.sign(sa) * Math.pow(Math.abs(sa), exp) * h;
        oRing.push([x, y, z, u * 2, t * 0.62]);
        iRing.push([x * 0.88, y * 0.84, z, u * 2, t * 0.62]);
      }
      shroudOuter.push(oRing);
      shroudInner.push(iRing);
    }

    const outerMesh = new THREE.Mesh(finalizePBRGeometry(buildLoftedGrid(shroudOuter, true, true)), mats.nozzleOuter);
    outerMesh.castShadow = true;
    outerMesh.receiveShadow = true;
    const innerMesh = new THREE.Mesh(finalizePBRGeometry(buildLoftedGrid(shroudInner, false, true)), mats.nozzleInner);
    nz.add(outerMesh, innerMesh);

    // Thick fixed side-cheeks with serrated sawtooth rear edges
    for (const sSide of [1, -1]) {
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(0, -hh);
      cheekShape.lineTo(-len * 0.92, -hh * 0.82);
      cheekShape.lineTo(-len * 0.80, -hh * 0.42);
      cheekShape.lineTo(-len * 0.98, 0);
      cheekShape.lineTo(-len * 0.80, hh * 0.42);
      cheekShape.lineTo(-len * 0.92, hh * 0.82);
      cheekShape.lineTo(0, hh);
      cheekShape.closePath();

      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
        depth: 0.085,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      cheekGeo.rotateY(Math.PI / 2);
      cheekGeo.translate(sSide * (hw - 0.075) - 0.042, 0, 0);
      const cheek = new THREE.Mesh(finalizePBRGeometry(cheekGeo), mats.nozzleOuter);
      cheek.castShadow = true;
      cheek.receiveShadow = true;
      nz.add(cheek);
    }

    // Articulated upper & lower 2D thrust-vectoring paddles (slightly converged stealth lip)
    const buildPaddle = (isTop: boolean) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(0, isTop ? hh - 0.02 : -(hh - 0.02), -len * 0.52);

      const pLen = len * 0.52;
      const pWidth = (hw - 0.07) * 2;
      const padShape = new THREE.Shape();
      const xL = -pWidth * 0.5;
      const xR = pWidth * 0.5;
      padShape.moveTo(xL, 0);
      padShape.lineTo(xR, 0);
      // Classic F-22 subtle notched stealth trailing lip
      padShape.lineTo(xR - 0.03, -pLen * 0.88);
      padShape.lineTo(0, -pLen);
      padShape.lineTo(xL + 0.03, -pLen * 0.88);
      padShape.closePath();

      const padGeo = new THREE.ExtrudeGeometry(padShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.01,
        bevelSegments: 2,
      });
      padGeo.rotateX(Math.PI / 2);
      padGeo.translate(0, isTop ? 0.025 : 0.03, 0);
      const padOuter = new THREE.Mesh(finalizePBRGeometry(padGeo), mats.nozzleOuter);
      padOuter.castShadow = true;
      padOuter.receiveShadow = true;
      pGrp.add(padOuter);

      // Serrated ribbed heat-shield liner plate on inside face of each paddle
      const linerGeo = new THREE.BoxGeometry(pWidth * 0.94, 0.022, pLen * 0.88);
      const liner = new THREE.Mesh(linerGeo, mats.nozzleInner);
      liner.position.set(0, isTop ? -0.026 : 0.026, -pLen * 0.45);
      pGrp.add(liner);

      // 7 longitudinal cooling louver ribs inside each paddle
      const ribGeo = new THREE.BoxGeometry(0.022, 0.026, pLen * 0.84);
      for (let r = -3; r <= 3; r++) {
        const rib = new THREE.Mesh(ribGeo, mats.darkMetal);
        rib.position.set(r * 0.135, isTop ? -0.036 : 0.036, -pLen * 0.44);
        pGrp.add(rib);
      }

      // Slight resting pitch convergence
      pGrp.rotation.x = isTop ? -0.08 : 0.08;
      return pGrp;
    };

    const sideSuffix = side === 1 ? 'R' : 'L';
    const topPad = buildPaddle(true);
    topPad.name = `Nozzle_Paddle_Top_${sideSuffix}`;
    const botPad = buildPaddle(false);
    botPad.name = `Nozzle_Paddle_Bot_${sideSuffix}`;
    paddlesTop.push(topPad);
    paddlesBot.push(botPad);
    nz.add(topPad, botPad);

    // Deep hollow engine core: backplate, concentric afterburner spray rings, radial vanes, cone
    const coreZ = -0.35;
    const backDisc = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), mats.darkMetal);
    backDisc.rotation.y = Math.PI;
    backDisc.position.set(0, 0, coreZ + 0.12);
    nz.add(backDisc);

    // Concentric flameholder spray rings
    for (const r of [0.14, 0.24, 0.34]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 28), mats.titanium);
      ring.position.set(0, 0, coreZ - 0.18);
      nz.add(ring);
    }

    // 12 radial turbine exit guide vanes
    const vaneGeo = new THREE.BoxGeometry(0.32, 0.016, 0.12);
    for (let v = 0; v < 12; v++) {
      const ang = (v / 12) * Math.PI * 2;
      const vane = new THREE.Mesh(vaneGeo, mats.darkMetal);
      vane.position.set(Math.cos(ang) * 0.17, Math.sin(ang) * 0.17, coreZ - 0.10);
      vane.rotation.z = ang;
      nz.add(vane);
    }

    // Central exhaust bullet cone
    const bullet = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.38, 16), mats.nozzleInner);
    bullet.rotation.x = -Math.PI / 2;
    bullet.position.set(0, 0, coreZ - 0.24);
    nz.add(bullet);

    // Subtle interior afterburner plasma glow ring (toggled via UI)
    const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.29, 24), mats.afterburnerGlow);
    glowDisc.rotation.y = Math.PI;
    glowDisc.scale.set(1.25, 0.68, 1);
    glowDisc.position.set(0, 0, coreZ - 0.32);
    glowDisc.name = `Afterburner_Glow_${side === 1 ? 'R' : 'L'}`;
    glowDisc.visible = false;
    glowMeshes.push(glowDisc);
    nz.add(glowDisc);

    group.add(nz);
  }

  return { group, paddlesTop, paddlesBot, glowMeshes };
}

/* ============================================================================
 * 3. GOLDEN BUBBLE CANOPY + COMPLETE COCKPIT INTERIOR (SEAT, PANEL, HUD)
 * ============================================================================ */
function buildCanopyAndCockpit(mats: DetailMaterials): {
  cockpitGroup: THREE.Group;
  canopyPivot: THREE.Group;
} {
  const cockpitGroup = new THREE.Group();
  cockpitGroup.name = 'Cockpit_And_Canopy';

  // Recessed dark interior cockpit tub lining the fuselage cutout
  const tubFloor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 3.1), mats.cockpitDark);
  tubFloor.position.set(0, 0.12, 3.72);
  cockpitGroup.add(tubFloor);

  // Side consoles left & right with subtle instrument buttons
  for (const side of [1, -1]) {
    const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 2.25), mats.cockpitDark);
    consoleMesh.position.set(side * 0.34, 0.31, 3.82);
    cockpitGroup.add(consoleMesh);

    const switchStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 1.5), mats.darkMetal);
    switchStrip.position.set(side * 0.34, 0.45, 3.85);
    cockpitGroup.add(switchStrip);
  }

  // Throttle handle (left console) & HOTAS side-stick (right console — real F-22!)
  const throttle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.14), mats.darkMetal);
  throttle.position.set(-0.34, 0.50, 4.18);
  cockpitGroup.add(throttle);

  const stick = new THREE.Group();
  stick.position.set(0.32, 0.48, 4.16);
  const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.16, 10), mats.darkMetal);
  stickShaft.position.y = 0.08;
  stickShaft.rotation.x = 0.16;
  const stickHead = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.055), mats.cockpitDark);
  stickHead.position.set(0, 0.16, 0.02);
  stick.add(stickShaft, stickHead);
  cockpitGroup.add(stick);

  // Armored rear cockpit bulkhead behind ejection seat
  const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.58, 0.16), mats.cockpitDark);
  bulkhead.position.set(0, 0.56, 2.86);
  bulkhead.rotation.x = -0.25;
  cockpitGroup.add(bulkhead);

  // ACES II Ejection Seat (tilted 24° aft like real F-22 Raptor)
  const seat = new THREE.Group();
  seat.name = 'ACES_II_Ejection_Seat';
  seat.position.set(0, 0.24, 3.56);
  seat.rotation.x = -0.34;

  const seatRail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.88, 0.12), mats.titanium);
  seatRail.position.set(0, 0.44, -0.06);
  const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.44), mats.darkMetal);
  seatPan.position.set(0, 0.06, 0.16);
  const panCushion = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.36), mats.seatCushion);
  panCushion.position.set(0, 0.14, 0.18);
  const backCushion = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.09), mats.seatCushion);
  backCushion.position.set(0, 0.42, 0.02);
  const headPack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.18), mats.cockpitDark);
  headPack.position.set(0, 0.78, 0.01);
  // Side seat bolsters
  for (const s of [1, -1]) {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.32, 0.38), mats.darkMetal);
    bolster.position.set(s * 0.21, 0.20, 0.14);
    seat.add(bolster);
    // Shoulder harness straps
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.46, 0.02), mats.titanium);
    strap.position.set(s * 0.095, 0.42, 0.07);
    seat.add(strap);
  }
  // Yellow/black ejection pull handle loop between pilot knees
  const pullLoop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16), mats.yellowHazard);
  pullLoop.rotation.x = Math.PI / 2 - 0.3;
  pullLoop.position.set(0, 0.16, 0.38);
  // Headbox pitot horns
  for (const s of [1, -1]) {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.14, 8), mats.titanium);
    horn.position.set(s * 0.12, 0.96, -0.02);
    seat.add(horn);
  }
  seat.add(seatRail, seatPan, panCushion, backCushion, headPack, pullLoop);
  cockpitGroup.add(seat);

  // Wrap-around Instrument Panel, Glare Shield, 4-MFD Display & Glowing Green HUD Combiner
  const panelGrp = new THREE.Group();
  panelGrp.name = 'Instrument_Panel_And_HUD';
  panelGrp.position.set(0, 0.42, 4.44);

  const dashBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.28), mats.cockpitDark);
  const glareShield = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.07, 0.42), mats.darkMetal);
  glareShield.position.set(0, 0.20, 0.06);
  glareShield.rotation.x = 0.08;

  // MFD Tactical glass cockpit screens facing aft (-Z toward pilot)
  const mfdPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.24), mats.mfdScreen);
  mfdPlane.rotation.y = Math.PI;
  mfdPlane.position.set(0, 0.02, -0.145);

  // HUD combiner angled glass + projector lens
  const hudFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.12), mats.darkMetal);
  hudFrame.position.set(0, 0.25, 0.05);
  const hudGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.17), mats.hudGlass);
  hudGlass.position.set(0, 0.34, 0.04);
  hudGlass.rotation.x = -0.34;
  panelGrp.add(dashBody, glareShield, mfdPlane, hudFrame, hudGlass);
  cockpitGroup.add(panelGrp);

  // Articulated Golden Bubble Canopy pivoted at its rear hinge (z = 2.02, y = 0.72)
  const canopyPivot = new THREE.Group();
  canopyPivot.name = 'Golden_Canopy_Pivot';
  const hingeZ = 2.02;
  const hingeY = fuselageSolidUpperY(0, hingeZ) - 0.01;
  canopyPivot.position.set(0, hingeY, hingeZ);

  // Loft smooth frameless stealth bubble canopy glass from nose sill (5.55) to rear hinge (1.75)
  const zSegs = 50;
  const uSegs = 32;
  const glassRings: Array<Array<[number, number, number, number, number]>> = [];
  const sillPtsR: THREE.Vector3[] = [];
  const sillPtsL: THREE.Vector3[] = [];

  for (let zi = 0; zi <= zSegs; zi++) {
    const tZ = zi / zSegs;
    const z = THREE.MathUtils.lerp(F22.cockpitFrontZ, F22.cockpitRearZ, tZ);
    const crown = canopyCrownY(z);
    const sill = canopySillY(z);
    const hw = Math.max(0.008, canopyHalfWidth(z));
    const ring: Array<[number, number, number, number, number]> = [];

    for (let ui = 0; ui <= uSegs; ui++) {
      // -1 (port sill) -> 0 (crown) -> +1 (starboard sill)
      const s = (ui / uSegs) * 2 - 1;
      const x = s * hw;
      const arch = Math.sqrt(Math.max(0, 1 - s * s * 0.96));
      const y = THREE.MathUtils.lerp(sill, crown, Math.pow(arch, 0.92));
      ring.push([x, y - hingeY, z - hingeZ, (s + 1) * 0.5, tZ]);
    }
    glassRings.push(ring);

    sillPtsR.push(new THREE.Vector3(hw, sill - hingeY + 0.008, z - hingeZ));
    sillPtsL.unshift(new THREE.Vector3(-hw, sill - hingeY + 0.008, z - hingeZ));
  }

  // flipWinding=false produces outward-facing (+Y) normals for the golden ITO glass dome
  const glassGeo = finalizePBRGeometry(buildLoftedGrid(glassRings, false, false));
  const canopyGlass = new THREE.Mesh(glassGeo, mats.canopyGlass);
  canopyGlass.name = 'Golden_Bubble_Canopy_Glass';
  canopyGlass.renderOrder = 10;
  canopyPivot.add(canopyGlass);

  // Flush metallic canopy perimeter sill frame locking glass onto fuselage coaming
  const sillCurve = new THREE.CatmullRomCurve3([...sillPtsR, ...sillPtsL], true);
  const frameGeo = new THREE.TubeGeometry(sillCurve, 84, 0.036, 8, true);
  const frameMesh = new THREE.Mesh(frameGeo, mats.darkMetal);
  frameMesh.name = 'Canopy_Sill_Frame';
  frameMesh.castShadow = true;
  canopyPivot.add(frameMesh);

  // Hydraulic actuator strut inside rear canopy (visible when canopy is open!)
  const actuator = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.72, 10), mats.titanium);
  actuator.position.set(0, 0.16, 0.42);
  actuator.rotation.x = 0.6;
  canopyPivot.add(actuator);

  cockpitGroup.add(canopyPivot);
  return { cockpitGroup, canopyPivot };
}

/* ============================================================================
 * 4. WEAPONS BAYS, SERRATED DOORS, MISSILES, HATCHES & ANTENNAS
 * ============================================================================ */
function buildMissile(
  mats: DetailMaterials,
  length: number,
  radius: number,
  isSidewinder: boolean,
): THREE.Group {
  const m = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length * 0.86, 12), mats.missileBody);
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(radius, length * 0.16, 12),
    isSidewinder ? mats.darkMetal : mats.missileBody,
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.z = length * 0.50;

  // Inert training blue band & yellow warhead band (matching reference photo!)
  const blueBand = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, 0.14, 12), mats.missileBlue);
  blueBand.rotation.x = Math.PI / 2;
  blueBand.position.z = length * 0.10;
  const yellowBand = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, 0.09, 12), mats.missileYellow);
  yellowBand.rotation.x = Math.PI / 2;
  yellowBand.position.z = length * 0.30;

  // Cruciform rear & mid clipped delta fins
  const finGeo = new THREE.BoxGeometry(radius * 3.8, 0.012, isSidewinder ? 0.24 : 0.32);
  for (let i = 0; i < 2; i++) {
    const fTail = new THREE.Mesh(finGeo, mats.darkMetal);
    fTail.position.z = -length * 0.34;
    fTail.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    m.add(fTail);

    const fMid = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 3.0, 0.01, isSidewinder ? 0.16 : 0.20),
      mats.darkMetal,
    );
    fMid.position.z = isSidewinder ? length * 0.30 : -length * 0.02;
    fMid.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    m.add(fMid);
  }

  m.add(body, nose, blueBand, yellowBand);
  return m;
}

function buildBaysHatchesAndAntennas(mats: DetailMaterials): {
  group: THREE.Group;
  mainBayDoorsL: THREE.Group[];
  mainBayDoorsR: THREE.Group[];
  sideBayDoorL: THREE.Group;
  sideBayDoorR: THREE.Group;
  interiorWeapons: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'Hatches_Bays_And_Antennas';

  // ---- Dorsal Aerial Refueling Receptacle Hatch (flush sawtooth diamond door) ----
  const refuelShape = new THREE.Shape();
  refuelShape.moveTo(0, 0.56);
  refuelShape.lineTo(0.28, 0.12);
  refuelShape.lineTo(0.28, -0.28);
  refuelShape.lineTo(0, -0.62);
  refuelShape.lineTo(-0.28, -0.28);
  refuelShape.lineTo(-0.28, 0.12);
  refuelShape.closePath();
  const refuelGeo = new THREE.ExtrudeGeometry(refuelShape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  refuelGeo.rotateX(Math.PI / 2);
  const refuelDoor = new THREE.Mesh(finalizePBRGeometry(refuelGeo), mats.darkSeam);
  const refuelY = fuselageSolidUpperY(0, 0.35);
  refuelDoor.position.set(0, refuelY + 0.012, 0.35);
  refuelDoor.rotation.x = 0.05;
  refuelDoor.name = 'Dorsal_Refuel_Hatch';
  group.add(refuelDoor);

  // ---- Starboard M61A2 20mm Vulcan Gun Port Fairing ----
  const gunFairing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.62), mats.darkMetal);
  gunFairing.position.set(1.58, fuselageSolidUpperY(1.58, 2.52) - 0.02, 2.52);
  gunFairing.rotation.y = 0.42;
  gunFairing.name = 'M61A2_Gun_Port_Cover';
  group.add(gunFairing);

  // ---- Blade Antennas, AOA Probes & Ventral Chaff/Flare Dispensers ----
  const bladeGeo = new THREE.BoxGeometry(0.018, 0.17, 0.24);
  for (const [z, yOff] of [
    [1.15, 0.07],
    [-0.95, 0.06],
  ]) {
    const ant = new THREE.Mesh(bladeGeo, mats.titanium);
    ant.position.set(0, fuselageSolidUpperY(0, z) + yOff, z);
    ant.rotation.x = -0.35;
    group.add(ant);
  }
  // Ventral aft UHF blade antenna
  const botAnt = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.18, 0.24), mats.titanium);
  botAnt.position.set(0, -0.70, 5.15);
  botAnt.rotation.x = 0.35;
  group.add(botAnt);

  // Twin nose-side static/AOA probes
  const probeGeo = new THREE.BoxGeometry(0.06, 0.018, 0.18);
  group.add(createMirroredPair('Nose_AOA_Probes', probeGeo.clone().translate(0.76, -0.10, 6.28), mats.titanium));

  // Ventral serrated chaff/flare dispensers
  const chaffGeo = new THREE.BoxGeometry(0.32, 0.025, 0.46);
  for (const side of [1, -1]) {
    const chaff = new THREE.Mesh(chaffGeo, mats.darkSeam);
    chaff.position.set(side * 1.18, -0.58, -4.15);
    group.add(chaff);
  }

  // ---- Ventral Main Weapons Bay (white interior + 6 AMRAAMs) ----
  const interiorWeapons = new THREE.Group();
  interiorWeapons.name = 'Internal_Weapons_Bays';
  interiorWeapons.visible = false; // Revealed when bays open

  const bayY = -0.58;
  const mainBayBox = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.38, 4.10), mats.bayWall);
  mainBayBox.position.set(0, bayY + 0.24, -0.45);
  interiorWeapons.add(mainBayBox);

  // Structural bulkhead ribs dividing center bay
  for (const rz of [-1.8, -0.45, 0.9]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.32, 0.055), mats.darkMetal);
    rib.position.set(0, bayY + 0.20, rz);
    interiorWeapons.add(rib);
  }
  const centerSpine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 4.05), mats.bayWall);
  centerSpine.position.set(0, bayY + 0.20, -0.45);
  interiorWeapons.add(centerSpine);

  // 6 AIM-120 AMRAAM missiles inside main ventral bay (3 port + 3 starboard)
  for (const x of [-0.68, -0.42, -0.18, 0.18, 0.42, 0.68]) {
    const missile = buildMissile(mats, 3.35, 0.072, false);
    missile.position.set(x, bayY + 0.07, -0.45);
    interiorWeapons.add(missile);
  }

  // 2 AIM-9X Sidewinder missiles inside cheek weapon bays
  for (const side of [1, -1]) {
    const cheekBay = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 2.75), mats.bayWall);
    cheekBay.position.set(side * 1.48, -0.22, -0.35);
    interiorWeapons.add(cheekBay);

    const sw = buildMissile(mats, 2.65, 0.056, true);
    sw.position.set(side * 1.56, -0.22, -0.35);
    interiorWeapons.add(sw);
  }
  group.add(interiorWeapons);

  // ---- Articulated Serrated Main Weapons Bay Doors ----
  const buildMainDoor = (xHinge: number, width: number, isOuterRight: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(xHinge, bayY - 0.04, -0.45);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.032, 4.18), mats.fuselage);
    doorMesh.position.x = isOuterRight ? -width * 0.5 : width * 0.5;
    doorMesh.castShadow = true;
    doorMesh.receiveShadow = true;

    const innerFace = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.018, 4.02), mats.bayWall);
    innerFace.position.set(isOuterRight ? -width * 0.5 : width * 0.5, 0.022, 0);

    pivot.add(doorMesh, innerFace);
    return pivot;
  };

  // Bi-fold outer + inner hinged pairs matching real F-22 main weapons bay doors
  const mainDoorR1 = buildMainDoor(0.92, 0.46, true);
  mainDoorR1.name = 'Main_Bay_Door_R1';
  const mainDoorR2 = buildMainDoor(0.01, 0.46, false);
  mainDoorR2.name = 'Main_Bay_Door_R2';
  const mainDoorL1 = buildMainDoor(-0.92, 0.46, false);
  mainDoorL1.name = 'Main_Bay_Door_L1';
  const mainDoorL2 = buildMainDoor(-0.01, 0.46, true);
  mainDoorL2.name = 'Main_Bay_Door_L2';
  group.add(mainDoorR1, mainDoorR2, mainDoorL1, mainDoorL2);

  // Cheek side weapon bay doors
  const sideBayDoorR = new THREE.Group();
  sideBayDoorR.name = 'Side_Bay_Door_R';
  sideBayDoorR.position.set(1.68, -0.02, -0.35);
  const sdr = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 2.85), mats.fuselage);
  sdr.position.y = -0.18;
  sideBayDoorR.add(sdr);

  const sideBayDoorL = new THREE.Group();
  sideBayDoorL.name = 'Side_Bay_Door_L';
  sideBayDoorL.position.set(-1.68, -0.02, -0.35);
  const sdl = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 2.85), mats.fuselage);
  sdl.position.y = -0.18;
  sideBayDoorL.add(sdl);

  group.add(sideBayDoorR, sideBayDoorL);

  return {
    group,
    mainBayDoorsL: [mainDoorL1, mainDoorL2],
    mainBayDoorsR: [mainDoorR1, mainDoorR2],
    sideBayDoorL,
    sideBayDoorR,
    interiorWeapons,
  };
}

/* ============================================================================
 * 5. RETRACTABLE TRICYCLE LANDING GEAR (INSPIRED BY REFERENCE PHOTO)
 * ============================================================================ */
function buildWheel(mats: DetailMaterials, outerR: number, width: number): THREE.Group {
  const w = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(outerR, outerR, width, 24), mats.tire);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(outerR * 0.56, outerR * 0.56, width + 0.02, 18), mats.wheelRim);
  rim.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(outerR * 0.22, outerR * 0.22, width + 0.05, 12), mats.darkMetal);
  hub.rotation.z = Math.PI / 2;
  w.add(tire, rim, hub);
  return w;
}

function buildLandingGear(mats: DetailMaterials): {
  landingGearGroup: THREE.Group;
  noseGearPivot: THREE.Group;
  mainGearPivotL: THREE.Group;
  mainGearPivotR: THREE.Group;
  noseGearDoorL: THREE.Group;
  noseGearDoorR: THREE.Group;
  mainGearDoorL: THREE.Group;
  mainGearDoorR: THREE.Group;
} {
  const landingGearGroup = new THREE.Group();
  landingGearGroup.name = 'Landing_Gear';

  // ---- Nose Gear (dual wheel strut grounded exactly at F22.gearGroundY = -2.28) ----
  const noseGearPivot = new THREE.Group();
  noseGearPivot.name = 'Nose_Gear_Pivot';
  noseGearPivot.position.set(0, -0.52, 4.95);
  const nStrutLen = Math.abs(F22.gearGroundY - -0.52) - 0.24; // 1.52m
  const nOleo = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, nStrutLen, 14), mats.wheelRim);
  nOleo.position.set(0, -nStrutLen * 0.5, 0);
  const nLower = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, 12), mats.titanium);
  nLower.position.set(0, -nStrutLen + 0.05, 0);
  const nBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.92, 10), mats.wheelRim);
  nBrace.position.set(0, -0.35, -0.34);
  nBrace.rotation.x = 0.72;
  const nAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 10), mats.darkMetal);
  nAxle.rotation.z = Math.PI / 2;
  nAxle.position.set(0, -nStrutLen, 0);

  const nWheelL = buildWheel(mats, 0.24, 0.11);
  nWheelL.position.set(-0.15, -nStrutLen, 0);
  const nWheelR = buildWheel(mats, 0.24, 0.11);
  nWheelR.position.set(0.15, -nStrutLen, 0);

  noseGearPivot.add(nOleo, nLower, nBrace, nAxle, nWheelL, nWheelR);
  landingGearGroup.add(noseGearPivot);

  // Nose gear bay doors
  const noseGearDoorR = new THREE.Group();
  noseGearDoorR.name = 'Nose_Gear_Door_R';
  noseGearDoorR.position.set(0.28, -0.56, 4.95);
  const ndr = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 1.38), mats.fuselage);
  ndr.position.x = -0.14;
  noseGearDoorR.add(ndr);
  const noseGearDoorL = new THREE.Group();
  noseGearDoorL.name = 'Nose_Gear_Door_L';
  noseGearDoorL.position.set(-0.28, -0.56, 4.95);
  const ndl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 1.38), mats.fuselage);
  ndl.position.x = 0.14;
  noseGearDoorL.add(ndl);
  landingGearGroup.add(noseGearDoorR, noseGearDoorL);

  // ---- Main Landing Gear (articulated heavy struts at X = ±1.48, Z = -2.25) ----
  const buildMainStrut = (side: 1 | -1) => {
    const p = new THREE.Group();
    p.position.set(side * 1.48, -0.46, -2.25);
    const mLen = Math.abs(F22.gearGroundY - -0.46) - 0.36; // 1.46m
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, mLen, 14), mats.wheelRim);
    strut.position.set(side * 0.16, -mLen * 0.5, 0);
    strut.rotation.z = side * 0.21;
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.55, 12), mats.titanium);
    piston.position.set(side * 0.30, -mLen + 0.08, 0);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.15, 10), mats.darkMetal);
    brace.position.set(-side * 0.12, -0.45, -0.24);
    brace.rotation.z = side * -0.58;
    brace.rotation.x = 0.36;

    const wheel = buildWheel(mats, 0.36, 0.19);
    wheel.position.set(side * 0.42, -mLen, 0);

    p.add(strut, piston, brace, wheel);
    return p;
  };

  const mainGearPivotR = buildMainStrut(1);
  mainGearPivotR.name = 'Main_Gear_Pivot_R';
  const mainGearPivotL = buildMainStrut(-1);
  mainGearPivotL.name = 'Main_Gear_Pivot_L';
  landingGearGroup.add(mainGearPivotR, mainGearPivotL);

  // Main gear bay doors
  const mainGearDoorR = new THREE.Group();
  mainGearDoorR.name = 'Main_Gear_Door_R';
  mainGearDoorR.position.set(1.78, -0.52, -2.25);
  const mdr = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 1.65), mats.fuselage);
  mdr.position.x = -0.29;
  mainGearDoorR.add(mdr);
  const mainGearDoorL = new THREE.Group();
  mainGearDoorL.name = 'Main_Gear_Door_L';
  mainGearDoorL.position.set(-1.78, -0.52, -2.25);
  const mdl = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 1.65), mats.fuselage);
  mdl.position.x = 0.29;
  mainGearDoorL.add(mdl);
  landingGearGroup.add(mainGearDoorR, mainGearDoorL);

  return {
    landingGearGroup,
    noseGearPivot,
    mainGearPivotL,
    mainGearPivotR,
    noseGearDoorL,
    noseGearDoorR,
    mainGearDoorL,
    mainGearDoorR,
  };
}

export function buildF22Details(mats: DetailMaterials): {
  detailsGroup: THREE.Group;
  refs: F22AnimatedRefs;
} {
  const detailsGroup = new THREE.Group();
  detailsGroup.name = 'F22_Details';

  const intakes = buildHollowIntakes(mats);
  const { group: nozzles, paddlesTop, paddlesBot, glowMeshes } = buildFlatNozzles(mats);
  const { cockpitGroup, canopyPivot } = buildCanopyAndCockpit(mats);
  const bays = buildBaysHatchesAndAntennas(mats);
  const gear = buildLandingGear(mats);

  detailsGroup.add(intakes, nozzles, cockpitGroup, bays.group, gear.landingGearGroup);

  return {
    detailsGroup,
    refs: {
      canopyPivot,
      mainBayDoorsL: bays.mainBayDoorsL,
      mainBayDoorsR: bays.mainBayDoorsR,
      sideBayDoorL: bays.sideBayDoorL,
      sideBayDoorR: bays.sideBayDoorR,
      noseGearPivot: gear.noseGearPivot,
      mainGearPivotL: gear.mainGearPivotL,
      mainGearPivotR: gear.mainGearPivotR,
      noseGearDoorL: gear.noseGearDoorL,
      noseGearDoorR: gear.noseGearDoorR,
      mainGearDoorL: gear.mainGearDoorL,
      mainGearDoorR: gear.mainGearDoorR,
      nozzlePaddlesTop: paddlesTop,
      nozzlePaddlesBot: paddlesBot,
      afterburnerMeshes: glowMeshes,
      interiorWeapons: bays.interiorWeapons,
      landingGearGroup: gear.landingGearGroup,
    },
  };
}
