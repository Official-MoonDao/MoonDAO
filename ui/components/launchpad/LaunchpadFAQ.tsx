import Link from 'next/link'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Launchpad.module.css'

const FAQS = [
  {
    question: 'Who can use the Launchpad?',
    answer: (
      <>
        Teams in the <Link href="/join">Space Acceleration Network</Link> can create Missions
        directly and permissionlessly, but anyone with a space-related project can apply to create
        their mission with the Launchpad—whether it's a research initiative, satellite deployment,
        lunar lander payload, or even a human spaceflight mission—in order to start raising funds.
        Apply now to tell us more about your objectives, fundraising goals, existing network, and
        how we can help.
      </>
    ),
  },
  {
    question: 'Why crowdfund a space mission with MoonDAO?',
    answer:
      'The Launchpad is built for transparency, security, and trust in fundraising, and it is open to a global audience without borders. Every transaction is publicly recorded, meaning full visibility for contributors as to how funds are used, and offers unique opportunities for contributors to continue interacting with the project, including through governance decision making via tokens, ongoing stakeholding, or even revenue share opportunities in some cases, all through transparent and auditable computer code.',
  },
  {
    question: 'Is this platform only for space startups?',
    answer:
      "The Launchpad is primarily designed for space-related ventures, but any high-tech, hard-science, or deep-tech project aligned with MoonDAO's mission to help create or advance a lunar settlement could potentially launch a campaign.",
  },
  {
    question: 'How much does it cost to launch a campaign?',
    answer:
      'There is no upfront cost to create a Mission, but standard Ethereum network (gas) fees apply when deploying smart contracts. The payout example above shows how a successful campaign can allocate funds. Check the specific mission’s terms for applicable fees and whether they are refundable. The MoonDAO treasury’s 17.5% token allocation has a 1-year cliff and vests through year four. Outlays from the MoonDAO treasury require a vote.',
  },
  {
    question: 'How does the cliff and streaming work?',
    answer:
      "The tokens reserved for the Mission team (30% of the supply) and for MoonDAO (17.5%) are subject to a 1-year cliff, meaning none of them can be claimed during the first year. At the cliff a quarter unlocks, and the rest unlocks steadily until the end of year four. This prevents immediate sell-offs and keeps the team invested in the Mission's long-term success.",
  },
  {
    question: 'Should I create an ERC-20 token for my campaign?',
    answer:
      "It depends on your project's goals. An ERC-20 token can provide liquidity, community ownership, and governance features, but it also introduces risks like speculation and regulatory concerns. Tokens allow for tradability on decentralized exchanges, enabling supporters to buy, sell, or hold them as part of the project's ecosystem. They can also incentivize engagement through governance rights or utility within the project. However, speculative trading can create volatility, potentially impacting long-term sustainability.",
  },
  {
    question: 'Do I need to manage liquidity for my token?',
    answer:
      'If a mission launches successfully using an ERC-20 token, a liquidity pool (LP) will be created on Uniswap after the funding period ends. 5% of the raised ETH and 2.5% of the token supply will be added to the pool. Trading fees from the DEX will accrue to vMOONEY holders.',
  },
  {
    question: 'Which payment networks are supported?',
    answer:
      'Fundraising will be limited to the Ethereum Virtual Machine (EVM), but contributors can participate across Ethereum mainnet and Layer 2 networks, including Arbitrum, Base, and Polygon. This ensures broad accessibility while keeping transactions efficient and cost-effective while also tying into the existing Space Acceleration Network and MoonDAO infrastructure, and the wider EVM ecosystem.',
  },
  {
    question: 'Can contributors withdraw their funds if they change their minds?',
    answer:
      'Do not assume you can withdraw a contribution. Teams can disable refunds. If a mission misses its goal and opens a refund window, eligible contributors must redeem their tokens during that window. The amount may be less than the original contribution. Check the mission’s terms or ask the team about eligibility, timing and fees before you contribute.',
  },
  {
    question: 'What are the tax and regulatory implications of fundraising?',
    answer:
      'Tax and regulatory requirements vary by jurisdiction, and funds raised through the Launchpad may be considered taxable income. Depending on local laws, you may need to report contributions, pay capital gains tax on held digital assets, or comply with securities regulations if your token is classified as an investment. Some regions also require KYC/AML compliance for fundraising. Since regulations are constantly evolving, we strongly recommend consulting a qualified legal or tax professional to ensure compliance. MoonDAO does not provide legal or tax advice, and responsibility for compliance rests with campaign creators.',
  },
]

export default function LaunchpadFAQ() {
  return (
    <section aria-labelledby="questions">
      <h2 id="questions" className={`${home.title} ${styles.sectionTitle}`}>
        Questions
      </h2>
      <div className={styles.faq}>
        {FAQS.map(({ question, answer }) => (
          <details key={question}>
            <summary>
              {question}
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
                <path d="m5 9 7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2.6" />
              </svg>
            </summary>
            <p className={styles.answer}>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
