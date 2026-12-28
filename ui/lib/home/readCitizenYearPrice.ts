/** Server-side only (getStaticProps). */
import type { CitizenYearQuote } from '@/lib/citizen/useCitizenOffer'
import { FALLBACK_CITIZEN_YEAR_USD, quotedYearUsd } from '@/lib/subscription/publicYearPrice'
import { readPublicYearlyUsd } from '@/lib/subscription/readPublicYearUsd'

/** What `useCitizenOffer` starts from. The quote stays null when nothing real could be read. */
export async function readCitizenYearPrice(): Promise<{
  citizenYearUsd: number
  citizenQuote: CitizenYearQuote
}> {
  try {
    const yearly = await readPublicYearlyUsd()
    return {
      citizenYearUsd: yearly.citizenYearUsd,
      citizenQuote: {
        yearEth: yearly.citizenYearEth,
        yearUsd: quotedYearUsd(yearly.citizenYearEth, yearly.ethUsd),
        mooneyShare:
          yearly.citizenYearEth && yearly.citizenMooneyEth
            ? yearly.citizenMooneyEth / yearly.citizenYearEth
            : null,
      },
    }
  } catch (error) {
    console.error('Citizen price unavailable', error)
    return {
      citizenYearUsd: FALLBACK_CITIZEN_YEAR_USD,
      citizenQuote: { yearEth: null, yearUsd: null, mooneyShare: null },
    }
  }
}
