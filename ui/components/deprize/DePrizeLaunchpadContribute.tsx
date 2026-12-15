import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import Modal from '@/components/layout/Modal'
import { getChainById } from '@/lib/thirdweb/chain'

const loadContributeModal = () => import('@/components/mission/MissionContributeModal')

const MissionContributeModal = dynamic(loadContributeModal, { ssr: false })

type ContributeProps = {
  mission: {
    id: number
    teamId: number
    projectId: number
    metadata: Record<string, unknown>
  }
  token: Record<string, unknown>
  primaryTerminalAddress: string
  ruleset: [{ weight: string }, { reservedPercent: string }]
}

/**
 * Opens the launchpad contribution modal for the Juicebox project behind a
 * prize pool. Same form, terms checkbox, and payment path as /mission.
 */
export default function DePrizeLaunchpadContribute(props: {
  prizeTitle?: string
  prizePath: string
  jbProjectId: number
  chainId: number
  open: boolean
  onClose: () => void
  onFunded?: () => void
}) {
  const [usdInput, setUsdInput] = useState('')
  const [payload, setPayload] = useState<ContributeProps | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!props.open) {
      setPayload(null)
      setFailed(false)
      return
    }
    void loadContributeModal()
    let cancelled = false
    setFailed(false)
    const url = `/api/mission/contribute-props?projectId=${props.jbProjectId}&chainId=${props.chainId}`
    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error('Funding unavailable')
        const body: ContributeProps = await res.json()
        if (body.mission?.projectId !== props.jbProjectId) throw new Error('Prize mismatch')
        return body
      })
      .then((body) => {
        if (!cancelled) setPayload(body)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [props.open, props.jbProjectId, props.chainId, attempt])

  if (!props.open) return null

  if (!payload) {
    return (
      <Modal id="deprize-fund" setEnabled={(v) => !v && props.onClose()} title="Fund the prize">
        {failed ? (
          <div className="space-y-3 text-sm text-gray-200">
            <p role="alert">We couldn’t open the funding form for this prize.</p>
            <button
              type="button"
              className="rounded-lg border border-white/30 px-4 py-3 text-white"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Try again
            </button>
            <a
              className="ml-4 inline-block py-3 underline"
              href={`mailto:info@moondao.com?subject=${encodeURIComponent(
                `Prize sponsorship: ${props.prizeTitle || props.prizePath}`
              )}`}
            >
              Ask about sponsorship
            </a>
          </div>
        ) : (
          <p role="status" className="text-sm text-gray-300 px-1 py-2">
            Opening the prize funding form…
          </p>
        )}
      </Modal>
    )
  }

  return (
    <MissionContributeModal
      prize={{ title: props.prizeTitle, path: props.prizePath }}
      mission={payload.mission}
      token={payload.token}
      modalEnabled
      setModalEnabled={(enabled) => {
        if (!enabled) props.onClose()
      }}
      primaryTerminalAddress={payload.primaryTerminalAddress}
      paymentChain={getChainById(props.chainId)}
      compact
      ruleset={payload.ruleset as any}
      usdInput={usdInput}
      setUsdInput={setUsdInput}
      refreshTotalFunding={props.onFunded}
    />
  )
}
