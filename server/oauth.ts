import type { Request } from 'express'
import { randomId, sha256 } from './crypto'
import { sql } from './db'

export function appOrigin(req: Request): string {
  const configured = process.env.APP_ORIGIN?.trim()
  if (configured) return configured.replace(/\/$/, '')
  const host = req.get('host') ?? '127.0.0.1:5173'
  const proto = req.get('x-forwarded-proto') ?? req.protocol
  return `${proto}://${host}`
}

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim())
}

export function xConfigured(): boolean {
  return Boolean(process.env.X_CLIENT_ID?.trim() && process.env.X_CLIENT_SECRET?.trim())
}

export async function createOauthState(provider: string, verifier?: string): Promise<string> {
  const id = randomId()
  await sql('insert into oauth_states (id, provider, verifier) values ($1, $2, $3)', [id, provider, verifier ?? null])
  return id
}

export async function consumeOauthState(id: string, provider: string): Promise<string | null> {
  const rows = await sql<{ verifier: string | null }>('select verifier from oauth_states where id = $1 and provider = $2', [
    id,
    provider,
  ])
  await sql('delete from oauth_states where id = $1', [id])
  return rows[0]?.verifier ?? (rows[0] ? '' : null)
}

export function googleAuthUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? '',
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

export function xAuthUrl(origin: string, state: string, verifier: string): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.X_CLIENT_ID ?? '',
    redirect_uri: `${origin}/api/auth/x/callback`,
    scope: 'tweet.read users.read offline.access',
    state,
    code_challenge: sha256(verifier),
    code_challenge_method: 'S256',
  })
  return `https://twitter.com/i/oauth2/authorize?${params.toString()}`
}

export async function exchangeGoogle(origin: string, code: string): Promise<{
  providerId: string
  name: string
  avatarUrl: string | null
}> {
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID ?? '',
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    redirect_uri: `${origin}/api/auth/google/callback`,
    grant_type: 'authorization_code',
  })
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  })
  if (!tokenRes.ok) throw new Error('Google token exchange failed.')
  const token = (await tokenRes.json()) as { access_token?: string }
  if (!token.access_token) throw new Error('Google did not return an access token.')
  const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { authorization: `Bearer ${token.access_token}` },
  })
  if (!profileRes.ok) throw new Error('Google profile lookup failed.')
  const profile = (await profileRes.json()) as { id?: string; name?: string; picture?: string }
  if (!profile.id) throw new Error('Google profile is missing an id.')
  return {
    providerId: profile.id,
    name: profile.name?.trim() || 'Google player',
    avatarUrl: profile.picture ?? null,
  }
}

export async function exchangeX(origin: string, code: string, verifier: string): Promise<{
  providerId: string
  name: string
  handle: string | null
  avatarUrl: string | null
}> {
  const basic = Buffer.from(`${process.env.X_CLIENT_ID ?? ''}:${process.env.X_CLIENT_SECRET ?? ''}`).toString('base64')
  const body = new URLSearchParams({
    code,
    grant_type: 'authorization_code',
    redirect_uri: `${origin}/api/auth/x/callback`,
    code_verifier: verifier,
  })
  const tokenRes = await fetch('https://api.x.com/2/oauth2/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: `Basic ${basic}`,
    },
    body,
  })
  if (!tokenRes.ok) throw new Error('X token exchange failed.')
  const token = (await tokenRes.json()) as { access_token?: string }
  if (!token.access_token) throw new Error('X did not return an access token.')
  const profileRes = await fetch('https://api.x.com/2/users/me?user.fields=profile_image_url,username,name', {
    headers: { authorization: `Bearer ${token.access_token}` },
  })
  if (!profileRes.ok) throw new Error('X profile lookup failed.')
  const profile = (await profileRes.json()) as { data?: { id?: string; name?: string; username?: string; profile_image_url?: string } }
  if (!profile.data?.id) throw new Error('X profile is missing an id.')
  return {
    providerId: profile.data.id,
    name: profile.data.name?.trim() || profile.data.username || 'X player',
    handle: profile.data.username ?? null,
    avatarUrl: profile.data.profile_image_url ?? null,
  }
}
