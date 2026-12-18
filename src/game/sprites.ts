// Procedural crisp pixel-art sprite generator (cached offscreen canvases)

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  palette: Record<string, string>,
  ox = 0,
  oy = 0
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

export interface SpriteBank {
  playerIdle: HTMLCanvasElement;
  playerWalk1: HTMLCanvasElement;
  playerWalk2: HTMLCanvasElement;
  playerSquat: HTMLCanvasElement;
  playerPlace: HTMLCanvasElement;
  copIdle: HTMLCanvasElement;
  copWalk1: HTMLCanvasElement;
  copWalk2: HTMLCanvasElement;
  npcBaba: HTMLCanvasElement;
  npcBoryan: HTMLCanvasElement;
  npcValera: HTMLCanvasElement;
  npcSanyok: HTMLCanvasElement;
  lada2106: HTMLCanvasElement;
  patrolCarH: HTMLCanvasElement;
  patrolCarV: HTMLCanvasElement;
  birch: HTMLCanvasElement;
  carpet: HTMLCanvasElement;
  powderIcon: HTMLCanvasElement;
  bottleIcon: HTMLCanvasElement;
  semechkiIcon: HTMLCanvasElement;
}

const PLAYER_PAL: Record<string, string> = {
  o: '#101216', // outline
  k: '#5a4a3a', // ded flat cap tweed brown
  K: '#75624d', // cap highlight
  v: '#3b3026', // cap visor
  s: '#eac096', // skin
  S: '#c99a72', // skin shade
  e: '#16181f', // eye
  a: '#19202e', // Adidas tracksuit navy-black
  A: '#263147', // tracksuit highlight
  w: '#f5f6f8', // iconic 3 white Adidas stripes & sneakers
  g: '#b9c0cc', // sneaker shade
  z: '#d9a441', // zipper/gold chain glint
};

// 16x20 classic Adidas пацанчик in flat cap (кепка как у деда)
const P_IDLE = [
  '.....oooooo.....',
  '....oKKKKKKo....',
  '...oKKKKKKKKo...',
  '...okkkkkkkko...',
  '..oovvvvvvvvoo..',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...ooaAzzAaoo...',
  '..owaAaaaaAowo..',
  '..owaaAAAAaowo..',
  '..owaAaaaaAowo..',
  '..osaaAAAAaoso..',
  '...oaaaaaaaaо...',
  '...owaowwoawo...',
  '...owawoowawo...',
  '...owawoowawo...',
  '...owaa..aawo...',
  '...owwo..owwo...',
  '...oooo..oooo...',
];

// Clean ASCII Cyrillic-free version so every char matches palette
const P_IDLE_CLEAN = [
  '.....oooooo.....',
  '....oKKKKKKo....',
  '...oKKKKKKKKo...',
  '...okkkkkkkko...',
  '..oovvvvvvvvoo..',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...ooaAzzAaoo...',
  '..owaAaaaaAowo..',
  '..owaaAAAAaowo..',
  '..owaAaaaaAowo..',
  '..osaaAAAAaoso..',
  '...oaaaaaaaao...',
  '...owaowwoawo...',
  '...owawoowawo...',
  '...owawoowawo...',
  '...owaa..aawo...',
  '...owwo..owwo...',
  '...oooo..oooo...',
];

const P_WALK1 = [
  '.....oooooo.....',
  '....oKKKKKKo....',
  '...oKKKKKKKKo...',
  '...okkkkkkkko...',
  '..oovvvvvvvvoo..',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...ooaAzzAaoo...',
  '..owaAaaaaAowo..',
  '..owaaAAAAaowo..',
  '..osaaAAAAaowo..',
  '...oaaAAAAaoso..',
  '...oaaaaaaaao...',
  '...owaowwoawo...',
  '..owawo..oawo...',
  '..owwo...owao...',
  '..oooo...owwo...',
  '.........oooo...',
  '................',
];

const P_WALK2 = [
  '.....oooooo.....',
  '....oKKKKKKo....',
  '...oKKKKKKKKo...',
  '...okkkkkkkko...',
  '..oovvvvvvvvoo..',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...ooaAzzAaoo...',
  '..owaAaaaaAowo..',
  '..owaaAAAAaowo..',
  '..owaaAAAAaoso..',
  '..osaaAAAAaao...',
  '...oaaaaaaaao...',
  '...owaowwoawo...',
  '...owao..owawo..',
  '...oao...owwo...',
  '...owwo..oooo...',
  '...oooo.........',
  '................',
];

