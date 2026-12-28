/**
 * What members have approved for projects and contributors, rebuilt from the votes.
 * MEMBER_APPROVED_USD in homeTotals.ts is this total, rounded down.
 *
 * Sources: budgets in the proposal texts on Snapshot (tomoondao.eth), MoonDAO's
 * published 2025 total, and the 2026 budgets posted each quarter. ETH is priced at
 * the daily close on the vote date (Coin Metrics).
 *
 * Left out, so the total errs low: operating budgets (Executive Branch, Senate,
 * stewards, legal entity), liquidity, treasury swaps and exchange listings, seats to
 * space, budgets for projects that were wound down, everything paid in MOONEY, and
 * votes with no budget in their text, such as the Q4 2023 rewards.
 */
export type FundingEntry = {
  mdps?: number[]
  name: string
  /** Vote date, as YYYY-MM-DD. */
  voted?: string
  usd?: number
  eth?: number
  ethUsd?: number
}

export const PROJECT_BUDGETS: FundingEntry[] = [
  { mdps: [25], name: 'Launch travel stipends', voted: '2022-07-26', usd: 25_000 },
  { mdps: [27], name: 'Open Lunar fellowship', voted: '2022-08-09', usd: 25_000 },
  { mdps: [28, 37], name: 'Website and its budget increase', voted: '2022-08-15', usd: 25_700 },
  {
    mdps: [29],
    name: 'International Astronautical Congress 2022',
    voted: '2022-08-15',
    usd: 56_467,
  },
  { mdps: [30], name: 'Guild guidelines', voted: '2022-09-10', usd: 4_000 },
  {
    mdps: [34, 52],
    name: 'Newsletter and onboarding emails, final budget',
    voted: '2022-11-15',
    usd: 5_040,
  },
  { mdps: [35], name: 'spacecapsule.eth', voted: '2022-09-30', usd: 2_200 },
  {
    mdps: [36, 40],
    name: 'Stake to vote and its extension',
    voted: '2022-10-18',
    usd: 4_500,
    eth: 1.5,
    ethUsd: 1311,
  },
  { mdps: [41], name: 'Mars Society conference', voted: '2022-10-18', usd: 10_350 },
  { mdps: [43], name: '101.xyz courses', voted: '2022-10-18', usd: 2_500 },
  { mdps: [45], name: 'New Worlds conference 2022', voted: '2022-10-24', usd: 1744.44 },
  { mdps: [48], name: 'Spacehub', voted: '2022-10-31', usd: 1_500 },
  { mdps: [49], name: 'Treasury transparency', voted: '2022-11-05', usd: 2_000 },
  { mdps: [51], name: 'Video production', voted: '2022-11-11', usd: 9_500 },
  { mdps: [63], name: 'Davos', voted: '2022-12-30', usd: 15_000 },
  { mdps: [64], name: 'Space Engineering Guild', voted: '2022-12-30', usd: 37_000 },
  { mdps: [65], name: 'Community Guild', voted: '2022-12-30', usd: 16_968 },
  { mdps: [66], name: 'Zero-G charter', voted: '2023-01-13', usd: 216_340 },
  { mdps: [67], name: 'Weekly newsletter', voted: '2023-01-13', usd: 10_375 },
  { mdps: [68], name: 'Developer Guild', voted: '2023-01-31', usd: 16_500 },
  { mdps: [71], name: 'ETHDenver 2023', voted: '2023-02-11', usd: 11_000 },
  { mdps: [72], name: 'LifeShip Moon mission', voted: '2023-02-11', usd: 19_000 },
  { mdps: [74], name: 'Second astronaut visa support', voted: '2023-03-06', usd: 19_500 },
  { mdps: [76], name: 'Social media reach and security', voted: '2023-03-06', usd: 2_000 },
  {
    mdps: [77],
    name: 'Merch and second astronaut marketing',
    voted: '2023-03-22',
    usd: 3_000,
    eth: 6.05,
    ethUsd: 1738,
  },
  { mdps: [79], name: 'Decentralized podcast', voted: '2023-03-24', eth: 0.15, ethUsd: 1751 },
  { mdps: [80], name: 'Astro-bot', voted: '2023-03-24', usd: 330.48 },
  { mdps: [82, 84], name: 'Gitcoin DeSci round, final budget', voted: '2023-04-18', usd: 27_000 },
  { mdps: [85], name: 'Digital asset marketplace', voted: '2023-04-18', eth: 3.4, ethUsd: 2102 },
  { mdps: [90], name: 'Chinese translation', voted: '2023-05-26', usd: 3_000 },
  { mdps: [96], name: 'App expansion', voted: '2023-06-20', eth: 1, ethUsd: 1790 },
  { mdps: [98], name: 'vMOONEY vesting', voted: '2023-07-13', eth: 0.3, ethUsd: 2002 },
  { mdps: [107], name: 'Documentary, final payment', voted: '2023-08-25', usd: 4075.55 },
  {
    mdps: [110],
    name: 'International Astronautical Congress 2023',
    voted: '2023-08-28',
    eth: 4.7,
    ethUsd: 1653,
  },
  { mdps: [112], name: 'Second astronaut reselection', voted: '2023-09-14', usd: 60_000 },
  { mdps: [113], name: 'Onboarding improvement', voted: '2023-09-22', eth: 5.05, ethUsd: 1594 },
  { mdps: [114], name: 'Newsletter platform', voted: '2023-09-29', usd: 2_300 },
  { mdps: [120], name: 'Webmaster', voted: '2024-01-04', usd: 9_000 },
  {
    mdps: [121],
    name: 'Second astronaut selection extension',
    voted: '2024-01-04',
    eth: 2.62531542,
    ethUsd: 2272,
  },
  { mdps: [122], name: 'SpaceTime Protocol', voted: '2024-01-04', eth: 0.2196994, ethUsd: 2272 },
  { mdps: [123], name: 'Makerspace at Vitalia', voted: '2024-01-11', usd: 5_000 },
  {
    mdps: [126],
    name: 'Entity registration',
    voted: '2024-02-08',
    eth: 9.3770588275,
    ethUsd: 2422,
  },
  { mdps: [129], name: 'DeSci CVs', voted: '2024-02-15', eth: 1, ethUsd: 2825 },
  {
    mdps: [140],
    name: 'Citizens and Teams launch',
    voted: '2024-04-14',
    eth: 13.4532,
    ethUsd: 3159,
  },
  { mdps: [141], name: 'Nance governance', voted: '2024-04-26', eth: 4.2789, ethUsd: 3130 },
  {
    mdps: [142],
    name: 'Second astronaut support Q2 2024',
    voted: '2024-04-26',
    eth: 0.3172,
    ethUsd: 3130,
  },
  { mdps: [144], name: 'Summer internship', voted: '2024-06-06', eth: 5.2681, ethUsd: 3812 },
  { mdps: [145], name: 'Second astronaut support Q3 2024', voted: '2024-07-12', usd: 26_250 },
  { mdps: [148], name: 'Citizens and Teams Q3 2024', voted: '2024-08-09', usd: 29_000 },
  { mdps: [151], name: 'Analytics', voted: '2024-08-23', usd: 500 },
  { mdps: [153], name: 'New Worlds 2024', voted: '2024-09-07', usd: 20_000 },
  { mdps: [159], name: 'DePrize development', voted: '2024-10-25', eth: 23.5, ethUsd: 2415 },
  { mdps: [162], name: 'Eiman’s Journey', voted: '2024-11-08', usd: 1_000 },
  { mdps: [163], name: 'Space Time Card', voted: '2024-11-08', eth: 3, ethUsd: 2960 },
]

