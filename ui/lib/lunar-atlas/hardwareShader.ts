// Finishes that need more than a colour and a roughness: insulation blanket and
// solar cells. Both sit on top of HARDWARE_SURFACE_FRAGMENT_PATCHES, whose detail
// coordinates and noise sampler they reuse, so they must be applied after it.
import type { ShaderPatch } from './regolithShader'
import { FOIL_SLOPE_MAX } from './surfaceNoise'

// CRINKLED FOIL. Multi-layer insulation is the most recognisable surface on any
// lander and the one a plain metal material gets most wrong: a blanket is never
// flat, so it never shows one reflection. It is a field of soft puckers cut by hard
// creases, each facet catching a different piece of the ground or the black sky, and
// that broken-up light and dark is what the eye reads as foil.
//
// The slopes come from buildFoilTile, laid on in the mesh's own metres at two scales:
// folds about 25 cm apart, and hand-width wrinkles between them.
const FOLD_PER_M = (1 / 1.3).toFixed(4)
const WRINKLE_PER_M = (1 / 0.47).toFixed(4)

// A mirror facing the sun is brighter than anything else in the frame. Left alone it
// clips to white and the bloom pass spreads it over whatever stands beside it, so the
// highlight is rolled off: untouched below `knee`, and never more than `headroom` above it.
function rollOffGlare(label: string, knee: number, headroom: number): ShaderPatch {
  const k = knee.toFixed(2)
  const h = headroom.toFixed(2)
  return {
    label,
    find: '#include <opaque_fragment>',
    insert: `{
  float glare = dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) );
  float over = max( glare - ${k}, 0.0 );
  outgoingLight *= ( min( glare, ${k} ) + over / ( 1.0 + over / ${h} ) ) / max( glare, 1e-4 );
}
#include <opaque_fragment>`,
  }
}

export const FOIL_FRAGMENT_PATCHES: ShaderPatch[] = [
  {
    label: 'declare the foil tile',
    find: '#include <common>',
    insert: `#include <common>
uniform sampler2D foilMap;
uniform mat3 normalMatrix;
// Object-space gradient of the crumple, and its height in w.
vec4 foilAt( vec3 p, vec3 w ) {
  vec3 a = texture2D( foilMap, p.yz ).xyz;
  vec3 b = texture2D( foilMap, p.zx ).xyz;
  vec3 c = texture2D( foilMap, p.xy ).xyz;
  vec2 ga = a.xy - 0.5; vec2 gb = b.xy - 0.5; vec2 gc = c.xy - 0.5;
  return vec4( vec3( 0.0, ga.x, ga.y ) * w.x + vec3( gb.y, 0.0, gb.x ) * w.y + vec3( gc.x, gc.y, 0.0 ) * w.z,
    a.z * w.x + b.z * w.y + c.z * w.z );
}`,
  },
  {
    label: 'crinkled foil relief',
    find: '#include <normal_fragment_maps>',
    insert: `#include <normal_fragment_maps>
{
  vec4 fold = foilAt( vHwDetailPos * ${FOLD_PER_M}, hwWeights );
  vec4 wrinkle = foilAt( vHwDetailPos.yzx * ${WRINKLE_PER_M} + 0.37, hwWeights.yzx );
  vec3 slope = ( fold.xyz + wrinkle.zxy * 0.55 ) * ${(FOIL_SLOPE_MAX * 2).toFixed(2)};
  vec3 flatN = normalize( vHwDetailNormal );
  vec3 bent = normalize( flatN - ( slope - dot( slope, flatN ) * flatN ) );
  normal = normalize( normalMatrix * bent ) * faceDirection;
  // Light does not get out of the bottom of a crease as easily as off its shoulders.
  diffuseColor.rgb *= 0.72 + 0.4 * smoothstep( 0.02, 0.4, fold.w );
}`,
  },
  // Silver has no colour to lose, so a whole blanket of facets clipped to one glowing white
  // patch. Held down, the creases stay readable and only the brightest few glint.
  rollOffGlare('roll off the sun in the foil', 0.22, 0.7),
]

// SOLAR CELLS, laid out in the panel's own metres (its UVs are metres, see the kit's
// panel()). Real arrays are strings of small dark rectangles with a bright line
// between them, and no two cells sit at quite the same angle or shade, which is why a
// lit array sparkles instead of reading as a sheet of blue plastic. The lines fade
// into the average as they fall below a pixel, or a distant array would crawl.
export const CELL_VERTEX_PATCHES: ShaderPatch[] = [
  {
    label: 'panel coordinates',
    find: '#include <begin_vertex>',
    insert: `#include <begin_vertex>
vCellUv = uv;`,
  },
  {
    label: 'declare the panel coordinates',
    find: '#include <common>',
    insert: `#include <common>
varying vec2 vCellUv;`,
  },
]

export const CELL_FRAGMENT_PATCHES: ShaderPatch[] = [
  {
    label: 'declare the cell layout',
    find: '#include <common>',
    insert: `#include <common>
varying vec2 vCellUv;
float cellHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }`,
  },
  {
    label: 'cells, busbars and interconnects',
    find: '#include <color_fragment>',
    insert: `#include <color_fragment>
vec2 cellPitch = vec2( CELL_W, CELL_H );
vec2 cellAt = vCellUv / cellPitch;
vec2 cellPx = fwidth( cellAt );
vec2 cellEdge = min( fract( cellAt ), 1.0 - fract( cellAt ) );
vec2 cellGap = vec2( 0.0016 ) / cellPitch;
vec2 cellLine = 1.0 - smoothstep( cellGap, cellGap + max( cellPx, 0.004 ), cellEdge );
// Coverage the lines really have, for when they are thinner than a pixel.
vec2 cellThin = clamp( ( cellGap * 2.0 ) / max( cellPx, 1e-5 ), 0.0, 1.0 );
float cellGrid = max( cellLine.x * cellThin.x, cellLine.y * cellThin.y );
float cellShade = cellHash( floor( cellAt ) );
float cellNear = 1.0 - smoothstep( 0.2, 0.7, max( cellPx.x, cellPx.y ) );
diffuseColor.rgb *= 1.0 + ( cellShade - 0.5 ) * 0.7 * cellNear;
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.5, 0.51, 0.53 ), cellGrid * 0.75 );`,
  },
  {
    label: 'each cell at its own slight tilt',
    find: '#include <normal_fragment_maps>',
    insert: `#include <normal_fragment_maps>
normal = normalize( normal + ( vec3( cellHash( floor( cellAt ) + 7.0 ), cellHash( floor( cellAt ) + 19.0 ), 0.5 ) - 0.5 ) * 0.035 * cellNear );`,
  },
]

// FLAT MIRRORS: solar cells, glass, bare metal. From one side of a race the sun came
// straight off a lander's solar panel, and the glare hid the lander.
export const MIRROR_FRAGMENT_PATCHES: ShaderPatch[] = [
  rollOffGlare('roll off the sun in a flat mirror', 0.6, 0.6),
]
