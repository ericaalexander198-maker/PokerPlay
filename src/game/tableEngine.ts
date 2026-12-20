import { createDeck, cryptoRandom, shuffleDeck } from './cards'
import { compareHands, evaluateHand } from './evaluate'
import type { Card } from './types'

export const TABLE_ANTE = 10
export const TABLE_MIN_RAISE = 10
export const TABLE_MAX_SEATS = 6
export const STARTING_CHIPS = 2500
export const DAILY_CHIPS = 1000

export type TableStatus = 'waiting' | 'betting' | 'showdown'

export type SeatPlayer = {
  userId: string
  name: string
  handle: string | null
  stack: number
  cards: Card[]
  folded: boolean
  bet: number
  acted: boolean
}

export type TableState = {
  status: TableStatus
  pot: number
  currentBet: number
  toAct: string | null
  dealerIndex: number
  players: SeatPlayer[]
  deck: Card[]
  winners: string[]
  message: string
  handNumber: number
}

export type PlayerAction = 'fold' | 'check' | 'call' | 'raise'

export function createWaitingTable(players: SeatPlayer[]): TableState {
  return {
    status: 'waiting',
    pot: 0,
    currentBet: 0,
    toAct: null,
    dealerIndex: 0,
    players,
    deck: [],
    winners: [],
    message: players.length < 2 ? 'Waiting for another player' : 'Host can deal the next hand',
    handNumber: 0,
  }
}

export function startHand(state: TableState, random: () => number = cryptoRandom): TableState {
  const eligible = state.players.filter((player) => player.stack >= TABLE_ANTE)
  if (eligible.length < 2) {
    throw new Error('Need at least two players with enough chips to deal.')
  }

  const players: SeatPlayer[] = state.players.map((player) => {
    if (player.stack < TABLE_ANTE) {
      return { ...player, cards: [], folded: true, bet: 0, acted: true }
    }
    return {
      ...player,
      stack: player.stack - TABLE_ANTE,
      cards: [],
      folded: false,
      bet: TABLE_ANTE,
      acted: false,
    }
  })

  const deck = shuffleDeck(createDeck(), random)
  let cursor = 0
  for (const player of players) {
    if (player.folded) continue
    const first = deck[cursor]
    const second = deck[cursor + 1]
    if (!first || !second) throw new Error('Deck ran out while dealing.')
    player.cards = [first, second]
    cursor += 2
  }

  const dealerIndex = state.handNumber === 0 ? 0 : (state.dealerIndex + 1) % players.length
  const next: TableState = {
    status: 'betting',
    pot: players.reduce((sum, player) => sum + player.bet, 0),
    currentBet: TABLE_ANTE,
    toAct: null,
    dealerIndex,
    players,
    deck: deck.slice(cursor),
    winners: [],
    message: 'Hand dealt',
    handNumber: state.handNumber + 1,
  }
  next.toAct = nextActiveUserId(next, dealerIndex)
  next.message = `${playerName(next, next.toAct)} to act`
  return next
}

export function applyAction(state: TableState, userId: string, action: PlayerAction, raiseTo?: number): TableState {
  if (state.status !== 'betting') throw new Error('No betting round is open.')
  if (state.toAct !== userId) throw new Error('It is not your turn.')

  const players = state.players.map((player) => ({ ...player, cards: [...player.cards] }))
  const actor = players.find((player) => player.userId === userId)
  if (!actor || actor.folded) throw new Error('You are not in this hand.')

  if (action === 'fold') {
    actor.folded = true
    actor.acted = true
  } else if (action === 'check') {
    if (actor.bet !== state.currentBet) throw new Error('You must call or fold.')
    actor.acted = true
  } else if (action === 'call') {
    const need = state.currentBet - actor.bet
    if (need <= 0) throw new Error('Nothing to call.')
    const paid = Math.min(need, actor.stack)
    actor.stack -= paid
    actor.bet += paid
    actor.acted = true
  } else if (action === 'raise') {
    const target = raiseTo ?? state.currentBet + TABLE_MIN_RAISE
    if (target < state.currentBet + TABLE_MIN_RAISE && actor.stack + actor.bet > state.currentBet) {
      throw new Error(`Minimum raise is ${TABLE_MIN_RAISE}.`)
    }
    const need = target - actor.bet
    if (need <= 0) throw new Error('Raise must increase the bet.')
    const paid = Math.min(need, actor.stack)
    actor.stack -= paid
    actor.bet += paid
    actor.acted = true
    const nextBet = Math.max(state.currentBet, actor.bet)
    for (const player of players) {
      if (player.userId !== actor.userId && !player.folded) player.acted = false
    }
    return finishAction({ ...state, players, currentBet: nextBet, pot: potOf(players) }, userId)
  } else {
    throw new Error('Unknown action.')
  }

  return finishAction({ ...state, players, pot: potOf(players) }, userId)
}

