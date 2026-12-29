import { AnimatePresence, motion } from 'framer-motion'
import { ReactNode, useRef } from 'react'
import {
  SPRING,
  SceneFrame,
  StepCaption,
  useReplay,
  useSceneStep,
  type SceneTag,
} from '@/components/explainer/scene'

// Illustrative campaign, with an alternate outcome for a missed goal.
const MISSION = { name: 'Lunar Seed Vault', token: '$SEED', goal: 50 }

const tag = (label: string): SceneTag => ({ label, text: 'text-white', bg: 'bg-white/15' })
const eth = (amount: number) =>
  `${amount.toLocaleString('en-US', { maximumFractionDigits: 1 })} ETH`

// One color each, in every scene. Checked against the scene's background.
const COLORS = {
  you: '#338ced',
  team: '#e76624',
  moondao: '#00a888',
  pool: '#d28e05',
  juicebox: '#e24d8b',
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
      title={MISSION.name}
      label={label}
      caption={<StepCaption step={step} lines={captions} />}
      onReplay={done ? replay : undefined}
    >
      {children(step)}
    </SceneFrame>
  )
}

const Dot = ({ color }: { color: string }) => (
  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
)

function Lock({ open = false }: { open?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      aria-hidden
    >
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d={open ? 'M5.5 7V5a2.5 2.5 0 0 1 4.9-.7' : 'M5.5 7V5a2.5 2.5 0 0 1 5 0v2'} />
    </svg>
  )
}

/** Funding bar with a goal marker. The track runs to 120% of the goal so overshoot shows. */
function FundingBar({ raised, goal }: { raised: number; goal: number }) {
  const max = goal * 1.2
  return (
    <div className="relative h-3 w-full rounded-full bg-white/[0.12]">
      <motion.div
        className="absolute inset-y-0 left-0 rounded-full bg-white"
        initial={false}
        animate={{ width: `${Math.min(100, (raised / max) * 100)}%` }}
        transition={SPRING}
      />
      <span
        className="absolute -bottom-1.5 -top-1.5 w-[3px] rounded bg-[#ffce5c]"
        style={{ left: `${(goal / max) * 100}%` }}
      />
    </div>
  )
}

function Raised({ raised }: { raised: number }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <span className="text-3xl font-semibold tabular-nums">{raised} ETH</span>
      <span className="text-white/80">Goal {MISSION.goal} ETH</span>
    </div>
  )
}

// ── 1. The campaign ───────────────────────────────────────────────────────

const RAISED = [0, 9, 22, 37, 51, 60]
const DAYS_LEFT = [28, 24, 19, 13, 9, 0]
const CONTRIBUTIONS = [
  null,
  { who: 'ada.eth', eth: 2 },
  { who: 'Card', eth: 0.4 },
  { who: 'orbit.eth', eth: 5 },
  { who: 'Card', eth: 1 },
  { who: 'You', eth: 1 },
]
const CAMPAIGN_CAPTIONS = [
  'A team posts a mission: a 50 ETH goal and 28 days to reach it.',
  'Anyone can contribute, with ETH or a debit card.',
  'Every contribution is public, so anyone can check the total.',
  'Contributors get mission tokens back for what they put in.',
  'Goal reached before the deadline. The mission is a go.',
  'The campaign closes at 60 ETH, and the funds go to work.',
]

