import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import * as THREE from 'three';
import { WebSocket, WebSocketServer } from 'ws';
import { ENVIRONMENT_MAP, getEffectiveEnvironment } from './src/data/environments.ts';
import { FOOTBALL_CLUBS } from './src/data/footballClubs.ts';
import { getDifficultyConfig, getQuestionsForGrade, shuffleQuestions } from './src/data/scienceQuestions.ts';
import { buildTrackCurveAndLength, generateObstacleSpecs, type ObstacleSpec } from './src/shared/trackLayout.ts';
import type {
  CyclistCustomization,
  EnvironmentConfig,
  EnvironmentId,
  FootballClub,
  FrameStyle,
  GameMode,
  JerseyPattern,
  ObstacleAlertType,
  QuizDifficulty,
  RacerStanding,
  ScienceGrade,
  ScienceQuestion,
  TireCompound,
  VisorStyle,
} from './src/types/game.ts';
import type {
  ClientToServerMessage,
  OnlineFinishPayload,
  OnlineInputPayload,
  OnlinePlayerFinishStat,
  OnlinePlayerProfile,
  OnlinePublicRoomInfo,
  OnlineRacerSnapshot,
  OnlineRoomPlayer,
  OnlineRoomState,
  ServerToClientMessage,
} from './src/types/online.ts';

const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOM_PLAYERS = 4;
const TICK_RATE_HZ = 20;
const TICK_DT = 1 / TICK_RATE_HZ;
const TICK_MS = 1000 / TICK_RATE_HZ;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const VALID_CLUB_IDS = new Set(FOOTBALL_CLUBS.map((c) => c.id));
const CLUB_MAP = new Map<string, FootballClub>(FOOTBALL_CLUBS.map((c) => [c.id, c]));
const VALID_FRAME_STYLES = new Set<FrameStyle>([
  'aero-road',
  'mountain-trail',
  'classic-track',
  'time-trial',
]);
const VALID_VISOR_STYLES = new Set<VisorStyle>([
  'obsidian',
  'gold',
  'cyan',
  'emerald',
  'ruby',
  'clear',
]);
const VALID_TIRE_COMPOUNDS = new Set<TireCompound>([
  'soft',
  'medium',
  'hard',
  'inter',
  'wet',
  'slick',
]);
const VALID_JERSEY_PATTERNS = new Set<JerseyPattern>([
  'stripes',
  'hoops',
  'sash',
  'halves',
  'solid',
  'chevron',
]);
const VALID_ENV_IDS = new Set<EnvironmentId>(
  Object.keys(ENVIRONMENT_MAP) as EnvironmentId[]
);
const VALID_GAME_MODES = new Set<GameMode>(['cycling', 'f1', 'speedboat']);
const VALID_GRADES = new Set<ScienceGrade>([1, 2, 3, 4, 5, 6]);
const VALID_DIFFICULTIES = new Set<QuizDifficulty>(['easy', 'normal', 'hard']);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value) ? value.toLowerCase() : fallback;
}

function sanitizeName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\r\n\t\0<>]/g, '').trim().slice(0, 14);
  return cleaned || fallback;
}

function sanitizeProfile(raw: unknown, fallbackClubId = 'real-madrid'): OnlinePlayerProfile {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<OnlinePlayerProfile>;
  const clubId =
    typeof input.clubId === 'string' && VALID_CLUB_IDS.has(input.clubId)
      ? input.clubId
      : fallbackClubId;
  const club = CLUB_MAP.get(clubId) ?? FOOTBALL_CLUBS[0];
  const name = sanitizeName(input.name, club.name);
  const c = (input.customization && typeof input.customization === 'object'
    ? input.customization
    : {}) as Partial<CyclistCustomization>;

  const rawNum =
    typeof c.raceNumber === 'string' ? c.raceNumber.replace(/[^0-9]/g, '').slice(0, 2) : '10';
  const raceNumber = rawNum || '10';
  const riderScale =
    typeof c.riderScale === 'number' && Number.isFinite(c.riderScale)
      ? THREE.MathUtils.clamp(c.riderScale, 0.85, 1.15)
      : 1.0;

  const customization: CyclistCustomization = {
    playerName: sanitizeName(c.playerName, name),
    raceNumber,
    skinTone: sanitizeHex(c.skinTone, '#d9a07c'),
    riderScale,
    bikeColor: sanitizeHex(c.bikeColor, club.primaryColor),
    frameStyle:
      typeof c.frameStyle === 'string' && VALID_FRAME_STYLES.has(c.frameStyle as FrameStyle)
        ? (c.frameStyle as FrameStyle)
        : 'aero-road',
    helmetColor: sanitizeHex(c.helmetColor, club.secondaryColor),
    visorStyle:
      typeof c.visorStyle === 'string' && VALID_VISOR_STYLES.has(c.visorStyle as VisorStyle)
        ? (c.visorStyle as VisorStyle)
        : 'obsidian',
    rimColor: sanitizeHex(c.rimColor, '#1e2430'),
    tireCompound:
      typeof c.tireCompound === 'string' &&
      VALID_TIRE_COMPOUNDS.has(c.tireCompound as TireCompound)
        ? (c.tireCompound as TireCompound)
        : 'soft',
    jerseyPrimary: sanitizeHex(c.jerseyPrimary, club.primaryColor),
    jerseySecondary: sanitizeHex(c.jerseySecondary, club.secondaryColor),
    jerseyAccent: sanitizeHex(c.jerseyAccent, club.accentColor),
    jerseyPattern:
      typeof c.jerseyPattern === 'string' &&
      VALID_JERSEY_PATTERNS.has(c.jerseyPattern as JerseyPattern)
        ? (c.jerseyPattern as JerseyPattern)
        : club.pattern,
    useClubColors: typeof c.useClubColors === 'boolean' ? c.useClubColors : true,
    shortsColor: sanitizeHex(c.shortsColor, '#111827'),
    shoesColor: sanitizeHex(c.shoesColor, '#f8fafc'),
    glovesColor: sanitizeHex(c.glovesColor, '#111827'),
    socksColor: sanitizeHex(c.socksColor, '#f8fafc'),
  };

  return { name, clubId, customization };
}

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function sanitizeInput(raw: unknown): OnlineInputPayload {
  const inp = (raw && typeof raw === 'object' ? raw : {}) as Partial<OnlineInputPayload>;
  return {
    accelerate: Boolean(inp.accelerate),
    brake: Boolean(inp.brake),
    jump: Boolean(inp.jump),
    left: Boolean(inp.left),
    right: Boolean(inp.right),
  };
}

