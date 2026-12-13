export type CarOrigin = 'iranian' | 'foreign';

export type BodyStyle =
  | 'sedan'
  | 'hatchback'
  | 'crossover'
  | 'pickup'
  | 'supercar'
  | 'muscle'
  | 'coupe';

export type EngineSoundProfile =
  | 'inline4_economy'
  | 'inline4_sport'
  | 'turbo4'
  | 'v6_muscle'
  | 'v8_amg'
  | 'v10_huracan'
  | 'v12_lambo';

export type RimStyle = 'stock' | 'sport5' | 'mesh' | 'deepDish';

export type GameMode =
  | 'free_roam'
  | 'street_race'
  | 'drift'
  | 'drag'
  | 'parking'
  | 'time_trial'
  | 'career';

export type CameraMode = 'chase' | 'far' | 'hood' | 'cockpit';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type WeatherType = 'clear' | 'rain' | 'snow';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface CarSpec {
  id: string;
  nameFa: string;
  nameEn: string;
  brandFa: string;
  origin: CarOrigin;
  bodyStyle: BodyStyle;
  price: number; // In Toman (thousands or millions)
  defaultColor: string;
  plateCode: string;
  soundProfile: EngineSoundProfile;
  // Dimensions in meters
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelBase: number;
  groundClearance: number;
  // Physics stats
  maxSpeedKmh: number;
  acceleration: number; // m/s^2 base
  braking: number;
  handling: number; // 1-10
  driftFactor: number; // 0.3 - 0.95
  massKg: number;
  hasSpoiler?: boolean;
  hasRoofRack?: boolean;
  isTruckBed?: boolean;
  descriptionFa: string;
}

export interface CarCustomization {
  paintColor: string;
  rimStyle: RimStyle;
  rimColor: string;
  engineLevel: number; // 1..3
  brakeLevel: number; // 1..3
  turboLevel: number; // 1..3
  dirtLevel: number; // 0..1
  damageLevel: number; // 0..1
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  targetFps: 30 | 60;
  abs: boolean;
  tractionControl: boolean;
  transmission: 'auto' | 'manual';
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  soundEnabled: boolean;
  touchControlsVisible: boolean;
}

export interface PlayerSaveData {
  playerName: string;
  money: number;
  xp: number;
  level: number;
  ownedCars: string[];
  selectedCarId: string;
  customizations: Record<string, CarCustomization>;
  stats: {
    totalDistanceKm: number;
    bestDriftScore: number;
    racesWon: number;
    missionsCompleted: number;
  };
  settings: GameSettings;
}

export interface LiveTelemetry {
  speedKmh: number;
  rpm: number; // 800..8500
  gear: number; // -1 = R, 0 = N, 1..6
  fuel: number; // 0..100
  health: number; // 0..100
  dirt: number; // 0..100
  driftScore: number;
  currentDriftCombo: number;
  isDrifting: boolean;
  absActive: boolean;
  tcActive: boolean;
  headlightsOn: boolean;
  doorsOpen: boolean;
  hoodOpen: boolean;
  cameraMode: CameraMode;
  posX: number;
  posZ: number;
  heading: number;
  zoneName: string;
  nearbyFacility: 'gas' | 'wash' | 'repair' | 'showroom' | null;
  modeStatus: {
    mode: GameMode;
    active: boolean;
    title: string;
    objective: string;
    progress: number;
    target: number;
    timerSec: number;
    finished: boolean;
    rewardEarned: number;
  };
}
