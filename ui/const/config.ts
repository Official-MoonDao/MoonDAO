export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

const STAGING_ORIGIN = process.env.NEXT_PUBLIC_STAGING_ORIGIN

export const DEPLOYED_ORIGIN = STAGING_ORIGIN
  ? STAGING_ORIGIN
  : process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
  ? 'https://moondao.com'
  : 'https://moondao-git-mission-onramp-moondao.vercel.app'

interface DeploymentConfig {
  MOONEYToken: string
  vMOONEYToken: string
  vMooneySweepstakesZeroG: string
  Marketplace?: string
  MarketplaceFeeSplit?: string
  VotingEscrowDepositor: string
  MoonDAOTeam: string
  FeeHook: string
  MissionCreator: string
  UniswapV4Router: string
  MissionTable: string
  CitizenTable: string
  CitizenNFT: string
}

type Index = { [key: string]: string }

//vMooneySweepstakesZeroG is always mainnet address (using infura provider)
const ethConfig = require(`../../contracts/deployments/ethereum`) as DeploymentConfig

const polygonConfig = require(`../../contracts/deployments/polygon`) as DeploymentConfig

const arbitrumConfig = require('../../contracts/deployments/arbitrum') as DeploymentConfig

const baseConfig = require('../../contracts/deployments/base') as DeploymentConfig

const goerliConfig = require(`../../contracts/deployments/goerli`) as DeploymentConfig

const sepoliaConfig = require(`../../contracts/deployments/sepolia`) as DeploymentConfig

const arbitrumSepoliaConfig =
  require('../../contracts/deployments/arbitrum-sepolia') as DeploymentConfig

const arbitrumSepoliaMission = arbitrumSepoliaConfig as DeploymentConfig & {
  missionTableLandName?: string
}

const baseSepoliaConfig = require('../../contracts/deployments/base-sepolia') as DeploymentConfig

export { TEST_CHAIN, DEFAULT_CHAIN_V5, DEFAULT_CHAIN_V5_SLUG } from './defaultChain'

export const THIRDWEB_ENGINE_URL = 'https://engine.thirdweb.com/v1/read/contract'

export const MOONEY_ADDRESSES: Index = {
  ethereum: ethConfig.MOONEYToken,
  polygon: polygonConfig.MOONEYToken,
  goerli: goerliConfig.MOONEYToken,
  sepolia: sepoliaConfig.MOONEYToken,
  arbitrum: arbitrumConfig.MOONEYToken,
  base: baseConfig.MOONEYToken,
  'arbitrum-sepolia': arbitrumSepoliaConfig.MOONEYToken,
  'base-sepolia-testnet': baseSepoliaConfig.MOONEYToken,
}

export const DAI_ADDRESSES: Index = {
  ethereum: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
  polygon: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
  sepolia: '0x3e622317f8C93f7328350cF0B56d9eD4C620C5d6',
  arbitrum: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1',
  base: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb',
  'arbtirum-sepolia': '0x8B90f054565718097BD583C2dF4260c9E8fb6464',
  'base-sepolia-testnet': '0x24E1Ccbd839605210BD6be9e32b64D0886AB24Cf',
}

export const USDC_ADDRESSES: Index = {
  ethereum: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  polygon: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
  sepolia: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
  arbitrum: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
  base: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  'base-sepolia-testnet': '0x5dEaC602762362FE5f135FA5904351916053cF70',
}

export const USDT_ADDRESSES: Index = {
  ethereum: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  polygon: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  sepolia: '0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0',
  arbitrum: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
  base: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
  'base-sepolia-testnet': '0x4DBD49a3aE90Aa5F13091ccD29A896cbb5B171EB',
}

export const MOONEY_DECIMALS = 18

export const USDC_DECIMALS = 6

// Circle CCTP V2 burns Ethereum USDC and mints native USDC on Arbitrum
// (`USDC_ADDRESSES.arbitrum`). The marketplace spends that native token.
// The Arbitrum canonical ERC-20 gateway would deliver USDC.e instead.
export const CCTP_V2 = {
  ethereumDomain: 0,
  arbitrumDomain: 3,
  tokenMessenger: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d',
  fastFinalityThreshold: 1000,
  // Magic "cctp-forward", hook version 0, empty extra hook data.
  forwardHookData: '0x636374702d666f72776172640000000000000000000000000000000000000000',
  irisApi: 'https://iris-api.circle.com',
} as const

export const VMOONEY_ADDRESSES: Index = {
  ethereum: ethConfig.vMOONEYToken,
  polygon: polygonConfig.vMOONEYToken,
  goerli: goerliConfig.vMOONEYToken,
  sepolia: sepoliaConfig.vMOONEYToken,
  arbitrum: arbitrumConfig.vMOONEYToken,
  base: baseConfig.vMOONEYToken,
  'arbitrum-sepolia': arbitrumSepoliaConfig.vMOONEYToken,
  'base-sepolia-testnet': baseSepoliaConfig.vMOONEYToken,
}

// TODO: This should really be named CITIZEN_NFT_ADDRESSES but we're keeping it for backwards compatibility
export const CITIZEN_ADDRESSES: Index = {
  arbitrum: arbitrumConfig.CitizenNFT,
  sepolia: sepoliaConfig.CitizenNFT,
  'arbitrum-sepolia': '0x853d6B4BA61115810330c7837FDD24D61CBab855',
}

// Predicted CREATE2 address of CitizenCheckout. It has no code until the
// Admin Safe batch in subscription-contracts/script/safe-tx-pricing-batch.json
// is executed. The app keeps the old mint path until that code exists.
export const CITIZEN_CHECKOUT_ADDRESSES: Index = {
  arbitrum: '0xdCad6AD8B576FbD113e17dDB50C924453DE1D04D',
}

// CitizenCheckoutV2 adds referral rewards. The address is the CREATE2 result of
// subscription-contracts/script/PrintCheckoutV2SafeBatch.s.sol, so it is known
// before the Admin Safe executes the batch. The app probes it and keeps using
// V1 until code exists here.
export const CITIZEN_CHECKOUT_V2_ADDRESSES: Index = {
  arbitrum: '0xf4C5B94d830A64fC05b314fEfD722d70d8C97DD2',
}

// CitizenCheckoutV3 sets its own yearly price. The address is the CREATE2 result
// of subscription-contracts/script/PrintCheckoutV3SafeBatch.s.sol and does not
// depend on the ETH price. It is live once `yearPriceWei()` is above zero. Code
// at the address proves nothing: anyone can send the deployment early.
export const CITIZEN_CHECKOUT_V3_ADDRESSES: Index = {
  arbitrum: '0x99C6DC9c16D6CB51fcD9D1aA46fbd1D975444eF4',
}

export const UNISWAP_V3_QUOTER_V2_ADDRESSES: Index = {
  arbitrum: '0x61fFE014bA17989E743c5F6cB21bF9697530B21e',
  ethereum: '0x61fFE014bA17989E743c5F6cB21bF9697530B21e',
  base: '0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a',
}

export const WETH_ADDRESSES: Index = {
  arbitrum: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
  ethereum: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  base: '0x4200000000000000000000000000000000000006',
}

// Every MOONEY/ETH pool, v3 and v4, charges 1%.
export const MOONEY_WETH_POOL_FEE = 10000

export const CITIZEN_TABLE_ADDRESSES: Index = {
  arbitrum: arbitrumConfig.CitizenTable,
  sepolia: sepoliaConfig.CitizenTable,
  'arbitrum-sepolia': '0xfF3F124D91D6eD6A47e1066473a78AaEde4c2fbe',
}

