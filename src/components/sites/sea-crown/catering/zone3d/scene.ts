import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  GARDEN_SCALE as K,
  PLAN_SIZE,
  seatsPerTable,
  ZONE_CORNER,
  type ZoneKind,
  type ZonePlan,
  type ZoneTables,
} from '../zoneScenes'
import { chair } from './chair'
import { gardenSpots } from './gardenSpots'
import { tableView, type TableSpot } from './tableView'
import { frameWatch, LOWEST_LEVEL, motionRatio, startLevel } from './motionQuality'
import { fabricTextures, leafTexture, stoneTileTextures, walnutTextures } from './textures'

/**
 * Architectural-visualisation view of one seating zone: physically based materials, an HDR
 * environment for reflections, soft shadows, ambient occlusion and bloom on the lamps. Phones get
 * the same scene with lighter settings (no occlusion pass, smaller shadow and texture maps).
 */

// Poly Haven HDRIs (CC0), served from the site.
const NIGHT_HDRI = '/sites/sea-crown/zones/moonless_golf_1k.hdr'

// The Sea's Crown palette (site CSS): crab red, gold, warm dark, cream.
const PALETTE = {
  red: 0x870000,
  gold: 0xc9a56b,
  dark: 0x2f2925,
  cream: 0xeee7db,
  warm: 0xffc27a,
}

export type ZoneView = {
  goTo: (index: number) => void
  setNight: (night: boolean) => void
  setAutoRotate: (on: boolean) => void
  dispose: () => void
}

/** Steps of building a view, shown to the guest while they wait. */
export type ZoneLoadStep = 'textures' | 'furniture' | 'garden' | 'lights'

// Lets the browser paint (the loading animation) between heavy steps.
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 24))

// Kept between views, so the next zone opens at the quality this device can handle.
let knownLevel: number | null = null
const FOV = 50
const HALF_FOV = THREE.MathUtils.degToRad(FOV / 2)
// Narrower than this, the camera's angle opens up instead of cutting off the sides.
const UPRIGHT_ASPECT = 1
// How long the view rests before it is drawn in full quality again.
const SETTLE_MS = 180
// How long the lighter picture takes to fade into the full one.
const FADE_MS = 260
// Ambient occlusion darkens the full picture a little; the lighter one is dimmed to match.
const LIGHT_EXPOSURE = 0.87

/**
 * Builds the view in steps, yielding between them so the page stays responsive and the loader
 * keeps moving; resolves once the scene is ready to draw.
 */
