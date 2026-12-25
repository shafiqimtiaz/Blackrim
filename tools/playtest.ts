// Plays the phone loop with real touch input, or measures what a busy fight costs to draw.
//   node tools/playtest.ts touch <output folder> [sizes such as 360x640, or all of them]
//   node tools/playtest.ts cost <output folder>
// Touch goes through the browser's own input (Input.dispatchTouchEvent), so the page gets real pointer events.
// The cost mode runs in software rendering, so its times say nothing about a phone's GPU.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tuning } from '../src/tuning.ts'
import { worldKinds } from '../src/worlds.ts'
import { type Stage, startStage } from './stage.ts'

const [mode, out = 'shots', ...sizes] = process.argv.slice(2)
mkdirSync(out, { recursive: true })

const phones = [
  { width: 360, height: 640 },
  { width: 360, height: 740 },
  { width: 412, height: 915 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
]

const failures: string[] = []
function check(scope: string, name: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) failures.push(`${scope}: ${name}`)
}

/** Reads the live game from the page. `world` and `view` exist in dev builds only, which is what this runs against. */
const read = (page: any) =>
  page.evaluate(() => {
    const { world, view } = window as any
    return {
      x: world.player.x,
      z: world.player.z,
      travel: world.travel,
      stride: world.stride,
      death: world.death as string | null,
      lobby: world.lobby !== null,
      enemies: world.enemies.count,
      cellPixels: view.cellPixels as number,
    }
  })

/** Resolves after the next frame has been drawn. */
const nextFrame = (page: any) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))))

/** Resolves once the player has stopped moving for three frames, or after four seconds. */
const settle = (page: any) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        let last: { x: number; z: number } | null = null
        let still = 0
        let frames = 0
        const tick = () => {
          const { x, z } = (window as any).world.player
          still = last && Math.abs(x - last.x) + Math.abs(z - last.z) < 1e-7 ? still + 1 : 0
          last = { x, z }
          if (still >= 3 || ++frames > 240) return done()
          requestAnimationFrame(tick)
        }
        tick()
      }),
  )

/** Takes the first card of whatever pick is open, so that a drag has a world to move. */
async function clearPicks(page: any) {
  const open = () => page.evaluate(() => (window as any).world.choice !== null)
  while (await open()) await page.locator('#twists button:not(#swap):enabled').first().click()
}

/** Checks the pick that opens at the start line: only a tap picks a twist, and coins draw three others. */
async function pickTwist(page: any, scope: string, { touch, down, up, tap, drag, shot }: any) {
  const state = () => page.evaluate(() => {
    const { world, save } = window as any
    return {
      open: world.choice !== null, held: world.twists.size, z: world.player.z, coins: save.coins,
      cards: (world.choice ?? []).join(),
    }
  })
  const card = page.locator('#twists button').first()
  const swap = page.locator('#swap')
  check(scope, 'a pick opens at the start line', (await state()).open)
  await card.waitFor()
  check(scope, 'no swap without the coins', !(await swap.isVisible()))
  // Slide one finger onto a card and lift.
  const box = (await card.boundingBox())!
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await down()
  await touch('touchMove', [middle])
  await up()
  await nextFrame(page)
  check(scope, 'a held finger does not press a twist', (await state()).held === 0 && (await state()).open)
  await page.evaluate(() => ((window as any).save.coins = 25))
  await swap.waitFor()
  await page.waitForFunction(() => !document.querySelector('#twists button:disabled'))
  await shot('twists')
  const before = await state()
  const at = (await swap.boundingBox())!
  await tap({ x: at.x + at.width / 2, y: at.y + at.height / 2 })
  await page.waitForFunction(() => !document.querySelector('#twists button:disabled'))
  const after = await state()
  check(scope, 'swap costs its coins and draws others', after.coins === before.coins - tuning.twist.swap &&
    after.cards !== before.cards, `${before.cards} then ${after.cards}, ${after.coins} coins`)
  check(scope, 'swap is offered once', !(await swap.isVisible()))
  await tap(middle)
  await nextFrame(page)
  check(scope, 'a tap picks one twist', (await state()).held === 1)
  await clearPicks(page)
  const { z } = await state()
  await drag(0, -60)
  check(scope, 'the run goes on', (await state()).z < z)
}

