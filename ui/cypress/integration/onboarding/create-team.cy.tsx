import { CYPRESS_CHAIN_V5, cypressThirdwebClient } from '@/cypress/mock/config'
import { PrivyProvider } from '@privy-io/react-auth'
import { ethers } from 'ethers'
import * as NextRouter from 'next/router'
import { useEffect, useState } from 'react'
import { ThirdwebProvider, useActiveAccount, useSetActiveWallet } from 'thirdweb/react'
import { createWalletAdapter } from 'thirdweb/wallets'
import * as WalletChain from '@/lib/contributions/walletChain'
import * as CitizenProfile from '@/lib/onboarding/citizenProfile'
import {
  readCompletedTeamMint,
  readUnresolvedTeamCheckoutPayment,
  writeUnresolvedTeamCheckoutPayment,
} from '@/lib/onboarding/teamCheckoutState'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import * as PrivyAccount from '@/lib/privy/usePrivyAccount'
import * as NativeBalance from '@/lib/thirdweb/hooks/useNativeBalance'
import CreateTeam from '@/components/onboarding/CreateTeam'
import * as Onramp from '@/components/onramp/FundOnrampModal'
import MoonDAOTeamCreatorABI from '../../../const/abis/MoonDAOTeamCreator.json'

const ADDRESS = '0x1234567890123456789012345678901234567890'
const TX_HASH = `0x${'ab'.repeat(32)}`
const PRICE_WEI = BigInt('360000000000000000')
const PAY = '#team-checkout-button'
const NAME = '#team-name-input'

const word = (value: string) => ethers.utils.hexZeroPad(value, 32)
const ZERO_HASH = word('0x0')

const RECEIPT = {
  transactionHash: TX_HASH,
  transactionIndex: '0x0',
  blockHash: ZERO_HASH,
  blockNumber: '0x64',
  from: ADDRESS,
  to: ADDRESS,
  contractAddress: null,
  cumulativeGasUsed: '0x493e0',
  gasUsed: '0x493e0',
  effectiveGasPrice: '0x1',
  logsBloom: `0x${'0'.repeat(512)}`,
  status: '0x1',
  type: '0x2',
  logs: [
    {
      address: ADDRESS,
      data: '0x',
      topics: [
        ethers.utils.id('Transfer(address,address,uint256)'),
        ZERO_HASH,
        word(ADDRESS),
        word('0x2a'),
      ],
      blockHash: ZERO_HASH,
      blockNumber: '0x64',
      transactionHash: TX_HASH,
      transactionIndex: '0x0',
      logIndex: '0x0',
      removed: false,
    },
  ],
}

let receipt: typeof RECEIPT | null
let blockNumber: number

/** Just enough of a node for the price, the payment and its receipt. */
function answerRpc(method: string): unknown {
  switch (method) {
    case 'eth_call':
      return word(`0x0${PRICE_WEI.toString(16)}`)
    case 'eth_getTransactionReceipt':
      return receipt
    case 'eth_blockNumber':
      // Jumps ahead, so a wait for a receipt that never comes gives up quickly.
      blockNumber += receipt ? 1 : 200
      return `0x${blockNumber.toString(16)}`
    case 'eth_estimateGas':
      return '0x61a80'
    case 'eth_getBlockByNumber':
      return { baseFeePerGas: '0x1', number: '0x64', timestamp: '0x1', transactions: [] }
    default:
      return '0x1'
  }
}

function decodeTeam(data: string) {
  const [, metadata, signers] = new ethers.utils.Interface(
    MoonDAOTeamCreatorABI as any
  ).decodeFunctionData('createMoonDAOTeam', data)
  return { metadata, signers }
}

type Setup = {
  signedIn?: boolean
  email?: string
  balanceEth?: string
  walletChainId?: number
}

let walletChainId: number
let push: any
let send: any

