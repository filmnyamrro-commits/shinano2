import * as THREE from 'three';
import { EnvironmentId, JerseyPattern } from '../types/game';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 2048;
  const logical = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean, smooth stylized arcade tarmac base
  ctx.fillStyle = '#3b475c';
  ctx.fillRect(0, 0, size, size);

  // Subtle clean arcade stipple (no gritty dirt, cracks, oil streaks, or rubber marbles)
  const imgData = ctx.getImageData(0, 0, size, size);
  const buf = imgData.data;
  let s = 4041 >>> 0;
  for (let i = 0; i < buf.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const r = (s >>> 24) & 0xff;
    const delta = r < 40 ? 4 : r > 220 ? -4 : 0;
    buf[i] = 59 + delta;
    buf[i + 1] = 71 + delta;
    buf[i + 2] = 92 + delta;
    buf[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  // Scale 2x for crisp 2K vector arcade track markings
  ctx.save();
  ctx.scale(2, 2);

  // Clean stylized shoulder stripes
  ctx.fillStyle = '#313c4f';
  ctx.fillRect(0, 0, 44, logical);
  ctx.fillRect(980, 0, 44, logical);

  // Crisp, bright white track boundary lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(46, 0, 26, logical);
  ctx.fillRect(952, 0, 26, logical);

  // Clean center dashed lane line
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(500, 48, 24, 352);
  ctx.fillRect(500, 560, 24, 352);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createAsphaltBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  const buf = imgData.data;
  let s = 8123 >>> 0;
  for (let i = 0; i < buf.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = 78 + ((s >>> 24) % 116);
    buf[i] = v;
    buf[i + 1] = v;
    buf[i + 2] = v;
    buf[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  ctx.fillStyle = 'rgba(138,138,138,0.28)';
  ctx.fillRect(124, 0, 88, size);
  ctx.fillRect(300, 0, 88, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createAsphaltNormalTexture(maxAnisotropy: number): THREE.DataTexture {
  const size = 512;
  const heights = new Float32Array(size * size);
  const rand = seededRand(9921);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const u = x / size;
      // Smoother polished rubber bands along tire tracks
      const trackSmooth =
        Math.exp(-Math.pow((u - 0.32) / 0.08, 2)) +
        Math.exp(-Math.pow((u - 0.68) / 0.08, 2));
      const amp = 1.0 - 0.52 * Math.min(1, trackSmooth);
      heights[idx] = (rand() - 0.5) * amp;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 2.8;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const out = (y * size + x) * 4;
      data[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[out + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      data[out + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createAsphaltRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(5412);

  // High roughness base (rough aggregate ~0.84)
  ctx.fillStyle = '#d6d6d6';
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.scale(2, 2);
  // Slightly smoother polished racing lines (creates realistic grazing specular sheen)
  const drawBand = (cx: number, w: number) => {
    const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
    g.addColorStop(0, 'rgba(135,135,135,0)');
    g.addColorStop(0.5, 'rgba(122,122,122,0.72)');
    g.addColorStop(1, 'rgba(135,135,135,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - w / 2, 0, w, 256);
  };
  drawBand(82, 48);
  drawBand(174, 48);

  for (let i = 0; i < 8500; i++) {
    const v = 175 + Math.floor(rand() * 65);
    ctx.fillStyle = `rgba(${v},${v},${v},0.4)`;
    ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createCarbonWeaveTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#222938';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const diag = ((x / cell) + (y / cell)) % 2 === 0;
      ctx.fillStyle = diag ? '#283142' : '#1e2533';
      ctx.fillRect(x, y, cell, cell);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 12);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createCarbonWeaveNormalTexture(maxAnisotropy = 8): THREE.DataTexture {
  const size = 256;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 2x2 twill carbon weave height field
      const tx = (x % 16) / 16;
      const ty = (y % 16) / 16;
      const shift = Math.floor(y / 16) % 2;
      const isWarp = (Math.floor(x / 16) + shift) % 2 === 0;
      const ridge = isWarp
        ? Math.sin(tx * Math.PI) * 0.85
        : Math.sin(ty * Math.PI) * 0.85;
      heights[y * size + x] = ridge;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const out = (y * size + x) * 4;
      data[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[out + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      data[out + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createTireNormalTexture(maxAnisotropy = 8): THREE.DataTexture {
  const size = 256;
  const heights = new Float32Array(size * size);
  const rand = seededRand(6173);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Micro-rubber grain + subtle circumferential mold rib
      const moldLine = x === 127 || x === 128 ? -0.35 : 0;
      heights[y * size + x] = (rand() - 0.5) * 0.45 + moldLine;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 1.9;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const out = (y * size + x) * 4;
      data[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[out + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      data[out + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createTireRoughnessTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(6174);

  // Satin scrubbed center tread vs matte sidewall
  const g = ctx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0, '#e8e8e8');
  g.addColorStop(0.25, '#c4c4c4');
  g.addColorStop(0.5, '#b0b0b0');
  g.addColorStop(0.75, '#c4c4c4');
  g.addColorStop(1, '#e8e8e8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const v = 155 + Math.floor(rand() * 85);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createBrakeDiscTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);
  const cx = 128;
  const cy = 128;

  ctx.fillStyle = '#4b515c';
  ctx.fillRect(0, 0, 256, 256);

  // Concentric brushed machining grooves
  for (let r = 36; r < 122; r += 3) {
    ctx.strokeStyle = r % 6 === 0 ? 'rgba(210, 220, 232, 0.25)' : 'rgba(28, 32, 38, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cross-drilled ventilation holes in spiral pattern
  ctx.fillStyle = '#181b20';
  const rings = [52, 70, 88, 106];
  for (let i = 0; i < 18; i++) {
    const baseAngle = (i / 18) * Math.PI * 2;
    rings.forEach((rad, rIdx) => {
      const a = baseAngle + rIdx * 0.12;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 3.1, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createFabricNormalTexture(maxAnisotropy = 4): THREE.DataTexture {
  const size = 64;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] =
        Math.sin((x / 4) * Math.PI * 2) * 0.45 + Math.cos((y / 4) * Math.PI * 2) * 0.45;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 1.4;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const out = (y * size + x) * 4;
      data[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[out + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      data[out + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createCurbNormalTexture(maxAnisotropy = 4): THREE.DataTexture {
  const size = 128;
  const heights = new Float32Array(size * size);
  const rand = seededRand(2901);
  for (let y = 0; y < size; y++) {
    const rib = Math.sin((y / size) * Math.PI * 16) * 0.75;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const bevel = Math.sin(u * Math.PI) * 0.35;
      heights[y * size + x] = rib + bevel + (rand() - 0.5) * 0.14;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const out = (y * size + x) * 4;
      data[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[out + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      data[out + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createF1DashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, 256, 128);

  // Top RPM shift LED bar (green -> red -> purple)
  const ledColors = [
    '#22c55e', '#22c55e', '#22c55e', '#22c55e',
    '#ef4444', '#ef4444', '#ef4444', '#ef4444',
    '#a855f7', '#a855f7', '#a855f7', '#a855f7',
  ];
  ledColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(22 + i * 19, 16, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Telemetry LCD panel frame
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(14, 30, 228, 86);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 30, 228, 86);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('8', 128, 68);

  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('ERS 100% · DRS', 128, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createWaterNormalTexture(maxAnisotropy = 4): THREE.DataTexture {
  const size = 256;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      // Multi-directional overlapping capillary & wind waves (seamless tile)
      const h =
        Math.sin(u * 4 + v * 3) * 0.42 +
        Math.cos(u * 7 - v * 5) * 0.28 +
        Math.sin(u * 11 + v * 9) * 0.16 +
        Math.cos(u * 15 - v * 13) * 0.1;
      heights[y * size + x] = h;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 1.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const out = (y * size + x) * 4;
      data[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[out + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      data[out + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createWaterCourseTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(8181);

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#0284c7');
  grad.addColorStop(0.5, '#0ea5e9');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle translucent wave foam flecks & ripples
  for (let i = 0; i < 180; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 10 + rand() * 26;
    const h = 2 + rand() * 4;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(224, 242, 254, 0.24)' : 'rgba(3, 105, 161, 0.25)';
    ctx.fillRect(x, y, w, h);
  }

  // Crisp bright regatta course boundary wakes & center lane dash
  ctx.fillStyle = 'rgba(240, 249, 255, 0.72)';
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(490, 0, 8, 512);

  ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(252, y + 10, 8, 36);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createGroundTexture(envId: EnvironmentId, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(3000 + envId.length * 97);

  ctx.save();
  ctx.scale(2, 2);

  const palettes: Record<EnvironmentId, { base: string; a: string; b: string }> = {
    city: { base: '#5b6678', a: '#4f5a6b', b: '#697589' },
    mountain: { base: '#6f8069', a: '#5e6f58', b: '#83947c' },
    forest: { base: '#2f7036', a: '#255c2b', b: '#3d8744' },
    countryside: { base: '#42a84b', a: '#35943e', b: '#57bd5d' },
    stadium: { base: '#2c8a47', a: '#24753c', b: '#38a357' },
    desert: { base: '#ea914d', a: '#d97d3b', b: '#f5a664' },
    coastal: { base: '#79b85c', a: '#e6c98a', b: '#5fa346' },
    ocean: { base: '#0369a1', a: '#0284c7', b: '#0ea5e9' },
    snow: { base: '#eff7ff', a: '#d6eafc', b: '#ffffff' },
    night: { base: '#23324d', a: '#1b273d', b: '#2f4163' },
    storm: { base: '#141e2e', a: '#0f1726', b: '#1e2c42' },
  };

  const p = palettes[envId];
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, 512, 512);

  if (envId === 'city' || envId === 'night') {
    ctx.strokeStyle = envId === 'night' ? 'rgba(96, 165, 250, 0.28)' : 'rgba(226, 232, 240, 0.18)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  } else if (envId === 'stadium' || envId === 'countryside') {
    ctx.fillStyle = p.a;
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(0, y, 512, 32);
    }
  } else if (envId === 'desert') {
    ctx.fillStyle = 'rgba(253, 186, 116, 0.35)';
    for (let y = 0; y < 512; y += 56) {
      ctx.fillRect(0, y, 512, 22);
    }
  } else if (envId === 'snow') {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.32)';
    for (let y = 0; y < 512; y += 48) {
      ctx.fillRect(0, y, 512, 16);
    }
  }

  // Light clean arcade pattern accents (minimal noise)
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rand() > 0.5 ? p.a : p.b;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(rand() * 512, rand() * 512, 4, 4);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(90, 90);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createGroundNormalTexture(envId: EnvironmentId, maxAnisotropy: number): THREE.DataTexture {
  const size = 256;
  const heights = new Float32Array(size * size);
  const rand = seededRand(7100 + envId.length * 53);

  const isRidged = envId === 'desert' || envId === 'snow';
  const isPaved = envId === 'city' || envId === 'night' || envId === 'storm';

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = (rand() - 0.5) * 0.45;
      if (isRidged) {
        h += Math.sin((y / size) * Math.PI * 12 + Math.sin((x / size) * Math.PI * 4) * 1.4) * 0.5;
      } else if (isPaved) {
        const seam = x % 32 === 0 || y % 32 === 0 ? -0.8 : 0;
        h = h * 0.25 + seam;
      } else {
        h += Math.sin((x / size) * Math.PI * 8) * Math.cos((y / size) * Math.PI * 8) * 0.3;
      }
      heights[y * size + x] = h;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 1.8;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const out = (y * size + x) * 4;
      data[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[out + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      data[out + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createBuildingTexture(seed: number, nightMode = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);

  const tones = nightMode
    ? ['#1e293b', '#26354d', '#1d2d44', '#223047']
    : ['#475569', '#52627a', '#5b6d87', '#64748b'];
  ctx.fillStyle = tones[seed % tones.length];
  ctx.fillRect(0, 0, 256, 512);

  const cols = 5;
  const rows = 12;
  const padX = 12;
  const padY = 12;
  const w = (256 - padX * (cols + 1)) / cols;
  const h = (512 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    const wy = padY + r * (h + padY);
    for (let c = 0; c < cols; c++) {
      const wx = padX + c * (w + padX);
      const lit = ((r * 7 + c * 13 + seed) % (nightMode ? 3 : 4)) !== 0;
      if (nightMode) {
        const cyanWindow = (r + c) % 3 === 0;
        ctx.fillStyle = lit ? (cyanWindow ? '#38bdf8' : '#fde047') : '#0f172a';
      } else {
        ctx.fillStyle = lit ? '#93c5fd' : '#334155';
      }
      ctx.fillRect(wx, wy, w, h);
    }
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createJerseyTexture(params: {
  primary: string;
  secondary: string;
  accent: string;
  pattern: JerseyPattern;
  clubCode: string;
  raceNumber?: string;
  maxAnisotropy?: number;
}): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);

  // Base primary fill
  ctx.fillStyle = params.primary;
  ctx.fillRect(0, 0, 512, 512);

  // Pattern styling
  ctx.fillStyle = params.secondary;
  if (params.pattern === 'stripes') {
    for (let x = 0; x < 512; x += 64) {
      ctx.fillRect(x, 0, 32, 512);
    }
  } else if (params.pattern === 'hoops') {
    for (let y = 0; y < 512; y += 72) {
      ctx.fillRect(0, y, 512, 34);
    }
  } else if (params.pattern === 'halves') {
    ctx.fillRect(256, 0, 256, 512);
  } else if (params.pattern === 'sash') {
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(-Math.PI / 5);
    ctx.fillRect(-420, -45, 840, 90);
    ctx.restore();
  } else if (params.pattern === 'chevron') {
    ctx.fillRect(0, 160, 512, 95);
    ctx.fillStyle = params.accent;
    ctx.fillRect(0, 152, 512, 10);
    ctx.fillRect(0, 255, 512, 10);
  } else {
    ctx.fillStyle = params.secondary;
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillRect(0, 455, 512, 57);
  }

  // Subtle fabric micro-weave shading
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let y = 0; y < 512; y += 4) {
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  for (let x = 0; x < 512; x += 8) {
    ctx.fillRect(x, 0, 2, 512);
  }

  // Accent collar, seam lines & trim
  ctx.fillStyle = params.accent;
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 488, 512, 24);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.fillRect(110, 0, 4, 512);
  ctx.fillRect(398, 0, 4, 512);

  // Back of jersey race number plate
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fillRect(196, 275, 120, 110);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(196, 275, 120, 110);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(params.raceNumber ?? '10', 256, 330);

  // Club short code header above number
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(186, 224, 140, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(params.clubCode.slice(0, 4), 256, 244);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = params.maxAnisotropy ?? 8;
  texture.needsUpdate = true;
  return texture;
}

export function createFinishBannerTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);

  const sq = 32;
  for (let y = 0; y < 256; y += sq) {
    for (let x = 0; x < 1024; x += sq) {
      const dark = ((x / sq) + (y / sq)) % 2 === 0;
      ctx.fillStyle = dark ? '#0f172a' : '#f8fafc';
      ctx.fillRect(x, y, sq, sq);
    }
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(140, 48, 744, 160);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(140, 48, 744, 160);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH LINE', 512, 108);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('Y4 SHINANO · GRAND PRIX', 512, 164);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createDistanceBannerTexture(label: string, maxAnisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 116, 512, 12);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.64)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function createSkyDomeTexture(
  envId: EnvironmentId,
  skyColor: string,
  fogColor: string
): THREE.CanvasTexture {
  // Panoramic stylized arcade sky dome (2048 x 1024)
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(2025 + envId.length * 17);

  ctx.save();
  ctx.scale(2, 2);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (envId === 'storm') {
    grad.addColorStop(0, '#040812');
    grad.addColorStop(0.36, skyColor);
    grad.addColorStop(0.56, fogColor);
    grad.addColorStop(1, fogColor);
  } else if (envId === 'night') {
    grad.addColorStop(0, '#0b1630');
    grad.addColorStop(0.38, skyColor);
    grad.addColorStop(0.54, fogColor);
    grad.addColorStop(1, fogColor);
  } else if (envId === 'stadium') {
    grad.addColorStop(0, '#17294d');
    grad.addColorStop(0.35, skyColor);
    grad.addColorStop(0.54, fogColor);
    grad.addColorStop(1, fogColor);
  } else if (envId === 'desert') {
    grad.addColorStop(0, '#7c5c82');
    grad.addColorStop(0.28, skyColor);
    grad.addColorStop(0.53, fogColor);
    grad.addColorStop(1, fogColor);
  } else {
    grad.addColorStop(0, '#2584d8');
    grad.addColorStop(0.3, skyColor);
    grad.addColorStop(0.52, fogColor);
    grad.addColorStop(1, fogColor);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (envId === 'storm') {
    // Brooding storm thunderclouds with subtle electric underglow
    for (let c = 0; c < 46; c++) {
      const cx = rand() * 1024;
      const cy = 58 + rand() * 155;
      const w = 48 + rand() * 68;
      const h = 16 + rand() * 16;
      const lit = rand() > 0.72;
      ctx.fillStyle = lit ? 'rgba(56, 82, 122, 0.72)' : 'rgba(13, 21, 36, 0.88)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - w * 0.45, cy + 4, w * 0.62, h * 0.82, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.45, cy + 5, w * 0.58, h * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (envId === 'night' || envId === 'stadium') {
    for (let i = 0; i < 320; i++) {
      const x = rand() * 1024;
      const y = rand() * 215;
      const alpha = 0.35 + rand() * 0.65;
      const r = rand() > 0.8 ? 1.5 : 0.85;
      ctx.fillStyle = `rgba(240, 249, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (envId === 'night') {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.95)';
      ctx.beginPath();
      ctx.arc(740, 136, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Crisp bright stylized sun disc
    const sunX = 680;
    const sunY = 170;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 130);
    sunHalo.addColorStop(0, 'rgba(255, 252, 220, 0.95)');
    sunHalo.addColorStop(0.35, 'rgba(255, 244, 179, 0.42)');
    sunHalo.addColorStop(1, 'rgba(255, 244, 179, 0)');
    ctx.fillStyle = sunHalo;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);

    // Clean puffy white stylized arcade clouds
    for (let c = 0; c < 34; c++) {
      const cx = rand() * 1024;
      const cy = 80 + rand() * 135;
      const w = 36 + rand() * 44;
      const h = 13 + rand() * 12;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - w * 0.42, cy + 3, w * 0.56, h * 0.78, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.44, cy + 4, w * 0.52, h * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function createRiderTagTexture(
  shortCode: string,
  primaryColor: string,
  secondaryColor: string,
  raceNumber: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);

  ctx.clearRect(0, 0, 256, 72);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(8, 8, 240, 56);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, 240, 56);

  ctx.fillStyle = primaryColor;
  ctx.fillRect(10, 10, 14, 26);
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(10, 36, 14, 26);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortCode.slice(0, 4), 36, 37);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`#${raceNumber}`, 236, 37);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createCaseOhTagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 168;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);

  ctx.clearRect(0, 0, 320, 84);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.fillRect(6, 6, 308, 72);
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 308, 72);

  ctx.fillStyle = '#ea580c';
  ctx.fillRect(10, 10, 14, 64);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CASEOH', 170, 30);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('SUPERFAN', 170, 58);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createCaseOhSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(2, 2);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 244, 148);

  ctx.fillStyle = '#1d4ed8';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CASEOH', 128, 48);

  ctx.fillStyle = '#ea580c';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('#1 FAN!!', 128, 92);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('SEND IT!!', 128, 128);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

