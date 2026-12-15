import { useMemo } from 'react'
import { formatUnits } from 'ethers/lib/utils'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'
import { getMissionMilestoneFunding } from './milestoneProgress'

/** Juicebox subgraph `volume` is string | number; cumulative pay-in wei. */
export function jbSubgraphVolumeToBigIntWei(volume: unknown): bigint {
  if (volume == null || volume === '') return BigInt(0)
  try {
    if (typeof volume === 'bigint') {
      return volume
    }
    if (typeof volume === 'number') {
      if (!Number.isFinite(volume)) return BigInt(0)
      const truncated = Math.trunc(volume)
      if (Number.isSafeInteger(truncated) && truncated >= 0) {
        return BigInt(truncated)
      }
    }
    const s = String(volume).trim()
    const match = /^(\d+)(?:[eE]([+-]?\d+))?$/.exec(s)
    if (!match) return BigInt(0)
    const intPart = match[1]
    const expPart = match[2]
    if (!expPart) {
      return BigInt(intPart)
    }
    const exp = Number(expPart)
    if (!Number.isInteger(exp) || exp < 0) return BigInt(0)
    const zeros = '0'.repeat(exp)
    return BigInt(intPart + zeros)
  } catch {
    return BigInt(0)
  }
}

export function weiBigintToEthNumber(wei: bigint): number {
  if (wei === BigInt(0)) return 0
  return parseFloat(formatUnits(wei.toString(), 18))
}

export interface MissionRaisedProgress {
  onChainEthRaised: number
  milestoneFunding: ReturnType<typeof getMissionMilestoneFunding>
  raisedUsd: number | null
  milestoneProgressPercent: number | null
  milestoneCaption: string | null
  ethPrice: number | null
  isLoading: boolean
}

/**
 * Keep historical on-chain contributions separate from current milestone funding.
 */
export default function useMissionRaisedProgress({
  projectId,
  missionId,
  subgraphVolume,
}: {
  projectId: number | undefined
  missionId: number | string | undefined
  subgraphVolume: unknown
}): MissionRaisedProgress {
  const { totalFunding, balanceWei, isLoading: isLoadingTotalFunding } =
    useTotalFunding(projectId)
  const { ethPrice } = useETHPrice(1, 'ETH_TO_USD')

  return useMemo(() => {
    const terminalWei = totalFunding ?? BigInt(0)
    const subgraphWei = jbSubgraphVolumeToBigIntWei(subgraphVolume)
    const onChainRaisedWei =
      terminalWei >= subgraphWei ? terminalWei : subgraphWei
    const onChainEthRaised = weiBigintToEthNumber(onChainRaisedWei)

    const isLoading = isLoadingTotalFunding || !ethPrice || ethPrice <= 0
    const raisedUsd = isLoading ? null : onChainEthRaised * ethPrice!
    const milestoneFunding = getMissionMilestoneFunding(missionId, balanceWei, ethPrice)

    return {
      onChainEthRaised,
      milestoneFunding,
      raisedUsd,
      milestoneProgressPercent: milestoneFunding?.segment?.progressPercent ?? null,
      milestoneCaption: milestoneFunding?.caption ?? null,
      ethPrice,
      isLoading,
    }
  }, [
    totalFunding,
    balanceWei,
    subgraphVolume,
    missionId,
    isLoadingTotalFunding,
    ethPrice,
  ])
}
