/**
 * F-22 Raptor Single-Source-of-Truth Coordinate System (meters, 1:1 scale)
 *
 *  +Z = Nose (forward, tip at +9.45m)
 *  -Z = Tail (aft, nozzle tips at -8.85m)
 *  +Y = Up
 *  +X = Starboard (right wing, tip at +6.78m)
 *  -X = Port (left wing, tip at -6.78m)
 *
 *  Wingspan: ~13.56m  |  Length: ~18.90m  |  Height (gear up): ~4.1m / gear down: ~5.08m
 */

export const F22 = {
  noseZ: 9.45,
  radomeSeamZ: 6.95,
  cockpitFrontZ: 5.55,
  cockpitRearZ: 1.75,
  intakeLipTopZ: 4.35,
  intakeLipBotZ: 3.72,
  intakeEndZ: 2.35,
  wingRootLeZ: 2.65,
  wingRootTeZ: -4.75,
  wingTipLeZ: -2.02,
  wingTipTeZ: -3.28,
  wingTipX: 6.78,
  wingRootEmbedX: 1.25,
  wingY: 0.04,
  stabRootLeZ: -5.45,
  stabRootTeZ: -7.78,
  stabTipLeZ: -7.85,
  stabTipTeZ: -8.98,
  stabRootX: 1.56,
  stabTipX: 4.38,
  stabY: 0.06,
  vtailRootLeZ: -4.45,
  vtailRootTeZ: -7.85,
  vtailTipLeZ: -7.25,
  vtailTipTeZ: -8.45,
  vtailRootX: 1.38,
  vtailHeight: 2.28,
  vtailCantRad: (28 * Math.PI) / 180,
  nozzleCenterX: 0.88,
  nozzleStartZ: -6.82,
  nozzleEndZ: -8.48,
  nozzleY: 0.02,
  nozzleHalfW: 0.56,
  nozzleHalfH: 0.31,
  aftBoomTipZ: -8.52,
  bellyRefY: -0.58,
  gearGroundY: -2.28,
} as const;

