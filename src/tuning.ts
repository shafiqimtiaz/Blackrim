// Lengths are in cells: one cell is 0.36 of the screen width at the player.
// "x" speeds are multiples of player travel, because the world only runs while the player moves.
// "by feel" marks a guess to be tuned on a phone; the rest was measured from footage.
export const tuning = {
  camera: {
    cellOfScreenWidth: 0.36,
    pitchDegrees: 74,
    // Measured on 9:16 footage. Taller screens open this up so a cell keeps its share of the width.
    minFovDegrees: 60,
    height: 3.9,
    playerDownScreen: 0.46,
  },
  player: {
    width: 0.39,
    length: 0.6,
    dragGain: 1, // by feel: cells the player moves per cell the finger moves
    settleSeconds: 0.05, // by feel: 99% of a drag is spent after 4.6 times this, 0.23 s
    maxSpeed: 6, // by feel: cells/s
  },
  // Speeds are "x", "every" is cells travelled between shots. The gun was measured, the rest is by feel.
  bullets: {
    gun: { width: 0.09, length: 0.24, speedX: 3.9, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: false, life: 2 },
    homing: { width: 0.11, length: 0.18, speedX: 3, damage: 1, turn: 3.2, splash: 0, freeze: 0, pierce: false, life: 2 },
    rocket: { width: 0.2, length: 0.42, speedX: 2, damage: 4, turn: 0, splash: 0.6, freeze: 0, pierce: false, life: 3 },
    ice: { width: 0.13, length: 0.2, speedX: 3.4, damage: 1, turn: 0, splash: 0, freeze: 2, pierce: false, life: 2 },
    beam: { width: 0.07, length: 0.9, speedX: 7, damage: 2, turn: 0, splash: 0, freeze: 0, pierce: true, life: 1 },
    missile: { width: 0.12, length: 0.3, speedX: 2.4, damage: 2, turn: 2.4, splash: 0.5, freeze: 0, pierce: false, life: 3 },
    mine: { width: 0.24, length: 0.24, speedX: 1.1, damage: 4, turn: 8, splash: 0.7, freeze: 0, pierce: false, life: 7 },
  },
  bulletRange: 4.5,
  // Prices from the start area, 20 to 50 by strength.
  weapons: {
    twin: { name: 'Twin shot', price: 30, every: 0 },
    extraLine: { name: 'Extra line', price: 35, every: 0 },
    wide: { name: 'Wide shot', price: 25, every: 0.4 },
    side: { name: 'Side shot', price: 20, every: 0.4 },
    homing: { name: 'Homing shot', price: 35, every: 0.6 },
    rocket: { name: 'Rocket', price: 45, every: 1.8 },
    ice: { name: 'Ice', price: 25, every: 0.9 },
    beam: { name: 'Piercing beam', price: 45, every: 1.1 },
    missile: { name: 'Homing missiles', price: 50, every: 1.3 },
    mine: { name: 'Mine bots', price: 30, every: 1.6 },
    guard: { name: 'Orbiting guard', price: 35, every: 0.12 },
    helper: { name: 'Helper', price: 40, every: 0.4 },
  },
  gunEvery: 0.3,
  // Everyone but the starter comes from a pod and brings a weapon to each run.
  characters: {
    sprocket: { name: 'Sprocket', weapon: null },
    dart: { name: 'Paper Dart', weapon: 'homing' },
    kettle: { name: 'Kettle', weapon: 'rocket' },
    globe: { name: 'Snow Globe', weapon: 'ice' },
    top: { name: 'Spinning Top', weapon: 'side' },
    lantern: { name: 'Lantern', weapon: 'beam' },
  } as const,
  pod: { price: 100, runs: 3 },
  gift: { coins: 30, everyHours: 4 }, // by feel
  // The start area, by feel. The first line ahead is where a run begins.
  lobby: {
    weaponPads: 3,
    pad: { width: 0.4, length: 0.4 },
    sideX: 0.98,
    firstRowZ: -0.55,
    rowSpacing: 0.95,
    characterZ: 2.15,
    characterSpacing: 0.62,
    reachX: 1.8,
    reachBack: 2.5,
  },
  guard: { width: 0.26, length: 0.26, orbit: 0.8, spin: 3.2, damage: 1 }, // by feel
  helper: { width: 0.24, length: 0.3, beside: 0.5, respawnTravel: 5 }, // by feel
  mineSight: 2.5, // by feel
  darkness: {
    creepSpeed: 0.5, // cells/s, real time
    chaseSpeed: 1, // cells/s, real time
    chaseAtPlayerSpeed: 1.6,
    startBehind: 4.5, // by feel
    dangerBehind: 2.4, // closer than this it is on screen, and the warning fades in
    maxBehind: 6, // by feel: a quick run can't shake it off for good
  },
  waves: {
    firstLineAhead: 2.5,
    minLength: 10,
    maxLength: 20,
    bonusFromWave: 3,
    bonusStep: 10,
    startGap: 3.6, // by feel: forward cells between spawns
    gapStep: 0.2, // by feel: how much closer each wave brings them
    minGap: 1.9, // by feel
    spawnAhead: 5.2,
    sideSpread: 0.9, // by feel: how far a spawn can be from the player's line
    fromSideChance: 0.35,
    fromSideWave: 2,
    fromSideDistance: 3,
    leaveSideways: 6,
    extraPackEvery: 5, // by feel: waves until each spawn brings one more pack
    toughFromWave: 4, // by feel: from here anything above one hit gains hits
    toughStep: 0.25, // by feel: share of its hits gained per wave
    fasterStep: 0.015, // by feel: share of its speed every enemy gains per wave
  },
  // Colour tells behaviour, see palette in models.ts. Speeds are "x". Weights are by feel.
  enemies: {
    basic: { width: 0.4, length: 0.4, hits: 1, points: 1, speed: [0.7, 1.1], pack: [3, 6], spacing: 0.55, fromWave: 1, weight: 10 },
    homing: { width: 0.42, length: 0.42, hits: 3, points: 3, speed: [0.6, 0.8], pack: [1, 2], spacing: 1.1, fromWave: 2, weight: 4 },
    vehicle: { width: 0.62, length: 1, hits: 5, points: 5, speed: [1.2, 1.6], pack: [1, 1], spacing: 0, fromWave: 3, weight: 4 },
    soldier: { width: 0.36, length: 0.36, hits: 2, points: 4, speed: [0.25, 0.35], pack: [1, 3], spacing: 0.8, fromWave: 3, weight: 4 },
    turret: { width: 0.55, length: 0.55, hits: 8, points: 10, speed: [0, 0], pack: [1, 1], spacing: 0, fromWave: 5, weight: 3 },
    coinCarrier: { width: 0.42, length: 0.42, hits: 2, points: 3, speed: [0.5, 0.7], pack: [1, 1], spacing: 0, fromWave: 1, weight: 0 },
    weaponCarrier: { width: 0.5, length: 0.5, hits: 3, points: 3, speed: [0.45, 0.6], pack: [1, 1], spacing: 0, fromWave: 1, weight: 0 },
    zigzag: { width: 0.34, length: 0.34, hits: 1, points: 1, speed: [0.8, 1], pack: [6, 10], spacing: 0.42, fromWave: 7, weight: 5 },
  },
  // Every boss hunts the player. Hits, sizes and turns are by feel.
  bosses: {
    hauler: { name: 'The Hauler', width: 1.1, length: 1.5, hits: 32, points: 50, speedX: 0.55, turn: 0.7, rearGunEvery: 0.8, lurch: false },
    lurcher: { name: 'The Lurcher', width: 1, length: 1.1, hits: 32, points: 70, speedX: 1.9, turn: 1.2, rearGunEvery: 0, lurch: true },
    colossus: { name: 'The Colossus', width: 1.6, length: 1.6, hits: 55, points: 70, speedX: 0.45, turn: 0.5, rearGunEvery: 0, lurch: false },
    pacer: { name: 'The Pacer', width: 0.9, length: 1.1, hits: 30, points: 80, speedX: 1, turn: 0.9, rearGunEvery: 0, lurch: false },
    sprinter: { name: 'The Sprinter', width: 0.8, length: 1.1, hits: 26, points: 100, speedX: 1.3, turn: 0.75, rearGunEvery: 0, lurch: false },
  },
  boss: {
    firstAtScore: 500,
    everyScore: 500, // by feel: the next boss needs this much more than the last gap
    arrivesAfterTravel: 4, // about 4 s after its banner at normal pace
    returnsBeyond: 6.5, // by feel: one you outrun circles round and comes from the top again
    lurchTravel: 1.1, // by feel: how long each dash and each stop lasts
    thawTravel: 4, // by feel: ice can't hold a boss again until this long after it thaws
    rearShotSpeedX: 1.4, // by feel
    coins: 10,
  },
  homingTurn: 0.9, // by feel: radians per cell travelled
  zigzag: { across: 0.55, perCell: 2.6 }, // by feel
  soldierShot: { every: 1.7, speedX: 1.5 }, // by feel
  turretShot: { every: 0.24, speedX: 1.7, burst: 1.6, rest: 1.5, sideOffset: 1.5 }, // by feel
  shot: { width: 0.13, length: 0.13, lifeTravel: 5 },
  obstacles: {
    fromWave: 4,
    chance: 0.45, // by feel: per spawn
    rockChance: 0.5,
    rock: { width: 0.7, length: 0.6, hits: 4 }, // by feel
    wall: { width: 1.9, length: 0.32, hits: 7 }, // by feel
  },
  coins: { minPerWave: 2, maxPerWave: 14, perCarrier: 5 },
  weaponChance: 0.5, // a wave without a weapon is always followed by one with
  // Shield and bomb crates lie on the floor.
  crates: { chance: 0.5, shieldBlast: 2.2, shieldSafeTravel: 1, bombBlast: 6.8, bossShare: 0.25 }, // by feel, per wave
  combo: { windowTravel: 1.2, killsPerTier: 10, maxMultiplier: 3 }, // by feel, one pitch per step in audio.ts
  pickup: { width: 0.36, length: 0.36, magnet: 1.1, magnetSpeedX: 2.5 }, // by feel
  hitTintTravel: 0.12,
  debris: {
    enemyMinPieces: 20,
    enemyMaxPieces: 40,
    bossPieces: 120,
    bulletPieces: 4,
    speedX: 1.25, // by feel
    bounce: 0.42, // by feel
    floorFriction: 0.78, // by feel
    lifeTravel: 2.2, // by feel: cells travelled before a piece has shrunk away
    deathPlaybackX: 1.5, // by feel: cells/s of debris time once the run is over
  },
  sceneryEvery: 34, // cells of forward progress
  restartDelaySeconds: 0.5,
  maxStepTravel: 0.04, // the fastest pair closes 0.22 cells per step, less than an enemy's length
  maxFrameSeconds: 0.05,
}