export const CITIZEN_TABLE_NAMES: Index = {
  arbitrum: 'CITIZENTABLE_42161_126',
  sepolia: 'CITIZENTABLE_11155111_1897',
  'arbitrum-sepolia': 'CITIZENTABLE_421614_1058',
}

// Optional discovery index for the Lunar Simulator. Scenario JSON is the
// IPFS pin (CID is the source of truth); this table only indexes metadata for
// listing public scenarios. Provision a table controlled by TABLELAND_PRIVATE_KEY
// and set LUNAR_SIM_TABLE_NAME to enable indexing. When empty, save still works
// (pin-only) and the listing simply returns the bundled demo.
export const LUNAR_SIM_TABLE_NAMES: Index = {
  arbitrum: process.env.LUNAR_SIM_TABLE_NAME || '',
  sepolia: process.env.LUNAR_SIM_TABLE_NAME || '',
  'arbitrum-sepolia': process.env.LUNAR_SIM_TABLE_NAME || '',
}

export const PROJECT_ADDRESSES: Index = {
  arbitrum: '0xCb31829B312923C7502766ef4f36948A7A64cD6A',
  sepolia: '0xAf8A64BfeD40fF4129e624650B0C48F9036C0FE4',
  'arbitrum-sepolia': '0xDC35Dc4F7610678B0389157522734b79ea464101',
}

export const PROJECT_CREATOR_ADDRESSES: Index = {
  arbitrum: '0x2486149B23447c37932471eA6dF091267ebca953',
  sepolia: '0x421041750f6fe6Fb00968CC63d5ab7BfFDD35e96',
  'arbitrum-sepolia': '0xde26EcE3C1Ec58057348e3a7B28359c8cDfae56A',
}

export const SENATORS_ADDRESSES: Index = {
  arbitrum: '0x05b969ef46ad0e533c06b119827b0bf8ace020c8',
  sepolia: '0x3aEd5a0F378A2a20c8d46F30e259A7D9DbC8D304',
}

// List of senators with their addresses and display names
export interface Senator {
  address: string
  name: string
}

export const SENATORS_LIST: { [key: string]: Senator[] } = {
  arbitrum: [
    { address: '0x7F79A7AAf569F350806813d41aebA544cbD017f4', name: 'Trent Tresch' },
    { address: '0x1A1E25BcA28DcA769cb29df860D18e093cC894AE', name: 'Julio Rezende' },
    { address: '0xf85dBC31D0C7bD46EB9Ec684A64D97e41AB04Ce3', name: 'Lakshmi Karan' },
    { address: '0x2d2f4f747e1A56da59ceC9BE3aC7C373E5701BA6', name: 'Michael Castle Miller' },
    { address: '0x8687AB2FF3188F961828FC2131b6150Ee97Bedce', name: 'Kara Howard' },
    { address: '0xA64f2228cceC96076c82abb903021C33859082F8', name: 'Rod Mamin' },
  ],
  sepolia: [
    { address: '0x08B3e694caA2F1fcF8eF71095CED1326f3454B89', name: 'Test Senator 1' },
    { address: '0x80581C6e88Ce00095F85cdf24bB760f16d6eC0D6', name: 'Test Senator 2' },
    { address: '0x679d87D8640e66778c3419D164998E720D7495f6', name: 'Test Senator 3' },
    { address: '0xAF6f2A7643A97b849bD9cf6d3f57e142c5BbB0DA', name: 'Test Senator 4' },
  ],
}

export const NON_PROJECT_PROPOSAL_ADDRESSES: Index = {
  arbitrum: '0xdf4F4a5f3F1143036be4f42a546F399B7cA93EBC',
  sepolia: '0x3804D425a95Ea86cE8B5E260a4f092934C2117b5',
}
export const NON_PROJECT_PROPOSAL_TABLE_NAMES: Index = {
  arbitrum: 'NonProjectProposal_42161_154',
  sepolia: 'NonProjectProposal_11155111_2037',
}
export const PROPOSALS_ADDRESSES: Index = {
  arbitrum: '0xaA928a1189b9320D23754f1D36B6C67d676fd6FE',
  sepolia: '0xffeFE5820dC013fF416217059250961A5dB40973',
}
export const PROPOSALS_TABLE_NAMES: Index = {
  arbitrum: 'Proposals_42161_157',
  sepolia: 'Proposals_11155111_2048',
}

export const PROJECT_TABLE_ADDRESSES: Index = {
  arbitrum: '0x83755AF34867a3513ddCE921E9cAd28f0828CDdB',
  sepolia: '0x784674bEa87F6A6D68970487a48E329F6fDc019E',
  'arbitrum-sepolia': '0x51a5cA8966cA71ac0A0D58DbeF2ec6a932e1490E',
}

export const PROJECT_TABLE_NAMES: Index = {
  arbitrum: 'PROJECT_42161_122',
  sepolia: 'PROJECT_11155111_2033',
  'arbitrum-sepolia': 'PROJECT_421614_1060',
}

