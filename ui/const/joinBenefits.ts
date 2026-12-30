// Copy for /join, which answers "what do I get for the price?".
import { HOME_FAQ, type FaqItem } from 'const/citizenHomeContent'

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

/** The first screen links to this answer. */
export const VOTE_QUESTION_ID = 'vote'
export const MARKETPLACE_SAVING_ID = 'marketplace'

export const JOIN_FAQ: FaqItem[] = [
  {
    question: 'Will I earn the average reward?',
    answer:
      'Not necessarily. You submit work, other Citizens review it, and the pool is shared out from those reviews. Some people get more than the average and some get less.',
  },
  {
    id: VOTE_QUESTION_ID,
    question: 'Does Citizenship give me a vote?',
    answer:
      "Yes, after one more step. Part of what you pay buys you MOONEY, MoonDAO's token. Lock it for a year, right after you join or later from your dashboard, and you have voting power. The more you lock, the more your vote counts. Voting on proposals also completes a quest that pays a little more MOONEY.",
  },
  {
    question: 'Is that the full cost?',
    answer:
      'You pay once for 12 months. Network and card fees may be added, and you see the total before you pay.',
  },
  ...HOME_FAQ.filter(({ question }) => !question.startsWith('What is MoonDAO')),
]
