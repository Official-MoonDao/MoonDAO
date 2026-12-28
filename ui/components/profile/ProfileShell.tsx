import NextHead from 'next/head'
import { ReactNode } from 'react'
import DirectoryImage from '../directory/DirectoryImage'
import Backdrop from '../home/citizen/Backdrop'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Profile.module.css'

const FONTS = ['BricolageGrotesque-Variable', 'InstrumentSans-Variable']

/** Something the profile has some of. Links to its section when there is one. */
export type ProfileFact = { count: number; one: string; many: string; href?: string }

type ProfileShellProps = {
  name: string
  about?: string
  image?: string
  /** Lets the owner change the picture. */
  onEditImage?: () => void
  /** Header artwork, and the part of it to keep in view (object-position). */
  artwork: string
  focus?: string
  /** Facts with nothing to count are left out. */
  facts?: ProfileFact[]
  /** Contact links and owner actions, as `ProfileLink`s or `styles.chip` buttons. */
  links?: ReactNode
  children: ReactNode
}

/** Header and page frame for a profile, in the homepage's type and color. */
export default function ProfileShell({
  name,
  about,
  image,
  onEditImage,
  artwork,
  focus,
  facts = [],
  links,
  children,
}: ProfileShellProps) {
  const shownFacts = facts.filter(({ count }) => count > 0)

  return (
    <>
      <NextHead>
        {FONTS.map((font) => (
          <link
            key={font}
            rel="preload"
            as="font"
            type="font/woff2"
            href={`/fonts/citizen-home/${font}.woff2`}
            crossOrigin="anonymous"
          />
        ))}
      </NextHead>
      <div className={`${home.root} ${styles.page}`}>
        <header className={`${styles.header} ${home.print}`}>
          <Backdrop src={artwork} focus={focus} priority>
            <div className={styles.shade} />
          </Backdrop>
          <div className={`${home.wrap} ${styles.identity}`}>
            <span className={styles.picture}>
              <DirectoryImage src={image} name={name} sizes="240px" priority />
              {onEditImage && (
                <button type="button" className={styles.pictureButton} onClick={onEditImage}>
                  {image ? 'Edit photo' : 'Add photo'}
                </button>
              )}
            </span>
            <div className={styles.words}>
              <h1 className={`${home.display} ${styles.name}`}>{name}</h1>
              {about && <p className={`${home.lead} ${styles.about}`}>{about}</p>}
              {shownFacts.length > 0 && (
                <ul className={styles.facts}>
                  {shownFacts.map(({ count, one, many, href }) => {
                    const text = (
                      <>
                        <strong>{count}</strong> {count === 1 ? one : many}
                      </>
                    )
                    return <li key={one}>{href ? <a href={href}>{text}</a> : <span>{text}</span>}</li>
                  })}
                </ul>
              )}
              {links && <div className={styles.links}>{links}</div>}
            </div>
          </div>
        </header>
        <div className={`${home.wrap} ${styles.content}`}>{children}</div>
      </div>
    </>
  )
}
