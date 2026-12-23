import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { inviteLink } from '@/lib/citizen/referralTrial'
import { SHARE_ICONS } from '@/components/referral/shareIcons'

const SHARE_TEXT =
  "I'm giving you a free month at MoonDAO, the Internet's Space Program. Come build the future of space with me."

function shareTargets(link: string) {
  const url = encodeURIComponent(link)
  const text = encodeURIComponent(SHARE_TEXT)
  const both = encodeURIComponent(`${SHARE_TEXT} ${link}`)
  return [
    { label: 'X', href: `https://x.com/intent/post?text=${text}&url=${url}` },
    { label: 'WhatsApp', href: `https://wa.me/?text=${both}` },
    { label: 'Telegram', href: `https://t.me/share/url?url=${url}&text=${text}` },
    { label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${url}` },
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${url}` },
    {
      label: 'Email',
      href: `mailto:?subject=${encodeURIComponent('A free month at MoonDAO')}&body=${both}`,
    },
  ]
}

/** A citizen's permanent invite link with copy and share buttons. */
export default function ReferralShare({ citizenId, name }: { citizenId: string; name: string }) {
  const [link, setLink] = useState('')
  const [canShare, setCanShare] = useState(false)

  useEffect(() => {
    setLink(inviteLink(window.location.origin, { id: citizenId, name }))
    setCanShare(typeof navigator.share === 'function')
  }, [citizenId, name])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Invite link copied.')
    } catch {
      toast.error('Could not copy the link. Select it and copy it by hand.')
    }
  }

  const buttonClass =
    'flex aspect-square w-10 min-w-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:scale-110 hover:bg-white/20'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <input
          readOnly
          value={link}
          aria-label="Your invite link"
          onFocus={(event) => event.currentTarget.select()}
          className="min-w-0 flex-1 truncate rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-slate-300"
        />
        <button
          type="button"
          onClick={copyLink}
          className="gradient-2 referral-shine relative overflow-hidden whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-white"
        >
          Copy link
        </button>
      </div>
      <div className="flex gap-1.5" aria-label="Share your invite link" role="group">
        {shareTargets(link).map(({ label, href }) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Share by ${label}`}
            title={label}
            className={buttonClass}
          >
            {SHARE_ICONS[label]}
          </a>
        ))}
        {canShare && (
          <button
            type="button"
            aria-label="More ways to share"
            title="More"
            className={buttonClass}
            onClick={() => {
              // Rejects when the person closes the share sheet.
              navigator.share({ text: SHARE_TEXT, url: link }).catch(() => {})
            }}
          >
            {SHARE_ICONS.More}
          </button>
        )}
      </div>
    </div>
  )
}
