import * as THREE from 'three';
import { ABRAMS, getTrackPerimeterLength, sampleTrackLoop } from './abramsDimensions';

export type AbramsAnimationId =
  | 'none'
  | 'Ralenti'
  | 'Giro_Torreta'
  | 'Elevacion_Canon'
  | 'Movimiento_Orugas'
  | 'Ciclo_Escotillas'
  | 'Suspension';

export interface AbramsAnimationMeta {
  id: Exclude<AbramsAnimationId, 'none'>;
  label: string;
  duration: number;
}

export const ABRAMS_ANIMATION_LIST: AbramsAnimationMeta[] = [
  { id: 'Ralenti', label: 'Ralentí', duration: 3.0 },
  { id: 'Giro_Torreta', label: 'Torreta', duration: 8.0 },
  { id: 'Elevacion_Canon', label: 'Cañón', duration: 5.0 },
  { id: 'Movimiento_Orugas', label: 'Orugas', duration: 1.8 },
  { id: 'Ciclo_Escotillas', label: 'Escotillas', duration: 4.5 },
  { id: 'Suspension', label: 'Suspensión', duration: 3.6 },
];

function quatX(angle: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle);
  return [q.x, q.y, q.z, q.w];
}

function quatY(angle: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  return [q.x, q.y, q.z, q.w];
}

function quatEuler(rx: number, ry: number, rz: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  return [q.x, q.y, q.z, q.w];
}

/**
 * Generates all 6 embedded GLB 2.0 AnimationClips for the M1 Abrams.
 * Tracks target exact Three.js node names so glTF exports work natively in
 * Blender, Godot, Unity, Unreal Engine, and Three.js AnimationMixer.
 */