// Iconic Gopnik Squat (на кортах!)
const P_SQUAT = [
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '....oKKKKKKo....',
  '...oKKKKKKKKo...',
  '...okkkkkkkko...',
  '..oovvvvvvvvoo..',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...ooaAzzAaoo...',
  '..oowaAAAAawoo..',
  '.owaaAAAAaaawwo.',
  '.owsoaa..aaoswo.',
  '.owawao..oawawo.',
  '..owwo....owwo..',
  '..oooo....oooo..',
  '................',
  '................',
];

// Placing packet crouched down
const P_PLACE = [
  '................',
  '................',
  '.....oooooo.....',
  '....oKKKKKKo....',
  '...oKKKKKKKKo...',
  '...okkkkkkkko...',
  '..oovvvvvvvvoo..',
  '....osssssso....',
  '....oseSSeso....',
  '...ooaAzzAaoo...',
  '..owaAaaaaAowo..',
  '..owaaAAAAaowo..',
  '..osaaAAAAaoso..',
  '...oswwwwwoso...',
  '...owao..oawo...',
  '...owawoowawo...',
  '...owwo..owwo...',
  '...oooo..oooo...',
  '................',
  '................',
];

// Police Officer (Мент)
const COP_PAL: Record<string, string> = {
  o: '#0e1116',
  c: '#4c5c70', // furazhka crown
  C: '#657891', // crown highlight
  r: '#c93838', // red band
  g: '#e6b83e', // gold cockade / badge
  v: '#1c222b', // visor
  s: '#e5b88f',
  S: '#c4926c',
  e: '#12151c',
  u: '#4a5a6e', // militia grey-blue jacket
  U: '#5e718a',
  b: '#2b323d', // belt & boots
  t: '#1f252e', // baton
  R: '#e04138', // red stripe on pants
};

const C_IDLE = [
  '....oooooooo....',
  '...oCCCCCCCCo...',
  '..oCCCCCCCCCCo..',
  '...orrrggrrro...',
  '...ovvvvvvvvo...',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...oouUggUuoo...',
  '..oUuuUuuUuuUo..',
  '..ouuuUUUUuuuo.t',
  '..ouuuUUUUuuuo.t',
  '..osubbbbbbuso.t',
  '...ouuuuuuuuoo..',
  '...ouRu..uRuo...',
  '...ouRu..uRuo...',
  '...ouRu..uRuo...',
  '...obbo..obbo...',
  '...obbo..obbo...',
  '...oooo..oooo...',
];

const C_WALK1 = [
  '....oooooooo....',
  '...oCCCCCCCCo...',
  '..oCCCCCCCCCCo..',
  '...orrrggrrro...',
  '...ovvvvvvvvo...',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...oouUggUuoo...',
  '..oUuuUuuUuuUo.t',
  '..ouuuUUUUuuuo.t',
  '..osuuUUUUuuuo.t',
  '...oubbbbbbuso..',
  '...ouuuuuuuuoo..',
  '..ouRu...uRuo...',
  '..ouRu...obbo...',
  '..obbo...oooo...',
  '..oooo..........',
  '................',
  '................',
];

const C_WALK2 = [
  '....oooooooo....',
  '...oCCCCCCCCo...',
  '..oCCCCCCCCCCo..',
  '...orrrggrrro...',
  '...ovvvvvvvvo...',
  '....osssssso....',
  '....oseSSeso....',
  '....osssssso....',
  '...oouUggUuoo...',
  '..oUuuUuuUuuUo..',
  '..ouuuUUUUuuuo.t',
  '..ouuuUUUUuuso.t',
  '..osubbbbbbuoo.t',
  '...ouuuuuuuuoo..',
  '...ouRu..ouRu...',
  '...obbo..ouRu...',
  '...oooo..obbo...',
  '.........oooo...',
  '................',
  '................',
];

function createCharacter(rows: string[], pal: Record<string, string>): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  // Contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(3, 18, 10, 2);
  drawGrid(ctx, rows, pal);
  return c;
}

