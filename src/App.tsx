import { useEffect, useMemo, useState } from 'react'
import { Gift, LogOut, Wallet } from 'lucide-react'
import { TableRoom } from './components/TableRoom'
import { api, type PublicUser, type TableView } from './lib/api'
import { useWallet } from './hooks/useWallet'

export default function App() {
  const wallet = useWallet()
  const [user, setUser] = useState<PublicUser | null>(null)
  const [invites, setInvites] = useState<Array<{ code: string; invited_handle: string }>>([])
  const [table, setTable] = useState<TableView | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [inviteHandle, setInviteHandle] = useState('')
  const [loginHandle, setLoginHandle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const inviteFromUrl = useMemo(() => new URLSearchParams(window.location.search).get('invite') ?? '', [])

  async function refreshMe() {
    const data = await api.me()
    setUser(data.user)
    setInvites(data.invites ?? [])
  }

  useEffect(() => {
    void refreshMe().catch(() => undefined)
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
      {table && user ? null : <header className="pp-top">
        <div className="pp-brand">
          <span className="pp-logo">P</span>
          <div>
            <strong>Poker Play</strong>
            <p>Multiplayer Hold’em tables</p>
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
      </header>}

      {error ? <p className="pp-banner error">{error}</p> : null}
      {notice ? <p className="pp-banner">{notice}</p> : null}

      {!user ? (
        <main className="pp-login">
          <section className="pp-login-card">
            <p className="pp-kicker">Welcome to the table</p>
            <h1>Poker Play</h1>
            <p>Type your X handle to get an account. Every account gets a free Base onchain wallet and a starting chip stack.</p>
            <form className="pp-dev" onSubmit={(event) => {
              event.preventDefault()
              void run(async () => {
                const data = await api.handleLogin(loginHandle)
                setUser(data.user)
              })
            }}>
              <input
                value={loginHandle}
                onChange={(event) => setLoginHandle(event.target.value)}
                placeholder="@yourhandle"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
              />
              <button type="submit" className="pp-btn wide">Enter table</button>
            </form>
          </section>
        </main>
      ) : !table ? (
        <main className="pp-lobby">
          <section className="pp-panel">
            <h2>Your seat</h2>
            <p>{user.handle ? `@${user.handle}` : user.name}</p>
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
        <TableRoom
          table={table}
          user={user}
          inviteHandle={inviteHandle}
          onInviteHandle={setInviteHandle}
          onInvite={() => void run(async () => {
            const invite = await api.invite(table.id, inviteHandle)
            setNotice(`Invite ready for @${invite.handle}`)
            window.open(invite.xIntent, '_blank', 'noopener,noreferrer')
          })}
          onCopyInvite={() => {
            void navigator.clipboard.writeText(`${window.location.origin}/?invite=${table.code}`)
            setNotice('Invite link copied.')
          }}
          onAct={(action, raiseTo) => void run(async () => {
            setTable(await api.act(table.id, action, raiseTo))
            await refreshMe()
          })}
          onChat={(text) => void run(async () => setTable(await api.chat(table.id, text)))}
          onLeave={() => setTable(null)}
          onClaim={() => void run(async () => {
            const data = await api.claim()
            setUser(data.user)
            setNotice('Daily chips claimed.')
          })}
          onLogout={() => void run(async () => {
            await api.logout()
            setUser(null)
            setTable(null)
          })}
        />
      )}
    </div>
  )
}
