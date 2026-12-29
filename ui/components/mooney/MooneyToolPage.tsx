import { ReactNode } from 'react'
import DirectoryShell from '../directory/DirectoryShell'
import CitizenButton from '../home/citizen/CitizenButton'
import { NoticeFooter } from '../layout/NoticeFooter'
import styles from './MooneyToolPage.module.css'

type MooneyToolPageProps = {
  title: string
  intro: string
  /** The swap or bridge itself. */
  children: ReactNode
}

/** Page around one MOONEY transaction, with what to do next. */
export default function MooneyToolPage({ title, intro, children }: MooneyToolPageProps) {
  return (
    <>
      <DirectoryShell title={title} intro={intro} artwork="/assets/home-print/rainbow-dusk.webp">
        <div className={styles.tool}>
          <div>{children}</div>
          <section className={styles.next}>
            <h2 className={styles.heading}>Then lock it to vote</h2>
            <p className={styles.note}>
              Locked MOONEY gives you voting power. The more you lock, and the longer, the more
              votes you get.
            </p>
            <div className={styles.links}>
              <CitizenButton href="/lock" variant="ghost">
                Lock MOONEY
              </CitizenButton>
              <CitizenButton href="/governance" variant="link">
                How voting works
              </CitizenButton>
            </div>
          </section>
        </div>
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}
