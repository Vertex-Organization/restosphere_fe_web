import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { CHAIR, chair } from '../src/components/sites/sea-crown/catering/zone3d/chair.ts'

const material = () => new THREE.MeshBasicMaterial()
const build = () => {
  const g = chair({ fabric: material(), walnut: material(), brass: material() })
  g.updateMatrixWorld(true)
  return g
}
const parts = (g) => {
  const list = []
  g.traverse((o) => {
    if (o.isMesh) list.push(new THREE.Box3().setFromObject(o))
  })
  return list
}
const EPS = 0.002
const touches = (a, b) => a.clone().expandByScalar(EPS).intersectsBox(b)

test('chair stands on the floor at its real size', () => {
  const box = new THREE.Box3().setFromObject(build())
  assert.ok(Math.abs(box.min.y) < 1e-6, `feet at y=${box.min.y}`)
  assert.ok(box.max.y > 0.9 && box.max.y < 1.0, `height ${box.max.y}`)
  assert.ok(box.max.x - box.min.x <= CHAIR.width + 0.05)
  assert.ok(box.max.z - box.min.z < 0.6)
})

test('every piece of the chair is joined to the rest', () => {
  const list = parts(build())
  const joined = new Set([0])
  for (let grew = true; grew;) {
    grew = false
    list.forEach((b, i) => {
      if (joined.has(i)) return
      if ([...joined].some((j) => touches(list[j], b))) {
        joined.add(i)
        grew = true
      }
    })
  }
  assert.equal(joined.size, list.length, 'a part floats apart from the chair')
})

test('back is behind the seat (+z) so the front can face the table', () => {
  const g = build()
  const back = new THREE.Box3().setFromObject(g.getObjectByName('chair-back'))
  assert.ok(back.min.z > 0, `back reaches z=${back.min.z}`)
  assert.ok(back.min.y >= CHAIR.seatFrameTop - 0.05, 'back starts at the seat')
})

test('each leg ends on its own foot', () => {
  const list = parts(build())
  const feet = list.filter((b) => b.max.y <= 0.0121)
  const legs = list.filter((b) => b.min.y <= 0.001 && b.max.y > 0.3)
  assert.equal(feet.length, 4)
  assert.equal(legs.length, 4)
  for (const leg of legs) {
    const c = leg.getCenter(new THREE.Vector3())
    assert.ok(
      feet.some((f) => f.containsPoint(new THREE.Vector3(c.x, 0.006, c.z))),
      'foot offset from leg',
    )
  }
})
