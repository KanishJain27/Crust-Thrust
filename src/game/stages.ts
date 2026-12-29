import {
  AntennaHazard,
  Building,
  BuildingProp,
  DistrictTheme,
  Drone,
  DroneType,
  LandingPad,
  PowerLineHazard,
  StageConfig,
  StageData,
  WindZone,
} from './types';

export const STAGE_CONFIGS: StageConfig[] = [
  {
    index: 0,
    id: 'tutorial',
    title: 'Hot Start',
    subtitle: 'Flight & Oven Basics',
    district: 'sunset',
    isTutorial: true,
    length: 1950,
    timeLimit: 95,
    targetTempMin: 38,
    targetTempMax: 74,
    coolingRate: 2.3,
    startTemp: 28,
    bonusLabel: 'Finish in the Perfect Temp zone',
    bonusCheck: (m) => m.tempState === 'perfect',
    customerName: 'Coach Pepper',
    restaurantName: 'Slice School',
  },
  {
    index: 1,
    id: 'neon_strip',
    title: 'Neon Strip',
    subtitle: 'Sunset Rooftop Run',
    district: 'sunset',
    length: 2500,
    timeLimit: 72,
    targetTempMin: 40,
    targetTempMax: 74,
    coolingRate: 2.8,
    startTemp: 56,
    bonusLabel: 'Keep Pizza Condition above 85%',
    bonusCheck: (m) => m.pizzaCondition >= 85,
    customerName: 'Mina K.',
    restaurantName: 'Pixel Loft',
  },
  {
    index: 2,
    id: 'drone_alley',
    title: 'Drone Alley',
    subtitle: 'Patrols & Power Lines',
    district: 'midtown',
    length: 3000,
    timeLimit: 78,
    targetTempMin: 42,
    targetTempMax: 72,
    coolingRate: 3.1,
    startTemp: 55,
    bonusLabel: 'Take 1 hit or fewer',
    bonusCheck: (m) => m.hitsTaken <= 1,
    customerName: 'DJ Orbit',
    restaurantName: 'Bass Tower',
  },
  {
    index: 3,
    id: 'gale_quarter',
    title: 'Gale Quarter',
    subtitle: 'Crosswinds & Updrafts',
    district: 'windward',
    length: 3350,
    timeLimit: 82,
    targetTempMin: 42,
    targetTempMax: 70,
    coolingRate: 3.4,
    startTemp: 52,
    bonusLabel: 'Never burn the pizza',
    bonusCheck: (m) => !m.wasEverBurnt,
    customerName: 'Capt. Bree',
    restaurantName: 'Zephyr Deck',
  },
  {
    index: 4,
    id: 'scorched_heights',
    title: 'Scorched Heights',
    subtitle: 'Seeker Drones & Tight Heat',
    district: 'foundry',
    length: 3650,
    timeLimit: 86,
    targetTempMin: 46,
    targetTempMax: 68,
    coolingRate: 3.8,
    startTemp: 50,
    bonusLabel: 'Spend 12s+ in Perfect Temp',
    bonusCheck: (m) => m.perfectZoneTime >= 12,
    customerName: 'Dr. Ember',
    restaurantName: 'Boiler Spire',
  },
  {
    index: 5,
    id: 'skyline_finale',
    title: 'The Last Delivery',
    subtitle: 'Penthouse High-Rise Run',
    district: 'penthouse',
    length: 4150,
    timeLimit: 92,
    targetTempMin: 46,
    targetTempMax: 68,
    coolingRate: 4.1,
    startTemp: 54,
    bonusLabel: 'No damage & Perfect landing',
    bonusCheck: (m) => m.hitsTaken === 0 && m.safeLanding && m.tempState === 'perfect',
    customerName: 'Mayor Mozz',
    restaurantName: 'Crown Penthouse',
  },
];

const DISTRICT_PALETTES: Record<
  DistrictTheme,
  { colors: string[]; trim: string; windows: string[]; signColors: string[] }
