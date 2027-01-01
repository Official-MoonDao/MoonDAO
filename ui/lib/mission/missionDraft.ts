import { isValidYouTubeUrl } from '@/lib/utils/links'

export type MissionData = {
  name: string
  description: string
  infoUri: string
  logoUri: string
  socialLink: string
  tagline: string
  /** US dollars as typed, digits only. */
  fundingGoal: string
  youtubeLink: string
  deadline: string | undefined
  refundsEnabled: boolean
  token: {
    name: string
    symbol: string
    decimals: number
    tradeable: boolean
  }
}

/** What the browser keeps. Older drafts can hold the goal as a number, or not at all. */
export type MissionCache = Omit<MissionData, 'fundingGoal'> & {
  fundingGoal?: string | number
  /** The team chosen in the form, for someone who manages more than one. */
  teamId?: string
  timestamp: number
}

export type MissionField =
  | 'team'
  | 'name'
  | 'tagline'
  | 'logo'
  | 'youtubeLink'
  | 'fundingGoal'
  | 'deadline'
  | 'tokenName'
  | 'tokenSymbol'
  | 'description'

export type MissionErrors = Partial<Record<MissionField, string>>

/** Digits with at most one decimal point, or nothing when that is not a number. */
export function goalFromText(text: string | number | undefined): string {
  const [whole, ...rest] = String(text ?? '')
    .replace(/[^0-9.]/g, '')
    .split('.')
  if (!whole && !rest.join('')) return ''
  return rest.length ? `${whole}.${rest.join('')}` : whole
}

export function missionFromCache(cache: MissionCache | undefined): MissionData {
  return {
    name: cache?.name || '',
    description: cache?.description || '',
    infoUri: cache?.infoUri || '',
    logoUri: cache?.logoUri || '',
    // An early version of the form could store the whole attribute here.
    socialLink: typeof cache?.socialLink === 'string' ? cache.socialLink : '',
    tagline: cache?.tagline || '',
    fundingGoal: goalFromText(cache?.fundingGoal),
    youtubeLink: cache?.youtubeLink || '',
    deadline: cache?.deadline || undefined,
    refundsEnabled: cache?.refundsEnabled ?? true,
    token: cache?.token || { name: '', symbol: '', decimals: 18, tradeable: false },
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** What is missing or wrong on one step of the form, in the order the fields appear. */
export function missionStepErrors(
  step: number,
  mission: MissionData,
  {
    teamCount,
    teamId,
    logoUri,
    teamsLoading = false,
    now = Date.now(),
  }: {
    teamCount: number
    teamId: string | undefined
    logoUri: string | undefined
    teamsLoading?: boolean
    now?: number
  }
): MissionErrors {
  const errors: MissionErrors = {}

  if (step === 0) {
    if (teamsLoading) {
      errors.team = 'Your teams are still loading. Try again in a moment.'
    } else if (teamCount === 0) {
      errors.team = 'You need a team to launch a mission. Create one, or ask to manage one.'
    } else if (teamId === undefined) {
      errors.team = 'Choose a team.'
    }
    if (mission.name.length === 0) errors.name = 'Enter a name for your mission.'
    if (mission.tagline.length === 0) errors.tagline = 'Enter a tagline.'
    if (!logoUri) errors.logo = 'Add a logo.'
    if (mission.youtubeLink.trim() && !isValidYouTubeUrl(mission.youtubeLink)) {
      errors.youtubeLink = 'Enter a full YouTube link, like https://youtube.com/watch?v=…'
    }
  }

  if (step === 1) {
    if (!(Number(mission.fundingGoal) > 0)) {
      errors.fundingGoal = 'Enter how much you want to raise.'
    }
    if (!mission.deadline) {
      errors.deadline = 'Choose a deadline.'
    } else if (new Date(mission.deadline + 'T23:59:59').getTime() <= now + DAY_MS) {
      errors.deadline = 'Choose a day at least 1 day from now.'
    }
    if (mission.token.tradeable) {
      if (mission.token.name.trim().length === 0) errors.tokenName = 'Enter a name for the token.'
      if (mission.token.symbol.trim().length === 0) {
        errors.tokenSymbol = 'Enter a symbol for the token.'
      }
    }
  }

  if (step === 2 && mission.description.length < 10) {
    errors.description = 'Write your mission’s story before you continue.'
  }

  return errors
}
