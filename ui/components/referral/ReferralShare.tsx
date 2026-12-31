import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { inviteLink } from '@/lib/citizen/referralTrial'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import { SHARE_ICONS } from '@/components/referral/shareIcons'
import styles from './Referral.module.css'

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

  return (
    <div className={styles.share}>
      <div className={styles.linkRow}>
        <input
          readOnly
          value={link}
          aria-label="Your invite link"
          onFocus={(event) => event.currentTarget.select()}
          className={form.field}
        />
        <button type="button" onClick={copyLink} disabled={!link} className={home.button}>
          Copy link
        </button>
      </div>
      <div className={styles.ways} aria-label="Share your invite link" role="group">
        {shareTargets(link).map(({ label, href }) => (
          <a
            key={label}
            // Until the link is known there is nothing to share.
            href={link ? href : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label === 'Email' ? 'Share by email' : `Share on ${label}`}
            title={label}
            className={styles.way}
          >
            {SHARE_ICONS[label]}
          </a>
        ))}
        {canShare && (
          <button
            type="button"
            aria-label="More ways to share"
            title="More"
            className={styles.way}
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
