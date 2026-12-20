import {
  DAILY_REFILL_AMOUNT,
  HISTORY_LIMIT,
  MIN_BET,
  STARTING_BALANCE,
  STORAGE_KEY,
  type HistoryEntry,
  type PersistedState,
} from './types'

export function todayStamp(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function defaultPersistedState(): PersistedState {
  return {
    balance: STARTING_BALANCE,
    handsPlayed: 0,
    wins: 0,
    losses: 0,
    pushes: 0,
    folds: 0,
    winStreak: 0,
    bestStreak: 0,
    history: [],
    lastRefillDate: null,
    soundEnabled: true,
    ambientEnabled: false,
    demoMode: true,
  }
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as HistoryEntry
  return (
    typeof entry.id === 'string' &&
    typeof entry.stake === 'number' &&
    typeof entry.net === 'number' &&
    typeof entry.playerLabel === 'string' &&
    typeof entry.dealerLabel === 'string' &&
    typeof entry.doubled === 'boolean' &&
    typeof entry.at === 'number'
  )
}

export function parsePersistedState(raw: string | null): PersistedState {
  const fallback = defaultPersistedState()
  if (!raw) return fallback

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return {
      balance: Number.isFinite(parsed.balance) ? Math.max(0, Number(parsed.balance)) : fallback.balance,
      handsPlayed: Number.isFinite(parsed.handsPlayed) ? Math.max(0, Number(parsed.handsPlayed)) : 0,
      wins: Number.isFinite(parsed.wins) ? Math.max(0, Number(parsed.wins)) : 0,
      losses: Number.isFinite(parsed.losses) ? Math.max(0, Number(parsed.losses)) : 0,
      pushes: Number.isFinite(parsed.pushes) ? Math.max(0, Number(parsed.pushes)) : 0,
      folds: Number.isFinite(parsed.folds) ? Math.max(0, Number(parsed.folds)) : 0,
      winStreak: Number.isFinite(parsed.winStreak) ? Math.max(0, Number(parsed.winStreak)) : 0,
      bestStreak: Number.isFinite(parsed.bestStreak) ? Math.max(0, Number(parsed.bestStreak)) : 0,
      history: Array.isArray(parsed.history) ? parsed.history.filter(isHistoryEntry).slice(0, HISTORY_LIMIT) : [],
      lastRefillDate: typeof parsed.lastRefillDate === 'string' ? parsed.lastRefillDate : null,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      ambientEnabled: typeof parsed.ambientEnabled === 'boolean' ? parsed.ambientEnabled : false,
      demoMode: typeof parsed.demoMode === 'boolean' ? parsed.demoMode : true,
    }
  } catch {
    return fallback
  }
}

export function loadPersistedState(storage: Pick<Storage, 'getItem'> | null = safeStorage()): PersistedState {
  if (!storage) return defaultPersistedState()
  return parsePersistedState(storage.getItem(STORAGE_KEY))
}

export function savePersistedState(
  state: PersistedState,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return
  storage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export function canClaimDailyRefill(state: PersistedState, now: Date = new Date()): boolean {
  if (state.balance >= MIN_BET) return false
  return state.lastRefillDate !== todayStamp(now)
}

export function applyDailyRefill(state: PersistedState, now: Date = new Date()): PersistedState {
  if (!canClaimDailyRefill(state, now)) {
    return state
  }
  return {
    ...state,
    balance: state.balance + DAILY_REFILL_AMOUNT,
    lastRefillDate: todayStamp(now),
  }
}

export function winRatePercent(wins: number, handsPlayed: number): number {
  if (handsPlayed <= 0) return 0
  return Math.round((wins / handsPlayed) * 1000) / 10
}

function safeStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}