/** A breath holds over a lifted finger and rings out once the ship stands. */
async function breathe(page: any, scope: string, { touch, shot }: any) {
  // A finger that stays down while things are broken: a slow machine can't then lose the breath between two commands.
  let y = 500
  const press = async () => {
    await touch('touchStart', [{ x: 100, y }])
    await touch('touchMove', [{ x: 100, y: (y -= 12) }])
    await nextFrame(page)
  }
  const lift = () => touch('touchEnd', [])
  const kill = (count: number) => page.evaluate((count: number) => (window as any).flight.do((world: any) => {
    for (let i = 0; i < count; i++) {
      world.damage(world.addEnemy('shard', world.player.x + 3, world.player.z - 3, 0), Infinity)
    }
  }), count)
  const held = () => page.evaluate(() => (window as any).world.breath as number)
  // Nothing else may join the breath or end the run.
  await page.evaluate(() => (window as any).flight.do((world: any) => {
    world.die = () => {}
    world.nearMiss = () => {}
    world.enemies.count = world.shots.count = 0
    world.horizonZ = world.player.z + 6
  }))
  await page.waitForFunction(() => (window as any).world.breath === 0)
  // Software drawing takes longer than the breath waits, so the timing part runs without it.
  const drawing = (on: boolean) => page.evaluate((on: boolean) => {
    const view = (window as any).view
    if (on) delete view.render
    else view.render = () => {}
  }, on)
  await drawing(false)
  await press()
  await kill(2)
  await lift()
  await page.waitForTimeout(200)
  await press()
  await kill(1)
  check(scope, 'a breath holds over a lifted finger', (await held()) === 3, `${await held()}`)
  await drawing(true)
  await lift()
  await page.waitForFunction(() => (window as any).world.breath === 0)
  await page.waitForTimeout(400)
  const tally = () => page.locator('#breath').evaluate((element: HTMLElement) =>
    ({ text: element.textContent ?? '', shown: element.getAnimations().length > 0 }))
  const small = await tally()
  check(scope, 'it rings out once the ship stands', small.shown && small.text.startsWith('3 in one breath+'), small.text)
  await shot('breath-small')
  await press()
  await kill(14)
  check(scope, 'a new drag cuts the tally short', !(await tally()).shown)
  await lift()
  await page.waitForFunction(() => (window as any).world.breath === 0)
  await page.waitForTimeout(900)
  check(scope, 'a long breath is counted in full', (await tally()).text.startsWith('14 in one breath'), (await tally()).text)
  await shot('breath-large')
  await page.evaluate(() => (window as any).flight.do((world: any) => {
    delete world.die
    delete world.nearMiss
  }))
}