export function buildAbramsAnimationClips(): THREE.AnimationClip[] {
  const clips: THREE.AnimationClip[] = [];

  // ---------------------------------------------------------------------------
  // 1. Giro_Torreta — Smooth continuous 360° turret traverse (with subtle antenna lag)
  // ---------------------------------------------------------------------------
  {
    const dur = 8.0;
    const steps = 16;
    const times: number[] = [];
    const turretQ: number[] = [];
    const antRQ: number[] = [];
    const antLQ: number[] = [];

    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      times.push(f * dur);
      const yaw = f * Math.PI * 2;
      turretQ.push(...quatY(yaw));
      const lag = Math.sin(f * Math.PI * 4) * 0.045;
      antRQ.push(...quatEuler(lag, 0, lag * 0.6));
      antLQ.push(...quatEuler(lag * 0.9, 0, -lag * 0.5));
    }

    clips.push(
      new THREE.AnimationClip('Giro_Torreta', dur, [
        new THREE.QuaternionKeyframeTrack('Turret_Pivot.quaternion', times, turretQ),
        new THREE.QuaternionKeyframeTrack('Antenna_R_Pivot.quaternion', times, antRQ),
        new THREE.QuaternionKeyframeTrack('Antenna_L_Pivot.quaternion', times, antLQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Elevacion_Canon — Independent 120mm M256 gun elevation (+20°) & depression (-9°)
  //    Barrel extends along +Z, so negative X rotation elevates UPWARD.
  // ---------------------------------------------------------------------------
  {
    const dur = 5.0;
    const times = [0.0, 0.85, 1.85, 2.65, 3.65, 4.35, 5.0];
    const pitchAngles = [0.0, -0.34, -0.34, 0.155, 0.155, -0.05, 0.0];
    const cannonQ: number[] = [];
    for (const a of pitchAngles) cannonQ.push(...quatX(a));

    clips.push(
      new THREE.AnimationClip('Elevacion_Canon', dur, [
        new THREE.QuaternionKeyframeTrack('Cannon_Pivot.quaternion', times, cannonQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 3. Movimiento_Orugas — Articulated track links traveling around closed loop
  //    + synchronized rotation of all road wheels, drive sprockets, idlers, rollers.
  // ---------------------------------------------------------------------------
  {
    const dur = 1.8;
    const samples = 18;
    const times: number[] = [];
    for (let s = 0; s <= samples; s++) times.push((s / samples) * dur);

    const linkCount = ABRAMS.trackLinkCountPerSide; // 72
    const shiftLinks = 6; // exact integer shift -> seamless loop!
    const dist = getTrackPerimeterLength() * (shiftLinks / linkCount);

    const tracks: THREE.KeyframeTrack[] = [];

    for (const side of [1, -1] as const) {
      const sfx = side === 1 ? 'R' : 'L';
      const xBase = side * ABRAMS.trackCenterX;

      // Keyframe all 72 individual links along the exact perimeter curve
      for (let i = 0; i < linkCount; i++) {
        const posVals: number[] = [];
        const quatVals: number[] = [];
        for (let s = 0; s <= samples; s++) {
          const f = s / samples;
          const u = (i + f * shiftLinks) / linkCount;
          const pt = sampleTrackLoop(u);
          posVals.push(xBase, pt.y, pt.z);
          const angleX = -Math.atan2(pt.tangentY, pt.tangentZ);
          quatVals.push(...quatX(angleX));
        }
        tracks.push(
          new THREE.VectorKeyframeTrack(`Track_Link_${sfx}_${i}.position`, times, posVals),
          new THREE.QuaternionKeyframeTrack(`Track_Link_${sfx}_${i}.quaternion`, times, quatVals),
        );
      }

      // Spin wheels, sprockets, idlers, and return rollers around +X (forward +Z travel)
      const makeSpinTrack = (nodeName: string, radius: number) => {
        const totalAngle = dist / radius;
        const qVals: number[] = [];
        for (let s = 0; s <= samples; s++) {
          const f = s / samples;
          qVals.push(...quatX(f * totalAngle));
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, qVals));
      };

      for (let w = 0; w < ABRAMS.roadWheelZs.length; w++) {
        makeSpinTrack(`RoadWheel_${sfx}_${w}`, ABRAMS.roadWheelRadius);
      }
      makeSpinTrack(`Sprocket_${sfx}`, ABRAMS.sprocketRadius);
      makeSpinTrack(`Idler_${sfx}`, ABRAMS.idlerRadius);
      for (let r = 0; r < ABRAMS.returnRollerZs.length; r++) {
        makeSpinTrack(`Roller_${sfx}_${r}`, ABRAMS.returnRollerRadius);
      }
    }

    clips.push(new THREE.AnimationClip('Movimiento_Orugas', dur, tracks));
  }

  // ---------------------------------------------------------------------------
  // 4. Ciclo_Escotillas — Opens & closes Driver, Commander, and Loader hatches
  // ---------------------------------------------------------------------------
  {
    const dur = 4.5;
    const times = [0.0, 0.9, 2.7, 3.8, 4.5];

    const driverAngles = [0.0, 1.55, 1.55, 0.0, 0.0]; // hinged front -> +X lifts rear up
    const cmdAngles = [0.0, -1.65, -1.65, 0.0, 0.0]; // hinged rear -> -X lifts front up
    const loaderAngles = [0.0, -1.60, -1.60, 0.0, 0.0];

    const dQ: number[] = [];
    const cQ: number[] = [];
    const lQ: number[] = [];
    for (let i = 0; i < times.length; i++) {
      dQ.push(...quatX(driverAngles[i]));
      cQ.push(...quatX(cmdAngles[i]));
      lQ.push(...quatX(loaderAngles[i]));
    }

    clips.push(
      new THREE.AnimationClip('Ciclo_Escotillas', dur, [
        new THREE.QuaternionKeyframeTrack('Driver_Hatch_Pivot.quaternion', times, dQ),
        new THREE.QuaternionKeyframeTrack('Commander_Hatch_Pivot.quaternion', times, cQ),
        new THREE.QuaternionKeyframeTrack('Loader_Hatch_Pivot.quaternion', times, lQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 5. Suspension — Torsion-bar swing arms riding terrain wave + hull heave/pitch
  // ---------------------------------------------------------------------------
  {
    const dur = 3.6;
    const samples = 24;
    const times: number[] = [];
    for (let s = 0; s <= samples; s++) times.push((s / samples) * dur);

    const tracks: THREE.KeyframeTrack[] = [];

    for (const side of [1, -1] as const) {
      const sfx = side === 1 ? 'R' : 'L';
      const xBase = side * ABRAMS.trackCenterX;
      const sidePhase = side === 1 ? 0 : 0.65;

      ABRAMS.roadWheelZs.forEach((wz, i) => {
        const posVals: number[] = [];
        for (let s = 0; s <= samples; s++) {
          const ph = (s / samples) * Math.PI * 2 - i * 0.52 + sidePhase;
          const bump = Math.max(-0.045, Math.min(0.085, Math.sin(ph) * 0.072 + Math.sin(ph * 2.0) * 0.018));
          posVals.push(xBase, ABRAMS.roadWheelY + bump, wz);
        }
        tracks.push(new THREE.VectorKeyframeTrack(`RoadWheel_Arm_${sfx}_${i}.position`, times, posVals));
      });
    }

    // Damped hull & turret pitch/heave over uneven terrain
    const hullPos: number[] = [];
    const hullQ: number[] = [];
    const turretPos: number[] = [];
    const turretQ: number[] = [];

    for (let s = 0; s <= samples; s++) {
      const t = (s / samples) * Math.PI * 2;
      const heave = Math.sin(t) * 0.042 + Math.cos(t * 2) * 0.014;
      const pitch = Math.sin(t - 0.6) * 0.024;
      const roll = Math.cos(t * 1.0) * 0.015;
      hullPos.push(0, heave, 0);
      hullQ.push(...quatEuler(pitch, 0, roll));
      turretPos.push(0, ABRAMS.turretRingY + heave, ABRAMS.turretRingZ);
      // Stabilized turret partially resists pitch/roll
      turretQ.push(...quatEuler(pitch * 0.35, 0, roll * 0.35));
    }

    tracks.push(
      new THREE.VectorKeyframeTrack('Abrams_Hull.position', times, hullPos),
      new THREE.QuaternionKeyframeTrack('Abrams_Hull.quaternion', times, hullQ),
      new THREE.VectorKeyframeTrack('Turret_Pivot.position', times, turretPos),
      new THREE.QuaternionKeyframeTrack('Turret_Pivot.quaternion', times, turretQ),
    );

    clips.push(new THREE.AnimationClip('Suspension', dur, tracks));
  }

  // ---------------------------------------------------------------------------
  // 6. Ralenti — AGT1500 turbine idle vibration + flexible whip-antenna sway
  // ---------------------------------------------------------------------------
  {
    const dur = 3.0;
    const samples = 24;
    const times: number[] = [];
    const hullPos: number[] = [];
    const turretPos: number[] = [];
    const antRQ: number[] = [];
    const antLQ: number[] = [];

    for (let s = 0; s <= samples; s++) {
      const f = s / samples;
      times.push(f * dur);
      const t = f * Math.PI * 2;
      const rumble = Math.sin(t * 6) * 0.004 + Math.sin(t * 10) * 0.002;
      hullPos.push(0, rumble, 0);
      turretPos.push(0, ABRAMS.turretRingY + rumble * 0.85, ABRAMS.turretRingZ);

      const swayR = Math.sin(t * 2) * 0.038 + Math.sin(t * 5) * 0.012;
      const swayL = Math.cos(t * 2 + 0.7) * 0.042 + Math.sin(t * 4) * 0.012;
      antRQ.push(...quatEuler(swayR, 0, swayR * 0.55));
      antLQ.push(...quatEuler(swayL, 0, -swayL * 0.55));
    }

    clips.push(
      new THREE.AnimationClip('Ralenti', dur, [
        new THREE.VectorKeyframeTrack('Abrams_Hull.position', times, hullPos),
        new THREE.VectorKeyframeTrack('Turret_Pivot.position', times, turretPos),
        new THREE.QuaternionKeyframeTrack('Antenna_R_Pivot.quaternion', times, antRQ),
        new THREE.QuaternionKeyframeTrack('Antenna_L_Pivot.quaternion', times, antLQ),
      ]),
    );
  }

  return clips;
}
