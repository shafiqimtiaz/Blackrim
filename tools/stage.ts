// Starts a dev server and Chromium for the tools. Each run starts its own server, so several can run at once.
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const { chromium } = createRequire('/opt/')('playwright')

export type Stage = Awaited<ReturnType<typeof startStage>>

export async function startStage() {
  const cacheDir = `node_modules/.vite-${process.pid}`
  const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error', cacheDir })
  await server.listen()
  const address = server.resolvedUrls!.local[0]
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  const browser = await chromium.launch({ args })
  return {
    address,
    /** A new page with its own list of page and console errors. */
    async page(size: { width: number; height: number }, hasTouch: boolean) {
      const page = await browser.newPage({ viewport: size, hasTouch })
      const errors: string[] = []
      page.on('pageerror', (error: Error) => errors.push(error.message))
      page.on('console', (line: { type(): string; text(): string }) => {
        if (line.type() === 'error') errors.push(line.text())
      })
      return { page, errors }
    },
    async close() {
      await browser.close()
      await server.close()
    },
  }
}
