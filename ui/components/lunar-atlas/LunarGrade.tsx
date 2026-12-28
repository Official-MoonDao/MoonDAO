// The print: contrast and colour, applied after the tone curve in display space.
//
// AgX is deliberately flat. It is a curve for getting a scene's whole range onto the
// screen without clipping, and it expects a look to be applied afterwards; shown
// raw, a scene of grey soil under a black sky comes out as one shade of brown.
//
// Everything here MULTIPLIES, so true black stays true black. That matters more on
// this world than on any other: a lifted or tinted black turns the sky navy.
import { Effect } from 'postprocessing'
import { useMemo } from 'react'

const GRADE = /* glsl */ `
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = pow(clamp(inputColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));

  // An S-curve about lower mid-grey: shadows down, sunlit soil up, white hulls held.
  vec3 s = c * c * (3.0 - 2.0 * c);
  c = mix(c, s, 0.5);
  c *= 1.0 + 0.14 * smoothstep(0.1, 0.4, c) * (1.0 - smoothstep(0.6, 0.92, c));

  // Colour where there is colour and none where there is not. Soil arrives a few
  // percent warm and a flat saturation boost turns the whole plain to sand; hardware,
  // solar arrays and Earth arrive properly coloured and can take it.
  float hi = max(c.r, max(c.g, c.b));
  float lo = min(c.r, min(c.g, c.b));
  float chroma = (hi - lo) / max(hi, 1e-3);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, mix(0.5, 1.2, smoothstep(0.14, 0.42, chroma))), 0.0);

  // Shadow cooler, sunlight warmer. Small, and it is most of what separates lit
  // ground from unlit ground once both are grey.
  c *= mix(vec3(0.9, 0.98, 1.14), vec3(1.018, 1.003, 0.975), smoothstep(0.04, 0.5, l));

  // Grain, strongest in the midtones and absent from black sky and white hull, where
  // it reads as a dirty surface instead of as film.
  float n = fract(sin(dot(uv * resolution + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c *= 1.0 + n * 0.055 * smoothstep(0.03, 0.3, l) * (1.0 - smoothstep(0.55, 0.85, l));

  outputColor = vec4(pow(min(c, 1.0), vec3(2.2)), inputColor.a);
}`

class GradeEffect extends Effect {
  constructor() {
    super('LunarGrade', GRADE)
  }
}

export default function LunarGrade() {
  const effect = useMemo(() => new GradeEffect(), [])
  return <primitive object={effect} dispose={null} />
}
