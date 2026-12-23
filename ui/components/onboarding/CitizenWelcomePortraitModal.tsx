import { useWallets } from '@privy-io/react-auth'
import CitizenTableABI from 'const/abis/CitizenTable.json'
import { CITIZEN_TABLE_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import {
  refreshOwnProfile,
  saveOwnPhoto,
  waitForLinkedProfile,
} from '@/lib/citizen/privateProfile/client'
import { ensureWalletOnChain } from '@/lib/contributions/walletChain'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { DEFAULT_CITIZEN_IMAGE_PATH } from '@/lib/onboarding/shared-utils'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { renameFile } from '@/lib/utils/files'
import WelcomeReferral from '@/components/referral/WelcomeReferral'
import ClaimCitizenshipMooney from '../subscription/ClaimCitizenshipMooney'
import { ImageGenerator } from './CitizenImageGenerator'

interface CitizenWelcomePortraitModalProps {
  citizenName: string
  mintedTokenId: string | null
  address?: string
  selectedChain: any
  initialImageUrl: string | null
  stakeToClaim: boolean
  onGoToDashboard: () => void
  onPortraitSaved: (file: File, imageUri: string) => void
  /** The photo goes to private storage instead of IPFS and the NFT. */
  isPrivate?: boolean
}

function isInsufficientFundsError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase()
  return (
    msg.includes('insufficient funds') ||
    msg.includes('not enough funds') ||
    msg.includes('exceeds the balance of the account')
  )
}

