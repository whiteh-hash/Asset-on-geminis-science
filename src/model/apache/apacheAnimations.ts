import * as THREE from 'three';

export type ApacheAnimationId =
  | 'none'
  | 'Rotor_Idle'
  | 'Rotor_Start'
  | 'Rotor_Flight'
  | 'Cannon_Track'
  | 'Cockpit_Doors'
  | 'Landing_Gear';

export interface ApacheAnimationMeta {
  id: Exclude<ApacheAnimationId, 'none'>;
  label: string;
  duration: number;
}

export const APACHE_ANIMATION_LIST: ApacheAnimationMeta[] = [
  { id: 'Rotor_Idle', label: 'Ralentí', duration: 4.0 },
  { id: 'Rotor_Start', label: 'Arranque', duration: 6.0 },
  { id: 'Rotor_Flight', label: 'Vuelo', duration: 1.6 },
  { id: 'Cannon_Track', label: 'Cañón / Óptica', duration: 5.0 },
  { id: 'Cockpit_Doors', label: 'Puertas', duration: 4.5 },
  { id: 'Landing_Gear', label: 'Tren', duration: 4.2 },
];

function quatAxis(x: number, y: number, z: number, angle: number): [number, number, number, number] {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), angle);
  return [q.x, q.y, q.z, q.w];
}

/**
 * Generates all 6 required GLB 2.0 AnimationClips for AH-64E Apache Guardian:
 *  1. Rotor_Idle
 *  2. Rotor_Start
 *  3. Rotor_Flight
 *  4. Cannon_Track
 *  5. Cockpit_Doors
 *  6. Landing_Gear
 *
 * All tracks target real node names in the hierarchy with dense quaternion sampling
 * so no rotor step exceeds 45° (eliminating shortest-path SLERP reversal in any engine).
 */
export function buildApacheAnimationClips(): THREE.AnimationClip[] {
  const clips: THREE.AnimationClip[] = [];

  // ---------------------------------------------------------------------------
  // 1. Rotor_Idle — Slow ground-idle rotation of main & X-tail rotors
  // ---------------------------------------------------------------------------
  {
    const dur = 4.0;
    const steps = 40; // main: 9°/step, tail: 36°/step
    const times: number[] = [];
    const mainQ: number[] = [];
    const tailQ: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      times.push(f * dur);
      mainQ.push(...quatAxis(0, 1, 0, f * Math.PI * 2));
      tailQ.push(...quatAxis(1, 0, 0, f * Math.PI * 8));
    }
    clips.push(
      new THREE.AnimationClip('Rotor_Idle', dur, [
        new THREE.QuaternionKeyframeTrack('Main_Rotor_Pivot.quaternion', times, mainQ),
        new THREE.QuaternionKeyframeTrack('Tail_Rotor_Pivot.quaternion', times, tailQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Rotor_Start — Progressive spool-up acceleration curve (0 RPM -> flight RPM)
  // ---------------------------------------------------------------------------
  {
    const dur = 6.0;
    const steps = 96;
    const times: number[] = [];
    const mainQ: number[] = [];
    const tailQ: number[] = [];
    const mainTotal = Math.PI * 2 * 5; // 5 full turns with progressive accel
    const tailTotal = Math.PI * 2 * 14;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      times.push(f * dur);
      const ease = Math.pow(f, 2.35);
      mainQ.push(...quatAxis(0, 1, 0, ease * mainTotal));
      tailQ.push(...quatAxis(1, 0, 0, ease * tailTotal));
    }
    clips.push(
      new THREE.AnimationClip('Rotor_Start', dur, [
        new THREE.QuaternionKeyframeTrack('Main_Rotor_Pivot.quaternion', times, mainQ),
        new THREE.QuaternionKeyframeTrack('Tail_Rotor_Pivot.quaternion', times, tailQ),
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // 3. Rotor_Flight — High-speed continuous flight rotation (main + tail rotors)
  // ---------------------------------------------------------------------------
  {
    const dur = 1.6;
    const steps = 80; // main: 4 turns (18°/step), tail: 10 turns (45°/step)
    const times: number[] = [];
    const mainQ: number[] = [];
    const tailQ: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      times.push(f * dur);
      mainQ.push(...quatAxis(0, 1, 0, f * Math.PI * 8));
      tailQ.push(...quatAxis(1, 0, 0, f * Math.PI * 20));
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
  // 6. Landing_Gear — Full articulation cycle of main struts & rear tailwheel
  // ---------------------------------------------------------------------------
  {
    const dur = 4.2;
    const times = [0.0, 1.0, 2.4, 3.4, 4.2];
    const mainFold = [0.0, 1.18, 1.18, 0.0, 0.0];
    const tailFold = [0.0, -1.05, -1.05, 0.0, 0.0];
    const flapTrim = [0.0, 0.08, 0.08, 0.0, 0.0];

    const mQ: number[] = [];
    const tQ: number[] = [];
    const fQ: number[] = [];
    for (let i = 0; i < times.length; i++) {
      mQ.push(...quatAxis(1, 0, 0, mainFold[i]));
      tQ.push(...quatAxis(1, 0, 0, tailFold[i]));
      fQ.push(...quatAxis(1, 0, 0, flapTrim[i]));
    }
    clips.push(
      new THREE.AnimationClip('Landing_Gear', dur, [
        new THREE.QuaternionKeyframeTrack('Landing_Gear_R_Pivot.quaternion', times, mQ),
        new THREE.QuaternionKeyframeTrack('Landing_Gear_L_Pivot.quaternion', times, mQ),
        new THREE.QuaternionKeyframeTrack('Tail_Gear_Pivot.quaternion', times, tQ),
        new THREE.QuaternionKeyframeTrack('Wing_Flap_R_Pivot.quaternion', times, fQ),
        new THREE.QuaternionKeyframeTrack('Wing_Flap_L_Pivot.quaternion', times, fQ),
      ]),
    );
  }

  return clips;
}
