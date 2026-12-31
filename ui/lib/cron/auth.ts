import type { NextApiRequest } from 'next'

export function authorizeCronRequest(args: {
  production: boolean
  expectedSecret: string | undefined
  providedSecret: string | undefined
}): { ok: true } | { ok: false; status: 401 | 503; message: string } {
  if (args.production && !args.expectedSecret) {
    return { ok: false, status: 503, message: 'CRON_SECRET is not configured' }
  }
  if (args.expectedSecret && args.providedSecret !== args.expectedSecret) {
    return { ok: false, status: 401, message: 'Unauthorized' }
  }
  return { ok: true }
}

export function cronSecretFromRequest(req: NextApiRequest): string | undefined {
  const first = (value: string | string[] | undefined): string | undefined =>
    Array.isArray(value) ? value[0] : value
  const authHeader = first(req.headers.authorization)
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined
  return bearer || first(req.headers['x-cron-secret']) || first(req.query.secret)
}
