import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FacilityDefinition, RoomDefinition, Vec3 } from '../../simulation/types';
import { ArchitecturalMaterialLib } from './materials';

export type GeometryBucketKey =
  | 'slab'
  | 'slabTrim'
  | 'wetFloor'
  | 'dryFloor'
  | 'utilityFloor'
  | 'exteriorWall'
  | 'partitionWall'
  | 'mullion'
  | 'glass'
  | 'door'
  | 'stair'
  | 'roofTruss'
  | 'roofDeck'
  | 'ceramic'
  | 'counter'
  | 'stainless'
  | 'darkSteel'
  | 'furniture';

export class GeometryCollector {
  private buckets = new Map<GeometryBucketKey, THREE.BufferGeometry[]>();

  add(key: GeometryBucketKey, geo: THREE.BufferGeometry, matrix?: THREE.Matrix4) {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) {
      nonIdx.applyMatrix4(matrix);
    }
    if (!nonIdx.getAttribute('normal')) {
      nonIdx.computeVertexNormals();
    }
    if (!nonIdx.getAttribute('uv')) {
      const count = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip any extra attributes like tangent to ensure strict merge compatibility
    for (const attr of Object.keys(nonIdx.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        nonIdx.deleteAttribute(attr);
      }
    }
    const list = this.buckets.get(key) ?? [];
    list.push(nonIdx);
    this.buckets.set(key, list);
  }

  addBox(
    key: GeometryBucketKey,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
  ) {
    if (w <= 0.005 || h <= 0.005 || d <= 0.005) return;
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    this.add(key, g, m);
    g.dispose();
  }

  addCylinder(
    key: GeometryBucketKey,
    rTop: number,
    rBot: number,
    h: number,
    radialSegs: number,
    x: number,
    y: number,
    z: number,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
  ) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, radialSegs);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    this.add(key, g, m);
    g.dispose();
  }

  buildMeshes(
    mats: ArchitecturalMaterialLib,
    simplified: boolean,
  ): {
    wallMeshes: THREE.Mesh[];
    structuralMeshes: THREE.Mesh[];
    disposables: { dispose: () => void }[];
  } {
    const matMap: Record<GeometryBucketKey, THREE.Material> = {
      slab: mats.slabMat,
      slabTrim: mats.slabTrimMat,
      wetFloor: mats.wetFloorMat,
      dryFloor: mats.dryFloorMat,
      utilityFloor: mats.utilityFloorMat,
      exteriorWall: mats.exteriorWallMat,
      partitionWall: mats.partitionWallMat,
      mullion: mats.mullionMat,
      glass: mats.glassMat,
      door: mats.doorMat,
      stair: mats.stairMat,
      roofTruss: mats.roofTrussMat,
      roofDeck: mats.roofDeckMat,
      ceramic: mats.ceramicMat,
      counter: mats.counterMat,
      stainless: mats.stainlessMat,
      darkSteel: mats.darkSteelMat,
      furniture: mats.furnitureMat,
    };

    const wallKeys = new Set<GeometryBucketKey>([
      'exteriorWall',
      'partitionWall',
      'mullion',
      'glass',
      'door',
      'roofTruss',
      'roofDeck',
    ]);

    const wallMeshes: THREE.Mesh[] = [];
    const structuralMeshes: THREE.Mesh[] = [];
    const disposables: { dispose: () => void }[] = [];

    this.buckets.forEach((geos, key) => {
      if (geos.length === 0) return;
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) return;

      disposables.push(merged);
      const mesh = new THREE.Mesh(merged, matMap[key]);
      if (key === 'glass' || key === 'roofDeck') {
        mesh.renderOrder = 3;
      }
      if (
        !simplified &&
        key !== 'glass' &&
        key !== 'roofDeck' &&
        key !== 'wetFloor' &&
        key !== 'dryFloor' &&
        key !== 'utilityFloor'
      ) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      } else if (key === 'slab' || key === 'wetFloor' || key === 'dryFloor' || key === 'utilityFloor') {
        mesh.receiveShadow = true;
      }

      if (wallKeys.has(key)) {
        wallMeshes.push(mesh);
      } else {
        structuralMeshes.push(mesh);
      }
    });

    this.buckets.clear();
    return { wallMeshes, structuralMeshes, disposables };
  }
}

/**
 * Adds a wall segment along X or Z with optional punched window openings (framed with mullions & glass)
 */