export function publicTableView(state: TableState, viewerId: string | null, revealAll: boolean) {
  return {
    ...state,
    deck: [],
    players: state.players.map((player) => ({
      ...player,
      cards: revealAll || player.userId === viewerId || state.status === 'showdown' ? player.cards : [],
      hidden: !(revealAll || player.userId === viewerId || state.status === 'showdown'),
    })),
  }
}

function finishAction(state: TableState, actorId: string): TableState {
  const live = state.players.filter((player) => !player.folded)
  if (live.length === 1) {
    return settle(state, live.map((player) => player.userId), `${live[0]?.name ?? 'Player'} wins the pot`)
  }

  const matched = live.every((player) => player.acted && (player.bet === state.currentBet || player.stack === 0))
  if (matched) {
    return settleShowdown(state)
  }

  const actorIndex = state.players.findIndex((player) => player.userId === actorId)
  const toAct = nextActiveUserId(state, actorIndex)
  return {
    ...state,
    toAct,
    message: `${playerName(state, toAct)} to act`,
  }
}

function settleShowdown(state: TableState): TableState {
  const live = state.players.filter((player) => !player.folded && player.cards.length === 2)
  let best = live[0]
  if (!best) return settle(state, [], 'Hand ended')
  let winners = [best.userId]
  for (const player of live.slice(1)) {
    const result = compareHands(evaluateHand(player.cards), evaluateHand(best.cards))
    if (result === 'win') {
      best = player
      winners = [player.userId]
    } else if (result === 'push') {
      winners.push(player.userId)
    }
  }
  const labels = winners.map((id) => playerName(state, id)).join(', ')
  return settle(state, winners, winners.length > 1 ? `Split pot: ${labels}` : `${labels} wins with ${evaluateHand(best.cards).label}`)
}

function settle(state: TableState, winners: string[], message: string): TableState {
  const players = state.players.map((player) => ({ ...player, cards: [...player.cards], bet: 0 }))
  if (winners.length > 0) {
    const share = Math.floor(state.pot / winners.length)
    let remainder = state.pot - share * winners.length
    for (const winnerId of winners) {
      const winner = players.find((player) => player.userId === winnerId)
      if (!winner) continue
      winner.stack += share + (remainder > 0 ? 1 : 0)
      if (remainder > 0) remainder -= 1
    }
  }
  return {
    ...state,
    status: 'showdown',
    toAct: null,
    players,
    winners,
    message,
    pot: 0,
  }
}

function nextActiveUserId(state: TableState, fromIndex: number): string | null {
  const count = state.players.length
  for (let step = 1; step <= count; step += 1) {
    const player = state.players[(fromIndex + step) % count]
    if (player && !player.folded && (player.stack > 0 || player.bet < state.currentBet || !player.acted)) {
      if (!player.folded) return player.userId
    }
  }
  return state.players.find((player) => !player.folded)?.userId ?? null
}

function potOf(players: SeatPlayer[]): number {
  return players.reduce((sum, player) => sum + player.bet, 0)
}

function playerName(state: TableState, userId: string | null): string {
  return state.players.find((player) => player.userId === userId)?.name ?? 'Player'
}

export function canCheck(state: TableState, userId: string): boolean {
  const player = state.players.find((seat) => seat.userId === userId)
  return Boolean(player && player.bet === state.currentBet)
}

export function callAmount(state: TableState, userId: string): number {
  const player = state.players.find((seat) => seat.userId === userId)
  if (!player) return 0
  return Math.max(0, Math.min(player.stack, state.currentBet - player.bet))
}
