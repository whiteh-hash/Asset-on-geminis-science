import * as THREE from 'three';
import { APACHE } from './apacheDimensions';

export type ApacheAnimationId =
  | 'none'
  | 'Rotor_Idle'
  | 'Rotor_Start'
  | 'Rotor_Flight'
  | 'Cannon_Track'
  | 'Cockpit_Doors'
  | 'Landing_Gear_Suspension';

export interface ApacheAnimationMeta {
  id: Exclude<ApacheAnimationId, 'none'>;
  label: string;
  duration: number;
}

export const APACHE_ANIMATION_LIST: ApacheAnimationMeta[] = [
  { id: 'Rotor_Idle', label: 'Ralentí', duration: 4.8 },
  { id: 'Rotor_Start', label: 'Arranque', duration: 6.0 },
  { id: 'Rotor_Flight', label: 'Vuelo', duration: 1.2 },
  { id: 'Cannon_Track', label: 'Cañón / Óptica', duration: 5.0 },
  { id: 'Cockpit_Doors', label: 'Puertas', duration: 4.5 },
  { id: 'Landing_Gear_Suspension', label: 'Suspensión', duration: 3.6 },
];

function quatAxis(x: number, y: number, z: number, angle: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), angle);
  return [q.x, q.y, q.z, q.w];
}

/**
 * Generates all 6 required GLB 2.0 AnimationClips for AH-64E Apache Guardian:
 *  1. Rotor_Idle              — Slow steady ground idle (5:1 tail:main sync)
 *  2. Rotor_Start             — Progressive spool-up from rest to cruise (5:1 sync)
 *  3. Rotor_Flight            — Continuous fast flight rotation (5:1 sync)
 *  4. Cannon_Track            — Coordinated M230 yaw/pitch & TADS/PNVS sweep
 *  5. Cockpit_Doors           — Tandem CPG & Pilot armored doors on real hinges
 *  6. Landing_Gear_Suspension — Fixed-gear oleo shock compression/rebound only
 *
 * All tracks target real node names in the hierarchy with dense quaternion sampling
 * so every tail-rotor step stays strictly below 90° (zero SLERP reversals/jumps).
 */
