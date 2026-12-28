/** Where the header's Join leads: the benefits page, and from there on to the checkout. */
export function joinHref(pathname: string): string {
  return pathname === '/join' ? '/citizen' : '/join'
}
