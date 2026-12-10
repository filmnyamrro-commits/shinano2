import * as THREE from 'three';
import type { EnvironmentConfig, GameMode } from '../types/game.ts';

export type TrackObstacleType = 'cone' | 'barrier' | 'puddle' | 'rock' | 'log' | 'ramp';

export interface ObstacleSpec {
  id: number;
  type: TrackObstacleType;
  distanceMeters: number;
  lateralOffset: number;
  halfWidth: number;
  halfLength: number;
  clearanceHeight: number;
}

const ENV_POOLS: Record<EnvironmentConfig['id'], TrackObstacleType[]> = {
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
  storm: ['puddle', 'cone', 'barrier', 'ramp', 'puddle', 'rock'],
};

const OBSTACLE_DIMS: Record<TrackObstacleType, { hw: number; hl: number; ch: number }> = {
  cone: { hw: 0.92, hl: 0.45, ch: 0.65 },
  barrier: { hw: 1.22, hl: 0.42, ch: 0.85 },
  puddle: { hw: 1.55, hl: 1.95, ch: 0.16 },
  rock: { hw: 0.95, hl: 0.72, ch: 0.72 },
  log: { hw: 1.25, hl: 0.45, ch: 0.55 },
  ramp: { hw: 1.05, hl: 1.5, ch: 0.5 },
};

export function generateTrackControlPoints(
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
      x =
        (Math.sin(u * Math.PI * 3.8 * waveCycles) * 32 +
          Math.sin(u * Math.PI * 1.6 * waveCycles) * 14) *
        latScale;
      y = 0;
    } else if (env.id === 'city') {
      x =
        (Math.sin(u * Math.PI * 4.0 * waveCycles) * 28 +
          Math.sin(u * Math.PI * 1.5 * waveCycles) * 14) *
        latScale;
      y = Math.sin(u * Math.PI * 3.0 * waveCycles) * 2.8 + u * (isF1 ? 10 : 6);
    } else if (env.id === 'mountain') {
      x = Math.sin(u * Math.PI * 5.2 * waveCycles) * 44 * latScale;
      y = u * (isF1 ? 68 : 48) + Math.sin(u * Math.PI * 6 * waveCycles) * 3.5;
    } else if (env.id === 'forest') {
      x =
        (Math.sin(u * Math.PI * 4.5 * waveCycles) * 34 +
          Math.cos(u * Math.PI * 2.2 * waveCycles) * 12) *
        latScale;
      y = Math.sin(u * Math.PI * 5.0 * waveCycles) * 5.2 + u * (isF1 ? 18 : 12);
    } else if (env.id === 'countryside') {
      x = Math.sin(u * Math.PI * 3.2 * waveCycles) * 32 * latScale;
      y = Math.sin(u * Math.PI * 4.0 * waveCycles) * 4.4 + u * (isF1 ? 14 : 8);
    } else if (env.id === 'desert') {
      x =
        (Math.sin(u * Math.PI * 4.6 * waveCycles) * 38 +
          Math.sin(u * Math.PI * 2.0 * waveCycles) * 10) *
        latScale;
      y = u * (isF1 ? 24 : 16) + Math.sin(u * Math.PI * 5.5 * waveCycles) * 4.8;
    } else if (env.id === 'coastal') {
      x = Math.sin(u * Math.PI * 3.6 * waveCycles) * 30 * (isF1 ? 1.08 : 1.0) - (isF1 ? 10 : 0);
      y = Math.max(0, Math.sin(u * Math.PI * 4.2 * waveCycles) * 3.5 + u * (isF1 ? 16 : 11));
    } else if (env.id === 'snow') {
      x = Math.sin(u * Math.PI * 5.0 * waveCycles) * 42 * latScale;
      y = u * (isF1 ? 56 : 40) + Math.sin(u * Math.PI * 5.0 * waveCycles) * 4.2;
    } else if (env.id === 'night') {
      x = Math.sin(u * Math.PI * 3.8 * waveCycles) * 28 * (isF1 ? 1.08 : 1.0) - (isF1 ? 10 : 0);
      y = Math.max(0, Math.sin(u * Math.PI * 2.0 * waveCycles) * 4.2 + u * (isF1 ? 9 : 5.5));
    } else if (env.id === 'storm') {
      x =
        (Math.sin(u * Math.PI * 4.2 * waveCycles) * 31 +
          Math.cos(u * Math.PI * 2.1 * waveCycles) * 11) *
        latScale;
      y = Math.max(0, Math.sin(u * Math.PI * 3.2 * waveCycles) * 4.6 + u * (isF1 ? 14 : 9));
    } else {
      x = Math.sin(u * Math.PI * 3.5 * waveCycles) * 24 * latScale;
      y = Math.sin(u * Math.PI * 2.0 * waveCycles) * 1.8;
    }

    if (i <= 2) {
      x *= i * 0.2;
      y *= i * 0.25;
    }
    if (i >= numControl - 3) {
      const fade = (numControl - 1 - i) / 3;
      x = pts[pts.length - 1]?.x ?? x;
      y += fade * 0.2;
    }

    pts.push(new THREE.Vector3(x, y, z));
  }

  return pts;
}

export function buildTrackCurveAndLength(
  env: EnvironmentConfig,
  gameMode: GameMode
): { curve: THREE.CatmullRomCurve3; totalLength: number; roadHalfWidth: number } {
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  const roadHalfWidth = isSpeedboat ? 10.5 : isF1 ? 9.8 : 5.4;
  const pts = generateTrackControlPoints(env, isF1, isSpeedboat);
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  return { curve, totalLength, roadHalfWidth };
}

export function generateObstacleSpecs(
  env: EnvironmentConfig,
  gameMode: GameMode,
  totalLength: number
): ObstacleSpec[] {
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  const isHighSpeed = isF1 || isSpeedboat;
  const isWaterTrack = isSpeedboat || env.id === 'ocean';
  const pool = isWaterTrack ? ENV_POOLS.ocean : ENV_POOLS[env.id];
  const laneOffsets = isHighSpeed
    ? [-6.6, 0.0, 6.6, -3.5, 3.5, -5.8, 5.8]
    : [-2.9, 0.0, 2.9, -1.6, 1.6, -2.7, 2.7];

  const specs: ObstacleSpec[] = [];
  let obsId = 0;
  const obsSpacing = isHighSpeed ? 68 : 42;
  for (let dist = isHighSpeed ? 110 : 72; dist < totalLength - 65; dist += obsSpacing) {
    const idx = obsId++;
    const type = pool[idx % pool.length];
    const lat = laneOffsets[(idx * 3 + env.id.length) % laneOffsets.length];
    const dims = OBSTACLE_DIMS[type];

    specs.push({
      id: idx,
      type,
      distanceMeters: dist,
      lateralOffset: lat,
      halfWidth: dims.hw,
      halfLength: dims.hl,
      clearanceHeight: dims.ch,
    });

    if (type === 'ramp' && dist + 7 < totalLength - 60) {
      const pDist = dist + 6.5;
      specs.push({
        id: obsId++,
        type: 'puddle',
        distanceMeters: pDist,
        lateralOffset: lat,
        halfWidth: OBSTACLE_DIMS.puddle.hw,
        halfLength: OBSTACLE_DIMS.puddle.hl,
        clearanceHeight: OBSTACLE_DIMS.puddle.ch,
      });
    }
  }
  return specs;
}
