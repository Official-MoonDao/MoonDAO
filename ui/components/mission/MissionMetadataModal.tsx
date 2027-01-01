import JBV5ControllerABI from 'const/abis/JBV5Controller.json'
import TeamABI from 'const/abis/Team.json'
import { DEFAULT_CHAIN_V5, TEAM_ADDRESSES } from 'const/config'
import { ethers } from 'ethers'
import { marked } from 'marked'
import { useRouter } from 'next/router'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { readContract } from 'thirdweb'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { DEFAULT_SAFE_TX_GAS } from '@/lib/safe/executionGas'
import { SafeActionFailedError } from '@/lib/safe/executionResult'
import useSafe from '@/lib/safe/useSafe'
import useSafeApiKit from '@/lib/safe/useSafeApiKit'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { shortAddress } from '@/lib/treasury/walletActivity'
import { renameFile } from '@/lib/utils/files'
import { isValidYouTubeUrl } from '@/lib/utils/links'
import { useActiveAccount } from '@/lib/wallet/hooks'
import Segmented from '../directory/Segmented'
import FileInput from '../layout/FileInput'
import Input from '../layout/Input'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import MissionStoryEditor from './MissionStoryEditor'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './Launch.module.css'

interface MissionMetadataModalProps {
  mission: any
  teamNFT: any
  selectedChain: any
  setEnabled: (enabled: boolean) => void
  jbControllerContract: any
}

type Field = 'name' | 'tagline' | 'youtubeLink' | 'logo' | 'description'
type Panel = 'details' | 'story'

const FIELD_IDS: Record<Field, string> = {
  name: 'mission-name-input',
  tagline: 'mission-tagline-input',
  youtubeLink: 'mission-youtube-input',
  logo: 'mission-image-update',
  description: 'mission-description-editor',
}

/** How long to wait for the team's wallet before saying it didn't load. */
const SAFE_WAIT_MS = 20000

