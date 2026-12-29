import { useEffect, useState } from 'react'
import { useWindowSize } from 'react-use'
import MissionPayRedeem from './MissionPayRedeem'
import type { MissionPayRedeemProps } from './MissionPayRedeem'

type MissionMobileContributeButtonProps = Omit<
  MissionPayRedeemProps,
  'onlyButton' | 'visibleButton' | 'buttonMode'
> & {
  isPayRedeemContainerVisible: boolean
  deadlinePassed: boolean
}

export default function MissionMobileContributeButton({
  isPayRedeemContainerVisible,
  deadlinePassed,
  ...missionPayRedeemProps
}: MissionMobileContributeButtonProps) {
  const [isMounted, setIsMounted] = useState(false)
  const { width: windowWidth } = useWindowSize()

  useEffect(() => {
    setIsMounted(true)
  }, [])

  if (!isMounted || windowWidth === 0 || windowWidth >= 1024 || deadlinePassed) {
    return null
  }

  return (
    <MissionPayRedeem
      {...missionPayRedeemProps}
      onlyButton
      visibleButton={!isPayRedeemContainerVisible}
      buttonMode="fixed"
    />
  )
}
