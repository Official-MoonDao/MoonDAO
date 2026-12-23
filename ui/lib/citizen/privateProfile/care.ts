import { deleteDraftPhoto } from './photos'
import { errorMessage } from './read'
import { eraseProfile, linkDraft, markSent } from './service'
import { decideCareAction, type CareAction } from './shared'
import { deleteDraft, listDraftUserIds, listProfiles, readDraft } from './store'

/**
 * Daily upkeep of off-chain profiles: finish signups that were paid for but
 * never linked, clear abandoned ones, remind people to renew, and erase
 * profiles a year after citizenship lapsed.
 */

export type CareDeps = {
  now: () => number
  ownedCitizenId: (wallet: string) => Promise<number | null>
  isPlaceholder: (tokenId: number) => Promise<boolean>
  citizenExpiry: (tokenId: number) => Promise<number | null>
  sendMail: (mail: { to: string; subject: string; text: string }) => Promise<void>
  origin: string
}

export type CareReport = {
  linked: number
  abandoned: number
  reminded: number
  warned: number
  erased: number
  /** Citizen ids or step names only. This report is logged. */
  problems: string[]
}

const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })

export function careEmail(
  action: Extract<CareAction, { type: 'renewal-reminder' | 'deletion-warning' }>,
  tokenId: number,
  expiresAt: number,
  origin: string
): { subject: string; text: string } {
  const page = `${origin}/citizen/${tokenId}`
  if (action.type === 'renewal-reminder') {
    return {
      subject: `Your MoonDAO citizenship ends on ${day(expiresAt)}`,
      text: [
        `Your MoonDAO citizenship ends on ${day(expiresAt)}.`,
        '',
        `To keep it for another year, sign in and renew from your profile: ${page}`,
        '',
        'MoonDAO',
      ].join('\n'),
    }
  }
  return {
    subject: 'We will delete your MoonDAO profile in 30 days',
    text: [
      `Your MoonDAO citizenship ended on ${day(
        expiresAt
      )}. We delete profiles a year after that, so yours will be deleted in about 30 days.`,
      '',
      'This removes your name, email, photo, and profile details. Your wallet address, NFT, and payment stay on the blockchain.',
      '',
      `To keep your profile, renew before then: ${page}`,
      'If you don’t want to keep it, you don’t need to do anything.',
      '',
      'MoonDAO',
    ].join('\n'),
  }
}

export async function runProfileCare(deps: CareDeps, deadline = Infinity): Promise<CareReport> {
  const report: CareReport = {
    linked: 0,
    abandoned: 0,
    reminded: 0,
    warned: 0,
    erased: 0,
    problems: [],
  }

  for (const userId of await listDraftUserIds()) {
    if (Date.now() > deadline) return outOfTime(report)
    try {
      const draft = await readDraft(userId)
      if (!draft) {
        // The text expired by itself after 30 days. The photo has to be removed.
        await deleteDraftPhoto(userId)
        await deleteDraft(userId)
        report.abandoned += 1
        continue
      }
      const tokenId = await deps.ownedCitizenId(draft.wallet)
      if (tokenId === null || !(await deps.isPlaceholder(tokenId))) continue
      if (await linkDraft(userId, tokenId, draft.wallet)) report.linked += 1
    } catch (error) {
      report.problems.push(`draft: ${errorMessage(error)}`)
    }
  }

  for (const [tokenId, listed] of await listProfiles()) {
    if (Date.now() > deadline) return outOfTime(report)
    if (listed.status !== 'active') continue
    try {
      const now = Math.floor(deps.now() / 1000)
      const expiresAt = await deps.citizenExpiry(tokenId)
      if (expiresAt === null) {
        report.problems.push(`citizen ${tokenId}: expiry unreadable`)
        continue
      }
      const action = decideCareAction({ expiresAt, now, sent: listed.sent })
      if (action.type === 'none') continue
      if (action.type === 'delete') {
        await eraseProfile(tokenId, deps.now())
        report.erased += 1
        continue
      }
      await deps.sendMail({
        to: listed.email,
        ...careEmail(action, tokenId, expiresAt, deps.origin),
      })
      await markSent(tokenId, action.key, now)
      if (action.type === 'renewal-reminder') report.reminded += 1
      else report.warned += 1
    } catch (error) {
      report.problems.push(`citizen ${tokenId}: ${errorMessage(error)}`)
    }
  }
  return report
}

function outOfTime(report: CareReport): CareReport {
  report.problems.push('ran out of time; the next run continues')
  return report
}