export const COMPETITOR_TABLE_ADDRESSES: Index = {
  sepolia: '0x9057Fff69e8b016a214C4f894430F71dad50b42c',
  'arbitrum-sepolia': '0x18200Aec1FE277bbA7cA3cBfecF822F099807fFd',
}
export const DISTRIBUTION_TABLE_ADDRESSES: Index = {
  arbitrum: '0xabD8D3693439A72393220d87aee159952261Ad1f',
  sepolia: '0x5217A95F335cd026c877Eb5C1B0Ae6C82945178D',
  'arbitrum-sepolia': '0x9f0496702Df4889C17b7c6Ef88c74ee0dF14998e',
}
export const DISTRIBUTION_TABLE_NAMES: Index = {
  arbitrum: 'DISTRIBUTION_42161_104',
  sepolia: 'DISTRIBUTION_11155111_1875',
  'arbitrum-sepolia': 'DISTRIBUTION_421614_1062',
}
export const VOTES_TABLE_ADDRESSES: Index = {
  arbitrum: '0xDDD7122193b1d79D95f4E321F2de22467C6cCDCf',
  sepolia: '0x6D65b6FFeacE11c74c24490265bbB18832d62995',
}
export const VOTES_TABLE_NAMES: Index = {
  arbitrum: 'Votes_42161_146',
  sepolia: 'Votes_11155111_1971',
}
/** Votes-shaped table with a timestamp column. */
export const FORECASTS_TABLE_ADDRESSES: Index = {
  arbitrum: '0xcaA79c0E01363dD9226d268e2cc5f07120fA94C1',
  sepolia: '0x8d6d1ea16c1d6d137BCf8ea03F1D4eE1b0790E98',
}
export const FORECASTS_TABLE_NAMES: Index = {
  arbitrum: 'Forecasts_42161_167',
  sepolia: 'Forecasts_11155111_2089',
}
// Live Contributions contracts, redeployed on Nov 3, 2026 from the current
// Contributions.sol (8,000-byte descriptions, 13 submissions per citizen per
// cycle, quarter cycle ids starting at 20264 = Q4 2026, owner-only imports).
// Checked against each contract's getTableName(), DESCRIPTION_MAX(),
// maxPerCycle() and currentCycleId(). Both tables are empty. Owners are the
// admin Safes. They replace the Oct 15 deploys, which capped descriptions at
// 2,000 bytes and used cycle 1.
export const CONTRIBUTIONS_ADDRESSES: Index = {
  arbitrum: '0xdf72dB1BB0a1aDdc6A97628513726090C6223669',
  sepolia: '0xDa4f96E0A0a29f4e59D630440286DA41aCE27FBd',
}
export const CONTRIBUTIONS_TABLE_NAMES: Index = {
  arbitrum: 'CONTRIBUTIONS_42161_169',
  sepolia: 'CONTRIBUTIONS_11155111_2094',
}
export const WBA_VOTE_ID = 0
export const BAIKONUR_VOTE_ID = 1
export const OVERVIEW_DELEGATION_VOTE_ID = 2
export const OVERVIEW_PATH_VOTE_ID = 3
// Optional ISO-8601 deadline for the path vote. When set, the page shows a
// countdown and disables submissions after it passes. Null = open-ended.
export const OVERVIEW_PATH_VOTE_DEADLINE: string | null = null
// Hard close for the path vote, decoupled from the (optional) deadline. When
// true the page stops accepting submissions and reveals the final results from
// the committed snapshot (lib/overview-path-vote/closed-snapshot.json) instead of
// re-tallying live balances, so the published outcome never drifts afterward.
// Regenerate the snapshot with `yarn snapshot:path-vote` before flipping this.
export const OVERVIEW_PATH_VOTE_CLOSED = true
// Hard close for the Overview Flight fundraiser (mission id 4). When true the
// mission page swaps its live progress bar / milestones / Goal + Deadline tiles
// for the wrapped-up "success metrics + Seat Procurement" layout. Set to false
// to re-open the raise (restores the live funding UI). The contribute button
// and deadline countdown are additionally gated on the on-chain deadline/stage,
// so re-opening also requires the re-open ruleset to be live on-chain.
export const OVERVIEW_FLIGHT_RAISE_CLOSED = false
// TODO: Replace with actual $OVERVIEW token address from team
export const OVERVIEW_TOKEN_ADDRESS = '0xc868dFc4Ad388F5d7A8A5c3ECa0cff226d77152a'
export const OVERVIEW_TOKEN_DECIMALS = 18
export const OVERVIEW_BLOCKED_CITIZEN_IDS = [
  22, // Doctor Proctor (Sian Proctor)
  4, // Dr Eiman Jahangir
  158, // ChrisSembroski
  162, // Gretchen Green
  45, // Amanda Nguyen
  77, // Frank White
  119, // Miguel
  1, // Ryan
  3, // Pablo Moncada-Larrotiz
  175, // astrorr (Ron Rosano)
]
export const VOTING_ESCROW_DEPOSITOR_ADDRESSES: Index = {
  arbitrum: arbitrumConfig.VotingEscrowDepositor,
  sepolia: sepoliaConfig.VotingEscrowDepositor,
}
export const VMOONEY_FAUCET_ADDRESSES: Index = {
  arbitrum: '0xE632A675C305F0aF36b1514e924BE99DC1AB9884',
}

export const FEE_HOOK_ADDRESSES: Index = {
  ethereum: ethConfig.FeeHook,
  sepolia: sepoliaConfig.FeeHook,
  'arbitrum-sepolia': arbitrumSepoliaConfig.FeeHook,
  arbitrum: arbitrumConfig.FeeHook,
  base: baseConfig.FeeHook,
}

export const REVNET_ADDRESSES: Index = {
  sepolia: '0x25bc5d5a708c2e426ef3a5196cc18de6b2d5a3d1',
}

export const DEPRIZE_ID = 2

export const CITIZEN_WHITELIST_ADDRESSES: Index = {
  arbitrum: '0xd594DBF360D666c94615Fb186AF3cB1018Be1616',
  sepolia: '0x63A4EBd450e4A291b73f18D08ac755a009d5Bb56',
  'arbitrum-sepolia': '0x0c7dfCC2B97fAAFD852cEaf62B0CD02BdEa4774A',
}

export const CITIZEN_DISCOUNTLIST_ADDRESSES: Index = {
  arbitrum: '0x755D48e6C3744B723bd0326C57F99A92a3Ca3287',
  sepolia: '0x4d6CE01C1ebae5771D8411474fEf69af2d4CdfFa',
  'arbitrum-sepolia': '0xef813421ea5e6bc8d8Ad09E08912149C4b115EcB',
}

export const CITIZEN_ROW_CONTROLLER_ADDRESSES: Index = {
  arbitrum: '0xFc2b60BE853Ee011aee48DA3ab2D8BF5681046f1',
  sepolia: '0x80620708C104633Ca9Ae6cbCb0768F66d9b13E25',
  'arbitrum-sepolia': '0x18A0f907575b0387CcFEaa40e694FF1E83Fe5F18',
}

export const TEAM_ADDRESSES: Index = {
  arbitrum: arbitrumConfig.MoonDAOTeam,
  sepolia: sepoliaConfig.MoonDAOTeam,
}

export const TEAM_CREATOR_ADDRESSES: Index = {
  arbitrum: '0xb11017A04dB4503066Bfbb8acB6a71Fc26869C9d', //v3
  sepolia: '0xbb33d877005aA1bF00F9216ec6bad66ff93eBE86', //v3
}
// team creator arb v2: 0x40C44A32e92358B3407629B1a69225b1858Bc5fe
// team creator arb v1: 0x203f481336A212Eff43E84761792E307975Cf27b

export const TEAM_TABLE_ADDRESSES: Index = {
  arbitrum: '0x36A57e45A1F8e378AA3e35bD8799bBfB5b4C00b3',
  sepolia: '0x6227dBa1e0AbBf6bdc5855327D2293012b91cfeB',
}

export const TEAM_TABLE_NAMES: Index = {
  arbitrum: 'TEAMTABLE_42161_127',
  sepolia: 'TEAMTABLE_11155111_1895',
}

export const TEAM_WHITELIST_ADDRESSES: Index = {
  arbitrum: '0x203ca831edec28b7657A022b8aFe5d28b6BE6Eda',
  sepolia: '0xBB22b6bfb410e62BC103CA6cAcc342bEe42117aA',
}
export const TEAM_DISCOUNTLIST_ADDRESSES: Index = {
  arbitrum: '0x96E054924258E51d8e3b3aB8A6A27920f6cE53ee',
  sepolia: '0x1e638C6120d7eF07e0978b68e22CD80bf5E70986',
}

/** When set, home/banner surfaces this mission. Typed so truthy branches can read fields. */
export type FeaturedMissionConfig = {
  id: string
  name: string
  description: string
}
export const FEATURED_MISSION: FeaturedMissionConfig | null = null
export const MISSION_TABLE_ADDRESSES: Index = {
  arbitrum: arbitrumConfig.MissionTable,
  sepolia: sepoliaConfig.MissionTable,
  ...(arbitrumSepoliaMission.MissionTable
    ? { 'arbitrum-sepolia': arbitrumSepoliaMission.MissionTable }
    : {}),
}

export const MISSION_TABLE_NAMES: Index = {
  arbitrum: 'MissionTable_42161_151',
  sepolia: 'MissionTable_11155111_2026',
  ...(arbitrumSepoliaMission.missionTableLandName
    ? { 'arbitrum-sepolia': arbitrumSepoliaMission.missionTableLandName }
    : {}),
}

// Still the creator that is live today. A new creator takes 2.5% at contribution
// and drops the payout treasury split. Point this at it only after that creator
// is deployed and MissionTable.setMissionCreator has been called. On Arbitrum
// the table is MissionTable_42161_151, and it has a single creator slot.
export const MISSION_CREATOR_ADDRESSES: Index = {
  arbitrum: arbitrumConfig.MissionCreator,
  sepolia: sepoliaConfig.MissionCreator,
  ...(arbitrumSepoliaMission.MissionCreator &&
  arbitrumSepoliaMission.MissionCreator !== '0x0000000000000000000000000000000000000000'
    ? { 'arbitrum-sepolia': arbitrumSepoliaMission.MissionCreator }
    : {}),
}

