/**
 * Resolve the USD budget of a proposal payload.
 *
 * Mirrors the pipeline `useProposalJSON` (the proposal hook) uses on the
 * client so server-side consumers (the member-vote tally + display) report
 * the same number the rest of the UI shows. Resolution order:
 *
 *   0. `BUDGET_OVERRIDES_USD[MDP]` — short-circuits everything else when
 *      the caller supplies an `MDP`. Used for hand-negotiated post-submit
 *      adjustments (e.g. an author trimming their request to fit under
 *      the cap) so we don't have to re-pin the IPFS payload.
 *   1. `proposal.totalBudgetUSDC` — precomputed aggregate written by the
 *      proposal editor.
 *   2. `proposal.budget[]` — sum entries whose `token` is USD-like. The
 *      editor's `SafeTokenForm` writes the budget item's `token` field as
 *      the *contract address* of the selected token (USDC/DAI on the
 *      target chain), not the symbol, so we accept both the legacy symbol
 *      form ('USD'/'USDC'/'USDT'/'DAI', case-insensitive) and any address
 *      provided in `stablecoinAddresses`.
 *   3. Body parsing — for older proposals that wrote the budget into the
 *      markdown body (a "Grand Total" / USD totals row, a `Total Budget:
 *      $X` callout, or freeform "Item — $1,234" lines).
 *
 * Returns `0` when nothing usable is found. Always non-negative.
 */
import { getBudgetOverrideUSD } from '@/lib/proposals/budgetOverrides'

const STABLECOIN_SYMBOLS = new Set(['usd', 'usdc', 'usdt', 'dai'])

const NON_USD_TOKENS = /\b(ETH|MOONEY|BTC|MATIC|ARB|OP|SOL)\b/i

// Freeform "Item — $1,234" budget lines are short; skip anything longer so a
// pathological single-line paragraph can't feed the regex below.
const MAX_FREEFORM_LINE_LENGTH = 500

/**
 * Strip invisible Unicode directional / zero-width marks that can embed in
 * copy-pasted text (e.g. U+200E left-to-right mark in "US$‎ 4,000").
 * Must be called before any regex-based parsing.
 */
function sanitizeText(text: string): string {
  return text.replace(/[\u200B-\u200F\uFEFF\u2060]/g, '')
}

function isUsdValue(rawCell: string): boolean {
  // A leading $ or an explicit stablecoin keyword confirms USD even when the
  // cell also mentions non-USD tokens (e.g. "$2,430 USD  1.30 ETH").
  // The old code checked NON_USD_TOKENS first, which caused the whole cell
  // to be rejected whenever ETH/MOONEY appeared alongside a USD amount.
  if (/\$/.test(rawCell)) return true
  if (/\b(USDC|USDT|DAI|USD)\b/i.test(rawCell)) return true
  return false
}

function parseAmount(cell: string): number {
  const match = cell.match(/\$?\s*([\d,]+(?:\.\d+)?)/)
  if (!match) return 0
  return parseFloat(match[1].replace(/,/g, '')) || 0
}

type TableRowPair = { desc: string; value: string }

const TOTAL_LABEL = /\btotals?\b/i

/**
 * Google Docs markdown puts each table cell on its own line:
 *
 *   | Description
 *                          | Amount (USD)
 *                          |
 *   | Earth and Space Experience | A
 *                          | $2500
 *                          | Two tickets...
 *   (Full price is $1500.)
 *                          |
 *
 * `extractTableRowPairs` only reads a row that starts and ends with `|` on
 * one line, so join those split rows before scanning. A single-line markdown
 * row is left unchanged.
 *
 * Every row opens with a `|` at column 0 and every later cell is indented, so
 * a row runs to the last cell pipe before the next row or heading. Text after
 * that pipe is prose, not part of the table.
 *
 * `unreadable` holds the labels of rows that never close. Their amounts can't
 * be read, so a sum over the remaining rows would be too low.
 */
function joinMultilineTableRows(text: string): { text: string; unreadable: string[] } {
  const lines = text.split('\n')
  const out: string[] = []
  const unreadable: string[] = []
  let i = 0
  while (i < lines.length) {
    const first = lines[i].trim()
    const opensSplitRow = lines[i].startsWith('|') && (first === '|' || !first.endsWith('|'))
    if (!opensSplitRow) {
      out.push(lines[i])
      i++
      continue
    }

    let last = i
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].startsWith('|') || /^#{1,3}\s/.test(lines[j])) break
      const cell = lines[j].trim()
      if (cell.startsWith('|') || cell.endsWith('|')) last = j
    }

    const row = lines
      .slice(i, last + 1)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(' ')
    if (row.endsWith('|')) {
      out.push(row)
    } else {
      unreadable.push(row.split('|').find((cell) => cell.trim()) ?? '')
      out.push(...lines.slice(i, last + 1))
    }
    i = last + 1
  }
  return { text: out.join('\n'), unreadable }
}

