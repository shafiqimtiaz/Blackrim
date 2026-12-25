// Takes screenshots for a critique. Starts its own server, so several can run at once.
//   node tools/shoot.ts gallery out.png "set=characters&view=game&travel=0.3"
//   node tools/shoot.ts play out.png "<javascript run in the page first>" <seconds of running> [drag x, z per second in pixels]
// In play, `world` and `view` are the live game. The page starts past the start area unless the script keeps world.lobby.
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const { chromium } = createRequire('/opt/')('playwright')
const [mode, out, script = '', seconds = '2', dragX = '0', dragZ = '-160'] = process.argv.slice(2)
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error', cacheDir: `node_modules/.vite-${process.pid}` })
await server.listen()
const address = server.resolvedUrls!.local[0]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const size = mode === 'gallery' ? { width: 1200, height: 1200 } : { width: 412, height: 915 }
const page = await browser.newPage({ viewport: size, hasTouch: mode !== 'gallery' })
page.on('pageerror', (error: Error) => {
  console.error('page error:', error.message)
  process.exit(1)
})
page.on('console', (line: { type(): string; text(): string }) => line.type() === 'error' && console.error(line.text()))
if (mode === 'gallery') {
  await page.goto(`${address}gallery.html?${script}`)
  await page.waitForFunction(() => document.title === 'ready')
} else {
  await page.goto(address)
  await page.waitForFunction(() => 'world' in window)
  await page.evaluate(`(() => { ${script.includes('lobby') ? '' : 'world.lobby = null;'} ${script} })()`)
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
await page.screenshot({ path: out })
await browser.close()
await server.close()