export async function buildZoneView(
  host: HTMLElement,
  kind: ZoneKind,
  plan: ZonePlan,
  area: ZoneTables,
  night: boolean,
  onReady: () => void,
  onProgress: (step: ZoneLoadStep) => void,
  /** The guest clicked a table, and the view is on its way there. */
  onTable: (table: TableSpot) => void,
): Promise<ZoneView> {
  const lite =
    window.matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700
  // No antialias on the canvas itself: the composer below draws into its own multisampled target.
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  })
  // Above 1.5 the extra pixels cost far more than they add once AO and bloom run on each of them. A
  // phone's small, dense screen shows jagged edges below 2, and has fewer pixels to draw.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 2 : 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = plan.outdoor ? 1 : 1.05
  renderer.shadowMap.enabled = true
  // Not PCFSoftShadowMap: three.js dropped it and swaps it for this one while drawing, which makes
  // the first frame compile every shader a second time.
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Nothing in a zone moves except the camera, so the shadows are drawn once (and again when the
  // light changes for day or night) instead of every frame: each point-light shadow alone is six
  // extra passes over the whole scene.
  renderer.shadowMap.autoUpdate = false
  // Glass shows a second drawing of the whole room behind it; half size is enough for that.
  renderer.transmissionResolutionScale = 0.5
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  let dirty = true
  const redraw = () => {
    dirty = true
  }
  scene.fog = new THREE.Fog(0x000000, 30, 90)
  const disposables: { dispose: () => void }[] = []

  // Day: a physical sky (sun, haze) that also lights the scene. Night: navy sky, stars, moon and a
  // night HDRI for soft reflections.
  const pmrem = new THREE.PMREMGenerator(renderer)
  const sun = new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(58),
    THREE.MathUtils.degToRad(215),
  )
  const sky = new Sky()
  sky.scale.setScalar(400)
  const u = sky.material.uniforms
  u.turbidity.value = 6
  u.rayleigh.value = 1.6
  u.mieCoefficient.value = 0.004
  u.mieDirectionalG.value = 0.8
  u.sunPosition.value.copy(sun)
  const skyScene = new THREE.Scene()
  const skyForEnv = new Sky()
  skyForEnv.scale.setScalar(400)
  Object.assign(skyForEnv.material.uniforms, THREE.UniformsUtils.clone(u))
  skyForEnv.material.uniforms.sunPosition.value.copy(sun)
  skyScene.add(skyForEnv)
  const dayEnv = pmrem.fromScene(skyScene, 0.02).texture
  disposables.push(dayEnv, skyForEnv.geometry, skyForEnv.material)
  scene.add(sky)
  let nightEnv: THREE.Texture | null = null
  const stars = starField()
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xf3ecd8, fog: false }),
  )
  moon.position.set(-60, 70, -120)
  scene.add(stars, moon)
  disposables.push(stars.geometry, stars.material as THREE.Material, moon.material)
  let ready = false
  let isNight = night
  const nightHdr = new HDRLoader().loadAsync(NIGHT_HDRI).catch(() => null)

  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 200)
  // Not attached to the canvas: the guest moves the view only with the buttons, never by dragging
  // or scrolling.
  const controls = new OrbitControls(camera)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.maxPolarAngle = Math.PI * 0.495
  controls.autoRotateSpeed = 0.7

  onProgress('textures')
  await pause()
  const kit = makeKit(lite)
  disposables.push(kit)
  onProgress('furniture')
  await pause()
  const lamps: THREE.Vector3[] = []
  const leaves = new LeafField(kit)
  if (kind === 'hall') buildHall(scene, plan, kit, lamps, leaves)
  else buildGarden(scene, plan, kit, kind, lamps, leaves)
  const tables = placeTables(scene, plan, kit, kind, area)
  onProgress('garden')
  await pause()
  leaves.commit(scene)
  const rig = addLights(scene, plan, lamps, lite)
  surroundings(scene, kit, kind)
  mergeStatic(scene, new Set<THREE.Object3D>([sky, moon]))
  onProgress('lights')
  await pause()
  const hdr = await nightHdr
  if (hdr) {
    hdr.mapping = THREE.EquirectangularReflectionMapping
    nightEnv = pmrem.fromEquirectangular(hdr).texture
    hdr.dispose()
    disposables.push(nightEnv)
  }

  function applyTime() {
    const n = isNight
    sky.visible = !n
    stars.visible = moon.visible = n
    scene.background = n ? new THREE.Color(0x0a1220) : null
    const fog = scene.fog as THREE.Fog
    fog.color.set(n ? 0x0a1220 : 0xa9b8c6)
    fog.near = n ? 30 : 45
    fog.far = n ? 90 : 160
    scene.environment = n ? (nightEnv ?? dayEnv) : dayEnv
    scene.environmentIntensity = n ? (plan.outdoor ? 0.5 : 0.3) : plan.outdoor ? 0.35 : 0.3
    renderer.toneMappingExposure = n ? (plan.outdoor ? 0.82 : 0.95) : plan.outdoor ? 0.36 : 0.45
    rig.key.color.set(n ? (plan.outdoor ? 0x8fa6c8 : 0xffd2a0) : 0xffdcb0)
    rig.key.intensity = n ? (plan.outdoor ? 0.6 : 0.5) : 1.9
    rig.key.position.copy(
      n
        ? new THREE.Vector3(plan.floor.w * 0.25, 14, -plan.floor.d * 0.35)
        : sun
            .clone()
            .multiplyScalar(22)
            .add(new THREE.Vector3(plan.floor.w / 2, 0, plan.floor.d / 2)),
    )
    rig.hemi.color.set(n ? (plan.outdoor ? 0x1e2c40 : 0x4a3a2c) : 0xd6dde2)
    rig.hemi.intensity = n ? (plan.outdoor ? 0.35 : 0.8) : plan.outdoor ? 0.55 : 0.85
    // Indoors the lamps stay on by day, softer; outdoors they are nearly off.
    rig.points.forEach(
      (p) => (p.intensity = p.userData.night * (n ? 0.75 : plan.outdoor ? 0.15 : 0.35)),
    )
    kit.glow.emissiveIntensity = n ? 2.4 : plan.outdoor ? 1 : 1.6
    kit.flame.emissiveIntensity = n ? 4 : 2
    kit.windows.emissiveIntensity = n ? 0.9 : 0
    kit.city.emissiveIntensity = n ? 0.35 : 0
    kit.softGlow.emissiveIntensity = n ? 0.55 : 0.2
    bloom.strength = n ? (lite ? 0.3 : 0.38) : 0.03
    renderer.shadowMap.needsUpdate = true
  }

  // Post-processing: ambient occlusion (desktop), bloom on lamps, tone mapping at the end.
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
  })
  const full = new EffectComposer(renderer, target)
  full.addPass(new RenderPass(scene, camera))
  let gtao: GTAOPass | null = null
  if (!lite) {
    gtao = new GTAOPass(scene, camera, 1, 1)
    gtao.blendIntensity = 0.85
    gtao.updateGtaoMaterial({ radius: 0.5, distanceFallOff: 1, thickness: 1.5 })
    full.addPass(gtao)
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), lite ? 0.3 : 0.38, 0.5, 0.86)
  full.addPass(bloom)
  full.addPass(new OutputPass())

  // The lighter picture for slow graphics cards while the view moves: fewer pixels, no ambient
  // occlusion or multisampling, and glass that does not redraw the room. Made when first needed.
  let level = knownLevel ?? 0
  const makeLight = () => {
    const lightTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    const lightBloom = new UnrealBloomPass(new THREE.Vector2(1, 1), bloom.strength, 0.5, 0.86)
    const composer = new EffectComposer(renderer, lightTarget)
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(lightBloom)
    composer.addPass(new OutputPass())
    return { composer, target: lightTarget, bloom: lightBloom }
  }
  let light: ReturnType<typeof makeLight> | null = null
  const sizeLight = () => {
    light?.composer.setPixelRatio(motionRatio(level, renderer.getPixelRatio()))
    light?.composer.setSize(host.clientWidth || 800, host.clientHeight || 450)
  }
  const glasses: THREE.Mesh[] = []
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === kit.crystal) glasses.push(o)
  })
  const draw = (moving: boolean) => {
    if (!moving || level === 0) {
      full.render()
      return
    }
    if (!light) {
      light = makeLight()
      sizeLight()
    }
    light.bloom.strength = bloom.strength
    glasses.forEach((g) => (g.material = kit.crystalLight))
    const exposure = renderer.toneMappingExposure
    renderer.toneMappingExposure = exposure * LIGHT_EXPOSURE
    light.composer.render()
    renderer.toneMappingExposure = exposure
    glasses.forEach((g) => (g.material = kit.crystal))
  }
  // Going from the lighter picture to the full one: a copy of the lighter one lies on top and fades
  // out, so the view sharpens gently instead of jumping.
  const veil = document.createElement('canvas')
  veil.setAttribute('aria-hidden', 'true')
  veil.style.cssText = 'position:absolute;pointer-events:none;opacity:0'
  host.appendChild(veil)
  const sharpen = () => {
    const canvas = renderer.domElement
    draw(true)
    veil.width = canvas.width
    veil.height = canvas.height
    Object.assign(veil.style, {
      left: `${canvas.offsetLeft}px`,
      top: `${canvas.offsetTop}px`,
      width: `${canvas.offsetWidth}px`,
      height: `${canvas.offsetHeight}px`,
    })
    veil.getContext('2d')?.drawImage(canvas, 0, 0)
    draw(false)
    veil.getAnimations().forEach((a) => a.cancel())
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-out' })
  }
  applyTime()

  // The camera cannot pass through walls: below the roof line it stays inside the zone (and the
  // point it looks at too); above it, the guest looks down like a dollhouse.
  const roof = plan.outdoor ? 3.1 : 3.3
  const bounds = plan.outdoor
    ? { x1: -1.2, x2: plan.floor.w - 0.35, z1: -1.2, z2: plan.floor.d + 1.2 }
    : { x1: 0.35, x2: plan.floor.w - 0.35, z1: 0.35, z2: plan.floor.d - 0.35 }
  const clamp = (v: THREE.Vector3, ceiling: number) => {
    // The hall's corridor to garden A runs past its back wall (see buildHall).
    const corridor = kind === 'hall' && v.z < bounds.z1 && v.x > 1.2 && v.x < 5
    v.x = corridor
      ? THREE.MathUtils.clamp(v.x, 1.95, 4.35)
      : THREE.MathUtils.clamp(v.x, bounds.x1, bounds.x2)
    v.z = THREE.MathUtils.clamp(v.z, corridor ? -4.55 : bounds.z1, bounds.z2)
    v.y = THREE.MathUtils.clamp(v.y, 0.35, ceiling)
  }
  // Walls shorten the camera's reach along its line of sight instead of pushing it sideways, so
  // orbiting at eye level glides instead of jittering against a wall. The orbit itself keeps the
  // guest's chosen distance (`reach`); only the drawn position is pulled in.
  const keepInside = (pos: THREE.Vector3, aim: THREE.Vector3, ceiling: number) => {
    if (kind === 'hall' && pos.z < bounds.z1 && pos.x > 1.2 && pos.x < 5) {
      clamp(pos, ceiling)
      return
    }
    let t = 1
    const fit = (p: number, a: number, lo: number, hi: number) => {
      const d = p - a
      if (p < lo && d < 0) t = Math.min(t, (lo - a) / d)
      else if (p > hi && d > 0) t = Math.min(t, (hi - a) / d)
    }
    fit(pos.x, aim.x, bounds.x1, bounds.x2)
    fit(pos.z, aim.z, bounds.z1, bounds.z2)
    fit(pos.y, aim.y, 0.35, ceiling)
    if (t < 1) pos.lerpVectors(aim, pos, Math.max(0, t))
  }
  // `drawn` is how far from the target the camera was last drawn; `reach` is the distance the orbit
  // keeps even where a wall pulled the drawn camera in.
  let reach = 0
  let drawn = 0
  const offset = new THREE.Vector3()

  let flight: {
    from: THREE.Vector3
    to: THREE.Vector3
    fromTarget: THREE.Vector3
    toTarget: THREE.Vector3
    start: number
  } | null = null
  const flyTo = (eye: [number, number, number], aim: [number, number, number]) => {
    const to = new THREE.Vector3(...eye)
    const toTarget = new THREE.Vector3(...aim)
    if (!camera.position.lengthSq()) {
      camera.position.copy(to)
      controls.target.copy(toTarget)
      controls.update()
      return
    }
    flight = {
      from: camera.position.clone(),
      to,
      fromTarget: controls.target.clone(),
      toTarget,
      start: performance.now(),
    }
  }
  const goTo = (index: number) => {
    const angle = plan.angles[index] ?? plan.angles[0]
    const upright = host.clientHeight > host.clientWidth
    const a = (upright && angle.upright) || angle
    flyTo(a.eye, a.target)
  }
  goTo(0)

  // Clicking a table flies to it. The tables' own meshes are merged with the rest of the zone, so
  // each table gets a box, with its chairs inside, that is only used to find what was clicked.
  const boxes = tables.map((t) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.9, 1.1, t.d + 0.9))
    box.position.set(t.x, 0.55, t.z)
    box.rotation.y = t.turn
    box.updateMatrixWorld()
    disposables.push(box.geometry)
    return box
  })
  const ray = new THREE.Raycaster()
  const tableAt = (event: MouseEvent): TableSpot | undefined => {
    const box = renderer.domElement.getBoundingClientRect()
    const point = new THREE.Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    )
    ray.near = 0
    ray.far = Infinity
    ray.setFromCamera(point, camera)
    const hit = ray.intersectObjects(boxes, false)[0]
    return hit && tables[boxes.indexOf(hit.object as (typeof boxes)[number])]
  }
  // Nothing solid between the eye and the table; what stands on the table itself does not count.
  const sees = (eye: [number, number, number], aim: [number, number, number]) => {
    const origin = new THREE.Vector3(...eye)
    const path = new THREE.Vector3(...aim).sub(origin)
    ray.near = 0
    ray.far = path.length() - 1
    ray.set(origin, path.normalize())
    return !ray.intersectObjects(scene.children, true).length
  }
  const inset = plan.outdoor ? 0.9 : 0.5
  const standing = {
    x1: inset,
    x2: plan.floor.w - inset,
    z1: inset,
    z2: plan.floor.d - inset,
  }
  renderer.domElement.addEventListener('pointermove', (event) => {
    renderer.domElement.style.cursor = tableAt(event) ? 'pointer' : ''
  })
  renderer.domElement.addEventListener('click', (event) => {
    const table = tableAt(event)
    if (!table) return
    controls.autoRotate = false
    const { eye, target: aim } = tableView(table, camera.position, standing, sees)
    flyTo(eye, aim)
    onTable(table)
  })

  const resize = () => {
    const width = host.clientWidth || 800
    const height = host.clientHeight || 450
    renderer.setSize(width, height)
    full.setPixelRatio(renderer.getPixelRatio())
    full.setSize(width, height)
    sizeLight()
    camera.aspect = width / height
    // On an upright phone, look wider so the sides of the zone stay in the picture.
    const wide = Math.max(1, UPRIGHT_ASPECT / camera.aspect)
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(HALF_FOV) * wide))
    camera.updateProjectionMatrix()
    redraw()
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  let frame = 0
  // Time of the last moving frame, and whether the picture on screen is the lighter one.
  let lastMove = 0
  let rough = false
  const watch = frameWatch()
  // Where the camera and its target were in the last picture, and which way the camera was turned
  // (seen from straight above, the view turns without the camera moving).
  const shownEye = new THREE.Vector3()
  const shownAim = new THREE.Vector3()
  const shownTurn = new THREE.Quaternion()
  // When the view stops turning, it glides on by less than a pixel a frame for a while. A slow card
  // does not redraw for that, so the full picture comes as soon as the glide is no longer visible.
  const visiblyMoved = () => {
    const shift = camera.position.distanceTo(shownEye) + controls.target.distanceTo(shownAim)
    const angle = Math.max(shift / drawn, camera.quaternion.angleTo(shownTurn))
    return angle > (rough ? 0.0008 : 0.002)
  }
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    if (flight) {
      const k = Math.min(1, (now - flight.start) / 900)
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2
      camera.position.lerpVectors(flight.from, flight.to, e)
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, e)
      if (k === 1) flight = null
    } else if (reach > 0) {
      // Give the orbit back the distance a wall took away last frame.
      offset.subVectors(camera.position, controls.target)
      const len = offset.length()
      if (len > 1e-6 && Math.abs(len - reach) > 1e-6) {
        camera.position.copy(controls.target).addScaledVector(offset, reach / len)
      }
    }
    const moved = controls.update()
    reach = camera.position.distanceTo(controls.target)
    if (!flight && camera.position.y < roof) {
      clamp(controls.target, roof - 0.15)
      keepInside(camera.position, controls.target, roof - 0.15)
    }
    drawn = camera.position.distanceTo(controls.target)
    // Draw only while something changes, so an idle view costs no battery.
    const moving = !!flight || (level > 0 ? visiblyMoved() : moved)
    if (moving) {
      if (now - lastMove < 1000 && level < LOWEST_LEVEL && watch.tooSlow(now - lastMove)) {
        knownLevel = ++level
        sizeLight()
        watch.reset()
      } else if (now - lastMove >= 1000) watch.reset()
      lastMove = now
    } else if (!dirty && !(rough && now - lastMove > SETTLE_MS)) return
    dirty = false
    shownEye.copy(camera.position)
    shownAim.copy(controls.target)
    shownTurn.copy(camera.quaternion)
    if (rough && !moving) {
      rough = false
      sharpen()
      return
    }
    rough = moving && level > 0
    if (rough) veil.getAnimations().forEach((a) => a.cancel())
    draw(moving)
    if (!ready && (nightEnv || !isNight)) {
      ready = true
      onReady()
    }
  }
  // Compile shaders off the main thread where the browser allows it, then start drawing. They must
  // be compiled for the composer's target: shaders for the canvas itself differ (tone mapping and
  // color space), and the first frame would freeze the page compiling every one of them again.
  const compile = () => {
    renderer.setRenderTarget(target)
    const compiled = renderer.compileAsync(scene, camera).catch(() => {})
    renderer.setRenderTarget(null)
    return compiled
  }
  const compiled = compile()
  if (glasses.length) {
    glasses.forEach((g) => (g.material = kit.crystalLight))
    await Promise.all([compiled, compile()])
    glasses.forEach((g) => (g.material = kit.crystal))
  } else await compiled
  if (knownLevel === null) {
    // The first frame at a level sets it up; the second shows how fast this graphics card is.
    // Reading a pixel back waits until the card has really finished.
    const gl = renderer.getContext()
    const timed = () => {
      const start = performance.now()
      draw(true)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      return performance.now() - start
    }
    knownLevel = level = startLevel((l) => {
      level = l
      sizeLight()
      timed()
      return timed()
    })
    sizeLight()
  }
  frame = requestAnimationFrame(tick)

  return {
    goTo,
    setNight: (n: boolean) => {
      isNight = n
      applyTime()
      redraw()
    },
    setAutoRotate: (on: boolean) => {
      if (on) flight = null
      controls.autoRotate = on
    },
    dispose: () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) object.geometry.dispose()
      })
      disposables.forEach((d) => d.dispose())
      gtao?.dispose()
      bloom.dispose()
      full.dispose()
      target.dispose()
      light?.bloom.dispose()
      light?.composer.dispose()
      light?.target.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      veil.remove()
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Materials

