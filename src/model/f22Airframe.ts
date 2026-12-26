import * as THREE from 'three';
import {
  F22,
  fuselageLowerPoint,
  fuselageSolidUpperY,
  fuselageUpperPoint,
  sampleFuselageStation,
  stealthAirfoilHalfT,
  wingChordBounds,
} from './f22Dimensions';
import { buildLoftedGrid, createMirroredPair, finalizePBRGeometry } from './geometryUtils';

export interface AirframeMaterials {
  fuselage: THREE.MeshStandardMaterial;
  wing: THREE.MeshStandardMaterial;
  radome: THREE.MeshStandardMaterial;
  titanium: THREE.MeshStandardMaterial;
  darkSeam: THREE.MeshStandardMaterial;
  navRed: THREE.MeshStandardMaterial;
  navGreen: THREE.MeshStandardMaterial;
  navWhite: THREE.MeshStandardMaterial;
  slimeLight: THREE.MeshStandardMaterial;
}

/**
 * Generates one half (+X starboard) of the continuous faceted lofted fuselage
 * between [zStart, zEnd], with crisp chine edge and smooth dorsal engine humps.
 */
function buildFuselageHalfUpper(zStart: number, zEnd: number, zSegs: number, uSegs: number): THREE.BufferGeometry {
  const rings: Array<Array<[number, number, number, number, number]>> = [];
  const totalLen = F22.noseZ - F22.nozzleStartZ;

  for (let zi = 0; zi <= zSegs; zi++) {
    const tZ = zi / zSegs;
    const z = zStart + (zEnd - zStart) * tZ;
    const st = sampleFuselageStation(z);
    const vUv = (F22.noseZ - z) / totalLen;
    const ring: Array<[number, number, number, number, number]> = [];

    for (let ui = 0; ui <= uSegs; ui++) {
      const u = ui / uSegs;
      const p = fuselageUpperPoint(st, u);
      const uUv = 0.5 + (p.x / 2.22) * 0.48;
      ring.push([p.x, p.y, z, uUv, vUv]);
    }
    rings.push(ring);
  }
  return finalizePBRGeometry(buildLoftedGrid(rings, false, false));
}

function buildFuselageHalfLower(zStart: number, zEnd: number, zSegs: number, uSegs: number): THREE.BufferGeometry {
  const rings: Array<Array<[number, number, number, number, number]>> = [];
  const totalLen = F22.noseZ - F22.nozzleStartZ;

  for (let zi = 0; zi <= zSegs; zi++) {
    const tZ = zi / zSegs;
    const z = zStart + (zEnd - zStart) * tZ;
    const st = sampleFuselageStation(z);
    const vUv = (F22.noseZ - z) / totalLen;
    const ring: Array<[number, number, number, number, number]> = [];

    for (let ui = 0; ui <= uSegs; ui++) {
      const u = ui / uSegs;
      const p = fuselageLowerPoint(st, u);
      const uUv = 0.5 - (p.x / 2.22) * 0.48;
      ring.push([p.x, p.y, z, uUv, vUv]);
    }
    rings.push(ring);
  }
  // Flip winding so bottom surface normals point outward (-Y)
  return finalizePBRGeometry(buildLoftedGrid(rings, true, false));
}

/**
 * Builds the aft fuselage beaver-tail / twin engine boom fairings extending from
 * z = -6.82 to z = -8.52 flanking the two flat 2D nozzles (center boom + outer boom).
 */
