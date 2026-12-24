import { isNativeContactId } from '@/lib/citizen/contactStore'

const TYPEFORM_RESPONSE_ID_RE = /^[a-z0-9]{1,64}$/

/** A Typeform response id or one of our own contact ids. */
export function isResponseId(value: unknown): value is string {
  if (typeof value !== 'string' || value !== value.trim()) return false
  return TYPEFORM_RESPONSE_ID_RE.test(value) || isNativeContactId(value)
}

/** One of the forms whose answers a citizen or team can read back. */
export function isContactFormId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    [
      process.env.NEXT_PUBLIC_TYPEFORM_TEAM_FORM_ID,
      process.env.NEXT_PUBLIC_TYPEFORM_TEAM_EMAIL_FORM_ID,
      process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_FORM_ID,
      process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_SHORT_FORM_ID,
      process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_EMAIL_FORM_ID,
    ]
      .filter(Boolean)
      .includes(value)
  )
}
