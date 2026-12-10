import type {
  CyclistCustomization,
  EnvironmentId,
  GameMode,
  ObstacleAlertType,
  QuizDifficulty,
  RacerStanding,
  ScienceCategory,
  ScienceGrade,
} from './game.ts';

export type OnlineRoomPhase = 'waiting' | 'countdown' | 'racing' | 'finished';

export interface OnlinePlayerProfile {
  name: string;
  clubId: string;
  customization: CyclistCustomization;
}

export interface OnlineRoomPlayer {
  id: string;
  slot: number; // 1..4
  name: string;
  clubId: string;
  customization: CyclistCustomization;
  isHost: boolean;
  isReady: boolean;
  connected: boolean;
}

export interface OnlinePublicRoomInfo {
  roomCode: string;
  hostName: string;
  gameMode: GameMode;
  environmentId: EnvironmentId;
  grade: ScienceGrade;
  difficulty: QuizDifficulty;
  playerCount: number;
  maxPlayers: number;
  phase: OnlineRoomPhase;
}

export interface OnlineRoomState {
  roomCode: string;
  isPublic: boolean;
  phase: OnlineRoomPhase;
  hostId: string;
  gameMode: GameMode;
  environmentId: EnvironmentId;
  grade: ScienceGrade;
  difficulty: QuizDifficulty;
  maxPlayers: number;
  countdownLights: number;
  countdownLabel: string;
  players: OnlineRoomPlayer[];
  winnerId: string | null;
}

export interface OnlineRacerSnapshot {
  id: string;
  slot: number;
  distanceMeters: number;
  lateralOffset: number;
  speedMps: number;
  verticalY: number;
  verticalVel: number;
  steerAngle: number;
  leanAngle: number;
  boostTimer: number;
  penaltyTimer: number;
  isDrafting: boolean;
  meteorPhase: 'none' | 'incoming' | 'shockwave';
  meteorTimer: number;
  meteorDuration: number;
  meteorImpactDist: number;
  meteorImpactLat: number;
  meteorShockwaveTimer: number;
  meteorFlingTimer: number;
  crashFlickTimer: number;
  obstacleAlert: ObstacleAlertType;
  obstacleAlertTimer: number;
  obstaclesHit: number;
  obstaclesCleared: number;
  topSpeedKmh: number;
  finished: boolean;
  finishTimeSeconds: number | null;
}

export interface OnlineRaceStatePayload {
  elapsedSeconds: number;
  remainingSeconds: number;
  totalDistanceMeters: number;
  racers: OnlineRacerSnapshot[];
}

export interface OnlinePublicQuestion {
  quizId: string;
  grade: ScienceGrade;
  category: ScienceCategory;
  question: string;
  options: [string, string, string, string];
  maxTime: number;
  isMeteorCancel: boolean;
}

export interface OnlineQuizResultPayload {
  quizId: string;
  isCorrect: boolean;
  selectedOption: number;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  isMeteorCancel: boolean;
}

export interface OnlinePlayerFinishStat {
  id: string;
  name: string;
  clubId: string;
  correctAnswers: number;
  incorrectAnswers: number;
  totalBoosts: number;
  topSpeedKmh: number;
  obstaclesHit: number;
  obstaclesCleared: number;
  position: number;
  distanceMeters: number;
  finishTimeSeconds: number | null;
}

export interface OnlineFinishPayload {
  completed: boolean;
  elapsedSeconds: number;
  standings: RacerStanding[];
  playerStats: OnlinePlayerFinishStat[];
}

export interface OnlineInputPayload {
  accelerate: boolean;
  brake: boolean;
  jump: boolean;
  left: boolean;
  right: boolean;
}

export type ClientToServerMessage =
  | { type: 'lobby:list' }
  | { type: 'room:quickmatch'; profile: OnlinePlayerProfile; preferredMode?: GameMode }
  | {
      type: 'room:create';
      profile: OnlinePlayerProfile;
      isPublic: boolean;
      gameMode: GameMode;
      environmentId: EnvironmentId;
      grade: ScienceGrade;
      difficulty: QuizDifficulty;
    }
  | { type: 'room:join'; roomCode: string; profile: OnlinePlayerProfile }
  | { type: 'room:reconnect'; roomCode: string; playerId: string; token: string }
  | { type: 'room:leave' }
  | { type: 'room:update_profile'; profile: OnlinePlayerProfile }
  | {
      type: 'room:update_settings';
      gameMode?: GameMode;
      environmentId?: EnvironmentId;
      grade?: ScienceGrade;
      difficulty?: QuizDifficulty;
      isPublic?: boolean;
    }
  | { type: 'room:set_ready'; ready: boolean }
  | { type: 'room:start' }
  | { type: 'room:rematch' }
  | { type: 'race:input'; input: OnlineInputPayload }
  | { type: 'quiz:answer'; quizId: string; optionIndex: number };

export type ServerToClientMessage =
  | { type: 'connected'; playerId: string; token: string; publicRooms: OnlinePublicRoomInfo[]; onlinePlayers: number }
  | { type: 'lobby:rooms'; publicRooms: OnlinePublicRoomInfo[]; onlinePlayers: number }
  | { type: 'room:state'; room: OnlineRoomState; selfId: string }
  | { type: 'room:left' }
  | { type: 'room:error'; message: string }
  | { type: 'race:start'; room: OnlineRoomState; totalDistanceMeters: number; timeLimitSeconds: number }
  | { type: 'race:state'; payload: OnlineRaceStatePayload }
  | { type: 'race:quiz'; quiz: OnlinePublicQuestion }
  | { type: 'race:quiz_result'; result: OnlineQuizResultPayload }
  | { type: 'race:finish'; payload: OnlineFinishPayload };
