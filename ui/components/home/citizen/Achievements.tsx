import { ACHIEVEMENTS } from 'const/citizenHomeContent'
import { useMotionValueEvent, useScroll } from 'framer-motion'
import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState } from 'react'
import CitizenButton from './CitizenButton'
import a from './Achievements.module.css'
import styles from './CitizenHome.module.css'

const LAST = ACHIEVEMENTS.length - 1

/** One sentence with four endings. Each lights up beside a photo of it happening. */
export default function Achievements({ ctaHref }: { ctaHref: string }) {
  const trackRef = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  })

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    setActive(Math.min(LAST, Math.max(0, Math.floor(value * ACHIEVEMENTS.length))))
  })

  return (
    <section
      ref={trackRef}
      className={`${a.track} ${styles.print}`}
      data-cta-location="achievements"
      aria-labelledby="achievements-title"
    >
      <div className={a.stage}>
        <div className={a.copy}>
          <h2 id="achievements-title" className={`${styles.display} ${a.lead}`}>
            So far, we&apos;ve
          </h2>
          <ul className={a.list}>
            {ACHIEVEMENTS.map((item, i) => (
              <li key={item.line} className={a.item}>
                <div className={a.photo} data-shown={i <= active}>
                  <Image
                    src={item.image}
                    alt={item.imageAlt}
                    fill
                    sizes="(min-width: 900px) 100vh, 100vw"
                    className={a.photoImg}
                    style={{ objectPosition: item.focus }}
                  />
                </div>
                <Link
                  href={item.href}
                  className={`${styles.display} ${a.line}`}
                  data-active={i === active}
                  {...(item.href.startsWith('http')
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                >
                  {item.line}
                </Link>
              </li>
            ))}
          </ul>
          <div className={a.cta}>
            <CitizenButton href={ctaHref} testId="achievements-cta">
              Help us do more
            </CitizenButton>
          </div>
        </div>
      </div>
    </section>
  )
}