export interface FuselageStation {
  z: number;
  halfWidth: number;
  chineY: number;
  topY: number;
  botY: number;
  shoulderX: number; // fraction [0..1] of halfWidth
  shoulderY: number; // dorsal deck ridge height (near centerline engine hump)
  bellyFlat: number; // [0..1] flatness across ventral weapons bay
  engineHump: number; // height of twin-engine dorsal fairing bump
  engineX: number; // lateral offset of engine hump center
  cockpitWellDepth: number; // depth of cockpit cutout [0 = no cutout]
  cockpitHalfW: number; // half-width of cockpit cutout
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Piece-wise smooth spline lookup over control stations ordered from nose (+Z) to tail (-Z). */
interface KeyStation {
  z: number;
  hw: number;
  chineY: number;
  topY: number;
  botY: number;
  shoulderX: number;
  shoulderY: number;
  bellyFlat: number;
  engineHump: number;
  engineX: number;
}

const KEY_STATIONS: KeyStation[] = [
  // Sharp stealth nose tip
  { z: 9.45, hw: 0.008, chineY: -0.02, topY: 0.0, botY: -0.04, shoulderX: 0.55, shoulderY: -0.005, bellyFlat: 0.25, engineHump: 0.0, engineX: 0.35 },
  { z: 9.10, hw: 0.145, chineY: -0.03, topY: 0.075, botY: -0.105, shoulderX: 0.55, shoulderY: 0.04, bellyFlat: 0.35, engineHump: 0.0, engineX: 0.35 },
  { z: 8.50, hw: 0.34, chineY: -0.045, topY: 0.19, botY: -0.215, shoulderX: 0.54, shoulderY: 0.125, bellyFlat: 0.45, engineHump: 0.0, engineX: 0.35 },
  { z: 7.75, hw: 0.56, chineY: -0.055, topY: 0.33, botY: -0.345, shoulderX: 0.52, shoulderY: 0.24, bellyFlat: 0.55, engineHump: 0.0, engineX: 0.40 },
  { z: 6.95, hw: 0.77, chineY: -0.055, topY: 0.47, botY: -0.46, shoulderX: 0.50, shoulderY: 0.36, bellyFlat: 0.65, engineHump: 0.0, engineX: 0.45 },
  // Forward avionics & canopy nose sill
  { z: 6.00, hw: 0.96, chineY: -0.05, topY: 0.59, botY: -0.56, shoulderX: 0.48, shoulderY: 0.47, bellyFlat: 0.72, engineHump: 0.0, engineX: 0.50 },
  { z: 5.55, hw: 1.03, chineY: -0.04, topY: 0.62, botY: -0.60, shoulderX: 0.47, shoulderY: 0.51, bellyFlat: 0.76, engineHump: 0.0, engineX: 0.54 },
  // Cockpit midsection (chine swells toward intake shoulder)
  { z: 4.55, hw: 1.18, chineY: -0.02, topY: 0.65, botY: -0.64, shoulderX: 0.46, shoulderY: 0.56, bellyFlat: 0.80, engineHump: 0.02, engineX: 0.58 },
  { z: 3.60, hw: 1.44, chineY: 0.01, topY: 0.73, botY: -0.66, shoulderX: 0.50, shoulderY: 0.63, bellyFlat: 0.84, engineHump: 0.08, engineX: 0.68 },
  { z: 2.65, hw: 1.88, chineY: 0.04, topY: 0.84, botY: -0.66, shoulderX: 0.56, shoulderY: 0.69, bellyFlat: 0.88, engineHump: 0.16, engineX: 0.80 },
  // Mid fuselage blending into wide lifting body & twin engine humps
  { z: 1.75, hw: 2.12, chineY: 0.04, topY: 0.90, botY: -0.65, shoulderX: 0.62, shoulderY: 0.66, bellyFlat: 0.92, engineHump: 0.24, engineX: 0.86 },
  { z: 0.40, hw: 2.18, chineY: 0.04, topY: 0.82, botY: -0.64, shoulderX: 0.65, shoulderY: 0.61, bellyFlat: 0.94, engineHump: 0.30, engineX: 0.88 },
  { z: -1.10, hw: 2.16, chineY: 0.04, topY: 0.72, botY: -0.62, shoulderX: 0.66, shoulderY: 0.56, bellyFlat: 0.92, engineHump: 0.34, engineX: 0.88 },
  { z: -2.60, hw: 2.12, chineY: 0.04, topY: 0.65, botY: -0.58, shoulderX: 0.66, shoulderY: 0.53, bellyFlat: 0.88, engineHump: 0.36, engineX: 0.88 },
  { z: -4.20, hw: 2.02, chineY: 0.04, topY: 0.58, botY: -0.52, shoulderX: 0.68, shoulderY: 0.49, bellyFlat: 0.80, engineHump: 0.36, engineX: 0.88 },
  // Aft engine deck & vertical tail root booms
  { z: -5.45, hw: 1.88, chineY: 0.04, topY: 0.50, botY: -0.45, shoulderX: 0.72, shoulderY: 0.45, bellyFlat: 0.68, engineHump: 0.34, engineX: 0.88 },
  { z: -6.40, hw: 1.76, chineY: 0.04, topY: 0.44, botY: -0.40, shoulderX: 0.75, shoulderY: 0.41, bellyFlat: 0.58, engineHump: 0.30, engineX: 0.88 },
  { z: -6.82, hw: 1.70, chineY: 0.03, topY: 0.41, botY: -0.38, shoulderX: 0.77, shoulderY: 0.39, bellyFlat: 0.54, engineHump: 0.28, engineX: 0.88 },
];

export function sampleFuselageStation(z: number): FuselageStation {
  const cz = Math.max(KEY_STATIONS[KEY_STATIONS.length - 1].z, Math.min(KEY_STATIONS[0].z, z));

  let i0 = 0;
  for (let i = 0; i < KEY_STATIONS.length - 1; i++) {
    if (cz <= KEY_STATIONS[i].z && cz >= KEY_STATIONS[i + 1].z) {
      i0 = i;
      break;
    }
  }
  const iPrev = Math.max(0, i0 - 1);
  const iNext = Math.min(KEY_STATIONS.length - 1, i0 + 1);
  const iNext2 = Math.min(KEY_STATIONS.length - 1, i0 + 2);

  const s0 = KEY_STATIONS[i0];
  const s1 = KEY_STATIONS[iNext];
  const span = s0.z - s1.z;
  const t = span > 1e-6 ? clamp01((s0.z - cz) / span) : 0;

  // Catmull-Rom interpolation helper for smooth longitudinal lofting without kinks
  const cr = (p0: number, p1: number, p2: number, p3: number, u: number) => {
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * u +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
    );
  };

