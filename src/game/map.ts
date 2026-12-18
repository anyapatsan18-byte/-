import {
  MAP_H,
  MAP_W,
  TILE_SIZE,
  TileType,
  type DistrictId,
  type DropSpot,
  type NpcDef,
  type PickupItem,
  type QuestDef,
  type StairwellDef,
  type ZoneId,
} from './types';

export interface WorldMap {
  district: DistrictId;
  tiles: TileType[][];
  zoneGrid: ZoneId[][];
  dropSpots: DropSpot[];
  pickups: PickupItem[];
  npcs: NpcDef[];
  quests: QuestDef[];
  requiredQuests: number;
  stairwells: StairwellDef[];
  birches: Array<{ x: number; y: number }>;
  carpets: Array<{ x: number; y: number }>;
  lamps: Array<{ x: number; y: number }>;
  carPos: { x: number; y: number };
  spawnPos: { x: number; y: number };
  kioskPos: { x: number; y: number };
  kioskTile: { tx: number; ty: number };
  patrolCarWaypoints: Array<{ x: number; y: number }>;
  copRoutes: Array<Array<{ x: number; y: number }>>;
  themeTint: string;
  graffiti: { text: string; tx: number; ty: number; color: string };
}

function fillRect(tiles: TileType[][], x: number, y: number, w: number, h: number, t: TileType): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (yy >= 0 && yy < MAP_H && xx >= 0 && xx < MAP_W) {
        tiles[yy][xx] = t;
      }
    }
  }
}

function fillZone(zones: ZoneId[][], x: number, y: number, w: number, h: number, z: ZoneId): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (yy >= 0 && yy < MAP_H && xx >= 0 && xx < MAP_W) {
        zones[yy][xx] = z;
      }
    }
  }
}

export function isSolidTile(t: TileType): boolean {
  return (
    t === TileType.WALL_KHRUSH ||
    t === TileType.WALL_GARAGE_BLUE ||
    t === TileType.WALL_GARAGE_GREEN ||
    t === TileType.WALL_GARAGE_RUST ||
    t === TileType.WALL_ABANDONED ||
    t === TileType.FENCE ||
    t === TileType.PIPE_H ||
    t === TileType.PIPE_V ||
    t === TileType.KIOSK ||
    t === TileType.SANDBOX ||
    t === TileType.DUMPSTER ||
    t === TileType.TIRES ||
    t === TileType.BRICKS ||
    t === TileType.WRECK_CAR ||
    t === TileType.GARAGE_DOOR_BLUE ||
    t === TileType.GARAGE_DOOR_GREEN ||
    t === TileType.GARAGE_DOOR_RUST ||
    t === TileType.KHRUSH_DOOR ||
    t === TileType.KHRUSH_WINDOW ||
    t === TileType.ABANDONED_WINDOW
  );
}

export function isOpaqueTile(t: TileType): boolean {
  return (
    t === TileType.WALL_KHRUSH ||
    t === TileType.WALL_GARAGE_BLUE ||
    t === TileType.WALL_GARAGE_GREEN ||
    t === TileType.WALL_GARAGE_RUST ||
    t === TileType.WALL_ABANDONED ||
    t === TileType.KIOSK ||
    t === TileType.GARAGE_DOOR_BLUE ||
    t === TileType.GARAGE_DOOR_GREEN ||
    t === TileType.GARAGE_DOOR_RUST ||
    t === TileType.KHRUSH_DOOR ||
    t === TileType.KHRUSH_WINDOW
  );
}

export function isHideTile(t: TileType): boolean {
  return t === TileType.BUSH || t === TileType.STAIRS_DARK;
}

function tc(tx: number, ty: number): { x: number; y: number } {
  return { x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 };
}

function makeDropSpots(
  raw: Array<{ tx: number; ty: number; zone: ZoneId; label: string; reward: number; risk: 1 | 2 | 3 }>
): DropSpot[] {
  return raw.map((s, idx) => {
    const pos = tc(s.tx, s.ty);
    return {
      id: `spot_${idx}`,
      x: pos.x,
      y: pos.y,
      zone: s.zone,
      label: s.label,
      reward: s.reward,
      risk: s.risk,
      active: false,
      cooldown: 0,
      placed: false,
      isQuestTarget: false,
    };
  });
}

function makePickups(
  defs: Array<{ tx: number; ty: number; type: 'bottle' | 'powder' | 'semechki' }>
): PickupItem[] {
  return defs.map((p, i) => {
    const pos = tc(p.tx, p.ty);
    return {
      id: `pk_${i}`,
      x: pos.x,
      y: pos.y,
      type: p.type,
      collected: false,
      respawnTimer: 0,
    };
  });
}

function addGarage(
  tiles: TileType[][],
  x: number,
  y: number,
  w: number,
  h: number,
  color: 'blue' | 'green' | 'rust'
): void {
  const wall =
    color === 'blue' ? TileType.WALL_GARAGE_BLUE : color === 'green' ? TileType.WALL_GARAGE_GREEN : TileType.WALL_GARAGE_RUST;
  const door =
    color === 'blue' ? TileType.GARAGE_DOOR_BLUE : color === 'green' ? TileType.GARAGE_DOOR_GREEN : TileType.GARAGE_DOOR_RUST;
  fillRect(tiles, x, y, w, h, wall);
  for (let dx = x + 1; dx < x + w - 1; dx++) {
    tiles[y + h - 1][dx] = door;
  }
}

function baseRoadCross(tiles: TileType[][]): void {
  fillRect(tiles, 0, 0, MAP_W, 1, TileType.FENCE);
  fillRect(tiles, 0, MAP_H - 1, MAP_W, 1, TileType.FENCE);
  fillRect(tiles, 0, 0, 1, MAP_H, TileType.FENCE);
  fillRect(tiles, MAP_W - 1, 0, 1, MAP_H, TileType.FENCE);

  fillRect(tiles, 1, 21, MAP_W - 2, 4, TileType.ROAD);
  for (let x = 2; x < MAP_W - 2; x += 4) {
    tiles[22][x] = TileType.ROAD_LINE_H;
    tiles[22][x + 1] = TileType.ROAD_LINE_H;
  }
  fillRect(tiles, 29, 1, 4, MAP_H - 2, TileType.ROAD);
  for (let y = 2; y < MAP_H - 2; y += 4) {
    tiles[y][30] = TileType.ROAD_LINE_V;
    tiles[y + 1][30] = TileType.ROAD_LINE_V;
  }
  fillRect(tiles, 1, 20, MAP_W - 2, 1, TileType.SIDEWALK);
  fillRect(tiles, 1, 25, MAP_W - 2, 1, TileType.SIDEWALK);
  fillRect(tiles, 28, 1, 1, MAP_H - 2, TileType.SIDEWALK);
  fillRect(tiles, 33, 1, 1, MAP_H - 2, TileType.SIDEWALK);
}

