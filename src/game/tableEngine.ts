import { createDeck, cryptoRandom, shuffleDeck } from './cards'
import { compareHoldem, evaluateHoldem } from './holdem'
import type { Card } from './types'

export const SMALL_BLIND = 5
export const BIG_BLIND = 10
export const TABLE_MIN_RAISE = BIG_BLIND
export const TABLE_MAX_SEATS = 9
export const STARTING_CHIPS = 2500
export const DAILY_CHIPS = 1000
export const TURN_MS = 20000
export const NEXT_HAND_MS = 4500

export type TableStatus = 'waiting' | 'betting' | 'showdown'
export type Street = 'preflop' | 'flop' | 'turn' | 'river'
export type PlayerAction = 'fold' | 'check' | 'call' | 'raise'

export type SeatPlayer = {
  userId: string
  name: string
  handle: string | null
  stack: number
  cards: Card[]
  folded: boolean
  bet: number
  committed: number
  acted: boolean
  lastAction: string | null
}

export type TableLogEntry = {
  id: string
  text: string
  at: number
}

export type TableChatMessage = {
  id: string
  userId: string
  name: string
  text: string
  at: number
}

export type TableState = {
  status: TableStatus
  street: Street
  pot: number
  currentBet: number
  minRaise: number
  toAct: string | null
  dealerIndex: number
  players: SeatPlayer[]
  community: Card[]
  deck: Card[]
  winners: string[]
  message: string
  handNumber: number
  turnStartedAt: number | null
  nextHandAt: number | null
  log: TableLogEntry[]
  messages: TableChatMessage[]
}

function clonePlayers(players: SeatPlayer[]): SeatPlayer[] {
  return players.map((player) => ({ ...player, cards: [...player.cards] }))
}

function cloneState(state: TableState): TableState {
  return {
    ...state,
    players: clonePlayers(state.players),
    community: [...state.community],
    deck: [...state.deck],
    winners: [...state.winners],
    log: [...state.log],
    messages: [...state.messages],
  }
}

function pushLog(state: TableState, text: string): void {
  state.log = [...state.log.slice(-79), { id: `${Date.now()}-${state.log.length}`, text, at: Date.now() }]
}

function playerName(state: TableState, userId: string | null): string {
  return state.players.find((player) => player.userId === userId)?.name ?? 'Player'
}

function livePlayers(state: TableState): SeatPlayer[] {
  return state.players.filter((player) => !player.folded && player.cards.length === 2)
}

function canAct(player: SeatPlayer): boolean {
  return !player.folded && player.stack > 0 && player.cards.length === 2
}

function nextIndex(state: TableState, fromIndex: number, predicate: (player: SeatPlayer) => boolean): number {
  const count = state.players.length
  for (let step = 1; step <= count; step += 1) {
    const index = (fromIndex + step) % count
    const player = state.players[index]
    if (player && predicate(player)) return index
  }
  return fromIndex
}

function postBlind(player: SeatPlayer, amount: number): number {
  const paid = Math.min(amount, player.stack)
  player.stack -= paid
  player.bet += paid
  player.committed += paid
  player.lastAction = paid < amount ? 'all-in' : null
  return paid
}

function draw(state: TableState): Card {
  const card = state.deck.shift()
  if (!card) throw new Error('Deck ran out while dealing.')
  return card
}

export function createWaitingTable(players: SeatPlayer[]): TableState {
  return {
    status: 'waiting',
    street: 'preflop',
    pot: 0,
    currentBet: 0,
    minRaise: BIG_BLIND,
    toAct: null,
    dealerIndex: 0,
    players: players.map((player) => ({
      ...player,
      cards: [],
      folded: false,
      bet: 0,
      committed: 0,
      acted: false,
      lastAction: null,
    })),
    community: [],
    deck: [],
    winners: [],
    message: players.length < 2 ? 'Waiting for another player' : 'Starting next hand',
    handNumber: 0,
    turnStartedAt: null,
    nextHandAt: null,
    log: [],
    messages: [],
  }
}

