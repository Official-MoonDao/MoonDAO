import LaunchPadPayHookABI from 'const/abis/LaunchPadPayHook.json'
import { DEFAULT_CHAIN_V5, MISSION_TABLE_NAMES } from 'const/config'
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { readContract, getContract } from 'thirdweb'
import {
  extractActiveDataHook,
  isZeroAddress,
} from './extractActiveDataHook'
import client from '@/lib/thirdweb/client'
import useJBProjectData from '../juicebox/useJBProjectData'
import { useTablelandQuery } from '../swr/useTablelandQuery'
import { getChainSlug } from '../thirdweb/chain'
import ChainContextV5 from '../thirdweb/chain-context-v5'

/*
1: Stage 1
2: Stage 2
3: Refund
4: Goal is not met and refund stage has expired
*/
type MissionStage = 1 | 2 | 3 | 4

export default function useMissionData({
  mission,
  missionTableContract,
  missionCreatorContract,
  jbControllerContract,
  jbDirectoryContract,
  jbTokensContract,
  projectMetadata,
  projectSubgraphData,
  _stage,
  _deadline,
  _refundPeriod,
  _primaryTerminalAddress,
  _token,
  _fundingGoal,
  _ruleset,
}: any) {
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const [fundingGoal, setFundingGoal] = useState(_fundingGoal)
  const [stage, setStage] = useState<MissionStage>(_stage)
  const [deadline, setDeadline] = useState<number | undefined>(
    _deadline ?? undefined
  )
  const [refundPeriod, setRefundPeriod] = useState<number | undefined>(
    _refundPeriod ?? undefined
  )
  const [poolDeployerAddress, setPoolDeployerAddress] = useState<string>()

  const jbProjectData = useJBProjectData({
    projectId: mission?.projectId,
    jbControllerContract,
    jbDirectoryContract,
    jbTokensContract,
    projectMetadata,
    projectSubgraphData,
    _primaryTerminalAddress,
    _token,
    _ruleset,
    stage,
  })

  const refreshStage = useCallback(async () => {
    if (!missionCreatorContract || mission?.id === undefined) return

    if (mission.id === 'dummy') {
      setStage(_stage)
      return
    }

    try {
      const s: any = await readContract({
        contract: missionCreatorContract,
        method: 'stage' as string,
        params: [mission.id],
      })

      let computedStage = +s.toString() as MissionStage

      // Check whether the active ruleset has a different dataHook than the
      // PayHook recorded at creation time (a manually-queued re-open or
      // refund ruleset). If so, read stage() from that hook — it may report a
      // different stage than the stale original PayHook (e.g. a re-opened
      // mission where MissionCreator.stage() still returns 3 refund). This
      // mirrors the SSR logic in fetchMissionContracts and
      // useMissionFundingStage so client `stage` state doesn't drift back to
      // a stale creator value after refresh.
      if (jbControllerContract && mission?.projectId) {
        try {
          const ruleset: any = await readContract({
            contract: jbControllerContract,
            method: 'currentRulesetOf' as string,
            params: [mission.projectId],
          })
          const activeDataHook = extractActiveDataHook(ruleset)
          const originalPayHook: any = await readContract({
            contract: missionCreatorContract,
            method: 'missionIdToPayHook' as string,
            params: [mission.id],
          }).catch(() => null)
          const originalStr = originalPayHook?.toString?.() ?? ''

          if (
            activeDataHook &&
            !isZeroAddress(activeDataHook) &&
            (isZeroAddress(originalStr) ||
              activeDataHook.toLowerCase() !== originalStr.toLowerCase())
          ) {
            // Only call stage() if we have a real terminal address (not zero)
            const zeroAddr = '0x0000000000000000000000000000000000000000'
            if (!_primaryTerminalAddress || _primaryTerminalAddress === zeroAddr) {
              // Skip: stage() requires a valid terminal address
            } else {
              const activePayHookContract = getContract({
                client,
                address: activeDataHook,
                chain: selectedChain,
                abi: LaunchPadPayHookABI.abi as any,
              })
              const activeStage: any = await readContract({
                contract: activePayHookContract,
                method: 'stage' as string,
                params: [_primaryTerminalAddress, mission.projectId],
              })
              computedStage = +activeStage.toString() as MissionStage
            }
          }
        } catch (err) {
          // ignore, keep MissionCreator.stage() value
        }
      }

      setStage(computedStage)
    } catch (error) {
      console.error('Error fetching stage for mission:', mission.id, error)
    }
  }, [missionCreatorContract, jbControllerContract, mission?.id, mission?.projectId, selectedChain, _primaryTerminalAddress])

  // Fetch funding goal from tableland
  const fundingStatement =
    mission?.id !== undefined && !fundingGoal
      ? `SELECT * FROM ${MISSION_TABLE_NAMES[chainSlug]} WHERE id = ${mission.id}`
      : null

  const { data: fundingData } = useTablelandQuery(fundingStatement, {
    revalidateOnFocus: false,
  })

  useEffect(() => {
    if (fundingData && fundingData[0]?.fundingGoal) {
      setFundingGoal(fundingData[0].fundingGoal)
    }
  }, [fundingData])

  useEffect(() => {
    if (missionCreatorContract && mission?.id !== undefined) {
      refreshStage()
    }

    // Update the stage every minute
    const interval = setInterval(() => {
      if (document.hidden) return
      refreshStage()
    }, 60000)

    return () => clearInterval(interval)
  }, [refreshStage])

  useEffect(() => {
    async function getPoolDeployer() {
      if (mission.id === 'dummy') return
      try {
        const address: any = await readContract({
          contract: missionCreatorContract,
          method: 'missionIdToPoolDeployer' as string,
          params: [mission.id],
        })
        setPoolDeployerAddress(address)
      } catch (error) {
        console.error(
          'Error fetching pool deployer for mission:',
          mission.id,
          error
        )
        setPoolDeployerAddress(undefined)
      }
    }
    if (missionCreatorContract && mission?.id !== undefined) {
      getPoolDeployer()
    }
  }, [missionCreatorContract, mission?.id])

  useEffect(() => {
    async function getDeadline() {
      if (_deadline && _refundPeriod) {
        setDeadline(_deadline)
        setRefundPeriod(_refundPeriod)
        return
      }

      try {
        // Prefer the active ruleset dataHook (re-open) over the creation-time
        // MissionCreator mapping, which is 0x0 for Frank on the current creator.
        let payHookAddress: string | null = null
        if (jbControllerContract && mission?.projectId) {
          try {
            const ruleset: any = await readContract({
              contract: jbControllerContract,
              method: 'currentRulesetOf' as string,
              params: [mission.projectId],
            })
            const active = extractActiveDataHook(ruleset)
            if (active && !isZeroAddress(active)) {
              payHookAddress = active
            }
          } catch {
            // fall through to MissionCreator mapping
          }
        }

        if (!payHookAddress) {
          const payHookAddressResult: any = await readContract({
            contract: missionCreatorContract,
            method: 'missionIdToPayHook' as string,
            params: [mission.id],
          }).catch(() => null)
          payHookAddress =
            typeof payHookAddressResult === 'string'
              ? payHookAddressResult
              : payHookAddressResult?.toString?.() ?? null
        }

        if (!payHookAddress || isZeroAddress(payHookAddress)) {
          return
        }

        const payHookContract = getContract({
          client,
          address: payHookAddress,
          chain: DEFAULT_CHAIN_V5,
          abi: LaunchPadPayHookABI.abi as any,
        })

        const [deadlineResult, refundPeriodResult] = await Promise.all([
          readContract({
            contract: payHookContract,
            method: 'deadline' as string,
            params: [],
          }),
          readContract({
            contract: payHookContract,
            method: 'refundPeriod' as string,
            params: [],
          }),
        ])

        setDeadline(+deadlineResult.toString() * 1000) // Convert to milliseconds
        setRefundPeriod(+refundPeriodResult.toString() * 1000) // Convert to milliseconds
      } catch (error) {
        console.error('Error fetching mission deadline:', error)
      }
    }
    if (missionCreatorContract && mission?.id !== undefined) {
      getDeadline()
    }
  }, [
    missionCreatorContract,
    jbControllerContract,
    mission?.id,
    mission?.projectId,
    _deadline,
    _refundPeriod,
  ])

  // Memoize return object to prevent unnecessary re-renders
  return useMemo(
    () => ({
      ...jbProjectData,
      fundingGoal,
      stage,
      deadline,
      refundPeriod,
      poolDeployerAddress,
      refreshStage,
    }),
    [
      jbProjectData,
      fundingGoal,
      stage,
      deadline,
      refundPeriod,
      poolDeployerAddress,
      refreshStage,
    ]
  )
}
