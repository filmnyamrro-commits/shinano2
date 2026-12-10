/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/AudioEngine';
import { ClubSelectionModal } from './components/ClubSelectionModal';
import { CustomizeModal } from './components/CustomizeModal';
import { EnvironmentModal } from './components/EnvironmentModal';
import { FinishScreen } from './components/FinishScreen';
import { HowToPlayModal } from './components/HowToPlayModal';
import { MainMenu } from './components/MainMenu';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { PreRaceOverlay } from './components/PreRaceOverlay';
import { ActiveQuizState, RaceHUD } from './components/RaceHUD';
import { SettingsModal } from './components/SettingsModal';
import { ENVIRONMENT_MAP, ENVIRONMENTS, getEffectiveEnvironment } from './data/environments';
import { FOOTBALL_CLUBS } from './data/footballClubs';
import { getDifficultyConfig, getQuestionsForGrade, shuffleQuestions } from './data/scienceQuestions';
import { ConnectionStatus, getRoomCodeFromUrl, OnlineMatchClient } from './network/OnlineMatchClient';
import { P2FinishStats, RacingEngine } from './three/RacingEngine';
import type {
  OnlinePublicRoomInfo,
  OnlineRoomState,
  ServerToClientMessage,
} from './types/online';
import {
  AudioSettings,
  CyclistCustomization,
  EnvironmentConfig,
  FootballClub,
  GameMode,
  GraphicsQuality,
  InputState,
  PlayerMode,
  QuizDifficulty,
  RaceSummary,
  RaceTelemetry,
  RacerStanding,
  ScienceGrade,
  ScienceQuestion,
  ScreenState,
} from './types/game';

const DEFAULT_CLUB = FOOTBALL_CLUBS.find((c) => c.id === 'real-madrid') ?? FOOTBALL_CLUBS[0];
const DEFAULT_CLUB_P2 = FOOTBALL_CLUBS.find((c) => c.id === 'barcelona') ?? FOOTBALL_CLUBS[1] ?? DEFAULT_CLUB;
const DEFAULT_F1_TEAM = FOOTBALL_CLUBS.find((c) => c.id === 'f1-mercedes') ?? DEFAULT_CLUB;
const DEFAULT_F1_TEAM_P2 = FOOTBALL_CLUBS.find((c) => c.id === 'f1-ferrari') ?? DEFAULT_CLUB_P2;
const DEFAULT_ENV = ENVIRONMENTS[0];
const UNLOCKED_CLUBS_STORAGE_KEY = 'y4_shinano_unlocked_clubs';
const WIN_COUNT_STORAGE_KEY = 'y4_shinano_win_count';
const GRAPHICS_QUALITY_STORAGE_KEY = 'y4_shinano_graphics_quality';
const WINS_FOR_BAYERN = 3;

