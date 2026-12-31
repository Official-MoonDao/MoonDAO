import type { NextApiRequest, NextApiResponse } from 'next'
import { isArchiveConfigured } from '@/lib/contributions/archive'
import { entryToFeedContribution, getContributions } from '@/lib/contributions/getContributions'
import { getOnchainFeedContributions } from '@/lib/contributions/getOnchainContributions'
import {
  readSheetContributions,
  type Contribution,
} from '@/lib/contributions/getSheetContributions'

export type { Contribution }

function time(c: Contribution): number {
  const t = new Date(c.timestamp).getTime()
  return Number.isNaN(t) ? 0 : t
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' })
  }

  try {
    // Once the private archive is set up it replaces the published sheet, and
    // the feed is every contribution from both stores.
    if (isArchiveConfigured()) {
      try {
        const contributions = (await getContributions()).map(entryToFeedContribution)
        res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
        return res.status(200).json({ contributions })
      } catch (err) {
        console.error('[contributions/feed] archive read failed, using the sheet', err)
      }
    }

    // While the Google Form is still open, show both sources. The onchain read
    // is empty until the table is deployed, and one failed read must not hide
    // the other source.
    const reads = await Promise.allSettled([
      getOnchainFeedContributions(),
      readSheetContributions(),
    ])
    const contributions: Contribution[] = []
    let failure: unknown
    for (const read of reads) {
      if (read.status === 'fulfilled') contributions.push(...read.value)
      else {
        failure = read.reason
        console.error('[contributions/feed] a source could not be read', read.reason)
      }
    }
    // An empty list would read as "nobody has submitted anything", and be cached as that.
    if (failure && contributions.length === 0) throw failure
    contributions.sort((a, b) => time(b) - time(a))

    // Half a list is worth showing, but not worth keeping.
    if (failure) {
      res.setHeader('Cache-Control', 's-maxage=15')
      return res.status(200).json({ contributions })
    }

    // Cache for 5 minutes
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    return res.status(200).json({ contributions })
  } catch (error) {
    console.error('[contributions/feed]', error)
    return res.status(500).json({
      message: 'Failed to fetch contributions',
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
}