export default function MissionMetadataModal({
  mission,
  teamNFT,
  selectedChain,
  setEnabled,
  jbControllerContract,
}: MissionMetadataModalProps) {
  const account = useActiveAccount()
  const router = useRouter()

  const [panel, setPanel] = useState<Panel>('details')
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [submitError, setSubmitError] = useState('')
  const [teamOwnerAddress, setTeamOwnerAddress] = useState<string>()
  const [transactionQueued, setTransactionQueued] = useState(false)
  const [safeTxHash, setSafeTxHash] = useState<string>()
  const [isVerifying, setIsVerifying] = useState(true)
  const [verifyFailed, setVerifyFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [isSafeSigner, setIsSafeSigner] = useState(false)
  const [safeOwners, setSafeOwners] = useState<string[]>([])

  const [newMissionImage, setNewMissionImage] = useState<File>()
  const missionLogoUri: string = mission?.metadata?.logoUri || ''
  const [logoPreview, setLogoPreview] = useState<string>()
  const [missionData, setMissionData] = useState<any>({
    name: mission?.metadata?.name || '',
    tagline: mission?.metadata?.tagline || '',
    description: mission?.metadata?.description || '',
    infoUri: mission?.metadata?.infoUri || '',
    socialLink: mission?.metadata?.socialLink || '',
    youtubeLink: mission?.metadata?.youtubeLink || '',
  })
  // A story nobody touched is sent back exactly as it was.
  const storyEdited = useRef(false)

  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const chainSlug = getChainSlug(selectedChain)
  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI as any,
    chain: selectedChain,
  })

  // Get team owner address (Safe address) for queueing transactions
  useEffect(() => {
    async function getTeamOwner() {
      if (!teamNFT?.metadata?.id || !teamContract) return

      try {
        const owner: any = await readContract({
          contract: teamContract,
          method: 'ownerOf' as string,
          params: [teamNFT.metadata.id],
        })

        setTeamOwnerAddress(owner)
      } catch (error) {
        console.error('Error getting team owner:', error)
        setVerifyFailed(true)
      }
    }

    getTeamOwner()
  }, [teamNFT, teamContract, attempt])

  const { queueSafeTx, owners } = useSafe(teamOwnerAddress || '', selectedChain)
  const safeApiKit = useSafeApiKit(selectedChain)

  // Check if the connected wallet is a signer/owner of the Safe
  useEffect(() => {
    if (!account?.address || !teamOwnerAddress || owners.length === 0) {
      setIsVerifying(true)
      return
    }
    setSafeOwners(owners)
    setIsSafeSigner(
      owners.some((owner: string) => owner.toLowerCase() === account.address.toLowerCase())
    )
    setIsVerifying(false)
  }, [account, teamOwnerAddress, owners])

  useEffect(() => {
    if (!isVerifying || verifyFailed) return
    const timer = setTimeout(() => setVerifyFailed(true), SAFE_WAIT_MS)
    return () => clearTimeout(timer)
  }, [isVerifying, verifyFailed, attempt])

  useEffect(() => {
    if (logoPreview) return () => URL.revokeObjectURL(logoPreview)
  }, [logoPreview])

  function update(change: Record<string, string>, field?: Field) {
    setMissionData((prev: any) => ({ ...prev, ...change }))
    if (field) setErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  /** What still needs an answer. Opens the part it is in and goes to it. */
  function findErrors() {
    const found: Partial<Record<Field, string>> = {}
    if (!missionData.name.trim()) found.name = 'Enter a name for the mission.'
    if (!missionData.tagline.trim()) found.tagline = 'Enter a tagline.'
    if (missionData.youtubeLink.trim() && !isValidYouTubeUrl(missionData.youtubeLink)) {
      found.youtubeLink = 'Enter a full YouTube link, like https://youtube.com/watch?v=…'
    }
    if (missionData.description.trim().length < 10) {
      found.description = 'Write the mission’s story before you save.'
    } else if (isUploadingImage) {
      found.description = 'Your picture is still uploading. Try again in a moment.'
    }
    setErrors(found)
    const [first] = Object.keys(found) as Field[]
    if (!first) return false
    setPanel(first === 'description' ? 'story' : 'details')
    setTimeout(() => document.getElementById(FIELD_IDS[first])?.focus(), 50)
    return true
  }

  const handleSubmit = async () => {
    setSubmitError('')
    if (!account) {
      setSubmitError('Sign in to save your changes.')
      return
    }
    if (findErrors()) return

    setIsSubmitting(true)
    let reason = ''
    const upload = (file: Blob | File) =>
      pinBlobOrFile(file, undefined, { silent: true }).catch((error) => {
        reason = error.message
        throw error
      })

    try {
      // Handle image upload if new image is provided
      let imageIpfsLink = missionLogoUri

      if (newMissionImage) {
        const renamedMissionImage = renameFile(newMissionImage, `${missionData.name} Mission Image`)

        const { cid: newImageIpfsHash } = await upload(renamedMissionImage)

        imageIpfsLink = `ipfs://${newImageIpfsHash}`
      }

      const description = storyEdited.current
        ? await marked(missionData.description)
        : missionData.description

      const missionMetadataBlob = new Blob(
        [
          JSON.stringify({
            name: missionData.name,
            description,
            tagline: missionData.tagline,
            infoUri: missionData.infoUri,
            socialLink: missionData.socialLink,
            logoUri: imageIpfsLink,
            youtubeLink: missionData.youtubeLink,
            tokens: [],
            payButton: 'Brew',
            payDisclosure: '',
            version: 4,
          }),
        ],
        {
          type: 'application/json',
        }
      )

      const { cid: missionMetadataIpfsHash } = await upload(missionMetadataBlob)

      // Encode the setUriOf transaction for the Safe
      const iface = new ethers.utils.Interface(JBV5ControllerABI.abi as any)
      const txData = iface.encodeFunctionData('setUriOf', [
        mission.projectId,
        `ipfs://${missionMetadataIpfsHash}`,
      ])

      // Queue the transaction in the Safe
      const txHash = await queueSafeTx({
        to: jbControllerContract.address,
        data: txData,
        value: '0',
        safeTxGas: DEFAULT_SAFE_TX_GAS,
      })

      setSafeTxHash(txHash)
      setTransactionQueued(true)
    } catch (error: any) {
      console.error('Error updating mission metadata:', error)
      setSubmitError(
        error?.code === 4001 || /user (rejected|denied)|rejected the request/i.test(error?.message)
          ? 'You cancelled in your wallet, so nothing changed.'
          : reason || 'Your changes didn’t save, so the mission page is the same. Try again.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  // Poll for transaction execution
  useEffect(() => {
    if (!safeTxHash || !safeApiKit) return

    const txHash = safeTxHash
    let pollInterval: NodeJS.Timeout

    async function checkTransactionStatus() {
      try {
        const tx = await safeApiKit.getTransaction(txHash)
        if (tx.isExecuted) {
          clearInterval(pollInterval)
          if (tx.isSuccessful === false) {
            toast.error(new SafeActionFailedError().message, { duration: 12000 })
            return
          }
          toast.success('Your changes went through. Reloading the page…')
          // Wait a bit for subgraph/tableland to sync, then reload
          setTimeout(() => {
            router.reload()
          }, 3000)
        }
      } catch (error) {
        console.error('Error checking transaction status:', error)
      }
    }

    checkTransactionStatus()

    pollInterval = setInterval(checkTransactionStatus, 5000)

    return () => {
      if (pollInterval) clearInterval(pollInterval)
    }
  }, [safeTxHash, safeApiKit, router])

  const close = () => setEnabled(false)
  const safeUrl = `https://app.safe.global/home?safe=${
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arb1' : 'sep'
  }:${teamOwnerAddress}`

  const dialog = (children: ReactNode, footer?: ReactNode, wide = false) => (
    <SiteDialog
      id="mission-metadata-modal-backdrop"
      title="Edit mission"
      onClose={close}
      footer={footer}
      wide={wide}
    >
      {children}
    </SiteDialog>
  )

  if (transactionQueued) {
    return dialog(
      <>
        <p role="status">
          Your changes are waiting for your team’s signatures. Sign and run the transaction in your
          team’s Safe and they go live. If this pop-up is open when that happens, the page reloads.
        </p>
        <div className={`${form.actions} mt-6`}>
          <a href={safeUrl} target="_blank" rel="noreferrer noopener" className={home.button}>
            Open the Safe
          </a>
          <button type="button" className={home.ghost} onClick={close}>
            Close
          </button>
        </div>
      </>
    )
  }

  if (isVerifying) {
    if (!account) return dialog(<p>Sign in to edit this mission.</p>)
    return dialog(
      verifyFailed ? (
        <div role="status">
          <p>We couldn’t load your team’s Safe, so we can’t check that you can edit.</p>
          <div className="mt-6">
            <button
              type="button"
              className={home.ghost}
              onClick={() => {
                // Starts over, so the Safe is read again too.
                setTeamOwnerAddress(undefined)
                setVerifyFailed(false)
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.waiting} role="status">
          <LoadingSpinner />
          <p>Checking that you can edit this mission…</p>
        </div>
      )
    )
  }

  if (!isSafeSigner) {
    return dialog(
      <>
        <p>
          Only signers of your team’s Safe can edit this mission. Ask one of them to add you as a
          signer, or to make the change for you.
        </p>
        <dl className={`${form.facts} mt-6`}>
          <div>
            <dt>Team Safe</dt>
            <dd>
              <a
                className="inline-flex min-h-[2.75rem] items-center underline"
                href={safeUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                {teamOwnerAddress && shortAddress(teamOwnerAddress)}
              </a>
            </dd>
          </div>
          <div>
            <dt>{safeOwners.length === 1 ? 'Signer' : `${safeOwners.length} signers`}</dt>
            <dd>
              {safeOwners.map((owner) => (
                <span key={owner} className="block" title={owner}>
                  {shortAddress(owner)}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </>
    )
  }

  return dialog(
    <>
      <Segmented
        label="What to edit"
        className="mb-6 max-w-[24rem]"
        options={[
          { value: 'details', label: 'Details' },
          { value: 'story', label: 'Story' },
        ]}
        value={panel}
        onChange={setPanel}
      />
      {panel === 'details' && (
        <div className={form.form}>
          <Input
            id="mission-name-input"
            label="Mission name"
            value={missionData.name}
            onChange={(e) => update({ name: e.target.value }, 'name')}
            error={errors.name}
            maxLength={100}
            formatNumbers={false}
          />
          <Input
            id="mission-tagline-input"
            label="Tagline"
            value={missionData.tagline}
            onChange={(e) => update({ tagline: e.target.value }, 'tagline')}
            error={errors.tagline}
            maxLength={100}
            formatNumbers={false}
          />
          <div className={form.pair}>
            <Input
              id="mission-website-input"
              label="Website (optional)"
              placeholder="https://"
              value={missionData.infoUri}
              onChange={(e) => update({ infoUri: e.target.value })}
              maxLength={500}
              formatNumbers={false}
            />
            <Input
              id="mission-social-input"
              label="Social link (optional)"
              placeholder="https://"
              value={missionData.socialLink}
              onChange={(e) => update({ socialLink: e.target.value })}
              maxLength={500}
              formatNumbers={false}
            />
          </div>
          <Input
            id="mission-youtube-input"
            label="YouTube video (optional)"
            placeholder="https://youtube.com/watch?v="
            value={missionData.youtubeLink}
            onChange={(e) => update({ youtubeLink: e.target.value }, 'youtubeLink')}
            error={errors.youtubeLink}
            maxLength={500}
            formatNumbers={false}
          />
          <div className={styles.logo}>
            <FileInput
              id="mission-image-update"
              label="Logo"
              uri={missionLogoUri && 'Your logo'}
              setFile={(file: File) => {
                setNewMissionImage(file)
                setLogoPreview(URL.createObjectURL(file))
              }}
              dimensions={[1024, 1024]}
              crop
              accept="image/png, image/jpeg, image/webp, image/gif, image/svg+xml"
              acceptText="PNG, JPEG, WEBP, GIF or SVG. We crop it to a square."
            />
            {(logoPreview || missionLogoUri) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoPreview || getIPFSGateway(missionLogoUri)}
                alt="Your logo"
                className={styles.logoShown}
              />
            )}
          </div>
        </div>
      )}
      {panel === 'story' && (
        <MissionStoryEditor
          initialValue={missionData.description}
          onChange={(description) => {
            storyEdited.current = true
            update({ description }, 'description')
          }}
          onUploading={setIsUploadingImage}
          error={errors.description}
        />
      )}
    </>,
    <>
      {submitError && (
        <p role="alert" className={`${form.notice} mb-4`} data-tone="bad">
          {submitError}
        </p>
      )}
      <PrivyWeb3Button
        className="w-full"
        requiredChain={DEFAULT_CHAIN_V5}
        label="Save changes"
        loadingLabel="Sending to your team’s Safe…"
        isDisabled={isSubmitting}
        action={handleSubmit}
      />
    </>,
    true
  )
}
