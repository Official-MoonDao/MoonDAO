import { DEFAULT_CHAIN_V5 } from 'const/config'
import { useRouter } from 'next/router'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import { unpinTeamImage } from '@/lib/ipfs/unpin'
import { assertTxSucceeded } from '@/lib/thirdweb/assertTxSucceeded'
import deleteResponse from '@/lib/typeform/deleteResponse'
import { getAttribute } from '@/lib/utils/nft'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import flow from '../onboarding/flow/Flow.module.css'

type DeleteProfileDataProps = {
  nft: any
  setEnabled: (enabled: boolean) => void
  tableContract: any
  tokenId: any
}

export default function DeleteProfileData({
  nft,
  setEnabled,
  tableContract,
  tokenId,
}: DeleteProfileDataProps) {
  const account = useActiveAccount()
  const router = useRouter()
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [deleted, setDeleted] = useState(false)

  const handleDelete = async () => {
    setIsLoading(true)

    const formResponseId = getAttribute(nft?.metadata?.attributes, 'formId')?.value

    try {
      const transaction = prepareContractCall({
        contract: tableContract,
        method: 'updateTableDynamic' as string,
        params: [
          tokenId,
          [
            'name',
            'description',
            'image',
            'twitter',
            'instagram',
            'linkedin',
            'communications',
            'website',
            'view',
            'formId',
          ],
          ['', '', '', '', '', '', '', '', '', ''],
        ],
      })

      if (!transaction || !account) {
        console.error('Delete failed: transaction or account is missing', {
          transaction: !!transaction,
          account: !!account,
          tableContract: !!tableContract,
        })
        toast.error('Your wallet isn’t connected. Open it, then try again.')
        return
      }

      assertTxSucceeded(
        await sendAndConfirmTransaction({
          transaction,
          account,
        })
      )
      setDeleted(true)

      // Last to go are the picture and the email, so a cancelled or failed
      // transaction loses nothing.
      const image = nft?.metadata?.image
      if (image) void unpinTeamImage(tokenId, image).catch(() => {})
      if (formResponseId) {
        void deleteResponse(process.env.NEXT_PUBLIC_TYPEFORM_TEAM_FORM_ID as string, formResponseId)
      }

      setTimeout(() => {
        setEnabled(false)
        router.reload()
      }, 15000)
    } catch (err: any) {
      console.error('Delete profile error:', err)
      toast.error('We couldn’t delete the details. Check your wallet, then try again.')
    } finally {
      setIsLoading(false)
    }
  }

  if (deleted) {
    return (
      <p role="status" data-tone="good" className={form.notice}>
        Your team’s details are deleted. This page reloads in a few seconds.
      </p>
    )
  }

  if (showConfirmation) {
    return (
      <div className={flow.stack}>
        <div>
          <h3 className={flow.question}>Delete your team’s details?</h3>
          <p className={`${flow.text} pt-2`}>
            This clears the name, picture, description and links from the team page. It can’t be
            undone. Earlier versions stay in the blockchain’s history.
          </p>
        </div>
        <div className={form.actions}>
          <button
            type="button"
            autoFocus
            onClick={() => setShowConfirmation(false)}
            disabled={isLoading}
            className={`${home.ghost} ${isLoading ? flow.off : ''}`}
          >
            Keep the details
          </button>
          <PrivyWeb3Button
            v5
            requiredChain={DEFAULT_CHAIN_V5}
            label={isLoading ? 'Deleting' : 'Delete the details'}
            isDisabled={isLoading}
            action={handleDelete}
            className={flow.danger}
          />
        </div>
      </div>
    )
  }

  return (
    <button type="button" onClick={() => setShowConfirmation(true)} className={form.small}>
      Delete the team’s details
    </button>
  )
}
