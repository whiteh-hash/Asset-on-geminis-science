import * as THREE from 'three';

export type F22AnimationId =
  | 'none'
  | 'Vuelo'
  | 'Maniobra'
  | 'Ciclo_Cabina'
  | 'Ciclo_Bahias'
  | 'Ciclo_Tren'
  | 'Toberas_Vector';

export interface F22AnimationMeta {
  id: Exclude<F22AnimationId, 'none'>;
  label: string;
}

export const F22_ANIMATION_LIST: F22AnimationMeta[] = [
  { id: 'Vuelo', label: 'Vuelo' },
  { id: 'Maniobra', label: 'Maniobra' },
  { id: 'Ciclo_Cabina', label: 'Cabina' },
  { id: 'Ciclo_Bahias', label: 'Bahías' },
  { id: 'Ciclo_Tren', label: 'Tren' },
  { id: 'Toberas_Vector', label: 'Vector' },
];

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();

function quatTrack(
  nodeName: string,
  times: number[],
  eulerFn: (t: number) => [number, number, number],
): THREE.QuaternionKeyframeTrack {
  const vals: number[] = [];
  for (const t of times) {
    const [rx, ry, rz] = eulerFn(t);
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    vals.push(_q.x, _q.y, _q.z, _q.w);
  }
  const track = new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, vals);
  track.setInterpolation(THREE.InterpolateLinear);
  return track;
}

function posTrack(
  nodeName: string,
  times: number[],
  posFn: (t: number) => [number, number, number],
): THREE.VectorKeyframeTrack {
  const vals: number[] = [];
  for (const t of times) {
    const [x, y, z] = posFn(t);
    vals.push(x, y, z);
  }
  const track = new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, vals);
  track.setInterpolation(THREE.InterpolateLinear);
  return track;
}

function sampleTimes(duration: number, steps: number): number[] {
  const arr: number[] = [];
  for (let i = 0; i <= steps; i++) arr.push((i / steps) * duration);
  return arr;
}

function smooth01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/** Envelope 0 -> 1 (open) -> hold -> 1 -> 0 (close) over normalized u ∈ [0, 1]. */
function cycleEnvelope(u: number, openEnd = 0.28, holdEnd = 0.72): number {
  if (u < openEnd) return smooth01(u / openEnd);
  if (u < holdEnd) return 1;
  return smooth01(1 - (u - holdEnd) / (1 - holdEnd));
}

/**
 * Generates 6 game-ready THREE.AnimationClip sequences targeting named pivot nodes
 * inside F22_Raptor. Exported directly inside the binary GLB for Unity/Unreal/Godot/Blender.
 */
