import type { WorldKind } from './worlds.ts'

/** What an enemy does. Its colour in palette.ts says the same thing. */
export type Behaviour = 'straight' | 'hunts' | 'shoots' | 'weaves' | 'coins' | 'weapon'
type Bullet = {
  width: number; length: number; speedX: number; damage: number; turn: number; splash: number; freeze: number
  pierce: boolean; life: number
  /** How hard it shoves what it hits, before that enemy's mass. */
  push: number
  /** How many more enemies it flies on to after the first. */
  bounces: number
  /** Cells of width and of length gained per cell of travel. A longer one also hits harder, in proportion. */
  widen: number; swell: number
  /** It goes on through enemies lighter than this. */
  through: number
  /** Radians per cell of travel it turns back across the side it was thrown to. */
  bend: number
  /** Cells it swings to each side of its line, and the radians of that swing per cell of travel. */
  weave: number; weaveRate: number
  /** Height of its arc in cells. A lobbed one hits nothing until it lands. */
  lob: number
  /** Cells it flies before it stops, and the share of the way it draws in whatever is within reach, per cell and mass. It hits nothing itself. */
  fly: number; pull: number; reach: number
}
// What an ordinary straight shot does none of.
const flat = { bounces: 0, widen: 0, swell: 0, through: 0, bend: 0, weave: 0, weaveRate: 0, lob: 0, fly: Infinity, pull: 0, reach: 0 }
type Crowd = {
  behaviour: Behaviour; width: number; length: number; hits: number; points: number; speed: [number, number]
  pack: [number, number]; spacing: number; mass: number; fromWave: number; weight: number; worlds: WorldKind[]
}
type Character = {
  name: string; attack: string; width: number; length: number
  /** Cells travelled between volleys. */
  every: number
}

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
    gun: { ...flat, width: 0.09, length: 0.24, speedX: 3.9, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: false, life: 2, push: 0.35 },
    homing: { ...flat, width: 0.11, length: 0.18, speedX: 3, damage: 1, turn: 3.2, splash: 0, freeze: 0, pierce: false, life: 2, push: 0.3 },
    rocket: { ...flat, width: 0.2, length: 0.42, speedX: 2, damage: 4, turn: 0, splash: 0.6, freeze: 0, pierce: false, life: 3, push: 1.6 },
    ice: { ...flat, width: 0.13, length: 0.2, speedX: 3.4, damage: 1, turn: 0, splash: 0, freeze: 2, pierce: false, life: 2, push: 0.2 },
    beam: { ...flat, width: 0.07, length: 0.9, speedX: 7, damage: 2, turn: 0, splash: 0, freeze: 0, pierce: true, life: 1, push: 0 },
    missile: { ...flat, width: 0.12, length: 0.3, speedX: 2.4, damage: 2, turn: 2.4, splash: 0.5, freeze: 0, pierce: false, life: 3, push: 1 },
    mine: { ...flat, width: 0.24, length: 0.24, speedX: 1.1, damage: 4, turn: 8, splash: 0.7, freeze: 0, pierce: false, life: 7, push: 1.6 },
    // The characters' own, see arsenal.ts.
    disc: { ...flat, width: 0.2, length: 0.2, speedX: 3, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: false, life: 2, push: 0.5, bounces: 3 },
    pulse: { ...flat, width: 0.08, length: 0.28, speedX: 3, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: false, life: 0.5, push: 0.3 },
    blade: { ...flat, width: 0.14, length: 0.3, speedX: 3.2, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: false, life: 1.3, push: 0.3 },
    crescent: { ...flat, width: 0.8, length: 0.3, speedX: 3, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: true, life: 0.45, push: 2.4, widen: 1.2 },
    star: { ...flat, width: 0.22, length: 0.22, speedX: 1.7, damage: 1.9, turn: 0, splash: 0, freeze: 0, pierce: false, life: 2.4, push: 1.8, widen: 0.12, swell: 0.12, through: 2.5 },
    tether: { ...flat, width: 0.2, length: 2.2, speedX: 0, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: true, life: 0.22, push: 0.3 },
    slug: { ...flat, width: 0.24, length: 0.22, speedX: 3, damage: 1.5, turn: 0, splash: 0, freeze: 0, pierce: false, life: 1.2, push: 0.6 },
    claw: { ...flat, width: 0.13, length: 0.28, speedX: 3, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: false, life: 1, push: 0.4, bend: 1.6 },
    helix: { ...flat, width: 0.14, length: 0.18, speedX: 3, damage: 1, turn: 0, splash: 0, freeze: 0, pierce: false, life: 1.5, push: 0.3, weave: 0.3, weaveRate: 7 },
    wave: { ...flat, width: 0.5, length: 0.24, speedX: 2.4, damage: 1.5, turn: 0, splash: 0, freeze: 0, pierce: true, life: 1.1, push: 2.2, widen: 1.6 },
    // Flies out, stops, and drags in whatever is near until it bursts.
    well: { ...flat, width: 0.5, length: 0.5, speedX: 3, damage: 1, turn: 0, splash: 0.8, freeze: 0, pierce: false, life: 1.8, push: 2, fly: 0.9, pull: 4, reach: 1.7 },
    shell: { ...flat, width: 0.22, length: 0.22, speedX: 2.2, damage: 1, turn: 0, splash: 0.55, freeze: 0, pierce: false, life: 1, push: 1.2, lob: 0.7 },
  } satisfies Record<string, Bullet>,
  bulletRange: 4.5,
  // What a ship can carry: so many kinds, each up to this level.
  arms: { kinds: 3, levels: 2, magnet: 0.65, coins: 5 }, // by feel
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
    well: { name: 'Gravity well', price: 50, every: 1.6 },
    guard: { name: 'Orbiting guard', price: 35, every: 0.12 },
    helper: { name: 'Helper', price: 40, every: 0.4 },
  },
  // Everyone but the starter is won by a dare, see dares.ts. Each has its own attack in arsenal.ts, and its own hitbox.
  // The Needle keeps the size and gun the game was tuned with.
  characters: {
    needle: { name: 'Needle', attack: 'Straight shot', width: 0.39, length: 0.6, every: 0.3 },
    halo: { name: 'Circlet', attack: 'Ricochet rings', width: 0.5, length: 0.52, every: 0.75 },
    frost: { name: 'Frostbite', attack: 'Ice shards', width: 0.3, length: 0.42, every: 0.4 },
    pulsar: { name: 'Pulsar', attack: 'Rings all round', width: 0.34, length: 0.4, every: 0.9 },
    fantail: { name: 'Fantail', attack: 'Fan of blades', width: 0.4, length: 0.5, every: 0.95 },
    scythe: { name: 'Scythe', attack: 'Crescent sweep', width: 0.42, length: 0.6, every: 0.6 },
    nova: { name: 'Nova', attack: 'Growing star', width: 0.5, length: 0.68, every: 0.7 },
    lance: { name: 'Lance', attack: 'Piercing beam', width: 0.34, length: 0.62, every: 0.7 },
    seeker: { name: 'Seeker', attack: 'Seeking bolts', width: 0.48, length: 0.48, every: 0.38 },
    caliper: { name: 'Caliper', attack: 'Closing claws', width: 0.62, length: 0.36, every: 0.4 },
    tether: { name: 'Tether', attack: 'Lightning tether', width: 0.3, length: 0.6, every: 0.47 },
    corsair: { name: 'Corsair', attack: 'Broadsides', width: 0.42, length: 0.76, every: 0.45 },
    helix: { name: 'Helix', attack: 'Twin torpedoes', width: 0.44, length: 0.8, every: 0.4 },
    breaker: { name: 'Breaker', attack: 'Shock wave', width: 0.42, length: 0.62, every: 1.48 },
    mortar: { name: 'Mortar', attack: 'Lobbed shells', width: 0.66, length: 0.4, every: 1.26 },
    trident: { name: 'Trident', attack: 'Three lanes', width: 0.5, length: 0.7, every: 0.6 },
    graviton: { name: 'Graviton', attack: 'Gravity wells', width: 0.46, length: 0.6, every: 0.55 },
  } satisfies Record<string, Character>,
  // The last ship adrift: what passing it pays, how far off the player's line it lies, and the least way ahead it shows.
  wreck: { coins: 10, aside: 0.7, nearest: 2 }, // by feel
  gift: { coins: 30, everyHours: 4 }, // by feel
  // The start area, by feel. The first line ahead is where a run begins.
  lobby: {
    weaponPads: 3,
    pad: { width: 0.4, length: 0.4 },
    padSize: 0.82,
    sideX: 0.98,
    firstRowZ: -0.55,
    rowSpacing: 0.95,
    hardZ: -1.45,
    // All ships wait in rows behind the pads, clear of the hole's rim.
    characterZ: 2.05,
    characterSpacing: 0.78,
    characterRowSpacing: 1.15,
    perRow: 3,
    shelfSize: 0.7, // ships waiting in the rows are drawn smaller, so wide ones don't run into each other
    reachX: 1.8,
    reachBack: 2.5, // at least; more rows reach further
  },
  // Down and up again this quickly and this still is a tap, which stops time.
  tap: { seconds: 0.22, pixels: 10, hints: 3 },
  guard: { width: 0.26, length: 0.26, orbit: 0.8, spin: 3.2, damage: 1 }, // by feel
  helper: { width: 0.24, length: 0.3, beside: 0.5, respawnTravel: 5 }, // by feel
  mineSight: 2.5, // by feel
  hole: {
    // From the first region to the last.
    creepSpeed: [0.5, 0.9], // cells/s, real time
    chaseSpeed: [1, 1.5], // cells/s, real time
    chaseAtPlayerSpeed: 1.6,
    startBehind: 4.5, // by feel
    dangerBehind: 2.4, // closer than this it is on screen, and the warning fades in
    maxBehind: [4.5, 3.5], // by feel: close enough that the multiplier matters, and closer further on
    // How many times as much everything pays, by how near it is. By feel.
    pays: [{ within: 1.2, times: 5 }, { within: 2.4, times: 3 }, { within: 3.5, times: 2 }],
    // It is shown where it is up to `trueUntil`, and beyond that nearer than it is, so it never leaves the screen.
    trueUntil: 1.8,
    beyondShare: 0.25,
    radius: 2.6,
    sideDrop: 0.5, // how far the round rim has dropped at the edge of the screen
    pull: 3.2, // by feel: at the rim, in cells per cell squared
    reach: 1.1, // by feel: how far off it is still a third as strong
    // Every so many enemies it swallows it bursts, and throws up coins and a crate. They fly `past` the player, slowing at
    // `slows` per cell, up to `aside` of its line. By feel.
    burst: { every: 4, coins: 5, past: [1.2, 2.4], slows: 2.5, aside: 0.9 },
  },
  // By feel. Bodies that meet, see physics.ts.
  collide: {
    bounce: 0.5,
    thrown: 0.8, // this fast it hurts what it hits
    harm: 3,
    lean: 8,
    wreckMass: 6, // from this mass on, a body going up shoves what is near
    wreckShove: { reach: 1.4, strength: 2.4 },
    blastReach: 2.2, // a blast shoves this many times as far as it burns
  },
  waves: {
    firstLineAhead: 2.5,
    minLength: 10,
    maxLength: 20,
    bonusFromWave: 3,
    bonusStep: 10,
    // In a run's first region, if it is one of these: hunters come one at a time, and this much as often. By feel: they
    // were made for a ship already armed, and a bare one died to their hunters.
    startHunters: { share: 0.35, where: ['belt', 'graveyard', 'hive', 'rim'] as WorldKind[] },
    startGap: 3, // by feel: forward cells between spawns
    gapStep: 0.2, // by feel: how much closer each wave brings them
    minGap: 2.3, // by feel
    spawnAhead: 5.2,
    sideSpread: 0.9, // by feel: how far a spawn can be from the player's line
    fromSideChance: 0.35,
    fromSideWave: 2,
    fromSideDistance: 3,
    flankAhead: 2.8, // by feel: where flankers come in, off both edges
    flankAside: 2.4,
    leaveSideways: 6,
    lostBeyond: 10, // a rock thrown this far off is not coming back
    pairsFromWave: 8, // by feel: from here every spawn brings two packs
    toughFromWave: 2, // by feel: from here all but bosses and what brings you things gain hits
    toughStep: 0.35, // by feel: share of its hits gained per wave
    toughMost: 4, // by feel: and no more than this, since what a ship can carry has a limit too
    fasterStep: 0.025, // by feel: share of its speed every enemy gains per wave
  },
  // One of a pack leads it, and carries a power for whoever breaks it. While it lives the others take a share of the
  // harm, and when it falls they all do. The first comes so far into a run, each next one so far after the last, with no
  // more than `most` about. Only kinds of up to `leads` hits lead. `partner` is how often it carries what would make a
  // combo, if anything would. By feel.
  captain: { first: 5, apart: [9, 15], most: 2, leads: 4, hits: 2, atLeast: 4, share: 0.5, partner: 0.5, hints: 3 },
  // Whatever got you comes back once, crowned: so many forward cells into the next run, or as its first boss. Its hits and
  // bounty go by how often it has won, the third time and on alike. `names` are for the results, bosses have their own.
  // By feel.
  rival: {
    after: [12, 18], hits: [1.5, 2, 2.5], bounty: [15, 25, 35], bossHits: 1.25,
    names: {
      shard: 'Shard', dart: 'Dart', stalker: 'Stalker', tendril: 'Tendril', monolith: 'Monolith', hauler: 'Hauler',
      arrowhead: 'Arrowhead', mote: 'Mote', orbiter: 'Orbiter', beacon: 'Beacon', flanker: 'Flanker', aegis: 'Aegis',
      gunner: 'Gunner', skipper: 'Skipper', twister: 'Twister', vane: 'Vane', diver: 'Diver', wisp: 'Wisp',
      strafer: 'Strafer', fang: 'Fang', ram: 'Ram', turret: 'Turret', geode: 'Geode', courier: 'Courier',
    },
  },
  /** How far shots and dashes reach ahead of the player, from 0 at where it is to 1 at where it will be. */
  foresight: { share: 0.75, most: 1.6 }, // by feel, `most` in cells of travel
  // Colour tells behaviour, see palette.ts. Speeds are "x". Mass resists being shoved. Weights are by feel.
  enemies: {
    shard: { behaviour: 'straight', width: 0.38, length: 0.44, hits: 1, points: 1, speed: [0.7, 1.1], pack: [3, 4], spacing: 0.55, mass: 1, fromWave: 1, weight: 10, worlds: ['drift', 'hive'] },
    dart: { behaviour: 'straight', width: 0.34, length: 0.6, hits: 1, points: 1, speed: [1, 1.2], pack: [3, 4], spacing: 0.62, mass: 1.5, fromWave: 1, weight: 5, worlds: ['drift', 'belt', 'rim'] },
    stalker: { behaviour: 'hunts', width: 0.42, length: 0.62, hits: 3, points: 3, speed: [0.6, 0.8], pack: [1, 2], spacing: 1.1, mass: 2, fromWave: 1, weight: 4, worlds: ['drift'] },
    tendril: { behaviour: 'weaves', width: 0.3, length: 0.8, hits: 2, points: 2, speed: [0.7, 0.9], pack: [1, 2], spacing: 0.9, mass: 1, fromWave: 2, weight: 4, worlds: ['drift', 'rim'] },
    monolith: { behaviour: 'straight', width: 0.7, length: 0.95, hits: 9, points: 8, speed: [0.4, 0.5], pack: [2, 3], spacing: 1, mass: 12, fromWave: 2, weight: 3, worlds: ['belt', 'hive'] },
    hauler: { behaviour: 'straight', width: 0.62, length: 1, hits: 5, points: 5, speed: [1.2, 1.6], pack: [1, 2], spacing: 1.5, mass: 6, fromWave: 2, weight: 4, worlds: ['drift', 'rim'] },
    arrowhead: { behaviour: 'straight', width: 0.6, length: 0.42, hits: 1, points: 1, speed: [0.7, 1], pack: [3, 4], spacing: 0.75, mass: 1, fromWave: 1, weight: 9, worlds: ['graveyard', 'hive'] },
    mote: { behaviour: 'weaves', width: 0.26, length: 0.36, hits: 1, points: 1, speed: [0.8, 1], pack: [5, 7], spacing: 0.4, mass: 0.6, fromWave: 1, weight: 6, worlds: ['belt', 'nebula'] },
    orbiter: { behaviour: 'hunts', width: 0.42, length: 0.85, hits: 4, points: 4, speed: [0.7, 0.9], pack: [1, 2], spacing: 1.4, mass: 3, fromWave: 1, weight: 4, worlds: ['nebula'] },
    beacon: { behaviour: 'shoots', width: 0.42, length: 0.42, hits: 3, points: 5, speed: [0.2, 0.3], pack: [1, 2], spacing: 1, mass: 1, fromWave: 2, weight: 4, worlds: ['nebula', 'hive'] },
    flanker: { behaviour: 'hunts', width: 0.34, length: 0.6, hits: 2, points: 3, speed: [0.8, 1], pack: [2, 3], spacing: 0.7, mass: 1.5, fromWave: 1, weight: 5, worlds: ['graveyard', 'rim'] },
    aegis: { behaviour: 'straight', width: 0.62, length: 0.85, hits: 6, points: 7, speed: [0.45, 0.6], pack: [1, 2], spacing: 1.2, mass: 7, fromWave: 2, weight: 3, worlds: ['graveyard'] },
    gunner: { behaviour: 'shoots', width: 0.38, length: 0.55, hits: 2, points: 4, speed: [0.25, 0.35], pack: [1, 2], spacing: 0.8, mass: 1.5, fromWave: 2, weight: 4, worlds: ['drift', 'belt', 'graveyard'] },
    skipper: { behaviour: 'straight', width: 0.34, length: 0.34, hits: 1, points: 1, speed: [0.7, 0.9], pack: [3, 4], spacing: 0.55, mass: 0.8, fromWave: 1, weight: 7, worlds: ['belt', 'nebula'] },
    twister: { behaviour: 'weaves', width: 0.44, length: 0.44, hits: 1, points: 2, speed: [0.9, 1.1], pack: [2, 4], spacing: 0.6, mass: 0.5, fromWave: 2, weight: 4, worlds: ['graveyard'] },
    vane: { behaviour: 'weaves', width: 0.46, length: 0.4, hits: 1, points: 1, speed: [0.8, 1], pack: [3, 5], spacing: 0.5, mass: 0.8, fromWave: 1, weight: 8, worlds: ['graveyard', 'hive'] },
    diver: { behaviour: 'hunts', width: 0.6, length: 0.42, hits: 3, points: 4, speed: [0.8, 1], pack: [1, 2], spacing: 1.2, mass: 1.5, fromWave: 1, weight: 4, worlds: ['graveyard'] },
    wisp: { behaviour: 'hunts', width: 0.36, length: 0.28, hits: 1, points: 2, speed: [0.5, 0.7], pack: [3, 4], spacing: 0.45, mass: 0.5, fromWave: 2, weight: 5, worlds: ['belt', 'rim'] },
    strafer: { behaviour: 'shoots', width: 0.55, length: 0.8, hits: 8, points: 10, speed: [0, 0], pack: [1, 1], spacing: 0, mass: 6, fromWave: 4, weight: 3, worlds: ['nebula', 'rim'] },
    fang: { behaviour: 'hunts', width: 0.32, length: 0.56, hits: 2, points: 3, speed: [0.7, 0.9], pack: [2, 3], spacing: 0.7, mass: 1.2, fromWave: 1, weight: 5, worlds: ['belt', 'hive'] },
    ram: { behaviour: 'straight', width: 0.42, length: 0.55, hits: 2, points: 2, speed: [0.6, 0.9], pack: [3, 3], spacing: 0.52, mass: 2.5, fromWave: 1, weight: 8, worlds: ['nebula', 'rim'] },
    turret: { behaviour: 'shoots', width: 0.6, length: 0.8, hits: 7, points: 8, speed: [0.25, 0.35], pack: [1, 1], spacing: 1.3, mass: 9, fromWave: 3, weight: 3, worlds: ['hive', 'rim'] },
    geode: { behaviour: 'coins', width: 0.42, length: 0.46, hits: 2, points: 3, speed: [0.5, 0.7], pack: [1, 1], spacing: 0, mass: 1.5, fromWave: 1, weight: 0, worlds: [] },
    courier: { behaviour: 'weapon', width: 0.4, length: 0.62, hits: 2, points: 3, speed: [0.45, 0.6], pack: [1, 1], spacing: 0, mass: 2, fromWave: 1, weight: 0, worlds: [] },
  } satisfies Record<string, Crowd>,
  // Every boss hunts the player. Sizes and turns are by feel.
  // Each world has one. What they do is in bosses.ts. Their hits go by place in the run, see `boss`.
  bosses: {
    maul: { name: 'The Maul', width: 1.3, length: 1.3, points: 60, speedX: 1.1, turn: 0.9, world: 'drift' },
    spear: { name: 'The Longspear', width: 1, length: 1.7, points: 70, speedX: 1.9, turn: 1.2, world: 'belt' },
    eye: { name: 'The Undertow', width: 1.2, length: 1.5, points: 80, speedX: 0.55, turn: 0.7, world: 'nebula' },
    ringkeeper: { name: 'The Ringkeeper', width: 1.6, length: 1.6, points: 90, speedX: 0.45, turn: 0.5, world: 'graveyard' },
    matriarch: { name: 'The Matriarch', width: 1.1, length: 1.2, points: 100, speedX: 1.3, turn: 0.75, world: 'hive' },
    metronome: { name: 'The Metronome', width: 1.4, length: 1.3, points: 100, speedX: 0.8, turn: 0.9, world: 'rim' },
  } satisfies Record<string, { name: string; width: number; length: number; points: number; speedX: number; turn: number; world: WorldKind }>,
  boss: {
    hits: [40, 62, 84, 113, 130, 155], // by feel: of the first to the sixth a run meets
    arrivesAfterTravel: 4, // about 4 s after its banner at normal pace
    returnsBeyond: 6.5, // by feel: one you outrun circles round and comes from the top again
    thawTravel: 4, // by feel: ice can't hold a boss again until this long after it thaws
    coins: 10,
    attackWithin: 2.8, // by feel: no attack starts from off the screen
    hurtRest: 0.6, // by feel: below half their hits they rest this much less
  },
  // What each boss does, in cells of travel. Shot speeds are "x". All by feel.
  attacks: {
    maul: {
      interval: 0.8, windup: 1.6, shuffle: 0.5, leap: 1.3, height: 1, ring: 22, gaps: { aside: 0.6, width: 1 },
      speed: 1, rest: 2.8,
    },
    spear: {
      prowl: 0.3, windup: 1, lock: 0.6, past: 1.6, brake: 0.4, rest: 2.6, shortRest: 0.5, embers: 4, emberSpeed: 1, gap: 0.8,
    },
    eye: { interval: 1.2, windup: 0.8, strike: 2.4, every: 0.2, spin: 1.5, arms: 2, speed: 1, rest: 2 },
    ringkeeper: {
      interval: 1.5, near: 1.9, spinUp: 1.3, rings: 3, apart: 0.8, ring: 24, gaps: { aside: 0.6, width: 1, drift: 0.2 },
      speed: 1.1, reach: 0.9, arc: 2.2, sweep: 0.9, every: 0.12, rest: 2.2,
    },
    matriarch: {
      interval: 2.2, radius: 2, across: 1.1, circling: 0.9, swing: 1.7, windup: 0.8, lock: 0.6, dash: 1.4, past: 1.2,
      rest: 1.8, call: 1, fangs: 3,
    },
    metronome: {
      tick: 0.5, step: 0.16, near: 1.8, interval: 1.5, windup: 1, strikes: 3, shots: 3, gap: 0.3, speed: 1.6, rest: 2,
    },
  },
  // What each kind does, by feel. Travel is the world's clock in cells, "x" a multiple of its own speed.
  moves: {
    // Wind up, dash in a straight line, rest. Every wind-up is at least 0.35 cells of travel.
    strike: {
      stalker: { wind: 0.65, leap: 0.6, speedX: 2.4, rest: 1.6 },
      fang: { wind: 0.4, leap: 0.7, speedX: 2.6, rest: 1.2 },
      orbiter: { wind: 0.5, leap: 1.3, speedX: 2.5, rest: 1.5 },
      flanker: { wind: 0.4, leap: 0.9, speedX: 2.2, rest: 1 },
      diver: { wind: 0.5, leap: 1.4, speedX: 2.6, rest: 0.8 },
    },
    // Shooters hold still while they wind up. A ring is that many shots all round, 0 is one aimed shot.
    aim: {
      gunner: { every: 2, wind: 0.5, speedX: 1.5, ring: 0 },
      turret: { every: 2.8, wind: 0.8, speedX: 2.2, ring: 0 },
      beacon: { every: 2.6, wind: 0.6, speedX: 0.7, ring: 8 },
    },
    bladeShare: 0.5,
    sight: { nearest: 1.2, farthest: 4 },
    skipper: { rest: 1, leap: 0.45, wind: 0.35 },
    ram: { charge: 1.4, rev: 0.6, speedX: 1.5 },
    beacon: { period: 1.3, surge: 0.4, speedX: 2.6 },
    mote: { scatter: 1.9, scatterTravel: 0.6 },
  },
  homingTurn: 0.9, // by feel: radians per cell travelled, for wisps
  sideStream: { every: 0.24, speedX: 1.7, burst: 1.6, rest: 1.5, sideOffset: 1.5 }, // by feel
  shot: { width: 0.13, length: 0.13, lifeTravel: 5 },
  obstacles: {
    fromWave: 4,
    chance: 0.45, // by feel: per spawn
    asteroidChance: 0.65,
    drift: 0.35, // by feel: the most they come in with
    fragments: { count: 3, speedX: 1.3 },
    asteroid: { width: 0.7, length: 0.6, hits: 4, mass: 5 }, // by feel
    fragment: { width: 0.28, length: 0.28, hits: 1, mass: 0.7 }, // by feel
    hulk: { width: 1.9, length: 0.32, hits: 7, mass: 16 }, // by feel
  },
  coins: { minPerWave: 2, maxPerWave: 14, perCarrier: 5 },
  weaponChance: 0.2, // a wave without a weapon is always followed by one with
  // Shield, bomb and hourglass.
  crates: { shieldBlast: 2.2, shieldSafeTravel: 1, bombBlast: 6.8, bossShare: 0.25 }, // by feel
  pickup: { width: 0.36, length: 0.36, magnet: 1.1, magnetSpeedX: 2.5 }, // by feel
  // Rule-benders, stolen one at a time from captains, see twists.ts. All by feel.
  twists: {
    // Every so many enemies broken, with no more than `most` on the player's side at once.
    mutiny: { name: 'Mutiny', text: 'Every third enemy you break fights for you', every: 3, most: 6, travel: 10, speedX: 2.2, turn: 8, sight: 3, damage: 2, rest: 0.4 },
    // `mass` is the heaviest it can eat, `every` the cells from one meal to the next.
    pup: { name: 'Little one', text: 'A small black hole flies beside you and eats', width: 0.34, length: 0.34, beside: 0.75, every: 1, mass: 2, reach: 0.9, pull: 0.5 },
    // How far from the player a shot still counts as on screen.
    turncoat: { name: 'Turncoats', text: 'A Full Stop turns enemy shots into yours', across: 1.7, ahead: 4.5, behind: 2.5 },
    lastWord: { name: 'Last word', text: 'Your shots fly on for a second after you stop', seconds: 1, speed: 2 },
    // One with a `ship` is not drawn until that ship is won.
    closeShave: { name: 'Close shave', text: 'Near misses shrink your ship until a shield breaks', step: 0.05, least: 0.6, ship: 'halo' },
    // Seconds of rest for the full weight, and how many times as hard the volley then hits.
    heldBreath: { name: 'Held breath', text: 'Rest your finger, and your next volley hits much harder', seconds: 3, times: 4 },
    // Points of the path are `step` apart and it keeps `length` cells of them. A loop closes within `near` of itself.
    lasso: { name: 'Lasso', text: 'Fly a loop, and the small things inside it drop into the hole', step: 0.1, length: 6, near: 0.2, area: 0.5, mass: 2, ship: 'tether' },
    // A miss turns back this far from the player, or when it is spent.
    boomerang: { name: 'Nothing wasted', text: 'Shots that miss come back once, and hit twice as hard', away: 2.4, turn: 9, times: 2 },
    tailgater: { name: 'Tailgater', text: 'A near miss fires one of your volleys from that spot' },
    // It hangs `line` behind on a spring, `pull` stiff and `drag` damped, and can stretch to one and a half of that.
    moon: { name: 'Wrecking moon', text: 'A rock swings behind you and grows with every kill', size: 0.3, line: 1, pull: 14, drag: 1.2, damage: 3, every: 0.3, grow: 0.03, most: 2, ship: 'graviton' },
    bait: { name: 'Bait', text: 'What the hole swallows pays you like a kill' },
    // Slow frames top out near 3.8 cells/s, so no higher than that.
    ram: { name: 'Battering ram', text: 'Fly fast to break small enemies with your nose', speed: 3.5, mass: 2.5, ship: 'corsair' },
    looseCannon: { name: 'Loose cannon', text: 'You fire the way you fly', ship: 'helix' },
    // The newest `gap` cells don't freeze, or it would be a shield at the tail.
    coldTrail: { name: 'Cold trail', text: 'You leave ice behind you that freezes enemies', length: 2, gap: 0.3, width: 0.24, freeze: 1.5, ship: 'frost' },
  },
  // Two halves held at once, each a twist or a weapon, fuse, see combos.ts. All by feel.
  combos: {
    // How many times as hard the mine hits, which also draws it larger.
    minelayer: { name: 'Messy eater', text: 'The Little one drops a mine after every meal', halves: ['pup', 'mine'], power: 1.5 },
    // A pin slides at `speedX` for `travel` cells of the world's clock.
    pins: { name: 'Ninepins', text: 'Hit a frozen enemy and it slides off, bowling others over', halves: ['ice', 'rocket'], speedX: 5, travel: 0.8, damage: 6 },
    darkMoon: { name: 'Sulky moon', text: 'Your moon turns black and huge, and drags enemies in', halves: ['moon', 'well'], size: 2, reach: 1.2, pull: 1.5 },
    pressGang: { name: 'Press gang', text: 'What your helper or allies break joins you', halves: ['mutiny', 'helper'] },
    // The cold trail's length and freeze once fused.
    comet: { name: 'Snowball', text: 'At full speed only a boss can stop you, and your ice lasts', halves: ['ram', 'coldTrail'], trail: 4.5, freeze: 2.5 },
    spatBack: { name: 'Indigestion', text: 'When the hole bursts, what it ate fights for you', halves: ['bait', 'mutiny'], most: 4 },
    fishery: { name: 'Big catch', text: 'Loops pay double, and five at once cough up coins', halves: ['lasso', 'bait'], times: 2, big: 5, coins: 6 },
    // How often the volley swings back, and how much larger and harder it is each time after.
    bigBreath: { name: 'Windbag', text: 'A full held breath keeps coming back, bigger each time', halves: ['heldBreath', 'boomerang'], times: 3, grow: 1.35 },
  } satisfies Record<string, { name: string; text: string; halves: [string, string] } & Record<string, unknown>>,
  hitTintTravel: 0.12,
  pushFade: 6, // by feel: a shove is spent within about 1/6 of a cell of travel, later for the heavy
  massGlide: 0.3,
  // Time powers, all by feel. The reasons are in docs/plan.md.
  // Kills and near misses in a row burn the ship hotter: a level at each of `at`, and with each its own gun fires faster by
  // `faster`. After every `lasts` cells flown without one it falls back a level. All by feel.
  heat: { at: [5, 12, 24], lasts: 3.5, faster: 0.08, names: ['Warm', 'Red hot', 'White hot'] },
  close: { gap: 0.2, charge: 0.25, points: 10 }, // a near miss, and how much of the clock it fills
  stop: { travel: 4, safeTravel: 0.4 }, // how far the player moves while nothing else does
  // The ship grows for the run. All by feel. `at` is what each level takes: near misses for blades, and for guns forward
  // cells flown while the hole is near enough to pay `near` times. A near miss cuts `cut` hits from what was missed, and
  // the ship's own shots hit `harder` per gun level. A new part grows out over `ease` cells of travel.
  evolve: {
    blades: { at: [4, 10], cut: [1, 3], names: ['Blades', 'Longer blades'] },
    guns: { at: [6, 16], near: 2, harder: 0.2, names: ['Heavy guns', 'Heavier guns'] },
    ease: 0.33,
  },
  echo: { behind: 1.2, travel: 14 }, // the past self: how far back it runs, and for how long
  revive: { price: 10, safeSeconds: 3, clears: 2.4 },
  hard: { atBest: 10_000, speed: 1.2, hits: 1.5, startWave: 4, coins: 2 },
  // A region's boss comes after this many cells of forward progress, and the next region starts this far past where it fell.
  region: { bossAfter: 40, nextAhead: 6 }, // by feel
  // When a boss falls two ways open at the border, this far each side of the player, see journey.ts. All by feel.
  // `open` are the regions a run can start in from the beginning, and each other one once it has been flown into.
  fork: { aside: 0.85, prizeAhead: 1.2, coins: 15, open: ['drift', 'belt', 'nebula'] as WorldKind[] },
  // Risky gates, see gates.ts. All by feel. Distances are forward cells: the first is due so far into a run, each next
  // one so far after the last, and waits for a fair place: so far past a border and short of a boss line.
  // It drifts in `ahead`, `aside` of the player's line. `width` by `depth` is what counts as through it.
  // Inside, the world runs at least `pace` cells a second for `seconds`.
  gate: {
    first: [25, 31], apart: [20, 60], ahead: 5.2, aside: 1.1, pastBorder: 4, beforeBoss: 2,
    width: 0.8, depth: 0.3, seconds: 8, pace: 1.3,
  },
  // Past the last region the hole gains on everyone: this many cells/s more after so many seconds.
  collapse: { speed: 8, after: 30 }, // by feel
  restartDelaySeconds: 0.8, // the crash itself, before the replay
  replay: { seconds: 10, pace: 3, skipAfter: 1.6 }, // by feel, pace in cells/s
  // Runs the log on the phone remembers, and after how many it can be copied.
  runLog: { kept: 200, offeredFrom: 3 },
  maxStepTravel: 0.04, // the fastest pair closes 0.22 cells per step, less than an enemy's length
  maxFrameSeconds: 0.05,
}
