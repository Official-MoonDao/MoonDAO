import { expect } from 'chai'
import ForecastsAbi from 'const/abis/Forecasts.json'
import { GENERAL_CHANNEL_ID, TEST_CHANNEL_ID } from 'const/config'
import { ethers } from 'ethers'
import fs from 'fs'
import path from 'path'
import { encodeFunctionData, type Abi } from 'viem'
import { deprizeIdForForecastVote } from '@/lib/deprize/competitions'
import { BET_EVENT_SIGNATURE } from '@/lib/deprize/eventSignatures'
import { encodeForecastVote } from '@/lib/deprize/forecastVote'
import {
  buildPredictionDiscordContent,
  formatNoticeEth,
  memoryNoticeStore,
  parseBetLog,
  parseForecastCalldata,
  predictionChannelId,
  publishPredictionAnnouncement,
  resolvePredictionSubject,
} from '@/lib/discord/predictionNotification'
import { ATLAS_FORECAST_VOTE_IDS } from '@/lib/forecasts/atlasBook'

const BETTOR = '0x1111111111111111111111111111111111111111'
const MINT = '0x2222222222222222222222222222222222222222'

describe('prediction discord notification', () => {
  it('posts to general on mainnet and the test channel otherwise', () => {
    expect(predictionChannelId({ NEXT_PUBLIC_CHAIN: 'mainnet' })).to.equal(GENERAL_CHANNEL_ID)
    expect(predictionChannelId({ NEXT_PUBLIC_CHAIN: 'testnet' })).to.equal(TEST_CHANNEL_ID)
    expect(predictionChannelId({})).to.equal(TEST_CHANNEL_ID)
  })

  it('formats the stake the bettor actually paid', () => {
    expect(formatNoticeEth(5n * 10n ** 16n)).to.equal('0.05 ETH')
    expect(formatNoticeEth(10n ** 18n)).to.equal('1 ETH')
    expect(formatNoticeEth(10n ** 12n)).to.equal('0.000001 ETH')
  })

  it('names the prize and competitor from the registry', () => {
    expect(deprizeIdForForecastVote('arbitrum', 1)).to.equal(1)
    expect(deprizeIdForForecastVote('arbitrum', 2)).to.equal(undefined)
    expect(
      deprizeIdForForecastVote('arbitrum', ATLAS_FORECAST_VOTE_IDS['shared-first-tracks'])
    ).to.equal(2)

    const touchdown = resolvePredictionSubject({
      chainSlug: 'arbitrum',
      id: 1,
      outcomeIndex: 0,
      origin: 'https://moondao.com/',
      kind: 'bet',
    })
    expect(touchdown.prizeTitle).to.equal('Touchdown')
    expect(touchdown.prizeUrl).to.equal('https://moondao.com/deprize/arb/1')
    expect(touchdown.teamName).to.equal('Voyager Lunar Systems')

    const atlas = resolvePredictionSubject({
      chainSlug: 'arbitrum',
      id: ATLAS_FORECAST_VOTE_IDS['shared-next-landing'],
      outcomeIndex: 6,
      origin: 'https://moondao.com',
      kind: 'predict',
    })
    expect(atlas.prizeTitle).to.equal('Touchdown — next successful lunar landing')
    expect(atlas.prizeUrl).to.equal('https://moondao.com/deprize/shared-next-landing')
    expect(atlas.teamName).to.equal('SpaceX')
  })

  it('reads the pick out of a forecast write', () => {
    const abi = (ForecastsAbi as { abi: Abi }).abi
    const inserted = encodeFunctionData({
      abi,
      functionName: 'insertIntoTable',
      args: [1n, encodeForecastVote([0, 100], 0)],
    })
    expect(parseForecastCalldata(inserted)).to.deep.equal({
      voteId: 1,
      outcomeIndex: 1,
      updated: false,
    })

    const updated = encodeFunctionData({
      abi,
      functionName: 'updateTableCol',
      args: [1_000_002n, encodeForecastVote([100], 4)],
    })
    expect(parseForecastCalldata(updated)?.updated).to.equal(true)
    expect(parseForecastCalldata('0x')).to.equal(null)
  })

  it('reads the stake out of a Bet log', () => {
    const encoded = new ethers.utils.Interface([BET_EVENT_SIGNATURE]).encodeEventLog('Bet', [
      1,
      BETTOR,
      6,
      ethers.utils.parseEther('2'),
      ethers.utils.parseEther('0.04'),
      ethers.utils.parseEther('0.01'),
    ])
    const bet = parseBetLog([{ address: MINT, data: encoded.data, topics: encoded.topics }], MINT)
    expect(bet).to.deep.equal({
      deprizeId: 1,
      outcomeIndex: 6,
      bettor: BETTOR.toLowerCase(),
      costWei: 4n * 10n ** 16n,
      sliceWei: 10n ** 16n,
      payoutWei: 2n * 10n ** 18n,
    })
    expect(
      parseBetLog([{ address: BETTOR, data: encoded.data, topics: encoded.topics }], MINT)
    ).to.equal(null)
  })

  it('announces the prediction, and the ETH behind it when there is a bet', () => {
    const predict = buildPredictionDiscordContent({
      kind: 'predict',
      updated: false,
      actorName: 'Ada',
      actorUrl: 'https://moondao.com/citizen/ada-1',
      teamName: 'SpaceX',
      prizeTitle: 'Touchdown',
      prizeUrl: 'https://moondao.com/deprize/arb/1',
    })
    expect(predict).to.equal(
      '## [**Ada**](https://moondao.com/citizen/ada-1) predicted **SpaceX** in [**Touchdown**](https://moondao.com/deprize/arb/1).'
    )

    const bet = buildPredictionDiscordContent({
      kind: 'bet',
      updated: false,
      actorName: '@everyone',
      teamName: 'SpaceX',
      prizeTitle: 'Touchdown',
      prizeUrl: 'https://moondao.com/deprize/arb/1',
      stakeWei: 5n * 10n ** 16n,
      payoutWei: 2n * 10n ** 18n,
    })
    expect(bet).to.include('bet **0.05 ETH**')
    expect(bet).to.include('To win **2 ETH**')
    expect(bet).to.not.include('@everyone')
  })

  it('posts a transaction once, and keeps a changed prediction quiet', async () => {
    const store = memoryNoticeStore()
    const sent: string[] = []
    const post = async (content: string) => {
      sent.push(content)
      return { ok: true }
    }
    const base = {
      store,
      post,
      txHash: '0x' + 'ab'.repeat(32),
      kind: 'predict' as const,
      updated: false,
      chainSlug: 'arbitrum',
      scopeId: 1,
      wallet: BETTOR,
      content: 'predicted',
    }
    expect((await publishPredictionAnnouncement(base)).posted).to.equal(true)
    expect((await publishPredictionAnnouncement(base)).reason).to.equal('duplicate')

    const changed = await publishPredictionAnnouncement({
      ...base,
      txHash: '0x' + 'cd'.repeat(32),
      updated: true,
      content: 'updated',
    })
    expect(changed.reason).to.equal('cooldown')
    expect(sent).to.deep.equal(['predicted'])
  })

  it('lets the same transaction try again when Discord rejects it', async () => {
    const store = memoryNoticeStore()
    let ok = false
    const result = await publishPredictionAnnouncement({
      store,
      post: async () => ({ ok }),
      txHash: '0x' + 'ef'.repeat(32),
      kind: 'bet',
      updated: false,
      chainSlug: 'arbitrum',
      scopeId: 1,
      wallet: BETTOR,
      content: 'bet',
    })
    expect(result.reason).to.equal('discord')
    ok = true
    expect(
      (
        await publishPredictionAnnouncement({
          store,
          post: async () => ({ ok: true }),
          txHash: '0x' + 'ef'.repeat(32),
          kind: 'bet',
          updated: false,
          chainSlug: 'arbitrum',
          scopeId: 1,
          wallet: BETTOR,
          content: 'bet',
        })
      ).posted
    ).to.equal(true)
  })

  it('is fired from a free prediction and from a bet, not from the pick a bet already saved', () => {
    const root = path.join(__dirname, '../../../..')
    const panel = fs.readFileSync(path.join(root, 'components/deprize/ForecastPanel.tsx'), 'utf8')
    const predict = fs.readFileSync(path.join(root, 'lib/forecasts/useForecastPredict.ts'), 'utf8')
    const bet = fs.readFileSync(path.join(root, 'components/deprize/BetModal.tsx'), 'utf8')
    for (const source of [panel, predict, bet]) {
      expect(source).to.include('/api/deprize/prediction-notification')
    }
    expect(panel).to.include('!options?.silent && txHash')
    expect(bet).to.include("kind: 'bet'")
    expect(predict).to.include("kind: 'predict'")
  })
})