function buildAftCenterBoom(): THREE.BufferGeometry {
  const zSegs = 14;
  const ringSegs = 18;
  const rings: Array<Array<[number, number, number, number, number]>> = [];

  for (let zi = 0; zi <= zSegs; zi++) {
    const t = zi / zSegs;
    const z = F22.nozzleStartZ + (F22.aftBoomTipZ - F22.nozzleStartZ) * t;
    const hw = THREE.MathUtils.lerp(0.32, 0.04, Math.pow(t, 0.85));
    const hhTop = THREE.MathUtils.lerp(0.30, 0.035, Math.pow(t, 0.9));
    const hhBot = THREE.MathUtils.lerp(0.28, 0.03, Math.pow(t, 0.9));
    const ring: Array<[number, number, number, number, number]> = [];

    for (let ri = 0; ri < ringSegs; ri++) {
      const ang = (ri / ringSegs) * Math.PI * 2;
      // Diamond-faceted stealth boom cross-section
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const sharp = 0.82;
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), sharp) * hw;
      const y = (sa >= 0 ? hhTop : hhBot) * Math.sign(sa) * Math.pow(Math.abs(sa), sharp) + 0.02;
      ring.push([x, y, z, 0.5 + x * 0.6, 0.85 + t * 0.14]);
    }
    rings.push(ring);
  }
  return finalizePBRGeometry(buildLoftedGrid(rings, true, true));
}

