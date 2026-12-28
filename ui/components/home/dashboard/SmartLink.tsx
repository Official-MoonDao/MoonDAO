import Link from 'next/link'
import type { AnchorHTMLAttributes } from 'react'

/** A link that opens a new tab when it leaves the site. */
export default function SmartLink({
  href,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  if (/^https?:\/\//i.test(href)) {
    return <a href={href} target="_blank" rel="noopener noreferrer" {...rest} />
  }
  return <Link href={href} {...rest} />
}