export function addWallWithWindows(
  col: GeometryCollector,
  key: 'exteriorWall' | 'partitionWall',
  axis: 'x' | 'z',
  start: number,
  end: number,
  fixedCoord: number,
  floorY: number,
  wallHeight: number,
  thickness: number,
  windowCount: number,
  simplified: boolean,
) {
  const length = Math.abs(end - start);
  const minC = Math.min(start, end);
  if (length < 0.4) return;

  if (windowCount <= 0 || length < 2.0) {
    const mid = (start + end) / 2;
    const w = axis === 'x' ? length : thickness;
    const d = axis === 'x' ? thickness : length;
    col.addBox(
      key,
      w,
      wallHeight,
      d,
      axis === 'x' ? mid : fixedCoord,
      floorY + wallHeight / 2,
      axis === 'x' ? fixedCoord : mid,
    );
    return;
  }

  const sillH = 0.82;
  const winH = Math.min(1.32, wallHeight - 1.25);
  const lintelH = wallHeight - sillH - winH;

  // Continuous sill & lintel
  const mid = (start + end) / 2;
  const fullW = axis === 'x' ? length : thickness;
  const fullD = axis === 'x' ? thickness : length;

  col.addBox(
    key,
    fullW,
    sillH,
    fullD,
    axis === 'x' ? mid : fixedCoord,
    floorY + sillH / 2,
    axis === 'x' ? fixedCoord : mid,
  );
  col.addBox(
    key,
    fullW,
    lintelH,
    fullD,
    axis === 'x' ? mid : fixedCoord,
    floorY + sillH + winH + lintelH / 2,
    axis === 'x' ? fixedCoord : mid,
  );

  // Piers + framed glass openings
  const slotSpan = length / windowCount;
  const winSpan = Math.min(1.55, slotSpan * 0.56);
  const pierSpan = slotSpan - winSpan;

  for (let i = 0; i < windowCount; i++) {
    const slotCenter = minC + slotSpan * (i + 0.5);
    const leftPierCenter = slotCenter - winSpan / 2 - pierSpan / 4;
    const rightPierCenter = slotCenter + winSpan / 2 + pierSpan / 4;
    const halfPierW = pierSpan / 2;

    if (halfPierW > 0.05) {
      const pw = axis === 'x' ? halfPierW : thickness;
      const pd = axis === 'x' ? thickness : halfPierW;
      col.addBox(
        key,
        pw,
        winH,
        pd,
        axis === 'x' ? leftPierCenter : fixedCoord,
        floorY + sillH + winH / 2,
        axis === 'x' ? fixedCoord : leftPierCenter,
      );
      col.addBox(
        key,
        pw,
        winH,
        pd,
        axis === 'x' ? rightPierCenter : fixedCoord,
        floorY + sillH + winH / 2,
        axis === 'x' ? fixedCoord : rightPierCenter,
      );
    }

    // Window frame & glass
    const gw = axis === 'x' ? winSpan : 0.03;
    const gd = axis === 'x' ? 0.03 : winSpan;
    const winMidY = floorY + sillH + winH / 2;

    col.addBox(
      'glass',
      gw,
      winH - 0.08,
      gd,
      axis === 'x' ? slotCenter : fixedCoord,
      winMidY,
      axis === 'x' ? fixedCoord : slotCenter,
    );

    // Top/bottom sill trim & vertical center mullion
    const frameThick = thickness + 0.04;
    col.addBox(
      'mullion',
      axis === 'x' ? winSpan + 0.06 : frameThick,
      0.06,
      axis === 'x' ? frameThick : winSpan + 0.06,
      axis === 'x' ? slotCenter : fixedCoord,
      floorY + sillH + 0.03,
      axis === 'x' ? fixedCoord : slotCenter,
    );
    col.addBox(
      'mullion',
      axis === 'x' ? winSpan + 0.06 : frameThick,
      0.05,
      axis === 'x' ? frameThick : winSpan + 0.06,
      axis === 'x' ? slotCenter : fixedCoord,
      floorY + sillH + winH - 0.025,
      axis === 'x' ? fixedCoord : slotCenter,
    );
    if (!simplified) {
      // Center vertical mullion & side jambs
      col.addBox(
        'mullion',
        axis === 'x' ? 0.045 : frameThick * 0.75,
        winH,
        axis === 'x' ? frameThick * 0.75 : 0.045,
        axis === 'x' ? slotCenter : fixedCoord,
        winMidY,
        axis === 'x' ? fixedCoord : slotCenter,
      );
    }
  }
}

/**
 * Adds an interior partition wall with real framed doorway openings (jambs, lintel, ajar door leaf)
 */
