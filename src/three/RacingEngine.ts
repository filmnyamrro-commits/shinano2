import * as THREE from 'three';
import {
  CyclistCustomization,
  EnvironmentConfig,
  FootballClub,
  FrameStyle,
  GameMode,
  GraphicsQuality,
  InputState,
  ObstacleAlertType,
  PlayerMode,
  RaceTelemetry,
  RacerStanding,
  TireCompound,
} from '../types/game';
import { getEffectiveEnvironment } from '../data/environments';
import { FOOTBALL_CLUBS } from '../data/footballClubs';
import { BikeAndCyclistRig, buildBikeAndCyclist } from './BikeAndCyclistBuilder';
import { buildF1Car } from './F1CarBuilder';
import { buildSpeedboat } from './SpeedboatBuilder';
import { buildTrackAndEnvironment, TrackData } from './TrackAndEnvironmentBuilder';
import { createRiderTagTexture } from './textures';
import { RaceEffects } from './RaceEffects';
import { soundEngine } from '../audio/AudioEngine';
import type {
  OnlineFinishPayload,
  OnlineRaceStatePayload,
  OnlineRoomState,
} from '../types/online';

export type EngineMode = 'showcase' | 'prerace' | 'countdown' | 'racing' | 'paused' | 'finished';

// Pre-allocated scratch math objects (zero GC in animation loop)
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _oppPos = new THREE.Vector3();
const _oppTan = new THREE.Vector3();
const _oppRight = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _meteorPos = new THREE.Vector3();
const _meteorTan = new THREE.Vector3();
const _meteorRight = new THREE.Vector3();
const _midPos = new THREE.Vector3();
const _waveGrad = { dx: 0, dz: 0 };

const RIVAL_POOL_IDS = [
  'barcelona',
  'man-city',
  'psg',
  'juventus',
  'liverpool',
  'borussia-dortmund',
  'nation-brazil',
  'nation-argentina',
  'inter-milan',
  'arsenal',
];

const F1_RIVAL_POOL_IDS = [
  'f1-ferrari',
  'f1-redbull',
  'f1-mercedes',
  'f1-mclaren',
  'f1-aston-martin',
  'f1-alpine',
  'f1-williams',
];

const OPPONENT_NUMBERS = ['7', '9', '11', '21'] as const;
const OPPONENT_FRAMES: FrameStyle[] = ['aero-road', 'time-trial', 'aero-road', 'classic-track'];
const OPPONENT_PACES = [17.25, 16.6, 15.95, 15.35] as const;
const OPPONENT_START_DIST = [11.0, 9.2, 7.6, 6.0] as const;
const F1_OPPONENT_PACES = [90.2, 87.2, 84.0, 80.5] as const;
const SPEEDBOAT_OPPONENT_PACES = [96.5, 93.0, 89.5, 86.0] as const;
const F1_OPPONENT_START_DIST = [24.0, 19.0, 14.5, 10.5] as const;
const OPPONENT_START_LANE = [-2.1, 2.1, -1.0, 1.3] as const;
const F1_OPPONENT_START_LANE = [-4.4, 4.4, -2.2, 2.4] as const;
const OPPONENT_COMPOUNDS: TireCompound[] = ['soft', 'medium', 'hard', 'soft'];

interface OpponentRacer {
  id: string;
  club: FootballClub;
  raceNumber: string;
  frameStyle: FrameStyle;
  rig: BikeAndCyclistRig;
  tagSprite: THREE.Sprite;
  tagTex: THREE.CanvasTexture;
  baseCruiseMps: number;
  preferredLane: number;
  distanceMeters: number;
  lateralOffset: number;
  targetLateralOffset: number;
  speedMps: number;
  steerAngle: number;
  leanAngle: number;
  verticalY: number;
  verticalVel: number;
  landingDip: number;
  wobbleTimer: number;
  surgeTimer: number;
  surgeCooldown: number;
  finished: boolean;
  finishTimeSeconds: number | null;
}

interface OnlineRemoteRacer {
  id: string;
  slot: number;
  name: string;
  shortCode: string;
  club: FootballClub;
  custom: CyclistCustomization;
  rig: BikeAndCyclistRig;
  tagSprite: THREE.Sprite;
  tagTex: THREE.CanvasTexture;
  distanceMeters: number;
  targetDistanceMeters: number;
  lateralOffset: number;
  targetLateralOffset: number;
  speedMps: number;
  targetSpeedMps: number;
  verticalY: number;
  targetVerticalY: number;
  verticalVel: number;
  steerAngle: number;
  targetSteerAngle: number;
  leanAngle: number;
  targetLeanAngle: number;
  boostTimer: number;
  meteorFlingTimer: number;
  crashFlickTimer: number;
  landingDip: number;
  trailAccum: number;
  finished: boolean;
  finishTimeSeconds: number | null;
}

interface HumanRacerState {
  slot: 1 | 2;
  rig: BikeAndCyclistRig;
  camera: THREE.PerspectiveCamera;
  headLight: THREE.SpotLight;
  club: FootballClub;
  custom: CyclistCustomization;
  tagSprite: THREE.Sprite;
  tagTex: THREE.CanvasTexture;
  windStreaks: THREE.InstancedMesh;
  windStreakData: { x: number; y: number; z: number; speed: number }[];
  meteorGroup: THREE.Group;
  meteorTargetMesh: THREE.Mesh;
  tsunamiGroup: THREE.Group;
  tsunamiTargetMesh: THREE.Mesh;
  distanceMeters: number;
  lateralOffset: number;
  lateralVel: number;
  speedMps: number;
  prevSpeedMps: number;
  accelPitch: number;
  steerAngle: number;
  leanAngle: number;
  verticalY: number;
  verticalVel: number;
  landingDip: number;
  wobbleTimer: number;
  crashFlickTimer: number;
  crashFlickDuration: number;
  crashSpinDir: number;
  crashCooldown: number;
  meteorPhase: 'none' | 'incoming' | 'shockwave';
  meteorTimer: number;
  meteorDuration: number;
  meteorImpactDist: number;
  meteorImpactLat: number;
  meteorShockwaveTimer: number;
  meteorFlingTimer: number;
  meteorFlingBackSpeed: number;
  splashCooldown: number;
  obstaclesHit: number;
  obstaclesCleared: number;
  obstacleAlert: ObstacleAlertType;
  obstacleAlertTimer: number;
  boostTimer: number;
  penaltyTimer: number;
  isDrafting: boolean;
  jumpCooldown: number;
  prevJumpInput: boolean;
  shakeTimer: number;
  shakeIntensity: number;
  fxTrailAccum: number;
  meteorTrailAccum: number;
  topSpeedKmh: number;
  finished: boolean;
  finishTimeSeconds: number | null;
  hitObsIds: Set<number>;
  passedObsIds: Set<number>;
  input: InputState;
}

function selectOpponentClubs(playerClubId: string, gameMode: GameMode = 'cycling'): FootballClub[] {
  const pool = gameMode === 'f1' ? F1_RIVAL_POOL_IDS : RIVAL_POOL_IDS;
  const picked: FootballClub[] = [];
  for (const id of pool) {
    if (id === playerClubId || id === 'bayern-munich') continue;
    const found = FOOTBALL_CLUBS.find((c) => c.id === id);
    if (found) picked.push(found);
    if (picked.length === 4) return picked;
  }
  for (const club of FOOTBALL_CLUBS) {
    if (
      club.id !== playerClubId &&
      club.id !== 'bayern-munich' &&
      !picked.some((p) => p.id === club.id)
    ) {
      picked.push(club);
      if (picked.length === 4) break;
    }
  }
  return picked;
}

function buildOpponentCustomization(
  club: FootballClub,
  frameStyle: FrameStyle,
  raceNumber: string,
  gameMode: GameMode,
  idx: number
): CyclistCustomization {
  return {
    playerName: club.name,
    raceNumber,
    skinTone: '#d9a07c',
    riderScale: 1.0,
    visorStyle: 'obsidian',
    rimColor: '#1e2430',
    tireCompound: gameMode === 'f1' ? OPPONENT_COMPOUNDS[idx % OPPONENT_COMPOUNDS.length] : 'slick',
    socksColor: '#f8fafc',
    bikeColor: club.primaryColor,
    frameStyle,
    helmetColor: club.secondaryColor,
    jerseyPrimary: club.primaryColor,
    jerseySecondary: club.secondaryColor,
    jerseyAccent: club.accentColor,
    jerseyPattern: club.pattern,
    useClubColors: true,
    shortsColor: '#111827',
    shoesColor: club.secondaryColor,
    glovesColor: '#111827',
  };
}

export interface P2FinishStats {
  topSpeedKmh: number;
  obstaclesHit: number;
  obstaclesCleared: number;
  position: number;
  distanceMeters: number;
  finishTimeSeconds: number | null;
}

export interface RacingEngineCallbacks {
  onTelemetry: (telemetry: RaceTelemetry) => void;
  onFinish: (
    completed: boolean,
    elapsedSeconds: number,
    topSpeedKmh: number,
    obstaclesHit: number,
    obstaclesCleared: number,
    position: number,
    totalRacers: number,
    standings: RacerStanding[],
    p2Finish?: P2FinishStats
  ) => void;
}