/** Outer starboard aft tail boom separating the flat nozzle from the stabilator pivot. */
function buildOuterTailBoomStarboard(): THREE.BufferGeometry {
  const zSegs = 18;
  const ringSegs = 20;
  const rings: Array<Array<[number, number, number, number, number]>> = [];

  for (let zi = 0; zi <= zSegs; zi++) {
    const t = zi / zSegs;
    const z = -6.55 + (-8.58 - -6.55) * t;
    // Inner wall hugs the outer edge of the flat nozzle (x = 0.88 + 0.56 = 1.44m)
    const innerX = 1.43;
    const outerX = THREE.MathUtils.lerp(1.94, 1.56, Math.pow(t, 0.92));
    const cx = (innerX + outerX) * 0.5;
    const rx = Math.max(0.04, (outerX - innerX) * 0.5);
    const ryTop = THREE.MathUtils.lerp(0.35, 0.04, Math.pow(t, 0.88));
    const ryBot = THREE.MathUtils.lerp(0.28, 0.03, Math.pow(t, 0.88));

    const ring: Array<[number, number, number, number, number]> = [];
    for (let ri = 0; ri < ringSegs; ri++) {
      const ang = (ri / ringSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const x = cx + ca * rx;
      // Keep bottom flatter, top sharply tapered into stealth chine
      const y = (sa >= 0 ? ryTop : ryBot) * sa + 0.03;
      ring.push([x, y, z, ri / ringSegs, 0.8 + t * 0.18]);
    }
    rings.push(ring);
  }
  return finalizePBRGeometry(buildLoftedGrid(rings, true, true));
}

/**
 * Closed aft bulkhead collar plate at z = -6.82 so the fuselage hull is watertight
 * around the twin nozzle openings.
 */
function buildAftBulkheadCap(): THREE.BufferGeometry {
  const z = F22.nozzleStartZ;
  const st = sampleFuselageStation(z);
  const shape = new THREE.Shape();
  const steps = 28;

  // Starboard upper profile centerline -> chine
  for (let i = 0; i <= steps; i++) {
    const p = fuselageUpperPoint({ ...st, cockpitWellDepth: 0 }, i / steps);
    if (i === 0) shape.moveTo(p.x, p.y);
    else shape.lineTo(p.x, p.y);
  }
  // Starboard lower profile chine -> centerline
  for (let i = steps; i >= 0; i--) {
    const p = fuselageLowerPoint(st, i / steps);
    shape.lineTo(p.x, p.y);
  }
  // Port lower profile centerline -> chine
  for (let i = 1; i <= steps; i++) {
    const p = fuselageLowerPoint(st, i / steps);
    shape.lineTo(-p.x, p.y);
  }
  // Port upper profile chine -> centerline
  for (let i = steps; i >= 1; i--) {
    const p = fuselageUpperPoint({ ...st, cockpitWellDepth: 0 }, i / steps);
    shape.lineTo(-p.x, p.y);
  }
  shape.closePath();

  // Punch hollow twin openings for the F119 exhaust ducts
  for (const side of [1, -1]) {
    const cx = side * F22.nozzleCenterX;
    const hw = F22.nozzleHalfW - 0.03;
    const hh = F22.nozzleHalfH - 0.02;
    const hole = new THREE.Path();
    hole.moveTo(cx - hw, F22.nozzleY - hh);
    hole.lineTo(cx + hw, F22.nozzleY - hh);
    hole.lineTo(cx + hw, F22.nozzleY + hh);
    hole.lineTo(cx - hw, F22.nozzleY + hh);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ShapeGeometry(shape);
  // Rotate so face normal points aft (-Z)
  geo.rotateY(Math.PI);
  geo.translate(0, 0, z + 0.005);
  return finalizePBRGeometry(geo);
}

/**
 * Builds the starboard (+X) diamond main wing with a thin supercritical stealth
 * airfoil profile, deeply embedded inside the fuselage side chine for zero gap.
 */
function buildStarboardWing(): {
  wingGeo: THREE.BufferGeometry;
  tipCapGeo: THREE.BufferGeometry;
  filletGeo: THREE.BufferGeometry;
} {
  const spanSegs = 32;
  const chordHalf = 20; // 20 upper + 20 lower = 40 closed airfoil points
  const rings: Array<Array<[number, number, number, number, number]>> = [];

  for (let si = 0; si <= spanSegs; si++) {
    const tS = si / spanSegs;
    const x = THREE.MathUtils.lerp(F22.wingRootEmbedX, F22.wingTipX, tS);
    const { leZ, teZ, chord } = wingChordBounds(Math.max(1.65, x));
    // Slight wing root fairing thickness ramp near fuselage blend
    const rootFlare = THREE.MathUtils.smoothstep(2.45, 1.35, x) * 0.024;
    const ratio = 0.052 + rootFlare;
    const dihedralY = F22.wingY - tS * 0.055; // Subtle real F-22 negative anhedral (-1.5°)

    const ring: Array<[number, number, number, number, number]> = [];
    // Upper surface LE -> TE
    for (let ci = 0; ci < chordHalf; ci++) {
      const u = ci / (chordHalf - 1);
      const z = THREE.MathUtils.lerp(leZ, teZ, u);
      const ht = stealthAirfoilHalfT(u, chord, ratio);
      ring.push([x, dihedralY + ht * 1.12, z, tS, u]);
    }
    // Lower surface TE -> LE
    for (let ci = chordHalf - 1; ci >= 0; ci--) {
      const u = ci / (chordHalf - 1);
      const z = THREE.MathUtils.lerp(leZ, teZ, u);
      const ht = stealthAirfoilHalfT(u, chord, ratio);
      ring.push([x, dihedralY - ht * 0.88, z, tS, u]);
    }
    rings.push(ring);
  }

  const wingGeo = finalizePBRGeometry(buildLoftedGrid(rings, true, true));

  // Solid wingtip bevel cap sealing the airfoil tip cleanly
  const tipX = F22.wingTipX;
  const { leZ, teZ, chord } = wingChordBounds(tipX);
  const tipY = F22.wingY - 0.055;
  const capShape = new THREE.Shape();
  for (let ci = 0; ci < chordHalf; ci++) {
    const u = ci / (chordHalf - 1);
    const z = THREE.MathUtils.lerp(leZ, teZ, u);
    const ht = stealthAirfoilHalfT(u, chord, 0.052);
    if (ci === 0) capShape.moveTo(z, tipY + ht * 1.12);
    else capShape.lineTo(z, tipY + ht * 1.12);
  }
  for (let ci = chordHalf - 1; ci >= 0; ci--) {
    const u = ci / (chordHalf - 1);
    const z = THREE.MathUtils.lerp(leZ, teZ, u);
    const ht = stealthAirfoilHalfT(u, chord, 0.052);
    capShape.lineTo(z, tipY - ht * 0.88);
  }
  capShape.closePath();

  const tipCapGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  tipCapGeo.rotateY(-Math.PI / 2);
  tipCapGeo.translate(tipX + 0.04, 0, 0);
  finalizePBRGeometry(tipCapGeo);

  // Subtle blended wing-root fillet collar seating smoothly over the fuselage chine junction
  const filletRings: Array<Array<[number, number, number, number, number]>> = [];
  const fzSegs = 24;
  const fxSegs = 12;
  for (let zi = 0; zi <= fzSegs; zi++) {
    const tZ = zi / fzSegs;
    const z = THREE.MathUtils.lerp(2.75, -4.75, tZ);
    const env = Math.sin(tZ * Math.PI);
    const rootX = sampleFuselageStation(z).halfWidth - 0.16;
    const ring: Array<[number, number, number, number, number]> = [];
    for (let xi = 0; xi <= fxSegs; xi++) {
      const u = xi / fxSegs;
      const x = rootX + u * 0.65;
      const y = fuselageSolidUpperY(x, z) * (1 - u) + (F22.wingY + 0.08 * env) * u + 0.055 * env * Math.sin(u * Math.PI);
      ring.push([x, y, z, 0.6 + u * 0.25, tZ]);
    }
    filletRings.push(ring);
  }
  const filletGeo = finalizePBRGeometry(buildLoftedGrid(filletRings, false, false));

  return { wingGeo, tipCapGeo, filletGeo };
}

/**
 * Builds the starboard (+X) outward-canted (28°) vertical stabilizer (deriva)
 * seated flush onto the aft dorsal engine boom fairing.
 */
function buildStarboardVerticalTail(): { tailGeo: THREE.BufferGeometry; tipCapGeo: THREE.BufferGeometry; filletGeo: THREE.BufferGeometry } {
  const spanSegs = 22;
  const chordHalf = 16;
  const sinC = Math.sin(F22.vtailCantRad);
  const cosC = Math.cos(F22.vtailCantRad);
  const rings: Array<Array<[number, number, number, number, number]>> = [];

  for (let si = 0; si <= spanSegs; si++) {
    const tS = si / spanSegs;
    // Start slightly embedded inside dorsal boom (h = -0.22m) so zero gap ever shows
    const h = THREE.MathUtils.lerp(-0.22, F22.vtailHeight, tS);
    const leZ = THREE.MathUtils.lerp(F22.vtailRootLeZ, F22.vtailTipLeZ, tS);
    const teZ = THREE.MathUtils.lerp(F22.vtailRootTeZ, F22.vtailTipTeZ, tS);
    const chord = Math.max(0.25, leZ - teZ);
    const cx = F22.vtailRootX + h * sinC;
    const cy = 0.36 + h * cosC;

    const ring: Array<[number, number, number, number, number]> = [];
    // Outer face (+normal along cant)
    for (let ci = 0; ci < chordHalf; ci++) {
      const u = ci / (chordHalf - 1);
      const z = THREE.MathUtils.lerp(leZ, teZ, u);
      const ht = stealthAirfoilHalfT(u, chord, 0.048);
      ring.push([cx + ht * cosC, cy - ht * sinC, z, tS, u]);
    }
    // Inner face
    for (let ci = chordHalf - 1; ci >= 0; ci--) {
      const u = ci / (chordHalf - 1);
      const z = THREE.MathUtils.lerp(leZ, teZ, u);
      const ht = stealthAirfoilHalfT(u, chord, 0.048);
      ring.push([cx - ht * cosC, cy + ht * sinC, z, tS, u]);
    }
    rings.push(ring);
  }
  const tailGeo = finalizePBRGeometry(buildLoftedGrid(rings, false, true));

  // Aerodynamic tip cap with beveled stealth edge
  const tipX = F22.vtailRootX + F22.vtailHeight * sinC;
  const tipY = 0.36 + F22.vtailHeight * cosC;
  const tipChord = F22.vtailTipLeZ - F22.vtailTipTeZ;
  const capShape = new THREE.Shape();
  for (let ci = 0; ci < chordHalf; ci++) {
    const u = ci / (chordHalf - 1);
    const z = THREE.MathUtils.lerp(F22.vtailTipLeZ, F22.vtailTipTeZ, u);
    const ht = stealthAirfoilHalfT(u, tipChord, 0.048);
    if (ci === 0) capShape.moveTo(z, ht);
    else capShape.lineTo(z, ht);
  }
  for (let ci = chordHalf - 1; ci >= 0; ci--) {
    const u = ci / (chordHalf - 1);
    const z = THREE.MathUtils.lerp(F22.vtailTipLeZ, F22.vtailTipTeZ, u);
    const ht = stealthAirfoilHalfT(u, tipChord, 0.048);
    capShape.lineTo(z, -ht);
  }
  capShape.closePath();

  const tipCapGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  tipCapGeo.rotateZ(Math.PI / 2);
  tipCapGeo.rotateY(Math.PI / 2);
  tipCapGeo.rotateZ(-F22.vtailCantRad);
  tipCapGeo.translate(tipX, tipY, 0);
  finalizePBRGeometry(tipCapGeo);

  // Molded dorsal base fillet locking the canted fin solidly into the fuselage shoulder
  const filletShape = new THREE.Shape();
  filletShape.moveTo(-4.15, 0.0);
  filletShape.lineTo(-7.95, 0.0);
  filletShape.lineTo(-7.88, 0.24);
  filletShape.lineTo(-4.52, 0.19);
  filletShape.closePath();
  const filletGeo = new THREE.ExtrudeGeometry(filletShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 3,
  });
  filletGeo.rotateY(-Math.PI / 2);
  filletGeo.translate(F22.vtailRootX + 0.09, 0.24, 0);
  finalizePBRGeometry(filletGeo);

  return { tailGeo, tipCapGeo, filletGeo };
}

/**
 * Builds the starboard (+X) all-moving horizontal stabilator (estabilizador)
 * with parallel stealth leading/trailing sweeps and cylindrical titanium pivot shaft.
 */
function buildStarboardStabilator(): { stabGeo: THREE.BufferGeometry; tipCapGeo: THREE.BufferGeometry; shaftGeo: THREE.BufferGeometry } {
  const spanSegs = 20;
  const chordHalf = 14;
  const rings: Array<Array<[number, number, number, number, number]>> = [];

  for (let si = 0; si <= spanSegs; si++) {
    const tS = si / spanSegs;
    const x = THREE.MathUtils.lerp(F22.stabRootX, F22.stabTipX, tS);
    const leZ = THREE.MathUtils.lerp(F22.stabRootLeZ, F22.stabTipLeZ, tS);
    const teZ = THREE.MathUtils.lerp(F22.stabRootTeZ, F22.stabTipTeZ, tS);
    const chord = Math.max(0.2, leZ - teZ);
    const y = F22.stabY - tS * 0.03;

    const ring: Array<[number, number, number, number, number]> = [];
    for (let ci = 0; ci < chordHalf; ci++) {
      const u = ci / (chordHalf - 1);
      const z = THREE.MathUtils.lerp(leZ, teZ, u);
      const ht = stealthAirfoilHalfT(u, chord, 0.046);
      ring.push([x, y + ht, z, tS, u]);
    }
    for (let ci = chordHalf - 1; ci >= 0; ci--) {
      const u = ci / (chordHalf - 1);
      const z = THREE.MathUtils.lerp(leZ, teZ, u);
      const ht = stealthAirfoilHalfT(u, chord, 0.046);
      ring.push([x, y - ht, z, tS, u]);
    }
    rings.push(ring);
  }
  const stabGeo = finalizePBRGeometry(buildLoftedGrid(rings, true, true));

  const tipChord = F22.stabTipLeZ - F22.stabTipTeZ;
  const capShape = new THREE.Shape();
  for (let ci = 0; ci < chordHalf; ci++) {
    const u = ci / (chordHalf - 1);
    const z = THREE.MathUtils.lerp(F22.stabTipLeZ, F22.stabTipTeZ, u);
    const ht = stealthAirfoilHalfT(u, tipChord, 0.046);
    if (ci === 0) capShape.moveTo(z, F22.stabY - 0.03 + ht);
    else capShape.lineTo(z, F22.stabY - 0.03 + ht);
  }
  for (let ci = chordHalf - 1; ci >= 0; ci--) {
    const u = ci / (chordHalf - 1);
    const z = THREE.MathUtils.lerp(F22.stabTipLeZ, F22.stabTipTeZ, u);
    const ht = stealthAirfoilHalfT(u, tipChord, 0.046);
    capShape.lineTo(z, F22.stabY - 0.03 - ht);
  }
  capShape.closePath();

  const tipCapGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  tipCapGeo.rotateY(-Math.PI / 2);
  tipCapGeo.translate(F22.stabTipX + 0.035, 0, 0);
  finalizePBRGeometry(tipCapGeo);

  // Heavy cylindrical titanium pivot trunnion bridging cleanly from aft boom wall into stabilator root
  const shaftGeo = new THREE.CylinderGeometry(0.115, 0.13, 0.65, 20);
  shaftGeo.rotateZ(Math.PI / 2);
  shaftGeo.translate(1.52, F22.stabY, -6.78);
  finalizePBRGeometry(shaftGeo);

  return { stabGeo, tipCapGeo, shaftGeo };
}

/**
 * Adds recessed navigation position lights on wingtips, vertical tail strobes,
 * beaver-tail white aft lights, and slim low-vis green electroluminescent slime strips.
 */
function buildWingAndBodyLights(mats: AirframeMaterials): THREE.Group {
  const lights = new THREE.Group();
  lights.name = 'Navigation_And_Formation_Lights';

  // Integrated wingtip navigation lights (port red, starboard green) recessed cleanly into LE tip
  const tipLensGeo = new THREE.BoxGeometry(0.085, 0.055, 0.34);
  const tipBezelGeo = new THREE.BoxGeometry(0.095, 0.068, 0.38);

  for (const side of [1, -1]) {
    const bezel = new THREE.Mesh(tipBezelGeo, mats.titanium);
    bezel.position.set(side * (F22.wingTipX + 0.015), F22.wingY - 0.055, -2.28);
    bezel.rotation.y = side * -0.18;
    lights.add(bezel);

    const lens = new THREE.Mesh(tipLensGeo, side === 1 ? mats.navGreen : mats.navRed);
    lens.position.set(side * (F22.wingTipX + 0.025), F22.wingY - 0.055, -2.28);
    lens.rotation.y = side * -0.18;
    lights.add(lens);

    // Small trailing-edge white formation corner lights on outer tail boom
    const aftLight = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), mats.navWhite);
    aftLight.scale.set(0.9, 0.55, 1.3);
    aftLight.position.set(side * 1.56, 0.05, -8.54);
    lights.add(aftLight);

    // Anti-collision beacon / strobe on vertical tail tip fairing
    const sinC = Math.sin(F22.vtailCantRad);
    const cosC = Math.cos(F22.vtailCantRad);
    const vtx = side * (F22.vtailRootX + F22.vtailHeight * sinC + 0.01);
    const vty = 0.36 + F22.vtailHeight * cosC + 0.02;
    const beacon = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.14, 6, 12), side === 1 ? mats.navWhite : mats.navRed);
    beacon.rotation.x = Math.PI / 2;
    beacon.rotation.z = side * -F22.vtailCantRad;
    beacon.position.set(vtx, vty, -7.82);
    lights.add(beacon);

    // Signature F-22 low-vis green electroluminescent slime formation strips
    const cheekStrip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.032, 0.58), mats.slimeLight);
    cheekStrip.position.set(side * (sampleFuselageStation(5.6).halfWidth - 0.02), 0.12, 5.6);
    cheekStrip.rotation.y = side * 0.21;
    lights.add(cheekStrip);

    const tailStrip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.042, 0.68), mats.slimeLight);
    tailStrip.position.set(side * (F22.vtailRootX + 1.38 * sinC + 0.04), 0.36 + 1.38 * cosC, -7.05);
    tailStrip.rotation.z = side * -F22.vtailCantRad;
    lights.add(tailStrip);

    const wingTipStrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.52), mats.slimeLight);
    wingTipStrip.position.set(side * (F22.wingTipX + 0.012), F22.wingY - 0.055, -2.84);
    lights.add(wingTipStrip);
  }

  return lights;
}

