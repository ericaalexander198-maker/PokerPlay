export type PublicUser = {
  id: string
  name: string
  handle: string | null
  avatarUrl: string | null
  chips: number
  lastClaimDate: string | null
  canClaimDaily: boolean
  walletAddress: string | null
  connectedWallet: string | null
  provider: string
}

export type TableView = {
  id: string
  code: string
  hostId: string
  status: 'waiting' | 'betting' | 'showdown'
  pot: number
  currentBet: number
  toAct: string | null
  dealerIndex: number
  winners: string[]
  message: string
  handNumber: number
  players: Array<{
    userId: string
    name: string
    handle: string | null
    stack: number
    cards: Array<{ id: string; rank: number; suit: string }>
    folded: boolean
    bet: number
    acted: boolean
    hidden?: boolean
  }>
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
  const data = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) {
    throw new Error(data.error || 'Request failed')
  }
  return data
}

export const api = {
  config: () => request<{ google: boolean; x: boolean; devLogin: boolean }>('/api/config'),
  me: () => request<{ user: PublicUser | null; invites?: Array<{ code: string; invited_handle: string }> }>('/api/me'),
  devLogin: (name: string, handle: string) =>
    request<{ user: PublicUser }>('/api/auth/dev', { method: 'POST', body: JSON.stringify({ name, handle }) }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  claim: () => request<{ user: PublicUser }>('/api/chips/claim', { method: 'POST' }),
  connectWallet: (address: string) =>
    request<{ user: PublicUser }>('/api/wallet/connect', { method: 'POST', body: JSON.stringify({ address }) }),
  createTable: () => request<{ id: string; code: string }>('/api/tables', { method: 'POST' }),
  joinTable: (code: string) => request<TableView>('/api/tables/join', { method: 'POST', body: JSON.stringify({ code }) }),
  getTable: (id: string) => request<TableView>(`/api/tables/${id}`),
  deal: (id: string) => request<TableView>(`/api/tables/${id}/deal`, { method: 'POST' }),
  act: (id: string, action: string, raiseTo?: number) =>
    request<TableView>(`/api/tables/${id}/action`, { method: 'POST', body: JSON.stringify({ action, raiseTo }) }),
  invite: (id: string, handle: string) =>
    request<{ code: string; handle: string; url: string; xIntent: string; xDm: string }>(`/api/tables/${id}/invite`, {
      method: 'POST',
      body: JSON.stringify({ handle }),
    }),
}
