/**
 * Remember a CitizenCheckout read.
 *
 * Only a real answer is kept. A failed read, or one that found nothing, is
 * dropped as soon as it lands, so the app never stays on a closed checkout
 * because of one bad answer. With `ttlMs` a real answer is dropped after that
 * time too, for reads whose answer changes when the Admin Safe acts.
 */
export function rememberCheckoutLiveness<T>(
  cache: Map<string, Promise<T>>,
  key: string,
  pending: Promise<T>,
  ttlMs?: number
): Promise<T> {
  cache.set(key, pending)
  const drop = () => {
    if (cache.get(key) === pending) cache.delete(key)
  }
  void pending.then((answer) => {
    if (!answer) drop()
    else if (ttlMs !== undefined) {
      // A server must not stay alive for this.
      const timer: any = setTimeout(drop, ttlMs)
      timer?.unref?.()
    }
  }, drop)
  return pending
}
