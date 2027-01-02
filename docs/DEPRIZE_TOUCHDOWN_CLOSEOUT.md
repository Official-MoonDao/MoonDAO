# Touchdown close-out: signer runbook

Every transaction that pays out the Touchdown prize, in order, and who signs each one.
Rehearsed on a copy of live Arbitrum One on 1 January 2027 for all seven teams, for no winner,
and for a cancellation: `subscription-contracts/test/deprize/TouchdownCloseoutFork.t.sol`.

Rules: [`DEPRIZE_TOUCHDOWN.md`](./DEPRIZE_TOUCHDOWN.md) Parts III and VI. Background:
[`DEPRIZE_M4.md`](./DEPRIZE_M4.md). Landing checklist for the next attempt:
[`DEPRIZE_TOUCHDOWN_GRIFFIN_CHECKLIST.md`](./DEPRIZE_TOUCHDOWN_GRIFFIN_CHECKLIST.md).

## Three things that can't be undone

1. **`lock(1)`**. A locked prize can't reopen. If the landing then fails a test, the only ways out
   are no winner, cancellation or replacing the prize.
2. **`settleWinner` / `settleNoWinner`**. The registry keeps the first answer.
3. **`reportPayouts`**. This decides who is paid, and nothing on chain compares it with the
   declared winner. A report for the wrong team goes through and is final.

## Who signs

| Safe | Signatures | Signs |
|---|---|---|
| **Executive Safe** `0xdFc31084ad3887076913e5d0759a27C65A3C5291` | 3 of 5 | Everything except the report |
| **Treasury Safe** `0xAF26a002d716508b7e375f1f620338442F5470c0` | 5 of 7 | Only `reportPayouts` |

The report must come from the Treasury Safe itself. The Executive Safe's own attempt fails. The prize page's admin panel doesn't offer the report to
Treasury Safe signers, so submit it in the Treasury Safe app.

## Addresses

| | |
|---|---|
| Registry (prize id `1`) | `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` |
| Market | `0x8dD77065A0934F3Cea5c7b8d58e9F5A966B1Da2d` |
| Conditional tokens (CTF) | `0x12DAC07Bf586E06a9bDa32c422864C8Fda43FA29` |
| Redeem helper | `0x0aeB11c3527DBa0f1081c17C597582DF86E47F06` |
| WETH | `0x82aF49447D8a07e3bd95BD0d56f35241523fBab1` |
| Question id | `0xd81ff517bc437933758e3679c1107fca6983ca98f2798926af562ab5bdf4b32e` |
| Condition id | `0x74903435e83c31673d67ceb23e243c99f4a95d0fe451ad2a62d5f4221ae532fa` |

## Steps

**0. At touchdown, Executive Safe.** `market.pause()` `0x8456cb59`, as soon as a touchdown is reported.
Nobody can bet or sell until it is resumed. Queue it before the landing attempt and have two owners
sign, so the third only has to sign and execute. A queued transaction holds the Safe's next nonce, so
clear anything else first.

- **Why.** While the market runs after a touchdown, anyone can buy the winner for less than it will
  pay. The loss falls on the market's seed money and can't exceed 0.056 ETH; a 0.1-token buy in the
  rehearsal made 0.039 ETH.
- **Notice.** Terms §7.6 requires saying on the site why bets are paused. The prize page does that by
  itself once the market is paused: "Betting and selling are paused while MoonDAO checks a landing
  attempt…". Open the page and check it's there. If you ever pause for another reason, change
  `pausedNotice` in `ui/lib/deprize/competitions.ts` first, because the text would be wrong.
- **If the landing doesn't qualify.** Executive Safe: `market.resume()` `0x046f7da2`. Trading opens again
  and the notice goes away.
- **If nothing lands, or the attempt is called off.** Don't pause.
- Don't use `lock` for this. It can't be undone.

**1. Decide the result (Terms §7.2).** Publish the filled-in checklist → ERC memo → Senate vote →
publish the result → **at least 72 hours** for challenges. If the checklist can't be filled from
public sources within 14 days of touchdown, the landing isn't yet qualified. The prize stays open, so resume the
market (step 0).

