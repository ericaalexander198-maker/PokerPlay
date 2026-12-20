import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { PAYOUTS } from '../game/payouts'

type RulesModalProps = {
  open: boolean
  onClose: () => void
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="glass-panel max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-6"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-cyan-300">Base 2-Card Poker</p>
                <h2 className="font-display text-2xl text-white">Rules & Payouts</h2>
              </div>
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Close rules">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-sm leading-6 text-slate-200">
              <p>
                You and the dealer each receive two cards. Your cards flip face-up after the deal. The dealer stays
                hidden until you call, double down, or fold.
              </p>
              <div>
                <h3 className="mb-2 font-display text-lg text-white">Hand rankings</h3>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Pair of Aces, then Kings down to Pair of 2s</li>
                  <li>High card, with the second card as the kicker</li>
                  <li>Exact matching ranks are a push and the stake is returned</li>
                </ol>
              </div>
              <div>
                <h3 className="mb-2 font-display text-lg text-white">Chip math</h3>
                <ul className="space-y-1">
                  <li>High Card win pays {PAYOUTS.highCard}× profit. A 100 chip stake returns 200.</li>
                  <li>Pair win pays {PAYOUTS.pair}× profit. A 100 chip stake returns 300.</li>
                  <li>Pair of Aces pays {PAYOUTS.acePair}× profit. A 100 chip stake returns 400.</li>
                  <li>Push returns the stake. Fold or loss forfeits the stake.</li>
                  <li>Double Down adds a second stake equal to the original bet. Payouts apply to the doubled stake.</li>
                  <li>All In stakes the remaining bankroll, including amounts below the 10 chip table minimum.</li>
                </ul>
              </div>
              <p className="text-slate-400">
                Demo Mode uses virtual Base Chips stored in this browser. Connecting MetaMask or Coinbase Wallet is
                optional and only checks Base Mainnet (Chain ID 8453). No real crypto is wagered.
              </p>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
