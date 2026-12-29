import { motion } from 'framer-motion'
import { type ReactNode, useRef } from 'react'
import {
  SPRING,
  SceneFrame,
  StepCaption,
  useReplay,
  useSceneStep,
  type SceneTag,
} from '@/components/explainer/scene'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './ProjectSystem.module.css'

const SUN = '#ffce5c'
const tag = (label: string): SceneTag => ({ label, text: 'text-white', bg: 'bg-white/15' })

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

function Check({ on }: { on: boolean }) {
  return (
    <span
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${
        on ? 'bg-white text-[#0a0e45]' : 'bg-white/[0.12]'
      }`}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" opacity={on ? 1 : 0} aria-hidden>
        <path
          d="m5 13 4.5 4.5L19 7.5"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

/** A list that fills in, one line at a time. */
function Checklist({ items, done }: { items: string[]; done: number }) {
  return (
    <div className="grid gap-4 text-lg">
      {items.map((item, i) => (
        <div
          key={item}
          className={`flex items-center gap-3 transition-opacity duration-300 ${
            i < done ? '' : 'opacity-60'
          }`}
        >
          <Check on={i < done} />
          {item}
        </div>
      ))}
    </div>
  )
}

const REPLIES = [
  { who: 'A senator', text: 'Have you seen the earlier work on simulated Moon dust?' },
  { who: 'An engineer', text: 'I can help run the vacuum tests.' },
]

function IdeaScene() {
  return (
    <Scene
      name="In Discord"
      label="Someone posts an idea for testing seals against lunar dust in Discord. A senator points to earlier work, and an engineer offers to help."
      captions={[
        'You post the problem and how you would solve it.',
        'People point you to work that already exists.',
        'Some offer to help. Now you have the start of a team.',
      ]}
    >
      {(step) => (
        <div className="grid gap-5">
          <div>
            <p className="font-semibold">You</p>
            <p className="mt-0.5 text-lg">
              Moon dust ruins seals. I want to build an open test rig to find ones that last.
            </p>
          </div>
          {REPLIES.map((reply, i) => (
            <motion.div
              key={reply.who}
              initial={false}
              animate={{ opacity: step > i ? 1 : 0, y: step > i ? 0 : 8 }}
              transition={SPRING}
              className="border-l-2 border-white/30 pl-4"
            >
              <p className="font-semibold">{reply.who}</p>
              <p className="mt-0.5 text-white/85">{reply.text}</p>
            </motion.div>
          ))}
        </div>
      )}
    </Scene>
  )
}

const TEMPLATE = ['The problem', 'What you will deliver', 'Who is on the team', 'What it costs']

function ProposalScene() {
  return (
    <Scene
      name="The template"
      label="The proposal template asks for the problem, what you will deliver, who is on the team and what it costs"
      captions={[
        'Start with the problem you want to solve.',
        'Say what people will be able to see or use at the end.',
        'List your team and the similar work they have done.',
        'Add up what it costs, and send it in.',
      ]}
    >
      {(step) => <Checklist items={TEMPLATE} done={step + 1} />}
    </Scene>
  )
}

// Four example proposals and the share of members' votes each one gets.
const VOTES = [
  { name: 'Seal test rig', share: 34 },
  { name: 'Crater maps', share: 27 },
  { name: 'Radio kit', share: 22 },
  { name: 'Habitat study', share: 17 },
]
const FUNDED = 3

function VoteScene() {
  return (
    <Scene
      name="The vote"
      label="Four proposals approved by the Senate get 34%, 27%, 22% and 17% of members' votes. The top three are funded."
      captions={[
        'You present at Town Hall, and people ask questions.',
        'The Senate decides which proposals go to a member vote.',
        'Members split their votes between those proposals.',
        'The three with the most votes are funded.',
      ]}
    >
      {(step) => (
        <div className="grid gap-5">
          {VOTES.map((vote, i) => {
            const funded = step >= 3 && i < FUNDED
            return (
              <div key={vote.name}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-lg">{vote.name}</span>
                  <span className="shrink-0 tabular-nums">
                    {funded && <span className="mr-3 font-semibold">Funded</span>}
                    {step >= 2 ? `${vote.share}%` : step === 1 ? 'Approved' : 'Presented'}
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/[0.12]">
                  <motion.div
                    className="h-full rounded-full"
                    initial={false}
                    animate={{
                      width: step >= 2 ? `${(vote.share / VOTES[0].share) * 100}%` : '0%',
                      backgroundColor: funded ? SUN : '#ffffff',
                    }}
                    transition={SPRING}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Scene>
  )
}

const WORK = [
  'Progress shared every month',
  'Final report sent',
  'Unspent money returned',
  'Reward shared by the team',
]

function WorkScene() {
  return (
    <Scene
      name="After the vote"
      label="A funded team shares its progress every month, sends a final report, returns unspent money and earns a reward"
      captions={[
        'You share your progress and come to the weekly Town Halls.',
        'At the end, you report what you made and what you learned.',
        'Money you did not spend goes back to MoonDAO.',
        'Members vote on how finished projects share the reward.',
      ]}
    >
      {(step) => <Checklist items={WORK} done={step + 1} />}
    </Scene>
  )
}

const STEPS = [
  {
    title: 'Share your idea',
    body: 'Post it in Discord, even if it is rough. Early feedback makes a stronger proposal.',
    Example: IdeaScene,
  },
  {
    title: 'Write a proposal',
    body: 'Fill in the template and send it by the second Thursday of the quarter. The Senate reads it, and you can still make changes until two days before it votes.',
    Example: ProposalScene,
  },
  {
    title: 'Present it and get votes',
    body: 'Present at Town Hall. The Senate approves or turns down each proposal, then members choose between the approved ones. The top three are funded.',
    Example: VoteScene,
  },
  {
    title: 'Do the work',
    body: 'Build in the open and finish with a report. Completed projects can earn a reward on top of their funding.',
    Example: WorkScene,
  },
]

/** From an idea to a finished project, with an example of each step. */
export default function ProposalJourney() {
  return (
    <ol className={styles.steps}>
      {STEPS.map(({ title, body, Example }, i) => (
        <li key={title}>
          <div>
            <p className={styles.stepLabel}>Step {i + 1}</p>
            <h3 className={home.title}>{title}</h3>
            <p>{body}</p>
          </div>
          <Example />
        </li>
      ))}
    </ol>
  )
}
