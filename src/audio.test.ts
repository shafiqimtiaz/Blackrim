import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BARS, chords, melody, scale, worldScores } from '../music/score.ts'
import { recipes, renderSound, type SoundName } from '../music/sounds.ts'
import { killPitch, type Mood, mixOf, Tape } from './audio.ts'
import { createBuzzer, tallyBuzzes } from './haptics.ts'
import type { GameEvent } from './world.ts'

const run: Mood = { place: 'run', world: 'drift', ahead: [], pace: 0, danger: 0, multiplier: 1, boss: false, stopped: false }

test('time slows the tape by an octave and muffles it, and the combo brings in a layer', () => {
  const still = mixOf(run)
  const fast = mixOf({ ...run, pace: 1, multiplier: 3 })
  assert.equal(still.rate, 0.5)
  assert.equal(Math.round(still.cutoff), 600)
  assert.equal(fast.rate, 1)
  assert.ok(fast.cutoff > 15000)
  assert.deepEqual([still.layers.pulse, still.layers.drive], [0, 0])
  assert.ok(fast.layers.pulse > 0 && fast.layers.drive > 0)
})

test('the tune does not bend while the player moves at any real speed', () => {
  assert.equal(mixOf({ ...run, pace: 0.1 }).rate, 1)
  assert.deepEqual(mixOf({ ...run, pace: 0.1 }), mixOf({ ...run, pace: 1 }))
})

test('a boss takes the place of the melody, the dark joins, a full stop and death hush the tape, and the start area stays calm', () => {
  const { layers } = mixOf({ ...run, pace: 1, multiplier: 3, boss: true })
  assert.ok(layers.boss > 0)
  assert.deepEqual([layers.lead, layers.drive, layers.pulse], [0, 0, 0])
  assert.equal(mixOf({ ...run, danger: 0.5 }).layers.dark, 0.5)
  assert.equal(mixOf({ ...run, stopped: true }).volume, 0)
  assert.equal(mixOf({ ...run, place: 'dead' }).volume, 0)
  assert.ok(mixOf({ ...run, place: 'dead' }).rate < 0.1)
  const lobby = mixOf({ ...run, place: 'lobby' })
  assert.equal(lobby.rate, 1)
  assert.equal(lobby.layers.drive, 0)
})

test('the tape keeps its place through changes of speed, so a loop can join late in step', () => {
  const tape = new Tape()
  tape.change(0.5, 2)
  tape.change(1, 6)
  assert.equal(tape.at(6), 4)
  assert.equal(tape.at(7), 5)
})

test('kills climb the scale and stop at the top', () => {
  assert.equal(killPitch(0), 1)
  assert.equal(killPitch(5), 2)
  assert.equal(killPitch(99), 4)
})

test('the melody and the chords stay in D minor, and the melody within the loop', () => {
  assert.equal(chords.length, BARS)
  for (const [beat, note, beats] of melody) {
    assert.ok(beat + beats <= BARS * 4, `beat ${beat}`)
    assert.ok(scale.includes(note % 12), `note ${note}`)
  }
  for (const { bass, notes } of chords) {
    for (const note of [bass, ...notes]) assert.ok(scale.includes(note % 12), `note ${note}`)
  }
})

test('each region has a lead and a texture of its own, and patterns a bar long', () => {
  const regions = Object.values(worldScores)
  assert.equal(new Set(regions.map((region) => region.lead)).size, regions.length)
  assert.equal(new Set(regions.map((region) => region.texture)).size, regions.length)
  for (const { figure } of regions) assert.match(figure.pattern, /^[xo.]{16}$/)
})

test('every effect renders without clipping or silence', () => {
  for (const name of Object.keys(recipes) as SoundName[]) {
    const peak = renderSound(name).reduce((max, value) => Math.max(max, Math.abs(value)), 0)
    assert.ok(peak > 0.5 && peak <= 1, `${name} peaks at ${peak}`)
  }
})

test('haptics give one buzz a frame, the strongest, and do not rattle', () => {
  const buzzer = createBuzzer()
  const close: GameEvent = { type: 'close', x: 0, z: 0, points: 10 }
  const kill: GameEvent = { type: 'kill', x: 0, z: 0, kind: 'shard', points: 1, chain: 0 }
  assert.equal(buzzer([kill], 0), null)
  assert.equal(buzzer([{ ...kill, chain: 1 }], 100), 'light')
  assert.equal(buzzer([close], 130), null)
  assert.equal(buzzer([close, { type: 'stop' }], 300), 'heavy')
  assert.equal(buzzer([{ type: 'blast', x: 0, z: 0, radius: 0.6 }], 2000), null)
})

test('the buzz of a tally climbs with its count', () => {
  assert.deepEqual([3, 7, 30].map((count) => tallyBuzzes(count).map(([, strength]) => strength)),
    [['light'], ['light', 'medium'], ['light', 'medium', 'heavy']])
})