interface ClientConnection {
  ws: WebSocket;
  playerId: string;
  token: string;
  roomCode: string | null;
  msgWindowStart: number;
  msgCount: number;
  isAlive: boolean;
}

interface ActiveServerQuiz {
  quizId: string;
  question: ScienceQuestion;
  timeRemaining: number;
  maxTime: number;
  isMeteorCancel: boolean;
}

interface ServerRacerState {
  id: string;
  token: string;
  slot: number;
  profile: OnlinePlayerProfile;
  isHost: boolean;
  isReady: boolean;
  connected: boolean;
  disconnectDeadline: number | null;
  input: OnlineInputPayload;
  prevJumpInput: boolean;

  distanceMeters: number;
  lateralOffset: number;
  lateralVel: number;
  speedMps: number;
  prevSpeedMps: number;
  verticalY: number;
  verticalVel: number;
  steerAngle: number;
  leanAngle: number;
  boostTimer: number;
  penaltyTimer: number;
  isDrafting: boolean;
  wobbleTimer: number;
  crashFlickTimer: number;
  crashCooldown: number;
  jumpCooldown: number;
  obstacleAlert: ObstacleAlertType;
  obstacleAlertTimer: number;

  meteorPhase: 'none' | 'incoming' | 'shockwave';
  meteorTimer: number;
  meteorDuration: number;
  meteorImpactDist: number;
  meteorImpactLat: number;
  meteorShockwaveTimer: number;
  meteorFlingTimer: number;
  meteorFlingBackSpeed: number;

  obstaclesHit: number;
  obstaclesCleared: number;
  topSpeedKmh: number;
  finished: boolean;
  finishTimeSeconds: number | null;
  hitObsIds: Set<number>;
  passedObsIds: Set<number>;

  correctAnswers: number;
  incorrectAnswers: number;
  totalBoosts: number;
  questionCount: number;
  nextQuizDelay: number;
  activeQuiz: ActiveServerQuiz | null;
  quizDeck: ScienceQuestion[];
  quizDeckIdx: number;
}

interface ServerRoom {
  roomCode: string;
  isPublic: boolean;
  phase: 'waiting' | 'countdown' | 'racing' | 'finished';
  hostId: string;
  gameMode: GameMode;
  environmentId: EnvironmentId;
  grade: ScienceGrade;
  difficulty: QuizDifficulty;
  countdownLights: number;
  countdownLabel: string;
  winnerId: string | null;
  players: ServerRacerState[];

  // Active race track & simulation handles
  effectiveEnv: EnvironmentConfig;
  curve: THREE.CatmullRomCurve3 | null;
  totalLength: number;
  roadHalfWidth: number;
  obstacles: ObstacleSpec[];
  elapsedSeconds: number;
  countdownTimers: NodeJS.Timeout[];
  tickTimer: NodeJS.Timeout | null;
}

const clientsBySocket = new Map<WebSocket, ClientConnection>();
const socketsByPlayerId = new Map<string, WebSocket>();
const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sendToSocket(ws: WebSocket | undefined, msg: ServerToClientMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function sendToPlayer(playerId: string, msg: ServerToClientMessage): void {
  sendToSocket(socketsByPlayerId.get(playerId), msg);
}

function serializeRoom(room: ServerRoom): OnlineRoomState {
  const players: OnlineRoomPlayer[] = room.players.map((p) => ({
    id: p.id,
    slot: p.slot,
    name: p.profile.name,
    clubId: p.profile.clubId,
    customization: p.profile.customization,
    isHost: p.id === room.hostId,
    isReady: p.isReady,
    connected: p.connected,
  }));
  return {
    roomCode: room.roomCode,
    isPublic: room.isPublic,
    phase: room.phase,
    hostId: room.hostId,
    gameMode: room.gameMode,
    environmentId: room.environmentId,
    grade: room.grade,
    difficulty: room.difficulty,
    maxPlayers: MAX_ROOM_PLAYERS,
    countdownLights: room.countdownLights,
    countdownLabel: room.countdownLabel,
    players,
    winnerId: room.winnerId,
  };
}

function broadcastRoomState(room: ServerRoom): void {
  const serialized = serializeRoom(room);
  for (const p of room.players) {
    if (p.connected) {
      sendToPlayer(p.id, { type: 'room:state', room: serialized, selfId: p.id });
    }
  }
}

function listPublicRooms(): OnlinePublicRoomInfo[] {
  const out: OnlinePublicRoomInfo[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.phase !== 'waiting' || room.players.length >= MAX_ROOM_PLAYERS) {
      continue;
    }
    const host = room.players.find((p) => p.id === room.hostId) ?? room.players[0];
    out.push({
      roomCode: room.roomCode,
      hostName: host?.profile.name ?? 'Host',
      gameMode: room.gameMode,
      environmentId: room.environmentId,
      grade: room.grade,
      difficulty: room.difficulty,
      playerCount: room.players.length,
      maxPlayers: MAX_ROOM_PLAYERS,
      phase: room.phase,
    });
  }
  return out.slice(0, 20);
}

function broadcastLobbyRooms(): void {
  const publicRooms = listPublicRooms();
  const onlinePlayers = clientsBySocket.size;
  for (const client of clientsBySocket.values()) {
    if (!client.roomCode) {
      sendToSocket(client.ws, {
        type: 'lobby:rooms',
        publicRooms,
        onlinePlayers,
      });
    }
  }
}

function clearRoomTimers(room: ServerRoom): void {
  for (const t of room.countdownTimers) {
    clearTimeout(t);
  }
  room.countdownTimers = [];
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
}

