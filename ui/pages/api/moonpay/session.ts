import { getTrustedClientIp, ipRateLimit, rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import { NextApiRequest, NextApiResponse } from 'next'
import { getPrivyUserData } from '@/lib/privy'

const MOONPAY_SESSIONS_URL = 'https://api.moonpay.com/platform/v1/sessions'

function getAccessTokenFromReq(req: NextApiRequest): string | null {
  const authHeader = req.headers.authorization
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim()
  }
  return null
}

function verifiedEmail(userData: any): string | undefined {
  const accounts: any[] = userData?.linked_accounts ?? []
  const email = accounts.find((a) => a.type === 'email')?.address
  const google = accounts.find((a) => a.type === 'google_oauth')?.email
  return email || google || undefined
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const secretKey = process.env.MOONPAY_SECRET_KEY
  if (!secretKey) {
    return res.status(503).json({ error: 'MoonPay checkout is not configured.' })
  }

  const accessToken = getAccessTokenFromReq(req)
  if (!accessToken) {
    return res.status(401).json({ error: 'You must be signed in to buy crypto.' })
  }
  const privyUser = await getPrivyUserData(accessToken, { allowGuest: true })
  if (!privyUser?.userData?.id) {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' })
  }

  const deviceIp = getTrustedClientIp(req)
  const email = verifiedEmail(privyUser.userData)

  try {
    const moonPayRes = await fetch(MOONPAY_SESSIONS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': secretKey },
      body: JSON.stringify({
        externalCustomerId: privyUser.userData.id,
        deviceIp,
        ...(email ? { email } : {}),
      }),
    })
    const body = await moonPayRes.json().catch(() => null)
    if (!moonPayRes.ok || typeof body?.sessionToken !== 'string') {
      console.error('[api/moonpay/session] MoonPay rejected session', moonPayRes.status, body?.code)
      return res.status(502).json({ error: 'Could not start MoonPay. Please try again.' })
    }
    return res.status(200).json({ sessionToken: body.sessionToken })
  } catch {
    console.error('[api/moonpay/session] MoonPay request failed')
    return res.status(502).json({ error: 'Could not reach MoonPay. Please try again.' })
  }
}

export default withMiddleware(handler, rateLimit, ipRateLimit('moonpay-session', 20, '1 h'))
