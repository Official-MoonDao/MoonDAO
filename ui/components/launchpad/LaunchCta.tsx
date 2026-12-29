import CitizenButton, { Arrow } from '../home/citizen/CitizenButton'
import home from '../home/citizen/CitizenHome.module.css'

export type LaunchCtaProps = {
  citizenHasAccess: boolean
  onLaunchClick: () => void
}

/** Starts a mission, or says what comes first for someone who can't yet. */
export default function LaunchCta({ citizenHasAccess, onLaunchClick }: LaunchCtaProps) {
  if (!citizenHasAccess) return <CitizenButton href="/join">Join to launch a mission</CitizenButton>
  return (
    <button type="button" onClick={onLaunchClick} className={home.button}>
      <span>Launch your mission</span>
      <Arrow className={home.buttonArrow} />
    </button>
  )
}
