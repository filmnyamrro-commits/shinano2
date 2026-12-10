import * as THREE from 'three';
import { EnvironmentId } from '../types/game';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  r: number;
  g: number;
  b: number;
}

interface PuffParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  r: number;
  g: number;
  b: number;
}

interface RingPulse {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  r: number;
  g: number;
  b: number;
}

interface ConfettiPiece {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

interface AmbientMote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  phase: number;
}

export class RaceEffects {
  public readonly group = new THREE.Group();

  private sparkMesh: THREE.InstancedMesh;
  private sparks: SparkParticle[] = [];
  private sparkCursor = 0;

  private puffMesh: THREE.InstancedMesh;
  private puffs: PuffParticle[] = [];
  private puffCursor = 0;

  private ringMesh: THREE.InstancedMesh;
  private rings: RingPulse[] = [];
  private ringCursor = 0;

  private confettiMesh: THREE.InstancedMesh;
  private confetti: ConfettiPiece[] = [];
  private confettiCursor = 0;

  private ambientMesh: THREE.InstancedMesh;
  private ambients: AmbientMote[] = [];

  private rainMesh: THREE.InstancedMesh;
  private raindrops: { x: number; y: number; z: number; speed: number; len: number }[] = [];

  private envId: EnvironmentId = 'city';

  private disposables: { dispose: () => void }[] = [];

