import { RANK_LABELS } from './cards'
import type { Card, Rank } from './types'

export type HoldemValue = {
  score: number[]
  label: string
}

const CATEGORY = {
  high: 0,
  pair: 1,
  twoPair: 2,
  trips: 3,
  straight: 4,
  flush: 5,
  fullHouse: 6,
  quads: 7,
  straightFlush: 8,
} as const

function rankLabel(rank: number): string {
  return RANK_LABELS[rank as Rank] ?? String(rank)
}

function plural(rank: number): string {
  if (rank === 14) return 'Aces'
  if (rank === 13) return 'Kings'
  if (rank === 12) return 'Queens'
  if (rank === 11) return 'Jacks'
  return `${rankLabel(rank)}s`
}

function straightHigh(ranks: number[]): number | null {
  const unique = [...new Set(ranks)].sort((a, b) => b - a)
  if (unique.includes(14)) unique.push(1)
  for (let i = 0; i <= unique.length - 5; i += 1) {
    const window = unique.slice(i, i + 5)
    if (window[0]! - window[4]! === 4) return window[0] === 14 && window[1] === 5 ? 5 : window[0]!
  }
  return null
}

export function evaluateFive(cards: readonly Card[]): HoldemValue {
  if (cards.length !== 5) throw new Error('A Hold’em made hand needs five cards.')
  const ranks = cards.map((card) => card.rank).sort((a, b) => b - a)
  const flush = cards.every((card) => card.suit === cards[0]?.suit)
  const straight = straightHigh(ranks)
  const counts = new Map<number, number>()
  for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1)
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])

  if (flush && straight) {
    return {
      score: [CATEGORY.straightFlush, straight],
      label: straight === 14 ? 'Royal flush' : `Straight flush, ${rankLabel(straight)} high`,
    }
  }
  if (groups[0]?.[1] === 4) {
    return { score: [CATEGORY.quads, groups[0][0], groups[1]?.[0] ?? 0], label: `Four of a kind, ${plural(groups[0][0])}` }
  }
  if (groups[0]?.[1] === 3 && groups[1]?.[1] === 2) {
    return {
      score: [CATEGORY.fullHouse, groups[0][0], groups[1][0]],
      label: `Full house, ${plural(groups[0][0])} full of ${plural(groups[1][0])}`,
    }
  }
  if (flush) return { score: [CATEGORY.flush, ...ranks], label: `Flush, ${rankLabel(ranks[0] ?? 0)} high` }
  if (straight) return { score: [CATEGORY.straight, straight], label: `Straight, ${rankLabel(straight)} high` }
  if (groups[0]?.[1] === 3) {
    const kickers = groups.slice(1).map((group) => group[0])
    return { score: [CATEGORY.trips, groups[0][0], ...kickers], label: `Three of a kind, ${plural(groups[0][0])}` }
  }
  if (groups[0]?.[1] === 2 && groups[1]?.[1] === 2) {
    const highPair = Math.max(groups[0][0], groups[1][0])
    const lowPair = Math.min(groups[0][0], groups[1][0])
    return {
      score: [CATEGORY.twoPair, highPair, lowPair, groups[2]?.[0] ?? 0],
      label: `Two pair, ${plural(highPair)} and ${plural(lowPair)}`,
    }
  }
  if (groups[0]?.[1] === 2) {
    const kickers = groups.slice(1).map((group) => group[0])
    return { score: [CATEGORY.pair, groups[0][0], ...kickers], label: `Pair of ${plural(groups[0][0])}` }
  }
  return { score: [CATEGORY.high, ...ranks], label: `High card ${rankLabel(ranks[0] ?? 0)}` }
}

function combinations(cards: readonly Card[], size: number): Card[][] {
  const result: Card[][] = []
  const walk = (start: number, picked: Card[]) => {
    if (picked.length === size) {
      result.push([...picked])
      return
    }
    for (let i = start; i < cards.length; i += 1) {
      const card = cards[i]
      if (!card) continue
      picked.push(card)
      walk(i + 1, picked)
      picked.pop()
    }
  }
  walk(0, [])
  return result
}

export function compareHoldem(a: HoldemValue, b: HoldemValue): number {
  const length = Math.max(a.score.length, b.score.length)
  for (let i = 0; i < length; i += 1) {
    const left = a.score[i] ?? 0
    const right = b.score[i] ?? 0
    if (left !== right) return left - right
  }
  return 0
}

export function evaluateHoldem(cards: readonly Card[]): HoldemValue {
  if (cards.length < 5) throw new Error('Need at least five cards to evaluate a Hold’em hand.')
  let best = evaluateFive(cards.slice(0, 5))
  for (const combo of combinations(cards, 5)) {
    const value = evaluateFive(combo)
    if (compareHoldem(value, best) > 0) best = value
  }
  return best
}
