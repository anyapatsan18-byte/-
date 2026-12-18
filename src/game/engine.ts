import {
  createDistrictMap,
  isHideTile,
  isOpaqueTile,
  isSolidTile,
  type WorldMap,
} from './map';
import { RetroAudio } from './sound';
import { buildSpriteBank, type SpriteBank } from './sprites';
import {
  BAT_PRICE,
  DISTRICT_NAMES,
  DISTRICT_ORDER,
  GOAL_CASH,
  MAP_H,
  MAP_W,
  MAX_BAT_USES,
  TILE_SIZE,
  TileType,
  ZONE_NAMES,
  type ActiveQuest,
  type AmbientLeaf,
  type CopEntity,
  type Direction,
  type DistrictId,
  type DropSpot,
  type FloatingText,
  type GamePhase,
  type HudSnapshot,
  type Particle,
  type PatrolCar,
  type QuestDef,
  type SaveData,
  type StairwellDef,
  type TrackId,
  type UpgradeState,
  type ZoneId,
} from './types';

const SAVE_KEY = 'patsan_poroshok_2106_save_v2';
const VIRTUAL_H = 248;
const STAIR_W = 320;
const STAIR_H = 224;

const COP_SHOUTS = [
  'СТОЯТЬ!',
  'А НУ СТОП!',
  'ЧЁ В ПАКЕТЕ?!',
  'Э, СЮДА ИДИ!',
  'НЕ БЕГАЙ!',
  'ПОРОШОК ПОКАЖЬ!',
];

