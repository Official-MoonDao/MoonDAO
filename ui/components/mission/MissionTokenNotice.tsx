import styles from './Mission.module.css'

/** The Launchpad risk notice: the short version, with the full text one tap away. */
export default function MissionTokenNotice() {
  return (
    <>
      <p>
        <strong>Important: </strong>
        Funds are held and controlled by the mission team, not MoonDAO. Launchpad tokens are not
        investments; you accept regulatory, legal, and market risk.
      </p>
      <details className={styles.details}>
        <summary>Read the full notice</summary>
        <p>
          By contributing through the MoonDAO Launchpad, you acknowledge that MoonDAO is not
          responsible for the legality, security, or management of any mission, fundraising
          campaign, or token launch. Funds are fully controlled by the campaign creators via their
          team&apos;s multisig wallet, and MoonDAO has no access to recover, return, or intervene in
          case of loss, fraud, or mismanagement.
        </p>
        <p>
          Any tokens issued are solely managed by the campaign team, which is responsible for their
          legal compliance, distribution, and promotion.
        </p>
        <p>
          When you make a contribution to a Launchpad project, or otherwise purchase or acquire any
          Launchpad tokens, whether directly, via an exchange, or otherwise, you represent, warrant
          and agree as follows:
        </p>
        <ul>
          <li>
            You agree that, even if profit does arise from your contribution or from the acquisition
            of tokens, you nevertheless have absolutely no expectation of profit from any
            contribution or acquisition of Tokens, and you further agree that any statements made by
            you or others stating otherwise are superseded by this Agreement;
          </li>
          <li>
            For the avoidance of doubt, you agree that any and all statements made by you or the
            MoonDAO Community outside of this Agreement, especially with regard to profit, are fully
            superseded by this Agreement;
          </li>
          <li>
            You have an adequate understanding of the functionality and characteristics of Launchpad
            Tokens and the differences between these and other currencies;
          </li>
        </ul>
        <p>
          By proceeding, you accept all associated risks, including regulatory uncertainty, market
          volatility, and potential legal liabilities. Contributors should conduct their own due
          diligence before participating.
        </p>
      </details>
    </>
  )
}
