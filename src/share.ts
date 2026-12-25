import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { appName as NAME } from '../capacitor.config.json'

const FILE = 'score.png'

/** The scene as it stands, with the result written over it. */
async function picture(scene: Blob, score: number, character: string): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(scene)
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
  const context = canvas.getContext('2d')!
  context.drawImage(image, 0, 0)
  const unit = image.width / 100
  const style = getComputedStyle(document.documentElement)
  const [black, ink, dim, accent, display, body] = ['--black', '--ink', '--dim', '--accent', '--display', '--text']
    .map((name) => style.getPropertyValue(name))
  const shade = context.createLinearGradient(0, 0, 0, unit * 80)
  shade.addColorStop(0.55, `${black}f0`)
  shade.addColorStop(1, `${black}00`)
  context.fillStyle = shade
  context.fillRect(0, 0, image.width, unit * 80)
  await Promise.all(
    [`300 40px ${display}`, `600 40px ${display}`, `500 40px ${body}`].map((font) => document.fonts.load(font)),
  )
  context.textAlign = 'center'
  const line = (text: string, y: number, color: string, weight: number, size: number, family: string, tracking = 0) => {
    context.fillStyle = color
    context.letterSpacing = `${tracking * size * unit}px`
    context.font = `${weight} ${size * unit}px ${family}`
    // A long name shrinks to the width rather than running off it.
    const wide = context.measureText(text).width
    if (wide > 90 * unit) context.font = `${weight} ${(size * unit * 90 * unit) / wide}px ${family}`
    context.fillText(text, image.width / 2, y * unit)
  }
  line(NAME.toUpperCase(), 14, ink, 300, 9, display, 0.12)
  context.fillStyle = accent
  context.fillRect(image.width / 2 - 5 * unit, 18.5 * unit, 10 * unit, 0.4 * unit)
  line(String(score), 46, ink, 300, 28, display)
  line(character, 56, accent, 600, 7, display, 0.06)
  line('Time moves only when you do', 62.5, dim, 500, 4.2, body)
  return canvas
}

/** Opens the phone's share sheet, or in a browser shares or downloads. Closing the sheet is not an error. */
export async function share(scene: Blob | null, score: number, character: string) {
  if (!scene) throw new Error('no picture')
  const canvas = await picture(scene, score, character)
  const text = `I scored ${score} in ${NAME}. Time moves only when you do.`
  const cancelled = (error: Error) => {
    if (!/cancel|abort/i.test(`${error.name} ${error.message}`)) throw error
  }
  if (Capacitor.isNativePlatform()) {
    const data = canvas.toDataURL('image/png').split(',')[1]
    const { uri } = await Filesystem.writeFile({ path: FILE, data, directory: Directory.Cache })
    await Share.share({ title: NAME, text, files: [uri] }).catch(cancelled)
    return
  }
  const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!)))
  const files = [new File([blob], FILE, { type: 'image/png' })]
  if (navigator.canShare?.({ files })) return navigator.share({ text, files }).catch(cancelled)
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: FILE })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