function makeKit(lite: boolean) {
  const size = lite ? 512 : 1024
  const walnutTex = walnutTextures(size)
  const stone = stoneTileTextures(size, 4)
  const fabric = fabricTextures(lite ? 256 : 512)
  const leafTex = leafTexture(256, 'tropical')
  const fernTex = leafTexture(256, 'fern')
  const textures = [
    walnutTex.map,
    walnutTex.bumpMap,
    stone.map,
    stone.bumpMap,
    fabric.map,
    fabric.bumpMap,
    leafTex,
    fernTex,
  ]
  const m = {
    walnut: new THREE.MeshPhysicalMaterial({
      ...walnutTex,
      bumpScale: 0.6,
      roughness: 0.42,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
    }),
    walnutMatte: new THREE.MeshStandardMaterial({ ...walnutTex, bumpScale: 0.8, roughness: 0.6 }),
    stone: new THREE.MeshStandardMaterial({ ...stone, bumpScale: 0.35, roughness: 0.5 }),
    stoneOut: new THREE.MeshStandardMaterial({ ...stone, bumpScale: 0.6, roughness: 0.78 }),
    fabric: new THREE.MeshPhysicalMaterial({
      ...fabric,
      bumpScale: 0.5,
      roughness: 0.95,
      sheen: 0.6,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0xfff1d8),
    }),
    velvet: new THREE.MeshPhysicalMaterial({
      color: PALETTE.red,
      roughness: 0.85,
      sheen: 1,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xff6a5a),
    }),
    brass: new THREE.MeshStandardMaterial({ color: PALETTE.gold, metalness: 1, roughness: 0.28 }),
    brassDark: new THREE.MeshStandardMaterial({ color: 0x8a6a3c, metalness: 1, roughness: 0.4 }),
    linen: new THREE.MeshStandardMaterial({ color: 0xf6f1e7, roughness: 0.82 }),
    porcelain: new THREE.MeshPhysicalMaterial({
      color: 0xfbfaf6,
      roughness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    }),
    crystal: lite
      ? new THREE.MeshStandardMaterial({
          color: 0xe8f0f2,
          transparent: true,
          opacity: 0.25,
          roughness: 0.05,
          metalness: 0.2,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transmission: 1,
          thickness: 0.05,
          roughness: 0.02,
          ior: 1.5,
        }),
    // Stands in for `crystal` while the view moves on a slow graphics card.
    crystalLight: new THREE.MeshStandardMaterial({
      color: 0xe8f0f2,
      transparent: true,
      opacity: 0.25,
      roughness: 0.05,
      metalness: 0.2,
    }),
    wine: new THREE.MeshPhysicalMaterial({ color: 0x5a0710, roughness: 0.1, clearcoat: 1 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x463a31, roughness: 0.88 }),
    plaster: new THREE.MeshStandardMaterial({ color: 0x3a312a, roughness: 0.92 }),
    wallTwoSided: new THREE.MeshStandardMaterial({
      color: 0x2b241f,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    plasterTwoSided: new THREE.MeshStandardMaterial({
      color: 0x3a312a,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x6b5b4a, roughness: 0.9 }),
    planter: new THREE.MeshStandardMaterial({ color: 0x3b352f, roughness: 0.75 }),
    planterCap: new THREE.MeshStandardMaterial({ color: 0x6d655b, roughness: 0.6 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x21170f, roughness: 1 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x3a2b20, roughness: 0.95 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xc7ccd1, metalness: 1, roughness: 0.32 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xa8c4cf,
      transparent: true,
      opacity: 0.16,
      roughness: 0.03,
      metalness: 0.2,
      envMapIntensity: 1.6,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    frame: new THREE.MeshStandardMaterial({ color: 0x1b1714, metalness: 0.6, roughness: 0.45 }),
    // Satin-etched strip on door glass, so people see the pane.
    frosted: new THREE.MeshPhysicalMaterial({
      color: 0xf2ede4,
      transparent: true,
      opacity: 0.55,
      roughness: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    brushed: new THREE.MeshStandardMaterial({ color: 0xb08a55, metalness: 1, roughness: 0.5 }),
    doormat: new THREE.MeshStandardMaterial({ color: 0x2b231c, roughness: 1 }),
    glow: new THREE.MeshStandardMaterial({
      color: PALETTE.warm,
      emissive: PALETTE.warm,
      emissiveIntensity: 4,
    }),
    flame: new THREE.MeshStandardMaterial({
      color: 0xffb54a,
      emissive: 0xff9a2a,
      emissiveIntensity: 6,
    }),
    softGlow: new THREE.MeshStandardMaterial({
      color: 0x2a2016,
      emissive: 0xffc98a,
      emissiveIntensity: 0.55,
    }),
    windows: new THREE.MeshStandardMaterial({
      color: 0x3a3632,
      emissive: 0xffc98a,
      emissiveIntensity: 1.3,
      roughness: 0.4,
    }),
    facade: new THREE.MeshStandardMaterial({ color: 0x8c8378, roughness: 0.9 }),
    facadeDark: new THREE.MeshStandardMaterial({ color: 0x4b443d, roughness: 0.9 }),
    asphalt: new THREE.MeshStandardMaterial({ color: 0x2b2a29, roughness: 0.95 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x3d5a2c, roughness: 1 }),
    city: new THREE.MeshStandardMaterial({
      color: 0x15110c,
      emissive: 0x6b4a22,
      emissiveIntensity: 0.35,
    }),
    screen: new THREE.MeshStandardMaterial({
      color: 0x0d1013,
      emissive: 0x1d3446,
      roughness: 0.25,
    }),
    stepping: new THREE.MeshStandardMaterial({ color: 0x8f877b, roughness: 0.85 }),
    leaf: new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.7,
    }),
    fern: new THREE.MeshStandardMaterial({
      map: fernTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.75,
    }),
  }
  return {
    ...m,
    floorRepeat(material: THREE.MeshStandardMaterial, w: number, d: number) {
      // Tiles of ~1.2 m: each texture holds 4 × 4 tiles.
      material.map!.repeat.set(w / 4.8, d / 4.8)
      material.bumpMap!.repeat.set(w / 4.8, d / 4.8)
    },
    dispose() {
      Object.values(m).forEach((material) => material.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}
type Kit = ReturnType<typeof makeKit>

// ---------------------------------------------------------------------------------------------
// Helpers

function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  shadows = true,
) {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.castShadow = shadows
  m.receiveShadow = true
  return m
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  shadows = true,
) {
  return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, shadows)
}

/** Turned shape from a profile of [radius, height] points. */
function lathe(points: [number, number][], segments = 32) {
  return new THREE.LatheGeometry(
    points.map(([r, h]) => new THREE.Vector2(r, h)),
    segments,
  )
}

function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** Every leaf card of the zone in two instanced meshes, so thousands of leaves cost two draws. */
class LeafField {
  private broad: THREE.Matrix4[] = []
  private ferns: THREE.Matrix4[] = []
  private colors: THREE.Color[] = []
  private fernColors: THREE.Color[] = []
  private kit: Kit
  constructor(kit: Kit) {
    this.kit = kit
  }
  private tint(rand: () => number) {
    const c = new THREE.Color().setHSL(0.27 + rand() * 0.06, 0.45, 0.32 + rand() * 0.2)
    return c
  }
  /** A bush of broad leaves filling an ellipsoid. */
  bush(center: THREE.Vector3, radius: THREE.Vector3, count: number, rand: () => number) {
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    for (let i = 0; i < count; i++) {
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      const r = 0.55 + rand() * 0.45
      const p = new THREE.Vector3(
        center.x + Math.sin(v) * Math.cos(u) * radius.x * r,
        center.y + Math.abs(Math.cos(v)) * radius.y * r,
        center.z + Math.sin(v) * Math.sin(u) * radius.z * r,
      )
      e.set(-0.6 - rand() * 0.9, u + Math.PI / 2 + (rand() - 0.5), (rand() - 0.5) * 0.8)
      q.setFromEuler(e)
      const s = 0.18 + rand() * 0.14
      this.broad.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(s, s, s)))
      this.colors.push(this.tint(rand))
    }
  }
  /** A fern: fronds arching out from one point. */
  fern(base: THREE.Vector3, size: number, rand: () => number) {
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const fronds = 9
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * Math.PI * 2 + rand() * 0.5
      e.set(-1 + rand() * 0.35, a, 0, 'YXZ')
      q.setFromEuler(e)
      const p = base
        .clone()
        .add(new THREE.Vector3(Math.sin(a) * 0.12, 0.25 * size, Math.cos(a) * 0.12))
      const s = size * (0.75 + rand() * 0.4)
      this.ferns.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(s * 0.6, s, s)))
      this.fernColors.push(this.tint(rand))
    }
  }
  commit(scene: THREE.Scene) {
    const add = (
      list: THREE.Matrix4[],
      colors: THREE.Color[],
      material: THREE.Material,
      h: number,
    ) => {
      if (!list.length) return
      const geometry = new THREE.PlaneGeometry(1, h)
      geometry.translate(0, h / 2, 0)
      const inst = new THREE.InstancedMesh(geometry, material, list.length)
      list.forEach((m, i) => {
        inst.setMatrixAt(i, m)
        inst.setColorAt(i, colors[i].clone().lerp(new THREE.Color(1, 1, 1), 0.55))
      })
      inst.castShadow = true
      inst.receiveShadow = true
      scene.add(inst)
    }
    add(this.broad, this.colors, this.kit.leaf, 1.2)
    add(this.ferns, this.fernColors, this.kit.fern, 1)
  }
}

// ---------------------------------------------------------------------------------------------
// Furniture

/** One place setting: charger, plate, red napkin, cutlery, wine glass. */
function setting(kit: Kit, lite: boolean) {
  const g = new THREE.Group()
  g.add(
    mesh(
      lathe(
        [
          [0, 0],
          [0.15, 0],
          [0.155, 0.008],
          [0.15, 0.01],
          [0, 0.01],
        ],
        32,
      ),
      kit.brassDark,
      0,
      0,
      0,
      false,
    ),
  )
  g.add(
    mesh(
      lathe(
        [
          [0, 0.01],
          [0.09, 0.01],
          [0.125, 0.022],
          [0.128, 0.026],
          [0.12, 0.024],
          [0.085, 0.014],
          [0, 0.014],
        ],
        32,
      ),
      kit.porcelain,
      0,
      0,
      0,
      false,
    ),
  )
  const napkin = box(0.08, 0.012, 0.16, kit.velvet, 0, 0.03, 0, false)
  napkin.rotation.y = 0.5
  g.add(napkin)
  for (const x of [-0.17, 0.17]) g.add(box(0.012, 0.004, 0.19, kit.steel, x, 0.004, 0, false))
  if (!lite) {
    const glass = mesh(
      lathe(
        [
          [0, 0],
          [0.035, 0],
          [0.036, 0.004],
          [0.004, 0.01],
          [0.004, 0.1],
          [0.03, 0.13],
          [0.04, 0.17],
          [0.036, 0.215],
          [0.033, 0.215],
          [0.036, 0.17],
          [0.026, 0.13],
          [0, 0.11],
        ],
        20,
      ),
      kit.crystal,
      0.1,
      0,
      -0.16,
      false,
    )
    g.add(glass)
    g.add(
      mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.03, 16), kit.wine, 0.1, 0.13, -0.16, false),
    )
  }
  return g
}

/** Table lamp: brass base with a candle glow, picked up by bloom. */
function candle(kit: Kit) {
  const g = new THREE.Group()
  g.add(
    mesh(
      lathe(
        [
          [0, 0],
          [0.05, 0],
          [0.04, 0.02],
          [0.015, 0.03],
          [0.015, 0.08],
          [0.035, 0.09],
          [0, 0.09],
        ],
        20,
      ),
      kit.brass,
      0,
      0,
      0,
      false,
    ),
  )
  g.add(
    mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.1, 20, 1, true),
      kit.crystal,
      0,
      0.14,
      0,
      false,
    ),
  )
  g.add(mesh(new THREE.SphereGeometry(0.014, 10, 8), kit.flame, 0, 0.115, 0, false))
  return g
}

/**
 * One table with its chairs. RECT: walnut top with chairs along the long sides (and one at the end
 * for an odd count). ROUND: round or oval top with chairs around. Every chair faces the table.
 */
