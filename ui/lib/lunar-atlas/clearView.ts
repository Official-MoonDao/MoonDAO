// Which part of the 3D view the page's panel leaves free, and how the camera uses it.
//
// The panel lies over the scene: on the left of a wide screen, along the bottom of a
// phone. Aiming at the middle of the window would put whatever was picked behind it. So
// the lens is shifted until its middle is the middle of the free part, and a race is
// framed to fit in that part alone.
import type { ClearOfPanels } from './geo'

/** How much of the view is covered, as shares of its width and height. */
export type Covered = { left: number; bottom: number }

export const NOTHING_COVERED: Covered = { left: 0, bottom: 0 }

// Half the height of the 42 degree lens.
const HALF_TAN = Math.tan((21 * Math.PI) / 180)
const deg = (tan: number) => (Math.atan(tan) * 180) / Math.PI

export function coveredBy(
  view: { width: number; height: number },
  panel: { right: number; top: number; bottomSheet: boolean }
): Covered {
  if (view.width <= 0 || view.height <= 0) return NOTHING_COVERED
  // Never more than this: the panel can be the whole of a very short window.
  const share = (part: number, whole: number) => Math.min(0.72, Math.max(0, part / whole))
  return panel.bottomSheet
    ? { left: 0, bottom: share(view.height - panel.top, view.height) }
    : { left: share(panel.right, view.width), bottom: 0 }
}

/** How far to slide the picture, as shares of the view: right and up are positive. */
export function lensShift({ left, bottom }: Covered): { right: number; up: number } {
  return { right: left / 2, up: bottom / 2 }
}

type Lens = {
  aspect: number
  setViewOffset: (
    fullWidth: number,
    fullHeight: number,
    x: number,
    y: number,
    width: number,
    height: number
  ) => void
}

/**
 * Slide the picture without turning the camera, the way a view camera shifts its lens: the
 * horizon stays level and the machines keep their shape.
 *
 * three takes the picture's shape from the first two numbers, so they have to be the
 * window's own. As shares of it the offsets still hold after a resize.
 */
export function slideLens(camera: Lens, { right, up }: { right: number; up: number }) {
  const { aspect } = camera
  camera.setViewOffset(aspect, 1, -right * aspect, up, aspect, 1)
}

/** The free part as angles off its own middle, with room for the names above the machines. */
export function clearOf(view: { width: number; height: number }, covered: Covered): ClearOfPanels {
  const freeHeight = 1 - covered.bottom
  const side = HALF_TAN * (view.width / view.height) * (1 - covered.left) * 0.86
  return {
    left: side,
    right: side,
    up: deg(HALF_TAN * freeHeight * 0.64),
    // On a wide screen the year slider runs along the bottom.
    down: deg(HALF_TAN * freeHeight * (covered.bottom > 0 ? 0.8 : 0.6)),
  }
}
