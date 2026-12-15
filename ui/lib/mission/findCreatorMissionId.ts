/**
 * MissionTable.currId is the next unused ID. Each creator has its own
 * zero-based sequence; Juicebox project IDs, in contrast, start at one.
 */
export async function findCreatorMissionId(
  nextId: number,
  projectId: number,
  readProject: (missionId: number) => Promise<number>
): Promise<number | null> {
  if (!Number.isSafeInteger(nextId) || nextId <= 0) return null
  if (!Number.isSafeInteger(projectId) || projectId <= 0) return null

  // Preserve the previous scan through ID 200 while including ID 0.
  const projects = await Promise.all(
    Array.from({ length: Math.min(nextId, 201) }, (_, id) => readProject(id))
  )
  const id = projects.indexOf(projectId)
  return id === -1 ? null : id
}