function table(
  kit: Kit,
  seats: number,
  lite: boolean,
  shape: 'RECT' | 'ROUND',
  w: number,
  d: number,
) {
  const group = new THREE.Group()
  const h = 0.75
  const lamp = candle(kit)
  lamp.position.y = h + 0.004
  group.add(lamp)
  // Chair at (x, z) turned to look at `look` (a point on the table edge or its centre).
  const place = (x: number, z: number, lookX: number, lookZ: number) => {
    const facing = Math.atan2(x - lookX, z - lookZ)
    const c = chair(kit)
    c.position.set(x, 0, z)
    // The chair's front is its local -z; turn it so the front points from the chair to the table.
    c.rotation.y = facing
    group.add(c)
    const s = setting(kit, lite)
    const k = 0.42 / Math.hypot(x - lookX, z - lookZ)
    s.position.set(x + (lookX - x) * k, h + 0.004, z + (lookZ - z) * k)
    s.rotation.y = facing
    group.add(s)
  }
  if (shape === 'ROUND') {
    const rx = Math.max(0.42, w / 2)
    const rz = Math.max(0.42, d / 2)
    const top = mesh(new THREE.CylinderGeometry(1, 1, 0.045, 64), kit.walnut, 0, h - 0.022, 0)
    top.scale.set(rx, 1, rz)
    group.add(top)
    const rim = mesh(new THREE.TorusGeometry(1, 0.006, 6, 64), kit.brass, 0, h - 0.028, 0, false)
    rim.rotation.x = Math.PI / 2
    rim.scale.set(rx, rz, 1)
    group.add(rim)
    const ped = Math.max(rx, rz) > 0.8 ? [-rx * 0.45, rx * 0.45] : [0]
    for (const px of ped)
      group.add(
        mesh(
          lathe(
            [
              [0, 0],
              [0.26, 0],
              [0.26, 0.02],
              [0.08, 0.05],
              [0.045, 0.1],
              [0.04, h - 0.1],
              [0.09, h - 0.05],
              [0, h - 0.045],
            ],
            32,
          ),
          kit.brass,
          px,
          0,
          0,
        ),
      )
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2 + Math.PI / seats
      const ex = Math.cos(a) * rx
      const ez = Math.sin(a) * rz
      // Out along the edge normal by a chair's depth.
      const nx = Math.cos(a) / rx
      const nz = Math.sin(a) / rz
      const nl = Math.hypot(nx, nz)
      place(ex + (nx / nl) * 0.36, ez + (nz / nl) * 0.36, ex, ez)
    }
    return group
  }
  // RECT: lay the long side along x.
  const length = Math.max(w, d, 0.64 * Math.ceil(seats / 2) + 0.3)
  const depth = Math.max(0.8, Math.min(w, d))
  if (d > w) group.rotation.y = Math.PI / 2
  group.add(
    mesh(new RoundedBoxGeometry(length, 0.05, depth, 2, 0.012), kit.walnut, 0, h - 0.025, 0),
  )
  group.add(box(Math.max(0.3, length - 0.35), 0.004, 0.36, kit.linen, 0, h + 0.002, 0, false))
  for (const x of length > 1.6 ? [-length / 2 + 0.3, length / 2 - 0.3] : [0]) {
    group.add(box(0.06, h - 0.05, depth * 0.55, kit.walnut, x, (h - 0.05) / 2, 0))
    group.add(box(0.1, 0.02, depth * 0.75, kit.brass, x, 0.01, 0, false))
  }
  const perSide = Math.max(1, Math.floor(seats / 2))
  for (let i = 0; i < perSide; i++) {
    const x = -length / 2 + (length / perSide) * (i + 0.5)
    place(x, -depth / 2 - 0.34, x, 0)
    if (i * 2 + 1 < seats) place(x, depth / 2 + 0.34, x, 0)
  }
  if (seats > 2 && seats % 2) place(length / 2 + 0.38, 0, 0, 0)
  return group
}

/** Tables where the manager placed them on the floor plan; a zone without a saved plan gets rows. */
function placeTables(
  scene: THREE.Scene,
  plan: ZonePlan,
  kit: Kit,
  kind: ZoneKind,
  area: ZoneTables,
): TableSpot[] {
  const lite = !(kit.crystal instanceof THREE.MeshPhysicalMaterial)
  const placed = area.placed ?? []
  if (placed.length) {
    const [cx, cz] = ZONE_CORNER[kind]
    const at = placed.map((p) => [(p.x / 100) * PLAN_SIZE.w - cx, (p.y / 100) * PLAN_SIZE.d - cz])
    if (plan.outdoor) {
      // Gardens are drawn larger than the plan (GARDEN_SCALE), and so are the distances between
      // their tables; the tables themselves keep their real size.
      const spots = gardenSpots(
        at.map(([x, z]) => ({ x: x * K, z: z * K })),
        plan.seating,
      )
      return placed.map((p, i) => {
        const [w, d] = p.shape === 'RECT' ? [1.4, 0.8] : [1.1, 1.1]
        const group = table(kit, p.seats, lite, p.shape, w, d)
        const { x, z } = spots[i]
        group.position.set(x, 0, z)
        group.rotation.y = -THREE.MathUtils.degToRad(p.rotation)
        scene.add(group)
        return { code: p.code, seats: p.seats, x, z, w, d, turn: group.rotation.y }
      })
    }
    return placed.map((p, i) => {
      const w = (p.w / 100) * PLAN_SIZE.w
      const d = (p.h / 100) * PLAN_SIZE.d
      const group = table(kit, p.seats, lite, p.shape, w, d)
      const holder = new THREE.Group()
      holder.add(group)
      const [x, z] = at[i]
      holder.position.set(x, 0, z)
      // The plan turns clockwise on screen (y down); seen from above that is a negative y turn.
      holder.rotation.y = -THREE.MathUtils.degToRad(p.rotation)
      scene.add(holder)
      return { code: p.code, seats: p.seats, x, z, w, d, turn: holder.rotation.y }
    })
  }
  const tables = area.tables ?? 0
  const capacity = area.capacity ?? 0
  const seats = tables > 0 && capacity > 0 ? seatsPerTable(tables, capacity) : seatsPerTable(4, 16)
  const { x, z, w, d } = plan.seating
  const n = seats.length
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * w) / d))))
  const rows = Math.ceil(n / cols)
  return seats.map((count, i) => {
    const row = Math.floor(i / cols)
    const inRow = row === rows - 1 ? n - row * cols : cols
    const col = i % cols
    const round = count <= 4
    const tw = round ? 1.1 : 0.64 * Math.ceil(count / 2) + 0.3
    const td = round ? 1.1 : 0.95
    const group = table(kit, count, lite, round ? 'ROUND' : 'RECT', tw, td)
    group.position.set(x + (w / inRow) * (col + 0.5), 0, z + (d / rows) * (row + 0.5))
    scene.add(group)
    return { seats: count, x: group.position.x, z: group.position.z, w: tw, d: td, turn: 0 }
  })
}

// ---------------------------------------------------------------------------------------------
// Garden zones (A above, B below on the plan)

function floor(
  scene: THREE.Scene,
  kit: Kit,
  material: THREE.MeshStandardMaterial,
  w: number,
  d: number,
) {
  kit.floorRepeat(material, w, d)
  const f = mesh(new THREE.PlaneGeometry(w, d), material, w / 2, 0, d / 2, false)
  f.rotation.x = -Math.PI / 2
  scene.add(f)
}

/** Planter box with a stone cap, filled with shrubs and ferns, lit by bollards on its inner edge. */
function planter(
  scene: THREE.Scene,
  kit: Kit,
  leaves: LeafField,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  rand: () => number,
  lamps: THREE.Vector3[],
  inward: [number, number],
) {
  const along = Math.hypot(x2 - x1, z2 - z1)
  const horizontal = Math.abs(x2 - x1) > Math.abs(z2 - z1)
  const w = horizontal ? along : 0.75
  const d = horizontal ? 0.75 : along
  const cx = (x1 + x2) / 2
  const cz = (z1 + z2) / 2
  scene.add(box(w, 0.48, d, kit.planter, cx, 0.24, cz))
  // Stone rim as four strips around a recessed bed of soil. (A solid cap with the soil laid
  // flush on top flickered: two faces at the same height fight in the depth buffer.)
  const R = 0.1
  scene.add(box(w + 0.06, 0.04, R, kit.planterCap, cx, 0.5, cz - (d + 0.06 - R) / 2))
  scene.add(box(w + 0.06, 0.04, R, kit.planterCap, cx, 0.5, cz + (d + 0.06 - R) / 2))
  scene.add(box(R, 0.04, d + 0.06 - 2 * R, kit.planterCap, cx - (w + 0.06 - R) / 2, 0.5, cz))
  scene.add(box(R, 0.04, d + 0.06 - 2 * R, kit.planterCap, cx + (w + 0.06 - R) / 2, 0.5, cz))
  scene.add(box(w - 0.1, 0.03, d - 0.1, kit.soil, cx, 0.475, cz, false))
  const count = Math.max(2, Math.round(along / 0.6))
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count
    const px = x1 + (x2 - x1) * k + (horizontal ? 0 : (rand() - 0.5) * 0.25)
    const pz = z1 + (z2 - z1) * k + (horizontal ? (rand() - 0.5) * 0.25 : 0)
    if (rand() < 0.4) leaves.fern(new THREE.Vector3(px, 0.5, pz), 0.75 + rand() * 0.4, rand)
    else {
      const r = 0.28 + rand() * 0.18
      leaves.bush(new THREE.Vector3(px, 0.5, pz), new THREE.Vector3(r, r * 1.6, r), 55, rand)
    }
  }
  // Bollards with glowing caps along the inner edge.
  const posts = Math.max(1, Math.round(along / 1.7))
  for (let i = 0; i < posts; i++) {
    const k = (i + 0.5) / posts
    const px = x1 + (x2 - x1) * k + inward[0] * 0.5
    const pz = z1 + (z2 - z1) * k + inward[1] * 0.5
    scene.add(
      mesh(
        lathe(
          [
            [0, 0],
            [0.06, 0],
            [0.05, 0.02],
            [0.04, 0.02],
            [0.04, 0.42],
            [0.06, 0.44],
            [0.06, 0.5],
            [0, 0.5],
          ],
          16,
        ),
        kit.frame,
        px,
        0,
        pz,
      ),
    )
    scene.add(
      mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 16), kit.glow, px, 0.4, pz, false),
    )
    lamps.push(new THREE.Vector3(px, 0.55, pz))
  }
}

function tree(
  scene: THREE.Scene,
  kit: Kit,
  leaves: LeafField,
  x: number,
  z: number,
  size: number,
  rand: () => number,
) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 0, z),
    new THREE.Vector3(x + 0.1 * size, 1.2 * size, z - 0.05 * size),
    new THREE.Vector3(x - 0.1 * size, 2.4 * size, z + 0.1 * size),
    new THREE.Vector3(x, 3 * size, z),
  ])
  scene.add(mesh(new THREE.TubeGeometry(curve, 16, 0.14 * size, 10), kit.bark))
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2
    const end = new THREE.Vector3(
      x + Math.cos(a) * 1.1 * size,
      (2.6 + rand()) * size,
      z + Math.sin(a) * 1.1 * size,
    )
    const branch = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 2.1 * size, z), end])
    scene.add(mesh(new THREE.TubeGeometry(branch, 6, 0.05 * size, 6), kit.bark))
    leaves.bush(end, new THREE.Vector3(0.9 * size, 0.6 * size, 0.9 * size), 220, rand)
  }
  leaves.bush(
    new THREE.Vector3(x, 3.1 * size, z),
    new THREE.Vector3(1.1 * size, 0.7 * size, 1.1 * size),
    260,
    rand,
  )
}

/** Warm festoon lights hanging between two points. */
function festoon(scene: THREE.Scene, kit: Kit, a: THREE.Vector3, b: THREE.Vector3) {
  const points: THREE.Vector3[] = []
  const bulbs = 16
  const bulb = new THREE.SphereGeometry(0.04, 10, 8)
  for (let i = 0; i <= bulbs; i++) {
    const k = i / bulbs
    const p = new THREE.Vector3().lerpVectors(a, b, k)
    p.y -= Math.sin(Math.PI * k) * 0.5
    points.push(p)
    if (i > 0 && i < bulbs) {
      const m = mesh(bulb, kit.glow, p.x, p.y - 0.07, p.z, false)
      scene.add(m)
    }
  }
  scene.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x15100c }),
    ),
  )
}

/**
 * Framed glass door in local space: the opening spans x in [-width/2, width/2], the floor is
 * y 0, the wall plane is z 0 and +z is the side the guest stands on. Bronze jambs and head,
 * leaves with stiles, rails and a brushed kick plate, a frosted safety strip, tall brass pulls
 * on both faces and a threshold. `open` swings the right leaf toward +z by that many radians.
 */