export class RacingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private envMapTexture: THREE.Texture | null = null;

  private viewWidth = 1280;
  private viewHeight = 720;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private destroyed = false;
  private lastTimeMs = 0;

  private players: [HumanRacerState, HumanRacerState];
  private opponents: OpponentRacer[] = [];
  private onlineRemotes: Map<string, OnlineRemoteRacer> = new Map();
  private onlineSelfId: string | null = null;
  private onlineRemainingSeconds: number | null = null;
  private track: TrackData | null = null;
  private baseEnv: EnvironmentConfig;
  private currentEnv: EnvironmentConfig;

  // 3D Particle & Shockwave Effects
  private effects: RaceEffects;

  // Simulation state
  private gameMode: GameMode = 'cycling';
  private playerMode: PlayerMode = '1p';
  private graphicsQuality: GraphicsQuality = 'high';
  private showcaseFocus: 1 | 2 = 1;
  private mode: EngineMode = 'showcase';
  private showcaseOrbitAngle = 0.55;
  private elapsedSeconds = 0;
  private finishTriggered = false;
  private winnerSlot: 1 | 2 = 1;

  private callbacks: RacingEngineCallbacks;
  private telemetryAccumulator = 0;

  constructor(
    container: HTMLElement,
    initialEnv: EnvironmentConfig,
    initialCustom: CyclistCustomization,
    initialClub: FootballClub,
    callbacks: RacingEngineCallbacks,
    initialCustom2?: CyclistCustomization,
    initialClub2?: FootballClub,
    initialGraphicsQuality: GraphicsQuality = 'high'
  ) {
    this.container = container;
    this.baseEnv = initialEnv;
    this.currentEnv = initialEnv;
    this.callbacks = callbacks;
    this.graphicsQuality = initialGraphicsQuality;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.viewWidth = Math.max(container.clientWidth, 320);
    this.viewHeight = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(this.viewWidth, this.viewHeight);
    this.renderer.setPixelRatio(this.getEffectivePixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Bright Stylized Arcade 3-Point Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(
      initialEnv.hemiSkyColor,
      initialEnv.hemiGroundColor,
      1.15
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initialEnv.sunColor, initialEnv.sunIntensity);
    this.sunLight.position.set(28, 42, -22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const initialShadowSize = this.getEffectiveShadowMapSize();
    this.sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 115;
    const d = 14;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.radius = 1.2;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xdbeafe, 0.35);
    this.rimLight.position.set(-18, 12, 25);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    const fallbackClub2 =
      initialClub2 ??
      FOOTBALL_CLUBS.find((c) => c.id !== initialClub.id) ??
      initialClub;
    const fallbackCustom2: CyclistCustomization = initialCustom2 ?? {
      ...initialCustom,
      playerName: 'Player 2',
      raceNumber: '22',
      bikeColor: fallbackClub2.primaryColor,
      helmetColor: fallbackClub2.secondaryColor,
      jerseyPrimary: fallbackClub2.primaryColor,
      jerseySecondary: fallbackClub2.secondaryColor,
      jerseyAccent: fallbackClub2.accentColor,
      jerseyPattern: fallbackClub2.pattern,
      tireCompound: 'medium',
    };

    const p1 = this.createHumanRacerState(1, initialCustom, initialClub);
    const p2 = this.createHumanRacerState(2, fallbackCustom2, fallbackClub2);
    p2.rig.root.visible = false;
    this.players = [p1, p2];

    // Build 4 AI Opponent Cyclists (hidden automatically in 2P mode)
    this.initOpponents(initialClub);

    // Build 3D Particle & Shockwave Effects
    this.effects = new RaceEffects(initialEnv.id);
    this.scene.add(this.effects.group);

    // Build Initial Track & Environment
    this.loadEnvironment(initialEnv);
    this.syncCameraAspects();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.players[0].camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private createWindStreaksMesh(): {
    mesh: THREE.InstancedMesh;
    data: { x: number; y: number; z: number; speed: number }[];
  } {
    const streakCount = 54;
    const streakGeo = new THREE.BoxGeometry(0.018, 0.018, 1.85);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
    mesh.frustumCulled = false;
    const data: { x: number; y: number; z: number; speed: number }[] = [];
    for (let i = 0; i < streakCount; i++) {
      data.push({
        x: (Math.random() - 0.5) * 7.5,
        y: 0.4 + Math.random() * 2.5,
        z: (Math.random() - 0.5) * 14,
        speed: 14 + Math.random() * 16,
      });
    }
    this.scene.add(mesh);
    return { mesh, data };
  }

  private createMeteorVisuals(): {
    meteorGroup: THREE.Group;
    meteorTargetMesh: THREE.Mesh;
  } {
    const meteorGroup = new THREE.Group();
    const meteorCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.35, 1),
      new THREE.MeshStandardMaterial({
        color: '#2a120a',
        emissive: '#ff4500',
        emissiveIntensity: 1.55,
        roughness: 0.72,
        metalness: 0.15,
      })
    );
    const meteorHalo = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 12, 10),
      new THREE.MeshBasicMaterial({
        color: '#ff6b1a',
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    const meteorTail = new THREE.Mesh(
      new THREE.ConeGeometry(1.3, 7.6, 12),
      new THREE.MeshBasicMaterial({
        color: '#ff9e2c',
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    meteorTail.position.set(0, 4.1, 0);
    meteorGroup.add(meteorCore, meteorHalo, meteorTail);
    meteorGroup.visible = false;
    meteorGroup.frustumCulled = false;
    this.scene.add(meteorGroup);

    const meteorTargetMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 2.35, 32),
      new THREE.MeshBasicMaterial({
        color: '#ff4500',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    meteorTargetMesh.rotation.x = -Math.PI / 2;
    meteorTargetMesh.visible = false;
    meteorTargetMesh.frustumCulled = false;
    this.scene.add(meteorTargetMesh);

    return { meteorGroup, meteorTargetMesh };
  }

  private createTsunamiVisuals(): {
    tsunamiGroup: THREE.Group;
    tsunamiTargetMesh: THREE.Mesh;
  } {
    const tsunamiGroup = new THREE.Group();

    const waveBodyMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#0369a1',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.12,
      transparent: true,
      opacity: 0.88,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: '#f0f9ff',
      emissive: '#bae6fd',
      emissiveIntensity: 0.25,
      roughness: 0.45,
    });

    // Wide surging ocean base wall
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.4, 3.8), waveBodyMat);
    baseWall.position.set(0, 1.2, 0);
    tsunamiGroup.add(baseWall);

    // Towering curling wave barrel
    const barrelGeo = new THREE.CylinderGeometry(3.2, 4.1, 11.4, 18, 1, false, 0, Math.PI * 0.72);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrelMesh = new THREE.Mesh(barrelGeo, waveBodyMat);
    barrelMesh.position.set(0, 3.3, 0.2);
    barrelMesh.rotation.x = -0.32;
    tsunamiGroup.add(barrelMesh);

    // White curling foam crest lip
    const crestGeo = new THREE.CylinderGeometry(0.95, 1.15, 11.6, 14);
    crestGeo.rotateZ(Math.PI / 2);
    const crestMesh = new THREE.Mesh(crestGeo, foamMat);
    crestMesh.position.set(0, 5.75, -1.65);
    tsunamiGroup.add(crestMesh);

    // Boiling whitewater foam rollers along the base
    [-4.2, -2.1, 0, 2.1, 4.2].forEach((fx) => {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), foamMat);
      puff.position.set(fx, 0.75, -1.85);
      puff.scale.set(1.2, 0.85, 1.1);
      tsunamiGroup.add(puff);
    });

    tsunamiGroup.visible = false;
    tsunamiGroup.frustumCulled = false;
    this.scene.add(tsunamiGroup);

    const tsunamiTargetMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.25, 2.95, 32),
      new THREE.MeshBasicMaterial({
        color: '#06b6d4',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      })
    );
    tsunamiTargetMesh.rotation.x = -Math.PI / 2;
    tsunamiTargetMesh.visible = false;
    tsunamiTargetMesh.frustumCulled = false;
    this.scene.add(tsunamiTargetMesh);

    return { tsunamiGroup, tsunamiTargetMesh };
  }

  private formatTagLabel(slot: 1 | 2, custom: CyclistCustomization, club: FootballClub): string {
    const name = custom.playerName.trim();
    if (name) {
      return name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || `P${slot}`;
    }
    return this.playerMode === '2p' ? `P${slot}` : club.shortCode;
  }

  private createHumanRacerState(
    slot: 1 | 2,
    custom: CyclistCustomization,
    club: FootballClub
  ): HumanRacerState {
    const rig = this.createVehicleRig(custom, club, custom.raceNumber || (slot === 1 ? '10' : '22'));
    this.scene.add(rig.root);

    const tagTex = createRiderTagTexture(
      `P${slot}`,
      club.primaryColor,
      club.secondaryColor,
      custom.raceNumber || (slot === 1 ? '10' : '22')
    );
    const tagMat = new THREE.SpriteMaterial({
      map: tagTex,
      transparent: true,
      depthWrite: false,
    });
    const tagSprite = new THREE.Sprite(tagMat);
    tagSprite.position.set(
      0,
      this.gameMode === 'speedboat' ? 1.65 : this.gameMode === 'f1' ? 1.48 : 2.02,
      0
    );
    tagSprite.scale.set(0.95, 0.27, 1);
    tagSprite.visible = false;
    rig.root.add(tagSprite);

    const camera = new THREE.PerspectiveCamera(62, this.viewWidth / this.viewHeight, 0.2, 600);
    const headLight = new THREE.SpotLight(0xfff5e4, 0, 62, Math.PI / 5.5, 0.55, 1.4);
    headLight.castShadow = false;
    headLight.visible = false;
    this.scene.add(headLight);
    this.scene.add(headLight.target);

    const wind = this.createWindStreaksMesh();
    const meteor = this.createMeteorVisuals();
    const tsunami = this.createTsunamiVisuals();

    return {
      slot,
      rig,
      camera,
      headLight,
      club,
      custom,
      tagSprite,
      tagTex,
      windStreaks: wind.mesh,
      windStreakData: wind.data,
      meteorGroup: meteor.meteorGroup,
      meteorTargetMesh: meteor.meteorTargetMesh,
      tsunamiGroup: tsunami.tsunamiGroup,
      tsunamiTargetMesh: tsunami.tsunamiTargetMesh,
      distanceMeters: 4,
      lateralOffset: 0,
      lateralVel: 0,
      speedMps: 0,
      prevSpeedMps: 0,
      accelPitch: 0,
      steerAngle: 0,
      leanAngle: 0,
      verticalY: 0,
      verticalVel: 0,
      landingDip: 0,
      wobbleTimer: 0,
      crashFlickTimer: 0,
      crashFlickDuration: 0,
      crashSpinDir: 1,
      crashCooldown: 0,
      meteorPhase: 'none',
      meteorTimer: 0,
      meteorDuration: 3.6,
      meteorImpactDist: 0,
      meteorImpactLat: 0,
      meteorShockwaveTimer: 0,
      meteorFlingTimer: 0,
      meteorFlingBackSpeed: 0,
      splashCooldown: 0,
      obstaclesHit: 0,
      obstaclesCleared: 0,
      obstacleAlert: null,
      obstacleAlertTimer: 0,
      boostTimer: 0,
      penaltyTimer: 0,
      isDrafting: false,
      jumpCooldown: 0,
      prevJumpInput: false,
      shakeTimer: 0,
      shakeIntensity: 0,
      fxTrailAccum: 0,
      meteorTrailAccum: 0,
      topSpeedKmh: 0,
      finished: false,
      finishTimeSeconds: null,
      hitObsIds: new Set<number>(),
      passedObsIds: new Set<number>(),
      input: {
        accelerate: false,
        brake: false,
        jump: false,
        left: false,
        right: false,
      },
    };
  }

  private isSplitScreenActive(): boolean {
    return (
      this.playerMode === '2p' &&
      this.mode !== 'showcase' &&
      this.mode !== 'finished'
    );
  }

  private syncCameraAspects(): void {
    const split = this.isSplitScreenActive();
    const leftW = split ? Math.max(1, Math.floor(this.viewWidth / 2)) : this.viewWidth;
    const rightW = split ? Math.max(1, this.viewWidth - leftW) : this.viewWidth;

    this.players[0].camera.aspect = leftW / this.viewHeight;
    this.players[0].camera.updateProjectionMatrix();

    this.players[1].camera.aspect = rightW / this.viewHeight;
    this.players[1].camera.updateProjectionMatrix();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private getEffectivePixelRatio(): number {
    if (this.isSoftwareGl || this.graphicsQuality === 'standard') return 1;
    return Math.min(window.devicePixelRatio || 1, 2);
  }

  private getEffectiveShadowMapSize(): number {
    if (this.isSoftwareGl || this.graphicsQuality === 'standard') return 1024;
    const maxTex = this.renderer.capabilities.maxTextureSize || 2048;
    return Math.min(2048, maxTex);
  }

  private applyGraphicsSettings(): void {
    const dpr = this.getEffectivePixelRatio();
    this.renderer.setSize(this.viewWidth, this.viewHeight);
    this.renderer.setPixelRatio(dpr);

    const shadowSize = this.getEffectiveShadowMapSize();
    if (this.sunLight.shadow.mapSize.x !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.needsUpdate = true;
    }
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.graphicsQuality === quality) return;
    this.graphicsQuality = quality;
    this.applyGraphicsSettings();
  }

  private handleResize = () => {
    if (this.destroyed) return;
    this.viewWidth = Math.max(this.container.clientWidth, 320);
    this.viewHeight = Math.max(this.container.clientHeight, 240);
    this.syncCameraAspects();
    this.applyGraphicsSettings();
  };

  private rebuildBiomeEnvironmentMap(env: EnvironmentConfig): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const sphereGeo = new THREE.SphereGeometry(12, 16, 12);
    const posAttr = sphereGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const topCol = new THREE.Color(env.skyColor);
    const midCol = new THREE.Color(env.fogColor);
    const botCol = new THREE.Color(env.hemiGroundColor);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const ny = THREE.MathUtils.clamp(posAttr.getY(i) / 12, -1, 1);
      if (ny >= 0) {
        tmpCol.copy(midCol).lerp(topCol, Math.pow(ny, 0.65));
      } else {
        tmpCol.copy(midCol).lerp(botCol, Math.pow(-ny, 0.65));
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    sphereGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const domeMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
    });
    const dome = new THREE.Mesh(sphereGeo, domeMat);
    envScene.add(dome);

    const sunGeo = new THREE.SphereGeometry(1.65, 14, 12);
    const sunColor = new THREE.Color(env.sunColor).multiplyScalar(
      env.id === 'night' ? 1.3 : 1.8
    );
    const sunMat = new THREE.MeshBasicMaterial({ color: sunColor });
    const sunDisc = new THREE.Mesh(sunGeo, sunMat);
    sunDisc.position.set(28, 42, -22).normalize().multiplyScalar(10);
    envScene.add(sunDisc);

    // Subtle cool sky fill bounce on opposite horizon
    const fillGeo = new THREE.SphereGeometry(2.2, 10, 8);
    const fillCol = new THREE.Color(env.hemiSkyColor).multiplyScalar(1.1);
    const fillMat = new THREE.MeshBasicMaterial({ color: fillCol });
    const fillDisc = new THREE.Mesh(fillGeo, fillMat);
    fillDisc.position.set(-18, 12, 25).normalize().multiplyScalar(10);
    envScene.add(fillDisc);

    const prevEnvMap = this.envMapTexture;
    this.envMapTexture = pmrem.fromScene(envScene, 0.035).texture;
    this.scene.environment = this.envMapTexture;
    this.scene.environmentIntensity = 0.45;
    if (prevEnvMap) {
      prevEnvMap.dispose();
    }

    sphereGeo.dispose();
    domeMat.dispose();
    sunGeo.dispose();
    sunMat.dispose();
    fillGeo.dispose();
    fillMat.dispose();
    pmrem.dispose();
  }

  public loadEnvironment(env: EnvironmentConfig): void {
    this.baseEnv = env;
    const effectiveEnv = getEffectiveEnvironment(env, this.gameMode);

    this.currentEnv = effectiveEnv;
    this.scene.background = new THREE.Color(effectiveEnv.skyColor);
    this.scene.fog = new THREE.FogExp2(effectiveEnv.fogColor, effectiveEnv.fogDensity);

    this.hemiLight.color.set(effectiveEnv.hemiSkyColor);
    this.hemiLight.groundColor.set(effectiveEnv.hemiGroundColor);
    this.sunLight.color.set(effectiveEnv.sunColor);
    this.sunLight.intensity = effectiveEnv.sunIntensity;

    const headIntensity =
      effectiveEnv.id === 'night' ? 9.5 : effectiveEnv.id === 'stadium' ? 4.2 : 0;
    this.players.forEach((p, idx) => {
      const enabled = headIntensity > 0 && (idx === 0 || this.playerMode === '2p');
      p.headLight.intensity = headIntensity;
      p.headLight.visible = enabled;
    });

    this.rebuildBiomeEnvironmentMap(effectiveEnv);

    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.track = null;
    }

    const p1Club = this.players[0].club;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.track = buildTrackAndEnvironment(effectiveEnv, maxAniso, this.gameMode, {
      primary: p1Club.primaryColor,
      secondary: p1Club.secondaryColor,
      accent: p1Club.accentColor,
    });
    this.scene.add(this.track.group);
    this.effects.setEnvironment(effectiveEnv.id);

    this.resetRaceState();
  }

  private createVehicleRig(
    custom: CyclistCustomization,
    club: FootballClub,
    raceNumber: string
  ): BikeAndCyclistRig {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    if (this.gameMode === 'speedboat') {
      return buildSpeedboat(custom, club, raceNumber, maxAniso);
    }
    return this.gameMode === 'f1'
      ? buildF1Car(custom, club, raceNumber, maxAniso)
      : buildBikeAndCyclist(custom, club, raceNumber, maxAniso);
  }

  public setPlayerMode(nextPlayerMode: PlayerMode): void {
    if (this.playerMode === nextPlayerMode) return;
    this.playerMode = nextPlayerMode;

    const d = nextPlayerMode === '2p' ? 22 : 14;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    const headIntensity =
      this.currentEnv.id === 'night' ? 9.5 : this.currentEnv.id === 'stadium' ? 4.2 : 0;
    this.players[1].headLight.visible = headIntensity > 0 && nextPlayerMode === '2p';

    if (nextPlayerMode !== 'online') {
      this.clearOnlineRemotes();
    }

    this.refreshPlayerTags();
    this.syncCameraAspects();
    this.resetRaceState();
  }

  public setShowcaseFocus(slot: 1 | 2): void {
    this.showcaseFocus = slot;
  }

  private refreshPlayerTags(): void {
    this.players.forEach((p) => {
      const nextTex = createRiderTagTexture(
        this.formatTagLabel(p.slot, p.custom, p.club),
        p.club.primaryColor,
        p.club.secondaryColor,
        p.custom.raceNumber || (p.slot === 1 ? '10' : '22')
      );
      p.tagTex.dispose();
      p.tagTex = nextTex;
      const mat = p.tagSprite.material as THREE.SpriteMaterial;
      mat.map = nextTex;
      mat.needsUpdate = true;
      p.tagSprite.position.set(
        0,
        this.gameMode === 'speedboat' ? 1.65 : this.gameMode === 'f1' ? 1.48 : 2.02,
        0
      );
    });
  }

  public setGameMode(nextGameMode: GameMode, envOverride?: EnvironmentConfig): void {
    soundEngine.setGameMode(nextGameMode);
    if (this.gameMode === nextGameMode) {
      if (envOverride && envOverride.id !== this.baseEnv.id) {
        this.loadEnvironment(envOverride);
      }
      return;
    }
    this.gameMode = nextGameMode;
    if (envOverride) {
      this.baseEnv = envOverride;
    }

    const tagY = nextGameMode === 'speedboat' ? 1.65 : nextGameMode === 'f1' ? 1.48 : 2.02;

    // Rebuild P1 & P2 rigs
    this.players.forEach((p) => {
      p.rig.root.remove(p.tagSprite);
      this.scene.remove(p.rig.root);
      p.rig.dispose();

      const nextRig = this.createVehicleRig(
        p.custom,
        p.club,
        p.custom.raceNumber || (p.slot === 1 ? '10' : '22')
      );
      p.tagSprite.position.set(0, tagY, 0);
      nextRig.root.add(p.tagSprite);
      this.scene.add(nextRig.root);
      p.rig = nextRig;
    });

    // Rebuild opponent rigs with mode-appropriate rival teams & tags
    const p1Club = this.players[0].club;
    const rivalClubs = selectOpponentClubs(p1Club.id, nextGameMode);
    this.opponents.forEach((opp, idx) => {
      const nextClub = rivalClubs[idx] ?? opp.club;
      opp.club = nextClub;
      opp.rig.root.remove(opp.tagSprite);
      this.scene.remove(opp.rig.root);
      opp.rig.dispose();

      const oppCustom = buildOpponentCustomization(
        nextClub,
        opp.frameStyle,
        opp.raceNumber,
        nextGameMode,
        idx
      );
      const nextRig = this.createVehicleRig(oppCustom, nextClub, opp.raceNumber);

      const nextTagTex = createRiderTagTexture(
        nextClub.shortCode,
        nextClub.primaryColor,
        nextClub.secondaryColor,
        opp.raceNumber
      );
      opp.tagTex.dispose();
      opp.tagTex = nextTagTex;
      const mat = opp.tagSprite.material as THREE.SpriteMaterial;
      mat.map = nextTagTex;
      mat.needsUpdate = true;

      opp.tagSprite.position.set(0, tagY, 0);
      nextRig.root.add(opp.tagSprite);
      nextRig.root.visible = this.mode !== 'showcase' && this.playerMode === '1p';
      this.scene.add(nextRig.root);
      opp.rig = nextRig;
      opp.baseCruiseMps =
        nextGameMode === 'speedboat'
          ? SPEEDBOAT_OPPONENT_PACES[idx % SPEEDBOAT_OPPONENT_PACES.length]
          : nextGameMode === 'f1'
            ? F1_OPPONENT_PACES[idx % F1_OPPONENT_PACES.length]
            : OPPONENT_PACES[idx % OPPONENT_PACES.length];
    });

    // Rebuild online remote human racer rigs for the new mode
    for (const remote of this.onlineRemotes.values()) {
      remote.rig.root.remove(remote.tagSprite);
      this.scene.remove(remote.rig.root);
      remote.rig.dispose();

      const nextRig = this.createVehicleRig(
        remote.custom,
        remote.club,
        remote.custom.raceNumber || String(remote.slot)
      );
      remote.tagSprite.position.set(0, tagY, 0);
      nextRig.root.add(remote.tagSprite);
      nextRig.root.visible = this.mode !== 'showcase' && this.playerMode === 'online';
      this.scene.add(nextRig.root);
      remote.rig = nextRig;
    }

    // Reload track with scaled distance / ocean course for current mode
    this.loadEnvironment(this.baseEnv);
  }

  public clearOnlineRemotes(): void {
    for (const remote of this.onlineRemotes.values()) {
      remote.rig.root.remove(remote.tagSprite);
      this.scene.remove(remote.rig.root);
      remote.tagTex.dispose();
      remote.tagSprite.material.dispose();
      remote.rig.dispose();
    }
    this.onlineRemotes.clear();
    this.onlineSelfId = null;
    this.onlineRemainingSeconds = null;
  }

  public configureOnlineRoom(room: OnlineRoomState, selfId: string): void {
    this.onlineSelfId = selfId;
    const clubMap = new Map(FOOTBALL_CLUBS.map((c) => [c.id, c]));
    const activeIds = new Set(room.players.map((p) => p.id));

    for (const [id, remote] of this.onlineRemotes.entries()) {
      if (!activeIds.has(id) || id === selfId) {
        remote.rig.root.remove(remote.tagSprite);
        this.scene.remove(remote.rig.root);
        remote.tagTex.dispose();
        remote.tagSprite.material.dispose();
        remote.rig.dispose();
        this.onlineRemotes.delete(id);
      }
    }

    const isHighSpeed = this.gameMode !== 'cycling';
    const laneSpacing = isHighSpeed ? 3.2 : 1.65;
    const count = room.players.length;
    const tagY = this.gameMode === 'speedboat' ? 1.65 : this.gameMode === 'f1' ? 1.48 : 2.02;

    room.players.forEach((rp, idx) => {
      const centerOffset = (idx - (count - 1) / 2) * laneSpacing;
      const startDist = isHighSpeed ? 5.5 : 4.0;

      if (rp.id === selfId) {
        if (room.phase === 'waiting' || room.phase === 'countdown') {
          this.players[0].distanceMeters = startDist;
          this.players[0].lateralOffset = centerOffset;
          this.players[0].speedMps = 0;
        }
        return;
      }

      const club = clubMap.get(rp.clubId) ?? FOOTBALL_CLUBS[0];
      const shortCode =
        rp.name
          .replace(/[^A-Za-z0-9]/g, '')
          .slice(0, 4)
          .toUpperCase() || club.shortCode;
      const raceNumber = rp.customization.raceNumber || String(rp.slot);
      const existing = this.onlineRemotes.get(rp.id);

      if (existing) {
        const identityChanged =
          existing.club.id !== club.id ||
          existing.name !== rp.name ||
          existing.custom.bikeColor !== rp.customization.bikeColor ||
          existing.custom.jerseyPrimary !== rp.customization.jerseyPrimary ||
          existing.custom.frameStyle !== rp.customization.frameStyle;

        existing.slot = rp.slot;
        existing.name = rp.name;
        existing.shortCode = shortCode;
        existing.club = club;
        existing.custom = rp.customization;

        if (identityChanged) {
          existing.rig.updateCustomization(rp.customization, club);
          const nextTex = createRiderTagTexture(
            shortCode,
            club.primaryColor,
            club.secondaryColor,
            raceNumber
          );
          existing.tagTex.dispose();
          existing.tagTex = nextTex;
          const mat = existing.tagSprite.material as THREE.SpriteMaterial;
          mat.map = nextTex;
          mat.needsUpdate = true;
        }

        if (room.phase === 'waiting' || room.phase === 'countdown') {
          existing.distanceMeters = startDist;
          existing.targetDistanceMeters = startDist;
          existing.lateralOffset = centerOffset;
          existing.targetLateralOffset = centerOffset;
          existing.speedMps = 0;
          existing.targetSpeedMps = 0;
          existing.verticalY = 0;
          existing.targetVerticalY = 0;
          existing.finished = false;
          existing.finishTimeSeconds = null;
        }
        return;
      }

      const rig = this.createVehicleRig(rp.customization, club, raceNumber);
      const tagTex = createRiderTagTexture(
        shortCode,
        club.primaryColor,
        club.secondaryColor,
        raceNumber
      );
      const tagMat = new THREE.SpriteMaterial({
        map: tagTex,
        transparent: true,
        depthWrite: false,
      });
      const tagSprite = new THREE.Sprite(tagMat);
      tagSprite.position.set(0, tagY, 0);
      tagSprite.scale.set(0.95, 0.27, 1);
      rig.root.add(tagSprite);
      rig.root.visible = this.mode !== 'showcase' && this.playerMode === 'online';
      this.scene.add(rig.root);

      this.onlineRemotes.set(rp.id, {
        id: rp.id,
        slot: rp.slot,
        name: rp.name,
        shortCode,
        club,
        custom: rp.customization,
        rig,
        tagSprite,
        tagTex,
        distanceMeters: startDist,
        targetDistanceMeters: startDist,
        lateralOffset: centerOffset,
        targetLateralOffset: centerOffset,
        speedMps: 0,
        targetSpeedMps: 0,
        verticalY: 0,
        targetVerticalY: 0,
        verticalVel: 0,
        steerAngle: 0,
        targetSteerAngle: 0,
        leanAngle: 0,
        targetLeanAngle: 0,
        boostTimer: 0,
        meteorFlingTimer: 0,
        crashFlickTimer: 0,
        landingDip: 0,
        trailAccum: 0,
        finished: false,
        finishTimeSeconds: null,
      });
    });
  }

  public applyOnlineRaceState(payload: OnlineRaceStatePayload): void {
    if (this.playerMode !== 'online') return;
    this.elapsedSeconds = payload.elapsedSeconds;
    this.onlineRemainingSeconds = payload.remainingSeconds;
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = this.gameMode !== 'cycling';

    for (const snap of payload.racers) {
      if (snap.id === this.onlineSelfId) {
        const p1 = this.players[0];
        const errDist = snap.distanceMeters - p1.distanceMeters;
        if (Math.abs(errDist) > 14 || snap.meteorFlingTimer > 0 || snap.finished) {
          p1.distanceMeters = snap.distanceMeters;
        } else {
          p1.distanceMeters += errDist * 0.28;
        }

        const errLat = snap.lateralOffset - p1.lateralOffset;
        if (Math.abs(errLat) > 2.2) {
          p1.lateralOffset = snap.lateralOffset;
        } else {
          p1.lateralOffset += errLat * 0.3;
        }

        p1.speedMps = THREE.MathUtils.lerp(p1.speedMps, snap.speedMps, 0.35);
        if (Math.abs(snap.verticalY - p1.verticalY) > 0.85) {
          p1.verticalY = snap.verticalY;
          p1.verticalVel = snap.verticalVel;
        }

        // SFX & VFX cues on authoritative server transitions
        if (snap.boostTimer > p1.boostTimer + 0.45 && this.mode === 'racing') {
          soundEngine.playTurboBoost();
          if (this.track) {
            const t = THREE.MathUtils.clamp(p1.distanceMeters / this.track.totalLength, 0, 1);
            this.track.sampleAtProgress(t, _pos, _tan);
            const yaw = Math.atan2(_tan.x, _tan.z);
            this.effects.emitBoostBurst(
              p1.rig.root.position.x,
              p1.rig.root.position.y,
              p1.rig.root.position.z,
              _tan.x,
              _tan.y,
              _tan.z,
              yaw,
              isHighSpeed
            );
          }
        }

        if (snap.obstaclesHit > p1.obstaclesHit && this.mode === 'racing') {
          p1.shakeTimer = Math.max(p1.shakeTimer, 0.38);
          p1.shakeIntensity = Math.max(p1.shakeIntensity, isHighSpeed ? 0.3 : 0.22);
          p1.wobbleTimer = Math.max(p1.wobbleTimer, 0.55);
          this.effects.emitCrashSparks(
            p1.rig.root.position.x,
            p1.rig.root.position.y,
            p1.rig.root.position.z
          );
          soundEngine.playObstacleHit();
        }

        if (snap.meteorPhase === 'incoming' && p1.meteorPhase !== 'incoming') {
          if (isSpeedboat) {
            soundEngine.playTsunamiWarning();
          } else {
            soundEngine.playMeteorWarning();
          }
        } else if (snap.meteorPhase === 'shockwave' && p1.meteorPhase !== 'shockwave') {
          p1.shakeTimer = 0.65;
          p1.shakeIntensity = 0.48;
          p1.wobbleTimer = Math.max(p1.wobbleTimer, 0.85);
          if (isSpeedboat) {
            soundEngine.playTsunamiImpact();
            this.effects.emitTsunamiImpact(
              p1.rig.root.position.x,
              p1.rig.root.position.y,
              p1.rig.root.position.z
            );
          } else {
            soundEngine.playMeteorImpact();
            this.effects.emitMeteorImpact(
              p1.rig.root.position.x,
              p1.rig.root.position.y,
              p1.rig.root.position.z
            );
          }
        } else if (
          (snap.obstacleAlert === 'tsunami_canceled' || snap.obstacleAlert === 'meteor_canceled') &&
          snap.obstacleAlert !== p1.obstacleAlert
        ) {
          if (isSpeedboat) {
            soundEngine.playTsunamiCancel();
            this.effects.emitTsunamiCancel(
              p1.rig.root.position.x,
              p1.rig.root.position.y,
              p1.rig.root.position.z,
              p1.rig.root.rotation.y
            );
          } else {
            soundEngine.playMeteorCancel();
            this.effects.emitMeteorCancel(
              p1.rig.root.position.x,
              p1.rig.root.position.y,
              p1.rig.root.position.z,
              p1.rig.root.rotation.y
            );
          }
        }

        p1.boostTimer = snap.boostTimer;
        p1.penaltyTimer = snap.penaltyTimer;
        p1.isDrafting = snap.isDrafting;
        p1.meteorPhase = snap.meteorPhase;
        p1.meteorTimer = snap.meteorTimer;
        p1.meteorDuration = snap.meteorDuration;
        p1.meteorImpactDist = snap.meteorImpactDist;
        p1.meteorImpactLat = snap.meteorImpactLat;
        p1.meteorShockwaveTimer = snap.meteorShockwaveTimer;
        p1.meteorFlingTimer = snap.meteorFlingTimer;
        p1.obstaclesHit = snap.obstaclesHit;
        p1.obstaclesCleared = snap.obstaclesCleared;
        p1.topSpeedKmh = Math.max(p1.topSpeedKmh, snap.topSpeedKmh);
        p1.finished = snap.finished;
        p1.finishTimeSeconds = snap.finishTimeSeconds;
        if (snap.obstacleAlertTimer > 0 && snap.obstacleAlert) {
          p1.obstacleAlert = snap.obstacleAlert;
          p1.obstacleAlertTimer = snap.obstacleAlertTimer;
        }
      } else {
        const remote = this.onlineRemotes.get(snap.id);
        if (remote) {
          remote.targetDistanceMeters = snap.distanceMeters;
          remote.targetLateralOffset = snap.lateralOffset;
          remote.targetSpeedMps = snap.speedMps;
          remote.targetVerticalY = snap.verticalY;
          remote.verticalVel = snap.verticalVel;
          remote.targetSteerAngle = snap.steerAngle;
          remote.targetLeanAngle = snap.leanAngle;
          remote.boostTimer = snap.boostTimer;
          remote.meteorFlingTimer = snap.meteorFlingTimer;
          remote.crashFlickTimer = snap.crashFlickTimer;
          remote.finished = snap.finished;
          remote.finishTimeSeconds = snap.finishTimeSeconds;
        }
      }
    }
  }

  public applyOnlineFinish(payload: OnlineFinishPayload): void {
    if (this.finishTriggered) return;
    this.finishTriggered = true;
    this.mode = 'finished';
    this.winnerSlot = 1;
    this.elapsedSeconds = payload.elapsedSeconds;

    this.players.forEach((p) => {
      p.boostTimer = 0;
      p.penaltyTimer = 0;
      p.meteorPhase = 'none';
      p.meteorFlingTimer = 0;
      p.meteorGroup.visible = false;
      p.meteorTargetMesh.visible = false;
      p.tsunamiGroup.visible = false;
      p.tsunamiTargetMesh.visible = false;
    });

    if (payload.completed) {
      const winnerId = payload.standings[0]?.id;
      const remoteWinner = winnerId ? this.onlineRemotes.get(winnerId) : undefined;
      const pos = remoteWinner ? remoteWinner.rig.root.position : this.players[0].rig.root.position;
      const club = remoteWinner ? remoteWinner.club : this.players[0].club;
      this.effects.emitFinishConfetti(pos.x, pos.y, pos.z, club.primaryColor, club.secondaryColor);
      soundEngine.playFinishCelebration();
    }

    soundEngine.setRacingLoopActive(false);
    this.syncCameraAspects();
  }

  private initOpponents(playerClub: FootballClub): void {
    const rivalClubs = selectOpponentClubs(playerClub.id, this.gameMode);
    this.opponents = rivalClubs.map((club, idx) => {
      const raceNumber = OPPONENT_NUMBERS[idx % OPPONENT_NUMBERS.length];
      const frameStyle = OPPONENT_FRAMES[idx % OPPONENT_FRAMES.length];
      const oppCustom = buildOpponentCustomization(
        club,
        frameStyle,
        raceNumber,
        this.gameMode,
        idx
      );
      const rig = this.createVehicleRig(oppCustom, club, raceNumber);

      const tagTex = createRiderTagTexture(
        club.shortCode,
        club.primaryColor,
        club.secondaryColor,
        raceNumber
      );
      const tagMat = new THREE.SpriteMaterial({
        map: tagTex,
        transparent: true,
        depthWrite: false,
      });
      const tagSprite = new THREE.Sprite(tagMat);
      tagSprite.position.set(
        0,
        this.gameMode === 'speedboat' ? 1.65 : this.gameMode === 'f1' ? 1.48 : 2.02,
        0
      );
      tagSprite.scale.set(0.95, 0.27, 1);
      rig.root.add(tagSprite);
      rig.root.visible = this.mode !== 'showcase' && this.playerMode === '1p';

      this.scene.add(rig.root);

      return {
        id: `opp-${idx}-${club.id}`,
        club,
        raceNumber,
        frameStyle,
        rig,
        tagSprite,
        tagTex,
        baseCruiseMps:
          this.gameMode === 'speedboat'
            ? SPEEDBOAT_OPPONENT_PACES[idx % SPEEDBOAT_OPPONENT_PACES.length]
            : this.gameMode === 'f1'
              ? F1_OPPONENT_PACES[idx % F1_OPPONENT_PACES.length]
              : OPPONENT_PACES[idx % OPPONENT_PACES.length],
        preferredLane: OPPONENT_START_LANE[idx % OPPONENT_START_LANE.length],
        distanceMeters: OPPONENT_START_DIST[idx % OPPONENT_START_DIST.length],
        lateralOffset: OPPONENT_START_LANE[idx % OPPONENT_START_LANE.length],
        targetLateralOffset: OPPONENT_START_LANE[idx % OPPONENT_START_LANE.length],
        speedMps: 0,
        steerAngle: 0,
        leanAngle: 0,
        verticalY: 0,
        verticalVel: 0,
        landingDip: 0,
        wobbleTimer: 0,
        surgeTimer: 0,
        surgeCooldown: 6 + idx * 4.2,
        finished: false,
        finishTimeSeconds: null,
      };
    });
  }

  private syncOpponentClubs(playerClub: FootballClub): void {
    const rivalClubs = selectOpponentClubs(playerClub.id, this.gameMode);
    this.opponents.forEach((opp, idx) => {
      const nextClub = rivalClubs[idx];
      if (!nextClub || nextClub.id === opp.club.id) return;
      opp.club = nextClub;
      opp.rig.updateCustomization(
        buildOpponentCustomization(nextClub, opp.frameStyle, opp.raceNumber, this.gameMode, idx),
        nextClub
      );
      const nextTagTex = createRiderTagTexture(
        nextClub.shortCode,
        nextClub.primaryColor,
        nextClub.secondaryColor,
        opp.raceNumber
      );
      opp.tagTex.dispose();
      opp.tagTex = nextTagTex;
      const mat = opp.tagSprite.material as THREE.SpriteMaterial;
      mat.map = nextTagTex;
      mat.needsUpdate = true;
    });
  }

  public updateCustomization(
    custom: CyclistCustomization,
    club: FootballClub,
    slot: 1 | 2 = 1
  ): void {
    const target = this.players[slot - 1];
    const clubChanged = club.id !== target.club.id;
    target.custom = custom;
    target.club = club;
    target.rig.updateCustomization(custom, club);
    if (slot === 1 && clubChanged) {
      this.syncOpponentClubs(club);
    }
    this.refreshPlayerTags();
  }

  public setMode(mode: EngineMode): void {
    this.mode = mode;
    if (mode === 'showcase') {
      this.resetRaceState();
    }
    this.syncCameraAspects();
  }

  public preparePreRace(): void {
    this.resetRaceState();
    this.mode = 'prerace';
    this.syncCameraAspects();
  }

  public startCountdown(): void {
    this.resetRaceState();
    this.mode = 'countdown';
    this.track?.setStartLights(0);
    this.syncCameraAspects();
  }

  public setStartLights(litCount: number): void {
    this.track?.setStartLights(litCount);
  }

  public beginRace(): void {
    this.track?.setStartLights(0);
    this.mode = 'racing';
    this.syncCameraAspects();
  }

  public startNewRace(): void {
    this.resetRaceState();
    this.track?.setStartLights(0);
    this.mode = 'racing';
    this.syncCameraAspects();
  }

  public resetRaceState(): void {
    const isF1 = this.gameMode === 'f1';
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = isF1 || isSpeedboat;
    const is2P = this.playerMode === '2p';
    this.elapsedSeconds = 0;
    this.onlineRemainingSeconds = null;
    this.finishTriggered = false;
    this.winnerSlot = 1;
    this.track?.resetObstacles();
    this.track?.setStartLights(0);
    this.effects.reset();

    this.players.forEach((p, idx) => {
      p.distanceMeters = isHighSpeed ? 5.5 : 4;
      if (this.playerMode !== 'online' || idx !== 0 || this.onlineRemotes.size === 0) {
        p.lateralOffset = is2P ? (idx === 0 ? (isHighSpeed ? -2.4 : -1.35) : isHighSpeed ? 2.4 : 1.35) : 0;
      }
      p.lateralVel = 0;
      p.speedMps = 0;
      p.prevSpeedMps = 0;
      p.accelPitch = 0;
      p.steerAngle = 0;
      p.leanAngle = 0;
      p.verticalY = 0;
      p.verticalVel = 0;
      p.landingDip = 0;
      p.wobbleTimer = 0;
      p.crashFlickTimer = 0;
      p.crashFlickDuration = 0;
      p.crashSpinDir = 1;
      p.crashCooldown = 0;
      p.meteorPhase = 'none';
      p.meteorTimer = 0;
      p.meteorDuration = 3.6;
      p.meteorImpactDist = 0;
      p.meteorImpactLat = 0;
      p.meteorShockwaveTimer = 0;
      p.meteorFlingTimer = 0;
      p.meteorFlingBackSpeed = 0;
      p.meteorGroup.visible = false;
      p.meteorTargetMesh.visible = false;
      p.tsunamiGroup.visible = false;
      p.tsunamiTargetMesh.visible = false;
      p.splashCooldown = 0;
      p.obstaclesHit = 0;
      p.obstaclesCleared = 0;
      p.obstacleAlert = null;
      p.obstacleAlertTimer = 0;
      p.boostTimer = 0;
      p.penaltyTimer = 0;
      p.isDrafting = false;
      p.jumpCooldown = 0;
      p.prevJumpInput = false;
      p.shakeTimer = 0;
      p.shakeIntensity = 0;
      p.fxTrailAccum = 0;
      p.meteorTrailAccum = 0;
      p.topSpeedKmh = 0;
      p.finished = false;
      p.finishTimeSeconds = null;
      p.hitObsIds.clear();
      p.passedObsIds.clear();
    });

    this.opponents.forEach((opp, idx) => {
      opp.baseCruiseMps = isSpeedboat
        ? SPEEDBOAT_OPPONENT_PACES[idx % SPEEDBOAT_OPPONENT_PACES.length]
        : isF1
          ? F1_OPPONENT_PACES[idx % F1_OPPONENT_PACES.length]
          : OPPONENT_PACES[idx % OPPONENT_PACES.length];
      opp.distanceMeters = isHighSpeed
        ? F1_OPPONENT_START_DIST[idx % F1_OPPONENT_START_DIST.length]
        : OPPONENT_START_DIST[idx % OPPONENT_START_DIST.length];
      opp.lateralOffset = isHighSpeed
        ? F1_OPPONENT_START_LANE[idx % F1_OPPONENT_START_LANE.length]
        : OPPONENT_START_LANE[idx % OPPONENT_START_LANE.length];
      opp.targetLateralOffset = opp.lateralOffset;
      opp.preferredLane = opp.lateralOffset;
      opp.speedMps = 0;
      opp.steerAngle = 0;
      opp.leanAngle = 0;
      opp.verticalY = 0;
      opp.verticalVel = 0;
      opp.landingDip = 0;
      opp.wobbleTimer = 0;
      opp.surgeTimer = 0;
      opp.surgeCooldown = 5.5 + idx * 3.8;
      opp.finished = false;
      opp.finishTimeSeconds = null;
    });

    this.placeHumansOnTrack(0);
    this.placeOpponentsOnTrack(0);
  }

  public setInput(input: InputState, slot: 1 | 2 = 1): void {
    this.players[slot - 1].input = input;
  }

  public activateTurboBoost(durationSec = 5, slot: 1 | 2 = 1): void {
    const p = this.players[slot - 1];
    p.penaltyTimer = 0;
    p.boostTimer = durationSec;
    const minBoostSpeed =
      this.gameMode === 'speedboat' ? 104.0 : this.gameMode === 'f1' ? 100.0 : 19.5;
    if (p.speedMps < minBoostSpeed) {
      p.speedMps = minBoostSpeed;
    }
    if (this.track) {
      const t = THREE.MathUtils.clamp(p.distanceMeters / this.track.totalLength, 0, 1);
      this.track.sampleAtProgress(t, _pos, _tan);
      const yaw = Math.atan2(_tan.x, _tan.z);
      this.effects.emitBoostBurst(
        p.rig.root.position.x,
        p.rig.root.position.y,
        p.rig.root.position.z,
        _tan.x,
        _tan.y,
        _tan.z,
        yaw,
        this.gameMode !== 'cycling'
      );
    }
  }

  private triggerCrashFlick(p: HumanRacerState, spinDir: number, intensity = 1): void {
    const isHighSpeed = this.gameMode !== 'cycling';
    const launchVel =
      (isHighSpeed
        ? Math.max(10.8, Math.min(p.speedMps * 0.24, 15.2))
        : Math.max(9.0, Math.min(p.speedMps * 0.65, 13.4))) * intensity;
    p.verticalVel = Math.max(p.verticalVel, launchVel);
    p.verticalY = Math.max(p.verticalY, 0.14);
    p.crashFlickDuration = (2 * p.verticalVel) / 19.5;
    p.crashFlickTimer = p.crashFlickDuration;
    p.crashSpinDir = spinDir >= 0 ? 1 : -1;
    p.crashCooldown = 1.1;
    p.wobbleTimer = 0.65;
    p.obstacleAlert = 'hit';
    p.obstacleAlertTimer = 1.75;
    p.shakeTimer = 0.42;
    p.shakeIntensity = isHighSpeed ? 0.34 : 0.26;
    this.effects.emitCrashSparks(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z);
    soundEngine.playObstacleHit();
  }

  public startMeteorStrike(countdownSec = 3.6, slot: 1 | 2 = 1): void {
    if (this.mode !== 'racing' || this.finishTriggered || !this.track) return;
    const p = this.players[slot - 1];
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = this.gameMode !== 'cycling';
    p.meteorPhase = 'incoming';
    p.meteorDuration = countdownSec;
    p.meteorTimer = countdownSec;
    p.meteorImpactDist = Math.min(
      p.distanceMeters + (isHighSpeed ? 14 : 6),
      this.track.totalLength * 0.96
    );
    p.meteorImpactLat = p.lateralOffset;
    p.obstacleAlert = isSpeedboat ? 'tsunami_incoming' : 'meteor_incoming';
    p.obstacleAlertTimer = countdownSec;
    if (isSpeedboat) {
      soundEngine.playTsunamiWarning();
    } else {
      soundEngine.playMeteorWarning();
    }
  }

  public accelerateMeteorImpact(slot: 1 | 2 = 1): void {
    const p = this.players[slot - 1];
    if (p.meteorPhase === 'incoming') {
      p.meteorTimer = Math.min(p.meteorTimer, 0.22);
    }
  }

  public cancelMeteorFling(slot: 1 | 2 = 1): void {
    const p = this.players[slot - 1];
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = this.gameMode !== 'cycling';
    if (p.meteorPhase === 'incoming') {
      p.meteorPhase = 'none';
      p.meteorTimer = 0;
      p.meteorGroup.visible = false;
      p.meteorTargetMesh.visible = false;
      p.tsunamiGroup.visible = false;
      p.tsunamiTargetMesh.visible = false;
      p.obstacleAlert = isSpeedboat ? 'tsunami_canceled' : 'meteor_canceled';
      p.obstacleAlertTimer = 2.0;
      p.boostTimer = Math.max(p.boostTimer, 2.2);
      if (isSpeedboat) {
        this.effects.emitTsunamiCancel(
          p.rig.root.position.x,
          p.rig.root.position.y,
          p.rig.root.position.z,
          p.rig.root.rotation.y
        );
        soundEngine.playTsunamiCancel();
      } else {
        this.effects.emitMeteorCancel(
          p.rig.root.position.x,
          p.rig.root.position.y,
          p.rig.root.position.z,
          p.rig.root.rotation.y
        );
        soundEngine.playMeteorCancel();
      }
    } else if (p.meteorFlingTimer > 0) {
      p.meteorFlingTimer = 0;
      p.meteorFlingBackSpeed = 0;
      p.verticalVel = Math.min(p.verticalVel, -1.5);
      p.wobbleTimer = 0;
      p.speedMps = Math.max(p.speedMps, isSpeedboat ? 88.0 : isHighSpeed ? 82.0 : 17.5);
      p.boostTimer = Math.max(p.boostTimer, 2.5);
      p.obstacleAlert = isSpeedboat ? 'tsunami_canceled' : 'meteor_canceled';
      p.obstacleAlertTimer = 2.2;
      if (isSpeedboat) {
        this.effects.emitTsunamiCancel(
          p.rig.root.position.x,
          p.rig.root.position.y,
          p.rig.root.position.z,
          p.rig.root.rotation.y
        );
        soundEngine.playTsunamiCancel();
      } else {
        this.effects.emitMeteorCancel(
          p.rig.root.position.x,
          p.rig.root.position.y,
          p.rig.root.position.z,
          p.rig.root.rotation.y
        );
        soundEngine.playMeteorCancel();
      }
    }
  }

  private executeMeteorImpact(p: HumanRacerState): void {
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = this.gameMode !== 'cycling';
    p.meteorPhase = 'shockwave';
    p.meteorShockwaveTimer = 1.25;
    p.meteorGroup.visible = false;
    p.tsunamiGroup.visible = false;

    p.boostTimer = 0;
    p.crashFlickTimer = 0;
    p.speedMps = 0;
    p.meteorFlingTimer = 2.6;
    p.meteorFlingBackSpeed = isSpeedboat ? 62.0 : isHighSpeed ? 58.0 : 16.5;
    p.verticalVel = isSpeedboat ? 10.6 : isHighSpeed ? 9.8 : 8.8;
    p.verticalY = Math.max(p.verticalY, 0.18);
    p.wobbleTimer = 0.85;
    p.obstacleAlert = isSpeedboat ? 'tsunami_fling' : 'meteor_fling';
    p.obstacleAlertTimer = 2.6;
    p.shakeTimer = 0.65;
    p.shakeIntensity = 0.48;

    if (isSpeedboat) {
      soundEngine.playTsunamiImpact();
      this.effects.emitTsunamiImpact(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z);
    } else {
      soundEngine.playMeteorImpact();
      this.effects.emitMeteorImpact(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z);
    }
  }

  private updateHumanMeteor(p: HumanRacerState, dt: number): void {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = this.gameMode !== 'cycling';

    if (p.meteorPhase === 'incoming') {
      p.meteorTimer = Math.max(0, p.meteorTimer - dt);
      const leadDist = isSpeedboat ? 7.5 : isHighSpeed ? 6.5 : 3.0;
      p.meteorImpactDist = Math.min(p.distanceMeters + leadDist, totalLen * 0.97);
      p.meteorImpactLat = THREE.MathUtils.damp(p.meteorImpactLat, p.lateralOffset, 3.2, dt);

      const tImp = THREE.MathUtils.clamp(p.meteorImpactDist / totalLen, 0, 1);
      this.track.sampleAtProgress(tImp, _meteorPos, _meteorTan);
      _meteorRight.crossVectors(_up, _meteorTan).normalize();

      const gx = _meteorPos.x + _meteorRight.x * p.meteorImpactLat;
      const waveAtImp = isSpeedboat ? this.track.sampleWaveAt(gx, _meteorPos.z + _meteorRight.z * p.meteorImpactLat) : 0;
      const gy = _meteorPos.y + waveAtImp;
      const gz = _meteorPos.z + _meteorRight.z * p.meteorImpactLat;

      const progress = 1 - p.meteorTimer / Math.max(p.meteorDuration, 0.01);
      const remain = 1 - progress;

      if (isSpeedboat) {
        p.meteorGroup.visible = false;
        p.meteorTargetMesh.visible = false;

        // Towering 3D Tsunami wall rushing head-on toward the boat along the ocean channel
        p.tsunamiGroup.visible = true;
        p.tsunamiGroup.position.set(
          gx + _meteorTan.x * (remain * 46),
          gy - 0.1 + Math.sin(progress * Math.PI) * 0.55,
          gz + _meteorTan.z * (remain * 46)
        );
        p.tsunamiGroup.rotation.set(0, Math.atan2(_meteorTan.x, _meteorTan.z), 0);
        const waveScale = 0.65 + progress * 0.72;
        p.tsunamiGroup.scale.set(1.0 + progress * 0.35, waveScale, waveScale);

        p.tsunamiTargetMesh.visible = true;
        p.tsunamiTargetMesh.position.set(gx, gy + 0.08, gz);
        const pulse = 0.75 + Math.sin(this.elapsedSeconds * 16) * 0.18 + progress * 0.45;
        p.tsunamiTargetMesh.scale.setScalar(pulse);
        (p.tsunamiTargetMesh.material as THREE.MeshBasicMaterial).color.set(
          progress > 0.72 ? '#22d3ee' : '#06b6d4'
        );
        (p.tsunamiTargetMesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + progress * 0.4;

        p.meteorTrailAccum += dt;
        if (p.meteorTrailAccum >= 0.045) {
          p.meteorTrailAccum = 0;
          this.effects.spawnPuff(
            p.tsunamiGroup.position.x + (Math.random() - 0.5) * 4.8,
            p.tsunamiGroup.position.y + 1.2 + Math.random() * 2.5,
            p.tsunamiGroup.position.z + (Math.random() - 0.5) * 2.2,
            (Math.random() - 0.5) * 2.4,
            2.2 + Math.random() * 2.6,
            (Math.random() - 0.5) * 2.4,
            Math.random() > 0.4 ? 0xf0f9ff : 0x38bdf8,
            0.85,
            2.6,
            0.6
          );
        }
      } else {
        p.tsunamiGroup.visible = false;
        p.tsunamiTargetMesh.visible = false;

        p.meteorGroup.visible = true;
        p.meteorGroup.position.set(
          gx + _meteorTan.x * (remain * 26) + _meteorRight.x * (remain * 9),
          gy + 1.2 + remain * 42,
          gz + _meteorTan.z * (remain * 26) + _meteorRight.z * (remain * 9)
        );
        p.meteorGroup.rotation.set(0.45, Math.atan2(_meteorTan.x, _meteorTan.z), -0.22);
        p.meteorGroup.children[0].rotation.x += dt * 5.2;
        p.meteorGroup.children[0].rotation.y += dt * 3.8;

        p.meteorTargetMesh.visible = true;
        p.meteorTargetMesh.position.set(gx, gy + 0.07, gz);
        const pulse = 0.72 + Math.sin(this.elapsedSeconds * 16) * 0.16 + progress * 0.45;
        p.meteorTargetMesh.scale.setScalar(pulse);
        (p.meteorTargetMesh.material as THREE.MeshBasicMaterial).color.set(
          progress > 0.72 ? '#ef4444' : '#f97316'
        );
        (p.meteorTargetMesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + progress * 0.4;

        p.meteorTrailAccum += dt;
        if (p.meteorTrailAccum >= 0.045) {
          p.meteorTrailAccum = 0;
          this.effects.spawnPuff(
            p.meteorGroup.position.x + (Math.random() - 0.5) * 0.6,
            p.meteorGroup.position.y + 0.6,
            p.meteorGroup.position.z + (Math.random() - 0.5) * 0.6,
            (Math.random() - 0.5) * 1.4,
            1.2 + Math.random() * 1.8,
            (Math.random() - 0.5) * 1.4,
            progress > 0.65 ? 0xff4500 : 0xfb923c,
            0.7,
            2.2,
            0.55
          );
          this.effects.spawnSpark(
            p.meteorGroup.position.x,
            p.meteorGroup.position.y,
            p.meteorGroup.position.z,
            (Math.random() - 0.5) * 4,
            2 + Math.random() * 3,
            (Math.random() - 0.5) * 4,
            0xfef08a,
            0.36,
            1.35
          );
        }
      }

      if (p.meteorTimer <= 0 && this.playerMode !== 'online') {
        this.executeMeteorImpact(p);
      }
    } else if (p.meteorPhase === 'shockwave') {
      p.meteorShockwaveTimer = Math.max(0, p.meteorShockwaveTimer - dt);
      const tImp = THREE.MathUtils.clamp(p.meteorImpactDist / totalLen, 0, 1);
      this.track.sampleAtProgress(tImp, _meteorPos, _meteorTan);
      _meteorRight.crossVectors(_up, _meteorTan).normalize();
      const targetRing = isSpeedboat ? p.tsunamiTargetMesh : p.meteorTargetMesh;
      p.meteorTargetMesh.visible = !isSpeedboat && p.meteorShockwaveTimer > 0;
      p.tsunamiTargetMesh.visible = isSpeedboat && p.meteorShockwaveTimer > 0;
      targetRing.position.set(
        _meteorPos.x + _meteorRight.x * p.meteorImpactLat,
        _meteorPos.y + 0.08,
        _meteorPos.z + _meteorRight.z * p.meteorImpactLat
      );
      const expand = 1 + (1 - p.meteorShockwaveTimer / 1.25) * 4.5;
      targetRing.scale.setScalar(expand);
      (targetRing.material as THREE.MeshBasicMaterial).opacity =
        (p.meteorShockwaveTimer / 1.25) * 0.9;
      if (p.meteorShockwaveTimer <= 0) {
        p.meteorPhase = 'none';
        p.meteorTargetMesh.visible = false;
        p.tsunamiTargetMesh.visible = false;
      }
    } else {
      p.meteorGroup.visible = false;
      p.meteorTargetMesh.visible = false;
      p.tsunamiGroup.visible = false;
      p.tsunamiTargetMesh.visible = false;
    }
  }

  public activateSpeedPenalty(durationSec = 3, slot: 1 | 2 = 1): void {
    const p = this.players[slot - 1];
    p.boostTimer = 0;
    p.penaltyTimer = durationSec;
    const maxPenaltySpeed =
      this.gameMode === 'speedboat' ? 38.0 : this.gameMode === 'f1' ? 36.0 : 8.5;
    p.speedMps = Math.min(p.speedMps, maxPenaltySpeed);
  }

  private placeHumanOnTrack(p: HumanRacerState, dt: number): void {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const t = THREE.MathUtils.clamp(p.distanceMeters / totalLen, 0, 1);

    this.track.sampleAtProgress(t, _pos, _tan);
    _right.crossVectors(_up, _tan).normalize();

    const isF1 = this.gameMode === 'f1';
    const isSpeedboat = this.gameMode === 'speedboat';

    const wx = _pos.x + _right.x * p.lateralOffset;
    const wz = _pos.z + _right.z * p.lateralOffset;
    let waveY = 0;
    let wavePitch = 0;
    let waveRoll = 0;
    if (isSpeedboat) {
      waveY = this.track.sampleWaveAt(wx, wz, _waveGrad) * Math.max(0.15, 1 - p.verticalY * 0.35);
      const fwdSlope = _waveGrad.dx * _tan.x + _waveGrad.dz * _tan.z;
      const latSlope = _waveGrad.dx * _right.x + _waveGrad.dz * _right.z;
      const airBlend = p.verticalY > 0.05 ? 0.25 : 1.0;
      wavePitch = THREE.MathUtils.clamp(-Math.atan(fwdSlope) * 0.85, -0.14, 0.14) * airBlend;
      waveRoll = THREE.MathUtils.clamp(Math.atan(latSlope) * 0.6, -0.12, 0.12) * airBlend;
    }

    p.rig.root.position.set(
      wx,
      _pos.y + waveY + Math.max(0, p.verticalY) - p.landingDip,
      wz
    );

    const wobbleOffset =
      p.wobbleTimer > 0 ? Math.sin(p.wobbleTimer * 34) * 0.14 * p.wobbleTimer : 0;
    const headingYaw = Math.atan2(_tan.x, _tan.z) + p.steerAngle * 0.25 + wobbleOffset;
    const isFlingingBack = p.meteorFlingTimer > 0;
    const isCrashFlicking =
      !isFlingingBack && p.crashFlickTimer > 0 && p.crashFlickDuration > 0 && p.verticalY > 0.02;
    const flickProgress = isCrashFlicking
      ? THREE.MathUtils.clamp(1 - p.crashFlickTimer / p.crashFlickDuration, 0, 1)
      : 0;
    const airPitch = isFlingingBack
      ? -0.36 - Math.sin(this.elapsedSeconds * 11) * 0.14
      : isCrashFlicking
        ? -flickProgress * Math.PI * 2
        : p.verticalY > 0.02
          ? -THREE.MathUtils.clamp(p.verticalVel * 0.055, -0.25, 0.28)
          : 0;
    const crashRoll = isFlingingBack
      ? Math.sin(this.elapsedSeconds * 9) * 0.24
      : isCrashFlicking
        ? Math.sin(flickProgress * Math.PI) * 0.42 * p.crashSpinDir
        : 0;
    const slopePitch = -Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5)) + airPitch + wavePitch;
    p.rig.root.rotation.set(slopePitch, headingYaw, crashRoll + waveRoll, 'YXZ');

    if (p.headLight.visible) {
      p.headLight.position.set(
        p.rig.root.position.x + _tan.x * (isF1 ? 1.85 : 0.72),
        p.rig.root.position.y + (isF1 ? 0.44 : 0.96),
        p.rig.root.position.z + _tan.z * (isF1 ? 1.85 : 0.72)
      );
      p.headLight.target.position.set(
        p.rig.root.position.x + _tan.x * 24 + _right.x * (p.steerAngle * 4),
        Math.max(0, p.rig.root.position.y - 0.15),
        p.rig.root.position.z + _tan.z * 24 + _right.z * (p.steerAngle * 4)
      );
    }

    if (dt > 0) {
      p.rig.updateAnimation({
        dt,
        speedMps: this.mode === 'showcase' ? 6.5 : p.speedMps,
        steerAngle: p.steerAngle,
        leanAngle: p.leanAngle,
        isAccelerating: this.mode === 'showcase' ? true : p.input.accelerate,
        isBoosting: p.boostTimer > 0,
        isBraking: this.mode === 'racing' && p.input.brake && p.speedMps > 2,
        accelPitch: p.accelPitch,
        verticalY: Math.max(0, p.verticalY),
      });
    }
  }

  private placeHumansOnTrack(dt: number): void {
    const p1 = this.players[0];
    const p2 = this.players[1];
    const is2P = this.playerMode === '2p';

    if (this.mode === 'showcase') {
      p1.rig.root.visible = this.showcaseFocus === 1;
      p2.rig.root.visible = is2P && this.showcaseFocus === 2;
      p1.tagSprite.visible = false;
      p2.tagSprite.visible = false;
    } else {
      p1.rig.root.visible = true;
      p2.rig.root.visible = is2P;
    }

    this.placeHumanOnTrack(p1, dt);
    if (is2P) {
      this.placeHumanOnTrack(p2, dt);
    }

    // Center sky dome and shadow rig cleanly
    if (this.track) {
      if (this.mode === 'showcase') {
        const focusRig = this.players[this.showcaseFocus - 1].rig.root.position;
        _midPos.copy(focusRig);
      } else if (is2P) {
        _midPos.copy(p1.rig.root.position).lerp(p2.rig.root.position, 0.5);
      } else {
        _midPos.copy(p1.rig.root.position);
      }

      this.track.skyDome.position.set(_midPos.x, _midPos.y - 30, _midPos.z);
      this.sunLight.position.set(_midPos.x + 28, _midPos.y + 42, _midPos.z - 22);
      this.sunLight.target.position.copy(_midPos);
      this.rimLight.position.set(_midPos.x - 18, _midPos.y + 12, _midPos.z + 25);
      this.rimLight.target.position.copy(_midPos);
    }
  }

  private updateHumanPhysics(
    p: HumanRacerState,
    otherHuman: HumanRacerState | null,
    dt: number
  ): void {
    if (!this.track) return;
    const isF1 = this.gameMode === 'f1';
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = isF1 || isSpeedboat;
    const totalLen = this.track.totalLength;

    if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
    if (p.penaltyTimer > 0) p.penaltyTimer = Math.max(0, p.penaltyTimer - dt);
    if (p.obstacleAlertTimer > 0) {
      p.obstacleAlertTimer = Math.max(0, p.obstacleAlertTimer - dt);
      if (p.obstacleAlertTimer === 0) p.obstacleAlert = null;
    }
    if (p.wobbleTimer > 0) p.wobbleTimer = Math.max(0, p.wobbleTimer - dt);
    if (p.crashFlickTimer > 0) p.crashFlickTimer = Math.max(0, p.crashFlickTimer - dt);
    if (p.crashCooldown > 0) p.crashCooldown = Math.max(0, p.crashCooldown - dt);
    if (p.splashCooldown > 0) p.splashCooldown = Math.max(0, p.splashCooldown - dt);
    if (p.jumpCooldown > 0) p.jumpCooldown = Math.max(0, p.jumpCooldown - dt);

    const isBoosted = p.boostTimer > 0;
    const isPenalized = p.penaltyTimer > 0;

    const tNow = THREE.MathUtils.clamp(p.distanceMeters / totalLen, 0, 1);
    this.track.sampleAtProgress(tNow, _pos, _tan);
    const slopeSin = _tan.y;

    if (!this.finishTriggered) {
      this.updateHumanMeteor(p, dt);

      if (p.meteorFlingTimer > 0) {
        p.meteorFlingTimer = Math.max(0, p.meteorFlingTimer - dt);
        p.meteorFlingBackSpeed = THREE.MathUtils.damp(
          p.meteorFlingBackSpeed,
          isHighSpeed ? 21.0 : 7.5,
          1.35,
          dt
        );
        p.speedMps = 0;
        p.distanceMeters = Math.max(
          isHighSpeed ? 5.5 : 4.0,
          p.distanceMeters - p.meteorFlingBackSpeed * dt
        );
        const targetSteer = ((p.input.left ? 1 : 0) - (p.input.right ? 1 : 0)) * 0.35;
        p.steerAngle = THREE.MathUtils.damp(p.steerAngle, targetSteer, 7, dt);
        p.leanAngle = THREE.MathUtils.damp(p.leanAngle, 0, 8, dt);
      } else {
        // Slipstream / wake draft check behind rivals
        let isDrafting = false;
        const draftMin = isHighSpeed ? 2.4 : 1.5;
        const draftMax = isHighSpeed ? 16.5 : 8.0;
        const draftLat = isHighSpeed ? 1.2 : 0.85;

        if (this.playerMode === '2p' && otherHuman) {
          const ahead = otherHuman.distanceMeters - p.distanceMeters;
          if (
            ahead > draftMin &&
            ahead < draftMax &&
            Math.abs(otherHuman.lateralOffset - p.lateralOffset) < draftLat
          ) {
            isDrafting = true;
          }
        } else if (this.playerMode === 'online') {
          for (const remote of this.onlineRemotes.values()) {
            const ahead = remote.distanceMeters - p.distanceMeters;
            if (
              ahead > draftMin &&
              ahead < draftMax &&
              Math.abs(remote.lateralOffset - p.lateralOffset) < draftLat
            ) {
              isDrafting = true;
              break;
            }
          }
        } else if (this.playerMode === '1p') {
          for (let i = 0; i < this.opponents.length; i++) {
            const opp = this.opponents[i];
            const ahead = opp.distanceMeters - p.distanceMeters;
            if (
              ahead > draftMin &&
              ahead < draftMax &&
              Math.abs(opp.lateralOffset - p.lateralOffset) < draftLat
            ) {
              isDrafting = true;
              break;
            }
          }
        }
        p.isDrafting = isDrafting;

        // 400 km/h (111.12 m/s) in Speedboat mode, 390 km/h (108.34 m/s) in F1 mode
        const baseMaxSpeed = isSpeedboat
          ? isDrafting
            ? 104.5
            : 98.0
          : isF1
            ? isDrafting
              ? 98.61
              : 91.67
            : isDrafting
              ? 18.85
              : 17.5;
        const maxSpeed = isBoosted
          ? isSpeedboat
            ? 111.12
            : isF1
              ? 108.34
              : 28.0
          : isPenalized
            ? isSpeedboat
              ? 38.0
              : isF1
                ? 36.0
                : 8.0
            : baseMaxSpeed;

        let accel = 0;
        if (isBoosted) {
          accel = isSpeedboat ? 68.0 : isF1 ? 64.0 : 18.5;
        } else if (p.input.accelerate) {
          accel = isHighSpeed
            ? isPenalized
              ? 18.0
              : isDrafting
                ? 46.0
                : isSpeedboat
                  ? 41.0
                  : 38.0
            : isPenalized
              ? 4.5
              : isDrafting
                ? 12.2
                : 10.5;
        } else {
          accel = isHighSpeed ? -7.5 - p.speedMps * 0.1 : -2.2 - p.speedMps * 0.08;
        }

        if (p.input.brake) {
          accel -= isHighSpeed ? 65.0 : 16.0;
        }
        accel -= slopeSin * (isHighSpeed ? 12.5 : 8.5);

        p.speedMps = THREE.MathUtils.clamp(p.speedMps + accel * dt, 0, maxSpeed);
        if (isPenalized && p.speedMps > maxSpeed) {
          p.speedMps = THREE.MathUtils.damp(p.speedMps, maxSpeed, 5, dt);
        }

        const rawAccel = dt > 0 ? (p.speedMps - p.prevSpeedMps) / dt : 0;
        p.prevSpeedMps = p.speedMps;
        const pitchTarget = THREE.MathUtils.clamp(
          rawAccel * (isHighSpeed ? 0.0022 : 0.0055),
          -0.06,
          0.06
        );
        p.accelPitch = THREE.MathUtils.damp(p.accelPitch, pitchTarget, 10, dt);

        // Edge-triggered Jump / Wave Hop
        const jumpJustPressed = p.input.jump && !p.prevJumpInput;
        if (jumpJustPressed && p.verticalY <= 0.05 && p.jumpCooldown <= 0) {
          p.verticalVel = isHighSpeed ? 7.6 : 6.9;
          p.verticalY = Math.max(p.verticalY, 0.06);
          p.jumpCooldown = 0.22;
          this.effects.spawnRing(
            p.rig.root.position.x,
            p.rig.root.position.y + 0.14,
            p.rig.root.position.z,
            p.rig.root.rotation.y,
            Math.PI / 2,
            0,
            0.6,
            0,
            isHighSpeed ? 0x38bdf8 : 0xfbbf24,
            0.45,
            1.75,
            0.34
          );
          soundEngine.playRampJump();
        }
        p.prevJumpInput = p.input.jump;

        // Steering & Leaning / Hull Banking
        const airControl = p.verticalY > 0.05 ? 0.35 : 1.0;
        const steerInput = (p.input.left ? 1 : 0) - (p.input.right ? 1 : 0);
        const targetSteer = steerInput * (isHighSpeed ? 0.56 : 0.65) * airControl;
        p.steerAngle = THREE.MathUtils.damp(p.steerAngle, targetSteer, isHighSpeed ? 11 : 9, dt);

        const speedFactor = THREE.MathUtils.clamp(p.speedMps / (isHighSpeed ? 52 : 10), 0.15, 1.15);
        const targetLean = -p.steerAngle * 0.55 * speedFactor;
        p.leanAngle = THREE.MathUtils.damp(p.leanAngle, targetLean, 9, dt);

        p.distanceMeters += p.speedMps * dt;
        const latFactor = isHighSpeed ? 0.19 : 0.42;
        const targetLatVel = p.steerAngle * Math.max(p.speedMps, isHighSpeed ? 7.0 : 2.5) * latFactor;
        p.lateralVel = THREE.MathUtils.damp(p.lateralVel, targetLatVel, isHighSpeed ? 9 : 11, dt);
        p.lateralOffset += p.lateralVel * dt;

        // Arcade turbo sparks & Speedboat ocean rooster-tail wake spray
        p.fxTrailAccum += dt;
        if (p.fxTrailAccum >= 0.045 && p.verticalY <= 0.15) {
          p.fxTrailAccum = 0;
          const rx = p.rig.root.position.x;
          const ry = p.rig.root.position.y;
          const rz = p.rig.root.position.z;
          if (isSpeedboat && p.speedMps > 16) {
            const crestBoost = this.track.sampleWaveAt(rx, rz) > 0.24 ? 1.45 : 1.0;
            this.effects.spawnPuff(
              rx - _tan.x * 1.9 + (Math.random() - 0.5) * 0.7,
              ry + 0.18,
              rz - _tan.z * 1.9 + (Math.random() - 0.5) * 0.7,
              -_tan.x * 5 + (Math.random() - 0.5) * 2.1 * crestBoost,
              (0.9 + Math.random() * 1.4) * crestBoost,
              -_tan.z * 5 + (Math.random() - 0.5) * 2.1 * crestBoost,
              isBoosted ? 0x22d3ee : 0xf0f9ff,
              0.38,
              1.35 * crestBoost,
              0.42
            );
          }
          if (isBoosted) {
            this.effects.spawnSpark(
              rx - _tan.x * (isHighSpeed ? 1.8 : 0.75),
              ry + (isHighSpeed ? 0.36 : 0.55),
              rz - _tan.z * (isHighSpeed ? 1.8 : 0.75),
              -_tan.x * 7 + (Math.random() - 0.5) * 1.6,
              0.5 + Math.random() * 1.2,
              -_tan.z * 7 + (Math.random() - 0.5) * 1.6,
              isSpeedboat ? 0x22d3ee : 0x38bdf8,
              0.24,
              0.85
            );
          }
        }
      }

      // Gravity & landing compression
      if (p.verticalY > 0 || p.verticalVel > 0) {
        p.verticalY += p.verticalVel * dt;
        p.verticalVel -= 19.5 * dt;
        if (p.verticalY <= 0) {
          if (p.verticalVel < -2.2) {
            p.landingDip = Math.min(0.09, Math.abs(p.verticalVel) * 0.009);
            if (p.verticalVel < -6.5) {
              p.shakeTimer = Math.max(p.shakeTimer, 0.22);
              p.shakeIntensity = Math.max(p.shakeIntensity, 0.14);
              this.effects.emitSplash(
                p.rig.root.position.x,
                p.rig.root.position.y,
                p.rig.root.position.z,
                p.speedMps * 0.4
              );
            }
          }
          p.verticalY = 0;
          p.verticalVel = 0;
          p.crashFlickTimer = 0;
        }
      }
      if (p.landingDip > 0) {
        p.landingDip = THREE.MathUtils.damp(p.landingDip, 0, 12, dt);
        if (p.landingDip < 0.001) p.landingDip = 0;
      }

      // Wheel-to-wheel / Hull-to-hull separation against AI opponents (1P only)
      const oppSepDist = isHighSpeed ? 3.9 : 1.35;
      const oppSepLat = isHighSpeed ? 1.7 : 0.72;
      if (this.playerMode === '1p') {
        for (let i = 0; i < this.opponents.length; i++) {
          const opp = this.opponents[i];
          const dDist = p.distanceMeters - opp.distanceMeters;
          const dLat = p.lateralOffset - opp.lateralOffset;
          if (
            Math.abs(dDist) < oppSepDist &&
            Math.abs(dLat) < oppSepLat &&
            Math.abs(p.verticalY - opp.verticalY) < 0.65
          ) {
            const pushSign = dLat >= 0 ? 1 : -1;
            const overlap = oppSepLat - Math.abs(dLat);
            p.lateralOffset += pushSign * overlap * 0.6;
            opp.lateralOffset -= pushSign * overlap * 0.4;
            opp.wobbleTimer = Math.max(opp.wobbleTimer, 0.25);

            if (
              p.crashCooldown <= 0 &&
              dDist < 0 &&
              Math.abs(dLat) < oppSepLat * 0.58 &&
              p.speedMps - opp.speedMps > (isHighSpeed ? 16 : 5.0)
            ) {
              p.speedMps = Math.max(opp.speedMps * 0.82, isHighSpeed ? 16.0 : 4.2);
              opp.wobbleTimer = Math.max(opp.wobbleTimer, 0.5);
              this.triggerCrashFlick(p, pushSign, 0.92);
            } else {
              p.speedMps *= 0.985;
            }
          }
        }
      } else if (this.playerMode === 'online') {
        for (const remote of this.onlineRemotes.values()) {
          const dDist = p.distanceMeters - remote.distanceMeters;
          const dLat = p.lateralOffset - remote.lateralOffset;
          if (
            Math.abs(dDist) < oppSepDist &&
            Math.abs(dLat) < oppSepLat &&
            Math.abs(p.verticalY - remote.verticalY) < 0.65
          ) {
            const pushSign = dLat >= 0 ? 1 : -1;
            const overlap = oppSepLat - Math.abs(dLat);
            p.lateralOffset += pushSign * overlap * 0.45;
            p.wobbleTimer = Math.max(p.wobbleTimer, 0.2);
            p.speedMps *= 0.99;
          }
        }
      }

      // Track / Buoy Lane boundary collision
      const maxLat = this.track.roadHalfWidth - (isHighSpeed ? 0.96 : 0.35);
      if (Math.abs(p.lateralOffset) > maxLat) {
        p.lateralOffset = THREE.MathUtils.clamp(p.lateralOffset, -maxLat, maxLat);
        p.speedMps *= 0.96;
        p.steerAngle *= 0.5;
        if (p.speedMps > (isHighSpeed ? 26 : 9) && Math.random() < 0.35) {
          this.effects.spawnSpark(
            p.rig.root.position.x,
            p.rig.root.position.y + 0.18,
            p.rig.root.position.z,
            (Math.random() - 0.5) * 4,
            1.5 + Math.random() * 2.5,
            (Math.random() - 0.5) * 4,
            isSpeedboat ? 0x38bdf8 : 0xfbbf24,
            0.25,
            0.85
          );
        }
      }

      // Track Obstacle Collision & Ramp Interaction
      const vehicleHalfW = isHighSpeed ? 0.82 : 0.28;
      const vehicleHalfL = isHighSpeed ? 1.8 : 0.72;
      for (let i = 0; i < this.track.obstacles.length; i++) {
        const obs = this.track.obstacles[i];
        const dDist = p.distanceMeters - obs.distanceMeters;
        const dLat = Math.abs(p.lateralOffset - obs.lateralOffset);
        const alreadyHit = p.hitObsIds.has(obs.id);
        const alreadyPassed = p.passedObsIds.has(obs.id);

        if (
          Math.abs(dDist) < obs.halfLength + vehicleHalfL &&
          dLat < obs.halfWidth + vehicleHalfW
        ) {
          if (obs.type === 'ramp') {
            if (!alreadyHit && p.verticalY < 0.35 && p.speedMps > 4.5) {
              p.hitObsIds.add(obs.id);
              p.passedObsIds.add(obs.id);
              p.obstaclesCleared += 1;
              p.verticalVel = isHighSpeed
                ? Math.max(5.5, Math.min(p.speedMps * 0.11, 8.2))
                : Math.max(4.8, Math.min(p.speedMps * 0.34, 7.6));
              p.verticalY = Math.max(p.verticalY, 0.08);
              p.obstacleAlert = 'ramp';
              p.obstacleAlertTimer = 1.3;
              this.effects.emitRampLaunch(
                p.rig.root.position.x,
                p.rig.root.position.y,
                p.rig.root.position.z,
                p.rig.root.rotation.y
              );
              soundEngine.playRampJump();
            }
          } else if (obs.type === 'puddle') {
            if (p.verticalY < obs.clearanceHeight) {
              if (!alreadyHit) {
                p.hitObsIds.add(obs.id);
                p.obstaclesHit += 1;
              }
              p.speedMps = Math.max(p.speedMps * (1 - 2.1 * dt), isHighSpeed ? 14.0 : 2.5);
              p.wobbleTimer = Math.max(p.wobbleTimer, 0.25);
              p.obstacleAlert = 'puddle';
              p.obstacleAlertTimer = 1.0;
              this.effects.emitSplash(
                p.rig.root.position.x,
                p.rig.root.position.y,
                p.rig.root.position.z,
                p.speedMps
              );
              if (p.splashCooldown <= 0) {
                p.splashCooldown = 0.35;
                soundEngine.playSplash();
              }
            }
          } else {
            if (!alreadyHit && p.verticalY < obs.clearanceHeight) {
              p.hitObsIds.add(obs.id);
              p.passedObsIds.add(obs.id);
              p.obstaclesHit += 1;
              p.speedMps = Math.max(p.speedMps * (isHighSpeed ? 0.56 : 0.52), isHighSpeed ? 18.0 : 4.2);
              obs.mesh.rotation.x = 0.78;
              obs.mesh.rotation.z = p.lateralOffset >= obs.lateralOffset ? -0.45 : 0.45;
              this.triggerCrashFlick(p, p.lateralOffset >= obs.lateralOffset ? 1 : -1, 1.0);
            }
          }
        } else if (!alreadyPassed && dDist > obs.halfLength + vehicleHalfL + 0.6) {
          p.passedObsIds.add(obs.id);
          if (!alreadyHit && obs.type !== 'ramp') {
            p.obstaclesCleared += 1;
          }
        }
      }

      const speedKmh = p.speedMps * 3.6;
      if (speedKmh > p.topSpeedKmh) {
        p.topSpeedKmh = speedKmh;
      }
    } else {
      p.speedMps = THREE.MathUtils.damp(p.speedMps, 0, 1.8, dt);
      p.distanceMeters = Math.min(p.distanceMeters + p.speedMps * dt, totalLen);
      p.steerAngle = THREE.MathUtils.damp(p.steerAngle, 0, 6, dt);
      p.leanAngle = THREE.MathUtils.damp(p.leanAngle, 0, 6, dt);
    }
  }

  private resolveHumanPairCollision(): void {
    if (this.playerMode !== '2p' || this.finishTriggered) return;
    const p1 = this.players[0];
    const p2 = this.players[1];
    const isHighSpeed = this.gameMode !== 'cycling';
    const sepDist = isHighSpeed ? 3.9 : 1.35;
    const sepLat = isHighSpeed ? 1.7 : 0.72;

    const dDist = p1.distanceMeters - p2.distanceMeters;
    const dLat = p1.lateralOffset - p2.lateralOffset;
    if (
      Math.abs(dDist) < sepDist &&
      Math.abs(dLat) < sepLat &&
      Math.abs(p1.verticalY - p2.verticalY) < 0.65
    ) {
      const pushSign = dLat >= 0 ? 1 : -1;
      const overlap = sepLat - Math.abs(dLat);
      p1.lateralOffset += pushSign * overlap * 0.5;
      p2.lateralOffset -= pushSign * overlap * 0.5;
      p1.wobbleTimer = Math.max(p1.wobbleTimer, 0.22);
      p2.wobbleTimer = Math.max(p2.wobbleTimer, 0.22);
      p1.speedMps *= 0.988;
      p2.speedMps *= 0.988;
    }
  }

  private updatePhysics(dt: number): void {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const finishDist = totalLen * 0.992;

    if (this.playerMode === 'online') {
      // Server owns match clock & finish authority in online mode
      if (!this.finishTriggered) {
        this.elapsedSeconds += dt;
      }
      this.updateHumanPhysics(this.players[0], null, dt);
      this.updateOnlineRemotes(dt);
      const p1 = this.players[0];
      if (!this.finishTriggered && p1.distanceMeters >= finishDist) {
        p1.distanceMeters = Math.min(p1.distanceMeters, totalLen);
      }
    } else {
      if (!this.finishTriggered) {
        this.elapsedSeconds += dt;

        if (this.elapsedSeconds >= this.currentEnv.timeLimitSeconds) {
          this.triggerFinish(false);
          return;
        }
      }

      if (this.playerMode === '2p') {
        this.updateHumanPhysics(this.players[0], this.players[1], dt);
        this.updateHumanPhysics(this.players[1], this.players[0], dt);
        this.resolveHumanPairCollision();
      } else {
        this.updateHumanPhysics(this.players[0], null, dt);
        this.updateOpponents(dt);
      }

      if (!this.finishTriggered) {
        const p1 = this.players[0];
        const p2 = this.players[1];
        const p1Done = p1.distanceMeters >= finishDist;
        const p2Done = this.playerMode === '2p' && p2.distanceMeters >= finishDist;

        if (p1Done || p2Done) {
          if (p1Done) {
            p1.finished = true;
            p1.finishTimeSeconds = this.elapsedSeconds;
          }
          if (p2Done) {
            p2.finished = true;
            p2.finishTimeSeconds = this.elapsedSeconds;
          }
          this.winnerSlot = p1Done ? 1 : 2;
          this.triggerFinish(true);
        }
      }
    }

    const audioRacer =
      this.playerMode === '2p' && this.players[1].speedMps > this.players[0].speedMps
        ? this.players[1]
        : this.players[0];
    soundEngine.updateRacingAudio({
      dt,
      speedMps: audioRacer.speedMps,
      isAccelerating:
        this.players[0].input.accelerate ||
        (this.playerMode === '2p' && this.players[1].input.accelerate),
      isBraking:
        this.players[0].input.brake || (this.playerMode === '2p' && this.players[1].input.brake),
      isBoosted: audioRacer.boostTimer > 0,
      isAirborne: audioRacer.verticalY > 0.15,
      isF1: this.gameMode === 'f1',
      isSpeedboat: this.gameMode === 'speedboat',
      isDrafting: audioRacer.isDrafting,
      isPaused: false,
    });
  }

  private triggerFinish(completed: boolean): void {
    const p1 = this.players[0];
    const p2 = this.players[1];
    this.finishTriggered = true;
    this.mode = 'finished';

    this.players.forEach((p) => {
      p.boostTimer = 0;
      p.penaltyTimer = 0;
      p.meteorPhase = 'none';
      p.meteorFlingTimer = 0;
      p.meteorGroup.visible = false;
      p.meteorTargetMesh.visible = false;
      p.tsunamiGroup.visible = false;
      p.tsunamiTargetMesh.visible = false;
    });

    if (completed) {
      const winner = this.players[this.winnerSlot - 1];
      this.effects.emitFinishConfetti(
        winner.rig.root.position.x,
        winner.rig.root.position.y,
        winner.rig.root.position.z,
        winner.club.primaryColor,
        winner.club.secondaryColor
      );
      soundEngine.playFinishCelebration();
    }

    soundEngine.setRacingLoopActive(false);
    this.syncCameraAspects();

    const { position, standings } = this.computeStandings();
    const p2Standing = standings.find((s) => s.playerSlot === 2);
    const p2Finish: P2FinishStats | undefined =
      this.playerMode === '2p'
        ? {
            topSpeedKmh: p2.topSpeedKmh,
            obstaclesHit: p2.obstaclesHit,
            obstaclesCleared: p2.obstaclesCleared,
            position: p2Standing?.position ?? 2,
            distanceMeters: Math.round(p2.distanceMeters),
            finishTimeSeconds: p2.finishTimeSeconds,
          }
        : undefined;

    this.callbacks.onFinish(
      completed,
      this.elapsedSeconds,
      p1.topSpeedKmh,
      p1.obstaclesHit,
      p1.obstaclesCleared,
      position,
      standings.length,
      standings,
      p2Finish
    );
  }

  private updateOpponents(dt: number): void {
    if (!this.track) return;
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = this.gameMode === 'f1' || isSpeedboat;
    const totalLen = this.track.totalLength;
    const finishDist = totalLen * 0.992;
    const maxLat = this.track.roadHalfWidth - (isHighSpeed ? 1.05 : 0.65);
    const p1 = this.players[0];

    for (let i = 0; i < this.opponents.length; i++) {
      const opp = this.opponents[i];

      if (opp.wobbleTimer > 0) {
        opp.wobbleTimer = Math.max(0, opp.wobbleTimer - dt);
      }

      if (!opp.finished && !this.finishTriggered) {
        if (opp.surgeTimer > 0) {
          opp.surgeTimer = Math.max(0, opp.surgeTimer - dt);
        } else {
          opp.surgeCooldown -= dt;
          if (opp.surgeCooldown <= 0) {
            opp.surgeTimer = 2.6 + (i % 2) * 0.6;
            opp.surgeCooldown = 12.5 + Math.random() * 6.5;
          }
        }

        const tOpp = THREE.MathUtils.clamp(opp.distanceMeters / totalLen, 0, 1);
        this.track.sampleAtProgress(tOpp, _oppPos, _oppTan);
        const slopeSin = _oppTan.y;

        let desiredLat = opp.preferredLane;
        const lookAheadDist = isHighSpeed ? 46 : 22;
        const avoidMargin = isHighSpeed ? 1.55 : 0.9;
        for (let k = 0; k < this.track.obstacles.length; k++) {
          const obs = this.track.obstacles[k];
          const ahead = obs.distanceMeters - opp.distanceMeters;
          if (ahead > -0.4 && ahead < lookAheadDist) {
            if (obs.type === 'ramp') {
              if (i % 2 === 0 && Math.abs(obs.lateralOffset - desiredLat) < 1.3) {
                desiredLat = obs.lateralOffset;
                break;
              }
            } else if (Math.abs(obs.lateralOffset - desiredLat) < obs.halfWidth + avoidMargin) {
              const escapeLeft = obs.lateralOffset + obs.halfWidth + (isHighSpeed ? 2.0 : 1.35);
              const escapeRight = obs.lateralOffset - obs.halfWidth - (isHighSpeed ? 2.0 : 1.35);
              if (
                Math.abs(escapeRight) <= maxLat &&
                (obs.lateralOffset >= 0 || Math.abs(escapeLeft) > maxLat)
              ) {
                desiredLat = escapeRight;
              } else {
                desiredLat = THREE.MathUtils.clamp(escapeLeft, -maxLat, maxLat);
              }
              break;
            }
          }
        }

        const sepLon = isHighSpeed ? 5.6 : 2.6;
        const sepLat = isHighSpeed ? 1.85 : 1.0;
        for (let j = 0; j < this.opponents.length; j++) {
          if (i === j) continue;
          const other = this.opponents[j];
          if (Math.abs(other.distanceMeters - opp.distanceMeters) < sepLon) {
            const dLat = desiredLat - other.lateralOffset;
            if (Math.abs(dLat) < sepLat) {
              desiredLat = THREE.MathUtils.clamp(
                desiredLat + (dLat >= 0 ? sepLat * 0.9 : -sepLat * 0.9),
                -maxLat,
                maxLat
              );
            }
          }
        }

        opp.targetLateralOffset = THREE.MathUtils.clamp(desiredLat, -maxLat, maxLat);
        const latErr = opp.targetLateralOffset - opp.lateralOffset;
        const airControl = opp.verticalY > 0.05 ? 0.35 : 1.0;
        const desiredSteer = THREE.MathUtils.clamp(latErr * 0.45, -0.5, 0.5) * airControl;
        opp.steerAngle = THREE.MathUtils.damp(opp.steerAngle, desiredSteer, 7.5, dt);

        const speedFactor = THREE.MathUtils.clamp(opp.speedMps / (isHighSpeed ? 35 : 10), 0.15, 1.15);
        opp.leanAngle = THREE.MathUtils.damp(opp.leanAngle, -opp.steerAngle * 0.52 * speedFactor, 8, dt);

        const gapToPlayer = opp.distanceMeters - p1.distanceMeters;
        const tensionAdjust = isHighSpeed
          ? gapToPlayer < -220
            ? 5.5
            : gapToPlayer > 190
              ? -4.0
              : 0
          : gapToPlayer < -75
            ? 1.05
            : gapToPlayer > 65
              ? -0.85
              : 0;
        const isSurging = opp.surgeTimer > 0;
        const targetSpeed =
          opp.baseCruiseMps +
          (isSurging ? (isHighSpeed ? 7.2 : 1.75) : 0) +
          tensionAdjust -
          slopeSin * (isHighSpeed ? 8.0 : 3.8);

        const accel = opp.speedMps < targetSpeed ? (isHighSpeed ? 36.0 : 9.4) : isHighSpeed ? -22.0 : -5.5;
        opp.speedMps = THREE.MathUtils.clamp(
          opp.speedMps + accel * dt,
          isHighSpeed ? 22.0 : 5.5,
          isSpeedboat ? 105.0 : isHighSpeed ? 99.5 : 22.2
        );

        opp.distanceMeters += opp.speedMps * dt;
        opp.lateralOffset = THREE.MathUtils.clamp(
          opp.lateralOffset +
            opp.steerAngle * Math.max(opp.speedMps, isHighSpeed ? 7.0 : 2.5) * (isHighSpeed ? 0.19 : 0.42) * dt,
          -maxLat,
          maxLat
        );

        if (opp.verticalY > 0 || opp.verticalVel > 0) {
          opp.verticalY += opp.verticalVel * dt;
          opp.verticalVel -= 19.5 * dt;
          if (opp.verticalY <= 0) {
            if (opp.verticalVel < -2.2) {
              opp.landingDip = Math.min(0.055, Math.abs(opp.verticalVel) * 0.008);
            }
            opp.verticalY = 0;
            opp.verticalVel = 0;
          }
        }
        if (opp.landingDip > 0) {
          opp.landingDip = THREE.MathUtils.damp(opp.landingDip, 0, 12, dt);
          if (opp.landingDip < 0.001) opp.landingDip = 0;
        }

        const oppHalfL = isHighSpeed ? 1.65 : 0.68;
        const oppHalfW = isHighSpeed ? 0.76 : 0.25;
        for (let k = 0; k < this.track.obstacles.length; k++) {
          const obs = this.track.obstacles[k];
          const dDist = opp.distanceMeters - obs.distanceMeters;
          const dLat = Math.abs(opp.lateralOffset - obs.lateralOffset);
          if (Math.abs(dDist) < obs.halfLength + oppHalfL && dLat < obs.halfWidth + oppHalfW) {
            if (obs.type === 'ramp') {
              if (opp.verticalY < 0.3 && opp.speedMps > 5) {
                opp.verticalVel = isHighSpeed
                  ? Math.max(5.2, Math.min(opp.speedMps * 0.1, 7.8))
                  : Math.max(4.6, Math.min(opp.speedMps * 0.32, 7.2));
                opp.verticalY = Math.max(opp.verticalY, 0.08);
              }
            } else if (obs.type === 'puddle') {
              if (opp.verticalY < obs.clearanceHeight) {
                opp.speedMps = Math.max(opp.speedMps * (1 - 1.35 * dt), isHighSpeed ? 18.0 : 5.0);
              }
            } else if (!obs.hit && opp.verticalY < obs.clearanceHeight) {
              obs.hit = true;
              obs.passed = true;
              opp.speedMps = Math.max(opp.speedMps * 0.58, isHighSpeed ? 16.0 : 4.5);
              opp.wobbleTimer = 0.48;
              obs.mesh.rotation.x = 0.62;
              obs.mesh.rotation.z = opp.lateralOffset >= obs.lateralOffset ? -0.32 : 0.32;
            }
          }
        }

        if (opp.distanceMeters >= finishDist) {
          opp.finished = true;
          opp.finishTimeSeconds = this.elapsedSeconds;
        }
      } else {
        opp.speedMps = THREE.MathUtils.damp(opp.speedMps, 0, 1.8, dt);
        opp.distanceMeters = Math.min(opp.distanceMeters + opp.speedMps * dt, totalLen);
        opp.steerAngle = THREE.MathUtils.damp(opp.steerAngle, 0, 6, dt);
        opp.leanAngle = THREE.MathUtils.damp(opp.leanAngle, 0, 6, dt);
      }
    }
  }

  private placeOpponentsOnTrack(dt: number): void {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const showOpponents = this.mode !== 'showcase' && this.playerMode === '1p';

    for (let i = 0; i < this.opponents.length; i++) {
      const opp = this.opponents[i];
      opp.rig.root.visible = showOpponents;
      if (!showOpponents) continue;

      const t = THREE.MathUtils.clamp(opp.distanceMeters / totalLen, 0, 1);
      this.track.sampleAtProgress(t, _oppPos, _oppTan);
      _oppRight.crossVectors(_up, _oppTan).normalize();

      const oppX = _oppPos.x + _oppRight.x * opp.lateralOffset;
      const oppZ = _oppPos.z + _oppRight.z * opp.lateralOffset;
      let oppWaveY = 0;
      let oppWavePitch = 0;
      let oppWaveRoll = 0;
      if (this.gameMode === 'speedboat') {
        oppWaveY =
          this.track.sampleWaveAt(oppX, oppZ, _waveGrad) * Math.max(0.15, 1 - opp.verticalY * 0.35);
        const fwdSlope = _waveGrad.dx * _oppTan.x + _waveGrad.dz * _oppTan.z;
        const latSlope = _waveGrad.dx * _oppRight.x + _waveGrad.dz * _oppRight.z;
        oppWavePitch = THREE.MathUtils.clamp(-Math.atan(fwdSlope) * 0.8, -0.14, 0.14);
        oppWaveRoll = THREE.MathUtils.clamp(Math.atan(latSlope) * 0.55, -0.12, 0.12);
      }

      opp.rig.root.position.set(
        oppX,
        _oppPos.y + oppWaveY + Math.max(0, opp.verticalY) - opp.landingDip,
        oppZ
      );

      const wobbleOffset =
        opp.wobbleTimer > 0 ? Math.sin(opp.wobbleTimer * 32) * 0.12 * opp.wobbleTimer : 0;
      const headingYaw = Math.atan2(_oppTan.x, _oppTan.z) + opp.steerAngle * 0.25 + wobbleOffset;
      const airPitch =
        opp.verticalY > 0.02 ? -THREE.MathUtils.clamp(opp.verticalVel * 0.055, -0.25, 0.28) : 0;
      const slopePitch =
        -Math.asin(THREE.MathUtils.clamp(_oppTan.y, -0.5, 0.5)) + airPitch + oppWavePitch;
      opp.rig.root.rotation.set(slopePitch, headingYaw, oppWaveRoll, 'YXZ');

      const distToCam = opp.rig.root.position.distanceTo(this.players[0].camera.position);
      const tagMat = opp.tagSprite.material as THREE.SpriteMaterial;
      tagMat.opacity =
        distToCam > 75 ? 0 : THREE.MathUtils.clamp(1 - (distToCam - 35) / 40, 0.25, 0.95);
      opp.tagSprite.visible = distToCam < 75;

      if (dt > 0) {
        opp.rig.updateAnimation({
          dt,
          speedMps: opp.speedMps,
          steerAngle: opp.steerAngle,
          leanAngle: opp.leanAngle,
          isAccelerating: opp.speedMps > 2 && !opp.finished && this.mode === 'racing',
          isBoosting: opp.surgeTimer > 0,
          verticalY: Math.max(0, opp.verticalY),
        });
      }
    }
  }

  private updateOnlineRemotes(dt: number): void {
    const totalLen = this.track ? this.track.totalLength : 1200;
    for (const remote of this.onlineRemotes.values()) {
      if (!remote.finished && this.mode === 'racing') {
        remote.targetDistanceMeters = Math.min(
          totalLen,
          remote.targetDistanceMeters + remote.targetSpeedMps * dt
        );
      }
      remote.distanceMeters = THREE.MathUtils.damp(
        remote.distanceMeters,
        remote.targetDistanceMeters,
        14,
        dt
      );
      remote.lateralOffset = THREE.MathUtils.damp(
        remote.lateralOffset,
        remote.targetLateralOffset,
        14,
        dt
      );
      remote.speedMps = THREE.MathUtils.damp(remote.speedMps, remote.targetSpeedMps, 12, dt);
      remote.verticalY = THREE.MathUtils.damp(remote.verticalY, remote.targetVerticalY, 16, dt);
      remote.steerAngle = THREE.MathUtils.damp(remote.steerAngle, remote.targetSteerAngle, 12, dt);
      remote.leanAngle = THREE.MathUtils.damp(remote.leanAngle, remote.targetLeanAngle, 12, dt);

      if (this.track && this.gameMode === 'speedboat' && remote.verticalY <= 0.15 && remote.speedMps > 16) {
        remote.trailAccum += dt;
        if (remote.trailAccum >= 0.065) {
          remote.trailAccum = 0;
          const rx = remote.rig.root.position.x;
          const ry = remote.rig.root.position.y;
          const rz = remote.rig.root.position.z;
          this.effects.spawnPuff(
            rx + (Math.random() - 0.5) * 0.7,
            ry + 0.18,
            rz + (Math.random() - 0.5) * 0.7,
            (Math.random() - 0.5) * 2.0,
            1.1 + Math.random() * 1.1,
            (Math.random() - 0.5) * 2.0,
            remote.boostTimer > 0 ? 0x22d3ee : 0xf0f9ff,
            0.34,
            1.2,
            0.38
          );
        }
      }
    }
  }

  private placeOnlineRemotesOnTrack(dt: number): void {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const showRemotes = this.mode !== 'showcase' && this.playerMode === 'online';

    for (const remote of this.onlineRemotes.values()) {
      remote.rig.root.visible = showRemotes;
      if (!showRemotes) continue;

      const t = THREE.MathUtils.clamp(remote.distanceMeters / totalLen, 0, 1);
      this.track.sampleAtProgress(t, _oppPos, _oppTan);
      _oppRight.crossVectors(_up, _oppTan).normalize();

      const rx = _oppPos.x + _oppRight.x * remote.lateralOffset;
      const rz = _oppPos.z + _oppRight.z * remote.lateralOffset;
      let waveY = 0;
      let wavePitch = 0;
      let waveRoll = 0;
      if (this.gameMode === 'speedboat') {
        waveY =
          this.track.sampleWaveAt(rx, rz, _waveGrad) * Math.max(0.15, 1 - remote.verticalY * 0.35);
        const fwdSlope = _waveGrad.dx * _oppTan.x + _waveGrad.dz * _oppTan.z;
        const latSlope = _waveGrad.dx * _oppRight.x + _waveGrad.dz * _oppRight.z;
        wavePitch = THREE.MathUtils.clamp(-Math.atan(fwdSlope) * 0.8, -0.14, 0.14);
        waveRoll = THREE.MathUtils.clamp(Math.atan(latSlope) * 0.55, -0.12, 0.12);
      }

      remote.rig.root.position.set(
        rx,
        _oppPos.y + waveY + Math.max(0, remote.verticalY) - remote.landingDip,
        rz
      );

      const headingYaw = Math.atan2(_oppTan.x, _oppTan.z) + remote.steerAngle * 0.25;
      const isFlingingBack = remote.meteorFlingTimer > 0;
      const airPitch = isFlingingBack
        ? -0.34 - Math.sin(this.elapsedSeconds * 11) * 0.12
        : remote.verticalY > 0.02
          ? -THREE.MathUtils.clamp(remote.verticalVel * 0.055, -0.25, 0.28)
          : 0;
      const slopePitch =
        -Math.asin(THREE.MathUtils.clamp(_oppTan.y, -0.5, 0.5)) + airPitch + wavePitch;
      remote.rig.root.rotation.set(slopePitch, headingYaw, waveRoll, 'YXZ');

      const distToCam = remote.rig.root.position.distanceTo(this.players[0].camera.position);
      const tagMat = remote.tagSprite.material as THREE.SpriteMaterial;
      tagMat.opacity =
        distToCam > 95 ? 0 : THREE.MathUtils.clamp(1 - (distToCam - 45) / 50, 0.35, 0.98);
      remote.tagSprite.visible = distToCam < 95;

      if (dt > 0) {
        remote.rig.updateAnimation({
          dt,
          speedMps: remote.speedMps,
          steerAngle: remote.steerAngle,
          leanAngle: remote.leanAngle,
          isAccelerating: remote.speedMps > 2 && !remote.finished && this.mode === 'racing',
          isBoosting: remote.boostTimer > 0,
          verticalY: Math.max(0, remote.verticalY),
        });
      }
    }
  }

  private getHumanDisplayInfo(p: HumanRacerState): { name: string; shortCode: string } {
    const customName = p.custom.playerName.trim();
    const fallbackName = this.playerMode === '2p' ? `Player ${p.slot}` : p.club.name;
    const name = customName || fallbackName;
    const shortCode = customName
      ? customName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() ||
        (this.playerMode === '2p' ? `P${p.slot}` : p.club.shortCode)
      : this.playerMode === '2p'
        ? `P${p.slot}`
        : p.club.shortCode;
    return { name, shortCode };
  }

  private computeStandings(): {
    position: number;
    p2Position: number;
    standings: RacerStanding[];
  } {
    const finishDist = this.track ? this.track.totalLength * 0.992 : 1200;

    const buildHumanRaw = (p: HumanRacerState) => {
      const clampedDist = Math.min(p.distanceMeters, finishDist);
      const { name, shortCode } = this.getHumanDisplayInfo(p);
      return {
        id: this.playerMode === 'online' && this.onlineSelfId ? this.onlineSelfId : `player-${p.slot}`,
        name,
        shortCode,
        primaryColor: p.club.primaryColor,
        secondaryColor: p.club.secondaryColor,
        isPlayer: true,
        playerSlot: p.slot,
        distanceMeters: clampedDist,
        progressRatio: THREE.MathUtils.clamp(clampedDist / finishDist, 0, 1),
        finished: p.finished,
        finishTimeSeconds: p.finishTimeSeconds,
        speedMps: p.speedMps,
      };
    };

    const raw =
      this.playerMode === '2p'
        ? [buildHumanRaw(this.players[0]), buildHumanRaw(this.players[1])]
        : this.playerMode === 'online'
          ? [
              buildHumanRaw(this.players[0]),
              ...Array.from(this.onlineRemotes.values()).map((remote) => {
                const remoteDist = Math.min(remote.distanceMeters, finishDist);
                return {
                  id: remote.id,
                  name: remote.name,
                  shortCode: remote.shortCode,
                  primaryColor: remote.club.primaryColor,
                  secondaryColor: remote.club.secondaryColor,
                  isPlayer: false,
                  playerSlot: undefined,
                  distanceMeters: remoteDist,
                  progressRatio: THREE.MathUtils.clamp(remoteDist / finishDist, 0, 1),
                  finished: remote.finished,
                  finishTimeSeconds: remote.finishTimeSeconds,
                  speedMps: remote.speedMps,
                };
              }),
            ]
          : [
              buildHumanRaw(this.players[0]),
              ...this.opponents.map((opp) => {
                const oppDist = Math.min(opp.distanceMeters, finishDist);
                return {
                  id: opp.id,
                  name: opp.club.name,
                  shortCode: opp.club.shortCode,
                  primaryColor: opp.club.primaryColor,
                  secondaryColor: opp.club.secondaryColor,
                  isPlayer: false,
                  playerSlot: undefined,
                  distanceMeters: oppDist,
                  progressRatio: THREE.MathUtils.clamp(oppDist / finishDist, 0, 1),
                  finished: opp.finished,
                  finishTimeSeconds: opp.finishTimeSeconds,
                  speedMps: opp.speedMps || opp.baseCruiseMps,
                };
              }),
            ];

    raw.sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTimeSeconds ?? 0) - (b.finishTimeSeconds ?? 0);
      }
      if (a.finished !== b.finished) {
        return a.finished ? -1 : 1;
      }
      return b.distanceMeters - a.distanceMeters;
    });

    const leader = raw[0];
    const standings: RacerStanding[] = raw.map((r, idx) => {
      let gapSeconds = 0;
      if (idx > 0) {
        if (
          r.finished &&
          leader.finished &&
          r.finishTimeSeconds !== null &&
          leader.finishTimeSeconds !== null
        ) {
          gapSeconds = Math.max(0, r.finishTimeSeconds - leader.finishTimeSeconds);
        } else if (leader.finished && leader.finishTimeSeconds !== null) {
          const remaining = Math.max(0, finishDist - r.distanceMeters);
          const estTime = this.elapsedSeconds + remaining / Math.max(12, r.speedMps);
          gapSeconds = Math.max(0.05, estTime - leader.finishTimeSeconds);
        } else {
          gapSeconds = Math.max(
            0,
            (leader.distanceMeters - r.distanceMeters) / Math.max(12, r.speedMps || 15)
          );
        }
      }

      return {
        id: r.id,
        name: r.name,
        shortCode: r.shortCode,
        primaryColor: r.primaryColor,
        secondaryColor: r.secondaryColor,
        isPlayer: r.isPlayer,
        playerSlot: r.playerSlot,
        position: idx + 1,
        progressRatio: r.progressRatio,
        distanceMeters: Math.round(r.distanceMeters),
        finished: r.finished,
        finishTimeSeconds: r.finishTimeSeconds,
        gapSeconds,
      };
    });

    const p1Entry = standings.find((s) => s.playerSlot === 1);
    const p2Entry = standings.find((s) => s.playerSlot === 2);
    return {
      position: p1Entry ? p1Entry.position : 1,
      p2Position: p2Entry ? p2Entry.position : 2,
      standings,
    };
  }

  private updateWindStreaksForPlayer(p: HumanRacerState, dt: number): void {
    const mat = p.windStreaks.material as THREE.MeshBasicMaterial;
    const isHighSpeed = this.gameMode !== 'cycling';
    const isRacing = this.mode === 'racing';
    const isBoost = p.boostTimer > 0;
    const speedRatio = isRacing
      ? THREE.MathUtils.clamp((p.speedMps - (isHighSpeed ? 22 : 8)) / (isHighSpeed ? 58 : 18), 0, 1.2)
      : 0;

    const targetOpacity = isBoost ? 0.58 : speedRatio * 0.24;
    mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOpacity, 8, dt);
    mat.color.setHex(isBoost ? 0x38bdf8 : 0xe2e8f0);

    if (mat.opacity < 0.01) {
      p.windStreaks.visible = false;
      return;
    }
    p.windStreaks.visible = true;

    const bikePos = p.rig.root.position;
    const bikeYaw = p.rig.root.rotation.y;
    const sinY = Math.sin(bikeYaw);
    const cosY = Math.cos(bikeYaw);

    for (let i = 0; i < p.windStreakData.length; i++) {
      const s = p.windStreakData[i];
      s.z -= (s.speed + p.speedMps * (isBoost ? 1.8 : 0.9)) * dt;
      if (s.z < -7) {
        s.z = 7 + Math.random() * 6;
        s.x = (Math.random() - 0.5) * 6.5;
        s.y = 0.35 + Math.random() * 2.2;
      }

      const wx = bikePos.x + s.x * cosY + s.z * sinY;
      const wz = bikePos.z - s.x * sinY + s.z * cosY;
      _dummy.position.set(wx, bikePos.y + s.y, wz);
      _dummy.rotation.set(0, bikeYaw, 0);
      _dummy.scale.set(1, 1, isBoost ? 1.8 : 1.0);
      _dummy.updateMatrix();
      p.windStreaks.setMatrixAt(i, _dummy.matrix);
    }
    p.windStreaks.instanceMatrix.needsUpdate = true;
  }

  private updateWindStreaks(dt: number): void {
    this.updateWindStreaksForPlayer(this.players[0], dt);
    if (this.playerMode === '2p') {
      this.updateWindStreaksForPlayer(this.players[1], dt);
    } else {
      this.players[1].windStreaks.visible = false;
    }
  }

  private updateCameraForPlayer(p: HumanRacerState, dt: number): void {
    const cam = p.camera;
    const bikePos = p.rig.root.position;
    const bikeYaw = p.rig.root.rotation.y;
    const isSpeedboat = this.gameMode === 'speedboat';
    const isHighSpeed = this.gameMode === 'f1' || isSpeedboat;

    if (this.mode === 'showcase') {
      const radius = isSpeedboat ? 4.8 : isHighSpeed ? 4.35 : 3.15;
      _camDesired.set(
        bikePos.x + Math.sin(this.showcaseOrbitAngle) * radius,
        bikePos.y + (isSpeedboat ? 1.75 : isHighSpeed ? 1.55 : 1.45),
        bikePos.z + Math.cos(this.showcaseOrbitAngle) * radius
      );
      cam.position.lerp(_camDesired, 1 - Math.exp(-6 * dt));
      _lookTarget.set(bikePos.x, bikePos.y + (isHighSpeed ? 0.58 : 0.85), bikePos.z + 0.1);
      cam.lookAt(_lookTarget);
      cam.fov = THREE.MathUtils.damp(cam.fov, 52, 6, dt);
      cam.updateProjectionMatrix();
      return;
    }

    if (this.mode === 'finished') {
      const radius = isSpeedboat ? 5.2 : isHighSpeed ? 4.9 : 3.8;
      _camDesired.set(
        bikePos.x + Math.sin(this.showcaseOrbitAngle) * radius,
        bikePos.y + (isHighSpeed ? 1.95 : 1.75),
        bikePos.z + Math.cos(this.showcaseOrbitAngle) * radius
      );
      cam.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
      _lookTarget.set(bikePos.x, bikePos.y + (isHighSpeed ? 0.65 : 0.9), bikePos.z);
      cam.lookAt(_lookTarget);
      cam.fov = THREE.MathUtils.damp(cam.fov, 56, 5, dt);
      cam.updateProjectionMatrix();
      return;
    }

    const isBoosted = p.boostTimer > 0;
    const isFlingingBack = p.meteorFlingTimer > 0;
    const isCrashFlicking = !isFlingingBack && p.crashFlickTimer > 0;
    const chaseDist =
      (isSpeedboat
        ? isBoosted
          ? 6.1
          : 5.55
        : isHighSpeed
          ? isBoosted
            ? 5.6
            : 5.15
          : isBoosted
            ? 3.95
            : 3.55) + (isFlingingBack ? 1.65 : isCrashFlicking ? 1.15 : 0);
    const chaseHeight =
      (isSpeedboat
        ? isBoosted
          ? 2.2
          : 2.35
        : isHighSpeed
          ? isBoosted
            ? 1.95
            : 2.08
          : isBoosted
            ? 1.68
            : 1.82) + (isFlingingBack ? 0.45 : isCrashFlicking ? 0.35 : 0);

    const sinY = Math.sin(bikeYaw);
    const cosY = Math.cos(bikeYaw);

    _camDesired.set(
      bikePos.x - sinY * chaseDist,
      bikePos.y + chaseHeight,
      bikePos.z - cosY * chaseDist
    );

    cam.position.x = THREE.MathUtils.damp(cam.position.x, _camDesired.x, 9, dt);
    cam.position.y = THREE.MathUtils.damp(cam.position.y, _camDesired.y, 7, dt);
    cam.position.z = THREE.MathUtils.damp(cam.position.z, _camDesired.z, 9, dt);

    if (p.shakeTimer > 0) {
      p.shakeTimer = Math.max(0, p.shakeTimer - dt);
      const decay = p.shakeTimer * 2.1;
      const amp = p.shakeIntensity * Math.min(1, decay);
      cam.position.x += (Math.random() - 0.5) * amp;
      cam.position.y += (Math.random() - 0.5) * amp;
    }

    const lookAhead = isHighSpeed ? 6.6 : 3.9;
    const apexShift = p.steerAngle * (isHighSpeed ? 1.35 : 0.75);
    _lookTarget.set(
      bikePos.x + sinY * lookAhead + cosY * apexShift,
      bikePos.y + (isHighSpeed ? 0.76 : 1.05),
      bikePos.z + cosY * lookAhead - sinY * apexShift
    );
    cam.lookAt(_lookTarget);
    cam.rotateZ(p.leanAngle * (isHighSpeed ? 0.08 : 0.14));

    const speedRatio = THREE.MathUtils.clamp(
      p.speedMps / (isSpeedboat ? 111.12 : isHighSpeed ? 108.34 : 26),
      0,
      1
    );
    const targetFov = 60 + speedRatio * (isHighSpeed ? 19 : 14) + (isBoosted ? 9 : 0);
    cam.fov = THREE.MathUtils.damp(cam.fov, targetFov, 7, dt);
    cam.updateProjectionMatrix();
  }

  private updateCameras(dt: number): void {
    if (this.mode === 'showcase') {
      this.showcaseOrbitAngle += dt * 0.35;
      const focusPlayer = this.players[this.showcaseFocus - 1];
      this.updateCameraForPlayer(focusPlayer, dt);
      if (this.showcaseFocus === 2) {
        this.players[0].camera.position.copy(focusPlayer.camera.position);
        this.players[0].camera.quaternion.copy(focusPlayer.camera.quaternion);
        this.players[0].camera.fov = focusPlayer.camera.fov;
        this.players[0].camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.mode === 'finished') {
      this.showcaseOrbitAngle += dt * 0.48;
      const winner = this.players[this.winnerSlot - 1];
      this.updateCameraForPlayer(winner, dt);
      if (this.winnerSlot === 2) {
        this.players[0].camera.position.copy(winner.camera.position);
        this.players[0].camera.quaternion.copy(winner.camera.quaternion);
        this.players[0].camera.fov = winner.camera.fov;
        this.players[0].camera.updateProjectionMatrix();
      }
      return;
    }

    this.updateCameraForPlayer(this.players[0], dt);
    if (this.playerMode === '2p') {
      this.updateCameraForPlayer(this.players[1], dt);
    }
  }

  private renderScene(): void {
    const p1 = this.players[0];
    const p2 = this.players[1];

    if (this.isSplitScreenActive()) {
      const leftW = Math.floor(this.viewWidth / 2);
      const rightW = this.viewWidth - leftW;
      this.renderer.setScissorTest(true);

      // Left viewport: Player 1 (sees P2 tag, hides own tag)
      p1.tagSprite.visible = false;
      p2.tagSprite.visible = true;
      this.renderer.setViewport(0, 0, leftW, this.viewHeight);
      this.renderer.setScissor(0, 0, leftW, this.viewHeight);
      this.renderer.render(this.scene, p1.camera);

      // Right viewport: Player 2 (sees P1 tag, hides own tag)
      p1.tagSprite.visible = true;
      p2.tagSprite.visible = false;
      this.renderer.setViewport(leftW, 0, rightW, this.viewHeight);
      this.renderer.setScissor(leftW, 0, rightW, this.viewHeight);
      this.renderer.render(this.scene, p2.camera);

      p1.tagSprite.visible = false;
      p2.tagSprite.visible = false;
      this.renderer.setScissorTest(false);
    } else {
      p1.tagSprite.visible = false;
      p2.tagSprite.visible = false;
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, this.viewWidth, this.viewHeight);
      this.renderer.render(this.scene, p1.camera);
    }
  }

  private tick = () => {
    if (this.destroyed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTimeMs) / 1000, 0.05);
    this.lastTimeMs = now;

    const p1 = this.players[0];
    const p2 = this.players[1];
    const p2DistArg = this.playerMode === '2p' ? p2.distanceMeters : undefined;

    if (this.mode === 'racing') {
      this.updatePhysics(dt);
      this.placeHumansOnTrack(dt);
      this.placeOpponentsOnTrack(dt);
      this.placeOnlineRemotesOnTrack(dt);
      this.track?.updateFans(this.elapsedSeconds, p1.distanceMeters, p2DistArg);
      this.track?.updateEnvironment(dt);
      this.updateWindStreaks(dt);
      this.effects.update(
        dt,
        p1.rig.root.position.x,
        p1.rig.root.position.y,
        p1.rig.root.position.z,
        this.elapsedSeconds
      );
      this.updateCameras(dt);

      this.telemetryAccumulator += dt;
      if (this.telemetryAccumulator >= 0.06 && this.track) {
        this.telemetryAccumulator = 0;
        const finishDist = this.track.totalLength * 0.992;
        const p1Clamped = Math.min(p1.distanceMeters, finishDist);
        const p2Clamped = Math.min(p2.distanceMeters, finishDist);
        const { position, p2Position, standings } = this.computeStandings();
        const remainingSeconds =
          this.playerMode === 'online' && this.onlineRemainingSeconds !== null
            ? this.onlineRemainingSeconds
            : Math.max(0, this.currentEnv.timeLimitSeconds - this.elapsedSeconds);
        this.callbacks.onTelemetry({
          playerMode: this.playerMode,
          speedKmh: Math.round(p1.speedMps * 3.6),
          distanceMeters: Math.round(p1Clamped),
          totalDistanceMeters: Math.round(finishDist),
          elapsedSeconds: this.elapsedSeconds,
          remainingSeconds,
          boostRemaining: p1.boostTimer,
          penaltyRemaining: p1.penaltyTimer,
          meteorFlingRemaining: p1.meteorFlingTimer,
          isDrafting: p1.isDrafting,
          leanAngle: p1.leanAngle,
          progressRatio: THREE.MathUtils.clamp(p1Clamped / finishDist, 0, 1),
          obstaclesHit: p1.obstaclesHit,
          obstaclesCleared: p1.obstaclesCleared,
          obstacleAlert: p1.obstacleAlert,
          obstacleAlertTimer: p1.obstacleAlertTimer,
          position,
          totalRacers: standings.length,
          standings,
          p2:
            this.playerMode === '2p'
              ? {
                  speedKmh: Math.round(p2.speedMps * 3.6),
                  distanceMeters: Math.round(p2Clamped),
                  boostRemaining: p2.boostTimer,
                  penaltyRemaining: p2.penaltyTimer,
                  meteorFlingRemaining: p2.meteorFlingTimer,
                  isDrafting: p2.isDrafting,
                  leanAngle: p2.leanAngle,
                  progressRatio: THREE.MathUtils.clamp(p2Clamped / finishDist, 0, 1),
                  obstaclesHit: p2.obstaclesHit,
                  obstaclesCleared: p2.obstaclesCleared,
                  obstacleAlert: p2.obstacleAlert,
                  obstacleAlertTimer: p2.obstacleAlertTimer,
                  position: p2Position,
                }
              : undefined,
        });
      }
    } else if (this.mode === 'prerace' || this.mode === 'countdown') {
      this.placeHumansOnTrack(0);
      this.placeOpponentsOnTrack(0);
      this.placeOnlineRemotesOnTrack(0);
      this.track?.updateFans(now * 0.001, p1.distanceMeters, p2DistArg);
      this.track?.updateEnvironment(dt);
      this.effects.update(
        dt,
        p1.rig.root.position.x,
        p1.rig.root.position.y,
        p1.rig.root.position.z,
        now * 0.001
      );
      this.updateCameras(dt);
    } else if (this.mode === 'showcase') {
      this.placeHumansOnTrack(dt);
      this.placeOpponentsOnTrack(0);
      this.placeOnlineRemotesOnTrack(0);
      this.track?.updateFans(this.showcaseOrbitAngle * 2.2, p1.distanceMeters);
      this.track?.updateEnvironment(dt);
      this.updateWindStreaks(dt);
      this.effects.update(
        dt,
        p1.rig.root.position.x,
        p1.rig.root.position.y,
        p1.rig.root.position.z,
        now * 0.001
      );
      this.updateCameras(dt);
    } else if (this.mode === 'finished') {
      this.updatePhysics(dt);
      this.placeHumansOnTrack(dt);
      this.placeOpponentsOnTrack(dt);
      this.placeOnlineRemotesOnTrack(dt);
      this.track?.updateFans(
        this.showcaseOrbitAngle * 2.2 + this.elapsedSeconds,
        p1.distanceMeters,
        p2DistArg
      );
      this.track?.updateEnvironment(dt);
      this.updateWindStreaks(dt);
      this.effects.update(
        dt,
        p1.rig.root.position.x,
        p1.rig.root.position.y,
        p1.rig.root.position.z,
        this.elapsedSeconds
      );
      this.updateCameras(dt);
    } else if (this.mode === 'paused') {
      soundEngine.updateRacingAudio({
        dt,
        speedMps: 0,
        isAccelerating: false,
        isBraking: false,
        isBoosted: false,
        isF1: this.gameMode === 'f1',
        isSpeedboat: this.gameMode === 'speedboat',
        isPaused: true,
      });
    }

    this.renderScene();
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.players.forEach((p) => {
      p.tagTex.dispose();
      p.tagSprite.material.dispose();
      p.rig.dispose();
      p.windStreaks.geometry.dispose();
      (p.windStreaks.material as THREE.Material).dispose();
      p.meteorGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
      p.meteorTargetMesh.geometry.dispose();
      (p.meteorTargetMesh.material as THREE.Material).dispose();
      p.tsunamiGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
      p.tsunamiTargetMesh.geometry.dispose();
      (p.tsunamiTargetMesh.material as THREE.Material).dispose();
    });

    for (const opp of this.opponents) {
      opp.tagTex.dispose();
      opp.tagSprite.material.dispose();
      opp.rig.dispose();
    }
    this.opponents = [];
    this.clearOnlineRemotes();
    if (this.track) {
      this.track.dispose();
    }
    this.effects.dispose();
    this.envMapTexture?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
