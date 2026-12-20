import { useEffect, useMemo, useState } from 'react'
import { PlayingCard, asCard } from './PlayingCard'
import { evaluateHoldem } from '../game/holdem'
import { BIG_BLIND, SMALL_BLIND, TURN_MS, callAmount, canCheck } from '../game/tableEngine'
import type { PublicUser, TableView } from '../lib/api'

type TableRoomProps = {
  table: TableView
  user: PublicUser
  inviteHandle: string
  onInviteHandle: (value: string) => void
  onInvite: () => void
  onCopyInvite: () => void
  onAct: (action: string, raiseTo?: number) => void
  onChat: (text: string) => void
  onLeave: () => void
  onClaim: () => void
  onLogout: () => void
}

function seatClass(index: number, count: number): string {
  if (count <= 2) return index === 0 ? 'pn-seat-0' : 'pn-seat-top'
  if (count <= 6) return ['pn-seat-0', 'pn-seat-1', 'pn-seat-2', 'pn-seat-5', 'pn-seat-top', 'pn-seat-6'][index] ?? 'pn-seat-0'
  return ['pn-seat-0', 'pn-seat-1', 'pn-seat-2', 'pn-seat-3', 'pn-seat-4', 'pn-seat-5', 'pn-seat-6', 'pn-seat-7', 'pn-seat-8'][index] ?? 'pn-seat-0'
}