export function buildF22AnimationClips(): THREE.AnimationClip[] {
  const clips: THREE.AnimationClip[] = [];

  // 1. Vuelo — Smooth aerodynamic cruise bank, pitch, altitude float, subtle trim & nozzle breathe
  {
    const dur = 4.0;
    const ts = sampleTimes(dur, 32);
    clips.push(
      new THREE.AnimationClip('Vuelo', dur, [
        posTrack('F22_Raptor', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w) * 0.28, Math.sin(w * 2) * 0.24, Math.cos(w) * 0.12];
        }),
        quatTrack('F22_Raptor', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w * 2 + 0.4) * 0.045, Math.sin(w) * 0.04, Math.sin(w) * 0.14];
        }),
        quatTrack('Stabilator_Pivot_R', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w * 2) * 0.08 + Math.cos(w) * 0.05, 0, 0];
        }),
        quatTrack('Stabilator_Pivot_L', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w * 2) * 0.08 - Math.cos(w) * 0.05, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Top_R', ts, (t) => [-0.08 + Math.sin((t / dur) * Math.PI * 4) * 0.06, 0, 0]),
        quatTrack('Nozzle_Paddle_Bot_R', ts, (t) => [0.08 + Math.sin((t / dur) * Math.PI * 4) * 0.06, 0, 0]),
        quatTrack('Nozzle_Paddle_Top_L', ts, (t) => [-0.08 + Math.sin((t / dur) * Math.PI * 4) * 0.06, 0, 0]),
        quatTrack('Nozzle_Paddle_Bot_L', ts, (t) => [0.08 + Math.sin((t / dur) * Math.PI * 4) * 0.06, 0, 0]),
      ]),
    );
  }

  // 2. Maniobra — Dynamic roll/pitch airshow break synced with stabilators & 2D thrust vectoring
  {
    const dur = 6.0;
    const ts = sampleTimes(dur, 48);
    clips.push(
      new THREE.AnimationClip('Maniobra', dur, [
        posTrack('F22_Raptor', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w) * 0.85, Math.sin(w * 2) * 0.55 + 0.35 * (1 - Math.cos(w)), Math.sin(w) * 0.35];
        }),
        quatTrack('F22_Raptor', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          const pitch = Math.sin(w * 2) * 0.24;
          const roll = Math.sin(w) * 0.62;
          const yaw = -Math.sin(w) * 0.14;
          return [pitch, yaw, roll];
        }),
        quatTrack('Stabilator_Pivot_R', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w * 2) * 0.26 + Math.cos(w) * 0.12, 0, 0];
        }),
        quatTrack('Stabilator_Pivot_L', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w * 2) * 0.26 - Math.cos(w) * 0.12, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Top_R', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [-0.08 + Math.sin(w * 2) * 0.28 + Math.cos(w) * 0.1, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Bot_R', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [0.08 + Math.sin(w * 2) * 0.28 + Math.cos(w) * 0.1, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Top_L', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [-0.08 + Math.sin(w * 2) * 0.28 - Math.cos(w) * 0.1, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Bot_L', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [0.08 + Math.sin(w * 2) * 0.28 - Math.cos(w) * 0.1, 0, 0];
        }),
      ]),
    );
  }

  // 3. Ciclo_Cabina — Smooth golden bubble canopy open/hold/close cycle
  {
    const dur = 3.6;
    const ts = sampleTimes(dur, 24);
    clips.push(
      new THREE.AnimationClip('Ciclo_Cabina', dur, [
        quatTrack('Golden_Canopy_Pivot', ts, (t) => [-cycleEnvelope(t / dur, 0.3, 0.7) * 0.74, 0, 0]),
      ]),
    );
  }

  // 4. Ciclo_Bahias — Main ventral bi-fold serrated doors + side cheek bays open/hold/close
  {
    const dur = 4.6;
    const ts = sampleTimes(dur, 28);
    clips.push(
      new THREE.AnimationClip('Ciclo_Bahias', dur, [
        quatTrack('Main_Bay_Door_R1', ts, (t) => [0, 0, cycleEnvelope(t / dur, 0.26, 0.74) * 1.62]),
        quatTrack('Main_Bay_Door_R2', ts, (t) => [0, 0, -cycleEnvelope(t / dur, 0.26, 0.74) * 1.62]),
        quatTrack('Main_Bay_Door_L1', ts, (t) => [0, 0, -cycleEnvelope(t / dur, 0.26, 0.74) * 1.62]),
        quatTrack('Main_Bay_Door_L2', ts, (t) => [0, 0, cycleEnvelope(t / dur, 0.26, 0.74) * 1.62]),
        quatTrack('Side_Bay_Door_R', ts, (t) => [0, 0, cycleEnvelope(t / dur, 0.3, 0.7) * 1.48]),
        quatTrack('Side_Bay_Door_L', ts, (t) => [0, 0, -cycleEnvelope(t / dur, 0.3, 0.7) * 1.48]),
      ]),
    );
  }

  // 5. Ciclo_Tren — Realistic staggered door-first landing gear deploy & retract
  {
    const dur = 5.2;
    const ts = sampleTimes(dur, 32);
    const doorEnv = (u: number) => {
      if (u < 0.16) return smooth01(u / 0.16);
      if (u < 0.84) return 1;
      return smooth01(1 - (u - 0.84) / 0.16);
    };
    const strutEnv = (u: number) => {
      if (u < 0.14) return 0;
      if (u < 0.38) return smooth01((u - 0.14) / 0.24);
      if (u < 0.66) return 1;
      if (u < 0.86) return smooth01(1 - (u - 0.66) / 0.20);
      return 0;
    };
    clips.push(
      new THREE.AnimationClip('Ciclo_Tren', dur, [
        quatTrack('Nose_Gear_Door_R', ts, (t) => [0, 0, doorEnv(t / dur) * 1.5]),
        quatTrack('Nose_Gear_Door_L', ts, (t) => [0, 0, -doorEnv(t / dur) * 1.5]),
        quatTrack('Main_Gear_Door_R', ts, (t) => [0, 0, doorEnv(t / dur) * 1.45]),
        quatTrack('Main_Gear_Door_L', ts, (t) => [0, 0, -doorEnv(t / dur) * 1.45]),
        quatTrack('Nose_Gear_Pivot', ts, (t) => [(1 - strutEnv(t / dur)) * 1.55, 0, 0]),
        quatTrack('Main_Gear_Pivot_R', ts, (t) => [-(1 - strutEnv(t / dur)) * 1.45, 0, 0]),
        quatTrack('Main_Gear_Pivot_L', ts, (t) => [-(1 - strutEnv(t / dur)) * 1.45, 0, 0]),
      ]),
    );
  }

  // 6. Toberas_Vector — Twin flat 2D thrust-vectoring pitch & split-roll test sequence
  {
    const dur = 3.2;
    const ts = sampleTimes(dur, 28);
    clips.push(
      new THREE.AnimationClip('Toberas_Vector', dur, [
        quatTrack('Nozzle_Paddle_Top_R', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [-0.08 + Math.sin(w) * 0.34, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Bot_R', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [0.08 + Math.sin(w) * 0.34, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Top_L', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [-0.08 + Math.sin(w + Math.PI * 0.5) * 0.34, 0, 0];
        }),
        quatTrack('Nozzle_Paddle_Bot_L', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [0.08 + Math.sin(w + Math.PI * 0.5) * 0.34, 0, 0];
        }),
        quatTrack('Stabilator_Pivot_R', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w) * 0.22, 0, 0];
        }),
        quatTrack('Stabilator_Pivot_L', ts, (t) => {
          const w = (t / dur) * Math.PI * 2;
          return [Math.sin(w + Math.PI * 0.5) * 0.22, 0, 0];
        }),
      ]),
    );
  }

  return clips;
}
