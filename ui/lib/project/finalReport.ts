import { getIPFSGateway } from '@/lib/ipfs/gateway'

/** The text of a project's stored final report. Rejects when no gateway has it. */
export async function loadFinalReport(uri: string, timeout = 8000): Promise<string> {
  if (!uri.startsWith('ipfs://')) throw new Error(`Not an IPFS address: ${uri}`)
  // MoonDAO's own gateway holds these files. The public one often times out on them.
  const sources = [getIPFSGateway(uri), uri.replace('ipfs://', 'https://ipfs.io/ipfs/')]
  let reason: unknown
  for (const source of sources) {
    try {
      const res = await fetch(source, { signal: AbortSignal.timeout(timeout) })
      if (!res.ok) throw new Error(`Final report returned ${res.status}`)
      return await res.text()
    } catch (error) {
      reason = error
    }
  }
  throw reason
}
