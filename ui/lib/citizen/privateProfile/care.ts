import { deleteDraftPhoto } from './photos'
import { errorMessage } from './read'
import { eraseProfile, linkDraft, markRefused, markSent, setEndedAt } from './service'
import { decideCareAction, type CareAction } from './shared'
import {
  deleteDraft,
  listDraftUserIds,
  listProfiles,
  readCarePosition,
  readDraft,
  saveCarePosition,
  type CareList,
} from './store'

/**
 * Daily upkeep of off-chain profiles: finish signups that were paid for but
 * never linked, clear abandoned ones, remind people to renew, and erase
 * profiles a year after citizenship lapsed.
 */

/** After this many refusals the address counts as warned, so its data can still be deleted. */
export const MAX_REFUSALS = 3

export type CareDeps = {
  now: () => number
  ownedCitizenId: (wallet: string) => Promise<number | null>
  isPlaceholder: (tokenId: number) => Promise<boolean>
  /** 0 when the citizenship was cancelled, null when it cannot be read. */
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

/**
 * The mail server said this address does not exist. Every other failure (an
 * outage, a sending limit, a bad password) says nothing about the address.
 */
export function isUnknownAddress(error: unknown): boolean {
  const { code, response } = (error ?? {}) as { code?: string; response?: string }
  return code === 'EENVELOPE' && /\b5\.1\.(1|2|3|6|10)\b/.test(response ?? '')
}

/**
 * Works through a list until `deadline`, starting where the last run stopped.
 * Without that, a long list would never get past the same first entries.
 */
async function eachInTurn(
  list: CareList,
  ids: string[],
  deadline: number,
  report: CareReport,
  task: (id: string) => Promise<void>
) {
  const last = await readCarePosition(list)
  const sorted = [...ids].sort()
  const start = last === null ? 0 : sorted.findIndex((id) => id > last)
  const queue = start > 0 ? [...sorted.slice(start), ...sorted.slice(0, start)] : sorted
  let done: string | null = null
  for (const id of queue) {
    if (Date.now() > deadline) {
      if (done !== null) await saveCarePosition(list, done)
      report.problems.push(`${list}: ran out of time; the next run continues`)
      return
    }
    await task(id)
    done = id
  }
  if (last !== null) await saveCarePosition(list, null)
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

  // Drafts get half the time, so a pile of them can't hold up deletions.
  const startedAt = Date.now()
  const draftDeadline = startedAt + (deadline - startedAt) / 2
  await eachInTurn('drafts', await listDraftUserIds(), draftDeadline, report, async (userId) => {
    try {
      const draft = await readDraft(userId)
      if (!draft) {
        // The text expired by itself after 30 days. The photo has to be removed.
        await deleteDraftPhoto(userId)
        await deleteDraft(userId)
        report.abandoned += 1
        return
      }
      const tokenId = await deps.ownedCitizenId(draft.wallet)
      if (tokenId === null || !(await deps.isPlaceholder(tokenId))) return
      if (await linkDraft(userId, tokenId, draft.wallet)) report.linked += 1
    } catch (error) {
      report.problems.push(`draft: ${errorMessage(error)}`)
    }
  })

  const profiles = await listProfiles()
  await eachInTurn('profiles', [...profiles.keys()].map(String), deadline, report, async (id) => {
    const tokenId = Number(id)
    const listed = profiles.get(tokenId)
    if (listed?.status !== 'active') return
    try {
      const now = Math.floor(deps.now() / 1000)
      const onChain = await deps.citizenExpiry(tokenId)
      if (onChain === null) {
        report.problems.push(`citizen ${tokenId}: expiry unreadable`)
        return
      }
      const endedAt = onChain === 0 ? listed.endedAt ?? now : undefined
      if (endedAt !== listed.endedAt) await setEndedAt(tokenId, endedAt)
      const expiresAt = endedAt ?? onChain

      const action = decideCareAction({ expiresAt, now, sent: listed.sent })
      if (action.type === 'none') return
      if (action.type === 'delete') {
        await eraseProfile(tokenId, deps.now())
        report.erased += 1
        return
      }
      try {
        await deps.sendMail({
          to: listed.email,
          ...careEmail(action, tokenId, expiresAt, deps.origin),
        })
      } catch (error) {
        // A mail server's reply can repeat the address, and this report is logged.
        if (!isUnknownAddress(error)) {
          const code = (error as { code?: string } | null)?.code ?? 'unknown error'
          report.problems.push(`citizen ${tokenId}: email not sent (${code})`)
          return
        }
        await markRefused(tokenId, action.key)
        if ((listed.refused?.[action.key] ?? 0) + 1 >= MAX_REFUSALS) {
          await markSent(tokenId, action.key, now)
        }
        report.problems.push(`citizen ${tokenId}: email address refused`)
        return
      }
      await markSent(tokenId, action.key, now)
      if (action.type === 'renewal-reminder') report.reminded += 1
      else report.warned += 1
    } catch (error) {
      report.problems.push(`citizen ${tokenId}: ${errorMessage(error)}`)
    }
  })
  return report
}