export function eligiblePlayers(state: TableState): SeatPlayer[] {
  return state.players.filter((player) => player.stack >= BIG_BLIND)
}

export function startHand(state: TableState, random: () => number = cryptoRandom): TableState {
  const next = cloneState(state)
  const ready = next.players.filter((player) => player.stack > 0)
  if (ready.length < 2) throw new Error('Need at least two players with chips to deal.')

  next.players = next.players.map((player) => ({
    ...player,
    cards: [],
    folded: player.stack <= 0,
    bet: 0,
    committed: 0,
    acted: player.stack <= 0,
    lastAction: null,
  }))
  next.deck = shuffleDeck(createDeck(), random)
  next.community = []
  next.winners = []
  next.pot = 0
  next.street = 'preflop'
  next.currentBet = 0
  next.minRaise = BIG_BLIND
  next.nextHandAt = null
  next.handNumber += 1
  next.dealerIndex = next.handNumber === 1
    ? next.players.findIndex((player) => player.stack > 0)
    : nextIndex(next, next.dealerIndex, (player) => player.stack > 0)

  const seated = next.players.filter((player) => !player.folded)
  const headsUp = seated.length === 2
  const sbIndex = headsUp ? next.dealerIndex : nextIndex(next, next.dealerIndex, (player) => !player.folded)
  const bbIndex = nextIndex(next, sbIndex, (player) => !player.folded)
  const sb = next.players[sbIndex]
  const bb = next.players[bbIndex]
  if (!sb || !bb) throw new Error('Could not post blinds.')
  postBlind(sb, SMALL_BLIND)
  postBlind(bb, BIG_BLIND)
  next.currentBet = Math.max(sb.bet, bb.bet)

  for (let round = 0; round < 2; round += 1) {
    let index = next.dealerIndex
    for (let step = 0; step < next.players.length; step += 1) {
      index = (index + 1) % next.players.length
      const player = next.players[index]
      if (!player || player.folded) continue
      player.cards.push(draw(next))
    }
  }

  const firstIndex = headsUp ? sbIndex : nextIndex(next, bbIndex, (player) => canAct(player))
  next.status = 'betting'
  next.toAct = next.players[firstIndex]?.userId ?? null
  next.turnStartedAt = Date.now()
  next.message = `${playerName(next, next.toAct)} to act`
  pushLog(next, `Hand #${next.handNumber} dealt. Blinds ${SMALL_BLIND}/${BIG_BLIND}.`)
  return next
}

function collectStreetBets(state: TableState): void {
  for (const player of state.players) {
    state.pot += player.bet
    player.bet = 0
    player.acted = !canAct(player)
  }
  state.currentBet = 0
  state.minRaise = BIG_BLIND
}

function dealStreet(state: TableState): void {
  draw(state)
  if (state.street === 'preflop') {
    state.community.push(draw(state), draw(state), draw(state))
    state.street = 'flop'
    pushLog(state, 'Flop dealt.')
  } else if (state.street === 'flop') {
    state.community.push(draw(state))
    state.street = 'turn'
    pushLog(state, 'Turn dealt.')
  } else if (state.street === 'turn') {
    state.community.push(draw(state))
    state.street = 'river'
    pushLog(state, 'River dealt.')
  }
}

function bettingComplete(state: TableState): boolean {
  const live = livePlayers(state)
  if (live.length <= 1) return true
  const actors = live.filter((player) => player.stack > 0)
  if (actors.length === 0) return true
  return live.every((player) => player.bet === state.currentBet || player.stack === 0) && actors.every((player) => player.acted)
}

