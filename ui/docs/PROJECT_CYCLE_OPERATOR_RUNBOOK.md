# Project Cycle Operator Runbook

Step-by-step guide for Executive Branch operators to move MoonDAO’s project
system between phases. Use this every quarter.

**Who can do this:** wallets in `OPERATORS` in `ui/const/config.ts` (currently
pmoncada, ryand2d, miguel). Sign in on [moondao.com/projects](https://moondao.com/projects)
with that wallet; the purple **Operator Panel** appears at the top of the page.

**Who signs on-chain txs:** the GCP HSM wallet
(`GCP_HSM_SIGNER_ADDRESS` / `0xb206…f5d32`), which owns the `Proposals` and
`ProjectTable` contracts. Your click hits a server API; the HSM signs. Your EOA
does **not** need contract ownership.

---

## Phase overview

| Phase | What’s live | How you get there |
|---|---|---|
| **Intake** | Proposal submission + Senate review/edits. No voting UI. | Edit `PROJECT_CYCLE` + deploy (start of quarter) |
| **Senate Vote** | Pending proposals; senators vote Yes/No | One click: **Open Senate Vote** (after Townhall) |
| **Member Vote + Retro** | Member Vote distribute UI; retroactive rewards for prior quarter | One click: **Close Senate & Open Member Vote** |
| **Idle** | Neither voting UI is active | One click: **Wrap Up Cycle** (after member tally) |

Member Vote and Retroactive Rewards run **at the same time**. Advancing into
the *next* quarter’s intake is a config edit (new budget/deadlines/retro
pool), not a runtime button. Once the live phase leaves intake, new
proposals are tagged to the *next* cycle.

---

## 0. Start of a new quarter (roll forward)

Do this once when opening a new cycle. Requires a PR + deploy.

1. Open `ui/const/config.ts` and edit **`PROJECT_CYCLE` only**:
   - `quarter` / `year` → the new proposal quarter
   - `phase` → `'intake'`
   - `enforceSubmissionDeadline` → `true`
   - `submissionDeadline` / `editingDeadline` / `votingDate`
   - `submissionGraceDays` → `0` (only raise it for a one-cycle extension)
   - `budgetUSD` → new quarterly pot (`node scripts/calculate-budget.mjs --year Y --quarter Q`; 3% of official liquid AUM, nearest $500)
   - `memberVoteSubmissionsOpen` → `false` until Member Vote opens (or leave false; Advance will open the phase, and you can set this `true` in the same PR if you want submissions ready when Member Vote starts)
   - `memberVoteExcludedAddresses` → `[]`
   - `retro` → pool for the **prior** quarter’s completed projects:
     - `payoutToken` (`USDC` or `ETH`)
     - `usdBudget` or `ethBudget` (post-upfront remainder for projects)
     - `communityCirclePrimary` = **10% of the prior quarter’s own budget** (not the new `budgetUSD`)
2. Open a PR, merge, wait for production deploy.
3. Confirm `/projects` shows **Intake** for the new quarter. A leftover
   override from the previous cycle is ignored automatically (overrides are
   stamped to `quarter`/`year`). Use **Reset to config default** if you
   need to clear a same-cycle override.

---

## 1. During Intake

Proposers submit until **3:00 AM Pacific on the morning after**
`submissionDeadline` (Thursday night stays open). `submissionGraceDays`
adds extra calendar days for a one-cycle extension; Q4 2026 is `1`, so that
window closes at 3:00 AM Pacific on October 10, 2026. Authors can still edit
until `editingDeadline`. The banner and `/proposals` show the countdown.

After the Townhall (typically `votingDate`):

1. Go to `/projects` → **Operator Panel** → **Cycle Phase**.
2. Click **Preview (dry run)** if you want to confirm the transition.
3. Click **Open Senate Vote**. If the editing deadline has not passed, the
   server returns 409 — wait, or **Force advance past blockers** if you
   intentionally want to open Senate Vote early.
4. Live phase flips to **Senate Vote**. No on-chain txs.

---

## 2. During Senate Vote

Senators vote on each proposal page. Operators can close a single proposal via
the per-proposal **Close Senate Vote** control, or wait and batch-close in the next step.

Optional prep while senators vote:

- Collect final reports for completed prior-quarter projects.
- Use **Add Final Report & Mark Eligible** in the Operator Panel so the retro
  tab has a cohort ready when Member Vote opens.

---

## 3. Close Senate → open Member Vote + Retro

When senators have voted (quorum met on the proposals you intend to advance):

1. Go to `/projects` → **Operator Panel** → **Cycle Phase**.
2. Click **Preview (dry run)**. Review the per-MDP list (each row shows the
   MDP number **and title**):
   - `passed` / `failed` — would tally
   - `below-quorum` — still needs senators (or Force later)
   - `already-closed` / `passed`/`failed` from prior close — already done
   - Proposals hidden from the Senate Vote UI are **skipped automatically** —
     they never show up as blockers:
     - `BLOCKED_MDPS` / `BLOCKED_PROJECTS` (withdrawn / resubmitted)
     - Author-deleted proposals (`deleted: true` in the proposal IPFS JSON,
       from the author-delete flow in PR #1475)
     - Non-project proposals (`nonProjectProposal: true`)
3. Click **Close Senate & Open Member Vote**. Confirm the dialog.
4. The server will:
   - Sign `Proposals.tallyVotes(mdp)` for every pending current-cycle MDP
     (idempotent; skips closed / below-quorum)
   - Flip the live phase to **Member Vote + Retro** (stored in Upstash; no redeploy)
5. Within about a minute, `/projects` should show:
   - Member Vote UI for Senate-passed proposals
   - Retroactive Rewards tab for the prior-quarter cohort

**If some proposals are below quorum:** either wait for more senator votes and
retry, or use **Force advance past blockers** only if you intentionally want to
leave those proposals untallied and still open Member Vote.

**If a tx fails:** the panel lists the MDP + error. Fix (RPC / HSM / ownership)
and click Advance again — already-closed MDPs are skipped.

---

## 4. During Member Vote + Retro

### Member Vote

- Citizens / voting members submit distributions on the proposals tab.
- To freeze new submissions but keep results visible: set
  `PROJECT_CYCLE.memberVoteSubmissionsOpen = false` in a PR (or keep it open
  until wrap-up).

### Retroactive rewards

1. For each completed prior-quarter project: **Add Final Report & Mark Eligible**.
2. Citizens / members allocate on the Retroactive tab.
3. After the retro window, run **Clear Retro Cohort** so `eligible` is reset
   before the next cycle marks new projects.

---

## 5. Close Member Vote (on-chain tally)

> **Q3 2026 / Q2 Retro close:** use the concrete click-path in
> [`Q3_2026_CYCLE_CLOSE_CHECKLIST.md`](./Q3_2026_CYCLE_CLOSE_CHECKLIST.md).

When the Member Vote window should end (typically ~5 days after the third
Thursday):

1. In **Cycle Phase**, click **Run Member Vote Tally**.
2. This calls `POST /api/proposals/vote`, which:
   - Tallies √vMOONEY-weighted distributions
   - Flips winners to `active` / losers to vote-failed on `ProjectTable` (HSM)
   - Saves the vMOONEY + distributions + team snapshot that `/projects/audit`
     reads, so the audit stays the same after people change their locks
3. Check the message on screen. If it says the snapshot was not saved, or that
   an earlier tally saved different numbers, run
   `yarn --cwd ui snapshot:vmooney --kind=member --quarter=Q --year=Y`, paste
   what it prints into `ui/lib/proposals/vMooneySnapshots.ts` under
   `MEMBER_VOTE_VMOONEY_SNAPSHOTS`, and open a PR. A committed entry always
   takes priority over the saved one.

If the API returns “Voting period has not ended,” wait until the window is over
(mainnet enforces this).

---

## 6. Wrap up the cycle (UI)

After the member tally (and after retro is settled):

1. Click **Wrap Up Cycle** in the Operator Panel.
2. Live phase → **idle**. Senate / Member / Retro UIs stop highlighting as active.
3. Run **Clear Retro Cohort** if you haven’t already.
4. Pin the completed retro pool into `HISTORICAL_RETRO_POOLS` in
   `computeRetroactiveOutcome.ts` when you roll config to the next cycle.

---

## 7. Next quarter

Return to **§0**. Edit `PROJECT_CYCLE` (new quarter, budget, retro for the
cohort you just closed, `phase: 'intake'`), PR, deploy. A leftover `idle`
override from wrap-up is ignored automatically because it is stamped to
the previous cycle.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Operator Panel missing | Wallet not in `OPERATORS` / not signed in | Sign in with an allowlisted wallet |
| Advance fails: HSM not available | Missing `GCP_SIGNER_*` env on Vercel | Restore HSM env; do not transfer ownership to a personal EOA |
| `OwnableUnauthorizedAccount` | HSM is not contract owner | Transfer ownership back to `GCP_HSM_SIGNER_ADDRESS` |
| Advance 409 with blockers | Quorum not met on some real (non-blocked) MDPs | Wait for votes, or Force if intentional |
| A withdrawn/resubmitted proposal shows as a blocker | It isn't in `BLOCKED_MDPS`/`BLOCKED_PROJECTS` yet | Add it to `const/whitelist.ts` and deploy; it will then be skipped |
| An author-deleted proposal shows as a blocker | Its IPFS JSON is missing `deleted: true`, or the IPFS fetch failed open | Confirm the author-delete re-pin landed; advance skips any proposal whose JSON has `deleted: true` |
| UI still on Senate after Advance | Stale ISR / cache | Wait ~60s or hard-refresh; panel polls `/api/operator/phase-status` |
| Phase stuck / wrong after deploy | Same-cycle live KV override still set | Click **Reset to config default**, or wrap up / advance. A leftover override from a *previous* cycle is ignored automatically. |
| Open Senate Vote 409 | Editing deadline has not passed | Wait until `editingDeadline`, or Force if intentional |

---

## Mental model (short)

```
[Edit PROJECT_CYCLE + deploy]
        ↓
      Intake  ──(Open Senate Vote)──►  Senate Vote
                                              │
                         (Advance: tallyVotes + flip)
                                              ↓
                                    Member Vote + Retro
                                              │
                                 (Run Member Vote Tally)
                                              │
                                     (Wrap Up Cycle)
                                              ↓
                                            Idle
                                              │
                                 [Edit PROJECT_CYCLE + deploy]
                                              ↓
                                         next Intake
```

Runtime advances (intake → Senate → Member → Idle) = button + (HSM txs
from Senate onward) + Redis phase. Starting a new quarter = edit
`PROJECT_CYCLE` + deploy.