// =========================================================
// DISTRICT 1: МИКРОРАЙОН ЗАРЕЧЬЕ (1997)
// Goal: Earn 20 000 ₽ -> Buy rusty VAZ-2106 -> Drive to Promzona!
// =========================================================
function buildZarechye(): WorldMap {
  const tiles: TileType[][] = Array.from({ length: MAP_H }, () => Array.from({ length: MAP_W }, () => TileType.GRASS));
  const zoneGrid: ZoneId[][] = Array.from({ length: MAP_H }, () => Array.from({ length: MAP_W }, () => 'courtyard'));

  fillZone(zoneGrid, 0, 0, 32, 23, 'courtyard');
  fillZone(zoneGrid, 32, 0, 32, 23, 'garages');
  fillZone(zoneGrid, 0, 23, 28, 25, 'abandoned');
  fillZone(zoneGrid, 28, 23, 20, 25, 'pipes');
  fillZone(zoneGrid, 48, 23, 16, 25, 'market');
  fillZone(zoneGrid, 21, 14, 7, 6, 'parking');

  baseRoadCross(tiles);

  // Courtyard
  fillRect(tiles, 2, 2, 25, 17, TileType.ASPHALT);
  fillRect(tiles, 4, 9, 8, 8, TileType.GRASS);
  fillRect(tiles, 15, 9, 7, 5, TileType.GRASS);
  fillRect(tiles, 16, 10, 4, 3, TileType.SANDBOX);
  fillRect(tiles, 2, 2, 11, 5, TileType.WALL_KHRUSH);
  fillRect(tiles, 15, 2, 12, 5, TileType.WALL_KHRUSH);
  for (let x = 3; x <= 11; x += 2) tiles[6][x] = x === 7 ? TileType.KHRUSH_DOOR : TileType.KHRUSH_WINDOW;
  for (let x = 16; x <= 25; x += 2) tiles[6][x] = x === 20 ? TileType.KHRUSH_DOOR : TileType.KHRUSH_WINDOW;
  tiles[7][7] = TileType.STAIRS_DARK;
  tiles[7][20] = TileType.STAIRS_DARK;
  tiles[8][5] = TileType.BENCH;
  tiles[8][9] = TileType.BENCH;
  tiles[8][18] = TileType.BENCH;
  tiles[8][23] = TileType.BENCH;
  tiles[13][2] = TileType.DUMPSTER;
  tiles[14][2] = TileType.DUMPSTER;
  tiles[10][4] = TileType.BUSH;
  tiles[15][4] = TileType.BUSH;
  tiles[15][5] = TileType.BUSH;
  tiles[12][10] = TileType.BUSH;
  tiles[13][10] = TileType.BUSH;
  tiles[10][21] = TileType.BUSH;
  tiles[11][21] = TileType.BUSH;
  tiles[15][13] = TileType.PUDDLE;
  tiles[16][14] = TileType.PUDDLE;

  // Parking lot
  fillRect(tiles, 21, 14, 7, 6, TileType.ASPHALT);
  for (let x = 21; x <= 27; x += 2) tiles[14][x] = TileType.PARKING_LINE;

  // Garages
  fillRect(tiles, 34, 2, 29, 18, TileType.GRAVEL);
  addGarage(tiles, 36, 3, 4, 3, 'blue');
  addGarage(tiles, 41, 3, 4, 3, 'green');
  addGarage(tiles, 46, 3, 4, 3, 'rust');
  addGarage(tiles, 52, 3, 4, 3, 'blue');
  addGarage(tiles, 57, 3, 4, 3, 'green');
  addGarage(tiles, 36, 10, 4, 3, 'rust');
  addGarage(tiles, 41, 10, 4, 3, 'blue');
  addGarage(tiles, 48, 10, 4, 3, 'green');
  addGarage(tiles, 53, 10, 4, 3, 'rust');
  addGarage(tiles, 58, 10, 4, 3, 'blue');
  addGarage(tiles, 37, 16, 4, 3, 'green');
  addGarage(tiles, 44, 16, 4, 3, 'rust');
  addGarage(tiles, 55, 16, 4, 3, 'blue');
  tiles[8][35] = TileType.TIRES;
  tiles[8][47] = TileType.TIRES;
  tiles[14][50] = TileType.TIRES;
  tiles[17][51] = TileType.WRECK_CAR;
  tiles[6][61] = TileType.WRECK_CAR;
  tiles[7][44] = TileType.PUDDLE;
  tiles[14][40] = TileType.PUDDLE;
  tiles[13][34] = TileType.BUSH;
  tiles[14][34] = TileType.BUSH;
  tiles[6][51] = TileType.BUSH;

  // Abandoned building
  fillRect(tiles, 1, 26, 27, 21, TileType.DIRT);
  fillRect(tiles, 4, 29, 20, 14, TileType.CONCRETE_FLOOR);
  fillRect(tiles, 4, 29, 20, 1, TileType.WALL_ABANDONED);
  fillRect(tiles, 4, 42, 20, 1, TileType.WALL_ABANDONED);
  fillRect(tiles, 4, 29, 1, 14, TileType.WALL_ABANDONED);
  fillRect(tiles, 23, 29, 1, 14, TileType.WALL_ABANDONED);
  tiles[29][8] = TileType.ABANDONED_WINDOW;
  tiles[29][17] = TileType.ABANDONED_WINDOW;
  fillRect(tiles, 12, 29, 3, 1, TileType.CONCRETE_FLOOR);
  fillRect(tiles, 4, 34, 1, 3, TileType.CONCRETE_FLOOR);
  fillRect(tiles, 23, 35, 1, 3, TileType.CONCRETE_FLOOR);
  fillRect(tiles, 13, 42, 3, 1, TileType.CONCRETE_FLOOR);
  fillRect(tiles, 11, 30, 1, 5, TileType.WALL_ABANDONED);
  fillRect(tiles, 11, 37, 1, 5, TileType.WALL_ABANDONED);
  fillRect(tiles, 17, 30, 1, 4, TileType.WALL_ABANDONED);
  fillRect(tiles, 17, 38, 1, 4, TileType.WALL_ABANDONED);
  tiles[31][6] = TileType.STAIRS_DARK;
  tiles[40][6] = TileType.STAIRS_DARK;
  tiles[31][21] = TileType.STAIRS_DARK;
  tiles[33][8] = TileType.BRICKS;
  tiles[39][14] = TileType.BRICKS;
  tiles[44][7] = TileType.BUSH;
  tiles[44][8] = TileType.BUSH;
  tiles[27][2] = TileType.BUSH;

  // Pipes
  fillRect(tiles, 34, 26, 15, 21, TileType.DIRT);
  fillRect(tiles, 36, 28, 11, 16, TileType.GRASS);
  fillRect(tiles, 35, 30, 5, 1, TileType.PIPE_H);
  fillRect(tiles, 42, 30, 6, 1, TileType.PIPE_H);
  fillRect(tiles, 35, 37, 4, 1, TileType.PIPE_H);
  fillRect(tiles, 41, 37, 7, 1, TileType.PIPE_H);
  fillRect(tiles, 44, 31, 1, 3, TileType.PIPE_V);
  fillRect(tiles, 37, 39, 1, 4, TileType.PIPE_V);
  tiles[28][35] = TileType.BUSH;
  tiles[34][46] = TileType.BUSH;
  tiles[43][40] = TileType.BUSH;
  tiles[41][35] = TileType.WRECK_CAR;

  // Market + Kiosk + South entrance house (3rd enterable stairwell!)
  fillRect(tiles, 49, 26, 14, 21, TileType.ASPHALT);
  fillRect(tiles, 53, 29, 7, 4, TileType.KIOSK);
  tiles[36][51] = TileType.BENCH;
  tiles[36][60] = TileType.BENCH;
  tiles[40][52] = TileType.DUMPSTER;
  fillRect(tiles, 52, 42, 9, 4, TileType.WALL_KHRUSH);
  tiles[42][54] = TileType.KHRUSH_WINDOW;
  tiles[42][56] = TileType.KHRUSH_DOOR; // 3rd enterable stairwell!
  tiles[42][58] = TileType.KHRUSH_WINDOW;

  const stairwells: StairwellDef[] = [
    {
      id: 'st_z1',
      doorTx: 7,
      doorTy: 6,
      title: 'Подъезд №1',
      subtitle: 'Ул. Строителей, д. 12',
      wallColor: '#7b786c',
      paintColor: '#3d634d',
      graffiti: 'ЦОЙ ЖИВ',
      loots: [
        { id: 'z1_mb', kind: 'mailbox', x: 76, y: 68, label: 'Почтовые ящики', used: false, cashReward: 420 },
        { id: 'z1_st', kind: 'stash', x: 248, y: 74, label: 'Тайник за батареей', used: false, cashReward: 950, powderReward: 2 },
        { id: 'z1_npc', kind: 'npc', x: 162, y: 120, label: 'Поговорить с Дедом Пашей', used: false, npcName: 'Дед Паша', npcText: 'Раньше тут талоны давали, а теперь порошок прячут. Глянь за батареей справа!', cashReward: 200 },
      ],
    },
    {
      id: 'st_z2',
      doorTx: 20,
      doorTy: 6,
      title: 'Подъезд №2',
      subtitle: 'Ул. Строителей, д. 12',
      wallColor: '#787368',
      paintColor: '#385869',
      graffiti: 'СЕКТОР ГАЗА',
      loots: [
        { id: 'z2_mb', kind: 'mailbox', x: 80, y: 68, label: 'Взломать ящик кв. 14', used: false, cashReward: 550 },
        { id: 'z2_pw', kind: 'powder', x: 240, y: 140, label: 'Ящик с «Лотосом»', used: false, powderReward: 3 },
        { id: 'z2_npc', kind: 'npc', x: 170, y: 98, label: 'Местный Колян', used: false, npcName: 'Колян', npcText: 'Бита у Дяди Валеры — тема! Если мент пристал, хрясь по фуражке и дёру!', cashReward: 250 },
      ],
    },
    {
      id: 'st_z3',
      doorTx: 56,
      doorTy: 42,
      title: 'Подъезд №3',
      subtitle: 'За рынком, д. 7',
      wallColor: '#6d6962',
      paintColor: '#6b4738',
      graffiti: 'ПЕТЯ+ТАНЯ',
      loots: [
        { id: 'z3_mb', kind: 'mailbox', x: 84, y: 68, label: 'Ржавые ящики', used: false, cashReward: 650 },
        { id: 'z3_st', kind: 'stash', x: 252, y: 112, label: 'Тайник в мусоропроводе', used: false, cashReward: 1350, powderReward: 2 },
      ],
    },
  ];

  const quests: QuestDef[] = [
    {
      id: 'z_baba_1',
      npcId: 'baba',
      title: 'Стирка во дворе',
      desc: 'Разложи 3 пакетика во Дворе Хрущёвок.',
      kind: 'drops',
      zoneTarget: 'courtyard',
      requiredCount: 3,
      reward: 1800,
    },
    {
      id: 'z_boryan_spec',
      npcId: 'boryan',
      title: '★ Тихая закладка',
      desc: 'Разложи 3 пакета в Гаражах, не попавшись ментам!',
      kind: 'stealth_drops',
      zoneTarget: 'garages',
      requiredCount: 3,
      reward: 3200,
      isSpecial: true,
    },
    {
      id: 'z_sanyok_bat',
      npcId: 'sanyok',
      title: '★ Ударный аргумент',
      desc: 'Купи биту [F] в ларьке и оглуши 2 ментов!',
      kind: 'stun_cops',
      zoneTarget: 'any',
      requiredCount: 2,
      reward: 2900,
      isSpecial: true,
    },
    {
      id: 'z_valera_st',
      npcId: 'baba',
      title: '★ Тайник в подъезде',
      desc: 'Зайди в любой подъезд [E] и обчисти тайник или ящики.',
      kind: 'stairwell_loot',
      zoneTarget: 'any',
      requiredCount: 2,
      reward: 2600,
      isSpecial: true,
    },
    {
      id: 'z_abandoned_timed',
      npcId: 'boryan',
      title: '★ Срочный занос',
      desc: 'Успей разложить 3 пакета на Заброшке за 65 сек!',
      kind: 'timed_drops',
      zoneTarget: 'abandoned',
      requiredCount: 3,
      reward: 4200,
      timeLimitSec: 65,
      isSpecial: true,
    },
  ];

  return {
    district: 'zarechye',
    tiles,
    zoneGrid,
    dropSpots: makeDropSpots([
      { tx: 6, ty: 8, zone: 'courtyard', label: 'Под лавкой у 1 подъезда', reward: 550, risk: 1 },
      { tx: 19, ty: 8, zone: 'courtyard', label: 'За качелями у 2 подъезда', reward: 600, risk: 1 },
      { tx: 3, ty: 14, zone: 'courtyard', label: 'У мусорного бака', reward: 520, risk: 1 },
      { tx: 11, ty: 13, zone: 'courtyard', label: 'Под ковром на сушилке', reward: 680, risk: 1 },
      { tx: 22, ty: 12, zone: 'courtyard', label: 'В кустах у песочницы', reward: 650, risk: 1 },
      { tx: 37, ty: 6, zone: 'garages', label: 'За 14-м синим гаражом', reward: 920, risk: 2 },
      { tx: 47, ty: 6, zone: 'garages', label: 'У ржавого гаража №21', reward: 980, risk: 2 },
      { tx: 58, ty: 6, zone: 'garages', label: 'У зелёного бокса', reward: 1050, risk: 2 },
      { tx: 38, ty: 13, zone: 'garages', label: 'Между гаражами', reward: 1100, risk: 2 },
      { tx: 50, ty: 13, zone: 'garages', label: 'У стопки покрышек', reward: 950, risk: 2 },
      { tx: 7, ty: 32, zone: 'abandoned', label: 'Лестница (СЗ)', reward: 1400, risk: 3 },
      { tx: 14, ty: 33, zone: 'abandoned', label: 'Центральный зал', reward: 1550, risk: 3 },
      { tx: 20, ty: 32, zone: 'abandoned', label: 'За кирпичами', reward: 1450, risk: 3 },
      { tx: 8, ty: 39, zone: 'abandoned', label: 'Подвал (ЮЗ)', reward: 1600, risk: 3 },
      { tx: 37, ty: 32, zone: 'pipes', label: 'Под северной трубой', reward: 980, risk: 2 },
      { tx: 45, ty: 32, zone: 'pipes', label: 'Стык теплотрассы', reward: 1120, risk: 2 },
      { tx: 39, ty: 36, zone: 'pipes', label: 'Колодец с паром', reward: 1050, risk: 2 },
      { tx: 51, ty: 37, zone: 'market', label: 'За лавкой у рынка', reward: 640, risk: 1 },
    ]),
    pickups: makePickups([
      { tx: 5, ty: 16, type: 'bottle' }, { tx: 14, ty: 18, type: 'bottle' },
      { tx: 25, ty: 8, type: 'semechki' }, { tx: 13, ty: 7, type: 'powder' },
      { tx: 35, ty: 15, type: 'bottle' }, { tx: 43, ty: 8, type: 'semechki' },
      { tx: 52, ty: 17, type: 'bottle' }, { tx: 56, ty: 7, type: 'powder' },
      { tx: 9, ty: 34, type: 'powder' }, { tx: 19, ty: 36, type: 'semechki' },
      { tx: 6, ty: 44, type: 'bottle' }, { tx: 38, ty: 29, type: 'bottle' },
      { tx: 42, ty: 40, type: 'powder' }, { tx: 59, ty: 33, type: 'bottle' },
    ]),
    npcs: [
      { id: 'baba', name: 'Баба Зина', role: 'Старшая по подъезду', ...tc(9, 9), zone: 'courtyard', skin: 'baba', greeting: 'Внучок, в подъезды заходи [E] — там и почта, и тайники есть!' },
      { id: 'boryan', name: 'Борян', role: 'Гаражный мастер', ...tc(39, 15), zone: 'garages', skin: 'boryan', greeting: 'Салам! Есть особые дела на районе — подходи за наводкой!' },
      { id: 'valera', name: 'Дядя Валера', role: 'Хозяин ларька 24ч', ...tc(56, 33), zone: 'market', skin: 'valera', greeting: 'Порошок, адидасы и даже бита на 4 удара — всё в ларьке!', isShop: true },
      { id: 'sanyok', name: 'Санёк-Гонщик', role: 'Продаёт ВАЗ-2106', ...tc(24, 18), zone: 'parking', skin: 'sanyok', greeting: 'Накопишь 20 000 ₽ — забираешь ключи и едем в Промзону!' },
    ],
    quests,
    requiredQuests: 0, // District 1 advances by buying VAZ-2106 for 20,000 ₽!
    stairwells,
    birches: [tc(3, 18), tc(11, 16), tc(22, 9), tc(34, 2), tc(61, 2), tc(2, 44), tc(25, 44), tc(35, 44), tc(61, 35)],
    carpets: [tc(12, 12), tc(24, 10)],
    lamps: [tc(7, 19), tc(20, 19), tc(27, 17), tc(35, 19), tc(49, 19), tc(44, 9), tc(13, 26), tc(34, 26), tc(56, 35), tc(14, 35)],
    carPos: tc(24, 16),
    spawnPos: tc(16, 17),
    kioskPos: tc(56, 33),
    kioskTile: { tx: 53, ty: 29 },
    patrolCarWaypoints: [tc(5, 22), tc(27, 22), tc(58, 22), tc(58, 23), tc(27, 23), tc(5, 23)],
    copRoutes: [
      [tc(12, 19), tc(22, 19), tc(22, 8), tc(14, 8), tc(14, 15)],
      [tc(35, 8), tc(50, 8), tc(61, 8), tc(61, 15), tc(46, 15), tc(35, 15)],
      [tc(6, 34), tc(14, 34), tc(18, 36), tc(14, 41), tc(6, 40)],
      [tc(36, 27), tc(46, 27), tc(46, 35), tc(42, 35), tc(35, 34), tc(35, 42)],
      [tc(50, 27), tc(50, 39), tc(59, 39), tc(59, 34)],
    ],
    themeTint: 'rgba(28, 30, 44, 0.14)',
    graffiti: { text: 'ЦОЙ ЖИВ', tx: 5, ty: 29, color: '#d96b38' },
  };
}

