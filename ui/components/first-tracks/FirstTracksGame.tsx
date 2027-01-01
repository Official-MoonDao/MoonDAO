/**
 * First Tracks game shell: screens, HUD, input, result layout, sharing and the
 * leaderboard. The 3D scene and the sim loop live in engine.ts; no three.js
 * object is ever held in React state.
 */
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { trackFirstTracks } from '@/lib/analytics/ga4'
import type { DriverKind } from '@/lib/first-tracks/autopilot'
import { siteFor } from '@/lib/first-tracks/day'
import { cleanBoardName, type FirstTracksBoardResponse } from '@/lib/first-tracks/leaderboard'
import { MODES, type ModeId } from '@/lib/first-tracks/modes'
import { BATTERY_PER_LEG, ROUTE_PER_LEG, type RunResult } from '@/lib/first-tracks/scoring'
import {
  canvasToBlob,
  challengeQuery,
  cleanNickname,
  composeCard,
  copyImage,
  SHARE_PATH,
  shareCard,
  shareText,
  stampPhoto,
  xIntentUrl,
  type Challenge,
} from '@/lib/first-tracks/share'
import { PRIZE_METRES, windowSecondsFor } from '@/lib/first-tracks/sim'
import { FINDS, N_TARGETS, RICH_FINDS } from '@/lib/first-tracks/site'
import { bestKey, loadPrefs, savePrefs, type FirstTracksPrefs } from '@/lib/first-tracks/storage'
import {
  bragLine,
  formatScore,
  isGoodOutcome,
  outcomeHeadline,
  verdictFor,
} from '@/lib/first-tracks/verdicts'
import { gameFontsReady } from '@/lib/games/cardText'
import { dayLabel } from '@/lib/games/dayLabel'
import { keyBelongsToControl } from '@/lib/games/keys'
import { missionNumberFor } from '@/lib/touchdown/mission'
import Fold from '@/components/games/Fold'
import styles from '@/components/games/Game.module.css'
import GameBoard from '@/components/games/GameBoard'
import {
  Bar,
  KeyGuide,
  Meter,
  PhotoButton,
  SoundButton,
  Ticker,
  TouchStick,
} from '@/components/games/GameHud'
import GameImageDialog from '@/components/games/GameImageDialog'
import GameResult, { NameSave, ScoreRows, type ScoreRow } from '@/components/games/GameResult'
import GameStart from '@/components/games/GameStart'
import { RaceLoading } from '@/components/games/RaceView'
import { LUNAR_ROVER } from '@/components/games/intros'
import { setTone } from '@/components/games/tone'
import { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { FIRST_TRACKS_RACE_GOAL_ID } from './FirstTracksTeaser'
import { FirstTracksSound } from './audio'
import type { Callout, FirstTracksEngine, HudState } from './engine'

type Screen = 'loading' | 'start' | 'driving' | 'result' | 'error'

const RacePanel = dynamic(() => import('@/components/games/RacePanel'), {
  ssr: false,
  loading: RaceLoading,
})

/** The pictures the image pop-up can show. */
const IMAGES = {
  card: { title: 'Your result', alt: 'Your Lunar Rover result card', file: 'lunar-rover.png' },
  photo: { title: 'Your photo', alt: 'Your Lunar Rover photo', file: 'lunar-rover-photo.png' },
  orbiter: {
    title: 'View from orbit',
    alt: "The orbiter's photo of the landing site with the rover's tracks",
    file: 'lunar-rover-orbiter.png',
  },
}

const fmt = (n: number) => n.toLocaleString('en-US')
const clockText = (s: number) => {
  const sec = Math.ceil(s)
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function FirstTracksGame({ challenge = null }: { challenge?: Challenge | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mapRef = useRef<HTMLCanvasElement>(null)
  const linkRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<FirstTracksEngine | null>(null)
  const [screen, setScreenState] = useState<Screen>('loading')
  const screenRef = useRef<Screen>('loading')
  const setScreen = useCallback((s: Screen) => {
    screenRef.current = s
    setScreenState(s)
  }, [])
  const [mode, setMode] = useState<ModeId>('easy')
  const modeRef = useRef<ModeId>('easy')
  const [isTouch, setIsTouch] = useState(false)
  /** Room for a panel either side of the scene. */
  const [wide, setWide] = useState(true)
  const [callout, setCallout] = useState<Callout | null>(null)
  const calloutTimer = useRef(0)
  const [result, setResult] = useState<RunResult | null>(null)
  const audioRef = useRef<FirstTracksSound | null>(null)
  const [muted, setMuted] = useState(false)
  // A challenge link replays the day it was set on; otherwise it is today's site.
  const [today] = useState(() => missionNumberFor())
  const [mission] = useState(() =>
    challenge && challenge.mission >= 1 && challenge.mission <= missionNumberFor()
      ? challenge.mission
      : missionNumberFor()
  )
  const [site] = useState(() => siteFor(mission))
  const prefsRef = useRef<FirstTracksPrefs | null>(null)
  const [nickname, setNickname] = useState('')
  const nicknameRef = useRef('')
  const [verdict, setVerdict] = useState('')
  const [best, setBest] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)
  const [cardUrl, setCardUrl] = useState<string | null>(null)
  const [cardFailed, setCardFailed] = useState(false)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [showCard, setShowCard] = useState(false)
  const [modal, setModal] = useState<'card' | 'photo' | 'orbiter'>('card')
  const [shotUrl, setShotUrl] = useState<string | null>(null)
  const frameRef = useRef<HTMLCanvasElement | null>(null)
  const [holdLabel, setHoldLabel] = useState('')
  const [shareNote, setShareNote] = useState('')
  const blobRef = useRef<Blob | null>(null)
  const [board, setBoard] = useState<FirstTracksBoardResponse | null>(null)
  const [wouldRank, setWouldRank] = useState<number | null>(null)
  const [savedRank, setSavedRank] = useState<number | null>(null)
  const savedRankRef = useRef<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [boardNote, setBoardNote] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const botRef = useRef(false)
  const runId = useRef(0)
  const stampSeq = useRef(0)
  const [keysFaded, setKeysFaded] = useState(false)
  const keysTimer = useRef(0)
  const [hint, setHint] = useState('')
  const [onLander, setOnLander] = useState(true)

  const toggleMute = useCallback(() => {
    const a = audioRef.current
    if (!a) return
    a.unlock()
    a.muted = !a.muted
    setMuted(a.muted)
    try {
      window.localStorage.setItem('first-tracks:muted', a.muted ? '1' : '0')
    } catch {}
  }, [])

  useEffect(() => {
    const prefs = loadPrefs()
    prefsRef.current = prefs
    setNickname(prefs.nickname)
    nicknameRef.current = prefs.nickname
    setBest(prefs.best[bestKey(mission, 'easy')] ?? null)
  }, [mission])

  useEffect(() => {
    const update = () => {
      setWide(window.innerWidth >= 1024 && window.innerHeight >= 560)
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  /** Put the score, verdict, name and rank over the 3D shot of the drive and make it the share image. */
  const stampCard = useCallback(
    async (r: RunResult, name: string, rank: number | null, photo?: HTMLCanvasElement) => {
      // Only the newest request may set the card: a slower, older one is dropped.
      const seq = ++stampSeq.current
      try {
        const frame = photo ?? frameRef.current ?? engineRef.current?.getShot()
        if (!frame) return setCardFailed(true)
        frameRef.current = frame
        await gameFontsReady()
        const blob = await canvasToBlob(
          composeCard({ frame, result: r, nickname: name, rank: rank ?? undefined })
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
        frameRef.current = null
        setShotUrl((old) => {
          if (old) URL.revokeObjectURL(old)
          return null
        })
        setCardUrl((old) => {
          if (old) URL.revokeObjectURL(old)
          return null
        })
      }
    },
    []
  )

  const handleEnd = useCallback(
    (r: RunResult) => {
      const prefs = prefsRef.current ?? loadPrefs()
      prefsRef.current = prefs
      const bot = botRef.current
      prefs.runs += 1
      const v = verdictFor(r, prefs.runs * 7 + mission * 3 + Math.round(r.metres))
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
      trackFirstTracks('first_tracks_end', {
        outcome: r.outcome,
        score: r.score,
        targets: r.imaged,
        metres: Math.round(r.metres),
        battery: Math.round(r.batteryLeft * 100),
        first_tracks: r.firstTracks,
        mode: r.mode,
        mission,
      })
      const photo = engineRef.current?.getPhoto()
      if (photo) {
        void canvasToBlob(photo).then((blob) => {
          setPhotoUrl((old) => {
            if (old) URL.revokeObjectURL(old)
            return blob ? URL.createObjectURL(blob) : null
          })
        })
      }
      frameRef.current = null
      void stampCard(r, nicknameRef.current, null)
    },
    [mission, setScreen, stampCard]
  )
  const handleEndRef = useRef(handleEnd)
  handleEndRef.current = handleEnd

  // HUD refs: written by the engine about 12 times a second without a React render.
  const clockRef = useRef<HTMLElement>(null)
  const clockLabelRef = useRef<HTMLSpanElement>(null)
  const odoRef = useRef<HTMLSpanElement>(null)
  const odoBarRef = useRef<HTMLDivElement>(null)
  const sciRef = useRef<HTMLSpanElement>(null)
  const sciBarRef = useRef<HTMLDivElement>(null)
  const battRef = useRef<HTMLSpanElement>(null)
  const battBarRef = useRef<HTMLDivElement>(null)
  const sinkRef = useRef<HTMLDivElement>(null)
  const sinkBarRef = useRef<HTMLDivElement>(null)
  const holdRef = useRef<HTMLDivElement>(null)
  const holdBarRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef('')
  const holdLabelRef = useRef('')
  const baseRef = useRef<HTMLDivElement>(null)
  const landerRef = useRef(true)
  const keyEls = useRef<Record<string, HTMLElement | null>>({})

  const writeHud = useCallback((h: HudState) => {
    if (clockRef.current) {
      clockRef.current.textContent = clockText(h.clock)
      setTone(clockRef.current, h.clockRunning && h.clock < 10 ? 'warn' : '')
    }
    if (clockLabelRef.current)
      clockLabelRef.current.textContent =
        h.clockRunning || h.off ? 'Comms window' : 'Clock starts off the lander'
    if (odoRef.current)
      odoRef.current.textContent =
        h.metres >= PRIZE_METRES
          ? `${h.metres.toFixed(0)} m ✓`
          : `${h.metres.toFixed(1)} of ${PRIZE_METRES} m`
    if (odoBarRef.current) {
      odoBarRef.current.style.transform = `scaleX(${Math.min(1, h.metres / PRIZE_METRES)})`
      setTone(odoBarRef.current, h.metres >= PRIZE_METRES ? 'good' : '')
    }
    if (sciRef.current) sciRef.current.textContent = `${h.imaged} of ${N_TARGETS}`
    if (sciBarRef.current) sciBarRef.current.style.transform = `scaleX(${h.imaged / N_TARGETS})`
    if (battRef.current) battRef.current.textContent = `${Math.round(h.battery * 100)}%`
    if (battBarRef.current) {
      battBarRef.current.style.transform = `scaleX(${Math.max(0, h.battery)})`
      setTone(battBarRef.current, h.battery < 0.2 ? 'bad' : h.battery < 0.4 ? 'warn' : '')
    }
    if (sinkRef.current) sinkRef.current.style.opacity = h.sink > 0.04 ? '1' : '0'
    if (sinkBarRef.current) {
      sinkBarRef.current.style.transform = `scaleX(${Math.min(1, h.sink)})`
      setTone(sinkBarRef.current, h.sink > 0.6 ? 'bad' : 'warn')
    }
    if (holdRef.current) holdRef.current.style.opacity = h.hold > 0.02 && h.hold < 1 ? '1' : '0'
    if (holdBarRef.current) {
      holdBarRef.current.style.transform = `scaleX(${h.hold})`
      setTone(holdBarRef.current, 'good')
    }
    if (baseRef.current) {
      baseRef.current.style.left = `${h.baseX * 100}%`
      baseRef.current.style.top = `${h.baseY * 100}%`
      baseRef.current.style.opacity = h.baseOn ? '1' : '0'
    }
    if (h.holdLabel && h.holdLabel !== holdLabelRef.current) {
      holdLabelRef.current = h.holdLabel
      setHoldLabel(h.holdLabel)
    }
    if (h.hint !== hintRef.current) {
      hintRef.current = h.hint
      setHint(h.hint)
    }
    const lander = !h.off
    if (lander !== landerRef.current) {
      landerRef.current = lander
      setOnLander(lander)
    }
  }, [])

  // --- Boot ------------------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
    setIsTouch(coarse)
    const audio = new FirstTracksSound()
    try {
      audio.muted = window.localStorage.getItem('first-tracks:muted') === '1'
    } catch {}
    setMuted(audio.muted)
    audioRef.current = audio
    let ro: ResizeObserver | undefined
    const onVisibility = () => (document.hidden ? audio.suspend() : audio.resume())
    document.addEventListener('visibilitychange', onVisibility)
    ;(async () => {
      try {
        // The tags in the scene are drawn once, as the engine starts: have the fonts by then.
        const [{ FirstTracksEngine }] = await Promise.all([import('./engine'), gameFontsReady()])
        if (cancelled) return
        const params = new URLSearchParams(window.location.search)
        const dev = process.env.NODE_ENV !== 'production'
        const engine = new FirstTracksEngine(
          canvas,
          site,
          {
            onHud: writeHud,
            onCallout: (c) => {
              setCallout(c)
              window.clearTimeout(calloutTimer.current)
              calloutTimer.current = window.setTimeout(() => setCallout(null), 3200)
            },
            onEnd: (r) => handleEndRef.current(r),
          },
          audio,
          {
            mobile: coarse || window.innerWidth < 760,
            bloom: !(dev && params.get('bloom') === '0'),
          }
        )
        engineRef.current = engine
        engine.minimap = mapRef.current
        engine.link = linkRef.current
        if (dev) (window as any).__ft = engine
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
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearTimeout(calloutTimer.current)
      window.clearTimeout(keysTimer.current)
      engineRef.current?.dispose()
      audio.dispose()
      audioRef.current = null
      engineRef.current = null
    }
  }, [site, setScreen, writeHud])

  const drive = useCallback(
    (retry?: unknown) => {
      const engine = engineRef.current
      if (!engine) return
      const m = modeRef.current
      trackFirstTracks(retry === true ? 'first_tracks_retry' : 'first_tracks_start', {
        mode: m,
        mission,
      })
      if (retry === true) trackFirstTracks('first_tracks_start', { mode: m, mission })
      // A new run: nothing from the last one (a save in flight, its card, its photo) may show on this one.
      runId.current++
      stampSeq.current++
      setSaving(false)
      blobRef.current = null
      setCardUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
      setPhotoUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return null
      })
      setCardFailed(false)
      setShowCard(false)
      // A tap or key press is the only moment a browser lets sound start.
      audioRef.current?.unlock()
      // The canvases mount with the HUD; hand them over again in case they were not there at boot.
      engine.minimap = mapRef.current
      engine.link = linkRef.current
      const dev = process.env.NODE_ENV !== 'production'
      const auto = dev
        ? (new URLSearchParams(window.location.search).get('autopilot') as DriverKind | null)
        : null
      botRef.current = !!auto
      engine.start(MODES[m], auto || undefined)
      setResult(null)
      setCallout(null)
      setKeysFaded(false)
      window.clearTimeout(keysTimer.current)
      keysTimer.current = window.setTimeout(() => setKeysFaded(true), 14000)
      setScreen('driving')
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
    trackFirstTracks('first_tracks_share', {
      method,
      mode: result.mode,
      outcome: result.outcome,
      mission,
    })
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
    setShotUrl((old) => {
      if (old) URL.revokeObjectURL(old)
      return blob ? URL.createObjectURL(blob) : null
    })
    await stampCard(result, nicknameRef.current, savedRankRef.current, raw)
    setShareNote(
      copied
        ? 'Photo copied. It is now your share image too.'
        : 'This photo is now your share image.'
    )
    setModal('photo')
    setShowCard(true)
    trackFirstTracks('first_tracks_share', {
      method: 'photo',
      mode: result.mode,
      outcome: result.outcome,
      mission,
    })
  }, [mission, result, stampCard])
  const takePhotoRef = useRef(takePhoto)
  takePhotoRef.current = takePhoto

  // --- Leaderboard ----------------------------------------------------------------
  // Only today's site (or yesterday's, across midnight UTC) has a live board.
  const boardOpen = mission === today || mission === today - 1
  const loadBoard = useCallback(
    async (m: ModeId, score?: number) => {
      try {
        const q = new URLSearchParams({ m: String(mission), mode: m })
        if (score && score > 0) q.set('score', String(score))
        const res = await fetch(`/api/first-tracks/leaderboard?${q.toString()}`)
        if (!res.ok) return null
        const data = (await res.json()) as FirstTracksBoardResponse
        if (modeRef.current === m) setBoard(data)
        return data
      } catch {
        return null
      }
    },
    [mission]
  )
  useEffect(() => {
    if (screen !== 'start') return
    // If this board can't be read, don't leave the other difficulty's scores under this one.
    void loadBoard(mode).then((data) => {
      if (!data && modeRef.current === mode) setBoard((old) => (old?.mode === mode ? old : null))
    })
  }, [screen, mode, loadBoard])
  useEffect(() => {
    if (screen !== 'result' || !result) return
    let stale = false
    void loadBoard(result.mode, botRef.current ? undefined : result.score).then((data) => {
      if (!stale && data?.enabled && data.rank && result.score > 0 && !botRef.current)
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
    const run = runId.current
    try {
      const res = await fetch('/api/first-tracks/leaderboard', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mission,
          mode: result.mode,
          name,
          replay: engineRef.current?.tapeBase64() ?? '',
        }),
      })
      const data = (await res.json()) as FirstTracksBoardResponse
      // The player has already driven again: this answer belongs to the last run.
      if (run !== runId.current) return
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
      await stampCard(result, name, rank)
    } catch {
      if (run === runId.current) setBoardNote('Could not reach the leaderboard. Try again.')
    } finally {
      if (run === runId.current) setSaving(false)
    }
  }, [mission, result, saving, stampCard])

  const saveNickname = useCallback(
    async (raw: string) => {
      const nick = cleanNickname(raw)
      setNickname(nick)
      nicknameRef.current = nick
      if (prefsRef.current) {
        prefsRef.current.nickname = nick
        savePrefs(prefsRef.current)
      }
      if (result) await stampCard(result, nick, savedRankRef.current)
    },
    [result, stampCard]
  )

  // --- Input ----------------------------------------------------------------------
  const dialogUrl = modal === 'orbiter' ? photoUrl : modal === 'photo' ? shotUrl : cardUrl
  const dialogOpen = showCard && !!dialogUrl && screen === 'result'
  const dialogOpenRef = useRef(false)
  dialogOpenRef.current = dialogOpen
  const keys = useRef({ left: false, right: false, up: false, down: false })
  const touch = useRef({ th: 0, st: 0 })
  const pushInput = useCallback(() => {
    const k = keys.current
    const t = touch.current
    const th = (k.up ? 1 : 0) - (k.down ? 1 : 0) || t.th
    const st = (k.right ? 1 : 0) - (k.left ? 1 : 0) || t.st
    engineRef.current?.setControl(th, st)
    for (const name of ['up', 'down', 'left', 'right'] as const) {
      const el = keyEls.current[name]
      if (el) el.dataset.on = k[name] ? '1' : '0'
    }
  }, [])

  useEffect(() => {
    const MAP: Record<string, keyof typeof keys.current> = {
      ArrowUp: 'up',
      KeyW: 'up',
      ArrowDown: 'down',
      KeyS: 'down',
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
    }
    const down = (e: KeyboardEvent) => {
      if (dialogOpenRef.current || e.metaKey || e.ctrlKey || e.altKey) return
      const s = screenRef.current
      const k = MAP[e.code]
      if (s === 'driving') {
        // A focused button must never fire on Space or Enter mid-drive.
        if (k || e.code === 'Space' || e.code === 'Enter') e.preventDefault()
        if (k && !keys.current[k]) {
          keys.current[k] = true
          pushInput()
          setKeysFaded(true)
        } else if (e.code === 'KeyM' && !e.repeat) toggleMute()
        return
      }
      // Off the drive, a focused button or field keeps its own keys.
      if (e.repeat || keyBelongsToControl(e.target, e.code)) return
      if (s === 'start' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault()
        drive(false)
      } else if (s === 'result' && e.code === 'KeyR') {
        e.preventDefault()
        drive(true)
      } else if (s === 'result' && e.code === 'KeyP') {
        e.preventDefault()
        void takePhotoRef.current()
      } else if (e.code === 'KeyM') toggleMute()
    }
    const up = (e: KeyboardEvent) => {
      const k = MAP[e.code]
      if (k && keys.current[k]) {
        keys.current[k] = false
        pushInput()
      }
    }
    const blur = () => {
      keys.current = { left: false, right: false, up: false, down: false }
      touch.current = { th: 0, st: 0 }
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
  }, [drive, pushInput, toggleMute])

  // Camera: drag to look round, scroll or pinch to zoom, double-click to reset.
  // On a phone the lower half of the screen is the drive stick, so this is the upper half.
  const look = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinch = useRef(0)
  const onLookDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    look.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
    if (look.current.size === 2) {
      const [a, b] = [...look.current.values()]
      pinch.current = Math.hypot(a.x - b.x, a.y - b.y)
    }
  }
  const onLookMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const last = look.current.get(e.pointerId)
    const engine = engineRef.current
    if (!last || !engine) return
    if (look.current.size >= 2) {
      look.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a, b] = [...look.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch.current > 0 && d > 0) engine.zoom(pinch.current / d)
      pinch.current = d
      return
    }
    engine.orbit(-(e.clientX - last.x) * 0.006, (e.clientY - last.y) * 0.005)
    look.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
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

  // Touch: a stick that appears under the thumb. Up and down drive, sideways steers.
  const stickRef = useRef<HTMLDivElement>(null)
  const knobRef = useRef<HTMLDivElement>(null)
  const stickOrigin = useRef<{ id: number; x: number; y: number } | null>(null)
  const STICK_R = 56
  const moveStick = (x: number, y: number) => {
    const o = stickOrigin.current
    if (!o) return
    let dx = (x - o.x) / STICK_R
    let dy = (y - o.y) / STICK_R
    const d = Math.hypot(dx, dy)
    if (d > 1) {
      dx /= d
      dy /= d
    }
    if (knobRef.current)
      knobRef.current.style.transform = `translate(${dx * STICK_R}px, ${dy * STICK_R}px)`
    const dead = (v: number) =>
      Math.abs(v) < 0.18 ? 0 : (Math.sign(v) * (Math.abs(v) - 0.18)) / 0.82
    touch.current = { th: dead(-dy), st: dead(dx) }
    pushInput()
  }
  const onStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickOrigin.current) return
    e.preventDefault()
    const rect = e.currentTarget.getBoundingClientRect()
    stickOrigin.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (stickRef.current) {
      stickRef.current.style.left = `${e.clientX - rect.left}px`
      stickRef.current.style.top = `${e.clientY - rect.top}px`
      stickRef.current.style.opacity = '0.9'
    }
    moveStick(e.clientX, e.clientY)
  }
  const onStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickOrigin.current?.id === e.pointerId) moveStick(e.clientX, e.clientY)
  }
  const onStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickOrigin.current?.id !== e.pointerId) return
    stickOrigin.current = null
    touch.current = { th: 0, st: 0 }
    if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)'
    if (stickRef.current) stickRef.current.style.opacity = '0.6'
    pushInput()
  }
  // The stick unmounts when a run ends; a thumb still down never sends its
  // pointer-up. Clear everything held whenever we are not driving.
  useEffect(() => {
    if (screen === 'driving') return
    stickOrigin.current = null
    touch.current = { th: 0, st: 0 }
    keys.current = { left: false, right: false, up: false, down: false }
    pushInput()
  }, [screen, pushInput])

  const driving = screen === 'driving'
  const pro = mode === 'pro'
  const cfg = MODES[mode]
  // The day's clock is sized from the day's site, so it differs from day to day.
  const windowSeconds = windowSecondsFor(site, cfg)
  const boardLive = !!board?.enabled && boardOpen
  const canSave = !!result && result.score > 0 && boardLive && !botRef.current
  const challenger = challenge?.nickname || 'Your challenger'
  const beatChallenge = !!result && !!challenge && result.score > challenge.score
  const bestLabel = mission === today ? 'Your best today' : 'Your best on this site'

  const boardView = (rows: number, highlight?: string) => (
    <GameBoard
      board={board}
      player="driver"
      empty="Nobody is on the board today. Lay the first tracks."
      highlight={highlight}
      rows={rows}
    />
  )

  const sound = <SoundButton muted={muted} onToggle={toggleMute} />

  const scoreRows = (r: RunResult): ScoreRow[] => [
    { label: `Science, ${r.imaged} of ${N_TARGETS} sites`, value: fmt(r.parts.targets) },
    // What each kind of find paid, best first.
    ...[3, 2, 1, 0].flatMap((find) => {
      const jobs = r.jobs.filter((j) => j.find === find)
      if (!jobs.length) return []
      return [
        {
          label: `${jobs.length} ${FINDS[find].label.toLowerCase()}${
            jobs.length === 1 ? '' : 's'
          }, ×${FINDS[find].factor}`,
          value: fmt(jobs.reduce((sum, j) => sum + j.points, 0)),
          sub: true,
        },
      ]
    }),
    { label: 'Route', value: fmt(r.parts.route), of: r.imaged * ROUTE_PER_LEG },
    { label: 'Battery', value: fmt(r.parts.battery), of: r.imaged * BATTERY_PER_LEG },
    ...(r.parts.time > 0
      ? [{ label: `Time left, ${Math.round(r.timeLeft)} s`, value: `+${fmt(r.parts.time)}` }]
      : []),
    ...(r.condition !== 1
      ? [{ label: 'Rover condition', value: `×${r.condition}`, tone: 'bad' as const }]
      : []),
    ...(r.mode === 'pro' ? [{ label: 'Pro', value: `×${MODES.pro.scoreMultiplier}` }] : []),
  ]

  const richFound = result ? result.jobs.filter((j) => j.find === 3).length : 0
  const richMissed = RICH_FINDS - richFound

  return (
    <div className={`${home.root} ${styles.page}`}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-label="The scene: a rover beside its lander on the Moon"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        onDoubleClick={() => engineRef.current?.resetCamera()}
      />
      {(driving || screen === 'result') && <h1 className="sr-only">{LUNAR_ROVER.title}</h1>}

      {!driving && (
        <p className={styles.day}>
          Landing site {mission}, {dayLabel(mission)}
        </p>
      )}

      {/* Moon Base Zero, out on the horizon: a label that floats over it wherever the camera looks. */}
      <div ref={baseRef} className={styles.place3d}>
        <span>Moon Base Zero</span>
      </div>

      {!driving && (
        <div className={styles.tools} data-result={screen === 'result'}>
          {screen === 'result' && !dialogOpen && <PhotoButton onPhoto={() => void takePhoto()} />}
          {sound}
        </div>
      )}

      {/* ------------------------------ HUD ------------------------------ */}
      <div className={styles.hud} data-on={driving} aria-hidden={!driving}>
        <div className={`${styles.strip} ${styles.roverStrip}`}>
          <p className={styles.clock}>
            <span ref={clockLabelRef}>Comms window</span>
            <strong ref={clockRef}>{clockText(windowSeconds)}</strong>
          </p>
          {driving && sound}
          <dl className={styles.gauges}>
            <Meter
              label="First tracks"
              valueRef={odoRef}
              barRef={odoBarRef}
              initial={`0.0 of ${PRIZE_METRES} m`}
            />
            <Meter
              label="Science"
              valueRef={sciRef}
              barRef={sciBarRef}
              initial={`0 of ${N_TARGETS}`}
            />
            <Meter label="Battery" valueRef={battRef} barRef={battBarRef} initial="100%" full />
          </dl>
        </div>
        <div className={styles.instruments}>
          {/* Commands on their way out and the picture on its way back. */}
          <div className={styles.link}>
            <p>
              Commands take <strong>{cfg.uplink.toFixed(1)} s</strong>
            </p>
            <canvas ref={linkRef} />
            <p className={styles.ends}>
              <span>Earth</span>
              <span>Moon</span>
            </p>
            <p>
              The picture is <strong>{cfg.downlink.toFixed(1)} s</strong> old
            </p>
          </div>
          <div className={styles.map}>
            <canvas ref={mapRef} />
            <p>
              Site {mission}, {cfg.label}
            </p>
          </div>
        </div>
        <div className={styles.moments}>
          <div ref={holdRef} className={styles.moment}>
            <p>{holdLabel || 'Hold still'}</p>
            <Bar barRef={holdBarRef} />
          </div>
          <div ref={sinkRef} className={styles.moment}>
            <p>Wheels sinking</p>
            <Bar barRef={sinkBarRef} />
          </div>
        </div>
      </div>

      {!isTouch && driving && (
        <KeyGuide
          keyEls={keyEls}
          set="letters"
          move="Drive and steer"
          note={
            <>
              Arrow keys work too
              <br />M for sound
            </>
          }
          faded={keysFaded}
          side="right"
        />
      )}

      <div className={styles.hint} data-on={!!hint && driving} data-touch={isTouch}>
        {hint && <p className={styles.pill}>{hint}</p>}
      </div>

      <Ticker
        from="Mission control"
        text={callout?.text}
        tone={callout?.tone}
        shown={!!callout && driving}
        isTouch={isTouch}
        place="upper"
      />

      {/* ------------------------------ Touch controls ------------------------------ */}
      {isTouch && driving && (
        <TouchStick
          label={onLander ? 'Drag to drive' : 'Drive'}
          stickRef={stickRef}
          knobRef={knobRef}
          wide
          rest={{ left: '50%', top: '62%' }}
          onPointerDown={onStickDown}
          onPointerMove={onStickMove}
          onPointerUp={onStickUp}
        />
      )}

      {/* ------------------------------ Start screen ------------------------------ */}
      {(screen === 'start' || screen === 'loading' || screen === 'error') && (
        <GameStart
          game={LUNAR_ROVER}
          state={screen === 'start' ? 'ready' : screen}
          notes={
            challenge && challenge.mission === mission ? (
              <p className={styles.note} data-tone="warn">
                {challenge.nickname || 'A friend'} scored {formatScore(challenge.score)}
                {challenge.mode === 'pro' ? ' on Pro' : ''} on this site. Beat it.
              </p>
            ) : null
          }
          mode={mode}
          onMode={changeMode}
          modeNote={
            <>
              {pro
                ? `The real ${cfg.uplink} s signal delay, and no guide. Points ×${cfg.scoreMultiplier}.`
                : `A ${cfg.uplink} s signal delay, and a ghost rover shows where yours will be.`}
              {isTouch ? ' Drag the lower half of the screen to drive.' : ''}
            </>
          }
          startLabel="Start driving"
          onStart={() => drive(false)}
          after={
            <>
              {best !== null && best > 0 && (
                <p className={styles.quiet}>
                  {bestLabel}: {formatScore(best)}
                </p>
              )}
              <Fold title="How to score">
                <ul>
                  <li>Drive {PRIZE_METRES} m from the lander to lay first tracks.</li>
                  <li>
                    {N_TARGETS} science sites lie around the lander. There is time for about half.
                  </li>
                  <li>
                    What each one holds is hidden, and the same for everyone today. Within 12 m the
                    rover reads a weak or strong signal.
                  </li>
                  <li>Hitting a rock takes {cfg.hitSeconds} s off the clock.</li>
                </ul>
              </Fold>
              {boardLive &&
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
          tone={isGoodOutcome(result) ? 'good' : result.firstTracks ? 'warn' : 'bad'}
          score={fmt(result.score)}
          newBest={newBest}
          verdict={verdict}
          detail={bragLine(result)}
          notes={
            <>
              {/* The switch below can change the difficulty, and `best` with it. */}
              {mode === result.mode && best !== null && best > result.score && (
                <p className={styles.quiet}>
                  {bestLabel}: {fmt(best)}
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
          breakdown={
            <div>
              <ScoreRows rows={scoreRows(result)} />
              {result.imaged > 0 && (
                <p className={styles.quiet}>
                  {[
                    count(result.done.image, 'regolith image', 'regolith images'),
                    count(result.done.rock, 'boulder spectrum', 'boulder spectra'),
                    count(result.done.ice, 'ice core', 'ice cores'),
                  ].join(', ')}
                </p>
              )}
              {result.off && (
                <p className={`${styles.note} ${styles.rich}`} data-tone="warn">
                  {richMissed <= 0
                    ? 'You reached both rich finds. Now do it faster.'
                    : `You reached ${richFound} of ${RICH_FINDS} rich finds. ${
                        richMissed === 1 ? 'A gold beam marks the one' : 'Gold beams mark the ones'
                      } you missed.`}
                </p>
              )}
            </div>
          }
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
          shareLabel={`Share your ${result.off ? 'tracks' : 'drive'}`}
          onShare={() => void share()}
          shareNote={shareNote}
          extra={
            // The orbiter's photo of the tracks: the independent check the real prize asks for.
            photoUrl && (
              <button
                type="button"
                className={styles.orbiter}
                onClick={() => {
                  setModal('orbiter')
                  setShowCard(true)
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl} alt="" />
                <span>
                  <strong>View from orbit</strong>
                  The photo that confirms your tracks
                </span>
              </button>
            )
          }
          race={
            <RacePanel
              goalId={FIRST_TRACKS_RACE_GOAL_ID}
              question="Which commercial rover will lay the first tracks on the Moon?"
              onOpen={() =>
                trackFirstTracks('first_tracks_odds_click', {
                  mode: result.mode,
                  outcome: result.outcome,
                })
              }
            />
          }
          links={
            <>
              <Link
                href={`/moonbase?race=${FIRST_TRACKS_RACE_GOAL_ID}`}
                onClick={() =>
                  trackFirstTracks('first_tracks_moonbase_click', {
                    mode: result.mode,
                    outcome: result.outcome,
                  })
                }
                className={home.link}
              >
                Moon Base Zero
                <Arrow className={home.linkArrow} />
              </Link>
              <Link
                href="/touchdown"
                onClick={() =>
                  trackFirstTracks('first_tracks_game_click', {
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
          againLabel="Drive again"
          onAgain={() => drive(true)}
          mode={mode}
          onMode={changeMode}
        />
      )}

      {dialogOpen && result && dialogUrl && (
        <GameImageDialog
          title={IMAGES[modal].title}
          intro={
            modal === 'orbiter'
              ? `The photo that confirms your tracks. ${
                  isTouch ? 'Press and hold it to save it.' : 'Right-click it to copy or save it.'
                }`
              : undefined
          }
          url={dialogUrl}
          alt={IMAGES[modal].alt}
          fileName={IMAGES[modal].file}
          postUrl={xIntentUrl(shareText(result, savedRank ?? undefined), shareUrl())}
          isTouch={isTouch}
          onClose={() => setShowCard(false)}
        />
      )}
    </div>
  )
}
