import ERC20ABI from 'const/abis/ERC20.json'
import StagedXPVerifierABI from 'const/abis/StagedXPVerifier.json'
import XPVerifierABI from 'const/abis/XPVerifier.json'
import { DEFAULT_CHAIN_V5, MOONEY_ADDRESSES } from 'const/config'
import Link from 'next/link'
import React, { ComponentType, useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Chain, getContract, readContract } from 'thirdweb'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { getAccessToken, usePrivy } from '@/lib/wallet/hooks'
import { questErrorText } from '@/lib/xp/questErrorText'
import {
  getStagedQuestProgress,
  getProgressThreshold,
  type StagedQuestProgress,
} from '@/lib/xp/staged-quest-info'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './Quests.module.css'

/** What the token contract says when the reward pool can't cover a claim. */
const POOL_EMPTY = 'ERC20: transfer amount exceeds balance'

export type QuestIcon = ComponentType<{ className?: string }>

export type QuestItem = {
  verifier: any
  title: string
  description: string
  icon: QuestIcon
  link?: string
  linkText?: string
  action?: () => void
  actionText?: string
  modalButton?: React.ComponentType<any>
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" fill="none" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

type QuestProps = {
  selectedChain: Chain
  quest: QuestItem
  xpManagerContract: any
  userAddress?: `0x${string}`
  onClaimConfirmed?: () => void
}

export default function Quest({
  selectedChain,
  quest,
  userAddress,
  xpManagerContract,
  onClaimConfirmed,
}: QuestProps) {
  const { linkGithub } = usePrivy()
  const verifierContract = useContract({
    address: quest.verifier.verifierAddress,
    abi: quest.verifier.type === 'staged' ? StagedXPVerifierABI : XPVerifierABI,
    chain: selectedChain,
  })

  const [xpAmount, setXpAmount] = useState(0)

  // Staged quest state
  const [stagedProgress, setStagedProgress] = useState<StagedQuestProgress | null>(null)
  const [isLoadingStagedProgress, setIsLoadingStagedProgress] = useState(false)
  const [userMetric, setUserMetric] = useState(0)

  // For single (non-staged) quests: whether the user actually meets the
  // requirement. `null` = not yet determined (don't show a Claim button until
  // we know), `false` = not eligible, `true` = eligible. This prevents showing
  // a "Claim" button for a quest the user hasn't completed.
  const [singleQuestEligible, setSingleQuestEligible] = useState<boolean | null>(null)

  const [hasClaimed, setHasClaimed] = useState(false)
  const [isLoadingClaim, setIsLoadingClaim] = useState(false)
  const [isCheckingClaimed, setIsCheckingClaimed] = useState(true)
  const [isPollingClaim, setIsPollingClaim] = useState(false)
  const [needsGitHubLink, setNeedsGitHubLink] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // These only change the words on the page: a check that failed is not the
  // same as a quest that isn't done.
  const [progressFailed, setProgressFailed] = useState(false)
  const [claimedCheckFailed, setClaimedCheckFailed] = useState(false)
  const [isLinkingGitHub, setIsLinkingGitHub] = useState(false)
  const pollingTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Retry utility function with exponential backoff
  const retryWithBackoff = useCallback(
    async <T,>(
      fn: () => Promise<T>,
      maxRetries: number = 2,
      baseDelay: number = 500
    ): Promise<T> => {
      let lastError: Error

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          return await fn()
        } catch (error) {
          lastError = error as Error

          if (attempt === maxRetries) {
            throw lastError
          }

          // Exponential backoff with light jitter (capped so the worst case
          // stays bounded and a flaky quest can't hang the card for minutes).
          const delay = Math.min(4000, baseDelay * Math.pow(2, attempt) + Math.random() * 300)
          await new Promise((resolve) => setTimeout(resolve, delay))
        }
      }

      throw lastError!
    },
    []
  )

  // fetch wrapper that aborts after `timeoutMs` so a slow/cold serverless
  // route can't hang the card on "Loading progress..." indefinitely. A timed-
  // out attempt throws and is then retried by retryWithBackoff.
  const fetchWithTimeout = useCallback(
    async (input: string, init: RequestInit = {}, timeoutMs = 8000) => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        return await fetch(input, { ...init, signal: controller.signal })
      } finally {
        clearTimeout(timer)
      }
    },
    []
  )

  const fetchHasClaimed = useCallback(
    async (polling = false) => {
      const verifierId = quest.verifier?.verifierId
      // Guard: a 42-char `0x...` address is required. An empty / malformed
      // address makes viem throw deep in its ABI encoder with messages like
      // "Cannot read properties of undefined (reading 'buffer')".
      const isValidAddress =
        typeof userAddress === 'string' && userAddress.startsWith('0x') && userAddress.length === 42

      if (xpManagerContract && isValidAddress && verifierId !== undefined && verifierId !== null) {
        // Only show "Checking status..." if we're not already polling for confirmation
        if (!polling) {
          setIsCheckingClaimed(true)
        }

        try {
          const claimed = await readContract({
            contract: xpManagerContract,
            method: 'hasClaimedFromVerifier' as string,
            params: [userAddress, BigInt(verifierId)],
          })

          setHasClaimed(Boolean(claimed))
          setClaimedCheckFailed(false)
          if (!polling) {
            setIsCheckingClaimed(false)
          }
          return Boolean(claimed)
        } catch (err) {
          // Common causes: contract not deployed on current chain, RPC
          // returned `0x`, decode error, network blip. Treat as "not claimed"
          // so the UI stays usable instead of crashing the page.
          console.error('Error reading hasClaimedFromVerifier:', err)
          setHasClaimed(false)
          setClaimedCheckFailed(true)
          if (!polling) {
            setIsCheckingClaimed(false)
          }
          return false
        }
      } else {
        // Always clear checking status when not polling
        if (!polling) {
          setIsCheckingClaimed(false)
        }
        return false
      }
    },
    [xpManagerContract, userAddress, quest.verifier.verifierId]
  )

  // Function to fetch user metric from the quest's API endpoint with retry logic.
  // Returns both the raw metric (for progress display) and the server's
  // authoritative `eligible` flag. The proof routes apply the per-verifier
  // threshold server-side, so `eligible` — not a client-side `metric >= 1`
  // heuristic — must decide whether a Claim button is shown.
  const fetchUserMetric = useCallback(async (): Promise<{
    metric: number
    eligible: boolean | null
  }> => {
    if (!quest.verifier.route || !userAddress || !quest.verifier.metricKey) {
      return { metric: 0, eligible: false }
    }

    try {
      return await retryWithBackoff(
        async () => {
          const accessToken = await getAccessToken()
          if (!accessToken) {
            throw new Error('No access token available')
          }

          const response = await fetchWithTimeout(
            `${quest.verifier.route}?user=${userAddress}&accessToken=${accessToken}`,
            {
              method: 'GET',
              headers: {
                'Content-Type': 'application/json',
              },
            }
          )

          if (!response.ok) {
            throw new Error(`Failed to fetch user metric: ${response.statusText}`)
          }

          const data = await response.json()

          if (data.error) {
            console.log('Error fetching user metric:', data.error)

            // Check if this is a GitHub linking error
            if (data.error.includes('No GitHub account linked')) {
              console.log('Setting GitHub linking error:', data.error)
              setNeedsGitHubLink(true)
              setError(data.error) // Set the error so getErrorButton can use it
            } else {
              console.log('Setting other error:', data.error)
              setNeedsGitHubLink(false)
              setError(data.error) // Set other errors as well
            }

            return { metric: 0, eligible: false }
          }

          // Extract the metric using the configured metricKey
          const metricValue = data[quest.verifier.metricKey]

          let metric = 0
          if (typeof metricValue === 'string') {
            metric = parseInt(metricValue) || 0
          } else if (typeof metricValue === 'number') {
            metric = metricValue
          } else if (typeof metricValue === 'boolean') {
            metric = metricValue ? 1 : 0
          }

          // `null` when the route doesn't report eligibility (callers fall
          // back to the metric threshold in that case).
          const eligible = typeof data.eligible === 'boolean' ? data.eligible : null

          setProgressFailed(false)
          return { metric, eligible }
        },
        3,
        1000
      ) // 3 retries with 1 second base delay
    } catch (error) {
      console.error('Error fetching user metric after retries:', error)
      setProgressFailed(true)
      return { metric: 0, eligible: false }
    }
  }, [
    quest.verifier.route,
    quest.verifier.metricKey,
    userAddress,
    retryWithBackoff,
    fetchWithTimeout,
  ])

  // Refreshes a single (non-staged) quest's progress + claim eligibility from
  // the server. Used on mount and after error-recovery actions (e.g. linking
  // GitHub) so the Claim button always reflects the server's answer.
  const refreshSingleQuestEligibility = useCallback(async () => {
    const { metric, eligible } = await fetchUserMetric()
    setUserMetric(metric)
    setSingleQuestEligible(eligible ?? metric >= 1)
  }, [fetchUserMetric])

  // Goes back to "Checking…" first, as the first load does.
  function retrySingleQuest() {
    setProgressFailed(false)
    setSingleQuestEligible(null)
    refreshSingleQuestEligibility()
  }

  // Simplified staged progress fetching with retry logic
  const fetchStagedProgress = useCallback(async () => {
    if (quest.verifier.type !== 'staged' || !verifierContract || !userAddress) return

    setIsLoadingStagedProgress(true)
    try {
      // Get user metric from quest's backend/oracle with retry
      const { metric } = await fetchUserMetric()
      setUserMetric(metric)

      // Get progress with real user metric, also with retry
      const progress = await retryWithBackoff(
        async () => {
          return await getStagedQuestProgress(verifierContract, userAddress, metric)
        },
        3,
        1000
      )

      setStagedProgress(progress)
    } catch (error) {
      console.error('Error fetching staged progress after retries:', error)
    } finally {
      setIsLoadingStagedProgress(false)
    }
  }, [verifierContract, userAddress, quest.verifier.type, fetchUserMetric, retryWithBackoff])

  // Define pollForClaimConfirmation after fetchStagedProgress
  const pollForClaimConfirmation = useCallback(async () => {
    if (isPollingClaim) return // Prevent multiple polling instances

    // Clear any existing timeout
    if (pollingTimeoutRef.current) {
      clearTimeout(pollingTimeoutRef.current)
    }

    // Clear checking status before starting polling
    setIsCheckingClaimed(false)
    setIsPollingClaim(true)
    const maxAttempts = 60 // Poll for up to 60 attempts (increased for blockchain delays)
    let attempts = 0

    const poll = async () => {
      try {
        const claimed = await fetchHasClaimed(true)
        if (claimed) {
          setIsPollingClaim(false)
          pollingTimeoutRef.current = null
          toast.success('Claim confirmed.', {
            duration: 3000,
            style: toastStyle,
          })

          // Refresh staged quest data for staged quests
          if (quest.verifier.type === 'staged') {
            await fetchStagedProgress()
          }

          // Notify parent component to refresh user data
          if (onClaimConfirmed) {
            onClaimConfirmed()
          }
          return
        }

        attempts++
        if (attempts < maxAttempts) {
          // Use longer intervals for better blockchain state consistency
          const delay = attempts < 5 ? 2000 + attempts * 1000 : 2000
          pollingTimeoutRef.current = setTimeout(poll, delay)
        } else {
          setIsPollingClaim(false)
          pollingTimeoutRef.current = null
          console.error(`Polling timed out after ${maxAttempts} attempts`)

          // Final check with a fresh contract read to be sure
          try {
            const finalCheck = await fetchHasClaimed(true)
            if (finalCheck) {
              toast.success('Claim confirmed.', {
                duration: 3000,
                style: toastStyle,
              })
              if (quest.verifier.type === 'staged') {
                await fetchStagedProgress()
              }
              if (onClaimConfirmed) {
                onClaimConfirmed()
              }
              return
            }
          } catch (finalError) {
            console.error('Final check failed:', finalError)
          }

          toast.error(
            "We couldn't confirm your claim yet. It may still have gone through. Refresh the page to check.",
            {
              duration: 8000,
              style: toastStyle,
            }
          )
        }
      } catch (error) {
        console.error('Error polling for claim confirmation:', error)
        setIsPollingClaim(false)
        pollingTimeoutRef.current = null
        toast.error("We couldn't check your claim. Refresh the page and try again.", {
          duration: 5000,
          style: toastStyle,
        })
      }
    }

    // Start polling after initial delay - give blockchain more time
    pollingTimeoutRef.current = setTimeout(poll, 3000) // Start checking after 3 seconds
  }, [fetchHasClaimed, isPollingClaim, onClaimConfirmed, quest.verifier.type, fetchStagedProgress])

  const claimQuest = useCallback(async () => {
    if (!quest.verifier.route || !userAddress) return
    setIsLoadingClaim(true)
    setError(null) // Clear any previous errors when starting a new claim
    try {
      const defaultChainSlug = getChainSlug(DEFAULT_CHAIN_V5)
      const mooneyContract = getContract({
        address: MOONEY_ADDRESSES[defaultChainSlug],
        chain: DEFAULT_CHAIN_V5,
        client: client,
        abi: ERC20ABI as any,
      })

      const xpManagerMooneyBalance = await readContract({
        contract: mooneyContract,
        method: 'balanceOf' as string,
        params: [xpManagerContract.address],
      })

      // For staged quests xpAmount stays 0 (set by xpPerClaim, not used for staged).
      // Use the actual claimable XP from staged progress so the check isn't a no-op.
      const isQuestStaged = quest.verifier.type === 'staged'
      const balanceCheckAmount = isQuestStaged ? stagedProgress?.totalClaimableXP ?? 0 : xpAmount

      if (+xpManagerMooneyBalance.toString() / 1e18 < balanceCheckAmount) {
        return toast.error(questErrorText(POOL_EMPTY), {
          duration: 5000,
          style: toastStyle,
        })
      }

      const accessToken = await getAccessToken()
      const response = await fetch(quest.verifier.route, {
        method: 'POST',
        body: JSON.stringify({ user: userAddress, accessToken }),
      })

      // Parse the body first: the API returns its real failure reason in
      // `{ error }` even on non-2xx responses. Throwing on `!response.ok`
      // before reading the body collapses every server error into a useless
      // "HTTP 500:" message and hides the actual cause.
      let data: any = null
      try {
        data = await response.json()
      } catch {
        // Non-JSON body (e.g. gateway/proxy error page)
      }

      if (!response.ok) {
        const serverError = data?.error || `HTTP ${response.status}: ${response.statusText}`
        throw new Error(serverError)
      }

      const { eligible, error, txHash } = data || {}

      // Check if this is a GitHub linking error
      if (error && error.includes('No GitHub account linked')) {
        setNeedsGitHubLink(true)
        setError(error) // Set the error so getErrorButton can use it
        toast.error(questErrorText(error), {
          duration: 5000,
          style: toastStyle,
        })
        return
      }

      if (eligible) {
        if (txHash) {
          console.log('Quest claim successful, txHash:', txHash)
          setError(null) // Clear any previous errors
          toast.success('Claim sent. Waiting for it to confirm.', {
            duration: 3000,
            style: toastStyle,
          })
          pollForClaimConfirmation()
        } else {
          console.warn('Quest claim was eligible but no transaction hash returned')
          toast.error("We couldn't confirm your claim. Refresh the page to check.", {
            style: toastStyle,
          })
        }
      } else {
        if (error) {
          console.error('Quest claim error:', error)

          // Handle specific ERC20 balance error
          if (error.includes(POOL_EMPTY)) {
            setError(error) // Store the error for UI display
            toast.error(questErrorText(POOL_EMPTY), {
              duration: 5000,
              style: toastStyle,
            })
            // Set a flag to show helpful guidance
            setNeedsGitHubLink(false) // Reset this flag
          } else {
            setError(error) // Store the error for UI display
            toast.error(questErrorText(error), {
              duration: 3000,
              style: toastStyle,
            })
          }
        } else {
          toast.error("This quest isn't done yet. Finish it, then claim.", {
            duration: 3000,
            style: toastStyle,
          })
        }
      }
    } catch (error) {
      console.error('Quest claim error:', error)

      // Handle specific ERC20 balance error in catch block as well
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      if (errorMessage.includes(POOL_EMPTY)) {
        setError(errorMessage) // Store the error for UI display
        toast.error(questErrorText(errorMessage), {
          duration: 5000,
          style: toastStyle,
        })
      } else {
        setError(errorMessage) // Store the error for UI display
        toast.error(questErrorText(errorMessage), {
          duration: 3000,
          style: toastStyle,
        })
      }
    } finally {
      setIsLoadingClaim(false)
    }
  }, [quest.verifier, userAddress, pollForClaimConfirmation, stagedProgress, xpAmount])

  useEffect(() => {
    async function fetchXpAmount() {
      try {
        if (quest.verifier.type === 'staged') {
          // For staged quests, show total claimable XP instead of fixed amount
          await fetchStagedProgress()
          return
        }

        if (quest.verifier.xpPerClaim) {
          setXpAmount(quest.verifier.xpPerClaim)
          return
        }

        if (verifierContract && userAddress) {
          const xpAmount = await readContract({
            contract: verifierContract,
            method: 'xpPerClaim' as string,
            params: [],
          })
          setXpAmount(Number(xpAmount))
        }
      } catch (err) {
        console.error('Error fetching XP amount:', err)
        setXpAmount(0)
      }
    }

    fetchXpAmount()
  }, [
    verifierContract,
    userAddress,
    quest.verifier.xpPerClaim,
    quest.verifier.type,
    fetchStagedProgress,
  ])

  useEffect(() => {
    let cancelled = false

    fetchHasClaimed()
    // Only clear errors on quest change, not on every mount
    if (quest.verifier.verifierId !== undefined) {
      setError(null)
    }

    // For single (non-staged) quests, fetch the server's eligibility verdict.
    // This both surfaces GitHub-linking errors AND hides the Claim button
    // until the verifier confirms the user actually meets the requirement.
    if (quest.verifier.type !== 'staged') {
      // Reset to null immediately so any stale Claim button disappears while
      // the new fetch is in flight (e.g. when userAddress or quest changes).
      setSingleQuestEligible(null)
      fetchUserMetric()
        .then(({ metric, eligible }) => {
          // A response for a previous address/quest must never set state for
          // the current one (out-of-order resolution after a wallet switch).
          if (cancelled) return
          setUserMetric(metric)
          setSingleQuestEligible(eligible ?? metric >= 1)
        })
        .catch(console.error)
    }

    return () => {
      cancelled = true
    }
  }, [
    fetchHasClaimed,
    quest.verifier.verifierId,
    quest.verifier.type,
    quest.verifier.errorButtons,
    fetchUserMetric,
  ])

  // Cleanup polling timeout on unmount
  useEffect(() => {
    return () => {
      if (pollingTimeoutRef.current) {
        clearTimeout(pollingTimeoutRef.current)
        pollingTimeoutRef.current = null
      }
    }
  }, [])

  // Bounded auto-retry for staged quests: if a fetch finished but produced no
  // progress (transient network/RPC hiccup), quietly retry a few times with a
  // short backoff instead of leaving the card stuck until a manual refresh.
  const autoRetryCountRef = useRef(0)
  useEffect(() => {
    if (quest.verifier.type !== 'staged') return
    if (!userAddress || !verifierContract) return
    if (stagedProgress || isLoadingStagedProgress) {
      // Got data (or a fetch is in flight) — reset the counter for next time.
      if (stagedProgress) autoRetryCountRef.current = 0
      return
    }
    if (autoRetryCountRef.current >= 3) return

    const attempt = autoRetryCountRef.current
    autoRetryCountRef.current += 1
    const delay = 1500 * (attempt + 1)
    const timer = setTimeout(() => {
      fetchStagedProgress()
    }, delay)
    return () => clearTimeout(timer)
  }, [
    quest.verifier.type,
    userAddress,
    verifierContract,
    stagedProgress,
    isLoadingStagedProgress,
    fetchStagedProgress,
  ])

  const isCompleted: boolean =
    quest.verifier.type === 'staged'
      ? Boolean(
          stagedProgress?.currentUserMetric &&
            stagedProgress?.currentUserMetric >=
              stagedProgress?.stages[stagedProgress.stages.length - 1]?.threshold &&
            stagedProgress?.totalClaimableXP === 0
        )
      : Boolean(hasClaimed)

  const getErrorButton = useCallback(
    (errorMessage: string) => {
      if (!quest.verifier.errorButtons) return null

      // Find the first error button that matches the error message
      const errorButtonConfig = Object.entries(quest.verifier.errorButtons).find(
        ([errorPattern]) => {
          return errorMessage.includes(errorPattern)
        }
      )

      if (!errorButtonConfig) return null

      const config: any = errorButtonConfig[1]

      const buttonClasses = config.type === 'github_link' ? home.button : form.small

      switch (config.type) {
        case 'github_link':
          return (
            <button
              type="button"
              onClick={async () => {
                setIsLinkingGitHub(true)
                try {
                  await linkGithub()
                  // Privy may take a moment to propagate the new GitHub link
                  // server-side. Retry the eligibility check with backoff so
                  // the quest card reflects the linked account without requiring
                  // a manual page refresh.
                  toast.success('Checking your GitHub account. This can take a minute.', {
                    style: toastStyle,
                    duration: 3000,
                  })
                  const maxAttempts = 5
                  for (let attempt = 0; attempt < maxAttempts; attempt++) {
                    const delay = 1500 * Math.pow(2, attempt) // 1.5s, 3s, 6s, 12s, 24s
                    await new Promise((resolve) => setTimeout(resolve, delay))

                    const { metric, eligible } = await fetchUserMetric()
                    if (eligible || metric >= 1) {
                      setUserMetric(metric)
                      setSingleQuestEligible(eligible ?? metric >= 1)
                      setNeedsGitHubLink(false)
                      setError(null)
                      if (quest.verifier.type === 'staged') {
                        await fetchStagedProgress()
                      }
                      break
                    }

                    // On the last attempt, do a final refresh regardless
                    if (attempt === maxAttempts - 1) {
                      if (quest.verifier.type === 'staged') {
                        await fetchStagedProgress()
                      } else {
                        await refreshSingleQuestEligibility()
                      }
                      setNeedsGitHubLink(false)
                      setError(null)
                    }
                  }
                } catch (error) {
                  console.error('Error linking GitHub:', error)
                  toast.error("Your GitHub account wasn't linked. Try again.", {
                    style: toastStyle,
                  })
                } finally {
                  setIsLinkingGitHub(false)
                }
              }}
              disabled={isLinkingGitHub}
              className={buttonClasses}
            >
              {isLinkingGitHub ? 'Checking…' : config.text}
            </button>
          )

        case 'retry':
          return (
            <button
              type="button"
              onClick={() => {
                setError(null) // Clear error before retry
                claimQuest()
              }}
              className={buttonClasses}
            >
              {config.text}
            </button>
          )

        case 'refresh':
          return (
            <button
              type="button"
              onClick={() => {
                setError(null) // Clear error before refresh
                if (quest.verifier.type === 'staged') {
                  fetchStagedProgress()
                } else {
                  refreshSingleQuestEligibility()
                }
                fetchHasClaimed()
              }}
              className={buttonClasses}
            >
              {config.text}
            </button>
          )

        case 'external_link':
          return (
            <a
              href={config.url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses}
            >
              {config.text}
            </a>
          )

        case 'custom_action':
          return (
            <button
              type="button"
              onClick={() => {
                if (config.onClick) {
                  config.onClick(errorMessage)
                }
              }}
              className={buttonClasses}
            >
              {config.text}
            </button>
          )

        default:
          return (
            <button
              type="button"
              onClick={() => {
                // Default action
                console.log('Default error button clicked')
              }}
              className={buttonClasses}
            >
              {config.text}
            </button>
          )
      }
    },
    [
      quest.verifier.errorButtons,
      isLinkingGitHub,
      linkGithub,
      quest.verifier.type,
      fetchStagedProgress,
      refreshSingleQuestEligibility,
      claimQuest,
      fetchHasClaimed,
    ]
  )

  const ModalButton = quest?.modalButton || null

  // ---- What to show, worked out the same way for every quest type ----
  const isStaged = quest.verifier.type === 'staged'
  const metricFmt = quest.verifier.metricFormatting

  // A staged quest shows the next stage's reward, a single quest its only one.
  const rewardAmount = isStaged
    ? stagedProgress?.nextStageXP ??
      Number(stagedProgress?.stages?.[stagedProgress.stages.length - 1]?.xpAmount ?? 0)
    : xpAmount

  // Amount currently claimable.
  const claimAmount = isStaged ? stagedProgress?.totalClaimableXP ?? 0 : xpAmount

  // Only show "Claim" when the user genuinely has something to claim:
  //  - staged: the contract reports claimable XP from thresholds they crossed
  //  - single: they actually meet the requirement (metric >= 1)
  const canClaim =
    !isCompleted &&
    !needsGitHubLink &&
    (isStaged ? (stagedProgress?.totalClaimableXP ?? 0) > 0 : singleQuestEligible === true)

  // `getProgressThreshold` targets the completed but unclaimed stage, so the bar
  // shows 5 of 5 until the user claims, then moves on to 5 of 10.
  const hasClaimableStage = isStaged && (stagedProgress?.totalClaimableXP ?? 0) > 0
  const stageTarget = isStaged ? Number(getProgressThreshold(stagedProgress)) : 1
  const stageMetric = hasClaimableStage
    ? Math.min(Number(userMetric), stageTarget)
    : Number(userMetric)
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((stageMetric / Math.max(1, stageTarget)) * 100))
  )
  const amount = (n: number) => (metricFmt ? metricFmt(n) : n.toLocaleString('en-US'))
  const loadFailed =
    !error &&
    !canClaim &&
    (isStaged ? !isLoadingStagedProgress && (!stagedProgress || progressFailed) : progressFailed)

  const progress = isCompleted ? (
    <p className={styles.done}>
      <CheckIcon /> Done and claimed
    </p>
  ) : needsGitHubLink ? (
    <p>Link your GitHub account so we can check this quest.</p>
  ) : loadFailed ? (
    <p>
      We couldn&apos;t load your progress.{' '}
      <button
        type="button"
        className={styles.retry}
        onClick={() => (isStaged ? fetchStagedProgress() : retrySingleQuest())}
      >
        Try again
      </button>
    </p>
  ) : isStaged ? (
    !stagedProgress || (progressFailed && !canClaim) ? (
      <p role="status">Loading your progress…</p>
    ) : (
      <>
        <p>
          {amount(stageMetric)} of {amount(stageTarget)}
        </p>
        <div className={styles.track} aria-hidden="true">
          <div style={{ width: `${progressPct}%` }} />
        </div>
      </>
    )
  ) : singleQuestEligible === null ? (
    <p role="status">Checking…</p>
  ) : (
    <p>{singleQuestEligible ? 'Done, ready to claim' : 'Not done yet'}</p>
  )

  return (
    <li className={styles.quest}>
      <div>
        <h2 className={styles.name}>{quest.title}</h2>
        <p className={styles.description}>{quest.description}</p>
      </div>

      <div className={styles.progress}>
        {progress}
        {!isCompleted && !canClaim && rewardAmount > 0 && (
          <p className={styles.reward}>Earns {rewardAmount.toLocaleString('en-US')} MOONEY</p>
        )}
      </div>

      <div className={styles.actions}>
        {isPollingClaim ? (
          <>
            <p role="status">Confirming your claim…</p>
            <button
              type="button"
              onClick={async () => {
                const claimed = await fetchHasClaimed(false)
                if (claimed) {
                  setIsPollingClaim(false)
                  if (pollingTimeoutRef.current) {
                    clearTimeout(pollingTimeoutRef.current)
                    pollingTimeoutRef.current = null
                  }
                  toast.success('Claim confirmed.', {
                    duration: 3000,
                    style: toastStyle,
                  })
                  if (isStaged) await fetchStagedProgress()
                  if (onClaimConfirmed) onClaimConfirmed()
                }
              }}
              className={form.small}
            >
              Check now
            </button>
          </>
        ) : isCheckingClaimed ? (
          <p role="status">Checking your claims…</p>
        ) : isCompleted ? null : (
          <>
            {canClaim && (
              <PrivyWeb3Button
                label={`Claim ${claimAmount.toLocaleString('en-US')} MOONEY`}
                loadingLabel="Claiming"
                action={async () => {
                  await claimQuest()
                }}
                isDisabled={isLoadingClaim}
                requiredChain={DEFAULT_CHAIN_V5}
              />
            )}

            {/* Error-driven action (e.g. link GitHub) */}
            {getErrorButton(error || '')}

            {quest.action && quest.actionText && !needsGitHubLink && (
              <button type="button" onClick={quest.action} className={form.small}>
                {quest.actionText}
              </button>
            )}

            {quest.link &&
              quest.linkText &&
              !needsGitHubLink &&
              (quest.link.startsWith('/') ? (
                <Link href={quest.link} className={form.small}>
                  {quest.linkText}
                </Link>
              ) : (
                <a
                  href={quest.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={form.small}
                >
                  {quest.linkText}
                </a>
              ))}

            {/* Opens a pop-up (e.g. referral) */}
            {ModalButton && <ModalButton className={form.small} />}
          </>
        )}
      </div>

      {!isCompleted && !isCheckingClaimed && !isPollingClaim && claimedCheckFailed && (
        <p className={styles.note}>
          We couldn&apos;t check if you already claimed this.{' '}
          <button type="button" className={styles.retry} onClick={() => fetchHasClaimed()}>
            Check again
          </button>
        </p>
      )}
      {!isCompleted && error && !needsGitHubLink && (
        <p className={styles.problem} role="alert">
          {questErrorText(error)}
        </p>
      )}
    </li>
  )
}