  constructor(initialEnvId: EnvironmentId) {
    // 1. High-energy Sparks & Titanium Skid Embers
    const sparkCount = 140;
    const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.34);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(sparkCount * 3),
      3
    );
    for (let i = 0; i < sparkCount; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        r: 1,
        g: 0.8,
        b: 0.3,
      });
      this.hideInstance(this.sparkMesh, i);
    }
    this.group.add(this.sparkMesh);
    this.disposables.push(sparkGeo, sparkMat);

    // 2. Tire Smoke / Water Splash / Dust Puffs
    const puffCount = 96;
    const puffGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(puffCount * 3),
      3
    );
    for (let i = 0; i < puffCount; i++) {
      this.puffs.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.4,
        endScale: 1.4,
        r: 0.85,
        g: 0.9,
        b: 0.95,
      });
      this.hideInstance(this.puffMesh, i);
    }
    this.group.add(this.puffMesh);
    this.disposables.push(puffGeo, puffMat);

    // 3. Speed Shockwave Rings (Turbo Boost / ERS / Ramp Launch / Meteor Cancel)
    const ringCount = 20;
    const ringGeo = new THREE.TorusGeometry(0.82, 0.045, 8, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, ringCount);
    this.ringMesh.frustumCulled = false;
    this.ringMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(ringCount * 3),
      3
    );
    for (let i = 0; i < ringCount; i++) {
      this.rings.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        startScale: 0.5,
        endScale: 2.2,
        r: 0.22,
        g: 0.74,
        b: 0.97,
      });
      this.hideInstance(this.ringMesh, i);
    }
    this.group.add(this.ringMesh);
    this.disposables.push(ringGeo, ringMat);

    // 4. Finish Line Confetti Cannon
    const confettiCount = 160;
    const confettiGeo = new THREE.PlaneGeometry(0.18, 0.1);
    const confettiMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    this.confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
    this.confettiMesh.frustumCulled = false;
    this.confettiMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(confettiCount * 3),
      3
    );
    for (let i = 0; i < confettiCount; i++) {
      this.confetti.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        life: 0,
        maxLife: 3,
        r: 1,
        g: 0.85,
        b: 0.2,
      });
      this.hideInstance(this.confettiMesh, i);
    }
    this.group.add(this.confettiMesh);
    this.disposables.push(confettiGeo, confettiMat);

    // 5. Atmospheric Biome Motes (snowflakes, neon embers, desert dust, forest pollen)
    const ambientCount = 84;
    const ambientGeo = new THREE.OctahedronGeometry(0.065, 0);
    const ambientMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.ambientMesh = new THREE.InstancedMesh(ambientGeo, ambientMat, ambientCount);
    this.ambientMesh.frustumCulled = false;
    this.ambientMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(ambientCount * 3),
      3
    );
    for (let i = 0; i < ambientCount; i++) {
      this.ambients.push({
        x: (Math.random() - 0.5) * 24,
        y: 0.5 + Math.random() * 8,
        z: (Math.random() - 0.5) * 28,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -0.6 - Math.random() * 1.1,
        vz: (Math.random() - 0.5) * 0.8,
        scale: 0.55 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.group.add(this.ambientMesh);
    this.disposables.push(ambientGeo, ambientMat);

    // 6. Slanted High-Speed 3D Rain Streaks (active in 'storm' environment)
    const rainCount = 260;
    const rainGeo = new THREE.BoxGeometry(0.022, 0.95, 0.022);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xcfe8ff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    for (let i = 0; i < rainCount; i++) {
      this.raindrops.push({
        x: (Math.random() - 0.5) * 32,
        y: Math.random() * 14,
        z: (Math.random() - 0.5) * 38,
        speed: 22 + Math.random() * 10,
        len: 0.75 + Math.random() * 0.75,
      });
    }
    this.group.add(this.rainMesh);
    this.disposables.push(rainGeo, rainMat);

    this.setEnvironment(initialEnvId);
  }

  private hideInstance(mesh: THREE.InstancedMesh, index: number): void {
    _dummy.position.set(0, -999, 0);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(0.0001, 0.0001, 0.0001);
    _dummy.updateMatrix();
    mesh.setMatrixAt(index, _dummy.matrix);
  }

  public setEnvironment(envId: EnvironmentId): void {
    this.envId = envId;
    this.rainMesh.visible = envId === 'storm';
    const mat = this.ambientMesh.material as THREE.MeshBasicMaterial;
    mat.opacity =
      envId === 'snow'
        ? 0.82
        : envId === 'storm'
          ? 0.42
          : envId === 'night'
            ? 0.72
            : envId === 'desert'
              ? 0.45
              : 0.36;

    for (let i = 0; i < this.ambients.length; i++) {
      const m = this.ambients[i];
      if (envId === 'snow') {
        _color.setHex(i % 3 === 0 ? 0xe0f2fe : 0xffffff);
        m.vy = -1.6 - Math.random() * 1.4;
        m.scale = 0.75 + Math.random() * 0.95;
      } else if (envId === 'storm') {
        _color.setHex(i % 2 === 0 ? 0x93c5fd : 0xe0f2fe);
        m.vy = -2.8 - Math.random() * 2.2;
        m.scale = 0.4 + Math.random() * 0.45;
      } else if (envId === 'night') {
        _color.setHex(i % 3 === 0 ? 0x38bdf8 : i % 3 === 1 ? 0xf43f5e : 0xfbbf24);
        m.vy = 0.25 + Math.random() * 0.65;
        m.scale = 0.6 + Math.random() * 0.8;
      } else if (envId === 'desert') {
        _color.setHex(i % 2 === 0 ? 0xfcd34d : 0xfdba74);
        m.vy = 0.15 + Math.random() * 0.35;
        m.scale = 0.45 + Math.random() * 0.65;
      } else if (envId === 'forest' || envId === 'countryside') {
        _color.setHex(i % 2 === 0 ? 0xd9f99d : 0xfef08a);
        m.vy = -0.25 + Math.random() * 0.45;
        m.scale = 0.45 + Math.random() * 0.65;
      } else if (envId === 'coastal' || envId === 'ocean') {
        _color.setHex(envId === 'ocean' ? 0xbae6fd : 0xe0f2fe);
        m.vy = 0.15 + Math.random() * 0.4;
        m.scale = 0.45 + Math.random() * 0.6;
      } else {
        _color.setHex(0xf1f5f9);
        m.vy = -0.2 + Math.random() * 0.4;
        m.scale = 0.35 + Math.random() * 0.45;
      }
      this.ambientMesh.setColorAt(i, _color);
    }
    if (this.ambientMesh.instanceColor) {
      this.ambientMesh.instanceColor.needsUpdate = true;
    }
  }

  public reset(): void {
    for (let i = 0; i < this.sparks.length; i++) {
      this.sparks[i].active = false;
      this.hideInstance(this.sparkMesh, i);
    }
    for (let i = 0; i < this.puffs.length; i++) {
      this.puffs[i].active = false;
      this.hideInstance(this.puffMesh, i);
    }
    for (let i = 0; i < this.rings.length; i++) {
      this.rings[i].active = false;
      this.hideInstance(this.ringMesh, i);
    }
    for (let i = 0; i < this.confetti.length; i++) {
      this.confetti[i].active = false;
      this.hideInstance(this.confettiMesh, i);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.puffMesh.instanceMatrix.needsUpdate = true;
    this.ringMesh.instanceMatrix.needsUpdate = true;
    this.confettiMesh.instanceMatrix.needsUpdate = true;
  }

  public spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    life = 0.45,
    scale = 1
  ): void {
    const p = this.sparks[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = life;
    p.maxLife = life;
    p.scale = scale;
    _color.setHex(colorHex);
    p.r = _color.r;
    p.g = _color.g;
    p.b = _color.b;
  }

  public spawnPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    startScale = 0.45,
    endScale = 1.6,
    life = 0.55
  ): void {
    const p = this.puffs[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % this.puffs.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = life;
    p.maxLife = life;
    p.startScale = startScale;
    p.endScale = endScale;
    _color.setHex(colorHex);
    p.r = _color.r;
    p.g = _color.g;
    p.b = _color.b;
  }

  public spawnRing(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    startScale = 0.55,
    endScale = 2.4,
    life = 0.42
  ): void {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.z = z;
    r.yaw = yaw;
    r.pitch = pitch;
    r.vx = vx;
    r.vy = vy;
    r.vz = vz;
    r.life = life;
    r.maxLife = life;
    r.startScale = startScale;
    r.endScale = endScale;
    _color.setHex(colorHex);
    r.r = _color.r;
    r.g = _color.g;
    r.b = _color.b;
  }

  public emitBoostBurst(
    x: number,
    y: number,
    z: number,
    tanX: number,
    tanY: number,
    tanZ: number,
    yaw: number,
    isF1: boolean
  ): void {
    const primaryHex = isF1 ? 0x38bdf8 : 0x22d3ee;
    const accentHex = 0xfbbf24;
    for (let i = 0; i < 3; i++) {
      this.spawnRing(
        x - tanX * (0.4 + i * 0.45),
        y + (isF1 ? 0.45 : 0.72),
        z - tanZ * (0.4 + i * 0.45),
        yaw,
        0,
        -tanX * (4 + i * 2.5),
        0,
        -tanZ * (4 + i * 2.5),
        i === 1 ? accentHex : primaryHex,
        0.5 + i * 0.15,
        2.1 + i * 0.55,
        0.38 + i * 0.08
      );
    }
    for (let i = 0; i < 18; i++) {
      this.spawnSpark(
        x + (Math.random() - 0.5) * 0.8,
        y + 0.35 + Math.random() * 0.55,
        z + (Math.random() - 0.5) * 0.8,
        -tanX * (7 + Math.random() * 10) + (Math.random() - 0.5) * 4,
        1.2 + Math.random() * 3.2 - tanY * 2,
        -tanZ * (7 + Math.random() * 10) + (Math.random() - 0.5) * 4,
        i % 3 === 0 ? accentHex : primaryHex,
        0.35 + Math.random() * 0.25,
        1.15
      );
    }
  }

  public emitCrashSparks(x: number, y: number, z: number, count = 28): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 9.5;
      this.spawnSpark(
        x + (Math.random() - 0.5) * 0.5,
        y + 0.35 + Math.random() * 0.4,
        z + (Math.random() - 0.5) * 0.5,
        Math.cos(angle) * spd,
        3.5 + Math.random() * 7.5,
        Math.sin(angle) * spd,
        i % 3 === 0 ? 0xfef08a : i % 2 === 0 ? 0xf97316 : 0xef4444,
        0.4 + Math.random() * 0.35,
        1.2 + Math.random() * 0.6
      );
    }
    for (let i = 0; i < 8; i++) {
      this.spawnPuff(
        x + (Math.random() - 0.5) * 0.7,
        y + 0.3,
        z + (Math.random() - 0.5) * 0.7,
        (Math.random() - 0.5) * 3.5,
        1.2 + Math.random() * 2.2,
        (Math.random() - 0.5) * 3.5,
        0xcbd5e1,
        0.5,
        2.1,
        0.55
      );
    }
  }

  public emitSplash(x: number, y: number, z: number, speedMps: number): void {
    const count = Math.min(8, 3 + Math.floor(speedMps * 0.15));
    for (let i = 0; i < count; i++) {
      this.spawnPuff(
        x + (Math.random() - 0.5) * 0.75,
        y + 0.12,
        z + (Math.random() - 0.5) * 0.75,
        (Math.random() - 0.5) * 3.6,
        2.2 + Math.random() * 3.0,
        (Math.random() - 0.5) * 3.6,
        i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe,
        0.32,
        1.15,
        0.38
      );
    }
  }

  public emitRampLaunch(x: number, y: number, z: number, yaw: number): void {
    this.spawnRing(x, y + 0.35, z, yaw, Math.PI * 0.35, 0, 1.5, 0, 0xfbbf24, 0.7, 2.5, 0.45);
    for (let i = 0; i < 12; i++) {
      this.spawnSpark(
        x + (Math.random() - 0.5) * 0.9,
        y + 0.2,
        z + (Math.random() - 0.5) * 0.9,
        (Math.random() - 0.5) * 4.5,
        2.8 + Math.random() * 4.2,
        (Math.random() - 0.5) * 4.5,
        i % 2 === 0 ? 0xfde047 : 0xf97316,
        0.4,
        1.0
      );
    }
  }

  public emitMeteorImpact(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.25, z, 0, Math.PI / 2, 0, 0.4, 0, 0xf97316, 0.9, 6.5, 0.75);
    this.spawnRing(x, y + 0.45, z, 0, Math.PI / 2, 0, 0.8, 0, 0xfef08a, 0.6, 4.8, 0.58);
    for (let i = 0; i < 42; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 13.5;
      this.spawnSpark(
        x + (Math.random() - 0.5) * 0.8,
        y + 0.4,
        z + (Math.random() - 0.5) * 0.8,
        Math.cos(a) * spd,
        4.5 + Math.random() * 9.5,
        Math.sin(a) * spd,
        i % 3 === 0 ? 0xfef08a : i % 2 === 0 ? 0xff6b1a : 0xef4444,
        0.55 + Math.random() * 0.4,
        1.55
      );
    }
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 6.0;
      this.spawnPuff(
        x + Math.cos(a) * 0.6,
        y + 0.45,
        z + Math.sin(a) * 0.6,
        Math.cos(a) * spd,
        1.8 + Math.random() * 3.8,
        Math.sin(a) * spd,
        i % 2 === 0 ? 0x78350f : 0xfb923c,
        0.75,
        3.1,
        0.85
      );
    }
  }

  public emitMeteorCancel(x: number, y: number, z: number, yaw: number): void {
    this.spawnRing(x, y + 0.7, z, yaw, 0, 0, 0.5, 0, 0x34d399, 0.65, 3.6, 0.52);
    this.spawnRing(x, y + 0.7, z, yaw, Math.PI / 2, 0, 0.5, 0, 0x38bdf8, 0.7, 3.8, 0.52);
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 8.0;
      this.spawnSpark(
        x,
        y + 0.8,
        z,
        Math.cos(a) * spd,
        2.5 + Math.random() * 6.0,
        Math.sin(a) * spd,
        i % 2 === 0 ? 0x34d399 : 0x38bdf8,
        0.5,
        1.3
      );
    }
  }

  public emitTsunamiImpact(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.3, z, 0, Math.PI / 2, 0, 0.5, 0, 0x06b6d4, 0.9, 6.8, 0.78);
    this.spawnRing(x, y + 0.5, z, 0, Math.PI / 2, 0, 0.8, 0, 0xe0f2fe, 0.6, 5.0, 0.62);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4.0 + Math.random() * 12.0;
      this.spawnSpark(
        x + (Math.random() - 0.5) * 0.9,
        y + 0.35,
        z + (Math.random() - 0.5) * 0.9,
        Math.cos(a) * spd,
        4.2 + Math.random() * 9.0,
        Math.sin(a) * spd,
        i % 2 === 0 ? 0xe0f2fe : 0x38bdf8,
        0.5 + Math.random() * 0.35,
        1.45
      );
    }
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 6.5;
      this.spawnPuff(
        x + Math.cos(a) * 0.65,
        y + 0.4,
        z + Math.sin(a) * 0.65,
        Math.cos(a) * spd,
        2.0 + Math.random() * 4.2,
        Math.sin(a) * spd,
        i % 2 === 0 ? 0xf0f9ff : 0x0ea5e9,
        0.8,
        3.2,
        0.85
      );
    }
  }

  public emitTsunamiCancel(x: number, y: number, z: number, yaw: number): void {
    this.emitMeteorCancel(x, y, z, yaw);
  }

  public emitFinishConfetti(
    x: number,
    y: number,
    z: number,
    primaryHex: string,
    secondaryHex: string
  ): void {
    const palette = [
      new THREE.Color(primaryHex).getHex(),
      new THREE.Color(secondaryHex).getHex(),
      0xfbbf24,
      0x38bdf8,
      0x34d399,
      0xf43f5e,
    ];
    for (let i = 0; i < 140; i++) {
      const p = this.confetti[this.confettiCursor];
      this.confettiCursor = (this.confettiCursor + 1) % this.confetti.length;
      const angle = Math.random() * Math.PI * 2;
      const horiz = 1.5 + Math.random() * 7.5;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 5.0;
      p.y = y + 1.2 + Math.random() * 2.5;
      p.z = z + (Math.random() - 0.5) * 5.0;
      p.vx = Math.cos(angle) * horiz;
      p.vy = 6.5 + Math.random() * 8.5;
      p.vz = Math.sin(angle) * horiz;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 12;
      p.vry = (Math.random() - 0.5) * 12;
      p.vrz = (Math.random() - 0.5) * 12;
      p.maxLife = 2.6 + Math.random() * 1.6;
      p.life = p.maxLife;
      _color.setHex(palette[i % palette.length]);
      p.r = _color.r;
      p.g = _color.g;
      p.b = _color.b;
    }
  }

  public update(dt: number, anchorX: number, anchorY: number, anchorZ: number, elapsed: number): void {
    // Update Sparks
    let sparkDirty = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      sparkDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.hideInstance(this.sparkMesh, i);
        continue;
      }
      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, Math.atan2(p.vx, p.vz), 0);
      _dummy.scale.set(p.scale * t, p.scale * t, p.scale * (0.7 + t * 0.9));
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(p.r, p.g, p.b);
      this.sparkMesh.setColorAt(i, _color);
    }
    if (sparkDirty) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }

    // Update Puffs
    let puffDirty = false;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      puffDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.hideInstance(this.puffMesh, i);
        continue;
      }
      p.vx *= 1 - Math.min(1, dt * 2.2);
      p.vz *= 1 - Math.min(1, dt * 2.2);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const prog = 1 - p.life / p.maxLife;
      const s = THREE.MathUtils.lerp(p.startScale, p.endScale, prog) * (1 - prog * 0.35);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(prog * 2, prog * 1.5, 0);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(p.r, p.g, p.b);
      this.puffMesh.setColorAt(i, _color);
    }
    if (puffDirty) {
      this.puffMesh.instanceMatrix.needsUpdate = true;
      if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    }

    // Update Shockwave Rings
    let ringDirty = false;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      ringDirty = true;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        this.hideInstance(this.ringMesh, i);
        continue;
      }
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      const prog = 1 - r.life / r.maxLife;
      const s = THREE.MathUtils.lerp(r.startScale, r.endScale, prog);
      _dummy.position.set(r.x, r.y, r.z);
      _dummy.rotation.set(r.pitch, r.yaw, 0, 'YXZ');
      _dummy.scale.set(s, s, s * (1 - prog * 0.45));
      _dummy.updateMatrix();
      this.ringMesh.setMatrixAt(i, _dummy.matrix);
      const fade = 1 - prog;
      _color.setRGB(r.r * fade, r.g * fade, r.b * fade);
      this.ringMesh.setColorAt(i, _color);
    }
    if (ringDirty) {
      this.ringMesh.instanceMatrix.needsUpdate = true;
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    }

    // Update Confetti
    let confettiDirty = false;
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      if (!c.active) continue;
      confettiDirty = true;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        this.hideInstance(this.confettiMesh, i);
        continue;
      }
      c.vy -= 7.2 * dt;
      c.vx *= 1 - Math.min(1, dt * 1.1);
      c.vz *= 1 - Math.min(1, dt * 1.1);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.rx += c.vrx * dt;
      c.ry += c.vry * dt;
      c.rz += c.vrz * dt;
      const fade = Math.min(1, (c.life / c.maxLife) * 2.5);
      _dummy.position.set(c.x, c.y, c.z);
      _dummy.rotation.set(c.rx, c.ry, c.rz);
      _dummy.scale.setScalar(fade);
      _dummy.updateMatrix();
      this.confettiMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(c.r, c.g, c.b);
      this.confettiMesh.setColorAt(i, _color);
    }
    if (confettiDirty) {
      this.confettiMesh.instanceMatrix.needsUpdate = true;
      if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
    }

    // Update Atmospheric Biome Motes anchored around camera/racer
    for (let i = 0; i < this.ambients.length; i++) {
      const m = this.ambients[i];
      const sway = this.envId === 'snow' ? Math.sin(elapsed * 1.8 + m.phase) * 1.4 : Math.sin(elapsed + m.phase) * 0.4;
      m.x += (m.vx + sway) * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;

      if (m.y < -0.5) m.y += 9.0;
      if (m.y > 8.5) m.y -= 9.0;
      if (m.x < -12) m.x += 24;
      if (m.x > 12) m.x -= 24;
      if (m.z < -14) m.z += 28;
      if (m.z > 14) m.z -= 28;

      _dummy.position.set(anchorX + m.x, anchorY + m.y, anchorZ + m.z);
      _dummy.rotation.set(elapsed * 0.8 + m.phase, elapsed * 0.5, 0);
      _dummy.scale.setScalar(m.scale);
      _dummy.updateMatrix();
      this.ambientMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.ambientMesh.instanceMatrix.needsUpdate = true;

    // Update 3D Falling Rain Streaks when Midnight Storm is active
    if (this.rainMesh.visible) {
      for (let i = 0; i < this.raindrops.length; i++) {
        const rd = this.raindrops[i];
        rd.y -= rd.speed * dt;
        rd.x -= 2.8 * dt;
        if (rd.y < -0.5) {
          rd.y += 14.5;
          rd.x = (Math.random() - 0.5) * 32;
          rd.z = (Math.random() - 0.5) * 38;
        }
        _dummy.position.set(anchorX + rd.x, anchorY + rd.y, anchorZ + rd.z);
        _dummy.rotation.set(0.08, 0, -0.13);
        _dummy.scale.set(1, rd.len, 1);
        _dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
