import { animate, motion, useMotionValue, useMotionValueEvent } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  SPRING,
  SceneFrame,
  StepCaption,
  useReplay,
  useSceneStep,
  type SceneTag,
} from '@/components/explainer/scene'

// One holder followed through every scene: bought, 10,000 MOONEY locked,
// decaying, and then voted with. Illustrative numbers, not live data; the buy
// scene shows no amounts so it can't imply a price.
const LOCKED = 10_000
const MAX_YEARS = 4

const tag = (label: string): SceneTag => ({ label, text: 'text-white', bg: 'bg-white/15' })
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

function CountUp({ value }: { value: number }) {
  const mv = useMotionValue(value)
  const [shown, setShown] = useState(value)
  useMotionValueEvent(mv, 'change', setShown)
  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.6, ease: 'easeOut' })
    return () => controls.stop()
  }, [mv, value])
  return <>{fmt(shown)}</>
}

/** Runs through the steps once, with a button to see them again. */
function Scene({
  name,
  label,
  captions,
  children,
}: {
  name: string
  label: string
  captions: string[]
  children: (step: number) => ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { key, replay } = useReplay()
  const { step, done } = useSceneStep(ref, captions.length, undefined, key)
  return (
    <SceneFrame
      sceneRef={ref}
      tag={tag(name)}
      title={name}
      label={label}
      caption={<StepCaption step={step} lines={captions} />}
      onReplay={done ? replay : undefined}
    >
      {children(step)}
    </SceneFrame>
  )
}

function Bar({ pct, color = '#ffce5c' }: { pct: number; color?: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.12]">
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={SPRING}
      />
    </div>
  )
}

// ── 0. Swap ETH for MOONEY ───────────────────────────────────────────────

const NETWORKS = ['Ethereum', 'Arbitrum', 'Base']
const BUY_CAPTIONS = [
  'Sign in with a wallet, email or social account. No wallet? One is made for you.',
  'Pick a network: Ethereum, Arbitrum or Base.',
  'Your ETH goes to the MOONEY pool on Uniswap.',
  'MOONEY comes straight back to your wallet.',
  'If the price moves more than 5% before it goes through, the swap is cancelled.',
]

function Coin({ symbol, className }: { symbol: string; className: string }) {
  return (
    <span className={`flex h-8 items-center rounded-full px-3 font-semibold ${className}`}>
      {symbol}
    </span>
  )
}

export function BuyScene() {
  return (
    <Scene
      name="Buy"
      label="Sign in, pick a network, and swap ETH for MOONEY through a Uniswap pool. The swap is cancelled if the price moves more than 5%"
      captions={BUY_CAPTIONS}
    >
      {(step) => {
        const ethSent = step >= 2
        const mooneyBack = step >= 3
        return (
          <div className="grid gap-6">
            <div className="flex flex-wrap gap-2">
              {NETWORKS.map((name, i) => (
                <span
                  key={name}
                  className={`rounded-full px-3 py-1 font-medium transition-colors duration-300 ${
                    step >= 1 && i === 0 ? 'bg-white text-[#0a0e45]' : 'bg-white/10 text-white/85'
                  }`}
                >
                  {name}
                </span>
              ))}
            </div>

            <div>
              <div className="flex justify-between gap-4 font-semibold">
                <span>Your wallet</span>
                <span>MOONEY pool</span>
              </div>
              <div className="relative mt-3 h-[5.5rem]">
                <span className="absolute inset-x-0 top-4 h-px bg-white/25" />
                <span className="absolute inset-x-0 bottom-4 h-px bg-white/25" />
                <motion.div
                  className="absolute top-0"
                  initial={false}
                  animate={{
                    left: ethSent ? '100%' : '0%',
                    x: ethSent ? '-100%' : '0%',
                    opacity: mooneyBack ? 0 : 1,
                  }}
                  transition={{ duration: 0.9, ease: 'easeInOut' }}
                >
                  <Coin symbol="ETH" className="bg-white text-[#0a0e45]" />
                </motion.div>
                <motion.div
                  className="absolute bottom-0"
                  initial={false}
                  animate={{
                    left: mooneyBack ? '0%' : '100%',
                    x: mooneyBack ? '0%' : '-100%',
                    opacity: mooneyBack ? 1 : 0.35,
                  }}
                  transition={{ duration: 0.9, ease: 'easeInOut' }}
                >
                  <Coin symbol="MOONEY" className="bg-[#ffce5c] text-[#0a0e45]" />
                </motion.div>
              </div>
            </div>
          </div>
        )
      }}
    </Scene>
  )
}

