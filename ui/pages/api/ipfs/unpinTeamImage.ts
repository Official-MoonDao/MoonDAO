import TeamABI from 'const/abis/Team.json'
import TeamTableABI from 'const/abis/TeamTable.json'
import {
  DEFAULT_CHAIN_V5,
  MARKETPLACE_TABLE_NAMES,
  TEAM_ADDRESSES,
  TEAM_TABLE_ADDRESSES,
} from 'const/config'
import { authMiddleware } from 'middleware/authMiddleware'
import withMiddleware from 'middleware/withMiddleware'
import { NextApiRequest, NextApiResponse } from 'next'
import { getContract, readContract } from 'thirdweb'
import { getPrivyUserData } from '@/lib/privy'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'

const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)

const teamContract = getContract({
  address: TEAM_ADDRESSES[chainSlug],
  abi: TeamABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

const teamTableContract = getContract({
  address: TEAM_TABLE_ADDRESSES[chainSlug],
  abi: TeamTableABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    const { accessToken, image } = req.body
    const teamId = Number(req.body.teamId ?? NaN)
    if (!Number.isInteger(teamId) || teamId < 0) {
      return res.status(400).json({ error: 'Invalid team' })
    }

    try {
      const privyUserData = await getPrivyUserData(accessToken)

      if (!privyUserData) {
        return res.status(401).json({ error: 'Invalid access token' })
      }

      const { walletAddresses } = privyUserData

      let isManagerOfTeam
      for (const walletAddress of walletAddresses) {
        try {
          const isManager = await readContract({
            contract: teamContract,
            method: 'isManager' as string,
            params: [teamId, walletAddress],
          })
          if (isManager) {
            isManagerOfTeam = true
            break
          }
        } catch (error) {}
      }

      if (!isManagerOfTeam) {
        return res
          .status(401)
          .json({ error: 'You are not a manager of this team' })
      }

      const teamTableName = await readContract({
        contract: teamTableContract,
        method: 'getTableName' as string,
        params: [],
      })

      const rows: any = await queryTable(
        DEFAULT_CHAIN_V5,
        `SELECT image FROM ${teamTableName} WHERE id = ${teamId}`
      )
      const currentImage: string = rows?.[0]?.image ?? ''
      const cid = currentImage.startsWith('ipfs://') ? currentImage.slice('ipfs://'.length) : ''
      // The caller names the picture it means to remove, so a team that has
      // already moved on never loses its new one.
      if (!cid || !/^[A-Za-z0-9]+$/.test(cid) || currentImage !== image) {
        return res.status(200).json({ unpinned: false })
      }

      // The same file has the same address everywhere, so a logo may also be
      // the picture of another team or of something the team sells.
      const [teams, listings]: any[] = await Promise.all([
        queryTable(
          DEFAULT_CHAIN_V5,
          `SELECT id FROM ${teamTableName} WHERE image = '${currentImage}' LIMIT 2`
        ),
        queryTable(
          DEFAULT_CHAIN_V5,
          `SELECT id FROM ${MARKETPLACE_TABLE_NAMES[chainSlug]} WHERE image = '${currentImage}' LIMIT 1`
        ),
      ])
      if (teams?.length !== 1 || listings?.length !== 0) {
        return res.status(200).json({ unpinned: false })
      }

      const unpinRes = await fetch(`https://api.pinata.cloud/pinning/unpin/${cid}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${process.env.PINATA_JWT_KEY}`,
        },
      })
      return res.status(200).json({ unpinned: unpinRes.ok })
    } catch (error) {
      console.error('Error processing request:', error)
      return res.status(500).json('Error processing request')
    }
  } else {
    return res.status(400).json('Invalid method')
  }
}

export default withMiddleware(handler, authMiddleware)