function createNpc(skin: 'baba' | 'boryan' | 'valera' | 'sanyok'): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(3, 18, 10, 2);

  if (skin === 'baba') {
    const pal: Record<string, string> = {
      o: '#151214',
      p: '#b8423f', // red floral platok
      P: '#d9695b',
      s: '#e8c4a6',
      e: '#1d1a1a',
      c: '#5c4166', // plum coat
      C: '#755482',
      b: '#3b2c25', // boots / avoska
      a: '#d8b46c',
    };
    drawGrid(ctx, [
      '.....oooooo.....',
      '....oPPPPPPo....',
      '...oPppppppPo...',
      '...opsssssspo...',
      '...opseSSespo...',
      '...oppssssppo...',
      '...oPccccccPo...',
      '..oCcCCCCCCcCo..',
      '..oCcCCCCCCcCo..',
      '..oCcCCCCCCcCo..',
      '..osCCCCCCCCsa..',
      '...oCCCCCCCCoa..',
      '...occccccccoa..',
      '...occcccccco...',
      '...occcccccco...',
      '...occcccccco...',
      '...obbo..obbo...',
      '...obbo..obbo...',
      '...oooo..oooo...',
    ], pal, 0, 1);
  } else if (skin === 'boryan') {
    const pal: Record<string, string> = {
      o: '#111216',
      h: '#2c2320',
      s: '#e8be98',
      e: '#16171a',
      j: '#3c2529', // dark maroon leather jacket
      J: '#59373d',
      g: '#e3b242', // gold chain
      p: '#262b38',
      w: '#e8e8e8',
    };
    drawGrid(ctx, [
      '.....oooooo.....',
      '....ohhhhhho....',
      '....ohhhhhho....',
      '....osssssso....',
      '....oseeeeso....',
      '....osssssso....',
      '...oojJggJjoo...',
      '..oJjjJjjJjjJo..',
      '..ojjjJJJJjjjo..',
      '..ojjjJJJJjjjo..',
      '..osjjJJJJjjso..',
      '...ojjjjjjjjo...',
      '...oppp..pppo...',
      '...oppp..pppo...',
      '...oppp..pppo...',
      '...oppp..pppo...',
      '...owwo..owwo...',
      '...oooo..oooo...',
    ], pal, 0, 2);
  } else if (skin === 'valera') {
    const pal: Record<string, string> = {
      o: '#111216',
      k: '#3d566e', // cap
      K: '#527291',
      s: '#e5b78c',
      m: '#5a4332', // mustache
      e: '#15181c',
      f: '#784836', // flannel
      a: '#2c5b82', // apron
      A: '#3d74a1',
      p: '#2a2e35',
    };
    drawGrid(ctx, [
      '.....oooooo.....',
      '....oKKKKKKo....',
      '...okkkkkkkko...',
      '..ookkkkkkkkoo..',
      '....osssssso....',
      '....oseSSeso....',
      '....osmmmmsо....',
      '...oofaaaafoo...',
      '..offaAAAAaffo..',
      '..offaAAAAaffo..',
      '..offaAAAAaffo..',
      '..osfaAAAAafso..',
      '...oaaaaaaaaо...',
      '...oppp..pppo...',
      '...oppp..pppo...',
      '...oppp..pppo...',
      '...oooo..oooo...',
    ], { ...pal, 'о': '#111216' }, 0, 2);
  } else {
    // Sanyok-Gonshik (green tracksuit + sunglasses)
    const pal: Record<string, string> = {
      o: '#111216',
      h: '#6e5234',
      s: '#eac096',
      g: '#151922', // sunglasses
      t: '#265c42',
      T: '#377d5b',
      w: '#f2f3f5',
    };
    drawGrid(ctx, [
      '.....oooooo.....',
      '....ohhhhhho....',
      '....ohhhhhho....',
      '....osssssso....',
      '...ooggssggoo...',
      '....osssssso....',
      '...ootTTTTtoo...',
      '..owtTttttTtwo..',
      '..owttTTTTttwo..',
      '..owttTTTTttwo..',
      '..osttTTTTttso..',
      '...otttttttto...',
      '...owtoowotwo...',
      '...owto..otwo...',
      '...owto..otwo...',
      '...owwo..owwo...',
      '...oooo..oooo...',
    ], pal, 0, 2);
  }
  return c;
}