export const JBV4_CONTROLLER_ADDRESSES: Index = {
  arbitrum: '0xD1c436Eb62e1d23e66842701B09E3d65aA8522E8',
  sepolia: '0xD1c436Eb62e1d23e66842701B09E3d65aA8522E8',
}
export const JBV4_TOKENS_ADDRESSES: Index = {
  arbitrum: '0xa59e9f424901fb9dbd8913a9a32a081f9425bf36',
  sepolia: '0xA59e9F424901fB9DBD8913a9A32A081F9425bf36',
}
export const JBV4_DIRECTORY_ADDRESSES: Index = {
  arbitrum: '0x0bc9f153dee4d3d474ce0903775b9b2aaae9aa41',
  sepolia: '0x0bC9F153DEe4d3D474ce0903775b9b2AAae9AA41',
}
export const JBV4_TERMINAL_ADDRESSES: Index = {
  arbitrum: '',
  sepolia: '0xdb9644369c79c3633cde70d2df50d827d7dc7dbc',
}

export const JBV5_CONTROLLER_ADDRESS = '0x27da30646502e2f642bE5281322Ae8C394F7668a'
export const JBV5_TOKENS_ADDRESS = '0x4d0Edd347FB1fA21589C1E109B3474924BE87636'
export const JBV5_DIRECTORY_ADDRESS = '0x0061E516886A0540F63157f112C0588eE0651dCF'
export const JBV5_TERMINAL_ADDRESS = '0x2dB6d704058E552DeFE415753465df8dF0361846'
export const JBV5_TERMINAL_STORE_ADDRESS = '0xfE33B439Ec53748C87DcEDACb83f05aDd5014744'
export const JB_NATIVE_TOKEN_ADDRESS = '0x000000000000000000000000000000000000EEEe'
export const JB_NATIVE_TOKEN_ID = 61166
export const BENDYSTRAW_JB_VERSION = '5'
//Citzens & Teams Sepolia Hat Tree : https://app.hatsprotocol.xyz/trees/11155111/386
//Citizens & Teams Arbitrum Hat Tree : https://app.hatsprotocol.xyz/trees/42161/42
export const MOONDAO_HAT_TREE_IDS: Index = {
  arbitrum: '0x0000002a',
  sepolia: '0x00000182',
  'arbitrum-sepolia': '0x00000182',
}

//Projects Sepolia Hat Tree : https://app.hatsprotocol.xyz/trees/11155111/729
//ProjectsArbitrum Hat Tree : https://app.hatsprotocol.xyz/trees/42161/70
export const PROJECT_HAT_TREE_IDS: Index = {
  arbitrum: '0x00000046',
  sepolia: '0x000002d9',
  // Testnet projects tree (align with deployment); avoids filtering out every hat when slug is arbitrum-sepolia
  'arbitrum-sepolia': '0x000002d9',
}

export const JOBS_TABLE_ADDRESSES: Index = {
  arbitrum: '0x2113341dEc8a0fB9883Ad494C589d5cdefDDBc1b',
  sepolia: '0x948a3c9057780002286f7e3Dd22699d13b4Ff76d',
  'arbitrum-sepolia': '0x97F9F6DC65b57af7E0B0CB32E5E3153af14E3332',
}

// Fallback Tableland names – used when the on-chain `getTableName()` read
// fails (e.g. RPC rate-limit / Thirdweb hosted RPC blip during ISR build).
// Verified against on-chain reads on 2026-04-21.
export const JOBS_TABLE_NAMES: Index = {
  arbitrum: 'JOBBOARD_42161_158',
  sepolia: 'JOBBOARD_11155111_1899',
  'arbitrum-sepolia': 'JOBBOARD_421614_115',
}

export const MARKETPLACE_ADDRESS =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
    ? polygonConfig.Marketplace
    : sepoliaConfig.Marketplace

export const MARKETPLACE_TABLE_ADDRESSES: Index = {
  arbitrum: '0xF0AeE0c837943fa1919538B12b5d9AE11C5EED05',
  sepolia: '0x46025c3b96B01d551274Ba7AdC6057FD15E0923b',
  'arbitrum-sepolia': '0xE632A675C305F0aF36b1514e924BE99DC1AB9884',
}

export const MARKETPLACE_TABLE_NAMES: Index = {
  arbitrum: 'MARKETPLACE_42161_159',
  sepolia: 'MARKETPLACE_11155111_1898',
  'arbitrum-sepolia': 'MARKETPLACE_421614_116',
}

export const VMOONEY_SWEEPSTAKES: string = ethConfig.vMooneySweepstakesZeroG

export const MARKETPLACE_FEE_SPLIT: string = polygonConfig.MarketplaceFeeSplit || ''

export const LMSR_WITH_TWAP_ADDRESSES: Index = {
  // sepolia: play-harness market (oracle + owner = pmoncada.eth), DePrize id 3.
  // Production markets resolve via DePrizeMint.marketOf(id). H-01 Touchdown
  // (#22) is 0xC717D9ac121E2f7882f007FA046009501Fe0B43C.
  sepolia: '0x36da9d41b673b4115df0e06cefb4c665e2289dd0',
  'arbitrum-sepolia': '0xbd10F66098e123Aa036f7cb1E747e76bbe849eBe',
  // DePrize 1 H-01 replacement (2026-09-11). Same condition as the disposable
  // pre-fix clone 0x351aF5…F211. Per-DePrize markets resolve on-chain via
  // DePrizeMint.marketOf(id); this scalar is the first-market fallback only.
  arbitrum: '0xB7fE1530D300C505295B42268e127ceea5aDe703',
}

// Factories whose implementationMaster includes the H-01 tradeWithTWAP fix.
// Do not create new markets from the Phase 2 factory 0xb40d77bD… (Arbitrum)
// or 0x8787Dc3c… (Sepolia) — those still clone the vulnerable implementation.
export const LMSR_WITH_TWAP_FACTORY_ADDRESSES: Index = {
  sepolia: '0x18778032c44Cd0a7dF81eF9bF3f5aF1b03471a7a',
  // Same 20-byte value as the Sepolia DePrizeRegistry — different chain.
  arbitrum: '0x299F163705AbBFa1A8DE7670F33171730F828F3D',
}
export const CONDITIONAL_TOKEN_ADDRESSES: Index = {
  sepolia: '0xC3B0a34fb9a1c5F9464D7249BF564117e1fe6dE8',
  'arbitrum-sepolia': '0xa0B1b14515C26acb193cb45Be5508A8A46109a27',
  // AUDIT[plan 1.5]: Phase 2 Truffle migrate -f 2 --to 4 (2026-08-18).
  arbitrum: '0x12DAC07Bf586E06a9bDa32c422864C8Fda43FA29',
}
export const COLLATERAL_TOKEN_ADDRESSES: Index = {
  sepolia: '0x8cfF28F922AeEe80d3a0663e735681469F7374c6',
  'arbitrum-sepolia': '0xA441f20115c868dc66bC1977E1c17D4B9A0189c7',
  // Canonical Arbitrum aeWETH (bridged proxy). Do not deploy prediction/WETH9.
  arbitrum: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
}
export const COLLATERAL_DECIMALS = 18

