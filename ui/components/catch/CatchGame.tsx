/**
 * Catch game shell: start screen, flight HUD, input and the end-of-flight
 * card. No three.js in React state: the engine owns the scene and the loop,
 * and writes the HUD straight into DOM refs so a flight never re-renders React.
 *
 * After the flight: the score card with name save, today's leaderboard, the
 * share image and photo, the real-race panel for Starship HLS, and the ways on.
 */
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { trackCatch } from '@/lib/analytics/ga4'
import { conditionsFor } from '@/lib/catch/conditions'
import { cleanBoardName, type CatchBoardResponse } from '@/lib/catch/leaderboard'
import { MODES, type ModeId } from '@/lib/catch/modes'
import {
  CATCH_POINTS,
  DAMAGE_COST,
  DITCH_POINTS,
  FUEL_POINTS,
  NEAR_MISS_POINTS,
  SOFT_POINTS,
  SPLASHDOWN_POINTS,
  type FlightResult,
} from '@/lib/catch/scoring'
import {
  SHARE_PATH,
  canvasToBlob,
  challengeQuery,
  cleanNickname,
  composeCard,
  copyImage,
  shareCard,
  shareText,
  stampPhoto,
  xIntentUrl,
  type Challenge,
} from '@/lib/catch/share'
import { bestKey, loadPrefs, savePrefs, type CatchPrefs } from '@/lib/catch/storage'
import { bragLine, formatScore, outcomeHeadline, verdictFor } from '@/lib/catch/verdicts'
import { gameFontsReady } from '@/lib/games/cardText'
import { dayLabel } from '@/lib/games/dayLabel'
import { keyBelongsToControl } from '@/lib/games/keys'
import { missionNumberFor } from '@/lib/touchdown/mission'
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
import { STARSHIP_CATCH } from '@/components/games/intros'
import { setTone } from '@/components/games/tone'
import { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { TOUCHDOWN_RACE_GOAL_ID } from '@/components/touchdown/TouchdownTeaser'
import { CatchSound } from './audio'
import type { Callout, CatchEngine, HudState } from './engine'

type Screen = 'loading' | 'start' | 'flying' | 'ending' | 'result' | 'error'

const STRUCTURE_NAME: Record<string, string> = {
  tower: 'Launch tower',
  arms: 'Catch arms',
  mount: 'Launch mount',
  tankfarm: 'Tank farm',
  tower2: 'Second tower',
  booster: 'The booster next door',
  mount2: 'Second launch mount',
  plant: 'Ground equipment',
  hopper: 'The old hopper',
  highway: 'Highway 4',
}

// The odds panel pulls in the chain reader: load it only when a flight has ended.
const RacePanel = dynamic(() => import('@/components/games/RacePanel'), {
  ssr: false,
  loading: RaceLoading,
})

/** The ship in this game is the one entered in the race to land on the Moon. */
const HLS_PROJECT_ID = 'spacex-starship-hls'

const fmt = (n: number) => n.toLocaleString('en-US')

export default function CatchGame({ challenge = null }: { challenge?: Challenge | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<CatchEngine | null>(null)
  const [screen, setScreenState] = useState<Screen>('loading')
  const screenRef = useRef<Screen>('loading')
  const setScreen = useCallback((s: Screen) => {
    screenRef.current = s
    setScreenState(s)
  }, [])
  const [mode, setMode] = useState<ModeId>('easy')
  const modeRef = useRef<ModeId>('easy')
  const [isTouch, setIsTouch] = useState(false)
  const [callout, setCallout] = useState<Callout | null>(null)
  const calloutTimer = useRef(0)
  const [result, setResult] = useState<FlightResult | null>(null)
  const [burnHint, setBurnHint] = useState(false)
  const audioRef = useRef<CatchSound | null>(null)
  const [muted, setMuted] = useState(false)
  const toggleMute = useCallback(() => {
    setMuted((was) => {
      const next = !was
      if (audioRef.current) audioRef.current.muted = next
      try {
        window.localStorage.setItem('catch:muted', next ? '1' : '0')
      } catch {}
      return next
    })
  }, [])
  const burnedRef = useRef(false)
  const [keysFaded, setKeysFaded] = useState(false)
  const keysTimer = useRef(0)
  const [mission] = useState(() => missionNumberFor())
  const [conditions] = useState(() => conditionsFor(missionNumberFor()))

  // --- After the flight ---------------------------------------------------------
  const prefsRef = useRef<CatchPrefs | null>(null)
  const [nickname, setNickname] = useState('')
  const nicknameRef = useRef('')
  const [verdict, setVerdict] = useState('')
  const [best, setBest] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)
  const [cardUrl, setCardUrl] = useState<string | null>(null)
  const [cardFailed, setCardFailed] = useState(false)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [modal, setModal] = useState<'card' | 'photo'>('card')
  const [showCard, setShowCard] = useState(false)
  const [shareNote, setShareNote] = useState('')
  /** The frame behind the share card: the end shot, or the player's own photo. */
  const frameRef = useRef<HTMLCanvasElement | null>(null)
  const blobRef = useRef<Blob | null>(null)
  const [board, setBoard] = useState<CatchBoardResponse | null>(null)
  const [wouldRank, setWouldRank] = useState<number | null>(null)
  const [savedRank, setSavedRank] = useState<number | null>(null)
  const savedRankRef = useRef<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [boardNote, setBoardNote] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  /** Wide enough for a panel either side of the scene. */
  const [wide, setWide] = useState(true)
  const flownByBotRef = useRef(false)
  /** Which flight the result screen belongs to: a save or a card that finishes late is dropped. */
  const flightId = useRef(0)
  const stampSeq = useRef(0)
  const cardUrlRef = useRef<string | null>(null)
  const photoUrlRef = useRef<string | null>(null)
  cardUrlRef.current = cardUrl
  photoUrlRef.current = photoUrl
  useEffect(
    () => () => {
      if (cardUrlRef.current) URL.revokeObjectURL(cardUrlRef.current)
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current)
    },
    []
  )

  useEffect(() => {
    const prefs = loadPrefs()
    prefsRef.current = prefs
    setNickname(prefs.nickname)
    nicknameRef.current = prefs.nickname
    setBest(prefs.best[bestKey(mission, modeRef.current)] ?? null)
    const mq = window.matchMedia('(min-width: 1024px)')
    const update = () => setWide(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [mission])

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
      try {
        const f = frame ?? frameRef.current ?? engineRef.current?.capture()
        if (!f) return setCardFailed(true)
        frameRef.current = f
        await gameFontsReady()
        const blob = await canvasToBlob(
          composeCard({ frame: f, result: r, verdict: v, nickname: name, rank: rank ?? undefined })
        )
        if (seq !== stampSeq.current) return
        blobRef.current = blob
        setCardFailed(!blob)
        setCardUrl((old) => {
          if (old) URL.revokeObjectURL(old)
          return blob ? URL.createObjectURL(blob) : null
        })
      } catch {
        if (seq !== stampSeq.current) return
        blobRef.current = null
        setCardFailed(true)
        setCardUrl((old) => {
          if (old) URL.revokeObjectURL(old)
          return null
        })
      }
    },
    []
  )

  const handleEnd = useCallback(
    (r: FlightResult) => {
      const prefs = prefsRef.current ?? loadPrefs()
      prefsRef.current = prefs
      const bot = !!engineRef.current?.autopilot
      flownByBotRef.current = bot
      prefs.flights += 1
      const v = verdictFor(r, prefs.flights * 7 + mission * 3 + Math.round(r.closest))
      const key = bestKey(mission, r.mode)
      const prev = prefs.best[key] ?? 0
      const isBest = !bot && r.score > prev
      if (isBest) prefs.best[key] = r.score
      savePrefs(prefs)
      setResult(r)
      setVerdict(v)
      setBest(Math.max(prev, bot ? 0 : r.score) || null)
      setNewBest(isBest && r.score > 0 && prev > 0)
      setShareNote('')
      setBoardNote('')
      setWouldRank(null)
      setSavedRank(null)
      savedRankRef.current = null
      setScreen('result')
      trackCatch('catch_end', {
        outcome: r.hard ? 'hard_catch' : r.outcome,
        score: r.score,
        speed: Math.round(r.closingSpeed * 100) / 100,
        fuel: Math.round(r.fuelLeft * 100),
        damage: r.damage.length,
        mode: r.mode,
        mission,
      })
      frameRef.current = null
      void stampCard(r, v, nicknameRef.current, null)
    },
    [mission, setScreen, stampCard]
  )
  const handleEndRef = useRef(handleEnd)
  handleEndRef.current = handleEnd

  // HUD refs: written by the engine at 20 Hz without a React render.
  const altRef = useRef<HTMLSpanElement>(null)
  const vsRef = useRef<HTMLSpanElement>(null)
  const hsRef = useRef<HTMLSpanElement>(null)
  const distRef = useRef<HTMLSpanElement>(null)
  const fuelRef = useRef<HTMLDivElement>(null)
  const fuelTextRef = useRef<HTMLElement>(null)
  const promptRef = useRef<HTMLDivElement>(null)
  const markerRef = useRef<HTMLDivElement>(null)
  const guideShipRef = useRef<SVGCircleElement>(null)
  const guideVelRef = useRef<SVGLineElement>(null)
  const armsRef = useRef<HTMLElement>(null)
  const keyEls = useRef<Record<string, HTMLElement | null>>({})

  const writeHud = useCallback((h: HudState) => {
    const cfg = MODES[modeRef.current]
    if (altRef.current)
      altRef.current.textContent = Math.abs(h.above) < 100 ? h.above.toFixed(1) : h.above.toFixed(0)
    if (vsRef.current) {
      vsRef.current.textContent = h.vspeed.toFixed(1)
      const sink = -h.vspeed
      const danger = sink > cfg.pinLimit && h.above < 60
      const warn = sink > 3 + Math.max(0, h.above) * 0.2
      setTone(vsRef.current, danger ? 'bad' : warn ? 'warn' : sink < 3 ? 'good' : '')
    }
    if (hsRef.current) {
      hsRef.current.textContent = h.hspeed.toFixed(1)
      setTone(
        hsRef.current,
        h.above >= 30 ? '' : h.hspeed > 4 ? 'bad' : h.hspeed > 1.5 ? 'warn' : 'good'
      )
    }
    if (distRef.current)
      distRef.current.textContent = h.dist < 100 ? h.dist.toFixed(1) : h.dist.toFixed(0)
    if (fuelRef.current) {
      fuelRef.current.style.transform = `scaleX(${Math.max(0, h.fuel)})`
      setTone(fuelRef.current, h.fuel < 0.15 ? 'bad' : h.fuel < 0.3 ? 'warn' : 'good')
    }
    if (fuelTextRef.current)
      fuelTextRef.current.textContent = `${Math.round(h.fuel * cfg.fuelSeconds)} s`
    if (armsRef.current) {
      armsRef.current.textContent = h.armsClosing ? 'Closing' : 'Open'
      setTone(armsRef.current, h.armsClosing ? 'good' : '')
    }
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
      markerRef.current.style.opacity = h.dist < 14 && h.tOnScreen ? '0' : '1'
    }
    // Top view: where the ship is over the arms, and which way it is drifting.
    if (guideShipRef.current && guideVelRef.current) {
      const gx = Math.max(-22, Math.min(22, h.across))
      const gy = Math.max(-30, Math.min(44, -h.along))
      const ok = h.dist < 2.5
      guideShipRef.current.setAttribute('cx', gx.toFixed(1))
      guideShipRef.current.setAttribute('cy', gy.toFixed(1))
      guideShipRef.current.style.fill = ok
        ? 'var(--good)'
        : h.dist < 7
        ? 'var(--sun)'
        : 'var(--ink)'
      guideVelRef.current.setAttribute('x1', gx.toFixed(1))
      guideVelRef.current.setAttribute('y1', gy.toFixed(1))
      guideVelRef.current.setAttribute('x2', (gx + h.vAcross * 1.6).toFixed(1))
      guideVelRef.current.setAttribute('y2', (gy - h.vAlong * 1.6).toFixed(1))
    }
  }, [])

  // --- Boot ------------------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
    setIsTouch(coarse)
    const audio = new CatchSound()
    try {
      audio.muted = window.localStorage.getItem('catch:muted') === '1'
    } catch {}
    setMuted(audio.muted)
    audioRef.current = audio
    let ro: ResizeObserver | undefined
    ;(async () => {
      try {
        const [{ CatchEngine }] = await Promise.all([import('./engine'), gameFontsReady()])
        if (cancelled) return
        const params = new URLSearchParams(window.location.search)
        const dev = process.env.NODE_ENV !== 'production'
        const engine = new CatchEngine(
          canvas,
          conditions,
          {
            onHud: writeHud,
            onCallout: (c) => {
              setCallout(c)
              window.clearTimeout(calloutTimer.current)
              calloutTimer.current = window.setTimeout(() => setCallout(null), 3200)
            },
            onOver: () => setScreen('ending'),
            onEnd: (r) => handleEndRef.current(r),
          },
          audio,
          {
            mobile: coarse || window.innerWidth < 760,
            bloom: !(dev && params.get('bloom') === '0'),
          }
        )
        engineRef.current = engine
        engine.touch = coarse
        engine.autopilot = dev && params.get('autopilot') === '1'
        if (dev) {
          const cam = params.get('cam')
          if (cam) engine.setCamera(cam.split(',').map(Number))
          ;(window as any).__catch = engine
        }
        // The start screen is the same view whatever mode is chosen.
        engine.prepare(MODES.easy)
        engine.run()
        ro = new ResizeObserver(() => engine.resize())
        ro.observe(canvas)
        setScreen('start')
      } catch (e) {
        console.error(e)
        if (!cancelled) setScreen('error')
      }
    })()
    return () => {
      cancelled = true
      ro?.disconnect()
      window.clearTimeout(calloutTimer.current)
      window.clearTimeout(keysTimer.current)
      engineRef.current?.dispose()
      audio.dispose()
      audioRef.current = null
      engineRef.current = null
    }
  }, [conditions, setScreen, writeHud])

  const fly = useCallback(
    (retry?: unknown) => {
      const engine = engineRef.current
      if (!engine) return
      const m = modeRef.current
      trackCatch(retry === true ? 'catch_retry' : 'catch_start', { mode: m, mission })
      if (retry === true) trackCatch('catch_start', { mode: m, mission })
      // A new flight: nothing from the last one (a save in flight, its card, its photo) may show on this one.
      flightId.current++
      stampSeq.current++
      setSaving(false)
      blobRef.current = null
      frameRef.current = null
      setCardUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
      setCardFailed(false)
      setShowCard(false)
      setPhotoUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
      // A tap or key press is the only moment a browser lets sound start.
      audioRef.current?.unlock()
      engine.prepare(MODES[modeRef.current])
      engine.start()
      setResult(null)
      setCallout(null)
      burnedRef.current = false
      setBurnHint(true)
      setKeysFaded(false)
      window.clearTimeout(keysTimer.current)
      keysTimer.current = window.setTimeout(() => setKeysFaded(true), 12000)
      setScreen('flying')
    },
    [mission, setScreen]
  )

  const changeMode = useCallback(
    (m: ModeId) => {
      modeRef.current = m
      setMode(m)
      setBest(prefsRef.current?.best[bestKey(mission, m)] ?? null)
    },
    [mission]
  )

  // --- Sharing ------------------------------------------------------------------
  const shareUrl = useCallback(() => {
    const q = result
      ? challengeQuery({
          mission,
          score: result.score,
          mode: result.mode,
          nickname: nicknameRef.current,
        })
      : ''
    return `${window.location.origin}${SHARE_PATH}${q ? `?${q}` : ''}`
  }, [mission, result])

  const share = useCallback(async () => {
    if (!result) return
    const method = await shareCard({
      blob: blobRef.current,
      text: shareText(result, savedRankRef.current ?? undefined),
      url: shareUrl(),
      preferSheet: isTouch,
    })
    if (method === 'cancelled') return
    trackCatch('catch_share', { method, mode: result.mode, outcome: result.outcome, mission })
    if (method === 'clipboard')
      setShareNote('Image copied. Paste it into your post with Ctrl+V (⌘V on a Mac).')
    else if (method === 'fallback') {
      setModal('card')
      setShowCard(true)
      setShareNote('')
    } else setShareNote('')
  }, [isTouch, mission, result, shareUrl])

  /**
   * Take a photo of the scene exactly as the player has framed it. It is copied
   * to the clipboard, offered for saving, and becomes the image on the share card.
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
    trackCatch('catch_share', {
      method: 'photo',
      mode: result.mode,
      outcome: result.outcome,
      mission,
    })
  }, [mission, result, stampCard, verdict])
  const takePhotoRef = useRef(takePhoto)
  takePhotoRef.current = takePhoto

  // --- Leaderboard ----------------------------------------------------------------
  const loadBoard = useCallback(
    async (m: ModeId, score?: number) => {
      try {
        const q = new URLSearchParams({ m: String(mission), mode: m })
        if (score && score > 0) q.set('score', String(score))
        const res = await fetch(`/api/catch/leaderboard?${q.toString()}`)
        if (!res.ok) return null
        const data = (await res.json()) as CatchBoardResponse
        if (modeRef.current === m) setBoard(data)
        return data
      } catch {
        return null
      }
    },
    [mission]
  )
  // Start screen: the board for the selected mode.
  useEffect(() => {
    if (screen !== 'start') return
    // If this board can't be read, don't leave the other difficulty's scores under this one.
    void loadBoard(mode).then((data) => {
      if (!data && modeRef.current === mode) setBoard((old) => (old?.mode === mode ? old : null))
    })
  }, [screen, mode, loadBoard])
  // Result screen: where would this score rank?
  useEffect(() => {
    if (screen !== 'result' || !result) return
    let stale = false
    void loadBoard(result.mode, flownByBotRef.current ? undefined : result.score).then((data) => {
      if (!stale && data?.enabled && data.rank && result.score > 0 && !flownByBotRef.current)
        setWouldRank(data.rank)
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
      const res = await fetch('/api/catch/leaderboard', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mission,
          mode: result.mode,
          name,
          replay: engineRef.current?.tapeBase64() ?? '',
        }),
      })
      const data = (await res.json()) as CatchBoardResponse
      // The player has already flown again: this answer belongs to the last flight.
      if (flight !== flightId.current) return
      if (!res.ok || data.error || !data.enabled) {
        setBoardNote(data.error || 'Could not save your score. Try again.')
        return
      }
      setBoard((old) => ({ ...data, yesterday: data.yesterday ?? old?.yesterday }))
      if (data.verifiedScore !== undefined && Math.abs(data.verifiedScore - result.score) > 1) {
        setBoardNote(`Saved with a verified score of ${formatScore(data.verifiedScore)}.`)
      }
      const rank = data.rank ?? null
      setSavedRank(rank)
      savedRankRef.current = rank
      setNickname(name)
      nicknameRef.current = name
      if (prefsRef.current) {
        prefsRef.current.nickname = name
        savePrefs(prefsRef.current)
      }
      await stampCard(result, verdict, name, rank)
    } catch {
      if (flight === flightId.current) setBoardNote('Could not reach the leaderboard. Try again.')
    } finally {
      if (flight === flightId.current) setSaving(false)
    }
  }, [mission, result, saving, stampCard, verdict])

  const saveNickname = useCallback(
    async (raw: string) => {
      const nick = cleanNickname(raw)
      setNickname(nick)
      nicknameRef.current = nick
      if (prefsRef.current) {
        prefsRef.current.nickname = nick
        savePrefs(prefsRef.current)
      }
      if (result) await stampCard(result, verdict, nick, savedRankRef.current)
    },
    [result, stampCard, verdict]
  )

  // --- Input ------------------------------------------------------------------------
  const dialogUrl = modal === 'photo' ? photoUrl : cardUrl
  const dialogOpen = showCard && !!dialogUrl && screen === 'result'
  const dialogOpenRef = useRef(false)
  dialogOpenRef.current = dialogOpen
  const keys = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    burn: false,
    arms: false,
  })
  const touch = useRef({ x: 0, y: 0, burn: false, arms: false })
  const pushInput = useCallback(() => {
    for (const name of ['up', 'down', 'left', 'right', 'burn', 'arms'] as const) {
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
      k.arms || t.arms,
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
          if (
            down &&
            !e.repeat &&
            (screenRef.current === 'start' || screenRef.current === 'result')
          )
            fly(screenRef.current === 'result')
          break
        case 'Enter':
          if (screenRef.current === 'flying') k.arms = down
          else if (
            down &&
            !e.repeat &&
            (screenRef.current === 'start' || screenRef.current === 'result')
          )
            fly(screenRef.current === 'result')
          else handled = false
          break
        case 'KeyC':
          k.arms = down
          break
        case 'KeyR':
          if (down && !e.repeat && screenRef.current !== 'start' && screenRef.current !== 'loading')
            fly(true)
          break
        case 'KeyQ':
          if (down) engineRef.current?.orbit(-0.12, 0)
          break
        case 'KeyE':
          if (down) engineRef.current?.orbit(0.12, 0)
          break
        case 'KeyM':
          if (down && !e.repeat) toggleMute()
          break
        case 'KeyV':
          if (down && !e.repeat) engineRef.current?.resetCamera()
          break
        case 'KeyP':
          if (down && !e.repeat && screenRef.current === 'result') void takePhotoRef.current()
          break
        default:
          handled = false
      }
      if (handled) e.preventDefault()
      pushInput()
    }
    const down = (e: KeyboardEvent) => set(e, true)
    const up = (e: KeyboardEvent) => set(e, false)
    const clear = () => {
      keys.current = { left: false, right: false, up: false, down: false, burn: false, arms: false }
      touch.current = { x: 0, y: 0, burn: false, arms: false }
      pushInput()
    }
    const onVisibility = () => {
      if (document.hidden) {
        clear()
        audioRef.current?.suspend()
      } else audioRef.current?.resume()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [fly, pushInput, toggleMute])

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
  const stickRef = useRef<HTMLDivElement>(null)
  const knobRef = useRef<HTMLDivElement>(null)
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
  const hold =
    (name: 'burn' | 'arms', on: boolean) => (e: React.PointerEvent<HTMLButtonElement>) => {
      if (on) e.currentTarget.setPointerCapture(e.pointerId)
      touch.current[name] = on
      pushInput()
    }
  // The stick and buttons unmount when a flight ends; a thumb still down never
  // sends its pointer-up, and a key released after the flight is over (or with a
  // button focused) is not read as flight input. Clear both whenever we are not
  // flying, so nothing held at the end of one flight is still held in the next.
  useEffect(() => {
    if (screen === 'flying') return
    stickOrigin.current = null
    touch.current = { x: 0, y: 0, burn: false, arms: false }
    keys.current = { left: false, right: false, up: false, down: false, burn: false, arms: false }
    pushInput()
  }, [screen, pushInput])

  const flying = screen === 'flying'
  const pro = mode === 'pro'
  const wind = `${conditions.windFrom} at ${(conditions.windSpeed * MODES[mode].windFactor).toFixed(
    0
  )} m/s`

  // Only a flight the player flew can go on the board, and only if it scored.
  const canSave = !!result && result.score > 0 && !!board?.enabled && !flownByBotRef.current
  const challenger = challenge?.nickname || 'Your challenger'
  const beatChallenge = !!result && !!challenge && result.score > challenge.score

  const boardView = (rows: number, highlight?: string) => (
    <GameBoard
      board={board}
      player="pilot"
      empty="Nobody has caught one today. Be the first on the board."
      highlight={highlight}
      rows={rows}
    />
  )

  const sound = <SoundButton muted={muted} onToggle={toggleMute} />

  const good = result?.outcome === 'caught'
  const scoreRows = (r: FlightResult): ScoreRow[] => [
    ...(r.outcome === 'caught'
      ? [
          { label: 'Catch', value: fmt(r.parts.caught), of: CATCH_POINTS },
          { label: 'Soft touch', value: fmt(r.parts.soft), of: SOFT_POINTS },
          { label: 'Fuel left', value: fmt(r.parts.fuel), of: FUEL_POINTS },
        ]
      : [
          { label: 'Near miss', value: fmt(r.parts.near), of: NEAR_MISS_POINTS },
          {
            label: 'Soft landing',
            value: fmt(r.parts.water),
            of: r.outcome === 'ditched' ? DITCH_POINTS : SPLASHDOWN_POINTS,
          },
        ]),
    ...(r.mode === 'pro' ? [{ label: 'Pro', value: `×${MODES.pro.scoreMultiplier}` }] : []),
    ...r.damage.map((id) => ({
      label: `${STRUCTURE_NAME[id] ?? id} hit`,
      value: `−${fmt(DAMAGE_COST[id])}`,
      tone: 'bad' as const,
    })),
  ]

  return (
    <div className={`${home.root} ${styles.page}`}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-label="The scene: a Starship above the launch tower"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        onDoubleClick={() => engineRef.current?.resetCamera()}
      />
      {(flying || screen === 'ending' || screen === 'result') && (
        <h1 className="sr-only">{STARSHIP_CATCH.title}</h1>
      )}

      <p className={styles.day} data-flying={flying}>
        Conditions {mission}, {dayLabel(mission)}
      </p>

      {!flying && (
        <div className={styles.tools} data-result={screen === 'result'}>
          {screen === 'result' && !dialogOpen && <PhotoButton onPhoto={() => void takePhoto()} />}
          {sound}
        </div>
      )}

      {/* ------------------------------ HUD ------------------------------ */}
      <div className={styles.hud} data-on={flying} aria-hidden={!flying}>
        <div className={styles.strip}>
          <dl className={styles.readouts}>
            <Readout label="To arms" unit="m" valueRef={altRef} big />
            <Readout label="Vertical" unit="m/s" valueRef={vsRef} />
            <Readout label="Sideways" unit="m/s" valueRef={hsRef} />
            <Readout label="To ring" unit="m" valueRef={distRef} />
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
                <dt>Arms</dt>
                <dd ref={armsRef}>Open</dd>
              </div>
              <div>
                <dt>Wind</dt>
                <dd>{wind}</dd>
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
          {/* The arms from above: steer the dot into the ring. The tower is nearest the pilot. */}
          <div className={styles.guide} aria-hidden>
            <svg viewBox="-24 -32 48 78">
              <rect x="-6" y="22" width="12" height="12" fill="#7b83b5" />
              <path d="M-5.7 20.5v-36M5.7 20.5v-36" stroke="#b9bfdf" strokeWidth="1.6" />
              <circle cx="0" cy="0" r="5.2" fill="none" stroke="var(--good)" strokeWidth="1.4" />
              <line
                ref={guideVelRef}
                x1="0"
                y1="30"
                x2="0"
                y2="30"
                stroke="#ffffff"
                strokeOpacity="0.8"
                strokeWidth="1"
              />
              <circle ref={guideShipRef} cx="0" cy="30" r="3.6" fill="#ffffff" />
            </svg>
            <p>From above</p>
          </div>
          <p ref={promptRef} className={styles.prompt} />
        </div>
        {/* Hidden until the first reading says where it goes. */}
        <div ref={markerRef} data-off="0" className={styles.marker} style={{ opacity: 0 }}>
          <span>Arms</span>
        </div>
      </div>

      {!isTouch && (flying || (wide && screen === 'start')) && (
        <KeyGuide
          keyEls={keyEls}
          move="Steer"
          actions={[
            { name: 'burn', keyLabel: 'Space', does: 'Burn' },
            ...(pro ? [{ name: 'arms', keyLabel: 'Enter', does: 'Close arms' }] : []),
          ]}
          note={
            <>
              Drag to look, scroll to zoom
              <br />R to restart, M for sound
            </>
          }
          faded={flying && keysFaded}
        />
      )}

      {/* First thing a desktop player sees in flight: how to fire the engines. */}
      {flying && burnHint && !isTouch && !engineRef.current?.autopilot && (
        <div className={styles.firstMove}>
          <p>
            Hold <kbd className={styles.key}>Space</kbd> to fire the engines and brake
          </p>
          <p>Let go to fall. While they burn, ↑ steers toward the tower and ↓ away from it.</p>
        </div>
      )}

      <Ticker
        from="Tower"
        text={callout?.text}
        tone={callout?.tone}
        shown={!!callout && (flying || screen === 'ending')}
        isTouch={isTouch}
      />

      {/* ------------------------------ Touch controls ------------------------------ */}
      {isTouch && flying && (
        <>
          <TouchStick
            label="Steer"
            stickRef={stickRef}
            knobRef={knobRef}
            rest={{ left: '38%', top: '72%' }}
            onPointerDown={onStickDown}
            onPointerMove={onStickMove}
            onPointerUp={onStickUp}
          />
          <HoldButton kind="main" onDown={hold('burn', true)} onUp={hold('burn', false)}>
            Burn
          </HoldButton>
          {pro && (
            <HoldButton kind="second" onDown={hold('arms', true)} onUp={hold('arms', false)}>
              Close arms
            </HoldButton>
          )}
        </>
      )}

      {/* ------------------------------ Start screen ------------------------------ */}
      {(screen === 'start' || screen === 'loading' || screen === 'error') && (
        <GameStart
          game={STARSHIP_CATCH}
          state={screen === 'start' ? 'ready' : screen}
          day={`Today: ${conditions.sky.toLowerCase()}, wind from the ${wind}.`}
          notes={
            challenge && challenge.mission === mission ? (
              <p className={styles.note} data-tone="warn">
                {challenge.nickname || 'A friend'} scored {formatScore(challenge.score)}
                {challenge.mode === 'pro' ? ' on Pro' : ''} today. Beat it.
              </p>
            ) : null
          }
          mode={mode}
          onMode={changeMode}
          modeNote={
            <>
              {pro
                ? `A faster approach, less fuel, and you close the arms yourself. Points ×${MODES.pro.scoreMultiplier}.`
                : 'More fuel, less wind, and the tower closes the arms for you.'}
              {isTouch ? ' Left thumb steers, right thumb holds Burn.' : ''}
            </>
          }
          startLabel="Catch it"
          onStart={() => fly(false)}
          after={
            <>
              {best !== null && best > 0 && (
                <p className={styles.quiet}>Your best today: {formatScore(best)}</p>
              )}
              {board?.enabled &&
                (wide ? (
                  boardView(5, nickname || undefined)
                ) : (
                  <Fold title="Today’s leaderboard">{boardView(5, nickname || undefined)}</Fold>
                ))}
            </>
          }
        />
      )}

      {/* ------------------------------ Result ------------------------------ */}
      {screen === 'result' && result && (
        <GameResult
          wide={wide}
          isTouch={isTouch}
          headline={`${outcomeHeadline(result)}${result.mode === 'pro' ? ' · Pro' : ''}`}
          tone={good ? (result.hard ? 'warn' : 'good') : 'bad'}
          score={fmt(result.score)}
          newBest={newBest}
          verdict={verdict}
          detail={bragLine(result)}
          notes={
            <>
              {result.hard && (
                <p className={styles.note} data-tone="warn">
                  The flaps did the catching, not the pins, so the points are halved.
                </p>
              )}
              {challenge && challenge.mission === mission && (
                <p className={styles.note} data-tone={beatChallenge ? 'good' : 'warn'}>
                  {beatChallenge
                    ? `You beat ${challenger}’s ${formatScore(challenge.score)}.`
                    : `${challenger} still leads with ${formatScore(challenge.score)}.`}
                </p>
              )}
            </>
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
          board={boardView(wide ? 5 : 3, savedRank !== null ? nickname : undefined)}
          imageUrl={cardUrl}
          imageFailed={cardFailed}
          onImage={() => {
            setModal('card')
            setShowCard(true)
          }}
          shareLabel={`Share your ${
            good
              ? 'catch'
              : result.outcome === 'splashdown'
              ? 'splashdown'
              : result.outcome === 'crashed'
              ? 'fireball'
              : 'flight'
          }`}
          onShare={() => void share()}
          shareNote={shareNote}
          race={
            <RacePanel
              goalId={TOUCHDOWN_RACE_GOAL_ID}
              question="Will Starship be next to land upright on the Moon?"
              follow={{ projectId: HLS_PROJECT_ID, name: 'Starship HLS' }}
              onOpen={() =>
                trackCatch('catch_odds_click', { mode: result.mode, outcome: result.outcome })
              }
            />
          }
          links={
            <>
              <Link
                href={`/moonbase?race=${TOUCHDOWN_RACE_GOAL_ID}`}
                onClick={() =>
                  trackCatch('catch_moonbase_click', { mode: result.mode, outcome: result.outcome })
                }
                className={home.link}
              >
                Moon Base Zero
                <Arrow className={home.linkArrow} />
              </Link>
              <Link
                href="/touchdown"
                onClick={() =>
                  trackCatch('catch_touchdown_click', {
                    mode: result.mode,
                    outcome: result.outcome,
                  })
                }
                className={home.link}
              >
                Land on the Moon
                <Arrow className={home.linkArrow} />
              </Link>
            </>
          }
          againLabel="Catch again"
          onAgain={() => fly(true)}
          mode={mode}
          onMode={changeMode}
        />
      )}

      {dialogOpen && result && dialogUrl && (
        <GameImageDialog
          title={modal === 'photo' ? 'Your photo' : 'Your result'}
          url={dialogUrl}
          alt={modal === 'photo' ? 'Your Starship Catch photo' : 'Your Starship Catch result card'}
          fileName={modal === 'photo' ? 'catch-photo.png' : 'catch.png'}
          postUrl={xIntentUrl(shareText(result, savedRank ?? undefined), shareUrl())}
          isTouch={isTouch}
          onClose={() => setShowCard(false)}
        />
      )}
    </div>
  )
}
