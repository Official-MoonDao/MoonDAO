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

// Between a name and the edge of the free part, and between a name and its machine, in pixels.
const TAG_MARGIN = 6
export const TAG_LIFT = 6
// How far over the top edge a name's anchor may be with its machine still in view.
const TAG_OVER = 60
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

/**
 * Where to hang a machine's name so all of it can be read: `at` is the point just over the
 * machine, and the answer is the middle of the name's underside, `TAG_LIFT` lower. A machine
 * near an edge would push its own name off a phone or behind the "Hide panels" button. Once
 * the machine itself leaves, its name leaves too.
 */
export function tagPlace(
  at: { x: number; y: number },
  tag: { width: number; height: number },
  view: { width: number; covered: Covered }
): { x: number; y: number } {
  const seenY = Math.max(-TAG_OVER, at.y)
  const lowest = tag.height + TAG_LIFT + TAG_MARGIN
  const y = Math.max(lowest, seenY) + (at.y - seenY)

  // The button's corner, see .hide in BasePanel.module.css. A name slides past it over a
  // few pixels, so none jumps while the camera moves.
  const button = view.width < 480 ? { width: 58, height: 60 } : { width: 176, height: 70 }
  const beside = clamp((button.height + TAG_MARGIN - (y - TAG_LIFT - tag.height)) / 16, 0, 1)
  const left = view.covered.left * view.width
  const right = view.width - button.width * beside
  const reach = tag.width / 2 + TAG_MARGIN
  if (right - left <= reach * 2) return { x: at.x, y }
  const seenX = clamp(at.x, left, view.width)
  return { x: clamp(seenX, left + reach, right - reach) + (at.x - seenX), y }
}

export type Box = { left: number; right: number; top: number; bottom: number }

/**
 * How far up (negative) or down a name has to move to stay off the ones already placed: the
 * shortest way, and never so far that it stops belonging to its machine. Zero leaves it be.
 */
export function nudge(name: Box, placed: readonly Box[]): number {
  const gap = 3
  const free = (by: number) =>
    name.top + by >= 0 &&
    placed.every(
      (o) =>
        name.left >= o.right ||
        name.right <= o.left ||
        name.top + by > o.bottom + 1 ||
        name.bottom + by < o.top - 1
    )
  if (free(0)) return 0
  const ways = placed
    .flatMap((o) => [o.top - gap - name.bottom, o.bottom + gap - name.top])
    .filter((by) => Math.abs(by) <= name.bottom - name.top + 10 && free(by))
  return ways.sort((a, b) => Math.abs(a) - Math.abs(b))[0] ?? 0
}

/** The names on the screen: where each wanted its top edge, and where it went. */
export type Names = Map<string, { wanted: number; box: Box }>

/**
 * Put one name on the screen, and say how far it moved. Names go in from the top down: the
 * upper one may have the edge of the view over it, and the lower one can always go lower.
 */
export function placeName(names: Names, id: string, box: Box): number {
  const wanted = box.top
  const above = [...names]
    .filter(([other, o]) => o.wanted < wanted || (o.wanted === wanted && other < id))
    .map(([, o]) => o.box)
  const by = nudge(box, above)
  names.set(id, { wanted, box: { ...box, top: box.top + by, bottom: box.bottom + by } })
  return by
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
