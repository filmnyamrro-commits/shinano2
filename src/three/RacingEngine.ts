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
import { buildTrackAndEnvironment, TrackData } from './TrackAndEnvironmentBuilder';
import { createRiderTagTexture } from './textures';
import { RaceEffects } from './RaceEffects';
import { soundEngine } from '../audio/AudioEngine';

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
  private track: TrackData | null = null;
  private baseEnv: EnvironmentConfig;
  private currentEnv: EnvironmentConfig;

  // 3D Particle & Shockwave Effects
  private effects: RaceEffects;

  // Simulation state
  private gameMode: GameMode = 'cycling';
  private playerMode: PlayerMode = '1p';
  private graphicsQuality: GraphicsQuality = '4k';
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
    initialGraphicsQuality: GraphicsQuality = '4k'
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
    tagSprite.position.set(0, this.gameMode === 'f1' ? 1.48 : 2.02, 0);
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
    if (this.isSoftwareGl) return 1;
    const baseHiDpi = Math.min(window.devicePixelRatio || 1, 2);
    if (this.graphicsQuality === 'standard') {
      return 1;
    }
    if (this.graphicsQuality === 'high') {
      return baseHiDpi;
    }
    // True 4K UHD supersampling (targets 3840x2160 within GPU texture/renderbuffer limits)
    const maxTex = this.renderer.capabilities.maxTextureSize || 4096;
    const gl = this.renderer.getContext();
    const maxRb = (gl?.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number) || maxTex;
    const safeMaxDim = Math.min(maxTex, maxRb, 4096);
    const areaScale = Math.sqrt((3840 * 2160) / Math.max(this.viewWidth * this.viewHeight, 1));
    const maxAllowedRatio = Math.max(1, safeMaxDim / Math.max(this.viewWidth, this.viewHeight, 1));
    const ratio4k = Math.min(3.5, Math.max(baseHiDpi, areaScale), maxAllowedRatio);
    return Math.round(ratio4k * 20) / 20;
  }

  private getEffectiveShadowMapSize(): number {
    if (this.isSoftwareGl) return 1024;
    const maxTex = this.renderer.capabilities.maxTextureSize || 2048;
    if (this.graphicsQuality === '4k') {
      return Math.min(4096, maxTex);
    }
    if (this.graphicsQuality === 'high') {
      return Math.min(2048, maxTex);
    }
    return 1024;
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
      p.tagSprite.position.set(0, this.gameMode === 'f1' ? 1.48 : 2.02, 0);
    });
  }

  public setGameMode(nextGameMode: GameMode): void {
    if (this.gameMode === nextGameMode) return;
    this.gameMode = nextGameMode;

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
      p.tagSprite.position.set(0, nextGameMode === 'f1' ? 1.48 : 2.02, 0);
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

      opp.tagSprite.position.set(0, nextGameMode === 'f1' ? 1.48 : 2.02, 0);
      nextRig.root.add(opp.tagSprite);
      nextRig.root.visible = this.mode !== 'showcase' && this.playerMode === '1p';
      this.scene.add(nextRig.root);
      opp.rig = nextRig;
      opp.baseCruiseMps =
        nextGameMode === 'f1'
          ? F1_OPPONENT_PACES[idx % F1_OPPONENT_PACES.length]
          : OPPONENT_PACES[idx % OPPONENT_PACES.length];
    });

    // Reload track with scaled GP distance for F1 vs Cycling
    this.loadEnvironment(this.baseEnv);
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
      tagSprite.position.set(0, this.gameMode === 'f1' ? 1.48 : 2.02, 0);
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
          this.gameMode === 'f1'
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
    const is2P = this.playerMode === '2p';
    this.elapsedSeconds = 0;
    this.finishTriggered = false;
    this.winnerSlot = 1;
    this.track?.resetObstacles();
    this.track?.setStartLights(0);
    this.effects.reset();

    this.players.forEach((p, idx) => {
      p.distanceMeters = isF1 ? 5.5 : 4;
      p.lateralOffset = is2P ? (idx === 0 ? (isF1 ? -2.4 : -1.35) : isF1 ? 2.4 : 1.35) : 0;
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
      opp.baseCruiseMps = isF1
        ? F1_OPPONENT_PACES[idx % F1_OPPONENT_PACES.length]
        : OPPONENT_PACES[idx % OPPONENT_PACES.length];
      opp.distanceMeters = isF1
        ? F1_OPPONENT_START_DIST[idx % F1_OPPONENT_START_DIST.length]
        : OPPONENT_START_DIST[idx % OPPONENT_START_DIST.length];
      opp.lateralOffset = isF1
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
    const minBoostSpeed = this.gameMode === 'f1' ? 100.0 : 19.5;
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
        this.gameMode === 'f1'
      );
    }
  }

  private triggerCrashFlick(p: HumanRacerState, spinDir: number, intensity = 1): void {
    const isF1 = this.gameMode === 'f1';
    const launchVel =
      (isF1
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
    p.shakeIntensity = isF1 ? 0.34 : 0.26;
    this.effects.emitCrashSparks(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z);
    soundEngine.playObstacleHit();
  }

  public startMeteorStrike(countdownSec = 3.6, slot: 1 | 2 = 1): void {
    if (this.mode !== 'racing' || this.finishTriggered || !this.track) return;
    const p = this.players[slot - 1];
    p.meteorPhase = 'incoming';
    p.meteorDuration = countdownSec;
    p.meteorTimer = countdownSec;
    p.meteorImpactDist = Math.min(
      p.distanceMeters + (this.gameMode === 'f1' ? 14 : 6),
      this.track.totalLength * 0.96
    );
    p.meteorImpactLat = p.lateralOffset;
    p.obstacleAlert = 'meteor_incoming';
    p.obstacleAlertTimer = countdownSec;
    soundEngine.playMeteorWarning();
  }

  public accelerateMeteorImpact(slot: 1 | 2 = 1): void {
    const p = this.players[slot - 1];
    if (p.meteorPhase === 'incoming') {
      p.meteorTimer = Math.min(p.meteorTimer, 0.22);
    }
  }

  public cancelMeteorFling(slot: 1 | 2 = 1): void {
    const p = this.players[slot - 1];
    const isF1 = this.gameMode === 'f1';
    if (p.meteorPhase === 'incoming') {
      p.meteorPhase = 'none';
      p.meteorTimer = 0;
      p.meteorGroup.visible = false;
      p.meteorTargetMesh.visible = false;
      p.obstacleAlert = 'meteor_canceled';
      p.obstacleAlertTimer = 2.0;
      p.boostTimer = Math.max(p.boostTimer, 2.2);
      this.effects.emitMeteorCancel(
        p.rig.root.position.x,
        p.rig.root.position.y,
        p.rig.root.position.z,
        p.rig.root.rotation.y
      );
      soundEngine.playMeteorCancel();
    } else if (p.meteorFlingTimer > 0) {
      p.meteorFlingTimer = 0;
      p.meteorFlingBackSpeed = 0;
      p.verticalVel = Math.min(p.verticalVel, -1.5);
      p.wobbleTimer = 0;
      p.speedMps = Math.max(p.speedMps, isF1 ? 82.0 : 17.5);
      p.boostTimer = Math.max(p.boostTimer, 2.5);
      p.obstacleAlert = 'meteor_canceled';
      p.obstacleAlertTimer = 2.2;
      this.effects.emitMeteorCancel(
        p.rig.root.position.x,
        p.rig.root.position.y,
        p.rig.root.position.z,
        p.rig.root.rotation.y
      );
      soundEngine.playMeteorCancel();
    }
  }

  private executeMeteorImpact(p: HumanRacerState): void {
    const isF1 = this.gameMode === 'f1';
    p.meteorPhase = 'shockwave';
    p.meteorShockwaveTimer = 1.25;
    p.meteorGroup.visible = false;
    soundEngine.playMeteorImpact();

    p.boostTimer = 0;
    p.crashFlickTimer = 0;
    p.speedMps = 0;
    p.meteorFlingTimer = 2.6;
    p.meteorFlingBackSpeed = isF1 ? 58.0 : 16.5;
    p.verticalVel = isF1 ? 9.8 : 8.8;
    p.verticalY = Math.max(p.verticalY, 0.18);
    p.wobbleTimer = 0.85;
    p.obstacleAlert = 'meteor_fling';
    p.obstacleAlertTimer = 2.6;
    p.shakeTimer = 0.65;
    p.shakeIntensity = 0.48;
    this.effects.emitMeteorImpact(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z);
  }

  private updateHumanMeteor(p: HumanRacerState, dt: number): void {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const isF1 = this.gameMode === 'f1';

    if (p.meteorPhase === 'incoming') {
      p.meteorTimer = Math.max(0, p.meteorTimer - dt);
      const leadDist = isF1 ? 6.5 : 3.0;
      p.meteorImpactDist = Math.min(p.distanceMeters + leadDist, totalLen * 0.97);
      p.meteorImpactLat = THREE.MathUtils.damp(p.meteorImpactLat, p.lateralOffset, 3.2, dt);

      const tImp = THREE.MathUtils.clamp(p.meteorImpactDist / totalLen, 0, 1);
      this.track.sampleAtProgress(tImp, _meteorPos, _meteorTan);
      _meteorRight.crossVectors(_up, _meteorTan).normalize();

      const gx = _meteorPos.x + _meteorRight.x * p.meteorImpactLat;
      const gy = _meteorPos.y;
      const gz = _meteorPos.z + _meteorRight.z * p.meteorImpactLat;

      const progress = 1 - p.meteorTimer / Math.max(p.meteorDuration, 0.01);
      const remain = 1 - progress;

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

      if (p.meteorTimer <= 0) {
        this.executeMeteorImpact(p);
      }
    } else if (p.meteorPhase === 'shockwave') {
      p.meteorShockwaveTimer = Math.max(0, p.meteorShockwaveTimer - dt);
      const tImp = THREE.MathUtils.clamp(p.meteorImpactDist / totalLen, 0, 1);
      this.track.sampleAtProgress(tImp, _meteorPos, _meteorTan);
      _meteorRight.crossVectors(_up, _meteorTan).normalize();
      p.meteorTargetMesh.visible = p.meteorShockwaveTimer > 0;
      p.meteorTargetMesh.position.set(
        _meteorPos.x + _meteorRight.x * p.meteorImpactLat,
        _meteorPos.y + 0.08,
        _meteorPos.z + _meteorRight.z * p.meteorImpactLat
      );
      const expand = 1 + (1 - p.meteorShockwaveTimer / 1.25) * 4.5;
      p.meteorTargetMesh.scale.setScalar(expand);
      (p.meteorTargetMesh.material as THREE.MeshBasicMaterial).opacity =
        (p.meteorShockwaveTimer / 1.25) * 0.9;
      if (p.meteorShockwaveTimer <= 0) {
        p.meteorPhase = 'none';
        p.meteorTargetMesh.visible = false;
      }
    } else {
      p.meteorGroup.visible = false;
      p.meteorTargetMesh.visible = false;
    }
  }

  public activateSpeedPenalty(durationSec = 3, slot: 1 | 2 = 1): void {
    const p = this.players[slot - 1];
    p.boostTimer = 0;
    p.penaltyTimer = durationSec;
    const maxPenaltySpeed = this.gameMode === 'f1' ? 36.0 : 8.5;
    p.speedMps = Math.min(p.speedMps, maxPenaltySpeed);
  }

  private placeHumanOnTrack(p: HumanRacerState, dt: number): void {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const t = THREE.MathUtils.clamp(p.distanceMeters / totalLen, 0, 1);

    this.track.sampleAtProgress(t, _pos, _tan);
    _right.crossVectors(_up, _tan).normalize();

    const isF1 = this.gameMode === 'f1';

    p.rig.root.position.set(
      _pos.x + _right.x * p.lateralOffset,
      _pos.y + Math.max(0, p.verticalY) - p.landingDip,
      _pos.z + _right.z * p.lateralOffset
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
    const slopePitch = -Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5)) + airPitch;
    p.rig.root.rotation.set(slopePitch, headingYaw, crashRoll, 'YXZ');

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
          isF1 ? 20.0 : 7.5,
          1.35,
          dt
        );
        p.speedMps = 0;
        p.distanceMeters = Math.max(
          isF1 ? 5.5 : 4.0,
          p.distanceMeters - p.meteorFlingBackSpeed * dt
        );
        const targetSteer = ((p.input.left ? 1 : 0) - (p.input.right ? 1 : 0)) * 0.35;
        p.steerAngle = THREE.MathUtils.damp(p.steerAngle, targetSteer, 7, dt);
        p.leanAngle = THREE.MathUtils.damp(p.leanAngle, 0, 8, dt);
      } else {
        // Slipstream draft check behind rivals (AI in 1P, or the other human player in 2P!)
        let isDrafting = false;
        const draftMin = isF1 ? 2.4 : 1.5;
        const draftMax = isF1 ? 16.0 : 8.0;
        const draftLat = isF1 ? 1.15 : 0.85;

        if (this.playerMode === '2p' && otherHuman) {
          const ahead = otherHuman.distanceMeters - p.distanceMeters;
          if (
            ahead > draftMin &&
            ahead < draftMax &&
            Math.abs(otherHuman.lateralOffset - p.lateralOffset) < draftLat
          ) {
            isDrafting = true;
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

        const baseMaxSpeed = isF1
          ? isDrafting
            ? 98.61
            : 91.67
          : isDrafting
            ? 18.85
            : 17.5;
        const maxSpeed = isBoosted
          ? isF1
            ? 108.34
            : 28.0
          : isPenalized
            ? isF1
              ? 36.0
              : 8.0
            : baseMaxSpeed;

        let accel = 0;
        if (isBoosted) {
          accel = isF1 ? 64.0 : 18.5;
        } else if (p.input.accelerate) {
          accel = isF1
            ? isPenalized
              ? 18.0
              : isDrafting
                ? 44.0
                : 38.0
            : isPenalized
              ? 4.5
              : isDrafting
                ? 12.2
                : 10.5;
        } else {
          accel = isF1 ? -7.5 - p.speedMps * 0.1 : -2.2 - p.speedMps * 0.08;
        }

        if (p.input.brake) {
          accel -= isF1 ? 65.0 : 16.0;
        }
        accel -= slopeSin * (isF1 ? 12.5 : 8.5);

        p.speedMps = THREE.MathUtils.clamp(p.speedMps + accel * dt, 0, maxSpeed);
        if (isPenalized && p.speedMps > maxSpeed) {
          p.speedMps = THREE.MathUtils.damp(p.speedMps, maxSpeed, 5, dt);
        }

        const rawAccel = dt > 0 ? (p.speedMps - p.prevSpeedMps) / dt : 0;
        p.prevSpeedMps = p.speedMps;
        const pitchTarget = THREE.MathUtils.clamp(
          rawAccel * (isF1 ? 0.0022 : 0.0055),
          -0.06,
          0.06
        );
        p.accelPitch = THREE.MathUtils.damp(p.accelPitch, pitchTarget, 10, dt);

        // Edge-triggered Jump
        const jumpJustPressed = p.input.jump && !p.prevJumpInput;
        if (jumpJustPressed && p.verticalY <= 0.05 && p.jumpCooldown <= 0) {
          p.verticalVel = isF1 ? 7.6 : 6.9;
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
            isF1 ? 0x38bdf8 : 0xfbbf24,
            0.45,
            1.75,
            0.34
          );
          soundEngine.playRampJump();
        }
        p.prevJumpInput = p.input.jump;

        // Steering & Leaning
        const airControl = p.verticalY > 0.05 ? 0.35 : 1.0;
        const steerInput = (p.input.left ? 1 : 0) - (p.input.right ? 1 : 0);
        const targetSteer = steerInput * (isF1 ? 0.56 : 0.65) * airControl;
        p.steerAngle = THREE.MathUtils.damp(p.steerAngle, targetSteer, isF1 ? 11 : 9, dt);

        const speedFactor = THREE.MathUtils.clamp(p.speedMps / (isF1 ? 52 : 10), 0.15, 1.15);
        const targetLean = -p.steerAngle * 0.55 * speedFactor;
        p.leanAngle = THREE.MathUtils.damp(p.leanAngle, targetLean, 9, dt);

        p.distanceMeters += p.speedMps * dt;
        const latFactor = isF1 ? 0.19 : 0.42;
        const targetLatVel = p.steerAngle * Math.max(p.speedMps, isF1 ? 7.0 : 2.5) * latFactor;
        p.lateralVel = THREE.MathUtils.damp(p.lateralVel, targetLatVel, isF1 ? 9 : 11, dt);
        p.lateralOffset += p.lateralVel * dt;

        // Colorful arcade turbo boost spark trail
        p.fxTrailAccum += dt;
        if (p.fxTrailAccum >= 0.045 && p.verticalY <= 0.15) {
          p.fxTrailAccum = 0;
          if (isBoosted) {
            const rx = p.rig.root.position.x;
            const ry = p.rig.root.position.y;
            const rz = p.rig.root.position.z;
            this.effects.spawnSpark(
              rx - _tan.x * (isF1 ? 1.7 : 0.75),
              ry + (isF1 ? 0.36 : 0.55),
              rz - _tan.z * (isF1 ? 1.7 : 0.75),
              -_tan.x * 7 + (Math.random() - 0.5) * 1.6,
              0.5 + Math.random() * 1.2,
              -_tan.z * 7 + (Math.random() - 0.5) * 1.6,
              0x38bdf8,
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

      // Wheel-to-wheel separation against AI opponents (1P only)
      const oppSepDist = isF1 ? 3.8 : 1.35;
      const oppSepLat = isF1 ? 1.65 : 0.72;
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
              p.speedMps - opp.speedMps > (isF1 ? 16 : 5.0)
            ) {
              p.speedMps = Math.max(opp.speedMps * 0.82, isF1 ? 16.0 : 4.2);
              opp.wobbleTimer = Math.max(opp.wobbleTimer, 0.5);
              this.triggerCrashFlick(p, pushSign, 0.92);
            } else {
              p.speedMps *= 0.985;
            }
          }
        }
      }

      // Track boundary collision
      const maxLat = this.track.roadHalfWidth - (isF1 ? 0.92 : 0.35);
      if (Math.abs(p.lateralOffset) > maxLat) {
        p.lateralOffset = THREE.MathUtils.clamp(p.lateralOffset, -maxLat, maxLat);
        p.speedMps *= 0.96;
        p.steerAngle *= 0.5;
        if (p.speedMps > (isF1 ? 26 : 9) && Math.random() < 0.35) {
          this.effects.spawnSpark(
            p.rig.root.position.x,
            p.rig.root.position.y + 0.18,
            p.rig.root.position.z,
            (Math.random() - 0.5) * 4,
            1.5 + Math.random() * 2.5,
            (Math.random() - 0.5) * 4,
            0xfbbf24,
            0.25,
            0.85
          );
        }
      }

      // Track Obstacle Collision & Ramp Interaction (per-player tracking so P1 & P2 stay fair!)
      const vehicleHalfW = isF1 ? 0.78 : 0.28;
      const vehicleHalfL = isF1 ? 1.7 : 0.72;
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
              p.verticalVel = isF1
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
              p.speedMps = Math.max(p.speedMps * (1 - 2.1 * dt), isF1 ? 12.0 : 2.5);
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
              p.speedMps = Math.max(p.speedMps * (isF1 ? 0.56 : 0.52), isF1 ? 16.0 : 4.2);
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
    const isF1 = this.gameMode === 'f1';
    const sepDist = isF1 ? 3.8 : 1.35;
    const sepLat = isF1 ? 1.65 : 0.72;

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
    const isF1 = this.gameMode === 'f1';
    const totalLen = this.track.totalLength;
    const finishDist = totalLen * 0.992;
    const maxLat = this.track.roadHalfWidth - (isF1 ? 1.05 : 0.65);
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
        const lookAheadDist = isF1 ? 46 : 22;
        const avoidMargin = isF1 ? 1.55 : 0.9;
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
              const escapeLeft = obs.lateralOffset + obs.halfWidth + (isF1 ? 2.0 : 1.35);
              const escapeRight = obs.lateralOffset - obs.halfWidth - (isF1 ? 2.0 : 1.35);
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

        const sepLon = isF1 ? 5.6 : 2.6;
        const sepLat = isF1 ? 1.85 : 1.0;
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

        const speedFactor = THREE.MathUtils.clamp(opp.speedMps / (isF1 ? 35 : 10), 0.15, 1.15);
        opp.leanAngle = THREE.MathUtils.damp(opp.leanAngle, -opp.steerAngle * 0.52 * speedFactor, 8, dt);

        const gapToPlayer = opp.distanceMeters - p1.distanceMeters;
        const tensionAdjust = isF1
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
          (isSurging ? (isF1 ? 6.8 : 1.75) : 0) +
          tensionAdjust -
          slopeSin * (isF1 ? 8.0 : 3.8);

        const accel = opp.speedMps < targetSpeed ? (isF1 ? 34.0 : 9.4) : isF1 ? -22.0 : -5.5;
        opp.speedMps = THREE.MathUtils.clamp(
          opp.speedMps + accel * dt,
          isF1 ? 22.0 : 5.5,
          isF1 ? 99.5 : 22.2
        );

        opp.distanceMeters += opp.speedMps * dt;
        opp.lateralOffset = THREE.MathUtils.clamp(
          opp.lateralOffset +
            opp.steerAngle * Math.max(opp.speedMps, isF1 ? 7.0 : 2.5) * (isF1 ? 0.19 : 0.42) * dt,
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

        const oppHalfL = isF1 ? 1.6 : 0.68;
        const oppHalfW = isF1 ? 0.72 : 0.25;
        for (let k = 0; k < this.track.obstacles.length; k++) {
          const obs = this.track.obstacles[k];
          const dDist = opp.distanceMeters - obs.distanceMeters;
          const dLat = Math.abs(opp.lateralOffset - obs.lateralOffset);
          if (Math.abs(dDist) < obs.halfLength + oppHalfL && dLat < obs.halfWidth + oppHalfW) {
            if (obs.type === 'ramp') {
              if (opp.verticalY < 0.3 && opp.speedMps > 5) {
                opp.verticalVel = isF1
                  ? Math.max(5.2, Math.min(opp.speedMps * 0.1, 7.8))
                  : Math.max(4.6, Math.min(opp.speedMps * 0.32, 7.2));
                opp.verticalY = Math.max(opp.verticalY, 0.08);
              }
            } else if (obs.type === 'puddle') {
              if (opp.verticalY < obs.clearanceHeight) {
                opp.speedMps = Math.max(opp.speedMps * (1 - 1.35 * dt), isF1 ? 18.0 : 5.0);
              }
            } else if (!obs.hit && opp.verticalY < obs.clearanceHeight) {
              obs.hit = true;
              obs.passed = true;
              opp.speedMps = Math.max(opp.speedMps * 0.58, isF1 ? 16.0 : 4.5);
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

      opp.rig.root.position.set(
        _oppPos.x + _oppRight.x * opp.lateralOffset,
        _oppPos.y + Math.max(0, opp.verticalY) - opp.landingDip,
        _oppPos.z + _oppRight.z * opp.lateralOffset
      );

      const wobbleOffset =
        opp.wobbleTimer > 0 ? Math.sin(opp.wobbleTimer * 32) * 0.12 * opp.wobbleTimer : 0;
      const headingYaw = Math.atan2(_oppTan.x, _oppTan.z) + opp.steerAngle * 0.25 + wobbleOffset;
      const airPitch =
        opp.verticalY > 0.02 ? -THREE.MathUtils.clamp(opp.verticalVel * 0.055, -0.25, 0.28) : 0;
      const slopePitch = -Math.asin(THREE.MathUtils.clamp(_oppTan.y, -0.5, 0.5)) + airPitch;
      opp.rig.root.rotation.set(slopePitch, headingYaw, 0, 'YXZ');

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
        id: `player-${p.slot}`,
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
    const isF1 = this.gameMode === 'f1';
    const isRacing = this.mode === 'racing';
    const isBoost = p.boostTimer > 0;
    const speedRatio = isRacing
      ? THREE.MathUtils.clamp((p.speedMps - (isF1 ? 22 : 8)) / (isF1 ? 58 : 18), 0, 1.2)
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
    const isF1 = this.gameMode === 'f1';

    if (this.mode === 'showcase') {
      const radius = isF1 ? 4.35 : 3.15;
      _camDesired.set(
        bikePos.x + Math.sin(this.showcaseOrbitAngle) * radius,
        bikePos.y + (isF1 ? 1.55 : 1.45),
        bikePos.z + Math.cos(this.showcaseOrbitAngle) * radius
      );
      cam.position.lerp(_camDesired, 1 - Math.exp(-6 * dt));
      _lookTarget.set(bikePos.x, bikePos.y + (isF1 ? 0.55 : 0.85), bikePos.z + 0.1);
      cam.lookAt(_lookTarget);
      cam.fov = THREE.MathUtils.damp(cam.fov, 52, 6, dt);
      cam.updateProjectionMatrix();
      return;
    }

    if (this.mode === 'finished') {
      const radius = isF1 ? 4.9 : 3.8;
      _camDesired.set(
        bikePos.x + Math.sin(this.showcaseOrbitAngle) * radius,
        bikePos.y + (isF1 ? 1.85 : 1.75),
        bikePos.z + Math.cos(this.showcaseOrbitAngle) * radius
      );
      cam.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
      _lookTarget.set(bikePos.x, bikePos.y + (isF1 ? 0.6 : 0.9), bikePos.z);
      cam.lookAt(_lookTarget);
      cam.fov = THREE.MathUtils.damp(cam.fov, 56, 5, dt);
      cam.updateProjectionMatrix();
      return;
    }

    const isBoosted = p.boostTimer > 0;
    const isFlingingBack = p.meteorFlingTimer > 0;
    const isCrashFlicking = !isFlingingBack && p.crashFlickTimer > 0;
    const chaseDist =
      (isF1 ? (isBoosted ? 5.6 : 5.15) : isBoosted ? 3.95 : 3.55) +
      (isFlingingBack ? 1.65 : isCrashFlicking ? 1.15 : 0);
    const chaseHeight =
      (isF1 ? (isBoosted ? 1.95 : 2.08) : isBoosted ? 1.68 : 1.82) +
      (isFlingingBack ? 0.45 : isCrashFlicking ? 0.35 : 0);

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

    const lookAhead = isF1 ? 6.4 : 3.9;
    const apexShift = p.steerAngle * (isF1 ? 1.35 : 0.75);
    _lookTarget.set(
      bikePos.x + sinY * lookAhead + cosY * apexShift,
      bikePos.y + (isF1 ? 0.72 : 1.05),
      bikePos.z + cosY * lookAhead - sinY * apexShift
    );
    cam.lookAt(_lookTarget);
    cam.rotateZ(p.leanAngle * (isF1 ? 0.08 : 0.14));

    const speedRatio = THREE.MathUtils.clamp(p.speedMps / (isF1 ? 108.34 : 26), 0, 1);
    const targetFov = 60 + speedRatio * (isF1 ? 18 : 14) + (isBoosted ? 9 : 0);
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
        this.callbacks.onTelemetry({
          playerMode: this.playerMode,
          speedKmh: Math.round(p1.speedMps * 3.6),
          distanceMeters: Math.round(p1Clamped),
          totalDistanceMeters: Math.round(finishDist),
          elapsedSeconds: this.elapsedSeconds,
          remainingSeconds: Math.max(0, this.currentEnv.timeLimitSeconds - this.elapsedSeconds),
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
    });

    for (const opp of this.opponents) {
      opp.tagTex.dispose();
      opp.tagSprite.material.dispose();
      opp.rig.dispose();
    }
    this.opponents = [];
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
