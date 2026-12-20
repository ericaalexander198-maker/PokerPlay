import { describe, expect, it } from 'vitest'
import { createCard } from './cards'
import { evaluateHand } from './evaluate'
import {
  applyReturn,
  applyStake,
  canDoubleDown,
  clampBet,
  nextBetTotal,
  profitMultiplier,
  settleRound,
} from './payouts'
import { doubleStake, placeStake, resolveFold, resolveShowdown } from './session'
import { MIN_BET } from './types'

const acePair = evaluateHand([createCard(14, 'hearts'), createCard(14, 'spades')])
const kingPair = evaluateHand([createCard(13, 'hearts'), createCard(13, 'diamonds')])
const aceKing = evaluateHand([createCard(14, 'clubs'), createCard(13, 'clubs')])
const queenJack = evaluateHand([createCard(12, 'hearts'), createCard(11, 'spades')])

describe('payout multipliers', () => {
  it('pays 1x profit on a high-card win', () => {
    expect(profitMultiplier(aceKing, 'win')).toBe(1)
    const settled = settleRound({ stake: 100, outcome: 'win', playerHand: aceKing })
    expect(settled.returned).toBe(200)
    expect(settled.net).toBe(100)
  })

  it('pays 2x profit on a pair win', () => {
    expect(profitMultiplier(kingPair, 'win')).toBe(2)
    const settled = settleRound({ stake: 100, outcome: 'win', playerHand: kingPair })
    expect(settled.returned).toBe(300)
    expect(settled.net).toBe(200)
  })

  it('pays 3x profit on a Pair of Aces win', () => {
    expect(profitMultiplier(acePair, 'win')).toBe(3)
    const settled = settleRound({ stake: 100, outcome: 'win', playerHand: acePair })
    expect(settled.returned).toBe(400)
    expect(settled.net).toBe(300)
  })

  it('returns the stake on a push and keeps a loss at zero returned', () => {
    const push = settleRound({ stake: 50, outcome: 'push', playerHand: aceKing })
    expect(push.returned).toBe(50)
    expect(push.net).toBe(0)

    const loss = settleRound({ stake: 50, outcome: 'loss', playerHand: queenJack })
    expect(loss.returned).toBe(0)
    expect(loss.net).toBe(-50)
  })
})

describe('chip math', () => {
  it('deducts a stake and restores chips from settlement', () => {
    const afterBet = applyStake(1000, 100)
    expect(afterBet).toBe(900)
    expect(applyReturn(afterBet, 200)).toBe(1100)
  })

  it('resolves a high-card win from a 1000 bankroll', () => {
    const placed = placeStake(1000, 100)
    const result = resolveShowdown({
      balanceAfterStake: placed.balance,
      stake: 100,
      playerCards: [createCard(14, 'hearts'), createCard(13, 'hearts')],
      dealerCards: [createCard(12, 'clubs'), createCard(11, 'spades')],
    })
    expect(result.outcome).toBe('win')
    expect(result.nextBalance).toBe(1100)
  })

  it('resolves a pair win, ace-pair win, loss, and push', () => {
    const pairWin = resolveShowdown({
      balanceAfterStake: 900,
      stake: 100,
      playerCards: [createCard(9, 'hearts'), createCard(9, 'clubs')],
      dealerCards: [createCard(14, 'spades'), createCard(13, 'diamonds')],
    })
    expect(pairWin.nextBalance).toBe(1200)

    const aceWin = resolveShowdown({
      balanceAfterStake: 900,
      stake: 100,
      playerCards: [createCard(14, 'hearts'), createCard(14, 'diamonds')],
      dealerCards: [createCard(13, 'clubs'), createCard(13, 'spades')],
    })
    expect(aceWin.nextBalance).toBe(1300)

    const loss = resolveShowdown({
      balanceAfterStake: 900,
      stake: 100,
      playerCards: [createCard(8, 'hearts'), createCard(3, 'clubs')],
      dealerCards: [createCard(10, 'spades'), createCard(4, 'diamonds')],
    })
    expect(loss.nextBalance).toBe(900)

    const push = resolveShowdown({
      balanceAfterStake: 900,
      stake: 100,
      playerCards: [createCard(14, 'hearts'), createCard(7, 'clubs')],
      dealerCards: [createCard(14, 'spades'), createCard(7, 'diamonds')],
    })
    expect(push.outcome).toBe('push')
    expect(push.nextBalance).toBe(1000)
  })

  it('doubles the stake and applies pair payout to the doubled pot', () => {
    const placed = placeStake(1000, 100)
    const doubled = doubleStake({ balance: placed.balance, stake: 100 })
    expect(doubled.balance).toBe(800)
    expect(doubled.stake).toBe(200)

    const result = resolveShowdown({
      balanceAfterStake: doubled.balance,
      stake: doubled.stake,
      playerCards: [createCard(6, 'hearts'), createCard(6, 'spades')],
      dealerCards: [createCard(14, 'clubs'), createCard(2, 'diamonds')],
    })
    expect(result.outcome).toBe('win')
    expect(result.settlement.net).toBe(400)
    expect(result.nextBalance).toBe(1400)
  })

  it('blocks double down when the remaining balance is smaller than the stake', () => {
    expect(canDoubleDown(50, 100)).toBe(false)
    expect(() => doubleStake({ balance: 50, stake: 100 })).toThrow(/double down/i)
  })

  it('lets an all-in high-card win double the bankroll and an all-in loss bust to zero', () => {
    const allInWin = resolveShowdown({
      balanceAfterStake: 0,
      stake: 1000,
      playerCards: [createCard(14, 'hearts'), createCard(9, 'clubs')],
      dealerCards: [createCard(13, 'spades'), createCard(8, 'diamonds')],
    })
    expect(allInWin.nextBalance).toBe(2000)

    const allInLoss = resolveShowdown({
      balanceAfterStake: 0,
      stake: 1000,
      playerCards: [createCard(5, 'hearts'), createCard(3, 'clubs')],
      dealerCards: [createCard(14, 'spades'), createCard(14, 'diamonds')],
    })
    expect(allInLoss.nextBalance).toBe(0)
  })

  it('treats a fold as a lost stake', () => {
    const folded = resolveFold({
      balanceAfterStake: 900,
      stake: 100,
      playerCards: [createCard(14, 'hearts'), createCard(14, 'spades')],
    })
    expect(folded.outcome).toBe('fold')
    expect(folded.nextBalance).toBe(900)
  })

  it('supports all-in below the table minimum and clamps chip adds to the bankroll', () => {
    expect(clampBet(10, 6, MIN_BET)).toBe(6)
    expect(nextBetTotal(0, 500, 120)).toBe(120)
    expect(clampBet(500, 0, MIN_BET)).toBe(0)
  })
})