/** Builds physical thin panel-groove seam ribs on key dorsal surfaces (control surfaces, nose ring). */
function buildRaisedAndRecessedPanelSeams(mats: AirframeMaterials): THREE.Group {
  const seams = new THREE.Group();
  seams.name = 'Airframe_Panel_Seams';

  // Radome dielectric ring collar at z = 6.95
  const st = sampleFuselageStation(F22.radomeSeamZ);
  const ringPts: THREE.Vector3[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const p = fuselageUpperPoint({ ...st, cockpitWellDepth: 0 }, i / steps);
    ringPts.push(new THREE.Vector3(p.x, p.y + 0.004, F22.radomeSeamZ));
  }
  for (let i = steps; i >= 0; i--) {
    const p = fuselageLowerPoint(st, i / steps);
    ringPts.push(new THREE.Vector3(p.x, p.y - 0.004, F22.radomeSeamZ));
  }
  for (let i = 1; i <= steps; i++) {
    const p = fuselageLowerPoint(st, i / steps);
    ringPts.push(new THREE.Vector3(-p.x, p.y - 0.004, F22.radomeSeamZ));
  }
  for (let i = steps; i >= 0; i--) {
    const p = fuselageUpperPoint({ ...st, cockpitWellDepth: 0 }, i / steps);
    ringPts.push(new THREE.Vector3(-p.x, p.y + 0.004, F22.radomeSeamZ));
  }
  const radomeCurve = new THREE.CatmullRomCurve3(ringPts, true);
  const radomeBand = new THREE.Mesh(new THREE.TubeGeometry(radomeCurve, 96, 0.011, 6, true), mats.darkSeam);
  radomeBand.name = 'Radome_Seam_Band';
  seams.add(radomeBand);

  // Wing leading-edge slat & trailing-edge flaperon structural seam trims (starboard + mirrored)
  const makeWingSeam = (uChord: number, xStart: number, xEnd: number, radius: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const x = THREE.MathUtils.lerp(xStart, xEnd, t);
      const { leZ, teZ, chord } = wingChordBounds(x);
      const z = THREE.MathUtils.lerp(leZ, teZ, uChord);
      const ht = stealthAirfoilHalfT(uChord, chord, 0.052);
      const wingY = F22.wingY - ((x - F22.wingRootEmbedX) / (F22.wingTipX - F22.wingRootEmbedX)) * 0.055;
      pts.push(new THREE.Vector3(x, wingY + ht * 1.12 + 0.003, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return finalizePBRGeometry(new THREE.TubeGeometry(curve, 24, radius, 5, false));
  };

  seams.add(createMirroredPair('Wing_LE_Flap_Seam', makeWingSeam(0.16, 2.05, 6.55, 0.008), mats.darkSeam, false, false));
  seams.add(createMirroredPair('Wing_Flaperon_Seam', makeWingSeam(0.76, 2.05, 6.55, 0.008), mats.darkSeam, false, false));
  seams.add(createMirroredPair('Wing_Tip_Aileron_Seam', makeWingSeam(0.84, 4.45, 6.58, 0.007), mats.darkSeam, false, false));

  return seams;
}

export function buildF22Airframe(mats: AirframeMaterials): THREE.Group {
  const airframe = new THREE.Group();
  airframe.name = 'F22_Airframe';

  // 1. Nose Radome (dielectric fiberglass smooth grey from tip 9.45 -> seam 6.95)
  const radomeUpper = buildFuselageHalfUpper(F22.noseZ, F22.radomeSeamZ, 26, 24);
  const radomeLower = buildFuselageHalfLower(F22.noseZ, F22.radomeSeamZ, 26, 22);
  airframe.add(createMirroredPair('Radome_Upper', radomeUpper, mats.radome));
  airframe.add(createMirroredPair('Radome_Lower', radomeLower, mats.radome));

  // Fine metallic tip pitot needle at exact nose tip
  const pitot = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.16, 12), mats.titanium);
  pitot.rotation.x = Math.PI / 2;
  pitot.position.set(0, -0.02, F22.noseZ + 0.06);
  pitot.name = 'Nose_Tip_Probe';
  airframe.add(pitot);

  // 2. Continuous Faceted Lofted Main Fuselage (6.95 -> -6.82, mirrored across X = 0)
  const mainUpper = buildFuselageHalfUpper(F22.radomeSeamZ, F22.nozzleStartZ, 96, 34);
  const mainLower = buildFuselageHalfLower(F22.radomeSeamZ, F22.nozzleStartZ, 96, 30);
  airframe.add(createMirroredPair('Fuselage_Upper', mainUpper, mats.fuselage));
  airframe.add(createMirroredPair('Fuselage_Lower', mainLower, mats.fuselage));

  // 3. Aft Beaver-Tail Center Boom & Outer Engine Boom Fairings + Watertight Bulkhead Cap
  const centerBoom = new THREE.Mesh(buildAftCenterBoom(), mats.fuselage);
  centerBoom.name = 'Aft_Center_Boom';
  centerBoom.castShadow = true;
  centerBoom.receiveShadow = true;
  airframe.add(centerBoom);

  airframe.add(createMirroredPair('Aft_Outer_Boom', buildOuterTailBoomStarboard(), mats.fuselage));

  const bulkheadCap = new THREE.Mesh(buildAftBulkheadCap(), mats.titanium);
  bulkheadCap.name = 'Aft_Bulkhead_Cap';
  bulkheadCap.receiveShadow = true;
  airframe.add(bulkheadCap);

  // 4. Diamond Main Wings + Root Fillets + Tip Caps (mirrored)
  const { wingGeo, tipCapGeo, filletGeo } = buildStarboardWing();
  airframe.add(createMirroredPair('Main_Wing', wingGeo, mats.wing));
  airframe.add(createMirroredPair('Wing_Tip_Cap', tipCapGeo, mats.wing));
  airframe.add(createMirroredPair('Wing_Root_Fillet', filletGeo, mats.fuselage));

  // 5. Twin Outward-Canted Vertical Stabilizers (28° cant, mirrored)
  const { tailGeo, tipCapGeo: vTipCap, filletGeo: vFillet } = buildStarboardVerticalTail();
  airframe.add(createMirroredPair('Vertical_Tail', tailGeo, mats.wing));
  airframe.add(createMirroredPair('Vertical_Tail_Tip', vTipCap, mats.wing));
  airframe.add(createMirroredPair('Vertical_Tail_Fillet', vFillet, mats.fuselage));

  // 6. Twin All-Moving Horizontal Stabilators + Titanium Pivot Trunnions (mirrored & articulated)
  const { stabGeo, tipCapGeo: sTipCap, shaftGeo } = buildStarboardStabilator();
  const stabShaftZ = -6.78;
  const stabPair = createMirroredPair('Horizontal_Stabilator', stabGeo, mats.wing);
  const stabTipPair = createMirroredPair('Stabilator_Tip', sTipCap, mats.wing);

  const stabPivotR = new THREE.Group();
  stabPivotR.name = 'Stabilator_Pivot_R';
  stabPivotR.position.set(0, F22.stabY, stabShaftZ);
  const sMeshR = stabPair.getObjectByName('Horizontal_Stabilator_R')!;
  const sTipR = stabTipPair.getObjectByName('Stabilator_Tip_R')!;
  sMeshR.position.set(0, -F22.stabY, -stabShaftZ);
  sTipR.position.set(0, -F22.stabY, -stabShaftZ);
  stabPivotR.add(sMeshR, sTipR);

  const stabPivotL = new THREE.Group();
  stabPivotL.name = 'Stabilator_Pivot_L';
  stabPivotL.position.set(0, F22.stabY, stabShaftZ);
  const sMeshL = stabPair.getObjectByName('Horizontal_Stabilator_L')!;
  const sTipL = stabTipPair.getObjectByName('Stabilator_Tip_L')!;
  sMeshL.position.set(0, -F22.stabY, -stabShaftZ);
  sTipL.position.set(0, -F22.stabY, -stabShaftZ);
  stabPivotL.add(sMeshL, sTipL);

  airframe.add(stabPivotR, stabPivotL);
  airframe.add(createMirroredPair('Stabilator_Pivot_Shaft', shaftGeo, mats.titanium));

  // 7. Physical Panel Seams & Integrated Navigation/Formation Lights
  airframe.add(buildRaisedAndRecessedPanelSeams(mats));
  airframe.add(buildWingAndBodyLights(mats));

  return airframe;
}