function awardPots(state: TableState): void {
  const contributors = state.players.filter((player) => player.committed > 0)
  const levels = [...new Set(contributors.map((player) => player.committed))].sort((a, b) => a - b)
  let previous = 0
  const payouts = new Map<string, number>()

  for (const level of levels) {
    const slicePlayers = contributors.filter((player) => player.committed >= level)
    const amount = (level - previous) * slicePlayers.length
    previous = level
    if (amount <= 0) continue
    const eligible = slicePlayers.filter((player) => !player.folded && player.cards.length === 2)
    if (eligible.length === 0) continue
    let best = evaluateHoldem([...eligible[0]!.cards, ...state.community])
    let winners = [eligible[0]!]
    for (const player of eligible.slice(1)) {
      const value = evaluateHoldem([...player.cards, ...state.community])
      const compared = compareHoldem(value, best)
      if (compared > 0) {
        best = value
        winners = [player]
      } else if (compared === 0) {
        winners.push(player)
      }
    }
    const share = Math.floor(amount / winners.length)
    let remainder = amount - share * winners.length
    for (const winner of winners) {
      const extra = remainder > 0 ? 1 : 0
      if (remainder > 0) remainder -= 1
      winner.stack += share + extra
      payouts.set(winner.userId, (payouts.get(winner.userId) ?? 0) + share + extra)
    }
  }

  state.winners = [...payouts.keys()]
  const labels = state.winners.map((id) => playerName(state, id)).join(', ')
  if (state.winners.length === 1) {
    const winner = state.players.find((player) => player.userId === state.winners[0])
    const label = winner ? evaluateHoldem([...winner.cards, ...state.community]).label : ''
    state.message = `${labels} wins ${payouts.get(state.winners[0]!) ?? 0}${label ? ` with ${label}` : ''}`
  } else {
    state.message = `Split pot: ${labels}`
  }
  pushLog(state, state.message)
}

function finishHand(state: TableState, foldWin: boolean): TableState {
  collectStreetBets(state)
  if (foldWin) {
    const winner = livePlayers(state)[0]
    if (winner) {
      winner.stack += state.pot
      state.winners = [winner.userId]
      state.message = `${winner.name} wins ${state.pot}`
      pushLog(state, state.message)
    }
  } else {
    while (state.community.length < 5) dealStreet(state)
    awardPots(state)
  }
  state.status = 'showdown'
  state.toAct = null
  state.turnStartedAt = null
  state.nextHandAt = Date.now() + NEXT_HAND_MS
  state.pot = 0
  for (const player of state.players) player.bet = 0
  return state
}

function advanceIfNeeded(state: TableState): TableState {
  const live = livePlayers(state)
  if (live.length === 1) return finishHand(state, true)
  if (!bettingComplete(state)) {
    const from = state.players.findIndex((player) => player.userId === state.toAct)
    const next = nextIndex(state, from < 0 ? state.dealerIndex : from, (player) => canAct(player) && !(player.acted && player.bet === state.currentBet))
    const actor = state.players[next]
    state.toAct = actor?.userId ?? null
    state.turnStartedAt = Date.now()
    state.message = `${playerName(state, state.toAct)} to act`
    return state
  }

  collectStreetBets(state)
  const stillAble = livePlayers(state).filter((player) => player.stack > 0)
  if (state.street === 'river' || stillAble.length <= 1) return finishHand(state, false)
  dealStreet(state)
  const first = nextIndex(state, state.dealerIndex, (player) => canAct(player))
  state.toAct = state.players[first]?.userId ?? null
  state.turnStartedAt = Date.now()
  state.message = `${playerName(state, state.toAct)} to act`
  if (livePlayers(state).filter((player) => player.stack > 0).length <= 1) return advanceIfNeeded(state)
  return state
}

