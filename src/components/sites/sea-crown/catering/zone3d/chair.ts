import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** Materials a chair is made of. */
export interface ChairMaterials {
  fabric: THREE.Material
  walnut: THREE.Material
  brass: THREE.Material
}

/** Chair measurements in metres. The front of the chair is its local -z, the back +z. */
export const CHAIR = {
  width: 0.46,
  depth: 0.44,
  /** Top of the walnut seat frame; the cushion sits on it. */
  seatFrameTop: 0.45,
  cushion: 0.07,
  /** Top of the back's top rail, measured along the leaning back. */
  backHeight: 0.52,
  /** How far the back leans away from the table (radians). */
  backLean: 0.1,
} as const

const LEG_X = CHAIR.width / 2 - 0.03
const LEG_Z = CHAIR.depth / 2 - 0.03
const FRAME_H = 0.05

function part(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  shadows = true,
) {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.castShadow = shadows
  m.receiveShadow = true
  return m
}

/**
 * Upholstered dining chair: walnut frame on four straight tapered legs, cream cushion, and a
 * padded back held between the two rear posts. Every piece meets the next, the feet stand on
 * y = 0, and the back is on the +z side so `rotation.y` can turn the front towards the table.
 */
export function chair(m: ChairMaterials) {
  const g = new THREE.Group()
  g.name = 'chair'
  const frameY = CHAIR.seatFrameTop - FRAME_H / 2
  const legH = CHAIR.seatFrameTop - FRAME_H / 2
  // Seat frame and cushion.
  g.add(
    part(
      new RoundedBoxGeometry(CHAIR.width, FRAME_H, CHAIR.depth, 2, 0.012),
      m.walnut,
      0,
      frameY,
      0,
    ),
  )
  g.add(
    part(
      new RoundedBoxGeometry(CHAIR.width - 0.02, CHAIR.cushion, CHAIR.depth - 0.03, 3, 0.025),
      m.fabric,
      0,
      CHAIR.seatFrameTop + CHAIR.cushion / 2 - 0.005,
      -0.01,
    ),
  )
  // Four straight legs from the floor into the seat frame, with brass feet.
  const leg = new THREE.CylinderGeometry(0.019, 0.014, legH, 12)
  const foot = new THREE.CylinderGeometry(0.017, 0.017, 0.012, 10)
  for (const x of [-LEG_X, LEG_X])
    for (const z of [-LEG_Z, LEG_Z]) {
      g.add(part(leg, m.walnut, x, legH / 2, z))
      g.add(part(foot, m.brass, x, 0.006, z, false))
    }
  // Side and front stretchers tie the legs together low down.
  const rail = 0.018
  for (const x of [-LEG_X, LEG_X])
    g.add(part(new THREE.BoxGeometry(rail, rail, LEG_Z * 2), m.walnut, x, 0.14, 0, false))
  g.add(part(new THREE.BoxGeometry(LEG_X * 2, rail, rail), m.walnut, 0, 0.14, -LEG_Z, false))

  // The back pivots at the top of the rear legs and leans slightly away from the table.
  const back = new THREE.Group()
  back.name = 'chair-back'
  back.position.set(0, frameY, LEG_Z)
  back.rotation.x = CHAIR.backLean
  const postH = CHAIR.backHeight
  const post = new THREE.CylinderGeometry(0.016, 0.019, postH, 12)
  for (const x of [-LEG_X, LEG_X]) back.add(part(post, m.walnut, x, postH / 2, 0))
  const panelW = LEG_X * 2
  const panelH = 0.3
  back.add(
    part(
      new RoundedBoxGeometry(panelW, panelH, 0.045, 3, 0.018),
      m.fabric,
      0,
      postH - 0.05 - panelH / 2,
      0,
    ),
  )
  back.add(
    part(new RoundedBoxGeometry(panelW + 0.04, 0.04, 0.05, 2, 0.012), m.walnut, 0, postH - 0.02, 0),
  )
  g.add(back)
  return g
}
