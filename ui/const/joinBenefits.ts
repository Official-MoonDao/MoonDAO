// Copy for /join, which answers "what do I get for the price?".
import { HOME_FAQ } from 'const/citizenHomeContent'

/**
 * Citizens to introduce, by citizen id, in order. Names are spelled out because some
 * profiles use a handle. Only current Citizens show, and their roles come from
 * FEATURED_CITIZEN_ROLES. Frank White is left out: he has his own section.
 */
export const PEOPLE_TO_MEET: { id: number; name?: string }[] = [
  { id: 217, name: 'Nicole Stott' },
  { id: 4, name: 'Dr. Eiman Jahangir' },
  { id: 260 },
  { id: 158, name: 'Chris Sembroski' },
  { id: 111, name: 'James L. Burk' },
  { id: 175 },
]

export const JOIN_FAQ = [
  {
    question: 'Will I earn the average reward?',
    answer:
      'Not necessarily. You submit work, other Citizens review it, and the pool is shared out from those reviews. Some people get more than the average and some get less.',
  },
  {
    question: 'Does Citizenship give me a vote?',
    answer:
      "You can discuss every proposal. Voting takes MOONEY, MoonDAO's token, locked in your account. Citizenship alone does not give you a vote.",
  },
  {
    question: 'Is that the full cost?',
    answer:
      'You pay once for 12 months. Network and card fees may be added, and you see the total before you pay.',
  },
  ...HOME_FAQ.filter(({ question }) => !question.startsWith('What is MoonDAO')),
]
