/** Only render this while there is such a price. Everyone pays in full, and the refund is made by hand. */
export default function NonprofitTeamPrice({ usd }: { usd: number }) {
  return (
    <span data-testid="nonprofit-team-price">
      Nonprofits and schools pay ${usd} a year. Pay the full price here, then email{' '}
      <a href="mailto:info@moondao.com" className="underline underline-offset-4">
        info@moondao.com
      </a>{' '}
      and we’ll refund the difference.
    </span>
  )
}