**2. Executive Safe, one batch.** `registry.lock(1)` `0xdd467064…01`, then `market.pause()`
`0x8456cb59`. Step 0 normally has the market paused already. Then send `lock(1)` **alone**: the batch
fails on a paused market.

**3. Executive Safe, after the challenge window.** `registry.settleWinner(1, teamId)` with the team
id from the table below, or `registry.settleNoWinner(1)`.

**4. Anyone: run the check script.** It sends nothing. It stops if the prize isn't settled, the
market is still running, an address is wrong or the result is already reported.

```bash
cd subscription-contracts
DEPRIZE_REGISTRY=0x5620749d0579ff08D0DD2389CF9040523DD7B8ea DEPRIZE_ID=1 \
DEPRIZE_QUESTION_ID=0xd81ff517bc437933758e3679c1107fca6983ca98f2798926af562ab5bdf4b32e \
DEPRIZE_ORACLE=0xAF26a002d716508b7e375f1f620338442F5470c0 \
DEPRIZE_MARKET=0x8dD77065A0934F3Cea5c7b8d58e9F5A966B1Da2d \
forge script script/deprize/DePrizeResolve.s.sol --rpc-url https://arb1.arbitrum.io/rpc
```

**5. Executive Safe.** `market.close()` `0x43d726d6`. **Wait until it is confirmed.**

**6. Treasury Safe.** `ctf.reportPayouts(questionId, payouts)` with the data printed in step 4. Every
signer compares the payout list in the Safe app with the table below, and the team with the Senate
result, before signing.

**7. Executive Safe, one batch.** `market.withdrawFees()` `0x476343ee`, then
`ctf.redeemPositions(WETH, 0x0, conditionId, [1,2,4,8,16,32,64])`. The fees and the market's share
come back as WETH and stay in the treasury; don't add them to the prize pool.

**8. Bettors.** On the prize page: approve once, then redeem. They are paid in ETH and there is no deadline.

## Payout list

Amounts use the bets held on 1 January 2027 and change with every trade.

| Result | Team id | Payouts to report | Bettors get (ETH) | Executive Safe gets (WETH) |
|---|---|---|---|---|
| Astrobotic | 601 | `[1,0,0,0,0,0,0]` | 0.0275 | 0.0438 |
| Intuitive Machines | 602 | `[0,1,0,0,0,0,0]` | 0.0224 | 0.0490 |
| Firefly Aerospace | 603 | `[0,0,1,0,0,0,0]` | 0 | 0.0713 |
| Blue Origin | 604 | `[0,0,0,1,0,0,0]` | 0.0120 | 0.0593 |
| CNSA | 605 | `[0,0,0,0,1,0,0]` | 0.0264 | 0.0449 |
| ispace | 606 | `[0,0,0,0,0,1,0]` | 0 | 0.0713 |
| SpaceX | 24 | `[0,0,0,0,0,0,1]` | 0 | 0.0713 |
| No winner or cancelled | | `[1,1,1,1,1,1,1]` | 0.0126 | 0.0587 |

Team id `24` is SpaceX here. In First Tracks and Water Ice the same id is the Open Field.

With no winner or a cancellation, each token pays one seventh whichever team it backs, and backers can
also cash out their prize-pool tokens in Juicebox (project 87). With a winner, the prize pool stays
closed to cash-outs and buys the payload flight.

## Cancelling instead

1. Executive Safe: `registry.announceCancellation(1)`. New bets stop. **Leave the market running**, so
   holders can sell (Terms §8.1).
2. At least seven days later, Executive Safe, one batch: `registry.cancel(1)`, then `market.pause()`.
   If the market is already paused, send `cancel(1)` alone.
3. Steps 4 to 8 above, with `[1,1,1,1,1,1,1]`.

## Rerun the rehearsal

Run it again in the week before a landing attempt. It uses live balances, so it also catches anything
that changed on chain.

```bash
DEPRIZE_FORK_RPC=https://arb1.arbitrum.io/rpc \
  forge test --match-path test/deprize/TouchdownCloseoutFork.t.sol -vv
```
