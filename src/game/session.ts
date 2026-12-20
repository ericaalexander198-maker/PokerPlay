import { compareHands, evaluateHand } from './evaluate'
import { applyReturn, applyStake, canDoubleDown, settleRound, type Settlement } from './payouts'
import type { Card, HandValue, HistoryEntry, RoundOutcome } from './types'
import { HISTORY_LIMIT } from './types'

export type DealtRound = {
  playerCards: [Card, Card]
  dealerCards: [Card, Card]
  remaining: Card[]
}

export function dealRound(deck: Card[]): DealtRound {
  if (deck.length < 4) {
    throw new Error('A round needs at least four cards.')
  }
  const playerFirst = deck[0]
  const dealerFirst = deck[1]
  const playerSecond = deck[2]
  const dealerSecond = deck[3]
  if (!playerFirst || !dealerFirst || !playerSecond || !dealerSecond) {
    throw new Error('Failed to deal a complete round.')
  }
  return {
    playerCards: [playerFirst, playerSecond],
    dealerCards: [dealerFirst, dealerSecond],
    remaining: deck.slice(4),
  }
}

export type ResolvedShowdown = {
  playerHand: HandValue
  dealerHand: HandValue
  outcome: RoundOutcome
  settlement: Settlement
  nextBalance: number
}

export function resolveShowdown(params: {
  balanceAfterStake: number
  stake: number
  playerCards: [Card, Card]
  dealerCards: [Card, Card]
}): ResolvedShowdown {
  const playerHand = evaluateHand(params.playerCards)
  const dealerHand = evaluateHand(params.dealerCards)
  const outcome = compareHands(playerHand, dealerHand)
  const settlement = settleRound({
    stake: params.stake,
    outcome,
    playerHand,
  })
  return {
    playerHand,
    dealerHand,
    outcome,
    settlement,
    nextBalance: applyReturn(params.balanceAfterStake, settlement.returned),
  }
}

export function resolveFold(params: {
  balanceAfterStake: number
  stake: number
  playerCards: [Card, Card]
}): ResolvedShowdown {
  const playerHand = evaluateHand(params.playerCards)
  const settlement = settleRound({
    stake: params.stake,
    outcome: 'fold',
    playerHand,
  })
  return {
    playerHand,
    dealerHand: playerHand,
    outcome: 'fold',
    settlement,
    nextBalance: applyReturn(params.balanceAfterStake, settlement.returned),
  }
}

export function placeStake(balance: number, stake: number): { balance: number; pot: number } {
  return { balance: applyStake(balance, stake), pot: stake }
}

export function doubleStake(params: {
  balance: number
  stake: number
}): { balance: number; stake: number; pot: number } {
  if (!canDoubleDown(params.balance, params.stake)) {
    throw new Error('Cannot double down with the current balance.')
  }
  const nextStake = params.stake * 2
  return {
    balance: applyStake(params.balance, params.stake),
    stake: nextStake,
    pot: nextStake,
  }
}

export function pushHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...history].slice(0, HISTORY_LIMIT)
}

export function applyOutcomeStats(
  stats: {
    handsPlayed: number
    wins: number
    losses: number
    pushes: number
    folds: number
    winStreak: number
    bestStreak: number
  },
  outcome: RoundOutcome,
): typeof stats {
  const handsPlayed = stats.handsPlayed + 1
  if (outcome === 'win') {
    const winStreak = stats.winStreak + 1
    return {
      ...stats,
      handsPlayed,
      wins: stats.wins + 1,
      winStreak,
      bestStreak: Math.max(stats.bestStreak, winStreak),
    }
  }
  if (outcome === 'push') {
    return { ...stats, handsPlayed, pushes: stats.pushes + 1, winStreak: 0 }
  }
  if (outcome === 'fold') {
    return {
      ...stats,
      handsPlayed,
      folds: stats.folds + 1,
      losses: stats.losses + 1,
      winStreak: 0,
    }
  }
  return {
    ...stats,
    handsPlayed,
    losses: stats.losses + 1,
    winStreak: 0,
  }
}
