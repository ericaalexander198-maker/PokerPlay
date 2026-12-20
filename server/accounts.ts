import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { DAILY_CHIPS, STARTING_CHIPS } from '../src/game/tableEngine'
import { encryptSecret, randomId } from './crypto'
import { sql } from './db'

export type UserRow = {
  id: string
  provider: string
  provider_id: string
  name: string
  handle: string | null
  avatar_url: string | null
  chips: number
  last_claim_date: string | null
  wallet_address: string | null
  wallet_key_enc: string | null
  connected_wallet: string | null
}

export function todayStamp(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function sessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || 'poker-play-local-session-secret'
}

export async function upsertUser(input: {
  provider: string
  providerId: string
  name: string
  handle?: string | null
  avatarUrl?: string | null
}): Promise<UserRow> {
  const existing = await sql<UserRow>(
    'select * from users where provider = $1 and provider_id = $2',
    [input.provider, input.providerId],
  )
  if (existing[0]) {
    await sql('update users set name = $1, handle = $2, avatar_url = $3 where id = $4', [
      input.name,
      input.handle ?? existing[0].handle,
      input.avatarUrl ?? existing[0].avatar_url,
      existing[0].id,
    ])
    return (await getUser(existing[0].id)) ?? existing[0]
  }

  const id = randomId()
  const privateKey = generatePrivateKey()
  const account = privateKeyToAccount(privateKey)
  await sql(
    `insert into users (id, provider, provider_id, name, handle, avatar_url, chips, wallet_address, wallet_key_enc)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      input.provider,
      input.providerId,
      input.name,
      input.handle ?? null,
      input.avatarUrl ?? null,
      STARTING_CHIPS,
      account.address,
      encryptSecret(privateKey, sessionSecret()),
    ],
  )
  const created = await getUser(id)
  if (!created) throw new Error('Failed to create account.')
  return created
}

export async function getUser(id: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>('select * from users where id = $1', [id])
  return rows[0] ?? null
}

export async function getUserByHandle(handle: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>('select * from users where lower(handle) = $1 order by created_at asc limit 1', [handle])
  return rows[0] ?? null
}

export async function createSession(userId: string): Promise<string> {
  const id = randomId(24)
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
  await sql('insert into sessions (id, user_id, expires_at) values ($1, $2, $3)', [id, userId, expires.toISOString()])
  return id
}

export async function userFromSession(sessionId: string | undefined): Promise<UserRow | null> {
  if (!sessionId) return null
  const rows = await sql<{ user_id: string; expires_at: string }>(
    'select user_id, expires_at from sessions where id = $1',
    [sessionId],
  )
  const session = rows[0]
  if (!session) return null
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await sql('delete from sessions where id = $1', [sessionId])
    return null
  }
  return getUser(session.user_id)
}

export async function claimDailyChips(user: UserRow): Promise<UserRow> {
  const today = todayStamp()
  if (user.last_claim_date === today) {
    throw new Error('Daily chips already claimed today.')
  }
  await sql('update users set chips = chips + $1, last_claim_date = $2 where id = $3', [DAILY_CHIPS, today, user.id])
  const updated = await getUser(user.id)
  if (!updated) throw new Error('Account missing after claim.')
  return updated
}

export function publicUser(user: UserRow) {
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    avatarUrl: user.avatar_url,
    chips: user.chips,
    lastClaimDate: user.last_claim_date,
    canClaimDaily: user.last_claim_date !== todayStamp(),
    walletAddress: user.wallet_address,
    connectedWallet: user.connected_wallet,
    provider: user.provider,
  }
}
