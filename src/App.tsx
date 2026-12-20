import { useState } from 'react'
import { Controls } from './components/Controls'
import { BalancePopupView } from './components/Effects'
import { HeaderBar } from './components/HeaderBar'
import { HistoryLog } from './components/HistoryLog'
import { ParticleField } from './components/ParticleField'
import { PokerTable } from './components/PokerTable'
import { RulesModal } from './components/RulesModal'
import { StatsBar } from './components/StatsBar'
import { soundEngine } from './audio/engine'
import { useGame } from './hooks/useGame'
import { useWallet } from './hooks/useWallet'

export default function App() {
  const game = useGame()
  const wallet = useWallet()
  const [rulesOpen, setRulesOpen] = useState(false)

  const hover = () => {
    if (game.persist.soundEnabled) soundEngine.hover()
  }

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-obsidian text-slate-100">
      <ParticleField />
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-6xl flex-col">
        <HeaderBar
          wallet={wallet}
          demoMode={game.persist.demoMode}
          soundEnabled={game.persist.soundEnabled}
          ambientEnabled={game.persist.ambientEnabled}
          onToggleSound={() => {
            void game.unlockAudio()
            game.toggleSound()
          }}
          onToggleAmbient={game.toggleAmbient}
          onOpenRules={() => {
            soundEngine.click()
            setRulesOpen(true)
          }}
          onDemo={() => {
            game.setDemoMode(true)
            soundEngine.click()
          }}
          onHover={hover}
        />

        <StatsBar
          balance={game.persist.balance}
          winStreak={game.persist.winStreak}
          handsPlayed={game.persist.handsPlayed}
          winRate={game.winRate}
          canRefill={game.canRefill}
          onRefill={game.refill}
        />

        <div className="relative grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-6">
          <div className="relative">
            <BalancePopupView popup={game.popup} />
            <PokerTable
              dealerCards={game.dealerCards}
              playerCards={game.playerCards}
              dealerFaceUp={game.dealerFaceUp}
              playerFaceUp={game.playerFaceUp}
              dealerStatus={game.dealerStatus}
              pot={game.pot}
              playerHand={game.playerHand}
              dealerHand={game.dealerHand}
              outcome={game.outcome}
              resultLabel={game.resultLabel}
              chipFlights={game.chipFlights}
              celebrate={game.celebrate}
              shake={game.shake}
            />
            <Controls
              phase={game.phase}
              bet={game.bet}
              balance={game.persist.balance}
              chipValues={game.chipValues}
              canDeal={game.canDeal}
              canDouble={game.canDouble}
              onChip={game.addChip}
              onAllIn={game.allIn}
              onClear={game.clearBet}
              onDeal={() => void game.deal()}
              onCall={() => void game.call()}
              onDouble={() => void game.doubleDown()}
              onFold={() => void game.fold()}
              onNext={game.nextHand}
              onHover={hover}
            />
          </div>
          <HistoryLog history={game.persist.history} />
        </div>
      </div>
      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  )
}
