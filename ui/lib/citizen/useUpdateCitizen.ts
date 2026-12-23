import { getAccessToken, useWallets } from '@privy-io/react-auth'
import CitizenTableABI from 'const/abis/CitizenTable.json'
import { CITIZEN_TABLE_ADDRESSES, CITIZEN_TABLE_NAMES, DEFAULT_CHAIN_V5 } from 'const/config'
import { useCallback, useContext, useRef } from 'react'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import { ensureWalletOnChain } from '@/lib/contributions/walletChain'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { waitForRow } from '@/lib/tableland/waitForRow'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { renameFile } from '@/lib/utils/files'
import CitizenContext from './citizen-context'
import { CitizenColumns, locationColumn, rowHasColumns, toTableArgs } from './profile'

const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)

async function geocode(place: string) {
  try {
    const res = await fetch('/api/google/geocoder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: place }),
    })
    const { data } = await res.json()
    const match = data?.results?.[0]
    if (match) {
      const { lat, lng } = match.geometry.location
      return { lat, lng, name: match.formatted_address as string }
    }
  } catch (err) {
    console.warn('Could not look up a location:', err)
  }
  // 0,0 marks a name without coordinates. The map looks it up again later.
  return { lat: 0, lng: 0, name: place }
}

/** What to tell someone when a save fails. Nothing is written in any of these cases. */
export function updateErrorMessage(err: unknown): string {
  const { message = '', code } = (err ?? {}) as { message?: string; code?: number }
  if (code === 4001 || /reject|denied|cancell?ed/i.test(message)) {
    return 'You closed the request, so nothing was saved.'
  }
  if (/^(Switch your wallet|Your session expired|The upload did not)/.test(message)) return message
  if (/insufficient funds|exceeds allowance/i.test(message)) {
    return 'Your wallet needs a little ETH on Arbitrum to save this.'
  }
  return 'That didn’t save. Check your connection and try again.'
}

/** Writes to the signed-in citizen's row and keeps the rest of the site in step. */
export function useUpdateCitizen() {
  const account = useActiveAccount()
  const { wallets } = useWallets()
  const { citizen, updateCitizen } = useContext(CitizenContext)
  const contract = useContract({
    chain: DEFAULT_CHAIN_V5,
    address: CITIZEN_TABLE_ADDRESSES[chainSlug],
    abi: CitizenTableABI as any,
  })
  const tokenId = citizen?.metadata?.id
  const pinned = useRef<{ photo: File; image: string } | null>(null)

  /**
   * Resolves once the change is confirmed. `indexed` is false when the table
   * was still catching up, so other pages may show the old values for a while.
   */
  const updateColumns = useCallback(
    async (
      columns: CitizenColumns,
      { onConfirmed }: { onConfirmed?: () => void } = {}
    ): Promise<{ indexed: boolean }> => {
      if (!account || !contract || tokenId === undefined || tokenId === '') {
        throw new Error('Wallet not ready')
      }
      await ensureWalletOnChain(wallets, account.address, DEFAULT_CHAIN_V5)
      const [names, values] = toTableArgs(columns)
      await sendAndConfirmTransaction({
        account,
        transaction: prepareContractCall({
          contract,
          method: 'updateTableDynamic' as string,
          params: [tokenId, names, values],
        }),
      })
      onConfirmed?.()
      const { success, data } = await waitForRow({
        statement: `SELECT * FROM ${CITIZEN_TABLE_NAMES[chainSlug]} WHERE id = ${tokenId}`,
        checkCondition: (rows) => rowHasColumns(rows?.[0], columns),
        cacheBusting: true,
      })
      if (success && data?.[0]) updateCitizen(data[0])
      return { indexed: success }
    },
    [account, contract, tokenId, updateCitizen, wallets]
  )

  const saveProfile = useCallback(
    async (changes: CitizenColumns, photo?: File) => {
      // Kept so that trying again after a failed transaction does not upload twice.
      const pinPhoto = async (file: File) => {
        if (pinned.current?.photo === file) return pinned.current.image
        const { cid } = await pinBlobOrFile(
          renameFile(file, `${citizen?.metadata?.name || 'Citizen'} Citizen Image`),
          undefined,
          { silent: true, accessToken: await getAccessToken() }
        )
        const uri = `ipfs://${cid}`
        pinned.current = { photo: file, image: uri }
        return uri
      }

      const columns = { ...changes }
      const [image, location] = await Promise.all([
        photo ? pinPhoto(photo) : undefined,
        changes.location ? geocode(changes.location) : null,
      ])
      if (image) columns.image = image
      if (changes.location !== undefined) columns.location = locationColumn(location)
      return updateColumns(columns)
    },
    [citizen?.metadata?.name, updateColumns]
  )

  return { updateColumns, saveProfile, ready: Boolean(account && contract) }
}
