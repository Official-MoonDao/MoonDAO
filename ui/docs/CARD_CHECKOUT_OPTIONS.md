# Card-only checkout for citizens and teams

_Research as of December 2026._

## The problem

Registering as a citizen or creating a team requires paying ETH on-chain. Today users
get that ETH through an onramp, and both onramps we offer lose people:

- **Coinbase**: users verify their email and phone, then must use Apple Pay. On desktop
  that means scanning a code and finishing on their iPhone.
- **MoonPay** (through Privy's funding pop-up): asks for KYC details including a Social
  Security number, which many users won't hand over.

**Goal:** the user enters card details, pays, and is done. No crypto, no network choice,
no Apple Pay requirement, no SSN.

## Short answer

That goal is achievable, but not through any onramp. Every onramp makes the user buy
ETH first and then send a second transaction, with KYC in between. To get to "card in,
done" the card payment has to pay for the citizenship or team directly, and someone else
(a payment provider or MoonDAO's own server) sends the on-chain transaction for the user.

Our contracts already support this:

- **Citizens:** `mintTo` on the citizen contract (`ERC5643Citizen.sol`) takes the
  recipient address as a parameter and accepts payment from any caller. A third party
  can mint a citizenship straight into the user's wallet, as long as the contract's open
  access setting is on or that caller is whitelisted.
- **Teams:** `createMoonDAOTeamFor` on `MoonDAOTeamCreator.sol` already lets a
  MoonDAO-approved signer create a team on a user's behalf. Nothing in the app calls it
  yet.
- **Wallets:** Privy already creates a wallet when a user logs in with email, so they
  never need to set one up.

## What MoonPay told us, checked against their docs

### "Guest checkout needs no verification at all"

**Partly true, but oversold.** [Guest Checkout](https://dev.moonpay.com/platform/guides/guest-checkout)
launched in September 2026. Its limits:

- **Apple Pay or Google Pay only.** Users can't type in a card number.
- **US only, and not New York or Washington.**
- **MoonDAO must verify the user's email and phone** by sending one-time codes before
  each purchase, and recheck the phone every 30 days. This is the same step users dislike
  in the Coinbase flow.
- **Limits of up to about $750 a week, decided per user.** Going over the limit asks for
  date of birth and the last 4 digits of the SSN.
- **It needs our own MoonPay partner account, a server-side integration, and MoonPay to
  switch it on.** It doesn't work through the Privy pop-up we use today.

### Express Checkout (the closer match)

The employee may have meant [Express Checkout](https://dev.moonpay.com/platform/guides/verification-tiers),
which launched at the same time:

- Accepts debit cards, Apple Pay and Google Pay. The docs don't mention credit cards.
- Asks for email, name, date of birth, address and nationality. It doesn't ask for an
  SSN, a phone number or a photo ID.
- Available in the US and Canada only, excluding New York. Limits of up to about $750 a
  week.
- Still an onramp: the user fills out a form, ends up holding ETH, and then signs a
  second transaction to register.
- We couldn't confirm whether Privy's MoonPay integration gives our users Express
  Checkout. MoonPay can answer that.

### "Users can buy tokens directly with a card, without an onramp"

**Not accurate.**

- MoonPay [discontinued NFT Checkout on May 1, 2026](https://support.moonpay.com/en/articles/642149-nft-checkout-has-been-discontinued).
  That was the product that let people pay by card straight into a contract.
- The "pay with card" option in MoonPay Commerce (formerly Helio) is still an onramp
  underneath. [MoonPay's own help page](https://support.moonpay.com/en/articles/466361-moonpay-commerce-integration-troubleshooting-guide)
  says the card buys crypto first, and then the user connects a wallet and confirms the
  purchase on-chain.

### Coinbase, for context

Coinbase [retired guest checkout in its standard widget on June 30, 2026](https://docs.cdp.coinbase.com/onramp/onramp-overview).
Its replacement, the [Headless Onramp](https://docs.cdp.coinbase.com/onramp/headless-onramp/overview)
we use today, requires verified email and phone, Apple Pay or Google Pay, and a US phone
number. That's why our current Coinbase flow works the way it does.

## The options

### Option 1: Stripe, with MoonDAO's server sending the transaction (recommended)

**How it works**

1. The user fills out the citizen or team form as they do today. Privy gives them a
   wallet in the background.
2. They pay with Stripe Checkout: card, Apple Pay or Google Pay.
3. Stripe tells our server the payment succeeded.
4. Our server sends the on-chain transaction from a MoonDAO-controlled wallet:
   - Citizens: `mintTo` (or the citizen checkout contract, to keep the MOONEY swap and
     stake), with the user's wallet as the recipient.
   - Teams: `createMoonDAOTeamFor`, with the user as the creator.
5. The user sees "You're a citizen" or "Your team is live."

**What the user sees:** card details, pay, done. No KYC, no crypto, no network choice.
Works in every country Stripe supports.

**What MoonDAO takes on**

- Payments arrive in US dollars, not ETH. Someone has to keep the server wallet topped
  up with ETH to pay for mints and gas.
- Chargebacks and refunds go through MoonDAO's Stripe account.
- A secure server wallet, and its address approved as a team-creation signer.
- The citizen checkout's MOONEY swap and stake has to run from the server.
- A quick legal or tax check on selling memberships for fiat. This is selling a product,
  not selling crypto.

**Cost:** standard Stripe card fees, plus gas paid by MoonDAO.

**Effort:** moderate. Stripe Checkout, a webhook route, and a server signer that calls
the existing contract functions. No contract changes needed.

### Option 2: Crossmint embedded checkout

**How it works:** [Crossmint](https://docs.crossmint.com/checkout/introduction) shows a
card, Apple Pay or Google Pay form inside our page. When the user pays, Crossmint calls
our contract itself and delivers the citizenship to the user's wallet.

**What the user sees:** card details, pay, done. Crossmint says most buyers don't need
KYC, and it works in all countries except sanctioned ones.

**What MoonDAO takes on**

- Passing Crossmint's business verification and signing an order form before going live.
- Crossmint handles payment processing and chargebacks.
- Citizens work through `mintTo` as-is. The contract's open access setting must be on,
  or Crossmint's address whitelisted.
- Teams would need Crossmint's address approved to call `createMoonDAOTeamFor`, since
  that function only accepts MoonDAO-approved callers.
- We need to confirm Crossmint can pass the citizen profile fields (name, bio, image and
  so on) in the mint call.

**Cost:** Crossmint's fees, quoted by their sales team.

**Effort:** low to moderate, mostly configuration and the vendor approval.

### Option 3: Switch to MoonPay Express Checkout

**How it works:** we set up our own MoonPay partner account and open MoonPay's widget
directly instead of through Privy.

**What the user sees:** a shorter MoonPay form with no SSN, no phone and no photo ID, but
they still buy ETH and then sign a second transaction to register.

**What MoonDAO takes on:** a MoonPay partner agreement and some integration work.

**Limits:** US and Canada only (not New York), debit cards rather than credit cards,
about $750 a week.

**Effort:** low to moderate. It's an improvement, but it doesn't reach the goal.

### Option 4: MoonPay Guest Checkout

**What the user sees:** Apple Pay or Google Pay only, plus email and phone verification
that we run.

**Limits:** US only, excluding New York and Washington.

This doesn't fix the problems users report, so we don't recommend it.

## Comparison

| | Stripe + server | Crossmint | MoonPay Express | MoonPay Guest |
|---|---|---|---|---|
| Card details and done | Yes | Yes | No, ETH plus a second transaction | No, ETH plus a second transaction |
| Buyer KYC or SSN | None | None for most buyers | Basic details, no SSN | Email and phone |
| Works without Apple Pay | Yes | Yes | Yes, with a debit card | No |
| Countries | Stripe countries | Most countries | US and Canada | US only |
| Works for teams today | Yes, via `createMoonDAOTeamFor` | Needs Crossmint approved as a signer | Yes | Yes |
| Who handles chargebacks | MoonDAO | Crossmint | MoonPay | MoonPay |
| MoonDAO receives | US dollars | Crypto, per contract | ETH, via the user | ETH, via the user |

## Recommendation

Build **Option 1 (Stripe with our server sending the transaction)** as the default for
citizen and team registration. It's the only option where MoonDAO controls the whole
experience, it needs no contract changes, and the team path is already built for it.

Keep the existing Coinbase and MoonPay onramps as a secondary "pay with crypto" option
for users who already hold ETH or want it for other things.

If the team would rather not handle fiat or chargebacks, **Option 2 (Crossmint)** gives
the same user experience in exchange for vendor approval and Crossmint's fees.

## Open questions for the team

1. Is MoonDAO comfortable receiving US dollars and managing a server wallet with ETH in
   it? This decides between Option 1 and Option 2.
2. Should card payers still get the MOONEY stake that the citizen checkout gives today?
3. Who holds the server wallet keys, and how is it refilled?
4. Does anyone need to sign off on selling memberships for fiat (legal or tax)?
