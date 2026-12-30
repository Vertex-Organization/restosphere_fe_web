/**
 * How sharp the 3D view is drawn while it moves. A still view is always drawn in full quality; a
 * graphics card that cannot keep up with that gets a lighter picture until the movement stops.
 */

/** Pixel ratio of the lighter picture per level; level 0 is full quality. */
const RATIOS = [null, 1.25, 1, 0.8, 0.65, 0.5] as const
export const LOWEST_LEVEL = RATIOS.length - 1

/** Slower than this (about 30 frames a second) and the view feels like it lags behind the hand. */
const SLOW_MS = 34
/** A level is good enough to start with when a frame takes no longer than this. */
const SMOOTH_MS = 32
const SAMPLE = 6

export function motionRatio(level: number, full: number) {
  return Math.min(full, RATIOS[level] ?? full)
}

/**
 * The level to start with: full quality if the card keeps up with it, otherwise the sharpest lighter
 * picture it can. `measure` draws one frame at a level and returns how long that took.
 */
export function startLevel(measure: (level: number) => number) {
  if (measure(0) <= SMOOTH_MS) return 0
  let level = 1
  while (level < LOWEST_LEVEL && measure(level) > SMOOTH_MS) level++
  return level
}

/** Watches the time between moving frames and says when to go one level down. */
export function frameWatch() {
  let count = 0
  let total = 0
  const reset = () => {
    // The first frame after a change also pays for setting it up, so it is not counted.
    count = -1
    total = 0
  }
  reset()
  return {
    reset,
    /** Returns true when the last few frames were too slow on average. */
    tooSlow(ms: number) {
      count++
      if (count === 0) return false
      total += ms
      if (count < SAMPLE) return false
      const slow = total / count > SLOW_MS
      count = 0
      total = 0
      return slow
    },
  }
}