export function addPartitionWithDoors(
  col: GeometryCollector,
  axis: 'x' | 'z',
  start: number,
  end: number,
  fixedCoord: number,
  floorY: number,
  wallHeight: number,
  doorCenters: number[],
  doorWidth = 0.92,
  simplified = false,
) {
  const thickness = 0.11;
  const doorHeight = Math.min(2.12, wallHeight - 0.45);
  const minC = Math.min(start, end);
  const maxC = Math.max(start, end);
  const sortedDoors = [...doorCenters]
    .filter((c) => c > minC + doorWidth * 0.6 && c < maxC - doorWidth * 0.6)
    .sort((a, b) => a - b);

  let cursor = minC;

  for (const dc of sortedDoors) {
    const leftEdge = dc - doorWidth / 2;
    const rightEdge = dc + doorWidth / 2;

    if (leftEdge > cursor + 0.08) {
      const segLen = leftEdge - cursor;
      const mid = (cursor + leftEdge) / 2;
      col.addBox(
        'partitionWall',
        axis === 'x' ? segLen : thickness,
        wallHeight,
        axis === 'x' ? thickness : segLen,
        axis === 'x' ? mid : fixedCoord,
        floorY + wallHeight / 2,
        axis === 'x' ? fixedCoord : mid,
      );
    }

    // Door lintel above opening
    const lintelH = wallHeight - doorHeight;
    if (lintelH > 0.05) {
      col.addBox(
        'partitionWall',
        axis === 'x' ? doorWidth : thickness,
        lintelH,
        axis === 'x' ? thickness : doorWidth,
        axis === 'x' ? dc : fixedCoord,
        floorY + doorHeight + lintelH / 2,
        axis === 'x' ? fixedCoord : dc,
      );
    }

    // Door frame jambs + head
    const frameThick = thickness + 0.03;
    col.addBox(
      'mullion',
      axis === 'x' ? 0.06 : frameThick,
      doorHeight,
      axis === 'x' ? frameThick : 0.06,
      axis === 'x' ? leftEdge + 0.03 : fixedCoord,
      floorY + doorHeight / 2,
      axis === 'x' ? fixedCoord : leftEdge + 0.03,
    );
    col.addBox(
      'mullion',
      axis === 'x' ? 0.06 : frameThick,
      doorHeight,
      axis === 'x' ? frameThick : 0.06,
      axis === 'x' ? rightEdge - 0.03 : fixedCoord,
      floorY + doorHeight / 2,
      axis === 'x' ? fixedCoord : rightEdge - 0.03,
    );
    col.addBox(
      'mullion',
      axis === 'x' ? doorWidth : frameThick,
      0.06,
      axis === 'x' ? frameThick : doorWidth,
      axis === 'x' ? dc : fixedCoord,
      floorY + doorHeight - 0.03,
      axis === 'x' ? fixedCoord : dc,
    );

    // Slightly ajar hinged door leaf + steel handle
    if (!simplified) {
      const leafW = doorWidth - 0.1;
      const angle = 0.55; // ~32 deg open
      const pivotX = axis === 'x' ? leftEdge + 0.05 : fixedCoord;
      const pivotZ = axis === 'x' ? fixedCoord : leftEdge + 0.05;
      const rotY = axis === 'x' ? -angle : Math.PI / 2 - angle;
      const leafCenterX = pivotX + Math.cos(rotY) * (leafW / 2);
      const leafCenterZ = pivotZ - Math.sin(rotY) * (leafW / 2);

      col.addBox(
        'door',
        leafW,
        doorHeight - 0.06,
        0.045,
        leafCenterX,
        floorY + (doorHeight - 0.06) / 2,
        leafCenterZ,
        0,
        rotY,
        0,
      );
      // Lever handle near edge
      const hX = pivotX + Math.cos(rotY) * (leafW * 0.84);
      const hZ = pivotZ - Math.sin(rotY) * (leafW * 0.84);
      col.addBox('stainless', 0.12, 0.03, 0.1, hX, floorY + 1.0, hZ, 0, rotY, 0);
    }

    cursor = rightEdge;
  }

  if (maxC > cursor + 0.08) {
    const segLen = maxC - cursor;
    const mid = (cursor + maxC) / 2;
    col.addBox(
      'partitionWall',
      axis === 'x' ? segLen : thickness,
      wallHeight,
      axis === 'x' ? thickness : segLen,
      axis === 'x' ? mid : fixedCoord,
      floorY + wallHeight / 2,
      axis === 'x' ? fixedCoord : mid,
    );
  }
}

/**
 * Adds stepped architectural stairs with side stringers & handrail
 */
