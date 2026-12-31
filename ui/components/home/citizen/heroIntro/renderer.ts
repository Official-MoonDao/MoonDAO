import { FLOATS_PER_GLYPH } from './layout'
import { GLYPH_FRAG, GLYPH_VERT, SCENE_FRAG, SCENE_VERT } from './shaders'

export type Uniforms = Record<string, number | number[]>

export type Textures = {
  night: TexImageSource
  dawn: TexImageSource
  maps: TexImageSource
  figure: TexImageSource
  atlas: TexImageSource
}

/** The WebGL2 side of the opening: a painting pass and an instanced letter pass. */
export function createRenderer(gl: WebGL2RenderingContext) {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) || 'shader did not compile')
    return shader
  }
  const link = (vertex: string, fragment: string) => {
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) || 'program did not link')
    const found = new Map<string, WebGLUniformLocation | null>()
    const location = (name: string) => {
      if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name))
      return found.get(name)!
    }
    const set = (uniforms: Uniforms) => {
      for (const [name, value] of Object.entries(uniforms)) {
        const at = location(name)
        if (typeof value === 'number') gl.uniform1f(at, value)
        else if (value.length === 2) gl.uniform2fv(at, value)
        else if (value.length === 3) gl.uniform3fv(at, value)
        else gl.uniform4fv(at, value)
      }
    }
    return { program, location, set }
  }

  const painting = link(SCENE_VERT, SCENE_FRAG)
  const letters = link(GLYPH_VERT, GLYPH_FRAG)
  const textures: WebGLTexture[] = []
  const texture = (unit: number, source: TexImageSource) => {
    const tex = gl.createTexture()!
    textures.push(tex)
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  }

  const empty = gl.createVertexArray()!
  const instanced = gl.createVertexArray()!
  const buffer = gl.createBuffer()!
  gl.bindVertexArray(instanced)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS_PER_GLYPH * 4, i * 16)
    gl.vertexAttribDivisor(i, 1)
  }
  gl.bindVertexArray(null)
  let count = 0

  return {
    setTextures(sources: Textures) {
      textures.splice(0).forEach((tex) => gl.deleteTexture(tex))
      const names = ['uNight', 'uDawn', 'uMaps', 'uFigure'] as const
      ;[sources.night, sources.dawn, sources.maps, sources.figure].forEach((source, unit) =>
        texture(unit, source)
      )
      gl.useProgram(painting.program)
      names.forEach((name, unit) => gl.uniform1i(painting.location(name), unit))
      texture(4, sources.atlas)
      gl.useProgram(letters.program)
      gl.uniform1i(letters.location('uGlyphs'), 4)
    },
    setGlyphs(data: Float32Array, glyphs: number) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
      count = glyphs
    },
    /** `passes` is one [lag in seconds, strength] per draw of the letters. */
    draw(scene: Uniforms, glyphs: Uniforms, passes: [number, number][]) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.disable(gl.BLEND)
      gl.useProgram(painting.program)
      painting.set(scene)
      gl.bindVertexArray(empty)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!passes.length || !count) return
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(letters.program)
      letters.set(glyphs)
      gl.bindVertexArray(instanced)
      for (const [lag, trail] of passes) {
        letters.set({ uLag: lag, uTrail: trail })
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
      }
      gl.bindVertexArray(null)
    },
    dispose() {
      textures.splice(0).forEach((tex) => gl.deleteTexture(tex))
      gl.deleteBuffer(buffer)
      gl.deleteVertexArray(empty)
      gl.deleteVertexArray(instanced)
      gl.deleteProgram(painting.program)
      gl.deleteProgram(letters.program)
    },
  }
}
