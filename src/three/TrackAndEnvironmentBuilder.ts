import * as THREE from 'three';
import { EnvironmentConfig, GameMode } from '../types/game';
import {
  createAsphaltTexture,
  createBuildingTexture,
  createCaseOhSignTexture,
  createCaseOhTagTexture,
  createDistanceBannerTexture,
  createFinishBannerTexture,
  createGroundTexture,
  createSkyDomeTexture,
  createWaterCourseTexture,
} from './textures';

export type TrackObstacleType = 'cone' | 'barrier' | 'puddle' | 'rock' | 'log' | 'ramp';

export interface TrackObstacleInstance {
  id: number;
  type: TrackObstacleType;
  distanceMeters: number;
  lateralOffset: number;
  halfWidth: number;
  halfLength: number;
  clearanceHeight: number;
  mesh: THREE.Group;
  hit: boolean;
  passed: boolean;
  basePos: THREE.Vector3;
  baseRotY: number;
}

export interface TrackData {
  group: THREE.Group;
  skyDome: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  roadHalfWidth: number;
  obstacles: TrackObstacleInstance[];
  resetObstacles: () => void;
  setStartLights: (litCount: number) => void;
  updateEnvironment: (dt: number) => void;
  sampleWaveAt: (x: number, z: number, outGrad?: { dx: number; dz: number }) => number;
  updateFans: (
    elapsedSeconds: number,
    playerDistanceMeters: number,
    player2DistanceMeters?: number
  ) => void;
  sampleAtProgress: (t: number, outPos: THREE.Vector3, outTan: THREE.Vector3) => void;
  dispose: () => void;
}

const _fanDummy = new THREE.Object3D();

const OCEAN_WAVE_GLSL = `
float computeOceanWave(vec2 xz, float t, out vec2 grad) {
  float p1 = xz.x * 0.072 + xz.y * 0.058 - t * 2.25;
  float p2 = xz.x * -0.055 + xz.y * 0.14 - t * 3.05;
  float p3 = xz.x * 0.165 - xz.y * 0.115 + t * 3.75;
  float h = sin(p1) * 0.34 + sin(p2) * 0.20 + cos(p3) * 0.08;
  float c1 = cos(p1) * 0.34;
  float c2 = cos(p2) * 0.20;
  float s3 = -sin(p3) * 0.08;
  grad.x = c1 * 0.072 + c2 * -0.055 + s3 * 0.165;
  grad.y = c1 * 0.058 + c2 * 0.14 + s3 * -0.115;
  return h;
}
`;

function sampleOceanWaveHeight(
  x: number,
  z: number,
  t: number,
  waveScale: number,
  outGrad?: { dx: number; dz: number }
): number {
  const p1 = x * 0.072 + z * 0.058 - t * 2.25;
  const p2 = x * -0.055 + z * 0.14 - t * 3.05;
  const p3 = x * 0.165 - z * 0.115 + t * 3.75;
  const h = (Math.sin(p1) * 0.34 + Math.sin(p2) * 0.20 + Math.cos(p3) * 0.08) * waveScale;
  if (outGrad) {
    const c1 = Math.cos(p1) * 0.34;
    const c2 = Math.cos(p2) * 0.20;
    const s3 = -Math.sin(p3) * 0.08;
    outGrad.dx = (c1 * 0.072 + c2 * -0.055 + s3 * 0.165) * waveScale;
    outGrad.dz = (c1 * 0.058 + c2 * 0.14 + s3 * -0.115) * waveScale;
  }
  return h;
}

function applyOceanWaveShader(
  mat: THREE.MeshStandardMaterial,
  timeUniform: { value: number },
  waveScale: number,
  troughHex: number,
  crestHex: number,
  cacheKey: string
): void {
  const troughColor = new THREE.Color(troughHex);
  const crestColor = new THREE.Color(crestHex);
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaveTime = timeUniform;
    shader.uniforms.uWaveScale = { value: waveScale };
    shader.uniforms.uTroughTint = { value: troughColor };
    shader.uniforms.uCrestTint = { value: crestColor };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWaveTime;
uniform float uWaveScale;
varying float vWaveHeight;
varying vec2 vWaveXZ;
${OCEAN_WAVE_GLSL}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
vec3 _oceanWorld = (modelMatrix * vec4(position, 1.0)).xyz;
vec2 _oceanGrad = vec2(0.0);
float _oceanH = computeOceanWave(_oceanWorld.xz, uWaveTime, _oceanGrad) * uWaveScale;
objectNormal = normalize(vec3(-_oceanGrad.x * uWaveScale, 1.0, -_oceanGrad.y * uWaveScale));`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed.y += _oceanH;
vWaveHeight = _oceanH;
vWaveXZ = _oceanWorld.xz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWaveTime;
uniform float uWaveScale;
uniform vec3 uTroughTint;
uniform vec3 uCrestTint;
varying float vWaveHeight;
varying vec2 vWaveXZ;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float _wScaleSafe = max(uWaveScale, 0.01);
float _crest = smoothstep(-0.28 * _wScaleSafe, 0.44 * _wScaleSafe, vWaveHeight);
diffuseColor.rgb = mix(diffuseColor.rgb, uTroughTint, (1.0 - _crest) * 0.30);
diffuseColor.rgb = mix(diffuseColor.rgb, uCrestTint, _crest * 0.46);
float _foamNoise = sin(vWaveXZ.x * 0.42 + vWaveXZ.y * 0.36 - uWaveTime * 2.4) * 0.055
                 + cos(vWaveXZ.x * 0.25 - vWaveXZ.y * 0.51 + uWaveTime * 1.9) * 0.045;
float _foam = smoothstep(0.28 * _wScaleSafe, 0.52 * _wScaleSafe, vWaveHeight + _foamNoise);
float _sparkle = smoothstep(0.92, 0.995, sin(vWaveXZ.x * 1.15 - uWaveTime * 3.1) * cos(vWaveXZ.y * 1.15 + uWaveTime * 2.7));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.98, 1.0), clamp(_foam * 0.68 + _sparkle * 0.22, 0.0, 0.85));`
      );
  };
}