// Glorious Rusty VAZ-2106 ("Шестёрка") - 58x30 pixels
function createLada2106(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(58, 30);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(3, 24, 52, 6);

  // Tires / steel wheels
  const drawWheel = (cx: number, cy: number) => {
    ctx.fillStyle = '#14161a';
    ctx.fillRect(cx - 5, cy - 3, 10, 8);
    ctx.fillStyle = '#252930';
    ctx.fillRect(cx - 4, cy - 2, 8, 6);
    ctx.fillStyle = '#9aa1aa'; // rusty hubcap
    ctx.fillRect(cx - 2, cy - 1, 4, 4);
    ctx.fillStyle = '#733b25'; // rust rim speck
    ctx.fillRect(cx - 2, cy + 2, 2, 1);
  };

  // Main body outline
  ctx.fillStyle = '#171112';
  ctx.fillRect(2, 11, 54, 15);
  ctx.fillRect(11, 3, 32, 10);

  // Cherry-ochre faded Soviet paint
  ctx.fillStyle = '#8f3a28';
  ctx.fillRect(3, 12, 52, 12);
  // Roof
  ctx.fillStyle = '#a44a34';
  ctx.fillRect(12, 4, 30, 8);
  // Side shoulder highlight
  ctx.fillStyle = '#ba5e40';
  ctx.fillRect(4, 12, 50, 2);
  ctx.fillRect(13, 4, 28, 2);

  // Lower rocker panel (rusty dark)
  ctx.fillStyle = '#5e271b';
  ctx.fillRect(3, 20, 52, 4);

  // Windows (classic boxy 2106 pillars!)
  ctx.fillStyle = '#171112';
  ctx.fillRect(13, 6, 28, 6);
  // Windshield / rear / side glass
  ctx.fillStyle = '#5d7c8d';
  ctx.fillRect(14, 7, 11, 5); // rear passenger window
  ctx.fillRect(27, 7, 12, 5); // front passenger window
  // Glare
  ctx.fillStyle = '#8fb0bf';
  ctx.fillRect(15, 7, 3, 2);
  ctx.fillRect(28, 7, 4, 2);
  // Subtle cracked tint sticker
  ctx.fillStyle = '#384c57';
  ctx.fillRect(21, 10, 4, 2);

  // Chrome window trim & side molding line (iconic 2106!)
  ctx.fillStyle = '#cfd4d8';
  ctx.fillRect(4, 16, 49, 1);
  ctx.fillStyle = '#382a26';
  ctx.fillRect(4, 17, 49, 1);

  // Door seam & chrome handles
  ctx.fillStyle = '#521e14';
  ctx.fillRect(26, 12, 1, 11);
  ctx.fillRect(13, 12, 1, 11);
  ctx.fillRect(40, 12, 1, 11);
  ctx.fillStyle = '#d8dee3';
  ctx.fillRect(22, 14, 3, 1);
  ctx.fillRect(35, 14, 3, 1);

  // Authentic rust patches!
  const rustColors = ['#542616', '#7a3f1f', '#9c5626', '#4a2114'];
  const patches = [
    [6, 19, 5, 3], [16, 20, 6, 3], [29, 18, 4, 4], [43, 19, 6, 3],
    [18, 12, 3, 2], [35, 4, 4, 2], [49, 14, 4, 3], [4, 13, 3, 2],
  ];
  patches.forEach(([x, y, w, h], i) => {
    ctx.fillStyle = rustColors[i % rustColors.length];
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#b56834';
    ctx.fillRect(x + 1, y + 1, Math.max(1, w - 2), 1);
  });

  // Chrome bumpers
  ctx.fillStyle = '#d6dce0';
  ctx.fillRect(1, 19, 3, 4);
  ctx.fillRect(54, 19, 3, 4);
  ctx.fillStyle = '#8b949c';
  ctx.fillRect(1, 22, 3, 1);
  ctx.fillRect(54, 22, 3, 1);

  // Front double headlight glint (right side) & orange turn signal
  ctx.fillStyle = '#f2e8a6';
  ctx.fillRect(54, 13, 2, 4);
  ctx.fillStyle = '#e0842b';
  ctx.fillRect(54, 17, 2, 2);

  // Rear taillight (left side)
  ctx.fillStyle = '#d4362c';
  ctx.fillRect(2, 13, 2, 4);
  ctx.fillStyle = '#e89835';
  ctx.fillRect(2, 17, 2, 1);

  // Roof antenna tilted back
  ctx.fillStyle = '#d0d5da';
  ctx.fillRect(13, 1, 1, 3);
  ctx.fillRect(12, 0, 1, 1);

  // Wheels on top
  drawWheel(13, 23);
  drawWheel(43, 23);

  return c;
}

