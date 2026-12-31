import Link from 'next/link'
import type { ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { BuyScene, DecayScene, LockLengthScene, SquareRootScene, VoteScene } from './scenes'
import styles from '../Mooney.module.css'

function Step(props: {
  number: number
  title: string
  children: ReactNode
  scene: ReactNode
  link?: { href: string; label: string }
}) {
  return (
    <li className={styles.step}>
      <div>
        <h2 className={home.title}>
          {props.number}. {props.title}
        </h2>
        {props.children}
        {props.link && (
          <Link href={props.link.href} className={home.link}>
            {props.link.label}
          </Link>
        )}
      </div>
      <div>{props.scene}</div>
    </li>
  )
}

export default function MooneyHowItWorks() {
  return (
    <ol id="how-it-works" className={`${styles.steps} scroll-mt-24`}>
      <Step
        number={1}
        title="Buy MOONEY"
        scene={<BuyScene />}
        link={{ href: '/get-mooney', label: 'Get MOONEY' }}
      >
        <p>
          Sign in with a wallet, email, phone, or a Google, X, Discord or GitHub account. If you
          don&apos;t have a wallet yet, one is created for you.
        </p>
        <p>
          Pay with ETH on Ethereum, Arbitrum or Base. If the price moves more than 5% before it goes
          through, the swap is cancelled.
        </p>
      </Step>

      <Step
        number={2}
        title="Lock it to vote"
        scene={<LockLengthScene />}
        link={{ href: '/lock', label: 'Lock MOONEY' }}
      >
        <p>
          Lock MOONEY for one week to four years and you get vMOONEY, which counts in votes. The
          longer you lock, the more you get.
        </p>
        <p>
          A four-year lock gives 1 vMOONEY for each MOONEY. A one-year lock gives a quarter of that.
        </p>
      </Step>

      <Step number={3} title="Voting power winds down" scene={<DecayScene />}>
        <p>
          Your MOONEY stays yours, held by the lock contract. As the unlock date gets closer your
          vMOONEY falls steadily, reaching zero on the day the lock ends.
        </p>
        <p>
          Add more MOONEY or extend the lock at any time to top it back up. Once the lock expires,
          withdraw your MOONEY.
        </p>
      </Step>

      <Step number={4} title="Big holders count for less" scene={<SquareRootScene />}>
        <p>
          Your voting power is the square root of your vMOONEY, counted across every network you
          hold it on. 4× the vMOONEY gives 2× the voting power.
        </p>
      </Step>

      <Step
        number={5}
        title="Vote on where funds go"
        scene={<VoteScene />}
        link={{ href: '/projects', label: 'See this quarter’s projects' }}
      >
        <p>
          In each quarter&apos;s Member Vote, split your voting power across the Senate-approved
          project proposals as percentages. The top proposals get funded.
        </p>
        <p>Retroactive rewards for completed projects are allocated the same way.</p>
      </Step>
    </ol>
  )
}
