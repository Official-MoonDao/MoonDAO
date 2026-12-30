import { HERO_ART, type HeroArtLayers } from './art'
import { buildAtlas } from './atlas'
import { buildGlyphs, CHARSET, coverBox, parsePosition, setOrbits, type Box } from './layout'
import { createRenderer } from './renderer'
import { frameAt, FULL_END, SHORT_END, type IntroMode } from './timeline'

const SEEN = 'moondao-hero-intro'
/** Layers that arrive later than this are not worth taking the picture away for. */
const PATIENCE_MS = 5000
const MAX_PIXELS = 3_200_000
/** With nobody moving the pointer, stop drawing and leave the last frame up. */
const REST_AFTER_MS = 20000

/**
 * Plays the hero's opening on `canvas`, which lies over the still picture in
 * `scene`. Sets `scene.dataset.intro`: playing, done, off (show the still) or
 * still (it is already showing, leave it). Returns a function that stops it.
 *
 * `?intro=replay` plays it again; `?intro=3.5` holds it at 3.5 seconds.
 */
export function startIntro(
  canvas: HTMLCanvasElement,
  scene: HTMLElement,
  words: HTMLElement | null,
  landscape: string
) {
  const poster = scene.querySelector('img')
  const param = new URLSearchParams(window.location.search).get('intro')
  const frozen = param && Number.isFinite(Number(param)) ? Number(param) : undefined
  const asked = param === 'replay' || frozen !== undefined
  const stopped = { current: false }
  const cleanups: (() => void)[] = []
  const stop = () => {
    stopped.current = true
    cleanups.splice(0).forEach((cleanup) => cleanup())
  }
  // The still may already have come up on its own, on a slow connection.
  const showing = () => !!poster && Number(getComputedStyle(poster).opacity) > 0.05
  const giveUp = () => {
    stop()
    scene.dataset.intro = showing() && scene.dataset.intro === 'pending' ? 'still' : 'off'
  }

  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
  if (!poster || (saveData && !asked) || (showing() && !asked)) {
    scene.dataset.intro = 'still'
    return stop
  }
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
    // Drawn in software it would stutter; those devices keep the still.
    failIfMajorPerformanceCaveat: !asked,
  })
  if (!gl) {
    giveUp()
    return stop
  }

  run(gl).catch((error) => {
    console.warn('hero intro:', error)
    giveUp()
  })
  return stop

  async function run(gl: WebGL2RenderingContext) {
    const wide = window.matchMedia(landscape)
    let art: HeroArtLayers = wide.matches ? HERO_ART.land : HERO_ART.tall
    const load = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error(`could not load ${src}`))
        image.src = src
      })
    const loadLayers = () =>
      Promise.all([load(art.night), load(art.maps), load(art.figure), poster!.decode()])

    // Someone who asked for it will wait.
    const patience = window.setTimeout(giveUp, asked ? PATIENCE_MS * 12 : PATIENCE_MS)
    cleanups.push(() => window.clearTimeout(patience))
    let [night, maps, figure] = await loadLayers()
    window.clearTimeout(patience)
    if (stopped.current) return
    if (showing() && !asked) return giveUp()

    let seen = false
    try {
      seen = window.sessionStorage.getItem(SEEN) === '1'
      window.sessionStorage.setItem(SEEN, '1')
    } catch {}
    const mode: IntroMode = seen && !asked ? 'short' : 'full'
    const length = mode === 'full' ? FULL_END : SHORT_END
    canvas.dataset.mode = mode

    const renderer = createRenderer(gl)
    cleanups.push(() => renderer.dispose())
    const atlas = buildAtlas(CHARSET)

    let width = 0
    let height = 0
    let dpr = 1
    let box: Box = { x: 0, y: 0, w: 1, h: 1 }
    let quiet: number[][] = []
    let phone = false

    const textures = () =>
      renderer.setTextures({ night, maps, figure, dawn: poster!, atlas: atlas.canvas })

    /** Sizes the canvas to the scene and writes the words over the picture. */
    const layOut = () => {
      const cssWidth = scene.clientWidth
      const cssHeight = scene.clientHeight
      phone = cssWidth < 640
      // Sharp enough for small type, and never more pixels than a mid-range GPU fills at speed.
      dpr = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(MAX_PIXELS / (cssWidth * cssHeight))
      )
      width = Math.round(cssWidth * dpr)
      height = Math.round(cssHeight * dpr)
      canvas.width = width
      canvas.height = height
      box = coverBox(
        { w: width, h: height },
        art.size,
        parsePosition(getComputedStyle(poster!).objectPosition)
      )

      // The headline and, apart from it, the buttons: letters dim behind both.
      const origin = canvas.getBoundingClientRect()
      quiet = [0, 1].map((i) => {
        // Text is measured by its letters: the box of a heading is as wide as its column.
        const rects = Array.from(
          words?.children[i]?.querySelectorAll('h1, p, a, button') ?? []
        ).map((el) => {
          if (el.matches('a, button')) return el.getBoundingClientRect()
          const text = document.createRange()
          text.selectNodeContents(el)
          return text.getBoundingClientRect()
        })
        return rects.length
          ? [
              (Math.min(...rects.map((r) => r.left)) - origin.left) * dpr,
              (Math.min(...rects.map((r) => r.top)) - origin.top) * dpr,
              (Math.max(...rects.map((r) => r.right)) - origin.left) * dpr,
              (Math.max(...rects.map((r) => r.bottom)) - origin.top) * dpr,
            ]
          : [-999, -999, -999, -999]
      })

      const unit = 3 * dpr
      const cols = Math.ceil(width / unit)
      const rows = Math.ceil(height / unit)
      const sampler = document.createElement('canvas')
      sampler.width = cols
      sampler.height = rows
      const ctx = sampler.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('no 2d canvas')
      const sample = (image: HTMLImageElement) => {
        ctx.clearRect(0, 0, cols, rows)
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(image, box.x / unit, box.y / unit, box.w / unit, box.h / unit)
        return ctx.getImageData(0, 0, cols, rows).data
      }
      // The same arrangement every time.
      let state = 7
      const random = () => (state = (state * 16807) % 2147483647) / 2147483647
      const layers = { poster: sample(poster!), maps: sample(maps), figure: sample(figure) }
      const glyphs = buildGlyphs({
        samples: { unit, cols, rows, ...layers },
        size: { w: width, h: height },
        line: phone ? { far: 8.5 * dpr, near: 15 * dpr } : { far: 10.5 * dpr, near: 23 * dpr },
        // Small letters on a small screen need more light.
        strength: phone ? 1.45 : 1.3,
        box,
        imageAspect: art.size.w / art.size.h,
        earth: art.earth,
        sun: art.sun,
        random,
      })
      setOrbits(glyphs.data, glyphs.count, {
        earthPx: art.earth.r * box.h,
        reach: Math.min(width, height) * 0.56,
        charWidth: (phone ? 7.4 : 9.4) * dpr,
        random,
      })
      renderer.setGlyphs(glyphs.data, glyphs.count)
      canvas.dataset.letters = String(glyphs.count)
    }

    textures()
    layOut()

    let elapsed = 0
    let last = 0
    let raf = 0
    let skip = false
    let inView = true
    let moved = performance.now()
    const par = { x: 0, y: 0, tx: 0, ty: 0 }
    const lens = { x: -999, y: -999, on: 0, target: 0 }

    const render = () => {
      const t = frozen ?? elapsed
      const frame = frameAt(t, mode)
      const done = frame.done && frozen === undefined
      // A short push in that settles on the framing of the still.
      const settle = Math.min(1, t / length)
      const zoom = 1 + (mode === 'full' ? 0.055 : 0.015) * Math.pow(1 - settle, 3)
      // Once it has landed the place keeps drifting, very slightly.
      const drift = Math.min(1, Math.max(0, t - length + 2) / 4)
      const flight = mode === 'full' ? t : 100 + t
      const aspect = art.size.w / art.size.h
      const corners = [0, 1].flatMap((u) =>
        [0, 1].map((v) => Math.hypot((u - art.earth.x) * aspect, v - art.earth.y))
      )
      const shared = {
        uCanvas: [width, height],
        uTime: flight,
        uMaxR: Math.max(...corners),
        uEarthIn: frame.earth,
        uReveal: frame.reveal,
        uZoom: zoom,
        uLens: [lens.x, lens.y, lens.on],
        uLensR: 120 * dpr,
      }
      const passes: [number, number][] = []
      if (frame.glyphs) passes.push([0.09, 0.14], [0.045, 0.3], [0, 0])
      else if (lens.on > 0.01) passes.push([0, 0])
      renderer.draw(
        {
          ...shared,
          uBox: [box.x, box.y, box.w, box.h],
          uAspect: aspect,
          uEarth: [art.earth.x, art.earth.y, art.earth.r],
          uSun: [art.sun.x, art.sun.y],
          uLight: frame.dawn,
          uRise: frame.rise,
          uFade: mode === 'full' ? Math.min(1, t / 0.8) : Math.min(1, t / 0.35),
          uPar: [
            par.x + Math.sin(t * 0.17) * 0.0034 * drift,
            par.y + Math.sin(t * 0.11) * 0.0016 * drift,
          ],
        },
        {
          ...shared,
          uCentre: [box.x + art.earth.x * box.w, box.y + art.earth.y * box.h],
          uEarthPx: art.earth.r * box.h,
          uOrbitSize: (phone ? 17 : 22) * dpr,
          uDpr: dpr,
          uQuietTop: quiet[0],
          uQuietFoot: quiet[1],
          uAtlas: [atlas.cols, atlas.rows],
        },
        passes
      )
      // For tests and for checking a moment by hand; written only when it changes.
      const shownTime = t.toFixed(1)
      if (canvas.dataset.time !== shownTime) canvas.dataset.time = shownTime
      if (done && scene.dataset.intro === 'playing') scene.dataset.intro = 'done'
      return done
    }

    const tick = (now: number) => {
      raf = 0
      if (stopped.current) return
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      elapsed += dt
      const ease = 1 - Math.exp(-dt * 5)
      par.x += (par.tx - par.x) * ease
      par.y += (par.ty - par.y) * ease
      lens.on += (lens.target - lens.on) * (1 - Math.exp(-dt * 8))
      const finished = scene.dataset.intro === 'done'
      // Half the frame rate is plenty once nothing but the stars is moving.
      skip = finished && !skip && Math.abs(lens.target - lens.on) < 0.02
      if (!skip) render()
      if (finished && now - moved > REST_AFTER_MS) return
      wake()
    }
    const wake = () => {
      if (!raf && !stopped.current && inView && !document.hidden) raf = requestAnimationFrame(tick)
    }
    const sleep = () => {
      cancelAnimationFrame(raf)
      raf = 0
      last = 0
    }

    render()
    scene.dataset.intro = 'playing'
    wake()

    const onVisibility = () => (document.hidden ? sleep() : wake())
    const view = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      if (inView) wake()
      else sleep()
    })
    view.observe(scene)

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const onPointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = (event.clientX - rect.left) / rect.width
      const y = (event.clientY - rect.top) / rect.height
      const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1
      par.tx = inside ? (x - 0.5) * 0.022 : 0
      par.ty = inside ? (y - 0.5) * 0.012 : 0
      lens.target = inside && scene.dataset.intro === 'done' ? 1 : 0
      if (inside) {
        lens.x = x * width
        lens.y = y * height
      }
      moved = performance.now()
      wake()
    }
    const onLeave = () => {
      par.tx = par.ty = lens.target = 0
      wake()
    }

    let resizing = 0
    const relayout = () => {
      window.clearTimeout(resizing)
      resizing = window.setTimeout(async () => {
        const next = wide.matches ? HERO_ART.land : HERO_ART.tall
        const sameSize =
          Math.round(scene.clientWidth * dpr) === width &&
          Math.round(scene.clientHeight * dpr) === height
        if (stopped.current || (next === art && sameSize)) return
        try {
          if (next !== art) {
            art = next
            ;[night, maps, figure] = await loadLayers()
            textures()
          }
          layOut()
          render()
          wake()
        } catch {
          giveUp()
        }
      }, 150)
    }
    const resize = new ResizeObserver(relayout)
    resize.observe(scene)

    const onLost = (event: Event) => {
      event.preventDefault()
      stop()
      scene.dataset.intro = 'off'
    }
    canvas.addEventListener('webglcontextlost', onLost)
    document.addEventListener('visibilitychange', onVisibility)
    if (fine) {
      window.addEventListener('pointermove', onPointer, { passive: true })
      document.documentElement.addEventListener('pointerleave', onLeave)
    }
    cleanups.push(() => {
      sleep()
      view.disconnect()
      resize.disconnect()
      window.clearTimeout(resizing)
      canvas.removeEventListener('webglcontextlost', onLost)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pointermove', onPointer)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    })
  }
}
