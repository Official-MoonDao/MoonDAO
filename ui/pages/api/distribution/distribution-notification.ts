/**
 * Discord notification for a retroactive rewards distribution, sent when a
 * citizen submits or updates their row on the Distribution Tableland contract.
 */
import { DEFAULT_CHAIN_V5, DEPLOYED_ORIGIN, DISTRIBUTION_TABLE_ADDRESSES } from 'const/config'
import { authMiddleware } from 'middleware/authMiddleware'
import withMiddleware from 'middleware/withMiddleware'
import {
  acrossLabel,
  createTxNotificationHandler,
  quarterLabel,
} from '@/lib/notifications/txNotificationRoute'
import { getChainSlug } from '@/lib/thirdweb/chain'

const chain = DEFAULT_CHAIN_V5

const handler = createTxNotificationHandler({
  chain,
  label: 'distribution',
  expectedContract: () => DISTRIBUTION_TABLE_ADDRESSES[getChainSlug(chain)],
  wrongContractMessage: 'Transaction is not to the Distribution contract',
  buildMessage: ({ data, voterDisplay, voterCitizen }) => {
    const verb = data.isEdit
      ? 'updated their retroactive rewards distribution'
      : 'submitted a retroactive rewards distribution'
    const across = acrossLabel(data.projectCount, 'project')
    return {
      content:
        `## 🎯 **${voterDisplay}** ${verb}${quarterLabel(data)}${across}` +
        `\n\n[View projects →](${DEPLOYED_ORIGIN}/projects)`,
      picturedCitizens: [voterCitizen],
    }
  },
})

export default withMiddleware(handler, authMiddleware)
