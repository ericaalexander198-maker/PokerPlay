type StatsBarProps = {
  balance: number
  winStreak: number
  handsPlayed: number
  winRate: number
  canRefill: boolean
  onRefill: () => void
}

export function StatsBar({ balance, winStreak, handsPlayed, winRate, canRefill, onRefill }: StatsBarProps) {
  return (
    <section className="relative z-10 mx-3 mt-3 grid grid-cols-2 gap-2 sm:mx-6 sm:grid-cols-4 lg:grid-cols-5">
      <article className="stat-card">
        <p>Base Chips</p>
        <strong>{balance.toLocaleString()}</strong>
      </article>
      <article className="stat-card">
        <p>Win Streak</p>
        <strong>{winStreak}</strong>
      </article>
      <article className="stat-card">
        <p>Hands Played</p>
        <strong>{handsPlayed}</strong>
      </article>
      <article className="stat-card">
        <p>Win Rate</p>
        <strong>{winRate.toFixed(1)}%</strong>
      </article>
      {canRefill ? (
        <button type="button" className="btn-primary col-span-2 sm:col-span-4 lg:col-span-1" onClick={onRefill}>
          Daily Free Refill
        </button>
      ) : (
        <article className="stat-card col-span-2 sm:col-span-4 lg:col-span-1">
          <p>Table Mode</p>
          <strong>Free Play</strong>
        </article>
      )}
    </section>
  )
}