// Militsiya Patrol Car (Horizontal) 48x24
function createPatrolCarH(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(48, 24);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(2, 18, 44, 6);

  // Body
  ctx.fillStyle = '#12151a';
  ctx.fillRect(2, 8, 44, 12);
  ctx.fillRect(10, 2, 27, 8);

  // Classic white-yellow Soviet militsiya livery
  ctx.fillStyle = '#d8d4be';
  ctx.fillRect(3, 9, 42, 10);
  ctx.fillStyle = '#ebe7d5';
  ctx.fillRect(11, 3, 25, 6);

  // Iconic blue stripe
  ctx.fillStyle = '#1f52a3';
  ctx.fillRect(3, 13, 42, 3);

  // Windows
  ctx.fillStyle = '#334859';
  ctx.fillRect(12, 4, 10, 4);
  ctx.fillRect(24, 4, 10, 4);
  ctx.fillStyle = '#7395ab';
  ctx.fillRect(13, 4, 3, 2);
  ctx.fillRect(25, 4, 3, 2);

  // Lightbar base (animated glow drawn on top by engine)
  ctx.fillStyle = '#1f232b';
  ctx.fillRect(20, 1, 8, 2);
  ctx.fillStyle = '#d92f2f';
  ctx.fillRect(20, 0, 4, 2);
  ctx.fillStyle = '#2d7ff9';
  ctx.fillRect(24, 0, 4, 2);

  // Headlights & taillights
  ctx.fillStyle = '#fff5b0';
  ctx.fillRect(45, 10, 2, 3);
  ctx.fillStyle = '#d9322c';
  ctx.fillRect(1, 10, 2, 3);

  // Wheels
  const wheel = (cx: number) => {
    ctx.fillStyle = '#101216';
    ctx.fillRect(cx - 4, 17, 8, 6);
    ctx.fillStyle = '#8b949e';
    ctx.fillRect(cx - 2, 18, 4, 4);
  };
  wheel(11);
  wheel(36);

  return c;
}

function createPatrolCarV(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 42);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(2, 4, 20, 36);

  ctx.fillStyle = '#12151a';
  ctx.fillRect(2, 2, 20, 38);
  ctx.fillStyle = '#e0dcc8';
  ctx.fillRect(3, 3, 18, 36);
  // Blue stripe
  ctx.fillStyle = '#1f52a3';
  ctx.fillRect(3, 14, 18, 12);
  ctx.fillStyle = '#e0dcc8';
  ctx.fillRect(5, 15, 14, 10);
  // Windshield & rear
  ctx.fillStyle = '#334859';
  ctx.fillRect(4, 9, 16, 5);
  ctx.fillRect(4, 26, 16, 5);
  // Lightbar
  ctx.fillStyle = '#d92f2f';
  ctx.fillRect(6, 18, 6, 3);
  ctx.fillStyle = '#2d7ff9';
  ctx.fillRect(12, 18, 6, 3);
  // Headlights
  ctx.fillStyle = '#fff5b0';
  ctx.fillRect(4, 2, 4, 2);
  ctx.fillRect(16, 2, 4, 2);
  return c;
}

// Golden autumn birch tree (берёзка)
function createBirch(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 30);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(4, 24, 16, 5);
  // Trunk (white with black stripes!)
  ctx.fillStyle = '#e6e4de';
  ctx.fillRect(10, 14, 4, 13);
  ctx.fillStyle = '#222428';
  ctx.fillRect(10, 17, 2, 1);
  ctx.fillRect(12, 20, 2, 1);
  ctx.fillRect(10, 23, 3, 1);
  ctx.fillRect(12, 15, 2, 1);

  // Autumn golden foliage crown
  const clusters: Array<[number, number, number, number, string]> = [
    [4, 7, 16, 10, '#8d6624'],
    [2, 9, 20, 7, '#a87d2e'],
    [5, 3, 14, 11, '#c49635'],
    [7, 1, 10, 6, '#ddb041'],
    [3, 7, 6, 5, '#d6a438'],
    [14, 6, 6, 5, '#d98f32'],
    [8, 10, 8, 5, '#e0b84b'],
  ];
  for (const [x, y, w, h, col] of clusters) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }
  // Leaf highlights
  ctx.fillStyle = '#f0cf65';
  ctx.fillRect(8, 3, 2, 2);
  ctx.fillRect(13, 5, 2, 2);
  ctx.fillRect(6, 8, 2, 2);
  ctx.fillRect(16, 9, 2, 2);
  return c;
}