function glassDoor(
  kit: Kit,
  width: number,
  height: number,
  opts: { leaves?: 1 | 2; open?: number; mat?: boolean },
) {
  const g = new THREE.Group()
  const n = opts.leaves ?? (width > 1.3 ? 2 : 1)
  const J = 0.07 // jamb width
  const clear = width - 2 * J
  const h = height - J - 0.01
  g.add(box(J, height, 0.16, kit.frame, -width / 2 + J / 2, height / 2, 0))
  g.add(box(J, height, 0.16, kit.frame, width / 2 - J / 2, height / 2, 0))
  g.add(box(width, J, 0.16, kit.frame, 0, height - J / 2, 0))
  g.add(box(width, 0.012, 0.22, kit.brushed, 0, 0.006, 0, false))
  if (opts.mat) g.add(box(Math.min(clear, 1.8), 0.012, 0.6, kit.doormat, 0, 0.012, 0.45, false))

  const lw = clear / n - 0.006
  for (let i = 0; i < n; i++) {
    // Each leaf hangs on its outer edge; `dir` points from the hinge toward the meeting edge.
    const dir = i === 0 ? 1 : -1
    const hinge = new THREE.Group()
    hinge.position.set(dir * -(clear / 2), 0.012, 0)
    if (opts.open && i === n - 1) hinge.rotation.y = dir * -opts.open
    const c = (dir * lw) / 2
    const S = 0.075 // stile width
    hinge.add(box(S, h, 0.05, kit.frame, dir * (S / 2), h / 2, 0))
    hinge.add(box(S, h, 0.05, kit.frame, dir * (lw - S / 2), h / 2, 0))
    hinge.add(box(lw, 0.1, 0.05, kit.frame, c, h - 0.05, 0))
    hinge.add(box(lw, 0.22, 0.05, kit.frame, c, 0.11, 0))
    for (const z of [-0.027, 0.027])
      hinge.add(box(lw - 0.02, 0.19, 0.004, kit.brushed, c, 0.11, z, false))
    hinge.add(box(lw - 2 * S, h - 0.32, 0.012, kit.glass, c, 0.22 + (h - 0.32) / 2, 0, false))
    hinge.add(box(lw - 2 * S, 0.07, 0.014, kit.frosted, c, 1.5, 0, false))
    // Pull bars on both faces near the meeting edge, on stand-offs.
    const px = dir * (lw - 0.14)
    for (const z of [-1, 1]) {
      const bar = mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 1.1, 14),
        kit.brass,
        px,
        1.08,
        z * 0.085,
      )
      hinge.add(bar)
      for (const y of [0.68, 1.48]) {
        const post = mesh(
          new THREE.CylinderGeometry(0.011, 0.011, 0.06, 10),
          kit.brass,
          px,
          y,
          z * 0.055,
          false,
        )
        post.rotation.x = Math.PI / 2
        hinge.add(post)
      }
    }
    // Pivot hinges top and bottom.
    for (const y of [0.04, h - 0.04])
      hinge.add(box(0.05, 0.03, 0.06, kit.brushed, dir * 0.03, y, 0, false))
    g.add(hinge)
  }
  return g
}

/** Walnut door on the back wall (kitchen, WC) with a casing and a brass lever, facing +z. */
function panelDoor(kit: Kit, x: number, z: number) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.add(box(0.9, 2.2, 0.045, kit.walnut, 0, 1.1, 0.12))
  // Two recessed panels drawn as raised mouldings.
  for (const [y, hgt] of [
    [0.6, 0.8],
    [1.6, 0.9],
  ])
    g.add(box(0.66, hgt, 0.012, kit.walnutMatte, 0, y, 0.148, false))
  g.add(box(0.07, 2.27, 0.06, kit.frame, -0.485, 1.135, 0.12))
  g.add(box(0.07, 2.27, 0.06, kit.frame, 0.485, 1.135, 0.12))
  g.add(box(1.04, 0.07, 0.06, kit.frame, 0, 2.235, 0.12))
  const rose = mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.012, 16),
    kit.brass,
    0.34,
    1.02,
    0.15,
    false,
  )
  rose.rotation.x = Math.PI / 2
  g.add(rose)
  g.add(box(0.13, 0.018, 0.018, kit.brass, 0.29, 1.02, 0.185, false))
  g.add(box(0.012, 0.012, 0.04, kit.brass, 0.34, 1.02, 0.17, false))
  // Kick plate.
  g.add(box(0.86, 0.16, 0.004, kit.brushed, 0, 0.09, 0.145, false))
  return g
}

/**
 * The corridor between garden A and the kitchen, behind the hall's back-left corner (hall
 * coordinates, z < 0): glass double doors out to the garden on its left wall, the wall turning
 * into the hall through the rounded corner, a potted palm, a clerestory window at the far end,
 * and on the right, behind a back door left ajar, the wash-up with its sink and shelves.
 */
function corridor(
  scene: THREE.Scene,
  kit: Kit,
  H: number,
  lamps: THREE.Vector3[],
  leaves: LeafField,
) {
  const end = -4.9 // far wall
  const door = { z1: -3.73, z2: -1.93 } // doors to garden A, from the plan
  const R = 1.6 // rounded corner: centre (0, 0.67), from (1.6, 0.67) to (0, 2.27)

  // Floor and ceiling, with the floor tiles at the hall's scale.
  const f = mesh(new THREE.PlaneGeometry(4.7, -end), kit.stone, 1.4 + 2.35, 0, end / 2, false)
  const uv = f.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (uv.getX(i) * 4.7) / 23, (uv.getY(i) * -end) / 10.6)
  f.rotation.x = -Math.PI / 2
  scene.add(f)
  const ceil = mesh(new THREE.PlaneGeometry(5, -end + 0.2), kit.ceiling, 3.8, H, end / 2, false)
  ceil.rotation.x = Math.PI / 2
  scene.add(ceil)

  // Left wall with the garden doors, down to the rounded corner.
  const len1 = door.z1 - end
  scene.add(box(0.2, H, len1, kit.wall, 1.5, H / 2, end + len1 / 2))
  const len2 = 0.67 - door.z2
  scene.add(box(0.2, H, len2, kit.wall, 1.5, H / 2, door.z2 + len2 / 2))
  scene.add(
    box(0.2, H - 2.5, door.z2 - door.z1, kit.wall, 1.5, (H + 2.5) / 2, (door.z1 + door.z2) / 2),
  )
  const out = glassDoor(kit, door.z2 - door.z1, 2.5, { mat: true })
  out.rotation.y = Math.PI / 2
  out.position.set(1.5, 0, (door.z1 + door.z2) / 2)
  scene.add(out)
  for (const r of [R - 0.1, R + 0.1]) {
    const curve = mesh(
      new THREE.CylinderGeometry(r, r, H, 40, 1, true, 0, Math.PI / 2),
      kit.wallTwoSided,
      0,
      H / 2,
      0.67,
    )
    scene.add(curve)
  }
  scene.add(
    mesh(
      new THREE.RingGeometry(R - 0.1, R + 0.1, 40, 1, 0, Math.PI / 2)
        .rotateX(-Math.PI / 2)
        .rotateY(-Math.PI / 2),
      kit.wallTwoSided,
      0,
      H,
      0.67,
      false,
    ),
  )
  // Walnut base band along the left wall, as in the hall.
  scene.add(box(0.03, 0.9, len1, kit.walnutMatte, 1.615, 0.45, end + len1 / 2, false))
  scene.add(box(0.03, 0.9, len2, kit.walnutMatte, 1.615, 0.45, door.z2 + len2 / 2, false))

  // Far wall with a clerestory window.
  scene.add(box(4.9, 2.1, 0.2, kit.wall, 3.85, 1.05, end - 0.1))
  scene.add(box(4.9, H - 2.9, 0.2, kit.wall, 3.85, (H + 2.9) / 2, end - 0.1))
  scene.add(box(0.8, 0.8, 0.2, kit.wall, 1.8, 2.5, end - 0.1))
  scene.add(box(1.7, 0.8, 0.2, kit.wall, 5.45, 2.5, end - 0.1))
  scene.add(box(2.4, 0.74, 0.02, kit.glass, 3.4, 2.5, end - 0.1, false))
  for (const x of [2.2, 3.4, 4.6])
    scene.add(box(0.05, 0.8, 0.1, kit.frame, x, 2.5, end - 0.1, false))
  for (const y of [2.1, 2.9]) scene.add(box(2.45, 0.05, 0.12, kit.frame, 3.4, y, end - 0.1, false))

  // Right wall, clad in walnut slats like the hall, to the kitchen side.
  scene.add(box(0.2, H, -end, kit.wall, 4.8, H / 2, end / 2))
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, H - 0.4, 0.05), kit.walnut, 48)
  let k = 0
  for (let z = end + 0.25; z < -0.3 && k < 48; z += 0.1)
    slats.setMatrixAt(k++, new THREE.Matrix4().makeTranslation(4.68, H / 2, z))
  slats.count = k
  slats.castShadow = slats.receiveShadow = true
  scene.add(slats)

  // Potted palm where the corridor meets the hall, as on the plan.
  scene.add(
    mesh(
      lathe(
        [
          [0, 0],
          [0.2, 0],
          [0.26, 0.48],
          [0.24, 0.5],
          [0, 0.5],
        ],
        24,
      ),
      kit.planter,
      2.4,
      0,
      0.75,
    ),
  )
  leaves.fern(new THREE.Vector3(2.4, 0.48, 0.75), 1.2, random(53))

  // Downlights and a wall sconce by the garden doors.
  for (const z of [-3.9, -2.2, -0.6])
    scene.add(
      mesh(new THREE.CircleGeometry(0.08, 16), kit.glow, 3.1, H - 0.01, z, false).rotateX(
        Math.PI / 2,
      ),
    )
  scene.add(box(0.06, 0.3, 0.14, kit.brass, 1.64, 2.1, door.z1 - 0.4, false))
  scene.add(box(0.04, 0.24, 0.1, kit.glow, 1.66, 2.1, door.z1 - 0.4, false))
  lamps.unshift(new THREE.Vector3(3.1, 2.7, -2.4))

  // Wash-up behind the back door (x 4.9 to 6.1): sink, mirror, shelves.
  scene.add(box(0.2, H, -end, kit.wall, 6.25, H / 2, end / 2))
  scene.add(mesh(new RoundedBoxGeometry(1, 0.82, 0.5, 2, 0.02), kit.walnut, 5.5, 0.41, end + 0.3))
  scene.add(box(1.02, 0.04, 0.52, kit.steel, 5.5, 0.84, end + 0.3))
  const basin = mesh(
    new THREE.CylinderGeometry(0.2, 0.17, 0.05, 24),
    kit.frame,
    5.5,
    0.84,
    end + 0.3,
    false,
  )
  scene.add(basin)
  scene.add(
    mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 10), kit.steel, 5.5, 1.0, end + 0.1, false),
  )
  scene.add(box(0.03, 0.03, 0.18, kit.steel, 5.5, 1.14, end + 0.18, false))
  scene.add(box(0.7, 0.8, 0.02, kit.glass, 5.5, 1.6, end + 0.02, false))
  scene.add(box(0.76, 0.86, 0.015, kit.brass, 5.5, 1.6, end + 0.01, false))
  for (const y of [0.4, 1.0, 1.6]) scene.add(box(0.35, 0.03, 1.4, kit.steel, 5.95, y, -2.6, false))
  for (const z of [-3.3, -1.9]) scene.add(box(0.03, 1.7, 0.03, kit.steel, 5.8, 0.85, z, false))
  scene.add(
    mesh(new THREE.CircleGeometry(0.08, 16), kit.glow, 5.5, H - 0.01, -2.4, false).rotateX(
      Math.PI / 2,
    ),
  )
  // The back door, a walnut leaf on its hinge, left ajar into the wash-up.
  const hinge = new THREE.Group()
  hinge.position.set(5.05, 0, -0.08)
  hinge.rotation.y = 1.0
  hinge.add(box(0.9, 2.18, 0.045, kit.walnut, 0.45, 1.1, 0))
  hinge.add(box(0.86, 0.16, 0.004, kit.brushed, 0.45, 0.09, 0.025, false))
  for (const z of [-0.035, 0.035])
    hinge.add(box(0.13, 0.018, 0.018, kit.brass, 0.75, 1.02, z, false))
  scene.add(hinge)
  scene.add(box(0.06, 2.24, 0.32, kit.frame, 5.05, 1.12, -0.15))
  scene.add(box(0.06, 2.24, 0.32, kit.frame, 5.95, 1.12, -0.15))
  scene.add(box(0.96, 0.06, 0.32, kit.frame, 5.5, 2.21, -0.15))
}

