import {
  SPONSORED_PRIZES,
  SPONSOR_PACKAGES,
  formatUSD,
  type SponsorPackage,
  type SponsoredPrize,
} from 'const/prizeSponsorship'

/**
 * Sponsor pipeline rules. No network calls. Prospect data is private to
 * operators: `publicPitch` is the only thing that ever reaches a public page.
 */

export const DEAL_STAGES = ['prospect', 'contacted', 'call', 'proposal', 'won', 'lost'] as const
export type DealStage = (typeof DEAL_STAGES)[number]

export const DEAL_STAGE_LABELS: Record<DealStage, string> = {
  prospect: 'Not contacted',
  contacted: 'Contacted',
  call: 'Call booked or held',
  proposal: 'Proposal sent',
  won: 'Signed',
  lost: 'Closed, no deal',
}

export type PrizeSlug = SponsoredPrize['slug']
export type PackageId = SponsorPackage['id']

export type DealInput = {
  company: string
  website: string
  prize: PrizeSlug
  packageId: PackageId
  stage: DealStage
  /** Shown to the company on its pitch page. Nothing else here is. */
  pitch: string
  /** Internal. */
  notes: string
  contact: string
  nextStep: string
  /** YYYY-MM-DD, or empty. */
  nextStepDate: string
}

export type Deal = DealInput & {
  id: string
  createdAt: number
  updatedAt: number
  /** Present while the pitch page is live. */
  pitchToken?: string
}

export const DEAL_LIMITS = {
  company: 80,
  website: 300,
  pitch: 1200,
  notes: 6000,
  contact: 300,
  nextStep: 300,
} as const

const EMPTY: DealInput = {
  company: '',
  website: '',
  prize: 'touchdown',
  packageId: 'partner',
  stage: 'prospect',
  pitch: '',
  notes: '',
  contact: '',
  nextStep: '',
  nextStepDate: '',
}

export function prizeBySlug(slug: unknown): SponsoredPrize | undefined {
  return SPONSORED_PRIZES.find((prize) => prize.slug === slug)
}

export function packageById(id: unknown): SponsorPackage | undefined {
  return SPONSOR_PACKAGES.find((item) => item.id === id)
}

function realDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function webAddress(value: string): string | null {
  if (!value) return ''
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

/** Checks a whole deal. Unknown fields are dropped. */
export function parseDeal(raw: unknown): { deal: DealInput } | { error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Nothing to save.' }
  const input = raw as Record<string, unknown>
  const deal: DealInput = { ...EMPTY }
  for (const key of Object.keys(DEAL_LIMITS) as (keyof typeof DEAL_LIMITS)[]) {
    const value = input[key] ?? ''
    if (typeof value !== 'string') return { error: `Check the ${key} field.` }
    if (value.trim().length > DEAL_LIMITS[key]) {
      return { error: `Keep ${key} under ${DEAL_LIMITS[key]} characters.` }
    }
    deal[key] = value.trim()
  }
  deal.company = deal.company.replace(/\s+/g, ' ')
  if (!deal.company) return { error: 'Add the company name.' }
  const website = webAddress(deal.website)
  if (website === null) return { error: 'Check the website address.' }
  deal.website = website

  const prize = prizeBySlug(input.prize)
  const offer = packageById(input.packageId)
  if (!prize) return { error: 'Choose a prize.' }
  if (!offer) return { error: 'Choose a sponsorship.' }
  if (!DEAL_STAGES.includes(input.stage as DealStage)) return { error: 'Choose a stage.' }
  deal.prize = prize.slug
  deal.packageId = offer.id
  deal.stage = input.stage as DealStage

  const date = input.nextStepDate ?? ''
  if (date !== '' && (typeof date !== 'string' || !realDate(date))) {
    return { error: 'Check the next step date.' }
  }
  deal.nextStepDate = date as string
  return { deal }
}

export const companyKey = (company: string) =>
  company
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/**
 * Reads a researched prospect list. Every finding goes into the private notes.
 * The pitch stays empty, so research never reaches a company by accident.
 */
export function parseProspects(raw: unknown): { deals: DealInput[]; errors: string[] } {
  if (!Array.isArray(raw)) return { deals: [], errors: ['The file must be a list of prospects.'] }
  const deals: DealInput[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  raw.slice(0, 200).forEach((item, index) => {
    const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const name = text(row.name) || text(row.company)
    const label = name || `Row ${index + 1}`
    if (seen.has(companyKey(name))) {
      errors.push(`${label}: listed twice, so the second one was skipped.`)
      return
    }
    const prizeName = text(row.prize).toLowerCase()
    const packageName = text(row.package).toLowerCase()
    const prize = SPONSORED_PRIZES.find(
      (option) => option.slug === prizeName || option.name.toLowerCase() === prizeName
    )
    const offer = SPONSOR_PACKAGES.find((option) => packageName.includes(option.id))
    const notes = [
      text(row.whyNow) && `Why now: ${text(row.whyNow)}`,
      text(row.role) && `Who to ask for: ${text(row.role)}`,
      text(row.conflict) && `Check first: ${text(row.conflict)}`,
      text(row.unverified) && `Not verified: ${text(row.unverified)}`,
      Array.isArray(row.evidence) &&
        row.evidence.length > 0 &&
        `Sources:\n${row.evidence
          .map((source) => (typeof source === 'string' ? source : JSON.stringify(source)))
          .join('\n')}`,
    ]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, DEAL_LIMITS.notes)
    const parsed = parseDeal({
      ...EMPTY,
      company: name,
      website: text(row.url),
      prize: prize?.slug,
      packageId: offer?.id,
      notes,
    })
    if ('error' in parsed) {
      errors.push(`${label}: ${parsed.error}`)
      return
    }
    seen.add(companyKey(name))
    deals.push(parsed.deal)
  })
  if (raw.length > 200) errors.push('Only the first 200 rows were read.')
  return { deals, errors }
}

export type StageSummary = { stage: DealStage; count: number; usd: number }

export function stageSummary(deals: DealInput[]): StageSummary[] {
  return DEAL_STAGES.map((stage) => {
    const inStage = deals.filter((deal) => deal.stage === stage)
    return {
      stage,
      count: inStage.length,
      usd: inStage.reduce((sum, deal) => sum + (packageById(deal.packageId)?.priceUSD ?? 0), 0),
    }
  })
}

const isOpen = (deal: DealInput) => deal.stage !== 'won' && deal.stage !== 'lost'

/** Open deals with a next step due today or earlier, oldest first. */
export function dealsDue<T extends DealInput>(deals: T[], today: string): T[] {
  return deals
    .filter((deal) => isOpen(deal) && deal.nextStepDate && deal.nextStepDate <= today)
    .sort((a, b) => a.nextStepDate.localeCompare(b.nextStepDate))
}

const PACKAGE_SPOTS: Partial<Record<PackageId, number>> = { title: 1, partner: 4 }

/** Set when this sponsorship is already sold out on this prize. */
export function soldOutNote(deal: Deal, deals: Deal[]): string | null {
  const spots = PACKAGE_SPOTS[deal.packageId]
  if (!spots || !isOpen(deal)) return null
  const signed = deals.filter(
    (other) =>
      other.id !== deal.id &&
      other.stage === 'won' &&
      other.prize === deal.prize &&
      other.packageId === deal.packageId
  )
  if (signed.length < spots) return null
  return `${prizeBySlug(deal.prize)?.name} has no ${packageById(
    deal.packageId
  )?.name.toLowerCase()} spots left.`
}

export type PublicPitch = {
  company: string
  prize: PrizeSlug
  packageId: PackageId
  pitch: string
}

/** Everything a pitch page may show. Never add notes, contacts or stages here. */
export function publicPitch(deal: DealInput): PublicPitch {
  return {
    company: deal.company,
    prize: deal.prize,
    packageId: deal.packageId,
    pitch: deal.pitch,
  }
}

export function pitchPath(token: string): string {
  return `/partnerships/for/${token}`
}

export const PITCH_TOKEN = /^[A-Za-z0-9_-]{32}$/

/** A message for an operator to edit and send themselves. Nothing sends it. */
export function sponsorEmailDraft(deal: DealInput, pitchUrl: string | null): string {
  const prize = prizeBySlug(deal.prize)!
  const offer = packageById(deal.packageId)!
  return [
    'Hi [first name],',
    `MoonDAO runs ${prize.name}, a prize for ${prize.goal}. I'm writing because I think it fits ${deal.company}.`,
    deal.pitch || '[One or two sentences on why this fits them.]',
    `The ${offer.name.toLowerCase()} package is ${formatUSD(offer.priceUSD)}. ${formatUSD(
      offer.purseUSD
    )} of it goes to the prize purse.`,
    pitchUrl ? `I put the details on one page for you: ${pitchUrl}` : '',
    'Would you have 20 minutes in the next couple of weeks? If someone else handles this, I’d be grateful for an introduction.',
  ]
    .filter(Boolean)
    .join('\n\n')
}
