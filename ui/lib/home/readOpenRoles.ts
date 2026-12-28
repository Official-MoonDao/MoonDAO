/** Server-side only (getStaticProps). */
import { DEFAULT_CHAIN_V5 } from 'const/config'
import { fetchActiveJobs } from '@/lib/jobs/jobsTable'
import { paidRoles, type OpenRole } from './openRoles'
import { orNull } from './orNull'

export async function readOpenRoles(): Promise<OpenRole[]> {
  return paidRoles((await orNull(fetchActiveJobs(DEFAULT_CHAIN_V5), 'jobs table')) ?? [])
}
