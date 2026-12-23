import { subscribeEmailToKit } from '@/lib/convert-kit/kitSubscribe'
import { createMoonDaoGmailTransport, opEmail } from '@/lib/nodemailer/nodemailer'

const KIT_API = 'https://api.kit.com/v4'
/** Same value as CK_NEWSLETTER_FORM_ID. */
const NEWSLETTER_FORM_ID = '3715552'

type KitSubscriber = { id: number; state?: string }

const isProduction = () => process.env.NEXT_PUBLIC_ENV === 'prod'

/**
 * Called only for someone who ticked the newsletter box. Resolves to false when
 * the address was already subscribed, so it is not ours to remove later.
 */
export async function addToKit(email: string): Promise<boolean> {
  const apiKey = process.env.CONVERT_KIT_API_KEY
  if (!apiKey || !isProduction()) return false
  const known = await findInKit(email)
  if (known.some(({ state }) => state === 'active')) return false
  const result = await subscribeEmailToKit({ email, formId: NEWSLETTER_FORM_ID, apiKey })
  if (!result.ok) throw new Error(`Kit subscribe failed: HTTP ${result.status}`)
  return true
}

const v4Key = () => process.env.CONVERT_KIT_V4_API_KEY || process.env.CONVERT_KIT_API_KEY

async function findInKit(email: string): Promise<KitSubscriber[]> {
  const apiKey = v4Key()
  if (!apiKey) {
    if (isProduction()) throw new Error('Kit is not configured')
    return []
  }
  const found = await fetch(
    `${KIT_API}/subscribers?status=all&email_address=${encodeURIComponent(email)}`,
    { headers: { Accept: 'application/json', 'X-Kit-Api-Key': apiKey } }
  )
  if (!found.ok) throw new Error(`Kit lookup failed: HTTP ${found.status}`)
  const { subscribers = [] } = (await found.json()) as { subscribers?: KitSubscriber[] }
  return subscribers
}

/** Throws when Kit cannot confirm, so callers retry instead of reporting success. */
export async function unsubscribeFromKit(email: string): Promise<KitSubscriber[]> {
  const subscribers = await findInKit(email)
  for (const subscriber of subscribers) {
    if (subscriber.state !== 'active') continue
    const res = await fetch(`${KIT_API}/subscribers/${subscriber.id}/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kit-Api-Key': v4Key() ?? '' },
      body: '{}',
    })
    if (!res.ok) throw new Error(`Kit unsubscribe failed: HTTP ${res.status}`)
  }
  return subscribers
}

/**
 * Takes an erased citizen off the mailing list. Kit's API can unsubscribe but
 * not delete, so a person is asked to finish the deletion in Kit.
 */
export async function removeFromKit(tokenId: number, email: string): Promise<void> {
  for (const { id } of await unsubscribeFromKit(email)) {
    await createMoonDaoGmailTransport().sendMail({
      from: opEmail,
      to: opEmail,
      subject: `Delete Kit subscriber ${id} (profile erased)`,
      text: [
        `Citizen #${tokenId} had their profile erased. They are unsubscribed in Kit, but Kit's API cannot delete them.`,
        '',
        `Please delete subscriber ${id} in Kit: https://app.kit.com/subscribers/${id}`,
      ].join('\n'),
    })
  }
}
