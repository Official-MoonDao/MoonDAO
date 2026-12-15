import {
  GENERIC_DEPRIZE_COMPETITION,
  chainHasRaceBindings,
  deprizeChainLabel,
  deprizeChainSlugFromPrefix,
  deprizeForecastHref,
  deprizeIndexHref,
  deprizePrefixedHref,
  findDePrizeChainSlugs,
  findDePrizeIdForGoal,
  generationNumberOf,
  getDePrizeCompetition,
  getDePrizeGenerationNumber,
  getDePrizeQuestionId,
  getDePrizeRaceBinding,
  getFeaturedLiveDePrizeId,
  isCompetitorClaimed,
  unprefixedDePrizeRedirect,
  isDePrizeGoalMarketBound,
  isKnownDePrizeCompetition,
  isRaceBindingComplete,
  liveTipOf,
  partitionDePrizeIndexByRace,
  resolveLiveDePrizeId,
} from '@/lib/deprize/competitions'

describe('deprize competitions registry', () => {
  it('returns the generic fallback for an unknown id on a known chain', () => {
    const c = getDePrizeCompetition('sepolia', 999)
    expect(c).to.deep.equal(GENERIC_DEPRIZE_COMPETITION)
    expect(isKnownDePrizeCompetition('sepolia', 999)).to.equal(false)
    expect(getDePrizeQuestionId('sepolia', 999)).to.equal(undefined)
  })

  it('returns the generic fallback for an unknown chain', () => {
    const c = getDePrizeCompetition('arbitrum', 9)
    expect(c).to.deep.equal(GENERIC_DEPRIZE_COMPETITION)
    expect(isKnownDePrizeCompetition('arbitrum', 9)).to.equal(false)
    expect(getDePrizeQuestionId('arbitrum', 9)).to.equal(undefined)
  })

  it('returns the generic fallback when deprizeId is undefined', () => {
    const c = getDePrizeCompetition('sepolia', undefined)
    expect(c).to.deep.equal(GENERIC_DEPRIZE_COMPETITION)
    expect(isKnownDePrizeCompetition('sepolia', undefined)).to.equal(false)
    expect(getDePrizeQuestionId('sepolia', undefined)).to.equal(undefined)
  })

  it('binds Sepolia DePrize 1 as the public Touchdown, including ispace and Starship HLS', () => {
    expect(isKnownDePrizeCompetition('sepolia', 1)).to.equal(true)
    const c = getDePrizeCompetition('sepolia', 1)
    expect(c.title).to.equal('Touchdown')
    expect(c.sharedGoalId).to.equal('shared-next-landing')
    expect(c.questionId).to.equal(
      '0x630a9aa92836f37341432d49dc77b38fcf42e7537d7b5f4aee2f015c816aeb41'
    )
    expect(getDePrizeQuestionId('sepolia', 1)).to.equal(c.questionId)
    expect(resolveLiveDePrizeId('sepolia', 1)).to.equal(1)
    const binding = getDePrizeRaceBinding('sepolia', 1)
    expect(binding!.outcomes.map((o) => o.projectId)).to.deep.equal([
      'astrobotic-griffin',
      'im-nova-c',
      'firefly-blue-ghost',
      'blue-origin-blue-moon-mk1',
      'cnsa-change-7',
      'ispace-apex',
      'spacex-starship-hls',
    ])
    expect(binding!.outcomes.map((o) => o.teamId)).to.deep.equal([601, 602, 603, 604, 605, 606, 24])
    expect(binding!.outcomes.some((o) => o.field)).to.equal(false)
  })

  it('binds Sepolia DePrize 2 as the public First Tracks roster', () => {
    expect(isKnownDePrizeCompetition('sepolia', 2)).to.equal(true)
    const c = getDePrizeCompetition('sepolia', 2)
    expect(c.title).to.equal('First Tracks')
    expect(c.unlisted).to.equal(undefined)
    expect(c.sharedGoalId).to.equal('shared-first-tracks')
    expect(c.questionId).to.equal(
      '0x5708489e20ecc5649f450d793652ce2367dbeb4f985c526e228d27b3f52d1e6a'
    )
    const binding = getDePrizeRaceBinding('sepolia', 2)
    expect(binding!.outcomes.map((o) => o.projectId)).to.deep.equal([
      'astrolab-flip',
      'voyager-cuberover',
      'lunar-outpost-mapp',
      'ispace-tenacious',
      'cmu-iris',
      '__open-field__',
    ])
    expect(binding!.outcomes.map((o) => o.teamId)).to.deep.equal([631, 632, 633, 634, 635, 24])
    expect(binding!.outcomes[5].field).to.equal(true)
    expect(getDePrizeCompetition('sepolia', 7).title).to.equal('Touchdown v2')
    expect(getDePrizeCompetition('sepolia', 7).unlisted).to.equal(true)
    expect(getDePrizeRaceBinding('sepolia', 7)).to.equal(undefined)
  })

  it('binds Sepolia DePrize 3 as the public Water Ice roster', () => {
    expect(isKnownDePrizeCompetition('sepolia', 3)).to.equal(true)
    const c = getDePrizeCompetition('sepolia', 3)
    expect(c.title).to.equal('Water Ice')
    expect(c.unlisted).to.equal(undefined)
    expect(c.sharedGoalId).to.equal('shared-ice')
    expect(c.questionId).to.equal(
      '0x5a7572a058e1f225297ef7edf78c393938f1346ddf185428fc0ab551cf3a22b8'
    )
    const binding = getDePrizeRaceBinding('sepolia', 3)
    expect(binding!.outcomes.map((o) => o.projectId)).to.deep.equal([
      'cnsa-change-7',
      'blue-origin-viper',
      'im-4-volatiles',
      'isro-jaxa-lupex',
      'nasa-promise',
      '__open-field__',
    ])
    expect(binding!.outcomes.map((o) => o.teamId)).to.deep.equal([641, 642, 643, 644, 645, 24])
    expect(binding!.outcomes[5].field).to.equal(true)
  })

  it('keeps previous-registry Sepolia races unlisted after the cutover', () => {
    for (const id of [5, 6]) {
      expect(isKnownDePrizeCompetition('sepolia', id), String(id)).to.equal(true)
      expect(getDePrizeCompetition('sepolia', id).unlisted, String(id)).to.equal(true)
      expect(getDePrizeRaceBinding('sepolia', id), String(id)).to.equal(undefined)
    }
  })

  it('binds Arbitrum DePrize 1 as the public Touchdown, including ispace and Starship HLS', () => {
    expect(isKnownDePrizeCompetition('arbitrum', 1)).to.equal(true)
    const c = getDePrizeCompetition('arbitrum', 1)
    expect(c.title).to.equal('Touchdown')
    expect(c.unlisted).to.equal(undefined)
    expect(c.sharedGoalId).to.equal('shared-next-landing')
    expect(c.questionId).to.equal(
      '0xd81ff517bc437933758e3679c1107fca6983ca98f2798926af562ab5bdf4b32e'
    )
    expect(getDePrizeQuestionId('arbitrum', 1)).to.equal(c.questionId)
    expect(resolveLiveDePrizeId('arbitrum', 1)).to.equal(1)
    const binding = getDePrizeRaceBinding('arbitrum', 1)
    expect(binding!.outcomes.map((o) => o.projectId)).to.deep.equal([
      'astrobotic-griffin',
      'im-nova-c',
      'firefly-blue-ghost',
      'blue-origin-blue-moon-mk1',
      'cnsa-change-7',
      'ispace-apex',
      'spacex-starship-hls',
    ])
    expect(binding!.outcomes.map((o) => o.teamId)).to.deep.equal([601, 602, 603, 604, 605, 606, 24])
    expect(binding!.outcomes.some((o) => o.field)).to.equal(false)
    expect(getFeaturedLiveDePrizeId('arbitrum')).to.equal(undefined)
    expect(getFeaturedLiveDePrizeId('sepolia')).to.equal(undefined)
  })

  it('binds Arbitrum DePrize 2 as the public First Tracks roster', () => {
    const c = getDePrizeCompetition('arbitrum', 2)
    expect(c.title).to.equal('First Tracks')
    expect(c.unlisted).to.equal(undefined)
    expect(c.sharedGoalId).to.equal('shared-first-tracks')
    expect(c.questionId).to.equal(
      '0xee977158d810dfa023735162257bcf562903dbb800447b7c20f1cd01d8c2d0de'
    )
    const binding = getDePrizeRaceBinding('arbitrum', 2)
    expect(binding!.outcomes.map((o) => o.teamId)).to.deep.equal([631, 632, 633, 634, 635, 24])
    expect(binding!.outcomes[5].field).to.equal(true)
  })

  it('binds Arbitrum DePrize 3 as the public Water Ice roster', () => {
    const c = getDePrizeCompetition('arbitrum', 3)
    expect(c.title).to.equal('Water Ice')
    expect(c.unlisted).to.equal(undefined)
    expect(c.sharedGoalId).to.equal('shared-ice')
    expect(c.questionId).to.equal(
      '0x6a8be0f572819e9fb75d91752563906b52032744b74755b652cfa75c399ce234'
    )
    const binding = getDePrizeRaceBinding('arbitrum', 3)
    expect(binding!.outcomes.map((o) => o.projectId)).to.deep.equal([
      'cnsa-change-7',
      'blue-origin-viper',
      'im-4-volatiles',
      'isro-jaxa-lupex',
      'nasa-promise',
      '__open-field__',
    ])
    expect(binding!.outcomes.map((o) => o.teamId)).to.deep.equal([641, 642, 643, 644, 645, 24])
    expect(binding!.outcomes[5].field).to.equal(true)
  })

  it('links each live prize on Arbitrum and Sepolia to its update article', () => {
    const expected: Record<number, string> = {
      1: '/updates/ai-forecasters-first-bets-on-touchdown',
      2: '/updates/first-tracks',
      3: '/updates/water-ice',
    }
    for (const chain of ['arbitrum', 'sepolia'] as const) {
      for (const [idStr, href] of Object.entries(expected)) {
        const id = Number(idStr)
        expect(getDePrizeCompetition(chain, id).articleHref, `${chain} #${id}`).to.equal(href)
      }
    }
  })

  it('keeps previous-registry Arbitrum races unlisted after the cutover', () => {
    for (const id of [4, 5]) {
      expect(isKnownDePrizeCompetition('arbitrum', id), String(id)).to.equal(true)
      expect(getDePrizeCompetition('arbitrum', id).unlisted, String(id)).to.equal(true)
      expect(getDePrizeRaceBinding('arbitrum', id), String(id)).to.equal(undefined)
    }
  })

  it('returns a stable binding identity so consumers can memoize on it', () => {
    expect(getDePrizeRaceBinding('sepolia', 2)).to.equal(getDePrizeRaceBinding('sepolia', 2))
    expect(getDePrizeRaceBinding('sepolia', 99)).to.equal(undefined)
    expect(getDePrizeRaceBinding('sepolia', 99)).to.equal(getDePrizeRaceBinding('sepolia', 99))
  })

  it('reverse-looks up the DePrize id for a bound goal (hit and miss)', () => {
    expect(findDePrizeIdForGoal('sepolia', 'shared-next-landing')).to.equal(1)
    expect(findDePrizeIdForGoal('sepolia', 'shared-fission-power')).to.equal(undefined)
    expect(findDePrizeIdForGoal('sepolia', 'shared-night-shift')).to.equal(undefined)
    expect(findDePrizeIdForGoal('sepolia', 'shared-lunar-rover')).to.equal(undefined)
    expect(findDePrizeIdForGoal('sepolia', 'shared-first-tracks')).to.equal(2)
    expect(findDePrizeIdForGoal('sepolia', 'shared-ice')).to.equal(3)
    expect(findDePrizeIdForGoal('sepolia', 'shared-mass-driver')).to.equal(undefined)
    expect(findDePrizeIdForGoal('arbitrum', 'shared-next-landing')).to.equal(1)
    expect(findDePrizeIdForGoal('arbitrum', 'shared-night-shift')).to.equal(undefined)
    expect(findDePrizeIdForGoal('arbitrum', 'shared-first-tracks')).to.equal(2)
    expect(findDePrizeIdForGoal('arbitrum', 'shared-ice')).to.equal(3)
    expect(findDePrizeIdForGoal('arbitrum', 'shared-fission-power')).to.equal(undefined)
    expect(findDePrizeIdForGoal('sepolia', undefined)).to.equal(undefined)
  })

  it('reports a bound race regardless of consent, and unbound goals as unbound', () => {
    expect(isDePrizeGoalMarketBound('sepolia', 'shared-next-landing')).to.equal(true)
    expect(isDePrizeGoalMarketBound('sepolia', 'shared-fission-power')).to.equal(false)
    expect(isDePrizeGoalMarketBound('sepolia', 'shared-night-shift')).to.equal(false)
    expect(isDePrizeGoalMarketBound('sepolia', 'shared-lunar-rover')).to.equal(false)
    expect(isDePrizeGoalMarketBound('sepolia', 'shared-first-tracks')).to.equal(true)
    expect(isDePrizeGoalMarketBound('sepolia', 'shared-ice')).to.equal(true)
    expect(isDePrizeGoalMarketBound('sepolia', 'shared-mass-driver')).to.equal(false)
    expect(isDePrizeGoalMarketBound('arbitrum', 'shared-next-landing')).to.equal(true)
    expect(isDePrizeGoalMarketBound('arbitrum', 'shared-first-tracks')).to.equal(true)
    expect(isDePrizeGoalMarketBound('arbitrum', 'shared-ice')).to.equal(true)
    expect(isDePrizeGoalMarketBound('arbitrum', 'shared-night-shift')).to.equal(false)
    expect(isDePrizeGoalMarketBound('arbitrum', 'shared-fission-power')).to.equal(false)
    expect(isDePrizeGoalMarketBound('sepolia', undefined)).to.equal(false)
  })

  it('treats binding completeness as chain-agnostic and independent of consent', () => {
    // Consent is no longer a visibility gate: an unconsented roster is publishable.
    expect(
      isRaceBindingComplete([{ projectId: 'a', consented: true }, { projectId: 'b' }])
    ).to.equal(true)
    expect(isRaceBindingComplete([{ projectId: 'a' }, { projectId: 'b' }])).to.equal(true)
    expect(isRaceBindingComplete(undefined)).to.equal(false)
    expect(isRaceBindingComplete([])).to.equal(false)

    // A field-only roster names nobody, so there is nothing to price.
    expect(isRaceBindingComplete([{ projectId: '__open-field__', field: true }])).to.equal(false)
    expect(
      isRaceBindingComplete([{ projectId: 'a' }, { projectId: '__open-field__', field: true }])
    ).to.equal(true)
  })

  it('gates branding on claim status without touching visibility', () => {
    expect(isCompetitorClaimed({ projectId: 'a', consented: true })).to.equal(true)
    expect(isCompetitorClaimed({ projectId: 'a' })).to.equal(false)
    expect(isCompetitorClaimed({ projectId: 'a', consented: false })).to.equal(false)
    expect(isCompetitorClaimed(undefined)).to.equal(false)
  })

  it('partitions the index by raceLabel and keeps unbound chains flat', () => {
    expect(chainHasRaceBindings('sepolia')).to.equal(true)
    expect(chainHasRaceBindings('arbitrum')).to.equal(true)

    const sepolia = partitionDePrizeIndexByRace('sepolia', 1)
    expect(sepolia).to.deep.equal([
      {
        raceLabel: 'Next lunar landing',
        deprizeIds: [1],
        showHeading: true,
      },
    ])

    expect(partitionDePrizeIndexByRace('ethereum', 3)).to.deep.equal([
      { raceLabel: null, deprizeIds: [1, 2, 3], showHeading: false },
    ])

    const arbitrum = partitionDePrizeIndexByRace('arbitrum', 1)
    expect(arbitrum).to.deep.equal([
      { raceLabel: 'Next lunar landing', deprizeIds: [1], showHeading: true },
    ])
  })

  it('deep-links predictions to the forecast panel', () => {
    expect(deprizeForecastHref(1)).to.equal('/deprize/1#deprize-forecast')
    expect(deprizeForecastHref('harsh-mistress')).to.equal(
      '/deprize/harsh-mistress#deprize-forecast'
    )
    expect(deprizeForecastHref(3, 'arbitrum')).to.equal('/deprize/arb/3#deprize-forecast')
  })
})

