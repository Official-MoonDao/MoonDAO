import {
  ArrowRightIcon,
  CheckCircleIcon,
  PhotoIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline'
import { useWallets } from '@privy-io/react-auth'
import { DEFAULT_CHAIN_V5, TEAM_TABLE_ADDRESSES } from 'const/config'
import Image from 'next/image'
import React, { useContext, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { DEFAULT_TEAM_IMAGE_PATH } from '@/lib/onboarding/shared-utils'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { renameFile } from '@/lib/utils/files'
import TeamTableABI from '../../const/abis/TeamTable.json'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import { ImageGenerator } from './TeamImageGenerator'

type TeamWelcomeModalProps = {
  teamName: string
  tokenId: string
  teamChain?: any
  initialImageUrl?: string
  metadataReady: boolean
  metadataTimedOut?: boolean
  onGoToTeamPage: () => void
  onGoToNetwork: () => void
}

export function TeamWelcomeModal({
  teamName,
  tokenId,
  teamChain = DEFAULT_CHAIN_V5,
  initialImageUrl,
  metadataReady,
  metadataTimedOut = false,
  onGoToTeamPage,
  onGoToNetwork,
}: TeamWelcomeModalProps) {
  const account = useActiveAccount()
  const { wallets } = useWallets()
  const { selectedWallet } = useContext(PrivyWalletContext)

  const [isCustomizingLogo, setIsCustomizingLogo] = useState(false)
  const [isSavingLogo, setIsSavingLogo] = useState(false)
  const [logoSaved, setLogoSaved] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [displayImageUrl, setDisplayImageUrl] = useState<string>(
    initialImageUrl || DEFAULT_TEAM_IMAGE_PATH
  )
  useEffect(() => {
    if (!logoSaved) {
      setDisplayImageUrl(initialImageUrl || DEFAULT_TEAM_IMAGE_PATH)
    }
  }, [initialImageUrl, logoSaved])
  const localPreviewUrlRef = useRef<string | null>(null)
  const pendingLogoFileRef = useRef<File | null>(null)

  const teamTableAddress = TEAM_TABLE_ADDRESSES[getChainSlug(teamChain)]
  const teamTableContract = useContract({
    address: teamTableAddress,
    abi: TeamTableABI,
    chain: teamChain,
  })

  useEffect(() => {
    return () => {
      if (localPreviewUrlRef.current) {
        URL.revokeObjectURL(localPreviewUrlRef.current)
      }
    }
  }, [])

  const handleSaveLogoOnChain = async (file: File) => {
    if (!account) {
      setLogoError('Connect your wallet to update your Team logo on-chain.')
      return
    }

    setIsSavingLogo(true)
    setLogoError(null)
    try {
      // Ensure the wallet is on `teamChain` BEFORE pinning to IPFS or sending
      // the on-chain update, and abort if the network switch does not complete.
      const activeWallet = wallets[selectedWallet]
      const readWalletChainId = async (): Promise<number | undefined> => {
        try {
          const provider = await activeWallet?.getEthereumProvider?.()
          const hexChainId = await provider?.request?.({ method: 'eth_chainId' })
          if (typeof hexChainId === 'string') {
            const parsed = parseInt(hexChainId, 16)
            if (Number.isFinite(parsed)) return parsed
          }
        } catch {
          /* fall back to wallet.chainId */
        }
        return activeWallet?.chainId ? Number(activeWallet.chainId.split(':')[1]) : undefined
      }

      if (activeWallet) {
        let currentChainId = await readWalletChainId()
        if (currentChainId !== teamChain.id) {
          const added = await addNetworkToWallet(teamChain)
          if (!added) {
            throw new Error(
              `Please switch your wallet to ${teamChain.name || 'Arbitrum'} to update your Team logo.`
            )
          }
          await activeWallet.switchChain(teamChain.id)
          for (let attempt = 0; attempt < 30; attempt++) {
            currentChainId = await readWalletChainId()
            if (currentChainId === teamChain.id) break
            await new Promise((resolve) => setTimeout(resolve, 100))
          }
          if (currentChainId !== teamChain.id) {
            throw new Error(
              `Wallet did not finish switching to ${teamChain.name || 'Arbitrum'}. Please switch networks in your wallet and try again.`
            )
          }
        }
      }

      const renamed = renameFile(file, `${teamName || 'Team'} Logo`)
      const { cid } = await pinBlobOrFile(renamed)
      if (!cid) {
        throw new Error('Logo upload to IPFS failed. Try a smaller image.')
      }

      const transaction = prepareContractCall({
        contract: teamTableContract,
        method: 'updateTableDynamic' as string,
        params: [BigInt(tokenId), ['image'], [`ipfs://${cid}`]],
      })

      await sendAndConfirmTransaction({
        transaction,
        account,
      })

      if (localPreviewUrlRef.current) {
        URL.revokeObjectURL(localPreviewUrlRef.current)
      }
      const previewUrl = URL.createObjectURL(file)
      localPreviewUrlRef.current = previewUrl
      setDisplayImageUrl(previewUrl)
      setLogoSaved(true)
      setIsCustomizingLogo(false)
      toast.success('Team logo updated on-chain!')
    } catch (err: any) {
      console.error('Failed to update team logo on-chain:', err)
      setLogoError(
        err?.message || 'Could not update your Team logo right now. You can also update it from your Team page.'
      )
    } finally {
      setIsSavingLogo(false)
      pendingLogoFileRef.current = null
    }
  }

  return (
    <div
      data-testid="team-welcome-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl my-auto rounded-3xl border border-white/10 bg-gradient-to-b from-slate-800/95 to-slate-950/95 p-6 sm:p-8 shadow-2xl space-y-6">
        {isCustomizingLogo ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-heading font-semibold text-white">
                  Customize your Team logo
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-400">
                  Upload your logo onto the MoonDAO Team Flag. PNG or SVG with a transparent or
                  white background works best.
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingLogo}
                onClick={() => {
                  setIsCustomizingLogo(false)
                  setLogoError(null)
                }}
                className="text-xs text-slate-400 hover:text-white transition-colors shrink-0 disabled:opacity-50"
              >
                ← Back
              </button>
            </div>

            {isSavingLogo ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-slate-900/60 py-12 px-4">
                <LoadingSpinner width="w-8" height="h-8" />
                <p className="text-sm font-medium text-white">
                  Uploading logo and updating your Team passport on-chain...
                </p>
                <p className="text-xs text-slate-400 text-center">
                  Approve the transaction in your wallet if prompted.
                </p>
              </div>
            ) : (
              <ImageGenerator
                setImage={(file: File) => {
                  pendingLogoFileRef.current = file
                }}
                nextStage={() => {
                  if (pendingLogoFileRef.current) {
                    void handleSaveLogoOnChain(pendingLogoFileRef.current)
                  }
                }}
                stage={0}
              />
            )}

            {logoError && (
              <p role="alert" className="text-xs sm:text-sm text-rose-400">
                {logoError}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
                <SparklesIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Team Passport #{tokenId} Active
              </div>

              <h2 className="text-2xl sm:text-3xl font-heading font-semibold text-white">
                Welcome to MoonDAO, {teamName || 'Team'}!
              </h2>

              <p className="text-sm text-slate-300 max-w-md leading-relaxed">
                Your Team passport and Safe multisig treasury are live on Arbitrum. Customize your
                Team logo below or jump straight to your Team page.
              </p>
            </div>

            <div className="flex flex-col items-center gap-3">
              <div className="relative w-52 sm:w-60 aspect-square rounded-2xl border border-white/15 bg-slate-900/80 overflow-hidden shadow-lg">
                <Image
                  src={displayImageUrl}
                  alt={`${teamName || 'Team'} flag`}
                  fill
                  unoptimized
                  onError={() => {
                    if (displayImageUrl !== DEFAULT_TEAM_IMAGE_PATH) {
                      setDisplayImageUrl(DEFAULT_TEAM_IMAGE_PATH)
                    }
                  }}
                  style={{ objectFit: 'cover' }}
                />
              </div>

              {logoSaved ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                  <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                  Team logo updated on-chain
                </span>
              ) : (
                <button
                  id="team-welcome-customize-logo-button"
                  type="button"
                  onClick={() => {
                    setLogoError(null)
                    setIsCustomizingLogo(true)
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-4 py-2 text-xs sm:text-sm font-medium text-indigo-200 hover:bg-indigo-500/20 hover:text-white transition-colors"
                >
                  <PhotoIcon className="h-4 w-4" aria-hidden="true" />
                  Customize your Team logo (optional)
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 pt-2">
              {metadataReady ? (
                <button
                  id="team-welcome-continue-button"
                  type="button"
                  onClick={onGoToTeamPage}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl gradient-2 px-6 py-3 text-sm sm:text-base font-semibold text-white hover:brightness-110 transition-all"
                >
                  Go to your Team page
                  <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : metadataTimedOut ? (
                <button
                  id="team-welcome-continue-button"
                  type="button"
                  onClick={onGoToNetwork}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl gradient-2 px-6 py-3 text-sm sm:text-base font-semibold text-white hover:brightness-110 transition-all"
                >
                  Explore the Network
                  <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  id="team-welcome-continue-button"
                  type="button"
                  disabled
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl gradient-2 px-6 py-3 text-sm sm:text-base font-semibold text-white opacity-75 cursor-wait"
                >
                  <LoadingSpinner width="w-4 h-4" />
                  Preparing your Team page...
                </button>
              )}

              {!metadataTimedOut && (
                <button
                  type="button"
                  onClick={onGoToNetwork}
                  className="w-full py-2 text-xs sm:text-sm text-slate-400 hover:text-white transition-colors"
                >
                  {metadataReady
                    ? 'Or explore the MoonDAO Network'
                    : 'Explore the Network while indexing finishes →'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default TeamWelcomeModal