function mountTeam({
  signedIn = true,
  email = 'ada@lunar.space',
  balanceEth = '1',
  walletChainId: startChainId = CYPRESS_CHAIN_V5.id,
}: Setup = {}) {
  walletChainId = startChainId
  cy.stub(WalletChain, 'ensureWalletOnChain')
    .as('ensureWalletOnChain')
    .callsFake(async (_wallets: unknown, _address: string, chain: { id: number }) => {
      walletChainId = chain.id
    })
  const user = signedIn
    ? { id: 'did:privy:ada', ...(email ? { email: { address: email } } : {}), linkedAccounts: [] }
    : null

  cy.stub(PrivyAccount, 'usePrivyAccount').returns({
    ready: true,
    authenticated: signedIn,
    isGuest: false,
    user,
    login: cy.stub(),
    logout: cy.stub().as('logout').resolves(),
  } as any)
  cy.stub(CitizenProfile, 'waitForPrivyAccessToken').resolves('token')

  const signer = createWalletAdapter({
    client: cypressThirdwebClient,
    chain: CYPRESS_CHAIN_V5,
    adaptedAccount: {
      address: ADDRESS,
      sendTransaction: (tx: any) => send(tx),
      signMessage: async () => '0x',
      signTypedData: async () => '0x',
    } as any,
    onDisconnect: () => {},
    switchChain: () => {},
  })

  const wei = BigInt(ethers.utils.parseEther(balanceEth).toString())
  const balance = () => ({ wei, eth: Number(balanceEth), chain: { id: walletChainId } })
  cy.stub(NativeBalance, 'useNativeBalance').callsFake(
    () =>
      ({
        nativeBalance: Number(balanceEth),
        nativeBalanceWei: wei,
        walletChain: { id: walletChainId },
        refetch: async () => {},
        fetchFreshBalance: async () => balance(),
      } as any)
  )
  cy.stub(Onramp, 'FundOnrampModal').callsFake(({ enabled, ethAmount, agreed }: any) =>
    enabled ? (
      <div data-testid="fund-modal" data-amount={ethAmount} data-agreed={String(agreed)} />
    ) : null
  )

  function Page() {
    const [shown, setShown] = useState(true)
    const account = useActiveAccount()
    const setActiveWallet = useSetActiveWallet()
    useEffect(() => {
      if (signedIn) void setActiveWallet(signer)
    }, [setActiveWallet])
    ;(window as any).leaveTeam = () => setShown(false)
    return (
      <PrivyWalletContext.Provider value={{ selectedWallet: 0, setSelectedWallet: () => {} }}>
        {shown && (account || !signedIn) && (
          <CreateTeam selectedChain={CYPRESS_CHAIN_V5} priceEth={0.36} priceUsd={1260} />
        )}
      </PrivyWalletContext.Provider>
    )
  }
  cy.mount(
    <PrivyProvider
      appId={process.env.NEXT_PUBLIC_PRIVY_APP_ID as string}
      config={{
        loginMethods: ['email', 'google', 'wallet'],
        embeddedWallets: { ethereum: { createOnLogin: 'users-without-wallets' } },
      }}
    >
      <ThirdwebProvider>
        <Page />
      </ThirdwebProvider>
    </PrivyProvider>
  )
}

