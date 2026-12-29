import { generatePrettyLink } from '@/lib/subscription/pretty-links'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import TeamMembers from '@/components/subscription/TeamMembers'
import MissionSocialLinks from './MissionSocialLinks'
import styles from './Mission.module.css'

type MissionTeamSectionProps = {
  teamNFT?: any
  teamSocials: {
    communications?: string
    twitter?: string
    website?: string
    discord?: string
  }
  teamHats: any[]
  hatsContract: any
  citizenContract: any
}

/** Who runs the mission, and where to reach them. */
export default function MissionTeamSection({
  teamNFT,
  teamSocials,
  teamHats,
  hatsContract,
  citizenContract,
}: MissionTeamSectionProps) {
  const teamName = teamNFT?.metadata?.name

  return (
    <section className={styles.team}>
      <div className={styles.teamHead}>
        <h2 className={home.title}>Meet the Team</h2>
        <MissionSocialLinks socials={teamSocials} />
      </div>
      {teamHats?.[0]?.id && (
        <TeamMembers
          hats={teamHats}
          hatsContract={hatsContract}
          citizenContract={citizenContract}
        />
      )}
      {teamName && (
        <div className={styles.juicebox}>
          <CitizenButton href={`/team/${generatePrettyLink(teamName)}`} variant="link">
            {`About ${teamName}`}
          </CitizenButton>
        </div>
      )}
    </section>
  )
}
