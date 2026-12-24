import { getAccessToken } from '@privy-io/react-auth'

/** fetch with the Privy session attached, so the server can check who is asking. */
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const accessToken = await getAccessToken().catch(() => null)
  return fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  })
}
