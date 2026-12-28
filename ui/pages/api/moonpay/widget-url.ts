import { getTrustedClientIp, ipRateLimit, rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import { NextApiRequest, NextApiResponse } from 'next'
import { getCountryFromHeaders } from '@/lib/geo'
import {
  buildSignedMoonPayUrl,
  canonicalizeIp,
  canServeMoonPayWidget,
} from '@/lib/moonpay/signWidgetUrl'
import { moonPayCurrencyCode } from '@/lib/moonpay/widget'
import type { OnrampAsset } from '@/lib/onramp/assets'
import { defaultFiatCurrencyForCountry } from '@/lib/onramp/fiatCurrency'
import { getPrivyUserData } from '@/lib/privy'

const MAX_AMOUNT: Record<OnrampAsset, number> = { ETH: 5, USDC: 10_000 }

function getAccessTokenFromReq(req: NextApiRequest): string | null {
  const authHeader = req.headers.authorization
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim()
  }
  return null
}

function isValidEvmAddress(addr: unknown): addr is string {
  return typeof addr === 'string' && /^0x[0-9a-fA-F]{40}$/.test(addr)
}

function verifiedEmail(userData: any): string | undefined {
  const accounts: any[] = userData?.linked_accounts ?? []
  const email = accounts.find((a) => a.type === 'email')?.address
  const google = accounts.find((a) => a.type === 'google_oauth')?.email
  return email || google || undefined
}

function customerIp(req: NextApiRequest): string | null {
  const trueClientIp = (req.headers['true-client-ip'] as string | undefined)?.trim()
  return canonicalizeIp(trueClientIp || getTrustedClientIp(req))
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const publishableKey = process.env.MOONPAY_PUBLISHABLE_KEY
  const secretKey = process.env.MOONPAY_SECRET_KEY
  if (!publishableKey || !secretKey) {
    return res.status(503).json({ error: 'MoonPay checkout is not configured.' })
  }
  // The buyer then gets Privy's MoonPay checkout, which is always live.
  if (!canServeMoonPayWidget(secretKey, process.env.VERCEL_ENV)) {
    console.error('[moonpay] sandbox keys are set in production; using the Privy checkout')
    return res.status(503).json({ error: 'MoonPay checkout is not configured.' })
  }

  const { walletAddress, chainId, asset, amount, baseCurrencyCode } = (req.body || {}) as Record<
    string,
    unknown
  >
  if (!isValidEvmAddress(walletAddress)) {
    return res.status(400).json({ error: 'A valid wallet address is required.' })
  }
  if (asset !== 'ETH' && asset !== 'USDC') {
    return res.status(400).json({ error: 'Unsupported asset.' })
  }
  const currencyCode = moonPayCurrencyCode(Number(chainId), asset)
  if (!currencyCode) {
    return res.status(400).json({ error: "MoonPay can't deliver to this network." })
  }
  const cryptoAmount = Number(amount)
  if (!Number.isFinite(cryptoAmount) || cryptoAmount <= 0 || cryptoAmount > MAX_AMOUNT[asset]) {
    return res.status(400).json({ error: 'Enter a valid amount.' })
  }

  const accessToken = getAccessTokenFromReq(req)
  if (!accessToken) {
    return res.status(401).json({ error: 'You must be signed in to buy crypto.' })
  }
  const privyUser = await getPrivyUserData(accessToken, { allowGuest: true })
  if (!privyUser?.userData?.id) {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' })
  }
  const ownsWallet = privyUser.walletAddresses
    .map((a) => a.toLowerCase())
    .includes(walletAddress.toLowerCase())
  if (!ownsWallet) {
    return res.status(403).json({ error: 'This wallet does not belong to your account.' })
  }

  const requestedCurrency =
    typeof baseCurrencyCode === 'string' && /^[a-z]{3}$/.test(baseCurrencyCode.trim().toLowerCase())
      ? baseCurrencyCode.trim().toLowerCase()
      : defaultFiatCurrencyForCountry(getCountryFromHeaders(req))

  const url = buildSignedMoonPayUrl({
    publishableKey,
    secretKey,
    customerIp: customerIp(req),
    params: {
      currencyCode,
      walletAddress,
      quoteCurrencyAmount: asset === 'USDC' ? cryptoAmount.toFixed(2) : cryptoAmount.toFixed(6),
      baseCurrencyCode: requestedCurrency,
      email: verifiedEmail(privyUser.userData),
      externalCustomerId: privyUser.userData.id,
      theme: 'dark',
    },
  })

  return res.status(200).json({ url })
}

export default withMiddleware(handler, rateLimit, ipRateLimit('moonpay-widget', 30, '1 h'))
