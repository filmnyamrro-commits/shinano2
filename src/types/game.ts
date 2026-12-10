export type GameMode = 'cycling' | 'f1' | 'speedboat';
export type PlayerMode = '1p' | '2p' | 'online';
export type GraphicsQuality = 'high' | 'standard';

export type ScreenState =
  | 'menu'
  | 'online'
  | 'clubs'
  | 'customize'
  | 'environment'
  | 'howto'
  | 'settings'
  | 'prerace'
  | 'countdown'
  | 'racing'
  | 'paused'
  | 'finished';

export type FrameStyle = 'aero-road' | 'mountain-trail' | 'classic-track' | 'time-trial';

export type JerseyPattern = 'stripes' | 'hoops' | 'sash' | 'halves' | 'solid' | 'chevron';

export type VisorStyle = 'obsidian' | 'gold' | 'cyan' | 'emerald' | 'ruby' | 'clear';

export type TireCompound = 'soft' | 'medium' | 'hard' | 'inter' | 'wet' | 'slick';

export type EnvironmentId =
  | 'city'
  | 'mountain'
  | 'forest'
  | 'countryside'
  | 'stadium'
  | 'desert'
  | 'coastal'
  | 'ocean'
  | 'snow'
  | 'night'
  | 'storm';

export type LeagueId =
  | 'all'
  | 'f1'
  | 'epl'
  | 'laliga'
  | 'seriea'
  | 'ligue1'
  | 'bundesliga'
  | 'international'
  | 'nations';

export type ScienceGrade = 1 | 2 | 3 | 4 | 5 | 6;

export type QuizDifficulty = 'easy' | 'normal' | 'hard';

export type ScienceCategory =
  | 'Physics'
  | 'Biology'
  | 'Chemistry'
  | 'Astronomy'
  | 'General Science';

export interface FootballClub {
  id: string;
  name: string;
  shortCode: string;
  league: Exclude<LeagueId, 'all'>;
  leagueLabel: string;
  country: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern: JerseyPattern;
  crestStyle: 'shield' | 'circle' | 'diamond' | 'banner';
  lockedUntilWin?: boolean;
}

export interface CyclistCustomization {
  playerName: string;
  raceNumber: string;
  skinTone: string;
  riderScale: number;
  bikeColor: string;
  frameStyle: FrameStyle;
  helmetColor: string;
  visorStyle: VisorStyle;
  rimColor: string;
  tireCompound: TireCompound;
  jerseyPrimary: string;
  jerseySecondary: string;
  jerseyAccent: string;
  jerseyPattern: JerseyPattern;
  useClubColors: boolean;
  shortsColor: string;
  shoesColor: string;
  glovesColor: string;
  socksColor: string;
}

export interface ScienceQuestion {
  id: string;
  grade: ScienceGrade;
  category: ScienceCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface AudioSettings {
  musicVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  muted: boolean;
  customWrongAudioDataUrl?: string | null;
  customWrongAudioLabel?: string | null;
}

export interface EnvironmentConfig {
  id: EnvironmentId;
  name: string;
  subtitle: string;
  description: string;
  trackLengthMeters: number;
  timeLimitSeconds: number;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  elevationGain: string;
  roadDifficulty: 'Smooth' | 'Technical' | 'Climbing' | 'Choppy';
  accentHex: string;
}

export type ObstacleAlertType =
  | 'hit'
  | 'puddle'
  | 'ramp'
  | 'meteor_incoming'
  | 'meteor_fling'
  | 'meteor_canceled'
  | 'tsunami_incoming'
  | 'tsunami_fling'
  | 'tsunami_canceled'
  | null;

export interface RacerStanding {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  isPlayer: boolean;
  playerSlot?: 1 | 2;
  position: number;
  progressRatio: number;
  distanceMeters: number;
  finished: boolean;
  finishTimeSeconds: number | null;
  gapSeconds: number;
}

export interface PlayerTelemetry {
  speedKmh: number;
  distanceMeters: number;
  boostRemaining: number;
  penaltyRemaining: number;
  meteorFlingRemaining: number;
  isDrafting: boolean;
  leanAngle: number;
  progressRatio: number;
  obstaclesHit: number;
  obstaclesCleared: number;
  obstacleAlert: ObstacleAlertType;
  obstacleAlertTimer: number;
  position: number;
}

export interface RaceTelemetry {
  playerMode: PlayerMode;
  speedKmh: number;
  distanceMeters: number;
  totalDistanceMeters: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  boostRemaining: number; // > 0 means turbo boost active
  penaltyRemaining: number; // > 0 means speed reduction active
  meteorFlingRemaining: number; // > 0 means meteor is flinging player backward
  isDrafting: boolean;
  leanAngle: number;
  progressRatio: number;
  obstaclesHit: number;
  obstaclesCleared: number;
  obstacleAlert: ObstacleAlertType;
  obstacleAlertTimer: number;
  position: number;
  totalRacers: number;
  standings: RacerStanding[];
  p2?: PlayerTelemetry;
}

export interface RaceSummary {
  gameMode: GameMode;
  playerMode: PlayerMode;
  grade: ScienceGrade;
  difficulty: QuizDifficulty;
  completed: boolean;
  finishTimeSeconds: number;
  correctAnswers: number;
  incorrectAnswers: number;
  totalBoosts: number;
  topSpeedKmh: number;
  obstaclesHit: number;
  obstaclesCleared: number;
  position: number;
  totalRacers: number;
  standings: RacerStanding[];
  club: FootballClub;
  environment: EnvironmentConfig;
  rating: 'S' | 'A' | 'B' | 'C';
  ratingTitle: string;
  winCount?: number;
  winsRequiredForBayern?: number;
  unlockedClub?: FootballClub | null;
  winnerSlot?: 1 | 2 | 'tie';
  p2Stats?: {
    name: string;
    club: FootballClub;
    correctAnswers: number;
    incorrectAnswers: number;
    totalBoosts: number;
    topSpeedKmh: number;
    obstaclesHit: number;
    obstaclesCleared: number;
    position: number;
    distanceMeters: number;
    finishTimeSeconds: number | null;
  };
}

export interface InputState {
  accelerate: boolean;
  brake: boolean;
  jump: boolean;
  left: boolean;
  right: boolean;
}