/** Hall wall seen from a garden, with glass double doors and the hall's glow behind them. */
function hallWall(
  scene: THREE.Scene,
  kit: Kit,
  x: number,
  d: number,
  door: { z1: number; z2: number },
  lamps: THREE.Vector3[],
) {
  const H = 3.3
  scene.add(box(0.3, H, door.z1, kit.plaster, x, H / 2, door.z1 / 2))
  scene.add(box(0.3, H, d - door.z2, kit.plaster, x, H / 2, (d + door.z2) / 2))
  scene.add(
    box(0.3, H - 2.55, door.z2 - door.z1, kit.plaster, x, (H + 2.55) / 2, (door.z1 + door.z2) / 2),
  )
  // Double glass door, one leaf left ajar toward the garden.
  const entry = glassDoor(kit, door.z2 - door.z1, 2.55, { open: 0.45, mat: true })
  entry.rotation.y = -Math.PI / 2
  entry.position.set(x, 0, (door.z1 + door.z2) / 2)
  scene.add(entry)
  scene.add(
    box(0.05, 2.5, door.z2 - door.z1, kit.softGlow, x + 0.9, 1.27, (door.z1 + door.z2) / 2, false),
  )
  for (const z of [door.z1 - 0.45, door.z2 + 0.45]) {
    scene.add(
      mesh(
        lathe(
          [
            [0, 0],
            [0.09, 0.02],
            [0.1, 0.25],
            [0, 0.27],
          ],
          16,
        ),
        kit.brass,
        x - 0.2,
        2.05,
        z,
        false,
      ),
    )
    scene.add(
      mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 16), kit.glow, x - 0.2, 2.18, z, false),
    )
    lamps.push(new THREE.Vector3(x - 0.6, 2.2, z))
  }
  // Walnut cladding band at the base of the wall.
  // It stops at the door frame so it never runs across the opening.
  scene.add(box(0.05, 0.9, door.z1, kit.walnutMatte, x - 0.17, 0.45, door.z1 / 2, false))
  scene.add(box(0.05, 0.9, d - door.z2, kit.walnutMatte, x - 0.17, 0.45, (d + door.z2) / 2, false))
}

function buildGarden(
  scene: THREE.Scene,
  plan: ZonePlan,
  kit: Kit,
  kind: ZoneKind,
  lamps: THREE.Vector3[],
  leaves: LeafField,
) {
  const { w, d } = plan.floor
  const rand = random(kind === 'gardenA' ? 11 : 29)
  floor(scene, kit, kit.stoneOut, w, d)

  // Positions from the plan, scaled with the garden (see GARDEN_SCALE).
  const door =
    kind === 'gardenA' ? { z1: 0.6 * K, z2: 0.6 * K + 1.8 } : { z1: 4.6 * K, z2: 4.6 * K + 1.6 }
  const corner = 1.6 * K
  // Garden A's wall stops where the rounded corner begins.
  hallWall(scene, kit, w + 0.15, kind === 'gardenA' ? d - corner : d, door, lamps)
  if (kind === 'gardenA') {
    const curve = mesh(
      // The rounded corner of the plan: a quarter circle from the hall wall to the bottom edge,
      // bulging outward, so the garden floor stays inside it.
      new THREE.CylinderGeometry(corner, corner, 3.3, 32, 1, true, 0, Math.PI / 2),
      kit.plasterTwoSided,
      w + 0.15 - corner,
      1.65,
      d - corner,
    )
    scene.add(curve)
    // Potted palm by the door, as on the plan.
    scene.add(
      mesh(
        lathe(
          [
            [0, 0],
            [0.22, 0],
            [0.28, 0.5],
            [0.26, 0.52],
            [0, 0.52],
          ],
          24,
        ),
        kit.planter,
        w - 0.7,
        0,
        door.z2 + 1.3,
      ),
    )
    leaves.fern(new THREE.Vector3(w - 0.7, 0.5, door.z2 + 1.3), 1.3, rand)
    planter(scene, kit, leaves, 0.4, 0.4, w - 0.6, 0.4, rand, lamps, [0, 1])
    planter(scene, kit, leaves, 0.4, 1, 0.4, d - 0.4, rand, lamps, [1, 0])
    planter(scene, kit, leaves, 1.2, d - 0.4, 3.8 * K, d - 0.4, rand, lamps, [0, -1])
    planter(scene, kit, leaves, 5.4 * K, d - 0.4, w - corner - 0.3, d - 0.4, rand, lamps, [0, -1])
    tree(scene, kit, leaves, -0.5, -0.5, 1, rand)
    tree(scene, kit, leaves, 7.8 * K, -0.9, 0.9, rand)
    festoon(scene, kit, new THREE.Vector3(0.6, 3, 0.6), new THREE.Vector3(w - 0.4, 3, d - corner))
    festoon(scene, kit, new THREE.Vector3(0.6, 3, d - 0.8), new THREE.Vector3(w - 0.4, 3, 0.6))
  } else {
    planter(scene, kit, leaves, 0.9, 0.4, 3.9 * K, 0.4, rand, lamps, [0, 1])
    planter(scene, kit, leaves, 5.6 * K, 0.4, w - 0.6, 0.4, rand, lamps, [0, 1])
    planter(scene, kit, leaves, 0.4, 1, 0.4, d - 0.4, rand, lamps, [1, 0])
    planter(scene, kit, leaves, 0.9, d - 0.4, w - 0.4, d - 0.4, rand, lamps, [0, -1])
    for (let i = 0; i < 3; i++)
      scene.add(
        mesh(
          new RoundedBoxGeometry(1.2, 0.05, 0.4, 2, 0.02),
          kit.stepping,
          4.75 * K,
          0.02,
          -0.95 + i * 0.5,
        ),
      )
    tree(scene, kit, leaves, -0.7, -0.5, 0.8, rand)
    tree(scene, kit, leaves, -1, d - 2.4, 0.7, rand)
    festoon(scene, kit, new THREE.Vector3(0.6, 3, 1), new THREE.Vector3(w - 0.4, 3, 1))
    festoon(scene, kit, new THREE.Vector3(0.6, 3, d - 1), new THREE.Vector3(w - 0.4, 3, d - 1))
  }
}

// ---------------------------------------------------------------------------------------------
// Indoor hall (C)

/**
 * The open kitchen behind the hall's pass (hall coordinates, x 6.25..14.2, z -4.1..0): white tiled
 * walls, a light floor, a steel cooking line with a hood on the back wall, a prep island and bright
 * cool-white ceiling panels, so guests see a clean working kitchen through the pass.
 */
function kitchen(scene: THREE.Scene, kit: Kit, H: number) {
  const x1 = 6.3
  const x2 = 14.15
  const back = -4.05
  const cx = (x1 + x2) / 2
  const w = x2 - x1
  const tile = new THREE.MeshStandardMaterial({ color: 0xeeebe4, roughness: 0.35 })
  const floorTile = new THREE.MeshStandardMaterial({ color: 0xc9c5bd, roughness: 0.55 })
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.75, roughness: 0.3 })
  const panel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf4f7ff,
    emissiveIntensity: 0.7,
  })
  // Room shell.
  const f = mesh(new THREE.PlaneGeometry(w, -back), floorTile, cx, 0.002, back / 2, false)
  f.rotation.x = -Math.PI / 2
  scene.add(f)
  const c = mesh(new THREE.PlaneGeometry(w, -back), tile, cx, H, back / 2, false)
  c.rotation.x = Math.PI / 2
  scene.add(c)
  // Closed roof over the kitchen, matching the service block around it, so no light shows from
  // above and the kitchen is only seen through the pass.
  scene.add(box(w + 0.3, 0.3, -back + 0.15, kit.plaster, cx, H + 0.15, back / 2 - 0.05, false))
  scene.add(box(w + 0.6, 0.3, -back + 0.45, kit.frame, cx, H + 0.35, back / 2 - 0.05, false))
  scene.add(box(w, H, 0.1, tile, cx, H / 2, back - 0.05, false))
  scene.add(box(0.06, H, -back - 0.3, tile, x1 - 0.02, H / 2, (back - 0.3) / 2, false))
  scene.add(box(0.1, H, -back - 0.3, tile, x2 + 0.05, H / 2, (back - 0.3) / 2, false))

  // Cooking line on the back wall: steel base units, worktop, cooktops and a hood.
  const lineZ = back + 0.38
  scene.add(box(w - 0.3, 0.86, 0.7, steel, cx, 0.43, lineZ))
  scene.add(box(w - 0.26, 0.04, 0.74, steel, cx, 0.88, lineZ))
  for (let x = x1 + 0.6; x < x2 - 0.5; x += 0.75) {
    scene.add(box(0.7, 0.02, 0.012, kit.frame, x + 0.35, 0.6, lineZ + 0.355, false))
    scene.add(box(0.012, 0.8, 0.012, kit.frame, x, 0.44, lineZ + 0.355, false))
  }
  const hob = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.4 })
  for (const x of [cx - 1.6, cx - 0.6, cx + 0.4]) {
    scene.add(box(0.8, 0.02, 0.6, hob, x, 0.91, lineZ, false))
    for (const [dx, dz] of [
      [-0.2, -0.15],
      [0.2, -0.15],
      [-0.2, 0.15],
      [0.2, 0.15],
    ])
      scene.add(
        mesh(
          new THREE.TorusGeometry(0.08, 0.008, 6, 20),
          kit.frame,
          x + dx,
          0.925,
          lineZ + dz,
        ).rotateX(Math.PI / 2),
      )
  }
  // Pots on the hobs.
  for (const [x, r, h] of [
    [cx - 1.8, 0.14, 0.26],
    [cx - 0.4, 0.17, 0.2],
    [cx + 0.6, 0.12, 0.14],
  ])
    scene.add(mesh(new THREE.CylinderGeometry(r, r * 0.95, h, 24), steel, x, 0.92 + h / 2, lineZ))
  const hood = mesh(
    new RoundedBoxGeometry(3.6, 0.55, 0.95, 2, 0.03),
    steel,
    cx - 0.6,
    2.35,
    back + 0.5,
  )
  scene.add(hood)
  scene.add(box(3.4, 0.02, 0.8, panel, cx - 0.6, 2.065, back + 0.5, false))
  // Open steel shelves on the rest of the back wall.
  for (const y of [1.55, 1.95])
    scene.add(box(2, 0.03, 0.35, steel, x2 - 1.25, y, back + 0.2, false))
  for (let i = 0; i < 6; i++)
    scene.add(
      mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20),
        kit.porcelain,
        x2 - 2.05 + i * 0.32,
        1.58 + (i % 2) * 0.03,
        back + 0.2,
        false,
      ),
    )

  // Prep island in the middle: steel top, undershelf, legs.
  const iz = back / 2 - 0.2
  scene.add(box(4.2, 0.05, 0.9, steel, cx, 0.9, iz))
  scene.add(box(4.0, 0.03, 0.8, steel, cx, 0.2, iz, false))
  for (const dx of [-2, 2])
    for (const dz of [-0.4, 0.4])
      scene.add(
        mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.88, 8), steel, cx + dx, 0.44, iz + dz),
      )
  scene.add(box(0.5, 0.03, 0.35, kit.walnutMatte, cx - 1, 0.94, iz, false))
  for (const x of [cx + 0.4, cx + 1.1])
    scene.add(mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.09, 24), steel, x, 0.97, iz))

  // Bright, even kitchen light: ceiling panels and two lamps.
  for (const x of [cx - 2.2, cx, cx + 2.2])
    for (const z of [back * 0.3, back * 0.72]) {
      // Facing down only, so the dollhouse view from above does not show them through the roof.
      const p = mesh(new THREE.PlaneGeometry(1.1, 0.5), panel, x, H - 0.01, z, false)
      p.rotation.x = Math.PI / 2
      scene.add(p)
    }
  for (const x of [cx - 2, cx + 2]) {
    const light = new THREE.PointLight(0xfff4e6, 9, 9, 1.4)
    light.position.set(x, H - 0.35, back / 2)
    scene.add(light)
  }
}

