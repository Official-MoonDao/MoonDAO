import { UNIT } from './constants'

/** Generation-1 single-bet cap. GTM G7: well below the 10 ETH pilot figure. */
export const DEPRIZE_MAX_BET_WEI = UNIT

export function betExceedsCap(amountWei: bigint): boolean {
  return amountWei > DEPRIZE_MAX_BET_WEI
}
