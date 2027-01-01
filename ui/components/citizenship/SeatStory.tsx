import Image from 'next/image'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'
import { FLOWN_CITIZENS, SeatFinePrint } from './SeatHero'
import seat from './Seat.module.css'

const SEAT_STEPS = [
  {
    title: 'Become a Citizen',
    body: 'Sign in, add a short bio, and pay once for 12 months of Citizenship.',
  },
  {
    title: 'Enter the selection',
    body: 'Citizens who are 18 or older and have not been to space can enter and rally support on the Fly with Frank leaderboard.',
  },
  {
    title: 'The community chooses',
    body: 'Four rounds narrow the field: support from people who fund the mission, a written essay, a review by astronauts, and a final community vote.',
  },
]

/**
 * The second screen of /citizenship/seat: who has already flown, what the
 * open seat is, and the three steps from Citizen to candidate. Every claim
 * comes from the Overview Effect Flight update and terms.
 */
export default function SeatStory({ href }: { href: string }) {
  return (
    <>
      <section
        data-cta-location="paid_landing_seat_proof"
        className={`${s.section} ${styles.print} ${seat.proof}`}
      >
        <div className={styles.wrap}>
          <Reveal className={c.head}>
            <h2 className={styles.heading}>Two Citizens have already flown.</h2>
            <p className={styles.lead}>
              MoonDAO sent them to space. Now the community is choosing who flies with Frank White.
            </p>
          </Reveal>
          <ul className={seat.prints}>
            {FLOWN_CITIZENS.map((person, i) => (
              <Reveal as="li" picture key={person.name} delay={i * 70}>
                <div className={seat.print}>
                  <Image
                    src={person.image}
                    alt={person.name}
                    width={600}
                    height={600}
                    sizes="(min-width: 600px) 430px, 90vw"
                  />
                  <div className={seat.printWords}>
                    <h3 className={seat.printName}>{person.name}</h3>
                    <p>Flew to space in {person.year}.</p>
                    <p>{person.note}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </ul>
          <p className={seat.note}>
            Both flew on rockets. The open seat is a different kind of flight, to the stratosphere.
          </p>
        </div>
      </section>

      <section
        data-cta-location="paid_landing_seat_offer"
        className={`${s.section} ${styles.print} ${seat.seat}`}
      >
        <div className={`${styles.wrap} ${c.split}`}>
          <Reveal picture className={seat.seatPicture}>
            <Image
              src="/assets/citizenship-seat/open-seat.webp"
              alt="Illustration of two seats at a capsule window above the Earth: one taken, one empty and glowing"
              width={1100}
              height={1240}
              sizes="(min-width: 1024px) 44vw, 92vw"
            />
            {/* Portrait: planetary.org */}
            <Image
              src="/assets/home-voices/frank-white.webp"
              alt="Frank White"
              width={220}
              height={220}
              className={seat.portrait}
            />
          </Reveal>
          <Reveal className={seat.words}>
            <h2 className={styles.heading}>One seat beside Frank. Who gets it?</h2>
            <p className={styles.body}>
              Frank White, author of <em>The Overview Effect</em>, is flying with MoonDAO to the
              stratosphere, in a pressurized capsule lifted by a balloon, not on a rocket. The seat
              beside him is open, and the community will choose who fills it.
            </p>
            <p className={`${styles.title} ${seat.goes}`}>It goes to a Citizen.</p>
            <CtaButton href={href}>Become a Citizen</CtaButton>
            <SeatFinePrint />
          </Reveal>
        </div>
      </section>

      <section
        data-cta-location="paid_landing_seat_steps"
        className={`${s.section} ${styles.print}`}
      >
        <Backdrop src="/assets/citizenship-seat/runway.webp" focus="50% 0%">
          <div className={seat.runwayShade} />
        </Backdrop>
        <div className={`${styles.wrap} ${seat.stepsHead}`}>
          <Reveal>
            <h2 className={styles.heading}>Three steps to the selection</h2>
          </Reveal>
          <Reveal as="ol" className={`${s.nextSteps} ${c.steps}`} delay={60}>
            {SEAT_STEPS.map((step, i) => (
              <li key={step.title} className={s.nextStep}>
                <span className={s.nextNumber} aria-hidden>
                  {i + 1}
                </span>
                <div>
                  <h3 className={s.nextName}>{step.title}</h3>
                  <p className={s.nextDetail}>{step.body}</p>
                </div>
              </li>
            ))}
          </Reveal>
          <div className={seat.stepsCta}>
            <CtaButton href={href}>Become a Citizen</CtaButton>
          </div>
        </div>
      </section>
    </>
  )
}
