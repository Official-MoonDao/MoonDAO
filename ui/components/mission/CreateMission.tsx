import MissionTableABI from 'const/abis/MissionTable.json'
import { DEFAULT_CHAIN_V5, IPFS_GATEWAY, MISSION_TABLE_ADDRESSES } from 'const/config'
import { LAUNCHPAD_WHITELISTED_CITIZENS } from 'const/missions'
import { getUnixTime } from 'date-fns'
import { ethers } from 'ethers'
import { marked } from 'marked'
import { useRouter } from 'next/router'
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import { useLocalStorage } from 'react-use'
import { getContract, prepareContractCall, readContract, sendAndConfirmTransaction } from 'thirdweb'
import CitizenContext from '@/lib/citizen/citizen-context'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import JuiceProviders from '@/lib/juicebox/JuiceProviders'
import {
  goalFromText,
  missionFromCache,
  missionStepErrors,
  type MissionCache,
  type MissionData,
  type MissionErrors,
  type MissionField,
} from '@/lib/mission/missionDraft'
import { loadOwnerNft } from '@/lib/tableland/tableNft'
import { waitForRowById } from '@/lib/tableland/waitForRow'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { renameFile } from '@/lib/utils/files'
import { getAttribute } from '@/lib/utils/nft'
import { useActiveAccount, usePrivy } from '@/lib/wallet/hooks'
import DirectoryShell from '../directory/DirectoryShell'
import FormDate from '../forms/FormDate'
import FormYesNo from '../forms/FormYesNo'
import ConditionCheckbox from '../layout/ConditionCheckbox'
import FileInput from '../layout/FileInput'
import Input from '../layout/Input'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import { Steps } from '../layout/Steps'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import MissionMoneyRules from './MissionMoneyRules'
import MissionStoryEditor, { replaceStory } from './MissionStoryEditor'
import MissionTeamPicker from './MissionTeamPicker'
import MissionWideCard from './MissionWideCard'
import TeamRequirementModal from './TeamRequirementModal'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './Launch.module.css'

export type { MissionCache, MissionData }

export type CreateMissionProps = {
  selectedChain: any
  missionCreatorContract: any
  teamContract: any
  setStatus: (status: 'idle' | 'loggingIn' | 'apply' | 'create') => void
  userTeams: any
  userTeamsAsManager: any
  userTeamsAsManagerLoading: boolean
}

const MISSION_DESCRIPTION_TEMPLATE = `
*Please delete all italicized instructions*

### Mission Overview
*The text below is a template to help you craft a compelling mission. Please consider these as suggestions for best practices for information to include, but customize it to your needs, eliminating what is not needed.*

### Introduce Your Mission
*Contributors are more likely to support your mission if they connect with its purpose and trust the team behind it. Consider including:*
- A concise summary of your mission and why it matters.
- A brief introduction to your team and any relevant experience.
- A compelling call to action explaining what supporters will help you achieve and what they get in return.

*Think of this as your mission's elevator pitch—make it clear and engaging! If you don't capture their attention in the first paragraph, they are unlikely to continue reading.*

### Mission Details (Optional but recommended)
*Use this section to provide additional context, such as:*
- The core objectives and impact of your mission.
- Technical aspects or unique innovations involved.
- Any personal stories or insights that add depth to your mission's purpose.
*If you were reading this for the first time, would you be excited to contribute?*

### Funding & Rewards
*What will supporters receive in return? Funding a mission is more engaging when contributors get something meaningful in return. Outline what contributors can expect:*
- Governance Tokens – Enable participation in mission decisions.
- Mission Patches & Digital Collectibles – Unique digital memorabilia tied to the mission.
`

const TEMPLATE_NOTE = 'Please delete all italicized instructions'

const STEPS = ['Basics', 'Funding', 'Story', 'Review']

