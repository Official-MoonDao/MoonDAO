// The small ground-mounted array a visitor places in My Moonbase. The base itself makes
// its power on masts (see SOLAR_ARRAYS in baseplan.ts).
export const SOLAR_PANEL_HALF_W_M = 3.2
export const SOLAR_PANEL_HALF_H_M = 2.8
// Ground clearance under the assembly's lower edge.
export const SOLAR_PANEL_BOTTOM_M = 0.7

// Where one array's parts sit, in the model's own frame: +X is the direction
// the face looks, +Y is up, +Z is across the assembly's width.
//
// Here rather than in the model, and returning plain numbers rather than
// drawing anything, for one reason: the ONE thing about this hardware that has
// to be true is that no part of the structure stands in front of the face, and
// a claim like that is worth nothing unless something checks it. An earlier
// version of this array hung the assembly off a ten-meter mast on a yoke, and
// because the yoke offset the panel to -X while the mast stayed at 0, the mast
// stood in front of the face and ran on two and a half meters past the top of
// it — a pole through the middle of every panel in the field, in a render that
// otherwise looked entirely plausible. The spec asserts against this.
export function solarArrayFrame(elevRad: number) {
  const sin = Math.sin(elevRad)
  const cos = Math.cos(elevRad)
  const halfW = SOLAR_PANEL_HALF_W_M
  const halfH = SOLAR_PANEL_HALF_H_M

  // The face, laid out from its LOWER EDGE, so its ground clearance is the
  // number actually controlled rather than one that falls out. The centre lies
  // back along -X and up along +Y from there by the slope's own components.
  const lowX = sin * halfH
  const centre: [number, number, number] = [0, SOLAR_PANEL_BOTTOM_M + cos * halfH, 0]
  // The face's outward normal, which is what "in front of" is measured along.
  const normal: [number, number, number] = [cos, sin, 0]

  // The torque tube, behind the face's middle, and the A-frame that carries it:
  // a raked back leg and a forward brace to each side, each on a bedded pad.
  const tube: [number, number, number] = [centre[0] - 0.34, centre[1], 0]
  const rakeZ = halfW * 0.56
  const legs = [-1, 1].map((s) => ({
    z: s * rakeZ,
    back: [tube[0] - 1.15, 0, s * rakeZ] as [number, number, number],
    fore: [lowX - 0.42, 0, s * rakeZ] as [number, number, number],
  }))

  return { halfW, halfH, centre, normal, tube, legs, tubeSpan: halfW * 1.9 }
}
