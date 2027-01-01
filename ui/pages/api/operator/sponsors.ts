import { isOperator } from 'middleware/isOperator'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import {
  DealConflict,
  deleteDeal,
  getDealRedis,
  importDeals,
  listDeals,
  saveDeal,
  setPitchLive,
} from '@/lib/sponsors/dealStore'
import { parseDeal, parseProspects } from '@/lib/sponsors/deals'

const ID = /^d[0-9a-f]{16}$/

/** The private sponsor pipeline. Operators only. */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const redis = getDealRedis()
  if (!redis) return res.status(503).json({ error: 'Storage is not set up here.' })

  try {
    if (req.method === 'GET') return res.status(200).json({ deals: await listDeals(redis) })

    const body = req.body && typeof req.body === 'object' ? req.body : {}
    if (body.action === 'import') {
      const { deals, errors } = parseProspects(body.prospects)
      if (deals.length === 0) {
        return res.status(400).json({ error: errors[0] ?? 'No prospects found.', errors })
      }
      const result = await importDeals(redis, deals)
      return res.status(200).json({ ...result, errors, deals: await listDeals(redis) })
    }

    const id = typeof body.id === 'string' && ID.test(body.id) ? body.id : null
    if (body.action === 'save') {
      const parsed = parseDeal(body.deal)
      if ('error' in parsed) return res.status(400).json({ error: parsed.error })
      if (body.id !== undefined && !id) return res.status(400).json({ error: 'Unknown deal.' })
      await saveDeal(
        redis,
        parsed.deal,
        id ? { id, seenUpdatedAt: Number(body.updatedAt) } : undefined
      )
    } else if (!id) {
      return res.status(400).json({ error: 'Unknown request.' })
    } else if (body.action === 'share') {
      await setPitchLive(redis, id, true, Number(body.updatedAt))
    } else if (body.action === 'unshare') {
      await setPitchLive(redis, id, false)
    } else if (body.action === 'delete') {
      await deleteDeal(redis, id, Number(body.updatedAt))
    } else {
      return res.status(400).json({ error: 'Unknown request.' })
    }
    return res.status(200).json({ deals: await listDeals(redis) })
  } catch (error) {
    if (error instanceof DealConflict) return res.status(409).json({ error: error.message })
    // Storage errors quote the whole command, private notes included.
    console.error('[operator/sponsors] storage request failed:', (error as Error)?.name)
    return res.status(502).json({ error: 'Sponsors could not be read or saved. Try again.' })
  }
}

export default withMiddleware(handler, isOperator)
