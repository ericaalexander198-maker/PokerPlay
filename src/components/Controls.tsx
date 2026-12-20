import type { GamePhase } from '../game/types'

type ControlsProps = {
  phase: GamePhase
  bet: number
  balance: number
  chipValues: readonly number[]
  canDeal: boolean
  canDouble: boolean
  onChip: (value: number) => void
  onAllIn: () => void
  onClear: () => void
  onDeal: () => void
  onCall: () => void
  onDouble: () => void
  onFold: () => void
  onNext: () => void
  onHover: () => void
}

export function Controls({
  phase,
  bet,
  balance,
  chipValues,
  canDeal,
  canDouble,
  onChip,
  onAllIn,
  onClear,
  onDeal,
  onCall,
  onDouble,
  onFold,
  onNext,
  onHover,
}: ControlsProps) {
  const betting = phase === 'betting'

  return (
    <section className="relative z-10 mx-3 mb-4 rounded-3xl glass-panel p-3 sm:mx-6 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-300">
          Current bet <span className="font-display text-lg text-white">{bet}</span>
        </p>
        <p className="text-xs uppercase tracking-[0.2em] text-cyan-300">Min 10 · All In allowed</p>
      </div>
      <div className="mb-3 grid grid-cols-5 gap-2">
        {chipValues.map((value) => (
          <button
            key={value}
            type="button"
            className="chip-btn"
            disabled={!betting || balance < 1}
            onMouseEnter={onHover}
            onClick={() => onChip(value)}
          >
            {value}
          </button>
        ))}
        <button type="button" className="chip-btn all-in" disabled={!betting || balance < 1} onMouseEnter={onHover} onClick={onAllIn}>
          ALL IN
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <button type="button" className="btn-secondary" disabled={!betting || bet === 0} onMouseEnter={onHover} onClick={onClear}>
          CLEAR BET
        </button>
        <button type="button" className="btn-primary" disabled={!canDeal} onMouseEnter={onHover} onClick={onDeal}>
          DEAL
        </button>
        <button type="button" className="btn-primary" disabled={phase !== 'decision'} onMouseEnter={onHover} onClick={onCall}>
          CALL / REVEAL
        </button>
        <button type="button" className="btn-secondary" disabled={!canDouble} onMouseEnter={onHover} onClick={onDouble}>
          DOUBLE DOWN
        </button>
        <button type="button" className="btn-danger col-span-2 sm:col-span-1" disabled={phase !== 'decision'} onMouseEnter={onHover} onClick={onFold}>
          FOLD
        </button>
      </div>
      {phase === 'result' ? (
        <button type="button" className="btn-primary mt-3 w-full" onMouseEnter={onHover} onClick={onNext}>
          NEXT HAND
        </button>
      ) : null}
    </section>
  )
}