function buildHall(
  scene: THREE.Scene,
  plan: ZonePlan,
  kit: Kit,
  lamps: THREE.Vector3[],
  leaves: LeafField,
) {
  const { w, d } = plan.floor
  const H = 3.4
  floor(scene, kit, kit.stone, w, d)
  const ceiling = mesh(new THREE.PlaneGeometry(w, d), kit.ceiling, w / 2, H, d / 2, false)
  ceiling.rotation.x = Math.PI / 2
  scene.add(ceiling)

  // Back wall: walnut slat cladding, kitchen pass in the middle, WC block on the right.
  // Left of the kitchen pass the back wall opens onto the corridor to garden A; then comes the
  // back door to the wash-up beside the kitchen.
  scene.add(box(0.35, H, 0.3, kit.wall, 4.875, H / 2, -0.15))
  scene.add(box(0.25, H, 0.3, kit.wall, 6.075, H / 2, -0.15))
  scene.add(box(0.9, H - 2.2, 0.3, kit.wall, 5.5, (H + 2.2) / 2, -0.15))
  corridor(scene, kit, H, lamps, leaves)
  scene.add(box(w - 14.2, H, 0.3, kit.wall, (14.2 + w) / 2, H / 2, -0.15))
  // Slim header over the kitchen pass, so the open kitchen behind it shows from the dining room.
  scene.add(box(8, 0.55, 0.3, kit.wall, 10.2, H - 0.275, -0.15))
  const slat = new THREE.BoxGeometry(0.05, H - 0.4, 0.04)
  const slats = new THREE.InstancedMesh(slat, kit.walnut, 120)
  let k = 0
  for (let x = 14.3; x < 16.9 && k < 120; x += 0.1)
    slats.setMatrixAt(k++, new THREE.Matrix4().makeTranslation(x, H / 2, 0.02))
  slats.count = k
  slats.castShadow = slats.receiveShadow = true
  scene.add(slats)
  scene.add(mesh(new RoundedBoxGeometry(8, 1.05, 0.6, 2, 0.02), kit.steel, 10.2, 0.525, 0.05))
  scene.add(mesh(new RoundedBoxGeometry(8.1, 0.05, 0.8, 2, 0.015), kit.walnut, 10.2, 1.08, 0.1))
  kitchen(scene, kit, H)
  for (let i = 0; i < 5; i++) {
    scene.add(
      mesh(
        lathe(
          [
            [0, 0.25],
            [0.16, 0.05],
            [0.18, 0],
            [0, 0.0],
          ],
          20,
        ),
        kit.brass,
        7 + i * 1.6,
        2.05,
        0.1,
        false,
      ),
    )
    // Drop rod up to the header over the pass.
    scene.add(
      mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.57, 4), kit.frame, 7 + i * 1.6, 2.58, 0.1),
    )
    scene.add(
      mesh(new THREE.CircleGeometry(0.15, 20), kit.glow, 7 + i * 1.6, 2.05, 0.1, false).rotateX(
        Math.PI / 2,
      ),
    )
  }
  lamps.push(new THREE.Vector3(10.2, 2.3, 0.8))
  scene.add(box(0.2, H, 2.2, kit.wall, 17, H / 2, 1.1))
  scene.add(box(w - 17, H, 0.2, kit.wall, (17 + w) / 2, H / 2, 2.2))
  for (const x of [18.2, 20, 21.8]) scene.add(panelDoor(kit, x, 2.2))

  // Left wall toward the gardens with the side door to the lower garden.
  // It starts after the rounded corner that the corridor wall turns through.
  scene.add(box(0.3, H, 7.6 - 2.27, kit.wall, -0.15, H / 2, (7.6 + 2.27) / 2))
  scene.add(box(0.3, H, d - 9.4, kit.wall, -0.15, H / 2, (9.4 + d) / 2))
  scene.add(box(0.3, 0.9, 1.8, kit.wall, -0.15, H - 0.45, 8.5))
  const side = glassDoor(kit, 1.8, 2.5, {})
  side.rotation.y = Math.PI / 2
  side.position.set(-0.15, 0, 8.5)
  scene.add(side)
  // A framed crab-red panel with a gold crown line: the brand on the long wall.
  scene.add(box(0.04, 1.4, 2.6, kit.velvet, 0.03, 1.75, 3.8, false))
  scene.add(box(0.05, 1.5, 0.04, kit.brass, 0.04, 1.75, 2.48, false))
  scene.add(box(0.05, 1.5, 0.04, kit.brass, 0.04, 1.75, 5.12, false))
  scene.add(box(0.05, 0.04, 2.68, kit.brass, 0.04, 2.48, 3.8, false))
  scene.add(box(0.05, 0.04, 2.68, kit.brass, 0.04, 1.02, 3.8, false))

  // Glass facades: a run of panes with slim dark mullions, placed on a wall.
  const glassRun = (x1: number, x2: number) => {
    const run = new THREE.Group()
    for (let x = x1; x < x2 - 0.1; x += 1.8) {
      const pane = Math.min(1.8, x2 - x)
      run.add(
        box(pane - 0.08, H - 0.5, 0.03, kit.glass, x + pane / 2, (H - 0.5) / 2 + 0.25, 0, false),
      )
      run.add(box(0.08, H - 0.01, 0.14, kit.frame, x, (H - 0.01) / 2, 0))
    }
    run.add(box(0.08, H - 0.01, 0.14, kit.frame, x2, (H - 0.01) / 2, 0))
    run.add(box(x2 - x1, 0.25, 0.3, kit.wall, (x1 + x2) / 2, 0.125, 0))
    run.add(box(x2 - x1, 0.25, 0.3, kit.wall, (x1 + x2) / 2, H - 0.125, 0))
    scene.add(run)
    return run
  }
  const front = d + 0.15
  glassRun(0, 8.7).position.z = front
  glassRun(14.9, w).position.z = front
  const right = glassRun(0, d)
  right.rotation.y = -Math.PI / 2
  right.position.x = w + 0.15
  // Main doors with brass pulls.
  scene.add(box(2.5, 0.9, 0.3, kit.wall, 9.95, H - 0.45, front))
  const main = glassDoor(kit, 2.2, 2.5, { mat: true })
  main.rotation.y = Math.PI
  main.position.set(9.95, 0, front)
  scene.add(main)
  // Brass columns stand 2 cm proud of the wall tops so their caps never share a plane (flicker).
  scene.add(box(0.3, H + 0.02, 0.3, kit.brass, 8.7, (H + 0.02) / 2, front))
  scene.add(box(0.3, H + 0.02, 0.3, kit.brass, 11.2, (H + 0.02) / 2, front))
  const outside = random(7)
  planter(scene, kit, leaves, 0.4, d + 1, 8.3, d + 1, outside, [], [0, -1])
  planter(scene, kit, leaves, 15.4, d + 1, w - 0.4, d + 1, outside, [], [0, -1])

  // Reception booth: glass walls, walnut desk with brass band, two screens, red brand panel.
  // Solid front wall behind the booth, closing the facade between the main doors and the glass run,
  // and a glass side toward the hall so the booth is enclosed on every side.
  scene.add(box(3.7, H, 0.3, kit.wall, 13.05, H / 2, front))
  scene.add(box(3.7, 0.25, 0.32, kit.walnutMatte, 13.05, 0.125, front, false))
  scene.add(box(0.03, 2.6, 2.1, kit.glass, 14.88, 1.3, d - 1.05, false))
  scene.add(box(0.06, 2.6, 0.06, kit.frame, 14.88, 1.3, d - 2.08, false))
  scene.add(box(0.03, 2.6, 2.1, kit.glass, 11.2, 1.3, d - 1.05, false))
  scene.add(box(3.7, 2.6, 0.03, kit.glass, 13.05, 1.3, d - 2.1, false))
  scene.add(box(3.7, 0.08, 2.1, kit.walnutMatte, 13.05, 2.64, d - 1.05))
  scene.add(mesh(new RoundedBoxGeometry(3, 1, 0.6, 2, 0.03), kit.walnut, 13.2, 0.5, d - 0.75))
  scene.add(box(3.02, 0.04, 0.62, kit.brass, 13.2, 0.85, d - 0.75, false))
  for (const x of [12.6, 13.6]) {
    scene.add(box(0.55, 0.34, 0.03, kit.screen, x, 1.27, d - 0.8, false))
    scene.add(box(0.05, 0.22, 0.05, kit.steel, x, 1.08, d - 0.78, false))
  }
  scene.add(box(1.6, 0.9, 0.04, kit.velvet, 13.1, 1.8, d - 0.12, false))
  scene.add(box(1.4, 0.03, 0.05, kit.brass, 13.1, 1.8, d - 0.14, false))
  scene.add(
    mesh(
      lathe(
        [
          [0, 0],
          [0.12, 0],
          [0.15, 0.3],
          [0, 0.3],
        ],
        20,
      ),
      kit.planter,
      14.4,
      1.0,
      d - 0.7,
    ),
  )
  leaves.fern(new THREE.Vector3(14.4, 1.28, d - 0.7), 0.5, outside)
  lamps.push(new THREE.Vector3(13.05, 2.3, d - 1.2))

  // Lighting: recessed downlights and brass pendants over the tables, sconces on the walls.
  const { seating } = plan
  for (let x = 1.5; x < w - 0.5; x += 2.8)
    for (let z = 1.5; z < d - 0.5; z += 2.6) {
      const disk = mesh(new THREE.CircleGeometry(0.07, 16), kit.glow, x, H - 0.005, z, false)
      disk.rotation.x = Math.PI / 2
      scene.add(disk)
    }
  for (let x = seating.x + 1.6; x < seating.x + seating.w; x += 3.4)
    for (let z = seating.z + 1.2; z < seating.z + seating.d; z += 3) {
      scene.add(
        mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), kit.frame, x, H - 0.5, z, false),
      )
      scene.add(
        mesh(
          lathe(
            [
              [0.02, 0.3],
              [0.1, 0.27],
              [0.24, 0.12],
              [0.3, 0],
              [0.29, 0],
              [0.23, 0.11],
              [0.09, 0.26],
              [0.02, 0.29],
            ],
            32,
          ),
          kit.brass,
          x,
          H - 1.3,
          z,
          false,
        ),
      )
      scene.add(mesh(new THREE.SphereGeometry(0.07, 16, 10), kit.glow, x, H - 1.26, z, false))
      lamps.push(new THREE.Vector3(x, H - 1.45, z))
    }
  for (let x = 1.4; x < 6; x += 2.2) {
    scene.add(
      mesh(
        lathe(
          [
            [0, 0],
            [0.08, 0.02],
            [0.09, 0.28],
            [0, 0.3],
          ],
          16,
        ),
        kit.brass,
        x,
        2.1,
        0.12,
        false,
      ),
    )
    scene.add(
      mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 16), kit.glow, x, 2.24, 0.12, false),
    )
  }
}

/**
 * Merges the zone's many small static meshes into one mesh per material, so a frame costs a few
 * hundred draw calls instead of thousands. Instanced, transparent, mirrored and multi-material
 * meshes, and anything in `keep` (shown or hidden by day and night), are left as they are.
 */
