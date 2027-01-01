import CitizenButton from '../home/citizen/CitizenButton'
import SiteDialog from '../layout/SiteDialog'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'

/** Someone started a mission without a team to launch it from. */
export default function TeamRequirementModal({ onClose }: { onClose: () => void }) {
  return (
    <SiteDialog id="team-requirement-modal" title="You need a team first" onClose={onClose}>
      <p>
        A mission belongs to a team, and only a manager of that team can launch it. Create a team,
        or ask one to make you a manager. What you’ve filled in stays saved in this browser.
      </p>
      <div className={`${form.actions} mt-6`}>
        <CitizenButton href="/team">Create a team</CitizenButton>
        <button type="button" className={home.ghost} onClick={onClose}>
          Back to the Launchpad
        </button>
      </div>
    </SiteDialog>
  )
}
