/**
 * The scene behind the homepage's Moon base section: Moon Base Zero's own models and
 * terrain, stood in one composed line-up on the open ground in front of the town.
 *
 * Baked to pictures by scripts/home-moonbase-stills.mjs. Nothing here runs on the
 * homepage itself.
 */

/** Meters east and north of the ridge centre, height above the ground, and heading. */
export const STAGE_CAMERA = {
  east: 214,
  north: -124,
  heightM: 10.5,
  bearingDeg: 127,
  pitchDeg: -2.5,
  fov: 42,
}

/** The four races of the ladder, in order, left to right across the picture. */
export type StageStep = 'land' | 'drive' | 'water' | 'night'

/** `aheadM` is distance from the camera and `rightM` is sideways across the picture. */
export type StageMark = { step: StageStep; projectId: string; aheadM: number; rightM: number }

export const STAGE_MARKS: StageMark[] = [
  { step: 'land', projectId: 'blue-origin-blue-moon-mk1', aheadM: 50, rightM: -18.5 },
  { step: 'land', projectId: 'astrobotic-griffin', aheadM: 35, rightM: -17 },
  { step: 'land', projectId: 'im-nova-c', aheadM: 44, rightM: -7.5 },
  { step: 'land', projectId: 'firefly-blue-ghost', aheadM: 29, rightM: -10 },
  { step: 'drive', projectId: 'astrolab-flip', aheadM: 28, rightM: -1.5 },
  { step: 'drive', projectId: 'lunar-outpost-mapp', aheadM: 37, rightM: 1.5 },
  { step: 'drive', projectId: 'voyager-cuberover', aheadM: 24.5, rightM: -5.5 },
  { step: 'water', projectId: 'blue-origin-viper', aheadM: 27, rightM: 5 },
  { step: 'water', projectId: 'isro-jaxa-lupex', aheadM: 40, rightM: 12 },
  { step: 'water', projectId: 'im-4-volatiles', aheadM: 48, rightM: 9 },
  { step: 'night', projectId: 'zeno-harmonia', aheadM: 32, rightM: 12.8 },
  { step: 'night', projectId: 'astrobotic-nite', aheadM: 41, rightM: 22 },
  { step: 'night', projectId: 'venturi-lunar-battery', aheadM: 28.5, rightM: 14.5 },
]

/** The crewed rocket, moved from its pad to where it clears the heading. */
export const STAGE_ROCKET = { projectId: 'spacex-starship-hls', aheadM: 300, rightM: 52 }

const DEG = Math.PI / 180

/** A point given from the camera's side, in meters east and north of the ridge centre. */
export function stageGround(aheadM: number, rightM: number): { east: number; north: number } {
  const a = STAGE_CAMERA.bearingDeg * DEG
  return {
    east: STAGE_CAMERA.east + aheadM * Math.cos(a) + rightM * Math.sin(a),
    north: STAGE_CAMERA.north + aheadM * Math.sin(a) - rightM * Math.cos(a),
  }
}
