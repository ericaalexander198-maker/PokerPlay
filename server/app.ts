import cookieParser from 'cookie-parser'
import express from 'express'
import {
  claimDailyChips,
  createSession,
  getUserByHandle,
  publicUser,
  todayStamp,
  upsertUser,
  userFromSession,
} from './accounts'
import { sql } from './db'
import { recordHandle } from './handles'
import { isValidHandle, normalizeHandle } from '../src/game/handles'
import { appOrigin } from './origin'
import {
  actOnTable,
  chatOnTable,
  createTable,
  dealHand,
  getTable,
  inviteHandle,
  invitesForUser,
  joinTable,
  loadTableForViewer,
  viewTable,
} from './tables'
import type { PlayerAction } from '../src/game/tableEngine'

const isProd = process.env.NODE_ENV === 'production'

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

app.get('/api/me', async (req, res) => {
  const user = await userFromSession(req.cookies?.pp_session as string | undefined)
  if (!user) {
    res.json({ user: null })
    return
  }
  const invites = await invitesForUser(user)
  res.json({ user: publicUser(user), invites })
})

app.post('/api/auth/handle', async (req, res) => {
  const handle = normalizeHandle(String(req.body?.handle ?? ''))
  if (!isValidHandle(handle)) {
    res.status(400).json({ error: 'Enter a valid X handle, like @yourname.' })
    return
  }
  try {
    const existing = await getUserByHandle(handle)
    const user =
      existing ??
      (await upsertUser({
        provider: 'handle',
        providerId: handle,
        name: `@${handle}`,
        handle,
      }))
    await recordHandle(handle, user.wallet_address).catch(() => undefined)
    setSessionCookie(res, await createSession(user.id))
    res.json({ user: publicUser(user) })
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not create account.' })
  }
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
  try {
    const row = await loadTableForViewer(req.params.id)
    res.json(viewTable(row, user.id))
  } catch (error) {
    res.status(404).json({ error: error instanceof Error ? error.message : 'Table not found.' })
  }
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

app.post('/api/tables/:id/chat', async (req, res) => {
  const user = await requireUser(req, res)
  if (!user) return
  try {
    await chatOnTable(user, req.params.id, String(req.body?.text ?? ''))
    const row = await loadTableForViewer(req.params.id)
    res.json(viewTable(row, user.id))
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not send chat.' })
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

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' })
})

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error)
  if (!res.headersSent) {
    res.status(500).json({ error: 'Something went wrong.' })
  }
})
