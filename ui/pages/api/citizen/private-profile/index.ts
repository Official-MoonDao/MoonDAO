import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { findOwnPrivateCitizen } from '@/lib/citizen/privateProfile/owner'
import { deleteDraftPhoto } from '@/lib/citizen/privateProfile/photos'
import { errorMessage } from '@/lib/citizen/privateProfile/read'
import { ownedCitizenId, readCaller } from '@/lib/citizen/privateProfile/request'
import {
  eraseProfile,
  mustUnsubscribeThemselves,
  toOwnProfile,
  updateProfile,
} from '@/lib/citizen/privateProfile/service'
import { PRIVACY_NOTICE_VERSION, validatePrivateProfile } from '@/lib/citizen/privateProfile/shared'
import {
  deleteDraft,
  europeSignupReady,
  profileStorageReady,
  readDraft,
  saveDraft,
} from '@/lib/citizen/privateProfile/store'
import { resolveSignupCountry } from '@/lib/geo/citizenSignup'
import { getSignupCountry } from '@/lib/geo/signupCountry'

export const config = { api: { bodyParser: { sizeLimit: '32kb' } } }

/**
 * A citizen's own off-chain profile. Everything is scoped to the signed-in
 * person and to a token their wallet holds on-chain; nothing here takes an id.
 *
 * POST   save the signup before paying
 * GET    read it (`?download=1` returns everything we hold)
 * PATCH  edit it
 * DELETE erase it
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (!profileStorageReady()) return res.status(503).json({ error: 'Not available yet.' })

  try {
    const caller = await readCaller(req)
    if (!caller) return res.status(401).json({ error: 'Please sign in again.' })

    if (req.method === 'POST') {
      const country = resolveSignupCountry(await getSignupCountry(req), req.body?.statedCountry)
      if (!europeSignupReady()) {
        return res.status(451).json({ error: 'Citizenship is not available in your region yet.' })
      }
      const wallet = String(req.body?.wallet ?? '').toLowerCase()
      if (!caller.wallets.includes(wallet)) {
        return res.status(403).json({ error: 'That wallet is not linked to your account.' })
      }
      const parsed = validatePrivateProfile(req.body?.profile)
      if (!parsed.ok) return res.status(400).json({ error: parsed.error })
      if ((await ownedCitizenId(wallet)) !== null) {
        return res.status(409).json({ error: 'This wallet already has a citizenship.' })
      }
      const previous = await readDraft(caller.userId)
      const now = Date.now()
      // The photo is uploaded next. Drop an earlier attempt's photo first, so
      // one the person has since removed can never reappear.
      if (previous?.photo) await deleteDraftPhoto(caller.userId)
      await saveDraft(caller.userId, {
        ...parsed.value,
        wallet,
        country,
        photo: false,
        emailVerified: caller.emails.includes(parsed.value.email.toLowerCase()),
        noticeVersion: PRIVACY_NOTICE_VERSION,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      })
      return res.status(200).json({ ok: true })
    }

    if (!['GET', 'PATCH', 'DELETE'].includes(req.method ?? '')) {
      return res.status(405).json({ error: 'Method not allowed' })
    }

    const own = await findOwnPrivateCitizen(caller)

    if (req.method === 'GET') {
      if (!own) return res.status(200).json({ state: 'none' })
      const { tokenId, record } = own
      if (record?.status !== 'active') {
        return res.status(200).json({ state: record ? 'erased' : 'empty', tokenId })
      }
      const profile = toOwnProfile(tokenId, record)
      if (req.query.download !== '1') {
        return res.status(200).json({ state: 'active', tokenId, profile })
      }
      const { photoId, status, ...held } = record
      return res.status(200).json({ tokenId, ...held, photo: profile.image || null })
    }

    if (!own) return res.status(404).json({ error: 'No private profile found.' })
    const active = own.record?.status === 'active' ? own.record : null

    if (req.method === 'PATCH') {
      const parsed = validatePrivateProfile(req.body)
      if (!parsed.ok) return res.status(400).json({ error: parsed.error })
      const saved = await updateProfile(own.tokenId, active, parsed.value, {
        wallet: own.wallet,
        country: await getSignupCountry(req),
        emailVerified: caller.emails.includes(parsed.value.email.toLowerCase()),
      })
      if (!saved) return res.status(409).json({ error: 'This profile was just deleted.' })
      return res.status(200).json({
        state: 'active',
        tokenId: own.tokenId,
        profile: toOwnProfile(own.tokenId, saved),
        unsubscribeByLink: mustUnsubscribeThemselves(active, parsed.value),
      })
    }

    // The waiting signup goes first, so nothing can link it again afterward.
    await deleteDraftPhoto(caller.userId)
    await deleteDraft(caller.userId)
    await eraseProfile(own.tokenId)
    return res.status(200).json({
      state: 'erased',
      tokenId: own.tokenId,
      unsubscribeByLink: mustUnsubscribeThemselves(active, null),
    })
  } catch (error) {
    console.error(`[private-profile] ${req.method} failed:`, errorMessage(error))
    return res.status(503).json({ error: 'Something went wrong. Please try again.' })
  }
}

export default withMiddleware(handler, rateLimit, authMiddleware)