// M4 close-out stack (DePrizeRedeem helper + DePrizeRegistry). Populate per
// chain once `script/deprize/DePrizeRedeem.s.sol` / the registry deploy run;
// the deprize-play harness also accepts manual overrides for testing.
export const DEPRIZE_REDEEM_ADDRESSES: Index = {
  sepolia: '0x1d6122041549a86E84CC3fc0F3b50E7c4420c4Ee',
  'arbitrum-sepolia': '',
  // Public Touchdown redeem helper. The previous stack is 0xb0E06ed7….
  arbitrum: '0x0aeB11c3527DBa0f1081c17C597582DF86E47F06',
}
export const DEPRIZE_REGISTRY_ADDRESSES: Index = {
  sepolia: '0x342fC1Ab7CAcc71d13274D3979EAE17Cf8e93555',
  'arbitrum-sepolia': '',
  // Public Touchdown registry. Prize id 1 is open; a forecast on that page
  // uses vote id 1 on Forecasts_42161_167.
  arbitrum: '0x5620749d0579ff08D0DD2389CF9040523DD7B8ea',
}
// First block worth scanning for DePrize events per chain: the block in which
// DePrizeRegistry was deployed (Etherscan `getcontractcreation`). Every DePrize
// mint router, market and trade was created after this block.
export const DEPRIZE_EVENTS_FROM_BLOCK: Record<string, number> = {
  sepolia: 12008593,
  // Public Touchdown registry creation block.
  arbitrum: 518890846,
}
// DePrizeMint bet router (5% JB prize slice + 95% CTF/LMSR collateral). Populate
// per chain once `script/deprize/DePrizeMint.s.sol` has deployed the router and
// `setMarket(deprizeId, lmsr)` has bound the market. Empty until then — the
// production UI degrades gracefully (betting disabled with a notice) when unset.
export const DEPRIZE_MINT_ADDRESSES: Index = {
  sepolia: '0xbed33e958Bc04651cd879Fe2c5AC2175Dd938571',
  'arbitrum-sepolia': '',
  // Public Touchdown mint. marketOf(1) is the seeded market.
  arbitrum: '0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765',
}
// DePrizeFeeRouter: owns the LMSR market and routes its accrued 1% trade fees
// into the DePrize's Juicebox prize pool (sweepFees is permissionless). Populate
// per chain once `script/deprize/DePrizeFeeRouter.s.sol` has deployed it and the
// market's LMSR ownership has been transferred to it. Empty = no post-sell sweep
// (bets still sweep on-chain via DePrizeMint once its feeRouter is set).
export const DEPRIZE_FEE_ROUTER_ADDRESSES: Index = {
  sepolia: '',
  'arbitrum-sepolia': '',
  arbitrum: '0x0EF00977e37e2e106BB6E9fa15952bB43a2761e1',
}
// ---------------------------------------------------------------------------
// Play-harness only (`ui/pages/deprize-play.tsx`).
// Production admin/detail pages derive oracle/questionId per DePrize via
// `ui/lib/deprize/competitions.ts` and on-chain role checks — do not wire these
// globals into `DePrizeAdminPanel` or `/deprize/[id]`.
// ---------------------------------------------------------------------------

// questionId used when the play market's condition was prepared
// (prediction/deprize.config.js DEPRIZE_QUESTION_ID). Needed by reportPayouts;
// the conditionId is keccak256(oracle, questionId, outcomeSlotCount).
// Verified for the fresh Sepolia market: keccak256(ORACLE_ADDRESS, 0x..04, 3)
// == the market's conditionId (0xe4f0ce...e720).
export const DEPRIZE_QUESTION_ID =
  '0x0000000000000000000000000000000000000000000000000000000000000004'

// DePrize id in the registry that the play market resolves to (the helper's
// previewRedeem/redeem take this id).
export const DEPRIZE_PLAY_ID = 3

// AUDIT[plan Phase 6.2]: chain-indexed so mainnet does not inherit Sepolia
// EOAs. Production admin derives the oracle from keccak(caller, questionId,
// n) vs the market condition (`competitions.ts`); these maps are for the
// play harness and any leftover scalar readers.
export const ORACLE_ADDRESSES: Index = {
  sepolia: '0x679d87D8640e66778c3419D164998E720D7495f6',
  'arbitrum-sepolia': '',
  // Deployer EOA — the CTF oracle baked into DePrize 1's condition id. This is
  // the internal-competition setup; move to the admin Safe before a public
  // prize, which requires preparing a new condition (the oracle is immutable
  // once the condition exists).
  arbitrum: '0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011',
}
export const OPERATOR_ADDRESSES: Index = {
  sepolia: '0x679d87D8640e66778c3419D164998E720D7495f6',
  'arbitrum-sepolia': '',
  arbitrum: '0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011',
}

// Play-harness scalars (Sepolia). Do not wire into `/deprize/[id]`.
export const ORACLE_ADDRESS = ORACLE_ADDRESSES.sepolia
export const OPERATOR_ADDRESS = OPERATOR_ADDRESSES.sepolia

export const MOONDAO_TREASURY: string = '0xce4a1E86a5c47CD677338f53DA22A91d85cab2c9'
export const MOONDAO_L2_TREASURY: string = '0x8C0252c3232A2c7379DDC2E44214697ae8fF097a'
export const MOONDAO_ARBITRUM_TREASURY: string = '0xAF26a002d716508b7e375f1f620338442F5470c0'
export const MOONDAO_ARBITRUM_EXECUTIVE_SAFE = '0xdFc31084ad3887076913e5d0759a27C65A3C5291'
export const MOONDAO_POLYGON_TREASURY: string = '0x8C0252c3232A2c7379DDC2E44214697ae8fF097a'
export const DEAD_ADDRESS: string = ' 0x000000000000000000000000000000000000dEaD'

export const TICKET_TO_SPACE_ADDRESS =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
    ? '0x6434c90c9063F0Bed0800a23c75eBEdDF71b6c52' //polygon
    : '0x5283b6035cfa7bb884b7f6a146fa6824ec9773c7' //mumbai

export const CK_NEWSLETTER_FORM_ID = '3715552'
export const CK_NETWORK_SIGNUP_FORM_ID = '7238581'
export const CK_NETWORK_SIGNUP_TAG_ID = '5470351'
export const CK_MISSION_FRANK_DONOR_TAG_ID = '20982875'

export const UNIVERSAL_ROUTER_ADDRESSES: Index = {
  ethereum: '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD',
  polygon: '0xec7BE89e9d109e7e3Fec59c222CF297125FEFda2',
  sepolia: '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD',
  arbitrum: '0x5E325eDA8064b456f4781070C0738d849c824258',
  base: '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD',
  'arbitrum-sepolia': '0x4A7b5Da61326A6379179b40d00F57E5bbDC962c2',
  'base-sepolia-testnet': '0x050E797f3625EC8785265e1d9BDd4799b97528A1',
}

export const UNISWAP_V4_ROUTER_ADDRESSES: Index = {
  ethereum: '0x66a9893cC07D91D95644AEDD05D03f95e1dBA8Af',
  sepolia: sepoliaConfig.UniswapV4Router,
  arbitrum: arbitrumConfig.UniswapV4Router,
  base: '0x6fF5693b99212Da76ad316178A184AB56D299b43',
}

export const UNISWAP_V4_QUOTER_ADDRESSES: Index = {
  ethereum: '0x52f0e24d1c21c8a0cb1e5a5dd6198556bd9e1203',
  sepolia: '0x61B3f2011A92d183C7dbaDBdA940a7555Ccf9227',
  arbitrum: '0x3972C00f7ed4885e145823eb7C655375d275A1C5',
  base: '0x0d5e0F971ED27FBfF6c2837bf31316121532048D',
}

