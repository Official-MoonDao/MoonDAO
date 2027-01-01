import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import c from '@/components/join/Campaign.module.css'
import CampaignQuestions from '@/components/join/CampaignQuestions'

function costPhrase({ quotedUsd, yearEthLabel }: CitizenOffer): string {
  if (quotedUsd) return `about $${quotedUsd.toLocaleString('en-US')} per year at today's ETH price`
  return yearEthLabel ? `${yearEthLabel} per year` : 'priced in ETH'
}

function buildFaqs(offer: CitizenOffer) {
  return [
    {
      question: 'What is MoonDAO?',
      answer:
        'An open space program run by its members. We fund space projects, send people to space, and organize the work it takes to live on the Moon for good. Our votes and spending are public.',
    },
    {
      question: 'What do I get as a Citizen?',
      answer:
        'Citizens can pitch projects for funding, apply to citizens-only jobs, earn quarterly rewards for their contributions, vote on proposals, and become eligible for training and spaceflight opportunities. Voting requires locked MOONEY.',
    },
    {
      question: 'How much does it cost, and how long does it last?',
      answer: `A Citizen passport is ${costPhrase(
        offer
      )} and lasts 12 months. You can renew to stay a Citizen.`,
    },
    {
      question: 'Do I need any technical experience?',
      answer: offer.cardCheckoutLive
        ? 'No. You can pay with Apple Pay, Google Pay, or a debit card. The technical parts are handled for you, and our community can help in Discord.'
        : 'It helps to have a digital wallet, but you do not need to be an expert. Our community can walk you through it in Discord.',
    },
    {
      question: 'Will I get to go to space?',
      answer:
        "We can't promise a flight. Two people have flown so far, one chosen by a community vote and one in a public sweepstakes. Citizens are eligible for future astronaut selections, zero-gravity flights and training.",
    },
    {
      question: 'Can I trust where the money goes?',
      answer:
        'Every proposal, vote and treasury movement is public, and you can inspect the treasury yourself.',
    },
    {
      question: 'Where can I ask something else?',
      answer: (
        <>
          In the support channel of{' '}
          <a
            href="https://moondao.com/discord"
            target="_blank"
            rel="noopener noreferrer"
            className={c.inlineLink}
          >
            our Discord
          </a>
          .
        </>
      ),
    },
  ]
}

export default function DudePerfectFAQ({ offer }: { offer: CitizenOffer }) {
  return <CampaignQuestions title="Before you join" faqs={buildFaqs(offer)} className={c.night} />
}