/**
 * Extract `{ desc, value }` pairs from markdown table rows, scanning line
 * by line and splitting on pipes.
 *
 * For each row:
 *   - `desc`  = the first non-empty interior cell.
 *   - `value` = the first cell (after `desc`) that contains an explicit
 *               USD marker ($ or stablecoin keyword).  If no USD cell is
 *               found, falls back to the last numeric cell.
 *
 * This handles both:
 *   desc | $amount | justification text   → picks $amount  (MDP-251 style)
 *   desc | quantity | $cost               → picks $cost    (MDP-266 style)
 *
 * Previously this was a single global regex with nested lazy quantifiers.
 * On large bodies it backtracked catastrophically — a 333 KB proposal
 * pinned the browser main thread for ~40 s per pass. Splitting into lines
 * and cells first keeps the work O(n) in body size.
 */
function extractTableRowPairs(text: string): TableRowPair[] {
  const pairs: TableRowPair[] = []
  for (const line of joinMultilineTableRows(text).text.split('\n')) {
    if (line.indexOf('|') === -1) continue
    if (/---/.test(line)) continue
    const interior = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim())
      .filter(Boolean)
    if (interior.length < 2) continue
    const desc = interior[0]

    // Scan forward from the second cell; prefer the first cell that carries
    // an explicit USD marker, but remember the last numeric cell as a fallback.
    let value = ''
    for (let i = 1; i < interior.length; i++) {
      const cell = interior[i]
      if (!/\d/.test(cell)) continue
      value = cell
      if (isUsdValue(cell)) break // stop on the first explicit USD cell
    }
    if (value) pairs.push({ desc, value })
  }
  return pairs
}

function findGrandTotal(text: string): number {
  for (const { desc, value } of extractTableRowPairs(text)) {
    if (/\bgrand\s+totals?\b/i.test(desc) && isUsdValue(value)) {
      return parseAmount(value)
    }
  }
  return 0
}

function sumUsdTotals(text: string): number {
  // A total we can see but not read must not be left out of the sum.
  if (joinMultilineTableRows(text).unreadable.some((label) => TOTAL_LABEL.test(label))) return 0

  let sum = 0
  let count = 0
  for (const { desc, value } of extractTableRowPairs(text)) {
    // Match both "Total" and "Totals" (plural used by some budget templates).
    if (!TOTAL_LABEL.test(desc)) continue
    if (!isUsdValue(value)) continue
    sum += parseAmount(value)
    count++
  }
  return count > 0 ? sum : 0
}

