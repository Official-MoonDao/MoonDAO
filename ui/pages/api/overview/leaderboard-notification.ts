/** Discord notification for a vote that backs a candidate in the Overview Flight leaderboard. */
import { DEPLOYED_ORIGIN, VOTES_TABLE_ADDRESSES } from 'const/config'
import { authMiddleware } from 'middleware/authMiddleware'
import withMiddleware from 'middleware/withMiddleware'
import {
  citizenDisplay,
  createTxNotificationHandler,
  findCitizenByWallet,
} from '@/lib/notifications/txNotificationRoute'
import { fetchOverviewLeaderboard } from '@/lib/overview-delegate/fetchLeaderboard'
import { formatLeaderboardStandings, isValidEthAddress } from '@/lib/overview-delegate/leaderboard'
import { arbitrum } from '@/lib/rpc/chains'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { getChainSlug } from '@/lib/thirdweb/chain'

const chain = arbitrum

function parseDelegateeAddress(raw: unknown): string | null {
  const address = typeof raw === 'string' ? raw.toLowerCase() : ''
  return isValidEthAddress(address) ? address : null
}

const handler = createTxNotificationHandler({
  chain,
  label: 'leaderboard',
  expectedContract: () => VOTES_TABLE_ADDRESSES[getChainSlug(chain)],
  wrongContractMessage: 'Transaction is not to the Votes contract',
  buildMessage: async ({ data, voterCitizen }) => {
    const delegateeAddress = parseDelegateeAddress(data.delegateeAddress)
    const delegateeCitizen = delegateeAddress
      ? await findCitizenByWallet(chain, delegateeAddress)
      : null
    const delegateeDisplay = delegateeAddress
      ? citizenDisplay(delegateeCitizen, delegateeAddress)
      : 'a candidate'

    let content = `## 🗳️ **${delegateeDisplay}** received a new backer in the Overview Flight!`
    const leaderboard = await fetchOverviewLeaderboard(25)
    if (leaderboard.length > 0) {
      const standings = formatLeaderboardStandings(
        leaderboard,
        DEPLOYED_ORIGIN,
        (name, id) => generatePrettyLinkWithId(name, id) ?? String(id)
      )
      content +=
        `\n\n### Current Standings\n${standings}` +
        `\n\n[Vote now →](${DEPLOYED_ORIGIN}/frank?tab=leaderboard)`
    }
    return { content, picturedCitizens: [delegateeCitizen, voterCitizen] }
  },
})

export default withMiddleware(handler, authMiddleware)
