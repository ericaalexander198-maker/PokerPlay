import { isAcePair } from './evaluate'
import type { HandValue, RoundOutcome } from './types'

export const PAYOUTS = {
  highCard: 1,
  pair: 2,
  acePair: 3,
} as const

export function profitMultiplier(hand: HandValue, outcome: RoundOutcome): number {
  if (outcome === 'push') return 0
  if (outcome === 'loss' || outcome === 'fold') return -1
  if (isAcePair(hand)) return PAYOUTS.acePair
  if (hand.isPair) return PAYOUTS.pair
  return PAYOUTS.highCard
}

export type Settlement = {
  outcome: RoundOutcome
  stake: number
  profitMultiplier: number
  profit: number
  returned: number
  net: number
}

export function settleRound(params: {
  stake: number
  outcome: RoundOutcome
  playerHand: HandValue
}): Settlement {
  const { stake, outcome, playerHand } = params
  if (!Number.isFinite(stake) || stake <= 0) {
    throw new Error('Stake must be a positive number.')
  }

  const multiplier = profitMultiplier(playerHand, outcome)
  const profit = outcome === 'win' ? stake * multiplier : outcome === 'push' ? 0 : -stake
  const returned =
    outcome === 'win' ? stake + stake * multiplier : outcome === 'push' ? stake : 0
  const net = returned - stake

  return {
    outcome,
    stake,
    profitMultiplier: multiplier,
    profit,
    returned,
    net,
  }
}

export function applyStake(balance: number, stake: number): number {
  if (stake <= 0) {
    throw new Error('Stake must be greater than zero.')
  }
  if (stake > balance) {
    throw new Error('Insufficient Base Chips for this stake.')
  }
  return balance - stake
}

export function applyReturn(balance: number, returned: number): number {
  if (returned < 0) {
    throw new Error('Returned chips cannot be negative.')
  }
  return balance + returned
}

export function canDoubleDown(balance: number, currentStake: number): boolean {
  return currentStake > 0 && balance >= currentStake
}

export function clampBet(requested: number, balance: number, minBet: number): number {
  if (balance <= 0) return 0
  if (balance < minBet) return balance
  return Math.min(Math.max(requested, 0), balance)
}

export function nextBetTotal(currentBet: number, chip: number, balance: number): number {
  return Math.min(currentBet + chip, balance)
}
