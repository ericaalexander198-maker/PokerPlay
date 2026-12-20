import { describe, expect, it } from 'vitest'
import { applyAction, createWaitingTable, startHand, BIG_BLIND, SMALL_BLIND, type SeatPlayer } from './tableEngine'

function seat(id: string, stack = 1000): SeatPlayer {
  return {
    userId: id,
    name: id,
    handle: null,
    stack,
    cards: [],
    folded: false,
    bet: 0,
    committed: 0,
    acted: false,
    lastAction: null,
  }
}

describe('Hold’em tableEngine', () => {
  it('posts blinds and deals two cards to each player', () => {
    const started = startHand(createWaitingTable([seat('a'), seat('b')]), () => 0.2)
    expect(started.status).toBe('betting')
    expect(started.street).toBe('preflop')
    expect(started.players[0]?.cards).toHaveLength(2)
    expect(started.players[1]?.cards).toHaveLength(2)
    const blinds = started.players.reduce((sum, player) => sum + player.bet, 0)
    expect(blinds).toBe(SMALL_BLIND + BIG_BLIND)
  })

  it('awards the pot to the last remaining player after a fold', () => {
    const started = startHand(createWaitingTable([seat('a'), seat('b')]), () => 0.3)
    const actor = started.toAct
    if (!actor) throw new Error('missing actor')
    const folded = applyAction(started, actor, 'fold')
    expect(folded.status).toBe('showdown')
    expect(folded.winners).toHaveLength(1)
    expect(folded.winners[0]).not.toBe(actor)
    const total = folded.players.reduce((sum, player) => sum + player.stack, 0)
    expect(total).toBe(2000)
  })

  it('deals a flop after both players check the big blind option', () => {
    const started = startHand(createWaitingTable([seat('a'), seat('b'), seat('c')]), () => 0.25)
    let state = started
    for (let i = 0; i < 6 && state.street === 'preflop' && state.status === 'betting'; i += 1) {
      const actor = state.toAct
      if (!actor) break
      const player = state.players.find((seatPlayer) => seatPlayer.userId === actor)
      state = applyAction(state, actor, player && player.bet < state.currentBet ? 'call' : 'check')
    }
    expect(state.street).toBe('flop')
    expect(state.community).toHaveLength(3)
  })
})
