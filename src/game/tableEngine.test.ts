import { describe, expect, it } from 'vitest'
import { createCard } from './cards'
import { applyAction, createWaitingTable, startHand, TABLE_ANTE, type SeatPlayer } from './tableEngine'

function seat(id: string, stack = 1000): SeatPlayer {
  return {
    userId: id,
    name: id,
    handle: null,
    stack,
    cards: [],
    folded: false,
    bet: 0,
    acted: false,
  }
}

describe('tableEngine', () => {
  it('antes and deals two cards to each seated player', () => {
    const started = startHand(createWaitingTable([seat('a'), seat('b')]), () => 0.2)
    expect(started.status).toBe('betting')
    expect(started.pot).toBe(TABLE_ANTE * 2)
    expect(started.players[0]?.cards).toHaveLength(2)
    expect(started.players[1]?.cards).toHaveLength(2)
    expect(started.players[0]?.stack).toBe(1000 - TABLE_ANTE)
  })

  it('awards the pot to the last remaining player after a fold', () => {
    const started = startHand(createWaitingTable([seat('a'), seat('b')]), () => 0.3)
    const actor = started.toAct
    if (!actor) throw new Error('missing actor')
    const folded = applyAction(started, actor, 'fold')
    expect(folded.status).toBe('showdown')
    expect(folded.winners).toHaveLength(1)
    expect(folded.winners[0]).not.toBe(actor)
    const winner = folded.players.find((player) => player.userId === folded.winners[0])
    expect(winner?.stack).toBe(1000 + TABLE_ANTE)
  })

  it('splits a tied showdown', () => {
    const started = startHand(createWaitingTable([seat('a'), seat('b')]), () => 0.4)
    const first = started.players[0]
    const second = started.players[1]
    if (!first || !second || !started.toAct) throw new Error('deal failed')
    first.cards = [createCard(14, 'hearts'), createCard(13, 'hearts')]
    second.cards = [createCard(14, 'spades'), createCard(13, 'clubs')]
    const afterFirst = applyAction(started, started.toAct, 'check')
    const other = afterFirst.toAct
    if (!other) throw new Error('missing second actor')
    const showdown = applyAction(afterFirst, other, 'check')
    expect(showdown.status).toBe('showdown')
    expect(showdown.winners).toHaveLength(2)
    expect(showdown.players[0]?.stack).toBe(1000)
    expect(showdown.players[1]?.stack).toBe(1000)
  })
})
