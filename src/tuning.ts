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
  pack: {
    minCount: 3,
    maxCount: 6,
    minSpeedX: 0.7,
    maxSpeedX: 1.1,
    everyForward: 5, // by feel
    spawnAhead: 5,
    sideSpread: 0.9, // by feel: how far a pack's centre can be from the player's line
    spacing: 0.55,
  },
  enemy: { width: 0.4, length: 0.4, points: 1 },
  debris: {
    enemyMinPieces: 20,
    enemyMaxPieces: 40,
    bulletPieces: 4,
    speedX: 1.1, // by feel
    lifeTravel: 1.6, // by feel: cells travelled before a piece has shrunk away
    deathPlaybackX: 1.5, // by feel: cells/s of debris time once the run is over
  },
  restartDelaySeconds: 0.5,
  maxStepTravel: 0.04, // the fastest pair closes 0.2 cells per step, less than an enemy's length
  maxFrameSeconds: 0.05,
}
