import { Widget } from '@typeform/embed-react'
import TeamTableABI from 'const/abis/TeamTable.json'
import { DEFAULT_CHAIN_V5, TEAM_TABLE_ADDRESSES, TEAM_TABLE_NAMES } from 'const/config'
import { useRouter } from 'next/router'
import { useCallback, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { unpinTeamImage } from '@/lib/ipfs/unpin'
import { safeErrorText } from '@/lib/safe/transactionSummary'
import cleanData, { unescapeQuotes } from '@/lib/tableland/cleanData'
import { waitForRow } from '@/lib/tableland/waitForRow'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import deleteResponse from '@/lib/typeform/deleteResponse'
import waitForResponse from '@/lib/typeform/waitForResponse'
import { renameFile } from '@/lib/utils/files'
import { getAttribute } from '@/lib/utils/nft'
import { addHttpsIfMissing, bytesOfString } from '@/lib/utils/strings'
import { getAccessToken } from '@/lib/wallet/hooks'
import ConditionCheckbox from '../layout/ConditionCheckbox'
import SiteDialog from '../layout/SiteDialog'
import { ImageGenerator } from '../onboarding/TeamImageGenerator'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import DeleteProfileData from './DeleteProfileData'
import { Field, goToField, pressOnSubmit } from './TeamForm'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './TeamForm.module.css'

type TeamData = {
  name: string
  description: string
  twitter: string
  communications: string
  website: string
  view: string
}

/** A bare handle is a profile on X. `https://@name` opens nothing. */
const xLink = (value: string) =>
  /^@?\w{1,15}$/.test(value) ? `https://x.com/${value.replace(/^@/, '')}` : addHttpsIfMissing(value)

// Counted in bytes, because that is what the table counts.
const limit = (value: string) => (bytesOfString(value) >= 1024 ? value.length : 1024)

function TeamMetadataForm({
  teamData,
  setTeamData,
  nameError,
}: {
  teamData: TeamData
  setTeamData: (update: (prev: TeamData) => TeamData) => void
  nameError?: string
}) {
  const text = (key: keyof TeamData) => ({
    value: teamData[key],
    onChange: (value: string) => setTeamData((prev) => ({ ...prev, [key]: value })),
  })
  return (
    <>
      <Field
        {...text('name')}
        id="team-name-input"
        label="Team name"
        maxLength={100}
        error={nameError}
      />
      <Field
        {...text('description')}
        id="team-bio-input"
        label="Short bio"
        note="(optional)"
        placeholder="What your team is building"
        rows={4}
        maxLength={limit(teamData.description)}
      />
      <Field
        {...text('website')}
        id="team-website-input"
        label="Website"
        note="(optional)"
        inputMode="url"
        placeholder="example.com"
        maxLength={limit(teamData.website)}
      />
      <Field
        {...text('twitter')}
        id="team-twitter-input"
        label="X"
        note="(optional)"
        placeholder="@yourteam"
        maxLength={limit(teamData.twitter)}
      />
      <Field
        {...text('communications')}
        id="team-communications-input"
        label="Discord or other chat"
        note="(optional)"
        inputMode="url"
        placeholder="discord.gg/yourteam"
        maxLength={limit(teamData.communications)}
      />
    </>
  )
}

export default function TeamMetadataModal({ account, nft, selectedChain, setEnabled }: any) {
  const router = useRouter()
  const saved = (trait: string): string =>
    (getAttribute(nft?.metadata?.attributes, trait) as any)?.value || ''

  const [stage, setStage] = useState(0)

  const currTeamImage: string = nft?.metadata?.image
  const [newTeamImage, setNewTeamImage] = useState<File>()
  const [teamData, setTeamData] = useState<TeamData>(() => ({
    name: nft?.metadata?.name || '',
    description: nft?.metadata?.description || '',
    twitter: saved('twitter'),
    communications: saved('communications'),
    website: saved('website'),
    view: saved('view') || 'public',
  }))
  const [formResponseId, setFormResponseId] = useState<string>(saved('formId'))
  const [isSavingEmail, setIsSavingEmail] = useState(false)
  const [agreedToOnChainData, setAgreedToOnChainData] = useState(false)
  const [checked, setChecked] = useState(false)

  const teamTableContract = useContract({
    address: TEAM_TABLE_ADDRESSES[getChainSlug(selectedChain)],
    chain: selectedChain,
    abi: TeamTableABI,
  })

  const submitTypeform = useCallback(async (formResponse: any) => {
    setIsSavingEmail(true)
    try {
      const { formId, responseId } = formResponse

      await waitForResponse(formId, responseId)

      const accessToken = await getAccessToken()

      const res = await fetch(`/api/typeform/response`, {
        method: 'POST',
        body: JSON.stringify({
          accessToken: accessToken,
          responseId: responseId,
          formId: formId,
        }),
      })
      if (!res.ok) throw new Error(`Email check failed with ${res.status}`)

      setFormResponseId(responseId)
      setStage(3)
    } catch (err: any) {
      console.log(err)
      toast.error("The new email didn't save. Send the form again, or keep the current email.", {
        duration: 10000,
      })
    } finally {
      setIsSavingEmail(false)
    }
  }, [])

  async function save() {
    setChecked(true)
    if (!teamData.name.trim()) return goToField('team-name-input')

    try {
      let imageIpfsLink

      if (!newTeamImage && currTeamImage && currTeamImage !== '') {
        imageIpfsLink = currTeamImage
      } else {
        if (!newTeamImage) return toast.error('Add a picture first. Close this and open it again.')

        const renamedTeamImage = renameFile(newTeamImage, `${teamData?.name} Team Image`)

        //pin new image
        const { cid: newImageIpfsHash } = await pinBlobOrFile(renamedTeamImage)

        //unpin old image
        await unpinTeamImage(nft.metadata.id)

        imageIpfsLink = `ipfs://${newImageIpfsHash}`
      }

      const oldFormResponseId = getAttribute(nft.metadata.attributes, 'formId')?.value

      if (oldFormResponseId && oldFormResponseId !== formResponseId) {
        //delete old typeform response
        await deleteResponse(
          process.env.NEXT_PUBLIC_TYPEFORM_TEAM_FORM_ID as string,
          oldFormResponseId
        )
      }

      const cleanedTeamData = cleanData(teamData)

      const formattedTeamTwitter = cleanedTeamData.twitter
        ? xLink(cleanedTeamData.twitter.trim())
        : ''
      const formattedTeamCommunications = cleanedTeamData.communications
        ? addHttpsIfMissing(cleanedTeamData.communications)
        : ''
      const formattedTeamWebsite = cleanedTeamData.website
        ? addHttpsIfMissing(cleanedTeamData.website)
        : ''

      const transaction = prepareContractCall({
        contract: teamTableContract,
        method: 'updateTableDynamic' as string,
        params: [
          nft.metadata.id,
          [
            'name',
            'description',
            'image',
            'twitter',
            'communications',
            'website',
            'view',
            'formId',
          ],
          [
            cleanedTeamData.name,
            cleanedTeamData.description,
            imageIpfsLink,
            formattedTeamTwitter,
            formattedTeamCommunications,
            formattedTeamWebsite,
            cleanedTeamData.view,
            formResponseId,
          ],
        ],
      })

      const receipt = await sendAndConfirmTransaction({
        transaction,
        account,
      })

      if (receipt) {
        toast.success('Profile saved. This page refreshes when it is ready, within a minute.')
        setEnabled(false)
        // Wait until the new data is indexed by Tableland, then
        // refresh so the updated image/details show immediately.
        const tableName = TEAM_TABLE_NAMES[getChainSlug(selectedChain)]
        const statement = `SELECT id, name, description, image FROM ${tableName} WHERE id = ${nft.metadata.id}`
        const expectedName = unescapeQuotes(cleanedTeamData.name ?? '')
        const expectedDescription = unescapeQuotes(cleanedTeamData.description ?? '')
        await waitForRow({
          statement,
          checkCondition: (rows) => {
            const row = Array.isArray(rows) ? rows[0] : undefined
            return (
              !!row &&
              row.image === imageIpfsLink &&
              row.name === expectedName &&
              (row.description ?? '') === expectedDescription
            )
          },
          pollInterval: 3000,
          maxRetries: 20,
          cacheBusting: true,
        })
        router.reload()
      }
    } catch (err) {
      console.log(err)
      toast.error(safeErrorText(err) ?? "The profile wasn't saved. Try again.")
    }
  }

  return (
    <SiteDialog
      id="entity-metadata-modal-backdrop"
      title="Edit team profile"
      onClose={() => setEnabled(false)}
      footer={
        stage === 3 && (
          <PrivyWeb3Button
            v5
            id="team-profile-save"
            requiredChain={DEFAULT_CHAIN_V5}
            label="Save changes"
            isDisabled={!agreedToOnChainData}
            action={save}
            className={styles.full}
            loadingLabel="Saving…"
          />
        )
      }
    >
      {stage === 0 && (
        <div className={form.form}>
          <div className={styles.picture}>
            <h3 className={styles.stepTitle}>Picture</h3>
            <ImageGenerator
              setImage={setNewTeamImage}
              nextStage={() => setStage(1)}
              currImage={currTeamImage}
            />
          </div>
          <DeleteProfileData
            nft={nft}
            setEnabled={setEnabled}
            tableContract={teamTableContract}
            tokenId={nft.metadata.id}
          />
        </div>
      )}
      {stage === 1 && (
        <div className={form.form}>
          <div>
            <h3 className={styles.stepTitle}>Change the team&rsquo;s email address?</h3>
            <p className={form.hint}>It isn&rsquo;t shown on your profile.</p>
          </div>
          <div className={form.actions}>
            <button type="button" className={home.ghost} onClick={() => setStage(2)}>
              Change the email
            </button>
            <button type="button" className={home.button} onClick={() => setStage(3)}>
              Keep the email
            </button>
          </div>
        </div>
      )}
      {stage === 2 && (
        <div className={form.form}>
          <div>
            <h3 className={styles.stepTitle}>New email address</h3>
            <p className={form.hint} role="status">
              {isSavingEmail
                ? 'Saving the email. This can take up to half a minute.'
                : 'Fill in this form and send it. Scroll inside it if you don’t see the button.'}
            </p>
          </div>
          <Widget
            className={styles.typeform}
            id={process.env.NEXT_PUBLIC_TYPEFORM_TEAM_EMAIL_FORM_ID as string}
            onSubmit={submitTypeform}
            height={500}
          />
          <div>
            <button
              type="button"
              className={form.quiet}
              disabled={isSavingEmail}
              onClick={() => setStage(3)}
            >
              Keep the current email
            </button>
          </div>
        </div>
      )}
      {stage === 3 && (
        <form className={form.form} onSubmit={pressOnSubmit('team-profile-save')} noValidate>
          {formResponseId !== saved('formId') && (
            <p className={form.notice} data-tone="good">
              Your new email is ready. It is used once you save the changes.
            </p>
          )}
          <TeamMetadataForm
            teamData={teamData}
            setTeamData={setTeamData}
            nameError={checked && !teamData.name.trim() ? 'Enter a team name.' : undefined}
          />
          <div>
            <ConditionCheckbox
              id="team-view-input"
              label="Show in the team directory"
              agreedToCondition={teamData.view === 'public'}
              setAgreedToCondition={(listed) =>
                setTeamData((prev) => ({ ...prev, view: listed ? 'public' : 'private' }))
              }
            />
            <ConditionCheckbox
              id="team-permanent-input"
              label="I understand that this information is stored permanently and publicly."
              agreedToCondition={agreedToOnChainData}
              setAgreedToCondition={setAgreedToOnChainData}
            />
          </div>
          <button type="submit" hidden />
        </form>
      )}
    </SiteDialog>
  )
}
