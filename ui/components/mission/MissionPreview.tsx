import { getMissionDescription, getMissionTagline } from 'const/missionMilestones'
import { createContext, useContext } from 'react'
import { missionPreviewParagraphs } from '@/lib/mission/missionPreview'
import home from '@/components/home/citizen/CitizenHome.module.css'
import type { Mission } from '@/components/mission/MissionCard'
import MissionHero from './MissionHero'
import styles from './Mission.module.css'

/** `next/dynamic` gives its loading component no props, so the mission comes from here. */
export const MissionPreviewContext = createContext<Mission | null>(null)

/**
 * What a mission page shows until the payment code loads: the title, artwork
 * and story. It carries no amounts or buttons, because those need live data.
 */
export default function MissionPreview() {
  const mission = useContext(MissionPreviewContext)
  if (!mission) return null

  const tagline = getMissionTagline(mission.id, mission.metadata?.tagline)
  const story = missionPreviewParagraphs(
    getMissionDescription(mission.id, mission.metadata?.description)
  )

  return (
    <div data-testid="mission-preview" aria-busy="true" className={`${home.root} ${styles.page}`}>
      <MissionHero
        name={mission.metadata?.name}
        tagline={tagline}
        image={mission.metadata?.logoUri}
      />
      <div className={`${home.wrap} ${styles.content}`}>
        <div className={`${styles.story} max-w-[68ch] space-y-4`}>
          {story.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </div>
      </div>
    </div>
  )
}
