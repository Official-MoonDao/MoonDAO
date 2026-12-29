import NextHead from 'next/head'
import { ReactNode } from 'react'
import Backdrop from '../home/citizen/Backdrop'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Directory.module.css'

const FONTS = ['BricolageGrotesque-Variable', 'InstrumentSans-Variable']

type DirectoryShellProps = {
  title: string
  /** For names people typed, which can run long. */
  longTitle?: boolean
  /** Short line above the title, in the homepage's sun color. */
  kicker?: string
  intro?: string
  /** Sits under the title and intro. */
  details?: ReactNode
  /** Header artwork, and the part of it to keep in view (object-position). */
  artwork: string
  focus?: string
  /** Sits at the right of the header. */
  action?: ReactNode
  children: ReactNode
}

/** Header and page frame for a list page, in the homepage's type and color. */
export default function DirectoryShell({
  title,
  longTitle,
  kicker,
  intro,
  details,
  artwork,
  focus,
  action,
  children,
}: DirectoryShellProps) {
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
          <div className={`${home.wrap} ${styles.headerRow}`}>
            <div>
              {kicker && <p className={styles.kicker}>{kicker}</p>}
              <h1 className={`${home.display} ${longTitle ? styles.longTitle : styles.title}`}>
                {title}
              </h1>
              {intro && <p className={`${home.lead} ${styles.intro}`}>{intro}</p>}
              {details}
            </div>
            {action}
          </div>
        </header>
        <div className={`${home.wrap} ${styles.content}`}>{children}</div>
      </div>
    </>
  )
}
