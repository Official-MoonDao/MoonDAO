/** USD thresholds for “what we unlock” messaging — not on-chain goals. */
export type MissionFundingMilestone = {
  usd: number
  label: string
}

export const MISSION_FUNDING_MILESTONES_USD: Record<number, MissionFundingMilestone[]> = {
  4: [
    { usd: 250_000, label: 'Target for a second stratospheric seat' },
  ],
}

/** Off-chain USD commitments toward campaign milestones, not terminal funds (mission id → USD). */
export const MISSION_OFF_CHAIN_COMMITTED_USD: Partial<Record<number, number>> = {
  4: 116_500,
}

export function getMissionOffChainCommittedUsd(missionId: unknown): number {
  if (missionId === undefined || missionId === null) return 0
  const id = Number(missionId)
  if (!Number.isFinite(id)) return 0
  const v = MISSION_OFF_CHAIN_COMMITTED_USD[id]
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

/** First USD milestone = minimum goal shown in UI for that mission (e.g. mission 4 milestone 1). */
export function getMissionMinimumUsdGoal(missionId: unknown): number | undefined {
  if (missionId === undefined || missionId === null) return undefined
  const id = Number(missionId)
  if (!Number.isFinite(id)) return undefined
  const steps = MISSION_FUNDING_MILESTONES_USD[id]
  return steps?.[0]?.usd
}

export const MISSION_MINIMUM_GOAL_TOOLTIP =
  'The campaign targets a second stratospheric seat alongside Frank. Its USD milestone includes off-chain commitments and is separate from the on-chain funding goal. Reaching it does not confirm a booking.'

/**
 * Tagline overrides (mission id → tagline). Takes precedence over the on-chain
 * metadata tagline so the mission page can reflect campaign copy that isn't yet
 * reflected on-chain — currently the Frank re-open for mission 4. Remove a
 * mission's entry once its on-chain metadata is updated so the on-chain value
 * (team-editable via the Edit Mission flow) becomes the source of truth again.
 */
export const MISSION_TAGLINE_OVERRIDES: Partial<Record<number, string>> = {
  4: 'The competition is back on — now we’re raising to send a member of our community to near space alongside Frank White.',
}

export function getMissionTagline(
  missionId: unknown,
  onChainTagline: string | undefined | null
): string | undefined {
  const id = Number(missionId)
  if (Number.isFinite(id)) {
    const override = MISSION_TAGLINE_OVERRIDES[id]
    if (typeof override === 'string' && override.trim()) return override
  }
  const normalized =
    typeof onChainTagline === 'string' ? onChainTagline.trim() : undefined
  return normalized || undefined
}

/**
 * Description (About tab) HTML overrides (mission id → HTML). Same precedence
 * semantics as {@link MISSION_TAGLINE_OVERRIDES}: takes priority over the
 * on-chain metadata description so the mission "About" section reflects the
 * Frank re-open campaign until the on-chain metadata is refreshed. Remove a
 * mission's entry once its on-chain description is updated. Rendered via
 * dangerouslySetInnerHTML, so this must stay trusted, author-controlled markup.
 */
export const MISSION_DESCRIPTION_OVERRIDES: Partial<Record<number, string>> = {
  4: `
<h2>The competition is back on</h2>
<p>The campaign to send Frank White to space is live again — and the contest to fly alongside him is back on.</p>
<p>After a month of calls with spaceflight providers across three continents and a community vote on where to go next, the answer came back loud and clear: finish what we started.</p>
<h3>What&#39;s new this round</h3>
<ul>
<li><strong>A second seat.</strong> Our <strong>$250,000</strong> campaign milestone combines the estimated value of ETH held on-chain with off-chain commitments. It is a fundraising target for a second stratospheric seat, not a confirmed booking.</li>
<li><strong>Early backers win.</strong> $OVERVIEW now opens at <strong>500 per ETH</strong>. As we reach milestones, we will reduce the rate of $OVERVIEW contributors get. The earlier you contribute, the more voice you get.</li>
<li><strong>Contributing is effortless.</strong> We rebuilt the flow end to end, including an Apple Pay on-ramp — backing a real spaceflight now takes seconds, whether or not you&#39;ve ever touched crypto.</li>
</ul>
<h3>A flight forty years in the making</h3>
<p>For nearly four decades, Frank White has been the world&#39;s most patient witness to an experience he never had. He interviewed more than fifty astronauts and gave the feeling they described a name: the Overview Effect. He wrote the language the entire industry now speaks — and he has never been to space.</p>
<p>The first round drew <strong>157 contributions</strong> worldwide. See the Overview Flight Terms and Conditions for the refund conditions if a seat for Frank cannot be secured.</p>
<h3>How to fly with Frank</h3>
<p>The competition aims to send the winner to near space alongside Frank. Any contribution of <strong>$100 or more</strong> grants free MoonDAO citizenship, which is required to enter. From there it&#39;s merit-based: community backing, an essay on what the Overview Effect means to you, review by a committee of professional and commercial astronauts, and a final community governance vote.</p>
<p>The competition is back on. Frank could be next. Let&#39;s get him there.</p>
`.trim(),
}

export function getMissionDescription(
  missionId: unknown,
  onChainDescription: string | undefined | null
): string {
  const id = Number(missionId)
  if (Number.isFinite(id)) {
    const override = MISSION_DESCRIPTION_OVERRIDES[id]
    if (typeof override === 'string' && override.trim()) return override
  }
  return onChainDescription || ''
}

/** Canonical public Discord CTA. Raw discord.gg invites stay off public copy. */
export const MOONDAO_DISCORD_URL = 'https://moondao.com/discord'

const RAW_MOONDAO_DISCORD_INVITE = /^https?:\/\/discord\.gg\/moondao\/?$/i

/**
 * Social-link overrides (mission id → URL). Same precedence idea as
 * {@link MISSION_TAGLINE_OVERRIDES}: the Frank mission (id 4) still stores
 * `https://discord.gg/moondao` in on-chain metadata. Public pages should show
 * the shortlink until that metadata is updated. Other social links are left
 * alone. Remove a mission's entry once its on-chain socialLink is the shortlink.
 */
export const MISSION_SOCIAL_LINK_OVERRIDES: Partial<Record<number, string>> = {
  4: MOONDAO_DISCORD_URL,
}

export function getMissionSocialLink(
  missionId: unknown,
  onChainSocialLink: string | undefined | null
): string | undefined {
  const normalized =
    typeof onChainSocialLink === 'string' ? onChainSocialLink.trim() : ''
  const id = Number(missionId)
  if (
    Number.isFinite(id) &&
    normalized &&
    RAW_MOONDAO_DISCORD_INVITE.test(normalized)
  ) {
    const override = MISSION_SOCIAL_LINK_OVERRIDES[id]
    if (typeof override === 'string' && override.trim()) return override
  }
  return normalized || undefined
}

/**
 * Token symbol overrides for missions where the on-chain ERC20 hasn't been deployed via
 * Juicebox yet but the intended symbol is known (e.g. mission 4 / Overview Flight → OVERVIEW).
 */
export const MISSION_TOKEN_SYMBOL_OVERRIDES: Partial<Record<number, string>> = {
  4: 'OVERVIEW',
}

export function getMissionTokenSymbol(
  missionId: unknown,
  onChainSymbol: string | undefined | null
): string | undefined {
  const normalizedOnChainSymbol =
    typeof onChainSymbol === 'string' ? onChainSymbol.trim() : undefined
  if (normalizedOnChainSymbol) return normalizedOnChainSymbol

  if (missionId === undefined || missionId === null) return undefined
  const id = Number(missionId)
  if (!Number.isFinite(id)) return undefined

  const override = MISSION_TOKEN_SYMBOL_OVERRIDES[id]
  const normalizedOverride =
    typeof override === 'string' ? override.trim() : undefined
  return normalizedOverride || undefined
}
