import { authMiddleware } from 'middleware/authMiddleware'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import {
  isNativeContactId,
  mayAccessNativeContact,
  readCitizenContact,
  saveCitizenContact,
  updateCitizenContactEmail,
  validateCitizenContactInput,
} from '@/lib/citizen/contactStore'
import { getPrivyUserData } from '@/lib/privy'
import { hasAccessToResponse } from '@/lib/typeform/hasAccessToResponse'

/** POST saves a new contact. PUT changes the email of one the caller owns. */

async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate')

  if (req.method !== 'POST' && req.method !== 'PUT') {
    return res.status(405).json({ message: 'Method Not Allowed' })
  }

  let body: Record<string, unknown> = {}
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body)
      if (parsed && typeof parsed === 'object') body = parsed
    } catch {
      return res.status(400).json({ message: 'Invalid request body' })
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>
  }

  const validated = validateCitizenContactInput({
    name: body.name,
    email: body.email,
  })
  if (!validated.ok) {
    return res.status(400).json({ message: validated.error })
  }

  const contactId = body.contactId
  if (req.method === 'PUT' && !isNativeContactId(contactId)) {
    return res.status(400).json({ message: 'Invalid contact' })
  }

  const header = req.headers.authorization
  const accessToken =
    typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  const privyUser = accessToken ? await getPrivyUserData(accessToken) : null
  if (!privyUser?.userId) {
    return res.status(401).json({ message: 'Invalid access token' })
  }

  try {
    if (req.method === 'PUT' && isNativeContactId(contactId)) {
      const [access, contact] = await Promise.all([
        hasAccessToResponse(privyUser.walletAddresses, contactId.trim()),
        readCitizenContact(contactId),
      ])
      if (
        !mayAccessNativeContact({
          indexedOnChain: access.indexed === true,
          onChainAccess: access.hasAccess,
          ownerPrivyUserId: contact?.ownerPrivyUserId,
          callerPrivyUserId: privyUser.userId,
        })
      ) {
        return res.status(403).json({ message: 'We could not confirm this is your profile. Please try again.' })
      }
      const { email } = await updateCitizenContactEmail({
        contactId,
        name: validated.name,
        email: validated.email,
        ownerPrivyUserId: privyUser.userId,
      })
      return res.status(200).json({ contactId, email })
    }

    const { contactId: savedId } = await saveCitizenContact({
      name: validated.name,
      email: validated.email,
      ownerPrivyUserId: privyUser.userId,
    })
    return res.status(200).json({ contactId: savedId })
  } catch (error) {
    console.error(
      '[citizen-contact] Failed to store contact record:',
      error instanceof Error ? error.message : 'Unknown error'
    )
    return res
      .status(500)
      .json({ message: 'Could not save your profile right now. Please try again.' })
  }
}

export default withMiddleware(handler, authMiddleware)
