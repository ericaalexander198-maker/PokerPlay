import { motion } from 'framer-motion'
import type { Card, HandValue, RoundOutcome } from '../game/types'
import type { ChipFlight } from '../hooks/useGame'
import { ChipFlights, ConfettiBurst } from './Effects'
import { EmptySlot, PlayingCard } from './PlayingCard'

type PokerTableProps = {
  dealerCards: Card[]
  playerCards: Card[]
  dealerFaceUp: [boolean, boolean]
  playerFaceUp: [boolean, boolean]
  dealerStatus: string
  pot: number
  playerHand: HandValue | null
  dealerHand: HandValue | null
  outcome: RoundOutcome | null
  resultLabel: string | null
  chipFlights: ChipFlight[]
  celebrate: 'none' | 'win' | 'pair' | 'aces'
  shake: boolean
}

export function PokerTable({
  dealerCards,
  playerCards,
  dealerFaceUp,
  playerFaceUp,
  dealerStatus,
  pot,
  playerHand,
  dealerHand,
  outcome,
  resultLabel,
  chipFlights,
  celebrate,
  shake,
}: PokerTableProps) {
  const pairGlow = Boolean(playerHand?.isPair && playerFaceUp[0] && playerFaceUp[1])

  return (
    <motion.section
      className={`poker-table relative z-10 mx-3 my-4 sm:mx-6 ${shake ? 'table-shake' : ''} ${outcome === 'loss' || outcome === 'fold' ? 'table-loss' : ''} ${outcome === 'win' ? 'table-win' : ''}`}
      animate={shake ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
    >
      <ConfettiBurst mode={celebrate} />
      <ChipFlights flights={chipFlights} />

      <div className="flex items-center justify-between px-4 pt-4 sm:px-8">
        <div>
          <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300">AI Dealer</p>
          <p className="font-display text-lg text-white">{dealerStatus}</p>
        </div>
        <div className="deck-stack" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>

      <div className="mt-3 flex justify-center gap-3">
        {[0, 1].map((index) =>
          dealerCards[index] ? (
            <PlayingCard
              key={`dealer-${dealerCards[index]?.id ?? index}`}
              card={dealerCards[index]}
              faceUp={dealerFaceUp[index] ?? false}
              dealing
              fromY={-90}
              holo={Boolean(dealerHand?.isPair)}
            />
          ) : (
            <EmptySlot key={`dealer-empty-${index}`} />
          ),
        )}
      </div>
      {dealerHand ? <p className="mt-2 text-center text-sm text-slate-300">{dealerHand.label}</p> : <div className="h-6" />}

      <div className="pot-well mx-auto my-3">
        <span>POT</span>
        <strong>{pot}</strong>
      </div>

      <div className="flex justify-center gap-3">
        {[0, 1].map((index) =>
          playerCards[index] ? (
            <PlayingCard
              key={`player-${playerCards[index]?.id ?? index}`}
              card={playerCards[index]}
              faceUp={playerFaceUp[index] ?? false}
              dealing
              fromY={-140}
              holo={pairGlow || Boolean(playerCards[index] && playerCards[index].rank >= 10)}
            />
          ) : (
            <EmptySlot key={`player-empty-${index}`} />
          ),
        )}
      </div>
      <div className="px-4 pb-5 pt-3 text-center">
        <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300">You</p>
        <p className="font-display text-lg text-white">{playerHand && playerFaceUp[1] ? playerHand.label : 'Waiting for the deal'}</p>
        {resultLabel ? <p className="mt-1 text-sm text-cyan-200">{resultLabel}</p> : null}
      </div>
    </motion.section>
  )
}