function createRacerState(
  id: string,
  token: string,
  slot: number,
  profile: OnlinePlayerProfile,
  isHost: boolean,
  grade: ScienceGrade
): ServerRacerState {
  return {
    id,
    token,
    slot,
    profile,
    isHost,
    isReady: isHost,
    connected: true,
    disconnectDeadline: null,
    input: { accelerate: false, brake: false, jump: false, left: false, right: false },
    prevJumpInput: false,
    distanceMeters: 5.5,
    lateralOffset: 0,
    lateralVel: 0,
    speedMps: 0,
    prevSpeedMps: 0,
    verticalY: 0,
    verticalVel: 0,
    steerAngle: 0,
    leanAngle: 0,
    boostTimer: 0,
    penaltyTimer: 0,
    isDrafting: false,
    wobbleTimer: 0,
    crashFlickTimer: 0,
    crashCooldown: 0,
    jumpCooldown: 0,
    obstacleAlert: null,
    obstacleAlertTimer: 0,
    meteorPhase: 'none',
    meteorTimer: 0,
    meteorDuration: 3.6,
    meteorImpactDist: 0,
    meteorImpactLat: 0,
    meteorShockwaveTimer: 0,
    meteorFlingTimer: 0,
    meteorFlingBackSpeed: 0,
    obstaclesHit: 0,
    obstaclesCleared: 0,
    topSpeedKmh: 0,
    finished: false,
    finishTimeSeconds: null,
    hitObsIds: new Set<number>(),
    passedObsIds: new Set<number>(),
    correctAnswers: 0,
    incorrectAnswers: 0,
    totalBoosts: 0,
    questionCount: 0,
    nextQuizDelay: 4.5,
    activeQuiz: null,
    quizDeck: shuffleQuestions(getQuestionsForGrade(grade)),
    quizDeckIdx: 0,
  };
}

function reassignSlotsAndHost(room: ServerRoom): void {
  room.players.forEach((p, idx) => {
    p.slot = idx + 1;
  });
  if (!room.players.some((p) => p.id === room.hostId) && room.players.length > 0) {
    room.hostId = room.players[0].id;
    room.players[0].isHost = true;
    room.players[0].isReady = true;
  }
}

function resetRacersForStart(room: ServerRoom): void {
  const baseEnv = ENVIRONMENT_MAP[room.environmentId] ?? ENVIRONMENT_MAP.ocean;
  const effectiveEnv = getEffectiveEnvironment(baseEnv, room.gameMode);
  const { curve, totalLength, roadHalfWidth } = buildTrackCurveAndLength(effectiveEnv, room.gameMode);
  const obstacles = generateObstacleSpecs(effectiveEnv, room.gameMode, totalLength);

  room.effectiveEnv = effectiveEnv;
  room.curve = curve;
  room.totalLength = totalLength;
  room.roadHalfWidth = roadHalfWidth;
  room.obstacles = obstacles;
  room.elapsedSeconds = 0;
  room.winnerId = null;

  const isHighSpeed = room.gameMode !== 'cycling';
  const count = room.players.length;
  const diff = getDifficultyConfig(room.difficulty);

  room.players.forEach((p, idx) => {
    const laneSpacing = isHighSpeed ? 3.2 : 1.65;
    const centerOffset = (idx - (count - 1) / 2) * laneSpacing;
    p.distanceMeters = isHighSpeed ? 5.5 : 4.0;
    p.lateralOffset = centerOffset;
    p.lateralVel = 0;
    p.speedMps = 0;
    p.prevSpeedMps = 0;
    p.verticalY = 0;
    p.verticalVel = 0;
    p.steerAngle = 0;
    p.leanAngle = 0;
    p.boostTimer = 0;
    p.penaltyTimer = 0;
    p.isDrafting = false;
    p.wobbleTimer = 0;
    p.crashFlickTimer = 0;
    p.crashCooldown = 0;
    p.jumpCooldown = 0;
    p.prevJumpInput = false;
    p.obstacleAlert = null;
    p.obstacleAlertTimer = 0;
    p.meteorPhase = 'none';
    p.meteorTimer = 0;
    p.meteorDuration = 3.6;
    p.meteorImpactDist = 0;
    p.meteorImpactLat = 0;
    p.meteorShockwaveTimer = 0;
    p.meteorFlingTimer = 0;
    p.meteorFlingBackSpeed = 0;
    p.obstaclesHit = 0;
    p.obstaclesCleared = 0;
    p.topSpeedKmh = 0;
    p.finished = false;
    p.finishTimeSeconds = null;
    p.hitObsIds.clear();
    p.passedObsIds.clear();
    p.correctAnswers = 0;
    p.incorrectAnswers = 0;
    p.totalBoosts = 0;
    p.questionCount = 0;
    p.nextQuizDelay = diff.initialDelaySeconds + idx * 0.4;
    p.activeQuiz = null;
    p.quizDeck = shuffleQuestions(getQuestionsForGrade(room.grade));
    p.quizDeckIdx = 0;
    p.input = { accelerate: false, brake: false, jump: false, left: false, right: false };
  });
}

function drawNextServerQuestion(p: ServerRacerState, grade: ScienceGrade): ScienceQuestion {
  if (p.quizDeckIdx >= p.quizDeck.length) {
    p.quizDeck = shuffleQuestions(getQuestionsForGrade(grade));
    p.quizDeckIdx = 0;
  }
  const q = p.quizDeck[p.quizDeckIdx];
  p.quizDeckIdx += 1;
  return q;
}

function triggerServerMeteor(room: ServerRoom, p: ServerRacerState, duration = 3.6): void {
  const isSpeedboat = room.gameMode === 'speedboat';
  const isHighSpeed = room.gameMode !== 'cycling';
  p.meteorPhase = 'incoming';
  p.meteorDuration = duration;
  p.meteorTimer = duration;
  p.meteorImpactDist = Math.min(
    room.totalLength * 0.98,
    p.distanceMeters + Math.max(isHighSpeed ? 28 : 11, p.speedMps * duration * 0.72)
  );
  p.meteorImpactLat = THREE.MathUtils.clamp(
    p.lateralOffset,
    -room.roadHalfWidth * 0.68,
    room.roadHalfWidth * 0.68
  );
  p.obstacleAlert = isSpeedboat ? 'tsunami_incoming' : 'meteor_incoming';
  p.obstacleAlertTimer = 2.0;
}

