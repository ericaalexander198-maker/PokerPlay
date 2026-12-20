import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { soundEngine } from '../audio/engine'
import { createDeck, cryptoRandom, shuffleDeck } from '../game/cards'
import { evaluateHand } from '../game/evaluate'
import { canDoubleDown, clampBet, nextBetTotal } from '../game/payouts'
import {
  applyOutcomeStats,
  dealRound,
  doubleStake,
  placeStake,
  pushHistory,
  resolveFold,
  resolveShowdown,
} from '../game/session'
import {
  applyDailyRefill,
  canClaimDailyRefill,
  loadPersistedState,
  savePersistedState,
  winRatePercent,
} from '../game/storage'
import {
  CHIP_VALUES,
  MIN_BET,
  type Card,
  type GamePhase,
  type HistoryEntry,
  type PersistedState,
  type RoundOutcome,
} from '../game/types'

export type ChipFlight = {
  id: string
  from: 'bank' | 'pot'
  to: 'pot' | 'player' | 'dealer'
  amount: number
}

export type BalancePopup = {
  id: string
  text: string
  tone: 'win' | 'loss' | 'push'
}

const DEAL_GAP_MS = 280
const FLIP_MS = 420
const DEALER_THINK_MS = 780

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function useGame() {
  const [persist, setPersist] = useState<PersistedState>(() => loadPersistedState())
  const [phase, setPhase] = useState<GamePhase>('betting')
  const [bet, setBet] = useState(0)
  const [stake, setStake] = useState(0)
  const [pot, setPot] = useState(0)
  const [doubled, setDoubled] = useState(false)
  const [playerCards, setPlayerCards] = useState<Card[]>([])
  const [dealerCards, setDealerCards] = useState<Card[]>([])
  const [playerFaceUp, setPlayerFaceUp] = useState<[boolean, boolean]>([false, false])
  const [dealerFaceUp, setDealerFaceUp] = useState<[boolean, boolean]>([false, false])
  const [dealerStatus, setDealerStatus] = useState('Place a bet to sit at the table')
  const [outcome, setOutcome] = useState<RoundOutcome | null>(null)
  const [resultLabel, setResultLabel] = useState<string | null>(null)
  const [chipFlights, setChipFlights] = useState<ChipFlight[]>([])
  const [popup, setPopup] = useState<BalancePopup | null>(null)
  const [shake, setShake] = useState(false)
  const [celebrate, setCelebrate] = useState<'none' | 'win' | 'pair' | 'aces'>('none')
  const runId = useRef(0)
  const persistRef = useRef(persist)
  const balanceRef = useRef(persist.balance)

  useEffect(() => {
    persistRef.current = persist
    balanceRef.current = persist.balance
    savePersistedState(persist)
  }, [persist])

  useEffect(() => {
    soundEngine.setMuted(!persist.soundEnabled)
    soundEngine.setAmbientEnabled(persist.ambientEnabled && persist.soundEnabled)
  }, [persist.soundEnabled, persist.ambientEnabled])

  const busy = phase === 'dealing' || phase === 'showdown'
  const canRefill = canClaimDailyRefill(persist)
  const winRate = winRatePercent(persist.wins, persist.handsPlayed)
  const playerHand = playerCards.length === 2 ? evaluateHand(playerCards as [Card, Card]) : null
  const dealerHand =
    dealerCards.length === 2 && dealerFaceUp[0] && dealerFaceUp[1]
      ? evaluateHand(dealerCards as [Card, Card])
      : null

  const unlockAudio = useCallback(async () => {
    await soundEngine.unlock()
    if (persistRef.current.soundEnabled && persistRef.current.ambientEnabled) {
      soundEngine.startAmbient()
    }
  }, [])

  const addChip = useCallback(
    (value: number) => {
      if (phase !== 'betting') return
      const bank = balanceRef.current
      if (bank <= 0) return
      void unlockAudio()
      soundEngine.chip()
      setBet((current) => nextBetTotal(current, value, bank))
    },
    [phase, unlockAudio],
  )

  const allIn = useCallback(() => {
    if (phase !== 'betting') return
    const bank = balanceRef.current
    if (bank <= 0) return
    void unlockAudio()
    soundEngine.chip()
    setBet(bank)
  }, [phase, unlockAudio])

  const clearBet = useCallback(() => {
    if (phase !== 'betting') return
    soundEngine.click()
    setBet(0)
  }, [phase])

  const resetTable = useCallback(() => {
    setPlayerCards([])
    setDealerCards([])
    setPlayerFaceUp([false, false])
    setDealerFaceUp([false, false])
    setStake(0)
    setPot(0)
    setDoubled(false)
    setChipFlights([])
    setCelebrate('none')
    setShake(false)
  }, [])

  const finishRound = useCallback(
    (params: {
      outcome: RoundOutcome
      nextBalance: number
      net: number
      playerLabel: string
      dealerLabel: string
      stake: number
      doubled: boolean
      acePairWin: boolean
      pairWin: boolean
    }) => {
      const entry: HistoryEntry = {
        id: uid('hand'),
        outcome: params.outcome,
        stake: params.stake,
        net: params.net,
        playerLabel: params.playerLabel,
        dealerLabel: params.dealerLabel,
        doubled: params.doubled,
        at: Date.now(),
      }

      balanceRef.current = params.nextBalance
      setPersist((current) => ({
        ...current,
        ...applyOutcomeStats(current, params.outcome),
        balance: params.nextBalance,
        history: pushHistory(current.history, entry),
      }))

      setOutcome(params.outcome)
      setPhase('result')
      setPot(0)
      setDealerStatus(
        params.outcome === 'win'
          ? 'You win the pot'
          : params.outcome === 'push'
            ? 'Push — stake returned'
            : params.outcome === 'fold'
              ? 'Folded — dealer takes the pot'
              : 'Dealer wins the pot',
      )
      setResultLabel(
        params.outcome === 'win'
          ? `${params.playerLabel} beats ${params.dealerLabel}`
          : params.outcome === 'push'
            ? `Push with ${params.playerLabel}`
            : params.outcome === 'fold'
              ? `Folded ${params.playerLabel}`
              : `${params.dealerLabel} beats ${params.playerLabel}`,
      )

      const tone = params.outcome === 'win' ? 'win' : params.outcome === 'push' ? 'push' : 'loss'
      const signed = params.net > 0 ? `+${params.net}` : `${params.net}`
      setPopup({ id: uid('pop'), text: signed, tone })

      if (params.outcome === 'win') {
        setCelebrate(params.acePairWin ? 'aces' : params.pairWin ? 'pair' : 'win')
        setChipFlights([{ id: uid('chip'), from: 'pot', to: 'player', amount: params.stake }])
        if (params.acePairWin) soundEngine.jackpot()
        else soundEngine.win()
      } else if (params.outcome === 'push') {
        setChipFlights([{ id: uid('chip'), from: 'pot', to: 'player', amount: params.stake }])
        soundEngine.chip()
      } else {
        setShake(true)
        setChipFlights([{ id: uid('chip'), from: 'pot', to: 'dealer', amount: params.stake }])
        soundEngine.loss()
        window.setTimeout(() => setShake(false), 480)
      }

      window.setTimeout(() => {
        setChipFlights([])
        setPopup(null)
        setCelebrate('none')
      }, 1600)
    },
    [],
  )

  const deal = useCallback(async () => {
    const bank = balanceRef.current
    const nextStake = clampBet(bet, bank, MIN_BET)
    if (phase !== 'betting' || busy || nextStake <= 0) return
    if (nextStake < MIN_BET && nextStake !== bank) return

    const id = ++runId.current
    void unlockAudio()
    soundEngine.click()
    resetTable()
    setPhase('dealing')
    setOutcome(null)
    setResultLabel(null)
    setBet(nextStake)
    setDealerStatus('Shuffling...')

    const placed = placeStake(bank, nextStake)
    balanceRef.current = placed.balance
    setPersist((current) => ({ ...current, balance: placed.balance }))
    setStake(nextStake)
    setPot(placed.pot)
    setChipFlights([{ id: uid('chip'), from: 'bank', to: 'pot', amount: nextStake }])
    soundEngine.chip()

    await wait(520)
    if (runId.current !== id) return

    const shuffled = shuffleDeck(createDeck(), cryptoRandom)
    const dealt = dealRound(shuffled)
    setDealerStatus('Dealing...')

    const sequence: Array<{ seat: 'player' | 'dealer'; index: 0 | 1; card: Card }> = [
      { seat: 'player', index: 0, card: dealt.playerCards[0] },
      { seat: 'dealer', index: 0, card: dealt.dealerCards[0] },
      { seat: 'player', index: 1, card: dealt.playerCards[1] },
      { seat: 'dealer', index: 1, card: dealt.dealerCards[1] },
    ]

    const nextPlayer: Card[] = []
    const nextDealer: Card[] = []

    for (const step of sequence) {
      await wait(DEAL_GAP_MS)
      if (runId.current !== id) return
      soundEngine.deal()
      if (step.seat === 'player') {
        nextPlayer[step.index] = step.card
        setPlayerCards([...nextPlayer])
      } else {
        nextDealer[step.index] = step.card
        setDealerCards([...nextDealer])
      }
    }

    await wait(180)
    if (runId.current !== id) return
    setDealerStatus('Revealing your cards...')
    soundEngine.flip()
    setPlayerFaceUp([true, false])
    await wait(FLIP_MS)
    if (runId.current !== id) return
    soundEngine.flip()
    setPlayerFaceUp([true, true])
    setChipFlights([])
    setPhase('decision')
    setDealerStatus('Dealer Checking...')
  }, [bet, busy, phase, resetTable, unlockAudio])

  const revealDealer = useCallback(
    async (id: number) => {
      setPhase('showdown')
      setDealerStatus('Dealer Checking...')
      await wait(DEALER_THINK_MS)
      if (runId.current !== id) return
      setDealerStatus('Showdown!')
      soundEngine.flip()
      setDealerFaceUp([true, false])
      await wait(FLIP_MS)
      if (runId.current !== id) return
      soundEngine.flip()
      setDealerFaceUp([true, true])
      await wait(360)
    },
    [],
  )

  const call = useCallback(async () => {
    if (phase !== 'decision' || playerCards.length !== 2 || dealerCards.length !== 2) return
    const id = ++runId.current
    soundEngine.click()
    await revealDealer(id)
    if (runId.current !== id) return

    const resolved = resolveShowdown({
      balanceAfterStake: balanceRef.current,
      stake,
      playerCards: playerCards as [Card, Card],
      dealerCards: dealerCards as [Card, Card],
    })

    finishRound({
      outcome: resolved.outcome,
      nextBalance: resolved.nextBalance,
      net: resolved.settlement.net,
      playerLabel: resolved.playerHand.label,
      dealerLabel: resolved.dealerHand.label,
      stake,
      doubled,
      acePairWin: resolved.outcome === 'win' && resolved.playerHand.pairRank === 14,
      pairWin: resolved.outcome === 'win' && resolved.playerHand.isPair,
    })
  }, [dealerCards, doubled, finishRound, phase, playerCards, revealDealer, stake])

  const doubleDown = useCallback(async () => {
    if (phase !== 'decision') return
    if (!canDoubleDown(balanceRef.current, stake)) return
    const id = ++runId.current
    soundEngine.chip()
    const doubledState = doubleStake({ balance: balanceRef.current, stake })
    balanceRef.current = doubledState.balance
    setPersist((current) => ({ ...current, balance: doubledState.balance }))
    setStake(doubledState.stake)
    setPot(doubledState.pot)
    setDoubled(true)
    setChipFlights([{ id: uid('chip'), from: 'bank', to: 'pot', amount: stake }])
    await wait(380)
    if (runId.current !== id) return
    setChipFlights([])
    await revealDealer(id)
    if (runId.current !== id) return
    if (playerCards.length !== 2 || dealerCards.length !== 2) return

    const resolved = resolveShowdown({
      balanceAfterStake: balanceRef.current,
      stake: doubledState.stake,
      playerCards: playerCards as [Card, Card],
      dealerCards: dealerCards as [Card, Card],
    })

    finishRound({
      outcome: resolved.outcome,
      nextBalance: resolved.nextBalance,
      net: resolved.settlement.net,
      playerLabel: resolved.playerHand.label,
      dealerLabel: resolved.dealerHand.label,
      stake: doubledState.stake,
      doubled: true,
      acePairWin: resolved.outcome === 'win' && resolved.playerHand.pairRank === 14,
      pairWin: resolved.outcome === 'win' && resolved.playerHand.isPair,
    })
  }, [dealerCards, finishRound, phase, playerCards, revealDealer, stake])

  const fold = useCallback(async () => {
    if (phase !== 'decision' || playerCards.length !== 2) return
    const id = ++runId.current
    soundEngine.click()
    setPhase('showdown')
    setDealerStatus('Showdown!')
    setDealerFaceUp([true, true])
    soundEngine.flip()
    await wait(420)
    if (runId.current !== id) return

    const resolved = resolveFold({
      balanceAfterStake: balanceRef.current,
      stake,
      playerCards: playerCards as [Card, Card],
    })
    const dealerLabel =
      dealerCards.length === 2 ? evaluateHand(dealerCards as [Card, Card]).label : 'Dealer'

    finishRound({
      outcome: 'fold',
      nextBalance: resolved.nextBalance,
      net: resolved.settlement.net,
      playerLabel: resolved.playerHand.label,
      dealerLabel,
      stake,
      doubled,
      acePairWin: false,
      pairWin: false,
    })
  }, [dealerCards, doubled, finishRound, phase, playerCards, stake])

  const nextHand = useCallback(() => {
    if (phase !== 'result') return
    soundEngine.click()
    runId.current += 1
    resetTable()
    setPhase('betting')
    setOutcome(null)
    setResultLabel(null)
    setDealerStatus('Place a bet to sit at the table')
    setBet(0)
  }, [phase, resetTable])

  const refill = useCallback(() => {
    setPersist((current) => {
      const next = applyDailyRefill(current)
      balanceRef.current = next.balance
      return next
    })
    soundEngine.win()
  }, [])

  const toggleSound = useCallback(() => {
    setPersist((current) => ({ ...current, soundEnabled: !current.soundEnabled }))
  }, [])

  const toggleAmbient = useCallback(() => {
    void unlockAudio()
    setPersist((current) => ({ ...current, ambientEnabled: !current.ambientEnabled }))
  }, [unlockAudio])

  const setDemoMode = useCallback((demoMode: boolean) => {
    setPersist((current) => ({ ...current, demoMode }))
  }, [])

  const canDeal =
    phase === 'betting' &&
    persist.balance > 0 &&
    clampBet(bet, persist.balance, MIN_BET) > 0 &&
    (bet >= MIN_BET || bet === persist.balance)

  return useMemo(
    () => ({
      persist,
      phase,
      bet,
      stake,
      pot,
      doubled,
      playerCards,
      dealerCards,
      playerFaceUp,
      dealerFaceUp,
      dealerStatus,
      outcome,
      resultLabel,
      chipFlights,
      popup,
      shake,
      celebrate,
      busy,
      canRefill,
      winRate,
      playerHand,
      dealerHand,
      canDeal,
      canDouble: phase === 'decision' && canDoubleDown(persist.balance, stake),
      chipValues: CHIP_VALUES,
      addChip,
      allIn,
      clearBet,
      deal,
      call,
      doubleDown,
      fold,
      nextHand,
      refill,
      toggleSound,
      toggleAmbient,
      setDemoMode,
      unlockAudio,
    }),
    [
      persist,
      phase,
      bet,
      stake,
      pot,
      doubled,
      playerCards,
      dealerCards,
      playerFaceUp,
      dealerFaceUp,
      dealerStatus,
      outcome,
      resultLabel,
      chipFlights,
      popup,
      shake,
      celebrate,
      busy,
      canRefill,
      winRate,
      playerHand,
      dealerHand,
      canDeal,
      addChip,
      allIn,
      clearBet,
      deal,
      call,
      doubleDown,
      fold,
      nextHand,
      refill,
      toggleSound,
      toggleAmbient,
      setDemoMode,
      unlockAudio,
    ],
  )
}
