import { RANK_LABELS } from './cards'
import type { Card, HandValue, Rank, ShowdownResult } from './types'

function rankName(rank: Rank): string {
  if (rank === 14) return 'Aces'
  if (rank === 13) return 'Kings'
  if (rank === 12) return 'Queens'
  if (rank === 11) return 'Jacks'
  return `${RANK_LABELS[rank]}s`
}

export function evaluateHand(cards: readonly [Card, Card] | readonly Card[]): HandValue {
  if (cards.length !== 2) {
    throw new Error('2-Card Poker hands must contain exactly two cards.')
  }

  const first = cards[0]
  const second = cards[1]
  if (!first || !second) {
    throw new Error('2-Card Poker hands must contain exactly two cards.')
  }

  const high = (first.rank >= second.rank ? first.rank : second.rank) as Rank
  const kicker = (first.rank >= second.rank ? second.rank : first.rank) as Rank
  const isPair = first.rank === second.rank

  if (isPair) {
    return {
      category: 'pair',
      isPair: true,
      pairRank: first.rank,
      high,
      kicker,
      label: `Pair of ${rankName(first.rank)}`,
    }
  }

  return {
    category: 'high-card',
    isPair: false,
    pairRank: null,
    high,
    kicker,
    label: `${RANK_LABELS[high]}-${RANK_LABELS[kicker]} high`,
  }
}

export function compareHands(player: HandValue, dealer: HandValue): ShowdownResult {
  if (player.isPair && !dealer.isPair) return 'win'
  if (!player.isPair && dealer.isPair) return 'loss'

  if (player.isPair && dealer.isPair) {
    const playerPair = player.pairRank ?? 0
    const dealerPair = dealer.pairRank ?? 0
    if (playerPair > dealerPair) return 'win'
    if (playerPair < dealerPair) return 'loss'
    return 'push'
  }

  if (player.high > dealer.high) return 'win'
  if (player.high < dealer.high) return 'loss'
  if (player.kicker > dealer.kicker) return 'win'
  if (player.kicker < dealer.kicker) return 'loss'
  return 'push'
}

export function isAcePair(hand: HandValue): boolean {
  return hand.isPair && hand.pairRank === 14
}
