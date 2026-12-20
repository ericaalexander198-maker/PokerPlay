import cookieParser from 'cookie-parser'
import express from 'express'
import { claimDailyChips, createSession, publicUser, todayStamp, upsertUser, userFromSession } from './accounts'
import { randomId } from './crypto'
import { sql } from './db'
import {
  appOrigin,
  consumeOauthState,
  createOauthState,
  exchangeGoogle,
  exchangeX,
  googleAuthUrl,
  googleConfigured,
  xAuthUrl,
  xConfigured,
} from './oauth'
import {
  actOnTable,
  createTable,
  dealHand,
  getTable,
  inviteHandle,
  invitesForUser,
  joinTable,
  viewTable,
} from './tables'
import type { PlayerAction } from '../src/game/tableEngine'

const isProd = process.env.NODE_ENV === 'production'
const allowDevLogin = !isProd || process.env.ALLOW_DEV_LOGIN === '1'

export const app = express()
app.set('trust proxy', 1)
app.use(express.json({ limit: '32kb' }))
app.use(cookieParser())

function setSessionCookie(res: express.Response, sessionId: string) {
  res.cookie('pp_session', sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 1000 * 60 * 60 * 24 * 30,
    path: '/',
  })
}

async function requireUser(req: express.Request, res: express.Response) {
  const user = await userFromSession(req.cookies?.pp_session as string | undefined)
  if (!user) {
    res.status(401).json({ error: 'Sign in to continue.' })
    return null
  }
  return user
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/config', (_req, res) => {
  res.json({
    google: googleConfigured(),
    x: xConfigured(),
    devLogin: allowDevLogin,
  })
})

app.get('/api/me', async (req, res) => {
  const user = await userFromSession(req.cookies?.pp_session as string | undefined)
  if (!user) {
    res.json({ user: null })
    return
  }
  const invites = await invitesForUser(user)
  res.json({ user: publicUser(user), invites })
})

app.get('/api/auth/google', async (req, res) => {
  if (!googleConfigured()) {
    res.status(503).json({ error: 'Google login is not configured yet.' })
    return
  }
  const state = await createOauthState('google')
  res.redirect(googleAuthUrl(appOrigin(req), state))
})

app.get('/api/auth/google/callback', async (req, res) => {
  try {
    const code = String(req.query.code ?? '')
    const state = String(req.query.state ?? '')
    const verifier = await consumeOauthState(state, 'google')
    if (!code || verifier === null) throw new Error('Google login state is invalid.')
    const profile = await exchangeGoogle(appOrigin(req), code)
    const user = await upsertUser({
      provider: 'google',
      providerId: profile.providerId,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
    })
    setSessionCookie(res, await createSession(user.id))
    res.redirect('/')
  } catch (error) {
    res.redirect(`/?authError=${encodeURIComponent(error instanceof Error ? error.message : 'Google login failed')}`)
  }
})

app.get('/api/auth/x', async (req, res) => {
  if (!xConfigured()) {
    res.status(503).json({ error: 'X login is not configured yet.' })
    return
  }
  const verifier = randomId(32)
  const state = await createOauthState('x', verifier)
  res.redirect(xAuthUrl(appOrigin(req), state, verifier))
})

app.get('/api/auth/x/callback', async (req, res) => {
  try {
    const code = String(req.query.code ?? '')
    const state = String(req.query.state ?? '')
    const verifier = await consumeOauthState(state, 'x')
    if (!code || !verifier) throw new Error('X login state is invalid.')
    const profile = await exchangeX(appOrigin(req), code, verifier)
    const user = await upsertUser({
      provider: 'x',
      providerId: profile.providerId,
      name: profile.name,
      handle: profile.handle,
      avatarUrl: profile.avatarUrl,
    })
    setSessionCookie(res, await createSession(user.id))
    res.redirect('/')
  } catch (error) {
    res.redirect(`/?authError=${encodeURIComponent(error instanceof Error ? error.message : 'X login failed')}`)
  }
})

app.post('/api/auth/dev', async (req, res) => {
  if (!allowDevLogin) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const name = String(req.body?.name ?? '').trim() || 'Local player'
  const handle = String(req.body?.handle ?? '').replace(/^@/, '').trim().toLowerCase() || null
  const user = await upsertUser({
    provider: 'dev',
    providerId: `${name}:${handle ?? 'none'}`,
    name,
    handle,
  })
  setSessionCookie(res, await createSession(user.id))
  res.json({ user: publicUser(user) })
})

app.post('/api/auth/logout', async (req, res) => {
  const sessionId = req.cookies?.pp_session as string | undefined
  if (sessionId) await sql('delete from sessions where id = $1', [sessionId])
  res.clearCookie('pp_session', { path: '/' })
  res.json({ ok: true })
})

app.post('/api/chips/claim', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  try {
    const updated = await claimDailyChips(user)
    res.json({ user: publicUser(updated) })
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not claim chips.' })
  }
})

app.post('/api/wallet/connect', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  const address = String(req.body?.address ?? '')
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    res.status(400).json({ error: 'Invalid wallet address.' })
    return
  }
  await sql('update users set connected_wallet = $1 where id = $2', [address, user.id])
  const updated = await userFromSession(req.cookies?.pp_session as string | undefined)
  res.json({ user: updated ? publicUser(updated) : null })
})

app.post('/api/tables', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  const table = await createTable(user)
  res.json(table)
})

app.post('/api/tables/join', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  try {
    const row = await joinTable(user, String(req.body?.code ?? ''))
    res.json(viewTable(row, user.id))
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not join table.' })
  }
})

app.get('/api/tables/:id', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  const row = await getTable(req.params.id)
  if (!row) {
    res.status(404).json({ error: 'Table not found.' })
    return
  }
  res.json(viewTable(row, user.id))
})

app.post('/api/tables/:id/deal', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  try {
    await dealHand(user, req.params.id)
    const row = await getTable(req.params.id)
    if (!row) throw new Error('Table not found.')
    res.json(viewTable(row, user.id))
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not deal.' })
  }
})

app.post('/api/tables/:id/action', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  try {
    const action = String(req.body?.action ?? '') as PlayerAction
    const raiseTo = req.body?.raiseTo === undefined ? undefined : Number(req.body.raiseTo)
    await actOnTable(user, req.params.id, action, raiseTo)
    const row = await getTable(req.params.id)
    if (!row) throw new Error('Table not found.')
    res.json(viewTable(row, user.id))
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Action failed.' })
  }
})

app.post('/api/tables/:id/invite', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  try {
    const invite = await inviteHandle(user, req.params.id, String(req.body?.handle ?? ''))
    const origin = appOrigin(req)
    const url = `${origin}/?invite=${invite.code}`
    const text = `Join my Poker Play table. Invite code ${invite.code} ${url}`
    res.json({
      ...invite,
      url,
      xIntent: `https://x.com/intent/post?text=${encodeURIComponent(text)}`,
      xDm: `https://x.com/messages/compose?text=${encodeURIComponent(`@${invite.handle} ${text}`)}`,
    })
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not create invite.' })
  }
})

app.get('/api/time', (_req, res) => {
  res.json({ today: todayStamp() })
})
