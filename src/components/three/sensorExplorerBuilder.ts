import * as THREE from 'three';
import { ThemeDefinition, THEMES } from '../themes/themes';

export type ExplorerLayerId =
  | 'pipe'
  | 'adhesive'
  | 'substrate'
  | 'water_path'
  | 'health_path'
  | 'protective'
  | 'terminals';

export type ExplorerZoneId = 'Z1' | 'Z2' | 'Z3';

export interface ExplorerLayerSpec {
  id: ExplorerLayerId;
  name: string;
  shortName: string;
  purpose: string;
  explanation: string;
  accentHex: string;
  explodeOffset: number;
}

export const EXPLORER_LAYER_SPECS: Record<ExplorerLayerId, ExplorerLayerSpec> = {
  pipe: {
    id: 'pipe',
    name: 'Host Water Pipe (External Mounting Only)',
    shortName: 'Water Pipe',
    purpose: 'Carries pressurized facility water while keeping sensors strictly external.',
    explanation:
      'The AQUASENSE strip is installed along the outer pipe wall rather than inside the water stream. Water remains contained inside the pipe until a leak or joint weep escapes outward onto the sensing surface.',
    accentHex: '#60A5FA',
    explodeOffset: -0.24,
  },
  adhesive: {
    id: 'adhesive',
    name: 'Pipe-Mounting Adhesive Layer',
    shortName: 'Adhesive Backing',
    purpose: 'Bonds the flexible strip flush against curved metal or polymer pipe exteriors.',
    explanation:
      'Provides continuous mechanical seating along straight pipe runs and bends so escaped moisture cannot bypass beneath an air gap before reaching the sensing electrodes.',
    accentHex: '#CBD5E1',
    explodeOffset: 0.22,
  },
  substrate: {
    id: 'substrate',
    name: 'Flexible Polymer Substrate',
    shortName: 'Flexible Substrate',
    purpose: 'Electrically insulates and supports both independent sensing tracks.',
    explanation:
      'A bendable carrier sheet designed to conform around circular pipe crowns and risers while isolating the conductive traces from metallic pipe walls.',
    accentHex: '#94A3B8',
    explodeOffset: 0.50,
  },
  water_path: {
    id: 'water_path',
    name: 'Water-Sensing Path (Cyan / Electric Blue)',
    shortName: 'Water Path',
    purpose: 'Detects water escaping a pipe and identifies the affected monitoring zone.',
    explanation:
      'An exposed-electrode sensing circuit arranged across zoned segments (Z1–Z3). When leaked water bridges the sensing gap, the controller registers a wet condition and maps it to the active zone.',
    accentHex: '#00D8FF',
    explodeOffset: 0.80,
  },
  health_path: {
    id: 'health_path',
    name: 'Sensor Health Monitoring Path (Amber / Orange)',
    shortName: 'Health Path',
    purpose: 'Independently checks electrical continuity and reference test behavior.',
    explanation:
      'A separate diagnostic trace routed alongside the water-sensing electrodes to help distinguish open-circuit disconnection or connector faults from normal dry standby. Limitation: electrical continuity alone does not guarantee that every section of the strip remains water-sensitive.',
    accentHex: '#F59E0B',
    explodeOffset: 1.08,
  },
  protective: {
    id: 'protective',
    name: 'Protective Outer Layer',
    shortName: 'Protective Layer',
    purpose: 'Shields internal traces from dust and abrasion while permitting leak contact.',
    explanation:
      'Outer protective overcoat segmented by zone collars so routine ambient dust or handling does not abrade the tracks while leaked water from the pipe still reaches the sensing path.',
    accentHex: '#38BDF8',
    explodeOffset: 1.38,
  },
  terminals: {
    id: 'terminals',
    name: 'Electrical Terminals, Saddle Clamps & Zone Collars',
    shortName: 'Terminals & Clamps',
    purpose: 'Secures the strip onto the pipe exterior and routes dual-path signals to ESP32.',
    explanation:
      'Mechanical saddle straps lock the strip against thermal movement, while multi-pin terminal blocks separate the Water-Sensing and Health-Monitoring conductors cleanly into the controller harness.',
    accentHex: '#FBBF24',
    explodeOffset: 1.66,
  },
};

