import Image from 'next/image'
import Link from 'next/link'
import Backdrop from './Backdrop'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function MoonBaseGame() {
  return (
    <section
      className={`${s.section} ${styles.print}`}
      data-cta-location="moonbase"
      aria-labelledby="game-title"
    >
      <Backdrop src="/assets/home-print/map-lines.webp">
        <div className={s.contourShade} />
      </Backdrop>
      <div className={`${styles.wrap} ${s.split}`}>
        <Reveal picture>
          <Link href="/moonbase" className="block" aria-label="Explore Moon Base Zero">
            <span className={`${s.gameFrame} block`}>
              <Image
                src="/assets/home-base/moon-base-zero.webp"
                alt="Moon Base Zero: a town of landers, solar arrays and domes on a gray lunar plain, with Earth and the Milky Way above"
                fill
                sizes="(min-width: 1024px) 56vw, 100vw"
                className={s.gameImg}
              />
            </span>
          </Link>
        </Reveal>
        <Reveal delay={80}>
          <h2
            id="game-title"
            className={styles.title}
            style={{ fontSize: 'clamp(2rem, 3.4vw, 3.25rem)' }}
          >
            Now build your own base.
          </h2>
          <p className={`${styles.body} mt-4`}>
            Moon Base Zero is free to play, on real NASA terrain, with the machines being built for
            the Moon today.
          </p>
          <div className="mt-6">
            <CitizenButton href="/moonbase" variant="ghost">
              Explore Moon Base Zero
            </CitizenButton>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
