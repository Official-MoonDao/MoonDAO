import crypto from 'crypto'

const MOONPAY_BUY_HOST = 'https://buy.moonpay.com'
const MOONPAY_BUY_SANDBOX_HOST = 'https://buy-sandbox.moonpay.com'

const isSandboxKey = (secretKey: string) => secretKey.startsWith('sk_test_')

/** Sandbox keys open a fake checkout, so the live site must never use them. */
export function canServeMoonPayWidget(secretKey: string, vercelEnv: string | undefined): boolean {
  return !(vercelEnv === 'production' && isSandboxKey(secretKey))
}

function hmacBase64(secretKey: string, message: string): string {
  return crypto.createHmac('sha256', secretKey).update(message).digest('base64')
}

/**
 * Canonical IP string for MoonPay's `allowedIpAddress` hash. MoonPay hashes the
 * address it observes, so the format must match exactly: dotted-quad IPv4 with
 * no leading zeros, RFC 5952 IPv6, IPv4-mapped addresses unmapped, no ports.
 */
export function canonicalizeIp(raw: string): string | null {
  let ip = raw.trim()
  if (!ip) return null

  const bracketed = ip.match(/^\[([^\]]+)\](?::\d+)?$/)
  if (bracketed) ip = bracketed[1]
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.replace(/:\d+$/, '')

  if (/^::ffff:\d{1,3}(\.\d{1,3}){3}$/i.test(ip)) ip = ip.slice(7)

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const octets = ip.split('.').map(Number)
    if (octets.some((o) => o > 255)) return null
    return octets.join('.')
  }

  if (ip.includes(':')) {
    try {
      return new URL(`http://[${ip}]`).hostname.slice(1, -1)
    } catch {
      return null
    }
  }
  return null
}

/**
 * Build a MoonPay buy-widget URL, bind it to the customer's IP and sign it.
 * `allowedIpAddress` must be inside the signed query string and `signature`
 * must be the last parameter, or MoonPay refuses to load the widget.
 */
export function buildSignedMoonPayUrl({
  publishableKey,
  secretKey,
  customerIp,
  params,
}: {
  publishableKey: string
  secretKey: string
  customerIp: string | null
  params: Record<string, string | undefined>
}): string {
  const host = isSandboxKey(secretKey) ? MOONPAY_BUY_SANDBOX_HOST : MOONPAY_BUY_HOST
  const query = new URLSearchParams({ apiKey: publishableKey })
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value)
  }
  if (customerIp) query.set('allowedIpAddress', hmacBase64(secretKey, customerIp))

  const unsigned = `${host}/?${query.toString()}`
  const signature = hmacBase64(secretKey, new URL(unsigned).search)
  return `${unsigned}&signature=${encodeURIComponent(signature)}`
}
