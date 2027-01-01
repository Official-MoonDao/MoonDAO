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
import Link from 'next/link'
import { ReactNode, useCallback, useEffect, useState } from 'react'
import { usePrivy } from '@/lib/wallet/hooks'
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
  const [isCheckingRoles, setIsCheckingRoles] = useState<boolean>(false)
  const [roleCheckResult, setRoleCheckResult] = useState<string | null>(null)
  const [citizenRoleStatus, setCitizenRoleStatus] = useState<string | null>(null)
  const [voterRoleStatus, setVoterRoleStatus] = useState<string | null>(null)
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

    try {
      const accessToken = await getAccessToken()
      const askFor = (role: string) =>
        fetch(`/api/discord/@${role}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken }),
        })

      // Check both citizen and voter roles in parallel
      const [citizen, voter] = await Promise.all(
        ['citizen', 'voter'].map((role) =>
          askFor(role)
            .then(roleAnswer)
            .catch(() => ROLE_CHECK_FAILED)
        )
      )
      setCitizenRoleStatus(citizen || 'added.')
      setVoterRoleStatus(voter || 'added.')
      setRoleCheckResult(
        !citizen && !voter
          ? 'You have both Discord roles.'
          : citizen && voter
          ? 'No roles were added.'
          : 'One role was added.'
      )
    } catch (error) {
      setRoleCheckResult('We couldn’t check your roles. Try again.')
      console.error('Error checking Discord roles:', error)
    } finally {
      setIsCheckingRoles(false)
    }
  }, [getAccessToken])

  const checkDiscordRoles = useCallback(async () => {
    // If Discord is not linked, prompt user to link it
    if (!hasDiscordLinked) {
      try {
        setRoleCheckResult(null)
        // Set a flag in localStorage to track that we're attempting to link Discord
        localStorage.setItem('moondao_discord_linking_attempted', 'true')

        await linkDiscord()
        // This only opens the window. Once Discord is linked, the effect below checks the roles.
        setRoleCheckResult('Finish linking Discord in the window that opened.')
      } catch (error) {
        console.error('Error linking Discord:', error)
        setRoleCheckResult('Discord wasn’t linked. Try again.')
        // Clear the flag if linking failed
        localStorage.removeItem('moondao_discord_linking_attempted')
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
        <ProfileSection title="Next steps">
          <ul className={styles.tiles}>
            {incompleteProfile && (
              <NextStep
                href="/citizen/edit?from=profile"
                icon={<UserIcon />}
                title="Introduce yourself"
                text="Add a line about you and where you’re based, so other members can find you."
              />
            )}
            {balancesKnown && !hasMooney && !hasVmooney && (
              <NextStep
                href="/get-mooney"
                icon={<CircleStackIcon />}
                title="Get MOONEY"
                text="MOONEY is our governance token. You can swap ETH and other tokens for it here."
              />
            )}
            {balancesKnown && hasMooney && !hasVmooney && (
              <NextStep
                href="/lock"
                icon={<LockClosedIcon />}
                title="Lock MOONEY to vote"
                text="Locking it gives you voting power on proposals."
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
              title="Propose a project"
              text="Ask for funding for your space project."
            />
            <NextStep
              href="/contributions"
              icon={<DocumentPlusIcon />}
              title="Submit a contribution"
              text="Earn from a quarterly pool of ETH and vMOONEY for work you’ve done."
            />
            <NextStep
              href="/network?tab=map"
              icon={<GlobeAmericasIcon />}
              title="Explore the map"
              text="Find other members near you and around the world."
            />
            <NextStep
              id="check-roles-action"
              onClick={checkDiscordRoles}
              disabled={isCheckingRoles}
              icon={<CheckCircleIcon />}
              title={hasDiscordLinked ? 'Get your Discord roles' : 'Link Discord'}
              text={
                isCheckingRoles
                  ? 'Checking your roles…'
                  : roleCheckResult ||
                    (hasDiscordLinked
                      ? 'There is one for Citizens and one for people with voting power.'
                      : 'Link your Discord account to get roles for your citizenship and voting power.')
              }
            >
              {!isCheckingRoles &&
                [
                  ['Citizen', citizenRoleStatus],
                  ['Voter', voterRoleStatus],
                ].map(
                  ([role, status]) =>
                    status && (
                      <span key={role} className={styles.tileText}>
                        {role} role: {status}
                      </span>
                    )
                )}
            </NextStep>
            {!isTeamMember && (
              <NextStep
                href="/team"
                icon={<PlusIcon />}
                title="Create a team"
                text="Bring your organization in to post jobs, sell and raise funds."
              />
            )}
          </ul>
        </ProfileSection>
      )}
    </div>
  )
}

const ROLE_CHECK_FAILED = 'not checked. Try again.'

/** Why a role wasn't given, or '' when it was. */
async function roleAnswer(response: Response): Promise<string> {
  if (response.ok) return ''
  const { error = '' } = await response.json().catch(() => ({}))
  if (/no citizen nft/i.test(error)) return 'your wallets hold no citizenship.'
  if (/no voting power/i.test(error)) return 'your wallets have no voting power.'
  if (/not found in the server/i.test(error)) return 'join the MoonDAO Discord server first.'
  return ROLE_CHECK_FAILED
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
