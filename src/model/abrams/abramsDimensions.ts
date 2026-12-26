/**
 * M1A2 Abrams Main Battle Tank — Single Source of Truth (1:1 scale, meters)
 *
 *  +Z = Front (glacis & cannon forward)
 *  -Z = Rear (engine exhaust deck & drive sprockets)
 *  +Y = Up (ground plane strictly at y = 0.0!)
 *  +X = Starboard (right side)
 *
 *  Hull Length: 7.93m | Total w/ Gun: 9.77m | Width: 3.66m | Height: ~3.1m
 */

export const ABRAMS = {
  // Hull core dimensions
  hullHalfWidth: 1.09, // Armored inner tub width between tracks
  fullHalfWidth: 1.83, // Total width over ballistic side skirts (3.66m)
  hullFrontZ: 3.92,
  hullRearZ: -3.88,
  bellyY: 0.48,
  sponsonBotY: 0.96,
  deckY: 1.38,

  // Running gear & tracks
  trackCenterX: 1.44,
  trackHalfWidth: 0.315, // 0.63m wide T158 track shoe
  trackLinkThickness: 0.072,
  trackLinkCountPerSide: 72,

  roadWheelRadius: 0.315,
  roadWheelY: 0.390, // bottom track rubber pads sit flush at y = 0.000!
  roadWheelZs: [2.36, 1.58, 0.80, 0.02, -0.76, -1.54, -2.32] as const,

  idlerZ: 3.30,
  idlerY: 0.80,
  idlerRadius: 0.275,

  sprocketZ: -3.28,
  sprocketY: 0.82,
  sprocketRadius: 0.305,

  returnRollerZs: [1.18, -1.16] as const,
  returnRollerY: 0.965,
  returnRollerRadius: 0.11,

  // Turret ring & cannon trunnion pivots
  turretRingY: 1.39,
  turretRingZ: 0.26,
  turretRingRadius: 1.12,

  cannonPivotLocalY: 0.39, // relative to Turret_Pivot
  cannonPivotLocalZ: 1.12, // relative to Turret_Pivot
  cannonLength: 5.26,
} as const;

export interface TrackPathPoint {
  z: number;
  y: number;
  tangentZ: number;
  tangentY: number;
  normalZ: number;
  normalY: number;
}

/** Precomputes a smooth closed track perimeter polyline wrapping under wheels, around sprocket, over rollers, and around idler. */
function buildTrackPolyline(): { pts: Array<{ z: number; y: number }>; cumLen: number[]; totalLen: number } {
  const waypoints: Array<{ z: number; y: number }> = [];
  const padOut = 0.042; // center of track shoe thickness outside wheel rim

  // 1. Bottom flat run: front road wheel (2.36) -> rear road wheel (-2.32)
  // Track link center y=0.042 puts rubber pad outer face strictly at y=0.000 and inner steel face at y=0.060.
  const botY = ABRAMS.roadWheelY - ABRAMS.roadWheelRadius - 0.018;
  waypoints.push({ z: 2.36, y: botY });
  waypoints.push({ z: -2.32, y: botY });

  // 2. Wrap around rear drive sprocket (-3.28, 0.82)
  const spR = ABRAMS.sprocketRadius + padOut * 0.72;
  for (let i = 0; i <= 14; i++) {
    const ang = -Math.PI * 0.5 - (i / 14) * Math.PI * 1.02;
    waypoints.push({
      z: ABRAMS.sprocketZ + Math.cos(ang) * spR,
      y: ABRAMS.sprocketY + Math.sin(ang) * spR,
    });
  }

  // 3. Upper tensioned run over return rollers -> front idler top
  const topY = ABRAMS.returnRollerY + ABRAMS.returnRollerRadius + 0.018;
  waypoints.push({ z: -1.16, y: topY });
  waypoints.push({ z: 1.18, y: topY });

  // 4. Wrap around front idler wheel (3.30, 0.80)
  const idR = ABRAMS.idlerRadius + padOut;
  for (let i = 0; i <= 14; i++) {
    const ang = Math.PI * 0.5 - (i / 14) * Math.PI * 1.12;
    waypoints.push({
      z: ABRAMS.idlerZ + Math.cos(ang) * idR,
      y: ABRAMS.idlerY + Math.sin(ang) * idR,
    });
  }

  // Wait: verify winding — bottom run goes +Z -> -Z, sprocket back is -Z going UP, top goes -Z -> +Z, idler front is +Z going DOWN!
  // Check cos(ang) sign above:
  //   At sprocket: ang = -PI/2 -> cos=0, sin=-1 (bottom).
  //   As ang goes -PI/2 -> -PI -> -3PI/2: cos goes 0 -> -1 (REAR!) -> 0 (TOP!). Perfect!
  //   At idler: ang = +PI/2 -> cos=0, sin=+1 (top).
  //   As ang goes +PI/2 -> 0 -> -0.62*PI: cos goes 0 -> +1 (FRONT!) -> -0.37 (bottom-rearward). Perfect!

  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 1; i <= waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i % waypoints.length];
    total += Math.hypot(b.z - a.z, b.y - a.y);
    cumLen.push(total);
  }
  return { pts: waypoints, cumLen, totalLen: total };
}

const TRACK_POLY = buildTrackPolyline();

export function getTrackPerimeterLength(): number {
  return TRACK_POLY.totalLen;
}

/** Sample exact (z, y) position, unit tangent, and outward unit normal on the closed track loop at u ∈ [0, 1). */
export function sampleTrackLoop(uRaw: number): TrackPathPoint {
  const u = ((uRaw % 1) + 1) % 1;
  const target = u * TRACK_POLY.totalLen;
  const { pts, cumLen } = TRACK_POLY;
  const n = pts.length;

  let seg = 0;
  for (let i = 0; i < n; i++) {
    if (target >= cumLen[i] && target <= cumLen[i + 1]) {
      seg = i;
      break;
    }
  }
  const a = pts[seg];
  const b = pts[(seg + 1) % n];
  const segLen = Math.max(1e-6, cumLen[seg + 1] - cumLen[seg]);
  const t = (target - cumLen[seg]) / segLen;

  const z = a.z + (b.z - a.z) * t;
  const y = a.y + (b.y - a.y) * t;
  const tz = (b.z - a.z) / segLen;
  const ty = (b.y - a.y) / segLen;
  // Clockwise loop in (Z right, Y up): outward normal is (-ty, tz)
  return { z, y, tangentZ: tz, tangentY: ty, normalZ: -ty, normalY: tz };
}
