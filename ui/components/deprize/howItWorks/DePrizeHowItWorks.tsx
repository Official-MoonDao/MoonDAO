import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  DEPRIZE_AVAILABILITY_LEGEND,
  DEPRIZE_PRIZE_RULES_URL,
  DEPRIZE_RISK_DISCLOSURES_URL,
  DEPRIZE_TERMS_URL,
  deprizeOgDescription,
} from '@/lib/deprize/constants'
import { BASE_ARTWORK } from '@/lib/deprize/presentation'
import p from '@/components/deprize/Prize.module.css'
import PrizeShell from '@/components/deprize/PrizeShell'
import { TOUCH } from '@/components/deprize/detail/primitives'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { BetScene, OddsRaceScene, PredictScene, PrizeScene, ResolveScene } from './scenes'

function Step({
  id,
  step,
  title,
  scene,
  children,
}: {
  id?: string
  /** "Step 1", or nothing for the introduction. */
  step?: string
  title: string
  scene: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id} className={`${p.section} ${p.explain}`}>
      <div>
        {step && <p className={p.step}>{step}</p>}
        <h2 className={`${home.title} ${p.explainTitle}`}>{title}</h2>
        {children}
      </div>
      {scene}
    </section>
  )
}

const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: 'What do the percentages mean?',
    a: 'The market’s current chance that a competitor wins. They move every time someone bets.',
  },
  {
    q: 'How much can I win?',
    a: 'Each winning share pays 1 ETH. Buying at a 25% chance pays about 4 times your bet. The 5% prize share, the market fee and the price move from your own bet make it a little less.',
  },
  {
    q: 'Can I get out before the race ends?',
    a: 'Yes. While the market is open you can cash out your shares at the current price, less the market fee.',
  },
  {
    q: 'Who decides the winner?',
    a: 'An expert review committee checks the evidence against the published rules. MoonDAO’s Senate votes, anyone can challenge the result for at least 72 hours, and then the result is final.',
  },
  {
    q: 'What if nobody gets there?',
    a: 'If a DePrize is cancelled or ends with no winner, every share pays the same, whichever team it backs: 1 ETH divided by the number of choices in the market. That can be less than you paid. The 5% prize share and the market fee are not returned. If your bet also gave you the prize’s own token, you may be able to cash that in for a share of the pool.',
  },
  {
    q: 'Where does the prize go?',
    a: 'To the winning team. For Moon capability prizes it buys a community payload on the winner’s next flight.',
  },
  {
    q: 'Does betting affect who wins?',
    a: 'No. Only the published criteria decide the winner. Competitors and insiders are not allowed to bet.',
  },
]

const LEGAL = [
  { label: 'Terms', href: DEPRIZE_TERMS_URL },
  { label: 'Prize Rules', href: DEPRIZE_PRIZE_RULES_URL },
  { label: 'Risks', href: DEPRIZE_RISK_DISCLOSURES_URL },
]

export default function DePrizeHowItWorks() {
  return (
    <>
      <Head
        title="How DePrize works"
        description={deprizeOgDescription(
          'Predict for free or bet ETH. Every bet grows the prize.'
        )}
      />
      <PrizeShell
        artwork={BASE_ARTWORK}
        header={
          <>
            <div className={p.crumbs}>
              <Link href="/deprize" className={`${p.link} inline-flex items-center ${TOUCH}`}>
                All prizes
              </Link>
            </div>
            <h1 className={`${home.display} ${p.name}`}>How DePrize works</h1>
            <p className={p.question}>
              Each DePrize is a race to a real lunar milestone, like landing on the Moon or making
              fuel there. Pick who you think gets there first.
            </p>
            <div className={p.headActions}>
              <CitizenButton href="/deprize">See the prizes</CitizenButton>
              <CitizenButton href="/moonbase/tour" variant="ghost">
                Take the Moonbase tour
              </CitizenButton>
            </div>
          </>
        }
      >
        <Step title="Who gets to the Moon first?" scene={<OddsRaceScene />}>
          <p>
            Every competitor has a chance to win, and the chances move as people bet. Predict for
            free, or back your pick with ETH. Every bet grows the prize for the team that wins.
          </p>
        </Step>

        <Step id="step-1" step="Step 1" title="Predict for free" scene={<PredictScene />}>
          <p>Choose who you think will win. It costs nothing and anyone can do it.</p>
          <p>
            Predictions from Citizens are weighted by voting power and combine into the DAO
            forecast. When the race ends, accurate predictions climb the leaderboard.
          </p>
        </Step>

        <Step step="Step 2" title="Back your pick with ETH" scene={<BetScene />}>
          <p>
            The price of a share is the current chance. At 25%, a share costs 0.25 ETH and pays 1
            ETH if that team wins, so your bet can return about 4 times what you put in.
          </p>
          <p>
            About 5% of every bet goes straight into the prize. Your bet also moves the odds toward
            your pick.
          </p>
        </Step>

        <Step step="Step 3" title="The prize grows" scene={<PrizeScene />}>
          <p>
            The prize pool fills from a share of every bet and from anyone who funds it directly.
            The more people take part, the bigger the reward for whoever gets there first.
          </p>
          <p>Bettors don’t share in the prize. It goes to the winning team.</p>
        </Step>

        <Step step="Step 4" title="A winner is decided" scene={<ResolveScene />}>
          <p>
            Experts check the evidence against rules published before betting opened. The Senate
            votes, anyone can challenge for at least 72 hours, and then the result is final.
          </p>
          <p>
            Winning shares pay 1 ETH each. If there’s no winner, or the race is cancelled, every
            share pays the same amount, which is less than 1 ETH.
          </p>
        </Step>

        <section className={p.section} aria-labelledby="predict-or-bet">
          <h2 id="predict-or-bet" className={`${home.title} ${p.sectionTitle}`}>
            Predict or bet?
          </h2>
          <div className={p.choices}>
            <div>
              <h3 className={p.panelTitle}>Predict</h3>
              <ul>
                <li>Free, and open to everyone worldwide</li>
                <li>Citizens’ picks count by voting power in the DAO forecast</li>
                <li>Scored on the leaderboard</li>
                <li>No money at stake</li>
              </ul>
            </div>
            <div>
              <h3 className={p.panelTitle}>Add ETH</h3>
              <ul>
                <li>Uses ETH, priced at the current chance</li>
                <li>Winning shares pay 1 ETH each</li>
                <li>About 5% of every bet grows the prize</li>
                <li>Cash out any time the market is open</li>
                <li>You can lose everything you put in</li>
                <li>Not available everywhere</li>
              </ul>
            </div>
          </div>
        </section>

        <section className={p.section} aria-labelledby="questions">
          <h2 id="questions" className={`${home.title} ${p.sectionTitle}`}>
            Questions
          </h2>
          <div className={p.faq}>
            {FAQS.map((faq) => (
              <details key={faq.q} className={p.details}>
                <summary>
                  {faq.q}
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
                    <path d="m5 9 7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2.6" />
                  </svg>
                </summary>
                <p>{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={p.section} aria-labelledby="pick">
          <h2 id="pick" className={`${home.title} ${p.sectionTitle}`}>
            Pick your winner
          </h2>
          <CitizenButton href="/deprize">See the prizes</CitizenButton>
          <p className={`${p.note} mt-6`}>{DEPRIZE_AVAILABILITY_LEGEND}</p>
          <ul className={p.links}>
            {LEGAL.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={`${p.link} inline-flex items-center ${TOUCH}`}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </PrizeShell>
    </>
  )
}
