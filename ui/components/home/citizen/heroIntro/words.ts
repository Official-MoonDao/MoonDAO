/**
 * What the picture is written with. Apart from the slogan, all of it is MoonDAO's
 * own: contract code, proposals members funded, and lines from its published texts.
 * `scripts/hero-intro.test.ts` looks the code and the texts up where they come from.
 */
export const SLOGAN = [
  "THE INTERNET'S SPACE PROGRAM",
  'PROPOSE',
  'VOTE',
  'FUND',
  'BUILD',
  'LAUNCH',
  'LAND',
  'A PERMANENT HUMAN PRESENCE ON THE MOON',
  'YOUR FIRST STEP',
]

/** Lines from the contracts in `subscription-contracts/src`: voting, missions, Citizens, prizes. */
export const CODE = [
  'function voteTempCheck(uint256 mdp, bool approve) external {',
  'tempCheckApprovalCount[mdp]++;',
  'if (tempCheckVoteCount[mdp] >= getQuorum()){',
  'tempCheckApproved[mdp] = true;',
  'function insertIntoTable(uint256 voteId, string memory vote) external {',
  'uint256 projectId = jbController.launchProjectFor(',
  'emit MissionCreated(missionId, teamId, projectId, tokenAddress, fundingGoal);',
  'contract MoonDAOCitizen is ERC721URIStorage, URITemplate, IERC5643, Ownable {',
  'renewSubscription(tokenId, 365 days);',
  'emit ContributionSubmitted(id, cycleId, msg.sender);',
  'emit WinnerDeclared(deprizeId, winningTeamId_);',
]

/**
 * Proposals that were funded, by number, with their titles from the project table,
 * some shortened. Read on 2026-12-30, when each was running or finished.
 */
export const PROPOSALS = [
  'MDP-276 SPACEFLIGHT TRAINING SCHOLARSHIPS',
  'MDP-72 LIFESHIP',
  'MDP-273 ANALOG SPACE SUIT UPGRADE',
  'MDP-163 SPACE TIME CARD',
  'MDP-201 LUNAR OPEN-SOURCE ROVER STANDARD',
  'MDP-66 ZERO G CHARTER',
  'MDP-259 MISSION COSMIC COLOMBIA',
  'MDP-191 SAVE THE SPACE MICE',
  'MDP-274 LUNAR LEDGER API FOR MISSION CONTROL',
  'MDP-181 ART ROCKET PROJECT IN BRAZIL',
  'MDP-260 HUMAN RATED DAO VACUUM CHAMBER',
  "MDP-162 EIMAN'S JOURNEY",
  'MDP-262 FUTURA ROVER MISSION CONTROL',
  'MDP-64 SPACE ENGINEERING GUILD',
  'MDP-209 MALDIVES SPACE RESEARCH BALLOONS',
  'MDP-122 SPACETIME PROTOCOL',
  'MDP-258 SATELLITE PAYLOAD',
]

/** The Constitution (`content/docs/Governance`), then headlines from `content/updates`. */
export const TEXTS = [
  'EQUALITY, FREEDOM, PURSUIT OF HAPPINESS, JUSTICE, PRIVACY, DECENTRALIZATION OF POWER, TRANSPARENCY',
  'WE ARE A COMMUNITY, NOT A COMPANY',
  'A LAUNCH POINT FOR HUMANITY TO EXPLORE THE COSMOS',
  'WE ARE HERE TO DO WHAT OTHERS THINK IS IMPOSSIBLE',
  'OPEN TO ANYONE IN THE WORLD TO OWN, GOVERN, AND WORK',
  'WE EMBRACE DREAMERS',
  "WE SECURED FRANK WHITE'S SEAT TO NEAR SPACE",
  'THE RACE TO DRIVE THE FIRST COMMERCIAL ROVER ON THE MOON',
  'THE RACE TO CONFIRM ICE ON THE MOON FROM THE GROUND',
]

/** Reads entries out one character at a time, over and over. */
export function reader(entries: string[]) {
  let entry = 0
  let at = 0
  return {
    next() {
      const text = entries[entry] + ' · '
      const char = text[at++]
      if (at === text.length) {
        entry = (entry + 1) % entries.length
        at = 0
      }
      return char
    },
    /** Moves on to the start of an entry, if it is in the middle of one. */
    fresh() {
      if (at) entry = (entry + 1) % entries.length
      at = 0
    },
  }
}

/**
 * As many whole entries as go into a ring of `slots` characters, from entry `from`
 * on, spread evenly round it. A ring too short for even one gets what fits of it.
 */
export function fillRing(entries: string[], from: number, slots: number) {
  const chosen: string[] = []
  let used = 0
  while (chosen.length < entries.length) {
    const entry = entries[(from + chosen.length) % entries.length]
    if (used + entry.length + 3 > slots) break
    chosen.push(entry)
    used += entry.length + 3
  }
  if (!chosen.length) return { text: entries[from % entries.length].slice(0, slots), count: 1 }
  const spare = slots - used
  const text = chosen
    .map((entry, i) => {
      const extra =
        Math.floor(((i + 1) * spare) / chosen.length) - Math.floor((i * spare) / chosen.length)
      const before = Math.ceil(extra / 2)
      return `${entry} ${' '.repeat(before)}·${' '.repeat(extra - before)} `
    })
    .join('')
  return { text, count: chosen.length }
}
