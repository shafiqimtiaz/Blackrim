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
  const shade = context.createLinearGradient(0, 0, 0, unit * 70)
  shade.addColorStop(0, 'rgba(11, 31, 39, 0.92)')
  shade.addColorStop(1, 'rgba(11, 31, 39, 0)')
  context.fillStyle = shade
  context.fillRect(0, 0, image.width, unit * 70)
  const style = getComputedStyle(document.documentElement)
  const display = style.getPropertyValue('--display')
  const body = style.getPropertyValue('--body')
  const [glint, cream, mint] = ['--glint', '--cream', '--mint'].map((name) => style.getPropertyValue(name))
  await Promise.all([document.fonts.load(`40px ${display}`), document.fonts.load(`600 40px ${body}`)])
  context.textAlign = 'center'
  const line = (text: string, y: number, color: string, font: string) => {
    context.fillStyle = color
    context.font = font
    context.fillText(text, image.width / 2, y * unit)
  }
  line(NAME, 13, glint, `${8 * unit}px ${display}`)
  line(String(score), 33, cream, `${17 * unit}px ${display}`)
  line(`as the ${character}`, 41, mint, `600 ${5.5 * unit}px ${body}`)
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