// ── 1. Lock length sets vMOONEY ──────────────────────────────────────────

const LOCK_LENGTHS = [
  { years: 7 / 365, label: '1 week' },
  { years: 1, label: '1 year' },
  { years: 2, label: '2 years' },
  { years: 4, label: '4 years' },
  { years: 4, label: '4 years' },
]
const LOCK_CAPTIONS = [
  'Lock 10,000 MOONEY for a week and you get almost no vMOONEY.',
  'Lock it for a year and you get a quarter of the most you can.',
  'Two years gives half.',
  'Four years, the longest lock, gives the most.',
  'That is 1 vMOONEY for each MOONEY.',
]

export function LockLengthScene() {
  return (
    <Scene
      name="Lock"
      label="The longer MOONEY is locked, the more vMOONEY it gives, up to 1 vMOONEY per MOONEY at four years"
      captions={LOCK_CAPTIONS}
    >
      {(step) => {
        const { years, label } = LOCK_LENGTHS[step]
        const share = years / MAX_YEARS
        return (
          <div className="grid gap-7">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-white/85">You lock</span>
              <span className="text-lg font-semibold tabular-nums">{fmt(LOCKED)} MOONEY</span>
            </div>

            <div>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <span className="text-white/85">For</span>
                <span className="text-lg font-semibold">{label}</span>
              </div>
              <div className="relative mx-3 h-2.5 rounded-full bg-white/[0.12]">
                <motion.div
                  className="h-full rounded-full bg-white"
                  initial={false}
                  animate={{ width: `${share * 100}%` }}
                  transition={SPRING}
                />
                <motion.span
                  className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#0a0e45] bg-white"
                  initial={false}
                  animate={{ left: `${share * 100}%` }}
                  transition={SPRING}
                />
              </div>
              <div className="mt-3 flex justify-between text-white/85">
                <span>1 week</span>
                <span>4 years</span>
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-3 border-t border-white/25 pt-4">
              <span className="text-white/85">You get</span>
              <span className="text-2xl font-semibold tabular-nums">
                <CountUp value={LOCKED * share} />{' '}
                <span className="text-base text-[#ffce5c]">vMOONEY</span>
              </span>
            </div>
          </div>
        )
      }}
    </Scene>
  )
}

// ── 2. vMOONEY winds down to the unlock date ─────────────────────────────

const DECAY_CAPTIONS = [
  'Locked for 4 years: 10,000 vMOONEY.',
  'A year later, 3 years are left: 7,500 vMOONEY.',
  'It keeps falling steadily as the unlock date gets closer.',
  'Add MOONEY or extend the lock any time to top it back up.',
  'On the last day vMOONEY reaches zero, and you can withdraw all 10,000 MOONEY.',
]
const CHART = { w: 300, h: 120, top: 8, bottom: 112 }