export const CITIZEN_CROSS_CHAIN_MINT_ADDRESSES: Index = {
  'arbitrum-sepolia': '0xF4f865fA947376f47C74ffD05dd59763c0824bAD',
  ethereum: '0xDc07FbCcF7Dd55014C8A2a605C671d01137B4937',
  base: '0xe5709Bc44427DCEF81fF2F718DFc6A032fD23bbF',
}

export const CITIZEN_CROSS_CHAIN_RECEIVER_ADDRESSES: Index = {
  arbitrum: '0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da',
}

// Shared across chains
export const MISSION_CROSS_CHAIN_PAY_ADDRESS = '0x32D7ceD515A27CB60c6dcAd47225A7f300134983'

export const LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID: {
  [key: string]: number
} = {
  'arbitrum-sepolia': 40161, //sepolia eid
  'op-sepolia': 40161, //sepolia eid
  base: 30110, //arbitrum eid
  ethereum: 30110, //arbitrum eid
}

// LayerZero limit: 0.24 ETH maximum per transaction (total including fees)
export const LAYERZERO_MAX_ETH = 100
export const LAYERZERO_MAX_CONTRIBUTION_ETH = 100

//GCP HSM Signer used for XP oracle verification, citizen referrals and gasless transactions
export const GCP_HSM_SIGNER_ADDRESS = '0xb206325e6562517532686dfeeead4c104d9f5d32'

export const XP_ORACLE_CHAIN = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arbitrum' : 'sepolia'

export const XP_ORACLE_CHAIN_ID = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 42161 : 11155111

export const XP_ORACLE_NAME = 'MoonDAO XP Oracle'
export const XP_ORACLE_VERSION = '1.0.0'
export const XP_ORACLE_SIGNER_PK = process.env.XP_ORACLE_SIGNER_PK

export const XP_ORACLE_ADDRESSES: Index = {
  arbitrum: '0x0e031bD22d4De6B9944b7393fEfdBb813D245D94',
  sepolia: '0x1b170AeAa10cF10d788444628490c9d96Ce1dA13',
}

export const XP_MANAGER_ADDRESSES: Index = {
  arbitrum: '0x96B260A0D01B41594d9CbacE3d95db51A8142224',
  sepolia: '0x51E4a50a98A1600291F18436FDC3b415328A4BbC',
}

export const XP_MANAGER_IMPLEMENTATION_ADDRESSES: Index = {
  arbitrum: '0xE2246ac28aF192dC57BB8b652e49633f423176dc',
  sepolia: '0x22BA498E56e96E45521b186BD063f60FcEC338A7',
}

export const HAS_JOINED_A_TEAM_VERIFIER_ADDRESSES: Index = {
  arbitrum: '0xFB2bF2C0Ad209ccbdEe9d9303c6f1C572dc80e7e',
  sepolia: '0xFB2bF2C0Ad209ccbdEe9d9303c6f1C572dc80e7e',
}

export const HAS_COMPLETED_CITIZEN_PROFILE_VERIFIER_ADDRESSES: Index = {
  arbitrum: '0x9f696baCb87068A74Cd5fAe1c3B6F61caB6500e4',
  sepolia: '0xA71dFED5358B6AcA8e4d4773D5dbCa92e3556c40',
}

export const HAS_SUBMITTED_ISSUE_VERIFIER_ADDRESSES: Index = {
  arbitrum: '0x2d02119F528Aa4Da0494B60B60580Cc27BFE1424',
  sepolia: '0x69baeEFde781720838e81cE09a6C004F6C2437ee',
}

export const HAS_VOTING_POWER_VERIFIER_ADDRESSES: Index = {
  arbitrum: '0x406894255f40D2113699D005eE3A51b752FE6674',
  sepolia: '0xf65AFD18599de2ae8AF757572d787453C7Bd1Df4',
}

export const HAS_VOTED_VERIFIER_ADDRESSES: Index = {
  arbitrum: '0x4cd72338f72C49971e724939f35Aa046427c7E78',
  sepolia: '0x5EEA856Ce9E3015Ba2dEcBDC25Ed7Ea7ab5F70F0',
}

export const HAS_CONTRIBUTED_VERIFIER_ADDRESSES: Index = {
  arbitrum: '0xe4Bfea51BC2FBA9Bc4E1119779395857b441b5DC',
  sepolia: '0x5a94463Aa3342Ee2a660521158EF184934E674Bd',
}

export const HAS_SUBMITTED_PR_VERIFIER_ADDRESSES: Index = {
  arbitrum: '0x1147D688f3eAfc54610D5d705BcAde950B4E7eF2',
  sepolia: '0x9Cba0A6619b398Cb6682b8e5D8eca766670164AA',
}

export const DISCORD_GUILD_ID = '914720248140279868'
export const GENERAL_CHANNEL_ID = '914720248140279871'
// Community contribution announcements, kept out of #general.
export const CONTRIBUTIONS_CHANNEL_ID = '999845612277211277'
export const TEST_CHANNEL_ID = '1308513773879033886'
export const DISCORD_CITIZEN_ROLE_ID =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
    ? '1293939046774739106' //@Citizen
    : '1331745916117323849' //@CitizenTest

export const DISCORD_VOTER_ROLE_ID = '1075090331055435786'

export const DISCORD_DELEGATE_ROLE_ID = '1075096990322528298'

export const HATS_ADDRESS = '0x3bc1A0Ad72417f2d411118085256fC53CBdDd137'

export const HATS_PASSTHROUGH_MODULE_ADDRESS = '0x050079a8fbFCE76818C62481BA015b89567D2d35'

// Origins of the Tableland validator gateways, with no trailing slash. The
// public tableland.network gateways are gone; tableland.moondao.com is our own
// validator (GCP project moondao-471622) and indexes both Arbitrum and Sepolia.
// next.config.js reads the same env vars to allow them in `connect-src`.
export const TABLELAND_MAINNET_GATEWAY =
  process.env.NEXT_PUBLIC_TABLELAND_MAINNET_GATEWAY || 'https://tableland.moondao.com'
export const TABLELAND_TESTNET_GATEWAY =
  process.env.NEXT_PUBLIC_TABLELAND_TESTNET_GATEWAY || 'https://tableland.moondao.com'

export const TABLELAND_ENDPOINT = `${
  process.env.NEXT_PUBLIC_CHAIN != 'mainnet' ? TABLELAND_TESTNET_GATEWAY : TABLELAND_MAINNET_GATEWAY
}/api/v1/query`

export const CHAIN_TOKEN_NAMES: Index = {
  ethereum: 'ETH',
  polygon: 'MATIC',
  arbitrum: 'ETH',
  base: 'ETH',
  sepolia: 'ETH',
  'arbitrum-sepolia': 'ETH',
  'base-sepolia': 'ETH',
  'base-sepolia-testnet': 'ETH',
  'op-sepolia': 'ETH',
}

export const IPFS_GATEWAY = 'https://gray-main-toad-36.mypinata.cloud/ipfs/'

export const ARBITRUM_ASSETS_URL = `https://safe-client.safe.global/v1/chains/42161/safes/${MOONDAO_ARBITRUM_TREASURY}/balances/usd?trusted=true`
export const POLYGON_ASSETS_URL = `https://safe-client.safe.global/v1/chains/137/safes/${MOONDAO_POLYGON_TREASURY}/balances/usd?trusted=true`
export const BASE_ASSETS_URL =
  'https://safe-client.safe.global/v1/chains/8453/safes/0x871e232Eb935E54Eb90B812cf6fe0934D45e7354/balances/usd?trusted=true'
