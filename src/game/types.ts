export type GameMode = 'title' | 'playing' | 'paused' | 'results' | 'gameover';

export type TempState = 'cold' | 'perfect' | 'burnt';

export type DeliveryRating = 'S' | 'A' | 'B' | 'C' | 'F';

export type DistrictTheme = 'sunset' | 'midtown' | 'windward' | 'foundry' | 'penthouse';

export type DroneType = 'patrol_h' | 'patrol_v' | 'seeker';

export type PropKind = 'neon_sign' | 'billboard' | 'vent' | 'water_tower' | 'awning' | 'restaurant';

export interface Vec2 {
  x: number;
  y: number;
}

export interface CourierState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Lean angle in radians (positive tilts forward/right). */
  angle: number;
  facing: 1 | -1;
  /** Continuous flame intensity 0..1 driven by hold duration & thrust taps. */
  thrustPower: number;
  thrustActive: boolean;
  /** Seconds thrust has been continuously held. */
  thrustHoldTime: number;
  health: number;
  maxHealth: number;
  /** Remaining invulnerability/flash timer after courier hit. */
  hitCooldown: number;
  /** Remaining brief stun timer from electric/heavy hits. */
  stunTimer: number;
  /** Hit flash visual timer (white flash). */
  flashTimer: number;
  grounded: boolean;
  coyoteTimer: number;
  /** Squash/stretch visual scale. */
  scaleX: number;
  scaleY: number;
  /** Soft scarf trail points for personality. */
  scarfPhase: number;
  /** Last landing vertical speed for dust & scoring. */
  lastLandingVy: number;
}

export interface PizzaState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Visual swing angle in radians. */
  angle: number;
  angularVel: number;
  /** 0..100 heat scale. */
  temperature: number;
  tempState: TempState;
  /** 0..100 condition (100 = pristine). */
  condition: number;
  /** Visual trailing bar for condition damage drain. */
  conditionGhost: number;
  /** Whether the pizza box is currently inside the jetpack exhaust heat zone. */
  inHeatZone: boolean;
  /** 0..1 intensity of exhaust heat currently hitting the pizza. */
  heatExposure: number;
  /** Cumulative seconds spent in perfect zone during this delivery. */
  perfectZoneTime: number;
  /** Whether the pizza has been burnt at any point (char marks persist). */
  burnAmount: number;
  /** Remaining collision cooldown for pizza impacts. */
  hitCooldown: number;
  flashTimer: number;
  /** Seconds of continuous rope tension for visual sheen. */
  ropeTension: number;
  /** Brief celebration pop timer when entering PERFECT zone. */
  perfectPopTimer: number;
  /** Remaining cooldown for emitting hot warning sound. */
  burnWarnTimer: number;
}

export interface BuildingProp {
  kind: PropKind;
  offsetX: number;
  width: number;
  height: number;
  color: string;
  accent: string;
  label?: string;
}

export interface Building {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  trimColor: string;
  windowColor: string;
  windowSeed: number;
  hasPad?: boolean;
  isStart?: boolean;
  isDestination?: boolean;
  props: BuildingProp[];
}

export interface AntennaHazard {
  id: number;
  x: number;
  baseY: number;
  height: number;
  radius: number;
  blinkOffset: number;
  hitActive?: boolean;
}

export interface PowerLineHazard {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  sag: number;
  phase: number;
}

export interface WindZone {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  forceX: number;
  forceY: number;
  phase: number;
}

export interface Drone {
  id: number;
  type: DroneType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  homeX: number;
  homeY: number;
  range: number;
  speed: number;
  radius: number;
  phase: number;
  facing: 1 | -1;
  /** Seeker AI state: idle -> telegraph -> lunge -> recover */
  aiState: 'patrol' | 'telegraph' | 'lunge' | 'recover';
  aiTimer: number;
  targetX: number;
  targetY: number;
  hitCooldown: number;
  flashTimer: number;
}

export interface LandingPad {
  x: number;
  y: number;
  width: number;
  customerName: string;
  restaurantName: string;
  signColor: string;
}

export interface BonusObjective {
  id: string;
  label: string;
  met: boolean;
}

export interface StageConfig {
  index: number;
  id: string;
  title: string;
  subtitle: string;
  district: DistrictTheme;
  isTutorial?: boolean;
  length: number;
  timeLimit: number;
  /** Target PERFECT temperature range [min, max] within 0..100. */
  targetTempMin: number;
  targetTempMax: number;
  /** Cooling rate in degrees per second when not heated. */
  coolingRate: number;
  /** Starting pizza temperature. */
  startTemp: number;
  /** Bonus objective text. */
  bonusLabel: string;
  bonusCheck: (summary: DeliveryMetrics) => boolean;
  customerName: string;
  restaurantName: string;
}