export interface ExplorerZoneSpec {
  id: ExplorerZoneId;
  label: string;
  xCenter: number;
  description: string;
}

export const EXPLORER_ZONES: ExplorerZoneSpec[] = [
  {
    id: 'Z1',
    label: 'Zone Z1 — Upstream Joint',
    xCenter: -1.65,
    description: 'Covers upstream flange transition and initial pipe run.',
  },
  {
    id: 'Z2',
    label: 'Zone Z2 — Mid-Span Valve / Seam',
    xCenter: 0,
    description: 'Primary mid-span inspection zone where simulated leak contact occurs.',
  },
  {
    id: 'Z3',
    label: 'Zone Z3 — Downstream Terminal Run',
    xCenter: 1.65,
    description: 'Leads directly into the multi-pin electrical terminal header and ESP32 harness.',
  },
];

function createConformalArcRibbon(
  lengthX: number,
  radius: number,
  thickness: number,
  arcSpanRad: number,
  centerAngleOffset = 0,
): THREE.BufferGeometry {
  // Creates a smooth curved arc slab aligned along the X axis at pipe top (+Y crown = angle 0)
  const segX = 28;
  const segA = 10;
  const rInner = radius;
  const rOuter = radius + thickness;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Build outer + inner shell grid
  const cols = segX + 1;
  const rows = segA + 1;

  for (let layer = 0; layer < 2; layer++) {
    const r = layer === 0 ? rOuter : rInner;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * lengthX;
      for (let ia = 0; ia <= segA; ia++) {
        const v = ia / segA;
        const theta = centerAngleOffset + (v - 0.5) * arcSpanRad;
        const y = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
  }

  const innerBase = cols * rows;

  // Outer surface (+normal)
  for (let ix = 0; ix < segX; ix++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = ix * rows + ia;
      const b = (ix + 1) * rows + ia;
      const c = (ix + 1) * rows + (ia + 1);
      const d = ix * rows + (ia + 1);
      indices.push(a, d, c, a, c, b);
    }
  }

  // Inner surface (-normal)
  for (let ix = 0; ix < segX; ix++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = innerBase + ix * rows + ia;
      const b = innerBase + (ix + 1) * rows + ia;
      const c = innerBase + (ix + 1) * rows + (ia + 1);
      const d = innerBase + ix * rows + (ia + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  // Side borders along X edges (ia = 0 and ia = segA)
  for (let ix = 0; ix < segX; ix++) {
    const o0 = ix * rows;
    const o1 = (ix + 1) * rows;
    const i0 = innerBase + ix * rows;
    const i1 = innerBase + (ix + 1) * rows;
    indices.push(o0, o1, i1, o0, i1, i0);

    const oe0 = ix * rows + segA;
    const oe1 = (ix + 1) * rows + segA;
    const ie0 = innerBase + ix * rows + segA;
    const ie1 = innerBase + (ix + 1) * rows + segA;
    indices.push(oe0, ie0, ie1, oe0, ie1, oe1);
  }

  // End caps along X = -L/2 and +L/2
  for (let ia = 0; ia < segA; ia++) {
    const o0 = ia;
    const o1 = ia + 1;
    const i0 = innerBase + ia;
    const i1 = innerBase + ia + 1;
    indices.push(o0, i0, i1, o0, i1, o1);

    const lastCol = segX * rows;
    const oe0 = lastCol + ia;
    const oe1 = lastCol + ia + 1;
    const ie0 = innerBase + lastCol + ia;
    const ie1 = innerBase + lastCol + ia + 1;
    indices.push(oe0, oe1, ie1, oe0, ie1, ie0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWaterTrackTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#06263d';
    ctx.fillRect(0, 0, 512, 128);
    // Twin cyan sensing buses + interdigitated fingers per zone
    ctx.fillStyle = '#00d8ff';
    ctx.fillRect(10, 20, 492, 14);
    ctx.fillRect(10, 94, 492, 14);

    for (let x = 24; x < 488; x += 22) {
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(x, 34, 8, 44);
      if (x + 11 < 488) {
        ctx.fillRect(x + 11, 50, 8, 44);
      }
    }

    // Zone markers Z1, Z2, Z3
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('Z1', 76, 68);
    ctx.fillText('Z2', 246, 68);
    ctx.fillText('Z3', 416, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createHealthTrackTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2b1b06';
    ctx.fillRect(0, 0, 512, 128);
    // Independent amber return loop + reference check pads
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 12;
    ctx.strokeRect(18, 22, 476, 84);

    ctx.fillStyle = '#fbbf24';
    for (const x of [90, 256, 422]) {
      ctx.beginPath();
      ctx.arc(x, 22, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, 106, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HEALTH CONTINUITY & REF LOOP', 256, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface BuiltSensorExplorerScene {
  root: THREE.Group;
  layerGroups: Record<ExplorerLayerId, THREE.Group>;
  guideGroup: THREE.Group;
  waterTrackMat: THREE.MeshStandardMaterial;
  healthTrackMat: THREE.MeshStandardMaterial;
  protectiveMat: THREE.MeshPhysicalMaterial;
  substrateMat: THREE.MeshStandardMaterial;
  adhesiveMat: THREE.MeshStandardMaterial;
  zoneRingMats: Record<ExplorerZoneId, THREE.MeshStandardMaterial>;
  faultMarker: THREE.Mesh;
  leakDropMesh: THREE.InstancedMesh;
  flowStreamMesh: THREE.InstancedMesh;
  wetPatchMat: THREE.MeshStandardMaterial;
  wetPatchMesh: THREE.Mesh;
  gridMat: THREE.MeshStandardMaterial;
  interactables: THREE.Object3D[];
  dispose: () => void;
}

export function buildSensorExplorer3D(
  maxAnisotropy: number,
  theme: ThemeDefinition = THEMES.arctic,
): BuiltSensorExplorerScene {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const interactables: THREE.Object3D[] = [];
  const tagLayer = (obj: THREE.Object3D, layerId: ExplorerLayerId, zoneId?: ExplorerZoneId) => {
    obj.userData = { explorerLayerId: layerId, explorerZoneId: zoneId };
    interactables.push(obj);
  };

  // Technical floor grid beneath specimen
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 256;
  gridCanvas.height = 256;
  const gctx = gridCanvas.getContext('2d');
  if (gctx) {
    gctx.fillStyle = theme.three.gridBg;
    gctx.fillRect(0, 0, 256, 256);
    gctx.strokeStyle = theme.three.gridMinor;
    gctx.lineWidth = 1;
    for (let i = 0; i <= 256; i += 32) {
      gctx.beginPath();
      gctx.moveTo(i, 0);
      gctx.lineTo(i, 256);
      gctx.stroke();
      gctx.beginPath();
      gctx.moveTo(0, i);
      gctx.lineTo(256, i);
      gctx.stroke();
    }
    gctx.strokeStyle = theme.three.gridMajor;
    gctx.lineWidth = 2;
    gctx.strokeRect(0, 0, 256, 256);
  }
  const gridTex = track(new THREE.CanvasTexture(gridCanvas));
  gridTex.colorSpace = THREE.SRGBColorSpace;
  gridTex.wrapS = THREE.RepeatWrapping;
  gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.repeat.set(10, 10);
  gridTex.anisotropy = maxAnisotropy;

  const gridMat = track(
    new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.9,
      metalness: 0.08,
    }),
  );
  const gridFloor = new THREE.Mesh(track(new THREE.PlaneGeometry(22, 22)), gridMat);
  gridFloor.rotation.x = -Math.PI / 2;
  gridFloor.position.y = -1.65;
  gridFloor.receiveShadow = true;
  root.add(gridFloor);

  // Layer root groups
  const layerGroups: Record<ExplorerLayerId, THREE.Group> = {
    pipe: new THREE.Group(),
    adhesive: new THREE.Group(),
    substrate: new THREE.Group(),
    water_path: new THREE.Group(),
    health_path: new THREE.Group(),
    protective: new THREE.Group(),
    terminals: new THREE.Group(),
  };
  Object.values(layerGroups).forEach((g) => root.add(g));

  // Exploded alignment guide rods
  const guideGroup = new THREE.Group();
  const guideMat = track(
    new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
    }),
  );
  for (const gx of [-2.1, 0, 2.1]) {
    const pts = [new THREE.Vector3(gx, 0.72, 0), new THREE.Vector3(gx, 3.05, 0)];
    const lineGeo = track(new THREE.BufferGeometry().setFromPoints(pts));
    guideGroup.add(new THREE.Line(lineGeo, guideMat));
  }
  root.add(guideGroup);

  const PIPE_LEN = 5.4;
  const PIPE_RAD = 0.72;
  const STRIP_LEN = 4.65;

  // 1. Realistic Cutaway Water Pipe (External surface holds the strip; internal water flows inside)
  const pipeOuterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x365578,
      roughness: 0.28,
      metalness: 0.82,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
    }),
  );
  // Open-ended hollow pipe outer + inner wall (cutaway front window or open bore ends)
  const pipeOuterShell = new THREE.Mesh(
    track(
      new THREE.CylinderGeometry(
        PIPE_RAD,
        PIPE_RAD,
        PIPE_LEN,
        36,
        1,
        true,
        -Math.PI * 0.82,
        Math.PI * 1.64,
      ),
    ),
    pipeOuterMat,
  );
  pipeOuterShell.rotation.z = Math.PI / 2;
  pipeOuterShell.castShadow = true;
  pipeOuterShell.receiveShadow = true;
  tagLayer(pipeOuterShell, 'pipe');

  const pipeInnerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x162b40,
      roughness: 0.55,
      metalness: 0.6,
      side: THREE.BackSide,
    }),
  );
  const pipeInnerShell = new THREE.Mesh(
    track(
      new THREE.CylinderGeometry(
        PIPE_RAD - 0.055,
        PIPE_RAD - 0.055,
        PIPE_LEN,
        32,
        1,
        true,
        -Math.PI * 0.82,
        Math.PI * 1.64,
      ),
    ),
    pipeInnerMat,
  );
  pipeInnerShell.rotation.z = Math.PI / 2;
  tagLayer(pipeInnerShell, 'pipe');

  // Pipe mounting flanges & cradles
  const flangeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8fb0d1,
      roughness: 0.22,
      metalness: 0.88,
    }),
  );
  const flangeGeo = track(new THREE.TorusGeometry(PIPE_RAD + 0.06, 0.075, 12, 32));
  for (const fx of [-PIPE_LEN / 2, PIPE_LEN / 2]) {
    const fl = new THREE.Mesh(flangeGeo, flangeMat);
    fl.rotation.y = Math.PI / 2;
    fl.position.x = fx;
    tagLayer(fl, 'pipe');
    layerGroups.pipe.add(fl);
  }

  // Internal water core (shows water remains inside the pipe!)
  const internalWaterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.56,
    }),
  );
  const internalWaterMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(PIPE_RAD - 0.14, PIPE_RAD - 0.14, PIPE_LEN - 0.06, 24)),
    internalWaterMat,
  );
  internalWaterMesh.rotation.z = Math.PI / 2;

  // Instanced internal water flow droplets inside pipe bore
  const flowStreamMesh = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.055, 10, 10)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.0,
      }),
    ),
    24,
  );
  flowStreamMesh.frustumCulled = false;

  // Leak pinhole orifice on pipe crown at Z2 (x = 0, y = PIPE_RAD)
  const pinholeMesh = new THREE.Mesh(
    track(new THREE.RingGeometry(0.03, 0.085, 16)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        side: THREE.DoubleSide,
      }),
    ),
  );
  pinholeMesh.position.set(0, PIPE_RAD + 0.002, -0.24);
  pinholeMesh.rotation.x = -Math.PI / 2;

  layerGroups.pipe.add(pipeOuterShell, pipeInnerShell, internalWaterMesh, flowStreamMesh, pinholeMesh);

  // 2. Adhesive Backing Layer
  const adhesiveMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.65,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const adhesiveMesh = new THREE.Mesh(
    track(createConformalArcRibbon(STRIP_LEN, PIPE_RAD + 0.006, 0.014, 0.68)),
    adhesiveMat,
  );
  tagLayer(adhesiveMesh, 'adhesive');
  layerGroups.adhesive.add(adhesiveMesh);

  // 3. Flexible Polymer Substrate
  const substrateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.25,
      transparent: true,
      opacity: 0.96,
    }),
  );
  const substrateMesh = new THREE.Mesh(
    track(createConformalArcRibbon(STRIP_LEN, PIPE_RAD + 0.024, 0.022, 0.66)),
    substrateMat,
  );
  tagLayer(substrateMesh, 'substrate');
  layerGroups.substrate.add(substrateMesh);

  // 4. Water-Sensing Path (Cyan / Electric Blue, left crown track)
  const waterTrackTex = track(createWaterTrackTexture(maxAnisotropy));
  const waterTrackMat = track(
    new THREE.MeshStandardMaterial({
      map: waterTrackTex,
      color: 0x00d8ff,
      emissive: 0x00b8e6,
      emissiveIntensity: 0.72,
      roughness: 0.22,
      metalness: 0.4,
      transparent: true,
      opacity: 1,
    }),
  );
  const waterTrackMesh = new THREE.Mesh(
    track(createConformalArcRibbon(STRIP_LEN - 0.14, PIPE_RAD + 0.05, 0.016, 0.24, -0.17)),
    waterTrackMat,
  );
  tagLayer(waterTrackMesh, 'water_path');

  // Wet contact patch on Zone Z2 of the water-sensing track (visible when leak hits strip)
  const wetPatchMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff4757,
      emissive: 0xff3b56,
      emissiveIntensity: 1.25,
      transparent: true,
      opacity: 0.95,
    }),
  );
  const wetPatchMesh = new THREE.Mesh(
    track(createConformalArcRibbon(1.25, PIPE_RAD + 0.068, 0.008, 0.27, -0.17)),
    wetPatchMat,
  );
  wetPatchMesh.visible = false;
  tagLayer(wetPatchMesh, 'water_path', 'Z2');
  layerGroups.water_path.add(waterTrackMesh, wetPatchMesh);

  // 5. Independent Sensor Health Monitoring Path (Amber / Orange, right crown track)
  const healthTrackTex = track(createHealthTrackTexture(maxAnisotropy));
  const healthTrackMat = track(
    new THREE.MeshStandardMaterial({
      map: healthTrackTex,
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.68,
      roughness: 0.24,
      metalness: 0.42,
      transparent: true,
      opacity: 1,
    }),
  );
  const healthTrackMesh = new THREE.Mesh(
    track(createConformalArcRibbon(STRIP_LEN - 0.14, PIPE_RAD + 0.05, 0.016, 0.24, 0.17)),
    healthTrackMat,
  );
  tagLayer(healthTrackMesh, 'health_path');

  // Open-circuit damage fault indicator on the health path
  const faultMarker = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.14, 0)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xff5722,
        emissive: 0xff5722,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      }),
    ),
  );
  faultMarker.position.set(0.0, PIPE_RAD + 0.09, 0.13);
  faultMarker.visible = false;
  tagLayer(faultMarker, 'health_path', 'Z2');
  layerGroups.health_path.add(healthTrackMesh, faultMarker);

  // 6. Protective Outer Layer (Translucent clearcoat sheath)
  const protectiveMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.15,
      metalness: 0.08,
      clearcoat: 0.7,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const protectiveMesh = new THREE.Mesh(
    track(createConformalArcRibbon(STRIP_LEN - 0.04, PIPE_RAD + 0.072, 0.015, 0.68)),
    protectiveMat,
  );
  tagLayer(protectiveMesh, 'protective');
  layerGroups.protective.add(protectiveMesh);

  // 7. Terminals, Mechanical Saddle Clamps, Cable Pigtails & Clickable Zone Collars
  const clampMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );
  const clampRingGeo = track(new THREE.TorusGeometry(PIPE_RAD + 0.048, 0.026, 10, 32));
  for (const cx of [-2.22, -0.82, 0.82, 2.22]) {
    const clamp = new THREE.Mesh(clampRingGeo, clampMat);
    clamp.rotation.y = Math.PI / 2;
    clamp.position.x = cx;
    tagLayer(clamp, 'terminals');
    layerGroups.terminals.add(clamp);
  }

  // Clickable Monitoring Zone Side Rails (Z1, Z2, Z3) — positioned on flanking strip edges so top tracks stay unobstructed
  const zoneRingMats = {} as Record<ExplorerZoneId, THREE.MeshStandardMaterial>;
  for (const z of EXPLORER_ZONES) {
    const zMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.28,
        metalness: 0.55,
      }),
    );
    zoneRingMats[z.id] = zMat;
    const zRailLeft = new THREE.Mesh(
      track(createConformalArcRibbon(1.22, PIPE_RAD + 0.056, 0.016, 0.08, -0.37)),
      zMat,
    );
    const zRailRight = new THREE.Mesh(
      track(createConformalArcRibbon(1.22, PIPE_RAD + 0.056, 0.016, 0.08, 0.37)),
      zMat,
    );
    zRailLeft.position.x = z.xCenter;
    zRailRight.position.x = z.xCenter;
    tagLayer(zRailLeft, 'terminals', z.id);
    tagLayer(zRailRight, 'terminals', z.id);
    layerGroups.terminals.add(zRailLeft, zRailRight);
  }

  // PCB Electrical Terminal Header Box at downstream end (+X = +2.38)
  const termBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.46, 0.18, 0.52)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.4,
        metalness: 0.45,
      }),
    ),
  );
  termBase.position.set(2.38, PIPE_RAD + 0.1, 0);
  tagLayer(termBase, 'terminals', 'Z3');

  const goldPinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.9,
    }),
  );
  for (const pz of [-0.14, -0.05, 0.05, 0.14]) {
    const pin = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.06, 0.045)), goldPinMat);
    pin.position.set(2.58, PIPE_RAD + 0.1, pz);
    tagLayer(pin, 'terminals', 'Z3');
    layerGroups.terminals.add(pin);
  }

  // Dual pigtail wires exiting terminal header toward ESP32 controller
  const waterLeadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.65, PIPE_RAD + 0.1, -0.1),
    new THREE.Vector3(3.15, PIPE_RAD + 0.05, -0.16),
    new THREE.Vector3(3.5, PIPE_RAD - 0.2, -0.25),
  ]);
  const healthLeadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.65, PIPE_RAD + 0.1, 0.1),
    new THREE.Vector3(3.15, PIPE_RAD + 0.05, 0.16),
    new THREE.Vector3(3.5, PIPE_RAD - 0.2, 0.25),
  ]);
  const waterLead = new THREE.Mesh(
    track(new THREE.TubeGeometry(waterLeadCurve, 16, 0.025, 8, false)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x00d8ff,
        emissive: 0x00d8ff,
        emissiveIntensity: 0.5,
      }),
    ),
  );
  const healthLead = new THREE.Mesh(
    track(new THREE.TubeGeometry(healthLeadCurve, 16, 0.025, 8, false)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.5,
      }),
    ),
  );
  tagLayer(waterLead, 'terminals', 'Z3');
  tagLayer(healthLead, 'terminals', 'Z3');
  layerGroups.terminals.add(termBase, waterLead, healthLead);

  // Leak spray droplets escaping pipe pinhole onto external sensing strip
  const leakDropMesh = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.056, 8, 8)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xff4757,
        emissive: 0xff3b56,
        emissiveIntensity: 1.25,
      }),
    ),
    20,
  );
  leakDropMesh.frustumCulled = false;
  root.add(leakDropMesh);

  return {
    root,
    layerGroups,
    guideGroup,
    waterTrackMat,
    healthTrackMat,
    protectiveMat,
    substrateMat,
    adhesiveMat,
    zoneRingMats,
    faultMarker,
    leakDropMesh,
    flowStreamMesh,
    wetPatchMat,
    wetPatchMesh,
    gridMat,
    interactables,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
