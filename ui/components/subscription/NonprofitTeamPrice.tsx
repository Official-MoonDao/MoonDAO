/** Only render this while the contract has such a price. It is charged to wallets on its list. */
export default function NonprofitTeamPrice({ price }: { price: string }) {
  return (
    <span data-testid="nonprofit-team-price">
      Nonprofits and schools pay {price} a year. Before you pay, email{' '}
      <a href="mailto:info@moondao.com" className="underline underline-offset-4">
        info@moondao.com
      </a>{' '}
      with the wallet you’ll pay from.
    </span>
  )
}
