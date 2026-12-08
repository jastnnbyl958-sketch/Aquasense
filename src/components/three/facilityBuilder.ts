import * as THREE from 'three';
import {
  FacilityDefinition,
  SensorStatus,
  Vec3,
  VisualMode,
  WallMode,
} from '../../simulation/types';
import {
  buildFacilityArchitecture,
  computePipePenetrations,
  GeometryCollector,
} from './architecturalParts';
import {
  ArchitecturalMaterialLib,
  createArchitecturalMaterials,
} from './materials';

export interface BuiltPipeRuntime {
  id: string;
  zoneId: string;
  floor: number;
  type: string;
  hasSensingStrip: boolean;
  isVerticalTrunk: boolean;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  curve: THREE.CatmullRomCurve3;
  carrierMesh?: THREE.Mesh;
  carrierMat?: THREE.MeshStandardMaterial;
  waterStripMesh?: THREE.Mesh;
  waterStripMat?: THREE.MeshStandardMaterial;
  healthStripMesh?: THREE.Mesh;
  healthStripMat?: THREE.MeshStandardMaterial;
  breakMarkerMesh?: THREE.Mesh;
  leakAnchor: THREE.Vector3;
  leakNormal: THREE.Vector3;
}

export interface BuiltSensorRuntime {
  id: string;
  zoneId: string;
  floor: number;
  group: THREE.Group;
  capMat: THREE.MeshStandardMaterial;
  badgeSprite?: THREE.Sprite;
  badgeMat?: THREE.SpriteMaterial;
}

export interface BuiltValveRuntime {
  id: string;
  pipeId: string;
  zoneId: string;
  floor: number;
  group: THREE.Group;
  wheelMat: THREE.MeshStandardMaterial;
}

export interface BuiltWireRuntime {
  id: string;
  channel: string;
  sensorId?: string;
  floor: number;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  curve: THREE.CatmullRomCurve3;
  baseHex: number;
}

export interface BuiltFacilityScene {
  root: THREE.Group;
  materials: ArchitecturalMaterialLib;
  roofGroup: THREE.Group;
  tankGroup: THREE.Group;
  pumpGroup: THREE.Group;
  esp32Group: THREE.Group;
  esp32LedMat: THREE.MeshStandardMaterial;
  esp32SignalRings: THREE.Mesh[];
  esp32SignalMat: THREE.MeshBasicMaterial;
  pressureNeedlePivot: THREE.Group;
  flowTurbineGroup: THREE.Group;
  tankSensorBeam: THREE.Mesh;
  floorGroups: Map<number, THREE.Group>;
  floorWallGroups: Map<number, THREE.Group>;
  roomMeshes: Map<
    string,
    { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; floor: number }
  >;
  pipes: BuiltPipeRuntime[];
  sensors: BuiltSensorRuntime[];
  valves: BuiltValveRuntime[];
  wires: BuiltWireRuntime[];
  tankWaterMesh: THREE.Mesh;
  tankWaterSurface: THREE.Mesh;
  tankHeight: number;
  pumpCollarMat: THREE.MeshStandardMaterial;
  pumpRotorGroup: THREE.Group;
  interactables: THREE.Object3D[];
  dispose: () => void;
}

function toVec3(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v.x, v.y, v.z);
}

function buildCurveFromPoints(points: Vec3[]): THREE.CatmullRomCurve3 {
  const vecs = points.map(toVec3);
  if (vecs.length === 2) {
    const mid = vecs[0].clone().lerp(vecs[1], 0.5);
    return new THREE.CatmullRomCurve3(
      [vecs[0], mid, vecs[1]],
      false,
      'catmullrom',
      0.05,
    );
  }
  return new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.08);
}

interface CurveFrame {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  binormal: THREE.Vector3;
}

function sampleCurveFrames(
  curve: THREE.CatmullRomCurve3,
  segments: number,
): CurveFrame[] {
  const frames: CurveFrame[] = [];
  const yAxis = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const rotQ = new THREE.Quaternion();

  let prevTangent = curve.getTangentAt(0).normalize();
  const ref = Math.abs(prevTangent.y) > 0.85 ? zAxis : yAxis;
  let prevBinormal = new THREE.Vector3().crossVectors(prevTangent, ref).normalize();
  let prevNormal = new THREE.Vector3()
    .crossVectors(prevBinormal, prevTangent)
    .normalize();

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const point = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    if (i > 0) {
      rotQ.setFromUnitVectors(prevTangent, tangent);
      prevNormal = prevNormal.clone().applyQuaternion(rotQ).normalize();
      prevBinormal = new THREE.Vector3()
        .crossVectors(tangent, prevNormal)
        .normalize();
      prevTangent = tangent;
    }
    frames.push({
      point,
      tangent,
      normal: prevNormal,
      binormal: prevBinormal,
    });
  }
  return frames;
}