  const interp = (k: keyof KeyStation) => {
    const v = cr(KEY_STATIONS[iPrev][k], s0[k], s1[k], KEY_STATIONS[iNext2][k], t);
    // Keep nose very crisp near tip
    if (cz > 8.6) return lerp(s0[k], s1[k], t);
    return v;
  };

  // Recessed cockpit well depth between front windshield sill and aft bulkhead
  let cockpitWellDepth = 0;
  let cockpitHalfW = 0;
  if (cz < 5.38 && cz > 2.02) {
    const frontFade = smoothstep(5.38, 4.95, cz);
    const rearFade = smoothstep(2.02, 2.38, cz);
    const wellEnv = frontFade * rearFade;
    const seatZone = smoothstep(4.5, 3.8, cz);
    cockpitWellDepth = wellEnv * (0.48 + 0.14 * seatZone);
    cockpitHalfW = 0.44 * (0.76 + 0.24 * Math.sin(((cz - 2.02) / (5.38 - 2.02)) * Math.PI));
  }

  return {
    z: cz,
    halfWidth: Math.max(0.008, interp('hw')),
    chineY: interp('chineY'),
    topY: interp('topY'),
    botY: interp('botY'),
    shoulderX: clamp01(interp('shoulderX')),
    shoulderY: interp('shoulderY'),
    bellyFlat: clamp01(interp('bellyFlat')),
    engineHump: Math.max(0, interp('engineHump')),
    engineX: interp('engineX'),
    cockpitWellDepth,
    cockpitHalfW,
  };
}

/**
 * Evaluate exact upper surface height Y at (xAbs, z) for tight seating of canopy,
 * vertical tails, hatches, antennas, and panel seams.
 */
export function fuselageUpperPoint(
  st: FuselageStation,
  uTop: number, // 0 = centerline top, 1 = sharp chine edge
): { x: number; y: number } {
  const hw = st.halfWidth;
  const x = uTop * hw;

  // Faceted stealth crown blending into twin engine humps aft of cockpit
  const baseCrown = lerp(st.topY, st.chineY, Math.pow(uTop, 1.48));

  // Shoulder crease characteristic of the F-22 diamond-chine cross-section
  const sDist = Math.abs(uTop - st.shoulderX);
  const creaseLift =
    Math.exp(-(sDist * sDist) / 0.05) * (st.shoulderY - lerp(st.topY, st.chineY, Math.pow(st.shoulderX, 1.48))) * 0.55;

  // Twin buried F119 engine nacelles create two smooth subtle dorsal ridges
  const eCenterU = hw > 0.25 ? st.engineX / hw : 0.4;
  const eDist = (uTop - eCenterU) / 0.27;
  const engineBump = st.engineHump * Math.exp(-eDist * eDist) * smoothstep(0.02, 0.14, uTop) * smoothstep(1.0, 0.78, uTop);

  // Subtle flat spine valley between the two engine nacelles aft of cockpit
  let y = baseCrown + creaseLift + engineBump;
  if (st.z < 1.65 && uTop < 0.28) {
    const valley = (1 - uTop / 0.28) * smoothstep(1.65, -0.5, st.z) * 0.13;
    y -= valley * (1 - smoothstep(-6.2, -6.82, st.z) * 0.4);
  }

  // Slight stealth chine bevel flare right at the knife-edge
  if (uTop > 0.85) {
    const f = (uTop - 0.85) / 0.15;
    y = lerp(y, st.chineY, f * f * 0.45);
  }

  // Carve hollow cockpit tub right on upper centerline when inside cockpit station range
  if (st.cockpitWellDepth > 0.001 && x < st.cockpitHalfW + 0.08) {
    const wallT = smoothstep(st.cockpitHalfW + 0.05, st.cockpitHalfW - 0.03, x);
    const sillRim = Math.exp(-Math.pow((x - (st.cockpitHalfW + 0.02)) / 0.035, 2)) * 0.035;
    y = y + sillRim - st.cockpitWellDepth * wallT;
  }

  return { x, y };
}

/**
 * Evaluate exact lower surface height Y at (xAbs, z) from centerline belly (uBot=0)
 * out to sharp chine edge (uBot=1).
 */
