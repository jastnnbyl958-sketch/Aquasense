import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useSimulation } from '../../context/SimulationContext';
import { SelectableTwinObject, WallMode } from '../../simulation/types';
import { THEMES } from '../themes/themes';
import {
  buildFacility3D,
  BuiltFacilityScene,
  getModePresetFlags,
  getSensorHexColor,
} from './facilityBuilder';
import { applyThemeToMaterials } from './materials';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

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

export function DigitalTwinCanvas() {
  const {
    state,
    facility,
    themeId,
    visualMode,
    wallMode,
    floorFilter,
    cameraPreset,
    cameraTriggerId,
    focusTriggerId,
    selectedObject,
    selectTwinObject,
    simplified3D,
    reducedMotion,
  } = useSimulation();

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const simRef = useRef({
    state,
    facility,
    themeId,
    visualMode,
    wallMode,
    floorFilter,
    selectedObject,
    reducedMotion,
    selectTwinObject,
  });
  simRef.current = {
    state,
    facility,
    themeId,
    visualMode,
    wallMode,
    floorFilter,
    selectedObject,
    reducedMotion,
    selectTwinObject,
  };

  const hoveredObjectRef = useRef<SelectableTwinObject | null>(null);

  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    built: BuiltFacilityScene | null;
    flowMesh: THREE.InstancedMesh;
    leakMesh: THREE.InstancedMesh;
    wirePulseMesh: THREE.InstancedMesh;
    maxAnisotropy: number;
    lastAppliedWallMode: WallMode | null;
    lastAppliedFloorFilter: number | 'all' | null;
    camTransition: {
      active: boolean;
      pos: THREE.Vector3;
      target: THREE.Vector3;
    };
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareGl();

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
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    const sectionClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored,
    );

    const initialTheme = THEMES[simRef.current.themeId];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialTheme.three.bgHex);
    scene.fog = new THREE.FogExp2(initialTheme.three.fogHex, initialTheme.three.fogDensity);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    const defCam = simRef.current.facility.cameraDefault;
    camera.position.set(
      defCam.position.x,
      defCam.position.y,
      defCam.position.z,
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(defCam.target.x, defCam.target.y, defCam.target.z);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.6;
    controls.maxDistance = 40;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.update();

    const keyLight = new THREE.DirectionalLight(
      initialTheme.three.keyHex,
      initialTheme.three.keyIntensity,
    );
    keyLight.position.set(13, 19, 13);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    keyLight.shadow.camera.left = -15;
    keyLight.shadow.camera.right = 15;
    keyLight.shadow.camera.top = 15;
    keyLight.shadow.camera.bottom = -15;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(
      initialTheme.three.hemiSkyHex,
      initialTheme.three.hemiGroundHex,
      initialTheme.three.hemiIntensity,
    );
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(
      initialTheme.three.rimHex,
      initialTheme.three.rimIntensity,
    );
    rimLight.position.set(-13, 10, -11);
    scene.add(rimLight);

    // Water flow particles inside pipes (64 instances)
    const flowGeo = new THREE.SphereGeometry(0.05, 8, 8);
    const flowMat = new THREE.MeshStandardMaterial({
      color: 0x8af6ff,
      emissive: 0x43d9ee,
      emissiveIntensity: 1.15,
      roughness: 0.15,
    });
    const flowMesh = new THREE.InstancedMesh(flowGeo, flowMat, 64);
    flowMesh.frustumCulled = false;
    scene.add(flowMesh);

    // Leak spray droplets (28 instances)
    const leakGeo = new THREE.SphereGeometry(0.06, 8, 8);
    const leakMat = new THREE.MeshStandardMaterial({
      color: 0xff6377,
      emissive: 0xff3b56,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    const leakMesh = new THREE.InstancedMesh(leakGeo, leakMat, 28);
    leakMesh.frustumCulled = false;
    scene.add(leakMesh);

    // Electrical telemetry packets flowing along wiring harnesses -> ESP32 (48 instances)
    const wirePulseGeo = new THREE.SphereGeometry(0.036, 8, 8);
    const wirePulseMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x43d9ee,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });
    const wirePulseMesh = new THREE.InstancedMesh(wirePulseGeo, wirePulseMat, 48);
    wirePulseMesh.frustumCulled = false;
    scene.add(wirePulseMesh);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const initialBuilt = buildFacility3D(
      simRef.current.facility,
      simplified3D,
      maxAnisotropy,
    );
    scene.add(initialBuilt.root);

    const camTransition = {
      active: false,
      pos: camera.position.clone(),
      target: controls.target.clone(),
    };

    controls.addEventListener('start', () => {
      camTransition.active = false;
    });

    sceneCtxRef.current = {
      scene,
      camera,
      renderer,
      controls,
      keyLight,
      hemiLight,
      rimLight,
      built: initialBuilt,
      flowMesh,
      leakMesh,
      wirePulseMesh,
      maxAnisotropy,
      lastAppliedWallMode: null,
      lastAppliedFloorFilter: null,
      camTransition,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownXY = { x: 0, y: 0 };

    const pickHit = (clientX: number, clientY: number) => {
      const ctx = sceneCtxRef.current;
      if (!ctx || !ctx.built) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(ctx.built.interactables, false);
      const visibleHits = hits.filter((h) => {
        let obj: THREE.Object3D | null = h.object;
        while (obj) {
          if (!obj.visible) return false;
          obj = obj.parent;
        }
        return true;
      });
      if (visibleHits.length === 0) return null;

      const hardwareHit = visibleHits.find((h) => {
        const kind = (h.object.userData?.twinObject as SelectableTwinObject | undefined)?.kind;
        return kind && kind !== 'room';
      });
      const chosen = hardwareHit ?? visibleHits[0];
      return (chosen.object.userData?.twinObject as SelectableTwinObject | undefined) ?? null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownXY = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dx = ev.clientX - pointerDownXY.x;
      const dy = ev.clientY - pointerDownXY.y;
      if (Math.hypot(dx, dy) > 6) return;
      const hit = pickHit(ev.clientX, ev.clientY);
      if (hit) {
        simRef.current.selectTwinObject(hit, false);
      }
    };

    const onDoubleClick = (ev: MouseEvent) => {
      const hit = pickHit(ev.clientX, ev.clientY);
      if (hit) {
        simRef.current.selectTwinObject(hit, true);
      }
    };

    let lastHoverCheck = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 65) return;
      lastHoverCheck = now;
      const hit = pickHit(ev.clientX, ev.clientY);
      hoveredObjectRef.current = hit;
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);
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

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let flowPhase = 0;
    let leakPhase = 0;
    let wirePhase = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync
          ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
          : gl.ALREADY_SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateSceneAndDraw() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const {
        state: s,
        visualMode: mode,
        wallMode: wMode,
        floorFilter: fFilter,
        selectedObject: sel,
        reducedMotion: rMotion,
      } = simRef.current;
      const hov = hoveredObjectRef.current;

      const ctx = sceneCtxRef.current;
      if (ctx && ctx.built) {
        const built = ctx.built;
        const {
          effectiveWallMode,
          highlightPipes,
          highlightStrips,
          highlightWiring,
        } = getModePresetFlags(mode, wMode);

        if (ctx.lastAppliedWallMode !== effectiveWallMode) {
          ctx.lastAppliedWallMode = effectiveWallMode;
        }
        const isStripMode = mode === 'pipes_strip';
        const isTransparent = effectiveWallMode === 'transparent';
        built.materials.exteriorWallMat.transparent = isTransparent;
        built.materials.exteriorWallMat.opacity = isStripMode
          ? 0.08
          : isTransparent
            ? 0.16
            : 0.94;
        built.materials.exteriorWallMat.depthWrite = !isTransparent;

        built.materials.partitionWallMat.transparent = isTransparent;
        built.materials.partitionWallMat.opacity = isStripMode
          ? 0.07
          : isTransparent
            ? 0.14
            : 0.92;
        built.materials.partitionWallMat.depthWrite = !isTransparent;

        built.materials.furnitureMat.opacity = isStripMode ? 0.14 : 0.78;
        built.materials.glassMat.opacity = isStripMode ? 0.08 : 0.28;

        const wallsShown = effectiveWallMode !== 'hidden';
        built.floorWallGroups.forEach((fwg) => {
          fwg.visible = wallsShown;
        });

        const topCutY = fFilter === 'all' ? 100 : fFilter * 3.0 + 0.34;
        sectionClipPlane.constant = topCutY;

        if (ctx.lastAppliedFloorFilter !== fFilter) {
          ctx.lastAppliedFloorFilter = fFilter;
          const clipVal = fFilter === 'all' ? null : [sectionClipPlane];
          for (const p of built.pipes) {
            if (p.isVerticalTrunk) {
              p.material.clippingPlanes = clipVal;
              p.material.needsUpdate = true;
              if (p.carrierMat) {
                p.carrierMat.clippingPlanes = clipVal;
                p.carrierMat.needsUpdate = true;
              }
              if (p.waterStripMat) {
                p.waterStripMat.clippingPlanes = clipVal;
                p.waterStripMat.needsUpdate = true;
              }
              if (p.healthStripMat) {
                p.healthStripMat.clippingPlanes = clipVal;
                p.healthStripMat.needsUpdate = true;
              }
              p.mesh.visible = !(
                p.id.includes('main-header') &&
                fFilter !== 'all' &&
                p.floor > fFilter
              );
              if (p.carrierMesh) p.carrierMesh.visible = p.mesh.visible;
              if (p.waterStripMesh) p.waterStripMesh.visible = p.mesh.visible;
              if (p.healthStripMesh) p.healthStripMesh.visible = p.mesh.visible;
            }
          }
        }

        built.floorGroups.forEach((grp, floorNum) => {
          grp.visible = fFilter === 'all' || fFilter === floorNum;
        });
        built.roofGroup.visible = fFilter === 'all' && wallsShown && !isStripMode;
        built.tankGroup.visible =
          fFilter === 'all' || fFilter === simRef.current.facility.floors;

        built.roomMeshes.forEach(({ mat, floor }, roomId) => {
          const floorOk = fFilter === 'all' || fFilter === floor;
          const isSel = sel?.id === roomId;
          const isHov = hov?.id === roomId;
          mat.opacity = !floorOk ? 0.0 : isSel ? 0.28 : isHov ? 0.14 : 0.025;
          mat.emissive.setHex(isSel || isHov ? 0x43d9ee : 0x000000);
          mat.emissiveIntensity = isSel ? 0.38 : isHov ? 0.2 : 0;
        });

        // Tank dynamic water volume, surface meniscus & ultrasonic beam
        const levelRatio = Math.max(0.08, Math.min(1, s.tankLevelPct / 100));
        built.tankWaterMesh.scale.y = levelRatio;
        built.tankWaterMesh.position.y =
          0.16 + built.tankHeight * 0.45 * levelRatio;
        built.tankWaterSurface.position.y =
          0.17 + built.tankHeight * 0.9 * levelRatio + Math.sin(now * 0.0025) * 0.01;
        built.tankSensorBeam.visible = s.esp32.connectivity !== 'hardware_failure';

        // Pump status collar & flywheel rotor
        built.pumpCollarMat.color.setHex(
          s.pumpRunning ? 0x43d6a0 : 0xffbd59,
        );
        built.pumpCollarMat.emissive.setHex(
          s.pumpRunning ? 0x43d6a0 : 0xffbd59,
        );
        if (s.isRunning && !s.isPaused && s.pumpRunning && !rMotion) {
          built.pumpRotorGroup.rotation.x += dt * (4.2 * (s.pumpPowerPct / 100));
        }

        // Inline Pressure Gauge Needle rotation (0 bar -> +2.1 rad, 6 bar -> -2.1 rad)
        const pressureNorm = Math.max(0, Math.min(1, s.systemPressureBar / 6.0));
        built.pressureNeedlePivot.rotation.z = (0.5 - pressureNorm) * 4.2;

        // Inline Turbine Flow Rotor spin proportional to systemFlowLpm
        if (s.isRunning && !s.isPaused && s.pumpRunning && s.systemFlowLpm > 0 && !rMotion) {
          built.flowTurbineGroup.rotation.x += dt * (2.5 + s.systemFlowLpm * 0.18);
        }

        // ESP32 Edge Controller Status LED + Wi-Fi Signal Rings
        const espConn = s.esp32.connectivity;
        const espHex =
          espConn === 'hardware_failure'
            ? 0xff6377
            : espConn === 'low_signal'
              ? 0xffbd59
              : 0x43d6a0;
        built.esp32LedMat.color.setHex(espHex);
        built.esp32LedMat.emissive.setHex(espHex);
        built.esp32LedMat.emissiveIntensity =
          espConn === 'hardware_failure' ? 0.35 : 1.1;

        built.esp32SignalMat.color.setHex(espHex);
        const pulseWave = Math.sin(now * 0.005);
        built.esp32SignalRings.forEach((ring, idx) => {
          if (espConn === 'hardware_failure') {
            ring.visible = false;
          } else if (espConn === 'low_signal') {
            ring.visible = idx === 0;
            ring.scale.setScalar(0.95 + pulseWave * 0.06);
          } else {
            ring.visible = true;
            ring.scale.setScalar(1 + Math.sin(now * 0.005 - idx * 0.9) * 0.07);
          }
        });

        // Pipes & Prominent Dual-Track Flexible Strips
        const leakingPipes: typeof built.pipes = [];
        for (const p of built.pipes) {
          const pState = s.pipes[p.id];
          const sensorDef = simRef.current.facility.sensors.find(
            (sn) => sn.pipeId === p.id,
          );
          const sensorState = sensorDef ? s.sensors[sensorDef.id] : undefined;
          const isSel =
            sel?.id === p.id ||
            (sel?.kind === 'valve' && sel.meta?.pipeId === p.id) ||
            (sel?.kind === 'strip' && sel.meta?.pipeId === p.id) ||
            (sel?.zoneId === p.zoneId && (sel.kind === 'pipe' || sel.kind === 'strip'));
          const isHov = hov?.id === p.id;

          let pipeHex = !p.hasSensingStrip
            ? 0x475569
            : p.type === 'secondary_branch'
              ? 0x3b82f6
              : 0x22d3ee;
          let emissiveInt = !p.hasSensingStrip
            ? 0.08
            : highlightPipes
              ? isStripMode
                ? 0.24
                : 0.32
              : 0.16;

          if (pState && !pState.valveOpen) {
            pipeHex = 0x5d728a;
            emissiveInt = 0.1;
          } else if (pState?.isLeaking) {
            pipeHex = 0xff6377;
            emissiveInt = s.isRunning ? 0.78 : 0.42;
            if (
              s.isRunning &&
              (fFilter === 'all' ||
                p.floor === fFilter ||
                p.isVerticalTrunk)
            ) {
              leakingPipes.push(p);
            }
          } else if (pState?.monitoringStatus === 'PressureAnomaly') {
            pipeHex = 0xffbd59;
            emissiveInt = 0.62;
          } else if (
            sensorState &&
            (sensorState.status === 'OPEN_CIRCUIT' ||
              sensorState.status === 'DEGRADED')
          ) {
            pipeHex = 0xff9f1c;
            emissiveInt = 0.46;
          } else if (sensorState && sensorState.status === 'UNKNOWN') {
            pipeHex = 0x91a8bf;
            emissiveInt = 0.2;
          }

          if (isSel) emissiveInt = Math.max(emissiveInt, 0.82);
          else if (isHov) emissiveInt = Math.max(emissiveInt, 0.55);

          p.material.color.setHex(pipeHex);
          p.material.emissive.setHex(pipeHex);
          p.material.emissiveIntensity = emissiveInt;

          // Track 1: Water-Sensing Path (Cyan / Electric Blue nominally; Red on LEAK DETECTED)
          if (p.waterStripMesh && p.waterStripMat && sensorState) {
            const waterHex =
              sensorState.status === 'LEAK_DETECTED'
                ? 0xff4757
                : !sensorState.signalReliable || espConn === 'hardware_failure'
                  ? 0x91a8bf
                  : 0x00d8ff;
            p.waterStripMat.color.setHex(waterHex);
            p.waterStripMat.emissive.setHex(waterHex);
            p.waterStripMat.emissiveIntensity =
              sensorState.status === 'LEAK_DETECTED'
                ? 1.25
                : highlightStrips
                  ? isStripMode
                    ? 1.0
                    : 0.78
                  : 0.48;
          }

          // Track 2: Independent Health-Monitoring Path (Amber / Orange nominally; Bright Fault Orange on OPEN_CIRCUIT)
          if (p.healthStripMesh && p.healthStripMat && sensorState) {
            const healthHex =
              !sensorState.signalReliable || espConn === 'hardware_failure'
                ? 0x91a8bf
                : !sensorState.continuityOk
                  ? 0xff5722
                  : sensorState.status === 'DEGRADED'
                    ? 0xfacc15
                    : 0xf59e0b;
            p.healthStripMat.color.setHex(healthHex);
            p.healthStripMat.emissive.setHex(healthHex);
            p.healthStripMat.emissiveIntensity =
              !sensorState.continuityOk
                ? 1.2
                : highlightStrips
                  ? isStripMode
                    ? 0.96
                    : 0.72
                  : 0.48;
          }

          if (p.breakMarkerMesh && sensorState) {
            p.breakMarkerMesh.visible = !sensorState.continuityOk;
          }
        }

        // Valves
        for (const v of built.valves) {
          const isSel = sel?.id === v.id;
          const isHov = hov?.id === v.id;
          const isValveOpen = s.pipes[v.pipeId]?.valveOpen !== false;
          const wheelHex = isValveOpen ? 0xffbd59 : 0xff6377;
          v.wheelMat.color.setHex(wheelHex);
          v.wheelMat.emissive.setHex(wheelHex);
          v.wheelMat.emissiveIntensity = isSel
            ? 0.95
            : isHov
              ? 0.6
              : isValveOpen
                ? 0.25
                : 0.45;
        }

        // Strip Sensor Terminal Nodes + Zone Badges
        for (const sn of built.sensors) {
          const snState = s.sensors[sn.id];
          const hex =
            espConn === 'hardware_failure'
              ? 0xff6377
              : snState
                ? getSensorHexColor(snState.status)
                : 0x43d6a0;
          const isSel = sel?.id === sn.id;
          const isHov = hov?.id === sn.id;
          sn.capMat.color.setHex(hex);
          sn.capMat.emissive.setHex(hex);
          sn.capMat.emissiveIntensity = isSel ? 1.1 : isHov ? 0.9 : 0.68;
          if (sn.badgeMat && sn.badgeSprite) {
            sn.badgeMat.color.setHex(hex);
            sn.badgeMat.opacity = isStripMode ? 0.98 : 0.68;
            sn.badgeSprite.visible =
              isStripMode || isSel || (snState?.status ?? 'NORMAL') !== 'NORMAL';
          }
        }

        // Color-coded Wiring Harnesses -> ESP32
        for (const w of built.wires) {
          const isSel = sel?.id === w.id;
          const isHov = hov?.id === w.id;
          const sensorSt = w.sensorId ? s.sensors[w.sensorId] : undefined;
          let wireColor = w.baseHex;
          if (espConn === 'hardware_failure') {
            wireColor = 0x64748b;
          } else if (sensorSt?.status === 'LEAK_DETECTED') {
            wireColor = 0xff6377;
          } else if (
            sensorSt?.status === 'OPEN_CIRCUIT' ||
            sensorSt?.status === 'DEGRADED' ||
            espConn === 'low_signal'
          ) {
            wireColor = 0xffbd59;
          }
          w.material.color.setHex(wireColor);
          w.material.emissive.setHex(wireColor);
          w.material.emissiveIntensity =
            espConn === 'hardware_failure'
              ? 0.08
              : isSel
                ? 1.05
                : isHov || highlightWiring
                  ? 0.72
                  : 0.34;
        }

        // Animated water flow droplets
        const flowSpeedFactor =
          !s.isRunning || s.isPaused || !s.pumpRunning || s.systemFlowLpm <= 0
            ? 0
            : rMotion
              ? 0.08
              : Math.min(1.6, 0.35 + (s.systemFlowLpm / 40) * 0.55);
        flowPhase = (flowPhase + dt * flowSpeedFactor) % 1;

        const showFlowDroplets =
          s.isRunning && s.pumpRunning && s.systemFlowLpm > 0;

        let flowIdx = 0;
        if (showFlowDroplets && built.pipes.length > 0) {
          const visiblePipes = built.pipes.filter((p) => {
            const pState = s.pipes[p.id];
            return (
              p.mesh.visible &&
              pState?.valveOpen !== false &&
              (pState?.flowLpm ?? 1) > 0 &&
              (fFilter === 'all' ||
                p.floor === fFilter ||
                p.isVerticalTrunk)
            );
          });
          const perPipe =
            visiblePipes.length > 0
              ? Math.max(2, Math.floor(64 / visiblePipes.length))
              : 0;
          for (const p of visiblePipes) {
            const pState = s.pipes[p.id];
            const isLeak = Boolean(pState?.isLeaking);
            _color.setHex(isLeak ? 0xff8a99 : 0x8af6ff);
            for (let k = 0; k < perPipe && flowIdx < 64; k++) {
              const t = (flowPhase + k / perPipe) % 1;
              p.curve.getPointAt(t, _v1);
              if (fFilter !== 'all' && _v1.y > topCutY) continue;
              _scale.setScalar(isLeak ? 1.25 : 0.9);
              _mat4.compose(_v1, _quat, _scale);
              flowMesh.setMatrixAt(flowIdx, _mat4);
              flowMesh.setColorAt(flowIdx, _color);
              flowIdx++;
            }
          }
        }
        _scale.setScalar(0);
        for (let i = flowIdx; i < 64; i++) {
          _mat4.compose(_v2.set(0, -100, 0), _quat, _scale);
          flowMesh.setMatrixAt(i, _mat4);
        }
        flowMesh.instanceMatrix.needsUpdate = true;
        if (flowMesh.instanceColor) flowMesh.instanceColor.needsUpdate = true;

        // Animated leak droplets
        const leakSpeedFactor =
          !s.isRunning || s.isPaused || leakingPipes.length === 0
            ? 0
            : rMotion
              ? 0.25
              : 1.8;
        leakPhase = (leakPhase + dt * leakSpeedFactor) % 1;

        let leakIdx = 0;
        if (leakingPipes.length > 0 && s.isRunning) {
          const dropsPerLeak = Math.floor(28 / leakingPipes.length);
          for (const lp of leakingPipes) {
            for (let d = 0; d < dropsPerLeak && leakIdx < 28; d++) {
              const phase = (leakPhase + d / dropsPerLeak) % 1;
              const angle = d * 2.1;
              const spread = phase * 0.36;
              // Erupt slightly outward along pipe exterior normal onto the strip, then cascade downward
              const pushOut = Math.sin(Math.min(1, phase * 1.6) * Math.PI) * 0.22;
              _v1.set(
                lp.leakAnchor.x + lp.leakNormal.x * pushOut + Math.cos(angle) * spread,
                Math.max(
                  0.24,
                  lp.leakAnchor.y + lp.leakNormal.y * pushOut - phase * phase * 1.35,
                ),
                lp.leakAnchor.z + lp.leakNormal.z * pushOut + Math.sin(angle) * spread,
              );
              _scale.setScalar(1.05 - phase * 0.42);
              _mat4.compose(_v1, _quat, _scale);
              leakMesh.setMatrixAt(leakIdx, _mat4);
              leakIdx++;
            }
          }
        }
        _scale.setScalar(0);
        for (let i = leakIdx; i < 28; i++) {
          _mat4.compose(_v2.set(0, -100, 0), _quat, _scale);
          leakMesh.setMatrixAt(i, _mat4);
        }
        leakMesh.instanceMatrix.needsUpdate = true;

        // Animated electrical signal pulses along wires -> ESP32
        const wireSpeed =
          espConn === 'hardware_failure'
            ? 0
            : espConn === 'low_signal'
              ? 0.28
              : rMotion
                ? 0.12
                : 0.72;
        wirePhase = (wirePhase + dt * wireSpeed) % 1;

        let wirePulseIdx = 0;
        if (espConn !== 'hardware_failure' && built.wires.length > 0) {
          const pulsesPerWire = Math.max(
            2,
            Math.floor(48 / built.wires.length),
          );
          for (const w of built.wires) {
            const sensorSt = w.sensorId ? s.sensors[w.sensorId] : undefined;
            const isOpenCircuit = sensorSt?.status === 'OPEN_CIRCUIT';
            if (isOpenCircuit) continue;

            _color.setHex(
              sensorSt?.status === 'LEAK_DETECTED'
                ? 0xff6377
                : espConn === 'low_signal'
                  ? 0xffbd59
                  : w.baseHex,
            );
            for (let k = 0; k < pulsesPerWire && wirePulseIdx < 48; k++) {
              const t = (wirePhase + k / pulsesPerWire) % 1;
              w.curve.getPointAt(t, _v1);
              _scale.setScalar(highlightWiring ? 1.2 : 0.88);
              _mat4.compose(_v1, _quat, _scale);
              wirePulseMesh.setMatrixAt(wirePulseIdx, _mat4);
              wirePulseMesh.setColorAt(wirePulseIdx, _color);
              wirePulseIdx++;
            }
          }
        }
        _scale.setScalar(0);
        for (let i = wirePulseIdx; i < 48; i++) {
          _mat4.compose(_v2.set(0, -100, 0), _quat, _scale);
          wirePulseMesh.setMatrixAt(i, _mat4);
        }
        wirePulseMesh.instanceMatrix.needsUpdate = true;
        if (wirePulseMesh.instanceColor) {
          wirePulseMesh.instanceColor.needsUpdate = true;
        }
      }

      if (camTransition.active) {
        if (isSoftwareGl || simRef.current.reducedMotion) {
          camera.position.copy(camTransition.pos);
          controls.target.copy(camTransition.target);
          camTransition.active = false;
        } else {
          const alpha = 1 - Math.exp(-7.5 * dt);
          camera.position.lerp(camTransition.pos, alpha);
          controls.target.lerp(camTransition.target, alpha);
          if (
            camera.position.distanceTo(camTransition.pos) < 0.05 &&
            controls.target.distanceTo(camTransition.target) < 0.05
          ) {
            camera.position.copy(camTransition.pos);
            controls.target.copy(camTransition.target);
            camTransition.active = false;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(updateSceneAndDraw);
      } else {
        frameId = requestAnimationFrame(updateSceneAndDraw);
      }
    }

    updateSceneAndDraw();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost,
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored,
      );
      controls.dispose();
      envTex.dispose();
      flowGeo.dispose();
      flowMat.dispose();
      leakGeo.dispose();
      leakMat.dispose();
      wirePulseGeo.dispose();
      wirePulseMat.dispose();
      sceneCtxRef.current?.built?.dispose();
      renderer.dispose();
      sceneCtxRef.current = null;
    };
    // Mount WebGL once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild 3D geometry when facility or simplified3D changes
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    if (ctx.built) {
      ctx.scene.remove(ctx.built.root);
      ctx.built.dispose();
    }

    const nextBuilt = buildFacility3D(
      facility,
      simplified3D,
      ctx.maxAnisotropy,
    );
    applyThemeToMaterials(nextBuilt.materials, THEMES[simRef.current.themeId]);
    ctx.scene.add(nextBuilt.root);
    ctx.built = nextBuilt;
    ctx.lastAppliedWallMode = null;
    ctx.lastAppliedFloorFilter = null;

    ctx.camTransition.pos.set(
      facility.cameraDefault.position.x,
      facility.cameraDefault.position.y,
      facility.cameraDefault.position.z,
    );
    ctx.camTransition.target.set(
      facility.cameraDefault.target.x,
      facility.cameraDefault.target.y,
      facility.cameraDefault.target.z,
    );
    ctx.camTransition.active = true;
  }, [facility, simplified3D]);

  // Synchronize 3D lighting, background, fog, and materials when themeId changes
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const theme = THEMES[themeId];
    (ctx.scene.background as THREE.Color).setHex(theme.three.bgHex);
    if (ctx.scene.fog instanceof THREE.FogExp2) {
      ctx.scene.fog.color.setHex(theme.three.fogHex);
      ctx.scene.fog.density = theme.three.fogDensity;
    }
    ctx.keyLight.color.setHex(theme.three.keyHex);
    ctx.keyLight.intensity = theme.three.keyIntensity;
    ctx.hemiLight.color.setHex(theme.three.hemiSkyHex);
    ctx.hemiLight.groundColor.setHex(theme.three.hemiGroundHex);
    ctx.hemiLight.intensity = theme.three.hemiIntensity;
    ctx.rimLight.color.setHex(theme.three.rimHex);
    ctx.rimLight.intensity = theme.three.rimIntensity;
    if (ctx.built) {
      applyThemeToMaterials(ctx.built.materials, theme);
    }
  }, [themeId]);

  // Smoothly frame an isolated floor when floorFilter changes
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    if (floorFilter === 'all') {
      ctx.camTransition.pos.set(
        facility.cameraDefault.position.x,
        facility.cameraDefault.position.y,
        facility.cameraDefault.position.z,
      );
      ctx.camTransition.target.set(
        facility.cameraDefault.target.x,
        facility.cameraDefault.target.y,
        facility.cameraDefault.target.z,
      );
      ctx.camTransition.active = true;
    } else {
      const targetY = (floorFilter - 1) * 3.0 + 1.5;
      const dist = Math.max(10.5, facility.dimensions.x * 0.95);
      ctx.camTransition.target.set(0, targetY, 0);
      ctx.camTransition.pos.set(dist * 0.85, targetY + 6.2, dist * 0.92);
      ctx.camTransition.active = true;
    }
  }, [floorFilter, facility]);

  // Camera focus presets (Iso, Strip close-up, ESP32 node, Pump, Tank, Top)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || cameraTriggerId === 0) return;
    const def = facility.cameraDefault;
    const cx = def.target.x;
    const cy =
      floorFilter === 'all' ? def.target.y : (floorFilter - 1) * 3.0 + 1.5;
    const cz = def.target.z;

    if (cameraPreset === 'isometric' || cameraPreset === 'reset') {
      ctx.camTransition.pos.set(def.position.x, def.position.y, def.position.z);
      ctx.camTransition.target.set(def.target.x, def.target.y, def.target.z);
    } else if (cameraPreset === 'strip') {
      const s =
        facility.sensors.find((sn) => sn.zoneId === state.activeZoneId) ??
        facility.sensors[0];
      ctx.camTransition.target.set(s.position.x, s.position.y, s.position.z);
      ctx.camTransition.pos.set(
        s.position.x + 2.4,
        s.position.y + 1.8,
        s.position.z + 2.6,
      );
    } else if (cameraPreset === 'esp32') {
      const e = facility.esp32Position;
      ctx.camTransition.target.set(e.x, e.y + 0.15, e.z);
      ctx.camTransition.pos.set(e.x + 1.8, e.y + 1.1, e.z + 3.2);
    } else if (cameraPreset === 'pump') {
      const p = facility.pumpPosition;
      ctx.camTransition.target.set(p.x, p.y + 0.2, p.z);
      ctx.camTransition.pos.set(p.x + 2.8, p.y + 2.1, p.z + 3.1);
    } else if (cameraPreset === 'tank') {
      const t = facility.tankPosition;
      ctx.camTransition.target.set(t.x, t.y + 0.7, t.z);
      ctx.camTransition.pos.set(t.x + 3.8, t.y + 2.4, t.z + 4.2);
    } else if (cameraPreset === 'top') {
      ctx.camTransition.pos.set(cx, cy + 19, cz + 0.5);
      ctx.camTransition.target.set(cx, cy, cz);
    }
    ctx.camTransition.active = true;
  }, [cameraPreset, cameraTriggerId, facility, floorFilter, state.activeZoneId]);

  // Focus on selected object
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !selectedObject || focusTriggerId === 0) return;
    const fp = selectedObject.focusPoint;
    const dist =
      selectedObject.kind === 'esp32' ||
      selectedObject.kind === 'strip' ||
      selectedObject.kind === 'pressure_sensor' ||
      selectedObject.kind === 'flow_sensor'
        ? 2.8
        : 5.8;
    ctx.camTransition.target.set(fp.x, fp.y, fp.z);
    ctx.camTransition.pos.set(fp.x + dist * 0.85, fp.y + dist * 0.65, fp.z + dist);
    ctx.camTransition.active = true;
  }, [focusTriggerId, selectedObject]);

  if (webglError) {
    return (
      <div
        data-testid="digital-twin-fallback"
        className="w-full h-full flex flex-col items-center justify-center bg-[#07111F] p-6 text-center"
      >
        <p className="text-sm font-semibold text-[#EDF7FF]">
          3D Viewport Fallback — {facility.name}
        </p>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 w-full max-w-lg">
          {facility.sensors.map((s) => {
            const st = state.sensors[s.id];
            return (
              <button
                key={s.id}
                onClick={() =>
                  selectTwinObject({
                    kind: 'sensor',
                    id: s.id,
                    title: s.name,
                    zoneId: s.zoneId,
                    floor: s.floor,
                    focusPoint: s.position,
                  })
                }
                className="p-3 rounded-lg bg-[#10243A] border border-[#203A54] text-left"
              >
                <div className="text-xs font-mono font-semibold text-[#43D9EE]">
                  {s.id}
                </div>
                <div className="text-xs text-[#EDF7FF] mt-0.5 truncate">
                  {s.zoneId}
                </div>
                <div className="text-[11px] font-mono text-[#91A8BF] mt-1">
                  {st?.status ?? 'NORMAL'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="digital-twin-canvas"
      data-facility={facility.id}
      data-scenario={state.scenario}
      data-mode={visualMode}
      data-wall-mode={wallMode}
      data-floor={String(floorFilter)}
      data-esp32={state.esp32.connectivity}
      className="relative w-full h-full overflow-hidden bg-[#07111F]"
    >
      <div
        ref={mountRef}
        className="w-full h-full touch-none"
        aria-label={`Interactive 3D Digital Twin of ${facility.name}`}
      />
    </div>
  );
}
