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
  street: 'preflop' | 'flop' | 'turn' | 'river'
  pot: number
  currentBet: number
  minRaise: number
  toAct: string | null
  dealerIndex: number
  winners: string[]
  message: string
  handNumber: number
  turnStartedAt: number | null
  community: Array<{ id: string; rank: number; suit: string }>
  log: Array<{ id: string; text: string; at: number }>
  messages: Array<{ id: string; userId: string; name: string; text: string; at: number }>
  players: Array<{
    userId: string
    name: string
    handle: string | null
    stack: number
    cards: Array<{ id: string; rank: number; suit: string }>
    folded: boolean
    bet: number
    committed: number
    acted: boolean
    lastAction: string | null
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
  me: () => request<{ user: PublicUser | null; invites?: Array<{ code: string; invited_handle: string }> }>('/api/me'),
  handleLogin: (handle: string) =>
    request<{ user: PublicUser }>('/api/auth/handle', { method: 'POST', body: JSON.stringify({ handle }) }),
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
  chat: (id: string, text: string) =>
    request<TableView>(`/api/tables/${id}/chat`, { method: 'POST', body: JSON.stringify({ text }) }),
  invite: (id: string, handle: string) =>
    request<{ code: string; handle: string; url: string; xIntent: string; xDm: string }>(`/api/tables/${id}/invite`, {
      method: 'POST',
      body: JSON.stringify({ handle }),
    }),
}