function gradeServerQuizAnswer(
  room: ServerRoom,
  p: ServerRacerState,
  quizId: string,
  optionIndex: number
): void {
  const active = p.activeQuiz;
  if (!active || active.quizId !== quizId) return;

  const isSpeedboat = room.gameMode === 'speedboat';
  const isCorrect = optionIndex === active.question.correctIndex;
  const diff = getDifficultyConfig(room.difficulty);

  if (isCorrect) {
    p.correctAnswers += 1;
    p.totalBoosts += 1;
    if (active.isMeteorCancel) {
      p.meteorPhase = 'none';
      p.meteorTimer = 0;
      p.meteorFlingTimer = 0;
      p.boostTimer = Math.max(p.boostTimer, 2.2);
      p.obstacleAlert = isSpeedboat ? 'tsunami_canceled' : 'meteor_canceled';
      p.obstacleAlertTimer = 2.1;
    } else {
      p.penaltyTimer = 0;
      p.boostTimer = Math.max(p.boostTimer, 5.0);
    }
  } else {
    p.incorrectAnswers += 1;
    if (active.isMeteorCancel) {
      if (p.meteorPhase === 'incoming') {
        p.meteorTimer = Math.min(p.meteorTimer, 0.28);
      }
    } else {
      p.boostTimer = 0;
      p.penaltyTimer = 3.0;
      const maxPenalty =
        room.gameMode === 'speedboat' ? 38.0 : room.gameMode === 'f1' ? 36.0 : 8.5;
      p.speedMps = Math.min(p.speedMps, maxPenalty);
    }
  }

  p.activeQuiz = null;
  p.nextQuizDelay = diff.minGapSeconds + Math.random() * (diff.maxGapSeconds - diff.minGapSeconds);

  sendToPlayer(p.id, {
    type: 'race:quiz_result',
    result: {
      quizId,
      isCorrect,
      selectedOption: optionIndex,
      correctIndex: active.question.correctIndex,
      explanation: active.question.explanation,
      isMeteorCancel: active.isMeteorCancel,
    },
  });
}

function computeOnlineStandings(room: ServerRoom): RacerStanding[] {
  const finishDist = room.totalLength * 0.992;
  const raw = room.players.map((p) => {
    const club = CLUB_MAP.get(p.profile.clubId) ?? FOOTBALL_CLUBS[0];
    const clampedDist = Math.min(p.distanceMeters, finishDist);
    const shortCode =
      p.profile.name
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() || club.shortCode;
    return {
      id: p.id,
      name: p.profile.name,
      shortCode,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      isPlayer: true,
      playerSlot: p.slot <= 2 ? (p.slot as 1 | 2) : undefined,
      distanceMeters: clampedDist,
      progressRatio: THREE.MathUtils.clamp(clampedDist / finishDist, 0, 1),
      finished: p.finished,
      finishTimeSeconds: p.finishTimeSeconds,
      speedMps: p.speedMps,
    };
  });

  raw.sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTimeSeconds ?? 0) - (b.finishTimeSeconds ?? 0);
    }
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.distanceMeters - a.distanceMeters;
  });

  const leader = raw[0];
  return raw.map((r, idx) => {
    let gapSeconds = 0;
    if (idx > 0 && leader) {
      if (
        r.finished &&
        leader.finished &&
        r.finishTimeSeconds !== null &&
        leader.finishTimeSeconds !== null
      ) {
        gapSeconds = Math.max(0, r.finishTimeSeconds - leader.finishTimeSeconds);
      } else {
        const refSpeed = Math.max(r.speedMps, room.gameMode === 'cycling' ? 12 : 45);
        const distGap = Math.max(0, leader.distanceMeters - r.distanceMeters);
        gapSeconds = distGap / refSpeed;
      }
    }
    return {
      id: r.id,
      name: r.name,
      shortCode: r.shortCode,
      primaryColor: r.primaryColor,
      secondaryColor: r.secondaryColor,
      isPlayer: true,
      playerSlot: r.playerSlot,
      position: idx + 1,
      progressRatio: r.progressRatio,
      distanceMeters: Math.round(r.distanceMeters),
      finished: r.finished,
      finishTimeSeconds: r.finishTimeSeconds,
      gapSeconds,
    };
  });
}

function finishRoom(room: ServerRoom, completed: boolean): void {
  clearRoomTimers(room);
  room.phase = 'finished';

  const standings = computeOnlineStandings(room);
  room.winnerId = standings[0]?.id ?? null;

  const playerStats: OnlinePlayerFinishStat[] = room.players.map((p) => {
    const st = standings.find((s) => s.id === p.id);
    return {
      id: p.id,
      name: p.profile.name,
      clubId: p.profile.clubId,
      correctAnswers: p.correctAnswers,
      incorrectAnswers: p.incorrectAnswers,
      totalBoosts: p.totalBoosts,
      topSpeedKmh: p.topSpeedKmh,
      obstaclesHit: p.obstaclesHit,
      obstaclesCleared: p.obstaclesCleared,
      position: st?.position ?? 1,
      distanceMeters: Math.round(p.distanceMeters),
      finishTimeSeconds: p.finishTimeSeconds,
    };
  });

  const payload: OnlineFinishPayload = {
    completed,
    elapsedSeconds: room.elapsedSeconds,
    standings,
    playerStats,
  };

  const serializedRoom = serializeRoom(room);
  for (const p of room.players) {
    if (p.connected) {
      sendToPlayer(p.id, { type: 'room:state', room: serializedRoom, selfId: p.id });
      sendToPlayer(p.id, { type: 'race:finish', payload });
    }
  }
}

const _srvPos = new THREE.Vector3();
const _srvTan = new THREE.Vector3();

