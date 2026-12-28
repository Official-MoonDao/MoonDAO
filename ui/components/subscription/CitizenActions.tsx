import {
  CheckCircleIcon,
  CircleStackIcon,
  DocumentPlusIcon,
  GlobeAmericasIcon,
  LockClosedIcon,
  PlusIcon,
  RocketLaunchIcon,
  UserIcon,
} from '@heroicons/react/24/outline'
import { usePrivy } from '@privy-io/react-auth'
import Link from 'next/link'
import { ReactNode, useCallback, useEffect, useState } from 'react'
import { TwitterIcon } from '../assets'
import ProfileSection from '../profile/ProfileSection'
import profile from '../profile/Profile.module.css'
import styles from '../profile/Records.module.css'

type CitizenActionsProps = {
  nft: any
  address: string
  incompleteProfile?: boolean
  isTeamMember?: boolean
  mooneyBalance?: number
  vmooneyBalance?: number
}

export default function CitizenActions({
  nft,
  address,
  incompleteProfile,
  isTeamMember,
  mooneyBalance,
  vmooneyBalance,
}: CitizenActionsProps) {
  const { getAccessToken, linkDiscord, user } = usePrivy()

  const [hasMooney, setHasMooney] = useState<boolean>(false)
  const [hasVmooney, setHasVmooney] = useState<boolean>(false)
  // Add these new state variables
  const [isCheckingRoles, setIsCheckingRoles] = useState<boolean>(false)
  const [roleCheckResult, setRoleCheckResult] = useState<string | null>(null)
  const [citizenRoleStatus, setCitizenRoleStatus] = useState<string | null>(null)
  const [voterRoleStatus, setVoterRoleStatus] = useState<string | null>(null)
  const [citizenErrorMessage, setCitizenErrorMessage] = useState<string | null>(null)
  const [voterErrorMessage, setVoterErrorMessage] = useState<string | null>(null)
  const [hasDiscordLinked, setHasDiscordLinked] = useState<boolean>(false)

  useEffect(() => {
    if (mooneyBalance && mooneyBalance > 0) setHasMooney(true)
    if (vmooneyBalance && vmooneyBalance > 0) setHasVmooney(true)
  }, [mooneyBalance, vmooneyBalance])

  // Separate function for just checking roles (when Discord is already linked)
  const performRoleCheck = useCallback(async () => {
    setIsCheckingRoles(true)
    setRoleCheckResult(null)
    setCitizenRoleStatus(null)
    setVoterRoleStatus(null)
    setCitizenErrorMessage(null)
    setVoterErrorMessage(null)

    try {
      const accessToken = await getAccessToken()

      // Check both citizen and voter roles in parallel
      const [citizenResponse, voterResponse] = await Promise.allSettled([
        fetch('/api/discord/@citizen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken }),
        }),
        fetch('/api/discord/@voter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken }),
        }),
      ])

      let citizenSuccess = false
      let voterSuccess = false

      // Process citizen role result
      if (citizenResponse.status === 'fulfilled' && citizenResponse.value.ok) {
        setCitizenRoleStatus('Citizen')
        citizenSuccess = true
      } else {
        setCitizenRoleStatus('Citizen (Not Eligible)')
        // Extract error message from citizen API response
        if (citizenResponse.status === 'fulfilled') {
          try {
            const errorData = await citizenResponse.value.json()
            setCitizenErrorMessage(errorData.error || 'Unknown error occurred')
          } catch {
            setCitizenErrorMessage('Failed to get error details')
          }
        } else {
          setCitizenErrorMessage('Network error - please try again')
        }
      }

      // Process voter role result
      if (voterResponse.status === 'fulfilled' && voterResponse.value.ok) {
        setVoterRoleStatus('Voter')
        voterSuccess = true
      } else {
        setVoterRoleStatus('Voter (Not Eligible)')
        // Extract error message from voter API response
        if (voterResponse.status === 'fulfilled') {
          try {
            const errorData = await voterResponse.value.json()
            setVoterErrorMessage(errorData.error || 'Unknown error occurred')
          } catch {
            setVoterErrorMessage('Failed to get error details')
          }
        } else {
          setVoterErrorMessage('Network error - please try again')
        }
      }

      // Set clean result message
      if (citizenSuccess && voterSuccess) {
        setRoleCheckResult('All Discord roles assigned!')
      } else if (citizenSuccess || voterSuccess) {
        setRoleCheckResult('Some roles assigned')
      } else {
        setRoleCheckResult('Check requirements and try again')
      }
    } catch (error) {
      setRoleCheckResult('Error checking roles. Please try again.')
      setCitizenErrorMessage('Network error - please try again')
      setVoterErrorMessage('Network error - please try again')
      console.error('Error checking Discord roles:', error)
    } finally {
      setIsCheckingRoles(false)
    }
  }, [getAccessToken])

  const checkDiscordRoles = useCallback(async () => {
    // If Discord is not linked, prompt user to link it
    if (!hasDiscordLinked) {
      try {
        setIsCheckingRoles(true)
        setRoleCheckResult(null)
        setCitizenErrorMessage(null)
        setVoterErrorMessage(null)
        // Set a flag in localStorage to track that we're attempting to link Discord
        localStorage.setItem('moondao_discord_linking_attempted', 'true')

        await linkDiscord()
        // After linking, the useEffect will automatically trigger role checking
        setRoleCheckResult('Discord linked! Checking roles...')
      } catch (error) {
        console.error('Error linking Discord:', error)
        setRoleCheckResult('Failed to link Discord. Please try again.')
        // Clear the flag if linking failed
        localStorage.removeItem('moondao_discord_linking_attempted')
      } finally {
        setIsCheckingRoles(false)
      }
      return
    }

    // If Discord is already linked, perform role check
    await performRoleCheck()
  }, [hasDiscordLinked, linkDiscord, performRoleCheck])

  useEffect(() => {
    // Check if user has Discord linked
    if (user?.linkedAccounts) {
      const hasDiscord = user.linkedAccounts.some(
        (acc: any) => acc.type === 'discord_oauth' || acc.type === 'discord'
      )

      // Check if we were attempting to link Discord
      const wasLinkingDiscord = localStorage.getItem('moondao_discord_linking_attempted') === 'true'

      // If Discord was just linked AND we were attempting to link it, automatically check roles
      if (!hasDiscordLinked && hasDiscord && wasLinkingDiscord) {
        // Clear the localStorage flag
        localStorage.removeItem('moondao_discord_linking_attempted')

        setTimeout(() => {
          const checkRolesElement = document.getElementById('check-roles-action')
          if (checkRolesElement) {
            checkRolesElement.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            })
          }
          // Automatically trigger role checking after Discord is linked
          setTimeout(() => {
            performRoleCheck()
          }, 1000) // Additional delay to ensure smooth scrolling completes
        }, 500) // Small delay to ensure the page has fully loaded
      }

      setHasDiscordLinked(hasDiscord)
    }
  }, [user?.linkedAccounts, hasDiscordLinked, performRoleCheck])

  const isOwner = address.toLowerCase() === nft?.owner?.toLowerCase()
  // Undefined until the balances are read. Suggest neither step before then.
  const balancesKnown = mooneyBalance !== undefined && vmooneyBalance !== undefined

  const share = () => {
    // Without the query string, which can hold leftovers such as `?edit=1`.
    const intent = new URLSearchParams({
      url: `${window.location.origin}${window.location.pathname}`,
      text: 'I’m a Citizen of the Space Acceleration Network @OfficialMoonDAO',
    })
    window.open(`https://x.com/intent/tweet?${intent}`, '_blank', 'noopener')
  }

  return (
    <div id="citizen-actions-container" className={profile.section}>
      {isOwner && (
        <ProfileSection title="Next Steps">
          <ul className={styles.tiles}>
            {incompleteProfile && (
              <NextStep
                href="/citizen/edit?from=profile"
                icon={<UserIcon />}
                title="Introduce Yourself"
                text="Add a line about you and where you’re based, so other members can find you."
              />
            )}
            {balancesKnown && !hasMooney && !hasVmooney && (
              <NextStep
                href="/get-mooney"
                icon={<CircleStackIcon />}
                title="Get Mooney"
                text="$MOONEY is our governance token. Swap for it right here on the website."
              />
            )}
            {balancesKnown && hasMooney && !hasVmooney && (
              <NextStep
                href="/lock"
                icon={<LockClosedIcon />}
                title="Lock to Vote"
                text="Lock your MOONEY to get voting power and vote on proposals."
              />
            )}
            <NextStep
              onClick={share}
              icon={<TwitterIcon />}
              title="Share on X"
              text="Post a link to your Citizen profile."
            />
            <NextStep
              href="/proposals"
              icon={<RocketLaunchIcon />}
              title="Create Project"
              text="Submit a proposal to fund your space project."
            />
            <NextStep
              href="/contributions"
              icon={<DocumentPlusIcon />}
              title="Submit Contribution"
              text="Earn from a quarterly pool of ETH and vMOONEY for work you’ve done."
            />
            <NextStep
              href="/network?tab=map"
              icon={<GlobeAmericasIcon />}
              title="Explore Map"
              text="Find other members near you and around the world."
            />
            <NextStep
              id="check-roles-action"
              onClick={checkDiscordRoles}
              disabled={isCheckingRoles}
              icon={<CheckCircleIcon />}
              title={hasDiscordLinked ? 'Check Roles' : 'Link Discord'}
              text={
                isCheckingRoles
                  ? hasDiscordLinked
                    ? 'Checking eligibility…'
                    : 'Linking Discord…'
                  : roleCheckResult ||
                    (hasDiscordLinked
                      ? 'Get Discord roles for your citizenship and vMOONEY.'
                      : 'Link your Discord account to get roles for your citizenship and vMOONEY.')
              }
            >
              {!isCheckingRoles &&
                [
                  [citizenRoleStatus, citizenErrorMessage],
                  [voterRoleStatus, voterErrorMessage],
                ].map(
                  ([status, message]) =>
                    status && (
                      <span key={status} className={styles.tileText}>
                        {message ? `${status}: ${message}` : `${status}: assigned`}
                      </span>
                    )
                )}
            </NextStep>
            {!isTeamMember && (
              <NextStep
                href="/team"
                icon={<PlusIcon />}
                title="Create a Team"
                text="Bring your organization in to post jobs, sell and raise funds."
              />
            )}
          </ul>
        </ProfileSection>
      )}
    </div>
  )
}

type NextStepProps = {
  id?: string
  icon: ReactNode
  title: string
  text: string
  href?: string
  onClick?: () => void
  disabled?: boolean
  children?: ReactNode
}

function NextStep({ id, icon, title, text, href, onClick, disabled, children }: NextStepProps) {
  const content = (
    <>
      {icon}
      <span>
        <span className={styles.tileTitle}>{title}</span>
        <span className={styles.tileText} role={onClick ? 'status' : undefined}>
          {text}
        </span>
        {children}
      </span>
    </>
  )
  return (
    <li id={id}>
      {href ? (
        <Link href={href} className={styles.tile}>
          {content}
        </Link>
      ) : (
        <button type="button" className={styles.tile} onClick={onClick} disabled={disabled}>
          {content}
        </button>
      )}
    </li>
  )
}