/** The run log is offered on the start screen after a few runs, and copying it does not steer. */
async function copyLog(page: any, scope: string, { tap, shot }: any) {
  const button = page.locator('#copyLog')
  check(scope, 'the run log is not offered after one run', !(await button.isVisible()))
  await page.evaluate(() => {
    const { save } = window as any
    while (save.log.length < 3) save.log.push({ ...save.log[0] })
    navigator.clipboard.writeText = async (text) => void ((window as any).copied = text)
  })
  await nextFrame(page)
  await shot('copy-log')
  const box = (await button.boundingBox())!
  const before = await read(page)
  await tap({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
  await settle(page)
  const after = await read(page)
  const text: string = await page.evaluate(() => (window as any).copied ?? '')
  check(scope, 'a tap copies the runs as lines and says so',
    text.split('\n').length === 3 && (await button.textContent()) === 'Copied', JSON.stringify(text.split('\n')[0]))
  check(scope, 'copying does not steer', after.x === before.x && after.z === before.z && after.lobby)
}

/** The book of combos opens from the start screen, scrolls under a finger, shuts with a tap and never steers. */
async function book(page: any, scope: string, { touch, up, tap, shot }: any) {
  const panel = page.locator('#book')
  const button = page.locator('#bookButton')
  const spot = async (locator: any) => {
    const box = (await locator.boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  check(scope, 'the start screen offers the book', (await button.textContent())?.startsWith('Combos 0/') === true)
  await page.evaluate(() => (window as any).save.found.push('pins'))
  const before = await read(page)
  await tap(await spot(button))
  await panel.waitFor()
  await shot('book')
  const [tall, seen] = await panel.evaluate((element: HTMLElement) => [element.scrollHeight, element.clientHeight])
  if (tall > seen) {
    const from = { x: 180, y: seen * 0.8 }
    await touch('touchStart', [from])
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', [{ x: from.x, y: from.y - i * 25 }])
      await nextFrame(page)
    }
    await up()
    await page.waitForTimeout(600)
    const scrolled: number = await panel.evaluate((element: HTMLElement) => element.scrollTop)
    check(scope, 'a finger scrolls the book, which stays open', scrolled > 20 && (await panel.isVisible()), `${scrolled} of ${tall - seen}`)
    await shot('book-scrolled')
  }
  await tap({ x: 40, y: 200 })
  await panel.waitFor({ state: 'hidden' })
  const after = await read(page)
  check(scope, 'a tap shuts the book, and none of it steered', after.x === before.x && after.z === before.z && after.lobby)
}

/** A button by its accessible name, when the page has it. The buttons are still being added, so none is required. */
async function optionalButton(page: any, name: RegExp) {
  const button = page.getByRole('button', { name })
  return (await button.count()) > 0 && (await button.first().isVisible()) ? button.first() : null
}

async function touchLoop(stage: Stage, phone: { width: number; height: number }) {
  const { page, errors } = await stage.page(phone, true)
  const scope = `${phone.width}x${phone.height}`
  const shot = (name: string) => page.screenshot({ path: join(out, `${scope}-${name}.png`) })
  console.log(scope)
  await page.goto(stage.address)
  await page.waitForFunction(() => 'world' in window)
  await page.waitForTimeout(300)
  await shot('start')

  // One touch is one CDP event; the drag sends a small step per frame, never faster than the player's top speed.
  const cdp = await page.context().newCDPSession(page)
  let at = { x: phone.width / 2, y: phone.height * 0.7 }
  const touch = (type: string, points: { id?: number; x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  const down = async () => touch('touchStart', [at])
  const up = async () => touch('touchEnd', [])
  const drag = async (dx: number, dy: number) => {
    const { cellPixels } = await read(page)
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (0.06 * cellPixels)))
    const from = { ...at }
    await down()
    for (let i = 1; i <= steps; i++) {
      at = { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps }
      await touch('touchMove', [at])
      await nextFrame(page)
    }
    await up()
  }
  const tap = async (spot = at) => {
    await touch('touchStart', [spot])
    await up()
  }

  // Start area: a drag of N pixels moves the player N / cellPixels cells, and the world stands still after the lift.
  await down()
  await nextFrame(page)
  await up()
  const start = await read(page)
  await drag(40, -100)
  await settle(page)
  const moved = await read(page)
  const wantX = 40 / moved.cellPixels
  const wantZ = -100 / moved.cellPixels
  const gotX = moved.x - start.x
  const gotZ = moved.z - start.z
  const dragged = Math.abs(gotX - wantX) < 0.03 && Math.abs(gotZ - wantZ) < 0.03
  check(scope, 'drag of 40, -100 px moves the player the same cells', dragged,
    `want ${wantX.toFixed(2)}, ${wantZ.toFixed(2)} cells, got ${gotX.toFixed(2)}, ${gotZ.toFixed(2)}`)
  await shot('after-drag')
  await page.waitForTimeout(600)
  const lifted = await read(page)
  const still = (a: number, b: number) => Math.abs(a - b) < 1e-3
  const standing = still(lifted.travel, moved.travel) && still(lifted.stride, moved.stride) &&
    still(lifted.x, moved.x) && still(lifted.z, moved.z) && lifted.enemies === moved.enemies
  check(scope, 'world stands still after the finger lifts', standing)

  // Hand over: a second finger lands, the first lifts, and the second carries on without touching down again.
  const beforeSwap = await read(page)
  const [first, other] = [{ id: 0, x: 120, y: 420 }, { id: 1, x: 260, y: 500 }]
  const slide = async (points: { id: number; x: number; y: number }[], mover: { x: number }) => {
    for (let i = 0; i < 10; i++) {
      mover.x -= 4
      await touch('touchMove', points)
      await nextFrame(page)
    }
  }
  await touch('touchStart', [first])
  await slide([first], first)
  await touch('touchStart', [first, other])
  await slide([first, other], first)
  await touch('touchEnd', [other])
  await slide([other], other)
  await touch('touchEnd', [])
  await settle(page)
  const swapped = await read(page)
  const wantSwap = -120 / swapped.cellPixels
  const gotSwap = swapped.x - beforeSwap.x
  check(scope, 'steering passes to the finger still down', Math.abs(gotSwap - wantSwap) < 0.05,
    `want ${wantSwap.toFixed(2)}, got ${gotSwap.toFixed(2)}`)

  // Drive over the start line, which starts the run.
  const toLine = await read(page)
  await drag(0, -(toLine.z + 2.9) * toLine.cellPixels)
  check(scope, 'driving over the start line starts the run', !(await read(page)).lobby)
  await shot('crossed')
  await pickTwist(page, scope, { touch, down, up, tap, drag, shot })

  // Run for a few seconds, dragging up the screen.
  const runStart = await read(page)
  const runClock = Date.now()
  while (Date.now() - runClock < 3000 && !(await read(page)).death) {
    await clearPicks(page)
    await drag(0, -10)
  }
  const ran = await read(page)
  const naturalDeath = ran.death
  await shot('running')
  check(scope, 'the run moves the player up the screen', ran.z < runStart.z,
    `z ${runStart.z.toFixed(2)} to ${ran.z.toFixed(2)}`)
  if (!naturalDeath) {
    await clearPicks(page)
    const before = await read(page)
    await drag(0, -120)
    await settle(page)
    const after = await read(page)
    const want = -120 / after.cellPixels
    const exact = Math.abs(after.z - before.z - want) < 0.03
    check(scope, 'a 120 px drag in the run moves the player 120 / cellPixels cells', exact,
      `want ${want.toFixed(2)}, got ${(after.z - before.z).toFixed(2)}`)
  }

  if (!naturalDeath) await breathe(page, scope, { touch, shot })

  // Die: an enemy on the player. Keep the finger moving so the world runs and the enemy touches.
  if (!(await read(page)).death) {
    await clearPicks(page)
    await page.evaluate(() => {
      const { world } = window as any
      world.addEnemy('shard', world.player.x, world.player.z, 0)
    })
    for (let i = 0; i < 60 && !(await read(page)).death; i++) await drag(0, -10)
  }
  const dead = await read(page)
  check(scope, 'an enemy on the player ends the run', dead.death !== null, `cause ${dead.death}`)
  const replaying = () => page.evaluate(() => (window as any).flight.replaying)
  await page.waitForFunction(() => document.getElementById('gameover')!.matches('.replaying:not(.waiting)'))
  check(scope, 'the end of the run plays again', await replaying())
  await tap()
  await nextFrame(page)
  check(scope, 'a press at once does not cut it off', await replaying())
  await shot('replay')
  await page.waitForTimeout((tuning.replay.skipAfter - tuning.restartDelaySeconds) * 1000)
  await tap()
  check(scope, 'a tap skips to the result', !(await replaying()) && (await read(page)).death !== null)
  await page.waitForTimeout(900)
  const reason = await page.textContent('#reason')
  check(scope, 'the page says why the run ended', (reason ?? '').length > 0, JSON.stringify(reason))
  await shot('died')
  for (const name of [/rewind/i, /share/i]) {
    const button = await optionalButton(page, name)
    console.log(`  info ${name.source} button ${button ? 'present' : 'not on the page'}`)
  }

  // Start again: Fly again if the page has it, otherwise a tap on the screen.
  const again = await optionalButton(page, /fly again/i)
  if (again) await again.click()
  else await tap()
  const restarted = await read(page)
  check(scope, 'start again begins a new run in the start area', restarted.lobby && restarted.death === null,
    again ? 'Fly again button' : 'tap on the screen')
  await page.waitForTimeout(300)
  await shot('restarted')
  await copyLog(page, scope, { tap, shot })
  await book(page, scope, { touch, up, tap, shot })
  await drag(0, -60)
  await settle(page)
  const second = await read(page)
  check(scope, 'the new run follows the finger', second.z < restarted.z - 0.2,
    `z ${restarted.z.toFixed(2)} to ${second.z.toFixed(2)}`)

  check(scope, 'no page or console errors', errors.length === 0, errors.join(' | '))
  await page.close()
}

async function costTable(stage: Stage) {
  const { page, errors } = await stage.page({ width: 412, height: 915 }, true)
  await page.goto(stage.address)
  await page.waitForFunction(() => 'world' in window)

  // Each world's fight is placed ahead of the player, with the worlds before it left behind.
  const plan = worldKinds.map((kind, index) => {
    const z = -(index * 50 + 10)
    const crowd = Object.entries(tuning.enemies)
      .filter(([, enemy]) => enemy.worlds.includes(kind))
      .map(([name]) => name)
    const boss = Object.entries(tuning.bosses).find(([, body]) => body.world === kind)![0]
    const bullets = Object.keys(tuning.bullets)
    const pickups = ['coin', 'weapon', 'shield', 'bomb', 'hourglass']
    // Spreads the fight across the lane without a random seed, so every run builds the same fight.
    const spread = (i: number, span: number) => (((i * 0.618) % 1) - 0.5) * span
    const row = (count: number, make: (i: number) => object) => Array.from({ length: count }, (_, i) => make(i))
    return {
      kind,
      z,
      enemies: row(40, (i) => ({ kind: crowd[i % crowd.length], x: spread(i, 2.4), z: z - 2.5 - (i % 5) * 1.1 })),
      boss: { kind: boss, x: 0, z: z - 6 },
      bullets: row(60, (i) => ({
        kind: bullets[i % bullets.length], x: spread(i, 2), z: z - 1 - (i % 6) * 0.5, angle: (i % 5 - 2) * 0.3,
      })),
      shots: row(20, (i) => ({ x: spread(i, 2), z: z - 3 - (i % 4) * 0.6 })),
      pickups: row(10, (i) => ({ kind: pickups[i % pickups.length], x: spread(i, 2), z: z - 1.5 - (i % 4) * 0.5 })),
    }
  })

  const rows = await page.evaluate((plan: any[]) => {
    const { world, view } = window as any
    const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1]
    return plan.map((row, index) => {
      world.lobby = null
      world.route = plan.map((each) => each.kind)
      world.borders = Array(index).fill(row.z + 20)
      world.enemies.count = 0
      world.bullets.count = 0
      world.shots.count = 0
      world.pickups.count = 0
      world.death = null
      // No new waves and nothing can touch the player, so the fight stays as built for all 60 frames.
      world.waves.lineZ = -1e9
      world.safeTravel = 1e9
      world.player.x = 0
      world.player.z = row.z
      world.horizonZ = row.z + 4.5
      for (const enemy of row.enemies) world.addEnemy(enemy.kind, enemy.x, enemy.z, 1)
      world.addEnemy(row.boss.kind, row.boss.x, row.boss.z, 1)
      for (const bullet of row.bullets) world.launch(bullet.kind, bullet.x, bullet.z, bullet.angle)
      for (const shot of row.shots) world.shoot({ x: shot.x, z: shot.z }, 0, 0.7)
      for (const pickup of row.pickups) world.drop(pickup.kind, { x: pickup.x, z: pickup.z })
      const placed = {
        enemies: world.enemies.count,
        bullets: world.bullets.count,
        shots: world.shots.count,
        pickups: world.pickups.count,
      }
      const step = (frame: number) => {
        world.drag(0, -0.04)
        const a = performance.now()
        world.update(1 / 60)
        const b = performance.now()
        view.show(world.events, world)
        world.events.length = 0
        view.render(world, frame / 60, 1 / 60)
        return [b - a, performance.now() - b]
      }
      step(0) // the first frame compiles shaders, so it is not counted
      const travelled = world.travel
      const updates: number[] = []
      const renders: number[] = []
      for (let frame = 1; frame <= 60; frame++) {
        const [update, render] = step(frame)
        updates.push(update)
        renders.push(render)
      }
      return {
        world: row.kind,
        ...placed,
        travelled: world.travel - travelled,
        calls: view.cost.calls,
        triangles: view.cost.triangles,
        'update ms': median(updates),
        'render ms': median(renders),
      }
    })
  }, plan)

  const round = (value: number, places: number) => +value.toFixed(places)
  console.table(rows.map((row) => ({
    ...row,
    travelled: round(row.travelled, 2),
    'update ms': round(row['update ms'], 2),
    'render ms': round(row['render ms'], 2),
  })))
  console.log('Timings are script time in headless Chromium on SwiftShader (software GL), not a phone GPU.')
  console.log('Draw calls and triangles do not depend on the machine, so compare those.')
  if (errors.length) failures.push(`cost: ${errors.join(' | ')}`)
}

const stage = await startStage()
if (mode === 'touch') {
  const asked = phones.filter(({ width, height }) => !sizes.length || sizes.includes(`${width}x${height}`))
  await Promise.all(asked.map((phone) => touchLoop(stage, phone)))
} else if (mode === 'cost') {
  await costTable(stage)
} else {
  console.error('usage: node tools/playtest.ts touch|cost <output folder>')
  process.exit(2)
}
await stage.close()
if (failures.length) {
  console.log(`\n${failures.length} failed:\n${failures.join('\n')}`)
  process.exit(1)
}
console.log('\nall passed')