function stepServerRoom(room: ServerRoom, dt: number): void {
  if (room.phase !== 'racing' || !room.curve) return;

  const now = Date.now();
  // Remove players who timed out on reconnect mid-race
  const beforeLen = room.players.length;
  room.players = room.players.filter(
    (p) => p.connected || p.disconnectDeadline === null || now < p.disconnectDeadline
  );
  if (room.players.length === 0) {
    clearRoomTimers(room);
    rooms.delete(room.roomCode);
    broadcastLobbyRooms();
    return;
  }
  if (room.players.length !== beforeLen) {
    reassignSlotsAndHost(room);
    broadcastRoomState(room);
  }

  room.elapsedSeconds += dt;
  const finishDist = room.totalLength * 0.992;
  if (room.elapsedSeconds >= room.effectiveEnv.timeLimitSeconds) {
    finishRoom(room, false);
    return;
  }

  const isF1 = room.gameMode === 'f1';
  const isSpeedboat = room.gameMode === 'speedboat';
  const isHighSpeed = isF1 || isSpeedboat;
  const maxLat = room.roadHalfWidth - (isHighSpeed ? 0.96 : 0.35);
  const diff = getDifficultyConfig(room.difficulty);

  // Step physics for each player in room
  for (const p of room.players) {
    if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
    if (p.penaltyTimer > 0) p.penaltyTimer = Math.max(0, p.penaltyTimer - dt);
    if (p.obstacleAlertTimer > 0) {
      p.obstacleAlertTimer = Math.max(0, p.obstacleAlertTimer - dt);
      if (p.obstacleAlertTimer === 0) p.obstacleAlert = null;
    }
    if (p.wobbleTimer > 0) p.wobbleTimer = Math.max(0, p.wobbleTimer - dt);
    if (p.crashFlickTimer > 0) p.crashFlickTimer = Math.max(0, p.crashFlickTimer - dt);
    if (p.crashCooldown > 0) p.crashCooldown = Math.max(0, p.crashCooldown - dt);
    if (p.jumpCooldown > 0) p.jumpCooldown = Math.max(0, p.jumpCooldown - dt);

    // Server quiz tick & spawn
    if (p.activeQuiz) {
      p.activeQuiz.timeRemaining = Math.max(0, p.activeQuiz.timeRemaining - dt);
      if (p.activeQuiz.timeRemaining <= 0) {
        gradeServerQuizAnswer(room, p, p.activeQuiz.quizId, -1);
      }
    } else {
      p.nextQuizDelay -= dt;
      if (p.nextQuizDelay <= 0) {
        p.questionCount += 1;
        const progressRatio = THREE.MathUtils.clamp(p.distanceMeters / finishDist, 0, 1);
        const isMeteorChallenge =
          progressRatio < 0.88 && (p.questionCount === 2 || (p.questionCount > 2 && p.questionCount % 3 === 0));
        const nextQ = drawNextServerQuestion(p, room.grade);
        const maxTime = isMeteorChallenge ? diff.meteorTimeSeconds : diff.questionTimeSeconds;
        const quizId = crypto.randomUUID();
        p.activeQuiz = {
          quizId,
          question: nextQ,
          timeRemaining: maxTime,
          maxTime,
          isMeteorCancel: isMeteorChallenge,
        };
        if (isMeteorChallenge) {
          triggerServerMeteor(room, p, 3.6);
        }
        sendToPlayer(p.id, {
          type: 'race:quiz',
          quiz: {
            quizId,
            grade: nextQ.grade,
            category: nextQ.category,
            question: nextQ.question,
            options: nextQ.options,
            maxTime,
            isMeteorCancel: isMeteorChallenge,
          },
        });
      }
    }

    // Meteor / Tsunami progression
    if (p.meteorPhase === 'incoming') {
      p.meteorTimer = Math.max(0, p.meteorTimer - dt);
      if (p.meteorTimer <= 0) {
        p.meteorPhase = 'shockwave';
        p.meteorShockwaveTimer = 1.25;
        p.meteorFlingTimer = 1.5;
        p.meteorFlingBackSpeed = isHighSpeed ? 32.0 : 12.0;
        p.boostTimer = 0;
        p.penaltyTimer = 0;
        p.speedMps = 0;
        p.verticalVel = 7.4;
        p.verticalY = Math.max(p.verticalY, 0.14);
        p.obstacleAlert = isSpeedboat ? 'tsunami_fling' : 'meteor_fling';
        p.obstacleAlertTimer = 2.0;
      }
    } else if (p.meteorPhase === 'shockwave') {
      p.meteorShockwaveTimer = Math.max(0, p.meteorShockwaveTimer - dt);
      if (p.meteorShockwaveTimer <= 0) {
        p.meteorPhase = 'none';
      }
    }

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
      const tNow = THREE.MathUtils.clamp(p.distanceMeters / room.totalLength, 0, 1);
      room.curve.getPointAt(tNow, _srvPos);
      room.curve.getTangentAt(tNow, _srvTan).normalize();
      const slopeSin = _srvTan.y;

      // Drafting behind other real players in the room
      let isDrafting = false;
      const draftMin = isHighSpeed ? 2.4 : 1.5;
      const draftMax = isHighSpeed ? 16.5 : 8.0;
      const draftLat = isHighSpeed ? 1.2 : 0.85;
      for (const other of room.players) {
        if (other.id === p.id) continue;
        const ahead = other.distanceMeters - p.distanceMeters;
        if (
          ahead > draftMin &&
          ahead < draftMax &&
          Math.abs(other.lateralOffset - p.lateralOffset) < draftLat
        ) {
          isDrafting = true;
          break;
        }
      }
      p.isDrafting = isDrafting;

      const isBoosted = p.boostTimer > 0;
      const isPenalized = p.penaltyTimer > 0;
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
      p.prevSpeedMps = p.speedMps;

      // Jump / Wave Hop
      const jumpJustPressed = p.input.jump && !p.prevJumpInput;
      if (jumpJustPressed && p.verticalY <= 0.05 && p.jumpCooldown <= 0) {
        p.verticalVel = isHighSpeed ? 7.6 : 6.9;
        p.verticalY = Math.max(p.verticalY, 0.06);
        p.jumpCooldown = 0.22;
      }
      p.prevJumpInput = p.input.jump;

      const airControl = p.verticalY > 0.05 ? 0.35 : 1.0;
      const steerInput = (p.input.left ? 1 : 0) - (p.input.right ? 1 : 0);
      const targetSteer = steerInput * (isHighSpeed ? 0.56 : 0.65) * airControl;
      p.steerAngle = THREE.MathUtils.damp(p.steerAngle, targetSteer, isHighSpeed ? 11 : 9, dt);

      const speedFactor = THREE.MathUtils.clamp(p.speedMps / (isHighSpeed ? 52 : 10), 0.15, 1.15);
      p.leanAngle = THREE.MathUtils.damp(p.leanAngle, -p.steerAngle * 0.55 * speedFactor, 9, dt);

      p.distanceMeters += p.speedMps * dt;
      const latFactor = isHighSpeed ? 0.19 : 0.42;
      const targetLatVel = p.steerAngle * Math.max(p.speedMps, isHighSpeed ? 7.0 : 2.5) * latFactor;
      p.lateralVel = THREE.MathUtils.damp(p.lateralVel, targetLatVel, isHighSpeed ? 9 : 11, dt);
      p.lateralOffset += p.lateralVel * dt;
    }

    // Gravity
    if (p.verticalY > 0 || p.verticalVel > 0) {
      p.verticalY += p.verticalVel * dt;
      p.verticalVel -= 19.5 * dt;
      if (p.verticalY <= 0) {
        p.verticalY = 0;
        p.verticalVel = 0;
        p.crashFlickTimer = 0;
      }
    }

    // Boundary clamp
    if (Math.abs(p.lateralOffset) > maxLat) {
      p.lateralOffset = THREE.MathUtils.clamp(p.lateralOffset, -maxLat, maxLat);
      p.speedMps *= 0.96;
      p.steerAngle *= 0.5;
    }

    // Obstacles & Ramps
    const vehicleHalfW = isHighSpeed ? 0.82 : 0.28;
    const vehicleHalfL = isHighSpeed ? 1.8 : 0.72;
    for (const obs of room.obstacles) {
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
          }
        } else if (!alreadyHit && p.verticalY < obs.clearanceHeight) {
          p.hitObsIds.add(obs.id);
          p.passedObsIds.add(obs.id);
          p.obstaclesHit += 1;
          p.speedMps = Math.max(
            p.speedMps * (isHighSpeed ? 0.56 : 0.52),
            isHighSpeed ? 18.0 : 4.2
          );
          if (p.crashCooldown <= 0) {
            p.crashCooldown = 0.72;
            p.crashFlickTimer = 0.75;
            p.wobbleTimer = Math.max(p.wobbleTimer, 0.55);
            p.verticalVel = Math.max(p.verticalVel, isHighSpeed ? 6.4 : 5.2);
            p.verticalY = Math.max(p.verticalY, 0.1);
            p.obstacleAlert = 'hit';
            p.obstacleAlertTimer = 1.1;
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
    if (speedKmh > p.topSpeedKmh) p.topSpeedKmh = speedKmh;
  }

  // Pairwise hull/car/bike collision separation between online racers
  const sepDist = isHighSpeed ? 3.9 : 1.35;
  const sepLat = isHighSpeed ? 1.7 : 0.72;
  for (let i = 0; i < room.players.length; i++) {
    for (let j = i + 1; j < room.players.length; j++) {
      const a = room.players[i];
      const b = room.players[j];
      const dDist = a.distanceMeters - b.distanceMeters;
      const dLat = a.lateralOffset - b.lateralOffset;
      if (
        Math.abs(dDist) < sepDist &&
        Math.abs(dLat) < sepLat &&
        Math.abs(a.verticalY - b.verticalY) < 0.65
      ) {
        const pushSign = dLat >= 0 ? 1 : -1;
        const overlap = sepLat - Math.abs(dLat);
        a.lateralOffset += pushSign * overlap * 0.5;
        b.lateralOffset -= pushSign * overlap * 0.5;
        a.wobbleTimer = Math.max(a.wobbleTimer, 0.22);
        b.wobbleTimer = Math.max(b.wobbleTimer, 0.22);
        a.speedMps *= 0.988;
        b.speedMps *= 0.988;
      }
    }
  }

  // Finish line check
  let anyFinished = false;
  for (const p of room.players) {
    if (!p.finished && p.distanceMeters >= finishDist) {
      p.finished = true;
      p.finishTimeSeconds = room.elapsedSeconds;
      anyFinished = true;
    }
  }

  // Broadcast 20 Hz race snapshot
  const snapshots: OnlineRacerSnapshot[] = room.players.map((p) => ({
    id: p.id,
    slot: p.slot,
    distanceMeters: p.distanceMeters,
    lateralOffset: p.lateralOffset,
    speedMps: p.speedMps,
    verticalY: p.verticalY,
    verticalVel: p.verticalVel,
    steerAngle: p.steerAngle,
    leanAngle: p.leanAngle,
    boostTimer: p.boostTimer,
    penaltyTimer: p.penaltyTimer,
    isDrafting: p.isDrafting,
    meteorPhase: p.meteorPhase,
    meteorTimer: p.meteorTimer,
    meteorDuration: p.meteorDuration,
    meteorImpactDist: p.meteorImpactDist,
    meteorImpactLat: p.meteorImpactLat,
    meteorShockwaveTimer: p.meteorShockwaveTimer,
    meteorFlingTimer: p.meteorFlingTimer,
    crashFlickTimer: p.crashFlickTimer,
    obstacleAlert: p.obstacleAlert,
    obstacleAlertTimer: p.obstacleAlertTimer,
    obstaclesHit: p.obstaclesHit,
    obstaclesCleared: p.obstaclesCleared,
    topSpeedKmh: p.topSpeedKmh,
    finished: p.finished,
    finishTimeSeconds: p.finishTimeSeconds,
  }));

  const remainingSeconds = Math.max(0, room.effectiveEnv.timeLimitSeconds - room.elapsedSeconds);
  for (const p of room.players) {
    if (p.connected) {
      sendToPlayer(p.id, {
        type: 'race:state',
        payload: {
          elapsedSeconds: room.elapsedSeconds,
          remainingSeconds,
          totalDistanceMeters: room.effectiveEnv.trackLengthMeters,
          racers: snapshots,
        },
      });
    }
  }

  if (anyFinished) {
    finishRoom(room, true);
  }
}

