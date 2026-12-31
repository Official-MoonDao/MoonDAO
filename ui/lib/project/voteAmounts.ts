/** Whole dollars, the way budgets and grants are set. */
export const formatUsd = (amount: number) =>
  `$${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`

/** A reward pool or a share of one. */
export const formatReward = (amount: number, asset: 'ETH' | 'USDC') =>
  asset === 'ETH'
    ? `${amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} ETH`
    : `$${amount.toLocaleString('en-US', {
        minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
        maximumFractionDigits: 2,
      })}`

export const formatMooney = (amount: number) =>
  `${Number(amount.toPrecision(3)).toLocaleString('en-US')} MOONEY`

/** "July 23, 2026". The same everywhere, so a visitor abroad doesn't read another day. */
export const formatVoteClose = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })

/** Voting power and the like: always the same number of decimals, so columns line up. */
export const formatNumber = (n: number, digits = 0) =>
  n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`