const FREEFORM_LINE_PATTERN =
  /^\s*(?:[-*•]\s*)?(?:[A-Za-z][A-Za-z &/()'-]{2,}?)\s*[:\-]?\s*\$?\s*([\d,]+(?:\.\d+)?)(?:\s*(?:-|to|–|—)\s*\$?\s*([\d,]+(?:\.\d+)?))?\s*(?:USD|USDC|USDT|DAI)?\s*$/i

function sumFreeformBudgetLines(text: string): number {
  let total = 0
  let matched = false
  for (const line of text.split('\n')) {
    if (line.length > MAX_FREEFORM_LINE_LENGTH) continue
    const m = line.match(FREEFORM_LINE_PATTERN)
    if (!m) continue
    if (NON_USD_TOKENS.test(m[0])) continue
    const low = parseFloat(m[1].replace(/,/g, '')) || 0
    const high = m[2] ? parseFloat(m[2].replace(/,/g, '')) || 0 : 0
    const value = high > low ? high : low
    if (value <= 0) continue
    total += value
    matched = true
  }
  return matched ? total : 0
}

const ASK_LABEL_WORDS = new Set([
  'net',
  'moondao',
  'moon',
  'dao',
  'ask',
  'total',
  'requested',
  'amount',
  'budget',
  'funding',
  'from',
  'the',
])

/**
 * A summary row whose label is the funding ask ("NET MOONDAO ASK",
 * "Total Requested"), not a line item that happens to contain those words.
 * Returns the last match so a closing summary wins over an earlier row.
 */
function findExplicitAsk(text: string): number {
  let amount = 0
  let found = false
  for (const { desc, value } of extractTableRowPairs(text)) {
    if (!isExplicitAskLabel(desc) || !isUsdValue(value)) continue
    const parsed = parseAmount(value)
    if (parsed <= 0) continue
    amount = parsed
    found = true
  }
  return found ? amount : 0
}

function isExplicitAskLabel(desc: string): boolean {
  const cleaned = desc
    .replace(/[*_`]/g, '')
    .replace(/[:.]+$/g, '')
    .trim()
  if (!/\b(?:ask|requested)\b/i.test(cleaned)) return false
  const words = cleaned
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z]/g, ''))
    .filter(Boolean)
  return words.length > 0 && words.every((word) => ASK_LABEL_WORDS.has(word))
}

function parseBudgetFromSection(text: string): number {
  // The amount MoonDAO is asked to send. Category subtotals earlier in the
  // same section must not be added on top of it (MDP-275 lists five
  // subtotals and then "NET MOONDAO ASK | $2,099.96").
  const ask = findExplicitAsk(text)
  if (ask > 0) return ask

  const grand = findGrandTotal(text)
  if (grand > 0) return grand

  const totals = sumUsdTotals(text)
  if (totals > 0) return totals

  // Adding up line items needs all of them. With a row missing, $0 gets
  // noticed; a sum that is too low does not.
  if (joinMultilineTableRows(text).unreadable.length > 0) return 0

  let sum = 0
  for (const { value } of extractTableRowPairs(text)) {
    if (!isUsdValue(value)) continue
    sum += parseAmount(value)
  }
  if (sum > 0) return sum

  return sumFreeformBudgetLines(text)
}

/**
 * Scan each line for a budget trigger phrase and return the largest dollar
 * amount found AFTER the trigger phrase on that same line. Taking the maximum
 * handles patterns like:
 *
 *   "Total Budget: $5,000 (includes $500 contingency)"  → 5000
 *   "Total costs: (820 + 88 + 3200) $= $4108"           → 4108
 *   "Total Requested from MoonDAO: $2430 USD"            → 2430
 *
 * Only amounts that occur AFTER the trigger phrase count. Without this,
 * a prose justification that happens to contain a trigger substring hijacks
 * an unrelated amount earlier on the line — e.g. a line-item row
 * "Contingency | $400 | Unexpected project costs" matched "project costs"
 * and returned $400 as the whole budget (MDP-264).
 *
 * If no `$X` pattern exists but a bare "N USD/USDC" pattern is present after
 * the trigger, that value is returned instead.
 */
function parseInlineUsdBudget(body: string): number {
  const TRIGGER =
    /(?:total|estimated|project)\s+(?:budget|costs?|funding|requested?(?:\s+from\s+\w+)?|ask)/i
  for (const line of body.split('\n')) {
    const triggerMatch = line.match(TRIGGER)
    if (!triggerMatch || triggerMatch.index === undefined) continue
    const afterTrigger = line.slice(triggerMatch.index + triggerMatch[0].length)
    const dollars = Array.from(afterTrigger.matchAll(/\$\s*([\d,]+(?:\.\d+)?)/g))
      .map((m) => parseFloat(m[1].replace(/,/g, '')) || 0)
      .filter((v) => v > 0)
    if (dollars.length > 0) return Math.max(...dollars)
    // No $ sign — try bare "N USD/USDC/DAI" after the trigger phrase.
    const bare = afterTrigger.match(/\b([\d,]+(?:\.\d+)?)\s*(?:USD|USDC|USDT|DAI)\b/i)
    if (bare) {
      const v = parseFloat(bare[1].replace(/,/g, '')) || 0
      if (v > 0) return v
    }
  }
  return 0
}

// Headings that end Table C. A hardware-category heading inside the budget
// ("# Arduino Portenta Core Hardware") is not one of these, so it stays in
// the section. Revenue and the template sections that follow Budget are,
// so a later projection table cannot be summed into the ask (MDP-255).
const BUDGET_SECTION_TERMINATOR =
  /^#{1,3}\s+(?:abstract|problem|solution|benefits|risks|objectives|non-goals|team|intellectual property|timeline|transactions|pre-submit(?:\s+checklist)?|checklist|revenue|appendix)\b/im

// Google Docs can export "Transactions (Table D)" as plain text instead of a
// heading. Its rows repeat the ask, so counting them would double it.
const TRANSACTIONS_LABEL = /^[ \t]*(?:#{1,6}[ \t]+)?[*_]*Transactions\s*\(Table D\)[*_:#\s]*$/im

function beforeTransactions(section: string): string {
  const index = section.search(TRANSACTIONS_LABEL)
  return index === -1 ? section : section.slice(0, index)
}

const NEXT_HEADING = /^#{1,2}\s+(?!#)/m

function headingOffset(text: string, from: number, pattern: RegExp): number {
  const relative = text.slice(from).search(pattern)
  return relative === -1 ? -1 : from + relative
}

export function parseUsdBudgetFromBody(body: string | undefined | null): number {
  if (!body || typeof body !== 'string') return 0

  // Strip invisible Unicode control/directional marks before any parsing so
  // characters like U+200E ("US$‎ 4,000") don't silently break $ detection.
  const sanitized = sanitizeText(body)

  const inline = parseInlineUsdBudget(sanitized)
  if (inline > 0) return inline

  // Budget heading — handle optional Table label and trailing # markers that
  // some editors emit (e.g. "# Budget (Table C)#").
  const budgetHeading = sanitized.match(/^#{1,3}\s+Budget(?:\s+[^\n#]*?)?\s*#*\s*$/im)
  if (budgetHeading && budgetHeading.index !== undefined) {
    const sectionStart = budgetHeading.index + budgetHeading[0].length
    const nextHeading = headingOffset(sanitized, sectionStart, NEXT_HEADING)
    const section =
      nextHeading !== -1
        ? sanitized.slice(sectionStart, nextHeading)
        : sanitized.slice(sectionStart)
    const result = parseBudgetFromSection(beforeTransactions(section))
    if (result > 0) return result

    // The next heading can be a category inside Table C rather than the
    // next template section. MDP-275 puts "# Arduino Portenta Core Hardware"
    // on the line after "# Budget (Table C)", which used to truncate the
    // section to a blank line and return $0. Keep reading until a real
    // template section. Still do not scan anything above the budget heading:
    // that is where MDP-255's revenue table lives.
    const terminator = headingOffset(sanitized, sectionStart, BUDGET_SECTION_TERMINATOR)
    const extendedEnd = terminator !== -1 ? terminator : sanitized.length
    if (nextHeading !== -1 && extendedEnd > nextHeading) {
      const extended = sanitized.slice(sectionStart, extendedEnd)
      const extendedResult = parseBudgetFromSection(beforeTransactions(extended))
      if (extendedResult > 0) return extendedResult
    }
    return 0
  }

  // No budget section heading found — whole-body fallback is safe because
  // there is no Revenue table to accidentally absorb.
  const grand = findGrandTotal(sanitized)
  if (grand > 0) return grand
  const totals = sumUsdTotals(sanitized)
  if (totals > 0) return totals

  return 0
}

function isUsdLikeTokenField(
  token: unknown,
  stablecoinAddresses?: ReadonlySet<string> | string[] | null
): boolean {
  if (typeof token !== 'string') return false
  const trimmed = token.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('0x')) {
    if (!stablecoinAddresses) return false
    const lowered = trimmed.toLowerCase()
    if (stablecoinAddresses instanceof Set) return stablecoinAddresses.has(lowered)
    if (Array.isArray(stablecoinAddresses)) {
      return stablecoinAddresses.some((a: string) => a.toLowerCase() === lowered)
    }
    return false
  }
  return STABLECOIN_SYMBOLS.has(trimmed.toLowerCase())
}

function sumBudgetArray(
  budget: unknown,
  stablecoinAddresses?: ReadonlySet<string> | string[] | null
): number {
  if (!Array.isArray(budget)) return 0
  let total = 0
  for (const item of budget) {
    if (!item || typeof item !== 'object') continue
    if (!isUsdLikeTokenField((item as any).token, stablecoinAddresses)) continue
    const amount = Number((item as any).amount)
    if (Number.isFinite(amount) && amount > 0) total += amount
  }
  return total
}

export function extractUsdBudget(
  proposal: any,
  options?: {
    /**
     * Optional set/list of stablecoin contract addresses (USDC/USDT/DAI) on
     * the chain the proposal was authored against. Used to recognize budget
     * items whose `token` field stores the token address rather than the
     * symbol — the form `SafeTokenForm` actually writes today.
     */
    stablecoinAddresses?: ReadonlySet<string> | string[] | null
    /**
     * Optional MDP number for the proposal. When supplied, manual budget
     * overrides (`BUDGET_OVERRIDES_USD`) for that MDP take precedence over
     * everything below. Pass it whenever you have it so display and tally
     * stay in lock-step with author-negotiated revisions.
     */
    MDP?: number | string | null
  }
): number {
  const override = getBudgetOverrideUSD(options?.MDP)
  if (override !== null) return override

  if (!proposal || typeof proposal !== 'object') return 0

  if (proposal.totalBudgetUSDC != null) {
    const total = Number(proposal.totalBudgetUSDC)
    if (Number.isFinite(total) && total > 0) return total
  }

  const fromArray = sumBudgetArray(proposal.budget, options?.stablecoinAddresses)
  if (fromArray > 0) return fromArray

  return parseUsdBudgetFromBody(proposal.body)
}