function createPipeExternalRibbonGeometry(
  frames: CurveFrame[],
  pipeRadius: number,
  radialOffset: number,
  lateralOffset: number,
  width: number,
  thickness: number,
): THREE.BufferGeometry {
  const halfW = width / 2;
  const halfT = thickness / 2;
  const ringCount = frames.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const { point, normal, binormal } = frames[i];
    const center = point
      .clone()
      .addScaledVector(normal, pipeRadius + radialOffset)
      .addScaledVector(binormal, lateralOffset);

    const c0 = center.clone().addScaledVector(binormal, -halfW).addScaledVector(normal, halfT);
    const c1 = center.clone().addScaledVector(binormal, halfW).addScaledVector(normal, halfT);
    const c2 = center.clone().addScaledVector(binormal, halfW).addScaledVector(normal, -halfT);
    const c3 = center.clone().addScaledVector(binormal, -halfW).addScaledVector(normal, -halfT);

    positions.push(
      c0.x, c0.y, c0.z,
      c1.x, c1.y, c1.z,
      c2.x, c2.y, c2.z,
      c3.x, c3.y, c3.z,
    );
    const vCoord = i / Math.max(1, ringCount - 1);
    uvs.push(0, vCoord, 1, vCoord, 1, vCoord, 0, vCoord);
  }

  for (let i = 0; i < ringCount - 1; i++) {
    const r0 = i * 4;
    const r1 = (i + 1) * 4;
    // Top face (+normal)
    indices.push(r0 + 0, r0 + 1, r1 + 1, r0 + 0, r1 + 1, r1 + 0);
    // Bottom face (-normal)
    indices.push(r0 + 3, r1 + 3, r1 + 2, r0 + 3, r1 + 2, r0 + 2);
    // Right face (+binormal)
    indices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
    // Left face (-binormal)
    indices.push(r0 + 3, r0 + 0, r1 + 0, r0 + 3, r1 + 0, r1 + 3);
  }
  // End caps
  indices.push(0, 3, 2, 0, 2, 1);
  const last = (ringCount - 1) * 4;
  indices.push(last + 0, last + 1, last + 2, last + 0, last + 2, last + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createZoneBadgeTexture(zoneId: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(7, 17, 31, 0.92)';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 4, 152, 56, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(zoneId, 80, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWireRoute(
  from: Vec3,
  esp32Pos: Vec3,
  offsetIndex: number,
): THREE.CatmullRomCurve3 {
  const glandX = esp32Pos.x - 0.14 + (offsetIndex % 6) * 0.055;
  const trayY = Math.max(from.y + 0.18, esp32Pos.y - 0.35);
  const zLane = esp32Pos.z + 0.12 + (offsetIndex % 3) * 0.035;

  const pts = [
    new THREE.Vector3(from.x, from.y + 0.06, from.z),
    new THREE.Vector3(from.x, trayY, from.z),
    new THREE.Vector3(glandX, trayY, zLane),
    new THREE.Vector3(glandX, esp32Pos.y - 0.2, esp32Pos.z + 0.08),
  ];
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.08);
}