> = {
  sunset: {
    colors: ['#261447', '#30164f', '#22133d', '#3a1b54'],
    trim: '#ff8a5b',
    windows: ['#ffd166', '#ff8c42', '#5eead4', '#f472b6'],
    signColors: ['#ff5d8f', '#22d3ee', '#ffbe0b', '#fb7185'],
  },
  midtown: {
    colors: ['#1e1a4a', '#241c56', '#18163f', '#2c1e58'],
    trim: '#38bdf8',
    windows: ['#38bdf8', '#f472b6', '#fde047', '#a78bfa'],
    signColors: ['#22d3ee', '#e879f9', '#fb7185', '#34d399'],
  },
  windward: {
    colors: ['#142847', '#1a3254', '#16233e', '#213559'],
    trim: '#5eead4',
    windows: ['#a5f3fc', '#fde68a', '#f9a8d4', '#5eead4'],
    signColors: ['#2dd4bf', '#38bdf8', '#fbbf24', '#fb7185'],
  },
  foundry: {
    colors: ['#2c1632', '#38192e', '#25122b', '#411f2b'],
    trim: '#fb923c',
    windows: ['#fb923c', '#facc15', '#f43f5e', '#c084fc'],
    signColors: ['#ff6b2b', '#f43f5e', '#facc15', '#38bdf8'],
  },
  penthouse: {
    colors: ['#1d1138', '#25164a', '#181031', '#2c1952'],
    trim: '#facc15',
    windows: ['#fef08a', '#38bdf8', '#f472b6', '#67e8f9'],
    signColors: ['#facc15', '#f43f8e', '#22d3ee', '#ff7b2e'],
  },
};

const SIGN_LABELS = ['PIZZA', 'NOODLES', 'ARCADE', 'RAMEN', 'TURBO', 'SLICE', 'NEON', 'HOT', 'OPEN', '24H', 'CRUST', 'OVEN'];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createProps(
  rng: () => number,
  width: number,
  district: DistrictTheme,
  allowBigSigns: boolean
): BuildingProp[] {
  const palette = DISTRICT_PALETTES[district];
  const props: BuildingProp[] = [];
  if (width < 110) return props;

  const ventCount = Math.floor(rng() * 2) + 1;
  for (let i = 0; i < ventCount; i++) {
    const w = 26 + Math.round(rng() * 18);
    props.push({
      kind: 'vent',
      offsetX: 16 + Math.round(rng() * Math.max(10, width - w - 32)),
      width: w,
      height: 14 + Math.round(rng() * 8),
      color: '#475569',
      accent: palette.trim,
    });
  }

  if (allowBigSigns && width > 180 && rng() > 0.35) {
    const w = 78 + Math.round(rng() * 34);
    const h = 30 + Math.round(rng() * 12);
    const signColor = palette.signColors[Math.floor(rng() * palette.signColors.length)];
    props.push({
      kind: rng() > 0.45 ? 'billboard' : 'neon_sign',
      offsetX: 20 + Math.round(rng() * Math.max(10, width - w - 40)),
      width: w,
      height: h,
      color: '#160c2d',
      accent: signColor,
      label: SIGN_LABELS[Math.floor(rng() * SIGN_LABELS.length)],
    });
  } else if (rng() > 0.55 && width > 130) {
    props.push({
      kind: 'water_tower',
      offsetX: 18 + Math.round(rng() * Math.max(10, width - 64)),
      width: 38,
      height: 52,
      color: '#3b244d',
      accent: palette.trim,
    });
  }

  return props;
}

function makeDrone(
  id: number,
  type: DroneType,
  x: number,
  y: number,
  range: number,
  speed: number,
  phase: number
): Drone {
  return {
    id,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    homeX: x,
    homeY: y,
    range,
    speed,
    radius: type === 'seeker' ? 19 : 18,
    phase,
    facing: -1,
    aiState: 'patrol',
    aiTimer: 0,
    targetX: x,
    targetY: y,
    hitCooldown: 0,
    flashTimer: 0,
  };
}

