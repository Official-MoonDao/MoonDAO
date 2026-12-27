import { useContext, useEffect, useState } from 'react'
import { useCitizen } from '@/lib/citizen/useCitizen'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { ExpandedFooter } from './ExpandedFooter'

type NoticeFooterProps = {
  managerTitle?: string
  managerDescription?: string
  managerButtonText?: string
  managerButtonLink?: string
  citizenTitle?: string
  citizenDescription?: string
  citizenButtonText?: string
  citizenButtonLink?: string
  defaultTitle?: string
  defaultDescription?: string
  defaultButtonText?: string
  defaultButtonLink?: string
  imageWidth?: number
  imageHeight?: number
  iconWidth?: number
  iconHeight?: number
  darkBackground?: boolean
  citizenNotice?: boolean
  disclaimerOnly?: boolean
  isFullwidth?: boolean
}

export function NoticeFooter({
  defaultTitle = 'Join the Network',
  defaultDescription = 'Be part of the Space Acceleration Network and play a role in establishing a permanent human presence on the Moon and beyond.',
  defaultButtonText = 'Learn More',
  defaultButtonLink = '/join',
  managerTitle = 'Need Help?',
  managerDescription = "Submit a ticket in the support channel on MoonDAO's Discord!",
  managerButtonText = 'Submit a Ticket',
  managerButtonLink = 'https://moondao.com/discord',
  citizenTitle = 'Need Help?',
  citizenDescription = "Submit a ticket in the support channel on MoonDAO's Discord!",
  citizenButtonText = 'Submit a Ticket',
  citizenButtonLink = 'https://moondao.com/discord',
  imageWidth = 120,
  imageHeight = 120,
  iconWidth = 40,
  iconHeight = 40,
  darkBackground = true,
  citizenNotice = false,
  disclaimerOnly = false,
  isFullwidth = false,
}: NoticeFooterProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const isCitizen = useCitizen(selectedChain)

  const [notice, setNotice] = useState({
    title: defaultTitle,
    description: defaultDescription,
    buttonText: defaultButtonText,
    buttonLink: defaultButtonLink,
  })

  useEffect(() => {
    if (isCitizen || citizenNotice) {
      setNotice({
        title: citizenTitle,
        description: citizenDescription,
        buttonText: citizenButtonText,
        buttonLink: citizenButtonLink,
      })
    } else {
      setNotice({
        title: defaultTitle,
        description: defaultDescription,
        buttonText: defaultButtonText,
        buttonLink: defaultButtonLink,
      })
    }
  }, [
    isCitizen,
    managerTitle,
    managerDescription,
    managerButtonText,
    managerButtonLink,
    citizenTitle,
    citizenDescription,
    citizenButtonText,
    citizenButtonLink,
    defaultTitle,
    defaultDescription,
    defaultButtonText,
    defaultButtonLink,
    citizenNotice,
  ])

  return (
    <ExpandedFooter 
      callToActionTitle={notice.title}
      callToActionBody={notice.description}
      callToActionButtonText={notice.buttonText}
      callToActionButtonLink={notice.buttonLink}
      hasCallToAction={true}
      darkBackground={darkBackground}
      isFullwidth={isFullwidth}
      disclaimerOnly={disclaimerOnly}
    />
  )
}
