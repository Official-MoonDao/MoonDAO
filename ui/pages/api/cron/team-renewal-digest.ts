import { DEPLOYED_ORIGIN } from 'const/config'
import type { NextApiRequest, NextApiResponse } from 'next'
import { authorizeRenewalCron } from '@/lib/citizen/renewalCronAuth'
import { postDiscordChannelMessage } from '@/lib/discord/postChannelMessage'
import { getETHPrice } from '@/lib/etherscan'
import { buildRenewalPipeline, teamRenewalDigest } from '@/lib/subscription/renewalPipeline'
import { loadMembershipTerms } from '@/lib/subscription/renewalPipelineRead'

export const config = { maxDuration: 60 }

/**
 * Weekly note to operators about Teams due to renew. It goes to the private
 * channel in TEAM_RENEWAL_CHANNEL_ID and never to a Team. Without live=1 it only
 * reports counts. A live run with something to post and no channel fails, so the
 * missing setting is noticed.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ message: 'Method not allowed' })
  }
  const header = req.headers.authorization
  const provided = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined
  const auth = authorizeRenewalCron(process.env.CRON_SECRET, provided)
  if (!auth.ok) return res.status(auth.status).json(auth.body)

  try {
    const [{ terms }, price] = await Promise.all([
      loadMembershipTerms('team'),
      getETHPrice().catch(() => 0),
    ])
    const pipeline = buildRenewalPipeline(terms, Math.floor(Date.now() / 1000))
    const content = teamRenewalDigest(pipeline, DEPLOYED_ORIGIN, price > 0 ? price : null)
    const channelId = process.env.TEAM_RENEWAL_CHANNEL_ID ?? ''
    const configured = /^\d{17,20}$/.test(channelId)
    const live = req.query.live === '1'
    const summary = {
      configured,
      live,
      teams: pipeline.rows.length,
      unread: pipeline.unreadCount,
      nothingDue: content === null,
    }
    if (!content || !live) return res.status(200).json({ ok: true, posted: false, ...summary })
    if (!configured) {
      const message = channelId
        ? 'TEAM_RENEWAL_CHANNEL_ID is not a Discord channel ID'
        : 'TEAM_RENEWAL_CHANNEL_ID is not set'
      return res.status(503).json({ ok: false, posted: false, message, ...summary })
    }
    const result = await postDiscordChannelMessage({ channelId, content })
    if (!result.ok) {
      const message = `Discord post failed: ${result.reason}`
      return res.status(502).json({ ok: false, posted: false, message, ...summary })
    }
    return res.status(200).json({ ok: true, posted: true, ...summary })
  } catch (error) {
    console.error('[team-renewal-digest]', error)
    return res.status(502).json({ ok: false, message: 'Team renewals could not be read' })
  }
}