const ZONE_RISK_REWARD: Record<ZoneId, [number, number]> = {
  courtyard: [520, 740],
  market: [580, 780],
  garages: [920, 1250],
  pipes: [980, 1320],
  abandoned: [1350, 1680],
  parking: [600, 780],
  containers: [1150, 1450],
  factory: [1380, 1680],
  tramway: [1520, 1850],
  square: [1600, 1950],
};

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function angleToDir(a: number): Direction {
  const deg = (a * 180) / Math.PI;
  if (deg >= -45 && deg <= 45) return 'right';
  if (deg > 45 && deg < 135) return 'down';
  if (deg < -45 && deg > -135) return 'up';
  return 'left';
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private sprites: SpriteBank;
  private map: WorldMap;
  public audio: RetroAudio;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private rafId: number | null = null;
  private lastTime = 0;
  private hudTimer = 0;
  private animTime = 0;

  // Virtual framebuffer
  private viewW = 420;
  private viewH = VIRTUAL_H;
  private camX = 0;
  private camY = 0;
  private shakeTimer = 0;
  private shakeAmp = 0;
  private damageFlash = 0;
  private hitstopTimer = 0;

  // Game campaign state
  private phase: GamePhase = 'TITLE';
  private district: DistrictId = 'zarechye';
  private ownsCar = false;
  private districtQuestsDone = 0;
  private transitionTimer = 0;
  private transitionTarget: DistrictId | null = null;

  // Player economy & gear
  private cash = 0;
  private packets = 6;
  private batUses = 0;
  private hearts = 3;
  private maxHearts = 3;
  private stamina = 100;
  private semechkiBoost = 0;
  private upgrades: UpgradeState = { sneakersLevel: 0, bagLevel: 0, stealthLevel: 0 };

  // Bat swing animation
  private batSwingTimer = 0;
  private batSwingAngle = 0;

  // Stairwell interior state
  private activeStairwell: StairwellDef | null = null;
  private outsideReturnX = 0;
  private outsideReturnY = 0;
  private inX = STAIR_W / 2;
  private inY = STAIR_H - 38;

  // Stats
  private totalDrops = 0;
  private totalEscapes = 0;
  private totalCaught = 0;
  private totalStuns = 0;
  private stairwellsVisited = 0;
  private bottlesCollected = 0;
  private questsCompleted = 0;
  private elapsedSec = 0;
  private completedQuestIds: string[] = [];
  private visitedStairwellIds = new Set<string>();

  // Player exterior
  private px = 0;
  private py = 0;
  private pDir: Direction = 'down';
  private pWalkPhase = 0;
  private pFootstepTimer = 0;
  private isSquatting = false;
  private isHidden = false;
  private invulnTimer = 0;
  private currentZone: ZoneId = 'courtyard';

  // Interaction / placing
  private placingSpotId: string | null = null;
  private placingProgress = 0;
  private activeQuest: ActiveQuest | null = null;
  private dynamicQuestCounter = 0;

  // Wanted / Chase
  private isChased = false;
  private heat = 0;
  private escapeTimer = 0;
  private escapeDuration = 6.5;

  // Entities
  private cops: CopEntity[] = [];
  private patrolCar: PatrolCar;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private leaves: AmbientLeaf[] = [];

  // Feedback UI
  private toast: { text: string; tone: 'good' | 'warn' | 'bad' | 'info'; timer: number } | null = null;
  private dialogue: { speaker: string; text: string; timer: number } | null = null;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchSprint = false;
  private hasSaveFlag = false;

  // Victory / Transition car drive animation
  private victoryCarX = 0;
  private victoryCarY = 0;
  private victorySmokeTimer = 0;

  // Precomputed static district map
  private worldCanvas: HTMLCanvasElement;
  private worldCtx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.onHudUpdate = onHudUpdate;

    this.sprites = buildSpriteBank();
    this.map = createDistrictMap('zarechye');
    this.audio = new RetroAudio();

    this.worldCanvas = document.createElement('canvas');
    this.worldCanvas.width = MAP_W * TILE_SIZE;
    this.worldCanvas.height = MAP_H * TILE_SIZE;
    this.worldCtx = this.worldCanvas.getContext('2d')!;
    this.worldCtx.imageSmoothingEnabled = false;

    this.patrolCar = this.createPatrolCar();
    this.bakeStaticWorld();
    this.initAmbientLeaves();
    this.initCops();
    this.resetDropSpots();
    this.hasSaveFlag = this.checkHasSave();

    const saved = this.readSave();
    if (saved?.trackId) this.audio.setTrack(saved.trackId);

    this.px = this.map.carPos.x - 36;
    this.py = this.map.carPos.y + 18;
    this.isSquatting = true;
    this.camX = this.map.carPos.x - this.viewW / 2;
    this.camY = this.map.carPos.y - this.viewH / 2;

    this.bindEvents();
    this.resize();
    this.emitHud();
  }

  public setMinimapCanvas(c: HTMLCanvasElement | null): void {
    this.minimapCanvas = c;
    this.minimapCtx = c ? c.getContext('2d') : null;
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopMusic();
    this.unbindEvents();
  }

  // ===== PUBLIC CONTROLS =====

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.startMusic();
    this.audio.setPaused(false);

    this.district = 'zarechye';
    this.ownsCar = false;
    this.districtQuestsDone = 0;
    this.transitionTarget = null;
    this.activeStairwell = null;
    this.cash = 0;
    this.upgrades = { sneakersLevel: 0, bagLevel: 0, stealthLevel: 0 };
    this.packets = this.getMaxPackets();
    this.batUses = 0;
    this.hearts = 3;
    this.maxHearts = 3;
    this.stamina = 100;
    this.semechkiBoost = 0;
    this.totalDrops = 0;
    this.totalEscapes = 0;
    this.totalCaught = 0;
    this.totalStuns = 0;
    this.stairwellsVisited = 0;
    this.bottlesCollected = 0;
    this.questsCompleted = 0;
    this.elapsedSec = 0;
    this.completedQuestIds = [];
    this.visitedStairwellIds.clear();
    this.activeQuest = null;

    this.loadDistrict('zarechye', true);
    this.showToast('Цель: накопи 20 000 ₽ и купи ВАЗ-2106!', 'info');
    this.phase = 'PLAYING';
    this.saveGame();
    this.emitHud();
  }

  public continueSavedGame(): void {
    const s = this.readSave();
    if (!s) {
      this.startNewGame();
      return;
    }
    this.audio.unlock();
    this.audio.startMusic();
    this.audio.setPaused(false);
    if (s.trackId) this.audio.setTrack(s.trackId);

    this.district = s.district || 'zarechye';
    this.ownsCar = Boolean(s.ownsCar);
    this.districtQuestsDone = s.districtQuestsDone || 0;
    this.cash = s.cash;
    this.upgrades = s.upgrades || { sneakersLevel: 0, bagLevel: 0, stealthLevel: 0 };
    this.packets = Math.max(0, Math.min(s.packets, this.getMaxPackets()));
    this.batUses = Math.max(0, Math.min(MAX_BAT_USES, s.batUses || 0));
    this.hearts = Math.max(1, s.hearts);
    this.maxHearts = s.maxHearts || 3;
    this.totalDrops = s.totalDrops || 0;
    this.totalEscapes = s.totalEscapes || 0;
    this.totalCaught = s.totalCaught || 0;
    this.totalStuns = s.totalStuns || 0;
    this.stairwellsVisited = s.stairwellsVisited || 0;
    this.bottlesCollected = s.bottlesCollected || 0;
    this.questsCompleted = s.questsCompleted || 0;
    this.elapsedSec = s.elapsedSec || 0;
    this.completedQuestIds = s.completedQuestIds || [];
    this.activeStairwell = null;
    this.transitionTarget = null;

    this.loadDistrict(this.district, true);
    this.phase = 'PLAYING';
    this.showToast(`С возвращением в район: ${DISTRICT_NAMES[this.district]}!`, 'info');
    this.emitHud();
  }

  private loadDistrict(d: DistrictId, silentQuest = false): void {
    this.district = d;
    this.map = createDistrictMap(d);
    this.bakeStaticWorld();
    this.patrolCar = this.createPatrolCar();
    this.initCops();
    this.resetDropSpots();
    this.particles = [];
    this.floatingTexts = [];
    this.dialogue = null;
    this.activeStairwell = null;
    this.isChased = false;
    this.heat = 0;
    this.escapeTimer = 0;
    this.placingSpotId = null;
    this.placingProgress = 0;
    this.isSquatting = false;
    this.invulnTimer = 2.0;

    this.px = this.map.spawnPos.x;
    this.py = this.map.spawnPos.y;
    this.pDir = 'down';
    this.camX = this.px - this.viewW / 2;
    this.camY = this.py - this.viewH / 2;
    this.clampCamera();

    const nextQ = this.map.quests.find((q) => !this.completedQuestIds.includes(q.id));
    if (nextQ) {
      this.acceptQuest(nextQ, silentQuest);
    } else {
      this.startDynamicQuest(silentQuest);
    }
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.audio.setPaused(true);
      this.emitHud();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.audio.setPaused(false);
      this.emitHud();
    } else if (this.phase === 'SHOP') {
      this.closeShop();
    }
  }

  public closeShop(): void {
    if (this.phase === 'SHOP') {
      this.phase = 'PLAYING';
      this.audio.setPaused(false);
      this.emitHud();
    }
  }

  public openShop(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'SHOP';
      this.audio.setPaused(true);
      this.placingSpotId = null;
      this.placingProgress = 0;
      this.emitHud();
    }
  }

  public cycleTrack(): void {
    const order: TrackId[] = ['khrushchevka', 'rave', 'chanson'];
    const cur = this.audio.getTrack();
    this.setTrack(order[(order.indexOf(cur) + 1) % order.length]);
  }

  public setTrack(id: TrackId): void {
    this.audio.unlock();
    this.audio.setTrack(id);
    if (this.phase !== 'TITLE') {
      const titles: Record<TrackId, string> = {
        khrushchevka: 'Хрущёвка 97',
        rave: 'Рейв у Гаражей',
        chanson: 'Чёткий Шансон',
      };
      this.showToast(`Кассета: ${titles[id]}`, 'info');
    }
    this.saveGame();
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public setTouchInput(x: number, y: number, sprint: boolean): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
    this.touchSprint = sprint;
  }

  public triggerInteract(): void {
    if (this.phase !== 'PLAYING') return;
    this.handleInteractPress();
  }

  public triggerSwingBat(): void {
    if (this.phase !== 'PLAYING') return;
    this.swingBat();
  }

  public toggleSquat(): void {
    if (this.phase !== 'PLAYING') return;
    this.isSquatting = !this.isSquatting;
    this.audio.playSquat();
    const ox = this.activeStairwell ? this.inX : this.px;
    const oy = this.activeStairwell ? this.inY : this.py;
    this.spawnDust(ox, oy + 8, 4);
    this.emitHud();
  }

  public buyShopItem(itemId: 'refill' | 'bat' | 'sneakers' | 'bag' | 'stealth' | 'semechki' | 'heart'): void {
    const maxP = this.getMaxPackets();
    if (itemId === 'refill') {
      const missing = maxP - this.packets;
      if (missing <= 0) {
        this.audio.playError();
        this.showToast('Рюкзак уже полный!', 'warn');
        return;
      }
      const cost = this.cash < 150 && this.packets === 0 ? 0 : Math.min(missing * 40, 220);
      if (this.cash < cost) {
        this.audio.playError();
        this.showToast('Не хватает рублей!', 'bad');
        return;
      }
      this.cash -= cost;
      this.packets = maxP;
      this.audio.playBuy();
      this.showToast(cost === 0 ? 'Взял порошок в долг у Валеры!' : `Затарился порошком (+${missing})!`, 'good');
    } else if (itemId === 'bat') {
      if (this.batUses >= MAX_BAT_USES) {
        this.audio.playError();
        this.showToast('Бита уже целая (4/4)!', 'warn');
        return;
      }
      if (this.cash < BAT_PRICE) {
        this.audio.playError();
        this.showToast(`Не хватает на биту (${BAT_PRICE} ₽)!`, 'bad');
        return;
      }
      this.cash -= BAT_PRICE;
      this.batUses = MAX_BAT_USES;
      this.audio.playBuy();
      this.showToast('Купил биту! Жми [F] рядом с ментом!', 'good');
    } else if (itemId === 'sneakers') {
      if (this.upgrades.sneakersLevel >= 3) return;
      const cost = [1100, 2100, 3400][this.upgrades.sneakersLevel];
      if (this.cash < cost) {
        this.audio.playError();
        this.showToast('Не хватает на адидасы!', 'bad');
        return;
      }
      this.cash -= cost;
      this.upgrades.sneakersLevel++;
      this.audio.playBuy();
      this.showToast('Новые кроссы! Бегаешь быстрее!', 'good');
    } else if (itemId === 'bag') {
      if (this.upgrades.bagLevel >= 3) return;
      const cost = [850, 1700, 2800][this.upgrades.bagLevel];
      if (this.cash < cost) {
        this.audio.playError();
        this.showToast('Не хватает на рюкзак!', 'bad');
        return;
      }
      this.cash -= cost;
      this.upgrades.bagLevel++;
      this.packets = Math.min(this.getMaxPackets(), this.packets + 3);
      this.audio.playBuy();
      this.showToast(`Рюкзак прокачан (${this.getMaxPackets()} шт)!`, 'good');
    } else if (itemId === 'stealth') {
      if (this.upgrades.stealthLevel >= 2) return;
      const cost = [1200, 2400][this.upgrades.stealthLevel];
      if (this.cash < cost) {
        this.audio.playError();
        this.showToast('Не хватает на кепку!', 'bad');
        return;
      }
      this.cash -= cost;
      this.upgrades.stealthLevel++;
      this.audio.playBuy();
      this.showToast('Чёткая кепка! Закладка быстрее и тише!', 'good');
    } else if (itemId === 'semechki') {
      if (this.cash < 180) {
        this.audio.playError();
        this.showToast('Не хватает на кулёк!', 'bad');
        return;
      }
      this.cash -= 180;
      this.stamina = 100;
      this.semechkiBoost = 18;
      this.audio.playSemechki();
      this.showToast('Семечки! Выносливость + скорость!', 'good');
    } else if (itemId === 'heart') {
      if (this.hearts >= this.maxHearts) {
        this.audio.playError();
        this.showToast('Все отмазки на месте!', 'warn');
        return;
      }
      if (this.cash < 650) {
        this.audio.playError();
        this.showToast('Не хватает на отмазку!', 'bad');
        return;
      }
      this.cash -= 650;
      this.hearts++;
      this.audio.playBuy();
      this.showToast('Купил отмазку у участкового!', 'good');
    }
    this.saveGame();
    this.emitHud();
  }

  public getMaxPackets(): number {
    return [6, 9, 12, 16][this.upgrades.bagLevel] ?? 6;
  }

  private getPlayerSpeed(): number {
    const base = 68 + this.upgrades.sneakersLevel * 9;
    return this.semechkiBoost > 0 ? base + 14 : base;
  }

  private getPlaceDuration(): number {
    return Math.max(0.32, 0.78 - this.upgrades.stealthLevel * 0.2);
  }

  private canTravelNext(): boolean {
    if (!this.ownsCar) return this.cash >= GOAL_CASH;
    return this.districtQuestsDone >= this.map.requiredQuests;
  }

  // ===== INITIALIZATION =====

  private createPatrolCar(): PatrolCar {
    const wps = this.map.patrolCarWaypoints;
    return {
      x: wps[0].x,
      y: wps[0].y,
      angle: 0,
      speed: this.district === 'prospekt' ? 60 : this.district === 'promzona' ? 56 : 52,
      waypoints: wps,
      wpIndex: 1,
      sirenPhase: 0,
      alertCooldown: 0,
    };
  }

  private initCops(): void {
    const speedBonus = this.district === 'prospekt' ? 6 : this.district === 'promzona' ? 3 : 0;
    this.cops = this.map.copRoutes.map((route, idx) => ({
      id: `cop_${idx}`,
      x: route[0].x,
      y: route[0].y,
      dir: 'down',
      angle: 0,
      speed: 36 + speedBonus + (idx % 2) * 3,
      state: 'patrol',
      alertLevel: 0,
      stateTimer: 0,
      stunTimer: 0,
      waypoints: route,
      wpIndex: 1 % route.length,
      lastSeenX: route[0].x,
      lastSeenY: route[0].y,
      walkPhase: Math.random() * 6,
      shoutText: '',
      shoutTimer: 0,
      stuckTimer: 0,
      prevX: route[0].x,
      prevY: route[0].y,
    }));
  }

  private initAmbientLeaves(): void {
    const leafCols = ['#d9a536', '#c97e2e', '#e0be53', '#b8682c', '#9c8b34'];
    this.leaves = Array.from({ length: 42 }, () => ({
      x: Math.random() * MAP_W * TILE_SIZE,
      y: Math.random() * MAP_H * TILE_SIZE,
      vx: 7 + Math.random() * 10,
      vy: 4 + Math.random() * 7,
      phase: Math.random() * Math.PI * 2,
      color: leafCols[Math.floor(Math.random() * leafCols.length)],
      size: Math.random() > 0.5 ? 2 : 1,
    }));
  }

  private resetDropSpots(): void {
    for (const s of this.map.dropSpots) {
      s.active = false;
      s.placed = false;
      s.cooldown = 0;
      s.isQuestTarget = false;
    }
    this.ensureActiveSpots(6);
  }

  private ensureActiveSpots(minActive: number): void {
    const active = this.map.dropSpots.filter((s) => s.active);
    if (active.length >= minActive) return;

    const pool = this.map.dropSpots.filter((s) => !s.active && s.cooldown <= 0);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const need = minActive - active.length;
    for (let i = 0; i < Math.min(need, pool.length); i++) {
      pool[i].active = true;
      pool[i].placed = false;
      const [lo, hi] = ZONE_RISK_REWARD[pool[i].zone] || [800, 1200];
      pool[i].reward = Math.round((lo + Math.random() * (hi - lo)) / 10) * 10;
    }
  }

  private acceptQuest(q: QuestDef, silent = false): void {
    this.activeQuest = {
      ...q,
      progress: 0,
      completed: false,
      timeLeftSec: q.timeLimitSec ?? null,
    };
    for (const s of this.map.dropSpots) s.isQuestTarget = false;

    if (q.kind === 'drops' || q.kind === 'stealth_drops' || q.kind === 'timed_drops') {
      const candidates = this.map.dropSpots.filter((s) =>
        q.zoneTarget === 'any' ? true : s.zone === q.zoneTarget
      );
      candidates.sort((a, b) => Number(a.active) - Number(b.active));
      for (let i = 0; i < Math.min(q.requiredCount, candidates.length); i++) {
        candidates[i].active = true;
        candidates[i].cooldown = 0;
        candidates[i].placed = false;
        candidates[i].isQuestTarget = true;
      }
    }

    if (!silent) {
      this.audio.playBuy();
      this.showToast(`${q.isSpecial ? 'Особое задание' : 'Задание'}: ${q.title}`, 'info');
    }
    this.emitHud();
  }

  private startDynamicQuest(silent = false): void {
    this.dynamicQuestCounter++;
    const zones: ZoneId[] =
      this.district === 'promzona'
        ? ['containers', 'factory', 'pipes']
        : this.district === 'prospekt'
        ? ['square', 'tramway', 'courtyard']
        : ['garages', 'abandoned', 'pipes', 'courtyard'];
    const z = zones[this.dynamicQuestCounter % zones.length];
    const req = 2 + (this.dynamicQuestCounter % 2);
    const reward = this.district === 'prospekt' ? 4200 : this.district === 'promzona' ? 3200 : 2500;
    this.acceptQuest(
      {
        id: `dyn_${this.district}_${this.dynamicQuestCounter}`,
        npcId: 'boryan',
        title: `Срочный заказ: ${ZONE_NAMES[z]}`,
        desc: `Разложи ${req} пакета в районе «${ZONE_NAMES[z]}».`,
        kind: 'drops',
        zoneTarget: z,
        requiredCount: req,
        reward,
        isDynamic: true,
      },
      silent
    );
  }

  private progressQuest(delta = 1): void {
    if (!this.activeQuest || this.activeQuest.completed) return;
    this.activeQuest.progress += delta;
    if (this.activeQuest.progress >= this.activeQuest.requiredCount) {
      this.completeActiveQuest();
    }
  }

  private completeActiveQuest(): void {
    if (!this.activeQuest) return;
    const q = this.activeQuest;
    q.completed = true;
    this.cash += q.reward;
    this.questsCompleted++;
    this.districtQuestsDone++;
    if (!q.isDynamic && !this.completedQuestIds.includes(q.id)) {
      this.completedQuestIds.push(q.id);
    }
    this.audio.playQuestComplete();
    const ox = this.activeStairwell ? this.inX : this.px;
    const oy = this.activeStairwell ? this.inY : this.py;
    this.spawnFloatingText(ox, oy - 22, `ЗАДАНИЕ! +${q.reward} ₽`, '#7cf29c');

    if (this.ownsCar && this.districtQuestsDone === this.map.requiredQuests) {
      const idx = DISTRICT_ORDER.indexOf(this.district);
      const nextMsg =
        idx < DISTRICT_ORDER.length - 1
          ? `Готово! Садись в ВАЗ-2106 [E] — едем в «${DISTRICT_NAMES[DISTRICT_ORDER[idx + 1]]}»!`
          : 'Все дела закрыты! Садись в ВАЗ-2106 [E] — финал!';
      this.showToast(nextMsg, 'good');
    } else {
      this.showToast(`Выполнено: «${q.title}» (+${q.reward.toLocaleString('ru-RU')} ₽)!`, 'good');
    }

    // Queue next available quest in this district
    const nextQ = this.map.quests.find((item) => !this.completedQuestIds.includes(item.id));
    if (nextQ) {
      this.acceptQuest(nextQ, true);
    } else {
      this.startDynamicQuest(true);
    }
    this.saveGame();
    this.emitHud();
  }

  // ===== BAT STUN ACTION =====

  private swingBat(): void {
    if (this.batSwingTimer > 0) return;
    if (this.activeStairwell) {
      this.showToast('В подъезде не махай битой!', 'warn');
      return;
    }
    if (this.batUses <= 0) {
      this.audio.playError();
      this.showToast('Нет биты! Купи в Ларьке 24ч за 600 ₽', 'warn');
      return;
    }

    this.batSwingTimer = 0.24;
    this.batSwingAngle =
      this.pDir === 'right' ? 0 : this.pDir === 'left' ? Math.PI : this.pDir === 'up' ? -Math.PI / 2 : Math.PI / 2;
    this.audio.playBatSwing();

    // Check hits against cops (generous melee arc!)
    let hit = false;
    for (const cop of this.cops) {
      if (cop.state === 'stunned') continue;
      const d = dist(this.px, this.py, cop.x, cop.y);
      if (d <= 34) {
        hit = true;
        cop.state = 'stunned';
        cop.stunTimer = 6.5;
        cop.alertLevel = 0;
        cop.shoutText = 'АЙ! ЗВЁЗДОЧКИ...';
        cop.shoutTimer = 2.0;

        // Knockback slightly away from player
        const ang = Math.atan2(cop.y - this.py, cop.x - this.px);
        const kx = cop.x + Math.cos(ang) * 12;
        const ky = cop.y + Math.sin(ang) * 12;
        if (!this.collidesCircle(kx, ky, 5)) {
          cop.x = kx;
          cop.y = ky;
        }

        this.totalStuns++;
        this.cash += 120;
        this.spawnFloatingText(cop.x, cop.y - 18, 'ОГЛУШЁН! +120 ₽', '#ffe066');
        this.spawnSparkles(cop.x, cop.y - 4, '#ffe066', 12);
        this.audio.playBatBonk();
        this.hitstopTimer = 0.06;
        this.shakeTimer = 0.22;
        this.shakeAmp = 4;

        if (this.activeQuest && !this.activeQuest.completed && this.activeQuest.kind === 'stun_cops') {
          this.progressQuest(1);
        }
      }
    }

    if (hit) {
      this.batUses = Math.max(0, this.batUses - 1);
      // If no other cop sees player in chase, clear chase quickly!
      const remainingChasers = this.cops.filter((c) => c.state === 'chase').length;
      if (remainingChasers === 0 && this.isChased) {
        this.escapeChase(false);
      }
      if (this.batUses === 0) {
        this.showToast('Бита сломалась! Возьми новую в Ларьке 24ч.', 'warn');
      } else {
        this.showToast(`Хрясь! Осталось ударов битой: ${this.batUses}/${MAX_BAT_USES}`, 'good');
      }
      this.saveGame();
      this.emitHud();
    }
  }

  // ===== INPUT HANDLING =====

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (this.phase === 'TITLE') {
      if (code === 'Enter' || code === 'Space') this.startNewGame();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      this.togglePause();
      return;
    }
    if (code === 'KeyM') {
      this.cycleTrack();
      return;
    }
    if (this.phase === 'SHOP') {
      if (code === 'KeyE' || code === 'Escape') this.closeShop();
      return;
    }
    if (this.phase !== 'PLAYING') return;

    if (code === 'KeyC') {
      this.toggleSquat();
    } else if (code === 'KeyF') {
      this.swingBat();
    } else if (code === 'KeyE' || code === 'Space') {
      this.handleInteractPress();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onResize = () => {
    this.resize();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
  }

  public resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.viewH = VIRTUAL_H;
    this.viewW = Math.round(clamp(VIRTUAL_H * aspect, 280, 520));
    this.canvas.width = this.viewW;
    this.canvas.height = this.viewH;
    this.ctx.imageSmoothingEnabled = false;
  }

  // ===== INTERACTION (EXTERIOR & STAIRWELL INTERIOR) =====

  private handleInteractPress(): void {
    // INSIDE STAIRWELL
    if (this.activeStairwell) {
      // Exit door at bottom center
      if (dist(this.inX, this.inY, STAIR_W / 2, STAIR_H - 22) < 28) {
        this.exitStairwell();
        return;
      }
      // Check indoor interactive loot / NPCs
      for (const loot of this.activeStairwell.loots) {
        if (dist(this.inX, this.inY, loot.x, loot.y) < 30) {
          if (loot.kind === 'npc') {
            this.showDialogue(loot.npcName || 'Жилец', loot.npcText || 'Привет!');
            if (!loot.used && loot.cashReward) {
              loot.used = true;
              this.cash += loot.cashReward;
              this.audio.playCash();
              this.spawnFloatingText(loot.x, loot.y - 14, `+${loot.cashReward} ₽`, '#ffe066');
              if (this.activeQuest && !this.activeQuest.completed && this.activeQuest.kind === 'stairwell_loot') {
                this.progressQuest(1);
              }
            }
          } else if (!loot.used) {
            loot.used = true;
            this.audio.playMailbox();
            if (loot.cashReward) {
              this.cash += loot.cashReward;
              this.spawnFloatingText(loot.x, loot.y - 14, `+${loot.cashReward} ₽`, '#ffe066');
            }
            if (loot.powderReward) {
              this.packets = Math.min(this.getMaxPackets(), this.packets + loot.powderReward);
              this.spawnFloatingText(loot.x, loot.y - 24, `+${loot.powderReward} ПОРОШКА`, '#87d8ff');
            }
            this.showToast(`Находка: ${loot.label}!`, 'good');
            if (this.activeQuest && !this.activeQuest.completed && this.activeQuest.kind === 'stairwell_loot') {
              this.progressQuest(1);
            }
            this.saveGame();
            this.emitHud();
          } else {
            this.showToast('Тут уже пусто!', 'warn');
          }
          return;
        }
      }
      return;
    }

    // 1. Check buying / driving VAZ-2106!
    if (dist(this.px, this.py, this.map.carPos.x, this.map.carPos.y + 8) < 42) {
      if (!this.ownsCar) {
        if (this.cash >= GOAL_CASH) {
          this.buyCarAndTravel();
          return;
        } else {
          const left = GOAL_CASH - this.cash;
          this.showDialogue('Санёк-Гонщик', `До ключей от «шестёрки» не хватает ещё ${left.toLocaleString('ru-RU')} ₽!`);
          this.audio.playError();
          return;
        }
      } else {
        // Already owns VAZ-2106 — check if district quests are complete!
        if (this.districtQuestsDone >= this.map.requiredQuests) {
          const idx = DISTRICT_ORDER.indexOf(this.district);
          if (idx < DISTRICT_ORDER.length - 1) {
            this.startDistrictTransition(DISTRICT_ORDER[idx + 1]);
          } else {
            this.triggerVictory();
          }
          return;
        } else {
          const left = this.map.requiredQuests - this.districtQuestsDone;
          this.showDialogue('Санёк-Гонщик', `Ещё рано уезжать! Закрой ещё ${left} задания в районе «${DISTRICT_NAMES[this.district]}».`);
          this.audio.playError();
          return;
        }
      }
    }

    // 2. Check enterable stairwell doors (ПОДЪЕЗДЫ!)
    const sw = this.findNearestStairwell(28);
    if (sw) {
      this.enterStairwell(sw);
      return;
    }

    // 3. Check active drop spot
    const spot = this.findNearestActiveSpot(24);
    if (spot) {
      if (this.packets <= 0) {
        this.audio.playError();
        this.showToast('Кончился порошок! Беги в Ларёк 24ч!', 'warn');
        return;
      }
      if (!this.placingSpotId) {
        this.placingSpotId = spot.id;
        this.placingProgress = 0;
        this.isSquatting = false;
        this.audio.playDropRustle();
      }
      return;
    }

    // 4. Check NPCs (Kiosk / Special Quests)
    const npc = this.findNearestNpc(30);
    if (npc) {
      if (npc.isShop) {
        this.openShop();
        return;
      }
      const offer = this.getQuestOfferForNpc(npc.id);
      if (offer && (!this.activeQuest || this.activeQuest.completed || this.activeQuest.id !== offer.id)) {
        this.acceptQuest(offer);
        this.showDialogue(npc.name, `${offer.desc} Награда: ${offer.reward.toLocaleString('ru-RU')} ₽!`);
        return;
      }
      this.showDialogue(npc.name, npc.greeting);
    }
  }

  private buyCarAndTravel(): void {
    this.cash = Math.max(0, this.cash - GOAL_CASH);
    this.ownsCar = true;
    this.districtQuestsDone = 0;
    this.showToast('ПОЗДРАВЛЯЕМ! ВАЗ-2106 ТЕПЕРЬ ТВОЙ!', 'good');
    this.startDistrictTransition('promzona');
  }

  private startDistrictTransition(next: DistrictId): void {
    this.transitionTarget = next;
    this.transitionTimer = 3.2;
    this.phase = 'TRANSITION';
    this.isChased = false;
    this.audio.setChased(false);
    this.audio.playLevelDrive();
    this.victoryCarX = 60;
    this.victoryCarY = 22.5 * TILE_SIZE;
    this.particles = [];
    this.saveGame();
    this.emitHud();
  }

  private enterStairwell(sw: StairwellDef): void {
    this.audio.playDoor();
    this.activeStairwell = sw;
    this.outsideReturnX = this.px;
    this.outsideReturnY = this.py;
    this.inX = STAIR_W / 2;
    this.inY = STAIR_H - 42;
    this.placingSpotId = null;
    this.placingProgress = 0;
    this.isSquatting = false;

    if (!this.visitedStairwellIds.has(sw.id)) {
      this.visitedStairwellIds.add(sw.id);
      this.stairwellsVisited++;
    }

    // Running into a stairwell loses cops!
    if (this.isChased) {
      this.escapeChase(true);
      this.showToast('Скрылся в подъезде! Менты мимо!', 'good');
    } else {
      this.showToast(`${sw.title} · ${sw.subtitle}`, 'info');
    }
    this.emitHud();
  }

  private exitStairwell(): void {
    this.audio.playDoor();
    this.activeStairwell = null;
    this.px = this.outsideReturnX;
    this.py = this.outsideReturnY + 6;
    this.isSquatting = false;
    this.emitHud();
  }

  private getQuestOfferForNpc(npcId: string): QuestDef | null {
    return this.map.quests.find((q) => q.npcId === npcId && !this.completedQuestIds.includes(q.id)) ?? null;
  }

  private findNearestStairwell(radius: number): StairwellDef | null {
    let best: StairwellDef | null = null;
    let bestD = radius;
    for (const sw of this.map.stairwells) {
      const dx = sw.doorTx * TILE_SIZE + 8;
      const dy = sw.doorTy * TILE_SIZE + 20;
      const d = dist(this.px, this.py, dx, dy);
      if (d < bestD) {
        bestD = d;
        best = sw;
      }
    }
    return best;
  }

  private findNearestActiveSpot(radius: number): DropSpot | null {
    let best: DropSpot | null = null;
    let bestD = radius;
    for (const s of this.map.dropSpots) {
      if (!s.active) continue;
      const d = dist(this.px, this.py, s.x, s.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private findNearestNpc(radius: number) {
    let best = null;
    let bestD = radius;
    for (const n of this.map.npcs) {
      const d = dist(this.px, this.py, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  // ===== UPDATE LOOP =====

  private update(dt: number): void {
    this.animTime += dt;
    this.updateLeaves(dt);
    this.updateParticles(dt);

    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) this.toast = null;
    }
    if (this.dialogue) {
      this.dialogue.timer -= dt;
      if (this.dialogue.timer <= 0) this.dialogue = null;
    }
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    if (this.batSwingTimer > 0) this.batSwingTimer = Math.max(0, this.batSwingTimer - dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.phase === 'TITLE') {
      this.updatePatrolCar(dt);
      this.camX = this.map.carPos.x - this.viewW / 2 + Math.sin(this.animTime * 0.25) * 32;
      this.camY = this.map.carPos.y - this.viewH / 2 + 12 + Math.cos(this.animTime * 0.2) * 14;
      this.clampCamera();
      return;
    }

    if (this.phase === 'TRANSITION') {
      this.transitionTimer -= dt;
      this.victoryCarX += dt * 78;
      this.victorySmokeTimer -= dt;
      if (this.victorySmokeTimer <= 0) {
        this.victorySmokeTimer = 0.06;
        this.particles.push({
          x: this.victoryCarX - 28,
          y: this.victoryCarY + 8,
          vx: -24 - Math.random() * 14,
          vy: -8 - Math.random() * 10,
          life: 0.7,
          maxLife: 0.7,
          size: 3,
          color: Math.random() > 0.4 ? '#d9d5cc' : '#8a867e',
        });
      }
      this.camX = this.victoryCarX - this.viewW / 2;
      this.camY = this.victoryCarY - this.viewH / 2;
      this.clampCamera();

      if (this.transitionTimer <= 0 && this.transitionTarget) {
        const target = this.transitionTarget;
        this.transitionTarget = null;
        this.districtQuestsDone = 0;
        this.loadDistrict(target, false);
        this.phase = 'PLAYING';
        this.showToast(`Приехали: ${DISTRICT_NAMES[target]}!`, 'good');
        this.saveGame();
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'VICTORY') {
      this.victoryCarX += dt * 46;
      if (this.victoryCarX > MAP_W * TILE_SIZE - 40) this.victoryCarX = 60;
      this.victorySmokeTimer -= dt;
      if (this.victorySmokeTimer <= 0) {
        this.victorySmokeTimer = 0.08;
        this.particles.push({
          x: this.victoryCarX - 28,
          y: this.victoryCarY + 8,
          vx: -18 - Math.random() * 14,
          vy: -8 - Math.random() * 10,
          life: 0.75,
          maxLife: 0.75,
          size: 3,
          color: Math.random() > 0.4 ? '#d9d5cc' : '#8a867e',
        });
      }
      this.camX = this.victoryCarX - this.viewW / 2;
      this.camY = this.victoryCarY - this.viewH / 2;
      this.clampCamera();
      return;
    }

    if (this.phase !== 'PLAYING') return;

    this.elapsedSec += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.semechkiBoost > 0) this.semechkiBoost = Math.max(0, this.semechkiBoost - dt);

    // Timed special quest countdown
    if (this.activeQuest && !this.activeQuest.completed && this.activeQuest.timeLeftSec !== null) {
      this.activeQuest.timeLeftSec -= dt;
      if (this.activeQuest.timeLeftSec <= 0) {
        this.activeQuest.progress = 0;
        this.activeQuest.timeLeftSec = this.activeQuest.timeLimitSec ?? 60;
        this.audio.playError();
        this.showToast('Время вышло! Таймер задания сброшен — попробуй ещё раз!', 'warn');
      }
    }

    if (this.activeStairwell) {
      this.updatePlayerInterior(dt);
    } else {
      for (const s of this.map.dropSpots) {
        if (!s.active && s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);
      }
      this.ensureActiveSpots(6);
      for (const p of this.map.pickups) {
        if (p.collected) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) p.collected = false;
        }
      }
      this.updatePlayer(dt);
      this.updatePlacing(dt);
      this.updatePickups();
      this.updatePatrolCar(dt);
      this.updateCops(dt);
      this.updateChaseState();
      this.updateCamera(dt);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.y -= dt * 22;
      f.life -= dt;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private getMoveVector(): { ix: number; iy: number; moving: boolean } {
    let ix = this.touchMove.x;
    let iy = this.touchMove.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    const moving = Math.abs(ix) > 0.05 || Math.abs(iy) > 0.05;
    if (moving) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }
    return { ix, iy, moving };
  }

  private updatePlayerInterior(dt: number): void {
    const { ix, iy, moving } = this.getMoveVector();
    if (moving) {
      this.isSquatting = false;
      const spd = this.getPlayerSpeed() * 0.92;
      this.inX = clamp(this.inX + ix * spd * dt, 34, STAIR_W - 34);
      this.inY = clamp(this.inY + iy * spd * dt, 58, STAIR_H - 22);
      this.pDir = Math.abs(ix) > Math.abs(iy) ? (ix > 0 ? 'right' : 'left') : iy > 0 ? 'down' : 'up';
      this.pWalkPhase += dt * 9;
      this.pFootstepTimer -= dt;
      if (this.pFootstepTimer <= 0) {
        this.pFootstepTimer = 0.28;
        this.audio.playFootstep(false);
      }
    }
    this.stamina = Math.min(100, this.stamina + dt * 25);
    this.isHidden = true;
  }

  private updatePlayer(dt: number): void {
    const { ix, iy, moving } = this.getMoveVector();

    if (moving && this.placingSpotId) {
      const sp = this.map.dropSpots.find((s) => s.id === this.placingSpotId);
      if (!sp || dist(this.px, this.py, sp.x, sp.y) > 26) {
        this.placingSpotId = null;
        this.placingProgress = 0;
      }
    }

    if (moving) {
      this.isSquatting = false;
      const wantSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) && this.stamina > 6;
      let spd = this.getPlayerSpeed();
      if (wantSprint) {
        spd *= 1.48;
        this.stamina = Math.max(0, this.stamina - dt * 28);
      } else {
        this.stamina = Math.min(100, this.stamina + dt * 15);
      }

      this.moveWithCollision(ix * spd * dt, iy * spd * dt);
      this.pDir = Math.abs(ix) > Math.abs(iy) ? (ix > 0 ? 'right' : 'left') : iy > 0 ? 'down' : 'up';

      this.pWalkPhase += dt * (wantSprint ? 14 : 9);
      this.pFootstepTimer -= dt;
      if (this.pFootstepTimer <= 0) {
        this.pFootstepTimer = wantSprint ? 0.19 : 0.28;
        this.audio.playFootstep(wantSprint);
        if (wantSprint) this.spawnDust(this.px, this.py + 8, 2);
      }
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (this.isSquatting ? 36 : 19));
    }

    const tx = clamp(Math.floor(this.px / TILE_SIZE), 0, MAP_W - 1);
    const ty = clamp(Math.floor(this.py / TILE_SIZE), 0, MAP_H - 1);
    this.currentZone = this.map.zoneGrid[ty][tx];
    this.isHidden = isHideTile(this.map.tiles[ty][tx]);
  }

  private moveWithCollision(dx: number, dy: number): void {
    const r = 5;
    if (!this.collidesCircle(this.px + dx, this.py, r)) this.px += dx;
    if (!this.collidesCircle(this.px, this.py + dy, r)) this.py += dy;
    this.px = clamp(this.px, TILE_SIZE + 6, (MAP_W - 1) * TILE_SIZE - 6);
    this.py = clamp(this.py, TILE_SIZE + 6, (MAP_H - 1) * TILE_SIZE - 6);
  }

  private collidesCircle(cx: number, cy: number, r: number): boolean {
    const pts = [
      [cx - r, cy + 2],
      [cx + r, cy + 2],
      [cx - r, cy + 7],
      [cx + r, cy + 7],
    ];
    for (const [x, y] of pts) {
      const tx = Math.floor(x / TILE_SIZE);
      const ty = Math.floor(y / TILE_SIZE);
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
      if (isSolidTile(this.map.tiles[ty][tx])) return true;
    }
    return false;
  }

  private updatePlacing(dt: number): void {
    if (!this.placingSpotId) return;
    const spot = this.map.dropSpots.find((s) => s.id === this.placingSpotId);
    if (!spot || !spot.active || this.packets <= 0) {
      this.placingSpotId = null;
      this.placingProgress = 0;
      return;
    }

    this.placingProgress += dt / this.getPlaceDuration();
    if (Math.random() < dt * 12) {
      this.particles.push({
        x: spot.x + (Math.random() - 0.5) * 10,
        y: spot.y + 4,
        vx: (Math.random() - 0.5) * 18,
        vy: -10 - Math.random() * 14,
        life: 0.4,
        maxLife: 0.4,
        size: 2,
        color: '#f2f7fc',
      });
    }

    if (this.placingProgress >= 1) {
      this.completeDrop(spot);
      this.placingSpotId = null;
      this.placingProgress = 0;
    }
  }

  private completeDrop(spot: DropSpot): void {
    this.packets = Math.max(0, this.packets - 1);
    this.cash += spot.reward;
    this.totalDrops++;
    spot.active = false;
    spot.placed = true;
    spot.cooldown = 36;
    const wasQuest = spot.isQuestTarget;
    spot.isQuestTarget = false;

    this.audio.playCash();
    this.spawnFloatingText(spot.x, spot.y - 10, `+${spot.reward} ₽`, '#ffe066');
    this.spawnSparkles(spot.x, spot.y, '#6ed4ff', 10);

    if (
      this.activeQuest &&
      !this.activeQuest.completed &&
      (this.activeQuest.kind === 'drops' ||
        this.activeQuest.kind === 'stealth_drops' ||
        this.activeQuest.kind === 'timed_drops') &&
      (wasQuest || this.activeQuest.zoneTarget === spot.zone || this.activeQuest.zoneTarget === 'any')
    ) {
      this.progressQuest(1);
    }

    for (const cop of this.cops) {
      if (cop.state === 'stunned') continue;
      if (dist(cop.x, cop.y, this.px, this.py) < 82 && this.hasLineOfSight(cop.x, cop.y, this.px, this.py)) {
        this.alertCop(cop, 'ПОРОШОК ПОКАЖЬ!');
      }
    }

    if (!this.ownsCar && this.cash >= GOAL_CASH) {
      this.showToast('20 000 ₽ СОБРАНЫ! Беги покупать ВАЗ-2106!', 'good');
    } else if (this.packets === 0) {
      this.showToast('Порошок кончился! Заскочи в Ларёк 24ч!', 'warn');
    }
    this.ensureActiveSpots(6);
    this.saveGame();
    this.emitHud();
  }

  private updatePickups(): void {
    for (const p of this.map.pickups) {
      if (p.collected) continue;
      if (dist(this.px, this.py, p.x, p.y) < 13) {
        if (p.type === 'bottle') {
          p.collected = true;
          p.respawnTimer = 45;
          this.cash += 80;
          this.bottlesCollected++;
          this.audio.playBottle();
          this.spawnFloatingText(p.x, p.y - 8, '+80 ₽', '#9bf0b4');
        } else if (p.type === 'powder') {
          if (this.packets < this.getMaxPackets()) {
            p.collected = true;
            p.respawnTimer = 55;
            this.packets = Math.min(this.getMaxPackets(), this.packets + 2);
            this.audio.playPowderPickup();
            this.spawnFloatingText(p.x, p.y - 8, '+2 ПОРОШКА', '#87d8ff');
          }
        } else if (p.type === 'semechki') {
          p.collected = true;
          p.respawnTimer = 50;
          this.stamina = 100;
          this.semechkiBoost = 12;
          this.audio.playSemechki();
          this.spawnFloatingText(p.x, p.y - 8, 'СЕМЕЧКИ! +СКОРОСТЬ', '#ffe58f');
        }
      }
    }
  }

  private updatePatrolCar(dt: number): void {
    const car = this.patrolCar;
    car.sirenPhase += dt * 7;
    if (car.alertCooldown > 0) car.alertCooldown -= dt;

    const target = car.waypoints[car.wpIndex];
    const dx = target.x - car.x;
    const dy = target.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) {
      car.wpIndex = (car.wpIndex + 1) % car.waypoints.length;
    } else {
      const spd = this.isChased ? car.speed * 1.25 : car.speed;
      car.x += (dx / d) * spd * dt;
      car.y += (dy / d) * spd * dt;
      car.angle = Math.atan2(dy, dx);
    }

    if (this.phase === 'PLAYING' && !this.activeStairwell && !this.isHidden && this.invulnTimer <= 0 && car.alertCooldown <= 0) {
      const dp = dist(car.x, car.y, this.px, this.py);
      if (dp < (this.isSquatting ? 28 : 48) && (this.placingSpotId || this.isChased || dp < 28)) {
        car.alertCooldown = 4.5;
        this.audio.playSirenPulse();
        let nearest: CopEntity | null = null;
        let nd = Infinity;
        for (const c of this.cops) {
          if (c.state === 'stunned') continue;
          const cd = dist(c.x, c.y, this.px, this.py);
          if (cd < nd) {
            nd = cd;
            nearest = c;
          }
        }
        if (nearest) this.alertCop(nearest, 'Э, СТОЙ! ПАТРУЛЬ!');
      }
    }
  }

  private updateCops(dt: number): void {
    let anySeeing = false;

    for (const cop of this.cops) {
      if (cop.shoutTimer > 0) cop.shoutTimer -= dt;

      // STUNNED state (from Baseball Bat!)
      if (cop.state === 'stunned') {
        cop.stunTimer -= dt;
        if (cop.stunTimer <= 0) {
          cop.state = 'search';
          cop.stateTimer = 2.0;
          cop.alertLevel = 0;
        }
        continue;
      }

      const dToP = dist(cop.x, cop.y, this.px, this.py);
      let sightRange = this.district === 'prospekt' ? 94 : 88;
      if (this.isSquatting) sightRange *= 0.62;
      if (this.isHidden) sightRange = 22;
      if (this.upgrades.stealthLevel > 0) sightRange *= 1 - this.upgrades.stealthLevel * 0.1;

      const angleToP = Math.atan2(this.py - cop.y, this.px - cop.x);
      const angDiff = Math.abs(normalizeAngle(angleToP - cop.angle));
      const inCone = dToP < sightRange && (angDiff < 0.72 || dToP < 24);
      const canSee =
        this.invulnTimer <= 0 &&
        inCone &&
        this.hasLineOfSight(cop.x, cop.y, this.px, this.py);

      if (canSee) {
        anySeeing = true;
        const rate = this.placingSpotId ? 2.4 : this.isChased ? 3.5 : 1.15;
        cop.alertLevel = Math.min(1, cop.alertLevel + dt * rate * (1.2 - clamp(dToP / (sightRange + 1), 0, 0.7)));
        cop.lastSeenX = this.px;
        cop.lastSeenY = this.py;

        if (cop.alertLevel >= 1 && cop.state !== 'chase') {
          this.alertCop(cop);
        } else if (cop.alertLevel > 0.25 && cop.state === 'patrol') {
          cop.state = 'suspicious';
          cop.angle = angleToP;
          cop.dir = angleToDir(cop.angle);
        }
      } else {
        cop.alertLevel = Math.max(0, cop.alertLevel - dt * 0.45);
      }

      let moveTargetX = cop.x;
      let moveTargetY = cop.y;
      let moveSpeed = cop.speed;

      if (cop.state === 'chase') {
        moveSpeed = 58 + this.heat * 4;
        moveTargetX = canSee ? this.px : cop.lastSeenX;
        moveTargetY = canSee ? this.py : cop.lastSeenY;
        if (canSee) {
          cop.stateTimer = 4.5;
        } else {
          cop.stateTimer -= dt;
          if (cop.stateTimer <= 0 || dist(cop.x, cop.y, cop.lastSeenX, cop.lastSeenY) < 10) {
            cop.state = 'search';
            cop.stateTimer = 3.2;
          }
        }
        if (this.invulnTimer <= 0 && dist(cop.x, cop.y, this.px, this.py) < 11) {
          this.handleCaught(cop);
          return;
        }
      } else if (cop.state === 'search') {
        cop.stateTimer -= dt;
        cop.angle += Math.sin(this.animTime * 4) * dt * 2.2;
        cop.dir = angleToDir(cop.angle);
        if (cop.stateTimer <= 0) {
          cop.state = 'patrol';
          cop.alertLevel = 0;
        }
        continue;
      } else if (cop.state === 'suspicious') {
        if (cop.alertLevel <= 0.05) cop.state = 'patrol';
        continue;
      } else {
        const wp = cop.waypoints[cop.wpIndex];
        moveTargetX = wp.x;
        moveTargetY = wp.y;
        if (dist(cop.x, cop.y, wp.x, wp.y) < 8) {
          cop.wpIndex = (cop.wpIndex + 1) % cop.waypoints.length;
        }
      }

      const dx = moveTargetX - cop.x;
      const dy = moveTargetY - cop.y;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        const ux = dx / d;
        const uy = dy / d;
        const step = moveSpeed * dt;
        const tryMove = (vx: number, vy: number) => {
          const nx = cop.x + vx;
          const ny = cop.y + vy;
          if (!this.collidesCircle(nx, ny, 5)) {
            cop.x = nx;
            cop.y = ny;
            return true;
          }
          return false;
        };
        if (!tryMove(ux * step, uy * step)) {
          if (!tryMove(ux * step, 0) && !tryMove(0, uy * step)) {
            const perpX = -uy;
            const perpY = ux;
            if (!tryMove(perpX * step, perpY * step)) tryMove(-perpX * step, -perpY * step);
          }
        }
        cop.angle = Math.atan2(uy, ux);
        cop.dir = angleToDir(cop.angle);
        cop.walkPhase += dt * (cop.state === 'chase' ? 12 : 6);
      }

      if (dist(cop.x, cop.y, cop.prevX, cop.prevY) < 0.2) {
        cop.stuckTimer += dt;
        if (cop.stuckTimer > 1.8 && cop.state === 'patrol') {
          cop.wpIndex = (cop.wpIndex + 1) % cop.waypoints.length;
          cop.stuckTimer = 0;
        }
      } else {
        cop.stuckTimer = 0;
      }
      cop.prevX = cop.x;
      cop.prevY = cop.y;
    }

    if (this.isChased) {
      if (anySeeing) {
        this.escapeTimer = 0;
      } else {
        const hideMult = this.isHidden ? 2.1 : this.isSquatting ? 1.45 : 1.0;
        this.escapeTimer += dt * hideMult;
        if (this.escapeTimer >= this.escapeDuration) {
          this.escapeChase(true);
        }
      }
    }
  }

  private alertCop(cop: CopEntity, customShout?: string): void {
    const wasNewChase = !this.isChased;
    cop.state = 'chase';
    cop.stateTimer = 5;
    cop.lastSeenX = this.px;
    cop.lastSeenY = this.py;
    cop.shoutText = customShout ?? COP_SHOUTS[Math.floor(Math.random() * COP_SHOUTS.length)];
    cop.shoutTimer = 2.0;

    this.isChased = true;
    this.escapeTimer = 0;
    this.heat = Math.min(3, Math.max(this.heat, 1));

    // Stealth quest warning if spotted!
    if (wasNewChase && this.activeQuest && !this.activeQuest.completed && this.activeQuest.kind === 'stealth_drops' && this.activeQuest.progress > 0) {
      this.activeQuest.progress = 0;
      this.showToast('Спалился! Прогресс «Тихой закладки» сброшен!', 'bad');
    } else if (wasNewChase) {
      this.showToast('ПАЛЕВО! Беги в подъезд, кусты или бей битой [F]!', 'bad');
    }

    if (wasNewChase) this.audio.playWhistle();
    this.audio.setChased(true);
    this.shakeTimer = 0.16;
    this.shakeAmp = 2.5;
  }

  private escapeChase(giveBonus: boolean): void {
    this.isChased = false;
    this.heat = 0;
    this.escapeTimer = 0;
    this.totalEscapes++;
    this.audio.setChased(false);
    this.audio.playEscape();

    if (giveBonus) {
      this.cash += 200;
      this.spawnFloatingText(this.px, this.py - 18, 'ОТОРВАЛСЯ! +200 ₽', '#7cf29c');
      this.showToast('Ушёл от ментов! +200 ₽', 'good');
    }

    for (const c of this.cops) {
      if (c.state === 'chase' || c.state === 'search') {
        c.state = 'patrol';
        c.alertLevel = 0;
      }
    }
    this.saveGame();
  }

  private updateChaseState(): void {
    const chasingCount = this.cops.filter((c) => c.state === 'chase').length;
    if (chasingCount >= 2) this.heat = Math.max(this.heat, 2);
    if (chasingCount >= 3) this.heat = 3;
    this.audio.setChased(this.isChased);
  }

  private handleCaught(cop: CopEntity): void {
    this.audio.playCaught();
    this.audio.setChased(false);
    this.damageFlash = 1;
    this.shakeTimer = 0.35;
    this.shakeAmp = 5;

    const fine = Math.min(this.cash, Math.max(300, Math.round(this.cash * 0.12)));
    this.cash = Math.max(0, this.cash - fine);
    this.hearts = Math.max(0, this.hearts - 1);
    this.totalCaught++;
    this.isChased = false;
    this.heat = 0;
    this.escapeTimer = 0;
    this.placingSpotId = null;
    this.placingProgress = 0;
    this.invulnTimer = 3.2;

    cop.shoutText = 'ПОПАЛСЯ!';
    cop.shoutTimer = 2.0;

    for (const c of this.cops) {
      c.state = 'patrol';
      c.alertLevel = 0;
      c.x = c.waypoints[0].x;
      c.y = c.waypoints[0].y;
    }

    if (this.hearts <= 0) {
      this.phase = 'GAME_OVER';
      this.audio.setPaused(true);
      this.emitHud();
      return;
    }

    this.px = this.map.spawnPos.x;
    this.py = this.map.spawnPos.y;
    this.spawnFloatingText(this.px, this.py - 18, `ШТРАФ -${fine} ₽`, '#ff6b6b');
    this.showToast(`Приняли! Отмазался за ${fine} ₽ (осталось ${this.hearts} отмазки)`, 'bad');
    this.saveGame();
    this.emitHud();
  }

  private triggerVictory(): void {
    this.phase = 'VICTORY';
    this.isChased = false;
    this.audio.setChased(false);
    this.audio.playLevelDrive();
    this.victoryCarX = 60;
    this.victoryCarY = 22.5 * TILE_SIZE;
    this.particles = [];
    this.saveGame();
    this.emitHud();
  }

  private hasLineOfSight(ax: number, ay: number, bx: number, by: number): boolean {
    const steps = Math.max(4, Math.ceil(dist(ax, ay, bx, by) / 8));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const tx = Math.floor((ax + (bx - ax) * t) / TILE_SIZE);
      const ty = Math.floor((ay + (by - ay) * t) / TILE_SIZE);
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
      if (isOpaqueTile(this.map.tiles[ty][tx])) return false;
    }
    return true;
  }

  private updateCamera(dt: number): void {
    const tx = this.px - this.viewW / 2;
    const ty = this.py - this.viewH / 2;
    this.camX += (tx - this.camX) * Math.min(1, dt * 8);
    this.camY += (ty - this.camY) * Math.min(1, dt * 8);
    this.clampCamera();
  }

  private clampCamera(): void {
    this.camX = clamp(this.camX, 0, MAP_W * TILE_SIZE - this.viewW);
    this.camY = clamp(this.camY, 0, MAP_H * TILE_SIZE - this.viewH);
  }

  // ===== PARTICLES & FEEDBACK =====

  private spawnDust(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 14,
        vy: -5 - Math.random() * 8,
        life: 0.32,
        maxLife: 0.32,
        size: 2,
        color: '#b8b2a6',
      });
    }
  }

  private spawnSparkles(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const spd = 18 + Math.random() * 28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 8,
        life: 0.55,
        maxLife: 0.55,
        size: 2,
        color,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({ x, y, text, color, life: 1.25, maxLife: 1.25 });
  }

  private showToast(text: string, tone: 'good' | 'warn' | 'bad' | 'info'): void {
    this.toast = { text, tone, timer: 3.2 };
  }

  private showDialogue(speaker: string, text: string): void {
    this.dialogue = { speaker, text, timer: 4.8 };
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateLeaves(dt: number): void {
    const w = MAP_W * TILE_SIZE;
    const h = MAP_H * TILE_SIZE;
    for (const l of this.leaves) {
      l.phase += dt * 2;
      l.x += (l.vx + Math.sin(l.phase) * 6) * dt;
      l.y += l.vy * dt;
      if (l.x > w) l.x = -4;
      if (l.y > h) l.y = -4;
    }
  }

  // ===== STATIC WORLD PIXEL BAKER =====

  private bakeStaticWorld(): void {
    const ctx = this.worldCtx;
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        this.drawTile(ctx, tx, ty, this.map.tiles[ty][tx]);
      }
    }

    const kx = this.map.kioskTile.tx * TILE_SIZE;
    const ky = this.map.kioskTile.ty * TILE_SIZE;
    ctx.fillStyle = '#1f5ea6';
    ctx.fillRect(kx, ky, 7 * TILE_SIZE, 14);
    ctx.fillStyle = '#d93d32';
    ctx.fillRect(kx, ky + 14, 7 * TILE_SIZE, 6);
    for (let x = 0; x < 7 * TILE_SIZE; x += 8) {
      ctx.fillStyle = '#f2efe4';
      ctx.fillRect(kx + x, ky + 14, 4, 6);
    }
    ctx.fillStyle = '#f7d87c';
    ctx.fillRect(kx + 14, ky + 28, 34, 22);
    ctx.fillRect(kx + 60, ky + 28, 34, 22);
    ctx.fillStyle = '#ffe994';
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ЛАРЁК 24', kx + 56, ky + 10);

    // Graffiti tag
    ctx.fillStyle = this.map.graffiti.color;
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(this.map.graffiti.text, this.map.graffiti.tx * TILE_SIZE + 4, this.map.graffiti.ty * TILE_SIZE + 11);
  }

  private drawTile(ctx: CanvasRenderingContext2D, tx: number, ty: number, t: TileType): void {
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;
    const h = (tx * 73 + ty * 139) % 17;

    switch (t) {
      case TileType.ASPHALT:
        ctx.fillStyle = h % 3 === 0 ? '#4d5259' : '#464b52';
        ctx.fillRect(x, y, 16, 16);
        if (h < 4) {
          ctx.fillStyle = '#3b3f45';
          ctx.fillRect(x + h * 3, y + 5, 4, 1);
        }
        break;
      case TileType.ROAD:
      case TileType.ROAD_LINE_H:
      case TileType.ROAD_LINE_V:
        ctx.fillStyle = '#34383f';
        ctx.fillRect(x, y, 16, 16);
        if (t === TileType.ROAD_LINE_H) {
          ctx.fillStyle = '#c8c4b0';
          ctx.fillRect(x, y + 7, 16, 2);
        }
        if (t === TileType.ROAD_LINE_V) {
          ctx.fillStyle = '#c8c4b0';
          ctx.fillRect(x + 7, y, 2, 16);
        }
        break;
      case TileType.SIDEWALK:
        ctx.fillStyle = '#6c7075';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#565a60';
        ctx.fillRect(x, y, 16, 1);
        ctx.fillRect(x + 15, y, 1, 16);
        break;
      case TileType.PARKING_LINE:
        ctx.fillStyle = '#464b52';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#dedad0';
        ctx.fillRect(x, y + 2, 2, 12);
        break;
      case TileType.GRASS:
        ctx.fillStyle = h % 2 === 0 ? '#5d6640' : '#555e3b';
        ctx.fillRect(x, y, 16, 16);
        if (h === 7 || h === 15) {
          ctx.fillStyle = '#c99b32';
          ctx.fillRect(x + 6, y + 9, 2, 1);
        }
        break;
      case TileType.DIRT:
        ctx.fillStyle = h % 2 === 0 ? '#6e5c45' : '#65543e';
        ctx.fillRect(x, y, 16, 16);
        break;
      case TileType.GRAVEL:
        ctx.fillStyle = h % 2 === 0 ? '#5b5954' : '#52504c';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#6e6a63';
        ctx.fillRect(x + (h % 11), y + ((h * 3) % 11), 2, 1);
        break;
      case TileType.CONCRETE_FLOOR:
        ctx.fillStyle = '#666764';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#525350';
        ctx.fillRect(x, y + 15, 16, 1);
        ctx.fillRect(x + 15, y, 1, 16);
        break;
      case TileType.PUDDLE:
        ctx.fillStyle = '#464b52';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#384b5c';
        ctx.fillRect(x + 2, y + 4, 12, 8);
        ctx.fillStyle = '#5c788f';
        ctx.fillRect(x + 4, y + 6, 4, 2);
        break;
      case TileType.WALL_KHRUSH: {
        ctx.fillStyle = this.district === 'prospekt' ? '#9e8c78' : '#8b877a';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#736f63';
        ctx.fillRect(x, y + 14, 16, 2);
        ctx.fillRect(x + 15, y, 1, 16);
        if (ty === 3 || ty === 4 || ty === 43) {
          ctx.fillStyle = '#2d333b';
          ctx.fillRect(x + 4, y + 4, 8, 7);
          ctx.fillStyle = h % 3 === 0 ? '#ebbd52' : '#4a5f70';
          ctx.fillRect(x + 5, y + 5, 6, 5);
        }
        break;
      }
      case TileType.KHRUSH_WINDOW:
        ctx.fillStyle = this.district === 'prospekt' ? '#8c7a66' : '#787467';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#262b33';
        ctx.fillRect(x + 3, y + 3, 10, 9);
        ctx.fillStyle = h % 2 === 0 ? '#f0c456' : '#536c80';
        ctx.fillRect(x + 4, y + 4, 8, 7);
        ctx.fillStyle = '#262b33';
        ctx.fillRect(x + 8, y + 4, 1, 7);
        break;
      case TileType.KHRUSH_DOOR:
        ctx.fillStyle = this.district === 'prospekt' ? '#8c7a66' : '#787467';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#2b3a34'; // dark green Soviet heavy steel door
        ctx.fillRect(x + 2, y + 3, 12, 13);
        ctx.fillStyle = '#3d544b';
        ctx.fillRect(x + 4, y + 5, 8, 10);
        ctx.fillStyle = '#f2c14e'; // glowing brass handle / intercom dot
        ctx.fillRect(x + 10, y + 10, 2, 2);
        ctx.fillStyle = '#5c584e';
        ctx.fillRect(x + 1, y + 1, 14, 3);
        break;
      case TileType.STAIRS_DARK:
        ctx.fillStyle = '#292b30';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#383b42';
        ctx.fillRect(x + 1, y + 2, 14, 3);
        ctx.fillRect(x + 1, y + 7, 14, 3);
        ctx.fillRect(x + 1, y + 12, 14, 2);
        break;
      case TileType.WALL_GARAGE_BLUE:
      case TileType.WALL_GARAGE_GREEN:
      case TileType.WALL_GARAGE_RUST: {
        const base =
          t === TileType.WALL_GARAGE_BLUE ? '#446075' :
          t === TileType.WALL_GARAGE_GREEN ? '#466353' : '#734a39';
        const dark =
          t === TileType.WALL_GARAGE_BLUE ? '#304554' :
          t === TileType.WALL_GARAGE_GREEN ? '#31473b' : '#523225';
        const light =
          t === TileType.WALL_GARAGE_BLUE ? '#5d7c94' :
          t === TileType.WALL_GARAGE_GREEN ? '#5e826e' : '#8f5e48';
        ctx.fillStyle = base;
        ctx.fillRect(x, y, 16, 16);
        for (let i = 0; i < 16; i += 4) {
          ctx.fillStyle = light;
          ctx.fillRect(x + i, y, 1, 16);
          ctx.fillStyle = dark;
          ctx.fillRect(x + i + 2, y, 1, 16);
        }
        break;
      }
      case TileType.GARAGE_DOOR_BLUE:
      case TileType.GARAGE_DOOR_GREEN:
      case TileType.GARAGE_DOOR_RUST: {
        const base =
          t === TileType.GARAGE_DOOR_BLUE ? '#385266' :
          t === TileType.GARAGE_DOOR_GREEN ? '#385445' : '#633c2e';
        ctx.fillStyle = base;
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#1f2226';
        ctx.fillRect(x, y, 16, 2);
        ctx.fillRect(x + 7, y + 2, 2, 14);
        ctx.fillStyle = '#c47933';
        ctx.fillRect(x + 1, y + 13, 14, 3);
        ctx.fillStyle = '#b5b8bf';
        ctx.fillRect(x + 6, y + 9, 4, 3);
        break;
      }
      case TileType.WALL_ABANDONED:
        ctx.fillStyle = '#756f66';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#5c564e';
        ctx.fillRect(x, y + 7, 16, 1);
        ctx.fillRect(x, y + 14, 16, 2);
        if (h % 3 === 0) {
          ctx.fillStyle = '#995338';
          ctx.fillRect(x + 2, y + 3, 5, 4);
        }
        break;
      case TileType.ABANDONED_WINDOW:
        ctx.fillStyle = '#756f66';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#1b1d21';
        ctx.fillRect(x + 2, y + 3, 12, 10);
        ctx.fillStyle = '#8fa8ba';
        ctx.fillRect(x + 2, y + 10, 4, 3);
        break;
      case TileType.FENCE:
        ctx.fillStyle = '#4f5259';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#363940';
        for (let i = 0; i < 16; i += 4) ctx.fillRect(x + i, y, 1, 16);
        break;
      case TileType.PIPE_H:
        ctx.fillStyle = '#555e3b';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#858e96';
        ctx.fillRect(x, y + 4, 16, 8);
        ctx.fillStyle = '#b4bdc4';
        ctx.fillRect(x, y + 5, 16, 2);
        ctx.fillStyle = '#7d4a2f';
        ctx.fillRect(x + 6, y + 4, 2, 8);
        break;
      case TileType.PIPE_V:
        ctx.fillStyle = '#555e3b';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#858e96';
        ctx.fillRect(x + 4, y, 8, 16);
        ctx.fillStyle = '#b4bdc4';
        ctx.fillRect(x + 5, y, 2, 16);
        break;
      case TileType.BUSH:
        ctx.fillStyle = '#555e3b';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#2d4029';
        ctx.fillRect(x + 1, y + 3, 14, 11);
        ctx.fillStyle = '#3c5734';
        ctx.fillRect(x + 2, y + 2, 12, 9);
        ctx.fillStyle = '#557544';
        ctx.fillRect(x + 4, y + 3, 4, 3);
        break;
      case TileType.BENCH:
        ctx.fillStyle = '#464b52';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#855832';
        ctx.fillRect(x + 1, y + 5, 14, 3);
        ctx.fillRect(x + 1, y + 9, 14, 3);
        break;
      case TileType.SANDBOX:
        ctx.fillStyle = '#b89f69';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#ccb47a';
        ctx.fillRect(x + 2, y + 2, 12, 12);
        break;
      case TileType.DUMPSTER:
        ctx.fillStyle = '#28362a';
        ctx.fillRect(x + 1, y + 2, 14, 12);
        ctx.fillStyle = '#456149';
        ctx.fillRect(x + 2, y + 3, 12, 9);
        break;
      case TileType.TIRES:
        ctx.fillStyle = '#52504c';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#1b1d21';
        ctx.fillRect(x + 2, y + 4, 12, 10);
        ctx.fillStyle = '#2e3238';
        ctx.fillRect(x + 3, y + 2, 10, 8);
        break;
      case TileType.BRICKS:
        ctx.fillStyle = '#666764';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#8c4430';
        ctx.fillRect(x + 2, y + 7, 5, 3);
        ctx.fillRect(x + 8, y + 8, 5, 3);
        ctx.fillRect(x + 5, y + 4, 5, 3);
        break;
      case TileType.WRECK_CAR:
        ctx.fillStyle = '#52504c';
        ctx.fillRect(x, y, 16, 16);
        ctx.fillStyle = '#5e392a';
        ctx.fillRect(x + 1, y + 4, 14, 9);
        ctx.fillStyle = '#855138';
        ctx.fillRect(x + 3, y + 2, 9, 5);
        break;
      default:
        ctx.fillStyle = '#464b52';
        ctx.fillRect(x, y, 16, 16);
    }
  }

  // ===== RENDERING =====

  private render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    if (this.activeStairwell && this.phase === 'PLAYING') {
      this.renderStairwellInterior(ctx, this.activeStairwell);
      return;
    }

    ctx.fillStyle = '#1b1d21';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      sx = (Math.random() - 0.5) * this.shakeAmp * 2;
      sy = (Math.random() - 0.5) * this.shakeAmp * 2;
    }

    ctx.save();
    ctx.translate(Math.round(-this.camX + sx), Math.round(-this.camY + sy));

    ctx.drawImage(this.worldCanvas, 0, 0);

    // Subtle enterable stairwell door indicators
    for (const sw of this.map.stairwells) {
      const dx = sw.doorTx * TILE_SIZE + 8;
      const dy = sw.doorTy * TILE_SIZE;
      const bob = Math.sin(this.animTime * 4 + dx) * 1.5;
      ctx.fillStyle = '#171a20';
      ctx.fillRect(Math.round(dx - 8), Math.round(dy - 9 + bob), 16, 8);
      ctx.fillStyle = '#9be8b0';
      ctx.font = 'bold 5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ВХОД', Math.round(dx), Math.round(dy - 3 + bob));
    }

    for (const c of this.map.carpets) {
      ctx.drawImage(this.sprites.carpet, Math.round(c.x - 12), Math.round(c.y - 14));
    }

    // Active drop spots
    for (const s of this.map.dropSpots) {
      if (!s.active) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 6 + s.x * 0.1);
      const col = s.isQuestTarget ? '#ffd43b' : '#4ecbff';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      const r = 6 + Math.round(pulse * 2);
      ctx.globalAlpha = 0.65 + pulse * 0.3;
      ctx.strokeRect(Math.round(s.x - r), Math.round(s.y - r + 2), r * 2, r * 2 - 2);
      ctx.globalAlpha = 1;
      ctx.drawImage(this.sprites.powderIcon, Math.round(s.x - 6), Math.round(s.y - 10 - Math.sin(this.animTime * 5 + s.y) * 2));
    }

    for (const p of this.map.pickups) {
      if (p.collected) continue;
      const bob = Math.round(Math.sin(this.animTime * 4 + p.x) * 1.5);
      const img = p.type === 'bottle' ? this.sprites.bottleIcon : p.type === 'powder' ? this.sprites.powderIcon : this.sprites.semechkiIcon;
      ctx.drawImage(img, Math.round(p.x - img.width / 2), Math.round(p.y - img.height / 2 + bob));
    }

    // Vision cones (only for non-stunned cops!)
    if (this.phase === 'PLAYING' || this.phase === 'PAUSED' || this.phase === 'SHOP') {
      for (const cop of this.cops) {
        if (cop.state === 'stunned') continue;
        const range = cop.state === 'chase' ? 92 : 82;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cop.x, cop.y + 4);
        ctx.arc(cop.x, cop.y + 4, range, cop.angle - 0.65, cop.angle + 0.65);
        ctx.closePath();
        ctx.fillStyle =
          cop.state === 'chase' ? 'rgba(235, 64, 52, 0.22)' :
          cop.state === 'suspicious' || cop.state === 'search' ? 'rgba(245, 190, 65, 0.18)' :
          'rgba(240, 232, 165, 0.11)';
        ctx.fill();
        ctx.restore();
      }
    }

    // Depth-sorted actors
    const drawList: Array<{ y: number; fn: () => void }> = [];

    for (const b of this.map.birches) {
      drawList.push({ y: b.y + 8, fn: () => ctx.drawImage(this.sprites.birch, Math.round(b.x - 12), Math.round(b.y - 24)) });
    }
    for (const l of this.map.lamps) {
      drawList.push({
        y: l.y + 6,
        fn: () => {
          ctx.fillStyle = '#252930';
          ctx.fillRect(Math.round(l.x - 1), Math.round(l.y - 18), 2, 20);
          ctx.fillStyle = '#ffe285';
          ctx.fillRect(Math.round(l.x - 2), Math.round(l.y - 16), 4, 2);
        },
      });
    }

    // VAZ-2106
    if (this.phase === 'VICTORY' || this.phase === 'TRANSITION') {
      drawList.push({
        y: this.victoryCarY + 12,
        fn: () => {
          const bx = Math.round(this.victoryCarX - 29);
          const by = Math.round(this.victoryCarY - 15 + Math.sin(this.animTime * 22) * 0.7);
          ctx.drawImage(this.sprites.lada2106, bx, by);
          ctx.fillStyle = 'rgba(255, 240, 150, 0.28)';
          ctx.beginPath();
          ctx.moveTo(bx + 56, by + 13);
          ctx.lineTo(bx + 120, by + 1);
          ctx.lineTo(bx + 120, by + 30);
          ctx.closePath();
          ctx.fill();
        },
      });
    } else {
      drawList.push({
        y: this.map.carPos.y + 12,
        fn: () => {
          const cx = Math.round(this.map.carPos.x - 29);
          const cy = Math.round(this.map.carPos.y - 15);
          ctx.drawImage(this.sprites.lada2106, cx, cy);
          const ready = this.canTravelNext();
          const tag = !this.ownsCar
            ? ready ? 'КУПИТЬ [E]' : '20 000 ₽'
            : ready ? 'В ПУТЬ! [E]' : `${this.districtQuestsDone}/${this.map.requiredQuests} ДЕЛ`;
          ctx.fillStyle = ready ? '#2b8a3e' : '#1b1d21';
          ctx.fillRect(cx + 8, cy - 11, 42, 10);
          ctx.strokeStyle = ready ? '#8ce99a' : '#f2c14e';
          ctx.strokeRect(cx + 8, cy - 11, 42, 10);
          ctx.fillStyle = ready ? '#d3f9d8' : '#ffe066';
          ctx.font = 'bold 5.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(tag, cx + 29, cy - 4);
        },
      });
    }

    // Patrol car
    drawList.push({
      y: this.patrolCar.y + 10,
      fn: () => {
        const c = this.patrolCar;
        const isH = Math.abs(Math.cos(c.angle)) >= Math.abs(Math.sin(c.angle));
        const img = isH ? this.sprites.patrolCarH : this.sprites.patrolCarV;
        ctx.save();
        ctx.translate(Math.round(c.x), Math.round(c.y));
        if (isH && Math.cos(c.angle) < 0) ctx.scale(-1, 1);
        ctx.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2));
        const redOn = Math.sin(c.sirenPhase) > 0;
        ctx.fillStyle = redOn ? 'rgba(255, 50, 50, 0.5)' : 'rgba(60, 140, 255, 0.5)';
        ctx.beginPath();
        ctx.arc(redOn ? -3 : 3, -9, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
    });

    // NPCs
    for (const n of this.map.npcs) {
      drawList.push({
        y: n.y + 8,
        fn: () => {
          const img =
            n.skin === 'baba' ? this.sprites.npcBaba :
            n.skin === 'boryan' ? this.sprites.npcBoryan :
            n.skin === 'valera' ? this.sprites.npcValera : this.sprites.npcSanyok;
          ctx.drawImage(img, Math.round(n.x - 8), Math.round(n.y - 12));
          if (n.isShop) {
            ctx.fillStyle = '#1f5ea6';
            ctx.fillRect(Math.round(n.x - 7), Math.round(n.y - 22), 14, 7);
            ctx.fillStyle = '#ffe994';
            ctx.font = 'bold 5px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('24ч', Math.round(n.x), Math.round(n.y - 17));
          } else {
            const offer = this.getQuestOfferForNpc(n.id);
            if (offer) {
              const bob = Math.sin(this.animTime * 6) * 1.5;
              ctx.fillStyle = offer.isSpecial ? '#be4bdb' : '#ffd43b';
              ctx.fillRect(Math.round(n.x - 4), Math.round(n.y - 23 + bob), 8, 8);
              ctx.fillStyle = offer.isSpecial ? '#fff' : '#1a1c20';
              ctx.font = 'bold 7px monospace';
              ctx.textAlign = 'center';
              ctx.fillText(offer.isSpecial ? '★' : '!', Math.round(n.x), Math.round(n.y - 16 + bob));
            }
          }
        },
      });
    }

    // Cops
    for (const cop of this.cops) {
      drawList.push({
        y: cop.y + 8,
        fn: () => {
          const moving = cop.state === 'patrol' || cop.state === 'chase';
          const img = !moving ? this.sprites.copIdle : Math.sin(cop.walkPhase) > 0 ? this.sprites.copWalk1 : this.sprites.copWalk2;
          ctx.save();
          ctx.translate(Math.round(cop.x), Math.round(cop.y - 11));
          if (cop.dir === 'left') ctx.scale(-1, 1);
          if (cop.state === 'stunned') {
            ctx.globalAlpha = 0.85;
            ctx.rotate(Math.sin(this.animTime * 5) * 0.25);
          }
          ctx.drawImage(img, -8, 0);
          ctx.restore();

          if (cop.state === 'stunned') {
            // Spinning dizzy stars overhead!
            for (let i = 0; i < 3; i++) {
              const a = this.animTime * 6 + (i * Math.PI * 2) / 3;
              const sxp = Math.round(cop.x + Math.cos(a) * 8);
              const syp = Math.round(cop.y - 17 + Math.sin(a) * 3);
              ctx.fillStyle = i % 2 === 0 ? '#ffe066' : '#fff3bf';
              ctx.fillRect(sxp, syp, 2, 2);
            }
          } else if (cop.state === 'chase') {
            ctx.fillStyle = '#e03131';
            ctx.fillRect(Math.round(cop.x - 3), Math.round(cop.y - 22), 6, 8);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 7px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('!', Math.round(cop.x), Math.round(cop.y - 15));
          } else if (cop.alertLevel > 0.18 || cop.state === 'search') {
            ctx.fillStyle = '#f59f00';
            ctx.fillRect(Math.round(cop.x - 3), Math.round(cop.y - 22), 6, 8);
            ctx.fillStyle = '#1b1d21';
            ctx.font = 'bold 7px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('?', Math.round(cop.x), Math.round(cop.y - 15));
          }
          if (cop.shoutTimer > 0 && cop.shoutText) {
            ctx.font = 'bold 6px monospace';
            const tw = ctx.measureText(cop.shoutText).width + 6;
            ctx.fillStyle = 'rgba(20, 22, 26, 0.9)';
            ctx.fillRect(Math.round(cop.x - tw / 2), Math.round(cop.y - 32), tw, 9);
            ctx.fillStyle = cop.state === 'stunned' ? '#ffe066' : '#ff8787';
            ctx.textAlign = 'center';
            ctx.fillText(cop.shoutText, Math.round(cop.x), Math.round(cop.y - 25));
          }
        },
      });
    }

    // Player + bat swing arc
    if (this.phase !== 'VICTORY' && this.phase !== 'TRANSITION') {
      drawList.push({
        y: this.py + 8,
        fn: () => this.drawPlayerWithBat(ctx, this.px, this.py, true),
      });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.fn();

    // Warm streetlamp pools
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this.map.lamps) {
      const grad = ctx.createRadialGradient(l.x, l.y - 6, 2, l.x, l.y - 6, 38);
      grad.addColorStop(0, 'rgba(245, 198, 95, 0.22)');
      grad.addColorStop(1, 'rgba(245, 198, 95, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(l.x, l.y - 6, 38, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    for (const p of this.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    for (const l of this.leaves) {
      ctx.fillStyle = l.color;
      ctx.fillRect(Math.round(l.x), Math.round(l.y), l.size, l.size);
    }

    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    for (const f of this.floatingTexts) {
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.fillStyle = '#111317';
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.fillStyle = this.map.themeTint;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    if (this.isChased) {
      const flash = Math.sin(this.animTime * 11);
      ctx.strokeStyle = flash > 0 ? 'rgba(235, 55, 55, 0.48)' : 'rgba(55, 130, 255, 0.48)';
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, this.viewW, this.viewH);
    }
    if (this.damageFlash > 0) {
      ctx.fillStyle = `rgba(220, 40, 40, ${this.damageFlash * 0.45})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    if (this.phase === 'PLAYING') {
      this.drawObjectiveArrow(ctx);
      this.renderMinimap();
    }
  }

  private drawPlayerWithBat(ctx: CanvasRenderingContext2D, x: number, y: number, allowPlaceBar: boolean): void {
    if (this.invulnTimer > 0 && Math.floor(this.animTime * 14) % 2 === 0) return;
    let img = this.sprites.playerIdle;
    if (this.placingSpotId) img = this.sprites.playerPlace;
    else if (this.isSquatting) img = this.sprites.playerSquat;
    else if (this.pWalkPhase > 0 && this.getMoveVector().moving) {
      img = Math.sin(this.pWalkPhase) > 0 ? this.sprites.playerWalk1 : this.sprites.playerWalk2;
    }

    ctx.save();
    if (this.isHidden && !this.activeStairwell) ctx.globalAlpha = 0.58;
    ctx.translate(Math.round(x), Math.round(y - 11));
    if (this.pDir === 'left') ctx.scale(-1, 1);
    ctx.drawImage(img, -8, 0);
    ctx.restore();

    // Crisp swinging wooden baseball bat animation!
    if (this.batSwingTimer > 0) {
      const progress = 1 - this.batSwingTimer / 0.24;
      const swingAng = this.batSwingAngle - 1.1 + progress * 2.2;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y - 2));
      ctx.rotate(swingAng);
      ctx.fillStyle = 'rgba(255, 240, 175, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 26, -0.45, 0.45);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      // Wooden bat shaft
      ctx.fillStyle = '#c48a4a';
      ctx.fillRect(6, -2, 18, 4);
      ctx.fillStyle = '#754c24';
      ctx.fillRect(4, -1, 5, 2);
      ctx.restore();
    }

    if (allowPlaceBar && this.placingSpotId) {
      ctx.fillStyle = '#14161a';
      ctx.fillRect(Math.round(x - 11), Math.round(y - 18), 22, 4);
      ctx.fillStyle = '#4ecbff';
      ctx.fillRect(Math.round(x - 10), Math.round(y - 17), Math.round(20 * this.placingProgress), 2);
    }
  }

  private renderStairwellInterior(ctx: CanvasRenderingContext2D, sw: StairwellDef): void {
    ctx.fillStyle = '#12141a';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const ox = Math.round((this.viewW - STAIR_W) / 2);
    const oy = Math.round((this.viewH - STAIR_H) / 2);
    ctx.save();
    ctx.translate(ox, oy);

    // Concrete floor
    ctx.fillStyle = '#5c5f63';
    ctx.fillRect(16, 48, STAIR_W - 32, STAIR_H - 60);
    // Floor tile lines
    ctx.fillStyle = '#484b4f';
    for (let y = 64; y < STAIR_H - 12; y += 24) ctx.fillRect(16, y, STAIR_W - 32, 1);

    // Iconic Soviet stairwell walls (upper whitewashed, lower green/blue/plum oil paint!)
    ctx.fillStyle = sw.wallColor;
    ctx.fillRect(16, 14, STAIR_W - 32, 22);
    ctx.fillStyle = sw.paintColor;
    ctx.fillRect(16, 36, STAIR_W - 32, 22);
    ctx.fillStyle = '#1f2329';
    ctx.fillRect(16, 35, STAIR_W - 32, 2);

    // Stairs backdrop in center
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#696c70' : '#4f5257';
      ctx.fillRect(128, 56 + i * 7, 64, 7);
    }

    // Graffiti on back wall
    ctx.fillStyle = 'rgba(240, 220, 140, 0.55)';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(sw.graffiti, STAIR_W / 2, 30);

    // Evening window
    ctx.fillStyle = '#21262e';
    ctx.fillRect(190, 18, 28, 24);
    ctx.fillStyle = '#3d5673';
    ctx.fillRect(192, 20, 24, 20);
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(198, 28, 3, 3);
    ctx.fillRect(208, 31, 3, 3);

    // Exit door at bottom
    ctx.fillStyle = '#2b3a34';
    ctx.fillRect(STAIR_W / 2 - 22, STAIR_H - 20, 44, 14);
    ctx.fillStyle = '#9be8b0';
    ctx.font = 'bold 6px monospace';
    ctx.fillText('ВЫХОД [E]', STAIR_W / 2, STAIR_H - 11);

    // Draw interactive indoor loots & NPCs
    for (const loot of sw.loots) {
      if (loot.kind === 'mailbox') {
        ctx.fillStyle = loot.used ? '#3d454d' : '#53687d';
        ctx.fillRect(loot.x - 16, loot.y - 12, 32, 22);
        ctx.fillStyle = '#1b1f24';
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 3; c++) {
            ctx.fillRect(loot.x - 13 + c * 10, loot.y - 9 + r * 9, 8, 2);
          }
        }
      } else if (loot.kind === 'stash') {
        ctx.fillStyle = loot.used ? '#3e3d3a' : '#8f5d38';
        ctx.fillRect(loot.x - 12, loot.y - 10, 24, 18);
        ctx.fillStyle = '#d9b54e';
        if (!loot.used) ctx.fillRect(loot.x - 2, loot.y - 3, 4, 4);
      } else if (loot.kind === 'powder') {
        if (!loot.used) ctx.drawImage(this.sprites.powderIcon, Math.round(loot.x - 6), Math.round(loot.y - 8));
      } else if (loot.kind === 'npc') {
        ctx.drawImage(this.sprites.npcBaba, Math.round(loot.x - 8), Math.round(loot.y - 12));
      }

      if (!loot.used) {
        const pulse = Math.sin(this.animTime * 6 + loot.x) * 1.5;
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(Math.round(loot.x - 3), Math.round(loot.y - 24 + pulse), 6, 8);
        ctx.fillStyle = '#181a1f';
        ctx.font = 'bold 6px monospace';
        ctx.fillText('!', Math.round(loot.x), Math.round(loot.y - 18 + pulse));
      }
    }

    // Player inside stairwell
    this.drawPlayerWithBat(ctx, this.inX, this.inY, false);

    // Warm hanging bare bulb light pool
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(STAIR_W / 2, 74, 4, STAIR_W / 2, 92, 130);
    g.addColorStop(0, 'rgba(250, 206, 110, 0.28)');
    g.addColorStop(1, 'rgba(250, 206, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(16, 14, STAIR_W - 32, STAIR_H - 26);
    ctx.restore();

    // Floating texts inside stairwell
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    for (const f of this.floatingTexts) {
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.fillStyle = '#111317';
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawObjectiveArrow(ctx: CanvasRenderingContext2D): void {
    let tx = 0;
    let ty = 0;
    let col = '#ffd43b';
    let found = false;

    if (this.canTravelNext()) {
      tx = this.map.carPos.x;
      ty = this.map.carPos.y;
      col = '#7cf29c';
      found = true;
    } else if (this.activeQuest?.kind === 'stairwell_loot' && this.map.stairwells.length > 0) {
      const sw = this.map.stairwells[0];
      tx = sw.doorTx * TILE_SIZE + 8;
      ty = sw.doorTy * TILE_SIZE + 16;
      col = '#be4bdb';
      found = true;
    } else if (this.packets <= 0) {
      tx = this.map.kioskPos.x;
      ty = this.map.kioskPos.y;
      col = '#ff922b';
      found = true;
    } else {
      let bestD = Infinity;
      const qSpots = this.map.dropSpots.filter((s) => s.active && s.isQuestTarget);
      const list = qSpots.length > 0 ? qSpots : this.map.dropSpots.filter((s) => s.active);
      for (const s of list) {
        const d = dist(this.px, this.py, s.x, s.y);
        if (d < bestD) {
          bestD = d;
          tx = s.x;
          ty = s.y;
          col = s.isQuestTarget ? '#ffd43b' : '#4ecbff';
          found = true;
        }
      }
    }

    if (!found) return;
    const screenX = tx - this.camX;
    const screenY = ty - this.camY;
    if (screenX > 16 && screenX < this.viewW - 16 && screenY > 28 && screenY < this.viewH - 20) return;

    const ang = Math.atan2(ty - this.py, tx - this.px);
    const pad = 18;
    const ax = clamp(this.viewW / 2 + Math.cos(ang) * (this.viewW / 2 - pad), pad, this.viewW - pad);
    const ay = clamp(this.viewH / 2 + Math.sin(ang) * (this.viewH / 2 - pad), 36, this.viewH - 26);

    ctx.save();
    ctx.translate(Math.round(ax), Math.round(ay));
    ctx.rotate(ang);
    ctx.fillStyle = '#111317';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private renderMinimap(): void {
    const ctx = this.minimapCtx;
    const c = this.minimapCanvas;
    if (!ctx || !c) return;
    const s = 2;
    ctx.fillStyle = '#20242b';
    ctx.fillRect(0, 0, c.width, c.height);

    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const t = this.map.tiles[ty][tx];
        ctx.fillStyle =
          t === TileType.ROAD || t === TileType.ROAD_LINE_H || t === TileType.ROAD_LINE_V ? '#40454f' :
          t === TileType.KHRUSH_DOOR ? '#9be8b0' :
          isSolidTile(t) ? (t === TileType.KIOSK ? '#3d7cc4' : '#7a756c') :
          t === TileType.GRASS || t === TileType.BUSH ? '#3f4f32' : '#2f333a';
        ctx.fillRect(tx * s, ty * s, s, s);
      }
    }

    for (const sp of this.map.dropSpots) {
      if (!sp.active) continue;
      ctx.fillStyle = sp.isQuestTarget ? '#ffd43b' : '#4ecbff';
      ctx.fillRect(Math.floor(sp.x / TILE_SIZE) * s - 1, Math.floor(sp.y / TILE_SIZE) * s - 1, 4, 4);
    }

    ctx.fillStyle = this.canTravelNext() ? '#51cf66' : '#e8764a';
    ctx.fillRect(Math.floor(this.map.carPos.x / TILE_SIZE) * s - 2, Math.floor(this.map.carPos.y / TILE_SIZE) * s - 2, 5, 5);

    for (const cop of this.cops) {
      ctx.fillStyle = cop.state === 'stunned' ? '#ffe066' : cop.state === 'chase' && Math.floor(this.animTime * 10) % 2 === 0 ? '#ff4444' : '#5c94ff';
      ctx.fillRect(Math.floor(cop.x / TILE_SIZE) * s - 1, Math.floor(cop.y / TILE_SIZE) * s - 1, 3, 3);
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.floor(this.px / TILE_SIZE) * s - 2, Math.floor(this.py / TILE_SIZE) * s - 2, 4, 4);
  }

  // ===== HUD & SAVE =====

  private getInteractPrompt(): string | null {
    if (this.activeStairwell) {
      if (dist(this.inX, this.inY, STAIR_W / 2, STAIR_H - 22) < 28) return '[E] Выйти на улицу';
      for (const loot of this.activeStairwell.loots) {
        if (dist(this.inX, this.inY, loot.x, loot.y) < 30 && (!loot.used || loot.kind === 'npc')) {
          return `[E] ${loot.label}`;
        }
      }
      return null;
    }

    if (dist(this.px, this.py, this.map.carPos.x, this.map.carPos.y + 8) < 42) {
      if (!this.ownsCar) return this.cash >= GOAL_CASH ? '[E] КУПИТЬ ВАЗ-2106!' : `[E] ВАЗ-2106 (${GOAL_CASH.toLocaleString('ru-RU')} ₽)`;
      if (this.districtQuestsDone >= this.map.requiredQuests) {
        const idx = DISTRICT_ORDER.indexOf(this.district);
        return idx < DISTRICT_ORDER.length - 1 ? `[E] Уехать в ${DISTRICT_NAMES[DISTRICT_ORDER[idx + 1]]}!` : '[E] Финал! Уехать легендой!';
      }
      return `[E] Закрой ещё ${this.map.requiredQuests - this.districtQuestsDone} задания района`;
    }
    const sw = this.findNearestStairwell(28);
    if (sw) return `[E] Войти: ${sw.title}`;
    const spot = this.findNearestActiveSpot(24);
    if (spot) return this.packets > 0 ? `[E] Заложить (+${spot.reward} ₽)` : 'Нужен порошок (Ларёк 24ч)';
    const npc = this.findNearestNpc(30);
    if (npc) return npc.isShop ? '[E] Ларёк Дяди Валеры' : `[E] ${npc.name}`;
    return null;
  }

  private emitHud(): void {
    const npc = !this.activeStairwell ? this.findNearestNpc(32) : null;
    const offer = npc ? this.getQuestOfferForNpc(npc.id) : null;
    this.onHudUpdate({
      phase: this.phase,
      district: this.district,
      districtIndex: DISTRICT_ORDER.indexOf(this.district),
      districtName: DISTRICT_NAMES[this.district],
      ownsCar: this.ownsCar,
      districtQuestsDone: this.districtQuestsDone,
      districtQuestsRequired: this.map.requiredQuests,
      districtGoalCash: GOAL_CASH,
      canTravelNext: this.canTravelNext(),
      insideStairwell: this.activeStairwell ? { title: this.activeStairwell.title, subtitle: this.activeStairwell.subtitle } : null,
      transitionTargetName: this.transitionTarget ? DISTRICT_NAMES[this.transitionTarget] : null,
      cash: this.cash,
      goalCash: GOAL_CASH,
      packets: this.packets,
      maxPackets: this.getMaxPackets(),
      batUses: this.batUses,
      maxBatUses: MAX_BAT_USES,
      stamina: this.stamina,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      heat: this.heat,
      isChased: this.isChased,
      escapeProgress: clamp(this.escapeTimer / this.escapeDuration, 0, 1),
      isHidden: this.isHidden,
      isSquatting: this.isSquatting,
      zone: this.currentZone,
      activeQuest: this.activeQuest ? { ...this.activeQuest } : null,
      questOfferNpc: offer && npc ? { npcId: npc.id, name: npc.name, title: offer.title, desc: offer.desc, reward: offer.reward, isSpecial: offer.isSpecial } : null,
      interactPrompt: this.getInteractPrompt(),
      placingProgress: this.placingProgress,
      toast: this.toast ? { text: this.toast.text, tone: this.toast.tone } : null,
      dialogue: this.dialogue ? { speaker: this.dialogue.speaker, text: this.dialogue.text } : null,
      upgrades: { ...this.upgrades },
      stats: {
        totalDrops: this.totalDrops,
        totalEscapes: this.totalEscapes,
        totalCaught: this.totalCaught,
        totalStuns: this.totalStuns,
        stairwellsVisited: this.stairwellsVisited,
        bottlesCollected: this.bottlesCollected,
        questsCompleted: this.questsCompleted,
        elapsedSec: Math.floor(this.elapsedSec),
      },
      trackId: this.audio.getTrack(),
      muted: this.audio.isMuted(),
      canBuyCar: this.cash >= GOAL_CASH,
      hasSave: this.hasSaveFlag,
      semechkiBoost: this.semechkiBoost,
    });
  }

  private checkHasSave(): boolean {
    const s = this.readSave();
    return Boolean(s && (s.cash > 0 || s.totalDrops > 0 || s.ownsCar));
  }

  private readSave(): SaveData | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as SaveData;
    } catch {
      return null;
    }
  }

  private saveGame(): void {
    try {
      const data: SaveData = {
        district: this.district,
        ownsCar: this.ownsCar,
        cash: this.cash,
        packets: this.packets,
        batUses: this.batUses,
        hearts: this.hearts,
        maxHearts: this.maxHearts,
        totalDrops: this.totalDrops,
        totalEscapes: this.totalEscapes,
        totalCaught: this.totalCaught,
        totalStuns: this.totalStuns,
        stairwellsVisited: this.stairwellsVisited,
        bottlesCollected: this.bottlesCollected,
        questsCompleted: this.questsCompleted,
        completedQuestIds: this.completedQuestIds,
        districtQuestsDone: this.districtQuestsDone,
        upgrades: this.upgrades,
        bestTimeSec: null,
        elapsedSec: this.elapsedSec,
        trackId: this.audio.getTrack(),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      this.hasSaveFlag = true;
    } catch {
      // ignore storage errors
    }
  }
}
