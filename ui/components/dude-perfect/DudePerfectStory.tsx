import Image from 'next/image'
import Link from 'next/link'
import { Arrow } from '@/components/home/citizen/CitizenButton'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'

const DUDE_PERFECT_VIDEO = 'https://www.youtube.com/watch?v=YXXlSG-du7c'

const MILESTONES = [
  {
    when: '2022',
    title: 'The community picks an astronaut',
    body: 'MoonDAO members voted to select Coby Cotton, Dude Perfect co-founder, as our first citizen astronaut.',
  },
  {
    when: 'Aug 2022',
    title: 'Liftoff on Blue Origin NS-22',
    body: 'Coby flew to the edge of space on a New Shepard rocket. The first crowdraised astronaut, sent up by a community.',
  },
  {
    when: 'Aug 2024',
    title: 'A second astronaut, Dr. Eiman Jahangir',
    body: 'An everyday person, chosen through a public sweepstakes, flew on Blue Origin NS-26.',
  },
  {
    when: 'Early 2025',
    title: 'Our constitution lands on the Moon',
    body: 'We wrote a constitution for self-governance and sent it to the lunar surface.',
  },
]

export default function DudePerfectStory() {
  return (
    <section
      id="the-story"
      className={`${s.section} ${styles.print} ${c.night} ${c.anchor}`}
      aria-labelledby="dp-story-title"
    >
      <div className={`${styles.wrap} ${c.split}`}>
        <Reveal as="figure" picture className={c.picture}>
          <Image
            src="/assets/dude-perfect.jpg"
            alt="Coby Cotton and the MoonDAO crew in front of the Blue Origin New Shepard rocket"
            width={2048}
            height={1366}
            sizes="(min-width: 1024px) 46vw, 92vw"
          />
          <figcaption>Coby Cotton with the MoonDAO crew, Blue Origin NS-22</figcaption>
        </Reveal>

        <div>
          <Reveal>
            <h2 id="dp-story-title" className={styles.title}>
              That flight was powered by a community vote.
            </h2>
            <p className={`${styles.body} mt-4`}>
              Space fans around the world picked Coby and paid for his flight together. We did it
              again two years later. That community is MoonDAO, and it&apos;s open to you.
            </p>
          </Reveal>
          <Reveal as="ol" className={`${c.dates} mt-8`} delay={60}>
            {MILESTONES.map((milestone) => (
              <li key={milestone.title} className={c.date}>
                <p className={c.dateWhen}>{milestone.when}</p>
                <h3 className={c.dateName}>{milestone.title}</h3>
                <p className={c.dateText}>{milestone.body}</p>
              </li>
            ))}
          </Reveal>
          <Reveal className="mt-8">
            <CtaButton href={DUDE_PERFECT_VIDEO} target="_blank" variant="secondary">
              Watch Dude Perfect&apos;s video
            </CtaButton>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

const WORK = [
  {
    title: 'Fund the future of space',
    body: 'Members vote on proposals and direct the treasury. They have approved $1.6M+ across 100+ projects, from zero-g research to lunar habitat design.',
    href: '/projects',
    cta: 'See funded projects',
  },
  {
    title: 'Fly everyday people to space',
    body: 'We have sent two people to space. Citizens can apply when Zero-G flights, training and more spaceflights open.',
    href: '/marketplace',
    cta: 'Browse the Marketplace',
  },
  {
    title: 'Build in the open',
    body: 'Every proposal, vote and treasury movement is public.',
    href: '/treasury',
    cta: 'See the treasury',
  },
  {
    title: 'Go back to the Moon, together',
    body: 'We bring together teams, funding and tools for a permanent lunar settlement. Our constitution is already up there.',
    href: '/constitution',
    cta: 'Read the constitution',
  },
]

export function WhatIsMoonDAO() {
  return (
    <section
      className={`${s.section} ${styles.print} ${c.dusk}`}
      aria-labelledby="dp-moondao-title"
    >
      <div className={styles.wrap}>
        <Reveal className={c.head}>
          <h2 id="dp-moondao-title" className={styles.heading}>
            The internet&apos;s space program.
          </h2>
          <p className={c.lead}>
            MoonDAO is a place to fund, build and compete on projects that bring humanity closer to
            living on the Moon. Its members run it.
          </p>
        </Reveal>
        <Reveal as="ul" className={c.topics} delay={60}>
          {WORK.map((item) => (
            <li key={item.title}>
              <Link href={item.href} className={c.topic}>
                <h3 className={c.topicName}>{item.title}</h3>
                <p className={c.topicText}>{item.body}</p>
                <span className={c.topicMore}>
                  {item.cta}
                  <Arrow />
                </span>
              </Link>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
