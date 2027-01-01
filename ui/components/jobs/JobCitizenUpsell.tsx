import CitizenButton from '../home/citizen/CitizenButton'
import styles from '../subscription/TeamPosts.module.css'

/** Above a list of roles, for someone who can read them but not apply. */
export default function JobCitizenUpsell() {
  return (
    <div id="job-apply-citizen-upsell" className={styles.join} data-cta-location="job">
      <p>Anyone can read these roles. How to apply is shown to Citizens.</p>
      <CitizenButton href="/join" variant="ghost">
        Become a Citizen
      </CitizenButton>
    </div>
  )
}