function startRoomCountdown(room: ServerRoom): void {
  if (room.phase !== 'waiting' && room.phase !== 'finished') return;
  if (room.players.length < 2) {
    sendToPlayer(room.hostId, {
      type: 'room:error',
      message: 'Need at least 2 players in the room to start an online match.',
    });
    return;
  }

  clearRoomTimers(room);
  resetRacersForStart(room);
  room.phase = 'countdown';
  room.countdownLights = 0;
  room.countdownLabel =
    room.gameMode === 'f1'
      ? 'FORMATION SET'
      : room.gameMode === 'speedboat'
        ? 'ENGINES IDLE'
        : 'ON YOUR MARKS';
  broadcastRoomState(room);
  broadcastLobbyRooms();

  const beginLiveRace = () => {
    if (room.phase !== 'countdown') return;
    room.phase = 'racing';
    room.countdownLights = 0;
    room.countdownLabel = 'GO!';
    const serialized = serializeRoom(room);
    for (const p of room.players) {
      if (p.connected) {
        sendToPlayer(p.id, {
          type: 'race:start',
          room: serialized,
          totalDistanceMeters: room.effectiveEnv.trackLengthMeters,
          timeLimitSeconds: room.effectiveEnv.timeLimitSeconds,
        });
      }
    }
    room.tickTimer = setInterval(() => stepServerRoom(room, TICK_DT), TICK_MS);
  };

  if (room.gameMode === 'f1') {
    for (let light = 1; light <= 5; light++) {
      const t = setTimeout(() => {
        if (room.phase !== 'countdown') return;
        room.countdownLights = light;
        room.countdownLabel = light < 5 ? `GRID LIGHTS ${light}/5` : 'HOLD FOR LIGHTS OUT';
        broadcastRoomState(room);
      }, 320 + (light - 1) * 580);
      room.countdownTimers.push(t);
    }
    const goTimer = setTimeout(beginLiveRace, 320 + 4 * 580 + 650);
    room.countdownTimers.push(goTimer);
  } else {
    const steps = [
      { delay: 220, label: '3', lights: 1 },
      { delay: 970, label: '2', lights: 3 },
      { delay: 1720, label: '1', lights: 5 },
    ];
    for (const s of steps) {
      const t = setTimeout(() => {
        if (room.phase !== 'countdown') return;
        room.countdownLights = s.lights;
        room.countdownLabel = s.label;
        broadcastRoomState(room);
      }, s.delay);
      room.countdownTimers.push(t);
    }
    const goTimer = setTimeout(beginLiveRace, 2470);
    room.countdownTimers.push(goTimer);
  }
}

