import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildApacheModel, exportApacheToGLB, type ApacheAssembly, type ApacheModelStats } from '../model/apache/buildApache';
import type { ApacheAnimationId } from '../model/apache/apacheAnimations';

export type ApacheCameraPreset =
  | 'threeQuarter'
  | 'front'
  | 'side'
  | 'top'
  | 'rear'
  | 'cockpit'
  | 'sensors'
  | 'rotor'
  | 'weapons'
  | 'quad';

export type ApacheStudioTheme = 'studioLight' | 'hangarDark';

export interface ApacheViewportHandle {
  exportGLB: () => Promise<{ bytes: number; filename: string }>;
  resetCamera: () => void;
}

interface ApacheViewportProps {
  preset: ApacheCameraPreset;
  lighting: ApacheStudioTheme;
  activeAnimation: ApacheAnimationId;
  isPlaying: boolean;
  wireframe: boolean;
  onStatsReady: (stats: ApacheModelStats) => void;
  onWebGLError?: (message: string) => void;
}

interface CamPose {
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

const PRESET_POSES: Record<Exclude<ApacheCameraPreset, 'quad'>, CamPose> = {
  threeQuarter: { pos: [9.8, 3.6, 11.4], target: [0.0, 2.05, -0.5], fov: 36 },
  front: { pos: [0.0, 2.3, 14.5], target: [0.0, 2.15, 0.5], fov: 34 },
  side: { pos: [17.5, 2.3, -1.2], target: [0.0, 2.1, -1.2], fov: 34 },
  top: { pos: [0.0, 22.5, -0.8], target: [0.0, 1.8, -0.8], fov: 38 },
  rear: { pos: [-5.5, 3.6, -15.8], target: [0.0, 2.25, -2.5], fov: 36 },
  cockpit: { pos: [-3.4, 2.75, 4.3], target: [0.0, 2.25, 2.45], fov: 36 },
  sensors: { pos: [2.35, 1.55, 7.6], target: [0.0, 1.4, 3.9], fov: 34 },
  rotor: { pos: [4.6, 4.8, 4.8], target: [0.0, 3.85, 0.12], fov: 36 },
  weapons: { pos: [4.2, 1.45, 4.2], target: [1.85, 1.15, 0.25], fov: 35 },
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

export const ApacheViewport = forwardRef<ApacheViewportHandle, ApacheViewportProps>(function ApacheViewport(
  { preset, lighting, activeAnimation, isPlaying, wireframe, onStatsReady, onWebGLError },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apacheRef = useRef<ApacheAssembly | null>(null);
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
    applyTheme?: (theme: ApacheStudioTheme) => void;
    snapOrAnimatePreset?: (p: ApacheCameraPreset, instant?: boolean) => void;
  }>({});

  useImperativeHandle(ref, () => ({
    exportGLB: async () => {
      if (!apacheRef.current) throw new Error('El modelo AH-64E Apache aún no está listo.');
      return exportApacheToGLB(apacheRef.current.root, apacheRef.current.clips);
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
    renderer.toneMappingExposure = 1.08;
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

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, w0 / h0, 0.1, 180);
    camera.position.set(...PRESET_POSES.threeQuarter.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(...PRESET_POSES.threeQuarter.target);
    controls.minDistance = 2.8;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    const hemi = new THREE.HemisphereLight(0xfef3dc, 0x4b5563, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.65);
    keyLight.position.set(14, 16, 14);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 52;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc4dcff, 1.0);
    fillLight.position.set(-14, 8, 9);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffd29d, 1.45);
    rimLight.position.set(-6, 9, -18);
    scene.add(rimLight);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const apache = buildApacheModel(maxAniso, isSoftwareGl);
    apacheRef.current = apache;
    scene.add(apache.root);
    onStatsRef.current(apache.stats);

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xd0d7e0,
      roughness: 0.90,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(46, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;
    scene.add(floor);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 13.5),
      new THREE.MeshBasicMaterial({
        map: apache.textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.002, -1.6);
    scene.add(contactShadow);

    const gridLight = new THREE.GridHelper(36, 36, 0x94a3b8, 0xbec7d4);
    gridLight.position.y = 0.001;
    scene.add(gridLight);

    const gridDark = new THREE.GridHelper(36, 36, 0x3b4454, 0x262e3a);
    gridDark.position.y = 0.001;
    scene.add(gridDark);

    const applyTheme = (theme: ApacheStudioTheme) => {
      if (theme === 'studioLight') {
        scene.background = new THREE.Color(0xdbe1e8);
        scene.fog = new THREE.Fog(0xdbe1e8, 30, 74);
        floorMat.color.setHex(0xcfd7e0);
        gridLight.visible = true;
        gridDark.visible = false;
        hemi.intensity = 1.15;
        keyLight.intensity = 2.6;
        fillLight.intensity = 1.0;
        rimLight.intensity = 1.25;
        renderer.toneMappingExposure = 1.08;
      } else {
        scene.background = new THREE.Color(0x161b22);
        scene.fog = new THREE.Fog(0x161b22, 24, 64);
        floorMat.color.setHex(0x1c222b);
        gridLight.visible = false;
        gridDark.visible = true;
        hemi.intensity = 0.85;
        keyLight.intensity = 2.85;
        fillLight.intensity = 1.05;
        rimLight.intensity = 1.7;
        renderer.toneMappingExposure = 1.16;
      }
      requestRenderRef.current();
    };
    applyTheme(stateRef.current.lighting);

    const mixer = new THREE.AnimationMixer(apache.root);
    mixerRef.current = mixer;

    const snapOrAnimatePreset = (p: ApacheCameraPreset, instant = false) => {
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

    const quadCams: Array<{ cam: THREE.PerspectiveCamera; pose: CamPose }> = [
      { cam: new THREE.PerspectiveCamera(34, 1, 0.1, 180), pose: PRESET_POSES.front },
      { cam: new THREE.PerspectiveCamera(34, 1, 0.1, 180), pose: PRESET_POSES.side },
      { cam: new THREE.PerspectiveCamera(38, 1, 0.1, 180), pose: PRESET_POSES.top },
      { cam: new THREE.PerspectiveCamera(36, 1, 0.1, 180), pose: PRESET_POSES.threeQuarter },
    ];
    for (const q of quadCams) {
      q.cam.position.set(...q.pose.pos);
      q.cam.lookAt(...q.pose.target);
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

    const ro = new ResizeObserver(() => {
      const nw = Math.max(1, container.clientWidth);
      const nh = Math.max(1, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    });
    ro.observe(container);

    const initialClip = apache.clips.find((c) => c.name === stateRef.current.activeAnimation);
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
      apache.dispose();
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

  useEffect(() => {
    stateRef.current.preset = preset;
    sceneRefs.current.snapOrAnimatePreset?.(preset);
  }, [preset]);

  useEffect(() => {
    stateRef.current.lighting = lighting;
    sceneRefs.current.applyTheme?.(lighting);
  }, [lighting]);

  useEffect(() => {
    stateRef.current.wireframe = wireframe;
    apacheRef.current?.setWireframe(wireframe);
    requestRenderRef.current();
  }, [wireframe]);

  useEffect(() => {
    stateRef.current.activeAnimation = activeAnimation;
    stateRef.current.isPlaying = isPlaying;

    const mixer = mixerRef.current;
    const apache = apacheRef.current;
    if (!mixer || !apache) return;

    if (activeAnimation === 'none') {
      mixer.stopAllAction();
      activeActionRef.current = null;
      const resetNames = [
        'Main_Rotor_Pivot',
        'Tail_Rotor_Pivot',
        'Sensor_Turret_Pivot',
        'Cannon_Yaw_Pivot',
        'Cannon_Pitch_Pivot',
        'Cockpit_Door_CPG_Pivot',
        'Cockpit_Door_Pilot_Pivot',
        'Landing_Gear_R_Pivot',
        'Landing_Gear_L_Pivot',
        'Tail_Gear_Pivot',
        'Wing_Flap_R_Pivot',
        'Wing_Flap_L_Pivot',
      ];
      for (const n of resetNames) {
        apache.root.getObjectByName(n)?.rotation.set(0, 0, 0);
      }
      for (const sn of ['Main_Shock_R_Pivot', 'Main_Shock_L_Pivot', 'Tail_Shock_Pivot']) {
        apache.root.getObjectByName(sn)?.position.set(0, 0, 0);
      }
      requestRenderRef.current();
      return;
    }

    const clip = apache.clips.find((c) => c.name === activeAnimation);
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