export function buildFacility3D(
  facility: FacilityDefinition,
  simplified: boolean,
  maxAnisotropy: number,
): BuiltFacilityScene {
  const root = new THREE.Group();
  const mats = createArchitecturalMaterials(maxAnisotropy);
  const roofGroup = new THREE.Group();
  const floorGroups = new Map<number, THREE.Group>();
  const floorWallGroups = new Map<number, THREE.Group>();
  const roomMeshes = new Map<
    string,
    { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; floor: number }
  >();
  const pipes: BuiltPipeRuntime[] = [];
  const sensors: BuiltSensorRuntime[] = [];
  const valves: BuiltValveRuntime[] = [];
  const wires: BuiltWireRuntime[] = [];
  const interactables: THREE.Object3D[] = [];
  const disposables: { dispose: () => void }[] = [mats];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Ground grid + contact shadow
  const groundGeo = track(new THREE.PlaneGeometry(48, 48));
  const ground = new THREE.Mesh(groundGeo, mats.groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);

  const shadowGeo = track(
    new THREE.PlaneGeometry(
      facility.dimensions.x * 1.42,
      facility.dimensions.z * 1.42,
    ),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, mats.shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.004;
  root.add(contactShadow);

  const plinthGeo = track(
    new THREE.BoxGeometry(
      facility.dimensions.x + 1.4,
      0.16,
      facility.dimensions.z + 1.4,
    ),
  );
  const plinth = new THREE.Mesh(plinthGeo, mats.plinthMat);
  plinth.position.y = 0.08;
  plinth.receiveShadow = true;
  root.add(plinth);

  const floorCollectors = new Map<number, GeometryCollector>();
  for (let f = 1; f <= facility.floors; f++) {
    const fg = new THREE.Group();
    const fwg = new THREE.Group();
    fg.add(fwg);
    floorGroups.set(f, fg);
    floorWallGroups.set(f, fwg);
    floorCollectors.set(f, new GeometryCollector());
    root.add(fg);
  }
  const roofCollector = new GeometryCollector();

  buildFacilityArchitecture(facility, floorCollectors, roofCollector, simplified);

  for (let f = 1; f <= facility.floors; f++) {
    const col = floorCollectors.get(f)!;
    const fg = floorGroups.get(f)!;
    const fwg = floorWallGroups.get(f)!;
    const built = col.buildMeshes(mats, simplified);
    built.disposables.forEach((d) => disposables.push(d));
    built.structuralMeshes.forEach((m) => fg.add(m));
    built.wallMeshes.forEach((m) => fwg.add(m));
  }

  const builtRoof = roofCollector.buildMeshes(mats, simplified);
  builtRoof.disposables.forEach((d) => disposables.push(d));
  builtRoof.structuralMeshes.forEach((m) => roofGroup.add(m));
  builtRoof.wallMeshes.forEach((m) => roofGroup.add(m));
  root.add(roofGroup);

  // Room hitboxes
  for (const room of facility.rooms) {
    const fg = floorGroups.get(room.floor) ?? root;
    const roomGeo = track(
      new THREE.BoxGeometry(
        room.size.x - 0.16,
        room.size.y - 0.15,
        room.size.z - 0.16,
      ),
    );
    const roomMat = track(
      new THREE.MeshStandardMaterial({
        color: room.zoneId ? 0x205a84 : 0x16314c,
        roughness: 0.7,
        metalness: 0.1,
        transparent: true,
        opacity: 0.03,
        depthWrite: false,
      }),
    );
    const roomMesh = new THREE.Mesh(roomGeo, roomMat);
    roomMesh.position.set(room.position.x, room.position.y, room.position.z);
    roomMesh.userData = {
      twinObject: {
        kind: 'room',
        id: room.id,
        title: room.name,
        zoneId: room.zoneId ?? 'GENERAL',
        floor: room.floor,
        focusPoint: room.position,
        meta: { roomType: room.roomType ?? 'office' },
      },
    };
    fg.add(roomMesh);
    interactables.push(roomMesh);
    roomMeshes.set(room.id, { mesh: roomMesh, mat: roomMat, floor: room.floor });
  }

  // Water Storage Tank + Ultrasonic Tank-Level Sensor (T-01)
  const tankGroup = new THREE.Group();
  tankGroup.position.set(
    facility.tankPosition.x,
    facility.tankPosition.y,
    facility.tankPosition.z,
  );
  const tankRadius = facility.id === 'public' ? 1.12 : 0.72;
  const tankHeight = facility.id === 'public' ? 1.85 : 1.42;

  const tankShellGeo = track(
    new THREE.CylinderGeometry(
      tankRadius,
      tankRadius,
      tankHeight,
      simplified ? 18 : 28,
    ),
  );
  const tankShellMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x4575a3,
      roughness: 0.22,
      metalness: 0.45,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  const tankShell = new THREE.Mesh(tankShellGeo, tankShellMat);
  tankShell.position.y = tankHeight / 2 + 0.14;
  tankShell.renderOrder = 4;
  tankGroup.add(tankShell);

  const tankBandGeo = track(
    new THREE.TorusGeometry(tankRadius + 0.02, 0.03, 8, simplified ? 16 : 24),
  );
  [0.24, tankHeight * 0.5 + 0.14, tankHeight + 0.05].forEach((by) => {
    const band = new THREE.Mesh(tankBandGeo, mats.stainlessMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = by;
    tankGroup.add(band);
  });

  const tankCapGeo = track(
    new THREE.CylinderGeometry(
      tankRadius * 0.92,
      tankRadius * 1.04,
      0.16,
      simplified ? 16 : 24,
    ),
  );
  const tankCap = new THREE.Mesh(tankCapGeo, mats.stainlessMat);
  tankCap.position.y = tankHeight + 0.18;
  tankGroup.add(tankCap);

  const tankBaseGeo = track(
    new THREE.CylinderGeometry(
      tankRadius * 1.04,
      tankRadius * 1.08,
      0.14,
      simplified ? 16 : 24,
    ),
  );
  const tankBase = new THREE.Mesh(tankBaseGeo, mats.darkSteelMat);
  tankBase.position.y = 0.07;
  tankGroup.add(tankBase);

  const tankWaterGeo = track(
    new THREE.CylinderGeometry(
      tankRadius * 0.88,
      tankRadius * 0.88,
      tankHeight * 0.9,
      simplified ? 14 : 24,
    ),
  );
  const tankWaterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x43d9ee,
      emissive: 0x0e4f66,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.84,
    }),
  );
  const tankWaterMesh = new THREE.Mesh(tankWaterGeo, tankWaterMat);
  tankWaterMesh.position.y = tankHeight * 0.45 + 0.16;
  tankGroup.add(tankWaterMesh);

  const surfaceGeo = track(
    new THREE.RingGeometry(0.14, tankRadius * 0.87, simplified ? 14 : 24),
  );
  const surfaceMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    }),
  );
  const tankWaterSurface = new THREE.Mesh(surfaceGeo, surfaceMat);
  tankWaterSurface.rotation.x = -Math.PI / 2;
  tankWaterSurface.position.y = tankHeight * 0.85 + 0.16;
  tankGroup.add(tankWaterSurface);

  // Ultrasonic Tank-Level Sensor Head (T-01) mounted on tank roof
  const ultraBodyGeo = track(new THREE.BoxGeometry(0.24, 0.14, 0.18));
  const ultraMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.55,
    }),
  );
  const ultraBody = new THREE.Mesh(ultraBodyGeo, ultraMat);
  ultraBody.position.set(0, tankHeight + 0.32, 0);
  const eyeGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10));
  const eyeL = new THREE.Mesh(eyeGeo, mats.stainlessMat);
  eyeL.position.set(-0.05, tankHeight + 0.24, 0);
  const eyeR = new THREE.Mesh(eyeGeo, mats.stainlessMat);
  eyeR.position.set(0.05, tankHeight + 0.24, 0);

  const beamGeo = track(
    new THREE.ConeGeometry(0.26, tankHeight * 0.65, 14, 1, true),
  );
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const tankSensorBeam = new THREE.Mesh(beamGeo, beamMat);
  tankSensorBeam.position.set(0, tankHeight * 0.72, 0);
  tankGroup.add(ultraBody, eyeL, eyeR, tankSensorBeam);

  const tankSensorPos = {
    x: facility.tankPosition.x,
    y: facility.tankPosition.y + tankHeight + 0.32,
    z: facility.tankPosition.z,
  };
  ultraBody.userData = {
    twinObject: {
      kind: 'tank_sensor',
      id: 'T-01',
      title: 'Ultrasonic Tank Sensor (T-01)',
      zoneId: 'MAIN',
      floor: facility.floors,
      focusPoint: tankSensorPos,
    },
  };
  tankShell.userData = {
    twinObject: {
      kind: 'tank',
      id: 'water-tank',
      title: `Storage Tank (${facility.tankCapacityLiters.toLocaleString()} L)`,
      zoneId: 'MAIN',
      floor: facility.floors,
      focusPoint: facility.tankPosition,
    },
  };
  interactables.push(ultraBody, tankShell);
  root.add(tankGroup);

  // Booster Pump Skid
  const pumpGroup = new THREE.Group();
  pumpGroup.position.set(
    facility.pumpPosition.x,
    facility.pumpPosition.y,
    facility.pumpPosition.z,
  );
  const padGeo = track(new THREE.BoxGeometry(1.12, 0.16, 0.78));
  const padMesh = new THREE.Mesh(padGeo, mats.plinthMat);
  padMesh.position.y = -0.14;
  pumpGroup.add(padMesh);

  const basePlateGeo = track(new THREE.BoxGeometry(0.94, 0.08, 0.62));
  const basePlate = new THREE.Mesh(basePlateGeo, mats.darkSteelMat);
  basePlate.position.y = -0.02;
  pumpGroup.add(basePlate);

  const motorGeo = track(new THREE.CylinderGeometry(0.21, 0.21, 0.46, 16));
  const motorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.34,
      metalness: 0.68,
    }),
  );
  const motor = new THREE.Mesh(motorGeo, motorMat);
  motor.rotation.z = Math.PI / 2;
  motor.position.set(-0.15, 0.21, 0);
  pumpGroup.add(motor);

  const termBoxGeo = track(new THREE.BoxGeometry(0.16, 0.12, 0.16));
  const termBox = new THREE.Mesh(termBoxGeo, mats.darkSteelMat);
  termBox.position.set(-0.15, 0.43, 0);
  pumpGroup.add(termBox);

  const voluteGeo = track(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 18));
  const volute = new THREE.Mesh(voluteGeo, mats.stainlessMat);
  volute.rotation.z = Math.PI / 2;
  volute.position.set(0.22, 0.23, 0);
  pumpGroup.add(volute);

  const pumpCollarGeo = track(new THREE.TorusGeometry(0.22, 0.035, 8, 20));
  const pumpCollarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x43d6a0,
      emissive: 0x43d6a0,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.3,
    }),
  );
  const pumpCollar = new THREE.Mesh(pumpCollarGeo, pumpCollarMat);
  pumpCollar.rotation.y = Math.PI / 2;
  pumpCollar.position.set(0.09, 0.21, 0);
  pumpGroup.add(pumpCollar);

  const pumpRotorGroup = new THREE.Group();
  pumpRotorGroup.position.set(-0.39, 0.21, 0);
  const fanBladeGeo = track(new THREE.BoxGeometry(0.02, 0.3, 0.05));
  const fanBlade1 = new THREE.Mesh(fanBladeGeo, mats.stainlessMat);
  const fanBlade2 = new THREE.Mesh(fanBladeGeo, mats.stainlessMat);
  fanBlade2.rotation.x = Math.PI / 2;
  const fanHub = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12)),
    mats.darkSteelMat,
  );
  fanHub.rotation.z = Math.PI / 2;
  pumpRotorGroup.add(fanHub, fanBlade1, fanBlade2);
  pumpGroup.add(pumpRotorGroup);

  motor.userData = {
    twinObject: {
      kind: 'pump',
      id: 'booster-pump',
      title: 'Booster Pump Assembly',
      zoneId: 'MAIN',
      floor: 1,
      focusPoint: facility.pumpPosition,
    },
  };
  interactables.push(motor);
  (floorGroups.get(1) ?? root).add(pumpGroup);

  // Inline Pressure Dial Sensor (P-01) with animated rotating needle
  const pGroup = new THREE.Group();
  pGroup.position.set(
    facility.pressureSensorPosition.x,
    facility.pressureSensorPosition.y,
    facility.pressureSensorPosition.z,
  );
  const pTee = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 12)),
    mats.stainlessMat,
  );
  pTee.rotation.z = Math.PI / 2;
  const pStem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 10)),
    mats.stainlessMat,
  );
  pStem.position.y = 0.18;
  const pBezel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 20)),
    mats.darkSteelMat,
  );
  pBezel.rotation.x = Math.PI / 2;
  pBezel.position.set(0, 0.39, 0);
  const pFace = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.165, 24)),
    mats.pressureDialMat,
  );
  pFace.position.set(0, 0.39, 0.032);
  const pRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.185, 0.018, 8, 24)),
    mats.stainlessMat,
  );
  pRim.position.set(0, 0.39, 0.034);
  const pressureNeedlePivot = new THREE.Group();
  pressureNeedlePivot.position.set(0, 0.39, 0.04);
  const needleMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.018, 0.12, 0.01)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xff3b56,
        emissive: 0xff3b56,
        emissiveIntensity: 0.45,
      }),
    ),
  );
  needleMesh.position.y = 0.045;
  pressureNeedlePivot.add(needleMesh);
  pGroup.add(pTee, pStem, pBezel, pFace, pRim, pressureNeedlePivot);
  pBezel.userData = {
    twinObject: {
      kind: 'pressure_sensor',
      id: 'P-01',
      title: 'Inline Pressure Sensor (P-01)',
      zoneId: 'MAIN',
      floor: 1,
      focusPoint: facility.pressureSensorPosition,
    },
  };
  interactables.push(pBezel);
  (floorGroups.get(1) ?? root).add(pGroup);

  // Inline Turbine Flow Sensor (F-01) with spinning rotor
  const fGroup = new THREE.Group();
  fGroup.position.set(
    facility.flowSensorPosition.x,
    facility.flowSensorPosition.y,
    facility.flowSensorPosition.z,
  );
  const fBody = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.15, 0.15, 0.34, 14)),
    mats.glassMat,
  );
  fBody.rotation.z = Math.PI / 2;
  const fRingGeo = track(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14));
  const fRingL = new THREE.Mesh(fRingGeo, mats.stainlessMat);
  fRingL.rotation.z = Math.PI / 2;
  fRingL.position.x = -0.17;
  const fRingR = new THREE.Mesh(fRingGeo, mats.stainlessMat);
  fRingR.rotation.z = Math.PI / 2;
  fRingR.position.x = 0.17;
  const fCap = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.22, 0.14, 0.2)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.6,
      }),
    ),
  );
  fCap.position.y = 0.2;

  const flowTurbineGroup = new THREE.Group();
  const bladeGeo = track(new THREE.BoxGeometry(0.025, 0.18, 0.05));
  const bladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x43d9ee,
      emissive: 0x43d9ee,
      emissiveIntensity: 0.45,
    }),
  );
  const blade1 = new THREE.Mesh(bladeGeo, bladeMat);
  const blade2 = new THREE.Mesh(bladeGeo, bladeMat);
  blade2.rotation.x = Math.PI / 2;
  flowTurbineGroup.add(blade1, blade2);

  fGroup.add(fBody, fRingL, fRingR, fCap, flowTurbineGroup);
  fCap.userData = {
    twinObject: {
      kind: 'flow_sensor',
      id: 'F-01',
      title: 'Turbine Flow Sensor (F-01)',
      zoneId: 'MAIN',
      floor: 1,
      focusPoint: facility.flowSensorPosition,
    },
  };
  interactables.push(fCap);
  (floorGroups.get(1) ?? root).add(fGroup);

  // Wall-mounted ESP32 Edge Controller Enclosure + Antenna + Live Wi-Fi Signal Rings
  const esp32Group = new THREE.Group();
  esp32Group.position.set(
    facility.esp32Position.x,
    facility.esp32Position.y,
    facility.esp32Position.z,
  );
  const espBackplate = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.86, 0.68, 0.06)),
    mats.darkSteelMat,
  );
  const espEnclosure = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.72, 0.56, 0.24)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.38,
        metalness: 0.55,
      }),
    ),
  );
  espEnclosure.position.z = 0.14;
  const espCover = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.66, 0.48, 0.04)),
    mats.glassMat,
  );
  espCover.position.z = 0.27;
  const espPcb = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.5, 0.34, 0.03)),
    mats.espPcbMat,
  );
  espPcb.position.z = 0.21;
  const espChip = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.18, 0.16, 0.04)),
    mats.stainlessMat,
  );
  espChip.position.set(-0.08, 0.02, 0.235);

  const espAntennaBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.028, 0.028, 0.06, 10)),
    mats.stainlessMat,
  );
  espAntennaBase.position.set(0.28, 0.3, 0.14);
  const espAntennaMast = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.015, 0.022, 0.48, 10)),
    mats.darkSteelMat,
  );
  espAntennaMast.position.set(0.28, 0.56, 0.14);

  const esp32LedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x43d6a0,
      emissive: 0x43d6a0,
      emissiveIntensity: 1.0,
    }),
  );
  const espLed = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.045, 10, 10)),
    esp32LedMat,
  );
  espLed.position.set(0.16, 0.04, 0.255);

  // Cable glands along bottom of ESP32 box
  const glandGeo = track(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 8));
  for (let g = 0; g < 6; g++) {
    const gland = new THREE.Mesh(glandGeo, mats.stainlessMat);
    gland.position.set(-0.14 + g * 0.055, -0.3, 0.14);
    esp32Group.add(gland);
  }

  // Wi-Fi Signal Rings radiating above antenna
  const esp32SignalMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x43d6a0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  const esp32SignalRings: THREE.Mesh[] = [];
  for (let r = 0; r < 3; r++) {
    const ring = new THREE.Mesh(
      track(
        new THREE.TorusGeometry(0.14 + r * 0.12, 0.014, 8, 22, Math.PI * 0.75),
      ),
      esp32SignalMat,
    );
    ring.position.set(0.28, 0.8, 0.14);
    ring.rotation.z = Math.PI * 0.125;
    esp32SignalRings.push(ring);
    esp32Group.add(ring);
  }

  esp32Group.add(
    espBackplate,
    espEnclosure,
    espPcb,
    espChip,
    espCover,
    espAntennaBase,
    espAntennaMast,
    espLed,
  );
  espEnclosure.userData = {
    twinObject: {
      kind: 'esp32',
      id: 'ESP32-MAIN',
      title: 'ESP32 Edge Controller Node',
      zoneId: 'ESP32',
      floor: 1,
      focusPoint: facility.esp32Position,
    },
  };
  interactables.push(espEnclosure);
  root.add(esp32Group);

  // Pipes + Dual-Track Flexible Sensing Strips (Prominent carrier + parallel tracks + clamps)
  const jointGeo = track(new THREE.SphereGeometry(0.125, 12, 12));
  const jointMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6286aa,
      roughness: 0.35,
      metalness: 0.78,
    }),
  );
  const sleeveGeo = track(new THREE.CylinderGeometry(0.17, 0.17, 0.18, 12));

  const valveBodyGeo = track(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 12));
  const valveFlangeGeo = track(
    new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12),
  );
  const valveStemGeo = track(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8));
  const valveWheelGeo = track(new THREE.TorusGeometry(0.15, 0.026, 8, 16));
  const clampGeo = track(new THREE.TorusGeometry(0.12, 0.02, 8, 14));
  const carrierMat = mats.carbonCarrierMat;

  for (const pipeDef of facility.pipes) {
    const curve = buildCurveFromPoints(pipeDef.points);
    const pipeGeo = track(
      new THREE.TubeGeometry(
        curve,
        simplified ? 16 : 34,
        pipeDef.radius,
        simplified ? 8 : 14,
        false,
      ),
    );
    const baseColor =
      pipeDef.type === 'secondary_branch' ? 0x4c8dff : 0x43d9ee;
    const pipeMat = track(
      new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.22,
        roughness: 0.26,
        metalness: 0.65,
      }),
    );
    const pipeMesh = new THREE.Mesh(pipeGeo, pipeMat);
    pipeMesh.castShadow = !simplified;
    pipeMesh.userData = {
      twinObject: {
        kind: 'pipe',
        id: pipeDef.id,
        title: pipeDef.name,
        zoneId: pipeDef.zoneId,
        floor: pipeDef.floor,
        focusPoint: pipeDef.points[Math.floor(pipeDef.points.length / 2)],
        meta: {
          pipeType: pipeDef.type,
          hasSensingStrip: pipeDef.hasSensingStrip,
        },
      },
    };

    const isVerticalTrunk =
      pipeDef.type === 'riser' ||
      pipeDef.id.includes('tank-feed') ||
      pipeDef.id.includes('main-header');

    const levelAtY = (y: number) =>
      Math.max(1, Math.min(facility.floors, Math.floor((y - 0.15) / 3.0) + 1));

    const targetParent = isVerticalTrunk
      ? root
      : (floorGroups.get(pipeDef.floor) ?? root);

    targetParent.add(pipeMesh);
    interactables.push(pipeMesh);

    for (let i = 0; i < pipeDef.points.length; i++) {
      const pt = pipeDef.points[i];
      const joint = new THREE.Mesh(jointGeo, jointMat);
      joint.position.set(pt.x, pt.y, pt.z);
      joint.scale.setScalar(pipeDef.radius / 0.1);
      const jParent = isVerticalTrunk
        ? (floorGroups.get(levelAtY(pt.y)) ?? root)
        : targetParent;
      jParent.add(joint);
    }

    const penetrations = computePipePenetrations(
      pipeDef.points,
      pipeDef.radius,
      facility.floors,
    );
    for (const pen of penetrations) {
      const sleeve = new THREE.Mesh(sleeveGeo, mats.stainlessMat);
      sleeve.position.set(pen.pos.x, pen.pos.y, pen.pos.z);
      sleeve.scale.setScalar(pen.radius / 0.11);
      const sParent = floorGroups.get(levelAtY(pen.pos.y + 0.1)) ?? root;
      sParent.add(sleeve);
    }

    if (pipeDef.hasValve && pipeDef.valvePosition) {
      const vg = new THREE.Group();
      vg.position.set(
        pipeDef.valvePosition.x,
        pipeDef.valvePosition.y,
        pipeDef.valvePosition.z,
      );
      const vb = new THREE.Mesh(valveBodyGeo, mats.stainlessMat);
      const vf1 = new THREE.Mesh(valveFlangeGeo, mats.darkSteelMat);
      vf1.position.y = -0.11;
      const vf2 = new THREE.Mesh(valveFlangeGeo, mats.darkSteelMat);
      vf2.position.y = 0.11;
      const vStem = new THREE.Mesh(valveStemGeo, mats.stainlessMat);
      vStem.position.y = 0.16;

      const wheelMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffbd59,
          emissive: 0x6b4506,
          emissiveIntensity: 0.25,
          roughness: 0.36,
          metalness: 0.55,
        }),
      );
      const vw = new THREE.Mesh(valveWheelGeo, wheelMat);
      vw.rotation.x = Math.PI / 2;
      vw.position.y = 0.25;

      const valveLevel = levelAtY(pipeDef.valvePosition.y);
      const valveId = `V-${pipeDef.id.replace(/^p-/, '').toUpperCase()}`;
      const valveHitObj = {
        kind: 'valve' as const,
        id: valveId,
        title: `${pipeDef.name} Valve`,
        zoneId: pipeDef.zoneId,
        floor: valveLevel,
        focusPoint: pipeDef.valvePosition,
        meta: { pipeId: pipeDef.id },
      };
      vb.userData = { twinObject: valveHitObj };
      vw.userData = { twinObject: valveHitObj };
      vg.add(vb, vf1, vf2, vStem, vw);
      const vParent = isVerticalTrunk
        ? (floorGroups.get(valveLevel) ?? root)
        : targetParent;
      vParent.add(vg);
      interactables.push(vb, vw);

      valves.push({
        id: valveId,
        pipeId: pipeDef.id,
        zoneId: pipeDef.zoneId,
        floor: valveLevel,
        group: vg,
        wheelMat,
      });
    }

    const stripSegments = simplified ? 16 : 34;
    const frames = sampleCurveFrames(curve, stripSegments);
    const zAxis = new THREE.Vector3(0, 0, 1);

    let carrierMesh: THREE.Mesh | undefined;
    let carrierMatForPipe: THREE.MeshStandardMaterial | undefined;
    let waterStripMesh: THREE.Mesh | undefined;
    let waterStripMat: THREE.MeshStandardMaterial | undefined;
    let healthStripMesh: THREE.Mesh | undefined;
    let healthStripMat: THREE.MeshStandardMaterial | undefined;
    let breakMarkerMesh: THREE.Mesh | undefined;

    if (pipeDef.hasSensingStrip) {
      // Protective Flexible Polymer Carrier Ribbon hugging pipe exterior
      carrierMatForPipe = isVerticalTrunk ? track(carrierMat.clone()) : carrierMat;
      carrierMesh = new THREE.Mesh(
        track(
          createPipeExternalRibbonGeometry(
            frames,
            pipeDef.radius,
            0.006,
            0,
            pipeDef.radius * 1.15,
            0.012,
          ),
        ),
        carrierMatForPipe,
      );
      targetParent.add(carrierMesh);

      // Tangent-aligned stainless saddle clamps & terminal header blocks securing strip to pipe
      const clampFractions = [0.14, 0.5, 0.86];
      for (const frac of clampFractions) {
        const fIdx = Math.min(
          frames.length - 1,
          Math.max(0, Math.round(frac * (frames.length - 1))),
        );
        const frame = frames[fIdx];
        const clamp = new THREE.Mesh(clampGeo, mats.stainlessMat);
        clamp.position.copy(frame.point);
        clamp.quaternion.setFromUnitVectors(zAxis, frame.tangent);
        clamp.scale.setScalar((pipeDef.radius + 0.014) / 0.12);
        const clampParent = isVerticalTrunk
          ? (floorGroups.get(levelAtY(frame.point.y)) ?? targetParent)
          : targetParent;
        clampParent.add(clamp);
      }

      // Track 1: Water-Sensing Path (Cyan / Electric Blue, left crown of external ribbon)
      waterStripMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x00d8ff,
          emissive: 0x00d8ff,
          emissiveIntensity: 0.72,
          roughness: 0.24,
          metalness: 0.35,
        }),
      );
      waterStripMesh = new THREE.Mesh(
        track(
          createPipeExternalRibbonGeometry(
            frames,
            pipeDef.radius,
            0.016,
            -pipeDef.radius * 0.26,
            pipeDef.radius * 0.3,
            0.008,
          ),
        ),
        waterStripMat,
      );

      // Track 2: Independent Sensor Health Monitoring Path (Amber / Orange, right crown)
      healthStripMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.72,
          roughness: 0.24,
          metalness: 0.38,
        }),
      );
      healthStripMesh = new THREE.Mesh(
        track(
          createPipeExternalRibbonGeometry(
            frames,
            pipeDef.radius,
            0.016,
            pipeDef.radius * 0.26,
            pipeDef.radius * 0.3,
            0.008,
          ),
        ),
        healthStripMat,
      );

      // Open-circuit fault marker collar placed on external strip midpoint (visible during SENSOR FAULT)
      const midFrame = frames[Math.floor(frames.length * 0.5)];
      const breakPt = midFrame.point
        .clone()
        .addScaledVector(midFrame.normal, pipeDef.radius + 0.025);
      breakMarkerMesh = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.085, 10, 10)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0xff5722,
            emissive: 0xff5722,
            emissiveIntensity: 1.25,
          }),
        ),
      );
      breakMarkerMesh.position.copy(breakPt);
      breakMarkerMesh.visible = false;

      const stripFocus = pipeDef.points[Math.floor(pipeDef.points.length / 2)];
      const stripHitObj = {
        kind: 'strip' as const,
        id: `STRIP-${pipeDef.zoneId}`,
        title: `Dual-Track Sensing Strip (${pipeDef.zoneId})`,
        zoneId: pipeDef.zoneId,
        floor: pipeDef.floor,
        focusPoint: stripFocus,
        meta: { pipeId: pipeDef.id, sensorId: pipeDef.sensorId ?? '' },
      };
      waterStripMesh.userData = { twinObject: stripHitObj };
      healthStripMesh.userData = { twinObject: stripHitObj };
      carrierMesh.userData = { twinObject: stripHitObj };
      interactables.push(waterStripMesh, healthStripMesh, carrierMesh);

      targetParent.add(waterStripMesh, healthStripMesh, breakMarkerMesh);
    }

    const leakFrame = frames[Math.min(frames.length - 1, Math.floor(frames.length * 0.62))];
    const leakAnchor = leakFrame.point
      .clone()
      .addScaledVector(leakFrame.normal, pipeDef.radius + 0.008);
    const leakNormal = leakFrame.normal.clone();
    pipes.push({
      id: pipeDef.id,
      zoneId: pipeDef.zoneId,
      floor: pipeDef.floor,
      type: pipeDef.type,
      hasSensingStrip: pipeDef.hasSensingStrip,
      isVerticalTrunk,
      mesh: pipeMesh,
      material: pipeMat,
      curve,
      carrierMesh,
      carrierMat: carrierMatForPipe,
      waterStripMesh,
      waterStripMat,
      healthStripMesh,
      healthStripMat,
      breakMarkerMesh,
      leakAnchor,
      leakNormal,
    });
  }

  // Strip Sensor Terminal Junction Nodes + Color-Coded Wiring Harnesses to ESP32
  const housingGeo = track(new THREE.BoxGeometry(0.32, 0.22, 0.26));
  const collarGeo = track(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 12));
  const capGeo = track(new THREE.SphereGeometry(0.1, 14, 14));

  let wireIdx = 0;
  for (const sDef of facility.sensors) {
    const fg = floorGroups.get(sDef.floor) ?? root;
    const sGroup = new THREE.Group();
    sGroup.position.set(sDef.position.x, sDef.position.y, sDef.position.z);

    const housing = new THREE.Mesh(housingGeo, mats.darkSteelMat);
    housing.position.y = 0.22;
    const collar = new THREE.Mesh(collarGeo, mats.stainlessMat);
    collar.rotation.z = Math.PI / 2;

    const capMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x43d6a0,
        emissive: 0x43d6a0,
        emissiveIntensity: 0.78,
        roughness: 0.24,
        metalness: 0.3,
      }),
    );
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.36;

    const badgeTex = track(createZoneBadgeTexture(sDef.zoneId));
    const badgeMat = track(
      new THREE.SpriteMaterial({
        map: badgeTex,
        color: 0x43d6a0,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    );
    const badgeSprite = new THREE.Sprite(badgeMat);
    badgeSprite.position.set(0, 0.72, 0);
    badgeSprite.scale.set(0.82, 0.33, 1);

    const hitObj = {
      kind: 'sensor' as const,
      id: sDef.id,
      title: `${sDef.name} (${sDef.zoneId})`,
      zoneId: sDef.zoneId,
      floor: sDef.floor,
      focusPoint: sDef.position,
    };
    housing.userData = { twinObject: hitObj };
    cap.userData = { twinObject: hitObj };
    sGroup.add(collar, housing, cap, badgeSprite);
    fg.add(sGroup);
    interactables.push(housing, cap);

    sensors.push({
      id: sDef.id,
      zoneId: sDef.zoneId,
      floor: sDef.floor,
      group: sGroup,
      capMat,
      badgeSprite,
      badgeMat,
    });

    // Signal Wire from Strip Junction Box -> ESP32 Enclosure
    const wireCurve = buildWireRoute(
      { x: sDef.position.x, y: sDef.position.y + 0.22, z: sDef.position.z },
      facility.esp32Position,
      wireIdx++,
    );
    const wireHex = 0x43d9ee;
    const wireMat = track(
      new THREE.MeshStandardMaterial({
        color: wireHex,
        emissive: wireHex,
        emissiveIntensity: 0.35,
        roughness: 0.4,
        metalness: 0.2,
      }),
    );
    const wireMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(wireCurve, simplified ? 14 : 26, 0.022, 6, false)),
      wireMat,
    );
    wireMesh.userData = {
      twinObject: {
        kind: 'wire',
        id: `WIRE-${sDef.id}`,
        title: `${sDef.id} Harness Wire → ESP32`,
        zoneId: sDef.zoneId,
        floor: sDef.floor,
        focusPoint: wireCurve.getPoint(0.5),
      },
    };
    root.add(wireMesh);
    interactables.push(wireMesh);
    wires.push({
      id: `WIRE-${sDef.id}`,
      channel: sDef.id,
      sensorId: sDef.id,
      floor: sDef.floor,
      mesh: wireMesh,
      material: wireMat,
      curve: wireCurve,
      baseHex: wireHex,
    });
  }

  // Auxiliary Sensor Harnesses: P-01 Pressure, F-01 Flow, T-01 Ultrasonic Tank -> ESP32
  const auxWires: {
    id: string;
    channel: string;
    from: Vec3;
    hex: number;
    floor: number;
  }[] = [
    {
      id: 'WIRE-P01',
      channel: 'Pressure Sensor P-01',
      from: facility.pressureSensorPosition,
      hex: 0xffbd59,
      floor: 1,
    },
    {
      id: 'WIRE-F01',
      channel: 'Turbine Flow F-01',
      from: facility.flowSensorPosition,
      hex: 0x4c8dff,
      floor: 1,
    },
    {
      id: 'WIRE-T01',
      channel: 'Tank Ultrasonic T-01',
      from: tankSensorPos,
      hex: 0x38bdf8,
      floor: facility.floors,
    },
  ];

  for (const aw of auxWires) {
    const curve = buildWireRoute(aw.from, facility.esp32Position, wireIdx++);
    const wMat = track(
      new THREE.MeshStandardMaterial({
        color: aw.hex,
        emissive: aw.hex,
        emissiveIntensity: 0.35,
        roughness: 0.4,
        metalness: 0.25,
      }),
    );
    const wMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, simplified ? 14 : 26, 0.022, 6, false)),
      wMat,
    );
    wMesh.userData = {
      twinObject: {
        kind: 'wire',
        id: aw.id,
        title: `${aw.channel} Wire → ESP32`,
        zoneId: 'MAIN',
        floor: aw.floor,
        focusPoint: curve.getPoint(0.5),
      },
    };
    root.add(wMesh);
    interactables.push(wMesh);
    wires.push({
      id: aw.id,
      channel: aw.channel,
      floor: aw.floor,
      mesh: wMesh,
      material: wMat,
      curve,
      baseHex: aw.hex,
    });
  }

  return {
    root,
    materials: mats,
    roofGroup,
    tankGroup,
    pumpGroup,
    esp32Group,
    esp32LedMat,
    esp32SignalRings,
    esp32SignalMat,
    pressureNeedlePivot,
    flowTurbineGroup,
    tankSensorBeam,
    floorGroups,
    floorWallGroups,
    roomMeshes,
    pipes,
    sensors,
    valves,
    wires,
    tankWaterMesh,
    tankWaterSurface,
    tankHeight,
    pumpCollarMat,
    pumpRotorGroup,
    interactables,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function getSensorHexColor(status: SensorStatus): number {
  switch (status) {
    case 'LEAK_DETECTED':
      return 0xff6377;
    case 'OPEN_CIRCUIT':
    case 'DEGRADED':
      return 0xffbd59;
    case 'UNKNOWN':
      return 0x91a8bf;
    default:
      return 0x43d6a0;
  }
}

export function getModePresetFlags(
  mode: VisualMode,
  wallMode: WallMode,
): {
  effectiveWallMode: WallMode;
  highlightPipes: boolean;
  highlightStrips: boolean;
  highlightWiring: boolean;
} {
  const effectiveWallMode: WallMode =
    mode === 'pipes_strip' || mode === 'wiring_esp32'
      ? wallMode === 'hidden'
        ? 'hidden'
        : 'transparent'
      : wallMode;

  return {
    effectiveWallMode,
    highlightPipes: mode === 'pipes_strip' || mode === 'all',
    highlightStrips: mode === 'pipes_strip' || mode === 'all',
    highlightWiring: mode === 'wiring_esp32',
  };
}
