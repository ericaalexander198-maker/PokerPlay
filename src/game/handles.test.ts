import { describe, expect, it } from 'vitest'
import { isValidHandle, normalizeHandle } from './handles'

describe('X handle login', () => {
  it('strips @ and lowercases the handle', () => {
    expect(normalizeHandle(' @PokerFan ')).toBe('pokerfan')
  })

  it('accepts normal X handles and rejects invalid ones', () => {
    expect(isValidHandle('poker_fan')).toBe(true)
    expect(isValidHandle('bad handle')).toBe(false)
    expect(isValidHandle('')).toBe(false)
  })
})
