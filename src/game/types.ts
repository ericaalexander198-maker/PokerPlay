export const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'] as const
export type Suit = (typeof SUITS)[number]

export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const
export type Rank = (typeof RANKS)[number]

export type Card = {
  id: string
  rank: Rank
  suit: Suit
}

export type HandCategory = 'pair' | 'high-card'

export type HandValue = {
  category: HandCategory
  isPair: boolean
  pairRank: Rank | null
  high: Rank
  kicker: Rank
  label: string
}

export type ShowdownResult = 'win' | 'loss' | 'push'

export type RoundOutcome = ShowdownResult | 'fold'

export type GamePhase = 'betting' | 'dealing' | 'decision' | 'showdown' | 'result'

export type HistoryEntry = {
  id: string
  outcome: RoundOutcome
  stake: number
  net: number
  playerLabel: string
  dealerLabel: string
  doubled: boolean
  at: number
}

export type PersistedState = {
  balance: number
  handsPlayed: number
  wins: number
  losses: number
  pushes: number
  folds: number
  winStreak: number
  bestStreak: number
  history: HistoryEntry[]
  lastRefillDate: string | null
  soundEnabled: boolean
  ambientEnabled: boolean
  demoMode: boolean
}

export const STARTING_BALANCE = 2500
export const MIN_BET = 10
export const DAILY_REFILL_AMOUNT = 2500
export const CHIP_VALUES = [10, 50, 100, 500] as const
export const HISTORY_LIMIT = 10
export const STORAGE_KEY = 'base-poker-play-v1'
export const BASE_CHAIN_ID_HEX = '0x2105'
export const BASE_CHAIN_ID_DEC = 8453
