export const FREE_ORDERS_PER_DAY = 10

/**
 * A free order sends email without a payment behind it, so each account gets
 * one a day per listing, and only so many in all.
 */
export function freeOrderLimits(userId: string, listingId: string | number) {
  return [
    {
      key: `marketplace:free:${userId}:${listingId}`,
      limit: 1,
      message: 'You already ordered this today. Look for the confirmation in your email.',
    },
    {
      key: `marketplace:free:${userId}`,
      limit: FREE_ORDERS_PER_DAY,
      message: 'You have reached today’s limit for free orders. Try again tomorrow.',
    },
  ]
}
