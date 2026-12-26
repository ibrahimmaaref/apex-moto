import * as THREE from 'three';
import { MapSpec } from './types';

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createRoadTextures(
  map: MapSpec,
  trafficMode: 'one-way' | 'two-way',
  maxAnisotropy: number
): { mapTex: THREE.CanvasTexture; roughTex: THREE.CanvasTexture } {
  const width = 512;
  const height = 1024;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;

  // Shoulder fill
  ctx.fillStyle = map.shoulderColor;
  ctx.fillRect(0, 0, width, height);

  const roadLeft = 44;
  const roadRight = width - 44;
  const roadW = roadRight - roadLeft;

  // Richer deep highway asphalt gradient across road width
  const asphaltGrad = ctx.createLinearGradient(roadLeft, 0, roadRight, 0);
  asphaltGrad.addColorStop(0, map.asphaltWear);
  asphaltGrad.addColorStop(0.08, map.asphaltBase);
  asphaltGrad.addColorStop(0.5, map.isNight ? '#1b202b' : map.asphaltBase);
  asphaltGrad.addColorStop(0.92, map.asphaltBase);
  asphaltGrad.addColorStop(1, map.asphaltWear);
  ctx.fillStyle = asphaltGrad;
  ctx.fillRect(roadLeft, 0, roadW, height);

  const baseRoughVal = Math.round(THREE.MathUtils.lerp(215, 78, map.asphaltWetness));
  rCtx.fillStyle = `rgb(${baseRoughVal},${baseRoughVal},${baseRoughVal})`;
  rCtx.fillRect(0, 0, 256, 512);

  const laneW = roadW / 4;

  // Realistic polished tire tracks inside every lane (adds instant highway realism!)
  for (let lane = 0; lane < 4; lane++) {
    const lx = roadLeft + (lane + 0.5) * laneW;
    for (const off of [-22, 22]) {
      const grad = ctx.createLinearGradient(lx + off - 16, 0, lx + off + 16, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, map.isNight ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.26)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(lx + off - 16, 0, 32, height);

      // Subtle glossy sheen in tire tracks
      const rx = ((lx + off) / width) * 256;
      const trackRough = Math.max(24, baseRoughVal - (map.isNight ? 52 : 38));
      const rGrad = rCtx.createLinearGradient(rx - 10, 0, rx + 10, 0);
      rGrad.addColorStop(0, `rgba(${trackRough},${trackRough},${trackRough},0)`);
      rGrad.addColorStop(0.5, `rgba(${trackRough},${trackRough},${trackRough},0.9)`);
      rGrad.addColorStop(1, `rgba(${trackRough},${trackRough},${trackRough},0)`);
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(rx - 10, 0, 20, 512);
    }
  }

  // Fine asphalt grain (fast, crisp micro-texture)
  const rand = makeSeededRand(map.id.charCodeAt(0) * 1337 + 42);
  for (let i = 0; i < 8500; i++) {
    const x = roadLeft + rand() * roadW;
    const y = rand() * height;
    ctx.fillStyle = rand() > 0.48 ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.11)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Wet reflection streaks on night/alpine roads
  if (map.asphaltWetness > 0.2) {
    const count = map.isNight ? 18 : 7;
    for (let i = 0; i < count; i++) {
      const px = (roadLeft + rand() * roadW) * 0.5;
      const py = rand() * 512;
      const rw = 10 + rand() * 20;
      const rh = 30 + rand() * 80;
      const pGrad = rCtx.createRadialGradient(px, py, 2, px, py, Math.max(rw, rh));
      pGrad.addColorStop(0, 'rgba(16,16,16,0.88)');
      pGrad.addColorStop(1, 'rgba(16,16,16,0)');
      rCtx.fillStyle = pGrad;
      rCtx.beginPath();
      rCtx.ellipse(px, py, rw, rh, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Subtle asphalt tar expansion seams
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(roadLeft, 256, roadW, 3);
  ctx.fillRect(roadLeft, 768, roadW, 3);

  // Outer rumble strips + crisp edge curbs
  for (let y = 0; y < height; y += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(roadLeft - 8, y, 6, 20);
    ctx.fillRect(roadRight + 2, y, 6, 20);
    ctx.fillStyle = y % 128 === 0 ? '#d8dde6' : map.isNight ? '#991b1b' : '#c0392b';
    ctx.fillRect(roadLeft - 14, y, 6, 64);
    ctx.fillRect(roadRight + 8, y, 6, 64);
  }

  // Solid outer white/amber edge lines
  ctx.fillStyle = map.stripeColor;
  ctx.fillRect(roadLeft + 5, 0, 7, height);
  ctx.fillRect(roadRight - 12, 0, 7, height);

  // Interior lane dividers + reflective cat's eyes
  for (let i = 1; i <= 3; i++) {
    const x = roadLeft + i * laneW;
    if (trafficMode === 'two-way' && i === 2) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x - 7, 0, 5, height);
      ctx.fillRect(x + 2, 0, 5, height);
      ctx.fillStyle = '#fef08a';
      for (let y = 48; y < height; y += 128) {
        ctx.fillRect(x - 2, y, 4, 8);
      }
    } else {
      ctx.fillStyle = map.stripeColor;
      for (let y = 24; y < height; y += 170) {
        ctx.fillRect(x - 3, y, 6, 86);
      }
      ctx.fillStyle = map.isNight ? '#e0f2fe' : 'rgba(255,255,255,0.8)';
      for (let y = 132; y < height; y += 170) {
        ctx.fillRect(x - 2, y, 4, 7);
      }
    }
  }

  // Painted directional highway arrows (periodic visual speed reference!)
  const drawArrow = (cx: number, cy: number, flip: boolean) => {
    ctx.save();
    ctx.translate(cx, cy);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = map.isNight ? 'rgba(226,232,240,0.22)' : 'rgba(255,255,255,0.26)';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(13, -10);
    ctx.lineTo(5, -10);
    ctx.lineTo(5, 24);
    ctx.lineTo(-5, 24);
    ctx.lineTo(-5, -10);
    ctx.lineTo(-13, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  for (let lane = 0; lane < 4; lane++) {
    const cx = roadLeft + (lane + 0.5) * laneW;
    const isOncoming = trafficMode === 'two-way' && lane < 2;
    drawArrow(cx, 512, isOncoming);
  }

  const mapTex = new THREE.CanvasTexture(canvas);
  mapTex.wrapS = THREE.ClampToEdgeWrapping;
  mapTex.wrapT = THREE.RepeatWrapping;
  mapTex.repeat.set(1, 18);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = maxAnisotropy;

  const roughTex = new THREE.CanvasTexture(rCanvas);
  roughTex.wrapS = THREE.ClampToEdgeWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(1, 18);
  roughTex.anisotropy = maxAnisotropy;

  return { mapTex, roughTex };
}

export function createGroundTexture(map: MapSpec, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = map.groundColor;
  ctx.fillRect(0, 0, size, size);

  const rand = makeSeededRand(map.id.charCodeAt(1) * 991 + 7);
  if (map.id === 'coastal') {
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,248,225,0.16)' : 'rgba(130,104,68,0.14)';
      ctx.fillRect(rand() * size, rand() * size, 3, 2);
    }
  } else if (map.id === 'canyon') {
    for (let y = 0; y < size; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(92,42,24,0.18)' : 'rgba(244,180,120,0.1)';
      ctx.fillRect(0, y, size, 8);
    }
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,210,165,0.12)' : 'rgba(68,28,16,0.18)';
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  } else if (map.id === 'alpine') {
    for (let i = 0; i < 2800; i++) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(26,52,32,0.28)' : 'rgba(120,152,110,0.18)';
      ctx.fillRect(rand() * size, rand() * size, 3, 3);
    }
  } else {
    ctx.strokeStyle = 'rgba(148,163,184,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createOceanTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#1e8ab8');
  grad.addColorStop(0.28, '#0f6c9a');
  grad.addColorStop(1, '#083a66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rand = makeSeededRand(4049);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = rand() > 0.35 ? 'rgba(225,248,255,0.2)' : 'rgba(255,255,255,0.3)';
    ctx.fillRect(rand() * size, rand() * size, 12 + rand() * 34, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSkyTexture(map: MapSpec): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, map.skyTop);
  grad.addColorStop(0.36, map.skyMid);
  grad.addColorStop(0.5, map.skyHorizon);
  grad.addColorStop(0.56, map.fogColor);
  grad.addColorStop(1, map.fogColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(map.id.charCodeAt(2) * 313 + 17);

  if (map.isNight) {
    // Crisp starfield
    for (let i = 0; i < 360; i++) {
      const x = rand() * w;
      const y = rand() * 215;
      const r = rand() < 0.85 ? 1 : 1.8;
      ctx.fillStyle = `rgba(226,238,255,${0.25 + rand() * 0.65})`;
      ctx.fillRect(x, y, r, r);
    }
    // Atmospheric blue/amber city glow band
    const glow = ctx.createLinearGradient(0, 195, 0, 265);
    glow.addColorStop(0, 'rgba(37,99,235,0)');
    glow.addColorStop(1, 'rgba(56,130,246,0.38)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 195, w, 70);
  } else {
    // Sun halo bloom baked into sky dome
    const sunX = map.id === 'canyon' ? w * 0.42 : w * 0.56;
    const sunY = map.id === 'canyon' ? 218 : 165;
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 170);
    halo.addColorStop(0, 'rgba(255,250,225,0.85)');
    halo.addColorStop(0.22, map.id === 'canyon' ? 'rgba(255,180,100,0.45)' : 'rgba(255,244,210,0.32)');
    halo.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 170, 0, Math.PI * 2);
    ctx.fill();

    // Soft sculpted cloud bands
    for (let i = 0; i < 42; i++) {
      const cx = rand() * w;
      const cy = 62 + rand() * 140;
      const cw = 70 + rand() * 165;
      const ch = 10 + rand() * 20;
      const cGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.5);
      const tint = map.id === 'canyon' ? '255,205,155' : '255,255,255';
      cGrad.addColorStop(0, `rgba(${tint},${map.id === 'canyon' ? 0.3 : 0.42})`);
      cGrad.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, ch, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Painted layered distant mountain/skyline silhouette directly on horizon (ZERO draw call cost!)
  const horizonY = 256;
  const drawRange = (color: string, maxH: number, freq: number, phase: number, sharp: boolean) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 18);
    for (let x = 0; x <= w; x += sharp ? 18 : 16) {
      const t = (x / w) * Math.PI * 2 * freq + phase;
      const wave =
        Math.sin(t) * 0.45 +
        Math.sin(t * 2.1 + 1.3) * 0.3 +
        Math.cos(t * 4.2 + 0.5) * 0.25;
      const y = horizonY - Math.max(4, (wave * 0.5 + 0.5) * maxH);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, horizonY + 18);
    ctx.closePath();
    ctx.fill();
  };

  if (map.id === 'coastal') {
    drawRange('#4c87b5', 42, 4, 0.2, false);
    drawRange('#366b96', 24, 7, 1.8, false);
  } else if (map.id === 'canyon') {
    // Layered flat-top mesas
    ctx.fillStyle = '#8b3f35';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 16);
    for (let x = 0; x <= w; x += 28) {
      const step = Math.sin((x / w) * Math.PI * 10 + 0.8);
      const mesa = step > 0.25 ? 46 : step > -0.2 ? 22 : 10;
      ctx.lineTo(x, horizonY - mesa);
    }
    ctx.lineTo(w, horizonY + 16);
    ctx.closePath();
    ctx.fill();
    drawRange('#632a22', 20, 6, 2.2, true);
  } else if (map.id === 'alpine') {
    drawRange('#7c93ad', 68, 5, 0.7, true);
    drawRange('#4a6278', 40, 8, 2.4, true);
  } else {
    // Distant illuminated metro skyline silhouette
    ctx.fillStyle = '#09101f';
    for (let x = 0; x < w; x += 14) {
      const bh = 16 + rand() * 58;
      const bw = 10 + rand() * 14;
      ctx.fillRect(x, horizonY - bh, bw, bh + 18);
      // Tiny glowing window pinpricks on distant towers
      for (let wy = horizonY - bh + 6; wy < horizonY - 4; wy += 6) {
        if (rand() < 0.35) {
          ctx.fillStyle = rand() > 0.3 ? 'rgba(253,230,138,0.5)' : 'rgba(125,211,252,0.55)';
          ctx.fillRect(x + 2 + rand() * (bw - 5), wy, 2, 2);
          ctx.fillStyle = '#09101f';
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingFacadeTexture(variant: number, isNight: boolean, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bases = isNight ? ['#0c1220', '#11192a', '#0f1626'] : ['#475569', '#64748b', '#52525b'];
  ctx.fillStyle = bases[variant % bases.length];
  ctx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(901 + variant * 173);
  const cols = 6 + (variant % 2) * 2;
  const rows = 18;
  const cellW = w / cols;
  const cellH = h / rows;

  const litPalette = ['#fef08a', '#bae6fd', '#fde68a', '#e0f2fe', '#fed7aa'];
  for (let r = 1; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + 3;
      const y = r * cellH + 3;
      const ww = cellW - 6;
      const wh = cellH - 6;
      if (isNight && rand() < 0.36) {
        ctx.fillStyle = litPalette[Math.floor(rand() * litPalette.length)];
        ctx.globalAlpha = 0.6 + rand() * 0.4;
        ctx.fillRect(x, y, ww, wh);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = isNight ? '#1b263c' : '#94a3b8';
        ctx.fillRect(x, y, ww, wh);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGantrySignTexture(label: string, distanceText: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d5e3a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 52);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 24px "Chakra Petch", sans-serif';
  ctx.fillText(distanceText, 256, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.44)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

export function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(w / 2, h, 4, w / 2, h * 0.45, h * 0.85);
  grad.addColorStop(0, 'rgba(255,248,220,0.52)');
  grad.addColorStop(0.45, 'rgba(220,238,255,0.2)');
  grad.addColorStop(1, 'rgba(220,238,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h);
  ctx.lineTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w * 0.64, h);
  ctx.closePath();
  ctx.fill();

  return new THREE.CanvasTexture(canvas);
}

export function createCockpitDashTexture(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, texture };
}

export function drawCockpitDash(
  ctx: CanvasRenderingContext2D,
  speedKmh: number,
  rpmRatio: number,
  gear: number,
  distanceKm: number,
  accentHex: string,
  isNight: boolean,
  isBraking: boolean,
  steerDir: number
): void {
  const w = 384;
  const h = 192;

  ctx.fillStyle = isNight ? '#04070d' : '#090e16';
  ctx.fillRect(0, 0, w, h);

  // RPM segmented bar across top
  const segments = 20;
  const startX = 20;
  const stepW = (w - 40) / segments;
  for (let i = 0; i < segments; i++) {
    const t = i / (segments - 1);
    const active = rpmRatio >= t;
    const x = startX + i * stepW;
    const curveY = Math.pow(Math.abs(t - 0.5) * 2, 1.8) * 14;
    const segH = 16 + t * 10;
    const y = 22 + curveY;
    ctx.fillStyle = active
      ? t > 0.86
        ? '#ef4444'
        : t > 0.68
        ? '#f59e0b'
        : accentHex
      : 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, stepW - 3, segH);
  }

  // Turn arrows
  ctx.font = '700 20px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = steerDir < -0.25 ? '#22c55e' : 'rgba(255,255,255,0.12)';
  ctx.fillText('◀', 32, 92);
  ctx.fillStyle = steerDir > 0.25 ? '#22c55e' : 'rgba(255,255,255,0.12)';
  ctx.fillText('▶', w - 32, 92);

  // Crisp speed readout
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 84px "Chakra Petch", monospace';
  ctx.fillText(String(Math.round(speedKmh)).padStart(3, ' '), w / 2 - 14, 108);

  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.font = '600 15px "Chakra Petch", sans-serif';
  ctx.fillText('KM/H', w / 2 - 14, 152);

  // Gear box
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(278, 72, 66, 78);
  ctx.strokeStyle = rpmRatio > 0.88 ? '#ef4444' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(278, 72, 66, 78);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '600 11px "Chakra Petch", sans-serif';
  ctx.fillText('GEAR', 311, 86);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 42px "Chakra Petch", sans-serif';
  ctx.fillText(String(gear), 311, 120);

  // Odometer
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '600 11px "Chakra Petch", sans-serif';
  ctx.fillText('TRIP', 22, 162);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 17px "Chakra Petch", monospace';
  ctx.fillText(distanceKm.toFixed(2), 22, 179);

  // Brake indicator
  ctx.textAlign = 'right';
  ctx.fillStyle = isBraking ? '#ef4444' : 'rgba(255,255,255,0.18)';
  ctx.font = '700 14px "Chakra Petch", sans-serif';
  ctx.fillText('BRK', w - 22, 175);
}

export function createShowroomFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#12161e';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