export const STAKED_ETH_ADDRESS = '0xbbb56e071f33e020daEB0A1dD2249B8Bbdb69fB8'

export const MOONDAO_MISSIONS_PAYMENT_TERMINAL_SUBGRAPH_URL =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
    ? `https://api.studio.thegraph.com/query/38443/missions-payment-terminal-arb/version/latest`
    : 'https://api.studio.thegraph.com/query/38443/moondao-missions-payment-terminal-sepolia/version/latest'

export const MOONDAO_NETWORK_SUBGRAPH_URL =
  'https://api.studio.thegraph.com/query/38443/moondao-network/version/latest'
export const MOONDAO_MISSIONS_SUBGRAPH_URL =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
    ? 'https://api.studio.thegraph.com/query/38443/moon-dao-missions-arb/version/latest'
    : 'https://api.studio.thegraph.com/query/38443/moondao-missions-sepolia/version/latest'
export const TICK_SPACING = 200

export const BEACONCHAIN_API_BASE = 'https://beaconcha.in/api/v1'
export const FREE_MINT_THRESHOLD = 30e15 // 0.03 ETH in wei
export const FREE_MINT_THRESHOLD_LABEL = `${FREE_MINT_THRESHOLD / 1e18} ETH (~$100)`

export const EB_TEAM_ID = '0'

// Marketplace listing tag that turns a listing into a "gift a citizenship"
// item. On a verified purchase the buyer is issued a one-time, fully-sponsored
// citizen invite link (see pages/api/marketplace/marketplace-purchase.ts) that
// they can share with whoever they want to gift citizenship to. Only meaningful
// on the EB team listing.
export const CITIZENSHIP_GIFT_TAG = 'citizenship-gift'

/** MoonDAO docs — Overview Effect Flight mission (e.g. mission id 4). */
export const OVERVIEW_FLIGHT_TERMS_AND_CONDITIONS_DOCS_URL =
  '/docs/Legal/Overview-Effect-Flight/Overview-Effect-Flight-Terms-and-Conditions'

// ---------------------------------------------------------------------------
// PROJECT CYCLE — single source of truth for the quarterly project system.
// ---------------------------------------------------------------------------
// This is the ONE object the Executive Branch edits when rolling the project
// system forward to a new cycle. Everything below (phase flags, budgets,
// deadlines, retro pool) is derived from it so the per-cycle numbers can never
// drift apart across quarters.
//
// Rolling to the NEXT cycle (once, by editing this object):
//   1. Bump `quarter` / `year` and the three deadline strings.
//   2. Set `budgetUSD` to the new quarterly budget.
//   3. Set `phase` to 'intake' (proposal submission opens first).
//   4. Update `retro` for the cohort being paid out this cycle (the prior
//      quarter's completed projects) — see the field comments below.
//   5. Reset `memberVoteExcludedAddresses` to [].
//   6. Reset `submissionGraceDays` to 0 (only set it for a one-cycle extension).
//
// Advancing WITHIN a cycle (intake -> Senate -> Member -> idle) no longer
// requires a redeploy: an operator clicks "Advance Phase" on /projects, which
// runs the required on-chain calls and flips a live phase override stored in
// Upstash KV (see `lib/operator/cyclePhase.ts`). `phase` here is the
// deploy-time DEFAULT / fallback the live override layers on top of.
// Overrides are stamped to this object's quarter/year, so a leftover
// wrap-up from the previous cycle is ignored automatically.
export type ProjectCyclePhase = 'intake' | 'senate' | 'member' | 'idle'

export interface ProjectCycleConfig {
  // Deploy-time default phase. 'intake' = proposal submission + Senate
  // review/edits, 'senate' = Senate Vote, 'member' = Member Vote +
  // Retroactive rewards (they run concurrently), 'idle' = nothing active
  // (between cycles / wrapped up). The operator "Advance Phase" button moves
  // the LIVE phase forward without a redeploy.
  phase: ProjectCyclePhase
  // Calendar quarter/year the current proposals belong to (the Senate/Member
  // vote cohort). The retro cohort is always the PRIOR quarter.
  quarter: number
  year: number
  // When true, POST /api/proposals/submit rejects *new* proposals after the
  // submission window closes while the live phase is still `intake`. The
  // window closes at 3:00 AM Pacific on the morning after `submissionDeadline`,
  // plus `submissionGraceDays`. Author edits stay open through `editingDeadline`.
  enforceSubmissionDeadline: boolean
  // Extra calendar days after the usual 3:00 AM Pacific close. 0 is the
  // standing rule (an October 8 deadline closes at 3:00 AM Pacific on
  // October 9). Reset to 0 when rolling the next quarter.
  submissionGraceDays: number
  // When false, the Member Vote phase is still on (results panel, badge, etc.
  // still render) but the submit/edit Distribution UI is hidden — used to
  // close member-vote submissions while keeping the rest of the cycle intact.
  memberVoteSubmissionsOpen: boolean
  // Addresses (lowercase) whose Member Vote distribution is dropped from THIS
  // cycle's tally (both the read-only display and the on-chain close). Past
  // quarters are unaffected so historical audits stay reproducible. Use for
  // one-off disqualifications; the row stays in the table for the audit trail.
  memberVoteExcludedAddresses: string[]
  // Deadlines shown on /projects and the project banner.
  // Second Thursday of the quarter. The submission window stays open until
  // 3:00 AM Pacific the next morning (see submissionGraceDays).
  submissionDeadline: string
  editingDeadline: string // 48 hours before the third Thursday
  votingDate: string // third Thursday of the quarter
  // Quarterly project pot in USD (stablecoins): 3% of official liquid AUM
  // (MDP-267 / v9.0), rounded to the nearest $500. Per-proposal grant cap
  // is ¼ of this. See docs Projects/Project-System.
  budgetUSD: number
  // Retroactive rewards pool for the cohort being paid THIS cycle — i.e. the
  // PRIOR quarter's completed projects. These are pinned to the retro cohort's
  // own quarter and must NOT be derived from `budgetUSD` (which describes the
  // current Senate/Member-vote cohort, a different quarter).
  retro: {
    // Primary payout asset. 'USDC' uses `usdBudget`; 'ETH' uses `ethBudget`.
    payoutToken: 'ETH' | 'USDC'
    // USDC pool for projects (post-upfront remainder) when payoutToken='USDC'.
    usdBudget: number
    // ETH pool for projects (post-upfront remainder) when payoutToken='ETH'.
    ethBudget: number
    // Community circle's slice of the primary asset = 10% of the retro
    // cohort's OWN quarterly budget (before upfront funding). Parallel cohort,
    // not a carve-out of the project pool. ETH cycles: set to the ETH amount.
    communityCirclePrimary: number
  }
}

