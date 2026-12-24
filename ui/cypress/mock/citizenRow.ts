import { citizenRowToNFT } from '@/lib/tableland/convertRow'

/** A citizen as the table returns them right after sign-up: a name, a photo, and nothing else. */
export const citizenRow = (values: Record<string, unknown> = {}) => ({
  id: 142,
  name: 'Ada Lovelace',
  description: '',
  image: '',
  location: '',
  discord: '',
  twitter: '',
  instagram: null,
  linkedin: null,
  website: '',
  view: 'public',
  formId: 'nat_12345678',
  owner: '0x1234567890123456789012345678901234567890',
  ...values,
})

export const citizenNft = (values?: Record<string, unknown>) => citizenRowToNFT(citizenRow(values))
