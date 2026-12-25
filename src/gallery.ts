import {
  type BufferGeometry, Color, DirectionalLight, HemisphereLight, Matrix4, Mesh, MeshLambertMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, WebGLRenderer,
} from 'three'
import { bossModels } from './models/bosses.ts'
import { characterModels } from './models/characters.ts'
import { crowdModels } from './models/crowd.ts'
import { bulletModel, guardModel, helperModel, padModels, pickupModels, shotModel } from './models/items.ts'
import type { Model } from './models/model.ts'
import { obstacleModels } from './models/props.ts'
import { bulletKinds } from './arsenal.ts'
import { Troop } from './rig.ts'
import { tuning } from './tuning.ts'

// A development page, not in the build: every model alone, seen from the game's camera.
// ?set=characters|crowd|bosses|items  &view=game|side|front  &travel=0.3  &only=robot,grabber
const query = new URLSearchParams(location.search)
const still = (geometry: BufferGeometry) => (): Model => ({ geometry, gait: 'walk', altitude: 0 })
const sets: Record<string, Record<string, () => Model>> = {
  characters: characterModels,
  crowd: crowdModels,
  bosses: bossModels,
  items: Object.fromEntries(
    Object.entries({
      ...Object.fromEntries(bulletKinds.map((kind) => [`${kind} bullet`, bulletModel(kind)])),
      ...pickupModels, ...padModels, ...obstacleModels, guard: guardModel, helper: helperModel, shot: shotModel,
    }).map(([name, geometry]) => [name, still(geometry)]),
  ),
}
const set = query.get('set') ?? 'characters'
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
renderer.shadowMap.enabled = true
renderer.setScissorTest(true)

shown.forEach(([name, make], i) => {
  const { geometry, altitude } = make()
  geometry.computeBoundingSphere()
  const reach = Math.max(0.4, geometry.boundingSphere!.radius)
  const scene = new Scene()
  scene.background = new Color(0xe8e4db)
  const sun = new DirectionalLight(0xffffff, 1.6)
  sun.position.set(-2.5, 7, 1.5)
  sun.castShadow = true
  scene.add(sun, new HemisphereLight(0xffffff, 0xd8cfc0, 1.45))
  const floor = new Mesh(new PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: 0xe8e4db }))
  floor.receiveShadow = true
  scene.add(floor)
  const troop = new Troop(scene, geometry, 1)
  // Characters run up the screen, everything else comes down it.
  const turned = new Matrix4().makeRotationY(set === 'characters' ? Math.PI : 0).setPosition(0, altitude, 0)
  troop.add(turned, new Color(1, 1, 1), travel)
  troop.flush()
  const camera = new PerspectiveCamera(30, 1, 0.1, 40)
  const away = reach * 4.6
  const pitch = (tuning.camera.pitchDegrees * Math.PI) / 180
  if (view === 'game') camera.position.set(0, Math.sin(pitch) * away, Math.cos(pitch) * away)
  if (view === 'side') camera.position.set(away, reach * 0.8, 0)
  if (view === 'front') camera.position.set(0, reach * 1.2, set === 'characters' ? -away : away)
  camera.lookAt(0, reach * 0.3, 0)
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
