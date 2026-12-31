import { isOffchainCitizen } from '@/lib/citizen/privateProfile/client'
import { CITIZEN_ACTIONS, type NavItem } from './nav-config'

/**
 * Account menu links for a citizen. Someone whose citizenship ended keeps
 * Settings if we hold their data, so they can still download or delete it.
 */
export function citizenActions(citizen: any, expiredCitizen: any): NavItem[] {
  if (citizen) return CITIZEN_ACTIONS
  if (!isOffchainCitizen(expiredCitizen)) return []
  return CITIZEN_ACTIONS.filter(({ href }) => href === '/citizen/settings')
}
