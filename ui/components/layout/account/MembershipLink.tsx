import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { citizenActions } from '@/lib/navigation/citizenActions'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { NavLink } from '../NavLink'
import RetryMembership from './RetryMembership'

type MembershipLinkProps = {
  className: string
  noteClassName: string
  onNavigate?: () => void
}

function profileHref(citizen: any): string | null {
  const id = citizen?.metadata?.id
  const name = citizen?.metadata?.name
  if (name) return `/citizen/${generatePrettyLinkWithId(name, id)}`
  return id != null && id !== '' ? `/citizen/${id}` : null
}

/** The signed-in visitor's own profile and settings, or how to become a Citizen. */
export default function MembershipLink({
  className,
  noteClassName,
  onNavigate,
}: MembershipLinkProps) {
  const { citizen, expiredCitizen, isExpired, isLoading, lookupFailed } = useContext(CitizenContext)
  const profile = profileHref(citizen)

  let first: React.ReactNode = null
  if (profile) {
    first = (
      <NavLink href={profile} className={className} onClick={onNavigate}>
        Your profile
      </NavLink>
    )
  } else if (isExpired) {
    // This wallet already holds the token, so it needs the renewal prompt that
    // /dashboard raises and not the mint flow.
    first = (
      <NavLink href="/dashboard" className={className} onClick={onNavigate}>
        Extend Citizenship
      </NavLink>
    )
  } else if (!citizen && lookupFailed) {
    first = <RetryMembership className={noteClassName} />
  } else if (!citizen && isLoading) {
    first = <p className={noteClassName}>Checking your membership…</p>
  } else if (!citizen) {
    first = (
      <NavLink href="/citizen" className={className} onClick={onNavigate}>
        Become a Citizen
      </NavLink>
    )
  }

  return (
    <>
      {first}
      {citizenActions(citizen, expiredCitizen).map((action) => (
        <NavLink key={action.href} href={action.href} className={className} onClick={onNavigate}>
          {action.name}
        </NavLink>
      ))}
    </>
  )
}