export function CampaignScene() {
  return (
    <Scene
      name="The campaign"
      label="A mission with a 50 ETH goal and 28 days collects contributions in ETH and by card, passes its goal, and closes at 60 ETH"
      captions={CAMPAIGN_CAPTIONS}
    >
      {(step) => {
        const latest = CONTRIBUTIONS.slice(0, step + 1)
          .flatMap((c, id) => (c ? [{ ...c, id }] : []))
          .reverse()
          .slice(0, 4)
        return (
          <div className="grid gap-7 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <div>
              <p className="text-lg font-semibold">{MISSION.name}</p>
              <p className="mb-5 text-white/80">Seeds for the first lunar greenhouse</p>
              <Raised raised={RAISED[step]} />
              <FundingBar raised={RAISED[step]} goal={MISSION.goal} />
              <div className="mt-3 flex justify-between gap-3">
                <span className="tabular-nums text-white/80">
                  {DAYS_LEFT[step] > 0 ? `${DAYS_LEFT[step]} days left` : 'Closed'}
                </span>
                <motion.span
                  initial={false}
                  animate={{ opacity: RAISED[step] >= MISSION.goal ? 1 : 0 }}
                  className="font-semibold"
                >
                  Goal reached
                </motion.span>
              </div>
            </div>
            {/* No room beside the bar on a phone. The caption says what happened. */}
            <div className="hidden h-40 flex-col gap-2 overflow-hidden border-l border-white/25 pl-5 sm:flex">
              <p className="font-semibold">Contributions</p>
              <AnimatePresence initial={false}>
                {latest.map((c, i) => (
                  <motion.div
                    key={c.id}
                    layout
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: i === 0 ? 1 : 0.8, x: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex justify-between gap-2"
                  >
                    <span className="truncate">{c.who}</span>
                    <span className="font-semibold tabular-nums">{c.eth}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
              {latest.length === 0 && <p className="text-white/80">None yet</p>}
            </div>
          </div>
        )
      }}
    </Scene>
  )
}

// ── 2. Contribute → tokens ────────────────────────────────────────────────

const SPLIT = [
  { who: 'You', tokens: 1000, pct: '50%', color: COLORS.you, locked: false },
  { who: 'Team', tokens: 600, pct: '30%', color: COLORS.team, locked: true },
  { who: 'MoonDAO', tokens: 350, pct: '17.5%', color: COLORS.moondao, locked: true },
  { who: 'Trading pool', tokens: 50, pct: '2.5%', color: COLORS.pool, locked: true },
]
const CONTRIBUTE_CAPTIONS = [
  'You contribute 1 ETH to the mission.',
  `At the standard rate, 1 ETH mints 2,000 ${MISSION.token}.`,
  'Half of them, 1,000, go straight to your wallet.',
  'The other half is reserved for the team, MoonDAO and a trading pool.',
  'Those reserved tokens are locked, so the team only wins if the mission does.',
  'Your tokens give you a stake in the mission and a voice in where it goes.',
]

export function ContributeScene() {
  return (
    <Scene
      name="Mission tokens"
      label={`1 ETH mints 2,000 ${MISSION.token}: 1,000 to you, 600 to the team, 350 to MoonDAO and 50 to a trading pool, with the reserved tokens locked`}
      captions={CONTRIBUTE_CAPTIONS}
    >
      {(step) => {
        const rows = step >= 3 ? SPLIT.length : step >= 2 ? 1 : 0
        return (
          <div className="grid gap-5">
            <div className="flex items-center gap-4">
              <span className="text-3xl font-semibold">1 ETH</span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M5 12h14m-6-6 6 6-6 6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <motion.span
                initial={false}
                animate={{ opacity: step >= 1 ? 1 : 0.35 }}
                className="text-3xl font-semibold tabular-nums"
              >
                {step >= 1 ? '2,000' : '0'} <span className="text-base">{MISSION.token}</span>
              </motion.span>
            </div>
            <div className="grid gap-3.5">
              {SPLIT.map((row, i) => (
                <motion.div
                  key={row.who}
                  initial={false}
                  animate={{ opacity: i < rows ? 1 : 0.25 }}
                  transition={SPRING}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <Dot color={row.color} />
                      <span className="truncate">{row.who}</span>
                      {row.locked && step >= 4 && <Lock />}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      <span className="font-semibold">
                        {i < rows ? row.tokens.toLocaleString('en-US') : '–'}
                      </span>{' '}
                      <span className="text-white/80">{row.pct}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.12]">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: row.color }}
                      initial={false}
                      animate={{ width: i < rows ? `${(row.tokens / 1000) * 100}%` : '0%' }}
                      transition={SPRING}
                    />
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )
      }}
    </Scene>
  )
}

// ── 3. Goal reached → where the ETH goes ──────────────────────────────────

const RAISED_TOTAL = RAISED[RAISED.length - 1]
const PAYOUTS = [
  { to: 'Mission team', pct: 90, color: COLORS.team },
  { to: 'MoonDAO treasury', pct: 2.5, color: COLORS.moondao },
  { to: 'Trading pool', pct: 5, color: COLORS.pool },
  { to: 'Juicebox', pct: 2.5, color: COLORS.juicebox },
]
const PAYOUT_CAPTIONS = [
  `The mission closed at ${RAISED_TOTAL} ETH, past its ${MISSION.goal} ETH goal.`,
  `90%, ${RAISED_TOTAL * 0.9} ETH, goes to the team to build the mission.`,
  'In this example, 2.5% goes to the MoonDAO treasury.',
  `5% seeds a Uniswap pool with 2.5% of the tokens, so ${MISSION.token} can be traded.`,
  '2.5% goes to Juicebox, the audited protocol that holds the funds.',
  'Every payout is public, so anyone can trace where the money went.',
]

export function PayoutScene() {
  return (
    <Scene
      name="Goal reached"
      label={`Example: ${RAISED_TOTAL} ETH raised is split 90% to the team, 5% to a trading pool, 2.5% to the MoonDAO treasury and 2.5% to Juicebox`}
      captions={PAYOUT_CAPTIONS}
    >
      {(step) => (
        <div className="grid gap-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-3xl font-semibold tabular-nums">{RAISED_TOTAL} ETH</span>
            <span className="text-white/80">raised</span>
          </div>
          <div className="flex h-5 w-full gap-0.5 overflow-hidden rounded-md bg-white/[0.12]">
            {PAYOUTS.map((p, i) => (
              <motion.div
                key={p.to}
                className="h-full"
                style={{ background: p.color }}
                initial={false}
                animate={{ width: i < step ? `${p.pct}%` : '0%' }}
                transition={SPRING}
              />
            ))}
          </div>
          <div className="grid gap-2.5">
            {PAYOUTS.map((p, i) => (
              <motion.div
                key={p.to}
                initial={false}
                animate={{ opacity: i < step ? 1 : 0.35 }}
                className="flex items-center gap-2"
              >
                <Dot color={p.color} />
                <span className="min-w-0 truncate">{p.to}</span>
                <span className="ml-auto shrink-0 font-semibold tabular-nums">
                  {eth((RAISED_TOTAL * p.pct) / 100)}
                </span>
                <span className="w-14 shrink-0 text-right tabular-nums text-white/80">
                  {p.pct}%
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </Scene>
  )
}

// ── 4. Goal missed → refunds ──────────────────────────────────────────────

const MISSED = [
  { raised: 30, days: '3 days left' },
  { raised: 32, days: 'Deadline' },
  { raised: 32, days: 'Goal missed' },
  { raised: 32, days: '28 days to redeem' },
  { raised: 32, days: '27 days to redeem' },
  { raised: 32, days: '27 days to redeem' },
]
const REFUND_CAPTIONS = [
  'In this example the team enabled refunds. Other teams may not.',
  'The deadline arrives with 32 of 50 ETH raised.',
  'Missing a goal does not trigger an automatic payment.',
  'This example mission opens a 28-day refund window.',
  'Eligible contributors can redeem their tokens during the window.',
  'The amount may be less than you contributed. Check the terms before backing a mission.',
]

export function RefundScene() {
  return (
    <Scene
      name="Goal missed"
      label="Example only: a mission with refunds enabled misses its goal. Eligible contributors can redeem tokens within 28 days. The amount depends on the mission’s terms."
      captions={REFUND_CAPTIONS}
    >
      {(step) => {
        const now = MISSED[step]
        return (
          <div>
            <Raised raised={now.raised} />
            <FundingBar raised={now.raised} goal={MISSION.goal} />
            <p className="mt-3 tabular-nums text-white/80">{now.days}</p>
            <dl className="mt-6 grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-white/[0.07] px-4 py-3">
                <dt className="text-white/80">Your {MISSION.token}</dt>
                <dd className="text-xl font-semibold tabular-nums">1,000</dd>
              </div>
              <div
                className={`rounded-xl px-4 py-3 transition-colors duration-300 ${
                  step >= 3 ? 'bg-white text-[#0a0e45]' : 'bg-white/[0.07]'
                }`}
              >
                <dt className={step >= 3 ? '' : 'text-white/80'}>Refunds</dt>
                <dd className="text-xl font-semibold">{step >= 3 ? 'Open' : 'Closed'}</dd>
              </div>
            </dl>
          </div>
        )
      }}
    </Scene>
  )
}

// ── 5. Vesting ────────────────────────────────────────────────────────────

// Year shown on the timeline at each step, and the share unlocked then:
// nothing before the 1-year cliff, then linear from launch to year 4 (Vesting.sol).
const VEST_YEAR = [0, 0.6, 1, 2, 3, 4]
const unlockedAt = (year: number) => (year < 1 ? 0 : Math.min(100, (year / 4) * 100))
const VEST_HOLDERS = [
  { who: 'Mission team', color: COLORS.team },
  { who: 'MoonDAO', color: COLORS.moondao },
]
const VESTING_CAPTIONS = [
  'At launch, the team’s and MoonDAO’s tokens are locked.',
  'Nothing unlocks during the first year.',
  'After one year, a quarter unlocks at once.',
  'After that, the rest unlocks a little every day.',
  'Three quarters unlocked by year three.',
  'Fully unlocked after four years, so the team stays invested the whole way.',
]

export function VestingScene() {
  return (
    <Scene
      name="Locked tokens"
      label="Team and MoonDAO tokens stay locked for one year, a quarter unlocks after that year, and the rest unlocks steadily until year four"
      captions={VESTING_CAPTIONS}
    >
      {(step) => {
        const year = VEST_YEAR[step]
        const unlocked = unlockedAt(year)
        return (
          <div className="grid gap-7">
            <div>
              <div className="relative h-1.5 w-full rounded-full bg-white/[0.15]">
                <motion.span
                  className="absolute inset-y-0 left-0 rounded-full bg-white"
                  initial={false}
                  animate={{ width: `${(year / 4) * 100}%` }}
                  transition={SPRING}
                />
              </div>
              <div className="relative mt-2 h-6 text-white/80">
                {['Launch', '1 year', '2', '3', '4 years'].map((mark, i) => (
                  <span
                    key={mark}
                    className="absolute whitespace-nowrap"
                    style={{ left: `${i * 25}%`, transform: `translateX(-${i * 25}%)` }}
                  >
                    {mark}
                  </span>
                ))}
              </div>
            </div>
            <div className="grid gap-5">
              {VEST_HOLDERS.map((h) => (
                <div key={h.who}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <Dot color={h.color} />
                      <span className="truncate">{h.who}</span>
                      <Lock open={unlocked >= 100} />
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {unlocked}% unlocked
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.12]">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: h.color }}
                      initial={false}
                      animate={{ width: `${unlocked}%` }}
                      transition={SPRING}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      }}
    </Scene>
  )
}
