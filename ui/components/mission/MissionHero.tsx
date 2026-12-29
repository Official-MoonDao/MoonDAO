import { ReactNode } from 'react'
import DirectoryImage from '@/components/directory/DirectoryImage'
import Backdrop from '@/components/home/citizen/Backdrop'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './Mission.module.css'

type MissionHeroProps = {
  name?: string
  tagline?: string
  image?: string
  /** The line under the tagline: when it launched and who runs it. */
  meta?: ReactNode
  children?: ReactNode
}

/** The top of a mission page. The first paint and the loaded page share it, so nothing jumps. */
export default function MissionHero({ name, tagline, image, meta, children }: MissionHeroProps) {
  return (
    <header className={`${home.print} ${styles.header}`}>
      <Backdrop src="/assets/home-print/launch-land.webp" focus="50% 40%" priority>
        <div className={styles.shade} />
      </Backdrop>
      <div className={`${home.wrap} ${styles.hero}`}>
        {image && (
          <div className={styles.art}>
            <DirectoryImage
              src={image}
              name={name ?? ''}
              sizes="(max-width: 1023px) 176px, 496px"
              priority
            />
          </div>
        )}
        <div className={styles.intro}>
          {name && (
            <h1 className={`${home.display} ${styles.name}`} data-testid="mission-profile-title">
              {name}
            </h1>
          )}
          {tagline && <p className={`${home.lead} ${styles.tagline}`}>{tagline}</p>}
          {meta && <div className={styles.meta}>{meta}</div>}
        </div>
        {children && <div className={styles.funding}>{children}</div>}
      </div>
    </header>
  )
}
