import Link from 'next/link'
import type { ReactNode } from 'react'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { VoteItem, VoteItemDetails, VoteItemHeader } from '@/components/layout/Votes'
import { ShortAddressLink } from '@/components/nance/AddressLink'

type VoterRowProps = {
  voter: { address: string; citizenName?: string; citizenId?: number | string }
  /** What they voted for, once that is public. */
  choice?: ReactNode
  power: string
}

/** One person in the list of voters. */
export default function VoterRow({ voter, choice, power }: VoterRowProps) {
  return (
    <VoteItem>
      <VoteItemHeader
        leftContent={
          <>
            {voter.citizenName && voter.citizenId != null ? (
              <Link
                href={`/citizen/${generatePrettyLinkWithId(
                  voter.citizenName,
                  String(voter.citizenId)
                )}`}
                className="hover:underline"
              >
                {voter.citizenName}
              </Link>
            ) : (
              <ShortAddressLink address={voter.address} />
            )}
            {choice && <VoteItemDetails>{choice}</VoteItemDetails>}
          </>
        }
        rightContent={power}
      />
    </VoteItem>
  )
}
