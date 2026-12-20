import { describe, expect, it } from 'vitest'
import { createCard } from './cards'
import { compareHoldem, evaluateHoldem } from './holdem'

describe('Hold’em evaluation', () => {
  it('ranks a flush above a straight', () => {
    const flush = evaluateHoldem([
      createCard(14, 'hearts'),
      createCard(10, 'hearts'),
      createCard(8, 'hearts'),
      createCard(4, 'hearts'),
      createCard(2, 'hearts'),
      createCard(9, 'clubs'),
      createCard(3, 'spades'),
    ])
    const straight = evaluateHoldem([
      createCard(9, 'clubs'),
      createCard(8, 'diamonds'),
      createCard(7, 'hearts'),
      createCard(6, 'spades'),
      createCard(5, 'clubs'),
      createCard(2, 'diamonds'),
      createCard(14, 'spades'),
    ])
    expect(flush.label.startsWith('Flush')).toBe(true)
    expect(compareHoldem(flush, straight)).toBeGreaterThan(0)
  })

  it('uses hole cards to make the best five-card hand', () => {
    const value = evaluateHoldem([
      createCard(14, 'spades'),
      createCard(14, 'hearts'),
      createCard(14, 'clubs'),
      createCard(9, 'diamonds'),
      createCard(9, 'clubs'),
      createCard(2, 'hearts'),
      createCard(3, 'spades'),
    ])
    expect(value.label).toContain('Full house')
  })
})
