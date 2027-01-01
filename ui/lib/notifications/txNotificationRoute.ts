import {
  CITIZEN_TABLE_NAMES,
  DEPLOYED_ORIGIN,
  GENERAL_CHANNEL_ID,
  TEST_CHANNEL_ID,
} from 'const/config'
import { waitForReceipt, type Chain } from 'thirdweb'
import { ethers5Adapter } from 'thirdweb/adapters/ethers5'
import { getPrivyUserData } from '@/lib/privy'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { transactionAge } from '@/lib/utils/blocks'

const NOTIFICATION_CHANNEL_ID =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? GENERAL_CHANNEL_ID : TEST_CHANNEL_ID

const MAX_TX_AGE_MINUTES = 10
const USED_TX_RESET_MS = 60 * 60 * 1000

export type NotificationCitizen = {
  name?: string
  id: string | number
  image?: string
  owner: string
}

type NotificationMessage = {
  content: string
  /** First one with a picture supplies the thumbnail. */
  picturedCitizens: Array<NotificationCitizen | null>
}

type TxNotificationOptions = {
  chain: Chain
  /** Names the notification in logs and errors, in lower case: 'vote', 'distribution'. */
  label: string
  /** Returns the reason a request body is not acceptable, or null. */
  validate?: (data: any) => string | null
  /** The only contract the transaction may have been sent to. */
  expectedContract: (data: any) => string | undefined
  wrongContractMessage: string
  buildMessage: (context: {
    data: any
    voterDisplay: string
    voterCitizen: NotificationCitizen | null
  }) => NotificationMessage | Promise<NotificationMessage>
}

/** The citizen who owns this wallet, or null. A failed lookup never blocks a notification. */
export async function findCitizenByWallet(
  chain: Chain,
  address: string
): Promise<NotificationCitizen | null> {
  const citizenTableName = CITIZEN_TABLE_NAMES[getChainSlug(chain)]
  if (!citizenTableName) return null
  try {
    const rows: any = await queryTable(
      chain,
      `SELECT name, id, image, owner FROM ${citizenTableName} WHERE LOWER(owner) = '${address}'`
    )
    return rows?.length > 0 ? rows[0] : null
  } catch {
    return null
  }
}

/** Discord markdown for a wallet: a link to the citizen's page, or the shortened address. */
export function citizenDisplay(citizen: NotificationCitizen | null, address: string): string {
  return citizen?.name
    ? `[${citizen.name}](${DEPLOYED_ORIGIN}/citizen/${generatePrettyLinkWithId(
        citizen.name,
        citizen.id
      )})`
    : `${address.slice(0, 6)}...${address.slice(-4)}`
}

/**
 * API handler that announces a user's on-chain action in Discord.
 *
 * The client sends `txHash` and a Privy `accessToken` in the body, plus details for
 * the message. Before posting, this checks that the transaction:
 *   - went through,
 *   - was sent by one of the signed-in user's wallets,
 *   - went to the expected contract,
 *   - is recent, and
 *   - has not been announced already.
 *
 * Wrap it with `authMiddleware`, which checks the same token in the
 * `Authorization` header.
 */
export function createTxNotificationHandler({
  chain,
  label,
  validate,
  expectedContract,
  wrongContractMessage,
  buildMessage,
}: TxNotificationOptions) {
  // Stops a client retry from posting twice. It is per process, so it does not
  // cover a retry that lands on another serverless instance.
  const usedTransactions = new Set<string>()
  setInterval(() => usedTransactions.clear(), USED_TX_RESET_MS).unref?.()

  return async function handler(req: any, res: any) {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' })
    }

    try {
      const data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
      if (!data) {
        return res.status(400).json({ message: 'Bad request' })
      }

      const { txHash, accessToken } = data
      if (!txHash || !accessToken) {
        return res.status(400).json({ message: 'Missing required fields' })
      }
      const invalidReason = validate?.(data)
      if (invalidReason) {
        return res.status(400).json({ message: invalidReason })
      }

      const privyUserData = await getPrivyUserData(accessToken)
      if (!privyUserData) {
        return res.status(400).json({ message: 'Invalid access token' })
      }

      const { walletAddresses } = privyUserData
      if (walletAddresses.length === 0) {
        return res.status(400).json({ message: 'No wallet addresses found' })
      }

      if (usedTransactions.has(txHash)) {
        return res.status(400).json({ message: 'This transaction has already been processed' })
      }

      const txReceipt = await waitForReceipt({
        client: serverClient,
        chain,
        transactionHash: txHash,
      })
      if (!txReceipt) {
        return res.status(400).json({ message: 'Transaction not found' })
      }
      // A reverted transaction has a receipt too, but nothing happened.
      if (txReceipt.status !== 'success') {
        return res.status(400).json({ message: 'Transaction did not go through' })
      }

      const voterAddress = txReceipt.from?.toLowerCase()
      const ownsSender = walletAddresses.some(
        (address: string) => address?.toLowerCase() === voterAddress
      )
      if (!voterAddress || !ownsSender) {
        return res.status(403).json({
          message: 'Transaction sender does not match authenticated user',
        })
      }

      const contractAddress = expectedContract(data)
      if (!contractAddress || txReceipt.to?.toLowerCase() !== contractAddress.toLowerCase()) {
        return res.status(400).json({ message: wrongContractMessage })
      }

      const provider = ethers5Adapter.provider.toEthers({ client: serverClient, chain })
      const age = await transactionAge(provider, chain, txReceipt.blockNumber, MAX_TX_AGE_MINUTES)
      if (age.tooOld) {
        return res.status(400).json({ message: 'Transaction is too old' })
      }

      usedTransactions.add(txHash)

      const voterCitizen = await findCitizenByWallet(chain, voterAddress)
      const { content, picturedCitizens } = await buildMessage({
        data,
        voterDisplay: citizenDisplay(voterCitizen, voterAddress),
        voterCitizen,
      })

      const image = picturedCitizens.find((citizen) => citizen?.image)?.image
      const response = await fetch(
        `https://discord.com/api/v10/channels/${NOTIFICATION_CHANNEL_ID}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`,
          },
          body: JSON.stringify({
            embeds: [
              {
                description: content,
                ...(image && {
                  thumbnail: { url: `https://ipfs.io/ipfs/${image.replace('ipfs://', '')}` },
                }),
              },
            ],
          }),
        }
      )

      if (!response.ok) {
        // Let the client retry when Discord rejects the message.
        usedTransactions.delete(txHash)
        throw new Error('Failed to send message to Discord')
      }

      return res.status(200).json({ success: true })
    } catch (err: any) {
      console.error(`${label[0].toUpperCase()}${label.slice(1)} notification error:`, err)
      return res.status(400).json({
        message: err.message || `Failed to send ${label} notification`,
      })
    }
  }
}

/** ` for **Q1 2027**`, or nothing when the client sent no valid quarter. */
export function quarterLabel(data: any): string {
  const quarter = Number(data.quarter)
  const year = Number(data.year)
  return Number.isInteger(quarter) && Number.isInteger(year) ? ` for **Q${quarter} ${year}**` : ''
}

/** ` across **3 projects**`, or nothing when the client sent no valid count. */
export function acrossLabel(count: unknown, noun: string): string {
  return typeof count === 'number' && Number.isFinite(count) && count > 0
    ? ` across **${count} ${noun}${count === 1 ? '' : 's'}**`
    : ''
}
