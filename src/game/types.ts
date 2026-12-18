export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'SHOP' | 'TRANSITION' | 'VICTORY' | 'GAME_OVER';

export type DistrictId = 'zarechye' | 'promzona' | 'prospekt';

export const DISTRICT_ORDER: DistrictId[] = ['zarechye', 'promzona', 'prospekt'];

export const DISTRICT_NAMES: Record<DistrictId, string> = {
  zarechye: 'Микрорайон Заречье',
  promzona: 'Промзона и Порт',
  prospekt: 'Центральный Проспект',
};

export type Direction = 'down' | 'up' | 'left' | 'right';

export type ZoneId = 'courtyard' | 'garages' | 'abandoned' | 'pipes' | 'market' | 'parking' | 'containers' | 'factory' | 'tramway' | 'square';

export const ZONE_NAMES: Record<ZoneId, string> = {
  courtyard: 'Двор Хрущёвок',
  garages: 'Гаражи',
  abandoned: 'Заброшка',
  pipes: 'Теплотрасса',
  market: 'Ларёк 24ч',
  parking: 'Автостоянка',
  containers: 'Контейнеры',
  factory: 'Цех №4',
  tramway: 'Трамвайные пути',
  square: 'Площадь',
};

export const GOAL_CASH = 20000;
export const MAX_BAT_USES = 4;
export const BAT_PRICE = 600;
export const TILE_SIZE = 16;
export const MAP_W = 64;
export const MAP_H = 48;

export enum TileType {
  ASPHALT = 0,
  ROAD = 1,
  GRASS = 2,
  DIRT = 3,
  CONCRETE_FLOOR = 4, // abandoned interior floor
  GRAVEL = 5,
  WALL_KHRUSH = 6,
  WALL_GARAGE_BLUE = 7,
  WALL_GARAGE_GREEN = 8,
  WALL_GARAGE_RUST = 9,
  WALL_ABANDONED = 10,
  FENCE = 11,
  PIPE_H = 12,
  PIPE_V = 13,
  BUSH = 14, // walkable hiding spot!
  SIDEWALK = 15,
  KIOSK = 16,
  BENCH = 17,
  SANDBOX = 18,
  ROAD_LINE_H = 19,
  ROAD_LINE_V = 20,
  CARPET_RACK = 21,
  DUMPSTER = 22,
  STAIRS_DARK = 23, // hiding spot inside stairwell/abandoned
  PUDDLE = 24,
  BIRCH = 25,
  TIRES = 26,
  BRICKS = 27,
  WRECK_CAR = 28,
  LAMP = 29,
  PARKING_LINE = 30,
  GARAGE_DOOR_BLUE = 31,
  GARAGE_DOOR_GREEN = 32,
  GARAGE_DOOR_RUST = 33,
  KHRUSH_DOOR = 34,
  KHRUSH_WINDOW = 35,
  ABANDONED_WINDOW = 36,
}

export type TrackId = 'khrushchevka' | 'rave' | 'chanson';

export interface TrackMeta {
  id: TrackId;
  title: string;
  subtitle: string;
  bpm: number;
}

export const TRACKS: TrackMeta[] = [
  { id: 'khrushchevka', title: 'Хрущёвка 97', subtitle: 'Пост-панк', bpm: 116 },
  { id: 'rave', title: 'Рейв у Гаражей', subtitle: 'Евродэнс', bpm: 132 },
  { id: 'chanson', title: 'Чёткий Шансон', subtitle: 'Дворовая гитара', bpm: 108 },
];

export interface DropSpot {
  id: string;
  x: number; // pixel center
  y: number;
  zone: ZoneId;
  label: string;
  reward: number;
  risk: 1 | 2 | 3; // 1 easy, 2 mid, 3 high
  active: boolean;
  cooldown: number;
  placed: boolean;
  isQuestTarget: boolean;
}

export interface PickupItem {
  id: string;
  x: number;
  y: number;
  type: 'bottle' | 'powder' | 'semechki';
  collected: boolean;
  respawnTimer: number;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  zone: ZoneId;
  skin: 'baba' | 'boryan' | 'valera' | 'sanyok';
  greeting: string;
  isShop?: boolean;
}

export type SpecialQuestKind = 'drops' | 'stealth_drops' | 'stun_cops' | 'collect_bottles' | 'stairwell_loot' | 'timed_drops';