describe('deprize chain-prefixed links', () => {
  it('maps sep and arb prefixes onto registry slugs', () => {
    expect(deprizeChainSlugFromPrefix('sep')).to.equal('sepolia')
    expect(deprizeChainSlugFromPrefix('sepolia')).to.equal('sepolia')
    expect(deprizeChainSlugFromPrefix('arb')).to.equal('arbitrum')
    expect(deprizeChainSlugFromPrefix('nope')).to.equal(undefined)
    expect(deprizeChainLabel('sepolia')).to.equal('Sepolia')
  })

  it('builds a path that pins the registry', () => {
    expect(deprizePrefixedHref('sepolia', 2)).to.equal('/deprize/sep/2')
    expect(deprizePrefixedHref('arbitrum', 1)).to.equal('/deprize/arb/1')
    expect(deprizePrefixedHref('sepolia', 'shared-next-landing')).to.equal(
      '/deprize/sep/shared-next-landing'
    )
    expect(deprizeIndexHref('sepolia')).to.equal('/deprize/sep')
    expect(deprizeIndexHref('arbitrum')).to.equal('/deprize/arb')
    expect(deprizeIndexHref('ethereum')).to.equal('/deprize')
  })

  it('finds which registries know an id', () => {
    expect(findDePrizeChainSlugs(2).sort()).to.deep.equal(['arbitrum', 'sepolia'])
    expect(findDePrizeChainSlugs(3).sort()).to.deep.equal(['arbitrum', 'sepolia'])
    expect(findDePrizeChainSlugs(4)).to.deep.equal(['arbitrum'])
    expect(findDePrizeChainSlugs(5).sort()).to.deep.equal(['arbitrum', 'sepolia'])
    expect(findDePrizeChainSlugs(6)).to.deep.equal(['sepolia'])
    expect(findDePrizeChainSlugs(1).sort()).to.deep.equal(['arbitrum', 'sepolia'])
    expect(findDePrizeChainSlugs(99)).to.deep.equal([])
  })

  it('sends an unprefixed prize id straight to Arbitrum only when Arbitrum lists it', () => {
    expect(unprefixedDePrizeRedirect('/deprize/1')).to.equal('/deprize/arb/1')
    expect(unprefixedDePrizeRedirect('/deprize/2?ref=x')).to.equal('/deprize/arb/2?ref=x')
    expect(unprefixedDePrizeRedirect('/deprize/3')).to.equal('/deprize/arb/3')
    // Unlisted historical Arbitrum ids, Sepolia-only ids, prefixed paths and race slugs are left alone.
    expect(unprefixedDePrizeRedirect('/deprize/4')).to.equal(null)
    expect(unprefixedDePrizeRedirect('/deprize/5')).to.equal(null)
    expect(unprefixedDePrizeRedirect('/deprize/6')).to.equal(null)
    expect(unprefixedDePrizeRedirect('/deprize/arb/1')).to.equal(null)
    expect(unprefixedDePrizeRedirect('/deprize/sep/1')).to.equal(null)
    expect(unprefixedDePrizeRedirect('/deprize/shared-next-landing')).to.equal(null)
  })
})

