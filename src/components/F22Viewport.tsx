import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildF22Model, exportF22ToGLB, type F22Assembly, type F22ModelStats } from '../model/buildF22';
import type { F22AnimationId } from '../model/f22Animations';
import { F22 } from '../model/f22Dimensions';

export type CameraPreset =
  | 'threeQuarter'
  | 'front'
  | 'side'
  | 'top'
  | 'rear'
  | 'cockpit'
  | 'nozzles'
  | 'underside'
  | 'quad';

export type LightingTheme = 'studioLight' | 'hangarDark';

export interface F22ViewportHandle {
  exportGLB: () => Promise<{ bytes: number; filename: string }>;
  capturePNG: () => string | null;
  resetCamera: () => void;
}

interface F22ViewportProps {
  preset: CameraPreset;
  lighting: LightingTheme;
  activeAnimation: F22AnimationId;
  isPlaying: boolean;
  canopyOpen: boolean;
  baysOpen: boolean;
  gearDown: boolean;
  afterburner: boolean;
  wireframe: boolean;
  onStatsReady: (stats: F22ModelStats) => void;
  onWebGLError?: (message: string) => void;
}

interface CamPose {
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

const PRESET_POSES: Record<Exclude<CameraPreset, 'quad'>, CamPose> = {
  threeQuarter: { pos: [14.5, 6.2, 15.8], target: [0.0, 0.1, 0.2], fov: 36 },
  front: { pos: [0.0, 0.6, 22.0], target: [0.0, 0.1, 0.0], fov: 32 },
  side: { pos: [24.0, 0.6, 0.1], target: [0.0, 0.1, 0.0], fov: 32 },
  top: { pos: [0.0, 26.5, 0.01], target: [0.0, 0.0, 0.2], fov: 36 },
  rear: { pos: [0.0, 1.4, -22.5], target: [0.0, 0.1, -1.0], fov: 34 },
  cockpit: { pos: [2.8, 2.3, 6.8], target: [0.0, 0.65, 3.6], fov: 34 },
  nozzles: { pos: [4.2, 1.5, -13.2], target: [0.0, 0.05, -7.2], fov: 34 },
  underside: { pos: [11.5, -6.2, 13.5], target: [0.0, -0.3, 0.0], fov: 38 },
};

// Reusable module-scope math helpers (zero per-frame GC)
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

export const F22Viewport = forwardRef<F22ViewportHandle, F22ViewportProps>(function F22Viewport(
  { preset, lighting, activeAnimation, isPlaying, canopyOpen, baysOpen, gearDown, afterburner, wireframe, onStatsReady, onWebGLError },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const f22Ref = useRef<F22Assembly | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const stateRef = useRef({
    preset,
    lighting,
    activeAnimation,
    isPlaying,
    canopyOpen: canopyOpen ? 1 : 0,
    baysOpen: baysOpen ? 1 : 0,
    gearDown: gearDown ? 1 : 0,
    targetCanopy: canopyOpen ? 1 : 0,
    targetBays: baysOpen ? 1 : 0,
    targetGear: gearDown ? 1 : 0,
    afterburner,
    wireframe,
    isTransitioningCam: false,
  });
  const onStatsRef = useRef(onStatsReady);
  onStatsRef.current = onStatsReady;
  const onErrorRef = useRef(onWebGLError);
  onErrorRef.current = onWebGLError;

  const sceneRefs = useRef<{
    floorMesh?: THREE.Mesh;
    grid?: THREE.GridHelper;
    shadowPlane?: THREE.Mesh;
    keyLight?: THREE.DirectionalLight;
    fillLight?: THREE.DirectionalLight;
    rimLight?: THREE.DirectionalLight;
    hemi?: THREE.HemisphereLight;
    applyTheme?: (theme: LightingTheme) => void;
    snapOrAnimatePreset?: (p: CameraPreset, instant?: boolean) => void;
  }>({});

  // Expose imperative actions for Export GLB / Screenshot / Reset
  useImperativeHandle(ref, () => ({
    exportGLB: async () => {
      if (!f22Ref.current) throw new Error('El modelo 3D aún se está construyendo.');
      return exportF22ToGLB(f22Ref.current.root, true, f22Ref.current.clips);
    },
    capturePNG: () => {
      const r = rendererRef.current;
      const s = sceneRef.current;
      const c = cameraRef.current;
      if (!r || !s || !c) return null;
      r.render(s, c);
      return r.domElement.toDataURL('image/png');
    },
    resetCamera: () => {
      sceneRefs.current.snapOrAnimatePreset?.(stateRef.current.preset === 'quad' ? 'quad' : 'threeQuarter', false);
    },
  }));

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      onErrorRef.current?.('No se pudo inicializar WebGL en este navegador.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdce2ea);
    scene.fog = new THREE.Fog(0xdce2ea, 36, 95);
    sceneRef.current = scene;

    // Mandatory Studio PMREM Environment Map (RoomEnvironment on every device)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.15, 220);
    camera.position.set(14.5, 6.2, 15.8);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.0, 0.1, 0.2);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4.2;
    controls.maxDistance = 58.0;
    controls.maxPolarAngle = Math.PI * 0.96; // Allow clean underside inspection of bays & gear!
    controls.update();

    // Quad-view orthographic/perspective cameras (Frente, Lado, Arriba, 3/4)
    const qFront = new THREE.PerspectiveCamera(30, width / height, 0.15, 200);
    qFront.position.set(0, 0.6, 22.5);
    qFront.lookAt(0, 0.1, 0);

    const qSide = new THREE.PerspectiveCamera(30, width / height, 0.15, 200);
    qSide.position.set(24.5, 0.6, 0);
    qSide.lookAt(0, 0.1, 0);

    const qTop = new THREE.PerspectiveCamera(34, width / height, 0.15, 200);
    qTop.position.set(0, 26.5, 0.01);
    qTop.up.set(0, 0, -1); // Nose pointing up/forward in orthographic top blueprint feel
    qTop.lookAt(0, 0, 0.2);

    const qThreeQ = new THREE.PerspectiveCamera(34, width / height, 0.15, 200);
    qThreeQ.position.set(15.2, 6.6, 16.5);
    qThreeQ.lookAt(0, 0.1, 0.2);

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0xeef4ff, 0x7a8088, 0.85);
    hemi.position.set(0, 30, 0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.1);
    keyLight.position.set(16, 22, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xbcd4f2, 0.95);
    fillLight.position.set(-18, 8, 12);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xe2ecfa, 1.35);
    rimLight.position.set(-10, 12, -20);
    scene.add(rimLight);

