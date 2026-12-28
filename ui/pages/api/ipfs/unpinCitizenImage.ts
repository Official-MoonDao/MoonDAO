import CitizenABI from 'const/abis/Citizen.json'
import CitizenTableABI from 'const/abis/CitizenTable.json'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_TABLE_ADDRESSES,
  DEFAULT_CHAIN_V5,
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

const citizenContract = getContract({
  address: CITIZEN_ADDRESSES[chainSlug],
  abi: CitizenABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

const citizenTableContract = getContract({
  address: CITIZEN_TABLE_ADDRESSES[chainSlug],
  abi: CitizenTableABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    const { citizenId, accessToken, image } = req.body

    try {
      const privyUserData = await getPrivyUserData(accessToken)

      if (!privyUserData) {
        return res.status(401).json({ error: 'Invalid access token' })
      }

      const { walletAddresses } = privyUserData

      if (walletAddresses.length === 0) {
        return res.status(401).json({ error: 'No wallet addresses found' })
      }

      let ownedTokens: any[] = []
      for (const walletAddress of walletAddresses) {
        try {
          const ownedToken: any = await readContract({
            contract: citizenContract,
            method: 'getOwnedToken' as string,
            params: [walletAddress],
          })

          if (+ownedToken.toString() === +citizenId) {
            ownedTokens.push(+ownedToken.toString())
          }
        } catch {
          // The call reverts for a wallet without a citizenship. Check the rest.
        }
      }

      const citizenIdNum = +citizenId
      if (ownedTokens.length === 0 || !ownedTokens.includes(citizenIdNum)) {
        return res.status(401).json({ error: 'Citizen not found' })
      }

      const citizenTableName = await readContract({
        contract: citizenTableContract,
        method: 'getTableName' as string,
        params: [],
      })

      const rows: any = await queryTable(
        DEFAULT_CHAIN_V5,
        `SELECT image FROM ${citizenTableName} WHERE id = ${citizenIdNum}`
      )
      const currentImage: string = rows?.[0]?.image ?? ''
      const cid = currentImage.startsWith('ipfs://') ? currentImage.slice('ipfs://'.length) : ''
      // The caller names the photo it means to remove, so a row that has
      // already moved on never loses its new one.
      if (!cid || !/^[A-Za-z0-9]+$/.test(cid) || currentImage !== image) {
        return res.status(200).json({ unpinned: false })
      }

      // Citizens who never added a photo all share one default file.
      const users: any = await queryTable(
        DEFAULT_CHAIN_V5,
        `SELECT id FROM ${citizenTableName} WHERE image = '${currentImage}' LIMIT 2`
      )
      if (!Array.isArray(users) || users.length !== 1) {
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
