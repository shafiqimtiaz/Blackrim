import {
  ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Matrix4, PerspectiveCamera, Scene, Vector3,
  WebGLRenderer,
} from 'three'
import { Glows } from './glows.ts'
import { bossModels } from './models/bosses.ts'
import { crowdModels } from './models/crowd.ts'
import { bulletModels, shotModel } from './models/bullets.ts'
import { guardModel, helperModel, padModels, pickupModels } from './models/items.ts'
import type { Model } from './models/model.ts'
import { rockModels } from './models/rocks.ts'
import { shipModels } from './models/ships.ts'
import { regions } from './palette.ts'
import { Troop } from './rig.ts'
import { tuning } from './tuning.ts'

// A development page, not in the build: every model alone, seen from the game's camera.
// ?set=ships|crowd|bosses|items  &view=game|side|front  &travel=0.3  &only=needle,halo
const query = new URLSearchParams(location.search)
const sets: Record<string, Record<string, () => Model>> = {
  ships: shipModels,
  crowd: crowdModels,
  bosses: bossModels,
  items: {
    ...Object.fromEntries(Object.entries(bulletModels).map(([kind, make]) => [`${kind} bullet`, make])),
    ...pickupModels, ...Object.fromEntries(Object.entries(padModels).map(([kind, make]) => [`${kind} pad`, make])),
    ...rockModels, guard: guardModel, helper: helperModel, shot: shotModel,
  },
}
const set = query.get('set') ?? 'ships'
const only = query.get('only')?.split(',')
const travel = Number(query.get('travel') ?? 0.2)
const view = query.get('view') ?? 'game'
const shown = Object.entries(sets[set]).filter(([name]) => !only || only.includes(name))

const columns = Math.ceil(Math.sqrt(shown.length))
const rows = Math.ceil(shown.length / columns)
const cell = Math.floor(Math.min(innerWidth / columns, innerHeight / rows))
const renderer = new WebGLRenderer({ canvas: document.getElementById('canvas') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(devicePixelRatio)
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = ACESFilmicToneMapping
renderer.setScissorTest(true)

shown.forEach(([name, make], i) => {
  const { geometry, lights = [] } = make()
  geometry.computeBoundingSphere()
  const reach = Math.max(0.4, geometry.boundingSphere!.radius)
  const scene = new Scene()
  // The light of the game itself, see scenery.ts.
  const { void: dark, sky, under } = regions.drift
  scene.background = new Color(dark)
  const glare = new DirectionalLight(0xffb27d, 3.2)
  glare.position.set(2, 4, 9)
  scene.add(glare, new HemisphereLight(sky, under, 1.5))
  const troop = new Troop(scene, geometry, 1)
  // Ships fly up the screen, everything else comes down it.
  const turned = new Matrix4().makeRotationY(set === 'ships' ? Math.PI : 0)
  troop.add(turned, new Color(1, 1, 1), travel)
  troop.flush()
  const glows = new Glows(scene)
  for (const { at, size, color } of lights) {
    const { x, y, z } = new Vector3(...at).applyMatrix4(turned)
    glows.add(x, y, z, size, color)
  }
  glows.flush()
  const camera = new PerspectiveCamera(30, 1, 0.1, 40)
  const away = reach * 4.6
  const pitch = (tuning.camera.pitchDegrees * Math.PI) / 180
  if (view === 'game') camera.position.set(0, Math.sin(pitch) * away, Math.cos(pitch) * away)
  if (view === 'side') camera.position.set(away, reach * 0.8, 0)
  if (view === 'front') camera.position.set(0, reach * 1.2, set === 'ships' ? -away : away)
  camera.lookAt(0, 0, 0)
  const [x, y] = [(i % columns) * cell, Math.floor(i / columns) * cell]
  renderer.setViewport(x, innerHeight - y - cell, cell, cell)
  renderer.setScissor(x, innerHeight - y - cell, cell, cell)
  renderer.render(scene, camera)
  const label = document.createElement('span')
  label.textContent = `${name} ${geometry.getAttribute('position').count / 3}`
  Object.assign(label.style, { left: `${x}px`, top: `${y}px` })
  document.getElementById('names')!.append(label)
})
document.title = 'ready'
