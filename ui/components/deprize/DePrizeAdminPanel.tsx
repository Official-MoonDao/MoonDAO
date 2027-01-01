import ConditionalTokensABI from 'const/abis/ConditionalTokens.json'
import DePrizeFeeRouterABI from 'const/abis/DePrizeFeeRouter.json'
import DePrizeRegistryABI from 'const/abis/DePrizeRegistry.json'
import LMSRWithTWAP from 'const/abis/LMSRWithTWAP.json'
import {
  CONDITIONAL_TOKEN_ADDRESSES,
  DEPRIZE_FEE_ROUTER_ADDRESSES,
  DEPRIZE_REGISTRY_ADDRESSES,
  JBV5_TERMINAL_ADDRESS,
} from 'const/config'
import { ethers } from 'ethers'
import { type ButtonHTMLAttributes, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { getContract, prepareContractCall, type Chain } from 'thirdweb'
import {
  OPEN_FIELD_TEAM_ID,
  getDePrizeQuestionId,
  getDePrizeRaceBinding,
} from '@/lib/deprize/competitions'
import {
  buildSupersededPayouts,
  DePrizeState,
  isTerminalState,
  MarketStage,
  UNIT,
} from '@/lib/deprize/constants'
import { fmtEthWithUsd } from '@/lib/deprize/format'
import { JB_PROJECTS_ADDRESS, allowanceOfParams } from '@/lib/deprize/juiceboxPayout'
import { outcomeWinnerNameAt } from '@/lib/deprize/outcomeName'
import { rpcRead } from '@/lib/deprize/read'
import { encodeContractCall, isAddressInList, safeTransactionUrl } from '@/lib/deprize/safeProposal'
import { sendDePrizeTx } from '@/lib/deprize/tx'
import { useDePrizeChainGuard } from '@/lib/deprize/useDePrizeChainGuard'
import { useDePrizePrizePool } from '@/lib/deprize/useDePrizePrizePool'
import { walletErrorMessage } from '@/lib/deprize/walletError'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import useSafe from '@/lib/safe/useSafe'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import tools from '@/components/admin/AdminTools.module.css'
import form from '@/components/layout/Form.module.css'

const SEE_CONSOLE = 'The full error is in the browser console.'

/** `main` is the step to take next. `danger` can't be taken back. */
function Action({
  tone,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'main' | 'danger' }) {
  return <button type="button" className={`${form.small} ${tone ? tools[tone] : ''}`} {...props} />
}

type DePrizeAdminPanelProps = {
  deprizeId: number
  chain: Chain
  account: any
  state: DePrizeState
  teamIds: bigint[]
  cancellationPending: boolean
  marketAddress: string | undefined
  numOutcomes: number
  stage: number | undefined
  resolved: boolean
  marketFeesWei: bigint | undefined
  jbProjectId?: bigint
  onDone: () => void
}

export default function DePrizeAdminPanel({
  deprizeId,
  chain,
  account,
  state,
  teamIds,
  cancellationPending,
  marketAddress,
  numOutcomes,
  stage,
  resolved,
  marketFeesWei,
  jbProjectId,
  onDone,
}: DePrizeAdminPanelProps) {
  const userAddress = account?.address
  const chainSlug = getChainSlug(chain)
  const registryAddress = DEPRIZE_REGISTRY_ADDRESSES[chainSlug] ?? ''
  const ctfAddress = CONDITIONAL_TOKEN_ADDRESSES[chainSlug] ?? ''
  const feeRouterAddress = DEPRIZE_FEE_ROUTER_ADDRESSES[chainSlug] ?? ''
  const seededQuestionId = getDePrizeQuestionId(chainSlug, deprizeId) ?? ''

  const [busy, setBusy] = useState(false)
  const { wrongNetwork, chainLabel, switching, switchToChain, blockedByNetwork } =
    useDePrizeChainGuard(chain)
  const { ethPrice } = useETHPrice(1, 'ETH_TO_USD')
  const [isRegistryOwner, setIsRegistryOwner] = useState(false)
  const [routerOwned, setRouterOwned] = useState(false)
  const [isMarketController, setIsMarketController] = useState(false)
  const [isOracle, setIsOracle] = useState(false)
  const [operatorSafe, setOperatorSafe] = useState('')
  const [pendingRegistryOwner, setPendingRegistryOwner] = useState('')
  const [proposalUrl, setProposalUrl] = useState('')
  const [projectOwner, setProjectOwner] = useState('')
  const [prizeRecipient, setPrizeRecipient] = useState('')
  const [prizeAmountEth, setPrizeAmountEth] = useState('')
  const { queueSafeTx } = useSafe(operatorSafe, chain)
  const prizePool = useDePrizePrizePool(
    jbProjectId && jbProjectId > 0n ? Number(jbProjectId) : undefined,
    chain.id
  )
  // Sticky so editing the questionId away from a match doesn't unmount the
  // panel (and lose the input) before the user can correct it.
  const [oracleUnlocked, setOracleUnlocked] = useState(false)
  const [winnerTeamId, setWinnerTeamId] = useState<string>('')
  const [providerAddress, setProviderAddress] = useState('')
  const [questionId, setQuestionId] = useState(seededQuestionId)
  // SUPERSEDED lineage resolve: optional real entity (when tip settled via
  // field sentinel) + this generation's Open Field team id.
  const [winningEntityTeamId, setWinningEntityTeamId] = useState('')
  const raceBinding = getDePrizeRaceBinding(chainSlug, deprizeId)
  const defaultOpenField =
    raceBinding?.outcomes.find((o) => o.field)?.teamId ??
    (teamIds.some((id) => id === BigInt(OPEN_FIELD_TEAM_ID)) ? OPEN_FIELD_TEAM_ID : 0)
  const seededOpenFieldTeamId = defaultOpenField > 0 ? String(defaultOpenField) : ''
  const [openFieldTeamId, setOpenFieldTeamId] = useState(seededOpenFieldTeamId)

  // Re-seed editable resolve fields when navigating between DePrizes.
  useEffect(() => {
    setQuestionId(seededQuestionId)
    setOracleUnlocked(false)
    setWinningEntityTeamId('')
    setOpenFieldTeamId(seededOpenFieldTeamId)
  }, [seededQuestionId, seededOpenFieldTeamId, marketAddress, userAddress])

  useEffect(() => {
    if (isOracle) setOracleUnlocked(true)
  }, [isOracle])

  const registry = useMemo(
    () =>
      registryAddress
        ? getContract({ client, chain, address: registryAddress, abi: DePrizeRegistryABI as any })
        : undefined,
    [chain, registryAddress]
  )
  const lmsr = useMemo(
    () =>
      marketAddress
        ? getContract({ client, chain, address: marketAddress, abi: LMSRWithTWAP.abi as any })
        : undefined,
    [chain, marketAddress]
  )
  const ctf = useMemo(
    () =>
      ctfAddress
        ? getContract({ client, chain, address: ctfAddress, abi: ConditionalTokensABI as any })
        : undefined,
    [chain, ctfAddress]
  )
  const feeRouter = useMemo(
    () =>
      feeRouterAddress
        ? getContract({
            client,
            chain,
            address: feeRouterAddress,
            abi: DePrizeFeeRouterABI as any,
          })
        : undefined,
    [chain, feeRouterAddress]
  )

  // Registry owner — gates lifecycle controls.
  useEffect(() => {
    if (!registry || !userAddress) {
      setIsRegistryOwner(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const owner = await rpcRead<string>({
          contract: registry,
          method: 'owner' as string,
          params: [],
        })
        if (!cancelled) setIsRegistryOwner(owner.toLowerCase() === userAddress.toLowerCase())
      } catch {
        if (!cancelled) setIsRegistryOwner(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [registry, userAddress])

  // Market controller — FeeRouter owner when the router owns the LMSR, else
  // the LMSR owner directly. Also records whether calls must go through the
  // router passthroughs.
  useEffect(() => {
    if (!lmsr || !userAddress) {
      setRouterOwned(false)
      setIsMarketController(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const lmsrOwner = await rpcRead<string>({
          contract: lmsr,
          method: 'owner' as string,
          params: [],
        })
        const viaRouter =
          !!feeRouterAddress && lmsrOwner.toLowerCase() === feeRouterAddress.toLowerCase()
        if (cancelled) return
        setRouterOwned(viaRouter)
        if (viaRouter && feeRouter) {
          const routerOwner = await rpcRead<string>({
            contract: feeRouter,
            method: 'owner' as string,
            params: [],
          })
          if (!cancelled)
            setIsMarketController(routerOwner.toLowerCase() === userAddress.toLowerCase())
        } else {
          setIsMarketController(lmsrOwner.toLowerCase() === userAddress.toLowerCase())
        }
      } catch {
        if (!cancelled) {
          setRouterOwned(false)
          setIsMarketController(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [lmsr, feeRouter, feeRouterAddress, userAddress])

  // Oracle — derived: keccak(user, questionId, numOutcomes) must equal the
  // market's conditionId. Re-runs when the editable questionId changes so an
  // oracle whose id isn't in the registry can paste it and unlock the section.
  useEffect(() => {
    if (!ctf || !lmsr || !userAddress || !questionId || numOutcomes <= 0) {
      setIsOracle(false)
      return
    }
    if (!/^0x[0-9a-fA-F]{64}$/.test(questionId)) {
      setIsOracle(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const marketConditionId = await rpcRead<string>({
          contract: lmsr,
          method: 'conditionIds' as string,
          params: [0n],
        })
        const candidates = [userAddress, operatorSafe].filter(Boolean)
        for (const who of candidates) {
          const computed = await rpcRead<string>({
            contract: ctf,
            method: 'getConditionId' as string,
            params: [who, questionId, BigInt(numOutcomes)],
          })
          if (computed.toLowerCase() === marketConditionId.toLowerCase()) {
            if (!cancelled) setIsOracle(true)
            return
          }
        }
        if (!cancelled) setIsOracle(false)
      } catch {
        if (!cancelled) setIsOracle(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ctf, lmsr, operatorSafe, userAddress, questionId, numOutcomes])

  // A signer of the Safe that owns the market (or is the pending registry
  // owner) can propose the same calls. The connected wallet is not the Safe,
  // so those calls cannot be sent directly.
  useEffect(() => {
    if (!userAddress) {
      setOperatorSafe('')
      setPendingRegistryOwner('')
      return
    }
    let cancelled = false
    const ownersAbi = [
      {
        type: 'function',
        name: 'getOwners',
        stateMutability: 'view',
        inputs: [],
        outputs: [{ name: '', type: 'address[]' }],
      },
    ] as const
    const ownableAbi = [
      {
        type: 'function',
        name: 'owner',
        stateMutability: 'view',
        inputs: [],
        outputs: [{ name: '', type: 'address' }],
      },
      {
        type: 'function',
        name: 'pendingOwner',
        stateMutability: 'view',
        inputs: [],
        outputs: [{ name: '', type: 'address' }],
      },
    ] as const
    const readOwners = async (address: string) => {
      const contract = getContract({ client, chain, address, abi: ownersAbi as any })
      return rpcRead<string[]>({ contract, method: 'getOwners' as string, params: [] })
    }
    ;(async () => {
      const candidates: string[] = []
      try {
        if (lmsr) {
          const lmsrOwner = await rpcRead<string>({
            contract: lmsr,
            method: 'owner' as string,
            params: [],
          })
          if (lmsrOwner) candidates.push(lmsrOwner)
        }
        if (registry) {
          const owner = await rpcRead<string>({
            contract: registry,
            method: 'owner' as string,
            params: [],
          })
          if (owner) candidates.push(owner)
          const ownable = getContract({
            client,
            chain,
            address: registry.address,
            abi: ownableAbi as any,
          })
          const pending = await rpcRead<string>({
            contract: ownable,
            method: 'pendingOwner' as string,
            params: [],
          }).catch(() => '')
          if (!cancelled) setPendingRegistryOwner(pending || '')
          if (pending) candidates.push(pending)
        }
      } catch {
        if (!cancelled) setOperatorSafe('')
        return
      }
      const seen = new Set<string>()
      for (const candidate of candidates) {
        const key = candidate.toLowerCase()
        if (!candidate || seen.has(key)) continue
        seen.add(key)
        try {
          const owners = await readOwners(candidate)
          if (isAddressInList(userAddress, owners || [])) {
            if (!cancelled) setOperatorSafe(candidate)
            return
          }
        } catch {
          /* not a Safe */
        }
      }
      if (!cancelled) setOperatorSafe('')
    })()
    return () => {
      cancelled = true
    }
  }, [chain, lmsr, registry, userAddress])

  useEffect(() => {
    if (!jbProjectId || jbProjectId <= 0n) {
      setProjectOwner('')
      return
    }
    let cancelled = false
    const projects = getContract({
      client,
      chain,
      address: JB_PROJECTS_ADDRESS,
      abi: [
        {
          type: 'function',
          name: 'ownerOf',
          stateMutability: 'view',
          inputs: [{ name: 'tokenId', type: 'uint256' }],
          outputs: [{ name: '', type: 'address' }],
        },
      ] as any,
    })
    rpcRead<string>({
      contract: projects,
      method: 'ownerOf' as string,
      params: [jbProjectId],
    })
      .then((owner) => {
        if (!cancelled) setProjectOwner(owner || '')
      })
      .catch(() => {
        if (!cancelled) setProjectOwner('')
      })
    return () => {
      cancelled = true
    }
  }, [chain, jbProjectId])

  const isSafeSigner = Boolean(operatorSafe)
  // Market unwind is visible to the controller; oracle also needs pause/close
  // before resolving, so show it to either role. A Safe signer proposes
  // instead of sending. Sweep is permissionless when router-owned.
  const canSeeMarket = isMarketController || isOracle || oracleUnlocked || isSafeSigner
  if (!userAddress || (!isRegistryOwner && !canSeeMarket)) return null

  // Generic write helper with a toast lifecycle.
  const proposeToSafe = async (contract: any, method: string, params: any[]) => {
    const data = encodeContractCall(contract.abi as any, method, params)
    const safeTxHash = await queueSafeTx({
      to: contract.address,
      value: '0',
      data,
      operation: 0,
    })
    const url = safeTransactionUrl(chain.id, operatorSafe, safeTxHash)
    setProposalUrl(url)
    toast.success(
      'Proposed to the Safe. Nothing changes until enough signers confirm, so send them the link.',
      { style: toastStyle, duration: 8000 }
    )
  }

  const run = async (contract: any, method: string, params: any[], doneMsg: string) => {
    if (!account || !contract) return
    if (blockedByNetwork()) return
    setBusy(true)
    try {
      if (isSafeSigner) {
        await proposeToSafe(contract, method, params)
      } else {
        await sendDePrizeTx(
          account,
          prepareContractCall({ contract, method: method as string, params })
        )
        toast.success(doneMsg, { style: toastStyle })
        onDone()
      }
    } catch (err: any) {
      console.error(`[deprize-admin] ${method} failed`, err)
      toast.error(walletErrorMessage(err, `${method} failed. ${SEE_CONSOLE}`), {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  const safeOwnsProject =
    isSafeSigner && !!projectOwner && projectOwner.toLowerCase() === operatorSafe.toLowerCase()
  const userOwnsProject =
    !!userAddress && !!projectOwner && userAddress.toLowerCase() === projectOwner.toLowerCase()
  const canSendPrize = safeOwnsProject || userOwnsProject

  const sendPrize = async () => {
    if (!jbProjectId || jbProjectId <= 0n || !canSendPrize) return
    if (blockedByNetwork()) return
    if (!/^0x[0-9a-fA-F]{40}$/.test(prizeRecipient)) {
      toast.error('Enter the winner’s address: 0x and 40 characters.', { style: toastStyle })
      return
    }
    let amountWei: bigint
    try {
      amountWei = BigInt(ethers.utils.parseEther(prizeAmountEth || '0').toString())
    } catch {
      toast.error('Enter an amount in ETH, more than 0.', { style: toastStyle })
      return
    }
    if (amountWei <= 0n) {
      toast.error('Enter an amount in ETH, more than 0.', { style: toastStyle })
      return
    }
    if (prizePool.balanceWei != null && amountWei > prizePool.balanceWei) {
      toast.error('That is more than the prize pool holds.', { style: toastStyle })
      return
    }
    const terminal = getContract({
      client,
      chain,
      address: JBV5_TERMINAL_ADDRESS,
      abi: USE_ALLOWANCE_ABI as any,
    })
    const params = [
      ...allowanceOfParams({
        projectId: jbProjectId,
        amountWei,
        beneficiary: prizeRecipient,
      }),
    ]
    setBusy(true)
    try {
      if (safeOwnsProject) {
        await proposeToSafe(terminal, 'useAllowanceOf', params)
      } else {
        await sendDePrizeTx(
          account,
          prepareContractCall({
            contract: terminal,
            method: 'useAllowanceOf' as string,
            params,
          })
        )
        toast.success('Prize sent.', { style: toastStyle })
        onDone()
      }
    } catch (err: any) {
      console.error('[deprize-admin] useAllowanceOf failed', err)
      toast.error(walletErrorMessage(err, `The prize was not sent. ${SEE_CONSOLE}`), {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  const S = DePrizeState
  // Mirrors DePrizeFeeRouter.sweepFees: prize pool only when non-terminal
  // and cancellation is not pending; otherwise treasury (router owner).
  const sweepToPrizePool = !isTerminalState(state) && !cancellationPending
  const sweepDestination = sweepToPrizePool ? 'prize pool' : 'treasury'

  // Oracle resolution with the same pre-flight as DePrizeResolve.s.sol.
  const resolve = async (payouts: bigint[], label: string) => {
    if (!account || !ctf || !lmsr) return
    if (blockedByNetwork()) return
    setBusy(true)
    try {
      const oracleAddress = isSafeSigner ? operatorSafe : account.address
      const computed = await rpcRead<string>({
        contract: ctf,
        method: 'getConditionId' as string,
        params: [oracleAddress, questionId, BigInt(numOutcomes)],
      })
      const marketConditionId = await rpcRead<string>({
        contract: lmsr,
        method: 'conditionIds' as string,
        params: [0n],
      })
      if (computed.toLowerCase() !== marketConditionId.toLowerCase()) {
        throw new Error(
          'The question id or the oracle does not match this market. Nothing was sent.'
        )
      }
      const freshDen = await rpcRead<bigint>({
        contract: ctf,
        method: 'payoutDenominator' as string,
        params: [computed],
      })
      if (freshDen && freshDen > 0n) {
        throw new Error('This market is already resolved, and that can only be done once.')
      }
      const freshStage = Number(
        await rpcRead<bigint | number>({
          contract: lmsr,
          method: 'stage' as string,
          params: [],
        })
      )
      if (freshStage !== MarketStage.Paused && freshStage !== MarketStage.Closed) {
        throw new Error('Pause or close the market first, or people can trade on the known result.')
      }
      if (isSafeSigner) {
        await proposeToSafe(ctf, 'reportPayouts', [questionId, payouts])
      } else {
        await sendDePrizeTx(
          account,
          prepareContractCall({
            contract: ctf,
            method: 'reportPayouts' as string,
            params: [questionId, payouts],
          })
        )
        toast.success(`Resolved: ${label}.`, { style: toastStyle })
        onDone()
      }
    } catch (err: any) {
      console.error('[deprize-admin] reportPayouts failed', err)
      toast.error(walletErrorMessage(err, `The market was not resolved. ${SEE_CONSOLE}`), {
        style: toastStyle,
        duration: 10000,
      })
    } finally {
      setBusy(false)
    }
  }

  const resolveWinner = (winningIndex: number) => {
    if (state === S.SUPERSEDED) {
      toast.error('A later generation replaced this one, so it has to be resolved from that one.', {
        style: toastStyle,
        duration: 8000,
      })
      return
    }
    return resolve(
      Array.from({ length: numOutcomes }, (_, i) => (i === winningIndex ? 1n : 0n)),
      `${outcomeWinnerNameAt(raceBinding?.outcomes, teamIds, winningIndex)} wins`
    )
  }
  const resolveNoWinner = () => {
    if (state === S.SUPERSEDED) {
      toast.error('A later generation replaced this one, so it has to be resolved from that one.', {
        style: toastStyle,
        duration: 8000,
      })
      return
    }
    return resolve(
      Array.from({ length: numOutcomes }, () => 1n),
      `no winner, every position refunds 1/${numOutcomes}`
    )
  }

  // Walk supersededBy on-chain and map the tip onto this roster — same rules
  // as DePrizeResolve._fillSupersededPayouts.
  const resolveSuperseded = async () => {
    if (!registry) {
      toast.error('The registry contract could not be loaded. Reload the page and try again.', {
        style: toastStyle,
      })
      return
    }
    setBusy(true)
    try {
      let tip = deprizeId
      for (let i = 0; i < 64; i++) {
        const next = Number(
          await rpcRead<bigint | number>({
            contract: registry,
            method: 'supersededBy' as string,
            params: [BigInt(tip)],
          })
        )
        if (!next) break
        tip = next
      }
      if (tip === deprizeId) {
        throw new Error('No later generation has replaced this one yet.')
      }
      const tipDp = await rpcRead<any>({
        contract: registry,
        method: 'getDePrize' as string,
        params: [BigInt(tip)],
      })
      const tipState = Number(tipDp.state) as DePrizeState
      const tipWinningTeamId = BigInt(tipDp.winningTeamId ?? 0)
      const entityRaw = winningEntityTeamId.trim()
      const openRaw = openFieldTeamId.trim()
      const payouts = buildSupersededPayouts({
        teamIds,
        tipState,
        tipWinningTeamId,
        winningEntityTeamId: entityRaw ? BigInt(entityRaw) : 0n,
        openFieldTeamId: openRaw ? BigInt(openRaw) : 0n,
      })
      // Drop the busy flag before resolve() re-acquires it.
      setBusy(false)
      await resolve(payouts, `as DePrize #${tip} settled`)
    } catch (err: any) {
      console.error('[deprize-admin] lineage resolve failed', err)
      toast.error(walletErrorMessage(err, `The market was not resolved. ${SEE_CONSOLE}`), {
        style: toastStyle,
        duration: 10000,
      })
      setBusy(false)
    }
  }

  const isClosed = stage === MarketStage.Closed

  // Pause / resume / close: FeeRouter passthroughs when the router owns the
  // LMSR (otherwise the direct lmsr.* calls revert for everyone but the router).
  const pauseMarket = () =>
    routerOwned && feeRouter
      ? run(feeRouter, 'pauseMarket', [BigInt(deprizeId)], 'Market paused.')
      : run(lmsr, 'pause', [], 'Market paused.')
  const resumeMarket = () =>
    routerOwned && feeRouter
      ? run(feeRouter, 'resumeMarket', [BigInt(deprizeId)], 'Market resumed.')
      : run(lmsr, 'resume', [], 'Market resumed.')
  const closeMarket = () =>
    routerOwned && feeRouter
      ? run(
          feeRouter,
          'closeMarket',
          [BigInt(deprizeId)],
          'Market closed. Its inventory went back to the fee router.'
        )
      : run(lmsr, 'close', [], 'Market closed. Its inventory went back to the owner.')

  const roles = [
    isRegistryOwner && 'registry owner',
    isSafeSigner && 'Safe signer',
    isOracle && 'oracle',
    isMarketController && (routerOwned ? 'fee router owner' : 'market owner'),
  ].filter(Boolean)
  const canRunMarket = isMarketController || isSafeSigner
  const fees =
    marketFeesWei !== undefined
      ? fmtEthWithUsd(Number(marketFeesWei) / Number(UNIT), ethPrice, {
          decimals: 4,
          unit: 'WETH',
        })
      : null

  return (
    <section className={tools.box}>
      <h2 className={tools.title}>Admin actions</h2>
      <p className={tools.text}>
        {roles.length > 0
          ? `You see this because your wallet is: ${roles.join(', ')}.`
          : 'Only the people who run this prize see this.'}
        {isSafeSigner &&
          ' Each action is proposed to the Safe and runs once enough signers have confirmed it.'}
      </p>
      {proposalUrl && (
        <div className={tools.buttons}>
          <a
            href={proposalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${form.small} ${tools.main}`}
          >
            Open the last proposal in Safe
          </a>
          <Action
            onClick={() => {
              void navigator.clipboard.writeText(proposalUrl)
              toast.success('Safe link copied.', { style: toastStyle })
            }}
          >
            Copy its link
          </Action>
        </div>
      )}

      {wrongNetwork && (
        <div className={tools.tool}>
          <p>
            Your wallet is on another network. These actions are sent on{' '}
            <strong>{chainLabel}</strong>.
          </p>
          <div className={tools.buttons}>
            <Action tone="main" onClick={switchToChain} disabled={switching}>
              {switching ? 'Switching…' : `Switch to ${chainLabel}`}
            </Action>
          </div>
        </div>
      )}

      {(isRegistryOwner || isSafeSigner) && registry && (
        <div className={tools.tool}>
          <h3 className={tools.heading}>Lifecycle</h3>
          <div className={tools.buttons}>
            {isSafeSigner &&
              pendingRegistryOwner &&
              pendingRegistryOwner.toLowerCase() === operatorSafe.toLowerCase() && (
                <Action
                  tone="main"
                  onClick={() =>
                    run(
                      getContract({
                        client,
                        chain,
                        address: registryAddress,
                        abi: [
                          {
                            type: 'function',
                            name: 'acceptOwnership',
                            stateMutability: 'nonpayable',
                            inputs: [],
                            outputs: [],
                          },
                        ] as any,
                      }),
                      'acceptOwnership',
                      [],
                      'Ownership accepted.'
                    )
                  }
                  disabled={busy}
                >
                  Accept registry ownership for the Safe
                </Action>
              )}
            {state === S.DRAFT && (
              <Action
                tone="main"
                onClick={() => run(registry, 'open', [BigInt(deprizeId)], 'DePrize opened.')}
                disabled={busy}
              >
                Open betting
              </Action>
            )}
            {state === S.OPEN && (
              <Action
                onClick={() => run(registry, 'lock', [BigInt(deprizeId)], 'DePrize locked.')}
                disabled={busy}
              >
                Lock betting
              </Action>
            )}
            {state === S.LOCKED && (
              <Action
                onClick={() =>
                  run(registry, 'startVote', [BigInt(deprizeId)], 'Winner vote started.')
                }
                disabled={busy}
              >
                Start winner vote
              </Action>
            )}
            {(state === S.LOCKED || state === S.VOTING) && (
              <Action
                tone="danger"
                onClick={() =>
                  run(registry, 'settleNoWinner', [BigInt(deprizeId)], 'Settled with no winner.')
                }
                disabled={busy}
              >
                Settle with no winner
              </Action>
            )}
            {state === S.SETTLED && (
              <Action
                tone="main"
                onClick={() => run(registry, 'releaseM1', [BigInt(deprizeId)], 'M1 released.')}
                disabled={busy}
              >
                Release M1 (30%)
              </Action>
            )}
            {state === S.M1_RELEASED && (
              <>
                <Action
                  tone="main"
                  onClick={() => run(registry, 'completeM2', [BigInt(deprizeId)], 'M2 complete.')}
                  disabled={busy}
                >
                  Complete M2 (70%)
                </Action>
                <Action
                  tone="danger"
                  onClick={() =>
                    run(registry, 'failM2', [BigInt(deprizeId)], 'M2 failed. Refunds are open.')
                  }
                  disabled={busy}
                >
                  Fail M2 and open refunds
                </Action>
              </>
            )}
            {!cancellationPending && state !== S.NONE && (
              <Action
                tone="danger"
                onClick={() =>
                  run(
                    registry,
                    'announceCancellation',
                    [BigInt(deprizeId)],
                    'Cancellation announced, with 7 days’ notice.'
                  )
                }
                disabled={busy}
              >
                Announce cancellation (7 days’ notice)
              </Action>
            )}
            {cancellationPending && (
              <>
                <Action
                  onClick={() =>
                    run(
                      registry,
                      'abortCancellation',
                      [BigInt(deprizeId)],
                      'The cancellation was called off.'
                    )
                  }
                  disabled={busy}
                >
                  Call off the cancellation
                </Action>
                <Action
                  tone="danger"
                  onClick={() => run(registry, 'cancel', [BigInt(deprizeId)], 'DePrize cancelled.')}
                  disabled={busy}
                >
                  Cancel this DePrize for good
                </Action>
              </>
            )}
          </div>

          {(state === S.LOCKED || state === S.VOTING) && (
            <div className={tools.fields}>
              <div>
                <label htmlFor="deprize-winner" className={form.label}>
                  Winning team
                </label>
                <select
                  id="deprize-winner"
                  value={winnerTeamId}
                  onChange={(e) => setWinnerTeamId(e.target.value)}
                  className={form.field}
                >
                  <option value="">Choose a team</option>
                  {teamIds.map((t, i) => (
                    <option key={t.toString()} value={t.toString()}>
                      {outcomeWinnerNameAt(raceBinding?.outcomes, teamIds, i)}
                    </option>
                  ))}
                </select>
              </div>
              <Action
                tone="main"
                onClick={() =>
                  run(
                    registry,
                    'settleWinner',
                    [BigInt(deprizeId), BigInt(winnerTeamId)],
                    'Winner declared.'
                  )
                }
                disabled={busy || !/^\d+$/.test(winnerTeamId)}
              >
                Declare the winner
              </Action>
            </div>
          )}

          {(state === S.SETTLED || state === S.M1_RELEASED) && (
            <div className={tools.fields}>
              <div>
                <label htmlFor="deprize-provider" className={form.label}>
                  Provider payout address
                </label>
                <input
                  id="deprize-provider"
                  type="text"
                  value={providerAddress}
                  onChange={(e) => setProviderAddress(e.target.value.trim())}
                  placeholder="0x…"
                  autoComplete="off"
                  spellCheck={false}
                  className={form.field}
                />
              </div>
              <Action
                onClick={() =>
                  run(
                    registry,
                    'setProviderPayoutAddress',
                    [BigInt(deprizeId), providerAddress],
                    'Provider payout address set.'
                  )
                }
                disabled={busy || !/^0x[0-9a-fA-F]{40}$/.test(providerAddress)}
              >
                Set the address
              </Action>
            </div>
          )}
        </div>
      )}

      {jbProjectId !== undefined && jbProjectId > 0n && (
        <JuiceboxPrizeSection
          busy={busy}
          balanceWei={prizePool.balanceWei}
          loading={prizePool.loading}
          projectId={jbProjectId}
          projectOwner={projectOwner}
          canSend={canSendPrize}
          recipient={prizeRecipient}
          amountEth={prizeAmountEth}
          onRecipient={setPrizeRecipient}
          onAmount={setPrizeAmountEth}
          onFillBalance={() => {
            if (prizePool.balanceWei != null) {
              setPrizeAmountEth(ethers.utils.formatEther(prizePool.balanceWei.toString()))
            }
          }}
          onSend={sendPrize}
        />
      )}

      {canSeeMarket && lmsr && (
        <div className={tools.tool}>
          <h3 className={tools.heading}>Market</h3>
          <p className={tools.text}>
            Pause the market before you resolve it.{' '}
            {routerOwned
              ? `Fees go to the ${sweepDestination} through the fee router.`
              : 'Close it before you withdraw the fees.'}{' '}
            Closing can’t be undone.
            {!canRunMarket &&
              ` Only the ${routerOwned ? 'fee router' : 'market'} owner can pause or close it.`}
          </p>
          <div className={tools.buttons}>
            <Action
              onClick={pauseMarket}
              disabled={busy || !canRunMarket || stage !== MarketStage.Running}
            >
              Pause market
            </Action>
            <Action
              onClick={resumeMarket}
              disabled={busy || !canRunMarket || stage !== MarketStage.Paused}
            >
              Resume market
            </Action>
            {routerOwned && feeRouter ? (
              <Action
                onClick={() =>
                  run(
                    feeRouter,
                    'sweepFees',
                    [BigInt(deprizeId)],
                    `Fees sent to the ${sweepDestination}.`
                  )
                }
                // sweepFees is permissionless but returns 0 when the market
                // holds no WETH, so don't spend gas on a known no-op.
                disabled={busy || marketFeesWei === 0n}
              >
                {`Send ${fees ? `${fees} in ` : ''}fees to the ${sweepDestination}`}
              </Action>
            ) : (
              <Action
                onClick={() => run(lmsr, 'withdrawFees', [], 'Fees sent to the market’s owner.')}
                disabled={busy || !canRunMarket || !isClosed}
              >
                {`Withdraw ${fees ? `${fees} in ` : ''}fees to the owner`}
              </Action>
            )}
            <Action
              tone="danger"
              onClick={closeMarket}
              disabled={busy || !canRunMarket || isClosed}
            >
              Close market for good
            </Action>
          </div>
        </div>
      )}

      {/* The question id stays editable, so an oracle whose id isn't on file can paste it. */}
      {ctf && lmsr && (
        <div className={tools.tool}>
          <h3 className={tools.heading}>Resolve the bets</h3>
          <p className={tools.text}>
            Only the oracle can do this, once, after the market is paused or closed. The question id
            and the wallet are checked against the market before anything is sent.
            {!isOracle && ' The buttons appear when the question id below matches.'}
          </p>
          <div className={tools.fields}>
            <div>
              <label htmlFor="deprize-question" className={form.label}>
                Question id
              </label>
              <input
                id="deprize-question"
                type="text"
                value={questionId}
                onChange={(e) => setQuestionId(e.target.value.trim())}
                placeholder="0x…"
                autoComplete="off"
                spellCheck={false}
                className={form.field}
              />
            </div>
          </div>
          {isOracle &&
            (resolved ? (
              <p className={tools.text}>This market is already resolved. It can’t be changed.</p>
            ) : state === S.SUPERSEDED ? (
              <>
                <p className={`${tools.text} ${tools.warn}`}>
                  A later generation replaced this one, so its payouts must follow that one: the
                  named team, or else the open field, or else an equal split.
                </p>
                <div className={tools.fields} data-count="3">
                  <div>
                    <label htmlFor="deprize-entity" className={form.label}>
                      Winner’s team id <span>(optional)</span>
                    </label>
                    <input
                      id="deprize-entity"
                      type="text"
                      inputMode="numeric"
                      value={winningEntityTeamId}
                      onChange={(e) => setWinningEntityTeamId(e.target.value.trim())}
                      placeholder="0 uses the later winner"
                      className={form.field}
                    />
                  </div>
                  <div>
                    <label htmlFor="deprize-open-field" className={form.label}>
                      Open field team id
                    </label>
                    <input
                      id="deprize-open-field"
                      type="text"
                      inputMode="numeric"
                      value={openFieldTeamId}
                      onChange={(e) => setOpenFieldTeamId(e.target.value.trim())}
                      placeholder="0 if there is none"
                      className={form.field}
                    />
                  </div>
                  <Action tone="danger" onClick={resolveSuperseded} disabled={busy}>
                    Resolve as the later one settled
                  </Action>
                </div>
              </>
            ) : (
              <div className={tools.buttons}>
                {Array.from({ length: numOutcomes }, (_, i) => {
                  const name = outcomeWinnerNameAt(raceBinding?.outcomes, teamIds, i)
                  return (
                    <Action key={i} onClick={() => resolveWinner(i)} disabled={busy}>
                      {name} wins
                    </Action>
                  )
                })}
                <Action tone="danger" onClick={resolveNoWinner} disabled={busy}>
                  No winner, refund 1/{numOutcomes} each
                </Action>
              </div>
            ))}
        </div>
      )}
    </section>
  )
}

const USE_ALLOWANCE_ABI = [
  {
    type: 'function',
    name: 'useAllowanceOf',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'projectId', type: 'uint256' },
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'currency', type: 'uint256' },
      { name: 'minTokensPaidOut', type: 'uint256' },
      { name: 'beneficiary', type: 'address' },
      { name: 'feeBeneficiary', type: 'address' },
      { name: 'memo', type: 'string' },
    ],
    outputs: [{ name: 'netAmountPaidOut', type: 'uint256' }],
  },
] as const

function JuiceboxPrizeSection({
  busy,
  balanceWei,
  loading,
  projectId,
  projectOwner,
  canSend,
  recipient,
  amountEth,
  onRecipient,
  onAmount,
  onFillBalance,
  onSend,
}: {
  busy: boolean
  balanceWei: bigint | null
  loading: boolean
  projectId: bigint
  projectOwner: string
  canSend: boolean
  recipient: string
  amountEth: string
  onRecipient: (value: string) => void
  onAmount: (value: string) => void
  onFillBalance: () => void
  onSend: () => void
}) {
  const balanceLabel = loading
    ? 'Reading the balance…'
    : balanceWei == null
    ? 'The balance could not be read. Reload the page to try again.'
    : `It holds ${ethers.utils.formatEther(balanceWei.toString())} ETH.`
  return (
    <div className={tools.tool}>
      <h3 className={tools.heading}>Juicebox prize pool</h3>
      <p className={tools.text}>
        Project {projectId.toString()}. {balanceLabel}
        {projectOwner && ` Its owner is ${projectOwner}.`}
      </p>
      {canSend ? (
        <>
          <p className={tools.text}>
            Sends ETH from the project’s surplus straight to the winner. It doesn’t use the locked
            payout split, so the winner doesn’t have to own the project.
          </p>
          <div className={tools.fields} data-count="3">
            <div>
              <label htmlFor="deprize-recipient" className={form.label}>
                Winner’s address
              </label>
              <input
                id="deprize-recipient"
                type="text"
                value={recipient}
                onChange={(e) => onRecipient(e.target.value.trim())}
                placeholder="0x…"
                autoComplete="off"
                spellCheck={false}
                className={form.field}
              />
            </div>
            <div>
              <label htmlFor="deprize-amount" className={form.label}>
                Amount <span>(ETH)</span>
              </label>
              <input
                id="deprize-amount"
                type="text"
                inputMode="decimal"
                value={amountEth}
                onChange={(e) => onAmount(e.target.value.trim())}
                placeholder="0.0"
                className={form.field}
              />
            </div>
            <Action tone="main" onClick={onSend} disabled={busy}>
              Send prize
            </Action>
          </div>
          <button
            type="button"
            className={form.quiet}
            onClick={onFillBalance}
            disabled={balanceWei == null}
          >
            Use the full balance
          </button>
        </>
      ) : (
        <p className={tools.text}>
          {projectOwner
            ? 'Only the project’s owner can send the prize, and this wallet isn’t it.'
            : 'The project’s owner could not be read, so the prize can’t be sent from here. Reload the page to try again.'}
        </p>
      )}
    </div>
  )
}
