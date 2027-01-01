import { useContext } from 'react'
import { useCitizen } from '@/lib/citizen/useCitizen'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { ExpandedFooter } from './ExpandedFooter'

/** For pages where the next step is asking someone. */
export const HELP_NOTICE = {
  defaultTitle: 'Need a hand?',
  defaultDescription: 'Ask in the support channel on our Discord.',
  defaultButtonText: 'Open Discord',
  defaultButtonLink: 'https://moondao.com/discord',
}

type NoticeFooterProps = {
  /** What people who are signed in as a Citizen see. A way to get help, unless the page has better. */
  citizenTitle?: string
  citizenDescription?: string
  citizenButtonText?: string
  citizenButtonLink?: string
  defaultTitle?: string
  defaultDescription?: string
  defaultButtonText?: string
  defaultButtonLink?: string
  darkBackground?: boolean
  /** Shows the Citizen version to everyone. */
  citizenNotice?: boolean
  disclaimerOnly?: boolean
  isFullwidth?: boolean
}

/** The site's footer, with one suggestion above it. */
export function NoticeFooter({
  defaultTitle = 'Become a Citizen',
  defaultDescription = 'Join the people funding, voting on and building space projects.',
  defaultButtonText = 'See what you get',
  defaultButtonLink = '/join',
  citizenTitle = HELP_NOTICE.defaultTitle,
  citizenDescription = HELP_NOTICE.defaultDescription,
  citizenButtonText = HELP_NOTICE.defaultButtonText,
  citizenButtonLink = HELP_NOTICE.defaultButtonLink,
  darkBackground = true,
  citizenNotice = false,
  disclaimerOnly = false,
  isFullwidth = false,
}: NoticeFooterProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const isCitizen = useCitizen(selectedChain)
  const forCitizens = Boolean(isCitizen) || citizenNotice

  return (
    <ExpandedFooter
      callToActionTitle={forCitizens ? citizenTitle : defaultTitle}
      callToActionBody={forCitizens ? citizenDescription : defaultDescription}
      callToActionButtonText={forCitizens ? citizenButtonText : defaultButtonText}
      callToActionButtonLink={forCitizens ? citizenButtonLink : defaultButtonLink}
      hasCallToAction={true}
      darkBackground={darkBackground}
      isFullwidth={isFullwidth}
      disclaimerOnly={disclaimerOnly}
    />
  )
}