export function addStaircase(
  col: GeometryCollector,
  baseX: number,
  floorY: number,
  baseZ: number,
  rise: number,
  runLength: number,
  width: number,
  directionX = 1,
) {
  const steps = 10;
  const stepRise = rise / steps;
  const stepRun = runLength / steps;

  for (let i = 0; i < steps; i++) {
    const sx = baseX + directionX * (stepRun * (i + 0.5));
    const sy = floorY + stepRise * (i + 0.5);
    col.addBox('stair', stepRun + 0.02, stepRise, width, sx, sy, baseZ);
  }

  // Handrail post & top rail
  const slopeAngle = Math.atan2(rise, runLength) * directionX;
  const railLen = Math.hypot(rise, runLength);
  col.addBox(
    'stainless',
    0.04,
    0.85,
    0.04,
    baseX + directionX * 0.1,
    floorY + 0.45,
    baseZ + width / 2 - 0.04,
  );
  col.addBox(
    'stainless',
    0.04,
    0.85,
    0.04,
    baseX + directionX * (runLength - 0.1),
    floorY + rise + 0.35,
    baseZ + width / 2 - 0.04,
  );
  col.addBox(
    'stainless',
    railLen,
    0.04,
    0.04,
    baseX + directionX * (runLength / 2),
    floorY + rise / 2 + 0.85,
    baseZ + width / 2 - 0.04,
    0,
    0,
    slopeAngle,
  );
}

/**
 * Populates domain-authentic architectural & plumbing fixtures inside each room
 */