export function buildApacheAnimationClips(): THREE.AnimationClip[] {
  const clips: THREE.AnimationClip[] = [];

  // Exact integer 5:1 tail-to-main ratio (real AH-64 is ~4.8:1) guarantees seamless loops
  const TAIL_RATIO = 5;

  // ---------------------------------------------------------------------------
  // 1. Rotor_Idle — Slow, steady ground-idle rotation (12.5 RPM main / 62.5 RPM tail)
  // ---------------------------------------------------------------------------
  {
    const dur = 4.8;
    const steps = 60; // main: 6°/step, tail: 30°/step
    const mainTurns = 1;
    const times: number[] = [];
    const mainQ: number[] = [];
    const tailQ: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      times.push(f * dur);
      const mainAngle = f * Math.PI * 2 * mainTurns;
      mainQ.push(...quatAxis(0, 1, 0, mainAngle));
      tailQ.push(...quatAxis(1, 0, 0, mainAngle * TAIL_RATIO));
    }
    clips.push(
      new THREE.AnimationClip('Rotor_Idle', dur, [
        new THREE.QuaternionKeyframeTrack('Main_Rotor_Pivot.quaternion', times, mainQ),
        new THREE.QuaternionKeyframeTrack('Tail_Rotor_Pivot.quaternion', times, tailQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Rotor_Start — Progressive spool-up acceleration from rest (0 -> ~118 RPM)
  // ---------------------------------------------------------------------------
  {
    const dur = 6.0;
    const steps = 300; // max tail step at f=1.0 is ~70.5° (< 90°)
    const mainTurns = 5;
    const times: number[] = [];
    const mainQ: number[] = [];
    const tailQ: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      times.push(f * dur);
      const ease = Math.pow(f, 2.35);
      const mainAngle = ease * Math.PI * 2 * mainTurns;
      mainQ.push(...quatAxis(0, 1, 0, mainAngle));
      tailQ.push(...quatAxis(1, 0, 0, mainAngle * TAIL_RATIO));
    }
    clips.push(
      new THREE.AnimationClip('Rotor_Start', dur, [
        new THREE.QuaternionKeyframeTrack('Main_Rotor_Pivot.quaternion', times, mainQ),
        new THREE.QuaternionKeyframeTrack('Tail_Rotor_Pivot.quaternion', times, tailQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 3. Rotor_Flight — Continuous high-speed cruise (200 RPM main / 1000 RPM tail)
  // ---------------------------------------------------------------------------
  {
    const dur = 1.2;
    const steps = 120; // main: 12°/step, tail: 60°/step (< 90°)
    const mainTurns = 4;
    const times: number[] = [];
    const mainQ: number[] = [];
    const tailQ: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      times.push(f * dur);
      const mainAngle = f * Math.PI * 2 * mainTurns;
      mainQ.push(...quatAxis(0, 1, 0, mainAngle));
      tailQ.push(...quatAxis(1, 0, 0, mainAngle * TAIL_RATIO));
    }
    clips.push(
      new THREE.AnimationClip('Rotor_Flight', dur, [
        new THREE.QuaternionKeyframeTrack('Main_Rotor_Pivot.quaternion', times, mainQ),
        new THREE.QuaternionKeyframeTrack('Tail_Rotor_Pivot.quaternion', times, tailQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 4. Cannon_Track — Coordinated M230 30mm gun & TADS/PNVS sensor tracking sweep
  // ---------------------------------------------------------------------------
  {
    const dur = 5.0;
    const times = [0.0, 0.9, 2.0, 3.1, 4.1, 5.0];
    const yawAngles = [0.0, 0.46, 0.46, -0.46, -0.46, 0.0];
    const pitchAngles = [0.0, -0.14, 0.16, -0.10, 0.18, 0.0];
    const sensorYaw = [0.0, 0.38, 0.38, -0.38, -0.38, 0.0];

    const yQ: number[] = [];
    const pQ: number[] = [];
    const sQ: number[] = [];
    for (let i = 0; i < times.length; i++) {
      yQ.push(...quatAxis(0, 1, 0, yawAngles[i]));
      pQ.push(...quatAxis(1, 0, 0, pitchAngles[i]));
      sQ.push(...quatAxis(0, 1, 0, sensorYaw[i]));
    }
    clips.push(
      new THREE.AnimationClip('Cannon_Track', dur, [
        new THREE.QuaternionKeyframeTrack('Cannon_Yaw_Pivot.quaternion', times, yQ),
        new THREE.QuaternionKeyframeTrack('Cannon_Pitch_Pivot.quaternion', times, pQ),
        new THREE.QuaternionKeyframeTrack('Sensor_Turret_Pivot.quaternion', times, sQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 5. Cockpit_Doors — Tandem CPG & Pilot armored canopy doors opening/closing
  // ---------------------------------------------------------------------------
  {
    const dur = 4.5;
    const times = [0.0, 0.95, 2.75, 3.8, 4.5];
    const cpgAngles = [0.0, -1.42, -1.42, 0.0, 0.0];
    const pilotAngles = [0.0, -1.36, -1.36, 0.0, 0.0];

    const cQ: number[] = [];
    const pQ: number[] = [];
    for (let i = 0; i < times.length; i++) {
      cQ.push(...quatAxis(0, 0, 1, cpgAngles[i]));
      pQ.push(...quatAxis(0, 0, 1, pilotAngles[i]));
    }
    clips.push(
      new THREE.AnimationClip('Cockpit_Doors', dur, [
        new THREE.QuaternionKeyframeTrack('Cockpit_Door_CPG_Pivot.quaternion', times, cQ),
        new THREE.QuaternionKeyframeTrack('Cockpit_Door_Pilot_Pivot.quaternion', times, pQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 6. Landing_Gear_Suspension — Fixed-gear oleo shock compression & rebound ONLY
  //    (AH-64E has non-retractable landing gear; pistons telescope coaxially
  //     upward inside anchored struts with zero rotation and wheels >= y=0.)
  // ---------------------------------------------------------------------------
  {
    const dur = 3.6;
    const times = [0.0, 0.45, 0.9, 1.3, 1.75, 2.25, 2.85, 3.6];

    // Unit vector pointing coaxially UP inside each fixed main oleo barrel
    const wheelLocalY = APACHE.mainWheelRadius - APACHE.mainGearPivotY; // -0.82
    const wheelLocalZ = 0.24;
    const mainDirR = new THREE.Vector3(-0.36, -wheelLocalY, -(wheelLocalZ + 0.18)).normalize();
    const mainDirL = new THREE.Vector3(0.36, -wheelLocalY, -(wheelLocalZ + 0.18)).normalize();
    const tailDir = new THREE.Vector3(0, 0.80, 0.20).normalize();

    // Non-negative damped oleo stroke (meters) so tires never sink below y = 0.000
    const mainStroke = [0.0, 0.095, 0.018, 0.058, 0.008, 0.026, 0.004, 0.0];
    const tailStroke = [0.0, 0.012, 0.078, 0.016, 0.044, 0.008, 0.016, 0.0];

    const rPos: number[] = [];
    const lPos: number[] = [];
    const tPos: number[] = [];
    for (let i = 0; i < times.length; i++) {
      const ms = mainStroke[i];
      const ts = tailStroke[i];
      rPos.push(mainDirR.x * ms, mainDirR.y * ms, mainDirR.z * ms);
      lPos.push(mainDirL.x * ms, mainDirL.y * ms, mainDirL.z * ms);
      tPos.push(tailDir.x * ts, tailDir.y * ts, tailDir.z * ts);
    }

    clips.push(
      new THREE.AnimationClip('Landing_Gear_Suspension', dur, [
        new THREE.VectorKeyframeTrack('Main_Shock_R_Pivot.position', times, rPos),
        new THREE.VectorKeyframeTrack('Main_Shock_L_Pivot.position', times, lPos),
        new THREE.VectorKeyframeTrack('Tail_Shock_Pivot.position', times, tPos),
      ]),
    );
  }

  return clips;
}
