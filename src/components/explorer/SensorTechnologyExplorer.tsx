import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  ArrowLeft,
  Droplets,
  Eye,
  EyeOff,
  Info,
  Layers,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Unplug,
} from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { THEMES } from '../themes/themes';
import {
  buildSensorExplorer3D,
  BuiltSensorExplorerScene,
  EXPLORER_LAYER_SPECS,
  EXPLORER_ZONES,
  ExplorerLayerId,
  ExplorerZoneId,
} from '../three/sensorExplorerBuilder';
import { StatusIndicator } from '../ui/SharedUI';

type PathFocus = 'all' | 'water' | 'health';
type ExplorerFaultMode = 'normal' | 'leak' | 'fault';

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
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

const LAYER_ORDER: ExplorerLayerId[] = [
  'pipe',
  'adhesive',
  'substrate',
  'water_path',
  'health_path',
  'protective',
  'terminals',
];

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _m = new THREE.Matrix4();

export function SensorTechnologyExplorer({
  onBackToTwin,
}: {
  onBackToTwin: () => void;
}) {
  const { state, themeId, reducedMotion } = useSimulation();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const [explodedPct, setExplodedPct] = useState<number>(0);
  const [selectedLayer, setSelectedLayer] =
    useState<ExplorerLayerId>('water_path');
  const [selectedZone, setSelectedZone] = useState<ExplorerZoneId>('Z2');
  const [pathFocus, setPathFocus] = useState<PathFocus>('all');
  const [faultMode, setFaultMode] = useState<ExplorerFaultMode>('normal');
  const [hiddenLayers, setHiddenLayers] = useState<
    Partial<Record<ExplorerLayerId, boolean>>
  >({});
  const [resetCamTick, setResetCamTick] = useState(0);

  // Synchronize initial mode gently if global simulation already has leak or sensor fault
  useEffect(() => {
    if (state.scenario === 'leak') {
      setFaultMode('leak');
    } else if (
      state.scenario === 'disconnection' ||
      state.scenario === 'strip_damage'
    ) {
      setFaultMode('fault');
    } else if (state.scenario === 'normal') {
      setFaultMode('normal');
    }
  }, [state.scenario]);

  const explorerRef = useRef({
    explodedPct,
    selectedLayer,
    selectedZone,
    pathFocus,
    faultMode,
    hiddenLayers,
    themeId,
    reducedMotion,
  });
  explorerRef.current = {
    explodedPct,
    selectedLayer,
    selectedZone,
    pathFocus,
    faultMode,
    hiddenLayers,
    themeId,
    reducedMotion,
  };

  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    built: BuiltSensorExplorerScene;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    currentExplode: number;
    camResetRequested: boolean;
    requestRedraw: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.shadowMap.enabled = !isSoftwareGl;

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 260);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const theme = THEMES[explorerRef.current.themeId];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.three.bgHex);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(5.5, 3.6, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.15, 0.68, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.6;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI / 2 + 0.18;
    controls.update();

    const keyLight = new THREE.DirectionalLight(
      theme.three.keyHex,
      theme.three.keyIntensity,
    );
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(
      theme.three.hemiSkyHex,
      theme.three.hemiGroundHex,
      theme.three.hemiIntensity,
    );
    scene.add(hemiLight);

    const built = buildSensorExplorer3D(
      renderer.capabilities.getMaxAnisotropy(),
      theme,
    );
    scene.add(built.root);

    sceneCtxRef.current = {
      scene,
      camera,
      renderer,
      controls,
      built,
      keyLight,
      hemiLight,
      currentExplode: 0,
      camResetRequested: false,
      requestRedraw: () => {},
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downXY = { x: 0, y: 0 };

    const pickHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.interactables, false);
      return hits.find((h) => {
        let o: THREE.Object3D | null = h.object;
        while (o) {
          if (!o.visible) return false;
          o = o.parent;
        }
        return true;
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      downXY = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) > 6) return;
      const hit = pickHit(e.clientX, e.clientY);
      if (hit) {
        const lid = hit.object.userData?.explorerLayerId as
          | ExplorerLayerId
          | undefined;
        const zid = hit.object.userData?.explorerZoneId as
          | ExplorerZoneId
          | undefined;
        if (lid) setSelectedLayer(lid);
        if (zid) setSelectedZone(zid);
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const hit = pickHit(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 280);
      const h = Math.max(entry.contentRect.height, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let flowPhase = 0;
    let leakPhase = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) return;
        polls++;
        const status = sync
          ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
          : gl.ALREADY_SIGNALED;
        if (status === gl.UNSIGNALED && polls < 18) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 70);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    if (sceneCtxRef.current) {
      sceneCtxRef.current.requestRedraw = () => {
        if (disposed) return;
        clearTimeout(frameId);
        cancelAnimationFrame(frameId);
        drawFrame();
      };
    }

    function drawFrame() {
      if (disposed) return;
      const ctx = sceneCtxRef.current;
      if (!ctx) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const {
        explodedPct: expPct,
        selectedLayer: selLayer,
        selectedZone: selZone,
        pathFocus: focus,
        faultMode: mode,
        hiddenLayers: hidden,
        reducedMotion: rMotion,
      } = explorerRef.current;

      const targetExplode = expPct / 100;
      ctx.currentExplode =
        isSoftwareGl || rMotion
          ? targetExplode
          : THREE.MathUtils.damp(ctx.currentExplode, targetExplode, 7, dt);

      ctx.built.guideGroup.visible = ctx.currentExplode > 0.05;

      // Apply layer explosion offsets & visibility
      for (const lid of LAYER_ORDER) {
        const grp = ctx.built.layerGroups[lid];
        grp.visible = !hidden[lid];
        grp.position.y =
          EXPLORER_LAYER_SPECS[lid].explodeOffset * ctx.currentExplode;
      }

      // Highlight Water-Sensing vs Health-Monitoring Paths & Fault States
      const waterFocused = focus === 'all' || focus === 'water';
      const healthFocused = focus === 'all' || focus === 'health';

      const isLeak = mode === 'leak';
      const isFault = mode === 'fault';

      ctx.built.waterTrackMat.color.setHex(isLeak ? 0xff6b7a : 0x00d8ff);
      ctx.built.waterTrackMat.emissive.setHex(isLeak ? 0xff4757 : 0x00b8e6);
      ctx.built.waterTrackMat.emissiveIntensity =
        selLayer === 'water_path' || focus === 'water'
          ? 1.15
          : waterFocused
            ? 0.72
            : 0.18;
      ctx.built.waterTrackMat.opacity = waterFocused ? 1 : 0.28;

      ctx.built.healthTrackMat.color.setHex(isFault ? 0xff5722 : 0xf59e0b);
      ctx.built.healthTrackMat.emissive.setHex(isFault ? 0xff5722 : 0xd97706);
      ctx.built.healthTrackMat.emissiveIntensity =
        isFault || selLayer === 'health_path' || focus === 'health'
          ? 1.15
          : healthFocused
            ? 0.68
            : 0.18;
      ctx.built.healthTrackMat.opacity = healthFocused ? 1 : 0.28;

      ctx.built.faultMarker.visible = isFault;
      const selZoneSpec =
        EXPLORER_ZONES.find((z) => z.id === selZone) ?? EXPLORER_ZONES[1];
      ctx.built.wetPatchMesh.visible = isLeak;
      ctx.built.wetPatchMesh.position.x = selZoneSpec.xCenter;

      // Zone collar colors
      for (const z of EXPLORER_ZONES) {
        const mat = ctx.built.zoneRingMats[z.id];
        const isTarget = z.id === selZone;
        const hex =
          isTarget && isLeak
            ? 0xff4757
            : isTarget && isFault
              ? 0xff5722
              : isTarget
                ? 0x43d6a0
                : 0x38bdf8;
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
        mat.emissiveIntensity = isTarget ? 0.92 : 0.3;
      }

      // Internal pipe flow animation (water remains inside pipe!)
      flowPhase = (flowPhase + dt * (rMotion ? 0.08 : 0.55)) % 1;
      for (let i = 0; i < 24; i++) {
        const u = (flowPhase + i / 24) % 1;
        const x = (u - 0.5) * 5.0;
        const y = Math.sin(i * 1.9) * 0.28;
        const z = Math.cos(i * 2.3) * 0.28;
        _s.setScalar(0.95);
        _m.compose(_v.set(x, y, z), _q, _s);
        ctx.built.flowStreamMesh.setMatrixAt(i, _m);
      }
      ctx.built.flowStreamMesh.instanceMatrix.needsUpdate = true;

      // Leak droplets escaping pipe wall -> contacting external sensing strip!
      leakPhase = (leakPhase + dt * (rMotion ? 0.2 : 1.5)) % 1;
      for (let i = 0; i < 20; i++) {
        if (!isLeak) {
          _s.setScalar(0);
          _m.compose(_v.set(0, -20, 0), _q, _s);
        } else {
          const p = (leakPhase + i / 20) % 1;
          const ang = i * 1.7;
          const arcX = selZoneSpec.xCenter + Math.cos(ang) * p * 0.42;
          const arcZ = -0.18 + Math.sin(ang) * p * 0.36;
          // Erupt up from pipe crown onto the strip outer layer, then drip down
          const arcY =
            0.72 +
            EXPLORER_LAYER_SPECS.pipe.explodeOffset * ctx.currentExplode +
            Math.sin(p * Math.PI) * 0.28 -
            p * p * 0.22;
          _s.setScalar(1.0 - p * 0.35);
          _m.compose(_v.set(arcX, arcY, arcZ), _q, _s);
        }
        ctx.built.leakDropMesh.setMatrixAt(i, _m);
      }
      ctx.built.leakDropMesh.instanceMatrix.needsUpdate = true;

      if (ctx.camResetRequested) {
        camera.position.set(5.5, 3.6 + ctx.currentExplode * 0.45, 6.2);
        controls.target.set(0.15, 0.68 + ctx.currentExplode * 0.52, 0);
        ctx.camResetRequested = false;
      } else if (isSoftwareGl) {
        controls.target.y = 0.68 + ctx.currentExplode * 0.52;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(drawFrame);
      } else {
        frameId = requestAnimationFrame(drawFrame);
      }
    }

    drawFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      envTex.dispose();
      built.dispose();
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, []);

  // Theme sync
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const t = THEMES[themeId];
    (ctx.scene.background as THREE.Color).setHex(t.three.bgHex);
    ctx.keyLight.color.setHex(t.three.keyHex);
    ctx.keyLight.intensity = t.three.keyIntensity;
    ctx.hemiLight.color.setHex(t.three.hemiSkyHex);
    ctx.hemiLight.groundColor.setHex(t.three.hemiGroundHex);
    ctx.hemiLight.intensity = t.three.hemiIntensity;
  }, [themeId]);

  useEffect(() => {
    if (resetCamTick > 0 && sceneCtxRef.current) {
      sceneCtxRef.current.camResetRequested = true;
      sceneCtxRef.current.requestRedraw();
    }
  }, [resetCamTick]);

  // Prompt immediate frame redraw when Explorer UI controls change
  useEffect(() => {
    sceneCtxRef.current?.requestRedraw();
  }, [explodedPct, selectedLayer, selectedZone, pathFocus, faultMode, hiddenLayers]);

  const toggleLayerVisibility = (id: ExplorerLayerId) => {
    setHiddenLayers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const layerSpec = EXPLORER_LAYER_SPECS[selectedLayer];
  const zoneSpec =
    EXPLORER_ZONES.find((z) => z.id === selectedZone) ?? EXPLORER_ZONES[1];

  const explorerStatusLabel =
    faultMode === 'leak'
      ? 'LEAK DETECTED'
      : faultMode === 'fault'
        ? 'SENSOR FAULT'
        : 'NORMAL';

  return (
    <div
      data-testid="sensor-technology-explorer"
      className="relative w-full h-full flex flex-col lg:flex-row overflow-hidden bg-[var(--aqua-bg-primary)]"
    >
      {/* Interactive 3D CAD Canvas Area */}
      <div className="relative flex-1 min-w-0 min-h-[280px] h-full">
        {webglError ? (
          <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-[var(--aqua-text-secondary)]">
            WebGL 3D view unavailable in current browser context. Select any
            layer on the right to inspect its engineering role.
          </div>
        ) : (
          <div
            ref={mountRef}
            className="w-full h-full touch-none"
            aria-label="Interactive 3D AQUASENSE Flexible Sensing Strip Model"
          />
        )}

        {/* Top Left Title + Back Switcher */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 bg-[var(--aqua-bg-secondary)]/95 border border-[var(--aqua-border)] rounded-xl px-2.5 py-1.5 shadow-lg">
            <button
              type="button"
              data-testid="explorer-back-twin"
              onClick={onBackToTwin}
              className="px-2 py-1 rounded-lg bg-[var(--aqua-panel)] border border-[var(--aqua-border)] text-[11px] font-semibold text-[var(--aqua-cyan)] hover:border-[var(--aqua-cyan)] flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Digital Twin</span>
            </button>
            <div className="min-w-0 pr-1">
              <h1 className="text-xs sm:text-sm font-display font-bold tracking-tight text-[var(--aqua-text-primary)] truncate">
                AQUASENSE SENSOR TECHNOLOGY
              </h1>
              <p className="text-[10px] font-mono text-[var(--aqua-text-secondary)] truncate">
                External Dual-Path Flexible Pipe Strip · Proposed Architecture
              </p>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 bg-[var(--aqua-bg-secondary)]/95 border border-[var(--aqua-border)] rounded-xl px-2.5 py-1.5 shadow-lg">
            <StatusIndicator status={explorerStatusLabel} />
            <span className="text-[10px] font-mono text-[var(--aqua-cyan)]">
              {zoneSpec.id}
            </span>
          </div>
        </div>

        {/* Bottom Docked View Controls (Assembled / Exploded / Path Highlight / Reset) */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-[var(--aqua-bg-secondary)]/95 border border-[var(--aqua-border)] rounded-xl p-1.5 shadow-lg max-w-full">
            <div className="flex items-center gap-1 pr-2 border-r border-[var(--aqua-border)]">
              <button
                type="button"
                data-testid="explorer-assembled-btn"
                onClick={() => setExplodedPct(0)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                  explodedPct < 15
                    ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                    : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                }`}
              >
                Assembled
              </button>
              <button
                type="button"
                data-testid="explorer-exploded-btn"
                onClick={() => setExplodedPct(100)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                  explodedPct >= 15
                    ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                    : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Exploded</span>
              </button>
              <input
                type="range"
                aria-label="Exploded view separation"
                min={0}
                max={100}
                step={5}
                value={explodedPct}
                onChange={(e) => setExplodedPct(Number(e.target.value))}
                className="w-20 sm:w-24 accent-[var(--aqua-cyan)] ml-1"
              />
            </div>

            <div className="flex items-center gap-1 pr-2 border-r border-[var(--aqua-border)]">
              <button
                type="button"
                onClick={() => setPathFocus('all')}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                  pathFocus === 'all'
                    ? 'bg-[var(--aqua-panel)] text-[var(--aqua-text-primary)] border border-[var(--aqua-border)]'
                    : 'text-[var(--aqua-text-secondary)]'
                }`}
              >
                Both Paths
              </button>
              <button
                type="button"
                data-testid="explorer-focus-water"
                onClick={() => {
                  setPathFocus('water');
                  setSelectedLayer('water_path');
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                  pathFocus === 'water'
                    ? 'bg-[#00D8FF]/20 border border-[#00D8FF] text-[#00D8FF]'
                    : 'text-[#00D8FF]/80 hover:text-[#00D8FF]'
                }`}
              >
                Water Path
              </button>
              <button
                type="button"
                data-testid="explorer-focus-health"
                onClick={() => {
                  setPathFocus('health');
                  setSelectedLayer('health_path');
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                  pathFocus === 'health'
                    ? 'bg-[#F59E0B]/20 border border-[#F59E0B] text-[#F59E0B]'
                    : 'text-[#F59E0B]/80 hover:text-[#F59E0B]'
                }`}
              >
                Health Path
              </button>
            </div>

            <button
              type="button"
              onClick={() => setResetCamTick((t) => t + 1)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)] flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset View</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right / Bottom Engineering Inspector & Layer Controls */}
      <aside className="w-full lg:w-[340px] xl:w-[370px] max-h-[44vh] lg:max-h-full shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--aqua-border)] bg-[var(--aqua-bg-secondary)] overflow-y-auto p-3 space-y-3">
        {/* Interactive Leak & Fault Simulation Triggers */}
        <section className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
              Interactive Strip Response
            </span>
            <span className="text-[10px] font-mono text-[var(--aqua-cyan)]">
              Simulated Lab
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {EXPLORER_ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                data-testid={`explorer-zone-${z.id}`}
                onClick={() => setSelectedZone(z.id)}
                className={`py-1.5 rounded-lg border text-[11px] font-mono font-bold transition-colors ${
                  selectedZone === z.id
                    ? 'bg-[var(--aqua-cyan)]/18 border-[var(--aqua-cyan)] text-[var(--aqua-cyan)]'
                    : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-secondary)]'
                }`}
              >
                {z.id}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="explorer-mode-normal"
              onClick={() => setFaultMode('normal')}
              className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 ${
                faultMode === 'normal'
                  ? 'bg-[var(--aqua-green)]/18 border-[var(--aqua-green)] text-[var(--aqua-green)]'
                  : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Dry Normal</span>
            </button>
            <button
              type="button"
              data-testid="explorer-mode-leak"
              onClick={() => setFaultMode('leak')}
              className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 ${
                faultMode === 'leak'
                  ? 'bg-[var(--aqua-red)]/18 border-[var(--aqua-red)] text-[var(--aqua-red)]'
                  : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
              }`}
            >
              <Droplets className="w-3 h-3" />
              <span>Leak Contact</span>
            </button>
            <button
              type="button"
              data-testid="explorer-mode-fault"
              onClick={() => setFaultMode('fault')}
              className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 ${
                faultMode === 'fault'
                  ? 'bg-[var(--aqua-amber)]/18 border-[var(--aqua-amber)] text-[var(--aqua-amber)]'
                  : 'bg-[var(--aqua-surface)] border-[var(--aqua-border)] text-[var(--aqua-text-primary)]'
              }`}
            >
              <Unplug className="w-3 h-3" />
              <span>Strip Damage</span>
            </button>
          </div>

          <p className="text-[11px] text-[var(--aqua-text-secondary)]">
            <strong className="text-[var(--aqua-text-primary)]">
              {zoneSpec.label}:
            </strong>{' '}
            {zoneSpec.description}
          </p>
        </section>

        {/* Layer Visibility & Selection */}
        <section className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-border)] p-2.5 space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--aqua-text-secondary)]">
            Strip Architecture Layers (Click to Inspect)
          </div>
          <div className="space-y-1">
            {LAYER_ORDER.map((lid) => {
              const spec = EXPLORER_LAYER_SPECS[lid];
              const isSelected = selectedLayer === lid;
              const isHidden = Boolean(hiddenLayers[lid]);
              return (
                <div
                  key={lid}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 transition-colors ${
                    isSelected
                      ? 'bg-[var(--aqua-surface)] border-[var(--aqua-cyan)]'
                      : 'bg-[var(--aqua-surface)]/70 border-[var(--aqua-border)]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`explorer-layer-select-${lid}`}
                    onClick={() => setSelectedLayer(lid)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: spec.accentHex }}
                    />
                    <span
                      className={`text-xs font-semibold truncate ${
                        isHidden
                          ? 'opacity-45 line-through text-[var(--aqua-text-secondary)]'
                          : 'text-[var(--aqua-text-primary)]'
                      }`}
                    >
                      {spec.shortName}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLayerVisibility(lid)}
                    aria-label={`${isHidden ? 'Show' : 'Hide'} ${spec.shortName}`}
                    className="p-1 rounded text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
                  >
                    {isHidden ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Component Engineering Explanation Card */}
        <section
          data-testid="explorer-component-detail"
          className="rounded-xl bg-[var(--aqua-panel)] border border-[var(--aqua-cyan)]/40 p-3 space-y-1.5"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-[var(--aqua-cyan)]">
            <Info className="w-3.5 h-3.5" />
            <span>Selected Layer Specification</span>
          </div>
          <h2 className="text-sm font-display font-bold text-[var(--aqua-text-primary)]">
            {layerSpec.name}
          </h2>
          <p className="text-xs font-semibold text-[var(--aqua-text-primary)]">
            Purpose: {layerSpec.purpose}
          </p>
          <p className="text-xs leading-relaxed text-[var(--aqua-text-secondary)]">
            {layerSpec.explanation}
          </p>
        </section>

        {/* Mandatory Scientific Integrity & Continuity Limitation Disclaimer */}
        <section
          data-testid="explorer-scientific-disclaimer"
          className="rounded-xl bg-[var(--aqua-amber)]/10 border border-[var(--aqua-amber)]/45 p-2.5 space-y-1"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase text-[var(--aqua-amber)]">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Proposed Architecture &amp; Scientific Scope</span>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--aqua-text-primary)] opacity-90">
            This 3D assembly demonstrates the proposed AQUASENSE external
            sensing architecture.{' '}
            <strong className="text-[var(--aqua-amber)]">
              Electrical continuity monitoring alone does not guarantee that
              every point of the strip remains sensitive to water
            </strong>
            ; localized fouling or surface isolation requires physical or
            wet-reference validation.
          </p>
          {faultMode === 'fault' && (
            <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono text-[var(--aqua-amber)]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Active Simulation: Open-circuit health fault renders zone{' '}
                {zoneSpec.id} unmonitored.
              </span>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