describe('<CreateTeam />', () => {
  beforeEach(() => {
    cy.viewport(390, 844)
    window.sessionStorage.clear()
    window.localStorage.clear()

    push = cy.stub().as('push').resolves(true)
    cy.stub(NextRouter, 'useRouter').returns({
      isReady: true,
      pathname: '/team',
      asPath: '/team',
      query: {},
      push,
      replace: cy.stub().resolves(true),
      prefetch: cy.stub().resolves(),
    } as any)

    cy.intercept('**/api/**', { body: {} })
    cy.intercept('POST', '**', (req) => {
      let body = req.body
      try {
        body = typeof body === 'string' ? JSON.parse(body) : body
      } catch {
        return
      }
      const calls = Array.isArray(body) ? body : [body]
      if (!calls[0]?.method) return
      const answers = calls.map(({ id, method }: any) => ({
        jsonrpc: '2.0',
        id,
        result: answerRpc(method),
      }))
      req.reply(Array.isArray(body) ? answers : answers[0])
    })
    cy.intercept('GET', '**/api/rpc/gas-price*', { body: { gasPrice: '1000000000' } })
    cy.intercept('POST', '**/api/rpc/estimate-gas', { body: { gasEstimate: '400000' } }).as(
      'estimate'
    )
    cy.intercept('POST', '**/api/citizen/contact', { body: { contactId: 'contact-1' } }).as(
      'saveProfile'
    )
    cy.intercept('POST', '**/api/ipfs/pin', { body: { cid: 'QmTest' } }).as('pin')
    cy.intercept('POST', '**/api/discord/notify-new-team', { body: {} }).as('announce')
    cy.intercept('GET', '**/api/tableland/query*', { body: [{ id: 42, name: 'Lunar Lab' }] }).as(
      'teamRow'
    )

    receipt = RECEIPT
    blockNumber = 100
    send = cy.stub().as('send').resolves({ transactionHash: TX_HASH })
  })

  it('starts with sign-in, and shows no form or price until then', () => {
    mountTeam({ signedIn: false })
    cy.contains('h1', 'Create your team').should('be.visible')
    cy.contains('button', 'Continue with Google').should('be.visible')
    cy.get(NAME).should('not.exist')
    cy.get(PAY).should('not.exist')
  })

  it('asks only for a name when the account has an email', () => {
    mountTeam()
    cy.get(NAME).should('be.visible').and('have.attr', 'autocomplete', 'organization')
    cy.get('#team-email-input').should('not.exist')
    cy.get('#team-website-input').should('not.exist')
    cy.get('input[type="checkbox"]').should('not.exist')
    cy.contains('ada@lunar.space').should('be.visible')
    cy.contains('Two MoonDAO stewards start as co-signers').should('be.visible')
    cy.contains('~$1,260').should('be.visible')
    cy.get(PAY).should('not.be.disabled').and('contain', 'Pay 0.36 ETH')
  })

  it('points at the missing name instead of disabling the button', () => {
    mountTeam()
    cy.get(PAY).click()
    cy.contains('[role="alert"]', 'Enter a team name.').should('be.visible')
    cy.focused().should('have.id', 'team-name-input')
    cy.get('@send').should('not.have.been.called')
  })

  it('asks a wallet account for its email, and catches a typo in it', () => {
    mountTeam({ email: '' })
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).click()
    cy.contains('[role="alert"]', 'Enter a valid email address.').should('be.visible')
    cy.focused().should('have.id', 'team-email-input')
    cy.get('#team-email-input').type('ada@gmial.com')
    cy.contains('button', 'ada@gmail.com').click()
    cy.get('#team-email-input').should('have.value', 'ada@gmail.com')
  })

  it('opens the details when the problem is in there', () => {
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get('#team-details-toggle').click()
    cy.get('#team-website-input').invoke('val', 'a'.repeat(299)).trigger('input')
    cy.get('#team-website-input').type('b')
    cy.get('#team-details-toggle').click()
    cy.get('#team-website-input').should('not.exist')
    cy.get(PAY).click()
    cy.focused().should('have.id', 'team-website-input')
    cy.contains('Website URL must be').should('be.visible')
  })

  it('does not estimate the network fee again while typing', () => {
    mountTeam()
    cy.wait('@estimate')
    cy.get(NAME).type('Lunar Robotics Laboratory')
    cy.wait(300)
    cy.get('@estimate.all').should('have.length.at.most', 2)
  })

  it('saves the profile, pays once and lands on the team', () => {
    mountTeam()
    cy.get(NAME).type("Ada's Lunar Lab")
    cy.get(PAY).dblclick()
    cy.wait('@saveProfile').its('request.body').should('deep.equal', {
      name: "Ada's Lunar Lab",
      email: 'ada@lunar.space',
    })
    cy.wait('@pin').its('request.headers.authorization').should('equal', 'Bearer token')

    cy.contains('Your team is live').should('be.visible')
    cy.get('@send').should('have.been.calledOnce')
    cy.get('@send')
      .its('firstCall.args.0')
      .then((tx: any) => {
        expect(BigInt(tx.value) === PRICE_WEI).to.equal(true)
        const { metadata, signers } = decodeTeam(tx.data)
        expect(metadata.name).to.equal("Ada''s Lunar Lab")
        expect(metadata.formId).to.equal('contact-1')
        expect(signers).to.have.length(2)
      })
    cy.wait('@announce')
      .its('request.body')
      .should('include', { tokenId: '42', teamName: "Ada's Lunar Lab" })

    cy.get('[data-testid="team-card"]').should('contain', "Ada's Lunar Lab")
    cy.contains('You can add your logo on your team page.').should('be.visible')
    cy.contains('button', 'Go to your team page').click()
    cy.get('@push').should('have.been.calledWith', '/team/42')
    cy.then(() => expect(readCompletedTeamMint(ADDRESS)).to.equal(null))
  })

  it('holds the team page button until the page exists', () => {
    cy.intercept('GET', '**/api/tableland/query*', { body: [] })
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).click()
    cy.contains('Your team is live').should('be.visible')
    cy.get('#team-welcome-continue-button')
      .should('be.disabled')
      .and('contain', 'Preparing your team page')
    cy.contains('button', 'Explore the network').click()
    cy.get('@push').should('have.been.calledWith', '/network')
  })

  it('uses the uploaded logo for the team', () => {
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get('#team-logo-input').selectFile('public/Original_White.png', { force: true })
    cy.get('#team-logo-button').should('contain', 'Change')
    cy.get('#team-logo-button img')
      .should('have.attr', 'src')
      .and('match', /^blob:/)
    cy.get(PAY).click()
    cy.contains('Your team is live').should('be.visible')
    cy.contains('You can add your logo').should('not.exist')
    cy.get('[data-testid="team-card"] img')
      .last()
      .should('have.attr', 'src')
      .and('match', /^blob:/)
  })

  it('explains an image it cannot read, and still lets them pay', () => {
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get('#team-logo-input').selectFile(
      {
        contents: Cypress.Buffer.from('not an image'),
        fileName: 'logo.png',
        mimeType: 'image/png',
      },
      { force: true }
    )
    cy.contains('We could not read that image.').should('be.visible')
    cy.get(PAY).should('not.be.disabled')
  })

  it('moves the wallet to the right network by itself', () => {
    mountTeam({ walletChainId: 1 })
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).should('contain', 'Continue to payment').click()
    cy.contains('Your team is live', { timeout: 15000 }).should('be.visible')
    cy.get('@ensureWalletOnChain')
      .should('have.been.calledOnce')
      .its('firstCall.args')
      .then(([, address, chain]: any) => {
        expect(address).to.equal(ADDRESS)
        expect(chain.id).to.equal(CYPRESS_CHAIN_V5.id)
      })
  })

  it('opens funding with the terms accepted when the wallet is short', () => {
    mountTeam({ balanceEth: '0.01' })
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).should('contain', 'Continue to payment').click()
    cy.get('[data-testid="fund-modal"]')
      .should('have.attr', 'data-agreed', 'true')
      .invoke('attr', 'data-amount')
      .then((amount) => expect(Number(amount)).to.be.greaterThan(0.35))
    cy.get('@send').should('not.have.been.called')
    cy.get(PAY)
      .should('not.be.disabled')
      .then(() => {
        const cache = JSON.parse(
          window.localStorage.getItem(`CreateTeamCacheV1_${ADDRESS.toLowerCase()}`)!
        )
        expect(cache.stage).to.equal(2)
        expect(cache.formData.teamData.formResponseId).to.equal('contact-1')
        expect(cache.formData.agreedToCondition).to.equal(true)
      })
  })

  it('says so next to the button when the profile cannot be saved, and charges nothing', () => {
    cy.intercept('POST', '**/api/citizen/contact', { statusCode: 500, body: {} })
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).click()
    cy.get('[data-testid="onboarding-pay-error"]').should(
      'contain',
      'We could not save your team. Nothing was charged.'
    )
    cy.get(PAY).should('not.be.disabled')
    cy.get('@send').should('not.have.been.called')
  })

  it('tells someone who cancels in their wallet that nothing was charged', () => {
    send.rejects(Object.assign(new Error('User rejected the request.'), { code: 4001 }))
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).click()
    cy.get('[data-testid="onboarding-pay-error"]').should('contain', 'You cancelled the payment')
    cy.get(NAME).should('have.value', 'Lunar Lab')
    cy.get(PAY).should('not.be.disabled')
  })

  it('does not charge someone who left before the wallet was asked', () => {
    cy.intercept('POST', '**/api/ipfs/pin', { body: { cid: 'QmTest' }, delay: 800 }).as('slowPin')
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).click()
    cy.contains('Preparing your team').should('be.visible')
    cy.then(() => (window as any).leaveTeam())
    cy.wait('@slowPin')
    cy.wait(2500)
    cy.get('@send').should('not.have.been.called')
  })

  it('never offers to pay again while a sent payment is unconfirmed', () => {
    receipt = null
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.get(PAY).click()
    cy.contains('Your payment is still processing').should('be.visible')
    cy.get(PAY).should('not.exist')
    cy.then(() => {
      expect(readUnresolvedTeamCheckoutPayment(ADDRESS)?.txHash).to.equal(TX_HASH)
      receipt = RECEIPT
    })
    cy.contains('button', 'Check team status').click()
    cy.contains('Your team is live').should('be.visible')
    cy.get('@send').should('have.been.calledOnce')
    cy.then(() => expect(readUnresolvedTeamCheckoutPayment(ADDRESS)).to.equal(null))
  })

  it('recovers a sent payment after a reload', () => {
    writeUnresolvedTeamCheckoutPayment({
      kind: 'tx_submitted_unverified',
      address: ADDRESS,
      txHash: TX_HASH,
      teamName: 'Lunar Lab',
      submittedAt: Date.now(),
    })
    mountTeam()
    cy.contains('Your payment is still processing').should('be.visible')
    cy.get('[data-testid="team-card"]').should('contain', 'Lunar Lab')
    cy.get(PAY).should('not.exist')
    cy.contains('button', 'Check team status').click()
    cy.contains('Your team is live').should('be.visible')
  })

  it('clears the form when they sign out', () => {
    mountTeam()
    cy.get(NAME).type('Lunar Lab')
    cy.contains('button', 'Not you?').click()
    cy.get('@logout').should('have.been.calledOnce')
    cy.get(NAME).should('have.value', '')
  })
})
