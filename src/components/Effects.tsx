import { AnimatePresence, motion } from 'framer-motion'
import type { BalancePopup, ChipFlight } from '../hooks/useGame'

export function ConfettiBurst({ mode }: { mode: 'none' | 'win' | 'pair' | 'aces' }) {
  if (mode === 'none') return null
  const count = mode === 'aces' ? 42 : mode === 'pair' ? 32 : 24
  const colors =
    mode === 'aces'
      ? ['#F5D76E', '#FFF4C2', '#00D4FF', '#0052FF']
      : ['#0052FF', '#00D4FF', '#8B5CF6', '#F8FBFF']

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, index) => {
        const left = 8 + ((index * 17) % 84)
        const delay = (index % 8) * 0.03
        const color = colors[index % colors.length]
        return (
          <motion.span
            key={`${mode}-${index}`}
            className="absolute top-1/2 h-2 w-2 rounded-full"
            style={{ left: `${left}%`, background: color, boxShadow: `0 0 12px ${color}` }}
            initial={{ opacity: 0, y: 0, scale: 0.4 }}
            animate={{ opacity: [0, 1, 0], y: [-10, -120 - (index % 5) * 18], x: (index % 2 === 0 ? -1 : 1) * (20 + index), scale: 1 }}
            transition={{ duration: 1.15, delay, ease: 'easeOut' }}
          />
        )
      })}
    </div>
  )
}

export function ChipFlights({ flights }: { flights: ChipFlight[] }) {
  return (
    <AnimatePresence>
      {flights.map((flight) => {
        const from =
          flight.from === 'bank'
            ? { x: 0, y: 150 }
            : { x: 0, y: 0 }
        const to =
          flight.to === 'pot'
            ? { x: 0, y: 0 }
            : flight.to === 'player'
              ? { x: 0, y: 150 }
              : { x: 0, y: -150 }
        return (
          <motion.div
            key={flight.id}
            className="chip-token pointer-events-none absolute left-1/2 top-1/2 z-20"
            initial={{ opacity: 0, x: from.x, y: from.y + 18, scale: 0.6 }}
            animate={{ opacity: [0, 1, 1, 0], x: to.x, y: to.y + 28, scale: 1 }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
          >
            {flight.amount}
          </motion.div>
        )
      })}
    </AnimatePresence>
  )
}

export function BalancePopupView({ popup }: { popup: BalancePopup | null }) {
  return (
    <AnimatePresence>
      {popup ? (
        <motion.div
          key={popup.id}
          className={`balance-popup ${popup.tone}`}
          initial={{ opacity: 0, y: 12, scale: 0.9 }}
          animate={{ opacity: 1, y: -18, scale: 1 }}
          exit={{ opacity: 0, y: -36 }}
        >
          {popup.text}
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
