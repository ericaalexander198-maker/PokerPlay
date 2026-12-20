import { describe, expect, it } from 'vitest'
import { createCard } from './cards'
import { compareHands, evaluateHand } from './evaluate'

const aceHearts = createCard(14, 'hearts')
const aceSpades = createCard(14, 'spades')
const aceClubs = createCard(14, 'clubs')
const kingHearts = createCard(13, 'hearts')
const kingDiamonds = createCard(13, 'diamonds')
const queenClubs = createCard(12, 'clubs')
const jackSpades = createCard(11, 'spades')
const tenHearts = createCard(10, 'hearts')
const nineDiamonds = createCard(9, 'diamonds')
const twoClubs = createCard(2, 'clubs')
const twoSpades = createCard(2, 'spades')
const threeHearts = createCard(3, 'hearts')

describe('evaluateHand', () => {
  it('detects a pair and labels it', () => {
    const hand = evaluateHand([aceHearts, aceSpades])
    expect(hand.isPair).toBe(true)
    expect(hand.pairRank).toBe(14)
    expect(hand.label).toBe('Pair of Aces')
  })

  it('orders high card and kicker regardless of deal order', () => {
    const hand = evaluateHand([queenClubs, aceHearts])
    expect(hand.isPair).toBe(false)
    expect(hand.high).toBe(14)
    expect(hand.kicker).toBe(12)
    expect(hand.label).toBe('A-Q high')
  })
})

describe('compareHands', () => {
  it('ranks Pair of Aces above every other pair', () => {
    const aces = evaluateHand([aceHearts, aceSpades])
    const kings = evaluateHand([kingHearts, kingDiamonds])
    expect(compareHands(aces, kings)).toBe('win')
    expect(compareHands(kings, aces)).toBe('loss')
  })

  it('ranks any pair above a high-card hand', () => {
    const deuces = evaluateHand([twoClubs, twoSpades])
    const aceKing = evaluateHand([aceHearts, kingHearts])
    expect(compareHands(deuces, aceKing)).toBe('win')
    expect(compareHands(aceKing, deuces)).toBe('loss')
  })

  it('uses the second card as kicker when high cards match', () => {
    const aceKing = evaluateHand([aceHearts, kingHearts])
    const aceQueen = evaluateHand([aceSpades, queenClubs])
    expect(compareHands(aceKing, aceQueen)).toBe('win')
    expect(compareHands(aceQueen, aceKing)).toBe('loss')
  })

  it('compares unmatched high cards before the kicker', () => {
    const kingJack = evaluateHand([kingHearts, jackSpades])
    const queenTen = evaluateHand([queenClubs, tenHearts])
    expect(compareHands(kingJack, queenTen)).toBe('win')
  })

  it('pushes identical high-card ranks across suits', () => {
    const player = evaluateHand([aceHearts, kingHearts])
    const dealer = evaluateHand([aceClubs, kingDiamonds])
    expect(compareHands(player, dealer)).toBe('push')
  })

  it('pushes identical pairs, which cannot occur from one deck but remain defined', () => {
    const player = evaluateHand([nineDiamonds, createCard(9, 'clubs')])
    const dealer = evaluateHand([createCard(9, 'hearts'), createCard(9, 'spades')])
    expect(compareHands(player, dealer)).toBe('push')
  })

  it('lets a higher kicker beat a lower kicker under the same top card', () => {
    const kingTen = evaluateHand([kingHearts, tenHearts])
    const kingNine = evaluateHand([kingDiamonds, nineDiamonds])
    expect(compareHands(kingTen, kingNine)).toBe('win')
  })

  it('treats a low pair as weaker than a higher pair', () => {
    const threes = evaluateHand([threeHearts, createCard(3, 'diamonds')])
    const deuces = evaluateHand([twoClubs, twoSpades])
    expect(compareHands(threes, deuces)).toBe('win')
  })
})