function applyFloatingBobShader(
  mat: THREE.Material,
  timeUniform: { value: number },
  waveScale: number,
  cacheKey: string
): void {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaveTime = timeUniform;
    shader.uniforms.uWaveScale = { value: waveScale };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWaveTime;
uniform float uWaveScale;
${OCEAN_WAVE_GLSL}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 _instWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#ifdef USE_INSTANCING
  _instWorld = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif
vec2 _bGrad = vec2(0.0);
float _bWave = computeOceanWave(_instWorld.xz, uWaveTime, _bGrad) * uWaveScale;
transformed.y += _bWave;`
      );
  };
}

interface FanEntry {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  phase: number;
  distMeters: number;
  flagIdx: number;
}

function generateTrackPoints(
  env: EnvironmentConfig,
  isF1: boolean,
  isSpeedboat: boolean
): THREE.Vector3[] {
  const isHighSpeed = isF1 || isSpeedboat;
  const numControl = isHighSpeed ? 48 : 28;
  const pts: THREE.Vector3[] = [];
  const stepZ = env.trackLengthMeters / (numControl - 1);
  const latScale = isHighSpeed ? 1.25 : 1.0;
  const waveCycles = isHighSpeed ? 1.55 : 1.0;
  const isWaterCourse = isSpeedboat || env.id === 'ocean';

  for (let i = 0; i < numControl; i++) {
    const z = i * stepZ;
    const u = i / (numControl - 1);

    let x = 0;
    let y = 0;

    if (isWaterCourse) {
      // Sweeping open-ocean offshore raceway at sea level (live 3D swells provided by ocean wave shader)
      x =
        (Math.sin(u * Math.PI * 3.8 * waveCycles) * 32 +
          Math.sin(u * Math.PI * 1.6 * waveCycles) * 14) *
        latScale;
      y = 0;
    } else if (env.id === 'city') {
      // Sweeping urban boulevard S-curves & gentle overpasses
      x = (Math.sin(u * Math.PI * 4.0 * waveCycles) * 28 + Math.sin(u * Math.PI * 1.5 * waveCycles) * 14) * latScale;
      y = Math.sin(u * Math.PI * 3.0 * waveCycles) * 2.8 + u * (isF1 ? 10 : 6);
    } else if (env.id === 'mountain') {
      // Winding mountain climb with elevation gain and fast switchbacks
      x = Math.sin(u * Math.PI * 5.2 * waveCycles) * 44 * latScale;
      y = u * (isF1 ? 68 : 48) + Math.sin(u * Math.PI * 6 * waveCycles) * 3.5;
    } else if (env.id === 'forest') {
      // Flowing woodland curves & rolling hills
      x = (Math.sin(u * Math.PI * 4.5 * waveCycles) * 34 + Math.cos(u * Math.PI * 2.2 * waveCycles) * 12) * latScale;
      y = Math.sin(u * Math.PI * 5.0 * waveCycles) * 5.2 + u * (isF1 ? 18 : 12);
    } else if (env.id === 'countryside') {
      // Gentle scenic valley rollers
      x = Math.sin(u * Math.PI * 3.2 * waveCycles) * 32 * latScale;
      y = Math.sin(u * Math.PI * 4.0 * waveCycles) * 4.4 + u * (isF1 ? 14 : 8);
    } else if (env.id === 'desert') {
      // Sweeping red-rock canyon switchbacks & desert rises
      x = (Math.sin(u * Math.PI * 4.6 * waveCycles) * 38 + Math.sin(u * Math.PI * 2.0 * waveCycles) * 10) * latScale;
      y = u * (isF1 ? 24 : 16) + Math.sin(u * Math.PI * 5.5 * waveCycles) * 4.8;
    } else if (env.id === 'coastal') {
      // Flowing oceanfront cliffside highway (stay clear of ocean water on right)
      x = Math.sin(u * Math.PI * 3.6 * waveCycles) * 30 * (isF1 ? 1.08 : 1.0) - (isF1 ? 10 : 0);
      y = Math.max(0, Math.sin(u * Math.PI * 4.2 * waveCycles) * 3.5 + u * (isF1 ? 16 : 11));
    } else if (env.id === 'snow') {
      // Challenging alpine glacier climb
      x = Math.sin(u * Math.PI * 5.0 * waveCycles) * 42 * latScale;
      y = u * (isF1 ? 56 : 40) + Math.sin(u * Math.PI * 5.0 * waveCycles) * 4.2;
    } else if (env.id === 'night') {
      // Fast neon harbor bayfront highway with bridge swell
      x = Math.sin(u * Math.PI * 3.8 * waveCycles) * 28 * (isF1 ? 1.08 : 1.0) - (isF1 ? 10 : 0);
      y = Math.max(0, Math.sin(u * Math.PI * 2.0 * waveCycles) * 4.2 + u * (isF1 ? 9 : 5.5));
    } else {
      // Stadium championship circuit: wide sweeping oval-S curves, smooth speed
      x = Math.sin(u * Math.PI * 3.5 * waveCycles) * 24 * latScale;
      y = Math.sin(u * Math.PI * 2.0 * waveCycles) * 1.8;
    }

    // Keep start straight and flat for clean launch
    if (i <= 2) {
      x *= i * 0.2;
      y *= i * 0.25;
    }
    // Smooth final finish straight
    if (i >= numControl - 3) {
      const fade = (numControl - 1 - i) / 3;
      x = pts[pts.length - 1]?.x ?? x;
      y += fade * 0.2;
    }

    pts.push(new THREE.Vector3(x, y, z));
  }

  return pts;
}

export function buildTrackAndEnvironment(
  env: EnvironmentConfig,
  maxAnisotropy: number,
  gameMode: GameMode = 'cycling',
  clubColors?: { primary: string; secondary: string; accent: string }
): TrackData {
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  const isHighSpeed = isF1 || isSpeedboat;
  const isWaterTrack = isSpeedboat || env.id === 'ocean';
  const group = new THREE.Group();
  const roadHalfWidth = isSpeedboat ? 10.5 : isF1 ? 9.8 : 5.4;

  const controlPoints = generateTrackPoints(env, isF1, isSpeedboat);
  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.5);
  const totalLength = curve.getLength();

  const disposables: { dispose: () => void }[] = [];
  const waveTimeUniform = { value: 0 };
  const oceanWaveScale = isWaterTrack ? 1.0 : env.id === 'coastal' ? 0.9 : env.id === 'night' ? 0.55 : 0;

  // Atmospheric Sky Gradient + Cloud/Star Dome
  const skyTex = createSkyDomeTexture(
    isWaterTrack && env.id !== 'night' ? 'ocean' : env.id,
    env.skyColor,
    env.fogColor
  );
  const skyGeo = new THREE.SphereGeometry(520, 48, 28);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -1;
  group.add(skyDome);
  disposables.push(skyTex, skyGeo, skyMat);

  // 1. Build Ribbon Road / Water Channel & Curbs Geometry
  const segments = isHighSpeed ? 1150 : 600;
  const roadCols = isWaterTrack ? 8 : 1;
  const roadPositions: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const curbPositions: number[] = [];
  const curbUvs: number[] = [];
  const curbColors: number[] = [];
  const curbIndices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();

  // Terrain / Open Ocean ground mesh
  const groundSize = totalLength + 600;
  const groundGeo = new THREE.PlaneGeometry(
    isHighSpeed ? 720 : 520,
    groundSize,
    isWaterTrack ? (isHighSpeed ? 88 : 64) : 44,
    isWaterTrack ? (isHighSpeed ? 340 : 210) : isHighSpeed ? 260 : 140
  );
  groundGeo.rotateX(-Math.PI / 2);
  const groundAttr = groundGeo.attributes.position;
  for (let i = 0; i < groundAttr.count; i++) {
    const gz = groundAttr.getZ(i) + totalLength * 0.5;
    groundAttr.setZ(i, gz);
    const gx = groundAttr.getX(i);

    const t = THREE.MathUtils.clamp(gz / totalLength, 0, 1);
    const cPt = curve.getPointAt(t);
    const distFromRoad = Math.abs(gx - cPt.x);

    let gy = cPt.y - 0.12;
    if (isWaterTrack) {
      gy = -0.14;
    } else if (distFromRoad > roadHalfWidth + 2.5) {
      const hillFactor = Math.min((distFromRoad - (roadHalfWidth + 2.5)) / 40, 1);
      if (env.id === 'mountain' || env.id === 'snow') {
        gy += Math.sin(gx * 0.05 + gz * 0.03) * 14 * hillFactor + hillFactor * 10;
      } else if (env.id === 'desert') {
        gy += Math.abs(Math.sin(gx * 0.035 + gz * 0.02)) * 9 * hillFactor + hillFactor * 5;
      } else if (env.id === 'coastal') {
        if (gx - cPt.x > roadHalfWidth + 4.5) {
          gy -= hillFactor * 14; // Cliff drop down to the ocean shoreline
        } else {
          gy += Math.sin(gx * 0.04 + gz * 0.03) * 6 * hillFactor + hillFactor * 4;
        }
      } else if (env.id === 'countryside' || env.id === 'forest') {
        gy += Math.sin(gx * 0.04 + gz * 0.025) * 4.5 * hillFactor;
      } else if (env.id === 'night') {
        if (gx - cPt.x > roadHalfWidth + 3.5) {
          gy = -1.6; // Drop below harbor bay water level east of the quay
        } else {
          gy = cPt.y - 0.14;
        }
      } else if (env.id === 'stadium') {
        gy = cPt.y - 0.14;
      }
    }
    groundAttr.setY(i, gy);
  }
  groundGeo.computeVertexNormals();

  const groundTex = createGroundTexture(isWaterTrack ? 'ocean' : env.id, maxAnisotropy);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: isWaterTrack ? 0.2 : 0.85,
    metalness: isWaterTrack ? 0.16 : 0.0,
    envMapIntensity: isWaterTrack ? 0.95 : 0.5,
  });
  if (isWaterTrack) {
    applyOceanWaveShader(groundMat, waveTimeUniform, oceanWaveScale, 0x03457c, 0x22d3ee, 'ocean-ground-wave-v1');
  }
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);
  disposables.push(groundGeo, groundTex, groundMat);

  // Build Road + Curbs vertices along curve (subdivided cross-section for ocean water waves)
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pos);
    curve.getTangentAt(t, tan).normalize();
    right.crossVectors(up, tan).normalize();

    const leftX = pos.x - right.x * roadHalfWidth;
    const leftY = pos.y + 0.02;
    const leftZ = pos.z - right.z * roadHalfWidth;

    const rightX = pos.x + right.x * roadHalfWidth;
    const rightY = pos.y + 0.02;
    const rightZ = pos.z + right.z * roadHalfWidth;

    const vCoord = t * (totalLength / (isHighSpeed ? 14 : 10));
    for (let c = 0; c <= roadCols; c++) {
      const frac = c / roadCols;
      const lat = -roadHalfWidth + frac * (roadHalfWidth * 2);
      roadPositions.push(pos.x + right.x * lat, leftY, pos.z + right.z * lat);
      roadUvs.push(frac, vCoord);
    }

    // Racing curbs on both sides (skipped on open ocean channel)
    const curbW = isF1 ? 0.95 : 0.65;
    const isRed = i % 2 === 0;
    const cr = isRed ? 0.88 : 0.95;
    const cg = isRed ? 0.14 : 0.96;
    const cb = isRed ? 0.16 : 0.98;

    // Left curb (inner -> outer)
    curbPositions.push(
      leftX, leftY + 0.025, leftZ,
      leftX - right.x * curbW, leftY + 0.05, leftZ - right.z * curbW
    );
    curbUvs.push(0, vCoord * 2.2, 1, vCoord * 2.2);
    curbColors.push(cr, cg, cb, cr, cg, cb);

    // Right curb (inner -> outer)
    curbPositions.push(
      rightX, rightY + 0.025, rightZ,
      rightX + right.x * curbW, rightY + 0.05, rightZ + right.z * curbW
    );
    curbUvs.push(0, vCoord * 2.2, 1, vCoord * 2.2);
    curbColors.push(cr, cg, cb, cr, cg, cb);

    if (i < segments) {
      const rowStride = roadCols + 1;
      const rowBase = i * rowStride;
      const nextRowBase = (i + 1) * rowStride;
      for (let c = 0; c < roadCols; c++) {
        const a = rowBase + c;
        const b = rowBase + c + 1;
        const d = nextRowBase + c;
        const e = nextRowBase + c + 1;
        roadIndices.push(a, b, d, b, e, d);
      }

      const cBase = i * 4;
      // Left curb quad
      curbIndices.push(cBase, cBase + 1, cBase + 4, cBase + 1, cBase + 5, cBase + 4);
      // Right curb quad
      curbIndices.push(cBase + 2, cBase + 6, cBase + 3, cBase + 3, cBase + 6, cBase + 7);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const surfaceTex = isWaterTrack
    ? createWaterCourseTexture(maxAnisotropy)
    : createAsphaltTexture(maxAnisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: surfaceTex,
    roughness: isWaterTrack ? 0.18 : 0.78,
    metalness: isWaterTrack ? 0.16 : 0.02,
    envMapIntensity: isWaterTrack ? 0.95 : 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  if (isWaterTrack) {
    applyOceanWaveShader(roadMat, waveTimeUniform, oceanWaveScale, 0x02518c, 0x38bdf8, 'ocean-channel-wave-v1');
  }
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadGeo, surfaceTex, roadMat);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  if (isWaterTrack) {
    // 1b-ocean. Floating Regatta Lane Marker Buoys lining both edges of the ocean raceway
    const buoyCount = isHighSpeed ? 260 : 140;
    const bFloatGeo = new THREE.CylinderGeometry(0.52, 0.56, 0.24, 12);
    const bFloatMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const bTowerGeo = new THREE.CylinderGeometry(0.2, 0.36, 0.95, 10);
    const bTowerMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 });
    const bCapGeo = new THREE.SphereGeometry(0.18, 10, 8);
    const bCapMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    applyFloatingBobShader(bFloatMat, waveTimeUniform, oceanWaveScale, 'ocean-buoy-float-v1');
    applyFloatingBobShader(bTowerMat, waveTimeUniform, oceanWaveScale, 'ocean-buoy-tower-v1');
    applyFloatingBobShader(bCapMat, waveTimeUniform, oceanWaveScale, 'ocean-buoy-cap-v1');

    const bFloats = new THREE.InstancedMesh(bFloatGeo, bFloatMat, buoyCount * 2);
    const bTowers = new THREE.InstancedMesh(bTowerGeo, bTowerMat, buoyCount * 2);
    const bCaps = new THREE.InstancedMesh(bCapGeo, bCapMat, buoyCount * 2);
    bTowers.castShadow = true;

    const buoyOffset = roadHalfWidth + 0.9;
    for (let i = 0; i < buoyCount; i++) {
      const t = i / (buoyCount - 1);
      curve.getPointAt(t, pos);
      curve.getTangentAt(t, tan).normalize();
      right.crossVectors(up, tan).normalize();

      [-1, 1].forEach((side, sIdx) => {
        const idx = i * 2 + sIdx;
        const bx = pos.x + right.x * side * buoyOffset;
        const bz = pos.z + right.z * side * buoyOffset;
        const by = pos.y;

        dummy.position.set(bx, by + 0.08, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bFloats.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(bx, by + 0.62, bz);
        dummy.updateMatrix();
        bTowers.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(bx, by + 1.15, bz);
        dummy.updateMatrix();
        bCaps.setMatrixAt(idx, dummy.matrix);

        color.setHex(side < 0 ? (i % 2 === 0 ? 0xf97316 : 0xef4444) : i % 2 === 0 ? 0x06b6d4 : 0xfacc15);
        bTowers.setColorAt(idx, color);
      });
    }
    bFloats.instanceMatrix.needsUpdate = true;
    bTowers.instanceMatrix.needsUpdate = true;
    bCaps.instanceMatrix.needsUpdate = true;
    if (bTowers.instanceColor) bTowers.instanceColor.needsUpdate = true;
    bFloats.computeBoundingSphere();
    bTowers.computeBoundingSphere();
    bCaps.computeBoundingSphere();
    group.add(bFloats, bTowers, bCaps);
    disposables.push(bFloatGeo, bFloatMat, bTowerGeo, bTowerMat, bCapGeo, bCapMat);
  } else {
    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
    curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
    curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbColors, 3));
    curbGeo.setIndex(curbIndices);
    curbGeo.computeVertexNormals();
    const curbMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.02,
    });
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.receiveShadow = true;
    group.add(curbMesh);
    disposables.push(curbGeo, curbMat);

    // 1b. Continuous Metallic Armco Guardrails & Support Posts along Circuit
    const railPositions: number[] = [];
    const railIndices: number[] = [];
    const railEdgeOffset = roadHalfWidth + (isF1 ? 1.55 : 1.15);
    const railSegments = isF1 ? 420 : 220;
    for (let i = 0; i <= railSegments; i++) {
      const t = i / railSegments;
      curve.getPointAt(t, pos);
      curve.getTangentAt(t, tan).normalize();
      right.crossVectors(up, tan).normalize();

      const lx = pos.x - right.x * railEdgeOffset;
      const lz = pos.z - right.z * railEdgeOffset;
      const rx = pos.x + right.x * railEdgeOffset;
      const rz = pos.z + right.z * railEdgeOffset;

      railPositions.push(
        lx, pos.y + 0.42, lz,
        lx, pos.y + 0.78, lz,
        rx, pos.y + 0.42, rz,
        rx, pos.y + 0.78, rz
      );
      if (i < railSegments) {
        const b = i * 4;
        railIndices.push(
          b, b + 4, b + 1, b + 1, b + 4, b + 5,
          b + 2, b + 3, b + 6, b + 3, b + 7, b + 6
        );
      }
    }
    const railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
    railGeo.setIndex(railIndices);
    railGeo.computeVertexNormals();
    const isWoodRail = env.id === 'forest' || env.id === 'countryside';
    const railMat = new THREE.MeshStandardMaterial({
      color: isWoodRail ? 0xa3784f : 0xcbd5e1,
      metalness: isWoodRail ? 0.05 : 0.35,
      roughness: isWoodRail ? 0.78 : 0.45,
      side: THREE.DoubleSide,
    });
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.receiveShadow = true;
    group.add(railMesh);
    disposables.push(railGeo, railMat);

    const railPostCount = isF1 ? 260 : 140;
    const railPostGeo = new THREE.BoxGeometry(0.11, 0.84, 0.11);
    const railPostMat = new THREE.MeshStandardMaterial({
      color: isWoodRail ? 0x5e4229 : 0x475569,
      metalness: isWoodRail ? 0.05 : 0.65,
      roughness: isWoodRail ? 0.9 : 0.4,
    });
    const railPosts = new THREE.InstancedMesh(railPostGeo, railPostMat, railPostCount * 2);
    railPosts.receiveShadow = true;
    for (let i = 0; i < railPostCount; i++) {
      const t = i / (railPostCount - 1);
      curve.getPointAt(t, pos);
      curve.getTangentAt(t, tan).normalize();
      right.crossVectors(up, tan).normalize();
      const yaw = Math.atan2(tan.x, tan.z);

      [-1, 1].forEach((side, sIdx) => {
        const dist = railEdgeOffset + (side < 0 ? 0.08 : 0.08);
        _fanDummy.position.set(pos.x + right.x * side * dist, pos.y + 0.42, pos.z + right.z * side * dist);
        _fanDummy.rotation.set(0, yaw, 0);
        _fanDummy.scale.set(1, 1, 1);
        _fanDummy.updateMatrix();
        railPosts.setMatrixAt(i * 2 + sIdx, _fanDummy.matrix);
      });
    }
    railPosts.instanceMatrix.needsUpdate = true;
    railPosts.computeBoundingSphere();
    group.add(railPosts);
    disposables.push(railPostGeo, railPostMat);
  }

  // 1c. FIA / Regatta 5-Light Overhead Start Gantry & Painted Grid Slots
  const gantryDist = isHighSpeed ? 29.0 : 16.5;
  const gantryT = THREE.MathUtils.clamp(gantryDist / totalLength, 0, 1);
  const gPos = curve.getPointAt(gantryT);
  const gTan = curve.getTangentAt(gantryT).normalize();
  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(gPos);
  gantryGroup.rotation.y = Math.atan2(gTan.x, gTan.z);

  const gantrySteelMat = new THREE.MeshStandardMaterial({
    color: isWaterTrack ? 0x0f172a : 0x1e293b,
    metalness: 0.78,
    roughness: 0.32,
  });
  const gantryLegGeo = new THREE.BoxGeometry(0.36, 5.4, 0.36);
  const gLegL = new THREE.Mesh(gantryLegGeo, gantrySteelMat);
  gLegL.position.set(-roadHalfWidth - 0.85, 2.7, 0);
  gLegL.castShadow = true;
  const gLegR = new THREE.Mesh(gantryLegGeo, gantrySteelMat);
  gLegR.position.set(roadHalfWidth + 0.85, 2.7, 0);
  gLegR.castShadow = true;

  const gantryBeamGeo = new THREE.BoxGeometry(roadHalfWidth * 2 + 2.1, 0.44, 0.44);
  const gantryBeam = new THREE.Mesh(gantryBeamGeo, gantrySteelMat);
  gantryBeam.position.set(0, 5.15, 0);
  gantryBeam.castShadow = true;

  const startLineMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const startStripGeo = new THREE.PlaneGeometry(roadHalfWidth * 2 - 0.8, 0.45);
  startStripGeo.rotateX(-Math.PI / 2);
  const startStrip = new THREE.Mesh(startStripGeo, startLineMat);
  startStrip.position.set(0, 0.036, 0);

  gantryGroup.add(gLegL, gLegR, gantryBeam);
  if (!isWaterTrack) {
    gantryGroup.add(startStrip);
  } else {
    const floatMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const floatGeo = new THREE.BoxGeometry(1.4, 0.42, 2.4);
    const fL = new THREE.Mesh(floatGeo, floatMat);
    fL.position.set(-roadHalfWidth - 0.85, 0.14, 0);
    const fR = new THREE.Mesh(floatGeo, floatMat);
    fR.position.set(roadHalfWidth + 0.85, 0.14, 0);
    gantryGroup.add(fL, fR);
    disposables.push(floatMat, floatGeo);
  }

  const startLightMats: THREE.MeshStandardMaterial[] = [];
  const podHousingGeo = new THREE.BoxGeometry(0.46, 0.82, 0.28);
  const lampLensGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14);
  lampLensGeo.rotateX(Math.PI / 2);

  for (let idx = 0; idx < 5; idx++) {
    const px = (idx - 2) * 0.78;
    const pod = new THREE.Mesh(podHousingGeo, gantrySteelMat);
    pod.position.set(px, 4.68, 0);
    gantryGroup.add(pod);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x3f1014,
      emissive: 0xef4444,
      emissiveIntensity: 0.08,
      roughness: 0.2,
      metalness: 0.15,
    });
    startLightMats.push(lampMat);

    [-0.18, 0.18].forEach((ly) => {
      const lens = new THREE.Mesh(lampLensGeo, lampMat);
      lens.position.set(px, 4.68 + ly, -0.15);
      gantryGroup.add(lens);
    });
  }
  group.add(gantryGroup);
  disposables.push(
    gantrySteelMat,
    gantryLegGeo,
    gantryBeamGeo,
    startLineMat,
    startStripGeo,
    podHousingGeo,
    lampLensGeo,
    ...startLightMats
  );

  // Painted Starting Grid Boxes for F1 & Cycling (hidden on open ocean water)
  const gridSlotOffsets = isHighSpeed
    ? [
        { d: 24.0, lat: -4.4 },
        { d: 19.0, lat: 4.4 },
        { d: 14.5, lat: -2.2 },
        { d: 10.5, lat: 2.4 },
        { d: 5.5, lat: 0 },
      ]
    : [
        { d: 11.0, lat: -2.1 },
        { d: 9.2, lat: 2.1 },
        { d: 7.6, lat: -1.0 },
        { d: 6.0, lat: 1.3 },
        { d: 4.0, lat: 0 },
      ];
  const gridFrontGeo = new THREE.PlaneGeometry(isHighSpeed ? 1.85 : 0.9, 0.18);
  gridFrontGeo.rotateX(-Math.PI / 2);
  const gridSideGeo = new THREE.PlaneGeometry(0.14, isHighSpeed ? 1.5 : 0.75);
  gridSideGeo.rotateX(-Math.PI / 2);
  disposables.push(gridFrontGeo, gridSideGeo);

  if (!isWaterTrack) {
    gridSlotOffsets.forEach((slot) => {
      const st = THREE.MathUtils.clamp(slot.d / totalLength, 0, 1);
      const sp = curve.getPointAt(st);
      const stg = curve.getTangentAt(st).normalize();
      const srt = new THREE.Vector3().crossVectors(up, stg).normalize();
      const boxG = new THREE.Group();
      boxG.position.set(sp.x + srt.x * slot.lat, sp.y + 0.036, sp.z + srt.z * slot.lat);
      boxG.rotation.y = Math.atan2(stg.x, stg.z);

      const frontBar = new THREE.Mesh(gridFrontGeo, startLineMat);
      frontBar.position.set(0, 0, isHighSpeed ? 1.9 : 0.85);
      const halfW = isHighSpeed ? 0.92 : 0.45;
      const sideL = new THREE.Mesh(gridSideGeo, startLineMat);
      sideL.position.set(-halfW, 0, isHighSpeed ? 1.2 : 0.52);
      const sideR = new THREE.Mesh(gridSideGeo, startLineMat);
      sideR.position.set(halfW, 0, isHighSpeed ? 1.2 : 0.52);
      boxG.add(frontBar, sideL, sideR);
      group.add(boxG);
    });
  }

  // 2. Distance Marker Arches + Finish Line Arch
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.3 });
  disposables.push(postMat);

  const markerStep = isHighSpeed ? 500 : 200;
  for (let dist = markerStep; dist < env.trackLengthMeters - 120; dist += markerStep) {
    const t = dist / env.trackLengthMeters;
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t).normalize();
    const arch = new THREE.Group();
    arch.position.copy(p);
    arch.rotation.y = Math.atan2(tg.x, tg.z);

    const pGeo = new THREE.CylinderGeometry(0.14, 0.16, 4.6, 10);
    const leftP = new THREE.Mesh(pGeo, postMat);
    leftP.position.set(-roadHalfWidth - 0.7, 2.3, 0);
    leftP.castShadow = true;
    const rightP = new THREE.Mesh(pGeo, postMat);
    rightP.position.set(roadHalfWidth + 0.7, 2.3, 0);
    rightP.castShadow = true;

    const bannerGeo = new THREE.BoxGeometry(roadHalfWidth * 2 + 1.8, 1.05, 0.22);
    const bannerTex = createDistanceBannerTexture(`${dist}m MARKER`, maxAnisotropy);
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.45 });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 4.2, 0);
    banner.castShadow = true;

    arch.add(leftP, rightP, banner);
    if (isWaterTrack) {
      const fGeo = new THREE.CylinderGeometry(0.65, 0.7, 0.38, 12);
      const fMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.38 });
      const fL = new THREE.Mesh(fGeo, fMat);
      fL.position.set(-roadHalfWidth - 0.7, 0.14, 0);
      const fR = new THREE.Mesh(fGeo, fMat);
      fR.position.set(roadHalfWidth + 0.7, 0.14, 0);
      arch.add(fL, fR);
      disposables.push(fGeo, fMat);
    }
    group.add(arch);
    disposables.push(pGeo, bannerGeo, bannerTex, bannerMat);
  }

  // Grand Finish Line Arch + Checkered Road Strip + Cheering Spectators!
  const finishT = 0.992;
  const fPos = curve.getPointAt(finishT);
  const fTan = curve.getTangentAt(finishT).normalize();
  const finishArch = new THREE.Group();
  finishArch.position.copy(fPos);
  finishArch.rotation.y = Math.atan2(fTan.x, fTan.z);

  const trussMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.78, roughness: 0.24 });
  const pillarGeo = new THREE.BoxGeometry(0.55, 6.4, 0.55);
  const lPillar = new THREE.Mesh(pillarGeo, trussMat);
  lPillar.position.set(-roadHalfWidth - 0.9, 3.2, 0);
  lPillar.castShadow = true;
  const rPillar = new THREE.Mesh(pillarGeo, trussMat);
  rPillar.position.set(roadHalfWidth + 0.9, 3.2, 0);
  rPillar.castShadow = true;

  const trussTopBarGeo = new THREE.BoxGeometry(roadHalfWidth * 2 + 2.6, 0.24, 0.56);
  const trussTopBar = new THREE.Mesh(trussTopBarGeo, gantrySteelMat);
  trussTopBar.position.set(0, 6.55, 0);
  trussTopBar.castShadow = true;

  const finishTex = createFinishBannerTexture(maxAnisotropy);
  const finishBannerGeo = new THREE.BoxGeometry(roadHalfWidth * 2 + 2.4, 2.1, 0.45);
  const finishBannerMat = new THREE.MeshStandardMaterial({ map: finishTex, roughness: 0.35 });
  const finishBanner = new THREE.Mesh(finishBannerGeo, finishBannerMat);
  finishBanner.position.set(0, 5.4, 0);
  finishBanner.castShadow = true;

  // Checkered road line strip (skipped on open ocean water, replaced with orange finish pontoons)
  const stripGeo = new THREE.PlaneGeometry(roadHalfWidth * 2, 1.6);
  stripGeo.rotateX(-Math.PI / 2);
  const stripMat = new THREE.MeshStandardMaterial({
    map: finishTex,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const stripMesh = new THREE.Mesh(stripGeo, stripMat);
  stripMesh.position.set(0, 0.04, 0);

  finishArch.add(lPillar, rPillar, trussTopBar, finishBanner);
  if (!isWaterTrack) {
    finishArch.add(stripMesh);
  } else {
    const finFloatGeo = new THREE.BoxGeometry(1.75, 0.48, 3.0);
    const finFloatMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38 });
    const ffL = new THREE.Mesh(finFloatGeo, finFloatMat);
    ffL.position.set(-roadHalfWidth - 0.9, 0.16, 0);
    const ffR = new THREE.Mesh(finFloatGeo, finFloatMat);
    ffR.position.set(roadHalfWidth + 0.9, 0.16, 0);
    finishArch.add(ffL, ffR);
    disposables.push(finFloatGeo, finFloatMat);
  }
  group.add(finishArch);
  disposables.push(trussMat, pillarGeo, trussTopBarGeo, finishTex, finishBannerGeo, finishBannerMat, stripGeo, stripMat);

  // Cheering Fans & Trackside Crowd (Start Grid, Trackside Fan Zones, Stadium Stands, Finish Line)
  const fRight = new THREE.Vector3().crossVectors(up, fTan).normalize();

  const fans: FanEntry[] = [];
  const barrierPositions: { x: number; y: number; z: number; yaw: number }[] = [];
  let flagCounter = 0;

  const pushFan = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    distMeters: number,
    allowFlag: boolean
  ) => {
    const hasFlag = allowFlag && fans.length % 5 === 0;
    fans.push({
      x,
      y,
      z,
      yaw,
      scale: 0.88 + Math.random() * 0.24,
      phase: Math.random() * Math.PI * 2,
      distMeters,
      flagIdx: hasFlag ? flagCounter++ : -1,
    });
  };

  // 2a. Start Grid Fan Zone (visible in showcase & launch)
  for (let i = 0; i < 44; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2) % 2;
    const dist = 3 + Math.floor(i / 4) * 3.4 + (Math.random() - 0.5) * 0.8;
    const t = THREE.MathUtils.clamp(dist / totalLength, 0, 1);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t).normalize();
    const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
    const lateral = side * (roadHalfWidth + 2.3 + row * 1.05 + (Math.random() - 0.5) * 0.35);
    const yaw = Math.atan2(-rt.x * side, -rt.z * side);
    pushFan(p.x + rt.x * lateral, p.y - 0.05, p.z + rt.z * lateral, yaw, dist, true);
  }
  for (let b = 0; b < 6; b++) {
    const side = b % 2 === 0 ? -1 : 1;
    const dist = 6 + Math.floor(b / 2) * 14;
    const t = THREE.MathUtils.clamp(dist / totalLength, 0, 1);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t).normalize();
    const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
    const lat = side * (roadHalfWidth + 1.55);
    barrierPositions.push({
      x: p.x + rt.x * lat,
      y: p.y + 0.45,
      z: p.z + rt.z * lat,
      yaw: Math.atan2(tg.x, tg.z) + Math.PI / 2,
    });
  }

  // 2b. Trackside Fan Zones along the route
  const fanZoneStep = isHighSpeed ? 260 : 145;
  for (let zoneDist = isHighSpeed ? 220 : 125; zoneDist < totalLength - 95; zoneDist += fanZoneStep) {
    const side = Math.round(zoneDist / fanZoneStep) % 2 === 0 ? 1 : -1;
    const clusterSize = isHighSpeed ? 24 : 18;
    for (let j = 0; j < clusterSize; j++) {
      const row = j % 2;
      const dist = zoneDist + Math.floor(j / 2) * 2.35 + (Math.random() - 0.5) * 0.6;
      const t = THREE.MathUtils.clamp(dist / totalLength, 0, 1);
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const lateral = side * (roadHalfWidth + 2.3 + row * 1.05 + (Math.random() - 0.5) * 0.35);
      const yaw = Math.atan2(-rt.x * side, -rt.z * side);
      pushFan(p.x + rt.x * lateral, p.y - 0.05, p.z + rt.z * lateral, yaw, dist, true);
    }

    // Trackside crowd barriers / floating spectator decks in front of the fan zone
    for (let b = 0; b < 3; b++) {
      const bDist = zoneDist + 3 + b * 8.5;
      const t = THREE.MathUtils.clamp(bDist / totalLength, 0, 1);
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const lat = side * (roadHalfWidth + 1.55);
      barrierPositions.push({
        x: p.x + rt.x * lat,
        y: p.y + 0.45,
        z: p.z + rt.z * lat,
        yaw: Math.atan2(tg.x, tg.z) + Math.PI / 2,
      });
    }
  }

  // 2c. Extra Stadium Grandstand Spectators (for stadium course)
  if (!isWaterTrack && env.id === 'stadium') {
    const standFans = isF1 ? 220 : 120;
    for (let i = 0; i < standFans; i++) {
      const t = (i + 0.3) / standFans;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const lateral = side * (roadHalfWidth + 6.2 + (i % 3) * 1.8);
      const yaw = Math.atan2(-rt.x * side, -rt.z * side);
      pushFan(
        p.x + rt.x * lateral,
        p.y + 7.2,
        p.z + rt.z * lateral,
        yaw,
        t * totalLength,
        i % 3 === 0
      );
    }
  }

  // 2d. Grand Finish Line Cheering Crowd
  const finishCrowdCount = 120;
  for (let i = 0; i < finishCrowdCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2) % 3;
    const along = (Math.floor(i / 6) - 10) * 2.1;
    const lateral = side * (roadHalfWidth + 2.25 + row * 1.05 + (Math.random() - 0.5) * 0.35);
    const yaw = Math.atan2(-fRight.x * side, -fRight.z * side);
    pushFan(
      fPos.x + fRight.x * lateral + fTan.x * along,
      fPos.y - 0.05,
      fPos.z + fRight.z * lateral + fTan.z * along,
      yaw,
      totalLength * finishT + along,
      true
    );
  }

  // Build Instanced Multi-Part Fan Meshes (Legs, Torso, Head, Caps, Cheering Arms, Flags, Barriers)
  const totalFans = fans.length;
  const fanLegGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.56, 8);
  const fanLegMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 });
  const fanTorsoGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.58, 8);
  const fanTorsoMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 });
  const fanHeadGeo = new THREE.SphereGeometry(0.16, 10, 10);
  const fanHeadMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.02 });
  const fanCapGeo = new THREE.SphereGeometry(0.168, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const fanCapMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.05 });
  const fanArmGeo = new THREE.CapsuleGeometry(0.052, 0.34, 4, 6);
  const fanArmMat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05 });

  const fanLegs = new THREE.InstancedMesh(fanLegGeo, fanLegMat, totalFans);
  const fanTorsos = new THREE.InstancedMesh(fanTorsoGeo, fanTorsoMat, totalFans);
  const fanHeads = new THREE.InstancedMesh(fanHeadGeo, fanHeadMat, totalFans);
  const fanCaps = new THREE.InstancedMesh(fanCapGeo, fanCapMat, totalFans);
  const fanArms = new THREE.InstancedMesh(fanArmGeo, fanArmMat, totalFans * 2);
  fanTorsos.castShadow = true;
  fanLegs.castShadow = true;

  const skinPalette = [0xf5d0b5, 0xe8b896, 0xc68b59, 0x8d5524, 0xf2c9a0];
  const teamPalette = [
    clubColors?.primary ?? '#ef4444',
    clubColors?.secondary ?? '#f8fafc',
    clubColors?.accent ?? '#f59e0b',
    '#2563eb',
    '#10b981',
    '#f59e0b',
    '#e11d48',
    '#ffffff',
  ];

  for (let i = 0; i < totalFans; i++) {
    const jerseyHex = teamPalette[i % teamPalette.length];
    color.set(jerseyHex);
    fanTorsos.setColorAt(i, color);
    fanCaps.setColorAt(i, color);
    fanArms.setColorAt(i * 2, color);
    fanArms.setColorAt(i * 2 + 1, color);

    color.setHex(skinPalette[i % skinPalette.length]);
    fanHeads.setColorAt(i, color);
  }
  if (fanTorsos.instanceColor) fanTorsos.instanceColor.needsUpdate = true;
  if (fanCaps.instanceColor) fanCaps.instanceColor.needsUpdate = true;
  if (fanHeads.instanceColor) fanHeads.instanceColor.needsUpdate = true;
  if (fanArms.instanceColor) fanArms.instanceColor.needsUpdate = true;
  fanLegs.frustumCulled = false;
  fanTorsos.frustumCulled = false;
  fanHeads.frustumCulled = false;
  fanCaps.frustumCulled = false;
  fanArms.frustumCulled = false;
  group.add(fanLegs, fanTorsos, fanHeads, fanCaps, fanArms);
  disposables.push(
    fanLegGeo,
    fanLegMat,
    fanTorsoGeo,
    fanTorsoMat,
    fanHeadGeo,
    fanHeadMat,
    fanCapGeo,
    fanCapMat,
    fanArmGeo,
    fanArmMat
  );

  // Supporter Flags for Flag-Waving Fans
  const totalFlags = flagCounter;
  let fanPoles: THREE.InstancedMesh | null = null;
  let fanFlags: THREE.InstancedMesh | null = null;
  if (totalFlags > 0) {
    const fPoleGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.55, 6);
    const fPoleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.35 });
    const fClothGeo = new THREE.BoxGeometry(0.58, 0.36, 0.04);
    const fClothMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 });

    fanPoles = new THREE.InstancedMesh(fPoleGeo, fPoleMat, totalFlags);
    fanFlags = new THREE.InstancedMesh(fClothGeo, fClothMat, totalFlags);
    for (let i = 0; i < totalFlags; i++) {
      color.set(teamPalette[i % 3]);
      fanFlags.setColorAt(i, color);
    }
    if (fanFlags.instanceColor) fanFlags.instanceColor.needsUpdate = true;
    fanPoles.frustumCulled = false;
    fanFlags.frustumCulled = false;
    group.add(fanPoles, fanFlags);
    disposables.push(fPoleGeo, fPoleMat, fClothGeo, fClothMat);
  }

  // Crowd Safety Barriers (or Floating Spectator Pontoon Decks in Ocean Mode)
  if (barrierPositions.length > 0) {
    if (isWaterTrack) {
      const deckGeo = new THREE.BoxGeometry(3.8, 0.32, 8.6);
      const deckMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 });
      const decks = new THREE.InstancedMesh(deckGeo, deckMat, barrierPositions.length);
      decks.receiveShadow = true;
      for (let i = 0; i < barrierPositions.length; i++) {
        const bp = barrierPositions[i];
        // Center floating dock slightly outward under the fan rows
        const outX = Math.cos(bp.yaw - Math.PI / 2);
        const outZ = -Math.sin(bp.yaw - Math.PI / 2);
        dummy.position.set(bp.x + outX * 1.4, bp.y - 0.44, bp.z + outZ * 1.4);
        dummy.rotation.set(0, bp.yaw - Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        decks.setMatrixAt(i, dummy.matrix);
      }
      decks.instanceMatrix.needsUpdate = true;
      decks.computeBoundingSphere();
      group.add(decks);
      disposables.push(deckGeo, deckMat);
    } else {
      const cBarGeo = new THREE.BoxGeometry(0.14, 0.92, 6.2);
      const cBarMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.45,
        metalness: 0.35,
      });
      const cBars = new THREE.InstancedMesh(cBarGeo, cBarMat, barrierPositions.length);
      cBars.castShadow = true;
      cBars.receiveShadow = true;
      for (let i = 0; i < barrierPositions.length; i++) {
        const bp = barrierPositions[i];
        dummy.position.set(bp.x, bp.y, bp.z);
        dummy.rotation.set(0, bp.yaw - Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cBars.setMatrixAt(i, dummy.matrix);
        color.set(i % 2 === 0 ? clubColors?.primary ?? '#0ea5e9' : '#f8fafc');
        cBars.setColorAt(i, color);
      }
      cBars.instanceMatrix.needsUpdate = true;
      if (cBars.instanceColor) cBars.instanceColor.needsUpdate = true;
      cBars.computeBoundingSphere();
      group.add(cBars);
      disposables.push(cBarGeo, cBarMat);
    }
  }

  // 2e. CaseOh VIP Superfans (composite 11-part 3D character at Start Grid, Mid-Course Fan Zone & Finish Line)
  interface CaseOhSpot {
    root: THREE.Group;
    bodyGroup: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    baseY: number;
    distMeters: number;
    phase: number;
  }
  const caseOhSpots: CaseOhSpot[] = [];

  const coTagTex = createCaseOhTagTexture();
  const coSignTex = createCaseOhSignTexture();
  const coHoodieMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.78, metalness: 0.04 });
  const coPocketMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.85, metalness: 0.04 });
  const coPantsMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.05 });
  const coShoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.08 });
  const coSkinMat = new THREE.MeshStandardMaterial({ color: 0xf2c5a6, roughness: 0.62, metalness: 0.02 });
  const coGingerMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.88, metalness: 0.04 });
  const coHeadsetBandMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 });
  const coHeadsetCupMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.55 });
  const coEyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
  const coSignBoardMat = new THREE.MeshStandardMaterial({ map: coSignTex, roughness: 0.55 });
  const coTagMat = new THREE.SpriteMaterial({ map: coTagTex, transparent: true, depthWrite: false });

  const coLegGeo = new THREE.CylinderGeometry(0.19, 0.17, 0.62, 10);
  const coShoeGeo = new THREE.BoxGeometry(0.24, 0.14, 0.36);
  const coTorsoGeo = new THREE.SphereGeometry(0.62, 16, 14);
  const coPocketGeo = new THREE.BoxGeometry(0.56, 0.24, 0.18);
  const coHoodGeo = new THREE.TorusGeometry(0.27, 0.09, 8, 16);
  const coHeadGeo = new THREE.SphereGeometry(0.28, 14, 12);
  const coHairGeo = new THREE.SphereGeometry(0.295, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const coBeardGeo = new THREE.SphereGeometry(0.295, 14, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const coEyeGeo = new THREE.SphereGeometry(0.03, 6, 6);
  const coHeadbandGeo = new THREE.TorusGeometry(0.31, 0.032, 8, 16, Math.PI);
  const coEarcupGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10);
  const coMicGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6);
  const coArmGeo = new THREE.CapsuleGeometry(0.11, 0.42, 4, 8);
  const coHandGeo = new THREE.SphereGeometry(0.1, 8, 8);
  const coSignStickGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6);
  const coSignBoardGeo = new THREE.BoxGeometry(0.92, 0.58, 0.04);

  disposables.push(
    coTagTex,
    coSignTex,
    coHoodieMat,
    coPocketMat,
    coPantsMat,
    coShoeMat,
    coSkinMat,
    coGingerMat,
    coHeadsetBandMat,
    coHeadsetCupMat,
    coEyeMat,
    coSignBoardMat,
    coTagMat,
    coLegGeo,
    coShoeGeo,
    coTorsoGeo,
    coPocketGeo,
    coHoodGeo,
    coHeadGeo,
    coHairGeo,
    coBeardGeo,
    coEyeGeo,
    coHeadbandGeo,
    coEarcupGeo,
    coMicGeo,
    coArmGeo,
    coHandGeo,
    coSignStickGeo,
    coSignBoardGeo
  );

  const buildCaseOhAt = (distMeters: number, side: number, phase: number) => {
    const t = THREE.MathUtils.clamp(distMeters / totalLength, 0, 1);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t).normalize();
    const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
    const lat = side * (roadHalfWidth + 2.35);
    const yaw = Math.atan2(-rt.x * side, -rt.z * side);

    const root = new THREE.Group();
    root.position.set(p.x + rt.x * lat, p.y - 0.04, p.z + rt.z * lat);
    root.rotation.y = yaw;

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Legs & sneakers
    [-0.24, 0.24].forEach((lx) => {
      const leg = new THREE.Mesh(coLegGeo, coPantsMat);
      leg.position.set(lx, 0.34, 0);
      leg.castShadow = true;
      const shoe = new THREE.Mesh(coShoeGeo, coShoeMat);
      shoe.position.set(lx, 0.07, 0.06);
      shoe.castShadow = true;
      bodyGroup.add(leg, shoe);
    });

    // Broad blue hoodie torso + kangaroo pocket + hood collar
    const torso = new THREE.Mesh(coTorsoGeo, coHoodieMat);
    torso.position.set(0, 1.12, 0);
    torso.scale.set(1.16, 1.04, 0.96);
    torso.castShadow = true;
    const pocket = new THREE.Mesh(coPocketGeo, coPocketMat);
    pocket.position.set(0, 0.92, 0.52);
    const hood = new THREE.Mesh(coHoodGeo, coHoodieMat);
    hood.position.set(0, 1.66, -0.04);
    hood.rotation.x = Math.PI / 2;
    bodyGroup.add(torso, pocket, hood);

    // Head, ginger hair, full ginger beard, eyes & streamer headset
    const head = new THREE.Mesh(coHeadGeo, coSkinMat);
    head.position.set(0, 1.98, 0.02);
    head.castShadow = true;
    const hair = new THREE.Mesh(coHairGeo, coGingerMat);
    hair.position.set(0, 2.01, 0.01);
    const beard = new THREE.Mesh(coBeardGeo, coGingerMat);
    beard.position.set(0, 1.96, 0.04);
    beard.scale.set(1.03, 1.05, 1.06);

    const eyeL = new THREE.Mesh(coEyeGeo, coEyeMat);
    eyeL.position.set(-0.09, 2.02, 0.27);
    const eyeR = new THREE.Mesh(coEyeGeo, coEyeMat);
    eyeR.position.set(0.09, 2.02, 0.27);

    const headband = new THREE.Mesh(coHeadbandGeo, coHeadsetBandMat);
    headband.position.set(0, 2.02, 0.02);
    const cupL = new THREE.Mesh(coEarcupGeo, coHeadsetCupMat);
    cupL.position.set(-0.3, 1.99, 0.02);
    cupL.rotation.z = Math.PI / 2;
    const cupR = new THREE.Mesh(coEarcupGeo, coHeadsetCupMat);
    cupR.position.set(0.3, 1.99, 0.02);
    cupR.rotation.z = Math.PI / 2;
    const mic = new THREE.Mesh(coMicGeo, coHeadsetBandMat);
    mic.position.set(0.21, 1.88, 0.16);
    mic.rotation.set(0.85, 0, -0.55);

    bodyGroup.add(head, hair, beard, eyeL, eyeR, headband, cupL, cupR, mic);

    // Left waving arm
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.68, 1.46, 0);
    const lSleeve = new THREE.Mesh(coArmGeo, coHoodieMat);
    lSleeve.position.set(-0.08, 0.2, 0);
    lSleeve.rotation.z = 0.28;
    lSleeve.castShadow = true;
    const lHand = new THREE.Mesh(coHandGeo, coSkinMat);
    lHand.position.set(-0.18, 0.45, 0);
    leftArm.add(lSleeve, lHand);
    bodyGroup.add(leftArm);

    // Right arm holding cheering sign
    const rightArm = new THREE.Group();
    rightArm.position.set(0.68, 1.46, 0);
    const rSleeve = new THREE.Mesh(coArmGeo, coHoodieMat);
    rSleeve.position.set(0.08, 0.2, 0.04);
    rSleeve.rotation.z = -0.25;
    rSleeve.castShadow = true;
    const rHand = new THREE.Mesh(coHandGeo, coSkinMat);
    rHand.position.set(0.16, 0.45, 0.08);
    const stick = new THREE.Mesh(coSignStickGeo, coHeadsetBandMat);
    stick.position.set(0.16, 0.72, 0.1);
    const sign = new THREE.Mesh(coSignBoardGeo, coSignBoardMat);
    sign.position.set(0.16, 1.24, 0.1);
    sign.castShadow = true;
    rightArm.add(rSleeve, rHand, stick, sign);
    bodyGroup.add(rightArm);

    // Floating Nameplate Tag
    const tag = new THREE.Sprite(coTagMat);
    tag.position.set(0, 2.75, 0);
    tag.scale.set(1.42, 0.37, 1);
    bodyGroup.add(tag);

    if (isWaterTrack) {
      const raftGeo = new THREE.BoxGeometry(2.6, 0.24, 2.6);
      const raftMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
      const raft = new THREE.Mesh(raftGeo, raftMat);
      raft.position.set(0, -0.06, 0);
      root.add(raft);
      disposables.push(raftGeo, raftMat);
    }

    group.add(root);
    caseOhSpots.push({
      root,
      bodyGroup,
      leftArm,
      rightArm,
      baseY: root.position.y,
      distMeters,
      phase,
    });
  };

  buildCaseOhAt(isHighSpeed ? 18 : 11, 1, 0);
  buildCaseOhAt(totalLength * 0.5, -1, 1.7);
  buildCaseOhAt(totalLength * finishT - 4, 1, 3.1);

  // Helper to position/animate fans (initially called at t=0, then live in updateFans)
  const updateFans = (
    elapsedSeconds: number,
    playerDistanceMeters: number,
    forceAll = false,
    player2DistanceMeters?: number
  ) => {
    let anyUpdated = false;
    for (let i = 0; i < totalFans; i++) {
      const f = fans[i];
      const d1 = Math.abs(f.distMeters - playerDistanceMeters);
      const d2 =
        player2DistanceMeters !== undefined
          ? Math.abs(f.distMeters - player2DistanceMeters)
          : Infinity;
      const minD = Math.min(d1, d2);
      const nearPlayer = minD < 210;
      if (!forceAll && !nearPlayer) continue;

      anyUpdated = true;
      const excitement = minD < 75 ? 1.0 : 0.45;
      const jump = Math.abs(Math.sin(elapsedSeconds * 6.8 + f.phase)) * 0.24 * excitement;
      const armWave = Math.sin(elapsedSeconds * 8.5 + f.phase) * 0.36 * excitement;
      const sc = f.scale;

      // Legs
      _fanDummy.position.set(f.x, f.y + (0.28 + jump * 0.6) * sc, f.z);
      _fanDummy.rotation.set(0, f.yaw, 0);
      _fanDummy.scale.set(sc, sc, sc);
      _fanDummy.updateMatrix();
      fanLegs.setMatrixAt(i, _fanDummy.matrix);

      // Torso
      _fanDummy.position.set(f.x, f.y + (0.78 + jump) * sc, f.z);
      _fanDummy.rotation.set(0, f.yaw, 0);
      _fanDummy.scale.set(sc, sc, sc);
      _fanDummy.updateMatrix();
      fanTorsos.setMatrixAt(i, _fanDummy.matrix);

      // Head & Cap
      _fanDummy.position.set(f.x, f.y + (1.24 + jump) * sc, f.z);
      _fanDummy.rotation.set(0, f.yaw, 0);
      _fanDummy.scale.set(sc, sc, sc);
      _fanDummy.updateMatrix();
      fanHeads.setMatrixAt(i, _fanDummy.matrix);
      _fanDummy.position.set(f.x, f.y + (1.26 + jump) * sc, f.z);
      _fanDummy.updateMatrix();
      fanCaps.setMatrixAt(i, _fanDummy.matrix);

      // Left & Right Cheering Arms
      const cosY = Math.cos(f.yaw);
      const sinY = Math.sin(f.yaw);
      const armSpread = 0.24 * sc;

      _fanDummy.position.set(
        f.x - cosY * armSpread,
        f.y + (1.08 + jump) * sc,
        f.z + sinY * armSpread
      );
      _fanDummy.rotation.set(0, f.yaw, 0.42 + armWave);
      _fanDummy.scale.set(sc, sc, sc);
      _fanDummy.updateMatrix();
      fanArms.setMatrixAt(i * 2, _fanDummy.matrix);

      _fanDummy.position.set(
        f.x + cosY * armSpread,
        f.y + (1.08 + jump) * sc,
        f.z - sinY * armSpread
      );
      _fanDummy.rotation.set(0, f.yaw, -0.42 - armWave);
      _fanDummy.scale.set(sc, sc, sc);
      _fanDummy.updateMatrix();
      fanArms.setMatrixAt(i * 2 + 1, _fanDummy.matrix);

      // Optional Supporter Flag
      if (f.flagIdx >= 0 && fanPoles && fanFlags) {
        const flagTilt = Math.sin(elapsedSeconds * 5.2 + f.phase) * 0.28;
        const px = f.x + cosY * 0.32 * sc;
        const pz = f.z - sinY * 0.32 * sc;

        _fanDummy.position.set(px, f.y + (1.35 + jump) * sc, pz);
        _fanDummy.rotation.set(flagTilt * 0.3, f.yaw, flagTilt);
        _fanDummy.scale.set(sc, sc, sc);
        _fanDummy.updateMatrix();
        fanPoles.setMatrixAt(f.flagIdx, _fanDummy.matrix);

        _fanDummy.position.set(
          px - Math.sin(flagTilt) * 0.65 * sc + cosY * 0.28 * sc,
          f.y + (1.92 + jump) * sc,
          pz - sinY * 0.28 * sc
        );
        _fanDummy.rotation.set(0, f.yaw + flagTilt * 0.5, flagTilt * 0.7);
        _fanDummy.scale.set(sc, sc, sc);
        _fanDummy.updateMatrix();
        fanFlags.setMatrixAt(f.flagIdx, _fanDummy.matrix);
      }
    }

    if (anyUpdated) {
      fanLegs.instanceMatrix.needsUpdate = true;
      fanTorsos.instanceMatrix.needsUpdate = true;
      fanHeads.instanceMatrix.needsUpdate = true;
      fanCaps.instanceMatrix.needsUpdate = true;
      fanArms.instanceMatrix.needsUpdate = true;
      if (fanPoles) fanPoles.instanceMatrix.needsUpdate = true;
      if (fanFlags) fanFlags.instanceMatrix.needsUpdate = true;
    }

    // Animate CaseOh VIP Superfans
    for (let i = 0; i < caseOhSpots.length; i++) {
      const co = caseOhSpots[i];
      const d1 = Math.abs(co.distMeters - playerDistanceMeters);
      const d2 =
        player2DistanceMeters !== undefined
          ? Math.abs(co.distMeters - player2DistanceMeters)
          : Infinity;
      const minD = Math.min(d1, d2);
      if (!forceAll && minD > 220) continue;
      const excited = minD < 75 ? 1.0 : 0.45;
      const bounce = Math.abs(Math.sin(elapsedSeconds * 5.6 + co.phase)) * 0.28 * excited;
      const squash = 1 - Math.sin(elapsedSeconds * 11.2 + co.phase) * 0.04 * excited;
      co.bodyGroup.position.y = bounce;
      co.bodyGroup.scale.set(1 + (1 - squash) * 0.4, squash, 1 + (1 - squash) * 0.4);
      co.leftArm.rotation.z = 0.22 + Math.sin(elapsedSeconds * 8.2 + co.phase) * 0.42 * excited;
      co.rightArm.rotation.z = -0.1 + Math.cos(elapsedSeconds * 6.4 + co.phase) * 0.2 * excited;
    }
  };
  updateFans(0, 0, true);

  // 3. Environment-Specific Stylized Arcade 3D Scenery
  const addTrees = (
    count: number,
    minOffset: number,
    maxOffset: number,
    scaleMult = 1.0,
    style: 'conifer' | 'leafy' = 'conifer'
  ) => {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.29, 3.2, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.88 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    trunks.castShadow = true;

    if (style === 'conifer') {
      const lowerGeo = new THREE.ConeGeometry(2.05, 3.6, 9);
      const midGeo = new THREE.ConeGeometry(1.55, 3.2, 9);
      const upperGeo = new THREE.ConeGeometry(1.05, 2.7, 8);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x22a34a, roughness: 0.76 });
      const lowerCrowns = new THREE.InstancedMesh(lowerGeo, crownMat, count);
      const midCrowns = new THREE.InstancedMesh(midGeo, crownMat, count);
      const upperCrowns = new THREE.InstancedMesh(upperGeo, crownMat, count);
      lowerCrowns.castShadow = true;
      midCrowns.castShadow = true;
      upperCrowns.castShadow = true;

      for (let i = 0; i < count; i++) {
        const t = (i + Math.random() * 0.7) / count;
        const p = curve.getPointAt(t);
        const tg = curve.getTangentAt(t).normalize();
        const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
        const side = i % 2 === 0 ? 1 : -1;
        const dist = minOffset + Math.random() * (maxOffset - minOffset);
        const sc = (0.78 + Math.random() * 0.58) * scaleMult;
        const rot = Math.random() * Math.PI * 2;
        const lean = (Math.random() - 0.5) * 0.06;

        const px = p.x + rt.x * side * dist;
        const pz = p.z + rt.z * side * dist;
        const py = p.y - 0.15;

        dummy.position.set(px, py + 1.5 * sc, pz);
        dummy.rotation.set(lean, rot, -lean);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 3.4 * sc, pz);
        dummy.updateMatrix();
        lowerCrowns.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 5.1 * sc, pz);
        dummy.rotation.set(lean, rot + 0.6, -lean);
        dummy.updateMatrix();
        midCrowns.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 6.5 * sc, pz);
        dummy.rotation.set(lean, rot + 1.2, -lean);
        dummy.updateMatrix();
        upperCrowns.setMatrixAt(i, dummy.matrix);

        color.setHSL(0.31 + (Math.random() - 0.5) * 0.04, 0.62, 0.36 + Math.random() * 0.14);
        lowerCrowns.setColorAt(i, color);
        color.setHSL(0.31 + (Math.random() - 0.5) * 0.04, 0.65, 0.41 + Math.random() * 0.14);
        midCrowns.setColorAt(i, color);
        upperCrowns.setColorAt(i, color);
      }

      trunks.instanceMatrix.needsUpdate = true;
      lowerCrowns.instanceMatrix.needsUpdate = true;
      midCrowns.instanceMatrix.needsUpdate = true;
      upperCrowns.instanceMatrix.needsUpdate = true;
      if (lowerCrowns.instanceColor) lowerCrowns.instanceColor.needsUpdate = true;
      if (midCrowns.instanceColor) midCrowns.instanceColor.needsUpdate = true;
      if (upperCrowns.instanceColor) upperCrowns.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      lowerCrowns.computeBoundingSphere();
      midCrowns.computeBoundingSphere();
      upperCrowns.computeBoundingSphere();
      group.add(trunks, lowerCrowns, midCrowns, upperCrowns);
      disposables.push(trunkGeo, trunkMat, lowerGeo, midGeo, upperGeo, crownMat);
    } else {
      const canopyGeo = new THREE.IcosahedronGeometry(1.78, 1);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x2ebc54, roughness: 0.74 });
      const crownsA = new THREE.InstancedMesh(canopyGeo, crownMat, count);
      const crownsB = new THREE.InstancedMesh(canopyGeo, crownMat, count);
      const crownsC = new THREE.InstancedMesh(canopyGeo, crownMat, count);
      crownsA.castShadow = true;
      crownsB.castShadow = true;
      crownsC.castShadow = true;

      for (let i = 0; i < count; i++) {
        const t = (i + Math.random() * 0.7) / count;
        const p = curve.getPointAt(t);
        const tg = curve.getTangentAt(t).normalize();
        const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
        const side = i % 2 === 0 ? 1 : -1;
        const dist = minOffset + Math.random() * (maxOffset - minOffset);
        const sc = (0.75 + Math.random() * 0.52) * scaleMult;
        const rot = Math.random() * Math.PI * 2;

        const px = p.x + rt.x * side * dist;
        const pz = p.z + rt.z * side * dist;
        const py = p.y - 0.15;

        dummy.position.set(px, py + 1.5 * sc, pz);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 3.9 * sc, pz);
        dummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.15);
        dummy.updateMatrix();
        crownsA.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px + Math.cos(rot) * 0.9 * sc, py + 4.4 * sc, pz + Math.sin(rot) * 0.9 * sc);
        dummy.scale.set(sc * 0.86, sc * 0.8, sc * 0.86);
        dummy.updateMatrix();
        crownsB.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px - Math.cos(rot + 0.7) * 0.85 * sc, py + 4.15 * sc, pz - Math.sin(rot + 0.7) * 0.85 * sc);
        dummy.scale.set(sc * 0.76, sc * 0.72, sc * 0.76);
        dummy.updateMatrix();
        crownsC.setMatrixAt(i, dummy.matrix);

        color.setHSL(0.3 + (Math.random() - 0.5) * 0.05, 0.64, 0.4 + Math.random() * 0.14);
        crownsA.setColorAt(i, color);
        crownsB.setColorAt(i, color);
        crownsC.setColorAt(i, color);
      }

      trunks.instanceMatrix.needsUpdate = true;
      crownsA.instanceMatrix.needsUpdate = true;
      crownsB.instanceMatrix.needsUpdate = true;
      crownsC.instanceMatrix.needsUpdate = true;
      if (crownsA.instanceColor) crownsA.instanceColor.needsUpdate = true;
      if (crownsB.instanceColor) crownsB.instanceColor.needsUpdate = true;
      if (crownsC.instanceColor) crownsC.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      crownsA.computeBoundingSphere();
      crownsB.computeBoundingSphere();
      crownsC.computeBoundingSphere();
      group.add(trunks, crownsA, crownsB, crownsC);
      disposables.push(trunkGeo, trunkMat, canopyGeo, crownMat);
    }
  };

  if (isWaterTrack) {
    // Open Ocean Scenery: Tropical Volcanic Islands + Palm Groves + Coastal Lighthouses + Anchored Spectator Yachts
    const islandCount = isHighSpeed ? 52 : 28;
    const sandGeo = new THREE.CylinderGeometry(16, 22, 2.6, 12);
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.82 });
    const peakGeo = new THREE.ConeGeometry(13.5, 22, 8);
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78, flatShading: true });
    const palmTGeo = new THREE.CylinderGeometry(0.22, 0.34, 6.2, 7);
    const palmTMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const palmCGeo = new THREE.ConeGeometry(2.6, 1.35, 6);
    const palmCMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });

    const sands = new THREE.InstancedMesh(sandGeo, sandMat, islandCount);
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, islandCount);
    const palmTs = new THREE.InstancedMesh(palmTGeo, palmTMat, islandCount * 2);
    const palmCs = new THREE.InstancedMesh(palmCGeo, palmCMat, islandCount * 2);

    for (let i = 0; i < islandCount; i++) {
      const t = (i + 0.35) / islandCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const dist = roadHalfWidth + 46 + (i % 4) * 26;
      const sc = 0.85 + (i % 5) * 0.25;
      const ix = p.x + rt.x * side * dist;
      const iz = p.z + rt.z * side * dist;

      dummy.position.set(ix, 0.7, iz);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(sc, 1, sc);
      dummy.updateMatrix();
      sands.setMatrixAt(i, dummy.matrix);

      dummy.position.set(ix, 11.2 * sc, iz);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      peaks.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.36 + (i % 3) * 0.03, 0.62, 0.32 + (i % 4) * 0.05);
      peaks.setColorAt(i, color);

      [-1, 1].forEach((pSide, pIdx) => {
        const px = ix + pSide * 9.5 * sc;
        const pz = iz + (pIdx === 0 ? 4 : -4) * sc;
        dummy.position.set(px, 3.6, pz);
        dummy.rotation.set(0.14 * pSide, i + pIdx, -0.14 * pSide);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        palmTs.setMatrixAt(i * 2 + pIdx, dummy.matrix);

        dummy.position.set(px - 0.6 * pSide, 6.8, pz);
        dummy.rotation.set(0, i, Math.PI);
        dummy.updateMatrix();
        palmCs.setMatrixAt(i * 2 + pIdx, dummy.matrix);
      });
    }
    sands.instanceMatrix.needsUpdate = true;
    peaks.instanceMatrix.needsUpdate = true;
    palmTs.instanceMatrix.needsUpdate = true;
    palmCs.instanceMatrix.needsUpdate = true;
    if (peaks.instanceColor) peaks.instanceColor.needsUpdate = true;
    sands.computeBoundingSphere();
    peaks.computeBoundingSphere();
    palmTs.computeBoundingSphere();
    palmCs.computeBoundingSphere();
    group.add(sands, peaks, palmTs, palmCs);
    disposables.push(sandGeo, sandMat, peakGeo, peakMat, palmTGeo, palmTMat, palmCGeo, palmCMat);

    // Coastal Lighthouses on rocky shoals
    const lhCount = isHighSpeed ? 24 : 12;
    const lhRockGeo = new THREE.DodecahedronGeometry(4.2, 0);
    const lhRockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, flatShading: true });
    const lhTowerGeo = new THREE.CylinderGeometry(1.1, 1.85, 14, 12);
    const lhTowerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const lhStripeGeo = new THREE.CylinderGeometry(1.38, 1.65, 4.4, 12);
    const lhStripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const lhBeaconGeo = new THREE.CylinderGeometry(1.05, 1.05, 1.8, 10);
    const lhBeaconMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const lhRocks = new THREE.InstancedMesh(lhRockGeo, lhRockMat, lhCount);
    const lhTowers = new THREE.InstancedMesh(lhTowerGeo, lhTowerMat, lhCount);
    const lhStripes = new THREE.InstancedMesh(lhStripeGeo, lhStripeMat, lhCount);
    const lhBeacons = new THREE.InstancedMesh(lhBeaconGeo, lhBeaconMat, lhCount);

    for (let i = 0; i < lhCount; i++) {
      const t = (i + 0.5) / lhCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? -1 : 1;
      const dist = roadHalfWidth + 16 + (i % 3) * 7;
      const lx = p.x + rt.x * side * dist;
      const lz = p.z + rt.z * side * dist;

      dummy.position.set(lx, 0.8, lz);
      dummy.rotation.set(0, i, 0);
      dummy.scale.set(1.1, 0.65, 1.1);
      dummy.updateMatrix();
      lhRocks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 8.2, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lhTowers.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 8.4, lz);
      dummy.updateMatrix();
      lhStripes.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 15.8, lz);
      dummy.updateMatrix();
      lhBeacons.setMatrixAt(i, dummy.matrix);
    }
    lhRocks.instanceMatrix.needsUpdate = true;
    lhTowers.instanceMatrix.needsUpdate = true;
    lhStripes.instanceMatrix.needsUpdate = true;
    lhBeacons.instanceMatrix.needsUpdate = true;
    lhRocks.computeBoundingSphere();
    lhTowers.computeBoundingSphere();
    lhStripes.computeBoundingSphere();
    lhBeacons.computeBoundingSphere();
    group.add(lhRocks, lhTowers, lhStripes, lhBeacons);
    disposables.push(lhRockGeo, lhRockMat, lhTowerGeo, lhTowerMat, lhStripeGeo, lhStripeMat, lhBeaconGeo, lhBeaconMat);

    // Anchored Spectator Yachts & Regatta Cruisers watching from outside the buoy line
    const yachtCount = isHighSpeed ? 64 : 34;
    const yHullGeo = new THREE.BoxGeometry(2.8, 1.1, 7.6);
    const yHullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const yCabinGeo = new THREE.BoxGeometry(2.0, 1.15, 3.8);
    const yCabinMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 });
    applyFloatingBobShader(yHullMat, waveTimeUniform, oceanWaveScale, 'ocean-yacht-hull-v1');
    applyFloatingBobShader(yCabinMat, waveTimeUniform, oceanWaveScale, 'ocean-yacht-cabin-v1');
    const yHulls = new THREE.InstancedMesh(yHullGeo, yHullMat, yachtCount);
    const yCabins = new THREE.InstancedMesh(yCabinGeo, yCabinMat, yachtCount);
    yHulls.castShadow = true;

    for (let i = 0; i < yachtCount; i++) {
      const t = (i + 0.25) / yachtCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const dist = roadHalfWidth + 8.5 + (i % 3) * 5.2;
      const yaw = Math.atan2(tg.x, tg.z) + (i % 2 === 0 ? 0.18 : -0.18);
      const yx = p.x + rt.x * side * dist;
      const yz = p.z + rt.z * side * dist;

      dummy.position.set(yx, 0.35, yz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      yHulls.setMatrixAt(i, dummy.matrix);

      dummy.position.set(yx, 1.3, yz);
      dummy.updateMatrix();
      yCabins.setMatrixAt(i, dummy.matrix);

      color.setHex(i % 3 === 0 ? 0x0284c7 : i % 3 === 1 ? 0x10b981 : 0xf59e0b);
      yCabins.setColorAt(i, color);
    }
    yHulls.instanceMatrix.needsUpdate = true;
    yCabins.instanceMatrix.needsUpdate = true;
    if (yCabins.instanceColor) yCabins.instanceColor.needsUpdate = true;
    yHulls.computeBoundingSphere();
    yCabins.computeBoundingSphere();
    group.add(yHulls, yCabins);
    disposables.push(yHullGeo, yHullMat, yCabinGeo, yCabinMat);
  } else if (env.id === 'city') {
    // Urban buildings on both sides + streetlamps + boulevard trees
    const bCount = isF1 ? 156 : 84;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bTex = createBuildingTexture(1);
    const bMat = new THREE.MeshStandardMaterial({
      map: bTex,
      roughness: 0.5,
      metalness: 0.12,
      envMapIntensity: 0.65,
    });
    const bInst = new THREE.InstancedMesh(bGeo, bMat, bCount);
    bInst.castShadow = true;
    bInst.receiveShadow = true;

    for (let i = 0; i < bCount; i++) {
      const t = i / bCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const w = 10 + Math.random() * 8;
      const d = 10 + Math.random() * 10;
      const h = 16 + Math.random() * 34;
      const dist = roadHalfWidth + 11 + Math.random() * 12;

      dummy.position.set(p.x + rt.x * side * dist, p.y + h * 0.5 - 0.2, p.z + rt.z * side * dist);
      dummy.rotation.set(0, Math.atan2(tg.x, tg.z), 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.58, 0.15, 0.72 + Math.random() * 0.22);
      bInst.setColorAt(i, color);
    }
    bInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    bInst.computeBoundingSphere();
    group.add(bInst);
    disposables.push(bGeo, bTex, bMat);

    // Streetlamps with cantilevered arms + luminaire heads
    const lampCount = isF1 ? 140 : 70;
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.13, 6.2, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.28 });
    const armGeo = new THREE.BoxGeometry(1.15, 0.1, 0.12);
    const lampHeadGeo = new THREE.BoxGeometry(0.55, 0.14, 0.28);
    const lampHeadMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfff4d6,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, lampCount);
    const lampHeads = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, lampCount);

    for (let i = 0; i < lampCount; i++) {
      const t = i / lampCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const yaw = Math.atan2(tg.x, tg.z);
      const lx = p.x + rt.x * side * (roadHalfWidth + 1.85);
      const lz = p.z + rt.z * side * (roadHalfWidth + 1.85);

      dummy.position.set(lx, p.y + 3.0, lz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx - rt.x * side * 0.55, p.y + 6.08, lz - rt.z * side * 0.55);
      dummy.updateMatrix();
      arms.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx - rt.x * side * 1.05, p.y + 6.0, lz - rt.z * side * 1.05);
      dummy.updateMatrix();
      lampHeads.setMatrixAt(i, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    lampHeads.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    arms.computeBoundingSphere();
    lampHeads.computeBoundingSphere();
    group.add(poles, arms, lampHeads);
    disposables.push(poleGeo, poleMat, armGeo, lampHeadGeo, lampHeadMat);

    addTrees(isF1 ? 115 : 60, roadHalfWidth + 3.2, roadHalfWidth + 6.5, 0.8, 'leafy');
  } else if (env.id === 'mountain') {
    // Towering alpine mountain peaks + boulders + alpine pines
    const peakCount = isF1 ? 96 : 52;
    const peakGeo = new THREE.ConeGeometry(28, 64, 7);
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.9, flatShading: true });
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
    for (let i = 0; i < peakCount; i++) {
      const t = i / peakCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const dist = roadHalfWidth + 36 + Math.random() * 50;
      const sc = 0.8 + Math.random() * 1.1;

      dummy.position.set(p.x + rt.x * side * dist, p.y + 24 * sc - 10, p.z + rt.z * side * dist);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(sc, sc * (0.9 + Math.random() * 0.6), sc);
      dummy.updateMatrix();
      peaks.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.6, 0.08, 0.42 + Math.random() * 0.25);
      peaks.setColorAt(i, color);
    }
    peaks.instanceMatrix.needsUpdate = true;
    if (peaks.instanceColor) peaks.instanceColor.needsUpdate = true;
    peaks.computeBoundingSphere();
    group.add(peaks);
    disposables.push(peakGeo, peakMat);

    addTrees(isF1 ? 240 : 130, roadHalfWidth + 3.5, roadHalfWidth + 24, 1.05, 'conifer');
  } else if (env.id === 'forest') {
    // Dense towering forest canopy
    addTrees(isF1 ? 460 : 260, roadHalfWidth + 2.8, roadHalfWidth + 34, 1.25, 'conifer');
  } else if (env.id === 'countryside') {
    // Wooden roadside fences + barns + scattered leafy trees
    addTrees(isF1 ? 180 : 95, roadHalfWidth + 5.5, roadHalfWidth + 36, 1.1, 'leafy');

    const barnCount = isF1 ? 30 : 16;
    const barnGeo = new THREE.BoxGeometry(8, 5.5, 11);
    const barnMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 });
    const barnRoofGeo = new THREE.ConeGeometry(7.2, 3.4, 4);
    barnRoofGeo.rotateY(Math.PI / 4);
    const barnRoofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
    const barns = new THREE.InstancedMesh(barnGeo, barnMat, barnCount);
    const barnRoofs = new THREE.InstancedMesh(barnRoofGeo, barnRoofMat, barnCount);
    barns.castShadow = true;
    barnRoofs.castShadow = true;
    for (let i = 0; i < barnCount; i++) {
      const t = (i + 0.5) / barnCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const yaw = Math.atan2(tg.x, tg.z);
      const bx = p.x + rt.x * side * (roadHalfWidth + 18);
      const bz = p.z + rt.z * side * (roadHalfWidth + 18);
      dummy.position.set(bx, p.y + 2.5, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barns.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx, p.y + 6.95, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.95, 1, 1.25);
      dummy.updateMatrix();
      barnRoofs.setMatrixAt(i, dummy.matrix);
    }
    barns.instanceMatrix.needsUpdate = true;
    barnRoofs.instanceMatrix.needsUpdate = true;
    barns.computeBoundingSphere();
    barnRoofs.computeBoundingSphere();
    group.add(barns, barnRoofs);
    disposables.push(barnGeo, barnMat, barnRoofGeo, barnRoofMat);
  } else if (env.id === 'stadium') {
    // Tiered stadium grandstands + overhanging canopy roofs + floodlight towers
    const standCount = isF1 ? 184 : 96;
    const standGeo = new THREE.BoxGeometry(9, 7.2, 16);
    const roofGeo = new THREE.BoxGeometry(10.6, 0.45, 16.4);
    const standMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.15 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.35 });
    const stands = new THREE.InstancedMesh(standGeo, standMat, standCount);
    const roofs = new THREE.InstancedMesh(roofGeo, roofMat, standCount);

    for (let i = 0; i < standCount; i++) {
      const t = i / standCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const yaw = Math.atan2(tg.x, tg.z);

      dummy.position.set(p.x + rt.x * side * (roadHalfWidth + 8.5), p.y + 3.5, p.z + rt.z * side * (roadHalfWidth + 8.5));
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stands.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x + rt.x * side * (roadHalfWidth + 7.6), p.y + 10.6, p.z + rt.z * side * (roadHalfWidth + 7.6));
      dummy.rotation.set(0, yaw, side * 0.1);
      dummy.updateMatrix();
      roofs.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.61, 0.22, 0.25 + (i % 3) * 0.05);
      stands.setColorAt(i, color);
    }
    stands.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    if (stands.instanceColor) stands.instanceColor.needsUpdate = true;
    stands.computeBoundingSphere();
    roofs.computeBoundingSphere();
    group.add(stands, roofs);
    disposables.push(standGeo, roofGeo, standMat, roofMat);

    // Floodlight towers + volumetric light glow cones
    const towerCount = isF1 ? 46 : 24;
    const towerGeo = new THREE.CylinderGeometry(0.28, 0.45, 20, 8);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 });
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);

    const headGeo = new THREE.BoxGeometry(3.2, 1.4, 0.6);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const heads = new THREE.InstancedMesh(headGeo, headMat, towerCount);

    const coneGeo = new THREE.ConeGeometry(8.5, 19, 12, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, towerCount);

    for (let i = 0; i < towerCount; i++) {
      const t = i / towerCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const yaw = Math.atan2(tg.x, tg.z);
      const tx = p.x + rt.x * side * (roadHalfWidth + 14.5);
      const tz = p.z + rt.z * side * (roadHalfWidth + 14.5);

      dummy.position.set(tx, p.y + 10, tz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, p.y + 20, tz);
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx - rt.x * side * 4.5, p.y + 11.2, tz - rt.z * side * 4.5);
      dummy.rotation.set(0, yaw, side * -0.45);
      dummy.updateMatrix();
      cones.setMatrixAt(i, dummy.matrix);
    }
    towers.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    cones.instanceMatrix.needsUpdate = true;
    towers.computeBoundingSphere();
    heads.computeBoundingSphere();
    cones.computeBoundingSphere();
    group.add(towers, heads, cones);
    disposables.push(towerGeo, towerMat, headGeo, headMat, coneGeo, coneMat);
  } else if (env.id === 'desert') {
    // Tiered red sandstone mesas & canyon buttes
    const mesaCount = isF1 ? 82 : 44;
    const mesaBaseGeo = new THREE.CylinderGeometry(13, 21, 22, 8);
    const mesaTopGeo = new THREE.CylinderGeometry(8.5, 11.5, 10, 8);
    const mesaBaseMat = new THREE.MeshStandardMaterial({ color: 0xd96336, roughness: 0.82, flatShading: true });
    const mesaTopMat = new THREE.MeshStandardMaterial({ color: 0xf27d49, roughness: 0.78, flatShading: true });
    const mesaBases = new THREE.InstancedMesh(mesaBaseGeo, mesaBaseMat, mesaCount);
    const mesaTops = new THREE.InstancedMesh(mesaTopGeo, mesaTopMat, mesaCount);

    for (let i = 0; i < mesaCount; i++) {
      const t = i / mesaCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const dist = roadHalfWidth + 32 + Math.random() * 44;
      const sc = 0.75 + Math.random() * 1.1;
      const rot = Math.random() * Math.PI;
      const mx = p.x + rt.x * side * dist;
      const mz = p.z + rt.z * side * dist;

      dummy.position.set(mx, p.y + 9 * sc - 4, mz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesaBases.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mx, p.y + 23 * sc - 4, mz);
      dummy.updateMatrix();
      mesaTops.setMatrixAt(i, dummy.matrix);
    }
    mesaBases.instanceMatrix.needsUpdate = true;
    mesaTops.instanceMatrix.needsUpdate = true;
    mesaBases.computeBoundingSphere();
    mesaTops.computeBoundingSphere();
    group.add(mesaBases, mesaTops);
    disposables.push(mesaBaseGeo, mesaTopGeo, mesaBaseMat, mesaTopMat);

    // Composite Saguaro Cacti (trunk + two arms)
    const cactusCount = isF1 ? 200 : 110;
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x2fb350, roughness: 0.75 });
    const cTrunkGeo = new THREE.CapsuleGeometry(0.32, 3.6, 4, 8);
    const cArmGeo = new THREE.CapsuleGeometry(0.22, 1.35, 4, 8);
    const cTrunks = new THREE.InstancedMesh(cTrunkGeo, cactusMat, cactusCount);
    const cArms = new THREE.InstancedMesh(cArmGeo, cactusMat, cactusCount * 2);
    cTrunks.castShadow = true;
    cArms.castShadow = true;

    for (let i = 0; i < cactusCount; i++) {
      const t = (i + Math.random() * 0.6) / cactusCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const dist = roadHalfWidth + 4 + Math.random() * 24;
      const sc = 0.8 + Math.random() * 0.55;
      const rot = Math.random() * Math.PI * 2;
      const cx = p.x + rt.x * side * dist;
      const cz = p.z + rt.z * side * dist;

      dummy.position.set(cx, p.y + 1.9 * sc, cz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      cTrunks.setMatrixAt(i, dummy.matrix);

      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      dummy.position.set(cx + cosR * 0.55 * sc, p.y + 2.35 * sc, cz - sinR * 0.55 * sc);
      dummy.rotation.set(0, rot, -0.32);
      dummy.updateMatrix();
      cArms.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(cx - cosR * 0.55 * sc, p.y + 1.95 * sc, cz + sinR * 0.55 * sc);
      dummy.rotation.set(0, rot, 0.34);
      dummy.updateMatrix();
      cArms.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    cTrunks.instanceMatrix.needsUpdate = true;
    cArms.instanceMatrix.needsUpdate = true;
    cTrunks.computeBoundingSphere();
    cArms.computeBoundingSphere();
    group.add(cTrunks, cArms);
    disposables.push(cactusMat, cTrunkGeo, cArmGeo);
  } else if (env.id === 'coastal') {
    // Bright arcade ocean water strip along the right coastal side with live 3D waves
    const oceanGeo = new THREE.PlaneGeometry(380, totalLength + 700, 48, 220);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.2,
      metalness: 0.16,
      envMapIntensity: 0.9,
    });
    applyOceanWaveShader(oceanMat, waveTimeUniform, oceanWaveScale, 0x0369a1, 0x38bdf8, 'coastal-ocean-wave-v1');
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(200, -4.5, totalLength * 0.5);
    group.add(oceanMesh);
    disposables.push(oceanGeo, oceanMat);

    // Coastal palm trees (tapered trunks + dual-crossed frond crowns)
    const palmCount = isF1 ? 210 : 115;
    const pTrunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 7.2, 7);
    const pTrunkMat = new THREE.MeshStandardMaterial({ color: 0x9a6b44, roughness: 0.84 });
    const pCrownGeo = new THREE.ConeGeometry(2.8, 1.4, 6);
    const pCrownMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.74 });
    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmCount);
    const pCrowns = new THREE.InstancedMesh(pCrownGeo, pCrownMat, palmCount);
    pTrunks.castShadow = true;
    pCrowns.castShadow = true;

    for (let i = 0; i < palmCount; i++) {
      const t = (i + Math.random() * 0.5) / palmCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 3 === 0 ? 1 : -1; // More palms on cliffside left
      const dist = side === 1 ? roadHalfWidth + 2.8 + Math.random() * 2.5 : roadHalfWidth + 4 + Math.random() * 20;
      const sc = 0.82 + Math.random() * 0.5;
      const tilt = (Math.random() - 0.5) * 0.18;
      const px = p.x + rt.x * side * dist;
      const pz = p.z + rt.z * side * dist;

      dummy.position.set(px, p.y + 3.4 * sc, pz);
      dummy.rotation.set(tilt, Math.random() * Math.PI * 2, tilt);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px + tilt * 2.2 * sc, p.y + 7.1 * sc, pz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, Math.PI);
      dummy.updateMatrix();
      pCrowns.setMatrixAt(i, dummy.matrix);
    }
    pTrunks.instanceMatrix.needsUpdate = true;
    pCrowns.instanceMatrix.needsUpdate = true;
    pTrunks.computeBoundingSphere();
    pCrowns.computeBoundingSphere();
    group.add(pTrunks, pCrowns);
    disposables.push(pTrunkGeo, pTrunkMat, pCrownGeo, pCrownMat);
  } else if (env.id === 'snow') {
    // Snow-capped glacier peaks (dark granite base + crisp snow peak cap)
    const peakCount = isF1 ? 88 : 48;
    const peakGeo = new THREE.ConeGeometry(30, 62, 7);
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x526173, roughness: 0.9, flatShading: true });
    const capGeo = new THREE.ConeGeometry(16, 26, 7);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf1f7fc, roughness: 0.72, flatShading: true });
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
    const caps = new THREE.InstancedMesh(capGeo, capMat, peakCount);

    for (let i = 0; i < peakCount; i++) {
      const t = i / peakCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const dist = roadHalfWidth + 36 + Math.random() * 48;
      const sc = 0.8 + Math.random() * 1.15;
      const rot = Math.random() * Math.PI;
      const mx = p.x + rt.x * side * dist;
      const mz = p.z + rt.z * side * dist;

      dummy.position.set(mx, p.y + 22 * sc - 10, mz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      peaks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mx, p.y + 40 * sc - 10, mz);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    }
    peaks.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    peaks.computeBoundingSphere();
    caps.computeBoundingSphere();
    group.add(peaks, caps);
    disposables.push(peakGeo, peakMat, capGeo, capMat);

    // Frost-dusted pine trees
    const snowTreeCount = isF1 ? 280 : 150;
    const sTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 3.0, 7);
    const sTrunkMat = new THREE.MeshStandardMaterial({ color: 0x453224, roughness: 0.95 });
    const sLowerGeo = new THREE.ConeGeometry(1.9, 4.6, 8);
    const sLowerMat = new THREE.MeshStandardMaterial({ color: 0x20473c, roughness: 0.88 });
    const sSnowGeo = new THREE.ConeGeometry(1.4, 3.0, 8);
    const sSnowMat = new THREE.MeshStandardMaterial({ color: 0xeaf3fa, roughness: 0.78 });
    const sTrunks = new THREE.InstancedMesh(sTrunkGeo, sTrunkMat, snowTreeCount);
    const sLowers = new THREE.InstancedMesh(sLowerGeo, sLowerMat, snowTreeCount);
    const sSnows = new THREE.InstancedMesh(sSnowGeo, sSnowMat, snowTreeCount);
    sTrunks.castShadow = true;
    sLowers.castShadow = true;

    for (let i = 0; i < snowTreeCount; i++) {
      const t = (i + Math.random() * 0.65) / snowTreeCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const dist = roadHalfWidth + 3.4 + Math.random() * 24;
      const sc = 0.75 + Math.random() * 0.65;
      const px = p.x + rt.x * side * dist;
      const pz = p.z + rt.z * side * dist;

      dummy.position.set(px, p.y + 1.4 * sc, pz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      sTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, p.y + 4.1 * sc, pz);
      dummy.updateMatrix();
      sLowers.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, p.y + 5.2 * sc, pz);
      dummy.updateMatrix();
      sSnows.setMatrixAt(i, dummy.matrix);
    }
    sTrunks.instanceMatrix.needsUpdate = true;
    sLowers.instanceMatrix.needsUpdate = true;
    sSnows.instanceMatrix.needsUpdate = true;
    sTrunks.computeBoundingSphere();
    sLowers.computeBoundingSphere();
    sSnows.computeBoundingSphere();
    group.add(sTrunks, sLowers, sSnows);
    disposables.push(sTrunkGeo, sTrunkMat, sLowerGeo, sLowerMat, sSnowGeo, sSnowMat);
  } else if (env.id === 'night') {
    // Bright arcade harbor bay water on the right with subtle rolling bay swells
    const bayGeo = new THREE.PlaneGeometry(380, totalLength + 700, 40, 180);
    bayGeo.rotateX(-Math.PI / 2);
    const bayMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.18,
      metalness: 0.25,
      envMapIntensity: 0.95,
    });
    applyOceanWaveShader(bayMat, waveTimeUniform, oceanWaveScale, 0x0f172a, 0x0284c7, 'night-bay-wave-v1');
    const bayMesh = new THREE.Mesh(bayGeo, bayMat);
    bayMesh.position.set(200, -0.6, totalLength * 0.5);
    group.add(bayMesh);
    disposables.push(bayGeo, bayMat);

    // Illuminated harbor skyline towers on the left waterfront
    const towerCount = isF1 ? 128 : 68;
    const nbGeo = new THREE.BoxGeometry(1, 1, 1);
    const nbTex = createBuildingTexture(2, true);
    const nbMat = new THREE.MeshStandardMaterial({
      map: nbTex,
      emissive: 0xffffff,
      emissiveMap: nbTex,
      emissiveIntensity: 0.65,
      roughness: 0.45,
      metalness: 0.15,
      envMapIntensity: 0.65,
    });
    const nbInst = new THREE.InstancedMesh(nbGeo, nbMat, towerCount);

    for (let i = 0; i < towerCount; i++) {
      const t = i / towerCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const w = 10 + Math.random() * 8;
      const d = 10 + Math.random() * 10;
      const h = 20 + Math.random() * 42;
      const dist = roadHalfWidth + 12 + Math.random() * 14;

      dummy.position.set(p.x - rt.x * dist, p.y + h * 0.5 - 0.2, p.z - rt.z * dist);
      dummy.rotation.set(0, Math.atan2(tg.x, tg.z), 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      nbInst.setMatrixAt(i, dummy.matrix);
    }
    nbInst.instanceMatrix.needsUpdate = true;
    nbInst.computeBoundingSphere();
    group.add(nbInst);
    disposables.push(nbGeo, nbTex, nbMat);

    // Glowing harbor streetlamps along both sides of the circuit
    const lampCount = isF1 ? 160 : 86;
    const nPoleGeo = new THREE.CylinderGeometry(0.1, 0.13, 6.4, 8);
    const nPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.28 });
    const nBulbGeo = new THREE.BoxGeometry(0.8, 0.24, 0.35);
    const nBulbMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const nPoles = new THREE.InstancedMesh(nPoleGeo, nPoleMat, lampCount);
    const nBulbs = new THREE.InstancedMesh(nBulbGeo, nBulbMat, lampCount);

    for (let i = 0; i < lampCount; i++) {
      const t = i / lampCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const lx = p.x + rt.x * side * (roadHalfWidth + 1.65);
      const lz = p.z + rt.z * side * (roadHalfWidth + 1.65);

      dummy.position.set(lx, p.y + 3.1, lz);
      dummy.rotation.set(0, Math.atan2(tg.x, tg.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      nPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx - rt.x * side * 0.35, p.y + 6.3, lz - rt.z * side * 0.35);
      dummy.updateMatrix();
      nBulbs.setMatrixAt(i, dummy.matrix);
    }
    nPoles.instanceMatrix.needsUpdate = true;
    nBulbs.instanceMatrix.needsUpdate = true;
    nPoles.computeBoundingSphere();
    nBulbs.computeBoundingSphere();
    group.add(nPoles, nBulbs);
    disposables.push(nPoleGeo, nPoleMat, nBulbGeo, nBulbMat);
  }

  // 4. Track Obstacles (Cones, Barriers, Puddles, Rocks, Logs, and Ramps)
  const obstacles: TrackObstacleInstance[] = [];

  // Shared obstacle materials & geometries
  const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.05 });
  const coneWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
  const darkRubberMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.05 });
  const barrierRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.15 });
  const barrierAmberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.4, emissive: 0x78350f, emissiveIntensity: 0.4 });
  const puddleWaterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.2,
    metalness: 0.12,
  });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7c8aa0, roughness: 0.85, flatShading: true });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x7a5236, roughness: 0.88 });
  const logCoreMat = new THREE.MeshStandardMaterial({ color: 0xe6c38c, roughness: 0.76 });
  const rampDeckMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.15 });

  const coneBaseGeo = new THREE.CylinderGeometry(0.26, 0.28, 0.06, 8);
  const coneBodyGeo = new THREE.ConeGeometry(0.2, 0.72, 12);
  const coneStripeGeo = new THREE.CylinderGeometry(0.105, 0.145, 0.18, 12);

  const barrierLegGeo = new THREE.BoxGeometry(0.12, 0.95, 0.65);
  const barrierBoardGeo = new THREE.BoxGeometry(2.3, 0.36, 0.1);
  const barrierStripeGeo = new THREE.BoxGeometry(0.32, 0.37, 0.11);
  const barrierBeaconGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.14, 10);

  const puddlePoolGeo = new THREE.CircleGeometry(1.55, 22);
  puddlePoolGeo.rotateX(-Math.PI / 2);
  const puddleRimGeo = new THREE.RingGeometry(1.48, 1.65, 22);
  puddleRimGeo.rotateX(-Math.PI / 2);

  const rockMainGeo = new THREE.DodecahedronGeometry(0.62, 0);
  const rockSideGeo = new THREE.DodecahedronGeometry(0.38, 0);
  const flagPoleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6);
  const flagClothGeo = new THREE.BoxGeometry(0.35, 0.22, 0.03);

  const logTrunkGeo = new THREE.CylinderGeometry(0.28, 0.32, 2.35, 10);
  logTrunkGeo.rotateZ(Math.PI / 2);
  const logStubGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.45, 7);

  const rampSlopeGeo = new THREE.BoxGeometry(2.1, 0.14, 2.9);
  const rampRailGeo = new THREE.BoxGeometry(0.12, 0.22, 2.9);

  disposables.push(
    coneOrangeMat,
    coneWhiteMat,
    darkRubberMat,
    barrierRedMat,
    barrierAmberMat,
    puddleWaterMat,
    rockMat,
    barkMat,
    logCoreMat,
    rampDeckMat,
    coneBaseGeo,
    coneBodyGeo,
    coneStripeGeo,
    barrierLegGeo,
    barrierBoardGeo,
    barrierStripeGeo,
    barrierBeaconGeo,
    puddlePoolGeo,
    puddleRimGeo,
    rockMainGeo,
    rockSideGeo,
    flagPoleGeo,
    flagClothGeo,
    logTrunkGeo,
    logStubGeo,
    rampSlopeGeo,
    rampRailGeo
  );

  const createObstacleMesh = (type: TrackObstacleType): THREE.Group => {
    const g = new THREE.Group();
    if (type === 'cone') {
      if (isWaterTrack) {
        // Floating Orange & White Harbor Navigation Buoys
        [-0.55, 0.55].forEach((xOff) => {
          const collar = new THREE.Mesh(coneBaseGeo, coneWhiteMat);
          collar.scale.set(1.45, 2.2, 1.45);
          collar.position.set(xOff, 0.08, 0);
          const tower = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
          tower.scale.set(1.15, 1.25, 1.15);
          tower.position.set(xOff, 0.48, 0);
          tower.castShadow = true;
          const stripe = new THREE.Mesh(coneStripeGeo, barrierAmberMat);
          stripe.position.set(xOff, 0.54, 0);
          g.add(collar, tower, stripe);
        });
      } else {
        [-0.52, 0.52].forEach((xOff) => {
          const base = new THREE.Mesh(coneBaseGeo, darkRubberMat);
          base.position.set(xOff, 0.03, 0);
          base.castShadow = true;
          const body = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
          body.position.set(xOff, 0.39, 0);
          body.castShadow = true;
          const stripe = new THREE.Mesh(coneStripeGeo, coneWhiteMat);
          stripe.position.set(xOff, 0.4, 0);
          g.add(base, body, stripe);
        });
      }
    } else if (type === 'barrier') {
      [-0.95, 0.95].forEach((xOff) => {
        const leg = new THREE.Mesh(barrierLegGeo, isWaterTrack ? barrierRedMat : darkRubberMat);
        leg.position.set(xOff, 0.48, 0);
        leg.castShadow = true;
        const beacon = new THREE.Mesh(barrierBeaconGeo, barrierAmberMat);
        beacon.position.set(xOff, 1.04, 0);
        g.add(leg, beacon);
      });
      const board = new THREE.Mesh(barrierBoardGeo, isWaterTrack ? rampDeckMat : coneWhiteMat);
      board.position.set(0, 0.72, 0);
      board.castShadow = true;
      g.add(board);
      [-0.72, 0, 0.72].forEach((sx) => {
        const stripe = new THREE.Mesh(barrierStripeGeo, barrierRedMat);
        stripe.position.set(sx, 0.72, 0);
        g.add(stripe);
      });
    } else if (type === 'puddle') {
      const pool = new THREE.Mesh(puddlePoolGeo, puddleWaterMat);
      pool.position.set(0, 0.035, 0);
      pool.scale.set(1.1, 1, 1.45);
      const rim = new THREE.Mesh(puddleRimGeo, isWaterTrack ? coneWhiteMat : darkRubberMat);
      rim.position.set(0, 0.032, 0);
      rim.scale.set(1.1, 1, 1.45);
      g.add(pool, rim);
    } else if (type === 'rock') {
      const main = new THREE.Mesh(rockMainGeo, rockMat);
      main.position.set(0, 0.44, 0);
      main.scale.set(1.25, 0.88, 1.05);
      main.castShadow = true;
      const sideA = new THREE.Mesh(rockSideGeo, rockMat);
      sideA.position.set(-0.55, 0.28, 0.18);
      sideA.castShadow = true;
      const sideB = new THREE.Mesh(rockSideGeo, rockMat);
      sideB.position.set(0.54, 0.26, -0.14);
      sideB.castShadow = true;
      const pole = new THREE.Mesh(flagPoleGeo, coneWhiteMat);
      pole.position.set(0.45, 0.58, 0);
      const flag = new THREE.Mesh(flagClothGeo, coneOrangeMat);
      flag.position.set(0.62, 1.02, 0);
      g.add(main, sideA, sideB, pole, flag);
    } else if (type === 'log') {
      const trunk = new THREE.Mesh(logTrunkGeo, barkMat);
      trunk.position.set(0, 0.28, 0);
      trunk.castShadow = true;
      const stubL = new THREE.Mesh(logStubGeo, barkMat);
      stubL.position.set(-0.65, 0.45, 0.15);
      stubL.rotation.set(0.5, 0, 0.45);
      const stubR = new THREE.Mesh(logStubGeo, logCoreMat);
      stubR.position.set(0.55, 0.42, -0.12);
      stubR.rotation.set(-0.4, 0, -0.5);
      g.add(trunk, stubL, stubR);
    } else if (type === 'ramp') {
      const deck = new THREE.Mesh(rampSlopeGeo, rampDeckMat);
      deck.position.set(0, 0.24, 0);
      deck.rotation.x = -0.18;
      deck.castShadow = true;
      deck.receiveShadow = true;
      [-0.98, 0.98].forEach((rx) => {
        const rail = new THREE.Mesh(rampRailGeo, isWaterTrack ? coneOrangeMat : darkRubberMat);
        rail.position.set(rx, 0.34, 0);
        rail.rotation.x = -0.18;
        g.add(rail);
      });
      const chevron = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.03, 0.45), coneOrangeMat);
      chevron.position.set(0, 0.33, 0.2);
      chevron.rotation.x = -0.18;
      disposables.push(chevron.geometry);
      g.add(deck, chevron);
    }
    return g;
  };

  const envPools: Record<EnvironmentConfig['id'], TrackObstacleType[]> = {
    city: ['cone', 'barrier', 'puddle', 'cone', 'ramp', 'barrier'],
    mountain: ['rock', 'puddle', 'barrier', 'ramp', 'rock', 'cone'],
    forest: ['log', 'puddle', 'cone', 'ramp', 'log', 'puddle'],
    countryside: ['log', 'puddle', 'barrier', 'ramp', 'cone', 'log'],
    stadium: ['cone', 'barrier', 'ramp', 'cone', 'puddle', 'barrier'],
    desert: ['rock', 'ramp', 'barrier', 'cone', 'rock', 'puddle'],
    coastal: ['puddle', 'cone', 'ramp', 'barrier', 'rock', 'puddle'],
    ocean: ['cone', 'barrier', 'puddle', 'ramp', 'rock', 'log'],
    snow: ['puddle', 'rock', 'barrier', 'ramp', 'cone', 'rock'],
    night: ['cone', 'barrier', 'puddle', 'ramp', 'barrier', 'cone'],
  };
  const pool = isWaterTrack ? envPools.ocean : envPools[env.id];
  const laneOffsets = isHighSpeed
    ? [-6.6, 0.0, 6.6, -3.5, 3.5, -5.8, 5.8]
    : [-2.9, 0.0, 2.9, -1.6, 1.6, -2.7, 2.7];

  let obsId = 0;
  const obsSpacing = isHighSpeed ? 68 : 42;
  for (let dist = isHighSpeed ? 110 : 72; dist < totalLength - 65; dist += obsSpacing) {
    const idx = obsId++;
    const type = pool[idx % pool.length];
    const lat = laneOffsets[(idx * 3 + env.id.length) % laneOffsets.length];

    const t = THREE.MathUtils.clamp(dist / totalLength, 0, 1);
    const oPos = curve.getPointAt(t);
    const oTan = curve.getTangentAt(t).normalize();
    const oRight = new THREE.Vector3().crossVectors(up, oTan).normalize();
    const rotY = Math.atan2(oTan.x, oTan.z);

    const mesh = createObstacleMesh(type);
    const worldPos = new THREE.Vector3(
      oPos.x + oRight.x * lat,
      oPos.y + 0.02,
      oPos.z + oRight.z * lat
    );
    mesh.position.copy(worldPos);
    mesh.rotation.y = rotY;
    group.add(mesh);

    const dims: Record<TrackObstacleType, { hw: number; hl: number; ch: number }> = {
      cone: { hw: 0.92, hl: 0.45, ch: 0.65 },
      barrier: { hw: 1.22, hl: 0.42, ch: 0.85 },
      puddle: { hw: 1.55, hl: 1.95, ch: 0.16 },
      rock: { hw: 0.95, hl: 0.72, ch: 0.72 },
      log: { hw: 1.25, hl: 0.45, ch: 0.55 },
      ramp: { hw: 1.05, hl: 1.5, ch: 0.5 },
    };

    obstacles.push({
      id: idx,
      type,
      distanceMeters: dist,
      lateralOffset: lat,
      halfWidth: dims[type].hw,
      halfLength: dims[type].hl,
      clearanceHeight: dims[type].ch,
      mesh,
      hit: false,
      passed: false,
      basePos: worldPos,
      baseRotY: rotY,
    });

    // Place a bonus jumpable puddle right behind every ramp so hitting the ramp clears it!
    if (type === 'ramp' && dist + 7 < totalLength - 60) {
      const pDist = dist + 6.5;
      const pt = THREE.MathUtils.clamp(pDist / totalLength, 0, 1);
      const pp = curve.getPointAt(pt);
      const ptTan = curve.getTangentAt(pt).normalize();
      const pRight = new THREE.Vector3().crossVectors(up, ptTan).normalize();
      const pRotY = Math.atan2(ptTan.x, ptTan.z);
      const pMesh = createObstacleMesh('puddle');
      const pWorld = new THREE.Vector3(
        pp.x + pRight.x * lat,
        pp.y + 0.02,
        pp.z + pRight.z * lat
      );
      pMesh.position.copy(pWorld);
      pMesh.rotation.y = pRotY;
      group.add(pMesh);

      obstacles.push({
        id: obsId++,
        type: 'puddle',
        distanceMeters: pDist,
        lateralOffset: lat,
        halfWidth: 1.55,
        halfLength: 1.95,
        clearanceHeight: 0.16,
        mesh: pMesh,
        hit: false,
        passed: false,
        basePos: pWorld,
        baseRotY: pRotY,
      });
    }
  }

  // Reflective roadside highway guideposts along outdoor land routes
  if (!isWaterTrack && env.id !== 'stadium') {
    const postCount = isF1 ? 180 : 96;
    const gPostGeo = new THREE.BoxGeometry(0.11, 0.85, 0.11);
    const gPostMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
    const gRefGeo = new THREE.BoxGeometry(0.125, 0.14, 0.125);
    const gRefMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: env.id === 'night' ? 0.9 : 0.25,
      roughness: 0.25,
    });
    const gPosts = new THREE.InstancedMesh(gPostGeo, gPostMat, postCount);
    const gRefs = new THREE.InstancedMesh(gRefGeo, gRefMat, postCount);
    gPosts.castShadow = true;

    for (let i = 0; i < postCount; i++) {
      const t = (i + 0.5) / postCount;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t).normalize();
      const rt = new THREE.Vector3().crossVectors(up, tg).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const gx = p.x + rt.x * side * (roadHalfWidth + 1.05);
      const gz = p.z + rt.z * side * (roadHalfWidth + 1.05);

      dummy.position.set(gx, p.y + 0.42, gz);
      dummy.rotation.set(0, Math.atan2(tg.x, tg.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gPosts.setMatrixAt(i, dummy.matrix);

      dummy.position.set(gx, p.y + 0.72, gz);
      dummy.updateMatrix();
      gRefs.setMatrixAt(i, dummy.matrix);
    }
    gPosts.instanceMatrix.needsUpdate = true;
    gRefs.instanceMatrix.needsUpdate = true;
    gPosts.computeBoundingSphere();
    gRefs.computeBoundingSphere();
    group.add(gPosts, gRefs);
    disposables.push(gPostGeo, gPostMat, gRefGeo, gRefMat);
  }

  // 5. Rolling 3D Ocean Swell Wave Crests flanking the open ocean & coastal bay
  interface RollingWaveCrest {
    originX: number;
    originY: number;
    originZ: number;
    dirX: number;
    dirZ: number;
    yaw: number;
    widthScale: number;
    heightScale: number;
    travelSpan: number;
    speed: number;
    phase: number;
  }
  const rollingWaves: RollingWaveCrest[] = [];
  let waveBodiesInst: THREE.InstancedMesh | null = null;
  let waveFoamsInst: THREE.InstancedMesh | null = null;

  if (isWaterTrack || env.id === 'coastal') {
    const waveProfile = new THREE.Shape();
    waveProfile.moveTo(-3.4, -0.2);
    waveProfile.quadraticCurveTo(-1.1, 0.45, 0.25, 1.38);
    waveProfile.quadraticCurveTo(0.85, 1.52, 1.08, 1.05);
    waveProfile.quadraticCurveTo(0.72, 0.62, 1.48, -0.2);
    waveProfile.closePath();

    const waveBodyGeo = new THREE.ExtrudeGeometry(waveProfile, {
      depth: 11.5,
      bevelEnabled: true,
      bevelThickness: 0.35,
      bevelSize: 0.2,
      bevelSegments: 2,
      curveSegments: 10,
    });
    waveBodyGeo.translate(0, 0, -5.75);
    waveBodyGeo.rotateY(-Math.PI / 2);

    const waveBodyMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0369a1,
      emissiveIntensity: 0.28,
      roughness: 0.18,
      metalness: 0.14,
      transparent: true,
      opacity: 0.9,
    });

    const waveFoamGeo = new THREE.CylinderGeometry(0.32, 0.4, 11.6, 10);
    waveFoamGeo.rotateZ(Math.PI / 2);
    const waveFoamMat = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.26,
      roughness: 0.55,
      transparent: true,
      opacity: 0.94,
    });

    const waveCount = isWaterTrack ? (isHighSpeed ? 72 : 42) : 28;
    waveBodiesInst = new THREE.InstancedMesh(waveBodyGeo, waveBodyMat, waveCount);
    waveFoamsInst = new THREE.InstancedMesh(waveFoamGeo, waveFoamMat, waveCount);

    for (let i = 0; i < waveCount; i++) {
      // Ensure early showcase waves near start + even coverage along the whole course
      const t = i < 6 ? (i * 0.008 + 0.002) : (i - 5) / Math.max(1, waveCount - 5);
      curve.getPointAt(Math.min(0.99, t), pos);
      curve.getTangentAt(Math.min(0.99, t), tan).normalize();
      right.crossVectors(up, tan).normalize();

      const side = env.id === 'coastal' ? 1 : i % 2 === 0 ? 1 : -1;
      const distOut =
        env.id === 'coastal'
          ? roadHalfWidth + 46 + (i % 4) * 18
          : roadHalfWidth + 19 + (i % 5) * 10.5;
      const waveOriginY = env.id === 'coastal' ? -4.55 : -0.16;
      const inwardX = -right.x * side;
      const inwardZ = -right.z * side;

      rollingWaves.push({
        originX: pos.x + right.x * side * distOut,
        originY: waveOriginY,
        originZ: pos.z + right.z * side * distOut,
        dirX: inwardX,
        dirZ: inwardZ,
        yaw: Math.atan2(inwardX, inwardZ),
        widthScale: 0.85 + (i % 4) * 0.24,
        heightScale: 0.8 + (i % 3) * 0.26,
        travelSpan: env.id === 'coastal' ? 24 : 13,
        speed: 0.26 + (i % 5) * 0.04,
        phase: (i * 0.37) % 1,
      });
    }

    group.add(waveBodiesInst, waveFoamsInst);
    disposables.push(waveBodyGeo, waveBodyMat, waveFoamGeo, waveFoamMat);
  }

  const updateRollingWaves = (timeSec: number) => {
    if (!waveBodiesInst || !waveFoamsInst) return;
    for (let i = 0; i < rollingWaves.length; i++) {
      const rw = rollingWaves[i];
      const cycle = (timeSec * rw.speed + rw.phase) % 1;
      const lift = Math.sin(cycle * Math.PI);
      const travel = (cycle - 0.5) * rw.travelSpan;
      const wx = rw.originX + rw.dirX * travel;
      const wz = rw.originZ + rw.dirZ * travel;
      const wy =
        rw.originY +
        sampleOceanWaveHeight(wx, wz, timeSec, oceanWaveScale) * 0.55 -
        (1 - lift) * 0.45;
      const scY = Math.max(0.08, lift * rw.heightScale);

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, rw.yaw, 0);
      dummy.scale.set(rw.widthScale, scY, 0.9 + lift * 0.35);
      dummy.updateMatrix();
      waveBodiesInst.setMatrixAt(i, dummy.matrix);

      const foamForward = 0.65 * (0.9 + lift * 0.35);
      dummy.position.set(
        wx + Math.sin(rw.yaw) * foamForward,
        wy + 1.3 * scY,
        wz + Math.cos(rw.yaw) * foamForward
      );
      dummy.scale.set(rw.widthScale * 0.98, 0.5 + lift * 0.75, 0.5 + lift * 0.65);
      dummy.updateMatrix();
      waveFoamsInst.setMatrixAt(i, dummy.matrix);
    }
    waveBodiesInst.instanceMatrix.needsUpdate = true;
    waveFoamsInst.instanceMatrix.needsUpdate = true;
    waveBodiesInst.computeBoundingSphere();
    waveFoamsInst.computeBoundingSphere();
  };
  updateRollingWaves(0);

  return {
    group,
    skyDome,
    curve,
    totalLength,
    roadHalfWidth,
    obstacles,
    resetObstacles() {
      obstacles.forEach((o) => {
        o.hit = false;
        o.passed = false;
        o.mesh.position.copy(o.basePos);
        o.mesh.rotation.set(0, o.baseRotY, 0);
      });
    },
    setStartLights(litCount: number) {
      for (let i = 0; i < startLightMats.length; i++) {
        const isLit = i < litCount;
        startLightMats[i].color.setHex(isLit ? 0xff3b3b : 0x3f1014);
        startLightMats[i].emissiveIntensity = isLit ? 3.8 : 0.08;
      }
    },
    updateEnvironment(dt: number) {
      if (oceanWaveScale <= 0) return;
      waveTimeUniform.value += dt;
      const waveT = waveTimeUniform.value;

      if (isWaterTrack) {
        surfaceTex.offset.y = (surfaceTex.offset.y - dt * 0.16) % 1;
        groundTex.offset.y = (groundTex.offset.y - dt * 0.045) % 1;

        for (let i = 0; i < obstacles.length; i++) {
          const o = obstacles[i];
          if (o.hit || o.type === 'rock') continue;
          const wy = sampleOceanWaveHeight(o.basePos.x, o.basePos.z, waveT, oceanWaveScale);
          o.mesh.position.y = o.basePos.y + wy;
          if (o.type === 'cone' || o.type === 'barrier' || o.type === 'log') {
            o.mesh.rotation.z = Math.sin(waveT * 2.6 + o.id) * 0.05;
          }
        }
      }

      updateRollingWaves(waveT);
    },
    sampleWaveAt(x: number, z: number, outGrad?: { dx: number; dz: number }) {
      if (oceanWaveScale <= 0) {
        if (outGrad) {
          outGrad.dx = 0;
          outGrad.dz = 0;
        }
        return 0;
      }
      return sampleOceanWaveHeight(x, z, waveTimeUniform.value, oceanWaveScale, outGrad);
    },
    updateFans(elapsedSeconds: number, playerDistanceMeters: number, player2DistanceMeters?: number) {
      updateFans(elapsedSeconds, playerDistanceMeters, false, player2DistanceMeters);
    },
    sampleAtProgress(t: number, outPos: THREE.Vector3, outTan: THREE.Vector3) {
      const clamped = THREE.MathUtils.clamp(t, 0, 1);
      curve.getPointAt(clamped, outPos);
      curve.getTangentAt(clamped, outTan).normalize();
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