/** 5% of the treasury each quarter, shared between finished projects and contributors. */
export const QUARTERLY_REWARDS: FundingEntry[] = [
  { mdps: [69], name: 'Q4 2022 rewards', voted: '2023-02-11', usd: 58996.45 },
  { mdps: [83], name: 'Q1 2023 rewards', voted: '2023-04-12', usd: 64222.39 },
  { mdps: [97], name: 'Q2 2023 rewards', voted: '2023-07-08', usd: 58658.01 },
  { mdps: [116], name: 'Q3 2023 rewards', voted: '2023-10-09', eth: 26.38603818, ethUsd: 1580 },
  { mdps: [139], name: 'Q1 2024 rewards', voted: '2024-04-07', eth: 22.53376375, ethUsd: 3448 },
  { mdps: [146], name: 'Q2 2024 rewards', voted: '2024-07-16', eth: 18.1405, ethUsd: 3447 },
  { mdps: [155], name: 'Q3 2024 rewards', voted: '2024-10-16', eth: 16.7508, ethUsd: 2612 },
]

export const PUBLISHED_TOTALS: FundingEntry[] = [
  // "In 2025, we sent a total of $184,000 to projects and contributors."
  // content/newsletter/happy-new-year-from-moondao.md
  { name: '2025, grants and rewards', usd: 184_000 },
  // content/newsletter/37-000-available-for-q1-projects-deadline-jan-15.md
  { name: 'Q1 2026 budget', usd: 37_000 },
  // PROJECT_CYCLE.budgetUSD (const/config.ts), as set in each quarter
  { name: 'Q2 2026 budget', usd: 23_409 },
  { name: 'Q3 2026 budget', usd: 24_310 },
  { name: 'Q4 2026 budget', usd: 8_500 },
]

export const entryUsd = ({ usd = 0, eth = 0, ethUsd = 0 }: FundingEntry) => usd + eth * ethUsd

export function approvedFundingUsd() {
  return [...PROJECT_BUDGETS, ...QUARTERLY_REWARDS, ...PUBLISHED_TOTALS].reduce(
    (sum, entry) => sum + entryUsd(entry),
    0
  )
}