function removePlayerFromRoom(client: ClientConnection, immediate: boolean): void {
  const code = client.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  client.roomCode = null;
  if (!room) return;

  const idx = room.players.findIndex((p) => p.id === client.playerId);
  if (idx === -1) return;

  if (immediate || room.phase === 'waiting' || room.phase === 'finished') {
    room.players.splice(idx, 1);
    if (room.players.length === 0) {
      clearRoomTimers(room);
      rooms.delete(code);
    } else {
      reassignSlotsAndHost(room);
      broadcastRoomState(room);
    }
  } else {
    const racer = room.players[idx];
    racer.connected = false;
    racer.disconnectDeadline = Date.now() + 20_000;
    if (room.players.every((p) => !p.connected)) {
      clearRoomTimers(room);
      rooms.delete(code);
    } else {
      broadcastRoomState(room);
    }
  }
  broadcastLobbyRooms();
}

function createRoomWithHost(
  client: ClientConnection,
  profile: OnlinePlayerProfile,
  opts: {
    isPublic: boolean;
    gameMode: GameMode;
    environmentId: EnvironmentId;
    grade: ScienceGrade;
    difficulty: QuizDifficulty;
  }
): ServerRoom {
  const code = generateRoomCode();
  const hostRacer = createRacerState(
    client.playerId,
    client.token,
    1,
    profile,
    true,
    opts.grade
  );
  const baseEnv = ENVIRONMENT_MAP[opts.environmentId] ?? ENVIRONMENT_MAP.ocean;
  const effectiveEnv = getEffectiveEnvironment(baseEnv, opts.gameMode);

  const room: ServerRoom = {
    roomCode: code,
    isPublic: opts.isPublic,
    phase: 'waiting',
    hostId: client.playerId,
    gameMode: opts.gameMode,
    environmentId: opts.environmentId,
    grade: opts.grade,
    difficulty: opts.difficulty,
    countdownLights: 0,
    countdownLabel: '',
    winnerId: null,
    players: [hostRacer],
    effectiveEnv,
    curve: null,
    totalLength: effectiveEnv.trackLengthMeters,
    roadHalfWidth: opts.gameMode === 'cycling' ? 5.4 : 10.5,
    obstacles: [],
    elapsedSeconds: 0,
    countdownTimers: [],
    tickTimer: null,
  };
  rooms.set(code, room);
  client.roomCode = code;
  return room;
}