export function CitizenWelcomePortraitModal({
  citizenName,
  mintedTokenId,
  address,
  selectedChain,
  initialImageUrl,
  stakeToClaim,
  onGoToDashboard,
  onPortraitSaved,
  isPrivate = false,
}: CitizenWelcomePortraitModalProps) {
  const account = useActiveAccount()
  const { wallets } = useWallets()
  // CitizenTable always lives on the canonical Citizen chain (DEFAULT_CHAIN_V5),
  // even when checkout was paid cross-chain from Base or Ethereum.
  const citizenTableChain = CITIZEN_TABLE_ADDRESSES[getChainSlug(selectedChain)]
    ? selectedChain
    : DEFAULT_CHAIN_V5
  const citizenTableAddress = CITIZEN_TABLE_ADDRESSES[getChainSlug(citizenTableChain)]
  const citizenTableContract = useContract({
    chain: citizenTableChain,
    address: citizenTableAddress,
    abi: CitizenTableABI,
  })

  const [mode, setMode] = useState<'welcome' | 'portrait'>('welcome')
  const [inputImage, setInputImage] = useState<File | null>(null)
  const [portraitFile, setPortraitFile] = useState<File | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isSavingPortrait, setIsSavingPortrait] = useState(false)
  const [savedPortraitFile, setSavedPortraitFile] = useState<File | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const primaryButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (mode === 'welcome') {
      primaryButtonRef.current?.focus()
    }
  }, [mode])

  const savedPreviewUrl = useMemo(
    () => (savedPortraitFile ? URL.createObjectURL(savedPortraitFile) : null),
    [savedPortraitFile]
  )

  useEffect(() => {
    return () => {
      if (savedPreviewUrl) URL.revokeObjectURL(savedPreviewUrl)
    }
  }, [savedPreviewUrl])

  const displayedWelcomeImage = savedPreviewUrl ?? initialImageUrl ?? DEFAULT_CITIZEN_IMAGE_PATH

  const handleDownloadPortrait = useCallback(() => {
    if (!portraitFile) return
    const url = URL.createObjectURL(portraitFile)
    const link = document.createElement('a')
    link.href = url
    link.download = portraitFile.name || 'moondao-citizen-portrait.png'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, [portraitFile])

  const handleSavePortrait = useCallback(async () => {
    if (!portraitFile) {
      toast.error(
        isPrivate ? 'Please choose a photo first.' : 'Please choose or generate a portrait first.'
      )
      return
    }
    if (isPrivate) {
      setIsSavingPortrait(true)
      setSaveError(null)
      try {
        // Right after paying, the profile may still be moving to the new token.
        await waitForLinkedProfile()
        const { image } = await saveOwnPhoto(portraitFile)
        await refreshOwnProfile(address)
        setSavedPortraitFile(portraitFile)
        onPortraitSaved(portraitFile, image)
        toast.success('Photo saved!')
        setMode('welcome')
      } catch (err: any) {
        setSaveError(
          err?.message ||
            'Could not save your photo. Please try again, or add it from your profile.'
        )
      } finally {
        setIsSavingPortrait(false)
      }
      return
    }
    if (!mintedTokenId || !citizenTableContract || !account) {
      toast.error('Your wallet session is still loading. Please try again in a moment.')
      return
    }

    setIsSavingPortrait(true)
    setSaveError(null)

    try {
      await ensureWalletOnChain(wallets, account.address, citizenTableChain)

      const ext = portraitFile.name?.split('.').pop() || 'png'
      const renamedPortrait = renameFile(
        portraitFile,
        `${(citizenName || 'citizen').replace(/\s+/g, '_')}_portrait.${ext}`
      )

      const { cid } = await pinBlobOrFile(renamedPortrait)
      if (!cid) {
        throw new Error('Failed to upload portrait to IPFS')
      }

      const ipfsUri = `ipfs://${cid}`
      const transaction = prepareContractCall({
        contract: citizenTableContract,
        method: 'updateTableDynamic' as string,
        params: [BigInt(mintedTokenId), ['image'], [ipfsUri]],
      })

      await sendAndConfirmTransaction({
        transaction,
        account,
      })

      setSavedPortraitFile(portraitFile)
      onPortraitSaved(portraitFile, ipfsUri)
      toast.success('Citizen portrait updated!')
      setMode('welcome')
    } catch (err: any) {
      console.error('Failed to save welcome portrait:', err)
      if (isInsufficientFundsError(err)) {
        const msg =
          'Saving on-chain requires a tiny amount of Arbitrum ETH for gas. You can download your portrait now and set it from your dashboard anytime.'
        setSaveError(msg)
        toast.error('Need a little Arbitrum ETH for gas to save on-chain')
      } else if (String(err?.message || '').startsWith('Switch your wallet to ')) {
        setSaveError(err.message)
        toast.error(err.message)
      } else if (
        String(err?.message || '')
          .toLowerCase()
          .includes('rejected') ||
        String(err?.message || '')
          .toLowerCase()
          .includes('denied')
      ) {
        setSaveError('Transaction cancelled. Your portrait is still ready if you want to retry.')
      } else {
        setSaveError(
          'Could not save your portrait on-chain right now. You can retry, download it, or update it later from your dashboard.'
        )
        toast.error('Could not save portrait. Please try again.')
      }
    } finally {
      setIsSavingPortrait(false)
    }
  }, [
    portraitFile,
    mintedTokenId,
    citizenTableContract,
    account,
    wallets,
    citizenTableChain,
    citizenName,
    onPortraitSaved,
    isPrivate,
    address,
  ])

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 backdrop-blur-md px-4 py-6 overflow-y-auto animate-fadeIn">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="citizen-welcome-heading"
        className={`relative my-auto w-full ${
          mode === 'portrait' ? 'max-w-xl' : 'max-w-md'
        } rounded-3xl border border-white/10 bg-gradient-to-b from-slate-800/90 to-slate-900/95 p-6 sm:p-8 shadow-2xl transition-all`}
      >
        {mode === 'welcome' ? (
          <div className="text-center">
            <div className="mx-auto mb-5 h-28 w-28 overflow-hidden rounded-2xl border border-white/15 shadow-lg">
              <Image
                src={displayedWelcomeImage}
                alt={citizenName || 'Your citizen'}
                width={112}
                height={112}
                className="h-full w-full object-cover"
                unoptimized
              />
            </div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-300/80 mb-2">
              Welcome to MoonDAO
            </p>
            <h2
              id="citizen-welcome-heading"
              className="font-heading font-semibold text-2xl sm:text-3xl text-white mb-3"
            >
              You&apos;re a Citizen!
            </h2>
            <p className="text-slate-300 text-sm leading-relaxed mb-6">
              {citizenName ? `Welcome aboard, ${citizenName}. ` : 'Welcome aboard. '}
              You&apos;re now part of the Space Acceleration Network.
            </p>

            {/* Lock the MOONEY the mint bought without leaving the welcome
                screen. The card resolves the pending amount itself and hides
                once it is locked (or when the mint bought none). */}
            {stakeToClaim && <ClaimCitizenshipMooney address={address} />}

            {/* Welcome experience portrait creation card */}
            <div className="mb-6 rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.08] p-4 text-left">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {savedPortraitFile
                      ? isPrivate
                        ? 'Photo saved'
                        : 'Citizen portrait updated'
                      : isPrivate
                      ? 'Add your photo (optional)'
                      : 'Create your Citizen portrait (optional)'}
                  </p>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    {savedPortraitFile
                      ? isPrivate
                        ? 'It’s stored privately with your profile. You can change or remove it anytime.'
                        : 'Your new portrait is live on your Citizen NFT. You can swap it again anytime.'
                      : isPrivate
                      ? 'Upload and crop a photo now, or do it later from your profile.'
                      : 'Upload a photo, crop it, and optionally generate a MoonDAO AI astronaut portrait — no rush, you can also do this later.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="welcome-create-portrait-button"
                onClick={() => {
                  setSaveError(null)
                  setMode('portrait')
                }}
                className="mt-3 w-full py-2.5 px-4 bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 hover:border-white/25 transition-all duration-200 rounded-xl font-semibold text-white text-sm flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                {isPrivate
                  ? savedPortraitFile
                    ? 'Change your photo'
                    : 'Add a photo'
                  : savedPortraitFile
                  ? 'Change your portrait'
                  : 'Create your AI Citizen portrait'}
              </button>
            </div>

            <button
              ref={primaryButtonRef}
              type="button"
              onClick={onGoToDashboard}
              className="w-full py-3 gradient-2 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 rounded-2xl font-semibold text-white flex items-center justify-center gap-2"
            >
              Enter your Dashboard
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </button>

            {mintedTokenId && <WelcomeReferral citizenId={mintedTokenId} name={citizenName} />}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-amber-300/80 mb-1">
                  Welcome Experience
                </p>
                <h2
                  id="citizen-welcome-heading"
                  className="font-heading font-semibold text-xl sm:text-2xl text-white"
                >
                  {isPrivate ? 'Add your photo' : 'Create your Citizen portrait'}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-400">
                  {isPrivate
                    ? 'You’re already a Citizen. Add a photo whenever you’re ready. It’s stored privately, and you can remove it anytime.'
                    : 'You’re already a Citizen. Crop your photo or generate an AI astronaut portrait, then save it to your NFT whenever you’re ready.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode('welcome')}
                disabled={isSavingPortrait}
                className="shrink-0 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.1] hover:text-white transition-colors disabled:opacity-50"
              >
                Back
              </button>
            </div>

            <ImageGenerator
              image={portraitFile}
              setImage={setPortraitFile}
              inputImage={inputImage}
              setInputImage={setInputImage}
              generateInBG={false}
              onGenerationStateChange={setIsGenerating}
              photoOnly={isPrivate}
            />

            {saveError && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 leading-relaxed">
                <p>{saveError}</p>
                {portraitFile && (
                  <button
                    type="button"
                    onClick={handleDownloadPortrait}
                    className="mt-2 font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4"
                  >
                    {isPrivate ? 'Download your photo' : 'Download your portrait'}
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              {portraitFile && !isGenerating && (
                <button
                  type="button"
                  id="welcome-save-portrait-button"
                  onClick={handleSavePortrait}
                  disabled={isSavingPortrait}
                  className="flex-1 py-3 px-5 gradient-2 hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 rounded-2xl font-semibold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSavingPortrait ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      {isPrivate ? 'Saving…' : 'Saving to Citizen NFT…'}
                    </>
                  ) : isPrivate ? (
                    'Save photo'
                  ) : (
                    'Save portrait to Citizen NFT'
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onGoToDashboard}
                disabled={isSavingPortrait}
                className={`${
                  portraitFile && !isGenerating ? 'sm:w-auto px-5' : 'w-full'
                } py-3 rounded-2xl border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-sm font-medium text-slate-200 hover:text-white transition-colors disabled:opacity-50`}
              >
                Skip to Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
