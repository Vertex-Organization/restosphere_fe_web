type Area = { x: number; z: number; w: number; d: number }
type Spot = { x: number; z: number }

/** Closer than this and the chairs of two garden tables run into each other. */
const GAP = 2.3

/**
 * Where garden tables stand, from their spots on the manager's plan. A spot is kept as it is unless
 * the table would stand in a planter (outside `area`) or its chairs would touch another table's;
 * then it moves just far enough.
 */
export function gardenSpots(spots: Spot[], area: Area): Spot[] {
  const clamp = (v: number, min: number, size: number) => Math.min(Math.max(v, min), min + size)
  const out = spots.map((s) => ({
    x: clamp(s.x, area.x, area.w),
    z: clamp(s.z, area.z, area.d),
  }))
  // Pushing two tables apart can move one onto a third, so repeat until nothing touches; a garden
  // with more tables than it can hold ends with them as far apart as the rounds got.
  for (let round = 0; round < 200; round++) {
    let touching = false
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = [out[i], out[j]]
        const distance = Math.hypot(b.x - a.x, b.z - a.z)
        if (distance >= GAP - 0.01) continue
        touching = true
        // Tables on the very same spot part in a direction that differs per pair.
        const angle = distance > 0.01 ? Math.atan2(b.z - a.z, b.x - a.x) : i * 2.4 + j
        const push = (GAP - distance) / 2
        a.x = clamp(a.x - Math.cos(angle) * push, area.x, area.w)
        a.z = clamp(a.z - Math.sin(angle) * push, area.z, area.d)
        b.x = clamp(b.x + Math.cos(angle) * push, area.x, area.w)
        b.z = clamp(b.z + Math.sin(angle) * push, area.z, area.d)
      }
    if (!touching) break
  }
  return out
}