// =========================================================
// DISTRICT 2: ПРОМЗОНА И ПОРТ
// Goal: Complete 3 district quests -> Get in your VAZ-2106 -> Drive to Prospekt!
// =========================================================
function buildPromzona(): WorldMap {
  const tiles: TileType[][] = Array.from({ length: MAP_H }, () => Array.from({ length: MAP_W }, () => TileType.GRAVEL));
  const zoneGrid: ZoneId[][] = Array.from({ length: MAP_H }, () => Array.from({ length: MAP_W }, () => 'containers'));

  fillZone(zoneGrid, 0, 0, 32, 22, 'containers');
  fillZone(zoneGrid, 32, 0, 32, 22, 'factory');
  fillZone(zoneGrid, 0, 23, 28, 25, 'pipes');
  fillZone(zoneGrid, 28, 23, 20, 25, 'garages');
  fillZone(zoneGrid, 48, 23, 16, 25, 'market');
  fillZone(zoneGrid, 20, 14, 8, 6, 'parking');

  baseRoadCross(tiles);

  // NW: Shipping containers maze
  fillRect(tiles, 2, 2, 25, 17, TileType.ASPHALT);
  addGarage(tiles, 3, 3, 5, 3, 'blue');
  addGarage(tiles, 10, 3, 5, 3, 'rust');
  addGarage(tiles, 17, 3, 5, 3, 'green');
  addGarage(tiles, 3, 9, 5, 3, 'rust');
  addGarage(tiles, 11, 9, 6, 3, 'blue');
  addGarage(tiles, 3, 15, 5, 3, 'green');
  addGarage(tiles, 10, 15, 5, 3, 'blue');
  tiles[7][8] = TileType.TIRES;
  tiles[13][8] = TileType.TIRES;
  tiles[7][18] = TileType.WRECK_CAR;
  tiles[12][19] = TileType.BUSH;
  tiles[13][19] = TileType.BUSH;
  tiles[6][13] = TileType.PUDDLE;
  tiles[14][16] = TileType.PUDDLE;

  // Parking spot with player's own VAZ-2106!
  fillRect(tiles, 20, 14, 8, 6, TileType.ASPHALT);
  for (let x = 20; x <= 27; x += 2) tiles[14][x] = TileType.PARKING_LINE;

  // NE: Factory Цех №4 (with 2 enterable industrial doors!)
  fillRect(tiles, 34, 2, 28, 18, TileType.CONCRETE_FLOOR);
  fillRect(tiles, 35, 2, 25, 5, TileType.WALL_ABANDONED);
  tiles[6][40] = TileType.KHRUSH_DOOR; // stairwell 1
  tiles[6][54] = TileType.KHRUSH_DOOR; // stairwell 2
  tiles[6][37] = TileType.ABANDONED_WINDOW;
  tiles[6][44] = TileType.ABANDONED_WINDOW;
  tiles[6][50] = TileType.ABANDONED_WINDOW;
  tiles[6][57] = TileType.ABANDONED_WINDOW;
  // Interior factory machinery / brick walls
  fillRect(tiles, 36, 11, 6, 2, TileType.PIPE_H);
  fillRect(tiles, 46, 11, 6, 2, TileType.WALL_ABANDONED);
  fillRect(tiles, 55, 11, 5, 2, TileType.PIPE_H);
  tiles[15][39] = TileType.BRICKS;
  tiles[15][50] = TileType.TIRES;
  tiles[16][58] = TileType.DUMPSTER;
  tiles[8][47] = TileType.PUDDLE;
  tiles[14][44] = TileType.STAIRS_DARK;
  tiles[14][53] = TileType.STAIRS_DARK;

  // SW: Industrial Pipes yard
  fillRect(tiles, 2, 26, 26, 20, TileType.DIRT);
  fillRect(tiles, 5, 30, 8, 1, TileType.PIPE_H);
  fillRect(tiles, 16, 30, 9, 1, TileType.PIPE_H);
  fillRect(tiles, 5, 37, 10, 1, TileType.PIPE_H);
  fillRect(tiles, 18, 37, 7, 1, TileType.PIPE_H);
  fillRect(tiles, 10, 32, 1, 3, TileType.PIPE_V);
  fillRect(tiles, 21, 32, 1, 3, TileType.PIPE_V);
  tiles[28][4] = TileType.BUSH;
  tiles[28][5] = TileType.BUSH;
  tiles[41][14] = TileType.BUSH;
  tiles[41][15] = TileType.BUSH;
  tiles[43][7] = TileType.WRECK_CAR;
  tiles[34][15] = TileType.PUDDLE;
  tiles[42][22] = TileType.DUMPSTER;

  // SC: Port garages & stash
  fillRect(tiles, 34, 26, 14, 20, TileType.GRAVEL);
  addGarage(tiles, 36, 28, 4, 3, 'rust');
  addGarage(tiles, 42, 28, 4, 3, 'blue');
  addGarage(tiles, 36, 37, 4, 3, 'green');
  addGarage(tiles, 42, 37, 4, 3, 'rust');
  tiles[33][38] = TileType.TIRES;
  tiles[33][44] = TileType.WRECK_CAR;
  tiles[43][39] = TileType.BUSH;

  // SE: Market Kiosk
  fillRect(tiles, 49, 26, 14, 20, TileType.ASPHALT);
  fillRect(tiles, 53, 29, 7, 4, TileType.KIOSK);
  tiles[36][51] = TileType.BENCH;
  tiles[40][52] = TileType.DUMPSTER;
  tiles[38][61] = TileType.BUSH;

  const stairwells: StairwellDef[] = [
    {
      id: 'st_p1',
      doorTx: 40,
      doorTy: 6,
      title: 'Диспетчерская №1',
      subtitle: 'Цех №4 · Промзона',
      wallColor: '#6d6b64',
      paintColor: '#5c4b32',
      graffiti: 'МАШУТЬ БИТОЙ',
      loots: [
        { id: 'p1_mb', kind: 'mailbox', x: 78, y: 68, label: 'Ящики рабочих', used: false, cashReward: 780 },
        { id: 'p1_st', kind: 'stash', x: 248, y: 80, label: 'Заводской тайник', used: false, cashReward: 1650, powderReward: 3 },
        { id: 'p1_npc', kind: 'npc', x: 160, y: 120, label: 'Механик Толян', used: false, npcName: 'Толян', npcText: 'В порту менты злее. Затаривайся битой в ларьке и беги по трубам!', cashReward: 350 },
      ],
    },
    {
      id: 'st_p2',
      doorTx: 54,
      doorTy: 6,
      title: 'Подсобка №2',
      subtitle: 'Склад «Тайда» · Промзона',
      wallColor: '#666a70',
      paintColor: '#365466',
      graffiti: '97 ПОРТ',
      loots: [
        { id: 'p2_pw', kind: 'powder', x: 82, y: 118, label: 'Паллета порошка', used: false, powderReward: 4 },
        { id: 'p2_st', kind: 'stash', x: 246, y: 126, label: 'Сейф бригадира', used: false, cashReward: 1950 },
      ],
    },
  ];

  const quests: QuestDef[] = [
    {
      id: 'p_q1',
      npcId: 'boryan',
      title: 'Портовая партия',
      desc: 'Разложи 3 пакета среди Контейнеров.',
      kind: 'drops',
      zoneTarget: 'containers',
      requiredCount: 3,
      reward: 2900,
    },
    {
      id: 'p_q2',
      npcId: 'sanyok',
      title: '★ Разборка битой',
      desc: 'Оглуши битой [F] 3 ментов в Промзоне!',
      kind: 'stun_cops',
      zoneTarget: 'any',
      requiredCount: 3,
      reward: 3800,
      isSpecial: true,
    },
    {
      id: 'p_q3',
      npcId: 'baba',
      title: '★ Чистый цех',
      desc: 'Собери 2 тайника внутри подъездов Цеха №4!',
      kind: 'stairwell_loot',
      zoneTarget: 'any',
      requiredCount: 2,
      reward: 3600,
      isSpecial: true,
    },
    {
      id: 'p_q4',
      npcId: 'boryan',
      title: '★ Гонка по трубам',
      desc: 'Успей разложить 3 пакета у Теплотрассы за 60 сек!',
      kind: 'timed_drops',
      zoneTarget: 'pipes',
      requiredCount: 3,
      reward: 4500,
      timeLimitSec: 60,
      isSpecial: true,
    },
  ];

  return {
    district: 'promzona',
    tiles,
    zoneGrid,
    dropSpots: makeDropSpots([
      { tx: 6, ty: 6, zone: 'containers', label: 'За синим контейнером', reward: 1150, risk: 2 },
      { tx: 14, ty: 6, zone: 'containers', label: 'Между баржами', reward: 1250, risk: 2 },
      { tx: 20, ty: 7, zone: 'containers', label: 'У зелёного бокса', reward: 1300, risk: 2 },
      { tx: 7, ty: 12, zone: 'containers', label: 'За ржавым ящиком', reward: 1200, risk: 2 },
      { tx: 15, ty: 13, zone: 'containers', label: 'Под краном', reward: 1350, risk: 3 },
      { tx: 37, ty: 8, zone: 'factory', label: 'У входа в Цех №4', reward: 1400, risk: 3 },
      { tx: 49, ty: 9, zone: 'factory', label: 'У кирпичной стены', reward: 1500, risk: 3 },
      { tx: 58, ty: 14, zone: 'factory', label: 'Возле мусорки цеха', reward: 1450, risk: 3 },
      { tx: 8, ty: 32, zone: 'pipes', label: 'Под тепловой трубой', reward: 1250, risk: 2 },
      { tx: 19, ty: 32, zone: 'pipes', label: 'Вентиль №7', reward: 1300, risk: 2 },
      { tx: 11, ty: 39, zone: 'pipes', label: 'В кустах за трубами', reward: 1200, risk: 2 },
      { tx: 21, ty: 40, zone: 'pipes', label: 'У разбитой тачки', reward: 1400, risk: 3 },
      { tx: 39, ty: 32, zone: 'garages', label: 'Между док-гаражами', reward: 1300, risk: 2 },
      { tx: 44, ty: 41, zone: 'garages', label: 'У дальнего бокса', reward: 1250, risk: 2 },
    ]),
    pickups: makePickups([
      { tx: 9, ty: 4, type: 'bottle' }, { tx: 18, ty: 11, type: 'powder' },
      { tx: 22, ty: 4, type: 'semechki' }, { tx: 42, ty: 15, type: 'bottle' },
      { tx: 56, ty: 10, type: 'powder' }, { tx: 60, ty: 8, type: 'semechki' },
      { tx: 7, ty: 40, type: 'bottle' }, { tx: 16, ty: 34, type: 'powder' },
      { tx: 35, ty: 42, type: 'bottle' }, { tx: 46, ty: 34, type: 'semechki' },
      { tx: 58, ty: 37, type: 'bottle' },
    ]),
    npcs: [
      { id: 'boryan', name: 'Бригадир Жора', role: 'Хозяин контейнеров', ...tc(17, 17), zone: 'containers', skin: 'boryan', greeting: 'Добро пожаловать в Промзону! Выполни 3 задания района — и рви в Центр!' },
      { id: 'sanyok', name: 'Санёк-Гонщик', role: 'Штурман ВАЗ-2106', ...tc(24, 18), zone: 'parking', skin: 'sanyok', greeting: 'Шестёрка заправлена! Как закроешь 3 дела района — жми [E] у тачки!' },
      { id: 'baba', name: 'Тётя Люда', role: 'Вахтёрша цеха', ...tc(39, 9), zone: 'factory', skin: 'baba', greeting: 'В диспетчерской и подсобке полно тайников. Заходи [E]!' },
      { id: 'valera', name: 'Дядя Валера', role: 'Филиал Ларька 24ч', ...tc(56, 33), zone: 'market', skin: 'valera', greeting: 'Я тут тоже ларёк открыл! Порошок и биты свежие!', isShop: true },
    ],
    quests,
    requiredQuests: 3,
    stairwells,
    birches: [tc(3, 18), tc(26, 4), tc(34, 44), tc(61, 44), tc(2, 27)],
    carpets: [],
    lamps: [tc(8, 19), tc(20, 19), tc(42, 8), tc(54, 8), tc(14, 26), tc(40, 26), tc(56, 35), tc(40, 35)],
    carPos: tc(24, 16),
    spawnPos: tc(22, 18),
    kioskPos: tc(56, 33),
    kioskTile: { tx: 53, ty: 29 },
    patrolCarWaypoints: [tc(5, 22), tc(27, 22), tc(58, 22), tc(58, 23), tc(27, 23), tc(5, 23)],
    copRoutes: [
      [tc(9, 7), tc(23, 7), tc(23, 13), tc(9, 13)],
      [tc(35, 9), tc(59, 9), tc(59, 17), tc(35, 17)],
      [tc(4, 34), tc(24, 34), tc(24, 42), tc(4, 42)],
      [tc(35, 34), tc(47, 34), tc(47, 43), tc(35, 43)],
      [tc(50, 27), tc(50, 40), tc(60, 40), tc(60, 34)],
      [tc(18, 19), tc(3, 19), tc(3, 7), tc(18, 7)],
    ],
    themeTint: 'rgba(42, 32, 22, 0.16)',
    graffiti: { text: 'ПОРТ 97', tx: 36, ty: 2, color: '#e6b84d' },
  };
}

