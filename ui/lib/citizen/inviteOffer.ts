import { referralToken } from '@/lib/citizen/referralTrial'

/**
 * Whether anyone can start a free month. Paused until the new checkout opens.
 * Members already on one keep it. Everything that offers a free month, and the
 * server that grants it, reads this.
 */
export const FREE_MONTHS_OPEN: boolean = false

export const FREE_MONTHS_PAUSED_MESSAGE = 'Free months are paused until our new checkout opens.'

/** Where the button on a citizen's invite page goes. Both ways credit them. */
export function inviteHref(wallet: string, open = FREE_MONTHS_OPEN): string {
  return open ? `/citizen?invite=${referralToken(wallet)}` : `/citizen?referredBy=${wallet}`
}

/** What an invite promises, in the words of each place that shows it. */
export function inviteOffer(open = FREE_MONTHS_OPEN) {
  return open
    ? {
        pageTitle: (name: string) => `${name} is giving you a free month at MoonDAO`,
        filmTitle: (name: string) => `${name} is giving you a free month`,
        pageDescription:
          'Meet astronauts, scientists, and space builders. Free for 30 days, no payment needed.',
        cta: 'Claim your free month',
        shortCta: 'Claim it',
        terms: 'Free for 30 days. No payment needed. Never renews on its own.',
        price: 'Free for 30 days',
        priceNote: 'No payment needed',
        cardLines: ['is giving you a', 'free month at MoonDAO'],
        shareTitle: (reward: string | null) => `Give a free month. Get ${reward ?? 'paid'}.`,
        shareIntro: (reward: string | null) =>
          `Give your friend a free month of MoonDAO. If they become a paying member, we send you ${
            reward ?? 'a reward'
          }.`,
        shareText:
          "I'm giving you a free month at MoonDAO, the Internet's Space Program. Come build the future of space with me.",
        emailSubject: 'A free month at MoonDAO',
        personalMessage:
          "I'm part of MoonDAO, a community that funds and builds real space projects. I can give you a free month as a member, no payment needed. I thought of you right away.",
        linkPreview:
          'Give a friend a free month of MoonDAO, and get paid when they become a member.',
        forCitizens:
          'Once you join MoonDAO, you get your own link to give friends a free month, and you get paid when they become members.',
        nobodyYet:
          'No one has joined through your link yet. Send it to one person you think would love this. They show up here as soon as they join.',
        opportunity: (reward: string | null) =>
          `They get a free month. You get ${reward ?? 'paid'} if they stay.`,
      }
    : {
        pageTitle: (name: string) => `${name} invited you to MoonDAO`,
        filmTitle: (name: string) => `${name} invited you`,
        pageDescription: 'Meet astronauts, scientists, and space builders.',
        cta: 'Become a Citizen',
        shortCta: 'Join',
        terms: 'One payment for 12 months. Never renews on its own.',
        price: '12 months of MoonDAO',
        priceNote: 'Never renews on its own',
        cardLines: ['invited you', 'to join MoonDAO'],
        shareTitle: (reward: string | null) => `Invite a friend. Get ${reward ?? 'paid'}.`,
        shareIntro: (reward: string | null) =>
          `When a friend joins MoonDAO through your link, we send you ${reward ?? 'a reward'}.`,
        shareText:
          "Join me at MoonDAO, the Internet's Space Program. Come build the future of space with me.",
        emailSubject: 'Join me at MoonDAO',
        personalMessage:
          "I'm part of MoonDAO, a community that funds and builds real space projects. I thought of you right away.",
        linkPreview: 'Invite a friend to MoonDAO, and get paid when they become a member.',
        forCitizens:
          'Once you join MoonDAO, you get your own link to invite friends, and you get paid when they become members.',
        nobodyYet:
          'Send your link to one person you think would love this. This list only shows friends who started with a free month.',
        opportunity: (reward: string | null) => `You get ${reward ?? 'paid'} when they join.`,
      }
}
