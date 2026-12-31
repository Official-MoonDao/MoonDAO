import type { ReactNode } from 'react'

interface DisclaimerProps {
  isCentered?: boolean
}

const TOKEN_LINKS = [
  {
    label: 'Ethereum',
    href: 'https://etherscan.io/token/0x20d4DB1946859E2Adb0e5ACC2eac58047aD41395',
  },
  {
    label: 'Polygon',
    href: 'https://polygonscan.com/token/0x74ac7664abb1c8fa152d41bb60e311a663a41c7e',
  },
  {
    label: 'Arbitrum',
    href: 'https://arbiscan.io/token/0x1Fa56414549BdccBB09916f61f0A5827f779a85c',
  },
  {
    label: 'Base',
    href: 'https://basescan.org/address/0x6585a54A98fADA893904EB8A9E9CDFb927bddf39',
  },
]

function InlineLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
      {children}
    </a>
  )
}

export default function Disclaimer({ isCentered = false }: DisclaimerProps) {
  const [ethereum, polygon, arbitrum, base] = TOKEN_LINKS.map(({ href, label }) => (
    <InlineLink key={label} href={href}>
      {label}
    </InlineLink>
  ))
  return (
    <p className={isCentered ? 'text-center' : undefined}>
      <strong>Disclaimer:</strong> There is no expectation of profit with the $MOONEY token. It is a
      governance token. You are not receiving fractionalized ownership of the DAO&apos;s assets in
      exchange for the token, check the <InlineLink href="/docs/About/FAQ">FAQ</InlineLink>. Always
      ensure you are interacting with an{' '}
      <InlineLink href="/docs/Governance/Governance-Tokens">official token address</InlineLink>:{' '}
      {ethereum}, {polygon}, {arbitrum}, or {base}.
    </p>
  )
}
