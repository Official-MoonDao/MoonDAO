import type { NextApiRequest } from 'next'

/** The Privy access token from the `Authorization` header. */
export function bearerToken(req: NextApiRequest): string | null {
  const header = req.headers.authorization
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null
}

/** The Privy access token from the `Authorization` header or, without one, the request body. */
export function headerOrBodyToken(req: NextApiRequest): string | null {
  if (req.headers.authorization?.startsWith('Bearer ')) return bearerToken(req)
  const token = req.body?.accessToken
  return typeof token === 'string' && token.length > 0 ? token : null
}

export function isValidEvmAddress(value: unknown): value is string {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value)
}