export function fuselageLowerPoint(st: FuselageStation, uBot: number): { x: number; y: number } {
  const hw = st.halfWidth;
  const x = uBot * hw;

  // Flat bottom across central weapons bays, angled bevel rising cleanly to chine
  const flatEdge = 0.22 + 0.44 * st.bellyFlat;
  let y: number;
  if (uBot <= flatEdge) {
    const ft = uBot / Math.max(0.01, flatEdge);
    y = lerp(st.botY, st.botY + 0.045, ft * ft);
  } else {
    const bt = (uBot - flatEdge) / Math.max(0.01, 1 - flatEdge);
    // Crisp stealth faceted lower bevel curve
    y = lerp(st.botY + 0.045, st.chineY, Math.pow(bt, 1.12));
  }

  // Shallow twin engine belly tunnel sculpting aft of mid-fuselage
  if (st.z < 1.2) {
    const eCenterU = hw > 0.25 ? st.engineX / hw : 0.4;
    const eDist = (uBot - eCenterU) / 0.24;
    const tunnelBulge = smoothstep(1.2, -2.5, st.z) * 0.095 * Math.exp(-eDist * eDist);
    y -= tunnelBulge;
  }

  return { x, y };
}

/** Smooth canopy outer height profile above the fuselage sill line (centerline x=0). */
export function canopyCrownY(z: number): number {
  const z0 = F22.cockpitFrontZ; // 5.55
  const z1 = F22.cockpitRearZ; // 1.75
  if (z >= z0 || z <= z1) return sampleFuselageStation(z).topY;
  const t = (z0 - z) / (z0 - z1); // 0 = front windscreen tip, 1 = rear fairing merge
  // Iconic F-22 forward-biased teardrop bubble profile
  const arch = Math.pow(Math.sin(t * Math.PI), 0.72) * (1.0 - 0.14 * t);
  const frontSlope = smoothstep(0.0, 0.28, t);
  const baseLine = lerp(sampleFuselageStation(z0).topY, sampleFuselageStation(z1).topY, t);
  return baseLine + (0.76 * arch * (0.55 + 0.45 * frontSlope));
}

/** Canopy half-width along Z so its titanium sill frame seats flush on the fuselage deck. */
export function canopyHalfWidth(z: number): number {
  const z0 = F22.cockpitFrontZ;
  const z1 = F22.cockpitRearZ;
  if (z >= z0 || z <= z1) return 0.0;
  const t = (z0 - z) / (z0 - z1);
  return 0.495 * Math.pow(Math.sin(t * Math.PI), 0.62) * (1.0 - 0.08 * t);
}

/** Exact canopy sill Y where glass frame meets fuselage coaming. */
export function canopySillY(z: number): number {
  const st = sampleFuselageStation(z);
  const cw = canopyHalfWidth(z);
  const u = Math.min(0.95, Math.max(0.05, (cw + 0.04) / Math.max(0.2, st.halfWidth)));
  // Evaluate outside cockpit cutout rim so frame locks snugly onto skin
  const noCut: FuselageStation = { ...st, cockpitWellDepth: 0 };
  return fuselageUpperPoint(noCut, u).y - 0.015;
}

/** Evaluate exact fuselage surface height with NO cockpit cutout (for seating canopy sill / hatches). */
export function fuselageSolidUpperY(xAbs: number, z: number): number {
  const st = sampleFuselageStation(z);
  const noCut: FuselageStation = { ...st, cockpitWellDepth: 0 };
  const u = clamp01(xAbs / Math.max(0.05, st.halfWidth));
  return fuselageUpperPoint(noCut, u).y;
}

/** Diamond wing leading & trailing edge Z coordinates at spanwise X >= 0. */
export function wingChordBounds(xAbs: number): { leZ: number; teZ: number; chord: number } {
  const t = clamp01((xAbs - 1.65) / (F22.wingTipX - 1.65));
  const leZ = lerp(F22.wingRootLeZ, F22.wingTipLeZ, t);
  const teZ = lerp(F22.wingRootTeZ, F22.wingTipTeZ, t);
  return { leZ, teZ, chord: Math.max(0.2, leZ - teZ) };
}

/** Supercritical thin stealth airfoil thickness ratio (half-thickness in meters). */
export function stealthAirfoilHalfT(uChord: number, chord: number, maxRatio = 0.052): number {
  const u = clamp01(uChord);
  // Crisp biconvex-supercritical hybrid: sharper stealth LE/TE than civil NACA
  const thick =
    maxRatio *
    chord *
    (1.42 * Math.sqrt(u) * (1 - u) * (1.0 - 0.16 * u) + 0.18 * Math.sin(u * Math.PI));
  return Math.max(0.0025, thick * 0.5);
}
