import { NextApiRequest, NextApiResponse } from 'next'
import { getRecentDonations } from '@/lib/mission/recentDonations'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end()

  try {
    const donations = await getRecentDonations()
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120')
    return res.status(200).json({ donations })
  } catch (err) {
    console.error('[recent-donations]', err)
    return res.status(200).json({ donations: [] })
  }
}
