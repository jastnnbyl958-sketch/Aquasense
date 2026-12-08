import * as THREE from 'three';
import { ThemeDefinition, THEMES } from '../themes/themes';

export interface ArchitecturalMaterialLib {
  groundMat: THREE.MeshStandardMaterial;
  gridCanvas: HTMLCanvasElement;
  gridTex: THREE.CanvasTexture;
  shadowMat: THREE.MeshBasicMaterial;
  plinthMat: THREE.MeshStandardMaterial;
  slabMat: THREE.MeshStandardMaterial;
  slabTrimMat: THREE.MeshStandardMaterial;
  wetFloorMat: THREE.MeshStandardMaterial;
  dryFloorMat: THREE.MeshStandardMaterial;
  utilityFloorMat: THREE.MeshStandardMaterial;
  exteriorWallMat: THREE.MeshStandardMaterial;
  partitionWallMat: THREE.MeshStandardMaterial;
  mullionMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  doorMat: THREE.MeshStandardMaterial;
  stairMat: THREE.MeshStandardMaterial;
  roofTrussMat: THREE.MeshStandardMaterial;
  roofDeckMat: THREE.MeshStandardMaterial;
  ceramicMat: THREE.MeshStandardMaterial;
  counterMat: THREE.MeshStandardMaterial;
  stainlessMat: THREE.MeshPhysicalMaterial;
  darkSteelMat: THREE.MeshPhysicalMaterial;
  furnitureMat: THREE.MeshStandardMaterial;
  pressureDialMat: THREE.MeshStandardMaterial;
  espPcbMat: THREE.MeshStandardMaterial;
  carbonCarrierMat: THREE.MeshStandardMaterial;
  edgeLineMat: THREE.LineBasicMaterial;
  dispose: () => void;
}

export function paintGridCanvas(
  canvas: HTMLCanvasElement,
  theme: ThemeDefinition,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = theme.three.gridBg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = theme.three.gridMinor;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  ctx.strokeStyle = theme.three.gridMajor;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);
}

function createTileFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b3a54';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 64) {
      for (let y = 0; y < 256; y += 64) {
        const shade = ((x + y) / 64) % 2 === 0 ? '#204564' : '#183750';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 2, y + 2, 60, 60);
      }
    }
    ctx.strokeStyle = 'rgba(170, 215, 245, 0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createMicroBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(128, 128);
    let seed = 1337;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const v = 108 + (seed % 42);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBrushedMetalBump(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    let seed = 4242;
    for (let y = 0; y < 128; y++) {
      seed = (seed * 16807) % 2147483647;
      const v = 112 + (seed % 34);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 128, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWoodGrainTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#75563e';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(42, 26, 16, 0.35)';
    ctx.lineWidth = 1.5;
    for (let y = 4; y < 128; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(40, y - 2, 84, y + 2, 128, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCarbonWeaveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1523';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        ctx.fillStyle = (x + y) % 16 === 0 ? '#1b293d' : '#111d2d';
        ctx.fillRect(x, y, 7, 7);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPressureGaugeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f4f8fc';
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();

    // Nominal green & high-pressure red arcs
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(128, 128, 96, Math.PI * 0.78, Math.PI * 1.78);
    ctx.stroke();

    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(128, 128, 96, Math.PI * 1.78, Math.PI * 2.22);
    ctx.stroke();

    // Radial tick marks 0..6 bar
    for (let i = 0; i <= 24; i++) {
      const ang = Math.PI * 0.78 + (i / 24) * (Math.PI * 1.44);
      const isMajor = i % 4 === 0;
      const r1 = isMajor ? 74 : 83;
      const r2 = 96;
      ctx.strokeStyle = i >= 18 ? '#dc2626' : '#1e293b';
      ctx.lineWidth = isMajor ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(ang) * r1, 128 + Math.sin(ang) * r1);
      ctx.lineTo(128 + Math.cos(ang) * r2, 128 + Math.sin(ang) * r2);
      ctx.stroke();

      if (isMajor) {
        const val = i / 4;
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          String(val),
          128 + Math.cos(ang) * 57,
          128 + Math.sin(ang) * 57,
        );
      }
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BAR', 128, 168);
    ctx.fillStyle = '#0284c7';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('P-01', 128, 188);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createEsp32PcbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0a4a2e';
    ctx.fillRect(0, 0, 256, 192);

    // Copper traces
    ctx.strokeStyle = '#17754b';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const y = 26 + i * 14;
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(92, y);
      ctx.lineTo(118, y + 8);
      ctx.lineTo(230, y + 8);
      ctx.stroke();
    }

    // Gold GPIO pads top & bottom
    ctx.fillStyle = '#eab308';
    for (let x = 22; x <= 230; x += 14) {
      ctx.fillRect(x, 10, 7, 10);
      ctx.fillRect(x, 172, 7, 10);
    }

    // RF Shield silkscreen outline
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 46, 92, 96);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('ESP32-WROOM', 142, 72);
    ctx.font = '11px monospace';
    ctx.fillText('AQUA-MCU v2', 142, 92);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('3V3  GND  IO', 142, 118);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0, 'rgba(2, 6, 14, 0.72)');
    grad.addColorStop(0.6, 'rgba(2, 6, 14, 0.28)');
    grad.addColorStop(1, 'rgba(2, 6, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createArchitecturalMaterials(
  maxAnisotropy: number,
  theme: ThemeDefinition = THEMES.arctic,
): ArchitecturalMaterialLib {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 256;
  gridCanvas.height = 256;
  paintGridCanvas(gridCanvas, theme);
  const gridTex = track(new THREE.CanvasTexture(gridCanvas));
  gridTex.colorSpace = THREE.SRGBColorSpace;
  gridTex.wrapS = THREE.RepeatWrapping;
  gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.repeat.set(16, 16);
  gridTex.anisotropy = maxAnisotropy;

  const tileTex = track(createTileFloorTexture(maxAnisotropy));
  const microBump = track(createMicroBumpTexture(maxAnisotropy));
  const metalBump = track(createBrushedMetalBump(maxAnisotropy));
  const woodTex = track(createWoodGrainTexture(maxAnisotropy));
  const carbonTex = track(createCarbonWeaveTexture(maxAnisotropy));
  const gaugeTex = track(createPressureGaugeTexture(maxAnisotropy));
  const pcbTex = track(createEsp32PcbTexture(maxAnisotropy));
  const shadowTex = track(createContactShadowTexture());

  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: gridTex,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
  );

  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );

  const plinthMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.three.plinthHex,
      bumpMap: microBump,
      bumpScale: 0.018,
      roughness: 0.84,
      metalness: 0.14,
    }),
  );

  const slabMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.three.slabHex,
      bumpMap: microBump,
      bumpScale: 0.012,
      roughness: 0.76,
      metalness: 0.12,
    }),
  );

  const slabTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c4e70,
      bumpMap: metalBump,
      bumpScale: 0.008,
      roughness: 0.36,
      metalness: 0.65,
    }),
  );

  const wetFloorMat = track(
    new THREE.MeshStandardMaterial({
      map: tileTex,
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.1,
    }),
  );

  const dryFloorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x152b42,
      bumpMap: microBump,
      bumpScale: 0.01,
      roughness: 0.75,
      metalness: 0.06,
    }),
  );

  const utilityFloorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d3145,
      bumpMap: microBump,
      bumpScale: 0.014,
      roughness: 0.52,
      metalness: 0.28,
    }),
  );

  const exteriorWallMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.three.wallExtHex,
      bumpMap: microBump,
      bumpScale: 0.014,
      roughness: 0.72,
      metalness: 0.08,
      transparent: false,
      opacity: 0.94,
    }),
  );

  const partitionWallMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.three.wallPartHex,
      bumpMap: microBump,
      bumpScale: 0.01,
      roughness: 0.68,
      metalness: 0.05,
      transparent: false,
      opacity: 0.92,
    }),
  );

  const mullionMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x132436,
      bumpMap: metalBump,
      bumpScale: 0.005,
      roughness: 0.28,
      metalness: 0.78,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xa5f3fc,
      roughness: 0.06,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.5,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const doorMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0xffffff,
      roughness: 0.54,
      metalness: 0.08,
    }),
  );

  const stairMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3e6285,
      bumpMap: microBump,
      bumpScale: 0.012,
      roughness: 0.52,
      metalness: 0.34,
    }),
  );

  const roofTrussMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c4f73,
      bumpMap: metalBump,
      bumpScale: 0.006,
      roughness: 0.4,
      metalness: 0.62,
    }),
  );

  const roofDeckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e3854,
      roughness: 0.7,
      metalness: 0.25,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const ceramicMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f7fd,
      roughness: 0.14,
      metalness: 0.04,
    }),
  );

  const counterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x243b52,
      bumpMap: microBump,
      bumpScale: 0.006,
      roughness: 0.36,
      metalness: 0.18,
    }),
  );

  const stainlessMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc2d6ea,
      bumpMap: metalBump,
      bumpScale: 0.006,
      roughness: 0.22,
      metalness: 0.88,
      clearcoat: 0.4,
      clearcoatRoughness: 0.18,
    }),
  );

  const darkSteelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1d344c,
      bumpMap: metalBump,
      bumpScale: 0.008,
      roughness: 0.38,
      metalness: 0.76,
      clearcoat: 0.25,
      clearcoatRoughness: 0.24,
    }),
  );

  const furnitureMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x335375,
      roughness: 0.64,
      metalness: 0.12,
      transparent: true,
      opacity: 0.78,
    }),
  );

  const pressureDialMat = track(
    new THREE.MeshStandardMaterial({
      map: gaugeTex,
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.05,
    }),
  );

  const espPcbMat = track(
    new THREE.MeshStandardMaterial({
      map: pcbTex,
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.22,
    }),
  );

  const carbonCarrierMat = track(
    new THREE.MeshStandardMaterial({
      map: carbonTex,
      color: 0xffffff,
      roughness: 0.46,
      metalness: 0.38,
    }),
  );

  const edgeLineMat = track(
    new THREE.LineBasicMaterial({
      color: theme.three.edgeHex,
      transparent: true,
      opacity: 0.28,
    }),
  );

  return {
    groundMat,
    gridCanvas,
    gridTex,
    shadowMat,
    plinthMat,
    slabMat,
    slabTrimMat,
    wetFloorMat,
    dryFloorMat,
    utilityFloorMat,
    exteriorWallMat,
    partitionWallMat,
    mullionMat,
    glassMat,
    doorMat,
    stairMat,
    roofTrussMat,
    roofDeckMat,
    ceramicMat,
    counterMat,
    stainlessMat,
    darkSteelMat,
    furnitureMat,
    pressureDialMat,
    espPcbMat,
    carbonCarrierMat,
    edgeLineMat,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function applyThemeToMaterials(
  mats: ArchitecturalMaterialLib,
  theme: ThemeDefinition,
): void {
  paintGridCanvas(mats.gridCanvas, theme);
  mats.gridTex.needsUpdate = true;
  mats.plinthMat.color.setHex(theme.three.plinthHex);
  mats.slabMat.color.setHex(theme.three.slabHex);
  mats.exteriorWallMat.color.setHex(theme.three.wallExtHex);
  mats.partitionWallMat.color.setHex(theme.three.wallPartHex);
  mats.edgeLineMat.color.setHex(theme.three.edgeHex);
  mats.edgeLineMat.opacity = theme.isLight ? 0.36 : 0.28;
  mats.shadowMat.opacity = theme.isLight ? 0.32 : 0.58;
}
