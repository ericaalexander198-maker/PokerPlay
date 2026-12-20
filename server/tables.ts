import { createWaitingTable, publicTableView, startHand, applyAction, TABLE_MAX_SEATS, type PlayerAction, type SeatPlayer, type TableState } from '../src/game/tableEngine'
import type { UserRow } from './accounts'
import { getUser } from './accounts'
import { inviteCode, randomId } from './crypto'
import { sql } from './db'

type TableRow = {
  id: string
  code: string
  host_id: string
  state_json: string
}

function parseState(row: TableRow): TableState {
  return JSON.parse(row.state_json) as TableState
}

async function saveState(id: string, state: TableState): Promise<void> {
  await sql('update tables set state_json = $1, updated_at = now() where id = $2', [JSON.stringify(state), id])
}

async function syncStacks(state: TableState): Promise<void> {
  for (const player of state.players) {
    await sql('update users set chips = $1 where id = $2', [player.stack, player.userId])
  }
}

export async function createTable(user: UserRow): Promise<{ id: string; code: string }> {
  const id = randomId()
  const code = inviteCode()
  const player: SeatPlayer = {
    userId: user.id,
    name: user.name,
    handle: user.handle,
    stack: user.chips,
    cards: [],
    folded: false,
    bet: 0,
    acted: false,
  }
  const state = createWaitingTable([player])
  await sql('insert into tables (id, code, host_id, state_json) values ($1, $2, $3, $4)', [
    id,
    code,
    user.id,
    JSON.stringify(state),
  ])
  return { id, code }
}

export async function getTableByCode(code: string): Promise<TableRow | null> {
  const rows = await sql<TableRow>('select * from tables where code = $1', [code.toUpperCase()])
  return rows[0] ?? null
}

export async function getTable(id: string): Promise<TableRow | null> {
  const rows = await sql<TableRow>('select * from tables where id = $1', [id])
  return rows[0] ?? null
}

export async function joinTable(user: UserRow, code: string): Promise<TableRow> {
  const row = await getTableByCode(code)
  if (!row) throw new Error('No table found for that invite code.')
  const state = parseState(row)
  if (state.players.some((player) => player.userId === user.id)) return row
  if (state.status !== 'waiting' && state.status !== 'showdown') {
    throw new Error('Wait for the current hand to finish before sitting down.')
  }
  if (state.players.length >= TABLE_MAX_SEATS) throw new Error('This table is full.')
  const fresh = await getUser(user.id)
  state.players.push({
    userId: user.id,
    name: user.name,
    handle: user.handle,
    stack: fresh?.chips ?? user.chips,
    cards: [],
    folded: false,
    bet: 0,
    acted: false,
  })
  state.message = state.players.length < 2 ? 'Waiting for another player' : 'Host can deal the next hand'
  await saveState(row.id, state)
  return (await getTable(row.id)) ?? row
}

export async function dealHand(user: UserRow, tableId: string): Promise<TableState> {
  const row = await getTable(tableId)
  if (!row) throw new Error('Table not found.')
  if (row.host_id !== user.id) throw new Error('Only the host can deal.')
  const current = parseState(row)
  if (current.status === 'betting') throw new Error('A hand is already in progress.')
  for (const player of current.players) {
    const fresh = await getUser(player.userId)
    if (fresh) player.stack = fresh.chips
  }
  const next = startHand({ ...current, status: current.status === 'showdown' ? 'waiting' : current.status })
  await saveState(tableId, next)
  await syncStacks(next)
  return next
}

export async function actOnTable(user: UserRow, tableId: string, action: PlayerAction, raiseTo?: number): Promise<TableState> {
  const row = await getTable(tableId)
  if (!row) throw new Error('Table not found.')
  const next = applyAction(parseState(row), user.id, action, raiseTo)
  await saveState(tableId, next)
  if (next.status === 'showdown') await syncStacks(next)
  return next
}

export async function inviteHandle(user: UserRow, tableId: string, handle: string): Promise<{ code: string; handle: string }> {
  const row = await getTable(tableId)
  if (!row) throw new Error('Table not found.')
  if (!row.host_id || !parseState(row).players.some((player) => player.userId === user.id)) {
    throw new Error('Join the table before inviting someone.')
  }
  const clean = handle.replace(/^@/, '').trim().toLowerCase()
  if (!/^[a-z0-9_]{1,15}$/.test(clean)) throw new Error('Enter a valid X handle.')
  await sql('insert into invites (id, table_id, code, invited_handle, created_by) values ($1, $2, $3, $4, $5)', [
    randomId(),
    row.id,
    row.code,
    clean,
    user.id,
  ])
  return { code: row.code, handle: clean }
}

export async function invitesForUser(user: UserRow) {
  if (!user.handle) return []
  return sql<{ code: string; invited_handle: string; created_at: string }>(
    'select code, invited_handle, created_at from invites where invited_handle = $1 order by created_at desc limit 10',
    [user.handle.toLowerCase()],
  )
}

export function viewTable(row: TableRow, viewerId: string) {
  const state = parseState(row)
  return {
    id: row.id,
    code: row.code,
    hostId: row.host_id,
    ...publicTableView(state, viewerId, state.status === 'showdown'),
  }
}
