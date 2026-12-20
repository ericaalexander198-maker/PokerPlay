import {
  addChatMessage,
  applyAction,
  applyTimeout,
  createWaitingTable,
  maybeStartNextHand,
  publicTableView,
  TABLE_MAX_SEATS,
  type PlayerAction,
  type SeatPlayer,
  type TableState,
} from '../src/game/tableEngine'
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
  const state = JSON.parse(row.state_json) as TableState
  state.community ??= []
  state.log ??= []
  state.messages ??= []
  state.street ??= 'preflop'
  state.minRaise ??= 10
  state.turnStartedAt ??= null
  state.nextHandAt ??= null
  state.players = state.players.map((player) => ({
    ...player,
    committed: player.committed ?? 0,
    lastAction: player.lastAction ?? null,
  }))
  return state
}

async function saveState(id: string, state: TableState): Promise<void> {
  await sql('update tables set state_json = $1, updated_at = now() where id = $2', [JSON.stringify(state), id])
}

async function syncStacks(state: TableState): Promise<void> {
  for (const player of state.players) {
    await sql('update users set chips = $1 where id = $2', [player.stack, player.userId])
  }
}

async function refreshStacks(state: TableState): Promise<void> {
  if (state.status === 'betting') return
  for (const player of state.players) {
    const fresh = await getUser(player.userId)
    if (fresh) player.stack = fresh.chips
  }
}

async function persistProgress(row: TableRow, state: TableState): Promise<TableState> {
  let next = applyTimeout(state)
  if (next.status === 'showdown' || next.status === 'waiting') {
    await refreshStacks(next)
    next = maybeStartNextHand(next)
  }
  if (JSON.stringify(next) !== JSON.stringify(state)) {
    await saveState(row.id, next)
    if (next.status !== 'betting') await syncStacks(next)
  }
  return next
}

export async function createTable(user: UserRow): Promise<{ id: string; code: string }> {
  const id = randomId()
  const code = inviteCode()
  const player: SeatPlayer = {
    userId: user.id,
    name: user.handle ? user.handle : user.name,
    handle: user.handle,
    stack: user.chips,
    cards: [],
    folded: false,
    bet: 0,
    committed: 0,
    acted: false,
    lastAction: null,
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
  let state = parseState(row)
  if (state.players.some((player) => player.userId === user.id)) {
    await persistProgress(row, state)
    return (await getTable(row.id)) ?? row
  }
  if (state.status === 'betting') {
    throw new Error('Wait for the current hand to finish before sitting down.')
  }
  if (state.players.length >= TABLE_MAX_SEATS) throw new Error('This table is full.')
  const fresh = await getUser(user.id)
  state.players.push({
    userId: user.id,
    name: user.handle ? user.handle : user.name,
    handle: user.handle,
    stack: fresh?.chips ?? user.chips,
    cards: [],
    folded: false,
    bet: 0,
    committed: 0,
    acted: false,
    lastAction: null,
  })
  state.message = state.players.length < 2 ? 'Waiting for another player' : 'Starting next hand'
  await refreshStacks(state)
  state = maybeStartNextHand(state)
  await saveState(row.id, state)
  if (state.status !== 'betting') await syncStacks(state)
  return (await getTable(row.id)) ?? row
}

export async function loadTableForViewer(tableId: string): Promise<TableRow> {
  const row = await getTable(tableId)
  if (!row) throw new Error('Table not found.')
  await persistProgress(row, parseState(row))
  return (await getTable(tableId)) ?? row
}

export async function dealHand(user: UserRow, tableId: string): Promise<TableState> {
  const row = await loadTableForViewer(tableId)
  if (row.host_id !== user.id) throw new Error('Only the host can deal.')
  let state = parseState(row)
  if (state.status === 'betting') throw new Error('A hand is already in progress.')
  await refreshStacks(state)
  state = maybeStartNextHand({ ...state, nextHandAt: null, status: state.status === 'showdown' ? 'waiting' : state.status })
  await saveState(tableId, state)
  await syncStacks(state)
  return state
}

export async function actOnTable(user: UserRow, tableId: string, action: PlayerAction, raiseTo?: number): Promise<TableState> {
  const row = await loadTableForViewer(tableId)
  const next = applyAction(parseState(row), user.id, action, raiseTo)
  await saveState(tableId, next)
  if (next.status === 'showdown') await syncStacks(next)
  return next
}

export async function chatOnTable(user: UserRow, tableId: string, text: string): Promise<TableState> {
  const row = await loadTableForViewer(tableId)
  const state = parseState(row)
  if (!state.players.some((player) => player.userId === user.id)) throw new Error('Join the table before chatting.')
  const next = addChatMessage(state, user.id, user.handle ?? user.name, text)
  await saveState(tableId, next)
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