/** Where the focus goes when a field needs attention. */
const FIELD_IDS: Record<MissionField, string> = {
  team: 'mission-team',
  name: 'mission-title',
  tagline: 'mission-tagline',
  logo: 'mission-image',
  youtubeLink: 'mission-youtube',
  fundingGoal: 'funding-goal-input',
  deadline: 'mission-deadline',
  tokenName: 'mission-token-name',
  tokenSymbol: 'mission-token-symbol',
  description: 'mission-description-editor',
}

const LISTING_IS_SLOW =
  'Your mission launched. Its page can take a few minutes to appear. Don’t launch it again.'

function launchErrorText(error: any, askedWallet: boolean) {
  if (error?.code === 4001 || /user (rejected|denied)|rejected the request/i.test(error?.message)) {
    return 'You cancelled in your wallet, so nothing was launched.'
  }
  if (/insufficient funds/i.test(error?.message)) {
    return 'Your wallet doesn’t have enough ETH for the network fee, so nothing was launched.'
  }
  return askedWallet
    ? 'We couldn’t confirm that your mission launched. Check your wallet’s activity before you try again.'
    : 'Your mission didn’t launch. Check your connection and try again.'
}

function ethAmount(eth: number) {
  return eth.toLocaleString('en-US', { maximumFractionDigits: eth < 1 ? 4 : 2 })
}

/** One step of the form: its heading, its fields and the buttons that move between steps. */
export function CreateMissionStage({
  id,
  account,
  stage,
  setStage,
  header,
  description,
  action,
  customButton,
  busy = false,
  children,
}: any) {
  const { login } = usePrivy()
  const isTestEnv = process.env.NEXT_PUBLIC_TEST_ENV === 'true'
  return (
    <div className={styles.stage} id={id}>
      <div className={styles.stageHead} tabIndex={-1} data-stage-head>
        <h2 className={home.title}>{header}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
      <div className={styles.stageActions}>
        {customButton ?? (
          <button
            type="button"
            id="continue-button"
            className={home.button}
            onClick={async () => {
              if (!account && !isTestEnv) {
                login()
                return
              }
              if (isTestEnv || (await action()) === true) setStage((prev: number) => prev + 1)
            }}
          >
            {account || isTestEnv ? 'Continue' : 'Sign in to continue'}
          </button>
        )}
        {stage > 0 && (
          <button
            type="button"
            id="back-button"
            className={`${home.ghost} disabled:cursor-not-allowed disabled:opacity-50`}
            disabled={busy}
            onClick={() => setStage((prev: number) => prev - 1)}
          >
            Back
          </button>
        )}
      </div>
    </div>
  )
}

