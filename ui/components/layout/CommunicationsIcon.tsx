import { ChatBubbleLeftIcon } from '@heroicons/react/24/outline'
import { isLinkedInUrl } from '@/lib/utils/socialLinks'
import { LinkedinIcon } from '../assets'

type CommunicationsIconProps = {
  url: string
  size?: number
  className?: string
}

/** Teams put any contact link in "communications", so the icon follows the link. */
export default function CommunicationsIcon({ url, size = 20, className }: CommunicationsIconProps) {
  if (isLinkedInUrl(url)) return <LinkedinIcon />
  return <ChatBubbleLeftIcon height={size} width={size} className={className} />
}
