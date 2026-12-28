/** Server-side only (getStaticProps). */
import type { CitizenYearQuote } from '@/lib/citizen/useCitizenOffer'
import { yearQuote } from '@/lib/subscription/publicYearPrice'
import { readPublicYearlyUsd } from '@/lib/subscription/readPublicYearUsd'

/** What `useCitizenOffer` starts from. The quote stays null when nothing real could be read. */
export async function readCitizenYearPrice(): Promise<{
  citizenQuote: CitizenYearQuote
}> {
  try {
    const yearly = await readPublicYearlyUsd()
    return {
      citizenQuote: {
        ...yearQuote(yearly.citizenYearEth, yearly.ethUsd),
        mooneyShare:
          yearly.citizenYearEth && yearly.citizenMooneyEth
            ? yearly.citizenMooneyEth / yearly.citizenYearEth
            : null,
      },
    }
  } catch (error) {
    console.error('Citizen price unavailable', error)
    return {
      citizenQuote: { yearEth: null, yearUsd: null, mooneyShare: null },
    }
  }
}
