import type { HistoryEntry } from '../game/types'

const BADGE: Record<HistoryEntry['outcome'], string> = {
  win: 'badge-win',
  loss: 'badge-loss',
  push: 'badge-push',
  fold: 'badge-loss',
}

export function HistoryLog({ history }: { history: HistoryEntry[] }) {
  return (
    <aside className="glass-panel relative z-10 mx-3 mb-4 rounded-3xl p-4 sm:mx-6 lg:mx-0 lg:mb-0">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg text-white">Session History</h2>
        <span className="text-xs text-slate-400">Last {history.length || 0} hands</span>
      </div>
      {history.length === 0 ? (
        <p className="text-sm text-slate-400">Hands settle here after each showdown.</p>
      ) : (
        <ul className="space-y-2">
          {history.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/4 px-3 py-2">
              <div>
                <p className="text-sm text-white">
                  {entry.playerLabel} <span className="text-slate-500">vs</span> {entry.dealerLabel}
                </p>
                <p className="text-xs text-slate-400">
                  Stake {entry.stake}
                  {entry.doubled ? ' · doubled' : ''}
                </p>
              </div>
              <div className="text-right">
                <span className={BADGE[entry.outcome]}>{entry.outcome}</span>
                <p className={`text-sm ${entry.net > 0 ? 'text-cyan-300' : entry.net < 0 ? 'text-rose-300' : 'text-slate-300'}`}>
                  {entry.net > 0 ? `+${entry.net}` : entry.net}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
