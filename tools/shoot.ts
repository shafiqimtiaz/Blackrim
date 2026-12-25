// Takes screenshots for a critique. Starts its own server, so several can run at once.
//   node tools/shoot.ts gallery out.png "set=ships&view=game&travel=0.3"
//   node tools/shoot.ts play out.png "<javascript run in the page first>" <seconds of running> [drag x, z per second in pixels]
// In play, `world` and `view` are the live game. The page starts past the start area unless the script keeps world.lobby.
import { startStage } from './stage.ts'

const [mode, out, script = '', seconds = '2', dragX = '0', dragZ = '-160'] = process.argv.slice(2)
const stage = await startStage()
const size = mode === 'gallery' ? { width: 1200, height: 1200 } : { width: 412, height: 915 }
const { page, errors } = await stage.page(size, mode !== 'gallery')
if (mode === 'gallery') {
  await page.goto(`${stage.address}gallery.html?${script}`)
  await page.waitForFunction(() => document.title === 'ready')
} else {
  await page.goto(stage.address)
  await page.waitForFunction(() => 'world' in window)
  // The replay flies in a world of its own, which has to be set up the same.
  await page.evaluate(`for (const world of [flight.world, flight.past]) { ${script.includes('lobby') ? '' : 'world.lobby = null;'} ${script} }`)
  // The finger is dragged inside the page in step with frames, so a slow machine still covers the distance.
  await page.evaluate(
    ([time, x, z]: number[]) =>
      new Promise<void>((done) => {
        const w = window as unknown as { world: { drag(x: number, z: number): void }; view: { cellPixels: number } }
        let frames = 0
        const drag = () => {
          w.world.drag(x / 60 / w.view.cellPixels, z / 60 / w.view.cellPixels)
          if (++frames >= time * 60) return done()
          requestAnimationFrame(drag)
        }
        drag()
      }),
    [Number(seconds), Number(dragX), Number(dragZ)],
  )
  console.log(await page.evaluate('JSON.stringify({ ...view.cost, score: world.score, wave: world.waves.wave, death: world.death })'))
}
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
await page.screenshot({ path: out })
await stage.close()