// =========================================================
// DISTRICT 3: ЦЕНТРАЛЬНЫЙ ПРОСПЕКТ (ФИНАЛ!)
// Goal: Complete 3 final district quests -> Hop in VAZ-2106 -> Victory!
// =========================================================
function buildProspekt(): WorldMap {
  const tiles: TileType[][] = Array.from({ length: MAP_H }, () => Array.from({ length: MAP_W }, () => TileType.SIDEWALK));
  const zoneGrid: ZoneId[][] = Array.from({ length: MAP_H }, () => Array.from({ length: MAP_W }, () => 'square'));

  fillZone(zoneGrid, 0, 0, 32, 22, 'courtyard');
  fillZone(zoneGrid, 32, 0, 32, 22, 'square');
  fillZone(zoneGrid, 0, 23, 28, 25, 'tramway');
  fillZone(zoneGrid, 28, 23, 20, 25, 'abandoned');
  fillZone(zoneGrid, 48, 23, 16, 25, 'market');
  fillZone(zoneGrid, 20, 14, 8, 6, 'parking');

  baseRoadCross(tiles);

  // NW: Grand Stalinka Courtyard
  fillRect(tiles, 2, 2, 25, 17, TileType.ASPHALT);
  fillRect(tiles, 3, 2, 23, 5, TileType.WALL_KHRUSH);
  tiles[6][7] = TileType.KHRUSH_DOOR;
  tiles[6][19] = TileType.KHRUSH_DOOR;
  for (const x of [4, 5, 9, 10, 13, 15, 17, 21, 23]) tiles[6][x] = TileType.KHRUSH_WINDOW;
  tiles[8][6] = TileType.BENCH;
  tiles[8][14] = TileType.BENCH;
  tiles[8][21] = TileType.BENCH;
  fillRect(tiles, 5, 11, 10, 5, TileType.GRASS);
  tiles[11][5] = TileType.BUSH;
  tiles[15][5] = TileType.BUSH;
  tiles[11][14] = TileType.BUSH;
  tiles[15][14] = TileType.BUSH;
  tiles[13][9] = TileType.PUDDLE;

  // Parking for VAZ-2106
  fillRect(tiles, 20, 14, 8, 6, TileType.ASPHALT);
  for (let x = 20; x <= 27; x += 2) tiles[14][x] = TileType.PARKING_LINE;

  // NE: Central Square & Arches
  fillRect(tiles, 34, 2, 28, 18, TileType.SIDEWALK);
  fillRect(tiles, 44, 7, 8, 6, TileType.GRASS);
  fillRect(tiles, 46, 9, 4, 2, TileType.PUDDLE); // fountain!
  fillRect(tiles, 36, 2, 24, 3, TileType.WALL_KHRUSH);
  tiles[4][48] = TileType.KHRUSH_DOOR; // 3rd grand stairwell!
  tiles[4][40] = TileType.KHRUSH_WINDOW;
  tiles[4][44] = TileType.KHRUSH_WINDOW;
  tiles[4][52] = TileType.KHRUSH_WINDOW;
  tiles[4][56] = TileType.KHRUSH_WINDOW;
  tiles[8][38] = TileType.BENCH;
  tiles[8][57] = TileType.BENCH;
  tiles[15][38] = TileType.BENCH;
  tiles[15][57] = TileType.BENCH;
  tiles[11][36] = TileType.BUSH;
  tiles[11][59] = TileType.BUSH;
  addGarage(tiles, 35, 15, 4, 3, 'blue');
  addGarage(tiles, 57, 15, 4, 3, 'rust');

  // SW: Tramway Avenue
  fillRect(tiles, 2, 26, 26, 20, TileType.ASPHALT);
  fillRect(tiles, 2, 32, 26, 1, TileType.PIPE_H); // tram rail aesthetic barrier
  fillRect(tiles, 2, 39, 26, 1, TileType.PIPE_H);
  // Gaps to cross tracks
  fillRect(tiles, 10, 32, 3, 1, TileType.ASPHALT);
  fillRect(tiles, 20, 32, 3, 1, TileType.ASPHALT);
  fillRect(tiles, 6, 39, 3, 1, TileType.ASPHALT);
  fillRect(tiles, 16, 39, 3, 1, TileType.ASPHALT);
  tiles[28][5] = TileType.BENCH;
  tiles[28][22] = TileType.BENCH;
  tiles[35][4] = TileType.BUSH;
  tiles[35][24] = TileType.BUSH;
  tiles[43][12] = TileType.DUMPSTER;

  // SC: Old Courtyard Ruin
  fillRect(tiles, 34, 26, 14, 20, TileType.CONCRETE_FLOOR);
  fillRect(tiles, 35, 29, 11, 1, TileType.WALL_ABANDONED);
  fillRect(tiles, 35, 29, 1, 11, TileType.WALL_ABANDONED);
  fillRect(tiles, 45, 29, 1, 11, TileType.WALL_ABANDONED);
  fillRect(tiles, 39, 29, 3, 1, TileType.CONCRETE_FLOOR);
  tiles[34][40] = TileType.BRICKS;
  tiles[37][37] = TileType.STAIRS_DARK;
  tiles[37][43] = TileType.STAIRS_DARK;
  tiles[43][40] = TileType.BUSH;

  // SE: Market Kiosk
  fillRect(tiles, 49, 26, 14, 20, TileType.ASPHALT);
  fillRect(tiles, 53, 29, 7, 4, TileType.KIOSK);
  tiles[36][51] = TileType.BENCH;
  tiles[40][52] = TileType.DUMPSTER;
  tiles[38][61] = TileType.BUSH;

  const stairwells: StairwellDef[] = [
    {
      id: 'st_c1',
      doorTx: 7,
      doorTy: 6,
      title: 'Парадная №1',
      subtitle: 'Центральный проспект, 4',
      wallColor: '#8d8478',
      paintColor: '#3f5a75',
      graffiti: 'ЛЕГЕНДА',
      loots: [
        { id: 'c1_mb', kind: 'mailbox', x: 76, y: 68, label: 'Элитные ящики', used: false, cashReward: 1100 },
        { id: 'c1_st', kind: 'stash', x: 248, y: 74, label: 'Сейф управдома', used: false, cashReward: 2100, powderReward: 3 },
      ],
    },
    {
      id: 'st_c2',
      doorTx: 19,
      doorTy: 6,
      title: 'Парадная №2',
      subtitle: 'Центральный проспект, 4',
      wallColor: '#867e73',
      paintColor: '#5c3d4f',
      graffiti: 'ВАЗ 2106',
      loots: [
        { id: 'c2_pw', kind: 'powder', x: 84, y: 120, label: 'Коробка «Ариэля»', used: false, powderReward: 4 },
        { id: 'c2_npc', kind: 'npc', x: 165, y: 105, label: 'Бабуля Анна', used: false, npcName: 'Бабуля Анна', npcText: 'Какой вежливый молодой человек! Возьми на бензин для своей шестёрочки.', cashReward: 950 },
      ],
    },
    {
      id: 'st_c3',
      doorTx: 48,
      doorTy: 4,
      title: 'Дом у Фонтана',
      subtitle: 'Площадь Победы, 1',
      wallColor: '#7a787c',
      paintColor: '#2f594c',
      graffiti: 'ФИНАЛ 97',
      loots: [
        { id: 'c3_st', kind: 'stash', x: 244, y: 112, label: 'Тайник за мрамором', used: false, cashReward: 2600, powderReward: 2 },
        { id: 'c3_mb', kind: 'mailbox', x: 82, y: 68, label: 'Старая почта', used: false, cashReward: 1200 },
      ],
    },
  ];

  const quests: QuestDef[] = [
    {
      id: 'c_q1',
      npcId: 'baba',
      title: '★ Тихий проспект',
      desc: 'Разложи 3 пакета на Площади, не попавшись ментам!',
      kind: 'stealth_drops',
      zoneTarget: 'square',
      requiredCount: 3,
      reward: 4200,
      isSpecial: true,
    },
    {
      id: 'c_q2',
      npcId: 'sanyok',
      title: '★ Выручай битой',
      desc: 'Оглуши битой [F] 3 патрульных на Проспекте!',
      kind: 'stun_cops',
      zoneTarget: 'any',
      requiredCount: 3,
      reward: 4500,
      isSpecial: true,
    },
    {
      id: 'c_q3',
      npcId: 'boryan',
      title: '★ Рейд по парадным',
      desc: 'Обчисти 3 тайника/ящика внутри парадных [E]!',
      kind: 'stairwell_loot',
      zoneTarget: 'any',
      requiredCount: 3,
      reward: 4800,
      isSpecial: true,
    },
    {
      id: 'c_q4',
      npcId: 'boryan',
      title: '★ Трамвайный экспресс',
      desc: 'Разложи 3 пакета у Трамвайных путей за 60 сек!',
      kind: 'timed_drops',
      zoneTarget: 'tramway',
      requiredCount: 3,
      reward: 5000,
      timeLimitSec: 60,
      isSpecial: true,
    },
  ];

  return {
    district: 'prospekt',
    tiles,
    zoneGrid,
    dropSpots: makeDropSpots([
      { tx: 9, ty: 8, zone: 'courtyard', label: 'За скамейкой парадной', reward: 1450, risk: 2 },
      { tx: 16, ty: 8, zone: 'courtyard', label: 'У арки Сталинки', reward: 1500, risk: 2 },
      { tx: 8, ty: 14, zone: 'courtyard', label: 'В клумбе у дома', reward: 1400, risk: 2 },
      { tx: 40, ty: 8, zone: 'square', label: 'Скамейка у фонтана', reward: 1700, risk: 3 },
      { tx: 55, ty: 8, zone: 'square', label: 'У памятника', reward: 1750, risk: 3 },
      { tx: 47, ty: 15, zone: 'square', label: 'Южный край площади', reward: 1650, risk: 3 },
      { tx: 59, ty: 13, zone: 'square', label: 'У киоска прессы', reward: 1600, risk: 2 },
      { tx: 7, ty: 29, zone: 'tramway', label: 'Остановка «Центр»', reward: 1550, risk: 2 },
      { tx: 18, ty: 35, zone: 'tramway', label: 'Между рельсами', reward: 1800, risk: 3 },
      { tx: 22, ty: 42, zone: 'tramway', label: 'У старого столба', reward: 1550, risk: 2 },
      { tx: 12, ty: 42, zone: 'tramway', label: 'За баком у путей', reward: 1500, risk: 2 },
      { tx: 40, ty: 36, zone: 'abandoned', label: 'В руине за аркой', reward: 1850, risk: 3 },
      { tx: 43, ty: 32, zone: 'abandoned', label: 'У разбитой стены', reward: 1750, risk: 3 },
    ]),
    pickups: makePickups([
      { tx: 4, ty: 12, type: 'bottle' }, { tx: 17, ty: 11, type: 'semechki' },
      { tx: 37, ty: 6, type: 'powder' }, { tx: 59, ty: 6, type: 'bottle' },
      { tx: 47, ty: 6, type: 'semechki' }, { tx: 5, ty: 35, type: 'powder' },
      { tx: 25, ty: 30, type: 'bottle' }, { tx: 15, ty: 44, type: 'semechki' },
      { tx: 36, ty: 42, type: 'powder' }, { tx: 58, ty: 37, type: 'bottle' },
    ]),
    npcs: [
      { id: 'baba', name: 'Зоя Петровна', role: 'Управдом Проспекта', ...tc(12, 9), zone: 'courtyard', skin: 'baba', greeting: 'Самый центр! Закрой 3 особых дела — и легендой уедешь в закат!' },
      { id: 'boryan', name: 'Борян-Старший', role: 'Смотрящий за площадью', ...tc(42, 16), zone: 'square', skin: 'boryan', greeting: 'Заходи в парадные [E], там солидные тайники!' },
      { id: 'sanyok', name: 'Санёк-Гонщик', role: 'У твоей Шестёрки', ...tc(24, 18), zone: 'parking', skin: 'sanyok', greeting: 'Остался финальный рывок! 3 дела — и уходим в легенды!' },
      { id: 'valera', name: 'Дядя Валера', role: 'Центральный Ларёк 24ч', ...tc(56, 33), zone: 'market', skin: 'valera', greeting: 'Всему району от Валеры привет! Бери порошок и биту!', isShop: true },
    ],
    quests,
    requiredQuests: 3,
    stairwells,
    birches: [tc(4, 18), tc(26, 9), tc(34, 6), tc(61, 6), tc(34, 27), tc(61, 43), tc(3, 44)],
    carpets: [tc(11, 13)],
    lamps: [tc(7, 19), tc(20, 19), tc(42, 10), tc(54, 10), tc(14, 26), tc(28, 35), tc(40, 26), tc(56, 35), tc(13, 36)],
    carPos: tc(24, 16),
    spawnPos: tc(22, 18),
    kioskPos: tc(56, 33),
    kioskTile: { tx: 53, ty: 29 },
    patrolCarWaypoints: [tc(5, 22), tc(27, 22), tc(58, 22), tc(58, 23), tc(27, 23), tc(5, 23)],
    copRoutes: [
      [tc(6, 10), tc(20, 10), tc(20, 18), tc(6, 18)],
      [tc(37, 6), tc(58, 6), tc(58, 13), tc(37, 13)],
      [tc(36, 18), tc(54, 18), tc(54, 13), tc(36, 13)],
      [tc(4, 30), tc(24, 30), tc(24, 36), tc(4, 36)],
      [tc(6, 42), tc(24, 42), tc(24, 35), tc(6, 35)],
      [tc(37, 32), tc(43, 32), tc(43, 43), tc(37, 43)],
      [tc(50, 27), tc(50, 40), tc(60, 40), tc(60, 34)],
    ],
    themeTint: 'rgba(20, 26, 48, 0.20)',
    graffiti: { text: 'ЦЕНТР 97', tx: 37, ty: 29, color: '#74c0fc' },
  };
}

export function createDistrictMap(district: DistrictId): WorldMap {
  if (district === 'promzona') return buildPromzona();
  if (district === 'prospekt') return buildProspekt();
  return buildZarechye();
}
