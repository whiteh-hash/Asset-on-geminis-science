import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAbramsModel, exportAbramsToGLB, type AbramsAssembly, type AbramsModelStats } from '../model/abrams/buildAbrams';
import type { AbramsAnimationId } from '../model/abrams/abramsAnimations';

export type AbramsCameraPreset =
  | 'threeQuarter'
  | 'front'
  | 'side'
  | 'top'
  | 'rear'
  | 'turret'
  | 'tracks'
  | 'interior'
  | 'quad';

export type StudioTheme = 'studioLight' | 'hangarDark';

export interface AbramsViewportHandle {
  exportGLB: () => Promise<{ bytes: number; filename: string }>;
  resetCamera: () => void;
}

interface AbramsViewportProps {
  preset: AbramsCameraPreset;
  lighting: StudioTheme;
  activeAnimation: AbramsAnimationId;
  isPlaying: boolean;
  wireframe: boolean;
  onStatsReady: (stats: AbramsModelStats) => void;
  onWebGLError?: (message: string) => void;
}

interface CamPose {
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

const PRESET_POSES: Record<Exclude<AbramsCameraPreset, 'quad'>, CamPose> = {
  threeQuarter: { pos: [7.6, 3.3, 9.2], target: [0.0, 1.15, 0.7], fov: 36 },
  front: { pos: [0.0, 1.65, 11.4], target: [0.0, 1.25, 0.4], fov: 32 },
  side: { pos: [12.4, 1.55, 0.6], target: [0.0, 1.25, 0.6], fov: 32 },
  top: { pos: [0.0, 13.8, 0.6], target: [0.0, 0.9, 0.6], fov: 36 },
  rear: { pos: [0.0, 2.25, -10.8], target: [0.0, 1.25, -0.2], fov: 34 },
  turret: { pos: [3.6, 2.85, 4.1], target: [0.0, 1.95, 0.25], fov: 36 },
  tracks: { pos: [4.8, 0.92, 3.4], target: [1.35, 0.55, 0.2], fov: 34 },
  interior: { pos: [1.55, 3.35, 1.9], target: [0.0, 1.55, 0.75], fov: 38 },
};

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const AbramsViewport = forwardRef<AbramsViewportHandle, AbramsViewportProps>(function AbramsViewport(
  { preset, lighting, activeAnimation, isPlaying, wireframe, onStatsReady, onWebGLError },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const abramsRef = useRef<AbramsAssembly | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const stateRef = useRef({
    preset,
    lighting,
    activeAnimation,
    isPlaying,
    wireframe,
    isTransitioningCam: false,
  });
  const onStatsRef = useRef(onStatsReady);
  onStatsRef.current = onStatsReady;
  const onErrorRef = useRef(onWebGLError);
  onErrorRef.current = onWebGLError;

  const sceneRefs = useRef<{
    applyTheme?: (theme: StudioTheme) => void;
    snapOrAnimatePreset?: (p: AbramsCameraPreset, instant?: boolean) => void;
  }>({});

  useImperativeHandle(ref, () => ({
    exportGLB: async () => {
      if (!abramsRef.current) throw new Error('El modelo M1 Abrams aún no está listo.');
      return exportAbramsToGLB(abramsRef.current.root, abramsRef.current.clips);
    },
    resetCamera: () => {
      sceneRefs.current.snapOrAnimatePreset?.(stateRef.current.preset === 'quad' ? 'threeQuarter' : stateRef.current.preset);
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      onErrorRef.current?.('No se pudo inicializar WebGL en este dispositivo.');
      return;
    }

    const w0 = Math.max(1, container.clientWidth);
    const h0 = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w0, h0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      onErrorRef.current?.('Se perdió el contexto WebGL. Recarga la página.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();

    // Always build studio RoomEnvironment for realistic armor, rubber & steel reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, w0 / h0, 0.1, 160);
    camera.position.set(...PRESET_POSES.threeQuarter.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(...PRESET_POSES.threeQuarter.target);
    controls.minDistance = 2.6;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    // Studio three-point lighting rig
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x6b7280, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    keyLight.position.set(11, 14, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 42;
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 9;
      keyLight.shadow.camera.bottom = -9;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xcfe0ff, 0.88);
    fillLight.position.set(-12, 6, 8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffe0b5, 1.15);
    rimLight.position.set(-4, 7, -14);
    scene.add(rimLight);

    // Build M1 Abrams
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const abrams = buildAbramsModel(maxAniso);
    abramsRef.current = abrams;
    scene.add(abrams.root);
    onStatsRef.current(abrams.stats);

    // Studio ground disc + subtle contact shadow + crisp metric grid
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xd0d7e0,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(36, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;
    scene.add(floor);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 9.6),
      new THREE.MeshBasicMaterial({
        map: abrams.textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.002, 0.0);
    scene.add(contactShadow);

    const gridLight = new THREE.GridHelper(28, 28, 0x94a3b8, 0xbec7d4);
    gridLight.position.y = 0.001;
    scene.add(gridLight);

    const gridDark = new THREE.GridHelper(28, 28, 0x3b4454, 0x262e3a);
    gridDark.position.y = 0.001;
    scene.add(gridDark);

    const applyTheme = (theme: StudioTheme) => {
      if (theme === 'studioLight') {
        scene.background = new THREE.Color(0xdce2ea);
        scene.fog = new THREE.Fog(0xdce2ea, 24, 58);
        floorMat.color.setHex(0xd4dce6);
        gridLight.visible = true;
        gridDark.visible = false;
        hemi.intensity = 1.05;
        keyLight.intensity = 2.3;
        fillLight.intensity = 0.9;
        rimLight.intensity = 1.0;
        renderer.toneMappingExposure = 1.05;
      } else {
        scene.background = new THREE.Color(0x161b22);
        scene.fog = new THREE.Fog(0x161b22, 20, 52);
        floorMat.color.setHex(0x1d232c);
        gridLight.visible = false;
        gridDark.visible = true;
        hemi.intensity = 0.72;
        keyLight.intensity = 2.6;
        fillLight.intensity = 0.95;
        rimLight.intensity = 1.55;
        renderer.toneMappingExposure = 1.12;
      }
      requestRenderRef.current();
    };
    applyTheme(stateRef.current.lighting);

    // AnimationMixer playing embedded GLB AnimationClips directly
    const mixer = new THREE.AnimationMixer(abrams.root);
    mixerRef.current = mixer;

    const snapOrAnimatePreset = (p: AbramsCameraPreset, instant = false) => {
      if (p === 'quad') {
        stateRef.current.isTransitioningCam = false;
        requestRenderRef.current();
        return;
      }
      const pose = PRESET_POSES[p];
      _targetPos.set(...pose.pos);
      _targetLook.set(...pose.target);
      if (pose.fov && camera.fov !== pose.fov) {
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
      }
      if (instant) {
        camera.position.copy(_targetPos);
        controls.target.copy(_targetLook);
        controls.update();
        stateRef.current.isTransitioningCam = false;
      } else {
        stateRef.current.isTransitioningCam = true;
      }
      requestRenderRef.current();
    };

    sceneRefs.current = { applyTheme, snapOrAnimatePreset };

    // Dedicated cameras for 4-view quad grid inspection
    const quadCams: Array<{ cam: THREE.PerspectiveCamera; labelPos: CamPose }> = [
      { cam: new THREE.PerspectiveCamera(34, 1, 0.1, 160), labelPos: PRESET_POSES.front },
      { cam: new THREE.PerspectiveCamera(34, 1, 0.1, 160), labelPos: PRESET_POSES.side },
      { cam: new THREE.PerspectiveCamera(36, 1, 0.1, 160), labelPos: PRESET_POSES.top },
      { cam: new THREE.PerspectiveCamera(36, 1, 0.1, 160), labelPos: PRESET_POSES.threeQuarter },
    ];
    for (const q of quadCams) {
      q.cam.position.set(...q.labelPos.pos);
      q.cam.lookAt(...q.labelPos.target);
    }

    let rafId = 0;
    let disposed = false;
    let needsRender = true;
    let lastTime = performance.now();

    const drawFrame = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      if (stateRef.current.preset === 'quad') {
        renderer.setScissorTest(true);
        const hw = Math.floor(w / 2);
        const hh = Math.floor(h / 2);
        const panels: Array<[number, number, number, number, THREE.PerspectiveCamera]> = [
          [0, hh, hw, h - hh, quadCams[0].cam],
          [hw, hh, w - hw, h - hh, quadCams[1].cam],
          [0, 0, hw, hh, quadCams[2].cam],
          [hw, 0, w - hw, hh, quadCams[3].cam],
        ];
        for (const [vx, vy, vw, vh, qc] of panels) {
          qc.aspect = Math.max(0.1, vw / Math.max(1, vh));
          qc.updateProjectionMatrix();
          renderer.setViewport(vx, vy, vw, vh);
          renderer.setScissor(vx, vy, vw, vh);
          renderer.render(scene, qc);
        }
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
      } else {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        renderer.render(scene, camera);
      }
    };

    const tick = () => {
      rafId = 0;
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let keepLooping = false;
      if (stateRef.current.activeAnimation !== 'none' && stateRef.current.isPlaying) {
        mixer.update(dt);
        keepLooping = true;
      }

      if (stateRef.current.isTransitioningCam) {
        camera.position.lerp(_targetPos, 0.14);
        controls.target.lerp(_targetLook, 0.14);
        if (camera.position.distanceTo(_targetPos) < 0.04 && controls.target.distanceTo(_targetLook) < 0.04) {
          camera.position.copy(_targetPos);
          controls.target.copy(_targetLook);
          stateRef.current.isTransitioningCam = false;
        } else {
          keepLooping = true;
        }
      }

      if (stateRef.current.preset !== 'quad') {
        if (controls.update()) keepLooping = true;
      }

      if (needsRender || keepLooping) {
        needsRender = false;
        drawFrame();
      }

      if (keepLooping) {
        if (isSoftwareGl) {
          window.setTimeout(() => {
            if (!disposed && !rafId) rafId = requestAnimationFrame(tick);
          }, 80);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      }
    };

    const requestRender = () => {
      needsRender = true;
      if (!rafId && !disposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('change', () => requestRender());
    controls.addEventListener('start', () => {
      stateRef.current.isTransitioningCam = false;
    });

    const onResize = () => {
      const nw = Math.max(1, container.clientWidth);
      const nh = Math.max(1, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Start default animation clip immediately
    const initialClip = abrams.clips.find((c) => c.name === stateRef.current.activeAnimation);
    if (initialClip) {
      const act = mixer.clipAction(initialClip);
      act.play();
      activeActionRef.current = act;
    }

    drawFrame();
    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      mixer.stopAllAction();
      abrams.dispose();
      floor.geometry.dispose();
      floorMat.dispose();
      contactShadow.geometry.dispose();
      (contactShadow.material as THREE.Material).dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync preset
  useEffect(() => {
    stateRef.current.preset = preset;
    sceneRefs.current.snapOrAnimatePreset?.(preset);
  }, [preset]);

  // Sync lighting theme
  useEffect(() => {
    stateRef.current.lighting = lighting;
    sceneRefs.current.applyTheme?.(lighting);
  }, [lighting]);

  // Sync wireframe
  useEffect(() => {
    stateRef.current.wireframe = wireframe;
    abramsRef.current?.setWireframe(wireframe);
    requestRenderRef.current();
  }, [wireframe]);

  // Sync active GLB AnimationClip & play/pause
  useEffect(() => {
    stateRef.current.activeAnimation = activeAnimation;
    stateRef.current.isPlaying = isPlaying;

    const mixer = mixerRef.current;
    const abrams = abramsRef.current;
    if (!mixer || !abrams) return;

    if (activeAnimation === 'none') {
      mixer.stopAllAction();
      activeActionRef.current = null;
      // Reset tank cleanly to rest pose
      abrams.root.traverse((o) => {
        if (o.name === 'Turret_Pivot') {
          o.rotation.set(0, 0, 0);
          o.position.set(0, 1.39, 0.26);
        } else if (o.name === 'Cannon_Pivot') {
          o.rotation.set(0, 0, 0);
        } else if (o.name === 'Abrams_Hull') {
          o.position.set(0, 0, 0);
          o.rotation.set(0, 0, 0);
        } else if (o.name.endsWith('_Hatch_Pivot') || o.name.startsWith('Antenna_')) {
          o.rotation.set(0, 0, 0);
        }
      });
      requestRenderRef.current();
      return;
    }

    const clip = abrams.clips.find((c) => c.name === activeAnimation);
    if (!clip) return;

    const next = mixer.clipAction(clip);
    if (activeActionRef.current !== next) {
      mixer.stopAllAction();
      next.reset();
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.play();
      activeActionRef.current = next;
    }
    next.paused = !isPlaying;
    requestRenderRef.current();
  }, [activeAnimation, isPlaying]);

  return <div ref={containerRef} className="relative h-full w-full select-none" />;
});