export const PROJECT_CYCLE: ProjectCycleConfig = {
  // Q1 2027 intake. A leftover Upstash override stamped to a previous
  // cycle (or unstamped, from before cycle-stamping shipped) is ignored
  // automatically — see `resolveLivePhase`.
  phase: 'intake',
  quarter: 1,
  year: 2027,
  enforceSubmissionDeadline: true,
  submissionGraceDays: 0,
  memberVoteSubmissionsOpen: false,
  memberVoteExcludedAddresses: [],
  // Q1 2027 deadlines (second Thursday / 48h before third Thursday / third Thursday).
  submissionDeadline: 'January 14, 2027',
  editingDeadline: 'January 19, 2027',
  votingDate: 'January 21, 2027',
  // Q1 2027 (MDP-267 / v9.0): $10,000 = 3% of official liquid AUM
  // ($326,844) at 2026-10-01 00:00 UTC (ETH $2,684.71), rounded to the
  // nearest $500. Grant cap $2,500 (¼ pot). Official AUM = eight
  // designated Safes + Uniswap V3 WETH; exclude MOONEY and staked ETH.
  // Recalculated 2026-12-14 via
  // `scripts/calculate-budget.mjs --year 2027 --quarter 1`.
  budgetUSD: 10000,
  retro: {
    // Q4 2026 retroactives (the cohort paid out this cycle), USDC-paid
    // under the v9 rules that cycle ran:
    //   - $1,300 for projects = ($8,500 * 0.9) - $6,350 upfront to the
    //     3 Member-Vote winners at min(ask, $2,125) (MDP-273 $2,100 +
    //     MDP-274 $2,125 + MDP-276 $2,125).
    //   - $850 community circle = 10% of Q4's $8,500 budget (pinned to
    //     the cohort's own quarter, NOT the current $10,000 pot).
    // The prior ETH cycle (Q1 2026) kept 2.215 ETH here for reference.
    payoutToken: 'USDC',
    usdBudget: 1300,
    ethBudget: 2.215,
    communityCirclePrimary: 850,
  },
}

// Project System Configuration (deadlines/links surfaced on /projects + banner).
// Derived from PROJECT_CYCLE so the deadlines live in exactly one place.
export const PROJECT_SYSTEM_CONFIG = {
  submissionDeadline: PROJECT_CYCLE.submissionDeadline,
  // Approval timeline details
  senateReviewDays: 1, // Senate reviews the day after submission
  editingDeadline: PROJECT_CYCLE.editingDeadline,
  votingDate: PROJECT_CYCLE.votingDate,
  submissionUrl: 'https://moondao.com/propose',
  docsUrl: '/docs/Projects/Project-System',
}

// Voting Phase Flags — derived from PROJECT_CYCLE.phase. These are the
// DEPLOY-TIME defaults only. After an operator "Advance Phase", the live
// phase may differ (see `lib/operator/cyclePhase.ts` + `useLivePhase`).
// Client UI that gates on the current vote window should use `useLivePhase`
// (or a server-resolved live phase prop), not these constants.
// Member Vote and the Retroactive rewards window run concurrently, so both
// derive from the 'member' phase.
export const IS_INTAKE = PROJECT_CYCLE.phase === 'intake'
export const IS_SENATE_VOTE = PROJECT_CYCLE.phase === 'senate'
export const IS_MEMBER_VOTE = PROJECT_CYCLE.phase === 'member'
export const IS_REWARDS_CYCLE = PROJECT_CYCLE.phase === 'member'

// See PROJECT_CYCLE.memberVoteSubmissionsOpen.
export const MEMBER_VOTE_SUBMISSIONS_OPEN = PROJECT_CYCLE.memberVoteSubmissionsOpen

// See PROJECT_CYCLE.memberVoteExcludedAddresses.
export const MEMBER_VOTE_EXCLUDED_ADDRESSES: string[] = PROJECT_CYCLE.memberVoteExcludedAddresses

// Quarterly budget in USD (stablecoins). See PROJECT_CYCLE.budgetUSD.
export const NEXT_QUARTER_BUDGET_USD = PROJECT_CYCLE.budgetUSD

// Alias used by the retroactive rewards system (ProjectRewards.tsx / getPayouts).
// The 10% community-circle carve-out is handled inside runQuadraticVoting
// (budgetPercentMinusCommunityFund = 90), so this stays equal to the full budget.
export const USD_BUDGET = NEXT_QUARTER_BUDGET_USD

// Per MDP-267: each funded project receives min(ask, ¼ of the pot).
export const MAX_BUDGET_USD = Math.round(NEXT_QUARTER_BUDGET_USD / 4)

// Public UI that prints NEXT_QUARTER_BUDGET_USD / MAX_BUDGET_USD.
// Q4 2026 figure is confirmed and pinned ($8,500 / max $2,125).
export const ANNOUNCE_PROJECT_BUDGET = true

// Addresses that have manager-level access on ALL teams (can add jobs and
// marketplace listings on behalf of any team). Lowercase for comparison.
export const SUPER_MANAGERS: string[] = [
  '0x679d87d8640e66778c3419d164998e720d7495f6', // pmoncada.eth
  '0xb2d3900807094d4fe47405871b0c8adb58e10d42', // ryand2d.eth
  '0xaf6f2a7643a97b849bd9cf6d3f57e142c5bbb0da', // miguel.eth
]

// MoonDAO steward wallets added as co-signers on every new team's Safe (in
// addition to the team lead/creator). The MoonDAOTeamCreator contract passes the
// members array straight through as the Safe owners and uses a majority
// threshold, so lead + Ryan + Pablo yields a 2/3 Safe: the two stewards can help
// teams that are new to multisigs get set up (mint manager/member hats) without
// needing the lead online. Checksummed for Safe owner setup.
export const DEFAULT_TEAM_MULTISIG_SIGNERS: string[] = [
  '0xB2d3900807094D4Fe47405871B0C8AdB58E10D42', // ryand2d.eth
  '0x679d87D8640e66778c3419D164998E720D7495f6', // pmoncada.eth
]

// Hard-coded allowlist of wallet addresses that can use the operator panel
// on /projects (start the retro cycle, mark projects eligible, etc.).
// Lowercase for cheap comparison.
export const OPERATORS: string[] = [
  '0x679d87d8640e66778c3419d164998e720d7495f6', // pmoncada.eth
  '0xb2d3900807094d4fe47405871b0c8adb58e10d42', // ryand2d.eth
  '0xaf6f2a7643a97b849bd9cf6d3f57e142c5bbb0da', // miguel
]

// Retroactive rewards pool for the *currently-voting* cycle — all derived
// from PROJECT_CYCLE.retro so the pool, payout token, and community circle
// stay pinned together to the retro cohort's own quarter (never the live
// project budget). Past cycles are pinned in `HISTORICAL_RETRO_POOLS`
// (see `lib/proposals/computeRetroactiveOutcome.ts`) so these constants only
// need to track the current cycle.
export const RETRO_PAYOUT_TOKEN: 'ETH' | 'USDC' = PROJECT_CYCLE.retro.payoutToken

export const RETRO_ETH_BUDGET = PROJECT_CYCLE.retro.ethBudget

export const RETRO_USD_BUDGET = PROJECT_CYCLE.retro.usdBudget

// Community circle's slice of the primary asset for the currently-voting
// cycle. A parallel cohort (10% of the retro cohort's original quarterly
// budget, before upfront funding) — NOT a carve-out of the project pool, so
// it does not scale down when projects get funded upfront. Surfaced alongside
// the project pool so every part of the cycle's spend is visible. Zero when
// the cycle pays in ETH but no ETH community circle is configured.
export const RETRO_PRIMARY_COMMUNITY_CIRCLE: number = PROJECT_CYCLE.retro.communityCirclePrimary

// Player URL for the "Welcome, Citizen" dashboard tour (1:34). New citizens
// see it once right after minting; any citizen can replay it from the
// dashboard header. If the video is unlisted, paste the exact embed URL from
// Vimeo's Share → Embed, including its `?h=` privacy hash. Leave empty to hide
// both the modal and the link.
export const DASHBOARD_TOUR_VIMEO_URL: string = 'https://player.vimeo.com/video/1236002390'
