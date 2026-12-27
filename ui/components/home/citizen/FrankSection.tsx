import Image from 'next/image'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function FrankSection() {
  return (
    <section className={s.frank} data-cta-location="frank" aria-labelledby="frank-title">
      <div className={s.frankPicture}>
        <Image
          src="/assets/home-frank-balloon.webp"
          alt="A white passenger capsule hangs from a clear balloon at sunrise, high above the curve of the Earth"
          fill
          sizes="(min-width: 900px) 100vw, 220vw"
          className={s.frankImg}
        />
      </div>
      <div className={`${styles.wrap} ${s.frankWords}`}>
        <Reveal className={s.frankCopy}>
          <h2 id="frank-title" className={`${styles.display} ${s.frankHeading}`}>
            Win the seat beside Frank White.
          </h2>
          <p className={`${styles.body} mt-5 md:text-lg`}>
            Frank named the Overview Effect. MoonDAO secured a whole capsule to fly him to the edge
            of space. The seat beside him goes to a Citizen, chosen by the community.
          </p>
          <ul className={s.facts}>
            <li className={s.fact}>About 25 km up</li>
            <li className={s.fact}>3 hours at the top</li>
            <li className={s.fact}>Citizens only</li>
          </ul>
          <div className="mt-6">
            <CitizenButton href="/frank" variant="link">
              How the seat is chosen
            </CitizenButton>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
