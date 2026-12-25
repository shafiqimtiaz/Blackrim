// Lengths are in cells: one cell is 0.36 of the screen width at the player.
// "x" speeds are multiples of player travel, because the world only runs while the player moves.
// "by feel" marks a value tuned for tactile game feel.
export const tuning = {
  camera: {
    cellOfScreenWidth: 0.36,
    pitchDegrees: 72,
    // Measured on 9:16 footage. Taller screens open this up so a cell keeps its share of the width.
    minFovDegrees: 58,
    height: 4.1,
    playerDownScreen: 0.43,
  },
  player: {
    width: 0.38,
    length: 0.58,
    dragGain: 1, // by feel: cells the player moves per cell the finger moves
    settleSeconds: 0.045, // by feel: crisp, responsive follow
    maxSpeed: 6.5, // by feel: cells/s
    shieldBlastRadius: 2.2,
  },
  bullet: {
    speedX: 4.1,
    everyTravel: 0.28,
    width: 0.09,
    length: 0.26,
    range: 4.9,
    spreadAngle: 0.23, // radians (~13 deg)
    spreadEveryTravel: 0.3,
    rapidEveryTravel: 0.17,
    rapidSideOffset: 0.13,
    pierceEveryTravel: 0.34,
    pierceLength: 0.52,
    pierceWidth: 0.12,
    pierceSpeedX: 5.4,
    pierceDamage: 2,
    pierceHits: 4,
  },
  enemyBullet: {
    speedX: 1.65,
    size: 0.22,
    range: 9,
  },
  darkness: {
    creepSpeed: 0.48, // cells/s, real time
    chaseSpeed: 1.05, // cells/s, real time
    chaseAtPlayerSpeed: 1.7,
    startBehind: 4.6, // by feel
    maxBehind: 6.2, // by feel: a quick run can't shake it off for good
    dangerDistance: 2.4, // distance behind player where tension cues fade in
  },
  pack: {
    minCount: 3,
    maxCount: 6,
    minSpeedX: 0.68,
    maxSpeedX: 1.02,
    everyForward: 5.2,
    spawnAhead: 5.4,
    sideSpread: 0.95,
    spacing: 0.58,
  },
  crate: {
    width: 0.46,
    length: 0.46,
    firstAhead: 7.5,
    minEveryForward: 9.5,
    maxEveryForward: 14,
    sideSpread: 1.05,
    weaponFuelTravel: 18, // cells travelled before a weapon crate runs dry
    bombRadius: 6.8,
  },
  boss: {
    firstAtDistance: 36,
    everyForward: 44,
    baseHp: 11,
    hpPerBoss: 4,
    width: 1.05,
    length: 0.85,
    speedX: 0.36,
    fireEveryTravel: 1.85,
    points: 15,
    bulletSpeedX: 1.55,
    bulletSpread: 0.28,
  },
  enemy: {
    chaser: { width: 0.4, length: 0.4, hp: 1, points: 1, speedMin: 0.68, speedMax: 1.02 },
    flanker: { width: 0.38, length: 0.42, hp: 1, points: 2, speedMin: 0.72, speedMax: 0.96, amp: 0.75, freq: 1.15 },
    tank: { width: 0.54, length: 0.5, hp: 3, points: 3, speedMin: 0.42, speedMax: 0.56 },
    shooter: {
      width: 0.44,
      length: 0.42,
      hp: 2,
      points: 3,
      speedMin: 0.5,
      speedMax: 0.64,
      fireEveryTravel: 2.1,
      telegraphTravel: 0.55,
      firstShotTravel: 0.9,
    },
  },
  combo: {
    windowTravel: 3.4, // travel allowed between kills before combo resets
    killsPerTier: 4,
    maxMultiplier: 5,
  },
  debris: {
    enemyMinPieces: 18,
    enemyMaxPieces: 34,
    tankPieces: 46,
    bossPieces: 80,
    bulletPieces: 4,
    hitPieces: 7,
    speedX: 1.25,
    lifeTravel: 2.8, // linger on floor as diorama confetti before shrinking
    deathPlaybackX: 1.7,
    gravity: 3.6,
    bounce: 0.42,
    floorFriction: 0.78,
  },
  biomeDistance: 34,
  restartDelaySeconds: 0.45,
  maxStepTravel: 0.04,
  maxFrameSeconds: 0.05,
}
