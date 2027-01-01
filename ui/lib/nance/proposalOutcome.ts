/** Where an old proposal stands, in the words the project page uses. */
export function proposalOutcome(status: string, voteState?: string): string {
  switch (status) {
    case 'Approved':
      return 'Approved'
    case 'Cancelled':
      return 'Not approved'
    case 'Archived':
      return 'Closed'
    case 'Voting':
      return voteState === 'closed' ? 'Voting has closed' : 'Voting is open'
    case 'Temperature Check':
      return 'In Senate vote'
    case 'Discussion':
      return 'In discussion'
    default:
      return status
  }
}

/** Colors "For" and "Against". Other votes have choices of their own, which take no side. */
export function voteChoiceTone(choice: string): 'for' | 'against' | undefined {
  const word = choice.trim().toLowerCase()
  if (word === 'for' || word === 'yes') return 'for'
  if (word === 'against' || word === 'no') return 'against'
  return undefined
}