export function addRoomFixtures(
  col: GeometryCollector,
  room: RoomDefinition,
  floorY: number,
  simplified: boolean,
) {
  const rx = room.position.x;
  const rz = room.position.z;
  const rw = room.size.x;
  const rd = room.size.z;
  const type = room.roomType ?? 'office';

  // Floor finish inlay (+0.018 above slab top to prevent Z-fighting)
  const floorKey: GeometryBucketKey =
    type === 'kitchen' || type === 'bathroom' || type === 'restroom' || type === 'lab'
      ? 'wetFloor'
      : type === 'utility' || type === 'annex'
        ? 'utilityFloor'
        : 'dryFloor';
  col.addBox(floorKey, rw - 0.14, 0.02, rd - 0.14, rx, floorY + 0.01, rz);

  if (type === 'kitchen') {
    // Countertop against east/back edge + recessed sink + gooseneck faucet + appliance
    const cx = rx + rw * 0.22;
    const cz = rz + 0.05;
    col.addBox('counter', 0.72, 0.86, Math.min(2.6, rd * 0.6), cx + 0.55, floorY + 0.43, cz);
    // Sink basin
    col.addBox('stainless', 0.5, 0.06, 0.68, cx + 0.52, floorY + 0.88, cz);
    // Faucet neck
    col.addCylinder('stainless', 0.025, 0.03, 0.28, 8, cx + 0.72, floorY + 1.02, cz);
    col.addBox('stainless', 0.16, 0.03, 0.03, cx + 0.65, floorY + 1.15, cz);
    // Refrigerator / tall utility appliance
    if (!simplified) {
      col.addBox('darkSteel', 0.75, 1.85, 0.75, rx - rw * 0.3, floorY + 0.925, rz - rd * 0.28);
    }
  } else if (type === 'bathroom') {
    // Vanity counter + porcelain basin + faucet + toilet + shower glass enclosure
    const vx = rx + rw * 0.22;
    col.addBox('counter', 0.56, 0.82, Math.min(1.5, rd * 0.45), vx, floorY + 0.41, rz + rd * 0.12);
    col.addCylinder('ceramic', 0.2, 0.16, 0.1, 12, vx, floorY + 0.86, rz + rd * 0.12);
    col.addCylinder('stainless', 0.02, 0.025, 0.18, 8, vx + 0.16, floorY + 0.92, rz + rd * 0.12);
    // Toilet bowl + cistern tank
    const tx = rx - rw * 0.22;
    const tz = rz - rd * 0.2;
    col.addCylinder('ceramic', 0.18, 0.14, 0.38, 10, tx, floorY + 0.19, tz + 0.16);
    col.addBox('ceramic', 0.36, 0.42, 0.18, tx, floorY + 0.48, tz - 0.06);
    // Glass shower partition
    if (!simplified && rw > 3.2) {
      col.addBox('glass', 0.04, 1.95, 1.05, rx + rw * 0.02, floorY + 0.98, rz - rd * 0.22);
      col.addBox('stainless', 0.05, 1.98, 0.05, rx + rw * 0.02, floorY + 0.99, rz - rd * 0.22 + 0.52);
    }
  } else if (type === 'restroom') {
    // Multi-stall commercial restroom: counter + 2-3 porcelain basins + stall dividers + toilets
    const numFixtures = Math.min(3, Math.max(2, Math.floor(rw / 2.2)));
    const span = Math.min(rw * 0.72, numFixtures * 1.15);
    col.addBox('counter', span, 0.8, 0.54, rx, floorY + 0.4, rz + rd * 0.28);
    for (let i = 0; i < numFixtures; i++) {
      const fx = rx - span * 0.34 + (i * span * 0.68) / Math.max(1, numFixtures - 1);
      col.addCylinder('ceramic', 0.18, 0.14, 0.09, 10, fx, floorY + 0.84, rz + rd * 0.28);
      col.addCylinder('stainless', 0.02, 0.02, 0.15, 8, fx, floorY + 0.9, rz + rd * 0.36);

      // Opposite side toilet stalls
      const tz = rz - rd * 0.28;
      col.addCylinder('ceramic', 0.17, 0.13, 0.38, 10, fx, floorY + 0.19, tz + 0.14);
      col.addBox('ceramic', 0.34, 0.38, 0.16, fx, floorY + 0.44, tz - 0.06);
      if (!simplified && i < numFixtures - 1) {
        col.addBox('counter', 0.04, 1.75, 1.15, fx + span * 0.34, floorY + 0.88, tz);
      }
    }
  } else if (type === 'lab') {
    // Science laboratory wet bench island with upright lab turrets + sink + back hood
    const benchW = Math.min(3.6, rw * 0.62);
    col.addBox('counter', benchW, 0.88, 1.0, rx, floorY + 0.44, rz);
    col.addBox('stainless', 0.48, 0.06, 0.48, rx - benchW * 0.25, floorY + 0.9, rz);
    col.addBox('stainless', 0.48, 0.06, 0.48, rx + benchW * 0.25, floorY + 0.9, rz);
    col.addCylinder('stainless', 0.025, 0.03, 0.32, 8, rx - benchW * 0.25, floorY + 1.06, rz - 0.18);
    col.addCylinder('stainless', 0.025, 0.03, 0.32, 8, rx + benchW * 0.25, floorY + 1.06, rz - 0.18);
    if (!simplified) {
      // Overhead reagent shelf
      col.addBox('darkSteel', benchW * 0.9, 0.05, 0.26, rx, floorY + 1.38, rz);
      col.addBox('darkSteel', 0.06, 0.5, 0.06, rx - benchW * 0.38, floorY + 1.13, rz);
      col.addBox('darkSteel', 0.06, 0.5, 0.06, rx + benchW * 0.38, floorY + 1.13, rz);
    }
  } else if (type === 'utility' || type === 'annex') {
    // Wall-mounted ESP32 / SCADA telemetry cabinet + floor equipment pad
    const cabX = rx - rw * 0.26;
    const cabZ = rz - rd * 0.38;
    col.addBox('darkSteel', 0.68, 0.92, 0.24, cabX, floorY + 1.55, cabZ);
    col.addBox('stainless', 0.54, 0.38, 0.04, cabX, floorY + 1.66, cabZ + 0.13);
    // Conduit pipe up from cabinet
    col.addCylinder('stainless', 0.03, 0.03, 0.65, 8, cabX - 0.12, floorY + 2.3, cabZ);
  } else if (!simplified) {
    // Dry rooms: muted architectural furnishings for scale & proportion
    if (type === 'living') {
      col.addBox('furniture', 2.1, 0.42, 0.85, rx - 0.5, floorY + 0.21, rz + 0.4);
      col.addBox('furniture', 2.1, 0.38, 0.2, rx - 0.5, floorY + 0.58, rz + 0.72);
      col.addBox('counter', 0.95, 0.34, 0.55, rx - 0.5, floorY + 0.17, rz - 0.55);
    } else if (type === 'bedroom') {
      col.addBox('furniture', 1.65, 0.42, 1.95, rx - 0.4, floorY + 0.21, rz);
      col.addBox('furniture', 1.72, 0.55, 0.12, rx - 0.4, floorY + 0.65, rz - 0.92);
    } else if (type === 'classroom') {
      for (let row = -1; row <= 1; row += 2) {
        for (let colIdx = -1; colIdx <= 1; colIdx += 2) {
          col.addBox('furniture', 1.1, 0.68, 0.55, rx + colIdx * 1.4, floorY + 0.34, rz + row * 0.9);
        }
      }
    } else if (type === 'office') {
      col.addBox('furniture', Math.min(2.6, rw * 0.5), 0.74, Math.min(1.4, rd * 0.3), rx, floorY + 0.37, rz);
    } else if (type === 'concourse') {
      col.addBox('counter', Math.min(2.8, rw * 0.42), 1.02, 0.68, rx, floorY + 0.51, rz - rd * 0.15);
    }
  }
}

/**
 * Adds structural perimeter walls, interior partitions with doors, stairs, and architectural roofs per facility
 */
