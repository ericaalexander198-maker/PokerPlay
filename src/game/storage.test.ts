import { describe, expect, it } from 'vitest'
import { createDeck, shuffleDeck } from './cards'
import { applyOutcomeStats, dealRound, pushHistory } from './session'
import {
  applyDailyRefill,
  canClaimDailyRefill,
  defaultPersistedState,
  parsePersistedState,
  todayStamp,
  winRatePercent,
} from './storage'
import { DAILY_REFILL_AMOUNT, STARTING_BALANCE } from './types'

describe('deck', () => {
  it('builds a complete 52-card deck with unique ids', () => {
    const deck = createDeck()
    expect(deck).toHaveLength(52)
    expect(new Set(deck.map((card) => card.id)).size).toBe(52)
  })

  it('shuffles without dropping cards', () => {
    const deck = createDeck()
    const shuffled = shuffleDeck(deck, () => 0.42)
    expect(shuffled).toHaveLength(52)
    expect(new Set(shuffled.map((card) => card.id)).size).toBe(52)
  })

  it('deals two cards to each seat', () => {
    const dealt = dealRound(createDeck())
    expect(dealt.playerCards).toHaveLength(2)
    expect(dealt.dealerCards).toHaveLength(2)
    expect(dealt.remaining).toHaveLength(48)
  })
})

describe('session stats and refill', () => {
  it('tracks win rate, streaks, and fold losses', () => {
    let stats = {
      handsPlayed: 0,
      wins: 0,
      losses: 0,
      pushes: 0,
      folds: 0,
      winStreak: 0,
      bestStreak: 0,
    }
    stats = applyOutcomeStats(stats, 'win')
    stats = applyOutcomeStats(stats, 'win')
    stats = applyOutcomeStats(stats, 'fold')
    expect(stats.wins).toBe(2)
    expect(stats.bestStreak).toBe(2)
    expect(stats.winStreak).toBe(0)
    expect(stats.folds).toBe(1)
    expect(winRatePercent(stats.wins, stats.handsPlayed)).toBe(66.7)
  })

  it('keeps only the latest ten history rows', () => {
    const history = Array.from({ length: 10 }, (_, index) => ({
      id: String(index),
      outcome: 'win' as const,
      stake: 10,
      net: 10,
      playerLabel: 'A-K high',
      dealerLabel: 'Q-J high',
      doubled: false,
      at: index,
    }))
    const next = pushHistory(history, {
      id: 'new',
      outcome: 'loss',
      stake: 50,
      net: -50,
      playerLabel: '9-4 high',
      dealerLabel: 'Pair of 2s',
      doubled: true,
      at: 99,
    })
    expect(next).toHaveLength(10)
    expect(next[0]?.id).toBe('new')
  })

  it('grants a daily refill only when the player is below the minimum bet', () => {
    const broke = { ...defaultPersistedState(), balance: 0, lastRefillDate: null }
    expect(canClaimDailyRefill(broke, new Date('2026-12-20T12:00:00'))).toBe(true)
    const refilled = applyDailyRefill(broke, new Date('2026-12-20T12:00:00'))
    expect(refilled.balance).toBe(DAILY_REFILL_AMOUNT)
    expect(refilled.lastRefillDate).toBe(todayStamp(new Date('2026-12-20T12:00:00')))
    expect(canClaimDailyRefill(refilled, new Date('2026-12-20T18:00:00'))).toBe(false)

    const funded = { ...defaultPersistedState(), balance: STARTING_BALANCE }
    expect(canClaimDailyRefill(funded)).toBe(false)
  })

  it('falls back to defaults when stored JSON is invalid', () => {
    expect(parsePersistedState('not-json').balance).toBe(STARTING_BALANCE)
  })
})
