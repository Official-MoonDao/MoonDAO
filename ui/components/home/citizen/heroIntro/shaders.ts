// Two passes: the painting (night, the earthlight that reveals it, first light and
// the sun), then the letters that write it. Positions are canvas pixels from the
// top left; "picture" coordinates run 0 to 1 across the painting.

export const SCENE_VERT = `#version 300 es
void main() {
  // One triangle that covers the canvas.
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

export const SCENE_FRAG = `#version 300 es
precision highp float;

uniform sampler2D uNight;
uniform sampler2D uDawn;
uniform sampler2D uMaps;    // r: depth, g: order first light arrives, b: ground
uniform sampler2D uFigure;  // r: the astronaut
uniform vec2 uCanvas;
uniform vec4 uBox;          // the picture: x, y, width, height
uniform float uAspect;
uniform vec3 uEarth;        // x, y, radius (picture height)
uniform vec2 uSun;
uniform float uMaxR;        // from the Earth to the farthest corner
uniform float uEarthIn;
uniform float uReveal;
uniform float uLight;
uniform float uRise;
uniform float uTime;
uniform float uFade;
uniform float uZoom;
uniform vec2 uPar;
uniform vec3 uLens;         // x, y, strength
uniform float uLensR;
out vec4 frag;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
const vec3 LUMA = vec3(0.299, 0.587, 0.114);

