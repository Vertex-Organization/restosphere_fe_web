import { IntroCrab } from '../IntroCrab'
import type { Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'
import type { ZoneLoadStep } from './zone3d/scene'

const STEPS: ZoneLoadStep[] = ['textures', 'furniture', 'garden', 'lights']

/**
 * The house crab scuttling back and forth with a plate while a zone's 3D view is built, with the
 * step it is on. Animated with CSS transforms only, so it keeps moving while the scene is built.
 */
export function CrabLoader({
  language,
  step,
  overlay = false,
}: {
  language: Language
  /** Current build step; none while the viewer code itself is still downloading. */
  step?: ZoneLoadStep
  /** Covers the page (shown before the viewer dialog exists). */
  overlay?: boolean
}) {
  const t = BOOKING_COPY[language]
  const index = step ? STEPS.indexOf(step) + 1 : 0
  return (
    <div
      className={`bk-crab-loader${overlay ? ' is-overlay' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="bk-crab-track" aria-hidden="true">
        <div className="bk-crab-walker">
          <span className="bk-crab-plate" />
          <IntroCrab />
        </div>
        <span className="bk-crab-bubble b1" />
        <span className="bk-crab-bubble b2" />
        <span className="bk-crab-bubble b3" />
      </div>
      <p className="bk-crab-text">{step ? t.zoneLoadSteps[step] : t.zoneLoadOpening}</p>
      <div className="bk-crab-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${(index + 1) / (STEPS.length + 1)})` }} />
      </div>
    </div>
  )
}