function mergeStatic(scene: THREE.Scene, keep: Set<THREE.Object3D>) {
  scene.updateMatrixWorld(true)
  const groups = new Map<string, THREE.Mesh[]>()
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || keep.has(o)) return
    const m = o.material
    if (Array.isArray(m) || m.transparent || (m as THREE.MeshPhysicalMaterial).transmission > 0)
      return
    if (!o.visible || o.matrixWorld.determinant() < 0 || o.geometry.morphAttributes.position) return
    const g = o.geometry
    const shape = Object.keys(g.attributes).sort().join(',') + (g.index ? ':i' : ':n')
    const key = `${m.uuid}|${o.castShadow}|${o.receiveShadow}|${o.renderOrder}|${shape}`
    const list = groups.get(key)
    if (list) list.push(o)
    else groups.set(key, [o])
  })
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const merged = mergeGeometries(
      list.map((o) => o.geometry.clone().applyMatrix4(o.matrixWorld)),
      false,
    )
    if (!merged) continue
    const first = list[0]
    const mesh = new THREE.Mesh(merged, first.material)
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    mesh.renderOrder = first.renderOrder
    list.forEach((o) => o.removeFromParent())
    scene.add(mesh)
  }
}

function addLights(scene: THREE.Scene, plan: ZonePlan, spots: THREE.Vector3[], lite: boolean) {
  const hemi = new THREE.HemisphereLight(0x1e2c40, 0x1d140c, 0.4)
  scene.add(hemi)
  const points: THREE.PointLight[] = []
  const key = new THREE.DirectionalLight(
    plan.outdoor ? 0x8fa6c8 : 0xffd2a0,
    plan.outdoor ? 0.6 : 0.5,
  )
  const { x, z, w, d } = plan.floor
  key.position.set(x + w * 0.25, 14, z - d * 0.35)
  key.target.position.set(x + w / 2, 0, z + d / 2)
  key.castShadow = true
  key.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048)
  key.shadow.radius = 4
  const half = Math.max(w, d) * 0.75
  Object.assign(key.shadow.camera, { left: -half, right: half, top: half, bottom: -half, far: 40 })
  key.shadow.bias = -0.0003
  key.shadow.normalBias = 0.02
  scene.add(key, key.target)
  // Warm point lights spread over the lamp spots; WebGL keeps the count small.
  const max = lite ? 6 : 10
  const step = Math.max(1, Math.ceil(spots.length / max))
  spots
    .filter((_, i) => i % step === 0)
    .forEach((p, i) => {
      const light = new THREE.PointLight(
        PALETTE.warm,
        plan.outdoor ? 4 : 8,
        plan.outdoor ? 7 : 9,
        1.6,
      )
      light.userData.night = light.intensity
      points.push(light)
      light.position.copy(p)
      // Two of the lamps cast soft shadows on desktop for depth under the tables.
      if (!lite && i < 2) {
        light.castShadow = true
        light.shadow.mapSize.set(512, 512)
        light.shadow.radius = 6
        light.shadow.bias = -0.002
      }
      scene.add(light)
    })
  // Indoors the lamps sit over the tables, so the room's edges and corners fall dark: a coarse grid
  // of soft, wide fill lights under the ceiling (no shadows) lifts them without washing out the
  // lamps' warm pools. Phones get one row.
  if (!plan.outdoor) {
    const cols = [1 / 6, 1 / 2, 5 / 6]
    const rows = lite ? [1 / 2] : [1 / 4, 3 / 4]
    for (const fx of cols)
      for (const fz of rows) {
        const fill = new THREE.PointLight(PALETTE.warm, lite ? 4 : 3, 12, 1.1)
        fill.position.set(x + w * fx, 2.9, z + d * fz)
        fill.userData.night = fill.intensity
        points.push(fill)
        scene.add(fill)
      }
  }
  return { hemi, key, points }
}

// ---------------------------------------------------------------------------------------------
// Surroundings: the rest of the plot and the street, so no view ends in empty space.

function starField() {
  const rand = random(101)
  const points: number[] = []
  for (let i = 0; i < 900; i++) {
    const u = rand() * Math.PI * 2
    const v = Math.acos(rand() * 0.9)
    points.push(Math.sin(v) * Math.cos(u) * 180, Math.cos(v) * 180, Math.sin(v) * Math.sin(u) * 180)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0xfff6e0, size: 0.6, sizeAttenuation: true, fog: false }),
  )
}

/** A neighbouring building: plain facade with rows of windows (lit at night). */
function building(
  scene: THREE.Scene,
  kit: Kit,
  x: number,
  z: number,
  w: number,
  d: number,
  floors: number,
  rand: () => number,
  facesZ: number,
) {
  const h = floors * 3.2
  scene.add(box(w, h, d, rand() < 0.5 ? kit.facade : kit.facadeDark, x, h / 2, z, false))
  // Windows on the face that looks at the restaurant.
  const faceZ = z + (facesZ * d) / 2 + facesZ * 0.02
  for (let f = 0; f < floors; f++)
    for (let wx = -w / 2 + 1; wx < w / 2 - 0.6; wx += 1.6) {
      const lit = rand() < 0.6
      scene.add(
        box(
          0.9,
          1.3,
          0.04,
          lit ? kit.windows : kit.frame,
          x + wx + 0.3,
          f * 3.2 + 1.7,
          faceZ,
          false,
        ),
      )
    }
  scene.add(box(w + 0.2, 0.25, d + 0.2, kit.frame, x, h + 0.12, z, false))
}

function surroundings(scene: THREE.Scene, kit: Kit, kind: ZoneKind) {
  const rand = random(kind === 'hall' ? 41 : kind === 'gardenA' ? 43 : 47)
  const leaves = new LeafField(kit)
  // The whole plot of the floor plan (33 × 19 m) in this zone's coordinates: each zone's floor
  // starts at its own corner of the plan.
  const corner = kind === 'gardenA' ? [1.2, 1.4] : kind === 'gardenB' ? [1.2, 9.2] : [9.2, 5.8]
  // Around a garden the plot is drawn at the garden's scale, so the two stay in proportion.
  const k = kind === 'hall' ? 1 : K
  const P = (x: number, z: number) => [(x - corner[0]) * k, (z - corner[1]) * k] as const
  const [px, pz] = P(0, 0)
  const plot = { x: px, z: pz, w: 33.2 * k, d: 19 * k }
  // Lawn around the plot, sidewalk and street in front, more town beyond.
  const lawn = mesh(
    new THREE.PlaneGeometry(160, 160),
    kit.grass,
    plot.x + plot.w / 2,
    -0.02,
    plot.z + plot.d / 2,
    false,
  )
  lawn.rotation.x = -Math.PI / 2
  scene.add(lawn)
  const sidewalk = mesh(
    new THREE.PlaneGeometry(120, 3),
    kit.stepping,
    plot.x + plot.w / 2,
    -0.01,
    plot.z + plot.d + 1.5,
    false,
  )
  sidewalk.rotation.x = -Math.PI / 2
  scene.add(sidewalk)
  const street = mesh(
    new THREE.PlaneGeometry(120, 9),
    kit.asphalt,
    plot.x + plot.w / 2,
    -0.015,
    plot.z + plot.d + 7.5,
    false,
  )
  street.rotation.x = -Math.PI / 2
  scene.add(street)
  for (let x = plot.x - 40; x < plot.x + plot.w + 40; x += 6)
    scene.add(box(2.5, 0.01, 0.15, kit.linen, x, 0, plot.z + plot.d + 7.5, false))
  // Street lamps along the sidewalk.
  for (let x = plot.x + 2; x < plot.x + plot.w; x += 9) {
    scene.add(
      mesh(new THREE.CylinderGeometry(0.06, 0.09, 5, 10), kit.frame, x, 2.5, plot.z + plot.d + 2.6),
    )
    scene.add(
      mesh(new THREE.SphereGeometry(0.22, 16, 10), kit.glow, x, 5.1, plot.z + plot.d + 2.6, false),
    )
  }
  // Buildings across the street and behind/beside the plot.
  for (let x = plot.x - 18; x < plot.x + plot.w + 18; x += 13)
    building(scene, kit, x, plot.z + plot.d + 17, 11, 8, 2 + Math.floor(rand() * 4), rand, -1)
  for (let x = plot.x - 12; x < plot.x + plot.w + 12; x += 14)
    building(scene, kit, x, plot.z - 12, 12, 9, 3 + Math.floor(rand() * 4), rand, 1)
  // Garden wall and trees around the plot edges.
  scene.add(box(0.25, 2.2, plot.d, kit.plaster, plot.x - 0.3, 1.1, plot.z + plot.d / 2))
  scene.add(box(plot.w, 2.2, 0.25, kit.plaster, plot.x + plot.w / 2, 1.1, plot.z - 0.3))
  for (let i = 0; i < 7; i++) {
    const tx = plot.x - 3 - rand() * 4
    const tz = plot.z + rand() * plot.d
    tree(scene, kit, leaves, tx, tz, 1.1 + rand() * 0.5, rand)
  }
  for (let i = 0; i < 6; i++)
    tree(
      scene,
      kit,
      leaves,
      plot.x + rand() * plot.w,
      plot.z - 3 - rand() * 3,
      1.1 + rand() * 0.4,
      rand,
    )

  // The rest of the restaurant on the plan: the hall block seen from the gardens, and the other
  // garden(s) as open terraces.
  const block = (x1: number, z1: number, x2: number, z2: number) => {
    const [ax, az] = P(x1, z1)
    const [bx, bz] = P(x2, z2)
    const [cx, cz, w, d] = [(ax + bx) / 2, (az + bz) / 2, bx - ax, bz - az]
    scene.add(box(w, 3.6, d, kit.plaster, cx, 1.8, cz, false))
    scene.add(box(w + 0.3, 0.3, d + 0.3, kit.frame, cx, 3.75, cz, false))
  }
  if (kind !== 'hall') {
    // The hall block, starting just past this garden's own (detailed) wall.
    block(kind === 'gardenA' ? 11.0 : 9.3, 0.4, 32.4, 5.7)
    block(9.3, 5.7, 32.4, 16.6)
  } else {
    // Kitchen and service rooms behind the hall's back wall.
    // (the corridor to garden A and the wash-up are built in detail, so the block starts past them).
    // The open kitchen (see kitchen()) takes hall x 6.25..14.2, z -4.1..0, so the block wraps it.
    block(15.6, 0.4, 32.4, 1.7)
    block(23.4, 1.7, 32.4, 5.6)
    block(10.6, 0.4, 15.6, 0.8)
  }
  const gardens = [
    { kind: 'gardenA', x: 1.2, z: 1.4, w: 9.6, d: 6.8 },
    { kind: 'gardenB', x: 1.2, z: 9.2, w: 7.9, d: 7.4 },
  ]
  for (const g of gardens) {
    if (g.kind === kind) continue
    const [gx, gz] = P(g.x, g.z)
    const [hx, hz] = P(g.x + g.w, g.z + g.d)
    const [w, d] = [hx - gx, hz - gz]
    const f = mesh(
      new THREE.PlaneGeometry(w, d),
      kit.stoneOut,
      gx + w / 2,
      0.002,
      gz + d / 2,
      false,
    )
    f.rotation.x = -Math.PI / 2
    scene.add(f)
    // Its planters, so it reads as a garden from afar.
    scene.add(box(w, 0.5, 0.7, kit.planter, gx + w / 2, 0.25, gz + 0.35, false))
    scene.add(box(0.7, 0.5, d, kit.planter, gx + 0.35, 0.25, gz + d / 2, false))
    leaves.bush(
      new THREE.Vector3(gx + w / 2, 0.5, gz + 0.35),
      new THREE.Vector3(w / 2, 0.5, 0.35),
      300,
      rand,
    )
    leaves.bush(
      new THREE.Vector3(gx + 0.35, 0.5, gz + d / 2),
      new THREE.Vector3(0.35, 0.5, d / 2),
      260,
      rand,
    )
  }
  leaves.commit(scene)
}
