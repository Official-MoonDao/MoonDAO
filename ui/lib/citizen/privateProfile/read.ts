import { citizenLabel, labelPlaceholderRows, privateProfileToRow, privatePhotoUrl } from './shared'
import {
  listProfiles,
  privateTokenIds,
  profileStorageReady,
  readProfile,
  type ProfileRecord,
} from './store'

/** What the public site may show of off-chain profiles. Server-only. */

function publicRow(base: Record<string, unknown>, id: number, record: ProfileRecord | null) {
  if (record?.status !== 'active' || !record.isPublic) return null
  const image = record.photoId ? privatePhotoUrl(id, record.photoId) : ''
  return privateProfileToRow(base, record, image)
}

/**
 * Fills in public off-chain profiles for rows shown on the site. Hidden and
 * erased ones keep the label. Call this only where people browse the site:
 * leaving it out of a new reader is safe, because the label is all it can show.
 */
export async function mergePrivateProfiles<T extends Record<string, any>>(rows: T[]): Promise<T[]> {
  if (!Array.isArray(rows) || rows.length === 0) return rows
  const labeled = labelPlaceholderRows(rows)
  if (!profileStorageReady()) return labeled
  try {
    const ids = await privateTokenIds()
    if (ids.size === 0) return labeled
    return await Promise.all(
      labeled.map(async (row) => {
        const id = Number(row?.id)
        if (row?.id == null || !ids.has(id)) return row
        const base: Record<string, unknown> = { ...row, offchain: true }
        // Never trust the table's text for these ids: it should be a placeholder.
        const blank = {
          name: citizenLabel(id),
          description: '',
          location: '',
          discord: '',
          twitter: '',
          instagram: '',
          linkedin: '',
          website: '',
          view: 'public',
          formId: '',
        }
        for (const [key, value] of Object.entries(blank)) if (key in base) base[key] = value
        return (publicRow(base, id, await readProfile(id)) ?? base) as T
      })
    )
  } catch (error) {
    console.error('[private-profile] merge failed, showing labels:', errorMessage(error))
    return labeled
  }
}

/** Ids of public off-chain profiles matching a site search. */
export async function searchPublicProfileIds(query: string, limit = 50): Promise<number[]> {
  const needle = query.trim().toLowerCase()
  if (needle.length < 3 || !profileStorageReady()) return []
  const matches: number[] = []
  for (const [id, record] of await listProfiles()) {
    if (record.status !== 'active' || !record.isPublic) continue
    const text = `${record.name}\n${record.bio}\n${record.city}`.toLowerCase()
    if (text.includes(needle)) matches.push(id)
    if (matches.length >= limit) break
  }
  return matches
}

/** For logs: an error's message only, never the profile that caused it. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error'
}