export interface QuestDef {
  id: string;
  npcId: string;
  title: string;
  desc: string;
  kind: SpecialQuestKind;
  zoneTarget: ZoneId | 'any';
  requiredCount: number;
  reward: number;
  timeLimitSec?: number;
  isSpecial?: boolean;
  isDynamic?: boolean;
}

export interface ActiveQuest extends QuestDef {
  progress: number;
  completed: boolean;
  timeLeftSec: number | null;
  failedReason?: string;
}

export interface StairwellLoot {
  id: string;
  kind: 'mailbox' | 'stash' | 'powder' | 'npc';
  x: number; // interior pixel coordinates (room 20x14 tiles = 320x224)
  y: number;
  label: string;
  used: boolean;
  npcName?: string;
  npcText?: string;
  cashReward?: number;
  powderReward?: number;
}

export interface StairwellDef {
  id: string;
  doorTx: number;
  doorTy: number;
  title: string;
  subtitle: string;
  wallColor: string;
  paintColor: string;
  graffiti: string;
  loots: StairwellLoot[];
}

export interface UpgradeState {
  sneakersLevel: number; // 0..3 speed
  bagLevel: number; // 0..3 max packets (6, 9, 12, 16)
  stealthLevel: number; // 0..2 faster place + quieter
}

export interface CopEntity {
  id: string;
  x: number;
  y: number;
  dir: Direction;
  angle: number;
  speed: number;
  state: 'patrol' | 'suspicious' | 'chase' | 'search' | 'stunned';
  alertLevel: number; // 0..1
  stateTimer: number;
  stunTimer: number;
  waypoints: Array<{ x: number; y: number }>;
  wpIndex: number;
  lastSeenX: number;
  lastSeenY: number;
  walkPhase: number;
  shoutText: string;
  shoutTimer: number;
  stuckTimer: number;
  prevX: number;
  prevY: number;
}

export interface PatrolCar {
  x: number;
  y: number;
  angle: number;
  speed: number;
  waypoints: Array<{ x: number; y: number }>;
  wpIndex: number;
  sirenPhase: number;
  alertCooldown: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface AmbientLeaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  color: string;
  size: number;
}

export interface SaveData {
  district: DistrictId;
  ownsCar: boolean;
  cash: number;
  packets: number;
  batUses: number;
  hearts: number;
  maxHearts: number;
  totalDrops: number;
  totalEscapes: number;
  totalCaught: number;
  totalStuns: number;
  stairwellsVisited: number;
  bottlesCollected: number;
  questsCompleted: number;
  completedQuestIds: string[];
  districtQuestsDone: number;
  upgrades: UpgradeState;
  bestTimeSec: number | null;
  elapsedSec: number;
  trackId: TrackId;
}

export interface HudSnapshot {
  phase: GamePhase;
  district: DistrictId;
  districtIndex: number; // 0, 1, 2
  districtName: string;
  ownsCar: boolean;
  districtQuestsDone: number;
  districtQuestsRequired: number;
  districtGoalCash: number;
  canTravelNext: boolean;
  insideStairwell: { title: string; subtitle: string } | null;
  transitionTargetName: string | null;
  cash: number;
  goalCash: number;
  packets: number;
  maxPackets: number;
  batUses: number;
  maxBatUses: number;
  stamina: number;
  hearts: number;
  maxHearts: number;
  heat: number; // 0..3
  isChased: boolean;
  escapeProgress: number; // 0..1 when hiding during chase
  isHidden: boolean;
  isSquatting: boolean;
  zone: ZoneId;
  activeQuest: ActiveQuest | null;
  questOfferNpc: { npcId: string; name: string; title: string; desc: string; reward: number; isSpecial?: boolean } | null;
  interactPrompt: string | null;
  placingProgress: number; // 0..1
  toast: { text: string; tone: 'good' | 'warn' | 'bad' | 'info' } | null;
  dialogue: { speaker: string; text: string; isShopHint?: boolean } | null;
  upgrades: UpgradeState;
  stats: {
    totalDrops: number;
    totalEscapes: number;
    totalCaught: number;
    totalStuns: number;
    stairwellsVisited: number;
    bottlesCollected: number;
    questsCompleted: number;
    elapsedSec: number;
  };
  trackId: TrackId;
  muted: boolean;
  canBuyCar: boolean;
  hasSave: boolean;
  semechkiBoost: number; // seconds remaining
}