export function buildStage(stageIndex: number): StageData {
  const safeIndex = Math.max(0, Math.min(STAGE_CONFIGS.length - 1, stageIndex));
  const config = STAGE_CONFIGS[safeIndex];
  const palette = DISTRICT_PALETTES[config.district];
  const rng = mulberry32(1337 + safeIndex * 919);

  const buildings: Building[] = [];
  const antennas: AntennaHazard[] = [];
  const powerLines: PowerLineHazard[] = [];
  const windZones: WindZone[] = [];
  const drones: Drone[] = [];

  let nextId = 1;
  const pickColor = () => palette.colors[Math.floor(rng() * palette.colors.length)];
  const pickWin = () => palette.windows[Math.floor(rng() * palette.windows.length)];

  // Starting rooftop launchpad (always generous and flat).
  const startB: Building = {
    id: nextId++,
    x: -240,
    y: 540,
    width: 560,
    height: 520,
    color: pickColor(),
    trimColor: '#ff7a2f',
    windowColor: pickWin(),
    windowSeed: Math.floor(rng() * 10000),
    hasPad: true,
    isStart: true,
    props: [
      {
        kind: 'restaurant',
        offsetX: 110,
        width: 148,
        height: 62,
        color: '#2d1646',
        accent: '#ff6b2b',
        label: 'TURBO PIE',
      },
      {
        kind: 'awning',
        offsetX: 116,
        width: 136,
        height: 16,
        color: '#ff4d6d',
        accent: '#fff5e4',
      },
    ],
  };
  buildings.push(startB);

  const startPad: LandingPad = {
    x: 60,
    y: 540,
    width: 210,
    customerName: 'Dispatch',
    restaurantName: 'TURBO PIE',
    signColor: '#ff6b2b',
  };

  let cursorX = startB.x + startB.width;
  let prevRoofY = startB.y;
  let segCount = 0;

  while (cursorX < config.length - 120) {
    segCount++;
    const progress = cursorX / config.length;

    // Careful, fair gap sizing by stage.
    const minGap = safeIndex === 0 ? 75 : safeIndex === 1 ? 105 : 120 + safeIndex * 12;
    const maxGap = safeIndex === 0 ? 130 : safeIndex === 1 ? 190 : 210 + safeIndex * 18;
    const gap = Math.round(minGap + rng() * (maxGap - minGap));
    cursorX += gap;

    // Building width.
    const minW = safeIndex >= 4 ? 155 : 190;
    const maxW = safeIndex === 0 ? 340 : 310;
    const bWidth = Math.round(minW + rng() * (maxW - minW));

    // Smooth elevation steps so climbs are always reachable.
    const maxStep = safeIndex === 0 ? 52 : safeIndex === 5 ? 115 : 88;
    let deltaY = (rng() * 2 - 1) * maxStep;
    if (safeIndex === 5 && progress > 0.35 && progress < 0.8) {
      deltaY -= 18; // High-rise climb feel.
    }
    const minRoofY = safeIndex === 5 ? 355 : 390;
    const maxRoofY = 615;
    const roofY = Math.round(Math.max(minRoofY, Math.min(maxRoofY, prevRoofY + deltaY)));

    const b: Building = {
      id: nextId++,
      x: cursorX,
      y: roofY,
      width: bWidth,
      height: 1100 - roofY,
      color: pickColor(),
      trimColor: palette.trim,
      windowColor: pickWin(),
      windowSeed: Math.floor(rng() * 10000),
      props: createProps(rng, bWidth, config.district, safeIndex !== 0 || segCount >= 2),
    };
    buildings.push(b);

    // Rooftop Antennas (introduced gently in Tutorial seg 3, regular in stages 1-5).
    const wantAntenna =
      (safeIndex === 0 && segCount === 3) ||
      (safeIndex >= 1 && rng() < (safeIndex >= 3 ? 0.62 : 0.42) && bWidth > 175);
    if (wantAntenna) {
      const antHeight = safeIndex === 0 ? 54 : 52 + Math.round(rng() * 44);
      const antX = b.x + Math.round(b.width * (0.35 + rng() * 0.32));
      antennas.push({
        id: nextId++,
        x: antX,
        baseY: b.y,
        height: antHeight,
        radius: 9,
        blinkOffset: rng() * Math.PI * 2,
      });
    }

    // Power Lines spanning gaps (stages 2+ always guarantee >= 195px headroom above/below).
    const prevBuilding = buildings[buildings.length - 2];
    const gapStartX = prevBuilding.x + prevBuilding.width;
    const gapEndX = b.x;
    const spanWidth = gapEndX - gapStartX;
    if (safeIndex >= 2 && spanWidth >= 130 && rng() < (safeIndex >= 4 ? 0.62 : 0.42)) {
      const highLine = rng() > 0.42;
      const lineY1 = highLine
        ? Math.max(175, Math.min(prevBuilding.y, b.y) - 185 - Math.round(rng() * 55))
        : Math.min(prevBuilding.y, b.y) + 18;
      const lineY2 = lineY1 + Math.round((rng() * 2 - 1) * 28);
      powerLines.push({
        id: nextId++,
        x1: gapStartX - 8,
        y1: lineY1,
        x2: gapEndX + 8,
        y2: lineY2,
        sag: 22 + Math.round(rng() * 24),
        phase: rng() * Math.PI * 2,
      });
    }

    // Wind Zones (introduced in Stage 3, layered in 4-5).
    const wantWind =
      (safeIndex === 3 && segCount % 2 === 1) ||
      (safeIndex === 4 && rng() < 0.48) ||
      (safeIndex === 5 && rng() < 0.55);
    if (wantWind) {
      const isUpdraft = rng() > 0.48;
      const zoneW = isUpdraft ? 145 + Math.round(rng() * 65) : 210 + Math.round(rng() * 110);
      const zoneH = isUpdraft ? 410 : 215;
      const zoneX = Math.max(gapStartX - 20, b.x - zoneW * 0.55);
      const zoneY = isUpdraft ? Math.min(roofY, 480) - 320 : 120 + Math.round(rng() * 170);
      const headwindSign = rng() > 0.25 ? -1 : 1;
      windZones.push({
        id: nextId++,
        x: zoneX,
        y: Math.max(52, zoneY),
        width: zoneW,
        height: zoneH,
        forceX: isUpdraft ? 0 : headwindSign * (175 + safeIndex * 22 + Math.round(rng() * 60)),
        forceY: isUpdraft ? -(220 + safeIndex * 18 + Math.round(rng() * 70)) : 0,
        phase: rng() * Math.PI * 2,
      });
    }

    // Security Drones with 3 distinct movement patterns.
    let droneType: DroneType | null = null;
    if (safeIndex === 0 && segCount === 4) {
      droneType = 'patrol_h';
    } else if (safeIndex === 1 && (segCount === 2 || segCount === 5)) {
      droneType = 'patrol_h';
    } else if (safeIndex === 2 && segCount >= 1 && rng() < 0.68) {
      droneType = rng() > 0.45 ? 'patrol_h' : 'patrol_v';
    } else if (safeIndex === 3 && segCount >= 1 && rng() < 0.65) {
      droneType = rng() > 0.5 ? 'patrol_v' : 'patrol_h';
    } else if (safeIndex === 4 && segCount >= 1 && rng() < 0.78) {
      const r = rng();
      droneType = r > 0.6 ? 'seeker' : r > 0.3 ? 'patrol_v' : 'patrol_h';
    } else if (safeIndex === 5 && segCount >= 1 && rng() < 0.85) {
      const r = rng();
      droneType = r > 0.52 ? 'seeker' : r > 0.25 ? 'patrol_v' : 'patrol_h';
    }

    if (droneType) {
      const dX = gapStartX + spanWidth * 0.5;
      const baseAirY = Math.min(prevBuilding.y, b.y) - (droneType === 'patrol_v' ? 165 : 135) - Math.round(rng() * 65);
      const dY = Math.max(115, Math.min(430, baseAirY));
      const range = droneType === 'patrol_h' ? Math.max(65, Math.min(130, spanWidth * 0.65)) : 80 + Math.round(rng() * 45);
      const speed = 1.15 + safeIndex * 0.12 + rng() * 0.35;
      drones.push(makeDrone(nextId++, droneType, dX, dY, range, speed, rng() * Math.PI * 2));
    }

    prevRoofY = roofY;
    cursorX += bWidth;
  }

  // Destination rooftop landing zone with customer waving and glowing tower beacon.
  const destGap = safeIndex === 0 ? 110 : 140 + safeIndex * 10;
  cursorX += destGap;
  const padWidth = safeIndex === 0 ? 250 : safeIndex >= 4 ? 168 : 200;
  const destWidth = padWidth + 190;
  const destY = Math.max(365, Math.min(540, prevRoofY - (safeIndex === 5 ? 45 : 15)));

  const destBuilding: Building = {
    id: nextId++,
    x: cursorX,
    y: destY,
    width: destWidth,
    height: 1100 - destY,
    color: pickColor(),
    trimColor: '#10b981',
    windowColor: '#fef08a',
    windowSeed: 4242 + safeIndex,
    hasPad: true,
    isDestination: true,
    props: [
      {
        kind: 'restaurant',
        offsetX: padWidth + 28,
        width: 132,
        height: 54,
        color: '#20143d',
        accent: '#10b981',
        label: config.restaurantName.toUpperCase().slice(0, 12),
      },
    ],
  };
  buildings.push(destBuilding);

  const destinationPad: LandingPad = {
    x: destBuilding.x + 20,
    y: destBuilding.y,
    width: padWidth - 10,
    customerName: config.customerName,
    restaurantName: config.restaurantName,
    signColor: '#10b981',
  };

  return {
    config,
    spawnX: startPad.x + 92,
    spawnY: startPad.y - 24,
    startPad,
    destinationPad,
    buildings,
    antennas,
    powerLines,
    windZones,
    drones,
    killY: 880,
    ceilingY: 24,
  };
}