// Traditional red/gold carpet hanging on courtyard rack!
function createCarpet(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 22);
  // Metal pipes rack
  ctx.fillStyle = '#5c636b';
  ctx.fillRect(1, 2, 2, 18);
  ctx.fillRect(21, 2, 2, 18);
  ctx.fillRect(1, 2, 22, 2);

  // Carpet body
  ctx.fillStyle = '#6e2324';
  ctx.fillRect(4, 3, 16, 15);
  ctx.fillStyle = '#992d2c';
  ctx.fillRect(5, 4, 14, 13);
  // Gold border
  ctx.fillStyle = '#d9b14a';
  ctx.fillRect(6, 5, 12, 1);
  ctx.fillRect(6, 15, 12, 1);
  ctx.fillRect(6, 5, 1, 11);
  ctx.fillRect(17, 5, 1, 11);
  // Center medallion
  ctx.fillStyle = '#1f2329';
  ctx.fillRect(10, 8, 4, 5);
  ctx.fillStyle = '#e0b954';
  ctx.fillRect(11, 9, 2, 3);
  ctx.fillRect(9, 10, 6, 1);
  // Fringe
  ctx.fillStyle = '#d8d0bc';
  for (let x = 4; x < 20; x += 2) {
    ctx.fillRect(x, 18, 1, 2);
  }
  return c;
}

// Detergent packet icon ("Стиральный порошок")
function createPowderIcon(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(12, 14);
  ctx.fillStyle = '#11161f';
  ctx.fillRect(1, 1, 10, 12);
  ctx.fillStyle = '#f2f7fc';
  ctx.fillRect(2, 2, 8, 10);
  // Orange-blue laundry brand stripe
  ctx.fillStyle = '#2591d4';
  ctx.fillRect(2, 2, 8, 4);
  ctx.fillStyle = '#f28c28';
  ctx.fillRect(3, 7, 6, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(4, 8, 4, 1);
  ctx.fillStyle = '#9ed5f5';
  ctx.fillRect(3, 3, 2, 1);
  ctx.fillRect(7, 4, 2, 1);
  return c;
}

function createBottleIcon(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(10, 12);
  ctx.fillStyle = '#11161a';
  ctx.fillRect(3, 0, 4, 4);
  ctx.fillRect(2, 4, 6, 7);
  ctx.fillStyle = '#479458';
  ctx.fillRect(4, 1, 2, 3);
  ctx.fillRect(3, 4, 4, 6);
  ctx.fillStyle = '#87d498';
  ctx.fillRect(4, 5, 1, 3);
  ctx.fillStyle = '#d9b54e';
  ctx.fillRect(3, 6, 4, 2);
  return c;
}

function createSemechkiIcon(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(12, 12);
  ctx.fillStyle = '#121317';
  ctx.fillRect(2, 2, 8, 9);
  ctx.fillStyle = '#cfc3a3'; // newspaper cone
  ctx.fillRect(3, 4, 6, 6);
  ctx.fillRect(4, 9, 4, 2);
  // Black sunflower seeds on top
  ctx.fillStyle = '#212229';
  ctx.fillRect(3, 2, 6, 3);
  ctx.fillStyle = '#e8e4da';
  ctx.fillRect(4, 3, 1, 1);
  ctx.fillRect(7, 3, 1, 1);
  return c;
}

export function buildSpriteBank(): SpriteBank {
  return {
    playerIdle: createCharacter(P_IDLE_CLEAN, PLAYER_PAL),
    playerWalk1: createCharacter(P_WALK1, PLAYER_PAL),
    playerWalk2: createCharacter(P_WALK2, PLAYER_PAL),
    playerSquat: createCharacter(P_SQUAT, PLAYER_PAL),
    playerPlace: createCharacter(P_PLACE, PLAYER_PAL),
    copIdle: createCharacter(C_IDLE, COP_PAL),
    copWalk1: createCharacter(C_WALK1, COP_PAL),
    copWalk2: createCharacter(C_WALK2, COP_PAL),
    npcBaba: createNpc('baba'),
    npcBoryan: createNpc('boryan'),
    npcValera: createNpc('valera'),
    npcSanyok: createNpc('sanyok'),
    lada2106: createLada2106(),
    patrolCarH: createPatrolCarH(),
    patrolCarV: createPatrolCarV(),
    birch: createBirch(),
    carpet: createCarpet(),
    powderIcon: createPowderIcon(),
    bottleIcon: createBottleIcon(),
    semechkiIcon: createSemechkiIcon(),
  };
}

// Keep unused reference silenced cleanly
void P_IDLE;