export function buildFacilityArchitecture(
  facility: FacilityDefinition,
  floorCollectors: Map<number, GeometryCollector>,
  roofCollector: GeometryCollector,
  simplified: boolean,
) {
  const hw = facility.dimensions.x / 2;
  const hd = facility.dimensions.z / 2;
  const floorH = 3.0;
  const wallH = 2.84;

  // Build each floor's slab, edge trim, exterior cutaway walls + windows, interior partitions + doors, stairs & fixtures
  for (let f = 1; f <= facility.floors; f++) {
    const col = floorCollectors.get(f);
    if (!col) continue;
    const slabY = (f - 1) * floorH + 0.18;
    const floorBaseY = slabY + 0.05;

    // Floor structural slab + dark anodized perimeter edge beam
    col.addBox('slab', facility.dimensions.x + 0.2, 0.1, facility.dimensions.z + 0.2, 0, slabY, 0);
    col.addBox('slabTrim', facility.dimensions.x + 0.28, 0.13, 0.08, 0, slabY, hd + 0.1);
    col.addBox('slabTrim', facility.dimensions.x + 0.28, 0.13, 0.08, 0, slabY, -hd - 0.1);
    col.addBox('slabTrim', 0.08, 0.13, facility.dimensions.z + 0.28, hw + 0.1, slabY, 0);
    col.addBox('slabTrim', 0.08, 0.13, facility.dimensions.z + 0.28, -hw - 0.1, slabY, 0);

    // Corner structural columns
    const colPositions: [number, number][] = [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
    ];
    if (facility.dimensions.x >= 12) {
      colPositions.push([0, -hd], [0, hd]);
    }
    for (const [cx, cz] of colPositions) {
      col.addBox('darkSteel', 0.22, wallH + 0.1, 0.22, cx, floorBaseY + wallH / 2, cz);
    }

    // Back (-Z) and Left (-X) exterior structural walls with framed window bays
    const backWinCount = facility.id === 'house' ? 3 : facility.id === 'office' ? 3 : 4;
    const leftWinCount = facility.id === 'house' ? 2 : 3;
    addWallWithWindows(
      col,
      'exteriorWall',
      'x',
      -hw + 0.1,
      hw - 0.1,
      -hd,
      floorBaseY,
      wallH,
      0.16,
      backWinCount,
      simplified,
    );
    addWallWithWindows(
      col,
      'exteriorWall',
      'z',
      -hd + 0.1,
      hd - 0.1,
      -hw,
      floorBaseY,
      wallH,
      0.16,
      leftWinCount,
      simplified,
    );

    // Front (+Z) and Right (+X) cutaway architectural low dwarf curb (keeps interior 100% open while framing perimeter)
    col.addBox('exteriorWall', facility.dimensions.x - 0.2, 0.28, 0.14, 0, floorBaseY + 0.14, hd);
    col.addBox('exteriorWall', 0.14, 0.28, facility.dimensions.z - 0.2, hw, floorBaseY + 0.14, 0);

    // Interior partition walls + real doorways + stairs per facility & floor
    if (facility.id === 'house') {
      // E-W partition dividing Utility/Hall from Living/Kitchen (or Guest Bath from Bedroom/Master Bath)
      addPartitionWithDoors(col, 'x', -hw + 0.2, hw - 0.2, -0.7, floorBaseY, wallH, [-2.2, 2.5], 0.92, simplified);
      // N-S central spine partition
      addPartitionWithDoors(
        col,
        'z',
        -hd + 0.2,
        hd - 0.2,
        0.25,
        floorBaseY,
        wallH,
        f === 1 ? [1.4] : [1.4, -2.0],
        0.95,
        simplified,
      );
      if (f === 1) {
        addStaircase(col, 1.1, floorBaseY, -2.2, 3.0, 2.8, 0.92, 1);
      }
    } else if (facility.id === 'school') {
      // E-W corridor partition separating front classrooms/labs from rear service/restrooms/prep
      addPartitionWithDoors(
        col,
        'x',
        -hw + 0.2,
        hw - 0.2,
        -0.4,
        floorBaseY,
        wallH,
        [-3.5, 0.0, 3.5],
        1.1,
        simplified,
      );
      // N-S divider between classrooms/labs
      addPartitionWithDoors(col, 'z', -0.4, hd - 0.2, 0.1, floorBaseY, wallH, [2.2], 1.1, simplified);
      if (f === 1) {
        // Divider between Mechanical Plant and Student Restrooms
        addPartitionWithDoors(col, 'z', -hd + 0.2, -0.4, -1.9, floorBaseY, wallH, [-2.6], 0.95, simplified);
        addStaircase(col, 5.2, floorBaseY, -2.5, 3.0, 2.4, 1.0, 1);
      }
    } else if (facility.id === 'office') {
      // N-S core wall separating open office floors from wet core / utility
      addPartitionWithDoors(
        col,
        'z',
        -hd + 0.2,
        hd - 0.2,
        0.35,
        floorBaseY,
        wallH,
        [-1.8, 1.8],
        0.96,
        simplified,
      );
      if (f === 1) {
        addPartitionWithDoors(col, 'x', 0.35, hw - 0.2, 0.55, floorBaseY, wallH, [2.6], 0.92, simplified);
      }
      if (f < facility.floors) {
        addStaircase(col, -0.8, floorBaseY, -3.1, 3.0, 2.2, 0.9, 1);
      }
    } else if (facility.id === 'public') {
      // Public concourse partitions: restroom bank (-Z), east clinic/service (+X), pumping annex (-X)
      addPartitionWithDoors(col, 'x', -4.0, 3.9, -1.45, floorBaseY, wallH + 0.2, [-1.4, 1.4], 1.15, simplified);
      addPartitionWithDoors(col, 'z', -hd + 0.2, hd - 0.2, 3.95, floorBaseY, wallH + 0.2, [-0.5, 2.6], 1.1, simplified);
      addPartitionWithDoors(col, 'z', -hd + 0.2, hd - 0.2, -4.05, floorBaseY, wallH + 0.2, [-2.8, 1.8], 1.05, simplified);
    }

    // Room floor finishes & domain plumbing fixtures
    const floorRooms = facility.rooms.filter((r) => r.floor === f);
    for (const room of floorRooms) {
      addRoomFixtures(col, room, floorBaseY, simplified);
    }
  }

  // Facility-specific architectural roofs & structural tank cradles
  const roofY = facility.floors * floorH + 0.22;

  if (facility.id === 'house') {
    // Gable roof ridge + exposed rafters + partial back skylight deck leaving an open utility bay around the tank
    roofCollector.addBox('roofTruss', facility.dimensions.x + 0.7, 0.18, 0.22, 0, roofY + 1.85, 0);
    [-4.8, -1.6, 1.6, 4.8].forEach((xPos) => {
      roofCollector.addBox('roofTruss', 0.14, 0.14, 4.95, xPos, roofY + 0.92, 2.02, 0.42, 0, 0);
      roofCollector.addBox('roofTruss', 0.14, 0.14, 4.95, xPos, roofY + 0.92, -2.02, -0.42, 0, 0);
      // Tie beam
      roofCollector.addBox('roofTruss', 0.12, 0.12, facility.dimensions.z + 0.3, xPos, roofY + 0.04, 0);
    });
    // Back roof slope translucent panel spanning left/center bays (clear of rooftop tank bay on right)
    roofCollector.addBox(
      'roofDeck',
      6.8,
      0.06,
      4.8,
      -1.8,
      roofY + 0.98,
      -2.0,
      -0.42,
      0,
      0,
    );
    // Tank structural cradle on attic floor
    const tx = facility.tankPosition.x;
    const tz = facility.tankPosition.z;
    const ty = facility.tankPosition.y;
    roofCollector.addBox('darkSteel', 1.75, 0.1, 1.75, tx, ty - 0.05, tz);
  } else if (facility.id === 'school') {
    // Perimeter rooftop parapet + cantilevered front entry canopy + tank steel frame
    roofCollector.addBox('slabTrim', facility.dimensions.x + 0.4, 0.32, 0.2, 0, roofY + 0.16, -hd - 0.05);
    roofCollector.addBox('slabTrim', 0.2, 0.32, facility.dimensions.z + 0.4, -hw - 0.05, roofY + 0.16, 0);
    roofCollector.addBox('roofDeck', facility.dimensions.x, 0.08, facility.dimensions.z, 0, roofY + 0.02, 0);
    // Front portico entrance canopy on Floor 1
    roofCollector.addBox('slabTrim', 4.2, 0.14, 1.5, 0, 3.05, hd + 0.75);
    roofCollector.addCylinder('darkSteel', 0.08, 0.08, 2.85, 8, -1.7, 1.65, hd + 1.3);
    roofCollector.addCylinder('darkSteel', 0.08, 0.08, 2.85, 8, 1.7, 1.65, hd + 1.3);

    // Rooftop tank cradle & guardrails
    const tx = facility.tankPosition.x;
    const tz = facility.tankPosition.z;
    const ty = facility.tankPosition.y;
    const legH = Math.max(0.25, ty - roofY);
    [
      [-0.65, -0.65],
      [0.65, -0.65],
      [-0.65, 0.65],
      [0.65, 0.65],
    ].forEach(([dx, dz]) => {
      roofCollector.addBox('darkSteel', 0.12, legH, 0.12, tx + dx, roofY + legH / 2, tz + dz);
    });
    roofCollector.addBox('darkSteel', 1.65, 0.1, 1.65, tx, ty - 0.04, tz);
  } else if (facility.id === 'office') {
    // Architectural rooftop mechanical crown + curtain-wall steel mullions + tank grillage
    roofCollector.addBox('slabTrim', facility.dimensions.x + 0.4, 0.28, 0.2, 0, roofY + 0.14, -hd - 0.05);
    roofCollector.addBox('slabTrim', 0.2, 0.28, facility.dimensions.z + 0.4, -hw - 0.05, roofY + 0.14, 0);
    roofCollector.addBox('roofDeck', facility.dimensions.x, 0.08, facility.dimensions.z, 0, roofY + 0.02, 0);
    // Rooftop tank steel frame
    const tx = facility.tankPosition.x;
    const tz = facility.tankPosition.z;
    const ty = facility.tankPosition.y;
    roofCollector.addBox('darkSteel', 1.75, 0.12, 1.75, tx, ty - 0.06, tz);
  } else {
    // Public Facility: continuous elliptical concourse barrel-vault arch ribs + purlins + curved skylight shell
    const baseY = 3.55;
    const springZ = 1.8;
    const radY = 1.75;
    const radZ = 3.05;
    const segs = 10;

    [-3.6, 0, 3.6].forEach((xPos) => {
      for (let i = 0; i < segs; i++) {
        const a = (Math.PI * (i + 0.5)) / segs;
        const ry = baseY + Math.sin(a) * radY;
        const rz = springZ - Math.cos(a) * radZ;
        const tangentRotX = -Math.atan2(radY * Math.cos(a), radZ * Math.sin(a));
        roofCollector.addBox('roofTruss', 0.16, 0.16, 0.88, xPos, ry, rz, tangentRotX, 0, 0);
      }
    });

    // Longitudinal steel purlins + curved glazed vault panels spanning between ribs
    for (let i = 1; i < segs; i += 2) {
      const a = (Math.PI * i) / segs;
      const py = baseY + Math.sin(a) * radY;
      const pz = springZ - Math.cos(a) * radZ;
      roofCollector.addBox('darkSteel', 7.4, 0.1, 0.1, 0, py, pz);
    }
    for (let i = 0; i < segs; i++) {
      const a = (Math.PI * (i + 0.5)) / segs;
      const ry = baseY + Math.sin(a) * (radY + 0.06);
      const rz = springZ - Math.cos(a) * (radZ + 0.06);
      const tangentRotX = -Math.atan2(radY * Math.cos(a), radZ * Math.sin(a));
      roofCollector.addBox('roofDeck', 7.2, 0.05, 0.86, 0, ry, rz, tangentRotX, 0, 0);
    }

    // Elevated steel water-tower legs beside Pumping Annex (from floor slab up to tankPosition.y = 3.6)
    const tx = facility.tankPosition.x;
    const tz = facility.tankPosition.z;
    const ty = facility.tankPosition.y;
    const legH = ty - 0.22;
    [
      [-0.95, -0.95],
      [0.95, -0.95],
      [-0.95, 0.95],
      [0.95, 0.95],
    ].forEach(([dx, dz]) => {
      roofCollector.addBox('darkSteel', 0.14, legH, 0.14, tx + dx, 0.22 + legH / 2, tz + dz);
    });
    roofCollector.addBox('darkSteel', 2.45, 0.14, 2.45, tx, ty - 0.05, tz);
  }
}

/**
 * Computes pipe penetration sleeves wherever a pipe segment crosses a floor slab or main partition
 */
export function computePipePenetrations(
  points: Vec3[],
  radius: number,
  floors: number,
): { pos: Vec3; axis: 'x' | 'y' | 'z'; radius: number }[] {
  const hits: { pos: Vec3; axis: 'x' | 'y' | 'z'; radius: number }[] = [];
  const slabYs: number[] = [];
  for (let f = 2; f <= floors; f++) {
    slabYs.push((f - 1) * 3.0 + 0.18);
  }

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    // Vertical slab crossings
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    if (maxY - minY > 0.2) {
      for (const sy of slabYs) {
        if (sy > minY + 0.05 && sy < maxY - 0.05) {
          const t = (sy - a.y) / (b.y - a.y);
          hits.push({
            pos: {
              x: a.x + (b.x - a.x) * t,
              y: sy,
              z: a.z + (b.z - a.z) * t,
            },
            axis: 'y',
            radius,
          });
        }
      }
    }
  }
  return hits;
}
