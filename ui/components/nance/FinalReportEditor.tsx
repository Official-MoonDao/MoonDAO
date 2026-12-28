import { GetMarkdown, SetMarkdown } from '@nance/nance-editor'
import { RequestBudget } from '@nance/nance-sdk'
import ProjectsABI from 'const/abis/Project.json'
import ProjectTableABI from 'const/abis/ProjectTable.json'
import { DEFAULT_CHAIN_V5, PROJECT_ADDRESSES, PROJECT_TABLE_ADDRESSES } from 'const/config'
import { StringParam, useQueryParams } from 'next-query-params'
import dynamic from 'next/dynamic'
import { useContext, useEffect, useState } from 'react'
import { SubmitHandler, useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { prepareContractCall, readContract, sendAndConfirmTransaction } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { FINAL_REPORT_TEMPLATE } from '@/lib/nance'
import { Project } from '@/lib/project/useProjectData'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import '@nance/nance-editor/lib/css/dark.css'
import '@nance/nance-editor/lib/css/editor.css'
import DirectorySelect from '@/components/directory/DirectorySelect'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { LoadingSpinner } from '@/components/layout/LoadingSpinner'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import GoogleDocsImport from './GoogleDocsImport'
import styles from './FinalReport.module.css'

type SignStatus = 'idle' | 'loading' | 'success' | 'error'

export type ReportProject = Pick<Project, 'id' | 'name'>

type FinalReportEditorProps = {
  projects: ReportProject[]
}

let getMarkdown: GetMarkdown
let setMarkdown: SetMarkdown

const NanceEditor = dynamic(
  async () => {
    getMarkdown = (await import('@nance/nance-editor')).getMarkdown
    setMarkdown = (await import('@nance/nance-editor')).setMarkdown
    return import('./QuietEditor')
  },
  {
    ssr: false,
    loading: () => <LoadingSpinner />,
  }
)

export default function FinalReportEditor({ projects }: FinalReportEditorProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const account = useActiveAccount()
  const address = account?.address

  //Contracts
  const projectContract = useContract({
    address: PROJECT_ADDRESSES[chainSlug],
    abi: ProjectsABI,
    chain: selectedChain,
  })

  const projectTableContract = useContract({
    address: PROJECT_TABLE_ADDRESSES[chainSlug],
    abi: ProjectTableABI,
    chain: selectedChain,
  })

  const [signingStatus, setSigningStatus] = useState<SignStatus>('idle')

  const [selectedProject, setSelectedProject] = useState<ReportProject | undefined>()
  const [isManager, setIsManager] = useState<boolean>(false)

  const reportTitle = selectedProject?.name ? selectedProject?.name + ' Final Report' : ''
  useEffect(() => {
    async function checkIsManager() {
      try {
        const results = await Promise.allSettled([
          readContract({
            contract: projectContract,
            method: 'isManager' as string,
            params: [selectedProject?.id, address],
          }),
          readContract({
            contract: projectContract,
            method: 'ownerOf' as string,
            params: [selectedProject?.id],
          }),
        ])

        const manager: any = results[0].status === 'fulfilled' ? results[0].value : false
        const owner: any = results[1].status === 'fulfilled' ? results[1].value : false

        setIsManager(manager || owner === address)
      } catch (err) {
        setIsManager(false)
      }
    }
    if (address && projectContract) {
      checkIsManager()
    }
  }, [selectedProject, address, projectContract])

  const methods = useForm<RequestBudget>({
    mode: 'onBlur',
  })
  const { handleSubmit } = methods

  const onSubmit: SubmitHandler<RequestBudget> = async (formData) => {
    console.debug('FinalReport.onSubmit called', {
      formData,
      reportTitle,
      selectedProjectId: selectedProject?.id,
      isManager,
      address: address?.slice(0, 6) + '...' + address?.slice(-4),
    })

    // Validation checks
    if (!reportTitle) {
      console.error('FinalReport: Missing project selection')
      return toast.error('Please select a project that you are a manager of.', {
        style: toastStyle,
      })
    }

    if (!selectedProject?.id) {
      console.error('FinalReport: No selected project ID')
      return toast.error('Please select a valid project.', {
        style: toastStyle,
      })
    }

    if (!isManager) {
      console.error('FinalReport: User is not a manager')
      return toast.error('You must be a manager or owner of the selected project.', {
        style: toastStyle,
      })
    }

    const markdown = getMarkdown()
    if (!markdown || markdown.trim().length === 0) {
      console.error('FinalReport: No content provided')
      return toast.error('Please write some content for your final report.', {
        style: toastStyle,
      })
    }

    if (!account) {
      console.error('FinalReport: No account found')
      return toast.error('Please sign in to submit the report.', {
        style: toastStyle,
      })
    }

    setSigningStatus('loading')

    try {
      const header = `# ${reportTitle}\n\n`
      const fileName = `${reportTitle.replace(/\s+/g, '-')}.md`
      const file = new File([header + markdown], fileName, {
        type: 'text/markdown',
      })
      const { cid: markdownIpfsHash } = await pinBlobOrFile(file)

      // Update the project with final report IPFS hash
      const transaction = prepareContractCall({
        contract: projectTableContract,
        method: 'updateFinalReportIPFS' as string,
        params: [selectedProject.id, 'ipfs://' + markdownIpfsHash],
      })

      const receipt = await sendAndConfirmTransaction({
        transaction,
        account,
      })

      if (receipt) {
        // Reset form state
        setSelectedProject(undefined)
        setMarkdown(FINAL_REPORT_TEMPLATE)

        toast.success('Final report uploaded successfully.', {
          style: toastStyle,
        })
        setSigningStatus('success')
      }
    } catch (err: any) {
      console.error('FinalReport: Submission failed:', err)

      let errorMessage = 'Unable to upload final report, please contact support.'
      if (err.message?.includes('IPFS')) {
        errorMessage = 'Failed to upload report to IPFS. Please try again.'
      } else if (err.message?.includes('Project not found')) {
        errorMessage = 'Project not found in database. Please contact support.'
      } else if (err.message?.includes('transaction')) {
        errorMessage = 'Transaction failed. Please check your wallet and try again.'
      } else if (err.message?.includes('fetch project data')) {
        errorMessage = 'Failed to fetch project data. Please try again.'
      }

      toast.error(errorMessage, {
        style: toastStyle,
      })
      setSigningStatus('error')
    }

    setTimeout(() => {
      setSigningStatus('idle')
    }, 5000)
  }

  const buttonsDisabled = !address || signingStatus === 'loading' || !isManager || !selectedProject

  const handleFormSubmit = async () => {
    // Use react-hook-form's handleSubmit to trigger validation
    await handleSubmit(onSubmit)()
  }

  const [isUploadingImage, setIsUploadingImage] = useState(false)

  const disabledReason = !address
    ? null
    : !selectedProject
    ? 'Choose a project first.'
    : !isManager
    ? 'Only a manager or owner of this project can submit its report. Ask the owner to add you.'
    : null

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
      <div className={styles.start}>
        <div className={styles.project}>
          <p className={styles.label} aria-hidden>
            Project
          </p>
          <DirectorySelect
            label="Project"
            value={selectedProject ? String(selectedProject.id) : ''}
            onChange={(id) => setSelectedProject(projects.find((p) => String(p.id) === id))}
            options={[
              { value: '', label: 'Choose a project' },
              ...projects.map(({ id, name }) => ({ value: String(id), label: name })),
            ]}
          />
        </div>
        <GoogleDocsImport setMarkdown={setMarkdown} />
      </div>
      {reportTitle && <h2 className={`${home.title} ${styles.reportTitle}`}>{reportTitle}</h2>}
      <div className={styles.editor}>
        <NanceEditor
          initialValue={FINAL_REPORT_TEMPLATE}
          fileUploadExternal={async (val) => {
            try {
              setIsUploadingImage(true)
              const res = await pinBlobOrFile(val)
              return res.url
            } finally {
              setIsUploadingImage(false)
            }
          }}
          darkMode={true}
          onEditorChange={(m) => {}}
        />
        {isUploadingImage && (
          <div className={styles.uploading} role="status">
            Uploading your picture. Keep this page open.
          </div>
        )}
      </div>
      <div className={styles.submit}>
        <PrivyWeb3Button
          requiredChain={DEFAULT_CHAIN_V5}
          noGradient
          noPadding
          className={`${home.button} !text-[#0a0e45]`}
          signInLabel="Sign in to submit"
          label={
            signingStatus === 'loading'
              ? 'Submitting…'
              : isUploadingImage
              ? 'Uploading picture…'
              : 'Submit report'
          }
          action={handleFormSubmit}
          actionDisabled={buttonsDisabled || isUploadingImage}
        />
        {disabledReason && <p className={styles.note}>{disabledReason}</p>}
      </div>
    </form>
  )
}