void main() {
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  vec2 centre = uCanvas * 0.5;
  vec2 uv = ((px - centre) / uZoom + centre - uBox.xy) / uBox.zw;

  // Near things slide further than far ones, so the picture reads as a place.
  float depth = textureLod(uMaps, uv, 0.0).r;
  vec2 p = uv + uPar * (depth - 0.22);
  vec3 maps = textureLod(uMaps, p, 0.0).rgb;
  float ground = maps.b;
  float man = textureLod(uFigure, p, 0.0).r;

  vec2 fromEarth = (uv - uEarth.xy) * vec2(uAspect, 1.0);
  float earthDist = length(fromEarth);
  vec2 fromSun = (uv - uSun) * vec2(uAspect, 1.0);
  float sunDist = length(fromSun);

  vec3 night = texture(uNight, p).rgb;
  vec3 dawn = texture(uDawn, p).rgb;

  // First light spreads from where the sun will be; the near ground gets it last.
  float a = smoothstep(maps.g - 0.16, maps.g + 0.16, uLight * 1.36 - 0.18);
  // Around the sun itself the light waits for the sun.
  float sunZone = exp(-pow(sunDist / 0.085, 2.0));
  float up = smoothstep(0.0, 1.0, uRise * 1.5 - sunDist * 3.0);
  a = mix(a, up, sunZone);
  vec3 plate = mix(night, dawn, a);
  float band = a * (1.0 - a) * 4.0 * ground * (1.0 - man);
  plate += vec3(0.21, 0.11, 0.045) * band * (0.2 + dot(dawn, LUMA) * 2.4);

  // Stars breathe. A star is what stands out from the sky around it.
  float spark = max(dot(texture(uNight, p).rgb - textureLod(uNight, p, 5.0).rgb, LUMA) - 0.04, 0.0) *
                (1.0 - ground) * smoothstep(uEarth.z * 1.5, uEarth.z * 1.9, earthDist);
  vec2 cell = floor(p * vec2(460.0, 345.0));
  plate += plate * min(spark * 5.0, 1.0) * 0.45 *
           sin(uTime * (1.2 + 2.2 * hash(cell)) + 6.283 * hash(cell + 7.0));

  // ---- written, then painted ----
  // Before the light reaches it there is only space, and the stars in it.
  vec3 space = mix(vec3(0.010, 0.016, 0.055), vec3(0.022, 0.034, 0.125), clamp(uv.y, 0.0, 1.0));
  space += vec3(0.85, 0.9, 1.0) * spark * 1.5;

  float n = noise(uv * vec2(34.0, 26.0)) * 0.6 + noise(uv * vec2(150.0, 112.0)) * 0.4;
  float radius = uReveal * (uMaxR + 0.16) - 0.04;
  float wave = earthDist + (n - 0.5) * 0.022;
  float painted = (1.0 - smoothstep(radius - 0.13, radius + 0.005, wave)) * step(0.0001, uReveal);
  // The astronaut is the last thing to become real.
  float manIn = smoothstep(0.80, 0.985, uReveal + (n - 0.5) * 0.14);
  painted = mix(painted, manIn, smoothstep(0.3, 0.7, man));
  float disc = uEarthIn * (1.0 - smoothstep(uEarth.z * 1.08, uEarth.z * 1.9, earthDist));
  float shown = max(painted, disc);
  // As the letters land they leave a faint print of what they are writing,
  // far hills first, the way the ground letters arrive.
  float print_ = smoothstep(2.0 + depth * 1.2, 3.4 + depth * 1.2, uTime) *
                 ground * (1.0 - smoothstep(0.3, 0.7, man));
  vec3 col = mix(space, plate * 1.35, print_ * 0.52);
  col = mix(col, plate, shown);

  // The leading edge of the earthlight.
  float behindEdge = (wave - radius + 0.008) / 0.0075;
  float edge = exp(-behindEdge * behindEdge) *
               step(0.0001, uReveal) * (1.0 - smoothstep(0.82, 1.0, uReveal));
  col += vec3(0.30, 0.55, 1.0) * edge * (0.025 + ground * (0.04 + dot(night, LUMA) * 2.4));

  // A point of light where the Earth is about to be.
  float seed = smoothstep(0.2, 1.8, uTime) * (1.0 - uEarthIn);
  col += vec3(0.16, 0.34, 0.85) * seed *
         (exp(-earthDist / (uEarth.z * 0.55)) * 0.55 + exp(-earthDist / (uEarth.z * 3.0)) * 0.20);

  // ---- the sun breaks the ridge ----
  float peak = sin(3.14159 * clamp(uRise, 0.0, 1.0));
  float glint = smoothstep(0.04, 0.55, uRise) * (0.20 + 0.80 * peak) * (0.95 + 0.05 * sin(uTime * 1.6));
  vec2 d = fromSun + vec2(0.0, 0.004);
  float r = length(d);
  float ang = atan(d.y, d.x);
  vec3 flare = vec3(1.0, 0.86, 0.62) * exp(-r / 0.011) * 0.95
             + vec3(1.0, 0.60, 0.30) * exp(-r / 0.085) * 0.30
             + vec3(1.0, 0.74, 0.48) * exp(-abs(d.y) / 0.0017) * exp(-abs(d.x) / (0.07 + 0.13 * peak)) * 0.62
             + vec3(1.0, 0.82, 0.58) * pow(abs(cos(ang * 3.0 + 0.5)), 90.0) * exp(-r / (0.022 + 0.05 * peak)) * 0.55;
  flare = clamp(flare * glint * (1.0 - man * 0.85), 0.0, 1.0);
  col = 1.0 - (1.0 - col) * (1.0 - flare);

  // Under the pointer the paint thins and the writing shows through, wherever
  // there is writing: the ground, the astronaut and the Earth.
  float written = max(ground, man);
  written = max(written, 1.0 - smoothstep(uEarth.z, uEarth.z * 1.12, earthDist));
  float lens = uLens.z * (1.0 - smoothstep(uLensR * 0.72, uLensR, length(px - uLens.xy)));
  col *= 1.0 - 0.84 * lens * written;

  col += (hash(px + fract(uTime)) - 0.5) / 255.0;
  frag = vec4(mix(vec3(0.027, 0.043, 0.204), col, uFade), 1.0);
}`

export const GLYPH_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aPlace;   // x, y, size, kind
layout(location = 1) in vec4 aColor;
layout(location = 2) in vec4 aFlight;  // leave, arrive, distance from Earth, glyph
layout(location = 3) in vec4 aOrbit;   // radius, place round it, turns a second, glyph while orbiting

uniform vec2 uCanvas;
uniform vec2 uCentre;       // the Earth, in canvas pixels
uniform float uEarthPx;
uniform float uTime;
uniform float uLag;         // seconds behind, for the trail passes
uniform float uTrail;       // 0 for the letters themselves
uniform float uOrbitSize;
uniform float uMaxR;
uniform float uEarthIn;
uniform float uReveal;
uniform float uZoom;
uniform float uDpr;
uniform vec4 uQuietTop;     // where the headline is
uniform vec4 uQuietFoot;    // where the buttons are
uniform vec3 uLens;
uniform float uLensR;
uniform vec2 uAtlas;        // columns, rows
out vec2 vUv;
out vec4 vColor;

const float TAU = 6.2831853;

float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

// 1 inside the box, fading out over a margin round it.
float quiet(vec4 box, vec2 at) {
  vec2 inside = smoothstep(box.xy - 48.0 * uDpr, box.xy, at) *
                (1.0 - smoothstep(box.zw, box.zw + 48.0 * uDpr, at));
  return inside.x * inside.y;
}

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float kind = aPlace.w;
  float seed = hash(float(gl_InstanceID));
  float t = uTime - uLag;
  float p = clamp((t - aFlight.x) / (aFlight.y - aFlight.x), 0.0, 1.0);
  float e = p < 0.5 ? 4.0 * p * p * p : 1.0 - pow(-2.0 * p + 2.0, 3.0) / 2.0;

  // ---- in orbit: words running round tilted rings about the Earth ----
  bool dust = aOrbit.w < 0.0;
  float s = fract(aOrbit.y + aOrbit.z * t);
  // Even spacing round a flat ellipse, so words do not bunch up where they pass in front.
  float theta = TAU * s + 0.2306 * sin(2.0 * TAU * s) + 0.0648 * sin(4.0 * TAU * s) +
                0.0279 * sin(6.0 * TAU * s);
  float flat_ = dust ? 0.40 : 0.30;
  vec2 local = vec2(cos(theta), sin(theta) * flat_) * aOrbit.x;
  float tilt = -0.23;
  vec2 orbit = uCentre + mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * local;
  float nearSide = smoothstep(-0.25, 0.25, sin(theta));
  float behind = (1.0 - nearSide) * (1.0 - smoothstep(uEarthPx * 0.95, uEarthPx * 1.15, length(orbit - uCentre)));

  // ---- the flight: a curve that all turns the same way ----
  vec2 to = aPlace.xy;
  vec2 way = to - orbit;
  vec2 pos = orbit + way * e + vec2(-way.y, way.x) * sin(3.14159 * p) * (0.16 + 0.10 * seed);

  float appear = smoothstep(0.0, 0.55, t - 0.05 - seed * 0.45);
  float orbitAlpha = dust ? 0.24 + 0.22 * seed : mix(0.42, 1.0, nearSide) * (1.0 - behind);
  vec3 orbitColor = dust ? vec3(0.62, 0.72, 1.0) : vec3(0.93, 0.94, 1.0);
  // The first ring carries the slogan, in gold.
  if (!dust && aOrbit.x < uEarthPx * 1.9) orbitColor = vec3(1.0, 0.81, 0.36);

  float alpha = mix(orbitAlpha, aColor.a, smoothstep(0.15, 0.85, p)) * appear;
  vec3 color = mix(orbitColor, aColor.rgb, smoothstep(0.25, 0.9, p));
  // A flash as each letter lands.
  float landed = t - aFlight.y;
  color += vec3(0.35, 0.45, 0.6) * exp(-pow(landed / 0.13, 2.0));

  // ---- becoming paint ----
  float radius = uReveal * (uMaxR + 0.16) - 0.04;
  float passed;
  if (kind < 0.5) passed = smoothstep(0.30, 0.95, uEarthIn + (seed - 0.5) * 0.35);
  else if (kind > 2.5 && kind < 3.5) passed = smoothstep(0.80, 0.99, uReveal + (seed - 0.5) * 0.1);
  else passed = smoothstep(0.0, 0.10, radius - aFlight.z) * step(0.0001, uReveal);
  float flare = passed * (1.0 - passed) * 4.0;
  color = mix(color, vec3(0.75, 0.87, 1.0), flare * 0.8);
  alpha = min(1.0, alpha * (1.0 + flare * 1.6)) * (1.0 - smoothstep(0.55, 1.0, passed));

  float size = mix(uOrbitSize * (dust ? 0.72 : 1.0), aPlace.z, e) * (1.0 + flare * 0.35);
  float glyph = (dust || p > 0.5) ? aFlight.w : aOrbit.w;

  // Once painted, the writing is still there under the pointer.
  float lens = uLens.z * (1.0 - smoothstep(uLensR * 0.72, uLensR, length(to - uLens.xy))) *
               passed * step(kind, 3.5) * step(0.999, uReveal);
  if (lens > 0.0) {
    alpha = max(alpha, lens * min(1.0, 0.30 + aColor.a * 1.3));
    color = mix(color, aColor.rgb * 1.1 + 0.22, lens);
    size = aPlace.z;
    pos = to;
  }

  // Trails only follow letters in flight.
  if (uTrail > 0.0) alpha *= uTrail * step(0.02, p) * step(p, 0.98);

  // Stay quiet behind the words.
  alpha *= 1.0 - 0.76 * max(quiet(uQuietTop, pos), quiet(uQuietFoot, pos));

  vec2 centre = uCanvas * 0.5;
  vec2 at = centre + (pos - centre) * uZoom + (corner - 0.5) * size;
  gl_Position = alpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0)
      : vec4(at.x / uCanvas.x * 2.0 - 1.0, 1.0 - at.y / uCanvas.y * 2.0, 0.0, 1.0);
  vec2 slot = vec2(mod(glyph, uAtlas.x), floor(glyph / uAtlas.x));
  vUv = (slot + corner) / uAtlas;
  vColor = vec4(color, alpha);
}`

export const GLYPH_FRAG = `#version 300 es
precision mediump float;
uniform sampler2D uGlyphs;
in vec2 vUv;
in vec4 vColor;
out vec4 frag;
void main() {
  // Favour the sharper mip level; small letters go thin and grey otherwise.
  float a = min(1.0, texture(uGlyphs, vUv, -0.7).a * 1.3) * vColor.a;
  // Mostly light added to what is behind, so the letters glow on the dark.
  frag = vec4(vColor.rgb * a, a * 0.55);
}`
