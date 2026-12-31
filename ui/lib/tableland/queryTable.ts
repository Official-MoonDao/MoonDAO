//server-side function only
import { Database } from '@tableland/sdk'
import { labelPlaceholderRows } from '@/lib/citizen/privateProfile/shared'
import { Chain } from '@/lib/rpc/chains'
import { tablelandGateway } from '@/lib/tableland/endpoint'

const databases = new Map<string, Database>()

// Reads need a gateway and nothing else, so one client per gateway is reused. It has
// no signer on purpose: `/api/tableland/query` passes statements from the browser, and
// the SDK sends anything that isn't a SELECT as a transaction from the signer it holds.
function readOnlyDatabase(chainId: number): Database {
  const baseUrl = `${tablelandGateway(chainId)}/api/v1`
  let db = databases.get(baseUrl)
  if (!db) {
    db = new Database({ baseUrl })
    databases.set(baseUrl, db)
  }
  return db
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export default async function queryTable(
  chain: Chain,
  statement: string,
  retries = 3,
  delay = 1000
): Promise<any> {
  const stmt = readOnlyDatabase(chain.id).prepare(statement)

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const result = await stmt.all()
      return labelPlaceholderRows(result?.results)
    } catch (error: any) {
      const isRateLimit =
        error?.message?.includes('Too Many Requests') ||
        error?.status === 429 ||
        error?.cause?.status === 429

      if (isRateLimit && attempt < retries - 1) {
        const backoffDelay = delay * Math.pow(2, attempt)
        console.warn(
          `Tableland rate limit hit, retrying in ${backoffDelay}ms (attempt ${attempt + 1}/${retries})`
        )
        await sleep(backoffDelay)
        continue
      }

      // If not rate limit or out of retries, throw
      throw error
    }
  }

  // This should never be reached, but TypeScript needs it
  return null
}