const INITIAL_TELEMETRY: RaceTelemetry = {
  playerMode: '1p',
  speedKmh: 0,
  distanceMeters: 0,
  totalDistanceMeters: DEFAULT_ENV.trackLengthMeters,
  elapsedSeconds: 0,
  remainingSeconds: DEFAULT_ENV.timeLimitSeconds,
  boostRemaining: 0,
  penaltyRemaining: 0,
  meteorFlingRemaining: 0,
  isDrafting: false,
  leanAngle: 0,
  progressRatio: 0,
  obstaclesHit: 0,
  obstaclesCleared: 0,
  obstacleAlert: null,
  obstacleAlertTimer: 0,
  position: 5,
  totalRacers: 5,
  standings: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);

  const [screen, setScreen] = useState<ScreenState>('menu');
  const [gameMode, setGameMode] = useState<GameMode>('cycling');
  const [playerMode, setPlayerMode] = useState<PlayerMode>('1p');
  const [activeEditSlot, setActiveEditSlot] = useState<1 | 2>(1);
  const [selectedGrade, setSelectedGrade] = useState<ScienceGrade>(4);
  const [selectedDifficulty, setSelectedDifficulty] = useState<QuizDifficulty>('normal');
  const [selectedClub, setSelectedClub] = useState<FootballClub>(DEFAULT_CLUB);
  const [selectedClubP2, setSelectedClubP2] = useState<FootballClub>(DEFAULT_CLUB_P2);
  const [selectedEnv, setSelectedEnv] = useState<EnvironmentConfig>(DEFAULT_ENV);

  const [customization, setCustomization] = useState<CyclistCustomization>({
    playerName: '',
    raceNumber: '10',
    skinTone: '#d9a07c',
    riderScale: 1.0,
    visorStyle: 'obsidian',
    rimColor: '#1e2430',
    tireCompound: 'soft',
    socksColor: '#f8fafc',
    bikeColor: '#ef4444',
    frameStyle: 'aero-road',
    helmetColor: '#f8fafc',
    jerseyPrimary: DEFAULT_CLUB.primaryColor,
    jerseySecondary: DEFAULT_CLUB.secondaryColor,
    jerseyAccent: DEFAULT_CLUB.accentColor,
    jerseyPattern: DEFAULT_CLUB.pattern,
    useClubColors: true,
    shortsColor: '#111827',
    shoesColor: '#f8fafc',
    glovesColor: '#111827',
  });

  const [customizationP2, setCustomizationP2] = useState<CyclistCustomization>({
    playerName: 'Player 2',
    raceNumber: '22',
    skinTone: '#e5b895',
    riderScale: 1.0,
    visorStyle: 'cyan',
    rimColor: '#1e2430',
    tireCompound: 'medium',
    socksColor: '#f8fafc',
    bikeColor: DEFAULT_CLUB_P2.primaryColor,
    frameStyle: 'aero-road',
    helmetColor: DEFAULT_CLUB_P2.secondaryColor,
    jerseyPrimary: DEFAULT_CLUB_P2.primaryColor,
    jerseySecondary: DEFAULT_CLUB_P2.secondaryColor,
    jerseyAccent: DEFAULT_CLUB_P2.accentColor,
    jerseyPattern: DEFAULT_CLUB_P2.pattern,
    useClubColors: true,
    shortsColor: '#111827',
    shoesColor: '#f8fafc',
    glovesColor: '#111827',
  });

  const [countdownState, setCountdownState] = useState<{
    lightsLit: number;
    label: string;
  } | null>(null);

  const [audioSettings, setAudioSettings] = useState<AudioSettings>({
    musicVolume: 0.45,
    sfxVolume: 0.75,
    muted: false,
  });

  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() => {
    if (typeof window === 'undefined') return 'high';
    try {
      const saved = window.localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
      if (saved === 'high' || saved === 'standard') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'high';
  });

  const [telemetry, setTelemetry] = useState<RaceTelemetry>(INITIAL_TELEMETRY);
  const [quiz, setQuiz] = useState<ActiveQuizState | null>(null);
  const [quizP2, setQuizP2] = useState<ActiveQuizState | null>(null);
  const [raceSummary, setRaceSummary] = useState<RaceSummary | null>(null);

  // Online Multiplayer State
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [onlinePlayersCount, setOnlinePlayersCount] = useState(0);
  const [publicRooms, setPublicRooms] = useState<OnlinePublicRoomInfo[]>([]);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState | null>(null);
  const [onlineSelfId, setOnlineSelfId] = useState<string | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [pendingUrlRoomCode, setPendingUrlRoomCode] = useState<string | null>(() =>
    getRoomCodeFromUrl()
  );

  const [unlockedClubIds, setUnlockedClubIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(UNLOCKED_CLUBS_STORAGE_KEY);
      const rawWins = window.localStorage.getItem(WIN_COUNT_STORAGE_KEY);
      const parsedWins = rawWins ? Number.parseInt(rawWins, 10) : 0;
      const validWins = Number.isFinite(parsedWins) && parsedWins >= 0 ? parsedWins : 0;
      const parsed = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : [];
      // Only treat bayern-munich as unlocked if 3 wins were actually earned (unless legacy winCount unset -> keep backward compatibility only when >= 3 or already explicitly set)
      if (rawWins !== null && validWins < WINS_FOR_BAYERN) {
        return list.filter((id) => id !== 'bayern-munich');
      }
      return list;
    } catch {
      return [];
    }
  });
  const [winCount, setWinCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const rawWins = window.localStorage.getItem(WIN_COUNT_STORAGE_KEY);
      if (rawWins !== null) {
        const parsedWins = Number.parseInt(rawWins, 10);
        if (Number.isFinite(parsedWins) && parsedWins >= 0) return parsedWins;
      }
      const rawUnlocked = window.localStorage.getItem(UNLOCKED_CLUBS_STORAGE_KEY);
      const parsed = rawUnlocked ? JSON.parse(rawUnlocked) : [];
      if (Array.isArray(parsed) && parsed.includes('bayern-munich')) {
        return WINS_FOR_BAYERN;
      }
      return 0;
    } catch {
      return 0;
    }
  });
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768;
  });

  // Mutable refs for game loop & quiz stats
  const screenRef = useRef<ScreenState>(screen);
  screenRef.current = screen;
  const gameModeRef = useRef<GameMode>(gameMode);
  gameModeRef.current = gameMode;
  const playerModeRef = useRef<PlayerMode>(playerMode);
  playerModeRef.current = playerMode;
  const selectedGradeRef = useRef<ScienceGrade>(selectedGrade);
  selectedGradeRef.current = selectedGrade;
  const selectedDifficultyRef = useRef<QuizDifficulty>(selectedDifficulty);
  selectedDifficultyRef.current = selectedDifficulty;
  const clubRef = useRef(selectedClub);
  clubRef.current = selectedClub;
  const customRef = useRef(customization);
  customRef.current = customization;
  const clubP2Ref = useRef(selectedClubP2);
  clubP2Ref.current = selectedClubP2;
  const customP2Ref = useRef(customizationP2);
  customP2Ref.current = customizationP2;
  const unlockedClubIdsRef = useRef(unlockedClubIds);
  unlockedClubIdsRef.current = unlockedClubIds;
  const winCountRef = useRef(winCount);
  winCountRef.current = winCount;
  const envRef = useRef(selectedEnv);
  envRef.current = selectedEnv;
  const quizRef = useRef<ActiveQuizState | null>(quiz);
  quizRef.current = quiz;
  const quizP2Ref = useRef<ActiveQuizState | null>(quizP2);
  quizP2Ref.current = quizP2;
  const onlineClientRef = useRef<OnlineMatchClient | null>(null);
  const onlineRoomRef = useRef<OnlineRoomState | null>(onlineRoom);
  onlineRoomRef.current = onlineRoom;
  const onlineSelfIdRef = useRef<string | null>(onlineSelfId);
  onlineSelfIdRef.current = onlineSelfId;
  const onlineTokenRef = useRef<string | null>(null);
  const pendingUrlRoomRef = useRef<string | null>(pendingUrlRoomCode);
  pendingUrlRoomRef.current = pendingUrlRoomCode;
  const lastCountdownKeyRef = useRef<string>('');
  const returnScreenAfterModalRef = useRef<'menu' | 'online'>('menu');

  const statsRef = useRef({
    correctAnswers: 0,
    incorrectAnswers: 0,
    totalBoosts: 0,
  });
  const statsP2Ref = useRef({
    correctAnswers: 0,
    incorrectAnswers: 0,
    totalBoosts: 0,
  });

  const deckRef = useRef<ScienceQuestion[]>(shuffleQuestions(getQuestionsForGrade(4)));
  const deckIdxRef = useRef(0);
  const questionCountRef = useRef(0);
  const questionCountP2Ref = useRef(0);
  const progressRatioRef = useRef(0);
  const progressRatioP2Ref = useRef(0);
  const hasManualClubChoiceRef = useRef(false);
  const hasManualClubChoiceP2Ref = useRef(false);
  const nextQuizDelayRef = useRef(4.5);
  const nextQuizDelayP2Ref = useRef(5.5);
  const quizClearTimerRef = useRef<number | null>(null);
  const quizClearTimerP2Ref = useRef<number | null>(null);
  const countdownTimersRef = useRef<number[]>([]);

  const keyInputRef = useRef<InputState>({
    accelerate: false,
    brake: false,
    jump: false,
    left: false,
    right: false,
  });
  const touchInputRef = useRef<InputState>({
    accelerate: false,
    brake: false,
    jump: false,
    left: false,
    right: false,
  });
  const keyInputP2Ref = useRef<InputState>({
    accelerate: false,
    brake: false,
    jump: false,
    left: false,
    right: false,
  });
  const touchInputP2Ref = useRef<InputState>({
    accelerate: false,
    brake: false,
    jump: false,
    left: false,
    right: false,
  });

  const syncEngineInput = useCallback(() => {
    const k1 = keyInputRef.current;
    const t1 = touchInputRef.current;
    const p1Input: InputState = {
      accelerate: k1.accelerate || t1.accelerate,
      brake: k1.brake || t1.brake,
      jump: k1.jump || t1.jump,
      left: k1.left || t1.left,
      right: k1.right || t1.right,
    };
    engineRef.current?.setInput(p1Input, 1);

    if (
      playerModeRef.current === 'online' &&
      (screenRef.current === 'racing' ||
        screenRef.current === 'countdown' ||
        screenRef.current === 'paused')
    ) {
      onlineClientRef.current?.sendInput(p1Input);
    }

    const k2 = keyInputP2Ref.current;
    const t2 = touchInputP2Ref.current;
    engineRef.current?.setInput(
      {
        accelerate: k2.accelerate || t2.accelerate,
        brake: k2.brake || t2.brake,
        jump: k2.jump || t2.jump,
        left: k2.left || t2.left,
        right: k2.right || t2.right,
      },
      2
    );
  }, []);

  const clearQuizTimers = useCallback(() => {
    if (quizClearTimerRef.current !== null) {
      window.clearTimeout(quizClearTimerRef.current);
      quizClearTimerRef.current = null;
    }
    if (quizClearTimerP2Ref.current !== null) {
      window.clearTimeout(quizClearTimerP2Ref.current);
      quizClearTimerP2Ref.current = null;
    }
  }, []);

  const clearCountdownTimers = useCallback(() => {
    for (const id of countdownTimersRef.current) {
      window.clearTimeout(id);
    }
    countdownTimersRef.current = [];
  }, []);

  const drawNextQuestion = useCallback((): ScienceQuestion => {
    if (deckIdxRef.current >= deckRef.current.length) {
      deckRef.current = shuffleQuestions(getQuestionsForGrade(selectedGradeRef.current));
      deckIdxRef.current = 0;
    }
    const q = deckRef.current[deckIdxRef.current];
    deckIdxRef.current += 1;
    return q;
  }, []);

  const handleFinish = useCallback(
    (
      completed: boolean,
      elapsedSeconds: number,
      topSpeedKmh: number,
      obstaclesHit: number,
      obstaclesCleared: number,
      position: number,
      totalRacers: number,
      standings: RacerStanding[],
      p2Finish?: P2FinishStats
    ) => {
      clearQuizTimers();
      setQuiz(null);
      setQuizP2(null);
      setScreen('finished');

      const { correctAnswers, incorrectAnswers, totalBoosts } = statsRef.current;
      const totalQ = correctAnswers + incorrectAnswers;
      const accuracy = totalQ > 0 ? correctAnswers / totalQ : 1;
      const effectiveEnv = getEffectiveEnvironment(envRef.current, gameModeRef.current);
      const timeRatio = elapsedSeconds / effectiveEnv.timeLimitSeconds;

      let rating: RaceSummary['rating'] = 'C';
      let ratingTitle = 'Track Challenger';
      const isF1 = gameModeRef.current === 'f1';
      const isSpeedboat = gameModeRef.current === 'speedboat';
      if (!completed) {
        rating = 'C';
        ratingTitle = 'Time Expired';
      } else if (position === 1 && accuracy >= 0.75 && timeRatio < 0.78) {
        rating = 'S';
        ratingTitle = isSpeedboat
          ? 'Regatta Champion'
          : isF1
            ? 'Grand Prix Champion'
            : 'Grand Tour Champion';
      } else if (position === 1 || (position <= 2 && accuracy >= 0.6)) {
        rating = 'A';
        ratingTitle =
          position === 1
            ? isSpeedboat
              ? 'Regatta Winner'
              : isF1
                ? 'Grand Prix Winner'
                : 'Stage Winner'
            : 'Podium Contender';
      } else {
        rating = 'B';
        ratingTitle = isSpeedboat
          ? 'Offshore Finisher'
          : isF1
            ? 'Grid Finisher'
            : 'Peloton Finisher';
      }

      const activePlayerMode = playerModeRef.current;
      let unlockedClub: FootballClub | null = null;
      let nextWinCount = winCountRef.current;
      if (activePlayerMode === '1p' && completed && position === 1) {
        nextWinCount = winCountRef.current + 1;
        winCountRef.current = nextWinCount;
        setWinCount(nextWinCount);
        try {
          window.localStorage.setItem(WIN_COUNT_STORAGE_KEY, String(nextWinCount));
        } catch {
          // Ignore storage errors in restricted contexts
        }

        if (nextWinCount >= WINS_FOR_BAYERN) {
          const rewardClub = FOOTBALL_CLUBS.find((c) => c.id === 'bayern-munich');
          if (rewardClub && !unlockedClubIdsRef.current.includes(rewardClub.id)) {
            const nextUnlocked = [...unlockedClubIdsRef.current, rewardClub.id];
            unlockedClubIdsRef.current = nextUnlocked;
            setUnlockedClubIds(nextUnlocked);
            try {
              window.localStorage.setItem(UNLOCKED_CLUBS_STORAGE_KEY, JSON.stringify(nextUnlocked));
            } catch {
              // Ignore storage errors in restricted contexts
            }
            unlockedClub = rewardClub;
          }
        }
      }

      let winnerSlot: RaceSummary['winnerSlot'];
      if (activePlayerMode === '2p' && p2Finish) {
        if (position === 1 && p2Finish.position === 1) {
          winnerSlot = 'tie';
        } else if (position < p2Finish.position) {
          winnerSlot = 1;
        } else if (p2Finish.position < position) {
          winnerSlot = 2;
        } else {
          winnerSlot = 'tie';
        }
      }

      setRaceSummary({
        gameMode: gameModeRef.current,
        playerMode: activePlayerMode,
        grade: selectedGradeRef.current,
        difficulty: selectedDifficultyRef.current,
        completed,
        finishTimeSeconds: elapsedSeconds,
        correctAnswers,
        incorrectAnswers,
        totalBoosts,
        topSpeedKmh,
        obstaclesHit,
        obstaclesCleared,
        position,
        totalRacers,
        standings,
        club: clubRef.current,
        environment: envRef.current,
        rating,
        ratingTitle,
        winCount: nextWinCount,
        winsRequiredForBayern: WINS_FOR_BAYERN,
        unlockedClub,
        winnerSlot,
        p2Stats:
          activePlayerMode === '2p' && p2Finish
            ? {
                name: customP2Ref.current.playerName.trim() || clubP2Ref.current.name,
                club: clubP2Ref.current,
                correctAnswers: statsP2Ref.current.correctAnswers,
                incorrectAnswers: statsP2Ref.current.incorrectAnswers,
                totalBoosts: statsP2Ref.current.totalBoosts,
                topSpeedKmh: p2Finish.topSpeedKmh,
                obstaclesHit: p2Finish.obstaclesHit,
                obstaclesCleared: p2Finish.obstaclesCleared,
                position: p2Finish.position,
                distanceMeters: p2Finish.distanceMeters,
                finishTimeSeconds: p2Finish.finishTimeSeconds,
              }
            : undefined,
      });
    },
    [clearQuizTimers]
  );

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      soundEngine.unlock();
      soundEngine.startMusic();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  // Initialize Three.js RacingEngine once inside isolated ref
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new RacingEngine(
      mount,
      selectedEnv,
      customization,
      selectedClub,
      {
        onTelemetry: (t) => {
          progressRatioRef.current = t.progressRatio;
          if (t.p2) {
            progressRatioP2Ref.current = t.p2.progressRatio;
          }
          setTelemetry(t);
        },
        onFinish: handleFinish,
      },
      customizationP2,
      selectedClubP2,
      graphicsQuality
    );
    engineRef.current = engine;

    return () => {
      clearQuizTimers();
      clearCountdownTimers();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync P1 & P2 customization + clubs to 3D rigs
  useEffect(() => {
    engineRef.current?.updateCustomization(customization, selectedClub, 1);
  }, [customization, selectedClub]);

  useEffect(() => {
    engineRef.current?.updateCustomization(customizationP2, selectedClubP2, 2);
  }, [customizationP2, selectedClubP2]);

  // Showcase focus when editing P1 vs P2
  useEffect(() => {
    const focus: 1 | 2 =
      playerMode === '2p' && (screen === 'customize' || screen === 'clubs') ? activeEditSlot : 1;
    engineRef.current?.setShowcaseFocus(focus);
  }, [playerMode, screen, activeEditSlot]);

  // Sync audio settings
  useEffect(() => {
    soundEngine.updateSettings(audioSettings);
  }, [audioSettings]);

  // Sync & persist High / Performance graphics quality
  useEffect(() => {
    engineRef.current?.setGraphicsQuality(graphicsQuality);
    try {
      window.localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, graphicsQuality);
    } catch {
      // Ignore storage errors
    }
  }, [graphicsQuality]);

  const handleAnswerForSlot = useCallback((slot: 1 | 2, optionIndex: number) => {
    const active = slot === 1 ? quizRef.current : quizP2Ref.current;
    if (!active || active.status !== 'answering') return;

    // Online mode: grade authoritatively on the server
    if (playerModeRef.current === 'online') {
      if (slot !== 1 || active.selectedOption !== null) return;
      const quizId = 'quizId' in active.question ? active.question.quizId : active.question.id;
      setQuiz({
        ...active,
        selectedOption: optionIndex,
      });
      onlineClientRef.current?.send({
        type: 'quiz:answer',
        quizId,
        optionIndex,
      });
      return;
    }

    const setActiveQuiz = slot === 1 ? setQuiz : setQuizP2;
    const statsTarget = slot === 1 ? statsRef.current : statsP2Ref.current;
    const timerTarget = slot === 1 ? quizClearTimerRef : quizClearTimerP2Ref;
    const delayTarget = slot === 1 ? nextQuizDelayRef : nextQuizDelayP2Ref;

    if (timerTarget.current !== null) {
      window.clearTimeout(timerTarget.current);
      timerTarget.current = null;
    }

    const expectedIndex = 'correctIndex' in active.question ? active.question.correctIndex : -1;
    const isCorrect = optionIndex === expectedIndex;
    if (isCorrect) {
      statsTarget.correctAnswers += 1;
      statsTarget.totalBoosts += 1;
      soundEngine.playCorrectAnswer();

      if (active.isMeteorCancel) {
        engineRef.current?.cancelMeteorFling(slot);
      } else {
        soundEngine.playTurboBoost();
        engineRef.current?.activateTurboBoost(5, slot);
      }
      setActiveQuiz({
        ...active,
        selectedOption: optionIndex,
        status: 'correct',
      });

      timerTarget.current = window.setTimeout(() => {
        const diff = getDifficultyConfig(selectedDifficultyRef.current);
        setActiveQuiz(null);
        delayTarget.current =
          diff.minGapSeconds + Math.random() * (diff.maxGapSeconds - diff.minGapSeconds);
      }, 2000);
    } else {
      statsTarget.incorrectAnswers += 1;
      soundEngine.playWrongAnswer();
      if (active.isMeteorCancel) {
        engineRef.current?.accelerateMeteorImpact(slot);
      } else {
        engineRef.current?.activateSpeedPenalty(3, slot);
      }
      setActiveQuiz({
        ...active,
        selectedOption: optionIndex,
        status: 'wrong',
      });

      timerTarget.current = window.setTimeout(() => {
        const diff = getDifficultyConfig(selectedDifficultyRef.current);
        setActiveQuiz(null);
        delayTarget.current =
          diff.minGapSeconds + Math.random() * (diff.maxGapSeconds - diff.minGapSeconds);
      }, 3000);
    }
  }, []);

  const handleAnswerQuestion = useCallback(
    (optionIndex: number) => handleAnswerForSlot(1, optionIndex),
    [handleAnswerForSlot]
  );

  const handleAnswerQuestionP2 = useCallback(
    (optionIndex: number) => handleAnswerForSlot(2, optionIndex),
    [handleAnswerForSlot]
  );

  // Quiz countdown & spawn ticker (only advances while actively racing; server spawns quizzes in online mode)
  useEffect(() => {
    if (screen !== 'racing') return;

    const interval = window.setInterval(() => {
      if (playerModeRef.current === 'online') {
        const current1 = quizRef.current;
        if (current1 && current1.status === 'answering') {
          const nextTime = Math.max(0, current1.timeRemaining - 0.1);
          setQuiz({ ...current1, timeRemaining: nextTime });
        }
        return;
      }

      // Player 1 Quiz Tick (local 1P / 2P)
      const current1 = quizRef.current;
      if (current1) {
        if (current1.status === 'answering') {
          const nextTime = Math.max(0, current1.timeRemaining - 0.1);
          if (nextTime <= 0) {
            handleAnswerForSlot(1, -1);
          } else {
            setQuiz({ ...current1, timeRemaining: nextTime });
          }
        }
      } else {
        nextQuizDelayRef.current -= 0.1;
        if (nextQuizDelayRef.current <= 0) {
          questionCountRef.current += 1;
          const qNum = questionCountRef.current;
          const isMeteorChallenge =
            progressRatioRef.current < 0.88 && (qNum === 2 || (qNum > 2 && qNum % 3 === 0));
          const nextQ = drawNextQuestion();
          const diff = getDifficultyConfig(selectedDifficultyRef.current);
          if (isMeteorChallenge) {
            engineRef.current?.startMeteorStrike(3.6, 1);
            setQuiz({
              question: nextQ,
              timeRemaining: diff.meteorTimeSeconds,
              maxTime: diff.meteorTimeSeconds,
              selectedOption: null,
              status: 'answering',
              isMeteorCancel: true,
            });
          } else {
            setQuiz({
              question: nextQ,
              timeRemaining: diff.questionTimeSeconds,
              maxTime: diff.questionTimeSeconds,
              selectedOption: null,
              status: 'answering',
            });
          }
        }
      }

      // Player 2 Quiz Tick (2P Mode Only)
      if (playerModeRef.current === '2p') {
        const current2 = quizP2Ref.current;
        if (current2) {
          if (current2.status === 'answering') {
            const nextTime2 = Math.max(0, current2.timeRemaining - 0.1);
            if (nextTime2 <= 0) {
              handleAnswerForSlot(2, -1);
            } else {
              setQuizP2({ ...current2, timeRemaining: nextTime2 });
            }
          }
        } else {
          nextQuizDelayP2Ref.current -= 0.1;
          if (nextQuizDelayP2Ref.current <= 0) {
            questionCountP2Ref.current += 1;
            const qNum2 = questionCountP2Ref.current;
            const isMeteor2 =
              progressRatioP2Ref.current < 0.88 && (qNum2 === 2 || (qNum2 > 2 && qNum2 % 3 === 0));
            const nextQ2 = drawNextQuestion();
            const diff = getDifficultyConfig(selectedDifficultyRef.current);
            if (isMeteor2) {
              engineRef.current?.startMeteorStrike(3.6, 2);
              setQuizP2({
                question: nextQ2,
                timeRemaining: diff.meteorTimeSeconds,
                maxTime: diff.meteorTimeSeconds,
                selectedOption: null,
                status: 'answering',
                isMeteorCancel: true,
              });
            } else {
              setQuizP2({
                question: nextQ2,
                timeRemaining: diff.questionTimeSeconds,
                maxTime: diff.questionTimeSeconds,
                selectedOption: null,
                status: 'answering',
              });
            }
          }
        }
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [screen, drawNextQuestion, handleAnswerForSlot]);

  const resetRaceSessionState = useCallback(() => {
    clearQuizTimers();
    clearCountdownTimers();
    setCountdownState(null);
    statsRef.current = {
      correctAnswers: 0,
      incorrectAnswers: 0,
      totalBoosts: 0,
    };
    statsP2Ref.current = {
      correctAnswers: 0,
      incorrectAnswers: 0,
      totalBoosts: 0,
    };
    deckRef.current = shuffleQuestions(getQuestionsForGrade(selectedGradeRef.current));
    deckIdxRef.current = 0;
    questionCountRef.current = 0;
    questionCountP2Ref.current = 0;
    progressRatioRef.current = 0;
    progressRatioP2Ref.current = 0;
    const initDelay = getDifficultyConfig(selectedDifficultyRef.current).initialDelaySeconds;
    nextQuizDelayRef.current = initDelay;
    nextQuizDelayP2Ref.current = initDelay + 0.8;
    setQuiz(null);
    setQuizP2(null);
    setRaceSummary(null);

    const blankInput: InputState = {
      accelerate: false,
      brake: false,
      jump: false,
      left: false,
      right: false,
    };
    keyInputRef.current = { ...blankInput };
    touchInputRef.current = { ...blankInput };
    keyInputP2Ref.current = { ...blankInput };
    touchInputP2Ref.current = { ...blankInput };
    syncEngineInput();

    const effectiveEnv = getEffectiveEnvironment(selectedEnv, gameModeRef.current);
    const is2P = playerModeRef.current === '2p';
    setTelemetry({
      ...INITIAL_TELEMETRY,
      playerMode: playerModeRef.current,
      position: is2P ? 1 : 5,
      totalRacers: is2P ? 2 : 5,
      totalDistanceMeters: effectiveEnv.trackLengthMeters,
      remainingSeconds: effectiveEnv.timeLimitSeconds,
    });
  }, [clearCountdownTimers, clearQuizTimers, selectedEnv, syncEngineInput]);

  const openPreRace = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    soundEngine.playClick();
    soundEngine.startMusic();
    soundEngine.setRacingLoopActive(false);
    resetRaceSessionState();
    engineRef.current?.preparePreRace();
    setScreen('prerace');
  }, [resetRaceSessionState]);

  const handleSelectGrade = useCallback((grade: ScienceGrade) => {
    soundEngine.playClick();
    selectedGradeRef.current = grade;
    setSelectedGrade(grade);
    deckRef.current = shuffleQuestions(getQuestionsForGrade(grade));
    deckIdxRef.current = 0;
  }, []);

  const handleSelectDifficulty = useCallback((difficulty: QuizDifficulty) => {
    soundEngine.playClick();
    selectedDifficultyRef.current = difficulty;
    setSelectedDifficulty(difficulty);
    const initDelay = getDifficultyConfig(difficulty).initialDelaySeconds;
    nextQuizDelayRef.current = initDelay;
    nextQuizDelayP2Ref.current = initDelay + 0.8;
  }, []);

  const applyAutoClubTeamsForMode = useCallback((nextMode: GameMode) => {
    if (!hasManualClubChoiceRef.current) {
      const autoTeam = nextMode === 'f1' ? DEFAULT_F1_TEAM : DEFAULT_CLUB;
      setSelectedClub(autoTeam);
      setCustomization((prev) =>
        prev.useClubColors
          ? {
              ...prev,
              jerseyPrimary: autoTeam.primaryColor,
              jerseySecondary: autoTeam.secondaryColor,
              jerseyAccent: autoTeam.accentColor,
              jerseyPattern: autoTeam.pattern,
            }
          : prev
      );
    }
    if (!hasManualClubChoiceP2Ref.current) {
      const autoTeam2 = nextMode === 'f1' ? DEFAULT_F1_TEAM_P2 : DEFAULT_CLUB_P2;
      setSelectedClubP2(autoTeam2);
      setCustomizationP2((prev) =>
        prev.useClubColors
          ? {
              ...prev,
              bikeColor: autoTeam2.primaryColor,
              helmetColor: autoTeam2.secondaryColor,
              jerseyPrimary: autoTeam2.primaryColor,
              jerseySecondary: autoTeam2.secondaryColor,
              jerseyAccent: autoTeam2.accentColor,
              jerseyPattern: autoTeam2.pattern,
            }
          : prev
      );
    }
  }, []);

  const buildOnlineProfile = useCallback(() => {
    const c = customRef.current;
    const club = clubRef.current;
    const trimmed = c.playerName.trim();
    return {
      name: trimmed || `${club.shortCode} Racer`,
      clubId: club.id,
      customization: c,
    };
  }, []);

  const openOnlineLobby = useCallback(() => {
    soundEngine.playClick();
    soundEngine.setRacingLoopActive(false);
    setOnlineError(null);
    returnScreenAfterModalRef.current = 'online';
    onlineClientRef.current?.connect();
    onlineClientRef.current?.send({ type: 'lobby:list' });
    setScreen('online');
  }, []);

  const handleSelectPlayerMode = useCallback(
    (nextPlayerMode: PlayerMode) => {
      soundEngine.playClick();
      if (nextPlayerMode === 'online') {
        openOnlineLobby();
        return;
      }

      playerModeRef.current = nextPlayerMode;
      setPlayerMode(nextPlayerMode);

      if (nextPlayerMode === '2p') {
        // 1v1 is Boat Only (400 km/h Open Ocean, zero AI)
        engineRef.current?.setPlayerMode('2p');
        if (gameModeRef.current !== 'speedboat') {
          gameModeRef.current = 'speedboat';
          setGameMode('speedboat');
          applyAutoClubTeamsForMode('speedboat');
        }
        const oceanEnv = ENVIRONMENT_MAP.ocean ?? envRef.current;
        envRef.current = oceanEnv;
        setSelectedEnv(oceanEnv);
        engineRef.current?.setGameMode('speedboat', oceanEnv);
      } else {
        setActiveEditSlot(1);
        engineRef.current?.setPlayerMode('1p');
        if (gameModeRef.current === 'speedboat') {
          gameModeRef.current = 'cycling';
          setGameMode('cycling');
          applyAutoClubTeamsForMode('cycling');
          const nextEnv =
            envRef.current.id === 'ocean' ? (ENVIRONMENT_MAP.city ?? DEFAULT_ENV) : envRef.current;
          envRef.current = nextEnv;
          setSelectedEnv(nextEnv);
          engineRef.current?.setGameMode('cycling', nextEnv);
        }
      }
    },
    [applyAutoClubTeamsForMode, openOnlineLobby]
  );

  const beginRaceFromPreRace = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    clearQuizTimers();
    clearCountdownTimers();
    const isF1 = gameModeRef.current === 'f1';
    const isSpeedboat = gameModeRef.current === 'speedboat';
    soundEngine.unlock();
    soundEngine.startMusic();
    soundEngine.setRacingLoopActive(false);

    deckRef.current = shuffleQuestions(getQuestionsForGrade(selectedGradeRef.current));
    deckIdxRef.current = 0;
    const initDelay = getDifficultyConfig(selectedDifficultyRef.current).initialDelaySeconds;
    nextQuizDelayRef.current = initDelay;
    nextQuizDelayP2Ref.current = initDelay + 0.8;

    engineRef.current?.startCountdown();
    setScreen('countdown');
    setCountdownState({
      lightsLit: 0,
      label: isF1 ? 'FORMATION SET' : isSpeedboat ? 'ENGINES IDLE' : 'ON YOUR MARKS',
    });

    if (isF1) {
      for (let light = 1; light <= 5; light++) {
        const tId = window.setTimeout(() => {
          if (screenRef.current !== 'countdown') return;
          engineRef.current?.setStartLights(light);
          soundEngine.playCountdownBeep(true, light);
          setCountdownState({
            lightsLit: light,
            label: light < 5 ? `GRID LIGHTS ${light}/5` : 'HOLD FOR LIGHTS OUT',
          });
        }, 320 + (light - 1) * 580);
        countdownTimersRef.current.push(tId);
      }

      const goId = window.setTimeout(() => {
        if (screenRef.current !== 'countdown') return;
        engineRef.current?.setStartLights(0);
        soundEngine.playRaceStart(true);
        soundEngine.setRacingLoopActive(true);
        setCountdownState(null);
        engineRef.current?.beginRace();
        setScreen('racing');
      }, 320 + 4 * 580 + 650);
      countdownTimersRef.current.push(goId);
    } else {
      const steps = [
        { delay: 220, label: '3', lights: 1, stepIdx: 1 },
        { delay: 970, label: '2', lights: 3, stepIdx: 2 },
        { delay: 1720, label: '1', lights: 5, stepIdx: 3 },
      ];
      for (const s of steps) {
        const tId = window.setTimeout(() => {
          if (screenRef.current !== 'countdown') return;
          engineRef.current?.setStartLights(s.lights);
          soundEngine.playCountdownBeep(false, s.stepIdx);
          setCountdownState({
            lightsLit: s.lights,
            label: s.label,
          });
        }, s.delay);
        countdownTimersRef.current.push(tId);
      }

      const goId = window.setTimeout(() => {
        if (screenRef.current !== 'countdown') return;
        engineRef.current?.setStartLights(0);
        soundEngine.playRaceStart(false);
        soundEngine.setRacingLoopActive(true);
        setCountdownState(null);
        engineRef.current?.beginRace();
        setScreen('racing');
      }, 2470);
      countdownTimersRef.current.push(goId);
    }
  }, [clearCountdownTimers, clearQuizTimers]);

  const togglePause = useCallback(() => {
    soundEngine.playClick();
    if (playerModeRef.current === 'online') {
      if (screenRef.current === 'racing') {
        setScreen('paused');
      } else if (screenRef.current === 'paused') {
        setScreen('racing');
      }
      return;
    }

    if (screenRef.current === 'racing') {
      engineRef.current?.setMode('paused');
      soundEngine.setRacingLoopActive(false);
      setScreen('paused');
    } else if (screenRef.current === 'paused') {
      engineRef.current?.setMode('racing');
      soundEngine.setRacingLoopActive(true);
      setScreen('racing');
    }
  }, []);

  const returnToMainMenu = useCallback(() => {
    soundEngine.playClick();
    clearQuizTimers();
    clearCountdownTimers();
    setCountdownState(null);
    setQuiz(null);
    setQuizP2(null);
    setRaceSummary(null);
    soundEngine.setRacingLoopActive(false);

    if (playerModeRef.current === 'online') {
      onlineClientRef.current?.send({ type: 'room:leave' });
      onlineClientRef.current?.setActiveSession(null, null, null);
      onlineClientRef.current?.resetInputCache();
      setOnlineRoom(null);
      engineRef.current?.clearOnlineRemotes();
      playerModeRef.current = '1p';
      setPlayerMode('1p');
      engineRef.current?.setPlayerMode('1p');
      if (gameModeRef.current === 'speedboat') {
        const cityEnv = ENVIRONMENT_MAP.city ?? DEFAULT_ENV;
        gameModeRef.current = 'cycling';
        setGameMode('cycling');
        envRef.current = cityEnv;
        setSelectedEnv(cityEnv);
        engineRef.current?.setGameMode('cycling', cityEnv);
      }
    }

    returnScreenAfterModalRef.current = 'menu';
    engineRef.current?.setMode('showcase');
    setScreen('menu');
  }, [clearCountdownTimers, clearQuizTimers]);

  // Persistent Online Match WebSocket client lifecycle
  useEffect(() => {
    const client = new OnlineMatchClient();
    onlineClientRef.current = client;

    const unsubStatus = client.onStatusChange((st) => {
      setConnectionStatus(st);
    });

    const unsubMsg = client.onMessage((msg: ServerToClientMessage) => {
      switch (msg.type) {
        case 'connected': {
          onlineSelfIdRef.current = msg.playerId;
          onlineTokenRef.current = msg.token;
          setOnlineSelfId(msg.playerId);
          setPublicRooms(msg.publicRooms);
          setOnlinePlayersCount(msg.onlinePlayers);
          if (pendingUrlRoomRef.current && !onlineRoomRef.current) {
            const code = pendingUrlRoomRef.current;
            pendingUrlRoomRef.current = null;
            setPendingUrlRoomCode(null);
            returnScreenAfterModalRef.current = 'online';
            setScreen('online');
            client.send({
              type: 'room:join',
              roomCode: code,
              profile: buildOnlineProfile(),
            });
          }
          break;
        }
        case 'lobby:rooms': {
          setPublicRooms(msg.publicRooms);
          setOnlinePlayersCount(msg.onlinePlayers);
          break;
        }
        case 'room:error': {
          setOnlineError(msg.message);
          break;
        }
        case 'room:left': {
          onlineRoomRef.current = null;
          setOnlineRoom(null);
          client.setActiveSession(null, null, null);
          client.resetInputCache();
          engineRef.current?.clearOnlineRemotes();
          if (screenRef.current !== 'menu' && screenRef.current !== 'online') {
            clearQuizTimers();
            clearCountdownTimers();
            setCountdownState(null);
            setQuiz(null);
            setRaceSummary(null);
            soundEngine.setRacingLoopActive(false);
            playerModeRef.current = '1p';
            setPlayerMode('1p');
            engineRef.current?.setPlayerMode('1p');
            engineRef.current?.setMode('showcase');
            setScreen('online');
          }
          break;
        }
        case 'room:state': {
          const prevRoom = onlineRoomRef.current;
          onlineRoomRef.current = msg.room;
          onlineSelfIdRef.current = msg.selfId;
          setOnlineRoom(msg.room);
          setOnlineSelfId(msg.selfId);
          setOnlineError(null);
          client.setActiveSession(msg.room.roomCode, msg.selfId, onlineTokenRef.current);

          if (playerModeRef.current !== 'online') {
            playerModeRef.current = 'online';
            setPlayerMode('online');
            engineRef.current?.setPlayerMode('online');
          }

          const roomEnv = ENVIRONMENT_MAP[msg.room.environmentId] ?? DEFAULT_ENV;
          if (
            gameModeRef.current !== msg.room.gameMode ||
            envRef.current.id !== roomEnv.id
          ) {
            gameModeRef.current = msg.room.gameMode;
            setGameMode(msg.room.gameMode);
            envRef.current = roomEnv;
            setSelectedEnv(roomEnv);
            engineRef.current?.setGameMode(msg.room.gameMode, roomEnv);
          }

          if (selectedGradeRef.current !== msg.room.grade) {
            selectedGradeRef.current = msg.room.grade;
            setSelectedGrade(msg.room.grade);
          }
          if (selectedDifficultyRef.current !== msg.room.difficulty) {
            selectedDifficultyRef.current = msg.room.difficulty;
            setSelectedDifficulty(msg.room.difficulty);
          }

          engineRef.current?.configureOnlineRoom(msg.room, msg.selfId);

          if (msg.room.phase === 'waiting') {
            lastCountdownKeyRef.current = '';
            const wasInRaceFlow =
              screenRef.current === 'countdown' ||
              screenRef.current === 'racing' ||
              screenRef.current === 'paused' ||
              screenRef.current === 'finished';
            if (wasInRaceFlow || !prevRoom) {
              clearQuizTimers();
              setQuiz(null);
              setRaceSummary(null);
              setCountdownState(null);
              soundEngine.setRacingLoopActive(false);
              engineRef.current?.setMode('showcase');
              if (screenRef.current !== 'clubs' && screenRef.current !== 'customize') {
                returnScreenAfterModalRef.current = 'online';
                setScreen('online');
              }
            }
          } else if (msg.room.phase === 'countdown') {
            if (screenRef.current !== 'countdown') {
              soundEngine.unlock();
              soundEngine.startMusic();
              soundEngine.setRacingLoopActive(false);
              resetRaceSessionState();
              engineRef.current?.configureOnlineRoom(msg.room, msg.selfId);
              engineRef.current?.startCountdown();
              setScreen('countdown');
            }
            const cKey = `${msg.room.countdownLights}:${msg.room.countdownLabel}`;
            if (cKey !== lastCountdownKeyRef.current) {
              lastCountdownKeyRef.current = cKey;
              engineRef.current?.setStartLights(msg.room.countdownLights);
              setCountdownState({
                lightsLit: msg.room.countdownLights,
                label: msg.room.countdownLabel,
              });
              if (msg.room.countdownLights > 0) {
                const isF1 = msg.room.gameMode === 'f1';
                const step = isF1
                  ? msg.room.countdownLights
                  : msg.room.countdownLights <= 1
                    ? 1
                    : msg.room.countdownLights <= 3
                      ? 2
                      : 3;
                soundEngine.playCountdownBeep(isF1, step);
              }
            }
          }
          break;
        }
        case 'race:start': {
          lastCountdownKeyRef.current = '';
          const roomEnv = ENVIRONMENT_MAP[msg.room.environmentId] ?? DEFAULT_ENV;
          gameModeRef.current = msg.room.gameMode;
          setGameMode(msg.room.gameMode);
          envRef.current = roomEnv;
          setSelectedEnv(roomEnv);
          engineRef.current?.setGameMode(msg.room.gameMode, roomEnv);
          engineRef.current?.configureOnlineRoom(msg.room, onlineSelfIdRef.current ?? '');
          engineRef.current?.setStartLights(0);
          engineRef.current?.beginRace();
          setCountdownState(null);
          setRaceSummary(null);
          setQuiz(null);
          statsRef.current = { correctAnswers: 0, incorrectAnswers: 0, totalBoosts: 0 };
          soundEngine.unlock();
          soundEngine.playRaceStart(msg.room.gameMode === 'f1');
          soundEngine.setRacingLoopActive(true);
          client.resetInputCache();
          setScreen('racing');
          syncEngineInput();
          break;
        }
        case 'race:state': {
          engineRef.current?.applyOnlineRaceState(msg.payload);
          break;
        }
        case 'race:quiz': {
          if (quizClearTimerRef.current !== null) {
            window.clearTimeout(quizClearTimerRef.current);
            quizClearTimerRef.current = null;
          }
          setQuiz({
            question: msg.quiz,
            timeRemaining: msg.quiz.maxTime,
            maxTime: msg.quiz.maxTime,
            selectedOption: null,
            status: 'answering',
            isMeteorCancel: msg.quiz.isMeteorCancel,
          });
          break;
        }
        case 'race:quiz_result': {
          if (quizClearTimerRef.current !== null) {
            window.clearTimeout(quizClearTimerRef.current);
            quizClearTimerRef.current = null;
          }
          const active = quizRef.current;
          if (msg.result.isCorrect) {
            statsRef.current.correctAnswers += 1;
            statsRef.current.totalBoosts += 1;
            soundEngine.playCorrectAnswer();
          } else {
            statsRef.current.incorrectAnswers += 1;
            soundEngine.playWrongAnswer();
          }

          if (active) {
            setQuiz({
              ...active,
              selectedOption: msg.result.selectedOption,
              status: msg.result.isCorrect ? 'correct' : 'wrong',
              resolvedCorrectIndex: msg.result.correctIndex,
              resolvedExplanation: msg.result.explanation,
            });
          }

          quizClearTimerRef.current = window.setTimeout(
            () => {
              setQuiz(null);
            },
            msg.result.isCorrect ? 1800 : 2800
          );
          break;
        }
        case 'race:finish': {
          clearQuizTimers();
          setQuiz(null);
          setCountdownState(null);
          engineRef.current?.applyOnlineFinish(msg.payload);
          const room = onlineRoomRef.current;
          const selfId = onlineSelfIdRef.current;
          const myStat = msg.payload.playerStats.find((s) => s.id === selfId);
          const standings = msg.payload.standings.map((s) => ({
            ...s,
            isPlayer: s.id === selfId,
          }));
          const myPos = myStat?.position ?? standings.find((s) => s.isPlayer)?.position ?? 1;
          const roomEnv = room
            ? (ENVIRONMENT_MAP[room.environmentId] ?? envRef.current)
            : envRef.current;
          const effectiveEnv = getEffectiveEnvironment(
            roomEnv,
            room?.gameMode ?? gameModeRef.current
          );
          const correctAnswers = myStat?.correctAnswers ?? statsRef.current.correctAnswers;
          const incorrectAnswers = myStat?.incorrectAnswers ?? statsRef.current.incorrectAnswers;
          const totalQ = correctAnswers + incorrectAnswers;
          const accuracy = totalQ > 0 ? correctAnswers / totalQ : 1;
          const timeRatio = msg.payload.elapsedSeconds / effectiveEnv.timeLimitSeconds;

          let rating: RaceSummary['rating'] = 'B';
          let ratingTitle = 'Online Finisher';
          if (!msg.payload.completed) {
            rating = 'C';
            ratingTitle = 'Time Expired';
          } else if (myPos === 1 && accuracy >= 0.75 && timeRatio < 0.78) {
            rating = 'S';
            ratingTitle = 'Online Champion';
          } else if (myPos === 1) {
            rating = 'A';
            ratingTitle = 'Online Winner';
          } else if (myPos === 2) {
            rating = 'A';
            ratingTitle = 'Runner-Up';
          }

          setRaceSummary({
            gameMode: room?.gameMode ?? gameModeRef.current,
            playerMode: 'online',
            grade: room?.grade ?? selectedGradeRef.current,
            difficulty: room?.difficulty ?? selectedDifficultyRef.current,
            completed: msg.payload.completed,
            finishTimeSeconds: msg.payload.elapsedSeconds,
            correctAnswers,
            incorrectAnswers,
            totalBoosts: myStat?.totalBoosts ?? statsRef.current.totalBoosts,
            topSpeedKmh: myStat?.topSpeedKmh ?? 0,
            obstaclesHit: myStat?.obstaclesHit ?? 0,
            obstaclesCleared: myStat?.obstaclesCleared ?? 0,
            position: myPos,
            totalRacers: standings.length,
            standings,
            club: clubRef.current,
            environment: roomEnv,
            rating,
            ratingTitle,
          });
          setScreen('finished');
          break;
        }
      }
    });

    client.connect();

    return () => {
      unsubStatus();
      unsubMsg();
      client.disconnect();
      onlineClientRef.current = null;
    };
  }, [buildOnlineProfile, clearCountdownTimers, clearQuizTimers, resetRaceSessionState, syncEngineInput]);

  // Sync player club/customization updates live while waiting in an online room
  useEffect(() => {
    const room = onlineRoomRef.current;
    if (
      room &&
      room.phase === 'waiting' &&
      playerModeRef.current === 'online'
    ) {
      onlineClientRef.current?.send({
        type: 'room:update_profile',
        profile: buildOnlineProfile(),
      });
    }
  }, [buildOnlineProfile, customization, selectedClub]);

  // Keyboard bindings (1P vs 2P Boat-Only split controls; W moves forward reliably)
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const code = e.code;

      if (screenRef.current === 'prerace') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          beginRaceFromPreRace();
          return;
        }
        if (code === 'Escape') {
          e.preventDefault();
          returnToMainMenu();
          return;
        }
      }

      if (screenRef.current === 'countdown') {
        if (code === 'Escape' && playerModeRef.current !== 'online') {
          e.preventDefault();
          clearCountdownTimers();
          setCountdownState(null);
          engineRef.current?.preparePreRace();
          setScreen('prerace');
          return;
        }
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (screenRef.current === 'racing' || screenRef.current === 'paused') {
          e.preventDefault();
          togglePause();
          return;
        }
      }

      const activeRacePhase =
        screenRef.current === 'racing' ||
        screenRef.current === 'countdown' ||
        screenRef.current === 'prerace';
      if (!activeRacePhase) return;

      const is2P = playerModeRef.current === '2p';

      if (!is2P) {
        // 1-Player Mode: WASD + Arrows + Space + 1-4 / Numpad1-4
        if (screenRef.current === 'racing' && quizRef.current?.status === 'answering') {
          if (code === 'Digit1' || code === 'Numpad1') handleAnswerForSlot(1, 0);
          if (code === 'Digit2' || code === 'Numpad2') handleAnswerForSlot(1, 1);
          if (code === 'Digit3' || code === 'Numpad3') handleAnswerForSlot(1, 2);
          if (code === 'Digit4' || code === 'Numpad4') handleAnswerForSlot(1, 3);
        }

        if (code === 'KeyW' || code === 'ArrowUp') {
          e.preventDefault();
          keyInputRef.current.accelerate = true;
        }
        if (code === 'KeyS' || code === 'ArrowDown') {
          e.preventDefault();
          keyInputRef.current.brake = true;
        }
        if (code === 'KeyA' || code === 'ArrowLeft') {
          e.preventDefault();
          keyInputRef.current.left = true;
        }
        if (code === 'KeyD' || code === 'ArrowRight') {
          e.preventDefault();
          keyInputRef.current.right = true;
        }
        if (code === 'Space' && screenRef.current !== 'prerace') {
          e.preventDefault();
          keyInputRef.current.jump = true;
        }
      } else {
        // 1v1 Boat-Only Split Controls (Zero conflict):
        // P1: W/S/A/D + Space + Digit1-4
        // P2: Arrow Keys + Slash/ShiftRight/Numpad0 + Digit7-0 or Numpad1-4
        if (screenRef.current === 'racing') {
          if (quizRef.current?.status === 'answering') {
            if (code === 'Digit1') handleAnswerForSlot(1, 0);
            if (code === 'Digit2') handleAnswerForSlot(1, 1);
            if (code === 'Digit3') handleAnswerForSlot(1, 2);
            if (code === 'Digit4') handleAnswerForSlot(1, 3);
          }
          if (quizP2Ref.current?.status === 'answering') {
            if (code === 'Digit7' || code === 'Numpad1') handleAnswerForSlot(2, 0);
            if (code === 'Digit8' || code === 'Numpad2') handleAnswerForSlot(2, 1);
            if (code === 'Digit9' || code === 'Numpad3') handleAnswerForSlot(2, 2);
            if (code === 'Digit0' || code === 'Numpad4') handleAnswerForSlot(2, 3);
          }
        }

        if (code === 'KeyW') {
          e.preventDefault();
          keyInputRef.current.accelerate = true;
        }
        if (code === 'KeyS') {
          e.preventDefault();
          keyInputRef.current.brake = true;
        }
        if (code === 'KeyA') {
          e.preventDefault();
          keyInputRef.current.left = true;
        }
        if (code === 'KeyD') {
          e.preventDefault();
          keyInputRef.current.right = true;
        }
        if (code === 'Space' && screenRef.current !== 'prerace') {
          e.preventDefault();
          keyInputRef.current.jump = true;
        }

        if (code === 'ArrowUp') {
          e.preventDefault();
          keyInputP2Ref.current.accelerate = true;
        }
        if (code === 'ArrowDown') {
          e.preventDefault();
          keyInputP2Ref.current.brake = true;
        }
        if (code === 'ArrowLeft') {
          e.preventDefault();
          keyInputP2Ref.current.left = true;
        }
        if (code === 'ArrowRight') {
          e.preventDefault();
          keyInputP2Ref.current.right = true;
        }
        if (
          (code === 'Slash' || code === 'ShiftRight' || code === 'Numpad0') &&
          screenRef.current !== 'prerace'
        ) {
          e.preventDefault();
          keyInputP2Ref.current.jump = true;
        }
      }

      syncEngineInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (playerModeRef.current !== '2p') {
        if (code === 'KeyW' || code === 'ArrowUp') keyInputRef.current.accelerate = false;
        if (code === 'KeyS' || code === 'ArrowDown') keyInputRef.current.brake = false;
        if (code === 'KeyA' || code === 'ArrowLeft') keyInputRef.current.left = false;
        if (code === 'KeyD' || code === 'ArrowRight') keyInputRef.current.right = false;
        if (code === 'Space') keyInputRef.current.jump = false;
      } else {
        if (code === 'KeyW') keyInputRef.current.accelerate = false;
        if (code === 'KeyS') keyInputRef.current.brake = false;
        if (code === 'KeyA') keyInputRef.current.left = false;
        if (code === 'KeyD') keyInputRef.current.right = false;
        if (code === 'Space') keyInputRef.current.jump = false;

        if (code === 'ArrowUp') keyInputP2Ref.current.accelerate = false;
        if (code === 'ArrowDown') keyInputP2Ref.current.brake = false;
        if (code === 'ArrowLeft') keyInputP2Ref.current.left = false;
        if (code === 'ArrowRight') keyInputP2Ref.current.right = false;
        if (code === 'Slash' || code === 'ShiftRight' || code === 'Numpad0') {
          keyInputP2Ref.current.jump = false;
        }
      }
      syncEngineInput();
    };

    const onWindowBlur = () => {
      const blank: InputState = {
        accelerate: false,
        brake: false,
        jump: false,
        left: false,
        right: false,
      };
      keyInputRef.current = { ...blank };
      keyInputP2Ref.current = { ...blank };
      syncEngineInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    beginRaceFromPreRace,
    clearCountdownTimers,
    handleAnswerForSlot,
    returnToMainMenu,
    syncEngineInput,
    togglePause,
  ]);

  const handleTouchInputChange = useCallback(
    (patch: Partial<InputState>) => {
      touchInputRef.current = { ...touchInputRef.current, ...patch };
      syncEngineInput();
    },
    [syncEngineInput]
  );

  const handleTouchInputChangeP2 = useCallback(
    (patch: Partial<InputState>) => {
      touchInputP2Ref.current = { ...touchInputP2Ref.current, ...patch };
      syncEngineInput();
    },
    [syncEngineInput]
  );

  const handleSelectClubForActiveSlot = useCallback(
    (club: FootballClub) => {
      soundEngine.playClick();
      if (playerModeRef.current === '2p' && activeEditSlot === 2) {
        hasManualClubChoiceP2Ref.current = true;
        setSelectedClubP2(club);
        setCustomizationP2((prev) =>
          prev.useClubColors
            ? {
                ...prev,
                jerseyPrimary: club.primaryColor,
                jerseySecondary: club.secondaryColor,
                jerseyAccent: club.accentColor,
                jerseyPattern: club.pattern,
              }
            : prev
        );
      } else {
        hasManualClubChoiceRef.current = true;
        setSelectedClub(club);
        setCustomization((prev) =>
          prev.useClubColors
            ? {
                ...prev,
                jerseyPrimary: club.primaryColor,
                jerseySecondary: club.secondaryColor,
                jerseyAccent: club.accentColor,
                jerseyPattern: club.pattern,
              }
            : prev
        );
      }
    },
    [activeEditSlot]
  );

  const handleEquipUnlockedClub = useCallback((club: FootballClub) => {
    soundEngine.playClick();
    hasManualClubChoiceRef.current = true;
    setSelectedClub(club);
    setCustomization((prev) => ({
      ...prev,
      useClubColors: true,
      jerseyPrimary: club.primaryColor,
      jerseySecondary: club.secondaryColor,
      jerseyAccent: club.accentColor,
      jerseyPattern: club.pattern,
    }));
    setRaceSummary((prev) => (prev ? { ...prev, club } : prev));
  }, []);

  const handleSelectEnv = useCallback((env: EnvironmentConfig) => {
    soundEngine.playClick();
    setSelectedEnv(env);
    engineRef.current?.loadEnvironment(env);
  }, []);

  const handleSelectGameMode = useCallback(
    (nextMode: GameMode) => {
      soundEngine.playClick();
      gameModeRef.current = nextMode;
      setGameMode(nextMode);
      applyAutoClubTeamsForMode(nextMode);

      if (nextMode === 'speedboat') {
        // Boat mode is strictly 1v1 (2P No AI) on Open Ocean
        if (playerModeRef.current !== '2p') {
          playerModeRef.current = '2p';
          setPlayerMode('2p');
          engineRef.current?.setPlayerMode('2p');
        }
        const oceanEnv = ENVIRONMENT_MAP.ocean ?? envRef.current;
        envRef.current = oceanEnv;
        setSelectedEnv(oceanEnv);
        engineRef.current?.setGameMode('speedboat', oceanEnv);
      } else {
        // Cycling and F1 run in 1P vs AI mode
        if (playerModeRef.current !== '1p') {
          playerModeRef.current = '1p';
          setPlayerMode('1p');
          setActiveEditSlot(1);
          engineRef.current?.setPlayerMode('1p');
        }
        const nextEnv =
          envRef.current.id === 'ocean' ? (ENVIRONMENT_MAP.city ?? DEFAULT_ENV) : envRef.current;
        envRef.current = nextEnv;
        setSelectedEnv(nextEnv);
        engineRef.current?.setGameMode(nextMode, nextEnv);
      }
    },
    [applyAutoClubTeamsForMode]
  );

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    setAudioSettings((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Dedicated WebGL 3D Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Main Menu */}
      {screen === 'menu' && (
        <MainMenu
          gameMode={gameMode}
          playerMode={playerMode}
          selectedClub={selectedClub}
          p2Club={selectedClubP2}
          selectedEnv={selectedEnv}
          audioSettings={audioSettings}
          onlinePlayersCount={onlinePlayersCount}
          onSelectGameMode={handleSelectGameMode}
          onSelectPlayerMode={handleSelectPlayerMode}
          onStartRace={openPreRace}
          onOpenOnlineLobby={openOnlineLobby}
          onNavigate={(next) => {
            soundEngine.playClick();
            returnScreenAfterModalRef.current = 'menu';
            setScreen(next);
          }}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Online Multiplayer Lobby & Room Lounge */}
      {screen === 'online' && (
        <OnlineLobbyModal
          connectionStatus={connectionStatus}
          onlinePlayersCount={onlinePlayersCount}
          publicRooms={publicRooms}
          room={onlineRoom}
          selfId={onlineSelfId}
          errorMessage={onlineError}
          playerName={customization.playerName}
          selectedClub={selectedClub}
          gameMode={gameMode}
          selectedEnv={selectedEnv}
          selectedGrade={selectedGrade}
          selectedDifficulty={selectedDifficulty}
          initialRoomCode={pendingUrlRoomCode ?? ''}
          onDismissError={() => setOnlineError(null)}
          onPlayerNameChange={(name) =>
            setCustomization((prev) => ({
              ...prev,
              playerName: name,
            }))
          }
          onQuickMatch={(preferredMode) => {
            soundEngine.playClick();
            setOnlineError(null);
            onlineClientRef.current?.send({
              type: 'room:quickmatch',
              profile: buildOnlineProfile(),
              preferredMode,
            });
          }}
          onCreateRoom={(options) => {
            soundEngine.playClick();
            setOnlineError(null);
            onlineClientRef.current?.send({
              type: 'room:create',
              profile: buildOnlineProfile(),
              isPublic: options.isPublic,
              gameMode: options.gameMode,
              environmentId: options.environmentId,
              grade: options.grade,
              difficulty: options.difficulty,
            });
          }}
          onJoinRoom={(roomCode) => {
            soundEngine.playClick();
            setOnlineError(null);
            onlineClientRef.current?.send({
              type: 'room:join',
              roomCode,
              profile: buildOnlineProfile(),
            });
          }}
          onRefreshRooms={() => {
            soundEngine.playClick();
            onlineClientRef.current?.send({ type: 'lobby:list' });
          }}
          onLeaveRoom={() => {
            soundEngine.playClick();
            onlineClientRef.current?.send({ type: 'room:leave' });
          }}
          onUpdateSettings={(patch) => {
            soundEngine.playClick();
            onlineClientRef.current?.send({
              type: 'room:update_settings',
              ...patch,
            });
          }}
          onSetReady={(ready) => {
            soundEngine.playClick();
            onlineClientRef.current?.send({
              type: 'room:set_ready',
              ready,
            });
          }}
          onStartMatch={() => {
            soundEngine.playClick();
            soundEngine.unlock();
            onlineClientRef.current?.send({ type: 'room:start' });
          }}
          onNavigate={(next) => {
            soundEngine.playClick();
            returnScreenAfterModalRef.current = 'online';
            setScreen(next);
          }}
          onClose={() => {
            soundEngine.playClick();
            returnScreenAfterModalRef.current = 'menu';
            if (playerModeRef.current === 'online') {
              playerModeRef.current = '1p';
              setPlayerMode('1p');
              engineRef.current?.setPlayerMode('1p');
            }
            setScreen('menu');
          }}
        />
      )}

      {/* Football Club & F1 Team Selection */}
      {screen === 'clubs' && (
        <ClubSelectionModal
          gameMode={gameMode}
          playerMode={playerMode}
          activePlayerSlot={activeEditSlot}
          onChangePlayerSlot={(slot) => {
            soundEngine.playClick();
            setActiveEditSlot(slot);
          }}
          selectedClub={playerMode === '2p' && activeEditSlot === 2 ? selectedClubP2 : selectedClub}
          unlockedClubIds={unlockedClubIds}
          winCount={winCount}
          onSelectClub={handleSelectClubForActiveSlot}
          onClose={() => {
            soundEngine.playClick();
            setScreen(returnScreenAfterModalRef.current);
          }}
        />
      )}

      {/* Bicycle / F1 Car & Racer Customization */}
      {screen === 'customize' && (
        <CustomizeModal
          gameMode={gameMode}
          playerMode={playerMode}
          activeSlot={activeEditSlot}
          onChangeSlot={(slot) => {
            soundEngine.playClick();
            setActiveEditSlot(slot);
          }}
          customization={
            playerMode === '2p' && activeEditSlot === 2 ? customizationP2 : customization
          }
          selectedClub={playerMode === '2p' && activeEditSlot === 2 ? selectedClubP2 : selectedClub}
          onChange={
            playerMode === '2p' && activeEditSlot === 2 ? setCustomizationP2 : setCustomization
          }
          onClose={() => {
            soundEngine.playClick();
            setScreen(returnScreenAfterModalRef.current);
          }}
        />
      )}

      {/* Racing Environment Selection */}
      {screen === 'environment' && (
        <EnvironmentModal
          gameMode={gameMode}
          selectedEnv={selectedEnv}
          onSelectEnv={handleSelectEnv}
          onClose={() => {
            soundEngine.playClick();
            setScreen('menu');
          }}
        />
      )}

      {/* How To Play */}
      {screen === 'howto' && (
        <HowToPlayModal
          gameMode={gameMode}
          onClose={() => {
            soundEngine.playClick();
            setScreen('menu');
          }}
        />
      )}

      {/* Game & Audio Settings (includes Graphics & 2P No AI setting) */}
      {screen === 'settings' && (
        <SettingsModal
          settings={audioSettings}
          playerMode={playerMode}
          graphicsQuality={graphicsQuality}
          onChange={setAudioSettings}
          onPlayerModeChange={handleSelectPlayerMode}
          onOpenOnlineLobby={openOnlineLobby}
          onGraphicsQualityChange={(nextQuality) => {
            soundEngine.playClick();
            setGraphicsQuality(nextQuality);
          }}
          onClose={() => {
            soundEngine.playClick();
            setScreen('menu');
          }}
        />
      )}

      {/* Pre-Race Briefing Message, Grade & Difficulty Selection */}
      {screen === 'prerace' && (
        <PreRaceOverlay
          gameMode={gameMode}
          playerMode={playerMode}
          club={selectedClub}
          p2Club={selectedClubP2}
          environment={selectedEnv}
          selectedGrade={selectedGrade}
          selectedDifficulty={selectedDifficulty}
          isBayernLocked={!unlockedClubIds.includes('bayern-munich')}
          winCount={winCount}
          onSelectPlayerMode={handleSelectPlayerMode}
          onSelectGrade={handleSelectGrade}
          onSelectDifficulty={handleSelectDifficulty}
          onStartRace={beginRaceFromPreRace}
          onBackToMenu={returnToMainMenu}
        />
      )}

      {/* Pre-Race Starting Grid Countdown (F1 5-Red-Lights / 1v1 Boat & Cycling 3-2-1) */}
      {screen === 'countdown' && countdownState && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-start justify-center pt-10 sm:pt-14">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/88 px-7 py-5 shadow-2xl">
            {gameMode === 'f1' ? (
              <>
                <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  FIA Starting Gantry · {selectedEnv.name}
                  {playerMode === 'online' && onlineRoom
                    ? ` · ONLINE ${onlineRoom.roomCode}`
                    : playerMode === '2p'
                      ? ' · 2P NO AI'
                      : ''}
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-900 px-5 py-3">
                  {[1, 2, 3, 4, 5].map((pod) => {
                    const isLit = pod <= countdownState.lightsLit;
                    return (
                      <div
                        key={pod}
                        className={`h-8 w-8 rounded-full border-2 transition-all duration-100 sm:h-10 sm:w-10 ${
                          isLit
                            ? 'border-rose-300 bg-rose-500 shadow-[0_0_22px_rgba(244,63,94,0.95)]'
                            : 'border-slate-700 bg-slate-950'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="font-display text-sm font-bold tracking-wider text-rose-300">
                  {countdownState.label}
                </div>
                <div className="text-[11px] text-slate-400">
                  {playerMode === '2p'
                    ? 'P1 hold W · P2 hold Arrow Up to launch · Esc to cancel'
                    : playerMode === 'online'
                      ? 'Hold W / Arrow Up to launch on Lights Out!'
                      : 'Hold W / Arrow Up to launch on Lights Out · Esc to cancel'}
                </div>
              </>
            ) : (
              <>
                <div
                  className={`text-[11px] font-bold uppercase tracking-[0.2em] ${
                    gameMode === 'speedboat' ? 'text-cyan-300' : 'text-amber-400'
                  }`}
                >
                  {playerMode === 'online' && onlineRoom
                    ? `Online Match · Room ${onlineRoom.roomCode} · ${selectedEnv.name}`
                    : gameMode === 'speedboat'
                      ? `1v1 Boat Only Regatta · ${selectedEnv.name} · 400 KM/H`
                      : `Starting Line · ${selectedEnv.name}${playerMode === '2p' ? ' · 2P NO AI' : ''}`}
                </div>
                <div className="font-display font-mono-tabular text-6xl font-bold leading-none text-white sm:text-7xl">
                  {countdownState.label}
                </div>
                <div className="text-[11px] text-slate-400">
                  {playerMode === 'online'
                    ? 'Hold W / Arrow Up to launch! Server race starting now.'
                    : gameMode === 'speedboat'
                      ? 'P1 hold W · P2 hold Arrow Up to launch · Esc to cancel'
                      : playerMode === '2p'
                        ? 'P1 hold W · P2 hold Arrow Up to sprint · Esc to cancel'
                        : 'Hold W / Arrow Up to sprint off the line · Esc to cancel'}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Active Race & Pause HUD */}
      {(screen === 'racing' || screen === 'paused') && (
        <RaceHUD
          gameMode={gameMode}
          telemetry={telemetry}
          club={selectedClub}
          p2Club={selectedClubP2}
          environment={selectedEnv}
          quiz={quiz}
          quizP2={quizP2}
          isPaused={screen === 'paused'}
          onlineRoomCode={onlineRoom?.roomCode ?? null}
          audioSettings={audioSettings}
          showTouchControls={showTouchControls}
          onToggleTouchControls={() => {
            soundEngine.playClick();
            setShowTouchControls((v) => !v);
          }}
          onToggleMute={handleToggleMute}
          onPauseToggle={togglePause}
          onRestart={openPreRace}
          onMainMenu={returnToMainMenu}
          onAnswerQuestion={handleAnswerQuestion}
          onAnswerQuestionP2={handleAnswerQuestionP2}
          onTouchInputChange={handleTouchInputChange}
          onTouchInputChangeP2={handleTouchInputChangeP2}
        />
      )}

      {/* Finish Line Screen */}
      {screen === 'finished' && raceSummary && (
        <FinishScreen
          summary={raceSummary}
          isBayernLocked={!unlockedClubIds.includes('bayern-munich')}
          isUnlockedClubEquipped={
            Boolean(raceSummary.unlockedClub && selectedClub.id === raceSummary.unlockedClub.id)
          }
          isOnlineRoomHost={Boolean(onlineRoom && onlineSelfId && onlineRoom.hostId === onlineSelfId)}
          onlineRoomCode={onlineRoom?.roomCode ?? null}
          onEquipUnlockedClub={handleEquipUnlockedClub}
          onPlayAgain={() => {
            if (raceSummary.playerMode === 'online') {
              soundEngine.playClick();
              const isHost = Boolean(
                onlineRoom && onlineSelfId && onlineRoom.hostId === onlineSelfId
              );
              if (isHost) {
                onlineClientRef.current?.send({ type: 'room:rematch' });
              } else {
                setRaceSummary(null);
                engineRef.current?.setMode('showcase');
                setScreen('online');
              }
              return;
            }
            openPreRace();
          }}
          onMainMenu={returnToMainMenu}
        />
      )}
    </div>
  );
}

