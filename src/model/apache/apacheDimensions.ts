/**
 * AH-64E Apache Guardian — Single Source of Truth (1:1 scale, meters)
 *
 *  +Z = Forward (TADS/PNVS nose & M230 cannon forward)
 *  -Z = Rear (tail boom, stabilator & X-tail rotor)
 *  +Y = Up (ground plane strictly at y = 0.0!)
 *  +X = Starboard (right side)
 *
 *  Fuselage length: ~15.0m | Main rotor diameter: 14.63m (R = 7.315m)
 *  Wingspan (stub wings): ~5.23m | Height to top of Longbow radar: ~4.95m
 */

export const APACHE = {
  // Ground clearance & fuselage spine
  bellyY: 1.08,
  floorY: 1.24,
  mainGearX: 1.02,
  mainGearZ: 1.52,
  mainGearPivotY: 1.18,
  mainWheelRadius: 0.36, // resting flush on y = 0.0 -> axle center y = 0.36

  tailGearZ: -8.38,
  tailGearPivotY: 1.10,
  tailWheelRadius: 0.165, // resting flush on y = 0.0 -> axle center y = 0.165

  // Main rotor mast & Longbow APG-78 fire-control radar
  mastZ: 0.12,
  mastBaseY: 2.52,
  rotorHubY: 3.74,
  rotorRadius: 7.315,
  rotorChord: 0.53,
  longbowY: 4.58,
  longbowRadius: 0.72,
  longbowHeight: 0.44,

  // Tail boom & X-configuration 4-blade tail rotor
  tailBoomStartZ: -2.65,
  tailFinZ: -8.65,
  tailRotorX: -0.44, // mounted on port side of vertical fin
  tailRotorY: 3.36,
  tailRotorZ: -8.72,
  tailRotorRadius: 1.40,
  tailRotorChord: 0.25,

  // Stub wings & external weapon pylons
  wingRootX: 0.86,
  wingTipX: 2.72,
  wingZ: 0.12,
  wingY: 1.66,
  pylonInnerX: 1.66,
  pylonOuterX: 2.38,

  // Front TADS/PNVS sensor turret & M230 30mm chain gun
  tadsZ: 4.55,
  tadsY: 1.48,
  pnvsY: 1.98,
  pnvsZ: 4.22,

  cannonPivotZ: 3.12,
  cannonPivotY: 0.96,

  // Engine nacelles (dual T700-GE-701D)
  engineX: 0.96,
  engineY: 2.32,
  engineZ: -0.62,
} as const;
