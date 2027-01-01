/**
 * Touchdown: the React shell around the engine. Client-only (loaded with
 * next/dynamic, ssr: false). React owns the screens; the HUD is written
 * straight to DOM refs so the game loop never waits on a render.
 */
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { trackTouchdown } from '@/lib/analytics/ga4'
import { gameFontsReady } from '@/lib/games/cardText'
import { dayLabel } from '@/lib/games/dayLabel'
import { keyBelongsToControl } from '@/lib/games/keys'
import { cleanBoardName, type BoardResponse } from '@/lib/touchdown/leaderboard'
import { missionNumberFor, missionSeed } from '@/lib/touchdown/mission'
import { MODES, type ModeId } from '@/lib/touchdown/modes'
import { isUpright, type FlightResult } from '@/lib/touchdown/scoring'
import { lateralOffsetFor } from '@/lib/touchdown/setup'
import {
  canvasToBlob,
  challengeQuery,
  cleanNickname,
  composeCard,
  copyImage,
  shareCard,
  SHARE_PATH,
  shareText,
  stampPhoto,
  xIntentUrl,
  type Challenge,
} from '@/lib/touchdown/share'
import { bestKey, loadPrefs, savePrefs, type TouchdownPrefs } from '@/lib/touchdown/storage'
import { generateTerrain } from '@/lib/touchdown/terrain'
import { bragLine, formatScore, outcomeHeadline, verdictFor } from '@/lib/touchdown/verdicts'
import Fold from '@/components/games/Fold'
import styles from '@/components/games/Game.module.css'
import GameBoard from '@/components/games/GameBoard'
import {
  HoldButton,
  KeyGuide,
  Meter,
  PhotoButton,
  Readout,
  SoundButton,
  Ticker,
  TouchStick,
} from '@/components/games/GameHud'
import GameImageDialog from '@/components/games/GameImageDialog'
import GameResult, { NameSave, ScoreRows, type ScoreRow } from '@/components/games/GameResult'
import GameStart from '@/components/games/GameStart'
import { RaceLoading } from '@/components/games/RaceView'
import { TOUCHDOWN } from '@/components/games/intros'
import { setTone } from '@/components/games/tone'
import { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { TOUCHDOWN_RACE_GOAL_ID } from './TouchdownTeaser'
import { TouchdownAudio } from './audio'
import type { Callout, HudState, TouchdownEngine } from './engine'

const RacePanel = dynamic(() => import('@/components/games/RacePanel'), {
  ssr: false,
  loading: RaceLoading,
})

type Screen = 'loading' | 'start' | 'flying' | 'result' | 'error'

export default function TouchdownGame({ challenge: linked }: { challenge: Challenge | null }) {
  // A challenge link may replay an earlier day's map, never preview a future one.
  const [challenge] = useState(() =>
    linked && linked.mission <= missionNumberFor() ? linked : null
  )
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<TouchdownEngine | null>(null)
  const audioRef = useRef<TouchdownAudio | null>(null)
  const prefsRef = useRef<TouchdownPrefs | null>(null)
  const screenRef = useRef<Screen>('loading')
  const keys = useRef({ left: false, right: false, up: false, down: false, burn: false })
  const touch = useRef({ x: 0, y: 0, burn: false })
  const blobRef = useRef<Blob | null>(null)
  /** The frame behind the share card: the end shot, or the player's own photo. */
  const frameRef = useRef<HTMLCanvasElement | null>(null)
  const calloutTimer = useRef<number>()

  const [mission] = useState(() => challenge?.mission ?? missionNumberFor())
  const today = missionNumberFor()
  const [screen, setScreenState] = useState<Screen>('loading')
  const [mode, setMode] = useState<ModeId>('easy')
  const [muted, setMuted] = useState(false)
  const [nickname, setNickname] = useState('')
  const [isTouch, setIsTouch] = useState(false)
  /** Wide enough for a panel either side of the scene. */
  const [wide, setWide] = useState(true)
  const [callout, setCallout] = useState<Callout | null>(null)
  const [result, setResult] = useState<FlightResult | null>(null)
  const [verdict, setVerdict] = useState('')
  const [cardUrl, setCardUrl] = useState<string | null>(null)
  const [cardFailed, setCardFailed] = useState(false)
  const [best, setBest] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)
  const [shareNote, setShareNote] = useState('')
  const [showCard, setShowCard] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [modal, setModal] = useState<'card' | 'photo'>('card')
  const [hasFlown, setHasFlown] = useState(false)
  /** Desktop: show the "hold Space" hint until the engine is first fired this flight. */
  const [burnHint, setBurnHint] = useState(false)
  /** The key widget fades out a few seconds into a flight. */
  const [keysFaded, setKeysFaded] = useState(false)
  const keysTimer = useRef<number>()
  // Daily leaderboard
  const [board, setBoard] = useState<BoardResponse | null>(null)
  /** Rank this flight's score would hold, before it is saved. */
  const [wouldRank, setWouldRank] = useState<number | null>(null)
  /** Rank once saved under a name. */
  const [savedRank, setSavedRank] = useState<number | null>(null)
  const savedRankRef = useRef<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [boardNote, setBoardNote] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  /** Which flight the result screen belongs to: a save that finishes late is dropped. */
  const flightId = useRef(0)
  const stampSeq = useRef(0)
  const burnedRef = useRef(false)

  // HUD refs
  const altRef = useRef<HTMLSpanElement>(null)
  const vsRef = useRef<HTMLSpanElement>(null)
  const hsRef = useRef<HTMLSpanElement>(null)
  const distRef = useRef<HTMLSpanElement>(null)
  const tiltRef = useRef<HTMLSpanElement>(null)
  const fuelRef = useRef<HTMLDivElement>(null)
  const fuelTextRef = useRef<HTMLElement>(null)
  const promptRef = useRef<HTMLDivElement>(null)
  const markerRef = useRef<HTMLDivElement>(null)
  const baseRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef<HTMLDivElement>(null)
  const knobRef = useRef<HTMLDivElement>(null)
  /** Key caps of the on-screen controls widget, lit while pressed. */
  const keyEls = useRef<Record<string, HTMLElement | null>>({})

  const setScreen = useCallback((s: Screen) => {
    screenRef.current = s
    setScreenState(s)
  }, [])

  const modeRef = useRef<ModeId>('easy')
  modeRef.current = mode
  const nicknameRef = useRef('')
  nicknameRef.current = nickname

  // --- HUD writer (called ~20 Hz by the engine, no React) -----------------------
  const writeHud = useCallback((h: HudState) => {
    const cfg = MODES[modeRef.current]
    if (altRef.current)
      altRef.current.textContent = h.alt < 100 ? h.alt.toFixed(1) : h.alt.toFixed(0)
    if (vsRef.current) {
      vsRef.current.textContent = h.vspeed.toFixed(1)
      const sink = -h.vspeed
      const danger = sink > cfg.legCollapseSpeed && h.alt < 60
      const warn = sink > 2.5 + h.alt * 0.11
      setTone(vsRef.current, danger ? 'bad' : warn ? 'warn' : sink < 2 ? 'good' : '')
    }
    if (hsRef.current) {
      hsRef.current.textContent = h.hspeed.toFixed(1)
      setTone(
        hsRef.current,
        h.alt >= 25 ? '' : h.hspeed > 3 ? 'bad' : h.hspeed > 1.2 ? 'warn' : 'good'
      )
    }
    if (distRef.current)
      distRef.current.textContent = h.dist < 100 ? h.dist.toFixed(1) : h.dist.toFixed(0)
    if (tiltRef.current) {
      tiltRef.current.textContent = h.tilt.toFixed(0)
      setTone(tiltRef.current, h.alt < 15 && h.tilt > 12 ? 'warn' : '')
    }
    if (fuelRef.current) {
      fuelRef.current.style.transform = `scaleX(${Math.max(0, h.fuel)})`
      setTone(fuelRef.current, h.fuel < 0.15 ? 'bad' : h.fuel < 0.3 ? 'warn' : 'good')
    }
    if (fuelTextRef.current)
      fuelTextRef.current.textContent = `${Math.round(h.fuel * cfg.fuelSeconds)} s`
    if (promptRef.current) {
      // The last words fade out rather than the box emptying first.
      if (h.prompt) promptRef.current.textContent = h.prompt
      promptRef.current.style.opacity = h.prompt ? '1' : '0'
      if (h.prompt) setTone(promptRef.current, h.promptTone === 'warn' ? 'warn' : '')
    }
    if (markerRef.current) {
      markerRef.current.style.left = `${h.tx * 100}%`
      markerRef.current.style.top = `${h.ty * 100}%`
      markerRef.current.dataset.off = h.tOnScreen ? '0' : '1'
      markerRef.current.style.opacity = h.dist < 12 && h.tOnScreen ? '0' : '1'
    }
    if (baseRef.current) {
      baseRef.current.style.left = `${h.bx * 100}%`
      baseRef.current.style.top = `${h.by * 100}%`
      baseRef.current.style.opacity = h.bOnScreen && h.alt > 25 ? '1' : '0'
    }
  }, [])

  /** Put the score, verdict, name and rank over a frame and make it the share image. */
  const stampCard = useCallback(
    async (
      r: FlightResult,
      v: string,
      name: string,
      rank: number | null,
      frame?: HTMLCanvasElement
    ) => {
      // Only the newest request may set the card: a slower, older one is dropped.
      const seq = ++stampSeq.current
      let blob: Blob | null = null
      try {
        const f = frame ?? frameRef.current ?? engineRef.current?.capture()
        if (!f) return setCardFailed(true)
        frameRef.current = f
        await gameFontsReady()
        blob = await canvasToBlob(
          composeCard({ frame: f, result: r, verdict: v, nickname: name, rank: rank ?? undefined })
        )
      } catch {}
      if (seq !== stampSeq.current) return
      blobRef.current = blob
      setCardFailed(!blob)
      setCardUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return blob ? URL.createObjectURL(blob) : null
      })
    },
    []
  )

  // --- End of flight ---------------------------------------------------------------
  const handleEnd = useCallback(
    (r: FlightResult) => {
      const engine = engineRef.current
      const prefs = prefsRef.current
      if (!engine || !prefs) return
      prefs.flights += 1
      setHasFlown(true)
      const v = verdictFor(r, prefs.flights * 7 + mission * 3 + Math.round(r.distance))
      const key = bestKey(mission, r.mode)
      const prev = prefs.best[key] ?? 0
      const isBest = r.score > prev
      if (isBest) prefs.best[key] = r.score
      savePrefs(prefs)
      setResult(r)
      setVerdict(v)
      setBest(Math.max(prev, r.score))
      setNewBest(isBest && r.score > 0 && prev > 0)
      setShareNote('')
      setScreen('result')
      trackTouchdown('touchdown_end', {
        outcome: r.outcome,
        score: r.score,
        distance: Math.round(r.distance * 10) / 10,
        speed: Math.round(r.touchdownSpeed * 100) / 100,
        fuel: Math.round(r.fuelLeft * 100),
        mode: r.mode,
        mission,
      })
      void stampCard(r, v, nicknameRef.current, null)
    },
    [mission, setScreen, stampCard]
  )

  // --- Boot ------------------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    const prefs = loadPrefs()
    prefsRef.current = prefs
    setMode(prefs.mode)
    modeRef.current = prefs.mode
    setMuted(prefs.muted)
    setNickname(prefs.nickname)
    setHasFlown(prefs.flights > 0)
    setBest(prefs.best[bestKey(mission, prefs.mode)] ?? null)
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
    setIsTouch(coarse)
    const audio = new TouchdownAudio()
    audio.muted = prefs.muted
    audioRef.current = audio

    let ro: ResizeObserver | undefined
    ;(async () => {
      try {
        const [{ TouchdownEngine }] = await Promise.all([import('./engine'), gameFontsReady()])
        if (cancelled) return
        const seed = missionSeed(mission)
        const terrain = generateTerrain(seed)
        const engine = new TouchdownEngine(
          canvas,
          terrain,
          {
            onHud: writeHud,
            onCallout: (c) => {
              setCallout(c)
              window.clearTimeout(calloutTimer.current)
              calloutTimer.current = window.setTimeout(() => setCallout(null), 3200)
            },
            onEnd: (r) => handleEnd(r),
          },
          audio,
          { mobile: coarse || window.innerWidth < 760 }
        )
        engineRef.current = engine
        engine.autopilot =
          process.env.NODE_ENV !== 'production' &&
          new URLSearchParams(window.location.search).get('autopilot') === '1'
        if (engine.autopilot) (window as any).__touchdown = engine
        // The start screen is the same view whatever mode is saved.
        engine.prepare(MODES.easy, lateralOffsetFor(seed))
        engine.run()
        ro = new ResizeObserver(() => engine.resize())
        ro.observe(canvas)
        setScreen('start')
      } catch (err) {
        console.error('Touchdown failed to start', err)
        if (!cancelled) setScreen('error')
      }
    })()

    return () => {
      cancelled = true
      ro?.disconnect()
      window.clearTimeout(calloutTimer.current)
      window.clearTimeout(keysTimer.current)
      engineRef.current?.dispose()
      engineRef.current = null
      audio.dispose()
      setCardUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
      setPhotoUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
    }
    // Boot once per mission; handlers are stable refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mission])

  // --- Actions ----------------------------------------------------------------------
  const fly = useCallback(
    (retry: boolean) => {
      const engine = engineRef.current
      if (!engine) return
      // Nothing from the last flight (a save in progress, its card) may show on this one.
      flightId.current++
      stampSeq.current++
      setSaving(false)
      setCardFailed(false)
      audioRef.current?.unlock()
      const m = modeRef.current
      engine.prepare(MODES[m], lateralOffsetFor(missionSeed(mission)))
      engine.start()
      setResult(null)
      setCallout(null)
      setShowCard(false)
      setLeaving(false)
      burnedRef.current = false
      setKeysFaded(false)
      window.clearTimeout(keysTimer.current)
      keysTimer.current = window.setTimeout(() => setKeysFaded(true), 7000)
      setWouldRank(null)
      setSavedRank(null)
      savedRankRef.current = null
      setBoardNote('')
      setBurnHint(true)
      blobRef.current = null
      frameRef.current = null
      setCardUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
      setPhotoUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
      setScreen('flying')
      trackTouchdown(retry ? 'touchdown_retry' : 'touchdown_start', { mode: m, mission })
      if (retry) trackTouchdown('touchdown_start', { mode: m, mission })
    },
    [mission, setScreen]
  )

  const changeMode = useCallback(
    (m: ModeId) => {
      setMode(m)
      modeRef.current = m
      const prefs = prefsRef.current
      if (prefs) {
        prefs.mode = m
        savePrefs(prefs)
        setBest(prefs.best[bestKey(mission, m)] ?? null)
      }
    },
    [mission]
  )

  const toggleMute = useCallback(() => {
    setMuted((was) => {
      const next = !was
      audioRef.current?.setMuted(next)
      if (prefsRef.current) {
        prefsRef.current.muted = next
        savePrefs(prefsRef.current)
      }
      return next
    })
  }, [])

  const shareUrl = useCallback(() => {
    const r = result
    const q = r
      ? challengeQuery({ mission, score: r.score, mode: r.mode, nickname: nicknameRef.current })
      : ''
    return `${window.location.origin}${SHARE_PATH}${q ? `?${q}` : ''}`
  }, [mission, result])

  const share = useCallback(async () => {
    if (!result) return
    const text = shareText(result, savedRankRef.current ?? undefined)
    const url = shareUrl()
    const method = await shareCard({ blob: blobRef.current, text, url, preferSheet: isTouch })
    if (method === 'cancelled') return
    trackTouchdown('touchdown_share', {
      method,
      mode: result.mode,
      outcome: result.outcome,
      mission,
    })
    if (method === 'clipboard') {
      setShareNote('Image copied. Paste it into your post with Ctrl+V (⌘V on a Mac).')
    } else if (method === 'fallback') {
      setModal('card')
      setShowCard(true)
      setShareNote('')
    } else {
      setShareNote('')
    }
  }, [isTouch, mission, result, shareUrl])

  // --- Leaderboard --------------------------------------------------------------
  // Only today's map has a live board; a replayed older map does not post.
  const boardLive = mission === today
  const loadBoard = useCallback(
    async (m: ModeId, score?: number) => {
      if (!boardLive) return null
      try {
        const q = new URLSearchParams({ m: String(mission), mode: m })
        if (score && score > 0) q.set('score', String(score))
        const res = await fetch(`/api/touchdown/leaderboard?${q.toString()}`)
        if (!res.ok) return null
        const data = (await res.json()) as BoardResponse
        if (modeRef.current === m) setBoard(data)
        return data
      } catch {
        return null
      }
    },
    [boardLive, mission]
  )
  // Start screen: show the board for the selected mode.
  useEffect(() => {
    if (screen !== 'start') return
    // If this board can't be read, don't leave the other difficulty's scores under this one.
    void loadBoard(mode).then((data) => {
      if (!data && modeRef.current === mode) setBoard((old) => (old?.mode === mode ? old : null))
    })
  }, [screen, mode, loadBoard])
  // Result screen: where would this score rank?
  useEffect(() => {
    if (screen !== 'result' || !result || result.score <= 0) return
    if (engineRef.current?.autopilot) return
    let stale = false
    void loadBoard(result.mode, result.score).then((data) => {
      if (!stale && data?.enabled && data.rank) setWouldRank(data.rank)
    })
    return () => {
      stale = true
    }
  }, [screen, result, loadBoard])

  const saveScore = useCallback(async () => {
    if (!result || saving) return
    const name = cleanBoardName(nameInputRef.current?.value ?? nicknameRef.current)
    if (name.length < 2) {
      setBoardNote('Enter a name to save your score.')
      nameInputRef.current?.focus()
      return
    }
    setSaving(true)
    setBoardNote('')
    const flight = flightId.current
    try {
      const res = await fetch('/api/touchdown/leaderboard', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mission,
          mode: result.mode,
          name,
          replay: engineRef.current?.tapeBase64() ?? '',
        }),
      })
      const data = (await res.json()) as BoardResponse
      // The player has already flown again: this answer belongs to the last flight.
      if (flight !== flightId.current) return
      if (!res.ok || data.error || !data.enabled) {
        setBoardNote(data.error || 'Could not save your score. Try again.')
        return
      }
      setBoard(data)
      if (data.verifiedScore !== undefined && Math.abs(data.verifiedScore - result.score) > 1) {
        setBoardNote(`Saved with a verified score of ${formatScore(data.verifiedScore)}.`)
      }
      const rank = data.rank ?? null
      setSavedRank(rank)
      savedRankRef.current = rank
      // Remember the name and re-stamp the share card with name and rank.
      setNickname(name)
      nicknameRef.current = name
      if (prefsRef.current) {
        prefsRef.current.nickname = name
        savePrefs(prefsRef.current)
      }
      await stampCard(result, verdict, name, rank)
    } catch {
      if (flight === flightId.current) {
        setBoardNote('Could not reach the leaderboard. Try again.')
      }
    } finally {
      if (flight === flightId.current) setSaving(false)
    }
  }, [mission, result, saving, stampCard, verdict])

  const saveNickname = useCallback(
    async (raw: string) => {
      const nick = cleanNickname(raw)
      setNickname(nick)
      if (prefsRef.current) {
        prefsRef.current.nickname = nick
        savePrefs(prefsRef.current)
      }
      if (result) await stampCard(result, verdict, nick, savedRankRef.current)
    },
    [result, stampCard, verdict]
  )

  /**
   * Take a photo of the scene exactly as the player has framed it. It is
   * copied to the clipboard, offered for saving, and becomes the image on the
   * share card.
   */
  const takePhoto = useCallback(async () => {
    const engine = engineRef.current
    if (!engine || !result) return
    let raw: HTMLCanvasElement
    try {
      raw = engine.photo()
    } catch {
      return
    }
    const stamped = document.createElement('canvas')
    stamped.width = raw.width
    stamped.height = raw.height
    stamped.getContext('2d')!.drawImage(raw, 0, 0)
    // Hand the clipboard a promise so the write still counts as part of this tap.
    const photoBlob = gameFontsReady().then(() => canvasToBlob(stampPhoto(stamped)))
    const copied = await copyImage(photoBlob)
    const blob = await photoBlob
    setPhotoUrl((old) => {
      if (old) URL.revokeObjectURL(old)
      return blob ? URL.createObjectURL(blob) : null
    })
    await stampCard(result, verdict, nicknameRef.current, savedRankRef.current, raw)
    setShareNote(
      copied
        ? 'Photo copied. It is now your share image too.'
        : 'This photo is now your share image.'
    )
    setModal('photo')
    setShowCard(true)
    trackTouchdown('touchdown_share', {
      method: 'photo',
      mode: result.mode,
      outcome: result.outcome,
      mission,
    })
  }, [mission, result, stampCard, verdict])

  // --- Input ------------------------------------------------------------------------
  const dialogUrl = modal === 'photo' ? photoUrl : cardUrl
  const dialogOpen = showCard && !!dialogUrl && screen === 'result'
  const dialogOpenRef = useRef(false)
  dialogOpenRef.current = dialogOpen
  const pushInput = useCallback(() => {
    for (const name of ['up', 'down', 'left', 'right', 'burn'] as const) {
      const el = keyEls.current[name]
      if (el) el.dataset.on = keys.current[name] ? '1' : '0'
    }
    const engine = engineRef.current
    if (!engine || engine.autopilot) return
    const k = keys.current
    const t = touch.current
    const kx = (k.right ? 1 : 0) - (k.left ? 1 : 0)
    const ky = (k.up ? 1 : 0) - (k.down ? 1 : 0)
    const keyed = kx !== 0 || ky !== 0
    engine.setControl(
      keyed ? kx : t.x,
      keyed ? ky : t.y,
      k.burn || t.burn,
      !keyed && (t.x !== 0 || t.y !== 0)
    )
    if ((k.burn || t.burn) && !burnedRef.current && screenRef.current === 'flying') {
      burnedRef.current = true
      setBurnHint(false)
    }
  }, [])

  useEffect(() => {
    const set = (e: KeyboardEvent, down: boolean) => {
      if (dialogOpenRef.current) return
      if (down && (e.metaKey || e.ctrlKey || e.altKey)) return
      // In a flight every key is a flight control. Otherwise a focused button or field keeps its own.
      if (screenRef.current !== 'flying' && keyBelongsToControl(e.target, e.code)) return
      const k = keys.current
      let handled = true
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          k.left = down
          break
        case 'ArrowRight':
        case 'KeyD':
          k.right = down
          break
        case 'ArrowUp':
        case 'KeyW':
          k.up = down
          break
        case 'ArrowDown':
        case 'KeyS':
          k.down = down
          break
        case 'Space':
          k.burn = down
          if (down && !e.repeat) {
            if (screenRef.current === 'start') fly(false)
            else if (screenRef.current === 'result') fly(true)
          }
          break
        case 'Enter':
          if (down && !e.repeat) {
            if (screenRef.current === 'start') fly(false)
            else if (screenRef.current === 'result') fly(true)
            else handled = false
          }
          break
        case 'KeyR':
          if (down && !e.repeat && screenRef.current !== 'start' && screenRef.current !== 'loading')
            fly(true)
          break
        case 'KeyM':
          if (down && !e.repeat) toggleMute()
          break
        case 'KeyQ':
          if (down) engineRef.current?.orbit(-0.12, 0)
          break
        case 'KeyE':
          if (down) engineRef.current?.orbit(0.12, 0)
          break
        case 'KeyP':
          if (down && !e.repeat && screenRef.current === 'result') void takePhoto()
          break
        case 'KeyC':
          if (down && !e.repeat) engineRef.current?.resetCamera()
          break
        default:
          handled = false
      }
      if (handled) e.preventDefault()
      pushInput()
    }
    const down = (e: KeyboardEvent) => set(e, true)
    const up = (e: KeyboardEvent) => set(e, false)
    const blur = () => {
      keys.current = { left: false, right: false, up: false, down: false, burn: false }
      touch.current = { x: 0, y: 0, burn: false }
      pushInput()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [fly, pushInput, takePhoto, toggleMute])

  // Drag anywhere on the scene to look around; wheel or pinch to zoom.
  const look = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinch = useRef(0)
  const onLookDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    look.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    pinch.current = 0
  }
  const onLookMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const prev = look.current.get(e.pointerId)
    if (!prev) return
    const engine = engineRef.current
    if (look.current.size >= 2) {
      look.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a, b] = [...look.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch.current > 0 && d > 0) engine?.zoom(pinch.current / d)
      pinch.current = d
      return
    }
    engine?.orbit((e.clientX - prev.x) * 0.006, (e.clientY - prev.y) * 0.005)
    prev.x = e.clientX
    prev.y = e.clientY
  }
  const onLookUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    look.current.delete(e.pointerId)
    pinch.current = 0
  }
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      engineRef.current?.zoom(Math.exp(e.deltaY * 0.0012))
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => canvas.removeEventListener('wheel', wheel)
  }, [])

  // Touch stick: appears where the thumb lands, anywhere on the left side.
  const stickOrigin = useRef<{ id: number; x: number; y: number } | null>(null)
  const STICK_R = 56
  const onStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickOrigin.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    stickOrigin.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    if (stickRef.current) {
      stickRef.current.style.left = `${e.clientX - rect.left}px`
      stickRef.current.style.top = `${e.clientY - rect.top}px`
      stickRef.current.style.opacity = '1'
    }
  }
  const onStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const o = stickOrigin.current
    if (!o || o.id !== e.pointerId) return
    let dx = (e.clientX - o.x) / STICK_R
    let dy = (e.clientY - o.y) / STICK_R
    const m = Math.hypot(dx, dy)
    if (m > 1) {
      dx /= m
      dy /= m
    }
    touch.current.x = dx
    touch.current.y = -dy
    if (knobRef.current)
      knobRef.current.style.transform = `translate(${dx * STICK_R}px, ${dy * STICK_R}px)`
    pushInput()
  }
  const onStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const o = stickOrigin.current
    if (!o || o.id !== e.pointerId) return
    stickOrigin.current = null
    touch.current.x = 0
    touch.current.y = 0
    if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)'
    if (stickRef.current) stickRef.current.style.opacity = '0.6'
    pushInput()
  }
  const burnDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    touch.current.burn = true
    pushInput()
  }
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const update = () => setWide(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  // The stick and Burn unmount when a flight ends: a thumb still down never sends
  // its pointer-up, and a key let go with a button focused is not read. Clear both
  // whenever we are not flying, so the next flight never starts with the engine on.
  // Also silence and clear input when the tab is hidden.
  useEffect(() => {
    if (screen === 'flying') return
    stickOrigin.current = null
    keys.current = { left: false, right: false, up: false, down: false, burn: false }
    touch.current = { x: 0, y: 0, burn: false }
    pushInput()
  }, [screen, pushInput])
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        keys.current = { left: false, right: false, up: false, down: false, burn: false }
        touch.current = { x: 0, y: 0, burn: false }
        stickOrigin.current = null
        pushInput()
        audioRef.current?.suspend()
      } else {
        audioRef.current?.resume()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [pushInput])

  const burnUp = () => {
    touch.current.burn = false
    pushInput()
  }

  const flying = screen === 'flying'
  const pro = mode === 'pro'
  const upright = result ? isUpright(result.outcome) : false
  const beatChallenge = !!(challenge && result && result.score > challenge.score)
  const challenger = challenge?.nickname || 'Your challenger'
  const canSave = !!(board?.enabled && boardLive && result && result.score > 0)

  const boardView = (rows: number, highlight?: string) => (
    <GameBoard
      board={board}
      player="pilot"
      empty="Nobody has landed today. Be the first on the board."
      highlight={highlight}
      rows={rows}
    />
  )

  const sound = <SoundButton muted={muted} onToggle={toggleMute} />

  const scoreRows = (r: FlightResult): ScoreRow[] => [
    ...(r.condition > 0
      ? [
          { label: 'Soft', value: formatScore(r.parts.softness), of: 400 },
          { label: 'Accuracy', value: formatScore(r.parts.accuracy), of: 400 },
          { label: 'Target', value: formatScore(r.parts.bullseye), of: 150 },
          { label: 'Fuel left', value: formatScore(r.parts.fuel), of: 200 },
          { label: 'Level', value: formatScore(r.parts.level), of: 100 },
        ]
      : []),
    ...(r.condition > 0 && r.condition < 1
      ? [{ label: r.conditionLabel, value: `×${r.condition}`, tone: 'warn' as const }]
      : []),
    ...(r.condition > 0 && r.mode === 'pro'
      ? [{ label: 'Pro', value: `×${MODES.pro.scoreMultiplier}` }]
      : []),
    ...(r.baseDamage > 0
      ? [
          {
            label: `${r.baseDamage} ${
              r.baseDamage === 1 ? 'building' : 'buildings'
            } hit at Moon Base Zero`,
            value: `−${formatScore(r.penalty)}`,
            tone: 'bad' as const,
          },
        ]
      : []),
  ]

  return (
    <div className={`${home.root} ${styles.page}`}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-label="The scene: a lander above the Moon"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        onDoubleClick={() => engineRef.current?.resetCamera()}
      />
      {(flying || screen === 'result') && <h1 className="sr-only">{TOUCHDOWN.title}</h1>}

      <p className={styles.day} data-flying={flying}>
        Landing site {mission}, {dayLabel(mission)}
      </p>

      {!flying && !leaving && (
        <div className={styles.tools} data-result={screen === 'result'}>
          {screen === 'result' && !dialogOpen && <PhotoButton onPhoto={() => void takePhoto()} />}
          {sound}
        </div>
      )}

      {/* ------------------------------ HUD ------------------------------ */}
      <div className={styles.hud} data-on={flying} aria-hidden={!flying}>
        <div className={styles.strip}>
          <dl className={styles.readouts}>
            <Readout label="Height" unit="m" valueRef={altRef} big />
            <Readout label="Vertical" unit="m/s" valueRef={vsRef} />
            <Readout label="Sideways" unit="m/s" valueRef={hsRef} />
            <Readout label="Tilt" unit="°" valueRef={tiltRef} />
          </dl>
          <dl className={styles.status}>
            <Meter
              label="Fuel"
              valueRef={fuelTextRef}
              barRef={fuelRef}
              initial={`${MODES[mode].fuelSeconds} s`}
              full
            />
            <div className={styles.facts}>
              <div>
                <dt>To target</dt>
                <dd>
                  <span ref={distRef}>–</span> m
                </dd>
              </div>
              {pro && (
                <div>
                  <dt>Pro</dt>
                </div>
              )}
            </div>
            {flying && sound}
          </dl>
        </div>
        <div className={styles.under}>
          <p ref={promptRef} className={styles.prompt} />
        </div>
        <div ref={markerRef} data-off="0" className={styles.marker}>
          <span>Target</span>
        </div>
        <div ref={baseRef} className={styles.place3d}>
          <span>Moon Base Zero</span>
        </div>
      </div>

      {!isTouch && (flying || (wide && screen === 'start')) && (
        <KeyGuide
          keyEls={keyEls}
          move="Tilt"
          actions={[{ name: 'burn', keyLabel: 'Space', does: 'Burn' }]}
          note={
            <>
              Drag to look, scroll to zoom
              <br />R to restart, M for sound
            </>
          }
          faded={flying && keysFaded}
        />
      )}

      {/* First thing a desktop player sees in flight: how to fire the engine. */}
      {flying && burnHint && !isTouch && !engineRef.current?.autopilot && (
        <div className={styles.firstMove}>
          <p>
            Hold <kbd className={styles.key}>Space</kbd> to fire the engine
          </p>
          <p>The arrow keys tilt the lander. Tilt back and burn to brake.</p>
        </div>
      )}

      <Ticker
        from="Mission control"
        text={callout?.text}
        tone={callout?.tone}
        shown={!!callout && flying}
        isTouch={isTouch}
      />

      {/* ------------------------------ Touch controls ------------------------------ */}
      {isTouch && flying && (
        <>
          <TouchStick
            label="Tilt"
            stickRef={stickRef}
            knobRef={knobRef}
            rest={{ left: '38%', top: '72%' }}
            onPointerDown={onStickDown}
            onPointerMove={onStickMove}
            onPointerUp={onStickUp}
          />
          <HoldButton kind="main" onDown={burnDown} onUp={burnUp}>
            Burn
          </HoldButton>
        </>
      )}

      {/* ------------------------------ Start screen ------------------------------ */}
      {(screen === 'start' || screen === 'loading' || screen === 'error') && (
        <GameStart
          game={TOUCHDOWN}
          state={screen === 'start' ? 'ready' : screen}
          notes={
            <>
              {challenge && (
                <p className={styles.note} data-tone="warn">
                  Beat {challenge.nickname ? `${challenge.nickname}’s` : 'a friend’s'}{' '}
                  {formatScore(challenge.score)}
                  {challenge.mode === 'pro' ? ' on Pro' : ''}, on the same landing site.
                </p>
              )}
              {mission !== today && (
                <p className={styles.note}>
                  This is the site from {dayLabel(mission)}.{' '}
                  <a href={SHARE_PATH}>Play today&apos;s landing site</a>
                </p>
              )}
            </>
          }
          mode={mode}
          onMode={changeMode}
          modeNote={
            <>
              {pro
                ? `Nothing levels the lander for you. It keeps turning until you stop it. Points ×${MODES.pro.scoreMultiplier}.`
                : 'The lander levels itself when you let go.'}
              {isTouch ? ' Left thumb tilts, right thumb burns.' : ''}
            </>
          }
          startLabel={hasFlown ? 'Land again' : 'Land'}
          onStart={() => fly(false)}
          after={
            <>
              {!!best && (
                <p className={styles.quiet}>
                  Your best {mission === today ? 'today' : 'on this site'}: {formatScore(best)}
                </p>
              )}
              {board?.enabled &&
                (wide ? (
                  boardView(8, nickname)
                ) : (
                  <Fold title="Today’s leaderboard">{boardView(5, nickname)}</Fold>
                ))}
            </>
          }
        />
      )}

      {/* ------------------------------ Result ------------------------------ */}
      {screen === 'result' && result && leaving && (
        <p className={styles.leaving} role="status">
          Flying to Moon Base Zero…
        </p>
      )}

      {screen === 'result' && result && !leaving && (
        <GameResult
          wide={wide}
          isTouch={isTouch}
          headline={`${outcomeHeadline(result)}${result.mode === 'pro' ? ' · Pro' : ''}`}
          tone={upright && !result.baseDamage ? 'good' : 'bad'}
          score={formatScore(result.score)}
          newBest={newBest}
          verdict={verdict}
          detail={bragLine(result)}
          notes={
            challenge && challenge.mission === mission ? (
              <p className={styles.note} data-tone={beatChallenge ? 'good' : 'warn'}>
                {beatChallenge
                  ? `You beat ${challenger}’s ${formatScore(challenge.score)}.`
                  : `${challenger} still leads with ${formatScore(challenge.score)}.`}
              </p>
            ) : null
          }
          breakdown={<ScoreRows rows={scoreRows(result)} />}
          save={
            <NameSave
              canSave={canSave}
              savedRank={savedRank}
              wouldRank={wouldRank}
              saving={saving}
              note={boardNote}
              name={nickname}
              inputRef={nameInputRef}
              onSave={() => void saveScore()}
              onName={(name) => void saveNickname(name)}
            />
          }
          board={boardLive && boardView(wide ? 5 : 3, savedRank !== null ? nickname : undefined)}
          imageUrl={cardUrl}
          imageFailed={cardFailed}
          onImage={() => {
            setModal('card')
            setShowCard(true)
          }}
          shareLabel={`Share your ${
            upright ? 'landing' : result.outcome === 'crashed' ? 'crater' : 'wreck'
          }`}
          onShare={() => void share()}
          shareNote={shareNote}
          race={
            <RacePanel
              goalId={TOUCHDOWN_RACE_GOAL_ID}
              question="Who will be next to land upright on the Moon?"
              onOpen={() =>
                trackTouchdown('touchdown_odds_click', {
                  mode: result.mode,
                  outcome: result.outcome,
                })
              }
            />
          }
          links={
            <Link
              href={`/moonbase?race=${TOUCHDOWN_RACE_GOAL_ID}`}
              onClick={(e) => {
                trackTouchdown('touchdown_moonbase_click', {
                  mode: result.mode,
                  outcome: result.outcome,
                })
                const engine = engineRef.current
                if (!engine || e.metaKey || e.ctrlKey) return
                // Hand the camera from the lander to the base, then open the sim.
                e.preventDefault()
                setLeaving(true)
                engine.flyToBase(() => void router.push(`/moonbase?race=${TOUCHDOWN_RACE_GOAL_ID}`))
              }}
              className={home.link}
            >
              Explore Moon Base Zero
              <Arrow className={home.linkArrow} />
            </Link>
          }
          againLabel="Land again"
          onAgain={() => fly(true)}
          mode={mode}
          onMode={changeMode}
        />
      )}

      {dialogOpen && result && dialogUrl && (
        <GameImageDialog
          title={modal === 'photo' ? 'Your photo' : 'Your result'}
          url={dialogUrl}
          alt={modal === 'photo' ? 'Your Touchdown photo' : 'Your Touchdown result card'}
          fileName={modal === 'photo' ? 'touchdown-photo.png' : 'touchdown.png'}
          postUrl={xIntentUrl(shareText(result, savedRank ?? undefined), shareUrl())}
          isTouch={isTouch}
          onClose={() => setShowCard(false)}
        />
      )}
    </div>
  )
}