export interface StageData {
  config: StageConfig;
  spawnX: number;
  spawnY: number;
  startPad: LandingPad;
  destinationPad: LandingPad;
  buildings: Building[];
  antennas: AntennaHazard[];
  powerLines: PowerLineHazard[];
  windZones: WindZone[];
  drones: Drone[];
  killY: number;
  ceilingY: number;
}

export interface DeliveryMetrics {
  elapsedTime: number;
  timeLimit: number;
  finalTemp: number;
  tempState: TempState;
  targetTempMin: number;
  targetTempMax: number;
  pizzaCondition: number;
  courierHealth: number;
  courierMaxHealth: number;
  safeLanding: boolean;
  perfectZoneTime: number;
  hitsTaken: number;
  wasEverBurnt: boolean;
}

export interface DeliveryResult {
  stageIndex: number;
  stageTitle: string;
  rating: DeliveryRating;
  totalScore: number;
  tempScore: number;
  conditionScore: number;
  timeBonus: number;
  landingBonus: number;
  objectiveBonus: number;
  bonusLabel: string;
  bonusMet: boolean;
  customerName: string;
  customerMessage: string;
  isNewBest: boolean;
  metrics: DeliveryMetrics;
}

export interface GameOverInfo {
  reason: string;
  detail: string;
  stageIndex: number;
  stageTitle: string;
  score: number;
  bestScore: number;
  distancePct: number;
  elapsedTime: number;
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  thrust: boolean;
  thrustJustPressed: boolean;
}

export interface TutorialStep {
  id: string;
  title: string;
  instruction: string;
  done: boolean;
}

export interface HudSnapshot {
  mode: GameMode;
  stageIndex: number;
  stageTitle: string;
  stageSubtitle: string;
  isTutorial: boolean;
  deliveryNumber: number;
  totalStages: number;
  distanceMeters: number;
  totalDistanceMeters: number;
  progressPct: number;
  timeRemaining: number;
  timeLimit: number;
  temperature: number;
  tempState: TempState;
  targetTempMin: number;
  targetTempMax: number;
  inHeatZone: boolean;
  pizzaCondition: number;
  pizzaConditionGhost: number;
  courierHealth: number;
  courierMaxHealth: number;
  score: number;
  bestScore: number;
  bonusLabel: string;
  bonusMet: boolean;
  muted: boolean;
  inWindZone: boolean;
  mouseThrust: boolean;
  tutorialStep: TutorialStep | null;
  tutorialStepIndex: number;
  tutorialStepCount: number;
  statusBanner: string | null;
}

export interface StageRecord {
  bestScore: number;
  bestRating: DeliveryRating;
  completed: boolean;
}

export interface SaveData {
  highScore: number;
  highestUnlockedStage: number;
  soundMuted: boolean;
  stages: Record<number, StageRecord>;
}

export const PHYSICS_CONSTANTS = {
  GRAVITY: 540,
  THRUST_ACCEL: 1090,
  BURST_IMPULSE: 145,
  HORIZ_ACCEL: 740,
  AIR_DRAG_X: 1.7,
  GROUND_DRAG_X: 7.0,
  AIR_DRAG_Y: 0.42,
  MAX_VX: 360,
  MAX_VY_UP: -460,
  MAX_VY_DOWN: 560,
  COURIER_HALF_W: 16,
  COURIER_HALF_H: 22,
  ROPE_LENGTH: 78,
  ROPE_MAX_STRETCH: 108,
  PIZZA_HALF_W: 22,
  PIZZA_HALF_H: 10,
  PIZZA_RADIUS: 16,
  PIZZA_GRAVITY: 660,
  PIZZA_DAMPING: 0.992,
  /** Exhaust nozzle relative to courier center before rotation. */
  NOZZLE_OFFSET_X: -6,
  NOZZLE_OFFSET_Y: 20,
  /** Flame max length at thrustPower = 1. */
  FLAME_MIN_LEN: 34,
  FLAME_MAX_LEN: 142,
  /** Cold < 38, Perfect 38..74 (stage narrows target visually), Burnt > 74 */
  DEFAULT_TEMP_COLD_MAX: 38,
  DEFAULT_TEMP_BURNT_MIN: 74,
  BASE_HEAT_RATE: 34,
  HIT_COOLDOWN_COURIER: 1.05,
  HIT_COOLDOWN_PIZZA: 0.55,
  SAFE_LANDING_MAX_VY: 265,
  PIXELS_PER_METER: 18,
} as const;