function handleClientMessage(client: ClientConnection, msg: ClientToServerMessage): void {
  if (msg.type === 'lobby:list') {
    sendToSocket(client.ws, {
      type: 'lobby:rooms',
      publicRooms: listPublicRooms(),
      onlinePlayers: clientsBySocket.size,
    });
    return;
  }

  if (msg.type === 'room:quickmatch') {
    removePlayerFromRoom(client, true);
    const profile = sanitizeProfile(msg.profile);
    const preferredMode =
      msg.preferredMode && VALID_GAME_MODES.has(msg.preferredMode)
        ? msg.preferredMode
        : 'speedboat';

    let target: ServerRoom | undefined;
    for (const room of rooms.values()) {
      if (
        room.isPublic &&
        room.phase === 'waiting' &&
        room.players.length < MAX_ROOM_PLAYERS &&
        room.gameMode === preferredMode
      ) {
        target = room;
        break;
      }
    }
    if (!target) {
      for (const room of rooms.values()) {
        if (room.isPublic && room.phase === 'waiting' && room.players.length < MAX_ROOM_PLAYERS) {
          target = room;
          break;
        }
      }
    }

    if (target) {
      const slot = target.players.length + 1;
      const racer = createRacerState(
        client.playerId,
        client.token,
        slot,
        profile,
        false,
        target.grade
      );
      target.players.push(racer);
      client.roomCode = target.roomCode;
      broadcastRoomState(target);
      broadcastLobbyRooms();
    } else {
      const created = createRoomWithHost(client, profile, {
        isPublic: true,
        gameMode: preferredMode,
        environmentId: preferredMode === 'speedboat' ? 'ocean' : 'city',
        grade: 4,
        difficulty: 'normal',
      });
      broadcastRoomState(created);
      broadcastLobbyRooms();
    }
    return;
  }

  if (msg.type === 'room:create') {
    removePlayerFromRoom(client, true);
    const profile = sanitizeProfile(msg.profile);
    const gameMode: GameMode = VALID_GAME_MODES.has(msg.gameMode) ? msg.gameMode : 'speedboat';
    const environmentId: EnvironmentId = VALID_ENV_IDS.has(msg.environmentId)
      ? msg.environmentId
      : gameMode === 'speedboat'
        ? 'ocean'
        : 'city';
    const grade: ScienceGrade = VALID_GRADES.has(msg.grade) ? msg.grade : 4;
    const difficulty: QuizDifficulty = VALID_DIFFICULTIES.has(msg.difficulty)
      ? msg.difficulty
      : 'normal';

    const created = createRoomWithHost(client, profile, {
      isPublic: Boolean(msg.isPublic),
      gameMode,
      environmentId,
      grade,
      difficulty,
    });
    broadcastRoomState(created);
    broadcastLobbyRooms();
    return;
  }

  if (msg.type === 'room:join') {
    const code = sanitizeRoomCode(msg.roomCode);
    const room = rooms.get(code);
    if (!room) {
      sendToSocket(client.ws, {
        type: 'room:error',
        message: `Room "${code || '???'}" not found.`,
      });
      return;
    }
    if (room.phase !== 'waiting') {
      sendToSocket(client.ws, {
        type: 'room:error',
        message: 'That race is already underway. Try another room or Quick Match.',
      });
      return;
    }
    if (room.players.length >= MAX_ROOM_PLAYERS) {
      sendToSocket(client.ws, {
        type: 'room:error',
        message: `Room ${code} is full (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS}).`,
      });
      return;
    }

    removePlayerFromRoom(client, true);
    const profile = sanitizeProfile(msg.profile);
    const racer = createRacerState(
      client.playerId,
      client.token,
      room.players.length + 1,
      profile,
      false,
      room.grade
    );
    room.players.push(racer);
    client.roomCode = room.roomCode;
    broadcastRoomState(room);
    broadcastLobbyRooms();
    return;
  }

  if (msg.type === 'room:reconnect') {
    const code = sanitizeRoomCode(msg.roomCode);
    const room = rooms.get(code);
    if (!room) return;
    const existing = room.players.find(
      (p) => p.id === msg.playerId && p.token === msg.token
    );
    if (!existing) return;

    socketsByPlayerId.delete(client.playerId);
    client.playerId = existing.id;
    client.token = existing.token;
    client.roomCode = code;
    socketsByPlayerId.set(existing.id, client.ws);
    existing.connected = true;
    existing.disconnectDeadline = null;
    broadcastRoomState(room);
    return;
  }

  if (msg.type === 'room:leave') {
    removePlayerFromRoom(client, true);
    sendToSocket(client.ws, { type: 'room:left' });
    return;
  }

  const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
  if (!room) return;
  const self = room.players.find((p) => p.id === client.playerId);
  if (!self) return;

  if (msg.type === 'room:update_profile') {
    if (room.phase !== 'waiting') return;
    self.profile = sanitizeProfile(msg.profile, self.profile.clubId);
    broadcastRoomState(room);
    return;
  }

  if (msg.type === 'room:update_settings') {
    if (room.phase !== 'waiting' || room.hostId !== self.id) return;
    if (msg.gameMode && VALID_GAME_MODES.has(msg.gameMode)) {
      room.gameMode = msg.gameMode;
      if (msg.gameMode === 'speedboat' && !msg.environmentId) {
        room.environmentId = 'ocean';
      } else if (msg.gameMode !== 'speedboat' && room.environmentId === 'ocean' && !msg.environmentId) {
        room.environmentId = 'city';
      }
    }
    if (msg.environmentId && VALID_ENV_IDS.has(msg.environmentId)) {
      room.environmentId = msg.environmentId;
    }
    if (msg.grade && VALID_GRADES.has(msg.grade)) {
      room.grade = msg.grade;
    }
    if (msg.difficulty && VALID_DIFFICULTIES.has(msg.difficulty)) {
      room.difficulty = msg.difficulty;
    }
    if (typeof msg.isPublic === 'boolean') {
      room.isPublic = msg.isPublic;
    }
    broadcastRoomState(room);
    broadcastLobbyRooms();
    return;
  }

  if (msg.type === 'room:set_ready') {
    if (room.phase !== 'waiting') return;
    self.isReady = Boolean(msg.ready);
    broadcastRoomState(room);
    return;
  }

  if (msg.type === 'room:start') {
    if (room.phase !== 'waiting' || room.hostId !== self.id) return;
    startRoomCountdown(room);
    return;
  }

  if (msg.type === 'room:rematch') {
    if (room.phase !== 'finished') return;
    clearRoomTimers(room);
    room.phase = 'waiting';
    room.winnerId = null;
    for (const p of room.players) {
      p.isReady = p.id === room.hostId;
    }
    broadcastRoomState(room);
    broadcastLobbyRooms();
    return;
  }

  if (msg.type === 'race:input') {
    if (room.phase !== 'racing' && room.phase !== 'countdown') return;
    self.input = sanitizeInput(msg.input);
    return;
  }

  if (msg.type === 'quiz:answer') {
    if (room.phase !== 'racing') return;
    if (typeof msg.quizId !== 'string' || typeof msg.optionIndex !== 'number') return;
    gradeServerQuizAnswer(room, self, msg.quizId, msg.optionIndex);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      onlinePlayers: clientsBySocket.size,
      publicRooms: listPublicRooms().length,
    });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 16 * 1024,
  });

  wss.on('connection', (ws: WebSocket) => {
    const playerId = crypto.randomUUID();
    const token = crypto.randomBytes(16).toString('hex');
    const client: ClientConnection = {
      ws,
      playerId,
      token,
      roomCode: null,
      msgWindowStart: Date.now(),
      msgCount: 0,
      isAlive: true,
    };
    clientsBySocket.set(ws, client);
    socketsByPlayerId.set(playerId, ws);

    sendToSocket(ws, {
      type: 'connected',
      playerId,
      token,
      publicRooms: listPublicRooms(),
      onlinePlayers: clientsBySocket.size,
    });
    broadcastLobbyRooms();

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - client.msgWindowStart > 1000) {
        client.msgWindowStart = now;
        client.msgCount = 0;
      }
      client.msgCount += 1;
      if (client.msgCount > 90) {
        return;
      }

      try {
        const parsed = JSON.parse(String(data)) as ClientToServerMessage;
        if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') return;
        handleClientMessage(client, parsed);
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      clientsBySocket.delete(ws);
      if (socketsByPlayerId.get(client.playerId) === ws) {
        socketsByPlayerId.delete(client.playerId);
      }
      removePlayerFromRoom(client, false);
      broadcastLobbyRooms();
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const [ws, client] of clientsBySocket.entries()) {
      if (!client.isAlive) {
        ws.terminate();
        continue;
      }
      client.isAlive = false;
      ws.ping();
    }
  }, 25_000);

  wss.on('close', () => clearInterval(heartbeatInterval));

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const isDev =
    process.env.npm_lifecycle_event === 'dev' ||
    (process.env.NODE_ENV !== 'production' && !fs.existsSync(distIndexPath));

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Y4 Shinano server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