export function DecayScene() {
  return (
    <Scene
      name="Over time"
      label="vMOONEY falls in a straight line from the lock date to the unlock date, when the locked MOONEY can be withdrawn"
      captions={DECAY_CAPTIONS}
    >
      {(step) => {
        const t = step / (DECAY_CAPTIONS.length - 1)
        const x = t * CHART.w
        const y = CHART.top + t * (CHART.bottom - CHART.top)
        return (
          <div className="grid gap-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-white/85">Year {step} of 4</span>
              <span className="text-2xl font-semibold tabular-nums">
                <CountUp value={LOCKED * (1 - t)} />{' '}
                <span className="text-base text-[#ffce5c]">vMOONEY</span>
              </span>
            </div>
            <svg
              viewBox={`0 0 ${CHART.w} ${CHART.h}`}
              preserveAspectRatio="none"
              className="h-32 w-full overflow-visible"
              aria-hidden
            >
              <line
                x1={0}
                y1={CHART.top}
                x2={CHART.w}
                y2={CHART.bottom}
                stroke="rgba(255,255,255,0.4)"
                strokeWidth={2}
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={0}
                y1={CHART.bottom}
                x2={CHART.w}
                y2={CHART.bottom}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <motion.polygon
                initial={false}
                animate={{
                  points: `0,${CHART.top} ${x},${y} ${x},${CHART.bottom} 0,${CHART.bottom}`,
                }}
                transition={SPRING}
                fill="rgba(255,206,92,0.14)"
              />
              <motion.line
                x1={0}
                y1={CHART.top}
                initial={false}
                animate={{ x2: x, y2: y }}
                transition={SPRING}
                stroke="#ffce5c"
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="flex justify-between gap-3">
              <span className="text-white/85">Your {fmt(LOCKED)} MOONEY</span>
              <span className="font-semibold">
                {step === DECAY_CAPTIONS.length - 1 ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          </div>
        )
      }}
    </Scene>
  )
}

// ── 3. Voting power is the square root ───────────────────────────────────

const HOLDERS = [
  { name: 'Ada', vmooney: 2_500 },
  { name: 'Ben', vmooney: 10_000 },
  { name: 'Chi', vmooney: 40_000 },
]
const MAX_VMOONEY = 40_000
const MAX_POWER = 200
const POWER_CAPTIONS = [
  'Three holders with very different amounts of vMOONEY.',
  'Voting power is the square root. 2,500 vMOONEY gives 50.',
  '10,000 vMOONEY gives 100.',
  '40,000 vMOONEY gives 200.',
  'Chi has 16 times as much vMOONEY as Ada, and only 4 times the voting power.',
]

export function SquareRootScene() {
  return (
    <Scene
      name="Voting power"
      label="Voting power is the square root of vMOONEY: 2,500 gives 50, 10,000 gives 100, and 40,000 gives 200"
      captions={POWER_CAPTIONS}
    >
      {(step) => (
        <div className="grid gap-5">
          {HOLDERS.map(({ name, vmooney }, i) => {
            const shown = step > i
            const power = Math.sqrt(vmooney)
            return (
              <div key={name} className="grid gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span>
                    <span className="font-semibold">{name}</span>{' '}
                    <span className="tabular-nums text-white/85">{fmt(vmooney)} vMOONEY</span>
                  </span>
                  <motion.span
                    initial={false}
                    animate={{ opacity: shown ? 1 : 0 }}
                    className="whitespace-nowrap font-semibold tabular-nums"
                  >
                    {fmt(power)} <span className="text-[#ffce5c]">power</span>
                  </motion.span>
                </div>
                <Bar pct={(vmooney / MAX_VMOONEY) * 100} color="rgba(255,255,255,0.6)" />
                <Bar pct={shown ? (power / MAX_POWER) * 100 : 0} />
              </div>
            )
          })}
        </div>
      )}
    </Scene>
  )
}

// ── 4. Spend it in the Member Vote ───────────────────────────────────────

const PROPOSALS = [
  { name: 'Lunar payload study', pct: 50 },
  { name: 'Habitat prototype', pct: 30 },
  { name: 'Space classes', pct: 20 },
]
const VOTE_CAPTIONS = [
  'Ben brings 100 voting power to the Member Vote.',
  'Half of it goes to the study.',
  '30% go to the habitat.',
  'The last 20% go to the classes. It has to add up to 100%.',
  'Rewards for finished projects are voted on the same way.',
]

export function VoteScene() {
  return (
    <Scene
      name="Member Vote"
      label="Voting power is split across proposals as percentages that add up to 100%"
      captions={VOTE_CAPTIONS}
    >
      {(step) => (
        <div className="grid gap-5">
          {PROPOSALS.map(({ name, pct }, i) => {
            const given = step > i ? pct : 0
            return (
              <div key={name} className="grid gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{name}</span>
                  <span className="font-semibold tabular-nums">
                    <CountUp value={given} />%
                  </span>
                </div>
                <Bar pct={given} />
              </div>
            )
          })}
          <div className="flex justify-between gap-3 border-t border-white/25 pt-4">
            <span className="text-white/85">Used so far</span>
            <span className="font-semibold tabular-nums">
              <CountUp
                value={PROPOSALS.slice(0, step).reduce((sum, proposal) => sum + proposal.pct, 0)}
              />
              %
            </span>
          </div>
        </div>
      )}
    </Scene>
  )
}
