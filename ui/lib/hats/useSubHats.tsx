import { useEffect, useState } from 'react'

/** The hats under a team's admin hat: undefined while they load, null when they didn't. */
export function useSubHats(
  selectedChain: any,
  hatId: any,
  enabled: boolean = true
) {
  const [subHats, setSubHats] = useState<any>()

  useEffect(() => {
    let cancelled = false
    async function getSubHats() {
      try {
        const res = await fetch(
          `/api/hats/sub-hats?chainId=${
            selectedChain?.id || selectedChain?.chainId
          }&hatId=${hatId.toString()}`
        )
        const hats = await res.json()
        if (!res.ok || !Array.isArray(hats)) throw new Error(`Hats returned ${res.status}`)
        if (!cancelled) setSubHats(hats)
      } catch (err) {
        console.log(err)
        if (!cancelled) setSubHats(null)
      }
    }

    if (hatId && selectedChain && enabled) getSubHats()
    return () => {
      cancelled = true
    }
  }, [selectedChain, hatId, enabled])

  return enabled ? subHats : []
}
