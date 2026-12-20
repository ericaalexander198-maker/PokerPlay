import { useEffect, useMemo, useState } from 'react'
import { Copy, Gift, LogOut, Wallet } from 'lucide-react'
import { PlayingCard, asCard } from './components/PlayingCard'
import { evaluateHand } from './game/evaluate'
import { api, type PublicUser, type TableView } from './lib/api'
import { useWallet } from './hooks/useWallet'

type Config = { google: boolean; x: boolean; devLogin: boolean }

export default function App() {
  const wallet = useWallet()
  const [config, setConfig] = useState<Config>({ google: false, x: false, devLogin: false })
  const [user, setUser] = useState<PublicUser | null>(null)
  const [invites, setInvites] = useState<Array<{ code: string; invited_handle: string }>>([])
  const [table, setTable] = useState<TableView | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [inviteHandle, setInviteHandle] = useState('')
  const [devName, setDevName] = useState('')
  const [devHandle, setDevHandle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const inviteFromUrl = useMemo(() => new URLSearchParams(window.location.search).get('invite') ?? '', [])

  async function refreshMe() {
    const data = await api.me()
    setUser(data.user)
    setInvites(data.invites ?? [])
  }

  useEffect(() => {
    void api.config().then(setConfig).catch(() => undefined)
    void refreshMe().catch(() => undefined)
    const authError = new URLSearchParams(window.location.search).get('authError')
    if (authError) setError(authError)
    if (inviteFromUrl) setJoinCode(inviteFromUrl.toUpperCase())
  }, [inviteFromUrl])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 2800)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!table) return
    const timer = window.setInterval(() => {
      void api.getTable(table.id).then((next) => {
        setTable(next)
        if (next.status === 'showdown') void refreshMe()
      }).catch(() => undefined)
    }, 1200)
    return () => window.clearInterval(timer)
  }, [table?.id])

  useEffect(() => {
    if (wallet.address && user) {
      void api.connectWallet(wallet.address).then((data) => setUser(data.user)).catch(() => undefined)
    }
  }, [wallet.address, user?.id])

  const meSeat = table?.players.find((player) => player.userId === user?.id)
  const myTurn = Boolean(table && user && table.toAct === user.id && table.status === 'betting')
  const myHand = meSeat && meSeat.cards.length === 2 ? evaluateHand(meSeat.cards.map(asCard)) : null
  const seatedPlayers = useMemo(() => {
    if (!table || !user) return []
    const index = table.players.findIndex((player) => player.userId === user.id)
    if (index < 0) return table.players
    return [...table.players.slice(index), ...table.players.slice(0, index)]
  }, [table, user])

  async function run(action: () => Promise<void>) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
  }

  return (
    <div className="pp-shell">
      <header className="pp-top">
        <div className="pp-brand">
          <span className="pp-logo">P</span>
          <div>
            <strong>Poker Play</strong>
            <p>Multiplayer 2-card tables</p>
          </div>
        </div>
        <div className="pp-top-actions">
          {user ? (
            <>
              <div className="pp-chipstack">
                <span>{user.chips.toLocaleString()} chips</span>
                <button type="button" className="pp-btn ghost" disabled={!user.canClaimDaily} onClick={() => void run(async () => {
                  const data = await api.claim()
                  setUser(data.user)
                  setNotice('Daily chips claimed.')
                })}>
                  <Gift size={16} /> {user.canClaimDaily ? 'Claim daily chips' : 'Claimed today'}
                </button>
              </div>
              <button type="button" className="pp-btn ghost" onClick={() => void wallet.connect()}>
                <Wallet size={16} /> {wallet.shortAddress ?? 'Connect wallet'}
              </button>
              {wallet.address && !wallet.onBase ? (
                <button type="button" className="pp-btn" onClick={() => void wallet.switchNetwork()}>Switch to Base</button>
              ) : null}
              <button type="button" className="pp-icon" onClick={() => void run(async () => {
                await api.logout()
                setUser(null)
                setTable(null)
              })} aria-label="Log out">
                <LogOut size={16} />
              </button>
            </>
          ) : null}
        </div>
      </header>

      {error ? <p className="pp-banner error">{error}</p> : null}
      {notice ? <p className="pp-banner">{notice}</p> : null}

      {!user ? (
        <main className="pp-login">
          <section className="pp-login-card">
            <p className="pp-kicker">Welcome to the table</p>
            <h1>Poker Play</h1>
            <p>Sign in with Google or X. Every account gets a free Base onchain wallet and a starting chip stack.</p>
            <a className={`pp-btn wide ${config.google ? '' : 'disabled'}`} href={config.google ? '/api/auth/google' : undefined}>
              Continue with Google
            </a>
            <a className={`pp-btn wide dark ${config.x ? '' : 'disabled'}`} href={config.x ? '/api/auth/x' : undefined}>
              Continue with X
            </a>
            {!config.google || !config.x ? (
              <p className="pp-help">Google and X login turn on when those OAuth credentials are added for this app.</p>
            ) : null}
            {config.devLogin ? (
              <form className="pp-dev" onSubmit={(event) => {
                event.preventDefault()
                void run(async () => {
                  const data = await api.devLogin(devName, devHandle)
                  setUser(data.user)
                })
              }}>
                <p>Local test sign-in</p>
                <input value={devName} onChange={(event) => setDevName(event.target.value)} placeholder="Display name" />
                <input value={devHandle} onChange={(event) => setDevHandle(event.target.value)} placeholder="X handle (optional)" />
                <button type="submit" className="pp-btn wide">Enter table</button>
              </form>
            ) : null}
          </section>
        </main>
      ) : !table ? (
        <main className="pp-lobby">
          <section className="pp-panel">
            <h2>Your seat</h2>
            <p>{user.name}{user.handle ? ` · @${user.handle}` : ''}</p>
            <p className="pp-mono">Base account {user.walletAddress}</p>
            {user.connectedWallet ? <p className="pp-mono">Connected {user.connectedWallet}</p> : null}
            <button type="button" className="pp-btn" onClick={() => void run(async () => {
              const created = await api.createTable()
              const joined = await api.joinTable(created.code)
              setTable(joined)
            })}>Create table</button>
          </section>
          <section className="pp-panel">
            <h2>Join with invite code</h2>
            <input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} placeholder="ABC123" />
            <button type="button" className="pp-btn" onClick={() => void run(async () => {
              setTable(await api.joinTable(joinCode))
            })}>Join table</button>
            {invites.length > 0 ? (
              <ul className="pp-invites">
                {invites.map((invite) => (
                  <li key={`${invite.code}-${invite.invited_handle}`}>
                    Invite for @{invite.invited_handle}: {invite.code}
                    <button type="button" className="pp-btn ghost" onClick={() => void run(async () => {
                      setTable(await api.joinTable(invite.code))
                    })}>Join</button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </main>
      ) : (
        <main className="pp-game">
          <div className="pp-table-meta">
            <div>
              <p className="pp-kicker">Invite code</p>
              <strong>{table.code}</strong>
            </div>
            <button type="button" className="pp-btn ghost" onClick={() => {
              void navigator.clipboard.writeText(`${window.location.origin}/?invite=${table.code}`)
              setNotice('Invite link copied.')
            }}>
              <Copy size={16} /> Copy invite link
            </button>
            <form className="pp-invite-form" onSubmit={(event) => {
              event.preventDefault()
              void run(async () => {
                const invite = await api.invite(table.id, inviteHandle)
                setNotice(`Invite ready for @${invite.handle}`)
                window.open(invite.xIntent, '_blank', 'noopener,noreferrer')
              })
            }}>
              <input value={inviteHandle} onChange={(event) => setInviteHandle(event.target.value)} placeholder="@handle" />
              <button type="submit" className="pp-btn">Invite on X</button>
            </form>
          </div>

          <p className="pp-table-msg">{table.message}</p>
          <section className="pp-felt">
            <div className="pp-pot">Pot {table.pot}</div>
            <div className="pp-seats">
              {seatedPlayers.map((player, index) => (
                <article key={player.userId} className={`pp-seat seat-${index} ${table.toAct === player.userId ? 'active' : ''} ${player.folded ? 'folded' : ''}`}>
                  <div className="pp-seat-cards">
                    {table.status === 'betting' && player.hidden ? (
                      <>
                        <PlayingCard faceUp={false} compact />
                        <PlayingCard faceUp={false} compact />
                      </>
                    ) : player.cards.length === 2 ? (
                      player.cards.map((card) => <PlayingCard key={card.id} card={asCard(card)} faceUp compact />)
                    ) : (
                      <>
                        <div className="pp-empty" />
                        <div className="pp-empty" />
                      </>
                    )}
                  </div>
                  <div className="pp-seat-meta">
                    <strong>{player.name}</strong>
                    <span>
                      {player.stack.toLocaleString()} chips
                      {player.bet > 0 ? ` · bet ${player.bet}` : ''}
                    </span>
                    {player.userId === user.id && myHand ? <em>{myHand.label}</em> : null}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <div className="pp-actions">
            {table.hostId === user.id && table.status !== 'betting' ? (
              <button
                type="button"
                className="pp-btn"
                disabled={table.players.length < 2}
                onClick={() => void run(async () => {
                  setTable(await api.deal(table.id))
                  await refreshMe()
                })}
              >
                Deal hand
              </button>
            ) : null}
            <button type="button" className="pp-btn ghost" disabled={!myTurn} onClick={() => void run(async () => setTable(await api.act(table.id, 'fold')))}>Fold</button>
            <button type="button" className="pp-btn ghost" disabled={!myTurn || (meSeat?.bet ?? 0) !== table.currentBet} onClick={() => void run(async () => setTable(await api.act(table.id, 'check')))}>Check</button>
            <button type="button" className="pp-btn" disabled={!myTurn || (meSeat?.bet ?? 0) >= table.currentBet} onClick={() => void run(async () => setTable(await api.act(table.id, 'call')))}>Call</button>
            <button type="button" className="pp-btn" disabled={!myTurn} onClick={() => void run(async () => setTable(await api.act(table.id, 'raise', table.currentBet + 10)))}>Raise 10</button>
            <button type="button" className="pp-btn ghost" onClick={() => setTable(null)}>Leave table</button>
          </div>
        </main>
      )}
    </div>
  )
}