export function applyAction(state: TableState, userId: string, action: PlayerAction, raiseTo?: number): TableState {
  if (state.status !== 'betting') throw new Error('No betting round is open.')
  if (state.toAct !== userId) throw new Error('It is not your turn.')
  const next = cloneState(state)
  const actor = next.players.find((player) => player.userId === userId)
  if (!actor || actor.folded) throw new Error('You are not in this hand.')

  if (action === 'fold') {
    actor.folded = true
    actor.acted = true
    actor.lastAction = 'fold'
    pushLog(next, `${actor.name} folds`)
  } else if (action === 'check') {
    if (actor.bet !== next.currentBet) throw new Error('You must call or fold.')
    actor.acted = true
    actor.lastAction = 'check'
    pushLog(next, `${actor.name} checks`)
  } else if (action === 'call') {
    const need = next.currentBet - actor.bet
    if (need <= 0) throw new Error('Nothing to call.')
    const paid = Math.min(need, actor.stack)
    actor.stack -= paid
    actor.bet += paid
    actor.committed += paid
    actor.acted = true
    actor.lastAction = actor.stack === 0 ? 'all-in' : 'call'
    pushLog(next, `${actor.name} calls ${paid}`)
  } else if (action === 'raise') {
    const minTarget = next.currentBet === 0 ? BIG_BLIND : next.currentBet + next.minRaise
    const maxTarget = actor.bet + actor.stack
    const target = Math.min(maxTarget, Math.max(raiseTo ?? minTarget, Math.min(minTarget, maxTarget)))
    if (target <= actor.bet) throw new Error('Raise must increase the bet.')
    if (target < minTarget && target !== maxTarget) throw new Error(`Minimum raise is to ${minTarget}.`)
    const paid = target - actor.bet
    const raiseSize = target - next.currentBet
    actor.stack -= paid
    actor.bet = target
    actor.committed += paid
    actor.acted = true
    actor.lastAction = actor.stack === 0 ? 'all-in' : next.currentBet === 0 ? 'bet' : 'raise'
    if (target > next.currentBet) {
      next.minRaise = Math.max(BIG_BLIND, raiseSize)
      next.currentBet = target
      for (const player of next.players) {
        if (player.userId !== actor.userId && canAct(player)) player.acted = false
      }
    }
    pushLog(next, `${actor.name} ${actor.lastAction} ${target}`)
  } else {
    throw new Error('Unknown action.')
  }

  return advanceIfNeeded(next)
}

export function applyTimeout(state: TableState, now = Date.now()): TableState {
  if (state.status !== 'betting' || !state.toAct || !state.turnStartedAt) return state
  if (now - state.turnStartedAt < TURN_MS) return state
  const actor = state.players.find((player) => player.userId === state.toAct)
  if (!actor) return state
  return applyAction(state, actor.userId, actor.bet === state.currentBet ? 'check' : 'fold')
}

export function maybeStartNextHand(state: TableState, now = Date.now(), random: () => number = cryptoRandom): TableState {
  if (state.status === 'betting') return state
  if (state.status === 'showdown' && state.nextHandAt && now < state.nextHandAt) return state
  if (state.players.filter((player) => player.stack > 0).length < 2) {
    return { ...state, status: 'waiting', message: 'Waiting for another player', toAct: null }
  }
  return startHand(state, random)
}

export function addChatMessage(state: TableState, userId: string, name: string, text: string): TableState {
  const clean = text.trim().slice(0, 180)
  if (!clean) throw new Error('Type a chat message.')
  const next = cloneState(state)
  next.messages = [...next.messages.slice(-49), { id: `${Date.now()}-${next.messages.length}`, userId, name, text: clean, at: Date.now() }]
  return next
}

export function publicTableView(state: TableState, viewerId: string | null, revealAll: boolean) {
  const showCards = revealAll || state.status === 'showdown'
  return {
    ...state,
    deck: [],
    pot: state.pot + state.players.reduce((sum, player) => sum + player.bet, 0),
    players: state.players.map((player) => ({
      ...player,
      cards: showCards || player.userId === viewerId ? player.cards : [],
      hidden: !(showCards || player.userId === viewerId),
    })),
  }
}

export function canCheck(state: { currentBet: number; players: Array<{ userId: string; bet: number }> }, userId: string): boolean {
  const player = state.players.find((seat) => seat.userId === userId)
  return Boolean(player && player.bet === state.currentBet)
}

export function callAmount(
  state: { currentBet: number; players: Array<{ userId: string; bet: number; stack: number }> },
  userId: string,
): number {
  const player = state.players.find((seat) => seat.userId === userId)
  if (!player) return 0
  return Math.max(0, Math.min(player.stack, state.currentBet - player.bet))
}