export default function CreateMission({
  selectedChain,
  missionCreatorContract,
  teamContract,
  setStatus,
  userTeams,
  userTeamsAsManager,
  userTeamsAsManagerLoading,
}: CreateMissionProps) {
  const { citizen, isLoading: citizenIsLoading } = useContext(CitizenContext)
  const router = useRouter()
  const account = useActiveAccount()

  const [stage, setStage] = useState(0)

  const [selectedTeamId, setSelectedTeamId] = useState<string | undefined>(
    userTeamsAsManager?.[0]?.teamId ?? undefined
  )
  const [selectedTeamNFT, setSelectedTeamNFT] = useState<any>()
  const [missionCache, setMissionCache, clearMissionCache] =
    useLocalStorage<MissionCache>(`MissionCacheV1`)
  const [missionLogoUri, setMissionLogoUri] = useState<string | undefined>(missionCache?.logoUri)
  const [missionData, setMissionData] = useState<MissionData>(() => missionFromCache(missionCache))
  const [errors, setErrors] = useState<MissionErrors>({})
  const [confirmTemplate, setConfirmTemplate] = useState(false)

  const [signingTx, setSigningTx] = useState(false)
  const [createdMission, setCreatedMission] = useState(false)
  /** It exists, but we can't tell which page is its own. */
  const [launchedUnseen, setLaunchedUnseen] = useState(false)
  const [launching, setLaunching] = useState(false)
  const [launchError, setLaunchError] = useState('')
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [agreedToTokenNotSecurity, setAgreedToTokenNotSecurity] = useState(false)

  const [teamRequirementModalEnabled, setTeamRequirementModalEnabled] = useState(
    !userTeamsAsManagerLoading && userTeamsAsManager && userTeamsAsManager?.[0] === undefined
  )

  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [logoUploading, setLogoUploading] = useState(false)
  const latestLogo = useRef(0)
  const draftDone = useRef(false)
  // The draft's links are its team's, so the draft has to come back with the same team.
  const draftTeam = useRef(missionCache?.teamId)
  const formTop = useRef<HTMLDivElement>(null)

  /** Changes the draft, and clears the message on the field it belongs to. */
  function update(change: Partial<MissionData>, field?: MissionField) {
    setMissionData((prev) => ({ ...prev, ...change }))
    if (field) setErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  function updateToken(change: Partial<MissionData['token']>, field?: MissionField) {
    setMissionData((prev) => ({ ...prev, token: { ...prev.token, ...change } }))
    if (field) setErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  /** The mission exists now, so the browser stops keeping its draft. */
  function forgetDraft() {
    draftDone.current = true
    clearMissionCache()
  }

  useEffect(() => {
    if (userTeams && !userTeamsAsManagerLoading)
      setTeamRequirementModalEnabled(userTeamsAsManager?.[0] === undefined)
  }, [userTeams, userTeamsAsManager, userTeamsAsManagerLoading])

  const {
    data: fundingGoalInETH,
    isLoading: ethPriceIsLoading,
    ethPrice,
  } = useETHPrice(Number(missionData.fundingGoal) || 0, 'USD_TO_ETH')

  async function createMission() {
    // What to tell the person, when it is something they can act on.
    let reason = ''
    let askedWallet = false
    const problem = (message: string) => {
      reason = message
      return new Error(message)
    }
    setLaunchError('')

    try {
      if (!account) throw problem('Sign in to launch your mission.')
      if (!missionLogoUri) throw problem('Your mission has no logo. Go back to Basics to add one.')
      if (!fundingGoalInETH || +fundingGoalInETH <= 0) {
        throw problem(
          'We can’t set your goal in ETH because the price of ETH didn’t load. Try again in a minute.'
        )
      }
      if (selectedTeamId === undefined) {
        throw problem('Your mission has no team. Go back to Basics to choose one.')
      }

      // Calculate deadline timestamp
      let deadlineTimestamp: number
      if (missionData.deadline) {
        // User defined deadline - use end of selected day
        deadlineTimestamp = Math.floor(
          new Date(missionData.deadline + 'T23:59:59').getTime() / 1000
        )
      } else {
        // No deadline defined - use defaults based on environment
        deadlineTimestamp = Math.floor(new Date().getTime() / 1000) + 28 * 24 * 60 * 60 // 28 days
      }

      // Calculate refund period
      let refundPeriod: number
      if (!missionData.refundsEnabled) {
        refundPeriod = 0 // No refunds
      } else {
        // Use defaults based on environment when no deadline set
        refundPeriod = 28 * 24 * 60 * 60 // 28 days
      }

      const teamMultisig = await readContract({
        contract: teamContract,
        method: 'ownerOf' as string,
        params: [BigInt(selectedTeamId)],
      })

      const missionMetadataBlob = new Blob(
        [
          JSON.stringify({
            name: missionData.name,
            description: missionData.description,
            tagline: missionData.tagline,
            infoUri: missionData.infoUri,
            socialLink: missionData.socialLink,
            logoUri: missionLogoUri,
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

      const { cid: missionMetadataIpfsHash } = await pinBlobOrFile(missionMetadataBlob, undefined, {
        silent: true,
      }).catch((error) => {
        throw problem(error.message)
      })

      // Single contract call using calculated values
      const transaction = prepareContractCall({
        contract: missionCreatorContract,
        method: 'createMission' as string,
        params: [
          BigInt(selectedTeamId),
          teamMultisig,
          missionMetadataIpfsHash,
          ethers.utils.parseEther(String(fundingGoalInETH)),
          deadlineTimestamp,
          refundPeriod,
          missionData.token.tradeable,
          missionData?.token?.name,
          missionData?.token?.symbol,
          'MoonDAO Mission',
        ],
      })

      setSigningTx(true)
      askedWallet = true
      const receipt = await sendAndConfirmTransaction({
        transaction,
        account,
      })
      setSigningTx(false)
      // Define the event signature for the MissionCreated event
      const missionCreatedEventSignature = ethers.utils.id(
        'MissionCreated(uint256,uint256,uint256,address,uint256)'
      )
      // Find the log that matches the MissionCreated event signature
      const missionCreatedLog = receipt.logs.find(
        (log: any) => log.topics[0] === missionCreatedEventSignature
      )

      if (!missionCreatedLog || !missionCreatedLog.topics[1]) {
        setLaunchedUnseen(true)
        forgetDraft()
        setLaunchError(
          'Your mission launched, but we couldn’t open its page. Don’t launch it again. Look for it on the Launchpad in a few minutes.'
        )
        setSigningTx(false)
        return
      }

      const missionId = ethers.BigNumber.from(missionCreatedLog.topics[1]).toString()

      setCreatedMission(true)

      if (receipt) {
        // Wait for the mission to appear in the Tableland database
        try {
          const chainSlug = getChainSlug(selectedChain)
          const missionTableContract = getContract({
            client: serverClient,
            address: MISSION_TABLE_ADDRESSES[chainSlug],
            abi: MissionTableABI as any,
            chain: selectedChain,
          })

          const missionTableName = await readContract({
            contract: missionTableContract,
            method: 'getTableName' as string,
            params: [],
          })

          const result = await waitForRowById(missionTableName, 'id', missionId, {
            pollInterval: 1000, // Check every 1 second
            timeout: 120000, // Wait up to 2 minutes
            maxRetries: 120,
          })

          if (result.success) {
            toast.success('Your mission launched.')
            forgetDraft()
            router.push(`/mission/${missionId}`)
          } else {
            console.error('Mission not listed yet:', result.error)
            toast(LISTING_IS_SLOW, { duration: 10000 })
            forgetDraft()
            router.push(`/mission/${missionId}`)
          }
        } catch (dbError) {
          console.error('Database polling error:', dbError)
          toast(LISTING_IS_SLOW, { duration: 10000 })
          forgetDraft()
          router.push(`/mission/${missionId}`)
        }
      }
    } catch (err: any) {
      console.error(err)
      setLaunchError(reason || launchErrorText(err, askedWallet))
      setSigningTx(false)
      setCreatedMission(false)
    }
  }

  useEffect(() => {
    if (draftDone.current) return
    setMissionCache({
      ...missionData,
      logoUri: missionLogoUri || missionData.logoUri,
      teamId: draftTeam.current,
      timestamp: getUnixTime(new Date()),
    })
  }, [missionData, missionLogoUri, selectedTeamId])

  // The team's own links are a starting point. They never replace what someone typed.
  const linksFromTeam = useRef({ infoUri: '', socialLink: '' })
  useEffect(() => {
    if (!selectedTeamNFT) return
    const attributes = selectedTeamNFT.metadata?.attributes
    const next = {
      infoUri: getAttribute(attributes, 'website')?.value || '',
      socialLink: getAttribute(attributes, 'communications')?.value || '',
    }
    const last = linksFromTeam.current
    linksFromTeam.current = next
    setMissionData((prev) => ({
      ...prev,
      infoUri: prev.infoUri === last.infoUri ? next.infoUri : prev.infoUri || next.infoUri,
      socialLink:
        prev.socialLink === last.socialLink ? next.socialLink : prev.socialLink || next.socialLink,
    }))
  }, [selectedTeamNFT])

  useEffect(() => {
    if (selectedTeamId === undefined) {
      setSelectedTeamNFT(undefined)
      return
    }
    let cancelled = false
    loadOwnerNft(selectedChain, selectedTeamId)
      .then((nft) => {
        if (!cancelled) setSelectedTeamNFT(nft || undefined)
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setSelectedTeamNFT(undefined)
      })
    return () => {
      cancelled = true
    }
  }, [selectedTeamId, selectedChain])

  // Keeps the team someone chose while the list is read again, if they still manage it.
  useEffect(() => {
    if (userTeamsAsManagerLoading) return
    const managed = (id: string | undefined) =>
      userTeamsAsManager?.find(({ teamId }: any) => String(teamId) === String(id))?.teamId
    setSelectedTeamId(
      (shown) => managed(draftTeam.current) ?? managed(shown) ?? userTeamsAsManager?.[0]?.teamId
    )
  }, [userTeamsAsManager, userTeamsAsManagerLoading])

  // A new step starts at its heading, for the eye and for a screen reader.
  const shownStage = useRef(stage)
  useEffect(() => {
    if (shownStage.current === stage) return
    shownStage.current = stage
    formTop.current?.scrollIntoView({ block: 'start' })
    formTop.current?.querySelector<HTMLElement>('[data-stage-head]')?.focus({ preventScroll: true })
  }, [stage])

  async function uploadLogo(file: File) {
    const upload = ++latestLogo.current
    setLogoUploading(true)
    setErrors((prev) => ({ ...prev, logo: undefined }))
    try {
      const renamedMissionImage = renameFile(file, `${missionData.name} Mission Image`)
      const { cid } = await pinBlobOrFile(renamedMissionImage, undefined, { silent: true })
      if (upload === latestLogo.current) setMissionLogoUri(`${IPFS_GATEWAY}${cid}`)
    } catch (error: any) {
      if (upload === latestLogo.current) setErrors((prev) => ({ ...prev, logo: error.message }))
    } finally {
      if (upload === latestLogo.current) setLogoUploading(false)
    }
  }

  /** Says what is missing and goes to it, or lets the person on to the next step. */
  async function finishStep() {
    const found = missionStepErrors(stage, missionData, {
      teamCount: userTeamsAsManager?.length ?? 0,
      teamId: selectedTeamId,
      logoUri: missionLogoUri,
      teamsLoading: userTeamsAsManagerLoading,
    })
    if (stage === 0 && logoUploading) {
      found.logo = 'Your logo is still uploading. Try again in a moment.'
    }
    if (stage === 2 && isUploadingImage) {
      found.description = 'Your picture is still uploading. Try again in a moment.'
    }
    setErrors(found)

    const [first] = Object.keys(found) as MissionField[]
    if (first) {
      requestAnimationFrame(() => document.getElementById(FIELD_IDS[first])?.focus())
      return false
    }
    if (stage === 2) {
      const html = await marked(missionData.description)
      update({ description: html })
    }
    return true
  }

  const shell = (children: ReactNode) => (
    <DirectoryShell
      title="Launch a mission"
      details={
        <button type="button" className={styles.back} onClick={() => setStatus('idle')}>
          Back to the Launchpad
        </button>
      }
      artwork="/assets/home-print/launch-land.webp"
      focus="50% 88%"
    >
      {children}
    </DirectoryShell>
  )

  if (
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' &&
    !LAUNCHPAD_WHITELISTED_CITIZENS.includes(citizen?.id)
  ) {
    return shell(
      citizenIsLoading ? (
        <div className={styles.waiting} role="status">
          <LoadingSpinner />
          <p>Checking your account…</p>
        </div>
      ) : (
        <p className={styles.quietText}>
          This account can’t launch a mission yet. Missions are open to approved citizens. If you
          have more than one account, sign in with the one your citizenship is on.
        </p>
      )
    )
  }

  const goal = Number(missionData.fundingGoal)
  const busy = launching || signingTx || createdMission
  const field = (id: MissionField) => errors[id]

  return shell(
    <div ref={formTop} className={styles.layout}>
      <Steps
        steps={STEPS}
        currStep={stage}
        lastStep={busy ? -1 : stage - 1}
        setStep={setStage}
        side
      />
      {teamRequirementModalEnabled && <TeamRequirementModal onClose={() => setStatus('idle')} />}
      {stage === 0 && (
        <CreateMissionStage
          id="mission-overview-stage"
          account={account}
          stage={stage}
          setStage={setStage}
          header="Basics"
          description="What people see first. Your answers are saved in this browser as you go."
          action={finishStep}
        >
          <MissionTeamPicker
            id="mission-team"
            teams={userTeamsAsManager ?? []}
            loading={userTeamsAsManagerLoading}
            signedIn={!!account}
            selectedId={selectedTeamId}
            onSelect={(teamId) => {
              draftTeam.current = String(teamId)
              setSelectedTeamId(teamId)
              setErrors((prev) => ({ ...prev, team: undefined }))
            }}
            selectedChain={selectedChain}
            error={field('team')}
          />
          <div className={form.form}>
            <Input
              id="mission-title"
              label="Mission name"
              value={missionData.name}
              onChange={(e) => update({ name: e.target.value }, 'name')}
              error={field('name')}
              maxLength={100}
              formatNumbers={false}
            />
            <Input
              id="mission-tagline"
              label="Tagline"
              placeholder="One line about what you will do"
              value={missionData.tagline}
              onChange={(e) => update({ tagline: e.target.value }, 'tagline')}
              error={field('tagline')}
              maxLength={100}
              formatNumbers={false}
            />
            <div>
              <div className={styles.logo}>
                <FileInput
                  id="mission-image"
                  label="Logo"
                  uri={missionLogoUri && 'Your logo'}
                  setFile={uploadLogo}
                  dimensions={[1024, 1024]}
                  crop
                  accept="image/png, image/jpeg, image/webp, image/gif, image/svg+xml"
                  acceptText="PNG, JPEG, WEBP, GIF or SVG. We crop it to a square."
                />
                {missionLogoUri && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={missionLogoUri} alt="Your logo" className={styles.logoShown} />
                )}
              </div>
              {logoUploading && (
                <p role="status" className={form.hint}>
                  Uploading your logo…
                </p>
              )}
              {field('logo') && (
                <p role="alert" className={form.error}>
                  {field('logo')}
                </p>
              )}
            </div>
            <div className={form.pair}>
              <Input
                id="mission-website"
                label="Website (optional)"
                placeholder="https://"
                value={missionData.infoUri}
                onChange={(e) => update({ infoUri: e.target.value })}
                maxLength={500}
                formatNumbers={false}
              />
              <Input
                id="mission-social"
                label="Social link (optional)"
                placeholder="https://"
                value={missionData.socialLink}
                onChange={(e) => update({ socialLink: e.target.value })}
                maxLength={500}
                formatNumbers={false}
              />
            </div>
            <div>
              <Input
                id="mission-youtube"
                label="YouTube video (optional)"
                placeholder="https://youtube.com/watch?v="
                value={missionData.youtubeLink}
                onChange={(e) => update({ youtubeLink: e.target.value }, 'youtubeLink')}
                error={field('youtubeLink')}
                maxLength={500}
                formatNumbers={false}
              />
              <p className={form.hint}>It plays on your mission page.</p>
            </div>
          </div>
        </CreateMissionStage>
      )}
      {stage === 1 && (
        <CreateMissionStage
          id="mission-goals-stage"
          account={account}
          stage={stage}
          setStage={setStage}
          header="Funding"
          description="How much you want to raise, and by when."
          action={finishStep}
        >
          <div className={form.form}>
            <div>
              <Input
                id="funding-goal-input"
                type="number"
                label="Funding goal in US dollars"
                placeholder="Enter a goal in USD"
                value={missionData.fundingGoal}
                onChange={(e) =>
                  update({ fundingGoal: goalFromText(e.target.value) }, 'fundingGoal')
                }
                error={field('fundingGoal')}
                maxLength={15}
              />
              <p className={form.hint} aria-live="polite">
                {goal > 0 && ethPrice
                  ? `About ${ethAmount(fundingGoalInETH)} ETH today. `
                  : goal > 0 && !ethPriceIsLoading
                  ? 'We can’t read the price of ETH right now. You need it to launch, so try again later. '
                  : ''}
                Your goal is set in ETH when you launch. It is the total contributors send.
                MoonDAO’s 2.5% is taken from a successful payout.
              </p>
            </div>
            <FormDate
              id="mission-deadline"
              label="Deadline"
              value={missionData.deadline}
              onChange={(value) => update({ deadline: value }, 'deadline')}
              hint="The campaign ends at the end of this day, in your time zone."
              error={field('deadline')}
              min={new Date(Date.now() + 24 * 60 * 60 * 1000)} // Tomorrow
            />
            <FormYesNo
              id="mission-refunds-toggle"
              label="Allow refunds"
              value={missionData.refundsEnabled}
              onChange={(value) => update({ refundsEnabled: value })}
              hint="Yes lets contributors get refunds for 28 days if the mission misses its goal. No means funds are locked once contributed."
            />
            <FormYesNo
              id="mission-token-toggle"
              label="Create a token that can be traded"
              value={missionData.token.tradeable}
              onChange={(value) => updateToken({ tradeable: value })}
              hint="An ERC-20 token with its own name and symbol. You can launch without one."
            />
            {missionData.token.tradeable && (
              <div className={form.pair}>
                <Input
                  id="mission-token-name"
                  label="Token name"
                  value={missionData.token.name}
                  onChange={(e) => updateToken({ name: e.target.value }, 'tokenName')}
                  error={field('tokenName')}
                  maxLength={32}
                  formatNumbers={false}
                />
                <Input
                  id="mission-token-symbol"
                  label="Token symbol"
                  placeholder="Up to 8 characters"
                  value={missionData.token.symbol}
                  onChange={(e) =>
                    updateToken({ symbol: e.target.value.toUpperCase() }, 'tokenSymbol')
                  }
                  error={field('tokenSymbol')}
                  maxLength={8}
                  formatNumbers={false}
                />
              </div>
            )}
          </div>
          <MissionMoneyRules />
        </CreateMissionStage>
      )}
      {stage === 2 && (
        <CreateMissionStage
          id="mission-details-stage"
          account={account}
          stage={stage}
          setStage={setStage}
          header="Story"
          description="Say why the mission matters, who is behind it and what the money pays for. Replace the instructions in italics with your own words."
          action={finishStep}
        >
          <MissionStoryEditor
            initialValue={
              missionData.description.length === 0
                ? MISSION_DESCRIPTION_TEMPLATE
                : missionData.description
            }
            onChange={(description) => update({ description }, 'description')}
            onUploading={setIsUploadingImage}
            error={field('description')}
          />
          {confirmTemplate ? (
            <div className={form.notice} data-tone="warn">
              <p>This replaces everything in the box with the template.</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  className={form.small}
                  onClick={() => {
                    replaceStory(MISSION_DESCRIPTION_TEMPLATE)
                    setConfirmTemplate(false)
                  }}
                >
                  Replace it
                </button>
                <button
                  type="button"
                  autoFocus
                  className={form.small}
                  onClick={() => setConfirmTemplate(false)}
                >
                  Keep my story
                </button>
              </div>
            </div>
          ) : (
            <div>
              <button
                type="button"
                className={form.small}
                disabled={isUploadingImage}
                onClick={() => setConfirmTemplate(true)}
              >
                Start again from the template
              </button>
            </div>
          )}
        </CreateMissionStage>
      )}
      {stage === 3 && (
        <CreateMissionStage
          id="mission-confirmation-stage"
          account={account}
          stage={stage}
          setStage={setStage}
          header="Review"
          description="Check everything before you launch. You can edit the name, logo, links and story later."
          busy={busy}
          customButton={
            <PrivyWeb3Button
              id="launch-mission-button"
              label="Launch mission"
              signInLabel="Sign in to launch"
              requiredChain={DEFAULT_CHAIN_V5}
              isDisabled={
                !agreedToTerms ||
                (missionData.token.tradeable && !agreedToTokenNotSecurity) ||
                signingTx ||
                createdMission ||
                launchedUnseen
              }
              action={async () => {
                setLaunching(true)
                try {
                  await createMission()
                } finally {
                  setLaunching(false)
                }
              }}
            />
          }
        >
          <JuiceProviders
            /** placeholder, not used since this
             * project won't have an id yet **/
            projectId={1}
            selectedChain={selectedChain}
          >
            <MissionWideCard
              mission={
                {
                  metadata: {
                    name: missionData.name,
                    tagline: missionData.tagline,
                    description: missionData.description,
                    logoUri: missionData.logoUri,
                    youtubeLink: missionData.youtubeLink,
                  },
                } as any
              }
              deadline={
                missionData.deadline ? new Date(missionData.deadline + 'T23:59:59').getTime() : 0
              }
              token={missionData.token}
              fundingGoal={fundingGoalInETH * 1e18 || 0}
              missionImage={missionLogoUri}
              showMore
              onlyGoalStat
            />
          </JuiceProviders>
          {missionData.description.includes(TEMPLATE_NOTE) && (
            <p className={form.notice} data-tone="warn">
              Your story still has the template’s instructions in it. Go back to Story to take them
              out.
            </p>
          )}
          <dl className={form.facts}>
            <div>
              <dt>Team</dt>
              <dd>{selectedTeamNFT?.metadata?.name || 'Not chosen'}</dd>
            </div>
            <div>
              <dt>Refunds</dt>
              <dd>{missionData.refundsEnabled ? '28 days if the goal is missed' : 'No refunds'}</dd>
            </div>
            <div>
              <dt>Token</dt>
              <dd>
                {missionData.token.tradeable
                  ? `${missionData.token.name} (${missionData.token.symbol})`
                  : 'No token to trade'}
              </dd>
            </div>
            {missionData.infoUri && (
              <div>
                <dt>Website</dt>
                <dd>{missionData.infoUri}</dd>
              </div>
            )}
            {missionData.socialLink && (
              <div>
                <dt>Social link</dt>
                <dd>{missionData.socialLink}</dd>
              </div>
            )}
            {missionData.youtubeLink && (
              <div>
                <dt>Video</dt>
                <dd>{missionData.youtubeLink}</dd>
              </div>
            )}
          </dl>
          <MissionMoneyRules />
          <div>
            <ConditionCheckbox
              id="terms-checkbox"
              label={
                <>
                  I have read and accepted the{' '}
                  <a
                    className="underline"
                    href="/terms-of-service"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Terms and Conditions
                  </a>{' '}
                  and the{' '}
                  <a className="underline" href="/privacy-policy" target="_blank" rel="noreferrer">
                    Privacy Policy
                  </a>
                  .
                </>
              }
              agreedToCondition={agreedToTerms}
              setAgreedToCondition={setAgreedToTerms}
            />
            {missionData.token.tradeable && (
              <ConditionCheckbox
                id="token-security-checkbox"
                label={
                  <>
                    I acknowledge that this token is not a security, carries no profit expectation,
                    and I accept all{' '}
                    <a
                      className="underline"
                      href="/docs/Launchpad/Launchpad-Disclaimer"
                      target="_blank"
                      rel="noreferrer"
                    >
                      risks
                    </a>{' '}
                    associated with participation in the MoonDAO Launchpad.
                  </>
                }
                agreedToCondition={agreedToTokenNotSecurity}
                setAgreedToCondition={setAgreedToTokenNotSecurity}
              />
            )}
          </div>
          <div role="status">
            {createdMission ? (
              <div className={styles.waiting}>
                <LoadingSpinner />
                <p>Your mission launched. We’re opening its page, which can take 2 minutes.</p>
              </div>
            ) : (
              signingTx && (
                <p>
                  Confirm in your wallet, then keep this page open. We’ll take you to your mission
                  when it’s ready.
                </p>
              )
            )}
          </div>
          {launchError && (
            <p role="alert" className={form.notice} data-tone="bad">
              {launchError}
            </p>
          )}
        </CreateMissionStage>
      )}
    </div>
  )
}