export function TableRoom({
  table,
  user,
  inviteHandle,
  onInviteHandle,
  onInvite,
  onCopyInvite,
  onAct,
  onChat,
  onLeave,
  onClaim,
  onLogout,
}: TableRoomProps) {
  const [panel, setPanel] = useState<'chat' | 'log' | 'options' | null>(null)
  const [chatText, setChatText] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const me = table.players.find((player) => player.userId === user.id)
  const myTurn = table.status === 'betting' && table.toAct === user.id
  const [raiseTo, setRaiseTo] = useState(table.currentBet + Math.max(table.minRaise, BIG_BLIND))
  const seated = useMemo(() => {
    const index = table.players.findIndex((player) => player.userId === user.id)
    if (index < 0) return table.players
    return [...table.players.slice(index), ...table.players.slice(0, index)]
  }, [table.players, user.id])
  const myHand = me && me.cards.length === 2 && table.community.length >= 3
    ? evaluateHoldem([...me.cards, ...table.community].map(asCard)).label
    : null
  const timerPct = table.turnStartedAt ? Math.max(0, 100 - ((now - table.turnStartedAt) / TURN_MS) * 100) : 0

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [])
  const toCall = callAmount(table, user.id)
  const checkOk = canCheck(table, user.id)
  const minRaiseTo = table.currentBet === 0 ? BIG_BLIND : table.currentBet + Math.max(table.minRaise, BIG_BLIND)
  const maxRaiseTo = (me?.bet ?? 0) + (me?.stack ?? 0)

  return (
    <main className="pn-room">
      <div className="pn-topbar">
        <button type="button" className="pn-iconbtn" onClick={() => setPanel(panel === 'options' ? null : 'options')}>
          <span />
          <span />
          <span />
          OPTIONS
        </button>
        <strong>Poker Play</strong>
        <span className="pn-code">{table.code}</span>
      </div>

      <section className="pn-felt">
        <div className="pn-pot">{table.pot}</div>
        <div className="pn-board">
          {table.community.map((card) => (
            <PlayingCard key={card.id} card={asCard(card)} faceUp />
          ))}
        </div>
        <div className="pn-stakes">NLH - {SMALL_BLIND}/{BIG_BLIND}</div>
        <div className="pn-brand">POWERED BY POKER PLAY</div>
        {seated.map((player, index) => {
          const dealer = table.players[table.dealerIndex]?.userId === player.userId
          const active = table.toAct === player.userId
          return (
            <article key={player.userId} className={`pn-seat ${seatClass(index, seated.length)} ${player.folded ? 'folded' : ''}`}>
              <div className="pn-hole">
                {table.status !== 'waiting' && !player.folded ? (
                  player.hidden ? (
                    <>
                      <PlayingCard faceUp={false} tiny />
                      <PlayingCard faceUp={false} tiny />
                    </>
                  ) : (
                    player.cards.map((card) => <PlayingCard key={card.id} card={asCard(card)} faceUp tiny />)
                  )
                ) : null}
              </div>
              {player.bet > 0 ? <div className="pn-bet">{player.bet}</div> : null}
              {player.lastAction && table.status === 'betting' ? <div className="pn-bubble">{player.lastAction}</div> : null}
              <div className={`pn-nameplate ${active ? 'active' : ''}`}>
                {active ? <i style={{ width: `${timerPct}%` }} /> : null}
                <strong>{player.handle ?? player.name}</strong>
                <span>{player.stack}</span>
              </div>
              {dealer ? <em className="pn-dealer">D</em> : null}
            </article>
          )
        })}
      </section>

      <p className="pn-message">{table.message}{myHand ? ` · ${myHand}` : ''}</p>

      {myTurn ? (
        <div className="pn-actions">
          <button type="button" onClick={() => onAct('fold')}>Fold</button>
          {checkOk ? (
            <button type="button" onClick={() => onAct('check')}>Check</button>
          ) : (
            <button type="button" onClick={() => onAct('call')}>Call {toCall}</button>
          )}
          <label>
            <input
              type="range"
              min={Math.min(minRaiseTo, maxRaiseTo)}
              max={Math.max(minRaiseTo, maxRaiseTo)}
              value={Math.min(maxRaiseTo, Math.max(minRaiseTo, raiseTo))}
              onChange={(event) => setRaiseTo(Number(event.target.value))}
            />
            <button type="button" onClick={() => onAct('raise', Math.min(maxRaiseTo, Math.max(minRaiseTo, raiseTo)))}>
              {table.currentBet === 0 ? 'Bet' : 'Raise'} {Math.min(maxRaiseTo, Math.max(minRaiseTo, raiseTo))}
            </button>
          </label>
        </div>
      ) : null}

      <div className="pn-dock">
        <button type="button" onClick={() => setPanel(panel === 'chat' ? null : 'chat')}>CHAT ({table.messages.length})</button>
        <button type="button" onClick={() => setPanel(panel === 'log' ? null : 'log')}>LOG</button>
        <div className="pn-you">
          <strong>{user.handle ?? user.name}</strong>
          <span>{me?.stack ?? user.chips}</span>
        </div>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>

      {panel ? (
        <aside className="pn-panel">
          <button type="button" className="pn-close" onClick={() => setPanel(null)}>Close</button>
          {panel === 'chat' ? (
            <>
              <h2>Chat</h2>
              <div className="pn-scroll">
                {table.messages.map((message) => (
                  <p key={message.id}><strong>{message.name}</strong> {message.text}</p>
                ))}
              </div>
              <form onSubmit={(event) => {
                event.preventDefault()
                onChat(chatText)
                setChatText('')
              }}>
                <input value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Message the table" />
                <button type="submit">Send</button>
              </form>
            </>
          ) : null}
          {panel === 'log' ? (
            <>
              <h2>Hand log</h2>
              <div className="pn-scroll">
                {table.log.map((entry) => <p key={entry.id}>{entry.text}</p>)}
              </div>
            </>
          ) : null}
          {panel === 'options' ? (
            <>
              <h2>@{user.handle}</h2>
              <p>{(me?.stack ?? user.chips).toLocaleString()} chips at this table</p>
              <button type="button" onClick={onClaim} disabled={!user.canClaimDaily}>
                {user.canClaimDaily ? 'Claim daily chips' : 'Claimed today'}
              </button>
              <button type="button" onClick={onCopyInvite}>Copy invite link</button>
              <form onSubmit={(event) => {
                event.preventDefault()
                onInvite()
              }}>
                <input value={inviteHandle} onChange={(event) => onInviteHandle(event.target.value)} placeholder="@handle" />
                <button type="submit">Invite on X</button>
              </form>
              <button type="button" onClick={onLeave}>Back to lobby</button>
              <button type="button" onClick={onLogout}>Log out</button>
            </>
          ) : null}
        </aside>
      ) : null}
    </main>
  )
}
