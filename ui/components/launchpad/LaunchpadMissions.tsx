import { FEATURED_MISSION } from 'const/config'
import { getMissionTagline } from 'const/missionMilestones'
import Link from 'next/link'
import { Mission } from '@/lib/launchpad/types'
import DirectoryImage from '../directory/DirectoryImage'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Launchpad.module.css'

/** Every mission with details to show, newest first. A featured one is already above. */
export default function LaunchpadMissions({ missions }: { missions: Mission[] }) {
  // A mission whose details didn't load comes without a logo and with a stand-in name.
  const shown = missions
    .filter(({ id, metadata }) => {
      return metadata?.name && metadata.logoUri && String(id) !== FEATURED_MISSION?.id
    })
    .sort((a, b) => Number(b.id) - Number(a.id))
  if (shown.length === 0) return null

  return (
    <section id="missions" className={styles.section} aria-labelledby="missions-title">
      <h2 id="missions-title" className={`${home.title} ${styles.sectionTitle}`}>
        Missions
      </h2>
      <ul className={styles.missions}>
        {shown.map(({ id, metadata }) => {
          const tagline = getMissionTagline(id, metadata.tagline)
          return (
            <li key={id} className={styles.mission}>
              <div className={styles.picture}>
                <DirectoryImage src={metadata.logoUri} name={metadata.name} sizes="12rem" />
              </div>
              <div>
                <h3 className={`${home.title} ${styles.missionName}`}>
                  <Link href={`/mission/${id}`}>{metadata.name}</Link>
                </h3>
                {tagline && <p className={`${styles.note} mt-2`}>{tagline}</p>}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