    // Subtle softbox area lights on hardware GPU for crisp metallic canopy & nozzle bevel streaks
    const softboxes: THREE.RectAreaLight[] = [];
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topSoft = new THREE.RectAreaLight(0xffffff, 1.6, 18, 10);
      topSoft.position.set(0, 11, 2);
      topSoft.lookAt(0, 0, 0);
      scene.add(topSoft);
      softboxes.push(topSoft);

      const sideSoft = new THREE.RectAreaLight(0xe6effc, 1.0, 14, 5);
      sideSoft.position.set(12, 3, -5);
      sideSoft.lookAt(0, 0, 0);
      scene.add(sideSoft);
      softboxes.push(sideSoft);
    }

    // Build F-22 Raptor hero model
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const f22 = buildF22Model(maxAniso, isSoftwareGl);
    scene.add(f22.root);
    f22Ref.current = f22;
    const mixer = new THREE.AnimationMixer(f22.root);
    mixerRef.current = mixer;
    onStatsRef.current(f22.stats);

    // Ground plane + soft elliptical shadow plane + subtle technical reference grid
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xd8dfe8,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.35,
    });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = F22.gearGroundY - 0.02;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(48, 48, 0x9aa5b4, 0xc3ccd8);
    grid.position.y = F22.gearGroundY - 0.005;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.45;
    scene.add(grid);

    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: f22.textures.contactShadowMap,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 22.0), shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, F22.gearGroundY + 0.015, 0.25);
    scene.add(shadowPlane);

    const applyTheme = (theme: LightingTheme) => {
      if (theme === 'studioLight') {
        scene.background = new THREE.Color(0xdce2ea);
        scene.fog = new THREE.Fog(0xdce2ea, 36, 95);
        floorMat.color.setHex(0xd8dfe8);
        floorMat.roughness = 0.92;
        floorMesh.visible = true;
        grid.visible = true;
        shadowPlaneMat.opacity = 0.62;
        hemi.color.setHex(0xeef4ff);
        hemi.groundColor.setHex(0x7a8088);
        hemi.intensity = 0.85;
        keyLight.intensity = 2.15;
        fillLight.intensity = 0.95;
        rimLight.intensity = 1.35;
        renderer.toneMappingExposure = 1.08;
      } else {
        scene.background = new THREE.Color(0x161b22);
        scene.fog = new THREE.Fog(0x161b22, 34, 88);
        floorMat.color.setHex(0x1e242e);
        floorMat.roughness = 0.62;
        floorMesh.visible = true;
        grid.visible = false;
        shadowPlaneMat.opacity = 0.85;
        hemi.color.setHex(0x9fb8d8);
        hemi.groundColor.setHex(0x28303c);
        hemi.intensity = 0.65;
        keyLight.intensity = 2.35;
        fillLight.intensity = 1.15;
        rimLight.intensity = 1.85;
        renderer.toneMappingExposure = 1.12;
      }
      requestRender();
    };

    const snapOrAnimatePreset = (p: CameraPreset, instant = false) => {
      stateRef.current.preset = p;
      if (p === 'quad') {
        stateRef.current.isTransitioningCam = false;
        requestRender();
        return;
      }
      const pose = PRESET_POSES[p];
      _targetPos.set(pose.pos[0], pose.pos[1], pose.pos[2]);
      _targetLook.set(pose.target[0], pose.target[1], pose.target[2]);
      if (instant) {
        camera.position.copy(_targetPos);
        controls.target.copy(_targetLook);
        if (pose.fov && camera.fov !== pose.fov) {
          camera.fov = pose.fov;
          camera.updateProjectionMatrix();
        }
        stateRef.current.isTransitioningCam = false;
        controls.update();
      } else {
        if (pose.fov && camera.fov !== pose.fov) {
          camera.fov = pose.fov;
          camera.updateProjectionMatrix();
        }
        stateRef.current.isTransitioningCam = true;
      }
      requestRender();
    };

    sceneRefs.current = { floorMesh, grid, shadowPlane, keyLight, fillLight, rimLight, hemi, applyTheme, snapOrAnimatePreset };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Coalesced on-demand renderer paced properly on software WebGL
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const drawFrame = () => {
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;

      if (stateRef.current.preset === 'quad') {
        renderer.setScissorTest(true);
        const hw = Math.floor(w / 2);
        const hh = Math.floor(h / 2);
        const qAspect = hw / Math.max(1, hh);

        const views: Array<[THREE.PerspectiveCamera, number, number, number, number]> = [
          [qFront, 0, hh, hw, h - hh], // Top-Left: Frente
          [qSide, hw, hh, w - hw, h - hh], // Top-Right: Lado
          [qTop, 0, 0, hw, hh], // Bottom-Left: Arriba
          [qThreeQ, hw, 0, w - hw, hh], // Bottom-Right: 3/4
        ];

        for (const [cam, vx, vy, vw, vh] of views) {
          cam.aspect = qAspect;
          cam.updateProjectionMatrix();
          renderer.setViewport(vx, vy, vw, vh);
          renderer.setScissor(vx, vy, vw, vh);
          renderer.render(scene, cam);
        }
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
      } else {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        renderer.render(scene, camera);
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const now = performance.now();
        const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const st = stateRef.current;
        let needsMore = false;

        if (st.activeAnimation !== 'none') {
          // Advance active Three.js AnimationClip smoothly
          if (st.isPlaying) {
            mixer.update(dt);
            needsMore = true;
          }
          // Reveal internal ordnance / struts / afterburner automatically for dedicated cycles
          f22.refs.interiorWeapons.visible = st.activeAnimation === 'Ciclo_Bahias' || st.targetBays > 0.04;
          const gearActive = st.activeAnimation === 'Ciclo_Tren' || st.targetGear > 0.02;
          f22.refs.noseGearPivot.visible = gearActive;
          f22.refs.mainGearPivotL.visible = gearActive;
          f22.refs.mainGearPivotR.visible = gearActive;
          const burnOn =
            st.afterburner ||
            st.activeAnimation === 'Toberas_Vector' ||
            st.activeAnimation === 'Maniobra';
          f22.setAfterburner(burnOn);
        } else {
          // Exponentially damp aircraft back to clean level rest pose when idle
          f22.root.position.x = THREE.MathUtils.damp(f22.root.position.x, 0, 7.0, dt);
          f22.root.position.y = THREE.MathUtils.damp(f22.root.position.y, 0, 7.0, dt);
          f22.root.position.z = THREE.MathUtils.damp(f22.root.position.z, 0, 7.0, dt);
          f22.root.rotation.x = THREE.MathUtils.damp(f22.root.rotation.x, 0, 7.0, dt);
          f22.root.rotation.y = THREE.MathUtils.damp(f22.root.rotation.y, 0, 7.0, dt);
          f22.root.rotation.z = THREE.MathUtils.damp(f22.root.rotation.z, 0, 7.0, dt);
          if (
            Math.abs(f22.root.position.length()) > 0.004 ||
            Math.abs(f22.root.rotation.x) + Math.abs(f22.root.rotation.y) + Math.abs(f22.root.rotation.z) > 0.004
          ) {
            needsMore = true;
          }

          // Exponentially damp manual mechanical toggles (canopy, weapons bays, landing gear)
          const dampVal = (cur: number, tgt: number, lambda: number) => {
            const next = THREE.MathUtils.damp(cur, tgt, lambda, dt);
            if (Math.abs(next - tgt) > 0.003) {
              needsMore = true;
              return next;
            }
            return tgt;
          };

          st.canopyOpen = dampVal(st.canopyOpen, st.targetCanopy, 7.0);
          st.baysOpen = dampVal(st.baysOpen, st.targetBays, 7.0);
          st.gearDown = dampVal(st.gearDown, st.targetGear, 6.5);

          f22.applyAnimationState({
            canopyOpen: st.canopyOpen,
            baysOpen: st.baysOpen,
            gearDown: st.gearDown,
            nozzlePitch: 0,
          });
          f22.setAfterburner(st.afterburner);
        }

        // Smoothly hide floor plane while inspecting underside so camera is unobstructed
        if (floorMesh && grid && shadowPlane) {
          const isUnderside = st.preset === 'underside' || camera.position.y < -0.6;
          floorMesh.visible = !isUnderside;
          grid.visible = st.lighting === 'studioLight' && !isUnderside;
          shadowPlane.visible = !isUnderside;
        }

        // Exponentially damp camera preset transitions
        if (st.isTransitioningCam && st.preset !== 'quad') {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 7.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 7.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 7.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 7.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 7.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 7.5, dt);

          const dist = camera.position.distanceTo(_targetPos) + controls.target.distanceTo(_targetLook);
          if (dist < 0.04) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            st.isTransitioningCam = false;
          } else {
            needsMore = true;
          }
        }

        controls.update();
        drawFrame();

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) requestRender();
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    // Cancel camera transitions immediately on manual user drag
    const onControlStart = () => {
      stateRef.current.isTransitioningCam = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // WebGL context loss safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      onErrorRef.current?.('El contexto WebGL se perdió temporalmente.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    // Initial render
    applyTheme(stateRef.current.lighting);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      mixer.stopAllAction();
      mixerRef.current = null;
      activeActionRef.current = null;
      controls.dispose();
      f22.dispose();
      envTex.dispose();
      for (const sb of softboxes) scene.remove(sb);
      floorMat.dispose();
      floorMesh.geometry.dispose();
      shadowPlaneMat.dispose();
      shadowPlane.geometry.dispose();
      renderer.dispose();
      f22Ref.current = null;
      rendererRef.current = null;
    };
  }, []);

  // React to prop updates without recreating WebGL scene
  useEffect(() => {
    sceneRefs.current.snapOrAnimatePreset?.(preset, false);
  }, [preset]);

  useEffect(() => {
    stateRef.current.lighting = lighting;
    sceneRefs.current.applyTheme?.(lighting);
  }, [lighting]);

  useEffect(() => {
    stateRef.current.targetCanopy = canopyOpen ? 1 : 0;
    requestRenderRef.current();
  }, [canopyOpen]);

  useEffect(() => {
    stateRef.current.targetBays = baysOpen ? 1 : 0;
    requestRenderRef.current();
  }, [baysOpen]);

  useEffect(() => {
    stateRef.current.targetGear = gearDown ? 1 : 0;
    requestRenderRef.current();
  }, [gearDown]);

  useEffect(() => {
    stateRef.current.afterburner = afterburner;
    f22Ref.current?.setAfterburner(afterburner);
    requestRenderRef.current();
  }, [afterburner]);

  useEffect(() => {
    stateRef.current.wireframe = wireframe;
    f22Ref.current?.setWireframe(wireframe);
    requestRenderRef.current();
  }, [wireframe]);

  // Switch active AnimationClip cleanly via AnimationMixer
  useEffect(() => {
    stateRef.current.activeAnimation = activeAnimation;
    const mixer = mixerRef.current;
    const f22 = f22Ref.current;
    if (!mixer || !f22) return;

    if (activeActionRef.current) {
      activeActionRef.current.fadeOut(0.25);
      activeActionRef.current = null;
    }

    if (activeAnimation === 'none') {
      mixer.stopAllAction();
      // Reset articulated stabilators cleanly to neutral level
      const stabR = f22.root.getObjectByName('Stabilator_Pivot_R');
      const stabL = f22.root.getObjectByName('Stabilator_Pivot_L');
      if (stabR) stabR.rotation.set(0, 0, 0);
      if (stabL) stabL.rotation.set(0, 0, 0);
      requestRenderRef.current();
      return;
    }

    const clip = THREE.AnimationClip.findByName(f22.clips, activeAnimation);
    if (clip) {
      // Clear manual poses before clip takes ownership of joints
      f22.root.position.set(0, 0, 0);
      f22.root.rotation.set(0, 0, 0);
      f22.applyAnimationState({ canopyOpen: 0, baysOpen: 0, gearDown: 0, nozzlePitch: 0 });
      const action = mixer.clipAction(clip);
      action.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.22).play();
      action.paused = !stateRef.current.isPlaying;
      activeActionRef.current = action;
    }
    requestRenderRef.current();
  }, [activeAnimation]);

  useEffect(() => {
    stateRef.current.isPlaying = isPlaying;
    if (activeActionRef.current) {
      activeActionRef.current.paused = !isPlaying;
    }
    requestRenderRef.current();
  }, [isPlaying]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Isolated WebGL mount container */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Subtle hairline crosshairs & corner view labels only in Quad-View inspection mode */}
      {preset === 'quad' && (
        <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-2 grid-rows-2">
          {[
            { label: 'Frente', desc: 'Simetría frontal y tomas' },
            { label: 'Lado', desc: 'Perfil loft y derivas' },
            { label: 'Arriba', desc: 'Alas en diamante y uniones' },
            { label: '3/4', desc: 'Silueta y acabados PBR' },
          ].map((v, idx) => (
            <div
              key={v.label}
              className={`relative p-4 ${
                lighting === 'studioLight' ? 'border-[#111827]/12 text-[#1e293b]' : 'border-white/12 text-slate-200'
              } ${idx % 2 === 0 ? 'border-r' : ''} ${idx < 2 ? 'border-b' : ''}`}
            >
              <div className="flex items-baseline gap-2 text-xs font-medium tracking-wide">
                <span className="font-semibold">{v.label}</span>
                <span className="opacity-55">{v.desc}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
