import { EnvironmentConfig, GameMode } from '../types/game';

export const F1_LENGTH_MULTIPLIER = 5.5;
export const F1_TIME_MULTIPLIER = 1.1;
export const SPEEDBOAT_LENGTH_MULTIPLIER = 5.7;
export const SPEEDBOAT_TIME_MULTIPLIER = 1.1;

export function getEffectiveEnvironment(
  env: EnvironmentConfig,
  gameMode: GameMode
): EnvironmentConfig {
  if (gameMode === 'f1') {
    return {
      ...env,
      trackLengthMeters: Math.round(env.trackLengthMeters * F1_LENGTH_MULTIPLIER),
      timeLimitSeconds: Math.round(env.timeLimitSeconds * F1_TIME_MULTIPLIER),
    };
  }
  if (gameMode === 'speedboat') {
    return {
      ...env,
      trackLengthMeters: Math.round(env.trackLengthMeters * SPEEDBOAT_LENGTH_MULTIPLIER),
      timeLimitSeconds: Math.round(env.timeLimitSeconds * SPEEDBOAT_TIME_MULTIPLIER),
    };
  }
  return env;
}

export const ENVIRONMENTS: EnvironmentConfig[] = [
  {
    id: 'city',
    name: 'City Race',
    subtitle: 'Metropolitan Grand Prix',
    description:
      'Traffic-free downtown asphalt avenue framed by glass high-rises, streetlamps, trees, and urban racing barriers.',
    trackLengthMeters: 1200,
    timeLimitSeconds: 135,
    skyColor: '#48b6f7',
    fogColor: '#98dbff',
    fogDensity: 0.0028,
    sunColor: '#fff9ea',
    sunIntensity: 1.95,
    hemiSkyColor: '#bce6ff',
    hemiGroundColor: '#5b6678',
    elevationGain: '+28 m',
    roadDifficulty: 'Smooth',
    accentHex: '#38bdf8',
  },
  {
    id: 'mountain',
    name: 'Mountain Race',
    subtitle: 'Alpine Summit Climb',
    description:
      'Sweeping high-altitude switchbacks, steep climbs, rocky granite peaks, and crisp alpine air.',
    trackLengthMeters: 1250,
    timeLimitSeconds: 150,
    skyColor: '#4aa8f0',
    fogColor: '#b3defa',
    fogDensity: 0.0026,
    sunColor: '#fffaf0',
    sunIntensity: 2.05,
    hemiSkyColor: '#c4e6ff',
    hemiGroundColor: '#667861',
    elevationGain: '+112 m',
    roadDifficulty: 'Climbing',
    accentHex: '#f59e0b',
  },
  {
    id: 'forest',
    name: 'Forest Race',
    subtitle: 'Pine Canopy Trail',
    description:
      'Winding woodland highway bordered by towering conifers, dappled golden light, and timber guardrails.',
    trackLengthMeters: 1200,
    timeLimitSeconds: 140,
    skyColor: '#5ec7e6',
    fogColor: '#b0ead6',
    fogDensity: 0.0032,
    sunColor: '#fff5d6',
    sunIntensity: 1.9,
    hemiSkyColor: '#c8f0dd',
    hemiGroundColor: '#3d6941',
    elevationGain: '+54 m',
    roadDifficulty: 'Technical',
    accentHex: '#10b981',
  },
  {
    id: 'countryside',
    name: 'Countryside Race',
    subtitle: 'Golden Valley Tour',
    description:
      'Rolling emerald meadows, rustic wooden fences, sunlit barns, and fast scenic sweepers.',
    trackLengthMeters: 1200,
    timeLimitSeconds: 135,
    skyColor: '#4ec0f7',
    fogColor: '#bfe8ff',
    fogDensity: 0.0025,
    sunColor: '#fff3cf',
    sunIntensity: 2.0,
    hemiSkyColor: '#c7ecff',
    hemiGroundColor: '#578742',
    elevationGain: '+42 m',
    roadDifficulty: 'Smooth',
    accentHex: '#84cc16',
  },
  {
    id: 'stadium',
    name: 'Stadium Race',
    subtitle: 'Championship Velodrome',
    description:
      'Floodlit championship circuit surrounded by tiered grandstands, cheering spectators, and pro racing curbs.',
    trackLengthMeters: 1150,
    timeLimitSeconds: 130,
    skyColor: '#2d4b82',
    fogColor: '#3f5f99',
    fogDensity: 0.0026,
    sunColor: '#f5f9ff',
    sunIntensity: 2.1,
    hemiSkyColor: '#9ec4ff',
    hemiGroundColor: '#3b4a61',
    elevationGain: '+14 m',
    roadDifficulty: 'Technical',
    accentHex: '#fb7185',
  },
  {
    id: 'desert',
    name: 'Desert Canyon',
    subtitle: 'Red Rock Canyon Run',
    description:
      'Sun-baked sandstone mesas, saguaro silhouettes, and fast sweeping canyon bends under golden-hour skies.',
    trackLengthMeters: 1300,
    timeLimitSeconds: 145,
    skyColor: '#f0a267',
    fogColor: '#f7c99e',
    fogDensity: 0.0026,
    sunColor: '#ffe7bd',
    sunIntensity: 2.15,
    hemiSkyColor: '#ffd9b3',
    hemiGroundColor: '#9e623a',
    elevationGain: '+64 m',
    roadDifficulty: 'Technical',
    accentHex: '#fb923c',
  },
  {
    id: 'coastal',
    name: 'Coastal Highway',
    subtitle: 'Pacific Ocean Cliffs',
    description:
      'Breezy oceanfront highway lined with swaying palm trees, limestone bluffs, and sparkling turquoise surf.',
    trackLengthMeters: 1280,
    timeLimitSeconds: 140,
    skyColor: '#38bdf8',
    fogColor: '#a6e3ff',
    fogDensity: 0.0024,
    sunColor: '#fffbeb',
    sunIntensity: 2.05,
    hemiSkyColor: '#bae8ff',
    hemiGroundColor: '#5c8566',
    elevationGain: '+46 m',
    roadDifficulty: 'Smooth',
    accentHex: '#06b6d4',
  },
  {
    id: 'snow',
    name: 'Snowy Glacier',
    subtitle: 'Glacier Pass Summit',
    description:
      'High-altitude winter pass winding past frost-capped spruce groves, snowdrifts, and towering icy peaks.',
    trackLengthMeters: 1250,
    timeLimitSeconds: 150,
    skyColor: '#75c4f5',
    fogColor: '#d4ecfc',
    fogDensity: 0.003,
    sunColor: '#ffffff',
    sunIntensity: 2.0,
    hemiSkyColor: '#e0f2ff',
    hemiGroundColor: '#7d9ab8',
    elevationGain: '+96 m',
    roadDifficulty: 'Climbing',
    accentHex: '#38bdf8',
  },
  {
    id: 'night',
    name: 'Neon Harbor',
    subtitle: 'Midnight Bay Circuit',
    description:
      'Illuminated waterfront expressway framed by glowing harbor towers, streetlamps, and calm night bay waters.',
    trackLengthMeters: 1350,
    timeLimitSeconds: 145,
    skyColor: '#1b2b4d',
    fogColor: '#253963',
    fogDensity: 0.0028,
    sunColor: '#e0ecff',
    sunIntensity: 1.75,
    hemiSkyColor: '#7ca3e6',
    hemiGroundColor: '#293952',
    elevationGain: '+34 m',
    roadDifficulty: 'Technical',
    accentHex: '#a78bfa',
  },
  {
    id: 'ocean',
    name: 'Open Ocean',
    subtitle: 'Pacific Offshore Regatta',
    description:
      'Sparkling turquoise open-ocean course framed by tropical volcanic islands, lighthouses, spectator yachts, and floating race buoys.',
    trackLengthMeters: 1280,
    timeLimitSeconds: 145,
    skyColor: '#2fb8fa',
    fogColor: '#9be4ff',
    fogDensity: 0.0021,
    sunColor: '#fffbeb',
    sunIntensity: 2.1,
    hemiSkyColor: '#c4efff',
    hemiGroundColor: '#0284c7',
    elevationGain: 'Ocean Swell',
    roadDifficulty: 'Choppy',
    accentHex: '#06b6d4',
  },
];

export const ENVIRONMENT_MAP: Record<EnvironmentConfig['id'], EnvironmentConfig> = {
  city: ENVIRONMENTS[0],
  mountain: ENVIRONMENTS[1],
  forest: ENVIRONMENTS[2],
  countryside: ENVIRONMENTS[3],
  stadium: ENVIRONMENTS[4],
  desert: ENVIRONMENTS[5],
  coastal: ENVIRONMENTS[6],
  snow: ENVIRONMENTS[7],
  night: ENVIRONMENTS[8],
  ocean: ENVIRONMENTS[9],
};
