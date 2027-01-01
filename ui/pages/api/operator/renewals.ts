import { isOperator } from 'middleware/isOperator'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { getETHPrice } from '@/lib/etherscan'
import {
  buildRenewalPipeline,
  expiryClusters,
  type MembershipKind,
} from '@/lib/subscription/renewalPipeline'
import { loadMembershipTerms } from '@/lib/subscription/renewalPipelineRead'

export const config = { maxDuration: 60 }

async function section(kind: MembershipKind, nowSec: number) {
  try {
    const { terms, warnings } = await loadMembershipTerms(kind)
    const pipeline = buildRenewalPipeline(terms, nowSec)
    const details = new Map(terms.map((term) => [term.tokenId, term]))
    return {
      ...pipeline,
      rows: pipeline.rows.map((row) => ({
        ...row,
        website: details.get(row.tokenId)?.website ?? '',
        communications: details.get(row.tokenId)?.communications ?? '',
      })),
      clusters: expiryClusters(pipeline.rows),
      warnings,
    }
  } catch (error) {
    console.error(`[operator/renewals] ${kind} read failed`, error)
    return null
  }
}

/** Who is due to renew and what it is worth. Operators only. */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  res.setHeader('Cache-Control', 'private, no-store')
  const nowSec = Math.floor(Date.now() / 1000)
  const [teams, citizens, price] = await Promise.all([
    section('team', nowSec),
    section('citizen', nowSec),
    getETHPrice().catch(() => 0),
  ])
  if (!teams && !citizens) {
    return res.status(502).json({ error: 'Memberships could not be read. Try again in a minute.' })
  }
  return res.status(200).json({
    asOf: nowSec,
    ethUsd: Number.isFinite(price) && price > 0 ? price : null,
    teams,
    citizens,
  })
}

export default withMiddleware(handler, isOperator)
