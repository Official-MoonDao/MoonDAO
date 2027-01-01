import { getAccessToken } from '@/lib/wallet/hooks'

export async function unpin(hash: string): Promise<void> {
  try {
    const accessToken = await getAccessToken()
    const res = await fetch('/api/ipfs/unpin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ hash }),
    })
    const data = await res.json()
    return data
  } catch (error) {
    console.error('Error unpinning :', error)
    return Promise.reject(error)
  }
}

/** Removes `image` from storage while it is still this citizen's photo and nobody else's. */
export async function unpinCitizenImage(citizenId: string | number, image: string) {
  try {
    const accessToken = await getAccessToken()
    const res = await fetch('/api/ipfs/unpinCitizenImage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ citizenId, accessToken, image }),
    })
    const data = await res.json()
    return data
  } catch (error) {
    console.error('Error unpinning citizen image:', error)
    return Promise.reject(error)
  }
}

/** Removes `image` from storage while it is still this team's picture and nothing else uses it. */
export async function unpinTeamImage(teamId: string | number, image: string) {
  try {
    const accessToken = await getAccessToken()
    const res = await fetch('/api/ipfs/unpinTeamImage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ teamId, accessToken, image }),
    })
    const data = await res.json()
    return data
  } catch (error) {
    console.error('Error unpinning team image:', error)
    return Promise.reject(error)
  }
}
