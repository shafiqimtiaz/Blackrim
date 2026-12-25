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
  bullet: { speedX: 3.9, everyTravel: 0.3, width: 0.09, length: 0.24, range: 4.5 },
  darkness: {
    creepSpeed: 0.5, // cells/s, real time
    chaseSpeed: 1, // cells/s, real time
    chaseAtPlayerSpeed: 1.6,
    startBehind: 4.5, // by feel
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
    toughFromWave: 6, // by feel: from here anything above one hit gains hits
    toughStep: 0.12, // by feel: share of its hits gained per wave
  },
  // Colour tells behaviour, see palette in models.ts. Speeds are "x". Weights are by feel.
  enemies: {
    basic: { width: 0.4, length: 0.4, hits: 1, points: 1, speed: [0.7, 1.1], pack: [3, 6], spacing: 0.55, fromWave: 1, weight: 10 },
    homing: { width: 0.42, length: 0.42, hits: 3, points: 3, speed: [0.6, 0.8], pack: [1, 2], spacing: 1.1, fromWave: 2, weight: 4 },
    vehicle: { width: 0.62, length: 1, hits: 5, points: 5, speed: [1.2, 1.6], pack: [1, 1], spacing: 0, fromWave: 3, weight: 4 },
    soldier: { width: 0.36, length: 0.36, hits: 2, points: 4, speed: [0.25, 0.35], pack: [1, 3], spacing: 0.8, fromWave: 3, weight: 4 },
    turret: { width: 0.55, length: 0.55, hits: 8, points: 10, speed: [0, 0], pack: [1, 1], spacing: 0, fromWave: 5, weight: 3 },
    zigzag: { width: 0.34, length: 0.34, hits: 1, points: 1, speed: [0.8, 1], pack: [6, 10], spacing: 0.42, fromWave: 7, weight: 5 },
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
  hitTintTravel: 0.12,
  debris: {
    enemyMinPieces: 20,
    enemyMaxPieces: 40,
    bulletPieces: 4,
    speedX: 1.1, // by feel
    lifeTravel: 1.6, // by feel: cells travelled before a piece has shrunk away
    deathPlaybackX: 1.5, // by feel: cells/s of debris time once the run is over
  },
  restartDelaySeconds: 0.5,
  maxStepTravel: 0.04, // the fastest pair closes 0.22 cells per step, less than an enemy's length
  maxFrameSeconds: 0.05,
}
