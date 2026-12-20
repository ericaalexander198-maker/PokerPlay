import { BookOpen, Volume2, VolumeX, Waves } from 'lucide-react'
import type { WalletState } from '../hooks/useWallet'

type HeaderBarProps = {
  wallet: WalletState
  demoMode: boolean
  soundEnabled: boolean
  ambientEnabled: boolean
  onToggleSound: () => void
  onToggleAmbient: () => void
  onOpenRules: () => void
  onDemo: () => void
  onHover: () => void
}

export function HeaderBar({
  wallet,
  demoMode,
  soundEnabled,
  ambientEnabled,
  onToggleSound,
  onToggleAmbient,
  onOpenRules,
  onDemo,
  onHover,
}: HeaderBarProps) {
  return (
    <header className="relative z-10 flex flex-col gap-3 px-3 pt-3 sm:px-6 sm:pt-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="logo-mark" aria-hidden="true" />
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-cyan-300">Base Mainnet 8453</p>
            <h1 className="font-display text-xl text-white sm:text-2xl">2-Card Poker</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="icon-btn" onMouseEnter={onHover} onClick={onOpenRules} aria-label="Rules and payouts">
            <BookOpen size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onMouseEnter={onHover}
            onClick={onToggleAmbient}
            aria-label={ambientEnabled ? 'Disable ambient audio' : 'Enable ambient audio'}
          >
            <Waves size={18} className={ambientEnabled ? 'text-cyan-300' : ''} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onMouseEnter={onHover}
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-primary"
          onMouseEnter={onHover}
          onClick={() => {
            if (wallet.address) wallet.disconnect()
            else void wallet.connect()
          }}
        >
          {wallet.connecting ? 'Connecting…' : wallet.shortAddress ? wallet.shortAddress : 'Connect Wallet'}
        </button>
        {wallet.address && !wallet.onBase ? (
          <button type="button" className="btn-secondary" onMouseEnter={onHover} onClick={() => void wallet.switchNetwork()}>
            {wallet.switching ? 'Switching…' : 'Switch to Base'}
          </button>
        ) : null}
        <button type="button" className={`btn-secondary ${demoMode ? 'ring-1 ring-cyan-300/70' : ''}`} onMouseEnter={onHover} onClick={onDemo}>
          Demo / Free Play
        </button>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
          {wallet.address
            ? wallet.onBase
              ? 'Wallet on Base'
              : 'Wallet connected · wrong network'
            : 'Playing with virtual Base Chips'}
        </span>
      </div>
      {wallet.error ? <p className="text-sm text-rose-300">{wallet.error}</p> : null}
    </header>
  )
}
