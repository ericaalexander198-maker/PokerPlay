import { RANKS, SUITS, type Card, type Rank, type Suit } from './types'

export const RANK_LABELS: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
}

export const SUIT_SYMBOLS: Record<Suit, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds'
}

export function isHighValueCard(card: Card): boolean {
  return card.rank >= 10
}

export function cardId(rank: Rank, suit: Suit): string {
  return `${RANK_LABELS[rank]}-${suit}`
}

export function createCard(rank: Rank, suit: Suit): Card {
  return { id: cardId(rank, suit), rank, suit }
}

export function createDeck(): Card[] {
  const deck: Card[] = []
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(createCard(rank, suit))
    }
  }
  return deck
}

export function shuffleDeck(deck: Card[], random: () => number = Math.random): Card[] {
  const next = [...deck]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const current = next[i]
    const swap = next[j]
    if (current === undefined || swap === undefined) {
      continue
    }
    next[i] = swap
    next[j] = current
  }
  return next
}

export function cryptoRandom(): number {
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    const buffer = new Uint32Array(1)
    crypto.getRandomValues(buffer)
    return (buffer[0] ?? 0) / 2 ** 32
  }
  return Math.random()
}

export function formatCard(card: Card): string {
  return `${RANK_LABELS[card.rank]}${SUIT_SYMBOLS[card.suit]}`
}