describe('deprize generation lineage', () => {
  // g1 -> g2 -> g3, the shape a twice-superseded race leaves behind.
  const chain = {
    1: { supersededBy: 2 },
    2: { supersedes: 1, supersededBy: 3 },
    3: { supersedes: 2 },
  }

  it('walks every generation forward to the same live tip', () => {
    expect(liveTipOf(chain, 1)).to.equal(3)
    expect(liveTipOf(chain, 2)).to.equal(3)
    expect(liveTipOf(chain, 3)).to.equal(3)
  })

  it('numbers generations 1-indexed walking backward', () => {
    expect(generationNumberOf(chain, 1)).to.equal(1)
    expect(generationNumberOf(chain, 2)).to.equal(2)
    expect(generationNumberOf(chain, 3)).to.equal(3)
  })

  it('treats an unlinked or unknown id as a lone first generation', () => {
    expect(liveTipOf({}, 7)).to.equal(7)
    expect(generationNumberOf({}, 7)).to.equal(1)
    expect(liveTipOf({ 7: {} }, 7)).to.equal(7)
    expect(generationNumberOf({ 7: {} }, 7)).to.equal(1)
  })

  it('stops at the last distinct generation on a malformed cyclic registry', () => {
    const cyclic = {
      1: { supersedes: 2, supersededBy: 2 },
      2: { supersedes: 1, supersededBy: 1 },
    }
    expect(liveTipOf(cyclic, 1)).to.equal(2)
    expect(generationNumberOf(cyclic, 1)).to.equal(2)
  })

  it('treats the public Sepolia Touchdown as generation 1 on the new registry', () => {
    expect(resolveLiveDePrizeId('sepolia', 1)).to.equal(1)
    expect(resolveLiveDePrizeId('sepolia', 2)).to.equal(2)
    expect(getDePrizeGenerationNumber('sepolia', 1)).to.equal(1)
    expect(getDePrizeGenerationNumber('sepolia', 2)).to.equal(1)
    expect(getDePrizeGenerationNumber('sepolia', 7)).to.equal(1)
    expect(resolveLiveDePrizeId('sepolia', undefined)).to.equal(undefined)
    expect(getDePrizeGenerationNumber('sepolia', undefined)).to.equal(1)
  })
})
